// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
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

const { extractVocalIslands, refineEnhancedLrcWithVocalEnvelope } = await import('../../shared/vocalVadAlign')
const { extractEnvelopeFromWavBuffer } = await import('../vocalVadAudio')

function makeSyntheticEnvelope(durationSec: number, stepSec: number, voicedSpans: Array<[number, number, number?]>): Float32Array {
  const len = Math.round(durationSec / stepSec)
  const arr = new Float32Array(len)
  arr.fill(-180)
  for (const [s, e, db = -18] of voicedSpans) {
    const i0 = Math.max(0, Math.floor(s / stepSec))
    const i1 = Math.min(len, Math.ceil(e / stepSec))
    for (let i = i0; i < i1; i += 1) arr[i] = db
  }
  return arr
}

function makePcm16Wav(sampleRate: number, durationSec: number, activeSpans: Array<[number, number]>): Buffer {
  const numFrames = Math.round(sampleRate * durationSec)
  const dataBytes = numFrames * 2
  const buf = Buffer.alloc(44 + dataBytes)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(36 + dataBytes, 4)
  buf.write('WAVE', 8, 'ascii')
  buf.write('fmt ', 12, 'ascii')
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20) // PCM
  buf.writeUInt16LE(1, 22) // mono
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36, 'ascii')
  buf.writeUInt32LE(dataBytes, 40)
  for (let i = 0; i < numFrames; i += 1) {
    const t = i / sampleRate
    const active = activeSpans.some(([s, e]) => t >= s && t <= e)
    const val = active ? Math.round(Math.sin(2 * Math.PI * 440 * t) * 14000) : 0
    buf.writeInt16LE(val, 44 + i * 2)
  }
  return buf
}

describe('vocalVadAlign — vocal energy onset snapping & interlude drift repair', () => {
  it('snaps interlude-swallowed leading syllables, fixes prev-tail bleed, pulls back late onset, and deduplicates timestamps', () => {
    // 复现《栀子风来时》真实故障形态：
    // L1: 重复时间戳 <00:14.52>巷<00:14.52>口（真实岛 14.18..17.65）
    // L4: 滞后 0.83s（真实岛 30.20..34.45，LRC 标 31.03）
    // L5: 跨 3s 静音提前 2.52s（真实岛 37.78..40.70，LRC 标 35.26 / 阵@36.67）
    // L6: 串句前侵（真实岛 41.28..43.60，LRC 标 39.49 落在 L5 尾音）
    // L15: 跨 5.3s 静音提前 4.61s（真实岛 82.46..85.20，LRC 标 77.85 / 单@79.08 / 车@81.53）
    const env = makeSyntheticEnvelope(90, 0.01, [
      [14.18, 17.65, -19],
      [26.74, 29.75, -18],
      [30.20, 34.45, -19],
      [37.78, 40.70, -18],
      [41.28, 43.60, -18],
      [71.20, 77.10, -17],
      [82.46, 85.20, -18]
    ])

    const { islands } = extractVocalIslands(env, { stepSec: 0.01 })
    assert.equal(islands.length, 7)

    const driftedLrc = [
      '[00:14.52]<00:14.52>巷<00:14.52>口<00:14.66>旧<00:14.94>电<00:15.08>线',
      '[00:26.80]<00:26.84>你<00:26.99>的<00:27.22>帆<00:27.68>布<00:28.14>袋',
      '[00:31.03]<00:31.19>把<00:31.52>折<00:31.85>皱<00:32.18>信<00:32.50>纸<00:33.98>中',
      '[00:35.26]<00:36.67>阵<00:38.08>雨<00:38.22>刚<00:38.33>打<00:38.54>湿<00:39.38>砖',
      '[00:39.49]<00:40.02>蝉<00:41.09>鸣<00:41.62>突<00:41.84>然<00:42.04>落<00:43.44>田',
      '[01:11.16]<01:11.62>青<01:11.94>春<01:12.62>滚<01:14.72>解<01:15.04>释',
      '[01:17.85]<01:19.08>单<01:21.53>车<01:22.76>后<01:22.91>座<01:23.50>石<01:24.39>边'
    ].join('\n')

    const res = refineEnhancedLrcWithVocalEnvelope(driftedLrc, env, { stepSec: 0.01 })
    assert.equal(res.report.applied, true)
    assert.equal(res.report.totalLines, 7)
    assert.ok(res.report.silenceCharsBefore >= 3, `expected >=3 silence chars before, got ${res.report.silenceCharsBefore}`)
    assert.equal(res.report.silenceCharsAfter, 0, `expected 0 silence chars after, got ${res.report.silenceCharsAfter}`)
    assert.ok(res.report.duplicateTsFixed >= 1, 'expected duplicate timestamp in L1 to be fixed')
    assert.ok(res.report.maxShiftSec >= 4.0, `expected >=4.0s shift on L15, got ${res.report.maxShiftSec}`)

    // 1. L1 滞后回拉到 ~14.18 且无重复时间戳
    assert.ok(res.cues[0].start >= 14.15 && res.cues[0].start <= 14.25, `L1 start=${res.cues[0].start}`)
    const l1Words = res.cues[0].words || []
    assert.ok(l1Words.length === 5 && l1Words[1].start > l1Words[0].start + 0.03)

    // 2. L4（index 2）从 31.03 回拉至真实起唱 30.20
    assert.ok(res.cues[2].start >= 30.15 && res.cues[2].start <= 30.30, `L4 start=${res.cues[2].start}`)

    // 3. L5（index 3）从 35.26 推进吸附至 37.78
    assert.ok(res.cues[3].start >= 37.70 && res.cues[3].start <= 37.90, `L5 start=${res.cues[3].start}`)

    // 4. L6（index 4）从 39.49 推进吸附至 41.28（摆脱 L5 尾音串句）
    assert.ok(res.cues[4].start >= 41.20 && res.cues[4].start <= 41.40, `L6 start=${res.cues[4].start}`)

    // 5. L15（index 6）从 77.85 推进吸附至 82.46（彻底离开 5.3s 静音间奏）
    assert.ok(res.cues[6].start >= 82.40 && res.cues[6].start <= 82.60, `L15 start=${res.cues[6].start}`)
    assert.ok(res.refinedLrc.includes('<01:22.46>单'), `expected refined L15 to start at 01:22.46:\n${res.refinedLrc}`)
  })

  it('decodes PCM16 WAV natively without spawning ffmpeg and extracts accurate islands', () => {
    const wav = makePcm16Wav(16000, 5.0, [
      [0.8, 1.9],
      [3.2, 4.4]
    ])
    const env = extractEnvelopeFromWavBuffer(wav, 0.01)
    assert.ok(env !== null)
    assert.equal(env.decoder, 'native_wav')
    assert.equal(env.sampleRate, 16000)
    assert.ok(Math.abs(env.durationSec - 5.0) < 0.02)

    const { islands } = extractVocalIslands(env.rmsDb, { stepSec: 0.01 })
    assert.equal(islands.length, 2)
    assert.ok(Math.abs(islands[0].startSec - 0.8) < 0.05)
    assert.ok(Math.abs(islands[0].endSec - 1.9) < 0.06)
    assert.ok(Math.abs(islands[1].startSec - 3.2) < 0.05)
    assert.ok(Math.abs(islands[1].endSec - 4.4) < 0.06)
  })
})
