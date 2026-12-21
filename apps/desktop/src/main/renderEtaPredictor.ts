// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { randomBytes, randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  RenderEtaRequest,
  RenderEtaResult,
  RenderEtaSource,
  RenderTimingSample
} from '../shared/spendDeskTypes'

const MAX_SAMPLES = 200

interface PersistedRenderTiming {
  version: 1
  samples: RenderTimingSample[]
}

function defaultRenderTimingPath(): string {
  const override = process.env.DIRECTCUT_RENDER_TIMING_PATH?.trim()
  if (override) return override
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA?.trim() || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'DirectCut', 'engines', 'render-timing.json')
  }
  const xdg = process.env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config')
  return join(xdg, 'DirectCut', 'engines', 'render-timing.json')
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

function roundSec(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0.1
  return Math.round(val * 10) / 10
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]
  return (sorted[mid - 1] + sorted[mid]) / 2
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length === 1) return sorted[0]
  const idx = (sorted.length - 1) * Math.max(0, Math.min(1, p))
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

function positiveOrFallback(val: number | undefined, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : fallback
}

export function computeWorkUnits(params: {
  megapixels: number
  frames: number
  takes: number
  steps: number
}): number {
  const mp = positiveOrFallback(params.megapixels, 1)
  const frames = positiveOrFallback(params.frames, 1)
  const takes = positiveOrFallback(params.takes, 1)
  const steps = positiveOrFallback(params.steps, 1)
  return Math.max(0.1, mp * frames * takes * steps)
}

export interface RenderEtaPredictorOptions {
  storagePath?: string
}

export class RenderEtaPredictor {
  readonly storagePath: string
  private samples: RenderTimingSample[] = []

  constructor(opts?: RenderEtaPredictorOptions) {
    this.storagePath = opts?.storagePath?.trim() || defaultRenderTimingPath()
    this.loadFromDisk()
  }

  private loadFromDisk(): void {
    if (!existsSync(this.storagePath)) return
    try {
      const raw = JSON.parse(readFileSync(this.storagePath, 'utf8')) as Partial<PersistedRenderTiming>
      if (raw && Array.isArray(raw.samples)) {
        this.samples = raw.samples
          .filter(
            (s) =>
              s &&
              typeof s.wallSec === 'number' &&
              Number.isFinite(s.wallSec) &&
              s.wallSec > 0 &&
              typeof s.workUnits === 'number' &&
              Number.isFinite(s.workUnits) &&
              s.workUnits > 0
          )
          .slice(-MAX_SAMPLES)
      }
    } catch {
      this.samples = []
    }
  }

  private saveToDisk(): void {
    const state: PersistedRenderTiming = {
      version: 1,
      samples: this.samples.slice(-MAX_SAMPLES)
    }
    atomicWriteJson(this.storagePath, state)
  }

  listSamples(): RenderTimingSample[] {
    return this.samples.map((s) => ({ ...s }))
  }

  recordSample(sample: RenderTimingSample): RenderTimingSample {
    if (
      typeof sample.wallSec !== 'number' ||
      !Number.isFinite(sample.wallSec) ||
      sample.wallSec <= 0
    ) {
      throw new Error('RenderTimingSample.wallSec must be a finite positive number')
    }
    if (
      typeof sample.workUnits !== 'number' ||
      !Number.isFinite(sample.workUnits) ||
      sample.workUnits <= 0
    ) {
      throw new Error('RenderTimingSample.workUnits must be a finite positive number')
    }

    const stored: RenderTimingSample = {
      sampleId: sample.sampleId?.trim() || `eta_${randomUUID().replace(/-/g, '').slice(0, 8)}`,
      kind: String(sample.kind || 'video').trim().toLowerCase() || 'video',
      ...(sample.mode ? { mode: String(sample.mode).trim().toLowerCase() } : {}),
      workUnits: sample.workUnits,
      wallSec: sample.wallSec,
      ...(typeof sample.megapixels === 'number' ? { megapixels: sample.megapixels } : {}),
      ...(typeof sample.frames === 'number' ? { frames: sample.frames } : {}),
      ...(typeof sample.takes === 'number' ? { takes: sample.takes } : {}),
      ...(typeof sample.steps === 'number' ? { steps: sample.steps } : {}),
      ...(sample.modelId ? { modelId: String(sample.modelId) } : {}),
      recordedAt:
        typeof sample.recordedAt === 'number' && Number.isFinite(sample.recordedAt)
          ? sample.recordedAt
          : Date.now()
    }

    this.samples.push(stored)
    if (this.samples.length > MAX_SAMPLES) {
      this.samples = this.samples.slice(-MAX_SAMPLES)
    }
    this.saveToDisk()
    return { ...stored }
  }

