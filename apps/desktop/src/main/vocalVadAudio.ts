// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut — Node 侧零临时文件干声 RMS dBFS 能量包络提取器。
 *
 * - 对标准 WAV（PCM 8/16/24/32-bit 与 IEEE Float32）零子进程直接内存解析，毫秒级完成；
 * - 对 MP3 / FLAC / M4A / MP4 等封装音频自动走 FFmpeg 单通 `pipe:1` 解码为 16kHz 单声道 Float32 PCM。
 */

import { spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname } from 'node:path'

export interface AudioEnvelopeResult {
  rmsDb: Float32Array
  stepSec: number
  sampleRate: number
  durationSec: number
  decoder: 'native_wav' | 'ffmpeg_pipe'
}

function computeRmsEnvelopeFromMonoFloat32(
  samples: Float32Array,
  sampleRate: number,
  stepSec: number
): Float32Array {
  const stepSamples = Math.max(1, Math.round(sampleRate * stepSec))
  const winSamples = Math.max(stepSamples, Math.round(sampleRate * Math.max(stepSec, 0.02)))
  const frames = Math.floor(samples.length / stepSamples)
  const out = new Float32Array(frames)
  const stride = Math.max(1, Math.floor(sampleRate / 16000))

  for (let f = 0; f < frames; f += 1) {
    const start = f * stepSamples
    const end = Math.min(samples.length, start + winSamples)
    let sumSq = 0
    let cnt = 0
    for (let i = start; i < end; i += stride) {
      const v = samples[i]
      sumSq += v * v
      cnt += 1
    }
    const rms = Math.sqrt(sumSq / Math.max(1, cnt))
    out[f] = rms > 1e-9 ? 20 * Math.log10(rms) : -180
  }
  return out
}

/** 零依赖解析 RIFF/WAVE（PCM 16/24/32 或 IEEE Float 32）并直接算出 10ms RMS dBFS */
export function extractEnvelopeFromWavBuffer(buf: Buffer, stepSec = 0.01): AudioEnvelopeResult | null {
  if (buf.length < 44) return null
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return null
  }

  let audioFormat = 0
  let numChannels = 0
  let sampleRate = 0
  let bitsPerSample = 0
  let dataOffset = -1
  let dataSize = 0

  let pos = 12
  while (pos + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', pos, pos + 4)
    const chunkSize = buf.readUInt32LE(pos + 4)
    const bodyStart = pos + 8
    if (chunkId === 'fmt ' && chunkSize >= 16 && bodyStart + 16 <= buf.length) {
      audioFormat = buf.readUInt16LE(bodyStart)
      numChannels = buf.readUInt16LE(bodyStart + 2)
      sampleRate = buf.readUInt32LE(bodyStart + 4)
      bitsPerSample = buf.readUInt16LE(bodyStart + 14)
      // WAVE_FORMAT_EXTENSIBLE (0xFFFE): subformat GUID first 2 bytes at offset +24
      if (audioFormat === 0xfffe && chunkSize >= 40 && bodyStart + 26 <= buf.length) {
        audioFormat = buf.readUInt16LE(bodyStart + 24)
      }
    } else if (chunkId === 'data') {
      dataOffset = bodyStart
      dataSize = Math.min(chunkSize, buf.length - bodyStart)
      break
    }
    pos = bodyStart + chunkSize + (chunkSize & 1)
  }

  if (dataOffset < 0 || sampleRate <= 0 || numChannels <= 0) return null
  const bytesPerSample = bitsPerSample / 8
  if (!Number.isInteger(bytesPerSample) || bytesPerSample <= 0) return null
  if (audioFormat !== 1 && audioFormat !== 3) return null
  if (audioFormat === 1 && ![1, 2, 3, 4].includes(bytesPerSample)) return null
  if (audioFormat === 3 && bytesPerSample !== 4) return null

  const frameBytes = bytesPerSample * numChannels
  const totalFrames = Math.floor(dataSize / frameBytes)
  if (totalFrames <= 0) return null

  const stepFrames = Math.max(1, Math.round(sampleRate * stepSec))
  const winFrames = Math.max(stepFrames, Math.round(sampleRate * Math.max(stepSec, 0.02)))
  const outLen = Math.floor(totalFrames / stepFrames)
  const rmsDb = new Float32Array(outLen)
  const sampleStride = Math.max(1, Math.floor(sampleRate / 16000))

  const readMonoAt = (frameIdx: number): number => {
    const base = dataOffset + frameIdx * frameBytes
    let acc = 0
    for (let ch = 0; ch < numChannels; ch += 1) {
      const off = base + ch * bytesPerSample
      let v = 0
      if (audioFormat === 3) {
        v = buf.readFloatLE(off)
      } else if (bytesPerSample === 2) {
        v = buf.readInt16LE(off) / 32768
      } else if (bytesPerSample === 3) {
        const b0 = buf[off]
        const b1 = buf[off + 1]
        const b2 = buf[off + 2]
        let val = b0 | (b1 << 8) | (b2 << 16)
        if (val & 0x800000) val |= ~0xffffff
        v = val / 8388608
      } else if (bytesPerSample === 4) {
        v = buf.readInt32LE(off) / 2147483648
      } else {
        v = (buf[off] - 128) / 128
      }
      acc += v
    }
    return acc / numChannels
  }

  for (let f = 0; f < outLen; f += 1) {
    const s0 = f * stepFrames
    const s1 = Math.min(totalFrames, s0 + winFrames)
    let sumSq = 0
    let cnt = 0
    for (let i = s0; i < s1; i += sampleStride) {
      const v = readMonoAt(i)
      sumSq += v * v
      cnt += 1
    }
    const rms = Math.sqrt(sumSq / Math.max(1, cnt))
    rmsDb[f] = rms > 1e-9 ? 20 * Math.log10(rms) : -180
  }

  return {
    rmsDb,
    stepSec,
    sampleRate,
    durationSec: Number((totalFrames / sampleRate).toFixed(3)),
    decoder: 'native_wav'
  }
}

