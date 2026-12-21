// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type {
  DirectorNote,
  DirectorNoteAnchorKind,
  DirectorNoteInput,
  DirectorNoteStatus
} from '../shared/agentCrewTypes'

function formatTimecode(sec?: number): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0) return '00:00.00'
  const mins = Math.floor(sec / 60)
  const rem = sec - mins * 60
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`
}

export class DirectorNoteStore {
  private notes: DirectorNote[] = []
  private seq = 0
  private listeners = new Set<(notes: DirectorNote[]) => void>()

  onChange(listener: (notes: DirectorNote[]) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    if (this.listeners.size === 0) return
    const snap = this.list()
    for (const fn of this.listeners) {
      try {
        fn(snap)
      } catch {
        // ignore listener errors
      }
    }
  }

  list(filter?: { deskId?: string; status?: DirectorNoteStatus }): DirectorNote[] {
    return this.notes
      .filter((n) => {
        if (filter?.deskId && n.deskId !== filter.deskId) return false
        if (filter?.status && n.status !== filter.status) return false
        return true
      })
      .map((n) => ({ ...n }))
  }

  add(input: DirectorNoteInput): DirectorNote {
    const comment = String(input.comment || '').trim()
    if (!comment) throw new Error('comment is required')
    const now = Date.now()
    const validAnchors: DirectorNoteAnchorKind[] = ['timeline_frame', 'shot_card', 'draft_diff']
    const anchorKind: DirectorNoteAnchorKind = validAnchors.includes(input.anchorKind as DirectorNoteAnchorKind)
      ? (input.anchorKind as DirectorNoteAnchorKind)
      : 'timeline_frame'
    const note: DirectorNote = {
      noteId: `note_${++this.seq}_${now.toString(36)}`,
      anchorKind,
      stage: String(input.stage || (anchorKind === 'shot_card' ? 'produce' : 'edit')).trim() || 'edit',
      ...(typeof input.timecodeSec === 'number' && Number.isFinite(input.timecodeSec)
        ? { timecodeSec: input.timecodeSec }
        : {}),
      ...(input.clipId ? { clipId: String(input.clipId) } : {}),
      ...(input.track ? { track: String(input.track) } : {}),
      ...(input.shotId ? { shotId: String(input.shotId) } : {}),
      ...(input.takeId ? { takeId: String(input.takeId) } : {}),
      ...(input.nodeId ? { nodeId: String(input.nodeId) } : {}),
      ...(input.draftToken ? { draftToken: String(input.draftToken) } : {}),
      comment,
      ...(input.frameDataUrl ? { frameDataUrl: String(input.frameDataUrl) } : {}),
      ...(input.deskId ? { deskId: String(input.deskId) } : {}),
      status: 'open',
      createdAt: now,
      updatedAt: now
    }
    this.notes.push(note)
    this.emit()
    return { ...note }
  }

  update(
    noteId: string,
    patch: { comment?: string; deskId?: string; status?: DirectorNoteStatus }
  ): DirectorNote {
    const target = this.notes.find((n) => n.noteId === noteId)
    if (!target) throw new Error(`Unknown director note: ${noteId}`)
    if (typeof patch.comment === 'string' && patch.comment.trim()) {
      target.comment = patch.comment.trim()
    }
    if (typeof patch.deskId === 'string') {
      target.deskId = patch.deskId.trim() || undefined
    }
    if (patch.status === 'open' || patch.status === 'dispatched' || patch.status === 'resolved') {
      target.status = patch.status
    }
    target.updatedAt = Date.now()
    this.emit()
    return { ...target }
  }

  remove(noteId: string): boolean {
    const idx = this.notes.findIndex((n) => n.noteId === noteId)
    if (idx < 0) return false
    this.notes.splice(idx, 1)
    this.emit()
    return true
  }

  markDispatched(noteIds?: string[], deskId?: string): DirectorNote[] {
    const idSet = Array.isArray(noteIds) && noteIds.length > 0 ? new Set(noteIds) : null
    const updated: DirectorNote[] = []
    const now = Date.now()
    for (const n of this.notes) {
      const hit = idSet
        ? idSet.has(n.noteId)
        : n.status === 'open' && (!deskId || !n.deskId || n.deskId === deskId)
      if (!hit) continue
      n.status = 'dispatched'
      if (deskId) n.deskId = deskId
      n.updatedAt = now
      updated.push({ ...n })
    }
    if (updated.length > 0) this.emit()
    return updated
  }

  resolve(noteIds?: string[], singleNoteId?: string): DirectorNote[] {
    const idSet = new Set<string>()
    if (singleNoteId) idSet.add(singleNoteId)
    if (Array.isArray(noteIds)) {
      for (const id of noteIds) {
        if (typeof id === 'string' && id.trim()) idSet.add(id.trim())
      }
    }
    const updated: DirectorNote[] = []
    const now = Date.now()
    for (const n of this.notes) {
      const hit = idSet.size > 0 ? idSet.has(n.noteId) : n.status !== 'resolved'
      if (!hit) continue
      n.status = 'resolved'
      n.updatedAt = now
      updated.push({ ...n })
    }
    if (updated.length > 0) this.emit()
    return updated
  }

  clearResolved(): number {
    const before = this.notes.length
    this.notes = this.notes.filter((n) => n.status !== 'resolved')
    const removed = before - this.notes.length
    if (removed > 0) this.emit()
    return removed
  }

  formatDispatchPrompt(notes: DirectorNote[]): string {
    const lines = [
      `[Director Review Annotations — ${notes.length} item(s)]`,
      'Address each anchored review note below and call manage_director_notes(action="resolve", note_ids=[...]) when done:'
    ]
    notes.forEach((n, idx) => {
      const anchors: string[] = [`kind=${n.anchorKind}`, `stage=${n.stage}`]
      if (typeof n.timecodeSec === 'number') anchors.push(`time=${formatTimecode(n.timecodeSec)} (${n.timecodeSec.toFixed(2)}s)`)
      if (n.track) anchors.push(`track=${n.track}`)
      if (n.clipId) anchors.push(`clip=${n.clipId}`)
      if (n.shotId) anchors.push(`shot=${n.shotId}`)
      if (n.takeId) anchors.push(`take=${n.takeId}`)
      if (n.nodeId) anchors.push(`node=${n.nodeId}`)
      if (n.draftToken) anchors.push(`draft=${n.draftToken}`)
      lines.push(`${idx + 1}. [${n.noteId}] (${anchors.join(', ')}) => ${n.comment}`)
    })
    return lines.join('\n')
  }
}

let sharedDirectorNoteStore: DirectorNoteStore | null = null

export function getSharedDirectorNoteStore(): DirectorNoteStore {
  if (!sharedDirectorNoteStore) {
    sharedDirectorNoteStore = new DirectorNoteStore()
  }
  return sharedDirectorNoteStore
}
