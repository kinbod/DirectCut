// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { StudioIcon } from '../../components/Icons'
import { PromptTextInput } from '../../components/PromptInput'
import type { AppLanguage } from '../../i18n'
import { useStudioI18n, type StudioTranslationKey } from '../../i18nStudio'
import type {
  AceFlashBackend,
  AceFlashVariant,
  AceStepMode,
  MusicEnginePresetId,
  MusicEnginePresetMeta
} from '../../../../shared/musicStudioTypes'
import {
  CLASSIC_CHORD_PROGRESSIONS,
  MUSIC_STYLE_INSPIRATIONS,
  resolveChordSymbols,
  type StyleInspirationPreset
} from '../../../../shared/songwritingEngine'

export interface PendingInstallState {
  engine: string
  model: string
  missingGb?: number
  licenseUrl?: string
}

export interface MusicComposerPopoverProps {
  lang?: AppLanguage
  open: boolean
  onToggleOpen: () => void
  stylePrompt: string
  onChangeStylePrompt: (val: string) => void
  inspirationPrompt: string
  onChangeInspirationPrompt: (val: string) => void
  onAiDraftSong: () => void
  onApplyInspirationPreset: (preset: StyleInspirationPreset) => void
  activeInspirationId: string
  mode: 'song' | 'instrumental' | 'cover'
  onChangeMode: (m: 'song' | 'instrumental' | 'cover') => void
  durationSec: number
  onChangeDurationSec: (n: number) => void
  batchSize: number
  onChangeBatchSize: (n: number) => void
  bpm: number
  onChangeBpm: (n: number) => void
  keySignature: string
  onChangeKeySignature: (k: string) => void
  chordPresetId: string
  onChangeChordPresetId: (id: string) => void
  onAuditionChords: () => void
  enginePreset: MusicEnginePresetId
  onSelectPreset: (id: MusicEnginePresetId) => void
  enginePresetsMeta: MusicEnginePresetMeta[]
  aceBackend: AceFlashBackend
  onChangeAceBackend: (b: AceFlashBackend) => void
  aceVariant: AceFlashVariant
  onChangeAceVariant: (v: AceFlashVariant) => void
  loopDepth: number
  onChangeLoopDepth: (d: number) => void
  acestepMode: AceStepMode
  onChangeAcestepMode: (m: AceStepMode) => void
  loras: Array<{ id: string; name: string }>
  selectedLora: string
  onChangeSelectedLora: (id: string) => void
  harmonyGuard: boolean
  onChangeHarmonyGuard: (v: boolean) => void
  autoImportTimeline: boolean
  onChangeAutoImportTimeline: (v: boolean) => void
  pendingInstall: PendingInstallState | null
  onRequestInstallRecipe: () => void
  onConfirmInstallRecipe: () => void
  onCancelInstallRecipe: () => void
  busyAction: string | null
  onCreateSong: () => void
}

const PRESET_SHORT: ReadonlyArray<{
  id: MusicEnginePresetId
  testId: string
  labelKey: StudioTranslationKey
}> = [
  { id: 'ace_compose_yue2_render', testId: 'music-preset-combo', labelKey: 'musicPresetCombo' },
  { id: 'ace_flash', testId: 'music-preset-ace-flash', labelKey: 'musicPresetAceFlash' },
  { id: 'yue2', testId: 'music-preset-yue2', labelKey: 'musicPresetYue2' },
  { id: 'minimax_music3', testId: 'music-preset-minimax', labelKey: 'musicPresetMinimax' },
  { id: 'acestep_1_5', testId: 'music-preset-acestep', labelKey: 'musicPresetAcestep' }
]

const KEY_OPTIONS = ['C Major', 'D Major', 'Eb Major', 'E Major', 'F Major', 'G Major', 'A Major', 'Bb Major']

