// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { after, describe, it } from 'node:test'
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

const { OvernightHuntManager, getSharedOvernightHuntManager } = await import('../overnightHuntManager')
const { fetchSafeWebsiteSnapshot, validatePublicSizzleUrl } = await import('../websiteSizzleFetcher')

import type { PowerSaveAdapter, PowerSaveMode } from '../../shared/overnightSizzleTypes'

function createMockPowerSaveAdapter() {
  let seq = 100
  const startedModes: PowerSaveMode[] = []
  const startedIds: number[] = []
  const stoppedIds: number[] = []
  const active = new Set<number>()

  const adapter: PowerSaveAdapter = {
    start(type: PowerSaveMode): number {
      const id = ++seq
      startedModes.push(type)
      startedIds.push(id)
      active.add(id)
      return id
    },
    stop(id: number): void {
      stoppedIds.push(id)
      active.delete(id)
    },
    isStarted(id: number): boolean {
      return active.has(id)
    }
  }

  return { adapter, startedModes, startedIds, stoppedIds, active }
}

const tempDirs: string[] = []
function makeTempStatePath(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'directcut-v24-overnight-'))
  tempDirs.push(dir)
  return join(dir, name)
}

after(() => {
  for (const dir of tempDirs) {
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      // ignore cleanup error
    }
  }
})

