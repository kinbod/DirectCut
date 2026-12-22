// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.[a-z0-9]+$/i.test(specifier) &&
      context.parentURL
    ) {
      const baseDir = dirname(fileURLToPath(context.parentURL))
      const tsCandidate = resolve(baseDir, `${specifier}.ts`)
      if (existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true }
      }
    }
    return nextResolve(specifier, context)
  }
})

const { MusicLibraryStore } = await import('../musicLibraryStore')

describe('MusicLibraryStore atomic persistence', () => {
  it('persists drafts & tracks atomically, deduplicates by filePath, and preserves audio on safe delete', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dc-music-lib-test-'))
    const storePath = join(dir, 'music-library.json')
    const dummyWav = join(dir, 'song_a.wav')
    writeFileSync(dummyWav, 'RIFFTEST')

    try {
      const store = new MusicLibraryStore(storePath)
      const initSnap = store.load()
      assert.ok(initSnap.drafts.length >= 1, 'seeds initial songwriter draft when empty')

      const d1 = store.upsertDraft({ title: '海盐晨光', bpm: 108, lyrics: '[副歌]\n海盐味道落在清晨窗台' })
      assert.equal(d1.title, '海盐晨光')
      const d1Updated = store.upsertDraft({ id: d1.id, bpm: 112 })
      assert.equal(d1Updated.bpm, 112)
      assert.equal(d1Updated.title, '海盐晨光')

      const t1 = store.upsertTrack({
        title: '海盐晨光 · Take A',
        filePath: dummyWav,
        engineLabel: 'ACE + YuE2',
        bpm: 112,
        durationSec: 122.3
      })
      const t1Dedup = store.upsertTrack({
        filePath: dummyWav,
        starred: true,
        stems: { vocals: join(dir, 'vocals.wav') }
      })
      assert.equal(t1Dedup.id, t1.id)
      assert.equal(t1Dedup.starred, true)
      assert.ok(t1Dedup.stems?.vocals)

      const reloaded = new MusicLibraryStore(storePath).load()
      assert.equal(reloaded.tracks.length, 1)
      assert.equal(reloaded.tracks[0].starred, true)

      const removed = store.deleteTrack(t1.id, false)
      assert.equal(removed, true)
      assert.equal(existsSync(dummyWav), true, 'safe delete must keep disk audio file')
      assert.equal(store.deleteDraft(d1.id), true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
