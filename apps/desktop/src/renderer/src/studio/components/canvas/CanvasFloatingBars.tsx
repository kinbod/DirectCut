// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useRef } from 'react'
import { StudioIcon, type StudioIconName } from '../../../components/Icons'
import { buildMediaUrl } from '../../studioTypes'
import type { CanvasAlignMode, CanvasToolMode } from './canvasPortsAndLayout'

const ACCENT_OUTLINE_BTN_STYLE: React.CSSProperties = {
  background:
    'linear-gradient(135deg, color-mix(in srgb, var(--accent) 24%, var(--panel)), color-mix(in srgb, var(--accent) 14%, var(--raised)))',
  border: '1px solid var(--accent)',
  color: 'var(--text)'
}

function lbl(labels: Record<string, string> | undefined, key: string, fallback: string): string {
  return labels?.[key] || fallback
}

// ============================================================================
// CanvasBottomBar
// ============================================================================

export interface CanvasBottomBarProps {
  toolMode: CanvasToolMode
  zoom: number
  minimapVisible: boolean
  busy: boolean
  isRunningWorkflow?: boolean
  labels?: Record<string, string>
  onChangeToolMode: (mode: CanvasToolMode) => void
  onZoomStep: (delta: number) => void
  onResetZoom?: () => void
  onFitView: () => void
  onAutoLayout: () => void
  onToggleMinimap: () => void
  onRunWorkflow: () => void
}

export const CanvasBottomBar: React.FC<CanvasBottomBarProps> = ({
  toolMode,
  zoom,
  minimapVisible,
  busy,
  isRunningWorkflow = false,
  labels,
  onChangeToolMode,
  onZoomStep,
  onResetZoom,
  onFitView,
  onAutoLayout,
  onToggleMinimap,
  onRunWorkflow
}) => {
  return (
    <div
      className="dc-canvas-bottom-bar"
      data-testid="canvas-bottom-bar"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="dc-canvas-bar-group">
        <button
          type="button"
          className={`dc-canvas-bar-btn ${toolMode === 'select' ? 'is-active' : ''}`}
          data-testid="btn-canvas-tool-select"
          aria-pressed={toolMode === 'select'}
          title={lbl(labels, 'toolSelect', 'Select (V)')}
          onClick={() => onChangeToolMode('select')}
        >
          <StudioIcon name="cursor" size={13} />
        </button>
        <button
          type="button"
          className={`dc-canvas-bar-btn ${toolMode === 'pan' ? 'is-active' : ''}`}
          data-testid="btn-canvas-tool-pan"
          aria-pressed={toolMode === 'pan'}
          title={lbl(labels, 'toolPan', 'Pan (H / Space)')}
          onClick={() => onChangeToolMode('pan')}
        >
          <StudioIcon name="hand" size={13} />
        </button>
      </div>

      <div className="dc-canvas-bar-sep" />

      <div className="dc-canvas-bar-group">
        <button
          type="button"
          className="dc-canvas-bar-btn"
          title={lbl(labels, 'zoomOut', 'Zoom Out')}
          onClick={() => onZoomStep(-0.12)}
        >
          −
        </button>
        <button
          type="button"
          className="dc-canvas-bar-zoom-pct"
          title={lbl(labels, 'resetZoom', 'Reset 100%')}
          onClick={() => (onResetZoom ? onResetZoom() : onFitView())}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className="dc-canvas-bar-btn"
          title={lbl(labels, 'zoomIn', 'Zoom In')}
          onClick={() => onZoomStep(0.12)}
        >
          +
        </button>
      </div>

      <div className="dc-canvas-bar-sep" />

      <div className="dc-canvas-bar-group">
        <button
          type="button"
          className="dc-canvas-bar-btn"
          data-testid="btn-canvas-bottom-fit"
          title={lbl(labels, 'fitView', 'Fit View (F)')}
          onClick={onFitView}
        >
          <StudioIcon name="fit" size={13} />
        </button>
        <button
          type="button"
          className="dc-canvas-bar-btn"
          data-testid="btn-canvas-bottom-autolayout"
          title={lbl(labels, 'autoLayout', 'Auto-Layout')}
          disabled={busy}
          onClick={onAutoLayout}
        >
          <StudioIcon name="layers" size={13} />
        </button>
        <button
          type="button"
          className={`dc-canvas-bar-btn ${minimapVisible ? 'is-active' : ''}`}
          data-testid="btn-canvas-toggle-minimap"
          title={lbl(labels, 'toggleMinimap', 'Toggle Minimap')}
          onClick={onToggleMinimap}
        >
          <StudioIcon name="grid" size={13} />
        </button>
      </div>

      <div className="dc-canvas-bar-sep" />

      <button
        type="button"
        className="btn btn-xs dc-canvas-run-workflow-btn"
        data-testid="btn-canvas-run-workflow"
        style={ACCENT_OUTLINE_BTN_STYLE}
        disabled={busy}
        onClick={onRunWorkflow}
      >
        <StudioIcon name={isRunningWorkflow ? 'hourglass' : 'play'} size={12} />
        <span>
          {isRunningWorkflow
            ? lbl(labels, 'runningWorkflow', 'Running...')
            : lbl(labels, 'runWorkflow', 'Run Workflow')}
        </span>
      </button>
    </div>
  )
}