describe('OvernightHuntManager (v2.4.0 sleep blocker, serial queue, persistence)', () => {
  it('activates prevent-app-suspension blocker during run, releases on completion, and persists state', async () => {
    const statePath = makeTempStatePath('overnight-complete.json')
    const mock = createMockPowerSaveAdapter()
    const manager = new OvernightHuntManager({
      powerSaveAdapter: mock.adapter,
      statePath
    })

    const order: string[] = []
    const batch = manager.startBatch(
      {
        title: 'Hero Opening Variant Hunt',
        variants: [
          { label: 'Take A', seed: 101 },
          { label: 'Take B', seed: 202 },
          { label: 'Take C', seed: 303 }
        ]
      },
      async (variant) => {
        assert.equal(manager.isSleepBlockerActive(), true)
        order.push(`start:${variant.label}`)
        await new Promise((r) => setTimeout(r, 15))
        order.push(`end:${variant.label}`)
        return { score: (variant.seed ?? 0) / 10, durationSec: 4.5, outputPath: `rel://${variant.variantId}.mp4` }
      }
    )

    assert.equal(manager.isSleepBlockerActive(), true)
    assert.deepEqual(mock.startedModes, ['prevent-app-suspension'])

    const finished = await manager.waitForBatch(batch.batchId)
    assert.ok(finished)
    assert.equal(finished.status, 'completed')
    assert.equal(finished.progress, 100)
    assert.equal(finished.completedCount, 3)
    assert.equal(finished.failedCount, 0)
    assert.deepEqual(order, [
      'start:Take A',
      'end:Take A',
      'start:Take B',
      'end:Take B',
      'start:Take C',
      'end:Take C'
    ])

    // Sleep blocker released exactly once
    assert.equal(manager.isSleepBlockerActive(), false)
    assert.equal(mock.active.size, 0)
    assert.deepEqual(mock.stoppedIds, mock.startedIds)

    // Record dailies report and verify persistence reload
    const report = manager.recordDailiesReport(batch.batchId, {
      notes: 'Selected Take C for stronger lighting contrast',
      summary: '3/3 variants completed overnight'
    })
    assert.equal(report.completedCount, 3)
    assert.equal(report.winners.length, 3)
    assert.equal(report.winners[0]?.label, 'Take C')

    assert.equal(existsSync(statePath), true)
    const raw = JSON.parse(readFileSync(statePath, 'utf8')) as { version: number; batches: unknown[] }
    assert.equal(raw.version, 1)
    assert.equal(raw.batches.length, 1)

    const reloaded = new OvernightHuntManager({
      powerSaveAdapter: createMockPowerSaveAdapter().adapter,
      statePath
    })
    const listed = reloaded.listBatches()
    assert.equal(listed.length, 1)
    assert.equal(listed[0]?.batchId, batch.batchId)
    assert.equal(listed[0]?.status, 'completed')
    assert.equal(listed[0]?.dailiesReport?.winners[0]?.label, 'Take C')
    assert.equal(reloaded.getStatus(batch.batchId)?.title, 'Hero Opening Variant Hunt')
  })

  it('supports dryRun fast walkthrough and releases sleep blocker', async () => {
    const statePath = makeTempStatePath('overnight-dryrun.json')
    const mock = createMockPowerSaveAdapter()
    const manager = new OvernightHuntManager({
      powerSaveAdapter: mock.adapter,
      statePath
    })

    const batch = manager.startBatch({
      title: 'Dry Run Queue',
      dryRun: true,
      variants: [{ label: 'Dry 1' }, { label: 'Dry 2' }]
    })

    const done = await manager.waitForBatch(batch.batchId)
    assert.equal(done?.status, 'completed')
    assert.equal(done?.dryRun, true)
    assert.equal(done?.completedCount, 2)
    assert.equal(done?.progress, 100)
    assert.equal(manager.isSleepBlockerActive(), false)
    assert.equal(mock.stoppedIds.length, 1)
  })

  it('releases sleep blocker idempotently when batch is cancelled mid-flight', async () => {
    const statePath = makeTempStatePath('overnight-cancel.json')
    const mock = createMockPowerSaveAdapter()
    const manager = new OvernightHuntManager({
      powerSaveAdapter: mock.adapter,
      statePath
    })

    const batch = manager.startBatch(
      {
        title: 'Cancellable Hunt',
        variants: [{ label: 'V1' }, { label: 'V2' }, { label: 'V3' }]
      },
      async (_variant, ctx) => {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 500)
          ctx.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              reject(new Error('OVERNIGHT_CANCELLED'))
            },
            { once: true }
          )
        })
      }
    )

    assert.equal(manager.isSleepBlockerActive(), true)
    await new Promise((r) => setTimeout(r, 20))

    const cancelled = manager.cancelBatch(batch.batchId)
    assert.equal(cancelled?.status, 'cancelled')
    assert.equal(manager.isSleepBlockerActive(), false)

    const settled = await manager.waitForBatch(batch.batchId)
    assert.equal(settled?.status, 'cancelled')
    assert.equal(settled?.cancelledCount, 3)
    assert.equal(manager.isSleepBlockerActive(), false)
    assert.equal(mock.stoppedIds.length, 1)
    assert.deepEqual(mock.stoppedIds, mock.startedIds)
  })

  it('releases sleep blocker when executor throws unexpected exception', async () => {
    const statePath = makeTempStatePath('overnight-error.json')
    const mock = createMockPowerSaveAdapter()
    const manager = new OvernightHuntManager({
      powerSaveAdapter: mock.adapter,
      statePath
    })

    const batch = manager.startBatch(
      {
        title: 'Failing Hunt',
        stopOnError: true,
        variants: [{ label: 'Boom' }, { label: 'Never Runs' }]
      },
      async () => {
        throw new Error('simulated GPU out of memory')
      }
    )

    const failed = await manager.waitForBatch(batch.batchId)
    assert.equal(failed?.status, 'failed')
    assert.match(failed?.error || '', /simulated GPU out of memory/)
    assert.equal(failed?.failedCount, 1)
    assert.equal(failed?.variants[1]?.status, 'skipped')
    assert.equal(manager.isSleepBlockerActive(), false)
    assert.equal(mock.stoppedIds.length, 1)
    assert.deepEqual(mock.stoppedIds, mock.startedIds)
  })

  it('dispose() force-releases active sleep blocker and is idempotent', async () => {
    const statePath = makeTempStatePath('overnight-dispose.json')
    const mock = createMockPowerSaveAdapter()
    const manager = new OvernightHuntManager({
      powerSaveAdapter: mock.adapter,
      statePath
    })

    const batch = manager.startBatch(
      {
        title: 'Long Hunt',
        variants: [{ label: 'Slow' }]
      },
      async (_v, ctx) => {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 1000)
          ctx.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              resolve()
            },
            { once: true }
          )
        })
      }
    )

    assert.equal(manager.isSleepBlockerActive(), true)
    manager.dispose()
    manager.dispose()
    assert.equal(manager.isSleepBlockerActive(), false)
    assert.equal(mock.stoppedIds.length, 1)
    await manager.waitForBatch(batch.batchId)
    assert.equal(mock.stoppedIds.length, 1)
  })

  it('exposes shared singleton via getSharedOvernightHuntManager()', () => {
    const a = getSharedOvernightHuntManager()
    const b = getSharedOvernightHuntManager()
    assert.equal(a, b)
  })
})

