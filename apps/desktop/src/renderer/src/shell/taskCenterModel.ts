// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type { ExportQueueJob } from '../../../preload/index.d'
import { explainRenderFailure } from '../../../shared/renderFailureExplainer'
import type { DownloadTask } from '../../../shared/telaEngineTypes'
import type { AppLanguage } from '../i18n'
import type { RenderJob } from '../studio/studioTypes'

export type TaskCenterKind = 'render' | 'export' | 'download'
export type TaskCenterFilter = 'all' | TaskCenterKind
export type TaskCenterTone = 'neutral' | 'active' | 'success' | 'warning' | 'danger'
export type TaskCenterSettingsTarget = 'engine' | 'model' | 'storage' | 'providers'
export type TaskCenterAction =
  | 'cancel'
  | 'pause'
  | 'resume'
  | 'retry'
  | 'reveal'
  | 'locate'
  | 'open-engine'
  | 'open-model'
  | 'open-storage'
  | 'open-providers'

export interface TaskCenterFailure {
  title: string
  explanation: string
  rawDetail: string
}

interface TaskCenterItemBase {
  key: string
  title: string
  statusLabel: string
  tone: TaskCenterTone
  active: boolean
  attention: boolean
  progressPct: number | null
  meta: string[]
  failure: TaskCenterFailure | null
  actions: TaskCenterAction[]
}

export type TaskCenterItem = TaskCenterItemBase &
  (
    | { kind: 'render'; job: RenderJob }
    | { kind: 'export'; job: ExportQueueJob }
    | { kind: 'download'; job: DownloadTask }
  )

export interface TaskCenterSummary {
  items: TaskCenterItem[]
  counts: Record<TaskCenterFilter, number>
  activeCount: number
  attentionCount: number
}

const STATUS_ZH = {
  queued: '排队等待',
  running: '运行中',
  rendering: '生成中',
  exporting: '导出中',
  downloading: '下载中',
  verifying: '校验中',
  extracting: '解压中',
  paused: '已暂停',
  completed: '已完成',
  failed: '需要处理',
  cancelled: '已取消'
} as const

const STATUS_EN = {
  queued: 'Queued',
  running: 'Running',
  rendering: 'Generating',
  exporting: 'Exporting',
  downloading: 'Downloading',
  verifying: 'Verifying',
  extracting: 'Extracting',
  paused: 'Paused',
  completed: 'Completed',
  failed: 'Needs attention',
  cancelled: 'Cancelled'
} as const

const EXPORT_STAGE_ZH: Record<string, string> = {
  queued: '等待导出',
  waiting_gpu: '等待 GPU',
  preparing: '准备时间线',
  encoding: '编码中',
  rendering: '合成画面',
  compositing: '合成画面',
  audio: '处理音频',
  loudness: '处理响度',
  muxing: '封装媒体',
  writing: '写入文件',
  finalizing: '完成封装',
  cancelling: '正在取消'
}

const EXPORT_STAGE_EN: Record<string, string> = {
  queued: 'Waiting to export',
  waiting_gpu: 'Waiting for GPU',
  preparing: 'Preparing timeline',
  encoding: 'Encoding',
  rendering: 'Compositing frames',
  compositing: 'Compositing frames',
  audio: 'Processing audio',
  loudness: 'Processing loudness',
  muxing: 'Muxing media',
  writing: 'Writing file',
  finalizing: 'Finalizing file',
  cancelling: 'Cancelling'
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)))
}

function uniqueActions(actions: TaskCenterAction[]): TaskCenterAction[] {
  return [...new Set(actions)]
}

function renderFailureLang(language: AppLanguage): 'zh' | 'en' | 'ja' | 'ko' {
  if (language === 'zh-CN') return 'zh'
  if (language === 'ja' || language === 'ko') return language
  return 'en'
}

