// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { clipPlaysSource, type Project } from '../types/project'

export interface EditSelectionSummary {
  count: number
  videoCount: number
  audioCount: number
  otherCount: number
  commonSpeed: number | null
  canRetimeAll: boolean
}

export function summarizeEditSelection(project: Project, selectedClipIds: ReadonlySet<string>): EditSelectionSummary {
  const selected = project.clips.filter((clip) => selectedClipIds.has(clip.id))
  const lockedTracks = new Set(
    [...project.videoTracks, ...project.audioTracks].filter((track) => track.locked).map((track) => track.id)
  )
  const firstSpeed = selected[0]?.speed ?? 1
  return {
    count: selected.length,
    videoCount: selected.filter((clip) => clip.kind === 'video').length,
    audioCount: selected.filter((clip) => clip.kind === 'audio').length,
    otherCount: selected.filter((clip) => clip.kind !== 'video' && clip.kind !== 'audio').length,
    commonSpeed: selected.length > 0 && selected.every((clip) => Math.abs(clip.speed - firstSpeed) < 1e-4) ? firstSpeed : null,
    canRetimeAll:
      selected.length > 1 &&
      selected.every((clip) => clipPlaysSource(clip) && !lockedTracks.has(clip.trackID))
  }
}