describe('websiteSizzleFetcher (v2.4.0 SSRF guard & safe HTML extraction)', () => {
  it('blocks private, loopback, metadata, internal, credentialed, and non-HTTP URLs', async () => {
    const blockedUrls = [
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:8080/',
      'http://192.168.1.1/admin',
      'file:///etc/passwd',
      'http://10.0.0.5/',
      'http://172.16.0.1/',
      'http://100.64.0.1/',
      'http://0.0.0.0/',
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[::ffff:169.254.169.254]/',
      'http://[fe80::1]/',
      'http://[fc00::1]/',
      'http://localhost:3000/',
      'http://camera.local/',
      'http://billing.internal/',
      'https://admin:secret@example.com/',
      'ftp://example.com/archive.zip'
    ]

    for (const url of blockedUrls) {
      const res = await validatePublicSizzleUrl(url, false)
      assert.equal(res.ok, false, `Expected URL to be blocked: ${url}`)
    }
  })

  it('allows loopback only when allowLoopback=true while still blocking private/metadata IPs', async () => {
    const loop = await validatePublicSizzleUrl('http://127.0.0.1:8080/product', true)
    assert.equal(loop.ok, true)
    assert.deepEqual(loop.resolvedAddresses, ['127.0.0.1'])

    const meta = await validatePublicSizzleUrl('http://169.254.169.254/latest/meta-data/', true)
    assert.equal(meta.ok, false)

    const lan = await validatePublicSizzleUrl('http://192.168.1.1/', true)
    assert.equal(lan.ok, false)

    const mappedMeta = await validatePublicSizzleUrl('http://[::ffff:169.254.169.254]/', true)
    assert.equal(mappedMeta.ok, false)
  })

  it('fetches local product landing page with allowLoopback=true and extracts title, description, brandColor, headings, bullets', async () => {
    const htmlBody = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>AuroraLens Pro &mdash; Next-Gen Cinema Optics</title>
  <meta name="description" content="Ultra-lightweight anamorphic lens crafted for mobile filmmakers." />
  <meta name="theme-color" content="#FF5500" />
</head>
<body>
  <h1>Shoot Cinema Anywhere</h1>
  <h2>Why Creators Love AuroraLens</h2>
  <ul>
    <li>True 1.55x widescreen anamorphic flare</li>
    <li>Aerospace aluminum body at only 68g</li>
    <li>Zero distortion edge-to-edge sharpness</li>
  </ul>
</body>
</html>`

    const bigBody = `<!doctype html><html><head><title>Large</title></head><body>${'A'.repeat(4096)}</body></html>`

    const server = http.createServer((req, res) => {
      if (req.url === '/redirect-ok') {
        res.writeHead(302, { Location: '/landing' })
        res.end()
        return
      }
      if (req.url === '/redirect-ssrf') {
        res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' })
        res.end()
        return
      }
      if (req.url === '/huge') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(bigBody)
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(htmlBody)
    })

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address()
    assert.ok(addr && typeof addr === 'object')
    const baseUrl = `http://127.0.0.1:${addr.port}`

    try {
      const snap = await fetchSafeWebsiteSnapshot(`${baseUrl}/redirect-ok`, {
        allowLoopback: true,
        timeoutMs: 4000
      })

      assert.equal(snap.statusCode, 200)
      assert.equal(snap.finalUrl, `${baseUrl}/landing`)
      assert.deepEqual(snap.redirectChain, [`${baseUrl}/redirect-ok`])
      assert.equal(snap.truncated, false)
      assert.match(snap.title, /AuroraLens Pro/)
      assert.equal(snap.description, 'Ultra-lightweight anamorphic lens crafted for mobile filmmakers.')
      assert.equal(snap.brandColor, '#ff5500')
      assert.deepEqual(snap.headings, ['Shoot Cinema Anywhere', 'Why Creators Love AuroraLens'])
      assert.deepEqual(snap.bullets, [
        'True 1.55x widescreen anamorphic flare',
        'Aerospace aluminum body at only 68g',
        'Zero distortion edge-to-edge sharpness'
      ])
      assert.ok(snap.rawHtmlSnippet.includes('AuroraLens Pro'))

      // Redirect to cloud metadata must be blocked by SSRF guard on hop 2
      await assert.rejects(
        fetchSafeWebsiteSnapshot(`${baseUrl}/redirect-ssrf`, { allowLoopback: true }),
        /SSRF_BLOCKED/
      )

      // Streaming byte limit truncates cleanly
      const truncatedSnap = await fetchSafeWebsiteSnapshot(`${baseUrl}/huge`, {
        allowLoopback: true,
        maxBytes: 256
      })
      assert.equal(truncatedSnap.truncated, true)
      assert.equal(truncatedSnap.byteLength, 256)
      assert.equal(truncatedSnap.title, 'Large')
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})
