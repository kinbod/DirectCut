// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { Suspense } from 'react'
import { StudioIcon } from '../components/Icons'
import '../components/deliverUx.css'
import type { AppLanguage } from '../i18n'
import { StageToolbar } from '../shell/StageToolbar'
import type { ShellSubModeId } from '../shell/stages'
import type { StudioSubtitleCue } from '../studio/studioTypes'
import { projectDuration, type Project } from '../types/project'
import type { StudioWorkspaceController } from './useStudioWorkspace'
import type { ExportQueueJob } from '../../../preload/index.d'

const ExportModal = React.lazy(() =>
  import('../components/ExportModal').then((m) => ({ default: m.ExportModal }))
)
const VersionHistoryModal = React.lazy(() =>
  import('../components/VersionHistoryModal').then((m) => ({ default: m.VersionHistoryModal }))
)
const LazyExportShareView = React.lazy(async () => {
  const [, i18nMod, viewMod] = await Promise.all([
    // @ts-expect-error Vite bundles dynamic CSS imports as on-demand stylesheet chunks
    import('../studio/styles/index.css'),
    import('../i18nStudio'),
    import('../studio/components/ExportShareView')
  ])
  const { StudioI18nProvider } = i18nMod
  const { ExportShareView } = viewMod
  const Wrapped: React.FC<React.ComponentProps<typeof ExportShareView>> = (props) => (
    <StudioI18nProvider lang={props.lang ?? 'zh-CN'}>
      <ExportShareView {...props} />
    </StudioI18nProvider>
  )
  return { default: Wrapped }
})

export interface DeliverStageProps {
  language: AppLanguage
  subMode: ShellSubModeId
  editOnlyMode: boolean
  project: Project
  projectPath: string
  projectTitle: string
  playheadSec: number
  studio: StudioWorkspaceController
  exportJobs: readonly ExportQueueJob[]
  onSeekTo: (timeSec: number) => void
  onOpenHealthCheck: () => void
  onExportRoom: () => void
  onExportDcut: () => void
  onExportEnqueued: (filename: string) => void
  onRestoreRoomJson: (roomJson: string, label: string) => void
  onNavigateSubMode: (mode: ShellSubModeId) => void
  onNotify: (msg: string, err?: boolean) => void
}

