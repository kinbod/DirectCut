// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useMemo } from 'react'
import type { StudioCanvasEdge, StudioCanvasNode } from '../../studioTypes'
import {
  getChannelForPort,
  getPortDisplayLabel,
  PORT_CHANNEL_COLORS,
  PORT_SEMANTIC_COLORS
} from './canvasPortsAndLayout'

export interface DraftConnectionState {
  fromNodeId: string
  direction: 'downstream' | 'upstream'
  startX: number
  startY: number
  endX: number
  endY: number
  port: string
  hoverTargetNodeId?: string
  hoverCompatible?: boolean
}

export interface SemanticEdgesLayerProps {
  edges: StudioCanvasEdge[]
  nodeMap: Map<string, StudioCanvasNode>
  selectedEdgeId: string
  runningShotIds?: Set<string>
  queuedShotIds?: Set<string>
  draftConnection?: DraftConnectionState | null
  isZh: boolean
  portLabels?: Record<string, string>
  disconnectLabel?: string
  onSelectEdge: (edgeId: string) => void
  onDisconnectEdge: (edgeId: string) => void
}

function buildCubicBezier(x1: number, y1: number, x2: number, y2: number): {
  d: string
  midX: number
  midY: number
} {
  const dx = Math.abs(x2 - x1)
  const cx = Math.max(52, Math.min(240, dx * 0.48))
  const c1x = x1 + cx
  const c1y = y1
  const c2x = x2 - cx
  const c2y = y2
  const d = `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`
  // Exact cubic Bezier midpoint at t = 0.5
  const midX = 0.125 * x1 + 0.375 * c1x + 0.375 * c2x + 0.125 * x2
  const midY = 0.125 * y1 + 0.375 * c1y + 0.375 * c2y + 0.125 * y2
  return { d, midX, midY }
}

export function getEdgeColor(port: string, fromKind?: string): string {
  if (PORT_SEMANTIC_COLORS[port]) return PORT_SEMANTIC_COLORS[port]
  return PORT_CHANNEL_COLORS[getChannelForPort(port, fromKind)]
}

export const SemanticEdgesLayer: React.FC<SemanticEdgesLayerProps> = ({
  edges,
  nodeMap,
  selectedEdgeId,
  runningShotIds,
  queuedShotIds,
  draftConnection,
  isZh,
  portLabels,
  disconnectLabel = 'Disconnect',
  onSelectEdge,
  onDisconnectEdge
}) => {
  const computedEdges = useMemo(() => {
    const out: Array<{
      edge: StudioCanvasEdge
      d: string
      x2: number
      y2: number
      midX: number
      midY: number
      color: string
      label: string
      isSelected: boolean
      isFlowing: boolean
    }> = []

    for (const edge of edges) {
      const fromN = nodeMap.get(edge.fromNodeId)
      const toN = nodeMap.get(edge.toNodeId)
      if (!fromN || !toN) continue
      const fw = fromN.width || 260
      const fh = fromN.height || 160
      const th = toN.height || 160
      const x1 = fromN.x + fw
      const y1 = fromN.y + fh * 0.5
      const x2 = toN.x
      const y2 = toN.y + th * 0.5
      const { d, midX, midY } = buildCubicBezier(x1, y1, x2, y2)
      const color = getEdgeColor(edge.port, fromN.kind)
      const isSelected = selectedEdgeId === edge.id
      const targetShotId = toN.kind === 'shot' ? toN.refId : ''
      const isRunning = Boolean(targetShotId && runningShotIds?.has(targetShotId))
      const isQueued = Boolean(targetShotId && queuedShotIds?.has(targetShotId))
      out.push({
        edge,
        d,
        x2,
        y2,
        midX,
        midY,
        color,
        label: getPortDisplayLabel(edge.port, isZh, portLabels),
        isSelected,
        isFlowing: isSelected || isRunning || isQueued
      })
    }
    return out
  }, [edges, isZh, nodeMap, portLabels, queuedShotIds, runningShotIds, selectedEdgeId])

  const draftGeom = useMemo(() => {
    if (!draftConnection) return null
    const fromLeft = draftConnection.direction === 'upstream'
    const sx = draftConnection.startX
    const sy = draftConnection.startY
    const ex = draftConnection.endX
    const ey = draftConnection.endY
    const { d } = fromLeft ? buildCubicBezier(ex, ey, sx, sy) : buildCubicBezier(sx, sy, ex, ey)
    const color =
      draftConnection.hoverTargetNodeId && draftConnection.hoverCompatible === false
        ? '#ef4444'
        : getEdgeColor(draftConnection.port)
    return { d, color }
  }, [draftConnection])

  return (
    <>
      <svg
        className="canvas-svg-edges dc-canvas-svg-edges"
        style={{ overflow: 'visible', width: 1, height: 1, position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}
        data-canvas-bg="1"
      >
        <defs>
          <marker
            id="dc-edge-arrow-draft"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--accent)" />
          </marker>
        </defs>

        {computedEdges.map(({ edge, d, x2, y2, color, isSelected, isFlowing }) => (
          <g
            key={edge.id}
            style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
            onMouseDown={(ev) => {
              ev.stopPropagation()
              onSelectEdge(edge.id)
            }}
          >
            <path d={d} fill="none" stroke="transparent" strokeWidth={16} />
            <path
              d={d}
              fill="none"
              stroke={isSelected ? 'var(--accent)' : color}
              strokeWidth={isSelected ? 3 : 2.1}
              strokeOpacity={isSelected ? 0.96 : 0.72}
              strokeLinecap="round"
            />
            {isFlowing && (
              <path
                d={d}
                fill="none"
                stroke={isSelected ? 'var(--accent)' : color}
                strokeWidth={isSelected ? 3.2 : 2.6}
                strokeDasharray="7 7"
                strokeLinecap="round"
                className="dc-canvas-edge-flow"
              />
            )}
            <circle cx={x2} cy={y2} r={isSelected ? 4.8 : 3.6} fill={isSelected ? 'var(--accent)' : color} />
          </g>
        ))}

        {draftGeom && (
          <path
            d={draftGeom.d}
            fill="none"
            stroke={draftGeom.color}
            strokeWidth={2.5}
            strokeDasharray="6 6"
            strokeLinecap="round"
            markerEnd={draftConnection?.direction === 'downstream' ? 'url(#dc-edge-arrow-draft)' : undefined}
            markerStart={draftConnection?.direction === 'upstream' ? 'url(#dc-edge-arrow-draft)' : undefined}
            className="dc-canvas-edge-flow"
          />
        )}
      </svg>

      <div className="dc-canvas-edge-pills-layer">
        {computedEdges.map(({ edge, midX, midY, color, label, isSelected }) => (
          <div
            key={`pill_${edge.id}`}
            className={`dc-canvas-edge-pill ${isSelected ? 'is-selected' : ''}`}
            style={{
              left: midX,
              top: midY,
              borderColor: isSelected ? 'var(--accent)' : color
            }}
            onMouseDown={(ev) => {
              ev.stopPropagation()
              onSelectEdge(edge.id)
            }}
          >
            <span
              className="dc-canvas-edge-pill-dot"
              style={{ background: isSelected ? 'var(--accent)' : color }}
            />
            <span className="dc-canvas-edge-pill-label">{label}</span>
            <button
              type="button"
              className="dc-canvas-edge-pill-close"
              data-testid={`btn-edge-disconnect-${edge.id}`}
              title={disconnectLabel}
              aria-label={disconnectLabel}
              onMouseDown={(ev) => ev.stopPropagation()}
              onClick={(ev) => {
                ev.stopPropagation()
                onDisconnectEdge(edge.id)
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
