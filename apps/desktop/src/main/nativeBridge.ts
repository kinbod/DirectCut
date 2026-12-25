// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { app } from 'electron'
import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { createRequire } from 'module'
import { dirname, join, resolve } from 'path'
import { getBrandEnv } from '../shared/brand'
import { extractMcpToolPayload } from '../shared/magicLoopHelpers'
import { MCP_SSOT_VERSION } from '../shared/mcpGeneratedCatalog'

export interface NativeEngineStatus {
  addonLoaded: boolean
  gpuAvailable: boolean
  deviceName: string
  backendName: string
  gpuError: string
  audioAvailable: boolean
  version: string
  ffmpegVersion?: string
  avfilterAvailable?: boolean
  libassAvailable?: boolean
  ffmpegCliPath?: string
}

export interface NativeProbeMedia {
  ok: boolean
  error: string
  id?: string
  path?: string
  name?: string
  kind?: 'video' | 'audio' | 'image'
  duration?: number
  width?: number
  height?: number
  fps?: number
  hasAudio?: boolean
  videoCodec?: string
  audioCodec?: string
  sourceColor?: string
  waveformRms?: Float32Array
  waveformRate?: number
}

export interface NativeRenderedFrame {
  width: number
  height: number
  rgba: Buffer
  preloadHit?: boolean
  transportMode?: string
  composeMs?: number
}

export interface NativePreviewTransportStats {
  transportMode: string
  stagingRingReuses?: number
  stagingRingAllocs?: number
  sharedRingAvailable?: boolean
  sharedTextureSupport?: boolean
  useHdr16fPreview?: boolean
  lastComposeMs?: number
  [extra: string]: unknown
}

export interface NativeOnnxRuntimeStatus {
  ok?: boolean
  available: boolean
  path: string
  apiVersion: number
  version?: string
  versionString?: string
  executionProvider?: string
  epPreference?: string
  dmlAvailable?: boolean
  cudaAvailable?: boolean
  availableProviders?: string[]
  lastSessionEp?: string
}

export interface NativeOnnxRuntimeEpStatus {
  ok: boolean
  available: boolean
  path: string
  apiVersion: number
  versionString: string
  executionProvider: string
  epPreference: string
  dmlAvailable: boolean
  cudaAvailable: boolean
  availableProviders: string[]
  lastSessionEp: string
}

export interface NativeMatteTrackKeyframe {
  time: number
  x: number
  y: number
}

export interface NativeInteractiveMattePointTrack {
  positive: boolean
  keyframes: NativeMatteTrackKeyframe[]
}

export interface NativeTrackInteractiveMattePointsResult {
  ok: boolean
  clipId?: string
  pointTracks?: NativeInteractiveMattePointTrack[]
  trackedPoints?: number
  totalKeyframes?: number
  updatedRoomJson?: string
  error?: string
}

export interface NativeAudioTrackMeter {
  peakL: number
  peakR: number
  peakDb: number
  clipped: boolean
}

export interface NativeAudioSnapshot {
  timelineSec: number
  playing: boolean
  peakL: number
  peakR: number
  rmsL: number
  rmsR: number
  dbL?: number
  dbR?: number
  peakHoldDbL?: number
  peakHoldDbR?: number
  clipped: boolean
  tracks?: Record<string, NativeAudioTrackMeter>
}

export interface NativeEnhanceProgress {
  active: boolean
  progress: number
  stage?: string
  assetId?: string
  items?: Record<string, { active?: boolean; progress: number; stage?: string }>
}

export interface NativeExportResult {
  ok: boolean
  error: string
  encoder: string
  framesWritten: number
  durationSec: number
  measuredLufs?: number
  truePeakDbtp?: number
}

export interface NativeFcpxmlResult {
  ok: boolean
  error: string
  outputPath?: string
}

export interface NativeMcpDispatchResult {
  parseError: boolean
  isNotification: boolean
  responseJson: string
  liveProjectMutated: boolean
  updatedRoomJson?: string
  playbackChanged: boolean
  playbackAction: string
  playbackTime: number
  uiChanged?: boolean
  uiPatchJson?: string
  projectMetaChanged?: boolean
  projectTitle?: string
  projectFilePath?: string
  swarmEventJson?: string
  committedShowDiffJson?: string
}

export interface NativeCommitDraftResult {
  ok: boolean
  updatedRoomJson?: string
  baseRoomJson?: string
  finalRoomJson?: string
  planOps?: Array<Record<string, unknown>>
  ghostClips?: Array<Record<string, unknown>>
}

export interface NativeAutoEditResult {
  ok: boolean
  error?: string
  roomJson?: string
  baseRoomJson?: string
  finalRoomJson?: string
  showOps?: Array<Record<string, unknown>>
  ghostClips?: Array<Record<string, unknown>>
  summary?: string
}

