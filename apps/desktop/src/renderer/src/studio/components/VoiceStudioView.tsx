// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { StudioIcon } from '../../components/Icons'
import { PromptTextInput } from '../../components/PromptInput'
import { useStudioI18n } from '../../i18nStudio'
import type {
  VoiceEmotionMode,
  VoiceQcReport,
  VoiceReverbPreset,
  VoiceStatusSnapshot,
  VoiceTargetGender
} from '../../../../shared/voiceStudioTypes'
import { clampIndexTtsEmoVector } from '../../../../shared/voiceQcEngine'
import type { StudioAsset, StudioShot } from '../studioTypes'
import { SoundTaskTabs } from './SoundTaskTabs'

export type VoiceWorkbenchMode = 'design' | 'clone' | 'indextts' | 'combo'
type VoiceRightTab = 'qc' | 'bible' | 'shots'

export interface VoiceStudioViewProps {
  lang?: string
  assets: StudioAsset[]
  shots: StudioShot[]
  onOpenSettings: () => void
  onRefreshState: () => Promise<void>
  onNotify: (msg: string, err?: boolean) => void
  onOpenMusicStudio?: () => void
  onImportAudioToTimeline?: (filePath: string) => Promise<void> | void
}

const EMO_KEYS = [
  'voiceEmoHappy',
  'voiceEmoAngry',
  'voiceEmoSad',
  'voiceEmoAfraid',
  'voiceEmoDisgusted',
  'voiceEmoMelancholic',
  'voiceEmoSurprised',
  'voiceEmoCalm'
] as const

