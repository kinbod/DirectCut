// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { Clip } from '../../types/project.ts'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !extname(specifier) &&
      context.parentURL?.startsWith('file:')
    ) {
      const parentDir = dirname(fileURLToPath(context.parentURL))
      const tsCandidate = resolve(parentDir, `${specifier}.ts`)
      if (existsSync(tsCandidate)) return { url: pathToFileURL(tsCandidate).href, shortCircuit: true }
    }
    return nextResolve(specifier, context)
  }
})

const { summarizeEditSelection } = await import('../editSelectionModel.ts')
const { makeDefaultProject } = await import('../../types/project.ts')

function makeClip(id: string, kind: Clip['kind'], speed = 1, trackID = ''): Clip {
  return {
    id,
    trackID,
    kind,
    start: 0,
    duration: 2,
    sourceStart: 0,
    speed,
    fadeIn: 0,
    fadeOut: 0,
    gainDB: 0
  } as Clip
}

describe('Edit selection read model', () => {
  it('summarizes mixed selections and preserves a genuinely common speed', () => {
    const project = makeDefaultProject()
    const videoTrack = project.videoTracks[0].id
    const audioTrack = project.audioTracks[0].id
    project.clips = [
      makeClip('V1', 'video', 1.5, videoTrack),
      makeClip('A1', 'audio', 1.5, audioTrack),
      makeClip('T1', 'text', 1, videoTrack)
    ]
    const summary = summarizeEditSelection(project, new Set(['V1', 'A1', 'T1']))
    assert.deepEqual(summary, {
      count: 3,
      videoCount: 1,
      audioCount: 1,
      otherCount: 1,
      commonSpeed: null,
      canRetimeAll: false
    })
  })

  it('allows batch retime only when every selected clip is playable and unlocked', () => {
    const project = makeDefaultProject()
    const videoTrack = project.videoTracks[0].id
    const audioTrack = project.audioTracks[0].id
    project.clips = [makeClip('V1', 'video', 2, videoTrack), makeClip('A1', 'audio', 2, audioTrack)]
    assert.deepEqual(summarizeEditSelection(project, new Set(['V1', 'A1'])), {
      count: 2,
      videoCount: 1,
      audioCount: 1,
      otherCount: 0,
      commonSpeed: 2,
      canRetimeAll: true
    })
    project.audioTracks[0].locked = true
    assert.equal(summarizeEditSelection(project, new Set(['V1', 'A1'])).canRetimeAll, false)
    project.audioTracks[0].locked = false
    project.clips[1].freeze = true
    assert.equal(summarizeEditSelection(project, new Set(['V1', 'A1'])).canRetimeAll, false)
  })

  it('returns an empty summary for missing or stale selection IDs', () => {
    const project = makeDefaultProject()
    project.clips = [makeClip('V1', 'video')]
    const summary = summarizeEditSelection(project, new Set(['MISSING']))
    assert.equal(summary.count, 0)
    assert.equal(summary.commonSpeed, null)
    assert.equal(summary.canRetimeAll, false)
  })
})
