// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useRef, useState } from 'react'
import type { ExportQueueJob } from '../../../preload/index.d'
import type { DownloadTask } from '../../../shared/telaEngineTypes'
import { StudioIcon } from '../components/Icons'
import type { AppLanguage } from '../i18n'
import type { RenderJob } from '../studio/studioTypes'
import {
  buildTaskCenterSummary,
  filterTaskCenterItems,
  type TaskCenterAction,
  type TaskCenterFilter,
  type TaskCenterItem,
  type TaskCenterSettingsTarget
} from './taskCenterModel'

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
  onLocateTask?: (item: TaskCenterItem) => void
  onOpenTaskSettings?: (item: TaskCenterItem, target: TaskCenterSettingsTarget) => void
}

function actionLabel(action: TaskCenterAction, item: TaskCenterItem, zh: boolean): string {
  if (action === 'cancel') return zh ? '取消' : 'Cancel'
  if (action === 'pause') return zh ? '暂停' : 'Pause'
  if (action === 'resume') return zh ? '继续' : 'Resume'
  if (action === 'retry') return zh ? '重试' : 'Retry'
  if (action === 'reveal') return zh ? '定位文件' : 'Reveal File'
  if (action === 'open-engine') return zh ? '打开引擎设置' : 'Engine Settings'
  if (action === 'open-model') return zh ? '打开模型管理' : 'Model Manager'
  if (action === 'open-storage') return zh ? '检查下载与存储' : 'Downloads & Storage'
  if (action === 'open-providers') return zh ? '检查算力通道' : 'Provider Settings'
  if (item.kind === 'render') return zh ? '查看镜头' : 'View Shot'
  if (item.kind === 'export') return zh ? '回到交付检查' : 'Review Delivery'
  return item.job.kind === 'local_ai_model' || item.job.id.startsWith('local_model:')
    ? zh
      ? '查看模型'
      : 'View Model'
    : zh
      ? '查看下载'
      : 'View Download'
}

