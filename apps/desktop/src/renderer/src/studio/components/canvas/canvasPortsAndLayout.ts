// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type { StudioIconName } from '../../../components/Icons'
import type { StudioAsset, StudioCanvasEdge, StudioCanvasNode, StudioShot } from '../../studioTypes'

export type PortChannel = 'text' | 'image' | 'video' | 'audio'
export type CanvasToolMode = 'select' | 'pan'
export type CanvasAlignMode = 'left' | 'top' | 'center-y' | 'distribute-x'
export type CanvasInputMode = 'auto' | 'mouse' | 'trackpad'
export type CanvasRunScope = 'active_branch' | 'stale_only' | 'all'

export interface QuickSpawnItem {
  id: string
  direction: 'downstream' | 'upstream'
  targetKind: string
  shotMode?: string
  twoStageUpscaler?: string
  port: string
  channel: PortChannel
  icon: StudioIconName
  labelKey: string
  descKey: string
  labelEn: string
  descEn: string
  badge?: string
  sendToTimeline?: boolean
}

export interface MentionCandidate {
  token: string
  nodeId: string
  assetId?: string
  label: string
  kind: string
  thumbPath?: string
  slotIndex?: number
}

export const PORT_CHANNEL_COLORS: Record<PortChannel, string> = {
  text: '#60a5fa',
  image: '#38bdf8',
  video: '#f97316',
  audio: '#10b981'
}

export const PORT_SEMANTIC_COLORS: Record<string, string> = {
  first_frame: '#f97316',
  last_frame: '#fb7185',
  ref: '#38bdf8',
  audio: '#10b981',
  subtitle: '#a855f7',
  motion: '#f59e0b',
  prompt: '#60a5fa',
  flow: '#94a3b8'
}

export const NODE_KIND_COLORS: Record<string, { border: string; badge: string }> = {
  script: { border: '#60a5fa', badge: 'rgba(96, 165, 250, 0.16)' },
  stage3d: { border: '#06b6d4', badge: 'rgba(6, 182, 212, 0.16)' },
  character: { border: '#f97316', badge: 'rgba(249, 115, 22, 0.16)' },
  prop: { border: '#eab308', badge: 'rgba(234, 179, 8, 0.16)' },
  scene: { border: '#38bdf8', badge: 'rgba(56, 189, 248, 0.16)' },
  voice: { border: '#10b981', badge: 'rgba(16, 185, 129, 0.16)' },
  shot: { border: '#ff4a1c', badge: 'rgba(255, 74, 28, 0.18)' },
  subtitle: { border: '#a855f7', badge: 'rgba(168, 85, 247, 0.16)' },
  export: { border: '#22c55e', badge: 'rgba(34, 197, 94, 0.18)' }
}

const DEFAULT_PORT_LABELS_EN: Record<string, string> = {
  first_frame: 'First Frame',
  last_frame: 'Last Frame',
  ref: 'Ref',
  audio: 'Audio',
  subtitle: 'Subtitle',
  motion: 'Motion',
  prompt: 'Prompt',
  flow: 'Flow'
}

export function getPortDisplayLabel(
  port: string,
  _isZh: boolean,
  labels?: Record<string, string>
): string {
  if (labels && labels[port]) return labels[port]
  return DEFAULT_PORT_LABELS_EN[port] || port
}

export function getChannelForPort(port: string, fromKind?: string): PortChannel {
  const p = (port || '').toLowerCase()
  if (p === 'audio' || fromKind === 'voice') return 'audio'
  if (p === 'subtitle' || p === 'prompt' || fromKind === 'script' || fromKind === 'subtitle') {
    return 'text'
  }
  if (p === 'first_frame' || p === 'last_frame' || p === 'ref') return 'image'
  if (p === 'motion') return 'video'
  if (fromKind === 'character' || fromKind === 'prop' || fromKind === 'scene' || fromKind === 'stage3d') {
    return 'image'
  }
  if (fromKind === 'shot' || fromKind === 'export') return 'video'
  return 'text'
}

const ALLOWED_TARGETS: Record<string, Set<string>> = {
  script: new Set(['shot', 'character', 'scene', 'prop', 'voice', 'subtitle']),
  stage3d: new Set(['shot', 'scene']),
  character: new Set(['shot', 'voice', 'export']),
  prop: new Set(['shot', 'export']),
  scene: new Set(['shot', 'export']),
  voice: new Set(['shot', 'subtitle', 'export']),
  shot: new Set(['shot', 'voice', 'subtitle', 'export']),
  subtitle: new Set(['export']),
  export: new Set([])
}

