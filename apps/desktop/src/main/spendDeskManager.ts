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
import {
  DEFAULT_RATE_CARD,
  DEFAULT_SPEND_POLICY,
  type SpendApproveResult,
  type SpendChargeCategory,
  type SpendCheckDecision,
  type SpendCheckInput,
  type SpendDeskSnapshot,
  type SpendEstimateInput,
  type SpendEstimateResult,
  type SpendLedgerEntry,
  type SpendPendingApproval,
  type SpendPolicy,
  type SpendRateCard
} from '../shared/spendDeskTypes'

const MAX_LEDGER_ENTRIES = 500
const MAX_PENDING_HISTORY = 100
const EPSILON = 1e-9

interface PersistedSpendState {
  version: 1
  dateKey: string
  policy: SpendPolicy
  ledger: SpendLedgerEntry[]
  pendingApprovals: SpendPendingApproval[]
}

function roundUsd(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.round(value * 1_000_000) / 1_000_000
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function defaultSpendingConfigPath(): string {
  const override = process.env.DIRECTCUT_SPENDING_CONFIG_PATH?.trim()
  if (override) return override
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA?.trim() || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'DirectCut', 'engines', 'spending.json')
  }
  const xdg = process.env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config')
  return join(xdg, 'DirectCut', 'engines', 'spending.json')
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

function readPositiveNumber(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val
  if (typeof val === 'string') {
    const parsed = Number(val)
    if (Number.isFinite(parsed) && parsed > 0) return parsed
  }
  return fallback
}

function sanitizeRateCardPartial(raw: unknown): Partial<SpendRateCard> {
  if (!raw || typeof raw !== 'object') return {}
  const src = raw as Record<string, unknown>
  const out: Partial<SpendRateCard> = {}
  for (const key of [
    'imagePerUnitUsd',
    'videoPerSecUsd',
    'ttsPer1kCharsUsd',
    'vlmPerCallUsd'
  ] as const) {
    const val = src[key]
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      out[key] = val
    }
  }
  return out
}

function sanitizePolicy(raw: unknown): SpendPolicy {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const rates: Record<string, Partial<SpendRateCard>> = {}
  if (src.providerRates && typeof src.providerRates === 'object') {
    for (const [k, v] of Object.entries(src.providerRates as Record<string, unknown>)) {
      if (!k.trim()) continue
      rates[k.trim()] = sanitizeRateCardPartial(v)
    }
  }
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SPEND_POLICY.enabled,
    autoApproveWithinBudget:
      typeof src.autoApproveWithinBudget === 'boolean'
        ? src.autoApproveWithinBudget
        : DEFAULT_SPEND_POLICY.autoApproveWithinBudget,
    perStepLimitUsd:
      typeof src.perStepLimitUsd === 'number' && Number.isFinite(src.perStepLimitUsd) && src.perStepLimitUsd >= 0
        ? roundUsd(src.perStepLimitUsd)
        : DEFAULT_SPEND_POLICY.perStepLimitUsd,
    dailyBudgetUsd:
      typeof src.dailyBudgetUsd === 'number' && Number.isFinite(src.dailyBudgetUsd) && src.dailyBudgetUsd >= 0
        ? roundUsd(src.dailyBudgetUsd)
        : DEFAULT_SPEND_POLICY.dailyBudgetUsd,
    providerRates: rates
  }
}

function shortUuid8(): string {
  return randomUUID().replace(/-/g, '').slice(0, 8)
}

function isDryRunOrPlanOnly(args: Record<string, unknown>): boolean {
  if (args.dryRun === true || args.dry_run === true || args.planOnly === true || args.plan_only === true) {
    return true
  }
  const action = typeof args.action === 'string' ? args.action.trim().toLowerCase() : ''
  return action === 'plan' || action === 'status' || action === 'list' || action === 'presets'
}