interface CoreAddonModule {
  getCoreInfo: () => {
    version: string
    gpuEngine: string
    mediaEngine: string
    audioEngine: string
    mcpTools?: number
    ffmpegVersion?: string
    avfilterAvailable?: boolean
    libassAvailable?: boolean
    ffmpegCliPath?: string
  }
  initEngine: (shaderDir: string) => {
    gpuAvailable: boolean
    deviceName: string
    backendName: string
    gpuError: string
    audioAvailable: boolean
  }
  initEngineAsync?: (shaderDir: string) => Promise<{
    gpuAvailable: boolean
    deviceName: string
    backendName: string
    gpuError: string
    audioAvailable: boolean
    version?: string
    ffmpegVersion?: string
    avfilterAvailable?: boolean
    libassAvailable?: boolean
    ffmpegCliPath?: string
  }>
  shutdownEngine?: () => boolean
  probeMedia: (filePath: string) => NativeProbeMedia
  probeMediaBatchAsync?: (filePaths: string[]) => Promise<NativeProbeMedia[]>
  renderThumbnailJpegAsync?: (filePath: string, timeSec: number, maxEdge: number) => Promise<Buffer | null>
  renderAssetFrameAsync?: (
    filePath: string,
    timeSec: number,
    width: number,
    height: number
  ) => Promise<NativeRenderedFrame | null>
  extractFilmstripAsync?: (
    filePath: string,
    timesSec: number[],
    maxEdge: number,
    gradeJson?: string
  ) => Promise<Array<Buffer | null>>
  extractWaveformAsync?: (
    filePath: string,
    peaksPerSec: number,
    reversed?: boolean
  ) => Promise<{ waveformRms: Float32Array; waveformRate: number }>
  analyzeMediaAsync?: (filePath: string, kind: string) => Promise<string>
  setProjectJson: (roomJson: string, title?: string, filePath?: string) => boolean
  setProjectJsonAsync?: (roomJson: string, title?: string, filePath?: string) => Promise<boolean>
  renderFrame: (timeSec: number, width: number, height: number) => NativeRenderedFrame
  renderFrameAsync?: (timeSec: number, width: number, height: number) => Promise<NativeRenderedFrame>
  renderFrameRawRgbaAsync?: (timeSec: number, width: number, height: number) => Promise<NativeRenderedFrame>
  getPreviewTransportStats?: () => NativePreviewTransportStats
  setHdr16fPreview?: (enabled: boolean) => boolean
  warmAssetCacheAsync?: (filePath: string) => Promise<boolean>
  getOnnxRuntimeStatus?: () => string | NativeOnnxRuntimeStatus
  setOnnxExecutionProvider?: (pref: string) => string | NativeOnnxRuntimeStatus
  setOnnxRuntimeDll?: (dllPath: string) => string | NativeOnnxRuntimeStatus | boolean
  setOnnxRuntimePath?: (dllPath: string) => string | NativeOnnxRuntimeStatus | boolean
  trackInteractiveMattePointsAsync?: (clipId: string, optsJson?: string) => Promise<string>
  compileIntentSlots?: (...args: unknown[]) => string
  renderThumbnail: (filePath: string, timeSec: number, maxEdge: number) => NativeRenderedFrame | null
  audioControl: (cmd: string, ...args: unknown[]) => NativeAudioSnapshot
  getAudioMeters?: () => NativeAudioSnapshot
  getEnhanceProgress?: (assetId?: string) => NativeEnhanceProgress
  exportProject: (roomJson: string, options: Record<string, unknown>) => NativeExportResult
  exportProjectAsync?: (roomJson: string, options: Record<string, unknown>) => Promise<NativeExportResult>
  exportProjectWithProgress?: (
    optsJson: string,
    onProgress: (ev: { jobId: string; progress: number; stage: string; etaSec?: number }) => void
  ) => Promise<{
    ok: boolean
    jobId?: string
    cancelled?: boolean
    outputPath?: string
    bytes?: number
    encoder?: string
    loudnessLufs?: number
    measuredLufs?: number
    truePeakDbtp?: number
    error?: string
  }>
  cancelExport?: (jobId: string) => boolean
  exportFcpxml: (roomJson: string, title: string, outputPath: string) => NativeFcpxmlResult
  computeFrameHistogram64: (timeSec: number) => Float32Array
  computeFrameHistogram64Async?: (timeSec: number) => Promise<Float32Array>
  getBuiltInLooks: () => string[]
  mcpDispatch: (reqJson: string, clientName?: string, draftToken?: string) => NativeMcpDispatchResult
  mcpDispatchAsync?: (reqJson: string, clientName?: string, draftToken?: string) => Promise<NativeMcpDispatchResult>
  exportStudioProjectJson?: () => string
  importStudioProjectJson?: (studioJson: string, filePath?: string) => boolean
  mcpToolList: () => string
  syncUiState?: (uiStateJson: string) => boolean
  setSamplesDir?: (dir: string) => boolean
  analyzeMedia: (filePath: string, kind: string) => string
  autoEdit: () => NativeAutoEditResult
  autoEditAsync?: () => Promise<NativeAutoEditResult>
  searchMedia: (shows: string, said: string) => string
  planMagicFastPath?: (
    prompt: string,
    playheadSec: number,
    selectedClipId: string,
    effort?: 'low' | 'medium' | 'high'
  ) => string
  openDraft?: () => string
  computeDraftDiff?: (token: string) => string
  commitDraft?: (token: string) => NativeCommitDraftResult
  discardDraft?: (token: string) => boolean
  describeSwarmEvent?: (clientName: string, toolName: string, argsJson: string) => string
  // v1.1.0 & v1.2.0 Surpass APIs
  removeSilences?: (optsJson: string) => unknown
  removeSilencesAsync?: (optsJson: string) => Promise<unknown>
  computeVideoScopes?: (timeSec: number) => unknown
  computeVideoScopesAsync?: (timeSec: number) => Promise<unknown>
  importCaptionsFile?: (roomJson: string, filePath: string, replace?: boolean) => unknown
  exportCaptionsFile?: (roomJson: string, filePath: string, format?: string) => unknown
  runProjectHealthCheck?: (roomJson: string, optsJson?: string) => unknown
  runProjectHealthCheckAsync?: (roomJson: string, optsJson?: string) => Promise<unknown>
  transcribeMedia?: (roomJson: string, optsJson?: string) => {
    ok: boolean
    error?: string
    status?: string
    backend?: string
    note?: string
    language?: string
    wordCount?: number
    cueCount?: number
    fullText?: string
    roomJson?: string
  }
  transcribeMediaAsync?: (roomJson: string, optsJson?: string) => Promise<{
    ok: boolean
    error?: string
    status?: string
    backend?: string
    note?: string
    language?: string
    wordCount?: number
    cueCount?: number
    fullText?: string
    roomJson?: string
  }>
  buildMagicShowDiff?: (baseRoomJson: string, finalRoomJson: string) => string
  // Wave 5 optional Node-API extensions
  warmupGpuPipelinesAsync?: () => Promise<boolean>
  getProxyStatus?: (assetId?: string) => unknown
  buildProxiesAsync?: (optsJson?: string) => Promise<unknown>
  purgeProxies?: (assetId?: string) => unknown
  stabilizeAnalyzeAsync?: (clipId: string, optsJson?: string) => Promise<unknown>
  listVoiceoverDevices?: () => unknown
  voiceoverControl?: (action: string, optsJson?: string) => unknown
  getVoiceoverMeter?: () => unknown
  listTtsVoices?: () => unknown
  synthesizeSpeechAsync?: (optsJson: string) => Promise<unknown>
  separateVocalsAsync?: (optsJson: string) => Promise<unknown>
  // Wave 6 optional Declarative FX Packages Node-API extensions (UTF-8 JSON strings)
  listFxPackages?: () => string
  reloadFxPackages?: (extraDirsJson?: string) => string
  runFxPackageFixtures?: (pkgId?: string) => string
}

