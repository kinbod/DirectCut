// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * YuE2 / SheetSage2 原生两轨 ABC 乐谱引擎与官方创作编译器（纯 TypeScript 零依赖 1:1 精确移植）。
 *
 * 对齐上游脚本：
 * - abc_tools.py (parse_abc / inspect / compare / strip_chords)
 * - compile_score.py (compile_events)
 * - instrumentalize.py (convert_score)
 * - 官方 6 段式英文 style 描述符编译器、CJK 检测与增强逐词 LRC 字幕解析器
 *
 * 全部时间值均使用 BigInt 精确有理数 Frac 表示（四分音符为单位），零浮点误差。
 */

import { createHash } from 'node:crypto'
import type {
  AbcAffectedInsNote,
  AbcCompareReport,
  AbcCompileEventInput,
  AbcCompileResult,
  AbcInspectReport,
  AbcInstrumentalizeResult,
  AbcSectionLabel,
  AbcVoiceName,
  CompiledMusicStyleResult,
  KaraokeCaptionCue,
  KaraokeCaptionWord,
  MusicStyleSpec
} from './musicStudioTypes'

export const ABC_VOICES: readonly AbcVoiceName[] = ['Vocal', 'Ins'] as const
export const ABC_DURATIONS: ReadonlySet<number> = new Set([1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48])
export const ABC_QUALITIES: readonly string[] = [
  '',
  'm',
  'dim',
  'aug',
  '7',
  'maj7',
  'm7',
  'dim7',
  'm7b5',
  'sus4',
  'sus2',
  '6',
  'm6',
  '7sus4',
  'm(maj7)'
] as const
export const ABC_SECTIONS: ReadonlySet<string> = new Set<AbcSectionLabel>([
  'intro',
  'verse',
  'pre-chorus',
  'chorus',
  'bridge',
  'interlude',
  'outro',
  'instrumental'
])

const PITCH_NAME_RE = '[A-G](?:bb|##|b|#)?'
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
export const ABC_CHORD_RE = new RegExp(
  `^${PITCH_NAME_RE}(?:${ABC_QUALITIES.map(escapeRegex).join('|')})(?:/${PITCH_NAME_RE})?$`
)

const TOKEN_SOURCE =
  '"(?<chord>[^"\\n]*)"|\\[K:(?<key>[^\\]\\n]+)\\]|(?<acc>\\^\\^|__|\\^|_|=)?(?<note>[A-Ga-gz])(?<oct>[,\\\']*)(?<duration>[0-9]*)(?<tie>-?)'

const NATURAL: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11
}

const KEY_SHARPS_LIST = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#']
const KEY_MINOR_LIST = ['Abm', 'Ebm', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m']
export const ABC_KEYS: Readonly<Record<string, number>> = (() => {
  const map: Record<string, number> = {}
  KEY_SHARPS_LIST.forEach((k, idx) => {
    map[k] = idx - 7
  })
  KEY_MINOR_LIST.forEach((k, idx) => {
    map[k] = idx - 7
  })
  return map
})()

export class AbcError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AbcError'
  }
}

function fail(condition: boolean, message: string): void {
  if (condition) {
    throw new AbcError(message)
  }
}

// ============================================================
// Exact Rational Arithmetic (BigInt-backed Fraction)
// ============================================================

export function bigAbs(a: bigint): bigint {
  return a < 0n ? -a : a
}

export function bigGcd(a: bigint, b: bigint): bigint {
  let x = bigAbs(a)
  let y = bigAbs(b)
  while (y !== 0n) {
    const t = x % y
    x = y
    y = t
  }
  return x
}

export function bigLcm(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n
  return bigAbs((a / bigGcd(a, b)) * b)
}

export class Frac {
  readonly num: bigint
  readonly den: bigint

  constructor(num: bigint | number, den: bigint | number = 1n) {
    let n: bigint
    let d: bigint
    if (typeof num === 'number') {
      if (!Number.isInteger(num)) {
        throw new Error(`Frac numerator must be an integer, got float ${num}`)
      }
      n = BigInt(num)
    } else {
      n = num
    }
    if (typeof den === 'number') {
      if (!Number.isInteger(den)) {
        throw new Error(`Frac denominator must be an integer, got float ${den}`)
      }
      d = BigInt(den)
    } else {
      d = den
    }
    if (d === 0n) {
      throw new Error('Division by zero in Frac')
    }
    if (d < 0n) {
      n = -n
      d = -d
    }
    const g = bigGcd(n, d)
    this.num = n / g
    this.den = d / g
  }

  static ZERO = new Frac(0n, 1n)

  static parse(value: unknown, context = 'fraction'): Frac {
    if (value instanceof Frac) return value
    if (typeof value === 'boolean') {
      throw new Error(`${context}: use integer or fraction string, not a boolean`)
    }
    if (typeof value === 'number') {
      if (!Number.isInteger(value)) {
        throw new Error(`${context}: use integer or fraction string, not a float (${value})`)
      }
      return new Frac(BigInt(value), 1n)
    }
    if (typeof value === 'bigint') {
      return new Frac(value, 1n)
    }
    if (typeof value !== 'string') {
      throw new Error(`${context}: use integer or fraction string, not ${typeof value}`)
    }
    const trimmed = value.trim()
    const m = /^([+-]?\d+)(?:\/([+-]?\d+))?$/.exec(trimmed)
    if (!m) {
      throw new Error(`${context}: invalid fraction ${JSON.stringify(value)}`)
    }
    const n = BigInt(m[1])
    const d = m[2] !== undefined ? BigInt(m[2]) : 1n
    if (d === 0n) {
      throw new Error(`${context}: division by zero in ${JSON.stringify(value)}`)
    }
    return new Frac(n, d)
  }

  add(other: Frac): Frac {
    return new Frac(this.num * other.den + other.num * this.den, this.den * other.den)
  }

  sub(other: Frac): Frac {
    return new Frac(this.num * other.den - other.num * this.den, this.den * other.den)
  }

  mul(other: Frac): Frac {
    return new Frac(this.num * other.num, this.den * other.den)
  }

  mulInt(k: number | bigint): Frac {
    const kb = typeof k === 'bigint' ? k : BigInt(k)
    return new Frac(this.num * kb, this.den)
  }

  div(other: Frac): Frac {
    return new Frac(this.num * other.den, this.den * other.num)
  }

  divInt(k: number | bigint): Frac {
    const kb = typeof k === 'bigint' ? k : BigInt(k)
    return new Frac(this.num, this.den * kb)
  }

  cmp(other: Frac): number {
    const lhs = this.num * other.den
    const rhs = other.num * this.den
    if (lhs < rhs) return -1
    if (lhs > rhs) return 1
    return 0
  }

  eq(other: Frac): boolean {
    return this.num === other.num && this.den === other.den
  }

