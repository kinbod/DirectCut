// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.4.0+ YuE2 Studio 零捆绑外挂桥接管理器。
 *
 * 原则：
 * - 零捆绑 `YuE2-Studio.exe` 或任何 `.gguf`/`.safetensors`/`.onnx` 模型权重；
 * - 零硬编码本机盘符绝对路径；
 * - 配置持久化在 `tela.json` 的 `yue2` 节点（完整保留其他节点），并严格尊重
 *   `DIRECTCUT_YUE2_CONFIG_PATH=none` 与 `DIRECTCUT_TELA_CONFIG_PATH=none` 隔离零探测门禁；
 * - 零 Electron 顶层依赖，可在纯 Node 22 `--experimental-strip-types` 下独立单测。
 */

import { execFile, spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, extname, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import type {
  AceFlashBackend,
  AceFlashVariant,
  KaraokeCaptionCue,
  MusicAlignEngine,
  MusicCreateSongRequest,
  MusicCreateSongResult,
  MusicEnginePresetId,
  MusicEnginePresetMeta,
  MusicEngineRecipeProfile,
  MusicEnginesCatalogSnapshot,
  MusicHarmonyOptions,
  MusicInstallRecipeRequest,
  MusicInstallRecipeResult,
  MusicKaraokeAlignResult,
  MusicShotSliceInput,
  MusicStemEngine,
  MusicStemFileItem,
  MusicStemSplitResult,
  MusicVocalSliceItem,
  Yue2ConfigPatch,
  Yue2EngineConfig,
  Yue2LoraAdapterInfo,
  Yue2StatusSnapshot
} from '../shared/musicStudioTypes'
import { formatLrcStamp, refineEnhancedLrcWithVocalEnvelope } from '../shared/vocalVadAlign'
import {
  compileMusicStyle,
  containsCjkText,
  inspectAbc,
  instrumentalizeAbc,
  parseEnhancedLrcToCaptions
} from '../shared/yue2AbcEngine'
import { QWEN3_FORCED_ALIGNER_SPEC, QwenAlignerClient } from './qwenAlignerClient'
import { extractAudioRmsEnvelope } from './vocalVadAudio'

const execFileAsync = promisify(execFile)

export const DEFAULT_YUE2_MCP_URL = 'http://127.0.0.1:8791/mcp'
export const DEFAULT_YUE2_HARMONY: Readonly<Required<MusicHarmonyOptions>> = {
  strength: 8,
  follow_lyrics: true,
  section_strength: 6,
  outside_bonus: 2
}

export const MUSIC_ENGINE_PRESETS: ReadonlyArray<Omit<MusicEnginePresetMeta, 'ready' | 'profiles'>> = [
  {
    id: 'ace_compose_yue2_render',
    title: 'ACE Compose + YuE2 Render',
    bestFor: 'Top quality: ACE Music V1 Flash writes ABC score, YuE2 renders clean studio audio.',
    combo: true,
    defaultBackend: 'acemusic-cpp',
    defaultLoopDepth: 3,
    recommendedEngine: 'acemusic-cpp',
    recommendedModel: 'acemusic-flash-bf16',
    licenseUrl: 'https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE'
  },
  {
    id: 'ace_flash',
    title: 'ACE Music V1 Flash',
    bestFor: 'Fast pop/electronic/complex arrangements & strong instruction following (depth=3).',
    defaultBackend: 'hotstep',
    defaultLoopDepth: 3,
    recommendedEngine: 'hotstep',
    recommendedModel: 'hotstep-flash-q8_0',
    licenseUrl: 'https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE'
  },
  {
    id: 'yue2',
    title: 'YuE2 Clean Vocal',
    bestFor: 'Cleanest vocals & acoustic/ballad studio quality with 39+ local LoRAs.',
    recommendedEngine: 'yue2-cpp',
    recommendedModel: 'local'
  },
  {
    id: 'minimax_music3',
    title: 'MiniMax-Music3',
    bestFor: 'Long-form emotional arcs with multi-take batch sampling.',
    recommendedEngine: 'minimaxmusic-cpp',
    recommendedModel: 'default'
  },
  {
    id: 'acestep_1_5',
    title: 'ACE-Step 1.5 (MIT)',
    bestFor: 'MIT commercial-safe workflow, song planning & repainting/accompaniment.',
    recommendedEngine: 'acestep-cpp',
    recommendedModel: 'balanced'
  }
]

function normalizeProfileEntry(raw: Record<string, unknown>, fallbackFamily: string, fallbackEngine: string): MusicEngineRecipeProfile | null {
  const model = pickString(raw, ['model', 'id'])
  const engine = pickString(raw, ['engine']) || fallbackEngine
  if (!model || !engine) return null
  const missingRaw = raw.missing_bytes ?? raw.missingBytes
  const missingBytes = typeof missingRaw === 'number' && Number.isFinite(missingRaw) ? missingRaw : undefined
  const ms = raw.music_source && typeof raw.music_source === 'object' && !Array.isArray(raw.music_source)
    ? (raw.music_source as Record<string, unknown>)
    : undefined
  return {
    engine,
    model,
    family: pickString(raw, ['family']) || fallbackFamily,
    title: pickString(raw, ['title', 'label']) || model,
    variant: pickString(raw, ['variant']) || undefined,
    ready: raw.ready === true,
    installable: typeof raw.installable === 'boolean' ? raw.installable : undefined,
    missingBytes,
    supportsAbc: typeof raw.abc === 'boolean' ? raw.abc : undefined,
    supportsLyrics: typeof raw.lyrics === 'boolean' ? raw.lyrics : undefined,
    supportsAdapters: typeof raw.adapters === 'boolean' ? raw.adapters : undefined,
    defaultForFamily: typeof raw.default_for_family === 'boolean' ? raw.default_for_family : undefined,
    musicSource: ms,
    licenseUrl: pickString(raw, ['license_url', 'license']) || undefined
  }
}

function buildStaticPresetSnapshots(
  profiles: MusicEngineRecipeProfile[],
  yue2Installed: boolean
): MusicEnginePresetMeta[] {
  const byFamily = (fn: (p: MusicEngineRecipeProfile) => boolean) => profiles.filter(fn)
  return MUSIC_ENGINE_PRESETS.map((meta) => {
    let matched: MusicEngineRecipeProfile[] = []
    if (meta.id === 'ace_compose_yue2_render') {
      matched = byFamily((p) => p.engine === 'acemusic-cpp' || (p.family === 'ace_music' && p.supportsAbc === true))
      const readyAce = matched.find((p) => p.ready)
      const rec = readyAce || matched.find((p) => p.defaultForFamily) || matched[0]
      return {
        ...meta,
        profiles: matched,
        ready: Boolean(readyAce) && yue2Installed,
        missingBytes: readyAce ? 0 : rec?.missingBytes,
        recommendedEngine: rec?.engine ?? meta.recommendedEngine,
        recommendedModel: rec?.model ?? meta.recommendedModel
      }
    }
    if (meta.id === 'ace_flash') {
      matched = byFamily((p) => p.family === 'ace_music' || p.engine === 'acemusic-cpp' || p.engine === 'hotstep')
      const readyFlash = matched.find((p) => p.ready)
      const rec =
        readyFlash ||
        matched.find((p) => p.engine === 'hotstep' && /q8_0/i.test(p.model)) ||
        matched.find((p) => p.defaultForFamily) ||
        matched[0]
      return {
        ...meta,
        profiles: matched,
        ready: Boolean(readyFlash),
        missingBytes: readyFlash ? 0 : rec?.missingBytes,
        recommendedEngine: rec?.engine ?? meta.recommendedEngine,
        recommendedModel: rec?.model ?? meta.recommendedModel
      }
    }
    if (meta.id === 'yue2') {
      return {
        ...meta,
        profiles: [],
        ready: yue2Installed,
        missingBytes: yue2Installed ? 0 : undefined
      }
    }
    if (meta.id === 'minimax_music3') {
      matched = byFamily((p) => p.engine === 'minimaxmusic-cpp' || /minimax/i.test(p.family))
      const readyMm = matched.find((p) => p.ready)
      const rec = readyMm || matched.find((p) => p.defaultForFamily) || matched[0]
      return {
        ...meta,
        profiles: matched,
        ready: Boolean(readyMm),
        missingBytes: readyMm ? 0 : rec?.missingBytes,
        recommendedEngine: rec?.engine ?? meta.recommendedEngine,
        recommendedModel: rec?.model ?? meta.recommendedModel
      }
    }
    matched = byFamily((p) => p.engine === 'acestep-cpp' || /acestep/i.test(p.family))
    const readyAs = matched.find((p) => p.ready)
    const rec = readyAs || matched.find((p) => p.defaultForFamily) || matched[0]
    return {
      ...meta,
      profiles: matched,
      ready: Boolean(readyAs),
      missingBytes: readyAs ? 0 : rec?.missingBytes,
      recommendedEngine: rec?.engine ?? meta.recommendedEngine,
      recommendedModel: rec?.model ?? meta.recommendedModel
    }
  })
}

export interface MusicStudioManagerOptions {
  env?: NodeJS.ProcessEnv
  resolveFfmpegPath?: () => string | undefined
  /** 可选覆盖 fetch 实现（便于单元测试注入） */
  fetchFn?: typeof fetch
  /** 静默启动后轮询超时毫秒数，默认 30000 */
  startupTimeoutMs?: number
  /** song_create 瞬态 busy 退避毫秒序列（默认 [800, 1500, 2500, 4000]） */
  retryBackoffMs?: number[]
  /** 引擎唤醒/切模轮询间隔毫秒数（默认 350） */
  pollIntervalMs?: number
}

function isDisabledSentinel(val: string | undefined): boolean {
  const low = String(val || '').trim().toLowerCase()
  return low === 'none' || low === 'disabled' || low === 'off'
}

function resolveDefaultTelaConfigPath(env: NodeJS.ProcessEnv): string {
  if (process.platform === 'win32') {
    const appData = env.APPDATA?.trim() || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'DirectCut', 'engines', 'tela.json')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'DirectCut', 'engines', 'tela.json')
  }
  const xdg = env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config')
  return join(xdg, 'DirectCut', 'engines', 'tela.json')
}

function readJsonFileSafe(filePath: string): Record<string, unknown> {
  try {
    if (!filePath || !existsSync(filePath)) return {}
    const parsed = JSON.parse(readFileSync(filePath, 'utf-8')) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // ignore corrupt config json
  }
  return {}
}