let loadedAddon: CoreAddonModule | null = null
let cachedStatus: NativeEngineStatus | null = null
let addonReady = false
let initPromise: Promise<CoreAddonModule | null> | null = null

function locateAddonPath(): string | null {
  const candidates = [
    resolve(app.getAppPath(), '..', '..', 'native', 'build-addon', 'Release', 'directcut_core.node'),
    resolve(app.getAppPath(), '..', '..', '..', '..', 'native', 'build-addon', 'Release', 'directcut_core.node'),
    resolve(app.getAppPath(), '..', '..', 'native', 'build-addon', 'addon', 'Release', 'directcut_core.node'),
    resolve(__dirname, '..', '..', '..', '..', 'native', 'build-addon', 'Release', 'directcut_core.node'),
    resolve(process.cwd(), 'native', 'build-addon', 'Release', 'directcut_core.node'),
    resolve(process.cwd(), '..', '..', 'native', 'build-addon', 'Release', 'directcut_core.node'),
    resolve(process.resourcesPath, 'native', 'directcut_core.node')
  ]
  for (const p of candidates) {
    if (existsSync(p)) return p
  }
  return null
}

function loadAddonBinaryOnly(): { addon: CoreAddonModule; dir: string; shaderDir: string } | null {
  const addonPath = locateAddonPath()
  if (!addonPath) return null
  const dir = dirname(addonPath)
  const sep = process.platform === 'win32' ? ';' : ':'
  if (!(process.env.PATH || '').includes(dir)) {
    process.env.PATH = `${dir}${sep}${process.env.PATH || ''}`
  }
  const req = createRequire(import.meta.url)
  const mod = req(addonPath) as CoreAddonModule
  return { addon: mod, dir, shaderDir: resolve(dir, 'shaders') }
}

let nativeProjectPristine = true

/** Returns true if no project mutation has reached the C++ native engine since startup. */
export function isNativeProjectPristine(): boolean {
  return nativeProjectPristine
}

/** Marks the C++ native engine project as touched so startup pristine-seed sync will not overwrite it. */
export function markNativeProjectTouched(): void {
  nativeProjectPristine = false
}

/** Returns already-initialized addon without triggering synchronous GPU/audio startup. */
export function getLoadedNativeAddon(): CoreAddonModule | null {
  return addonReady ? loadedAddon : null
}

export function ensureNativeAddonAsync(): Promise<CoreAddonModule | null> {
  if (addonReady && loadedAddon) return Promise.resolve(loadedAddon)
  if (initPromise) return initPromise

  initPromise = (async () => {
    try {
      const loaded = loadAddonBinaryOnly()
      if (!loaded) {
        cachedStatus = {
          addonLoaded: false,
          gpuAvailable: false,
          deviceName: 'Addon not built (run pnpm build:addon)',
          backendName: 'None',
          gpuError: 'directcut_core.node not found',
          audioAvailable: false,
          version: MCP_SSOT_VERSION
        }
        return null
      }
      loadedAddon = loaded.addon
      if (loadedAddon.initEngineAsync) {
        const init = await loadedAddon.initEngineAsync(loaded.shaderDir)
        cachedStatus = {
          addonLoaded: true,
          gpuAvailable: init.gpuAvailable,
          deviceName: init.deviceName,
          backendName: init.backendName,
          gpuError: init.gpuError,
          audioAvailable: init.audioAvailable,
          version: init.version || MCP_SSOT_VERSION,
          ffmpegVersion: init.ffmpegVersion,
          avfilterAvailable: init.avfilterAvailable,
          libassAvailable: init.libassAvailable,
          ffmpegCliPath: init.ffmpegCliPath
        }
      } else {
        const init = loadedAddon.initEngine(loaded.shaderDir)
        const info = loadedAddon.getCoreInfo()
        cachedStatus = {
          addonLoaded: true,
          gpuAvailable: init.gpuAvailable,
          deviceName: init.deviceName,
          backendName: init.backendName,
          gpuError: init.gpuError,
          audioAvailable: init.audioAvailable,
          version: info.version,
          ffmpegVersion: info.ffmpegVersion,
          avfilterAvailable: info.avfilterAvailable,
          libassAvailable: info.libassAvailable,
          ffmpegCliPath: info.ffmpegCliPath
        }
      }
      addonReady = true
      return loadedAddon
    } catch (err) {
      cachedStatus = {
        addonLoaded: false,
        gpuAvailable: false,
        deviceName: 'Unavailable',
        backendName: 'None',
        gpuError: err instanceof Error ? err.message : String(err),
        audioAvailable: false,
        version: MCP_SSOT_VERSION
      }
      return null
    } finally {
      if (!addonReady) initPromise = null
    }
  })()

  return initPromise
}

export function getNativeAddon(): CoreAddonModule | null {
  if (addonReady && loadedAddon) return loadedAddon

  try {
    const loaded = loadAddonBinaryOnly()
    if (!loaded) return null
    loadedAddon = loaded.addon
    const init = loadedAddon.initEngine(loaded.shaderDir)
    const info = loadedAddon.getCoreInfo()
    cachedStatus = {
      addonLoaded: true,
      gpuAvailable: init.gpuAvailable,
      deviceName: init.deviceName,
      backendName: init.backendName,
      gpuError: init.gpuError,
      audioAvailable: init.audioAvailable,
      version: info.version,
      ffmpegVersion: info.ffmpegVersion,
      avfilterAvailable: info.avfilterAvailable,
      libassAvailable: info.libassAvailable,
      ffmpegCliPath: info.ffmpegCliPath
    }
    addonReady = true
    return loadedAddon
  } catch (err) {
    cachedStatus = {
      addonLoaded: false,
      gpuAvailable: false,
      deviceName: 'Unavailable',
      backendName: 'None',
      gpuError: err instanceof Error ? err.message : String(err),
      audioAvailable: false,
      version: MCP_SSOT_VERSION
    }
    return null
  }
}