// ============================================================================
// MultiSelectBar
// ============================================================================

export interface MultiSelectBarProps {
  selectedCount: number
  busy: boolean
  labels?: Record<string, string>
  onAlign: (mode: CanvasAlignMode) => void
  onBatchRun: () => void
  onDuplicate: () => void
  onDelete: () => void
  onClear: () => void
}

export const MultiSelectBar: React.FC<MultiSelectBarProps> = ({
  selectedCount,
  busy,
  labels,
  onAlign,
  onBatchRun,
  onDuplicate,
  onDelete,
  onClear
}) => {
  if (selectedCount < 2) return null

  const countLabel = lbl(labels, 'multiSelectedCount', `${selectedCount} selected`).replace(
    '{count}',
    String(selectedCount)
  )

  return (
    <div
      className="dc-canvas-multiselect-bar"
      data-testid="canvas-multiselect-bar"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <span className="dc-canvas-ms-count">{countLabel}</span>

      <div className="dc-canvas-bar-sep" />

      <div className="dc-canvas-bar-group">
        <button
          type="button"
          className="dc-canvas-bar-btn"
          data-testid="btn-canvas-align-left"
          title={lbl(labels, 'alignLeft', 'Align Left')}
          disabled={busy}
          onClick={() => onAlign('left')}
        >
          <StudioIcon name="alignLeft" size={13} />
        </button>
        <button
          type="button"
          className="dc-canvas-bar-btn"
          data-testid="btn-canvas-align-top"
          title={lbl(labels, 'alignTop', 'Align Top')}
          disabled={busy}
          onClick={() => onAlign('top')}
        >
          <StudioIcon name="alignTop" size={13} />
        </button>
        <button
          type="button"
          className="dc-canvas-bar-btn"
          data-testid="btn-canvas-align-center-y"
          title={lbl(labels, 'alignCenterY', 'Align Vertical Center')}
          disabled={busy}
          onClick={() => onAlign('center-y')}
        >
          <StudioIcon name="alignCenterY" size={13} />
        </button>
        <button
          type="button"
          className="dc-canvas-bar-btn"
          data-testid="btn-canvas-distribute-x"
          title={lbl(labels, 'distributeX', 'Distribute Horizontally')}
          disabled={busy}
          onClick={() => onAlign('distribute-x')}
        >
          <StudioIcon name="distributeX" size={13} />
        </button>
      </div>

      <div className="dc-canvas-bar-sep" />

      <button
        type="button"
        className="btn btn-xs dc-canvas-run-workflow-btn"
        data-testid="btn-canvas-batch-run"
        style={ACCENT_OUTLINE_BTN_STYLE}
        disabled={busy}
        onClick={onBatchRun}
      >
        <StudioIcon name="play" size={12} />
        <span>{lbl(labels, 'batchRun', 'Run Selected')}</span>
      </button>

      <button
        type="button"
        className="dc-canvas-bar-btn"
        data-testid="btn-canvas-batch-duplicate"
        title={lbl(labels, 'duplicate', 'Duplicate (Ctrl+D)')}
        disabled={busy}
        onClick={onDuplicate}
      >
        <StudioIcon name="copy" size={13} />
      </button>
      <button
        type="button"
        className="dc-canvas-bar-btn is-danger"
        data-testid="btn-canvas-batch-delete"
        title={lbl(labels, 'delete', 'Delete (Del)')}
        disabled={busy}
        onClick={onDelete}
      >
        <StudioIcon name="trash" size={13} />
      </button>
      <button
        type="button"
        className="dc-canvas-bar-btn"
        data-testid="btn-canvas-batch-clear"
        title={lbl(labels, 'clearSelection', 'Clear Selection (Esc)')}
        onClick={onClear}
      >
        ×
      </button>
    </div>
  )
}