async function decodeWithFfmpegPipe(audioPath: string, ffmpegBin: string, stepSec: number): Promise<AudioEnvelopeResult> {
  const targetSr = 16000
  return new Promise<AudioEnvelopeResult>((resolvePromise, rejectPromise) => {
    const chunks: Buffer[] = []
    let stderr = ''
    const child = spawn(
      ffmpegBin,
      ['-v', 'error', '-i', audioPath, '-vn', '-ac', '1', '-ar', String(targetSr), '-f', 'f32le', 'pipe:1'],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
    )
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 2000) stderr += chunk.toString('utf-8')
    })
    child.on('error', (err) => rejectPromise(err))
    child.on('close', (code) => {
      if (code !== 0) {
        rejectPromise(new Error(`ffmpeg envelope decode exited ${code}: ${stderr.trim()}`))
        return
      }
      const raw = Buffer.concat(chunks)
      const sampleCount = Math.floor(raw.length / 4)
      const samples = new Float32Array(raw.buffer, raw.byteOffset, sampleCount)
      const rmsDb = computeRmsEnvelopeFromMonoFloat32(samples, targetSr, stepSec)
      resolvePromise({
        rmsDb,
        stepSec,
        sampleRate: targetSr,
        durationSec: Number((sampleCount / targetSr).toFixed(3)),
        decoder: 'ffmpeg_pipe'
      })
    })
  })
}

/**
 * 提取任意本地音频文件的 10ms RMS dBFS 能量包络。
 * WAV 直接内存解析，其余格式经 FFmpeg `pipe:1` 单通流式解码。
 */
export async function extractAudioRmsEnvelope(
  audioPath: string,
  opts: { stepSec?: number; ffmpegBin?: string } = {}
): Promise<AudioEnvelopeResult> {
  const stepSec = Math.max(0.002, opts.stepSec ?? 0.01)
  if (!audioPath || !existsSync(audioPath)) {
    throw new Error(`Audio file not found for VAD envelope extraction: ${audioPath}`)
  }
  const st = statSync(audioPath)
  const ext = extname(audioPath).toLowerCase()
  // <= 180 MB WAV 直接原生零子进程解码，速度极快
  if (ext === '.wav' && st.size <= 180 * 1024 * 1024) {
    const buf = readFileSync(audioPath)
    const parsed = extractEnvelopeFromWavBuffer(buf, stepSec)
    if (parsed) return parsed
  }
  return decodeWithFfmpegPipe(audioPath, opts.ffmpegBin || 'ffmpeg', stepSec)
}

/** 构造严格合规的 44 字节 16kHz 单声道 PCM16 RIFF/WAVE（避免 FFmpeg pipe:1 流式 0xFFFFFFFF 长度占位） */
export function wrapMono16kPcm16AsWav(pcm16: Buffer, sampleRate = 16000): Buffer {
  const dataBytes = pcm16.length - (pcm16.length & 1)
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + dataBytes, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(1, 22) // mono
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(dataBytes, 40)
  return Buffer.concat([header, dataBytes === pcm16.length ? pcm16 : pcm16.subarray(0, dataBytes)])
}

/** 将任意音频经 FFmpeg 转为精确 44B 头的 16kHz 单声道 PCM16 WAV Buffer（供 audiocpp_server /v1/audio/alignments 上传） */
export async function encodeMono16kWavBuffer(audioPath: string, ffmpegBin = 'ffmpeg'): Promise<Buffer> {
  if (!audioPath || !existsSync(audioPath)) {
    throw new Error(`Audio file not found: ${audioPath}`)
  }
  return new Promise<Buffer>((resolvePromise, rejectPromise) => {
    const chunks: Buffer[] = []
    let stderr = ''
    const child = spawn(
      ffmpegBin,
      ['-v', 'error', '-i', audioPath, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
    )
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 2000) stderr += chunk.toString('utf-8')
    })
    child.on('error', (err) => rejectPromise(err))
    child.on('close', (code) => {
      if (code !== 0) {
        rejectPromise(new Error(`ffmpeg mono16k pcm encode exited ${code}: ${stderr.trim()}`))
        return
      }
      resolvePromise(wrapMono16kPcm16AsWav(Buffer.concat(chunks), 16000))
    })
  })
}