export async function getEngineStatusAsync(): Promise<NativeEngineStatus> {
  if (!addonReady) {
    await ensureNativeAddonAsync()
  }
  return (
    cachedStatus ?? {
      addonLoaded: false,
      gpuAvailable: false,
      deviceName: 'Addon not built (run pnpm build:addon)',
      backendName: 'None',
      gpuError: 'directcut_core.node not found',
      audioAvailable: false,
      version: MCP_SSOT_VERSION
    }
  )
}

export function getEngineStatus(): NativeEngineStatus {
  if (!cachedStatus) {
    getNativeAddon()
  }
  return (
    cachedStatus ?? {
      addonLoaded: false,
      gpuAvailable: false,
      deviceName: 'Addon not built (run pnpm build:addon)',
      backendName: 'None',
      gpuError: 'directcut_core.node not found',
      audioAvailable: false,
      version: MCP_SSOT_VERSION
    }
  )
}

export function shutdownNativeEngine(): void {
  try {
    loadedAddon?.shutdownEngine?.()
  } catch {
    // ignore teardown errors during app quit
  }
}

// ---------- Wave 5 Optional Node-API Safe Probes ----------

export async function warmupGpuPipelinesSafe(): Promise<boolean> {
  const addon = getLoadedNativeAddon() ?? getNativeAddon()
  if (typeof addon?.warmupGpuPipelinesAsync !== 'function') return false
  try {
    return Boolean(await addon.warmupGpuPipelinesAsync())
  } catch {
    return false
  }
}

export function getProxyStatusSafe(assetId?: string): unknown | null {
  const addon = getNativeAddon()
  if (typeof addon?.getProxyStatus !== 'function') return null
  try {
    return addon.getProxyStatus(assetId)
  } catch {
    return null
  }
}

export async function buildProxiesSafe(opts?: Record<string, unknown>): Promise<unknown | null> {
  const addon = getNativeAddon()
  if (typeof addon?.buildProxiesAsync !== 'function') return null
  try {
    return await addon.buildProxiesAsync(opts ? JSON.stringify(opts) : undefined)
  } catch {
    return null
  }
}

export function purgeProxiesSafe(assetId?: string): unknown | null {
  const addon = getNativeAddon()
  if (typeof addon?.purgeProxies !== 'function') return null
  try {
    return addon.purgeProxies(assetId)
  } catch {
    return null
  }
}

export async function stabilizeAnalyzeSafe(clipId: string, opts?: Record<string, unknown>): Promise<unknown | null> {
  const addon = getNativeAddon()
  if (typeof addon?.stabilizeAnalyzeAsync !== 'function') return null
  try {
    return await addon.stabilizeAnalyzeAsync(clipId, opts ? JSON.stringify(opts) : undefined)
  } catch {
    return null
  }
}

export function listVoiceoverDevicesSafe(): unknown | null {
  const addon = getNativeAddon()
  if (typeof addon?.listVoiceoverDevices !== 'function') return null
  try {
    return addon.listVoiceoverDevices()
  } catch {
    return null
  }
}

export function voiceoverControlSafe(action: string, opts?: Record<string, unknown>): unknown | null {
  const addon = getNativeAddon()
  if (typeof addon?.voiceoverControl !== 'function') return null
  try {
    return addon.voiceoverControl(action, opts ? JSON.stringify(opts) : undefined)
  } catch {
    return null
  }
}

export function getVoiceoverMeterSafe(): unknown | null {
  const addon = getNativeAddon()
  if (typeof addon?.getVoiceoverMeter !== 'function') return null
  try {
    return addon.getVoiceoverMeter()
  } catch {
    return null
  }
}

export function listTtsVoicesSafe(): unknown | null {
  const addon = getNativeAddon()
  if (typeof addon?.listTtsVoices !== 'function') return null
  try {
    return addon.listTtsVoices()
  } catch {
    return null
  }
}

export async function synthesizeSpeechSafe(opts: Record<string, unknown>): Promise<unknown | null> {
  const addon = getNativeAddon()
  if (typeof addon?.synthesizeSpeechAsync !== 'function') return null
  try {
    const payload: Record<string, unknown> = { ...opts }
    if (typeof opts.engine === 'string' && opts.engine.trim()) {
      payload.engine = opts.engine.trim()
    }
    return await addon.synthesizeSpeechAsync(JSON.stringify(payload))
  } catch {
    return null
  }
}

export async function separateVocalsSafe(opts: Record<string, unknown>): Promise<unknown | null> {
  const addon = getNativeAddon()
  if (typeof addon?.separateVocalsAsync !== 'function') return null
  try {
    const payload: Record<string, unknown> = { ...opts }
    const stemEngine =
      typeof opts.stemEngine === 'string' && opts.stemEngine.trim()
        ? opts.stemEngine.trim()
        : typeof opts.stem_engine === 'string' && opts.stem_engine.trim()
          ? opts.stem_engine.trim()
          : undefined
    if (stemEngine) {
      payload.stemEngine = stemEngine
      payload.stem_engine = stemEngine
    }
    return await addon.separateVocalsAsync(JSON.stringify(payload))
  } catch {
    return null
  }
}

// ---------- Wave 6 Optional Declarative FX Packages Safe Probes ----------

export interface NativeFxPackageParamSpec {
  id: string
  label: string
  labelZh?: string
  type: string
  defaultValue: number
  minValue: number
  maxValue: number
  step: number
  slot: number
}

