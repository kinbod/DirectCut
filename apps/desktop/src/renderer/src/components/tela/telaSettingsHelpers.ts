// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type {
  DownloadAuthorizationResult,
  DownloadSourceMode,
  DownloadTaskState,
  EngineStatusSnapshot,
  ModelPackCategory,
  ModelPackStatus,
  ProxyMode,
  TelaModelSubdir
} from '../../../../shared/telaEngineTypes'
import type {
  TelaDownloadPacksRequest,
  TelaInstallVersionRequest
} from '../../../../shared/telaIpcTypes'

export interface PendingLicenseConfirmState {
  kind: 'install_version' | 'download_packs'
  authorization: DownloadAuthorizationResult
  installReq?: TelaInstallVersionRequest
  downloadReq?: TelaDownloadPacksRequest
}

export interface NetworkFormState {
  hfSourceMode: DownloadSourceMode
  hfMirrorId: string
  hfCustomUrlTemplate: string
  githubSourceMode: DownloadSourceMode
  githubMirrorId: string
  githubCustomUrlTemplate: string
  proxyMode: ProxyMode
  proxyUrl: string
  hfTokenInput: string
  clearHfToken: boolean
  maxConcurrentFiles: number
  chunkConcurrency: number
  maxSpeedMbPerSec: number
  agentConfirmThresholdGb: number
}

export const MODEL_SUBDIRS: TelaModelSubdir[] = [
  'diffusion_models',
  'loras',
  'text_encoders',
  'vae',
  'model_patches',
  'latent_upscale_models'
]

export const PACK_CATEGORIES: Array<'all' | ModelPackCategory> = [
  'all',
  'core',
  'video_gen',
  'image_gen',
  'upscale',
  'motion_control',
  'accelerator',
  'preview',
  'custom_slot'
]

export function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const gib = 1024 * 1024 * 1024
  const mib = 1024 * 1024
  if (bytes >= gib) return `${(bytes / gib).toFixed(2)} GB`
  if (bytes >= mib) return `${(bytes / mib).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${Math.round(bytes)} B`
}

export function formatSpeedHuman(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 B/s'
  const mib = 1024 * 1024
  if (bytesPerSec >= mib) return `${(bytesPerSec / mib).toFixed(1)} MB/s`
  if (bytesPerSec >= 1024) return `${(bytesPerSec / 1024).toFixed(0)} KB/s`
  return `${Math.round(bytesPerSec)} B/s`
}

export function formatEtaHuman(etaSec: number | null, isZh: boolean): string {
  if (etaSec === null || !Number.isFinite(etaSec) || etaSec < 0) return '--'
  const s = Math.round(etaSec)
  if (s < 60) return isZh ? `${s} 秒` : `${s}s`
  const m = Math.floor(s / 60)
  const remS = s % 60
  if (m < 60) return isZh ? `${m} 分 ${remS} 秒` : `${m}m ${remS}s`
  const h = Math.floor(m / 60)
  const remM = m % 60
  return isZh ? `${h} 小时 ${remM} 分` : `${h}h ${remM}m`
}

export function formatDateShort(iso?: string): string {
  if (!iso) return ''
  const idx = iso.indexOf('T')
  return idx > 0 ? iso.slice(0, idx) : iso.slice(0, 10)
}

export function categoryLabel(cat: 'all' | ModelPackCategory, isZh: boolean): string {
  switch (cat) {
    case 'all':
      return isZh ? '全部' : 'All'
    case 'core':
      return isZh ? '公共核心' : 'Core'
    case 'video_gen':
      return isZh ? '视频生成' : 'Video Gen'
    case 'image_gen':
      return isZh ? '图像生成' : 'Image Gen'
    case 'upscale':
      return isZh ? '超分放大' : 'Upscale'
    case 'motion_control':
      return isZh ? '动作控制' : 'Motion Control'
    case 'accelerator':
      return isZh ? '加速 LoRA' : 'Accelerators'
    case 'preview':
      return isZh ? '实时预览' : 'Preview'
    case 'custom_slot':
      return isZh ? '自定义插槽' : 'Custom Slot'
  }
}

export function packStatusMeta(
  st: ModelPackStatus['status'],
  isZh: boolean
): { label: string; color: string } {
  switch (st) {
    case 'installed':
      return { label: isZh ? '已安装' : 'Installed', color: 'var(--green)' }
    case 'partial':
      return { label: isZh ? '部分安装' : 'Partial', color: 'var(--amber)' }
    case 'downloading':
      return { label: isZh ? '下载中' : 'Downloading', color: 'var(--accent)' }
    case 'verify_failed':
      return { label: isZh ? '校验失败' : 'Verify Failed', color: 'var(--red)' }
    default:
      return { label: isZh ? '未安装' : 'Missing', color: 'var(--text-faint)' }
  }
}

export function taskStateMeta(state: DownloadTaskState, isZh: boolean): { label: string; color: string } {
  switch (state) {
    case 'downloading':
      return { label: isZh ? '下载中' : 'Downloading', color: 'var(--accent)' }
    case 'queued':
      return { label: isZh ? '排队中' : 'Queued', color: 'var(--text-dim)' }
    case 'paused':
      return { label: isZh ? '已暂停' : 'Paused', color: 'var(--amber)' }
    case 'verifying':
      return { label: isZh ? 'SHA-256 校验中' : 'Verifying', color: 'var(--amber)' }
    case 'extracting':
      return { label: isZh ? '解压中' : 'Extracting', color: 'var(--accent)' }
    case 'completed':
      return { label: isZh ? '已完成' : 'Completed', color: 'var(--green)' }
    case 'failed':
      return { label: isZh ? '失败' : 'Failed', color: 'var(--red)' }
    case 'cancelled':
      return { label: isZh ? '已取消' : 'Cancelled', color: 'var(--text-faint)' }
  }
}

export function sourceLabel(src: EngineStatusSnapshot['telaExeSource'], isZh: boolean): string {
  switch (src) {
    case 'config':
      return isZh ? 'DirectCut 本机配置' : 'Local Config'
    case 'env':
      return isZh ? '环境变量' : 'Environment Variable'
    case 'path':
      return isZh ? '系统 PATH' : 'System PATH'
    default:
      return isZh ? '未找到' : 'Not Found'
  }
}

export function buildNetworkFormFromStatus(st: EngineStatusSnapshot): NetworkFormState {
  const net = st.network
  return {
    hfSourceMode: net.hfSourceMode || 'official',
    hfMirrorId: net.hfMirrorId || 'hf-mirror',
    hfCustomUrlTemplate: net.hfCustomUrlTemplate || '',
    githubSourceMode: net.githubSourceMode || 'official',
    githubMirrorId: net.githubMirrorId || 'gh-proxy',
    githubCustomUrlTemplate: net.githubCustomUrlTemplate || '',
    proxyMode: net.proxyMode || 'system',
    proxyUrl: net.proxyUrl || '',
    hfTokenInput: '',
    clearHfToken: false,
    maxConcurrentFiles: Math.max(1, Number(net.maxConcurrentFiles) || 2),
    chunkConcurrency: Math.max(1, Number(net.chunkConcurrency) || 4),
    maxSpeedMbPerSec:
      net.maxBytesPerSec > 0 ? Number((net.maxBytesPerSec / (1024 * 1024)).toFixed(1)) : 0,
    agentConfirmThresholdGb:
      Number.isFinite(st.agentConfirmThresholdGb) ? st.agentConfirmThresholdGb : 5
  }
}