  estimateEta(req: RenderEtaRequest = {}): RenderEtaResult {
    const kind = String(req.kind || 'video').trim().toLowerCase() || 'video'
    const mode = req.mode ? String(req.mode).trim().toLowerCase() : undefined

    const defaultMp = kind === 'upscale' ? 2.07 : kind === 'image' ? 1.0 : 0.92
    const megapixels =
      typeof req.megapixels === 'number' && Number.isFinite(req.megapixels) && req.megapixels > 0
        ? req.megapixels
        : typeof req.width === 'number' &&
            typeof req.height === 'number' &&
            req.width > 0 &&
            req.height > 0
          ? (req.width * req.height) / 1_000_000
          : defaultMp

    const defaultFrames = kind === 'image' ? 1 : kind === 'upscale' ? 120 : 120
    const frames =
      typeof req.frames === 'number' && Number.isFinite(req.frames) && req.frames > 0
        ? req.frames
        : typeof req.durationSec === 'number' && req.durationSec > 0
          ? Math.max(1, Math.round(req.durationSec * positiveOrFallback(req.fps, 24)))
          : defaultFrames

    const takes = positiveOrFallback(req.takes, 1)
    const defaultSteps = kind === 'upscale' ? 1 : kind === 'image' ? 20 : 24
    const steps = positiveOrFallback(req.steps, defaultSteps)
    const workUnits = computeWorkUnits({ megapixels, frames, takes, steps })

    const exactPool = this.filterSamples(kind, mode)
    const lowBound = 0.75 * workUnits
    const highBound = 1.33 * workUnits
    const exactBucket = exactPool.filter((s) => s.workUnits >= lowBound && s.workUnits <= highBound)

    let estimatedSec: number
    let minSec: number
    let maxSec: number
    let source: RenderEtaSource
    let sampleCount: number

    if (exactBucket.length > 0) {
      const walls = exactBucket.map((s) => s.wallSec)
      estimatedSec = median(walls)
      minSec = exactBucket.length >= 2 ? percentile(walls, 0.25) : estimatedSec * 0.85
      maxSec = exactBucket.length >= 2 ? percentile(walls, 0.75) : estimatedSec * 1.2
      source = 'exact_median'
      sampleCount = exactBucket.length
    } else if (exactPool.length > 0) {
      const scaled = exactPool.map((s) => (s.wallSec / s.workUnits) * workUnits)
      estimatedSec = median(scaled)
      minSec = exactPool.length >= 2 ? percentile(scaled, 0.25) : estimatedSec * 0.75
      maxSec = exactPool.length >= 2 ? percentile(scaled, 0.75) : estimatedSec * 1.3
      source = 'work_scaled'
      sampleCount = exactPool.length
    } else {
      if (kind === 'image') {
        estimatedSec = Math.max(4, takes * steps * 0.6)
      } else if (kind === 'upscale') {
        estimatedSec = Math.max(12, frames * 0.35)
      } else {
        estimatedSec = Math.max(8, workUnits * 0.08)
      }
      minSec = estimatedSec * 0.7
      maxSec = estimatedSec * 1.4
      source = 'reference_fallback'
      sampleCount = 0
    }

    const est = roundSec(estimatedSec)
    const min = roundSec(Math.min(est, minSec))
    const max = roundSec(Math.max(est, maxSec))
    const summary = `~${est}s (${min}s–${max}s, ${source}, n=${sampleCount})`

    return {
      estimatedSec: est,
      minSec: min,
      maxSec: max,
      sampleCount,
      source,
      workUnits: Math.round(workUnits * 100) / 100,
      summary
    }
  }

  private filterSamples(kind: string, mode?: string): RenderTimingSample[] {
    if (this.samples.length === 0) return []
    if (mode) {
      const byKindAndMode = this.samples.filter((s) => s.kind === kind && s.mode === mode)
      if (byKindAndMode.length > 0) return byKindAndMode
    }
    const byKind = this.samples.filter((s) => s.kind === kind)
    if (byKind.length > 0) return byKind
    return this.samples
  }
}

let sharedRenderEtaPredictor: RenderEtaPredictor | null = null

export function getSharedRenderEtaPredictor(): RenderEtaPredictor {
  if (!sharedRenderEtaPredictor) {
    sharedRenderEtaPredictor = new RenderEtaPredictor()
  }
  return sharedRenderEtaPredictor
}

export function resetSharedRenderEtaPredictorForTests(): void {
  sharedRenderEtaPredictor = null
}