export interface NativeFxPackageManifest {
  id: string
  name: string
  nameZh?: string
  version: string
  author: string
  license: string
  category: string
  kind: string
  format: number
  description: string
  descriptionZh?: string
  packageDir: string
  fixtureCount: number
  params: NativeFxPackageParamSpec[]
  valid?: boolean
  validationError?: string
}

export interface NativeFxPackageListResult {
  ok: boolean
  generation: number
  searchDirs: string[]
  packages: NativeFxPackageManifest[]
  invalidPackages: NativeFxPackageManifest[]
  loadedCount?: number
  fallback?: boolean
  error?: string
}

export interface NativeFxPackageFixtureRunReport {
  packageId: string
  kind: string
  ok: boolean
  passedCount: number
  totalCount: number
  error: string
  cases: Array<{
    fixtureName: string
    passed: boolean
    meanAbsDiff: number
    maxAbsDiff: number
    detail: string
  }>
}

export interface NativeFxPackageFixtureBatchResult {
  ok: boolean
  allPassed: boolean
  reports: NativeFxPackageFixtureRunReport[]
  error?: string
}

function unquoteTomlString(raw: string): string {
  const s = raw.trim()
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
  }
  return s
}

function parseEffectTomlFallback(tomlText: string, pkgDir: string, fixtureCount: number): NativeFxPackageManifest | null {
  const clean = tomlText.replace(/^\uFEFF/, '')
  const lines = clean.split(/\r?\n/)
  let section = ''
  let format = 2
  const effect: Record<string, string> = {}
  const params: Array<Record<string, string>> = []
  let currentParam: Record<string, string> | null = null

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    if (trimmed.startsWith('[[')) {
      const m = trimmed.match(/^\[\[([^\]]+)\]\]/)
      if (m) {
        section = `[[${m[1].trim()}]]`
        if (section === '[[param]]') {
          currentParam = {}
          params.push(currentParam)
        } else {
          currentParam = null
        }
      }
      continue
    }
    if (trimmed.startsWith('[')) {
      const m = trimmed.match(/^\[([^\]]+)\]/)
      if (m) {
        section = `[${m[1].trim()}]`
        currentParam = null
      }
      continue
    }
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx <= 0) continue
    const key = trimmed.slice(0, eqIdx).trim()
    let val = trimmed.slice(eqIdx + 1).trim()
    // Strip trailing comment outside quotes
    if (!val.startsWith('"') && !val.startsWith("'")) {
      const hashIdx = val.indexOf('#')
      if (hashIdx >= 0) val = val.slice(0, hashIdx).trim()
    }
    if (!section) {
      if (key === 'format') {
        const n = Number(val)
        if (Number.isFinite(n)) format = n
      }
    } else if (section === '[effect]') {
      effect[key] = unquoteTomlString(val)
    } else if (section === '[[param]]' && currentParam) {
      currentParam[key] = unquoteTomlString(val)
    }
  }

  const id = (effect.id || '').trim()
  if (!id) return null
  const parsedParams: NativeFxPackageParamSpec[] = params
    .map((p, idx) => {
      const pid = (p.key || p.id || '').trim()
      if (!pid) return null
      const minValue = Number(p.min ?? p.min_value ?? 0)
      const maxValue = Number(p.max ?? p.max_value ?? 1)
      const defaultValue = Number(p.default ?? p.default_value ?? minValue)
      const step = Number(p.step ?? 0.01)
      const slot = Number(p.slot ?? idx)
      return {
        id: pid,
        label: p.label || pid,
        ...(p.label_zh ? { labelZh: p.label_zh } : {}),
        type: p.type || 'float',
        defaultValue: Number.isFinite(defaultValue) ? defaultValue : 0,
        minValue: Number.isFinite(minValue) ? minValue : 0,
        maxValue: Number.isFinite(maxValue) ? maxValue : 1,
        step: Number.isFinite(step) && step > 0 ? step : 0.01,
        slot: Number.isFinite(slot) ? slot : idx
      }
    })
    .filter((x): x is NativeFxPackageParamSpec => x !== null)

  const rawKind = (effect.kind || '').trim().toLowerCase()
  const resolvedKind =
    rawKind === 'transition'
      ? 'transition'
      : rawKind === 'audio'
        ? 'audio'
        : rawKind === 'video'
          ? 'video'
          : format === 1
            ? 'audio'
            : 'video'

  return {
    id,
    name: effect.name || id,
    ...(effect.name_zh ? { nameZh: effect.name_zh } : {}),
    version: effect.version || '1.0.0',
    author: effect.author || 'DirectCut',
    license: effect.license || 'GPL-3.0-or-later',
    category: effect.category || (resolvedKind === 'transition' ? 'transition' : 'stylize'),
    kind: resolvedKind,
    format,
    description: effect.description || '',
    ...(effect.description_zh ? { descriptionZh: effect.description_zh } : {}),
    packageDir: pkgDir.replace(/\\/g, '/'),
    fixtureCount,
    params: parsedParams,
    valid: true
  }
}

function collectFxPackageFallbackDirs(extraDirs?: string[]): string[] {
  const candidates = [
    resolve(app.getAppPath(), '..', '..', 'resources', 'fx-packages'),
    resolve(app.getAppPath(), '..', '..', '..', '..', 'resources', 'fx-packages'),
    resolve(__dirname, '..', '..', '..', '..', 'resources', 'fx-packages'),
    resolve(process.cwd(), 'resources', 'fx-packages'),
    resolve(process.cwd(), '..', '..', 'resources', 'fx-packages'),
    resolve(process.resourcesPath, 'fx-packages'),
    resolve(process.resourcesPath, 'resources', 'fx-packages')
  ]
  const envRaw = getBrandEnv('FX_PACKAGES_DIR')
  if (envRaw) {
    for (const part of envRaw.split(/[;]/)) {
      if (part.trim()) candidates.push(resolve(part.trim()))
    }
  }
  if (Array.isArray(extraDirs)) {
    for (const d of extraDirs) {
      if (typeof d === 'string' && d.trim()) candidates.push(resolve(d.trim()))
    }
  }
  const seen = new Set<string>()
  const existing: string[] = []
  for (const dir of candidates) {
    const norm = dir.replace(/\\/g, '/')
    const key = process.platform === 'win32' ? norm.toLowerCase() : norm
    if (seen.has(key)) continue
    seen.add(key)
    try {
      if (existsSync(dir) && statSync(dir).isDirectory()) existing.push(dir)
    } catch {
      // ignore unreadable path
    }
  }
  return existing
}