export function formatTaskEta(seconds: number | null | undefined, language: AppLanguage): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return ''
  const zh = language === 'zh-CN'
  if (seconds < 1) return zh ? '即将完成' : 'Almost done'
  const rounded = Math.max(1, Math.ceil(seconds))
  if (rounded < 60) return zh ? `约 ${rounded} 秒` : `~${rounded}s`
  const minutes = Math.floor(rounded / 60)
  const secs = rounded % 60
  return zh
    ? `约 ${minutes} 分${secs > 0 ? ` ${secs} 秒` : ''}`
    : `~${minutes}m${secs > 0 ? ` ${secs}s` : ''}`
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${Math.round(bytes)} B`
}

export function formatDownloadSpeed(bytesPerSec: number): string {
  const value = formatBytes(bytesPerSec)
  return value ? `${value}/s` : ''
}

function exportStageLabel(stage: string, language: AppLanguage): string {
  const key = String(stage || '').trim().toLowerCase()
  if (!key || ['done', 'failed', 'cancelled'].includes(key)) return ''
  return (language === 'zh-CN' ? EXPORT_STAGE_ZH : EXPORT_STAGE_EN)[key] || stage
}

function explainExportFailure(rawError: string, language: AppLanguage): TaskCenterFailure {
  const zh = language === 'zh-CN'
  if (/\bENOSPC\b|no space left|insufficient (?:disk )?space|disk[_\s-]?full|磁盘空间不足/i.test(rawError)) {
    return {
      title: zh ? '磁盘空间不足' : 'Insufficient disk space',
      explanation: zh
        ? '导出结果或临时文件未能完整写入。请回到交付页更换输出位置或清理空间后再导出。'
        : 'The export or its temporary files could not be written. Return to Delivery to choose another destination or free up space.',
      rawDetail: rawError
    }
  }
  if (/\bEACCES\b|\bEPERM\b|permission denied|access denied|没有权限|权限不足/i.test(rawError)) {
    return {
      title: zh ? '输出位置没有写入权限' : 'No write access to destination',
      explanation: zh
        ? '应用无法写入当前输出位置。请回到交付页选择你有权限访问的目录。'
        : 'DirectCut cannot write to this destination. Return to Delivery and choose a folder you can access.',
      rawDetail: rawError
    }
  }
  if (/codec|encoder|decoder|not supported|invalid argument|编码器|编解码|不支持/i.test(rawError)) {
    return {
      title: zh ? '导出格式或编码设置未完成' : 'Export format or codec failed',
      explanation: zh
        ? '当前编码路径未能完成。请回到交付页检查格式、编码器和素材兼容性，再决定是否重新导出。'
        : 'The selected encoding path did not finish. Return to Delivery to review the format, codec, and source compatibility.',
      rawDetail: rawError
    }
  }
  return {
    title: zh ? '导出未完成' : 'Export did not finish',
    explanation: zh
      ? '导出任务已停止。请回到交付页检查时间线、输出设置与目标文件；原始错误已保留在下方。'
      : 'The export stopped. Return to Delivery to review the timeline, output settings, and destination; the original error is preserved below.',
    rawDetail: rawError
  }
}

export function explainDownloadFailure(task: DownloadTask, language: AppLanguage): TaskCenterFailure {
  const zh = language === 'zh-CN'
  const rawDetail = [task.errorCode, task.errorMessage].filter(Boolean).join(' · ')
  const copy: Record<string, [string, string]> = zh
    ? {
        INSUFFICIENT_DISK_SPACE: ['磁盘空间不足', '目标目录剩余空间不足，下载尚未完成。可打开下载与存储设置更换目录，或清理空间后重试。'],
        SHA256_MISMATCH: ['文件校验未通过', '下载文件与预期校验值不一致。为避免使用损坏模型，任务已停止；可重试重新获取文件。'],
        HTTP_ERROR: ['下载服务返回错误', '远端服务没有提供预期文件。可稍后重试，或回到模型管理确认下载来源。'],
        NETWORK_ERROR: ['网络连接中断', '下载过程中网络连接失败。恢复网络后可直接重试，已有断点信息会继续保留。'],
        UNTRUSTED_URL: ['下载地址未通过安全检查', '该来源不符合下载安全策略。请回到模型管理选择受信任的来源。'],
        HTML_RESPONSE: ['下载内容不是模型文件', '远端返回了网页而不是预期文件。请检查下载来源，或稍后重试。'],
        EXTRACT_FAILED: ['模型包解压失败', '文件已下载，但未能正确解压。可检查磁盘空间和目录权限后重试。'],
        IO_ERROR: ['本地文件读写失败', '应用无法完成本地文件操作。请检查目录权限、磁盘状态和文件占用情况。'],
        CANCELLED: ['下载已中止', '任务在完成前被中止。需要时可重新继续下载。']
      }
    : {
        INSUFFICIENT_DISK_SPACE: ['Insufficient disk space', 'The destination does not have enough free space. Open Downloads & Storage to choose another folder, or free up space and retry.'],
        SHA256_MISMATCH: ['File verification failed', 'The downloaded file does not match its expected checksum. The task stopped to protect your model library; retry to fetch it again.'],
        HTTP_ERROR: ['Download server error', 'The remote service did not provide the expected file. Retry later or review the source in Model Manager.'],
        NETWORK_ERROR: ['Network connection interrupted', 'The connection failed during download. Once the network recovers, retry while preserving available resume data.'],
        UNTRUSTED_URL: ['Download source blocked', 'This source does not pass the download safety policy. Choose a trusted source in Model Manager.'],
        HTML_RESPONSE: ['Unexpected download content', 'The server returned a web page instead of the expected file. Review the source or retry later.'],
        EXTRACT_FAILED: ['Package extraction failed', 'The file downloaded but could not be extracted. Check disk space and folder permissions before retrying.'],
        IO_ERROR: ['Local file operation failed', 'DirectCut could not finish a local file operation. Check folder permissions, disk health, and file locks.'],
        CANCELLED: ['Download stopped', 'The task stopped before completion. Resume it when you are ready.']
      }
  const [title, explanation] = copy[task.errorCode || ''] || [
    zh ? '下载未完成' : 'Download did not finish',
    zh
      ? '任务已停止。可展开技术详情排查原因，或回到对应模型管理页面检查来源与目录。'
      : 'The task stopped. Expand the technical detail or open the related model settings to review its source and destination.'
  ]
  return { title, explanation, rawDetail: rawDetail || (zh ? '未提供技术错误详情' : 'No technical error detail provided') }
}

function renderToItem(job: RenderJob, language: AppLanguage): TaskCenterItem {
  const zh = language === 'zh-CN'
  const active = job.status === 'queued' || job.status === 'running'
  const failed = job.status === 'failed'
  const explained = failed ? explainRenderFailure(job.error || '', renderFailureLang(language)) : null
  const actions: TaskCenterAction[] = []
  if (active) actions.push('cancel')
  if (job.shotId) actions.push('locate')
  if (explained) {
    if (explained.category === 'engine_not_configured') actions.push('open-engine')
    if (explained.category === 'missing_model_weights') actions.push('open-model')
    if (explained.category === 'disk_full') actions.push('open-storage')
    if (explained.category === 'provider_auth_or_quota') actions.push('open-providers')
  }
  const statusLabel =
    job.status === 'running'
      ? (zh ? STATUS_ZH.rendering : STATUS_EN.rendering)
      : (zh ? STATUS_ZH : STATUS_EN)[job.status]
  return {
    kind: 'render',
    job,
    key: `render:${job.jobId}`,
    title: job.label || `${job.shotId} · ${job.tier}`,
    statusLabel,
    tone: failed ? 'danger' : active ? 'active' : job.status === 'completed' ? 'success' : 'neutral',
    active,
    attention: failed,
    progressPct: null,
    meta: [
      job.tier,
      ...(job.wallSec > 0 ? [`${job.wallSec.toFixed(1)}s`] : []),
      ...(job.outputPath ? [job.outputPath] : [])
    ],
    failure: explained
      ? { title: explained.title, explanation: explained.explanation, rawDetail: explained.rawDetail }
      : null,
    actions: uniqueActions(actions)
  }
}

function exportToItem(job: ExportQueueJob, language: AppLanguage): TaskCenterItem {
  const zh = language === 'zh-CN'
  const active = job.status === 'running' || job.status === 'queued'
  const failed = job.status === 'failed'
  const progressPct = active ? clampPct((job.progress ?? 0) * 100) : null
  const stage = active ? exportStageLabel(job.stage, language) : ''
  const eta = job.status === 'running' ? formatTaskEta(job.etaSec, language) : ''
  const statusLabel =
    job.status === 'running'
      ? (zh ? STATUS_ZH.exporting : STATUS_EN.exporting)
      : job.status === 'done'
        ? (zh ? STATUS_ZH.completed : STATUS_EN.completed)
        : (zh ? STATUS_ZH : STATUS_EN)[job.status]
  const meta = [`${job.width}×${job.height}`, job.format.toUpperCase()]
  if (stage) meta.push(stage)
  if (eta) meta.push(zh ? `剩余 ${eta}` : `${eta} left`)
  const bytes = formatBytes(job.bytes ?? 0)
  if (job.status === 'done' && bytes) meta.push(bytes)
  return {
    kind: 'export',
    job,
    key: `export:${job.jobId}`,
    title: job.filename || job.outputPath || job.jobId,
    statusLabel,
    tone: failed ? 'danger' : active ? 'active' : job.status === 'done' ? 'success' : 'neutral',
    active,
    attention: failed,
    progressPct,
    meta,
    failure: failed ? explainExportFailure(job.error || '', language) : null,
    actions: uniqueActions([
      ...(active ? (['cancel'] as TaskCenterAction[]) : []),
      'locate',
      ...(job.status === 'done' && job.outputPath ? (['reveal'] as TaskCenterAction[]) : [])
    ])
  }
}

function downloadToItem(task: DownloadTask, language: AppLanguage): TaskCenterItem {
  const zh = language === 'zh-CN'
  const active = ['queued', 'downloading', 'verifying', 'extracting'].includes(task.state)
  const paused = task.state === 'paused'
  const failed = task.state === 'failed'
  const progressPct = active || paused ? clampPct((task.progress ?? 0) * 100) : null
  const speed = task.state === 'downloading' ? formatDownloadSpeed(task.speedBytesPerSec) : ''
  const eta = task.state === 'downloading' ? formatTaskEta(task.etaSec, language) : ''
  const transferred = formatBytes(task.downloadedBytes)
  const total = formatBytes(task.totalBytes)
  const meta = [
    ...(transferred && total ? [`${transferred} / ${total}`] : total ? [total] : []),
    ...(speed ? [speed] : []),
    ...(eta ? [zh ? `剩余 ${eta}` : `${eta} left`] : []),
    ...(!transferred && !total && !speed && !eta ? [task.filename] : [])
  ]
  return {
    kind: 'download',
    job: task,
    key: `download:${task.id}`,
    title: task.label || task.filename,
    statusLabel: (zh ? STATUS_ZH : STATUS_EN)[task.state],
    tone: failed ? 'danger' : paused ? 'warning' : active ? 'active' : task.state === 'completed' ? 'success' : 'neutral',
    active,
    attention: failed,
    progressPct,
    meta,
    failure: failed ? explainDownloadFailure(task, language) : null,
    actions: uniqueActions([
      ...(task.state === 'downloading' || task.state === 'queued' ? (['pause'] as TaskCenterAction[]) : []),
      ...(paused ? (['resume'] as TaskCenterAction[]) : []),
      ...(failed ? (['retry'] as TaskCenterAction[]) : []),
      ...(active || paused ? (['cancel'] as TaskCenterAction[]) : []),
      'locate',
      ...(task.state === 'completed' && task.targetPath ? (['reveal'] as TaskCenterAction[]) : []),
      ...(failed && (task.errorCode === 'INSUFFICIENT_DISK_SPACE' || task.errorCode === 'EXTRACT_FAILED' || task.errorCode === 'IO_ERROR')
        ? (['open-storage'] as TaskCenterAction[])
        : [])
    ])
  }
}

export function buildTaskCenterSummary(input: {
  language: AppLanguage
  renderJobs: RenderJob[]
  exportJobs: ExportQueueJob[]
  downloadTasks: DownloadTask[]
}): TaskCenterSummary {
  const items: TaskCenterItem[] = [
    ...input.exportJobs.map((job) => exportToItem(job, input.language)),
    ...input.renderJobs.map((job) => renderToItem(job, input.language)),
    ...input.downloadTasks.map((task) => downloadToItem(task, input.language))
  ]
  return {
    items,
    counts: {
      all: items.length,
      render: input.renderJobs.length,
      export: input.exportJobs.length,
      download: input.downloadTasks.length
    },
    activeCount: items.filter((item) => item.active).length,
    attentionCount: items.filter((item) => item.attention).length
  }
}

export function filterTaskCenterItems(items: TaskCenterItem[], filter: TaskCenterFilter): TaskCenterItem[] {
  return filter === 'all' ? items : items.filter((item) => item.kind === filter)
}
