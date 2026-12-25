// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  buildClipboardImageNodes,
  clipboardImageExtension,
  clipboardImageFileName,
  normalizeClipboardImagePath,
  sha256ClipboardDataUrl
} from '../components/canvas/clipboardImageModel.ts'

describe('Canvas clipboard image model', () => {
  it('accepts only supported clipboard image formats', () => {
    assert.equal(clipboardImageExtension('image/png', 'capture.bin'), 'png')
    assert.equal(clipboardImageExtension('image/jpeg', 'capture'), 'jpg')
    assert.equal(clipboardImageExtension('', 'photo.webp'), 'webp')
    assert.equal(clipboardImageExtension('image/gif', 'capture.gif'), null)
    assert.equal(clipboardImageExtension('text/plain', 'notes.txt'), null)
  })

  it('normalizes Windows paths for asset reuse', () => {
    assert.equal(normalizeClipboardImagePath('C:\\Media\\Hero.PNG'), 'c:/media/hero.png')
    assert.equal(normalizeClipboardImagePath('C:/Media/Hero.PNG'), 'c:/media/hero.png')
    assert.equal(normalizeClipboardImagePath('\\\\Server\\Media\\Hero.PNG'), '//server/media/hero.png')
  })

  it('derives deterministic file names from the PNG content hash', async () => {
    const bytes = Buffer.from('directcut-clipboard-fixture')
    const dataUrl = `data:image/png;base64,${bytes.toString('base64')}`
    const hash = await sha256ClipboardDataUrl(dataUrl)
    assert.equal(hash, createHash('sha256').update(bytes).digest('hex'))
    assert.equal(clipboardImageFileName(hash, 'png'), `clipboard_${hash}.png`)
    await assert.rejects(() => sha256ClipboardDataUrl('data:text/plain;base64,AAAA'), /Invalid clipboard image data URL/)
    assert.throws(() => clipboardImageFileName('bad', 'png'), /Invalid clipboard image hash/)
  })

  it('creates one horizontal node per image and preserves aspect ratios', () => {
    const nodes = buildClipboardImageNodes([
      { assetId: 'asset_wide', filePath: 'wide.png', label: 'Wide', naturalWidth: 1600, naturalHeight: 900 },
      { assetId: 'asset_tall', filePath: 'tall.png', label: 'Tall', naturalWidth: 900, naturalHeight: 1600 }
    ], { x: 100, y: 120 }, 'operation')
    assert.deepEqual(nodes.map((node) => node.id), ['node_scene_clipboard_operation_0', 'node_scene_clipboard_operation_1'])
    assert.equal(nodes[0].width, 328)
    assert.equal(nodes[1].width, 236)
    assert.equal(nodes[1].x, nodes[0].x + nodes[0].width + 32)
    assert.equal(nodes[1].y, nodes[0].y)
    assert.equal(nodes[1].data.width, 900)
    assert.equal(nodes[1].data.height, 1600)
  })
})