function scanFxPackagesFallback(extraDirs?: string[]): NativeFxPackageListResult {
  const searchDirs = collectFxPackageFallbackDirs(extraDirs)
  const byId = new Map<string, NativeFxPackageManifest>()
  for (const root of searchDirs) {
    try {
      const entries = readdirSync(root)
      for (const name of entries) {
        const pkgDir = join(root, name)
        const tomlPath = join(pkgDir, 'effect.toml')
        if (!existsSync(tomlPath)) continue
        try {
          const tomlText = readFileSync(tomlPath, 'utf8')
          const fixturesPath = join(pkgDir, 'fixtures.toml')
          let fixtureCount = 0
          if (existsSync(fixturesPath)) {
            const fText = readFileSync(fixturesPath, 'utf8')
            fixtureCount = (fText.match(/^\s*\[\[fixture\]\]/gm) ?? []).length
          }
          const manifest = parseEffectTomlFallback(tomlText, pkgDir, fixtureCount)
          if (manifest && !byId.has(manifest.id)) {
            byId.set(manifest.id, manifest)
          }
        } catch {
          // skip malformed fallback package
        }
      }
    } catch {
      // skip unreadable directory
    }
  }
  const packages = Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id))
  return {
    ok: true,
    generation: 0,
    searchDirs: searchDirs.map((d) => d.replace(/\\/g, '/')),
    packages,
    invalidPackages: [],
    loadedCount: packages.length,
    fallback: true
  }
}

function enrichNativePackagesWithTomlI18n(res: NativeFxPackageListResult): NativeFxPackageListResult {
  if (!res || !Array.isArray(res.packages)) return res
  for (const pkg of res.packages) {
    if (pkg.nameZh && pkg.descriptionZh) continue
    if (!pkg.packageDir) continue
    try {
      const tomlPath = join(pkg.packageDir, 'effect.toml')
      if (!existsSync(tomlPath)) continue
      const parsed = parseEffectTomlFallback(readFileSync(tomlPath, 'utf8'), pkg.packageDir, pkg.fixtureCount)
      if (!parsed) continue
      if (!pkg.nameZh && parsed.nameZh) pkg.nameZh = parsed.nameZh
      if (!pkg.descriptionZh && parsed.descriptionZh) pkg.descriptionZh = parsed.descriptionZh
      const zhLabelMap = new Map(parsed.params.filter((p) => p.labelZh).map((p) => [p.id, p.labelZh!]))
      for (const p of pkg.params) {
        if (!p.labelZh && zhLabelMap.has(p.id)) p.labelZh = zhLabelMap.get(p.id)
      }
    } catch {
      // keep native metadata cleanly
    }
  }
  return res
}

export function listFxPackagesSafe(): NativeFxPackageListResult {
  const addon = getLoadedNativeAddon() ?? getNativeAddon()
  if (typeof addon?.listFxPackages === 'function') {
    try {
      const raw = addon.listFxPackages()
      const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as NativeFxPackageListResult
      if (parsed && Array.isArray(parsed.packages)) {
        return enrichNativePackagesWithTomlI18n(parsed)
      }
    } catch {
      // fall back to local directory scan
    }
  }
  return scanFxPackagesFallback()
}

export function reloadFxPackagesSafe(extraDirs?: string[]): NativeFxPackageListResult {
  const addon = getLoadedNativeAddon() ?? getNativeAddon()
  const cleanExtra = Array.isArray(extraDirs)
    ? extraDirs.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
    : undefined
  if (typeof addon?.reloadFxPackages === 'function') {
    try {
      const raw = cleanExtra && cleanExtra.length > 0
        ? addon.reloadFxPackages(JSON.stringify(cleanExtra))
        : addon.reloadFxPackages()
      const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as NativeFxPackageListResult
      if (parsed && Array.isArray(parsed.packages)) {
        return enrichNativePackagesWithTomlI18n(parsed)
      }
    } catch {
      // fall back to local directory scan
    }
  }
  return scanFxPackagesFallback(cleanExtra)
}

