#!/usr/bin/env node
// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial
/**
 * DirectCut Desktop UI End-to-End Automated Self-Test (`pnpm test:ui`)
 *
 * Launches a fully isolated Electron desktop instance (`--remote-debugging-port=0`,
 * isolated `--user-data-dir`, isolated `DIRECTCUT_CACHE_DIR`,
 * `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`)
 * so any running user window or external browser is NEVER disturbed.
 *
 * Connects over Chrome DevTools Protocol (CDP) using Node 22 built-in WebSocket
 * (zero third-party runtime dependencies) and drives real mouse clicks, keyboard
 * events, screenshot capture, and PNG pixel decoding across 9 end-to-end assertions:
 *   1. Boot & 6 core workspace regions mounted with non-zero bounding boxes
 *   2. Settings 5-Tab navigation + ONNX Runtime badge + 8 built-in model cards (incl. silero-vad) + Esc close
 *   3. Case Library modal (>= 5 built-in templates) + direct open of a real project
 *   4. Preview canvas + Timeline canvas live rendered pixel variance (non-black / non-flat)
 *      + WebGL2 / WebGL2-PBO transport badge verification
 *   5. Play/Pause button click + Space hotkey toggle verification
 *   6. Fullscreen viewer (`F` hotkey enter & exit)
 *   7. Magic Bar open + text input + Effort (`low`/`medium`/`high`) + Engine (`local`/`api`/`cli`)
 *   8. Export modal + inline preview canvas pixel verification + Esc close
 *   9. v1.9.0 Version History modal (`top-bar-versions`) & Transcript/Script panel (`top-bar-transcript`)
 *  10. v2.0.0 Visual Gallery modal (4 tabs: 18 FX / 16 Transitions / 14 Looks / 8 Layouts) & Multicam modal
 *  11. Zero uncaught JS exceptions & zero console.error throughout the full session
 *
 * Optional flags:
 *   --save-screenshots <dir>  Save full-window PNG screenshots of key UI states
 *   --keep                    Keep isolated temp user-data/cache dirs for debugging
 *   --timeout <ms>            Per-wait timeout override (default 20000)
 */

import { spawn, execSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, '..')
const DESKTOP_DIR = join(REPO_ROOT, 'apps', 'desktop')

const argv = process.argv.slice(2)
const KEEP_ARTIFACTS = argv.includes('--keep')
const ssIdx = argv.indexOf('--save-screenshots')
const SAVE_SCREENSHOTS_DIR = ssIdx >= 0 && argv[ssIdx + 1] ? resolve(argv[ssIdx + 1]) : ''
const toIdx = argv.indexOf('--timeout')
const DEFAULT_WAIT_MS = toIdx >= 0 && Number(argv[toIdx + 1]) > 1000 ? Number(argv[toIdx + 1]) : 20000

const results = []
let passed = 0
let failed = 0

function assertCheck(name, ok, detail = '') {
  if (ok) {
    passed++
    console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ''}`)
  } else {
    failed++
    console.error(`[FAIL] ${name}${detail ? ` — ${detail}` : ''}`)
  }
  results.push({ name, ok, detail })
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function httpGetJson(urlStr, timeoutMs = 5000) {
  return new Promise((resolvePromise, reject) => {
    const u = new URL(urlStr)
    const req = http.get(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          try {
            const text = Buffer.concat(chunks).toString('utf8')
            resolvePromise(JSON.parse(text))
          } catch (err) {
            reject(err)
          }
        })
      }
    )
    req.on('error', reject)
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`HTTP GET timeout: ${urlStr}`)))
  })
}

function resolveElectronLaunchSpec() {
  const mainEntry = join(DESKTOP_DIR, 'out', 'main', 'index.js')
  if (!existsSync(mainEntry)) {
    throw new Error(`Desktop bundle not built at ${mainEntry}. Run "pnpm build" first.`)
  }

  if (process.platform === 'win32') {
    const directExe = join(DESKTOP_DIR, 'node_modules', 'electron', 'dist', 'electron.exe')
    if (existsSync(directExe)) {
      return { bin: directExe, shell: false }
    }
    const cmdBin = join(DESKTOP_DIR, 'node_modules', '.bin', 'electron.cmd')
    if (existsSync(cmdBin)) {
      return { bin: cmdBin, shell: true }
    }
  } else if (process.platform === 'darwin') {
    const appBin = join(DESKTOP_DIR, 'node_modules', 'electron', 'dist', 'Electron.app', 'Contents', 'MacOS', 'Electron')
    if (existsSync(appBin)) {
      return { bin: appBin, shell: false }
    }
    const shBin = join(DESKTOP_DIR, 'node_modules', '.bin', 'electron')
    if (existsSync(shBin)) {
      return { bin: shBin, shell: false }
    }
  } else {
    const directBin = join(DESKTOP_DIR, 'node_modules', 'electron', 'dist', 'electron')
    if (existsSync(directBin)) {
      return { bin: directBin, shell: false }
    }
    const shBin = join(DESKTOP_DIR, 'node_modules', '.bin', 'electron')
    if (existsSync(shBin)) {
      return { bin: shBin, shell: false }
    }
  }

  throw new Error(`Electron binary not found inside ${DESKTOP_DIR}/node_modules`)
}

/**
 * Minimal standards-compliant PNG decoder (8-bit RGB/RGBA, all 5 PNG scanline filters)
 * backed by Node's built-in zlib.inflateSync.
 * Returns summary pixel statistics for verifying real rendered video/UI frames.
 */
function analyzePngPixels(pngBuf) {
  if (!Buffer.isBuffer(pngBuf) || pngBuf.length < 33) {
    throw new Error('Invalid PNG buffer (too small)')
  }
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  for (let i = 0; i < 8; i++) {
    if (pngBuf[i] !== sig[i]) throw new Error('Invalid PNG signature')
  }

  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  const idatChunks = []

  let offset = 8
  while (offset + 8 <= pngBuf.length) {
    const len = pngBuf.readUInt32BE(offset)
    const type = pngBuf.toString('ascii', offset + 4, offset + 8)
    const dataStart = offset + 8
    const dataEnd = dataStart + len
    if (dataEnd + 4 > pngBuf.length) break

    if (type === 'IHDR') {
      width = pngBuf.readUInt32BE(dataStart)
      height = pngBuf.readUInt32BE(dataStart + 4)
      bitDepth = pngBuf[dataStart + 8]
      colorType = pngBuf[dataStart + 9]
    } else if (type === 'IDAT') {
      idatChunks.push(pngBuf.subarray(dataStart, dataEnd))
    } else if (type === 'IEND') {
      break
    }
    offset = dataEnd + 4
  }

  if (!width || !height || bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: ${width}x${height} depth=${bitDepth} colorType=${colorType}`)
  }

  const bpp = colorType === 6 ? 4 : 3
  const stride = width * bpp
  const raw = inflateSync(Buffer.concat(idatChunks))
  const expectedMin = height * (1 + stride)
  if (raw.length < expectedMin) {
    throw new Error(`Inflated PNG data truncated: got ${raw.length}, expected >= ${expectedMin}`)
  }

  const recon = Buffer.allocUnsafe(height * stride)
  const paeth = (a, b, c) => {
    const p = a + b - c
    const pa = Math.abs(p - a)
    const pb = Math.abs(p - b)
    const pc = Math.abs(p - c)
    if (pa <= pb && pa <= pc) return a
    if (pb <= pc) return b
    return c
  }

  for (let y = 0; y < height; y++) {
    const inRow = y * (1 + stride)
    const filter = raw[inRow]
    const outRow = y * stride
    const prevRow = (y - 1) * stride

    for (let x = 0; x < stride; x++) {
      const xVal = raw[inRow + 1 + x]
      const a = x >= bpp ? recon[outRow + x - bpp] : 0
      const b = y > 0 ? recon[prevRow + x] : 0
      const c = x >= bpp && y > 0 ? recon[prevRow + x - bpp] : 0
      let v = xVal
      if (filter === 1) v = (xVal + a) & 0xff
      else if (filter === 2) v = (xVal + b) & 0xff
      else if (filter === 3) v = (xVal + ((a + b) >> 1)) & 0xff
      else if (filter === 4) v = (xVal + paeth(a, b, c)) & 0xff
      recon[outRow + x] = v
    }
  }

  const stepX = Math.max(1, Math.floor(width / 160))
  const stepY = Math.max(1, Math.floor(height / 120))
  let count = 0
  let sumLuma = 0
  let sumLumaSq = 0
  let nonBlack = 0
  const quantized = new Set()

  for (let y = 0; y < height; y += stepY) {
    const rowOff = y * stride
    for (let x = 0; x < width; x += stepX) {
      const p = rowOff + x * bpp
      const r = recon[p]
      const g = recon[p + 1]
      const b = recon[p + 2]
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
      sumLuma += luma
      sumLumaSq += luma * luma
      if (luma > 16) nonBlack++
      const q = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
      quantized.add(q)
      count++
    }
  }

  const meanLuma = count > 0 ? sumLuma / count : 0
  const variance = count > 0 ? Math.max(0, sumLumaSq / count - meanLuma * meanLuma) : 0
  const stdLuma = Math.sqrt(variance)
  const nonBlackRatio = count > 0 ? nonBlack / count : 0

  return {
    width,
    height,
    sampledPixels: count,
    meanLuma,
    stdLuma,
    nonBlackRatio,
    uniqueColors: quantized.size
  }
}

/**
 * Pure Node 22 WebSocket Chrome DevTools Protocol client.
 */
class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl
    this.ws = null
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()
    this.closed = false
  }

  async connect(timeoutMs = 15000) {
    if (typeof globalThis.WebSocket !== 'function') {
      throw new Error('Global WebSocket is unavailable; Node.js >= 22 is required.')
    }
    this.ws = new globalThis.WebSocket(this.wsUrl)

    await new Promise((resolveConn, rejectConn) => {
      const timer = setTimeout(() => {
        rejectConn(new Error(`Timed out connecting to CDP WebSocket: ${this.wsUrl}`))
      }, timeoutMs)

      this.ws.addEventListener('open', () => {
        clearTimeout(timer)
        resolveConn()
      })
      this.ws.addEventListener('error', (ev) => {
        clearTimeout(timer)
        rejectConn(new Error(`CDP WebSocket error: ${ev?.message || 'connection failed'}`))
      })
    })

    this.ws.addEventListener('message', (ev) => {
      let msg
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data))
      } catch {
        return
      }
      if (typeof msg.id === 'number') {
        const entry = this.pending.get(msg.id)
        if (entry) {
          this.pending.delete(msg.id)
          clearTimeout(entry.timer)
          if (msg.error) {
            entry.reject(new Error(`CDP ${entry.method} failed: ${msg.error.message || JSON.stringify(msg.error)}`))
          } else {
            entry.resolve(msg.result || {})
          }
        }
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method)
        if (handlers) {
          for (const fn of handlers) {
            try {
              fn(msg.params || {})
            } catch {
              // ignore event handler error
            }
          }
        }
      }
    })

    this.ws.addEventListener('close', () => {
      this.closed = true
      for (const [, entry] of this.pending) {
        clearTimeout(entry.timer)
        entry.reject(new Error(`CDP closed while awaiting ${entry.method}`))
      }
      this.pending.clear()
    })
  }

  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, [])
    this.listeners.get(method).push(handler)
  }

  send(method, params = {}, timeoutMs = 15000) {
    if (!this.ws || this.closed) {
      return Promise.reject(new Error(`CDP not connected (method=${method})`))
    }
    const id = this.nextId++
    return new Promise((resolveSend, rejectSend) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        rejectSend(new Error(`CDP timeout (${timeoutMs}ms) on ${method}`))
      }, timeoutMs)

      this.pending.set(id, { resolve: resolveSend, reject: rejectSend, timer, method })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  close() {
    this.closed = true
    try {
      this.ws?.close()
    } catch {
      // ignore
    }
  }
}

async function launchIsolatedDesktopForCdp() {
  const { bin, shell } = resolveElectronLaunchSpec()
  const stamp = `${Date.now()}_${process.pid}`
  const userDataDir = join(tmpdir(), `directcut_ui_userdata_${stamp}`)
  const isolatedCacheDir = join(tmpdir(), `directcut_ui_cache_${stamp}`)
  mkdirSync(userDataDir, { recursive: true })
  mkdirSync(isolatedCacheDir, { recursive: true })

  const args = ['.', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`]
  const childEnv = {
    ...process.env,
    DIRECTCUT_CACHE_DIR: isolatedCacheDir,
    DIRECTCUT_ALLOW_MULTI_INSTANCE: '1',
    DIRECTCUT_NO_QUIT_PROMPT: '1'
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const hostModelsDir = join(process.env.LOCALAPPDATA, 'DirectCut', 'Models')
    const hostDmlDll = join(hostModelsDir, 'runtime-dml', 'onnxruntime_dml.dll')
    if (!childEnv.DIRECTCUT_MODELS_DIR && existsSync(hostModelsDir)) {
      childEnv.DIRECTCUT_MODELS_DIR = hostModelsDir
    }
    if (!childEnv.DIRECTCUT_ONNXRUNTIME_DLL && existsSync(hostDmlDll)) {
      childEnv.DIRECTCUT_ONNXRUNTIME_DLL = hostDmlDll
    }
  }
  const child = spawn(bin, args, {
    cwd: DESKTOP_DIR,
    shell,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe']
  })

  let logs = ''
  try {
    const cdpPort = await new Promise((resolvePort, rejectPort) => {
      const timer = setTimeout(() => {
        rejectPort(new Error(`Timed out waiting for Electron CDP DevTools port.\nLogs:\n${logs}`))
      }, 25000)

      const onChunk = (buf) => {
        const text = buf.toString('utf8')
        logs += text
        const m = logs.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\//i)
        if (m) {
          clearTimeout(timer)
          resolvePort(Number(m[1]))
        }
      }
      child.stdout.on('data', onChunk)
      child.stderr.on('data', onChunk)
      child.on('exit', (code) => {
        clearTimeout(timer)
        rejectPort(new Error(`Electron exited prematurely with code ${code}.\nLogs:\n${logs}`))
      })
    })

    // Poll /json/list until main renderer page target is ready
    const deadline = Date.now() + 20000
    let pageWsUrl = ''
    while (Date.now() < deadline) {
      try {
        const targets = await httpGetJson(`http://127.0.0.1:${cdpPort}/json/list`, 3000)
        if (Array.isArray(targets)) {
          const page = targets.find(
            (t) =>
              t &&
              t.type === 'page' &&
              typeof t.webSocketDebuggerUrl === 'string' &&
              !String(t.url || '').startsWith('devtools://')
          )
          if (page) {
            pageWsUrl = page.webSocketDebuggerUrl
            break
          }
        }
      } catch {
        // retry
      }
      await sleep(200)
    }

    if (!pageWsUrl) {
      throw new Error(`Could not discover renderer page target on CDP port ${cdpPort}.\nLogs:\n${logs}`)
    }

    return { child, cdpPort, pageWsUrl, userDataDir, isolatedCacheDir, getLogs: () => logs }
  } catch (err) {
    killSpawnedDesktop(child)
    if (!KEEP_ARTIFACTS) {
      await rmDirWithRetry(userDataDir)
      await rmDirWithRetry(isolatedCacheDir)
    }
    throw err
  }
}

function killSpawnedDesktop(child) {
  if (!child || child.killed) return
  try {
    if (process.platform === 'win32' && child.pid) {
      execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' })
    } else {
      child.kill('SIGTERM')
    }
  } catch {
    // already exited
  }
}

async function rmDirWithRetry(dirPath) {
  if (!dirPath || !existsSync(dirPath)) return
  for (let i = 0; i < 12; i++) {
    try {
      rmSync(dirPath, { recursive: true, force: true })
      return
    } catch {
      await sleep(150)
    }
  }
}