  lt(other: Frac): boolean {
    return this.cmp(other) < 0
  }

  lte(other: Frac): boolean {
    return this.cmp(other) <= 0
  }

  gt(other: Frac): boolean {
    return this.cmp(other) > 0
  }

  gte(other: Frac): boolean {
    return this.cmp(other) >= 0
  }

  toNumber(): number {
    return Number(this.num) / Number(this.den)
  }

  toString(): string {
    return this.den === 1n ? this.num.toString() : `${this.num.toString()}/${this.den.toString()}`
  }
}

export function isPowerOfTwo(n: bigint | number): boolean {
  const b = typeof n === 'bigint' ? n : BigInt(n)
  return b > 0n && (b & (b - 1n)) === 0n
}

// ============================================================
// Key Signature & Meter Helpers
// ============================================================

export function keyAccidentals(key: string): Record<string, number> {
  fail(!(key in ABC_KEYS), `Unsupported key ${JSON.stringify(key)}; use a standard major or minor K: field`)
  const count = ABC_KEYS[key]
  const result: Record<string, number> = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 }
  const letters = count > 0 ? 'FCGDAEB' : 'BEADGCF'
  const sign = count > 0 ? 1 : -1
  for (let i = 0; i < Math.abs(count); i += 1) {
    result[letters[i]] = sign
  }
  return result
}

export function meterValue(text: string): [number, number] {
  const m = /^([1-9][0-9]*)\/([1-9][0-9]*)$/.exec(text)
  fail(m === null, `Unsupported meter ${JSON.stringify(text)}; write an explicit fraction`)
  const n = Number(m![1])
  const d = Number(m![2])
  fail(d > 1024 || !isPowerOfTwo(d), `Unsupported meter denominator ${d}`)
  return [n, d]
}

// ============================================================
// Parsed Score Data Structures
// ============================================================

export interface ParsedNote {
  onset: Frac
  pitch: number
  duration: Frac
}

export interface ParsedBar {
  start: Frac
  length: Frac
  meter: [number, number]
}

export interface ParsedChord {
  time: Frac
  symbol: string
}

export interface ParsedKeyChange {
  time: Frac
  key: string
}

export interface ParsedVoice {
  meter: [number, number]
  key: string
  time: Frac
  notes: ParsedNote[]
  bars: ParsedBar[]
  chords: ParsedChord[]
  keys: ParsedKeyChange[]
  pending: { pitch: number; written: number } | null
}

export interface ParsedAbcScore {
  text: string
  unit: Frac
  bpm: number
  voices: Record<AbcVoiceName, ParsedVoice>
  musicLines: Map<number, AbcVoiceName>
}

function splitLinesPreserveNone(text: string): string[] {
  if (!text) return []
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const parts = normalized.split('\n')
  if (parts.length > 0 && parts[parts.length - 1] === '') {
    parts.pop()
  }
  return parts
}

function splitLinesKeepEnds(text: string): string[] {
  const out: string[] = []
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '\r') {
      if (i + 1 < text.length && text[i + 1] === '\n') {
        out.push(text.slice(start, i + 2))
        i += 1
      } else {
        out.push(text.slice(start, i + 1))
      }
      start = i + 1
    } else if (ch === '\n') {
      out.push(text.slice(start, i + 1))
      start = i + 1
    }
  }
  if (start < text.length) {
    out.push(text.slice(start))
  }
  return out
}

const ACC_MAP: Readonly<Record<string, number>> = {
  '=': 0,
  _: -1,
  __: -2,
  '^': 1,
  '^^': 2
}