// ============================================================================
// CanvasContextMenu
// ============================================================================

export interface CanvasContextMenuItem {
  id: string
  label: string
  icon?: StudioIconName
  shortcut?: string
  danger?: boolean
  disabled?: boolean
  separatorBefore?: boolean
  onSelect: () => void
}

export interface CanvasContextMenuProps {
  screenX: number
  screenY: number
  viewportWidth: number
  viewportHeight: number
  items: CanvasContextMenuItem[]
  onClose: () => void
}

const CTX_WIDTH = 216

export const CanvasContextMenu: React.FC<CanvasContextMenuProps> = ({
  screenX,
  screenY,
  viewportWidth,
  viewportHeight,
  items,
  onClose
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [onClose])

  const pos = useMemo(() => {
    const estH = 16 + items.length * 32
    let left = screenX
    let top = screenY
    if (left + CTX_WIDTH > viewportWidth - 10) left = screenX - CTX_WIDTH
    if (top + estH > viewportHeight - 10) top = viewportHeight - estH - 10
    return {
      left: Math.max(8, Math.min(left, Math.max(8, viewportWidth - CTX_WIDTH - 8))),
      top: Math.max(8, Math.min(top, Math.max(8, viewportHeight - 100)))
    }
  }, [items.length, screenX, screenY, viewportHeight, viewportWidth])

  return (
    <div
      ref={menuRef}
      className="dc-canvas-context-menu"
      data-testid="canvas-context-menu"
      style={{ left: pos.left, top: pos.top, width: CTX_WIDTH }}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => (
        <React.Fragment key={item.id}>
          {item.separatorBefore && <div className="dc-canvas-ctx-sep" />}
          <button
            type="button"
            className={`dc-canvas-ctx-item ${item.danger ? 'is-danger' : ''}`}
            disabled={item.disabled}
            onClick={() => {
              item.onSelect()
              onClose()
            }}
          >
            <span className="dc-canvas-ctx-item-left">
              {item.icon && <StudioIcon name={item.icon} size={13} />}
              <span>{item.label}</span>
            </span>
            {item.shortcut && <span className="dc-canvas-ctx-shortcut">{item.shortcut}</span>}
          </button>
        </React.Fragment>
      ))}
    </div>
  )
}

// ============================================================================
// CanvasMediaLightbox
// ============================================================================

export interface CanvasMediaLightboxProps {
  title: string
  mediaPath: string
  mediaType: 'image' | 'video'
  labels?: Record<string, string>
  onClose: () => void
}

export const CanvasMediaLightbox: React.FC<CanvasMediaLightboxProps> = ({
  title,
  mediaPath,
  mediaType,
  labels,
  onClose
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="dc-canvas-lightbox-backdrop"
      data-testid="canvas-media-lightbox"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="dc-canvas-lightbox-panel" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dc-canvas-lightbox-head">
          <span className="dc-canvas-lightbox-title" title={title}>
            {title}
          </span>
          <button
            type="button"
            className="btn btn-xs"
            onClick={onClose}
            title={lbl(labels, 'lightboxClose', 'Close (Esc)')}
          >
            ×
          </button>
        </div>
        <div className="dc-canvas-lightbox-stage">
          {mediaType === 'video' ? (
            <video
              src={buildMediaUrl(mediaPath)}
              controls
              autoPlay
              playsInline
              className="dc-canvas-lightbox-media"
            />
          ) : (
            <img src={buildMediaUrl(mediaPath)} alt={title} className="dc-canvas-lightbox-media" />
          )}
        </div>
        <div className="dc-canvas-lightbox-foot">
          <span>{lbl(labels, 'lightboxHint', 'Click outside or press Esc to close')}</span>
          <span className="dc-canvas-lightbox-path" title={mediaPath}>
            {mediaPath.split(/[\\/]/).pop()}
          </span>
        </div>
      </div>
    </div>
  )
}
