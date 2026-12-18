// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useState } from 'react'
import type { ExportQueueJob } from '../../../preload/index.d'
import { StudioIcon, type StudioIconName } from '../components/Icons'
import type { AppLanguage } from '../i18n'
import type { ShellSubModeId } from '../shell/stages'
import { ExportShareView } from '../studio'
import type { StudioSubtitleCue } from '../studio/studioTypes'
import { projectDuration, type Project } from '../types/project'
import type { StudioWorkspaceController } from './useStudioWorkspace'

interface VersionItem {
  id: string
  name: string
  kind: 'manual' | 'auto'
  createdAt: string
  sha256: string
  bytes: number
  clipCount?: number
  duration?: number
}

export interface DeliverStageProps {
  language: AppLanguage
  subMode: ShellSubModeId
  editOnlyMode: boolean
  project: Project
  projectPath: string
  projectTitle: string
  exportJobs: ExportQueueJob[]
  studio: StudioWorkspaceController
  onOpenExportModal: () => void
  onOpenHealthCheck: () => void
  onSaveProject: (forceSaveAs?: boolean) => void
  onRestoreRoomJson: (roomJson: string, label: string) => void
  onShowExportInFolder: (filePath: string) => void
  onNavigateSubMode: (mode: ShellSubModeId) => void
  onNotify: (msg: string, err?: boolean) => void
}

