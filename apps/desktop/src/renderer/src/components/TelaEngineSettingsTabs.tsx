// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AdoptScanResult,
  CapabilityId,
  DeletePackImpact,
  DownloadAuthorizationResult,
  DownloadQueueState,
  DownloadSourceMode,
  DownloadTask,
  DownloadTaskState,
  EngineStatusSnapshot,
  LicenseSpec,
  ModelCatalog,
  ModelPackCategory,
  ModelPackStatus,
  ModelQuantVariant,
  NetworkSettings,
  ProxyMode,
  TelaCudaVariant,
  TelaModelSubdir,
  TelaVersionEntry,
  TelaVersionListItem
} from '../../../shared/telaEngineTypes'
import type {
  TelaDownloadPacksRequest,
  TelaInstallVersionRequest
} from '../../../shared/telaIpcTypes'
import type { AppLanguage } from '../i18n'
import { StudioIcon, type StudioIconName } from './Icons'

export type TelaSettingsSubTab = 'versions' | 'models' | 'storage'

export interface TelaEngineSettingsTabsProps {
  language: AppLanguage
  initialSubTab?: TelaSettingsSubTab
  initialPackId?: string
  onToast?: (msg: string, ms?: number) => void
  onStatusChange?: (status: EngineStatusSnapshot) => void
}

interface PendingLicenseConfirmState {
  kind: 'install_version' | 'download_packs'
  authorization: DownloadAuthorizationResult
  installReq?: TelaInstallVersionRequest
  downloadReq?: TelaDownloadPacksRequest
}

