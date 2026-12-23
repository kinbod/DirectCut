// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (Fang Zhiwei) (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.0.0 Tela 外挂引擎与模型管理共享类型定义。
 *
 * 设计约定：
 * 1. 零 Electron / DOM / Node 运行时依赖，前后端（main / preload / renderer）与 MCP `manage_engine` 共用。
 * 2. `TelaLocalConfig` 与 C++ 阶段 1.6 的 `%APPDATA%\DirectCut\engines\tela.json` 键名 100% 对齐。
 */

/** Tela 标准模型子目录（与 TELA_MODELS / COMFYUI_MODELS 约定一致） */
export type TelaModelSubdir =
  | 'diffusion_models'
  | 'loras'
  | 'text_encoders'
  | 'vae'
  | 'model_patches'
  | 'latent_upscale_models'

/** Tela Windows CUDA 发行包变体 */
export type TelaCudaVariant = 'auto' | 'cu128' | 'cu134'

/** 模型量化变体 */
export type ModelQuantVariant =
  | 'auto'
  | 'nvfp4'
  | 'int8_convrot'
  | 'int4'
  | 'bf16'
  | 'fp8'
  | 'int8_full_te'
  | 'default'

/** 推荐模型配置档位 */
export type ModelPresetId = 'minimal' | 'standard' | 'full'

/** 模型包功能分类 */
export type ModelPackCategory =
  | 'core'
  | 'video_gen'
  | 'image_gen'
  | 'upscale'
  | 'motion_control'
  | 'accelerator'
  | 'preview'
  | 'custom_slot'

/** AI 制片能力标识列表（完整兼容既有 15 项 + Tela v0.5.25 新增 7 项） */
export const CAPABILITY_IDS = [
  'h3_fl2va',
  'h3_ref2va',
  'fasth3_omniref',
  'pi_h3_1_5',
  'viggle_remake',
  'h3_image',
  'ideogram_4_6',
  'relayvsr_x2',
  'relayvsr_x4',
  'seedvr2_3b',
  'seedvr2_7b',
  'seedvr2_7b_sharp',
  'taeh3_preview',
  'h3_latent_upscaler',
  'fun_controlnet',
  'anyflow2_ref2va',
  'anyflow2_t2va',
  'pika_h3_flex',
  'lightx2v_turbo',
  'singularity_v1_3',
  'codec_opsd_ref2va',
  'taomate_refvsr'
] as const

/** AI 制片能力标识 */
export type CapabilityId = (typeof CAPABILITY_IDS)[number]

/** 全部 AI 能力默认关闭/未就绪映射 */
export const ALL_CAPABILITIES_DISABLED: Record<CapabilityId, boolean> = {
  h3_fl2va: false,
  h3_ref2va: false,
  fasth3_omniref: false,
  pi_h3_1_5: false,
  viggle_remake: false,
  h3_image: false,
  ideogram_4_6: false,
  relayvsr_x2: false,
  relayvsr_x4: false,
  seedvr2_3b: false,
  seedvr2_7b: false,
  seedvr2_7b_sharp: false,
  taeh3_preview: false,
  h3_latent_upscaler: false,
  fun_controlnet: false,
  anyflow2_ref2va: false,
  anyflow2_t2va: false,
  pika_h3_flex: false,
  lightx2v_turbo: false,
  singularity_v1_3: false,
  codec_opsd_ref2va: false,
  taomate_refvsr: false
}

/** 下载源模式：官方 / 预设镜像 / 自定义模板 */
export type DownloadSourceMode = 'official' | 'mirror' | 'custom'

/** 网络代理模式 */
export type ProxyMode = 'system' | 'manual' | 'none'

/** 许可证元数据 */
export interface LicenseSpec {
  id: string
  name: string
  repo: string
  url: string
  summaryZh: string
  summaryEn: string
}

/** 用户已确认接受的许可记录（持久化在 tela.json -> acceptedLicenses） */
export interface LicenseAcceptance {
  licenseId: string
  repo: string
  url: string
  acceptedAt: string
  version?: string
}