export function runFxPackageFixturesSafe(pkgId?: string): NativeFxPackageFixtureBatchResult {
  const addon = getLoadedNativeAddon() ?? getNativeAddon()
  const cleanId = typeof pkgId === 'string' && pkgId.trim() ? pkgId.trim() : undefined
  if (typeof addon?.runFxPackageFixtures === 'function') {
    try {
      const raw = cleanId ? addon.runFxPackageFixtures(cleanId) : addon.runFxPackageFixtures()
      const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as NativeFxPackageFixtureBatchResult
      if (parsed && Array.isArray(parsed.reports)) {
        return parsed
      }
    } catch (err) {
      return {
        ok: false,
        allPassed: false,
        reports: [],
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }
  return {
    ok: false,
    allPassed: false,
    reports: [],
    error: 'Native addon runFxPackageFixtures unavailable (rebuild native addon to execute GPU/FFmpeg fixtures)'
  }
}

// ---------- Wave 7 Optional ONNX GPU EP & Interactive Matte Point Tracking Safe Probes ----------

let fallbackOnnxEpPref = 'auto'

function normalizeEpPreference(raw: unknown): 'auto' | 'directml' | 'cuda' | 'cpu' {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (s === 'directml' || s === 'dml') return 'directml'
  if (s === 'cuda') return 'cuda'
  if (s === 'cpu') return 'cpu'
  return 'auto'
}

function parseJsonOrObject(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return null
    try {
      const parsed = JSON.parse(trimmed) as unknown
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null
    } catch {
      return null
    }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  return null
}

function normalizeOnnxRuntimeEpStatus(raw: unknown): NativeOnnxRuntimeEpStatus | null {
  const obj = parseJsonOrObject(raw)
  if (!obj) return null
  const available = Boolean(obj.available)
  const path = typeof obj.path === 'string' ? obj.path.replace(/\\/g, '/') : ''
  const rawApi = obj.apiVersion ?? obj.api_version
  const apiVersion = typeof rawApi === 'number' && Number.isFinite(rawApi) ? rawApi : 0
  const rawVer = obj.versionString ?? obj.version_string ?? obj.version
  const versionString = typeof rawVer === 'string' ? rawVer : ''
  const dmlAvailable = Boolean(obj.dmlAvailable ?? obj.dml_available)
  const cudaAvailable = Boolean(obj.cudaAvailable ?? obj.cuda_available)
  const rawPref = obj.epPreference ?? obj.ep_preference
  const epPreference = typeof rawPref === 'string' && rawPref.trim() ? normalizeEpPreference(rawPref) : fallbackOnnxEpPref
  const rawProviders = obj.availableProviders ?? obj.available_providers
  const availableProviders = Array.isArray(rawProviders)
    ? rawProviders.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    : [
        ...(dmlAvailable ? ['directml'] : []),
        ...(cudaAvailable ? ['cuda'] : []),
        ...(available ? ['cpu'] : [])
      ]
  const rawExec = obj.executionProvider ?? obj.execution_provider
  const executionProvider =
    typeof rawExec === 'string' && rawExec.trim()
      ? rawExec.trim().toLowerCase()
      : dmlAvailable && (epPreference === 'auto' || epPreference === 'directml')
        ? 'directml'
        : cudaAvailable && (epPreference === 'auto' || epPreference === 'cuda')
          ? 'cuda'
          : 'cpu'
  const rawLast = obj.lastSessionEp ?? obj.last_session_ep
  const lastSessionEp = typeof rawLast === 'string' && rawLast.trim() ? rawLast.trim().toLowerCase() : executionProvider
  const ok = typeof obj.ok === 'boolean' ? obj.ok : true
  return {
    ok,
    available,
    path,
    apiVersion,
    versionString,
    executionProvider,
    epPreference,
    dmlAvailable,
    cudaAvailable,
    availableProviders: availableProviders.length > 0 ? availableProviders : ['cpu'],
    lastSessionEp
  }
}

function probeOnnxRuntimeEpFallback(): NativeOnnxRuntimeEpStatus {
  const libName =
    process.platform === 'win32'
      ? 'onnxruntime.dll'
      : process.platform === 'darwin'
        ? 'libonnxruntime.dylib'
        : 'libonnxruntime.so'
  const cacheRoot =
    getBrandEnv('CACHE_DIR') ||
    (process.platform === 'win32' && process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, 'DirectCut')
      : process.env.HOME
        ? join(process.env.HOME, '.cache', 'DirectCut')
        : '')
  const candidates: Array<{ path: string; isDml: boolean }> = []
  const envDll = getBrandEnv('ONNXRUNTIME_DLL')
  if (envDll) {
    candidates.push({ path: envDll, isDml: envDll.toLowerCase().includes('dml') })
  }
  if (cacheRoot) {
    if (process.platform === 'win32') {
      candidates.push({ path: join(cacheRoot, 'Models', 'runtime-dml', 'onnxruntime_dml.dll'), isDml: true })
    }
    candidates.push({ path: join(cacheRoot, 'Models', 'runtime-dml', libName), isDml: true })
    candidates.push({ path: join(cacheRoot, 'Models', 'runtime', libName), isDml: false })
  }
  for (const cand of candidates) {
    try {
      if (cand.path && existsSync(cand.path) && statSync(cand.path).isFile()) {
        const dmlAvail = cand.isDml && process.platform === 'win32'
        const providers = dmlAvail ? ['directml', 'cpu'] : ['cpu']
        const activeEp =
          dmlAvail && (fallbackOnnxEpPref === 'auto' || fallbackOnnxEpPref === 'directml') ? 'directml' : 'cpu'
        return {
          ok: true,
          available: true,
          path: resolve(cand.path).replace(/\\/g, '/'),
          apiVersion: cand.isDml ? 24 : 17,
          versionString: '',
          executionProvider: activeEp,
          epPreference: fallbackOnnxEpPref,
          dmlAvailable: dmlAvail,
          cudaAvailable: false,
          availableProviders: providers,
          lastSessionEp: activeEp
        }
      }
    } catch {
      // keep probing
    }
  }
  return {
    ok: true,
    available: false,
    path: '',
    apiVersion: 0,
    versionString: '',
    executionProvider: 'cpu',
    epPreference: fallbackOnnxEpPref,
    dmlAvailable: false,
    cudaAvailable: false,
    availableProviders: ['cpu'],
    lastSessionEp: 'cpu'
  }
}

export function getOnnxRuntimeStatusSafe(): NativeOnnxRuntimeEpStatus {
  const addon = getLoadedNativeAddon() ?? getNativeAddon()
  if (typeof addon?.getOnnxRuntimeStatus === 'function') {
    try {
      const parsed = normalizeOnnxRuntimeEpStatus(addon.getOnnxRuntimeStatus())
      if (parsed) return parsed
    } catch {
      // fall through to offline probe
    }
  }
  return probeOnnxRuntimeEpFallback()
}

export function setOnnxExecutionProviderSafe(pref: string): NativeOnnxRuntimeEpStatus {
  const normPref = normalizeEpPreference(pref)
  fallbackOnnxEpPref = normPref
  const addon = getLoadedNativeAddon() ?? getNativeAddon()
  if (typeof addon?.setOnnxExecutionProvider === 'function') {
    try {
      const parsed = normalizeOnnxRuntimeEpStatus(addon.setOnnxExecutionProvider(normPref))
      if (parsed) return parsed
    } catch {
      // fall through to MCP fallback
    }
  }
  if (typeof addon?.mcpDispatch === 'function') {
    try {
      const req = JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: { name: 'model_manager', arguments: { action: 'set_ep', execution_provider: normPref } }
      })
      addon.mcpDispatch(req, 'DirectCutUI', '')
      const refreshed = getOnnxRuntimeStatusSafe()
      return { ...refreshed, epPreference: refreshed.epPreference || normPref }
    } catch {
      // fall through to fallback status
    }
  }
  return probeOnnxRuntimeEpFallback()
}

