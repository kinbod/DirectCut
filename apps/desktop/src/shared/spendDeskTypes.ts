// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

export interface SpendRateCard {
  imagePerUnitUsd: number
  videoPerSecUsd: number
  ttsPer1kCharsUsd: number
  vlmPerCallUsd: number
}

export const DEFAULT_RATE_CARD: SpendRateCard = {
  imagePerUnitUsd: 0.04,
  videoPerSecUsd: 0.15,
  ttsPer1kCharsUsd: 0.015,
  vlmPerCallUsd: 0.01
}

export interface SpendPolicy {
  enabled: boolean
  autoApproveWithinBudget: boolean
  perStepLimitUsd: number
  dailyBudgetUsd: number
  providerRates: Record<string, Partial<SpendRateCard>>
}

export const DEFAULT_SPEND_POLICY: SpendPolicy = {
  enabled: true,
  autoApproveWithinBudget: false,
  perStepLimitUsd: 0.5,
  dailyBudgetUsd: 5.0,
  providerRates: {}
}

export type SpendChargeCategory = 'free' | 'image' | 'video' | 'tts' | 'vlm'

export interface SpendEstimateInput {
  providerId?: string
  providerKind?: string
  free?: boolean
  toolName: string
  args?: Record<string, unknown>
}

export interface SpendEstimateResult {
  estimatedUsd: number
  currency: 'USD'
  requiresCharge: boolean
  category: SpendChargeCategory
  reason: string
  unitsSummary: string
  rateCardUsed: SpendRateCard
  providerId: string
  providerKind: string
  toolName: string
}

export interface SpendLedgerEntry {
  entryId: string
  timestamp: number
  dateKey: string
  deskId?: string
  providerId: string
  providerKind: string
  toolName: string
  category: SpendChargeCategory
  unitsSummary: string
  estimatedUsd: number
  mode: 'approved_token' | 'auto_budget'
  approvalId?: string
  note?: string
}

export type SpendApprovalStatus = 'pending' | 'approved' | 'rejected' | 'consumed'

export interface SpendPendingApproval {
  approvalId: string
  createdAt: number
  resolvedAt?: number
  deskId?: string
  providerId: string
  providerKind: string
  toolName: string
  estimate: SpendEstimateResult
  spentTodayUsd: number
  dailyBudgetUsd: number
  status: SpendApprovalStatus
  approvalToken?: string
  note?: string
}

export interface SpendCheckInput extends SpendEstimateInput {
  deskId?: string
  approvalToken?: string
}

export interface SpendCheckDecision {
  allowed: boolean
  code?: 'SPEND_CONFIRMATION_REQUIRED'
  approvedByToken?: boolean
  autoApproved?: boolean
  approval?: SpendPendingApproval
  ledgerEntry?: SpendLedgerEntry
  estimate: SpendEstimateResult
  spentTodayUsd: number
  remainingTodayUsd: number
  message?: string
}

export interface SpendApproveResult {
  ok: boolean
  error?: string
  approval?: SpendPendingApproval
  approvalToken?: string
  ledgerEntry?: SpendLedgerEntry
}

export interface SpendDeskSnapshot {
  dateKey: string
  policy: SpendPolicy
  rateCard: SpendRateCard
  spentTodayUsd: number
  remainingTodayUsd: number
  totalLedgerCount: number
  recentLedger: SpendLedgerEntry[]
  pendingApprovals: SpendPendingApproval[]
}

export type RenderEtaSource = 'exact_median' | 'work_scaled' | 'reference_fallback'

export type RenderTaskKind = 'video' | 'image' | 'upscale' | string

export interface RenderTimingSample {
  sampleId?: string
  kind: RenderTaskKind
  mode?: string
  workUnits: number
  wallSec: number
  megapixels?: number
  frames?: number
  takes?: number
  steps?: number
  modelId?: string
  recordedAt?: number
}

export interface RenderEtaRequest {
  kind?: RenderTaskKind
  mode?: string
  megapixels?: number
  frames?: number
  takes?: number
  steps?: number
  width?: number
  height?: number
  durationSec?: number
  fps?: number
}

export interface RenderEtaResult {
  estimatedSec: number
  minSec: number
  maxSec: number
  sampleCount: number
  source: RenderEtaSource
  workUnits: number
  summary: string
}

export type FailureFixAction =
  | 'switch_low_vram'
  | 'restart_tela_worker'
  | 'open_engine_settings'
  | 'open_model_manager'
  | 'open_storage_settings'
  | 'open_spend_settings'
  | 'approve_spend'
  | 'open_providers_settings'
  | 'retry_render'
  | 'auto_fix_prompt'

export type FailureCategory =
  | 'oom_vram'
  | 'engine_not_configured'
  | 'missing_model_weights'
  | 'disk_full'
  | 'spend_limit_blocked'
  | 'provider_auth_or_quota'
  | 'port_or_connection'
  | 'prompt_lint_blocked'
  | 'unknown'

export interface FailureFixSuggestion {
  action: FailureFixAction
  label: string
}

export interface ExplainedFailure {
  category: FailureCategory
  title: string
  explanation: string
  suggestions: string[]
  fixes: FailureFixSuggestion[]
  rawDetail: string
}