/** 网络与下载引擎配置（持久化在 tela.json -> network） */
export interface NetworkSettings {
  hfSourceMode: DownloadSourceMode
  hfMirrorId: string
  hfCustomUrlTemplate: string
  githubSourceMode: DownloadSourceMode
  githubMirrorId: string
  githubCustomUrlTemplate: string
  proxyMode: ProxyMode
  proxyUrl: string
  hfToken: string
  /** 同时下载的文件任务并发数（默认 2） */
  maxConcurrentFiles: number
  /** 单文件 HTTP Range 分块并发数（默认 4） */
  chunkConcurrency: number
  /** 单文件启用分块并发的最小文件大小与分块粒度（字节，默认 8 MB） */
  chunkSizeBytes: number
  /** 全局令牌桶限速（字节/秒，0 表示不限速） */
  maxBytesPerSec: number
}

/** GitHub 镜像节点配置 */
export interface GitHubMirrorPreset {
  id: string
  labelZh: string
  labelEn: string
  baseUrl: string
  apiBaseUrl: string
  releaseUrlTemplate: string
}

/** Hugging Face 镜像节点配置 */
export interface HuggingFaceMirrorPreset {
  id: string
  labelZh: string
  labelEn: string
  baseUrl: string
  fileUrlTemplate: string
  apiUrlTemplate: string
}

/** Catalog 中的下载源与镜像配置表 */
export interface DownloadMirrorsConfig {
  github: {
    defaultMode: DownloadSourceMode
    official: GitHubMirrorPreset
    mirrors: GitHubMirrorPreset[]
    customTemplateHint: string
  }
  huggingface: {
    defaultMode: DownloadSourceMode
    official: HuggingFaceMirrorPreset
    mirrors: HuggingFaceMirrorPreset[]
    customTemplateHint: string
  }
}

/** Tela 单个 CUDA 资产信息 */
export interface TelaReleaseAsset {
  cudaVariant: 'cu128' | 'cu134'
  filename: string
  fallbackFilename?: string
  approxBytes: number
  minDriverVersion?: string
  w4a4Filename?: string
  w4a4ApproxBytes?: number
  directUrl?: string
  w4a4DirectUrl?: string
}

/** Catalog 或 GitHub Releases 提供的 Tela 发行版条目 */
export interface TelaReleaseEntry {
  version: string
  tag: string
  publishedAt: string
  recommended: boolean
  minSupported: boolean
  releaseUrl: string
  checksumsAsset: string
  checksumsDirectUrl?: string
  releaseNotesZh: string
  releaseNotesEn: string
  license: LicenseSpec
  assets: Partial<Record<'cu128' | 'cu134', TelaReleaseAsset>>
}

/** GPU 硬件要求 */
export interface GpuRequirement {
  minVramMib: number
  minSmArch?: number
  blackwellOnly?: boolean
  noteZh: string
  noteEn: string
}

/** GPU 探测信息（来自 `tela doctor --json` 或调用方传入） */
export interface GpuHardwareProfile {
  gpuName?: string
  smArch?: number
  totalVramMib?: number
  freeVramMib?: number
  driverVersion?: string
}

/** GPU 架构到量化变体的推荐规则 */
export interface GpuVariantRule {
  id: string
  minSmArch?: number
  maxSmArch?: number
  minVramMib?: number
  maxVramMib?: number
  archLabel: string
  recommendedQuant: Exclude<ModelQuantVariant, 'auto'>
  fallbackOrder: Array<Exclude<ModelQuantVariant, 'auto'>>
  rationaleZh: string
  rationaleEn: string
}

/** 推荐配置档位（minimal / standard / full） */
export interface ModelPresetSpec {
  id: ModelPresetId
  nameZh: string
  nameEn: string
  descriptionZh: string
  descriptionEn: string
  approxGbInt8: number
  packIds: string[]
  recommended: boolean
}

/** Catalog 中单个模型文件声明 */
export interface ModelFileSpec {
  filename: string
  targetSubdir: TelaModelSubdir
  repo: string
  revision: string
  remotePath: string
  approxBytes: number
  sha256: string
  license: string
  licenseUrl: string
  capabilities: CapabilityId[]
  minTelaVersion: string
  gpuRequirement: GpuRequirement
  shared?: boolean
  required?: boolean
  localImportOnly?: boolean
  alternateFilenames?: string[]
}

/** 模型包内的某个量化变体 */
export interface ModelPackVariant {
  variantId: Exclude<ModelQuantVariant, 'auto'>
  labelZh: string
  labelEn: string
  gpuRequirement?: GpuRequirement
  files: ModelFileSpec[]
}

