// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.5.0+ 本地配音与声纹工坊核心单元测试。
 *
 * 运行命令：
 *   node --test --experimental-strip-types apps/desktop/src/main/__tests__/voiceStudio.test.ts
 */

import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !extname(specifier) &&
      context.parentURL?.startsWith('file:')
    ) {
      const parentDir = dirname(fileURLToPath(context.parentURL))
      const tsCandidate = resolve(parentDir, `${specifier}.ts`)
      if (existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true }
      }
    }
    return nextResolve(specifier, context)
  }
})

const {
  analyzeVoiceQcFromBuffer,
  clampIndexTtsEmoVector,
  clampKokoroSpeed,
  countCjkChars,
  countEnglishWords,
  parsePcm16WavBuffer
} = await import('../../shared/voiceQcEngine')
const { VoiceStudioManager } = await import('../voiceStudioManager')
const { LOCAL_GPU_HEAVY_TOOLS, shouldAcquireLocalGpuLock } = await import('../gpuSerialMutex')

function makeSineWavPcm16(opts: {
  sampleRate?: number
  channels?: number
  durationSec: number
  freqHz: number
  amp?: number
  pauseRatio?: number
}): Buffer {
  const sr = opts.sampleRate ?? 48000
  const ch = opts.channels ?? 1
  const amp = opts.amp ?? 0.45
  const pauseRatio = opts.pauseRatio ?? 0.25
  const totalFrames = Math.round(sr * opts.durationSec)
  const activeFrames = Math.round(totalFrames * (1 - pauseRatio))
  const dataBytes = totalFrames * ch * 2
  const buf = Buffer.alloc(44 + dataBytes)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(36 + dataBytes, 4)
  buf.write('WAVE', 8, 'ascii')
  buf.write('fmt ', 12, 'ascii')
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(ch, 22)
  buf.writeUInt32LE(sr, 24)
  buf.writeUInt32LE(sr * ch * 2, 28)
  buf.writeUInt16LE(ch * 2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36, 'ascii')
  buf.writeUInt32LE(dataBytes, 40)

  for (let i = 0; i < totalFrames; i++) {
    const sample =
      i < activeFrames
        ? Math.sin((2 * Math.PI * opts.freqHz * i) / sr) * amp
        : 0
    const int16 = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)))
    for (let c = 0; c < ch; c++) {
      buf.writeInt16LE(int16, 44 + (i * ch + c) * 2)
    }
  }
  return buf
}

function makeSandbox(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), `directcut-voice-${prefix}-`))
  return {
    dir,
    cleanup: () => {
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
  }
}

