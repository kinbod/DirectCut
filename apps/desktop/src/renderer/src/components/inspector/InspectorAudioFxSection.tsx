// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import { VOICE_FX_PRESETS } from '../../../../shared/wave2Catalog'
import type { AppLanguage } from '../../i18n'
import { getExtraTranslations } from '../../i18nExtra'
import type {
  Clip,
  FxEffectItem,
  FxPackageManifest,
  StemEngineKind,
  VoiceFxConfig,
  VoiceIsolation
} from '../../types/project'
import { CollapsibleSection, ParamValueInput } from '../InspectorPrimitives'
import {
  effectSectionClipboard,
  resolveFxPackageFromMap,
  type CopyEffectSectionFn
} from './inspectorEffectsUtils'

type ExtendedStemEngineKind = StemEngineKind | 'bsroformer' | 'htdemucs_6stems'

export interface InspectorAudioFxSectionProps {
  clip: Clip
  language: AppLanguage
  clipboardVer: number
  fxPackageMap: Map<string, FxPackageManifest>
  onUpdateClipLive: (patch: Partial<Clip>) => void
  onCommit: () => void
  onCopySection: CopyEffectSectionFn
  onToast?: (msg: string) => void
  onApplyRoomJson?: (roomJson: string, toastMsg?: string) => void
}

