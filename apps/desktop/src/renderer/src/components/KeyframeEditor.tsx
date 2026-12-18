// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  evaluateKeyframes,
  getSegmentBezierHandles,
  listDynamicKeyframeProperties,
  type DynamicKeyframePropertyDef,
  type KeyframeEasingKind
} from '../../../shared/wave2Catalog'
import type { Clip, KeyframePoint } from '../types/project'

interface KeyframeEditorProps {
  clip: Clip
  language: string
  playheadSec: number
  selectedPropKey?: string
  onSelectPropKey?: (key: string) => void
  onUpdateKeyframesLive: (next: Record<string, KeyframePoint[]> | undefined) => void
  onCommit: () => void
}

const COMPACT_W = 240
const COMPACT_H = 104
const WIDE_W = 600
const WIDE_H = 240
const PAD_L = 10
const PAD_R = 10
const PAD_T = 12
const PAD_B = 14

const EASING_PRESETS: ReadonlyArray<{ id: KeyframeEasingKind; zh: string; en: string }> = [
  { id: 'linear', zh: '线性', en: 'Linear' },
  { id: 'ease_in', zh: '缓入', en: 'EaseIn' },
  { id: 'ease_out', zh: '缓出', en: 'EaseOut' },
  { id: 'ease_in_out', zh: '缓入出', en: 'EaseInOut' },
  { id: 'bezier', zh: '贝塞尔', en: 'Bezier' }
]