function parseBar(body: string, voice: ParsedVoice, unit: Frac, context: string): void {
  const [n, d] = voice.meter
  const length = new Frac(4 * n, d)
  const start = voice.time
  let offset = Frac.ZERO
  // Native exporters propagate accidentals by letter across octaves within a bar.
  let local: Record<string, number> = {}

  if (body === 'Z') {
    fail(voice.pending !== null, `${context}: tie enters a full-measure rest`)
    offset = length
  } else {
    let cursor = 0
    const tokenRe = new RegExp(TOKEN_SOURCE, 'y')
    while (cursor < body.length) {
      if (/\s/.test(body[cursor])) {
        cursor += 1
        continue
      }
      tokenRe.lastIndex = cursor
      const match = tokenRe.exec(body)
      fail(match === null, `${context}: unsupported token at ${JSON.stringify(body.slice(cursor, cursor + 24))}`)
      cursor = tokenRe.lastIndex
      const groups = match!.groups ?? {}
      const chord = groups.chord
      const keyInline = groups.key
      fail(offset.gte(length), `${context}: event after the measure end`)
      if (chord !== undefined) {
        fail(!ABC_CHORD_RE.test(chord), `${context}: unsupported chord ${JSON.stringify(chord)}`)
        voice.chords.push({ time: start.add(offset), symbol: chord })
        continue
      }
      if (keyInline !== undefined) {
        keyAccidentals(keyInline)
        voice.key = keyInline
        voice.keys.push({ time: start.add(offset), key: keyInline })
        local = {}
        continue
      }
      const note = groups.note!
      const acc = groups.acc || ''
      const octave = groups.oct || ''
      const tie = groups.tie || ''
      const units = Number(groups.duration || '1')
      fail(!ABC_DURATIONS.has(units), `${context}: unsupported duration ${units}; split it into tied supported lengths`)
      const duration = unit.mulInt(units * 4)
      fail(offset.add(duration).gt(length), `${context}: note/rest exceeds meter duration`)
      fail(octave.includes(',') && octave.includes("'"), `${context}: mixed octave marks`)
      if (note === 'z') {
        fail(Boolean(acc || octave || tie), `${context}: a rest cannot have accidentals, octave marks or ties`)
        fail(voice.pending !== null, `${context}: tie enters a rest`)
      } else {
        const letter = note.toUpperCase()
        const isLower = note === note.toLowerCase()
        let written = 60 + NATURAL[letter] + (isLower ? 12 : 0)
        const primes = (octave.match(/'/g) ?? []).length
        const commas = (octave.match(/,/g) ?? []).length
        written += 12 * (primes - commas)
        let alteration = letter in local ? local[letter] : keyAccidentals(voice.key)[letter]
        if (acc) {
          alteration = ACC_MAP[acc]
          local[letter] = alteration
        }
        let pitch = written + alteration
        if (voice.pending !== null) {
          const { pitch: oldPitch, written: oldWritten } = voice.pending
          // An unmarked continuation retains its tied accidental across a barline.
          // It does not alter later untied notes in that bar.
          if (!acc && written === oldWritten) {
            pitch = oldPitch
          }
          fail(pitch !== oldPitch, `${context}: tie changes pitch from ${oldPitch} to ${pitch}`)
          const last = voice.notes[voice.notes.length - 1]
          last.duration = last.duration.add(duration)
        } else {
          fail(pitch < 0 || pitch > 127, `${context}: pitch ${pitch} is outside MIDI range`)
          voice.notes.push({ onset: start.add(offset), pitch, duration })
        }
        voice.pending = tie ? { pitch, written } : null
      }
      offset = offset.add(duration)
    }
  }
  fail(!offset.eq(length), `${context}: duration ${offset.toString()} quarter notes != meter duration ${length.toString()}`)
  voice.bars.push({ start, length, meter: [n, d] })
  voice.time = voice.time.add(length)
}

function barsEqual(a: ParsedBar[], b: ParsedBar[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (
      !a[i].start.eq(b[i].start) ||
      !a[i].length.eq(b[i].length) ||
      a[i].meter[0] !== b[i].meter[0] ||
      a[i].meter[1] !== b[i].meter[1]
    ) {
      return false
    }
  }
  return true
}

function keysEqual(a: ParsedKeyChange[], b: ParsedKeyChange[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (!a[i].time.eq(b[i].time) || a[i].key !== b[i].key) return false
  }
  return true
}

function notesEqual(a: ParsedNote, b: ParsedNote): boolean {
  return a.onset.eq(b.onset) && a.pitch === b.pitch && a.duration.eq(b.duration)
}

/** 解析 YuE2 / SheetSage2 原生两轨 ABC 乐谱 */
export function parseAbc(text: string): ParsedAbcScore {
  const lines = splitLinesPreserveNone(text)
  fail(lines.length < 12, 'Incomplete native two-voice ABC')
  fail(lines[0] !== 'X:1' || lines[1] !== 'T:', 'Expected native X:1 and blank T: header')
  fail(!lines[2].startsWith('M:'), 'Missing header M:')
  const meter = meterValue(lines[2].slice(2))
  const unitMatch = /^L:1\/([1-9][0-9]*)$/.exec(lines[3])
  fail(unitMatch === null, 'Expected L:1/<power of two>, usually L:1/32')
  const denominator = Number(unitMatch![1])
  fail(denominator > 1024 || !isPowerOfTwo(denominator), 'Unsupported L: denominator')
  const unit = new Frac(1, denominator)
  const tempoMatch = /^Q:1\/4=([1-9][0-9]*)$/.exec(lines[4])
  fail(tempoMatch === null, 'Expected integer quarter-note tempo Q:1/4=<BPM>')
  const expectedVocal = 'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"'
  const expectedIns = 'V: Ins clef=treble name="Ins Melody" snm="Inst."'
  fail(lines[5] !== expectedVocal || lines[6] !== expectedIns, 'Preserve native Vocal and Ins voice definitions')
  fail(!lines[7].startsWith('K:'), 'Missing header K:')
  const key = lines[7].slice(2)
  keyAccidentals(key)

  const makeVoice = (): ParsedVoice => ({
    meter: [meter[0], meter[1]],
    key,
    time: Frac.ZERO,
    notes: [],
    bars: [],
    chords: [],
    keys: [{ time: Frac.ZERO, key }],
    pending: null
  })
  const voices: Record<AbcVoiceName, ParsedVoice> = {
    Vocal: makeVoice(),
    Ins: makeVoice()
  }
  const musicLines = new Map<number, AbcVoiceName>()
  let cursor = 8
  let group = 0

  while (cursor < lines.length) {
    while (cursor < lines.length && lines[cursor].startsWith('% ')) {
      cursor += 1
    }
    fail(cursor === lines.length, 'Dangling section comment without music')
    group += 1
    const counts: number[] = []
    for (const name of ABC_VOICES) {
      const context = `group ${group}, ${name}`
      fail(cursor >= lines.length || lines[cursor] !== `V: ${name}`, `${context}: expected V: ${name}`)
      cursor += 1
      const voice = voices[name]
      const fields = new Set<string>()
      while (cursor < lines.length && (lines[cursor].startsWith('M:') || lines[cursor].startsWith('K:'))) {
        const colon = lines[cursor].indexOf(':')
        const fieldName = lines[cursor].slice(0, colon)
        const value = lines[cursor].slice(colon + 1)
        fail(fields.has(fieldName), `${context}: duplicate ${fieldName}: field`)
        fields.add(fieldName)
        if (fieldName === 'M') {
          voice.meter = meterValue(value)
        } else {
          keyAccidentals(value)
          voice.key = value
          voice.keys.push({ time: voice.time, key: value })
        }
        cursor += 1
      }
      fail(cursor >= lines.length, `${context}: missing music line`)
      const line = lines[cursor]
      fail(!line.endsWith('|'), `${context}: music line must end with a plain barline`)
      musicLines.set(cursor, name)
      cursor += 1
      const bars: string[] = []
      for (const rawBar of line.slice(0, -1).split('|')) {
        const bar = rawBar.trim()
        fail(!bar, `${context}: empty measure or unsupported double/repeat barline`)
        const restMatch = /^Z([2-4])?$/.exec(bar)
        if (restMatch) {
          const count = Number(restMatch[1] || '1')
          for (let k = 0; k < count; k += 1) bars.push('Z')
        } else {
          bars.push(bar)
        }
      }
      fail(bars.length < 1 || bars.length > 4, `${context}: expected 1–4 measures after expanding Z rests`)
      counts.push(bars.length)
      for (const bar of bars) {
        parseBar(bar, voice, unit, `${context}, bar ${voice.bars.length + 1}`)
      }
    }
    fail(counts[0] !== counts[1], `group ${group}: voices have different measure counts`)
  }

  for (const name of ABC_VOICES) {
    fail(voices[name].pending !== null, `${name}: unresolved tie at end of score`)
  }
  fail(voices.Ins.chords.length > 0, 'Native chord symbols belong in Vocal, not Ins')
  fail(!barsEqual(voices.Vocal.bars, voices.Ins.bars), 'Voice meter/time grids differ')
  fail(!keysEqual(voices.Vocal.keys, voices.Ins.keys), 'Voice key-change timelines differ')

  return {
    text,
    unit,
    bpm: Number(tempoMatch![1]),
    voices,
    musicLines
  }
}

export function buildAbcReport(score: ParsedAbcScore): AbcInspectReport {
  const voiceReport = (name: AbcVoiceName) => {
    const v = score.voices[name]
    return {
      sounding_notes: v.notes.length,
      measures: v.bars.length,
      notes: v.notes.map((n) => ({
        onset_quarters: n.onset.toString(),
        midi_pitch: n.pitch,
        duration_quarters: n.duration.toString()
      })),
      chords: v.chords.map((c): [string, string] => [c.time.toString(), c.symbol]),
      keys: v.keys.map((k): [string, string] => [k.time.toString(), k.key]),
      bars: v.bars.map((b): [string, string, [number, number]] => [
        b.start.toString(),
        b.length.toString(),
        [b.meter[0], b.meter[1]]
      ])
    }
  }
  return {
    scope: 'native-dialect structural check; not native serializer reconstruction or audio verification',
    sha256: createHash('sha256').update(score.text, 'utf8').digest('hex'),
    bpm: score.bpm,
    unit_length: score.unit.toString(),
    duration_quarters: score.voices.Vocal.time.toString(),
    nominal_duration_seconds: score.voices.Vocal.time.mulInt(60).divInt(score.bpm).toNumber(),
    voices: {
      Vocal: voiceReport('Vocal'),
      Ins: voiceReport('Ins')
    }
  }
}

export function inspectAbc(text: string): AbcInspectReport {
  return buildAbcReport(parseAbc(text))
}

export function compareParsedAbc(
  before: ParsedAbcScore,
  after: ParsedAbcScore,
  names: readonly AbcVoiceName[] = ABC_VOICES,
  allowTempoChange = false
): AbcCompareReport {
  const differences: string[] = []
  if (before.bpm !== after.bpm && !allowTempoChange) {
    differences.push('quarter-note tempo differs')
  }
  for (const name of names) {
    const a = before.voices[name]
    const b = after.voices[name]
    if (!barsEqual(a.bars, b.bars)) {
      differences.push(`${name}: bar meter/time grid differs`)
    }
    const lenMismatch = a.notes.length !== b.notes.length
    let firstDiff = -1
    const common = Math.min(a.notes.length, b.notes.length)
    for (let i = 0; i < common; i += 1) {
      if (!notesEqual(a.notes[i], b.notes[i])) {
        firstDiff = i
        break
      }
    }
    if (firstDiff >= 0 || lenMismatch) {
      const idx = firstDiff >= 0 ? firstDiff : common
      differences.push(`${name}: sounding notes differ starting at note ${idx + 1} (pitch, onset or duration)`)
    }
  }
  return {
    match: differences.length === 0,
    compared_voices: [...names],
    tempo_change_allowed: allowTempoChange,
    differences,
    scope: 'exact symbolic melody and meter; no claim about generated audio or unchanged harmony'
  }
}

export function compareAbc(
  beforeText: string,
  afterText: string,
  opts?: { voices?: 'both' | AbcVoiceName; allowTempoChange?: boolean }
): AbcCompareReport {
  const voiceMode = opts?.voices ?? 'both'
  const names: readonly AbcVoiceName[] = voiceMode === 'both' ? ABC_VOICES : [voiceMode]
  return compareParsedAbc(parseAbc(beforeText), parseAbc(afterText), names, Boolean(opts?.allowTempoChange))
}

/** 去除 ABC 乐谱内双引号和弦记号（保留头部引号），可选仅保留单一声部 */
export function stripAbcChords(text: string, keepVoice: 'both' | AbcVoiceName = 'both'): string {
  const source = parseAbc(text)
  const lines = splitLinesKeepEnds(text)
  for (const [index, name] of source.musicLines.entries()) {
    const tokenRe = new RegExp(TOKEN_SOURCE, 'g')
    lines[index] = lines[index].replace(tokenRe, (full, ...args: unknown[]) => {
      const groups = (args[args.length - 1] ?? {}) as Record<string, string | undefined>
      if (groups.chord !== undefined) return ''
      if (keepVoice !== 'both' && name !== keepVoice && groups.note !== undefined) {
        return `z${groups.duration || ''}`
      }
      return full
    })
  }
  const output = lines.join('')
  const result = parseAbc(output)
  const names: readonly AbcVoiceName[] = keepVoice === 'both' ? ABC_VOICES : [keepVoice]
  const invariant = compareParsedAbc(source, result, names, false)
  fail(!invariant.match, `Chord removal changed melody: ${invariant.differences.join('; ')}`)
  fail(
    result.voices.Vocal.chords.length > 0 || result.voices.Ins.chords.length > 0,
    'Chord removal left a chord symbol'
  )
  if (keepVoice !== 'both') {
    for (const vName of ABC_VOICES) {
      if (vName !== keepVoice && result.voices[vName].notes.length > 0) {
        fail(true, 'Unselected voice was not silenced')
      }
    }
  }
  return output
}

// ============================================================
// Event Compiler (compile_score.py)
// ============================================================

const SORTED_DURATIONS_DESC = Array.from(ABC_DURATIONS).sort((a, b) => b - a)

function splitDurations(value: Frac): number[] {
  if (value.den !== 1n || value.num <= 0n) {
    throw new Error(`Unrepresentable duration in ABC units: ${value.toString()}`)
  }
  let left = Number(value.num)
  const result: number[] = []
  for (const part of SORTED_DURATIONS_DESC) {
    while (left >= part) {
      result.push(part)
      left -= part
    }
  }
  return result
}

function spellPitch(pitch: number, key: string, active: Record<string, number>): string {
  const signature = keyAccidentals(key)
  let sigSum = 0
  for (const letter of Object.keys(signature)) sigSum += signature[letter]
  const preferSharp = sigSum >= 0

  let bestScore: [number, number, number] | null = null
  let bestLetter = 'C'
  let bestAlteration = 0
  let bestOctave = 0

  for (const [letter, pc] of Object.entries(NATURAL)) {
    for (const alteration of [-1, 0, 1]) {
      const base = pitch - alteration - 60 - pc
      if (((base % 12) + 12) % 12 !== 0) continue
      const octave = Math.floor(base / 12)
      const s0 = alteration !== signature[letter] ? 1 : 0
      const s1 = Math.abs(alteration)
      const s2 = preferSharp ? (alteration < 0 ? 1 : 0) : alteration > 0 ? 1 : 0
      if (
        bestScore === null ||
        s0 < bestScore[0] ||
        (s0 === bestScore[0] && s1 < bestScore[1]) ||
        (s0 === bestScore[0] && s1 === bestScore[1] && s2 < bestScore[2])
      ) {
        bestScore = [s0, s1, s2]
        bestLetter = letter
        bestAlteration = alteration
        bestOctave = octave
      }
    }
  }

  let accidental = ''
  const currentAlt = bestLetter in active ? active[bestLetter] : signature[bestLetter]
  if (bestAlteration !== currentAlt) {
    accidental = bestAlteration === -1 ? '_' : bestAlteration === 0 ? '=' : '^'
    active[bestLetter] = bestAlteration
  }

  const name =
    bestOctave < 0
      ? bestLetter + ','.repeat(-bestOctave)
      : bestOctave === 0
        ? bestLetter
        : bestLetter.toLowerCase() + "'".repeat(bestOctave - 1)
  return accidental + name
}

function compressBars(bars: string[]): string {
  const result: string[] = []
  let index = 0
  while (index < bars.length) {
    if (bars[index] !== 'Z') {
      result.push(`${bars[index]}|`)
      index += 1
      continue
    }
    let end = index + 1
    while (end < bars.length && bars[end] === 'Z') end += 1
    const count = end - index
    result.push(`Z${count > 1 ? String(count) : ''}|`)
    index = end
  }
  return result.join('')
}

function dedupChords(events: Array<{ time: Frac; symbol: string }>): Array<{ time: Frac; symbol: string }> {
  const result: Array<{ time: Frac; symbol: string }> = []
  for (const item of events) {
    if (result.length === 0 || result[result.length - 1].symbol !== item.symbol) {
      result.push(item)
    }
  }
  return result
}

function chordsSeqEqual(
  a: Array<{ time: Frac; symbol: string }>,
  b: Array<{ time: Frac; symbol: string }>
): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (!a[i].time.eq(b[i].time) || a[i].symbol !== b[i].symbol) return false
  }
  return true
}

