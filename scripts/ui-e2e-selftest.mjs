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
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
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

function getFreePort() {
  return new Promise((resolvePort, rejectPort) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', rejectPort)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close((err) => (err ? rejectPort(err) : resolvePort(port)))
    })
  })
}

function httpPostJson(urlStr, payload, headers = {}, timeoutMs = 10000) {
  return new Promise((resolvePromise, reject) => {
    const u = new URL(urlStr)
    const body = JSON.stringify(payload)
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          Host: `${u.hostname}:${u.port}`,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'Content-Length': String(Buffer.byteLength(body, 'utf8')),
          ...headers
        }
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          try {
            resolvePromise({ status: res.statusCode || 0, headers: res.headers, json: JSON.parse(text), text })
          } catch {
            resolvePromise({ status: res.statusCode || 0, headers: res.headers, json: null, text })
          }
        })
      }
    )
    req.on('error', reject)
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`HTTP POST timeout: ${urlStr}`)))
    req.write(body)
    req.end()
  })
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
      }, method === 'Page.captureScreenshot' ? Math.max(timeoutMs, 60000) : timeoutMs)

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

async function launchIsolatedDesktopForCdp(extraEnv = {}) {
  const { bin, shell } = resolveElectronLaunchSpec()
  const stamp = `${Date.now()}_${process.pid}_${Math.floor(Math.random() * 10000)}`
  const userDataDir = join(tmpdir(), `directcut_ui_userdata_${stamp}`)
  const isolatedCacheDir = join(tmpdir(), `directcut_ui_cache_${stamp}`)
  mkdirSync(userDataDir, { recursive: true })
  mkdirSync(isolatedCacheDir, { recursive: true })

  const args = [
    '.',
    '--remote-debugging-port=0',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    `--user-data-dir=${userDataDir}`
  ]
  const childEnv = {
    ...process.env,
    DIRECTCUT_CACHE_DIR: isolatedCacheDir,
    DIRECTCUT_TELA_CONFIG_PATH: extraEnv.DIRECTCUT_TELA_EXE ? join(isolatedCacheDir, 'tela_ui.json') : 'none',
    DIRECTCUT_YUE2_CONFIG_PATH: 'none',
    DIRECTCUT_VOICE_CONFIG_PATH: 'none',
    DIRECTCUT_RENDER_TIMING_PATH: join(isolatedCacheDir, 'render_timing_ui.json'),
    DIRECTCUT_SPENDING_CONFIG_PATH: join(isolatedCacheDir, 'spending_ui.json'),
    DIRECTCUT_OVERNIGHT_STATE_PATH: join(isolatedCacheDir, 'overnight_ui_e2e.json'),
    DIRECTCUT_PROVIDERS_CONFIG_PATH: join(isolatedCacheDir, 'providers_ui.json'),
    DIRECTCUT_ALLOW_MULTI_INSTANCE: '1',
    DIRECTCUT_NO_QUIT_PROMPT: '1',
    ...extraEnv
  }
  delete childEnv.ELECTRON_RUN_AS_NODE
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
  let mcpPort = Number(childEnv.DIRECTCUT_MCP_PORT || 0) || 0
  try {
    const cdpPort = await new Promise((resolvePort, rejectPort) => {
      const timer = setTimeout(() => {
        rejectPort(new Error(`Timed out waiting for Electron CDP DevTools port.\nLogs:\n${logs}`))
      }, 25000)

      const onChunk = (buf) => {
        const text = buf.toString('utf8')
        logs += text
        const mm = logs.match(/MCP Server listening at http:\/\/127\.0\.0\.1:(\d+)\/mcp/)
        if (mm) mcpPort = Number(mm[1])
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

    return { child, cdpPort, getMcpPort: () => mcpPort, pageWsUrl, userDataDir, isolatedCacheDir, getLogs: () => logs }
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

  async function clickAt(rawX, rawY, modifiers = 0) {
    const x = Math.round(rawX)
    const y = Math.round(rawY)
    const modifierFields = modifiers ? { modifiers } : {}
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', clickCount: 0, ...modifierFields })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, ...modifierFields })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1, ...modifierFields })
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

  async function pressKey({ key, code, keyCode, text = '', modifiers = 0 }) {
    const base = {
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
      ...(modifiers ? { modifiers } : {})
    }
    await cdp.send('Input.dispatchKeyEvent', {
      ...base,
      type: text && !modifiers ? 'keyDown' : 'rawKeyDown',
      ...(text && !modifiers ? { text, unmodifiedText: text } : {})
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
    const shot = await cdp.send(
      'Page.captureScreenshot',
      {
        format: 'png',
        fromSurface: true,
        clip: {
          x: Math.max(0, rect.x),
          y: Math.max(0, rect.y),
          width: Math.max(4, rect.width),
          height: Math.max(4, rect.height),
          scale: 1
        }
      },
      30000
    )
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

  // Ensure a standard desktop baseline viewport even on small headless/RDP virtual displays (e.g. 853x683)
  const nativeViewport = await evalJson(`({ w: window.innerWidth, h: window.innerHeight })`)
  const needsBaseViewportOverride = Boolean(nativeViewport && (nativeViewport.w < 1280 || nativeViewport.h < 760))
  const restoreBaseViewport = async () => {
    if (needsBaseViewportOverride) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1480,
        height: 940,
        deviceScaleFactor: 1,
        mobile: false
      })
    } else {
      await cdp.send('Emulation.clearDeviceMetricsOverride')
    }
  }
  if (needsBaseViewportOverride) {
    console.log(`[UI-SelfTest] Detected compact host display (${nativeViewport.w}x${nativeViewport.h}); applying 1480x940 baseline override`)
    await restoreBaseViewport()
    await sleep(200)
  }

  async function runCanvasImagePasteChecks() {
    await evalJson(`window.directStudio.callTool('new_project', { mode: 'studio', title: 'Canvas Image Paste E2E' })`)
    await clickSelector('[data-testid="stage-assets"]')
    await evalJson(`window.directStudio.callTool('mutate_canvas_graph', { addNodes: [{ id: 'paste_seed_script', kind: 'script', label: 'Internal Paste Seed', x: 120, y: 120, width: 296, height: 188, data: { text: 'Internal clipboard seed' } }] })`)
    await clickSelector('[data-testid="stage-compose"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="view-canvas-studio"]'))`), 'image paste canvas mounted', 8000)
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tela-wizard-dismiss"]'))`), 'optional Tela wizard dismissal button', 1200).catch(() => false)
    if (await evalJson(`Boolean(document.querySelector('[data-testid="tela-wizard-dismiss"]'))`)) await clickSelector('[data-testid="tela-wizard-dismiss"]')
    if (await evalJson(`Boolean(document.querySelector('[data-testid="mode-canvas"]:not(.active)'))`)) await clickSelector('[data-testid="mode-canvas"]')
    await waitFor(() => getRect('[data-testid="view-canvas-studio"] .canvas-viewport'), 'image paste viewport ready', 6000)
    const before = await evalJson(`(async () => {
      const graphResult = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const state = await window.directStudio.callTool('get_studio_state', {});
      const graph = graphResult?.data?.canvas || graphResult?.data || {};
      return { nodeIds: (graph.nodes || []).map((node) => node.id), assetIds: (state?.data?.project?.assets || state?.data?.assets || []).map((asset) => asset.id) };
    })()`)
    await clickSelector('[data-testid="btn-canvas-fit"]')
    await clickSelector('.react-flow__node[data-id="paste_seed_script"]')
    const seedSelected = Boolean(await waitFor(() => evalJson(`document.querySelector('.react-flow__node[data-id="paste_seed_script"]')?.classList.contains('selected')`), 'internal paste seed selected before Ctrl+C', 4000).catch(() => false))
    if (!seedSelected) throw new Error(`Internal paste seed selection failed: ${JSON.stringify(await evalJson(`(() => { const node = document.querySelector('.react-flow__node[data-id="paste_seed_script"]'); const r = node?.getBoundingClientRect(); const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null; return { className: node?.className, rect: r?.toJSON(), hit: hit?.outerHTML?.slice(0, 300), selected: Array.from(document.querySelectorAll('.react-flow__node.selected')).map((item) => item.getAttribute('data-id')), selectActive: document.querySelector('[data-testid="btn-canvas-tool-select"]')?.getAttribute('class') }; })()`))}`)
    const seedRect = await getRect('.react-flow__node[data-id="paste_seed_script"]')
    await rightClickAt(seedRect.cx, seedRect.cy)
    await clickSelector('[data-testid="canvas-context-item-copy"]')
    const dispatched = await evalJson(`(() => {
      const viewport = document.querySelector('[data-testid="view-canvas-studio"] .canvas-viewport');
      if (!viewport) return false;
      const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='), (char) => char.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], 'clipboard-a.png', { type: 'image/png' }));
      transfer.items.add(new File([bytes], 'clipboard-b.png', { type: 'image/png' }));
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer });
      Object.defineProperty(event, 'clipboardData', { configurable: true, value: transfer });
      let observed = null;
      viewport.addEventListener('paste', (pasteEvent) => { observed = { files: pasteEvent.clipboardData?.files?.length ?? -1, types: pasteEvent.clipboardData?.types ? Array.from(pasteEvent.clipboardData.types) : [] }; }, { capture: true, once: true });
      const unhandled = viewport.dispatchEvent(event);
      return { unhandled, observed, hasSubtleCrypto: Boolean(globalThis.crypto?.subtle) };
    })()`)
    if (dispatched.unhandled || dispatched.observed?.files !== 2) throw new Error(`Image paste fixture was not handled with two files: ${JSON.stringify(dispatched)}`)
    const pasted = await waitFor(() => evalJson(`(async () => {
      const graphResult = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const state = await window.directStudio.callTool('get_studio_state', {});
      const graph = graphResult?.data?.canvas || graphResult?.data || {};
      const created = (graph.nodes || []).filter((node) => !${JSON.stringify(before.nodeIds)}.includes(node.id));
      const assets = state?.data?.project?.assets || state?.data?.assets || [];
      const newAssets = assets.filter((asset) => !${JSON.stringify(before.assetIds)}.includes(asset.id));
      const selected = Array.from(document.querySelectorAll('.react-flow__node.selected')).map((node) => node.getAttribute('data-id'));
      return created.length === 2 && created.every((node) => node.kind === 'scene' && node.refId && node.refId === created[0].refId && node.data?.filePath) && newAssets.length === 1 && created.every((node) => selected.includes(node.id)) ? { created, newAssets, selected } : null;
    })()`), 'two pasted images create two selected nodes sharing one deduplicated asset', 10000).catch(async (error) => {
      const debug = await evalJson(`(async () => {
        const graphResult = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
        const state = await window.directStudio.callTool('get_studio_state', {});
        const graph = graphResult?.data?.canvas || graphResult?.data || {};
        return { graphResult, nodes: graph.nodes || [], assets: state?.data?.project?.assets || state?.data?.assets || [], stateError: state?.error || '', selected: Array.from(document.querySelectorAll('.react-flow__node.selected')).map((node) => node.getAttribute('data-id')), exceptions: ${JSON.stringify(uncaughtExceptions)}, consoleErrors: ${JSON.stringify(consoleErrors)} };
      })()`)
      await saveWindowScreenshot('canvas_image_paste_failure.png')
      console.warn(`[Canvas image paste debug] ${JSON.stringify(debug)}`)
      throw error
    })
    await evalJson(`document.querySelector('[data-testid="btn-canvas-undo"]')?.click()`)
    const undoOk = Boolean(await waitFor(() => evalJson(`(async () => {
      const graphResult = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const graph = graphResult?.data?.canvas || graphResult?.data || {};
      return ${JSON.stringify(pasted.created.map((node) => node.id))}.every((id) => !(graph.nodes || []).some((node) => node.id === id));
    })()`), 'single undo removes both pasted image nodes', 6000).catch(() => false))
    const preKeyboardIds = await evalJson(`(async () => { const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false }); const graph = result?.data?.canvas || result?.data || {}; return (graph.nodes || []).map((node) => node.id); })()`)
    await pressKey({ key: 'v', code: 'KeyV', keyCode: 86, modifiers: 2 })
    let internalDebug = null
    const internalKeyboardPasteOk = Boolean(await waitFor(() => evalJson(`(async () => {
      const graphResult = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const graph = graphResult?.data?.canvas || graphResult?.data || {};
      const created = (graph.nodes || []).filter((node) => !${JSON.stringify(preKeyboardIds)}.includes(node.id));
      return created.length === 1 && created[0].kind === 'script';
    })()`), 'internal node clipboard still pastes through Ctrl+V fallback', 4000).catch(async () => {
      internalDebug = await evalJson(`(async () => { const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false }); const graph = result?.data?.canvas || result?.data || {}; return { nodes: graph.nodes || [], selected: Array.from(document.querySelectorAll('.react-flow__node.selected')).map((node) => node.getAttribute('data-id')), active: document.activeElement?.getAttribute?.('data-testid') || document.activeElement?.tagName }; })()`)
      return false
    }))
    await evalJson(`document.querySelector('[data-testid="btn-canvas-undo"]')?.click()`)

    const previousClipboardText = await evalJson(`window.directStudio.readText()`).catch(() => '')
    const fixtureScriptPath = join(tmpdir(), `directcut_bitmap_fixture_${process.pid}_${Date.now()}.cjs`)
    const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    writeFileSync(fixtureScriptPath, `const { app, clipboard, nativeImage } = require('electron');\nconst image = nativeImage.createFromBuffer(Buffer.from('${pngBase64}', 'base64'));\napp.whenReady().then(() => { clipboard.writeImage(image); const read = clipboard.readImage(); process.stdout.write('READY:' + read.getSize().width + 'x' + read.getSize().height + '\\n'); });\nprocess.stdin.on('data', () => app.quit()); process.stdin.resume();\n`)
    let fixtureProc = null
    let nativeBitmapOk = false
    let nativeBitmapDetail = ''
    try {
      const electronExe = join(DESKTOP_DIR, 'node_modules', 'electron', 'dist', 'electron.exe')
      const fixtureEnv = { ...process.env }
      delete fixtureEnv.ELECTRON_RUN_AS_NODE
      fixtureProc = spawn(electronExe, [fixtureScriptPath], { cwd: REPO_ROOT, env: fixtureEnv, stdio: ['pipe', 'pipe', 'pipe'] })
      let stderr = ''
      fixtureProc.stderr.on('data', (chunk) => { stderr += String(chunk) })
      const readyText = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`bitmap fixture timeout: ${stderr}`)), 15000)
        let output = ''
        fixtureProc.stdout.on('data', (chunk) => {
          output += String(chunk)
          if (output.includes('READY:')) {
            clearTimeout(timer)
            resolve(output)
          }
        })
        fixtureProc.once('exit', (code) => { clearTimeout(timer); reject(new Error(`bitmap fixture exited ${code}: ${stderr}`)) })
      })
      const bridgeDataUrl = await evalJson(`window.directStudio.readImage()`)
      const bridgeOk = typeof bridgeDataUrl === 'string' && bridgeDataUrl.startsWith('data:image/png;base64,') && bridgeDataUrl.length > 80
      const beforeNativeIds = await evalJson(`(async () => { const r = await window.directStudio.callTool('get_canvas_graph', { autoSync: false }); const g = r?.data?.canvas || r?.data || {}; return (g.nodes || []).map((n) => n.id); })()`)
      await evalJson(`(() => {
        const viewport = document.querySelector('[data-testid="view-canvas-studio"] .canvas-viewport');
        const transfer = new DataTransfer();
        const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'clipboardData', { configurable: true, value: transfer });
        viewport.dispatchEvent(event);
        return true;
      })()`)
      const nativeNode = await waitFor(() => evalJson(`(async () => {
        const r = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
        const g = r?.data?.canvas || r?.data || {};
        const created = (g.nodes || []).filter((node) => !${JSON.stringify(beforeNativeIds)}.includes(node.id) && node.kind === 'scene' && node.data?.filePath);
        return created.length === 1 ? created[0] : null;
      })()`), 'system nativeImage clipboard bitmap falls back into a scene node', 8000).catch(() => null)
      nativeBitmapOk = Boolean(bridgeOk && nativeNode)
      nativeBitmapDetail = `ready=${readyText.trim()} bridgePng=${bridgeOk} node=${nativeNode?.id || 'none'}`
    } catch (error) {
      nativeBitmapDetail = error instanceof Error ? error.message : String(error)
    } finally {
      if (fixtureProc) {
        try { fixtureProc.stdin.end('quit\n') } catch {}
        await Promise.race([
          new Promise((resolve) => fixtureProc.once('exit', resolve)),
          sleep(1500).then(() => { if (fixtureProc.exitCode === null) fixtureProc.kill() })
        ])
      }
      rmSync(fixtureScriptPath, { force: true })
      if (typeof previousClipboardText === 'string') await evalJson(`window.directStudio.copyText(${JSON.stringify(previousClipboardText)})`).catch(() => {})
    }

    const ok = Boolean(undoOk && internalKeyboardPasteOk && nativeBitmapOk && uncaughtExceptions.length === 0 && consoleErrors.length === 0)
    return { ok, detail: `nodes=${pasted.created.length} sharedAsset=${pasted.created[0]?.refId === pasted.created[1]?.refId} newAssets=${pasted.newAssets.length} selected=${pasted.selected.length} imageUndo=${undoOk} internalCtrlV=${internalKeyboardPasteOk} nativeBitmap=${nativeBitmapOk}(${nativeBitmapDetail})${internalDebug ? ' debug=' + JSON.stringify(internalDebug) : ''} errors=${uncaughtExceptions.length}/${consoleErrors.length}` }
  }

  async function runPromptInputChecks() {
    const fixture = await evalJson(`(async () => {
      await window.directStudio.callTool('new_project', { mode: 'studio', title: 'Prompt Input E2E' });
      const result = await window.directStudio.callTool('add_shot', { title: 'Prompt Input Shot', code: 'P01', mode: 't2va', prompt: 'Original prompt' });
      const shotId = result?.data?.shotId || '';
      const linked = shotId ? await window.directStudio.callTool('mutate_canvas_graph', {
        addNodes: [{ id: 'prompt_reference_source', kind: 'script', label: 'Reference Hero', x: -360, y: 0, width: 280, height: 180, data: { text: 'Linked reference text' } }],
        connectEdges: [{ id: 'prompt_reference_edge', fromNodeId: 'prompt_reference_source', toNodeId: 'node_shot_' + shotId, port: 'prompt' }],
        syncProjectEntities: true
      }) : null;
      return { shotId, ok: Boolean(result?.ok && linked?.ok) };
    })()`)
    if (!fixture.ok || !fixture.shotId) throw new Error(`Prompt input fixture failed: ${JSON.stringify(fixture)}`)
    await clickSelector('[data-testid="stage-compose"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="view-canvas-studio"]'))`), 'prompt input canvas mounted', 8000)
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tela-wizard-dismiss"]'))`), 'optional Tela wizard dismissal button', 1200).catch(() => false)
    if (await evalJson(`Boolean(document.querySelector('[data-testid="tela-wizard-dismiss"]'))`)) await clickSelector('[data-testid="tela-wizard-dismiss"]')
    if (await evalJson(`Boolean(document.querySelector('[data-testid="mode-canvas"]:not(.active)'))`)) await clickSelector('[data-testid="mode-canvas"]')
    const nodeSelector = `.react-flow__node[data-id=${JSON.stringify(`node_shot_${fixture.shotId}`)}] .canvas-node-head`
    await waitFor(() => getRect(nodeSelector), 'prompt shot node mounted', 8000)
    await clickSelector('[data-testid="btn-canvas-fit"]')
    await clickAt((await getRect(nodeSelector)).cx, (await getRect(nodeSelector)).cy)
    await waitFor(() => evalJson(`(() => { const input = document.querySelector('[data-testid="canvas-dock-prompt"]'); return (input?.getAttribute('data-prompt-value') || '') === 'Original prompt' && input?.textContent === 'Original prompt'; })()`), 'prompt dock loaded', 6000)

    await clickSelector('[data-testid="canvas-dock-prompt-clear"]')
    const clearOk = Boolean(await waitFor(() => evalJson(`(document.querySelector('[data-testid="canvas-dock-prompt"]')?.getAttribute('data-prompt-value') || '') === '' && !document.querySelector('[data-testid="canvas-dock-prompt-clear"]')`), 'prompt clear button empties dock', 4000).catch(() => false))
    await clickSelector('[data-testid="canvas-dock-prompt"]')
    await pressKey({ key: 'z', code: 'KeyZ', keyCode: 90, modifiers: 2 })
    const clearUndoOk = Boolean(await waitFor(() => evalJson(`(document.querySelector('[data-testid="canvas-dock-prompt"]')?.getAttribute('data-prompt-value') || '') === 'Original prompt'`), 'prompt clear is undoable', 4000).catch(() => false))
    if (!clearUndoOk) {
      const debug = await evalJson(`(() => { const input = document.querySelector('[data-testid="canvas-dock-prompt"]'); return { value: input?.getAttribute('data-prompt-value'), text: input?.textContent, html: input?.innerHTML, active: document.activeElement?.getAttribute?.('data-testid') || document.activeElement?.tagName, exceptions: ${JSON.stringify(uncaughtExceptions)}, consoleErrors: ${JSON.stringify(consoleErrors)} }; })()`)
      await saveWindowScreenshot('prompt_clear_undo_failure.png')
      throw new Error(`Prompt clear undo failed: ${JSON.stringify(debug)}`)
    }
    await clickSelector('[data-testid="canvas-dock-prompt-clear"]')
    const secondClearOk = Boolean(await waitFor(() => evalJson(`(document.querySelector('[data-testid="canvas-dock-prompt"]')?.getAttribute('data-prompt-value') || '') === ''`), 'prompt cleared again after undo', 4000).catch(() => false))
    if (!secondClearOk) {
      const debug = await evalJson(`(async () => { const input = document.querySelector('[data-testid="canvas-dock-prompt"]'); const result = await window.directStudio.callTool('get_studio_state', {}); return { value: input?.getAttribute('data-prompt-value'), text: input?.textContent, html: input?.innerHTML, native: (result?.data?.project?.shots || []).find((item) => item.id === ${JSON.stringify(fixture.shotId)})?.prompt, exceptions: ${JSON.stringify(uncaughtExceptions)}, consoleErrors: ${JSON.stringify(consoleErrors)} }; })()`)
      await saveWindowScreenshot('prompt_second_clear_failure.png')
      throw new Error(`Prompt second clear failed: ${JSON.stringify(debug)}`)
    }
    await clickSelector('[data-testid="canvas-dock-prompt"]')
    await cdp.send('Input.insertText', { text: 'StartEnd' })
    await sleep(300)
    await pressKey({ key: 'Home', code: 'Home', keyCode: 36 })
    for (let index = 0; index < 5; index += 1) await pressKey({ key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 })
    const clipboardPrepared = await evalJson(`window.directCut.copyText(' + ')`)
    const clipboardReady = Boolean(await waitFor(() => evalJson(`window.directStudio.readText().then((text) => text === ' + ')`), 'system clipboard contains prompt fixture', 3000).catch(() => false))
    if (!clipboardReady) console.warn(`[Prompt clipboard preparation] written=${clipboardPrepared} readText returned empty; continuing so later assertions can report independently`)
    const promptRect = await getRect('[data-testid="canvas-dock-prompt"]')
    await evalJson(`(() => {
      window.__promptContextDebug = [];
      window.__promptContextListener = (event) => window.__promptContextDebug.push({ target: event.target?.getAttribute?.('data-testid') || event.target?.tagName || '', x: event.clientX, y: event.clientY, button: event.button, prevented: event.defaultPrevented });
      document.addEventListener('contextmenu', window.__promptContextListener, true);
    })()`)
    await rightClickAt(promptRect.cx, promptRect.cy)
    const menuOk = Boolean(await waitFor(() => evalJson(`(() => {
      const menu = document.querySelector('[data-testid="prompt-input-context-menu"]');
      const paste = document.querySelector('[data-testid="prompt-context-paste"]');
      if (!menu || !paste) return null;
      const rect = menu.getBoundingClientRect();
      return rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight;
    })()`), 'prompt context menu is visible and in viewport', 4000).catch(() => false))
    if (!menuOk) {
      console.warn(`[Prompt context debug] ${JSON.stringify(await evalJson(`(() => { const input = document.querySelector('[data-testid="canvas-dock-prompt"]'); const hit = document.elementFromPoint(${promptRect.cx}, ${promptRect.cy}); const menu = document.querySelector('[data-testid="prompt-input-context-menu"]'); return { events: window.__promptContextDebug || [], disabled: input?.disabled, hit: hit?.getAttribute?.('data-testid') || hit?.className || hit?.tagName || '', menu: menu?.getBoundingClientRect().toJSON() || null }; })()`))}`)
      await saveWindowScreenshot('prompt_context_failure.png')
    }
    await clickSelector('[data-testid="prompt-context-paste"]')
    const pasteOk = Boolean(await waitFor(() => evalJson(`(document.querySelector('[data-testid="canvas-dock-prompt"]')?.getAttribute('data-prompt-value') || '') === 'Start + End'`), 'prompt context paste replaces caret selection', 4000).catch(() => false))
    if (!pasteOk) {
      console.warn(`[Prompt paste debug] ${JSON.stringify(await evalJson(`(async () => { const result = await window.directStudio.callTool('get_studio_state', {}); return { value: (document.querySelector('[data-testid="canvas-dock-prompt"]')?.getAttribute('data-prompt-value') || '') || '', native: (result?.data?.project?.shots || []).find((item) => item.id === ${JSON.stringify(fixture.shotId)})?.prompt || '', clipboard: await window.directStudio.readText(), menu: Boolean(document.querySelector('[data-testid="prompt-input-context-menu"]')), error: document.querySelector('[data-testid="prompt-context-paste"]')?.textContent || '' }; })()`))}`)
      await saveWindowScreenshot('prompt_paste_failure.png')
    }
    const pasteSaved = Boolean(await waitFor(() => evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_studio_state', {});
      const shot = (result?.data?.project?.shots || []).find((item) => item.id === ${JSON.stringify(fixture.shotId)});
      return shot?.prompt === 'Start + End';
    })()`), 'pasted dock prompt saved to native shot', 6000).catch(() => false))
    await clickSelector('[data-testid="canvas-dock-prompt-clear"]')
    const clearSaved = Boolean(await waitFor(() => evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_studio_state', {});
      const shot = (result?.data?.project?.shots || []).find((item) => item.id === ${JSON.stringify(fixture.shotId)});
      return shot?.prompt === '';
    })()`), 'clear button saved empty prompt to native shot', 6000).catch(() => false))

    await clickSelector('[data-testid="canvas-dock-prompt"]')
    await clickSelector('[data-testid="btn-canvas-dock-at"]')
    await waitFor(() => getRect('[data-testid="canvas-mention-menu"] .dc-canvas-mention-item'), 'mention reference option mounted', 4000)
    await clickSelector('[data-testid="canvas-mention-menu"] .dc-canvas-mention-item')
    const mentionInserted = Boolean(await waitFor(() => evalJson(`(() => {
      const input = document.querySelector('[data-testid="canvas-dock-prompt"]');
      const mention = input?.querySelector('.dc-canvas-inline-mention[data-mention-node-id="prompt_reference_source"]');
      return Boolean(mention) && (input?.getAttribute('data-prompt-value') || '') === '@[Reference Hero] ';
    })()`), 'inline mention preserves stable source identity', 4000).catch(() => false))
    await pressKey({ key: 'Backspace', code: 'Backspace', keyCode: 8 })
    await pressKey({ key: 'Backspace', code: 'Backspace', keyCode: 8 })
    const mentionAtomicDelete = Boolean(await waitFor(() => evalJson(`(() => {
      const input = document.querySelector('[data-testid="canvas-dock-prompt"]');
      return !input?.querySelector('.dc-canvas-inline-mention') && (input?.getAttribute('data-prompt-value') || '') === '';
    })()`), 'inline mention is deleted atomically', 4000).catch(() => false))

    const head = await getRect(nodeSelector)
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: head.cx, y: head.cy, button: 'left', buttons: 1, clickCount: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: head.cx, y: head.cy, button: 'left', buttons: 0, clickCount: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: head.cx, y: head.cy, button: 'left', buttons: 1, clickCount: 2 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: head.cx, y: head.cy, button: 'left', buttons: 0, clickCount: 2 })
    await waitFor(() => getRect('[data-testid="canvas-inspector-prompt"]'), 'generic node inspector prompt mounted', 5000)
    await clickSelector('[data-testid="canvas-inspector-prompt"]')
    await evalJson(`document.querySelector('[data-testid="canvas-inspector-prompt"]')?.focus()`)
    await cdp.send('Input.insertText', { text: 'Inspector prompt' })
    const inspectorTyped = Boolean(await waitFor(() => evalJson(`document.querySelector('[data-testid="canvas-inspector-prompt"]')?.value === 'Inspector prompt'`), 'generic inspector accepts typed text', 3000).catch(() => false))
    if (!inspectorTyped) {
      await saveWindowScreenshot('prompt_inspector_typed_failure.png')
      throw new Error(`Inspector input did not accept text: ${JSON.stringify(await evalJson(`({ value: document.querySelector('[data-testid="canvas-inspector-prompt"]')?.value, active: document.activeElement?.getAttribute?.('data-testid') || document.activeElement?.tagName || '', drawer: Boolean(document.querySelector('[data-testid="canvas-inspector-prompt"]')) })`))}`)
    }
    await clickSelector('[data-testid="canvas-inspector-prompt-clear"]')
    const inspectorClear = await evalJson(`document.querySelector('[data-testid="canvas-inspector-prompt"]')?.value === ''`)
    await evalJson(`window.directCut.copyText('From clipboard')`)
    const inspectorRect = await getRect('[data-testid="canvas-inspector-prompt"]')
    await rightClickAt(inspectorRect.cx, inspectorRect.cy)
    await clickSelector('[data-testid="prompt-context-paste"]')
    const inspectorPaste = Boolean(await waitFor(() => evalJson(`document.querySelector('[data-testid="canvas-inspector-prompt"]')?.value === 'From clipboard'`), 'generic inspector context paste', 4000).catch(() => false))
    await clickSelector('[data-testid="btn-canvas-save-node"]')
    const inspectorSaved = Boolean(await waitFor(() => evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_studio_state', {});
      const shot = (result?.data?.project?.shots || []).find((item) => item.id === ${JSON.stringify(fixture.shotId)});
      return shot?.prompt === 'From clipboard';
    })()`), 'generic inspector paste saved through existing action', 6000).catch(() => false))
    await evalJson(`(() => { if (window.__promptContextListener) document.removeEventListener('contextmenu', window.__promptContextListener, true); delete window.__promptContextListener; delete window.__promptContextDebug; })()`)
    await saveWindowScreenshot('prompt_input_clear_context_paste.png')
    const ok = Boolean(clearOk && clearUndoOk && menuOk && pasteOk && pasteSaved && clearSaved && mentionInserted && mentionAtomicDelete && inspectorClear && inspectorPaste && inspectorSaved && uncaughtExceptions.length === 0 && consoleErrors.length === 0)
    return { ok, detail: `clear=${clearOk} undo=${clearUndoOk} menu=${menuOk} paste=${pasteOk} native=${pasteSaved}/${clearSaved} mention=${mentionInserted}/${mentionAtomicDelete} inspector=${inspectorClear}/${inspectorPaste}/${inspectorSaved} errors=${uncaughtExceptions.length}/${consoleErrors.length}` }
  }


  if (argv.includes('--canvas-recovery-only')) {
    const recoveryResult = await runCanvasRecoveryChecks()
    assertCheck('CANVAS_RECOVERY.real_failure_locate_group_and_retry', recoveryResult.ok, recoveryResult.detail)
    return
  }

  if (argv.includes('--canvas-image-paste-only')) {
    const imageResult = await runCanvasImagePasteChecks()
    assertCheck('CANVAS_IMAGE_PASTE.files_dedupe_select_and_single_undo', imageResult.ok, imageResult.detail)
    return
  }

  if (argv.includes('--prompt-input-only')) {
    const promptResult = await runPromptInputChecks()
    assertCheck('PROMPT_INPUT.clear_context_paste_native_save', promptResult.ok, promptResult.detail)
    return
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

  // P0 #3 regression guard: default Untitled project (first Solid clip at t=0, fadeIn=0) must render non-black on cold start
  const defaultPreviewCap = await waitFor(async () => {
    const cap = await captureElementPixels('[data-testid="preview-canvas"]')
    if (cap.stats.nonBlackRatio > 0.5 && cap.stats.meanLuma > 10) return cap
    return null
  }, 'default project 0s preview non-black pixels', 15000, 250)

  const brandInfo = await evalJson(`({
    title: document.title || '',
    hasDirectCut: typeof window.directCut === 'object' && window.directCut !== null,
    noLegacyEditQuickbar: !document.querySelector('[data-testid="edit-stage-quickbar"]')
  })`)
  const allPositive = coreSelectors.every((id) => coreLayout?.[id]?.w > 0 && coreLayout?.[id]?.h > 0)
  const brandOk = Boolean(brandInfo?.title?.includes('DirectCut') && brandInfo?.hasDirectCut && brandInfo?.noLegacyEditQuickbar)
  assertCheck(
    'UI.01_boot_and_core_layout',
    Boolean(homeLanding) && allPositive && brandOk && Boolean(defaultPreviewCap),
    `home=${homeLanding.homeW}x${homeLanding.homeH} tela="${homeLanding.telaText}" defaultPreview(nonBlk=${(defaultPreviewCap.stats.nonBlackRatio * 100).toFixed(1)}%,mean=${defaultPreviewCap.stats.meanLuma.toFixed(1)}) title="${brandInfo?.title || ''}" bridge=${brandInfo?.hasDirectCut} noQuickbar=${brandInfo?.noLegacyEditQuickbar} ` +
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

  const settingsTabs = ['general', 'tela', 'shortcuts', 'ai', 'models', 'fonts', 'updates']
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
      const dlMgr = document.querySelector('[data-testid="local-models-download-manager"]');
      const dlPauseAll = document.querySelector('[data-testid="btn-models-pause-all"]');
      const dlResumeAll = document.querySelector('[data-testid="btn-models-resume-all"]');
      const cards = document.querySelectorAll('.model-card');
      if (!badge || !dlMgr || !dlPauseAll || !dlResumeAll || cards.length < 9) return null;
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

  // Verify Fonts tab (SIL OFL 1.1 open-source commercial font download manager)
  await clickSelector('[data-testid="settings-tab-fonts"]')
  const fontsInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const root = document.querySelector('[data-testid="fonts-settings-tab"]');
      const dlMgr = document.querySelector('[data-testid="fonts-download-manager"]');
      const btnPack = document.querySelector('[data-testid="btn-font-pack-core_vf"]');
      if (!root || !dlMgr || !btnPack) return null;
      const cards = root.querySelectorAll('.model-card');
      if (cards.length < 15) return null;
      const badges = root.querySelectorAll('[data-testid^="font-license-"]');
      const allOfl = badges.length >= 15 && Array.from(badges).every((b) => (b.textContent || '').includes('SIL OFL 1.1'));
      const jpWarn = Boolean(document.querySelector('[data-testid="fonts-jp-conflict-warning"]'));
      return { cardCount: cards.length, allOfl, jpWarn, badgeCount: badges.length };
    })()`)
  }, 'fonts tab with >=15 SIL OFL 1.1 cards and download manager controls', 12000)

  await saveWindowScreenshot('ui_01b_settings_fonts.png')

  // Verify Tela Storage tab download queue management controls
  await clickSelector('[data-testid="settings-tab-tela"]')
  await waitFor(() => getRect('[data-testid="tela-subtab-storage"]'), 'tela storage subtab visible', 6000)
  await clickSelector('[data-testid="tela-subtab-storage"]')
  const telaQueueControlsOk = await waitFor(
    () =>
      evalJson(`Boolean(
        document.querySelector('[data-testid="tela-queue-pause-all"]') &&
        document.querySelector('[data-testid="tela-queue-resume-all"]') &&
        document.querySelector('[data-testid="tela-queue-clear-finished"]')
      )`),
    'tela storage queue management controls mounted',
    6000
  )

  // Close settings via real Escape key
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  const settingsClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="settings-tab-general"]')`),
    'settings modal closed via Escape',
    5000
  )

  assertCheck(
    'UI.02_settings_5_tabs_and_models',
    tabsAllActive && Boolean(telaQueueControlsOk) && modelsInfo.cardCount >= 9 && modelsInfo.hasSileroVad && modelsInfo.hasModnet && fontsInfo.cardCount >= 15 && fontsInfo.allOfl && settingsClosed,
    `tabs=${visitedTabs.join('>')} cards=${modelsInfo.cardCount} fonts=${fontsInfo.cardCount}/ofl=${fontsInfo.allOfl}/jpWarn=${fontsInfo.jpWarn} telaQueueBtns=${Boolean(telaQueueControlsOk)} sileroVad=${modelsInfo.hasSileroVad} modnet=${modelsInfo.hasModnet} onnxReady=${modelsInfo.onnxReady} badge="${modelsInfo.badgeText.slice(0, 56)}"`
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
  // Wait for first native frame render and transport badge hydration (hidden by default unless showPerfInfo is enabled)
  const badgeInfo = await waitFor(async () => {
    return evalJson(`(() => {
      const el = document.querySelector('[data-testid="preview-transport-badge"]');
      if (!el) return null;
      const backend = el.getAttribute('data-render-backend') || '';
      const mode = el.getAttribute('data-transport-mode') || '';
      const perfVis = el.getAttribute('data-perf-visible') || '';
      const hiddenByDefault = getComputedStyle(el).display === 'none';
      const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (!text) return null;
      return { backend, mode, perfVis, hiddenByDefault, text };
    })()`)
  }, 'preview transport badge hydrated', 10000)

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
    const visibleDirectIds = ['tl-btn-insert', 'tl-btn-snap-menu', 'btn-merge-clips'];
    const found = {};
    for (const id of visibleDirectIds) {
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
      visibleBtnCount: btns.length,
      overlapCount,
      maxBtnH: Math.round(maxBtnH),
      found
    };
  })()`)
  await saveWindowScreenshot('ui_11_layout_1280x720.png')
  await restoreBaseViewport()
  await sleep(180)

  // Verify Phase 1 timeline toggles inside Snap & Link portal menu respond to real clicks and restore cleanly
  const ensureSnapMenuOpen = async () => {
    const open = await evalJson(`Boolean(document.querySelector('[data-testid="tl-snap-menu"]'))`)
    if (!open) {
      await clickSelector('[data-testid="tl-btn-snap-menu"]')
      await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tl-snap-menu"]'))`), 'tl-snap-menu open', 4000)
    }
  }
  const phase1ToggleResults = {}
  for (const tid of ['toggle-frame-quantize', 'toggle-magnetic-timeline', 'toggle-linkage']) {
    await ensureSnapMenuOpen()
    const before = await evalJson(`Boolean(document.querySelector('[data-testid="${tid}"]')?.classList.contains('active'))`)
    await clickSelector(`[data-testid="${tid}"]`)
    await ensureSnapMenuOpen()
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
    await ensureSnapMenuOpen()
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="${tid}"]')?.classList.contains('active')) === ${JSON.stringify(before)}`),
      `${tid} restored`,
      4000
    )
    phase1ToggleResults[tid] = { before, after: afterRes.active }
  }
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  await sleep(100)
  const snapMenuStillOpen = await evalJson(`Boolean(document.querySelector('[data-testid="tl-snap-menu"]'))`)
  if (snapMenuStillOpen) {
    await clickSelector('[data-testid="tl-btn-snap-menu"]')
    await sleep(80)
  }
  const phase1ControlsOk = Boolean(
    phase1ToolbarAudit &&
      !phase1ToolbarAudit.missing &&
      phase1ToolbarAudit.overflow <= 2 &&
      phase1ToolbarAudit.visibleBtnCount <= 14 &&
      phase1ToolbarAudit.overlapCount === 0 &&
      phase1ToolbarAudit.maxBtnH <= 32 &&
      ['tl-btn-insert', 'tl-btn-snap-menu', 'btn-merge-clips'].every(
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
      : `ov=${phase1ToolbarAudit?.overflow} btns=${phase1ToolbarAudit?.visibleBtnCount} overlap=${phase1ToolbarAudit?.overlapCount} maxH=${phase1ToolbarAudit?.maxBtnH} toggles=${JSON.stringify(phase1ToggleResults)}`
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
      for (const row of [0, 1, 2, 3, 4]) {
        await clickAt(tlRectForClick.x + 90, tlRectForClick.y + 36 + 56 * row + 24)
        await sleep(160)
        const vTab = await getRect('[data-testid="inspector-tab-video"]')
        if (vTab && vTab.width > 0) {
          await clickSelector('[data-testid="inspector-tab-video"]')
          await sleep(160)
        }
        if (await evalJson(`Boolean(document.querySelector('[data-testid="select-blend-mode"]'))`)) break
      }
    }
  }

  const blendAndFlipAudit = await waitFor(
    () =>
      evalJson(`(() => {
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
  })()`),
    'blend mode and flip controls rendered',
    4000
  ).catch(() => null)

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
  await restoreBaseViewport()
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
  await clickSelector('[data-testid="tl-btn-insert"]')
  await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tl-insert-menu"]'))`), 'tl-insert-menu open for +V', 4000)
  await clickSelector('[data-testid="tl-insert-video-track"]')
  await sleep(100)
  await clickSelector('[data-testid="tl-btn-insert"]')
  await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tl-insert-menu"]'))`), 'tl-insert-menu open for +A', 4000)
  await clickSelector('[data-testid="tl-insert-audio-track"]')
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
  await restoreBaseViewport()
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
  const findAndClickTimelineClip = async (trackPrefixes, checkExpr, { modifiers = 0, beforeClick = null, xOffsets = [60, 150, 260, 400, 560] } = {}) => {
    const rowCount = await evalJson(`document.querySelectorAll('.track-header-row').length`)
    for (let rIdx = 0; rIdx < rowCount; rIdx++) {
      const rowLabel = await evalJson(`(document.querySelectorAll('.track-header-row')[${rIdx}]?.textContent || '').trim()`)
      if (trackPrefixes.length > 0 && !trackPrefixes.some((p) => rowLabel.startsWith(p))) continue
      for (const xOff of xOffsets) {
        if (beforeClick) await beforeClick()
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
          await clickAt(targetPt.x, targetPt.y, modifiers)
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

  await clickSelector('[data-testid="tl-btn-insert"]')
  await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tl-insert-menu"]'))`), 'tl-insert-menu open for voiceover on', 4000)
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
  await clickSelector('[data-testid="tl-btn-insert"]')
  await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tl-insert-menu"]'))`), 'tl-insert-menu open for voiceover off', 4000)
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
  await clickSelector('[data-testid="delivery-advanced-codecs"] > summary')
  await waitFor(() => getRect('[data-testid="export-codec-select"]'), 'export-codec-select visible after expanding advanced delivery settings', 6000)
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
      fxPkgInfo?.count === 9 &&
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

  const openProduceStage = async () => {
    await clickSelector('[data-testid="stage-compose"]')
    await waitFor(() => getRect('[data-testid="mode-video"]'), 'Create page exposes legacy Produce subview', 6000)
    await clickSelector('[data-testid="mode-video"]')
    await waitFor(() => getRect('[data-testid="stage-view-produce"]'), 'produce stage mounted', 8000)
  }

  // Prepare 2 shots with real rendered takes inside the unified in-process Studio engine
  await openProduceStage()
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

  const dismissAnyTelaWizard = async () => {
    await evalJson(`(() => {
      const wiz = document.querySelector('[data-testid="tela-first-run-wizard"]');
      if (!wiz) return;
      const btns = Array.from(wiz.querySelectorAll('button'));
      const skip = btns.find((b) => /跳过|暂不|关闭|Skip|Close|Later/i.test(b.textContent || ''));
      if (skip) skip.click();
    })()`)
    await sleep(120)
  }

  // Trigger lightweight studio state sync on Produce stage so push dropdown sees both shots with takes
  await clickSelector('[data-testid="stage-edit"]')
  await openProduceStage()
  await waitFor(
    () => evalJson(`Boolean(document.querySelector('[data-testid="btn-push-to-timeline"]'))`),
    'btn-push-to-timeline visible on ProduceStage',
    8000
  )
  await dismissAnyTelaWizard()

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
  // 21. DirectCut v2.0.0 Merge Special Suite (M01 - M12)
  // =========================================================================

  const blurActive = () =>
    evalJson(`document.activeElement && typeof document.activeElement.blur === 'function' && document.activeElement.blur()`)

  // -------------------------------------------------------------------------
  // M01: Start Landing + Ctrl+1..6 Switch All 6 Stages + Subview Memory
  // -------------------------------------------------------------------------
  const m01StageOrder = [
    { num: 1, id: 'start', testId: 'stage-start', setSub: null, defaultSub: 'mode-home' },
    { num: 2, id: 'assets', testId: 'stage-assets', setSub: 'mode-image', defaultSub: 'mode-assets' },
    { num: 3, id: 'compose', testId: 'stage-compose', setSub: 'mode-director3d', defaultSub: 'mode-canvas' },
    { num: 4, id: 'produce', testId: 'stage-compose', setSub: null, defaultSub: 'mode-video' },
    { num: 5, id: 'edit', testId: 'stage-edit', setSub: 'mode-edit-script', defaultSub: 'mode-edit-timeline' },
    { num: 6, id: 'deliver', testId: 'stage-deliver', setSub: 'mode-versions', defaultSub: 'mode-export' }
  ]

  await blurActive()
  const m01Pass1 = []
  for (const st of m01StageOrder) {
    await blurActive()
    await pressKey({ key: String(st.num), code: `Digit${st.num}`, keyCode: 48 + st.num, modifiers: 2 })
    const activeOk = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="${st.testId}"]')?.classList.contains('active')`),
      `M01 Ctrl+${st.num} -> ${st.testId}`,
      5000
    )
    await dismissAnyTelaWizard()
    if (st.setSub) {
      await clickSelector(`[data-testid="${st.setSub}"]`)
      await waitFor(
        () => evalJson(`document.querySelector('[data-testid="${st.setSub}"]')?.classList.contains('active')`),
        `M01 select subview ${st.setSub}`,
        5000
      )
    }
    m01Pass1.push({ stage: st.id, activeOk: Boolean(activeOk) })
  }

  // Re-visit all 6 stages purely via Ctrl+1..6 and assert remembered subviews
  const m01Memory = []
  for (const st of m01StageOrder) {
    await blurActive()
    await pressKey({ key: String(st.num), code: `Digit${st.num}`, keyCode: 48 + st.num, modifiers: 2 })
    await waitFor(
      () => evalJson(`document.querySelector('[data-testid="${st.testId}"]')?.classList.contains('active')`),
      `M01 revisit Ctrl+${st.num} -> ${st.testId}`,
      5000
    )
    if (st.setSub) {
      const remembered = await waitFor(
        () => evalJson(`document.querySelector('[data-testid="${st.setSub}"]')?.classList.contains('active')`),
        `M01 remembered subview ${st.setSub}`,
        4000
      )
      m01Memory.push(`${st.id}:${st.setSub}=${Boolean(remembered)}`)
      // Restore default subview for clean subsequent checks
      await clickSelector(`[data-testid="${st.defaultSub}"]`)
      await sleep(100)
    } else if (st.id === 'produce') {
      const prodMounted = await evalJson(`Boolean(document.querySelector('[data-testid="stage-view-produce"]'))`)
      m01Memory.push(`${st.id}:mode-video=${Boolean(prodMounted)}`)
    } else {
      const homeMounted = await evalJson(`Boolean(document.querySelector('[data-testid="view-home-studio"]'))`)
      m01Memory.push(`${st.id}:mode-home=${Boolean(homeMounted)}`)
    }
  }

  // Return to Edit stage Timeline cleanly
  await blurActive()
  await pressKey({ key: '5', code: 'Digit5', keyCode: 53, modifiers: 2 })
  await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M01 returned to edit timeline', 6000)

  const m01Ok =
    Boolean(homeLanding?.homeW > 0 && homeLanding?.homeH > 0) &&
    m01Pass1.length === 6 &&
    m01Pass1.every((x) => x.activeOk) &&
    m01Memory.length === 6 &&
    m01Memory.every((s) => s.endsWith('=true'))
  assertCheck(
    'M01_start_landing_ctrl_1_to_6_and_subview_memory',
    m01Ok,
    `bootHome=${homeLanding?.homeW}x${homeLanding?.homeH} ctrl1_6=6/6 mem=[${m01Memory.join(', ')}]`
  )

  // -------------------------------------------------------------------------
  // M02: Ctrl+K Command Execution + ">" Prefix Magic AI Local Fastpath Draft
  // -------------------------------------------------------------------------
  await blurActive()
  await pressKey({ key: 'k', code: 'KeyK', keyCode: 75, modifiers: 2 })
  await waitFor(() => getRect('[data-testid="cmdk-input"]'), 'M02 cmdk-input visible via Ctrl+K', 5000)
  await clickSelector('[data-testid="cmdk-input"]')
  await cdp.send('Input.insertText', { text: 'Deliver' })
  await sleep(180)
  const m02MatchedCount = await evalJson(`document.querySelectorAll('[data-testid="cmdk-list"] .dc-cmdk-item').length`)
  await pressKey({ key: 'Enter', code: 'Enter', keyCode: 13 })
  const m02CmdSwitchedDeliver = await waitFor(
    () => evalJson(`document.querySelector('[data-testid="stage-deliver"]')?.classList.contains('active')`),
    'M02 cmdk keyword command switched to Deliver stage',
    5000
  )

  // Return to Edit stage, open Ctrl+K, type ">" to auto-switch to Magic AI local fastpath & generate Draft
  await clickSelector('[data-testid="stage-edit"]')
  await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M02 back to edit stage', 5000)
  await blurActive()
  await pressKey({ key: 'k', code: 'KeyK', keyCode: 75, modifiers: 2 })
  await waitFor(() => getRect('[data-testid="cmdk-input"]'), 'M02 cmdk-input open for > Magic AI', 5000)
  await clickSelector('[data-testid="cmdk-input"]')
  await cdp.send('Input.insertText', { text: '>' })
  const m02MagicPanelRect = await waitFor(
    () => getRect('[data-testid="cmdk-magic-panel"]'),
    'M02 ">" prefix switched to cmdk-magic-panel',
    5000
  )
  // Select Local Fastpath & ensure Draft Review toggle is ON
  await clickSelector('[data-testid="magic-engine-local"]')
  await sleep(120)
  await evalJson(`(() => {
    const btn = document.querySelector('.dc-cmdk-magic-right-opts button.tool-btn');
    if (btn && !btn.classList.contains('active')) btn.click();
  })()`)
  await sleep(120)
  await clickSelector('[data-testid="magic-bar-input"]')
  await cdp.send('Input.insertText', { text: 'Add a gentle zoom in on all clips' })
  await sleep(120)
  await clickSelector('[data-testid="cmdk-magic-run"]')
  const m02DraftReady = await waitFor(async () => {
    return evalJson(`(() => {
      const applyBtn = document.querySelector('[data-testid="cmdk-magic-apply-draft"]');
      const resBox = document.querySelector('[data-testid="cmdk-magic-result"]');
      if (!applyBtn || !resBox) return null;
      return {
        reply: (resBox.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 120)
      };
    })()`)
  }, 'M02 Magic AI local fastpath generated sandbox Draft', 12000)

  // Discard sandbox Draft cleanly and close palette via Escape
  await evalJson(`(() => {
    const bar = document.querySelector('.dc-cmdk-draft-bar');
    const discard = bar ? Array.from(bar.querySelectorAll('button')).find((b) => b.getAttribute('data-testid') !== 'cmdk-magic-apply-draft') : null;
    if (discard) discard.click();
  })()`)
  await sleep(180)
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  const m02Closed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="command-palette"]')`),
    'M02 command palette closed',
    5000
  )

  const m02Ok = Boolean(
    m02MatchedCount > 0 && m02CmdSwitchedDeliver && m02MagicPanelRect && m02DraftReady?.reply && m02Closed
  )
  assertCheck(
    'M02_cmdk_command_and_magic_fastpath_draft',
    m02Ok,
    `cmdMatches=${m02MatchedCount} switchedDeliver=${m02CmdSwitchedDeliver} magicDraft="${(m02DraftReady?.reply || '').slice(0, 56)}"`
  )

  // -------------------------------------------------------------------------
  // M03: Scoped Arrow Keys (Edit: Frame Step vs Produce: Shot Switch, Isolated)
  // -------------------------------------------------------------------------
  await clickSelector('[data-testid="stage-edit"]')
  await clickSelector('[data-testid="mode-edit-timeline"]')
  await evalJson(`window.directStudio.callTool('playback', { action: 'seek', time: 1.0 })`)
  await sleep(220)

  const parseTcFrames = (tc) => {
    const m = String(tc || '').match(/(\d+):(\d+):(\d+):(\d+)/)
    if (!m) return -1
    return ((Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 30) + Number(m[4])
  }

  const m03ShotBeforeEdit = await evalJson(
    `(async () => (await window.directStudio.callTool('get_studio_state', {}))?.data?.uiState?.selectedShotId || '')()`
  )
  const m03TcInit = await evalJson(`(document.querySelector('.timecode-main')?.textContent || '').trim()`)
  await blurActive()
  await pressKey({ key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 })
  await pressKey({ key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 })
  await pressKey({ key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 })
  const m03TcAfterRight3 = await evalJson(`(document.querySelector('.timecode-main')?.textContent || '').trim()`)
  await pressKey({ key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 })
  const m03TcAfterLeft1 = await evalJson(`(document.querySelector('.timecode-main')?.textContent || '').trim()`)
  const m03ShotAfterEdit = await evalJson(
    `(async () => (await window.directStudio.callTool('get_studio_state', {}))?.data?.uiState?.selectedShotId || '')()`
  )

  const f0 = parseTcFrames(m03TcInit)
  const fRight = parseTcFrames(m03TcAfterRight3)
  const fLeft = parseTcFrames(m03TcAfterLeft1)
  const m03EditStepOk = f0 >= 0 && fRight > f0 && fLeft < fRight && m03ShotBeforeEdit === m03ShotAfterEdit

  // Switch to Produce stage and press ArrowRight / ArrowLeft: must switch shots without moving edit playhead
  await openProduceStage()
  await waitFor(() => getRect('[data-testid="stage-view-produce"]'), 'M03 produce stage visible', 6000)
  await dismissAnyTelaWizard()
  const m03PlayheadBeforeProd = await evalJson(
    `(async () => Number((await window.directStudio.callTool('get_project', {}))?.data?.playhead ?? -1))()`
  )
  const m03ProdShot0 = await evalJson(
    `(async () => (await window.directStudio.callTool('get_studio_state', {}))?.data?.uiState?.selectedShotId || '')()`
  )
  await blurActive()
  await pressKey({ key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 })
  const m03ProdShotNext = await waitFor(async () => {
    const id = await evalJson(
      `(async () => (await window.directStudio.callTool('get_studio_state', {}))?.data?.uiState?.selectedShotId || '')()`
    )
    return id && id !== m03ProdShot0 ? id : null
  }, 'M03 ArrowRight switched selected shot on Produce stage', 6000)

  await pressKey({ key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 })
  const m03ProdShotBack = await waitFor(async () => {
    const id = await evalJson(
      `(async () => (await window.directStudio.callTool('get_studio_state', {}))?.data?.uiState?.selectedShotId || '')()`
    )
    return id === m03ProdShot0 ? id : null
  }, 'M03 ArrowLeft returned to previous shot on Produce stage', 6000)

  const m03PlayheadAfterProd = await evalJson(
    `(async () => Number((await window.directStudio.callTool('get_project', {}))?.data?.playhead ?? -1))()`
  )
  const m03ProdIsolatedOk =
    Boolean(m03ProdShot0 && m03ProdShotNext && m03ProdShotNext !== m03ProdShot0 && m03ProdShotBack === m03ProdShot0) &&
    Math.abs(m03PlayheadAfterProd - m03PlayheadBeforeProd) < 0.005

  assertCheck(
    'M03_scoped_arrow_keys_edit_vs_produce',
    m03EditStepOk && m03ProdIsolatedOk,
    `editTc=${m03TcInit}->${m03TcAfterRight3}->${m03TcAfterLeft1}(shotUnchanged=${m03ShotBeforeEdit === m03ShotAfterEdit}) produceShot=${m03ProdShot0}->${m03ProdShotNext}->${m03ProdShotBack}(playheadDelta=${Math.abs(m03PlayheadAfterProd - m03PlayheadBeforeProd).toFixed(4)}s)`
  )

  // -------------------------------------------------------------------------
  // M04 / M05 / M06: Push 2 Shots to V1/A1 + Take Update Badge (In/Out) + Back to Produce
  // -------------------------------------------------------------------------
  const m04Prep = await evalJson(`(async () => {
    const medRes = await window.directStudio.callTool('list_media', {});
    const assets = Array.isArray(medRes?.data) ? medRes.data : [];
    const videosWithAudio = assets.filter((a) => a && a.kind === 'video' && a.has_audio && typeof a.path === 'string' && a.path.length > 0);
    const videosAny = assets.filter((a) => a && a.kind === 'video' && typeof a.path === 'string' && a.path.length > 0);
    const pool = videosWithAudio.length > 0 ? videosWithAudio : videosAny;
    if (pool.length === 0) return { ok: false, reason: 'no_video_media' };
    const v1 = pool[0];
    const v2 = pool[1] || pool[0];
    await window.directStudio.callTool('new_project', { mode: 'studio', title: 'M04MatrixDemo' });
    const r1 = await window.directStudio.callTool('add_shot', { title: 'M04 Shot A', code: 'M01', dialogue: 'Line one' });
    const r2 = await window.directStudio.callTool('add_shot', { title: 'M04 Shot B', code: 'M02', dialogue: 'Line two' });
    const s1 = r1?.data?.shotId || '';
    const s2 = r2?.data?.shotId || '';
    if (!s1 || !s2) return { ok: false, reason: 'add_shot_failed' };
    const t1 = await window.directStudio.callTool('manage_takes', {
      shotId: s1,
      action: 'add',
      take: { id: 'TK-M1', outputPath: v1.path, durationSec: Number(v1.duration) > 1.2 ? Number(v1.duration) : 3.0, hasAudio: true }
    });
    const t2 = await window.directStudio.callTool('manage_takes', {
      shotId: s2,
      action: 'add',
      take: { id: 'TK-M2', outputPath: v2.path, durationSec: Number(v2.duration) > 1.2 ? Number(v2.duration) : 3.0, hasAudio: true }
    });
    return {
      ok: Boolean(t1?.ok && t2?.ok),
      s1,
      s2,
      mp4B: v2.path,
      durB: Number(v2.duration) > 1.2 ? Number(v2.duration) : 3.0,
      sourceHasAudio: Boolean(v1.has_audio || v2.has_audio)
    };
  })()`)

  // Refresh ProduceStage state and push all 2 shots via real UI dropdown
  await clickSelector('[data-testid="stage-edit"]')
  await openProduceStage()
  await waitFor(() => getRect('[data-testid="btn-push-to-timeline"]'), 'M04 btn-push-to-timeline ready', 6000)
  await clickSelector('[data-testid="btn-push-to-timeline"]')
  await waitFor(() => getRect('[data-testid="push-to-timeline-menu"]'), 'M04 push menu open', 5000)
  await clickSelector('[data-testid="btn-push-all-shots"]')
  await waitFor(() => getRect('[data-testid="btn-toast-go-edit"]'), 'M04 toast go-edit visible', 10000)
  await clickSelector('[data-testid="btn-toast-go-edit"]')
  await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M04 entered edit stage', 8000)

  const m04Verify = await waitFor(async () => {
    return evalJson(`(async () => {
      const s1 = ${JSON.stringify(m04Prep?.s1 || '')};
      const s2 = ${JSON.stringify(m04Prep?.s2 || '')};
      const proj = (await window.directStudio.callTool('get_project', {}))?.data || {};
      const clips = Array.isArray(proj.clips) ? proj.clips : [];
      const markers = Array.isArray(proj.markers) ? proj.markers : [];
      const v1 = clips.find((c) => c.kind !== 'audio' && (c.studio_shot_id === s1 || c.studioShotId === s1));
      const v2 = clips.find((c) => c.kind !== 'audio' && (c.studio_shot_id === s2 || c.studioShotId === s2));
      const a1 = clips.find((c) => c.kind === 'audio' && (c.studio_shot_id === s1 || c.studioShotId === s1));
      const a2 = clips.find((c) => c.kind === 'audio' && (c.studio_shot_id === s2 || c.studioShotId === s2));
      if (!v1 || !v2) return null;
      const m1 = markers.some((m) => String(m.name || '').includes('M01'));
      const m2 = markers.some((m) => String(m.name || '').includes('M02'));
      return {
        v1Id: v1.id,
        v1Start: Number(v1.start || 0),
        v1Dur: Number(v1.duration || 0),
        v1Take: v1.studio_take_id || v1.studioTakeId || '',
        v2Take: v2.studio_take_id || v2.studioTakeId || '',
        hasA1: Boolean(a1 && (a1.studio_take_id || a1.studioTakeId) === 'TK-M1'),
        hasA2: Boolean(a2 && (a2.studio_take_id || a2.studioTakeId) === 'TK-M2'),
        markersOk: m1 && m2
      };
    })()`)
  }, 'M04 2 shots appended to V1/A1 with markers & lineage metadata', 10000)

  const m04AudioOk = !m04Prep?.sourceHasAudio || (m04Verify?.hasA1 && m04Verify?.hasA2)
  assertCheck(
    'M04_push_shots_to_timeline_v1_a1_markers_lineage',
    Boolean(m04Prep?.ok && m04Verify?.v1Take === 'TK-M1' && m04Verify?.v2Take === 'TK-M2' && m04Verify?.markersOk && m04AudioOk),
    `v1=${m04Verify?.v1Take} v2=${m04Verify?.v2Take} a1=${m04Verify?.hasA1} a2=${m04Verify?.hasA2}(srcAudio=${m04Prep?.sourceHasAudio}) markers=${m04Verify?.markersOk}`
  )

  // M05: Trim In/Out -> Switch Newer Take -> Outdated Badge -> Click Update -> In/Out Unchanged
  const m05TrimStart = Number((m04Verify.v1Start + 0.3).toFixed(3))
  const m05TrimDur = Number(Math.max(0.75, Math.min(1.4, m04Verify.v1Dur - 0.55)).toFixed(3))
  const m05TrimEnd = Number((m05TrimStart + m05TrimDur).toFixed(3))

  const m05Before = await evalJson(`(async () => {
    const cid = ${JSON.stringify(m04Verify.v1Id)};
    await window.directStudio.callTool('trim_clip', { clip_id: cid, start: ${m05TrimStart}, end: ${m05TrimEnd} });
    await window.directStudio.callTool('manage_takes', {
      shotId: ${JSON.stringify(m04Prep.s1)},
      action: 'add',
      take: { id: 'TK-M1-V2', outputPath: ${JSON.stringify(m04Prep.mp4B)}, durationSec: ${m04Prep.durB}, hasAudio: true }
    });
    const proj = (await window.directStudio.callTool('get_project', {}))?.data || {};
    const c = (proj.clips || []).find((x) => x.id === cid);
    return c ? { start: Number(c.start || 0), duration: Number(c.duration || 0) } : null;
  })()`)

  await clickSelector('[data-testid="dock-tab-generated"]')
  await clickSelector('[data-testid="btn-refresh-generated-takes"]')
  await sleep(220)
  await evalJson(`window.directStudio.callTool('set_ui_state', { selected_clip_id: ${JSON.stringify(m04Verify.v1Id)}, playhead: ${m05TrimStart + 0.12} })`)

  const m05BadgeBtn = await waitFor(
    () => getRect('[data-testid="btn-update-studio-take"]'),
    'M05 new-version badge & update button appeared',
    10000
  )
  await clickSelector('[data-testid="btn-update-studio-take"]')
  const m05Cleared = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="btn-update-studio-take"]')`),
    'M05 update badge cleared after replacement',
    10000
  )
  const m05After = await waitFor(async () => {
    return evalJson(`(async () => {
      const cid = ${JSON.stringify(m04Verify.v1Id)};
      const proj = (await window.directStudio.callTool('get_project', {}))?.data || {};
      const c = (proj.clips || []).find((x) => x.id === cid);
      const tid = c ? (c.studio_take_id || c.studioTakeId || '') : '';
      return tid === 'TK-M1-V2' ? { takeId: tid, start: Number(c.start || 0), duration: Number(c.duration || 0) } : null;
    })()`)
  }, 'M05 clip take updated to TK-M1-V2', 8000)

  const m05InOutOk =
    Boolean(m05Before && m05After) &&
    Math.abs(m05After.start - m05Before.start) < 0.05 &&
    Math.abs(m05After.duration - m05Before.duration) < 0.05
  assertCheck(
    'M05_take_update_badge_and_preserve_inout',
    Boolean(m05BadgeBtn && m05Cleared && m05After?.takeId === 'TK-M1-V2' && m05InOutOk),
    `before=${m05Before?.start?.toFixed(2)}+${m05Before?.duration?.toFixed(2)}s -> after=${m05After?.takeId}(${m05After?.start?.toFixed(2)}+${m05After?.duration?.toFixed(2)}s, preserved=${m05InOutOk})`
  )

  // M06: Click "Back to Produce Shot" on Selected Studio Clip -> Jump to Produce & Select Shot
  await waitFor(() => getRect('[data-testid="btn-back-to-produce-shot"]'), 'M06 back-to-produce button visible', 6000)
  await clickSelector('[data-testid="btn-back-to-produce-shot"]')
  const m06Target = await waitFor(async () => {
    return evalJson(`(async () => {
      const prod = document.querySelector('[data-testid="stage-view-produce"]');
      if (!prod) return null;
      const r = prod.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      const st = (await window.directStudio.callTool('get_studio_state', {}))?.data;
      const sid = st?.uiState?.selectedShotId || '';
      return sid === ${JSON.stringify(m04Prep.s1)} ? { ok: true, selectedShotId: sid } : null;
    })()`)
  }, 'M06 jumped to stage-produce and focused shot M01', 8000)

  assertCheck(
    'M06_back_to_produce_shot_navigation',
    Boolean(m06Target?.ok),
    `stage=produce selectedShotId=${m06Target?.selectedShotId || ''}`
  )

  // -------------------------------------------------------------------------
  // M07: Bottom StatusBar TaskCenter Displays Live Background Tasks & Supports Cancel
  // -------------------------------------------------------------------------
  await clickSelector('[data-testid="stage-edit"]')
  await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M07 on edit stage', 6000)

  const m07TmpDir = join(tmpdir(), `directcut_m07_export_${Date.now()}_${process.pid}`)
  mkdirSync(m07TmpDir, { recursive: true })
  const m07Out1 = join(m07TmpDir, 'm07_bg_task_1.mp4')
  const m07Out2 = join(m07TmpDir, 'm07_bg_task_2.mp4')
  const m07Out3 = join(m07TmpDir, 'm07_bg_task_3.mp4')
  const m07Out4 = join(m07TmpDir, 'm07_bg_task_4.mp4')

  // Open TaskCenter panel BEFORE enqueueing so cancel button is reachable immediately
  await clickSelector('[data-testid="statusbar-task-center"]')
  await waitFor(() => getRect('[data-testid="task-center-panel"]'), 'M07 task-center-panel open', 5000)

  const m07Queued = await evalJson(`(async () => {
    const snap = await window.directCut.getEngineStatus ? true : true;
    const projRes = await window.directStudio.callTool('get_project', {});
    const p = projRes?.data || {};
    // Save current live project to a temp .room so we have canonical roomJson for enqueueExport
    const tmpRoom = ${JSON.stringify(join(m07TmpDir, 'm07_src.room'))};
    await window.directStudio.callTool('save_project', { path: tmpRoom });
    const readRes = await window.directCut.readRoomFile(tmpRoom);
    if (!readRes || !readRes.content) return { ok: false, reason: 'read_room_failed' };
    const common = {
      format: 'mp4',
      codec: 'h264',
      width: 3840,
      height: 2160,
      fps: 60,
      rangeOnly: false,
      quality: 'high',
      noAudio: false
    };
    const q1 = await window.directCut.enqueueExport(readRes.content, {
      ...common,
      suggestedName: 'm07_bg_task_1',
      outputPath: ${JSON.stringify(m07Out1)}
    });
    const q2 = await window.directCut.enqueueExport(readRes.content, {
      ...common,
      suggestedName: 'm07_bg_task_2',
      outputPath: ${JSON.stringify(m07Out2)}
    });
    const q3 = await window.directCut.enqueueExport(readRes.content, {
      ...common,
      suggestedName: 'm07_bg_task_3',
      outputPath: ${JSON.stringify(m07Out3)}
    });
    const q4 = await window.directCut.enqueueExport(readRes.content, {
      ...common,
      suggestedName: 'm07_bg_task_4',
      outputPath: ${JSON.stringify(m07Out4)}
    });
    return {
      ok: Boolean(q1?.ok && q2?.ok && q3?.ok && q4?.ok),
      job1: q1?.jobId || '',
      job2: q2?.jobId || '',
      job3: q3?.jobId || '',
      job4: q4?.jobId || '',
      clipCount: Array.isArray(p.clips) ? p.clips.length : 0
    };
  })()`)

  const m07PanelAudit = await waitFor(async () => {
    return evalJson(`(() => {
      const panel = document.querySelector('[data-testid="task-center-panel"]');
      if (!panel) return null;
      const rows = Array.from(panel.querySelectorAll('.dc-task-row'));
      if (rows.length < 2) return null;
      const tabs = Array.from(panel.querySelectorAll('.dc-task-tab')).length;
      const exportRows = rows.filter((row) => row.querySelector('.kind-export'));
      const cancelBtns = exportRows
        .flatMap((row) => Array.from(row.querySelectorAll('.dc-task-actions button')))
        .filter((b) => /取消|Cancel/i.test((b.textContent || '').trim()));
      if (cancelBtns.length < 1) return null;
      return {
        rowCount: rows.length,
        tabCount: tabs,
        cancelBtnCount: cancelBtns.length
      };
    })()`)
  }, 'M07 task-center-panel shows queued/running background tasks with cancel button', 8000, 40)

  // Click cancel button(s) inside TaskCenter via real mouse click on visible export Cancel buttons
  let m07ClickedCancel = false
  for (let attempt = 0; attempt < 3; attempt++) {
    const cancelRect = await evalJson(`(() => {
      const panel = document.querySelector('[data-testid="task-center-panel"]');
      if (!panel) return null;
      const exportRows = Array.from(panel.querySelectorAll('.dc-task-row'))
        .filter((row) => row.querySelector('.kind-export'));
      const btns = exportRows
        .flatMap((row) => Array.from(row.querySelectorAll('.dc-task-actions button')))
        .filter((b) => /取消|Cancel/i.test((b.textContent || '').trim()));
      const target = btns[btns.length - 1];
      if (!target) return null;
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
      const pr = panel.getBoundingClientRect();
      const r = target.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cy < pr.top + 4 || cy > pr.bottom - 4) return null;
      return { cx, cy };
    })()`)
    if (!cancelRect) break
    await clickAt(cancelRect.cx, cancelRect.cy)
    m07ClickedCancel = true
    await sleep(160)
  }

  const m07QueueSettled = await waitFor(async () => {
    return evalJson(`(async () => {
      const q = await window.directCut.getExportQueue();
      if (!Array.isArray(q)) return null;
      const ids = ${JSON.stringify([
        m07Queued?.job1 || '',
        m07Queued?.job2 || '',
        m07Queued?.job3 || '',
        m07Queued?.job4 || ''
      ])};
      const jobs = ids.map((id) => q.find((x) => x.jobId === id));
      if (jobs.some((j) => !j)) return null;
      const statuses = jobs.map((j) => j.status);
      const anyCancelled = statuses.includes('cancelled');
      const allSettled = statuses.every((s) => ['done', 'failed', 'cancelled'].includes(s));
      return allSettled ? { j1: statuses[0], j2: statuses[1], j3: statuses[2], j4: statuses[3], anyCancelled } : null;
    })()`)
  }, 'M07 export tasks cancelled/settled', 120000)

  // Clear finished exports and close TaskCenter
  await evalJson(`window.directCut.clearFinishedExports && window.directCut.clearFinishedExports()`)
  await sleep(120)
  if (await evalJson(`Boolean(document.querySelector('[data-testid="task-center-panel"]'))`)) {
    await clickSelector('[data-testid="statusbar-task-center"]')
  }
  await rmDirWithRetry(m07TmpDir)

  assertCheck(
    'M07_statusbar_task_center_live_task_and_cancel',
    Boolean(
      m07Queued?.ok &&
        m07PanelAudit?.rowCount >= 2 &&
        m07PanelAudit?.tabCount === 4 &&
        m07ClickedCancel &&
        m07QueueSettled?.anyCancelled
    ),
    `rows=${m07PanelAudit?.rowCount} tabs=${m07PanelAudit?.tabCount} cancelClicked=${m07ClickedCancel} statuses=(${m07QueueSettled?.j1},${m07QueueSettled?.j2},${m07QueueSettled?.j3},${m07QueueSettled?.j4})`
  )

  // -------------------------------------------------------------------------
  // M08: i18n Switch (EN Zero Leaked CJK Across 6 Stages + JA/KO Decision A1 Fallback)
  // -------------------------------------------------------------------------
  const selectStatusBarLanguage = async (badgeOrLabel) => {
    await clickSelector('[data-testid="statusbar-language"]')
    await waitFor(() => getRect('[data-testid="statusbar-language-menu"]'), 'language menu open', 4000)
    const targetRect = await evalJson(`(() => {
      const menu = document.querySelector('[data-testid="statusbar-language-menu"]');
      if (!menu) return null;
      const items = Array.from(menu.querySelectorAll('button.dc-menu-item'));
      const found = items.find((b) => (b.textContent || '').includes(${JSON.stringify(badgeOrLabel)}));
      if (!found) return null;
      const r = found.getBoundingClientRect();
      return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    })()`)
    if (!targetRect) throw new Error(`Language menu item not found: ${badgeOrLabel}`)
    await clickAt(targetRect.cx, targetRect.cy)
    await sleep(260)
  }

  // Audit language menu A1 badges first (all 6 languages, 4 with A1 fallback badge)
  await clickSelector('[data-testid="statusbar-language"]')
  const m08LangMenuAudit = await waitFor(async () => {
    return evalJson(`(() => {
      const menu = document.querySelector('[data-testid="statusbar-language-menu"]');
      if (!menu) return null;
      const items = Array.from(menu.querySelectorAll('button.dc-menu-item')).map((b) => ({
        text: (b.textContent || '').replace(/\\s+/g, ' ').trim(),
        hasA1Badge: Boolean(b.querySelector('.dc-a1-badge')),
        a1Text: (b.querySelector('.dc-a1-badge')?.textContent || '').trim()
      }));
      return { count: items.length, a1Count: items.filter((i) => i.hasA1Badge).length, items };
    })()`)
  }, 'M08 language menu with A1 fallback badges', 5000)
  // Close language menu before switching
  await clickSelector('[data-testid="statusbar-language"]')
  await sleep(120)

  // Switch to English and inspect all 7 stages (including dedicated Music Studio) for 0 leaked Chinese UI text
  await selectStatusBarLanguage('English')
  const m08Stages = ['stage-start', 'stage-assets', 'stage-compose', 'stage-produce', 'stage-edit', 'stage-deliver', 'stage-music']
  const m08EnLeaks = []
  for (const stId of m08Stages) {
    if (stId === 'stage-produce') await openProduceStage()
    else await clickSelector(`[data-testid="${stId}"]`)
    await sleep(320)
    await dismissAnyTelaWizard()
    const leaks = await evalJson(`(() => {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const raw = (node.nodeValue || '').trim();
        if (!raw || !/[\\u4e00-\\u9fff]/.test(raw)) continue;
        const el = node.parentElement;
        if (!el) continue;
        const tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        // Exclude user/project dynamic data: repo workspace folder name, project tab title, clip/asset filenames, user songbook lyrics/titles, toast echoes, language autonyms
        if (el.closest('.dc-tab-title, .media-item-name, .clip-name, .case-card-title, .case-card-desc, .ms-draft-name, .ms-breadcrumb-title, .ms-vinyl-title, .ms-vinyl-karaoke, [data-testid="statusbar-language-menu"]')) continue;
        const stripped = raw
          .replace(/自动剪辑/g, '')
          .replace(/简体中文|中文|日本語|한국어/g, '')
          .replace(/未命名/g, '');
        if (!/[\\u4e00-\\u9fff]/.test(stripped)) continue;
        out.push({
          text: raw.slice(0, 60),
          tag,
          cls: String(el.className || '').slice(0, 40),
          tid: el.getAttribute('data-testid') || el.closest('[data-testid]')?.getAttribute('data-testid') || ''
        });
      }
      return out.slice(0, 12);
    })()`)
    if (Array.isArray(leaks) && leaks.length > 0) {
      m08EnLeaks.push({ stage: stId, leaks })
    }
  }

  // Switch to Japanese (ja): Edit stage shows Japanese, Produce stage falls back to English (Decision A1)
  await selectStatusBarLanguage('日本語')
  await clickSelector('[data-testid="stage-edit"]')
  await sleep(260)
  const m08JaEditText = await evalJson(`(document.querySelector('[data-testid="media-library-pane"]')?.textContent || '') + ' ' + (document.querySelector('[data-testid="inspector-pane"]')?.textContent || '')`)
  const m08JaEditHasKana = /[\u3040-\u30ff]/.test(m08JaEditText || '')
  await openProduceStage()
  await sleep(260)
  const m08JaProdText = await evalJson(`(document.querySelector('[data-testid="stage-view-produce"]')?.textContent || '')`)
  const m08JaProdEnFallback = /Director Presets|To Timeline|Add Shot|Health Check/i.test(m08JaProdText || '') && !/[\u3040-\u30ff]/.test(
    (await evalJson(`(document.querySelector('[data-testid="btn-push-to-timeline"]')?.textContent || '') + ' ' + (document.querySelector('[data-testid="produce-toggle-presets"]')?.textContent || '')`)) || ''
  )

  // Switch to Korean (ko): Edit stage shows Hangul, Produce stage falls back to English (Decision A1)
  await selectStatusBarLanguage('한국어')
  await clickSelector('[data-testid="stage-edit"]')
  await sleep(260)
  const m08KoEditText = await evalJson(`(document.querySelector('[data-testid="media-library-pane"]')?.textContent || '') + ' ' + (document.querySelector('[data-testid="inspector-pane"]')?.textContent || '')`)
  const m08KoEditHasHangul = /[\uac00-\ud7af]/.test(m08KoEditText || '')
  await openProduceStage()
  await sleep(260)
  const m08KoProdText = await evalJson(`(document.querySelector('[data-testid="stage-view-produce"]')?.textContent || '')`)
  const m08KoProdEnFallback = /Director Presets|To Timeline|Add Shot|Health Check/i.test(m08KoProdText || '')

  // Restore zh-CN
  await selectStatusBarLanguage('简体中文')

  const m08Ok = Boolean(
    m08LangMenuAudit?.count === 6 &&
      m08LangMenuAudit?.a1Count === 4 &&
      m08EnLeaks.length === 0 &&
      m08JaEditHasKana &&
      m08JaProdEnFallback &&
      m08KoEditHasHangul &&
      m08KoProdEnFallback
  )
  assertCheck(
    'M08_i18n_en_zero_cjk_and_a1_ja_ko_fallback',
    m08Ok,
    `langs=${m08LangMenuAudit?.count} a1Badges=${m08LangMenuAudit?.a1Count} enLeaks=${m08EnLeaks.length}${m08EnLeaks.length ? ' ' + JSON.stringify(m08EnLeaks).slice(0, 260) : ''} ja(edit=${m08JaEditHasKana},prodEn=${m08JaProdEnFallback}) ko(edit=${m08KoEditHasHangul},prodEn=${m08KoProdEnFallback})`
  )

  // -------------------------------------------------------------------------
  // M09: Four Themes (Dark / Grey / Amber / Light) High-Contrast Audit Across 6 Stages
  // -------------------------------------------------------------------------
  const selectStatusBarTheme = async (themeIndex) => {
    await clickSelector('[data-testid="statusbar-theme"]')
    await waitFor(() => getRect('[data-testid="statusbar-theme-menu"]'), 'theme menu open', 4000)
    const rect = await evalJson(`(() => {
      const menu = document.querySelector('[data-testid="statusbar-theme-menu"]');
      if (!menu) return null;
      const items = Array.from(menu.querySelectorAll('button.dc-menu-item'));
      const item = items[${themeIndex}];
      if (!item) return null;
      const r = item.getBoundingClientRect();
      return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    })()`)
    if (!rect) throw new Error(`Theme menu item index ${themeIndex} not found`)
    await clickAt(rect.cx, rect.cy)
    await sleep(220)
  }

  const m09Themes = [
    { idx: 0, id: 'dark' },
    { idx: 1, id: 'grey' },
    { idx: 2, id: 'amber' },
    { idx: 3, id: 'light' }
  ]
  const m09Issues = []
  const m09Summary = []

  for (const th of m09Themes) {
    await selectStatusBarTheme(th.idx)
    const appliedTheme = await evalJson(`document.documentElement.getAttribute('data-theme') || ''`)
    let themeChecked = 0
    let themeMinRatio = 21
    for (const stId of m08Stages) {
      if (stId === 'stage-produce') await openProduceStage()
      else await clickSelector(`[data-testid="${stId}"]`)
      await sleep(220)
      await dismissAnyTelaWizard()
      const audit = await evalJson(`(() => {
        const parseRgba = (str) => {
          const m = String(str || '').match(/rgba?\\(\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)(?:\\s*,\\s*(\\d+(?:\\.\\d+)?))?\\s*\\)/i);
          if (!m) return null;
          return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
        };
        const blend = (top, bot) => {
          const a = top.a + bot.a * (1 - top.a);
          if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
          return {
            r: (top.r * top.a + bot.r * bot.a * (1 - top.a)) / a,
            g: (top.g * top.a + bot.g * bot.a * (1 - top.a)) / a,
            b: (top.b * top.a + bot.b * bot.a * (1 - top.a)) / a,
            a
          };
        };
        const getEffectiveBg = (el) => {
          const layers = [];
          let cur = el;
          while (cur && cur.nodeType === 1) {
            const c = parseRgba(getComputedStyle(cur).backgroundColor);
            if (c && c.a > 0.01) {
              layers.push(c);
              if (c.a >= 0.99) break;
            }
            cur = cur.parentElement;
          }
          let acc = parseRgba(getComputedStyle(document.body).backgroundColor) || { r: 12, g: 13, b: 16, a: 1 };
          for (let i = layers.length - 1; i >= 0; i--) acc = blend(layers[i], acc);
          return acc;
        };
        const relLum = ({ r, g, b }) => {
          const f = (v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const ratio = (c1, c2) => {
          const l1 = relLum(c1);
          const l2 = relLum(c2);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };

        const els = Array.from(document.querySelectorAll('button, a, h1, h2, h3, h4, .section-label, .dc-stage-btn, .dc-sb-chip, .dc-subtab-btn, .pill-btn, .tool-btn, .dc-primary-action-btn, input[type="text"], select'));
        let checked = 0;
        let minR = 21;
        const bad = [];
        for (const el of els) {
          if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.45) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.right <= 0 || r.top >= window.innerHeight || r.left >= window.innerWidth) continue;
          const txt = (el.tagName === 'INPUT' ? el.value : el.textContent || '').replace(/\\s+/g, ' ').trim();
          if (!txt || txt.length < 1) continue;
          if (cs.backgroundImage && cs.backgroundImage !== 'none' && cs.backgroundImage.includes('gradient')) continue;
          const fg = parseRgba(cs.color);
          if (!fg || fg.a < 0.4) continue;
          const bg = getEffectiveBg(el);
          const cr = ratio(fg, bg);
          checked++;
          if (cr < minR) minR = cr;
          const whiteOnWhite = relLum(bg) > 0.65 && relLum(fg) > 0.65;
          const blackOnBlack = relLum(bg) < 0.06 && relLum(fg) < 0.06;
          if (whiteOnWhite || blackOnBlack || cr < 2.2) {
            bad.push({
              tag: el.tagName,
              cls: String(el.className || '').slice(0, 40),
              tid: el.getAttribute('data-testid') || '',
              txt: txt.slice(0, 28),
              fg: cs.color,
              bg: 'rgb(' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b) + ')',
              cr: Number(cr.toFixed(2))
            });
          }
        }
        return { checked, minR: Number(minR.toFixed(2)), bad: bad.slice(0, 8) };
      })()`)
      themeChecked += audit?.checked || 0
      if (typeof audit?.minR === 'number') themeMinRatio = Math.min(themeMinRatio, audit.minR)
      if (audit?.bad?.length) {
        m09Issues.push({ theme: th.id, stage: stId, bad: audit.bad })
      }
    }
    if (appliedTheme !== th.id) {
      m09Issues.push({ theme: th.id, stage: 'root', bad: [{ appliedTheme }] })
    }
    m09Summary.push(`${th.id}(checked=${themeChecked},minCR=${themeMinRatio.toFixed(2)})`)
  }

  // Restore dark theme
  await selectStatusBarTheme(0)
  await clickSelector('[data-testid="stage-edit"]')
  await sleep(160)

  assertCheck(
    'M09_four_themes_contrast_all_6_stages',
    m09Issues.length === 0,
    `${m09Summary.join(' ')}${m09Issues.length ? ' issues=' + JSON.stringify(m09Issues).slice(0, 900) : ' invisible=0'}`
  )

  // -------------------------------------------------------------------------
  // M10: Isolated Process DIRECTCUT_EDIT_ONLY=1 (3 Stages, No Tela, 105 MCP Tools)
  // -------------------------------------------------------------------------
  let m10Spawned = null
  let m10Cdp = null
  let m10Detail = ''
  let m10Ok = false
  let m10AiEntryHidden = false
  try {
    const m10Port = await getFreePort()
    m10Spawned = await launchIsolatedDesktopForCdp({
      DIRECTCUT_EDIT_ONLY: '1',
      DIRECTCUT_MCP_PORT: String(m10Port)
    })
    m10Cdp = new CdpClient(m10Spawned.pageWsUrl)
    await m10Cdp.connect()
    await m10Cdp.send('Runtime.enable')
    await m10Cdp.send('Page.enable')

    const m10Eval = async (expr) => {
      const r = await m10Cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
      return r.result ? r.result.value : undefined
    }
    const m10Click = async (selector) => {
      const rect = await waitFor(async () => m10Eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el || el.disabled) return null;
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
      })()`), `M10 clickable ${selector}`, 5000)
      await m10Cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(rect.x), y: Math.round(rect.y), button: 'none', clickCount: 0 })
      await m10Cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(rect.x), y: Math.round(rect.y), button: 'left', buttons: 1, clickCount: 1 })
      await m10Cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(rect.x), y: Math.round(rect.y), button: 'left', buttons: 0, clickCount: 1 })
      await sleep(180)
    }

    const m10Ui = await waitFor(async () => {
      return m10Eval(`(() => {
        const rail = document.querySelector('[data-testid="shell-stage-rail"]');
        if (!rail) return null;
        const stageIds = Array.from(rail.querySelectorAll('.dc-stage-btn')).map((b) => b.getAttribute('data-testid'));
        if (stageIds.length === 0) return null;
        return {
          stageIds,
          hasTelaChip: Boolean(document.querySelector('[data-testid="statusbar-tela"]')),
          hasByoaChip: Boolean(document.querySelector('[data-testid="statusbar-byoa"]')),
          initialEditOnly: Boolean(window.directCut?.initialEditOnlyMode)
        };
      })()`)
    }, 'M10 edit-only shell mounted', 20000)

    // Verify Ctrl+2/3/4 cannot enter hidden AI stages
    await m10Cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: '4', code: 'Digit4', windowsVirtualKeyCode: 52, modifiers: 2 })
    await m10Cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '4', code: 'Digit4', windowsVirtualKeyCode: 52, modifiers: 2 })
    await sleep(200)
    const m10NoProduceAfterCtrl4 = await m10Eval(`!document.querySelector('[data-testid="stage-view-produce"]')`)

    await m10Eval(`(async () => {
      const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
      const first = (project.clips || [])[0];
      if (first) await window.directStudio.callTool('set_ui_state', { selected_clip_id: first.id });
      return Boolean(first);
    })()`)
    await m10Click('[data-testid="stage-edit"]')
    await m10Click('[data-testid="btn-clip-props"]')
    m10AiEntryHidden = await m10Eval(`!document.querySelector('[data-testid="inspector-gen-extend"]') && !document.querySelector('[data-testid="inspector-gen-retake"]')`)
    await m10Click('[data-testid="btn-clip-props"]')

    // Real mouse flow: shared TaskCenter must stay useful without initializing Tela.
    await m10Click('[data-testid="statusbar-task-center"]')
    await waitFor(() => m10Eval(`Boolean(document.querySelector('[data-testid="task-center-panel"]'))`), 'M10 task center open', 5000)
    const m10TaskTabs = []
    for (const filter of ['all', 'render', 'export', 'download']) {
      await m10Click(`[data-testid="task-filter-${filter}"]`)
      m10TaskTabs.push(await m10Eval(`(() => ({
        filter: ${JSON.stringify(filter)},
        selected: document.querySelector('[data-testid="task-filter-${filter}"]')?.getAttribute('aria-selected') === 'true',
        totalEmpty: Boolean(document.querySelector('[data-testid="task-center-empty"]')),
        rows: document.querySelectorAll('[data-testid="task-center-panel"] .dc-task-row').length
      }))()`))
    }
    await m10Click('[data-testid="statusbar-task-center"]')
    const m10TaskCenterClosed = await waitFor(
      () => m10Eval(`!document.querySelector('[data-testid="task-center-panel"]')`),
      'M10 task center closed',
      5000
    )
    const m10TaskCenterOk = m10TaskTabs.every((tab) => tab.selected && tab.totalEmpty && tab.rows === 0)

    // Verify HTTP MCP tools/list returns exactly 105 tools in edit-only mode
    const actualPort = m10Spawned.getMcpPort() || m10Port
    const initRes = await waitFor(async () => {
      try {
        const r = await httpPostJson(`http://127.0.0.1:${actualPort}/mcp`, {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'm10-e2e', version: '2.0.0' } }
        })
        return r.status === 200 && r.json?.result ? r : null
      } catch {
        return null
      }
    }, 'M10 edit-only MCP initialize', 15000, 200)

    const sessId = initRes.headers['mcp-session-id'] ? String(initRes.headers['mcp-session-id']) : ''
    const listRes = await httpPostJson(
      `http://127.0.0.1:${actualPort}/mcp`,
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      sessId ? { 'Mcp-Session-Id': sessId } : {}
    )
    const toolCount = Array.isArray(listRes.json?.result?.tools) ? listRes.json.result.tools.length : -1
    const m10Logs = m10Spawned.getLogs()
    const noTelaLoadedLog = !/tela_runtime.*spawn|Starting tela serve|TelaEngineManager.*initialized/i.test(m10Logs)

    const stagesExact =
      Array.isArray(m10Ui.stageIds) &&
      m10Ui.stageIds.length === 3 &&
      m10Ui.stageIds[0] === 'stage-start' &&
      m10Ui.stageIds[1] === 'stage-edit' &&
      m10Ui.stageIds[2] === 'stage-deliver'

    m10Ok = Boolean(
      stagesExact &&
        !m10Ui.hasTelaChip &&
        !m10Ui.hasByoaChip &&
        m10Ui.initialEditOnly &&
        m10NoProduceAfterCtrl4 &&
        m10AiEntryHidden &&
        m10TaskCenterOk &&
        m10TaskCenterClosed &&
        toolCount === 105 &&
        noTelaLoadedLog
    )
    m10Detail = `stages=[${(m10Ui.stageIds || []).join(',')}] telaChip=${m10Ui.hasTelaChip} byoaChip=${m10Ui.hasByoaChip} initFlag=${m10Ui.initialEditOnly} ctrl4Blocked=${m10NoProduceAfterCtrl4} aiEntryHidden=${m10AiEntryHidden} taskCenter=${m10TaskCenterOk}/${m10TaskCenterClosed} mcpTools=${toolCount} noTelaLog=${noTelaLoadedLog}`
  } catch (err) {
    m10Ok = false
    m10Detail = err instanceof Error ? err.message : String(err)
  } finally {
    if (m10Cdp) {
      await m10Cdp.send('Browser.close', {}, 2000).catch(() => {})
      m10Cdp.close()
    }
    if (m10Spawned) {
      await sleep(200)
      killSpawnedDesktop(m10Spawned.child)
      if (!KEEP_ARTIFACTS) {
        await rmDirWithRetry(m10Spawned.userDataDir)
        await rmDirWithRetry(m10Spawned.isolatedCacheDir)
      }
    }
  }
  assertCheck('M10_edit_only_mode_isolated_process', m10Ok, m10Detail)

  // -------------------------------------------------------------------------
  // M11: Legacy .dstudio (Strip Machine Drive Paths on Save), .dcut, and .room Open
  // -------------------------------------------------------------------------
  const m11Dir = join(tmpdir(), `directcut_m11_projects_${Date.now()}_${process.pid}`)
  mkdirSync(m11Dir, { recursive: true })
  const m11LegacyDstudio = join(m11Dir, 'legacy_drive.dstudio')
  const m11SavedDstudio = join(m11Dir, 'cleaned_saved.dstudio')
  const m11DcutPath = join(m11Dir, 'compat_project.dcut')
  const m11RoomPath = join(m11Dir, 'compat_project.room')

  const legacyDstudioDoc = {
    schemaVersion: 2,
    id: 'legacy-m11-proj',
    name: 'LegacyDriveProject',
    width: 1280,
    height: 720,
    fps: 24,
    telaConfig: {
      telaExe: 'E:\\legacy_ai\\tela\\bin\\tela.exe',
      modelsDir: 'E:\\legacy_ai\\tela\\models',
      comfyuiModelsDir: 'D:\\legacy_comfy\\models',
      outputDir: 'E:\\legacy_ai\\outputs',
      vramBudget: 'auto'
    },
    assets: [],
    shots: [
      {
        id: 'SH-LEGACY-1',
        code: 'L01',
        title: 'Legacy Shot One',
        prompt: 'Bright daylight courtyard wide shot',
        frames: 49,
        fps: 24,
        width: 1280,
        height: 720
      }
    ],
    canvas: { nodes: [], edges: [] },
    subtitles: []
  }
  writeFileSync(m11LegacyDstudio, JSON.stringify(legacyDstudioDoc, null, 2), 'utf8')

  const m11Result = await evalJson(`(async () => {
    // 1. Open legacy .dstudio and save to new path to verify machine-specific drive paths are stripped
    const openDs = await window.directStudio.callTool('open_project', { path: ${JSON.stringify(m11LegacyDstudio)} });
    const stAfterDs = await window.directStudio.callTool('get_studio_state', {});
    const saveDs = await window.directStudio.callTool('save_project', { target: 'studio', path: ${JSON.stringify(m11SavedDstudio)} });

    // 2. Save current timeline as .dcut and .room, then open both cleanly
    const saveDcut = await window.directStudio.callTool('save_project', { path: ${JSON.stringify(m11DcutPath)} });
    const saveRoom = await window.directStudio.callTool('save_project', { path: ${JSON.stringify(m11RoomPath)} });
    const openDcut = await window.directStudio.callTool('open_project', { path: ${JSON.stringify(m11DcutPath)} });
    const dcutClips = Array.isArray(openDcut?.data?.clips) ? openDcut.data.clips.length : -1;
    const openRoom = await window.directStudio.callTool('open_project', { path: ${JSON.stringify(m11RoomPath)} });
    const roomClips = Array.isArray(openRoom?.data?.clips) ? openRoom.data.clips.length : -1;

    return {
      openDsOk: Boolean(openDs?.ok),
      dsName: stAfterDs?.data?.project?.name || '',
      dsShotCount: Array.isArray(stAfterDs?.data?.project?.shots) ? stAfterDs.data.project.shots.length : 0,
      saveDsOk: Boolean(saveDs?.ok),
      saveDcutOk: Boolean(saveDcut?.ok),
      saveRoomOk: Boolean(saveRoom?.ok),
      openDcutOk: Boolean(openDcut?.ok),
      openRoomOk: Boolean(openRoom?.ok),
      dcutClips,
      roomClips
    };
  })()`)

  let m11StrippedOk = false
  let m11SavedRawSnippet = ''
  if (existsSync(m11SavedDstudio)) {
    const savedTxt = readFileSync(m11SavedDstudio, 'utf8')
    m11StrippedOk =
      !savedTxt.includes('legacy_ai') &&
      !savedTxt.includes('legacy_comfy') &&
      !savedTxt.includes('tela.exe') &&
      !/"telaExe"\s*:\s*"[A-Za-z]:/i.test(savedTxt) &&
      !/"modelsDir"\s*:\s*"[A-Za-z]:/i.test(savedTxt)
    try {
      const parsed = JSON.parse(savedTxt)
      m11SavedRawSnippet = JSON.stringify(parsed.telaConfig || {}).slice(0, 120)
    } catch {
      m11SavedRawSnippet = 'parse_error'
    }
  }
  await rmDirWithRetry(m11Dir)

  const m11Ok = Boolean(
    m11Result?.openDsOk &&
      m11Result?.dsName === 'LegacyDriveProject' &&
      m11Result?.dsShotCount === 1 &&
      m11Result?.saveDsOk &&
      m11StrippedOk &&
      m11Result?.openDcutOk &&
      m11Result?.dcutClips >= 0 &&
      m11Result?.openRoomOk &&
      m11Result?.roomClips >= 0
  )
  assertCheck(
    'M11_open_legacy_dstudio_dcut_and_room_projects',
    m11Ok,
    `dstudio="${m11Result?.dsName}"(shots=${m11Result?.dsShotCount},stripped=${m11StrippedOk},telaCfg=${m11SavedRawSnippet}) dcut(ok=${m11Result?.openDcutOk},clips=${m11Result?.dcutClips}) room(ok=${m11Result?.openRoomOk},clips=${m11Result?.roomClips})`
  )

  // -------------------------------------------------------------------------
  // M12: 1280x800 Viewport All 6 Stages Zero Overflow / Clip / Overlap
  // -------------------------------------------------------------------------
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(240)

  const m12StageAudits = []
  let m12AllOk = true
  for (const stId of m08Stages) {
    if (stId === 'stage-produce') await openProduceStage()
    else await clickSelector(`[data-testid="${stId}"]`)
    await sleep(260)
    await dismissAnyTelaWizard()
    const stAudit = await evalJson(`(() => {
      const docOv = Math.round(document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const shell = document.querySelector('[data-testid="dc-app-shell"]');
      const ws = document.querySelector('[data-testid="shell-stage-workspace"]');
      const tb = document.querySelector('header.dc-titlebar');
      const sb = document.querySelector('footer.dc-statusbar');
      const rail = document.querySelector('[data-testid="shell-stage-rail"]');
      const shellOv = shell ? Math.round(shell.scrollWidth - shell.clientWidth) : 999;
      const wsOv = ws ? Math.round(ws.scrollWidth - ws.clientWidth) : 999;
      const tbOv = tb ? Math.round(tb.scrollWidth - tb.clientWidth) : 999;
      const sbOv = sb ? Math.round(sb.scrollWidth - sb.clientWidth) : 999;
      const rr = rail ? rail.getBoundingClientRect() : null;
      const wr = ws ? ws.getBoundingClientRect() : null;
      const railNoOverlap = Boolean(rr && wr && rr.right <= wr.left + 2 && wr.right <= window.innerWidth + 2);
      const sbChips = sb
        ? Array.from(sb.querySelectorAll('.dc-sb-chip')).map((c) => c.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0)
        : [];
      let sbOverlaps = 0;
      for (let i = 0; i < sbChips.length; i++) {
        for (let j = i + 1; j < sbChips.length; j++) {
          const a = sbChips[i];
          const b = sbChips[j];
          if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1) {
            sbOverlaps++;
          }
        }
      }
      return { docOv, shellOv, wsOv, tbOv, sbOv, railNoOverlap, sbOverlaps };
    })()`)
    const ok = Boolean(
      stAudit &&
        stAudit.docOv <= 2 &&
        stAudit.shellOv <= 2 &&
        stAudit.wsOv <= 2 &&
        stAudit.tbOv <= 2 &&
        stAudit.sbOv <= 2 &&
        stAudit.railNoOverlap &&
        stAudit.sbOverlaps === 0
    )
    if (!ok) m12AllOk = false
    m12StageAudits.push(`${stId.replace('stage-', '')}(doc=${stAudit?.docOv},ws=${stAudit?.wsOv},tb=${stAudit?.tbOv},sb=${stAudit?.sbOv},ov=${stAudit?.sbOverlaps},rail=${stAudit?.railNoOverlap})`)
  }

  await restoreBaseViewport()
  await sleep(180)
  await clickSelector('[data-testid="stage-edit"]')
  await sleep(150)

  assertCheck(
    'M12_1280x800_all_6_stages_zero_overflow_clip_overlap',
    m12AllOk,
    m12StageAudits.join(' | ')
  )

  // -------------------------------------------------------------------------
  // M13: U3.6 Produce Precision Video Monitor + Guides + A/B Frame-Locked Sync
  // -------------------------------------------------------------------------
  const optArtifactDir = process.env.DIRECTCUT_OPT_SHOTS_DIR || SAVE_SCREENSHOTS_DIR || ''
  const saveOptShot = async (filename) => {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 30000)
    const buf = Buffer.from(shot.data || '', 'base64')
    let outPath = ''
    if (optArtifactDir) {
      mkdirSync(optArtifactDir, { recursive: true })
      outPath = join(optArtifactDir, filename)
      writeFileSync(outPath, buf)
    }
    return { outPath, bytes: buf.length, stats: analyzePngPixels(buf) }
  }

  const m13Prep = await evalJson(`(async () => {
    let mp4A = ${JSON.stringify(u3MediaPrep?.mp4A || '')};
    let durA = ${Number(u3MediaPrep?.durA || 3.0)};
    let mp4B = ${JSON.stringify(u3MediaPrep?.mp4B || '')};
    let durB = ${Number(u3MediaPrep?.durB || 3.0)};
    if (!mp4A || !mp4B) {
      const res = await window.directStudio.callTool('list_media', {});
      const assets = Array.isArray(res?.data) ? res.data : [];
      const videos = assets.filter((a) => a && a.kind === 'video' && typeof a.path === 'string' && a.path.length > 0);
      if (videos.length === 0) return { ok: false, reason: 'no_video_assets' };
      mp4A = videos[0].path;
      durA = Number(videos[0].duration) > 1.2 ? Number(videos[0].duration) : 3.0;
      const v2 = videos[1] || videos[0];
      mp4B = v2.path;
      durB = Number(v2.duration) > 1.2 ? Number(v2.duration) : 3.0;
    }
    await window.directStudio.callTool('new_project', { mode: 'studio', title: 'M13PrecisionMonitor' });
    const r1 = await window.directStudio.callTool('add_shot', {
      title: 'Sunlit Courtyard Wide',
      code: 'S01',
      dialogue: 'Frame-accurate precision review',
      fps: 24
    });
    const s1 = r1?.data?.shotId || '';
    if (!s1) return { ok: false, reason: 'add_shot_failed' };
    const t1 = await window.directStudio.callTool('manage_takes', {
      shotId: s1,
      action: 'add',
      take: { id: 'TK-M13-A', outputPath: mp4A, durationSec: durA, tier: 'draft', width: 1280, height: 720, hasAudio: true }
    });
    const t2 = await window.directStudio.callTool('manage_takes', {
      shotId: s1,
      action: 'add',
      take: { id: 'TK-M13-B', outputPath: mp4B, durationSec: durB, tier: 'native_1080p', width: 1920, height: 1080, hasAudio: true }
    });
    await window.directStudio.callTool('set_studio_ui', {
      selectedShotId: s1,
      leftTakeId: 'TK-M13-A',
      rightTakeId: 'TK-M13-B'
    });
    return { ok: Boolean(t1?.ok && t2?.ok), s1, mp4A, mp4B, durA, durB };
  })()`)

  // Switch Edit -> Produce so ProduceStage refreshes the new shot & dual takes
  await clickSelector('[data-testid="stage-edit"]')
  await sleep(120)
  await openProduceStage()
  await waitFor(() => getRect('[data-testid="stage-view-produce"]'), 'M13 produce stage mounted', 8000)
  await dismissAnyTelaWizard()

  const m13RequiredIds = [
    'mv-player-bar',
    'mv-timecode',
    'mv-scrub-bar',
    'mv-btn-play-pause',
    'mv-btn-prev-frame',
    'mv-btn-next-frame',
    'mv-speed-select',
    'mv-btn-guides'
  ]

  // 1) Assert 0 native <video controls>, all precision player controls visible, and primary video decoded
  const m13ControlsAudit = await waitFor(async () => {
    return evalJson(`(() => {
      const monitor = document.querySelector('[data-testid="region-monitor"]');
      if (!monitor) return null;
      const vid = monitor.querySelector('video');
      if (!vid || vid.readyState < 2 || !Number.isFinite(vid.duration) || vid.duration <= 0) return null;
      const nativeControlsInMonitor = monitor.querySelectorAll('video[controls]').length;
      const nativeControlsGlobal = document.querySelectorAll('video[controls]').length;
      const ids = ${JSON.stringify(m13RequiredIds)};
      const boxes = {};
      for (const id of ids) {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        boxes[id] = { w: Math.round(r.width), h: Math.round(r.height) };
      }
      return {
        nativeControlsInMonitor,
        nativeControlsGlobal,
        duration: Number(vid.duration.toFixed(3)),
        videoW: vid.videoWidth,
        videoH: vid.videoHeight,
        boxes
      };
    })()`)
  }, 'M13 precision player mounted & video metadata ready', 12000)

  const readSingleMonitorState = () =>
    evalJson(`(() => {
      const vid = document.querySelector('[data-testid="region-monitor"] video');
      const tc = (document.querySelector('[data-testid="mv-timecode"]')?.textContent || '').replace(/\\s+/g, ' ').trim();
      const fm = tc.match(/F(\\d+)/i);
      return {
        tc,
        frame: fm ? Number(fm[1]) : -1,
        currentTime: vid ? Number(vid.currentTime) : -1,
        duration: vid && Number.isFinite(vid.duration) ? Number(vid.duration) : 0,
        seeking: Boolean(vid && vid.seeking),
        paused: Boolean(vid ? vid.paused : true)
      };
    })()`)

  const waitSingleSettled = () =>
    waitFor(async () => {
      const st = await readSingleMonitorState()
      return st && !st.seeking ? st : null
    }, 'M13 single video seek settled', 4000, 60)

  // 2) Step frame forward (mv-btn-next-frame x2 + '.' hotkey x1) & backward (mv-btn-prev-frame x1)
  await clickSelector('[data-testid="mv-btn-start"]')
  const m13StartState = await waitSingleSettled()

  await clickSelector('[data-testid="mv-btn-next-frame"]')
  await waitSingleSettled()
  await clickSelector('[data-testid="mv-btn-next-frame"]')
  await waitSingleSettled()
  await blurActive()
  await pressKey({ key: '.', code: 'Period', keyCode: 190, text: '.' })
  const m13AfterNext3 = await waitSingleSettled()

  await clickSelector('[data-testid="mv-btn-prev-frame"]')
  const m13AfterPrev1 = await waitSingleSettled()

  const m13StepOk = Boolean(
    m13StartState &&
      m13AfterNext3 &&
      m13AfterPrev1 &&
      m13StartState.frame >= 1 &&
      m13AfterNext3.frame > m13StartState.frame &&
      m13AfterNext3.currentTime > m13StartState.currentTime + 0.06 &&
      m13AfterPrev1.frame === m13AfterNext3.frame - 1 &&
      m13AfterPrev1.currentTime < m13AfterNext3.currentTime - 0.01
  )

  // 3) Toggle framing guides: Thirds -> 9:16 Face-Safe Zone, verify SVG overlay visible
  await clickSelector('[data-testid="mv-btn-guides"]')
  await clickSelector('[data-testid="mv-guide-thirds"]')
  const m13ThirdsAudit = await waitFor(async () => {
    return evalJson(`(() => {
      const ov = document.querySelector('[data-testid="mv-guides-overlay"][data-guide-mode="thirds"]');
      const svg = ov ? ov.querySelector('svg') : null;
      if (!ov || !svg) return null;
      const r = svg.getBoundingClientRect();
      return r.width > 50 && r.height > 50 ? { w: Math.round(r.width), h: Math.round(r.height), lines: svg.querySelectorAll('line').length } : null;
    })()`)
  }, 'M13 rule-of-thirds SVG guide overlay visible', 5000)

  await clickSelector('[data-testid="mv-btn-guides"]')
  await clickSelector('[data-testid="mv-guide-safe916"]')
  const m13Safe916Audit = await waitFor(async () => {
    return evalJson(`(() => {
      const ov = document.querySelector('[data-testid="mv-guides-overlay"][data-guide-mode="safe916"]');
      const svg = ov ? ov.querySelector('svg') : null;
      const face = svg ? svg.querySelector('.mv-guide-face-zone') : null;
      if (!ov || !svg || !face) return null;
      const r = svg.getBoundingClientRect();
      return r.width > 50 && r.height > 50 ? { w: Math.round(r.width), h: Math.round(r.height), hasFaceZone: true } : null;
    })()`)
  }, 'M13 9:16 face-safe SVG guide overlay visible', 5000)

  // Scrub to ~30% for a vivid mid-frame before capturing the precision monitor screenshot
  const scrubRect1 = await getRect('[data-testid="mv-scrub-bar"]')
  if (scrubRect1 && scrubRect1.width > 20) {
    const sx = Math.round(scrubRect1.x + scrubRect1.width * 0.32)
    const sy = Math.round(scrubRect1.cy)
    await clickAt(sx, sy)
    await waitSingleSettled()
    await sleep(220)
  }

  // 4) Capture precision monitor + 9:16 guide screenshot
  const m13Shot1 = await saveOptShot('opt_u36_precision_monitor.png')

  // Turn off guides for a clean A/B split-compare capture
  await clickSelector('[data-testid="mv-btn-guides"]')
  await clickSelector('[data-testid="mv-guide-off"]')
  await waitFor(() => evalJson(`!document.querySelector('[data-testid="mv-guides-overlay"]')`), 'M13 guides turned off', 4000)

  // 5) Open A/B Split Compare (mv-group-compare -> btn-split-compare) & verify frame-locked dual video sync
  await clickSelector('[data-testid="mv-group-compare"]')
  await clickSelector('[data-testid="btn-split-compare"]')

  const m13AbReady = await waitFor(async () => {
    return evalJson(`(() => {
      const stage = document.querySelector('[data-testid="split-compare-stage"]');
      const badge = document.querySelector('[data-testid="mv-ab-sync-badge"]');
      if (!stage || !badge) return null;
      const sr = stage.getBoundingClientRect();
      const br = badge.getBoundingClientRect();
      if (sr.width < 100 || sr.height < 60 || br.width <= 0 || br.height <= 0) return null;
      const vids = Array.from(stage.querySelectorAll('video'));
      if (vids.length !== 2) return null;
      const ready = vids.every((v) => v.readyState >= 2 && Number.isFinite(v.duration) && v.duration > 0);
      if (!ready) return null;
      const anyControls = vids.some((v) => v.hasAttribute('controls'));
      return {
        badgeText: (badge.textContent || '').replace(/\\s+/g, ' ').trim(),
        anyControls,
        dur0: Number(vids[0].duration),
        dur1: Number(vids[1].duration)
      };
    })()`)
  }, 'M13 split-compare-stage & mv-ab-sync-badge with 2 decoded videos ready', 12000)

  const readDualVideoState = () =>
    evalJson(`(() => {
      const vids = Array.from(document.querySelectorAll('[data-testid="split-compare-stage"] video'));
      if (vids.length !== 2) return null;
      const t0 = Number(vids[0].currentTime);
      const t1 = Number(vids[1].currentTime);
      return {
        t0,
        t1,
        diff: Math.abs(t0 - t1),
        dur0: Number(vids[0].duration || 0),
        dur1: Number(vids[1].duration || 0),
        seeking: Boolean(vids[0].seeking || vids[1].seeking),
        paused0: Boolean(vids[0].paused),
        paused1: Boolean(vids[1].paused)
      };
    })()`)

  const waitDualSettled = () =>
    waitFor(async () => {
      const st = await readDualVideoState()
      return st && !st.seeking ? st : null
    }, 'M13 dual video seek settled', 5000, 60)

  // 5a) Frame-step sync check
  await clickSelector('[data-testid="mv-btn-start"]')
  await waitDualSettled()
  await clickSelector('[data-testid="mv-btn-next-frame"]')
  await waitDualSettled()
  await clickSelector('[data-testid="mv-btn-next-frame"]')
  await waitDualSettled()
  await clickSelector('[data-testid="mv-btn-next-frame"]')
  const m13AbStep = await waitDualSettled()

  // 5b) Scrub-bar drag sync check (stay within common duration of both videos)
  const scrubRectAb = await waitFor(() => getRect('[data-testid="mv-scrub-bar"]'), 'M13 A/B scrub bar rect', 4000)
  const commonDur = Math.min(m13AbReady.dur0, m13AbReady.dur1)
  const primaryDur = Math.max(m13AbReady.dur1, 0.1) // left video is primary (second DOM video)
  const dragStartPct = Math.min(0.22, (commonDur * 0.25) / primaryDur)
  const dragEndPct = Math.min(0.48, (commonDur * 0.55) / primaryDur)
  const xStart = Math.round(scrubRectAb.x + scrubRectAb.width * dragStartPct)
  const xEnd = Math.round(scrubRectAb.x + scrubRectAb.width * dragEndPct)
  const yScrub = Math.round(scrubRectAb.cy)

  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: xStart, y: yScrub, button: 'none', clickCount: 0 })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: xStart, y: yScrub, button: 'left', buttons: 1, clickCount: 1 })
  await sleep(70)
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: xEnd, y: yScrub, button: 'left', buttons: 1, clickCount: 0 })
  await sleep(70)
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: xEnd, y: yScrub, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(160)
  const m13AbScrub = await waitDualSettled()

  // 5c) Play + pause sync check (reset to 0s first so shorter clip never hits EOF)
  await clickSelector('[data-testid="mv-btn-start"]')
  await waitDualSettled()
  await clickSelector('[data-testid="mv-btn-play-pause"]')
  const m13AbPlaying = await waitFor(async () => {
    const st = await readDualVideoState()
    return st && !st.paused0 && !st.paused1 && st.t0 > 0.04 && st.t1 > 0.04 && st.diff <= 0.05 ? st : null
  }, 'M13 dual video synchronized playback', 8000, 50)
  await clickSelector('[data-testid="mv-btn-play-pause"]')
  await sleep(160)
  const m13AbPaused = await waitDualSettled()

  // 6) Capture A/B frame-locked compare screenshot
  const m13Shot2 = await saveOptShot('opt_u36_ab_sync_compare.png')

  // Exit A/B compare cleanly
  await clickSelector('[data-testid="mv-group-compare"]')
  await clickSelector('[data-testid="btn-split-compare"]')
  await waitFor(() => evalJson(`!document.querySelector('[data-testid="split-compare-stage"]')`), 'M13 exited A/B compare', 5000)

  // 7) Return to Edit stage, render crisp frame, open Cmd/Ctrl+K frosted CommandPalette & capture polish overview
  await clickSelector('[data-testid="stage-edit"]')
  await clickSelector('[data-testid="mode-edit-timeline"]')
  await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M13 returned to edit stage for polish capture', 6000)
  await evalJson(`window.directStudio.callTool('playback', { action: 'seek', time: 1.0 })`)
  await sleep(240)
  await blurActive()
  await pressKey({ key: 'k', code: 'KeyK', keyCode: 75, modifiers: 2 })
  const m13CmdkRect = await waitFor(() => getRect('[data-testid="cmdk-input"]'), 'M13 CommandPalette frosted overlay open', 5000)
  await sleep(240)
  const m13Shot3 = await saveOptShot('opt_ui_polish_overview.png')
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  const m13CmdkClosed = await waitFor(
    () => evalJson(`!document.querySelector('[data-testid="command-palette"]')`),
    'M13 CommandPalette closed via Escape',
    5000
  )

  const m13AbSyncOk = Boolean(
    m13AbReady &&
      !m13AbReady.anyControls &&
      m13AbStep &&
      m13AbStep.t0 > 0.04 &&
      m13AbStep.t1 > 0.04 &&
      m13AbStep.diff <= 0.05 &&
      m13AbScrub &&
      m13AbScrub.t0 > 0.15 &&
      m13AbScrub.t1 > 0.15 &&
      m13AbScrub.diff <= 0.05 &&
      m13AbPlaying &&
      m13AbPlaying.diff <= 0.05 &&
      m13AbPaused &&
      m13AbPaused.diff <= 0.05
  )

  const m13Ok = Boolean(
    m13Prep?.ok &&
      m13ControlsAudit &&
      m13ControlsAudit.nativeControlsInMonitor === 0 &&
      m13ControlsAudit.nativeControlsGlobal === 0 &&
      m13StepOk &&
      m13ThirdsAudit &&
      m13Safe916Audit &&
      m13AbSyncOk &&
      m13CmdkRect &&
      m13CmdkClosed &&
      m13Shot1.bytes > 10000 &&
      m13Shot2.bytes > 10000 &&
      m13Shot3.bytes > 10000
  )

  assertCheck(
    'M13_u36_precision_monitor_guides_and_ab_frame_sync',
    m13Ok,
    `nativeControls=${m13ControlsAudit?.nativeControlsGlobal} step(F${m13StartState?.frame}->F${m13AfterNext3?.frame}->F${m13AfterPrev1?.frame}, t=${m13StartState?.currentTime?.toFixed(3)}->${m13AfterNext3?.currentTime?.toFixed(3)}->${m13AfterPrev1?.currentTime?.toFixed(3)}s) guides(thirds=${Boolean(m13ThirdsAudit)},safe916=${Boolean(m13Safe916Audit)}) abSync(badge="${m13AbReady?.badgeText}",stepDiff=${m13AbStep?.diff?.toFixed(4)}s,scrubDiff=${m13AbScrub?.diff?.toFixed(4)}s,playDiff=${m13AbPlaying?.diff?.toFixed(4)}s,pauseDiff=${m13AbPaused?.diff?.toFixed(4)}s) shots=(${m13Shot1.bytes}B,${m13Shot2.bytes}B,${m13Shot3.bytes}B)`
  )

  // -------------------------------------------------------------------------
  // M14: UX v2.0.0 Full Polish Invariants (0 ⌘ on Win, 6x 36px StageToolbar Alignment,
  //      8 Dock Tabs Visible @1280/1920, <=1 Solid Accent Button, Perf Info Toggle)
  // -------------------------------------------------------------------------
  const m14Stages = [
    { stage: 'stage-start', tb: 'start-stage-toolbar' },
    { stage: 'stage-assets', tb: 'assets-stage-toolbar' },
    { stage: 'stage-compose', tb: 'compose-stage-toolbar' },
    { stage: 'stage-produce', tb: 'produce-stage-toolbar' },
    { stage: 'stage-edit', tb: 'edit-stage-toolbar' },
    { stage: 'stage-deliver', tb: 'deliver-stage-toolbar' }
  ]
  const m14StageAudit = []
  let m14CmdSymbolTotal = 0
  let m14ToolbarAligned = true
  let m14AccentOk = true
  let m14FirstTop = null
  for (const s of m14Stages) {
    if (s.stage === 'stage-produce') await openProduceStage()
    else await clickSelector(`[data-testid="${s.stage}"]`)
    await sleep(220)
    await dismissAnyTelaWizard()
    const res = await evalJson(`(() => {
      const tb = document.querySelector('[data-testid="${s.tb}"]');
      const tbR = tb ? tb.getBoundingClientRect() : null;
      const bodyText = document.body.innerText || '';
      const cmdCount = (bodyText.match(/\\u2318/g) || []).length;
      const isWin = /win/i.test(navigator.platform || navigator.userAgent || '');
      const probe = document.createElement('span');
      probe.style.background = 'var(--accent)';
      document.body.appendChild(probe);
      const accentRgb = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const accentBtns = Array.from(document.querySelectorAll('button')).filter((b) => {
        const r = b.getBoundingClientRect();
        if (r.width < 20 || r.height < 16) return false;
        const st = getComputedStyle(b);
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
        return st.backgroundColor === accentRgb;
      }).map((b) => (b.getAttribute('data-testid') || b.textContent || '').trim().slice(0, 32));
      return {
        isWin,
        cmdCount,
        tbTop: tbR ? Math.round(tbR.top) : null,
        tbH: tbR ? Math.round(tbR.height) : null,
        accentBtns
      };
    })()`)
    if (res?.isWin && res.cmdCount > 0) m14CmdSymbolTotal += res.cmdCount
    if (res?.tbTop === null || res?.tbH === null || Math.abs(res.tbH - 36) > 2) m14ToolbarAligned = false
    if (m14FirstTop === null && res?.tbTop !== null) m14FirstTop = res.tbTop
    else if (res?.tbTop !== null && Math.abs(res.tbTop - m14FirstTop) > 2) m14ToolbarAligned = false
    if (!res || res.accentBtns.length > 1) m14AccentOk = false
    m14StageAudit.push(`${s.stage.replace('stage-', '')}(top=${res?.tbTop},h=${res?.tbH},cmd=${res?.cmdCount},acc=${res?.accentBtns?.length ?? -1}[${(res?.accentBtns || []).join(',')}])`)
  }

  // Dock 8 tabs visibility at 1280x800 and 1920x1080 on Edit stage
  await clickSelector('[data-testid="stage-edit"]')
  await sleep(160)
  const checkDockTabs = async () => evalJson(`(() => {
    const nav = document.querySelector('[data-testid="resource-dock-nav"]');
    if (!nav) return { ok: false, count: 0, reason: 'no-nav' };
    const nr = nav.getBoundingClientRect();
    const tabs = Array.from(nav.querySelectorAll('button'));
    const gen = nav.querySelector('[data-testid="dock-tab-generated"]');
    const allIn = tabs.every((t) => {
      const r = t.getBoundingClientRect();
      return r.width > 12 && r.height > 12 && r.left >= nr.left - 1 && r.right <= nr.right + 1;
    });
    return { ok: tabs.length === 8 && Boolean(gen) && allIn && (nav.scrollWidth - nav.clientWidth) <= 2, count: tabs.length, ov: Math.round(nav.scrollWidth - nav.clientWidth), allIn, hasGen: Boolean(gen) };
  })()`)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(200)
  const dock1280 = await checkDockTabs()
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  await sleep(200)
  const dock1920 = await checkDockTabs()
  await restoreBaseViewport()
  await sleep(160)

  // Perf info default hidden & toggle works live via Settings -> General
  const perfDefault = await evalJson(`(() => {
    const badge = document.querySelector('[data-testid="preview-transport-badge"]');
    const sbText = (document.querySelector('footer.dc-statusbar')?.textContent || '');
    return {
      badgeHidden: badge ? getComputedStyle(badge).display === 'none' && badge.getAttribute('data-perf-visible') === '0' : false,
      portHidden: !/:\\d{4,5}\\b/.test(sbText)
    };
  })()`)
  await clickSelector('[data-testid="top-bar-settings"]')
  await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="settings-show-perf-toggle"]'))`), 'settings-show-perf-toggle visible', 5000)
  await clickSelector('[data-testid="settings-show-perf-toggle"]')
  await sleep(120)
  const perfShown = await evalJson(`(() => {
    const badge = document.querySelector('[data-testid="preview-transport-badge"]');
    const sbText = (document.querySelector('footer.dc-statusbar')?.textContent || '');
    return {
      badgeVisible: badge ? getComputedStyle(badge).display !== 'none' && badge.getAttribute('data-perf-visible') === '1' : false,
      portShown: /:\\d{4,5}\\b/.test(sbText)
    };
  })()`)
  await clickSelector('[data-testid="settings-show-perf-toggle"]')
  await sleep(120)
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  await waitFor(() => evalJson(`!document.querySelector('[data-testid="settings-tab-general"]')`), 'settings closed after perf toggle', 4000)

  const m14Ok = Boolean(
    m14CmdSymbolTotal === 0 &&
      m14ToolbarAligned &&
      m14AccentOk &&
      dock1280?.ok &&
      dock1920?.ok &&
      perfDefault?.badgeHidden &&
      perfDefault?.portHidden &&
      perfShown?.badgeVisible &&
      perfShown?.portShown
  )
  assertCheck(
    'M14_ux_v2_polish_invariants',
    m14Ok,
    `cmd=${m14CmdSymbolTotal} tbAligned=${m14ToolbarAligned} accentOk=${m14AccentOk} dock1280=${JSON.stringify(dock1280)} dock1920=${JSON.stringify(dock1920)} perfDef=${JSON.stringify(perfDefault)} perfOn=${JSON.stringify(perfShown)} stages=${m14StageAudit.join(' | ')}`
  )

  // -------------------------------------------------------------------------
  // M15: OpenTV-grade Canvas v2 (Floating Param Dock, QuickConnect Menu,
  //      @ Mention Menu, Bottom Tool Bar, Auto-Layout, Zero Overflow @1280x800)
  // -------------------------------------------------------------------------
  await clickSelector('[data-testid="stage-compose"]')
  await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="view-canvas-studio"]'))`), 'M15 view-canvas-studio visible', 6000)
  await sleep(250)
  await dismissAnyTelaWizard()
  if (await evalJson(`Boolean(document.querySelector('[data-testid="mode-canvas"]:not(.active)'))`)) {
    await clickSelector('[data-testid="mode-canvas"]')
    await sleep(160)
  }

  const m15BottomBarOk = await evalJson(`(() => {
    const bar = document.querySelector('[data-testid="canvas-bottom-bar"]');
    const sel = document.querySelector('[data-testid="btn-canvas-tool-select"]');
    const pan = document.querySelector('[data-testid="btn-canvas-tool-pan"]');
    const auto = document.querySelector('[data-testid="btn-canvas-bottom-autolayout"]');
    return Boolean(bar && sel && pan && auto);
  })()`)
  await clickSelector('[data-testid="btn-canvas-tool-select"]')
  await sleep(100)
  const m15SelectActive = await evalJson(`document.querySelector('[data-testid="btn-canvas-tool-select"]')?.getAttribute('aria-pressed') === 'true'`)
  await clickSelector('[data-testid="btn-canvas-tool-pan"]')
  await sleep(100)
  await clickSelector('[data-testid="btn-canvas-tool-select"]')
  await sleep(100)
  await clickSelector('[data-testid="btn-canvas-bottom-autolayout"]')
  await waitFor(() => evalJson(`document.querySelectorAll('[data-testid="canvas-node-shot"]').length >= 1`), 'M15 shot node synced', 6000)
  // get_canvas_graph(autoLayout) may keep the same revision when only coordinates settle.
  // Allow the async graph response to render before fitting and hit-testing the shot header.
  await sleep(650)
  await clickSelector('[data-testid="btn-canvas-fit"]')
  await waitFor(() => evalJson(`(() => {
    const head = document.querySelector('[data-testid="canvas-node-shot"] .canvas-node-head');
    const viewport = document.querySelector('.canvas-viewport');
    if (!head || !viewport) return false;
    const hr = head.getBoundingClientRect();
    const vr = viewport.getBoundingClientRect();
    const hit = document.elementFromPoint(hr.left + hr.width / 2, hr.top + hr.height / 2);
    return hr.top >= vr.top && hr.bottom <= vr.bottom && Boolean(hit?.closest('[data-testid="canvas-node-shot"]'));
  })()`), 'M15 shot header clickable after fit', 4000).catch(async (error) => {
    await saveWindowScreenshot('m15_initial_fit_failure.png')
    throw error
  })

  const readM15ReactFlowAudit = () => evalJson(`(async () => {
    const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
    const data = result?.data || {};
    const graph = data.canvas || data;
    const expectedEdges = (graph.edges || []).length;
    const paths = Array.from(document.querySelectorAll('[data-testid="react-flow-canvas"] .react-flow__edge .react-flow__edge-path'));
    const visiblePaths = paths.filter((path) => {
      const r = path.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && getComputedStyle(path).stroke !== 'none' && !/NaN|Infinity/.test(path.getAttribute('d') || '');
    }).length;
    return {
      mounted: Boolean(document.querySelector('[data-testid="react-flow-canvas"] .react-flow__viewport') && document.querySelector('[data-testid="canvas-node-shot"]')?.closest('.react-flow__node')),
      expectedEdges,
      inputEdges: Number(document.querySelector('[data-testid="react-flow-canvas"]')?.getAttribute('data-flow-edge-count') || -1),
      edgeCount: document.querySelectorAll('[data-testid="react-flow-canvas"] .react-flow__edge[data-id]').length,
      visiblePaths,
      nodeIds: Array.from(document.querySelectorAll('[data-testid="react-flow-canvas"] .react-flow__node')).map((node) => node.getAttribute('data-id')),
      nativeEdges: (graph.edges || []).map((edge) => String(edge.fromNodeId) + '->' + String(edge.toNodeId)),
      flowTransform: document.querySelector('[data-testid="react-flow-canvas"] .react-flow__viewport')?.style.transform || ''
    };
  })()`)
  const m15ReactFlowAudit = await waitFor(async () => {
    const audit = await readM15ReactFlowAudit()
    return audit?.mounted && audit.expectedEdges > 0 && audit.inputEdges >= audit.expectedEdges && audit.edgeCount >= audit.expectedEdges && audit.visiblePaths >= audit.expectedEdges ? audit : null
  }, 'M15 controlled React Flow edges match native graph', 8000).catch(async (error) => {
    console.warn(`[M15 edge audit failure] ${JSON.stringify(await readM15ReactFlowAudit())}`)
    throw error
  })
  console.log(`[M15 React Flow audit] ${JSON.stringify(m15ReactFlowAudit)}`)
  const m15ReactFlowMounted = Boolean(m15ReactFlowAudit?.mounted)
  const m15ReactFlowEdgesVisible = Boolean(m15ReactFlowAudit && m15ReactFlowAudit.expectedEdges > 0 && m15ReactFlowAudit.edgeCount >= m15ReactFlowAudit.expectedEdges && m15ReactFlowAudit.visiblePaths >= m15ReactFlowAudit.expectedEdges)

  const readM15ShotNodeInfo = async () => evalJson(`(() => {
    const n = document.querySelector('[data-testid="canvas-node-shot"]') || document.querySelector('[data-testid^="canvas-node-"]');
    if (!n) return null;
    const head = n.querySelector('.canvas-node-head') || n;
    const r = head.getBoundingClientRect();
    const outBtn = n.querySelector('[data-testid^="canvas-port-out-"]');
    const outR = outBtn ? outBtn.getBoundingClientRect() : null;
    return {
      cx: Math.round(r.left + r.width / 2),
      cy: Math.round(r.top + r.height / 2),
      outTestId: outBtn?.getAttribute('data-testid') || '',
      outX: outR ? Math.round(outR.left + outR.width / 2) : null,
      outY: outR ? Math.round(outR.top + outR.height / 2) : null,
      shotCount: document.querySelectorAll('[data-testid="canvas-node-shot"]').length
    };
  })()`)

  const selectM15ShotNode = async () => {
    const info = await readM15ShotNodeInfo()
    if (!info) return null
    await clickAt(info.cx, info.cy)
    await sleep(180)
    let dockReady = await evalJson(`Boolean(document.querySelector('[data-testid="canvas-floating-param-dock"]'))`)
    if (!dockReady) {
      await evalJson(`(() => {
        const n = document.querySelector('[data-testid="canvas-node-shot"]') || document.querySelector('[data-testid^="canvas-node-"]');
        if (!n) return false;
        const head = n.querySelector('.canvas-node-head') || n;
        const r = head.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        head.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: cx, clientY: cy }));
        head.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0, clientX: cx, clientY: cy }));
        return true;
      })()`)
    }
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="canvas-floating-param-dock"]'))`), 'M15 floating param dock visible', 4000)
    return info
  }

  // Ensure at least one shot node exists (click card header .canvas-node-head so video HUD stopPropagation never swallows selection)
  const m15InitialNode = await readM15ShotNodeInfo()

  let m15DockVisible = false
  let m15DockInViewport = false
  let m15MentionOpened = false
  let m15QuickConnectOpened = false
  if (m15InitialNode) {
    await selectM15ShotNode()
    const dockCheck = await evalJson(`(() => {
      const dock = document.querySelector('[data-testid="canvas-floating-param-dock"]');
      if (!dock) return { vis: false, inVp: false };
      const r = dock.getBoundingClientRect();
      return {
        vis: r.width > 120 && r.height > 40,
        inVp: r.left >= -2 && r.top >= -2 && r.right <= window.innerWidth + 2 && r.bottom <= window.innerHeight + 2
      };
    })()`)
    m15DockVisible = Boolean(dockCheck?.vis)
    m15DockInViewport = Boolean(dockCheck?.inVp)

    const atBtnExists = await evalJson(`Boolean(document.querySelector('[data-testid="btn-canvas-dock-at"]'))`)
    if (atBtnExists) {
      await clickSelector('[data-testid="btn-canvas-dock-at"]')
      await sleep(160)
      m15MentionOpened = await evalJson(`Boolean(document.querySelector('[data-testid="canvas-mention-menu"]'))`)
      await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
      await sleep(100)
    }

    const m15PortTarget = await readM15ShotNodeInfo()
    if (m15PortTarget?.outTestId && Number.isFinite(m15PortTarget.outX) && Number.isFinite(m15PortTarget.outY)) {
      await clickAt(m15PortTarget.outX, m15PortTarget.outY)
      await sleep(200)
      m15QuickConnectOpened = await evalJson(`Boolean(document.querySelector('[data-testid="canvas-quick-connect-menu"]'))`)
      if (m15QuickConnectOpened) {
        await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
        await sleep(100)
      }
    }
  }

  const m15DragTarget = await evalJson(`(async () => {
    const card = document.querySelector('[data-testid="canvas-node-shot"]');
    const head = card?.querySelector('.canvas-node-head');
    if (!card || !head) return null;
    const id = card.getAttribute('data-node-id') || '';
    const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
    const data = result?.data || {};
    const graph = data.canvas || data;
    const node = (graph.nodes || []).find((item) => item.id === id);
    if (!node) return null;
    const r = head.getBoundingClientRect();
    return { id, x: Number(node.x), y: Number(node.y), cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  })()`)
  let m15DragPersisted = false
  if (m15DragTarget) {
    const toX = Math.round(m15DragTarget.cx + 48)
    const toY = Math.round(m15DragTarget.cy + 24)
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(m15DragTarget.cx), y: Math.round(m15DragTarget.cy), button: 'none', buttons: 0 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(m15DragTarget.cx), y: Math.round(m15DragTarget.cy), button: 'left', buttons: 1, clickCount: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(m15DragTarget.cx + 16), y: Math.round(m15DragTarget.cy + 8), button: 'left', buttons: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: toX, y: toY, button: 'left', buttons: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: toX, y: toY, button: 'left', buttons: 0, clickCount: 1 })
    m15DragPersisted = Boolean(await waitFor(() => evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const data = result?.data || {};
      const graph = data.canvas || data;
      const node = (graph.nodes || []).find((item) => item.id === ${JSON.stringify(m15DragTarget.id)});
      return node && Math.abs(Number(node.x) - ${m15DragTarget.x}) >= 8 && Math.abs(Number(node.y) - ${m15DragTarget.y}) >= 8;
    })()`), 'M15 React Flow node drag persisted to native graph', 6000))
  }

  const m15InteractionPrep = await evalJson(`(async () => {
    const current = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
    const graph = current?.data?.canvas || current?.data || {};
    const shot = (graph.nodes || []).find((node) => node.kind === 'shot' && node.refId);
    if (!shot) return { ok: false };
    const result = await window.directStudio.callTool('mutate_canvas_graph', {
      addNodes: [
        { id: 'm15_canvas_twin_a', kind: 'script', label: 'Canvas Mention Twin', x: shot.x - 400, y: shot.y - 240, width: 296, height: 188, data: { text: 'First linked story beat' } },
        { id: 'm15_canvas_twin_b', kind: 'script', label: 'Canvas Mention Twin', x: shot.x - 400, y: shot.y + 220, width: 296, height: 188, data: { text: 'Second linked story beat' } },
        { id: 'm15_canvas_voice_target', kind: 'voice', label: 'Canvas Reconnect Target', x: shot.x + 460, y: shot.y, width: 264, height: 148, data: {} }
      ],
      connectEdges: [
        { id: 'm15_edge_twin_a', fromNodeId: 'm15_canvas_twin_a', toNodeId: shot.id, port: 'prompt' },
        { id: 'm15_edge_twin_b', fromNodeId: 'm15_canvas_twin_b', toNodeId: shot.id, port: 'prompt' }
      ],
      syncProjectEntities: false
    });
    return { ok: Boolean(result?.ok), shotNodeId: shot.id, sourceA: 'm15_canvas_twin_a', sourceB: 'm15_canvas_twin_b', voiceTargetId: 'm15_canvas_voice_target', edgeA: 'm15_edge_twin_a', edgeB: 'm15_edge_twin_b', mentionLabel: 'Canvas Mention Twin' };
  })()`)
  let m15MentionDisambiguated = false
  let m15ClipboardOk = false
  let m15ClipboardUndoOk = false
  let m15MultiEdgeDeleted = false
  let m15MultiEdgeUndoOk = false
  let m15ReconnectOk = false
  let m15ReconnectUndoOk = false
  let m15TouchConnectOk = false
  let m15SelectedEdges = []
  const selectM15FlowNode = async (nodeId, modifiers = 0) => {
    const selector = `.react-flow__node[data-id=${JSON.stringify(nodeId)}] .canvas-node-head`
    const rect = await waitFor(() => getRect(selector), `M15 node ${nodeId} clickable`, 5000)
    await clickAt(rect.cx, rect.cy, modifiers)
    return rect
  }
  if (!m15InteractionPrep?.ok) console.warn(`[M15 interaction fixture] ${JSON.stringify(m15InteractionPrep)}`)
  let m15FixtureReloadOk = true
  if (m15InteractionPrep?.ok) {
    try {
      await clickSelector('[data-testid="mode-director3d"]')
      await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="stage-view-director3d"]'))`), 'M15 fixture leaves canvas before reload', 6000)
      await clickSelector('[data-testid="mode-canvas"]')
      await waitFor(() => evalJson(`(() => {
        const nodes = Array.from(document.querySelectorAll('.react-flow__node')).map((node) => node.getAttribute('data-id'));
        return Boolean(document.querySelector('[data-testid="view-canvas-studio"]')) && ${JSON.stringify([m15InteractionPrep.sourceA, m15InteractionPrep.sourceB, m15InteractionPrep.voiceTargetId])}.every((id) => nodes.includes(id));
      })()`), 'M15 fixture remount loads the native graph', 8000)
      await clickSelector('[data-testid="btn-canvas-fit"]')
      await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="canvas-flow-edge-label-${m15InteractionPrep.edgeA}"]') && document.querySelector('[data-testid="canvas-flow-edge-label-${m15InteractionPrep.edgeB}"]'))`), 'M15 interaction fixture edges visible', 6000)
      await sleep(240)
    } catch (error) {
      const debug = await evalJson(`(async () => {
        const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
        const graph = result?.data?.canvas || result?.data || {};
        const viewport = document.querySelector('.canvas-viewport');
        return {
          nativeNodeIds: (graph.nodes || []).map((node) => node.id),
          nativeEdges: (graph.edges || []).map((edge) => edge.id + ':' + edge.fromNodeId + '->' + edge.toNodeId),
          domNodes: Array.from(document.querySelectorAll('.react-flow__node')).map((node) => ({ id: node.getAttribute('data-id'), rect: node.getBoundingClientRect().toJSON() })),
          domEdges: Array.from(document.querySelectorAll('[data-testid^="canvas-flow-edge-label-"]')).map((edge) => edge.getAttribute('data-testid')),
          viewport: viewport?.getBoundingClientRect().toJSON(),
          transform: document.querySelector('.react-flow__viewport')?.style.transform || '',
          activePage: document.querySelector('[data-testid^="btn-canvas-page-"].is-active')?.getAttribute('data-testid') || '',
          directorButtons: Array.from(document.querySelectorAll('[data-testid="mode-director3d"]')).map((el) => {
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return { aria: el.getAttribute('aria-selected'), disabled: el.disabled, rect: r.toJSON(), hit: hit?.getAttribute?.('data-testid') || hit?.className || hit?.tagName };
          }),
          overlays: Array.from(document.querySelectorAll('.dc-tela-wizard-overlay, .modal-backdrop, [role="dialog"]')).filter((el) => el.getBoundingClientRect().width > 0).map((el) => el.getAttribute('data-testid') || el.className),
          runtimeErrors: ${JSON.stringify(uncaughtExceptions)},
          consoleErrors: ${JSON.stringify(consoleErrors)}
        };
      })()`)
      console.warn(`[M15 fixture failure] ${JSON.stringify(debug)}`)
      await saveWindowScreenshot('m15_fixture_failure.png')
      m15FixtureReloadOk = false
    }
    try {
    const m15EdgeALabel = `canvas-flow-edge-label-${m15InteractionPrep.edgeA}`
    const m15EdgeBLabel = `canvas-flow-edge-label-${m15InteractionPrep.edgeB}`
    const m15EdgeASelector = `[data-testid=${JSON.stringify(m15EdgeALabel)}]`
    const m15EdgeBSelector = `[data-testid=${JSON.stringify(m15EdgeBLabel)}]`
    await selectM15FlowNode(m15InteractionPrep.shotNodeId)
    await clickSelector('[data-testid="btn-canvas-dock-at"]')
    m15MentionDisambiguated = Boolean(await waitFor(() => evalJson(`(() => {
      const labels = Array.from(document.querySelectorAll('[data-testid="canvas-mention-menu"] .dc-canvas-mention-item')).map((item) => item.textContent || '');
      return labels.some((text) => text.includes(${JSON.stringify(`${m15InteractionPrep.mentionLabel} · 1`)})) && labels.some((text) => text.includes(${JSON.stringify(`${m15InteractionPrep.mentionLabel} · 2`)}));
    })()`), 'M15 duplicate upstream names are disambiguated', 4000).catch(() => false))
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })

    await selectM15FlowNode(m15InteractionPrep.sourceA)
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16, modifiers: 8 })
    await selectM15FlowNode(m15InteractionPrep.shotNodeId, 8)
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16, modifiers: 0 })
    const m15CopyBefore = await evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const graph = result?.data?.canvas || result?.data || {};
      const state = await window.directStudio.callTool('get_studio_state', {});
      const viewport = document.querySelector('.canvas-viewport');
      const flowViewport = document.querySelector('.react-flow__viewport');
      if (!viewport || !flowViewport) return null;
      const rect = viewport.getBoundingClientRect();
      const matrix = new DOMMatrixReadOnly(getComputedStyle(flowViewport).transform);
      const pointer = { x: Math.round(rect.left + Math.min(260, rect.width * 0.3)), y: Math.round(rect.top + Math.min(140, rect.height * 0.24)) };
      return {
        nodeIds: (graph.nodes || []).map((node) => node.id),
        sourceIds: ${JSON.stringify([m15InteractionPrep.sourceA, m15InteractionPrep.shotNodeId])},
        sourceNodes: (graph.nodes || []).filter((node) => ${JSON.stringify([m15InteractionPrep.sourceA, m15InteractionPrep.shotNodeId])}.includes(node.id)).map((node) => ({ id: node.id, x: node.x, y: node.y })),
        shotCount: (state?.data?.project?.shots || []).length,
        selected: Array.from(document.querySelectorAll('.react-flow__node.selected')).map((node) => node.getAttribute('data-id')),
        active: document.activeElement?.getAttribute?.('data-testid') || document.activeElement?.tagName || '',
        textSelection: window.getSelection()?.toString() || '',
        pointer,
        targetWorld: { x: (pointer.x - rect.left - matrix.m41) / matrix.a, y: (pointer.y - rect.top - matrix.m42) / matrix.a }
      };
    })()`)
    if (m15CopyBefore) {
      await pressKey({ key: 'c', code: 'KeyC', keyCode: 67, modifiers: 2 })
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: m15CopyBefore.pointer.x, y: m15CopyBefore.pointer.y, button: 'none', buttons: 0 })
      await pressKey({ key: 'v', code: 'KeyV', keyCode: 86, modifiers: 2 })
      m15ClipboardOk = Boolean(await waitFor(async () => {
        const audit = await evalJson(`(async () => {
          const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
          const graph = result?.data?.canvas || result?.data || {};
          const before = ${JSON.stringify(m15CopyBefore)};
          const previous = new Set(before.nodeIds);
          const created = (graph.nodes || []).filter((node) => !previous.has(node.id));
          const createdIds = new Set(created.map((node) => node.id));
          const selected = Array.from(document.querySelectorAll('.react-flow__node.selected')).map((node) => node.getAttribute('data-id'));
          const originalSource = new Map(before.sourceNodes.map((node) => [node.id, node]));
          return {
            created,
            ok: created.length === 2 && created.some((node) => node.kind === 'shot') && created.some((node) => node.kind === 'script') &&
              created.every((node) => selected.includes(node.id)) && selected.length === 2 &&
              (graph.edges || []).some((edge) => createdIds.has(edge.fromNodeId) && createdIds.has(edge.toNodeId) && edge.port === 'prompt') &&
              before.sourceNodes.every((node) => {
                const current = (graph.nodes || []).find((item) => item.id === node.id);
                return current && current.x === originalSource.get(node.id).x && current.y === originalSource.get(node.id).y;
              }) &&
              Math.abs(Math.min(...created.map((node) => Number(node.x))) - before.targetWorld.x) <= 3 &&
              Math.abs(Math.min(...created.map((node) => Number(node.y))) - before.targetWorld.y) <= 3
          };
        })()`)
        return audit?.ok ? audit : null
      }, 'M15 Ctrl+C/V pastes the selected subgraph at the pointer', 8000).catch(async () => {
        const debug = await evalJson(`(async () => {
          const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
          const graph = result?.data?.canvas || result?.data || {};
          const before = ${JSON.stringify(m15CopyBefore)};
          const oldIds = new Set(before.nodeIds);
          return { before, created: (graph.nodes || []).filter((node) => !oldIds.has(node.id)).map((node) => ({ id: node.id, kind: node.kind, x: node.x, y: node.y })), selected: Array.from(document.querySelectorAll('.react-flow__node.selected')).map((node) => node.getAttribute('data-id')), active: document.activeElement?.getAttribute?.('data-testid') || document.activeElement?.tagName || '', textSelection: window.getSelection()?.toString() || '' };
        })()`)
        console.warn(`[M15 clipboard failure] ${JSON.stringify(debug)}`)
        await saveWindowScreenshot('m15_clipboard_failure.png')
        return false
      }))
      await clickSelector('[data-testid="btn-canvas-undo"]')
      m15ClipboardUndoOk = Boolean(await waitFor(() => evalJson(`(async () => {
        const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
        const graph = result?.data?.canvas || result?.data || {};
        const state = await window.directStudio.callTool('get_studio_state', {});
        const ids = new Set((graph.nodes || []).map((node) => node.id));
        const before = ${JSON.stringify(m15CopyBefore)};
        return before.nodeIds.every((id) => ids.has(id)) && ids.size === before.nodeIds.length && (state?.data?.project?.shots || []).length === before.shotCount;
      })()`), 'M15 one undo removes the pasted shot and subgraph atomically', 6000).catch(() => false))
    }

    await clickSelector('[data-testid="btn-canvas-fit"]')
    await clickSelector(m15EdgeASelector)
    const m15SecondEdgeRect = await waitFor(() => getRect(m15EdgeBSelector), 'M15 second edge label visible', 4000)
    await clickAt(m15SecondEdgeRect.cx, m15SecondEdgeRect.cy, 8)
    m15SelectedEdges = await evalJson(`Array.from(document.querySelectorAll('[data-testid^="canvas-flow-edge-label-"].is-selected')).map((item) => item.getAttribute('data-testid')).sort()`)
    await pressKey({ key: 'Delete', code: 'Delete', keyCode: 46 })
    m15MultiEdgeDeleted = Boolean(m15SelectedEdges?.includes(m15EdgeALabel) && m15SelectedEdges?.includes(m15EdgeBLabel) && await waitFor(() => evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const edges = (result?.data?.canvas || result?.data || {}).edges || [];
      const removed = new Set(${JSON.stringify([m15InteractionPrep.edgeA, m15InteractionPrep.edgeB])});
      return !edges.some((edge) => removed.has(edge.id));
    })()`), 'M15 Delete removes both selected edges', 6000).catch(() => false))
    await clickSelector('[data-testid="btn-canvas-undo"]')
    m15MultiEdgeUndoOk = Boolean(await waitFor(() => evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const edges = (result?.data?.canvas || result?.data || {}).edges || [];
      return ${JSON.stringify([m15InteractionPrep.edgeA, m15InteractionPrep.edgeB])}.every((id) => edges.some((edge) => edge.id === id));
    })()`), 'M15 undo restores both selected edges', 6000).catch(() => false))

    await clickSelector(m15EdgeASelector)
    const m15ReconnectPoints = await waitFor(() => evalJson(`(() => {
      const updater = document.querySelector('.react-flow__edge[data-id=${JSON.stringify(m15InteractionPrep.edgeA)}] .react-flow__edgeupdater-target');
      const target = document.querySelector('.react-flow__node[data-id=${JSON.stringify(m15InteractionPrep.voiceTargetId)}] .react-flow__handle.target');
      if (!updater || !target) return null;
      const a = updater.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      return { fromX: a.left + a.width / 2, fromY: a.top + a.height / 2, toX: b.left + b.width / 2, toY: b.top + b.height / 2 };
    })()`), 'M15 reconnect target handle visible', 5000)
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: m15ReconnectPoints.fromX, y: m15ReconnectPoints.fromY, button: 'none', buttons: 0 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: m15ReconnectPoints.fromX, y: m15ReconnectPoints.fromY, button: 'left', buttons: 1, clickCount: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: (m15ReconnectPoints.fromX + m15ReconnectPoints.toX) / 2, y: (m15ReconnectPoints.fromY + m15ReconnectPoints.toY) / 2, button: 'left', buttons: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: m15ReconnectPoints.toX, y: m15ReconnectPoints.toY, button: 'left', buttons: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: m15ReconnectPoints.toX, y: m15ReconnectPoints.toY, button: 'left', buttons: 0, clickCount: 1 })
    m15ReconnectOk = Boolean(await waitFor(() => evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const edges = (result?.data?.canvas || result?.data || {}).edges || [];
      return !edges.some((edge) => edge.id === ${JSON.stringify(m15InteractionPrep.edgeA)}) && edges.some((edge) => edge.id.startsWith('edge_reconnect_') && edge.fromNodeId === ${JSON.stringify(m15InteractionPrep.sourceA)} && edge.toNodeId === ${JSON.stringify(m15InteractionPrep.voiceTargetId)} && edge.port === 'flow');
    })()`), 'M15 React Flow target drag atomically reconnects the native edge', 6000).catch(() => false))
    await clickSelector('[data-testid="btn-canvas-undo"]')
    m15ReconnectUndoOk = Boolean(await waitFor(() => evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const edges = (result?.data?.canvas || result?.data || {}).edges || [];
      return edges.some((edge) => edge.id === ${JSON.stringify(m15InteractionPrep.edgeA)}) && !edges.some((edge) => edge.id.startsWith('edge_reconnect_'));
    })()`), 'M15 undo restores the pre-reconnect endpoint', 6000).catch(() => false))

    await clickSelector('[data-testid="btn-canvas-fit"]')
    const m15TouchPoints = await evalJson(`(() => {
      const port = document.querySelector('[data-testid=${JSON.stringify(`canvas-port-out-${m15InteractionPrep.sourceB}`)}]');
      const target = document.querySelector('.react-flow__node[data-id=${JSON.stringify(m15InteractionPrep.voiceTargetId)}] .react-flow__handle.target');
      if (!port || !target) return null;
      const a = port.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      return { fromX: a.left + a.width / 2, fromY: a.top + a.height / 2, toX: b.left + b.width / 2, toY: b.top + b.height / 2 };
    })()`)
    if (m15TouchPoints) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: m15TouchPoints.fromX, y: m15TouchPoints.fromY, id: 1 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: (m15TouchPoints.fromX + m15TouchPoints.toX) / 2, y: (m15TouchPoints.fromY + m15TouchPoints.toY) / 2, id: 1 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: m15TouchPoints.toX, y: m15TouchPoints.toY, id: 1 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      m15TouchConnectOk = Boolean(await waitFor(() => evalJson(`(async () => {
        const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
        const edges = (result?.data?.canvas || result?.data || {}).edges || [];
        return edges.some((edge) => edge.fromNodeId === ${JSON.stringify(m15InteractionPrep.sourceB)} && edge.toNodeId === ${JSON.stringify(m15InteractionPrep.voiceTargetId)} && edge.port === 'flow');
      })()`), 'M15 touch pointer drag connects a target under the finger', 6000).catch(() => false))
      if (m15TouchConnectOk) await clickSelector('[data-testid="btn-canvas-undo"]')
    }
    } catch (interactionError) {
      m15FixtureReloadOk = false
      console.warn(`[M15 interaction continuation] ${interactionError instanceof Error ? interactionError.message : String(interactionError)}`)
    }
  }

  await saveWindowScreenshot('m15_react_flow_canvas.png')

  // Canvas v2.5 micro-interaction checks: pages bar, view/input menus, undo/redo buttons, style presets, pre-run review modal
  const m15PagesBarOk = await evalJson(`Boolean(document.querySelector('[data-testid="canvas-pages-bar"]'))`)
  let m15PageAdded = false
  if (m15PagesBarOk) {
    await clickSelector('[data-testid="btn-canvas-add-page"]')
    await sleep(140)
    m15PageAdded = await evalJson(`document.querySelectorAll('[data-testid^="btn-canvas-page-"]').length >= 2`)
    await clickSelector('[data-testid="btn-canvas-page-all"]')
    await sleep(140)
  }

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(160)
  const readM15ZoomPct = () => evalJson(`Number.parseInt(document.querySelector('[data-testid="btn-canvas-zoom-menu"]')?.textContent || '', 10) || 0`)
  await clickSelector('[data-testid="btn-canvas-zoom-menu"]')
  await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="canvas-zoom-menu"] [data-testid="canvas-zoom-range"]'))`), 'M15 zoom menu visible', 4000)
  await clickSelector('[data-testid="btn-canvas-zoom-125"]')
  await waitFor(async () => (await readM15ZoomPct()) === 125, 'M15 zoom preset 125%', 4000)
  const m15ZoomPreset = (await readM15ZoomPct()) === 125
  await pressKey({ key: '0', code: 'Digit0', keyCode: 48 })
  const m15ZoomReset = (await readM15ZoomPct()) === 100
  await pressKey({ key: '=', code: 'Equal', keyCode: 187, modifiers: 2 })
  const m15ZoomAfterCtrlPlus = await readM15ZoomPct()
  const m15CtrlZoomIn = m15ZoomAfterCtrlPlus > 100
  await evalJson(`document.activeElement instanceof HTMLElement && document.activeElement.blur()`)
  await pressKey({ key: '0', code: 'Digit0', keyCode: 48, modifiers: 2 })
  const m15FitAll = Boolean(await waitFor(() => evalJson(`(() => {
    const viewport = document.querySelector('.canvas-viewport');
    const zoom = Number.parseInt(document.querySelector('[data-testid="btn-canvas-zoom-menu"]')?.textContent || '', 10);
    if (!viewport || !zoom) return false;
    const vr = viewport.getBoundingClientRect();
    const nodes = Array.from(document.querySelectorAll('[data-testid="canvas-node-shot"]'));
    return nodes.length > 0 && nodes.every((node) => {
      const r = node.getBoundingClientRect();
      return r.left >= vr.left - 2 && r.top >= vr.top - 2 && r.right <= vr.right + 2 && r.bottom <= vr.bottom + 2;
    });
  })()`), 'M15 fit all in React Flow viewport', 4000).catch(() => false))

  const reportM15FitDebug = async (label) => {
    const debug = await evalJson(`(async () => {
      const result = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
      const data = result?.data || {};
      const graph = data.canvas || data;
      const viewport = document.querySelector('.canvas-viewport');
      const flowNodes = Array.from(document.querySelectorAll('[data-testid="react-flow-canvas"] .react-flow__node'));
      return {
        zoomLabel: document.querySelector('[data-testid="btn-canvas-zoom-menu"]')?.textContent || '',
        flowTransform: document.querySelector('[data-testid="react-flow-canvas"] .react-flow__viewport')?.style.transform || '',
        viewport: viewport ? { width: viewport.clientWidth, height: viewport.clientHeight } : null,
        nodes: (graph.nodes || []).map((node) => {
          const element = flowNodes.find((item) => item.getAttribute('data-id') === node.id);
          const rect = element?.getBoundingClientRect();
          return { id: node.id, x: node.x, y: node.y, width: node.width, height: node.height, renderedWidth: element?.offsetWidth || 0, renderedHeight: element?.offsetHeight || 0, bottom: rect?.bottom || 0 };
        })
      };
    })()`)
    console.warn(`[M15 ${label} debug] ${JSON.stringify(debug)}`)
  }
  if (!m15FitAll) {
    await reportM15FitDebug('fit all')
    await saveWindowScreenshot('m15_fit_all_failure.png')
  }
  await clickSelector('[data-testid="btn-canvas-help"]')
  const m15HelpPanel = await evalJson(`(() => {
    const panel = document.querySelector('[data-testid="canvas-help-panel"]');
    const bar = document.querySelector('[data-testid="canvas-bottom-bar"]');
    if (!panel || !bar || panel.querySelectorAll('section').length !== 4) return { visible: false, inViewport: false, barOverflow: -1 };
    const r = panel.getBoundingClientRect();
    return {
      visible: r.width > 200 && r.height > 160 && (panel.textContent || '').trim().length > 80,
      inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
      barOverflow: bar.scrollWidth - bar.clientWidth
    };
  })()`)
  await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
  await waitFor(() => evalJson(`!document.querySelector('[data-testid="canvas-help-panel"]')`), 'M15 help closed via Escape', 4000)
  const m15HelpClosed = await evalJson(`!document.querySelector('[data-testid="canvas-help-panel"]')`)

  await selectM15ShotNode()
  await pressKey({ key: 'F', code: 'KeyF', keyCode: 70, modifiers: 8 })
  const m15FitSelection = Boolean(await waitFor(() => evalJson(`(() => {
    const node = document.querySelector('[data-testid="canvas-node-shot"]');
    const viewport = document.querySelector('.canvas-viewport');
    if (!node || !viewport || !document.querySelector('[data-testid="canvas-floating-param-dock"]')) return false;
    const nr = node.getBoundingClientRect();
    const vr = viewport.getBoundingClientRect();
    return nr.left >= vr.left - 2 && nr.top >= vr.top - 2 && nr.right <= vr.right + 2 && nr.bottom <= vr.bottom + 2;
  })()`), 'M15 fit selection in React Flow viewport', 4000).catch(() => false))
  if (!m15FitSelection) {
    await reportM15FitDebug('fit selection')
    await saveWindowScreenshot('m15_fit_selection_failure.png')
  }
  await evalJson(`(() => {
    window.__m15SpaceEvents = [];
    window.__m15SpaceListeners = [true, false].map((capture) => {
      const listener = (event) => {
        if (event.code !== 'Space') return;
        const target = event.target;
        window.__m15SpaceEvents.push({ phase: capture ? 'capture' : 'bubble', key: event.key, code: event.code, target: target?.tagName || '', testId: target?.getAttribute?.('data-testid') || '', defaultPrevented: event.defaultPrevented });
      };
      window.addEventListener('keydown', listener, capture);
      return { listener, capture };
    });
  })()`)
  await evalJson(`document.activeElement instanceof HTMLElement && document.activeElement.blur()`)
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 })
  await waitFor(() => evalJson(`document.querySelector('.dc-react-flow')?.classList.contains('is-pan-tool') === true`), 'M15 Space pan active', 4000).catch(() => null)
  const m15SpacePan = await evalJson(`document.querySelector('.dc-react-flow')?.classList.contains('is-pan-tool') === true`)
  if (!m15SpacePan) {
    const spaceDebug = await evalJson(`({ events: window.__m15SpaceEvents || [], active: document.activeElement?.tagName || '', activeTestId: document.activeElement?.getAttribute?.('data-testid') || '', focused: document.hasFocus(), viewportClass: document.querySelector('.canvas-viewport')?.className || '', flowClass: document.querySelector('.dc-react-flow')?.className || '' })`)
    console.warn(`[M15 Space debug] ${JSON.stringify(spaceDebug)} runtimeErrors=${JSON.stringify(consoleErrors.slice(-2))} exceptions=${JSON.stringify(uncaughtExceptions.slice(-2))}`)
  }
  await evalJson(`window.dispatchEvent(new Event('blur'))`)
  await waitFor(() => evalJson(`document.querySelector('.dc-react-flow')?.classList.contains('is-pan-tool') === false`), 'M15 Space pan cleared on blur', 4000)
  const m15BlurClearsPan = await evalJson(`document.querySelector('.dc-react-flow')?.classList.contains('is-pan-tool') === false`)
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 })
  await evalJson(`(() => {
    for (const item of window.__m15SpaceListeners || []) window.removeEventListener('keydown', item.listener, item.capture);
    delete window.__m15SpaceListeners;
  })()`)

  await clickSelector('[data-testid="btn-canvas-input-mode"]')
  const m15InputModeMenu = await evalJson(`document.querySelectorAll('[data-testid="canvas-input-mode-menu"] [data-testid^="canvas-input-mode-option-"]').length === 3`)
  await clickSelector('[data-testid="canvas-input-mode-option-mouse"]')
  const m15InputModeMouse = await evalJson(`window.localStorage.getItem('directcut.canvas.inputMode') === 'mouse' && document.querySelector('[data-testid="canvas-input-mode-menu"]') === null`)
  await clickSelector('[data-testid="btn-canvas-input-mode"]')
  await clickSelector('[data-testid="canvas-input-mode-option-auto"]')
  const m15InputModeAuto = await evalJson(`window.localStorage.getItem('directcut.canvas.inputMode') === 'auto' && document.querySelector('[data-testid="canvas-input-mode-menu"]') === null`)
  await restoreBaseViewport()
  await sleep(160)

  const m15UndoRedoBtns = await evalJson(`Boolean(document.querySelector('[data-testid="btn-canvas-undo"]') && document.querySelector('[data-testid="btn-canvas-redo"]'))`)

  // Re-select first node to test style preset popover
  let m15PresetsOk = false
  if (m15InitialNode) {
    if (!await evalJson(`Boolean(document.querySelector('[data-testid="btn-canvas-dock-presets"]'))`)) {
      await selectM15ShotNode()
    }
    const hasPresetsBtn = await evalJson(`Boolean(document.querySelector('[data-testid="btn-canvas-dock-presets"]'))`)
    if (hasPresetsBtn) {
      await clickSelector('[data-testid="btn-canvas-dock-presets"]')
      await sleep(140)
      const popOpen = await evalJson(`Boolean(document.querySelector('[data-testid="canvas-dock-presets-popover"]'))`)
      if (popOpen) {
        await clickSelector('[data-testid="btn-canvas-preset-cam_wide_establishing"]')
        await sleep(120)
        const promptVal = await evalJson(`(document.querySelector('[data-testid="canvas-dock-prompt"]')?.getAttribute('data-prompt-value') || '') || ''`)
        m15PresetsOk = promptVal.toLowerCase().includes('24mm')
        // Toggle back off cleanly
        await clickSelector('[data-testid="btn-canvas-preset-cam_wide_establishing"]')
        await sleep(80)
        await clickSelector('[data-testid="btn-canvas-dock-presets"]')
      }
    }
  }

  // Open Run Review Modal & close via Escape
  await clickSelector('[data-testid="btn-canvas-run-workflow"]')
  await sleep(200)
  const m15ReviewModalOpen = await evalJson(`Boolean(document.querySelector('[data-testid="canvas-run-review-modal"]'))`)
  if (m15ReviewModalOpen) {
    const hasAutofix = await evalJson(`Boolean(document.querySelector('[data-testid="btn-run-review-autofix-all"]'))`)
    if (hasAutofix) {
      await clickSelector('[data-testid="btn-run-review-autofix-all"]')
      await sleep(120)
    }
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="canvas-run-review-modal"]')`), 'M15 review modal closed', 4000)
  }

  assertCheck(
    'M15_opentv_canvas_v2_dock_quickconnect_and_bars',
    Boolean(
      m15BottomBarOk &&
        m15SelectActive &&
        m15ReactFlowMounted &&
        m15ReactFlowEdgesVisible &&
        m15DragPersisted &&
        m15DockVisible &&
        m15DockInViewport &&
        m15MentionOpened &&
        m15MentionDisambiguated &&
        m15QuickConnectOpened &&
        m15ClipboardOk &&
        m15ClipboardUndoOk &&
        m15MultiEdgeDeleted &&
        m15MultiEdgeUndoOk &&
        m15ReconnectOk &&
        m15ReconnectUndoOk &&
        m15TouchConnectOk &&
        m15FixtureReloadOk &&
        m15PagesBarOk &&
        m15PageAdded &&
        m15ZoomPreset &&
        m15ZoomReset &&
        m15CtrlZoomIn &&
        m15FitAll &&
        m15HelpPanel?.visible &&
        m15HelpPanel?.inViewport &&
        m15HelpPanel?.barOverflow <= 2 &&
        m15HelpClosed &&
        m15FitSelection &&
        m15SpacePan &&
        m15BlurClearsPan &&
        m15InputModeMenu &&
        m15InputModeMouse &&
        m15InputModeAuto &&
        m15UndoRedoBtns &&
        m15PresetsOk &&
        m15ReviewModalOpen
    ),
    `bottomBar=${m15BottomBarOk} selTool=${m15SelectActive} reactFlow=${m15ReactFlowMounted} flowEdges=${JSON.stringify(m15ReactFlowAudit)} dragPersisted=${m15DragPersisted} dock=${m15DockVisible}(inVp=${m15DockInViewport}) mention=${m15MentionOpened}/${m15MentionDisambiguated} quickConnect=${m15QuickConnectOpened} clipboard=${m15ClipboardOk}/${m15ClipboardUndoOk} multiEdges=${JSON.stringify(m15SelectedEdges || [])}/${m15MultiEdgeDeleted}/${m15MultiEdgeUndoOk} reconnect=${m15ReconnectOk}/${m15ReconnectUndoOk} touch=${m15TouchConnectOk} pages=${m15PagesBarOk}/${m15PageAdded} zoom125=${m15ZoomPreset} reset100=${m15ZoomReset} ctrlPlus=${m15CtrlZoomIn}(${m15ZoomAfterCtrlPlus}) fitAll=${m15FitAll} help=${JSON.stringify(m15HelpPanel)} helpClosed=${m15HelpClosed} fitSelection=${m15FitSelection} spacePan=${m15SpacePan} blurClear=${m15BlurClearsPan} inputMenu=${m15InputModeMenu} mouse=${m15InputModeMouse} auto=${m15InputModeAuto} undoRedo=${m15UndoRedoBtns} presets=${m15PresetsOk} reviewModal=${m15ReviewModalOpen}`
  )

  // M16: v2.1.0 Providers sub-tab, 24 templates + Agent-Remix premise, and Series Bible modal
  let m16ProvidersOk = false
  let m16TemplatesCount = 0
  let m16SyncFeedBtn = false
  let m16RemixInput = false
  let m16BibleModalOk = false
  try {
    // Open Settings -> Tela AI Engine -> Providers sub-tab
    await clickSelector('[data-testid="top-bar-settings"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="settings-tab-tela"]'))`), 'M16 settings open', 5000)
    await clickSelector('[data-testid="settings-tab-tela"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tela-subtab-providers"]'))`), 'M16 providers subtab', 5000)
    await clickSelector('[data-testid="tela-subtab-providers"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="tela-providers-panel"]') && document.querySelector('[data-testid="btn-provider-save"]'))`), 'M16 providers panel', 4000)
    m16ProvidersOk = await evalJson(`Boolean(document.querySelector('[data-testid="tela-providers-panel"]') && document.querySelector('[data-testid="btn-provider-save"]'))`)
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="settings-tab-general"]')`), 'M16 settings closed', 4000)

    // Switch to Start stage (mode-home) -> verify >= 24 template cards, Sync Feed button & Agent-Remix premise input
    await clickSelector('[data-testid="stage-start"]')
    await sleep(160)
    const needHomeSub = await evalJson(`Boolean(document.querySelector('[data-testid="mode-home"]:not(.active)'))`)
    if (needHomeSub) {
      await clickSelector('[data-testid="mode-home"]')
      await sleep(160)
    }
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="home-template-grid"]'))`), 'M16 home template grid', 5000)
    m16TemplatesCount = await evalJson(`document.querySelectorAll('[data-testid="home-template-grid"] > article').length`)
    m16SyncFeedBtn = await evalJson(`Boolean(document.querySelector('[data-testid="btn-home-sync-feed"]'))`)
    const hasNewTplCard = await evalJson(`Boolean(document.querySelector('[data-testid="btn-open-template-detail-tpl_ecommerce_ugc_15s_9x16"]'))`)
    if (hasNewTplCard) {
      await clickSelector('[data-testid="btn-open-template-detail-tpl_ecommerce_ugc_15s_9x16"]')
      await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="input-template-remix-premise"]'))`), 'M16 remix input', 4000)
      m16RemixInput = await evalJson(`Boolean(document.querySelector('[data-testid="input-template-remix-premise"]'))`)
      await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
      await waitFor(() => evalJson(`!document.querySelector('[data-testid="modal-template-detail"]')`), 'M16 template modal closed', 4000)
    }

    // Switch to Assets stage (mode-assets -> reference) -> open Series Bible modal
    await clickSelector('[data-testid="stage-assets"]')
    await sleep(160)
    const needAssetsSub = await evalJson(`Boolean(document.querySelector('[data-testid="mode-assets"]:not(.active)'))`)
    if (needAssetsSub) {
      await clickSelector('[data-testid="mode-assets"]')
      await sleep(160)
    }
    const needRefFilter = await evalJson(`Boolean(document.querySelector('[data-testid="assets-filter-reference"]:not(.active)'))`)
    if (needRefFilter) {
      await clickSelector('[data-testid="assets-filter-reference"]')
      await sleep(160)
    }
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="btn-open-series-bible"]'))`), 'M16 series bible button', 5000)
    await clickSelector('[data-testid="btn-open-series-bible"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="modal-series-bible"]'))`), 'M16 series bible modal', 4000)
    m16BibleModalOk = await evalJson(`Boolean(document.querySelector('[data-testid="modal-series-bible"]') && document.querySelector('[data-testid="btn-bible-promote-current"]'))`)
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="modal-series-bible"]')`), 'M16 series bible modal closed', 4000)
  } catch (err) {
    console.warn('[M16 warning]', err instanceof Error ? err.message : String(err))
  }
  assertCheck(
    'M16_v21_providers_series_bible_and_template_remix',
    Boolean(m16ProvidersOk && m16TemplatesCount >= 24 && m16SyncFeedBtn && m16RemixInput && m16BibleModalOk),
    `providers=${m16ProvidersOk} tplCount=${m16TemplatesCount} syncFeed=${m16SyncFeedBtn} remixInput=${m16RemixInput} bibleModal=${m16BibleModalOk}`
  )

  // M17: v2.2.0 Multi-Agent Crew Drawer, Draft Race Desks, 3-Tab Diff & Director Annotate Overlay
  let m17DrawerOpen = false
  let m17DeskCount = 0
  let m17TabsOk = false
  let m17CompareOk = false
  let m17NoteBadge = false
  try {
    await clickSelector('[data-testid="statusbar-byoa"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="drawer-byoa"]'))`), 'M17 crew drawer open', 5000)
    m17DrawerOpen = true
    await clickSelector('[data-testid="btn-crew-spawn-editor"]')
    await sleep(220)
    await clickSelector('[data-testid="btn-crew-spawn-race"]')
    await sleep(220)
    m17DeskCount = await evalJson(`document.querySelectorAll('[data-testid^="crew-desk-item-"]').length`)

    await clickSelector('[data-testid="crew-tab-diff"]')
    await sleep(100)
    const diffVis = await evalJson(`Boolean(document.querySelector('[data-testid="crew-panel-diff"]'))`)
    await clickSelector('[data-testid="btn-crew-compare-drafts"]')
    await sleep(200)
    m17CompareOk = await evalJson(`Boolean(document.querySelector('[data-testid="crew-panel-diff"]'))`)
    await clickSelector('[data-testid="crew-tab-logs"]')
    await sleep(100)
    const logsVis = await evalJson(`Boolean(document.querySelector('[data-testid="crew-panel-logs"]'))`)
    await clickSelector('[data-testid="crew-tab-chat"]')
    await sleep(100)
    const chatVis = await evalJson(`Boolean(document.querySelector('[data-testid="crew-panel-chat"]'))`)
    m17TabsOk = Boolean(diffVis && logsVis && chatVis)

    await clickSelector('[data-testid="btn-open-director-annotate"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="modal-director-annotate"]'))`), 'M17 annotate modal open', 4000)
    await evalJson(`(() => {
      const el = document.querySelector('[data-testid="input-director-note-comment"]');
      if (!el) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(el, 'Test director feedback note');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await sleep(80)
    await clickSelector('[data-testid="btn-director-note-save"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="btn-crew-dispatch-notes"]'))`), 'M17 dispatch notes badge', 4000)
    m17NoteBadge = true

    // Clean up spawned desks & close drawer
    for (let i = 0; i < 3; i++) {
      const hasClose = await evalJson(`Boolean(document.querySelector('[data-testid="btn-crew-close-desk"]'))`)
      if (!hasClose) break
      await clickSelector('[data-testid="btn-crew-close-desk"]')
      await sleep(140)
    }
    await clickSelector('[data-testid="btn-close-byoa"]')
    await sleep(150)
  } catch (err) {
    console.warn('[M17 warning]', err instanceof Error ? err.message : String(err))
  } finally {
    await evalJson(`(() => {
      if (document.querySelector('[data-testid="modal-director-annotate"]')) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      }
      const closeBtn = document.querySelector('[data-testid="btn-close-byoa"]');
      if (closeBtn instanceof HTMLElement) closeBtn.click();
    })()`).catch(() => {})
    await sleep(120)
  }
  assertCheck(
    'M17_v22_agent_crew_desks_annotate_and_draft_compare',
    Boolean(m17DrawerOpen && m17DeskCount >= 2 && m17TabsOk && m17CompareOk && m17NoteBadge),
    `drawer=${m17DrawerOpen} desks=${m17DeskCount} tabs=${m17TabsOk} compare=${m17CompareOk} noteBadge=${m17NoteBadge}`
  )

  // M18: v2.3.0 Timeline Generative Modal (AI Extend / Retake-Dub context menu, ETA badge, Dry-Run plan)
  let m18MenuOk = false
  let m18ModalOpen = false
  let m18ControlsOk = false
  let m18DialogueToggleOk = false
  let m18RunFeedbackOk = false
  let m18ScreenshotPath = ''
  try {
    await clickSelector('[data-testid="stage-edit"]')
    await sleep(200)
    const hasTlModeBtn = await evalJson(`Boolean(document.querySelector('[data-testid="mode-edit-timeline"]'))`)
    if (hasTlModeBtn) {
      await clickSelector('[data-testid="mode-edit-timeline"]')
      await sleep(180)
    }

    // Ensure at least one real video clip exists on V1 before right-click probe
    await evalJson(`(async () => {
      try {
        const pr = await window.directStudio.callTool('get_project', {});
        const hasVid = (pr?.data?.clips || []).some(c => c && c.kind === 'video');
        if (hasVid) return { seeded: false, reason: 'already_has_video' };
        await window.directStudio.callTool('load_demo_media', {});
        const lm = await window.directStudio.callTool('list_media', {});
        const arr = Array.isArray(lm?.data) ? lm.data : (lm?.data?.media || []);
        const vid = arr.find(m => m && m.kind === 'video');
        if (!vid) return { seeded: false, reason: 'no_demo_video' };
        await window.directStudio.callTool('add_clip', { asset_id: vid.id, track: 'V1', start: 0, duration: 4.0 });
        return { seeded: true, assetId: vid.id };
      } catch (e) { return { seeded: false, err: String(e) }; }
    })()`)
    await sleep(450)

    const tlRect = await waitFor(() => getRect('[data-testid="timeline-canvas-wrap"]'), 'M18 timeline-canvas-wrap', 6000)

    // Probe video clip right-click context menu on timeline canvas using layout-aware coordinates
    // (RULER_H=36, optional CAPTION_ROW_H=30, DEFAULT_ROW_H=56, tracks ordered Vn..V1, A1..An)
    const probeOffsetsX = [36, 80, 150, 240]
    const probeOffsetsY = [
      36 + 56 + 28,      // V1 when V2+V1, no caption row (y=120)
      36 + 28,           // V1 when single video track, no caption row (y=64)
      36 + 30 + 56 + 28, // V1 when V2+V1 + caption row (y=150)
      36 + 30 + 28,      // V1 when single video track + caption row (y=94)
      36 + 56 * 2 + 28   // V1 when V3+V2+V1 (y=176)
    ]
    let lastCtxItems = []
    let foundCtx = false
    for (const dy of probeOffsetsY) {
      if (foundCtx || dy >= tlRect.height - 8) continue
      for (const dx of probeOffsetsX) {
        if (dx >= tlRect.width - 8) continue
        const cx = tlRect.x + dx
        const cy = tlRect.y + dy
        await rightClickAt(cx, cy)
        await sleep(110)
        const ctxCheck = await evalJson(`(() => {
          const items = Array.from(document.querySelectorAll('.ctx-menu .ctx-item')).map(el => (el.textContent || '').trim());
          const hasExt = items.some(t => /Extend Clip|尾帧续拍延长/i.test(t));
          const hasRet = items.some(t => /Retake\\s*\\/\\s*Dub|重拍\\s*\\/\\s*配音对嘴/i.test(t));
          return { open: items.length > 0, hasExt, hasRet, items };
        })()`)
        if (ctxCheck && ctxCheck.open) lastCtxItems = ctxCheck.items || []
        if (ctxCheck && ctxCheck.hasExt && ctxCheck.hasRet) {
          m18MenuOk = true
          foundCtx = true
          break
        }
        if (ctxCheck && ctxCheck.open) {
          await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
          await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
          await sleep(60)
        }
      }
    }
    if (!m18MenuOk) {
      const clipSummary = await evalJson(`(async () => {
        try {
          const r = await window.directStudio.callTool('get_project', {});
          const clips = (r?.data?.clips || []).map(c => ({ id: c.id, kind: c.kind, track: c.trackID, start: c.start, dur: c.duration }));
          return { ok: r?.ok, clips };
        } catch (e) { return { err: String(e) }; }
      })()`)
      console.warn('[M18 probe miss]', JSON.stringify({ tlRect, lastCtxItems, clipSummary }))
    }

    if (m18MenuOk) {
      const clickedExt = await evalJson(`(() => {
        const btn = Array.from(document.querySelectorAll('.ctx-menu .ctx-item')).find(el => /Extend Clip|尾帧续拍延长/i.test(el.textContent || ''));
        if (!btn) return false;
        btn.click();
        return true;
      })()`)
      if (clickedExt) {
        await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="modal-timeline-generative"]'))`), 'M18 modal-timeline-generative open', 5000)
        m18ModalOpen = true
        await sleep(250)

        const controls = await evalJson(`({
          actionSel: Boolean(document.querySelector('[data-testid="select-v23-gen-action"]')),
          etaBadge: Boolean(document.querySelector('[data-testid="badge-v23-eta"]')),
          promptInput: Boolean(document.querySelector('[data-testid="input-v23-gen-prompt"]')),
          dryRunToggle: Boolean(document.querySelector('[data-testid="toggle-v23-gen-dry-run"]')),
          runBtn: Boolean(document.querySelector('[data-testid="btn-v23-gen-run"]')),
          applyBtn: Boolean(document.querySelector('[data-testid="btn-v23-apply-take"]'))
        })`)
        m18ControlsOk = Boolean(
          controls.actionSel &&
            controls.etaBadge &&
            controls.promptInput &&
            controls.dryRunToggle &&
            controls.runBtn &&
            controls.applyBtn
        )

        // Switch action to dub_or_retake and verify dialogue textarea appears
        await evalJson(`(() => {
          const sel = document.querySelector('[data-testid="select-v23-gen-action"]');
          if (!sel) return;
          const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
          setter.call(sel, 'dub_or_retake');
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        })()`)
        await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="input-v23-gen-dialogue"]'))`), 'M18 dialogue input visible', 3000)
        m18DialogueToggleOk = true

        // Fill prompt, dialogue & enable dry-run before submitting
        await evalJson(`(() => {
          const setVal = (sel, proto, val) => {
            const el = document.querySelector(sel);
            if (!el) return;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
            setter.call(el, val);
            el.dispatchEvent(new Event('input', { bubbles: true }));
          };
          setVal('[data-testid="input-v23-gen-prompt"]', HTMLTextAreaElement.prototype, 'Warm sunlit medium close-up, steady breathing and crisp lip articulation.');
          setVal('[data-testid="input-v23-gen-dialogue"]', HTMLTextAreaElement.prototype, 'We lock the scene and roll into the morning take.');
          const dr = document.querySelector('[data-testid="toggle-v23-gen-dry-run"]');
          if (dr && !dr.checked) dr.click();
        })()`)
        await sleep(160)

        // Save full-window screenshot of open TimelineGenerativeModal when requested
        const targetShot = process.env.DIRECTCUT_V23_SCREENSHOT_PATH || (SAVE_SCREENSHOTS_DIR ? join(SAVE_SCREENSHOTS_DIR, 'v23_timeline_generative_modal.png') : '')
        if (targetShot) {
          mkdirSync(dirname(targetShot), { recursive: true })
          const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 30000)
          if (shot?.data) {
            writeFileSync(targetShot, Buffer.from(shot.data, 'base64'))
            m18ScreenshotPath = targetShot
          }
        }

        // Execute dry-run plan and verify apply button enabled or clean alert/failure card rendered
        await clickSelector('[data-testid="btn-v23-gen-run"]')
        await waitFor(() => evalJson(`(() => {
          const modal = document.querySelector('[data-testid="modal-timeline-generative"]');
          if (!modal) return false;
          const applyBtn = modal.querySelector('[data-testid="btn-v23-apply-take"]');
          const hasAlert = Boolean(modal.querySelector('[role="alert"]'));
          const hasOkBanner = Boolean(modal.querySelector('[data-testid="select-v23-gen-take"]')) || /shot|op|plan|planned|已规划|镜头/i.test(modal.textContent || '');
          const applyEnabled = Boolean(applyBtn && !applyBtn.disabled);
          return applyEnabled || hasAlert || hasOkBanner;
        })()`), 'M18 dry-run feedback', 8000)
        m18RunFeedbackOk = true

        // Close modal via Esc
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        await waitFor(() => evalJson(`!document.querySelector('[data-testid="modal-timeline-generative"]')`), 'M18 modal closed', 4000)
      }
    }
  } catch (err) {
    console.warn('[M18 warning]', err instanceof Error ? err.message : String(err))
  }
  assertCheck(
    'M18_v23_timeline_generative_spend_eta_and_failure_card',
    Boolean(m18MenuOk && m18ModalOpen && m18ControlsOk && m18DialogueToggleOk && m18RunFeedbackOk),
    `menu=${m18MenuOk} modal=${m18ModalOpen} controls=${m18ControlsOk} dialogue=${m18DialogueToggleOk} feedback=${m18RunFeedbackOk}${m18ScreenshotPath ? ` shot=${m18ScreenshotPath}` : ''}`
  )

  // =========================================================================
  // 21b. M19: v2.4.0 Finale Suite (Website Sizzle, 2D Blocking & Coverage,
  //           Overnight Hunt & Dailies, Color Auto-Match/As-Shot, FCP7/EDL/ZIP)
  // =========================================================================
  let m19SizzleOk = false
  let m19Blocking2dOk = false
  let m19OvernightOk = false
  let m19ColorMatchOk = false
  let m19InterchangeOk = false
  let m19OverflowOk = true
  let m19Detail = ''
  try {
    // Resize explicitly to 1280x800 to assert zero horizontal overflow on v2.4 controls
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    }).catch(() => {})
    await sleep(150)

    const checkOverflow = async (label) => {
      const ov = await evalJson(`({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })`)
      if (ov && ov.sw > ov.cw + 2) {
        m19OverflowOk = false
        m19Detail += ` overflow@${label}(${ov.sw}>${ov.cw})`
      }
    }

    // (1) Start stage -> Website Sizzle Modal (two-step plan + close)
    await clickSelector('[data-testid="stage-start"]')
    await clickSelector('[data-testid="home-advanced-creation"] > summary')
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="home-advanced-creation"]')?.open)`),
      'M19 advanced creation expanded',
      4000
    )
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="btn-v24-open-website-sizzle"]'))`), 'M19 sizzle button', 6000)
    await clickSelector('[data-testid="btn-v24-open-website-sizzle"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="modal-v24-website-sizzle"]'))`), 'M19 sizzle modal open', 5000)
    await evalJson(`(() => {
      const setVal = (sel, proto, val) => {
        const el = document.querySelector(sel);
        if (!el) return;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setVal('[data-testid="input-v24-sizzle-claims"]', HTMLTextAreaElement.prototype, 'Aurora Studio Pro\\nReal-time 4K60 WGSL compositing\\nOffline-first local archive');
      setVal('[data-testid="input-v24-sizzle-color"]', HTMLInputElement.prototype, '#2563EB');
    })()`)
    const szStep1 = await evalJson(`({
      hasPlanBtn: Boolean(document.querySelector('[data-testid="btn-v24-sizzle-plan"]')),
      hasColor: Boolean(document.querySelector('[data-testid="input-v24-sizzle-color"]')),
      hasClose: Boolean(document.querySelector('[data-testid="btn-v24-sizzle-close"]'))
    })`)
    await clickSelector('[data-testid="btn-v24-sizzle-plan"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="btn-v24-sizzle-assemble"]'))`), 'M19 sizzle step 2 assemble', 6000)
    const szStep2 = await evalJson(`({
      hasAssembleBtn: Boolean(document.querySelector('[data-testid="btn-v24-sizzle-assemble"]')),
      hasAct1: Boolean(document.querySelector('[data-testid="row-v24-sizzle-act-1"]'))
    })`)
    m19SizzleOk = Boolean(szStep1?.hasPlanBtn && szStep1?.hasColor && szStep1?.hasClose && szStep2?.hasAssembleBtn && szStep2?.hasAct1)
    if (!m19SizzleOk) {
      m19Detail += ` sz1=${JSON.stringify(szStep1)} sz2=${JSON.stringify(szStep2)}`
    }
    await checkOverflow('sizzle')
    await clickSelector('[data-testid="btn-v24-sizzle-close"]')
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="modal-v24-website-sizzle"]')`), 'M19 sizzle modal closed', 4000)

    // (2) Compose -> 3D Previz -> Toggle 2D Blocking Panel -> Select Coverage Plan
    await clickSelector('[data-testid="stage-compose"]')
    await sleep(220)
    const hasDir3dTab = await evalJson(`Boolean(document.querySelector('[data-testid="mode-director3d"]'))`)
    if (hasDir3dTab) {
      await clickSelector('[data-testid="mode-director3d"]')
      await sleep(250)
    }
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="btn-v24-toggle-blocking-2d"]'))`), 'M19 blocking 2d toggle', 6000)
    await clickSelector('[data-testid="btn-v24-toggle-blocking-2d"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="panel-v24-blocking-2d"]'))`), 'M19 blocking 2d panel', 5000)
    const covInfo = await evalJson(`(() => {
      const panel = document.querySelector('[data-testid="panel-v24-blocking-2d"]');
      const floor = Boolean(document.querySelector('[data-testid="canvas-v24-floor-8m"]'));
      const sel = document.querySelector('[data-testid="select-v24-coverage-plan"]');
      const opts = sel ? sel.querySelectorAll('option').length : 0;
      if (sel && opts > 1) {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(sel, sel.options[1].value);
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const applyBtn = Boolean(document.querySelector('[data-testid="btn-v24-apply-coverage"]'));
      const syncBtn = Boolean(document.querySelector('[data-testid="btn-v24-sync-stage3d"]'));
      return { panel: Boolean(panel), floor, opts, applyBtn, syncBtn };
    })()`)
    m19Blocking2dOk = Boolean(covInfo?.panel && covInfo?.floor && covInfo?.opts >= 12 && covInfo?.applyBtn && covInfo?.syncBtn)
    await checkOverflow('blocking2d')

    // (3) Produce -> Overnight Hunt Modal -> Prevent Sleep toggle + Dailies view
    await openProduceStage()
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="btn-v24-open-overnight-hunt"]'))`), 'M19 overnight btn', 6000)
    await clickSelector('[data-testid="btn-v24-open-overnight-hunt"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="modal-v24-overnight-hunt"]'))`), 'M19 overnight modal', 5000)
    const ovInfo = await evalJson(`(() => {
      const slider = document.querySelector('[data-testid="slider-v24-overnight-variants"]');
      const toggle = document.querySelector('[data-testid="toggle-v24-prevent-sleep"]');
      const startBtn = Boolean(document.querySelector('[data-testid="btn-v24-overnight-start"]'));
      const dailiesBtn = document.querySelector('[data-testid="btn-v24-overnight-dailies"]');
      const applyBtn = Boolean(document.querySelector('[data-testid="btn-v24-overnight-apply-winners"]'));
      let toggled = false;
      if (toggle) {
        const before = toggle.checked;
        toggle.click();
        toggled = toggle.checked !== before;
      }
      if (dailiesBtn) dailiesBtn.click();
      return { slider: Boolean(slider), toggle: Boolean(toggle), toggled, startBtn, dailiesBtn: Boolean(dailiesBtn), applyBtn };
    })()`)
    await sleep(250)
    m19OvernightOk = Boolean(ovInfo?.slider && ovInfo?.toggle && ovInfo?.startBtn && ovInfo?.dailiesBtn && ovInfo?.applyBtn)
    await checkOverflow('overnight')
    await clickSelector('[data-testid="btn-v24-overnight-close"]')
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="modal-v24-overnight-hunt"]')`), 'M19 overnight closed', 4000)

    // (4) Edit -> Inspector Color Grade -> Auto Match & Matched/As shot buttons
    await clickSelector('[data-testid="stage-edit"]')
    await sleep(250)
    const hasTlModeBtn2 = await evalJson(`Boolean(document.querySelector('[data-testid="mode-edit-timeline"]'))`)
    if (hasTlModeBtn2) {
      await clickSelector('[data-testid="mode-edit-timeline"]')
      await sleep(180)
    }
    // Ensure a clip is selected so InspectorColorGradeSection mounts
    await evalJson(`(async () => {
      try {
        const pr = await window.directStudio.callTool('get_project', {});
        let clips = pr?.data?.clips || [];
        if (!clips.some(c => c && c.kind === 'video')) {
          await window.directStudio.callTool('load_demo_media', {});
          const lm = await window.directStudio.callTool('list_media', {});
          const arr = Array.isArray(lm?.data) ? lm.data : (lm?.data?.media || []);
          const vid = arr.find(m => m && m.kind === 'video');
          if (vid) await window.directStudio.callTool('add_clip', { asset_id: vid.id, track: 'V1', start: 0, duration: 4.0 });
          const pr2 = await window.directStudio.callTool('get_project', {});
          clips = pr2?.data?.clips || [];
        }
        const firstVid = clips.find(c => c && c.kind === 'video');
        if (firstVid) {
          await window.directStudio.callTool('set_ui_state', { selected_clip_id: firstVid.id });
        }
      } catch {}
    })()`)
    await sleep(300)
    const hasAdjustTab = await evalJson(`Boolean(document.querySelector('[data-testid="inspector-tab-adjust"]'))`)
    if (hasAdjustTab) {
      await clickSelector('[data-testid="inspector-tab-adjust"]')
      await sleep(250)
    }
    const colorBtns = await evalJson(`({
      autoMatch: Boolean(document.querySelector('[data-testid="btn-v24-auto-match-color"]')),
      toggleAsShot: Boolean(document.querySelector('[data-testid="btn-v24-toggle-as-shot"]'))
    })`)
    m19ColorMatchOk = Boolean(colorBtns?.autoMatch && colorBtns?.toggleAsShot)
    if (!m19ColorMatchOk) {
      m19Detail += ` adjustTab=${hasAdjustTab} autoMatch=${colorBtns?.autoMatch} toggle=${colorBtns?.toggleAsShot}`
    }
    await checkOverflow('color')

    // (5) Deliver -> Export format dropdown contains fcp7_xml / edl / interchange_zip
    await clickSelector('[data-testid="stage-deliver"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="export-modal"]'))`), 'M19 deliver export view', 6000)
    const expOpts = await evalJson(`({
      fcp7: Boolean(document.querySelector('[data-testid="export-fmt-fcp7"]')),
      edl: Boolean(document.querySelector('[data-testid="export-fmt-edl"]')),
      zip: Boolean(document.querySelector('[data-testid="export-fmt-interchange-zip"]'))
    })`)
    m19InterchangeOk = Boolean(expOpts?.fcp7 && expOpts?.edl && expOpts?.zip)
    await checkOverflow('deliver')

    // Clear device metrics override to restore clean state
    await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {})
  } catch (err) {
    m19Detail += ` err=${err instanceof Error ? err.message : String(err)}`
    console.warn('[M19 warning]', err instanceof Error ? err.message : String(err))
  }
  assertCheck(
    'M19_v24_2d_blocking_sizzle_overnight_and_interchange',
    Boolean(m19SizzleOk && m19Blocking2dOk && m19OvernightOk && m19ColorMatchOk && m19InterchangeOk && m19OverflowOk),
    `sizzle=${m19SizzleOk} blocking2d=${m19Blocking2dOk} overnight=${m19OvernightOk} colorMatch=${m19ColorMatchOk} interchange=${m19InterchangeOk} noOverflow=${m19OverflowOk}${m19Detail}`
  )

  // =========================================================================
  // 21b. M20 — v2.4.0 YuE2 Music Studio (Style/ABC/Stems/Karaoke/Inspector/Settings)
  // =========================================================================
  let m20StyleOk = false
  let m20PresetsOk = false
  let m20AbcOk = false
  let m20TabsOk = false
  let m20NoOverflowOk = false
  let m20InspectorOk = false
  let m20SettingsCardOk = false
  let m20Detail = ''
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    })
    await dismissAnyTelaWizard()

    // (1) Dedicated Music stage (Ctrl+7 / stage-music) -> view-music-studio visible (zero Tela gate)
    await clickSelector('[data-testid="stage-music"]')
    await waitFor(() => getRect('[data-testid="view-music-studio"]'), 'M20 view-music-studio visible', 8000)
    await sleep(250)

    // (1.5) Expand Composer Popover & assert five-tier engine preset bar, ace_flash loop_depth default=3, and isolated badge settled
    await clickSelector('[data-testid="music-popover-toggle-btn"]')
    const presetBarVis = await waitFor(
      () =>
        evalJson(`Boolean(
          document.querySelector('[data-testid="music-engine-preset-bar"]') &&
          document.querySelector('[data-testid="music-preset-combo"]') &&
          document.querySelector('[data-testid="music-preset-ace-flash"]') &&
          document.querySelector('[data-testid="music-preset-yue2"]') &&
          document.querySelector('[data-testid="music-preset-minimax"]') &&
          document.querySelector('[data-testid="music-preset-acestep"]')
        )`),
      'M20 engine preset bar visible',
      6000
    )
    const badgeStable = await waitFor(
      () =>
        evalJson(`(() => {
          const txt = (document.querySelector('[data-testid="music-status-badge"]')?.textContent || '').trim();
          return txt && !/探测中|Checking/i.test(txt) ? txt : null;
        })()`),
      'M20 isolated status badge settled',
      6000
    )
    await clickSelector('[data-testid="music-preset-ace-flash"]')
    await clickSelector('[data-testid="music-advanced-toggle-btn"]')
    const depthVal = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="music-loop-depth-select"]')?.value || null`),
      'M20 ace_flash loop depth select visible',
      5000
    )
    await clickSelector('[data-testid="music-preset-combo"]')
    m20PresetsOk = Boolean(presetBarVis && badgeStable && depthVal === '3')
    if (!m20PresetsOk) m20Detail += ` presets(bar=${Boolean(presetBarVis)},badge=${badgeStable},depth=${depthVal})`

    // (2) Instrumental mode toggle + style inspiration preset chips in Popover
    await clickSelector('[data-testid="music-mode-instrumental"]')
    await clickSelector('[data-testid="music-insp-campus-pop"]')
    const styleApplied = await waitFor(
      () =>
        evalJson(`(() => {
          const inp = document.querySelector('[data-testid="music-style-prompt-input"]');
          return inp && String(inp.value || '').trim().length > 8 ? inp.value : null;
        })()`),
      'M20 style inspiration applied to dock input',
      6000
    )
    m20StyleOk = Boolean(styleApplied)
    await clickSelector('[data-testid="music-popover-close-btn"]')

    // (3) Slide-over Post Drawer -> Score & ABC tab: native two-voice ABC -> inspect -> instrumentalize
    await clickSelector('[data-testid="music-top-score-btn"]')
    await waitFor(() => getRect('[data-testid="music-abc-editor"]'), 'M20 abc editor visible', 6000)
    const sampleNativeAbc =
      'X:1\nT:\nM:4/4\nL:1/32\nQ:1/4=96\n' +
      'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"\n' +
      'V: Ins clef=treble name="Ins Melody" snm="Inst."\n' +
      'K:C\n% verse\nV: Vocal\n"C"C8D8E8G8|"F"F8E8D8z8|\nV: Ins\nz32|z32|\n'
    await evalJson(`(() => {
      const ta = document.querySelector('[data-testid="music-abc-editor"]');
      if (!ta) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
      if (setter) setter.call(ta, ${JSON.stringify(sampleNativeAbc)});
      else ta.value = ${JSON.stringify(sampleNativeAbc)};
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`)
    await clickSelector('[data-testid="music-abc-inspect-btn"]')
    const metricsOk = await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="music-abc-metrics"]'))`),
      'M20 abc metrics rendered',
      8000
    )
    const beforeInstAbc = await evalJson(`(document.querySelector('[data-testid="music-abc-editor"]')?.value || '')`)
    await clickSelector('[data-testid="music-abc-instrumentalize-btn"]')
    const instMoved = await waitFor(
      () =>
        evalJson(`(() => {
          const val = document.querySelector('[data-testid="music-abc-editor"]')?.value || '';
          const changed = val !== ${JSON.stringify(beforeInstAbc)} && val.includes('V: Ins');
          return changed ? true : null;
        })()`),
      'M20 abc instrumentalize updated editor',
      8000
    )
    m20AbcOk = Boolean(metricsOk && instMoved)

    // (4) Switch Stems & Karaoke/MV drawer tabs (including CJK hint) + 1280x800 zero horizontal overflow
    await clickSelector('[data-testid="music-tab-stems"]')
    const stemsVis = await waitFor(
      () =>
        evalJson(`Boolean(
          document.querySelector('[data-testid="music-stems-bsroformer-btn"]') &&
          document.querySelector('[data-testid="music-stems-6stems-btn"]')
        )`),
      'M20 stems tab visible',
      6000
    )
    await clickSelector('[data-testid="music-tab-karaoke"]')
    const karaokeVis = await waitFor(
      () =>
        evalJson(`Boolean(
          document.querySelector('[data-testid="music-karaoke-cjk-hint"]') &&
          document.querySelector('[data-testid="music-karaoke-engine-select"]') &&
          document.querySelector('[data-testid="music-karaoke-vad-toggle"]') &&
          document.querySelector('[data-testid="music-karaoke-qwen-status"]') &&
          document.querySelector('[data-testid="music-karaoke-align-btn"]')
        )`),
      'M20 karaoke tab and CJK hint visible',
      6000
    )
    await clickSelector('[data-testid="music-drawer-close-btn"]')
    await sleep(160)
    const overflowMetrics = await evalJson(`(() => {
      const root = document.querySelector('[data-testid="view-music-studio"]');
      if (!root) return { ok: false, docOv: -1, rootOv: -1 };
      const docOv = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const rootOv = root.scrollWidth - root.clientWidth;
      return { ok: docOv <= 2 && rootOv <= 2, docOv, rootOv };
    })()`)
    m20TabsOk = Boolean(stemsVis && karaokeVis)
    m20NoOverflowOk = Boolean(overflowMetrics?.ok)
    if (!m20NoOverflowOk) {
      m20Detail += ` overflow(doc=${overflowMetrics?.docOv},root=${overflowMetrics?.rootOv})`
    }

    await saveWindowScreenshot('ui_m20_music_studio.png')

    // (5) Edit stage -> Audio inspector stem engine dropdown includes bsroformer & htdemucs_6stems
    await clickSelector('[data-testid="stage-edit"]')
    await sleep(250)
    const hasTlModeBtnM20 = await evalJson(`Boolean(document.querySelector('[data-testid="mode-edit-timeline"]'))`)
    if (hasTlModeBtnM20) {
      await clickSelector('[data-testid="mode-edit-timeline"]')
      await sleep(180)
    }
    await evalJson(`(async () => {
      try {
        const pr = await window.directStudio.callTool('get_project', {});
        let clips = pr?.data?.clips || [];
        if (!clips.some(c => c && (c.kind === 'video' || c.kind === 'audio'))) {
          await window.directStudio.callTool('load_demo_media', {});
          const lm = await window.directStudio.callTool('list_media', {});
          const arr = Array.isArray(lm?.data) ? lm.data : (lm?.data?.media || []);
          const vid = arr.find(m => m && (m.kind === 'video' || m.kind === 'audio'));
          if (vid) await window.directStudio.callTool('add_clip', { asset_id: vid.id, track: vid.kind === 'audio' ? 'A1' : 'V1', start: 0, duration: 4.0 });
          const pr2 = await window.directStudio.callTool('get_project', {});
          clips = pr2?.data?.clips || [];
        }
        const firstClip = clips.find(c => c && (c.kind === 'video' || c.kind === 'audio'));
        if (firstClip) {
          await window.directStudio.callTool('set_ui_state', { selected_clip_id: firstClip.id });
        }
      } catch {}
    })()`)
    await sleep(250)
    const hasAudioTab = await evalJson(`Boolean(document.querySelector('[data-testid="inspector-tab-audio"]'))`)
    if (hasAudioTab) {
      await clickSelector('[data-testid="inspector-tab-audio"]')
      await sleep(250)
    }
    const stemOpts = await waitFor(
      () =>
        evalJson(`(() => {
          const sel = document.querySelector('[data-testid="stem-engine-select"]');
          if (!sel) return null;
          const vals = Array.from(sel.options || []).map(o => o.value);
          return vals.includes('bsroformer') && vals.includes('htdemucs_6stems') ? vals : null;
        })()`),
      'M20 inspector stem-engine-select options',
      8000
    )
    m20InspectorOk = Boolean(stemOpts)
    if (!m20InspectorOk) m20Detail += ` audioTab=${hasAudioTab}`

    // (6) Settings -> Tela -> tela-subtab-storage -> tela-yue2-bridge-card
    await clickSelector('[data-testid="top-bar-settings"]')
    await waitFor(() => getRect('[data-testid="settings-tab-tela"]'), 'M20 settings tela tab', 6000)
    await clickSelector('[data-testid="settings-tab-tela"]')
    await waitFor(() => getRect('[data-testid="tela-subtab-storage"]'), 'M20 tela storage subtab', 6000)
    await clickSelector('[data-testid="tela-subtab-storage"]')
    const cardOk = await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="tela-yue2-bridge-card"]'))`),
      'M20 tela-yue2-bridge-card mounted',
      6000
    )
    m20SettingsCardOk = Boolean(cardOk)
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await sleep(200)

    await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {})
  } catch (err) {
    m20Detail += ` err=${err instanceof Error ? err.message : String(err)}`
    console.warn('[M20 warning]', err instanceof Error ? err.message : String(err))
  }
  assertCheck(
    'M20_v24_yue2_music_studio_abc_stems_and_settings',
    Boolean(m20StyleOk && m20PresetsOk && m20AbcOk && m20TabsOk && m20NoOverflowOk && m20InspectorOk && m20SettingsCardOk),
    `style=${m20StyleOk} presets=${m20PresetsOk} abc=${m20AbcOk} tabs=${m20TabsOk} noOverflow=${m20NoOverflowOk} inspector=${m20InspectorOk} settingsCard=${m20SettingsCardOk}${m20Detail}`
  )

  // =========================================================================
  // 21c. M21: v2.5.0 Voice & Voiceprint Studio (4 modes, dual text, emo sliders,
  //           isolated badge, 3 tabs, 1280x800 zero overflow & TelaVoiceCard)
  // =========================================================================
  let m21ViewOk = false
  let m21ControlsOk = false
  let m21TabsOk = false
  let m21NoOverflowOk = false
  let m21SettingsCardOk = false
  let m21Detail = ''
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    })
    await sleep(150)
    await clickSelector('[data-testid="stage-music"]')
    await waitFor(() => getRect('[data-testid="mode-voice"]'), 'M21 Sound page exposes Voice subview', 8000)
    await clickSelector('[data-testid="mode-voice"]')
    await waitFor(() => getRect('[data-testid="view-voice-studio"]'), 'M21 view-voice-studio visible', 8000)
    await dismissAnyTelaWizard()
    await sleep(220)

    const badgeTxt = await waitFor(
      () =>
        evalJson(`(() => {
          const txt = (document.querySelector('[data-testid="voice-status-badge"]')?.textContent || '').trim();
          return txt && !/探测中|Checking/i.test(txt) ? txt : null;
        })()`),
      'M21 voice status badge settled',
      6000
    )
    const modeBarOk = await evalJson(`Boolean(
      document.querySelector('[data-testid="voice-mode-combo"]') &&
      document.querySelector('[data-testid="voice-mode-design"]') &&
      document.querySelector('[data-testid="voice-mode-clone"]') &&
      document.querySelector('[data-testid="voice-mode-indextts"]')
    )`)
    m21ViewOk = Boolean(badgeTxt && modeBarOk)

    await clickSelector('[data-testid="voice-mode-indextts"]')
    await waitFor(() => getRect('[data-testid="voice-ttstext-input"]'), 'M21 dual text inputs', 5000)
    await evalJson(`(() => {
      const sel = document.querySelector('[data-testid="voice-emo-mode-select"]');
      if (!sel) return false;
      sel.value = 'vector';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`)
    const slidersVis = await waitFor(() => getRect('[data-testid="voice-emo-sliders"]'), 'M21 8-dim emotion sliders', 5000)
    m21ControlsOk = Boolean(slidersVis)

    await clickSelector('[data-testid="voice-tab-bible"]')
    const biblePane = await waitFor(() => getRect('[data-testid="voice-pane-bible"]'), 'M21 bible pane', 5000)
    await clickSelector('[data-testid="voice-tab-shots"]')
    const shotsPane = await waitFor(() => getRect('[data-testid="voice-pane-shots"]'), 'M21 shots pane', 5000)
    await clickSelector('[data-testid="voice-tab-qc"]')
    const qcPane = await waitFor(() => getRect('[data-testid="voice-pane-qc"]'), 'M21 qc pane', 5000)
    m21TabsOk = Boolean(biblePane && shotsPane && qcPane)

    const ov21 = await evalJson(`(() => {
      const root = document.querySelector('[data-testid="view-voice-studio"]');
      if (!root) return { ok: false, docOv: -1, rootOv: -1 };
      const docOv = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const rootOv = root.scrollWidth - root.clientWidth;
      return { ok: docOv <= 2 && rootOv <= 2, docOv, rootOv };
    })()`)
    m21NoOverflowOk = Boolean(ov21?.ok)
    if (!m21NoOverflowOk) m21Detail += ` ov(doc=${ov21?.docOv},root=${ov21?.rootOv})`

    await clickSelector('[data-testid="top-bar-settings"]')
    await waitFor(() => getRect('[data-testid="settings-tab-tela"]'), 'M21 settings tela tab', 6000)
    await clickSelector('[data-testid="settings-tab-tela"]')
    await waitFor(() => getRect('[data-testid="tela-subtab-storage"]'), 'M21 tela storage subtab', 6000)
    await clickSelector('[data-testid="tela-subtab-storage"]')
    const vCardOk = await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="tela-voice-bridge-card"]'))`),
      'M21 tela-voice-bridge-card mounted',
      6000
    )
    m21SettingsCardOk = Boolean(vCardOk)
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await sleep(180)
    await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {})
  } catch (err) {
    m21Detail += ` err=${err instanceof Error ? err.message : String(err)}`
    console.warn('[M21 warning]', err instanceof Error ? err.message : String(err))
  }
  assertCheck(
    'M21_v25_voice_studio_qc_and_settings',
    Boolean(m21ViewOk && m21ControlsOk && m21TabsOk && m21NoOverflowOk && m21SettingsCardOk),
    `view=${m21ViewOk} controls=${m21ControlsOk} tabs=${m21TabsOk} noOverflow=${m21NoOverflowOk} settingsCard=${m21SettingsCardOk}${m21Detail}`
  )

  // =========================================================================
  // 21b. M22: v2.6.0 MV Beat-Sync Pipeline Tab & Forensic 5D QA Panel
  // =========================================================================
  let m22MvTabOk = false
  let m22MvPlanOk = false
  let m22ForensicOk = false
  let m22Detail = ''
  try {
    await clickSelector('[data-testid="stage-music"]')
    await waitFor(() => getRect('[data-testid="music-top-mv-btn"]'), 'M22 music top mv button', 6000)
    await clickSelector('[data-testid="music-top-mv-btn"]')
    const mvPane = await waitFor(() => getRect('[data-testid="music-pane-mv"]'), 'M22 music-pane-mv', 5000)
    m22MvTabOk = Boolean(mvPane)
    await clickSelector('[data-testid="music-mv-plan-btn"]')
    const mvList = await waitFor(() => getRect('[data-testid="music-mv-storyboard-list"]'), 'M22 mv storyboard list', 6000)
    m22MvPlanOk = Boolean(mvList)
    await clickSelector('[data-testid="music-drawer-close-btn"]')
    await sleep(140)

    await clickSelector('[data-testid="stage-deliver"]')
    await sleep(220)
    const modeShareBtn = await waitFor(() => getRect('[data-testid="mode-share"]'), 'M22 mode-share button', 6000)
    if (modeShareBtn) {
      await clickSelector('[data-testid="mode-share"]')
      await waitFor(() => getRect('[data-testid="stage-view-share"]'), 'M22 stage-view-share visible', 6000)
    }
    const fqPanel = await waitFor(() => getRect('[data-testid="forensic-qa-panel"]'), 'M22 forensic-qa-panel', 6000)
    const fqBtns = await evalJson(`Boolean(
      document.querySelector('[data-testid="forensic-audit-btn"]') &&
      document.querySelector('[data-testid="forensic-dryrun-btn"]') &&
      document.querySelector('[data-testid="forensic-repair-btn"]')
    )`)
    m22ForensicOk = Boolean(fqPanel && fqBtns)
  } catch (err) {
    m22Detail += ` err=${err instanceof Error ? err.message : String(err)}`
    console.warn('[M22 warning]', err instanceof Error ? err.message : String(err))
  }
  assertCheck(
    'M22_v26_mv_pipeline_and_forensic_qa_panel',
    Boolean(m22MvTabOk && m22MvPlanOk && m22ForensicOk),
    `mvTab=${m22MvTabOk} mvPlan=${m22MvPlanOk} forensicPanel=${m22ForensicOk}${m22Detail}`
  )

  // =========================================================================
  // 21c. M23: v2.8 Dedicated Music Studio (Option B Centered Songbook + Popover + Slide-Over Drawer)
  // =========================================================================
  let m23NavOk = false
  let m23SongbookOk = false
  let m23PopoverOk = false
  let m23DrawerOk = false
  let m23VinylOk = false
  let m23Detail = ''
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false
    })
    await sleep(200)

    // (1) Start launcher quick button & Ctrl+7 direct entry without Tela First-Run Wizard
    await clickSelector('[data-testid="stage-start"]')
    await waitFor(() => getRect('[data-testid="btn-home-task-music"]'), 'M23 home Music MV task visible', 6000)
    await clickSelector('[data-testid="btn-home-task-music"]')
    await waitFor(() => getRect('[data-testid="view-music-studio"]'), 'M23 stage-music mounted via Start', 6000)
    await clickSelector('[data-testid="stage-edit"]')
    await sleep(160)
    await pressKey({ key: '7', code: 'Digit7', keyCode: 55, modifiers: 2 })
    const ctrl7Landed = await waitFor(() => getRect('[data-testid="stage-view-music"]'), 'M23 Ctrl+7 jumped to stage-music', 6000)
    const noTelaOverlay = await evalJson(`!document.querySelector('.dc-tela-wizard-overlay')`)
    m23NavOk = Boolean(ctrl7Landed && noTelaOverlay)

    // Screenshot 1: Option B Main Stage default state on seed songbook (1440x900)
    await sleep(220)
    await saveWindowScreenshot('music_option_b_main.png')

    // (2) Composer Popover upward expansion + chord audition (capture clean Option B popover state)
    await clickSelector('[data-testid="music-popover-toggle-btn"]')
    await waitFor(() => getRect('[data-testid="music-composer-popover"]'), 'M23 composer popover open', 5000)
    await clickSelector('[data-testid="music-chord-audition-btn"]')
    await sleep(180)
    await saveWindowScreenshot('music_option_b_popover.png')
    await clickSelector('[data-testid="music-ai-draft-song-btn"]')
    await sleep(360)
    const draftFilled = await evalJson(`(document.querySelector('[data-testid="music-title-input"]')?.value || '').trim().length > 0`)
    m23PopoverOk = Boolean(draftFilled)
    await clickSelector('[data-testid="music-popover-close-btn"]')
    await sleep(160)

    // (3) Right 560px Slide-Over Post Drawer (6-track M/S mixer + ABC soft-synth preview)
    await clickSelector('[data-testid="music-top-stems-btn"]')
    await waitFor(() => getRect('[data-testid="music-post-drawer"]'), 'M23 post drawer open', 5000)
    await clickSelector('[data-testid="music-stem-mute-drums"]')
    await clickSelector('[data-testid="music-stem-solo-vocals"]')
    const msActive = await evalJson(`Boolean(
      document.querySelector('[data-testid="music-stem-mute-drums"]')?.classList.contains('is-mute') &&
      document.querySelector('[data-testid="music-stem-solo-vocals"]')?.classList.contains('is-solo')
    )`)
    await sleep(180)
    await saveWindowScreenshot('music_option_b_drawer.png')
    await clickSelector('[data-testid="music-tab-abc"]')
    const synthBtnVis = await waitFor(() => getRect('[data-testid="music-abc-synth-btn"]'), 'M23 ABC soft-synth button', 5000)
    m23DrawerOk = Boolean(msActive && synthBtnVis)
    await clickSelector('[data-testid="music-drawer-close-btn"]')
    await sleep(160)

    // (4) Songbook collapse/expand + new draft + poetic canvas AI inline rewrite + raw toggle
    await clickSelector('[data-testid="music-songbook-toggle-btn"]')
    const collapsed = await evalJson(`Boolean(document.querySelector('[data-testid="music-songbook-rail"]')?.classList.contains('is-collapsed'))`)
    await clickSelector('[data-testid="music-songbook-toggle-btn"]')
    const beforeDrafts = await evalJson(`document.querySelectorAll('[data-testid="music-draft-list"] [data-testid^="music-draft-item-"]').length`)
    await clickSelector('[data-testid="music-new-draft-btn"]')
    const afterDrafts = await waitFor(
      () =>
        evalJson(`(() => {
          const n = document.querySelectorAll('[data-testid="music-draft-list"] [data-testid^="music-draft-item-"]').length;
          return n > ${Number(beforeDrafts || 0)} ? n : null;
        })()`),
      'M23 new draft added',
      5000
    )
    await waitFor(() => getRect('[data-testid="music-lyric-line-0-0"]'), 'M23 first lyric line visible', 6000)
    await clickSelector('[data-testid="music-lyric-line-0-0"]')
    const pillVis = await waitFor(() => getRect('[data-testid="music-ai-polish-pill"]'), 'M23 AI polish pill', 5000)
    await clickSelector('[data-testid="music-ai-rewrite-line-btn"]')
    await sleep(320)
    await clickSelector('[data-testid="music-raw-lyrics-toggle"]')
    const rawBoxVis = await waitFor(() => getRect('[data-testid="music-lyrics-input"]'), 'M23 raw lyrics textarea', 5000)
    await clickSelector('[data-testid="music-raw-lyrics-toggle"]')
    await waitFor(() => getRect('[data-testid="music-poetic-stanzas"]'), 'M23 poetic stanzas restored', 5000)
    m23SongbookOk = Boolean(collapsed && afterDrafts && pillVis && rawBoxVis)

    // (5) Vinyl player card + waveform scrubber + A-B loop control
    const vinylVis = await waitFor(() => getRect('[data-testid="music-vinyl-player-card"]'), 'M23 vinyl card visible', 5000)
    const waveVis = await waitFor(() => getRect('[data-testid="music-waveform-scrubber"]'), 'M23 waveform scrubber visible', 5000)
    await clickSelector('[data-testid="music-btn-ab-loop"]')
    await clickSelector('[data-testid="music-btn-seek-fwd"]')
    await clickSelector('[data-testid="music-btn-ab-loop"]')
    await clickSelector('[data-testid="music-btn-ab-loop"]')
    m23VinylOk = Boolean(vinylVis && waveVis)

    await restoreBaseViewport()
    await sleep(160)
  } catch (err) {
    m23Detail += ` err=${err instanceof Error ? err.message : String(err)}`
    console.warn('[M23 warning]', err instanceof Error ? err.message : String(err))
  }
  assertCheck(
    'M23_v28_dedicated_music_studio_option_b',
    Boolean(m23NavOk && m23SongbookOk && m23PopoverOk && m23DrawerOk && m23VinylOk),
    `nav=${m23NavOk} songbook=${m23SongbookOk} popover=${m23PopoverOk} drawer=${m23DrawerOk} vinyl=${m23VinylOk}${m23Detail}`
  )

  // =========================================================================
  // 21d. M24: Extras Casting Studio (mode-extras, 28 presets, M4 guard, 1280x800)
  // =========================================================================
  let m24NavOk = false
  let m24PresetsOk = false
  let m24SanitizeM4Ok = false
  let m24TabsOk = false
  let m24NoOverflowOk = false
  let m24Detail = ''
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    })
    await sleep(160)
    await clickSelector('[data-testid="stage-assets"]')
    await waitFor(
      () => evalJson(`document.querySelector('[data-testid="stage-assets"]')?.classList.contains('active')`),
      'M24 Media page active',
      6000
    )
    await waitFor(() => getRect('[data-testid="mode-extras"]'), 'M24 mode-extras visible', 8000)
    await clickSelector('[data-testid="mode-extras"]')
    await waitFor(() => getRect('[data-testid="view-extras-studio"]'), 'M24 view-extras-studio mounted', 8000)
    await dismissAnyTelaWizard()
    await sleep(220)

    const gridCellsCount = await evalJson(`document.querySelectorAll('[data-testid^="extras-cell-R"]').length`)
    m24NavOk = gridCellsCount === 12

    const totalOpts = await evalJson(`document.querySelectorAll('[data-testid="extras-preset-select"] option').length`)
    await clickSelector('[data-testid="extras-cat-lifelike"]')
    await sleep(100)
    const lifelikeOpts = await evalJson(`document.querySelectorAll('[data-testid="extras-preset-select"] option').length`)
    await clickSelector('[data-testid="extras-cat-all"]')
    await sleep(100)
    m24PresetsOk = totalOpts === 28 && lifelikeOpts === 12

    // Acting 1x6+1x6 mode activates M4 guard badge + toxic word sanitizer banner
    await clickSelector('[data-testid="extras-mode-acting"]')
    const m4BadgeVis = await waitFor(() => getRect('[data-testid="extras-m4-guard-badge"]'), 'M24 M4 badge visible', 5000)
    await clickSelector('[data-testid="extras-cell-check-R2C1"]')
    await evalJson(`(() => {
      const inp = document.querySelector('[data-testid="extras-extra-notes"]');
      if (!inp) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(inp, 'wind-reddened cheeks and flawless porcelain skin');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
    const sanBannerVis = await waitFor(() => getRect('[data-testid="extras-sanitized-banner"]'), 'M24 sanitize banner', 5000)
    await clickSelector('[data-testid="extras-toggle-roster"]')
    const rosterVis = await waitFor(() => getRect('[data-testid="extras-roster-editor"]'), 'M24 roster editor', 5000)
    await clickSelector('[data-testid="extras-shuffle-roster"]')
    await clickSelector('[data-testid="extras-toggle-roster"]')
    m24SanitizeM4Ok = Boolean(m4BadgeVis && sanBannerVis && rosterVis)

    await clickSelector('[data-testid="extras-tab-patch"]')
    const patchPane = await waitFor(() => getRect('[data-testid="extras-pane-patch"]'), 'M24 patch pane', 5000)
    await clickSelector('[data-testid="extras-tab-dispatch"]')
    const dispPane = await waitFor(() => getRect('[data-testid="extras-pane-dispatch"]'), 'M24 dispatch pane', 5000)
    const pitfallsVis = await waitFor(() => getRect('[data-testid="extras-pitfalls-card"]'), 'M24 pitfalls card', 5000)
    const guardWarnTxt = await evalJson(`(document.querySelector('[data-testid="extras-video-guard-status"]')?.textContent || '')`)
    await clickSelector('[data-testid="extras-tab-crop"]')
    const cropPane = await waitFor(() => getRect('[data-testid="extras-pane-crop"]'), 'M24 crop pane', 5000)
    m24TabsOk = Boolean(patchPane && dispPane && pitfallsVis && cropPane && /M4/i.test(String(guardWarnTxt)))

    const ov24 = await evalJson(`(() => {
      const root = document.querySelector('[data-testid="view-extras-studio"]');
      if (!root) return { ok: false, docOv: -1, rootOv: -1 };
      const docOv = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const rootOv = root.scrollWidth - root.clientWidth;
      return { ok: docOv <= 2 && rootOv <= 2, docOv, rootOv };
    })()`)
    m24NoOverflowOk = Boolean(ov24?.ok)
    if (!m24NoOverflowOk) m24Detail += ` ov(doc=${ov24?.docOv},root=${ov24?.rootOv})`

    await saveWindowScreenshot('extras_casting_studio.png')
    await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {})
  } catch (err) {
    m24Detail += ` err=${err instanceof Error ? err.message : String(err)}`
    const navState = await evalJson(`(() => {
      const target = document.querySelector('[data-testid="stage-assets"]');
      const r = target?.getBoundingClientRect();
      const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return {
        active: document.querySelector('.dc-stage-btn.active')?.getAttribute('data-testid') || '',
        tabs: Array.from(document.querySelectorAll('.dc-subtab-btn')).map((el) => el.getAttribute('data-testid')),
        hit: hit ? { id: hit.getAttribute('data-testid') || '', className: String(hit.className || '').slice(0, 120) } : null,
        dialogs: Array.from(document.querySelectorAll('[role="dialog"]')).filter((el) => {
          const b = el.getBoundingClientRect();
          return b.width > 0 && b.height > 0;
        }).map((el) => el.getAttribute('data-testid') || String(el.className || '')).slice(0, 8)
      };
    })()`).catch(() => null)
    m24Detail += ` navState=${JSON.stringify(navState)}`
    await saveWindowScreenshot('m24_navigation_failure.png')
    console.warn('[M24 warning]', err instanceof Error ? err.message : String(err))
  }
  assertCheck(
    'M24_v28_extras_casting_studio_ui_and_guards',
    Boolean(m24NavOk && m24PresetsOk && m24SanitizeM4Ok && m24TabsOk && m24NoOverflowOk),
    `nav=${m24NavOk} presets=${m24PresetsOk} sanitizeM4=${m24SanitizeM4Ok} tabs=${m24TabsOk} noOverflow=${m24NoOverflowOk}${m24Detail}`
  )

  // =========================================================================
  // 21e. M25: v2.10.0 Orca Parity (Visual ROI Markup, Queue+Flush, Unified Inbox & Crew Memory)
  // =========================================================================
  let m25MarkupRoiOk = false
  let m25InboxOk = false
  let m25QueueFlushOk = false
  let m25MemoryTabOk = false
  let m25PresetJumpOk = false
  let m25Detail = ''
  try {
    // (1) Spawn isolated dryrun desk, open drawer, open visual annotate modal & draw a normalized ROI box
    await evalJson(`window.directCutCrew.spawnDesk({ deskId: 'm25-orca-desk', role: 'director', agentId: 'e2e-dryrun-agent', title: 'M25 Orca Desk' })`)
    await clickSelector('[data-testid="statusbar-byoa"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="drawer-byoa"]'))`), 'M25 crew drawer open', 5000)
    await clickSelector('[data-testid="crew-desk-item-m25-orca-desk"]')
    await sleep(120)

    await clickSelector('[data-testid="btn-open-director-annotate"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="canvas-director-annotate"]'))`), 'M25 annotate canvas visible', 5000)
    const storageVisible = await evalJson(`Boolean(document.querySelector('[data-testid="annotate-storage-dir-value"]'))`)
    await clickSelector('[data-testid="btn-annotate-tool-ellipse"]')
    await clickSelector('[data-testid="btn-annotate-tool-rect"]')
    // Draw a box on the markup canvas via real CDP mouse drag
    const canvasRect = await waitFor(() => getRect('[data-testid="canvas-director-annotate"]'), 'M25 canvas rect', 4000)
    const dragX1 = Math.round(canvasRect.x + canvasRect.width * 0.2)
    const dragY1 = Math.round(canvasRect.y + canvasRect.height * 0.2)
    const dragX2 = Math.round(canvasRect.x + canvasRect.width * 0.65)
    const dragY2 = Math.round(canvasRect.y + canvasRect.height * 0.65)
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dragX1, y: dragY1, button: 'none', buttons: 0 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dragX1, y: dragY1, button: 'left', buttons: 1, clickCount: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round((dragX1 + dragX2) / 2), y: Math.round((dragY1 + dragY2) / 2), button: 'left', buttons: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dragX2, y: dragY2, button: 'left', buttons: 1 })
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dragX2, y: dragY2, button: 'left', buttons: 0, clickCount: 1 })
    const roiBadgeText = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="annotate-roi-badge"]')?.textContent || ''`),
      'M25 ROI badge rendered',
      4000
    )
    await evalJson(`(() => {
      const el = document.querySelector('[data-testid="input-director-note-comment"]');
      if (!el) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(el, 'M25 visual ROI markup feedback');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await sleep(80)
    await clickSelector('[data-testid="btn-director-note-save"]')
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="modal-director-annotate"]')`), 'M25 annotate modal closed', 4000)
    m25MarkupRoiOk = Boolean(storageVisible && roiBadgeText && roiBadgeText.includes('ROI'))

    // (2) Propose memory + verify statusbar red badge & unified CrewInboxPopover search + accept memory
    const memProp = await evalJson(`window.directCutCrew.proposeMemory('global', 'Keep natural 24fps skin tone (M25)', { reason: 'E2E', deskId: 'm25-orca-desk' })`)
    const propId = memProp?.proposalId || ''
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="statusbar-crew-inbox-btn"]'))`), 'M25 inbox badge visible', 5000)
    await clickSelector('[data-testid="statusbar-crew-inbox-btn"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="popover-crew-inbox"]'))`), 'M25 inbox popover open', 4000)
    const noteCardVis = await evalJson(`Boolean(document.querySelector('[data-testid="crew-inbox-item-open_note"]'))`)
    const memCardVis = await evalJson(`Boolean(document.querySelector('[data-testid="crew-inbox-item-memory_proposal"]'))`)
    if (propId) {
      await clickSelector(`[data-testid="btn-inbox-mem-accept-${propId}"]`)
      await sleep(160)
    }
    await clickSelector('[data-testid="btn-close-crew-inbox"]')
    await sleep(100)
    m25InboxOk = Boolean(noteCardVis && memCardVis && propId)

    // (3) Queue 2 follow-ups & verify queue strip + Merge All Queued button
    await evalJson(`window.directCutCrew.queuePrompt('m25-orca-desk', 'Queued step 1: tighten intro')`)
    await evalJson(`window.directCutCrew.queuePrompt('m25-orca-desk', 'Queued step 2: warm color grade')`)
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="btn-crew-flush-queue"]'))`), 'M25 flush queue button visible', 4000)
    const qCountBefore = await evalJson(`document.querySelectorAll('[data-testid^="crew-queued-item-"]').length`)
    await clickSelector('[data-testid="btn-crew-flush-queue"]')
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="crew-queue-strip"]')`), 'M25 queue strip flushed', 4000)
    m25QueueFlushOk = Number(qCountBefore) === 2

    // (4) Switch to Memory tab & verify accepted entry persisted and editable
    await clickSelector('[data-testid="crew-tab-memory"]')
    await waitFor(() => evalJson(`Boolean(document.querySelector('[data-testid="textarea-crew-memory"]'))`), 'M25 memory textarea visible', 4000)
    const memText = await evalJson(`document.querySelector('[data-testid="textarea-crew-memory"]')?.value || ''`)
    await clickSelector('[data-testid="btn-crew-memory-save"]')
    await sleep(120)
    m25MemoryTabOk = String(memText).includes('Keep natural 24fps skin tone (M25)')

    // (5) One-click 3-desk preset button, prompt template chip & Ctrl+Shift+J fuzzy crew desk switcher
    await clickSelector('[data-testid="btn-crew-spawn-preset-3desk"]')
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="crew-desk-item-h3-script-desk"]')) && Boolean(document.querySelector('[data-testid="crew-desk-item-h3-edit-desk"]'))`),
      'M25 3-desk preset spawned',
      5000
    )
    await clickSelector('[data-testid="btn-crew-tpl-tpl_script_h3"]')
    const tplVal = await evalJson(`document.querySelector('[data-testid="crew-prompt-input"]')?.value || ''`)
    await clickSelector('[data-testid="btn-close-byoa"]')
    await sleep(140)
    await evalJson(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'J', ctrlKey: true, shiftKey: true, bubbles: true }))`)
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="cmdk-input"]'))`),
      'M25 Ctrl+Shift+J command palette open',
      4000
    )
    const jumpQuery = await evalJson(`document.querySelector('[data-testid="cmdk-input"]')?.value || ''`)
    await evalJson(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
    await sleep(100)
    m25PresetJumpOk = Boolean(String(tplVal).length > 10 && String(jumpQuery).toLowerCase().includes('crew'))

    // Cleanup M25 test state cleanly
    await evalJson(`(async () => {
      await window.directCutCrew.resolveNotes();
      await window.directCutCrew.clearResolvedNotes();
      for (const id of ['m25-orca-desk', 'h3-script-desk', 'h3-render-desk', 'h3-edit-desk']) {
        try { await window.directCutCrew.closeDesk(id); } catch {}
      }
      return true;
    })()`)
    await sleep(120)
  } catch (err) {
    m25Detail += ` err=${err instanceof Error ? err.message : String(err)}`
    console.warn('[M25 warning]', err instanceof Error ? err.message : String(err))
  } finally {
    await evalJson(`(async () => {
      if (document.querySelector('[data-testid="modal-director-annotate"]')) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      }
      const closeInbox = document.querySelector('[data-testid="btn-close-crew-inbox"]');
      if (closeInbox instanceof HTMLElement) closeInbox.click();
      const closeDrawer = document.querySelector('[data-testid="btn-close-byoa"]');
      if (closeDrawer instanceof HTMLElement) closeDrawer.click();
      try {
        await window.directCutCrew.resolveNotes();
        await window.directCutCrew.clearResolvedNotes();
        for (const id of ['m25-orca-desk', 'h3-script-desk', 'h3-render-desk', 'h3-edit-desk']) {
          try { await window.directCutCrew.closeDesk(id); } catch {}
        }
      } catch {}
    })()`).catch(() => {})
    await sleep(120)
  }
  assertCheck(
    'M25_v210_orca_parity_video_notes_queue_inbox_memory',
    Boolean(m25MarkupRoiOk && m25InboxOk && m25QueueFlushOk && m25MemoryTabOk && m25PresetJumpOk),
    `markupRoi=${m25MarkupRoiOk} inbox=${m25InboxOk} queueFlush=${m25QueueFlushOk} memoryTab=${m25MemoryTabOk} presetJump=${m25PresetJumpOk}${m25Detail}`
  )

  // =========================================================================
  // 22. M26: Six Task-Facing Pages + Home Launcher + Legacy Navigation Aliases
  // =========================================================================
  let m26Ok = false
  let m26Detail = ''
  try {
    await clickSelector('[data-testid="stage-start"]')
    const homeAiTab = await evalJson(`Boolean(document.querySelector('[data-testid="start-tab-ai-templates"]'))`)
    if (homeAiTab) await clickSelector('[data-testid="start-tab-ai-templates"]')
    await waitFor(() => getRect('[data-testid="home-task-launcher"]'), 'M26 task-first Home launcher', 6000)

    const primaryAudit = await evalJson(`(() => {
      const rail = document.querySelector('[data-testid="shell-stage-rail"]');
      const ids = Array.from(rail?.querySelectorAll('.dc-stage-btn') || []).map((el) => el.getAttribute('data-testid'));
      const cards = ['btn-home-task-edit', 'btn-home-task-create', 'btn-home-task-music'].map((id) => {
        const r = document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect();
        return { id, visible: Boolean(r && r.width > 0 && r.height > 0) };
      });
      return {
        ids,
        cards,
        advanced: Boolean(document.querySelector('[data-testid="home-advanced-creation"]')),
        templates: Boolean(document.querySelector('[data-testid="home-template-grid"]'))
      };
    })()`)
    const expectedPrimary = ['stage-start', 'stage-assets', 'stage-compose', 'stage-edit', 'stage-music', 'stage-deliver']
    const primaryExact = JSON.stringify(primaryAudit?.ids) === JSON.stringify(expectedPrimary)
    const homeTasksOk = Boolean(
      primaryAudit?.cards?.every((card) => card.visible) && primaryAudit?.advanced && primaryAudit?.templates
    )

    await clickSelector('[data-testid="stage-compose"]')
    await waitFor(() => getRect('[data-testid="mode-video"]'), 'M26 Create contains Produce subview', 5000)
    await clickSelector('[data-testid="mode-video"]')
    await waitFor(() => getRect('[data-testid="stage-view-produce"]'), 'M26 legacy Produce workspace mounted', 8000)
    const createGroupActive = await evalJson(`document.querySelector('[data-testid="stage-compose"]')?.classList.contains('active')`)

    await blurActive()
    await pressKey({ key: '7', code: 'Digit7', keyCode: 55, modifiers: 2 })
    await waitFor(() => getRect('[data-testid="stage-view-music"]'), 'M26 Ctrl+7 legacy Sound entry', 6000)
    const soundGroupActive = await evalJson(`document.querySelector('[data-testid="stage-music"]')?.classList.contains('active')`)

    await blurActive()
    await pressKey({ key: 'k', code: 'KeyK', keyCode: 75, modifiers: 2 })
    await waitFor(() => getRect('[data-testid="cmdk-input"]'), 'M26 command palette open', 5000)
    await clickSelector('[data-testid="cmdk-input"]')
    await cdp.send('Input.insertText', { text: 'Produce' })
    await sleep(180)
    const legacyProduceCommand = await evalJson(`document.querySelectorAll('[data-testid="cmdk-list"] .dc-cmdk-item').length > 0`)
    await pressKey({ key: 'Enter', code: 'Enter', keyCode: 13 })
    const legacyProduceExecuted = await waitFor(
      () => getRect('[data-testid="stage-view-produce"]'),
      'M26 legacy Produce command executed',
      6000
    )

    m26Ok = Boolean(primaryExact && homeTasksOk && createGroupActive && soundGroupActive && legacyProduceCommand && legacyProduceExecuted)
    m26Detail = `primary=[${(primaryAudit?.ids || []).join(',')}] homeTasks=${homeTasksOk} createGroup=${createGroupActive} ctrl7=${soundGroupActive} legacyProduceCmd=${Boolean(legacyProduceCommand && legacyProduceExecuted)}`
  } catch (err) {
    m26Detail = err instanceof Error ? err.message : String(err)
  }
  assertCheck('M26_six_task_pages_home_launcher_and_legacy_aliases', m26Ok, m26Detail)

  // =========================================================================
  // 23. M27: Unified Media + Reference Asset Library, Filters, Details & Legacy View
  // =========================================================================
  let m27Ok = false
  let m27Detail = ''
  try {
    await clickSelector('[data-testid="stage-assets"]')
    const needLibrary = await evalJson(`Boolean(document.querySelector('[data-testid="mode-assets"]:not(.active)'))`)
    if (needLibrary) await clickSelector('[data-testid="mode-assets"]')
    await waitFor(() => getRect('[data-testid="unified-asset-library"]'), 'M27 unified asset library', 8000)
    if (await evalJson(`Boolean(document.querySelector('[data-testid="unified-asset-table"]'))`)) {
      await clickSelector('[data-testid="unified-asset-view-grid"]')
    }

    const initial = await evalJson(`(() => ({
      allActive: document.querySelector('[data-testid="assets-filter-all"]')?.getAttribute('aria-selected') === 'true',
      cards: document.querySelectorAll('[data-testid="unified-asset-grid"] [data-asset-key]').length,
      empty: Boolean(document.querySelector('[data-testid="unified-asset-empty"]')),
      emptyActions: Boolean(document.querySelector('[data-testid="unified-asset-import-media"]') && document.querySelector('[data-testid="unified-asset-import-reference"]')),
      filters: document.querySelectorAll('[data-testid^="unified-asset-type-"]').length,
      firstName: document.querySelector('[data-testid="unified-asset-grid"] .ual-card-title')?.textContent || ''
    }))()`)
    let detailsOk = Boolean(initial?.empty && initial?.emptyActions)
    let searchOk = true
    let viewsOk = true
    if ((initial?.cards || 0) > 0) {
      await clickSelector('[data-testid="unified-asset-grid"] [data-asset-key]')
      detailsOk = await waitFor(
        () => evalJson(`Boolean(document.querySelector('[data-testid="unified-asset-inspector"] h2') && document.querySelector('[data-testid="unified-asset-reveal"]'))`),
        'M27 selected asset details',
        5000
      )
      await clickSelector('[data-testid="unified-asset-view-list"]')
      await waitFor(() => getRect('[data-testid="unified-asset-table"]'), 'M27 asset table', 4000)
      await clickSelector('[data-testid="unified-asset-table"] tbody tr')
      await clickSelector('[data-testid="unified-asset-view-grid"]')
      await waitFor(() => getRect('[data-testid="unified-asset-grid"]'), 'M27 asset grid restored', 4000)
      viewsOk = await evalJson(`document.querySelector('[data-testid="unified-asset-view-grid"]')?.getAttribute('aria-pressed') === 'true'`)

      await clickSelector('[data-testid="unified-asset-search"]')
      await pressKey({ key: 'a', code: 'KeyA', keyCode: 65, modifiers: 2 })
      await cdp.send('Input.insertText', { text: '__DIRECTCUT_NO_MATCH_M27__' })
      await waitFor(() => getRect('[data-testid="unified-asset-empty"]'), 'M27 no-match empty state', 4000)
      await clickSelector('[data-testid="unified-asset-clear-filters"]')
      searchOk = await waitFor(
        () => evalJson(`document.querySelectorAll('[data-testid="unified-asset-grid"] [data-asset-key]').length === ${initial.cards}`),
        'M27 filters cleared and results restored',
        4000
      )
    }

    await clickSelector('[data-testid="assets-filter-edit-media"]')
    await waitFor(() => getRect('[data-testid="unified-asset-library"]'), 'M27 editing media source', 4000)
    const mediaOnly = await evalJson(`Array.from(document.querySelectorAll('[data-testid="unified-asset-grid"] [data-asset-key], [data-testid="unified-asset-table"] [data-asset-key]')).every((el) => el.getAttribute('data-asset-key')?.startsWith('edit-media:'))`)
    await clickSelector('[data-testid="assets-filter-reference"]')
    await waitFor(() => getRect('[data-testid="view-assets-hub"]'), 'M27 legacy reference management preserved', 5000)
    const legacyReference = await evalJson(`Boolean(document.querySelector('[data-testid="btn-open-series-bible"]'))`)
    await clickSelector('[data-testid="assets-filter-all"]')
    await waitFor(() => getRect('[data-testid="unified-asset-library"]'), 'M27 return to all assets', 4000)
    const overflow = await evalJson(`(() => ({
      document: document.documentElement.scrollWidth - window.innerWidth,
      shell: (document.querySelector('[data-testid="unified-asset-library"]')?.scrollWidth || 0) - (document.querySelector('[data-testid="unified-asset-library"]')?.clientWidth || 0)
    }))()`)

    m27Ok = Boolean(
      initial?.allActive && initial?.filters === 7 && detailsOk && viewsOk && searchOk &&
      mediaOnly && legacyReference && overflow?.document <= 0 && overflow?.shell <= 0
    )
    m27Detail = `items=${initial?.cards || 0} filters=${initial?.filters} details=${detailsOk} views=${viewsOk} search=${searchOk} mediaOnly=${mediaOnly} legacyRef=${legacyReference} overflow=${JSON.stringify(overflow)}`
  } catch (err) {
    m27Detail = err instanceof Error ? err.message : String(err)
  }
  assertCheck('M27_unified_asset_library_filters_details_and_legacy_view', m27Ok, m27Detail)

  // =========================================================================
  // 24. M29: Creation Task Entry + Storyboard Batch + Take Selection Workflow
  // =========================================================================
  let m29Ok = false
  let m29Detail = ''
  try {
    await clickSelector('[data-testid="stage-start"]')
    if (await evalJson(`Boolean(document.querySelector('[data-testid="start-tab-ai-templates"]'))`)) {
      await clickSelector('[data-testid="start-tab-ai-templates"]')
    }
    await waitFor(() => getRect('[data-testid="btn-home-task-create"]'), 'M29 creation task entry', 6000)
    await clickSelector('[data-testid="btn-home-task-create"]')
    const wizardAudit = await waitFor(async () => {
      return evalJson(`(() => {
        const dialog = document.querySelector('[data-testid="creation-task-wizard"]');
        if (!dialog) return null;
        return {
          options: ['drama', 'commercial', 'blank'].filter((id) => Boolean(document.querySelector('[data-testid="creation-task-' + id + '"]'))).length,
          role: dialog.getAttribute('role'),
          modal: dialog.getAttribute('aria-modal')
        };
      })()`)
    }, 'M29 creation task wizard', 5000)
    await clickSelector('[data-testid="creation-task-commercial"]')
    const commercialOk = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="home-tpl-cat-commercial"]')?.classList.contains('active') && document.querySelectorAll('[data-testid="home-template-grid"] > article').length > 0`),
      'M29 commercial task filters real templates',
      5000
    )
    await clickSelector('[data-testid="btn-home-task-create"]')
    await waitFor(() => getRect('[data-testid="creation-task-wizard"]'), 'M29 wizard reopened', 4000)
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    const wizardEscape = await waitFor(
      () => evalJson(`!document.querySelector('[data-testid="creation-task-wizard"]')`),
      'M29 wizard closes with Escape',
      4000
    )
    await clickSelector('[data-testid="btn-home-task-create"]')
    await clickSelector('[data-testid="creation-task-drama"]')
    await waitFor(() => getRect('[data-testid="stage-view-adapt"]'), 'M29 drama task opens adaptation workspace', 6000)

    const m29Fixture = await evalJson(`(async () => {
      const prep = ${JSON.stringify(u3MediaPrep)};
      if (!prep?.ok) return { ok: false, reason: 'missing_media_fixture' };
      const project = await window.directStudio.callTool('new_project', { mode: 'studio', title: 'M29CreationFlow' });
      const first = await window.directStudio.callTool('add_shot', {
        title: 'M29 Opening', code: 'M29-S01', prompt: 'A controlled cinematic opening', frames: 56, fps: 24, steps: 4
      });
      const second = await window.directStudio.callTool('add_shot', {
        title: 'M29 Reaction', code: 'M29-S02', prompt: 'A controlled reaction shot', frames: 56, fps: 24, steps: 4
      });
      const firstId = first?.data?.shotId || '';
      const secondId = second?.data?.shotId || '';
      if (!firstId || !secondId) return { ok: false, reason: 'add_shot_failed', project, first, second };
      const takes = [
        await window.directStudio.callTool('manage_takes', {
          shotId: firstId, action: 'add',
          take: { id: 'TK-M29-A1', outputPath: prep.mp4A, durationSec: prep.durA, tier: 'draft', hasAudio: true }
        }),
        await window.directStudio.callTool('manage_takes', {
          shotId: firstId, action: 'add',
          take: { id: 'TK-M29-A2', outputPath: prep.mp4B, durationSec: prep.durB, tier: 'native_1080p', hasAudio: true }
        }),
        await window.directStudio.callTool('manage_takes', {
          shotId: secondId, action: 'add',
          take: { id: 'TK-M29-B1', outputPath: prep.mp4B, durationSec: prep.durB, tier: 'draft', hasAudio: true }
        })
      ];
      await window.directStudio.callTool('set_studio_ui', {
        selectedShotId: firstId, leftTakeId: 'TK-M29-A1', rightTakeId: 'TK-M29-A2'
      });
      return { ok: takes.every((take) => take?.ok), firstId, secondId };
    })()`)
    if (!m29Fixture?.ok) throw new Error(`M29 fixture setup failed: ${JSON.stringify(m29Fixture)}`)

    await openProduceStage()
    await dismissAnyTelaWizard()
    const workflowAudit = await waitFor(async () => {
      return evalJson(`(async () => {
        const bar = document.querySelector('[data-testid="creation-workflow-bar"]');
        if (!bar) return null;
        const state = (await window.directStudio.callTool('get_studio_state', {}))?.data;
        const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
        const linked = new Set((project.clips || []).filter((clip) => clip.studioShotId).map((clip) => clip.studioShotId));
        const timelineText = document.querySelector('[data-testid="creation-flow-timeline"]')?.textContent || '';
        return {
          steps: bar.querySelectorAll('.creation-workflow-step').length,
          shotCount: state?.project?.shots?.length || 0,
          timelineCount: linked.size,
          timelineText,
          timelineMatches: timelineText.includes(String(linked.size)),
          readyTimeline: !document.querySelector('[data-testid="creation-flow-timeline"]')?.disabled
        };
      })()`)
    }, 'M29 creation workflow uses real shot/timeline state', 8000)
    await clickSelector('[data-testid="creation-flow-storyboard"]')
    await waitFor(() => getRect('[data-testid="stage-view-canvas"]'), 'M29 flow opens storyboard canvas', 6000)
    await openProduceStage()
    await clickSelector('[data-testid="creation-flow-timeline"]')
    await waitFor(() => getRect('[data-testid="push-to-timeline-menu"]'), 'M29 flow opens existing timeline scope menu', 5000)
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="push-to-timeline-menu"]')`), 'M29 timeline menu closed', 4000)

    const m29ShotPrep = await evalJson(`(async () => {
      const state = (await window.directStudio.callTool('get_studio_state', {}))?.data;
      const shots = state?.project?.shots || [];
      const ready = shots.filter((shot) => (shot.takes || []).some((take) => Boolean(take.outputPath)));
      const compare = shots.find((shot) => (shot.takes || []).filter((take) => Boolean(take.outputPath)).length >= 2);
      const ids = [...new Set([compare?.id || '', ...ready.map((shot) => shot.id)].filter(Boolean))].slice(0, 2);
      return {
        ids,
        compareId: compare?.id || '',
        compareTakeCount: compare?.takes?.length || 0,
        compareTakeIds: compare?.takes?.map((take) => take.id) || [],
        activeTakeId: compare?.activeTakeId || compare?.takes?.[compare?.takes?.length - 1]?.id || ''
      };
    })()`)
    if (m29ShotPrep.ids.length < 2 || !m29ShotPrep.compareId) throw new Error('M29 requires two ready shots and one comparable shot')
    for (const shotId of m29ShotPrep.ids) {
      await clickSelector(`[data-testid="shot-select-${shotId}"]`)
    }
    const batchSelected = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="creation-batch-bar"]')?.getAttribute('data-selected-count') === '2' ? { ok: true } : null`),
      'M29 two shots selected',
      5000
    )
    await clickSelector('[data-testid="batch-preflight-toggle"]')
    const batchPreflight = await waitFor(async () => {
      return evalJson(`(() => {
        const panel = document.querySelector('[data-testid="creation-batch-preflight"]');
        const eta = document.querySelector('[data-testid="batch-preflight-eta"]');
        const text = eta?.textContent || '';
        if (!panel || !text || /正在|Loading/i.test(text)) return null;
        return {
          scope: panel.textContent || '',
          eta: text,
          runDisabled: Boolean(document.querySelector('[data-testid="batch-run-selected"]')?.disabled),
          pushEnabled: !document.querySelector('[data-testid="batch-push-selected"]')?.disabled,
          engineRepair: Boolean(document.querySelector('[data-testid="batch-open-engine"]'))
        };
      })()`)
    }, 'M29 batch preflight shows real selection, ETA and engine gate', 8000)
    const dryRun = await evalJson(`(async () => {
      const res = await window.directStudio.callTool('batch_render_shots', {
        shotIds: ${JSON.stringify(m29ShotPrep.ids)},
        tier: 'draft', reuseUnchanged: true, dryRun: true, wait: false
      });
      return { ok: Boolean(res?.ok), data: res?.data || null, error: res?.error || '' };
    })()`)

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    await sleep(180)
    const batchOverflow = await evalJson(`(() => ({
      document: document.documentElement.scrollWidth - window.innerWidth,
      workflow: (document.querySelector('[data-testid="creation-workflow-bar"]')?.scrollWidth || 0) - (document.querySelector('[data-testid="creation-workflow-bar"]')?.clientWidth || 0),
      batch: (document.querySelector('[data-testid="creation-batch-bar"]')?.scrollWidth || 0) - (document.querySelector('[data-testid="creation-batch-bar"]')?.clientWidth || 0)
    }))()`)
    await restoreBaseViewport()
    await sleep(120)

    await clickSelector('[data-testid="creation-flow-storyboard"]')
    await waitFor(() => getRect('[data-testid="stage-view-canvas"]'), 'M29 switch view with checked shots', 6000)
    await openProduceStage()
    const selectionPreserved = await evalJson(`document.querySelector('[data-testid="creation-batch-bar"]')?.getAttribute('data-selected-count') === '2'`)

    await clickSelector(`.shot-card[data-shot-id="${m29ShotPrep.compareId}"]`)
    await waitFor(() => getRect('[data-testid="region-monitor"]'), 'M29 comparable shot monitor', 5000)
    await clickSelector('[data-testid="mv-group-compare"]')
    await clickSelector('[data-testid="btn-split-compare"]')
    const compareControls = await waitFor(async () => {
      return evalJson(`(() => {
        const controls = document.querySelector('[data-testid="take-compare-controls"]');
        const left = document.querySelector('[data-testid="compare-left-select"]');
        const right = document.querySelector('[data-testid="compare-right-select"]');
        if (!controls || !left || !right || left.value === right.value) return null;
        return {
          left: left.value,
          right: right.value,
          split: Boolean(document.querySelector('[data-testid="split-compare-stage"]')),
          keepNote: controls.textContent || ''
        };
      })()`)
    }, 'M29 compare selectors and split view', 6000)
    const firstCompareSide = await evalJson(`document.querySelector('[data-testid="compare-use-right"]')?.disabled ? 'left' : 'right'`)
    const secondCompareSide = firstCompareSide === 'left' ? 'right' : 'left'
    const selectCompareActive = async (side, takeId) => {
      await clickSelector(`[data-testid="compare-use-${side}"]`)
      return waitFor(async () => {
        return evalJson(`(async () => {
          const state = (await window.directStudio.callTool('get_studio_state', {}))?.data;
          const shot = state?.project?.shots?.find((item) => item.id === ${JSON.stringify(m29ShotPrep.compareId)});
          return shot?.activeTakeId === ${JSON.stringify(takeId)} ? { ok: true, count: shot.takes.length } : null;
        })()`)
      }, `M29 comparison ${side} becomes active without deleting takes`, 6000)
    }
    const activeFirst = await selectCompareActive(firstCompareSide, compareControls?.[firstCompareSide] || '')
    const activeSecond = await selectCompareActive(secondCompareSide, compareControls?.[secondCompareSide] || '')
    await clickSelector('[data-testid="mv-group-compare"]')
    await clickSelector('[data-testid="btn-split-compare"]')
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="take-compare-controls"]')`), 'M29 compare controls closed', 4000)

    await clickSelector('[data-testid="batch-push-selected"]')
    await waitFor(() => getRect('[data-testid="btn-toast-go-edit"]'), 'M29 selected shots pushed with real action toast', 10000)
    const pushedAudit = await evalJson(`(async () => {
      const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
      return ${JSON.stringify(m29ShotPrep.ids)}.every((id) => (project.clips || []).some((clip) => (clip.studioShotId || clip.studio_shot_id) === id));
    })()`)
    await clickSelector('[data-testid="btn-toast-go-edit"]')
    await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M29 push action opens editing timeline', 6000)
    await openProduceStage()
    await clickSelector('[data-testid="batch-clear-selection"]')
    const selectionCleared = await waitFor(
      () => evalJson(`!document.querySelector('[data-testid="creation-batch-bar"]')`),
      'M29 selection cleared',
      4000
    )

    m29Ok = Boolean(
      wizardAudit?.options === 3 && wizardAudit?.role === 'dialog' && wizardAudit?.modal === 'true' &&
      commercialOk && wizardEscape &&
      workflowAudit?.steps === 4 && workflowAudit?.shotCount >= 2 && workflowAudit?.timelineMatches && workflowAudit?.readyTimeline &&
      batchSelected?.ok && batchPreflight?.runDisabled && batchPreflight?.pushEnabled && batchPreflight?.engineRepair &&
      batchPreflight?.eta && dryRun?.ok && batchOverflow?.document <= 0 && batchOverflow?.workflow <= 1 && batchOverflow?.batch <= 1 &&
      selectionPreserved && compareControls?.split && activeFirst?.ok && activeSecond?.ok &&
      activeFirst?.count === m29ShotPrep.compareTakeCount && activeSecond?.count === m29ShotPrep.compareTakeCount &&
      pushedAudit && selectionCleared
    )
    m29Detail = `wizard=${wizardAudit?.options}/${wizardEscape}/${commercialOk} flow=${workflowAudit?.steps}/${workflowAudit?.timelineCount} batch(selected=${batchSelected?.ok},eta=${Boolean(batchPreflight?.eta)},dry=${dryRun?.ok},preserved=${selectionPreserved},overflow=${JSON.stringify(batchOverflow)}) compare=${activeFirst?.ok}/${activeSecond?.ok}/${activeFirst?.count} pushed=${pushedAudit} clear=${selectionCleared}`
  } catch (err) {
    m29Detail = err instanceof Error ? err.message : String(err)
  }
  assertCheck('M29_creation_task_storyboard_batch_and_take_workflow', m29Ok, m29Detail)

  // =========================================================================
  // 25. M30: Context Selection + Generative Entry + Sound Output Workflow
  // =========================================================================
  let m30Ok = false
  let m30Detail = ''
  try {
    await clickSelector('[data-testid="stage-edit"]')
    await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M30 edit timeline ready', 6000)
    const selectionPrep = await evalJson(`(async () => {
      const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
      const locked = new Set((project.tracks || []).filter((track) => track.locked).map((track) => track.name));
      const clips = (project.clips || []).filter((clip) =>
        ['video', 'audio'].includes(clip.kind) && !clip.freeze && Number(clip.duration) > 0 && !locked.has(clip.track)
      );
      const targets = clips.slice(0, 2);
      return {
        ids: targets.map((clip) => clip.id),
        videoId: clips.find((clip) => clip.kind === 'video')?.id || '',
        count: clips.length,
        secondTrack: targets[1]?.track || '',
        secondMidpoint: Number(targets[1]?.start || 0) + Number(targets[1]?.duration || 0) / 2
      };
    })()`)
    if (selectionPrep.ids.length !== 2 || !selectionPrep.videoId) throw new Error(`M30 needs two playable unlocked clips and one video: ${JSON.stringify(selectionPrep)}`)
    await evalJson(`(async () => {
      await window.directStudio.callTool('set_ui_state', { selected_clip_id: ${JSON.stringify(selectionPrep.ids[0])} });
      await window.directStudio.callTool('playback', { action: 'seek', time: ${JSON.stringify(selectionPrep.secondMidpoint)} });
    })()`)
    await waitFor(() => getRect('[data-testid="btn-clip-props"]'), 'M30 first clip selected through supported UI state', 5000)
    const resetM30Selection = async () => {
      const alreadySingle = await evalJson(`(async () => {
        if (document.querySelector('[data-testid="selection-context-panel"]')) return false;
        const workspace = await window.directStudio.callTool('get_workspace_state', {});
        return workspace?.data?.ui?.selected_clip_id === ${JSON.stringify(selectionPrep.ids[0])};
      })()`)
      if (alreadySingle) return
      await evalJson(`window.directStudio.callTool('set_ui_state', { selected_clip_id: ${JSON.stringify(selectionPrep.ids[0])} })`)
      await waitFor(() => evalJson(`!document.querySelector('[data-testid="selection-context-panel"]')`), 'M30 reset to one selected clip', 2500)
    }
    const multiSelected = await findAndClickTimelineClip(
      [selectionPrep.secondTrack],
      `(async () => {
        const panel = document.querySelector('[data-testid="selection-context-panel"]');
        if (panel?.getAttribute('data-selection-count') !== '2' || panel.getAttribute('data-can-retime') !== 'true') return null;
        const workspace = await window.directStudio.callTool('get_workspace_state', {});
        return workspace?.data?.ui?.selected_clip_id === ${JSON.stringify(selectionPrep.ids[1])} ? { ok: true } : null;
      })()`,
      { modifiers: 2, beforeClick: resetM30Selection, xOffsets: [560, 400, 260, 150, 60] }
    )
    if (!multiSelected) {
      const selectionAudit = await evalJson(`(async () => {
        const workspace = await window.directStudio.callTool('get_workspace_state', {});
        const panel = document.querySelector('[data-testid="selection-context-panel"]');
        return {
          primary: workspace?.data?.ui?.selected_clip_id || null,
          playhead: workspace?.data?.playback?.playhead,
          count: panel?.getAttribute('data-selection-count') || null,
          canRetime: panel?.getAttribute('data-can-retime') || null,
          zoom: document.querySelector('.timeline-zoom-slider')?.value || null
        };
      })()`)
      throw new Error(`M30 Ctrl-click did not select target clips: ${JSON.stringify({ ...selectionPrep, selectionAudit })}`)
    }
    const selectionPanel = await waitFor(
      () => evalJson(`(() => {
        const panel = document.querySelector('[data-testid="selection-context-panel"]');
        return panel?.getAttribute('data-selection-count') === '2' && panel.getAttribute('data-can-retime') === 'true'
          ? { ok: true, text: panel.textContent || '' }
          : null;
      })()`),
      'M30 multi-selection panel uses both selected clips',
      6000
    )

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    await sleep(180)
    const selectionOverflow = await evalJson(`(() => {
      const panel = document.querySelector('[data-testid="selection-context-panel"]');
      const inspector = document.querySelector('[data-testid="inspector-pane"]');
      return {
        document: document.documentElement.scrollWidth - window.innerWidth,
        panel: (panel?.scrollWidth || 0) - (panel?.clientWidth || 0),
        inspector: (inspector?.scrollWidth || 0) - (inspector?.clientWidth || 0)
      };
    })()`)
    await cdp.send('Emulation.clearDeviceMetricsOverride')

    const applySpeed = async (speed) => {
      await clickSelector('[data-testid="selection-speed-input"]')
      await pressKey({ key: 'a', code: 'KeyA', keyCode: 65, modifiers: 2 })
      await cdp.send('Input.insertText', { text: String(speed) })
      await clickSelector('[data-testid="selection-apply-speed"]')
      return waitFor(async () => {
        return evalJson(`(async () => {
          const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
          return ${JSON.stringify(selectionPrep.ids)}.every((id) => {
            const clip = (project.clips || []).find((item) => item.id === id);
            return clip && Math.abs(Number(clip.speed ?? 1) - ${speed}) < 0.0001;
          }) ? { ok: true } : null;
        })()`)
      }, `M30 apply speed ${speed} to both selected clips`, 6000)
    }
    const speedChanged = await applySpeed(1.25)
    const speedRestored = await applySpeed(1)

    await evalJson(`window.directStudio.callTool('set_ui_state', { selected_clip_id: ${JSON.stringify(selectionPrep.videoId)} })`)
    await waitFor(
      () => evalJson(`!document.querySelector('[data-testid="selection-context-panel"]') && Boolean(document.querySelector('[data-testid="inspector-tab-video"]'))`),
      'M30 single video selection restores generative inspector',
      5000
    )
    await clickSelector('[data-testid="btn-clip-props"]')
    await waitFor(() => getRect('[data-testid="inspector-gen-extend"]'), 'M30 generative extend entry', 4000)
    await clickSelector('[data-testid="inspector-gen-extend"]')
    const extendModal = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="select-v23-gen-action"]')?.value === 'extend_clip' && Boolean(document.querySelector('[data-testid="modal-timeline-generative"]'))`),
      'M30 extend opens existing generative modal',
      5000
    )
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="modal-timeline-generative"]')`), 'M30 extend modal closed', 4000)
    await clickSelector('[data-testid="btn-clip-props"]')
    await clickSelector('[data-testid="inspector-gen-retake"]')
    const retakeModal = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="select-v23-gen-action"]')?.value === 'dub_or_retake' && Boolean(document.querySelector('[data-testid="toggle-v23-gen-dry-run"]'))`),
      'M30 retake opens existing generative modal with dry-run',
      5000
    )
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    await waitFor(() => evalJson(`!document.querySelector('[data-testid="modal-timeline-generative"]')`), 'M30 retake modal closed', 4000)

    await clickSelector('[data-testid="stage-music"]')
    await waitFor(() => getRect('[data-testid="view-music-studio"]'), 'M30 music workspace', 8000)
    const soundTabsMusic = await evalJson(`document.querySelector('[data-testid="sound-task-music"]')?.getAttribute('aria-selected') === 'true'`)
    await clickSelector('[data-testid="sound-task-stems"]')
    const stemsOpened = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="music-tab-stems"]')?.getAttribute('aria-selected') === 'true' && Boolean(document.querySelector('[data-testid="music-post-drawer"]'))`),
      'M30 sound task opens existing stems drawer',
      5000
    )
    await clickSelector('[data-testid="music-drawer-close-btn"]')
    await clickSelector('[data-testid="sound-task-voice"]')
    await waitFor(() => getRect('[data-testid="view-voice-studio"]'), 'M30 voice workspace from shared task tabs', 8000)
    const soundTabsVoice = await evalJson(`document.querySelector('[data-testid="sound-task-voice"]')?.getAttribute('aria-selected') === 'true'`)

    const audioPath = join(REPO_ROOT, 'samples', 'audio-library', 'ui_success_sparkle.ogg')
    await clickSelector('[data-testid="voice-ref-input"]')
    await pressKey({ key: 'a', code: 'KeyA', keyCode: 65, modifiers: 2 })
    await cdp.send('Input.insertText', { text: audioPath })
    const outputStrip = await waitFor(
      () => evalJson(`(() => {
        const strip = document.querySelector('[data-testid="voice-output-strip"]');
        return strip && (strip.textContent || '').includes('ui_success_sparkle.ogg') ? { ok: true } : null;
      })()`),
      'M30 current audio output uses real existing file',
      5000
    )
    await clickSelector('[data-testid="voice-output-send-timeline"]')
    await waitFor(async () => {
      const rect = await getRect('[data-testid="timeline-canvas"]')
      return rect && rect.width > 0 && rect.height > 0 ? rect : null
    }, 'M30 voice output opens a visible timeline', 10000)
    let audioImported = null
    try {
      audioImported = await waitFor(async () => {
        return evalJson(`(async () => {
          const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
          const mediaResponse = await window.directStudio.callTool('list_media', {});
          const media = Array.isArray(mediaResponse?.data) ? mediaResponse.data : (mediaResponse?.data?.media || []);
          const asset = media.find((item) => String(item.path || item.filePath || '').toLowerCase().endsWith('ui_success_sparkle.ogg'));
          if (!asset) return null;
          return (project.clips || []).some((clip) => (clip.assetID || clip.asset_id) === asset.id) ? { ok: true } : null;
        })()`)
      }, 'M30 real audio imported and appended to timeline', DEFAULT_WAIT_MS)
    } catch (err) {
      const audioAudit = await evalJson(`(async () => {
        const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
        const mediaResponse = await window.directStudio.callTool('list_media', {});
        const media = Array.isArray(mediaResponse?.data) ? mediaResponse.data : (mediaResponse?.data?.media || []);
        return {
          assets: media.filter((item) => String(item.path || item.filePath || '').toLowerCase().endsWith('ui_success_sparkle.ogg')),
          recentClips: (project.clips || []).slice(-6).map((clip) => ({ id: clip.id, kind: clip.kind, track: clip.track, assetId: clip.assetID || clip.asset_id || null })),
          stage: document.querySelector('.dc-stage-btn.active')?.getAttribute('data-testid') || null
        };
      })()`)
      throw new Error(`${err instanceof Error ? err.message : String(err)} audit=${JSON.stringify(audioAudit)}`)
    }

    m30Ok = Boolean(
      selectionPanel?.ok && selectionOverflow?.document <= 0 && selectionOverflow?.panel <= 1 && selectionOverflow?.inspector <= 1 &&
      speedChanged?.ok && speedRestored?.ok && extendModal && retakeModal &&
      soundTabsMusic && stemsOpened && soundTabsVoice && outputStrip?.ok && audioImported?.ok
    )
    m30Detail = `selection=2 speed=${speedChanged?.ok}/${speedRestored?.ok} overflow=${JSON.stringify(selectionOverflow)} generative=${extendModal}/${retakeModal} sound=${soundTabsMusic}/${stemsOpened}/${soundTabsVoice} output=${outputStrip?.ok}/${audioImported?.ok}`
  } catch (err) {
    m30Detail = err instanceof Error ? err.message : String(err)
    await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {})
  }
  assertCheck('M30_selection_generative_entry_and_sound_output', m30Ok, m30Detail)

  // =========================================================================
  // 26. M28: Shared Preflight + Actionable Render/Export/Download Task Center
  // =========================================================================
  let m28CoreOk = false
  let m28DownloadOk = false
  let m28Detail = ''
  let m28CoreTmpDir = ''
  let m28ActiveJobId = ''
  let m28ExportJobIds = []
  try {
    await openProduceStage()
    await dismissAnyTelaWizard()
    await waitFor(() => getRect('[data-testid="btn-shot-preflight"]'), 'M28 shot preflight toggle', 8000)
    await clickSelector('[data-testid="btn-shot-preflight"]')
    const shotPreflight = await waitFor(async () => {
      return evalJson(`(() => {
        const panel = document.querySelector('[data-testid="shot-preflight-panel"]');
        if (!panel) return null;
        const items = Array.from(panel.querySelectorAll('.inspector-preflight-item'));
        const target = items[0]?.querySelector('b')?.textContent?.trim() || '';
        const spec = items[1]?.querySelector('b')?.textContent?.trim() || '';
        const etaRoot = document.querySelector('[data-testid="shot-preflight-eta"]');
        const eta = etaRoot?.querySelector('b')?.textContent?.trim() || '';
        const etaSource = etaRoot?.querySelector('small')?.textContent?.trim() || '';
        if (!target || !/\\d+×\\d+/.test(spec) || !eta || /正在|Loading/i.test(eta)) return null;
        return {
          target,
          spec,
          eta,
          etaSource,
          itemCount: items.length,
          engineAction: Boolean(document.querySelector('[data-testid="btn-shot-preflight-engine"]'))
        };
      })()`)
    }, 'M28 shot target/spec/dependency/ETA resolved', 8000)
    await saveWindowScreenshot('m28_shot_preflight.png')

    let preflightSettingsOk = true
    if (shotPreflight?.engineAction) {
      await clickSelector('[data-testid="btn-shot-preflight-engine"]')
      await waitFor(
        () => evalJson(`document.querySelector('[data-testid="settings-tab-tela"]')?.getAttribute('aria-selected') === 'true'`),
        'M28 preflight opens engine settings',
        5000
      )
      await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
      preflightSettingsOk = await waitFor(
        () => evalJson(`!document.querySelector('.settings-modal')`),
        'M28 engine settings closed with Escape',
        5000
      )
    }

    await clickSelector('[data-testid="stage-edit"]')
    await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M28 editing project before export', 6000)
    m28CoreTmpDir = join(tmpdir(), `directcut_m28_export_${Date.now()}_${process.pid}`)
    mkdirSync(m28CoreTmpDir, { recursive: true })
    const m28ExportPrep = await evalJson(`(async () => {
      const current = (await window.directStudio.callTool('get_project', {}))?.data || {};
      const hasPlayableClip = Array.isArray(current.clips) && current.clips.some((clip) => Number(clip.duration) > 0);
      if (!hasPlayableClip) {
        const added = await window.directStudio.callTool('add_solid', { color: '#24364B', start: 0, duration: 2, track: 'V1' });
        if (!added?.ok) return { ok: false, reason: 'timeline_fixture_failed', added };
      }
      const tmpRoom = ${JSON.stringify(join(m28CoreTmpDir, 'm28_src.room'))};
      await window.directStudio.callTool('save_project', { path: tmpRoom });
      const readRes = await window.directCut.readRoomFile(tmpRoom);
      return readRes?.content ? { ok: true, roomJson: readRes.content } : { ok: false };
    })()`)
    if (!m28ExportPrep?.ok) throw new Error('M28 could not prepare canonical room JSON')

    await clickSelector('[data-testid="statusbar-task-center"]')
    await waitFor(() => getRect('[data-testid="task-center-panel"]'), 'M28 task center open', 5000)
    await clickSelector('[data-testid="task-filter-export"]')
    const activeExport = await evalJson(`(async () => {
      const ids = [];
      for (const name of ['m28_active_1', 'm28_active_2', 'm28_active_3']) {
        const q = await window.directCut.enqueueExport(${JSON.stringify(m28ExportPrep.roomJson)}, {
          format: 'mp4', codec: 'h264', width: 3840, height: 2160, fps: 60,
          rangeOnly: false, quality: 'high', noAudio: false,
          suggestedName: name, outputPath: ${JSON.stringify(m28CoreTmpDir)} + '/' + name + '.mp4'
        });
        ids.push(q?.jobId || q?.job?.jobId || '');
      }
      return { ok: ids.every(Boolean), ids };
    })()`)
    m28ExportJobIds = activeExport?.ids || []
    m28ActiveJobId = m28ExportJobIds[0] || ''
    if (!activeExport?.ok || m28ExportJobIds.length !== 3) throw new Error('M28 active exports were not queued')

    const activeTask = await waitFor(async () => {
      return evalJson(`(() => {
        const ids = ${JSON.stringify(m28ExportJobIds)};
        const row = Array.from(document.querySelectorAll('[data-testid="task-center-list"] .dc-task-row'))
          .find((el) => ids.includes((el.getAttribute('data-task-key') || '').replace(/^export:/, '')) && el.querySelector('[data-task-action="cancel"]'));
        const cancel = row?.querySelector('[data-task-action="cancel"]');
        if (!row || !cancel) return null;
        return {
          jobId: (row.getAttribute('data-task-key') || '').replace(/^export:/, ''),
          status: row.querySelector('.dc-task-status')?.textContent || '',
          progress: row.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow') || '',
          meta: row.querySelector('.dc-task-meta')?.textContent || '',
          exportCount: document.querySelector('[data-testid="task-filter-export"] .dc-task-tab-badge')?.textContent || '0'
        };
      })()`)
    }, 'M28 active export exposes real state/progress/stage and cancel', 12000, 40)
    m28ActiveJobId = activeTask?.jobId || m28ActiveJobId

    await clickSelector('[data-testid="task-filter-download"]')
    const filteredEmpty = await waitFor(
      () => evalJson(`(() => {
        const empty = document.querySelector('[data-testid="task-center-filter-empty"]');
        const exportCount = document.querySelector('[data-testid="task-filter-export"] .dc-task-tab-badge')?.textContent || '0';
        return empty && Number(exportCount) >= 1 ? { ok: true, exportCount } : null;
      })()`),
      'M28 empty category preserves export records',
      5000
    )
    await clickSelector('[data-testid="task-filter-export"]')
    await clickSelector(`[data-task-key="export:${m28ActiveJobId}"] [data-task-action="cancel"]`)
    const cancelledExport = await waitFor(async () => {
      return evalJson(`(async () => {
        const q = await window.directCut.getExportQueue();
        const job = q.find((item) => item.jobId === ${JSON.stringify(m28ActiveJobId)});
        return job?.status === 'cancelled' ? { ok: true, status: job.status } : null;
      })()`)
    }, 'M28 active export cancelled through task center', 120000)
    await evalJson(`(async () => {
      for (const id of ${JSON.stringify(m28ExportJobIds)}) await window.directCut.cancelExportJob?.(id);
    })()`)
    const settledExports = await waitFor(async () => {
      return evalJson(`(async () => {
        const q = await window.directCut.getExportQueue();
        const jobs = q.filter((job) => ${JSON.stringify(m28ExportJobIds)}.includes(job.jobId));
        return jobs.length === 3 && jobs.every((job) => ['done', 'failed', 'cancelled'].includes(job.status)) ? { ok: true } : null;
      })()`)
    }, 'M28 remaining exports settled before failure fixture', 120000)
    m28ActiveJobId = ''

    const failedExport = await evalJson(`(async () => {
      const q = await window.directCut.enqueueExport(${JSON.stringify(m28ExportPrep.roomJson)}, {
        format: 'mp4', codec: 'h264', width: 640, height: 360, fps: 24,
        rangeOnly: false, quality: 'high', noAudio: true,
        suggestedName: 'm28_failed', outputPath: ${JSON.stringify(m28CoreTmpDir)}
      });
      return { ok: Boolean(q?.ok), jobId: q?.jobId || q?.job?.jobId || '' };
    })()`)
    if (!failedExport?.ok || !failedExport.jobId) throw new Error('M28 controlled failed export was not queued')
    const failedTask = await waitFor(async () => {
      return evalJson(`(() => {
        const row = Array.from(document.querySelectorAll('[data-testid="task-center-list"] .dc-task-row'))
          .find((el) => el.getAttribute('data-task-key') === ${JSON.stringify(`export:${failedExport.jobId}`)});
        if (!row || row.getAttribute('data-task-attention') !== 'true') return null;
        const failure = row.querySelector('.dc-task-failure');
        if (!failure) return null;
        return {
          status: row.querySelector('.dc-task-status')?.textContent || '',
          title: failure.querySelector('.dc-task-failure-title')?.textContent || '',
          detail: failure.textContent || '',
          locate: Boolean(row.querySelector('[data-task-action="locate"]')),
          retry: Boolean(row.querySelector('[data-task-action="retry"]')),
          badge: Boolean(document.querySelector('[data-testid="statusbar-task-attention-badge"]'))
        };
      })()`)
    }, 'M28 controlled export failure has plain-language explanation', 60000, 80)

    await clickSelector(`[data-task-key="export:${failedExport.jobId}"] [data-task-action="locate"]`)
    const taskLocateOk = await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="export-modal"]')) && !document.querySelector('[data-testid="task-center-panel"]')`),
      'M28 failed export locates Delivery',
      6000
    )
    await clickSelector('[data-testid="statusbar-task-center"]')
    await waitFor(() => getRect('[data-testid="task-center-panel"]'), 'M28 task center reopened', 5000)
    await pressKey({ key: 'Escape', code: 'Escape', keyCode: 27 })
    const taskEscapeOk = await waitFor(
      () => evalJson(`!document.querySelector('[data-testid="task-center-panel"]')`),
      'M28 task center closes with Escape',
      5000
    )
    await evalJson(`window.directCut.clearFinishedExports && window.directCut.clearFinishedExports()`)

    await clickSelector('.dc-tab-add-btn')
    await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M28 new empty editing project', 6000)
    const m28NewTab = await waitFor(
      () => evalJson(`(() => {
        const active = document.querySelector('.dc-tab-pill.active .dc-tab-title')?.textContent || '';
        return /^Untitled/.test(active) ? { ok: true, active } : null;
      })()`),
      'M28 new project button activates an untitled tab',
      5000
    )
    if (!m28NewTab?.ok) throw new Error('M28 new project did not activate')
    const m28Cleared = await evalJson(`(async () => {
      const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
      const clipIds = Array.isArray(project.clips) ? project.clips.map((clip) => clip.id).filter(Boolean) : [];
      if (clipIds.length === 0) return { ok: true, removed: 0 };
      const removed = await window.directStudio.callTool('delete_clips', { clip_ids: clipIds, ripple: false });
      return { ok: Boolean(removed?.ok), removed: clipIds.length };
    })()`)
    if (!m28Cleared?.ok) throw new Error('M28 could not clear the new project timeline')
    await waitFor(
      () => evalJson(`(async () => {
        const project = (await window.directStudio.callTool('get_project', {}))?.data || {};
        return Array.isArray(project.clips) && project.clips.length === 0;
      })()`),
      'M28 new project timeline is genuinely empty',
      5000
    )
    await clickSelector('[data-testid="stage-deliver"]')
    await waitFor(() => getRect('[data-testid="export-modal"]'), 'M28 empty project Delivery', 6000)
    const emptyExport = await waitFor(async () => {
      return evalJson(`(() => {
        const timeline = document.querySelector('[data-preflight-index="0"]');
        const output = document.querySelector('[data-preflight-index="1"]');
        const button = document.querySelector('[data-testid="btn-export-start"]');
        if (!timeline || !output || !button) return null;
        return {
          timelineState: timeline.getAttribute('data-preflight-state'),
          outputState: output.getAttribute('data-preflight-state'),
          disabled: Boolean(button.disabled),
          title: button.getAttribute('title') || ''
        };
      })()`)
    }, 'M28 empty timeline preflight state', 5000)

    m28CoreOk = Boolean(
      shotPreflight?.itemCount >= 4 && shotPreflight?.etaSource && preflightSettingsOk &&
      activeTask?.progress !== '' && activeTask?.meta && Number(activeTask?.exportCount) >= 1 &&
      filteredEmpty?.ok && cancelledExport?.ok && settledExports?.ok &&
      failedTask?.title && failedTask?.detail && failedTask?.locate && !failedTask?.retry && failedTask?.badge &&
      taskLocateOk && taskEscapeOk &&
      emptyExport?.timelineState === 'warn' && emptyExport?.disabled && emptyExport?.title &&
      ['pending', 'ok', 'warn'].includes(emptyExport?.outputState || '')
    )
    m28Detail += `preflight=${shotPreflight?.itemCount}/${shotPreflight?.eta}/${Boolean(shotPreflight?.etaSource)} settings=${preflightSettingsOk} export(active=${activeTask?.status}@${activeTask?.progress}%,emptyFilter=${filteredEmpty?.ok},cancel=${cancelledExport?.ok},failed=${failedTask?.title?.trim()},locate=${taskLocateOk},escape=${taskEscapeOk}) emptyTimeline=${emptyExport?.timelineState}/${emptyExport?.disabled} output=${emptyExport?.outputState}`
  } catch (err) {
    m28Detail += ` coreErr=${err instanceof Error ? err.message : String(err)}`
    const queueDebug = await evalJson(`(async () => {
      const q = await window.directCut.getExportQueue();
      return q.map((job) => ({ id: job.jobId, status: job.status, stage: job.stage, error: job.error || '', outputPath: job.outputPath || '' }));
    })()`).catch(() => [])
    if (queueDebug.length > 0) m28Detail += ` queue=${JSON.stringify(queueDebug).slice(0, 1200)}`
  } finally {
    if (m28ExportJobIds.length > 0) {
      await evalJson(`(async () => {
        for (const id of ${JSON.stringify(m28ExportJobIds)}) await window.directCut.cancelExportJob?.(id);
      })()`).catch(() => {})
      await sleep(250)
    }
    await evalJson(`window.directCut.clearFinishedExports && window.directCut.clearFinishedExports()`).catch(() => {})
    if (m28CoreTmpDir) await rmDirWithRetry(m28CoreTmpDir)
  }

  let m28DownloadSpawned = null
  let m28DownloadCdp = null
  let m28DownloadServer = null
  let m28DownloadModelsDir = ''
  try {
    const payload = Buffer.alloc(4 * 1024 * 1024 + 137)
    let chunkDelayMs = 20
    m28DownloadServer = http.createServer((req, res) => {
      const total = payload.length
      const baseHeaders = {
        'Content-Type': 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store'
      }
      if (req.method === 'HEAD') {
        res.writeHead(200, { ...baseHeaders, 'Content-Length': total })
        res.end()
        return
      }
      let start = 0
      let end = total - 1
      const range = /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range || ''))
      if (range) {
        start = Number(range[1])
        if (range[2]) end = Number(range[2])
        end = Math.min(end, total - 1)
        if (start > end || start >= total) {
          res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${total}` })
          res.end()
          return
        }
      }
      res.writeHead(range ? 206 : 200, {
        ...baseHeaders,
        'Content-Length': end - start + 1,
        ...(range ? { 'Content-Range': `bytes ${start}-${end}/${total}` } : {})
      })
      let offset = start
      let timer = null
      const writeNext = () => {
        if (res.destroyed || res.writableEnded) return
        const next = Math.min(end + 1, offset + 16 * 1024)
        res.write(payload.subarray(offset, next))
        offset = next
        if (offset > end) {
          res.end()
          return
        }
        timer = setTimeout(writeNext, chunkDelayMs)
      }
      res.on('close', () => {
        if (timer) clearTimeout(timer)
      })
      writeNext()
    })
    await new Promise((resolveListen, rejectListen) => {
      m28DownloadServer.once('error', rejectListen)
      m28DownloadServer.listen(0, '127.0.0.1', resolveListen)
    })
    const downloadAddress = m28DownloadServer.address()
    const downloadPort = typeof downloadAddress === 'object' && downloadAddress ? downloadAddress.port : 0
    if (!downloadPort) throw new Error('M28 local download fixture did not bind a port')
    m28DownloadModelsDir = join(tmpdir(), `directcut_m28_models_${Date.now()}_${process.pid}`)
    mkdirSync(m28DownloadModelsDir, { recursive: true })
    m28DownloadSpawned = await launchIsolatedDesktopForCdp({
      DIRECTCUT_MODEL_BASE_URL: `http://127.0.0.1:${downloadPort}`,
      DIRECTCUT_MODELS_DIR: m28DownloadModelsDir,
      DIRECTCUT_MCP_PORT: String(await getFreePort())
    })
    m28DownloadCdp = new CdpClient(m28DownloadSpawned.pageWsUrl)
    await m28DownloadCdp.connect()
    await m28DownloadCdp.send('Runtime.enable')
    await m28DownloadCdp.send('Page.enable')
    const downloadEval = async (expr) => {
      const r = await m28DownloadCdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
      return r.result ? r.result.value : undefined
    }
    const downloadClick = async (selector) => {
      const rect = await waitFor(async () => downloadEval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el || el.disabled) return null;
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
      })()`), `M28 download clickable ${selector}`, 8000)
      await m28DownloadCdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(rect.x), y: Math.round(rect.y), button: 'none', clickCount: 0 })
      await m28DownloadCdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(rect.x), y: Math.round(rect.y), button: 'left', buttons: 1, clickCount: 1 })
      await m28DownloadCdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(rect.x), y: Math.round(rect.y), button: 'left', buttons: 0, clickCount: 1 })
      await sleep(120)
    }
    const downloadEscape = async () => {
      await m28DownloadCdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      await m28DownloadCdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    }

    await waitFor(() => downloadEval(`Boolean(document.querySelector('[data-testid="statusbar-task-center"]'))`), 'M28 download shell ready', 20000)
    await downloadEval(`document.querySelector('[data-testid="tela-wizard-dismiss"]')?.click()`)
    await downloadClick('[data-testid="statusbar-task-center"]')
    await waitFor(
      () => downloadEval(`document.querySelector('[data-testid="statusbar-task-center"]')?.getAttribute('aria-expanded') === 'true' && Boolean(document.querySelector('[data-testid="task-filter-download"]'))`),
      'M28 download task center actually open',
      8000
    )
    await downloadClick('[data-testid="task-filter-download"]')
    await waitFor(
      () => downloadEval(`document.querySelector('[data-testid="task-filter-download"]')?.getAttribute('aria-selected') === 'true'`),
      'M28 download category selected',
      5000
    )
    await downloadEval(`(() => {
      window.__m28DownloadPromise = Promise.resolve(window.directCut.downloadModel?.('slimsam-77-encoder')).catch(() => null);
      return true;
    })()`)
    const downloadRow = `[data-testid="task-center-list"] [data-task-kind="download"]`
    await waitFor(() => downloadEval(`Boolean(document.querySelector('${downloadRow} [data-task-action="pause"]'))`), 'M28 local model download active', 12000)
    await downloadClick(`${downloadRow} [data-task-action="pause"]`)
    const downloadPaused = await waitFor(
      () => downloadEval(`(() => {
        const row = document.querySelector('${downloadRow}');
        return row?.querySelector('[data-task-action="resume"]') && /已暂停|Paused/.test(row.textContent || '') ? { ok: true } : null;
      })()`),
      'M28 local model download paused through task center',
      8000
    )
    await downloadClick(`${downloadRow} [data-task-action="resume"]`)
    const downloadFailed = await waitFor(
      () => downloadEval(`(() => {
        const row = document.querySelector('${downloadRow}');
        if (!row || row.getAttribute('data-task-attention') !== 'true') return null;
        const failure = row.querySelector('.dc-task-failure');
        if (!failure || !/文件校验未通过|File verification failed/.test(failure.textContent || '')) return null;
        return {
          title: failure.querySelector('.dc-task-failure-title')?.textContent?.trim() || '',
          raw: failure.querySelector('pre')?.textContent || '',
          retry: Boolean(row.querySelector('[data-task-action="retry"]')),
          badge: Boolean(document.querySelector('[data-testid="statusbar-task-attention-badge"]'))
        };
      })()`),
      'M28 local model checksum failure explained',
      40000,
      80
    )
    chunkDelayMs = 90
    await downloadClick(`${downloadRow} [data-task-action="retry"]`)
    await waitFor(() => downloadEval(`Boolean(document.querySelector('${downloadRow} [data-task-action="cancel"]'))`), 'M28 failed download retry active', 8000)
    await downloadClick(`${downloadRow} [data-task-action="cancel"]`)
    const downloadCancelled = await waitFor(
      () => downloadEval(`/已取消|Cancelled/.test(document.querySelector('${downloadRow}')?.textContent || '') ? { ok: true } : null`),
      'M28 retried download cancelled',
      8000
    )
    await downloadClick(`${downloadRow} [data-task-action="locate"]`)
    const downloadLocate = await waitFor(
      () => downloadEval(`document.querySelector('[data-testid="settings-tab-models"]')?.getAttribute('aria-selected') === 'true' ? { ok: true } : null`),
      'M28 local model task locates model settings',
      6000
    )
    await downloadEscape()
    const downloadSettingsClosed = await waitFor(
      () => downloadEval(`!document.querySelector('.settings-modal')`),
      'M28 model settings closed with Escape',
      5000
    )
    m28DownloadOk = Boolean(
      downloadPaused?.ok && downloadFailed?.retry && downloadFailed?.badge && /SHA256_MISMATCH/.test(downloadFailed?.raw || '') &&
      downloadCancelled?.ok && downloadLocate?.ok && downloadSettingsClosed
    )
    m28Detail += ` download(pause=${downloadPaused?.ok},failure=${downloadFailed?.title},retry=${downloadFailed?.retry},cancel=${downloadCancelled?.ok},locate=${downloadLocate?.ok})`
  } catch (err) {
    m28Detail += ` downloadErr=${err instanceof Error ? err.message : String(err)}`
    const downloadDebug = m28DownloadCdp ? await m28DownloadCdp.send('Runtime.evaluate', {
      expression: `(() => {
        const button = document.querySelector('[data-testid="statusbar-task-center"]');
        const r = button?.getBoundingClientRect();
        const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
        return {
          ready: document.readyState,
          button: Boolean(button),
          expanded: button?.getAttribute('aria-expanded') || '',
          panel: Boolean(document.querySelector('[data-testid="task-center-panel"]')),
          downloadTab: Boolean(document.querySelector('[data-testid="task-filter-download"]')),
          wizard: Boolean(document.querySelector('[data-testid="tela-first-run-wizard"]')),
          hit: hit?.closest('[data-testid]')?.getAttribute('data-testid') || hit?.tagName || ''
        };
      })()`,
      returnByValue: true
    }).catch(() => null) : null
    const downloadState = downloadDebug?.result?.value || null
    if (downloadState) m28Detail += ` downloadState=${JSON.stringify(downloadState)}`
  } finally {
    if (m28DownloadCdp) {
      await m28DownloadCdp.send('Browser.close', {}, 2000).catch(() => {})
      m28DownloadCdp.close()
    }
    if (m28DownloadSpawned) {
      await sleep(200)
      killSpawnedDesktop(m28DownloadSpawned.child)
      if (!KEEP_ARTIFACTS) {
        await rmDirWithRetry(m28DownloadSpawned.userDataDir)
        await rmDirWithRetry(m28DownloadSpawned.isolatedCacheDir)
      }
    }
    if (m28DownloadServer) {
      await new Promise((resolveClose) => {
        m28DownloadServer.close(() => resolveClose())
        m28DownloadServer.closeAllConnections?.()
      })
    }
    if (!KEEP_ARTIFACTS && m28DownloadModelsDir) await rmDirWithRetry(m28DownloadModelsDir)
  }

  assertCheck(
    'M28_shared_preflight_and_actionable_task_center',
    m28CoreOk && m28DownloadOk,
    `core=${m28CoreOk} download=${m28DownloadOk} ${m28Detail}`
  )

  // =========================================================================
  // 28. M31: Purpose-led Delivery + Real Export QA + Repair Preview + History
  // =========================================================================
  let m31Ok = false
  let m31Detail = ''
  let m31TmpDir = ''
  let m31JobId = ''
  try {
    m31TmpDir = join(tmpdir(), `directcut_m31_delivery_${Date.now()}_${process.pid}`)
    mkdirSync(m31TmpDir, { recursive: true })
    await clickSelector('[data-testid="stage-edit"]')
    await waitFor(() => getRect('[data-testid="timeline-canvas"]'), 'M31 edit fixture ready', 6000)
    const m31Fixture = await evalJson(`(async () => {
      localStorage.setItem('directcut.lastExportDir', ${JSON.stringify(m31TmpDir)});
      const current = (await window.directStudio.callTool('get_project', {}))?.data || {};
      const clipIds = (current.clips || []).map((clip) => clip.id).filter(Boolean);
      if (clipIds.length > 0) {
        const removed = await window.directStudio.callTool('delete_clips', { clip_ids: clipIds, ripple: false });
        if (!removed?.ok) return { ok: false, stage: 'delete', removed };
      }
      const added = await window.directStudio.callTool('add_solid', { color: '#FFFFFF', start: 0, duration: 1, track: 'V1' });
      return { ok: Boolean(added?.ok), added };
    })()`)
    if (!m31Fixture?.ok) throw new Error(`M31 timeline fixture failed: ${JSON.stringify(m31Fixture)}`)

    await clickSelector('[data-testid="stage-deliver"]')
    await waitFor(() => getRect('[data-testid="delivery-output-summary"]'), 'M31 delivery summary mounted', 8000)
    await clickSelector('[data-testid="export-filename-input"]')
    await pressKey({ key: 'a', code: 'KeyA', keyCode: 65, modifiers: 2 })
    await cdp.send('Input.insertText', { text: 'm31_delivery' })
    const summaryReady = await waitFor(
      () => evalJson(`(() => {
        const summary = document.querySelector('[data-testid="delivery-output-summary"]');
        const text = summary?.textContent || '';
        return summary?.getAttribute('data-output-state') === 'ready' && text.includes('m31_delivery.mp4') && text.includes('1.00s')
          ? { ok: true, text }
          : null;
      })()`),
      'M31 summary binds real filename, duration and temporary output directory',
      6000
    )
    const advancedInitiallyClosed = await evalJson(`document.querySelector('[data-testid="delivery-advanced-codecs"]')?.open === false`)
    await clickSelector('[data-testid="export-preset-vertical_916"]')
    const purposeApplied = await waitFor(
      () => evalJson(`(() => {
        const card = document.querySelector('[data-testid="export-preset-vertical_916"]');
        const summary = document.querySelector('[data-testid="delivery-output-summary"]');
        return card?.getAttribute('aria-pressed') === 'true' && (summary?.textContent || '').includes('1080×1920') && (summary?.textContent || '').includes('MP4')
          ? { ok: true }
          : null;
      })()`),
      'M31 vertical purpose drives real output dimensions',
      5000
    )
    await clickSelector('[data-testid="btn-export-start"]')
    const exportDone = await waitFor(async () => {
      return evalJson(`(async () => {
        const jobs = await window.directCut.getExportQueue?.() || [];
        const job = jobs.find((item) => item.filename === 'm31_delivery.mp4');
        if (job?.status === 'failed') throw new Error('M31 export failed: ' + (job.error || job.stage));
        if (job?.status === 'done' && (job.width !== 1080 || job.height !== 1920)) {
          throw new Error('M31 purpose dimensions mismatch: ' + job.width + 'x' + job.height);
        }
        return job?.status === 'done' ? { ok: true, job } : null;
      })()`)
    }, 'M31 real export completes with purpose-selected 1080x1920 dimensions', 120000, 200)
    m31JobId = exportDone.job.jobId
    const outputPath = exportDone.job.outputPath
    const historyConfirmed = await waitFor(
      () => evalJson(`(() => {
        const row = document.querySelector('[data-testid="delivery-history-row"][data-job-id=${JSON.stringify(m31JobId)}]');
        const state = row?.querySelector('[data-testid="delivery-history-file-state"]');
        const locate = row?.querySelector('[data-testid="delivery-history-locate"]');
        return state?.getAttribute('data-file-state') === 'confirmed' && locate && !locate.disabled ? { ok: true } : null;
      })()`),
      'M31 delivery history confirms the real exported file',
      8000
    )
    const clipsBeforeRepair = await evalJson(`(async () => JSON.stringify(((await window.directStudio.callTool('get_project', {}))?.data || {}).clips || []))()`)

    await clickSelector('[data-testid="export-run-qa"]')
    const qaResult = await waitFor(
      () => evalJson(`(() => {
        const report = document.querySelector('[data-testid="export-qa-report"]');
        return report?.getAttribute('data-qa-status') === 'review' && report.querySelectorAll('[data-testid="delivery-qa-issue"]').length > 0
          ? { ok: true, text: report.textContent || '' }
          : null;
      })()`),
      'M31 real QA returns a plain-language review with issue evidence',
      60000
    )
    if (!qaResult.text.includes(outputPath)) throw new Error('M31 QA report is not bound to the exported file')
    await clickSelector('[data-testid="delivery-repair-preview-toggle"]')
    const repairPathReady = await waitFor(
      () => evalJson(`document.querySelector('[data-testid="forensic-path-input"]')?.value === ${JSON.stringify(outputPath)}`),
      'M31 repair preview uses the exact QA output',
      5000
    )
    const repairDisabledBefore = await evalJson(`Boolean(document.querySelector('[data-testid="forensic-repair-btn"]')?.disabled)`)
    await clickSelector('[data-testid="forensic-dryrun-btn"]')
    const repairPreview = await waitFor(
      () => evalJson(`(() => {
        const result = document.querySelector('[data-testid="forensic-loop-summary"]');
        const planned = Number(result?.getAttribute('data-planned-count') || 0);
        return result?.getAttribute('data-dry-run') === 'true' && planned > 0 && document.querySelector('[data-testid="forensic-score-compare"]')
          ? { ok: true, planned }
          : null;
      })()`),
      'M31 repair dry-run returns planned actions and before/after scores',
      60000
    )
    const repairEnabledAfter = await evalJson(`document.querySelector('[data-testid="forensic-repair-btn"]')?.disabled === false`)
    const clipsAfterRepair = await evalJson(`(async () => JSON.stringify(((await window.directStudio.callTool('get_project', {}))?.data || {}).clips || []))()`)
    const dryRunPreservedProject = clipsBeforeRepair === clipsAfterRepair

    const qaLocate = await evalJson(`(() => {
      const button = document.querySelector('[data-testid="delivery-qa-locate-0"]');
      return button ? { ok: true, time: Number(button.getAttribute('data-time-sec')) } : null;
    })()`)
    if (qaLocate) {
      await clickSelector('[data-testid="delivery-qa-locate-0"]')
      await waitFor(
        () => evalJson(`document.querySelector('[data-testid="stage-edit"]')?.classList.contains('active') && (document.querySelector('[data-testid="timeline-canvas"]')?.getBoundingClientRect().width || 0) > 0`),
        'M31 QA issue locates the editing timeline',
        5000
      )
    }

    rmSync(outputPath, { force: true })
    await clickSelector('[data-testid="stage-deliver"]')
    const historyMissing = await waitFor(
      () => evalJson(`(() => {
        const row = document.querySelector('[data-testid="delivery-history-row"][data-job-id=${JSON.stringify(m31JobId)}]');
        const state = row?.querySelector('[data-testid="delivery-history-file-state"]');
        const locate = row?.querySelector('[data-testid="delivery-history-locate"]');
        return state?.getAttribute('data-file-state') === 'missing' && locate?.disabled ? { ok: true } : null;
      })()`),
      'M31 remount rechecks and disables a missing delivered file',
      8000
    )
    m31Ok = Boolean(
      summaryReady?.ok && advancedInitiallyClosed && purposeApplied?.ok && exportDone?.ok && historyConfirmed?.ok &&
      qaResult?.ok && repairPathReady && repairDisabledBefore && repairPreview?.ok && repairEnabledAfter && dryRunPreservedProject &&
      qaLocate?.ok && historyMissing?.ok
    )
    m31Detail = `purpose=${purposeApplied?.ok} advancedClosed=${advancedInitiallyClosed} export=${exportDone?.ok} history=${historyConfirmed?.ok}/${historyMissing?.ok} qa=${qaResult?.ok} repair=${repairDisabledBefore}/${repairPreview?.planned}/${repairEnabledAfter} dryRunPreserved=${dryRunPreservedProject} locate=${qaLocate?.ok}`
  } catch (err) {
    m31Detail = err instanceof Error ? err.message : String(err)
  } finally {
    if (m31JobId) await evalJson(`window.directCut.cancelExportJob?.(${JSON.stringify(m31JobId)})`).catch(() => {})
    if (m31TmpDir) rmSync(m31TmpDir, { recursive: true, force: true })
  }
  assertCheck('M31_purpose_delivery_qa_repair_preview_and_history', m31Ok, m31Detail)

  const promptInputResult = await runPromptInputChecks()
  assertCheck('M33_prompt_input_clear_context_paste_and_native_save', promptInputResult.ok, promptInputResult.detail)

  const canvasImagePasteResult = await runCanvasImagePasteChecks()
  assertCheck('M34_canvas_clipboard_images_dedupe_select_and_single_undo', canvasImagePasteResult.ok, canvasImagePasteResult.detail)

  async function runCanvasRecoveryChecks() {
  // M32: real failed render-job recovery without touching the user's engine config
  let m32Spawned = null
  let m32Cdp = null
  let m32Ok = false
  let m32Detail = ''
  try {
    m32Spawned = await launchIsolatedDesktopForCdp({
      DIRECTCUT_TELA_EXE: process.execPath,
      DIRECTCUT_MCP_PORT: String(await getFreePort())
    })
    m32Cdp = new CdpClient(m32Spawned.pageWsUrl)
    await m32Cdp.connect()
    await m32Cdp.send('Runtime.enable')
    const recoveryRuntimeErrors = []
    m32Cdp.on('Runtime.exceptionThrown', (params) => recoveryRuntimeErrors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'unknown'))
    m32Cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') recoveryRuntimeErrors.push((params.args || []).map((arg) => arg.value || arg.description || '').join(' '))
    })
    const recoveryEval = async (expression) => {
      const response = await m32Cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || 'M32 evaluation failed')
      return response.result?.value
    }
    const recoveryWait = async (predicate, description, timeoutMs = 15000) => {
      const deadline = Date.now() + timeoutMs
      let last = null
      while (Date.now() < deadline) {
        last = await predicate()
        if (last) return last
        await sleep(160)
      }
      throw new Error(`M32 timed out: ${description}; last=${JSON.stringify(last)}`)
    }
    const recoveryClick = async (selector) => {
      const rect = await recoveryWait(() => recoveryEval(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!element || element.disabled) return null;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
      })()`), `click ${selector}`, 8000)
      await m32Cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x, y: rect.y, button: 'none', buttons: 0 })
      await m32Cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', buttons: 1, clickCount: 1 })
      await m32Cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', buttons: 0, clickCount: 1 })
      await sleep(180)
    }
    await recoveryWait(() => recoveryEval(`Boolean(window.directStudio?.callTool && document.querySelector('[data-testid="stage-compose"]'))`), 'desktop ready', 20000)
    await m32Cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    const recoveryPrep = await recoveryEval(`(async () => {
      await window.directStudio.callTool('new_project', { mode: 'studio', title: 'M32 Canvas Recovery' });
      const result = await window.directStudio.callTool('add_shot', {
        title: 'Recovery Shot', code: 'R01', mode: 't2va', prompt: 'A cinematic wide shot of a calm ocean at sunrise with natural light and detailed water.'
      });
      const shotId = result?.data?.shotId || '';
      const graph = await window.directStudio.callTool('get_canvas_graph', { autoSync: true });
      const node = (graph?.data?.nodes || []).find((item) => item.kind === 'shot' && item.refId === shotId);
      return { ok: Boolean(result?.ok && shotId && node), shotId, nodeId: node?.id || '', result, graph };
    })()`)
    if (!recoveryPrep?.ok) throw new Error(`M32 fixture failed: ${JSON.stringify(recoveryPrep)}`)
    await recoveryClick('[data-testid="stage-compose"]')
    await recoveryWait(() => recoveryEval(`Boolean(document.querySelector('[data-testid="view-canvas-studio"]') && document.querySelector('.react-flow__node[data-id=${JSON.stringify(recoveryPrep.nodeId)}]'))`), 'canvas and shot node visible')
    if (await recoveryEval(`Boolean(document.querySelector('[data-testid="mode-canvas"]:not(.active)'))`)) await recoveryClick('[data-testid="mode-canvas"]')
    await recoveryClick(`.react-flow__node[data-id=${JSON.stringify(recoveryPrep.nodeId)}] .canvas-node-head`)
    await recoveryClick('[data-testid="btn-canvas-dock-run"]')
    const firstFailure = await recoveryWait(() => recoveryEval(`(async () => {
      const result = await window.directStudio.callTool('get_job_queue', {});
      const jobs = (result?.data?.jobs || []).filter((job) => job.shotId === ${JSON.stringify(recoveryPrep.shotId)});
      const latest = jobs[jobs.length - 1];
      const bar = document.querySelector('[data-testid="canvas-recovery-bar"]');
      return latest?.status === 'failed' && bar && (bar.textContent || '').trim().length > 10 ? { jobId: latest.jobId, error: latest.error, text: bar.textContent } : null;
    })()`), 'real process failure reaches canvas recovery bar', 25000).catch(async (error) => {
      const debug = await recoveryEval(`(async () => {
        const queue = await window.directStudio.callTool('get_job_queue', {});
        const state = await window.directStudio.callTool('get_studio_state', {});
        const engine = await window.directStudio.callTool('manage_engine', { action: 'status' });
        return {
          jobs: (queue?.data?.jobs || []).map((job) => ({ jobId: job.jobId, shotId: job.shotId, status: job.status, error: job.error })),
          project: state?.data?.project?.name || '',
          shots: (state?.data?.project?.shots || []).map((shot) => ({ id: shot.id, title: shot.title, mode: shot.mode })),
          engine: { configured: engine?.data?.configured, source: engine?.data?.source, resolved: engine?.data?.tela_exe || engine?.data?.telaExe || '' },
          bar: document.querySelector('[data-testid="canvas-recovery-bar"]')?.textContent || '',
          alerts: Array.from(document.querySelectorAll('[role="alert"], .toast, .dc-toast, .notification-toast')).map((element) => element.textContent || ''),
          runButton: Boolean(document.querySelector('[data-testid="canvas-node-run-${recoveryPrep.nodeId}"]'))
        };
      })()`).catch((debugError) => ({ debugError: String(debugError) }))
      throw new Error(`${error instanceof Error ? error.message : String(error)} debug=${JSON.stringify(debug)} runtime=${JSON.stringify(recoveryRuntimeErrors)} logs=${m32Spawned?.getLogs().slice(-1800) || ''}`)
    })
    const recoveryInitiallyCollapsed = await recoveryEval(`!document.querySelector('[data-testid="canvas-recovery-groups"]')`)
    await recoveryClick('[data-testid="btn-canvas-recovery-toggle"]')
    const recoveryGroup = await recoveryWait(() => recoveryEval(`(() => {
      const group = document.querySelector('[data-testid^="canvas-recovery-group-"]');
      const bar = document.querySelector('[data-testid="canvas-recovery-bar"]');
      const viewport = document.querySelector('.canvas-viewport');
      const shot = document.querySelector('[data-testid="btn-canvas-recovery-locate-${recoveryPrep.shotId}"]');
      if (!group || !bar || !viewport || !shot) return null;
      const rect = bar.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      const inViewport = rect.left >= bounds.left - 2 && rect.top >= bounds.top - 2 && rect.right <= bounds.right + 2 && rect.bottom <= bounds.bottom + 2;
      return inViewport ? { category: group.getAttribute('data-category') || '', testId: group.getAttribute('data-testid') || '', shotButtons: document.querySelectorAll('.dc-canvas-recovery-shot').length } : null;
    })()`), 'expanded failure group is complete and remains in the 1280x800 viewport')
    await m32Cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 })
    await m32Cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 })
    const recoveryEscapeOk = Boolean(await recoveryWait(() => recoveryEval(`!document.querySelector('[data-testid="canvas-recovery-groups"]') && document.activeElement?.getAttribute?.('data-testid') === 'btn-canvas-recovery-toggle'`), 'Escape collapses recovery groups and restores focus', 4000))
    const transformBeforeLocate = await recoveryEval(`document.querySelector('.react-flow__viewport')?.style.transform || ''`)
    await recoveryClick('[data-testid="btn-canvas-recovery-locate"]')
    const locateOk = Boolean(await recoveryWait(() => recoveryEval(`(() => {
      const node = document.querySelector('.react-flow__node[data-id=${JSON.stringify(recoveryPrep.nodeId)}]');
      const viewport = document.querySelector('.canvas-viewport');
      const dock = document.querySelector('[data-testid="canvas-floating-param-dock"]');
      if (!node?.classList.contains('selected') || !viewport || !dock) return null;
      const rect = node.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      return rect.left >= bounds.left - 2 && rect.top >= bounds.top - 2 && rect.right <= bounds.right + 2 && rect.bottom <= bounds.bottom + 2 ? { ok: true } : null;
    })()`), 'failure locate selects and reveals the shot', 6000).catch(async (error) => {
      const debug = await recoveryEval(`(async () => {
        const node = document.querySelector('.react-flow__node[data-id=${JSON.stringify(recoveryPrep.nodeId)}]');
        const viewport = document.querySelector('.canvas-viewport');
        const graphResult = await window.directStudio.callTool('get_canvas_graph', { autoSync: false });
        const graph = graphResult?.data?.canvas || graphResult?.data || {};
        return { nativeNode: (graph.nodes || []).find((item) => item.id === ${JSON.stringify(recoveryPrep.nodeId)}), beforeTransform: ${JSON.stringify(transformBeforeLocate)}, afterTransform: document.querySelector('.react-flow__viewport')?.style.transform || '', node: node?.getAttribute('class'), nodeRect: node?.getBoundingClientRect().toJSON(), viewport: viewport?.getBoundingClientRect().toJSON(), dock: Boolean(document.querySelector('[data-testid="canvas-floating-param-dock"]')), active: document.activeElement?.getAttribute?.('data-testid') || document.activeElement?.tagName, bar: document.querySelector('[data-testid="canvas-recovery-bar"]')?.textContent || '', runtimeErrors: ${JSON.stringify(recoveryRuntimeErrors)} };
      })()`)
      throw new Error(`${error instanceof Error ? error.message : String(error)} debug=${JSON.stringify(debug)}`)
    }))
    const transformAfterLocate = await recoveryEval(`document.querySelector('.react-flow__viewport')?.style.transform || ''`)
    await recoveryClick('[data-testid="btn-canvas-recovery-toggle"]')
    await recoveryClick(`[data-testid="btn-canvas-retry-group-${recoveryGroup.category}"]`)
    const retryFailure = await recoveryWait(() => recoveryEval(`(async () => {
      const result = await window.directStudio.callTool('get_job_queue', {});
      const jobs = (result?.data?.jobs || []).filter((job) => job.shotId === ${JSON.stringify(recoveryPrep.shotId)});
      const latest = jobs[jobs.length - 1];
      const bar = document.querySelector('[data-testid="canvas-recovery-bar"]');
      return latest?.status === 'failed' && latest.jobId !== ${JSON.stringify(firstFailure.jobId)} && bar ? { jobId: latest.jobId, error: latest.error, count: jobs.length } : null;
    })()`), 'retry creates and surfaces a fresh failed job', 25000)
    await recoveryClick('[data-testid="btn-canvas-retry-failed"]')
    const retryAllFailure = await recoveryWait(() => recoveryEval(`(async () => {
      const result = await window.directStudio.callTool('get_job_queue', {});
      const jobs = (result?.data?.jobs || []).filter((job) => job.shotId === ${JSON.stringify(recoveryPrep.shotId)});
      const latest = jobs[jobs.length - 1];
      return latest?.status === 'failed' && latest.jobId !== ${JSON.stringify(retryFailure.jobId)} ? { jobId: latest.jobId, count: jobs.length } : null;
    })()`), 'retry-all creates one additional fresh failed job', 25000)
    m32Ok = Boolean(recoveryInitiallyCollapsed && recoveryGroup?.shotButtons === 1 && recoveryEscapeOk && locateOk && retryFailure?.count === 2 && retryAllFailure?.count === 3 && transformBeforeLocate !== transformAfterLocate && recoveryRuntimeErrors.length === 0)
    m32Detail = `failed=${firstFailure.jobId} group=${recoveryGroup?.testId} groupRetry=${retryFailure.jobId} retryAll=${retryAllFailure.jobId} expanded=${recoveryInitiallyCollapsed}/${recoveryEscapeOk} locate=${locateOk} viewportMoved=${transformBeforeLocate !== transformAfterLocate} runtimeErrors=${JSON.stringify(recoveryRuntimeErrors)}`
  } catch (error) {
    m32Detail = error instanceof Error ? error.message : String(error)
  } finally {
    if (m32Cdp) {
      await m32Cdp.send('Browser.close', {}, 2000).catch(() => {})
      m32Cdp.close()
    }
    if (m32Spawned) {
      await sleep(200)
      killSpawnedDesktop(m32Spawned.child)
      if (!KEEP_ARTIFACTS) {
        await rmDirWithRetry(m32Spawned.userDataDir)
        await rmDirWithRetry(m32Spawned.isolatedCacheDir)
      }
    }
  }
  return { ok: m32Ok, detail: m32Detail }
  }

  const canvasRecoveryResult = await runCanvasRecoveryChecks()
  assertCheck('M32_canvas_failed_job_locate_and_retry', canvasRecoveryResult.ok, canvasRecoveryResult.detail)

  // =========================================================================
  // 27. Zero Uncaught Exceptions & Zero Console Errors Across Whole Session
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