export function canCanvasNodesConnect(fromKind: string, toKind: string): boolean {
  if (!fromKind || !toKind) return true
  const allowed = ALLOWED_TARGETS[fromKind]
  if (!allowed) return toKind !== 'script'
  return allowed.has(toKind)
}

export function inferBestPort(fromKind: string, toKind: string, toShotMode?: string): string {
  const mode = (toShotMode || '').toLowerCase()
  if (fromKind === 'voice') return 'audio'
  if (fromKind === 'subtitle') return 'subtitle'
  if (fromKind === 'script') return toKind === 'shot' ? 'prompt' : 'flow'
  if (fromKind === 'stage3d') return toKind === 'shot' ? 'first_frame' : 'ref'
  if (fromKind === 'character' || fromKind === 'prop') return 'ref'
  if (fromKind === 'scene') {
    if (toKind === 'shot' && (mode === 'i2va' || mode === 'fl2va')) return 'first_frame'
    if (toKind === 'shot' && mode === 'ref2va') return 'ref'
    return toKind === 'shot' ? 'first_frame' : 'ref'
  }
  if (fromKind === 'shot') {
    if (toKind === 'shot' && mode === 'motion2va') return 'motion'
    if (toKind === 'shot' && mode === 'fl2va') return 'last_frame'
    if (toKind === 'subtitle') return 'subtitle'
    if (toKind === 'voice') return 'audio'
    return 'flow'
  }
  return 'flow'
}

export function resolveMediaCardLayout(
  kind: string,
  aspectRatio?: string,
  naturalWidth?: number,
  naturalHeight?: number
): { width: number; stageHeight: number; cardMinHeight: number; cssAspect: string } {
  if (kind === 'script' || kind === 'stage3d' || kind === 'export') {
    return { width: 296, stageHeight: 108, cardMinHeight: 188, cssAspect: '16 / 9' }
  }
  if (kind === 'voice' || kind === 'subtitle') {
    return { width: 264, stageHeight: 68, cardMinHeight: 148, cssAspect: '16 / 9' }
  }

  let ratio = 16 / 9
  let normalized = (aspectRatio || '').trim()

  if (naturalWidth && naturalHeight && naturalWidth > 0 && naturalHeight > 0) {
    ratio = naturalWidth / naturalHeight
    if (!normalized) {
      if (ratio < 0.65) normalized = '9:16'
      else if (ratio < 0.88) normalized = '3:4'
      else if (ratio < 1.15) normalized = '1:1'
      else if (ratio < 1.55) normalized = '4:3'
      else if (ratio > 2.05) normalized = '21:9'
      else normalized = '16:9'
    }
  } else if (normalized.includes(':')) {
    const [wRaw, hRaw] = normalized.split(':')
    const w = Number(wRaw)
    const h = Number(hRaw)
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      ratio = w / h
    }
  }

  if (normalized === '9:16' || ratio < 0.65) {
    return { width: 236, stageHeight: 268, cardMinHeight: 348, cssAspect: '9 / 16' }
  }
  if (normalized === '3:4' || normalized === '2:3' || ratio < 0.88) {
    return { width: 252, stageHeight: 236, cardMinHeight: 316, cssAspect: '3 / 4' }
  }
  if (normalized === '1:1' || ratio < 1.15) {
    return { width: 276, stageHeight: 196, cardMinHeight: 276, cssAspect: '1 / 1' }
  }
  if (normalized === '4:3' || normalized === '3:2' || ratio < 1.55) {
    return { width: 304, stageHeight: 156, cardMinHeight: 236, cssAspect: '4 / 3' }
  }
  if (normalized === '21:9' || ratio > 2.05) {
    return { width: 356, stageHeight: 124, cardMinHeight: 204, cssAspect: '21 / 9' }
  }
  return { width: 328, stageHeight: 144, cardMinHeight: 224, cssAspect: '16 / 9' }
}