function settingsTargetForAction(action: TaskCenterAction): TaskCenterSettingsTarget | null {
  if (action === 'open-engine') return 'engine'
  if (action === 'open-model') return 'model'
  if (action === 'open-storage') return 'storage'
  if (action === 'open-providers') return 'providers'
  return null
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
  onResumeAllDownloads,
  onLocateTask,
  onOpenTaskSettings
}) => {
  const zh = language === 'zh-CN'
  const [filter, setFilter] = useState<TaskCenterFilter>('all')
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
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, onClose])

  const summary = buildTaskCenterSummary({ language, renderJobs, exportJobs, downloadTasks })
  const visibleItems = filterTaskCenterItems(summary.items, filter)

  if (!open) return null

  const hasFinishedExports = exportJobs.some((j) => j.status === 'done' || j.status === 'failed' || j.status === 'cancelled')
  const hasFinishedDownloads = downloadTasks.some(
    (t) => t.state === 'completed' || t.state === 'failed' || t.state === 'cancelled'
  )
  const hasPausableDownloads = downloadTasks.some((t) => t.state === 'downloading' || t.state === 'queued')
  const hasResumableDownloads = downloadTasks.some((t) => t.state === 'paused' || t.state === 'failed')

  const runAction = (item: TaskCenterItem, action: TaskCenterAction): void => {
    if (action === 'cancel') {
      if (item.kind === 'render') onCancelRenderJob(item.job.jobId)
      else if (item.kind === 'export') onCancelExportJob(item.job.jobId)
      else onCancelDownload(item.job.id)
      return
    }
    if (item.kind === 'download' && action === 'pause') {
      onPauseDownload(item.job.id)
      return
    }
    if (item.kind === 'download' && (action === 'resume' || action === 'retry')) {
      onResumeDownload(item.job.id)
      return
    }
    if (action === 'reveal') {
      const path = item.kind === 'download' ? item.job.targetPath : item.kind === 'export' ? item.job.outputPath : ''
      if (path) onShowExportInFolder(path)
      return
    }
    if (action === 'locate') {
      onLocateTask?.(item)
      onClose()
      return
    }
    const target = settingsTargetForAction(action)
    if (target) {
      onOpenTaskSettings?.(item, target)
      onClose()
    }
  }

  return (
    <div
      ref={panelRef}
      id="task-center-popover"
      className="dc-popover dc-task-center"
      role="region"
      aria-label={zh ? '任务中心' : 'Task Center'}
      data-testid="task-center-panel"
    >
      <div className="dc-popover-head">
        <span className="dc-popover-title">
          <StudioIcon name="layers" size={13} />
          <span>{zh ? '任务中心' : 'Task Center'}</span>
          <span className="dc-popover-count mono">{summary.counts.all}</span>
          {summary.attentionCount > 0 && (
            <span className="dc-task-attention-label" data-testid="task-center-attention">
              {zh ? `${summary.attentionCount} 项待处理` : `${summary.attentionCount} need attention`}
            </span>
          )}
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
              {zh ? '清理已结束' : 'Clear Finished'}
            </button>
          )}
          <button type="button" className="tool-btn" onClick={onClose} aria-label={zh ? '关闭任务中心' : 'Close Task Center'}>
            ×
          </button>
        </div>
      </div>

      <div className="dc-task-tabs" role="tablist">
        {(
          [
            { id: 'all', label: zh ? '全部' : 'All' },
            { id: 'render', label: zh ? 'AI 镜头' : 'AI Shots' },
            { id: 'export', label: zh ? '成片导出' : 'Exports' },
            { id: 'download', label: zh ? '引擎与模型' : 'Downloads' }
          ] as Array<{ id: TaskCenterFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            data-testid={`task-filter-${tab.id}`}
            className={`dc-task-tab ${filter === tab.id ? 'active' : ''}`}
            onClick={() => setFilter(tab.id)}
          >
            <span>{tab.label}</span>
            <span className="mono dc-task-tab-badge">{summary.counts[tab.id]}</span>
          </button>
        ))}
      </div>

      <div className="dc-popover-body" data-testid="task-center-list">
        {summary.counts.all === 0 ? (
          <div className="dc-popover-empty" data-testid="task-center-empty">
            {zh ? '暂无后台任务。生成、导出和下载后会在这里集中显示。' : 'No background tasks yet. AI generation, exports, and downloads will appear here.'}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="dc-popover-empty dc-task-filter-empty" data-testid="task-center-filter-empty">
            <span>{zh ? '这个分类暂时没有任务，其他分类的记录仍然保留。' : 'No tasks in this category. Records in other categories are preserved.'}</span>
            <button type="button" className="tool-btn" data-testid="task-center-show-all" onClick={() => setFilter('all')}>
              {zh ? '查看全部任务' : 'Show All Tasks'}
            </button>
          </div>
        ) : (
          visibleItems.map((item) => (
            <article
              key={item.key}
              className={`dc-task-row is-${item.tone}`}
              data-task-key={item.key}
              data-task-kind={item.kind}
              data-task-attention={item.attention ? 'true' : 'false'}
            >
              <div className="dc-task-row-top">
                <span className={`dc-task-kind-tag kind-${item.kind}`}>
                  {item.kind === 'export' ? (zh ? '导出' : 'EXP') : item.kind === 'render' ? (zh ? 'AI 镜头' : 'AI') : zh ? '下载' : 'DL'}
                </span>
                <span className="dc-task-name" title={item.title}>
                  {item.title}
                </span>
                <span className={`dc-task-status is-${item.tone}`}>
                  {item.statusLabel}{item.progressPct !== null ? ` · ${item.progressPct}%` : ''}
                </span>
              </div>
              {item.progressPct !== null && (
                <div
                  className="dc-task-progress"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.progressPct}
                >
                  <div className="dc-task-progress-fill" style={{ width: `${Math.max(3, item.progressPct)}%` }} />
                </div>
              )}
              {item.meta.length > 0 && (
                <div className="dc-task-meta" title={item.meta.join(' · ')}>
                  {item.meta.join(' · ')}
                </div>
              )}
              {item.failure && (
                <div className="dc-task-failure" data-task-failure={item.key}>
                  <div className="dc-task-failure-title">
                    <StudioIcon name="alert" size={12} />
                    <span>{item.failure.title}</span>
                  </div>
                  <div className="dc-task-failure-explanation">{item.failure.explanation}</div>
                  <details className="dc-task-technical-detail">
                    <summary>{zh ? '技术详情' : 'Technical Details'}</summary>
                    <pre>{item.failure.rawDetail}</pre>
                  </details>
                </div>
              )}
              {item.actions.length > 0 && (
                <div className="dc-task-actions">
                  {item.actions.map((action) => {
                    if (action === 'locate' && !onLocateTask) return null
                    if (settingsTargetForAction(action) && !onOpenTaskSettings) return null
                    return (
                      <button
                        key={action}
                        type="button"
                        className={`tool-btn${action === 'retry' || action.startsWith('open-') ? ' is-task-fix' : ''}`}
                        data-task-action={action}
                        onClick={() => runAction(item, action)}
                      >
                        {actionLabel(action, item, zh)}
                      </button>
                    )
                  })}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  )
}
