// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildMediaUrl,
  isVideoPath,
  type QualityTier,
  type StudioAsset,
  type StudioCanvasEdge,
  type StudioCanvasGraph,
  type StudioCanvasNode,
  type StudioShot,
  type StudioSubtitleCue,
  type TelaHardwareStatus
} from '../studioTypes'
import { useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import { StudioIcon, type StudioIconName } from '../../components/Icons'
import { ShotInspectorHeader } from './inspector/ShotInspectorHeader'
import { ShotRenderFooter } from './inspector/ShotRenderFooter'
import '../styles/studio-workbenches-b.css'

interface CanvasStudioViewProps {
  graph: StudioCanvasGraph | null
  subtitles: StudioSubtitleCue[]
  assets?: StudioAsset[]
  shots?: StudioShot[]
  hwStatus?: TelaHardwareStatus | null
  busy: boolean
  onRefreshGraph: (autoLayout?: boolean) => Promise<void>
  onMutateGraph: (ops: Record<string, unknown>, expectedRevision?: number, quiet?: boolean) => Promise<boolean>
  onOpenShot: (shotId: string) => void
  onSynthesizeAndLipSync: (shotId: string, text: string, speaker: string) => Promise<void>
  onAutoSubtitles: () => Promise<void>
  onExportSubtitledCut: () => Promise<void>
  onSaveTemplate?: () => Promise<void>
  onSyncShotPrompt?: (shotId: string, prompt: string, title?: string) => Promise<void>
  onPatchShot?: (shotId: string, patch: Record<string, unknown>) => Promise<void>
  onRenderShotDraft?: (shotId: string) => void
  onRefineShot?: (shotId: string, tier: QualityTier) => void
  lang?: UILanguage
}

const NODE_COLORS: Record<string, { border: string; badge: string; labelKey: StudioTranslationKey }> = {
  script: { border: '#60a5fa', badge: 'rgba(96, 165, 250, 0.16)', labelKey: 'canvasNodeScript' },
  character: { border: '#f97316', badge: 'rgba(249, 115, 22, 0.16)', labelKey: 'canvasNodeCharacter' },
  prop: { border: '#eab308', badge: 'rgba(234, 179, 8, 0.16)', labelKey: 'canvasNodeProp' },
  scene: { border: '#38bdf8', badge: 'rgba(56, 189, 248, 0.16)', labelKey: 'canvasNodeScene' },
  voice: { border: '#10b981', badge: 'rgba(16, 185, 129, 0.16)', labelKey: 'canvasNodeVoice' },
  shot: { border: '#ff4a1c', badge: 'rgba(255, 74, 28, 0.18)', labelKey: 'canvasNodeShot' },
  subtitle: { border: '#a855f7', badge: 'rgba(168, 85, 247, 0.16)', labelKey: 'canvasNodeSubtitle' },
  export: { border: '#22c55e', badge: 'rgba(34, 197, 94, 0.18)', labelKey: 'canvasNodeExport' }
}

const EDGE_COLORS: Record<string, string> = {
  first_frame: '#f97316',
  last_frame: '#fb7185',
  ref: '#38bdf8',
  audio: '#10b981',
  subtitle: '#a855f7',
  flow: '#9ca3af'
}

interface QuickAddKindSpec {
  kind: string
  icon: StudioIconName
  labelKey: StudioTranslationKey
  defaultTitleKey: StudioTranslationKey
  width: number
  height: number
}

const QUICK_ADD_KINDS: QuickAddKindSpec[] = [
  { kind: 'script', icon: 'edit', labelKey: 'canvasQuickAddScript', defaultTitleKey: 'canvasDefaultTitleScript', width: 240, height: 132 },
  { kind: 'character', icon: 'user', labelKey: 'canvasQuickAddCharacter', defaultTitleKey: 'canvasDefaultTitleCharacter', width: 230, height: 148 },
  { kind: 'scene', icon: 'landscape', labelKey: 'canvasQuickAddScene', defaultTitleKey: 'canvasDefaultTitleScene', width: 230, height: 148 },
  { kind: 'shot', icon: 'clapper', labelKey: 'canvasQuickAddShot', defaultTitleKey: 'canvasDefaultTitleShot', width: 250, height: 158 },
  { kind: 'voice', icon: 'mic', labelKey: 'canvasQuickAddVoice', defaultTitleKey: 'canvasDefaultTitleVoice', width: 220, height: 120 },
  { kind: 'subtitle', icon: 'message', labelKey: 'canvasQuickAddSubtitle', defaultTitleKey: 'canvasDefaultTitleSubtitle', width: 220, height: 120 },
  { kind: 'export', icon: 'rocket', labelKey: 'canvasQuickAddExport', defaultTitleKey: 'canvasDefaultTitleExport', width: 220, height: 120 }
]

const EDGE_PORT_OPTIONS: Array<{ value: string; labelKey: StudioTranslationKey }> = [
  { value: 'flow', labelKey: 'canvasPortFlow' },
  { value: 'ref', labelKey: 'canvasPortRef' },
  { value: 'first_frame', labelKey: 'canvasPortFirstFrame' },
  { value: 'last_frame', labelKey: 'canvasPortLastFrame' },
  { value: 'audio', labelKey: 'canvasPortAudio' },
  { value: 'subtitle', labelKey: 'canvasPortSubtitle' }
]

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|bmp|avif|gif)$/i
const MODEL_3D_EXT_RE = /\.(glb|gltf)$/i

function classifyMediaPath(filePath?: string): 'image' | 'video' | 'model3d' | 'other' {
  if (!filePath) return 'other'
  const clean = filePath.split('?')[0].split('#')[0]
  if (isVideoPath(clean)) return 'video'
  if (MODEL_3D_EXT_RE.test(clean)) return 'model3d'
  if (IMAGE_EXT_RE.test(clean)) return 'image'
  return 'other'
}

function inferDefaultPort(fromKind: string, toKind: string): string {
  if (fromKind === 'character' || fromKind === 'prop') return 'ref'
  if (fromKind === 'scene') return toKind === 'shot' ? 'first_frame' : 'ref'
  if (fromKind === 'voice') return 'audio'
  if (fromKind === 'subtitle') return 'subtitle'
  return 'flow'
}