async function runUiSuite(cdp) {
  const consoleErrors = []
  const uncaughtExceptions = []

  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') {
      const parts = (params.args || []).map((a) => {
        if (typeof a.value !== 'undefined') return String(a.value)
        if (a.description) return String(a.description)
        return a.type || ''
      })
      consoleErrors.push(parts.join(' ').trim() || '(empty console.error)')
    }
  })

  cdp.on('Runtime.exceptionThrown', (params) => {
    const d = params.exceptionDetails || {}
    const msg = d.exception?.description || d.text || 'Unknown exception'
    uncaughtExceptions.push(`${msg} (${d.url || ''}:${d.lineNumber ?? 0})`)
  })

  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')
  await cdp.send('Log.enable')

  async function evalJson(expression) {
    const res = await cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    })
    if (res.exceptionDetails) {
      throw new Error(
        `Runtime.evaluate exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`
      )
    }
    return res.result ? res.result.value : undefined
  }

  async function waitFor(predicateFn, desc, timeoutMs = DEFAULT_WAIT_MS, pollMs = 120) {
    const deadline = Date.now() + timeoutMs
    let lastVal = null
    while (Date.now() < deadline) {
      lastVal = await predicateFn()
      if (lastVal) return lastVal
      await sleep(pollMs)
    }
    throw new Error(`Timed out waiting for: ${desc} (last=${JSON.stringify(lastVal)})`)
  }

  async function getRect(selector) {
    return evalJson(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    })()`)
  }

  async function clickAt(rawX, rawY) {
    const x = Math.round(rawX)
    const y = Math.round(rawY)
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', clickCount: 0 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
    await sleep(160)
  }

  async function rightClickAt(rawX, rawY) {
    const x = Math.round(rawX)
    const y = Math.round(rawY)
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', clickCount: 0 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', buttons: 2, clickCount: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', buttons: 0, clickCount: 1 })
    await sleep(180)
  }

  async function clickSelector(selector, { waitMs = 8000 } = {}) {
    const rect = await waitFor(async () => {
      const r = await evalJson(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        if (el.disabled) return null;
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const b = el.getBoundingClientRect();
        if (b.width <= 0 || b.height <= 0) return null;
        return { x: b.left, y: b.top, width: b.width, height: b.height, cx: b.left + b.width / 2, cy: b.top + b.height / 2 };
      })()`)
      return r
    }, `clickable ${selector}`, waitMs)

    await clickAt(rect.cx, rect.cy)
    return rect
  }

  async function pressKey({ key, code, keyCode, text = '' }) {
    const base = {
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode
    }
    await cdp.send('Input.dispatchKeyEvent', {
      ...base,
      type: text ? 'keyDown' : 'rawKeyDown',
      ...(text ? { text, unmodifiedText: text } : {})
    })
    await cdp.send('Input.dispatchKeyEvent', {
      ...base,
      type: 'keyUp'
    })
    await sleep(180)
  }

  async function captureElementPixels(selector) {
    const rect = await getRect(selector)
    if (!rect || rect.width < 4 || rect.height < 4) {
      throw new Error(`Element ${selector} has invalid bounding box: ${JSON.stringify(rect)}`)
    }
    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      clip: {
        x: Math.max(0, rect.x),
        y: Math.max(0, rect.y),
        width: Math.max(4, rect.width),
        height: Math.max(4, rect.height),
        scale: 1
      }
    })
    const pngBuf = Buffer.from(shot.data || '', 'base64')
    return { rect, stats: analyzePngPixels(pngBuf), pngBytes: pngBuf.length }
  }

  async function saveWindowScreenshot(filename) {
    if (!SAVE_SCREENSHOTS_DIR) return null
    mkdirSync(SAVE_SCREENSHOTS_DIR, { recursive: true })
    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true
    })
    const pngBuf = Buffer.from(shot.data || '', 'base64')
    const outPath = join(SAVE_SCREENSHOTS_DIR, filename)
    writeFileSync(outPath, pngBuf)
    return { outPath, bytes: pngBuf.length }
  }

  // =========================================================================
  // 1. Boot (6-Stage Shell Home Landing) -> Edit Stage & 6 Core Regions
  // =========================================================================
  const homeLanding = await waitFor(async () => {
    return evalJson(`(() => {
      const home = document.querySelector('[data-testid="stage-view-home"]');
      const editNav = document.querySelector('[data-testid="stage-edit"]');
      const telaBadge = document.querySelector('[data-testid="statusbar-tela"]');
      if (!home || !editNav || !telaBadge) return null;
      const hr = home.getBoundingClientRect();
      if (hr.width <= 0 || hr.height <= 0) return null;
      return {
        homeW: Math.round(hr.width),
        homeH: Math.round(hr.height),
        telaText: (telaBadge.textContent || '').replace(/\\s+/g, ' ').trim()
      };
    })()`)
  }, 'start stage home landing mounted', 20000)

  // Enter Edit stage for the core NLE suite
  await clickSelector('[data-testid="stage-edit"]')

  const coreSelectors = [
    'media-library-pane',
    'preview-canvas',
    'timeline-canvas',
    'inspector-pane',
    'top-bar-settings',
    'btn-command-palette'
  ]
  const coreLayout = await waitFor(async () => {
    const rects = await evalJson(`(() => {
      const ids = ${JSON.stringify(coreSelectors)};
      const out = {};
      for (const id of ids) {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        out[id] = { w: Math.round(r.width), h: Math.round(r.height) };
      }
      return out;
    })()`)
    return rects
  }, 'all 6 core workspace regions mounted', 20000)

  const brandInfo = await evalJson(`({
    title: document.title || '',
    hasDirectCut: typeof window.directCut === 'object' && window.directCut !== null,
    noLegacyEditQuickbar: !document.querySelector('[data-testid="edit-stage-quickbar"]')
  })`)
  const allPositive = coreSelectors.every((id) => coreLayout?.[id]?.w > 0 && coreLayout?.[id]?.h > 0)
  const brandOk = Boolean(brandInfo?.title?.includes('DirectCut') && brandInfo?.hasDirectCut && brandInfo?.noLegacyEditQuickbar)
  assertCheck(
    'UI.01_boot_and_core_layout',
    Boolean(homeLanding) && allPositive && brandOk,
    `home=${homeLanding.homeW}x${homeLanding.homeH} tela="${homeLanding.telaText}" title="${brandInfo?.title || ''}" bridge=${brandInfo?.hasDirectCut} noQuickbar=${brandInfo?.noLegacyEditQuickbar} ` +
      coreSelectors.map((id) => `${id}=${coreLayout[id].w}x${coreLayout[id].h}`).join(', ')
  )

  // =========================================================================
  // 2. Settings 5-Tab Navigation + ONNX Badge + 7 Model Cards + Esc Close
  // =========================================================================
  await clickSelector('[data-testid="top-bar-settings"]')
  await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="settings-tab-general"]'))`),
    'settings modal open'
  )

  const settingsTabs = ['general', 'tela', 'shortcuts', 'ai', 'models', 'updates']
  let tabsAllActive = true
  const visitedTabs = []
  for (const tab of settingsTabs) {
    await clickSelector(`[data-testid="settings-tab-${tab}"]`)
    const isActive = await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="settings-tab-${tab}"]')?.classList.contains('active'))`),
      `settings tab ${tab} active`,
      5000
    )
    if (!isActive) tabsAllActive = false
    visitedTabs.push(tab)
  }

  // Return to models tab to verify ONNX Runtime badge + 9 built-in model cards (including silero-vad & modnet)
  await clickSelector('[data-testid="settings-tab-models"]')
  const modelsInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const badge = document.querySelector('[data-testid="models-onnx-badge"]');
      const cards = document.querySelectorAll('.model-card');
      if (!badge || cards.length < 9) return null;
      const dot = badge.querySelector('.onnx-status-dot');
      const allText = Array.from(cards).map((c) => c.textContent || '').join(' ');
      return {
        cardCount: cards.length,
        hasSileroVad: /silero/i.test(allText),
        hasModnet: /modnet/i.test(allText),
        onnxReady: Boolean(dot && dot.classList.contains('ready')),
        badgeText: (badge.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 110)
      };
    })()`)
  }, 'models tab with >=9 model cards (incl. silero-vad & modnet) and ONNX badge', 12000)

  await saveWindowScreenshot('ui_01_settings_models.png')

  // Close settings via real Escape key
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  const settingsClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="settings-tab-general"]')`),
    'settings modal closed via Escape',
    5000
  )

  assertCheck(
    'UI.02_settings_5_tabs_and_models',
    tabsAllActive && modelsInfo.cardCount >= 9 && modelsInfo.hasSileroVad && modelsInfo.hasModnet && settingsClosed,
    `tabs=${visitedTabs.join('>')} cards=${modelsInfo.cardCount} sileroVad=${modelsInfo.hasSileroVad} modnet=${modelsInfo.hasModnet} onnxReady=${modelsInfo.onnxReady} badge="${modelsInfo.badgeText.slice(0, 56)}"`
  )

  // =========================================================================
  // 3. Case Library Modal (>= 5 Cases) + Click Direct Open of a Real Project
  // =========================================================================
  await clickSelector('[data-testid="top-bar-cases"]')
  const casesInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const modal = document.querySelector('[data-testid="case-library-modal"]');
      if (!modal) return null;
      const cards = modal.querySelectorAll('.case-card');
      if (cards.length < 5) return null;
      const titles = Array.from(cards).map((c) => (c.querySelector('.case-card-title')?.textContent || '').trim());
      return { count: cards.length, titles };
    })()`)
  }, 'case library modal with >=5 case cards', 12000)

  await saveWindowScreenshot('ui_02_case_library.png')

  // Click direct-open button on the 1st case card
  await clickSelector('[data-testid="case-library-modal"] .case-card:first-of-type .case-card-actions .case-action-btn:not(.case-action-magic)')

  const loadedProject = await waitFor(async () => {
    return evalJson(`(() => {
      const modalStillOpen = Boolean(document.querySelector('[data-testid="case-library-modal"]'));
      if (modalStillOpen) return null;
      const emptyCard = document.querySelector('.viewer-empty-card');
      if (emptyCard) return null;
      const totalTc = (document.querySelector('.timecode-total')?.textContent || '').trim();
      if (!totalTc || totalTc.includes('00:00:00:00')) return null;
      return { totalTc };
    })()`)
  }, 'case project loaded onto timeline', 20000)

  assertCheck(
    'UI.03_case_library_and_open_project',
    casesInfo.count >= 5 && Boolean(loadedProject?.totalTc),
    `cases=${casesInfo.count} opened="${casesInfo.titles[0] || ''}" duration="${loadedProject.totalTc}"`
  )

  // =========================================================================
  // 4. Preview & Timeline Live Rendered Pixels + WebGL2-PBO Transport Badge
  // =========================================================================
  // Wait for first native frame render and transport badge hydration
  const badgeInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="preview-transport-badge"]');
      if (!el) return null;
      const backend = el.getAttribute('data-render-backend') || '';
      const mode = el.getAttribute('data-transport-mode') || '';
      const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!text) return null;
      return { backend, mode, text };
    })()`)
  }, 'preview transport badge visible', 10000)

  // Wait until preview-canvas displays real non-black rendered frame pixels
  const previewCap = await waitFor(async () => {
    const cap = await captureElementPixels('[data-testid="preview-canvas"]')
    if (cap.stats.nonBlackRatio > 0.05 && cap.stats.stdLuma > 4 && cap.stats.uniqueColors >= 8) {
      return cap
    }
    return null
  }, 'preview-canvas live non-black rendered pixels', 15000, 250)

  // Re-read badge after live frame paint so transportMode / composeMs are populated
  const badgeAfterPaint = await evalJson(`(() => {
    const el = document.querySelector('[data-testid="preview-transport-badge"]');
    if (!el) return null;
    return {
      backend: el.getAttribute('data-render-backend') || '',
      mode: el.getAttribute('data-transport-mode') || '',
      text: (el.textContent || '').replace(/\\s+/g, ' ').trim()
    };
  })()`)

  const timelineCap = await captureElementPixels('[data-testid="timeline-canvas"]')
  const previewOk =
    previewCap.stats.nonBlackRatio > 0.05 &&
    previewCap.stats.stdLuma > 4 &&
    previewCap.stats.uniqueColors >= 8
  const timelineOk =
    timelineCap.stats.stdLuma > 3 &&
    timelineCap.stats.uniqueColors >= 4
  const backendFinal = badgeAfterPaint?.backend || badgeInfo?.backend || ''
  const badgeTextFinal = badgeAfterPaint?.text || badgeInfo?.text || ''
  const webglOk =
    backendFinal === 'webgl2-pbo' ||
    backendFinal === 'webgl2' ||
    /WebGL2/i.test(badgeTextFinal)

  await saveWindowScreenshot('ui_03_workspace_loaded.png')

  assertCheck(
    'UI.04_preview_and_timeline_live_pixels',
    previewOk && timelineOk && webglOk,
    `badge="${badgeTextFinal}" backend=${backendFinal} mode=${badgeAfterPaint?.mode || ''} preview(mean=${previewCap.stats.meanLuma.toFixed(1)},std=${previewCap.stats.stdLuma.toFixed(1)},nonBlk=${(previewCap.stats.nonBlackRatio * 100).toFixed(1)}%,colors=${previewCap.stats.uniqueColors}) timeline(std=${timelineCap.stats.stdLuma.toFixed(1)},colors=${timelineCap.stats.uniqueColors})`
  )

  // =========================================================================
  // 5. Play/Pause Button Click + Space Hotkey Toggle
  // =========================================================================
  const getPlayState = () =>
    evalJson(`(() => {
      const btn = document.querySelector('[data-testid="play-pause-btn"]');
      const tc = (document.querySelector('.timecode-main')?.textContent || '').trim();
      if (!btn) return null;
      const isPlaying = btn.querySelectorAll('svg rect').length >= 2;
      return { isPlaying, tc };
    })()`)

  const stInit = await getPlayState()
  // Click Play button
  await clickSelector('[data-testid="play-pause-btn"]')
  const stAfterClickPlay = await waitFor(async () => {
    const s = await getPlayState()
    return s?.isPlaying ? s : null
  }, 'playback started after clicking play-pause-btn', 5000)

  await sleep(450)
  const stWhilePlaying = await getPlayState()

  // Blur play-pause button before pressing Space so Space doesn't double-fire button click + global shortcut
  await evalJson(`document.activeElement && typeof document.activeElement.blur === 'function' && document.activeElement.blur()`)
  await sleep(80)

  // Press Space to pause
  await pressKey({ key: ' ', code: 'Space', keyCode: 32, text: ' ' })
  const stAfterSpacePause = await waitFor(async () => {
    const s = await getPlayState()
    return s && !s.isPlaying ? s : null
  }, 'playback paused via Space hotkey', 5000)

  // Press Space again to resume, then Space once more to pause cleanly
  await pressKey({ key: ' ', code: 'Space', keyCode: 32, text: ' ' })
  const stAfterSpacePlay = await waitFor(async () => {
    const s = await getPlayState()
    return s?.isPlaying ? s : null
  }, 'playback resumed via Space hotkey', 5000)

  await pressKey({ key: ' ', code: 'Space', keyCode: 32, text: ' ' })
  const stFinalPaused = await waitFor(async () => {
    const s = await getPlayState()
    return s && !s.isPlaying ? s : null
  }, 'playback returned to paused via Space', 5000)

  assertCheck(
    'UI.05_playback_button_and_space_hotkey',
    Boolean(stInit && !stInit.isPlaying && stAfterClickPlay?.isPlaying && stAfterSpacePause && !stAfterSpacePause.isPlaying && stAfterSpacePlay?.isPlaying && stFinalPaused && !stFinalPaused.isPlaying),
    `tc=${stInit?.tc}->${stWhilePlaying?.tc}->${stFinalPaused?.tc}`
  )

  // =========================================================================
  // 6. Fullscreen Viewer Toggle via Real Keyboard `F` Hotkey
  // =========================================================================
  const normalRect = await getRect('[data-testid="preview-canvas"]')
  await evalJson(`document.activeElement && typeof document.activeElement.blur === 'function' && document.activeElement.blur()`)
  await sleep(80)

  await pressKey({ key: 'f', code: 'KeyF', keyCode: 70, text: 'f' })
  const fsEntered = await waitFor(
    () => evalJson(`Boolean(document.querySelector('main.preview-pane.preview-fullscreen'))`),
    'fullscreen viewer active after pressing F',
    5000
  )
  await sleep(250)
  const fsRect = await getRect('[data-testid="preview-canvas"]')
  await saveWindowScreenshot('ui_05_fullscreen_viewer.png')

  await pressKey({ key: 'f', code: 'KeyF', keyCode: 70, text: 'f' })
  const fsExited = await waitFor(
    () => evalJson(`!document.querySelector('main.preview-pane.preview-fullscreen')`),
    'fullscreen viewer exited after pressing F again',
    5000
  )

  const normalArea = (normalRect?.width || 0) * (normalRect?.height || 0)
  const fsArea = (fsRect?.width || 0) * (fsRect?.height || 0)
  assertCheck(
    'UI.06_fullscreen_viewer_f_hotkey',
    fsEntered && fsExited && fsArea > normalArea * 1.15,
    `normal=${Math.round(normalRect?.width || 0)}x${Math.round(normalRect?.height || 0)} fullscreen=${Math.round(fsRect?.width || 0)}x${Math.round(fsRect?.height || 0)}`
  )

  async function openTimelineAiToolsMenu() {
    for (let attempt = 0; attempt < 3; attempt++) {
      await clickSelector('[data-testid="btn-timeline-ai-tools"]')
      try {
        await waitFor(
          () => getRect('[data-testid="timeline-ai-tools-menu"]'),
          'timeline-ai-tools-menu open',
          1800
        )
        return
      } catch {
        await sleep(160)
      }
    }
    throw new Error('Failed to open timeline-ai-tools-menu after 3 attempts')
  }

  // =========================================================================
  // 7. Magic Bar (via Timeline AI Tools -> CommandPalette > Magic AI)
  // =========================================================================
  await openTimelineAiToolsMenu()
  await clickSelector('[data-testid="ai-tool-magic"]')
  const magicInputRect = await waitFor(async () => {
    const r = await getRect('[data-testid="magic-bar-input"]')
    return r && r.width > 0 && r.height > 0 ? r : null
  }, 'magic-bar-input visible', 6000)

  await clickSelector('[data-testid="magic-bar-input"]')
  const testPrompt = 'Add 0.4s dissolve transitions on V1'
  await cdp.send('Input.insertText', { text: testPrompt })
  await sleep(150)
  const typedVal = await evalJson(`document.querySelector('[data-testid="magic-bar-input"]')?.value || ''`)

  // Toggle effort chip: low -> high -> medium
  let effortOk = true
  for (const lvl of ['low', 'high', 'medium']) {
    await clickSelector(`[data-testid="magic-effort-${lvl}"]`)
    const state = await waitFor(async () => {
      return evalJson(`(() => {
        const btn = document.querySelector('[data-testid="magic-effort-${lvl}"]');
        if (!btn || !btn.classList.contains('active')) return null;
        return { active: true, stored: window.localStorage.getItem('directcut.magicEffort.v1') };
      })()`)
    }, `magic effort ${lvl} active`, 5000)
    if (!state?.active || state.stored !== lvl) effortOk = false
  }

  // Toggle engine mode switcher: local -> api -> cli -> local
  let engineOk = true
  const engineTrail = []
  for (const tier of ['local', 'api', 'cli', 'local']) {
    await clickSelector(`[data-testid="magic-engine-${tier}"]`)
    const active = await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="magic-engine-${tier}"]')?.classList.contains('active'))`),
      `magic engine tier ${tier} active`,
      5000
    )
    if (!active) engineOk = false
    engineTrail.push(tier)
  }

  await saveWindowScreenshot('ui_06_magic_bar.png')

  // Close Magic Bar via Escape
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  let magicClosed = await evalJson(`!document.querySelector('[data-testid="magic-bar-input"]')`)
  if (!magicClosed) {
    // If input had open sub-popover, press Escape once more
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    magicClosed = await waitFor(
      () => evalJson(`!document.querySelector('[data-testid="magic-bar-input"]')`),
      'magic bar closed via Escape',
      5000
    )
  }

  assertCheck(
    'UI.07_magic_bar_input_effort_and_engine_modes',
    magicInputRect.width > 0 && typedVal.includes(testPrompt) && effortOk && engineOk && magicClosed,
    `input=${Math.round(magicInputRect.width)}x${Math.round(magicInputRect.height)} effort=low>high>medium engine=${engineTrail.join('>')}`
  )

  // =========================================================================
  // 8. Embedded Export Delivery Page + Inline Preview Canvas Verification
  // =========================================================================
  await clickSelector('[data-testid="stage-deliver"]')
  const exportUi = await waitFor(async () => {
    return evalJson(`(() => {
      const modal = document.querySelector('[data-testid="export-modal"]');
      if (!modal) return null;
      const canvas = modal.querySelector('.export-preview-stage canvas');
      const scrubber = modal.querySelector('.export-preview-scrub input[type="range"]');
      if (!canvas || !scrubber) return null;
      const r = canvas.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return {
        w: Math.round(r.width),
        h: Math.round(r.height),
        hasScrubber: true,
        noBackdrop: !modal.closest('.modal-backdrop')
      };
    })()`)
  }, 'embedded export delivery page and inline preview visible', 10000)

  // Wait for export page inline preview frame to render non-black pixels
  const exportPreviewCap = await waitFor(async () => {
    const cap = await captureElementPixels('[data-testid="export-modal"] .export-preview-stage canvas')
    if (cap.stats.nonBlackRatio > 0.05 && cap.stats.stdLuma > 3) return cap
    return null
  }, 'export page inline preview rendered pixels', 12000, 250)

  await saveWindowScreenshot('ui_04_export_modal.png')

  await clickSelector('[data-testid="stage-edit"]')
  const exportClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="export-modal"]')`),
    'returned from deliver export page to edit stage',
    6000
  )

  assertCheck(
    'UI.08_export_modal_and_inline_preview',
    Boolean(exportUi?.hasScrubber && exportUi?.noBackdrop && exportPreviewCap && exportClosed),
    `embedded=${exportUi?.noBackdrop} previewCanvas=${exportUi.w}x${exportUi.h} nonBlk=${(exportPreviewCap.stats.nonBlackRatio * 100).toFixed(1)}% std=${exportPreviewCap.stats.stdLuma.toFixed(1)}`
  )

  // =========================================================================
  // 9. Embedded Version History Page (Deliver > Versions) & Script View (Edit > Script)
  // =========================================================================
  await clickSelector('[data-testid="stage-deliver"]')
  await clickSelector('[data-testid="mode-versions"]')
  const versionsInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="versions-modal"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 100 || r.height <= 80) return null;
      return { width: r.width, height: r.height, noBackdrop: !el.closest('.modal-backdrop') };
    })()`)
  }, 'embedded versions page visible', 8000)
  await saveWindowScreenshot('ui_07_versions_modal.png')
  await clickSelector('[data-testid="stage-edit"]')
  const versionsClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="versions-modal"]')`),
    'versions page unmounted on return to edit stage',
    6000
  )

  await clickSelector('[data-testid="mode-edit-script"]')
  const transcriptInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="transcript-panel"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 100 || r.height <= 80) return null;
      const bd = el.closest('.modal-backdrop');
      const bdStyle = bd ? getComputedStyle(bd) : null;
      const noDimBackdrop = !bd || (bdStyle.position === 'static' && (bdStyle.backgroundColor === 'rgba(0, 0, 0, 0)' || bdStyle.backgroundColor === 'transparent'));
      return { width: r.width, height: r.height, noDimBackdrop };
    })()`)
  }, 'embedded transcript subview visible without dark backdrop', 8000)
  await saveWindowScreenshot('ui_08_transcript_panel.png')
  await clickSelector('[data-testid="mode-edit-timeline"]')
  const transcriptClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="transcript-panel"]')`),
    'returned to timeline from transcript subview',
    5000
  )

  assertCheck(
    'UI.09_versions_modal_and_transcript_panel',
    Boolean(versionsInfo?.noBackdrop && versionsClosed && transcriptInfo?.noDimBackdrop && transcriptClosed),
    `versions=${Math.round(versionsInfo.width)}x${Math.round(versionsInfo.height)}(embedded=${versionsInfo.noBackdrop}) transcript=${Math.round(transcriptInfo.width)}x${Math.round(transcriptInfo.height)}(noDim=${transcriptInfo.noDimBackdrop})`
  )

  // =========================================================================
  // 10. Embedded Visual Gallery Subview (6 Tabs) & Embedded Multicam Subview
  // =========================================================================
  await clickSelector('[data-testid="mode-edit-gallery"]')
  const galleryInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="gallery-modal"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 100 || r.height <= 80) return null;
      return { width: r.width, height: r.height, noBackdrop: !el.closest('.modal-backdrop') };
    })()`)
  }, 'embedded gallery subview visible', 8000)

  const galleryTabSpecs = [
    { id: 'fx', prefix: 'gallery-fx-', expected: 44 },
    { id: 'transitions', prefix: 'gallery-tr-', expected: 32 },
    { id: 'looks', prefix: 'gallery-look-', expected: 36 },
    { id: 'layouts', prefix: 'gallery-layout-', expected: 8 },
    { id: 'text_anim', prefix: 'gallery-text-anim-', expected: 12 },
    { id: 'audio', prefix: 'gallery-audio-', expected: 30 }
  ]
  const galleryCounts = {}
  let galleryTabsOk = true
  for (const spec of galleryTabSpecs) {
    await clickSelector(`[data-testid="gallery-tab-${spec.id}"]`)
    const cnt = await waitFor(async () => {
      return evalJson(`(() => {
        const btn = document.querySelector('[data-testid="gallery-tab-${spec.id}"]');
        if (!btn || !btn.classList.contains('active')) return null;
        const n = document.querySelectorAll('[data-testid^="${spec.prefix}"]').length;
        return n >= ${spec.expected} ? n : null;
      })()`)
    }, `gallery tab ${spec.id} >= ${spec.expected} cards`, 8000)
    galleryCounts[spec.id] = cnt
    if (cnt !== spec.expected) galleryTabsOk = false
  }
  await clickSelector('[data-testid="gallery-tab-text_anim"]')
  await clickSelector('[data-testid="gallery-text-anim-mask_reveal"]')
  await sleep(160)
  await clickSelector('[data-testid="gallery-tab-fx"]')
  await sleep(180)
  await saveWindowScreenshot('ui_09_gallery_modal.png')

  await clickSelector('[data-testid="mode-edit-multicam"]')
  const galleryClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="gallery-modal"]')`),
    'gallery subview switched to multicam',
    5000
  )
  const multicamInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="multicam-modal"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 100 || r.height <= 80) return null;
      return { width: r.width, height: r.height, noBackdrop: !el.closest('.modal-backdrop') };
    })()`)
  }, 'embedded multicam subview visible', 8000)
  await saveWindowScreenshot('ui_10_multicam_modal.png')
  await clickSelector('[data-testid="mode-edit-timeline"]')
  const multicamClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="multicam-modal"]')`),
    'returned to timeline from multicam subview',
    5000
  )

  assertCheck(
    'UI.10_gallery_modal_5_tabs_and_multicam_modal',
    Boolean(galleryInfo?.noBackdrop && galleryTabsOk && galleryClosed && multicamInfo?.noBackdrop && multicamClosed),
    `gallery=${Math.round(galleryInfo.width)}x${Math.round(galleryInfo.height)}(embedded=${galleryInfo.noBackdrop}) tabs(fx=${galleryCounts.fx},tr=${galleryCounts.transitions},looks=${galleryCounts.looks},layouts=${galleryCounts.layouts},text_anim=${galleryCounts.text_anim},audio=${galleryCounts.audio}) multicam=${Math.round(multicamInfo.width)}x${Math.round(multicamInfo.height)}(embedded=${multicamInfo.noBackdrop})`
  )

  // =========================================================================
  // 11. Layout Audit: Zero Overlap, Zero Horizontal Overflow & Dark Select
  // =========================================================================
  const collectLayoutMetrics = () =>
    evalJson(`(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const tb = document.querySelector('header.dc-titlebar');
      const tlBar = document.querySelector('.timeline-toolbar');
      const lib = document.querySelector('[data-testid="media-library-pane"]');
      const prv = document.querySelector('main.preview-pane');
      const insp = document.querySelector('[data-testid="inspector-pane"]');
      const tbBtns = Array.from(document.querySelectorAll('header.dc-titlebar button'))
        .map(el => ({ id: el.getAttribute('data-testid') || el.className, r: el.getBoundingClientRect() }))
        .filter(x => x.r.width > 0 && x.r.height > 0);
      const maxTopBtnRight = tbBtns.reduce((m, x) => Math.max(m, x.r.right), 0);
      const lr = lib ? lib.getBoundingClientRect() : null;
      const pr = prv ? prv.getBoundingClientRect() : null;
      const ir = insp ? insp.getBoundingClientRect() : null;
      return {
        vw, vh,
        tbOverflow: tb ? tb.scrollWidth - tb.clientWidth : 999,
        tlBarOverflow: tlBar ? tlBar.scrollWidth - tlBar.clientHeight * 0 - tlBar.clientWidth : 999,
        libOverflow: lib ? lib.scrollWidth - lib.clientWidth : 999,
        inspOverflow: insp ? insp.scrollWidth - insp.clientWidth : 999,
        maxTopBtnRight: Math.round(maxTopBtnRight),
        winOverlayMargin: Math.round(vw - maxTopBtnRight),
        topBtnsFitOverlay: maxTopBtnRight <= vw - 136,
        panesNoOverlap: Boolean(lr && pr && ir && lr.right <= pr.left + 2 && pr.right <= ir.left + 2)
      };
    })()`)

  const defaultLayout = await collectLayoutMetrics()

  // Simulate 1280x720 narrow desktop viewport
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(220)
  const narrowLayout = await collectLayoutMetrics()
  const phase1ToolbarAudit = await evalJson(`(() => {
    const tlBar = document.querySelector('.timeline-toolbar');
    if (!tlBar) return null;
    const tbRect = tlBar.getBoundingClientRect();
    const ids = ['toggle-frame-quantize', 'toggle-magnetic-timeline', 'toggle-linkage', 'btn-merge-clips'];
    const found = {};
    for (const id of ids) {
      const el = document.querySelector('[data-testid="' + id + '"]');
      if (!el) return { missing: id };
      const r = el.getBoundingClientRect();
      found[id] = {
        w: Math.round(r.width),
        h: Math.round(r.height),
        active: el.classList.contains('active'),
        disabled: Boolean(el.disabled),
        inBounds: r.width > 0 && r.height > 0 && r.left >= tbRect.left - 1 && r.right <= tbRect.right + 1 && r.top >= tbRect.top - 1 && r.bottom <= tbRect.bottom + 1
      };
    }
    const btns = Array.from(tlBar.querySelectorAll('button')).map((b) => {
      const r = b.getBoundingClientRect();
      return { text: (b.textContent || '').trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
    }).filter((b) => b.w > 0 && b.h > 0);
    let overlapCount = 0;
    let maxBtnH = 0;
    for (let i = 0; i < btns.length; i++) {
      maxBtnH = Math.max(maxBtnH, btns[i].h);
      for (let j = i + 1; j < btns.length; j++) {
        const a = btns[i];
        const b = btns[j];
        const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        if (yOverlap > 2 && xOverlap > 1) overlapCount++;
      }
    }
    return {
      overflow: Math.round(tlBar.scrollWidth - tlBar.clientWidth),
      overlapCount,
      maxBtnH: Math.round(maxBtnH),
      found
    };
  })()`)
  await saveWindowScreenshot('ui_11_layout_1280x720.png')
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  await sleep(180)

  // Verify Phase 1 timeline toolbar toggles respond to real clicks and restore cleanly
  const phase1ToggleResults = {}
  for (const tid of ['toggle-frame-quantize', 'toggle-magnetic-timeline', 'toggle-linkage']) {
    const before = await evalJson(`Boolean(document.querySelector('[data-testid="${tid}"]')?.classList.contains('active'))`)
    await clickSelector(`[data-testid="${tid}"]`)
    const afterRes = await waitFor(
      () => evalJson(`(() => {
        const el = document.querySelector('[data-testid="${tid}"]');
        if (!el) return null;
        const cur = el.classList.contains('active');
        return cur !== ${JSON.stringify(before)} ? { active: cur } : null;
      })()`),
      `${tid} toggled`,
      4000
    )
    // Restore original toggle state
    await clickSelector(`[data-testid="${tid}"]`)
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="${tid}"]')?.classList.contains('active')) === ${JSON.stringify(before)}`),
      `${tid} restored`,
      4000
    )
    phase1ToggleResults[tid] = { before, after: afterRes.active }
  }
  const phase1ControlsOk = Boolean(
    phase1ToolbarAudit &&
      !phase1ToolbarAudit.missing &&
      phase1ToolbarAudit.overflow <= 2 &&
      phase1ToolbarAudit.overlapCount === 0 &&
      phase1ToolbarAudit.maxBtnH <= 32 &&
      ['toggle-frame-quantize', 'toggle-magnetic-timeline', 'toggle-linkage', 'btn-merge-clips'].every(
        (id) => phase1ToolbarAudit.found?.[id]?.inBounds
      ) &&
      phase1ToolbarAudit.found?.['btn-merge-clips']?.disabled === true &&
      Object.keys(phase1ToggleResults).length === 3
  )
  assertCheck(
    'UI.15_phase1_timeline_toggles_and_merge_1280x720',
    phase1ControlsOk,
    phase1ToolbarAudit?.missing
      ? `missing=${phase1ToolbarAudit.missing}`
      : `ov=${phase1ToolbarAudit?.overflow} overlap=${phase1ToolbarAudit?.overlapCount} maxH=${phase1ToolbarAudit?.maxBtnH} toggles=${JSON.stringify(phase1ToggleResults)}`
  )

  // Inspect unified CommandPalette > Magic AI button geometry (no wrapped tall buttons, no horizontal overflow)
  await openTimelineAiToolsMenu()
  await clickSelector('[data-testid="ai-tool-magic"]')
  await waitFor(() => getRect('[data-testid="magic-bar-input"]'), 'magic bar open for layout audit', 5000)
  const magicAudit = await evalJson(`(() => {
    const shell = document.querySelector('.dc-cmdk-card');
    if (!shell) return null;
    const sr = shell.getBoundingClientRect();
    const btns = Array.from(shell.querySelectorAll('.dc-cmdk-topbar button, .dc-cmdk-magic-controls button'));
    const maxBtnH = btns.reduce((m, b) => Math.max(m, b.getBoundingClientRect().height), 0);
    const maxBtnRight = btns.reduce((m, b) => Math.max(m, b.getBoundingClientRect().right), 0);
    return {
      overflow: shell.scrollWidth - shell.clientWidth,
      maxBtnH: Math.round(maxBtnH),
      rightOk: maxBtnRight <= sr.right + 1
    };
  })()`)
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  await waitFor(() => evalJson(`!document.querySelector('[data-testid="magic-bar-input"]')`), 'magic bar closed after layout audit', 5000)

  // Inspect TranscriptEditorPanel dark select background (never bright white in dark theme)
  await clickSelector('[data-testid="mode-edit-script"]')
  await waitFor(() => getRect('[data-testid="transcript-panel"]'), 'transcript open for select audit', 5000)
  const selectBg = await evalJson(`(() => {
    const sel = document.querySelector('[data-testid="transcript-panel"] select.inspector-select');
    if (!sel) return null;
    const bg = getComputedStyle(sel).backgroundColor;
    const m = bg.match(/\\d+/g);
    if (!m || m.length < 3) return { bg, luma: 255 };
    const [r, g, b] = m.map(Number);
    return { bg, luma: Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b) };
  })()`)
  await clickSelector('[data-testid="mode-edit-timeline"]')
  await waitFor(() => evalJson(`!document.querySelector('[data-testid="transcript-panel"]')`), 'transcript closed after audit', 5000)

  // Click a clip on timeline V1 to verify selected clip inspector layout
  const tlRectForClick = await getRect('[data-testid="timeline-canvas-wrap"]')
  if (tlRectForClick && tlRectForClick.width > 120) {
    await clickAt(tlRectForClick.x + 80, tlRectForClick.y + 36 + 56 + 28)
    await sleep(220)
  }
  const inspClipOverflow = await evalJson(`(() => {
    const insp = document.querySelector('[data-testid="inspector-pane"]');
    return insp ? insp.scrollWidth - insp.clientWidth : 999;
  })()`)
  await saveWindowScreenshot('ui_12_inspector_selected_clip.png')

  const layoutAuditOk =
    defaultLayout.tbOverflow <= 2 &&
    defaultLayout.tlBarOverflow <= 2 &&
    defaultLayout.libOverflow <= 2 &&
    defaultLayout.inspOverflow <= 2 &&
    defaultLayout.topBtnsFitOverlay &&
    defaultLayout.panesNoOverlap &&
    narrowLayout.tbOverflow <= 2 &&
    narrowLayout.tlBarOverflow <= 2 &&
    narrowLayout.libOverflow <= 2 &&
    narrowLayout.inspOverflow <= 2 &&
    narrowLayout.topBtnsFitOverlay &&
    narrowLayout.panesNoOverlap &&
    Boolean(magicAudit && magicAudit.overflow <= 2 && magicAudit.maxBtnH <= 34 && magicAudit.rightOk) &&
    Boolean(selectBg && selectBg.luma < 100) &&
    inspClipOverflow <= 2

  assertCheck(
    'UI.12_layout_audit_zero_overlap_and_overflow',
    layoutAuditOk,
    `def(${defaultLayout.vw}x${defaultLayout.vh}:tb=${defaultLayout.tbOverflow},tl=${defaultLayout.tlBarOverflow},lib=${defaultLayout.libOverflow},insp=${defaultLayout.inspOverflow},margin=${defaultLayout.winOverlayMargin}px,noOv=${defaultLayout.panesNoOverlap}) 1280x720(tb=${narrowLayout.tbOverflow},tl=${narrowLayout.tlBarOverflow},lib=${narrowLayout.libOverflow},insp=${narrowLayout.inspOverflow},margin=${narrowLayout.winOverlayMargin}px,noOv=${narrowLayout.panesNoOverlap}) magic(ov=${magicAudit?.overflow},h=${magicAudit?.maxBtnH},rightOk=${magicAudit?.rightOk}) selectLuma=${selectBg?.luma} inspClipOv=${inspClipOverflow}`
  )

  // =========================================================================
  // 11b. Phase 2 Multi-Timeline Tabs, 8 Blend Modes & Flip H/V Controls
  // =========================================================================
  // Ensure a visual clip is selected and Inspector video tab is active
  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="select-blend-mode"]'))`))) {
    const videoTabBtn = await getRect('[data-testid="inspector-tab-video"]')
    if (videoTabBtn && videoTabBtn.width > 0) {
      await clickSelector('[data-testid="inspector-tab-video"]')
      await sleep(160)
    }
    if (!(await evalJson(`Boolean(document.querySelector('[data-testid="select-blend-mode"]'))`)) && tlRectForClick) {
      await clickAt(tlRectForClick.x + 80, tlRectForClick.y + 36 + 56 * 2 + 28)
      await sleep(180)
      if (await getRect('[data-testid="inspector-tab-video"]')) {
        await clickSelector('[data-testid="inspector-tab-video"]')
        await sleep(160)
      }
    }
  }

  const blendAndFlipAudit = await evalJson(`(() => {
    const sel = document.querySelector('[data-testid="select-blend-mode"]');
    const fh = document.querySelector('[data-testid="btn-flip-h"]');
    const fv = document.querySelector('[data-testid="btn-flip-v"]');
    const insp = document.querySelector('[data-testid="inspector-pane"]');
    if (!sel || !fh || !fv || !insp) return null;
    const ir = insp.getBoundingClientRect();
    const sr = sel.getBoundingClientRect();
    const fhr = fh.getBoundingClientRect();
    const fvr = fv.getBoundingClientRect();
    const opts = Array.from(sel.querySelectorAll('option')).map((o) => o.value);
    return {
      optionCount: opts.length,
      opts,
      selVal: sel.value,
      fhActive: fh.classList.contains('active'),
      fvActive: fv.classList.contains('active'),
      noOverflow: sr.right <= ir.right + 1 && fhr.right <= ir.right + 1 && fvr.right <= ir.right + 1 && fhr.right <= fvr.left + 1
    };
  })()`)

  // Interact with Blend Mode select and Flip H/V buttons then restore
  let blendFlipInteractOk = false
  if (blendAndFlipAudit && blendAndFlipAudit.optionCount === 8) {
    await evalJson(`(() => {
      const sel = document.querySelector('[data-testid="select-blend-mode"]');
      if (!sel) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      if (setter) setter.call(sel, 'multiply');
      else sel.value = 'multiply';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`)
    const mulVal = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="select-blend-mode"]')?.value === 'multiply'`),
      'blend mode changed to multiply',
      4000
    )
    await evalJson(`(() => {
      const sel = document.querySelector('[data-testid="select-blend-mode"]');
      if (!sel) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      if (setter) setter.call(sel, 'normal');
      else sel.value = 'normal';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`)

    await clickSelector('[data-testid="btn-flip-h"]')
    const fhToggled = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="btn-flip-h"]')?.classList.contains('active') !== ${JSON.stringify(blendAndFlipAudit.fhActive)}`),
      'btn-flip-h toggled',
      4000
    )
    await clickSelector('[data-testid="btn-flip-h"]')

    await clickSelector('[data-testid="btn-flip-v"]')
    const fvToggled = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="btn-flip-v"]')?.classList.contains('active') !== ${JSON.stringify(blendAndFlipAudit.fvActive)}`),
      'btn-flip-v toggled',
      4000
    )
    await clickSelector('[data-testid="btn-flip-v"]')

    blendFlipInteractOk = Boolean(mulVal && fhToggled && fvToggled)
  }

  // Multi-timeline tabs: create second timeline, check 1280x720 zero-overflow/overlap, switch back, delete extra
  const initTabs = await evalJson(`Array.from(document.querySelectorAll('[data-testid^="timeline-tab-"]')).map((el) => ({
    id: (el.getAttribute('data-testid') || '').replace('timeline-tab-', ''),
    active: el.getAttribute('data-active') === 'true'
  }))`)
  await clickSelector('[data-testid="btn-add-timeline"]')
  const twoTabs = await waitFor(async () => {
    return evalJson(`(() => {
      const tabs = Array.from(document.querySelectorAll('[data-testid^="timeline-tab-"]')).map((el) => ({
        id: (el.getAttribute('data-testid') || '').replace('timeline-tab-', ''),
        active: el.getAttribute('data-active') === 'true'
      }));
      return tabs.length >= 2 ? tabs : null;
    })()`)
  }, 'second timeline tab created', 5000)

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(200)
  const tabsBar1280Audit = await evalJson(`(() => {
    const bar = document.querySelector('[data-testid="timeline-tabs-bar"]');
    if (!bar) return null;
    const br = bar.getBoundingClientRect();
    const items = Array.from(bar.querySelectorAll('.timeline-tab-pill, .timeline-tabs-action-btn'))
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    let overlaps = 0;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1) {
          overlaps++;
        }
      }
    }
    return {
      overflow: Math.round(bar.scrollWidth - bar.clientWidth),
      overlaps,
      inBounds: br.width > 0 && br.height > 0 && items.every((r) => r.right <= br.right + 2)
    };
  })()`)
  await saveWindowScreenshot('ui_16_phase2_timelines_1280x720.png')
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  await sleep(180)

  const firstTab = (twoTabs || []).find((t) => !t.active) || twoTabs?.[0]
  const firstTabId = firstTab?.id || ''
  const secondTab = (twoTabs || []).find((t) => t.id !== firstTabId) || twoTabs?.[1]
  if (firstTabId) {
    await clickSelector(`[data-testid="timeline-tab-${firstTabId}"]`)
    await waitFor(
      () => evalJson(`document.querySelector('[data-testid="timeline-tab-${firstTabId}"]')?.getAttribute('data-active') === 'true'`),
      'switched back to first timeline tab',
      4000
    )
  }
  if (secondTab?.id) {
    await clickSelector(`[data-testid="btn-delete-timeline-${secondTab.id}"]`)
    await waitFor(
      () => evalJson(`document.querySelectorAll('[data-testid^="timeline-tab-"]').length === 1`),
      'extra timeline tab deleted cleanly',
      4000
    )
  }

  const phase2UiOk = Boolean(
    blendAndFlipAudit &&
      blendAndFlipAudit.optionCount === 8 &&
      blendAndFlipAudit.noOverflow &&
      blendFlipInteractOk &&
      twoTabs &&
      twoTabs.length === 2 &&
      tabsBar1280Audit &&
      tabsBar1280Audit.overflow <= 2 &&
      tabsBar1280Audit.overlaps === 0 &&
      tabsBar1280Audit.inBounds
  )
  assertCheck(
    'UI.16_phase2_multi_timeline_blend_and_flip',
    phase2UiOk,
    `blendOpts=${blendAndFlipAudit?.optionCount} flipInteract=${blendFlipInteractOk} tabs=${twoTabs?.length} bar1280(ov=${tabsBar1280Audit?.overflow},overlaps=${tabsBar1280Audit?.overlaps})`
  )

  // =========================================================================
  // 12. Timeline Auto-Follow Video Load & Seek Viewport Follow
  // =========================================================================
  for (let zi = 0; zi < 6; zi++) {
    await clickSelector('.timeline-zoom-group button[title="Zoom In"]')
  }
  await sleep(180)
  const initialThumbLeft = await evalJson(`parseFloat(document.querySelector('.tl-zoom-scrollbar-thumb')?.style.left || '0')`)

  // Jump playhead via timecode input to near-end video (00:00:06:15) and assert timeline scrolls to reveal it
  await clickSelector('.timecode-clickable')
  await waitFor(() => getRect('input.timecode-input'), 'timecode input visible for seek follow', 4000)
  await cdp.send('Input.insertText', { text: '00:00:06:15' })
  await pressKey({ key: 'Enter', code: 'Enter', keyCode: 13 })
  const thumbRight = await waitFor(async () => {
    const left = await evalJson(`parseFloat(document.querySelector('.tl-zoom-scrollbar-thumb')?.style.left || '0')`)
    return Number.isFinite(left) && left > Math.max(15, initialThumbLeft + 12) ? left : null
  }, 'timeline auto-scrolled horizontally to distant video', 5000)

  // Jump back to 00:00:00:00 and assert timeline auto-scrolls back to start
  await clickSelector('.timecode-clickable')
  await waitFor(() => getRect('input.timecode-input'), 'timecode input visible for return seek', 4000)
  await cdp.send('Input.insertText', { text: '00:00:00:00' })
  await pressKey({ key: 'Enter', code: 'Enter', keyCode: 13 })
  const thumbBackRes = await waitFor(async () => {
    const left = await evalJson(`parseFloat(document.querySelector('.tl-zoom-scrollbar-thumb')?.style.left || '0')`)
    return Number.isFinite(left) && left < 5 ? { left } : null
  }, 'timeline auto-scrolled back to start clip', 5000)
  const thumbBack = thumbBackRes.left

  assertCheck(
    'UI.13_timeline_auto_follow_video_load_and_seek',
    thumbRight > initialThumbLeft + 12 && thumbBack < 5,
    `thumbLeft=${initialThumbLeft.toFixed(1)}%->${thumbRight.toFixed(1)}%->${thumbBack.toFixed(1)}%`
  )

  // =========================================================================
  // 13. Track Headers Full Content Height & Bottom Scroll Visibility (No Clipping)
  // =========================================================================
  await clickSelector('.timeline-toolbar button[title="+ V"]')
  await sleep(100)
  await clickSelector('.timeline-toolbar button[title="+ A"]')
  await sleep(160)

  const headerScrollAudit = await evalJson(`(() => {
    const body = document.querySelector('.timeline-body');
    const headers = document.querySelector('.track-headers');
    const wrap = document.querySelector('.timeline-canvas-wrap');
    const rows = Array.from(document.querySelectorAll('.track-header-row'));
    if (!body || !headers || !wrap || rows.length === 0) return null;
    body.scrollTop = Math.max(0, body.scrollHeight - body.clientHeight);
    const bodyRect = body.getBoundingClientRect();
    const lastRow = rows[rows.length - 1];
    const lastRect = lastRow.getBoundingClientRect();
    return {
      rowCount: rows.length,
      bodyClientH: Math.round(body.clientHeight),
      headersH: Math.round(headers.offsetHeight),
      wrapMinH: Math.round(parseFloat(wrap.style.minHeight || '0')),
      lastText: (lastRow.textContent || '').replace(/\\s+/g, ' ').trim(),
      lastTop: Math.round(lastRect.top),
      lastBottom: Math.round(lastRect.bottom),
      bodyTop: Math.round(bodyRect.top),
      bodyBottom: Math.round(bodyRect.bottom)
    };
  })()`)

  // Restore scrollTop to 0 cleanly
  await evalJson(`(() => { const body = document.querySelector('.timeline-body'); if (body) body.scrollTop = 0; })()`)

  const headersOk = Boolean(
    headerScrollAudit &&
      headerScrollAudit.headersH >= headerScrollAudit.wrapMinH - 4 &&
      headerScrollAudit.headersH > headerScrollAudit.bodyClientH &&
      headerScrollAudit.lastBottom > headerScrollAudit.bodyTop &&
      headerScrollAudit.lastTop >= headerScrollAudit.bodyTop - 2 &&
      headerScrollAudit.lastBottom <= headerScrollAudit.bodyBottom + 4
  )
  assertCheck(
    'UI.14_track_headers_full_height_scroll_alignment',
    headersOk,
    headerScrollAudit
      ? `rows=${headerScrollAudit.rowCount} headersH=${headerScrollAudit.headersH} wrapMinH=${headerScrollAudit.wrapMinH} bodyH=${headerScrollAudit.bodyClientH} last="${headerScrollAudit.lastText}" [${headerScrollAudit.lastTop}..${headerScrollAudit.lastBottom}] in [${headerScrollAudit.bodyTop}..${headerScrollAudit.bodyBottom}]`
      : 'missing timeline elements'
  )

  // =========================================================================
  // 14. Phase 3: 15-Lang Text Presets, Backdrop, Writing Dir, Emoji & Shape
  // =========================================================================
  await clickSelector('[data-testid="dock-tab-text"]')
  const presetCardsCount = await waitFor(
    () => evalJson(`(() => { const n = document.querySelectorAll('[data-testid^="dock-title-preset-"]').length; return n === 15 ? n : null; })()`),
    '15 multilingual title preset cards visible',
    5000
  )
  await clickSelector('[data-testid="dock-title-preset-arabic"]')
  await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="select-title-preset"]'))`),
    'arabic title preset inserted and selected in inspector',
    5000
  )

  const textAudit = await evalJson(`(() => {
    const presetSel = document.querySelector('[data-testid="select-title-preset"]');
    const dirSel = document.querySelector('[data-testid="select-writing-direction"]');
    const bdToggle = document.querySelector('[data-testid="toggle-title-backdrop"]');
    const emojiBtns = document.querySelectorAll('[data-testid^="btn-emoji-insert-"]');
    const ta = document.querySelector('[data-testid="inspector-pane"] textarea.inspector-textarea');
    if (!presetSel || !dirSel || !bdToggle || !ta) return null;
    return {
      presetVal: presetSel.value,
      presetOptions: presetSel.querySelectorAll('option').length,
      dirVal: dirSel.value,
      dirOptions: dirSel.querySelectorAll('option').length,
      bdChecked: bdToggle.checked,
      emojiCount: emojiBtns.length,
      textBefore: ta.value
    };
  })()`)

  // Ensure backdrop is toggled ON so all 5 sub-controls render and verify zero overflow
  if (textAudit && !textAudit.bdChecked) {
    await clickSelector('[data-testid="toggle-title-backdrop"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="input-backdrop-color"]'))`), 'backdrop controls visible', 4000)
  }
  const backdropControlsOk = await evalJson(`(() => {
    const ids = ['input-backdrop-color', 'input-backdrop-opacity', 'input-backdrop-padding-x', 'input-backdrop-padding-y', 'input-backdrop-radius'];
    return ids.every((id) => Boolean(document.querySelector('[data-testid="' + id + '"]')));
  })()`)

  // Insert sparkles emoji via quick button & switch writing direction
  await clickSelector('[data-testid="btn-emoji-insert-sparkles"]')
  const textAfterEmoji = await waitFor(
    () => evalJson(`(() => { const v = document.querySelector('[data-testid="inspector-pane"] textarea.inspector-textarea')?.value || ''; return v.includes('✨') ? v : null; })()`),
    'sparkles emoji inserted into title textarea',
    4000
  )
  await evalJson(`(() => {
    const sel = document.querySelector('[data-testid="select-writing-direction"]');
    if (!sel) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    if (setter) setter.call(sel, 'ltr');
    else sel.value = 'ltr';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  })()`)
  const dirChanged = await waitFor(
    () => evalJson(`document.querySelector('[data-testid="select-writing-direction"]')?.value === 'ltr'`),
    'writing direction changed to ltr',
    4000
  )

  // Switch to Shapes dock tab, insert Star shape, and audit all shape params
  await clickSelector('[data-testid="dock-tab-shapes"]')
  await clickSelector('[data-testid="dock-shape-star"]')
  await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="input-shape-points"]'))`),
    'star shape inserted and selected in inspector',
    5000
  )
  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="toggle-shape-gradient"]')?.checked)`))) {
    await clickSelector('[data-testid="toggle-shape-gradient"]')
  }
  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="toggle-shape-stroke"]')?.checked)`))) {
    await clickSelector('[data-testid="toggle-shape-stroke"]')
  }
  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="toggle-shape-shadow"]')?.checked)`))) {
    await clickSelector('[data-testid="toggle-shape-shadow"]')
  }
  await sleep(160)

  const shapeControlsAudit = await evalJson(`(() => {
    const ids = [
      'input-shape-points',
      'input-shape-inner-ratio',
      'toggle-shape-gradient',
      'input-shape-fill-end-color',
      'input-shape-gradient-angle',
      'toggle-shape-stroke',
      'input-shape-stroke-color',
      'input-shape-stroke-width',
      'toggle-shape-shadow',
      'input-shape-shadow-color',
      'input-shape-shadow-opacity',
      'input-shape-shadow-blur',
      'input-shape-shadow-distance'
    ];
    const insp = document.querySelector('[data-testid="inspector-pane"]');
    const missing = ids.filter((id) => !document.querySelector('[data-testid="' + id + '"]'));
    return {
      ok: missing.length === 0,
      missing,
      inspOverflow: insp ? Math.round(insp.scrollWidth - insp.clientWidth) : 999
    };
  })()`)

  // Audit 1280x720 with active Phase 3 controls & capture final verification PNG
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(240)
  const final1280Overflow = await evalJson(`(() => {
    const insp = document.querySelector('[data-testid="inspector-pane"]');
    const tb = document.querySelector('header.dc-titlebar');
    const tl = document.querySelector('.timeline-toolbar');
    const tabs = document.querySelector('[data-testid="timeline-tabs-bar"]');
    return {
      insp: insp ? Math.round(insp.scrollWidth - insp.clientWidth) : 999,
      tb: tb ? Math.round(tb.scrollWidth - tb.clientWidth) : 999,
      tl: tl ? Math.round(tl.scrollWidth - tl.clientWidth) : 999,
      tabs: tabs ? Math.round(tabs.scrollWidth - tabs.clientWidth) : 999
    };
  })()`)
  const finalShot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  const finalShotPath = 'C:\\Users\\admin\\.gemini\\antigravity\\brain\\ad484bfc-ffa4-48a9-ad10-a3aad1376544\\wave4_ui_final.png'
  mkdirSync(dirname(finalShotPath), { recursive: true })
  writeFileSync(finalShotPath, Buffer.from(finalShot.data || '', 'base64'))
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  await sleep(180)

  const phase3UiOk = Boolean(
    presetCardsCount === 15 &&
      textAudit &&
      textAudit.presetVal === 'arabic' &&
      textAudit.presetOptions === 16 &&
      textAudit.emojiCount === 8 &&
      backdropControlsOk &&
      Boolean(textAfterEmoji) &&
      dirChanged &&
      shapeControlsAudit?.ok &&
      shapeControlsAudit.inspOverflow <= 2 &&
      final1280Overflow.insp <= 2 &&
      final1280Overflow.tb <= 2 &&
      final1280Overflow.tl <= 2 &&
      final1280Overflow.tabs <= 2
  )
  assertCheck(
    'UI.17_phase3_multilang_presets_backdrop_emoji_and_shape',
    phase3UiOk,
    `presets=${presetCardsCount} emoji=${textAudit?.emojiCount} bd=${backdropControlsOk} shapeOk=${shapeControlsAudit?.ok}(missing=${(shapeControlsAudit?.missing || []).join(',') || 'none'}) ov1280=${JSON.stringify(final1280Overflow)}`
  )

  // =========================================================================
  // 15. Wave 5 UI Panels: Keyframe Wide Modal, Speed Curve, Multi-Masks,
  //     Chroma V2, Object Matte, Enhance/Stabilize, Voice FX/Clean, Voiceover,
  //     TTS Panel, Export AV1/4K60 & Proxy Toggle + Full-Window Screenshots
  // =========================================================================
  const wave5ShotsDir =
    process.env.DIRECTCUT_WAVE5_SHOTS_DIR ||
    'C:\\Users\\admin\\.gemini\\antigravity\\brain\\e302eccd-8e65-4a68-b4a5-e7bbda87ff75'
  mkdirSync(wave5ShotsDir, { recursive: true })
  const saveWave5Shot = async (filename) => {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 30000)
    const buf = Buffer.from(shot.data || '', 'base64')
    const outPath = join(wave5ShotsDir, filename)
    writeFileSync(outPath, buf)
    return { outPath, bytes: buf.length }
  }

  // Restore timeline zoom out from section 12 so full project is visible
  for (let zo = 0; zo < 6; zo++) {
    await clickSelector('.timeline-zoom-group button[title="Zoom Out"]')
  }
  await sleep(180)

  // Helper: click a clip across candidate tracks/x-offsets until predicate holds
  const findAndClickTimelineClip = async (trackPrefixes, checkExpr) => {
    const rowCount = await evalJson(`document.querySelectorAll('.track-header-row').length`)
    for (let rIdx = 0; rIdx < rowCount; rIdx++) {
      const rowLabel = await evalJson(`(document.querySelectorAll('.track-header-row')[${rIdx}]?.textContent || '').trim()`)
      if (trackPrefixes.length > 0 && !trackPrefixes.some((p) => rowLabel.startsWith(p))) continue
      for (const xOff of [60, 150, 260, 400, 560]) {
        const targetPt = await evalJson(`(() => {
          const body = document.querySelector('.timeline-body');
          const wrap = document.querySelector('[data-testid="timeline-canvas-wrap"]');
          const row = document.querySelectorAll('.track-header-row')[${rIdx}];
          if (!body || !wrap || !row) return null;
          row.scrollIntoView({ block: 'center', inline: 'nearest' });
          const rr = row.getBoundingClientRect();
          const wr = wrap.getBoundingClientRect();
          const br = body.getBoundingClientRect();
          const cy = Math.min(br.bottom - 10, Math.max(br.top + 38, rr.top + rr.height / 2));
          const cx = Math.min(wr.right - 20, wr.left + ${xOff});
          return { x: cx, y: cy };
        })()`)
        if (targetPt) {
          await clickAt(targetPt.x, targetPt.y)
          await sleep(180)
          if (await evalJson(checkExpr)) return true
        }
      }
    }
    return false
  }

  // Select a video clip on timeline (has both inspector-tab-video and inspector-tab-speed)
  await findAndClickTimelineClip(
    ['V'],
    `Boolean(document.querySelector('[data-testid="inspector-tab-video"]') && document.querySelector('[data-testid="inspector-tab-speed"]'))`
  )
  const hasVideoSpeedTabs = await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="inspector-tab-video"]') && document.querySelector('[data-testid="inspector-tab-speed"]'))`),
    'video clip selected for Wave 5 UI checks',
    6000
  )

  // Helper: expand all collapsed sections inside inspector-pane
  const expandAllInspectorSections = async () => {
    for (let pass = 0; pass < 10; pass++) {
      const btnRect = await evalJson(`(() => {
        const heads = Array.from(document.querySelectorAll('[data-testid="inspector-pane"] .insp-collapsible-head'));
        for (const h of heads) {
          const chev = h.querySelector('.insp-chevron');
          const tog = h.querySelector('.insp-collapsible-toggle');
          if (chev && tog && (chev.textContent || '').includes('▸')) {
            tog.scrollIntoView({ block: 'center', inline: 'center' });
            const r = tog.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
            }
          }
        }
        return null;
      })()`)
      if (!btnRect) break
      await clickAt(btnRect.cx, btnRect.cy)
      await sleep(140)
    }
  }

  // Timeline AI Tools -> 4K Proxy toggle
  await openTimelineAiToolsMenu()
  const proxyBefore = await waitFor(
    () => evalJson(`(() => {
      const el = document.querySelector('[data-testid="ai-tool-proxy"]');
      return el ? el.getAttribute('aria-checked') : null;
    })()`),
    'ai-tool-proxy menuitem visible',
    4000
  )
  await clickSelector('[data-testid="ai-tool-proxy"]')
  await sleep(160)
  await openTimelineAiToolsMenu()
  const proxyToggled = await waitFor(
    () => evalJson(`(() => {
      const el = document.querySelector('[data-testid="ai-tool-proxy"]');
      if (!el) return null;
      return el.getAttribute('aria-checked') !== ${JSON.stringify(proxyBefore)} ? true : null;
    })()`),
    'ai-tool-proxy toggled',
    4000
  )
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  await waitFor(() => evalJson(`!document.querySelector('[data-testid="timeline-ai-tools-menu"]')`), 'ai tools menu closed', 4000)

  // Inspector Video Tab: Keyframe Wide Modal, Multi-Masks, Chroma V2, Object Matte, Enhance, Stabilize
  await clickSelector('[data-testid="inspector-tab-video"]')
  await sleep(180)
  await expandAllInspectorSections()

  await clickSelector('[data-testid="keyframe-expand-btn"]')
  const kfWideRect = await waitFor(() => getRect('[data-testid="keyframe-wide-modal"]'), 'keyframe-wide-modal open', 5000)
  const w5Shot1 = await saveWave5Shot('wave5_ui_01_keyframe_wide_modal.png')
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  const kfWideClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="keyframe-wide-modal"]')`),
    'keyframe-wide-modal closed via Escape',
    4000
  )

  // Enable ChromaKey V2 toggle in section header if needed & verify chroma-view-matte
  await evalJson(`(() => {
    const sec = document.querySelector('[data-testid="chroma-key-section"]')?.closest('.insp-collapsible');
    const cb = sec?.querySelector('.insp-collapsible-right input[type="checkbox"]');
    if (cb && !cb.checked) cb.click();
  })()`)
  const chromaViewMatteRect = await waitFor(() => getRect('[data-testid="chroma-view-matte"]'), 'chroma-view-matte visible', 4000)
  await clickSelector('[data-testid="chroma-view-matte"]')
  await sleep(140)
  await clickSelector('[data-testid="chroma-view-matte"]')

  // Enable Portrait/Object Matte toggle in section header if needed & click matte-subject-object
  await evalJson(`(() => {
    const heads = Array.from(document.querySelectorAll('[data-testid="inspector-pane"] .insp-collapsible'));
    for (const sec of heads) {
      const lbl = (sec.querySelector('.section-label')?.textContent || '');
      if (/抠图|Matte|Portrait/i.test(lbl)) {
        const cb = sec.querySelector('.insp-collapsible-right input[type="checkbox"]');
        if (cb && !cb.checked) cb.click();
      }
    }
  })()`)
  await clickSelector('[data-testid="matte-subject-object"]')
  const matteObjActive = await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="matte-subject-object"]')?.classList.contains('active'))`),
    'matte-subject-object active',
    4000
  )

  // Multi-Masks section: add mask + click shape & mode
  const masksSecRect = await waitFor(() => getRect('[data-testid="masks-section"]'), 'masks-section visible', 4000)
  await clickSelector('[data-testid="btn-add-mask"]')
  await clickSelector('[data-testid="mask-shape-heart"]')
  await clickSelector('[data-testid="mask-mode-subtract"]')
  const maskHeartSubActive = await waitFor(
    () =>
      evalJson(
        `Boolean(document.querySelector('[data-testid="mask-shape-heart"]')?.classList.contains('active') && document.querySelector('[data-testid="mask-mode-subtract"]')?.classList.contains('active'))`
      ),
    'mask-shape-heart and mask-mode-subtract active',
    4000
  )

  const enhanceSecRect = await waitFor(() => getRect('[data-testid="enhance-section"]'), 'enhance-section visible', 4000)
  const stabilizeSecRect = await waitFor(() => getRect('[data-testid="stabilize-section"]'), 'stabilize-section visible', 4000)

  // Left Resource Dock: Audio -> TTS panel & Timeline Voiceover Bar
  await clickSelector('[data-testid="dock-tab-audio"]')
  await clickSelector('[data-testid="audio-subtab-tts"]')
  const ttsPanelRect = await waitFor(() => getRect('[data-testid="tts-panel"]'), 'tts-panel visible', 4000)

  await clickSelector('[data-testid="btn-toggle-voiceover"]')
  const voiceoverBarRect = await waitFor(() => getRect('[data-testid="voiceover-bar"]'), 'voiceover-bar visible', 4000)

  // Scroll inspector so multi-masks / enhance / stabilize show clearly for full-window screenshot #2
  await evalJson(`(() => {
    const el = document.querySelector('[data-testid="masks-section"]');
    if (el) el.scrollIntoView({ block: 'center', inline: 'nearest' });
  })()`)
  await sleep(200)
  const w5Shot2 = await saveWave5Shot('wave5_ui_02_masks_tts_voiceover.png')

  // Toggle voiceover bar off & restore proxy via AI tools menu
  await clickSelector('[data-testid="btn-toggle-voiceover"]')
  await openTimelineAiToolsMenu()
  await clickSelector('[data-testid="ai-tool-proxy"]')
  await sleep(140)

  // Inspector Speed Tab: presets + hand-drawn speed curve editor & smooth toggle
  await clickSelector('[data-testid="inspector-tab-speed"]')
  await sleep(160)
  await expandAllInspectorSections()
  await clickSelector('[data-testid="speed-preset-montage"]')
  const speedCurveRect = await waitFor(() => getRect('[data-testid="speed-curve-editor"]'), 'speed-curve-editor visible', 4000)
  const smoothBefore = await evalJson(`Boolean(document.querySelector('[data-testid="speed-curve-smooth-toggle"]')?.classList.contains('active'))`)
  await clickSelector('[data-testid="speed-curve-smooth-toggle"]')
  const smoothToggled = await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="speed-curve-smooth-toggle"]')?.classList.contains('active')) !== ${JSON.stringify(smoothBefore)}`),
    'speed-curve-smooth-toggle toggled',
    4000
  )

  // Inspector Audio Tab: ensure an audio-bearing clip is selected, then check Vocal Gain + Voice FX + One-Click Clean
  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="inspector-tab-audio"]'))`))) {
    await findAndClickTimelineClip(['A', 'V'], `Boolean(document.querySelector('[data-testid="inspector-tab-audio"]'))`)
  }
  await clickSelector('[data-testid="inspector-tab-audio"]')
  await sleep(160)
  await expandAllInspectorSections()
  await evalJson(`(() => {
    const sec = document.querySelector('[data-testid="voice-isolation-section"]')?.closest('.insp-collapsible');
    const cb = sec?.querySelector('.insp-collapsible-right input[type="checkbox"]');
    if (cb && !cb.checked) cb.click();
  })()`)
  const vocalSliderRect = await waitFor(() => getRect('[data-testid="vocal-gain-slider"]'), 'vocal-gain-slider visible', 4000)
  const voiceFxRect = await waitFor(() => getRect('[data-testid="voice-fx-section"]'), 'voice-fx-section visible', 4000)
  await clickSelector('[data-testid="voice-clean-toggle"]')
  const voiceCleanChecked = await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="voice-clean-toggle"]')?.checked)`),
    'voice-clean-toggle checked',
    4000
  )

  // Embedded Export Page: AV1 / AV1 10-bit codec options & 4K 60fps preset
  await clickSelector('[data-testid="stage-deliver"]')
  await clickSelector('[data-testid="mode-export"]')
  await waitFor(() => getRect('[data-testid="export-codec-select"]'), 'export-codec-select visible', 6000)
  const av1OptsInfo = await evalJson(`(() => {
    const sel = document.querySelector('[data-testid="export-codec-select"]');
    if (!sel) return null;
    const opts = Array.from(sel.querySelectorAll('option')).map((o) => o.value);
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    if (setter) setter.call(sel, 'av1_10bit');
    else sel.value = 'av1_10bit';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return { opts, hasAv1: opts.includes('av1'), hasAv10: opts.includes('av1_10bit'), val: sel.value };
  })()`)
  await clickSelector('[data-testid="export-preset-4k60"]')
  const preset4k60Active = await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="export-preset-4k60"]')?.classList.contains('active'))`),
    'export-preset-4k60 active',
    4000
  )
  const w5Shot3 = await saveWave5Shot('wave5_ui_03_export_av1_4k60.png')
  await clickSelector('[data-testid="stage-edit"]')
  await waitFor(() => evalJson(`!document.querySelector('[data-testid="export-modal"]')`), 'returned from deliver export page', 6000)

  const wave5UiOk = Boolean(
    hasVideoSpeedTabs &&
      proxyToggled &&
      kfWideRect &&
      kfWideClosed &&
      chromaViewMatteRect &&
      matteObjActive &&
      masksSecRect &&
      maskHeartSubActive &&
      enhanceSecRect &&
      stabilizeSecRect &&
      ttsPanelRect &&
      voiceoverBarRect &&
      speedCurveRect &&
      smoothToggled &&
      vocalSliderRect &&
      voiceFxRect &&
      voiceCleanChecked &&
      av1OptsInfo?.hasAv1 &&
      av1OptsInfo?.hasAv10 &&
      preset4k60Active &&
      w5Shot1.bytes > 10000 &&
      w5Shot2.bytes > 10000 &&
      w5Shot3.bytes > 10000
  )
  assertCheck(
    'UI.18_wave5_ui_panels_and_controls',
    wave5UiOk,
    `proxy=${proxyToggled} kfWide=${Boolean(kfWideRect)} matteObj=${matteObjActive} mask=${maskHeartSubActive} enh=${Boolean(enhanceSecRect)} stab=${Boolean(stabilizeSecRect)} tts=${Boolean(ttsPanelRect)} vo=${Boolean(voiceoverBarRect)} speed=${smoothToggled} audio=${voiceCleanChecked} av1=${av1OptsInfo?.hasAv1}/${av1OptsInfo?.hasAv10} 4k60=${preset4k60Active} shots=${w5Shot1.bytes}/${w5Shot2.bytes}/${w5Shot3.bytes}B`
  )

  // =========================================================================
  // 16. Wave 6 UI: SlimSAM Interactive Point Matte + Declarative FX Packages +
  //     Neural TTS & Spleeter Stem Engine Selectors + Final Verification Shot
  // =========================================================================
  const setSelectValue = async (selector, val) => {
    await evalJson(`(() => {
      const sel = document.querySelector(${JSON.stringify(selector)});
      if (!sel) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      if (setter) setter.call(sel, ${JSON.stringify(val)});
      else sel.value = ${JSON.stringify(val)};
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`)
    await sleep(120)
  }

  // Ensure a video clip is selected and Video Inspector tab is open with sections expanded
  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="inspector-tab-video"]') && document.querySelector('[data-testid="inspector-tab-speed"]'))`))) {
    await findAndClickTimelineClip(
      ['V'],
      `Boolean(document.querySelector('[data-testid="inspector-tab-video"]') && document.querySelector('[data-testid="inspector-tab-speed"]'))`
    )
  }
  await clickSelector('[data-testid="inspector-tab-video"]')
  await sleep(160)
  await expandAllInspectorSections()

  // Clean up residual UI.18 chroma/portrait/heart-subtract-mask overlays on the clip so Wave 6 interactive matte + CRT preview is unobstructed
  await evalJson(`(() => {
    const ckCb = document.querySelector('[data-testid="chroma-key-section"]')?.closest('.insp-collapsible')?.querySelector('.insp-collapsible-right input[type="checkbox"]');
    if (ckCb && ckCb.checked) ckCb.click();
    for (const sec of Array.from(document.querySelectorAll('[data-testid="inspector-pane"] .insp-collapsible'))) {
      const lbl = sec.querySelector('.section-label')?.textContent || '';
      if (/抠图|Matte|Portrait/i.test(lbl) && !sec.querySelector('[data-testid="interactive-matte-toggle"]')) {
        const cb = sec.querySelector('.insp-collapsible-right input[type="checkbox"]');
        if (cb && cb.checked) cb.click();
      }
    }
    const delBtns = Array.from(document.querySelectorAll('[data-testid="masks-section"] button')).filter((b) => (b.textContent || '').trim() === '×');
    for (const b of delBtns) b.click();
  })()`)
  await sleep(160)

  const imSecRect = await waitFor(() => getRect('[data-testid="interactive-matte-section"]'), 'interactive-matte-section visible', 5000)
  const imToggleBefore = await evalJson(`Boolean(document.querySelector('[data-testid="interactive-matte-toggle"]')?.checked)`)
  if (!imToggleBefore) {
    await clickSelector('[data-testid="interactive-matte-toggle"]')
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="interactive-matte-toggle"]')?.checked)`),
      'interactive-matte-toggle checked',
      4000
    )
  }

  // Enter Canvas Pick Mode and add a real left-click (+) foreground point and right-click (-) background point
  await clickSelector('[data-testid="interactive-matte-pick-btn"]')
  const imCanvasRect = await waitFor(async () => {
    const r = await getRect('[data-testid="interactive-matte-canvas"]')
    return r && r.width > 40 && r.height > 40 ? r : null
  }, 'interactive-matte-canvas visible', 5000)

  await clickAt(imCanvasRect.x + imCanvasRect.width * 0.50, imCanvasRect.y + imCanvasRect.height * 0.52)
  const pin0Rect = await waitFor(() => getRect('[data-testid="interactive-matte-pin-0"]'), 'interactive-matte-pin-0 created', 4000)

  await rightClickAt(imCanvasRect.x + imCanvasRect.width * 0.16, imCanvasRect.y + imCanvasRect.height * 0.30)
  const pin1Rect = await waitFor(() => getRect('[data-testid="interactive-matte-pin-1"]'), 'interactive-matte-pin-1 created via right-click', 4000)

  const imPointsAudit = await evalJson(`(() => {
    const pin0 = document.querySelector('[data-testid="interactive-matte-pin-0"]');
    const pin1 = document.querySelector('[data-testid="interactive-matte-pin-1"]');
    const list = document.querySelector('[data-testid="interactive-matte-points-list"]');
    const pill0 = document.querySelector('[data-testid="interactive-matte-point-pill-0"]');
    const pill1 = document.querySelector('[data-testid="interactive-matte-point-pill-1"]');
    return {
      pin0Pos: Boolean(pin0 && pin0.classList.contains('is-pos')),
      pin1Neg: Boolean(pin1 && pin1.classList.contains('is-neg')),
      hasList: Boolean(list),
      hasPill0: Boolean(pill0 && pill0.classList.contains('is-pos')),
      hasPill1: Boolean(pill1 && pill1.classList.contains('is-neg'))
    };
  })()`)

  // Switch interactive-matte-engine-select through geodesic -> slimsam -> auto
  let imEngineOk = true
  const imEngineOpts = await evalJson(`Array.from(document.querySelectorAll('[data-testid="interactive-matte-engine-select"] option')).map((o) => o.value)`)
  for (const eng of ['geodesic', 'slimsam', 'auto']) {
    await setSelectValue('[data-testid="interactive-matte-engine-select"]', eng)
    const cur = await evalJson(`document.querySelector('[data-testid="interactive-matte-engine-select"]')?.value`)
    if (cur !== eng) imEngineOk = false
  }

  // Switch Resource Dock to FX tab, assert 8 declarative FX package cards, apply directcut.crt-phosphor
  await clickSelector('[data-testid="dock-tab-fx"]')
  const fxPkgInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const sec = document.querySelector('[data-testid="fx-packages-section"]');
      if (!sec) return null;
      const cards = Array.from(sec.querySelectorAll('[data-testid^="fx-package-card-"]'));
      if (cards.length < 8) return null;
      return {
        count: cards.length,
        ids: cards.map((c) => (c.getAttribute('data-testid') || '').replace('fx-package-card-', ''))
      };
    })()`)
  }, 'fx-packages-section with 8 declarative packages', 6000)

  await clickSelector('[data-testid="fx-package-card-directcut.crt-phosphor"]')
  await sleep(220)
  await expandAllInspectorSections()
  const crtParamsRect = await waitFor(
    () => getRect('[data-testid="fx-pkg-params-directcut.crt-phosphor"]'),
    'fx-pkg-params-directcut.crt-phosphor dynamic slider container visible',
    5000
  )
  const crtParamInputsCount = await evalJson(
    `document.querySelectorAll('[data-testid="fx-pkg-params-directcut.crt-phosphor"] input').length`
  )

  // Scroll inspector to showcase the declarative CRT dynamic params while pick-mode pins & FX gallery are visible
  await evalJson(`(() => {
    const el = document.querySelector('[data-testid="fx-pkg-params-directcut.crt-phosphor"]');
    if (el) el.scrollIntoView({ block: 'center', inline: 'nearest' });
  })()`)
  await sleep(360)

  const wave6ShotPath =
    process.env.DIRECTCUT_WAVE6_UI_SHOT ||
    'C:\\Users\\admin\\.gemini\\antigravity\\brain\\ad484bfc-ffa4-48a9-ad10-a3aad1376544\\wave6_ui_final.png'
  mkdirSync(dirname(wave6ShotPath), { recursive: true })
  const wave6ShotRes = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  const wave6ShotBuf = Buffer.from(wave6ShotRes.data || '', 'base64')
  writeFileSync(wave6ShotPath, wave6ShotBuf)

  // Exit Interactive Matte Pick Mode via real Escape key and verify overlay disappears
  await evalJson(`document.activeElement && typeof document.activeElement.blur === 'function' && document.activeElement.blur()`)
  await sleep(80)
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  const pickModeClosedByEsc = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="interactive-matte-canvas"]')`),
    'interactive-matte-canvas closed via Escape',
    4000
  )

  // Switch Resource Dock to Audio -> TTS panel and verify tts-engine-select (5 engines)
  await clickSelector('[data-testid="dock-tab-audio"]')
  await clickSelector('[data-testid="audio-subtab-tts"]')
  await waitFor(() => getRect('[data-testid="tts-engine-select"]'), 'tts-engine-select visible', 4000)
  const ttsEngineOpts = await evalJson(`Array.from(document.querySelectorAll('[data-testid="tts-engine-select"] option')).map((o) => o.value)`)
  let ttsEngineSwitchOk = true
  for (const eng of ['kokoro', 'chatterbox', 'pocket', 'sapi5', 'auto']) {
    await setSelectValue('[data-testid="tts-engine-select"]', eng)
    const cur = await evalJson(`document.querySelector('[data-testid="tts-engine-select"]')?.value`)
    if (cur !== eng) ttsEngineSwitchOk = false
  }
  const ttsOptsExpected = ['auto', 'kokoro', 'chatterbox', 'pocket', 'sapi5']
  const ttsOptsOk = ttsOptsExpected.every((e) => Array.isArray(ttsEngineOpts) && ttsEngineOpts.includes(e))

  // Switch Inspector to Audio tab (selecting an audio-bearing clip if needed) and verify stem-engine-select (3 engines)
  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="inspector-tab-audio"]'))`))) {
    await findAndClickTimelineClip(['A', 'V'], `Boolean(document.querySelector('[data-testid="inspector-tab-audio"]'))`)
  }
  await clickSelector('[data-testid="inspector-tab-audio"]')
  await sleep(160)
  await expandAllInspectorSections()
  await waitFor(() => getRect('[data-testid="stem-engine-select"]'), 'stem-engine-select visible', 4000)
  const stemEngineOpts = await evalJson(`Array.from(document.querySelectorAll('[data-testid="stem-engine-select"] option')).map((o) => o.value)`)
  let stemEngineSwitchOk = true
  for (const eng of ['spleeter', 'dsp', 'auto']) {
    await setSelectValue('[data-testid="stem-engine-select"]', eng)
    const cur = await evalJson(`document.querySelector('[data-testid="stem-engine-select"]')?.value`)
    if (cur !== eng) stemEngineSwitchOk = false
  }
  const stemOptsExpected = ['auto', 'spleeter', 'dsp']
  const stemOptsOk = stemOptsExpected.every((e) => Array.isArray(stemEngineOpts) && stemEngineOpts.includes(e))

  const wave6UiOk = Boolean(
    imSecRect &&
      imCanvasRect &&
      pin0Rect &&
      pin1Rect &&
      imPointsAudit?.pin0Pos &&
      imPointsAudit?.pin1Neg &&
      imPointsAudit?.hasList &&
      imPointsAudit?.hasPill0 &&
      imPointsAudit?.hasPill1 &&
      Array.isArray(imEngineOpts) &&
      imEngineOpts.includes('auto') &&
      imEngineOpts.includes('slimsam') &&
      imEngineOpts.includes('geodesic') &&
      imEngineOk &&
      fxPkgInfo?.count === 8 &&
      crtParamsRect &&
      crtParamInputsCount >= 3 &&
      wave6ShotBuf.length > 10000 &&
      pickModeClosedByEsc &&
      ttsOptsOk &&
      ttsEngineSwitchOk &&
      stemOptsOk &&
      stemEngineSwitchOk
  )
  assertCheck(
    'UI.19_wave6_slimsam_fx_packages_and_neural_engines',
    wave6UiOk,
    `pins=${imPointsAudit?.pin0Pos}/${imPointsAudit?.pin1Neg} pills=${imPointsAudit?.hasPill0}/${imPointsAudit?.hasPill1} imEng=${imEngineOk} fxPkgs=${fxPkgInfo?.count} crtParams=${crtParamInputsCount} escClose=${pickModeClosedByEsc} ttsEng=${ttsOptsOk && ttsEngineSwitchOk} stemEng=${stemOptsOk && stemEngineSwitchOk} shot=${wave6ShotBuf.length}B`
  )

  // =========================================================================
  // 17. Wave 7 UI: DirectML GPU EP Selector + Bundle Badge + Interactive Matte
  //     Cross-Frame Point Tracking + Declarative Transition Packages (4 cards)
  //     + Dynamic Transition Params (3 sliders) + Final HD Window Screenshot
  // =========================================================================
  // Step 1: Settings -> Models tab: verify onnx-ep-badge, onnx-ep-select (cpu -> directml -> auto),
  //         and multi-file bundle badge (model-bundle-badge-slimsam-77-bundle), then close via Esc
  await clickSelector('[data-testid="top-bar-settings"]')
  await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="settings-tab-models"]'))`),
    'settings modal open for Wave 7 models check',
    6000
  )
  await clickSelector('[data-testid="settings-tab-models"]')
  const epInitial = await waitFor(async () => {
    return evalJson(`(() => {
      const badge = document.querySelector('[data-testid="onnx-ep-badge"]');
      const sel = document.querySelector('[data-testid="onnx-ep-select"]');
      if (!badge || !sel) return null;
      const br = badge.getBoundingClientRect();
      const sr = sel.getBoundingClientRect();
      if (br.width <= 0 || br.height <= 0 || sr.width <= 0 || sr.height <= 0) return null;
      return {
        badgeText: (badge.textContent || '').replace(/\\s+/g, ' ').trim(),
        isGpu: badge.classList.contains('is-gpu'),
        val: sel.value,
        opts: Array.from(sel.querySelectorAll('option')).map((o) => o.value)
      };
    })()`)
  }, 'onnx-ep-badge and onnx-ep-select visible', 8000)

  const switchOnnxEpUi = async (targetVal) => {
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="onnx-ep-select"]') && !document.querySelector('[data-testid="onnx-ep-select"]').disabled)`),
      `onnx-ep-select ready before switching to ${targetVal}`,
      6000
    )
    await setSelectValue('[data-testid="onnx-ep-select"]', targetVal)
    return waitFor(async () => {
      return evalJson(`(() => {
        const sel = document.querySelector('[data-testid="onnx-ep-select"]');
        const badge = document.querySelector('[data-testid="onnx-ep-badge"]');
        if (!sel || !badge || sel.disabled) return null;
        if (sel.value !== ${JSON.stringify(targetVal)}) return null;
        return {
          val: sel.value,
          badgeText: (badge.textContent || '').replace(/\\s+/g, ' ').trim(),
          isGpu: badge.classList.contains('is-gpu')
        };
      })()`)
    }, `onnx-ep-select settled at ${targetVal}`, 8000)
  }

  const epCpuState = await switchOnnxEpUi('cpu')
  const epDmlState = await switchOnnxEpUi('directml')
  const epAutoState = await switchOnnxEpUi('auto')

  const bundleBadgeInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="model-bundle-badge-slimsam-77-bundle"]');
      if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return {
        text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
        w: Math.round(r.width),
        h: Math.round(r.height)
      };
    })()`)
  }, 'model-bundle-badge-slimsam-77-bundle visible', 8000)

  await evalJson(`document.activeElement && typeof document.activeElement.blur === 'function' && document.activeElement.blur()`)
  await sleep(80)
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  const w7SettingsClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="settings-tab-models"]')`),
    'Wave 7 settings modal closed via Escape',
    5000
  )

  // Step 2: Select a video clip, ensure interactive-matte enabled with prompt points,
  //         click interactive-matte-track-btn and assert interactive-matte-track-badge appears
  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="inspector-tab-video"]') && document.querySelector('[data-testid="inspector-tab-speed"]'))`))) {
    await findAndClickTimelineClip(
      ['V'],
      `Boolean(document.querySelector('[data-testid="inspector-tab-video"]') && document.querySelector('[data-testid="inspector-tab-speed"]'))`
    )
  }
  await clickSelector('[data-testid="inspector-tab-video"]')
  await sleep(160)
  await expandAllInspectorSections()
  await waitFor(() => getRect('[data-testid="interactive-matte-section"]'), 'Wave 7 interactive-matte-section visible', 5000)

  if (!(await evalJson(`Boolean(document.querySelector('[data-testid="interactive-matte-toggle"]')?.checked)`))) {
    await clickSelector('[data-testid="interactive-matte-toggle"]')
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="interactive-matte-toggle"]')?.checked)`),
      'Wave 7 interactive-matte-toggle checked',
      4000
    )
  }

  // Ensure at least one foreground prompt point exists on the selected video clip
  const hasExistingPoint = await evalJson(`Boolean(document.querySelector('[data-testid="interactive-matte-point-pill-0"]'))`)
  if (!hasExistingPoint) {
    await clickSelector('[data-testid="interactive-matte-pick-btn"]')
    const w7ImCanvasRect = await waitFor(async () => {
      const r = await getRect('[data-testid="interactive-matte-canvas"]')
      return r && r.width > 40 && r.height > 40 ? r : null
    }, 'Wave 7 interactive-matte-canvas visible', 5000)
    await clickAt(w7ImCanvasRect.x + w7ImCanvasRect.width * 0.50, w7ImCanvasRect.y + w7ImCanvasRect.height * 0.50)
    await waitFor(() => getRect('[data-testid="interactive-matte-point-pill-0"]'), 'Wave 7 prompt point created', 4000)
    await evalJson(`document.activeElement && typeof document.activeElement.blur === 'function' && document.activeElement.blur()`)
    await sleep(80)
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="interactive-matte-canvas"]')`), 'Wave 7 pick canvas closed', 4000)
  }

  await clickSelector('[data-testid="interactive-matte-track-btn"]', { waitMs: 8000 })
  const trackBadgeInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="interactive-matte-track-badge"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return { text: (el.textContent || '').replace(/\\s+/g, ' ').trim() };
    })()`)
  }, 'interactive-matte-track-badge visible after tracking', 25000)

  // Step 3: Resource Dock -> Transitions tab -> assert transition-packages-section with 4 cards ->
  //         apply directcut.trans-glitch-slice -> assert inspector dynamic params container (3 sliders)
  await clickSelector('[data-testid="dock-tab-transitions"]')
  const transPkgInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const sec = document.querySelector('[data-testid="transition-packages-section"]');
      if (!sec) return null;
      const cards = Array.from(sec.querySelectorAll('[data-testid^="transition-package-card-"]'));
      if (cards.length < 4) return null;
      return {
        count: cards.length,
        ids: cards.map((c) => (c.getAttribute('data-testid') || '').replace('transition-package-card-', ''))
      };
    })()`)
  }, 'transition-packages-section with 4 declarative transition packages', 6000)

  await clickSelector('[data-testid="transition-package-card-directcut.trans-glitch-slice"]')
  await sleep(220)
  await expandAllInspectorSections()
  const transPkgParamsRect = await waitFor(
    () => getRect('[data-testid="transition-pkg-params-directcut.trans-glitch-slice"]'),
    'transition-pkg-params-directcut.trans-glitch-slice dynamic params container visible',
    6000
  )
  const transPkgSlidersInfo = await evalJson(`(() => {
    const box = document.querySelector('[data-testid="transition-pkg-params-directcut.trans-glitch-slice"]');
    if (!box) return { count: 0, ids: [] };
    box.scrollIntoView({ block: 'center', inline: 'nearest' });
    const sliders = Array.from(box.querySelectorAll('[data-testid^="transition-pkg-param-directcut.trans-glitch-slice-"]'));
    return {
      count: sliders.length,
      ids: sliders.map((s) => s.getAttribute('data-testid') || '')
    };
  })()`)
  await sleep(360)

  // Step 4: Capture final HD full-window screenshot
  const wave7ShotPath =
    process.env.DIRECTCUT_WAVE7_UI_SHOT ||
    'C:\\Users\\admin\\.gemini\\antigravity\\brain\\ad484bfc-ffa4-48a9-ad10-a3aad1376544\\wave7_ui_final.png'
  mkdirSync(dirname(wave7ShotPath), { recursive: true })
  const wave7ShotRes = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  const wave7ShotBuf = Buffer.from(wave7ShotRes.data || '', 'base64')
  writeFileSync(wave7ShotPath, wave7ShotBuf)

  const wave7UiOk = Boolean(
    epInitial &&
      epInitial.badgeText.length > 0 &&
      Array.isArray(epInitial.opts) &&
      epInitial.opts.includes('auto') &&
      epInitial.opts.includes('directml') &&
      epInitial.opts.includes('cpu') &&
      epCpuState?.val === 'cpu' &&
      /cpu/i.test(epCpuState?.badgeText || '') &&
      epDmlState?.val === 'directml' &&
      epAutoState?.val === 'auto' &&
      bundleBadgeInfo &&
      /bundle/i.test(bundleBadgeInfo.text) &&
      w7SettingsClosed &&
      trackBadgeInfo &&
      trackBadgeInfo.text.length > 0 &&
      transPkgInfo?.count === 4 &&
      transPkgParamsRect &&
      transPkgSlidersInfo?.count === 3 &&
      wave7ShotBuf.length > 10000
  )
  assertCheck(
    'UI.20_wave7_directml_tracked_matte_and_transition_packages',
    wave7UiOk,
    `ep="${epInitial?.badgeText}"(${epCpuState?.val}->${epDmlState?.val}[${epDmlState?.badgeText}]->${epAutoState?.val}) bundle="${bundleBadgeInfo?.text}" track="${trackBadgeInfo?.text}" transPkgs=${transPkgInfo?.count} glitchParams=${transPkgSlidersInfo?.count} shot=${wave7ShotBuf.length}B`
  )

  // =========================================================================
  // 18. U2: Clean Edit Stage (Zero Redundant Quickbar) + Timeline AI Tools Menu
  // =========================================================================
  const u234ArtifactDir =
    process.env.DIRECTCUT_U234_SHOTS_DIR ||
    'C:\\Users\\admin\\.gemini\\antigravity\\brain\\ad484bfc-ffa4-48a9-ad10-a3aad1376544'
  mkdirSync(u234ArtifactDir, { recursive: true })
  const saveU234Shot = async (filename) => {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 30000)
    const buf = Buffer.from(shot.data || '', 'base64')
    const outPath = join(u234ArtifactDir, filename)
    writeFileSync(outPath, buf)
    return { outPath, bytes: buf.length }
  }

  await clickSelector('[data-testid="stage-edit"]')
  await clickSelector('[data-testid="mode-edit-timeline"]')
  await openTimelineAiToolsMenu()
  const u2AiMenuAudit = await waitFor(async () => {
    return evalJson(`(() => {
      const menu = document.querySelector('[data-testid="timeline-ai-tools-menu"]');
      if (!menu) return null;
      const mr = menu.getBoundingClientRect();
      const ids = ['ai-tool-magic', 'ai-tool-auto-edit', 'ai-tool-auto-captions', 'ai-tool-proxy', 'ai-tool-health'];
      const present = ids.every((id) => {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const noQuickbar = !document.querySelector('[data-testid="edit-stage-quickbar"]');
      const inViewport = mr.left >= 0 && mr.top >= 0 && mr.right <= window.innerWidth + 1 && mr.bottom <= window.innerHeight + 1;
      return { present, noQuickbar, inViewport, w: Math.round(mr.width), h: Math.round(mr.height) };
    })()`)
  }, 'timeline AI tools dropdown with all 5 items in viewport', 6000)

  const u234Shot1 = await saveU234Shot('u234_edit_clean.png')
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="timeline-ai-tools-menu"]')`),
    'timeline AI tools menu closed via Escape',
    4000
  )

  assertCheck(
    'UI.21_u2_edit_clean_embedded_subviews_and_ai_menu',
    Boolean(u2AiMenuAudit?.present && u2AiMenuAudit?.noQuickbar && u2AiMenuAudit?.inViewport && u234Shot1.bytes > 10000),
    `noQuickbar=${u2AiMenuAudit?.noQuickbar} menu=${u2AiMenuAudit?.w}x${u2AiMenuAudit?.h} inViewport=${u2AiMenuAudit?.inViewport} shot=${u234Shot1.bytes}B`
  )

  // =========================================================================
  // 19. U3: Full Studio <-> Timeline Data Bridge, Lineage & Outdated Take Cycle
  // =========================================================================
  // Collect real local sample video asset paths already loaded in the active case project via unified MCP list_media
  const u3MediaPrep = await evalJson(`(async () => {
    const res = await window.directStudio.callTool('list_media', {});
    const assets = Array.isArray(res?.data) ? res.data : [];
    const videos = assets.filter((a) => a && a.kind === 'video' && typeof a.path === 'string' && a.path.length > 0);
    if (videos.length === 0) return { ok: false, reason: 'no_video_assets', err: res?.error || '', count: assets.length };
    const v1 = videos[0];
    const v2 = videos[1] || videos[0];
    return {
      ok: true,
      mp4A: v1.path,
      durA: Number(v1.duration) > 1.2 ? Number(v1.duration) : 3.0,
      mp4B: v2.path,
      durB: Number(v2.duration) > 1.2 ? Number(v2.duration) : 3.0
    };
  })()`)

  // Prepare 2 shots with real rendered takes inside the unified in-process Studio engine
  await clickSelector('[data-testid="stage-produce"]')
  await waitFor(() => getRect('[data-testid="stage-view-produce"]'), 'produce stage mounted', 8000)

  const u3ShotsPrep = await evalJson(`(async () => {
    const prep = ${JSON.stringify(u3MediaPrep)};
    if (!prep?.ok) return { ok: false, reason: prep?.reason || 'prep_failed', err: prep?.err || '' };
    const np = await window.directStudio.callTool('new_project', { mode: 'studio', title: 'U3LineageDemo' });
    const r1 = await window.directStudio.callTool('add_shot', { title: 'Opening', code: 'S01', dialogue: 'Hello DirectCut v2' });
    const r2 = await window.directStudio.callTool('add_shot', { title: 'Reaction', code: 'S02', dialogue: 'Cut cleanly' });
    const s1 = r1?.data?.shotId || '';
    const s2 = r2?.data?.shotId || '';
    if (!s1 || !s2) return { ok: false, reason: 'add_shot_failed', np, r1, r2 };
    const t1 = await window.directStudio.callTool('manage_takes', {
      shotId: s1,
      action: 'add',
      take: { id: 'TK-A1', outputPath: prep.mp4A, durationSec: prep.durA, hasAudio: true }
    });
    const t2 = await window.directStudio.callTool('manage_takes', {
      shotId: s2,
      action: 'add',
      take: { id: 'TK-B1', outputPath: prep.mp4B, durationSec: prep.durB, hasAudio: true }
    });
    return { ok: Boolean(t1?.ok && t2?.ok), s1, s2, t1Err: t1?.error || '', t2Err: t2?.error || '' };
  })()`)
  if (!u3ShotsPrep?.ok) {
    throw new Error(`U3 prep failed: media=${JSON.stringify(u3MediaPrep)} shots=${JSON.stringify(u3ShotsPrep)}`)
  }

  // Trigger lightweight studio state sync on Produce stage so push dropdown sees both shots with takes
  await clickSelector('[data-testid="stage-edit"]')
  await clickSelector('[data-testid="stage-produce"]')
  await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="btn-push-to-timeline"]'))`),
    'btn-push-to-timeline visible on ProduceStage',
    8000
  )

  // Real click: Push to Timeline -> Push All Shots
  await clickSelector('[data-testid="btn-push-to-timeline"]')
  await waitFor(() => getRect('[data-testid="push-to-timeline-menu"]'), 'push-to-timeline-menu open', 5000)
  await clickSelector('[data-testid="btn-push-all-shots"]')

  // Click "Go to Edit" action button on the confirmation toast
  await waitFor(() => getRect('[data-testid="btn-toast-go-edit"]'), 'btn-toast-go-edit toast visible', 10000)
  await clickSelector('[data-testid="btn-toast-go-edit"]')
  await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'navigated to edit stage via toast', 8000)

  // Verify V1/A1 clips carry studio_shot_id/studio_take_id & corresponding Markers
  const u3AfterPush = await waitFor(async () => {
    return evalJson(`(async () => {
      const s1 = ${JSON.stringify(u3ShotsPrep?.s1 || '')};
      const s2 = ${JSON.stringify(u3ShotsPrep?.s2 || '')};
      const syncRes = await window.directStudio.callTool('studio_shots_to_timeline', {
        action: 'sync_status',
        shot_ids: [s1, s2]
      });
      const projRes = await window.directStudio.callTool('get_project', {});
      const proj = projRes?.data || {};
      const clips = Array.isArray(proj.clips) ? proj.clips : [];
      const markers = Array.isArray(proj.markers) ? proj.markers : [];
      const vClip1 = clips.find((c) => c.kind !== 'audio' && (c.studio_shot_id === s1 || c.studioShotId === s1));
      const vClip2 = clips.find((c) => c.kind !== 'audio' && (c.studio_shot_id === s2 || c.studioShotId === s2));
      if (!vClip1 || !vClip2) return null;
      const m1 = markers.some((m) => String(m.name || '').includes('S01'));
      const m2 = markers.some((m) => String(m.name || '').includes('S02'));
      return {
        syncedCount: syncRes?.data?.synced_count ?? 0,
        clip1Id: vClip1.id,
        clip1Start: Number(vClip1.start || 0),
        clip1Dur: Number(vClip1.duration || 0),
        clip1TakeId: vClip1.studio_take_id || vClip1.studioTakeId || '',
        clip2TakeId: vClip2.studio_take_id || vClip2.studioTakeId || '',
        markersOk: m1 && m2
      };
    })()`)
  }, 'timeline populated with lineage clips and markers', 10000)

  // Verify Resource Dock 8th tab "Generated Takes" displays both studio takes
  await clickSelector('[data-testid="dock-tab-generated"]')
  const u3DockGenerated = await waitFor(async () => {
    return evalJson(`(() => {
      const panel = document.querySelector('[data-testid="dock-generated-panel"]');
      if (!panel) return null;
      const c1 = document.querySelector('[data-testid="dock-generated-take-${u3ShotsPrep?.s1 || ''}-TK-A1"]');
      const c2 = document.querySelector('[data-testid="dock-generated-take-${u3ShotsPrep?.s2 || ''}-TK-B1"]');
      if (!c1 || !c2) return null;
      return { count: panel.querySelectorAll('[data-testid^="dock-generated-take-"]').length, hasBoth: true };
    })()`)
  }, 'dock generated takes panel lists both shots', 8000)

  // Trim shot 1 clip in-point/out-point and select it in Inspector
  const trimTargetStart = Number((u3AfterPush.clip1Start + 0.35).toFixed(3))
  const trimTargetDur = Number(Math.max(0.8, Math.min(1.5, u3AfterPush.clip1Dur - 0.65)).toFixed(3))
  const trimTargetEnd = Number((trimTargetStart + trimTargetDur).toFixed(3))

  const u3Trimmed = await evalJson(`(async () => {
    const cid = ${JSON.stringify(u3AfterPush.clip1Id)};
    await window.directStudio.callTool('trim_clip', {
      clip_id: cid,
      start: ${trimTargetStart},
      end: ${trimTargetEnd}
    });
    await window.directStudio.callTool('set_ui_state', { selected_clip_id: cid, playhead: ${trimTargetStart + 0.15} });
    const projRes = await window.directStudio.callTool('get_project', {});
    const proj = projRes?.data || {};
    const c = (proj.clips || []).find((x) => x.id === cid);
    return c ? { start: Number(c.start || 0), duration: Number(c.duration || 0) } : null;
  })()`)

  await waitFor(
    () => getRect('[data-testid="inspector-studio-lineage"]'),
    'inspector studio lineage bar visible for selected studio clip',
    8000
  )

  // Add a newer active take TK-A2 to shot 1 in Studio -> should trigger outdated badge + Update Take button
  await evalJson(`(async () => {
    const prep = ${JSON.stringify(u3MediaPrep)};
    await window.directStudio.callTool('manage_takes', {
      shotId: ${JSON.stringify(u3ShotsPrep.s1)},
      action: 'add',
      take: { id: 'TK-A2', outputPath: prep.mp4B, durationSec: prep.durB, hasAudio: true }
    });
  })()`)

  // Refresh studio workspace state on Edit stage and re-assert selection
  await clickSelector('[data-testid="btn-refresh-generated-takes"]')
  await sleep(250)
  await evalJson(`window.directStudio.callTool('set_ui_state', { selected_clip_id: ${JSON.stringify(u3AfterPush.clip1Id)}, playhead: ${trimTargetStart + 0.15} })`)

  const updateBtnRect = await waitFor(
    () => getRect('[data-testid="btn-update-studio-take"]'),
    'btn-update-studio-take appears for outdated studio clip',
    10000
  )
  await sleep(220)
  const u234Shot2 = await saveU234Shot('u234_u3_lineage_badge.png')

  // Click "Update to Latest Take (Preserve In/Out)"
  await clickSelector('[data-testid="btn-update-studio-take"]')
  const updateCleared = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="btn-update-studio-take"]')`),
    'outdated badge and update button cleared after take replacement',
    10000
  )

  const u3AfterReplace = await waitFor(async () => {
    return evalJson(`(async () => {
      const cid = ${JSON.stringify(u3AfterPush.clip1Id)};
      const projRes = await window.directStudio.callTool('get_project', {});
      const proj = projRes?.data || {};
      const c = (proj.clips || []).find((x) => x.id === cid);
      const tid = c ? (c.studio_take_id || c.studioTakeId || '') : '';
      if (!c || tid !== 'TK-A2') return null;
      return {
        takeId: tid,
        start: Number(c.start || 0),
        duration: Number(c.duration || 0)
      };
    })()`)
  }, 'clip updated to TK-A2 in project', 8000)

  const inOutPreserved =
    Boolean(u3Trimmed && u3AfterReplace) &&
    Math.abs(u3AfterReplace.start - u3Trimmed.start) < 0.08 &&
    Math.abs(u3AfterReplace.duration - u3Trimmed.duration) < 0.08

  // Click "Back to Produce Shot" -> verify jump to stage-produce with shot 1 selected
  await clickSelector('[data-testid="btn-back-to-produce-shot"]')
  const u3JumpBack = await waitFor(async () => {
    return evalJson(`(async () => {
      const prod = document.querySelector('[data-testid="stage-view-produce"]');
      if (!prod) return null;
      const pr = prod.getBoundingClientRect();
      if (pr.width <= 0 || pr.height <= 0) return null;
      const stRes = await window.directStudio.callTool('get_studio_state', {});
      const selId = stRes?.data?.uiState?.selectedShotId || '';
      return selId === ${JSON.stringify(u3ShotsPrep.s1)} ? { ok: true, selectedShotId: selId } : null;
    })()`)
  }, 'returned to Produce stage with shot 1 selected', 8000)

  const u3Ok = Boolean(
    u3MediaPrep?.ok &&
      u3ShotsPrep?.ok &&
      u3AfterPush?.syncedCount === 2 &&
      u3AfterPush?.clip1TakeId === 'TK-A1' &&
      u3AfterPush?.clip2TakeId === 'TK-B1' &&
      u3AfterPush?.markersOk &&
      u3DockGenerated?.hasBoth &&
      updateBtnRect &&
      updateCleared &&
      u3AfterReplace?.takeId === 'TK-A2' &&
      inOutPreserved &&
      u3JumpBack?.ok &&
      u234Shot2.bytes > 10000
  )
  assertCheck(
    'UI.22_u3_studio_to_timeline_full_lineage_cycle',
    u3Ok,
    `pushed=${u3AfterPush?.syncedCount} markers=${u3AfterPush?.markersOk} dockTakes=${u3DockGenerated?.count} trim=${u3Trimmed?.start?.toFixed(2)}+${u3Trimmed?.duration?.toFixed(2)}s -> replaced=${u3AfterReplace?.takeId}(${u3AfterReplace?.start?.toFixed(2)}+${u3AfterReplace?.duration?.toFixed(2)}s, preserved=${inOutPreserved}) backToShot=${u3JumpBack?.selectedShotId} shot=${u234Shot2.bytes}B`
  )

  // =========================================================================
  // 20. U4: Embedded Deliver Stage (4 Subviews), Unified Health & TaskCenter
  // =========================================================================
  await evalJson(`window.directStudio.callTool('playback', { action: 'seek', time: 1.0 })`)
  await sleep(160)
  await clickSelector('[data-testid="stage-deliver"]')
  await clickSelector('[data-testid="mode-export"]')
  const u4ExportAudit = await waitFor(async () => {
    return evalJson(`(() => {
      const modal = document.querySelector('[data-testid="export-modal"]');
      if (!modal) return null;
      const presets = document.querySelector('[data-testid="export-platform-presets"]');
      const summary = document.querySelector('[data-testid="export-spec-summary"]');
      const btnRoom = document.querySelector('[data-testid="btn-export-room"]');
      const btnDcut = document.querySelector('[data-testid="btn-export-dcut"]');
      const btnStart = document.querySelector('[data-testid="btn-export-start"]');
      const legacyPill = document.querySelector('.export-progress-pill');
      if (!presets || !summary || !btnRoom || !btnDcut || !btnStart) return null;
      return {
        noBackdrop: !modal.closest('.modal-backdrop'),
        noLegacyPill: !legacyPill,
        hasDualColControls: true
      };
    })()`)
  }, 'deliver embedded dual-column export page ready', 8000)

  await waitFor(async () => {
    const cap = await captureElementPixels('[data-testid="export-modal"] .export-preview-stage canvas')
    return cap.stats.nonBlackRatio > 0.05 && cap.stats.stdLuma > 3 ? cap : null
  }, 'deliver embedded export preview rendered pixels', 12000, 250)
  const u234Shot3 = await saveU234Shot('u234_deliver_embedded.png')

  // Verify Localization, Share & Versions subviews inside Deliver stage
  await clickSelector('[data-testid="mode-localization"]')
  const u4LocRect = await waitFor(() => getRect('[data-testid="stage-view-localization"]'), 'deliver localization view visible', 6000)

  await clickSelector('[data-testid="mode-share"]')
  const u4ShareRect = await waitFor(() => getRect('[data-testid="stage-view-share"]'), 'deliver share view visible', 6000)

  await clickSelector('[data-testid="mode-versions"]')
  const u4VerInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="versions-modal"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.width > 100 && r.height > 80 ? { noBackdrop: !el.closest('.modal-backdrop') } : null;
    })()`)
  }, 'deliver embedded versions page visible', 6000)

  // Return to Export subview and verify unified DC 7-dim + DS 5-dim Health Check modal
  await clickSelector('[data-testid="mode-export"]')
  await clickSelector('[data-testid="deliver-btn-health-check"]')
  const u4HealthAudit = await waitFor(async () => {
    return evalJson(`(() => {
      const modal = document.querySelector('[data-testid="health-check-modal"]');
      const summary = document.querySelector('[data-testid="health-unified-summary"]');
      const dcSec = document.querySelector('[data-testid="health-section-dc"]');
      const dsSec = document.querySelector('[data-testid="health-section-ds"]');
      if (!modal || !summary || !dcSec || !dsSec) return null;
      return {
        hasUnifiedSummary: true,
        hasDcSection: true,
        hasDsSection: true
      };
    })()`)
  }, 'unified DC + DS health check modal visible', 10000)

  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  const u4HealthClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="health-check-modal"]')`),
    'unified health check modal closed via Escape',
    5000
  )

  // Verify single TaskCenter in bottom StatusBar opens and closes cleanly
  await clickSelector('[data-testid="statusbar-task-center"]')
  const u4TaskCenterRect = await waitFor(() => getRect('[data-testid="task-center-panel"]'), 'statusbar task-center-panel open', 5000)
  await clickSelector('[data-testid="statusbar-task-center"]')
  const u4TaskCenterClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="task-center-panel"]')`),
    'statusbar task-center-panel closed',
    5000
  )

  const u4Ok = Boolean(
    u4ExportAudit?.noBackdrop &&
      u4ExportAudit?.noLegacyPill &&
      u4ExportAudit?.hasDualColControls &&
      u4LocRect &&
      u4ShareRect &&
      u4VerInfo?.noBackdrop &&
      u4HealthAudit?.hasUnifiedSummary &&
      u4HealthAudit?.hasDcSection &&
      u4HealthAudit?.hasDsSection &&
      u4HealthClosed &&
      u4TaskCenterRect &&
      u4TaskCenterClosed &&
      u234Shot3.bytes > 10000
  )
  assertCheck(
    'UI.23_u4_deliver_embedded_pages_unified_health_and_task_center',
    u4Ok,
    `exportEmbedded=${u4ExportAudit?.noBackdrop} noLegacyPill=${u4ExportAudit?.noLegacyPill} subviews(loc=${Boolean(u4LocRect)},share=${Boolean(u4ShareRect)},ver=${u4VerInfo?.noBackdrop}) unifiedHealth(dc=${u4HealthAudit?.hasDcSection},ds=${u4HealthAudit?.hasDsSection}) taskCenter=${Boolean(u4TaskCenterRect && u4TaskCenterClosed)} shot=${u234Shot3.bytes}B`
  )

  // =========================================================================
  // 21. Zero Uncaught Exceptions & Zero Console Errors Across Whole Session
  // =========================================================================
  const zeroErrors = uncaughtExceptions.length === 0 && consoleErrors.length === 0
  if (!zeroErrors) {
    for (const ex of uncaughtExceptions) console.error('  [UNCAUGHT]', ex)
    for (const ce of consoleErrors) console.error('  [CONSOLE.ERROR]', ce)
  }
  assertCheck(
    'UI.11_zero_console_errors_and_uncaught_exceptions',
    zeroErrors,
    `exceptions=${uncaughtExceptions.length} consoleErrors=${consoleErrors.length}`
  )
}

