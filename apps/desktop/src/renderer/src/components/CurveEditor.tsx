// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useRef, useState } from 'react'

export interface CurveHandle {
  id: string
  /** Normalized horizontal position [0..1] across clip duration */
  x: number
  /** Normalized vertical position [0..1] (0 = bottom, 1 = top) */
  y: number
  color?: string
  smooth?: boolean
}

interface CurveEditorProps {
  /** Strictly matches Editroom's compact 76pt interactive curve strip height */
  height?: number
  handles: CurveHandle[]
  smooth?: boolean
  baselineY?: number
  yLabels?: [string, string]
  /** Optional normalized playhead position [0..1] inside clip duration */
  playheadNorm?: number | null
  selectedHandleId?: string | null
  onSelectHandle?: (id: string | null) => void
  onAddPoint?: (nx: number, ny: number) => void
  onDeletePoint?: (id: string) => void
  testId?: string
  onChange: (handleId: string, nextX: number, nextY: number) => void
  onCommit?: () => void
}

/**
 * Interactive piecewise curve editor for SpeedRamp & ZoomMove animations.
 * Supports free multi-point insertion, dragging, deletion, and per-node smooth/linear interpolation.
 */
export const CurveEditor: React.FC<CurveEditorProps> = ({
  height = 76,
  handles,
  smooth = true,
  baselineY = 0.25,
  yLabels = ['Max', 'Min'],
  playheadNorm = null,
  selectedHandleId = null,
  onSelectHandle,
  onAddPoint,
  onDeletePoint,
  testId,
  onChange,
  onCommit
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)

  const padX = 10
  const padY = 8
  const vbW = 240
  const vbH = height

  const toSvgX = (nx: number): number => padX + Math.max(0, Math.min(1, nx)) * (vbW - padX * 2)
  const toSvgY = (ny: number): number => padY + (1 - Math.max(0, Math.min(1, ny))) * (vbH - padY * 2)

  const clientToNorm = (clientX: number, clientY: number): { nx: number; ny: number } | null => {
    const el = svgRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * vbW
    const relY = ((clientY - rect.top) / Math.max(1, rect.height)) * vbH
    return {
      nx: Math.max(0, Math.min(1, (relX - padX) / (vbW - padX * 2))),
      ny: Math.max(0, Math.min(1, 1 - (relY - padY) / (vbH - padY * 2)))
    }
  }

  const sorted = [...handles].sort((a, b) => a.x - b.x)

  const buildPath = (): string => {
    if (sorted.length === 0) return ''
    const pts = sorted.map((h) => ({ x: toSvgX(h.x), y: toSvgY(h.y), smooth: h.smooth ?? smooth }))
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1]
      const curr = pts[i]
      if (prev.smooth || curr.smooth) {
        const cx = (prev.x + curr.x) * 0.5
        d += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`
      } else {
        d += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`
      }
    }
    return d
  }

  const buildFillPath = (): string => {
    const line = buildPath()
    if (!line || sorted.length === 0) return ''
    const firstX = toSvgX(sorted[0].x)
    const lastX = toSvgX(sorted[sorted.length - 1].x)
    const bottomY = vbH - padY
    return `${line} L ${lastX.toFixed(1)} ${bottomY.toFixed(1)} L ${firstX.toFixed(1)} ${bottomY.toFixed(1)} Z`
  }

  const updateFromClient = (id: string, clientX: number, clientY: number): void => {
    const norm = clientToNorm(clientX, clientY)
    if (!norm) return
    onChange(id, norm.nx, norm.ny)
  }

  const startDrag = (id: string, e: React.MouseEvent): void => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    setActiveId(id)
    onSelectHandle?.(id)
    const onMove = (ev: MouseEvent): void => updateFromClient(id, ev.clientX, ev.clientY)
    const onUp = (): void => {
      setActiveId(null)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      onCommit?.()
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  return (
    <div
      tabIndex={onDeletePoint ? 0 : undefined}
      data-testid={testId}
      onKeyDown={(e) => {
        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedHandleId && onDeletePoint) {
          e.preventDefault()
          onDeletePoint(selectedHandleId)
        }
      }}
      style={{
        position: 'relative',
        height,
        borderRadius: 6,
        background: 'var(--field)',
        border: '1px solid var(--stroke)',
        overflow: 'hidden',
        userSelect: 'none',
        cursor: onAddPoint ? 'crosshair' : 'default'
      }}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${vbW} ${vbH}`}
        preserveAspectRatio="none"
        style={{ width: '100%', height: '100%', display: 'block' }}
        onMouseDown={(e) => {
          if (e.button !== 0 || !onAddPoint) return
          const norm = clientToNorm(e.clientX, e.clientY)
          if (norm) onAddPoint(norm.nx, norm.ny)
        }}
      >
        <line
          x1={padX}
          x2={vbW - padX}
          y1={toSvgY(baselineY)}
          y2={toSvgY(baselineY)}
          stroke="var(--stroke)"
          strokeDasharray="3 3"
          strokeWidth={1}
        />
        <path d={buildFillPath()} fill="rgba(255,74,28,0.14)" />
        <path d={buildPath()} fill="none" stroke="var(--accent)" strokeWidth={1.75} />
        {typeof playheadNorm === 'number' && Number.isFinite(playheadNorm) && playheadNorm >= 0 && playheadNorm <= 1 && (
          <g style={{ pointerEvents: 'none' }}>
            <line
              x1={toSvgX(playheadNorm)}
              x2={toSvgX(playheadNorm)}
              y1={2}
              y2={vbH - 2}
              stroke="#ff4a1c"
              strokeWidth={1.25}
              opacity={0.9}
            />
            <polygon
              points={`${(toSvgX(playheadNorm) - 3.2).toFixed(1)},2 ${(toSvgX(playheadNorm) + 3.2).toFixed(1)},2 ${toSvgX(playheadNorm).toFixed(1)},6.5`}
              fill="#ff4a1c"
            />
          </g>
        )}
        {sorted.map((h) => {
          const cx = toSvgX(h.x)
          const cy = toSvgY(h.y)
          const active = activeId === h.id || selectedHandleId === h.id
          return (
            <g
              key={h.id}
              data-testid={`curve-node-${h.id}`}
              style={{ cursor: 'grab' }}
              onMouseDown={(e) => startDrag(h.id, e)}
              onContextMenu={(e) => {
                if (!onDeletePoint) return
                e.preventDefault()
                e.stopPropagation()
                onDeletePoint(h.id)
              }}
            >
              <circle cx={cx} cy={cy} r={8} fill="transparent" />
              <circle
                cx={cx}
                cy={cy}
                r={active ? 4.8 : 3.5}
                fill={active ? '#f5c542' : (h.color ?? '#fff')}
                stroke="var(--accent)"
                strokeWidth={1.6}
              />
            </g>
          )
        })}
      </svg>
      <span
        className="mono"
        style={{
          position: 'absolute',
          top: 2,
          left: 5,
          fontSize: 9,
          color: 'var(--text-faint)',
          pointerEvents: 'none'
        }}
      >
        {yLabels[0]}
      </span>
      <span
        className="mono"
        style={{
          position: 'absolute',
          bottom: 2,
          left: 5,
          fontSize: 9,
          color: 'var(--text-faint)',
          pointerEvents: 'none'
        }}
      >
        {yLabels[1]}
      </span>
    </div>
  )
}
