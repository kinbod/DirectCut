// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

export type OvernightBatchStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'

export type OvernightVariantStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'skipped'
  | 'cancelled'

export interface OvernightVariantInput {
  variantId?: string
  label: string
  seed?: number
  prompt?: string
  shotId?: string
  params?: Record<string, unknown>
}

export interface OvernightVariantItem {
  variantId: string
  label: string
  seed?: number
  prompt?: string
  shotId?: string
  params?: Record<string, unknown>
  status: OvernightVariantStatus
  startedAt?: number
  finishedAt?: number
  outputPath?: string
  durationSec?: number
  score?: number
  error?: string
}

export interface OvernightDailiesWinner {
  variantId: string
  label?: string
  shotId?: string
  score?: number
  reason?: string
  outputPath?: string
}

export interface OvernightDailiesReport {
  batchId: string
  generatedAt: number
  totalVariants: number
  completedCount: number
  failedCount: number
  cancelledCount: number
  elapsedMs: number
  winners: OvernightDailiesWinner[]
  notes?: string
  summary?: string
}

export interface OvernightBatchRecord {
  batchId: string
  title: string
  status: OvernightBatchStatus
  dryRun: boolean
  preventSleep: boolean
  createdAt: number
  startedAt?: number
  finishedAt?: number
  updatedAt: number
  totalCount: number
  completedCount: number
  failedCount: number
  cancelledCount: number
  currentVariantId?: string
  progress: number
  variants: OvernightVariantItem[]
  dailiesReport?: OvernightDailiesReport
  error?: string
}

export type PowerSaveMode = 'prevent-app-suspension' | 'prevent-display-sleep'

export interface PowerSaveAdapter {
  start: (type: PowerSaveMode) => number
  stop: (id: number) => void
  isStarted?: (id: number) => boolean
}

export interface OvernightVariantExecutionResult {
  outputPath?: string
  durationSec?: number
  score?: number
}

export interface OvernightVariantExecutionContext {
  batchId: string
  dryRun: boolean
  index: number
  total: number
  signal: AbortSignal
}

export type OvernightVariantExecutor = (
  variant: OvernightVariantItem,
  context: OvernightVariantExecutionContext
) => Promise<OvernightVariantExecutionResult | void>

export interface OvernightStartBatchInput {
  batchId?: string
  title: string
  variants: OvernightVariantInput[]
  dryRun?: boolean
  preventSleep?: boolean
  stopOnError?: boolean
}

export interface OvernightHuntManagerOptions {
  powerSaveAdapter?: PowerSaveAdapter
  statePath?: string
  maxBatches?: number
  nowFn?: () => number
  defaultExecutor?: OvernightVariantExecutor
}

export interface WebsiteSizzleSnapshot {
  requestedUrl: string
  finalUrl: string
  redirectChain: string[]
  statusCode: number
  contentType: string
  fetchedAt: number
  byteLength: number
  truncated: boolean
  title: string
  description: string
  brandColor?: string
  headings: string[]
  bullets: string[]
  rawHtmlSnippet: string
}

export interface WebsiteSizzleAnalysis {
  url: string
  productName: string
  tagline?: string
  brandColor?: string
  keyBenefits: string[]
  targetAudience?: string
  tone?: string
  ctaText?: string
  snapshot?: WebsiteSizzleSnapshot
}

export interface WebsiteSizzleScenePlan {
  sceneIndex: number
  id: string
  title: string
  durationSec: number
  visualPrompt: string
  voiceoverText: string
  onScreenText?: string
  transition?: string
}

export interface WebsiteSizzlePlan {
  planId: string
  url: string
  aspectRatio: '16:9' | '9:16' | '1:1'
  totalDurationSec: number
  brandColor?: string
  stylePreset?: string
  analysis: WebsiteSizzleAnalysis
  scenes: WebsiteSizzleScenePlan[]
  createdAt: number
}

export interface ValidatePublicSizzleUrlResult {
  ok: boolean
  url?: URL
  hostname?: string
  resolvedAddresses?: string[]
  errorCode?: string
  error?: string
}

export interface FetchWebsiteSnapshotOptions {
  allowLoopback?: boolean
  timeoutMs?: number
  maxBytes?: number
  maxRedirects?: number
  userAgent?: string
  headers?: Record<string, string>
  signal?: AbortSignal
}
