// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !extname(specifier) &&
      context.parentURL?.startsWith('file:')
    ) {
      const parentDir = dirname(fileURLToPath(context.parentURL))
      const tsCandidate = resolve(parentDir, `${specifier}.ts`)
      if (existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true }
      }
    }
    return nextResolve(specifier, context)
  }
})

const { planMvStoryboard, parseEnhancedLrcToCaptionCues } = await import('../../shared/mvBeatPlanner')
const { evaluateForensicMetrics, ForensicRepairManager } = await import('../forensicRepairManager')
const { MvPipelineManager } = await import('../mvPipelineManager')
const { LOCAL_GPU_HEAVY_TOOLS, shouldAcquireLocalGpuLock } = await import('../gpuSerialMutex')

describe('DirectCut v2.6.0 MV Beat-Sync Pipeline', () => {
  it('plans beat-locked storyboard from ABC notation with exact BPM and downbeats', () => {
    const abc = [
      'X:1',
      'T:Sea Salt Morning',
      'M:4/4',
      'L:1/8',
      'Q:1/4=120',
      'K:C',
      'V:Vocal',
      '"C"C2 E2 G2 c2 | "G"B2 G2 D4 | "Am"A2 c2 e2 A2 | "F"F2 A2 c4 |',
      '"C"C2 E2 G2 c2 | "G"B2 G2 D4 | "Am"A2 c2 e2 A2 | "F"F2 A2 c4 |]'
    ].join('\n')
    const plan = planMvStoryboard({ abcScore: abc, aspectRatio: '16:9', captionStyle: 'cinema' })
    assert.equal(plan.sourceMode, 'abc')
    assert.equal(plan.bpm, 120)
    assert.equal(plan.beatSec, 0.5)
    assert.equal(plan.barSec, 2)
    assert.equal(plan.title, 'Sea Salt Morning')
    assert.ok(plan.shots.length >= 4)
    assert.ok(plan.downbeats.length >= 4)
    assert.equal(plan.shots[0].startSec, 0)
  })

  it('falls back to lyrics section tags and BPM when ABC is omitted', () => {
    const lyrics = [
      '[Intro]',
      'morning breeze',
      '[Verse]',
      'Walking down the sunlit shore',
      'Waves are humming softly now',
      '[Chorus]',
      'Hold this golden day with me',
      'Dancing in the sea salt light',
      '[Outro]',
      'fade away'
    ].join('\n')
    const plan = planMvStoryboard({ title: 'Shoreline', lyrics, bpm: 108, durationSec: 44 })
    assert.equal(plan.sourceMode, 'lyrics')
    assert.ok(plan.shotCount >= 8)
    assert.ok(plan.lipSyncShotCount >= 2)
    assert.ok(plan.vocalSlices.length === plan.lipSyncShotCount)
  })

  it('parses enhanced word-timed LRC into clean caption cues', () => {
    const lrc = [
      '[00:01.00]<00:01.00>Hello <00:01.50>morning <00:02.00>light',
      '[00:04.50]<00:04.50>Sea <00:05.00>salt <00:05.50>breeze'
    ].join('\n')
    const cues = parseEnhancedLrcToCaptionCues(lrc, undefined, 10)
    assert.equal(cues.length, 2)
    assert.equal(cues[0].text, 'Hello morning light')
    assert.equal(cues[0].start, 1)
    assert.equal(cues[0].end, 4.5)
    assert.equal(cues[1].text, 'Sea salt breeze')
  })

  it('orchestrates assembleBeatCut and runFullMv(dry_run) through MvPipelineManager', async () => {
    const calls: Array<{ name: string; args: Record<string, unknown> }> = []
    const mgr = new MvPipelineManager({
      musicStudio: {
        async separateStemsLocal(inputPath) {
          return {
            ok: true,
            engine: 'bsroformer',
            inputPath,
            outputDir: '/tmp',
            stems: [{ name: 'vocals', path: '/tmp/vocals.wav' }],
            vocalPath: '/tmp/vocals.wav',
            autoPausedVram: false
          }
        },
        async sliceVocalsForShots(_vocalWavPath, shots) {
          return shots.map((s) => ({
            shotId: s.shotId,
            startSec: s.startSec,
            endSec: s.endSec,
            durationSec: Math.max(0.2, s.endSec - s.startSec),
            path: `/tmp/${s.shotId}.wav`
          }))
        }
      },
      async dispatchNativeTool(name, args) {
        calls.push({ name, args })
        if (name === 'import_media') return { ok: true, data: { id: `asset_${calls.length}` } }
        return { ok: true, data: { ok: true } }
      }
    })

    const dry = await mgr.runFullMv({ bpm: 120, duration_sec: 16, dry_run: true })
    assert.equal(dry.ok, true)
    assert.equal(dry.dry_run, true)

    const sliceRes = await mgr.sliceVocals({
      vocal_stem_path: '/tmp/vocals.wav',
      out_dir: '/tmp/slices',
      storyboard: [{ shotId: 'MV_04', shotIndex: 4, section: 'verse', startSec: 13.333, endSec: 17.75, lipSync: true }]
    })
    assert.equal(sliceRes.ok, true)
    assert.equal((sliceRes.slices as Array<{ startSec: number }>)[0].startSec, 13.333)

    const asm = await mgr.assembleBeatCut({
      clip_paths: ['/tmp/s1.mp4', '/tmp/s2.mp4'],
      song_path: '/tmp/master.wav',
      lrc_text: '[00:00.50]<00:00.50>Bright <00:01.00>morning',
      caption_style: 'karaoke'
    })
    assert.equal(asm.ok, true)
    assert.equal(asm.placedClips, 2)
    assert.equal(asm.songPlaced, true)
    assert.equal(asm.captionCount, 1)
    const capCall = calls.find((c) => c.name === 'set_captions')
    assert.ok(capCall)
    assert.equal(capCall.args.hidden, false)
    assert.equal(capCall.args.replace, true)
    assert.equal(capCall.args.motion, 'karaoke_pulse')
    assert.equal(capCall.args.highlight, true)
    assert.equal(capCall.args.highlight_color, '#FFE484')
    const ov0 = (capCall.args.overrides as Array<{ at: number; text: string }>)[0]
    assert.ok(ov0 && ov0.text.includes('<00:00.50>'))
  })
})

