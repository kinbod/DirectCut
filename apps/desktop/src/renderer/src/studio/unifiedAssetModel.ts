// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type { MediaAsset } from '../types/project'
import type { StudioAsset, StudioShot } from './studioTypes'

export type UnifiedAssetSource = 'all' | 'reference' | 'edit-media'
export type UnifiedAssetType = 'video' | 'audio' | 'image' | '3d' | 'refmod' | 'reference'

export interface MediaUsageSummary {
  count: number
  timelines: string[]
}

interface UnifiedAssetBase {
  key: string
  id: string
  name: string
  path: string
  relativePath?: string
  type: UnifiedAssetType
  width: number
  height: number
  duration: number
  fps: number
  hasAudio: boolean
  prompt: string
  tags: string[]
  thumb: string
  offline: boolean
  usageCount: number
  usageLabels: string[]
  usageIds: string[]
}

export type UnifiedAssetItem =
  | (UnifiedAssetBase & { source: 'edit-media'; media: MediaAsset })
  | (UnifiedAssetBase & { source: 'reference'; reference: StudioAsset })

export interface UnifiedAssetFilter {
  source: UnifiedAssetSource
  type: 'all' | UnifiedAssetType
  query: string
}

function referenceType(asset: StudioAsset): UnifiedAssetType {
  if (asset.kind === 'refmod') return 'refmod'
  if (asset.kind === 'audio') return 'audio'
  const path = asset.filePath.toLowerCase()
  const tags = asset.tags.map((tag) => tag.toLowerCase())
  if (/\.(glb|gltf)$/i.test(path) || tags.some((tag) => tag === 'glb' || tag === 'gltf' || tag === 'sculta')) {
    return '3d'
  }
  if (/\.(mp4|mov|mkv|webm|avi)$/i.test(path)) return 'video'
  if (/\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(path)) return 'image'
  return 'reference'
}

function referenceUsage(assetId: string, shots: StudioShot[]): Array<{ id: string; label: string }> {
  return shots
    .filter(
      (shot) =>
        shot.firstFrameAssetId === assetId ||
        shot.lastFrameAssetId === assetId ||
        shot.motionVideoAssetId === assetId ||
        shot.refs.some((ref) => ref.assetId === assetId)
    )
    .map((shot) => ({ id: shot.id, label: `${shot.code} · ${shot.title}` }))
}

export function buildUnifiedAssetItems(input: {
  editMediaAssets: MediaAsset[]
  referenceAssets: StudioAsset[]
  shots: StudioShot[]
  editMediaThumbs: Record<string, string>
  editMediaOfflinePaths: Set<string>
  editMediaUsage: Record<string, MediaUsageSummary>
}): UnifiedAssetItem[] {
  const media = input.editMediaAssets.map<UnifiedAssetItem>((asset) => {
    const usage = input.editMediaUsage[asset.id]
    return {
      key: `edit-media:${asset.id}`,
      source: 'edit-media',
      id: asset.id,
      media: asset,
      name: asset.name,
      path: asset.path,
      relativePath: asset.relativePath,
      type: asset.kind,
      width: asset.width || 0,
      height: asset.height || 0,
      duration: asset.duration || 0,
      fps: asset.fps || 0,
      hasAudio: Boolean(asset.hasAudio),
      prompt: '',
      tags: [],
      thumb: input.editMediaThumbs[asset.id] || '',
      offline: input.editMediaOfflinePaths.has(asset.path),
      usageCount: usage?.count || 0,
      usageLabels: usage?.timelines || [],
      usageIds: []
    }
  })
  const references = input.referenceAssets.map<UnifiedAssetItem>((asset) => {
    const usage = referenceUsage(asset.id, input.shots)
    return {
      key: `reference:${asset.id}`,
      source: 'reference',
      id: asset.id,
      reference: asset,
      name: asset.name,
      path: asset.filePath,
      relativePath: asset.relativePath,
      type: referenceType(asset),
      width: asset.width || 0,
      height: asset.height || 0,
      duration: asset.duration || 0,
      fps: 0,
      hasAudio: Boolean(asset.hasAudio),
      prompt: asset.prompt || '',
      tags: asset.tags || [],
      thumb: '',
      offline: false,
      usageCount: usage.length,
      usageLabels: usage.map((entry) => entry.label),
      usageIds: usage.map((entry) => entry.id)
    }
  })
  return [...media, ...references]
}

export function filterUnifiedAssetItems(items: UnifiedAssetItem[], filter: UnifiedAssetFilter): UnifiedAssetItem[] {
  const query = filter.query.trim().toLocaleLowerCase()
  return items.filter((item) => {
    if (filter.source !== 'all' && item.source !== filter.source) return false
    if (filter.type !== 'all' && item.type !== filter.type) return false
    if (!query) return true
    return [item.name, item.path, item.relativePath || '', item.prompt, ...item.tags].some((value) =>
      value.toLocaleLowerCase().includes(query)
    )
  })
}

export function countUnifiedAssetTypes(items: UnifiedAssetItem[]): Record<'all' | UnifiedAssetType, number> {
  const counts: Record<'all' | UnifiedAssetType, number> = {
    all: items.length,
    video: 0,
    audio: 0,
    image: 0,
    '3d': 0,
    refmod: 0,
    reference: 0
  }
  for (const item of items) counts[item.type] += 1
  return counts
}
