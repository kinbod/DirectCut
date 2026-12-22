// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * Pure Web Audio API + Canvas-ready audio utilities for DirectCut's dedicated Music Studio:
 * - Fine-bar acoustic waveform peak extraction (zero jagged zig-zags)
 * - Warm electric-piano / acoustic-guitar chord progression audition
 * - Lightweight ABC notation parser + live Web Audio soft-synth audition
 * - Synchronized multi-stem Mute / Solo / Gain math & playback controller
 *
 * Pure helper functions (waveform peaks, ABC note parser, stem gain math) run cleanly in Node 22 unit tests.
 */

import { chordSymbolToMidiNotes } from '../../../../shared/songwritingEngine'

export interface AbcNoteEvent {
  midi: number | null
  startSec: number
  durationSec: number
}

export interface StemMixChannelState {
  id: string
  muted: boolean
  solo: boolean
  gain: number
}

/** Extracts smooth normalized fine-bar peaks (0.08..1.0) from PCM channel samples. */
export function extractWaveformPeaksFromPcm(samples: Float32Array, barCount = 72): number[] {
  const count = Math.max(8, Math.min(512, Math.floor(barCount)))
  if (!samples || samples.length === 0) {
    return generateGentlePlaceholderPeaks('empty', count)
  }
  const blockSize = Math.max(1, Math.floor(samples.length / count))
  const raw: number[] = new Array(count).fill(0)
  let globalMax = 0.0001
  for (let i = 0; i < count; i++) {
    const start = i * blockSize
    const end = Math.min(samples.length, start + blockSize)
    let sumSq = 0
    let peak = 0
    const step = Math.max(1, Math.floor((end - start) / 64))
    let n = 0
    for (let j = start; j < end; j += step) {
      const v = Math.abs(samples[j])
      if (v > peak) peak = v
      sumSq += v * v
      n++
    }
    const rms = n > 0 ? Math.sqrt(sumSq / n) : 0
    const energy = rms * 0.65 + peak * 0.35
    raw[i] = energy
    if (energy > globalMax) globalMax = energy
  }
  return raw.map((v) => {
    const norm = Math.pow(Math.min(1, v / globalMax), 0.72)
    return Number((0.1 + norm * 0.9).toFixed(3))
  })
}

/** Deterministic musical phrase envelope for unrendered/unloaded tracks (soft organic contour). */
export function generateGentlePlaceholderPeaks(seed: string, barCount = 72): number[] {
  const count = Math.max(8, Math.min(512, Math.floor(barCount)))
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1)
    // Natural song energy arc: gentle intro -> verse -> fuller chorus -> soft outro
    const macro = 0.32 + 0.55 * Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.sin(t * Math.PI * 3.2))
    h = Math.imul(h ^ (i * 2654435761), 1597334677)
    const micro = ((h >>> 0) % 1000) / 1000
    const val = Math.max(0.12, Math.min(0.98, macro * (0.62 + micro * 0.52)))
    out.push(Number(val.toFixed(3)))
  }
  return out
}

/** Computes effective gain (0..1.5) for a stem channel respecting global Solo & per-channel Mute. */
export function computeEffectiveStemGain(
  channel: StemMixChannelState,
  allChannels: ReadonlyArray<StemMixChannelState>
): number {
  const anySolo = allChannels.some((c) => c.solo)
  if (anySolo) {
    if (!channel.solo) return 0
    return channel.muted ? 0 : Math.max(0, Math.min(1.5, channel.gain))
  }
  if (channel.muted) return 0
  return Math.max(0, Math.min(1.5, channel.gain))
}

const ABC_BASE_SEMI: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11
}

