// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut — OFL 1.1 开源可商用中文字体下载管理器。
 *
 * 复用 `TelaDownloadEngine`（零重复造轮子）：
 * - HTTP Range 分块并发 + `.part` 断点续传 + 暂停后换镜像无缝续传；
 * - 下载后校验 TTF/OTF/TTC 魔数并计算真实 SHA-256；
 * - Windows 免管理员安装至 `%LOCALAPPDATA%\Microsoft\Windows\Fonts\` 并登记 `HKCU\...\Fonts`（刷新 WM_FONTCHANGE）；
 * - 实时探测本机已装开源字体及 `SourceHanSansJP` 等日文版冲突风险；
 * - 支持一键装包（core_vf / static_8_otf / display_pack）、本地导入与安全卸载。
 */

import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  openSync,
  readSync,
  closeSync
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, join, resolve } from 'node:path'
import {
  BUILTIN_FONT_CATALOG,
  BUILTIN_FONT_PACKS,
  type FontCatalogSpec,
  type FontDownloadProgress,
  type FontListItem,
  type FontManagerSnapshot,
  type FontMirrorMode,
  type FontPackId,
  type InstalledFontRecord,
  type JpConflictWarning
} from '../shared/fontCatalogTypes'
import type { DownloadQueueState, DownloadTask } from '../shared/telaEngineTypes'
import { computeFileSha256, TelaDownloadEngine, writeJsonAtomic } from './telaDownloadEngine'

interface FontRegistryFile {
  version: number
  mirror: FontMirrorMode
  customBaseUrl?: string
  installed: Record<string, InstalledFontRecord>
}

export interface FontManagerOptions {
  /** 托管字体存储目录（默认 `%LOCALAPPDATA%\DirectCut\fonts`） */
  fontsDir?: string
  /** 测试注入：是否跳过真实系统字体目录注册与 HKCU 写表 */
  skipSystemInstall?: boolean
  /** 测试注入：允许本地 HTTP 服务器下载（单测用） */
  allowLocalhost?: boolean
  /** 测试注入：自定义系统字体扫描目录 */
  systemFontScanDirs?: string[]
  /** 测试注入：自定义目录条目（默认 BUILTIN_FONT_CATALOG） */
  catalog?: FontCatalogSpec[]
  /** 进度广播回调 */
  onProgress?: (ev: FontDownloadProgress) => void
  /** 队列状态变更广播回调 */
  onQueue?: (queue: DownloadQueueState) => void
  /** 通知打开目录的回调（由主进程注入 shell.openPath） */
  onOpenFolder?: (dirPath: string) => Promise<void> | void
}

const VALID_FONT_EXTS = new Set(['.ttf', '.otf', '.ttc'])

/** 检查 TTF / OTF / TTC 二进制魔数，拦截错误页 HTML / 截断文件 */
export function isValidFontFileMagic(filePath: string): boolean {
  try {
    const st = statSync(filePath)
    if (st.size < 1024) return false
    const fd = openSync(filePath, 'r')
    try {
      const buf = Buffer.alloc(4)
      const n = readSync(fd, buf, 0, 4, 0)
      if (n < 4) return false
      const ascii = buf.toString('ascii')
      if (ascii === 'OTTO' || ascii === 'ttcf' || ascii === 'true') return true
      // TrueType sfnt version 0x00010000
      if (buf[0] === 0x00 && buf[1] === 0x01 && buf[2] === 0x00 && buf[3] === 0x00) return true
      return false
    } finally {
      closeSync(fd)
    }
  } catch {
    return false
  }
}

function defaultManagedFontsDir(): string {
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    return join(base, 'DirectCut', 'fonts')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'DirectCut', 'fonts')
  }
  return join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'DirectCut', 'fonts')
}

function defaultUserSystemFontsDir(): string {
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    return join(base, 'Microsoft', 'Windows', 'Fonts')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Fonts')
  }
  return join(homedir(), '.local', 'share', 'fonts')
}

function defaultSystemFontScanDirs(userSysDir: string): string[] {
  const dirs = [userSysDir]
  if (process.platform === 'win32') {
    const winDir = process.env.WINDIR || 'C:\\Windows'
    dirs.unshift(join(winDir, 'Fonts'))
  } else if (process.platform === 'darwin') {
    dirs.unshift('/Library/Fonts', '/System/Library/Fonts')
  } else {
    dirs.unshift('/usr/share/fonts', '/usr/local/share/fonts')
  }
  return dirs
}

function rewriteFontUrlForMirror(rawUrl: string, mirror: FontMirrorMode, customBaseUrl?: string): string {
  if (mirror === 'gh-proxy' && /^https:\/\/raw\.githubusercontent\.com\//i.test(rawUrl)) {
    return `https://gh-proxy.com/${rawUrl}`
  }
  if (mirror === 'custom' && customBaseUrl && customBaseUrl.trim()) {
    const base = customBaseUrl.trim().replace(/\/+$/, '')
    const name = basename(rawUrl)
    return base.includes('{filename}') ? base.replace('{filename}', name) : `${base}/${name}`
  }
  return rawUrl
}