export const DeliverStage: React.FC<DeliverStageProps> = ({
  language,
  subMode,
  editOnlyMode,
  project,
  projectPath,
  projectTitle,
  playheadSec,
  studio,
  exportJobs,
  onSeekTo,
  onOpenHealthCheck,
  onExportRoom,
  onExportDcut,
  onExportEnqueued,
  onRestoreRoomJson,
  onNavigateSubMode,
  onNotify
}) => {
  const zh = language === 'zh-CN'
  const totalDur = projectDuration(project)

  // 交付阶段统一二级栏：左侧唯一一行工程信息，右侧阶段次要操作（主操作「开始导出」在标题栏）
  const toolbar = (
    <StageToolbar
      testId="deliver-stage-toolbar"
      left={
        <div className="dlv-toolbar-info" title={projectTitle}>
          <StudioIcon name="film" size={13} />
          <span className="dlv-toolbar-name">{projectTitle}</span>
          <span className="dlv-toolbar-meta mono">
            {project.width}×{project.height} · {project.fps}fps · {totalDur.toFixed(1)}s
          </span>
        </div>
      }
      right={
        <>
          <button type="button" className="tool-btn" onClick={() => onNavigateSubMode('mode-edit-timeline')}>
            <StudioIcon name="scissors" size={12} />
            <span>{zh ? '返回剪辑' : 'Back to Edit'}</span>
          </button>
          <button type="button" className="tool-btn" data-testid="deliver-btn-health-check" onClick={onOpenHealthCheck}>
            <StudioIcon name="shield" size={12} />
            <span>{zh ? '工程体检' : 'Health Check'}</span>
          </button>
        </>
      }
    />
  )

  if (subMode === 'mode-versions') {
    return (
      <div className="dc-stage-page" data-testid="stage-view-versions">
        {toolbar}
        <div className="dc-deliver-embed-body">
          <Suspense fallback={null}>
            <VersionHistoryModal
              open
              embedded
              language={language}
              project={project}
              projectPath={projectPath}
              projectTitle={projectTitle}
              onRestoreRoomJson={(roomJson, label) => {
                onRestoreRoomJson(roomJson, label)
              }}
              onToast={(msg) => onNotify(msg, false)}
            />
          </Suspense>
        </div>
      </div>
    )
  }

  if (subMode === 'mode-localization' && !editOnlyMode) {
    return (
      <div className="dc-stage-page" data-testid="stage-view-localization">
        {toolbar}
        <Suspense fallback={<div className="stage-loading-shell" style={{ flex: 1, minHeight: 0 }} />}>
          <LazyExportShareView
            lang={language}
            sectionMode="localization"
            project={studio.project}
            projectFilePath={studio.studioState?.projectFilePath || projectPath}
            subtitles={(studio.project?.subtitles || []) as StudioSubtitleCue[]}
            busy={studio.busy}
            onRefreshState={studio.refreshState}
            onExportBundle={studio.handleExportBundle}
            onRunAudit={async () => {
              onOpenHealthCheck()
            }}
            onNotify={onNotify}
          />
        </Suspense>
      </div>
    )
  }

  if (subMode === 'mode-share' && !editOnlyMode) {
    return (
      <div className="dc-stage-page" data-testid="stage-view-share">
        {toolbar}
        <Suspense fallback={<div className="stage-loading-shell" style={{ flex: 1, minHeight: 0 }} />}>
          <LazyExportShareView
            lang={language}
            sectionMode="share"
            project={studio.project}
            projectFilePath={studio.studioState?.projectFilePath || projectPath}
            subtitles={(studio.project?.subtitles || []) as StudioSubtitleCue[]}
            busy={studio.busy}
            onRefreshState={studio.refreshState}
            onExportBundle={studio.handleExportBundle}
            onRunAudit={async () => {
              onOpenHealthCheck()
            }}
            onNotify={onNotify}
          />
        </Suspense>
      </div>
    )
  }

  // Default: mode-export — Dual-column Embedded Export Delivery Workbench (U4.1)
  return (
    <div className="dc-stage-page" data-testid="stage-view-export">
      {toolbar}

      {project.clips.length === 0 && (
        <div className="dc-empty-state-banner" data-testid="deliver-empty-timeline-card">
          <div className="dc-empty-state-banner-main">
            <div className="dc-empty-state-icon" style={{ width: 32, height: 32, borderRadius: 8 }} aria-hidden="true">
              <StudioIcon name="film" size={16} />
            </div>
            <div>
              <div className="dc-empty-state-title" style={{ fontSize: 12.5 }}>
                {zh ? '当前时间线暂无可导出片段' : 'No timeline clips ready to export yet'}
              </div>
              <div className="dc-empty-state-desc" style={{ fontSize: 11 }}>
                {zh
                  ? '请先前往剪辑时间线放置素材，或从开始页一键加载社区案例工程。'
                  : 'Add media clips in the Edit timeline or load a starter case project from Start.'}
              </div>
            </div>
          </div>
          <div className="dc-empty-state-banner-actions">
            <button
              type="button"
              className="tool-btn"
              onClick={() => onNavigateSubMode('mode-edit-timeline')}
            >
              <StudioIcon name="scissors" size={12} />
              <span>{zh ? '前往剪辑时间线' : 'Go to Edit Timeline'}</span>
            </button>
            <button
              type="button"
              className="tool-btn"
              onClick={() => onNavigateSubMode('mode-home')}
            >
              <StudioIcon name="home" size={12} />
              <span>{zh ? '打开案例工程' : 'Browse Cases'}</span>
            </button>
          </div>
        </div>
      )}

      <div className="dc-deliver-embed-body">
        <Suspense fallback={null}>
          <ExportModal
            embedded
            project={project}
            projectName={projectTitle}
            language={language}
            initialTimeSec={playheadSec}
            exportJobs={exportJobs}
            editOnlyMode={editOnlyMode}
            onSeekTo={onSeekTo}
            onExportRoom={onExportRoom}
            onExportDcut={onExportDcut}
            onExportEnqueued={onExportEnqueued}
          />
        </Suspense>
      </div>
    </div>
  )
}