/** Lightweight ABC notation parser producing timed MIDI note events for zero-GPU Web Audio preview. */
export function parseAbcToNoteEvents(abcText: string, fallbackBpm = 96): AbcNoteEvent[] {
  let bpm = fallbackBpm
  let unitBeats = 0.5 // default L:1/8 -> 0.5 quarter-note beats
  const lines = String(abcText || '').replace(/\r\n/g, '\n').split('\n')
  const musicTokens: string[] = []
  let activeVoice = 'default'
  let seenVocalVoice = false

  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('%') || line.startsWith('w:') || line.startsWith('W:')) continue
    const qMatch = line.match(/^Q:\s*(?:(\d+)\/(\d+)\s*=\s*)?(\d+)/i)
    if (qMatch) {
      const val = Number(qMatch[3])
      if (Number.isFinite(val) && val >= 40 && val <= 240) bpm = val
      continue
    }
    const lMatch = line.match(/^L:\s*(\d+)\/(\d+)/i)
    if (lMatch) {
      const num = Number(lMatch[1])
      const den = Number(lMatch[2])
      if (num > 0 && den > 0) unitBeats = (num / den) * 4
      continue
    }
    const vMatch = line.match(/^V:\s*([^\s]+)/i)
    if (vMatch) {
      activeVoice = vMatch[1].toLowerCase()
      if (activeVoice.includes('vocal')) seenVocalVoice = true
      continue
    }
    if (/^[A-Za-z]:/.test(line)) continue
    if (seenVocalVoice && activeVoice !== 'default' && !activeVoice.includes('vocal')) continue
    musicTokens.push(line)
  }

  const body = musicTokens
    .join(' ')
    .replace(/"[^"]*"/g, ' ') // strip chord annotations
    .replace(/\[[^\]]*\]/g, (grp) => {
      // Take top pitch from simple bracketed chords for melodic audition
      const firstNote = grp.match(/[\^_=]*[A-Ga-g][,']*(?:\d*\/?\d*)?/)
      return firstNote ? firstNote[0] : ' '
    })

  const secPerBeat = 60 / Math.max(40, bpm)
  const unitSec = unitBeats * secPerBeat
  const events: AbcNoteEvent[] = []
  let cursor = 0
  const noteRe = /([\^_=]*)([A-Ga-gz])([,']*)(\d*)(\/(\d*))?/g
  let m: RegExpExecArray | null
  while ((m = noteRe.exec(body)) !== null) {
    const acc = m[1] || ''
    const letter = m[2]
    const octMarks = m[3] || ''
    const numStr = m[4] || ''
    const hasSlash = Boolean(m[5])
    const denStr = m[6] || ''

    let mult = numStr ? Number(numStr) : 1
    if (hasSlash) {
      const den = denStr ? Number(denStr) : 2
      mult = mult / Math.max(1, den)
    }
    const dur = Math.max(0.06, Math.min(4.0, unitSec * mult))

    if (letter === 'z') {
      events.push({ midi: null, startSec: Number(cursor.toFixed(3)), durationSec: Number(dur.toFixed(3)) })
      cursor += dur
      continue
    }

    const upper = letter.toUpperCase()
    const baseSemi = ABC_BASE_SEMI[upper]
    if (baseSemi === undefined) continue
    let octave = letter === upper ? 4 : 5
    for (const ch of octMarks) {
      if (ch === "'") octave++
      else if (ch === ',') octave--
    }
    let accShift = 0
    for (const ch of acc) {
      if (ch === '^') accShift++
      else if (ch === '_') accShift--
    }
    const midi = Math.max(36, Math.min(96, (octave + 1) * 12 + baseSemi + accShift))
    events.push({ midi, startSec: Number(cursor.toFixed(3)), durationSec: Number(dur.toFixed(3)) })
    cursor += dur
    if (events.length >= 256) break
  }
  return events
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

export type SoftSynthTimbre = 'piano' | 'epiano' | 'guitar'

function triggerWarmVoice(
  ctx: AudioContext,
  freq: number,
  startAt: number,
  duration: number,
  timbre: SoftSynthTimbre,
  volume = 0.14
): void {
  const osc1 = ctx.createOscillator()
  const osc2 = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()

  if (timbre === 'guitar') {
    osc1.type = 'triangle'
    osc2.type = 'sawtooth'
    osc2.detune.value = 3
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2400, startAt)
    filter.frequency.exponentialRampToValueAtTime(520, startAt + Math.min(duration, 0.9))
  } else if (timbre === 'epiano') {
    osc1.type = 'sine'
    osc2.type = 'triangle'
    osc2.frequency.value = freq * 2
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2800, startAt)
  } else {
    osc1.type = 'triangle'
    osc2.type = 'sine'
    osc2.frequency.value = freq * 2
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(3200, startAt)
    filter.frequency.exponentialRampToValueAtTime(900, startAt + Math.min(duration, 1.1))
  }

  osc1.frequency.setValueAtTime(freq, startAt)
  if (timbre === 'guitar') osc2.frequency.setValueAtTime(freq, startAt)

  const g2 = ctx.createGain()
  g2.gain.value = timbre === 'guitar' ? 0.18 : 0.25

  gain.gain.setValueAtTime(0.0001, startAt)
  gain.gain.linearRampToValueAtTime(volume, startAt + 0.014)
  gain.gain.exponentialRampToValueAtTime(0.0008, startAt + Math.max(0.12, duration + 0.18))

  osc1.connect(filter)
  osc2.connect(g2)
  g2.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)

  osc1.start(startAt)
  osc2.start(startAt)
  const stopAt = startAt + Math.max(0.16, duration + 0.24)
  osc1.stop(stopAt)
  osc2.stop(stopAt)
}

