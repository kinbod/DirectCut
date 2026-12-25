// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useMemo, useRef, useState } from 'react'
import { explainRenderFailure } from '../../../../../shared/renderFailureExplainer'
import { StudioIcon } from '../../../components/Icons'
import { useStudioI18n, type UILanguage } from '../../../i18nStudio'
import type { RenderJob, StudioShot } from '../../studioTypes'
import { collectFailedShotJobs, groupFailedShotJobs } from './canvasInteractionModel'
import './CanvasRecoveryBar.css'

export interface CanvasRecoveryBarProps {
  jobs: RenderJob[]
  shots: StudioShot[]
  busy: boolean
  lang?: UILanguage
  onLocateShot: (shotId: string) => void
  onRetryShots: (shotIds: string[]) => void | Promise<void>
}

export const CanvasRecoveryBar: React.FC<CanvasRecoveryBarProps> = ({
  jobs,
  shots,
  busy,
  lang,
  onLocateShot,
  onRetryShots
}) => {
  const { t, lang: activeLang } = useStudioI18n(lang)
  const [expanded, setExpanded] = useState(false)
  const [pendingGroup, setPendingGroup] = useState<string | null>(null)
  const toggleRef = useRef<HTMLButtonElement | null>(null)
  const failureLang = activeLang === 'zh-CN' ? 'zh' : activeLang === 'ja' ? 'ja' : activeLang === 'ko' ? 'ko' : 'en'
  const failedJobs = useMemo(() => collectFailedShotJobs(jobs, shots), [jobs, shots])
  const groups = useMemo(() => groupFailedShotJobs(failedJobs, shots, failureLang), [failedJobs, shots, failureLang])
  const shotMap = useMemo(() => new Map(shots.map((shot) => [shot.id, shot])), [shots])

  const retry = useCallback(async (key: string, shotIds: string[]) => {
    if (busy || pendingGroup || shotIds.length === 0) return
    setPendingGroup(key)
    try {
      await onRetryShots(shotIds)
    } finally {
      setPendingGroup(null)
    }
  }, [busy, onRetryShots, pendingGroup])

  if (failedJobs.length === 0) return null
  const firstJob = failedJobs[0]
  const firstShot = shotMap.get(firstJob.shotId)
  const failure = explainRenderFailure(firstJob.error, failureLang)
  const failedShotIds = failedJobs.map((job) => job.shotId)
  const retryBusy = busy || pendingGroup !== null

  return (
    <section
      className={`dc-canvas-recovery-bar ${expanded ? 'is-expanded' : ''}`}
      data-testid="canvas-recovery-bar"
      aria-label={t('canvasRecoveryTitle', { count: failedJobs.length })}
      aria-busy={retryBusy}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !expanded) return
        event.preventDefault()
        event.stopPropagation()
        setExpanded(false)
        toggleRef.current?.focus()
      }}
    >
      <div className="dc-canvas-recovery-summary">
        <div className="dc-canvas-recovery-icon"><StudioIcon name="alert" size={14} /></div>
        <button
          ref={toggleRef}
          type="button"
          className="dc-canvas-recovery-copy dc-canvas-recovery-toggle"
          data-testid="btn-canvas-recovery-toggle"
          title={firstJob.error || failure.explanation}
          aria-expanded={expanded}
          aria-controls="canvas-recovery-groups"
          onClick={() => setExpanded((current) => !current)}
        >
          <strong>{t('canvasRecoveryTitle', { count: failedJobs.length })}</strong>
          <span>{failure.title} · {firstShot?.title || firstJob.label} · {t(expanded ? 'canvasRecoveryCollapse' : 'canvasRecoveryExpand')}</span>
        </button>
        <button
          type="button"
          className="btn btn-xs"
          data-testid="btn-canvas-recovery-locate"
          onClick={() => onLocateShot(firstJob.shotId)}
        >
          {t('canvasRecoveryLocate')}
        </button>
        <button
          type="button"
          className="btn btn-xs dc-canvas-recovery-retry"
          data-testid="btn-canvas-retry-failed"
          disabled={retryBusy}
          onClick={() => void retry('all', failedShotIds)}
        >
          <StudioIcon name="refresh" size={12} />
          {t('canvasRecoveryRetry', { count: failedJobs.length })}
        </button>
      </div>

      {expanded && (
        <div className="dc-canvas-recovery-groups" id="canvas-recovery-groups" data-testid="canvas-recovery-groups">
          {groups.map((group) => (
            <section
              key={group.category}
              className="dc-canvas-recovery-group"
              data-testid={`canvas-recovery-group-${group.category}`}
              data-category={group.category}
              data-job-ids={group.jobs.map((job) => job.jobId).join(',')}
            >
              <div className="dc-canvas-recovery-group-head">
                <div>
                  <strong>{group.title}</strong>
                  <span>{t('canvasRecoveryGroupCount', { count: group.jobs.length })}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-xs"
                  data-testid={`btn-canvas-retry-group-${group.category}`}
                  disabled={retryBusy}
                  onClick={() => void retry(group.category, group.shotIds)}
                >
                  <StudioIcon name="refresh" size={11} />
                  {t('canvasRecoveryRetryGroup', { count: group.jobs.length })}
                </button>
              </div>
              <p>{group.explanation}</p>
              <div className="dc-canvas-recovery-shot-list">
                {group.jobs.map((job) => {
                  const shot = shotMap.get(job.shotId)
                  return (
                    <button
                      key={job.shotId}
                      type="button"
                      className="dc-canvas-recovery-shot"
                      data-testid={`btn-canvas-recovery-locate-${job.shotId}`}
                      data-job-id={job.jobId}
                      title={job.error || group.explanation}
                      onClick={() => onLocateShot(job.shotId)}
                    >
                      <StudioIcon name="mapPin" size={11} />
                      <span>{shot?.code ? `${shot.code} · ` : ''}{shot?.title || job.label}</span>
                      <StudioIcon name="expand" size={10} />
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  )
}