export const VoiceStudioView: React.FC<VoiceStudioViewProps> = ({
  shots,
  onOpenSettings,
  onRefreshState,
  onNotify,
  onOpenMusicStudio,
  onImportAudioToTimeline
}) => {
  const { t } = useStudioI18n()
  const [status, setStatus] = useState<VoiceStatusSnapshot | null>(null)
  const [mode, setMode] = useState<VoiceWorkbenchMode>('combo')
  const [rightTab, setRightTab] = useState<VoiceRightTab>('qc')
  const [busy, setBusy] = useState(false)

  const [speaker, setSpeaker] = useState('')
  const [language, setLanguage] = useState<'zh' | 'en' | 'ja' | 'ko'>('zh')
  const [targetGender, setTargetGender] = useState<VoiceTargetGender>('female_adult')
  const [voiceDesc, setVoiceDesc] = useState('')
  const [displayText, setDisplayText] = useState('')
  const [ttsText, setTtsText] = useState('')
  const [refAudioPath, setRefAudioPath] = useState('')
  const [promptText, setPromptText] = useState('')
  const [emoMode, setEmoMode] = useState<VoiceEmotionMode>('inherit')
  const [emoAudioPrompt, setEmoAudioPrompt] = useState('')
  const [emoText, setEmoText] = useState('')
  const [emoVec, setEmoVec] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0.2])
  const [durationFactor, setDurationFactor] = useState(1.0)
  const [reverbPreset, setReverbPreset] = useState<VoiceReverbPreset>('none')
  const [masterPostprocess, setMasterPostprocess] = useState(true)
  const [autoLipSync, setAutoLipSync] = useState(false)
  const [addToTimeline, setAddToTimeline] = useState(false)

  const [lastWavPath, setLastWavPath] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')
  const [lastReused, setLastReused] = useState<boolean | null>(null)
  const [qcReport, setQcReport] = useState<VoiceQcReport | null>(null)
  const [bibleId, setBibleId] = useState('')

  const callVoice = useCallback(async (args: Record<string, unknown>) => {
    const fn = window.directCut?.callMcpTool
    if (!fn) return null
    return fn('manage_voice_studio', args)
  }, [])

  const loadStatus = useCallback(async () => {
    const res = await callVoice({ action: 'status' })
    if (res?.ok && res.data) {
      setStatus(res.data as unknown as VoiceStatusSnapshot)
    }
  }, [callVoice])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const loadAudioPreview = useCallback(async (filePath: string) => {
    try {
      const api = (window.directCut as unknown as {
        readAudioPreviewDataUrl?: (p: string) => Promise<{ ok: boolean; dataUrl?: string }>
      })?.readAudioPreviewDataUrl
      if (!api) return
      const res = await api(filePath)
      if (res?.ok && res.dataUrl) setPreviewUrl(res.dataUrl)
    } catch {
      // non-fatal preview failure
    }
  }, [])

  const statusBadge = useMemo(() => {
    if (!status || status.isolated || status.statusText === 'isolated') {
      return { text: t('voiceStatusIsolated'), cls: 'is-muted' }
    }
    if (status.statusText === 'ready') return { text: t('voiceStatusReady'), cls: 'is-ready' }
    if (status.statusText === 'partial') return { text: t('voiceStatusPartial'), cls: 'is-warn' }
    return { text: t('voiceStatusUnconfigured'), cls: 'is-muted' }
  }, [status, t])

  const dialogueShots = useMemo(
    () => shots.filter((s) => Boolean((s.dialogue || '').trim())),
    [shots]
  )
  const currentAudioPath = lastWavPath || refAudioPath.trim()

  const emoGuard = useMemo(() => clampIndexTtsEmoVector(emoVec), [emoVec])

  const handlePickRef = async (setter: (p: string) => void) => {
    try {
      const picker = (window.directCut as unknown as { pickAudioRefFile?: () => Promise<string | null> })?.pickAudioRefFile
      if (picker) {
        const picked = await picker()
        if (picked) setter(picked)
      }
    } catch {
      // ignore cancel
    }
  }

  const handleUnload = async () => {
    setBusy(true)
    try {
      const res = await callVoice({ action: 'unload' })
      if (res?.ok) onNotify(t('voiceUnloadedToast'), false)
      await loadStatus()
    } finally {
      setBusy(false)
    }
  }

  const handleRunPrimary = async () => {
    if (busy) return
    setBusy(true)
    try {
      let res
      if (mode === 'design') {
        res = await callVoice({
          action: 'design_voice',
          speaker: speaker.trim() || 'character',
          voice_description: voiceDesc.trim(),
          text: displayText.trim(),
          language,
          target_gender: targetGender,
          master_postprocess: masterPostprocess
        })
      } else if (mode === 'clone') {
        res = await callVoice({
          action: 'clone_voice',
          speaker: speaker.trim() || undefined,
          text: displayText.trim(),
          tts_text: ttsText.trim() || undefined,
          prompt_wav_path: refAudioPath.trim(),
          prompt_text: promptText.trim() || undefined,
          language,
          target_gender: targetGender,
          reverb_preset: reverbPreset
        })
      } else {
        res = await callVoice({
          action: 'synthesize_line',
          engine: mode === 'combo' ? 'voxcpm2_indextts' : 'indextts',
          speaker: speaker.trim() || undefined,
          text: displayText.trim(),
          tts_text: ttsText.trim() || undefined,
          language,
          voice_description: voiceDesc.trim() || undefined,
          speaker_audio_path: refAudioPath.trim() || undefined,
          emo_mode: emoMode,
          emo_audio_prompt: emoMode === 'audio' ? emoAudioPrompt.trim() || undefined : undefined,
          emo_vector: emoMode === 'vector' ? emoGuard.vector : undefined,
          emo_text: emoMode === 'text' ? emoText.trim() || undefined : undefined,
          duration_factor: durationFactor,
          target_gender: targetGender,
          master_postprocess: masterPostprocess,
          reverb_preset: reverbPreset,
          add_to_timeline: addToTimeline,
          trigger_lip_sync: autoLipSync
        })
      }
      const d = (res?.data ?? {}) as Record<string, unknown>
      if (!res?.ok || d.ok === false) {
        onNotify(String(d.error || res?.error || 'Voice generation failed'), true)
        return
      }
      if (typeof d.wavPath === 'string' && d.wavPath) {
        setLastWavPath(d.wavPath)
        if (mode === 'design') setRefAudioPath(d.wavPath)
        void loadAudioPreview(d.wavPath)
      }
      if (typeof d.reusedWorker === 'boolean') setLastReused(d.reusedWorker)
      if (d.qc && typeof d.qc === 'object') {
        setQcReport(d.qc as VoiceQcReport)
      }
      setRightTab('qc')
      await loadStatus()
      if (addToTimeline || autoLipSync) await onRefreshState()
    } finally {
      setBusy(false)
    }
  }

  const handleRunQcOnly = async () => {
    setBusy(true)
    try {
      const target = lastWavPath || refAudioPath.trim()
      const res = await callVoice({
        action: 'analyze_voice_qc',
        audio_path: target || undefined,
        text: displayText.trim(),
        language,
        target_gender: targetGender
      })
      if (res?.ok && res.data) {
        setQcReport(res.data as unknown as VoiceQcReport)
        setRightTab('qc')
      }
    } finally {
      setBusy(false)
    }
  }

  const handleBindBible = async () => {
    if (!bibleId.trim() || !speaker.trim()) return
    setBusy(true)
    try {
      const res = await callVoice({
        action: 'bind_bible_voice',
        bible_id: bibleId.trim(),
        character_name: speaker.trim(),
        speaker_audio_path: refAudioPath.trim() || lastWavPath || undefined,
        voice_description: voiceDesc.trim() || undefined,
        median_f0_hz: qcReport?.medianF0Hz ?? 0,
        engine: mode === 'clone' ? 'voxcpm2' : 'indextts'
      })
      if (!res?.ok) onNotify(String(res?.error || 'Bind failed'), true)
    } finally {
      setBusy(false)
    }
  }

  const handleBatchShots = async () => {
    setBusy(true)
    try {
      const res = await callVoice({
        action: 'batch_synthesize_shots',
        engine: mode === 'combo' ? 'voxcpm2_indextts' : 'indextts',
        language,
        speaker: speaker.trim() || undefined,
        speaker_audio_path: refAudioPath.trim() || undefined,
        voice_description: voiceDesc.trim() || undefined,
        reverb_preset: reverbPreset
      })
      if (!res?.ok) onNotify(String(res?.error || 'Batch failed'), true)
      await onRefreshState()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="voice-studio-root" data-testid="view-voice-studio">
      <SoundTaskTabs
        active="voice"
        onChange={(task) => {
          if (task === 'music') onOpenMusicStudio?.()
        }}
      />
      <div className="voice-studio-header">
        <div className="voice-studio-heading">
          <div className="voice-studio-title">
            <StudioIcon name="mic" size={14} />
            <span>{t('voiceStudioTitle')}</span>
          </div>
          <span className={`voice-status-badge ${statusBadge.cls}`} data-testid="voice-status-badge">
            {statusBadge.text}
          </span>
          {lastReused !== null && (
            <span className="voice-worker-pill">
              {lastReused ? t('voiceReusedBadge') : t('voiceColdBadge')}
            </span>
          )}
        </div>
        <div className="voice-studio-actions">
          <button
            type="button"
            className="tool-btn"
            data-testid="voice-btn-refresh"
            disabled={busy}
            onClick={() => void loadStatus()}
          >
            <StudioIcon name="refresh" size={12} />
            <span>{t('voiceBtnRefresh')}</span>
          </button>
          <button
            type="button"
            className="tool-btn"
            data-testid="voice-btn-unload"
            disabled={busy}
            onClick={() => void handleUnload()}
          >
            <StudioIcon name="shield" size={12} />
            <span>{t('voiceBtnUnload')}</span>
          </button>
          <button type="button" className="tool-btn" onClick={onOpenSettings}>
            <StudioIcon name="sliders" size={12} />
            <span>{t('voiceOpenSettingsBtn')}</span>
          </button>
        </div>
      </div>

      <div className="voice-studio-grid">
        {/* Left column: composer & controls */}
        <section className="voice-studio-card">
          <div className="voice-mode-bar" data-testid="voice-mode-bar">
            {(['combo', 'design', 'clone', 'indextts'] as VoiceWorkbenchMode[]).map((m) => (
              <button
                key={m}
                type="button"
                data-testid={`voice-mode-${m}`}
                className={`voice-mode-chip ${mode === m ? 'is-active' : ''}`}
                onClick={() => setMode(m)}
              >
                {m === 'combo'
                  ? t('voiceModeCombo')
                  : m === 'design'
                    ? t('voiceModeDesign')
                    : m === 'clone'
                      ? t('voiceModeClone')
                      : t('voiceModeIndexTts')}
              </button>
            ))}
          </div>

          <div className="voice-row-3">
            <label className="voice-field">
              <span>{t('voiceSpeakerLabel')}</span>
              <input
                className="input"
                data-testid="voice-speaker-input"
                value={speaker}
                placeholder={t('voiceSpeakerPlaceholder')}
                onChange={(e) => setSpeaker(e.target.value)}
              />
            </label>
            <label className="voice-field">
              <span>{t('voiceLangLabel')}</span>
              <select
                className="input"
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'zh' | 'en' | 'ja' | 'ko')}
              >
                <option value="zh">zh</option>
                <option value="en">en</option>
                <option value="ja">ja</option>
                <option value="ko">ko</option>
              </select>
            </label>
            <label className="voice-field">
              <span>{t('voiceGenderLabel')}</span>
              <select
                className="input"
                value={targetGender}
                onChange={(e) => setTargetGender(e.target.value as VoiceTargetGender)}
              >
                <option value="female_adult">{t('voiceGenderFemale')}</option>
                <option value="male_adult">{t('voiceGenderMale')}</option>
                <option value="neutral">{t('voiceGenderNeutral')}</option>
              </select>
            </label>
          </div>

          {(mode === 'design' || mode === 'combo') && (
            <label className="voice-field">
              <span>{t('voiceDescLabel')}</span>
              <input
                className="input"
                data-testid="voice-desc-input"
                value={voiceDesc}
                placeholder={t('voiceDescPlaceholder')}
                onChange={(e) => setVoiceDesc(e.target.value)}
              />
            </label>
          )}

          <label className="voice-field">
            <span>{t('voiceTextLabel')}</span>
            <textarea
              className="input voice-textarea"
              data-testid="voice-text-input"
              rows={2}
              value={displayText}
              placeholder={t('voiceTextPlaceholder')}
              onChange={(e) => setDisplayText(e.target.value)}
            />
          </label>

          {mode !== 'design' && (
            <label className="voice-field">
              <span>{t('voiceTtsTextLabel')}</span>
              <input
                className="input"
                data-testid="voice-ttstext-input"
                value={ttsText}
                placeholder={t('voiceTtsTextPlaceholder')}
                onChange={(e) => setTtsText(e.target.value)}
              />
            </label>
          )}

          {mode !== 'design' && (
            <div className="voice-field">
              <span>{t('voiceRefAudioLabel')}</span>
              <div className="voice-input-row">
                <input
                  className="input"
                  data-testid="voice-ref-input"
                  value={refAudioPath}
                  placeholder={t('voiceRefAudioPlaceholder')}
                  onChange={(e) => setRefAudioPath(e.target.value)}
                />
                <button type="button" className="tool-btn" onClick={() => void handlePickRef(setRefAudioPath)}>
                  {t('voiceBtnPickAudio')}
                </button>
              </div>
            </div>
          )}

          {mode === 'clone' && (
            <label className="voice-field">
              <span>{t('voicePromptTextLabel')}</span>
              <PromptTextInput
                className="input"
                data-testid="voice-prompt-text-input"
                value={promptText}
                onChange={setPromptText}
              />
            </label>
          )}

          {(mode === 'indextts' || mode === 'combo') && (
            <div className="voice-row-3">
              <label className="voice-field">
                <span>{t('voiceEmoModeLabel')}</span>
                <select
                  className="input"
                  data-testid="voice-emo-mode-select"
                  value={emoMode}
                  onChange={(e) => setEmoMode(e.target.value as VoiceEmotionMode)}
                >
                  <option value="inherit">{t('voiceEmoInherit')}</option>
                  <option value="audio">{t('voiceEmoAudio')}</option>
                  <option value="vector">{t('voiceEmoVector')}</option>
                  <option value="text">{t('voiceEmoText')}</option>
                </select>
              </label>
              <label className="voice-field">
                <span>{t('voiceDurationFactorLabel')}</span>
                <input
                  className="input"
                  type="number"
                  min={0.85}
                  max={1.25}
                  step={0.05}
                  value={durationFactor}
                  onChange={(e) => setDurationFactor(Number(e.target.value) || 1.0)}
                />
              </label>
              <label className="voice-field">
                <span>{t('voiceReverbLabel')}</span>
                <select
                  className="input"
                  value={reverbPreset}
                  onChange={(e) => setReverbPreset(e.target.value as VoiceReverbPreset)}
                >
                  <option value="none">{t('voiceReverbNone')}</option>
                  <option value="room_045s">{t('voiceReverbRoom')}</option>
                  <option value="stage_pa_15s">{t('voiceReverbStage')}</option>
                </select>
              </label>
            </div>
          )}

          {(mode === 'indextts' || mode === 'combo') && emoMode === 'audio' && (
            <div className="voice-input-row">
              <PromptTextInput
                className="input"
                data-testid="voice-emo-audio-prompt-input"
                value={emoAudioPrompt}
                placeholder={t('voiceEmoAudio')}
                onChange={setEmoAudioPrompt}
              />
              <button type="button" className="tool-btn" onClick={() => void handlePickRef(setEmoAudioPrompt)}>
                {t('voiceBtnPickAudio')}
              </button>
            </div>
          )}

          {(mode === 'indextts' || mode === 'combo') && emoMode === 'text' && (
            <PromptTextInput
              className="input"
              data-testid="voice-emo-text-prompt-input"
              value={emoText}
              placeholder={t('voiceEmoText')}
              onChange={setEmoText}
            />
          )}

          {(mode === 'indextts' || mode === 'combo') && emoMode === 'vector' && (
            <div className="voice-emo-grid" data-testid="voice-emo-sliders">
              {EMO_KEYS.map((key, idx) => (
                <label key={key} className="voice-emo-cell">
                  <span>{t(key)} {emoVec[idx].toFixed(2)}</span>
                  <input
                    type="range"
                    min={0}
                    max={0.8}
                    step={0.02}
                    value={emoVec[idx]}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      setEmoVec((prev) => prev.map((x, i) => (i === idx ? val : x)))
                    }}
                  />
                </label>
              ))}
              {emoGuard.clamped && (
                <div className="voice-hint-warn">{t('voiceEmoClampHint')}</div>
              )}
            </div>
          )}

          <div className="voice-toggles-row">
            <label className="voice-check">
              <input
                type="checkbox"
                checked={masterPostprocess}
                onChange={(e) => setMasterPostprocess(e.target.checked)}
              />
              <span>{t('voiceMasterToggle')}</span>
            </label>
          </div>

          <div className="voice-primary-bar">
            <button
              type="button"
              className="tool-btn primary"
              data-testid="voice-btn-run"
              disabled={busy}
              onClick={() => void handleRunPrimary()}
            >
              <StudioIcon name="mic" size={12} />
              <span>{mode === 'design' ? t('voiceBtnRunDesign') : t('voiceBtnRunSynth')}</span>
            </button>
            <button
              type="button"
              className="tool-btn"
              data-testid="voice-btn-qc"
              disabled={busy}
              onClick={() => void handleRunQcOnly()}
            >
              <StudioIcon name="check" size={12} />
              <span>{t('voiceBtnRunQc')}</span>
            </button>
          </div>

          <div className="voice-note-footer">{t('voiceZeroBundleNote')}</div>
        </section>

        {/* Right column: tabs (QC / Bible / Shots) */}
        <section className="voice-studio-card">
          <div className="voice-tabs-bar">
            <button
              type="button"
              data-testid="voice-tab-qc"
              className={`voice-tab-btn ${rightTab === 'qc' ? 'is-active' : ''}`}
              onClick={() => setRightTab('qc')}
            >
              {t('voiceTabQc')}
            </button>
            <button
              type="button"
              data-testid="voice-tab-bible"
              className={`voice-tab-btn ${rightTab === 'bible' ? 'is-active' : ''}`}
              onClick={() => setRightTab('bible')}
            >
              {t('voiceTabBible')}
            </button>
            <button
              type="button"
              data-testid="voice-tab-shots"
              className={`voice-tab-btn ${rightTab === 'shots' ? 'is-active' : ''}`}
              onClick={() => setRightTab('shots')}
            >
              {t('voiceTabShots')}
            </button>
          </div>

          {rightTab === 'qc' && (
            <div className="voice-tab-pane" data-testid="voice-pane-qc">
              {previewUrl && (
                <audio controls src={previewUrl} style={{ width: '100%' }} />
              )}
              {currentAudioPath && (
                <div className="voice-output-strip" data-testid="voice-output-strip">
                  <div className="voice-output-path" title={currentAudioPath}>
                    <span>{t('voiceOutputTitle')}</span>
                    <span className="mono">{currentAudioPath}</span>
                  </div>
                  <div className="voice-output-actions">
                    <button
                      type="button"
                      className="tool-btn"
                      data-testid="voice-output-reveal"
                      onClick={() => void window.directCut?.showExportInFolder?.(currentAudioPath)}
                    >
                      {t('voiceOutputReveal')}
                    </button>
                    <button
                      type="button"
                      className="tool-btn primary"
                      data-testid="voice-output-send-timeline"
                      disabled={busy || !onImportAudioToTimeline}
                      onClick={async () => {
                        if (!onImportAudioToTimeline || !currentAudioPath) return
                        await onImportAudioToTimeline(currentAudioPath)
                        onNotify(t('voiceOutputSent'), false)
                      }}
                    >
                      {t('voiceOutputSendTimeline')}
                    </button>
                  </div>
                </div>
              )}
              {!qcReport ? (
                <div className="voice-empty">{t('voiceQcEmpty')}</div>
              ) : (
                <div className="voice-qc-box" data-testid="voice-qc-metrics">
                  <div className={`voice-qc-verdict is-${qcReport.verdict}`}>
                    {qcReport.verdict === 'pass'
                      ? t('voiceQcVerdictPass')
                      : qcReport.verdict === 'warn'
                        ? t('voiceQcVerdictWarn')
                        : t('voiceQcVerdictFail')}
                  </div>
                  <div className="voice-qc-grid">
                    <div>
                      <span className="k">{t('voiceQcCps')}</span>
                      <span className="v">{qcReport.effectiveCps ?? qcReport.effectiveWpm ?? '--'}</span>
                    </div>
                    <div>
                      <span className="k">{t('voiceQcRatio')}</span>
                      <span className="v">
                        {qcReport.speakingRatio !== undefined ? `${Math.round(qcReport.speakingRatio * 100)}%` : '--'}
                      </span>
                    </div>
                    <div>
                      <span className="k">{t('voiceQcF0')}</span>
                      <span className="v">{qcReport.medianF0Hz !== undefined ? `${qcReport.medianF0Hz} Hz` : '--'}</span>
                    </div>
                    <div>
                      <span className="k">{t('voiceQcSampleRate')}</span>
                      <span className="v">{qcReport.sampleRate ? `${qcReport.sampleRate} Hz` : '--'}</span>
                    </div>
                    <div>
                      <span className="k">{t('voiceQcPeak')}</span>
                      <span className="v">{qcReport.peakDbfs !== undefined ? `${qcReport.peakDbfs} dBFS` : '--'}</span>
                    </div>
                    <div>
                      <span className="k">{t('voiceQcDuration')}</span>
                      <span className="v">{qcReport.durationSec.toFixed(2)}s</span>
                    </div>
                  </div>
                  {qcReport.issues.length > 0 && (
                    <ul className="voice-qc-list">
                      {qcReport.issues.map((it) => (
                        <li key={it}>{it}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {rightTab === 'bible' && (
            <div className="voice-tab-pane" data-testid="voice-pane-bible">
              <div className="voice-input-row">
                <input
                  className="input"
                  value={bibleId}
                  placeholder={t('voiceBibleIdPlaceholder')}
                  onChange={(e) => setBibleId(e.target.value)}
                />
                <button type="button" className="tool-btn primary" disabled={busy} onClick={() => void handleBindBible()}>
                  {t('voiceBibleBindBtn')}
                </button>
              </div>
              <div className="voice-empty">{t('voiceBibleEmpty')}</div>
            </div>
          )}

          {rightTab === 'shots' && (
            <div className="voice-tab-pane" data-testid="voice-pane-shots">
              <div className="voice-toggles-row">
                <label className="voice-check">
                  <input type="checkbox" checked={autoLipSync} onChange={(e) => setAutoLipSync(e.target.checked)} />
                  <span>{t('voiceShotsLipSyncLabel')}</span>
                </label>
                <label className="voice-check">
                  <input type="checkbox" checked={addToTimeline} onChange={(e) => setAddToTimeline(e.target.checked)} />
                  <span>{t('voiceShotsTimelineLabel')}</span>
                </label>
                <button type="button" className="tool-btn primary" disabled={busy} onClick={() => void handleBatchShots()}>
                  {t('voiceShotsBatchBtn')}
                </button>
              </div>
              {dialogueShots.length === 0 ? (
                <div className="voice-empty">{t('voiceShotsEmpty')}</div>
              ) : (
                <div className="voice-shots-list">
                  {dialogueShots.map((sh) => (
                    <div key={sh.id} className="voice-shot-item">
                      <span className="voice-shot-id">{sh.title || sh.code || sh.id.slice(0, 8)}</span>
                      <span className="voice-shot-text">{sh.dialogue}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
