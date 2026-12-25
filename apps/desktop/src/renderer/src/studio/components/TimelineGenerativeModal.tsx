// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import { StudioIcon } from '../../components/Icons'
import { PromptTextarea } from '../../components/PromptInput'
import { ModalShell } from '../../components/ui/ModalShell'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { FailureExplainCard, type FailureCardData } from './FailureExplainCard'

export type TimelineGenerativeAction = 'bridge_gap' | 'extend_clip' | 'dub_or_retake'
export type TimelineGenerativeRetakeMode = 'dub_lipsync' | 'retake_visual' | 'retake_both'

export interface TimelineGenerativeInit {
  action: TimelineGenerativeAction
  clipId?: string
  trackId?: string
  gapTimeSec?: number
  leftClipId?: string
  rightClipId?: string
  defaultDurationSec?: number
  lineageShotCode?: string
  lineageLabels?: string[]
}

export interface TimelineGenerativeRunPayload {
  action: TimelineGenerativeAction
  clipId?: string
  trackId?: string
  gapTimeSec?: number
  durationSec: number
  retakeMode?: TimelineGenerativeRetakeMode
  prompt: string
  dialogue: string
  ripple: boolean
  dryRun: boolean
  candidates: number
}

export interface TimelineGenerativeTakeItem {
  id: string
  label?: string
  durationSec?: number
  score?: number
  outputPath?: string
}

export interface TimelineGenerativeOpResult {
  ok: boolean
  shotId?: string
  opId?: string
  status?: string
  message?: string
  takes?: TimelineGenerativeTakeItem[]
  error?: string
  failure?: FailureCardData
}

export interface TimelineGenerativeModalProps {
  open: boolean
  lang?: UILanguage
  init: TimelineGenerativeInit | null
  etaSummary?: string
  busy?: boolean
  result?: TimelineGenerativeOpResult | null
  onClose: () => void
  onRun: (payload: TimelineGenerativeRunPayload) => Promise<void> | void
  onApplyTake: (shotId: string, takeId?: string) => Promise<void> | void
  onFailureFix?: (actionId: string) => void
  onActionChange?: (action: TimelineGenerativeAction, durationSec: number, candidates: number) => void
}

function clampDuration(val: number): number {
  if (!Number.isFinite(val)) return 3
  return Math.max(0.5, Math.min(30, Math.round(val * 10) / 10))
}

function clampCandidates(val: number): number {
  if (!Number.isFinite(val)) return 1
  return Math.max(1, Math.min(4, Math.round(val)))
}