export function getQuickSpawnCatalog(
  anchorKind: string,
  direction: 'downstream' | 'upstream',
  anchorShotMode?: string
): QuickSpawnItem[] {
  const mode = (anchorShotMode || '').toLowerCase()
  const items: QuickSpawnItem[] = []

  if (direction === 'downstream') {
    if (anchorKind === 'script') {
      items.push(
        {
          id: 'ds_script_shot',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 't2va',
          port: 'prompt',
          channel: 'text',
          icon: 'clapper',
          labelKey: 'canvasQsShot',
          descKey: 'canvasQsShotDesc',
          labelEn: 'New Shot',
          descEn: 'Generate linked shot from script prompt'
        },
        {
          id: 'ds_script_voice',
          direction: 'downstream',
          targetKind: 'voice',
          port: 'flow',
          channel: 'audio',
          icon: 'mic',
          labelKey: 'canvasQsVoice',
          descKey: 'canvasQsVoiceDesc',
          labelEn: 'Voice Track',
          descEn: 'Add dialogue TTS / voiceover track'
        }
      )
    } else if (anchorKind === 'stage3d') {
      items.push(
        {
          id: 'ds_stage3d_i2v',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'i2va',
          port: 'first_frame',
          channel: 'image',
          icon: 'video',
          labelKey: 'canvasQsI2v',
          descKey: 'canvasQsI2vDesc',
          labelEn: 'Image to Video',
          descEn: 'Animate 3D camera blocking as first frame'
        },
        {
          id: 'ds_stage3d_ref2v',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'ref2va',
          port: 'ref',
          channel: 'image',
          icon: 'layers',
          labelKey: 'canvasQsRef2v',
          descKey: 'canvasQsRef2vDesc',
          labelEn: 'Multi-Ref Video',
          descEn: 'Bind framing guide with consistent cast refs'
        }
      )
    } else if (anchorKind === 'character' || anchorKind === 'prop' || anchorKind === 'scene') {
      items.push(
        {
          id: 'ds_asset_i2v',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'i2va',
          port: 'first_frame',
          channel: 'image',
          icon: 'video',
          labelKey: 'canvasQsI2v',
          descKey: 'canvasQsI2vDesc',
          labelEn: 'Image to Video',
          descEn: 'Start shot directly from this keyframe'
        },
        {
          id: 'ds_asset_fl2v',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'fl2va',
          port: 'first_frame',
          channel: 'image',
          icon: 'film',
          labelKey: 'canvasQsFl2v',
          descKey: 'canvasQsFl2vDesc',
          labelEn: 'First-Last Frame',
          descEn: 'Interpolate motion between two frames'
        },
        {
          id: 'ds_asset_ref2v',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'ref2va',
          port: 'ref',
          channel: 'image',
          icon: 'user',
          labelKey: 'canvasQsRef2v',
          descKey: 'canvasQsRef2vDesc',
          labelEn: 'Ref2VA Shot',
          descEn: 'Lock subject identity across generated video'
        },
        {
          id: 'ds_asset_timeline',
          direction: 'downstream',
          targetKind: 'export',
          port: 'flow',
          channel: 'image',
          icon: 'rocket',
          labelKey: 'canvasQsPushTimeline',
          descKey: 'canvasQsPushTimelineDesc',
          labelEn: 'Push to Timeline',
          descEn: 'Route directly into DirectCut timeline',
          sendToTimeline: true
        }
      )
    } else if (anchorKind === 'voice') {
      items.push(
        {
          id: 'ds_voice_shot',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: mode === 'ref2va' ? 'ref2va' : 'i2va',
          port: 'audio',
          channel: 'audio',
          icon: 'clapper',
          labelKey: 'canvasQsShot',
          descKey: 'canvasQsShotDesc',
          labelEn: 'Lip-Sync Shot',
          descEn: 'Drive character speech with this audio track'
        },
        {
          id: 'ds_voice_timeline',
          direction: 'downstream',
          targetKind: 'export',
          port: 'audio',
          channel: 'audio',
          icon: 'rocket',
          labelKey: 'canvasQsPushTimeline',
          descKey: 'canvasQsPushTimelineDesc',
          labelEn: 'Push to Timeline',
          descEn: 'Send audio track to DirectCut timeline',
          sendToTimeline: true
        }
      )
    } else {
      items.push(
        {
          id: 'ds_shot_extend',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'i2va',
          port: 'flow',
          channel: 'video',
          icon: 'video',
          labelKey: 'canvasQsExtend',
          descKey: 'canvasQsExtendDesc',
          labelEn: 'Continue Shot',
          descEn: 'Chain the next beat with motion continuity'
        },
        {
          id: 'ds_shot_upscale_taomate',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'upscale_only',
          twoStageUpscaler: 'taomate_refvsr',
          port: 'flow',
          channel: 'video',
          icon: 'zoom',
          labelKey: 'canvasQsUpscaleTaomate',
          descKey: 'canvasQsUpscaleTaomateDesc',
          labelEn: 'TaoMate-RefVSR',
          descEn: 'High-fidelity reference video super-resolution',
          badge: 'RefVSR'
        },
        {
          id: 'ds_shot_upscale_seedvr',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'upscale_only',
          twoStageUpscaler: 'seedvr2_7b_lab_1080p',
          port: 'flow',
          channel: 'video',
          icon: 'spark',
          labelKey: 'canvasQsUpscaleSeedvr',
          descKey: 'canvasQsUpscaleSeedvrDesc',
          labelEn: 'SeedVR2 1080p',
          descEn: 'Restore crisp 1080p detail with Lab color fix',
          badge: '1080p'
        },
        {
          id: 'ds_shot_viggle',
          direction: 'downstream',
          targetKind: 'shot',
          shotMode: 'viggle_swap',
          port: 'motion',
          channel: 'video',
          icon: 'motion',
          labelKey: 'canvasQsViggleSwap',
          descKey: 'canvasQsViggleSwapDesc',
          labelEn: 'Motion Swap',
          descEn: 'Replace subject while preserving motion path'
        },
        {
          id: 'ds_shot_timeline',
          direction: 'downstream',
          targetKind: 'export',
          port: 'flow',
          channel: 'video',
          icon: 'rocket',
          labelKey: 'canvasQsPushTimeline',
          descKey: 'canvasQsPushTimelineDesc',
          labelEn: 'Push to Timeline',
          descEn: 'Assemble ready shot inside DirectCut editor',
          sendToTimeline: true
        }
      )
    }
    return items
  }

  // Upstream spawn catalog
  if (anchorKind === 'shot') {
    items.push(
      {
        id: 'us_shot_script',
        direction: 'upstream',
        targetKind: 'script',
        port: 'prompt',
        channel: 'text',
        icon: 'edit',
        labelKey: 'canvasQsScript',
        descKey: 'canvasQsScriptDesc',
        labelEn: 'Script Beat',
        descEn: 'Connect story text or dialogue upstream'
      },
      {
        id: 'us_shot_first',
        direction: 'upstream',
        targetKind: 'scene',
        port: 'first_frame',
        channel: 'image',
        icon: 'landscape',
        labelKey: 'canvasQsFirstFrame',
        descKey: 'canvasQsFirstFrameDesc',
        labelEn: 'First Frame',
        descEn: 'Bind opening keyframe image'
      },
      {
        id: 'us_shot_last',
        direction: 'upstream',
        targetKind: 'scene',
        port: 'last_frame',
        channel: 'image',
        icon: 'image',
        labelKey: 'canvasQsLastFrame',
        descKey: 'canvasQsLastFrameDesc',
        labelEn: 'Last Frame',
        descEn: 'Bind closing frame for FL2VA transition'
      },
      {
        id: 'us_shot_ref',
        direction: 'upstream',
        targetKind: 'character',
        port: 'ref',
        channel: 'image',
        icon: 'user',
        labelKey: 'canvasQsRefImage',
        descKey: 'canvasQsRefImageDesc',
        labelEn: 'Ref Character / Prop',
        descEn: 'Bind identity or product reference image'
      },
      {
        id: 'us_shot_voice',
        direction: 'upstream',
        targetKind: 'voice',
        port: 'audio',
        channel: 'audio',
        icon: 'mic',
        labelKey: 'canvasQsVoice',
        descKey: 'canvasQsVoiceDesc',
        labelEn: 'Voice Audio',
        descEn: 'Attach reference speech for lip-sync'
      },
      {
        id: 'us_shot_stage3d',
        direction: 'upstream',
        targetKind: 'stage3d',
        port: 'first_frame',
        channel: 'image',
        icon: 'cube',
        labelKey: 'canvasQsStage3d',
        descKey: 'canvasQsStage3dDesc',
        labelEn: '3D Stage Camera',
        descEn: 'Feed deterministic spatial blocking'
      }
    )
  } else if (anchorKind === 'export' || anchorKind === 'subtitle') {
    items.push(
      {
        id: 'us_exp_shot',
        direction: 'upstream',
        targetKind: 'shot',
        shotMode: 'i2va',
        port: 'flow',
        channel: 'video',
        icon: 'clapper',
        labelKey: 'canvasQsShot',
        descKey: 'canvasQsShotDesc',
        labelEn: 'Upstream Shot',
        descEn: 'Create a shot feeding into output'
      },
      {
        id: 'us_exp_voice',
        direction: 'upstream',
        targetKind: 'voice',
        port: 'audio',
        channel: 'audio',
        icon: 'mic',
        labelKey: 'canvasQsVoice',
        descKey: 'canvasQsVoiceDesc',
        labelEn: 'Voice Track',
        descEn: 'Attach narration or dialogue audio'
      }
    )
  } else {
    items.push(
      {
        id: 'us_gen_script',
        direction: 'upstream',
        targetKind: 'script',
        port: 'prompt',
        channel: 'text',
        icon: 'edit',
        labelKey: 'canvasQsScript',
        descKey: 'canvasQsScriptDesc',
        labelEn: 'Script Beat',
        descEn: 'Add upstream creative brief'
      },
      {
        id: 'us_gen_ref',
        direction: 'upstream',
        targetKind: 'character',
        port: 'ref',
        channel: 'image',
        icon: 'user',
        labelKey: 'canvasQsRefImage',
        descKey: 'canvasQsRefImageDesc',
        labelEn: 'Ref Image',
        descEn: 'Attach reference character or prop'
      }
    )
  }

  return items
}