let sharedSynthCtx: AudioContext | null = null

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedSynthCtx || sharedSynthCtx.state === 'closed') {
    sharedSynthCtx = new Ctor()
  }
  if (sharedSynthCtx.state === 'suspended') {
    void sharedSynthCtx.resume()
  }
  return sharedSynthCtx
}

/** Auditions a 4-chord progression softly via Web Audio warm piano/epiano voicing. */
export function auditionChordProgression(
  chordSymbols: string[],
  bpm = 96,
  timbre: SoftSynthTimbre = 'epiano'
): () => void {
  const ctx = getSharedAudioContext()
  if (!ctx || chordSymbols.length === 0) return () => undefined
  const beatSec = 60 / Math.max(60, Math.min(180, bpm))
  const chordDur = beatSec * 2
  const now = ctx.currentTime + 0.04
  let stopped = false

  chordSymbols.forEach((sym, cIdx) => {
    if (stopped) return
    const notes = chordSymbolToMidiNotes(sym, 3)
    const baseTime = now + cIdx * chordDur
    // Soft broken arpeggio strum
    notes.forEach((midi, nIdx) => {
      triggerWarmVoice(ctx, midiToFreq(midi), baseTime + nIdx * 0.032, chordDur * 0.92, timbre, 0.085)
    })
  })

  return () => {
    stopped = true
  }
}

/** Plays parsed ABC melody events via Web Audio soft synth with progress callback. */
export function playAbcSynthPreview(
  abcText: string,
  bpm: number,
  timbre: SoftSynthTimbre,
  onProgress?: (currentSec: number, totalSec: number, playing: boolean) => void
): () => void {
  const ctx = getSharedAudioContext()
  const events = parseAbcToNoteEvents(abcText, bpm)
  if (!ctx || events.length === 0) {
    onProgress?.(0, 0, false)
    return () => undefined
  }
  const totalSec = events[events.length - 1].startSec + events[events.length - 1].durationSec
  const startWall = ctx.currentTime + 0.05
  let cancelled = false

  for (const ev of events) {
    if (ev.midi === null) continue
    triggerWarmVoice(ctx, midiToFreq(ev.midi), startWall + ev.startSec, ev.durationSec * 0.94, timbre, 0.12)
  }

  let raf = 0
  const tick = () => {
    if (cancelled) return
    const elapsed = Math.max(0, ctx.currentTime - startWall)
    if (elapsed >= totalSec + 0.15) {
      onProgress?.(totalSec, totalSec, false)
      return
    }
    onProgress?.(Math.min(totalSec, elapsed), totalSec, true)
    raf = window.requestAnimationFrame(tick)
  }
  raf = window.requestAnimationFrame(tick)

  return () => {
    cancelled = true
    if (raf) window.cancelAnimationFrame(raf)
    if (sharedSynthCtx && sharedSynthCtx.state === 'running') {
      void sharedSynthCtx.close()
      sharedSynthCtx = null
    }
    onProgress?.(0, totalSec, false)
  }
}

const waveformCache = new Map<string, { peaks: number[]; durationSec: number }>()

/** Decodes a local studio-media URL into normalized fine-bar waveform peaks (cached). */
export async function decodeMediaWaveformPeaks(
  mediaUrl: string,
  barCount = 72
): Promise<{ peaks: number[]; durationSec: number } | null> {
  const key = `${mediaUrl}|${barCount}`
  const hit = waveformCache.get(key)
  if (hit) return hit
  const ctx = getSharedAudioContext()
  if (!ctx || !mediaUrl) return null
  try {
    const res = await fetch(mediaUrl)
    if (!res.ok) return null
    const arrBuf = await res.arrayBuffer()
    const audioBuf = await ctx.decodeAudioData(arrBuf.slice(0))
    const ch0 = audioBuf.getChannelData(0)
    const peaks = extractWaveformPeaksFromPcm(ch0, barCount)
    const result = { peaks, durationSec: audioBuf.duration || 0 }
    waveformCache.set(key, result)
    return result
  } catch {
    return null
  }
}
