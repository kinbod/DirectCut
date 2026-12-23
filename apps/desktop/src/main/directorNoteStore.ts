// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type {
  DirectorAnnotationShape,
  DirectorAnnotationShapeKind,
  DirectorNote,
  DirectorNoteAnchorKind,
  DirectorNoteInput,
  DirectorNoteStatus,
  DirectorNoteStorageInfo,
  NormalizedRoiBox
} from '../shared/agentCrewTypes'

export interface DirectorNoteStoreOptions {
  env?: NodeJS.ProcessEnv
  /** 测试或自定义覆盖标注 PNG 存放目录；传 'none' 进入纯内存隔离模式 */
  storageDir?: string
}

function isDisabledSentinel(val: string | undefined): boolean {
  const low = String(val || '').trim().toLowerCase()
  return low === 'none' || low === 'disabled' || low === 'off'
}

function resolveDefaultAppDataDir(env: NodeJS.ProcessEnv): string {
  if (process.platform === 'win32') {
    const appData = env.APPDATA?.trim() || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'DirectCut')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'DirectCut')
  }
  const xdg = env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config')
  return join(xdg, 'DirectCut')
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000
}

export function normalizeAnnotationShapes(raw?: DirectorAnnotationShape[]): DirectorAnnotationShape[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const validKinds = new Set<DirectorAnnotationShapeKind>(['rect', 'ellipse', 'arrow'])
  const out: DirectorAnnotationShape[] = []
  for (const item of raw.slice(0, 64)) {
    if (!item || typeof item !== 'object') continue
    const kind: DirectorAnnotationShapeKind = validKinds.has(item.kind) ? item.kind : 'rect'
    const x1 = round4(clamp01(Number(item.x1)))
    const y1 = round4(clamp01(Number(item.y1)))
    const x2 = round4(clamp01(Number(item.x2)))
    const y2 = round4(clamp01(Number(item.y2)))
    const color = typeof item.color === 'string' && item.color.trim() ? item.color.trim().slice(0, 24) : undefined
    out.push({ kind, x1, y1, x2, y2, ...(color ? { color } : {}) })
  }
  return out.length > 0 ? out : undefined
}

export function normalizeRoiBox(raw?: NormalizedRoiBox): NormalizedRoiBox | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const x = clamp01(Number(raw.x))
  const y = clamp01(Number(raw.y))
  const w = clamp01(Number(raw.w))
  const h = clamp01(Number(raw.h))
  if (w <= 0 || h <= 0) return undefined
  return {
    x: round4(x),
    y: round4(y),
    w: round4(Math.min(w, 1 - x)),
    h: round4(Math.min(h, 1 - y))
  }
}

export function computeUnionRoi(shapes?: DirectorAnnotationShape[]): NormalizedRoiBox | undefined {
  if (!shapes || shapes.length === 0) return undefined
  let minX = 1
  let minY = 1
  let maxX = 0
  let maxY = 0
  for (const s of shapes) {
    minX = Math.min(minX, s.x1, s.x2)
    minY = Math.min(minY, s.y1, s.y2)
    maxX = Math.max(maxX, s.x1, s.x2)
    maxY = Math.max(maxY, s.y1, s.y2)
  }
  const w = Math.max(0.005, maxX - minX)
  const h = Math.max(0.005, maxY - minY)
  return {
    x: round4(clamp01(minX)),
    y: round4(clamp01(minY)),
    w: round4(Math.min(w, 1 - clamp01(minX))),
    h: round4(Math.min(h, 1 - clamp01(minY)))
  }
}