export function computeQuickSpawnWorldPos(
  nodes: StudioCanvasNode[],
  anchor: StudioCanvasNode,
  direction: 'downstream' | 'upstream',
  targetWidth: number,
  targetHeight: number
): { x: number; y: number } {
  const gapX = 112
  const aw = anchor.width || 280
  const x = direction === 'downstream' ? Math.round(anchor.x + aw + gapX) : Math.max(24, Math.round(anchor.x - targetWidth - gapX))
  let y = Math.round(anchor.y)

  const overlaps = (cx: number, cy: number): boolean =>
    nodes.some((n) => {
      const nw = n.width || 260
      const nh = n.height || 160
      return cx < n.x + nw + 18 && cx + targetWidth + 18 > n.x && cy < n.y + nh + 18 && cy + targetHeight + 18 > n.y
    })

  let step = 0
  while (overlaps(x, y) && step < 12) {
    step += 1
    y = Math.round(anchor.y + step * (targetHeight + 36))
  }
  return { x: Math.max(24, x), y: Math.max(24, y) }
}

export function computeDropGridPositions(
  origin: { x: number; y: number },
  count: number
): Array<{ x: number; y: number }> {
  if (count <= 0) return []
  const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(count))))
  const stepX = 344
  const stepY = 264
  const out: Array<{ x: number; y: number }> = []
  for (let i = 0; i < count; i += 1) {
    const col = i % cols
    const row = Math.floor(i / cols)
    out.push({
      x: Math.max(24, Math.round(origin.x + col * stepX)),
      y: Math.max(24, Math.round(origin.y + row * stepY))
    })
  }
  return out
}

