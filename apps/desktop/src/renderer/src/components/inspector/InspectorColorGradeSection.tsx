// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import { getTranslations, type AppLanguage } from '../../i18n'
import { getExtraTranslations } from '../../i18nExtra'
import type { Clip, ColorGrade, HueSaturation, LevelsAdjust, ScopeMode } from '../../types/project'
import { CollapsibleSection, ParamValueInput } from '../InspectorPrimitives'
import { VideoScopesPanel } from '../VideoScopesPanel'
import {
  BUILTIN_LOOKS,
  HUE_RANGES,
  effectSectionClipboard,
  type CopyEffectSectionFn
} from './inspectorEffectsUtils'

export interface InspectorColorGradeSectionProps {
  clip: Clip
  grade: ColorGrade
  language: AppLanguage
  scopeMode: ScopeMode
  clipboardVer: number
  onScopeModeChange: (mode: ScopeMode) => void
  onUpdateGrade: (patch: Partial<ColorGrade>) => void
  onUpdateClipLive: (patch: Partial<Clip>) => void
  onCommit: () => void
  onCopySection: CopyEffectSectionFn
  onToast?: (msg: string) => void
  onOpenGallery?: (tab: 'fx' | 'transitions' | 'looks' | 'layouts') => void
}

export const InspectorColorGradeSection: React.FC<InspectorColorGradeSectionProps> = React.memo(({
  clip,
  grade,
  language,
  scopeMode,
  clipboardVer: _clipboardVer,
  onScopeModeChange,
  onUpdateGrade,
  onUpdateClipLive,
  onCommit,
  onCopySection,
  onToast,
  onOpenGallery
}) => {
  const tr = getTranslations(language)
  const ex = getExtraTranslations(language)
  const zh = language === 'zh-CN'
  const [hueRange, setHueRange] = useState<string>('master')

  const isLegacyFaded = grade.look === 'Faded'
  const isCustomCube = Boolean(grade.look && !BUILTIN_LOOKS.includes(grade.look) && !isLegacyFaded)
  const levels: LevelsAdjust = clip.levels ?? { on: false, black: 0, white: 255, midtones: 1.0, midtonesGamma: true }
  const hueSat: HueSaturation = clip.hueSaturation ?? { on: false, shifts: {} }
  const activeShift = hueSat.shifts[hueRange] ?? { hue: 0, saturation: 0, lightness: 0 }
  const hueSatModified =
    hueSat.on && Object.values(hueSat.shifts).some((s) => s.hue !== 0 || s.saturation !== 0 || s.lightness !== 0)

  const updateHueShift = (patch: Partial<{ hue: number; saturation: number; lightness: number }>): void => {
    const nextShift = { ...activeShift, ...patch }
    const nextShifts = { ...hueSat.shifts, [hueRange]: nextShift }
    onUpdateClipLive({ hueSaturation: { on: true, shifts: nextShifts } })
  }

  const updateLevels = (patch: Partial<LevelsAdjust>): void => {
    const next: LevelsAdjust = { ...levels, ...patch, midtonesGamma: true }
    if (next.white <= next.black) next.white = Math.min(255, next.black + 1)
    onUpdateClipLive({ levels: next })
  }

  const handlePickCube = async (): Promise<void> => {
    const path = await window.directCut?.openCubeDialog()
    if (path) {
      onUpdateGrade({ look: path, lookIntensity: grade.lookIntensity || 1 })
      onCommit()
    }
  }

  return (
    <>
      {/* Look & .cube 3D LUT */}
      <CollapsibleSection
        id="look"
        title={ex.secLookLut}
        language={language}
        modified={Boolean(grade.look)}
        onCopySection={() => onCopySection('look', { look: grade.look, lookIntensity: grade.lookIntensity }, ex.secLookLut)}
        onPasteSection={() => {
          if (!effectSectionClipboard.look) return
          onUpdateGrade({ ...effectSectionClipboard.look })
          onCommit()
          onToast?.(zh ? `已粘贴 ${ex.secLookLut}` : `Pasted ${ex.secLookLut}`)
        }}
        canPasteSection={Boolean(effectSectionClipboard.look)}
        onResetSection={() => {
          onUpdateGrade({ look: undefined, lookIntensity: 1 })
          onCommit()
        }}
        headerRight={
          <div style={{ display: 'flex', gap: 3 }}>
            {grade.look && (
              <button
                type="button"
                className="tool-btn"
                style={{ height: 18, fontSize: 10, padding: '0 6px', color: '#ff6b5b' }}
                onClick={() => {
                  onUpdateGrade({ look: undefined })
                  onCommit()
                }}
                title="Clear active Look / .cube LUT"
              >
                ×
              </button>
            )}
            <button
              type="button"
              data-testid="btn-v24-auto-match-color"
              className="tool-btn"
              style={{ height: 18, fontSize: 10, padding: '0 6px' }}
              title={tr.autoMatchColor}
              onClick={async () => {
                const res = await window.directCut?.callMcpTool?.('set_grade', {
                  action: 'auto_match_timeline',
                  strength: 0.75
                })
                if (res?.ok) {
                  onToast?.(tr.autoMatchColorDone)
                } else if (res?.error) {
                  onToast?.(res.error)
                }
              }}
            >
              {tr.autoMatchColor}
            </button>
            <button
              type="button"
              data-testid="btn-v24-toggle-as-shot"
              className="tool-btn"
              style={{ height: 18, fontSize: 10, padding: '0 6px' }}
              title={tr.toggleMatchedAsShot}
              onClick={async () => {
                const res = await window.directCut?.callMcpTool?.('set_grade', {
                  action: 'toggle_as_shot',
                  mode: 'toggle'
                })
                if (res?.ok) {
                  const m = String((res.data as Record<string, unknown> | undefined)?.mode ?? 'matched')
                  onToast?.(m === 'as_shot' ? tr.colorModeAsShot : tr.colorModeMatched)
                } else if (res?.error) {
                  onToast?.(res.error)
                }
              }}
            >
              {tr.toggleMatchedAsShot}
            </button>
            <button type="button" className="tool-btn" style={{ height: 18, fontSize: 10, padding: '0 6px' }} onClick={() => void handlePickCube()}>
              +.cube
            </button>
            {onOpenGallery && (
              <button
                type="button"
                className="tool-btn"
                style={{ height: 18, fontSize: 10, padding: '0 6px' }}
                onClick={() => onOpenGallery('looks')}
                title={zh ? '在可视化画廊预览全部 14 套胶片 Look' : 'Browse all 14 Film Looks in Gallery'}
              >
                {zh ? '画廊' : 'Gallery'}
              </button>
            )}
          </div>
        }
      >
        <div className="param-row" style={{ gridTemplateColumns: '64px 1fr' }}>
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblLook}</span>
          <select
            className="search-box"
            style={{ margin: 0, height: 24, fontSize: 11 }}
            value={isCustomCube ? '__cube__' : (grade.look ?? '')}
            onChange={(e) => {
              const val = e.target.value
              if (val === '__cube__') return
              onUpdateGrade({ look: val || undefined })
              onCommit()
            }}
          >
            <option value="">{ex.lblNoneRec709}</option>
            {BUILTIN_LOOKS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
            {isLegacyFaded && <option value="Faded">Faded (Legacy)</option>}
            {isCustomCube && (
              <option value="__cube__">
                LUT: {grade.look?.split(/[\\/]/).pop()}
              </option>
            )}
          </select>
        </div>
        {grade.look && (
          <div className="param-row">
            <span style={{ color: 'var(--text-dim)' }}>{ex.lblIntensity}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={grade.lookIntensity}
              onChange={(e) => onUpdateGrade({ lookIntensity: Number(e.target.value) })}
              onMouseUp={onCommit}
            />
            <ParamValueInput
              value={Math.round(grade.lookIntensity * 100)}
              min={0}
              max={100}
              step={1}
              display={`${Math.round(grade.lookIntensity * 100)}%`}
              language={language}
              onChange={(v) => onUpdateGrade({ lookIntensity: v / 100 })}
              onCommit={onCommit}
            />
          </div>
        )}
      </CollapsibleSection>

      {/* Levels + 3-in-1 Live Video Scopes */}
      <CollapsibleSection
        id="levels"
        title={ex.secScopesLevels}
        language={language}
        modified={levels.on}
        onCopySection={() => onCopySection('levels', levels, ex.secScopesLevels)}
        onPasteSection={() => {
          if (!effectSectionClipboard.levels) return
          onUpdateClipLive({ levels: { ...effectSectionClipboard.levels } })
          onCommit()
          onToast?.(zh ? `已粘贴 ${ex.secScopesLevels}` : `Pasted ${ex.secScopesLevels}`)
        }}
        canPasteSection={Boolean(effectSectionClipboard.levels)}
        onResetSection={() => {
          onUpdateClipLive({ levels: { on: false, black: 0, white: 255, midtones: 1.0, midtonesGamma: true } })
          onCommit()
        }}
        headerRight={
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div className="scope-mode-tabs">
              {(
                [
                  ['histogram', ex.tabHist],
                  ['waveform', ex.tabWave],
                  ['parade', ex.tabParade]
                ] as const
              ).map(([modeId, label]) => (
                <button
                  key={modeId}
                  type="button"
                  className={`scope-tab-btn ${scopeMode === modeId ? 'active' : ''}`}
                  onClick={() => onScopeModeChange(modeId)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={levels.on}
                onChange={(e) => {
                  updateLevels({ on: e.target.checked })
                  onCommit()
                }}
              />
              Lv
            </label>
          </div>
        }
      >
        <VideoScopesPanel
          scopeMode={scopeMode}
          levelsOn={levels.on}
          levelsBlack={levels.black}
          levelsMidtones={levels.midtones}
          levelsWhite={levels.white}
          onDragLevels={(patch) => updateLevels({ on: true, ...patch })}
          onCommitLevels={onCommit}
        />
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblBlack}</span>
          <input
            type="range"
            min={0}
            max={240}
            step={1}
            value={levels.black}
            onChange={(e) => updateLevels({ on: true, black: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={Math.round(levels.black)}
            min={0}
            max={240}
            step={1}
            display={`${Math.round(levels.black)}`}
            language={language}
            onChange={(v) => updateLevels({ on: true, black: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{tr.midtones}</span>
          <input
            type="range"
            min={0.1}
            max={4.0}
            step={0.02}
            value={levels.midtones}
            onChange={(e) => updateLevels({ on: true, midtones: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={levels.midtones}
            min={0.1}
            max={4.0}
            step={0.02}
            display={levels.midtones.toFixed(2)}
            language={language}
            onChange={(v) => updateLevels({ on: true, midtones: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblWhite}</span>
          <input
            type="range"
            min={15}
            max={255}
            step={1}
            value={levels.white}
            onChange={(e) => updateLevels({ on: true, white: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={Math.round(levels.white)}
            min={15}
            max={255}
            step={1}
            display={`${Math.round(levels.white)}`}
            language={language}
            onChange={(v) => updateLevels({ on: true, white: v })}
            onCommit={onCommit}
          />
        </div>
      </CollapsibleSection>

      {/* 7-Range Hue / Saturation */}
      <CollapsibleSection
        id="huesat"
        title={ex.secHueSat}
        language={language}
        modified={hueSatModified}
        defaultOpen={false}
        onCopySection={() => onCopySection('hueSaturation', hueSat, ex.secHueSat)}
        onPasteSection={() => {
          if (!effectSectionClipboard.hueSaturation) return
          onUpdateClipLive({ hueSaturation: JSON.parse(JSON.stringify(effectSectionClipboard.hueSaturation)) })
          onCommit()
          onToast?.(zh ? `已粘贴 ${ex.secHueSat}` : `Pasted ${ex.secHueSat}`)
        }}
        canPasteSection={Boolean(effectSectionClipboard.hueSaturation)}
        onResetSection={() => {
          onUpdateClipLive({ hueSaturation: { on: false, shifts: {} } })
          onCommit()
        }}
        headerRight={
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={hueSat.on}
              onChange={(e) => {
                onUpdateClipLive({ hueSaturation: { ...hueSat, on: e.target.checked } })
                onCommit()
              }}
            />
            {ex.lblOn}
          </label>
        }
      >
        <div style={{ display: 'flex', gap: 3, marginBottom: 6 }}>
          {HUE_RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`tool-btn ${hueRange === r.id ? 'active' : ''}`}
              style={{ flex: 1, height: 20, fontSize: 10, padding: 0 }}
              onClick={() => setHueRange(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblHue}</span>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={activeShift.hue}
            onChange={(e) => updateHueShift({ hue: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={Math.round(activeShift.hue)}
            min={-180}
            max={180}
            step={1}
            display={`${Math.round(activeShift.hue)}°`}
            language={language}
            onChange={(v) => updateHueShift({ hue: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblSat}</span>
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={activeShift.saturation}
            onChange={(e) => updateHueShift({ saturation: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={Math.round(activeShift.saturation)}
            min={-100}
            max={100}
            step={1}
            display={`${Math.round(activeShift.saturation)}`}
            language={language}
            onChange={(v) => updateHueShift({ saturation: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblLight}</span>
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={activeShift.lightness}
            onChange={(e) => updateHueShift({ lightness: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={Math.round(activeShift.lightness)}
            min={-100}
            max={100}
            step={1}
            display={`${Math.round(activeShift.lightness)}`}
            language={language}
            onChange={(v) => updateHueShift({ lightness: v })}
            onCommit={onCommit}
          />
        </div>
      </CollapsibleSection>
    </>
  )
})
InspectorColorGradeSection.displayName = 'InspectorColorGradeSection'