function normalizeTrackPointsList(raw: unknown): NativeInteractiveMattePointTrack[] {
  if (!Array.isArray(raw)) return []
  const out: NativeInteractiveMattePointTrack[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const rawKfs = Array.isArray(rec.keyframes) ? rec.keyframes : []
    const keyframes: NativeMatteTrackKeyframe[] = []
    for (const kf of rawKfs) {
      if (!kf || typeof kf !== 'object') continue
      const krec = kf as Record<string, unknown>
      const tVal = Number(krec.time)
      const xVal = Number(krec.x)
      const yVal = Number(krec.y)
      keyframes.push({
        time: Number.isFinite(tVal) ? Math.max(0, tVal) : 0,
        x: Math.max(0, Math.min(1, Number.isFinite(xVal) ? xVal : 0.5)),
        y: Math.max(0, Math.min(1, Number.isFinite(yVal) ? yVal : 0.5))
      })
    }
    if (keyframes.length === 0) continue
    keyframes.sort((a, b) => a.time - b.time)
    out.push({
      positive: rec.positive !== false,
      keyframes
    })
  }
  return out
}

export async function trackInteractiveMattePointsSafe(
  clipId: string,
  opts?: { sampleStepSec?: number; windowRadius?: number; maxSamples?: number }
): Promise<NativeTrackInteractiveMattePointsResult> {
  const cleanClipId = typeof clipId === 'string' ? clipId.trim() : ''
  if (!cleanClipId) {
    return { ok: false, error: 'Missing clipId for interactive matte point tracking' }
  }
  const sampleStepSec =
    typeof opts?.sampleStepSec === 'number' && Number.isFinite(opts.sampleStepSec) && opts.sampleStepSec > 0
      ? opts.sampleStepSec
      : 0.25
  const windowRadius =
    typeof opts?.windowRadius === 'number' && Number.isFinite(opts.windowRadius) && opts.windowRadius > 0
      ? opts.windowRadius
      : 0.08
  const maxSamples =
    typeof opts?.maxSamples === 'number' && Number.isFinite(opts.maxSamples) && opts.maxSamples > 0
      ? Math.round(opts.maxSamples)
      : undefined

  const addon = getLoadedNativeAddon() ?? getNativeAddon()
  const optsPayload: Record<string, unknown> = {
    sampleStepSec,
    sample_step_sec: sampleStepSec,
    windowRadius,
    window_radius: windowRadius,
    ...(maxSamples !== undefined ? { maxSamples, max_samples: maxSamples } : {})
  }

  if (typeof addon?.trackInteractiveMattePointsAsync === 'function') {
    try {
      const raw = await addon.trackInteractiveMattePointsAsync(cleanClipId, JSON.stringify(optsPayload))
      const obj = parseJsonOrObject(raw)
      if (obj) {
        const pointTracks = normalizeTrackPointsList(obj.pointTracks ?? obj.point_tracks)
        const totalKeyframes =
          typeof obj.totalKeyframes === 'number'
            ? obj.totalKeyframes
            : typeof obj.total_keyframes === 'number'
              ? obj.total_keyframes
              : pointTracks.reduce((sum, tr) => sum + tr.keyframes.length, 0)
        const trackedPoints =
          typeof obj.trackedPoints === 'number'
            ? obj.trackedPoints
            : typeof obj.tracked_points === 'number'
              ? obj.tracked_points
              : pointTracks.length
        const ok = typeof obj.ok === 'boolean' ? obj.ok : pointTracks.length > 0
        return {
          ok,
          clipId: cleanClipId,
          pointTracks,
          trackedPoints,
          totalKeyframes,
          ...(typeof obj.updatedRoomJson === 'string' ? { updatedRoomJson: obj.updatedRoomJson } : {}),
          ...(typeof obj.error === 'string' && obj.error ? { error: obj.error } : {})
        }
      }
    } catch (err) {
      return {
        ok: false,
        clipId: cleanClipId,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  // Fallback via native MCP interactive_matte(action="track_points") when addon N-API wrapper is older
  if (typeof addon?.mcpDispatch === 'function') {
    try {
      const req = JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: {
          name: 'interactive_matte',
          arguments: {
            action: 'track_points',
            clip_id: cleanClipId,
            sample_step_sec: sampleStepSec,
            window_radius: windowRadius
          }
        }
      })
      const res = addon.mcpDispatchAsync
        ? await addon.mcpDispatchAsync(req, 'DirectCutUI', '')
        : addon.mcpDispatch(req, 'DirectCutUI', '')
      if (res.liveProjectMutated) markNativeProjectTouched()
      const extracted = extractMcpToolPayload(res.responseJson)
      const payload = parseJsonOrObject(extracted.text)
      const isError = !extracted.ok
      if (!isError && payload) {
        const pointTracks = normalizeTrackPointsList(payload.pointTracks ?? payload.point_tracks)
        const totalKeyframes =
          typeof payload.totalKeyframes === 'number'
            ? payload.totalKeyframes
            : typeof payload.total_keyframes === 'number'
              ? payload.total_keyframes
              : pointTracks.reduce((sum, tr) => sum + tr.keyframes.length, 0)
        return {
          ok: typeof payload.ok === 'boolean' ? payload.ok : true,
          clipId: cleanClipId,
          pointTracks,
          trackedPoints: pointTracks.length,
          totalKeyframes,
          ...(res.liveProjectMutated && res.updatedRoomJson ? { updatedRoomJson: res.updatedRoomJson } : {}),
          ...(typeof payload.error === 'string' && payload.error ? { error: payload.error } : {})
        }
      }
      return {
        ok: false,
        clipId: cleanClipId,
        error: extracted.text || 'Interactive matte point tracking failed'
      }
    } catch (err) {
      return {
        ok: false,
        clipId: cleanClipId,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  return {
    ok: false,
    clipId: cleanClipId,
    error: 'Native addon trackInteractiveMattePointsAsync unavailable'
  }
}