export function topologicalSortShotIds(
  nodes: StudioCanvasNode[],
  edges: StudioCanvasEdge[],
  filterNodeIds?: Set<string>
): string[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]))
  const targetNodes = nodes.filter((n) => {
    if (n.kind !== 'shot' || !n.refId) return false
    if (filterNodeIds && filterNodeIds.size > 0 && !filterNodeIds.has(n.id)) return false
    return true
  })
  if (targetNodes.length === 0) return []

  const includedIds = new Set(targetNodes.map((n) => n.id))
  const inDegree = new Map<string, number>()
  const adj = new Map<string, string[]>()

  for (const n of targetNodes) {
    inDegree.set(n.id, 0)
    adj.set(n.id, [])
  }

  for (const e of edges) {
    if (includedIds.has(e.fromNodeId) && includedIds.has(e.toNodeId) && e.fromNodeId !== e.toNodeId) {
      adj.get(e.fromNodeId)!.push(e.toNodeId)
      inDegree.set(e.toNodeId, (inDegree.get(e.toNodeId) || 0) + 1)
    }
  }

  const byPosition = (a: string, b: string): number => {
    const na = nodeMap.get(a)
    const nb = nodeMap.get(b)
    if (!na || !nb) return 0
    if (Math.abs(na.x - nb.x) > 40) return na.x - nb.x
    return na.y - nb.y
  }

  const queue = targetNodes
    .filter((n) => (inDegree.get(n.id) || 0) === 0)
    .map((n) => n.id)
    .sort(byPosition)

  const orderedNodeIds: string[] = []
  const visited = new Set<string>()

  while (queue.length > 0) {
    const cur = queue.shift()!
    if (visited.has(cur)) continue
    visited.add(cur)
    orderedNodeIds.push(cur)
    const neighbors = adj.get(cur) || []
    for (const next of neighbors) {
      const nextDeg = (inDegree.get(next) || 0) - 1
      inDegree.set(next, nextDeg)
      if (nextDeg <= 0 && !visited.has(next)) {
        queue.push(next)
        queue.sort(byPosition)
      }
    }
  }

  // Append any remaining nodes in case of a cycle
  const remaining = targetNodes
    .map((n) => n.id)
    .filter((id) => !visited.has(id))
    .sort(byPosition)
  orderedNodeIds.push(...remaining)

  const seenShots = new Set<string>()
  const shotIds: string[] = []
  for (const nid of orderedNodeIds) {
    const shotId = nodeMap.get(nid)?.refId
    if (shotId && !seenShots.has(shotId)) {
      seenShots.add(shotId)
      shotIds.push(shotId)
    }
  }
  return shotIds
}

