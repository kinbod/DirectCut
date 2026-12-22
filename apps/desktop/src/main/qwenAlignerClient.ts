// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut — Qwen3-ForcedAligner 0.6B 零捆绑原生直驱客户端与断点续传下载器。
 *
 * 原则：
 * - 零捆绑 `audiocpp_server.exe` 与任何 `.gguf` 模型权重；
 * - 零硬编码本机盘符绝对路径；
 * - 严格遵守 `DIRECTCUT_YUE2_CONFIG_PATH=none` / `DIRECTCUT_TELA_CONFIG_PATH=none` 隔离零探测门禁；
 * - 零拷贝复用已安装的 `audiocpp_server.exe`，单模型直走 `POST /v1/audio/alignments`；
 * - 模型下载复用 `TelaDownloadEngine`（HTTP Range 断点续传 + SHA-256 + `GGUF` 魔数校验 + 显式确认门禁）；
 * - 用完即调 `/v1/tasks/unload_all_models` 并关闭短生命周期子进程，释放 100% 显存。
 */

import { spawn, type ChildProcess } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readSync, statSync } from 'node:fs'
import * as net from 'node:net'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { extractVocalIslands, formatLrcStamp, splitLyricDisplayTokens, type VocalIsland } from '../shared/vocalVadAlign'
import { TelaDownloadEngine } from './telaDownloadEngine'
import { encodeMono16kWavBuffer, extractEnvelopeFromWavBuffer, wrapMono16kPcm16AsWav } from './vocalVadAudio'

export interface QwenAlignerModelSpec {
  id: string
  engine: string
  family: string
  title: string
  filename: string
  subdir: string
  bytes: number
  sha256: string
  url: string
  licenseUrl: string
  supportedLanguages: readonly string[]
}

/** 固定官方 commit（实测 HTTP 200 + Accept-Ranges: bytes + Apache-2.0） */
export const QWEN3_FORCED_ALIGNER_SPEC: Readonly<QwenAlignerModelSpec> = {
  id: 'qwen3-align-06b-q8',
  engine: 'qwen3_forced_aligner',
  family: 'qwen3_forced_aligner',
  title: 'Qwen3 Forced Aligner 0.6B Q8_0',
  filename: 'qwen3-forced-aligner-0.6b-q8_0.gguf',
  subdir: 'qwen3-karaoke',
  bytes: 1142622368,
  sha256: 'd37d7be5f34ee71a495fe7f391267f1cab88e91b7b7b257df07061eecdea936e',
  url: 'https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/3c1b13f7af7c29d14e312acf62679025cc67b01e/Qwen3-ForcedAligner-0.6B-GGUF/qwen3-forced-aligner-0.6b-q8_0.gguf',
  licenseUrl: 'https://huggingface.co/Qwen/Qwen3-ForcedAligner-0.6B/blob/main/LICENSE',
  supportedLanguages: [
    'Chinese',
    'English',
    'Cantonese',
    'Japanese',
    'Korean',
    'French',
    'German',
    'Italian',
    'Portuguese',
    'Russian',
    'Spanish'
  ]
}

export interface QwenAlignerStatus {
  isolated: boolean
  ready: boolean
  serverReady: boolean
  modelReady: boolean
  serverPath: string
  modelPath: string
  managedModelTargetPath: string
  modelBytes: number
  missingBytes: number
  spec: QwenAlignerModelSpec
}

export interface QwenAlignedWord {
  word: string
  start: number
  end: number
  confidence?: number
}

export interface QwenAlignRequest {
  audioPath: string
  lyrics: string
  language?: string
  backend?: 'auto' | 'cuda' | 'cpu'
  timeoutMs?: number
}

export interface QwenAlignResponse {
  ok: boolean
  lrcText: string
  words: QwenAlignedWord[]
  language: string
  backendUsed: string
  elapsedMs: number
  error?: string
}

export interface QwenAlignerDownloadResult {
  ok: boolean
  status: 'PENDING_USER_CONFIRMATION' | 'ALREADY_READY' | 'INSTALLED' | 'ERROR'
  modelPath: string
  bytes: number
  missingBytes: number
  sha256: string
  url: string
  licenseUrl: string
  message: string
  error?: string
}

export interface QwenAlignerClientOptions {
  env?: NodeJS.ProcessEnv
  yue2InstallDir?: string
  modelsDir?: string
  ffmpegBin?: string
  fetchFn?: typeof fetch
  /** 测试注入：跳过拉起子进程，直接向指定本地 HTTP 服务发 /v1/audio/alignments */
  baseUrlOverride?: string
  /** 测试注入：覆盖下载 URL 与 SHA-256 */
  specOverride?: Partial<QwenAlignerModelSpec>
  /** 测试注入：允许从 127.0.0.1 下载测试文件 */
  allowLocalhostDownload?: boolean
}