const IMAGE_TOOLS = new Set([
  'generate_asset_image',
  'edit_image',
  'inpaint_image',
  'render_3d_views'
])

const VIDEO_TOOLS = new Set([
  'render_shot_draft',
  'refine_shot',
  'batch_render_shots',
  'upscale_shot',
  'upscale_media',
  'apply_lip_sync',
  'timeline_generative_edit'
])

const TTS_TOOLS = new Set(['generate_speech'])

function inferCategory(toolName: string): SpendChargeCategory {
  const lower = toolName.trim().toLowerCase()
  if (IMAGE_TOOLS.has(lower) || /image|portrait|poster|keyframe/.test(lower)) return 'image'
  if (VIDEO_TOOLS.has(lower) || /video|shot|lip_sync|lipsync|motion/.test(lower)) return 'video'
  if (TTS_TOOLS.has(lower) || /tts|speech|voice|dubbing/.test(lower)) return 'tts'
  return 'vlm'
}

function isChargeableRemoteProvider(providerKind: string, providerId: string, free?: boolean): boolean {
  if (free === true) return false
  const kind = providerKind.trim().toLowerCase()
  const id = providerId.trim().toLowerCase()
  if (kind === 'ollama_local' || kind === 'local' || kind === 'tela_local') return false
  if (id === 'local' || id === 'tela' || id === 'ollama_local') return false
  if (kind === 'openai_compatible' || kind === 'rest_video_async') return true
  if (kind === 'tela_remote') return true
  return false
}

export interface SpendDeskManagerOptions {
  configPath?: string
  now?: () => Date
}

export class SpendDeskManager {
  readonly configPath: string
  private readonly nowFn: () => Date
  private dateKey: string
  private policy: SpendPolicy
  private ledger: SpendLedgerEntry[] = []
  private pendingApprovals: SpendPendingApproval[] = []
  private changeListeners = new Set<(snap: SpendDeskSnapshot) => void>()
  private needsApprovalCallbacks = new Set<
    (deskId: string | undefined, approval: SpendPendingApproval) => void
  >()

  constructor(opts?: SpendDeskManagerOptions) {
    this.configPath = opts?.configPath?.trim() || defaultSpendingConfigPath()
    this.nowFn = opts?.now ?? (() => new Date())
    this.dateKey = toLocalDateKey(this.nowFn())
    this.policy = sanitizePolicy(DEFAULT_SPEND_POLICY)
    this.loadFromDisk()
    this.rolloverIfDateChanged(false)
  }