export function collectUpstreamMentions(
  targetNodeId: string,
  nodes: StudioCanvasNode[],
  edges: StudioCanvasEdge[],
  assets: StudioAsset[]
): MentionCandidate[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]))
  const assetMap = new Map(assets.map((a) => [a.id, a]))

  const incoming = edges.filter((e) => e.toNodeId === targetNodeId)
  const portOrder: Record<string, number> = {
    first_frame: 0,
    last_frame: 1,
    ref: 2,
    motion: 3,
    audio: 4,
    prompt: 5,
    flow: 6,
    subtitle: 7
  }
  incoming.sort((a, b) => (portOrder[a.port] ?? 9) - (portOrder[b.port] ?? 9))

  const seen = new Set<string>()
  const candidates: MentionCandidate[] = []
  let pictureSlot = 0

  for (const edge of incoming) {
    const src = nodeMap.get(edge.fromNodeId)
    if (!src || seen.has(src.id)) continue
    seen.add(src.id)

    const asset = src.refId ? assetMap.get(src.refId) : undefined
    const thumbPath =
      asset?.filePath ||
      (typeof src.data?.filePath === 'string' ? src.data.filePath : undefined) ||
      (typeof src.data?.imagePath === 'string' ? src.data.imagePath : undefined)

    const isVisual =
      src.kind === 'character' ||
      src.kind === 'prop' ||
      src.kind === 'scene' ||
      src.kind === 'stage3d' ||
      edge.port === 'first_frame' ||
      edge.port === 'last_frame' ||
      edge.port === 'ref'

    let slotIndex: number | undefined
    if (isVisual) {
      pictureSlot += 1
      slotIndex = pictureSlot
    }

    const label = asset?.name || src.label || src.id
    candidates.push({
      token: `@[${label}]`,
      nodeId: src.id,
      assetId: asset?.id,
      label,
      kind: src.kind,
      thumbPath,
      slotIndex
    })
  }

  return candidates
}

// ============================================================================
// Canvas v2.5: Engine-Mode Compatibility, Style Presets, Branch & Run Review
// ============================================================================

export const ENGINE_CAPABILITY_MAP: Record<string, string[]> = {
  auto: ['t2va', 'i2va', 'fl2va', 'ref2va', 'motion2va', 'image'],
  h3_fl2va: ['t2va', 'i2va', 'fl2va', 'ref2va'],
  fasth3_omniref: ['t2va', 'i2va', 'fl2va', 'ref2va', 'motion2va'],
  pi_h3_1_5_4step: ['t2va', 'i2va', 'fl2va', 'ref2va', 'motion2va'],
  anyflow2_ref2va: ['ref2va', 'i2va'],
  anyflow2_t2va: ['t2va'],
  pika_h3_flex: ['t2va', 'i2va', 'fl2va', 'ref2va'],
  lightx2v_turbo: ['ref2va', 'i2va'],
  codec_opsd_ref2va: ['ref2va', 'i2va'],
  viggle_swap: ['motion2va', 'ref2va']
}

export function isEngineCompatibleWithMode(engine: string | undefined, mode: string | undefined): boolean {
  const eng = (engine || 'auto').toLowerCase()
  const m = (mode || 't2va').toLowerCase()
  if (eng === 'auto' || m === 'image') return true
  const supported = ENGINE_CAPABILITY_MAP[eng]
  if (!supported) return true
  return supported.includes(m)
}

export function getCompatibleEnginesForMode(mode: string | undefined, allEngines: string[]): string[] {
  return allEngines.filter((eng) => isEngineCompatibleWithMode(eng, mode))
}

export interface DirectorStylePreset {
  id: string
  category: 'camera' | 'lighting' | 'look'
  labelKey: string
  snippet: string
}