describe('voiceQcEngine — WAV parser, F0 anti-child guard, speaking rate & clamps', () => {
  it('parses PCM16 WAV accurately and detects adult female 220Hz PASS vs child 400Hz FAIL', () => {
    const femaleWav = makeSineWavPcm16({ sampleRate: 48000, durationSec: 3.0, freqHz: 220, pauseRatio: 0.28 })
    const parsed = parsePcm16WavBuffer(femaleWav)
    assert.equal(parsed.sampleRate, 48000)
    assert.equal(parsed.channels, 1)
    assert.equal(parsed.durationSec, 3.0)

    const passReport = analyzeVoiceQcFromBuffer(femaleWav, {
      text: '今天阳光正好我们一起出发',
      language: 'zh',
      targetGender: 'female_adult'
    })
    assert.equal(passReport.verdict, 'pass')
    assert.ok(passReport.medianF0Hz && Math.abs(passReport.medianF0Hz - 220) <= 5, `got F0=${passReport.medianF0Hz}`)
    assert.equal(passReport.cjkChars, 12)
    assert.equal(passReport.effectiveCps, 4.0)

    const childWav = makeSineWavPcm16({ sampleRate: 48000, durationSec: 3.0, freqHz: 400, pauseRatio: 0.28 })
    const failReport = analyzeVoiceQcFromBuffer(childWav, {
      text: '你好呀欢迎回来',
      language: 'zh',
      targetGender: 'female_adult'
    })
    assert.equal(failReport.verdict, 'fail')
    assert.ok(failReport.medianF0Hz && Math.abs(failReport.medianF0Hz - 400) <= 6)
    assert.ok(failReport.issues.some((x) => x.startsWith('f0_child_range')))
  })

  it('flags rushed Chinese CPS (>4.8), English WPM (>170), and overly dense speaking ratio (>82%)', () => {
    assert.equal(countCjkChars('你好, world! 测试'), 4)
    assert.equal(countEnglishWords("We're building DirectCut now."), 4)

    const denseWav = makeSineWavPcm16({ sampleRate: 48000, durationSec: 2.5, freqHz: 230, pauseRatio: 0.02 })
    const repZh = analyzeVoiceQcFromBuffer(denseWav, {
      text: '这是一段故意写得特别特别长而且完全没有停顿的中文台词测试',
      language: 'zh',
      targetGender: 'female_adult'
    })
    assert.equal(repZh.verdict, 'warn')
    assert.ok(repZh.issues.some((x) => x.startsWith('zh_speech_too_fast')))
    assert.ok(repZh.issues.some((x) => x.startsWith('speaking_ratio_too_dense')))

    const repEn = analyzeVoiceQcFromBuffer(denseWav, {
      text: 'one two three four five six seven eight nine ten',
      language: 'en',
      targetGender: 'neutral'
    })
    assert.ok(repEn.issues.some((x) => x.startsWith('en_speech_too_fast')))
  })

  it('clamps IndexTTS 2.5 8-dim emotion vector and Kokoro natural speech speeds', () => {
    const c1 = clampIndexTtsEmoVector([0.5, 0.2, 0.4, 0, 0, 0.3, 0, 0.2])
    assert.equal(c1.clamped, true)
    assert.ok(c1.vector)
    assert.ok(c1.vector[2] <= 0.12)
    assert.ok(c1.vector[5] <= 0.12)
    const sum = c1.vector.reduce((a, b) => a + b, 0)
    assert.ok(sum <= 0.805, `sum=${sum}`)

    assert.deepEqual(clampKokoroSpeed(undefined, 'zh-CN'), { speed: 0.95, clamped: false, maxAllowed: 1.02 })
    assert.deepEqual(clampKokoroSpeed(1.45, 'zh-CN'), { speed: 1.02, clamped: true, maxAllowed: 1.02 })
    assert.deepEqual(clampKokoroSpeed(1.25, 'en-US'), { speed: 1.08, clamped: true, maxAllowed: 1.08 })
  })
})