function formatTimecode(sec?: number): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0) return '00:00.00'
  const mins = Math.floor(sec / 60)
  const rem = sec - mins * 60
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`
}

function decodeImageDataUrl(dataUrl: string): { ext: string; buf: Buffer } | null {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\r\n]+)$/i.exec(dataUrl.trim())
  if (!m) return null
  const extRaw = m[1].toLowerCase()
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw
  try {
    const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64')
    if (buf.length === 0) return null
    return { ext, buf }
  } catch {
    return null
  }
}

export class DirectorNoteStore {
  private readonly env: NodeJS.ProcessEnv
  private readonly explicitStorageDir?: string
  private customStorageDir = ''
  private notes: DirectorNote[] = []
  private ownedFrameFiles = new Set<string>()
  private seq = 0
  private listeners = new Set<(notes: DirectorNote[]) => void>()

  constructor(opts?: DirectorNoteStoreOptions) {
    this.env = opts?.env ?? process.env
    this.explicitStorageDir = opts?.storageDir
    this.loadPersistedStorageConfig()
  }

  private isIsolated(): boolean {
    if (isDisabledSentinel(this.explicitStorageDir)) return true
    const envDir = this.env.DIRECTCUT_DIRECTOR_NOTES_DIR?.trim()
    if (isDisabledSentinel(envDir)) return true
    if (
      !this.explicitStorageDir &&
      !envDir &&
      (isDisabledSentinel(this.env.DIRECTCUT_CREW_STATE_PATH) ||
        isDisabledSentinel(this.env.DIRECTCUT_TELA_CONFIG_PATH))
    ) {
      return true
    }
    return false
  }

  private getConfigFilePath(): string {
    return join(resolveDefaultAppDataDir(this.env), 'director-notes-config.json')
  }

  private loadPersistedStorageConfig(): void {
    if (this.isIsolated() || this.explicitStorageDir) return
    try {
      const cfgPath = this.getConfigFilePath()
      if (!existsSync(cfgPath)) return
      const parsed = JSON.parse(readFileSync(cfgPath, 'utf-8')) as Record<string, unknown>
      if (typeof parsed.storageDir === 'string' && parsed.storageDir.trim()) {
        this.customStorageDir = resolve(parsed.storageDir.trim())
      }
    } catch {
      // ignore unreadable config
    }
  }

  private persistStorageConfig(): void {
    if (this.isIsolated() || this.explicitStorageDir) return
    try {
      const cfgPath = this.getConfigFilePath()
      mkdirSync(dirname(cfgPath), { recursive: true })
      const tmp = `${cfgPath}.${process.pid}.${Date.now()}.tmp`
      writeFileSync(tmp, `${JSON.stringify({ storageDir: this.customStorageDir }, null, 2)}\n`, 'utf-8')
      renameSync(tmp, cfgPath)
    } catch {
      // ignore best-effort persistence error
    }
  }

  getStorageInfo(): DirectorNoteStorageInfo {
    const defaultDir = join(resolveDefaultAppDataDir(this.env), 'director-notes')
    if (this.isIsolated()) {
      return { dir: '', defaultDir, isCustom: false, isolated: true }
    }
    if (this.explicitStorageDir?.trim()) {
      const d = resolve(this.explicitStorageDir.trim())
      return { dir: d, defaultDir, isCustom: d !== resolve(defaultDir), isolated: false }
    }
    const envDir = this.env.DIRECTCUT_DIRECTOR_NOTES_DIR?.trim()
    if (envDir) {
      const d = resolve(envDir)
      return { dir: d, defaultDir, isCustom: d !== resolve(defaultDir), isolated: false }
    }
    if (this.customStorageDir) {
      return { dir: this.customStorageDir, defaultDir, isCustom: true, isolated: false }
    }
    return { dir: defaultDir, defaultDir, isCustom: false, isolated: false }
  }

  setStorageDir(customDir: string): DirectorNoteStorageInfo {
    const clean = String(customDir || '').trim()
    if (!clean) {
      this.customStorageDir = ''
      this.persistStorageConfig()
      this.emit()
      return this.getStorageInfo()
    }
    const resolvedDir = resolve(clean)
    if (!this.isIsolated()) {
      mkdirSync(resolvedDir, { recursive: true })
    }
    this.customStorageDir = resolvedDir
    this.persistStorageConfig()
    this.emit()
    return this.getStorageInfo()
  }

  private writeAnnotatedFrameIfApplicable(noteId: string, frameDataUrl?: string): string | undefined {
    if (!frameDataUrl) return undefined
    const info = this.getStorageInfo()
    if (info.isolated || !info.dir) return undefined
    const decoded = decodeImageDataUrl(frameDataUrl)
    if (!decoded) return undefined
    try {
      mkdirSync(info.dir, { recursive: true })
      const outPath = join(info.dir, `${noteId}.${decoded.ext}`)
      writeFileSync(outPath, decoded.buf)
      this.ownedFrameFiles.add(outPath)
      return outPath
    } catch {
      return undefined
    }
  }

  private cleanupOwnedFrame(filePath?: string): void {
    if (!filePath || !this.ownedFrameFiles.has(filePath)) return
    this.ownedFrameFiles.delete(filePath)
    try {
      if (existsSync(filePath)) unlinkSync(filePath)
    } catch {
      // ignore cleanup error
    }
  }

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
      .map((n) => ({
        ...n,
        ...(n.annotations ? { annotations: n.annotations.map((a) => ({ ...a })) } : {}),
        ...(n.roi ? { roi: { ...n.roi } } : {})
      }))
  }

  add(input: DirectorNoteInput): DirectorNote {
    const comment = String(input.comment || '').trim()
    if (!comment) throw new Error('comment is required')
    const now = Date.now()
    const validAnchors: DirectorNoteAnchorKind[] = ['timeline_frame', 'shot_card', 'draft_diff']
    const anchorKind: DirectorNoteAnchorKind = validAnchors.includes(input.anchorKind as DirectorNoteAnchorKind)
      ? (input.anchorKind as DirectorNoteAnchorKind)
      : 'timeline_frame'
    const noteId = `note_${++this.seq}_${now.toString(36)}`
    const annotations = normalizeAnnotationShapes(input.annotations)
    const roi = normalizeRoiBox(input.roi) ?? computeUnionRoi(annotations)
    const frameDataUrl = input.frameDataUrl ? String(input.frameDataUrl) : undefined
    const annotatedFramePath = this.writeAnnotatedFrameIfApplicable(noteId, frameDataUrl)

    const note: DirectorNote = {
      noteId,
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
      ...(frameDataUrl ? { frameDataUrl } : {}),
      ...(annotatedFramePath ? { annotatedFramePath } : {}),
      ...(annotations ? { annotations } : {}),
      ...(roi ? { roi } : {}),
      ...(input.deskId ? { deskId: String(input.deskId) } : {}),
      status: 'open',
      createdAt: now,
      updatedAt: now
    }
    this.notes.push(note)
    this.emit()
    return {
      ...note,
      ...(note.annotations ? { annotations: note.annotations.map((a) => ({ ...a })) } : {}),
      ...(note.roi ? { roi: { ...note.roi } } : {})
    }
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
    const [removed] = this.notes.splice(idx, 1)
    this.cleanupOwnedFrame(removed?.annotatedFramePath)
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
    const kept: DirectorNote[] = []
    let removed = 0
    for (const n of this.notes) {
      if (n.status === 'resolved') {
        this.cleanupOwnedFrame(n.annotatedFramePath)
        removed += 1
      } else {
        kept.push(n)
      }
    }
    this.notes = kept
    if (removed > 0) this.emit()
    return removed
  }

  formatDispatchPrompt(notes: DirectorNote[]): string {
    const hasVisual = notes.some((n) => Boolean(n.roi || n.annotatedFramePath))
    const lines = [
      `[Director Review Annotations — ${notes.length} item(s)]`,
      'Address each anchored review note below and call manage_director_notes(action="resolve", note_ids=[...]) when done:'
    ]
    if (hasVisual) {
      lines.push(
        'Visual markup tip: inspect annotated_image PNGs when provided and pass normalized roi=[x,y,w,h] directly to manage_masks / interactive_matte / timeline_generative_edit / set_transform.'
      )
    }
    notes.forEach((n, idx) => {
      const anchors: string[] = [`kind=${n.anchorKind}`, `stage=${n.stage}`]
      if (typeof n.timecodeSec === 'number') {
        anchors.push(`time=${formatTimecode(n.timecodeSec)} (${n.timecodeSec.toFixed(2)}s)`)
      }
      if (n.track) anchors.push(`track=${n.track}`)
      if (n.clipId) anchors.push(`clip=${n.clipId}`)
      if (n.shotId) anchors.push(`shot=${n.shotId}`)
      if (n.takeId) anchors.push(`take=${n.takeId}`)
      if (n.nodeId) anchors.push(`node=${n.nodeId}`)
      if (n.draftToken) anchors.push(`draft=${n.draftToken}`)
      if (n.roi) {
        anchors.push(
          `roi=[${n.roi.x.toFixed(3)},${n.roi.y.toFixed(3)},${n.roi.w.toFixed(3)},${n.roi.h.toFixed(3)}]`
        )
      }
      if (n.annotations && n.annotations.length > 0) {
        const kinds = Array.from(new Set(n.annotations.map((s) => s.kind))).join(',')
        anchors.push(`shapes=${n.annotations.length}[${kinds}]`)
      }
      if (n.annotatedFramePath) {
        anchors.push(`annotated_image="${n.annotatedFramePath}"`)
      }
      lines.push(`${idx + 1}. [${n.noteId}] (${anchors.join(', ')}) => ${n.comment}`)
    })
    return lines.join('\n')
  }
}

let sharedDirectorNoteStore: DirectorNoteStore | null = null

export function getSharedDirectorNoteStore(opts?: DirectorNoteStoreOptions): DirectorNoteStore {
  if (!sharedDirectorNoteStore) {
    sharedDirectorNoteStore = new DirectorNoteStore(opts)
  }
  return sharedDirectorNoteStore
}
