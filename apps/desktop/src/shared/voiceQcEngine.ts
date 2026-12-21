// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * 纯 TypeScript 零依赖语音自然听感质检引擎（Voice QC）。
 *
 * 能力：
 * - 零依赖解析 PCM16 WAV（支持任意声道/采样率），测算直流偏置、RMS/Peak dBFS、
 *   20ms 能量帧有效发声占比（65%-78%，上限 <= 82%）及自相关基频估算中位 F0；
 * - 成年女声 F0 硬门禁（195-275 Hz 黄金带，>= 350 Hz 触发童声 fail 预警）；
 * - 中文有效语速（3.8-4.6 字/秒，硬上限 <= 4.8）、英文有效语速（130-160 词/分，<= 170）；
 * - IndexTTS 2.5 8 维情感向量防抽泣限幅（sad/melancholic <= 0.12, sum <= 0.80）；
 * - Kokoro 语速自然护栏（zh <= 1.02, en <= 1.08）。
 */

import type { VoiceQcReport, VoiceQcVerdict, VoiceTargetGender } from './voiceStudioTypes'

export const INDEX_TTS_EMO_LABELS = [
  'happy',
  'angry',
  'sad',
  'afraid',
  'disgusted',
  'melancholic',
  'surprised',
  'calm'
] as const

export interface ParsedPcmWav {
  sampleRate: number
  channels: number
  bitsPerSample: number
  samplesMono: Float32Array
  durationSec: number
}

export function parsePcm16WavBuffer(buf: Uint8Array): ParsedPcmWav {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  if (buf.byteLength < 44) {
    throw new Error('WAV buffer too small (< 44 bytes)')
  }
  const readTag = (off: number) =>
    String.fromCharCode(buf[off], buf[off + 1], buf[off + 2], buf[off + 3])
  if (readTag(0) !== 'RIFF' || readTag(8) !== 'WAVE') {
    throw new Error('Invalid WAV header (missing RIFF/WAVE)')
  }

  let audioFormat = 0
  let channels = 0
  let sampleRate = 0
  let bitsPerSample = 0
  let dataOffset = -1
  let dataSize = 0

  let offset = 12
  while (offset + 8 <= buf.byteLength) {
    const chunkId = readTag(offset)
    const chunkSize = view.getUint32(offset + 4, true)
    const payloadOffset = offset + 8
    if (chunkId === 'fmt ' && chunkSize >= 16 && payloadOffset + 16 <= buf.byteLength) {
      audioFormat = view.getUint16(payloadOffset, true)
      channels = view.getUint16(payloadOffset + 2, true)
      sampleRate = view.getUint32(payloadOffset + 4, true)
      bitsPerSample = view.getUint16(payloadOffset + 14, true)
    } else if (chunkId === 'data') {
      dataOffset = payloadOffset
      dataSize = Math.min(chunkSize, buf.byteLength - payloadOffset)
    }
    offset = payloadOffset + chunkSize + (chunkSize & 1)
  }

  if (dataOffset < 0 || channels <= 0 || sampleRate <= 0) {
    throw new Error('WAV missing fmt or data chunk')
  }
  if (audioFormat !== 1 && audioFormat !== 3 && audioFormat !== 0xfffe) {
    throw new Error(`Unsupported WAV format code: ${audioFormat}`)
  }

  const bytesPerSample = Math.max(1, bitsPerSample >> 3)
  const frameBytes = bytesPerSample * channels
  const frameCount = Math.floor(dataSize / frameBytes)
  const samplesMono = new Float32Array(frameCount)

  for (let i = 0; i < frameCount; i++) {
    let sum = 0
    for (let ch = 0; ch < channels; ch++) {
      const pos = dataOffset + i * frameBytes + ch * bytesPerSample
      let val = 0
      if (audioFormat === 3 && bitsPerSample === 32) {
        val = view.getFloat32(pos, true)
      } else if (bitsPerSample === 16) {
        val = view.getInt16(pos, true) / 32768
      } else if (bitsPerSample === 24) {
        const b0 = buf[pos]
        const b1 = buf[pos + 1]
        const b2 = buf[pos + 2]
        const raw = (b2 << 16) | (b1 << 8) | b0
        const signed = raw & 0x800000 ? raw | 0xff000000 : raw
        val = signed / 8388608
      } else if (bitsPerSample === 32) {
        val = view.getInt32(pos, true) / 2147483648
      } else if (bitsPerSample === 8) {
        val = (buf[pos] - 128) / 128
      }
      sum += val
    }
    samplesMono[i] = sum / channels
  }

  return {
    sampleRate,
    channels,
    bitsPerSample,
    samplesMono,
    durationSec: frameCount / sampleRate
  }
}