function isDisabledSentinel(raw?: string): boolean {
  if (!raw) return false
  const s = raw.trim().toLowerCase()
  return s === 'none' || s === 'off' || s === 'disabled' || s === 'false' || s === '0'
}

export function defaultDirectCutModelsDir(env: NodeJS.ProcessEnv = process.env): string {
  const override = env.DIRECTCUT_MODELS_DIR?.trim()
  if (override) return resolve(override)
  if (process.platform === 'win32') {
    const base = env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    return join(base, 'DirectCut', 'models')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'DirectCut', 'models')
  }
  return join(env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'DirectCut', 'models')
}

/** 验证 GGUF 前 4 字节魔数与最小体积（防止 HTML 错误页或 0 字节损坏文件被当成就绪权重） */
export function isValidGgufFile(filePath: string, minBytes = 16): boolean {
  try {
    if (!filePath || !existsSync(filePath)) return false
    const st = statSync(filePath)
    if (!st.isFile() || st.size < minBytes) return false
    const fd = openSync(filePath, 'r')
    try {
      const buf = Buffer.alloc(4)
      const n = readSync(fd, buf, 0, 4, 0)
      return n === 4 && buf.toString('ascii') === 'GGUF'
    } finally {
      closeSync(fd)
    }
  } catch {
    return false
  }
}

/** 将语种简码或歌词脚本映射为 Qwen3-ForcedAligner 要求的标准语言名 */
export function mapQwenAlignerLanguage(languageHint?: string, lyricsText = ''): string {
  const hint = (languageHint || '').trim().toLowerCase()
  if (hint && hint !== 'auto') {
    if (hint === 'zh' || hint.startsWith('zh-cn') || hint.startsWith('zh-sg') || hint === 'chinese' || hint === 'mandarin') {
      return 'Chinese'
    }
    if (hint === 'yue' || hint.startsWith('zh-hk') || hint.startsWith('zh-yue') || hint === 'cantonese') {
      return 'Cantonese'
    }
    if (hint === 'en' || hint.startsWith('en-') || hint === 'english') return 'English'
    if (hint === 'ja' || hint === 'jp' || hint.startsWith('ja-') || hint === 'japanese') return 'Japanese'
    if (hint === 'ko' || hint === 'kr' || hint.startsWith('ko-') || hint === 'korean') return 'Korean'
    if (hint === 'fr' || hint.startsWith('fr-') || hint === 'french') return 'French'
    if (hint === 'de' || hint.startsWith('de-') || hint === 'german') return 'German'
    if (hint === 'it' || hint.startsWith('it-') || hint === 'italian') return 'Italian'
    if (hint === 'pt' || hint.startsWith('pt-') || hint === 'portuguese') return 'Portuguese'
    if (hint === 'ru' || hint.startsWith('ru-') || hint === 'russian') return 'Russian'
    if (hint === 'es' || hint.startsWith('es-') || hint === 'spanish') return 'Spanish'
  }
  // 从歌词文字脚本自动推断
  if (/[\u3040-\u30ff]/.test(lyricsText)) return 'Japanese'
  if (/[\uac00-\ud7af]/.test(lyricsText)) return 'Korean'
  if (/[\u3400-\u4dbf\u4e00-\u9fff]/.test(lyricsText)) return 'Chinese'
  if (/[\u0400-\u04ff]/.test(lyricsText)) return 'Russian'
  return 'English'
}

/** 提取纯歌唱行（去除 [Verse]/[Chorus] 等段落标记与空行） */
export function extractSungLyricLines(lyricsText: string): string[] {
  const lines: string[] = []
  for (const raw of lyricsText.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (/^\[[^\]]+\]$/.test(line)) continue
    lines.push(line)
  }
  return lines
}

