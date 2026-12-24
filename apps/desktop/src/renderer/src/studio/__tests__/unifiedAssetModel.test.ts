// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { MediaAsset } from '../../types/project.ts'
import type { StudioAsset, StudioShot } from '../studioTypes.ts'
import {
  buildUnifiedAssetItems,
  countUnifiedAssetTypes,
  filterUnifiedAssetItems,
  type MediaUsageSummary
} from '../unifiedAssetModel.ts'

const media: MediaAsset[] = [
  {
    id: 'M1',
    path: 'E:/footage/Ocean.MP4',
    relativePath: 'footage/Ocean.MP4',
    name: 'Ocean Take',
    kind: 'video',
    duration: 12.5,
    width: 1920,
    height: 1080,
    fps: 25,
    hasAudio: true
  },
  {
    id: 'M2',
    path: 'E:/audio/Theme.wav',
    name: 'Theme',
    kind: 'audio',
    duration: 30,
    width: 0,
    height: 0,
    fps: 0,
    hasAudio: true
  }
]

const references: StudioAsset[] = [
  {
    id: 'R1',
    kind: 'character',
    name: 'Lead Character',
    filePath: 'E:/refs/lead.png',
    prompt: 'Warm cinematic portrait',
    tags: ['hero', 'approved'],
    width: 1024,
    height: 1024,
    duration: 0,
    hasAudio: false
  },
  {
    id: 'R2',
    kind: 'prop',
    name: 'Spaceship',
    filePath: 'E:/refs/ship.glb',
    prompt: '',
    tags: ['GLB'],
    width: 0,
    height: 0,
    duration: 0,
    hasAudio: false
  }
]

const shots = [
  {
    id: 'S1',
    code: 'SC01_SH01',
    title: 'Arrival',
    firstFrameAssetId: 'R1',
    refs: [{ assetId: 'R1', role: 'ref', sizeMode: 'match', strength: 1 }]
  } as StudioShot,
  { id: 'S2', code: 'SC01_SH02', title: 'Departure', refs: [] } as StudioShot
]

const usage: Record<string, MediaUsageSummary> = {
  M1: { count: 3, timelines: ['Main', 'Social Cut'] }
}

function makeItems() {
  return buildUnifiedAssetItems({
    editMediaAssets: media,
    referenceAssets: references,
    shots,
    editMediaThumbs: { M1: 'data:image/png;base64,thumb' },
    editMediaOfflinePaths: new Set(['E:/audio/Theme.wav']),
    editMediaUsage: usage
  })
}

describe('Unified asset read model', () => {
  it('normalizes editing media and reference assets without changing their identities', () => {
    const items = makeItems()
    assert.deepEqual(items.map((item) => item.key), ['edit-media:M1', 'edit-media:M2', 'reference:R1', 'reference:R2'])
    const ocean = items[0]
    assert.equal(ocean.source, 'edit-media')
    assert.equal(ocean.thumb, 'data:image/png;base64,thumb')
    assert.equal(ocean.usageCount, 3)
    assert.deepEqual(ocean.usageLabels, ['Main', 'Social Cut'])
    assert.equal(ocean.fps, 25)
    const theme = items[1]
    assert.equal(theme.offline, true)
    assert.equal(theme.usageCount, 0)
    const lead = items[2]
    assert.equal(lead.source, 'reference')
    assert.equal(lead.type, 'image')
    assert.equal(lead.prompt, 'Warm cinematic portrait')
    assert.equal(items[3].type, '3d')
  })

  it('counts one referencing shot once even when an asset occupies multiple binding slots', () => {
    const lead = makeItems()[2]
    assert.equal(lead.usageCount, 1)
    assert.deepEqual(lead.usageIds, ['S1'])
    assert.deepEqual(lead.usageLabels, ['SC01_SH01 · Arrival'])
  })

  it('filters both sources by type, name, prompt, tag, and path', () => {
    const items = makeItems()
    assert.deepEqual(
      filterUnifiedAssetItems(items, { source: 'all', type: 'video', query: '' }).map((item) => item.id),
      ['M1']
    )
    assert.deepEqual(
      filterUnifiedAssetItems(items, { source: 'reference', type: 'all', query: 'cinematic' }).map((item) => item.id),
      ['R1']
    )
    assert.deepEqual(
      filterUnifiedAssetItems(items, { source: 'all', type: 'all', query: 'APPROVED' }).map((item) => item.id),
      ['R1']
    )
    assert.deepEqual(
      filterUnifiedAssetItems(items, { source: 'all', type: 'all', query: 'theme.wav' }).map((item) => item.id),
      ['M2']
    )
    assert.deepEqual(
      filterUnifiedAssetItems(items, { source: 'edit-media', type: 'all', query: 'hero' }),
      []
    )
  })

  it('provides stable type counts for filter chips', () => {
    assert.deepEqual(countUnifiedAssetTypes(makeItems()), {
      all: 4,
      video: 1,
      audio: 1,
      image: 1,
      '3d': 1,
      refmod: 0,
      reference: 0
    })
  })
})