describe('VoiceStudioManager & gpuSerialMutex (v2.5.0)', () => {
  it('stays strictly isolated with zero probes under DIRECTCUT_VOICE_CONFIG_PATH=none or DIRECTCUT_TELA_CONFIG_PATH=none', () => {
    const mgr1 = new VoiceStudioManager({ env: { DIRECTCUT_VOICE_CONFIG_PATH: 'none' } })
    const st1 = mgr1.getStatus()
    assert.equal(st1.isolated, true)
    assert.equal(st1.configured, false)
    assert.equal(st1.indexttsReady, false)
    assert.equal(st1.voxcpm2Ready, false)
    assert.equal(st1.statusText, 'isolated')
    assert.equal(st1.zeroBundledWeights, true)

    const mgr2 = new VoiceStudioManager({ env: { DIRECTCUT_TELA_CONFIG_PATH: 'none' } })
    assert.equal(mgr2.getStatus().isolated, true)
  })

  it('persists voice config into tela.json without erasing existing tela/yue2 nodes', () => {
    const sb = makeSandbox('cfg')
    try {
      const telaCfgPath = join(sb.dir, 'tela.json')
      writeFileSync(
        telaCfgPath,
        JSON.stringify({ activeVersion: 'v0.5.26', yue2: { mcpUrl: 'http://127.0.0.1:8791/mcp' } }, null, 2)
      )
      const itDir = join(sb.dir, 'mock-indextts')
      mkdirSync(join(itDir, '.venv', 'Scripts'), { recursive: true })
      mkdirSync(join(itDir, 'checkpoints'), { recursive: true })
      writeFileSync(join(itDir, '.venv', 'Scripts', 'python.exe'), '')
      writeFileSync(join(itDir, 'checkpoints', 'config.yaml'), 'version: 2.5\n')

      const mgr = new VoiceStudioManager({ env: { DIRECTCUT_TELA_CONFIG_PATH: telaCfgPath } })
      const st = mgr.configure({ indexttsDir: itDir, autoUnloadVram: true, workerIdleTimeoutSec: 90, defaultEngine: 'indextts' })
      assert.equal(st.indexttsReady, true)
      assert.equal(st.indexttsVersion, '2.5')
      assert.equal(st.statusText, 'partial')

      const saved = JSON.parse(readFileSync(telaCfgPath, 'utf-8')) as Record<string, unknown>
      assert.equal(saved.activeVersion, 'v0.5.26')
      assert.deepEqual(saved.yue2, { mcpUrl: 'http://127.0.0.1:8791/mcp' })
      assert.equal(saved.indexttsDir, itDir)
    } finally {
      sb.cleanup()
    }
  })

  it('reuses a persistent NDJSON worker across multiple lines and unloads cleanly', async () => {
    const sb = makeSandbox('worker')
    const spawnCounterPath = join(sb.dir, 'spawns.log')
    const refWav = join(sb.dir, 'ref.wav')
    writeFileSync(refWav, makeSineWavPcm16({ sampleRate: 48000, durationSec: 2.5, freqHz: 225 }))

    const mockWorkerPath = join(sb.dir, 'mock_worker.mjs')
    const mockWorkerCode = [
      `import { appendFileSync, writeFileSync } from 'node:fs'`,
      `import * as readline from 'node:readline'`,
      `appendFileSync(${JSON.stringify(spawnCounterPath)}, 'spawn\\n')`,
      `const rl = readline.createInterface({ input: process.stdin })`,
      `process.stdout.write(JSON.stringify({ event: 'ready', engine: 'indextts' }) + '\\n')`,
      `rl.on('line', (line) => {`,
      `  const msg = JSON.parse(line)`,
      `  if (msg.op === 'shutdown') {`,
      `    process.stdout.write(JSON.stringify({ id: msg.id, ok: true, shutdown: true }) + '\\n')`,
      `    process.exit(0)`,
      `  }`,
      `  const buf = Buffer.from(${JSON.stringify(makeSineWavPcm16({ sampleRate: 48000, durationSec: 2.5, freqHz: 225 }).toString('base64'))}, 'base64')`,
      `  writeFileSync(msg.outWav, buf)`,
      `  process.stdout.write(JSON.stringify({ id: msg.id, ok: true, outWav: msg.outWav, sampleRate: 48000 }) + '\\n')`,
      `})`
    ].join('\n')
    writeFileSync(mockWorkerPath, mockWorkerCode)

    try {
      const telaCfgPath = join(sb.dir, 'tela.json')
      const mgr = new VoiceStudioManager({
        env: { DIRECTCUT_TELA_CONFIG_PATH: telaCfgPath },
        workerLauncher: () => ({ command: process.execPath, args: [mockWorkerPath] })
      })

      const r1 = await mgr.synthesizeLine({
        engine: 'indextts',
        speaker: 'Lin',
        text: '清晨的阳光真舒服',
        speakerAudioPath: refWav,
        emoMode: 'vector',
        emoVector: [0.3, 0, 0.5, 0, 0, 0.2, 0, 0],
        outputDir: sb.dir
      })
      assert.equal(r1.ok, true)
      assert.equal(r1.reusedWorker, false)
      assert.ok(r1.emoClampedReason?.includes('sad capped'))
      assert.equal(r1.qc?.verdict, 'pass')

      const r2 = await mgr.synthesizeLine({
        engine: 'indextts',
        speaker: 'Lin',
        text: '我们现在就出发吧',
        ttsText: '我们现在就出发吧',
        speakerAudioPath: refWav,
        outputDir: sb.dir
      })
      assert.equal(r2.ok, true)
      assert.equal(r2.reusedWorker, true)

      const spawns = readFileSync(spawnCounterPath, 'utf-8').trim().split('\n')
      assert.equal(spawns.length, 1, 'persistent worker must be spawned once and reused')

      const ul = await mgr.unload('all')
      assert.equal(ul.ok, true)
      assert.deepEqual(ul.unloadedEngines, ['indextts'])
      assert.equal(mgr.getStatus().workers.indextts.running, false)
    } finally {
      sb.cleanup()
    }
  })

  it('registers manage_voice_studio in LOCAL_GPU_HEAVY_TOOLS and exempts CPU/read-only actions', () => {
    assert.equal(LOCAL_GPU_HEAVY_TOOLS.has('manage_voice_studio'), true)
    for (const act of ['status', 'configure', 'unload', 'analyze_voice_qc', 'bind_bible_voice', 'apply_scene_reverb']) {
      assert.equal(shouldAcquireLocalGpuLock('manage_voice_studio', { action: act }), false)
    }
    for (const act of ['design_voice', 'clone_voice', 'synthesize_line', 'batch_synthesize_shots']) {
      assert.equal(shouldAcquireLocalGpuLock('manage_voice_studio', { action: act }), true)
    }
  })
})
