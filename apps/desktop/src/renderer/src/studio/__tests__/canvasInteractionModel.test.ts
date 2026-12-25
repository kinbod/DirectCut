// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { RenderJob, StudioCanvasNode, StudioShot } from '../studioTypes.ts'
import {
  collectFailedShotJobs,
  computeCanvasPasteOffset,
  createCanvasClipboard,
  disambiguateMentionLabels,
  groupFailedShotJobs
} from '../components/canvas/canvasInteractionModel.ts'

function node(id: string, x: number, y: number): StudioCanvasNode {
  return { id, kind: 'shot', refId: '', label: id, x, y, width: 280, height: 180, data: { label: id } }
}

function job(id: string, shotId: string, status: RenderJob['status']): RenderJob {
  return { jobId: id, shotId, label: id, tier: 'draft', status, outputPath: '', logPath: '', wallSec: 0, error: '' }
}

describe('Canvas interaction model', () => {
  it('creates a protected-filtered, deep-cloned clipboard snapshot', () => {
    const nodes = [node('n1', 100, 200), node('node_export_master', 400, 200)]
    const snapshot = createCanvasClipboard(nodes)
    assert.deepEqual(snapshot.nodeIds, ['n1'])
    snapshot.nodes[0].data.label = 'changed'
    assert.equal(nodes[0].data.label, 'n1')
  })

  it('computes paste offset from the whole subgraph bounds', () => {
    const nodes = [node('a', 120, 300), node('b', 500, 140)]
    assert.deepEqual(computeCanvasPasteOffset(nodes, { x: 800, y: 600 }), { x: 680, y: 460 })
    assert.deepEqual(computeCanvasPasteOffset([], { x: 800, y: 600 }), { x: 0, y: 0 })
  })

  it('disambiguates duplicate labels deterministically and preserves unique labels', () => {
    const labels = disambiguateMentionLabels([
      { id: 'b', label: 'Hero' },
      { id: 'a', label: 'hero' },
      { id: 'single', label: 'Scene' }
    ])
    assert.equal(labels.get('a'), 'hero · 1')
    assert.equal(labels.get('b'), 'Hero · 2')
    assert.equal(labels.get('single'), 'Scene')
  })

  it('keeps only the latest failed job for shots that still exist', () => {
    const shots = [{ id: 's1' } as StudioShot, { id: 's2' } as StudioShot]
    const jobs = [
      job('old-s1-failed', 's1', 'failed'),
      job('new-s1-done', 's1', 'completed'),
      job('s2-failed', 's2', 'failed'),
      job('deleted-failed', 'deleted', 'failed')
    ]
    assert.deepEqual(collectFailedShotJobs(jobs, shots).map((item) => item.jobId), ['s2-failed'])
  })

  it('groups only the latest failures through the shared failure explainer', () => {
    const shots = [{ id: 's1' } as StudioShot, { id: 's2' } as StudioShot, { id: 's3' } as StudioShot, { id: 's4' } as StudioShot]
    const jobs = [
      { ...job('s1-oom', 's1', 'failed'), error: 'CUDA out of memory' },
      { ...job('s2-connection', 's2', 'failed'), error: 'ECONNREFUSED 127.0.0.1' },
      { ...job('s3-oom', 's3', 'failed'), error: 'torch.cuda.OutOfMemoryError' },
      { ...job('s4-connection', 's4', 'failed'), error: 'connection refused by worker' },
      { ...job('s2-latest-done', 's2', 'completed'), error: '' }
    ]
    const groups = groupFailedShotJobs(jobs, shots, 'en')
    assert.deepEqual(groups.map((group) => group.category), ['oom_vram', 'port_or_connection'])
    assert.deepEqual(groups[0].shotIds, ['s1', 's3'])
    assert.equal(groups[0].title, 'Out of GPU Memory (VRAM)')
    assert.deepEqual(groups[1].shotIds, ['s4'])
    assert.equal(groups[1].title, 'Connection Failed or Port Unavailable')
  })
})