/** 模型包定义 */
export interface ModelPackSpec {
  id: string
  nameZh: string
  nameEn: string
  category: ModelPackCategory
  descriptionZh: string
  descriptionEn: string
  capabilities: CapabilityId[]
  minTelaVersion: string
  gpuRequirement: GpuRequirement
  license: LicenseSpec
  repoUrl?: string
  licenseSpdx?: string
  commercialUse?: boolean
  requiresUserLicenseAck?: boolean
  defaultVariant: Exclude<ModelQuantVariant, 'auto'>
  localImportOnly?: boolean
  isCustomSlot?: boolean
  variants: Record<string, ModelPackVariant>
}

/** 单项能力的一个依赖槽位（组内任一文件就绪即满足该槽位） */
export interface CapabilityRequirementGroup {
  slotId: string
  labelZh: string
  targetSubdir: TelaModelSubdir
  anyOfFilenames: string[]
}

/** 单项能力声明 */
export interface CapabilitySpec {
  id: CapabilityId
  nameZh: string
  nameEn: string
  recommendedPackIds: string[]
  requirementGroups: CapabilityRequirementGroup[]
}

/** `resources/engines/tela-catalog.json` 完整根结构 */
export interface ModelCatalog {
  schemaVersion: number
  catalogVersion: string
  updatedAt: string
  author?: string
  minTelaVersion: string
  recommendedTelaVersion: string
  githubRepo: string
  modelSubdirs: TelaModelSubdir[]
  telaLicense: LicenseSpec
  downloadMirrors: DownloadMirrorsConfig
  telaReleases: TelaReleaseEntry[]
  gpuVariantRules: GpuVariantRule[]
  presets: ModelPresetSpec[]
  modelPacks: ModelPackSpec[]
  capabilities: CapabilitySpec[]
}

/** 本机已安装或已接管的 Tela 版本登记项 */
export interface TelaVersionEntry {
  id: string
  version: string
  exePath: string
  installDir: string
  source: 'managed' | 'adopted'
  cudaVariant: 'cu128' | 'cu134' | 'unknown'
  hasW4a4: boolean
  w4a4Path?: string
  installedAt: string
  sha256?: string
  notes?: string
}

/** 本机已登记的模型文件记录（键名为 `${targetSubdir}/${filename}`） */
export interface RegisteredModelFile {
  key: string
  filename: string
  targetSubdir: TelaModelSubdir
  path: string
  bytes: number
  sha256: string
  sha256Verified: boolean
  source: 'downloaded' | 'adopted' | 'imported'
  packIds: string[]
  repo?: string
  remotePath?: string
  customUrl?: string
  installedAt: string
  lastVerifiedAt?: string
  verifyError?: string
}

/** 消费级显卡分档预设（对齐低显存优先抄作业清单：6-8G / 12-16G / 24G / 32G+） */
export type VramTierPresetId = 'auto' | 'vram_6_8g' | 'vram_12_16g' | 'vram_24g' | 'vram_32g_plus'

/** 本机 Tela 推理运行时偏好（存 `%APPDATA%\DirectCut\engines\tela.json`） */
export interface TelaRuntimePrefs {
  vramTierPreset: VramTierPresetId
  vramBudget: string
  spillDir: string
  videoVaeQuant: string
  autoDownscaleRefs1024: boolean
  allowLowVramSpectral: boolean
}

export interface VramTierPresetSpec {
  id: Exclude<VramTierPresetId, 'auto'>
  labelZh: string
  labelEn: string
  vramRangeZh: string
  vramRangeEn: string
  recommendedRes: string
  vramBudget: string
  videoVaeQuant: string
  allowLowVramSpectral: boolean
  autoDownscaleRefs1024: boolean
  hintZh: string
  hintEn: string
}