export function countCjkChars(text: string): number {
  const m = String(text || '').match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g)
  return m ? m.length : 0
}

export function countEnglishWords(text: string): number {
  const m = String(text || '').match(/[A-Za-z]+(?:'[A-Za-z]+)?/g)
  return m ? m.length : 0
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))
  return sorted[idx]
}

/**
 * 基于归一化自相关的轻量化基频估算器（70-550 Hz 人声带）。
 * 在单音/语音清晰片段上误差通常 <= 3 Hz。
 */
export function estimatePitchSeriesHz(
  samples: Float32Array,
  sampleRate: number,
  minHz = 70,
  maxHz = 550
): number[] {
  const frameSize = Math.max(256, Math.round(sampleRate * 0.04))
  const hopSize = Math.max(128, Math.round(sampleRate * 0.02))
  const minLag = Math.max(1, Math.floor(sampleRate / maxHz))
  const maxLag = Math.min(frameSize - 2, Math.ceil(sampleRate / minHz))
  if (samples.length < frameSize || maxLag <= minLag) return []

  const freqs: number[] = []
  let peakGlobalRms = 0
  const frameRmsList: number[] = []
  for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
    let e = 0
    for (let i = 0; i < frameSize; i++) {
      const s = samples[start + i]
      e += s * s
    }
    const rms = Math.sqrt(e / frameSize)
    frameRmsList.push(rms)
    if (rms > peakGlobalRms) peakGlobalRms = rms
  }
  const energyFloor = Math.max(0.008, peakGlobalRms * 0.14)

  let fIdx = 0
  for (let start = 0; start + frameSize <= samples.length; start += hopSize, fIdx++) {
    if (frameRmsList[fIdx] < energyFloor) continue
    // Remove frame mean
    let mean = 0
    for (let i = 0; i < frameSize; i++) mean += samples[start + i]
    mean /= frameSize

    let r0 = 0
    for (let i = 0; i < frameSize; i++) {
      const v = samples[start + i] - mean
      r0 += v * v
    }
    if (r0 <= 1e-9) continue

    let bestLag = -1
    let bestCorr = 0
    // Scan normalized autocorrelation and prefer first strong peak above threshold to prevent octave-halving
    const corrs = new Float32Array(maxLag + 1)
    for (let lag = minLag; lag <= maxLag; lag++) {
      let sum = 0
      const limit = frameSize - lag
      for (let i = 0; i < limit; i++) {
        sum += (samples[start + i] - mean) * (samples[start + i + lag] - mean)
      }
      const norm = sum / r0
      corrs[lag] = norm
      if (norm > bestCorr) {
        bestCorr = norm
        bestLag = lag
      }
    }
    if (bestLag > 0 && bestCorr >= 0.42) {
      // First local maximum >= 0.88 * global peak catches fundamental instead of subharmonic
      const thresh = bestCorr * 0.88
      for (let lag = minLag + 1; lag < maxLag; lag++) {
        if (corrs[lag] >= thresh && corrs[lag] >= corrs[lag - 1] && corrs[lag] >= corrs[lag + 1]) {
          bestLag = lag
          break
        }
      }
      // Parabolic interpolation
      let refinedLag = bestLag
      if (bestLag > minLag && bestLag < maxLag) {
        const y0 = corrs[bestLag - 1]
        const y1 = corrs[bestLag]
        const y2 = corrs[bestLag + 1]
        const denom = y0 - 2 * y1 + y2
        if (Math.abs(denom) > 1e-6) {
          refinedLag = bestLag + 0.5 * (y0 - y2) / denom
        }
      }
      const hz = sampleRate / refinedLag
      if (hz >= minHz && hz <= maxHz) freqs.push(hz)
    }
  }
  return freqs
}

