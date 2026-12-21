// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (Fang Zhiwei) (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.4.0 模型下载管理与 HTTP Range 断点续传全链路单元测试。
 *
 * 运行命令：
 *   node --test --experimental-strip-types apps/desktop/src/main/__tests__/modelDownloadResume.test.ts
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import * as http from 'node:http'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'electron') {
      const stub = `import { tmpdir } from 'node:os';
export const app = { getPath: () => tmpdir(), isPackaged: false, getAppPath: () => process.cwd(), getVersion: () => '2.4.0' };
export const shell = { openPath: async () => '', showItemInFolder: () => {} };
export default { app, shell };`
      return {
        url: `data:text/javascript;base64,${Buffer.from(stub, 'utf8').toString('base64')}`,
        shortCircuit: true
      }
    }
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

const { TelaDownloadEngine } = await import('../telaDownloadEngine')
const { DesktopModelManager } = await import('../modelManager')

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

function makeSandbox(prefix: string): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), `directcut-dl-resume-${prefix}-`))
  return {
    dir,
    cleanup: () => {
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch {
        // ignore temp cleanup failure
      }
    }
  }
}

interface RangeServerStats {
  requests: Array<{ url: string; range?: string; method?: string }>
  bytesSent: number
}

async function startRangeMockServer(
  payload: Buffer,
  options?: {
    chunkSize?: number
    delayMs?: number
    dropOnceAfterBytes?: number
    dropOnRequestCount?: number
  }
): Promise<{ baseUrl: string; stats: RangeServerStats; close: () => Promise<void> }> {
  const stats: RangeServerStats = { requests: [], bytesSent: 0 }
  let droppedOnce = false
  const chunkSize = options?.chunkSize ?? 8 * 1024
  const delayMs = options?.delayMs ?? 12

  const server = http.createServer((req, res) => {
    const range = req.headers.range
    stats.requests.push({ url: req.url || '/', range: typeof range === 'string' ? range : undefined, method: req.method })

    if (req.method === 'HEAD') {
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(payload.length),
        'Accept-Ranges': 'bytes'
      })
      res.end()
      return
    }

    let start = 0
    let end = payload.length - 1
    let status = 200
    if (typeof range === 'string') {
      const m = /^bytes=(\d+)-(\d*)$/.exec(range.trim())
      if (!m) {
        res.writeHead(416, { 'Content-Range': `bytes */${payload.length}` })
        res.end()
        return
      }
      start = Number(m[1])
      end = m[2] ? Math.min(payload.length - 1, Number(m[2])) : payload.length - 1
      if (start >= payload.length || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${payload.length}` })
        res.end()
        return
      }
      status = 206
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1)
    }
    if (status === 206) {
      headers['Content-Range'] = `bytes ${start}-${end}/${payload.length}`
    }
    res.writeHead(status, headers)

    const shouldDrop =
      !droppedOnce &&
      options?.dropOnceAfterBytes !== undefined &&
      (!options.dropOnRequestCount || stats.requests.filter((r) => r.method === 'GET').length >= options.dropOnRequestCount)

    let pos = start
    let sentThisReq = 0
    const sendNext = (): void => {
      if (res.destroyed || res.writableEnded) return
      if (pos > end) {
        res.end()
        return
      }
      const nextEnd = Math.min(end, pos + chunkSize - 1)
      const slice = payload.subarray(pos, nextEnd + 1)
      res.write(slice)
      pos = nextEnd + 1
      sentThisReq += slice.length
      stats.bytesSent += slice.length
      if (shouldDrop && sentThisReq >= (options?.dropOnceAfterBytes ?? 0)) {
        droppedOnce = true
        setTimeout(() => res.destroy(), 5)
        return
      }
      setTimeout(sendNext, delayMs)
    }
    sendNext()
  })

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', () => resolveListen()))
  const addr = server.address() as { port: number }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    stats,
    close: async () => {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
    }
  }
}

describe('v2.4.0 model download manager & HTTP Range resume', () => {
  it('1) pause preserves .part, resume sends Range header and finishes with matching SHA-256', async () => {
    const sb = makeSandbox('pause-resume')
    const payload = Buffer.alloc(160 * 1024)
    for (let i = 0; i < payload.length; i++) payload[i] = (i * 31 + 7) & 0xff
    const expectedSha = sha256Hex(payload)
    const server = await startRangeMockServer(payload, { chunkSize: 16 * 1024, delayMs: 25 })

    try {
      const targetPath = join(sb.dir, 'test_model.bin')
      const queuePath = join(sb.dir, 'download-queue.json')
      let pausedTriggered = false
      const engine = new TelaDownloadEngine({
        queueStatePath: queuePath,
        network: { maxConcurrentFiles: 1, chunkConcurrency: 1, chunkSizeBytes: 512 * 1024, maxBytesPerSec: 0 },
        diskReserveBytes: 0,
        onProgress: (ev) => {
          if (!pausedTriggered && ev.task.state === 'downloading' && ev.task.downloadedBytes >= 32 * 1024) {
            pausedTriggered = true
            engine.pauseTask(ev.task.id)
          }
        }
      })

      const t = engine.enqueue({
        id: 'dl_pause_test',
        kind: 'local_ai_model',
        label: 'Test Pause Model',
        url: `${server.baseUrl}/test_model.bin`,
        targetPath,
        filename: 'test_model.bin',
        expectedSha256: expectedSha,
        allowLocalhost: true
      })

      const paused = await engine.waitForTask(t.id)
      assert.equal(paused.state, 'paused')
      assert.ok(paused.downloadedBytes >= 32 * 1024, `expected >=32KB downloaded, got ${paused.downloadedBytes}`)
      assert.ok(existsSync(`${targetPath}.part`), '.part must be retained after pause')
      const partSizeAtPause = statSync(`${targetPath}.part`).size
      assert.ok(partSizeAtPause >= 32 * 1024)

      assert.equal(engine.resumeTask(t.id), true)
      const done = await engine.waitForTask(t.id)
      assert.equal(done.state, 'completed')
      assert.equal(sha256Hex(readFileSync(targetPath)), expectedSha)

      const rangeReq = server.stats.requests.find((r) => r.method === 'GET' && r.range && r.range !== 'bytes=0-0')
      assert.ok(rangeReq, 'expected Range GET request on resume')
      assert.equal(rangeReq?.range, `bytes=${partSizeAtPause}-`)
    } finally {
      await server.close()
      sb.cleanup()
    }
  })

  it('2) pause + mirror switch seamlessly resumes existing .part from Server B', async () => {
    const sb = makeSandbox('mirror-switch')
    const payload = Buffer.alloc(128 * 1024)
    for (let i = 0; i < payload.length; i++) payload[i] = (i * 17 + 13) & 0xff
    const expectedSha = sha256Hex(payload)
    const serverA = await startRangeMockServer(payload, { chunkSize: 16 * 1024, delayMs: 25 })
    const serverB = await startRangeMockServer(payload, { chunkSize: 16 * 1024, delayMs: 5 })

    try {
      let useMirror = false
      let didPause = false
      const targetPath = join(sb.dir, 'mirror_model.bin')
      const engine = new TelaDownloadEngine({
        queueStatePath: join(sb.dir, 'download-queue.json'),
        network: { maxConcurrentFiles: 1, chunkConcurrency: 1, chunkSizeBytes: 512 * 1024, maxBytesPerSec: 0 },
        diskReserveBytes: 0,
        resolveTaskUrl: () => ({
          url: `${useMirror ? serverB.baseUrl : serverA.baseUrl}/mirror_model.bin`,
          allowLocalhost: true
        }),
        onProgress: (ev) => {
          if (!didPause && ev.task.state === 'downloading' && ev.task.downloadedBytes >= 32 * 1024) {
            didPause = true
            engine.pauseTask(ev.task.id)
          }
        }
      })

      const t = engine.enqueue({
        id: 'dl_mirror_switch',
        kind: 'model_file',
        label: 'Mirror Switch Model',
        url: `${serverA.baseUrl}/mirror_model.bin`,
        targetPath,
        filename: 'mirror_model.bin',
        expectedSha256: expectedSha,
        allowLocalhost: true
      })

      const paused = await engine.waitForTask(t.id)
      assert.equal(paused.state, 'paused')
      const partBytes = statSync(`${targetPath}.part`).size
      assert.ok(partBytes > 0)

      useMirror = true
      assert.equal(engine.resumeTask(t.id), true)
      const done = await engine.waitForTask(t.id)
      assert.equal(done.state, 'completed')
      assert.equal(sha256Hex(readFileSync(targetPath)), expectedSha)

      const bRangeReq = serverB.stats.requests.find((r) => r.method === 'GET' && r.range && r.range !== 'bytes=0-0')
      assert.ok(bRangeReq, 'expected Server B to receive resumed Range request')
      assert.equal(bRangeReq?.range, `bytes=${partBytes}-`)
    } finally {
      await serverA.close()
      await serverB.close()
      sb.cleanup()
    }
  })

  it('3) mid-stream network drop keeps .part and retry completes via Range resume', async () => {
    const sb = makeSandbox('drop-retry')
    const payload = Buffer.alloc(128 * 1024)
    for (let i = 0; i < payload.length; i++) payload[i] = (i * 23 + 3) & 0xff
    const expectedSha = sha256Hex(payload)
    const server = await startRangeMockServer(payload, { chunkSize: 16 * 1024, delayMs: 8, dropOnceAfterBytes: 48 * 1024 })

    try {
      const targetPath = join(sb.dir, 'drop_model.bin')
      const engine = new TelaDownloadEngine({
        queueStatePath: join(sb.dir, 'download-queue.json'),
        network: { maxConcurrentFiles: 1, chunkConcurrency: 1, chunkSizeBytes: 512 * 1024, maxBytesPerSec: 0 },
        diskReserveBytes: 0,
        maxTransientRetries: 0
      })

      const t = engine.enqueue({
        id: 'dl_drop_test',
        kind: 'local_ai_model',
        label: 'Drop Model',
        url: `${server.baseUrl}/drop_model.bin`,
        targetPath,
        filename: 'drop_model.bin',
        expectedSha256: expectedSha,
        allowLocalhost: true
      })

      const failed = await engine.waitForTask(t.id)
      assert.equal(failed.state, 'failed')
      assert.ok(existsSync(`${targetPath}.part`), '.part must be retained after network interruption')
      const partBytes = statSync(`${targetPath}.part`).size
      assert.ok(partBytes >= 32 * 1024)

      assert.equal(engine.retryTask(t.id), true)
      const done = await engine.waitForTask(t.id)
      assert.equal(done.state, 'completed')
      assert.equal(sha256Hex(readFileSync(targetPath)), expectedSha)
    } finally {
      await server.close()
      sb.cleanup()
    }
  })

  it('4) DesktopModelManager pauseAll / resumeAll / orphan recovery / clearFinishedDownloads', async () => {
    const sb = makeSandbox('desktop-mgr')
    const prevCache = process.env.DIRECTCUT_CACHE_DIR
    const prevBase = process.env.DIRECTCUT_MODEL_BASE_URL
    const payload = Buffer.alloc(96 * 1024)
    for (let i = 0; i < payload.length; i++) payload[i] = (i * 11 + 5) & 0xff
    const expectedSha = sha256Hex(payload)
    const server = await startRangeMockServer(payload, { chunkSize: 16 * 1024, delayMs: 20 })

    try {
      process.env.DIRECTCUT_CACHE_DIR = sb.dir
      process.env.DIRECTCUT_MODEL_BASE_URL = server.baseUrl
      const modelsDir = join(sb.dir, 'Models')
      mkdirSync(modelsDir, { recursive: true })

      // 模拟重启前遗留的孤儿 downloading 任务 + 已有 .part
      const targetPath = join(modelsDir, 'face_detection_yunet_2023mar.onnx')
      const partialBuf = payload.subarray(0, 32 * 1024)
      writeFileSync(`${targetPath}.part`, partialBuf)
      writeFileSync(
        join(modelsDir, 'download-queue.json'),
        JSON.stringify(
          {
            schemaVersion: 1,
            updatedAt: new Date().toISOString(),
            activeCount: 1,
            queuedCount: 0,
            pausedCount: 0,
            totalBytes: payload.length,
            downloadedBytes: partialBuf.length,
            aggregateSpeedBytesPerSec: 0,
            tasks: [
              {
                id: 'local_model:onnx-yunet-face',
                kind: 'local_ai_model',
                modelId: 'onnx-yunet-face',
                label: 'YuNet Face Detector (ONNX)',
                url: `${server.baseUrl}/face_detection_yunet_2023mar.onnx`,
                targetPath,
                partPath: `${targetPath}.part`,
                filename: 'face_detection_yunet_2023mar.onnx',
                expectedSha256: expectedSha,
                state: 'downloading',
                totalBytes: payload.length,
                downloadedBytes: partialBuf.length,
                speedBytesPerSec: 0,
                etaSec: null,
                progress: partialBuf.length / payload.length,
                supportsRange: true,
                chunks: [],
                allowLocalhost: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ]
          },
          null,
          2
        )
      )

      const mgr = new DesktopModelManager(() => {})
      const snap0 = mgr.getSnapshot()
      // restoreQueue({ autoResume: false }) 应将孤儿 downloading 安全规整为 paused
      assert.equal(snap0.queue.pausedCount, 1)
      assert.equal(snap0.items.find((i) => i.id === 'onnx-yunet-face')?.downloading?.state, 'paused')

      const resPause = mgr.pauseDownload()
      assert.equal(resPause.ok, true)

      const resResume = mgr.resumeDownload()
      assert.equal(resResume.resumed, 1)
      const done = await mgr.downloadModel('onnx-yunet-face')
      assert.equal(done.ok, true)
      assert.equal(sha256Hex(readFileSync(targetPath)), expectedSha)

      const cleared = mgr.clearFinishedDownloads()
      assert.equal(cleared.cleared, 1)
      assert.equal(cleared.snapshot.queue.tasks.length, 0)
    } finally {
      if (prevCache === undefined) delete process.env.DIRECTCUT_CACHE_DIR
      else process.env.DIRECTCUT_CACHE_DIR = prevCache
      if (prevBase === undefined) delete process.env.DIRECTCUT_MODEL_BASE_URL
      else process.env.DIRECTCUT_MODEL_BASE_URL = prevBase
      await server.close()
      sb.cleanup()
    }
  })
})