async function main() {
  const t0 = Date.now()
  let spawned = null
  let cdp = null

  try {
    console.log('[UI-SelfTest] Launching isolated DirectCut desktop instance with CDP...')
    spawned = await launchIsolatedDesktopForCdp()
    console.log(`[UI-SelfTest] Connected CDP port ${spawned.cdpPort} -> ${spawned.pageWsUrl}`)

    cdp = new CdpClient(spawned.pageWsUrl)
    await cdp.connect()
    await runUiSuite(cdp)
  } catch (err) {
    failed++
    console.error('[UI-SelfTest] FATAL:', err instanceof Error ? err.stack || err.message : String(err))
  } finally {
    if (cdp) {
      try {
        await cdp.send('Browser.close', {}, 2500).catch(() => {})
      } catch {
        // ignore
      }
      cdp.close()
    }
    if (spawned) {
      await sleep(250)
      killSpawnedDesktop(spawned.child)
      if (!KEEP_ARTIFACTS) {
        await rmDirWithRetry(spawned.userDataDir)
        await rmDirWithRetry(spawned.isolatedCacheDir)
      }
    }
  }

  const sec = ((Date.now() - t0) / 1000).toFixed(2)
  console.log(`\n=== UI E2E Self-Test Summary: ${passed} passed, ${failed} failed (${sec}s) ===`)
  if (failed > 0) process.exit(1)
  console.log('UI E2E SELFTEST OK')
}

void main()
