// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  OvernightBatchRecord,
  OvernightBatchStatus,
  OvernightDailiesReport,
  OvernightDailiesWinner,
  OvernightHuntManagerOptions,
  OvernightStartBatchInput,
  OvernightVariantExecutor,
  OvernightVariantItem,
  PowerSaveAdapter,
  PowerSaveMode
} from '../shared/overnightSizzleTypes'

const DEFAULT_MAX_BATCHES = 100
const PERSIST_VERSION = 1

interface PersistedOvernightState {
  version: number
  batches: OvernightBatchRecord[]
}

interface ElectronPowerSaveBlockerLike {
  start: (type: PowerSaveMode) => number
  stop: (id: number) => void
  isStarted?: (id: number) => boolean
}

function defaultOvernightStatePath(): string {
  const override = process.env.DIRECTCUT_OVERNIGHT_STATE_PATH?.trim()
  if (override) return override
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA?.trim() || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'DirectCut', 'engines', 'overnight-batches.json')
  }
  const xdg = process.env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config')
  return join(xdg, 'DirectCut', 'engines', 'overnight-batches.json')
}

function atomicWriteJson(filePath: string, data: unknown): void {
  const dir = dirname(filePath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  const tmpPath = `${filePath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  const payload = JSON.stringify(data, null, 2)
  try {
    writeFileSync(tmpPath, payload, 'utf8')
    renameSync(tmpPath, filePath)
  } catch (err) {
    try {
      if (existsSync(tmpPath)) unlinkSync(tmpPath)
    } catch {
      // ignore cleanup error
    }
    throw err
  }
}

function createLazyElectronPowerSaveAdapter(): PowerSaveAdapter {
  let cachedBlocker: ElectronPowerSaveBlockerLike | null | undefined
  let fallbackSeq = 0
  const fallbackActive = new Set<number>()

  const resolveBlocker = (): ElectronPowerSaveBlockerLike | null => {
    if (cachedBlocker !== undefined) return cachedBlocker
    try {
      const req = createRequire(import.meta.url)
      const electronMod = req('electron') as { powerSaveBlocker?: ElectronPowerSaveBlockerLike } | null
      if (
        electronMod &&
        electronMod.powerSaveBlocker &&
        typeof electronMod.powerSaveBlocker.start === 'function' &&
        typeof electronMod.powerSaveBlocker.stop === 'function'
      ) {
        cachedBlocker = electronMod.powerSaveBlocker
      } else {
        cachedBlocker = null
      }
    } catch {
      cachedBlocker = null
    }
    return cachedBlocker
  }

  return {
    start(type: PowerSaveMode): number {
      const blocker = resolveBlocker()
      if (blocker) {
        return blocker.start(type)
      }
      const id = ++fallbackSeq
      fallbackActive.add(id)
      return id
    },
    stop(id: number): void {
      const blocker = resolveBlocker()
      if (blocker) {
        if (typeof blocker.isStarted === 'function') {
          if (blocker.isStarted(id)) {
            blocker.stop(id)
          }
          return
        }
        blocker.stop(id)
        return
      }
      fallbackActive.delete(id)
    },
    isStarted(id: number): boolean {
      const blocker = resolveBlocker()
      if (blocker && typeof blocker.isStarted === 'function') {
        return blocker.isStarted(id)
      }
      return fallbackActive.has(id)
    }
  }
}

function cloneVariant(v: OvernightVariantItem): OvernightVariantItem {
  return {
    ...v,
    ...(v.params ? { params: { ...v.params } } : {})
  }
}

function cloneReport(r?: OvernightDailiesReport): OvernightDailiesReport | undefined {
  if (!r) return undefined
  return {
    ...r,
    winners: r.winners.map((w) => ({ ...w }))
  }
}

function cloneBatch(b: OvernightBatchRecord): OvernightBatchRecord {
  return {
    ...b,
    variants: b.variants.map(cloneVariant),
    ...(b.dailiesReport ? { dailiesReport: cloneReport(b.dailiesReport) } : {})
  }
}

function computeProgress(completed: number, failed: number, cancelled: number, total: number): number {
  if (total <= 0) return 100
  const done = completed + failed + cancelled
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)))
}

function recountVariants(batch: OvernightBatchRecord): void {
  let completed = 0
  let failed = 0
  let cancelled = 0
  for (const v of batch.variants) {
    if (v.status === 'completed' || v.status === 'skipped') completed += 1
    else if (v.status === 'failed') failed += 1
    else if (v.status === 'cancelled') cancelled += 1
  }
  batch.totalCount = batch.variants.length
  batch.completedCount = completed
  batch.failedCount = failed
  batch.cancelledCount = cancelled
  batch.progress = computeProgress(completed, failed, cancelled, batch.totalCount)
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { name?: string; code?: string; message?: string }
  return (
    e.name === 'AbortError' ||
    e.code === 'ABORT_ERR' ||
    e.code === 'OVERNIGHT_CANCELLED' ||
    (typeof e.message === 'string' && e.message.includes('OVERNIGHT_CANCELLED'))
  )
}

interface ActiveBatchRuntime {
  controller: AbortController
  sleepTokenReleased: boolean
  holdsSleepBlocker: boolean
  promise: Promise<void>
}

export class OvernightHuntManager {
  private readonly powerSaveAdapter: PowerSaveAdapter
  private readonly statePath: string
  private readonly maxBatches: number
  private readonly nowFn: () => number
  private readonly defaultExecutor?: OvernightVariantExecutor
  private readonly batches = new Map<string, OvernightBatchRecord>()
  private readonly runtimes = new Map<string, ActiveBatchRuntime>()
  private readonly listeners = new Set<(batch: OvernightBatchRecord) => void>()
  private activeBlockerId: number | null = null
  private sleepHolders = new Set<string>()
  private seq = 0

  constructor(options?: OvernightHuntManagerOptions) {
    this.powerSaveAdapter = options?.powerSaveAdapter ?? createLazyElectronPowerSaveAdapter()
    this.statePath = options?.statePath?.trim() || defaultOvernightStatePath()
    this.maxBatches =
      typeof options?.maxBatches === 'number' && options.maxBatches >= 1
        ? Math.floor(options.maxBatches)
        : DEFAULT_MAX_BATCHES
    this.nowFn = options?.nowFn ?? (() => Date.now())
    this.defaultExecutor = options?.defaultExecutor
    this.loadFromDisk()
  }

  private loadFromDisk(): void {
    if (!existsSync(this.statePath)) return
    try {
      const raw = readFileSync(this.statePath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<PersistedOvernightState> | null
      if (!parsed || !Array.isArray(parsed.batches)) return
      for (const item of parsed.batches) {
        if (!item || typeof item !== 'object' || typeof item.batchId !== 'string') continue
        const normalized: OvernightBatchRecord = {
          ...item,
          variants: Array.isArray(item.variants) ? item.variants.map(cloneVariant) : []
        }
        recountVariants(normalized)
        this.batches.set(normalized.batchId, normalized)
      }
      this.pruneOldBatches()
    } catch {
      // Corrupt state file should not crash startup; start clean
    }
  }

  private persist(): void {
    this.pruneOldBatches()
    const list = Array.from(this.batches.values()).sort((a, b) => a.createdAt - b.createdAt)
    const state: PersistedOvernightState = {
      version: PERSIST_VERSION,
      batches: list
    }
    atomicWriteJson(this.statePath, state)
  }

  private pruneOldBatches(): void {
    if (this.batches.size <= this.maxBatches) return
    const sorted = Array.from(this.batches.values()).sort((a, b) => a.createdAt - b.createdAt)
    for (const item of sorted) {
      if (this.batches.size <= this.maxBatches) break
      if (this.runtimes.has(item.batchId)) continue
      this.batches.delete(item.batchId)
    }
  }

  private emit(batch: OvernightBatchRecord): void {
    if (this.listeners.size === 0) return
    const snap = cloneBatch(batch)
    for (const listener of this.listeners) {
      try {
        listener(snap)
      } catch {
        // ignore subscriber errors
      }
    }
  }

  onChange(listener: (batch: OvernightBatchRecord) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  isSleepBlockerActive(): boolean {
    if (this.activeBlockerId === null) return false
    if (typeof this.powerSaveAdapter.isStarted === 'function') {
      try {
        return this.powerSaveAdapter.isStarted(this.activeBlockerId)
      } catch {
        return false
      }
    }
    return true
  }

  private acquireSleepBlocker(batchId: string): void {
    if (this.sleepHolders.has(batchId)) return
    this.sleepHolders.add(batchId)
    if (this.activeBlockerId === null) {
      this.activeBlockerId = this.powerSaveAdapter.start('prevent-app-suspension')
    }
  }

  private releaseSleepBlocker(batchId: string): void {
    this.sleepHolders.delete(batchId)
    if (this.sleepHolders.size === 0) {
      this.forceStopBlockerIdempotent()
    }
  }

  private forceStopBlockerIdempotent(): void {
    const id = this.activeBlockerId
    if (id === null) return
    this.activeBlockerId = null
    this.sleepHolders.clear()
    try {
      this.powerSaveAdapter.stop(id)
    } catch {
      // ensure stop errors never break cleanup
    }
  }

  startBatch(
    input: OvernightStartBatchInput,
    executor?: OvernightVariantExecutor
  ): OvernightBatchRecord {
    const title = String(input.title || '').trim()
    if (!title) {
      throw new Error('Overnight batch title is required')
    }
    if (!Array.isArray(input.variants) || input.variants.length === 0) {
      throw new Error('Overnight batch requires at least one variant')
    }

    const now = this.nowFn()
    const batchId =
      typeof input.batchId === 'string' && input.batchId.trim()
        ? input.batchId.trim()
        : `overnight_${now.toString(36)}_${++this.seq}_${randomBytes(3).toString('hex')}`

    if (this.batches.has(batchId)) {
      throw new Error(`Overnight batch already exists: ${batchId}`)
    }

    const dryRun = input.dryRun === true
    const preventSleep = input.preventSleep !== false
    const stopOnError = input.stopOnError === true

    const variants: OvernightVariantItem[] = input.variants.map((v, idx) => ({
      variantId:
        typeof v.variantId === 'string' && v.variantId.trim()
          ? v.variantId.trim()
          : `${batchId}_v${String(idx + 1).padStart(3, '0')}`,
      label: String(v.label || `Variant ${idx + 1}`).trim(),
      ...(typeof v.seed === 'number' && Number.isFinite(v.seed) ? { seed: v.seed } : {}),
      ...(typeof v.prompt === 'string' ? { prompt: v.prompt } : {}),
      ...(typeof v.shotId === 'string' ? { shotId: v.shotId } : {}),
      ...(v.params && typeof v.params === 'object' ? { params: { ...v.params } } : {}),
      status: 'pending'
    }))

    const batch: OvernightBatchRecord = {
      batchId,
      title,
      status: 'running',
      dryRun,
      preventSleep,
      createdAt: now,
      startedAt: now,
      updatedAt: now,
      totalCount: variants.length,
      completedCount: 0,
      failedCount: 0,
      cancelledCount: 0,
      progress: 0,
      variants
    }

    this.batches.set(batchId, batch)

    if (preventSleep) {
      this.acquireSleepBlocker(batchId)
    }

    const controller = new AbortController()
    const runtime: ActiveBatchRuntime = {
      controller,
      sleepTokenReleased: !preventSleep,
      holdsSleepBlocker: preventSleep,
      promise: Promise.resolve()
    }
    this.runtimes.set(batchId, runtime)

    this.persist()
    this.emit(batch)

    const resolvedExecutor = executor ?? this.defaultExecutor
    runtime.promise = this.runBatchQueue(batch, runtime, resolvedExecutor, stopOnError)

    return cloneBatch(batch)
  }

  private async runBatchQueue(
    batch: OvernightBatchRecord,
    runtime: ActiveBatchRuntime,
    executor: OvernightVariantExecutor | undefined,
    stopOnError: boolean
  ): Promise<void> {
    let fatalError: string | undefined
    try {
      for (let i = 0; i < batch.variants.length; i += 1) {
        const variant = batch.variants[i]
        if (runtime.controller.signal.aborted) {
          variant.status = 'cancelled'
          variant.finishedAt = this.nowFn()
          continue
        }

        variant.status = 'running'
        variant.startedAt = this.nowFn()
        batch.currentVariantId = variant.variantId
        batch.updatedAt = variant.startedAt
        this.persist()
        this.emit(batch)

        try {
          if (executor) {
            const res = await executor(cloneVariant(variant), {
              batchId: batch.batchId,
              dryRun: batch.dryRun,
              index: i,
              total: batch.variants.length,
              signal: runtime.controller.signal
            })
            if (runtime.controller.signal.aborted) {
              variant.status = 'cancelled'
              variant.finishedAt = this.nowFn()
              continue
            }
            variant.status = 'completed'
            variant.finishedAt = this.nowFn()
            if (res && typeof res === 'object') {
              if (typeof res.outputPath === 'string') variant.outputPath = res.outputPath
              if (typeof res.durationSec === 'number' && Number.isFinite(res.durationSec)) {
                variant.durationSec = res.durationSec
              }
              if (typeof res.score === 'number' && Number.isFinite(res.score)) {
                variant.score = res.score
              }
            }
          } else if (batch.dryRun) {
            await Promise.resolve()
            if (runtime.controller.signal.aborted) {
              variant.status = 'cancelled'
              variant.finishedAt = this.nowFn()
              continue
            }
            variant.status = 'completed'
            variant.finishedAt = this.nowFn()
            variant.durationSec = 0
          } else {
            throw new Error('No overnight variant executor configured')
          }
        } catch (err) {
          if (runtime.controller.signal.aborted || isAbortError(err)) {
            variant.status = 'cancelled'
            variant.finishedAt = this.nowFn()
          } else {
            const msg = err instanceof Error ? err.message : String(err)
            variant.status = 'failed'
            variant.error = msg
            variant.finishedAt = this.nowFn()
            if (stopOnError) {
              fatalError = msg
              for (let j = i + 1; j < batch.variants.length; j += 1) {
                if (batch.variants[j].status === 'pending') {
                  batch.variants[j].status = 'skipped'
                  batch.variants[j].finishedAt = this.nowFn()
                }
              }
              break
            }
          }
        } finally {
          recountVariants(batch)
          batch.updatedAt = this.nowFn()
          this.persist()
          this.emit(batch)
        }
      }

      if (runtime.controller.signal.aborted) {
        this.markRemainingCancelled(batch)
        batch.status = 'cancelled'
      } else if (fatalError) {
        batch.status = 'failed'
        batch.error = fatalError
      } else if (batch.failedCount > 0 && batch.completedCount === 0) {
        batch.status = 'failed'
        const firstErr = batch.variants.find((v) => v.status === 'failed' && v.error)?.error
        batch.error = firstErr || 'All overnight variants failed'
      } else {
        batch.status = 'completed'
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      batch.status = runtime.controller.signal.aborted ? 'cancelled' : 'failed'
      if (!runtime.controller.signal.aborted) {
        batch.error = msg
      }
    } finally {
      batch.currentVariantId = undefined
      recountVariants(batch)
      const finishedAt = this.nowFn()
      batch.finishedAt = batch.finishedAt ?? finishedAt
      batch.updatedAt = finishedAt
      if (runtime.holdsSleepBlocker && !runtime.sleepTokenReleased) {
        runtime.sleepTokenReleased = true
        this.releaseSleepBlocker(batch.batchId)
      }
      this.runtimes.delete(batch.batchId)
      try {
        this.persist()
      } catch {
        // avoid throwing out of background finally
      }
      this.emit(batch)
    }
  }

  private markRemainingCancelled(batch: OvernightBatchRecord): void {
    const now = this.nowFn()
    for (const v of batch.variants) {
      if (v.status === 'pending' || v.status === 'running') {
        v.status = 'cancelled'
        v.finishedAt = v.finishedAt ?? now
      }
    }
    recountVariants(batch)
  }

  cancelBatch(batchId: string): OvernightBatchRecord | null {
    const batch = this.batches.get(batchId)
    if (!batch) return null

    if (
      batch.status === 'completed' ||
      batch.status === 'failed' ||
      batch.status === 'cancelled'
    ) {
      return cloneBatch(batch)
    }

    const runtime = this.runtimes.get(batchId)
    if (runtime) {
      if (!runtime.controller.signal.aborted) {
        runtime.controller.abort(new Error('OVERNIGHT_CANCELLED'))
      }
      if (runtime.holdsSleepBlocker && !runtime.sleepTokenReleased) {
        runtime.sleepTokenReleased = true
        this.releaseSleepBlocker(batchId)
      }
    }

    this.markRemainingCancelled(batch)
    batch.status = 'cancelled'
    batch.currentVariantId = undefined
    const now = this.nowFn()
    batch.finishedAt = now
    batch.updatedAt = now
    this.persist()
    this.emit(batch)
    return cloneBatch(batch)
  }

  async waitForBatch(batchId: string): Promise<OvernightBatchRecord | null> {
    const runtime = this.runtimes.get(batchId)
    if (runtime) {
      await runtime.promise
    }
    return this.getStatus(batchId)
  }

  getStatus(batchId?: string): OvernightBatchRecord | null {
    if (batchId) {
      const found = this.batches.get(batchId)
      return found ? cloneBatch(found) : null
    }
    const all = Array.from(this.batches.values()).sort((a, b) => b.createdAt - a.createdAt)
    const active = all.find((b) => b.status === 'running' || b.status === 'queued')
    return active ? cloneBatch(active) : all[0] ? cloneBatch(all[0]) : null
  }

  listBatches(filter?: { status?: OvernightBatchStatus; limit?: number }): OvernightBatchRecord[] {
    let items = Array.from(this.batches.values())
    if (filter?.status) {
      items = items.filter((b) => b.status === filter.status)
    }
    items.sort((a, b) => b.createdAt - a.createdAt)
    if (typeof filter?.limit === 'number' && filter.limit > 0) {
      items = items.slice(0, Math.floor(filter.limit))
    }
    return items.map(cloneBatch)
  }

  recordDailiesReport(
    batchId: string,
    input?: {
      winners?: OvernightDailiesWinner[]
      notes?: string
      summary?: string
      generatedAt?: number
    }
  ): OvernightDailiesReport {
    const batch = this.batches.get(batchId)
    if (!batch) {
      throw new Error(`Unknown overnight batch: ${batchId}`)
    }
    recountVariants(batch)
    const generatedAt = input?.generatedAt ?? this.nowFn()
    const elapsedMs = Math.max(0, (batch.finishedAt ?? generatedAt) - (batch.startedAt ?? batch.createdAt))

    let winners: OvernightDailiesWinner[]
    if (Array.isArray(input?.winners)) {
      winners = input.winners.map((w) => ({ ...w }))
    } else {
      winners = batch.variants
        .filter((v) => v.status === 'completed')
        .sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity))
        .slice(0, 3)
        .map((v) => ({
          variantId: v.variantId,
          label: v.label,
          ...(v.shotId ? { shotId: v.shotId } : {}),
          ...(typeof v.score === 'number' ? { score: v.score } : {}),
          ...(v.outputPath ? { outputPath: v.outputPath } : {})
        }))
    }

    const report: OvernightDailiesReport = {
      batchId: batch.batchId,
      generatedAt,
      totalVariants: batch.totalCount,
      completedCount: batch.completedCount,
      failedCount: batch.failedCount,
      cancelledCount: batch.cancelledCount,
      elapsedMs,
      winners,
      ...(typeof input?.notes === 'string' ? { notes: input.notes } : {}),
      ...(typeof input?.summary === 'string' ? { summary: input.summary } : {})
    }

    batch.dailiesReport = report
    batch.updatedAt = generatedAt
    this.persist()
    this.emit(batch)
    return cloneReport(report)!
  }

  dispose(): void {
    const activeIds = Array.from(this.runtimes.keys())
    for (const batchId of activeIds) {
      try {
        this.cancelBatch(batchId)
      } catch {
        // continue releasing all resources
      }
    }
    this.forceStopBlockerIdempotent()
    this.runtimes.clear()
  }
}

let sharedOvernightHuntManager: OvernightHuntManager | null = null

export function getSharedOvernightHuntManager(): OvernightHuntManager {
  if (!sharedOvernightHuntManager) {
    sharedOvernightHuntManager = new OvernightHuntManager()
  }
  return sharedOvernightHuntManager
}