export function analyzeVoiceQcFromBuffer(
  wavBuf: Uint8Array | null,
  opts: {
    audioPath?: string
    text?: string
    language?: string
    targetGender?: VoiceTargetGender
    durationSecOverride?: number
  } = {}
): VoiceQcReport {
  const language = String(opts.language || 'zh').toLowerCase()
  const targetGender: VoiceTargetGender = opts.targetGender ?? 'female_adult'
  const text = String(opts.text || '')
  const cjkChars = countCjkChars(text)
  const englishWords = countEnglishWords(text)
  const issues: string[] = []
  const suggestions: string[] = []

  let sampleRate: number | undefined
  let channels: number | undefined
  let bitsPerSample: number | undefined
  let durationSec = Math.max(0, Number(opts.durationSecOverride || 0))
  let speakingDurationSec: number | undefined
  let speakingRatio: number | undefined
  let medianF0Hz: number | undefined
  let p90F0Hz: number | undefined
  let voicedFrames: number | undefined
  let peakDbfs: number | undefined
  let rmsDbfs: number | undefined
  let dcOffset: number | undefined

  if (wavBuf && wavBuf.byteLength >= 44) {
    const parsed = parsePcm16WavBuffer(wavBuf)
    sampleRate = parsed.sampleRate
    channels = parsed.channels
    bitsPerSample = parsed.bitsPerSample
    durationSec = Number(parsed.durationSec.toFixed(3))

    const s = parsed.samplesMono
    let sum = 0
    let sumSq = 0
    let peak = 0
    for (let i = 0; i < s.length; i++) {
      const v = s[i]
      sum += v
      sumSq += v * v
      const a = Math.abs(v)
      if (a > peak) peak = a
    }
    dcOffset = s.length > 0 ? Number((sum / s.length).toFixed(5)) : 0
    const rms = s.length > 0 ? Math.sqrt(sumSq / s.length) : 0
    peakDbfs = Number((peak > 1e-9 ? 20 * Math.log10(peak) : -120).toFixed(2))
    rmsDbfs = Number((rms > 1e-9 ? 20 * Math.log10(rms) : -120).toFixed(2))

    // 20ms frame energy for active speaking ratio (-36 dB relative or absolute >= 0.008)
    const hop = Math.max(160, Math.round(parsed.sampleRate * 0.02))
    let totalFrames = 0
    let activeFrames = 0
    const frameThresh = Math.max(0.008, rms * 0.35)
    for (let i = 0; i + hop <= s.length; i += hop) {
      let e = 0
      for (let j = 0; j < hop; j++) e += s[i + j] * s[i + j]
      const fr = Math.sqrt(e / hop)
      totalFrames++
      if (fr >= frameThresh) activeFrames++
    }
    if (totalFrames > 0) {
      speakingRatio = Number((activeFrames / totalFrames).toFixed(3))
      speakingDurationSec = Number(((activeFrames * hop) / parsed.sampleRate).toFixed(3))
    }

    const f0Series = estimatePitchSeriesHz(s, parsed.sampleRate)
    voicedFrames = f0Series.length
    if (f0Series.length > 0) {
      f0Series.sort((a, b) => a - b)
      medianF0Hz = Number(percentile(f0Series, 0.5).toFixed(1))
      p90F0Hz = Number(percentile(f0Series, 0.9).toFixed(1))
    }
  }

  let verdict: VoiceQcVerdict = 'pass'
  const escalate = (level: 'warn' | 'fail', issue: string, suggestion?: string) => {
    issues.push(issue)
    if (suggestion && !suggestions.includes(suggestion)) suggestions.push(suggestion)
    if (level === 'fail') verdict = 'fail'
    else if (verdict === 'pass') verdict = 'warn'
  }

  // 1) Sample rate check (48kHz broadcast standard)
  if (sampleRate !== undefined && sampleRate < 48000) {
    escalate('warn', `sample_rate_below_48k:${sampleRate}`, 'Resample output cleanly to 48000 Hz before final mix.')
  }

  // 2) Anti-child voice F0 guard (empirical red line for adult female protagonists)
  if (medianF0Hz !== undefined && targetGender === 'female_adult') {
    if (medianF0Hz >= 350) {
      escalate(
        'fail',
        `f0_child_range:${medianF0Hz}Hz`,
        'Avoid overly sweet/cute timbre prompts; redesign voice targeting adult female 195-275 Hz.'
      )
    } else if (medianF0Hz > 290 || medianF0Hz < 175) {
      escalate(
        'warn',
        `f0_outside_adult_female_band:${medianF0Hz}Hz`,
        'Recommended adult female median F0 is 195-275 Hz.'
      )
    }
  } else if (medianF0Hz !== undefined && targetGender === 'male_adult') {
    if (medianF0Hz > 220 || medianF0Hz < 75) {
      escalate('warn', `f0_outside_adult_male_band:${medianF0Hz}Hz`, 'Recommended adult male median F0 is 85-185 Hz.')
    }
  }

  // 3) Speaking rate (effective including natural pauses)
  let effectiveCps: number | undefined
  let effectiveWpm: number | undefined
  if (durationSec > 0 && cjkChars > 0) {
    effectiveCps = Number((cjkChars / durationSec).toFixed(2))
    if (effectiveCps > 4.8) {
      escalate(
        'warn',
        `zh_speech_too_fast:${effectiveCps}cps`,
        'Shorten lines or widen shot duration instead of speeding up TTS (target 3.8-4.6 chars/s).'
      )
    } else if (effectiveCps < 2.2) {
      escalate('warn', `zh_speech_slow:${effectiveCps}cps`, 'Check for long dead air or overly slow pacing.')
    }
  }
  if (durationSec > 0 && englishWords > 0 && !language.startsWith('zh')) {
    effectiveWpm = Number(((englishWords / durationSec) * 60).toFixed(1))
    if (effectiveWpm > 170) {
      escalate(
        'warn',
        `en_speech_too_fast:${effectiveWpm}wpm`,
        'Shorten script instead of speeding up TTS (target 130-160 WPM).'
      )
    }
  }

  // 4) Breathing & active speaking ratio
  if (speakingRatio !== undefined && durationSec >= 2.0) {
    if (speakingRatio > 0.82) {
      escalate(
        'warn',
        `speaking_ratio_too_dense:${Math.round(speakingRatio * 100)}%`,
        'Keep active speaking ratio around 65%-78% with 0.25-0.45s natural sentence pauses.'
      )
    } else if (speakingRatio < 0.25) {
      escalate('warn', `speaking_ratio_low:${Math.round(speakingRatio * 100)}%`, 'Trim excessive silence or check audio generation.')
    }
  }

  // 5) Peak / silence sanity
  if (peakDbfs !== undefined && peakDbfs < -40) {
    escalate('fail', `near_silent_audio:${peakDbfs}dBFS`, 'Audio appears silent; retry synthesis.')
  } else if (peakDbfs !== undefined && peakDbfs > -0.2) {
    escalate('warn', `peak_near_clipping:${peakDbfs}dBFS`, 'Normalize golden master peak to -1.5 dBFS.')
  }

  return {
    ok: true,
    audioPath: opts.audioPath,
    language,
    targetGender,
    sampleRate,
    channels,
    bitsPerSample,
    durationSec,
    speakingDurationSec,
    speakingRatio,
    cjkChars,
    englishWords,
    effectiveCps,
    effectiveWpm,
    medianF0Hz,
    p90F0Hz,
    voicedFrames,
    peakDbfs,
    rmsDbfs,
    dcOffset,
    verdict,
    issues,
    suggestions
  }
}