export const InspectorAudioFxSection: React.FC<InspectorAudioFxSectionProps> = React.memo(({
  clip,
  language,
  clipboardVer: _clipboardVer,
  fxPackageMap,
  onUpdateClipLive,
  onCommit,
  onCopySection,
  onToast,
  onApplyRoomJson
}) => {
  const ex = getExtraTranslations(language)
  const zh = language === 'zh-CN'

  const [stemsBusy, setStemsBusy] = useState(false)
  const [enhanceProg, setEnhanceProg] = useState<{ active: boolean; progress: number; stage?: string } | null>(null)

  const voiceIso: VoiceIsolation = clip.voiceIsolation ?? {
    on: false,
    amount: 85,
    vocalGain: 100,
    backgroundGain: 15,
    sepMode: 'custom'
  }
  const voiceFx: VoiceFxConfig = clip.voiceFx ?? {
    enabled: false,
    preset: 'none',
    intensity: 80,
    pitchSemitones: 0,
    oneClickClean: false
  }
  const fxStack: FxEffectItem[] = clip.fxStack ?? []

  // Poll Voice Isolation enhancement progress when enabled on this clip
  useEffect(() => {
    if (!voiceIso.on || !window.directCut?.getEnhanceProgress) {
      setEnhanceProg(null)
      return
    }
    let alive = true
    const poll = async (): Promise<void> => {
      try {
        const res = await window.directCut?.getEnhanceProgress?.(clip.assetID)
        if (!alive || !res) return
        const item = clip.assetID ? res.items?.[clip.assetID] : undefined
        const active = Boolean(item?.active ?? res.active)
        const progress = typeof item?.progress === 'number' ? item.progress : res.progress
        const stage = item?.stage ?? res.stage
        setEnhanceProg(active ? { active, progress: Math.max(0, Math.min(1, progress)), stage } : null)
      } catch {
        // ignore
      }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), 450)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [voiceIso.on, clip.assetID])

  const updateVoiceFx = (patch: Partial<VoiceFxConfig>, commitNow = false): void => {
    const next: VoiceFxConfig = { ...voiceFx, ...patch }
    onUpdateClipLive({ voiceFx: next })
    if (commitNow) onCommit()
  }

  const updateFxItem = (id: string, patch: Partial<FxEffectItem>, commitNow = false): void => {
    const next = fxStack.map((item) => (item.id === id ? { ...item, ...patch } : item))
    onUpdateClipLive({ fxStack: next })
    if (commitNow) onCommit()
  }

  const removeFxItem = (id: string): void => {
    const next = fxStack.filter((item) => item.id !== id)
    onUpdateClipLive({ fxStack: next.length > 0 ? next : undefined })
    onCommit()
  }

  const handleExportStems = async (): Promise<void> => {
    if (!window.directCut?.callMcpTool || stemsBusy) return
    setStemsBusy(true)
    try {
      const stemEngine: ExtendedStemEngineKind = (voiceIso.stemEngine ?? 'auto') as ExtendedStemEngineKind
      const isSixStems = stemEngine === 'htdemucs_6stems'
      const res = await window.directCut.callMcpTool('separate_vocals', {
        action: 'export_stems',
        clip_id: clip.id,
        stem_engine: stemEngine,
        ...(isSixStems ? { export_6stems: true } : {}),
        import_to_timeline: true
      })
      const backendUsed = String(res?.data?.backend_used ?? res?.data?.engine ?? '').trim()
      const engineSuffix = backendUsed ? ` (${backendUsed})` : ''
      if (res?.ok && res.updatedRoomJson && onApplyRoomJson) {
        onApplyRoomJson(
          res.updatedRoomJson,
          zh
            ? isSixStems
              ? `已导出 6 轨分轨并自动落入时间线${engineSuffix}`
              : `已导出人声/伴奏双轨并自动落入时间线${engineSuffix}`
            : isSixStems
              ? `Exported 6 stems to timeline${engineSuffix}`
              : `Exported vocal & instrumental stems to timeline${engineSuffix}`
        )
      } else if (res?.ok) {
        onToast?.(
          zh
            ? isSixStems
              ? `6 轨分轨导出完成${engineSuffix}`
              : `双轨分轨导出完成${engineSuffix}`
            : isSixStems
              ? `6-stem export completed${engineSuffix}`
              : `Vocal/background stems exported${engineSuffix}`
        )
      } else {
        onToast?.(res?.error || (zh ? (isSixStems ? '6 轨分轨导出失败' : '双轨分轨导出失败') : 'Stem export failed'))
      }
    } finally {
      setStemsBusy(false)
    }
  }

  const audioPackageItems = fxStack.filter((item) => resolveFxPackageFromMap(fxPackageMap, item.kind)?.kind === 'audio')

  return (
    <>
      {/* Dual-Stem Vocal Separation (Vocals / Accompaniment Sliders + Export Stems) */}
      <CollapsibleSection
        id="voiceIso"
        title={ex.secVoiceIso}
        language={language}
        modified={voiceIso.on}
        defaultOpen={true}
        onCopySection={() => onCopySection('voiceIsolation', voiceIso, ex.secVoiceIso)}
        onPasteSection={() => {
          if (!effectSectionClipboard.voiceIsolation) return
          onUpdateClipLive({ voiceIsolation: { ...effectSectionClipboard.voiceIsolation } })
          onCommit()
          onToast?.(zh ? `已粘贴 ${ex.secVoiceIso}` : `Pasted ${ex.secVoiceIso}`)
        }}
        canPasteSection={Boolean(effectSectionClipboard.voiceIsolation)}
        onResetSection={() => {
          onUpdateClipLive({ voiceIsolation: { on: false, amount: 85, vocalGain: 100, backgroundGain: 15, sepMode: 'custom' } })
          onCommit()
        }}
        headerRight={
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={voiceIso.on}
              onChange={(e) => {
                onUpdateClipLive({ voiceIsolation: { ...voiceIso, on: e.target.checked } })
                onCommit()
              }}
            />
            {ex.lblOn}
          </label>
        }
      >
        <div data-testid="voice-isolation-section">
          <div className="param-row" style={{ gridTemplateColumns: '64px 1fr', marginBottom: 6 }}>
            <span style={{ color: 'var(--text-dim)' }}>{zh ? '分离引擎' : 'Engine'}</span>
            <select
              data-testid="stem-engine-select"
              className="search-box"
              style={{ margin: 0, height: 22, fontSize: 10.5, padding: '0 4px' }}
              value={(voiceIso.stemEngine ?? 'auto') as ExtendedStemEngineKind}
              onChange={(e) => {
                const nextEngine = e.target.value as ExtendedStemEngineKind
                onUpdateClipLive({
                  voiceIsolation: {
                    ...voiceIso,
                    on: true,
                    stemEngine: nextEngine === 'auto' ? undefined : (nextEngine as StemEngineKind)
                  }
                })
                onCommit()
              }}
            >
              <option value="auto">
                {zh ? 'Auto (优先 Spleeter FP16 ONNX)' : 'Auto (Prefer Spleeter FP16 ONNX)'}
              </option>
              <option value="bsroformer">
                {zh ? 'BS-RoFormer 纯净干声 (YuE2)' : 'BS-RoFormer Clean Vocal (YuE2)'}
              </option>
              <option value="htdemucs_6stems">
                {zh ? 'HT-Demucs 6 轨分离 (YuE2)' : 'HT-Demucs 6-Stem Split (YuE2)'}
              </option>
              <option value="spleeter">Spleeter 2-stems FP16</option>
              <option value="dsp">{zh ? '7-Stage 高精度 DSP' : '7-Stage Precision DSP'}</option>
            </select>
          </div>
          {voiceIso.on && (
            <>
              {enhanceProg && enhanceProg.active && (
                <div style={{ marginBottom: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dim)', marginBottom: 2 }}>
                    <span>{enhanceProg.stage || (zh ? '语音分离处理中…' : 'Enhancing voice…')}</span>
                    <span className="mono">{Math.round(enhanceProg.progress * 100)}%</span>
                  </div>
                  <div style={{ height: 4, borderRadius: 2, background: 'var(--stroke)', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(4, Math.round(enhanceProg.progress * 100))}%`,
                        background: 'var(--accent)',
                        transition: 'width 120ms linear'
                      }}
                    />
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                <button
                  type="button"
                  data-testid="voice-sep-mode-vocals_only"
                  className={`tool-btn ${voiceIso.sepMode === 'vocals_only' ? 'active' : ''}`}
                  style={{ flex: 1, height: 21, fontSize: 10, justifyContent: 'center' }}
                  onClick={() => {
                    onUpdateClipLive({
                      voiceIsolation: { ...voiceIso, on: true, sepMode: 'vocals_only', vocalGain: 100, backgroundGain: 0 }
                    })
                    onCommit()
                  }}
                >
                  {zh ? '仅保留人声' : 'Vocals Only'}
                </button>
                <button
                  type="button"
                  data-testid="voice-sep-mode-remove_vocals"
                  className={`tool-btn ${voiceIso.sepMode === 'remove_vocals' ? 'active' : ''}`}
                  style={{ flex: 1, height: 21, fontSize: 10, justifyContent: 'center' }}
                  onClick={() => {
                    onUpdateClipLive({
                      voiceIsolation: { ...voiceIso, on: true, sepMode: 'remove_vocals', vocalGain: 0, backgroundGain: 100 }
                    })
                    onCommit()
                  }}
                >
                  {zh ? '消除人声(伴奏)' : 'Remove Vocals'}
                </button>
              </div>
              <div className="param-row">
                <span style={{ color: 'var(--text-dim)' }}>{zh ? '人声音量' : 'Vocal Gain'}</span>
                <input
                  type="range"
                  data-testid="vocal-gain-slider"
                  min={0}
                  max={200}
                  step={1}
                  value={voiceIso.vocalGain ?? 100}
                  onChange={(e) =>
                    onUpdateClipLive({
                      voiceIsolation: {
                        ...voiceIso,
                        on: true,
                        sepMode: 'custom',
                        vocalGain: Number(e.target.value)
                      }
                    })
                  }
                  onMouseUp={onCommit}
                />
                <span className="param-val mono">{Math.round(voiceIso.vocalGain ?? 100)}%</span>
              </div>
              <div className="param-row">
                <span style={{ color: 'var(--text-dim)' }}>{zh ? '伴奏音量' : 'BG Gain'}</span>
                <input
                  type="range"
                  data-testid="background-gain-slider"
                  min={0}
                  max={200}
                  step={1}
                  value={voiceIso.backgroundGain ?? 15}
                  onChange={(e) =>
                    onUpdateClipLive({
                      voiceIsolation: {
                        ...voiceIso,
                        on: true,
                        sepMode: 'custom',
                        backgroundGain: Number(e.target.value)
                      }
                    })
                  }
                  onMouseUp={onCommit}
                />
                <span className="param-val mono">{Math.round(voiceIso.backgroundGain ?? 15)}%</span>
              </div>
              <div className="param-row">
                <span style={{ color: 'var(--text-dim)' }}>{ex.lblAmount}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={voiceIso.amount}
                  onChange={(e) => onUpdateClipLive({ voiceIsolation: { ...voiceIso, on: true, amount: Number(e.target.value) } })}
                  onMouseUp={onCommit}
                />
                <ParamValueInput
                  value={Math.round(voiceIso.amount)}
                  min={0}
                  max={100}
                  step={1}
                  display={`${Math.round(voiceIso.amount)}%`}
                  language={language}
                  onChange={(v) => onUpdateClipLive({ voiceIsolation: { ...voiceIso, on: true, amount: v } })}
                  onCommit={onCommit}
                />
              </div>
              <button
                type="button"
                data-testid="btn-export-stems"
                className="tool-btn"
                style={{ width: '100%', height: 24, fontSize: 10.5, justifyContent: 'center', marginTop: 4 }}
                disabled={stemsBusy}
                onClick={() => void handleExportStems()}
              >
                {(() => {
                  const isSix = ((voiceIso.stemEngine ?? 'auto') as ExtendedStemEngineKind) === 'htdemucs_6stems'
                  if (stemsBusy) return zh ? (isSix ? '分离 6 轨中…' : '分离双轨中…') : isSix ? 'Separating 6 stems…' : 'Separating stems…'
                  return zh
                    ? isSix
                      ? '⎇ 导出 6 轨分轨到时间线'
                      : '⎇ 导出人声 / 伴奏双轨到时间线'
                    : isSix
                      ? '⎇ Export 6 Stems to Timeline'
                      : '⎇ Export Dual Stems to Timeline'
                })()}
              </button>
            </>
          )}
        </div>
      </CollapsibleSection>

      {/* Declarative Audio FX Packages (shown on Audio tab when audio package items are attached) */}
      {audioPackageItems.length > 0 && (
        <CollapsibleSection
          id="audio-fx-packages"
          title={zh ? '音频扩展特效包 (Audio FX)' : 'Declarative Audio FX Packages'}
          language={language}
          modified={audioPackageItems.some((item) => item.enabled !== false)}
          defaultOpen={true}
        >
          <div className="fx-stack-list" data-testid="audio-fx-packages-list">
            {audioPackageItems.map((item) => {
              const pkgManifest = resolveFxPackageFromMap(fxPackageMap, item.kind)!
              const enabled = item.enabled !== false
              const intensity = item.intensity ?? 1.0
              return (
                <div key={item.id} className={`fx-stack-row${enabled ? '' : ' muted'}`}>
                  <div className="fx-stack-row-head">
                    <label className="inspector-check" style={{ gap: 5, flex: 1, minWidth: 0 }}>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => updateFxItem(item.id, { enabled: e.target.checked }, true)}
                      />
                      <span style={{ fontWeight: 500, fontSize: 11 }}>
                        {zh ? pkgManifest.nameZh || pkgManifest.name : pkgManifest.name}
                      </span>
                      <span className="fx-pkg-kind-badge mono is-audio">AUDIO</span>
                    </label>
                    <button
                      type="button"
                      className="tool-btn"
                      style={{ height: 17, fontSize: 10, padding: '0 4px', color: '#ff6b5b' }}
                      onClick={() => removeFxItem(item.id)}
                      title={zh ? '移除音频包' : 'Remove Audio FX'}
                    >
                      ×
                    </button>
                  </div>
                  <div className="param-row" style={{ marginTop: 2, gridTemplateColumns: '64px 1fr 44px' }}>
                    <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>{zh ? '强度' : 'Intensity'}</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={intensity}
                      onChange={(e) => updateFxItem(item.id, { intensity: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <span className="param-val mono">{Math.round(intensity * 100)}%</span>
                  </div>
                  {pkgManifest.params.length > 0 && (
                    <div className="fx-pkg-dynamic-params" data-testid={`fx-pkg-params-${pkgManifest.id}`}>
                      {pkgManifest.params.map((param) => {
                        const curVal =
                          typeof item.params?.[param.id] === 'number' && Number.isFinite(item.params[param.id])
                            ? item.params[param.id]
                            : param.defaultValue
                        const pLabel = zh ? param.labelZh || param.label : param.label
                        const decimals = param.step >= 1 ? 0 : param.step >= 0.1 ? 1 : 2
                        return (
                          <div key={param.id} className="param-row" style={{ gridTemplateColumns: '64px 1fr 44px' }}>
                            <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>{pLabel}</span>
                            <input
                              type="range"
                              data-testid={`fx-pkg-param-${pkgManifest.id}-${param.id}`}
                              min={param.minValue}
                              max={param.maxValue}
                              step={param.step > 0 ? param.step : 0.01}
                              value={curVal}
                              onChange={(e) =>
                                updateFxItem(item.id, {
                                  params: { ...(item.params ?? {}), [param.id]: Number(e.target.value) }
                                })
                              }
                              onMouseUp={onCommit}
                            />
                            <span className="param-val mono" style={{ fontSize: 10 }}>
                              {curVal.toFixed(decimals)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </CollapsibleSection>
      )}

      {/* One-Click Voice Clean & 8 Fun Voice FX Presets */}
      <CollapsibleSection
        id="voiceFx"
        title={zh ? '一键人声净化 · 趣味变声' : 'Voice Clean · 8 Voice FX'}
        language={language}
        modified={Boolean(voiceFx.enabled && (voiceFx.oneClickClean || voiceFx.preset !== 'none'))}
        defaultOpen={false}
        onResetSection={() => {
          onUpdateClipLive({ voiceFx: undefined })
          onCommit()
        }}
        headerRight={
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              data-testid="voice-fx-toggle"
              checked={voiceFx.enabled}
              onChange={(e) => updateVoiceFx({ enabled: e.target.checked }, true)}
            />
            {ex.lblOn}
          </label>
        }
      >
        <div data-testid="voice-fx-section">
          <div className="inspector-subrow" style={{ marginBottom: 6 }}>
            <label className="inspector-check">
              <input
                type="checkbox"
                data-testid="voice-clean-toggle"
                checked={Boolean(voiceFx.oneClickClean)}
                onChange={(e) =>
                  updateVoiceFx({
                    enabled: e.target.checked ? true : voiceFx.enabled,
                    oneClickClean: e.target.checked
                  }, true)
                }
              />
              <span>{zh ? '✨ 一键人声净化 (去混响降噪+清晰EQ)' : '✨ One-Click Voice Clean'}</span>
            </label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 6 }}>
            {VOICE_FX_PRESETS.map((vf) => (
              <button
                key={vf.id}
                type="button"
                data-testid={`voice-fx-${vf.id}`}
                className={`tool-btn ${voiceFx.preset === vf.id ? 'active' : ''}`}
                style={{ height: 22, fontSize: 10, justifyContent: 'center', padding: '0 4px' }}
                onClick={() =>
                  updateVoiceFx({
                    enabled: vf.id !== 'none' || Boolean(voiceFx.oneClickClean),
                    preset: vf.id
                  }, true)
                }
              >
                {zh ? vf.nameZh : vf.nameEn}
              </button>
            ))}
          </div>
          <div className="param-row">
            <span style={{ color: 'var(--text-dim)' }}>{zh ? '效果强度' : 'Intensity'}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={voiceFx.intensity}
              onChange={(e) => updateVoiceFx({ enabled: true, intensity: Number(e.target.value) })}
              onMouseUp={onCommit}
            />
            <span className="param-val mono">{Math.round(voiceFx.intensity)}%</span>
          </div>
          <div className="param-row">
            <span style={{ color: 'var(--text-dim)' }}>{zh ? '音调微调' : 'Pitch'}</span>
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={voiceFx.pitchSemitones ?? 0}
              onChange={(e) => updateVoiceFx({ enabled: true, pitchSemitones: Number(e.target.value) })}
              onMouseUp={onCommit}
            />
            <span className="param-val mono">{(voiceFx.pitchSemitones ?? 0) > 0 ? `+${voiceFx.pitchSemitones}` : voiceFx.pitchSemitones ?? 0} st</span>
          </div>
        </div>
      </CollapsibleSection>
    </>
  )
})
InspectorAudioFxSection.displayName = 'InspectorAudioFxSection'
