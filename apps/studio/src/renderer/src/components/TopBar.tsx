// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useRef, useState } from 'react'
import type { WorkspaceMode } from '@shared/studioTypes'
import { getStageDef, type StudioStage } from '../shell/stages'

interface TopBarProps {
  projectName: string
  projectPath: string
  activeStage: StudioStage
  workspaceMode: WorkspaceMode
  canUndo: boolean
  canRedo: boolean
  busy: boolean
  onChangeWorkspaceMode: (mode: WorkspaceMode) => void
  onOpenCommandPalette: () => void
  onStagePrimaryAction: (stage: StudioStage) => void
  onNewProject: () => void
  onOpenTemplatesModal: () => void
  onOpenProject: () => void
  onSaveProject: () => void
  onExportBundle: () => void
  onUndo: () => void
  onRedo: () => void
  onOpenAboutModal: () => void
  onSendToDirectCut: () => void
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  projectPath,
  activeStage,
  workspaceMode,
  canUndo,
  canRedo,
  busy,
  onChangeWorkspaceMode,
  onOpenCommandPalette,
  onStagePrimaryAction,
  onNewProject,
  onOpenTemplatesModal,
  onOpenProject,
  onSaveProject,
  onExportBundle,
  onUndo,
  onRedo,
  onOpenAboutModal,
  onSendToDirectCut
}) => {
  const [projMenuOpen, setProjMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!projMenuOpen) return
    const onDocDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProjMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', onDocDown)
    return () => window.removeEventListener('mousedown', onDocDown)
  }, [projMenuOpen])

  const stageDef = getStageDef(activeStage)

  return (
    <header className="topbar-compact" data-testid="region-topbar">
      <div className="topbar-compact-left">
        <div
          className="brand-badge"
          data-testid="btn-about-studio"
          role="button"
          tabIndex={0}
          onClick={onOpenAboutModal}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onOpenAboutModal()
            }
          }}
          style={{ cursor: 'pointer' }}
          title="关于 DirectStudio 与开源许可 (v1.0.0)"
        >
          <span className="brand-dot">S</span>
        </div>

        <div className="proj-menu-wrap" ref={menuRef}>
          <button
            type="button"
            className={`proj-menu-trigger ${projMenuOpen ? 'open' : ''}`}
            data-testid="btn-project-menu"
            onClick={() => setProjMenuOpen((v) => !v)}
            title={projectPath || '工程菜单（新建 / 模板 / 打开 / 保存 / 导出包）'}
          >
            <span className="proj-menu-name">{projectName || 'Untitled DirectStudio'}</span>
            <span style={{ fontSize: 9, color: 'var(--text-2)' }}>▾</span>
          </button>

          {projMenuOpen && (
            <div className="proj-menu-popover" data-testid="project-menu-popover">
              <button
                type="button"
                className="proj-menu-item"
                disabled={busy}
                onClick={() => {
                  setProjMenuOpen(false)
                  onNewProject()
                }}
              >
                <span>＋ 新建空白工程</span>
              </button>
              <button
                type="button"
                className="proj-menu-item"
                data-testid="btn-templates"
                disabled={busy}
                onClick={() => {
                  setProjMenuOpen(false)
                  onOpenTemplatesModal()
                }}
              >
                <span>📚 从 18 套模板新建...</span>
              </button>
              <div className="proj-menu-divider" />
              <button
                type="button"
                className="proj-menu-item"
                disabled={busy}
                onClick={() => {
                  setProjMenuOpen(false)
                  onOpenProject()
                }}
              >
                <span>📂 打开工程 (.dstudio / .zip)</span>
              </button>
              <button
                type="button"
                className="proj-menu-item"
                disabled={busy}
                onClick={() => {
                  setProjMenuOpen(false)
                  onSaveProject()
                }}
              >
                <span>💾 保存工程</span>
                <kbd>Ctrl+S</kbd>
              </button>
              <button
                type="button"
                className="proj-menu-item"
                data-testid="btn-export-bundle"
                disabled={busy}
                onClick={() => {
                  setProjMenuOpen(false)
                  onExportBundle()
                }}
              >
                <span>📦 导出便携包 (.dstudio.zip)</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn btn-xs"
          data-testid="btn-undo"
          onClick={onUndo}
          disabled={!canUndo || busy}
          title="撤销 (Ctrl+Z)"
        >
          ↶ 撤销
        </button>
        <button
          type="button"
          className="btn btn-xs"
          data-testid="btn-redo"
          onClick={onRedo}
          disabled={!canRedo || busy}
          title="重做 (Ctrl+Y)"
        >
          ↷ 重做
        </button>
      </div>

      <div className="topbar-compact-center">
        <span className="stage-breadcrumb">
          <span>{stageDef.icon}</span>
          <span>{stageDef.label}</span>
          <span>›</span>
        </span>
        <div className="stage-subtabs" role="tablist" aria-label="阶段子视图切换">
          {stageDef.subModes.map((sub) => (
            <button
              key={sub.mode}
              type="button"
              className={`stage-subtab-btn ${workspaceMode === sub.mode ? 'active' : ''}`}
              data-testid={sub.testId}
              onClick={() => onChangeWorkspaceMode(sub.mode)}
              title={sub.title}
            >
              <span>{sub.icon}</span>
              <span>{sub.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="topbar-compact-right">
        <button
          type="button"
          className="cmd-trigger-btn"
          data-testid="btn-command-palette"
          onClick={onOpenCommandPalette}
          title="打开全局命令面板 (Ctrl+K)"
        >
          <span>⌘ 命令</span>
          <kbd>Ctrl+K</kbd>
        </button>

        <button
          type="button"
          className="btn btn-xs btn-accent"
          data-testid="btn-stage-primary-action"
          disabled={busy}
          onClick={() => onStagePrimaryAction(activeStage)}
        >
          {stageDef.primaryActionLabel}
        </button>

        <button
          type="button"
          className="btn btn-white topbar-directcut-btn"
          data-testid="btn-send-directcut"
          onClick={onSendToDirectCut}
          disabled={busy}
        >
          送入 DirectCut →
        </button>
      </div>
    </header>
  )
}