function normUnit(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

/**
 * 将 Qwen3-ForcedAligner 返回的词级时间戳精确映回原始歌词分行结构，
 * 生成严格单调的 Enhanced LRC（保留原始歌词文本、绝不改词）。
 */
export function buildEnhancedLrcFromAlignedWords(
  lyricsText: string,
  alignedWords: QwenAlignedWord[]
): string {
  const sungLines = extractSungLyricLines(lyricsText)
  if (sungLines.length === 0 || alignedWords.length === 0) return ''

  // 把模型返回的多字词展开为与显示单元同粒度的对齐原子流
  const atomStream: Array<{ norm: string; start: number; end: number }> = []
  for (const w of alignedWords) {
    const toks = splitLyricDisplayTokens(w.word)
    const cleanToks = toks.filter((t) => normUnit(t.text).length > 0)
    if (cleanToks.length === 0) continue
    const s = Math.max(0, Number.isFinite(w.start) ? w.start : 0)
    const e = Math.max(s + 0.04, Number.isFinite(w.end) ? w.end : s + 0.2)
    const span = e - s
    for (let i = 0; i < cleanToks.length; i += 1) {
      const ws = s + (span * i) / cleanToks.length
      const we = s + (span * (i + 1)) / cleanToks.length
      atomStream.push({
        norm: normUnit(cleanToks[i].text),
        start: ws,
        end: we
      })
    }
  }
  if (atomStream.length === 0) return ''

  const outLines: string[] = []
  let cursor = 0
  let lastGlobalTime = 0

  for (const line of sungLines) {
    const displayToks = splitLyricDisplayTokens(line)
    if (displayToks.length === 0) continue

    const placed: Array<number | null> = new Array(displayToks.length).fill(null)

    for (let ti = 0; ti < displayToks.length; ti += 1) {
      const expected = normUnit(displayToks[ti].text)
      if (!expected) continue
      // 在小窗口（向前看 8 个原子）内精确匹配，防错位漂移
      const windowEnd = Math.min(atomStream.length, cursor + 8)
      let matchIdx = -1
      for (let ai = cursor; ai < windowEnd; ai += 1) {
        if (atomStream[ai].norm === expected) {
          matchIdx = ai
          break
        }
      }
      if (matchIdx >= 0) {
        placed[ti] = atomStream[matchIdx].start
        cursor = matchIdx + 1
      } else if (cursor < atomStream.length) {
        // 退而按序消耗 1 个原子（ForcedAligner 顺序与原词严格对应，容忍标点/繁简差异）
        placed[ti] = atomStream[cursor].start
        cursor += 1
      }
    }

    // 填补未匹配标点或尾字时间
    let prevT = placed.find((v) => v !== null) ?? lastGlobalTime
    let idx = 0
    while (idx < displayToks.length) {
      if (placed[idx] !== null) {
        prevT = placed[idx] as number
        idx += 1
        continue
      }
      const gapStart = idx
      while (idx < displayToks.length && placed[idx] === null) idx += 1
      const nextT = idx < displayToks.length && placed[idx] !== null
        ? (placed[idx] as number)
        : prevT + 0.18 * (idx - gapStart)
      const span = Math.max(0.06 * (idx - gapStart), nextT - prevT)
      for (let k = gapStart; k < idx; k += 1) {
        placed[k] = prevT + (span * (k - gapStart + 1)) / (idx - gapStart + 1)
      }
      prevT = nextT
    }

    // 句内与跨行严格单调防重复
    const times = placed.map((v) => Math.max(0, v ?? lastGlobalTime))
    if (times[0] < lastGlobalTime) times[0] = lastGlobalTime
    for (let k = 1; k < times.length; k += 1) {
      if (times[k] < times[k - 1] + 0.04) {
        times[k] = times[k - 1] + 0.05
      }
    }
    const lineStart = times[0]
    lastGlobalTime = times[times.length - 1] + 0.05

    const body = displayToks
      .map((tk, k) => `${k > 0 && tk.spaceBefore ? ' ' : ''}<${formatLrcStamp(times[k])}>${tk.text}`)
      .join('')
    outLines.push(`[${formatLrcStamp(lineStart)}]${body}`)
  }

  return outLines.length > 0 ? `${outLines.join('\n')}\n` : ''
}

const QWEN_MAX_WINDOW_SEC = 108.0 // max_source_positions=1500 @ 12.5Hz = 120.0s; keep 12s safety margin

/** 从 44B 头 16kHz 单声道 PCM16 WAV Buffer 中零拷贝切出 [startSec, endSec] 子窗口 WAV */
function sliceMono16kWavBuffer(wavBuf: Buffer, startSec: number, endSec: number): Buffer {
  if (wavBuf.length <= 44) return wavBuf
  const sr = wavBuf.readUInt32LE(24) || 16000
  const dataLen = wavBuf.length - 44
  const totalFrames = Math.floor(dataLen / 2)
  const sFrame = Math.max(0, Math.min(totalFrames, Math.floor(startSec * sr)))
  const eFrame = Math.max(sFrame + 1, Math.min(totalFrames, Math.ceil(endSec * sr)))
  const pcmSlice = wavBuf.subarray(44 + sFrame * 2, 44 + eFrame * 2)
  return wrapMono16kPcm16AsWav(pcmSlice, sr)
}

/**
 * 基于干声 VAD 活跃岛将长音频自动裁去首尾大段纯伴奏静音，
 * 并在有效唱长仍超过 QWEN_MAX_WINDOW_SEC (108s) 时沿最宽静音谷拆分为多个 <= 108s 窗口，
 * 按各窗口内有效发声秒数占比将原歌词行分配给对应窗口（零丢词、绝不触发 max_source_positions）。
 */
function planQwenAlignmentChunks(
  wavBuf: Buffer,
  sungLines: string[]
): Array<{ startSec: number; endSec: number; lines: string[]; wav: Buffer }> {
  const env = extractEnvelopeFromWavBuffer(wavBuf, 0.01)
  if (!env || env.durationSec <= 0) {
    return [{ startSec: 0, endSec: 0, lines: sungLines, wav: wavBuf }]
  }
  const { islands } = extractVocalIslands(env.rmsDb, { stepSec: env.stepSec, thresholdDb: -34, mergeGapSec: 0.25 })
  const trimStart = islands.length > 0 ? Math.max(0, Number((islands[0].startSec - 0.5).toFixed(3))) : 0
  const trimEnd =
    islands.length > 0
      ? Math.min(env.durationSec, Number((islands[islands.length - 1].endSec + 0.5).toFixed(3)))
      : env.durationSec

  if (trimEnd - trimStart <= QWEN_MAX_WINDOW_SEC) {
    const useFull = trimStart < 0.2 && env.durationSec - trimEnd < 0.2
    return [
      {
        startSec: useFull ? 0 : trimStart,
        endSec: useFull ? env.durationSec : trimEnd,
        lines: sungLines,
        wav: useFull ? wavBuf : sliceMono16kWavBuffer(wavBuf, trimStart, trimEnd)
      }
    ]
  }

  // 超长歌曲（有效唱长 > 108s）：按最宽静音谷切分为若干 <= 108s 的时间段
  const windows: Array<{ startSec: number; endSec: number; voicedSec: number }> = []
  let cursorStart = trimStart
  let curVoiced = 0
  const activeIslands: VocalIsland[] =
    islands.length > 0 ? islands : [{ startSec: trimStart, endSec: trimEnd, peakDb: -20, meanDb: -24 }]

  for (let i = 0; i < activeIslands.length; i += 1) {
    const isl = activeIslands[i]
    const nextEnd = Math.min(trimEnd, isl.endSec + 0.35)
    if (nextEnd - cursorStart > QWEN_MAX_WINDOW_SEC && i > 0 && curVoiced > 0) {
      const prevEnd = Math.min(trimEnd, activeIslands[i - 1].endSec + 0.35)
      windows.push({ startSec: cursorStart, endSec: prevEnd, voicedSec: curVoiced })
      cursorStart = Math.max(prevEnd, isl.startSec - 0.35)
      curVoiced = 0
    }
    curVoiced += Math.max(0.1, isl.endSec - isl.startSec)
  }
  if (trimEnd > cursorStart + 0.1) {
    windows.push({ startSec: cursorStart, endSec: trimEnd, voicedSec: Math.max(0.1, curVoiced) })
  }

  // 若某个窗口仍超 108s，按等长兜底再切
  const boundedWindows: Array<{ startSec: number; endSec: number; voicedSec: number }> = []
  for (const w of windows) {
    if (w.endSec - w.startSec <= QWEN_MAX_WINDOW_SEC) {
      boundedWindows.push(w)
    } else {
      const nParts = Math.ceil((w.endSec - w.startSec) / (QWEN_MAX_WINDOW_SEC - 2))
      const step = (w.endSec - w.startSec) / nParts
      for (let p = 0; p < nParts; p += 1) {
        boundedWindows.push({
          startSec: Number((w.startSec + p * step).toFixed(3)),
          endSec: Number(Math.min(w.endSec, w.startSec + (p + 1) * step).toFixed(3)),
          voicedSec: w.voicedSec / nParts
        })
      }
    }
  }

  // 按发声秒数占比把歌词行分配到各窗口（字符数加权）
  const totalVoiced = boundedWindows.reduce((s, w) => s + w.voicedSec, 0) || 1
  const lineWeights = sungLines.map((l) => Math.max(1, splitLyricDisplayTokens(l).length))
  const totalLineW = lineWeights.reduce((s, x) => s + x, 0) || 1

  const chunks: Array<{ startSec: number; endSec: number; lines: string[]; wav: Buffer }> = []
  let lineIdx = 0
  let accW = 0
  let targetW = 0
  for (let wi = 0; wi < boundedWindows.length; wi += 1) {
    const win = boundedWindows[wi]
    targetW += (win.voicedSec / totalVoiced) * totalLineW
    const bucket: string[] = []
    if (wi === boundedWindows.length - 1) {
      while (lineIdx < sungLines.length) bucket.push(sungLines[lineIdx++])
    } else {
      while (lineIdx < sungLines.length) {
        const remainBuckets = boundedWindows.length - wi - 1
        if (sungLines.length - lineIdx <= remainBuckets) break
        const nextW = accW + lineWeights[lineIdx]
        if (bucket.length > 0 && Math.abs(nextW - targetW) > Math.abs(accW - targetW)) break
        bucket.push(sungLines[lineIdx])
        accW = nextW
        lineIdx += 1
      }
    }
    if (bucket.length > 0) {
      chunks.push({
        startSec: win.startSec,
        endSec: win.endSec,
        lines: bucket,
        wav: sliceMono16kWavBuffer(wavBuf, win.startSec, win.endSec)
      })
    }
  }
  return chunks.length > 0 ? chunks : [{ startSec: trimStart, endSec: trimEnd, lines: sungLines, wav: sliceMono16kWavBuffer(wavBuf, trimStart, trimEnd) }]
}

async function allocateLoopbackPort(): Promise<number> {
  return new Promise<number>((resolvePort, rejectPort) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', rejectPort)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => {
        if (port > 0) resolvePort(port)
        else rejectPort(new Error('Failed to allocate loopback port'))
      })
    })
  })
}

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms))
}

