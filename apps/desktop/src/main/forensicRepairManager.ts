// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type {
  ForensicAuditReport,
  ForensicDimensionScore,
  ForensicPrescription,
  ForensicRawMetrics,
  ForensicRepairActionLog,
  ForensicRepairLoopResult,
  ForensicRepairRound
} from '../shared/forensicQaTypes'
import { analyzeVoiceQcFromBuffer } from '../shared/voiceQcEngine'

export interface ForensicToolDispatchResult {
  ok: boolean
  data?: Record<string, unknown>
  error?: string
}

export interface ForensicRepairDependencies {
  dispatchNativeTool: (name: string, args: Record<string, unknown>) => Promise<ForensicToolDispatchResult>
  addDirectorNote?: (note: { summary: string; timeSec?: number; shotId?: string; source?: string }) => Promise<void> | void
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000
}

export function evaluateForensicMetrics(
  mediaPath: string,
  forensics: ForensicRawMetrics,
  options: {
    targetScore?: number
    targetLufs?: number
    integratedLufs?: number | null
    truePeakDbtp?: number | null
    clippingDetected?: boolean
    skinClipMaxPct?: number
    oilGapMax?: number
    freezeRatioMaxPct?: number
    cutColorDriftMax?: number
    voiceQcLang?: 'zh' | 'en'
    voiceQcText?: string
    durationSec?: number
    shotId?: string
    clipId?: string
  } = {}
): ForensicAuditReport {
  const targetScore = clamp(options.targetScore ?? 95, 50, 100)
  const skinClipThr = options.skinClipMaxPct ?? 1.0
  const oilGapThr = options.oilGapMax ?? 0.23
  const freezeRatioThr = options.freezeRatioMaxPct ?? 8.0
  const driftThr = options.cutColorDriftMax ?? 28.0
  const targetLufs = options.targetLufs ?? -14.0

  const skinCov = forensics.skin_coverage_pct ?? 0
  const hasSkin = skinCov >= 1.5
  const prescriptions: ForensicPrescription[] = []
  let seq = 1
  const pushRx = (rx: Omit<ForensicPrescription, 'id'>) => {
    prescriptions.push({ id: `RX_${String(seq++).padStart(2, '0')}`, ...rx })
  }

  // 1. Skin optics
  let skinScore = 100
  if (hasSkin && forensics.skin_clip_pct > skinClipThr) {
    skinScore -= 30
    pushRx({
      code: 'SKIN_CLIP_HIGH',
      severity: 'warning',
      shotId: options.shotId,
      clipId: options.clipId,
      metricValue: round3(forensics.skin_clip_pct),
      threshold: skinClipThr,
      suggestedAction: 'Soften facial highlights & exposure',
      toolName: 'set_grade',
      toolArgs: { highlights: -0.28, exposure: -0.14 },
      autoFixable: true,
      reason: `Skin highlight clipping ${forensics.skin_clip_pct.toFixed(2)}% > ${skinClipThr}%`
    })
  }
  if (hasSkin && forensics.oil_gap > oilGapThr) {
    skinScore -= 20
    pushRx({
      code: 'OIL_GLARE_HIGH',
      severity: 'warning',
      shotId: options.shotId,
      clipId: options.clipId,
      metricValue: round3(forensics.oil_gap),
      threshold: oilGapThr,
      suggestedAction: 'Reduce specular oil glare with gentle highlight rolloff',
      toolName: 'set_grade',
      toolArgs: { highlights: -0.22, contrast: -0.08 },
      autoFixable: true,
      reason: `Skin oil gap ${forensics.oil_gap.toFixed(3)} > ${oilGapThr}`
    })
  }

  // 2. Freeze & motion
  let freezeScore = 100
  if (forensics.freeze_ratio_pct > freezeRatioThr || forensics.max_freeze_sec >= 1.5) {
    freezeScore -= forensics.max_freeze_sec >= 2.5 ? 45 : 30
    pushRx({
      code: 'FREEZE_FRAMES',
      severity: 'warning',
      shotId: options.shotId,
      clipId: options.clipId,
      metricValue: round3(Math.max(forensics.max_freeze_sec, forensics.freeze_ratio_pct)),
      threshold: 1.5,
      suggestedAction: 'Trim frozen tail or replace shot',
      toolName: 'trim_clip',
      toolArgs: { note: 'Trim consecutive frozen frames or re-render shot seed' },
      autoFixable: Boolean(options.clipId),
      reason: `Freeze ratio ${forensics.freeze_ratio_pct.toFixed(1)}% / max ${forensics.max_freeze_sec.toFixed(2)}s`
    })
  }

  // 3. Cross-cut color drift
  let driftScore = 100
  if (forensics.cut_color_drift_max >= driftThr && (forensics.cut_drifts?.length ?? 0) > 0) {
    const worstCut = [...(forensics.cut_drifts || [])].sort((a, b) => b.rgb_drift - a.rgb_drift)[0]
    driftScore -= forensics.cut_color_drift_max >= 55 ? 40 : 25
    pushRx({
      code: 'CUT_COLOR_DRIFT',
      severity: 'warning',
      shotId: options.shotId,
      clipId: options.clipId,
      timeSec: worstCut?.time,
      metricValue: round3(forensics.cut_color_drift_max),
      threshold: driftThr,
      suggestedAction: 'Auto-match cross-cut color balance',
      toolName: 'set_grade',
      toolArgs: { action: 'match_color', ...(worstCut ? { time: worstCut.time } : {}) },
      autoFixable: true,
      reason: `Cross-cut RGB drift ${forensics.cut_color_drift_max.toFixed(1)} >= ${driftThr}`
    })
  }

  // 4. Optical dynamic range & saturation
  let optScore = 100
  if (forensics.luma_p95 > 0.94) {
    optScore -= 18
    pushRx({
      code: 'OVEREXPOSED_FRAMES',
      severity: 'warning',
      shotId: options.shotId,
      clipId: options.clipId,
      metricValue: round3(forensics.luma_p95),
      threshold: 0.94,
      suggestedAction: 'Pull down overall highlights/exposure',
      toolName: 'set_grade',
      toolArgs: { highlights: -0.25, exposure: -0.18 },
      autoFixable: true,
      reason: `Frame P95 highlight ${forensics.luma_p95.toFixed(3)} exceeds 0.94`
    })
  }
  if (forensics.sat_mean > 0.68) {
    optScore -= 12
    pushRx({
      code: 'SATURATION_HIGH',
      severity: 'info',
      shotId: options.shotId,
      clipId: options.clipId,
      metricValue: round3(forensics.sat_mean),
      threshold: 0.68,
      suggestedAction: 'Slightly tame global saturation',
      toolName: 'set_grade',
      toolArgs: { saturation: -0.15 },
      autoFixable: true,
      reason: `Mean saturation ${forensics.sat_mean.toFixed(3)} > 0.68`
    })
  }

  // 5. Lip-audio sync & mastering loudness
  let syncScore = 100
  if (options.clippingDetected) {
    syncScore -= 45
    pushRx({
      code: 'AUDIO_CLIPPING',
      severity: 'error',
      metricValue: round3(options.truePeakDbtp ?? 0),
      threshold: -1.3,
      suggestedAction: 'Normalize loudness & clamp true peak <= -1.3 dBTP',
      toolName: 'set_audio',
      toolArgs: { target_lufs: targetLufs, true_peak_ceiling_db: -1.3 },
      autoFixable: true,
      reason: `True peak ${(options.truePeakDbtp ?? 0).toFixed(2)} dBTP exceeds safe ceiling`
    })
  } else if (typeof options.integratedLufs === 'number' && Math.abs(options.integratedLufs - targetLufs) > 2.0) {
    syncScore -= 20
    pushRx({
      code: 'LOUDNESS_DEVIATION',
      severity: 'warning',
      metricValue: round3(options.integratedLufs),
      threshold: targetLufs,
      suggestedAction: `Normalize integrated loudness to ${targetLufs} LUFS`,
      toolName: 'set_audio',
      toolArgs: { target_lufs: targetLufs, true_peak_ceiling_db: -1.3 },
      autoFixable: true,
      reason: `Integrated loudness ${options.integratedLufs.toFixed(2)} LUFS deviates from ${targetLufs}`
    })
  }
  if (forensics.lip_sync_measured && forensics.lip_motion_audio_corr < -0.15) {
    syncScore -= 20
    pushRx({
      code: 'LIP_SYNC_DESYNC',
      severity: 'warning',
      shotId: options.shotId,
      metricValue: round3(forensics.lip_motion_audio_corr),
      threshold: 0.05,
      suggestedAction: 'Re-run lip-sync on close-up vocal shot',
      toolName: 'apply_lip_sync',
      toolArgs: options.shotId ? { shot_id: options.shotId } : {},
      autoFixable: Boolean(options.shotId),
      reason: `Lip motion vs audio RMS correlation r=${forensics.lip_motion_audio_corr.toFixed(3)}`
    })
  }

  let voiceQc: Record<string, unknown> | null = null
  if (options.voiceQcText && options.voiceQcText.trim() && options.durationSec && options.durationSec > 0) {
    const vres = analyzeVoiceQcFromBuffer(null, {
      text: options.voiceQcText,
      durationSecOverride: options.durationSec,
      language: options.voiceQcLang ?? 'zh'
    })
    voiceQc = vres as unknown as Record<string, unknown>
    if (vres.verdict === 'fail' || vres.verdict === 'warn') {
      syncScore -= vres.verdict === 'fail' ? 20 : 10
      pushRx({
        code: 'VOICE_PACING_WARN',
        severity: vres.verdict === 'fail' ? 'error' : 'warning',
        shotId: options.shotId,
        metricValue: round3(options.voiceQcLang === 'en' ? (vres.effectiveWpm ?? 0) : (vres.effectiveCps ?? 0)),
        threshold: options.voiceQcLang === 'en' ? 170 : 4.8,
        suggestedAction: 'Shorten dialogue line or extend shot duration (avoid speeding up TTS)',
        toolName: 'update_shot',
        toolArgs: { note: 'Trim script words instead of accelerating TTS speed' },
        autoFixable: false,
        reason: vres.issues.join('; ') || 'Voice pacing exceeds natural speech comfort band'
      })
    }
  }

  const dimensions: ForensicDimensionScore[] = [
    {
      dimension: 'skin_optics',
      label: 'Skin & Matte Optics',
      score: clamp(skinScore, 0, 100),
      passed: skinScore >= 80,
      summary: hasSkin
        ? `clip=${forensics.skin_clip_pct.toFixed(2)}% oil=${forensics.oil_gap.toFixed(3)}`
        : `cov=${skinCov.toFixed(1)}% (non-portrait)`
    },
    {
      dimension: 'freeze_motion',
      label: 'Freeze & Motion',
      score: clamp(freezeScore, 0, 100),
      passed: freezeScore >= 80,
      summary: `ratio=${forensics.freeze_ratio_pct.toFixed(1)}% max=${forensics.max_freeze_sec.toFixed(2)}s`
    },
    {
      dimension: 'cut_color_drift',
      label: 'Cross-Cut Color',
      score: clamp(driftScore, 0, 100),
      passed: driftScore >= 80,
      summary: `max_rgb_drift=${forensics.cut_color_drift_max.toFixed(1)}`
    },
    {
      dimension: 'dynamic_range_sat',
      label: 'Dynamic Range & Sat',
      score: clamp(optScore, 0, 100),
      passed: optScore >= 80,
      summary: `P5=${forensics.luma_p5.toFixed(2)} P95=${forensics.luma_p95.toFixed(2)} sat=${forensics.sat_mean.toFixed(2)}`
    },
    {
      dimension: 'lip_audio_sync',
      label: 'Lip & Audio Sync',
      score: clamp(syncScore, 0, 100),
      passed: syncScore >= 80,
      summary: forensics.lip_sync_measured
        ? `r=${forensics.lip_motion_audio_corr.toFixed(2)} lufs=${options.integratedLufs ?? 'n/a'}`
        : `lufs=${options.integratedLufs ?? 'n/a'} tp=${options.truePeakDbtp ?? 'n/a'}`
    }
  ]

  const totalScore = Math.round(
    dimensions[0].score * 0.22 +
      dimensions[1].score * 0.20 +
      dimensions[2].score * 0.20 +
      dimensions[3].score * 0.16 +
      dimensions[4].score * 0.22
  )

  return {
    ok: true,
    path: mediaPath,
    score: clamp(totalScore, 0, 100),
    passed: totalScore >= targetScore && !options.clippingDetected,
    targetScore,
    forensics,
    integratedLufs: options.integratedLufs ?? null,
    truePeakDbtp: options.truePeakDbtp ?? null,
    dimensions,
    prescriptions,
    voiceQc,
    auditedAt: new Date().toISOString()
  }
}

