// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useRef, useState } from 'react'
import type { ExportQueueJob } from '../../../preload/index.d'
import type { DownloadTask } from '../../../shared/telaEngineTypes'
import { StudioIcon } from '../components/Icons'
import type { AppLanguage } from '../i18n'
import type { RenderJob } from '../studio/studioTypes'

export interface TaskCenterProps {
  language: AppLanguage
  open: boolean
  renderJobs: RenderJob[]
  exportJobs: ExportQueueJob[]
  downloadTasks: DownloadTask[]
  onClose: () => void
  onCancelRenderJob: (jobId: string) => void
  onCancelExportJob: (jobId: string) => void
  onShowExportInFolder: (filePath: string) => void
  onClearFinishedExports: () => void
  onClearFinishedDownloads?: () => void
  onPauseDownload: (id: string) => void
  onResumeDownload: (id: string) => void
  onCancelDownload: (id: string) => void
  onPauseAllDownloads?: () => void
  onResumeAllDownloads?: () => void
}

type TaskFilterTab = 'all' | 'render' | 'export' | 'download'

function formatSpeed(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return ''
  if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`
  if (bps >= 1024) return `${(bps / 1024).toFixed(0)} KB/s`
  return `${Math.round(bps)} B/s`
}

export const TaskCenter: React.FC<TaskCenterProps> = ({
  language,
  open,
  renderJobs,
  exportJobs,
  downloadTasks,
  onClose,
  onCancelRenderJob,
  onCancelExportJob,
  onShowExportInFolder,
  onClearFinishedExports,
  onClearFinishedDownloads,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
  onPauseAllDownloads,
  onResumeAllDownloads
}) => {
  const zh = language === 'zh-CN'
  const [filter, setFilter] = useState<TaskFilterTab>('all')
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onMouseDown = (e: MouseEvent): void => {
      const target = e.target as HTMLElement | null
      if (!target) return
      if (panelRef.current?.contains(target)) return
      if (target.closest('[data-testid="statusbar-task-center"]')) return
      onClose()
    }
    window.addEventListener('mousedown', onMouseDown)
    return () => window.removeEventListener('mousedown', onMouseDown)
  }, [open, onClose])

  if (!open) return null

  const totalCount = renderJobs.length + exportJobs.length + downloadTasks.length
  const hasFinishedExports = exportJobs.some((j) => j.status === 'done' || j.status === 'failed' || j.status === 'cancelled')
  const hasFinishedDownloads = downloadTasks.some(
    (t) => t.state === 'completed' || t.state === 'failed' || t.state === 'cancelled'
  )
  const hasPausableDownloads = downloadTasks.some((t) => t.state === 'downloading' || t.state === 'queued')
  const hasResumableDownloads = downloadTasks.some((t) => t.state === 'paused' || t.state === 'failed')

  const showRender = filter === 'all' || filter === 'render'
  const showExport = filter === 'all' || filter === 'export'
  const showDownload = filter === 'all' || filter === 'download'

  return (
    <div
      ref={panelRef}
      className="dc-popover dc-task-center"
      role="region"
      aria-label={zh ? '任务中心' : 'Task Center'}
      data-testid="task-center-panel"
    >
      <div className="dc-popover-head">
        <span className="dc-popover-title">
          <StudioIcon name="layers" size={13} />
          <span>{zh ? '统一任务中心' : 'Task Center'}</span>
          <span className="dc-popover-count mono">{totalCount}</span>
        </span>
        <div className="dc-popover-head-actions">
          {hasPausableDownloads && onPauseAllDownloads && (
            <button type="button" className="tool-btn" onClick={onPauseAllDownloads}>
              {zh ? '全部暂停' : 'Pause All'}
            </button>
          )}
          {hasResumableDownloads && onResumeAllDownloads && (
            <button type="button" className="tool-btn" onClick={onResumeAllDownloads}>
              {zh ? '全部继续' : 'Resume All'}
            </button>
          )}
          {(hasFinishedExports || (hasFinishedDownloads && onClearFinishedDownloads)) && (
            <button
              type="button"
              className="tool-btn"
              onClick={() => {
                if (hasFinishedExports) onClearFinishedExports()
                if (hasFinishedDownloads) onClearFinishedDownloads?.()
              }}
            >
              {zh ? '清除已完成' : 'Clear Done'}
            </button>
          )}
          <button type="button" className="tool-btn" onClick={onClose}>
            ×
          </button>
        </div>
      </div>

      <div className="dc-task-tabs" role="tablist">
        {(
          [
            { id: 'all', label: zh ? '全部' : 'All', count: totalCount },
            { id: 'render', label: zh ? '渲染/超分' : 'Render', count: renderJobs.length },
            { id: 'export', label: zh ? '成片导出' : 'Export', count: exportJobs.length },
            { id: 'download', label: zh ? '引擎/模型' : 'Downloads', count: downloadTasks.length }
          ] as Array<{ id: TaskFilterTab; label: string; count: number }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={filter === t.id}
            className={`dc-task-tab ${filter === t.id ? 'active' : ''}`}
            onClick={() => setFilter(t.id)}
          >
            <span>{t.label}</span>
            {t.count > 0 && <span className="mono dc-task-tab-badge">{t.count}</span>}
          </button>
        ))}
      </div>

      <div className="dc-popover-body">
        {totalCount === 0 ? (
          <div className="dc-popover-empty">
            {zh ? '当前无进行中或历史后台任务' : 'No active or recent background tasks'}
          </div>
        ) : (
          <>
            {showExport &&
              exportJobs.map((job) => {
                const active = job.status === 'running' || job.status === 'queued'
                const pct = Math.max(0, Math.min(100, Math.round(job.progress ?? 0)))
                return (
                  <div key={`exp-${job.jobId}`} className="dc-task-row">
                    <div className="dc-task-row-top">
                      <span className="dc-task-kind-tag kind-export">{zh ? '导出' : 'EXP'}</span>
                      <span className="dc-task-name" title={job.outputPath || job.filename}>
                        {job.filename}
                      </span>
                      <span className="dc-task-status mono">
                        {active ? `${pct}%` : job.status}
                      </span>
                    </div>
                    {active && (
                      <div className="dc-task-progress">
                        <div className="dc-task-progress-fill" style={{ width: `${Math.max(4, pct)}%` }} />
                      </div>
                    )}
                    <div className="dc-task-row-foot">
                      <span className="dc-task-meta mono">
                        {job.width}×{job.height} · {job.format.toUpperCase()}
                        {job.error ? ` · ${job.error}` : ''}
                      </span>
                      <div className="dc-task-actions">
                        {active && (
                          <button type="button" className="tool-btn" onClick={() => onCancelExportJob(job.jobId)}>
                            {zh ? '取消' : 'Cancel'}
                          </button>
                        )}
                        {job.status === 'done' && job.outputPath && (
                          <button
                            type="button"
                            className="tool-btn"
                            onClick={() => onShowExportInFolder(job.outputPath)}
                          >
                            {zh ? '定位' : 'Reveal'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}

            {showRender &&
              renderJobs.map((job) => {
                const active = job.status === 'running' || job.status === 'queued'
                return (
                  <div key={`ren-${job.jobId}`} className="dc-task-row">
                    <div className="dc-task-row-top">
                      <span className="dc-task-kind-tag kind-render">{zh ? '制片' : 'AI'}</span>
                      <span className="dc-task-name" title={job.label || job.jobId}>
                        {job.label || `${job.shotId} · ${job.tier}`}
                      </span>
                      <span className="dc-task-status mono">{job.status}</span>
                    </div>
                    <div className="dc-task-row-foot">
                      <span className="dc-task-meta mono">
                        {job.wallSec > 0 ? `${job.wallSec.toFixed(1)}s` : job.tier}
                        {job.error ? ` · ${job.error}` : ''}
                      </span>
                      <div className="dc-task-actions">
                        {active && (
                          <button type="button" className="tool-btn" onClick={() => onCancelRenderJob(job.jobId)}>
                            {zh ? '取消' : 'Cancel'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}

            {showDownload &&
              downloadTasks.map((task) => {
                const isRunning = task.state === 'downloading' || task.state === 'queued' || task.state === 'verifying' || task.state === 'extracting'
                const isPaused = task.state === 'paused'
                const pct = Math.max(0, Math.min(100, Math.round((task.progress ?? 0) * 100)))
                return (
                  <div key={`dl-${task.id}`} className="dc-task-row">
                    <div className="dc-task-row-top">
                      <span className="dc-task-kind-tag kind-download">{zh ? '下载' : 'DL'}</span>
                      <span className="dc-task-name" title={task.label || task.filename}>
                        {task.label || task.filename}
                      </span>
                      <span className="dc-task-status mono">
                        {isRunning ? `${pct}%` : task.state}
                      </span>
                    </div>
                    {(isRunning || isPaused) && (
                      <div className="dc-task-progress">
                        <div className="dc-task-progress-fill" style={{ width: `${Math.max(3, pct)}%` }} />
                      </div>
                    )}
                    <div className="dc-task-row-foot">
                      <span className="dc-task-meta mono">
                        {formatSpeed(task.speedBytesPerSec) || task.filename}
                        {task.errorMessage ? ` · ${task.errorMessage}` : ''}
                      </span>
                      <div className="dc-task-actions">
                        {(task.state === 'downloading' || task.state === 'queued') && (
                          <button type="button" className="tool-btn" onClick={() => onPauseDownload(task.id)}>
                            {zh ? '暂停' : 'Pause'}
                          </button>
                        )}
                        {(isPaused || task.state === 'failed') && (
                          <button type="button" className="tool-btn" onClick={() => onResumeDownload(task.id)}>
                            {task.state === 'failed' ? (zh ? '重试' : 'Retry') : zh ? '继续' : 'Resume'}
                          </button>
                        )}
                        {(isRunning || isPaused) && (
                          <button type="button" className="tool-btn" onClick={() => onCancelDownload(task.id)}>
                            {zh ? '取消' : 'Cancel'}
                          </button>
                        )}
                        {task.state === 'completed' && task.targetPath && (
                          <button type="button" className="tool-btn" onClick={() => onShowExportInFolder(task.targetPath)}>
                            {zh ? '定位' : 'Reveal'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
          </>
        )}
      </div>
    </div>
  )
}