export const VRAM_TIER_PRESETS: readonly VramTierPresetSpec[] = [
  {
    id: 'vram_6_8g',
    labelZh: '6G–8G 老卡能跑档',
    labelEn: '6–8 GB Entry Tier',
    vramRangeZh: 'RTX 3060 / 4060',
    vramRangeEn: 'RTX 3060 / 4060',
    recommendedRes: '512x896 / 768x1344',
    vramBudget: '6gb',
    videoVaeQuant: 'int8:bf16',
    allowLowVramSpectral: true,
    autoDownscaleRefs1024: true,
    hintZh: '开启 --vram-budget 6gb、老版量化 VAE 保护与草稿抽卡加速，建议配高速 NVMe --spill-dir。',
    hintEn: 'Enables --vram-budget 6gb, int8:bf16 video VAE guard, draft spectral speedup, and recommends an NVMe --spill-dir.'
  },
  {
    id: 'vram_12_16g',
    labelZh: '12G–16G 主流甜点档',
    labelEn: '12–16 GB Sweet Spot',
    vramRangeZh: 'RTX 4060 Ti 16G / 4070 / 5070',
    vramRangeEn: 'RTX 4060 Ti 16G / 4070 / 5070',
    recommendedRes: '768x1344',
    vramBudget: 'auto',
    videoVaeQuant: 'int8:bf16',
    allowLowVramSpectral: false,
    autoDownscaleRefs1024: true,
    hintZh: '锁定 768p 黄金分辨率 + 自动显存预算 + 参考图 1024px 预缩，最适合多工位日常批产。',
    hintEn: 'Locks 768p sweet-spot resolution with auto VRAM budget and <=1024px ref downscaling for steady batch runs.'
  },
  {
    id: 'vram_24g',
    labelZh: '24G 消费旗舰满速档',
    labelEn: '24 GB Flagship Tier',
    vramRangeZh: 'RTX 3090 / 4090',
    vramRangeEn: 'RTX 3090 / 4090',
    recommendedRes: '768x1344 / 1088x1920 (6s)',
    vramBudget: 'auto',
    videoVaeQuant: '',
    allowLowVramSpectral: false,
    autoDownscaleRefs1024: true,
    hintZh: '768p 满速直出，6 秒短镜可直接上原生 1080p，自动关闭 --spectral 保画质。',
    hintEn: 'Full-speed 768p and 6s native 1080p clips with spectral disabled by default for crisp detail.'
  },
  {
    id: 'vram_32g_plus',
    labelZh: '32G+ 工作站原生档',
    labelEn: '32 GB+ Workstation Tier',
    vramRangeZh: 'RTX 5090 / RTX PRO 6000',
    vramRangeEn: 'RTX 5090 / RTX PRO 6000',
    recommendedRes: '1088x1920 Native',
    vramBudget: 'auto',
    videoVaeQuant: '',
    allowLowVramSpectral: false,
    autoDownscaleRefs1024: true,
    hintZh: '原生 1088x1920 零超分直出，高显存常驻 Worker 与高质量精修无压力。',
    hintEn: 'Native 1088x1920 direct render with resident serve workers and full quality headroom.'
  }
] as const

export function createDefaultTelaRuntimePrefs(): TelaRuntimePrefs {
  return {
    vramTierPreset: 'auto',
    vramBudget: 'auto',
    spillDir: '',
    videoVaeQuant: '',
    autoDownscaleRefs1024: true,
    allowLowVramSpectral: false
  }
}

/**
 * 本机持久化配置文件 `%APPDATA%\DirectCut\engines\tela.json` 结构。
 * 与 C++ 阶段 1.6 本机配置加载器键名 100% 对齐。
 */
export interface TelaLocalConfig {
  schemaVersion: number
  activeVersionId: string | null
  /** 同步自当前 activeVersionId 对应版本的 exePath，便于 C++ 侧直读 */
  telaExe: string
  versions: TelaVersionEntry[]
  modelsDir: string
  extraModelDirs: string[]
  registeredFiles: Record<string, RegisteredModelFile>
  network: NetworkSettings
  runtime?: TelaRuntimePrefs
  acceptedLicenses: Record<string, LicenseAcceptance>
  agentConfirmThresholdGb: number
  updatedAt: string
}

/** 下载任务状态 */
export type DownloadTaskState =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'extracting'
  | 'completed'
  | 'failed'
  | 'cancelled'

/** 结构化下载错误码 */
export type DownloadErrorCode =
  | 'INSUFFICIENT_DISK_SPACE'
  | 'SHA256_MISMATCH'
  | 'HTTP_ERROR'
  | 'NETWORK_ERROR'
  | 'UNTRUSTED_URL'
  | 'HTML_RESPONSE'
  | 'CANCELLED'
  | 'EXTRACT_FAILED'
  | 'IO_ERROR'