export const KeyframeEditor: React.FC<KeyframeEditorProps> = ({
  clip,
  language,
  playheadSec,
  selectedPropKey,
  onSelectPropKey,
  onUpdateKeyframesLive,
  onCommit
}) => {
  const zh = language.toLowerCase().startsWith('zh')
  const [internalPropKey, setInternalPropKey] = useState<string>('scale')
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [wideOpen, setWideOpen] = useState(false)
  const [defaultEasing, setDefaultEasing] = useState<KeyframeEasingKind>('ease_in_out')
  const compactSvgRef = useRef<SVGSVGElement | null>(null)
  const wideSvgRef = useRef<SVGSVGElement | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  const propKey = selectedPropKey ?? internalPropKey
  const setPropKey = (nextKey: string): void => {
    setInternalPropKey(nextKey)
    onSelectPropKey?.(nextKey)
  }

  const allProps = useMemo<DynamicKeyframePropertyDef[]>(
    () =>
      listDynamicKeyframeProperties({
        fxStack: clip.fxStack,
        masks: clip.masks,
        existingKeys: Object.keys(clip.keyframes ?? {})
      }),
    [clip.fxStack, clip.masks, clip.keyframes]
  )

  useEffect(() => {
    dragCleanupRef.current?.()
    dragCleanupRef.current = null
    setSelectedIdx(null)
  }, [clip.id, propKey])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!wideOpen) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setWideOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [wideOpen])

  const propDef = useMemo(
    () => allProps.find((p) => p.id === propKey) ?? allProps[2] ?? allProps[0],
    [allProps, propKey]
  )

  const points: KeyframePoint[] = useMemo(() => {
    const raw = clip.keyframes?.[propKey]
    if (!Array.isArray(raw)) return []
    return [...raw].sort((a, b) => a.time - b.time)
  }, [clip.keyframes, propKey])

  const dur = Math.max(0.1, clip.duration)
  const localTime = Math.max(0, Math.min(dur, playheadSec - clip.start))
  const currentVal = evaluateKeyframes(points, localTime, propDef.defaultValue)

  const writeTrack = (nextPts: KeyframePoint[], commitNow = false): KeyframePoint[] => {
    const sorted = [...nextPts].sort((a, b) => a.time - b.time)
    const nextMap: Record<string, KeyframePoint[]> = { ...(clip.keyframes ?? {}) }
    if (sorted.length === 0) {
      delete nextMap[propKey]
    } else {
      nextMap[propKey] = sorted
    }
    onUpdateKeyframesLive(Object.keys(nextMap).length > 0 ? nextMap : undefined)
    if (commitNow) onCommit()
    return sorted
  }

  const handleAddOrUpdateAtPlayhead = (): void => {
    const t = Number(localTime.toFixed(3))
    const val = Number(currentVal.toFixed(3))
    const idx = points.findIndex((p) => Math.abs(p.time - t) < 0.04)
    if (idx >= 0) {
      const copy = points.map((p, i) => (i === idx ? { ...p, value: val } : p))
      writeTrack(copy, true)
      setSelectedIdx(idx)
      return
    }
    const next = [...points, { time: t, value: val, easing: defaultEasing }].sort(
      (a, b) => a.time - b.time
    )
    writeTrack(next, true)
    setSelectedIdx(next.findIndex((p) => Math.abs(p.time - t) < 1e-4))
  }

  const handleDeleteSelected = (): void => {
    if (selectedIdx === null || !points[selectedIdx]) return
    const next = points.filter((_, i) => i !== selectedIdx)
    writeTrack(next, true)
    setSelectedIdx(next.length > 0 ? Math.min(selectedIdx, next.length - 1) : null)
  }

  const applyEasingPreset = (easing: KeyframeEasingKind): void => {
    setDefaultEasing(easing)
    if (points.length === 0) return
    if (selectedIdx !== null && points[selectedIdx]) {
      const next = points.map((p, i) => (i === selectedIdx ? { ...p, easing } : p))
      writeTrack(next, true)
      return
    }
    const next = points.map((p) => ({ ...p, easing }))
    writeTrack(next, true)
  }

  const renderSvgCurve = (
    svgW: number,
    svgH: number,
    svgRefObj: React.RefObject<SVGSVGElement | null>,
    extraClass = ''
  ): React.ReactNode => {
    const plotW = svgW - PAD_L - PAD_R
    const plotH = svgH - PAD_T - PAD_B
    const toX = (t: number): number => PAD_L + (Math.max(0, Math.min(dur, t)) / dur) * plotW
    const toY = (v: number): number => {
      const span = Math.max(1e-6, propDef.max - propDef.min)
      const n = Math.max(0, Math.min(1, (v - propDef.min) / span))
      return PAD_T + (1 - n) * plotH
    }
    const fromX = (px: number): number => Math.max(0, Math.min(dur, ((px - PAD_L) / plotW) * dur))
    const fromY = (py: number): number => {
      const n = Math.max(0, Math.min(1, 1 - (py - PAD_T) / plotH))
      return propDef.min + n * (propDef.max - propDef.min)
    }

    const samples = svgW > 300 ? 120 : 64
    const cmds: string[] = []
    if (points.length > 0) {
      for (let i = 0; i <= samples; i++) {
        const t = (dur * i) / samples
        const v = evaluateKeyframes(points, t, propDef.defaultValue)
        cmds.push(`${i === 0 ? 'M' : 'L'}${toX(t).toFixed(1)},${toY(v).toFixed(1)}`)
      }
    }
    const curvePath = cmds.join(' ')

    const startDragPoint = (idx: number) => (e: React.PointerEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      dragCleanupRef.current?.()
      setSelectedIdx(idx)
      const svg = svgRefObj.current
      if (!svg || !points[idx]) return
      const rect = svg.getBoundingClientRect()
      const basePoints = points.map((pt) => ({ ...pt }))
      const activeClipId = clip.id
      let draggedObj = basePoints[idx]
      let moved = false
      const move = (ev: PointerEvent): void => {
        if (activeClipId !== clip.id) return
        moved = true
        const px = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * svgW
        const py = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * svgH
        const nt = Number(fromX(px).toFixed(3))
        const nv = Number(fromY(py).toFixed(3))
        draggedObj = { ...draggedObj, time: nt, value: nv }
        const next = basePoints.map((pt, i) => (i === idx ? draggedObj : pt))
        const sorted = writeTrack(next, false)
        const nextSel = sorted.indexOf(draggedObj)
        if (nextSel >= 0) setSelectedIdx(nextSel)
      }
      const finish = (commit: boolean): void => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onCancel)
        dragCleanupRef.current = null
        if (commit && moved) onCommit()
      }
      const onUp = (): void => finish(true)
      const onCancel = (): void => finish(false)
      dragCleanupRef.current = () => finish(false)
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onCancel)
    }

    const startDragHandle = (segIdx: number, side: 'out' | 'in') => (e: React.PointerEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      dragCleanupRef.current?.()
      const a = points[segIdx]
      const b = points[segIdx + 1]
      const svg = svgRefObj.current
      if (!a || !b || !svg) return
      const rect = svg.getBoundingClientRect()
      const basePoints = points.map((pt) => ({ ...pt }))
      const { p1: origP1, p2: origP2 } = getSegmentBezierHandles(a, b)
      const dt = Math.max(1e-4, b.time - a.time)
      const dv = b.value - a.value
      let moved = false
      const move = (ev: PointerEvent): void => {
        moved = true
        const px = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * svgW
        const py = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * svgH
        const t = fromX(px)
        const v = fromY(py)
        const hx = Number(Math.max(0.02, Math.min(0.98, (t - a.time) / dt)).toFixed(3))
        const hy = Math.abs(dv) > 1e-4 ? Number(Math.max(-0.5, Math.min(1.5, (v - a.value) / dv)).toFixed(3)) : 0.5
        const next = basePoints.map((pt, i) => {
          if (side === 'out' && i === segIdx) {
            return { ...pt, easing: 'bezier' as KeyframeEasingKind, handleOut: [hx, hy] as [number, number] }
          }
          if (side === 'out' && i === segIdx + 1) {
            return { ...pt, handleIn: pt.handleIn ?? ([origP2[0], origP2[1]] as [number, number]) }
          }
          if (side === 'in' && i === segIdx) {
            return {
              ...pt,
              easing: 'bezier' as KeyframeEasingKind,
              handleOut: pt.handleOut ?? ([origP1[0], origP1[1]] as [number, number])
            }
          }
          if (side === 'in' && i === segIdx + 1) {
            return { ...pt, handleIn: [hx, hy] as [number, number] }
          }
          return pt
        })
        writeTrack(next, false)
      }
      const finish = (commit: boolean): void => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onCancel)
        dragCleanupRef.current = null
        if (commit && moved) onCommit()
      }
      const onUp = (): void => finish(true)
      const onCancel = (): void => finish(false)
      dragCleanupRef.current = () => finish(false)
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onCancel)
    }

    return (
      <svg
        ref={svgRefObj}
        viewBox={`0 0 ${svgW} ${svgH}`}
        className={`kf-svg ${extraClass}`.trim()}
      >
        <line x1={PAD_L} y1={PAD_T} x2={svgW - PAD_R} y2={PAD_T} stroke="rgba(255,255,255,0.08)" />
        <line x1={PAD_L} y1={PAD_T + plotH * 0.5} x2={svgW - PAD_R} y2={PAD_T + plotH * 0.5} stroke="rgba(255,255,255,0.08)" strokeDasharray="2 2" />
        <line x1={PAD_L} y1={svgH - PAD_B} x2={svgW - PAD_R} y2={svgH - PAD_B} stroke="rgba(255,255,255,0.08)" />

        <line
          x1={toX(localTime)}
          y1={PAD_T - 2}
          x2={toX(localTime)}
          y2={svgH - PAD_B + 2}
          stroke="rgba(245, 197, 66, 0.72)"
          strokeWidth={1}
        />

        {curvePath && (
          <path d={curvePath} fill="none" stroke="var(--accent)" strokeWidth={svgW > 300 ? 2.2 : 1.8} strokeLinejoin="round" />
        )}

        {selectedIdx !== null && points[selectedIdx] && points[selectedIdx + 1] && (() => {
          const a = points[selectedIdx]
          const b = points[selectedIdx + 1]
          const { p1, p2 } = getSegmentBezierHandles(a, b)
          const dt = b.time - a.time
          const dv = b.value - a.value
          const h1x = toX(a.time + p1[0] * dt)
          const h1y = toY(a.value + p1[1] * dv)
          const h2x = toX(a.time + p2[0] * dt)
          const h2y = toY(a.value + p2[1] * dv)
          const r = svgW > 300 ? 5 : 3.8
          return (
            <g>
              <line x1={toX(a.time)} y1={toY(a.value)} x2={h1x} y2={h1y} stroke="#38bdf8" strokeWidth={1} strokeDasharray="2 2" />
              <line x1={toX(b.time)} y1={toY(b.value)} x2={h2x} y2={h2y} stroke="#38bdf8" strokeWidth={1} strokeDasharray="2 2" />
              <circle
                cx={h1x}
                cy={h1y}
                r={r}
                fill="#0b1118"
                stroke="#38bdf8"
                strokeWidth={1.5}
                style={{ cursor: 'grab' }}
                onPointerDown={startDragHandle(selectedIdx, 'out')}
              />
              <circle
                cx={h2x}
                cy={h2y}
                r={r}
                fill="#0b1118"
                stroke="#38bdf8"
                strokeWidth={1.5}
                style={{ cursor: 'grab' }}
                onPointerDown={startDragHandle(selectedIdx, 'in')}
              />
            </g>
          )
        })()}

        {points.map((pt, idx) => {
          const cx = toX(pt.time)
          const cy = toY(pt.value)
          const active = idx === selectedIdx
          const half = svgW > 300 ? 5 : 4
          return (
            <rect
              key={`${idx}-${pt.time}`}
              x={cx - half}
              y={cy - half}
              width={half * 2}
              height={half * 2}
              transform={`rotate(45 ${cx} ${cy})`}
              fill={active ? '#f5c542' : 'var(--accent)'}
              stroke="#0a0c10"
              strokeWidth={1.2}
              style={{ cursor: 'grab' }}
              onPointerDown={startDragPoint(idx)}
            />
          )
        })}
      </svg>
    )
  }

  const selPt = selectedIdx !== null ? points[selectedIdx] ?? null : null
  const activeCountAll = Object.values(clip.keyframes ?? {}).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  )

  return (
    <div className="kf-editor" data-testid="keyframe-editor">
      <div className="kf-toolbar">
        <select
          className="search-box"
          data-testid="keyframe-prop-select"
          style={{ margin: 0, height: 22, fontSize: 10.5, flex: 1, padding: '0 4px' }}
          value={propDef.id}
          onChange={(e) => {
            setPropKey(e.target.value)
            setSelectedIdx(null)
          }}
        >
          {allProps.map((p) => {
            const cnt = clip.keyframes?.[p.id]?.length ?? 0
            return (
              <option key={p.id} value={p.id}>
                {zh ? p.nameZh : p.nameEn}
                {cnt > 0 ? ` (${cnt})` : ''}
              </option>
            )
          })}
        </select>
        <button
          type="button"
          className="tool-btn active"
          data-testid="keyframe-add-btn"
          style={{ height: 22, fontSize: 10, padding: '0 6px' }}
          onClick={handleAddOrUpdateAtPlayhead}
          title={zh ? '在当前播放头添加/更新关键帧' : 'Add or update keyframe at playhead'}
        >
          ◆ +KF
        </button>
        <button
          type="button"
          className={`tool-btn ${wideOpen ? 'active' : ''}`}
          data-testid="keyframe-expand-btn"
          style={{ height: 22, fontSize: 10, padding: '0 5px' }}
          onClick={() => setWideOpen((v) => !v)}
          title={zh ? '展开宽幅曲线编辑器' : 'Expand wide curve editor'}
        >
          ⤢
        </button>
        {points.length > 0 && (
          <button
            type="button"
            className="tool-btn"
            style={{ height: 22, fontSize: 10, padding: '0 5px', color: '#ff6b5b' }}
            onClick={() => {
              writeTrack([], true)
              setSelectedIdx(null)
            }}
            title={zh ? '清空该属性全部关键帧' : 'Clear property keyframes'}
          >
            ×
          </button>
        )}
      </div>

      {/* Easing Curve Presets */}
      <div style={{ display: 'flex', gap: 3, marginBottom: 4 }}>
        {EASING_PRESETS.map((ep) => {
          const isCur = (selPt?.easing ?? defaultEasing) === ep.id
          return (
            <button
              key={ep.id}
              type="button"
              data-testid={`keyframe-easing-preset-${ep.id}`}
              className={`tool-btn ${isCur ? 'active' : ''}`}
              style={{ flex: 1, height: 18, fontSize: 9.5, padding: '0 2px', justifyContent: 'center' }}
              onClick={() => applyEasingPreset(ep.id)}
              title={zh ? `缓动预设：${ep.zh}` : `Easing preset: ${ep.en}`}
            >
              {zh ? ep.zh : ep.en}
            </button>
          )
        })}
      </div>

      {renderSvgCurve(COMPACT_W, COMPACT_H, compactSvgRef)}

      <div className="kf-meta mono">
        <span>
          @{localTime.toFixed(2)}s = {currentVal.toFixed(2)}
          {propDef.unit}
        </span>
        <span>
          {zh ? `共 ${activeCountAll} 帧` : `${activeCountAll} total`}
        </span>
      </div>

      {selPt && selectedIdx !== null && (
        <div className="kf-selected-bar">
          <select
            className="search-box"
            style={{ margin: 0, height: 20, fontSize: 10, flex: 1, padding: '0 4px' }}
            value={selPt.easing ?? 'linear'}
            onChange={(e) => {
              const easing = e.target.value as KeyframeEasingKind
              const next = points.map((p, i) => (i === selectedIdx ? { ...p, easing } : p))
              writeTrack(next, true)
            }}
          >
            <option value="linear">{zh ? '线性 Linear' : 'Linear'}</option>
            <option value="ease_in">{zh ? '缓入 Ease In' : 'Ease In'}</option>
            <option value="ease_out">{zh ? '缓出 Ease Out' : 'Ease Out'}</option>
            <option value="ease_in_out">{zh ? '缓入缓出 Ease In-Out' : 'Ease In-Out'}</option>
            <option value="bezier">{zh ? '自定义贝塞尔 Bezier' : 'Cubic Bezier'}</option>
          </select>
          <input
            type="number"
            className="inspector-input mono"
            style={{ width: 60, height: 20, fontSize: 10 }}
            step={propDef.step}
            min={propDef.min}
            max={propDef.max}
            value={Number(selPt.value.toFixed(3))}
            onChange={(e) => {
              const val = Math.max(propDef.min, Math.min(propDef.max, Number(e.target.value) || 0))
              const next = points.map((p, i) => (i === selectedIdx ? { ...p, value: val } : p))
              writeTrack(next, false)
            }}
            onBlur={onCommit}
          />
          <button
            type="button"
            className="tool-btn"
            style={{ height: 20, fontSize: 10, padding: '0 5px', color: '#ff6b5b' }}
            onClick={handleDeleteSelected}
            title={zh ? '删除选中关键帧' : 'Delete selected keyframe'}
          >
            {zh ? '删' : 'Del'}
          </button>
        </div>
      )}

      {wideOpen && (
        <div
          className="modal-backdrop"
          data-shortcut-surface="modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWideOpen(false)
          }}
        >
          <div
            className="modal-sheet"
            data-testid="keyframe-wide-modal"
            tabIndex={-1}
            style={{ width: 680, maxWidth: '94vw', padding: 16 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                {zh ? '宽幅关键帧曲线编辑器' : 'Wide Keyframe Curve Editor'} · {zh ? propDef.nameZh : propDef.nameEn}
              </span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button
                  type="button"
                  className="tool-btn active"
                  style={{ height: 24, fontSize: 11, padding: '0 8px' }}
                  onClick={handleAddOrUpdateAtPlayhead}
                >
                  ◆ +KF
                </button>
                <button type="button" className="tool-btn" onClick={() => setWideOpen(false)}>
                  ✕
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8, alignItems: 'center' }}>
              <select
                className="search-box"
                style={{ margin: 0, height: 26, fontSize: 11.5, flex: 1 }}
                value={propDef.id}
                onChange={(e) => {
                  setPropKey(e.target.value)
                  setSelectedIdx(null)
                }}
              >
                {allProps.map((p) => {
                  const cnt = clip.keyframes?.[p.id]?.length ?? 0
                  return (
                    <option key={p.id} value={p.id}>
                      {zh ? p.nameZh : p.nameEn}
                      {cnt > 0 ? ` (${cnt})` : ''}
                    </option>
                  )
                })}
              </select>
              <div style={{ display: 'flex', gap: 3 }}>
                {EASING_PRESETS.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    className={`tool-btn ${(selPt?.easing ?? defaultEasing) === ep.id ? 'active' : ''}`}
                    style={{ height: 26, fontSize: 10.5, padding: '0 8px' }}
                    onClick={() => applyEasingPreset(ep.id)}
                  >
                    {zh ? ep.zh : ep.en}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ border: '1px solid var(--stroke)', borderRadius: 6, padding: 6, background: 'var(--field)' }}>
              {renderSvgCurve(WIDE_W, WIDE_H, wideSvgRef)}
            </div>
            <div className="kf-meta mono" style={{ marginTop: 8 }}>
              <span>
                @{localTime.toFixed(3)}s = {currentVal.toFixed(3)}
                {propDef.unit} ({propDef.min} .. {propDef.max})
              </span>
              <span>
                {selPt && selectedIdx !== null
                  ? `${zh ? '选中帧' : 'Selected'} #${selectedIdx + 1}: t=${selPt.time.toFixed(2)}s, v=${selPt.value.toFixed(2)}`
                  : zh
                    ? '点击菱形关键帧编辑贝塞尔手柄'
                    : 'Click a keyframe diamond to edit Bezier handles'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