function formatBytes(b: number): string {
  if (!Number.isFinite(b) || b <= 0) return '0 B'
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / (1024 * 1024)).toFixed(2)} MB`
}

interface DeliveryPreset {
  id: string
  icon: StudioIconName
  titleZh: string
  titleEn: string
  spec: string
  descZh: string
  descEn: string
  action: 'exportModal' | 'fcpxml' | 'room'
}

const DELIVERY_PRESETS: DeliveryPreset[] = [
  {
    id: 'mp4_h264',
    icon: 'video',
    titleZh: '横屏 / 通用 H.264 MP4',
    titleEn: 'Standard H.264 MP4',
    spec: 'MP4 · NVENC / x264 · -14 LUFS',
    descZh: '适配 YouTube / B站 / 通用播放器，自动响度均衡与软硬字幕可选。',
    descEn: 'Balanced web delivery for YouTube / Bilibili with -14 LUFS mastering.',
    action: 'exportModal'
  },
  {
    id: 'vertical_9x16',
    icon: 'camera',
    titleZh: '9:16 竖屏平台成片',
    titleEn: '9:16 Vertical Shorts',
    spec: '1080×1920 · Auto-Reframe · Safe Zone',
    descZh: '面向抖音 / 小红书 / Reels，支持避脸安全区自动换行字幕。',
    descEn: 'Vertical delivery for TikTok / Shorts / Reels with face-safe caption wrap.',
    action: 'exportModal'
  },
  {
    id: 'master_prores_hdr',
    icon: 'gem',
    titleZh: 'ProRes 422 HQ / 10-bit HDR 母带',
    titleEn: 'ProRes 422 HQ / 10-bit HDR',
    spec: 'MOV · 10-bit HLG / PQ · 48kHz PCM',
    descZh: '高码率后期归档与广电级 HDR 母带输出。',
    descEn: 'High-bitrate broadcast archival and 10-bit HDR finishing.',
    action: 'exportModal'
  },
  {
    id: 'fcpxml_exchange',
    icon: 'doc',
    titleZh: 'FCPXML / .dcut 工程交付',
    titleEn: 'FCPXML / .dcut Project',
    spec: 'FCPXML 1.11 · .dcut / .room',
    descZh: '跨 NLE 工程交换（Final Cut Pro / DaVinci Resolve）或完整工程归档。',
    descEn: 'Cross-NLE timeline interchange or lossless project archive.',
    action: 'fcpxml'
  }
]

export const DeliverStage: React.FC<DeliverStageProps> = ({
  language,
  subMode,
  editOnlyMode,
  project,
  projectPath,
  projectTitle,
  exportJobs,
  studio,
  onOpenExportModal,
  onOpenHealthCheck,
  onSaveProject,
  onRestoreRoomJson,
  onShowExportInFolder,
  onNavigateSubMode,
  onNotify
}) => {
  const zh = language === 'zh-CN'

  // Versions sub-view state
  const [versions, setVersions] = useState<VersionItem[]>([])
  const [snapshotName, setSnapshotName] = useState('')
  const [versionsBusy, setVersionsBusy] = useState(false)
  const [versionsError, setVersionsError] = useState('')

  const refreshVersions = useCallback(async () => {
    if (!window.directCut?.versionsAction) return
    setVersionsBusy(true)
    setVersionsError('')
    try {
      const res = await window.directCut.versionsAction({
        action: 'list',
        projectPath: projectPath || undefined,
        projectTitle: projectTitle || 'Untitled.room'
      })
      if (res.ok) {
        setVersions(Array.isArray(res.versions) ? res.versions : [])
      } else {
        setVersionsError(res.error || (zh ? '读取版本快照失败' : 'Failed to load snapshots'))
      }
    } catch (err) {
      setVersionsError(err instanceof Error ? err.message : String(err))
    } finally {
      setVersionsBusy(false)
    }
  }, [projectPath, projectTitle, zh])

  useEffect(() => {
    if (subMode === 'mode-versions') {
      void refreshVersions()
    }
  }, [subMode, refreshVersions])

  const handleSaveSnapshot = async (): Promise<void> => {
    if (!window.directCut?.versionsAction) return
    setVersionsBusy(true)
    try {
      const roomJson = JSON.stringify({ version: 1, project }, null, 2) + '\n'
      const res = await window.directCut.versionsAction({
        action: 'save',
        projectPath: projectPath || undefined,
        projectTitle: projectTitle || 'Untitled.room',
        roomJson,
        name: snapshotName.trim() || undefined,
        kind: 'manual'
      })
      if (res.ok) {
        setSnapshotName('')
        onNotify(
          res.deduplicated
            ? zh ? '工程与最新快照一致，已自动去重' : 'No changes since latest snapshot'
            : zh ? `已保存命名快照：${res.snapshot?.name || ''}` : `Saved snapshot: ${res.snapshot?.name || ''}`
        )
        await refreshVersions()
      } else {
        setVersionsError(res.error || (zh ? '保存快照失败' : 'Failed to save snapshot'))
      }
    } finally {
      setVersionsBusy(false)
    }
  }

  const handleRestoreSnapshot = async (item: VersionItem): Promise<void> => {
    if (!window.directCut?.versionsAction) return
    setVersionsBusy(true)
    try {
      const currentRoomJson = JSON.stringify({ version: 1, project }, null, 2) + '\n'
      const res = await window.directCut.versionsAction({
        action: 'restore',
        projectPath: projectPath || undefined,
        projectTitle: projectTitle || 'Untitled.room',
        roomJson: currentRoomJson,
        versionId: item.id
      })
      if (res.ok && res.updatedRoomJson) {
        onRestoreRoomJson(
          res.updatedRoomJson,
          zh ? `已恢复快照「${item.name}」（还原前状态已自动备份）` : `Restored "${item.name}"`
        )
        onNavigateSubMode('mode-edit-timeline')
      } else {
        setVersionsError(res.error || (zh ? '恢复快照失败' : 'Failed to restore snapshot'))
      }
    } finally {
      setVersionsBusy(false)
    }
  }

  const handleDeleteSnapshot = async (item: VersionItem): Promise<void> => {
    if (!window.directCut?.versionsAction) return
    setVersionsBusy(true)
    try {
      const res = await window.directCut.versionsAction({
        action: 'delete',
        projectPath: projectPath || undefined,
        projectTitle: projectTitle || 'Untitled.room',
        versionId: item.id
      })
      if (res.ok) await refreshVersions()
    } finally {
      setVersionsBusy(false)
    }
  }

  if (subMode === 'mode-versions') {
    return (
      <div className="dc-stage-page" data-testid="stage-view-versions">
        <div className="dc-stage-toolbar">
          <div className="dc-stage-toolbar-group">
            <StudioIcon name="clock" size={14} />
            <strong style={{ fontSize: 12.5 }}>{zh ? '工程版本快照与里程碑' : 'Project Version Snapshots'}</strong>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              {projectTitle} · {versions.length} {zh ? '份快照' : 'snapshots'}
            </span>
          </div>
          <div className="dc-stage-toolbar-group">
            <input
              type="text"
              className="inspector-input"
              style={{ width: 220, height: 26, fontSize: 11.5 }}
              placeholder={zh ? '输入快照名称（如：定剪 v1）' : 'Snapshot name (e.g. Final Cut v1)'}
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSaveSnapshot()
              }}
            />
            <button type="button" className="pill-btn prominent" disabled={versionsBusy} onClick={() => void handleSaveSnapshot()}>
              <StudioIcon name="save" size={12} />
              <span>{zh ? '保存快照' : 'Save Snapshot'}</span>
            </button>
            <button type="button" className="tool-btn" disabled={versionsBusy} onClick={() => void refreshVersions()}>
              <StudioIcon name="refresh" size={12} />
            </button>
          </div>
        </div>

        <div className="dc-stage-scroll">
          {versionsError && (
            <div style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8, background: 'var(--red-soft)', color: 'var(--red)', fontSize: 12 }}>
              {versionsError}
            </div>
          )}

          {versions.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-dim)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <StudioIcon name="clock" size={28} />
              <div>{zh ? '当前工程尚无保存的版本快照，点击右上角即可创建第一个里程碑。' : 'No snapshots yet. Save your first milestone above.'}</div>
            </div>
          ) : (
            <div className="dc-card-grid">
              {versions.map((v) => (
                <div key={v.id} className="dc-surface-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: 13 }}>{v.name}</span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: v.kind === 'manual' ? 'var(--accent-soft)' : 'var(--raised)',
                        color: v.kind === 'manual' ? 'var(--accent)' : 'var(--text-dim)'
                      }}
                    >
                      {v.kind === 'manual' ? (zh ? '手动' : 'Manual') : zh ? '自动' : 'Auto'}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                    {new Date(v.createdAt).toLocaleString()} · {formatBytes(v.bytes)}
                    {typeof v.clipCount === 'number' ? ` · ${v.clipCount} clips` : ''}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 4 }}>
                    <button
                      type="button"
                      className="tool-btn"
                      disabled={versionsBusy}
                      onClick={() => void handleDeleteSnapshot(v)}
                    >
                      {zh ? '删除' : 'Delete'}
                    </button>
                    <button
                      type="button"
                      className="pill-btn active"
                      disabled={versionsBusy}
                      onClick={() => void handleRestoreSnapshot(v)}
                    >
                      <StudioIcon name="return" size={12} />
                      <span>{zh ? '原子恢复' : 'Restore'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  if ((subMode === 'mode-localization' || subMode === 'mode-share') && !editOnlyMode) {
    return (
      <div className="dc-stage-page" data-testid={subMode === 'mode-localization' ? 'stage-view-localization' : 'stage-view-share'}>
        <ExportShareView
          lang={language}
          project={studio.project}
          projectFilePath={studio.studioState?.projectFilePath || projectPath}
          subtitles={(studio.project?.subtitles || []) as StudioSubtitleCue[]}
          busy={studio.busy}
          onRefreshState={studio.refreshState}
          onExportBundle={studio.handleExportBundle}
          onSendToDirectCut={async () => {
            onNavigateSubMode('mode-edit-timeline')
          }}
          onRunAudit={async () => {
            await studio.handleRunAudit('draft')
          }}
          onNotify={onNotify}
        />
      </div>
    )
  }

  // Default: mode-export (Unified Final Delivery Hub)
  const totalDur = projectDuration(project)

  return (
    <div className="dc-stage-page" data-testid="stage-view-export">
      <div className="dc-stage-toolbar">
        <div className="dc-stage-toolbar-group">
          <StudioIcon name="rocket" size={14} />
          <strong style={{ fontSize: 12.5 }}>{zh ? '成片交付与工程体检' : 'Final Delivery & Project Health'}</strong>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
            {projectTitle} · {project.width}×{project.height} · {project.fps}fps · {totalDur.toFixed(1)}s
          </span>
        </div>
        <div className="dc-stage-toolbar-group">
          <button
            type="button"
            className="pill-btn"
            data-testid="deliver-btn-health-check"
            onClick={onOpenHealthCheck}
          >
            <StudioIcon name="shield" size={12} />
            <span>{zh ? '统一工程体检' : 'Project Health Check'}</span>
          </button>
          <button
            type="button"
            className="pill-btn prominent"
            data-testid="deliver-btn-open-export"
            onClick={onOpenExportModal}
          >
            <StudioIcon name="rocket" size={12} />
            <span>{zh ? '打开完整导出参数页' : 'Open Full Export'}</span>
          </button>
        </div>
      </div>

      <div className="dc-stage-scroll">
        <div className="dc-deliver-grid">
          {/* Left: Delivery Presets & Quick Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
              {zh ? '交付格式与平台预设' : 'Delivery Formats & Platform Presets'}
            </div>
            <div className="dc-deliver-preset-grid">
              {DELIVERY_PRESETS.map((preset) => (
                <div key={preset.id} className="dc-surface-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <StudioIcon name={preset.icon} size={15} />
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{zh ? preset.titleZh : preset.titleEn}</span>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--accent)' }}>
                    {preset.spec}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.5, flex: 1 }}>
                    {zh ? preset.descZh : preset.descEn}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                    {preset.action === 'fcpxml' ? (
                      <>
                        <button type="button" className="tool-btn" onClick={() => onSaveProject(true)}>
                          {zh ? '保存 .dcut/.room' : 'Save Project'}
                        </button>
                        <button type="button" className="pill-btn" onClick={onOpenExportModal}>
                          {zh ? '导出 FCPXML' : 'Export FCPXML'}
                        </button>
                      </>
                    ) : (
                      <button type="button" className="pill-btn active" onClick={onOpenExportModal}>
                        {zh ? '配置并导出' : 'Configure & Export'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Project Summary, Unified Health Check & Recent Export Queue */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="dc-surface-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{zh ? '当前时间线摘要' : 'Timeline Summary'}</span>
                <button type="button" className="tool-btn" onClick={() => onNavigateSubMode('mode-edit-timeline')}>
                  {zh ? '返回剪辑' : 'Back to Edit'}
                </button>
              </div>
              <div className="mono" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11, color: 'var(--text-dim)' }}>
                <div>{zh ? '分辨率' : 'Resolution'}: <strong style={{ color: 'var(--text)' }}>{project.width}×{project.height}</strong></div>
                <div>{zh ? '帧率' : 'FPS'}: <strong style={{ color: 'var(--text)' }}>{project.fps} fps</strong></div>
                <div>{zh ? '总时长' : 'Duration'}: <strong style={{ color: 'var(--text)' }}>{totalDur.toFixed(2)}s</strong></div>
                <div>{zh ? '片段 / 媒体' : 'Clips / Media'}: <strong style={{ color: 'var(--text)' }}>{project.clips.length} / {project.assets.length}</strong></div>
              </div>
            </div>

            <div className="dc-surface-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <StudioIcon name="shield" size={14} />
                  <span>{zh ? '交付前统一工程体检' : 'Pre-Delivery Health Check'}</span>
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.5 }}>
                {zh
                  ? '一键检查离线素材、黑场间隙、-14 LUFS 响度偏差及分镜连戏问题，并支持自动修复。'
                  : 'Inspect offline media, black gaps, -14 LUFS loudness compliance, and storyboard continuity.'}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="pill-btn" onClick={onOpenHealthCheck}>
                  {zh ? '剪辑工程健康体检' : 'Timeline Health Check'}
                </button>
                {!editOnlyMode && (
                  <button
                    type="button"
                    className="tool-btn"
                    onClick={async () => {
                      await studio.ensureStudioLoaded()
                      await studio.handleRunAudit('draft')
                    }}
                  >
                    {zh ? '分镜发射前巡检' : 'Studio Preflight Audit'}
                  </button>
                )}
              </div>
            </div>

            <div className="dc-surface-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{zh ? '最近导出任务' : 'Recent Exports'}</span>
                <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{exportJobs.length}</span>
              </div>
              {exportJobs.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-faint)', padding: '8px 0' }}>
                  {zh ? '尚未发起导出任务；导出进度也会同步显示在底部状态栏任务中心。' : 'No export jobs yet. Progress also appears in the bottom Task Center.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {exportJobs.slice(0, 5).map((job) => (
                    <div
                      key={job.jobId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 6,
                        border: '1px solid var(--stroke)',
                        background: 'var(--field)'
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="dc-ellipsis" style={{ fontSize: 11.5, fontWeight: 600 }}>{job.filename}</div>
                        <div className="mono" style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                          {job.status} · {Math.round(job.progress ?? 0)}% · {job.width}×{job.height}
                        </div>
                      </div>
                      {job.status === 'done' && job.outputPath && (
                        <button type="button" className="tool-btn" onClick={() => onShowExportInFolder(job.outputPath)}>
                          {zh ? '定位' : 'Reveal'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