/** 单个分块断点续传进度 */
export interface DownloadChunkRange {
  index: number
  start: number
  end: number
  downloaded: number
  done: boolean
}

/** 下载任务元数据与运行时状态（支持持久化到队列文件并在重启后恢复） */
export interface DownloadTask {
  id: string
  kind: 'tela' | 'tela_w4a4' | 'model_file' | 'custom_file' | 'local_ai_model'
  label: string
  url: string
  targetPath: string
  partPath: string
  filename: string
  targetSubdir?: TelaModelSubdir
  modelId?: string
  packIds?: string[]
  repo?: string
  remotePath?: string
  revision?: string
  expectedSha256?: string
  actualSha256?: string
  /** 下载完成后需要的额外空间（例如 ZIP 解压预留） */
  extraRequiredBytes?: number
  state: DownloadTaskState
  totalBytes: number
  downloadedBytes: number
  speedBytesPerSec: number
  etaSec: number | null
  progress: number
  supportsRange: boolean
  chunks: DownloadChunkRange[]
  allowLocalhost?: boolean
  errorCode?: DownloadErrorCode
  errorMessage?: string
  errorDetails?: Record<string, unknown>
  createdAt: string
  updatedAt: string
  completedAt?: string
}

/** 下载队列持久化与实时快照 */
export interface DownloadQueueState {
  schemaVersion: number
  updatedAt: string
  activeCount: number
  queuedCount: number
  pausedCount: number
  failedCount?: number
  completedCount?: number
  totalBytes: number
  downloadedBytes: number
  aggregateSpeedBytesPerSec: number
  tasks: DownloadTask[]
}

/** 进度事件（对接状态栏任务中心与渲染进程 IPC） */
export interface DownloadProgressEvent {
  task: DownloadTask
  queue: DownloadQueueState
}

/** 单个模型文件安装状态 */
export interface ModelFileStatus {
  key: string
  filename: string
  targetSubdir: TelaModelSubdir
  approxBytes: number
  required: boolean
  shared: boolean
  localImportOnly: boolean
  status: 'installed' | 'downloading' | 'missing' | 'verify_failed'
  localPath?: string
  bytesOnDisk?: number
  sha256?: string
  sha256Verified?: boolean
  downloadTaskId?: string
  downloadProgress?: number
  verifyError?: string
}

/** 模型包当前状态视图 */
export interface ModelPackStatus {
  id: string
  nameZh: string
  nameEn: string
  category: ModelPackCategory
  descriptionZh: string
  descriptionEn: string
  capabilities: CapabilityId[]
  minTelaVersion: string
  gpuRequirement: GpuRequirement
  license: LicenseSpec
  localImportOnly: boolean
  isCustomSlot: boolean
  selectedVariant: string
  availableVariants: string[]
  totalApproxBytes: number
  installedBytes: number
  status: 'installed' | 'partial' | 'downloading' | 'missing' | 'verify_failed'
  files: ModelFileStatus[]
}

/** 单项 AI 能力的就绪度计算结果 */
export interface CapabilityReadiness {
  id: CapabilityId
  nameZh: string
  nameEn: string
  status: 'ready' | 'missing'
  ready: boolean
  matchedFiles: string[]
  missingFiles: string[]
  missingSlots: Array<{
    slotId: string
    labelZh: string
    targetSubdir: TelaModelSubdir
    suggestedFilename: string
  }>
  recommendedPackIds: string[]
}

/** 接管目录扫描命中的单个文件 */
export interface AdoptScanEntry {
  key: string
  filename: string
  targetSubdir: TelaModelSubdir
  path: string
  bytes: number
  matchedCatalog: boolean
  packIds: string[]
  isNew: boolean
}

/** 接管已有模型目录（零下载识别）结果 */
export interface AdoptScanResult {
  scannedDir: string
  scannedFilesCount: number
  recognizedCount: number
  newlyRegisteredCount: number
  totalBytes: number
  entries: AdoptScanEntry[]
  capabilitiesReady: CapabilityId[]
  backgroundVerificationScheduled: boolean
}