export class QwenAlignerClient {
  private readonly env: NodeJS.ProcessEnv
  private readonly yue2InstallDir: string
  private readonly modelsDir: string
  private readonly ffmpegBin: string
  private readonly fetchFn: typeof fetch
  private readonly baseUrlOverride?: string
  private readonly spec: QwenAlignerModelSpec
  private readonly allowLocalhostDownload: boolean

  constructor(opts: QwenAlignerClientOptions = {}) {
    this.env = opts.env ?? process.env
    this.yue2InstallDir = (opts.yue2InstallDir || '').trim()
    this.modelsDir = opts.modelsDir ? resolve(opts.modelsDir) : defaultDirectCutModelsDir(this.env)
    this.ffmpegBin = opts.ffmpegBin || 'ffmpeg'
    this.fetchFn = opts.fetchFn ?? globalThis.fetch
    this.baseUrlOverride = opts.baseUrlOverride?.trim() || undefined
    this.spec = { ...QWEN3_FORCED_ALIGNER_SPEC, ...(opts.specOverride || {}) }
    this.allowLocalhostDownload = opts.allowLocalhostDownload === true
  }

  private isIsolated(): boolean {
    return (
      isDisabledSentinel(this.env.DIRECTCUT_YUE2_CONFIG_PATH) ||
      isDisabledSentinel(this.env.DIRECTCUT_TELA_CONFIG_PATH)
    )
  }