export const MusicComposerPopover: React.FC<MusicComposerPopoverProps> = ({
  lang,
  open,
  onToggleOpen,
  stylePrompt,
  onChangeStylePrompt,
  inspirationPrompt,
  onChangeInspirationPrompt,
  onAiDraftSong,
  onApplyInspirationPreset,
  activeInspirationId,
  mode,
  onChangeMode,
  durationSec,
  onChangeDurationSec,
  batchSize,
  onChangeBatchSize,
  bpm,
  onChangeBpm,
  keySignature,
  onChangeKeySignature,
  chordPresetId,
  onChangeChordPresetId,
  onAuditionChords,
  enginePreset,
  onSelectPreset,
  enginePresetsMeta,
  aceBackend,
  onChangeAceBackend,
  aceVariant,
  onChangeAceVariant,
  loopDepth,
  onChangeLoopDepth,
  acestepMode,
  onChangeAcestepMode,
  loras,
  selectedLora,
  onChangeSelectedLora,
  harmonyGuard,
  onChangeHarmonyGuard,
  autoImportTimeline,
  onChangeAutoImportTimeline,
  pendingInstall,
  onRequestInstallRecipe,
  onConfirmInstallRecipe,
  onCancelInstallRecipe,
  busyAction,
  onCreateSong
}) => {
  const { t } = useStudioI18n(lang)
  const isZh = lang === 'zh-CN'
  const isBusy = Boolean(busyAction)
  const [showAdvanced, setShowAdvanced] = React.useState(false)

  const chordSymbols = React.useMemo(
    () => resolveChordSymbols(keySignature, chordPresetId),
    [keySignature, chordPresetId]
  )
  const activePresetMeta = React.useMemo(
    () => enginePresetsMeta.find((m) => m.id === enginePreset) ?? null,
    [enginePreset, enginePresetsMeta]
  )
  const activePresetLabel = React.useMemo(() => {
    const def = PRESET_SHORT.find((p) => p.id === enginePreset) ?? PRESET_SHORT[0]
    return t(def.labelKey)
  }, [enginePreset, t])

  return (
    <div className="ms-dock-wrap" data-testid="music-composer-dock">
      {open && (
        <div className="ms-popover" data-testid="music-composer-popover">
          <div className="ms-pop-head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: 'var(--ms-gold)'
                }}
              />
              <span>{t('musicPopTitle')}</span>
            </span>
            <button
              type="button"
              className="ms-mode-link"
              data-testid="music-popover-close-btn"
              onClick={onToggleOpen}
            >
              {t('musicPopCollapse')}
            </button>
          </div>

          {/* Row 1: AI one-line song inspiration */}
          <div className="ms-pop-insp-row">
            <StudioIcon name="spark" size={14} />
            <PromptTextInput
              type="text"
              className="ms-pop-insp-input"
              data-testid="music-ai-inspiration-input"
              value={inspirationPrompt}
              lang={lang}
              placeholder={t('musicPopInspPh')}
              onChange={onChangeInspirationPrompt}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isBusy) onAiDraftSong()
              }}
            />
            <button
              type="button"
              className="ms-chip active"
              data-testid="music-ai-draft-song-btn"
              disabled={isBusy}
              onClick={onAiDraftSong}
            >
              {busyAction === 'write_song' ? t('musicAiWriting') : t('musicAiDraftBtn')}
            </button>
          </div>

          {/* Row 2: Style inspiration chips */}
          <div className="ms-pop-chips" data-testid="music-inspiration-chips">
            {MUSIC_STYLE_INSPIRATIONS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`music-insp-${preset.id}`}
                className={`ms-chip ${activeInspirationId === preset.id ? 'active' : ''}`}
                onClick={() => onApplyInspirationPreset(preset)}
              >
                {isZh ? preset.nameZh : preset.nameEn}
              </button>
            ))}
          </div>

          {/* Row 3: Mode + Duration + Takes + Chord progression audition */}
          <div className="ms-pop-params-row">
            <div className="ms-seg" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'song'}
                data-testid="music-mode-song"
                className={`ms-seg-btn ${mode === 'song' ? 'active' : ''}`}
                onClick={() => onChangeMode('song')}
              >
                {t('musicModeSong')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'instrumental'}
                data-testid="music-mode-instrumental"
                className={`ms-seg-btn ${mode === 'instrumental' ? 'active' : ''}`}
                onClick={() => onChangeMode('instrumental')}
              >
                {t('musicModeInstrumental')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'cover'}
                data-testid="music-mode-cover"
                className={`ms-seg-btn ${mode === 'cover' ? 'active' : ''}`}
                onClick={() => onChangeMode('cover')}
              >
                {t('musicModeCover')}
              </button>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--ms-ink-dim)' }}>
              <span>{t('musicDurationLabel')}</span>
              <input
                type="number"
                min={15}
                max={360}
                className="ms-mini-num mono"
                data-testid="music-duration-input"
                value={durationSec}
                onChange={(e) => onChangeDurationSec(Math.max(15, Math.min(360, Number(e.target.value) || 120)))}
              />
            </label>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--ms-ink-dim)' }}>
              <span>BPM</span>
              <input
                type="number"
                min={50}
                max={200}
                className="ms-mini-num mono"
                data-testid="music-bpm-input"
                value={bpm}
                onChange={(e) => onChangeBpm(Math.max(50, Math.min(200, Number(e.target.value) || 96)))}
              />
            </label>

            <div className="ms-chord-pill" data-testid="music-chord-bar">
              <select
                className="inspector-select"
                style={{ height: 22, border: 'none', background: 'transparent', padding: '0 2px', fontSize: 11 }}
                data-testid="music-chord-select"
                value={chordPresetId}
                onChange={(e) => onChangeChordPresetId(e.target.value)}
              >
                {CLASSIC_CHORD_PROGRESSIONS.map((cp) => (
                  <option key={cp.id} value={cp.id}>
                    {cp.numerals} · {isZh ? cp.nameZh : cp.nameEn}
                  </option>
                ))}
              </select>
              <span className="mono" style={{ color: 'var(--ms-ink)', fontSize: 11 }}>
                {chordSymbols.join(' - ')}
              </span>
              <button
                type="button"
                className="ms-chord-play"
                data-testid="music-chord-audition-btn"
                onClick={onAuditionChords}
              >
                <StudioIcon name="play" size={10} />
                <span>{t('musicChordAuditionBtn')}</span>
              </button>
            </div>
          </div>

          {/* Row 4: Five-tier local engines + LoRA/Advanced toggle */}
          <div className="ms-engine-row" data-testid="music-engine-preset-bar" role="radiogroup">
            {PRESET_SHORT.map((p) => {
              const meta = enginePresetsMeta.find((m) => m.id === p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={enginePreset === p.id}
                  data-testid={p.testId}
                  className={`ms-engine-btn ${enginePreset === p.id ? 'active' : ''}`}
                  onClick={() => onSelectPreset(p.id)}
                >
                  {meta?.ready && (
                    <span
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        background: 'var(--green, #10b981)'
                      }}
                    />
                  )}
                  <span>{t(p.labelKey)}</span>
                </button>
              )
            })}
            <button
              type="button"
              className="ms-mode-link"
              data-testid="music-advanced-toggle-btn"
              onClick={() => setShowAdvanced((v) => !v)}
            >
              {t('musicPopAdvanced')}
            </button>
          </div>

          {showAdvanced && (
            <div className="ms-pop-params-row" data-testid="music-advanced-panel" style={{ fontSize: 11 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--ms-ink-dim)' }}>
                <span>Key</span>
                <select
                  className="inspector-select"
                  value={keySignature}
                  onChange={(e) => onChangeKeySignature(e.target.value)}
                >
                  {KEY_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--ms-ink-dim)' }}>
                <span>{t('musicBatchSizeLabel')}</span>
                <select
                  className="inspector-select mono"
                  data-testid="music-batch-size-select"
                  value={String(batchSize)}
                  onChange={(e) => onChangeBatchSize(Number(e.target.value) || 1)}
                >
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                </select>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--ms-ink-dim)' }}>
                <span>LoRA</span>
                <select
                  className="inspector-select"
                  data-testid="music-lora-select"
                  value={selectedLora}
                  onChange={(e) => onChangeSelectedLora(e.target.value)}
                >
                  <option value="">{t('musicLoraNone')}</option>
                  {loras.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>

              {(enginePreset === 'ace_compose_yue2_render' || enginePreset === 'ace_flash') && (
                <>
                  <select
                    className="inspector-select"
                    data-testid="music-ace-backend-select"
                    value={aceBackend}
                    onChange={(e) => onChangeAceBackend(e.target.value as AceFlashBackend)}
                  >
                    <option value="acemusic-cpp">acemusic-cpp</option>
                    <option value="hotstep">hotstep</option>
                    <option value="audio.cpp">audio.cpp</option>
                  </select>
                  <select
                    className="inspector-select"
                    data-testid="music-ace-variant-select"
                    value={aceVariant}
                    onChange={(e) => onChangeAceVariant(e.target.value as AceFlashVariant)}
                  >
                    <option value="bf16">BF16</option>
                    <option value="q8_0">Q8_0</option>
                    <option value="q6_k">Q6_K</option>
                    <option value="q4_k_m">Q4_K_M</option>
                  </select>
                  <select
                    className="inspector-select mono"
                    data-testid="music-loop-depth-select"
                    value={String(loopDepth)}
                    onChange={(e) => onChangeLoopDepth(Number(e.target.value) || 3)}
                  >
                    <option value="2">depth 2</option>
                    <option value="3">depth 3</option>
                    <option value="4">depth 4</option>
                  </select>
                </>
              )}

              {enginePreset === 'acestep_1_5' && (
                <select
                  className="inspector-select"
                  data-testid="music-acestep-mode-select"
                  value={acestepMode}
                  onChange={(e) => onChangeAcestepMode(e.target.value as AceStepMode)}
                >
                  <option value="create">{t('musicAcestepModeCreate')}</option>
                  <option value="plan">{t('musicAcestepModePlan')}</option>
                  <option value="understand">{t('musicAcestepModeUnderstand')}</option>
                </select>
              )}

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', color: 'var(--ms-ink-dim)' }}>
                <input
                  type="checkbox"
                  data-testid="music-harmony-toggle"
                  checked={harmonyGuard}
                  onChange={(e) => onChangeHarmonyGuard(e.target.checked)}
                />
                <span>{t('musicHarmonyToggle')}</span>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', color: 'var(--ms-ink-dim)' }}>
                <input
                  type="checkbox"
                  data-testid="music-auto-import-toggle"
                  checked={autoImportTimeline}
                  onChange={(e) => onChangeAutoImportTimeline(e.target.checked)}
                />
                <span>{t('musicImportToTimeline')}</span>
              </label>
            </div>
          )}

          {enginePreset !== 'yue2' && !activePresetMeta?.ready && !pendingInstall && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
              <span style={{ color: 'var(--ms-ink-muted)' }}>{t('musicPresetNeedsInstall')}</span>
              <button
                type="button"
                className="ms-chip"
                data-testid="music-btn-install-recipe"
                disabled={isBusy}
                onClick={onRequestInstallRecipe}
              >
                {t('musicBtnInstallRecipe')}
              </button>
            </div>
          )}

          {pendingInstall && (
            <div
              data-testid="music-install-confirm-bar"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 10,
                background: 'var(--ms-elevated)',
                fontSize: 11
              }}
            >
              <span>
                {t('musicInstallConfirmTitle')} ({pendingInstall.engine}/{pendingInstall.model}
                {pendingInstall.missingGb !== undefined ? ` · ~${pendingInstall.missingGb} GB` : ''})
              </span>
              <div style={{ display: 'inline-flex', gap: 6 }}>
                <button
                  type="button"
                  className="ms-cta-btn"
                  style={{ height: 24, padding: '0 10px', fontSize: 11 }}
                  data-testid="music-install-confirm-btn"
                  disabled={isBusy}
                  onClick={onConfirmInstallRecipe}
                >
                  {t('musicInstallConfirmBtn')}
                </button>
                <button type="button" className="ms-chip" onClick={onCancelInstallRecipe}>
                  {t('musicInstallCancelBtn')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Always-visible slim floating glass Prompt & Generate Dock */}
      <div className="ms-dock">
        <button
          type="button"
          className="ms-icon-btn"
          data-testid="music-popover-toggle-btn"
          aria-expanded={open}
          title={t('musicPopTitle')}
          onClick={onToggleOpen}
        >
          <StudioIcon name="sliders" size={15} />
        </button>

        <PromptTextInput
          type="text"
          className="ms-dock-input"
          data-testid="music-style-prompt-input"
          value={stylePrompt}
          lang={lang}
          placeholder={t('musicDockStylePh')}
          onChange={onChangeStylePrompt}
        />

        <button
          type="button"
          className="ms-dock-engine-pill"
          data-testid="music-dock-engine-btn"
          onClick={onToggleOpen}
        >
          {activePresetLabel}
        </button>

        <button
          type="button"
          className="ms-cta-btn"
          data-testid="music-btn-create-song"
          disabled={isBusy}
          onClick={onCreateSong}
        >
          <span>{busyAction === 'create_song' ? t('musicBtnCreating') : t('musicDockGenerateBtn')}</span>
        </button>
      </div>
    </div>
  )
}