export const CanvasStudioView: React.FC<CanvasStudioViewProps> = ({
  graph,
  subtitles,
  assets = [],
  shots = [],
  hwStatus,
  busy,
  onRefreshGraph,
  onMutateGraph,
  onOpenShot,
  onSynthesizeAndLipSync,
  onAutoSubtitles,
  onExportSubtitledCut,
  onSaveTemplate,
  onSyncShotPrompt,
  onPatchShot,
  onRenderShotDraft,
  onRefineShot,
  lang
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [nodes, setNodes] = useState<StudioCanvasNode[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState('')
  const [dockDismissed, setDockDismissed] = useState(false)
  const [selectedEdgeId, setSelectedEdgeId] = useState('')
  const [pan, setPan] = useState({ x: 24, y: 24 })
  const [zoom, setZoom] = useState(0.92)
  const [voText, setVoText] = useState('')
  const [voSpeaker, setVoSpeaker] = useState('')
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [connectSourceId, setConnectSourceId] = useState('')
  const [connectPort, setConnectPort] = useState<string>('auto')
  const [editLabel, setEditLabel] = useState('')
  const [editPrompt, setEditPrompt] = useState('')
  const [quickFocusCursor, setQuickFocusCursor] = useState<Record<string, number>>({})
  const [quickSpawn, setQuickSpawn] = useState<{
    screenX: number
    screenY: number
    worldX: number
    worldY: number
    query: string
  } | null>(null)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{
    type: 'node' | 'pan'
    nodeId?: string
    startClientX: number
    startClientY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

  useEffect(() => {
    setNodes(graph?.nodes || [])
  }, [graph])

  useEffect(() => {
    void onRefreshGraph(false)
  }, [onRefreshGraph])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConnectSourceId('')
        setAddMenuOpen(false)
        setQuickSpawn(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const edges: StudioCanvasEdge[] = useMemo(() => graph?.edges || [], [graph])
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])
  const shotMap = useMemo(() => new Map(shots.map((s) => [s.id, s])), [shots])

  const selectedNode = useMemo(
    () => nodeMap.get(selectedNodeId) || nodes.find((n) => n.kind === 'shot') || nodes[0] || null,
    [nodeMap, nodes, selectedNodeId]
  )
  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  )

  useEffect(() => {
    if (!selectedNode) return
    setEditLabel(selectedNode.label || '')
    const linkedShot = selectedNode.refId ? shotMap.get(selectedNode.refId) : undefined
    const p =
      linkedShot?.prompt ||
      (typeof selectedNode.data?.prompt === 'string' ? selectedNode.data.prompt : '') ||
      (typeof selectedNode.data?.text === 'string' ? selectedNode.data.text : '') ||
      (typeof selectedNode.data?.notes === 'string' ? selectedNode.data.notes : '')
    setEditPrompt(p)
    if (selectedNode.kind === 'shot') {
      const dlg = typeof selectedNode.data?.dialogue === 'string' ? selectedNode.data.dialogue : linkedShot?.dialogue || ''
      const spk = typeof selectedNode.data?.speaker === 'string' ? selectedNode.data.speaker : linkedShot?.speaker || ''
      setVoText(dlg)
      setVoSpeaker(spk)
    }
  }, [selectedNode, shotMap])

  const resolveNodeThumbnail = useCallback(
    (node: StudioCanvasNode): { mediaPath: string; mediaType: 'image' | 'video' | 'model3d' | 'other' } => {
      if (node.refId) {
        const asset = assetMap.get(node.refId)
        if (asset?.filePath) {
          return { mediaPath: asset.filePath, mediaType: classifyMediaPath(asset.filePath) }
        }
        const shot = shotMap.get(node.refId)
        if (shot) {
          if (shot.firstFrameAssetId) {
            const ff = assetMap.get(shot.firstFrameAssetId)
            if (ff?.filePath && classifyMediaPath(ff.filePath) === 'image') {
              return { mediaPath: ff.filePath, mediaType: 'image' }
            }
          }
          const refImg = shot.refs?.find((r) => {
            const a = assetMap.get(r.assetId)
            return a?.filePath && classifyMediaPath(a.filePath) === 'image'
          })
          if (refImg) {
            const a = assetMap.get(refImg.assetId)
            if (a?.filePath) return { mediaPath: a.filePath, mediaType: 'image' }
          }
          const activeTake = shot.takes.find((tk) => tk.id === shot.activeTakeId) || shot.takes[shot.takes.length - 1]
          if (activeTake?.outputPath) {
            return { mediaPath: activeTake.outputPath, mediaType: classifyMediaPath(activeTake.outputPath) }
          }
        }
      }
      const dataPath =
        (typeof node.data?.filePath === 'string' && node.data.filePath) ||
        (typeof node.data?.imagePath === 'string' && node.data.imagePath) ||
        (typeof node.data?.takePath === 'string' && node.data.takePath) ||
        ''
      return { mediaPath: dataPath, mediaType: classifyMediaPath(dataPath) }
    },
    [assetMap, shotMap]
  )

  const handleFitView = useCallback(() => {
    const vp = viewportRef.current
    if (!vp || nodes.length === 0) {
      setPan({ x: 24, y: 24 })
      setZoom(0.92)
      return
    }
    const vw = vp.clientWidth || 800
    const vh = vp.clientHeight || 560
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const n of nodes) {
      minX = Math.min(minX, n.x)
      minY = Math.min(minY, n.y)
      maxX = Math.max(maxX, n.x + (n.width || 240))
      maxY = Math.max(maxY, n.y + (n.height || 132))
    }
    const bw = Math.max(200, maxX - minX)
    const bh = Math.max(150, maxY - minY)
    const pad = 48
    const nextZoom = Math.max(0.45, Math.min(1.25, Math.min((vw - pad * 2) / bw, (vh - pad * 2) / bh)))
    const cx = minX + bw * 0.5
    const cy = minY + bh * 0.5
    setZoom(Number(nextZoom.toFixed(2)))
    setPan({
      x: Math.round(vw * 0.5 - cx * nextZoom),
      y: Math.round(vh * 0.5 - cy * nextZoom)
    })
  }, [nodes])

  const handleQuickAddNode = useCallback(
    async (
      kindSpec: QuickAddKindSpec,
      overridePos?: { worldX: number; worldY: number },
      customNode?: { refId?: string; label?: string; data?: Record<string, unknown> }
    ) => {
      setAddMenuOpen(false)
      setQuickSpawn(null)
      const vp = viewportRef.current
      const vw = vp?.clientWidth || 760
      const vh = vp?.clientHeight || 520
      const centerX = overridePos
        ? Math.round(overridePos.worldX)
        : Math.round((vw * 0.45 - pan.x) / zoom - kindSpec.width * 0.5 + (nodes.length % 4) * 28)
      const centerY = overridePos
        ? Math.round(overridePos.worldY)
        : Math.round((vh * 0.45 - pan.y) / zoom - kindSpec.height * 0.5 + (nodes.length % 4) * 24)
      const nodeId = `node_${kindSpec.kind}_${Date.now().toString(36)}`
      const ok = await onMutateGraph(
        {
          addNodes: [
            {
              id: nodeId,
              kind: kindSpec.kind,
              refId: customNode?.refId || '',
              label: customNode?.label || `${t(kindSpec.defaultTitleKey)} #${nodes.length + 1}`,
              x: Math.max(20, centerX),
              y: Math.max(20, centerY),
              width: kindSpec.width,
              height: kindSpec.height,
              data: customNode?.data || {
                prompt:
                  kindSpec.kind === 'script'
                    ? t('canvasDefaultScriptPrompt')
                    : kindSpec.kind === 'shot'
                      ? 'Warm natural sunlight cinematic medium shot with crisp depth.'
                      : ''
              }
            }
          ]
        },
        graph?.revision
      )
      if (ok) {
        setSelectedNodeId(nodeId)
        setDockDismissed(false)
      }
    },
    [graph?.revision, nodes.length, onMutateGraph, pan.x, pan.y, t, zoom]
  )

  const focusNodeGroup = useCallback(
    (groupKey: 'script' | 'assets' | 'shot' | 'audio') => {
      const matchKinds =
        groupKey === 'script'
          ? ['script']
          : groupKey === 'assets'
            ? ['character', 'prop', 'scene']
            : groupKey === 'shot'
              ? ['shot']
              : ['voice', 'subtitle', 'export']
      const candidates = nodes.filter((n) => matchKinds.includes(n.kind))
      const list = candidates.length > 0 ? candidates : nodes
      if (list.length === 0) return
      const idx = (quickFocusCursor[groupKey] || 0) % list.length
      const target = list[idx]
      setQuickFocusCursor((prev) => ({ ...prev, [groupKey]: idx + 1 }))
      setSelectedNodeId(target.id)
      setDockDismissed(false)
      const vp = viewportRef.current
      const vw = vp?.clientWidth || 800
      const vh = vp?.clientHeight || 540
      const nextZoom = 1.0
      const cx = target.x + (target.width || 240) * 0.5
      const cy = target.y + (target.height || 132) * 0.5
      setZoom(nextZoom)
      setPan({
        x: Math.round(vw * 0.5 - cx * nextZoom),
        y: Math.round(vh * 0.48 - cy * nextZoom)
      })
    },
    [nodes, quickFocusCursor]
  )

  const quickSpawnCandidates = useMemo(() => {
    const q = (quickSpawn?.query || '').trim().toLowerCase()
    const baseItems = QUICK_ADD_KINDS.map((k) => ({
      id: `kind_${k.kind}`,
      icon: k.icon,
      title: t(k.labelKey),
      subtitle: t('canvasNewBlankNode'),
      kindSpec: k,
      refId: '',
      customLabel: '',
      data: undefined as Record<string, unknown> | undefined
    }))
    const assetItems = assets.map((a) => {
      const mappedKind = a.kind === 'audio' ? 'voice' : a.kind === 'refmod' ? 'character' : a.kind
      const spec = QUICK_ADD_KINDS.find((k) => k.kind === mappedKind) || QUICK_ADD_KINDS[1]
      return {
        id: `asset_${a.id}`,
        icon: 'paperclip' as StudioIconName,
        title: a.name,
        subtitle: t('canvasProjectAssetMeta', { kind: a.kind }),
        kindSpec: spec,
        refId: a.id,
        customLabel: a.name,
        data: { filePath: a.filePath, prompt: a.prompt || '' }
      }
    })
    const all = [...baseItems, ...assetItems]
    if (!q) return all.slice(0, 12)
    return all
      .filter((item) => item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q))
      .slice(0, 12)
  }, [assets, quickSpawn?.query, t])

  const handleCompleteConnection = useCallback(
    async (targetNodeId: string) => {
      if (!connectSourceId || connectSourceId === targetNodeId) {
        setConnectSourceId('')
        return
      }
      const src = nodeMap.get(connectSourceId)
      const dst = nodeMap.get(targetNodeId)
      const resolvedPort =
        connectPort === 'auto'
          ? inferDefaultPort(src?.kind || 'flow', dst?.kind || 'shot')
          : connectPort
      const edgeId = `edge_${Date.now().toString(36)}`
      await onMutateGraph(
        {
          addEdges: [
            {
              id: edgeId,
              fromNodeId: connectSourceId,
              toNodeId: targetNodeId,
              port: resolvedPort
            }
          ]
        },
        graph?.revision
      )
      setConnectSourceId('')
      setSelectedEdgeId(edgeId)
    },
    [connectPort, connectSourceId, graph?.revision, nodeMap, onMutateGraph]
  )

  const handleDeleteSelectedEdge = useCallback(async () => {
    if (!selectedEdge) return
    const ok = await onMutateGraph(
      { removeEdgeIds: [selectedEdge.id] },
      graph?.revision
    )
    if (ok) setSelectedEdgeId('')
  }, [graph?.revision, onMutateGraph, selectedEdge])

  const handleSaveNodeInspect = useCallback(async () => {
    if (!selectedNode) return
    const nextData = {
      ...(selectedNode.data || {}),
      prompt: editPrompt,
      text: editPrompt
    }
    await onMutateGraph(
      {
        updateNodes: [
          {
            id: selectedNode.id,
            label: editLabel.trim() || selectedNode.label,
            data: nextData
          }
        ]
      },
      graph?.revision
    )
    if (selectedNode.kind === 'shot' && selectedNode.refId && onSyncShotPrompt) {
      await onSyncShotPrompt(selectedNode.refId, editPrompt, editLabel.trim() || undefined)
    }
  }, [editLabel, editPrompt, graph?.revision, onMutateGraph, onSyncShotPrompt, selectedNode])

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const d = dragRef.current
      if (!d) return
      const dx = e.clientX - d.startClientX
      const dy = e.clientY - d.startClientY
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) d.moved = true
      if (d.type === 'pan') {
        setPan({ x: d.originX + dx, y: d.originY + dy })
      } else if (d.type === 'node' && d.nodeId) {
        const nx = Math.round(d.originX + dx / zoom)
        const ny = Math.round(d.originY + dy / zoom)
        setNodes((prev) => prev.map((n) => (n.id === d.nodeId ? { ...n, x: nx, y: ny } : n)))
      }
    },
    [zoom]
  )

  const handleMouseUp = useCallback(async () => {
    const d = dragRef.current
    dragRef.current = null
    if (!d || d.type !== 'node' || !d.moved || !d.nodeId) return
    const cur = nodes.find((n) => n.id === d.nodeId)
    if (!cur) return
    await onMutateGraph(
      { updateNodes: [{ id: cur.id, x: cur.x, y: cur.y }] },
      graph?.revision,
      true
    )
  }, [graph?.revision, nodes, onMutateGraph])

  // Minimap bounds calculation
  const minimapData = useMemo(() => {
    let minX = 0
    let minY = 0
    let maxX = 1400
    let maxY = 900
    if (nodes.length > 0) {
      minX = Math.min(...nodes.map((n) => n.x)) - 40
      minY = Math.min(...nodes.map((n) => n.y)) - 40
      maxX = Math.max(...nodes.map((n) => n.x + (n.width || 240))) + 80
      maxY = Math.max(...nodes.map((n) => n.y + (n.height || 132))) + 80
    }
    const worldW = Math.max(800, maxX - minX)
    const worldH = Math.max(500, maxY - minY)
    const mapW = 168
    const mapH = 104
    const scale = Math.min(mapW / worldW, mapH / worldH)
    return { minX, minY, worldW, worldH, mapW, mapH, scale }
  }, [nodes])

  const relatedEdges = useMemo(() => {
    if (!selectedNode) return []
    return edges.filter((e) => e.fromNodeId === selectedNode.id || e.toNodeId === selectedNode.id)
  }, [edges, selectedNode])

  return (
    <div className="canvas-studio-shell" data-testid="view-canvas-studio">
      <div className="canvas-toolbar">
        <div className="canvas-toolbar-left">
          <span className="status-pill" data-testid="canvas-revision-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <StudioIcon name="graph" size={13} />
            {t('canvasBadgeStats', { rev: graph?.revision ?? 1, nodes: nodes.length, edges: edges.length })}
          </span>

          <div className="canvas-add-dropdown-wrap">
            <button
              className={`btn btn-xs ${addMenuOpen ? 'btn-accent' : ''}`}
              data-testid="btn-canvas-add-node"
              disabled={busy}
              onClick={() => setAddMenuOpen((v) => !v)}
            >
              + {t('canvasBtnAddNode')} ▾
            </button>
            {addMenuOpen && (
              <div className="canvas-add-menu" data-testid="canvas-add-node-menu">
                {QUICK_ADD_KINDS.map((k) => (
                  <button
                    key={k.kind}
                    className="canvas-add-menu-item"
                    data-testid={`btn-add-node-${k.kind}`}
                    onClick={() => void handleQuickAddNode(k)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <StudioIcon name={k.icon} size={13} />
                    <span>{t(k.labelKey)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            className="btn btn-xs"
            data-testid="btn-canvas-autolayout"
            disabled={busy}
            onClick={() => void onRefreshGraph(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <StudioIcon name="refresh" size={12} />
            {t('canvasBtnAutoLayout')}
          </button>
          <button
            className="btn btn-xs"
            data-testid="btn-canvas-fit"
            disabled={busy}
            onClick={handleFitView}
            title={t('canvasBtnFitTitle')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <StudioIcon name="fit" size={12} />
            {t('canvasBtnFit')}
          </button>
          <button
            className="btn btn-xs"
            disabled={busy}
            onClick={() => setZoom((z) => Math.max(0.45, Math.min(1.6, Number((z - 0.1).toFixed(2)))))}
          >
            -
          </button>
          <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{Math.round(zoom * 100)}%</span>
          <button
            className="btn btn-xs"
            disabled={busy}
            onClick={() => setZoom((z) => Math.max(0.45, Math.min(1.6, Number((z + 0.1).toFixed(2)))))}
          >
            +
          </button>
        </div>

        <div className="canvas-toolbar-right">
          {connectSourceId && (
            <span className="status-pill active-pill" data-testid="canvas-connect-banner" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <StudioIcon name="link" size={12} />
              {t('canvasConnectHint')} ·{' '}
              <select
                className="select"
                style={{ width: 'auto', padding: '1px 4px', fontSize: 10 }}
                value={connectPort}
                onChange={(e) => setConnectPort(e.target.value)}
              >
                <option value="auto">{t('canvasPortAuto')}</option>
                {EDGE_PORT_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>{t(p.labelKey)}</option>
                ))}
              </select>
              <button className="btn btn-xs" onClick={() => setConnectSourceId('')}>{t('canvasBtnCancel')}</button>
            </span>
          )}
          {selectedEdge && (
            <button
              className="btn btn-xs"
              style={{ borderColor: 'var(--red)', color: 'var(--red)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              data-testid="btn-canvas-delete-edge"
              disabled={busy}
              onClick={() => void handleDeleteSelectedEdge()}
            >
              <StudioIcon name="scissors" size={12} />
              {t('canvasBtnDeleteEdge', { port: selectedEdge.port })}
            </button>
          )}
          <button
            className="btn btn-xs"
            data-testid="btn-canvas-save-template"
            disabled={busy}
            onClick={() => void onSaveTemplate?.()}
            title={t('canvasBtnSaveTemplateTitle')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <StudioIcon name="save" size={12} />
            {t('canvasBtnSaveTemplate')}
          </button>
          <button
            className="btn btn-xs"
            data-testid="btn-canvas-auto-subtitles"
            disabled={busy}
            onClick={() => void onAutoSubtitles()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <StudioIcon name="message" size={12} />
            {t('canvasBtnAutoSubtitles', { count: subtitles.length })}
          </button>
          <button
            className="btn btn-xs btn-accent"
            data-testid="btn-canvas-export-subtitled"
            disabled={busy}
            onClick={() => void onExportSubtitledCut()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <StudioIcon name="clapper" size={12} />
            {t('canvasBtnExportSubtitled')}
          </button>
        </div>
      </div>

      <div className="canvas-body-split">
        <div
          ref={viewportRef}
          className="canvas-viewport"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvasBg === '1') {
              setSelectedEdgeId('')
              setAddMenuOpen(false)
              setQuickSpawn(null)
              dragRef.current = {
                type: 'pan',
                startClientX: e.clientX,
                startClientY: e.clientY,
                originX: pan.x,
                originY: pan.y,
                moved: false
              }
            }
          }}
          onDoubleClick={(e) => {
            if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvasBg === '1') {
              const rect = e.currentTarget.getBoundingClientRect()
              const sx = e.clientX - rect.left
              const sy = e.clientY - rect.top
              const worldX = Math.max(20, Math.round((sx - pan.x) / zoom - 115))
              const worldY = Math.max(20, Math.round((sy - pan.y) / zoom - 65))
              setQuickSpawn({
                screenX: Math.min(Math.max(16, sx), Math.max(240, rect.width - 260)),
                screenY: Math.min(Math.max(54, sy), Math.max(200, rect.height - 240)),
                worldX,
                worldY,
                query: ''
              })
            }
          }}
          onMouseMove={handleMouseMove}
          onMouseUp={() => void handleMouseUp()}
          onWheel={(e) => {
            const delta = e.deltaY > 0 ? -0.06 : 0.06
            setZoom((z) => Math.max(0.45, Math.min(1.6, Number((z + delta).toFixed(2)))))
          }}
        >
          <div
            className="canvas-stage-transform"
            data-canvas-bg="1"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0' }}
          >
            <svg className="canvas-svg-edges" width={2800} height={2400} data-canvas-bg="1">
              {edges.map((edge) => {
                const fromN = nodeMap.get(edge.fromNodeId)
                const toN = nodeMap.get(edge.toNodeId)
                if (!fromN || !toN) return null
                const x1 = fromN.x + (fromN.width || 240)
                const y1 = fromN.y + (fromN.height || 132) / 2
                const x2 = toN.x
                const y2 = toN.y + (toN.height || 132) / 2
                const cx = Math.max(48, Math.abs(x2 - x1) * 0.45)
                const pathD = `M ${x1} ${y1} C ${x1 + cx} ${y1}, ${x2 - cx} ${y2}, ${x2} ${y2}`
                const color = EDGE_COLORS[edge.port] || '#9ca3af'
                const isEdgeSel = selectedEdgeId === edge.id
                return (
                  <g
                    key={edge.id}
                    style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
                    onMouseDown={(ev) => {
                      ev.stopPropagation()
                      setSelectedEdgeId(edge.id)
                    }}
                  >
                    <path d={pathD} fill="none" stroke="transparent" strokeWidth={12} />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isEdgeSel ? 'var(--accent)' : color}
                      strokeWidth={isEdgeSel ? 3.2 : 2.2}
                      strokeOpacity={isEdgeSel ? 0.96 : 0.78}
                    />
                    <circle cx={x2} cy={y2} r={isEdgeSel ? 4.5 : 3.5} fill={isEdgeSel ? 'var(--accent)' : color} />
                  </g>
                )
              })}
            </svg>

            {nodes.map((node) => {
              const metaDef = NODE_COLORS[node.kind]
              const meta = metaDef
                ? { border: metaDef.border, badge: metaDef.badge, label: t(metaDef.labelKey) }
                : { border: '#6b7280', badge: 'rgba(107, 114, 128, 0.16)', label: node.kind }
              const isSelected = selectedNode?.id === node.id
              const isConnectSrc = connectSourceId === node.id
              const isShot = node.kind === 'shot'
              const hasTake = Boolean(node.data?.hasTake)
              const takePath = typeof node.data?.takePath === 'string' ? node.data.takePath : ''
              const dialogue = typeof node.data?.dialogue === 'string' ? node.data.dialogue : ''
              const thumb = resolveNodeThumbnail(node)

              return (
                <div
                  key={node.id}
                  data-testid={`canvas-node-${node.kind}`}
                  className={`canvas-node-card ${isSelected ? 'selected' : ''} ${isConnectSrc ? 'connect-source' : ''}`}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.width || 240,
                    minHeight: node.height || 132,
                    borderColor: isSelected ? 'var(--accent)' : meta.border
                  }}
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    if (connectSourceId && connectSourceId !== node.id) {
                      void handleCompleteConnection(node.id)
                      return
                    }
                    setSelectedNodeId(node.id)
                    setDockDismissed(false)
                    setSelectedEdgeId('')
                    dragRef.current = {
                      type: 'node',
                      nodeId: node.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      originX: node.x,
                      originY: node.y,
                      moved: false
                    }
                  }}
                  onDoubleClick={() => {
                    if (isShot && node.refId) onOpenShot(node.refId)
                  }}
                >
                  {/* Input Port */}
                  <button
                    type="button"
                    className="canvas-port canvas-port-in"
                    data-testid={`canvas-port-in-${node.id}`}
                    title={t('canvasPortInTitle')}
                    onMouseDown={(e) => {
                      e.stopPropagation()
                      if (connectSourceId && connectSourceId !== node.id) {
                        void handleCompleteConnection(node.id)
                      }
                    }}
                  />
                  {/* Output Port */}
                  <button
                    type="button"
                    className={`canvas-port canvas-port-out ${isConnectSrc ? 'active' : ''}`}
                    data-testid={`canvas-port-out-${node.id}`}
                    title={t('canvasPortOutTitle')}
                    onMouseDown={(e) => {
                      e.stopPropagation()
                      setConnectSourceId((prev) => (prev === node.id ? '' : node.id))
                    }}
                  />

                  <div className="canvas-node-head">
                    <span className="canvas-node-badge" style={{ background: meta.badge, color: meta.border }}>
                      {meta.label}
                    </span>
                    {isShot && (
                      <span style={{ fontSize: 10, color: hasTake ? 'var(--green)' : 'var(--text-faint)' }}>
                        {hasTake ? t('canvasStatusRendered') : t('canvasStatusPending')}
                      </span>
                    )}
                  </div>

                  {thumb.mediaPath && thumb.mediaType === 'image' && (
                    <div className="canvas-node-thumb-wrap">
                      <img
                        src={buildMediaUrl(thumb.mediaPath)}
                        alt={node.label}
                        loading="lazy"
                        className="canvas-node-thumb"
                      />
                    </div>
                  )}
                  {thumb.mediaPath && thumb.mediaType === 'video' && (
                    <div className="canvas-node-thumb-wrap">
                      <video
                        src={buildMediaUrl(thumb.mediaPath)}
                        muted
                        preload="none"
                        className="canvas-node-thumb"
                      />
                    </div>
                  )}
                  {thumb.mediaPath && thumb.mediaType === 'model3d' && (
                    <div className="canvas-node-thumb-wrap canvas-node-thumb-3d" data-testid="canvas-node-3d-badge">
                      <span className="canvas-node-3d-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <StudioIcon name="cube" size={12} />
                        {t('canvasBadge3dGlb')}
                      </span>
                      <span className="canvas-node-3d-name">{thumb.mediaPath.split(/[\\/]/).pop()}</span>
                    </div>
                  )}

                  {(() => {
                    const displayLabel =
                      node.id === 'node_export_master'
                        ? t('canvasExportMasterLabel')
                        : node.id === 'node_subtitle_track'
                          ? t('canvasSubtitleTrackLabel', { count: String(node.data?.cueCount ?? subtitles.length) })
                          : node.label
                    return <div className="canvas-node-title" title={displayLabel}>{displayLabel}</div>
                  })()}
                  {isShot && (
                    <div className="canvas-node-meta">
                      {String(node.data?.mode || '').toUpperCase()} · {String(node.data?.aspectRatio || '')} · {String(node.data?.frames || 56)}f
                    </div>
                  )}
                  {dialogue && (
                    <div className="canvas-node-dialogue" title={dialogue}>
                      {t('canvasDialogueQuote', { text: dialogue })}
                    </div>
                  )}
                  {!isShot && node.kind === 'voice' && (
                    <div className="canvas-node-meta">
                      {t('canvasVoiceDuration', { sec: Number(node.data?.duration || 0).toFixed(2) })}
                    </div>
                  )}
                  {takePath && (
                    <div className="canvas-node-meta" style={{ color: 'var(--green)' }}>
                      {takePath.split(/[\\/]/).pop()}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* TemplateQuickEdit Floating Pill Bar */}
          <div className="canvas-quick-edit-bar" data-testid="canvas-quick-edit">
            <span className="canvas-quick-edit-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <StudioIcon name="bolt" size={12} />
              {t('canvasQuickFocusLabel')}
            </span>
            <button type="button" className="btn btn-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => focusNodeGroup('script')}>
              <StudioIcon name="edit" size={12} />
              {t('canvasFocusScript')}
            </button>
            <button type="button" className="btn btn-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => focusNodeGroup('assets')}>
              <StudioIcon name="user" size={12} />
              {t('canvasFocusAssets')}
            </button>
            <button type="button" className="btn btn-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => focusNodeGroup('shot')}>
              <StudioIcon name="clapper" size={12} />
              {t('canvasFocusShot')}
            </button>
            <button type="button" className="btn btn-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => focusNodeGroup('audio')}>
              <StudioIcon name="mic" size={12} />
              {t('canvasFocusAudio')}
            </button>
          </div>

          {/* NodeParamDock (Reuses ShotInspectorHeader + ShotRenderFooter for shot nodes) */}
          {selectedNode && !dockDismissed && (() => {
            const vpH = viewportRef.current?.clientHeight || 560
            const vpW = viewportRef.current?.clientWidth || 820
            const linkedShot = selectedNode.refId ? shotMap.get(selectedNode.refId) : undefined
            const dockW = linkedShot ? 344 : 292
            const dockEstH = linkedShot ? 204 : 118
            const nodeLeft = pan.x + selectedNode.x * zoom
            const nodeTop = pan.y + selectedNode.y * zoom
            const nodeBottom = nodeTop + (selectedNode.height || 132) * zoom
            const flipAbove = nodeBottom + dockEstH + 12 > vpH && nodeTop > dockEstH + 16
            const dockLeft = Math.max(14, Math.min(vpW - dockW - 14, nodeLeft))
            const dockTop = flipAbove
              ? Math.max(46, nodeTop - dockEstH - 8)
              : Math.min(vpH - dockEstH - 12, nodeBottom + 8)

            return (
              <div
                className={`canvas-node-param-dock ${linkedShot ? 'is-shot-dock' : ''}`}
                data-testid="canvas-node-param-dock"
                style={{ left: dockLeft, top: dockTop, width: dockW }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {linkedShot ? (
                  <>
                    <ShotInspectorHeader
                      compact
                      shot={linkedShot}
                      hwStatus={hwStatus}
                      busy={busy}
                      lang={activeLang}
                      onPatchShot={async (shotId, patch) => {
                        await onPatchShot?.(shotId, patch)
                      }}
                      onOpenShot={onOpenShot}
                      onCloseDock={() => setDockDismissed(true)}
                    />
                    <ShotRenderFooter
                      compact
                      shot={linkedShot}
                      busy={busy}
                      lang={activeLang}
                      onRenderDraft={(shotId) => onRenderShotDraft?.(shotId)}
                      onRefineShot={onRefineShot}
                      onPatchShot={onPatchShot}
                    />
                  </>
                ) : (
                  <>
                    <div className="canvas-dock-head">
                      <b>{selectedNode.label}</b>
                      <button type="button" className="btn btn-xs" onClick={() => setDockDismissed(true)}>×</button>
                    </div>
                    <div className="canvas-dock-body">
                      <input
                        className="input"
                        value={editLabel}
                        placeholder={t('canvasNodeLabelPlaceholder')}
                        onChange={(e) => setEditLabel(e.target.value)}
                      />
                      <div className="canvas-dock-row">
                        <button
                          type="button"
                          className="btn btn-xs btn-accent"
                          disabled={busy}
                          onClick={() => void handleSaveNodeInspect()}
                        >
                          {t('canvasBtnSaveChanges')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          onClick={() => setConnectSourceId(selectedNode.id)}
                        >
                          <StudioIcon name="link" size={12} />
                          {t('canvasBtnConnect')}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )
          })()}

          {nodes.length === 0 && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 24,
                pointerEvents: 'none',
                zIndex: 12
              }}
            >
              <div
                className="dc-empty-state-card"
                data-testid="compose-canvas-empty-card"
                style={{ pointerEvents: 'auto' }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div className="dc-empty-state-icon" aria-hidden="true">
                  <StudioIcon name="graph" size={20} />
                </div>
                <div className="dc-empty-state-title">{t('canvasBtnAddNode')}</div>
                <div className="dc-empty-state-desc">{t('canvasEmptySelection')}</div>
                <div className="dc-empty-state-actions">
                  <button
                    type="button"
                    className="btn btn-xs btn-accent"
                    disabled={busy}
                    onClick={() => {
                      const shotSpec = QUICK_ADD_KINDS.find((k) => k.kind === 'shot') || QUICK_ADD_KINDS[0]
                      if (shotSpec) void handleQuickAddNode(shotSpec)
                    }}
                  >
                    <StudioIcon name="plus" size={12} />
                    <span>{t('canvasQuickAddShot')}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs"
                    disabled={busy}
                    onClick={() => void onRefreshGraph(true)}
                  >
                    <StudioIcon name="fit" size={12} />
                    <span>{t('canvasBtnAutoLayout')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* QuickSpawnPicker Floating Search Modal (Double-click Empty Area) */}
          {quickSpawn && (
            <div
              className="canvas-quick-spawn"
              data-testid="canvas-quick-spawn"
              style={{ left: quickSpawn.screenX, top: quickSpawn.screenY }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <input
                autoFocus
                className="input"
                data-testid="canvas-quick-spawn-search"
                value={quickSpawn.query}
                placeholder={t('canvasQuickSpawnPlaceholder')}
                onChange={(e) => setQuickSpawn((prev) => (prev ? { ...prev, query: e.target.value } : null))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && quickSpawnCandidates[0]) {
                    const top = quickSpawnCandidates[0]
                    void handleQuickAddNode(
                      top.kindSpec,
                      { worldX: quickSpawn.worldX, worldY: quickSpawn.worldY },
                      top.refId ? { refId: top.refId, label: top.customLabel, data: top.data } : undefined
                    )
                  } else if (e.key === 'Escape') {
                    setQuickSpawn(null)
                  }
                }}
              />
              <div className="canvas-quick-spawn-list">
                {quickSpawnCandidates.length === 0 ? (
                  <div style={{ padding: 8, fontSize: 11, color: 'var(--text-faint)' }}>{t('canvasQuickSpawnEmpty')}</div>
                ) : (
                  quickSpawnCandidates.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="canvas-quick-spawn-item"
                      onClick={() =>
                        void handleQuickAddNode(
                          item.kindSpec,
                          { worldX: quickSpawn.worldX, worldY: quickSpawn.worldY },
                          item.refId ? { refId: item.refId, label: item.customLabel, data: item.data } : undefined
                        )
                      }
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <StudioIcon name={item.icon} size={12} />
                        {item.title}
                      </span>
                      <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{item.subtitle}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Minimap */}
          <div
            className="canvas-minimap"
            data-testid="canvas-minimap"
            title={t('canvasMinimapTitle')}
            onMouseDown={(e) => {
              e.stopPropagation()
              const rect = e.currentTarget.getBoundingClientRect()
              const lx = e.clientX - rect.left
              const ly = e.clientY - rect.top
              const worldX = minimapData.minX + lx / minimapData.scale
              const worldY = minimapData.minY + ly / minimapData.scale
              const vw = viewportRef.current?.clientWidth || 800
              const vh = viewportRef.current?.clientHeight || 560
              setPan({
                x: Math.round(vw * 0.5 - worldX * zoom),
                y: Math.round(vh * 0.5 - worldY * zoom)
              })
            }}
          >
            <svg width={minimapData.mapW} height={minimapData.mapH}>
              {edges.map((ed) => {
                const fn = nodeMap.get(ed.fromNodeId)
                const tn = nodeMap.get(ed.toNodeId)
                if (!fn || !tn) return null
                const x1 = (fn.x + (fn.width || 240) * 0.5 - minimapData.minX) * minimapData.scale
                const y1 = (fn.y + (fn.height || 132) * 0.5 - minimapData.minY) * minimapData.scale
                const x2 = (tn.x + (tn.width || 240) * 0.5 - minimapData.minX) * minimapData.scale
                const y2 = (tn.y + (tn.height || 132) * 0.5 - minimapData.minY) * minimapData.scale
                return <line key={ed.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={EDGE_COLORS[ed.port] || '#64748b'} strokeOpacity={0.6} strokeWidth={1} />
              })}
              {nodes.map((n) => {
                const meta = NODE_COLORS[n.kind] || { border: '#94a3b8' }
                const nx = (n.x - minimapData.minX) * minimapData.scale
                const ny = (n.y - minimapData.minY) * minimapData.scale
                const nw = Math.max(6, (n.width || 240) * minimapData.scale)
                const nh = Math.max(4, (n.height || 132) * minimapData.scale)
                return (
                  <rect
                    key={n.id}
                    x={nx}
                    y={ny}
                    width={nw}
                    height={nh}
                    rx={1.5}
                    fill={selectedNode?.id === n.id ? '#ffffff' : meta.border}
                    fillOpacity={selectedNode?.id === n.id ? 0.95 : 0.72}
                  />
                )
              })}
              {(() => {
                const vw = viewportRef.current?.clientWidth || 800
                const vh = viewportRef.current?.clientHeight || 560
                const vx = (-pan.x / zoom - minimapData.minX) * minimapData.scale
                const vy = (-pan.y / zoom - minimapData.minY) * minimapData.scale
                const vWidth = (vw / zoom) * minimapData.scale
                const vHeight = (vh / zoom) * minimapData.scale
                return (
                  <rect
                    x={vx}
                    y={vy}
                    width={vWidth}
                    height={vHeight}
                    fill="rgba(255, 255, 255, 0.06)"
                    stroke="rgba(255, 255, 255, 0.55)"
                    strokeWidth={1}
                  />
                )
              })()}
            </svg>
          </div>
        </div>

        <aside className="canvas-side-panel">
          <div className="panel-header">
            <span className="panel-title">{t('canvasSidePanelTitle')}</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {selectedNode ? (
              <>
                <div style={{ padding: 8, borderRadius: 7, border: '1px solid var(--stroke)', background: 'var(--sheet)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>{selectedNode.label}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-faint)', marginBottom: 8 }}>
                    ID: <code>{selectedNode.id}</code> · {t('canvasMetaType')}: {selectedNode.kind} · ({Math.round(selectedNode.x)}, {Math.round(selectedNode.y)})
                  </div>
                  <div className="field">
                    <label className="field-label">{t('canvasFieldNodeLabel')}</label>
                    <input
                      className="input"
                      data-testid="canvas-inspector-label"
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">{t('canvasFieldPrompt')}</label>
                    <textarea
                      className="textarea"
                      data-testid="canvas-inspector-prompt"
                      style={{ minHeight: 56 }}
                      value={editPrompt}
                      placeholder={t('canvasFieldPromptPlaceholder')}
                      onChange={(e) => setEditPrompt(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="btn btn-xs btn-accent"
                      data-testid="btn-canvas-save-node"
                      disabled={busy}
                      onClick={() => void handleSaveNodeInspect()}
                    >
                      {t('canvasBtnSaveNode')}
                    </button>
                    <button
                      className="btn btn-xs"
                      disabled={busy}
                      onClick={() => setConnectSourceId(selectedNode.id)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <StudioIcon name="link" size={12} />
                      {t('canvasBtnConnectFrom')}
                    </button>
                    <button
                      className="btn btn-xs"
                      style={{ marginLeft: 'auto', color: 'var(--red)' }}
                      disabled={busy}
                      onClick={() => void onMutateGraph({ removeNodeIds: [selectedNode.id] }, graph?.revision)}
                    >
                      {t('canvasBtnDelete')}
                    </button>
                  </div>
                </div>

                {relatedEdges.length > 0 && (
                  <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <StudioIcon name="plug" size={12} />
                      {t('canvasRelatedEdgesTitle', { count: relatedEdges.length })}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {relatedEdges.map((ed) => {
                        const fn = nodeMap.get(ed.fromNodeId)
                        const tn = nodeMap.get(ed.toNodeId)
                        return (
                          <div key={ed.id} className="canvas-edge-row">
                            <span style={{ fontSize: 10.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              <b style={{ color: EDGE_COLORS[ed.port] || '#9ca3af' }}>{ed.port}</b> · {fn?.label || ed.fromNodeId} → {tn?.label || ed.toNodeId}
                            </span>
                            <button
                              className="btn btn-xs"
                              style={{ color: 'var(--red)' }}
                              disabled={busy}
                              onClick={() => void onMutateGraph({ removeEdgeIds: [ed.id] }, graph?.revision)}
                            >
                              ×
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {selectedNode.kind === 'shot' && selectedNode.refId && (
                  <>
                    <button
                      className="btn btn-xs"
                      onClick={() => onOpenShot(selectedNode.refId)}
                      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                    >
                      <StudioIcon name="clapper" size={12} />
                      {t('canvasBtnOpenShotInspector')}
                    </button>

                    <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <StudioIcon name="mic" size={12} />
                        {t('canvasVoSectionTitle')}
                      </div>
                      <div className="field">
                        <label className="field-label">{t('canvasVoSpeakerLabel')}</label>
                        <input
                          className="input"
                          value={voSpeaker}
                          placeholder={t('canvasVoSpeakerPlaceholder')}
                          onChange={(e) => setVoSpeaker(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">{t('canvasVoDialogueLabel')}</label>
                        <textarea
                          className="textarea"
                          style={{ minHeight: 58 }}
                          value={voText}
                          placeholder={t('canvasVoDialoguePlaceholder')}
                          onChange={(e) => setVoText(e.target.value)}
                        />
                      </div>
                      <button
                        className="btn btn-accent"
                        style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                        disabled={busy || !voText.trim()}
                        onClick={() => void onSynthesizeAndLipSync(selectedNode.refId, voText, voSpeaker)}
                      >
                        <StudioIcon name="mic" size={12} />
                        {t('canvasVoSynthesizeBtn')}
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('canvasEmptySelection')}</div>
            )}

            <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <StudioIcon name="message" size={12} />
                {t('canvasSubtitlesTitle', { count: subtitles.length })}
              </div>
              {subtitles.length === 0 ? (
                <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('canvasSubtitlesEmpty')}</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 220, overflowY: 'auto' }}>
                  {subtitles.map((c, idx) => (
                    <div key={c.id || idx} style={{ padding: '5px 7px', borderRadius: 6, border: '1px solid var(--stroke)', fontSize: 11 }}>
                      <div style={{ color: 'var(--text-faint)', fontSize: 10 }}>
                        #{idx + 1} · {c.startSec.toFixed(2)}s → {c.endSec.toFixed(2)}s {c.speaker ? `· ${c.speaker}` : ''}
                      </div>
                      <div>{c.text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