  /** 探测本机 audiocpp_server 与 Qwen3-ForcedAligner 0.6B GGUF 就绪状态（隔离模式下零磁盘探测） */
  getStatus(): QwenAlignerStatus {
    const managedModelTargetPath = join(this.modelsDir, this.spec.subdir, this.spec.filename)
    if (this.isIsolated()) {
      return {
        isolated: true,
        ready: false,
        serverReady: false,
        modelReady: false,
        serverPath: '',
        modelPath: '',
        managedModelTargetPath,
        modelBytes: this.spec.bytes,
        missingBytes: this.spec.bytes,
        spec: this.spec
      }
    }

    const exeName = process.platform === 'win32' ? 'audiocpp_server.exe' : 'audiocpp_server'
    const serverCandidates: string[] = []
    if (this.env.DIRECTCUT_AUDIOCPP_BIN?.trim()) {
      serverCandidates.push(resolve(this.env.DIRECTCUT_AUDIOCPP_BIN.trim()))
    }
    if (this.yue2InstallDir) {
      serverCandidates.push(join(this.yue2InstallDir, 'data', 'audiocpp', 'runtime', 'audiocpp', exeName))
    }
    serverCandidates.push(join(this.modelsDir, 'audiocpp', exeName))

    let serverPath = ''
    for (const cand of serverCandidates) {
      if (cand && existsSync(cand)) {
        serverPath = cand
        break
      }
    }
    const serverReady = Boolean(this.baseUrlOverride || serverPath)

    const modelCandidates: string[] = []
    if (this.env.DIRECTCUT_QWEN_ALIGNER_PATH?.trim()) {
      modelCandidates.push(resolve(this.env.DIRECTCUT_QWEN_ALIGNER_PATH.trim()))
    }
    modelCandidates.push(managedModelTargetPath)
    if (this.yue2InstallDir) {
      modelCandidates.push(join(this.yue2InstallDir, 'data', 'karaoke', 'models', this.spec.subdir, this.spec.filename))
    }

    let modelPath = ''
    for (const cand of modelCandidates) {
      if (cand && isValidGgufFile(cand)) {
        modelPath = cand
        break
      }
    }
    const modelReady = Boolean(this.baseUrlOverride || modelPath)

    return {
      isolated: false,
      ready: serverReady && modelReady,
      serverReady,
      modelReady,
      serverPath,
      modelPath,
      managedModelTargetPath,
      modelBytes: this.spec.bytes,
      missingBytes: modelReady ? 0 : this.spec.bytes,
      spec: this.spec
    }
  }

