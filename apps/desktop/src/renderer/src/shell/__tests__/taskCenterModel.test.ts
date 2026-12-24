// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { ExportQueueJob } from '../../../../preload/index.d.ts'
import type { DownloadTask } from '../../../../shared/telaEngineTypes.ts'
import type { RenderJob } from '../../studio/studioTypes.ts'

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
  buildTaskCenterSummary,
  explainDownloadFailure,
  filterTaskCenterItems,
  formatTaskEta
} = await import('../taskCenterModel.ts')

function renderJob(patch: Partial<RenderJob> = {}): RenderJob {
  return {
    jobId: 'render-1',
    shotId: 'SHOT-01',
    label: 'Opening shot',
    tier: 'draft',
    status: 'running',
    outputPath: '',
    logPath: '',
    wallSec: 0,
    error: '',
    ...patch
  }
}

function exportJob(patch: Partial<ExportQueueJob> = {}): ExportQueueJob {
  return {
    jobId: 'export-1',
    filename: 'Final Film.mp4',
    outputPath: 'E:/delivery/Final Film.mp4',
    format: 'mp4',
    codec: 'h264',
    width: 1920,
    height: 1080,
    status: 'running',
    progress: 0.42,
    stage: 'encoding',
    etaSec: 65,
    createdAt: 1,
    ...patch
  }
}

function downloadTask(patch: Partial<DownloadTask> = {}): DownloadTask {
  return {
    id: 'download-1',
    kind: 'model_file',
    label: 'Draft Video Model',
    url: 'https://example.invalid/model.zip',
    targetPath: 'E:/models/model.zip',
    partPath: 'E:/models/model.zip.part',
    filename: 'model.zip',
    packIds: ['h3_fl2va'],
    state: 'downloading',
    totalBytes: 200 * 1024 * 1024,
    downloadedBytes: 50 * 1024 * 1024,
    speedBytesPerSec: 1024 * 1024,
    etaSec: 150,
    progress: 0.25,
    supportsRange: true,
    chunks: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...patch
  }
}

function summarize({
  renders = [] as RenderJob[],
  exports = [] as ExportQueueJob[],
  downloads = [] as DownloadTask[]
} = {}) {
  return buildTaskCenterSummary({
    language: 'zh-CN',
    renderJobs: renders,
    exportJobs: exports,
    downloadTasks: downloads
  })
}

