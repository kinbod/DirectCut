// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  isVideoPath,
  type QualityTier,
  type RenderJob,
  type StudioAsset,
  type StudioCanvasEdge,
  type StudioCanvasGraph,
  type StudioCanvasNode,
  type StudioShot,
  type StudioSubtitleCue,
  type TelaHardwareStatus
} from '../studioTypes'
import { ASSET_DRAG_MIME } from '../dragConstants'
import { useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import { StudioIcon, type StudioIconName } from '../../components/Icons'
import { ShotInspectorHeader } from './inspector/ShotInspectorHeader'
import { ShotRenderFooter } from './inspector/ShotRenderFooter'
import { StageToolbar } from '../../shell/StageToolbar'
import {
  analyzeCanvasBranches,
  canCanvasNodesConnect,
  collectUpstreamMentions,
  computeDropGridPositions,
  computeQuickSpawnWorldPos,
  evaluateCanvasRunPlan,
  getQuickSpawnCatalog,
  inferBestPort,
  NODE_KIND_COLORS,
  PORT_SEMANTIC_COLORS,
  resolveMediaCardLayout,
  type CanvasAlignMode,
  type CanvasInputMode,
  type CanvasRunReviewRow,
  type CanvasRunScope,
  type CanvasToolMode,
  type QuickSpawnItem
} from './canvas/canvasPortsAndLayout'
import { SemanticEdgesLayer, type DraftConnectionState } from './canvas/SemanticEdgesLayer'
import { CanvasRichNodeCard, type CanvasTimelineSummary } from './canvas/CanvasRichNodeCard'
import { QuickConnectMenu } from './canvas/QuickConnectMenu'
import {
  CanvasBottomBar,
  CanvasContextMenu,
  CanvasMediaLightbox,
  CanvasPagesBar,
  MultiSelectBar,
  type CanvasContextMenuItem,
  type CanvasPageTab
} from './canvas/CanvasFloatingBars'
import { NodeParamDock } from './canvas/NodeParamDock'
import { CanvasRunReviewModal, type CanvasRunReviewConfirmPayload } from './canvas/CanvasRunReviewModal'
import '../styles/studio-workbenches-b.css'

interface CanvasStudioViewProps {
  graph: StudioCanvasGraph | null
  subtitles: StudioSubtitleCue[]
  assets?: StudioAsset[]
  shots?: StudioShot[]
  jobs?: RenderJob[]
  hwStatus?: TelaHardwareStatus | null
  busy: boolean
  onRefreshGraph: (autoLayout?: boolean) => Promise<StudioCanvasGraph | null | void>
  onMutateGraph: (ops: Record<string, unknown>, expectedRevision?: number, quiet?: boolean) => Promise<boolean>
  onOpenShot: (shotId: string) => void
  onOpenMusicStudio?: () => void
  onSynthesizeAndLipSync: (shotId: string, text: string, speaker: string) => Promise<void>
  onAutoSubtitles: () => Promise<void>
  onExportSubtitledCut: () => Promise<void>
  onSaveTemplate?: () => Promise<void>
  onSyncShotPrompt?: (shotId: string, prompt: string, title?: string) => Promise<void>
  onPatchShot?: (shotId: string, patch: Record<string, unknown>) => Promise<void>
  onRenderShotDraft?: (shotId: string) => void
  onRefineShot?: (shotId: string, tier: QualityTier) => void
  onPushToTimeline?: (mode: 'all' | 'replace_outdated', shotIds?: string[]) => Promise<void>
  onFanoutStage3d?: () => Promise<void>
  onBranchAb?: (nodeIds: string[]) => Promise<void>
  onDuplicateNodes?: (nodeIds: string[]) => Promise<void>
  onAlignNodes?: (nodeIds: string[], mode: CanvasAlignMode) => Promise<void>
  onRunShotsBatch?: (shotIds: string[]) => Promise<void>
  onImportDroppedFile?: (filePath: string, kindHint?: string) => Promise<string | null>
  onSwitchActiveTake?: (shotId: string, takeId: string) => Promise<void>
  onExtractFrameToNextShot?: (
    node: StudioCanvasNode,
    dataUrl: string,
    timeSec: number,
    videoPath: string
  ) => Promise<void>
  topBanner?: React.ReactNode
  lang?: UILanguage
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
  { kind: 'script', icon: 'edit', labelKey: 'canvasQuickAddScript', defaultTitleKey: 'canvasDefaultTitleScript', width: 296, height: 188 },
  { kind: 'character', icon: 'user', labelKey: 'canvasQuickAddCharacter', defaultTitleKey: 'canvasDefaultTitleCharacter', width: 252, height: 260 },
  { kind: 'scene', icon: 'landscape', labelKey: 'canvasQuickAddScene', defaultTitleKey: 'canvasDefaultTitleScene', width: 328, height: 224 },
  { kind: 'shot', icon: 'clapper', labelKey: 'canvasQuickAddShot', defaultTitleKey: 'canvasDefaultTitleShot', width: 328, height: 224 },
  { kind: 'voice', icon: 'mic', labelKey: 'canvasQuickAddVoice', defaultTitleKey: 'canvasDefaultTitleVoice', width: 264, height: 148 },
  { kind: 'subtitle', icon: 'message', labelKey: 'canvasQuickAddSubtitle', defaultTitleKey: 'canvasDefaultTitleSubtitle', width: 264, height: 148 },
  { kind: 'export', icon: 'rocket', labelKey: 'canvasQuickAddExport', defaultTitleKey: 'canvasDefaultTitleExport', width: 296, height: 188 }
]

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|bmp|avif|gif)$/i
const MODEL_3D_EXT_RE = /\.(glb|gltf)$/i
const AUDIO_EXT_RE = /\.(wav|mp3|flac|m4a|ogg|aac)$/i

function classifyMediaPath(filePath?: string): 'image' | 'video' | 'model3d' | 'other' {
  if (!filePath) return 'other'
  const clean = filePath.split('?')[0].split('#')[0]
  if (isVideoPath(clean)) return 'video'
  if (MODEL_3D_EXT_RE.test(clean)) return 'model3d'
  if (IMAGE_EXT_RE.test(clean)) return 'image'
  return 'other'
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}