  /**
   * 复用 TelaDownloadEngine 按需断点续传下载 Qwen3-ForcedAligner 0.6B GGUF（带显式确认门禁与 SHA-256 校验）。
   */
  async downloadModel(opts: { confirmInstall?: boolean; mirrorBaseUrl?: string } = {}): Promise<QwenAlignerDownloadResult> {
    const st = this.getStatus()
    if (st.isolated) {
      return {
        ok: true,
        status: opts.confirmInstall ? 'ERROR' : 'PENDING_USER_CONFIRMATION',
        modelPath: st.managedModelTargetPath,
        bytes: this.spec.bytes,
        missingBytes: this.spec.bytes,
        sha256: this.spec.sha256,
        url: this.spec.url,
        licenseUrl: this.spec.licenseUrl,
        message: 'Music/Model downloads are disabled in isolated mode.'
      }
    }

    if (st.modelReady && st.modelPath) {
      return {
        ok: true,
        status: 'ALREADY_READY',
        modelPath: st.modelPath,
        bytes: this.spec.bytes,
        missingBytes: 0,
        sha256: this.spec.sha256,
        url: this.spec.url,
        licenseUrl: this.spec.licenseUrl,
        message: `${this.spec.title} is already installed at ${st.modelPath}.`
      }
    }

    if (opts.confirmInstall !== true) {
      const gb = (this.spec.bytes / 1e9).toFixed(2)
      return {
        ok: true,
        status: 'PENDING_USER_CONFIRMATION',
        modelPath: st.managedModelTargetPath,
        bytes: this.spec.bytes,
        missingBytes: this.spec.bytes,
        sha256: this.spec.sha256,
        url: this.spec.url,
        licenseUrl: this.spec.licenseUrl,
        message: `Confirm download of ${this.spec.title} (~${gb} GB, Apache-2.0) by retrying with confirm_install=true.`
      }
    }

    const targetPath = st.managedModelTargetPath
    mkdirSync(dirname(targetPath), { recursive: true })
    const queuePath = join(this.modelsDir, '.qwen-aligner-download-queue.json')

    const downloadUrl = opts.mirrorBaseUrl?.trim()
      ? `${opts.mirrorBaseUrl.trim().replace(/\/+$/, '')}/${basename(this.spec.filename)}`
      : this.spec.url

    const engine = new TelaDownloadEngine({
      queueStatePath: queuePath,
      network: {
        maxConcurrentFiles: 1,
        chunkConcurrency: 4
      }
    })

    try {
      const task = engine.enqueue({
        kind: 'model_file',
        label: this.spec.title,
        url: downloadUrl,
        targetPath,
        filename: this.spec.filename,
        modelId: this.spec.id,
        expectedSha256: this.spec.sha256,
        approxBytes: this.spec.bytes,
        allowLocalhost: this.allowLocalhostDownload
      })
      await engine.waitForAll()
      const finalTask = engine.getTask(task.id)
      if (!finalTask || finalTask.state !== 'completed') {
        const errMsg = finalTask?.errorMessage || `Download did not complete (state=${finalTask?.state || 'unknown'})`
        return {
          ok: false,
          status: 'ERROR',
          modelPath: targetPath,
          bytes: this.spec.bytes,
          missingBytes: this.spec.bytes,
          sha256: this.spec.sha256,
          url: downloadUrl,
          licenseUrl: this.spec.licenseUrl,
          message: errMsg,
          error: errMsg
        }
      }
      if (!isValidGgufFile(targetPath)) {
        const errMsg = `Downloaded file failed GGUF magic check: ${targetPath}`
        return {
          ok: false,
          status: 'ERROR',
          modelPath: targetPath,
          bytes: this.spec.bytes,
          missingBytes: this.spec.bytes,
          sha256: this.spec.sha256,
          url: downloadUrl,
          licenseUrl: this.spec.licenseUrl,
          message: errMsg,
          error: errMsg
        }
      }
      return {
        ok: true,
        status: 'INSTALLED',
        modelPath: targetPath,
        bytes: this.spec.bytes,
        missingBytes: 0,
        sha256: this.spec.sha256,
        url: downloadUrl,
        licenseUrl: this.spec.licenseUrl,
        message: `Installed ${this.spec.title} to ${targetPath} (SHA-256 verified).`
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return {
        ok: false,
        status: 'ERROR',
        modelPath: targetPath,
        bytes: this.spec.bytes,
        missingBytes: this.spec.bytes,
        sha256: this.spec.sha256,
        url: downloadUrl,
        licenseUrl: this.spec.licenseUrl,
        message: msg,
        error: msg
      }
    } finally {
      engine.shutdown()
    }
  }

  private async waitForHealth(baseUrl: string, child: ChildProcess | null, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      if (child && child.exitCode !== null) {
        throw new Error(`audiocpp_server exited early with code ${child.exitCode}`)
      }
      try {
        const res = await this.fetchFn(`${baseUrl}/health`, { signal: AbortSignal.timeout(2000) })
        if (res.ok) return
      } catch {
        // retry
      }
      await sleep(250)
    }
    throw new Error(`Timed out waiting for audiocpp_server health at ${baseUrl}`)
  }