  private loadFromDisk(): void {
    if (!existsSync(this.configPath)) return
    try {
      const raw = JSON.parse(readFileSync(this.configPath, 'utf8')) as Partial<PersistedSpendState>
      if (raw && typeof raw === 'object') {
        if (typeof raw.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dateKey)) {
          this.dateKey = raw.dateKey
        }
        this.policy = sanitizePolicy(raw.policy)
        this.ledger = Array.isArray(raw.ledger) ? raw.ledger.slice(-MAX_LEDGER_ENTRIES) : []
        this.pendingApprovals = Array.isArray(raw.pendingApprovals)
          ? raw.pendingApprovals.slice(-MAX_PENDING_HISTORY)
          : []
      }
    } catch {
      // Keep safe defaults if config file is corrupted
    }
  }

  private saveToDisk(): void {
    const state: PersistedSpendState = {
      version: 1,
      dateKey: this.dateKey,
      policy: this.policy,
      ledger: this.ledger.slice(-MAX_LEDGER_ENTRIES),
      pendingApprovals: this.pendingApprovals.slice(-MAX_PENDING_HISTORY)
    }
    atomicWriteJson(this.configPath, state)
  }

  private rolloverIfDateChanged(persistOnChange = true): boolean {
    const todayKey = toLocalDateKey(this.nowFn())
    if (todayKey === this.dateKey) return false
    this.dateKey = todayKey
    if (persistOnChange) {
      this.saveToDisk()
      this.emitChange()
    }
    return true
  }

  private computeSpentTodayUsd(): number {
    let sum = 0
    for (const entry of this.ledger) {
      if (entry.dateKey === this.dateKey) {
        sum += entry.estimatedUsd
      }
    }
    return roundUsd(sum)
  }

  private emitChange(): void {
    if (this.changeListeners.size === 0) return
    const snap = this.buildSnapshotUnlocked()
    for (const fn of this.changeListeners) {
      try {
        fn(snap)
      } catch {
        // ignore subscriber errors
      }
    }
  }

  private emitNeedsApproval(deskId: string | undefined, approval: SpendPendingApproval): void {
    const copy: SpendPendingApproval = { ...approval, estimate: { ...approval.estimate } }
    for (const cb of this.needsApprovalCallbacks) {
      try {
        cb(deskId, copy)
      } catch {
        // ignore callback errors
      }
    }
  }

  private buildSnapshotUnlocked(): SpendDeskSnapshot {
    const spentTodayUsd = this.computeSpentTodayUsd()
    const remainingTodayUsd = roundUsd(Math.max(0, this.policy.dailyBudgetUsd - spentTodayUsd))
    return {
      dateKey: this.dateKey,
      policy: {
        ...this.policy,
        providerRates: Object.fromEntries(
          Object.entries(this.policy.providerRates).map(([k, v]) => [k, { ...v }])
        )
      },
      rateCard: { ...DEFAULT_RATE_CARD },
      spentTodayUsd,
      remainingTodayUsd,
      totalLedgerCount: this.ledger.length,
      recentLedger: this.ledger.slice(-50).map((e) => ({ ...e })),
      pendingApprovals: this.pendingApprovals
        .filter((p) => p.status === 'pending' || p.status === 'approved')
        .map((p) => ({ ...p, estimate: { ...p.estimate } }))
    }
  }

  onChange(listener: (snap: SpendDeskSnapshot) => void): () => void {
    this.changeListeners.add(listener)
    return () => {
      this.changeListeners.delete(listener)
    }
  }

  onNeedsApproval(
    cb: (deskId: string | undefined, approval: SpendPendingApproval) => void
  ): () => void {
    this.needsApprovalCallbacks.add(cb)
    return () => {
      this.needsApprovalCallbacks.delete(cb)
    }
  }

  getSnapshot(): SpendDeskSnapshot {
    this.rolloverIfDateChanged(true)
    return this.buildSnapshotUnlocked()
  }

  listPending(): SpendPendingApproval[] {
    this.rolloverIfDateChanged(true)
    return this.pendingApprovals
      .filter((p) => p.status === 'pending' || p.status === 'approved')
      .map((p) => ({ ...p, estimate: { ...p.estimate } }))
  }

  setPolicy(partial: Partial<SpendPolicy>): SpendDeskSnapshot {
    this.rolloverIfDateChanged(false)
    const mergedRates: Record<string, Partial<SpendRateCard>> = { ...this.policy.providerRates }
    if (partial.providerRates && typeof partial.providerRates === 'object') {
      for (const [providerId, rateOverride] of Object.entries(partial.providerRates)) {
        const key = providerId.trim()
        if (!key) continue
        mergedRates[key] = {
          ...(mergedRates[key] ?? {}),
          ...sanitizeRateCardPartial(rateOverride)
        }
      }
    }
    this.policy = sanitizePolicy({
      ...this.policy,
      ...partial,
      providerRates: mergedRates
    })
    this.saveToDisk()
    this.emitChange()
    return this.buildSnapshotUnlocked()
  }

  resolveRateCard(providerId: string): SpendRateCard {
    const override = this.policy.providerRates[providerId] ?? {}
    return {
      imagePerUnitUsd: override.imagePerUnitUsd ?? DEFAULT_RATE_CARD.imagePerUnitUsd,
      videoPerSecUsd: override.videoPerSecUsd ?? DEFAULT_RATE_CARD.videoPerSecUsd,
      ttsPer1kCharsUsd: override.ttsPer1kCharsUsd ?? DEFAULT_RATE_CARD.ttsPer1kCharsUsd,
      vlmPerCallUsd: override.vlmPerCallUsd ?? DEFAULT_RATE_CARD.vlmPerCallUsd
    }
  }

  estimateCost(input: SpendEstimateInput): SpendEstimateResult {
    const toolName = String(input.toolName || '').trim()
    const providerId = String(input.providerId || 'local').trim() || 'local'
    const providerKind = String(input.providerKind || 'local').trim() || 'local'
    const args = input.args && typeof input.args === 'object' ? input.args : {}
    const rateCardUsed = this.resolveRateCard(providerId)

    if (input.free === true) {
      return {
        estimatedUsd: 0,
        currency: 'USD',
        requiresCharge: false,
        category: 'free',
        reason: 'free_provider_exempt',
        unitsSummary: '0 (free)',
        rateCardUsed,
        providerId,
        providerKind,
        toolName
      }
    }

    if (isDryRunOrPlanOnly(args)) {
      return {
        estimatedUsd: 0,
        currency: 'USD',
        requiresCharge: false,
        category: 'free',
        reason: 'dry_run_or_plan_only',
        unitsSummary: '0 (dry_run)',
        rateCardUsed,
        providerId,
        providerKind,
        toolName
      }
    }

    if (!isChargeableRemoteProvider(providerKind, providerId, input.free)) {
      return {
        estimatedUsd: 0,
        currency: 'USD',
        requiresCharge: false,
        category: 'free',
        reason: 'local_tool_exempt',
        unitsSummary: '0 (local)',
        rateCardUsed,
        providerId,
        providerKind,
        toolName
      }
    }

    const category = inferCategory(toolName)
    let estimatedUsd = 0
    let unitsSummary = ''

    if (category === 'image') {
      const count = Math.max(
        1,
        Math.round(readPositiveNumber(args.count ?? args.n ?? args.candidates ?? args.numImages, 1))
      )
      estimatedUsd = roundUsd(rateCardUsed.imagePerUnitUsd * count)
      unitsSummary = `${count} image(s) @ $${rateCardUsed.imagePerUnitUsd}`
    } else if (category === 'video') {
      const durationSec = readPositiveNumber(
        args.durationSec ?? args.duration_sec ?? args.duration ?? args.seconds,
        5
      )
      const candidates = Math.max(
        1,
        Math.round(readPositiveNumber(args.candidates ?? args.takes ?? args.count ?? args.n, 1))
      )
      const shotsCount =
        toolName === 'batch_render_shots' && Array.isArray(args.shots) && args.shots.length > 0
          ? args.shots.length
          : 1
      estimatedUsd = roundUsd(rateCardUsed.videoPerSecUsd * durationSec * candidates * shotsCount)
      unitsSummary = `${shotsCount > 1 ? `${shotsCount} shots x ` : ''}${durationSec}s x ${candidates} take(s) @ $${rateCardUsed.videoPerSecUsd}/s`
    } else if (category === 'tts') {
      const text =
        typeof args.text === 'string'
          ? args.text
          : typeof args.script === 'string'
            ? args.script
            : typeof args.content === 'string'
              ? args.content
              : ''
      const chars = text.length > 0 ? text.length : Math.round(readPositiveNumber(args.chars ?? args.charCount, 200))
      estimatedUsd = roundUsd(rateCardUsed.ttsPer1kCharsUsd * (chars / 1000))
      unitsSummary = `${chars} chars @ $${rateCardUsed.ttsPer1kCharsUsd}/1k`
    } else {
      estimatedUsd = roundUsd(rateCardUsed.vlmPerCallUsd)
      unitsSummary = `1 call @ $${rateCardUsed.vlmPerCallUsd}`
    }

    return {
      estimatedUsd,
      currency: 'USD',
      requiresCharge: estimatedUsd > 0,
      category,
      reason: 'remote_provider_billable',
      unitsSummary,
      rateCardUsed,
      providerId,
      providerKind,
      toolName
    }
  }

  checkAndReserve(input: SpendCheckInput): SpendCheckDecision {
    this.rolloverIfDateChanged(true)
    const estimate = this.estimateCost(input)
    const spentBefore = this.computeSpentTodayUsd()
    const remainingBefore = roundUsd(Math.max(0, this.policy.dailyBudgetUsd - spentBefore))

    if (!estimate.requiresCharge || !this.policy.enabled) {
      return {
        allowed: true,
        estimate,
        spentTodayUsd: spentBefore,
        remainingTodayUsd: remainingBefore
      }
    }

    const token = typeof input.approvalToken === 'string' ? input.approvalToken.trim() : ''
    if (token) {
      const matched = this.pendingApprovals.find(
        (p) => p.status === 'approved' && p.approvalToken === token
      )
      if (matched) {
        matched.status = 'consumed'
        matched.approvalToken = undefined
        matched.resolvedAt = this.nowFn().getTime()
        const entry = this.appendLedgerEntry({
          deskId: input.deskId ?? matched.deskId,
          estimate,
          mode: 'approved_token',
          approvalId: matched.approvalId,
          note: matched.note
        })
        this.saveToDisk()
        this.emitChange()
        const spentAfter = this.computeSpentTodayUsd()
        return {
          allowed: true,
          approvedByToken: true,
          ledgerEntry: entry,
          estimate,
          spentTodayUsd: spentAfter,
          remainingTodayUsd: roundUsd(Math.max(0, this.policy.dailyBudgetUsd - spentAfter))
        }
      }
    }

    const withinStepLimit = estimate.estimatedUsd <= this.policy.perStepLimitUsd + EPSILON
    const withinDailyLimit =
      spentBefore + estimate.estimatedUsd <= this.policy.dailyBudgetUsd + EPSILON

    if (this.policy.autoApproveWithinBudget && withinStepLimit && withinDailyLimit) {
      const entry = this.appendLedgerEntry({
        deskId: input.deskId,
        estimate,
        mode: 'auto_budget'
      })
      this.saveToDisk()
      this.emitChange()
      const spentAfter = this.computeSpentTodayUsd()
      return {
        allowed: true,
        autoApproved: true,
        ledgerEntry: entry,
        estimate,
        spentTodayUsd: spentAfter,
        remainingTodayUsd: roundUsd(Math.max(0, this.policy.dailyBudgetUsd - spentAfter))
      }
    }

    const approval: SpendPendingApproval = {
      approvalId: `spd_${shortUuid8()}`,
      createdAt: this.nowFn().getTime(),
      ...(input.deskId ? { deskId: input.deskId } : {}),
      providerId: estimate.providerId,
      providerKind: estimate.providerKind,
      toolName: estimate.toolName,
      estimate,
      spentTodayUsd: spentBefore,
      dailyBudgetUsd: this.policy.dailyBudgetUsd,
      status: 'pending'
    }
    this.pendingApprovals.push(approval)
    if (this.pendingApprovals.length > MAX_PENDING_HISTORY) {
      this.pendingApprovals = this.pendingApprovals.slice(-MAX_PENDING_HISTORY)
    }
    this.saveToDisk()
    this.emitChange()
    this.emitNeedsApproval(input.deskId, approval)

    const reasonText = this.policy.autoApproveWithinBudget
      ? !withinStepLimit
        ? `Estimated $${estimate.estimatedUsd.toFixed(4)} exceeds per-step limit $${this.policy.perStepLimitUsd.toFixed(2)}`
        : `Estimated $${estimate.estimatedUsd.toFixed(4)} would exceed daily budget $${this.policy.dailyBudgetUsd.toFixed(2)} (spent $${spentBefore.toFixed(4)})`
      : `Confirmation required for estimated $${estimate.estimatedUsd.toFixed(4)} (${estimate.toolName})`

    return {
      allowed: false,
      code: 'SPEND_CONFIRMATION_REQUIRED',
      approval: { ...approval, estimate: { ...approval.estimate } },
      estimate,
      spentTodayUsd: spentBefore,
      remainingTodayUsd: remainingBefore,
      message: reasonText
    }
  }

  private appendLedgerEntry(params: {
    deskId?: string
    estimate: SpendEstimateResult
    mode: 'approved_token' | 'auto_budget'
    approvalId?: string
    note?: string
  }): SpendLedgerEntry {
    const entry: SpendLedgerEntry = {
      entryId: `led_${shortUuid8()}`,
      timestamp: this.nowFn().getTime(),
      dateKey: this.dateKey,
      ...(params.deskId ? { deskId: params.deskId } : {}),
      providerId: params.estimate.providerId,
      providerKind: params.estimate.providerKind,
      toolName: params.estimate.toolName,
      category: params.estimate.category,
      unitsSummary: params.estimate.unitsSummary,
      estimatedUsd: params.estimate.estimatedUsd,
      mode: params.mode,
      ...(params.approvalId ? { approvalId: params.approvalId } : {}),
      ...(params.note ? { note: params.note } : {})
    }
    this.ledger.push(entry)
    if (this.ledger.length > MAX_LEDGER_ENTRIES) {
      this.ledger = this.ledger.slice(-MAX_LEDGER_ENTRIES)
    }
    return entry
  }

  approveSpend(approvalId: string, note?: string): SpendApproveResult {
    this.rolloverIfDateChanged(true)
    const id = String(approvalId || '').trim()
    const target = this.pendingApprovals.find((p) => p.approvalId === id)
    if (!target) {
      return { ok: false, error: `Unknown spend approval: ${id}` }
    }
    if (target.status !== 'pending') {
      return { ok: false, error: `Spend approval ${id} is already ${target.status}` }
    }
    const approvalToken = `tok_${shortUuid8()}${randomBytes(4).toString('hex')}`
    target.status = 'approved'
    target.approvalToken = approvalToken
    target.resolvedAt = this.nowFn().getTime()
    if (typeof note === 'string' && note.trim()) {
      target.note = note.trim()
    }
    this.saveToDisk()
    this.emitChange()
    return {
      ok: true,
      approval: { ...target, estimate: { ...target.estimate } },
      approvalToken
    }
  }

  rejectSpend(approvalId: string, note?: string): { ok: boolean; error?: string; approval?: SpendPendingApproval } {
    this.rolloverIfDateChanged(true)
    const id = String(approvalId || '').trim()
    const target = this.pendingApprovals.find((p) => p.approvalId === id)
    if (!target) {
      return { ok: false, error: `Unknown spend approval: ${id}` }
    }
    if (target.status !== 'pending' && target.status !== 'approved') {
      return { ok: false, error: `Spend approval ${id} is already ${target.status}` }
    }
    target.status = 'rejected'
    target.approvalToken = undefined
    target.resolvedAt = this.nowFn().getTime()
    if (typeof note === 'string' && note.trim()) {
      target.note = note.trim()
    }
    this.saveToDisk()
    this.emitChange()
    return {
      ok: true,
      approval: { ...target, estimate: { ...target.estimate } }
    }
  }
}

let sharedSpendDeskManager: SpendDeskManager | null = null

export function getSharedSpendDeskManager(): SpendDeskManager {
  if (!sharedSpendDeskManager) {
    sharedSpendDeskManager = new SpendDeskManager()
  }
  return sharedSpendDeskManager
}

export function resetSharedSpendDeskManagerForTests(): void {
  sharedSpendDeskManager = null
}
