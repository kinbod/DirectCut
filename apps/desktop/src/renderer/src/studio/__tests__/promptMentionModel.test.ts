// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  encodePromptReferenceClipboard,
  parsePromptReferenceClipboard,
  parsePromptText,
  promptSegmentsToText,
  type PromptMentionRef
} from '../components/canvas/promptMentionModel.ts'

const hero: PromptMentionRef = {
  refId: 'up_node_hero_asset_hero',
  nodeId: 'node_hero',
  assetId: 'asset_hero',
  label: 'Hero',
  kind: 'image'
}

describe('Prompt mention model', () => {
  it('parses legacy prompt text and preserves plain text around references', () => {
    const segments = parsePromptText(`Wide shot with @[${hero.label}] at dusk`, [hero])
    assert.deepEqual(segments, [
      { type: 'text', text: 'Wide shot with ' },
      { type: 'mention', ref: hero },
      { type: 'text', text: ' at dusk' }
    ])
    assert.equal(promptSegmentsToText(segments), 'Wide shot with @[Hero] at dusk')
  })

  it('does not bind an ambiguous legacy label to an arbitrary reference', () => {
    const other = { ...hero, refId: 'asset_other', nodeId: undefined, assetId: 'asset_other' }
    const segments = parsePromptText('Use @[Hero]', [hero, other])
    assert.deepEqual(segments, [{ type: 'text', text: 'Use @[Hero]' }])
    const disambiguated = parsePromptText('Use @[Hero · 2]', [
      { ...hero, label: 'Hero · 1' },
      { ...other, label: 'Hero · 2' }
    ])
    assert.equal(disambiguated[1].type, 'mention')
    assert.equal(disambiguated[1].type === 'mention' ? disambiguated[1].ref.refId : '', 'asset_other')
  })

  it('restores stable identity from the internal clipboard and refreshes metadata', () => {
    const original = [
      { type: 'text', text: 'Before ' },
      { type: 'mention', ref: hero },
      { type: 'text', text: ' after' }
    ] as const
    const encoded = encodePromptReferenceClipboard(original)
    const current = { ...hero, label: 'Hero renamed', thumbPath: 'renamed.png' }
    const restored = parsePromptReferenceClipboard(encoded, [current])
    assert.equal(restored?.[1].type, 'mention')
    assert.equal(restored?.[1].type === 'mention' ? restored[1].ref.refId : '', hero.refId)
    assert.equal(restored?.[1].type === 'mention' ? restored[1].ref.label : '', 'Hero renamed')
    assert.equal(promptSegmentsToText(restored || []), 'Before @[Hero renamed] after')
  })

  it('keeps a copied reference when it is temporarily absent from available refs', () => {
    const restored = parsePromptReferenceClipboard(encodePromptReferenceClipboard([{ type: 'mention', ref: hero }]), [])
    assert.deepEqual(restored, [{ type: 'mention', ref: hero }])
  })

  it('rejects malformed clipboard payloads and invalid mention fields', () => {
    assert.equal(parsePromptReferenceClipboard('not-json', [hero]), null)
    assert.equal(parsePromptReferenceClipboard('{"version":2,"segments":[]}', [hero]), null)
    assert.equal(parsePromptReferenceClipboard('{"version":1,"segments":[{"type":"mention","ref":{"label":"Hero"}}]}', [hero]), null)
    assert.equal(parsePromptReferenceClipboard('{"version":1,"segments":[{"type":"text","text":7}]}', [hero]), null)
  })
})