/** 编译 beat-domain 事件 JSON 为 YuE2 原生纯音乐 ABC 乐谱并执行往返自检 */
export function compileEventsToAbc(data: AbcCompileEventInput): AbcCompileResult {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Score requires bpm, key, bars, notes and optional chords')
  }
  const allowedKeys = new Set(['bpm', 'key', 'bars', 'notes', 'chords'])
  for (const k of Object.keys(data)) {
    if (!allowedKeys.has(k)) {
      throw new Error(`Unknown score field: ${k}`)
    }
  }
  const bpm = data.bpm
  if (typeof bpm !== 'number' || !Number.isInteger(bpm) || bpm <= 0) {
    throw new Error('bpm must be a positive integer quarter-note tempo')
  }
  let curKey = data.key ?? 'C'
  keyAccidentals(curKey)
  if (!Array.isArray(data.bars) || data.bars.length === 0) {
    throw new Error('bars must be a nonempty list')
  }

  interface CompiledBar {
    start: Frac
    end: Frac
    meter: string
    key: string
    section: string | null
  }
  const bars: CompiledBar[] = []
  let time = Frac.ZERO
  let curMeter = '4/4'
  let curSection: string | null = null
  let unitDen = 32n

  const allowedBarKeys = new Set(['meter', 'key', 'section'])
  for (let i = 0; i < data.bars.length; i += 1) {
    const item = data.bars[i]
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`bar ${i + 1}: must be an object with meter, key, section`)
    }
    for (const bk of Object.keys(item)) {
      if (!allowedBarKeys.has(bk)) {
        throw new Error(`bar ${i + 1}: only meter, key and section are supported`)
      }
    }
    curMeter = item.meter ?? curMeter
    curKey = item.key ?? curKey
    const [n, d] = meterValue(curMeter)
    keyAccidentals(curKey)
    unitDen = bigLcm(unitDen, BigInt(4 * d))
    const incoming: string | null = item.section ?? curSection
    if (incoming !== null && !ABC_SECTIONS.has(incoming)) {
      throw new Error(`bar ${i + 1}: section must be one of ${Array.from(ABC_SECTIONS).sort().join(', ')}`)
    }
    curSection = incoming
    const end = time.add(new Frac(4 * n, d))
    bars.push({ start: time, end, meter: curMeter, key: curKey, section: curSection })
    time = end
  }

  const notes: ParsedNote[] = []
  const rawNotes = data.notes ?? []
  if (!Array.isArray(rawNotes)) {
    throw new Error('notes must be an array of [onset, duration, midiPitch]')
  }
  for (let i = 0; i < rawNotes.length; i += 1) {
    const item = rawNotes[i]
    if (!Array.isArray(item) || item.length !== 3) {
      throw new Error(`note ${i + 1}: expected [onset, duration, MIDI pitch]`)
    }
    const start = Frac.parse(item[0], `note ${i + 1} onset`)
    const duration = Frac.parse(item[1], `note ${i + 1} duration`)
    const pitch = item[2]
    if (typeof pitch !== 'number' || !Number.isInteger(pitch) || pitch < 0 || pitch > 127) {
      throw new Error(`note ${i + 1}: pitch must be one MIDI integer; reduce polyphony first`)
    }
    if (start.lt(Frac.ZERO) || duration.lte(Frac.ZERO) || start.add(duration).gt(time)) {
      throw new Error(`note ${i + 1}: onset/duration is outside the score`)
    }
    notes.push({ onset: start, pitch, duration })
    unitDen = bigLcm(unitDen, start.divInt(4).den)
    unitDen = bigLcm(unitDen, duration.divInt(4).den)
  }
  notes.sort((a, b) => a.onset.cmp(b.onset) || a.pitch - b.pitch || a.duration.cmp(b.duration))
  if (notes.length === 0) {
    throw new Error('Instrumental score has no sounding notes')
  }
  for (let i = 1; i < notes.length; i += 1) {
    const prev = notes[i - 1]
    const cur = notes[i]
    if (prev.onset.add(prev.duration).gt(cur.onset)) {
      throw new Error(`Overlapping melody notes at quarter ${cur.onset.toString()}; choose one lead line before compilation`)
    }
  }

  const chords: ParsedChord[] = []
  const rawChords = data.chords ?? []
  if (!Array.isArray(rawChords)) {
    throw new Error('chords must be an array of [onset, symbol]')
  }
  for (let i = 0; i < rawChords.length; i += 1) {
    const item = rawChords[i]
    if (!Array.isArray(item) || item.length !== 2) {
      throw new Error(`chord ${i + 1}: expected [onset, symbol]`)
    }
    const when = Frac.parse(item[0], `chord ${i + 1} onset`)
    const symbol = item[1]
    if (when.lt(Frac.ZERO) || when.gte(time) || typeof symbol !== 'string' || !ABC_CHORD_RE.test(symbol)) {
      throw new Error(`chord ${i + 1}: unsupported symbol or onset`)
    }
    chords.push({ time: when, symbol })
    unitDen = bigLcm(unitDen, when.divInt(4).den)
  }
  chords.sort((a, b) => a.time.cmp(b.time) || a.symbol.localeCompare(b.symbol))
  for (let i = 1; i < chords.length; i += 1) {
    if (chords[i - 1].time.eq(chords[i].time)) {
      throw new Error('Conflicting/duplicate chord events at the same onset; choose one harmony timeline')
    }
  }

  if (unitDen > 1024n || !isPowerOfTwo(unitDen)) {
    throw new Error('Rhythm is outside the power-of-two training grid; explicitly quantize tuplets and record the changes')
  }

  const unitQuarters = new Frac(4n, unitDen)
  const ins: string[] = []
  const vocal: string[] = []

  for (const bar of bars) {
    const { start, end } = bar
    const events = notes.filter((n) => n.onset.lt(end) && n.onset.add(n.duration).gt(start))
    const pieces: string[] = []
    let cursor = start
    const active: Record<string, number> = {}
    for (const ev of events) {
      const a = ev.onset.gt(start) ? ev.onset : start
      const evEnd = ev.onset.add(ev.duration)
      const b = evEnd.lt(end) ? evEnd : end
      if (a.gt(cursor)) {
        for (const u of splitDurations(a.sub(cursor).div(unitQuarters))) {
          pieces.push(`z${u !== 1 ? String(u) : ''}`)
        }
      }
      const parts = splitDurations(b.sub(a).div(unitQuarters))
      for (let i = 0; i < parts.length; i += 1) {
        const count = parts[i]
        const tie = i < parts.length - 1 || b.lt(evEnd) ? '-' : ''
        pieces.push(`${spellPitch(ev.pitch, bar.key, active)}${count !== 1 ? String(count) : ''}${tie}`)
      }
      cursor = b
    }
    if (cursor.lt(end)) {
      for (const u of splitDurations(end.sub(cursor).div(unitQuarters))) {
        pieces.push(`z${u !== 1 ? String(u) : ''}`)
      }
    }
    ins.push(events.length > 0 ? pieces.join('') : 'Z')

    let current: string | null = null
    for (let i = chords.length - 1; i >= 0; i -= 1) {
      if (chords[i].time.lte(start)) {
        current = chords[i].symbol
        break
      }
    }
    const changes: Array<{ time: Frac; symbol: string | null }> = [{ time: start, symbol: current }]
    for (const ch of chords) {
      if (ch.time.gt(start) && ch.time.lt(end)) {
        changes.push({ time: ch.time, symbol: ch.symbol })
      }
    }
    const chunks: string[] = []
    for (let i = 0; i < changes.length; i += 1) {
      const ch = changes[i]
      const stop = i + 1 < changes.length ? changes[i + 1].time : end
      if (ch.symbol) chunks.push(`"${ch.symbol}"`)
      for (const u of splitDurations(stop.sub(ch.time).div(unitQuarters))) {
        chunks.push(`z${u !== 1 ? String(u) : ''}`)
      }
    }
    vocal.push(changes.some((c) => c.symbol !== null) ? chunks.join('') : 'Z')
  }

  const lines: string[] = [
    'X:1',
    'T:',
    `M:${bars[0].meter}`,
    `L:1/${unitDen.toString()}`,
    `Q:1/4=${bpm}`,
    'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"',
    'V: Ins clef=treble name="Ins Melody" snm="Inst."',
    `K:${bars[0].key}`
  ]

  let idx = 0
  while (idx < bars.length) {
    const bar = bars[idx]
    const prev = idx > 0 ? bars[idx - 1] : bar
    let end = idx + 1
    while (
      end < bars.length &&
      end - idx < 4 &&
      bars[end].meter === bar.meter &&
      bars[end].key === bar.key &&
      bars[end].section === bar.section
    ) {
      end += 1
    }
    if (bar.section !== null && (idx === 0 || bar.section !== prev.section)) {
      lines.push(`% ${bar.section}`)
    }
    for (const [voiceName, rendered] of [
      ['Vocal', vocal],
      ['Ins', ins]
    ] as const) {
      lines.push(`V: ${voiceName}`)
      if (bar.meter !== prev.meter) lines.push(`M:${bar.meter}`)
      if (bar.key !== prev.key) lines.push(`K:${bar.key}`)
      lines.push(compressBars(rendered.slice(idx, end)))
    }
    idx = end
  }

  const abc = `${lines.join('\n')}\n`
  const parsed = parseAbc(abc)
  const insNotes = parsed.voices.Ins.notes
  if (
    parsed.voices.Vocal.notes.length !== 0 ||
    insNotes.length !== notes.length ||
    insNotes.some((n, i) => !notesEqual(n, notes[i]))
  ) {
    throw new Error('Internal note roundtrip failed')
  }
  if (!chordsSeqEqual(dedupChords(parsed.voices.Vocal.chords), dedupChords(chords))) {
    throw new Error('Internal harmony roundtrip failed')
  }

  const check = buildAbcReport(parsed)
  check.event_roundtrip = true
  check.scope = 'Portable compiler and independent ABC event parser; not the original training exporter'
  return { abc, check }
}