function writeJsonAtomic(filePath: string, data: Record<string, unknown>): void {
  const dir = resolve(filePath, '..')
  mkdirSync(dir, { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf-8')
  renameSync(tmp, filePath)
}

function isFileSafe(filePath: string): boolean {
  try {
    return Boolean(filePath) && existsSync(filePath) && statSync(filePath).isFile()
  } catch {
    return false
  }
}

function isDirSafe(dirPath: string): boolean {
  try {
    return Boolean(dirPath) && existsSync(dirPath) && statSync(dirPath).isDirectory()
  } catch {
    return false
  }
}

function sanitizeFileSegment(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48)
  return cleaned || fallback
}

function parseSseOrJsonRpc(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim()
  if (!trimmed) return {}
  if (trimmed.startsWith('{')) {
    return JSON.parse(trimmed) as Record<string, unknown>
  }
  // Streamable HTTP SSE format: extract last JSON `data:` payload
  const dataLines: string[] = []
  for (const line of trimmed.split(/\r?\n/)) {
    if (line.startsWith('data:')) {
      const payload = line.slice(5).trim()
      if (payload && payload !== '[DONE]') dataLines.push(payload)
    }
  }
  for (let i = dataLines.length - 1; i >= 0; i -= 1) {
    try {
      const parsed = JSON.parse(dataLines[i]) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      // try earlier SSE frame
    }
  }
  throw new Error(`Unexpected YuE2 MCP response format: ${trimmed.slice(0, 160)}`)
}

function extractMcpContentObject(resultObj: Record<string, unknown>): Record<string, unknown> {
  const content = resultObj.content
  if (Array.isArray(content)) {
    const texts: string[] = []
    for (const item of content) {
      if (item && typeof item === 'object' && (item as Record<string, unknown>).type === 'text') {
        const t = (item as Record<string, unknown>).text
        if (typeof t === 'string') texts.push(t)
      }
    }
    if (texts.length > 0) {
      const first = texts[0].trim()
      if (first.startsWith('{') || first.startsWith('[')) {
        try {
          const parsed = JSON.parse(first) as unknown
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>
          }
          if (Array.isArray(parsed)) {
            return { items: parsed }
          }
        } catch {
          // fallback to text wrapper
        }
      }
      return { text: texts.join('\n') }
    }
  }
  if (resultObj.structuredContent && typeof resultObj.structuredContent === 'object') {
    return resultObj.structuredContent as Record<string, unknown>
  }
  return resultObj
}

function pickString(obj: Record<string, unknown> | undefined | null, keys: string[]): string | undefined {
  if (!obj) return undefined
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return undefined
}

function pickNumber(obj: Record<string, unknown> | undefined | null, keys: string[]): number | undefined {
  if (!obj) return undefined
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === 'number' && Number.isFinite(v)) return v
  }
  return undefined
}

const TRANSIENT_BUSY_RE = /local music engine is busy|engine is busy|currently switching|still loading/i
const ENGINE_PAUSED_RE = /engine is paused/i
const TERMINAL_PAIR_STAGES = new Set(['ready', 'idle', 'unloaded', 'error', 'failed'])

export function formatYue2ToolError(toolName: string, errPayload: Record<string, unknown>): string {
  const msg = pickString(errPayload, ['message', 'error', 'detail', 'text'])
  const engine = pickString(errPayload, ['engine_id', 'engine'])
  if (msg) {
    const clean = msg.length > 240 ? `${msg.slice(0, 237)}...` : msg
    return `YuE2 tool ${toolName} failed${engine ? ` (${engine})` : ''}: ${clean}`
  }
  let compact = ''
  try {
    compact = JSON.stringify(errPayload)
  } catch {
    compact = String(errPayload)
  }
  if (compact.length > 240) compact = `${compact.slice(0, 237)}...`
  return `YuE2 tool ${toolName} failed: ${compact}`
}

function extractLrcText(payload: Record<string, unknown>): string {
  const direct = pickString(payload, ['enhanced_lrc', 'enhancedLrc', 'lrc', 'karaoke_lrc', 'karaokeLrc', 'lyrics_lrc'])
  if (direct) return direct
  const karaoke = payload.karaoke
  if (karaoke && typeof karaoke === 'object' && !Array.isArray(karaoke)) {
    const nested = pickString(karaoke as Record<string, unknown>, ['enhanced_lrc', 'lrc', 'text'])
    if (nested) return nested
  }
  const song = payload.song
  if (song && typeof song === 'object' && !Array.isArray(song)) {
    const nestedSong = extractLrcText(song as Record<string, unknown>)
    if (nestedSong) return nestedSong
  }
  return ''
}

export function resolveYue2ExecutablePath(installDir: string): string {
  if (!installDir) return ''
  return join(installDir, process.platform === 'win32' ? 'YuE2-Studio.exe' : 'YuE2-Studio')
}

export function resolveBsroformerPaths(installDir: string): { cliPath: string; modelPath: string; ready: boolean } {
  if (!installDir) return { cliPath: '', modelPath: '', ready: false }
  const cliName = process.platform === 'win32' ? 'bs_roformer-cli.exe' : 'bs_roformer-cli'
  const cliPath = join(installDir, 'data', 'separation', 'runtime', 'bsroformer', cliName)
  const modelPath = join(installDir, 'data', 'separation', 'models', 'bsroformer', 'voc_fv6-Q8_0.gguf')
  return { cliPath, modelPath, ready: isFileSafe(cliPath) && isFileSafe(modelPath) }
}

export function resolveHtdemucsModelPath(installDir: string): { modelPath: string; ready: boolean } {
  if (!installDir) return { modelPath: '', ready: false }
  const modelPath = join(installDir, 'data', 'separation', 'htdemucs-6stems-f16.gguf')
  const altModelPath = join(installDir, 'data', 'separation', 'models', 'htdemucs', 'htdemucs-6stems-f16.gguf')
  if (isFileSafe(modelPath)) return { modelPath, ready: true }
  if (isFileSafe(altModelPath)) return { modelPath: altModelPath, ready: true }
  return { modelPath, ready: false }
}

export function resolveApolloModelPath(installDir: string): { modelPath: string; ready: boolean } {
  if (!installDir) return { modelPath: '', ready: false }
  const modelPath = join(installDir, 'data', 'separation', 'models', 'apollo', 'apollo-orig.gguf')
  return { modelPath, ready: isFileSafe(modelPath) }
}

export interface ResolvedYue2Config {
  isolated: boolean
  configSource: 'none' | 'env' | 'tela_json'
  configPath: string
  config: Yue2EngineConfig
  canPersistToFile: boolean
}

export class MusicStudioManager {
  private readonly env: NodeJS.ProcessEnv
  private readonly resolveFfmpegPathFn?: () => string | undefined
  private readonly fetchFn: typeof fetch
  private readonly startupTimeoutMs: number
  private readonly retryBackoffMs: number[]
  private readonly pollIntervalMs: number
  private memoryConfigOverride: Yue2ConfigPatch | null = null
  private rpcSeq = 0

  constructor(opts?: MusicStudioManagerOptions) {
    this.env = opts?.env ?? process.env
    this.resolveFfmpegPathFn = opts?.resolveFfmpegPath
    this.fetchFn = opts?.fetchFn ?? globalThis.fetch
    this.startupTimeoutMs = opts?.startupTimeoutMs ?? 30_000
    this.retryBackoffMs = opts?.retryBackoffMs ?? [800, 1500, 2500, 4000]
    this.pollIntervalMs = Math.max(10, opts?.pollIntervalMs ?? 350)
  }

  /** 按严格优先级解析 YuE2 配置与隔离状态 */
  resolveConfig(): ResolvedYue2Config {
    const yue2CfgEnv = this.env.DIRECTCUT_YUE2_CONFIG_PATH?.trim()
    const telaCfgEnv = this.env.DIRECTCUT_TELA_CONFIG_PATH?.trim()
    const envDir = this.env.DIRECTCUT_YUE2_DIR?.trim() || ''
    const envMcpUrl = this.env.DIRECTCUT_YUE2_MCP_URL?.trim() || ''

    // 1. DIRECTCUT_YUE2_CONFIG_PATH=none 绝对隔离，零探测
    if (isDisabledSentinel(yue2CfgEnv)) {
      return {
        isolated: true,
        configSource: 'none',
        configPath: '',
        canPersistToFile: false,
        config: {
          installDir: this.memoryConfigOverride?.installDir ?? '',
          mcpUrl: this.memoryConfigOverride?.mcpUrl ?? DEFAULT_YUE2_MCP_URL,
          autoPauseVram: this.memoryConfigOverride?.autoPauseVram ?? true
        }
      }
    }

    const telaDisabled = isDisabledSentinel(telaCfgEnv)
    let configPath = ''
    let canPersistToFile = false
    let fileNode: Record<string, unknown> = {}

    if (yue2CfgEnv) {
      configPath = resolve(yue2CfgEnv)
      canPersistToFile = true
      const root = readJsonFileSafe(configPath)
      if (root.yue2 && typeof root.yue2 === 'object' && !Array.isArray(root.yue2)) {
        fileNode = root.yue2 as Record<string, unknown>
      } else if ('installDir' in root || 'mcpUrl' in root || 'autoPauseVram' in root) {
        fileNode = root
      }
    } else if (!telaDisabled) {
      configPath = telaCfgEnv ? resolve(telaCfgEnv) : resolveDefaultTelaConfigPath(this.env)
      canPersistToFile = true
      const root = readJsonFileSafe(configPath)
      if (root.yue2 && typeof root.yue2 === 'object' && !Array.isArray(root.yue2)) {
        fileNode = root.yue2 as Record<string, unknown>
      }
    }

    const fileDir = typeof fileNode.installDir === 'string' ? fileNode.installDir.trim() : ''
    const fileMcpUrl = typeof fileNode.mcpUrl === 'string' ? fileNode.mcpUrl.trim() : ''
    const fileAutoPause =
      typeof fileNode.autoPauseVram === 'boolean' ? fileNode.autoPauseVram : undefined

    // 2. DIRECTCUT_YUE2_DIR / DIRECTCUT_YUE2_MCP_URL 覆盖文件配置
    const hasEnvOverride = Boolean(envDir || envMcpUrl)
    const hasFileConfig = Boolean(fileDir || fileMcpUrl || fileAutoPause !== undefined)

    // 如果 tela.json 被设为 none 且未传任何 YuE2 环境变量且没有内存覆写 -> 隔离零探测
    if (telaDisabled && !yue2CfgEnv && !hasEnvOverride && !this.memoryConfigOverride) {
      return {
        isolated: true,
        configSource: 'none',
        configPath: '',
        canPersistToFile: false,
        config: {
          installDir: '',
          mcpUrl: DEFAULT_YUE2_MCP_URL,
          autoPauseVram: true
        }
      }
    }

    const installDir =
      this.memoryConfigOverride?.installDir !== undefined
        ? this.memoryConfigOverride.installDir
        : envDir || fileDir
    const mcpUrl =
      this.memoryConfigOverride?.mcpUrl !== undefined
        ? this.memoryConfigOverride.mcpUrl
        : envMcpUrl || fileMcpUrl || DEFAULT_YUE2_MCP_URL
    const autoPauseVram =
      this.memoryConfigOverride?.autoPauseVram !== undefined
        ? this.memoryConfigOverride.autoPauseVram
        : fileAutoPause ?? true

    const configSource: 'none' | 'env' | 'tela_json' = hasEnvOverride
      ? 'env'
      : hasFileConfig
        ? 'tela_json'
        : this.memoryConfigOverride
          ? 'tela_json'
          : 'none'

    return {
      isolated: false,
      configSource,
      configPath,
      canPersistToFile,
      config: {
        installDir,
        mcpUrl: mcpUrl || DEFAULT_YUE2_MCP_URL,
        autoPauseVram
      }
    }
  }