  private async runAlignAgainstEndpoint(
    baseUrl: string,
    wavBuffer: Buffer,
    cleanText: string,
    language: string,
    timeoutMs: number
  ): Promise<QwenAlignedWord[]> {
    const form = new FormData()
    form.append('model', 'qwen3-align')
    form.append('language', language)
    form.append('text', cleanText)
    form.append('busy_timeout_ms', String(timeoutMs))
    const blob = new Blob([new Uint8Array(wavBuffer)], { type: 'audio/wav' })
    form.append('file', blob, 'vocals.wav')

    const res = await this.fetchFn(`${baseUrl}/v1/audio/alignments`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(timeoutMs + 10_000)
    })
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null
    if (!res.ok) {
      const errDetail =
        (payload?.error && typeof payload.error === 'object'
          ? String((payload.error as Record<string, unknown>).message || JSON.stringify(payload.error))
          : typeof payload?.error === 'string'
            ? payload.error
            : '') || `HTTP ${res.status}`
      throw new Error(`audiocpp /v1/audio/alignments failed: ${errDetail}`)
    }

    const rawWords = Array.isArray(payload?.words) ? payload.words : []
    const out: QwenAlignedWord[] = []
    for (const item of rawWords) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      const word = typeof rec.word === 'string' ? rec.word : typeof rec.text === 'string' ? rec.text : ''
      const start = typeof rec.start === 'number' && Number.isFinite(rec.start) ? rec.start : NaN
      const end = typeof rec.end === 'number' && Number.isFinite(rec.end) ? rec.end : start + 0.15
      if (!word.trim() || !Number.isFinite(start)) continue
      out.push({
        word: word.trim(),
        start,
        end: Math.max(start + 0.02, end),
        ...(typeof rec.confidence === 'number' ? { confidence: rec.confidence } : {})
      })
    }
    return out
  }

  /**
   * 对给定音频与歌词执行原生 Qwen3-ForcedAligner 0.6B 强制对齐，返回 Enhanced LRC。
   * 单次请求完毕立即卸载模型并关闭子进程，零显存残留。
   */
  async alignAudioWithLyrics(req: QwenAlignRequest): Promise<QwenAlignResponse> {
    const startedAt = Date.now()
    const sungLines = extractSungLyricLines(req.lyrics)
    if (sungLines.length === 0) {
      return {
        ok: false,
        lrcText: '',
        words: [],
        language: mapQwenAlignerLanguage(req.language, req.lyrics),
        backendUsed: 'none',
        elapsedMs: Date.now() - startedAt,
        error: 'Qwen3-ForcedAligner requires non-empty sung lyrics text.'
      }
    }

    const status = this.getStatus()
    if (status.isolated) {
      return {
        ok: false,
        lrcText: '',
        words: [],
        language: mapQwenAlignerLanguage(req.language, req.lyrics),
        backendUsed: 'none',
        elapsedMs: Date.now() - startedAt,
        error: 'Qwen3-ForcedAligner is disabled in isolated mode.'
      }
    }
    if (!status.ready) {
      return {
        ok: false,
        lrcText: '',
        words: [],
        language: mapQwenAlignerLanguage(req.language, req.lyrics),
        backendUsed: 'none',
        elapsedMs: Date.now() - startedAt,
        error: !status.serverReady
          ? 'audiocpp_server binary not found (install YuE2 Studio or set DIRECTCUT_AUDIOCPP_BIN).'
          : `Qwen3 Forced Aligner GGUF not found (${status.managedModelTargetPath}).`
      }
    }

    const language = mapQwenAlignerLanguage(req.language, req.lyrics)
    const timeoutMs = Math.max(15_000, req.timeoutMs ?? 180_000)
    const cleanText = sungLines.join('\n')

    // 若已在外部通过 baseUrlOverride 注入服务（单测/外挂服务），跳过子进程拉起与 ffmpeg 依赖检查
    if (this.baseUrlOverride) {
      try {
        const wavBuf = req.audioPath.toLowerCase().endsWith('.wav') && existsSync(req.audioPath)
          ? (await import('node:fs')).readFileSync(req.audioPath)
          : await encodeMono16kWavBuffer(req.audioPath, this.ffmpegBin)
        const words = await this.runAlignAgainstEndpoint(this.baseUrlOverride, wavBuf, cleanText, language, timeoutMs)
        const lrcText = buildEnhancedLrcFromAlignedWords(req.lyrics, words)
        return {
          ok: lrcText.length > 0,
          lrcText,
          words,
          language,
          backendUsed: 'external_endpoint',
          elapsedMs: Date.now() - startedAt,
          ...(lrcText.length === 0 ? { error: 'Forced aligner returned empty alignment words.' } : {})
        }
      } catch (err) {
        return {
          ok: false,
          lrcText: '',
          words: [],
          language,
          backendUsed: 'external_endpoint',
          elapsedMs: Date.now() - startedAt,
          error: err instanceof Error ? err.message : String(err)
        }
      }
    }

    const wavBuf = await encodeMono16kWavBuffer(req.audioPath, this.ffmpegBin)
    const backendsToTry: Array<'cuda' | 'cpu'> =
      req.backend === 'cpu' ? ['cpu'] : req.backend === 'cuda' ? ['cuda'] : ['cuda', 'cpu']

    let lastError = ''
    for (const backend of backendsToTry) {
      let child: ChildProcess | null = null
      let baseUrl = ''
      try {
        const port = await allocateLoopbackPort()
        baseUrl = `http://127.0.0.1:${port}`
        const serverDir = dirname(status.serverPath)
        const soxrDir = resolve(serverDir, '..', 'audiocpp-soxr')
        const envCopy: NodeJS.ProcessEnv = { ...this.env }
        if (process.platform === 'win32') {
          const extraPath = [serverDir, existsSync(soxrDir) ? soxrDir : ''].filter(Boolean).join(';')
          envCopy.PATH = extraPath ? `${extraPath};${envCopy.PATH || ''}` : envCopy.PATH
        }

        const cliArgs = [
          '--host',
          '127.0.0.1',
          '--port',
          String(port),
          '--no-ui',
          '--backend',
          backend,
          '--max-loaded-models',
          '1',
          '--idle-unload-ms',
          '15000',
          '--model',
          status.modelPath,
          '--family',
          this.spec.family,
          '--model-id',
          'qwen3-align',
          '--task',
          'align',
          '--mode',
          'offline',
          '--request-option',
          'clamp_timestamps_to_audio=true'
        ]

        let stderrTail = ''
        child = spawn(status.serverPath, cliArgs, {
          cwd: serverDir,
          env: envCopy,
          windowsHide: true,
          stdio: ['ignore', 'ignore', 'pipe']
        })
        child.stderr?.on('data', (chunk: Buffer) => {
          stderrTail = (stderrTail + chunk.toString('utf-8')).slice(-1600)
        })

        await this.waitForHealth(baseUrl, child, 30_000)
        const chunks = planQwenAlignmentChunks(wavBuf, sungLines)
        const allWords: QwenAlignedWord[] = []
        const lrcParts: string[] = []
        for (const chunk of chunks) {
          const chunkText = chunk.lines.join('\n')
          const chunkWords = await this.runAlignAgainstEndpoint(baseUrl, chunk.wav, chunkText, language, timeoutMs)
          const shiftedWords = chunkWords.map((w) => ({
            ...w,
            start: Number((w.start + chunk.startSec).toFixed(3)),
            end: Number((w.end + chunk.startSec).toFixed(3))
          }))
          allWords.push(...shiftedWords)
          const partLrc = buildEnhancedLrcFromAlignedWords(chunkText, shiftedWords).trim()
          if (partLrc) lrcParts.push(partLrc)
        }
        const lrcText = lrcParts.length > 0 ? `${lrcParts.join('\n')}\n` : ''
        if (!lrcText) {
          throw new Error(`Qwen3-ForcedAligner returned 0 aligned words. stderr=${stderrTail.trim()}`)
        }
        return {
          ok: true,
          lrcText,
          words: allWords,
          language,
          backendUsed: backend,
          elapsedMs: Date.now() - startedAt
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err)
      } finally {
        if (baseUrl) {
          await this.fetchFn(`${baseUrl}/v1/tasks/unload_all_models`, {
            method: 'POST',
            signal: AbortSignal.timeout(2000)
          }).catch(() => {})
        }
        if (child && child.exitCode === null) {
          try {
            child.kill()
          } catch {
            // ignore
          }
        }
      }
    }

    return {
      ok: false,
      lrcText: '',
      words: [],
      language,
      backendUsed: 'none',
      elapsedMs: Date.now() - startedAt,
      error: lastError || 'Failed to run Qwen3-ForcedAligner.'
    }
  }
}