describe('DirectCut v2.6.0 Forensic 5D QA & Auto-Repair Loop', () => {
  it('scores forensic metrics and emits actionable repair prescriptions', () => {
    const rep = evaluateForensicMetrics(
      '/tmp/test.mp4',
      {
        skin_clip_pct: 4.5,
        skin_coverage_pct: 18.0,
        oil_gap: 0.31,
        freeze_ratio_pct: 12.0,
        max_freeze_sec: 1.8,
        cut_color_drift_max: 62.5,
        luma_p5: 0.05,
        luma_p95: 0.96,
        sat_mean: 0.72,
        lip_motion_audio_corr: -0.25,
        lip_sync_measured: true,
        cut_drifts: [{ time: 2.0, rgb_drift: 62.5, luma_jump: 45 }]
      },
      { targetScore: 95, integratedLufs: -19.2, targetLufs: -14.0, shotId: 'S01', clipId: 'C01' }
    )
    assert.equal(rep.passed, false)
    assert.ok(rep.score < 70)
    const codes = new Set(rep.prescriptions.map((p) => p.code))
    assert.ok(codes.has('SKIN_CLIP_HIGH'))
    assert.ok(codes.has('OIL_GLARE_HIGH'))
    assert.ok(codes.has('FREEZE_FRAMES'))
    assert.ok(codes.has('CUT_COLOR_DRIFT'))
    assert.ok(codes.has('LOUDNESS_DEVIATION'))
    assert.ok(codes.has('LIP_SYNC_DESYNC'))
  })

  it('converges in autoRepairLoop and respects dry_run + ReviewMemory circuit breaker', async () => {
    let fixed = false
    const escalated: string[] = []
    const mgr = new ForensicRepairManager({
      async dispatchNativeTool(name) {
        if (name === 'verify_export_qa') {
          return {
            ok: true,
            data: {
              metrics: { integrated_lufs: fixed ? -14.0 : -19.5, true_peak_dbtp: -1.6, clipping_detected: false, duration_sec: 10 },
              forensics: {
                skin_clip_pct: fixed ? 0.2 : 3.2,
                skin_coverage_pct: 12.0,
                oil_gap: 0.16,
                freeze_ratio_pct: 1.0,
                max_freeze_sec: 0.2,
                cut_color_drift_max: fixed ? 10.0 : 48.0,
                luma_p5: 0.05,
                luma_p95: 0.80,
                sat_mean: 0.35,
                lip_motion_audio_corr: 0.42,
                lip_sync_measured: true,
                cut_drifts: fixed ? [] : [{ time: 3.0, rgb_drift: 48.0, luma_jump: 30 }]
              }
            }
          }
        }
        if (name === 'set_grade') {
          fixed = true
          return { ok: true, data: { ok: true } }
        }
        return { ok: true, data: { ok: true } }
      },
      addDirectorNote(note) {
        escalated.push(note.summary)
      }
    })

    const dry = await mgr.autoRepairLoop({ path: '/tmp/mv.mp4', dry_run: true })
    assert.equal(dry.dryRun, true)
    assert.equal(dry.rounds.length, 1)
    assert.equal(fixed, false)

    const live = await mgr.autoRepairLoop({ path: '/tmp/mv.mp4', target_score: 95, max_rounds: 3 })
    assert.equal(live.converged, true)
    assert.ok(live.finalScore >= 95)
    assert.ok(live.finalScore > live.initialScore)
    assert.equal(escalated.length, 0)
  })

  it('registers v2.6.0 tools in GPU serial mutex with read-only exemptions', () => {
    assert.equal(LOCAL_GPU_HEAVY_TOOLS.has('build_mv_pipeline'), true)
    assert.equal(LOCAL_GPU_HEAVY_TOOLS.has('forensic_qa_repair'), true)
    assert.equal(shouldAcquireLocalGpuLock('build_mv_pipeline', { action: 'status' }), false)
    assert.equal(shouldAcquireLocalGpuLock('build_mv_pipeline', { action: 'plan_storyboard' }), false)
    assert.equal(shouldAcquireLocalGpuLock('build_mv_pipeline', { action: 'slice_vocals' }), true)
    assert.equal(shouldAcquireLocalGpuLock('forensic_qa_repair', { action: 'audit_media' }), false)
    assert.equal(shouldAcquireLocalGpuLock('forensic_qa_repair', { action: 'auto_repair_loop', dry_run: true }), false)
    assert.equal(shouldAcquireLocalGpuLock('forensic_qa_repair', { action: 'auto_repair_loop', dry_run: false }), true)
  })
})