function broadcastWinFontChange(): void {
  if (process.platform !== 'win32') return
  try {
    // Non-blocking WM_FONTCHANGE notification via rundll32/powershell is avoided if slow;
    // DirectCut DirectWrite rescans on next layout & HKCU makes it visible to new sessions immediately.
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Add-Type -TypeDefinition "using System; using System.Runtime.InteropServices; public class FC { [DllImport(\\"user32.dll\\")] public static extern int SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r); }"; $r=[IntPtr]::Zero; [void][FC]::SendMessageTimeout([IntPtr]0xffff, 0x001D, [IntPtr]::Zero, [IntPtr]::Zero, 2, 1000, [ref]$r)'
      ],
      { stdio: 'ignore', timeout: 4000 }
    )
  } catch {
    // Best-effort font notification; registry write still succeeded.
  }
}

export class FontManager {
  readonly fontsDir: string
  readonly userSystemFontsDir: string
  readonly registryPath: string
  private readonly queuePath: string
  private readonly catalog: FontCatalogSpec[]
  private readonly skipSystemInstall: boolean
  private readonly allowLocalhost: boolean
  private readonly systemFontScanDirs: string[]
  private readonly onProgress?: (ev: FontDownloadProgress) => void
  private readonly onQueue?: (queue: DownloadQueueState) => void
  private readonly onOpenFolder?: (dirPath: string) => Promise<void> | void
  private readonly dlEngine: TelaDownloadEngine
  private registry: FontRegistryFile
  private readonly liveProgress = new Map<string, FontDownloadProgress>()
  private readonly finalizePromises = new Set<Promise<void>>()

  constructor(opts: FontManagerOptions = {}) {
    this.fontsDir = resolve(opts.fontsDir || defaultManagedFontsDir())
    this.userSystemFontsDir = defaultUserSystemFontsDir()
    this.registryPath = join(this.fontsDir, 'font-registry.json')
    this.queuePath = join(this.fontsDir, 'font-download-queue.json')
    this.catalog = opts.catalog ?? BUILTIN_FONT_CATALOG
    this.skipSystemInstall = Boolean(opts.skipSystemInstall)
    this.allowLocalhost = Boolean(opts.allowLocalhost)
    this.systemFontScanDirs = opts.systemFontScanDirs ?? defaultSystemFontScanDirs(this.userSystemFontsDir)
    this.onProgress = opts.onProgress
    this.onQueue = opts.onQueue
    this.onOpenFolder = opts.onOpenFolder

    mkdirSync(this.fontsDir, { recursive: true })
    this.registry = this.loadRegistry()

    this.dlEngine = new TelaDownloadEngine({
      queueStatePath: this.queuePath,
      loadPersistedOnInit: true,
      resolveTaskUrl: (task) => {
        const spec = this.catalog.find((f) => f.id === task.modelId)
        if (!spec) return null
        return {
          url: rewriteFontUrlForMirror(spec.url, this.registry.mirror, this.registry.customBaseUrl),
          allowLocalhost: this.allowLocalhost
        }
      },
      onProgress: (ev) => {
        const task = ev.task
        const fontId = task.modelId || task.id
        // completed 状态留待 finalizeDownloadedFont 完成魔数校验、SHA-256 与系统注册后再广播
        if (task.state !== 'completed') {
          const prog: FontDownloadProgress = {
            fontId,
            taskId: task.id,
            state: task.state,
            progress: task.totalBytes > 0 ? Math.min(1, task.downloadedBytes / task.totalBytes) : task.progress,
            downloadedBytes: task.downloadedBytes,
            totalBytes: task.totalBytes,
            speedBytesPerSec: task.speedBytesPerSec,
            etaSeconds: task.etaSec ?? undefined,
            error: task.state === 'failed' ? (task.errorMessage || task.errorCode || 'Download failed') : undefined
          }
          if (task.state === 'cancelled') {
            this.liveProgress.delete(fontId)
          } else {
            this.liveProgress.set(fontId, prog)
          }
          this.onProgress?.(prog)
        }
        this.onQueue?.(ev.queue)
      },
      onTaskCompleted: async (task) => {
        const p = this.finalizeDownloadedFont(task)
        this.finalizePromises.add(p)
        try {
          await p
        } finally {
          this.finalizePromises.delete(p)
        }
      },
      onTaskFailed: async (task) => {
        const fontId = task.modelId || task.id
        const prog: FontDownloadProgress = {
          fontId,
          taskId: task.id,
          state: 'failed',
          progress: task.totalBytes > 0 ? Math.min(1, task.downloadedBytes / task.totalBytes) : task.progress,
          downloadedBytes: task.downloadedBytes,
          totalBytes: task.totalBytes,
          speedBytesPerSec: 0,
          error: task.errorMessage || task.errorCode || 'Download failed'
        }
        this.liveProgress.set(fontId, prog)
        this.onProgress?.(prog)
        this.onQueue?.(this.dlEngine.getQueueState())
      }
    })
  }

