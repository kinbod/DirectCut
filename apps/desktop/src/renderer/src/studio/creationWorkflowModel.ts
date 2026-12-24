// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type { RenderJob, StudioShot } from './studioTypes'

export type CreationShotState = 'not_generated' | 'ready' | 'queued' | 'running' | 'failed'

export interface CreationWorkflowSummary {
  totalShots: number
  readyShots: number
  compareShots: number
  activeShots: number
  failedShots: number
  selectedShots: number
  selectedReadyShots: number
  selectedCompareShots: number
}

export function getCreationShotState(shot: StudioShot, jobs: RenderJob[]): CreationShotState {
  const related = jobs.filter((job) => job.shotId === shot.id)
  let latestActive: RenderJob | null = null
  for (const job of related) {
    if (job.status === 'running' || job.status === 'queued') latestActive = job
  }
  if (latestActive) return latestActive.status === 'running' ? 'running' : 'queued'
  if (related[related.length - 1]?.status === 'failed') return 'failed'
  return shot.takes.some((take) => Boolean(take.outputPath)) ? 'ready' : 'not_generated'
}

export function summarizeCreationWorkflow(
  shots: StudioShot[],
  jobs: RenderJob[],
  selectedShotIds: readonly string[] = []
): CreationWorkflowSummary {
  const validIds = new Set(shots.map((shot) => shot.id))
  const selected = new Set(selectedShotIds.filter((id) => validIds.has(id)))
  const states = new Map(shots.map((shot) => [shot.id, getCreationShotState(shot, jobs)]))
  const isReady = (shot: StudioShot) => shot.takes.some((take) => Boolean(take.outputPath))
  const canCompare = (shot: StudioShot) => new Set(shot.takes.filter((take) => take.outputPath).map((take) => take.id)).size >= 2
  return {
    totalShots: shots.length,
    readyShots: shots.filter(isReady).length,
    compareShots: shots.filter(canCompare).length,
    activeShots: shots.filter((shot) => ['queued', 'running'].includes(states.get(shot.id) || '')).length,
    failedShots: shots.filter((shot) => states.get(shot.id) === 'failed').length,
    selectedShots: selected.size,
    selectedReadyShots: shots.filter((shot) => selected.has(shot.id) && isReady(shot)).length,
    selectedCompareShots: shots.filter((shot) => selected.has(shot.id) && canCompare(shot)).length
  }
}
