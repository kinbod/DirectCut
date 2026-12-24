// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

export interface DeliveryQaIssue {
  severity: 'error' | 'warning'
  code?: string
  message: string
  time?: number
}

export interface DeliveryQaReport {
  score: number
  passed: boolean
  issues: DeliveryQaIssue[]
  metrics?: Record<string, unknown>
  contactSheetDataUrl?: string
  targetPath: string
  configSignature: string
}

export interface DeliveryQaSummary {
  errors: number
  warnings: number
  status: 'ready' | 'review' | 'blocked'
  primaryIssue: DeliveryQaIssue | null
}

export interface DeliveryQaConfig {
  targetPath: string
  width: number
  height: number
  fps: number
  targetLufs: number | null
}

export function deliveryQaConfigSignature(config: DeliveryQaConfig): string {
  return JSON.stringify({
    path: config.targetPath,
    width: Math.max(0, Math.round(config.width)),
    height: Math.max(0, Math.round(config.height)),
    fps: Number(config.fps.toFixed(3)),
    targetLufs: config.targetLufs
  })
}

export function normalizeDeliveryQaReport(
  value: Record<string, unknown>,
  context: { targetPath: string; configSignature: string; contactSheetDataUrl?: string }
): DeliveryQaReport {
  const rawIssues = Array.isArray(value.issues) ? value.issues : []
  const issues = rawIssues.map((entry): DeliveryQaIssue => {
    const issue = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}
    const rawSeverity = typeof issue.severity === 'string' ? issue.severity.toLowerCase() : ''
    return {
      severity: rawSeverity === 'error' || rawSeverity === 'critical' || rawSeverity === 'fatal' ? 'error' : 'warning',
      code: typeof issue.code === 'string' && issue.code ? issue.code : undefined,
      message: typeof issue.message === 'string' && issue.message ? issue.message : (JSON.stringify(entry) ?? 'Unknown issue'),
      time: typeof issue.time === 'number' && Number.isFinite(issue.time) && issue.time >= 0 ? issue.time : undefined
    }
  })
  const fallbackPassed = !issues.some((issue) => issue.severity === 'error')
  const passed = typeof value.passed === 'boolean' ? value.passed : fallbackPassed
  const fallbackScore = passed ? 100 : issues.some((issue) => issue.severity === 'error') ? 60 : 70
  return {
    score: typeof value.score === 'number' && Number.isFinite(value.score) ? Math.max(0, Math.min(100, Math.round(value.score))) : fallbackScore,
    passed,
    issues,
    metrics: value.metrics && typeof value.metrics === 'object' ? (value.metrics as Record<string, unknown>) : undefined,
    contactSheetDataUrl: context.contactSheetDataUrl,
    targetPath: context.targetPath,
    configSignature: context.configSignature
  }
}

export function summarizeDeliveryQa(report: DeliveryQaReport): DeliveryQaSummary {
  const errors = report.issues.filter((issue) => issue.severity === 'error').length
  const warnings = report.issues.length - errors
  const primaryIssue = report.issues.find((issue) => issue.severity === 'error') ?? report.issues[0] ?? null
  return {
    errors,
    warnings,
    status: errors > 0 ? 'blocked' : report.passed && warnings === 0 ? 'ready' : 'review',
    primaryIssue
  }
}

export function isDeliveryQaCurrent(report: DeliveryQaReport | null, targetPath: string, configSignature: string): boolean {
  return Boolean(report && targetPath && report.targetPath === targetPath && report.configSignature === configSignature)
}

export function selectRecentDeliveryJobs<T extends { jobId: string; createdAt: number }>(jobs: readonly T[], limit = 4): T[] {
  const seen = new Set<string>()
  return [...jobs]
    .sort((a, b) => b.createdAt - a.createdAt)
    .filter((job) => {
      if (seen.has(job.jobId)) return false
      seen.add(job.jobId)
      return true
    })
    .slice(0, Math.max(0, limit))
}