/**
 * DirectCut v2.6.0 5-Dimension Forensic Visual/Audio QA & Bounded Auto-Repair Engine.
 */
export class ForensicRepairManager {
  private readonly deps: ForensicRepairDependencies
  private lastReport: ForensicAuditReport | null = null
  private lastLoopResult: ForensicRepairLoopResult | null = null

  constructor(deps: ForensicRepairDependencies) {
    this.deps = deps
  }

  getStatus(): Record<string, unknown> {
    return {
      ok: true,
      ready: true,
      dimensions: ['skin_optics', 'freeze_motion', 'cut_color_drift', 'dynamic_range_sat', 'lip_audio_sync'],
      defaultTargetScore: 95,
      defaultMaxRounds: 3,
      lastAuditScore: this.lastReport?.score ?? null,
      lastAuditPath: this.lastReport?.path ?? null,
      lastLoopConverged: this.lastLoopResult?.converged ?? null
    }
  }

  async auditMedia(args: Record<string, unknown>): Promise<ForensicAuditReport> {
    const mediaPath = asString(args.path)
    if (!mediaPath) {
      throw new Error('path is required for forensic_qa_repair(audit_media).')
    }
    const qaRes = await this.deps.dispatchNativeTool('verify_export_qa', {
      path: mediaPath,
      enable_forensics: true,
      ...(Array.isArray(args.cut_times) ? { cut_times: args.cut_times } : {}),
      ...(typeof args.expected_width === 'number' ? { expected_width: args.expected_width } : {}),
      ...(typeof args.expected_height === 'number' ? { expected_height: args.expected_height } : {}),
      ...(typeof args.expected_fps === 'number' ? { expected_fps: args.expected_fps } : {}),
      ...(typeof args.target_lufs === 'number' ? { target_lufs: args.target_lufs } : {}),
      ...(typeof args.skin_clip_max_pct === 'number' ? { skin_clip_max_pct: args.skin_clip_max_pct } : {}),
      ...(typeof args.oil_gap_max === 'number' ? { oil_gap_max: args.oil_gap_max } : {}),
      ...(typeof args.cut_color_drift_max === 'number' ? { cut_color_drift_threshold: args.cut_color_drift_max } : {})
    })
    if (!qaRes.ok || !qaRes.data) {
      throw new Error(qaRes.error || 'verify_export_qa failed during forensic audit.')
    }

    const metrics = (qaRes.data.metrics && typeof qaRes.data.metrics === 'object' ? qaRes.data.metrics : {}) as Record<string, unknown>
    const rawF = (qaRes.data.forensics && typeof qaRes.data.forensics === 'object' ? qaRes.data.forensics : {}) as Record<string, unknown>
    const forensics: ForensicRawMetrics = {
      skin_clip_pct: asNumber(rawF.skin_clip_pct),
      skin_coverage_pct: asNumber(rawF.skin_coverage_pct),
      oil_gap: asNumber(rawF.oil_gap),
      freeze_ratio_pct: asNumber(rawF.freeze_ratio_pct),
      max_freeze_sec: asNumber(rawF.max_freeze_sec),
      cut_color_drift_max: asNumber(rawF.cut_color_drift_max),
      cut_luma_jump_max: asNumber(rawF.cut_luma_jump_max),
      luma_p5: asNumber(rawF.luma_p5),
      luma_p95: asNumber(rawF.luma_p95),
      sat_mean: asNumber(rawF.sat_mean),
      lip_motion_audio_corr: asNumber(rawF.lip_motion_audio_corr),
      lip_sync_measured: Boolean(rawF.lip_sync_measured),
      cut_drifts: Array.isArray(rawF.cut_drifts) ? (rawF.cut_drifts as ForensicRawMetrics['cut_drifts']) : []
    }

    const report = evaluateForensicMetrics(mediaPath, forensics, {
      targetScore: asNumber(args.target_score, 95),
      targetLufs: asNumber(args.target_lufs, -14.0),
      integratedLufs: typeof metrics.integrated_lufs === 'number' ? metrics.integrated_lufs : null,
      truePeakDbtp: typeof metrics.true_peak_dbtp === 'number' ? metrics.true_peak_dbtp : null,
      clippingDetected: Boolean(metrics.clipping_detected),
      skinClipMaxPct: asNumber(args.skin_clip_max_pct, 1.0),
      oilGapMax: asNumber(args.oil_gap_max, 0.23),
      freezeRatioMaxPct: asNumber(args.freeze_ratio_max_pct, 8.0),
      cutColorDriftMax: asNumber(args.cut_color_drift_max, 28.0),
      voiceQcLang: args.voice_qc_lang === 'en' ? 'en' : 'zh',
      voiceQcText: asString(args.voice_qc_text) || undefined,
      durationSec: asNumber(metrics.duration_sec, 0)
    })
    this.lastReport = report
    return report
  }