export const DIRECTOR_STYLE_PRESETS: DirectorStylePreset[] = [
  {
    id: 'cam_wide_establishing',
    category: 'camera',
    labelKey: 'canvasPresetCamWide',
    snippet: '24mm wide establishing shot with gentle slow dolly-in, crisp spatial depth'
  },
  {
    id: 'cam_medium_ots',
    category: 'camera',
    labelKey: 'canvasPresetCamOts',
    snippet: '50mm natural over-the-shoulder medium framing, steady cinema tripod motion'
  },
  {
    id: 'cam_closeup_portrait',
    category: 'camera',
    labelKey: 'canvasPresetCamCloseup',
    snippet: '85mm portrait close-up with shallow creamy bokeh and subtle breathing micro-motion'
  },
  {
    id: 'light_bright_morning',
    category: 'lighting',
    labelKey: 'canvasPresetLightMorning',
    snippet: 'cheerful sunlit morning daylight, soft diffused bounce fill, airy natural shadows'
  },
  {
    id: 'light_golden_hour',
    category: 'lighting',
    labelKey: 'canvasPresetLightGolden',
    snippet: 'warm golden hour sunlight through open window, gentle rim separation, clean skin tones'
  },
  {
    id: 'light_soft_studio',
    category: 'lighting',
    labelKey: 'canvasPresetLightStudio',
    snippet: 'balanced softbox studio key light, 2:1 gentle contrast ratio, matte velvet skin finish'
  },
  {
    id: 'look_35mm_clean',
    category: 'look',
    labelKey: 'canvasPresetLook35mm',
    snippet: 'clean 35mm cinema optics, soft highlight roll-off, natural true-to-life color palette'
  },
  {
    id: 'look_morandi_fresh',
    category: 'look',
    labelKey: 'canvasPresetLookMorandi',
    snippet: 'fresh low-saturation Morandi film palette, crisp textures, restrained highlight bloom'
  },
  {
    id: 'look_doc_handheld',
    category: 'look',
    labelKey: 'canvasPresetLookDoc',
    snippet: 'authentic documentary aesthetic, organic subtle handheld stability, clear focus pull'
  }
]

export function hasPromptStyleSnippet(prompt: string, snippet: string): boolean {
  return (prompt || '').toLowerCase().includes(snippet.toLowerCase())
}

export function togglePromptStyleSnippet(prompt: string, snippet: string): string {
  const cur = (prompt || '').trim()
  const idx = cur.toLowerCase().indexOf(snippet.toLowerCase())
  if (idx >= 0) {
    const before = cur.slice(0, idx).replace(/[\s,;.]+$/, '')
    const after = cur.slice(idx + snippet.length).replace(/^[\s,;.]+/, '')
    if (!before) return after
    if (!after) return before
    return `${before}, ${after}`
  }
  if (!cur) return snippet
  return `${cur.replace(/[\s,;.]+$/, '')}, ${snippet}`
}

export function analyzeCanvasBranches(
  nodes: StudioCanvasNode[],
  edges: StudioCanvasEdge[]
): { mainShotNodeIds: Set<string>; altBranchNodeIds: Set<string> } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]))
  const altBranchNodeIds = new Set<string>()
  const mainShotNodeIds = new Set<string>()

  // Reverse adjacency to see which nodes feed into node_export_master
  const revAdj = new Map<string, string[]>()
  for (const e of edges) {
    const list = revAdj.get(e.toNodeId) || []
    list.push(e.fromNodeId)
    revAdj.set(e.toNodeId, list)
  }

  const reachableToExport = new Set<string>()
  if (nodeMap.has('node_export_master')) {
    const q: string[] = ['node_export_master']
    reachableToExport.add('node_export_master')
    while (q.length > 0) {
      const cur = q.shift()!
      const parents = revAdj.get(cur) || []
      for (const p of parents) {
        if (!reachableToExport.has(p)) {
          reachableToExport.add(p)
          q.push(p)
        }
      }
    }
  }

  for (const n of nodes) {
    if (n.kind !== 'shot') continue
    const explicitAlt =
      Boolean(n.data?.isAltBranch) ||
      n.data?.branch === 'B' ||
      /\[B\]\s*$/.test(n.label || '')
    if (explicitAlt) {
      altBranchNodeIds.add(n.id)
    } else if (reachableToExport.size === 0 || reachableToExport.has(n.id)) {
      mainShotNodeIds.add(n.id)
    } else {
      altBranchNodeIds.add(n.id)
    }
  }

  // Fallback: if all shot nodes got tagged alt, treat them as main so run works
  if (mainShotNodeIds.size === 0 && altBranchNodeIds.size > 0) {
    for (const id of altBranchNodeIds) {
      const n = nodeMap.get(id)
      if (n && !n.data?.isAltBranch && n.data?.branch !== 'B') {
        mainShotNodeIds.add(id)
        altBranchNodeIds.delete(id)
      }
    }
  }

  return { mainShotNodeIds, altBranchNodeIds }
}

