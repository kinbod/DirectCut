// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  CrewDeskSession,
  DirectorAnnotationShape,
  DirectorAnnotationShapeKind,
  DirectorNoteAnchorKind,
  DirectorNoteStorageInfo,
  NormalizedRoiBox
} from '../../../../shared/agentCrewTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
import { PromptTextarea } from '../../components/PromptInput'

export interface DirectorAnnotateContext {
  anchorKind: DirectorNoteAnchorKind
  stage: string
  timecodeSec?: number
  clipId?: string
  shotId?: string
  deskId?: string
  initialFrameUrl?: string
}

export interface DirectorAnnotateOverlayProps {
  lang?: UILanguage
  open: boolean
  context: DirectorAnnotateContext
  desks: CrewDeskSession[]
  captureFrame?: () => Promise<string | null>
  onClose: () => void
  onSaved: (dispatched: boolean) => void
  onNotify: (msg: string, err?: boolean) => void
}

const MARKUP_COLORS = ['#ff4a1c', '#f59e0b', '#38bdf8'] as const

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000
}

function calcUnionRoi(shapes: DirectorAnnotationShape[]): NormalizedRoiBox | undefined {
  if (shapes.length === 0) return undefined
  let minX = 1
  let minY = 1
  let maxX = 0
  let maxY = 0
  for (const s of shapes) {
    minX = Math.min(minX, s.x1, s.x2)
    minY = Math.min(minY, s.y1, s.y2)
    maxX = Math.max(maxX, s.x1, s.x2)
    maxY = Math.max(maxY, s.y1, s.y2)
  }
  const x = round4(clamp01(minX))
  const y = round4(clamp01(minY))
  const w = round4(Math.min(Math.max(0.005, maxX - minX), 1 - x))
  const h = round4(Math.min(Math.max(0.005, maxY - minY), 1 - y))
  return { x, y, w, h }
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  s: DirectorAnnotationShape,
  w: number,
  h: number
): void {
  const x1 = s.x1 * w
  const y1 = s.y1 * h
  const x2 = s.x2 * w
  const y2 = s.y2 * h
  const color = s.color || '#ff4a1c'
  const lineW = Math.max(2.5, Math.round(Math.min(w, h) * 0.007))

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = lineW
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 4

  if (s.kind === 'rect') {
    const rx = Math.min(x1, x2)
    const ry = Math.min(y1, y2)
    const rw = Math.abs(x2 - x1)
    const rh = Math.abs(y2 - y1)
    ctx.strokeRect(rx, ry, rw, rh)
  } else if (s.kind === 'ellipse') {
    const cx = (x1 + x2) / 2
    const cy = (y1 + y2) / 2
    const rx = Math.max(2, Math.abs(x2 - x1) / 2)
    const ry = Math.max(2, Math.abs(y2 - y1) / 2)
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    const angle = Math.atan2(y2 - y1, x2 - x1)
    const headLen = Math.max(11, lineW * 4)
    ctx.beginPath()
    ctx.moveTo(x2, y2)
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6))
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6))
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