// ============================================================
// Vocal -> Ins Transfer (instrumentalize.py)
// ============================================================

function extractSectionStarts(text: string, score: ParsedAbcScore): Map<string, AbcSectionLabel> {
  const lines = splitLinesPreserveNone(text)
  let cursor = 0
  let pending: AbcSectionLabel | null = null
  const result = new Map<string, AbcSectionLabel>()
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (line.startsWith('% ')) {
      const label = line.slice(2).trim()
      if (!ABC_SECTIONS.has(label)) {
        throw new Error(`Unknown section label: ${label}`)
      }
      pending = label as AbcSectionLabel
    }
    if (score.musicLines.get(i) !== 'Vocal') continue
    if (pending !== null) {
      const barStart = score.voices.Vocal.bars[cursor].start.toString()
      result.set(barStart, pending)
      pending = null
    }
    for (const rawBar of line.slice(0, -1).split('|')) {
      const restMatch = /^Z([2-4])?$/.exec(rawBar.trim())
      cursor += restMatch ? Number(restMatch[1] || '1') : 1
    }
  }
  return result
}

function subtractIntervals(
  start: Frac,
  duration: Frac,
  occupied: Array<[Frac, Frac]>
): Array<[Frac, Frac]> {
  let pieces: Array<[Frac, Frac]> = [[start, start.add(duration)]]
  for (const [left, right] of occupied) {
    const remaining: Array<[Frac, Frac]> = []
    for (const [a, b] of pieces) {
      if (right.lte(a) || left.gte(b)) {
        remaining.push([a, b])
      } else {
        if (a.lt(left)) remaining.push([a, left])
        if (right.lt(b)) remaining.push([right, b])
      }
    }
    pieces = remaining
  }
  return pieces
}

