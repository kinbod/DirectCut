// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { describe, it } from 'node:test'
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

const {
  SpendDeskManager,
  getSharedSpendDeskManager,
  resetSharedSpendDeskManagerForTests
} = await import('../spendDeskManager')

const {
  RenderEtaPredictor,
  computeWorkUnits,
  getSharedRenderEtaPredictor,
  resetSharedRenderEtaPredictorForTests
} = await import('../renderEtaPredictor')

const { explainRenderFailure } = await import('../../shared/renderFailureExplainer')

function makeTempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix))
}

describe('SpendDeskManager (v2.3.0 budget circuit breaker)', () => {
  it('exempts local, ollama_local, free, dry_run, and plan_only calls from charges', () => {
    const dir = makeTempDir('dc-spend-exempt-')
    const prevEnv = process.env.DIRECTCUT_SPENDING_CONFIG_PATH
    try {
      process.env.DIRECTCUT_SPENDING_CONFIG_PATH = join(dir, 'spending.json')
      resetSharedSpendDeskManagerForTests()
      const mgr = getSharedSpendDeskManager()

      for (const req of [
        { providerId: 'local', providerKind: 'local', toolName: 'render_shot_draft', args: { durationSec: 5 } },
        { providerId: 'ollama', providerKind: 'ollama_local', toolName: 'qa_frame', args: {} },
        { providerId: 'cloud-free', providerKind: 'openai_compatible', free: true, toolName: 'generate_asset_image', args: { count: 2 } },
        { providerId: 'cloud-a', providerKind: 'openai_compatible', toolName: 'generate_asset_image', args: { dry_run: true, count: 4 } },
        { providerId: 'cloud-a', providerKind: 'rest_video_async', toolName: 'render_shot_draft', args: { plan_only: true, durationSec: 10 } }
      ]) {
        const res = mgr.checkAndReserve(req)
        assert.equal(res.allowed, true)
        assert.equal(res.estimate.estimatedUsd, 0)
        assert.equal(res.estimate.requiresCharge, false)
      }
      assert.equal(mgr.getSnapshot().spentTodayUsd, 0)
    } finally {
      resetSharedSpendDeskManagerForTests()
      if (prevEnv === undefined) delete process.env.DIRECTCUT_SPENDING_CONFIG_PATH
      else process.env.DIRECTCUT_SPENDING_CONFIG_PATH = prevEnv
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('denies remote billable call by default, fires onNeedsApproval, and consumes approval token once', () => {
    const dir = makeTempDir('dc-spend-approve-')
    try {
      const cfgPath = join(dir, 'spending.json')
      const mgr = new SpendDeskManager({ configPath: cfgPath })
      const notified: Array<{ deskId?: string; approvalId: string }> = []
      mgr.onNeedsApproval((deskId, approval) => {
        notified.push({ deskId, approvalId: approval.approvalId })
      })

      const blocked = mgr.checkAndReserve({
        deskId: 'desk_producer',
        providerId: 'remote-img',
        providerKind: 'openai_compatible',
        toolName: 'generate_asset_image',
        args: { count: 2 }
      })
      assert.equal(blocked.allowed, false)
      assert.equal(blocked.code, 'SPEND_CONFIRMATION_REQUIRED')
      assert.equal(blocked.estimate.estimatedUsd, 0.08)
      assert.ok(blocked.approval?.approvalId.startsWith('spd_'))
      assert.equal(notified.length, 1)
      assert.equal(notified[0].deskId, 'desk_producer')
      assert.equal(mgr.listPending().length, 1)

      const approved = mgr.approveSpend(blocked.approval!.approvalId, 'director ok')
      assert.equal(approved.ok, true)
      assert.ok(approved.approvalToken)

      const allowed = mgr.checkAndReserve({
        deskId: 'desk_producer',
        providerId: 'remote-img',
        providerKind: 'openai_compatible',
        toolName: 'generate_asset_image',
        args: { count: 2 },
        approvalToken: approved.approvalToken
      })
      assert.equal(allowed.allowed, true)
      assert.equal(allowed.approvedByToken, true)
      assert.equal(allowed.spentTodayUsd, 0.08)
      assert.equal(mgr.listPending().length, 0)

      // One-time token cannot be reused
      const reused = mgr.checkAndReserve({
        deskId: 'desk_producer',
        providerId: 'remote-img',
        providerKind: 'openai_compatible',
        toolName: 'generate_asset_image',
        args: { count: 2 },
        approvalToken: approved.approvalToken
      })
      assert.equal(reused.allowed, false)
      assert.equal(reused.code, 'SPEND_CONFIRMATION_REQUIRED')

      // Rejecting second pending approval removes it from active pending queue
      const rejected = mgr.rejectSpend(reused.approval!.approvalId)
      assert.equal(rejected.ok, true)
      assert.equal(mgr.listPending().length, 0)

      // Persistence roundtrip via fresh instance
      const reloaded = new SpendDeskManager({ configPath: cfgPath })
      assert.equal(reloaded.getSnapshot().spentTodayUsd, 0.08)
      assert.equal(reloaded.getSnapshot().totalLedgerCount, 1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('enforces autoApproveWithinBudget per-step and daily limits, providerRates, and midnight rollover', () => {
    const dir = makeTempDir('dc-spend-budget-')
    try {
      let currentDate = new Date(2026, 11, 20, 10, 0, 0)
      const mgr = new SpendDeskManager({
        configPath: join(dir, 'spending.json'),
        now: () => currentDate
      })

      mgr.setPolicy({
        autoApproveWithinBudget: true,
        perStepLimitUsd: 0.5,
        dailyBudgetUsd: 1.0,
        providerRates: {
          'custom-vid': { videoPerSecUsd: 0.2 }
        }
      })

      // 2s * $0.2/s = $0.40 -> auto-approved
      const ok1 = mgr.checkAndReserve({
        providerId: 'custom-vid',
        providerKind: 'rest_video_async',
        toolName: 'render_shot_draft',
        args: { durationSec: 2, candidates: 1 }
      })
      assert.equal(ok1.allowed, true)
      assert.equal(ok1.autoApproved, true)
      assert.equal(ok1.spentTodayUsd, 0.4)

      // 3s * $0.2/s = $0.60 -> exceeds perStepLimitUsd ($0.50)
      const stepBlocked = mgr.checkAndReserve({
        providerId: 'custom-vid',
        providerKind: 'rest_video_async',
        toolName: 'render_shot_draft',
        args: { durationSec: 3, candidates: 1 }
      })
      assert.equal(stepBlocked.allowed, false)
      assert.equal(stepBlocked.code, 'SPEND_CONFIRMATION_REQUIRED')

      // Another $0.40 -> total $0.80 <= $1.00 auto-approved
      const ok2 = mgr.checkAndReserve({
        providerId: 'custom-vid',
        providerKind: 'rest_video_async',
        toolName: 'render_shot_draft',
        args: { durationSec: 2, candidates: 1 }
      })
      assert.equal(ok2.allowed, true)
      assert.equal(ok2.spentTodayUsd, 0.8)

      // Another $0.40 -> total $1.20 > $1.00 dailyBudgetUsd -> blocked
      const dailyBlocked = mgr.checkAndReserve({
        providerId: 'custom-vid',
        providerKind: 'rest_video_async',
        toolName: 'render_shot_draft',
        args: { durationSec: 2, candidates: 1 }
      })
      assert.equal(dailyBlocked.allowed, false)
      assert.equal(dailyBlocked.code, 'SPEND_CONFIRMATION_REQUIRED')

      // Advance clock across local midnight -> spentTodayUsd resets to $0.00
      currentDate = new Date(2026, 11, 21, 0, 5, 0)
      const snapNextDay = mgr.getSnapshot()
      assert.equal(snapNextDay.dateKey, '2026-12-21')
      assert.equal(snapNextDay.spentTodayUsd, 0)
      assert.equal(snapNextDay.remainingTodayUsd, 1.0)

      // TTS & VLM estimation check on non-free tela_remote
      const ttsEst = mgr.estimateCost({
        providerId: 'remote-tela',
        providerKind: 'tela_remote',
        toolName: 'generate_speech',
        args: { text: 'a'.repeat(2000) }
      })
      assert.equal(ttsEst.category, 'tts')
      assert.equal(ttsEst.estimatedUsd, 0.03)
      const vlmEst = mgr.estimateCost({
        providerId: 'remote-vlm',
        providerKind: 'openai_compatible',
        toolName: 'qa_frame',
        args: {}
      })
      assert.equal(vlmEst.category, 'vlm')
      assert.equal(vlmEst.estimatedUsd, 0.01)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('RenderEtaPredictor (v2.3.0 local timing predictor)', () => {
  it('transitions from reference_fallback -> work_scaled -> exact_median and persists', () => {
    const dir = makeTempDir('dc-eta-pred-')
    const prevEnv = process.env.DIRECTCUT_RENDER_TIMING_PATH
    try {
      const storagePath = join(dir, 'render-timing.json')
      process.env.DIRECTCUT_RENDER_TIMING_PATH = storagePath
      resetSharedRenderEtaPredictorForTests()
      const pred = getSharedRenderEtaPredictor()

      const targetWork = computeWorkUnits({ megapixels: 1, frames: 100, takes: 1, steps: 20 })
      assert.equal(targetWork, 2000)

      const fallbackVid = pred.estimateEta({ kind: 'video', megapixels: 1, frames: 100, takes: 1, steps: 20 })
      assert.equal(fallbackVid.source, 'reference_fallback')
      assert.equal(fallbackVid.estimatedSec, 160) // max(8, 2000 * 0.08)

      const fallbackImg = pred.estimateEta({ kind: 'image', takes: 2, steps: 10 })
      assert.equal(fallbackImg.source, 'reference_fallback')
      assert.equal(fallbackImg.estimatedSec, 12) // max(4, 2 * 10 * 0.6)

      const fallbackUp = pred.estimateEta({ kind: 'upscale', frames: 40 })
      assert.equal(fallbackUp.source, 'reference_fallback')
      assert.equal(fallbackUp.estimatedSec, 14) // max(12, 40 * 0.35)

      // Add a sample outside [0.75 * 2000, 1.33 * 2000] -> work_scaled
      pred.recordSample({ kind: 'video', mode: 'draft', workUnits: 500, wallSec: 25 })
      const scaled = pred.estimateEta({ kind: 'video', mode: 'draft', megapixels: 1, frames: 100, takes: 1, steps: 20 })
      assert.equal(scaled.source, 'work_scaled')
      assert.equal(scaled.estimatedSec, 100) // (25/500) * 2000

      // Add samples inside [1500, 2660] -> exact_median
      pred.recordSample({ kind: 'video', mode: 'draft', workUnits: 1900, wallSec: 80 })
      pred.recordSample({ kind: 'video', mode: 'draft', workUnits: 2100, wallSec: 90 })
      pred.recordSample({ kind: 'video', mode: 'draft', workUnits: 2000, wallSec: 110 })
      const exact = pred.estimateEta({ kind: 'video', mode: 'draft', megapixels: 1, frames: 100, takes: 1, steps: 20 })
      assert.equal(exact.source, 'exact_median')
      assert.equal(exact.sampleCount, 3)
      assert.equal(exact.estimatedSec, 90)

      // Reload from disk via fresh instance
      const reloaded = new RenderEtaPredictor({ storagePath })
      const exactAfterReload = reloaded.estimateEta({
        kind: 'video',
        mode: 'draft',
        megapixels: 1,
        frames: 100,
        takes: 1,
        steps: 20
      })
      assert.equal(exactAfterReload.source, 'exact_median')
      assert.equal(exactAfterReload.estimatedSec, 90)
    } finally {
      resetSharedRenderEtaPredictorForTests()
      if (prevEnv === undefined) delete process.env.DIRECTCUT_RENDER_TIMING_PATH
      else process.env.DIRECTCUT_RENDER_TIMING_PATH = prevEnv
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('caps stored samples at 200 FIFO and rejects invalid samples', () => {
    const dir = makeTempDir('dc-eta-cap-')
    try {
      const pred = new RenderEtaPredictor({ storagePath: join(dir, 'render-timing.json') })
      assert.throws(() => pred.recordSample({ kind: 'video', workUnits: 0, wallSec: 10 }))
      assert.throws(() => pred.recordSample({ kind: 'video', workUnits: 100, wallSec: -5 }))

      for (let i = 1; i <= 215; i += 1) {
        pred.recordSample({ sampleId: `s_${i}`, kind: 'video', workUnits: 100, wallSec: i })
      }
      const list = pred.listSamples()
      assert.equal(list.length, 200)
      assert.equal(list[0].sampleId, 's_16')
      assert.equal(list[199].sampleId, 's_215')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('explainRenderFailure (v2.3.0 plain-language failure explainer)', () => {
  const cases: Array<{
    expectedCategory: string
    expectedFixes: string[]
    raw: string
  }> = [
    {
      expectedCategory: 'oom_vram',
      expectedFixes: ['switch_low_vram', 'restart_tela_worker'],
      raw: 'RuntimeError: CUDA out of memory. Tried to allocate 2.50 GiB VRAM'
    },
    {
      expectedCategory: 'engine_not_configured',
      expectedFixes: ['open_engine_settings'],
      raw: 'engine_not_configured: local tela executable not found'
    },
    {
      expectedCategory: 'missing_model_weights',
      expectedFixes: ['open_model_manager'],
      raw: 'ENOENT: video_base.safetensors missing model weights'
    },
    {
      expectedCategory: 'disk_full',
      expectedFixes: ['open_storage_settings'],
      raw: 'ENOSPC: no space left on device'
    },
    {
      expectedCategory: 'spend_limit_blocked',
      expectedFixes: ['open_spend_settings', 'approve_spend'],
      raw: 'SPEND_CONFIRMATION_REQUIRED: exceeds daily budget'
    },
    {
      expectedCategory: 'provider_auth_or_quota',
      expectedFixes: ['open_providers_settings'],
      raw: 'HTTP 429 rate limit / insufficient_quota'
    },
    {
      expectedCategory: 'port_or_connection',
      expectedFixes: ['restart_tela_worker', 'retry_render'],
      raw: 'fetch failed: ECONNREFUSED 127.0.0.1:47921'
    },
    {
      expectedCategory: 'prompt_lint_blocked',
      expectedFixes: ['auto_fix_prompt'],
      raw: 'prompt_lint_blocked: disallowed content policy trigger'
    },
    {
      expectedCategory: 'unknown',
      expectedFixes: ['retry_render'],
      raw: 'TotallyUnexpectedInternalGlitch #987'
    }
  ]

  it('explains all 8 failure categories plus unknown in zh and en while preserving rawDetail', () => {
    for (const c of cases) {
      const zh = explainRenderFailure(c.raw, 'zh')
      assert.equal(zh.category, c.expectedCategory)
      assert.deepEqual(
        zh.fixes.map((f) => f.action),
        c.expectedFixes
      )
      assert.equal(zh.rawDetail, c.raw)
      assert.ok(zh.title.length > 0 && zh.explanation.length > 0)

      const en = explainRenderFailure(c.raw, 'en')
      assert.equal(en.category, c.expectedCategory)
      assert.deepEqual(
        en.fixes.map((f) => f.action),
        c.expectedFixes
      )
      assert.equal(en.rawDetail, c.raw)
      assert.ok(en.title.length > 0 && en.explanation.length > 0)
    }

    const ja = explainRenderFailure('CUDA out of memory', 'ja')
    assert.equal(ja.category, 'oom_vram')
    assert.ok(ja.title.includes('VRAM'))

    const ko = explainRenderFailure('ENOSPC: no space left on device', 'ko')
    assert.equal(ko.category, 'disk_full')
    assert.ok(ko.title.length > 0)
  })
})