  /** 更新配置并原子写入 tela.json -> yue2 节点（隔离态仅更新内存不写宿主机 tela.json） */
  configure(patch: Yue2ConfigPatch): ResolvedYue2Config {
    const resolved = this.resolveConfig()
    const next: Yue2EngineConfig = {
      installDir:
        patch.installDir !== undefined ? String(patch.installDir).trim() : resolved.config.installDir,
      mcpUrl:
        patch.mcpUrl !== undefined && String(patch.mcpUrl).trim()
          ? String(patch.mcpUrl).trim()
          : resolved.config.mcpUrl || DEFAULT_YUE2_MCP_URL,
      autoPauseVram:
        typeof patch.autoPauseVram === 'boolean' ? patch.autoPauseVram : resolved.config.autoPauseVram
    }

    if (resolved.canPersistToFile && resolved.configPath) {
      const existingRoot = readJsonFileSafe(resolved.configPath)
      const prevYue2 =
        existingRoot.yue2 && typeof existingRoot.yue2 === 'object' && !Array.isArray(existingRoot.yue2)
          ? (existingRoot.yue2 as Record<string, unknown>)
          : {}
      existingRoot.yue2 = {
        ...prevYue2,
        installDir: next.installDir,
        mcpUrl: next.mcpUrl,
        autoPauseVram: next.autoPauseVram
      }
      writeJsonAtomic(resolved.configPath, existingRoot)
      this.memoryConfigOverride = null
    } else {
      this.memoryConfigOverride = { ...next }
    }
    return this.resolveConfig()
  }

  /** 扫描 `<installDir>/data/adapters/<name>/adapter.json` 返回本机已装 LoRA 列表 */
  listLocalLoras(): Yue2LoraAdapterInfo[] {
    const { isolated, config } = this.resolveConfig()
    if (isolated || !config.installDir) return []
    const adaptersDir = join(config.installDir, 'data', 'adapters')
    if (!isDirSafe(adaptersDir)) return []
    const list: Yue2LoraAdapterInfo[] = []
    let entries: string[] = []
    try {
      entries = readdirSync(adaptersDir)
    } catch {
      return []
    }
    for (const entry of entries) {
      const dir = join(adaptersDir, entry)
      if (!isDirSafe(dir)) continue
      const metaPath = join(dir, 'adapter.json')
      if (!isFileSafe(metaPath)) continue
      const meta = readJsonFileSafe(metaPath)
      list.push({
        id: pickString(meta, ['id', 'adapter_id']) || entry,
        name: pickString(meta, ['name', 'title', 'display_name']) || entry,
        dir,
        type: pickString(meta, ['type', 'kind']),
        style: pickString(meta, ['style', 'genre']),
        description: pickString(meta, ['description', 'desc']),
        trigger: pickString(meta, ['trigger', 'trigger_word']),
        baseModel: pickString(meta, ['base_model', 'baseModel']),
        instrumental: typeof meta.instrumental === 'boolean' ? meta.instrumental : undefined,
        meta
      })
    }
    list.sort((a, b) => a.name.localeCompare(b.name))
    return list
  }

  /** 获取完整状态快照（隔离态零网络探测） */
  async getStatus(opts?: { probeOnline?: boolean }): Promise<Yue2StatusSnapshot> {
    const res = this.resolveConfig()
    const { isolated, configSource, configPath, config } = res
    if (isolated) {
      return {
        ok: true,
        configured: false,
        isolated: true,
        online: false,
        configSource,
        configPath,
        config,
        exeExists: false,
        bsroformerReady: false,
        htdemucsReady: false,
        apolloReady: false,
        audiocppServerReady: false,
        qwenAlignerReady: false,
        loraCount: 0,
        statusText: 'isolated'
      }
    }

    const exePath = resolveYue2ExecutablePath(config.installDir)
    const exeExists = isFileSafe(exePath)
    const bs = resolveBsroformerPaths(config.installDir)
    const ht = resolveHtdemucsModelPath(config.installDir)
    const ap = resolveApolloModelPath(config.installDir)
    const qwenStatus = this.getQwenAlignerClient().getStatus()
    const loras = this.listLocalLoras()
    const configured = Boolean(
      exeExists ||
        bs.ready ||
        ht.ready ||
        configSource === 'env' ||
        (configSource === 'tela_json' && (config.installDir || config.mcpUrl))
    )

    let online = false
    let enginePaused: boolean | undefined
    let freeVramGb: number | undefined
    let keepLoadedFreeGb: number | undefined
    let activeJobCount: number | undefined
    let studioVersion: string | undefined
    let rawStatus: Record<string, unknown> | undefined
    let error: string | undefined

    const shouldProbe = opts?.probeOnline !== false && Boolean(config.mcpUrl) && configured
    if (shouldProbe) {
      try {
        const st = await this.callYue2Mcp('studio_status', {}, 3000)
        online = true
        rawStatus = st
        studioVersion = pickString(st, ['version', 'studio_version'])
        keepLoadedFreeGb = pickNumber(st, ['keep_loaded_free_gb'])
        freeVramGb = pickNumber(st, ['free_vram_gb', 'vram_free_gb']) ?? keepLoadedFreeGb
        const eng = st.engine
        if (eng && typeof eng === 'object' && !Array.isArray(eng)) {
          const engObj = eng as Record<string, unknown>
          if (typeof engObj.paused === 'boolean') enginePaused = engObj.paused
          const stateStr = pickString(engObj, ['state', 'status'])
          if (stateStr && /pause/i.test(stateStr)) enginePaused = true
        }
        if (typeof st.paused === 'boolean') enginePaused = st.paused
        const jobs = st.jobs ?? st.active_jobs
        if (Array.isArray(jobs)) activeJobCount = jobs.length
        else if (typeof st.active_job_count === 'number') activeJobCount = st.active_job_count
      } catch (err) {
        online = false
        error = err instanceof Error ? err.message : String(err)
      }
    }

    return {
      ok: true,
      configured,
      isolated: false,
      online,
      enginePaused,
      configSource,
      configPath,
      config,
      exeExists,
      bsroformerReady: bs.ready,
      htdemucsReady: ht.ready,
      apolloReady: ap.ready,
      audiocppServerReady: qwenStatus.serverReady,
      qwenAlignerReady: qwenStatus.modelReady,
      ...(qwenStatus.modelPath ? { qwenAlignerPath: qwenStatus.modelPath } : {}),
      freeVramGb,
      keepLoadedFreeGb,
      activeJobCount,
      loraCount: loras.length,
      studioVersion,
      statusText: online ? (enginePaused ? 'paused' : 'online') : configured ? 'offline' : 'unconfigured',
      rawStatus,
      error
    }
  }