/** 提取原生 ABC 中的 % section 顺序列表 */
export function extractAbcSections(text: string): string[] {
  if (!text) return []
  const sections: string[] = []
  for (const line of splitLinesPreserveNone(text)) {
    if (line.startsWith('% ')) {
      const label = line.slice(2).trim()
      if (label) sections.push(label)
    }
  }
  return sections
}

/** 区间减法无损将 Vocal 旋律移入 Ins，Vocal 仅留休止与每小节显式活跃和弦 */
export function instrumentalizeAbc(
  text: string,
  opts?: { overlap?: 'vocal' | 'error'; keepChords?: boolean }
): AbcInstrumentalizeResult {
  const overlap = opts?.overlap ?? 'vocal'
  const keepChords = opts?.keepChords !== false
  if (overlap !== 'vocal' && overlap !== 'error') {
    throw new Error('overlap must be vocal or error')
  }
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Need a nonempty native score')
  }
  const source = parseAbc(text)
  const vocal = source.voices.Vocal
  const ins = source.voices.Ins
  if (vocal.notes.length === 0 && ins.notes.length === 0) {
    throw new Error('The score contains no sounding notes')
  }

  const occupied: Array<[Frac, Frac]> = vocal.notes.map((n) => [n.onset, n.onset.add(n.duration)])
  const merged: ParsedNote[] = vocal.notes.map((n) => ({ onset: n.onset, pitch: n.pitch, duration: n.duration }))
  const affected: AbcAffectedInsNote[] = []
  let unchanged = 0

  for (let i = 0; i < ins.notes.length; i += 1) {
    const note = ins.notes[i]
    const pieces = subtractIntervals(note.onset, note.duration, occupied)
    const noteEnd = note.onset.add(note.duration)
    if (pieces.length === 1 && pieces[0][0].eq(note.onset) && pieces[0][1].eq(noteEnd)) {
      unchanged += 1
    } else {
      if (overlap === 'error') {
        throw new Error('Vocal and Ins overlap; choose vocal priority or edit the arrangement explicitly')
      }
      affected.push({
        ins_note: i,
        onset: note.onset.toString(),
        pitch: note.pitch,
        duration: note.duration.toString(),
        retained_segments: pieces.map(([a, b]): [string, string] => [a.toString(), b.sub(a).toString()])
      })
    }
    for (const [a, b] of pieces) {
      merged.push({ onset: a, pitch: note.pitch, duration: b.sub(a) })
    }
  }
  merged.sort((a, b) => a.onset.cmp(b.onset) || a.pitch - b.pitch || a.duration.cmp(b.duration))

  const sections = extractSectionStarts(text, source)
  const barStarts = new Set(vocal.bars.map((b) => b.start.toString()))
  if (vocal.keys.some((k) => !barStarts.has(k.time.toString()))) {
    throw new Error('An inline key change occurs inside a bar; normalize its spelling without changing pitches first')
  }

  const bars: AbcCompileEventInput['bars'] = vocal.bars.map((b) => {
    let key = vocal.keys[0].key
    for (let i = vocal.keys.length - 1; i >= 0; i -= 1) {
      if (vocal.keys[i].time.lte(b.start)) {
        key = vocal.keys[i].key
        break
      }
    }
    const barObj: AbcCompileEventInput['bars'][number] = {
      meter: `${b.meter[0]}/${b.meter[1]}`,
      key
    }
    const sec = sections.get(b.start.toString())
    if (sec) barObj.section = sec
    return barObj
  })

  const chords: Array<[string, string]> = []
  if (keepChords) {
    for (const ch of vocal.chords) {
      const whenStr = ch.time.toString()
      if (chords.length > 0 && chords[chords.length - 1][0] === whenStr) {
        if (chords[chords.length - 1][1] !== ch.symbol) {
          throw new Error('Conflicting chord labels at the same time')
        }
        continue
      }
      chords.push([whenStr, ch.symbol])
    }
  }

  const compiled = compileEventsToAbc({
    bpm: source.bpm,
    key: vocal.keys[0].key,
    bars,
    notes: merged.map((n): [string, string, number] => [n.onset.toString(), n.duration.toString(), n.pitch]),
    chords
  })

  const target = parseAbc(compiled.abc)
  if (
    target.voices.Vocal.notes.length !== 0 ||
    target.voices.Ins.notes.length !== merged.length ||
    target.voices.Ins.notes.some((n, i) => !notesEqual(n, merged[i]))
  ) {
    throw new Error('Voice transfer changed the intended note events')
  }
  if (!barsEqual(target.voices.Ins.bars, ins.bars) || target.bpm !== source.bpm) {
    throw new Error('Voice transfer changed meter, timing or tempo')
  }
  for (const vn of vocal.notes) {
    if (!target.voices.Ins.notes.some((tn) => notesEqual(tn, vn))) {
      throw new Error('A vocal note was not preserved exactly')
    }
  }
  if (keepChords && !chordsSeqEqual(dedupChords(target.voices.Vocal.chords), dedupChords(vocal.chords))) {
    throw new Error('Voice transfer changed harmony')
  }

  return {
    abc: compiled.abc,
    transfer: {
      vocal_notes_before: vocal.notes.length,
      vocal_notes_after: 0,
      original_ins_notes: ins.notes.length,
      unaltered_ins_notes: unchanged,
      output_ins_notes: merged.length,
      vocal_pitch_onset_duration_preserved: true,
      meter_and_tempo_preserved: true,
      chords: keepChords ? 'preserved' : 'removed for melody cover',
      overlap_policy: overlap,
      affected_ins_notes: affected,
      nominal_seconds: ins.time.mulInt(60).divInt(source.bpm).toNumber()
    }
  }
}

