// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import type { McpStatus, RenderJob, TelaHardwareStatus } from '@shared/studioTypes'

interface StatusBarProps {
  hwStatus: TelaHardwareStatus | null
  mcpStatus: McpStatus
  byoaReadyCount: number
  byoaDrawerOpen: boolean
  jobs: RenderJob[]
  theme: 'dark' | 'light'
  unreadCount: number
  errorCount: number
  notificationPanelOpen: boolean
  onOpenTelaModal: () => void
  onOpenMcpModal: () => void
  onToggleByoaDrawer: () => void
  onToggleTheme: () => void
  onToggleNotifications: () => void
  onCancelJob: (jobId: string) => void
}

export const StatusBar: React.FC<StatusBarProps> = ({
  hwStatus,
  mcpStatus,
  byoaReadyCount,
  byoaDrawerOpen,
  jobs,
  theme,
  unreadCount,
  errorCount,
  notificationPanelOpen,
  onOpenTelaModal,
  onOpenMcpModal,
  onToggleByoaDrawer,
  onToggleTheme,
  onToggleNotifications,
  onCancelJob
}) => {
  const [queueOpen, setQueueOpen] = useState(false)

  const runningJobs = jobs.filter((j) => j.status === 'running' || j.status === 'queued')
  const completedCount = jobs.filter((j) => j.status === 'completed').length
  const failedCount = jobs.filter((j) => j.status === 'failed').length

  const gpuShort = hwStatus?.gpu?.ok
    ? `${hwStatus.gpu.name.replace('NVIDIA ', '').replace(' Workstation Edition', '')} · ${Math.round(hwStatus.gpu.freeVramMiB / 1024)}/${Math.round(hwStatus.gpu.totalVramMiB / 1024)}G`
    : 'GPU 检测中'
  const readyWorkers = (hwStatus?.workers || []).filter((w) => w.running && w.ready).length
  const toolCount = mcpStatus.toolCount || 51

  return (
    <footer className="statusbar" data-testid="region-statusbar">
      <div className="statusbar-left">
        <button
          type="button"
          className="statusbar-item"
          data-testid="btn-tela-status"
          onClick={onOpenTelaModal}
          title={hwStatus?.executionPlan?.rationale || 'Tela 硬件体检与常驻池管理'}
        >
          <span className={`dot ${hwStatus?.gpu?.ok ? '' : 'warn'}`} />
          <span>{gpuShort}</span>
          {readyWorkers > 0 && (
            <span style={{ color: 'var(--green)', fontWeight: 700 }}>· ⚡热机×{readyWorkers}</span>
          )}
        </button>

        <div className="statusbar-queue-wrap">
          <button
            type="button"
            className={`statusbar-item ${runningJobs.length > 0 ? 'active' : ''}`}
            data-testid="statusbar-queue-pill"
            onClick={() => setQueueOpen((v) => !v)}
            title="全局渲染队列进度（点击展开/收起任务列表）"
          >
            {runningJobs.length > 0 ? (
              <>
                <span className="statusbar-spinner" />
                <span>渲染中 {runningJobs.length} · {runningJobs[0].label}</span>
              </>
            ) : (
              <span>
                队列空闲 · 已完成 {completedCount}
                {failedCount > 0 ? ` · 失败 ${failedCount}` : ''}
              </span>
            )}
          </button>

          {queueOpen && (
            <div className="statusbar-queue-popover" data-testid="statusbar-queue-popover">
              <div className="panel-header" style={{ padding: '6px 10px' }}>
                <span className="panel-title">⚡ 全局渲染队列 ({jobs.length})</span>
                <button type="button" className="btn btn-xs" onClick={() => setQueueOpen(false)}>
                  关闭
                </button>
              </div>
              <div className="statusbar-queue-list">
                {jobs.length === 0 ? (
                  <div style={{ padding: 12, textAlign: 'center', color: 'var(--text-2)', fontSize: 11 }}>
                    暂无渲染任务（按 R 渲染当前镜头，Shift+R 批量 Draft）
                  </div>
                ) : (
                  jobs.slice().reverse().slice(0, 12).map((j) => (
                    <div key={j.jobId} className="statusbar-queue-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 11, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {j.label} ({j.tier})
                        </div>
                        <div style={{ fontSize: 10, color: j.status === 'failed' ? 'var(--red)' : 'var(--text-2)' }}>
                          {j.status} · {j.wallSec.toFixed(1)}s{j.error ? ` · ${j.error.slice(0, 40)}` : ''}
                        </div>
                      </div>
                      {(j.status === 'running' || j.status === 'queued') && (
                        <button
                          type="button"
                          className="btn btn-xs"
                          style={{ color: 'var(--red)' }}
                          onClick={() => onCancelJob(j.jobId)}
                        >
                          取消
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="statusbar-right">
        <button
          type="button"
          className="statusbar-item"
          data-testid="btn-mcp-status"
          onClick={onOpenMcpModal}
          title={`一键接入编程 Agent (${toolCount}/${toolCount} MCP)`}
        >
          <span className={`dot ${mcpStatus.running ? '' : 'warn'}`} />
          <span>MCP {toolCount}{mcpStatus.running ? `:${mcpStatus.port}` : ' 离线'}</span>
        </button>

        <button
          type="button"
          className={`statusbar-item ${byoaDrawerOpen ? 'active' : ''}`}
          data-testid="btn-byoa-director"
          onClick={onToggleByoaDrawer}
          title="打开原生 BYOA 编程 Agent 导演台"
        >
          <span className={`dot ${byoaReadyCount > 0 ? '' : 'warn'}`} />
          <span>🤖 BYOA ({byoaReadyCount})</span>
        </button>

        <button
          type="button"
          className="statusbar-item"
          data-testid="btn-theme-toggle"
          onClick={onToggleTheme}
          title="切换深色 / 浅色主题"
        >
          <span>{theme === 'dark' ? '☀ 亮色' : '🌙 暗黑'}</span>
        </button>

        <button
          type="button"
          className={`statusbar-item ${notificationPanelOpen ? 'active' : ''}`}
          data-testid="btn-notifications"
          onClick={onToggleNotifications}
          title="通知与错误历史"
        >
          <span>🔔</span>
          {errorCount > 0 ? (
            <span className="statusbar-badge err">{errorCount}</span>
          ) : unreadCount > 0 ? (
            <span className="statusbar-badge">{unreadCount}</span>
          ) : (
            <span>0</span>
          )}
        </button>
      </div>
    </footer>
  )
}