interface NetworkFormState {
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

const MODEL_SUBDIRS: TelaModelSubdir[] = [
  'diffusion_models',
  'loras',
  'text_encoders',
  'vae',
  'model_patches',
  'latent_upscale_models'
]

const PACK_CATEGORIES: Array<'all' | ModelPackCategory> = [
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

function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const gib = 1024 * 1024 * 1024
  const mib = 1024 * 1024
  if (bytes >= gib) return `${(bytes / gib).toFixed(2)} GB`
  if (bytes >= mib) return `${(bytes / mib).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${Math.round(bytes)} B`
}

function formatSpeedHuman(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 B/s'
  const mib = 1024 * 1024
  if (bytesPerSec >= mib) return `${(bytesPerSec / mib).toFixed(1)} MB/s`
  if (bytesPerSec >= 1024) return `${(bytesPerSec / 1024).toFixed(0)} KB/s`
  return `${Math.round(bytesPerSec)} B/s`
}

function formatEtaHuman(etaSec: number | null, isZh: boolean): string {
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

function formatDateShort(iso?: string): string {
  if (!iso) return ''
  const idx = iso.indexOf('T')
  return idx > 0 ? iso.slice(0, idx) : iso.slice(0, 10)
}

function categoryLabel(cat: 'all' | ModelPackCategory, isZh: boolean): string {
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

function packStatusMeta(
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

function taskStateMeta(state: DownloadTaskState, isZh: boolean): { label: string; color: string } {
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

function sourceLabel(src: EngineStatusSnapshot['telaExeSource'], isZh: boolean): string {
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

function buildNetworkFormFromStatus(st: EngineStatusSnapshot): NetworkFormState {
  const net = st.network
  return {
    hfSourceMode: net.hfSourceMode || 'official',
    hfMirrorId: net.hfMirrorId || 'hf-mirror',
    hfCustomUrlTemplate: net.hfCustomUrlTemplate || '',
    githubSourceMode: net.githubSourceMode || 'official',
    githubMirrorId: net.githubMirrorId || 'ghfast',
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

export const TelaEngineSettingsTabs: React.FC<TelaEngineSettingsTabsProps> = ({
  language,
  initialSubTab = 'versions',
  initialPackId,
  onToast,
  onStatusChange
}) => {
  const isZh = language === 'zh-CN'
  const [subTab, setSubTab] = useState<TelaSettingsSubTab>(initialPackId ? 'models' : initialSubTab)
  const [highlightedPackId, setHighlightedPackId] = useState<string | null>(initialPackId || null)

  const [status, setStatus] = useState<EngineStatusSnapshot | null>(null)
  const [catalog, setCatalog] = useState<ModelCatalog | null>(null)
  const [versions, setVersions] = useState<TelaVersionListItem[]>([])
  const [queueState, setQueueState] = useState<DownloadQueueState | null>(null)
  const [loading, setLoading] = useState(false)
  const [bridgeMissing, setBridgeMissing] = useState(false)
  const [refreshingRemote, setRefreshingRemote] = useState(false)

  // Versions tab controls
  const [cudaVariant, setCudaVariant] = useState<TelaCudaVariant>('auto')
  const [includeW4a4, setIncludeW4a4] = useState(false)
  const [versionBusyKey, setVersionBusyKey] = useState<string | null>(null)
  const [uninstallConfirmId, setUninstallConfirmId] = useState<string | null>(null)

  // Models tab controls
  const [globalQuant, setGlobalQuant] = useState<ModelQuantVariant>('auto')
  const [categoryFilter, setCategoryFilter] = useState<'all' | ModelPackCategory>('all')
  const [capabilityFilter, setCapabilityFilter] = useState<CapabilityId | null>(null)
  const [packSearch, setPackSearch] = useState('')
  const [packVariantOverrides, setPackVariantOverrides] = useState<Record<string, ModelQuantVariant>>({})
  const [expandedPacks, setExpandedPacks] = useState<Record<string, boolean>>({})
  const [packBusyKey, setPackBusyKey] = useState<string | null>(null)
  const [deleteImpactTarget, setDeleteImpactTarget] = useState<{
    pack: ModelPackStatus
    impact: DeletePackImpact
  } | null>(null)
  const [deletingPack, setDeletingPack] = useState(false)
  const packsAnchorRef = useRef<HTMLDivElement | null>(null)

  // Inline license confirmation flow (shared by installVersion & downloadPacks)
  const [pendingConfirm, setPendingConfirm] = useState<PendingLicenseConfirmState | null>(null)
  const [confirmChecks, setConfirmChecks] = useState<Record<string, boolean>>({})
  const [confirmSubmitting, setConfirmSubmitting] = useState(false)

  // Custom model import form
  const [importMode, setImportMode] = useState<'local' | 'remote'>('local')
  const [importSubdir, setImportSubdir] = useState<TelaModelSubdir>('loras')
  const [importSourcePath, setImportSourcePath] = useState('')
  const [importCopyToDir, setImportCopyToDir] = useState(true)
  const [importRemoteUrl, setImportRemoteUrl] = useState('')
  const [importRepo, setImportRepo] = useState('')
  const [importRemotePath, setImportRemotePath] = useState('')
  const [importRevision, setImportRevision] = useState('main')
  const [importFilename, setImportFilename] = useState('')
  const [importBusy, setImportBusy] = useState(false)

  // Storage & Network tab controls
  const [storageBusy, setStorageBusy] = useState(false)
  const [lastAdoptScan, setLastAdoptScan] = useState<AdoptScanResult | null>(null)
  const [networkForm, setNetworkForm] = useState<NetworkFormState | null>(null)
  const [savingNetwork, setSavingNetwork] = useState(false)

  const onStatusChangeRef = useRef(onStatusChange)
  onStatusChangeRef.current = onStatusChange

  useEffect(() => {
    setSubTab(initialPackId ? 'models' : initialSubTab)
  }, [initialSubTab, initialPackId])

  useEffect(() => {
    if (!initialPackId) {
      setHighlightedPackId(null)
      return
    }
    setSubTab('models')
    setCategoryFilter('all')
    setCapabilityFilter(null)
    setPackSearch('')
    setHighlightedPackId(initialPackId)
    setExpandedPacks((prev) => ({ ...prev, [initialPackId]: true }))
  }, [initialPackId])

  useEffect(() => {
    if (!highlightedPackId || subTab !== 'models' || !status?.packs?.length) return
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-testid="tela-pack-card-${highlightedPackId}"]`)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 120)
    return () => window.clearTimeout(timer)
  }, [highlightedPackId, subTab, status?.packs?.length])

  const applyStatusSnapshot = useCallback((next: EngineStatusSnapshot, syncNetworkForm = false) => {
    setStatus(next)
    setQueueState(next.queue)
    onStatusChangeRef.current?.(next)
    if (syncNetworkForm) {
      setNetworkForm(buildNetworkFormFromStatus(next))
    } else {
      setNetworkForm((prev) => prev ?? buildNetworkFormFromStatus(next))
    }
  }, [])

  const loadAll = useCallback(
    async (opts?: { refreshRemoteVersions?: boolean; syncNetwork?: boolean }) => {
      const telaApi = window.directCut?.tela
      if (!telaApi || typeof telaApi.getStatus !== 'function') {
        setBridgeMissing(true)
        return
      }
      setBridgeMissing(false)
      setLoading(true)
      try {
        const [st, cat, vers] = await Promise.all([
          telaApi.getStatus(),
          typeof telaApi.getCatalog === 'function' ? telaApi.getCatalog() : Promise.resolve(null),
          typeof telaApi.listVersions === 'function'
            ? telaApi.listVersions({ refreshRemote: Boolean(opts?.refreshRemoteVersions) })
            : Promise.resolve([])
        ])
        if (st) applyStatusSnapshot(st, Boolean(opts?.syncNetwork))
        if (cat) setCatalog(cat)
        if (Array.isArray(vers)) setVersions(vers)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        onToast?.(msg, 3200)
      } finally {
        setLoading(false)
      }
    },
    [applyStatusSnapshot, onToast]
  )

  useEffect(() => {
    void loadAll({ syncNetwork: true })
  }, [loadAll])

  // 订阅下载进度推送（并在任务结束时自动刷新引擎状态）
  useEffect(() => {
    const telaApi = window.directCut?.tela
    if (!telaApi || typeof telaApi.onProgress !== 'function') return
    let refreshTimer: number | null = null
    const unsub = telaApi.onProgress((ev) => {
      if (!ev) return
      if (ev.queue) setQueueState(ev.queue)
      if (
        ev.task &&
        (ev.task.state === 'completed' ||
          ev.task.state === 'failed' ||
          ev.task.state === 'cancelled')
      ) {
        if (refreshTimer !== null) window.clearTimeout(refreshTimer)
        refreshTimer = window.setTimeout(() => {
          refreshTimer = null
          void window.directCut?.tela
            ?.getStatus?.()
            .then((next) => {
              if (next) applyStatusSnapshot(next, false)
            })
            .catch(() => {})
        }, 300)
      }
    })
    return () => {
      if (refreshTimer !== null) window.clearTimeout(refreshTimer)
      try {
        unsub?.()
      } catch {
        // ignore unsubscribe errors
      }
    }
  }, [applyStatusSnapshot])

  const openLicenseConfirm = useCallback((state: PendingLicenseConfirmState) => {
    setPendingConfirm(state)
    setConfirmChecks({})
  }, [])

  const handleRefreshCatalog = useCallback(async () => {
    const telaApi = window.directCut?.tela
    if (!telaApi?.refreshCatalog) return
    setRefreshingRemote(true)
    try {
      const res = await telaApi.refreshCatalog()
      if (!res.ok) {
        onToast?.(res.error || (isZh ? '联网刷新清单失败' : 'Failed to refresh catalog'), 3400)
      } else {
        if (res.catalog) setCatalog(res.catalog)
        onToast?.(
          isZh
            ? `清单已刷新：更新 ${res.updatedTelaReleases} 个 Tela 版本、${res.updatedModelFiles} 个模型元数据`
            : `Catalog refreshed: ${res.updatedTelaReleases} Tela releases, ${res.updatedModelFiles} model files updated`,
          3000
        )
      }
      await loadAll({ refreshRemoteVersions: true })
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err), 3400)
    } finally {
      setRefreshingRemote(false)
    }
  }, [isZh, loadAll, onToast])

  const handleAdoptExe = useCallback(async () => {
    const telaApi = window.directCut?.tela
    if (!telaApi?.adoptExe) return
    setVersionBusyKey('adopt')
    try {
      const res = await telaApi.adoptExe(undefined, { activate: true })
      if (res.canceled) return
      if (!res.ok) {
        onToast?.(res.error || (isZh ? '接管 tela.exe 失败' : 'Failed to adopt tela.exe'), 3400)
        return
      }
      onToast?.(
        isZh
          ? `已接管 Tela ${res.entry?.version || ''} 并切换为当前版本`
          : `Adopted Tela ${res.entry?.version || ''} as active version`,
        2600
      )
      await loadAll()
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err), 3400)
    } finally {
      setVersionBusyKey(null)
    }
  }, [isZh, loadAll, onToast])

  const handleInstallVersion = useCallback(
    async (req: TelaInstallVersionRequest) => {
      const telaApi = window.directCut?.tela
      if (!telaApi?.installVersion) return
      const key = `install:${req.version || 'latest'}`
      setVersionBusyKey(key)
      try {
        const res = await telaApi.installVersion({ activate: true, ...req })
        if (res.needsUserConfirmation && res.authorization) {
          openLicenseConfirm({
            kind: 'install_version',
            authorization: res.authorization,
            installReq: { activate: true, ...req }
          })
          return
        }
        if (!res.ok) {
          onToast?.(res.error || (isZh ? '安装 Tela 失败' : 'Failed to install Tela'), 3600)
          return
        }
        onToast?.(
          isZh
            ? `Tela v${res.installedVersion?.version || req.version || ''} 安装并激活成功`
            : `Tela v${res.installedVersion?.version || req.version || ''} installed and activated`,
          3000
        )
        await loadAll()
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3600)
      } finally {
        setVersionBusyKey(null)
      }
    },
    [isZh, loadAll, onToast, openLicenseConfirm]
  )

  const handleActivateVersion = useCallback(
    async (idOrTag: string) => {
      const telaApi = window.directCut?.tela
      if (!telaApi?.activateVersion) return
      setVersionBusyKey(`activate:${idOrTag}`)
      try {
        const res = await telaApi.activateVersion(idOrTag)
        if (!res.ok) {
          onToast?.(res.error || (isZh ? '切换版本失败' : 'Failed to activate version'), 3200)
          return
        }
        onToast?.(
          isZh
            ? `已切换当前 Tela 版本为 v${res.activeVersion?.version || idOrTag}`
            : `Switched active Tela version to v${res.activeVersion?.version || idOrTag}`,
          2400
        )
        await loadAll()
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3200)
      } finally {
        setVersionBusyKey(null)
      }
    },
    [isZh, loadAll, onToast]
  )

  const handleUninstallVersion = useCallback(
    async (entry: TelaVersionEntry) => {
      const telaApi = window.directCut?.tela
      if (!telaApi?.uninstallVersion) return
      setVersionBusyKey(`uninstall:${entry.id}`)
      try {
        const res = await telaApi.uninstallVersion(entry.id)
        if (!res.ok) {
          onToast?.(res.error || (isZh ? '卸载版本失败' : 'Failed to uninstall version'), 3200)
          return
        }
        setUninstallConfirmId(null)
        onToast?.(
          res.deletedFromDisk
            ? isZh
              ? `已卸载并删除 Tela v${entry.version}`
              : `Uninstalled and deleted Tela v${entry.version}`
            : isZh
              ? `已移除接管登记 Tela v${entry.version}（原磁盘文件保留）`
              : `Removed adopted entry Tela v${entry.version} (disk files kept)`,
          2600
        )
        await loadAll()
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3200)
      } finally {
        setVersionBusyKey(null)
      }
    },
    [isZh, loadAll, onToast]
  )

  const handleDownloadPacks = useCallback(
    async (req: TelaDownloadPacksRequest, busyKey: string) => {
      const telaApi = window.directCut?.tela
      if (!telaApi?.downloadPacks) return
      setPackBusyKey(busyKey)
      try {
        const res = await telaApi.downloadPacks(req)
        if (res.needsUserConfirmation && res.authorization) {
          openLicenseConfirm({
            kind: 'download_packs',
            authorization: res.authorization,
            downloadReq: req
          })
          return
        }
        if (!res.ok) {
          onToast?.(res.error || (isZh ? '加入模型下载队列失败' : 'Failed to enqueue download'), 3600)
          return
        }
        const enq = res.enqueuedTasks.length
        const skipped = res.skippedInstalledKeys.length
        onToast?.(
          enq > 0
            ? isZh
              ? `已加入 ${enq} 个模型文件至后台下载队列（跳过已安装 ${skipped} 个）`
              : `Queued ${enq} model file(s) in background (${skipped} already installed)`
            : isZh
              ? `所有需要的文件均已就绪（跳过 ${skipped} 个）`
              : `All required files are already installed (${skipped} skipped)`,
          3000
        )
        await loadAll()
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3600)
      } finally {
        setPackBusyKey(null)
      }
    },
    [isZh, loadAll, onToast, openLicenseConfirm]
  )

  const handleConfirmPendingLicenses = useCallback(async () => {
    if (!pendingConfirm || confirmSubmitting) return
    const telaApi = window.directCut?.tela
    if (!telaApi?.acceptLicense) return

    const pendingList = pendingConfirm.authorization.pendingLicenses ?? []
    const allChecked = pendingList.every((lic) => Boolean(confirmChecks[lic.id]))
    if (!allChecked) {
      onToast?.(
        isZh ? '请先勾选全部待确认的上游许可证' : 'Please check all pending upstream licenses first',
        2600
      )
      return
    }

    setConfirmSubmitting(true)
    try {
      for (const lic of pendingList) {
        const acc = await telaApi.acceptLicense(lic.id, { repo: lic.repo, url: lic.url })
        if (!acc.ok) {
          throw new Error(acc.error || `acceptLicense(${lic.id}) failed`)
        }
      }
      const nextAction = pendingConfirm
      setPendingConfirm(null)
      setConfirmChecks({})

      if (nextAction.kind === 'install_version' && nextAction.installReq) {
        await handleInstallVersion(nextAction.installReq)
      } else if (nextAction.kind === 'download_packs' && nextAction.downloadReq) {
        await handleDownloadPacks(nextAction.downloadReq, 'confirm-retry')
      }
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err), 3600)
    } finally {
      setConfirmSubmitting(false)
    }
  }, [confirmChecks, confirmSubmitting, handleDownloadPacks, handleInstallVersion, isZh, onToast, pendingConfirm])

  const handleLocalImportForPack = useCallback(
    async (pack: ModelPackStatus) => {
      const telaApi = window.directCut?.tela
      if (!telaApi?.pickFile || !telaApi?.importCustomModel) return
      setPackBusyKey(`import:${pack.id}`)
      try {
        const picked = await telaApi.pickFile({
          title: isZh ? `选择本地模型文件 (${pack.nameZh})` : `Select Local Model File (${pack.nameEn})`,
          filters: [
            { name: 'Model Weights', extensions: ['safetensors', 'bin', 'pt', 'pth', 'ckpt', 'gguf', 'onnx'] },
            { name: 'All Files', extensions: ['*'] }
          ]
        })
        if (!picked) return
        const targetSubdir: TelaModelSubdir = pack.files[0]?.targetSubdir || 'latent_upscale_models'
        const res = await telaApi.importCustomModel({
          sourcePath: picked,
          targetSubdir,
          packId: pack.id,
          copyToModelsDir: Boolean(status?.modelsDir)
        })
        if (!res.ok) {
          onToast?.(res.error || (isZh ? '导入本地模型失败' : 'Failed to import local model'), 3600)
          return
        }
        onToast?.(
          isZh
            ? `已导入并校验本地文件：${res.file?.filename || ''}`
            : `Imported and verified local file: ${res.file?.filename || ''}`,
          2800
        )
        await loadAll()
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3400)
      } finally {
        setPackBusyKey(null)
      }
    },
    [isZh, loadAll, onToast, status?.modelsDir]
  )

  const handleInspectDeletePack = useCallback(
    async (pack: ModelPackStatus) => {
      const telaApi = window.directCut?.tela
      if (!telaApi?.inspectDeletePackImpact) return
      setPackBusyKey(`inspect:${pack.id}`)
      try {
        const res = await telaApi.inspectDeletePackImpact(pack.id)
        if (!res.ok || !res.impact) {
          onToast?.(res.error || (isZh ? '分析删除影响失败' : 'Failed to inspect delete impact'), 3200)
          return
        }
        setDeleteImpactTarget({ pack, impact: res.impact })
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3200)
      } finally {
        setPackBusyKey(null)
      }
    },
    [isZh, onToast]
  )

  const handleConfirmDeletePack = useCallback(async () => {
    if (!deleteImpactTarget || deletingPack) return
    const telaApi = window.directCut?.tela
    if (!telaApi?.deletePack) return
    setDeletingPack(true)
    try {
      const res = await telaApi.deletePack(deleteImpactTarget.pack.id, { deleteDiskFiles: true })
      if (!res.ok) {
        onToast?.(res.error || (isZh ? '删除模型包失败' : 'Failed to delete model pack'), 3400)
        return
      }
      onToast?.(
        isZh
          ? `已删除模型包并释放 ${formatBytesHuman(res.reclaimedBytes)}（保留 ${res.keptSharedFiles.length} 个共用文件）`
          : `Deleted pack and reclaimed ${formatBytesHuman(res.reclaimedBytes)} (${res.keptSharedFiles.length} shared file(s) kept)`,
        3200
      )
      setDeleteImpactTarget(null)
      await loadAll()
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err), 3400)
    } finally {
      setDeletingPack(false)
    }
  }, [deleteImpactTarget, deletingPack, isZh, loadAll, onToast])

  const handleSubmitCustomImport = useCallback(async () => {
    const telaApi = window.directCut?.tela
    if (!telaApi?.importCustomModel) return
    if (importMode === 'local' && !importSourcePath.trim()) {
      onToast?.(isZh ? '请先选择要导入的本地模型文件' : 'Please select a local model file first', 2400)
      return
    }
    if (importMode === 'remote' && !importRemoteUrl.trim() && !(importRepo.trim() && importRemotePath.trim())) {
      onToast?.(
        isZh ? '请填写远程下载 URL 或 Hugging Face 仓库与文件路径' : 'Enter a remote URL or HF repo + path',
        2600
      )
      return
    }
    setImportBusy(true)
    try {
      const res = await telaApi.importCustomModel(
        importMode === 'local'
          ? {
              sourcePath: importSourcePath.trim(),
              targetSubdir: importSubdir,
              filename: importFilename.trim() || undefined,
              copyToModelsDir: importCopyToDir
            }
          : {
              remoteUrl: importRemoteUrl.trim() || undefined,
              repo: importRepo.trim() || undefined,
              remotePath: importRemotePath.trim() || undefined,
              revision: importRevision.trim() || 'main',
              filename: importFilename.trim() || undefined,
              targetSubdir: importSubdir
            }
      )
      if (!res.ok) {
        onToast?.(res.error || (isZh ? '导入自定义模型失败' : 'Failed to import custom model'), 3600)
        return
      }
      onToast?.(
        res.task
          ? isZh
            ? `已加入自定义模型下载队列：${res.task.filename}`
            : `Queued custom model download: ${res.task.filename}`
          : isZh
            ? `已导入自定义模型：${res.file?.filename || ''}`
            : `Imported custom model: ${res.file?.filename || ''}`,
        2800
      )
      setImportSourcePath('')
      setImportRemoteUrl('')
      setImportRemotePath('')
      setImportFilename('')
      await loadAll()
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err), 3400)
    } finally {
      setImportBusy(false)
    }
  }, [
    importCopyToDir,
    importFilename,
    importMode,
    importRemotePath,
    importRemoteUrl,
    importRepo,
    importRevision,
    importSourcePath,
    importSubdir,
    isZh,
    loadAll,
    onToast
  ])

  const handleChangePrimaryModelsDir = useCallback(async () => {
    const telaApi = window.directCut?.tela
    if (!telaApi?.pickDirectory || !telaApi?.setConfig) return
    setStorageBusy(true)
    try {
      const dir = await telaApi.pickDirectory(
        isZh ? '选择 AI 模型存储主目录' : 'Select Primary AI Models Directory'
      )
      if (!dir) return
      const res = await telaApi.setConfig({ modelsDir: dir })
      if (!res.ok) {
        onToast?.(res.error || (isZh ? '更改主目录失败' : 'Failed to change primary directory'), 3400)
        return
      }
      if (res.status) applyStatusSnapshot(res.status, false)
      else await loadAll()
      onToast?.(isZh ? '已更新模型存储主目录' : 'Primary models directory updated', 2400)
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err), 3400)
    } finally {
      setStorageBusy(false)
    }
  }, [applyStatusSnapshot, isZh, loadAll, onToast])

  const handleAdoptModelDir = useCallback(
    async (asPrimary: boolean) => {
      const telaApi = window.directCut?.tela
      if (!telaApi?.adoptModelDir) return
      setStorageBusy(true)
      try {
        const res = await telaApi.adoptModelDir(undefined, {
          asPrimary,
          verifySha256InBackground: true
        })
        if (res.canceled) return
        if (!res.ok || !res.scan) {
          onToast?.(res.error || (isZh ? '接管模型目录失败' : 'Failed to adopt models directory'), 3400)
          return
        }
        setLastAdoptScan(res.scan)
        onToast?.(
          isZh
            ? `接管完成：识别 ${res.scan.recognizedCount} 个文件，新登记 ${res.scan.newlyRegisteredCount} 个，就绪 ${res.scan.capabilitiesReady.length} 项能力`
            : `Adopted directory: ${res.scan.recognizedCount} recognized, ${res.scan.newlyRegisteredCount} newly registered, ${res.scan.capabilitiesReady.length} capabilities ready`,
          3400
        )
        await loadAll()
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3400)
      } finally {
        setStorageBusy(false)
      }
    },
    [isZh, loadAll, onToast]
  )

  const handleAddExtraModelDir = useCallback(async () => {
    const telaApi = window.directCut?.tela
    if (!telaApi?.pickDirectory || !telaApi?.setConfig) return
    setStorageBusy(true)
    try {
      const dir = await telaApi.pickDirectory(
        isZh ? '添加只读附加模型目录（如 ComfyUI/models）' : 'Add Read-Only Extra Models Directory'
      )
      if (!dir) return
      const cur = status?.extraModelDirs ?? []
      const res = await telaApi.setConfig({ extraModelDirs: [...cur, dir] })
      if (!res.ok) {
        onToast?.(res.error || (isZh ? '添加附加目录失败' : 'Failed to add extra directory'), 3200)
        return
      }
      if (res.status) applyStatusSnapshot(res.status, false)
      else await loadAll()
      onToast?.(isZh ? '已添加只读附加模型目录' : 'Added extra read-only models directory', 2400)
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err), 3200)
    } finally {
      setStorageBusy(false)
    }
  }, [applyStatusSnapshot, isZh, loadAll, onToast, status?.extraModelDirs])

  const handleRemoveExtraModelDir = useCallback(
    async (dirToRemove: string) => {
      const telaApi = window.directCut?.tela
      if (!telaApi?.setConfig) return
      setStorageBusy(true)
      try {
        const next = (status?.extraModelDirs ?? []).filter((d) => d !== dirToRemove)
        const res = await telaApi.setConfig({ extraModelDirs: next })
        if (!res.ok) {
          onToast?.(res.error || (isZh ? '移除附加目录失败' : 'Failed to remove extra directory'), 3200)
          return
        }
        if (res.status) applyStatusSnapshot(res.status, false)
        else await loadAll()
        onToast?.(isZh ? '已移除附加目录' : 'Removed extra directory', 2200)
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3200)
      } finally {
        setStorageBusy(false)
      }
    },
    [applyStatusSnapshot, isZh, loadAll, onToast, status?.extraModelDirs]
  )

  const handleSaveNetworkConfig = useCallback(async () => {
    if (!networkForm || savingNetwork) return
    const telaApi = window.directCut?.tela
    if (!telaApi?.setConfig) return
    setSavingNetwork(true)
    try {
      const netPatch: Partial<NetworkSettings> = {
        hfSourceMode: networkForm.hfSourceMode,
        hfMirrorId: networkForm.hfMirrorId,
        hfCustomUrlTemplate: networkForm.hfCustomUrlTemplate.trim(),
        githubSourceMode: networkForm.githubSourceMode,
        githubMirrorId: networkForm.githubMirrorId,
        githubCustomUrlTemplate: networkForm.githubCustomUrlTemplate.trim(),
        proxyMode: networkForm.proxyMode,
        proxyUrl: networkForm.proxyUrl.trim(),
        maxConcurrentFiles: Math.max(1, Math.min(8, Math.round(networkForm.maxConcurrentFiles) || 2)),
        chunkConcurrency: Math.max(1, Math.min(16, Math.round(networkForm.chunkConcurrency) || 4)),
        maxBytesPerSec:
          networkForm.maxSpeedMbPerSec > 0
            ? Math.round(networkForm.maxSpeedMbPerSec * 1024 * 1024)
            : 0
      }
      if (networkForm.clearHfToken) {
        netPatch.hfToken = ''
      } else if (networkForm.hfTokenInput.trim()) {
        netPatch.hfToken = networkForm.hfTokenInput.trim()
      }

      const res = await telaApi.setConfig({
        network: netPatch,
        agentConfirmThresholdGb: Math.max(0, Number(networkForm.agentConfirmThresholdGb) || 0)
      })
      if (!res.ok) {
        onToast?.(res.error || (isZh ? '保存网络配置失败' : 'Failed to save network config'), 3400)
        return
      }
      if (res.status) {
        applyStatusSnapshot(res.status, true)
      } else {
        await loadAll({ syncNetwork: true })
      }
      onToast?.(isZh ? '下载源与网络配置已保存并立即生效' : 'Network & download settings saved', 2600)
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err), 3400)
    } finally {
      setSavingNetwork(false)
    }
  }, [applyStatusSnapshot, isZh, loadAll, networkForm, onToast, savingNetwork])

  const handleQueueAction = useCallback(
    async (action: 'pause' | 'resume' | 'cancel' | 'cancel_all', taskId?: string) => {
      const telaApi = window.directCut?.tela
      if (!telaApi) return
      try {
        if (action === 'pause' && taskId) await telaApi.pauseDownload?.(taskId)
        else if (action === 'resume' && taskId) await telaApi.resumeDownload?.(taskId)
        else if (action === 'cancel' && taskId) await telaApi.cancelDownload?.(taskId)
        else if (action === 'cancel_all') await telaApi.cancelDownload?.()
        const next = await telaApi.getStatus?.()
        if (next) applyStatusSnapshot(next, false)
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : String(err), 3000)
      }
    },
    [applyStatusSnapshot, onToast]
  )

  const capabilityMap = useMemo(() => {
    const map = new Map<CapabilityId, { nameZh: string; nameEn: string; recommendedPackIds: string[] }>()
    for (const c of status?.capabilityList ?? []) {
      map.set(c.id, { nameZh: c.nameZh, nameEn: c.nameEn, recommendedPackIds: c.recommendedPackIds })
    }
    return map
  }, [status?.capabilityList])

  const filteredPacks = useMemo(() => {
    const all = status?.packs ?? []
    const q = packSearch.trim().toLowerCase()
    const capInfo = capabilityFilter ? capabilityMap.get(capabilityFilter) : null
    const capRecSet = capInfo ? new Set(capInfo.recommendedPackIds) : null

    return all.filter((pack) => {
      if (categoryFilter !== 'all' && pack.category !== categoryFilter) return false
      if (capabilityFilter) {
        const matchesCap =
          pack.capabilities.includes(capabilityFilter) || (capRecSet ? capRecSet.has(pack.id) : false)
        if (!matchesCap) return false
      }
      if (q) {
        const hay = `${pack.id} ${pack.nameZh} ${pack.nameEn} ${pack.descriptionZh} ${pack.descriptionEn}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [status?.packs, categoryFilter, capabilityFilter, capabilityMap, packSearch])

  const activeQueueCount = useMemo(() => {
    if (!queueState) return 0
    return (queueState.activeCount || 0) + (queueState.queuedCount || 0)
  }, [queueState])

  const readyCapCount = useMemo(
    () => (status?.capabilityList ?? []).filter((c) => c.ready).length,
    [status?.capabilityList]
  )
  const totalCapCount = status?.capabilityList?.length ?? 0

  const renderInlineLicenseConfirm = (targetKind: PendingLicenseConfirmState['kind']): React.ReactNode => {
    if (!pendingConfirm || pendingConfirm.kind !== targetKind) return null
    const pendingList: LicenseSpec[] = pendingConfirm.authorization.pendingLicenses ?? []
    const allChecked = pendingList.every((lic) => Boolean(confirmChecks[lic.id]))

    return (
      <div
        data-testid="tela-inline-license-confirm"
        className="settings-section"
        style={{
          borderColor: 'var(--amber)',
          background: 'var(--sheet)',
          gap: 9
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <StudioIcon name="shield" size={15} style={{ color: 'var(--amber)' }} />
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>
              {isZh ? '下载前请确认上游许可证' : 'Confirm Upstream Licenses Before Downloading'}
            </span>
          </div>
          {pendingList.length > 1 && (
            <button
              type="button"
              className="tool-btn"
              disabled={confirmSubmitting}
              onClick={() => {
                const next: Record<string, boolean> = {}
                for (const l of pendingList) next[l.id] = true
                setConfirmChecks(next)
              }}
              style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
            >
              {isZh ? '全部勾选' : 'Check All'}
            </button>
          )}
        </div>

        <div className="settings-hint">
          {pendingConfirm.authorization.reason ||
            (isZh
              ? '以下第三方组件将从上游官方源直连下载至本机，请阅读并勾选同意其独立许可条款：'
              : 'These upstream components download directly from their official sources. Confirm each license below:')}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {pendingList.map((lic) => {
            const checked = Boolean(confirmChecks[lic.id])
            return (
              <label
                key={lic.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 7,
                  background: 'var(--field)',
                  border: `1px solid ${checked ? 'var(--green)' : 'var(--stroke)'}`,
                  cursor: 'pointer'
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={confirmSubmitting}
                  onChange={() =>
                    setConfirmChecks((prev) => ({ ...prev, [lic.id]: !prev[lic.id] }))
                  }
                  style={{ marginTop: 2, accentColor: 'var(--accent)', cursor: 'pointer' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text)' }}>
                      {lic.name}{' '}
                      <span className="mono" style={{ fontSize: 10, color: 'var(--text-faint)' }}>
                        [{lic.id}]
                      </span>
                    </span>
                    {lic.url && (
                      <a
                        href={lic.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11,
                          color: 'var(--accent)',
                          textDecoration: 'none'
                        }}
                      >
                        <span>{isZh ? '许可原文' : 'License Text'}</span>
                        <StudioIcon name="external" size={11} />
                      </a>
                    )}
                  </div>
                  {lic.repo && (
                    <div className="mono" style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 1 }}>
                      {lic.repo}
                    </div>
                  )}
                  <div className="settings-hint" style={{ marginTop: 2 }}>
                    {isZh ? lic.summaryZh : lic.summaryEn}
                  </div>
                </div>
              </label>
            )
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
          <button
            type="button"
            className="pill-btn"
            disabled={confirmSubmitting}
            onClick={() => {
              setPendingConfirm(null)
              setConfirmChecks({})
            }}
          >
            {isZh ? '取消' : 'Cancel'}
          </button>
          <button
            type="button"
            data-testid="tela-inline-license-accept-btn"
            className="pill-btn prominent"
            disabled={confirmSubmitting || !allChecked}
            onClick={() => void handleConfirmPendingLicenses()}
          >
            <StudioIcon name="shield" size={12} />
            <span>
              {confirmSubmitting
                ? isZh
                  ? '正在继续...'
                  : 'Continuing...'
                : targetKind === 'install_version'
                  ? isZh
                    ? '同意许可并继续安装'
                    : 'Accept & Install'
                  : isZh
                    ? '同意许可并开始下载'
                    : 'Accept & Download'}
            </span>
          </button>
        </div>
      </div>
    )
  }

  if (bridgeMissing) {
    return (
      <div data-testid="tela-engine-settings" className="settings-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <StudioIcon name="alert" size={15} style={{ color: 'var(--amber)' }} />
          <span style={{ fontSize: 12.5, fontWeight: 600 }}>
            {isZh ? 'Tela 引擎管理仅在 DirectCut 桌面端可用' : 'Tela Engine Manager Requires DirectCut Desktop'}
          </span>
        </div>
        <div className="settings-hint">
          {isZh
            ? '当前运行环境未检测到 window.directCut.tela 桌面桥接。请在 Electron 桌面应用中管理 Tela 版本、本地模型库与下载队列。'
            : 'window.directCut.tela bridge was not detected. Run inside the DirectCut desktop app to manage Tela releases, model packs, and download queue.'}
        </div>
      </div>
    )
  }

  const subTabs: Array<{ id: TelaSettingsSubTab; label: string; icon: StudioIconName; badge?: number }> = [
    { id: 'versions', label: isZh ? 'Tela 版本' : 'Tela Versions', icon: 'rocket' },
    { id: 'models', label: isZh ? '模型库' : 'Model Library', icon: 'package' },
    {
      id: 'storage',
      label: isZh ? '下载与存储' : 'Downloads & Storage',
      icon: 'folderStack',
      badge: activeQueueCount > 0 ? activeQueueCount : undefined
    }
  ]

  const hfMirrors = catalog?.downloadMirrors?.huggingface?.mirrors ?? [
    { id: 'hf-mirror', labelZh: 'HF-Mirror 国内镜像（hf-mirror.com）', labelEn: 'HF-Mirror (hf-mirror.com)' }
  ]
  const ghMirrors = catalog?.downloadMirrors?.github?.mirrors ?? [
    { id: 'ghfast', labelZh: 'GitHub 加速镜像（ghfast.top）', labelEn: 'GitHub Mirror (ghfast.top)' },
    { id: 'gh-proxy', labelZh: 'GitHub 加速镜像（gh-proxy.com）', labelEn: 'GitHub Mirror (gh-proxy.com)' }
  ]

  return (
    <div
      data-testid="tela-engine-settings"
      style={{ display: 'flex', flexDirection: 'column', gap: 10, color: 'var(--text)' }}
    >
      {/* 顶部子页签切换栏 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          padding: '6px 8px',
          borderRadius: 9,
          background: 'var(--panel)',
          border: '1px solid var(--hairline)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {subTabs.map((tab) => {
            const active = subTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`tela-subtab-${tab.id}`}
                className={`pill-btn ${active ? 'active' : ''}`}
                onClick={() => setSubTab(tab.id)}
              >
                <StudioIcon name={tab.icon} size={12} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className="mono"
                    style={{
                      fontSize: 10,
                      padding: '0 5px',
                      borderRadius: 999,
                      background: 'var(--accent)',
                      color: 'var(--on-text, #ffffff)'
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
          {loading
            ? isZh
              ? '同步中...'
              : 'Syncing...'
            : status
              ? `Catalog ${status.catalogVersion}`
              : ''}
        </div>
      </div>

      {/* ============================================================
          子页签 1：Tela 版本
         ============================================================ */}
      {subTab === 'versions' && (
        <>
          {/* 当前状态总览 */}
          <div className="settings-section" style={{ gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    background: status?.configured
                      ? status.meetsMinVersion
                        ? 'var(--green)'
                        : 'var(--amber)'
                      : 'var(--text-faint)'
                  }}
                />
                <span style={{ fontSize: 13, fontWeight: 600 }}>
                  {status?.configured
                    ? isZh
                      ? `Tela 已配置 (${status.activeVersion ? `v${status.activeVersion.version}` : 'External'})`
                      : `Tela Configured (${status.activeVersion ? `v${status.activeVersion.version}` : 'External'})`
                    : isZh
                      ? '尚未配置 Tela 引擎'
                      : 'Tela Engine Not Configured'}
                </span>
                {status?.configured && !status.meetsMinVersion && (
                  <span
                    style={{
                      fontSize: 10.5,
                      padding: '1px 7px',
                      borderRadius: 999,
                      background: 'var(--amber-soft, var(--accent-soft))',
                      color: 'var(--amber)',
                      border: '1px solid var(--amber)'
                    }}
                  >
                    {isZh ? `低于最低要求 v${status.minTelaVersion}` : `Below Min v${status.minTelaVersion}`}
                  </span>
                )}
                {status?.updateAvailable && (
                  <span
                    className="mono"
                    style={{
                      fontSize: 10.5,
                      padding: '1px 7px',
                      borderRadius: 999,
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--accent)'
                    }}
                  >
                    {isZh ? `有新版本 v${status.latestVersion}` : `Update v${status.latestVersion}`}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="tool-btn"
                  disabled={loading}
                  onClick={() => void loadAll()}
                  style={{ height: 26, padding: '0 9px', gap: 5 }}
                >
                  <StudioIcon name="refresh" size={12} />
                  <span>{isZh ? '刷新检测' : 'Refresh'}</span>
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  disabled={refreshingRemote}
                  onClick={() => void handleRefreshCatalog()}
                  style={{ height: 26, padding: '0 9px', gap: 5 }}
                >
                  <StudioIcon name="globe" size={12} />
                  <span>
                    {refreshingRemote
                      ? isZh
                        ? '正在联网刷新...'
                        : 'Refreshing...'
                      : isZh
                        ? '联网刷新清单'
                        : 'Refresh Catalog Online'}
                  </span>
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  disabled={versionBusyKey === 'adopt'}
                  onClick={() => void handleAdoptExe()}
                >
                  <StudioIcon name="folder" size={12} />
                  <span>{isZh ? '接管已有 tela.exe' : 'Adopt tela.exe'}</span>
                </button>
              </div>
            </div>

            {status && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                  gap: 8
                }}
              >
                <div
                  style={{
                    padding: '7px 10px',
                    borderRadius: 7,
                    background: 'var(--field)',
                    border: '1px solid var(--stroke)'
                  }}
                >
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                    {isZh ? '当前激活版本 / 最低要求' : 'Active / Minimum Version'}
                  </div>
                  <div className="mono" style={{ fontSize: 12, fontWeight: 600, marginTop: 2 }}>
                    {status.activeVersion ? `v${status.activeVersion.version}` : '--'}
                    <span style={{ color: 'var(--text-faint)', fontWeight: 400 }}>
                      {' '}
                      / ≥ v{status.minTelaVersion}
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    padding: '7px 10px',
                    borderRadius: 7,
                    background: 'var(--field)',
                    border: '1px solid var(--stroke)'
                  }}
                >
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                    {isZh ? '解析来源' : 'Resolved Source'}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600, marginTop: 2 }}>
                    {sourceLabel(status.telaExeSource, isZh)}
                  </div>
                </div>
                <div
                  style={{
                    padding: '7px 10px',
                    borderRadius: 7,
                    background: 'var(--field)',
                    border: '1px solid var(--stroke)'
                  }}
                >
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                    {isZh ? '显卡推荐量化变体' : 'Recommended Quant Variant'}
                  </div>
                  <div className="mono" style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)', marginTop: 2 }}>
                    {status.recommendedQuant}
                  </div>
                </div>
              </div>
            )}

            {status?.telaExeResolved && (
              <div
                className="mono"
                style={{
                  fontSize: 11,
                  color: 'var(--text-dim)',
                  padding: '6px 9px',
                  borderRadius: 6,
                  background: 'var(--field)',
                  border: '1px solid var(--hairline)',
                  wordBreak: 'break-all'
                }}
              >
                {status.telaExeResolved}
              </div>
            )}
          </div>

          {renderInlineLicenseConfirm('install_version')}

          {/* 已安装版本列表 */}
          <div className="settings-section" style={{ gap: 8 }}>
            <div className="section-label" style={{ margin: 0 }}>
              {isZh
                ? `已安装版本 (${status?.installedVersions.length ?? 0})`
                : `Installed Versions (${status?.installedVersions.length ?? 0})`}
            </div>

            {!status || status.installedVersions.length === 0 ? (
              <div className="settings-hint">
                {isZh
                  ? '尚未安装或接管任何 Tela 版本。您可以从下方可安装列表一键安装，或点击右上角「接管已有 tela.exe」。'
                  : 'No Tela versions installed or adopted yet. Install from the list below or adopt an existing local tela.exe.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {status.installedVersions.map((entry) => {
                  const isActive = status.activeVersion?.id === entry.id
                  const confirmingUninstall = uninstallConfirmId === entry.id
                  const busy =
                    versionBusyKey === `activate:${entry.id}` ||
                    versionBusyKey === `uninstall:${entry.id}`
                  return (
                    <div
                      key={entry.id}
                      style={{
                        padding: '9px 11px',
                        borderRadius: 8,
                        background: 'var(--field)',
                        border: `1px solid ${isActive ? 'var(--green)' : 'var(--stroke)'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                            v{entry.version}
                          </span>
                          {isActive && (
                            <span
                              style={{
                                fontSize: 10,
                                padding: '1px 7px',
                                borderRadius: 999,
                                background: 'var(--green-soft, var(--accent-soft))',
                                color: 'var(--green)',
                                fontWeight: 600
                              }}
                            >
                              {isZh ? '当前激活' : 'Active'}
                            </span>
                          )}
                          <span
                            className="mono"
                            style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: 'var(--raised)',
                              border: '1px solid var(--stroke)',
                              color: 'var(--text-dim)'
                            }}
                          >
                            {entry.source === 'managed'
                              ? isZh
                                ? '官方托管 (managed)'
                                : 'managed'
                              : isZh
                                ? '外部接管 (adopted)'
                                : 'adopted'}
                          </span>
                          <span
                            className="mono"
                            style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: 'var(--raised)',
                              border: '1px solid var(--stroke)',
                              color: 'var(--text-dim)'
                            }}
                          >
                            {entry.cudaVariant}
                          </span>
                          {entry.hasW4a4 && (
                            <span
                              className="mono"
                              style={{
                                fontSize: 10,
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: 'var(--accent-soft)',
                                color: 'var(--accent)'
                              }}
                            >
                              W4A4
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {!isActive && (
                            <button
                              type="button"
                              className="pill-btn active"
                              disabled={busy}
                              onClick={() => void handleActivateVersion(entry.id)}
                            >
                              {isZh ? '切换为当前' : 'Set Active'}
                            </button>
                          )}
                          {!confirmingUninstall ? (
                            <button
                              type="button"
                              className="pill-btn danger"
                              disabled={busy}
                              onClick={() => setUninstallConfirmId(entry.id)}
                            >
                              <StudioIcon name="trash" size={11} />
                              <span>{isZh ? '卸载' : 'Uninstall'}</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="pill-btn danger"
                                disabled={busy}
                                onClick={() => void handleUninstallVersion(entry)}
                              >
                                {isZh ? '确认卸载' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                className="tool-btn"
                                disabled={busy}
                                onClick={() => setUninstallConfirmId(null)}
                                style={{ height: 24, padding: '0 8px' }}
                              >
                                {isZh ? '取消' : 'Cancel'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="mono settings-hint" style={{ wordBreak: 'break-all' }}>
                        {entry.exePath}
                      </div>
                      {confirmingUninstall && (
                        <div className="settings-hint" style={{ color: 'var(--amber)' }}>
                          {entry.source === 'managed'
                            ? isZh
                              ? '将永久删除该托管版本安装目录中的文件。'
                              : 'This will remove the managed installation directory from disk.'
                            : isZh
                              ? '仅从 DirectCut 移除接管记录，不会删除您磁盘上的原 tela.exe 文件。'
                              : 'Only removes the adopted record; original files on disk remain untouched.'}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* 可安装版本列表 */}
          <div className="settings-section" style={{ gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div className="section-label" style={{ margin: 0 }}>
                {isZh ? '可安装发行版 (GitHub Releases)' : 'Available Releases (GitHub Releases)'}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span>CUDA</span>
                  <select
                    className="inspector-select mono"
                    value={cudaVariant}
                    onChange={(e) => setCudaVariant(e.target.value as TelaCudaVariant)}
                  >
                    <option value="auto">auto</option>
                    <option value="cu128">cu128</option>
                    <option value="cu134">cu134</option>
                  </select>
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 11,
                    color: 'var(--text-dim)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={includeW4a4}
                    onChange={(e) => setIncludeW4a4(e.target.checked)}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span>{isZh ? '包含 W4A4 DLL' : 'Include W4A4 DLL'}</span>
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {versions.map((ver) => {
                const effectiveCuda: 'cu128' | 'cu134' = cudaVariant === 'cu134' ? 'cu134' : 'cu128'
                const asset = ver.assets[effectiveCuda] || ver.assets.cu128 || ver.assets.cu134
                const approxTotal =
                  (asset?.approxBytes || 0) + (includeW4a4 ? asset?.w4a4ApproxBytes || 0 : 0)
                const installing = versionBusyKey === `install:${ver.version}`

                return (
                  <div
                    key={ver.version}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: 'var(--field)',
                      border: `1px solid ${ver.recommended ? 'var(--accent)' : 'var(--stroke)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                          {ver.tag || `v${ver.version}`}
                        </span>
                        {ver.recommended && (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 7px',
                              borderRadius: 999,
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)',
                              fontWeight: 600
                            }}
                          >
                            {isZh ? '推荐' : 'Recommended'}
                          </span>
                        )}
                        {ver.active && (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 7px',
                              borderRadius: 999,
                              background: 'var(--green-soft, var(--accent-soft))',
                              color: 'var(--green)',
                              fontWeight: 600
                            }}
                          >
                            {isZh ? '当前激活' : 'Active'}
                          </span>
                        )}
                        {ver.installed && !ver.active && (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 7px',
                              borderRadius: 999,
                              background: 'var(--raised)',
                              border: '1px solid var(--stroke)',
                              color: 'var(--text-dim)'
                            }}
                          >
                            {isZh ? '已安装' : 'Installed'}
                          </span>
                        )}
                        {!ver.meetsMinVersion && (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 7px',
                              borderRadius: 999,
                              background: 'var(--raised)',
                              border: '1px solid var(--amber)',
                              color: 'var(--amber)'
                            }}
                          >
                            {isZh ? '低于最低支持版本' : 'Below Min Supported'}
                          </span>
                        )}
                        {ver.publishedAt && (
                          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                            {formatDateShort(ver.publishedAt)}
                          </span>
                        )}
                        {approxTotal > 0 && (
                          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                            ~{formatBytesHuman(approxTotal)}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {ver.releaseUrl && (
                          <a
                            href={ver.releaseUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="tool-btn"
                            style={{
                              height: 24,
                              padding: '0 8px',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4
                            }}
                          >
                            <span>Release</span>
                            <StudioIcon name="external" size={11} />
                          </a>
                        )}
                        {ver.installed && !ver.active && ver.installedEntry ? (
                          <button
                            type="button"
                            className="pill-btn active"
                            onClick={() => void handleActivateVersion(ver.installedEntry!.id)}
                          >
                            {isZh ? '设为当前' : 'Activate'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={`pill-btn ${ver.recommended && !ver.installed ? 'prominent' : ''}`}
                            disabled={installing}
                            onClick={() =>
                              void handleInstallVersion({
                                version: ver.version,
                                cudaVariant,
                                includeW4a4,
                                activate: true
                              })
                            }
                          >
                            <StudioIcon name="rocket" size={11} />
                            <span>
                              {installing
                                ? isZh
                                  ? '安装中...'
                                  : 'Installing...'
                                : ver.installed
                                  ? isZh
                                    ? '重新安装'
                                    : 'Reinstall'
                                  : isZh
                                    ? '安装'
                                    : 'Install'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="settings-hint">
                      {isZh ? ver.releaseNotesZh : ver.releaseNotesEn}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </>
      )}

      {/* ============================================================
          子页签 2：模型库
         ============================================================ */}
      {subTab === 'models' && (
        <>
          {/* 3 档推荐配置 */}
          <div className="settings-section" style={{ gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div className="section-label" style={{ margin: 0 }}>
                {isZh ? '一键推荐模型配置' : 'Recommended Model Presets'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  {isZh ? '下载量化变体：' : 'Quant Variant:'}
                </span>
                <select
                  className="inspector-select mono"
                  value={globalQuant}
                  onChange={(e) => setGlobalQuant(e.target.value as ModelQuantVariant)}
                >
                  <option value="auto">
                    auto ({status?.recommendedQuant || 'int8_convrot'})
                  </option>
                  <option value="nvfp4">nvfp4</option>
                  <option value="int8_convrot">int8_convrot</option>
                  <option value="int4">int4</option>
                  <option value="bf16">bf16</option>
                  <option value="fp8">fp8</option>
                </select>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 8
              }}
            >
              {(catalog?.presets ?? []).map((preset) => {
                const busy = packBusyKey === `preset:${preset.id}`
                return (
                  <div
                    key={preset.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: 'var(--field)',
                      border: `1px solid ${preset.recommended ? 'var(--accent)' : 'var(--stroke)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 8
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                          {isZh ? preset.nameZh : preset.nameEn}
                        </span>
                        {preset.recommended && (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              borderRadius: 999,
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)',
                              fontWeight: 600
                            }}
                          >
                            {isZh ? '推荐' : 'Rec'}
                          </span>
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
                        ~{preset.approxGbInt8} GB · {preset.packIds.length} {isZh ? '包' : 'packs'}
                      </div>
                      <div className="settings-hint">{isZh ? preset.descriptionZh : preset.descriptionEn}</div>
                    </div>

                    <button
                      type="button"
                      className={`pill-btn ${preset.recommended ? 'prominent' : ''}`}
                      disabled={busy}
                      onClick={() =>
                        void handleDownloadPacks(
                          { preset: preset.id, quantVariant: globalQuant },
                          `preset:${preset.id}`
                        )
                      }
                      style={{ alignSelf: 'flex-start' }}
                    >
                      <StudioIcon name="package" size={11} />
                      <span>
                        {busy
                          ? isZh
                            ? '排队中...'
                            : 'Queuing...'
                          : isZh
                            ? '下载此配置'
                            : 'Download Preset'}
                      </span>
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          {renderInlineLicenseConfirm('download_packs')}

          {/* 删除模型包影响确认面板 */}
          {deleteImpactTarget && (
            <div
              data-testid="tela-delete-pack-impact"
              className="settings-section"
              style={{ borderColor: 'var(--red)', background: 'var(--sheet)', gap: 8 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <StudioIcon name="alert" size={15} style={{ color: 'var(--red)' }} />
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {isZh
                    ? `确认删除模型包：${deleteImpactTarget.pack.nameZh}`
                    : `Confirm Delete Model Pack: ${deleteImpactTarget.pack.nameEn}`}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                <div style={{ padding: '7px 9px', borderRadius: 6, background: 'var(--field)', border: '1px solid var(--stroke)' }}>
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{isZh ? '可释放磁盘空间' : 'Reclaimable Space'}</div>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)', marginTop: 2 }}>
                    {formatBytesHuman(deleteImpactTarget.impact.reclaimableBytes)}
                  </div>
                </div>
                <div style={{ padding: '7px 9px', borderRadius: 6, background: 'var(--field)', border: '1px solid var(--stroke)' }}>
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{isZh ? '将删除独占文件' : 'Files to Delete'}</div>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>
                    {deleteImpactTarget.impact.deletableFiles.length}
                  </div>
                </div>
                <div style={{ padding: '7px 9px', borderRadius: 6, background: 'var(--field)', border: '1px solid var(--stroke)' }}>
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{isZh ? '共用自动保留' : 'Shared Files Kept'}</div>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>
                    {deleteImpactTarget.impact.keptSharedFiles.length}
                  </div>
                </div>
              </div>

              {deleteImpactTarget.impact.affectedCapabilities.length > 0 && (
                <div className="settings-hint" style={{ color: 'var(--amber)' }}>
                  {isZh ? '删除后将不可用的 AI 能力：' : 'Capabilities that will become unavailable: '}
                  {deleteImpactTarget.impact.affectedCapabilities
                    .map((cid) => {
                      const info = capabilityMap.get(cid)
                      return info ? (isZh ? info.nameZh : info.nameEn) : cid
                    })
                    .join('、')}
                </div>
              )}

              {deleteImpactTarget.impact.keptSharedFiles.length > 0 && (
                <div className="settings-hint">
                  {isZh ? '以下共用文件被其他已安装包引用，将自动保留：' : 'Shared files kept for other installed packs: '}
                  <span className="mono">
                    {deleteImpactTarget.impact.keptSharedFiles
                      .map((sf) => `${sf.key} (${sf.usedByPacks.join(', ')})`)
                      .join('; ')}
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="pill-btn"
                  disabled={deletingPack}
                  onClick={() => setDeleteImpactTarget(null)}
                >
                  {isZh ? '取消' : 'Cancel'}
                </button>
                <button
                  type="button"
                  data-testid="tela-confirm-delete-pack-btn"
                  className="pill-btn danger"
                  disabled={deletingPack}
                  onClick={() => void handleConfirmDeletePack()}
                >
                  <StudioIcon name="trash" size={11} />
                  <span>
                    {deletingPack
                      ? isZh
                        ? '正在删除...'
                        : 'Deleting...'
                      : isZh
                        ? '确认删除并释放空间'
                        : 'Delete & Reclaim Space'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* AI 能力就绪表 */}
          <div className="settings-section" style={{ gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div className="section-label" style={{ margin: 0 }}>
                {isZh
                  ? `AI 能力就绪表 (${readyCapCount}/${totalCapCount})`
                  : `AI Capability Readiness (${readyCapCount}/${totalCapCount})`}
              </div>
              {capabilityFilter && (
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => setCapabilityFilter(null)}
                  style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
                >
                  {isZh ? '清除能力筛选' : 'Clear Capability Filter'}
                </button>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))',
                gap: 6
              }}
            >
              {(status?.capabilityList ?? []).map((cap) => {
                const selected = capabilityFilter === cap.id
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => {
                      const next = selected ? null : cap.id
                      setCapabilityFilter(next)
                      setCategoryFilter('all')
                      if (next) {
                        packsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                      }
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '8px 9px',
                      borderRadius: 7,
                      background: selected ? 'var(--raised)' : 'var(--field)',
                      border: `1px solid ${selected ? 'var(--accent)' : 'var(--stroke)'}`,
                      color: 'var(--text)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 999,
                            flexShrink: 0,
                            background: cap.ready ? 'var(--green)' : 'var(--amber)'
                          }}
                        />
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {isZh ? cap.nameZh : cap.nameEn}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: 10,
                          color: cap.ready ? 'var(--green)' : 'var(--text-faint)',
                          flexShrink: 0
                        }}
                      >
                        {cap.ready ? (isZh ? '就绪' : 'Ready') : isZh ? '缺失' : 'Missing'}
                      </span>
                    </div>

                    {!cap.ready && (
                      <div className="settings-hint" style={{ fontSize: 10.5, lineHeight: 1.35 }}>
                        {cap.missingSlots.length > 0
                          ? `${isZh ? '缺少：' : 'Missing: '}${cap.missingSlots
                              .slice(0, 2)
                              .map((s) => s.suggestedFilename)
                              .join(', ')}${cap.missingSlots.length > 2 ? ' ...' : ''}`
                          : cap.missingFiles.length > 0
                            ? `${isZh ? '缺少：' : 'Missing: '}${cap.missingFiles.slice(0, 2).join(', ')}`
                            : ''}
                        {cap.recommendedPackIds.length > 0 && (
                          <div className="mono" style={{ color: 'var(--accent)', marginTop: 2 }}>
                            {isZh ? '点击定位推荐包：' : 'Locate packs: '}
                            {cap.recommendedPackIds.join(', ')}
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 模型包列表与分类过滤 */}
          <div ref={packsAnchorRef} className="settings-section" style={{ gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div className="section-label" style={{ margin: 0 }}>
                {isZh
                  ? `模型包清单 (${filteredPacks.length}/${status?.packs.length ?? 0})`
                  : `Model Packs (${filteredPacks.length}/${status?.packs.length ?? 0})`}
              </div>
              <input
                type="text"
                className="inspector-input"
                placeholder={isZh ? '搜索模型包名称或用途...' : 'Filter packs by name or use...'}
                value={packSearch}
                onChange={(e) => setPackSearch(e.target.value)}
                style={{ width: 210 }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              {PACK_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`tool-btn ${categoryFilter === cat ? 'active' : ''}`}
                  onClick={() => setCategoryFilter(cat)}
                  style={{ height: 24, padding: '0 9px', fontSize: 11 }}
                >
                  {categoryLabel(cat, isZh)}
                </button>
              ))}
            </div>

            {capabilityFilter && (
              <div
                style={{
                  padding: '6px 10px',
                  borderRadius: 6,
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: 11
                }}
              >
                <span>
                  {isZh ? '正在按 AI 能力筛选关联模型包：' : 'Filtered by AI capability: '}
                  <strong>
                    {isZh
                      ? capabilityMap.get(capabilityFilter)?.nameZh || capabilityFilter
                      : capabilityMap.get(capabilityFilter)?.nameEn || capabilityFilter}
                  </strong>
                </span>
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => setCapabilityFilter(null)}
                  style={{ height: 22, padding: '0 8px' }}
                >
                  {isZh ? '显示全部' : 'Show All'}
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredPacks.map((pack) => {
                const stMeta = packStatusMeta(pack.status, isZh)
                const selectedVariant =
                  (packVariantOverrides[pack.id] as string | undefined) || pack.selectedVariant
                const expanded = Boolean(expandedPacks[pack.id])
                const busy =
                  packBusyKey === `pack:${pack.id}` ||
                  packBusyKey === `import:${pack.id}` ||
                  packBusyKey === `inspect:${pack.id}`

                const isHighlighted = Boolean(highlightedPackId && highlightedPackId === pack.id)
                return (
                  <div
                    key={pack.id}
                    data-testid={`tela-pack-card-${pack.id}`}
                    data-highlighted={isHighlighted ? 'true' : 'false'}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: isHighlighted ? 'var(--accent-soft)' : 'var(--field)',
                      border: `1px solid ${
                        isHighlighted
                          ? 'var(--accent)'
                          : pack.status === 'installed'
                            ? 'var(--green)'
                            : pack.status === 'verify_failed'
                              ? 'var(--red)'
                              : 'var(--stroke)'
                      }`,
                      boxShadow: isHighlighted ? '0 0 0 1px var(--accent)' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                            {isZh ? pack.nameZh : pack.nameEn}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 7px',
                              borderRadius: 999,
                              border: `1px solid ${stMeta.color}`,
                              color: stMeta.color,
                              fontWeight: 600
                            }}
                          >
                            {stMeta.label}
                          </span>
                          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                            {formatBytesHuman(pack.installedBytes)} / {formatBytesHuman(pack.totalApproxBytes)}
                          </span>
                          {pack.license?.id &&
                            (pack.license.url ? (
                              <a
                                href={pack.license.url}
                                target="_blank"
                                rel="noreferrer"
                                title={isZh ? pack.license.summaryZh : pack.license.summaryEn}
                                style={{
                                  fontSize: 10,
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                  background: 'var(--raised)',
                                  border: '1px solid var(--stroke)',
                                  color: 'var(--text-dim)',
                                  textDecoration: 'none',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3
                                }}
                              >
                                <span>{pack.license.id}</span>
                                <StudioIcon name="external" size={9} />
                              </a>
                            ) : (
                              <span
                                title={isZh ? pack.license.summaryZh : pack.license.summaryEn}
                                style={{
                                  fontSize: 10,
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                  background: 'var(--raised)',
                                  border: '1px solid var(--stroke)',
                                  color: 'var(--text-dim)'
                                }}
                              >
                                {pack.license.id}
                              </span>
                            ))}
                        </div>
                        <div className="settings-hint">
                          {isZh ? pack.descriptionZh : pack.descriptionEn}
                        </div>
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                          {isZh ? '最低 Tela: ' : 'Min Tela: '}v{pack.minTelaVersion} ·{' '}
                          {isZh ? pack.gpuRequirement.noteZh : pack.gpuRequirement.noteEn}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {pack.availableVariants.length > 1 && (
                          <select
                            className="inspector-select mono"
                            value={selectedVariant}
                            aria-label={isZh ? '模型量化变体' : 'Model quant variant'}
                            onChange={(e) =>
                              setPackVariantOverrides((prev) => ({
                                ...prev,
                                [pack.id]: e.target.value as ModelQuantVariant
                              }))
                            }
                          >
                            {pack.availableVariants.map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        )}

                        {pack.localImportOnly ? (
                          <button
                            type="button"
                            className="pill-btn active"
                            disabled={busy}
                            onClick={() => void handleLocalImportForPack(pack)}
                          >
                            <StudioIcon name="folder" size={11} />
                            <span>{isZh ? '导入本地文件' : 'Import Local File'}</span>
                          </button>
                        ) : (
                          pack.status !== 'installed' && (
                            <button
                              type="button"
                              className="pill-btn prominent"
                              disabled={busy}
                              onClick={() =>
                                void handleDownloadPacks(
                                  {
                                    packIds: [pack.id],
                                    quantVariant: selectedVariant as ModelQuantVariant
                                  },
                                  `pack:${pack.id}`
                                )
                              }
                            >
                              <StudioIcon name="package" size={11} />
                              <span>
                                {busy
                                  ? isZh
                                    ? '处理中...'
                                    : 'Working...'
                                  : pack.status === 'partial'
                                    ? isZh
                                      ? '补齐缺失'
                                      : 'Complete'
                                    : isZh
                                      ? '下载'
                                      : 'Download'}
                              </span>
                            </button>
                          )
                        )}

                        {(pack.status === 'installed' || pack.status === 'partial' || pack.status === 'verify_failed') && (
                          <button
                            type="button"
                            className="pill-btn danger"
                            disabled={busy}
                            onClick={() => void handleInspectDeletePack(pack)}
                          >
                            <StudioIcon name="trash" size={11} />
                            <span>{isZh ? '删除' : 'Delete'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          className="tool-btn"
                          onClick={() =>
                            setExpandedPacks((prev) => ({ ...prev, [pack.id]: !prev[pack.id] }))
                          }
                          style={{ height: 24, padding: '0 8px', fontSize: 10.5 }}
                        >
                          <StudioIcon name="layers" size={11} />
                          <span>
                            {expanded
                              ? isZh
                                ? '收起文件'
                                : 'Hide Files'
                              : isZh
                                ? `文件 (${pack.files.length})`
                                : `Files (${pack.files.length})`}
                          </span>
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          paddingTop: 6,
                          borderTop: '1px solid var(--hairline)'
                        }}
                      >
                        {pack.files.map((f) => {
                          const fColor =
                            f.status === 'installed'
                              ? 'var(--green)'
                              : f.status === 'downloading'
                                ? 'var(--accent)'
                                : f.status === 'verify_failed'
                                  ? 'var(--red)'
                                  : 'var(--text-faint)'
                          return (
                            <div
                              key={f.key}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                fontSize: 11,
                                padding: '4px 7px',
                                borderRadius: 5,
                                background: 'var(--raised)'
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <span className="mono" style={{ color: 'var(--text)', wordBreak: 'break-all' }}>
                                  {f.targetSubdir}/{f.filename}
                                </span>
                                {f.shared && (
                                  <span
                                    style={{
                                      marginLeft: 6,
                                      fontSize: 9.5,
                                      padding: '0 5px',
                                      borderRadius: 4,
                                      border: '1px solid var(--stroke)',
                                      color: 'var(--text-dim)'
                                    }}
                                  >
                                    {isZh ? '共用去重' : 'Shared'}
                                  </span>
                                )}
                                {f.verifyError && (
                                  <div style={{ color: 'var(--red)', fontSize: 10.5 }}>{f.verifyError}</div>
                                )}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                                  {formatBytesHuman(f.bytesOnDisk || f.approxBytes)}
                                </span>
                                <span style={{ fontSize: 10.5, fontWeight: 600, color: fColor }}>
                                  {f.status === 'installed'
                                    ? isZh
                                      ? '已安装'
                                      : 'Installed'
                                    : f.status === 'downloading'
                                      ? `${Math.round((f.downloadProgress || 0) * 100)}%`
                                      : f.status === 'verify_failed'
                                        ? isZh
                                          ? '校验失败'
                                          : 'Failed'
                                        : isZh
                                          ? '缺失'
                                          : 'Missing'}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* 自定义模型导入区 */}
          <div className="settings-section" style={{ gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div className="section-label" style={{ margin: 0 }}>
                {isZh ? '自定义模型与社区 LoRA 导入' : 'Import Custom Model or Community LoRA'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <button
                  type="button"
                  className={`pill-btn ${importMode === 'local' ? 'active' : ''}`}
                  onClick={() => setImportMode('local')}
                >
                  <StudioIcon name="folder" size={11} />
                  <span>{isZh ? '本地 .safetensors' : 'Local File'}</span>
                </button>
                <button
                  type="button"
                  className={`pill-btn ${importMode === 'remote' ? 'active' : ''}`}
                  onClick={() => setImportMode('remote')}
                >
                  <StudioIcon name="link" size={11} />
                  <span>{isZh ? 'HF 仓库 / 远程 URL' : 'HF Repo / Remote URL'}</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                <span>{isZh ? '目标模型子目录 (targetSubdir)' : 'Target Subdir'}</span>
                <select
                  className="inspector-select mono"
                  value={importSubdir}
                  onChange={(e) => setImportSubdir(e.target.value as TelaModelSubdir)}
                >
                  {MODEL_SUBDIRS.map((dir) => (
                    <option key={dir} value={dir}>
                      {dir}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                <span>{isZh ? '自定义保存文件名（可选）' : 'Custom Filename (Optional)'}</span>
                <input
                  type="text"
                  className="inspector-input mono"
                  placeholder="my_lora.safetensors"
                  value={importFilename}
                  onChange={(e) => setImportFilename(e.target.value)}
                />
              </label>
            </div>

            {importMode === 'local' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="text"
                    className="inspector-input mono"
                    style={{ flex: 1, minWidth: 0 }}
                    placeholder={isZh ? '选择或粘贴本地权重文件路径...' : 'Select or paste local weight path...'}
                    value={importSourcePath}
                    onChange={(e) => setImportSourcePath(e.target.value)}
                  />
                  <button
                    type="button"
                    className="tool-btn"
                    onClick={async () => {
                      const picked = await window.directCut?.tela?.pickFile?.({
                        title: isZh ? '选择本地权重文件' : 'Select Local Model File',
                        filters: [
                          { name: 'Model Weights', extensions: ['safetensors', 'bin', 'pt', 'pth', 'ckpt', 'gguf', 'onnx'] },
                          { name: 'All Files', extensions: ['*'] }
                        ]
                      })
                      if (picked) setImportSourcePath(picked)
                    }}
                    style={{ height: 24, padding: '0 9px' }}
                  >
                    {isZh ? '浏览...' : 'Browse...'}
                  </button>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={importCopyToDir}
                    onChange={(e) => setImportCopyToDir(e.target.checked)}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span>
                    {isZh
                      ? '复制到模型主目录对应子文件夹（取消勾选则原地索引登记）'
                      : 'Copy into primary models directory (uncheck to index in place)'}
                  </span>
                </label>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <input
                  type="text"
                  className="inspector-input mono"
                  placeholder={
                    isZh
                      ? '直接下载 URL（优先，如 https://huggingface.co/.../resolve/main/file.safetensors）'
                      : 'Direct URL (optional, takes priority over repo/path)'
                  }
                  value={importRemoteUrl}
                  onChange={(e) => setImportRemoteUrl(e.target.value)}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 100px', gap: 6 }}>
                  <input
                    type="text"
                    className="inspector-input mono"
                    placeholder="HF Repo (e.g. org/repo)"
                    value={importRepo}
                    onChange={(e) => setImportRepo(e.target.value)}
                  />
                  <input
                    type="text"
                    className="inspector-input mono"
                    placeholder="Remote Path (e.g. loras/foo.safetensors)"
                    value={importRemotePath}
                    onChange={(e) => setImportRemotePath(e.target.value)}
                  />
                  <input
                    type="text"
                    className="inspector-input mono"
                    placeholder="main"
                    value={importRevision}
                    onChange={(e) => setImportRevision(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="pill-btn active"
                disabled={importBusy}
                onClick={() => void handleSubmitCustomImport()}
              >
                <StudioIcon name="plus" size={11} />
                <span>
                  {importBusy
                    ? isZh
                      ? '正在导入...'
                      : 'Importing...'
                    : importMode === 'local'
                      ? isZh
                        ? '导入并校验本地模型'
                        : 'Import Local Model'
                      : isZh
                        ? '开始下载并登记'
                        : 'Download & Register'}
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* ============================================================
          子页签 3：下载与存储
         ============================================================ */}
      {subTab === 'storage' && (
        <>
          {/* 模型主目录与磁盘空间 */}
          <div className="settings-section" style={{ gap: 9 }}>
            <div className="section-label" style={{ margin: 0 }}>
              {isZh ? '模型主目录与磁盘空间' : 'Primary Models Directory & Disk Space'}
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'var(--field)',
                border: '1px solid var(--stroke)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--text)', wordBreak: 'break-all', flex: 1, minWidth: 180 }}>
                  {status?.modelsDir || (isZh ? '尚未设置模型存储主目录' : 'Primary models directory not set')}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pill-btn active"
                    disabled={storageBusy}
                    onClick={() => void handleChangePrimaryModelsDir()}
                  >
                    <StudioIcon name="folder" size={11} />
                    <span>{isZh ? '更改目录' : 'Change Folder'}</span>
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    disabled={storageBusy}
                    onClick={() => void handleAdoptModelDir(true)}
                  >
                    <StudioIcon name="folderStack" size={11} />
                    <span>{isZh ? '接管已有目录' : 'Adopt Existing Dir'}</span>
                  </button>
                </div>
              </div>

              {status?.diskSpace && status.diskSpace.totalBytes > 0 && (() => {
                const { availableBytes, totalBytes } = status.diskSpace
                const usedPct = Math.min(100, Math.max(2, Math.round(((totalBytes - availableBytes) / totalBytes) * 100)))
                const availGb = availableBytes / (1024 * 1024 * 1024)
                const barColor =
                  availGb < 5 ? 'var(--red)' : availGb < 20 ? 'var(--amber)' : 'var(--green)'
                return (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-dim)' }}>
                      <span>{isZh ? '所在磁盘容量' : 'Disk Capacity'}</span>
                      <span className="mono">
                        {isZh ? '剩余 ' : 'Free '}
                        <strong style={{ color: barColor }}>{formatBytesHuman(availableBytes)}</strong>
                        {' / '}
                        {formatBytesHuman(totalBytes)}
                      </span>
                    </div>
                    <div className="export-progress-track">
                      <div
                        className="export-progress-fill"
                        style={{ width: `${usedPct}%`, background: barColor }}
                      />
                    </div>
                  </div>
                )
              })()}

              {lastAdoptScan && (
                <div
                  style={{
                    padding: '7px 10px',
                    borderRadius: 6,
                    background: 'var(--raised)',
                    border: '1px solid var(--green)',
                    fontSize: 11
                  }}
                >
                  {isZh
                    ? `最近接管扫描 (${lastAdoptScan.scannedDir})：共发现 ${lastAdoptScan.scannedFilesCount} 个文件，匹配 ${lastAdoptScan.recognizedCount} 个（新登记 ${lastAdoptScan.newlyRegisteredCount} 个），就绪 ${lastAdoptScan.capabilitiesReady.length} 项能力。`
                    : `Last adopt scan (${lastAdoptScan.scannedDir}): ${lastAdoptScan.scannedFilesCount} files, ${lastAdoptScan.recognizedCount} recognized (${lastAdoptScan.newlyRegisteredCount} new), ${lastAdoptScan.capabilitiesReady.length} capabilities ready.`}
                </div>
              )}
            </div>
          </div>

          {/* 附加只读模型目录 */}
          <div className="settings-section" style={{ gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div className="section-label" style={{ margin: 0 }}>
                {isZh
                  ? `附加只读模型目录 (${status?.extraModelDirs.length ?? 0})`
                  : `Extra Read-Only Model Directories (${status?.extraModelDirs.length ?? 0})`}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="tool-btn"
                  disabled={storageBusy}
                  onClick={() => void handleAddExtraModelDir()}
                  style={{ height: 24, padding: '0 9px', gap: 4 }}
                >
                  <StudioIcon name="plus" size={11} />
                  <span>{isZh ? '添加目录' : 'Add Dir'}</span>
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  disabled={storageBusy}
                  onClick={() => void handleAdoptModelDir(false)}
                  style={{ height: 24, padding: '0 9px', gap: 4 }}
                >
                  <StudioIcon name="folderStack" size={11} />
                  <span>{isZh ? '接管只读目录' : 'Adopt Read-Only'}</span>
                </button>
              </div>
            </div>

            <div className="settings-hint">
              {isZh
                ? '可挂载本机 ComfyUI/models 或其他盘符已有模型目录作为只读检索来源，不会向其中写入新下载文件。'
                : 'Mount existing ComfyUI/models or secondary drives as read-only lookup directories without writing new downloads there.'}
            </div>

            {(status?.extraModelDirs ?? []).length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(status?.extraModelDirs ?? []).map((dir) => (
                  <div
                    key={dir}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 6,
                      background: 'var(--field)',
                      border: '1px solid var(--stroke)'
                    }}
                  >
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text)', wordBreak: 'break-all' }}>
                      {dir}
                    </span>
                    <button
                      type="button"
                      className="tool-btn"
                      disabled={storageBusy}
                      onClick={() => void handleRemoveExtraModelDir(dir)}
                      style={{ height: 22, padding: '0 8px', color: 'var(--red)' }}
                    >
                      <StudioIcon name="trash" size={11} />
                      <span>{isZh ? '移除' : 'Remove'}</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="settings-hint" style={{ color: 'var(--text-faint)' }}>
                {isZh ? '暂未配置附加只读目录。' : 'No extra read-only directories configured.'}
              </div>
            )}
          </div>

          {/* 网络与下载引擎配置 */}
          {networkForm && (
            <div className="settings-section" style={{ gap: 10 }}>
              <div className="section-label" style={{ margin: 0 }}>
                {isZh ? '下载源、网络代理与安全阈值' : 'Download Sources, Proxy & Safety Threshold'}
              </div>

              {/* Hugging Face 下载源 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span>{isZh ? 'Hugging Face 下载源' : 'Hugging Face Source'}</span>
                  <select
                    className="inspector-select"
                    value={networkForm.hfSourceMode}
                    onChange={(e) =>
                      setNetworkForm({ ...networkForm, hfSourceMode: e.target.value as DownloadSourceMode })
                    }
                  >
                    <option value="official">{isZh ? '官方源 (huggingface.co)' : 'Official (huggingface.co)'}</option>
                    <option value="mirror">{isZh ? '加速镜像站' : 'Mirror Preset'}</option>
                    <option value="custom">{isZh ? '自定义 URL 模板' : 'Custom URL Template'}</option>
                  </select>
                </label>

                {networkForm.hfSourceMode === 'mirror' && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                    <span>{isZh ? 'HF 镜像节点' : 'HF Mirror'}</span>
                    <select
                      className="inspector-select"
                      value={networkForm.hfMirrorId}
                      onChange={(e) => setNetworkForm({ ...networkForm, hfMirrorId: e.target.value })}
                    >
                      {hfMirrors.map((m) => (
                        <option key={m.id} value={m.id}>
                          {isZh ? m.labelZh : m.labelEn}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {networkForm.hfSourceMode === 'custom' && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                    <span>{isZh ? 'HF 自定义 URL 模板' : 'HF Custom URL Template'}</span>
                    <input
                      type="text"
                      className="inspector-input mono"
                      placeholder={
                        catalog?.downloadMirrors?.huggingface?.customTemplateHint ||
                        'https://mirror.example.com/{repo}/resolve/{revision}/{path}'
                      }
                      value={networkForm.hfCustomUrlTemplate}
                      onChange={(e) =>
                        setNetworkForm({ ...networkForm, hfCustomUrlTemplate: e.target.value })
                      }
                    />
                  </label>
                )}
              </div>

              {/* GitHub 下载源 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span>{isZh ? 'GitHub 下载源 (Tela 发行版)' : 'GitHub Source (Tela Releases)'}</span>
                  <select
                    className="inspector-select"
                    value={networkForm.githubSourceMode}
                    onChange={(e) =>
                      setNetworkForm({ ...networkForm, githubSourceMode: e.target.value as DownloadSourceMode })
                    }
                  >
                    <option value="official">{isZh ? '官方源 (github.com)' : 'Official (github.com)'}</option>
                    <option value="mirror">{isZh ? '加速镜像站' : 'Mirror Preset'}</option>
                    <option value="custom">{isZh ? '自定义 URL 模板' : 'Custom URL Template'}</option>
                  </select>
                </label>

                {networkForm.githubSourceMode === 'mirror' && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                    <span>{isZh ? 'GitHub 镜像节点' : 'GitHub Mirror'}</span>
                    <select
                      className="inspector-select"
                      value={networkForm.githubMirrorId}
                      onChange={(e) => setNetworkForm({ ...networkForm, githubMirrorId: e.target.value })}
                    >
                      {ghMirrors.map((m) => (
                        <option key={m.id} value={m.id}>
                          {isZh ? m.labelZh : m.labelEn}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {networkForm.githubSourceMode === 'custom' && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                    <span>{isZh ? 'GitHub 自定义 URL 模板' : 'GitHub Custom URL Template'}</span>
                    <input
                      type="text"
                      className="inspector-input mono"
                      placeholder={
                        catalog?.downloadMirrors?.github?.customTemplateHint ||
                        'https://mirror.example.com/{repo}/releases/download/{tag}/{asset}'
                      }
                      value={networkForm.githubCustomUrlTemplate}
                      onChange={(e) =>
                        setNetworkForm({ ...networkForm, githubCustomUrlTemplate: e.target.value })
                      }
                    />
                  </label>
                )}
              </div>

              {/* 代理与 HF Token */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span>{isZh ? '网络代理模式' : 'Proxy Mode'}</span>
                  <select
                    className="inspector-select"
                    value={networkForm.proxyMode}
                    onChange={(e) =>
                      setNetworkForm({ ...networkForm, proxyMode: e.target.value as ProxyMode })
                    }
                  >
                    <option value="system">{isZh ? '跟随系统代理' : 'System Proxy'}</option>
                    <option value="manual">{isZh ? '手动指定代理' : 'Manual Proxy'}</option>
                    <option value="none">{isZh ? '直连（不使用代理）' : 'Direct (No Proxy)'}</option>
                  </select>
                </label>

                {networkForm.proxyMode === 'manual' && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                    <span>{isZh ? '代理服务器地址' : 'Proxy URL'}</span>
                    <input
                      type="text"
                      className="inspector-input mono"
                      placeholder="http://127.0.0.1:7890"
                      value={networkForm.proxyUrl}
                      onChange={(e) => setNetworkForm({ ...networkForm, proxyUrl: e.target.value })}
                    />
                  </label>
                )}

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span>
                      HF Token{' '}
                      {status?.network.hasHfToken && !networkForm.clearHfToken && (
                        <span style={{ color: 'var(--green)' }}>
                          ({isZh ? '已配置' : 'Saved'})
                        </span>
                      )}
                    </span>
                    {status?.network.hasHfToken && !networkForm.clearHfToken && (
                      <button
                        type="button"
                        className="tool-btn"
                        onClick={() =>
                          setNetworkForm({ ...networkForm, hfTokenInput: '', clearHfToken: true })
                        }
                        style={{ height: 18, padding: '0 6px', fontSize: 10 }}
                      >
                        {isZh ? '清除' : 'Clear'}
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    className="inspector-input mono"
                    placeholder={
                      status?.network.hasHfToken && !networkForm.clearHfToken
                        ? isZh
                          ? '已保存（留空保持不变，输入新值将覆盖）'
                          : 'Saved (leave blank to keep)'
                        : 'hf_...'
                    }
                    value={networkForm.hfTokenInput}
                    onChange={(e) =>
                      setNetworkForm({
                        ...networkForm,
                        hfTokenInput: e.target.value,
                        clearHfToken: false
                      })
                    }
                  />
                </label>
              </div>

              {/* 并发、限速、Agent 阈值 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span>{isZh ? '文件并发数' : 'Concurrent Files'}</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    className="inspector-input mono"
                    value={networkForm.maxConcurrentFiles}
                    onChange={(e) =>
                      setNetworkForm({
                        ...networkForm,
                        maxConcurrentFiles: Math.max(1, Number(e.target.value) || 1)
                      })
                    }
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span>{isZh ? '分块并发数' : 'Chunk Concurrency'}</span>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    className="inspector-input mono"
                    value={networkForm.chunkConcurrency}
                    onChange={(e) =>
                      setNetworkForm({
                        ...networkForm,
                        chunkConcurrency: Math.max(1, Number(e.target.value) || 1)
                      })
                    }
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span>{isZh ? '全局限速 (MB/s, 0=不限)' : 'Speed Limit (MB/s, 0=∞)'}</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    className="inspector-input mono"
                    value={networkForm.maxSpeedMbPerSec}
                    onChange={(e) =>
                      setNetworkForm({
                        ...networkForm,
                        maxSpeedMbPerSec: Math.max(0, Number(e.target.value) || 0)
                      })
                    }
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span>{isZh ? 'Agent 确认阈值 (GB)' : 'Agent Confirm (GB)'}</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    className="inspector-input mono"
                    value={networkForm.agentConfirmThresholdGb}
                    onChange={(e) =>
                      setNetworkForm({
                        ...networkForm,
                        agentConfirmThresholdGb: Math.max(0, Number(e.target.value) || 0)
                      })
                    }
                  />
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  data-testid="tela-save-network-btn"
                  className="pill-btn prominent"
                  disabled={savingNetwork}
                  onClick={() => void handleSaveNetworkConfig()}
                >
                  <StudioIcon name="save" size={11} />
                  <span>
                    {savingNetwork
                      ? isZh
                        ? '正在保存...'
                        : 'Saving...'
                      : isZh
                        ? '保存下载与网络配置'
                        : 'Save Network Settings'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* 实时下载队列面板 */}
          <div className="settings-section" style={{ gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className="section-label" style={{ margin: 0 }}>
                  {isZh ? '实时下载队列' : 'Live Download Queue'}
                </div>
                {queueState && (
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                    {isZh
                      ? `进行中 ${queueState.activeCount} · 排队 ${queueState.queuedCount} · 暂停 ${queueState.pausedCount} · ${formatSpeedHuman(queueState.aggregateSpeedBytesPerSec)}`
                      : `Active ${queueState.activeCount} · Queued ${queueState.queuedCount} · Paused ${queueState.pausedCount} · ${formatSpeedHuman(queueState.aggregateSpeedBytesPerSec)}`}
                  </span>
                )}
              </div>

              {queueState && (queueState.activeCount > 0 || queueState.queuedCount > 0 || queueState.pausedCount > 0) && (
                <button
                  type="button"
                  className="pill-btn danger"
                  onClick={() => void handleQueueAction('cancel_all')}
                >
                  <StudioIcon name="stop" size={10} />
                  <span>{isZh ? '全部取消' : 'Cancel All'}</span>
                </button>
              )}
            </div>

            {!queueState || queueState.tasks.length === 0 ? (
              <div className="settings-hint">
                {isZh
                  ? '当前没有下载任务。所有下载均支持 HTTP Range 断点续传、分块并发与程序重启后自动恢复。'
                  : 'No download tasks yet. All downloads support HTTP Range resume, chunk concurrency, and restart recovery.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {queueState.tasks.map((task: DownloadTask) => {
                  const pct = Math.max(0, Math.min(100, Math.round((task.progress || 0) * 100)))
                  const meta = taskStateMeta(task.state, isZh)
                  const canPause = task.state === 'downloading' || task.state === 'queued'
                  const canResume = task.state === 'paused' || task.state === 'failed'
                  const canCancel =
                    task.state === 'downloading' ||
                    task.state === 'queued' ||
                    task.state === 'paused'

                  return (
                    <div
                      key={task.id}
                      style={{
                        padding: '9px 11px',
                        borderRadius: 8,
                        background: 'var(--field)',
                        border: '1px solid var(--stroke)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12, fontWeight: 600, wordBreak: 'break-all' }}>
                              {task.label || task.filename}
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                padding: '1px 6px',
                                borderRadius: 999,
                                border: `1px solid ${meta.color}`,
                                color: meta.color,
                                fontWeight: 600
                              }}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)', marginTop: 2 }}>
                            {formatBytesHuman(task.downloadedBytes)} / {formatBytesHuman(task.totalBytes)} ({pct}%)
                            {task.state === 'downloading' && (
                              <>
                                {' · '}
                                {formatSpeedHuman(task.speedBytesPerSec)}
                                {' · ETA '}
                                {formatEtaHuman(task.etaSec, isZh)}
                              </>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                          {canPause && (
                            <button
                              type="button"
                              className="tool-btn"
                              onClick={() => void handleQueueAction('pause', task.id)}
                              style={{ height: 24, padding: '0 8px', gap: 4 }}
                            >
                              <StudioIcon name="pause" size={10} />
                              <span>{isZh ? '暂停' : 'Pause'}</span>
                            </button>
                          )}
                          {canResume && (
                            <button
                              type="button"
                              className="pill-btn active"
                              onClick={() => void handleQueueAction('resume', task.id)}
                            >
                              <StudioIcon name="play" size={10} />
                              <span>{isZh ? '继续' : 'Resume'}</span>
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              className="tool-btn"
                              onClick={() => void handleQueueAction('cancel', task.id)}
                              style={{ height: 24, padding: '0 8px', color: 'var(--red)' }}
                            >
                              <StudioIcon name="stop" size={10} />
                              <span>{isZh ? '取消' : 'Cancel'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="export-progress-track" style={{ marginTop: 2 }}>
                        <div
                          className="export-progress-fill"
                          style={{
                            width: `${pct}%`,
                            background:
                              task.state === 'completed'
                                ? 'var(--green)'
                                : task.state === 'failed'
                                  ? 'var(--red)'
                                  : task.state === 'paused'
                                    ? 'var(--amber)'
                                    : 'var(--accent)'
                          }}
                        />
                      </div>

                      {task.errorMessage && (
                        <div style={{ fontSize: 11, color: 'var(--red)', wordBreak: 'break-word' }}>
                          {task.errorCode ? `[${task.errorCode}] ` : ''}
                          {task.errorMessage}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
