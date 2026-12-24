// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !extname(specifier) && context.parentURL?.startsWith('file:')) {
      const parentDir = dirname(fileURLToPath(context.parentURL))
      const tsCandidate = resolve(parentDir, `${specifier}.ts`)
      if (existsSync(tsCandidate)) return { url: pathToFileURL(tsCandidate).href, shortCircuit: true }
    }
    return nextResolve(specifier, context)
  }
})

const {
  deliveryQaConfigSignature,
  isDeliveryQaCurrent,
  normalizeDeliveryQaReport,
  selectRecentDeliveryJobs,
  summarizeDeliveryQa
} = await import('../deliveryModel.ts')

describe('Delivery task read models', () => {
  it('normalizes severity, preserves evidence, and prioritizes blocking issues', () => {
    const report = normalizeDeliveryQaReport({
      score: 63.6,
      passed: false,
      issues: [
        { severity: 'warning', code: 'STATIC_SHOT_TOO_LONG', message: 'Long static shot', time: 2.5 },
        { severity: 'critical', code: 'AUDIO_CLIPPING', message: 'Clipping', time: -1 },
        { severity: 'error', code: 'BLACK_FRAMES', message: 'Black range', time: 4 }
      ],
      metrics: { integrated_lufs: -19.5 }
    }, { targetPath: '/tmp/delivery.mp4', configSignature: 'config-a', contactSheetDataUrl: 'data:image/jpeg;base64,abc' })
    assert.equal(report.score, 64)
    assert.deepEqual(summarizeDeliveryQa(report), {
      errors: 2,
      warnings: 1,
      status: 'blocked',
      primaryIssue: report.issues[1]
    })
    assert.equal(report.issues[1].time, undefined)
    assert.equal(report.contactSheetDataUrl, 'data:image/jpeg;base64,abc')
    assert.deepEqual(report.metrics, { integrated_lufs: -19.5 })
  })

  it('distinguishes ready output from warning-only or unclassified review', () => {
    const ready = normalizeDeliveryQaReport({ passed: true, issues: [] }, { targetPath: '/tmp/a.mp4', configSignature: 'a' })
    assert.equal(ready.score, 100)
    assert.equal(summarizeDeliveryQa(ready).status, 'ready')
    const warning = normalizeDeliveryQaReport({
      passed: true,
      issues: [{ severity: 'warn', code: 'FREEZE_FRAMES', message: 'Freeze', time: 1 }]
    }, { targetPath: '/tmp/b.mp4', configSignature: 'b' })
    assert.deepEqual(summarizeDeliveryQa(warning), { errors: 0, warnings: 1, status: 'review', primaryIssue: warning.issues[0] })
    const review = normalizeDeliveryQaReport({ passed: false, issues: [] }, { targetPath: '/tmp/c.mp4', configSignature: 'c' })
    assert.equal(summarizeDeliveryQa(review).status, 'review')
  })

  it('binds QA freshness to the exact file and effective check parameters', () => {
    const config = { targetPath: '/tmp/output.mp4', width: 1080, height: 1920, fps: 30, targetLufs: -14 }
    const signature = deliveryQaConfigSignature(config)
    const report = normalizeDeliveryQaReport({ passed: true, issues: [] }, { targetPath: config.targetPath, configSignature: signature })
    assert.equal(isDeliveryQaCurrent(report, config.targetPath, signature), true)
    assert.equal(isDeliveryQaCurrent(report, '/tmp/other.mp4', signature), false)
    assert.equal(isDeliveryQaCurrent(report, config.targetPath, deliveryQaConfigSignature({ ...config, targetLufs: -16 })), false)
    assert.equal(isDeliveryQaCurrent(report, config.targetPath, deliveryQaConfigSignature({ ...config, width: 720 })), false)
    assert.equal(isDeliveryQaCurrent(null, config.targetPath, signature), false)
  })

  it('sorts recent deliveries newest-first, deduplicates IDs, limits rows, and preserves input', () => {
    const jobs = [
      { jobId: 'old', createdAt: 10 },
      { jobId: 'new', createdAt: 30 },
      { jobId: 'old', createdAt: 20 },
      { jobId: 'middle', createdAt: 20 }
    ]
    assert.deepEqual(selectRecentDeliveryJobs(jobs, 2).map((job) => job.jobId), ['new', 'old'])
    assert.deepEqual(jobs.map((job) => job.createdAt), [10, 30, 20, 20])
    assert.deepEqual(selectRecentDeliveryJobs(jobs, 0), [])
  })
})
