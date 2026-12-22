// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

export interface ForensicCutDriftItem {
  time: number
  rgb_drift: number
  luma_jump: number
}

export interface ForensicRawMetrics {
  skin_clip_pct: number
  skin_coverage_pct?: number
  oil_gap: number
  freeze_ratio_pct: number
  max_freeze_sec: number
  cut_color_drift_max: number
  cut_luma_jump_max?: number
  luma_p5: number
  luma_p95: number
  sat_mean: number
  lip_motion_audio_corr: number
  lip_sync_measured?: boolean
  cut_drifts?: ForensicCutDriftItem[]
}

export interface ForensicDimensionScore {
  dimension: 'skin_optics' | 'freeze_motion' | 'cut_color_drift' | 'dynamic_range_sat' | 'lip_audio_sync'
  label: string
  score: number
  passed: boolean
  summary: string
}

export interface ForensicPrescription {
  id: string
  code: string
  severity: 'error' | 'warning' | 'info'
  shotId?: string
  clipId?: string
  timeSec?: number
  metricValue: number
  threshold: number
  suggestedAction: string
  toolName: string
  toolArgs: Record<string, unknown>
  autoFixable: boolean
  reason: string
}

export interface ForensicAuditReport {
  ok: boolean
  path: string
  score: number
  passed: boolean
  targetScore: number
  forensics: ForensicRawMetrics
  integratedLufs?: number | null
  truePeakDbtp?: number | null
  dimensions: ForensicDimensionScore[]
  prescriptions: ForensicPrescription[]
  voiceQc?: Record<string, unknown> | null
  auditedAt: string
}

export interface ForensicRepairActionLog {
  prescriptionId: string
  code: string
  toolName: string
  ok: boolean
  skipped?: boolean
  reason?: string
}

export interface ForensicRepairRound {
  round: number
  beforeScore: number
  afterScore: number
  executed: ForensicRepairActionLog[]
  escalatedCount: number
  stoppedReason?: string
}

export interface ForensicRepairLoopResult {
  ok: boolean
  dryRun: boolean
  path: string
  targetScore: number
  initialScore: number
  finalScore: number
  converged: boolean
  rounds: ForensicRepairRound[]
  remainingPrescriptions: ForensicPrescription[]
  escalatedNoteCount: number
}