// ============================================================
// 6-Slot Official Style Compiler, CJK Detector & Enhanced LRC
// ============================================================

const SECTION_TITLE_MAP: Readonly<Record<string, string>> = {
  intro: 'Intro',
  verse: 'Verse',
  'pre-chorus': 'Pre-Chorus',
  chorus: 'Chorus',
  bridge: 'Bridge',
  interlude: 'Instrumental Break',
  outro: 'Outro',
  instrumental: 'Instrumental'
}

function cleanDescriptorPart(raw: string | undefined): string {
  if (!raw) return ''
  return raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,\s]+|[,\s.]+$/g, '')
}

function formatSectionTag(label: string): string {
  const low = label.trim().toLowerCase()
  if (low in SECTION_TITLE_MAP) return `[${SECTION_TITLE_MAP[low]}]`
  const cleaned = label.replace(/^\[|\]$/g, '').trim()
  if (!cleaned) return '[Instrumental]'
  const titled = cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
  return `[${titled}]`
}

/** 编译 YuE2 官方 6 段式英文逗号描述符及纯音乐空结构标签 */
export function compileMusicStyle(spec: MusicStyleSpec): CompiledMusicStyleResult {
  const instrumental = Boolean(spec.instrumental)
  const warnings: string[] = []
  const langRaw = cleanDescriptorPart(spec.language)
  const genre = cleanDescriptorPart(spec.genre) || (instrumental ? 'cinematic instrumental soundtrack' : 'modern pop')
  const vocal = cleanDescriptorPart(spec.vocal)
  const instruments = cleanDescriptorPart(spec.instruments)
  const mood = cleanDescriptorPart(spec.mood)
  const extra = cleanDescriptorPart(spec.extra)
  const bpm =
    typeof spec.bpm === 'number' && Number.isFinite(spec.bpm) && spec.bpm > 0 ? Math.round(spec.bpm) : undefined

  const parts: string[] = []
  if (instrumental) {
    parts.push('Instrumental')
  } else {
    parts.push(langRaw || 'Mandarin')
  }
  parts.push(genre)
  if (instrumental) {
    parts.push('pure instrumental arrangement')
  } else {
    parts.push(vocal || 'expressive lead vocal')
  }
  if (instruments) parts.push(instruments)
  if (mood) parts.push(mood)
  if (extra) {
    if (/^\s*(make it|please|add|write|generate)\b/i.test(extra)) {
      warnings.push('Avoid imperative phrasing in YuE2 style descriptor.')
    }
    parts.push(extra)
  }
  if (bpm !== undefined) parts.push(`${bpm} BPM`)

  let style = parts.filter(Boolean).join(', ')
  if (instrumental) {
    if (!/^instrumental,/i.test(style)) {
      style = `Instrumental, ${style}`
    }
    const noVocalTail = 'no vocals, no singing, no choir, no spoken words.'
    if (!/no vocals/i.test(style)) {
      style = `${style}, ${noVocalTail}`
    } else if (!style.endsWith('.')) {
      style = `${style}.`
    }
  }

  let sections: string[] = []
  if (spec.sections && spec.sections.length > 0) {
    sections = spec.sections.map((s) => s.trim()).filter(Boolean)
  } else if (spec.abc) {
    sections = extractAbcSections(spec.abc)
  }
  if (instrumental && sections.length === 0) {
    sections = ['Intro', 'Verse', 'Bridge', 'Outro']
  }
  const emptyLyricsTemplate =
    sections.length > 0 ? `${sections.map(formatSectionTag).join('\n\n')}\n` : ''

  return {
    style,
    instrumental,
    emptyLyricsTemplate,
    sections,
    bpm,
    warnings
  }
}