export const TimelineGenerativeModal: React.FC<TimelineGenerativeModalProps> = ({
  open,
  lang,
  init,
  etaSummary,
  busy = false,
  result = null,
  onClose,
  onRun,
  onApplyTake,
  onFailureFix,
  onActionChange
}) => {
  const { t } = useStudioI18n(lang)
  const [action, setAction] = useState<TimelineGenerativeAction>('bridge_gap')
  const [durationSec, setDurationSec] = useState<number>(3)
  const [retakeMode, setRetakeMode] = useState<TimelineGenerativeRetakeMode>('dub_lipsync')
  const [prompt, setPrompt] = useState<string>('')
  const [dialogue, setDialogue] = useState<string>('')
  const [ripple, setRipple] = useState<boolean>(true)
  const [dryRun, setDryRun] = useState<boolean>(false)
  const [candidates, setCandidates] = useState<number>(1)
  const [selectedTakeId, setSelectedTakeId] = useState<string>('')

  useEffect(() => {
    if (!open || !init) return
    const nextAction = init.action
    const nextDur = clampDuration(init.defaultDurationSec ?? 3)
    const nextCandidates = 1
    setAction(nextAction)
    setDurationSec(nextDur)
    setRetakeMode('dub_lipsync')
    setPrompt('')
    setDialogue('')
    setRipple(true)
    setDryRun(false)
    setCandidates(nextCandidates)
    setSelectedTakeId('')
    onActionChange?.(nextAction, nextDur, nextCandidates)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, init?.action, init?.clipId, init?.trackId, init?.gapTimeSec, init?.defaultDurationSec])

  useEffect(() => {
    const takes = result?.takes
    if (takes && takes.length > 0) {
      setSelectedTakeId((prev) => (prev && takes.some((tk) => tk.id === prev) ? prev : takes[0].id))
    } else {
      setSelectedTakeId('')
    }
  }, [result?.takes, result?.shotId])

  const lineageChips = useMemo(() => {
    if (!init) return []
    const items: string[] = []
    if (init.lineageShotCode) items.push(init.lineageShotCode)
    if (init.lineageLabels && init.lineageLabels.length > 0) {
      for (const lbl of init.lineageLabels) {
        if (lbl && !items.includes(lbl)) items.push(lbl)
      }
    }
    return items
  }, [init])

  if (!open || !init) return null

  const canApplyTake = Boolean(result?.ok && result?.shotId && !busy)
  const hasTakes = Boolean(result?.takes && result.takes.length > 0)

  const handleActionSelect = (next: TimelineGenerativeAction) => {
    setAction(next)
    onActionChange?.(next, durationSec, candidates)
  }

  const handleDurationChange = (raw: string) => {
    const parsed = Number(raw)
    const next = clampDuration(parsed)
    setDurationSec(next)
    onActionChange?.(action, next, candidates)
  }

  const handleCandidatesChange = (raw: string) => {
    const parsed = Number(raw)
    const next = clampCandidates(parsed)
    setCandidates(next)
    onActionChange?.(action, durationSec, next)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const payload: TimelineGenerativeRunPayload = {
      action,
      clipId: init.clipId,
      trackId: init.trackId,
      gapTimeSec: init.gapTimeSec,
      durationSec,
      retakeMode: action === 'dub_or_retake' ? retakeMode : undefined,
      prompt: prompt.trim(),
      dialogue: action === 'dub_or_retake' ? dialogue.trim() : '',
      ripple,
      dryRun,
      candidates
    }
    void onRun(payload)
  }

  const handleApply = () => {
    if (!result?.ok || !result.shotId || busy) return
    void onApplyTake(result.shotId, selectedTakeId || undefined)
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      busy={busy}
      ariaLabel={t('v23GenModalTitle')}
      data-testid="modal-timeline-generative"
      sheetClassName="modal-card"
      sheetStyle={{
        width: 'min(620px, calc(100vw - 32px))',
        maxHeight: 'calc(100vh - 48px)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: 'var(--sheet)',
        border: '1px solid var(--stroke)',
        borderRadius: 12,
        boxShadow: 'var(--dc-modal-shadow)',
        color: 'var(--text)'
      }}
    >
      <div
        className="panel-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '12px 16px',
          borderBottom: '1px solid var(--hairline)',
          background: 'var(--panel)'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700 }}>
            <StudioIcon name="spark" size={14} style={{ color: 'var(--accent)' }} />
            <span>{t('v23GenModalTitle')}</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{t('v23GenModalSubtitle')}</div>
        </div>

        <span
          data-testid="badge-v23-eta"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 8px',
            borderRadius: 999,
            border: '1px solid var(--stroke)',
            background: 'var(--accent-soft)',
            color: 'var(--text)',
            fontSize: 11,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          <StudioIcon name="clock" size={12} style={{ color: 'var(--accent)' }} />
          <span>{etaSummary && etaSummary.trim() ? etaSummary : t('v23GenEtaFallback')}</span>
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: '14px 16px',
          overflowY: 'auto'
        }}
      >
        {(lineageChips.length > 0 || init.gapTimeSec !== undefined || init.clipId) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            {init.gapTimeSec !== undefined && (
              <span
                style={{
                  fontSize: 11,
                  padding: '2px 7px',
                  borderRadius: 6,
                  border: '1px solid var(--stroke)',
                  background: 'var(--raised)',
                  color: 'var(--text-dim)'
                }}
              >
                {t('v23GenContextGap', { sec: init.gapTimeSec.toFixed(2) })}
              </span>
            )}
            {init.clipId && (
              <span
                style={{
                  fontSize: 11,
                  padding: '2px 7px',
                  borderRadius: 6,
                  border: '1px solid var(--stroke)',
                  background: 'var(--raised)',
                  color: 'var(--text-dim)'
                }}
              >
                {t('v23GenContextClip', { id: init.clipId })}
              </span>
            )}
            {lineageChips.length > 0 && (
              <>
                <span style={{ fontSize: 10.5, color: 'var(--text-faint)', marginLeft: 2 }}>
                  {t('v23GenLineageLabel')}:
                </span>
                {lineageChips.map((chip) => (
                  <span
                    key={chip}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '2px 7px',
                      borderRadius: 999,
                      border: '1px solid var(--stroke)',
                      background: 'var(--panel)',
                      color: 'var(--text)'
                    }}
                  >
                    <StudioIcon name="gitBranch" size={11} style={{ color: 'var(--accent)' }} />
                    <span>{chip}</span>
                  </span>
                ))}
              </>
            )}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '2fr 1fr 1fr',
            gap: 10
          }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-dim)' }}>
            <span>{t('v23GenActionLabel')}</span>
            <select
              data-testid="select-v23-gen-action"
              className="input"
              value={action}
              disabled={busy}
              onChange={(e) => handleActionSelect(e.target.value as TimelineGenerativeAction)}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: 6,
                border: '1px solid var(--stroke)',
                background: 'var(--field)',
                color: 'var(--text)',
                fontSize: 12
              }}
            >
              <option value="bridge_gap">{t('v23GenActionBridge')}</option>
              <option value="extend_clip">{t('v23GenActionExtend')}</option>
              <option value="dub_or_retake">{t('v23GenActionRetake')}</option>
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-dim)' }}>
            <span>{t('v23GenDurationLabel')}</span>
            <input
              data-testid="input-v23-gen-duration"
              className="input"
              type="number"
              min={0.5}
              max={30}
              step={0.5}
              value={durationSec}
              disabled={busy}
              onChange={(e) => handleDurationChange(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: 6,
                border: '1px solid var(--stroke)',
                background: 'var(--field)',
                color: 'var(--text)',
                fontSize: 12
              }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-dim)' }}>
            <span>{t('v23GenCandidatesLabel')}</span>
            <input
              data-testid="input-v23-gen-candidates"
              className="input"
              type="number"
              min={1}
              max={4}
              step={1}
              value={candidates}
              disabled={busy}
              onChange={(e) => handleCandidatesChange(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: 6,
                border: '1px solid var(--stroke)',
                background: 'var(--field)',
                color: 'var(--text)',
                fontSize: 12
              }}
            />
          </label>
        </div>

        {action === 'dub_or_retake' && (
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-dim)' }}>
            <span>{t('v23GenRetakeModeLabel')}</span>
            <select
              data-testid="select-v23-gen-retake-mode"
              className="input"
              value={retakeMode}
              disabled={busy}
              onChange={(e) => setRetakeMode(e.target.value as TimelineGenerativeRetakeMode)}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: 6,
                border: '1px solid var(--stroke)',
                background: 'var(--field)',
                color: 'var(--text)',
                fontSize: 12
              }}
            >
              <option value="dub_lipsync">{t('v23GenRetakeDub')}</option>
              <option value="retake_visual">{t('v23GenRetakeVisual')}</option>
              <option value="retake_both">{t('v23GenRetakeBoth')}</option>
            </select>
          </label>
        )}

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-dim)' }}>
          <span>{t('v23GenPromptLabel')}</span>
          <PromptTextarea
            data-testid="input-v23-gen-prompt"
            className="input"
            rows={3}
            value={prompt}
            disabled={busy}
            placeholder={t('v23GenPromptPlaceholder')}
            onChange={setPrompt}
            style={{
              width: '100%',
              resize: 'vertical',
              padding: '8px 10px',
              borderRadius: 6,
              border: '1px solid var(--stroke)',
              background: 'var(--field)',
              color: 'var(--text)',
              fontSize: 12,
              lineHeight: 1.45,
              boxSizing: 'border-box'
            }}
          />
        </label>

        {action === 'dub_or_retake' && (
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-dim)' }}>
            <span>{t('v23GenDialogueLabel')}</span>
            <textarea
              data-testid="input-v23-gen-dialogue"
              className="input"
              rows={2}
              value={dialogue}
              disabled={busy}
              placeholder={t('v23GenDialoguePlaceholder')}
              onChange={(e) => setDialogue(e.target.value)}
              style={{
                width: '100%',
                resize: 'vertical',
                padding: '8px 10px',
                borderRadius: 6,
                border: '1px solid var(--stroke)',
                background: 'var(--field)',
                color: 'var(--text)',
                fontSize: 12,
                lineHeight: 1.45,
                boxSizing: 'border-box'
              }}
            />
          </label>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: 'var(--text)',
              cursor: busy ? 'default' : 'pointer'
            }}
          >
            <input
              data-testid="toggle-v23-gen-ripple"
              type="checkbox"
              checked={ripple}
              disabled={busy}
              onChange={(e) => setRipple(e.target.checked)}
            />
            <span>{t('v23GenRippleLabel')}</span>
          </label>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: 'var(--text)',
              cursor: busy ? 'default' : 'pointer'
            }}
          >
            <input
              data-testid="toggle-v23-gen-dry-run"
              type="checkbox"
              checked={dryRun}
              disabled={busy}
              onChange={(e) => setDryRun(e.target.checked)}
            />
            <span>{t('v23GenDryRunLabel')}</span>
          </label>
        </div>

        {result && !result.ok && result.failure && (
          <FailureExplainCard lang={lang} failure={result.failure} onFix={onFailureFix} compact />
        )}

        {result && !result.ok && !result.failure && result.error && (
          <div
            role="alert"
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid var(--red)',
              background: 'var(--red-soft)',
              color: 'var(--text)',
              fontSize: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 3
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
              <StudioIcon name="alert" size={13} style={{ color: 'var(--red)' }} />
              <span>{t('v23GenResultErrorTitle')}</span>
            </div>
            <div style={{ color: 'var(--text-dim)', wordBreak: 'break-word' }}>{result.error}</div>
          </div>
        )}

        {result?.ok && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid var(--green)',
              background: 'var(--green-soft)',
              color: 'var(--text)',
              fontSize: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 6
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
              <StudioIcon name="check" size={13} style={{ color: 'var(--green)' }} />
              <span>{result.message || t('v23GenResultOkTitle')}</span>
            </div>
            {result.shotId && (
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                {t('v23GenResultShotMeta', { shotId: result.shotId })}
              </div>
            )}
            {hasTakes && (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                <span>{t('v23GenTakeSelectLabel')}</span>
                <select
                  data-testid="select-v23-gen-take"
                  className="input"
                  value={selectedTakeId}
                  disabled={busy}
                  onChange={(e) => setSelectedTakeId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '5px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--stroke)',
                    background: 'var(--field)',
                    color: 'var(--text)',
                    fontSize: 12
                  }}
                >
                  {result.takes!.map((tk, idx) => (
                    <option key={tk.id} value={tk.id}>
                      {tk.label || t('v23GenTakeDefaultLabel', { index: idx + 1 })}
                      {tk.durationSec ? ` · ${tk.durationSec.toFixed(1)}s` : ''}
                      {typeof tk.score === 'number' ? ` · ${tk.score.toFixed(2)}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingTop: 10,
            borderTop: '1px solid var(--hairline)'
          }}
        >
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: '1px solid var(--stroke)',
              background: 'var(--button)',
              color: 'var(--text)',
              fontSize: 12,
              cursor: busy ? 'default' : 'pointer'
            }}
          >
            {t('v23GenCloseBtn')}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              data-testid="btn-v23-apply-take"
              disabled={!canApplyTake}
              onClick={handleApply}
              style={{
                padding: '6px 12px',
                borderRadius: 6,
                border: '1px solid var(--stroke)',
                background: canApplyTake ? 'var(--green-soft)' : 'var(--button)',
                color: canApplyTake ? 'var(--text)' : 'var(--text-faint)',
                fontSize: 12,
                fontWeight: 600,
                cursor: canApplyTake ? 'pointer' : 'not-allowed',
                opacity: canApplyTake ? 1 : 0.65
              }}
            >
              {t('v23GenApplyTakeBtn')}
            </button>

            <button
              type="submit"
              data-testid="btn-v23-gen-run"
              disabled={busy}
              style={{
                padding: '6px 14px',
                borderRadius: 6,
                border: '1px solid var(--accent)',
                background: 'var(--accent)',
                color: 'var(--on-text)',
                fontSize: 12,
                fontWeight: 700,
                cursor: busy ? 'wait' : 'pointer',
                opacity: busy ? 0.75 : 1
              }}
            >
              {busy ? t('v23GenRunningBtn') : dryRun ? t('v23GenPlanBtn') : t('v23GenRunBtn')}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  )
}