export const DirectorAnnotateOverlay: React.FC<DirectorAnnotateOverlayProps> = ({
  lang,
  open,
  context,
  desks,
  captureFrame,
  onClose,
  onSaved,
  onNotify
}) => {
  const { t } = useStudioI18n(lang)
  const [comment, setComment] = useState('')
  const [targetDeskId, setTargetDeskId] = useState(context.deskId || '')
  const [saving, setSaving] = useState(false)
  const [tool, setTool] = useState<DirectorAnnotationShapeKind>('rect')
  const [color, setColor] = useState<string>(MARKUP_COLORS[0])
  const [shapes, setShapes] = useState<DirectorAnnotationShape[]>([])
  const [draftShape, setDraftShape] = useState<DirectorAnnotationShape | null>(null)
  const [frameUrl, setFrameUrl] = useState<string>('')
  const [capturing, setCapturing] = useState(false)
  const [storageInfo, setStorageInfo] = useState<DirectorNoteStorageInfo | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const drawingRef = useRef(false)
  const draftShapeRef = useRef<DirectorAnnotationShape | null>(null)
  const captureFrameRef = useRef(captureFrame)
  captureFrameRef.current = captureFrame
  const contextRef = useRef(context)
  contextRef.current = context
  const desksRef = useRef(desks)
  desksRef.current = desks
  const wasOpenRef = useRef(false)

  const loadFrame = useCallback(async () => {
    const ctx = contextRef.current
    setCapturing(true)
    try {
      if (ctx.initialFrameUrl) {
        setFrameUrl(ctx.initialFrameUrl)
        return
      }
      if (captureFrameRef.current) {
        const local = await captureFrameRef.current()
        if (local) {
          setFrameUrl(local)
          return
        }
      }
      if (window.directCutCrew?.captureFrame) {
        const res = await window.directCutCrew.captureFrame(ctx.timecodeSec)
        if (res?.ok && res.dataUrl) {
          setFrameUrl(res.dataUrl)
          return
        }
      }
      setFrameUrl('')
    } catch {
      setFrameUrl('')
    } finally {
      setCapturing(false)
    }
  }, [])

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const ctx = contextRef.current
      const currentDesks = desksRef.current
      setComment('')
      setShapes([])
      draftShapeRef.current = null
      setDraftShape(null)
      setTargetDeskId(ctx.deskId || currentDesks[0]?.deskId || '')
      void loadFrame()
      if (window.directCutCrew?.getNotesStorage) {
        void window.directCutCrew.getNotesStorage().then(setStorageInfo).catch(() => {})
      }
    }
    wasOpenRef.current = open
  }, [open, loadFrame])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onClose])

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = canvas.width
    const h = canvas.height
    ctx.clearRect(0, 0, w, h)

    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      ctx.drawImage(imgRef.current, 0, 0, w, h)
    } else {
      ctx.fillStyle = '#181a20'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.lineWidth = 1
      for (let i = 1; i < 3; i += 1) {
        ctx.beginPath()
        ctx.moveTo((w * i) / 3, 0)
        ctx.lineTo((w * i) / 3, h)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(0, (h * i) / 3)
        ctx.lineTo(w, (h * i) / 3)
        ctx.stroke()
      }
    }

    for (const s of shapes) drawShape(ctx, s, w, h)
    if (draftShape) drawShape(ctx, draftShape, w, h)
  }, [shapes, draftShape])

  useEffect(() => {
    if (!frameUrl) {
      imgRef.current = null
      redrawCanvas()
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      imgRef.current = img
      redrawCanvas()
    }
    img.onerror = () => {
      imgRef.current = null
      redrawCanvas()
    }
    img.src = frameUrl
  }, [frameUrl, redrawCanvas])

  useEffect(() => {
    redrawCanvas()
  }, [redrawCanvas])

  const unionRoi = useMemo(() => calcUnionRoi(shapes), [shapes])

  const toNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = rect.width > 0 ? clamp01((e.clientX - rect.left) / rect.width) : 0
    const y = rect.height > 0 ? clamp01((e.clientY - rect.top) / rect.height) : 0
    return { x: round4(x), y: round4(y) }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic events or non-capturable pointers
    }
    const pt = toNormPoint(e)
    drawingRef.current = true
    const next: DirectorAnnotationShape = { kind: tool, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color }
    draftShapeRef.current = next
    setDraftShape(next)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !draftShapeRef.current) return
    const pt = toNormPoint(e)
    const next: DirectorAnnotationShape = { ...draftShapeRef.current, x2: pt.x, y2: pt.y }
    draftShapeRef.current = next
    setDraftShape(next)
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    drawingRef.current = false
    const prev = draftShapeRef.current
    draftShapeRef.current = null
    setDraftShape(null)
    const pt = toNormPoint(e)
    if (prev && (Math.abs(pt.x - prev.x1) > 0.008 || Math.abs(pt.y - prev.y1) > 0.008)) {
      const finalized: DirectorAnnotationShape = { ...prev, x2: pt.x, y2: pt.y }
      setShapes((list) => [...list, finalized])
    }
  }

  const buildCompositeDataUrl = (): string | undefined => {
    const canvas = canvasRef.current
    if (!canvas) return frameUrl || undefined
    if (!frameUrl && shapes.length === 0) return undefined
    try {
      return canvas.toDataURL('image/png')
    } catch {
      return frameUrl || undefined
    }
  }

  const handlePickStorageDir = async () => {
    if (!window.directCutCrew?.pickNotesStorageDir) return
    const res = await window.directCutCrew.pickNotesStorageDir()
    if (res?.storage) setStorageInfo(res.storage)
  }

  const handleResetStorageDir = async () => {
    if (!window.directCutCrew?.setNotesStorage) return
    const info = await window.directCutCrew.setNotesStorage('')
    setStorageInfo(info)
  }

  if (!open) return null

  const save = async (dispatchNow: boolean) => {
    if (!comment.trim()) return
    setSaving(true)
    try {
      const compositeUrl = buildCompositeDataUrl()
      const note = await window.directCutCrew.addNote({
        anchorKind: context.anchorKind,
        stage: context.stage,
        timecodeSec: context.timecodeSec,
        clipId: context.clipId,
        shotId: context.shotId,
        deskId: targetDeskId || undefined,
        comment: comment.trim(),
        ...(compositeUrl ? { frameDataUrl: compositeUrl } : {}),
        ...(shapes.length > 0 ? { annotations: shapes } : {}),
        ...(unionRoi ? { roi: unionRoi } : {})
      })
      if (dispatchNow && targetDeskId) {
        const res = await window.directCutCrew.dispatchNotes([note.noteId], targetDeskId)
        onNotify(t('crewNotifyDispatched', { count: res.count }))
        onSaved(true)
      } else {
        onNotify(t('crewNotifyNoteSaved'))
        onSaved(false)
      }
      onClose()
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      data-testid="modal-director-annotate"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 96,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14
      }}
    >
      <div
        style={{
          width: 640,
          maxWidth: '95vw',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'var(--panel)',
          border: '1px solid var(--control)',
          borderRadius: 12,
          padding: 14,
          boxShadow: '0 20px 56px rgba(0, 0, 0, 0.55)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          color: 'var(--text)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
            <StudioIcon name="flag" size={14} /> {t('crewAnnotateTitle')}
          </div>
          <button type="button" className="btn btn-xs" onClick={onClose}>
            {t('commonClose')}
          </button>
        </div>

        <div style={{ fontSize: 11, color: 'var(--text-dim)', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span>{context.stage}</span>
          {typeof context.timecodeSec === 'number' && <span>@{context.timecodeSec.toFixed(2)}s</span>}
          {context.clipId && <span>clip={context.clipId.slice(0, 8)}</span>}
          {context.shotId && <span>shot={context.shotId.slice(0, 8)}</span>}
          {unionRoi && (
            <span className="status-pill" data-testid="annotate-roi-badge" style={{ fontSize: 10, padding: '1px 6px' }}>
              ROI {unionRoi.x.toFixed(2)},{unionRoi.y.toFixed(2)} · {Math.round(unionRoi.w * 100)}%x{Math.round(unionRoi.h * 100)}%
            </span>
          )}
        </div>

        {/* Visual Frame Markup Toolbar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
            {(['rect', 'ellipse', 'arrow'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className={`btn btn-xs ${tool === kind ? 'btn-accent' : ''}`}
                data-testid={`btn-annotate-tool-${kind}`}
                onClick={() => setTool(kind)}
              >
                {kind === 'rect'
                  ? t('crewAnnotateToolRect')
                  : kind === 'ellipse'
                    ? t('crewAnnotateToolEllipse')
                    : t('crewAnnotateToolArrow')}
              </button>
            ))}
            <span style={{ width: 1, height: 14, background: 'var(--stroke)', margin: '0 2px' }} />
            {MARKUP_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onClick={() => setColor(c)}
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: c,
                  border: color === c ? '2px solid var(--text)' : '1px solid rgba(255,255,255,0.25)',
                  cursor: 'pointer',
                  padding: 0
                }}
              />
            ))}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-annotate-undo"
              disabled={shapes.length === 0}
              onClick={() => setShapes((prev) => prev.slice(0, -1))}
            >
              {t('crewAnnotateUndo')}
            </button>
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-annotate-clear"
              disabled={shapes.length === 0}
              onClick={() => setShapes([])}
            >
              {t('crewAnnotateClear')}
            </button>
            <button
              type="button"
              className="btn btn-xs"
              disabled={capturing}
              onClick={() => void loadFrame()}
            >
              {t('crewAnnotateRecapture')}
            </button>
          </div>
        </div>

        {/* Interactive 16:9 Canvas */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '16 / 9',
            maxHeight: 210,
            borderRadius: 8,
            overflow: 'hidden',
            border: '1px solid var(--stroke)',
            background: '#14161b'
          }}
        >
          <canvas
            ref={canvasRef}
            width={640}
            height={360}
            data-testid="canvas-director-annotate"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              width: '100%',
              height: '100%',
              display: 'block',
              cursor: 'crosshair',
              touchAction: 'none'
            }}
          />
          {!frameUrl && !capturing && (
            <div
              style={{
                position: 'absolute',
                left: 8,
                bottom: 8,
                fontSize: 10.5,
                color: 'rgba(255,255,255,0.68)',
                background: 'rgba(0,0,0,0.45)',
                padding: '2px 7px',
                borderRadius: 5,
                pointerEvents: 'none'
              }}
            >
              {t('crewAnnotateNoFrame')}
            </div>
          )}
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{t('crewAnnotateDrawHint')}</div>

        <PromptTextarea
          autoFocus
          className="textarea"
          data-testid="input-director-note-comment"
          style={{ minHeight: 56 }}
          placeholder={t('crewAnnotatePlaceholder')}
          value={comment}
          onChange={setComment}
        />

        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="field" style={{ marginBottom: 0, flex: '1 1 200px' }}>
            <label className="field-label">{t('crewAnnotateDeskLabel')}</label>
            <select
              className="select"
              data-testid="select-director-note-desk"
              value={targetDeskId}
              onChange={(e) => setTargetDeskId(e.target.value)}
            >
              <option value="">{t('crewAnnotateAutoDesk')}</option>
              {desks.map((d) => (
                <option key={d.deskId} value={d.deskId}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>
          <div style={{ flex: '1.4 1 240px', display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ fontSize: 10.5, color: 'var(--text-dim)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span>{t('crewNotesStorageLabel')}</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="btn btn-xs"
                  data-testid="btn-annotate-storage-browse"
                  disabled={storageInfo?.isolated}
                  onClick={() => void handlePickStorageDir()}
                >
                  {t('crewNotesStorageBrowse')}
                </button>
                {storageInfo?.isCustom && (
                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="btn-annotate-storage-reset"
                    onClick={() => void handleResetStorageDir()}
                  >
                    {t('crewNotesStorageReset')}
                  </button>
                )}
              </div>
            </div>
            <div
              data-testid="annotate-storage-dir-value"
              style={{
                fontSize: 10,
                color: 'var(--text-faint)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                padding: '3px 6px',
                borderRadius: 5,
                background: 'var(--sheet)',
                border: '1px solid var(--stroke)'
              }}
              title={storageInfo?.isolated ? t('crewNotesStorageIsolated') : storageInfo?.dir || ''}
            >
              {storageInfo?.isolated ? t('crewNotesStorageIsolated') : storageInfo?.dir || storageInfo?.defaultDir || '...'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-xs"
            data-testid="btn-director-note-save"
            disabled={saving || !comment.trim()}
            onClick={() => void save(false)}
          >
            {t('crewAnnotateSave')}
          </button>
          <button
            type="button"
            className="btn btn-xs btn-accent"
            data-testid="btn-director-note-dispatch"
            disabled={saving || !comment.trim() || !targetDeskId}
            onClick={() => void save(true)}
          >
            {t('crewAnnotateSaveDispatch')}
          </button>
        </div>
      </div>
    </div>
  )
}