/** 检测文本是否包含中 / 日 / 韩 / 粤语表意或假名/谚文字符 */
export function containsCjkText(text: string): boolean {
  if (!text) return false
  return /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/.test(text)
}

function parseLrcTimestamp(raw: string): number {
  const m = /^(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?$/.exec(raw.trim())
  if (!m) return 0
  const mins = Number(m[1])
  const secs = Number(m[2])
  const fracStr = m[3] || ''
  let frac = 0
  if (fracStr.length === 1) frac = Number(fracStr) / 10
  else if (fracStr.length === 2) frac = Number(fracStr) / 100
  else if (fracStr.length === 3) frac = Number(fracStr) / 1000
  return mins * 60 + secs + frac
}

/**
 * 解析增强逐词 LRC（`<mm:ss.xx>字`）或标准逐行 LRC（`[mm:ss.xx]文本`）
 * 转换为 DirectCut `set_captions` 兼容字幕数组。
 */
export function parseEnhancedLrcToCaptions(lrcText: string, defaultLineDurSec = 3.5): KaraokeCaptionCue[] {
  if (!lrcText || typeof lrcText !== 'string') return []
  const rawLines = splitLinesPreserveNone(lrcText)
  interface RawCueLine {
    start: number
    text: string
    words: KaraokeCaptionWord[]
  }
  const parsed: RawCueLine[] = []
  const lineTagRe = /^((?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+)(.*)$/
  const singleLineTagRe = /\[(\d{1,3}:\d{2}(?:[.:]\d{1,3})?)\]/g
  const wordTagRe = /<(\d{1,3}:\d{2}(?:[.:]\d{1,3})?)>([^<]*)/g

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue
    // 跳过元数据标签如 [ti:...], [ar:...], [al:...], [by:...], [offset:...]
    if (/^\[[a-zA-Z]{1,12}:/.test(trimmed)) continue
    const lineMatch = lineTagRe.exec(trimmed)
    if (!lineMatch) continue
    const tagsPart = lineMatch[1]
    const body = lineMatch[2]
    const lineStarts: number[] = []
    let m: RegExpExecArray | null
    singleLineTagRe.lastIndex = 0
    while ((m = singleLineTagRe.exec(tagsPart)) !== null) {
      lineStarts.push(parseLrcTimestamp(m[1]))
    }
    if (lineStarts.length === 0) continue

    // 解析行内增强逐词时间戳 <mm:ss.xx>word
    const words: KaraokeCaptionWord[] = []
    let plainText = ''
    wordTagRe.lastIndex = 0
    const wordMatches: Array<{ start: number; text: string }> = []
    while ((m = wordTagRe.exec(body)) !== null) {
      wordMatches.push({ start: parseLrcTimestamp(m[1]), text: m[2] })
    }

    if (wordMatches.length > 0) {
      for (let i = 0; i < wordMatches.length; i += 1) {
        const wm = wordMatches[i]
        const cleanWord = wm.text
        plainText += cleanWord
        if (cleanWord.trim()) {
          const nextStart =
            i + 1 < wordMatches.length ? wordMatches[i + 1].start : wm.start + 0.35
          words.push({
            text: cleanWord.trim(),
            start: Number(wm.start.toFixed(3)),
            end: Number(Math.max(wm.start + 0.05, nextStart).toFixed(3))
          })
        }
      }
      plainText = plainText.trim()
    } else {
      plainText = body.trim()
    }

    if (!plainText) continue
    for (const ls of lineStarts) {
      parsed.push({
        start: Number(ls.toFixed(3)),
        text: plainText,
        words: words.length > 0 ? words.map((w) => ({ ...w })) : []
      })
    }
  }

  parsed.sort((a, b) => a.start - b.start)

  const cues: KaraokeCaptionCue[] = []
  for (let i = 0; i < parsed.length; i += 1) {
    const cur = parsed[i]
    const nextLineStart = i + 1 < parsed.length ? parsed[i + 1].start : undefined
    const lastWordEnd = cur.words.length > 0 ? cur.words[cur.words.length - 1].end : undefined
    let end: number
    if (lastWordEnd !== undefined && lastWordEnd > cur.start && cur.words.length > 0) {
      const firstWordStart = cur.words[0].start
      const avgStep = cur.words.length > 1
        ? Math.min(0.65, Math.max(0.15, (lastWordEnd - firstWordStart) / cur.words.length))
        : 0.4
      const tail = cur.words.length > 1 ? Math.min(1.8, Math.max(0.65, avgStep * 2.2)) : 0.9
      const naturalEnd = lastWordEnd + tail
      end = nextLineStart !== undefined && nextLineStart > cur.start
        ? Math.min(nextLineStart, naturalEnd)
        : naturalEnd
    } else if (nextLineStart !== undefined && nextLineStart > cur.start) {
      end = nextLineStart
    } else {
      end = cur.start + defaultLineDurSec
    }
    end = Number(Math.max(cur.start + 0.2, end).toFixed(3))
    if (cur.words.length > 0 && cur.words[cur.words.length - 1].end > end) {
      cur.words[cur.words.length - 1].end = end
    }
    const cue: KaraokeCaptionCue = {
      id: `lrc_${i + 1}`,
      text: cur.text,
      start: cur.start,
      end
    }
    if (cur.words.length > 0) cue.words = cur.words
    cues.push(cue)
  }

  return cues
}