  /** Streamable HTTP JSON-RPC 2.0 封装（支持 application/json 与 text/event-stream） */
  async callYue2Mcp(
    toolName: string,
    args: Record<string, unknown> = {},
    timeoutMs = 65_000
  ): Promise<Record<string, unknown>> {
    const res = this.resolveConfig()
    if (res.isolated) {
      throw new Error('YuE2 Studio bridge is isolated (DIRECTCUT_YUE2_CONFIG_PATH=none).')
    }
    const mcpUrl = res.config.mcpUrl || DEFAULT_YUE2_MCP_URL
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), Math.max(500, timeoutMs))
    try {
      const payload = {
        jsonrpc: '2.0',
        id: ++this.rpcSeq,
        method: 'tools/call',
        params: {
          name: toolName,
          arguments: args
        }
      }
      const resp = await this.fetchFn(mcpUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Accept: 'application/json, text/event-stream'
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      })
      const rawText = await resp.text()
      if (!resp.ok) {
        throw new Error(`YuE2 MCP HTTP ${resp.status}: ${rawText.slice(0, 200)}`)
      }
      const rpc = parseSseOrJsonRpc(rawText)
      if (rpc.error) {
        throw new Error(`YuE2 MCP error calling ${toolName}: ${JSON.stringify(rpc.error)}`)
      }
      const result = (rpc.result ?? {}) as Record<string, unknown>
      if (result.isError === true) {
        const errPayload = extractMcpContentObject(result)
        throw new Error(formatYue2ToolError(toolName, errPayload))
      }
      return extractMcpContentObject(result)
    } finally {
      clearTimeout(timer)
    }
  }

  /** 探测 MCP 在线状态；未在线且存在 YuE2-Studio.exe 时静默 --headless 拉起并等待就绪 */
  async ensureStudioRunning(opts?: { resumeLocalEngine?: boolean }): Promise<Record<string, unknown>> {
    const resumeLocalEngine = opts?.resumeLocalEngine !== false
    const res = this.resolveConfig()
    if (res.isolated) {
      throw new Error('YuE2 Studio bridge is isolated (DIRECTCUT_YUE2_CONFIG_PATH=none).')
    }
    const shouldResume = (st: Record<string, unknown>) => {
      if (st.paused === true) return true
      if (st.engine === null) return true
      if (st.engine && typeof st.engine === 'object' && !Array.isArray(st.engine)) {
        const eng = st.engine as Record<string, unknown>
        if (eng.paused === true) return true
        const stateStr = pickString(eng, ['state', 'status'])
        if (stateStr && /pause/i.test(stateStr)) return true
      }
      return false
    }

    const resumeIfNeeded = async (st: Record<string, unknown>): Promise<Record<string, unknown>> => {
      if (!resumeLocalEngine || !shouldResume(st)) return st
      try {
        await this.callYue2Mcp('engine_resume', {}, 30_000)
        // Wait until YuE2 finishes reloading weights so an immediate song_create won't hit "engine is busy"
        const deadline = Date.now() + 30_000
        while (Date.now() < deadline) {
          await new Promise<void>((r) => setTimeout(r, this.pollIntervalMs))
          try {
            const cur = await this.callYue2Mcp('studio_status', {}, 3000)
            if (!shouldResume(cur)) {
              await this.waitForMusicPairReady(30_000)
              return cur
            }
          } catch {
            // keep polling briefly
          }
        }
      } catch {
        // non-fatal best-effort resume for older Studio builds
      }
      return st
    }

    try {
      const st = await this.callYue2Mcp('studio_status', {}, 3000)
      return await resumeIfNeeded(st)
    } catch {
      // not running yet, attempt silent spawn if executable exists
    }
    const exePath = resolveYue2ExecutablePath(res.config.installDir)
    if (!isFileSafe(exePath)) {
      throw new Error(
        `YuE2 Studio is offline at ${res.config.mcpUrl} and executable was not found in configured installDir.`
      )
    }
    const child = spawn(exePath, ['--headless'], {
      detached: true,
      windowsHide: true,
      stdio: 'ignore'
    })
    child.unref()

    const deadline = Date.now() + this.startupTimeoutMs
    while (Date.now() < deadline) {
      await new Promise<void>((r) => setTimeout(r, 800))
      try {
        const st = await this.callYue2Mcp('studio_status', {}, 3000)
        return await resumeIfNeeded(st)
      } catch {
        // continue polling
      }
    }
    throw new Error(`Failed to start YuE2 Studio (--headless) on ${res.config.mcpUrl} within ${this.startupTimeoutMs}ms`)
  }

  /** 调用 studio_wait 阻塞等待任务完成（兼容 YuE2 Studio v6.0.0 song_jobs 与 job_id 模式） */
  async waitForJob(
    params: { jobId?: string; until?: 'song_jobs' | 'stems' | 'covers_and_karaoke' | 'midi' | 'idle' },
    maxWaitMs = 600_000
  ): Promise<Record<string, unknown>> {
    const deadline = Date.now() + maxWaitMs
    let last: Record<string, unknown> = {}
    while (Date.now() < deadline) {
      const waitArgs: Record<string, unknown> = {}
      if (params.jobId) waitArgs.job_id = params.jobId
      if (params.until) waitArgs.until = params.until
      if (!params.jobId && params.until) waitArgs.seconds = 30
      last = await this.callYue2Mcp('studio_wait', waitArgs, 65_000)
      const done =
        last.done === true ||
        last.completed === true ||
        last.idle === true ||
        (typeof last.status === 'string' && /^(done|completed|succeeded|finished|idle|failed|error|cancelled)$/i.test(last.status)) ||
        (typeof last.state === 'string' && /^(done|completed|succeeded|finished|idle|failed|error|cancelled)$/i.test(last.state))
      if (done) return last
      if (last.pending === false && last.running === false) return last
      // 若返回体不含任何明确未完成标志且含 song_id，则视为完成
      if (last.done === undefined && last.running === undefined && last.pending === undefined && last.status === undefined && last.state === undefined) {
        return last
      }
    }
    return last
  }

  /** 从 waitForJob 返回体或 song_job_get 提取真实的 song_id / status / error */
  private async resolveSongJobOutcome(
    jobId: string,
    waited: Record<string, unknown>
  ): Promise<{ songId?: string; status?: string; error?: string }> {
    const pickFirstSongId = (obj: Record<string, unknown> | undefined): string | undefined => {
      if (!obj) return undefined
      const direct = pickString(obj, ['song_id', 'songId'])
      if (direct) return direct
      const songs = obj.songs
      if (Array.isArray(songs) && songs.length > 0 && songs[0] && typeof songs[0] === 'object') {
        return pickString(songs[0] as Record<string, unknown>, ['id', 'song_id', 'songId'])
      }
      return undefined
    }
    let songId = pickFirstSongId(waited)
    let status = typeof waited.status === 'string' ? waited.status : undefined
    let error = pickString(waited, ['error', 'message'])
    if (!songId) {
      try {
        const job = await this.callYue2Mcp('song_job_get', { job_id: jobId }, 15_000)
        songId = pickFirstSongId(job) || songId
        if (typeof job.status === 'string') status = job.status
        if (status && /^(failed|error|cancelled)$/i.test(status)) {
          error = pickString(job, ['error', 'message']) || error
        }
      } catch {
        // older studio builds / unit mocks may not implement song_job_get
      }
    }
    return { songId, status, error }
  }

  /** 当 YuE2 Studio song_export 仅返回异步任务 { id } 时，优先通过 song_export_get(export_id) 精确查询，失败回退目录扫描 */
  private async waitForExportedWav(
    outDir: string,
    beforeSnapshot: Map<string, number>,
    title: string,
    maxWaitMs = 45_000,
    exportId?: string
  ): Promise<string | undefined> {
    if (exportId) {
      const pollDeadline = Date.now() + Math.min(maxWaitMs, 45_000)
      while (Date.now() < pollDeadline) {
        try {
          const st = await this.callYue2Mcp('song_export_get', { export_id: exportId }, 15_000)
          const donePath = pickString(st, ['path', 'wav_path', 'output_path', 'file_path', 'file'])
          if (donePath && isFileSafe(donePath)) return donePath
          const status = (pickString(st, ['status', 'stage']) ?? '').toLowerCase()
          if (status === 'failed' || status === 'error' || status === 'cancelled') break
        } catch {
          break
        }
        await new Promise<void>((r) => setTimeout(r, 400))
      }
    }
    const start = Date.now()
    const deadline = start + maxWaitMs
    const titleLower = title.trim().toLowerCase()
    const titlePrefix = titleLower.slice(0, 12)
    while (Date.now() < deadline) {
      try {
        const entries = readdirSync(outDir)
        const candidates: Array<{ fullPath: string; mtimeMs: number; size: number; score: number }> = []
        let exactExisting: string | undefined
        for (const name of entries) {
          if (!/\.wav$/i.test(name)) continue
          const fullPath = join(outDir, name)
          const st = statSync(fullPath)
          if (!st.isFile() || st.size <= 44) continue
          const baseLower = name.replace(/\.wav$/i, '').trim().toLowerCase()
          if (titleLower && baseLower === titleLower) exactExisting = fullPath
          const prevMtime = beforeSnapshot.get(name)
          const isNewOrUpdated = prevMtime === undefined || st.mtimeMs > prevMtime
          if (!isNewOrUpdated) continue
          const score = titlePrefix && name.toLowerCase().includes(titlePrefix) ? 2 : 1
          candidates.push({ fullPath, mtimeMs: st.mtimeMs, size: st.size, score })
        }
        if (candidates.length > 0) {
          candidates.sort((a, b) => b.score - a.score || b.mtimeMs - a.mtimeMs)
          return candidates[0].fullPath
        }
        // YuE2 Studio skips overwriting an already-existing same-named WAV in folder
        if (exactExisting && Date.now() - start >= 2_500) {
          return exactExisting
        }
      } catch {
        // ignore transient dir read errors
      }
      await new Promise<void>((r) => setTimeout(r, 400))
    }
    return undefined
  }

  async enginePause(): Promise<Record<string, unknown>> {
    return this.callYue2Mcp('engine_pause', {}, 15_000)
  }

  async engineResume(): Promise<Record<string, unknown>> {
    await this.ensureStudioRunning({ resumeLocalEngine: false })
    const res = await this.callYue2Mcp('engine_resume', {}, 30_000)
    await this.waitForMusicPairReady(15_000)
    return res
  }

  /** 卸载空闲 ACE/MiniMax/AudioCpp 切模显存（自动回查活跃 pair 以满足 music_source 必填契约） */
  async unloadMusicPair(musicSource?: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = this.resolveConfig()
    if (res.isolated) {
      return { ok: true, isolated: true, unloaded: false }
    }
    const target = await this.resolveUnloadTarget(musicSource)
    if (!target) {
      return { ok: true, unloaded: false, reason: 'no_active_pair' }
    }
    return this.callYue2Mcp('music_pair_unload', { music_source: target }, 15_000)
  }

  /** 枚举五档引擎预设与本机 YuE2 Studio v6.0.0 多引擎就绪状态（隔离/未配置时零探测） */
  async listMusicEngines(): Promise<MusicEnginesCatalogSnapshot> {
    const res = this.resolveConfig()
    if (res.isolated || (!res.config.installDir && res.configSource === 'none')) {
      return {
        ok: true,
        online: false,
        isolated: res.isolated,
        activePair: null,
        presets: buildStaticPresetSnapshots([], false),
        profiles: []
      }
    }

    const yue2Installed = Boolean(res.config.installDir && isFileSafe(resolveYue2ExecutablePath(res.config.installDir)))
    let online = false
    let activePair: Record<string, unknown> | null = null
    const profiles: MusicEngineRecipeProfile[] = []

    const tryProbe = async (tool: string, args: Record<string, unknown> = {}) => {
      try {
        const out = await this.callYue2Mcp(tool, args, 8_000)
        online = true
        return out
      } catch {
        return null
      }
    }

    const [recipesRaw, pairRaw, aceRaw, mmRaw] = await Promise.all([
      tryProbe('music_recipe_list'),
      tryProbe('music_pair_status'),
      tryProbe('ace_music_profiles'),
      tryProbe('minimax_music_profiles')
    ])

    if (pairRaw) activePair = pairRaw

    const pushProfiles = (arr: unknown, family: string, engine: string) => {
      if (!Array.isArray(arr)) return
      for (const entry of arr) {
        if (!entry || typeof entry !== 'object') continue
        const norm = normalizeProfileEntry(entry as Record<string, unknown>, family, engine)
        if (!norm) continue
        if (!profiles.some((p) => p.engine === norm.engine && p.model === norm.model)) {
          profiles.push(norm)
        }
      }
    }

    if (recipesRaw) pushProfiles(recipesRaw.profiles, 'ace_music', 'acemusic-cpp')
    if (aceRaw) pushProfiles(aceRaw.profiles, 'acestep', 'acestep-cpp')
    if (mmRaw) pushProfiles(mmRaw.profiles, 'minimax', 'minimaxmusic-cpp')

    const qwenSt = this.getQwenAlignerClient().getStatus()
    profiles.push({
      engine: QWEN3_FORCED_ALIGNER_SPEC.engine,
      model: QWEN3_FORCED_ALIGNER_SPEC.id,
      family: QWEN3_FORCED_ALIGNER_SPEC.family,
      title: QWEN3_FORCED_ALIGNER_SPEC.title,
      variant: 'q8_0',
      ready: qwenSt.ready,
      installable: true,
      missingBytes: qwenSt.missingBytes,
      supportsAbc: false,
      supportsLyrics: true,
      supportsAdapters: false,
      licenseUrl: QWEN3_FORCED_ALIGNER_SPEC.licenseUrl
    })

    return {
      ok: true,
      online,
      isolated: false,
      activePair,
      presets: buildStaticPresetSnapshots(profiles, yue2Installed),
      profiles
    }
  }

  /** 按需委托 YuE2 Studio 或 DirectCut 内置下载器安装目标音乐/对齐模型配方（强门禁：confirmInstall !== true 绝不启动下载） */
  async installMusicRecipe(req: MusicInstallRecipeRequest): Promise<MusicInstallRecipeResult> {
    const engine = (req.recipeEngine || 'acemusic-cpp').trim()
    const model = (req.recipeModel || 'acemusic-flash-bf16').trim()
    const res = this.resolveConfig()
    if (res.isolated) {
      return {
        ok: true,
        status: req.confirmInstall ? 'ERROR' : 'PENDING_USER_CONFIRMATION',
        engine,
        model,
        message: 'Music studio is isolated (DIRECTCUT_YUE2_CONFIG_PATH=none).'
      }
    }

    if (engine === QWEN3_FORCED_ALIGNER_SPEC.engine || model === QWEN3_FORCED_ALIGNER_SPEC.id) {
      const qwenClient = this.getQwenAlignerClient()
      const dl = await qwenClient.downloadModel({ confirmInstall: req.confirmInstall === true })
      const missingGb = Number((dl.missingBytes / 1e9).toFixed(2))
      return {
        ok: dl.ok,
        status:
          dl.status === 'INSTALLED'
            ? 'INSTALL_STARTED'
            : dl.status === 'ALREADY_READY'
              ? 'ALREADY_READY'
              : dl.status === 'PENDING_USER_CONFIRMATION'
                ? 'PENDING_USER_CONFIRMATION'
                : 'ERROR',
        engine: QWEN3_FORCED_ALIGNER_SPEC.engine,
        model: QWEN3_FORCED_ALIGNER_SPEC.id,
        missingBytes: dl.missingBytes,
        missingGb,
        licenseUrl: dl.licenseUrl,
        message: dl.message,
        raw: { modelPath: dl.modelPath, sha256: dl.sha256, url: dl.url, downloadStatus: dl.status },
        ...(dl.error ? { error: dl.error } : {})
      }
    }

    const catalog = await this.listMusicEngines()
    const matched = catalog.profiles.find((p) => p.engine === engine && p.model === model)
    const missingBytes = matched?.missingBytes
    const missingGb = typeof missingBytes === 'number' ? Number((missingBytes / 1e9).toFixed(2)) : undefined
    const licenseUrl =
      matched?.licenseUrl ||
      (engine === 'acemusic-cpp' || engine === 'hotstep'
        ? 'https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE'
        : undefined)

    if (matched?.ready) {
      return {
        ok: true,
        status: 'ALREADY_READY',
        engine,
        model,
        missingBytes: 0,
        missingGb: 0,
        licenseUrl,
        message: `${engine}/${model} is already installed and ready.`
      }
    }

    if (req.confirmInstall !== true) {
      const sizeHint = missingGb !== undefined ? ` (~${missingGb} GB)` : ''
      return {
        ok: true,
        status: 'PENDING_USER_CONFIRMATION',
        engine,
        model,
        missingBytes,
        missingGb,
        licenseUrl,
        message: `Confirm download of ${engine}/${model}${sizeHint} and accept its model license by retrying with confirm_install=true.`
      }
    }

    await this.ensureStudioRunning({ resumeLocalEngine: false })
    try {
      const raw = await this.callYue2Mcp('music_recipe_install', { engine, model }, 65_000)
      return {
        ok: true,
        status: 'INSTALL_STARTED',
        engine,
        model,
        missingBytes,
        missingGb,
        licenseUrl,
        message: `Started installing ${engine}/${model} via YuE2 Studio.`,
        raw
      }
    } catch (err) {
      return {
        ok: false,
        status: 'ERROR',
        engine,
        model,
        missingBytes,
        missingGb,
        licenseUrl,
        message: err instanceof Error ? err.message : String(err),
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  private resolveAceFlashModel(backend: AceFlashBackend, variant?: AceFlashVariant): string {
    const v = (variant || (backend === 'hotstep' ? 'q8_0' : 'bf16')).toLowerCase()
    if (backend === 'acemusic-cpp') {
      if (v === 'q8_0' || v === 'q6_k' || v === 'bf16') return `acemusic-flash-${v}`
      return 'acemusic-flash-bf16'
    }
    if (backend === 'hotstep') {
      if (v === 'q4_k_m' || v === 'q8_0' || v === 'bf16') return `hotstep-flash-${v}`
      return 'hotstep-flash-q8_0'
    }
    if (v === 'q4_0' || v === 'q8_0' || v === 'f16') return `ace_music_${v}`
    return 'ace_music_q8_0'
  }

  private buildAceMusicSource(backend: AceFlashBackend, variant?: AceFlashVariant): Record<string, unknown> {
    const model = this.resolveAceFlashModel(backend, variant)
    if (backend === 'audio.cpp') return { kind: 'audio_cpp', model }
    return { kind: 'native', engine: backend, model }
  }

  private normalizeMusicSource(raw?: Record<string, unknown>): Record<string, unknown> | undefined {
    if (!raw) return undefined
    // v2.7.0: YuE2 Studio 托管的 YuE2 本尊契约恒为 { kind: "local" }，拦截误传 native/yue2-cpp 导致回退
    if (raw.kind === 'native' && String(raw.engine ?? '').toLowerCase() === 'yue2-cpp') {
      return { kind: 'local' }
    }
    return raw
  }

  private async waitForMusicPairReady(maxWaitMs = 45_000): Promise<void> {
    const deadline = Date.now() + maxWaitMs
    while (Date.now() < deadline) {
      let st: Record<string, unknown>
      try {
        st = await this.callYue2Mcp('music_pair_status', {}, 5_000)
      } catch {
        return
      }
      const stage = (pickString(st, ['stage', 'state', 'status']) || '').toLowerCase()
      // Only terminal stages are safe; any transitional stage (e.g. checking_files, switching,
      // loading, starting, unloading, preparing, busy) must finish before song_create.
      if (!stage || TERMINAL_PAIR_STAGES.has(stage)) {
        return
      }
      await new Promise<void>((r) => setTimeout(r, this.pollIntervalMs))
    }
  }

  private async trySelectPair(musicSource: Record<string, unknown>, strict = false): Promise<void> {
    const normalized = this.normalizeMusicSource(musicSource) ?? musicSource
    const selectBackoff = this.retryBackoffMs.slice(0, 2)
    for (let attempt = 0; attempt <= selectBackoff.length; attempt += 1) {
      try {
        await this.callYue2Mcp('music_pair_select', { music_source: normalized }, 30_000)
        await this.waitForMusicPairReady(45_000)
        return
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (TRANSIENT_BUSY_RE.test(msg) && attempt < selectBackoff.length) {
          await this.waitForMusicPairReady(30_000)
          await new Promise<void>((r) => setTimeout(r, selectBackoff[attempt]))
          continue
        }
        if (strict) {
          throw new Error(`Failed to select music source ${JSON.stringify(normalized)}: ${msg}`)
        }
        // older YuE2 Studio versions may not implement music_pair_select
        return
      }
    }
  }

  private async callSongCreateWithRetry(
    args: Record<string, unknown>,
    timeoutMs = 65_000
  ): Promise<Record<string, unknown>> {
    const backoffMs = this.retryBackoffMs
    let lastErr: unknown
    for (let attempt = 0; attempt <= backoffMs.length; attempt += 1) {
      try {
        const res = await this.callYue2Mcp('song_create', args, timeoutMs)
        const status = (pickString(res, ['status', 'phase']) || '').toLowerCase()
        const errMsg = pickString(res, ['message', 'error', 'detail']) || ''
        if (status === 'failed' && (TRANSIENT_BUSY_RE.test(errMsg) || ENGINE_PAUSED_RE.test(errMsg))) {
          if (attempt < backoffMs.length) {
            if (ENGINE_PAUSED_RE.test(errMsg)) {
              await this.ensureStudioRunning({ resumeLocalEngine: true })
            }
            await this.waitForMusicPairReady(30_000)
            await new Promise<void>((r) => setTimeout(r, backoffMs[attempt]))
            continue
          }
          throw new Error(formatYue2ToolError('song_create', res))
        }
        return res
      } catch (err) {
        lastErr = err
        const msg = err instanceof Error ? err.message : String(err)
        const isPaused = ENGINE_PAUSED_RE.test(msg)
        const isBusy = TRANSIENT_BUSY_RE.test(msg)
        if ((!isBusy && !isPaused) || attempt >= backoffMs.length) {
          throw err
        }
        if (isPaused) {
          await this.ensureStudioRunning({ resumeLocalEngine: true })
        }
        await this.waitForMusicPairReady(30_000)
        await new Promise<void>((r) => setTimeout(r, backoffMs[attempt]))
      }
    }
    throw lastErr
  }

  private async resolveUnloadTarget(musicSource?: Record<string, unknown>): Promise<Record<string, unknown> | null> {
    if (musicSource && typeof musicSource === 'object' && !Array.isArray(musicSource)) {
      if (musicSource.kind === 'local') return null
      return musicSource
    }
    try {
      const st = await this.callYue2Mcp('music_pair_status', {}, 10_000)
      const active = st.active
      if (active && typeof active === 'object' && !Array.isArray(active)) {
        const activeObj = active as Record<string, unknown>
        if (activeObj.kind !== 'local') return activeObj
      }
    } catch {
      // ignore if older studio does not expose music_pair_status
    }
    return null
  }

  private async tryUnloadPair(musicSource?: Record<string, unknown>): Promise<boolean> {
    try {
      const target = await this.resolveUnloadTarget(musicSource)
      if (!target) return false
      await this.callYue2Mcp('music_pair_unload', { music_source: target }, 15_000)
      await this.waitForMusicPairReady(15_000)
      return true
    } catch {
      return false
    }
  }

  private async tryCheckAndFixAbc(rawAbc: string, instrumental: boolean): Promise<string> {
    let abc = rawAbc.trim()
    if (!abc) return abc
    try {
      const checked = await this.callYue2Mcp('score_check', { abc }, 15_000)
      const problem =
        checked.problem && typeof checked.problem === 'object' && !Array.isArray(checked.problem)
          ? (checked.problem as Record<string, unknown>)
          : null
      const code = problem && typeof problem.code === 'string' ? problem.code : undefined
      if (
        problem &&
        problem.fixable !== false &&
        (code === 'header_missing' || code === 'stray_colons')
      ) {
        const fixed = await this.callYue2Mcp('score_fix', { abc, code }, 20_000)
        const fixedAbc = pickString(fixed, ['abc', 'fixed_abc', 'score'])
        if (fixedAbc) abc = fixedAbc.trim()
      }
    } catch {
      // proceed with local pure-TS validation
    }
    try {
      inspectAbc(abc)
      if (instrumental) {
        const conv = instrumentalizeAbc(abc, { overlap: 'vocal', keepChords: true })
        if (conv.abc) abc = conv.abc
      }
    } catch {
      // preserve best-effort score for YuE2 server-side handling
    }
    return abc
  }

  /** 独立写谱（不渲染音频） */
  async composeScore(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    await this.ensureStudioRunning({ resumeLocalEngine: true })
    const started = await this.callYue2Mcp('score_compose', args, 65_000)
    const jobId = pickString(started, ['job_id', 'jobId'])
    if (jobId) {
      const waited = await this.waitForJob({ jobId }, 300_000)
      return { ...started, ...waited }
    }
    return started
  }

  /** SheetSage2 录音扒谱转 ABC */
  async transcribeScore(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    await this.ensureStudioRunning({ resumeLocalEngine: false })
    const started = await this.callYue2Mcp('score_transcribe', args, 65_000)
    const jobId = pickString(started, ['job_id', 'jobId'])
    if (jobId) {
      const waited = await this.waitForJob({ jobId }, 300_000)
      return { ...started, ...waited }
    }
    return started
  }

  /** Apollo 高频修复 */
  async restoreAudio(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    await this.ensureStudioRunning({ resumeLocalEngine: false })
    const started = await this.callYue2Mcp('restore_start', args, 65_000)
    const jobId = pickString(started, ['job_id', 'jobId'])
    if (jobId) {
      const waited = await this.waitForJob({ jobId }, 300_000)
      return { ...started, ...waited }
    }
    return started
  }

  /** 原创词曲 / 纯音乐生成（支持五档场景预设与 ACE 写谱 → YuE2 演唱渲染组合流）并导出 48kHz -14 LUFS WAV */
  async createSong(req: MusicCreateSongRequest): Promise<MusicCreateSongResult> {
    const cfg = this.resolveConfig().config
    const preset: MusicEnginePresetId = req.enginePreset ?? 'yue2'
    const shouldAutoPause = req.autoPauseVram !== undefined ? req.autoPauseVram : cfg.autoPauseVram
    const sampleRate = req.sampleRate === 44100 || req.sampleRate === 48000 ? req.sampleRate : 48000
    const bitDepth: 16 | 24 = req.bitDepth === 24 ? 24 : 16
    const targetLufs = typeof req.targetLufs === 'number' && Number.isFinite(req.targetLufs) ? req.targetLufs : -14
    const ceilingDbtp = typeof req.ceilingDbtp === 'number' && Number.isFinite(req.ceilingDbtp) ? req.ceilingDbtp : -1
    const instrumental = Boolean(req.instrumental || req.styleSpec?.instrumental)
    const loopDepth =
      typeof req.loopDepth === 'number' && Number.isFinite(req.loopDepth)
        ? Math.max(1, Math.min(3, Math.round(req.loopDepth)))
        : preset === 'ace_flash' || preset === 'ace_compose_yue2_render'
          ? 3
          : undefined

    let finalStyle = (req.style || '').trim()
    let compiledEmptyLyrics = ''
    if (!finalStyle) {
      const compiled = compileMusicStyle({
        ...(req.styleSpec ?? {}),
        instrumental,
        abc: req.abc || req.styleSpec?.abc
      })
      finalStyle = compiled.style
      compiledEmptyLyrics = compiled.emptyLyricsTemplate
    } else if (instrumental) {
      if (!/^instrumental,/i.test(finalStyle)) finalStyle = `Instrumental, ${finalStyle}`
      if (!/no vocals/i.test(finalStyle)) finalStyle = `${finalStyle}, no vocals, no singing, no choir, no spoken words.`
    }

    const finalLyrics =
      req.lyrics !== undefined && req.lyrics.trim().length > 0
        ? req.lyrics
        : instrumental
          ? compiledEmptyLyrics || '[Intro]\n\n[Verse]\n\n[Bridge]\n\n[Outro]\n'
          : ''

    // YuE2 Studio v6 requires the local engine not to be paused before ANY song_create
    // (including acemusic-cpp / hotstep), so resume and wait for pair readiness up front.
    await this.ensureStudioRunning({ resumeLocalEngine: true })

    const title = req.title?.trim() || (instrumental ? 'DirectCut Instrumental' : 'DirectCut Song')

    // Special ACE-Step 1.5 non-render planning / understanding modes
    if (preset === 'acestep_1_5' && (req.acestepMode === 'plan' || req.acestepMode === 'understand')) {
      const tool = req.acestepMode === 'plan' ? 'ace_plan' : 'ace_understand'
      const toolArgs: Record<string, unknown> =
        req.acestepMode === 'plan'
          ? { style: finalStyle, lyrics: finalLyrics, duration_seconds: req.durationSec ?? 60 }
          : { song_id: req.songId || '' }
      const planResult = await this.callYue2Mcp(tool, toolArgs, 120_000)
      const autoUnloadedPair = shouldAutoPause ? await this.tryUnloadPair() : false
      return {
        ok: true,
        title,
        style: finalStyle,
        lyrics: finalLyrics,
        sampleRate,
        bitDepth,
        targetLufs,
        autoPausedVram: false,
        autoUnloadedPair,
        enginePreset: preset,
        pipelineStages: [`acestep_${req.acestepMode}`],
        planResult
      }
    }

    const pipelineStages: string[] = []
    let activeAbc = req.abc?.trim() || ''
    let composedAbc: string | undefined
    let autoUnloadedPair = false
    let musicSourceUsed: Record<string, unknown> = req.musicSource ?? { kind: 'local' }

    // 1) Ceiling Combo: ACE Music V1 Flash writes ABC score -> verify/fix/instrumentalize -> unload -> YuE2 renders clean audio
    if (preset === 'ace_compose_yue2_render') {
      const aceBackend: AceFlashBackend = req.aceBackend ?? 'acemusic-cpp'
      const aceSource = req.musicSource ?? this.buildAceMusicSource(aceBackend, req.aceVariant)
      if (!activeAbc) {
        pipelineStages.push('ace_compose')
        await this.trySelectPair(aceSource)
        const composeParams: Record<string, unknown> = { generate_score: true }
        if (aceBackend === 'hotstep' && loopDepth) composeParams.depth = loopDepth
        if (aceBackend === 'acemusic-cpp') {
          composeParams.stream = false
          if (req.samplerMode) composeParams.sampler_mode = req.samplerMode
          if (typeof req.steps === 'number') composeParams.steps = req.steps
          if (req.redo) composeParams.redo = req.redo
          if (typeof req.styleSpec?.bpm === 'number') composeParams.bpm = Math.round(req.styleSpec.bpm)
          if (req.keyscale) composeParams.keyscale = req.keyscale
          if (req.timesignature) composeParams.timesignature = req.timesignature
        }
        const aceCreated = await this.callSongCreateWithRetry(
          {
            title: `${title} (ACE Draft Score)`,
            style: finalStyle,
            lyrics: finalLyrics,
            music_source: aceSource,
            parameters: composeParams,
            ...(typeof req.durationSec === 'number' ? { duration_seconds: req.durationSec } : {}),
            ...(typeof req.seed === 'number' && Number.isFinite(req.seed) ? { seed: req.seed } : {})
          },
          65_000
        )
        const aceJobId = pickString(aceCreated, ['job_id', 'jobId', 'id'])
        let aceSongId = pickString(aceCreated, ['song_id', 'songId'])
        let rawAbc = pickString(aceCreated, ['abc', 'score', 'abc_score'])
        if (aceJobId) {
          const aceWaited = await this.waitForJob({ jobId: aceJobId, until: 'song_jobs' }, 600_000)
          const outcome = await this.resolveSongJobOutcome(aceJobId, aceWaited)
          aceSongId = outcome.songId || aceSongId
          rawAbc = rawAbc || pickString(aceWaited, ['abc', 'score', 'abc_score'])
        }
        if (!rawAbc && aceSongId) {
          try {
            const detail = await this.callYue2Mcp('library_song_get', { song_id: aceSongId, response_format: 'detailed' }, 20_000)
            const gs =
              detail.generation_settings && typeof detail.generation_settings === 'object' && !Array.isArray(detail.generation_settings)
                ? (detail.generation_settings as Record<string, unknown>)
                : undefined
            rawAbc = pickString(detail, ['abc', 'score', 'abc_score']) || pickString(gs, ['abc', 'score', 'abc_score'])
          } catch {
            // fallback below
          }
        }
        if (rawAbc) {
          activeAbc = rawAbc
        }
      }

      if (activeAbc) {
        pipelineStages.push('abc_verify')
        activeAbc = await this.tryCheckAndFixAbc(activeAbc, instrumental)
        composedAbc = activeAbc
      }

      pipelineStages.push('pair_unload')
      autoUnloadedPair = await this.tryUnloadPair(aceSource)
      musicSourceUsed = { kind: 'local' }
      const allowFallback = req.allowFallback === true
      if (!activeAbc && !allowFallback) {
        throw new Error('ACE Music V1 Flash returned an empty ABC score. Pass allowFallback:true to continue without ABC or supply abc explicitly.')
      }
      await this.ensureStudioRunning({ resumeLocalEngine: true })
      await this.trySelectPair(musicSourceUsed, !allowFallback)
      pipelineStages.push('yue2_render')
    } else if (preset === 'ace_flash') {
      const aceBackend: AceFlashBackend = req.aceBackend ?? 'hotstep'
      musicSourceUsed = req.musicSource ?? this.buildAceMusicSource(aceBackend, req.aceVariant)
      await this.trySelectPair(musicSourceUsed)
      pipelineStages.push('ace_flash_render')
    } else if (preset === 'minimax_music3') {
      musicSourceUsed = req.musicSource ?? {
        kind: 'native',
        engine: 'minimaxmusic-cpp',
        model: 'default'
      }
      await this.trySelectPair(musicSourceUsed)
      pipelineStages.push('minimax_render')
    } else if (preset === 'acestep_1_5') {
      musicSourceUsed = req.musicSource ?? {
        kind: 'native',
        engine: 'acestep-cpp',
        model: 'balanced'
      }
      await this.trySelectPair(musicSourceUsed)
      pipelineStages.push('acestep_render')
    } else {
      musicSourceUsed = req.musicSource ?? { kind: 'local' }
      await this.trySelectPair(musicSourceUsed, false)
      pipelineStages.push('yue2_render')
    }

    const createArgs: Record<string, unknown> = {
      title,
      style: finalStyle,
      lyrics: finalLyrics,
      music_source: musicSourceUsed
    }

    if (preset === 'ace_flash') {
      const aceBackend: AceFlashBackend = req.aceBackend ?? 'hotstep'
      const params: Record<string, unknown> = { generate_score: true }
      if (aceBackend === 'hotstep') {
        params.depth = loopDepth ?? 3
        if (req.samplerMode) params.sampler_mode = req.samplerMode
        if (typeof req.steps === 'number') params.steps = req.steps
        if (req.redo) params.redo = req.redo
      } else if (aceBackend === 'acemusic-cpp') {
        params.stream = false
        params.sampler_mode = req.samplerMode ?? 'ab3'
        if (typeof req.steps === 'number') params.steps = req.steps
        if (req.redo) params.redo = req.redo
        if (typeof req.styleSpec?.bpm === 'number') params.bpm = Math.round(req.styleSpec.bpm)
        if (req.keyscale) params.keyscale = req.keyscale
        if (req.timesignature) params.timesignature = req.timesignature
      }
      createArgs.parameters = params
    }

    if (preset === 'minimax_music3' && typeof req.synthBatchSize === 'number' && Number.isFinite(req.synthBatchSize)) {
      createArgs.synth_batch_size = Math.max(1, Math.min(4, Math.round(req.synthBatchSize)))
    }

    if (activeAbc) {
      createArgs.abc = activeAbc
    } else if (req.harmony !== false && (preset === 'yue2' || preset === 'ace_compose_yue2_render')) {
      const h = req.harmony ?? {}
      createArgs.harmony = {
        strength: h.strength ?? DEFAULT_YUE2_HARMONY.strength,
        follow_lyrics: h.follow_lyrics ?? DEFAULT_YUE2_HARMONY.follow_lyrics,
        section_strength: h.section_strength ?? DEFAULT_YUE2_HARMONY.section_strength,
        outside_bonus: h.outside_bonus ?? DEFAULT_YUE2_HARMONY.outside_bonus
      }
    }
    if (req.abcContinue) createArgs.abc_continue = req.abcContinue
    if (req.cot) createArgs.cot = req.cot
    if (req.lora) {
      const adapter: Record<string, unknown> = { id: req.lora }
      if (typeof req.loraStrength === 'number' && Number.isFinite(req.loraStrength)) {
        adapter.scales = { ar: req.loraStrength, nar: req.loraStrength }
      }
      createArgs.adapters = [adapter]
    }
    if (typeof req.durationSec === 'number' && Number.isFinite(req.durationSec) && req.durationSec > 0) {
      createArgs.duration_seconds = req.durationSec
    }
    if (typeof req.seed === 'number' && Number.isFinite(req.seed)) createArgs.seed = req.seed

    const created = await this.callSongCreateWithRetry(createArgs, 65_000)
    const jobId = pickString(created, ['job_id', 'jobId', 'id'])
    let songId = pickString(created, ['song_id', 'songId'])

    if (jobId) {
      const waited = await this.waitForJob({ jobId, until: 'song_jobs' }, 600_000)
      const outcome = await this.resolveSongJobOutcome(jobId, waited)
      songId = outcome.songId || songId
      if (typeof outcome.status === 'string' && /^(failed|error|cancelled)$/i.test(outcome.status)) {
        return {
          ok: false,
          jobId,
          songId,
          title,
          style: finalStyle,
          lyrics: finalLyrics,
          sampleRate,
          bitDepth,
          targetLufs,
          autoPausedVram: false,
          autoUnloadedPair,
          enginePreset: preset,
          musicSourceUsed,
          composedAbc,
          pipelineStages,
          loopDepth,
          error: outcome.error || `Song creation ${outcome.status}`
        }
      }
    }

    if (!songId) {
      return {
        ok: false,
        jobId,
        title,
        style: finalStyle,
        lyrics: finalLyrics,
        sampleRate,
        bitDepth,
        targetLufs,
        autoPausedVram: false,
        autoUnloadedPair,
        enginePreset: preset,
        musicSourceUsed,
        composedAbc,
        pipelineStages,
        loopDepth,
        error: 'YuE2 song_create did not return a song_id'
      }
    }

    const outDir = req.outputDir
      ? resolve(req.outputDir)
      : join(tmpdir(), 'directcut-yue2-exports')
    mkdirSync(outDir, { recursive: true })

    const beforeExportSnapshot = new Map<string, number>()
    try {
      for (const name of readdirSync(outDir)) {
        if (!/\.wav$/i.test(name)) continue
        try {
          beforeExportSnapshot.set(name, statSync(join(outDir, name)).mtimeMs)
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }

    const exported = await this.callYue2Mcp(
      'song_export',
      {
        song_id: songId,
        folder: outDir,
        format: 'wav',
        bit_depth: String(bitDepth),
        sample_rate: sampleRate,
        loudness: {
          target_lufs: targetLufs,
          ceiling_dbtp: ceilingDbtp
        }
      },
      120_000
    )

    let wavPath = pickString(exported, ['path', 'wav_path', 'output_path', 'file_path', 'file'])
    const exportId = pickString(exported, ['export_id', 'id'])
    if (!wavPath && exportId) {
      wavPath = await this.waitForExportedWav(outDir, beforeExportSnapshot, title, 45_000, exportId)
    }
    let autoPausedVram = false
    if (shouldAutoPause) {
      if (preset === 'yue2' || preset === 'ace_compose_yue2_render') {
        try {
          await this.enginePause()
          autoPausedVram = true
        } catch {
          // non-fatal best-effort VRAM release
        }
      } else {
        autoUnloadedPair = (await this.tryUnloadPair(musicSourceUsed)) || autoUnloadedPair
      }
    }

    return {
      ok: true,
      jobId,
      songId,
      title,
      style: finalStyle,
      lyrics: finalLyrics,
      wavPath,
      sampleRate,
      bitDepth,
      targetLufs,
      autoPausedVram,
      autoUnloadedPair,
      enginePreset: preset,
      musicSourceUsed,
      composedAbc,
      pipelineStages,
      loopDepth,
      rawExport: exported
    }
  }

  /** 解析 FFmpeg 可执行路径 */
  getFfmpegBin(): string {
    const custom = this.resolveFfmpegPathFn?.()
    if (custom && isFileSafe(custom)) return custom
    const envFfmpeg = this.env.DIRECTCUT_FFMPEG?.trim()
    if (envFfmpeg) return envFfmpeg
    return 'ffmpeg'
  }

  /** 分离音轨：支持 bsroformer（零鼓点纯净干声+浮点相减伴奏）与 htdemucs_6stems（6 轨分离） */
  async separateStemsLocal(
    inputPath: string,
    opts?: {
      engine?: MusicStemEngine | 'auto'
      outputDir?: string
      autoPauseVram?: boolean
    }
  ): Promise<MusicStemSplitResult> {
    const cfgRes = this.resolveConfig()
    const cfg = cfgRes.config
    const shouldAutoPause = opts?.autoPauseVram !== undefined ? opts.autoPauseVram : cfg.autoPauseVram
    const resolvedInput = resolve(inputPath)
    if (!isFileSafe(resolvedInput)) {
      return {
        ok: false,
        engine: opts?.engine ?? 'auto',
        inputPath: resolvedInput,
        outputDir: opts?.outputDir ? resolve(opts.outputDir) : '',
        stems: [],
        autoPausedVram: false,
        error: `Input audio file not found: ${resolvedInput}`
      }
    }

    const bs = resolveBsroformerPaths(cfg.installDir)
    const ht = resolveHtdemucsModelPath(cfg.installDir)
    let engine: MusicStemEngine
    if (opts?.engine === 'bsroformer') engine = 'bsroformer'
    else if (opts?.engine === 'htdemucs_6stems') engine = 'htdemucs_6stems'
    else if (bs.ready) engine = 'bsroformer'
    else if (ht.ready) engine = 'htdemucs_6stems'
    else {
      return {
        ok: false,
        engine: 'auto',
        inputPath: resolvedInput,
        outputDir: opts?.outputDir ? resolve(opts.outputDir) : '',
        stems: [],
        autoPausedVram: false,
        error: 'Neither BS-RoFormer nor HT-Demucs 6-stem YuE2 backend is ready.'
      }
    }

    const baseName = sanitizeFileSegment(basename(resolvedInput, extname(resolvedInput)), 'audio')
    const outDir = opts?.outputDir
      ? resolve(opts.outputDir)
      : join(tmpdir(), `directcut-stems-${baseName}-${Date.now()}`)
    mkdirSync(outDir, { recursive: true })
    const ffmpeg = this.getFfmpegBin()

    if (engine === 'bsroformer') {
      if (!bs.ready) {
        return {
          ok: false,
          engine,
          inputPath: resolvedInput,
          outputDir: outDir,
          stems: [],
          autoPausedVram: false,
          error: 'BS-RoFormer CLI or voc_fv6-Q8_0.gguf model is missing under configured YuE2 installDir.'
        }
      }
      const mix44 = join(outDir, `${baseName}_mix_44k.wav`)
      const vocal44 = join(outDir, `${baseName}_vocals_44k.wav`)
      const vocal48 = join(outDir, `${baseName}_vocals.wav`)
      const inst48 = join(outDir, `${baseName}_instrumental.wav`)

      // 1. FFmpeg 转 44100 Hz stereo PCM16
      await execFileAsync(
        ffmpeg,
        ['-y', '-i', resolvedInput, '-ar', '44100', '-ac', '2', '-c:a', 'pcm_s16le', mix44],
        { windowsHide: true }
      )
      // 2. bs_roformer-cli 推理抽干声
      await execFileAsync(
        bs.cliPath,
        [bs.modelPath, mix44, vocal44],
        { windowsHide: true }
      )
      // 3. 浮点域精确相减得 48kHz 伴奏，并同步导出 48kHz PCM16 干声
      await execFileAsync(
        ffmpeg,
        [
          '-y',
          '-i',
          mix44,
          '-i',
          vocal44,
          '-filter_complex',
          '[0:a][1:a]amerge=inputs=2,pan=stereo|c0=c0-c2|c1=c1-c3,aresample=48000',
          '-c:a',
          'pcm_s16le',
          inst48
        ],
        { windowsHide: true }
      )
      await execFileAsync(
        ffmpeg,
        ['-y', '-i', vocal44, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', vocal48],
        { windowsHide: true }
      )

      const stems: MusicStemFileItem[] = [
        { name: 'vocals', path: vocal48, sampleRate: 48000 },
        { name: 'instrumental', path: inst48, sampleRate: 48000 }
      ]
      return {
        ok: true,
        engine,
        inputPath: resolvedInput,
        outputDir: outDir,
        stems,
        vocalPath: vocal48,
        instrumentalPath: inst48,
        autoPausedVram: false
      }
    }

    // engine === 'htdemucs_6stems'
    await this.ensureStudioRunning({ resumeLocalEngine: false })
    const imported = await this.callYue2Mcp('library_import_audio', { path: resolvedInput }, 60_000)
    const songId = pickString(imported, ['song_id', 'songId', 'id'])
    if (!songId) {
      return {
        ok: false,
        engine,
        inputPath: resolvedInput,
        outputDir: outDir,
        stems: [],
        autoPausedVram: false,
        error: 'YuE2 library_import_audio did not return a song_id'
      }
    }

    await this.callYue2Mcp('stems_split', { song_id: songId }, 65_000)
    await this.waitForJob({ until: 'stems' }, 600_000)
    const stemsResp = await this.callYue2Mcp('stems_get', { song_id: songId }, 30_000)

    const rawStemPaths: Record<string, string> = {}
    const stemsField = stemsResp.stems ?? stemsResp.files ?? stemsResp
    if (stemsField && typeof stemsField === 'object' && !Array.isArray(stemsField)) {
      for (const [k, v] of Object.entries(stemsField as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim()) {
          rawStemPaths[k.toLowerCase()] = v.trim()
        } else if (v && typeof v === 'object' && !Array.isArray(v)) {
          const p = pickString(v as Record<string, unknown>, ['path', 'file_path', 'file'])
          if (p) rawStemPaths[k.toLowerCase()] = p
        }
      }
    }

    const expectedNames = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other']
    const stems: MusicStemFileItem[] = []
    for (const stemName of expectedNames) {
      const src = rawStemPaths[stemName]
      if (!src) continue
      const target48 = join(outDir, `${baseName}_${stemName}.wav`)
      if (isFileSafe(src)) {
        try {
          await execFileAsync(
            ffmpeg,
            ['-y', '-i', src, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', target48],
            { windowsHide: true }
          )
          stems.push({ name: stemName, path: target48, sampleRate: 48000 })
        } catch {
          stems.push({ name: stemName, path: src })
        }
      } else {
        stems.push({ name: stemName, path: src })
      }
    }

    let autoPausedVram = false
    if (shouldAutoPause) {
      try {
        await this.enginePause()
        autoPausedVram = true
      } catch {
        // non-fatal best-effort VRAM release
      }
    }

    return {
      ok: stems.length > 0,
      engine,
      inputPath: resolvedInput,
      outputDir: outDir,
      songId,
      stems,
      vocalPath: stems.find((s) => s.name === 'vocals')?.path,
      autoPausedVram,
      ...(stems.length === 0 ? { error: 'YuE2 stems_get returned no stem file paths' } : {})
    }
  }

  /** 按分镜起止时间用 FFmpeg 精确切出 48kHz PCM16 对嘴干声切片 S01_vocal.wav... */
  async sliceVocalsForShots(
    vocalWavPath: string,
    shots: MusicShotSliceInput[],
    outDir?: string
  ): Promise<MusicVocalSliceItem[]> {
    const src = resolve(vocalWavPath)
    if (!isFileSafe(src)) {
      throw new Error(`Vocal WAV not found: ${src}`)
    }
    const dir = outDir ? resolve(outDir) : join(tmpdir(), `directcut-vocal-slices-${Date.now()}`)
    mkdirSync(dir, { recursive: true })
    const ffmpeg = this.getFfmpegBin()
    const out: MusicVocalSliceItem[] = []

    for (let i = 0; i < shots.length; i += 1) {
      const sh = shots[i]
      const startSec = Math.max(0, Number(sh.startSec || 0))
      const endSec = Math.max(startSec + 0.05, Number(sh.endSec || startSec + 1))
      const durationSec = Number((endSec - startSec).toFixed(3))
      const idxStr = String(i + 1).padStart(2, '0')
      const outPath = join(dir, `S${idxStr}_vocal.wav`)
      await execFileAsync(
        ffmpeg,
        [
          '-y',
          '-ss',
          startSec.toFixed(3),
          '-t',
          durationSec.toFixed(3),
          '-i',
          src,
          '-ar',
          '48000',
          '-ac',
          '2',
          '-c:a',
          'pcm_s16le',
          outPath
        ],
        { windowsHide: true }
      )
      out.push({
        shotId: sh.shotId,
        startSec,
        endSec,
        durationSec,
        path: outPath
      })
    }
    return out
  }

  /** 获取绑定当前 YuE2 安装目录与 FFmpeg 的 Qwen3-ForcedAligner 零捆绑客户端 */
  getQwenAlignerClient(): QwenAlignerClient {
    const res = this.resolveConfig()
    return new QwenAlignerClient({
      env: this.env,
      yue2InstallDir: res.isolated ? '' : res.config.installDir,
      ffmpegBin: this.getFfmpegBin(),
      fetchFn: this.fetchFn
    })
  }

  /** 纯本地零 GPU 干声 VAD 能量起音吸附精修（无需 YuE2 在线） */
  async refineLrcWithVocalVad(
    lrcText: string,
    audioPath: string,
    opts: { vadThresholdDb?: number } = {}
  ): Promise<MusicKaraokeAlignResult> {
    const cleanLrc = (lrcText || '').trim()
    const resolvedAudio = audioPath ? resolve(audioPath) : ''
    if (!cleanLrc) {
      return {
        ok: false,
        inputPath: resolvedAudio || undefined,
        providerRequested: 'vad_only',
        providerSwitched: false,
        alignEngineUsed: 'vad_only',
        containsCjk: false,
        lrcText: '',
        cues: [],
        vadApplied: false,
        appliedToCaptions: false,
        error: 'refine_lrc_vad requires non-empty lrc_text.'
      }
    }
    if (!resolvedAudio || !isFileSafe(resolvedAudio)) {
      return {
        ok: false,
        inputPath: resolvedAudio || undefined,
        providerRequested: 'vad_only',
        providerSwitched: false,
        alignEngineUsed: 'vad_only',
        containsCjk: containsCjkText(cleanLrc),
        lrcText: cleanLrc,
        cues: parseEnhancedLrcToCaptions(cleanLrc),
        vadApplied: false,
        appliedToCaptions: false,
        error: `Audio/vocal file not found for VAD refinement: ${audioPath}`
      }
    }
    const envRes = await extractAudioRmsEnvelope(resolvedAudio, {
      stepSec: 0.01,
      ffmpegBin: this.getFfmpegBin()
    })
    const refined = refineEnhancedLrcWithVocalEnvelope(cleanLrc, envRes.rmsDb, {
      stepSec: envRes.stepSec,
      thresholdDb: opts.vadThresholdDb ?? -34
    })
    return {
      ok: true,
      inputPath: resolvedAudio,
      vocalPathUsed: resolvedAudio,
      providerRequested: 'vad_only',
      providerSwitched: false,
      alignEngineUsed: 'vad_only',
      qwenReady: this.getQwenAlignerClient().getStatus().ready,
      containsCjk: containsCjkText(cleanLrc),
      lrcText: refined.refinedLrc,
      cues: refined.cues,
      vadApplied: refined.report.applied,
      vadReport: refined.report,
      appliedToCaptions: false
    }
  }

  /**
   * 卡拉 OK 逐词对齐：
   * - `alignEngine='auto'`（默认）：若本机 Qwen3-ForcedAligner 0.6B + audiocpp_server 就绪且提供了歌词与本地干声/音频，优先原生强制对齐；
   * - 否则回退至 YuE2 Studio `karaoke_make`（含中/日/韩/粤语且当前为 parakeet 时强锁切换 crisperwhisper-turbo）；
   * - 无论上游使用何种引擎，只要 `vadSnap !== false` 且可定位本地干声/音频，默认自动执行 10ms RMS 干声 VAD 起音吸附与跨间奏防漂移精修。
   */
  async alignKaraoke(
    songIdOrPath: string,
    lyricsText = '',
    opts: {
      alignEngine?: MusicAlignEngine
      language?: string
      vocalPath?: string
      vadSnap?: boolean
      vadThresholdDb?: number
    } = {}
  ): Promise<MusicKaraokeAlignResult> {
    const hasCjk = containsCjkText(lyricsText)
    const requestedEngine: MusicAlignEngine = opts.alignEngine || 'auto'
    const shouldVadSnap = opts.vadSnap !== false
    const qwenClient = this.getQwenAlignerClient()
    const qwenStatus = qwenClient.getStatus()
    const targetRaw = songIdOrPath.trim()
    const explicitVocal = opts.vocalPath && isFileSafe(opts.vocalPath) ? resolve(opts.vocalPath) : ''
    const localInputAudio = targetRaw && isFileSafe(targetRaw) ? resolve(targetRaw) : ''
    const qwenAudioCandidate = explicitVocal || localInputAudio

    const attachTaggedTextToCues = (cues: KaraokeCaptionCue[]): KaraokeCaptionCue[] =>
      cues.map((c) => {
        if (c.taggedText) return c
        if (c.words && c.words.length > 0) {
          const tagged = c.words.map((w) => `<${formatLrcStamp(w.start)}>${w.text}`).join('')
          return { ...c, taggedText: tagged }
        }
        return c
      })

    const applyOptionalVadSnap = async (
      lrcText: string,
      vocalCandidate: string
    ): Promise<{ lrcText: string; cues: KaraokeCaptionCue[]; vadApplied: boolean; vadReport?: MusicKaraokeAlignResult['vadReport']; vocalPathUsed?: string }> => {
      if (shouldVadSnap && lrcText.trim() && vocalCandidate && isFileSafe(vocalCandidate)) {
        try {
          const envRes = await extractAudioRmsEnvelope(vocalCandidate, {
            stepSec: 0.01,
            ffmpegBin: this.getFfmpegBin()
          })
          const refined = refineEnhancedLrcWithVocalEnvelope(lrcText, envRes.rmsDb, {
            stepSec: envRes.stepSec,
            thresholdDb: opts.vadThresholdDb ?? -34
          })
          return {
            lrcText: refined.refinedLrc,
            cues: attachTaggedTextToCues(refined.cues),
            vadApplied: refined.report.applied,
            vadReport: refined.report,
            vocalPathUsed: vocalCandidate
          }
        } catch {
          // fallback cleanly to unrefined LRC if envelope decode fails
        }
      }
      return {
        lrcText,
        cues: attachTaggedTextToCues(parseEnhancedLrcToCaptions(lrcText)),
        vadApplied: false,
        vocalPathUsed: vocalCandidate || undefined
      }
    }

    // 路径 1：原生单模型 Qwen3-ForcedAligner 0.6B（需已知歌词 + 本地音频/干声）
    const canTryQwen =
      (requestedEngine === 'qwen3_forced_aligner' || requestedEngine === 'auto') &&
      qwenStatus.ready &&
      Boolean(qwenAudioCandidate) &&
      Boolean(lyricsText.trim())

    if (canTryQwen) {
      const qwenOut = await qwenClient.alignAudioWithLyrics({
        audioPath: qwenAudioCandidate,
        lyrics: lyricsText,
        language: opts.language
      })
      if (qwenOut.ok && qwenOut.lrcText.trim()) {
        const post = await applyOptionalVadSnap(qwenOut.lrcText, qwenAudioCandidate)
        return {
          ok: true,
          inputPath: localInputAudio || qwenAudioCandidate,
          vocalPathUsed: post.vocalPathUsed,
          providerRequested: 'qwen3-align-06b-q8',
          providerSwitched: false,
          alignEngineUsed: 'qwen3_forced_aligner',
          qwenReady: true,
          containsCjk: hasCjk,
          lrcText: post.lrcText,
          cues: post.cues,
          vadApplied: post.vadApplied,
          vadReport: post.vadReport,
          appliedToCaptions: false
        }
      }
      if (requestedEngine === 'qwen3_forced_aligner') {
        return {
          ok: false,
          inputPath: localInputAudio || qwenAudioCandidate,
          providerRequested: 'qwen3-align-06b-q8',
          providerSwitched: false,
          alignEngineUsed: 'qwen3_forced_aligner',
          qwenReady: qwenStatus.ready,
          containsCjk: hasCjk,
          lrcText: '',
          cues: [],
          vadApplied: false,
          appliedToCaptions: false,
          error: qwenOut.error || 'Qwen3-ForcedAligner failed.'
        }
      }
    } else if (requestedEngine === 'qwen3_forced_aligner') {
      return {
        ok: false,
        inputPath: localInputAudio || undefined,
        providerRequested: 'qwen3-align-06b-q8',
        providerSwitched: false,
        alignEngineUsed: 'qwen3_forced_aligner',
        qwenReady: qwenStatus.ready,
        containsCjk: hasCjk,
        lrcText: '',
        cues: [],
        vadApplied: false,
        appliedToCaptions: false,
        error: !qwenStatus.ready
          ? 'Qwen3-ForcedAligner is not ready (download qwen3-align-06b-q8 or ensure audiocpp_server is installed).'
          : !lyricsText.trim()
            ? 'Qwen3-ForcedAligner requires non-empty lyrics text.'
            : 'Qwen3-ForcedAligner requires a readable local audio/vocal file path.'
      }
    }

    // 路径 2：YuE2 Studio MCP karaoke_make（CJK 自动锁定 crisperwhisper-turbo）
    await this.ensureStudioRunning({ resumeLocalEngine: false })

    const curSettings = await this.callYue2Mcp('karaoke_settings_get', {}, 15_000)
    const curProvider = (pickString(curSettings, ['provider', 'backend', 'model']) || '').toLowerCase()
    let providerRequested = curProvider || 'crisperwhisper-turbo'
    let providerSwitched = false

    if (hasCjk && curProvider.includes('parakeet')) {
      providerRequested = 'crisperwhisper-turbo'
      await this.callYue2Mcp('karaoke_settings_set', { provider: 'crisperwhisper-turbo' }, 15_000)
      providerSwitched = true
    } else if (hasCjk && !curProvider) {
      providerRequested = 'crisperwhisper-turbo'
      await this.callYue2Mcp('karaoke_settings_set', { provider: 'crisperwhisper-turbo' }, 15_000)
      providerSwitched = true
    }

    let songId = targetRaw
    let inputPath: string | undefined
    if (songId && isFileSafe(songId)) {
      inputPath = resolve(songId)
      const imported = await this.callYue2Mcp('library_import_audio', { path: inputPath }, 60_000)
      songId = pickString(imported, ['song_id', 'songId', 'id']) || songId
    }
    if (!songId) {
      return {
        ok: false,
        providerRequested,
        providerSwitched,
        alignEngineUsed: 'crisperwhisper',
        qwenReady: qwenStatus.ready,
        containsCjk: hasCjk,
        lrcText: '',
        cues: [],
        vadApplied: false,
        appliedToCaptions: false,
        error: 'alignKaraoke requires a valid song_id or existing audio file path'
      }
    }

    const makeArgs: Record<string, unknown> = { song_id: songId }
    if (lyricsText.trim()) makeArgs.lyrics = lyricsText
    if (opts.language && opts.language.trim() && opts.language !== 'auto') makeArgs.language = opts.language.trim()
    await this.callYue2Mcp('karaoke_make', makeArgs, 65_000)
    await this.waitForJob({ until: 'covers_and_karaoke' }, 300_000)

    const songDetail = await this.callYue2Mcp(
      'library_song_get',
      { song_id: songId, response_format: 'detailed' },
      30_000
    )
    const rawLrcText = extractLrcText(songDetail)

    // 优先使用显式干声 -> YuE2 分离干声 -> 原音频，执行干声 VAD 起音吸附防漂移
    const resolvedCfg = this.resolveConfig()
    const yue2VocalStem =
      !resolvedCfg.isolated && resolvedCfg.config.installDir
        ? join(resolvedCfg.config.installDir, 'data', 'media', `${songId}-vocals.wav`)
        : ''
    const vocalForVad =
      explicitVocal ||
      (yue2VocalStem && isFileSafe(yue2VocalStem) ? yue2VocalStem : '') ||
      inputPath ||
      ''
    const post = await applyOptionalVadSnap(rawLrcText, vocalForVad)

    return {
      ok: true,
      songId,
      inputPath,
      vocalPathUsed: post.vocalPathUsed,
      providerRequested,
      providerSwitched,
      alignEngineUsed: 'crisperwhisper',
      qwenReady: qwenStatus.ready,
      containsCjk: hasCjk,
      lrcText: post.lrcText,
      cues: post.cues,
      vadApplied: post.vadApplied,
      vadReport: post.vadReport,
      appliedToCaptions: false
    }
  }

  /** 原始 YuE2 MCP 透传 */
  async rawMcp(toolName: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    await this.ensureStudioRunning({ resumeLocalEngine: false })
    return this.callYue2Mcp(toolName, args, 65_000)
  }
}

let sharedMusicStudioManager: MusicStudioManager | null = null

export function getSharedMusicStudioManager(opts?: MusicStudioManagerOptions): MusicStudioManager {
  if (!sharedMusicStudioManager) {
    sharedMusicStudioManager = new MusicStudioManager(opts)
  }
  return sharedMusicStudioManager
}
