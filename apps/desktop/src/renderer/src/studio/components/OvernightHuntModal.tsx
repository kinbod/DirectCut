// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useMemo, useState } from 'react'
import { StudioIcon } from '../../components/Icons'
import { ModalShell } from '../../components/ui/ModalShell'
import { useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'

export type OvernightStrategy = 'seed_sweep' | 'balanced' | 'lighting_micro' | 'camera_micro'

export interface OvernightTakeScore {
  takeId: string
  label?: string
  shotId?: string
  score: number
  cleanStretch?: string
  durationSec?: number
  rank?: number
  summary?: string
}

export interface OvernightDailiesShotEntry {
  shotId: string
  shotCode: string
  shotTitle: string
  topTakes: OvernightTakeScore[]
  winnerTakeId?: string
}

export interface OvernightDailiesData {
  generatedAt?: string
  summaryMarkdown?: string
  shots: OvernightDailiesShotEntry[]
}

export interface OvernightBatchState {
  batchId?: string
  status: 'idle' | 'running' | 'completed' | 'cancelled' | 'failed'
  completed: number
  total: number
  currentShotLabel?: string
  sleepBlockerActive?: boolean
  error?: string
}

export interface OvernightHuntStartPayload {
  variantsPerShot: number
  strategy: OvernightStrategy
  preventSleep: boolean
  estimatedSec: number
}

export interface OvernightHuntModalProps {
  open: boolean
  lang?: UILanguage
  shotCount?: number
  avgSecondsPerVariant?: number
  busy?: boolean
  batchState?: OvernightBatchState | null
  dailies?: OvernightDailiesData | null
  onClose: () => void
  onStart?: (payload: OvernightHuntStartPayload) => Promise<void> | void
  onCancel?: (batchId?: string) => Promise<void> | void
  onRefreshDailies?: () => Promise<OvernightDailiesData | void> | OvernightDailiesData | void
  onApplyWinners?: (dailies: OvernightDailiesData) => Promise<void> | void
  onNotify?: (msg: string, err?: boolean) => void
}

const STRATEGIES: Array<{
  id: OvernightStrategy
  labelKey: StudioTranslationKey
  descKey: StudioTranslationKey
}> = [
  { id: 'seed_sweep', labelKey: 'v24OvnStratSeedSweep', descKey: 'v24OvnStratSeedSweepDesc' },
  { id: 'balanced', labelKey: 'v24OvnStratBalanced', descKey: 'v24OvnStratBalancedDesc' },
  { id: 'lighting_micro', labelKey: 'v24OvnStratLightingMicro', descKey: 'v24OvnStratLightingMicroDesc' },
  { id: 'camera_micro', labelKey: 'v24OvnStratCameraMicro', descKey: 'v24OvnStratCameraMicroDesc' }
]

export const OvernightHuntModal: React.FC<OvernightHuntModalProps> = ({
  open,
  lang,
  shotCount = 3,
  avgSecondsPerVariant = 45,
  busy = false,
  batchState = null,
  dailies: controlledDailies = null,
  onClose,
  onStart,
  onCancel,
  onRefreshDailies,
  onApplyWinners,
  onNotify
}) => {
  const { t } = useStudioI18n(lang)
  const [variantsPerShot, setVariantsPerShot] = useState<number>(4)
  const [strategy, setStrategy] = useState<OvernightStrategy>('balanced')
  const [preventSleep, setPreventSleep] = useState<boolean>(true)
  const [localDailies, setLocalDailies] = useState<OvernightDailiesData | null>(null)
  const [localRunning, setLocalRunning] = useState<boolean>(false)
  const [working, setWorking] = useState<boolean>(false)

  const activeDailies = controlledDailies ?? localDailies
  const effectiveShots = Math.max(1, shotCount)
  const totalJobs = effectiveShots * variantsPerShot
  const estimatedSec = Math.round(totalJobs * Math.max(1, avgSecondsPerVariant))
  const isRunning = batchState ? batchState.status === 'running' : localRunning
  const sleepLocked = batchState?.sleepBlockerActive ?? (isRunning && preventSleep)

  const formattedEta = useMemo(() => {
    if (estimatedSec >= 3600) {
      const h = Math.floor(estimatedSec / 3600)
      const m = Math.round((estimatedSec % 3600) / 60)
      return t('v24OvnHoursMin', { h, m })
    }
    if (estimatedSec >= 60) {
      const m = Math.floor(estimatedSec / 60)
      const s = estimatedSec % 60
      return t('v24OvnMinSec', { m, s })
    }
    return t('v24OvnSecOnly', { s: estimatedSec })
  }, [estimatedSec, t])

  const statusLabel = useMemo(() => {
    const st = batchState?.status ?? (localRunning ? 'running' : 'idle')
    if (st === 'running') return t('v24OvnStatusRunning')
    if (st === 'completed') return t('v24OvnStatusCompleted')
    if (st === 'cancelled') return t('v24OvnStatusCancelled')
    if (st === 'failed') return t('v24OvnStatusFailed')
    return t('v24OvnStatusIdle')
  }, [batchState?.status, localRunning, t])

  if (!open) return null

  const progressPct =
    batchState && batchState.total > 0 ? Math.min(100, Math.round((batchState.completed / batchState.total) * 100)) : 0

  const handleToggleQueue = async () => {
    setWorking(true)
    try {
      if (isRunning) {
        if (onCancel) {
          await onCancel(batchState?.batchId)
        }
        setLocalRunning(false)
        onNotify?.(t('v24OvnCancelledToast'))
      } else {
        const payload: OvernightHuntStartPayload = {
          variantsPerShot,
          strategy,
          preventSleep,
          estimatedSec
        }
        if (onStart) {
          await onStart(payload)
        } else {
          setLocalRunning(true)
        }
        onNotify?.(t('v24OvnStartedToast'))
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : String(err), true)
    } finally {
      setWorking(false)
    }
  }

  const handleRefreshDailies = async () => {
    setWorking(true)
    try {
      if (onRefreshDailies) {
        const res = await onRefreshDailies()
        if (res) setLocalDailies(res)
      }
      onNotify?.(t('v24OvnDailiesRefreshedToast'))
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : String(err), true)
    } finally {
      setWorking(false)
    }
  }

  const handleApplyWinners = async () => {
    if (!activeDailies || activeDailies.shots.length === 0) return
    setWorking(true)
    try {
      if (onApplyWinners) {
        await onApplyWinners(activeDailies)
      }
      onNotify?.(t('v24OvnWinnersAppliedToast'))
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : String(err), true)
    } finally {
      setWorking(false)
    }
  }

  const isBusy = busy || working
  const hasDailiesShots = Boolean(activeDailies && activeDailies.shots.length > 0)

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      busy={isBusy}
      ariaLabel={t('v24OvnTitle')}
      data-testid="modal-v24-overnight-hunt"
      sheetClassName="modal-card"
      sheetStyle={{
        width: 'min(700px, calc(100vw - 32px))',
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
      {/* Header */}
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
            <StudioIcon name="moon" size={14} style={{ color: 'var(--accent)' }} />
            <span>{t('v24OvnTitle')}</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{t('v24OvnSubtitle')}</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span
            data-testid="badge-v24-sleep-blocker"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '3px 8px',
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 600,
              border: `1px solid ${
                sleepLocked
                  ? 'color-mix(in srgb, var(--green) 42%, transparent)'
                  : preventSleep
                    ? 'var(--stroke)'
                    : 'color-mix(in srgb, var(--red) 36%, transparent)'
              }`,
              background: sleepLocked ? 'var(--green-soft)' : preventSleep ? 'var(--raised)' : 'var(--red-soft)',
              color: sleepLocked ? 'var(--green)' : preventSleep ? 'var(--text-dim)' : 'var(--red)'
            }}
          >
            <StudioIcon name="shield" size={11} />
            <span>
              {sleepLocked ? t('v24OvnSleepActive') : preventSleep ? t('v24OvnSleepArmed') : t('v24OvnSleepOff')}
            </span>
          </span>
          <button
            type="button"
            className="btn btn-xs"
            data-testid="btn-v24-overnight-close"
            onClick={onClose}
            disabled={isBusy}
          >
            {t('v24OvnCloseBtn')}
          </button>
        </div>
      </div>

      {/* Body */}
      <div style={{ padding: '14px 16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Config Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 10
          }}
        >
          {/* Variants slider + Sleep toggle */}
          <div
            style={{
              padding: 10,
              borderRadius: 8,
              background: 'var(--panel)',
              border: '1px solid var(--hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, color: 'var(--text-dim)' }}>{t('v24OvnVariantsLabel')}</span>
                <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>{variantsPerShot}</span>
              </div>
              <input
                type="range"
                data-testid="slider-v24-overnight-variants"
                min={2}
                max={12}
                step={1}
                value={variantsPerShot}
                disabled={isRunning}
                onChange={(e) => setVariantsPerShot(Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
              />
              <span style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                {t('v24OvnVariantsMeta', { shots: effectiveShots, vars: variantsPerShot, total: totalJobs })}
              </span>
            </label>

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                fontSize: 11.5,
                cursor: isRunning ? 'not-allowed' : 'pointer',
                paddingTop: 6,
                borderTop: '1px solid var(--hairline)'
              }}
            >
              <input
                type="checkbox"
                data-testid="toggle-v24-prevent-sleep"
                checked={preventSleep}
                disabled={isRunning}
                onChange={(e) => setPreventSleep(e.target.checked)}
                style={{ marginTop: 2 }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontWeight: 600 }}>{t('v24OvnPreventSleepLabel')}</span>
                <span style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{t('v24OvnPreventSleepHint')}</span>
              </div>
            </label>
          </div>

          {/* ETA & Status */}
          <div
            style={{
              padding: 10,
              borderRadius: 8,
              background: 'var(--panel)',
              border: '1px solid var(--hairline)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 8
            }}
          >
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <StudioIcon name="clock" size={12} style={{ color: 'var(--accent)' }} />
                {t('v24OvnEtaLabel')}
              </div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{formattedEta}</div>
              <div style={{ fontSize: 10.5, color: 'var(--text-faint)', marginTop: 2 }}>
                {t('v24OvnEtaMeta', { avg: avgSecondsPerVariant })}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, paddingTop: 6, borderTop: '1px solid var(--hairline)' }}>
              <span style={{ color: 'var(--text-dim)' }}>{statusLabel}</span>
              {batchState && batchState.total > 0 && (
                <span className="mono" style={{ color: 'var(--text)' }}>
                  {t('v24OvnProgressLabel', { done: batchState.completed, total: batchState.total })}
                </span>
              )}
            </div>
            {batchState && batchState.total > 0 && (
              <div style={{ height: 6, borderRadius: 999, background: 'var(--raised)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${progressPct}%`,
                    height: '100%',
                    background: isRunning ? 'var(--accent)' : 'var(--green)',
                    transition: 'width 200ms ease'
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Strategy Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-dim)' }}>{t('v24OvnStrategyLabel')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 6 }}>
            {STRATEGIES.map((opt) => {
              const active = strategy === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`btn-v24-overnight-strat-${opt.id}`}
                  disabled={isRunning}
                  onClick={() => setStrategy(opt.id)}
                  style={{
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--stroke)'}`,
                    background: active ? 'var(--accent-soft)' : 'var(--bg)',
                    color: 'var(--text)',
                    cursor: isRunning ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3
                  }}
                >
                  <span style={{ fontSize: 11.5, fontWeight: 700 }}>{t(opt.labelKey)}</span>
                  <span style={{ fontSize: 10, color: 'var(--text-dim)', lineHeight: 1.3 }}>{t(opt.descKey)}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Action Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-xs ${isRunning ? '' : 'btn-accent'}`}
            data-testid="btn-v24-overnight-start"
            disabled={isBusy}
            onClick={() => void handleToggleQueue()}
            style={
              isRunning
                ? {
                    borderColor: 'color-mix(in srgb, var(--red) 48%, transparent)',
                    background: 'var(--red-soft)',
                    color: 'var(--red)'
                  }
                : undefined
            }
          >
            <StudioIcon name={isRunning ? 'stop' : 'play'} size={12} />
            <span>{isRunning ? t('v24OvnCancelBtn') : t('v24OvnStartBtn')}</span>
          </button>

          <button
            type="button"
            className="btn btn-xs"
            data-testid="btn-v24-overnight-dailies"
            disabled={isBusy}
            onClick={() => void handleRefreshDailies()}
          >
            <StudioIcon name="refresh" size={12} />
            <span>{t('v24OvnDailiesBtn')}</span>
          </button>
        </div>

        {/* Morning Dailies Report */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: 10,
            borderRadius: 8,
            background: 'var(--bg)',
            border: '1px solid var(--stroke)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <StudioIcon name="star" size={12} style={{ color: 'var(--accent)' }} />
              {t('v24OvnDailiesHeading')}
            </span>
          </div>

          {!hasDailiesShots ? (
            <div style={{ fontSize: 11, color: 'var(--text-faint)', padding: '12px 4px', textAlign: 'center' }}>
              {t('v24OvnDailiesEmpty')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
              {activeDailies!.shots.map((shot) => (
                <div
                  key={shot.shotId}
                  style={{
                    padding: 8,
                    borderRadius: 7,
                    background: 'var(--panel)',
                    border: '1px solid var(--hairline)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 700 }}>
                    {`${shot.shotCode} · ${shot.shotTitle}`}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {shot.topTakes.slice(0, 3).map((tk, idx) => {
                      const isWinner = idx === 0 || (shot.winnerTakeId && tk.takeId === shot.winnerTakeId)
                      const scoreVal = Math.max(0, Math.min(100, tk.score))
                      return (
                        <div
                          key={tk.takeId}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'minmax(110px, 1fr) 80px auto',
                            gap: 8,
                            alignItems: 'center',
                            padding: '4px 6px',
                            borderRadius: 5,
                            background: isWinner ? 'var(--green-soft)' : 'var(--sheet)',
                            border: `1px solid ${isWinner ? 'color-mix(in srgb, var(--green) 36%, transparent)' : 'var(--hairline)'}`,
                            fontSize: 10.5
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            <span style={{ fontWeight: 700, color: isWinner ? 'var(--green)' : 'var(--text-dim)' }}>
                              {isWinner ? t('v24OvnWinnerTag') : `#${idx + 1}`}
                            </span>
                            <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {tk.label || tk.takeId}
                            </span>
                          </div>
                          <div style={{ height: 5, borderRadius: 999, background: 'var(--raised)', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${scoreVal}%`,
                                height: '100%',
                                background: isWinner ? 'var(--green)' : 'var(--accent)'
                              }}
                            />
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                            {tk.cleanStretch && (
                              <span className="mono" style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                                {t('v24OvnCleanStretchLabel', { range: tk.cleanStretch })}
                              </span>
                            )}
                            <span className="mono" style={{ fontWeight: 700 }}>
                              {t('v24OvnScoreLabel', { score: tk.score.toFixed(1) })}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 8,
          padding: '10px 16px',
          borderTop: '1px solid var(--hairline)',
          background: 'var(--panel)'
        }}
      >
        <button
          type="button"
          className="btn btn-accent btn-xs"
          data-testid="btn-v24-overnight-apply-winners"
          disabled={isBusy || !hasDailiesShots}
          onClick={() => void handleApplyWinners()}
        >
          <StudioIcon name="check" size={12} />
          <span>{t('v24OvnApplyWinnersBtn')}</span>
        </button>
      </div>
    </ModalShell>
  )
}
