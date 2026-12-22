// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * Atomic JSON store for DirectCut's dedicated Music Studio songbook drafts and generated tracks.
 * Zero Electron top-level imports so pure Node 22 unit tests can exercise it directly.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  createDefaultSeedDraft,
  type MusicLibrarySnapshot,
  type MusicTrackItem,
  type SongDraft
} from '../shared/songwritingEngine'

const COVER_PALETTES: ReadonlyArray<[string, string]> = [
  ['#2a3b35', '#7c5c34'],
  ['#242c44', '#69435c'],
  ['#3a2c22', '#9c6631'],
  ['#1f333d', '#3e6d68'],
  ['#33243b', '#874f3b']
]

export function resolveMusicLibraryPath(overridePath?: string): string {
  if (overridePath && overridePath.trim()) return overridePath.trim()
  const envOverride = (process.env.DIRECTCUT_MUSIC_LIBRARY_PATH || '').trim()
  if (envOverride) return envOverride
  const isolated =
    (process.env.DIRECTCUT_YUE2_CONFIG_PATH || '').trim().toLowerCase() === 'none' ||
    (process.env.DIRECTCUT_TELA_CONFIG_PATH || '').trim().toLowerCase() === 'none'
  if (isolated) {
    return join(tmpdir(), `directcut-music-library-${process.pid}.json`)
  }
  const localAppData = (process.env.LOCALAPPDATA || '').trim()
  if (localAppData) {
    return join(localAppData, 'DirectCut', 'music-library.json')
  }
  return join(homedir(), '.directcut', 'music-library.json')
}

function emptySnapshot(): MusicLibrarySnapshot {
  return {
    version: 1,
    drafts: [createDefaultSeedDraft()],
    tracks: []
  }
}

export class MusicLibraryStore {
  private readonly filePath: string

  constructor(overridePath?: string) {
    this.filePath = resolveMusicLibraryPath(overridePath)
  }

  getPath(): string {
    return this.filePath
  }

  load(): MusicLibrarySnapshot {
    if (!existsSync(this.filePath)) {
      return emptySnapshot()
    }
    try {
      const raw = readFileSync(this.filePath, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<MusicLibrarySnapshot>
      const drafts = Array.isArray(parsed.drafts) ? parsed.drafts : []
      const tracks = Array.isArray(parsed.tracks) ? parsed.tracks : []
      return {
        version: 1,
        drafts: drafts.length > 0 ? drafts : [createDefaultSeedDraft()],
        tracks
      }
    } catch {
      return emptySnapshot()
    }
  }

  private save(snapshot: MusicLibrarySnapshot): void {
    const dir = dirname(this.filePath)
    mkdirSync(dir, { recursive: true })
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
    writeFileSync(tmp, JSON.stringify(snapshot, null, 2), 'utf-8')
    renameSync(tmp, this.filePath)
  }

  upsertDraft(patch: Partial<SongDraft> & { id?: string }): SongDraft {
    const snap = this.load()
    const now = Date.now()
    const id = (patch.id || '').trim() || `draft-${now}-${Math.random().toString(36).slice(2, 6)}`
    const idx = snap.drafts.findIndex((d) => d.id === id)
    const prev = idx >= 0 ? snap.drafts[idx] : createDefaultSeedDraft(now)
    const next: SongDraft = {
      ...prev,
      ...patch,
      id,
      title: typeof patch.title === 'string' && patch.title.trim() ? patch.title.trim() : prev.title,
      styleTags: Array.isArray(patch.styleTags) ? patch.styleTags : prev.styleTags,
      bpm: typeof patch.bpm === 'number' && Number.isFinite(patch.bpm) ? patch.bpm : prev.bpm,
      durationSec:
        typeof patch.durationSec === 'number' && Number.isFinite(patch.durationSec) ? patch.durationSec : prev.durationSec,
      createdAt: idx >= 0 ? prev.createdAt : now,
      updatedAt: now
    }
    if (idx >= 0) snap.drafts[idx] = next
    else snap.drafts.unshift(next)
    if (snap.drafts.length > 80) snap.drafts = snap.drafts.slice(0, 80)
    this.save(snap)
    return next
  }

  deleteDraft(id: string): boolean {
    const snap = this.load()
    const before = snap.drafts.length
    snap.drafts = snap.drafts.filter((d) => d.id !== id)
    if (snap.drafts.length === before) return false
    if (snap.drafts.length === 0) {
      snap.drafts = [createDefaultSeedDraft()]
    }
    this.save(snap)
    return true
  }

  upsertTrack(patch: Partial<MusicTrackItem> & { id?: string; filePath?: string }): MusicTrackItem {
    const snap = this.load()
    const now = Date.now()
    const cleanPath = (patch.filePath || '').trim()
    const existingIdx = snap.tracks.findIndex(
      (t) => (patch.id && t.id === patch.id) || (cleanPath && t.filePath === cleanPath)
    )
    const palette = COVER_PALETTES[snap.tracks.length % COVER_PALETTES.length]
    const prev: MusicTrackItem =
      existingIdx >= 0
        ? snap.tracks[existingIdx]
        : {
            id: (patch.id || '').trim() || `track-${now}-${Math.random().toString(36).slice(2, 6)}`,
            title: patch.title?.trim() || '未命名曲目',
            filePath: cleanPath,
            engineLabel: patch.engineLabel?.trim() || 'ACE + YuE2',
            styleSummary: patch.styleSummary?.trim() || '',
            bpm: patch.bpm ?? 96,
            keySignature: patch.keySignature?.trim() || 'G Major',
            durationSec: patch.durationSec ?? 0,
            sampleRate: patch.sampleRate ?? 48000,
            starred: false,
            coverHueA: palette[0],
            coverHueB: palette[1],
            createdAt: now
          }

    const next: MusicTrackItem = {
      ...prev,
      ...patch,
      id: prev.id,
      filePath: cleanPath || prev.filePath,
      title: typeof patch.title === 'string' && patch.title.trim() ? patch.title.trim() : prev.title,
      stems: patch.stems ? { ...(prev.stems || {}), ...patch.stems } : prev.stems
    }
    if (existingIdx >= 0) snap.tracks[existingIdx] = next
    else snap.tracks.unshift(next)
    if (snap.tracks.length > 200) snap.tracks = snap.tracks.slice(0, 200)
    this.save(snap)
    return next
  }

  deleteTrack(id: string, deleteFile = false): boolean {
    const snap = this.load()
    const target = snap.tracks.find((t) => t.id === id)
    if (!target) return false
    snap.tracks = snap.tracks.filter((t) => t.id !== id)
    this.save(snap)
    if (deleteFile && target.filePath && existsSync(target.filePath)) {
      try {
        unlinkSync(target.filePath)
      } catch {
        // non-fatal disk cleanup failure
      }
    }
    return true
  }
}

let sharedStore: MusicLibraryStore | null = null

export function getMusicLibraryStore(): MusicLibraryStore {
  if (!sharedStore) {
    sharedStore = new MusicLibraryStore()
  }
  return sharedStore
}