describe('Shared task center read model', () => {
  it('uses plain-language states and preserves real export stage, progress, and ETA', () => {
    const summary = summarize({
      renders: [renderJob()],
      exports: [exportJob()],
      downloads: [downloadTask({ state: 'verifying', progress: 1, etaSec: null })]
    })
    assert.equal(summary.activeCount, 3)
    assert.equal(summary.attentionCount, 0)
    assert.deepEqual(summary.counts, { all: 3, render: 1, export: 1, download: 1 })
    const render = summary.items.find((item) => item.kind === 'render')
    const exported = summary.items.find((item) => item.kind === 'export')
    const download = summary.items.find((item) => item.kind === 'download')
    assert.equal(render?.statusLabel, '生成中')
    assert.equal(render?.progressPct, null)
    assert.equal(exported?.statusLabel, '导出中')
    assert.equal(exported?.progressPct, 42)
    assert.ok(exported?.meta.includes('编码中'))
    assert.ok(exported?.meta.includes('剩余 约 1 分 5 秒'))
    assert.equal(download?.statusLabel, '校验中')
  })

  it('explains AI failures and exposes only navigation/settings actions that exist', () => {
    const summary = summarize({
      renders: [
        renderJob({
          status: 'failed',
          error: 'ENOENT: E:/models/required.safetensors not found; missing model weight'
        })
      ]
    })
    const item = summary.items[0]
    assert.equal(item.statusLabel, '需要处理')
    assert.equal(item.attention, true)
    assert.equal(item.failure?.title, '缺少模型权重文件')
    assert.match(item.failure?.rawDetail || '', /required\.safetensors/)
    assert.deepEqual(item.actions, ['locate', 'open-model'])
    assert.ok(!item.actions.includes('retry'))
    assert.ok(!item.actions.includes('pause'))

    const oom = summarize({
      renders: [renderJob({ status: 'failed', error: 'CUDA out of memory' })]
    }).items[0]
    assert.equal(oom.failure?.title, '显存不足（OOM）')
    assert.deepEqual(oom.actions, ['locate'])
  })

  it('maps structured download failures to useful explanations and real repair controls', () => {
    const task = downloadTask({
      state: 'failed',
      errorCode: 'INSUFFICIENT_DISK_SPACE',
      errorMessage: 'Not enough free space at E:/models',
      progress: 0.25
    })
    const summary = summarize({ downloads: [task] })
    const item = summary.items[0]
    assert.equal(item.statusLabel, '需要处理')
    assert.equal(item.failure?.title, '磁盘空间不足')
    assert.match(item.failure?.explanation || '', /下载与存储设置/)
    assert.deepEqual(item.actions, ['retry', 'locate', 'open-storage'])
    assert.equal(summary.activeCount, 0)
    assert.equal(summary.attentionCount, 1)
    assert.equal(explainDownloadFailure(task, 'en').title, 'Insufficient disk space')
  })

  it('retains pause, resume, retry, reveal, and cancel capabilities by actual state', () => {
    const paused = summarize({ downloads: [downloadTask({ state: 'paused' })] }).items[0]
    assert.equal(paused.statusLabel, '已暂停')
    assert.deepEqual(paused.actions, ['resume', 'cancel', 'locate'])
    assert.equal(paused.attention, false)

    const completed = summarize({ downloads: [downloadTask({ state: 'completed', progress: 1 })] }).items[0]
    assert.equal(completed.statusLabel, '已完成')
    assert.deepEqual(completed.actions, ['locate', 'reveal'])

    const queued = summarize({ downloads: [downloadTask({ state: 'queued', progress: 0 })] }).items[0]
    assert.deepEqual(queued.actions, ['pause', 'cancel', 'locate'])
  })

  it('keeps export failures actionable without inventing a retry API', () => {
    const failed = summarize({
      exports: [exportJob({ status: 'failed', stage: 'failed', error: 'ENOSPC: no space left on device', etaSec: undefined })]
    }).items[0]
    assert.equal(failed.statusLabel, '需要处理')
    assert.equal(failed.failure?.title, '磁盘空间不足')
    assert.deepEqual(failed.actions, ['locate'])
    assert.ok(!failed.actions.includes('retry'))
    assert.ok(!failed.actions.includes('open-storage'))
  })

  it('preserves category counts when the selected filter has no visible rows', () => {
    const summary = summarize({ exports: [exportJob({ status: 'done', progress: 1, stage: 'done' })] })
    assert.equal(filterTaskCenterItems(summary.items, 'render').length, 0)
    assert.equal(filterTaskCenterItems(summary.items, 'export').length, 1)
    assert.equal(summary.counts.all, 1)
    assert.equal(summary.counts.render, 0)
    assert.equal(summary.counts.export, 1)
    assert.equal(summary.items[0].statusLabel, '已完成')
  })

  it('formats duration bounds consistently and falls back to English states', () => {
    assert.equal(formatTaskEta(undefined, 'zh-CN'), '')
    assert.equal(formatTaskEta(0, 'zh-CN'), '即将完成')
    assert.equal(formatTaskEta(12.2, 'en'), '~13s')
    assert.equal(formatTaskEta(60, 'en'), '~1m')
    const summary = buildTaskCenterSummary({
      language: 'en',
      renderJobs: [renderJob({ status: 'queued' })],
      exportJobs: [],
      downloadTasks: []
    })
    assert.equal(summary.items[0].statusLabel, 'Queued')
  })

  it('keeps GPU waiting and unknown ETA distinct from numeric zero', () => {
    const queued = summarize({
      exports: [exportJob({ status: 'queued', progress: 0, stage: 'queued', etaSec: undefined })]
    }).items[0]
    assert.equal(queued.statusLabel, '排队等待')
    assert.equal(queued.progressPct, 0)
    assert.ok(queued.meta.includes('等待导出'))
    assert.ok(!queued.meta.some((entry) => entry.includes('即将完成')))

    const waiting = summarize({
      exports: [exportJob({ status: 'running', progress: 0.08, stage: 'waiting_gpu', etaSec: Number.NaN })]
    }).items[0]
    assert.equal(waiting.progressPct, 8)
    assert.ok(waiting.meta.includes('等待 GPU'))
    assert.ok(!waiting.meta.some((entry) => entry.includes('剩余')))

    const finishing = summarize({ exports: [exportJob({ etaSec: 0 })] }).items[0]
    assert.ok(finishing.meta.includes('剩余 即将完成'))
  })

  it('limits verifying downloads to cancel and navigation, and retains checksum retry', () => {
    const verifying = summarize({
      downloads: [downloadTask({ state: 'verifying', progress: 0.99, etaSec: 0 })]
    }).items[0]
    assert.equal(verifying.statusLabel, '校验中')
    assert.deepEqual(verifying.actions, ['cancel', 'locate'])
    assert.ok(!verifying.actions.includes('pause'))

    const checksum = summarize({
      downloads: [downloadTask({ state: 'failed', errorCode: 'SHA256_MISMATCH', errorMessage: 'checksum mismatch' })]
    }).items[0]
    assert.equal(checksum.failure?.title, '文件校验未通过')
    assert.deepEqual(checksum.actions, ['retry', 'locate'])
    assert.ok(!checksum.actions.includes('open-storage'))

    const provider = summarize({
      renders: [renderJob({ status: 'failed', error: 'HTTP 429: rate limit exceeded' })]
    }).items[0]
    assert.equal(provider.failure?.title, '算力通道鉴权失败或额度不足')
    assert.deepEqual(provider.actions, ['locate', 'open-providers'])
  })
})