export const CanvasStudioView: React.FC<CanvasStudioViewProps> = ({
  graph,
  subtitles,
  assets = [],
  shots = [],
  jobs = [],
  hwStatus,
  busy,
  onRefreshGraph,
  onMutateGraph,
  onOpenShot,
  onOpenMusicStudio,
  onSynthesizeAndLipSync,
  onAutoSubtitles,
  onExportSubtitledCut,
  onSaveTemplate,
  onSyncShotPrompt,
  onPatchShot,
  onRenderShotDraft,
  onRefineShot,
  onPushToTimeline,
  onFanoutStage3d,
  onBranchAb,
  onDuplicateNodes,
  onAlignNodes,
  onRunShotsBatch,
  onImportDroppedFile,
  onSwitchActiveTake,
  onExtractFrameToNextShot,
  topBanner,
  lang
}) => {
  const { lang: activeLang, isZh, t } = useStudioI18n(lang)
  const [nodes, setNodes] = useState<StudioCanvasNode[]>([])
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [selectedEdgeId, setSelectedEdgeId] = useState('')
  const [pan, setPan] = useState({ x: 24, y: 24 })
  const [zoom, setZoom] = useState(0.92)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const [inputMode, setInputMode] = useState<CanvasInputMode>(() => {
    try {
      const saved = window.localStorage.getItem('directcut.canvas.inputMode')
      if (saved === 'mouse' || saved === 'trackpad' || saved === 'auto') return saved
    } catch {
      // ignore storage errors
    }
    return 'auto'
  })
  const [activePageId, setActivePageId] = useState<string>('all')
  const [localPages, setLocalPages] = useState<CanvasPageTab[]>([])
  const [runReviewRows, setRunReviewRows] = useState<CanvasRunReviewRow[] | null>(null)
  const [spacePanning, setSpacePanning] = useState(false)
  const [isPanningDrag, setIsPanningDrag] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [minimapVisible, setMinimapVisible] = useState(true)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [isDragFileOver, setIsDragFileOver] = useState(false)
  const [dropTargetNodeId, setDropTargetNodeId] = useState('')
  const [voText, setVoText] = useState('')
  const [voSpeaker, setVoSpeaker] = useState('')
  const [editLabel, setEditLabel] = useState('')
  const [editPrompt, setEditPrompt] = useState('')
  const [viewportSize, setViewportSize] = useState({ w: 960, h: 640 })

  const [draftConnection, setDraftConnection] = useState<DraftConnectionState | null>(null)
  const [quickConnect, setQuickConnect] = useState<{
    screenX: number
    screenY: number
    anchorNodeId: string
    direction: 'downstream' | 'upstream'
  } | null>(null)
  const [marqueeBox, setMarqueeBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    screenX: number
    screenY: number
    worldX: number
    worldY: number
    nodeId?: string
  } | null>(null)
  const [lightbox, setLightbox] = useState<{
    title: string
    mediaPath: string
    mediaType: 'image' | 'video'
  } | null>(null)
  const [quickSpawn, setQuickSpawn] = useState<{
    screenX: number
    screenY: number
    worldX: number
    worldY: number
    query: string
  } | null>(null)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const stageTransformRef = useRef<HTMLDivElement | null>(null)
  const panLiveRef = useRef({ x: 24, y: 24 })
  const zoomLiveRef = useRef(0.92)
  const nodeDragRafRef = useRef<number | null>(null)
  const pendingNodePositionsRef = useRef<Map<string, { x: number; y: number }> | null>(null)
  const labelInputRef = useRef<HTMLInputElement | null>(null)
  const autoFitKeyRef = useRef('')
  const wireDragRef = useRef<{
    anchorNodeId: string
    direction: 'downstream' | 'upstream'
    startX: number
    startY: number
    startClientX: number
    startClientY: number
    moved: boolean
    hoverNodeId?: string
  } | null>(null)
  const dragRef = useRef<{
    type: 'node' | 'pan' | 'marquee'
    startClientX: number
    startClientY: number
    startLocalX?: number
    startLocalY?: number
    originX: number
    originY: number
    nodeOrigins?: Array<{ id: string; x: number; y: number }>
    moved: boolean
  } | null>(null)

  useEffect(() => {
    panLiveRef.current = pan
  }, [pan])

  useEffect(() => {
    zoomLiveRef.current = zoom
  }, [zoom])

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const update = () => {
      setViewportSize({ w: el.clientWidth || 960, h: el.clientHeight || 640 })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    return () => {
      if (nodeDragRafRef.current !== null) window.cancelAnimationFrame(nodeDragRafRef.current)
    }
  }, [])

  useEffect(() => {
    setNodes(graph?.nodes || [])
  }, [graph])

  useEffect(() => {
    void onRefreshGraph(false)
  }, [onRefreshGraph])

  const edges: StudioCanvasEdge[] = useMemo(() => graph?.edges || [], [graph])
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])
  const shotMap = useMemo(() => new Map(shots.map((s) => [s.id, s])), [shots])
  const selectedIdSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds])

  const canvasPages = useMemo<CanvasPageTab[]>(() => {
    const byId = new Map<string, CanvasPageTab>()
    for (const lp of localPages) byId.set(lp.id, { ...lp, count: 0 })
    for (const n of nodes) {
      const pid = typeof n.data?.canvasPageId === 'string' ? n.data.canvasPageId.trim() : ''
      if (!pid || pid === 'all') continue
      const ptitle = typeof n.data?.canvasPageTitle === 'string' && n.data.canvasPageTitle.trim()
        ? n.data.canvasPageTitle.trim()
        : pid
      const cur = byId.get(pid)
      if (cur) cur.count = (cur.count || 0) + 1
      else byId.set(pid, { id: pid, title: ptitle, count: 1 })
    }
    return Array.from(byId.values())
  }, [localPages, nodes])

  const visibleNodes = useMemo(() => {
    if (activePageId === 'all') return nodes
    return nodes.filter((n) => n.data?.canvasPageId === activePageId)
  }, [activePageId, nodes])

  const visibleNodeIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes])

  const visibleEdges = useMemo(() => {
    if (activePageId === 'all') return edges
    return edges.filter((e) => visibleNodeIdSet.has(e.fromNodeId) && visibleNodeIdSet.has(e.toNodeId))
  }, [activePageId, edges, visibleNodeIdSet])

  const handleCycleInputMode = useCallback(() => {
    setInputMode((prev) => {
      const next: CanvasInputMode = prev === 'auto' ? 'mouse' : prev === 'mouse' ? 'trackpad' : 'auto'
      try {
        window.localStorage.setItem('directcut.canvas.inputMode', next)
      } catch {
        // ignore storage errors
      }
      return next
    })
  }, [])

  const handleUndo = useCallback(async () => {
    await onMutateGraph({ historyAction: 'undo' }, undefined, true)
  }, [onMutateGraph])

  const handleRedo = useCallback(async () => {
    await onMutateGraph({ historyAction: 'redo' }, undefined, true)
  }, [onMutateGraph])

  const handleAddCanvasPage = useCallback(() => {
    const nextIdx = canvasPages.length + 1
    const pageId = `page_${Date.now().toString(36)}`
    const title = t('canvasPagesDefaultName', { n: nextIdx })
    setLocalPages((prev) => [...prev, { id: pageId, title, count: 0 }])
    setActivePageId(pageId)
    if (selectedNodeIds.length > 0) {
      void onMutateGraph(
        { assignCanvasPage: { nodeIds: selectedNodeIds, pageId, pageTitle: title } },
        graph?.revision,
        true
      )
    }
  }, [canvasPages.length, graph?.revision, onMutateGraph, selectedNodeIds, t])

  const handleAssignNodesToPage = useCallback(
    async (nodeIds: string[], pageId: string, pageTitle?: string) => {
      if (nodeIds.length === 0) return
      await onMutateGraph(
        { assignCanvasPage: { nodeIds, pageId, ...(pageTitle ? { pageTitle } : {}) } },
        graph?.revision,
        true
      )
    },
    [graph?.revision, onMutateGraph]
  )

  const primarySelectedNode = useMemo(() => {
    if (selectedNodeIds.length === 1) return nodeMap.get(selectedNodeIds[0]) || null
    if (selectedNodeIds.length > 1) return nodeMap.get(selectedNodeIds[0]) || null
    return null
  }, [nodeMap, selectedNodeIds])

  const drawerNode = useMemo(
    () => primarySelectedNode || nodes.find((n) => n.kind === 'shot') || nodes[0] || null,
    [nodes, primarySelectedNode]
  )

  const runningShotIds = useMemo(() => {
    const s = new Set<string>()
    for (const j of jobs) {
      if (j.status === 'running' && j.shotId) s.add(j.shotId)
    }
    return s
  }, [jobs])

  const queuedShotIds = useMemo(() => {
    const s = new Set<string>()
    for (const j of jobs) {
      if (j.status === 'queued' && j.shotId) s.add(j.shotId)
    }
    return s
  }, [jobs])

  const timelineSummary = useMemo<CanvasTimelineSummary>(() => {
    let readyShots = 0
    let outdatedShots = 0
    let totalDurationSec = 0
    const staleShotIds = new Set<string>()
    for (const n of nodes) {
      if (n.kind === 'shot' && n.refId && Boolean(n.data?.stale)) staleShotIds.add(n.refId)
    }
    for (const sh of shots) {
      const hasTake = sh.takes && sh.takes.length > 0
      if (hasTake) {
        readyShots += 1
        const active = sh.takes.find((tk) => tk.id === sh.activeTakeId) || sh.takes[sh.takes.length - 1]
        totalDurationSec += active?.durationSec || sh.durationSec || (sh.frames || 56) / (sh.fps || 24)
        if (staleShotIds.has(sh.id)) outdatedShots += 1
      }
    }
    return { readyShots, outdatedShots, totalDurationSec }
  }, [nodes, shots])

  useEffect(() => {
    if (!drawerNode) return
    const isDefaultExportLabel =
      drawerNode.id === 'node_export_master' &&
      (!drawerNode.label || /ffmpeg|DirectCut\s*\.room/i.test(drawerNode.label))
    setEditLabel(isDefaultExportLabel ? t('uxcpCanvasExportMasterLabel') : drawerNode.label || '')
    const linked = drawerNode.refId ? shotMap.get(drawerNode.refId) : undefined
    const p =
      linked?.prompt ||
      (typeof drawerNode.data?.prompt === 'string' ? drawerNode.data.prompt : '') ||
      (typeof drawerNode.data?.text === 'string' ? drawerNode.data.text : '') ||
      (typeof drawerNode.data?.notes === 'string' ? drawerNode.data.notes : '')
    setEditPrompt(p)
    if (drawerNode.kind === 'shot') {
      setVoText(typeof drawerNode.data?.dialogue === 'string' ? drawerNode.data.dialogue : linked?.dialogue || '')
      setVoSpeaker(typeof drawerNode.data?.speaker === 'string' ? drawerNode.data.speaker : linked?.speaker || '')
    }
  }, [drawerNode, shotMap, t])

  const resolveNodeThumbnail = useCallback(
    (node: StudioCanvasNode): { mediaPath: string; mediaType: 'image' | 'video' | 'model3d' | 'other' } => {
      if (node.refId) {
        const asset = assetMap.get(node.refId)
        if (asset?.filePath) {
          return { mediaPath: asset.filePath, mediaType: classifyMediaPath(asset.filePath) }
        }
        const shot = shotMap.get(node.refId)
        if (shot) {
          const activeTake = shot.takes.find((tk) => tk.id === shot.activeTakeId) || shot.takes[shot.takes.length - 1]
          if (activeTake?.outputPath) {
            return { mediaPath: activeTake.outputPath, mediaType: classifyMediaPath(activeTake.outputPath) }
          }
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
        }
      }
      const dataPath =
        (typeof node.data?.takePath === 'string' && node.data.takePath) ||
        (typeof node.data?.filePath === 'string' && node.data.filePath) ||
        (typeof node.data?.imagePath === 'string' && node.data.imagePath) ||
        ''
      return { mediaPath: dataPath, mediaType: classifyMediaPath(dataPath) }
    },
    [assetMap, shotMap]
  )

  const handleFitView = useCallback(
    (maxZoom = 1.2, targetNodes?: StudioCanvasNode[]) => {
      const vp = viewportRef.current
      const fittingNodes = targetNodes || nodes
      if (!vp || fittingNodes.length === 0) {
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
      const renderedNodes = Array.from(vp.querySelectorAll<HTMLElement>('.canvas-node-card[data-node-id]'))
      const renderedSizes = new Map(
        renderedNodes.map((el) => [el.dataset.nodeId || '', { width: el.offsetWidth, height: el.offsetHeight }])
      )
      if (targetNodes) {
        // A layout response already contains the final coordinates. Combine those
        // with the last rendered card sizes instead of waiting for stale local state.
        for (const n of targetNodes) {
          const rendered = renderedSizes.get(n.id)
          const width = rendered?.width || n.width || 280
          const height = rendered?.height || n.height || 180
          minX = Math.min(minX, n.x)
          minY = Math.min(minY, n.y)
          maxX = Math.max(maxX, n.x + width)
          maxY = Math.max(maxY, n.y + height)
        }
      } else if (renderedNodes.length > 0) {
        // Fit what the user can actually see on this canvas page. Rich media cards
        // can be taller than their graph metadata, so use their rendered geometry.
        for (const el of renderedNodes) {
          minX = Math.min(minX, el.offsetLeft)
          minY = Math.min(minY, el.offsetTop)
          maxX = Math.max(maxX, el.offsetLeft + el.offsetWidth)
          maxY = Math.max(maxY, el.offsetTop + el.offsetHeight)
        }
      } else {
        for (const n of fittingNodes) {
          const width = n.width || 280
          const height = n.height || 180
          minX = Math.min(minX, n.x)
          minY = Math.min(minY, n.y)
          maxX = Math.max(maxX, n.x + width)
          maxY = Math.max(maxY, n.y + height)
        }
      }
      const bw = Math.max(240, maxX - minX)
      const bh = Math.max(180, maxY - minY)
      const pad = 56
      const nextZoom = Math.max(0.32, Math.min(maxZoom, Math.min((vw - pad * 2) / bw, (vh - pad * 2) / bh)))
      const cx = (minX + maxX) * 0.5
      const cy = (minY + maxY) * 0.5
      setZoom(Number(nextZoom.toFixed(2)))
      setPan({
        x: Math.round(vw * 0.5 - cx * nextZoom),
        y: Math.round(vh * 0.46 - cy * nextZoom)
      })
    },
    [nodes]
  )

  const handleAutoLayout = useCallback(async () => {
    const refreshed = await onRefreshGraph(true)
    if (!refreshed) return
    const nextNodes = refreshed.nodes || []
    setNodes(nextNodes)
    handleFitView(1.2, nextNodes)
  }, [handleFitView, onRefreshGraph])

  useEffect(() => {
    if (nodes.length === 0) {
      autoFitKeyRef.current = ''
      return
    }
    const ids = nodes.map((n) => n.id)
    const prevIds = autoFitKeyRef.current ? autoFitKeyRef.current.split('|') : []
    const overlap = prevIds.some((id) => ids.includes(id))
    autoFitKeyRef.current = ids.join('|')
    if (overlap) return
    const raf = window.requestAnimationFrame(() => handleFitView(0.95))
    return () => window.cancelAnimationFrame(raf)
  }, [nodes, handleFitView])

  const locateNode = useCallback(
    (nodeId: string) => {
      const target = nodeMap.get(nodeId)
      if (!target) return
      setSelectedNodeIds([target.id])
      setSelectedEdgeId('')
      const vw = viewportRef.current?.clientWidth || 800
      const vh = viewportRef.current?.clientHeight || 560
      const nextZoom = Math.max(0.75, Math.min(1.05, zoom))
      const cx = target.x + (target.width || 280) * 0.5
      const cy = target.y + (target.height || 180) * 0.5
      setZoom(nextZoom)
      setPan({
        x: Math.round(vw * 0.5 - cx * nextZoom),
        y: Math.round(vh * 0.45 - cy * nextZoom)
      })
    },
    [nodeMap, zoom]
  )

  const handleZoomAt = useCallback((nextZoomRaw: number, anchorClientX?: number, anchorClientY?: number) => {
    const vp = viewportRef.current
    const curZoom = zoomLiveRef.current
    const nextZoom = Math.max(0.25, Math.min(2.2, Number(nextZoomRaw.toFixed(3))))
    if (Math.abs(nextZoom - curZoom) < 0.0001) return

    let ax = (vp?.clientWidth || 800) * 0.5
    let ay = (vp?.clientHeight || 560) * 0.5
    if (vp && anchorClientX !== undefined && anchorClientY !== undefined) {
      const rect = vp.getBoundingClientRect()
      ax = anchorClientX - rect.left
      ay = anchorClientY - rect.top
    }
    const worldX = (ax - panLiveRef.current.x) / curZoom
    const worldY = (ay - panLiveRef.current.y) / curZoom
    const nextPanX = Math.round(ax - worldX * nextZoom)
    const nextPanY = Math.round(ay - worldY * nextZoom)

    zoomLiveRef.current = nextZoom
    panLiveRef.current = { x: nextPanX, y: nextPanY }
    if (stageTransformRef.current) {
      stageTransformRef.current.style.transform = `translate(${nextPanX}px, ${nextPanY}px) scale(${nextZoom})`
    }
    setZoom(nextZoom)
    setPan({ x: nextPanX, y: nextPanY })
  }, [])

  const handleDeleteNodes = useCallback(
    async (ids: string[]) => {
      const deletable = ids.filter((id) => id !== 'node_export_master')
      if (deletable.length === 0) return
      const ok = await onMutateGraph(
        { removeNodeIds: deletable, syncProjectEntities: true },
        graph?.revision
      )
      if (ok) {
        setSelectedNodeIds((prev) => prev.filter((id) => !deletable.includes(id)))
      }
    },
    [graph?.revision, onMutateGraph]
  )

  const handleDeleteEdge = useCallback(
    async (edgeId: string) => {
      if (!edgeId) return
      const ok = await onMutateGraph(
        { removeEdgeIds: [edgeId], syncProjectEntities: true },
        graph?.revision
      )
      if (ok && selectedEdgeId === edgeId) setSelectedEdgeId('')
    },
    [graph?.revision, onMutateGraph, selectedEdgeId]
  )

  const handleDuplicateIds = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return
      if (onDuplicateNodes) {
        await onDuplicateNodes(ids)
      } else {
        await onMutateGraph({ duplicateNodeIds: ids, branchAb: false }, graph?.revision)
      }
    },
    [graph?.revision, onDuplicateNodes, onMutateGraph]
  )

  const handleBranchIds = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return
      if (onBranchAb) {
        await onBranchAb(ids)
      } else {
        await onMutateGraph({ duplicateNodeIds: ids, branchAb: true }, graph?.revision)
      }
    },
    [graph?.revision, onBranchAb, onMutateGraph]
  )

  const handleRunWorkflow = useCallback(
    (scopeOrIds?: CanvasRunScope | Set<string>) => {
      let targetIds: Set<string> | undefined
      if (scopeOrIds instanceof Set) {
        targetIds = scopeOrIds
      } else if (scopeOrIds === 'stale_only') {
        const staleSet = new Set<string>()
        for (const n of nodes) {
          if (n.kind === 'shot' && Boolean(n.data?.stale)) staleSet.add(n.id)
        }
        targetIds = staleSet
      } else if (scopeOrIds === 'active_branch' || scopeOrIds === undefined) {
        const { mainShotNodeIds } = analyzeCanvasBranches(nodes, edges)
        if (mainShotNodeIds.size > 0) targetIds = mainShotNodeIds
      }
      const rows = evaluateCanvasRunPlan(nodes, edges, shots, targetIds)
      setRunReviewRows(rows)
    },
    [edges, nodes, shots]
  )

  const handleConfirmRunReview = useCallback(
    async (payload: CanvasRunReviewConfirmPayload) => {
      setRunReviewRows(null)
      for (const p of payload.patches) {
        await onPatchShot?.(p.shotId, p.patch)
      }
      if (payload.shotIdsToRun.length === 0) return
      if (onRunShotsBatch) {
        void onRunShotsBatch(payload.shotIdsToRun)
      } else if (onRenderShotDraft) {
        for (const sid of payload.shotIdsToRun) onRenderShotDraft(sid)
      }
    },
    [onPatchShot, onRenderShotDraft, onRunShotsBatch]
  )

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddMenuOpen(false)
        setQuickSpawn(null)
        setQuickConnect(null)
        setContextMenu(null)
        setDraftConnection(null)
        wireDragRef.current = null
        if (!lightbox) setSelectedNodeIds([])
        return
      }
      if (isTypingTarget(e.target)) return
      if (e.key === ' ') {
        e.preventDefault()
        setSpacePanning(true)
        return
      }
      const lower = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && lower === 'a') {
        e.preventDefault()
        setSelectedNodeIds(nodes.map((n) => n.id))
        return
      }
      if ((e.ctrlKey || e.metaKey) && lower === 'd') {
        e.preventDefault()
        if (selectedNodeIds.length > 0) void handleDuplicateIds(selectedNodeIds)
        return
      }
      if (lower === 'v') {
        setToolMode('select')
        return
      }
      if (lower === 'h') {
        setToolMode('pan')
        return
      }
      if (lower === 'f') {
        handleFitView()
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId) {
          void handleDeleteEdge(selectedEdgeId)
        } else if (selectedNodeIds.length > 0) {
          void handleDeleteNodes(selectedNodeIds)
        }
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') setSpacePanning(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [
    handleDeleteEdge,
    handleDeleteNodes,
    handleDuplicateIds,
    handleFitView,
    lightbox,
    nodes,
    selectedEdgeId,
    selectedNodeIds
  ])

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
          createLinkedEntities: true,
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
        setSelectedNodeIds([nodeId])
      }
    },
    [graph?.revision, nodes.length, onMutateGraph, pan.x, pan.y, t, zoom]
  )

  const handleSaveNodeFields = useCallback(
    async (nodeId: string, label: string, prompt: string, quiet = true) => {
      const target = nodeMap.get(nodeId)
      if (!target) return
      const nextData = {
        ...(target.data || {}),
        prompt,
        text: prompt
      }
      await onMutateGraph(
        {
          updateNodes: [
            {
              id: nodeId,
              label: label.trim() || target.label,
              data: nextData
            }
          ]
        },
        graph?.revision,
        quiet
      )
      if (target.kind === 'shot' && target.refId && onSyncShotPrompt) {
        await onSyncShotPrompt(target.refId, prompt, label.trim() || undefined)
      }
    },
    [graph?.revision, nodeMap, onMutateGraph, onSyncShotPrompt]
  )

  const handleAutoBindAsset = useCallback(
    async (targetNode: StudioCanvasNode, assetId: string) => {
      const asset = assetMap.get(assetId)
      if (!asset) return
      const existingSrc = nodes.find((n) => n.refId === assetId)
      const srcId = existingSrc?.id || `node_${asset.kind}_${Date.now().toString(36)}`
      const port = inferBestPort(asset.kind, targetNode.kind)
      const alreadyConnected = existingSrc
        ? edges.some((e) => e.fromNodeId === existingSrc.id && e.toNodeId === targetNode.id)
        : false
      if (alreadyConnected) return

      const layout = resolveMediaCardLayout(asset.kind, undefined, asset.width, asset.height)
      const spawnPos = computeQuickSpawnWorldPos(nodes, targetNode, 'upstream', layout.width, layout.cardMinHeight)
      const ops: Record<string, unknown> = {
        connectEdges: [
          {
            id: `edge_${Date.now().toString(36)}`,
            fromNodeId: srcId,
            toNodeId: targetNode.id,
            port
          }
        ]
      }
      if (!existingSrc) {
        ops.addNodes = [
          {
            id: srcId,
            kind: asset.kind === 'audio' ? 'voice' : asset.kind === 'refmod' ? 'character' : asset.kind,
            refId: asset.id,
            label: asset.name,
            x: spawnPos.x,
            y: spawnPos.y,
            width: layout.width,
            height: layout.cardMinHeight,
            data: { filePath: asset.filePath, prompt: asset.prompt || '' }
          }
        ]
      }
      await onMutateGraph(ops, graph?.revision, true)
    },
    [assetMap, edges, graph?.revision, nodes, onMutateGraph]
  )

  const handleQuickConnectSelect = useCallback(
    async (item: QuickSpawnItem) => {
      if (!quickConnect) return
      const anchor = nodeMap.get(quickConnect.anchorNodeId)
      setQuickConnect(null)
      if (!anchor) return

      if (item.sendToTimeline) {
        const filter = anchor.kind === 'shot' && anchor.refId ? [anchor.refId] : undefined
        await onPushToTimeline?.('all', filter)
        return
      }

      const layout = resolveMediaCardLayout(item.targetKind, undefined)
      const pos = computeQuickSpawnWorldPos(
        nodes,
        anchor,
        quickConnect.direction,
        layout.width,
        layout.cardMinHeight
      )
      const newId = `node_${item.targetKind}_${Date.now().toString(36)}`
      const edgeFrom = quickConnect.direction === 'downstream' ? anchor.id : newId
      const edgeTo = quickConnect.direction === 'downstream' ? newId : anchor.id
      const label = t(item.labelKey as StudioTranslationKey) || item.labelEn
      const data: Record<string, unknown> = {}
      if (item.shotMode) data.mode = item.shotMode
      if (item.twoStageUpscaler) data.twoStageUpscaler = item.twoStageUpscaler
      if (item.targetKind === 'shot') {
        const anchorPrompt =
          (typeof anchor.data?.prompt === 'string' && anchor.data.prompt) ||
          (typeof anchor.data?.text === 'string' && anchor.data.text) ||
          ''
        if (anchorPrompt) data.prompt = anchorPrompt
      }

      await onMutateGraph(
        {
          createLinkedEntities: true,
          addNodes: [
            {
              id: newId,
              kind: item.targetKind,
              refId: '',
              label,
              x: pos.x,
              y: pos.y,
              width: layout.width,
              height: layout.cardMinHeight,
              data
            }
          ],
          connectEdges: [
            {
              id: `edge_${Date.now().toString(36)}`,
              fromNodeId: edgeFrom,
              toNodeId: edgeTo,
              port: item.port
            }
          ]
        },
        graph?.revision
      )
    },
    [graph?.revision, nodeMap, nodes, onMutateGraph, onPushToTimeline, quickConnect, t]
  )

  const handlePortDragStart = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>, node: StudioCanvasNode, direction: 'downstream' | 'upstream') => {
      e.stopPropagation()
      e.preventDefault()
      const startX = direction === 'downstream' ? node.x + (node.width || 280) : node.x
      const startY = node.y + (node.height || 180) * 0.5
      wireDragRef.current = {
        anchorNodeId: node.id,
        direction,
        startX,
        startY,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false
      }
      setDraftConnection({
        fromNodeId: node.id,
        direction,
        startX,
        startY,
        endX: startX,
        endY: startY,
        port: inferBestPort(node.kind, 'shot')
      })
    },
    []
  )

  const handlePortMouseEnter = useCallback((nodeId: string, _direction: 'downstream' | 'upstream') => {
    const wd = wireDragRef.current
    if (!wd || wd.anchorNodeId === nodeId) return
    wd.hoverNodeId = nodeId
    const anchor = nodeMap.get(wd.anchorNodeId)
    const target = nodeMap.get(nodeId)
    if (!anchor || !target) return
    const ok =
      wd.direction === 'downstream'
        ? canCanvasNodesConnect(anchor.kind, target.kind)
        : canCanvasNodesConnect(target.kind, anchor.kind)
    setDraftConnection((prev) =>
      prev ? { ...prev, hoverTargetNodeId: nodeId, hoverCompatible: ok } : null
    )
  }, [nodeMap])

  const handlePortMouseLeave = useCallback((nodeId: string) => {
    const wd = wireDragRef.current
    if (!wd || wd.hoverNodeId !== nodeId) return
    wd.hoverNodeId = undefined
    setDraftConnection((prev) =>
      prev ? { ...prev, hoverTargetNodeId: undefined, hoverCompatible: undefined } : null
    )
  }, [])

  const handleViewportMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const wd = wireDragRef.current
      if (wd) {
        const vp = viewportRef.current
        if (!vp) return
        const rect = vp.getBoundingClientRect()
        const wx = (e.clientX - rect.left - panLiveRef.current.x) / zoomLiveRef.current
        const wy = (e.clientY - rect.top - panLiveRef.current.y) / zoomLiveRef.current
        if (Math.abs(e.clientX - wd.startClientX) > 4 || Math.abs(e.clientY - wd.startClientY) > 4) {
          wd.moved = true
        }
        setDraftConnection((prev) => (prev ? { ...prev, endX: wx, endY: wy } : null))
        return
      }

      const d = dragRef.current
      if (!d) return
      const dx = e.clientX - d.startClientX
      const dy = e.clientY - d.startClientY
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) d.moved = true

      if (d.type === 'pan') {
        const nextX = d.originX + dx
        const nextY = d.originY + dy
        panLiveRef.current = { x: nextX, y: nextY }
        if (stageTransformRef.current) {
          stageTransformRef.current.style.transform = `translate(${nextX}px, ${nextY}px) scale(${zoomLiveRef.current})`
        }
      } else if (d.type === 'marquee') {
        const vp = viewportRef.current
        if (!vp) return
        const rect = vp.getBoundingClientRect()
        const lx = e.clientX - rect.left
        const ly = e.clientY - rect.top
        const sx = d.startLocalX ?? lx
        const sy = d.startLocalY ?? ly
        setMarqueeBox({
          x: Math.min(sx, lx),
          y: Math.min(sy, ly),
          w: Math.abs(lx - sx),
          h: Math.abs(ly - sy)
        })
      } else if (d.type === 'node' && d.nodeOrigins && d.nodeOrigins.length > 0) {
        const curZoom = zoomLiveRef.current
        const updates = new Map<string, { x: number; y: number }>()
        for (const orig of d.nodeOrigins) {
          updates.set(orig.id, {
            x: Math.round(orig.x + dx / curZoom),
            y: Math.round(orig.y + dy / curZoom)
          })
        }
        pendingNodePositionsRef.current = updates
        if (nodeDragRafRef.current === null) {
          nodeDragRafRef.current = window.requestAnimationFrame(() => {
            nodeDragRafRef.current = null
            const pending = pendingNodePositionsRef.current
            pendingNodePositionsRef.current = null
            if (!pending) return
            setNodes((prev) =>
              prev.map((n) => {
                const pos = pending.get(n.id)
                return pos ? { ...n, x: pos.x, y: pos.y } : n
              })
            )
          })
        }
      }
    },
    []
  )

  const handleViewportMouseUp = useCallback(
    async (e: React.MouseEvent<HTMLDivElement>) => {
      const wd = wireDragRef.current
      if (wd) {
        wireDragRef.current = null
        const hoverId = wd.hoverNodeId
        const anchor = nodeMap.get(wd.anchorNodeId)
        setDraftConnection(null)
        if (anchor && hoverId && hoverId !== anchor.id) {
          const target = nodeMap.get(hoverId)
          if (target) {
            const fromNode = wd.direction === 'downstream' ? anchor : target
            const toNode = wd.direction === 'downstream' ? target : anchor
            if (canCanvasNodesConnect(fromNode.kind, toNode.kind)) {
              const targetShot = toNode.refId ? shotMap.get(toNode.refId) : undefined
              const port = inferBestPort(fromNode.kind, toNode.kind, targetShot?.mode)
              await onMutateGraph(
                {
                  connectEdges: [
                    {
                      id: `edge_${Date.now().toString(36)}`,
                      fromNodeId: fromNode.id,
                      toNodeId: toNode.id,
                      port
                    }
                  ]
                },
                graph?.revision
              )
              return
            }
          }
        }
        // Dropped on blank canvas OR clicked port: open QuickConnectMenu
        const vp = viewportRef.current
        if (vp && anchor) {
          const rect = vp.getBoundingClientRect()
          setQuickConnect({
            screenX: e.clientX - rect.left,
            screenY: e.clientY - rect.top,
            anchorNodeId: anchor.id,
            direction: wd.direction
          })
        }
        return
      }

      const d = dragRef.current
      dragRef.current = null
      if (!d) return

      if (d.type === 'pan') {
        setIsPanningDrag(false)
        if (d.moved) {
          setPan({ x: panLiveRef.current.x, y: panLiveRef.current.y })
        }
        return
      }

      if (d.type === 'marquee') {
        const box = marqueeBox
        setMarqueeBox(null)
        if (box && (box.w > 6 || box.h > 6)) {
          const x1 = (box.x - panLiveRef.current.x) / zoomLiveRef.current
          const y1 = (box.y - panLiveRef.current.y) / zoomLiveRef.current
          const x2 = (box.x + box.w - panLiveRef.current.x) / zoomLiveRef.current
          const y2 = (box.y + box.h - panLiveRef.current.y) / zoomLiveRef.current
          const hit = nodes
            .filter((n) => {
              const nw = n.width || 280
              const nh = n.height || 180
              return n.x < x2 && n.x + nw > x1 && n.y < y2 && n.y + nh > y1
            })
            .map((n) => n.id)
          setSelectedNodeIds(hit)
          setSelectedEdgeId('')
        } else {
          setSelectedNodeIds([])
        }
        return
      }

      if (d.type === 'node' && d.moved && d.nodeOrigins && d.nodeOrigins.length > 0) {
        if (nodeDragRafRef.current !== null) {
          window.cancelAnimationFrame(nodeDragRafRef.current)
          nodeDragRafRef.current = null
        }
        const pending = pendingNodePositionsRef.current
        pendingNodePositionsRef.current = null
        const latestNodes = pending
          ? nodes.map((n) => {
              const p = pending.get(n.id)
              return p ? { ...n, x: p.x, y: p.y } : n
            })
          : nodes
        if (pending) setNodes(latestNodes)
        const updateNodes = d.nodeOrigins
          .map((orig) => {
            const cur = latestNodes.find((n) => n.id === orig.id)
            return cur ? { id: cur.id, x: cur.x, y: cur.y } : null
          })
          .filter(Boolean)
        if (updateNodes.length > 0) {
          await onMutateGraph({ updateNodes }, graph?.revision, true)
        }
      }
    },
    [graph?.revision, marqueeBox, nodeMap, nodes, onMutateGraph, shotMap]
  )

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault()
      const isDiscreteWheel = e.deltaMode !== 0 || (Math.abs(e.deltaX) === 0 && Math.abs(e.deltaY) >= 80)
      const shouldZoom =
        inputMode === 'mouse'
          ? !e.shiftKey
          : inputMode === 'trackpad'
            ? e.ctrlKey || e.metaKey
            : e.ctrlKey || e.metaKey || isDiscreteWheel
      if (shouldZoom) {
        const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
        handleZoomAt(zoomLiveRef.current * factor, e.clientX, e.clientY)
        return
      }
      const nextX = Math.round(panLiveRef.current.x - e.deltaX)
      const nextY = Math.round(panLiveRef.current.y - e.deltaY)
      panLiveRef.current = { x: nextX, y: nextY }
      if (stageTransformRef.current) {
        stageTransformRef.current.style.transform = `translate(${nextX}px, ${nextY}px) scale(${zoomLiveRef.current})`
      }
      setPan({ x: nextX, y: nextY })
    },
    [handleZoomAt, inputMode]
  )

  const handleNodeMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, node: StudioCanvasNode) => {
      if (e.button !== 0) return
      e.stopPropagation()
      setContextMenu(null)
      setQuickConnect(null)
      setQuickSpawn(null)
      setAddMenuOpen(false)
      setSelectedEdgeId('')

      let nextSelection = selectedNodeIds
      if (e.shiftKey) {
        nextSelection = selectedIdSet.has(node.id)
          ? selectedNodeIds.filter((id) => id !== node.id)
          : [...selectedNodeIds, node.id]
      } else if (!selectedIdSet.has(node.id)) {
        nextSelection = [node.id]
      }
      setSelectedNodeIds(nextSelection)

      const dragIds = nextSelection.includes(node.id) ? nextSelection : [node.id]
      const nodeOrigins = dragIds
        .map((id) => {
          const n = nodeMap.get(id)
          return n ? { id: n.id, x: n.x, y: n.y } : null
        })
        .filter((item): item is { id: string; x: number; y: number } => Boolean(item))

      dragRef.current = {
        type: 'node',
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: node.x,
        originY: node.y,
        nodeOrigins,
        moved: false
      }
    },
    [nodeMap, selectedIdSet, selectedNodeIds]
  )

  const handleNodeDoubleClick = useCallback((e: React.MouseEvent<HTMLDivElement>, nodeId: string) => {
    e.stopPropagation()
    setSelectedNodeIds([nodeId])
    setDrawerOpen(true)
    window.requestAnimationFrame(() => {
      labelInputRef.current?.focus()
      labelInputRef.current?.select()
    })
  }, [])

  const handleNodeContextMenu = useCallback((e: React.MouseEvent<HTMLDivElement>, node: StudioCanvasNode) => {
    e.preventDefault()
    e.stopPropagation()
    const vp = viewportRef.current
    if (!vp) return
    const rect = vp.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    if (!selectedIdSet.has(node.id)) {
      setSelectedNodeIds([node.id])
    }
    setContextMenu({
      screenX: sx,
      screenY: sy,
      worldX: Math.round((sx - panLiveRef.current.x) / zoomLiveRef.current),
      worldY: Math.round((sy - panLiveRef.current.y) / zoomLiveRef.current),
      nodeId: node.id
    })
  }, [selectedIdSet])

  const handleViewportDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      setIsDragFileOver(false)
      const prevTargetNodeId = dropTargetNodeId
      setDropTargetNodeId('')
      const vp = viewportRef.current
      if (!vp) return
      const rect = vp.getBoundingClientRect()
      const worldX = Math.max(24, Math.round((e.clientX - rect.left - panLiveRef.current.x) / zoomLiveRef.current - 120))
      const worldY = Math.max(24, Math.round((e.clientY - rect.top - panLiveRef.current.y) / zoomLiveRef.current - 80))

      // 1) Asset dragged from AssetBrowser
      const draggedAssetId = e.dataTransfer.getData(ASSET_DRAG_MIME)
      if (draggedAssetId) {
        const targetNode = prevTargetNodeId ? nodeMap.get(prevTargetNodeId) : undefined
        if (targetNode) {
          await handleAutoBindAsset(targetNode, draggedAssetId)
          return
        }
        const asset = assetMap.get(draggedAssetId)
        if (!asset) return
        const kind = asset.kind === 'audio' ? 'voice' : asset.kind === 'refmod' ? 'character' : asset.kind
        const layout = resolveMediaCardLayout(kind, undefined, asset.width, asset.height)
        await onMutateGraph(
          {
            addNodes: [
              {
                id: `node_${kind}_${Date.now().toString(36)}`,
                kind,
                refId: asset.id,
                label: asset.name,
                x: worldX,
                y: worldY,
                width: layout.width,
                height: layout.cardMinHeight,
                data: { filePath: asset.filePath, prompt: asset.prompt || '' }
              }
            ]
          },
          graph?.revision
        )
        return
      }

      // 2) OS local files dropped
      const files = Array.from(e.dataTransfer.files || [])
      if (files.length === 0 || !onImportDroppedFile) return
      const paths = files
        .map((f) => window.directCut?.getPathForFile?.(f) || (f as File & { path?: string }).path || '')
        .filter(Boolean)
      if (paths.length === 0) return

      const positions = computeDropGridPositions({ x: worldX, y: worldY }, paths.length)
      const targetNode = prevTargetNodeId ? nodeMap.get(prevTargetNodeId) : undefined
      const addNodes: Array<Record<string, unknown>> = []
      const connectEdges: Array<Record<string, unknown>> = []

      for (let i = 0; i < paths.length; i += 1) {
        const fp = paths[i]
        const lower = fp.toLowerCase()
        const kindHint = AUDIO_EXT_RE.test(lower) ? 'audio' : 'scene'
        const assetId = await onImportDroppedFile(fp, kindHint)
        if (!assetId) continue
        if (targetNode) {
          await handleAutoBindAsset(targetNode, assetId)
          continue
        }
        const nodeKind = kindHint === 'audio' ? 'voice' : 'scene'
        const baseName = fp.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || 'Media'
        const layout = resolveMediaCardLayout(nodeKind, undefined)
        const nid = `node_${nodeKind}_${Date.now().toString(36)}_${i}`
        addNodes.push({
          id: nid,
          kind: nodeKind,
          refId: assetId,
          label: baseName,
          x: positions[i].x,
          y: positions[i].y,
          width: layout.width,
          height: layout.cardMinHeight,
          data: { filePath: fp }
        })
      }

      if (addNodes.length > 0) {
        await onMutateGraph({ addNodes, ...(connectEdges.length > 0 ? { connectEdges } : {}) }, graph?.revision)
      }
    },
    [assetMap, dropTargetNodeId, graph?.revision, handleAutoBindAsset, nodeMap, onImportDroppedFile, onMutateGraph]
  )

  const handleSaveNodeInspect = useCallback(async () => {
    if (!drawerNode) return
    await handleSaveNodeFields(drawerNode.id, editLabel, editPrompt, false)
  }, [drawerNode, editLabel, editPrompt, handleSaveNodeFields])

  const portLabels = useMemo<Record<string, string>>(
    () => ({
      first_frame: t('canvasEdgeFirstFrame'),
      last_frame: t('canvasEdgeLastFrame'),
      ref: t('canvasEdgeRef'),
      audio: t('canvasEdgeAudio'),
      subtitle: t('canvasEdgeSubtitle'),
      motion: t('canvasEdgeMotion'),
      prompt: t('canvasEdgePrompt'),
      flow: t('canvasEdgeFlow')
    }),
    [t]
  )

  const richNodeLabels = useMemo<Record<string, string>>(
    () => ({
      nodeKindScript: t('canvasNodeScript'),
      nodeKindStage3d: t('canvasNodeStage3d'),
      nodeKindCharacter: t('canvasNodeCharacter'),
      nodeKindProp: t('canvasNodeProp'),
      nodeKindScene: t('canvasNodeScene'),
      nodeKindVoice: t('canvasNodeVoice'),
      nodeKindShot: t('canvasNodeShot'),
      nodeKindSubtitle: t('canvasNodeSubtitle'),
      nodeKindExport: t('canvasNodeExport'),
      actionPreview: t('canvasNodeActionPreview'),
      actionRun: t('canvasNodeActionRun'),
      actionBranchAb: t('canvasNodeActionBranch'),
      actionDuplicate: t('canvasNodeActionDuplicate'),
      actionDelete: t('canvasNodeActionDelete'),
      portInTitle: t('canvasPortInTitle'),
      portOutTitle: t('canvasPortOutTitle'),
      statusRunning: t('canvasBadgeRunning'),
      statusQueued: t('canvasBadgeQueued'),
      statusStale: t('canvasBadgeStale'),
      statusRendered: t('canvasStatusRendered'),
      statusPending: t('canvasStatusPending'),
      playVideo: t('canvasVideoPlay'),
      pauseVideo: t('canvasVideoPause'),
      muteVideo: t('canvasVideoMute'),
      unmuteVideo: t('canvasVideoUnmute'),
      badge3dGlb: t('canvasBadge3dGlb'),
      stage3dCamerasLabel: t('canvasStage3dCamerasLabel'),
      stage3dActorsLabel: t('canvasStage3dActorsLabel'),
      stage3dFanoutBtn: t('canvasNodeStage3dFanout'),
      timelineHubTitle: t('uxcpCanvasExportMasterLabel'),
      timelineReadyLabel: t('canvasTimelineReadyPrefix'),
      timelineOutdatedLabel: t('canvasTimelineOutdatedPrefix'),
      timelinePushBtn: t('canvasNodeExportPush'),
      timelineSyncOutdatedBtn: t('canvasNodeExportSyncOutdated'),
      takePrev: t('canvasTakePrev'),
      takeNext: t('canvasTakeNext'),
      extractFrame: t('canvasExtractFrame'),
      altBranchBadge: t('canvasAltBranchBadge')
    }),
    [t]
  )

  const floatingBarLabels = useMemo<Record<string, string>>(
    () => ({
      toolSelect: t('canvasBottomSelect'),
      toolPan: t('canvasBottomPan'),
      undo: t('canvasUndo'),
      redo: t('canvasRedo'),
      inputModeAuto: t('canvasInputModeAuto'),
      inputModeMouse: t('canvasInputModeMouse'),
      inputModeTrackpad: t('canvasInputModeTrackpad'),
      inputModeTitle: t('canvasInputModeTitle'),
      runScopeTitle: t('canvasRunScopeTitle'),
      runScopeActive: t('canvasRunScopeActive'),
      runScopeStale: t('canvasRunScopeStale'),
      runScopeAll: t('canvasRunScopeAll'),
      zoomOut: t('canvasBottomZoomOut'),
      zoomIn: t('canvasBottomZoomIn'),
      resetZoom: '100%',
      fitView: t('canvasBottomFit'),
      autoLayout: t('canvasBottomAutoLayout'),
      toggleMinimap: t('canvasBottomMinimap'),
      runWorkflow: t('canvasBottomRunWorkflow'),
      runningWorkflow: t('commonRunning'),
      multiSelectedCount: t('canvasMultiSelected', { count: selectedNodeIds.length }),
      alignLeft: t('canvasMultiAlignLeft'),
      alignTop: t('canvasMultiAlignTop'),
      alignCenterY: t('canvasMultiAlignCenterY'),
      distributeX: t('canvasMultiDistributeX'),
      batchRun: t('canvasMultiBatchRun'),
      duplicate: t('canvasMultiDuplicate'),
      delete: t('canvasMultiDelete'),
      clearSelection: t('canvasMultiClear'),
      lightboxClose: t('canvasLightboxClose'),
      lightboxHint: t('canvasLightboxHint')
    }),
    [selectedNodeIds.length, t]
  )

  const quickConnectLabels = useMemo<Record<string, string>>(
    () => ({
      titleDownstream: t('canvasQuickConnectDownstream'),
      titleUpstream: t('canvasQuickConnectUpstream'),
      emptyHint: t('canvasQuickConnectEmpty'),
      escHint: t('canvasQuickConnectHint')
    }),
    [t]
  )

  const quickConnectItems = useMemo(() => {
    if (!quickConnect) return []
    const anchor = nodeMap.get(quickConnect.anchorNodeId)
    if (!anchor) return []
    return getQuickSpawnCatalog(anchor.kind, quickConnect.direction)
  }, [nodeMap, quickConnect])

  const upstreamMentions = useMemo(() => {
    if (!primarySelectedNode || selectedNodeIds.length !== 1) return []
    return collectUpstreamMentions(primarySelectedNode.id, nodes, edges, assets)
  }, [assets, edges, nodes, primarySelectedNode, selectedNodeIds.length])

  const contextMenuItems = useMemo<CanvasContextMenuItem[]>(() => {
    if (!contextMenu) return []
    if (contextMenu.nodeId) {
      const node = nodeMap.get(contextMenu.nodeId)
      if (!node) return []
      const thumb = resolveNodeThumbnail(node)
      return [
        ...(thumb.mediaPath && (thumb.mediaType === 'image' || thumb.mediaType === 'video')
          ? [
              {
                id: 'preview',
                label: t('canvasCtxPreview'),
                icon: 'eye' as StudioIconName,
                onSelect: () => setLightbox({ title: node.label, mediaPath: thumb.mediaPath, mediaType: thumb.mediaType as 'image' | 'video' })
              }
            ]
          : []),
        ...(node.kind === 'shot' && node.refId
          ? [
              {
                id: 'run',
                label: t('canvasCtxRunNode'),
                icon: 'play' as StudioIconName,
                shortcut: 'Ctrl+Enter',
                onSelect: () => onRenderShotDraft?.(node.refId)
              },
              {
                id: 'open',
                label: t('canvasCtxOpenShot'),
                icon: 'clapper' as StudioIconName,
                onSelect: () => onOpenShot(node.refId)
              }
            ]
          : []),
        {
          id: 'branch',
          label: t('canvasCtxBranchAb'),
          icon: 'gitBranch' as StudioIconName,
          onSelect: () => void handleBranchIds([node.id])
        },
        {
          id: 'dup',
          label: t('canvasCtxDuplicate'),
          icon: 'copy' as StudioIconName,
          shortcut: 'Ctrl+D',
          onSelect: () => void handleDuplicateIds([node.id])
        },
        ...(activePageId !== 'all'
          ? [
              {
                id: 'remove_page',
                label: t('canvasPagesRemoveFromPage'),
                icon: 'layers' as StudioIconName,
                onSelect: () => void handleAssignNodesToPage([node.id], 'all')
              }
            ]
          : canvasPages.slice(0, 3).map((pg) => ({
              id: `move_page_${pg.id}`,
              label: `${t('canvasPagesAssignBtn')}: ${pg.title}`,
              icon: 'layers' as StudioIconName,
              onSelect: () => void handleAssignNodesToPage([node.id], pg.id, pg.title)
            }))),
        ...(node.id !== 'node_export_master'
          ? [
              {
                id: 'del',
                label: t('canvasCtxDelete'),
                icon: 'trash' as StudioIconName,
                shortcut: 'Del',
                danger: true,
                separatorBefore: true,
                onSelect: () => void handleDeleteNodes([node.id])
              }
            ]
          : [])
      ]
    }
    return [
      {
        id: 'add_shot',
        label: t('canvasCtxAddNode'),
        icon: 'plus' as StudioIconName,
        onSelect: () => {
          const spec = QUICK_ADD_KINDS.find((k) => k.kind === 'shot') || QUICK_ADD_KINDS[0]
          void handleQuickAddNode(spec, { worldX: contextMenu.worldX, worldY: contextMenu.worldY })
        }
      },
      {
        id: 'select_all',
        label: t('canvasCtxSelectAll'),
        icon: 'cursor' as StudioIconName,
        shortcut: 'Ctrl+A',
        onSelect: () => setSelectedNodeIds(nodes.map((n) => n.id))
      },
      {
        id: 'layout',
        label: t('canvasCtxAutoLayout'),
        icon: 'layers' as StudioIconName,
        onSelect: () => void handleAutoLayout()
      },
      {
        id: 'fit',
        label: t('canvasCtxFit'),
        icon: 'fit' as StudioIconName,
        shortcut: 'F',
        onSelect: () => handleFitView()
      }
    ]
  }, [
    activePageId,
    canvasPages,
    contextMenu,
    handleAssignNodesToPage,
    handleAutoLayout,
    handleBranchIds,
    handleDeleteNodes,
    handleDuplicateIds,
    handleFitView,
    handleQuickAddNode,
    nodeMap,
    nodes,
    onOpenShot,
    onRenderShotDraft,
    resolveNodeThumbnail,
    t
  ])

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

  const minimapData = useMemo(() => {
    let minX = 0
    let minY = 0
    let maxX = 1400
    let maxY = 900
    if (nodes.length > 0) {
      minX = Math.min(...nodes.map((n) => n.x)) - 40
      minY = Math.min(...nodes.map((n) => n.y)) - 40
      maxX = Math.max(...nodes.map((n) => n.x + (n.width || 280))) + 80
      maxY = Math.max(...nodes.map((n) => n.y + (n.height || 180))) + 80
    }
    const worldW = Math.max(800, maxX - minX)
    const worldH = Math.max(500, maxY - minY)
    const mapW = 164
    const mapH = 100
    const scale = Math.min(mapW / worldW, mapH / worldH)
    return { minX, minY, worldW, worldH, mapW, mapH, scale }
  }, [nodes])

  const relatedEdges = useMemo(() => {
    if (!drawerNode) return []
    return edges.filter((e) => e.fromNodeId === drawerNode.id || e.toNodeId === drawerNode.id)
  }, [drawerNode, edges])

  const linkedShot = useMemo(
    () => (drawerNode?.refId ? shotMap.get(drawerNode.refId) : undefined),
    [drawerNode, shotMap]
  )

  const isEffectivePan = toolMode === 'pan' || spacePanning

  return (
    <div className="canvas-studio-shell" data-testid="view-canvas-studio">
      <StageToolbar
        testId="compose-stage-toolbar"
        className="uxcp-stage-toolbar"
        left={
          <>
            <span
              className="status-pill uxcp-toolbar-badge"
              data-testid="canvas-revision-badge"
              title={t('canvasBadgeStats', { rev: graph?.revision ?? 1, nodes: nodes.length, edges: edges.length })}
            >
              <StudioIcon name="graph" size={13} />
              <span className="uxcp-toolbar-badge-text">
                {t('uxcpCanvasBadgeStats', { rev: graph?.revision ?? 1, nodes: nodes.length, edges: edges.length })}
              </span>
            </span>

            <div className="canvas-add-dropdown-wrap">
              <button
                className={`btn btn-xs uxcp-toggle ${addMenuOpen ? 'is-selected' : ''}`}
                data-testid="btn-canvas-add-node"
                disabled={busy}
                aria-expanded={addMenuOpen}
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
              className="btn btn-xs uxcp-icon-btn"
              data-testid="btn-canvas-autolayout"
              disabled={busy}
              onClick={() => void handleAutoLayout()}
              title={t('uxcpCanvasBtnSyncTitle')}
            >
              <StudioIcon name="refresh" size={12} />
              {t('uxcpCanvasBtnSync')}
            </button>
            <button
              className="btn btn-xs uxcp-icon-btn"
              data-testid="btn-canvas-fit"
              disabled={busy}
              onClick={() => handleFitView()}
              title={t('canvasBtnFitTitle')}
            >
              <StudioIcon name="fit" size={12} />
              {t('canvasBtnFit')}
            </button>
          </>
        }
        right={
          <>
            <button
              className="btn btn-xs uxcp-icon-btn"
              data-testid="btn-canvas-auto-subtitles"
              disabled={busy}
              onClick={() => void onAutoSubtitles()}
            >
              <StudioIcon name="message" size={12} />
              {t('canvasBtnAutoSubtitles', { count: subtitles.length })}
            </button>
            <button
              className={`btn btn-xs uxcp-icon-btn uxcp-toggle ${drawerOpen ? 'is-selected' : ''}`}
              data-testid="btn-canvas-toggle-drawer"
              onClick={() => setDrawerOpen((v) => !v)}
              title={t('canvasBtnToggleDrawerTitle')}
            >
              <StudioIcon name="panelRight" size={12} />
              {t('canvasBtnToggleDrawer')}
            </button>
          </>
        }
      />
      {topBanner}

      <div className="canvas-body-split">
        <div
          ref={viewportRef}
          className={`canvas-viewport dc-canvas-viewport-v2 ${isEffectivePan ? 'is-pan-tool' : ''} ${isPanningDrag ? 'is-panning' : ''} ${isDragFileOver ? 'is-drop-active' : ''}`}
          onMouseDown={(e) => {
            if (e.button !== 0) return
            const target = e.target as HTMLElement
            if (target !== e.currentTarget && target.dataset.canvasBg !== '1') return
            setAddMenuOpen(false)
            setQuickConnect(null)
            setQuickSpawn(null)
            setContextMenu(null)
            setSelectedEdgeId('')
            if (isEffectivePan) {
              setIsPanningDrag(true)
              dragRef.current = {
                type: 'pan',
                startClientX: e.clientX,
                startClientY: e.clientY,
                originX: panLiveRef.current.x,
                originY: panLiveRef.current.y,
                moved: false
              }
            } else {
              const rect = e.currentTarget.getBoundingClientRect()
              dragRef.current = {
                type: 'marquee',
                startClientX: e.clientX,
                startClientY: e.clientY,
                startLocalX: e.clientX - rect.left,
                startLocalY: e.clientY - rect.top,
                originX: 0,
                originY: 0,
                moved: false
              }
            }
          }}
          onDoubleClick={(e) => {
            const target = e.target as HTMLElement
            if (target !== e.currentTarget && target.dataset.canvasBg !== '1') return
            const rect = e.currentTarget.getBoundingClientRect()
            const sx = e.clientX - rect.left
            const sy = e.clientY - rect.top
            setQuickSpawn({
              screenX: Math.min(Math.max(16, sx), Math.max(240, rect.width - 260)),
              screenY: Math.min(Math.max(54, sy), Math.max(200, rect.height - 240)),
              worldX: Math.max(20, Math.round((sx - pan.x) / zoom - 115)),
              worldY: Math.max(20, Math.round((sy - pan.y) / zoom - 65)),
              query: ''
            })
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            const rect = e.currentTarget.getBoundingClientRect()
            const sx = e.clientX - rect.left
            const sy = e.clientY - rect.top
            setContextMenu({
              screenX: sx,
              screenY: sy,
              worldX: Math.max(20, Math.round((sx - panLiveRef.current.x) / zoomLiveRef.current)),
              worldY: Math.max(20, Math.round((sy - panLiveRef.current.y) / zoomLiveRef.current))
            })
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragFileOver(true)
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDragFileOver(false)
          }}
          onDrop={(e) => void handleViewportDrop(e)}
          onMouseMove={handleViewportMouseMove}
          onMouseUp={(e) => void handleViewportMouseUp(e)}
          onMouseLeave={(e) => void handleViewportMouseUp(e)}
          onWheel={handleWheel}
        >
          <div
            ref={stageTransformRef}
            className="canvas-stage-transform"
            data-canvas-bg="1"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0' }}
          >
            <SemanticEdgesLayer
              edges={visibleEdges}
              nodeMap={nodeMap}
              selectedEdgeId={selectedEdgeId}
              runningShotIds={runningShotIds}
              queuedShotIds={queuedShotIds}
              draftConnection={draftConnection}
              isZh={isZh}
              portLabels={portLabels}
              disconnectLabel={t('canvasEdgeDisconnect')}
              onSelectEdge={(id) => {
                setSelectedEdgeId(id)
                setSelectedNodeIds([])
              }}
              onDisconnectEdge={(id) => void handleDeleteEdge(id)}
            />

            {visibleNodes.map((node) => {
              const shot = node.refId ? shotMap.get(node.refId) : undefined
              const asset = node.refId ? assetMap.get(node.refId) : undefined
              const thumb = resolveNodeThumbnail(node)
              const isSelected = selectedNodeIds.length === 1 && selectedNodeIds[0] === node.id
              const isMultiSelected = selectedNodeIds.length > 1 && selectedIdSet.has(node.id)
              const isRunning = Boolean(node.kind === 'shot' && node.refId && runningShotIds.has(node.refId))
              const isQueued = Boolean(node.kind === 'shot' && node.refId && queuedShotIds.has(node.refId))
              const isStale = Boolean(node.data?.stale)

              let compatState: 'none' | 'compatible' | 'incompatible' = 'none'
              if (draftConnection && draftConnection.fromNodeId !== node.id) {
                const anchor = nodeMap.get(draftConnection.fromNodeId)
                if (anchor) {
                  const ok =
                    draftConnection.direction === 'downstream'
                      ? canCanvasNodesConnect(anchor.kind, node.kind)
                      : canCanvasNodesConnect(node.kind, anchor.kind)
                  compatState = ok ? 'compatible' : 'incompatible'
                }
              }

              return (
                <div
                  key={node.id}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setDropTargetNodeId(node.id)
                  }}
                  onDragLeave={() => {
                    if (dropTargetNodeId === node.id) setDropTargetNodeId('')
                  }}
                >
                  <CanvasRichNodeCard
                    node={node}
                    shot={shot}
                    asset={asset}
                    isSelected={isSelected}
                    isMultiSelected={isMultiSelected}
                    isRunning={isRunning}
                    isQueued={isQueued}
                    isStale={isStale}
                    compatState={compatState}
                    thumbMediaPath={thumb.mediaPath}
                    thumbMediaType={thumb.mediaType}
                    timelineSummary={node.kind === 'export' ? timelineSummary : undefined}
                    isZh={isZh}
                    zoom={zoom}
                    labels={richNodeLabels}
                    onNodeMouseDown={handleNodeMouseDown}
                    onNodeDoubleClick={handleNodeDoubleClick}
                    onNodeContextMenu={handleNodeContextMenu}
                    onPortDragStart={handlePortDragStart}
                    onPortMouseEnter={handlePortMouseEnter}
                    onPortMouseLeave={handlePortMouseLeave}
                    onPreviewLightbox={(n, path, mediaType) =>
                      setLightbox({ title: n.label, mediaPath: path, mediaType })
                    }
                    onRunNode={(n) => {
                      if (n.kind === 'shot' && n.refId) onRenderShotDraft?.(n.refId)
                      else if (n.kind === 'export') void onPushToTimeline?.('all')
                      else if (n.kind === 'stage3d') void onFanoutStage3d?.()
                    }}
                    onBranchAbNode={(n) => void handleBranchIds([n.id])}
                    onDuplicateNode={(n) => void handleDuplicateIds([n.id])}
                    onDeleteNode={(n) => void handleDeleteNodes([n.id])}
                    onFanoutStage3d={onFanoutStage3d ? () => void onFanoutStage3d() : undefined}
                    onPushToTimeline={
                      onPushToTimeline
                        ? (mode) => void onPushToTimeline(mode === 'outdated' ? 'replace_outdated' : 'all')
                        : undefined
                    }
                    onSwitchActiveTake={
                      onSwitchActiveTake
                        ? (sid, tid) => void onSwitchActiveTake(sid, tid)
                        : undefined
                    }
                    onExtractFrameToNextShot={
                      onExtractFrameToNextShot
                        ? (srcNode, dataUrl, timeSec, videoPath) =>
                            void onExtractFrameToNextShot(srcNode, dataUrl, timeSec, videoPath)
                        : undefined
                    }
                  />
                </div>
              )
            })}
          </div>

          {marqueeBox && (
            <div
              className="dc-canvas-marquee"
              data-testid="canvas-marquee-box"
              style={{ left: marqueeBox.x, top: marqueeBox.y, width: marqueeBox.w, height: marqueeBox.h }}
            />
          )}

          {isDragFileOver && (
            <div className="dc-canvas-drop-overlay">
              <div className="dc-canvas-drop-chip">
                <StudioIcon name="plus" size={14} />
                <span>{dropTargetNodeId ? t('canvasDropHintNode') : t('canvasDropHintCanvas')}</span>
              </div>
            </div>
          )}

          {/* In-place Floating NodeParamDock for single selected node */}
          {selectedNodeIds.length === 1 && primarySelectedNode && !quickConnect && (
            <NodeParamDock
              node={primarySelectedNode}
              shot={primarySelectedNode.refId ? shotMap.get(primarySelectedNode.refId) : undefined}
              upstreamMentions={upstreamMentions}
              assets={assets}
              pan={pan}
              zoom={zoom}
              viewportWidth={viewportSize.w}
              viewportHeight={viewportSize.h}
              isStale={Boolean(primarySelectedNode.data?.stale)}
              isRunning={Boolean(
                primarySelectedNode.kind === 'shot' &&
                  primarySelectedNode.refId &&
                  runningShotIds.has(primarySelectedNode.refId)
              )}
              isQueued={Boolean(
                primarySelectedNode.kind === 'shot' &&
                  primarySelectedNode.refId &&
                  queuedShotIds.has(primarySelectedNode.refId)
              )}
              busy={busy}
              lang={activeLang}
              onSaveNodeFields={handleSaveNodeFields}
              onPatchShot={onPatchShot}
              onRunShot={(sid) => onRenderShotDraft?.(sid)}
              onOpenShot={onOpenShot}
              onAutoBindAsset={handleAutoBindAsset}
              onLocateNode={locateNode}
              onFanoutStage3d={onFanoutStage3d ? () => void onFanoutStage3d() : undefined}
              onPushToTimeline={
                onPushToTimeline
                  ? (mode) => void onPushToTimeline(mode === 'outdated' ? 'replace_outdated' : 'all')
                  : undefined
              }
              onSynthesizeVoice={onSynthesizeAndLipSync}
            />
          )}

          {/* Floating MultiSelect Bar */}
          <MultiSelectBar
            selectedCount={selectedNodeIds.length}
            busy={busy}
            labels={floatingBarLabels}
            onAlign={(mode) => {
              if (onAlignNodes) void onAlignNodes(selectedNodeIds, mode)
              else void onMutateGraph({ alignNodes: { nodeIds: selectedNodeIds, mode } }, graph?.revision)
            }}
            onBatchRun={() => handleRunWorkflow(selectedIdSet)}
            onDuplicate={() => void handleDuplicateIds(selectedNodeIds)}
            onDelete={() => void handleDeleteNodes(selectedNodeIds)}
            onClear={() => setSelectedNodeIds([])}
          />

          {/* Lightweight Sub-Canvas Pages Bar (top-left floating inside viewport) */}
          <CanvasPagesBar
            pages={canvasPages}
            activePageId={activePageId}
            allLabel={t('canvasPagesAll')}
            addLabel={t('canvasPagesAdd')}
            onSelectPage={setActivePageId}
            onAddPage={handleAddCanvasPage}
          />

          {/* Floating Bottom Control Bar */}
          <CanvasBottomBar
            toolMode={toolMode}
            inputMode={inputMode}
            zoom={zoom}
            minimapVisible={minimapVisible}
            canUndo={Boolean(graph?.canUndo)}
            canRedo={Boolean(graph?.canRedo)}
            busy={busy}
            isRunningWorkflow={runningShotIds.size > 0 || queuedShotIds.size > 0}
            labels={floatingBarLabels}
            onChangeToolMode={setToolMode}
            onCycleInputMode={handleCycleInputMode}
            onUndo={() => void handleUndo()}
            onRedo={() => void handleRedo()}
            onZoomStep={(delta) => handleZoomAt(zoom + delta)}
            onResetZoom={() => handleZoomAt(1)}
            onFitView={() => handleFitView()}
            onAutoLayout={() => void handleAutoLayout()}
            onToggleMinimap={() => setMinimapVisible((v) => !v)}
            onRunWorkflow={(scope) => handleRunWorkflow(scope)}
          />

          {/* Empty state */}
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
                <div className="dc-empty-state-desc">{t('uxcpCanvasEmptyDesc')}</div>
                <div className="dc-empty-state-actions">
                  <button
                    type="button"
                    className="btn btn-xs"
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
                    onClick={() => void onRefreshGraph(false)}
                    title={t('uxcpCanvasBtnSyncTitle')}
                  >
                    <StudioIcon name="refresh" size={12} />
                    <span>{t('uxcpCanvasBtnSync')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* QuickConnect Menu */}
          {quickConnect && (
            <QuickConnectMenu
              screenX={quickConnect.screenX}
              screenY={quickConnect.screenY}
              viewportWidth={viewportSize.w}
              viewportHeight={viewportSize.h}
              direction={quickConnect.direction}
              anchorLabel={nodeMap.get(quickConnect.anchorNodeId)?.label || quickConnect.anchorNodeId}
              items={quickConnectItems}
              isZh={isZh}
              labels={quickConnectLabels}
              translateItem={(item) => ({
                label: t(item.labelKey as StudioTranslationKey) || item.labelEn,
                desc: t(item.descKey as StudioTranslationKey) || item.descEn
              })}
              onSelect={(item) => void handleQuickConnectSelect(item)}
              onClose={() => setQuickConnect(null)}
            />
          )}

          {/* Double-click QuickSpawn Search */}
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

          {/* Context Menu */}
          {contextMenu && (
            <CanvasContextMenu
              screenX={contextMenu.screenX}
              screenY={contextMenu.screenY}
              viewportWidth={viewportSize.w}
              viewportHeight={viewportSize.h}
              items={contextMenuItems}
              onClose={() => setContextMenu(null)}
            />
          )}

          {/* Minimap */}
          {minimapVisible && (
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
                  const x1 = (fn.x + (fn.width || 280) * 0.5 - minimapData.minX) * minimapData.scale
                  const y1 = (fn.y + (fn.height || 180) * 0.5 - minimapData.minY) * minimapData.scale
                  const x2 = (tn.x + (tn.width || 280) * 0.5 - minimapData.minX) * minimapData.scale
                  const y2 = (tn.y + (tn.height || 180) * 0.5 - minimapData.minY) * minimapData.scale
                  return (
                    <line
                      key={ed.id}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={PORT_SEMANTIC_COLORS[ed.port] || '#64748b'}
                      strokeOpacity={0.65}
                      strokeWidth={1}
                    />
                  )
                })}
                {nodes.map((n) => {
                  const meta = NODE_KIND_COLORS[n.kind] || { border: '#94a3b8' }
                  const nx = (n.x - minimapData.minX) * minimapData.scale
                  const ny = (n.y - minimapData.minY) * minimapData.scale
                  const nw = Math.max(6, (n.width || 280) * minimapData.scale)
                  const nh = Math.max(4, (n.height || 180) * minimapData.scale)
                  return (
                    <rect
                      key={n.id}
                      x={nx}
                      y={ny}
                      width={nw}
                      height={nh}
                      rx={1.5}
                      fill={meta.border}
                      fillOpacity={selectedIdSet.has(n.id) ? 1 : 0.72}
                      style={selectedIdSet.has(n.id) ? { stroke: 'var(--accent)', strokeWidth: 1.5 } : undefined}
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
                      className="uxcp-minimap-viewport"
                      x={vx}
                      y={vy}
                      width={vWidth}
                      height={vHeight}
                      strokeWidth={1.25}
                    />
                  )
                })()}
              </svg>
            </div>
          )}
        </div>

        {/* Collapsible Right Outline & Legacy Inspector Drawer */}
        <aside className={`canvas-side-panel ${drawerOpen ? '' : 'is-collapsed'}`}>
          <div className="panel-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="panel-title">{t('canvasDrawerTitle')}</span>
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => setDrawerOpen(false)}
              title={t('canvasDrawerCollapse')}
            >
              ×
            </button>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <button
                className="btn btn-xs uxcp-icon-btn"
                data-testid="btn-canvas-save-template"
                disabled={busy}
                onClick={() => void onSaveTemplate?.()}
                title={t('canvasBtnSaveTemplateTitle')}
              >
                <StudioIcon name="save" size={12} />
                {t('canvasBtnSaveTemplate')}
              </button>
              <button
                className="btn btn-xs uxcp-icon-btn"
                data-testid="btn-canvas-export-subtitled"
                disabled={busy}
                onClick={() => void onExportSubtitledCut()}
                title={t('uxcpCanvasExportSubtitledTitle')}
              >
                <StudioIcon name="clapper" size={12} />
                {t('canvasBtnExportSubtitled')}
              </button>
            </div>

            {drawerNode ? (
              <>
                <div className="uxcp-canvas-node-card" data-testid="canvas-node-param-dock">
                  <div className="uxcp-canvas-node-card-title">{drawerNode.label}</div>
                  <div className="uxcp-canvas-node-card-meta">
                    ID: <code>{drawerNode.id}</code> · {t('canvasMetaType')}: {drawerNode.kind} · ({Math.round(drawerNode.x)}, {Math.round(drawerNode.y)})
                  </div>
                  <div className="field">
                    <label className="field-label">{t('canvasFieldNodeLabel')}</label>
                    <input
                      ref={labelInputRef}
                      className="input"
                      data-testid="canvas-inspector-label"
                      value={editLabel}
                      placeholder={t('canvasNodeLabelPlaceholder')}
                      onChange={(e) => setEditLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSaveNodeInspect()
                      }}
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
                      className="btn btn-xs"
                      data-testid="btn-canvas-save-node"
                      disabled={busy}
                      onClick={() => void handleSaveNodeInspect()}
                    >
                      {t('canvasBtnSaveNode')}
                    </button>
                    <button
                      className="btn btn-xs"
                      style={{ marginLeft: 'auto', color: 'var(--red)' }}
                      disabled={busy || drawerNode.id === 'node_export_master'}
                      onClick={() => void handleDeleteNodes([drawerNode.id])}
                    >
                      {t('canvasBtnDelete')}
                    </button>
                  </div>
                </div>

                {linkedShot && (
                  <div className="uxcp-canvas-shot-section">
                    <div className="uxcp-canvas-section-title">
                      <StudioIcon name="clapper" size={12} />
                      {t('uxcpCanvasShotSection')}
                    </div>
                    <ShotInspectorHeader
                      compact
                      shot={linkedShot}
                      hwStatus={hwStatus}
                      busy={busy}
                      lang={activeLang}
                      onPatchShot={async (shotId, patch) => {
                        await onPatchShot?.(shotId, patch)
                      }}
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
                  </div>
                )}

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
                              <b style={{ color: PORT_SEMANTIC_COLORS[ed.port] || '#9ca3af' }}>{ed.port}</b> · {fn?.label || ed.fromNodeId} → {tn?.label || ed.toNodeId}
                            </span>
                            <button
                              className="btn btn-xs"
                              style={{ color: 'var(--red)' }}
                              disabled={busy}
                              onClick={() => void handleDeleteEdge(ed.id)}
                            >
                              ×
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {onOpenMusicStudio && (drawerNode.kind === 'voice' || drawerNode.kind === 'shot') && (
                  <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <StudioIcon name="music" size={12} />
                      {t('musicCanvasVoiceSection')}
                    </div>
                    <button
                      type="button"
                      className="btn"
                      data-testid="canvas-btn-open-music-studio"
                      style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                      onClick={onOpenMusicStudio}
                    >
                      <StudioIcon name="music" size={12} />
                      {t('musicCanvasOpenBtn')}
                    </button>
                  </div>
                )}

                {drawerNode.kind === 'shot' && drawerNode.refId && (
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
                        style={{ minHeight: 54 }}
                        value={voText}
                        placeholder={t('canvasVoDialoguePlaceholder')}
                        onChange={(e) => setVoText(e.target.value)}
                      />
                    </div>
                    <button
                      className="btn"
                      style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                      disabled={busy || !voText.trim()}
                      onClick={() => void onSynthesizeAndLipSync(drawerNode.refId, voText, voSpeaker)}
                    >
                      <StudioIcon name="mic" size={12} />
                      {t('canvasVoSynthesizeBtn')}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('uxcpCanvasEmptySelection')}</div>
            )}

            <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <StudioIcon name="message" size={12} />
                {t('canvasSubtitlesTitle', { count: subtitles.length })}
              </div>
              {subtitles.length === 0 ? (
                <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('canvasSubtitlesEmpty')}</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 200, overflowY: 'auto' }}>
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

      {lightbox && (
        <CanvasMediaLightbox
          title={lightbox.title}
          mediaPath={lightbox.mediaPath}
          mediaType={lightbox.mediaType}
          labels={floatingBarLabels}
          onClose={() => setLightbox(null)}
        />
      )}

      {runReviewRows && (
        <CanvasRunReviewModal
          rows={runReviewRows}
          lang={activeLang}
          onCancel={() => setRunReviewRows(null)}
          onConfirm={(payload) => void handleConfirmRunReview(payload)}
        />
      )}
    </div>
  )
}