/**
 * IndexTTS 2.5 8 维情感向量防抽泣护栏：
 * - 顺序：[happy, angry, sad, afraid, disgusted, melancholic, surprised, calm]
 * - 单项悲伤(idx 2)与忧郁(idx 5)限幅 <= 0.12（防明显抽泣喘息停顿）
 * - 总和限幅 <= 0.80
 */
export function clampIndexTtsEmoVector(raw: number[] | undefined | null): {
  vector: number[] | undefined
  clamped: boolean
  reason?: string
} {
  if (!Array.isArray(raw) || raw.length === 0) return { vector: undefined, clamped: false }
  const vec = Array.from({ length: 8 }, (_, i) => {
    const v = Number(raw[i] ?? 0)
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0
  })
  const reasons: string[] = []
  let clamped = false

  if (vec[2] > 0.12) {
    vec[2] = 0.12
    clamped = true
    reasons.push('sad capped to 0.12')
  }
  if (vec[5] > 0.12) {
    vec[5] = 0.12
    clamped = true
    reasons.push('melancholic capped to 0.12')
  }
  const sum = vec.reduce((a, b) => a + b, 0)
  if (sum > 0.8) {
    const scale = 0.8 / sum
    for (let i = 0; i < 8; i++) vec[i] = Number((vec[i] * scale).toFixed(3))
    clamped = true
    reasons.push(`sum scaled from ${sum.toFixed(2)} to 0.80`)
  } else {
    for (let i = 0; i < 8; i++) vec[i] = Number(vec[i].toFixed(3))
  }
  return {
    vector: vec,
    clamped,
    reason: reasons.length > 0 ? reasons.join('; ') : undefined
  }
}

/**
 * Kokoro 自然语速护栏（2026-12-21 实测校准）：
 * - 中文默认 0.95，硬上限 1.02；英文默认 0.98，硬上限 1.08。
 */
export function clampKokoroSpeed(speed: number | undefined, language = 'zh-CN'): {
  speed: number
  clamped: boolean
  maxAllowed: number
} {
  const isZh = String(language || 'zh').toLowerCase().startsWith('zh')
  const defaultSpeed = isZh ? 0.95 : 0.98
  const maxAllowed = isZh ? 1.02 : 1.08
  const minAllowed = 0.75
  if (typeof speed !== 'number' || !Number.isFinite(speed)) {
    return { speed: defaultSpeed, clamped: false, maxAllowed }
  }
  if (speed > maxAllowed) return { speed: maxAllowed, clamped: true, maxAllowed }
  if (speed < minAllowed) return { speed: minAllowed, clamped: true, maxAllowed }
  return { speed: Number(speed.toFixed(2)), clamped: false, maxAllowed }
}