export type CanvasRunBlockReason =
  | 'missing_first_frame'
  | 'missing_refs'
  | 'missing_motion'
  | 'empty_prompt'
  | 'incompatible_engine'

export interface CanvasRunFixOption {
  id: string
  labelKey: string
  patch: Record<string, unknown>
}

export interface CanvasRunReviewRow {
  nodeId: string
  shotId: string
  label: string
  mode: string
  videoEngine: string
  state: 'reuse' | 'run' | 'blocked'
  isStale: boolean
  hasTake: boolean
  blockReason?: CanvasRunBlockReason
  fixes: CanvasRunFixOption[]
}

export function evaluateCanvasRunPlan(
  nodes: StudioCanvasNode[],
  edges: StudioCanvasEdge[],
  shots: StudioShot[],
  targetNodeIds?: Set<string>
): CanvasRunReviewRow[] {
  const shotMap = new Map(shots.map((s) => [s.id, s]))
  const nodeMap = new Map(nodes.map((n) => [n.id, n]))
  const orderedShotIds = topologicalSortShotIds(nodes, edges, targetNodeIds)
  const incomingByNode = new Map<string, StudioCanvasEdge[]>()
  for (const e of edges) {
    const list = incomingByNode.get(e.toNodeId) || []
    list.push(e)
    incomingByNode.set(e.toNodeId, list)
  }

  const rows: CanvasRunReviewRow[] = []
  for (const sid of orderedShotIds) {
    const shot = shotMap.get(sid)
    const node = nodes.find((n) => n.kind === 'shot' && n.refId === sid)
    if (!shot || !node) continue
    const incoming = incomingByNode.get(node.id) || []
    const hasVisualIn = incoming.some((e) => {
      const src = nodeMap.get(e.fromNodeId)
      return e.port === 'first_frame' || e.port === 'ref' || src?.kind === 'character' || src?.kind === 'scene' || src?.kind === 'prop' || src?.kind === 'stage3d'
    })
    const hasMotionIn = incoming.some((e) => e.port === 'motion')

    const mode = (shot.mode || 't2va').toLowerCase()
    const engine = (shot.videoEngine || 'auto').toLowerCase()
    const hasTake = Boolean((shot.takes && shot.takes.length > 0) || node.data?.hasTake)
    const isStale = Boolean(node.data?.stale)

    let blockReason: CanvasRunBlockReason | undefined
    const fixes: CanvasRunFixOption[] = []

    if (!isEngineCompatibleWithMode(engine, mode)) {
      blockReason = 'incompatible_engine'
      fixes.push({
        id: 'fix_engine_auto',
        labelKey: 'canvasReviewFixEngineAuto',
        patch: { videoEngine: 'auto' }
      })
    } else if ((mode === 'i2va' || mode === 'fl2va') && !shot.firstFrameAssetId && !hasVisualIn) {
      blockReason = 'missing_first_frame'
      fixes.push({
        id: 'fix_mode_t2va',
        labelKey: 'canvasReviewFixModeT2va',
        patch: { mode: 't2va' }
      })
    } else if (mode === 'ref2va' && (!shot.refs || shot.refs.length === 0) && !hasVisualIn) {
      blockReason = 'missing_refs'
      fixes.push({
        id: 'fix_mode_t2va',
        labelKey: 'canvasReviewFixModeT2va',
        patch: { mode: 't2va' }
      })
    } else if (mode === 'motion2va' && !shot.motionVideoAssetId && !shot.motionVideoPath && !hasMotionIn) {
      blockReason = 'missing_motion'
      fixes.push({
        id: 'fix_mode_t2va',
        labelKey: 'canvasReviewFixModeT2va',
        patch: { mode: 't2va' }
      })
    } else if (!(shot.prompt || '').trim()) {
      blockReason = 'empty_prompt'
      fixes.push({
        id: 'fix_default_prompt',
        labelKey: 'canvasReviewFixDefaultPrompt',
        patch: {
          prompt: 'Warm sunlit natural daylight cinematic medium shot with crisp focus and smooth steady motion.'
        }
      })
    }

    const state: 'reuse' | 'run' | 'blocked' = blockReason
      ? 'blocked'
      : hasTake && !isStale
        ? 'reuse'
        : 'run'

    rows.push({
      nodeId: node.id,
      shotId: shot.id,
      label: node.label || shot.title || shot.code || shot.id,
      mode,
      videoEngine: engine,
      state,
      isStale,
      hasTake,
      blockReason,
      fixes
    })
  }
  return rows
}
