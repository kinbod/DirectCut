// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getCreationShotState, summarizeCreationWorkflow } from '../creationWorkflowModel.ts'
import type { RenderJob, ShotTake, StudioShot } from '../studioTypes.ts'

function makeTake(id: string, outputPath = `E:/takes/${id}.mp4`): ShotTake {
  return {
    id,
    tier: 'draft',
    outputPath,
    seed: 1,
    width: 960,
    height: 544,
    frames: 56,
    durationSec: 2,
    wallSec: 8,
    peakVramGib: 4,
    hasAudio: true,
    engineSummary: 'fixture',
    createdAt: '2026-12-24T00:00:00.000Z'
  }
}

function makeShot(id: string, takes: ShotTake[] = []): StudioShot {
  return {
    id,
    code: id,
    title: id,
    mode: 'fl2va',
    preferredTier: 'draft',
    prompt: 'A cinematic shot',
    audioPrompt: '',
    width: 960,
    height: 544,
    frames: 56,
    fps: 24,
    steps: 4,
    seed: 1,
    spark: false,
    generateAudio: true,
    refs: [],
    dials: [],
    takes,
    notes: ''
  }
}

function makeJob(shotId: string, status: RenderJob['status']): RenderJob {
  return {
    jobId: `${shotId}-${status}`,
    shotId,
    label: shotId,
    tier: 'draft',
    status,
    outputPath: '',
    logPath: '',
    wallSec: 0,
    error: ''
  }
}

describe('Creation workflow read model', () => {
  it('derives real shot states with active work taking precedence over earlier failures', () => {
    const empty = makeShot('EMPTY')
    const ready = makeShot('READY', [makeTake('T1')])
    assert.equal(getCreationShotState(empty, []), 'not_generated')
    assert.equal(getCreationShotState(ready, []), 'ready')
    assert.equal(getCreationShotState(empty, [makeJob(empty.id, 'queued')]), 'queued')
    assert.equal(getCreationShotState(empty, [makeJob(empty.id, 'failed'), makeJob(empty.id, 'running')]), 'running')
    assert.equal(getCreationShotState(ready, [makeJob(ready.id, 'failed')]), 'failed')
    assert.equal(getCreationShotState(ready, [makeJob(ready.id, 'failed'), makeJob(ready.id, 'completed')]), 'ready')
    assert.equal(getCreationShotState(empty, [makeJob(empty.id, 'failed'), makeJob(empty.id, 'cancelled')]), 'not_generated')
  })

  it('counts only existing media and valid selected shot identities', () => {
    const first = makeShot('S1', [makeTake('T1'), makeTake('T2')])
    const second = makeShot('S2', [makeTake('T3')])
    const third = makeShot('S3')
    const summary = summarizeCreationWorkflow(
      [first, second, third],
      [makeJob('S3', 'queued')],
      ['S1', 'S2', 'MISSING', 'S1']
    )
    assert.deepEqual(summary, {
      totalShots: 3,
      readyShots: 2,
      compareShots: 1,
      activeShots: 1,
      failedShots: 0,
      selectedShots: 2,
      selectedReadyShots: 2,
      selectedCompareShots: 1
    })
  })

  it('does not count empty or duplicate take entries as comparable versions', () => {
    const shot = makeShot('S1', [makeTake('T1'), makeTake('T1'), makeTake('T2', '')])
    const summary = summarizeCreationWorkflow([shot], [], [shot.id])
    assert.equal(summary.readyShots, 1)
    assert.equal(summary.compareShots, 0)
    assert.equal(summary.selectedCompareShots, 0)
  })
})
