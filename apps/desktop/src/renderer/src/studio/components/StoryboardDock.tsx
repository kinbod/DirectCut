// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useRef, useState } from 'react'
import { buildMediaUrl, isVideoPath, type RenderJob, type StudioShot } from '../studioTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'

const STORYBOARD_HEIGHT_KEY = 'ds_storyboard_height_v3'

export interface StoryboardDockProps {
  shots: StudioShot[]
  selectedShotId: string
  viewMode: 'storyboard' | 'timeline'
  jobs: RenderJob[]
  busy: boolean
  collapsed?: boolean
  lang?: UILanguage
  onToggleCollapse?: () => void
  onOpenQueuePanel?: () => void
  onChangeView: (mode: 'storyboard' | 'timeline') => void
  onSelectShot: (id: string) => void
  onAddShot: () => void
  onDeleteShot: (id: string) => void
  onMoveShot: (id: string, delta: -1 | 1) => void
  onOpenAuditModal?: () => void
  onBatchDraft?: () => void
  onExportRoughCut: () => void
  onCancelJob: (jobId: string) => void
}

export const StoryboardDock: React.FC<StoryboardDockProps> = ({
  shots,
  selectedShotId,
  viewMode,
  jobs,
  busy,
  collapsed,
  lang,
  onToggleCollapse,
  onOpenQueuePanel,
  onChangeView,
  onSelectShot,
  onAddShot,
  onDeleteShot,
  onMoveShot,
  onExportRoughCut,
  onCancelJob
}) => {
  const { t } = useStudioI18n(lang)
  const formatShotMode = (mode: StudioShot['mode']): string => {
    switch (mode) {
      case 't2va':
        return t('inspModeT2vaShort')
      case 'i2va':
        return t('inspModeI2vaShort')
      case 'fl2va':
        return t('inspModeFl2vaShort')
      case 'ref2va':
        return t('inspModeRef2vaShort')
      case 'motion2va':
        return t('inspModeMotion2vaShort')
      case 'viggle_swap':
        return t('inspModeViggleSwapShort')
      case 'viggle_edit':
        return t('inspModeViggleEditShort')
      case 'image':
        return t('uxcpDockModeImage')
      case 'upscale_only':
        return t('uxcpDockModeUpscale')
      default:
        return mode
    }
  }
  const [showQueue, setShowQueue] = useState(false)
  const [localCollapsed, setLocalCollapsed] = useState(false)
  const [customHeight, setCustomHeight] = useState<number | null>(() => {
    try {
      const saved = window.localStorage.getItem(STORYBOARD_HEIGHT_KEY)
      const parsed = saved ? Number(saved) : NaN
      return Number.isFinite(parsed) && parsed >= 136 && parsed <= 420 ? parsed : null
    } catch {
      return null
    }
  })

  const resizeRef = useRef<{ startY: number; startH: number } | null>(null)
  const isCollapsed = collapsed !== undefined ? collapsed : localCollapsed
  const activeCount = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length
  const compactShots = !customHeight && shots.length <= 3 && viewMode === 'storyboard'
  const baseHeight = customHeight ?? (shots.length === 0 ? 152 : compactShots ? 174 : 216)
  const expandedExtra = showQueue ? 92 : 0
  const effectiveHeight = isCollapsed ? 36 : Math.min(440, baseHeight + expandedExtra)

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const r = resizeRef.current
      if (!r) return
      const dy = r.startY - e.clientY
      const next = Math.max(136, Math.min(420, Math.round(r.startH + dy)))
      setCustomHeight(next)
    }
    const onUp = () => {
      if (!resizeRef.current) return
      resizeRef.current = null
      try {
        if (customHeight) {
          window.localStorage.setItem(STORYBOARD_HEIGHT_KEY, String(customHeight))
        }
      } catch {
        // ignore storage failures
      }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [customHeight])

  const handleCollapseClick = () => {
    if (onToggleCollapse) {
      onToggleCollapse()
    } else {
      setLocalCollapsed((v) => !v)
    }
  }

  const handleQueueClick = () => {
    if (onOpenQueuePanel) {
      onOpenQueuePanel()
      return
    }
    setShowQueue((v) => !v)
    if (isCollapsed) {
      handleCollapseClick()
    }
  }

  return (
    <section
      className={`dock ${compactShots ? 'is-compact' : ''} ${isCollapsed ? 'is-collapsed' : ''}`}
      data-testid="region-storyboard"
      style={{ height: effectiveHeight }}
    >
      {!isCollapsed && (
        <div
          className="storyboard-resize-handle"
          data-testid="storyboard-resize-handle"
          title={t('dockResizeTitle')}
          onMouseDown={(e) => {
            e.preventDefault()
            resizeRef.current = { startY: e.clientY, startH: baseHeight }
          }}
        />
      )}

      <div className="dock-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <button
            type="button"
            className="btn btn-xs"
            data-testid="btn-storyboard-collapse"
            onClick={handleCollapseClick}
            title={isCollapsed ? t('dockExpandTitle') : t('dockCollapseTitle')}
          >
            {isCollapsed ? t('dockExpand') : t('dockCollapse')}
          </button>
          <span className="panel-title">{t('dockTitle', { count: shots.length })}</span>
          <button
            type="button"
            data-testid="btn-view-storyboard"
            className={`tab-chip ${viewMode === 'storyboard' ? 'active' : ''}`}
            onClick={() => {
              onChangeView('storyboard')
              if (isCollapsed) handleCollapseClick()
            }}
          >
            {t('dockViewCards')}
          </button>
          <button
            type="button"
            data-testid="btn-view-timeline"
            className={`tab-chip ${viewMode === 'timeline' ? 'active' : ''}`}
            onClick={() => {
              onChangeView('timeline')
              if (isCollapsed) handleCollapseClick()
            }}
          >
            {t('dockViewTimeline')}
          </button>
          {(shots.length > 0 || isCollapsed) && (
            <button type="button" className="btn btn-xs" data-testid="btn-add-shot" onClick={onAddShot} disabled={busy}>
              {t('dockAddShot')}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="btn btn-xs"
            onClick={onExportRoughCut}
            disabled={busy || shots.length === 0}
            title={t('uxcpDockRoughCutTitle')}
          >
            {t('uxcpDockRoughCutBtn')}
          </button>
          <button
            type="button"
            data-testid="btn-toggle-queue"
            className={`btn btn-xs uxcp-toggle ${activeCount > 0 ? 'is-selected' : ''}`}
            onClick={handleQueueClick}
            title={t('dockQueueTitle')}
          >
            {activeCount > 0
              ? t('dockQueueRunning', { count: activeCount })
              : t('dockQueueIdle', { count: jobs.length })}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <>
          {shots.length === 0 ? (
            <div className="uxcp-storyboard-empty" data-testid="storyboard-empty-state">
              <div className="uxcp-storyboard-empty-icon" aria-hidden="true">
                <StudioIcon name="clapper" size={18} />
              </div>
              <div className="uxcp-storyboard-empty-copy">
                <div className="uxcp-storyboard-empty-title">{t('uxcpDockEmptyTitle')}</div>
                <div className="uxcp-storyboard-empty-desc">{t('uxcpDockEmptyDesc')}</div>
              </div>
              <button type="button" className="btn btn-xs" data-testid="btn-add-shot" onClick={onAddShot} disabled={busy}>
                {t('dockAddShot')}
              </button>
            </div>
          ) : viewMode === 'storyboard' ? (
            <div className="shot-strip">
              {shots.map((s, idx) => {
                const tk = s.takes.find((item) => item.id === s.activeTakeId) || s.takes[s.takes.length - 1]
                const url = tk ? buildMediaUrl(tk.outputPath) : ''
                return (
                  <div
                    key={s.id}
                    className={`shot-card ${selectedShotId === s.id ? 'active' : ''}`}
                    onClick={() => onSelectShot(s.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.code} · {s.title}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-faint)', flexShrink: 0 }} title={s.mode.toUpperCase()}>
                        {formatShotMode(s.mode)}
                      </span>
                    </div>
                    <div className="shot-preview">
                      {tk && url ? (
                        isVideoPath(tk.outputPath) ? (
                          <video src={url} muted preload="none" />
                        ) : (
                          <img src={url} alt={s.title} />
                        )
                      ) : (
                        <span>{t('dockPendingRenderFrames', { frames: s.frames })}</span>
                      )}
                      {tk && (
                        <span
                          className="asset-badge"
                          title={`${tk.tier === 'draft' ? 'Draft' : 'Refine'} · ${tk.width}p`}
                          style={{ background: tk.tier === 'draft' ? 'rgba(255,74,28,0.85)' : 'rgba(139,92,246,0.88)' }}
                        >
                          {tk.tier === 'draft' ? t('uxcpTierDraft') : t('uxcpTierRefine')} · {tk.width}p
                        </span>
                      )}
                    </div>
                    <div
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span
                        style={{ fontSize: 11, color: 'var(--text-faint)' }}
                        title={t('dockTakesCount', { count: s.takes.length })}
                      >
                        {t('uxcpDockTakesCount', { count: s.takes.length })}
                      </span>
                      <div style={{ display: 'flex', gap: 3 }}>
                        <button
                          type="button"
                          className="btn btn-xs"
                          disabled={idx === 0 || busy}
                          onClick={() => onMoveShot(s.id, -1)}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs"
                          disabled={idx === shots.length - 1 || busy}
                          onClick={() => onMoveShot(s.id, 1)}
                        >
                          →
                        </button>
                        <button type="button" className="btn btn-xs" disabled={busy} onClick={() => onDeleteShot(s.id)}>
                          {t('dockDeleteShort')}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="timeline-track" data-testid="timeline-track">
              <div className="tl-lane">
                <span style={{ width: 30, color: 'var(--text-faint)', fontWeight: 700 }}>V1</span>
                {shots.map((s) => {
                  const tk = s.takes.find((item) => item.id === s.activeTakeId) || s.takes[s.takes.length - 1]
                  const dur =
                    tk?.durationSec && tk.durationSec > 0 ? tk.durationSec : Math.max(1, s.frames / Math.max(1, s.fps))
                  const px = Math.max(96, Math.round(dur * 64))
                  return (
                    <div
                      key={s.id}
                      className={`tl-clip ${selectedShotId === s.id ? 'active' : ''}`}
                      style={{ width: px }}
                      onClick={() => onSelectShot(s.id)}
                    >
                      <div style={{ fontWeight: 700, fontSize: 11 }}>
                        {s.code} {s.title}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                        {dur.toFixed(2)}s · {tk ? `${tk.width}×${tk.height}` : t('dockPendingRender')}
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="tl-lane">
                <span style={{ width: 30, color: 'var(--green)', fontWeight: 700 }}>A1</span>
                {shots.map((s) => {
                  const tk = s.takes.find((item) => item.id === s.activeTakeId) || s.takes[s.takes.length - 1]
                  const dur =
                    tk?.durationSec && tk.durationSec > 0 ? tk.durationSec : Math.max(1, s.frames / Math.max(1, s.fps))
                  const px = Math.max(96, Math.round(dur * 64))
                  if (!tk?.hasAudio) {
                    return (
                      <div
                        key={s.id}
                        style={{
                          width: px,
                          height: 40,
                          borderRadius: 5,
                          border: '1px dashed var(--stroke)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--text-faint)',
                          fontSize: 10
                        }}
                      >
                        {s.generateAudio ? t('dockAudioPending') : t('dockAudioMuted')}
                      </div>
                    )
                  }
                  return (
                    <div key={s.id} className="tl-clip audio" style={{ width: px }} onClick={() => onSelectShot(s.id)}>
                      <div
                        style={{
                          fontSize: 10,
                          color: 'var(--green)',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3
                        }}
                      >
                        <StudioIcon name="music" size={11} />
                        {t('dockAudioNative', { code: s.code })}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>{dur.toFixed(2)}s</div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {showQueue && !onOpenQueuePanel && (
            <div className="queue-drawer" data-testid="queue-drawer">
              {jobs.length === 0 ? (
                <div style={{ color: 'var(--text-faint)', padding: 6 }}>{t('dockQueueEmpty')}</div>
              ) : (
                jobs
                  .slice()
                  .reverse()
                  .map((j) => (
                    <div key={j.jobId} className="queue-row">
                      <span>
                        <b>{j.label}</b> ·{' '}
                        <span
                          style={{
                            color:
                              j.status === 'completed'
                                ? 'var(--green)'
                                : j.status === 'failed'
                                  ? 'var(--red)'
                                  : 'var(--amber)'
                          }}
                        >
                          {j.status}
                        </span>
                        {j.wallSec > 0 ? ` · ${j.wallSec.toFixed(2)}s` : ''}
                        {j.error ? ` · ${j.error}` : ''}
                      </span>
                      {(j.status === 'queued' || j.status === 'running') && (
                        <button type="button" className="btn btn-xs" onClick={() => onCancelJob(j.jobId)}>
                          {t('dockCancelJob')}
                        </button>
                      )}
                    </div>
                  ))
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