  async auditProjectShots(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const shotsRes = await this.deps.dispatchNativeTool('list_shots', {})
    const rawShots = Array.isArray(shotsRes.data?.shots) ? (shotsRes.data?.shots as Array<Record<string, unknown>>) : []
    const reports: Array<{ shotId: string; title: string; report: ForensicAuditReport }> = []
    let scoreSum = 0
    for (const s of rawShots) {
      const videoPath = asString(s.videoPath ?? s.video_path ?? s.outputPath ?? s.output_path)
      if (!videoPath) continue
      try {
        const rep = await this.auditMedia({ ...args, path: videoPath })
        reports.push({ shotId: asString(s.id), title: asString(s.title), report: rep })
        scoreSum += rep.score
      } catch {
        // skip inaccessible shot files
      }
    }
    const avgScore = reports.length > 0 ? Math.round(scoreSum / reports.length) : 100
    const allPrescriptions = reports.flatMap((r) =>
      r.report.prescriptions.map((p) => ({ ...p, shotId: r.shotId || p.shotId }))
    )
    return {
      ok: true,
      action: 'audit_project_shots',
      auditedShotCount: reports.length,
      averageScore: avgScore,
      reports,
      prescriptions: allPrescriptions
    }
  }

  async autoRepairLoop(args: Record<string, unknown>): Promise<ForensicRepairLoopResult> {
    const mediaPath = asString(args.path)
    if (!mediaPath) {
      throw new Error('path is required for forensic_qa_repair(auto_repair_loop).')
    }
    const dryRun = args.dry_run === true || args.dryRun === true
    const targetScore = clamp(asNumber(args.target_score, 95), 50, 100)
    const maxRounds = clamp(Math.round(asNumber(args.max_rounds, 3)), 1, 5)

    let current = await this.auditMedia({ ...args, path: mediaPath, target_score: targetScore })
    const initialScore = current.score
    const rounds: ForensicRepairRound[] = []
    const failedSignatureCount = new Map<string, number>()
    let escalatedNoteCount = 0

    for (let round = 1; round <= maxRounds; round++) {
      if (current.score >= targetScore && current.prescriptions.length === 0) {
        break
      }
      const beforeScore = current.score
      const executed: ForensicRepairActionLog[] = []
      let roundEscalated = 0

      if (dryRun) {
        for (const rx of current.prescriptions) {
          executed.push({
            prescriptionId: rx.id,
            code: rx.code,
            toolName: rx.toolName,
            ok: true,
            skipped: true,
            reason: 'dry_run: simulated only'
          })
        }
        rounds.push({
          round,
          beforeScore,
          afterScore: beforeScore,
          executed,
          escalatedCount: 0,
          stoppedReason: 'dry_run'
        })
        break
      }

      for (const rx of current.prescriptions) {
        const sig = `${rx.code}:${rx.toolName}:${rx.shotId ?? ''}`
        const failCount = failedSignatureCount.get(sig) ?? 0
        if (!rx.autoFixable || failCount >= 2) {
          roundEscalated++
          escalatedNoteCount++
          executed.push({
            prescriptionId: rx.id,
            code: rx.code,
            toolName: rx.toolName,
            ok: false,
            skipped: true,
            reason: !rx.autoFixable ? 'Not auto-fixable; escalated to Director Notes' : 'ReviewMemory circuit-breaker triggered'
          })
          await this.deps.addDirectorNote?.({
            summary: `[Forensic QA] ${rx.code}: ${rx.reason}`,
            timeSec: rx.timeSec,
            shotId: rx.shotId,
            source: 'forensic_qa_repair'
          })
          continue
        }

        const callRes = await this.deps.dispatchNativeTool(rx.toolName, rx.toolArgs)
        executed.push({
          prescriptionId: rx.id,
          code: rx.code,
          toolName: rx.toolName,
          ok: callRes.ok,
          reason: callRes.error
        })
        if (!callRes.ok) {
          failedSignatureCount.set(sig, failCount + 1)
        }
      }

      const after = await this.auditMedia({ ...args, path: mediaPath, target_score: targetScore })
      if (after.score <= beforeScore) {
        for (const rx of after.prescriptions) {
          const sig = `${rx.code}:${rx.toolName}:${rx.shotId ?? ''}`
          failedSignatureCount.set(sig, (failedSignatureCount.get(sig) ?? 0) + 1)
        }
      }
      rounds.push({
        round,
        beforeScore,
        afterScore: after.score,
        executed,
        escalatedCount: roundEscalated,
        stoppedReason: after.score >= targetScore ? 'target_reached' : after.score <= beforeScore ? 'no_score_gain' : undefined
      })
      current = after
      if (after.score >= targetScore) break
      if (after.score <= beforeScore && executed.every((e) => e.skipped || !e.ok)) break
    }

    const res: ForensicRepairLoopResult = {
      ok: true,
      dryRun,
      path: mediaPath,
      targetScore,
      initialScore,
      finalScore: current.score,
      converged: current.score >= targetScore,
      rounds,
      remainingPrescriptions: current.prescriptions,
      escalatedNoteCount
    }
    this.lastLoopResult = res
    return res
  }
}
