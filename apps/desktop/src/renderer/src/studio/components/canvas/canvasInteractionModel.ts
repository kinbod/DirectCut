// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type { RenderJob, StudioCanvasNode, StudioShot } from '../../studioTypes'
import { explainRenderFailure, type FailureExplainLang } from '../../../../../shared/renderFailureExplainer.ts'
import type { FailureCategory } from '../../../../../shared/spendDeskTypes'

export interface CanvasClipboardSnapshot {
  nodeIds: string[]
  nodes: StudioCanvasNode[]
}

export function createCanvasClipboard(nodes: StudioCanvasNode[], ids?: string[]): CanvasClipboardSnapshot {
  const allowed = new Set(ids || nodes.map((node) => node.id))
  const copied = nodes.filter((node) =>
    allowed.has(node.id) && node.id !== 'node_export_master' && node.id !== 'node_subtitle_track'
  )
  return {
    nodeIds: copied.map((node) => node.id),
    nodes: copied.map((node) => structuredClone(node))
  }
}

export function computeCanvasPasteOffset(nodes: StudioCanvasNode[], target: { x: number; y: number }): { x: number; y: number } {
  if (nodes.length === 0) return { x: 0, y: 0 }
  const minX = Math.min(...nodes.map((node) => node.x))
  const minY = Math.min(...nodes.map((node) => node.y))
  return { x: Math.round(target.x - minX), y: Math.round(target.y - minY) }
}

export function disambiguateMentionLabels(items: ReadonlyArray<{ id: string; label: string }>): Map<string, string> {
  const groups = new Map<string, Array<{ id: string; label: string }>>()
  for (const item of items) {
    const key = item.label.trim().toLocaleLowerCase()
    const group = groups.get(key) || []
    group.push(item)
    groups.set(key, group)
  }
  const result = new Map<string, string>()
  for (const group of groups.values()) {
    if (group.length === 1) {
      result.set(group[0].id, group[0].label)
      continue
    }
    const ordered = [...group].sort((a, b) => a.id.localeCompare(b.id))
    ordered.forEach((item, index) => result.set(item.id, `${item.label} · ${index + 1}`))
  }
  return result
}

export function collectFailedShotJobs(jobs: RenderJob[], shots: StudioShot[]): RenderJob[] {
  const latestByShot = new Map<string, RenderJob>()
  for (const job of jobs) {
    if (job.shotId) latestByShot.set(job.shotId, job)
  }
  const existingShotIds = new Set(shots.map((shot) => shot.id))
  return Array.from(latestByShot.values()).filter((job) => job.status === 'failed' && existingShotIds.has(job.shotId))
}

export interface CanvasFailureGroup {
  category: FailureCategory
  title: string
  explanation: string
  jobs: RenderJob[]
  shotIds: string[]
}

export function groupFailedShotJobs(
  jobs: RenderJob[],
  shots: StudioShot[],
  lang: FailureExplainLang = 'en'
): CanvasFailureGroup[] {
  const groups = new Map<FailureCategory, CanvasFailureGroup>()
  for (const job of collectFailedShotJobs(jobs, shots)) {
    const failure = explainRenderFailure(job.error, lang)
    const existing = groups.get(failure.category)
    if (existing) {
      existing.jobs.push(job)
      existing.shotIds.push(job.shotId)
      continue
    }
    groups.set(failure.category, {
      category: failure.category,
      title: failure.title,
      explanation: failure.explanation,
      jobs: [job],
      shotIds: [job.shotId]
    })
  }
  return Array.from(groups.values())
}