  private loadRegistry(): FontRegistryFile {
    try {
      if (existsSync(this.registryPath)) {
        const parsed = JSON.parse(readFileSync(this.registryPath, 'utf-8')) as Partial<FontRegistryFile>
        return {
          version: 1,
          mirror: parsed.mirror === 'gh-proxy' || parsed.mirror === 'custom' ? parsed.mirror : 'official',
          customBaseUrl: typeof parsed.customBaseUrl === 'string' ? parsed.customBaseUrl : undefined,
          installed: parsed.installed && typeof parsed.installed === 'object' ? parsed.installed : {}
        }
      }
    } catch {
      // Corrupt registry: start fresh safely
    }
    return { version: 1, mirror: 'official', installed: {} }
  }

  private saveRegistry(): void {
    writeJsonAtomic(this.registryPath, this.registry)
  }

  private scanSystemFonts(): { filesByLower: Map<string, string>; jpConflicts: JpConflictWarning[] } {
    const filesByLower = new Map<string, string>()
    const jpConflicts: JpConflictWarning[] = []
    for (const dir of this.systemFontScanDirs) {
      if (!dir || !existsSync(dir)) continue
      try {
        for (const entry of readdirSync(dir)) {
          const ext = extname(entry).toLowerCase()
          if (!VALID_FONT_EXTS.has(ext)) continue
          const full = join(dir, entry)
          const low = entry.toLowerCase()
          if (!filesByLower.has(low)) filesByLower.set(low, full)
          if (/(sourcehan|notosanscjk|notoserifcjk).*(jp)/i.test(low)) {
            jpConflicts.push({
              filename: entry,
              path: full,
              reasonZh: '检测到日文版（JP）思源字体，DirectCut 渲染器已启用 SC 锁防止汉字笔画混杂。',
              reasonEn: 'Detected Japanese (JP) Source Han font; DirectCut enforces SC lock to avoid mixed glyph shapes.'
            })
          }
        }
      } catch {
        // Ignore unreadable system dirs
      }
    }
    return { filesByLower, jpConflicts }
  }

