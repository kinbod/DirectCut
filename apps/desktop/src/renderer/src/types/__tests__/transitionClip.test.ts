// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cloneClipDeep,
  defaultColorGrade,
  defaultTextStyle,
  resolveOverlapsInProject,
  type Clip,
  type Project
} from '../project.ts'

function makeTestProject(): Project {
  const v1 = 'v1-track'
  const a1 = 'a1-track'
  const s1: Clip = {
    id: 'solid-1',
    trackID: v1,
    kind: 'solid',
    start: 0,
    duration: 2,
    sourceStart: 0,
    speed: 1,
    fadeIn: 0,
    fadeOut: 0,
    gainDB: 0,
    color: { r: 0.9, g: 0.1, b: 0.1, a: 1 },
    text: defaultTextStyle('')
  }
  const s2: Clip = {
    id: 'solid-2',
    trackID: v1,
    kind: 'solid',
    start: 2,
    duration: 2,
    sourceStart: 0,
    speed: 1,
    fadeIn: 0,
    fadeOut: 0,
    gainDB: 0,
    color: { r: 0.1, g: 0.3, b: 0.9, a: 1 },
    text: defaultTextStyle('')
  }
  const tr: Clip = {
    id: 'tr-1',
    trackID: v1,
    kind: 'transition',
    start: 1.5,
    duration: 1,
    sourceStart: 0,
    speed: 1,
    fadeIn: 0,
    fadeOut: 0,
    gainDB: 0,
    color: { r: 0.96, g: 0.62, b: 0.05, a: 1 },
    text: defaultTextStyle(''),
    transitionClip: { kind: 'wipe', intensity: 1.2 }
  }
  return {
    width: 1920,
    height: 1080,
    fps: 30,
    settingsLocked: false,
    videoTracks: [{ id: v1, kind: 'video', hidden: false, muted: false, gainDB: 0, solo: false, locked: false, duckDB: -12 }],
    audioTracks: [{ id: a1, kind: 'audio', hidden: false, muted: false, gainDB: 0, solo: false, locked: false, duckDB: -12 }],
    clips: [s1, s2, tr],
    assets: [],
    captionFixes: undefined
  }
}

test('resolveOverlapsInProject preserves both transition clip and underlying media clips on the same track', () => {
  const proj = makeTestProject()
  const afterTrMove = resolveOverlapsInProject(proj, new Set(['tr-1']))
  assert.equal(afterTrMove.clips.length, 3)
  assert.equal(afterTrMove.clips.find((c) => c.id === 'solid-1')?.duration, 2)
  assert.equal(afterTrMove.clips.find((c) => c.id === 'solid-2')?.duration, 2)
  assert.equal(afterTrMove.clips.find((c) => c.id === 'tr-1')?.duration, 1)

  const afterSolidAdjust = resolveOverlapsInProject(afterTrMove, new Set(['solid-1']))
  assert.equal(afterSolidAdjust.clips.length, 3)
  assert.equal(afterSolidAdjust.clips.find((c) => c.id === 'tr-1')?.start, 1.5)
  assert.deepEqual(defaultColorGrade().off, false)
})

test('cloneClipDeep deeply clones transitionClip metadata', () => {
  const proj = makeTestProject()
  const tr = proj.clips.find((c) => c.id === 'tr-1')!
  const cloned = cloneClipDeep(tr)
  assert.deepEqual(cloned.transitionClip, { kind: 'wipe', intensity: 1.2 })
  cloned.transitionClip!.intensity = 0.5
  assert.equal(tr.transitionClip!.intensity, 1.2)
})