/** 下载前授权与安全门禁请求 */
export interface DownloadAuthorizationRequest {
  packIds?: string[]
  preset?: ModelPresetId
  quantVariant?: ModelQuantVariant
  gpu?: GpuHardwareProfile
  includeTela?: boolean
  telaVersion?: string
  cudaVariant?: TelaCudaVariant
  includeW4a4?: boolean
  includeOptional?: boolean
  initiatedByAgent?: boolean
}

/** 下载授权门禁拒绝原因 */
export type DownloadConfirmationReason = 'LICENSE_ACCEPTANCE_REQUIRED' | 'EXCEEDS_SIZE_THRESHOLD'

/** 下载授权与安全确认门禁结果 */
export interface DownloadAuthorizationResult {
  allowed: boolean
  needsUserConfirmation: boolean
  reasons: DownloadConfirmationReason[]
  reason: string
  totalBytes: number
  totalGb: number
  thresholdGb: number
  pendingLicenses: LicenseSpec[]
  filesToDownloadCount: number
  localImportOnlyPacks: string[]
}

/** 删除模型包前的影响分析 */
export interface DeletePackImpact {
  packId: string
  deletableFiles: string[]
  keptSharedFiles: Array<{ key: string; usedByPacks: string[] }>
  reclaimableBytes: number
  affectedCapabilities: CapabilityId[]
}

/** 删除模型包执行结果 */
export interface DeletePackResult {
  ok: boolean
  packId: string
  deletedFiles: string[]
  keptSharedFiles: Array<{ key: string; usedByPacks: string[] }>
  reclaimedBytes: number
  affectedCapabilities: CapabilityId[]
  error?: string
}

/** Tela 版本列表视图条目（合并离线 catalog、远端 Releases 与本机已安装记录） */
export interface TelaVersionListItem {
  version: string
  tag: string
  publishedAt: string
  recommended: boolean
  minSupported: boolean
  meetsMinVersion: boolean
  releaseUrl: string
  releaseNotesZh: string
  releaseNotesEn: string
  license: LicenseSpec
  installed: boolean
  active: boolean
  installedEntry?: TelaVersionEntry
  assets: Partial<Record<'cu128' | 'cu134', TelaReleaseAsset>>
}

/** 磁盘剩余空间信息 */
export interface DiskSpaceInfo {
  targetDir: string
  availableBytes: number
  totalBytes: number
}

/** 供 UI 设置页签与 MCP `manage_engine(action='status')` 消费的统一引擎状态快照 */
export interface EngineStatusSnapshot {
  configured: boolean
  configPath: string
  catalogVersion: string
  minTelaVersion: string
  recommendedTelaVersion: string
  activeVersion: TelaVersionEntry | null
  telaExeResolved: string
  telaExeSource: 'config' | 'env' | 'path' | 'none'
  meetsMinVersion: boolean
  updateAvailable: boolean
  latestVersion: string
  installedVersions: TelaVersionEntry[]
  modelsDir: string
  extraModelDirs: string[]
  diskSpace: DiskSpaceInfo | null
  recommendedQuant: Exclude<ModelQuantVariant, 'auto'>
  capabilities: Record<CapabilityId, CapabilityReadiness>
  capabilityList: CapabilityReadiness[]
  packs: ModelPackStatus[]
  queue: DownloadQueueState
  network: Omit<NetworkSettings, 'hfToken'> & { hasHfToken: boolean }
  runtime?: TelaRuntimePrefs
  acceptedLicenses: Record<string, LicenseAcceptance>
  agentConfirmThresholdGb: number
}

/** 生成标准模型文件去重键 `${targetSubdir}/${filename}` */
export function makeModelFileKey(targetSubdir: TelaModelSubdir, filename: string): string {
  return `${targetSubdir}/${filename}`
}

/** 生成默认网络设置（默认官方源、零限速、4 块并发、2 文件并发） */
export function createDefaultNetworkSettings(): NetworkSettings {
  return {
    hfSourceMode: 'official',
    hfMirrorId: 'hf-mirror',
    hfCustomUrlTemplate: '',
    githubSourceMode: 'official',
    githubMirrorId: 'gh-proxy',
    githubCustomUrlTemplate: '',
    proxyMode: 'system',
    proxyUrl: '',
    hfToken: '',
    maxConcurrentFiles: 2,
    chunkConcurrency: 4,
    chunkSizeBytes: 8 * 1024 * 1024,
    maxBytesPerSec: 0
  }
}