  private registerFontInUserWindows(managedPath: string, spec: FontCatalogSpec): { systemUserPath?: string; registryValueName?: string } {
    if (this.skipSystemInstall) return {}
    try {
      mkdirSync(this.userSystemFontsDir, { recursive: true })
      const sysDst = join(this.userSystemFontsDir, spec.filename)
      copyFileSync(managedPath, sysDst)
      if (process.platform === 'win32') {
        const ext = extname(spec.filename).toLowerCase()
        const kindTag = ext === '.otf' ? 'OpenType' : 'TrueType'
        const valName = `${spec.nameEn} (${kindTag})`
        execFileSync(
          'reg.exe',
          ['add', 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', '/v', valName, '/t', 'REG_SZ', '/d', sysDst, '/f'],
          { stdio: 'ignore', timeout: 5000 }
        )
        broadcastWinFontChange()
        return { systemUserPath: sysDst, registryValueName: valName }
      }
      return { systemUserPath: sysDst }
    } catch {
      return {}
    }
  }

  private async finalizeDownloadedFont(task: DownloadTask): Promise<void> {
    const fontId = task.modelId || ''
    const spec = this.catalog.find((f) => f.id === fontId)
    if (!spec) return

    if (!existsSync(task.targetPath) || !isValidFontFileMagic(task.targetPath)) {
      try { if (existsSync(task.targetPath)) unlinkSync(task.targetPath) } catch { /* ignore */ }
      const prog: FontDownloadProgress = {
        fontId,
        taskId: task.id,
        state: 'failed',
        progress: 0,
        downloadedBytes: 0,
        totalBytes: task.totalBytes,
        speedBytesPerSec: 0,
        error: 'Invalid font file header (not TTF/OTF/TTC)'
      }
      this.liveProgress.set(fontId, prog)
      this.onProgress?.(prog)
      this.onQueue?.(this.dlEngine.getQueueState())
      return
    }

    const bytes = statSync(task.targetPath).size
    const sha256 = await computeFileSha256(task.targetPath)
    const regInfo = this.registerFontInUserWindows(task.targetPath, spec)
    this.registry.installed[fontId] = {
      id: fontId,
      filename: spec.filename,
      family: spec.family,
      weight: spec.weight,
      managedPath: task.targetPath,
      systemUserPath: regInfo.systemUserPath,
      registryValueName: regInfo.registryValueName,
      bytes,
      sha256,
      license: spec.license,
      installedAt: new Date().toISOString()
    }
    this.saveRegistry()
    const prog: FontDownloadProgress = {
      fontId,
      taskId: task.id,
      state: 'completed',
      progress: 1,
      downloadedBytes: bytes,
      totalBytes: bytes,
      speedBytesPerSec: 0
    }
    this.liveProgress.set(fontId, prog)
    this.onProgress?.(prog)
    this.onQueue?.(this.dlEngine.getQueueState())
  }

  getSnapshot(): FontManagerSnapshot {
    const { filesByLower, jpConflicts } = this.scanSystemFonts()
    let systemOflCount = 0
    let managedInstalledCount = 0

    const items: FontListItem[] = this.catalog.map((spec) => {
      const rec = this.registry.installed[spec.id]
      const managedExists = Boolean(rec && existsSync(rec.managedPath))
      let sysHitPath: string | undefined
      const exactFileLow = spec.filename.toLowerCase()
      if (filesByLower.has(exactFileLow)) {
        sysHitPath = filesByLower.get(exactFileLow)
      } else {
        for (const key of spec.systemMatchKeys) {
          for (const [fn, full] of filesByLower) {
            if (fn.includes(key.replace(/\s+/g, '')) || fn.includes(key)) {
              sysHitPath = full
              break
            }
          }
          if (sysHitPath) break
        }
      }
      const systemInstalled = Boolean(sysHitPath)
      if (systemInstalled) systemOflCount += 1
      if (managedExists) managedInstalledCount += 1
      const installed = managedExists || systemInstalled
      const localPath = managedExists ? rec!.managedPath : sysHitPath
      let bytesOnDisk: number | undefined
      if (localPath) {
        try { bytesOnDisk = statSync(localPath).size } catch { /* ignore */ }
      }
      const live = this.liveProgress.get(spec.id)
      const activeDl = live && (live.state === 'downloading' || live.state === 'queued' || live.state === 'paused' || live.state === 'verifying' || live.state === 'failed')
        ? live
        : undefined
      return {
        ...spec,
        installed,
        managedInstalled: managedExists,
        systemInstalled,
        localPath,
        bytesOnDisk,
        sha256: rec?.sha256,
        installedAt: rec?.installedAt,
        downloading: activeDl
      }
    })

    return {
      fontsDir: this.fontsDir,
      userSystemFontsDir: this.userSystemFontsDir,
      registryPath: this.registryPath,
      mirror: this.registry.mirror,
      customBaseUrl: this.registry.customBaseUrl,
      items,
      packs: BUILTIN_FONT_PACKS,
      queue: this.dlEngine.getQueueState(),
      systemOflCount,
      managedInstalledCount,
      jpConflictWarnings: jpConflicts
    }
  }

  getDownloadQueue(): DownloadQueueState {
    return this.dlEngine.getQueueState()
  }

  async downloadFont(fontId: string): Promise<{ ok: boolean; taskId?: string; alreadyInstalled?: boolean; error?: string }> {
    const spec = this.catalog.find((f) => f.id === fontId)
    if (!spec) return { ok: false, error: `Unknown font id: ${fontId}` }
    const existing = this.registry.installed[fontId]
    if (existing && existsSync(existing.managedPath) && isValidFontFileMagic(existing.managedPath)) {
      return { ok: true, alreadyInstalled: true }
    }
    const targetPath = join(this.fontsDir, spec.filename)
    const url = rewriteFontUrlForMirror(spec.url, this.registry.mirror, this.registry.customBaseUrl)
    const task = this.dlEngine.enqueue({
      kind: 'model_file',
      label: `${spec.nameZh} (${spec.license})`,
      url,
      targetPath,
      filename: spec.filename,
      modelId: spec.id,
      approxBytes: spec.approxBytes,
      allowLocalhost: this.allowLocalhost,
      sendHfToken: false
    })
    this.onQueue?.(this.dlEngine.getQueueState())
    return { ok: true, taskId: task.id }
  }

  async downloadPack(packId: FontPackId): Promise<{ ok: boolean; queuedCount: number; skippedCount: number; error?: string }> {
    const pack = BUILTIN_FONT_PACKS.find((p) => p.id === packId)
    if (!pack) return { ok: false, queuedCount: 0, skippedCount: 0, error: `Unknown font pack: ${packId}` }
    let queuedCount = 0
    let skippedCount = 0
    for (const id of pack.fontIds) {
      const r = await this.downloadFont(id)
      if (r.alreadyInstalled) skippedCount += 1
      else if (r.ok) queuedCount += 1
    }
    return { ok: true, queuedCount, skippedCount }
  }

  pauseDownload(fontOrTaskId?: string): { ok: boolean; pausedCount: number } {
    if (!fontOrTaskId) {
      const count = this.dlEngine.pauseAll()
      this.onQueue?.(this.dlEngine.getQueueState())
      return { ok: true, pausedCount: count }
    }
    const task = this.findTaskByFontOrTaskId(fontOrTaskId)
    if (!task) return { ok: false, pausedCount: 0 }
    this.dlEngine.pauseTask(task.id)
    const fid = task.modelId || fontOrTaskId
    const prev = this.liveProgress.get(fid)
    if (prev) this.liveProgress.set(fid, { ...prev, state: 'paused', speedBytesPerSec: 0 })
    this.onQueue?.(this.dlEngine.getQueueState())
    return { ok: true, pausedCount: 1 }
  }

  resumeDownload(fontOrTaskId?: string): { ok: boolean; resumedCount: number } {
    if (!fontOrTaskId) {
      const count = this.dlEngine.resumeAll()
      this.onQueue?.(this.dlEngine.getQueueState())
      return { ok: true, resumedCount: count }
    }
    const task = this.findTaskByFontOrTaskId(fontOrTaskId)
    if (!task) return { ok: false, resumedCount: 0 }
    const ok = this.dlEngine.resumeTask(task.id)
    this.onQueue?.(this.dlEngine.getQueueState())
    return { ok, resumedCount: ok ? 1 : 0 }
  }

  cancelDownload(fontOrTaskId: string): { ok: boolean } {
    const task = this.findTaskByFontOrTaskId(fontOrTaskId)
    if (!task) return { ok: false }
    this.dlEngine.cancelTask(task.id)
    if (task.modelId) this.liveProgress.delete(task.modelId)
    this.onQueue?.(this.dlEngine.getQueueState())
    return { ok: true }
  }

  clearFinishedDownloads(): { ok: boolean; removed: number } {
    const removed = this.dlEngine.clearFinishedTasks()
    for (const [k, v] of this.liveProgress) {
      if (v.state === 'completed' || v.state === 'cancelled' || v.state === 'failed') this.liveProgress.delete(k)
    }
    this.onQueue?.(this.dlEngine.getQueueState())
    return { ok: true, removed }
  }

  removeFont(fontId: string): { ok: boolean; error?: string } {
    const rec = this.registry.installed[fontId]
    if (!rec) return { ok: false, error: 'Font is not managed-installed' }
    try {
      if (rec.managedPath && existsSync(rec.managedPath)) unlinkSync(rec.managedPath)
    } catch { /* ignore */ }
    if (!this.skipSystemInstall && rec.systemUserPath && existsSync(rec.systemUserPath)) {
      try { unlinkSync(rec.systemUserPath) } catch { /* may be in use by OS */ }
    }
    if (!this.skipSystemInstall && process.platform === 'win32' && rec.registryValueName) {
      try {
        execFileSync(
          'reg.exe',
          ['delete', 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', '/v', rec.registryValueName, '/f'],
          { stdio: 'ignore', timeout: 4000 }
        )
        broadcastWinFontChange()
      } catch { /* ignore */ }
    }
    delete this.registry.installed[fontId]
    this.liveProgress.delete(fontId)
    this.saveRegistry()
    return { ok: true }
  }

  async importLocalFont(fontId: string, sourceFilePath: string): Promise<{ ok: boolean; error?: string }> {
    const spec = this.catalog.find((f) => f.id === fontId)
    if (!spec) return { ok: false, error: `Unknown font id: ${fontId}` }
    const ext = extname(sourceFilePath).toLowerCase()
    if (!VALID_FONT_EXTS.has(ext) || !existsSync(sourceFilePath)) {
      return { ok: false, error: 'Selected file must be an existing .ttf, .otf, or .ttc font' }
    }
    if (!isValidFontFileMagic(sourceFilePath)) {
      return { ok: false, error: 'Invalid font file header (not TTF/OTF/TTC)' }
    }
    const dst = join(this.fontsDir, spec.filename)
    copyFileSync(sourceFilePath, dst)
    const bytes = statSync(dst).size
    const sha256 = await computeFileSha256(dst)
    const regInfo = this.registerFontInUserWindows(dst, spec)
    this.registry.installed[fontId] = {
      id: fontId,
      filename: spec.filename,
      family: spec.family,
      weight: spec.weight,
      managedPath: dst,
      systemUserPath: regInfo.systemUserPath,
      registryValueName: regInfo.registryValueName,
      bytes,
      sha256,
      license: spec.license,
      installedAt: new Date().toISOString()
    }
    this.saveRegistry()
    return { ok: true }
  }

  setMirror(mirror: FontMirrorMode, customBaseUrl?: string): { ok: boolean; mirror: FontMirrorMode; customBaseUrl?: string; error?: string } {
    if (mirror === 'custom' && customBaseUrl && customBaseUrl.trim()) {
      const trimmed = customBaseUrl.trim()
      if (!this.allowLocalhost && !/^https:\/\//i.test(trimmed)) {
        return { ok: false, mirror: this.registry.mirror, customBaseUrl: this.registry.customBaseUrl, error: 'Custom font mirror URL must use https://' }
      }
      this.registry.customBaseUrl = trimmed
    } else if (customBaseUrl !== undefined) {
      this.registry.customBaseUrl = customBaseUrl.trim() || undefined
    }
    this.registry.mirror = mirror === 'gh-proxy' || mirror === 'custom' ? mirror : 'official'
    this.saveRegistry()
    return { ok: true, mirror: this.registry.mirror, customBaseUrl: this.registry.customBaseUrl }
  }

  async waitForIdle(): Promise<void> {
    await this.dlEngine.waitForAll()
    if (this.finalizePromises.size > 0) {
      await Promise.allSettled([...this.finalizePromises])
    }
  }

  async openFontsFolder(): Promise<{ ok: boolean; path: string }> {
    mkdirSync(this.fontsDir, { recursive: true })
    await this.onOpenFolder?.(this.fontsDir)
    return { ok: true, path: this.fontsDir }
  }

  private findTaskByFontOrTaskId(id: string): DownloadTask | undefined {
    const direct = this.dlEngine.getTask(id)
    if (direct) return direct
    return this.dlEngine
      .getQueueState()
      .tasks.slice()
      .reverse()
      .find((t) => t.modelId === id)
  }

  async shutdown(): Promise<void> {
    await this.dlEngine.shutdown()
  }
}
