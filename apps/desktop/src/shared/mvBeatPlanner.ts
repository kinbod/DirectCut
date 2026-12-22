// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { parseAbc } from './yue2AbcEngine'
import {
  getMvGenreMapping,
  getMvStylePreset,
  getMvTrackMix,
  matchMvGenreByHint,
  selectMvRenderRoute
} from './mvSkillsCatalog'
import type {
  MvBeatMarker,
  MvCaptionCue,
  MvCaptionStyle,
  MvPlanInput,
  MvSectionType,
  MvShotPlanItem,
  MvStoryboardPlan,
  MvVocalSliceSpec
} from './mvPipelineTypes'

function round3(v: number): number {
  return Math.round(v * 1000) / 1000
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function normalizeSectionLabel(raw: string): MvSectionType {
  const s = raw.trim().toLowerCase()
  if (s.includes('intro') || s.includes('前奏')) return 'intro'
  if (s.includes('pre') && s.includes('chorus')) return 'pre-chorus'
  if (s.includes('chorus') || s.includes('副歌') || s.includes('hook') || s.includes('drop')) return 'chorus'
  if (s.includes('bridge') || s.includes('桥段') || s.includes('间奏')) return 'bridge'
  if (s.includes('outro') || s.includes('尾奏') || s.includes('ending')) return 'outro'
  return 'verse'
}

interface ParsedSectionBlock {
  section: MvSectionType
  lines: string[]
}

function parseLyricsSections(lyrics?: string): ParsedSectionBlock[] {
  if (!lyrics || !lyrics.trim()) return []
  const blocks: ParsedSectionBlock[] = []
  let current: ParsedSectionBlock = { section: 'verse', lines: [] }
  for (const rawLine of lyrics.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const tagMatch = line.match(/^\[([^\]]+)\]$/)
    if (tagMatch) {
      if (current.lines.length > 0) blocks.push(current)
      current = { section: normalizeSectionLabel(tagMatch[1]), lines: [] }
      continue
    }
    current.lines.push(line)
  }
  if (current.lines.length > 0) blocks.push(current)
  return blocks
}

function parseMeterBeatsPerBar(meter: string): number {
  const m = meter.trim().match(/^(\d+)\s*\/\s*(\d+)$/)
  if (!m) return 4
  const num = Number(m[1])
  if (!Number.isFinite(num) || num <= 0) return 4
  return clamp(Math.round(num), 2, 12)
}

function sectionEnergy(section: MvSectionType): number {
  switch (section) {
    case 'intro':
      return 0.35
    case 'verse':
      return 0.56
    case 'pre-chorus':
      return 0.72
    case 'chorus':
      return 0.92
    case 'bridge':
      return 0.65
    case 'outro':
      return 0.38
  }
}

function sectionBarsPerShot(section: MvSectionType): number {
  switch (section) {
    case 'intro':
      return 2
    case 'verse':
      return 2
    case 'pre-chorus':
      return 1
    case 'chorus':
      return 1
    case 'bridge':
      return 2
    case 'outro':
      return 2
  }
}

function pickShotScale(section: MvSectionType, idx: number, lipSync: boolean): MvShotPlanItem['shotScale'] {
  if (lipSync) return idx % 2 === 0 ? 'CU' : 'MCU'
  if (section === 'intro' || section === 'outro') return 'WS'
  if (section === 'chorus') return idx % 3 === 0 ? 'MCU' : 'MS'
  if (section === 'bridge') return 'MS'
  return idx % 2 === 0 ? 'MS' : 'WS'
}

function pickCameraMove(section: MvSectionType, idx: number, lipSync: boolean): string {
  if (lipSync) return 'slow dolly-in eye-level'
  if (section === 'intro') return 'gentle wide push-in'
  if (section === 'outro') return 'slow pull-back horizon reveal'
  if (section === 'chorus') return idx % 2 === 0 ? 'dynamic tracking orbit' : 'crane lift sunlit flare'
  if (section === 'pre-chorus') return 'lateral parallax glide'
  return 'soft handheld breeze follow'
}

function buildSectionTimeline(durationSec: number, barSec: number, lyricsBlocks: ParsedSectionBlock[]): Array<{ section: MvSectionType; line: string }> {
  const totalBars = Math.max(2, Math.round(durationSec / barSec))
  const out: Array<{ section: MvSectionType; line: string }> = []

  if (lyricsBlocks.length > 0) {
    const lineSlots: Array<{ section: MvSectionType; line: string }> = []
    for (const blk of lyricsBlocks) {
      for (const ln of blk.lines) {
        lineSlots.push({ section: blk.section, line: ln })
      }
    }
    for (let b = 0; b < totalBars; b++) {
      const slotIdx = Math.min(lineSlots.length - 1, Math.floor((b / totalBars) * lineSlots.length))
      out.push(lineSlots[slotIdx])
    }
    return out
  }

  for (let b = 0; b < totalBars; b++) {
    const p = b / totalBars
    let section: MvSectionType = 'verse'
    if (p < 0.14) section = 'intro'
    else if (p < 0.42) section = 'verse'
    else if (p < 0.52) section = 'pre-chorus'
    else if (p < 0.80) section = 'chorus'
    else section = 'outro'
    out.push({ section, line: '' })
  }
  return out
}

/**
 * Symbolic musical cue resolver (port of agy-mv-studio SongRefResolver):
 * supports 'bar9', 'bar9.3', 'beat12', 'start', 'end', and optional '+0.5b' / '-0.1s' offsets.
 */
export function resolveSongCueSec(
  expr: string | number,
  plan: Pick<MvStoryboardPlan, 'beats' | 'downbeats' | 'beatSec' | 'barSec' | 'durationSec'>
): number {
  if (typeof expr === 'number' && Number.isFinite(expr)) return round3(Math.max(0, expr))
  const clean = String(expr).replace(/\s+/g, '')
  const m = clean.match(/^(bar-?\d+(?:\.\d+)?|beat\d+|start|end|-?\d*\.?\d+)((?:[+-]\d*\.?\d+(?:bar|b|s)?)*)$/i)
  if (!m) return 0
  const base = m[1].toLowerCase()
  const offs = m[2] || ''
  let t = 0
  if (base === 'start') t = 0
  else if (base === 'end') t = plan.durationSec
  else if (base.startsWith('bar')) {
    const [bStr, beatPart] = base.slice(3).split('.')
    const barIdx = Math.max(0, Number(bStr) - 1)
    const beatInBar = beatPart ? Math.max(1, Number(beatPart)) : 1
    t = barIdx < plan.downbeats.length ? plan.downbeats[barIdx] : barIdx * plan.barSec
    t += (beatInBar - 1) * plan.beatSec
  } else if (base.startsWith('beat')) {
    const bi = Math.max(0, Number(base.slice(4)) - 1)
    t = bi < plan.beats.length ? plan.beats[bi].timeSec : bi * plan.beatSec
  } else {
    t = Number(base) || 0
  }
  const offRe = /([+-]\d*\.?\d+)(bar|b|s)?/gi
  let om: RegExpExecArray | null
  while ((om = offRe.exec(offs)) !== null) {
    const val = Number(om[1])
    const unit = (om[2] || 's').toLowerCase()
    if (unit === 'bar') t += val * plan.barSec
    else if (unit === 'b') t += val * plan.beatSec
    else t += val
  }
  return round3(clamp(t, 0, Math.max(0, plan.durationSec)))
}

const MV_DISTINCT_SCENE_ROTATION: ReadonlyArray<string> = [
  'sunlit wooden boardwalk overlooking wide morning sea horizon',
  'bright airy seaside window corner with swaying white linen curtains and open notebook',
  'quiet coastal stone promenade with dappled palm shadows and silver earbuds',
  'shallow crystal turquoise tide pool along wet pale sand reflecting morning sky',
  'elevated cliffside lookout terrace bathed in warm golden sidelight',
  'coastal bicycle lane framed by blooming wildflowers and distant blue lighthouse'
]

function sampleEnergyAt(
  timeSec: number,
  fallback: number,
  curve?: Array<{ timeSec: number; energy: number }>
): number {
  if (!curve || curve.length === 0) return fallback
  let best = curve[0]
  let bestDist = Math.abs(curve[0].timeSec - timeSec)
  for (let i = 1; i < curve.length; i++) {
    const d = Math.abs(curve[i].timeSec - timeSec)
    if (d < bestDist) {
      bestDist = d
      best = curve[i]
    }
  }
  return clamp(Number.isFinite(best.energy) ? best.energy : fallback, 0.1, 1.0)
}

function snapToRealGrid(targetSec: number, grid: number[]): number {
  if (!grid.length) return targetSec
  let best = grid[0]
  let bestDist = Math.abs(grid[0] - targetSec)
  for (let i = 1; i < grid.length; i++) {
    const d = Math.abs(grid[i] - targetSec)
    if (d < bestDist) {
      bestDist = d
      best = grid[i]
    }
  }
  return Math.abs(best - targetSec) <= 0.45 ? best : targetSec
}

/**
 * Generates a beat-locked MV storyboard plan from an optional ABC score, lyrics, real detected beats/energy,
 * and built-in agy-mv-studio genre/style-mother skills.
 */
export function planMvStoryboard(input: MvPlanInput = {}): MvStoryboardPlan {
  let sourceMode: MvStoryboardPlan['sourceMode'] = 'fallback'
  let bpm = clamp(Number.isFinite(input.bpm) ? Number(input.bpm) : 108, 40, 220)
  let meter = '4/4'
  let durationSec = clamp(Number.isFinite(input.durationSec) ? Number(input.durationSec) : 48, 4, 600)
  let title = (input.title || '').trim() || 'Untitled Original MV'

  if (input.abcScore && input.abcScore.trim()) {
    const qMatch = input.abcScore.match(/^\s*Q\s*:\s*(?:1\/\d+\s*=\s*)?(\d+(?:\.\d+)?)/im)
    const mMatch = input.abcScore.match(/^\s*M\s*:\s*(\d+\s*\/\s*\d+)/im)
    const tMatch = input.abcScore.match(/^\s*T\s*:\s*(.+)$/im)
    if (qMatch && Number(qMatch[1]) >= 40 && Number(qMatch[1]) <= 220) {
      bpm = Number(qMatch[1])
      sourceMode = 'abc'
    }
    if (mMatch) {
      meter = mMatch[1].replace(/\s+/g, '')
      sourceMode = 'abc'
    }
    if (!input.title && tMatch && tMatch[1].trim()) {
      title = tMatch[1].trim()
      sourceMode = 'abc'
    }
    try {
      const parsed = parseAbc(input.abcScore)
      if (!qMatch && parsed.bpm && parsed.bpm >= 40 && parsed.bpm <= 220) {
        bpm = parsed.bpm
      }
      sourceMode = 'abc'
    } catch {
      // Header metadata (Q:/M:/T:) still suffices for beat-locked MV planning on single-voice/community ABC scores
    }
  }

  const lyricsBlocks = parseLyricsSections(input.lyrics)
  if (sourceMode === 'fallback' && lyricsBlocks.length > 0) {
    sourceMode = 'lyrics'
  }

  const beatsPerBar = parseMeterBeatsPerBar(meter)
  const beatSec = 60 / bpm
  const barSec = beatSec * beatsPerBar
  const aspectRatio: '16:9' | '9:16' = input.aspectRatio === '9:16' ? '9:16' : '16:9'
  const matchedGenre = getMvGenreMapping(input.genreKey) ?? matchMvGenreByHint(`${input.title || ''} ${input.stylePreset || ''} ${input.lyrics || ''}`, bpm)
  const resolvedSkillKey = input.skillKey?.trim() || matchedGenre.skillKey
  const styleMother = getMvStylePreset(resolvedSkillKey)
  const trackMixSpec = getMvTrackMix(input.trackMix || matchedGenre.trackMix)
  const renderTier = input.renderTier || 'cinema_1344'
  const captionStyle: MvCaptionStyle =
    input.captionStyle === 'karaoke' || input.captionStyle === 'handwritten'
      ? input.captionStyle
      : input.captionStyle === 'cinema'
        ? 'cinema'
        : matchedGenre.recommendedCaptionStyle
  const stylePreset = (input.stylePreset || '').trim() || styleMother.nameEn

  const hasRealBeats = Array.isArray(input.detectedBeats) && input.detectedBeats.length >= 4
  const beatTimes = hasRealBeats
    ? [...input.detectedBeats!].filter((t) => Number.isFinite(t) && t >= 0 && t <= durationSec).sort((a, b) => a - b)
    : []
  const downbeatTimes =
    Array.isArray(input.detectedDownbeats) && input.detectedDownbeats.length >= 2
      ? [...input.detectedDownbeats].filter((t) => Number.isFinite(t) && t >= 0 && t <= durationSec).sort((a, b) => a - b)
      : []

  if (hasRealBeats && sourceMode === 'fallback') {
    sourceMode = 'beats'
  }

  const beats: MvBeatMarker[] = []
  const downbeats: number[] = []
  if (hasRealBeats) {
    beatTimes.forEach((t, i) => {
      const bar = Math.floor(i / beatsPerBar) + 1
      const beatInBar = (i % beatsPerBar) + 1
      const isDownbeat = downbeatTimes.length > 0 ? downbeatTimes.some((db) => Math.abs(db - t) < 0.08) : beatInBar === 1
      beats.push({ index: i, timeSec: round3(t), bar, beatInBar, isDownbeat })
      if (isDownbeat) downbeats.push(round3(t))
    })
  } else {
    const maxBeats = Math.ceil(durationSec / beatSec)
    for (let i = 0; i <= maxBeats; i++) {
      const t = round3(i * beatSec)
      if (t > durationSec + 0.001) break
      const bar = Math.floor(i / beatsPerBar) + 1
      const beatInBar = (i % beatsPerBar) + 1
      const isDownbeat = beatInBar === 1
      beats.push({ index: i, timeSec: t, bar, beatInBar, isDownbeat })
      if (isDownbeat) downbeats.push(t)
    }
  }

  const barMap = buildSectionTimeline(durationSec, barSec, lyricsBlocks)
  const shots: MvShotPlanItem[] = []
  const vocalSlices: MvVocalSliceSpec[] = []
  const snapGrid = downbeatTimes.length >= 2 ? downbeatTimes : beatTimes

  const overrideBarsPerShot =
    typeof input.targetShotCount === 'number' && input.targetShotCount >= 2
      ? clamp(Math.round(barMap.length / input.targetShotCount), 1, 4)
      : null

  let barCursor = 0
  let shotIdx = 0
  let lastCutSec = 0
  while (barCursor < barMap.length) {
    const info = barMap[barCursor]
    const section = info.section
    let spanBars = overrideBarsPerShot ?? sectionBarsPerShot(section)
    // v2.7.0 dynamic pacing: shorten high-energy chorus cuts when vertical/viral or real beats drive rhythm
    if (!overrideBarsPerShot && section === 'chorus' && (trackMixSpec.id === 'vertical_viral' || hasRealBeats)) {
      spanBars = Math.max(1, Math.min(spanBars, 1))
    }
    spanBars = Math.min(spanBars, barMap.length - barCursor)

    const startSec = round3(shotIdx === 0 ? 0 : lastCutSec)
    let rawEnd = (barCursor + spanBars) * barSec
    if (hasRealBeats && barCursor + spanBars < barMap.length) {
      rawEnd = snapToRealGrid(rawEnd, snapGrid)
    }
    const endSec = round3(
      Math.min(durationSec, barCursor + spanBars >= barMap.length ? durationSec : Math.max(startSec + 1.2, rawEnd))
    )
    const dur = round3(Math.max(0.4, endSec - startSec))
    lastCutSec = endSec

    const lyricSet: string[] = []
    for (let k = barCursor; k < barCursor + spanBars && k < barMap.length; k++) {
      const ln = barMap[k].line
      if (ln && !lyricSet.includes(ln)) lyricSet.push(ln)
    }
    const lyricLine = lyricSet.join(' / ')

    const hasVocals = section !== 'intro' && section !== 'outro'
    const lipSync =
      hasVocals &&
      (trackMixSpec.concertPct >= 60
        ? shotIdx % 3 !== 2
        : trackMixSpec.concertPct <= 10
          ? shotIdx % 4 === 1
          : section === 'chorus'
            ? shotIdx % 2 === 0
            : shotIdx % 2 === 1)
    const shotScale = pickShotScale(section, shotIdx, lipSync)
    const cameraMove = pickCameraMove(section, shotIdx, lipSync)
    const energy = round3(sampleEnergyAt(startSec + dur * 0.5, sectionEnergy(section), input.energyCurve))
    const shotId = `MV_${String(shotIdx + 1).padStart(2, '0')}`
    const sceneEnvironment = MV_DISTINCT_SCENE_ROTATION[shotIdx % MV_DISTINCT_SCENE_ROTATION.length]
    const recommendedRoute = selectMvRenderRoute({
      skillKey: styleMother.skillKey,
      lipSync,
      durationSec: dur,
      shotScale,
      sceneMode: styleMother.skillKey === 'paper_collage_l2va' ? 'l2va' : lipSync ? 'concert' : 'story',
      renderTier
    })
    const promptHint = [
      `${styleMother.nameEn} (${styleMother.paletteHex.join('/')})`,
      sceneEnvironment,
      aspectRatio === '9:16' ? '9:16 vertical safe-zone y=20%..78%' : '16:9 widescreen',
      `${shotScale} shot, ${cameraMove}`,
      `section=${section}, energy=${energy.toFixed(2)}`,
      lipSync ? 'singer singing naturally on camera matching vocal phrase' : 'expressive cinematic MV action'
    ].join(', ')

    shots.push({
      shotIndex: shotIdx + 1,
      shotId,
      section,
      startSec,
      endSec,
      durationSec: dur,
      bars: spanBars,
      energy,
      shotScale,
      cameraMove,
      lipSync,
      lyricLine,
      promptHint,
      recommendedRoute,
      sceneEnvironment
    })

    if (lipSync) {
      // Exact 0-offset start matching the shot frame grid and full length cover (+0.6s headroom)
      const sliceStart = round3(Math.max(0, startSec))
      const sliceEnd = round3(Math.min(durationSec, endSec + 0.6))
      vocalSlices.push({
        shotId,
        shotIndex: shotIdx + 1,
        startSec: sliceStart,
        endSec: sliceEnd,
        durationSec: round3(Math.max(0.2, sliceEnd - sliceStart)),
        lyricLine
      })
    }

    barCursor += spanBars
    shotIdx++
  }

  return {
    title,
    bpm: round3(bpm),
    meter,
    beatsPerBar,
    beatSec: round3(beatSec),
    barSec: round3(barSec),
    durationSec: round3(durationSec),
    aspectRatio,
    stylePreset,
    skillKey: styleMother.skillKey,
    genreKey: matchedGenre.genreKey,
    trackMix: trackMixSpec.id,
    renderTier,
    recommendedLookId: styleMother.recommendedLookId,
    usedRealBeats: hasRealBeats,
    captionStyle,
    sourceMode,
    shotCount: shots.length,
    lipSyncShotCount: vocalSlices.length,
    beats,
    downbeats,
    shots,
    vocalSlices,
    createdAt: new Date().toISOString()
  }
}

/**
 * Parses standard or word-enhanced LRC text into timeline caption cues.
 * Falls back to storyboard shot lyric lines when LRC text is empty.
 */
export function parseEnhancedLrcToCaptionCues(
  lrcText?: string,
  fallbackShots?: MvShotPlanItem[],
  maxDurationSec?: number
): MvCaptionCue[] {
  const cues: Array<{ start: number; text: string; taggedText?: string }> = []
  if (lrcText && lrcText.trim()) {
    for (const rawLine of lrcText.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line) continue
      const tsMatch = line.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)$/)
      if (!tsMatch) continue
      const min = Number(tsMatch[1])
      const sec = Number(tsMatch[2])
      const fracRaw = tsMatch[3] || '0'
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length)
      const start = round3(min * 60 + sec + frac)
      const rawBody = tsMatch[4].trim()
      const hasInlineTags = /<\d{1,2}:\d{2}(?:\.\d{1,3})?>/.test(rawBody)
      // Strip inline word-timing tags like <00:12.34>
      const cleaned = rawBody.replace(/<\d{1,2}:\d{2}(?:\.\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim()
      if (!cleaned) continue
      cues.push({ start, text: cleaned, taggedText: hasInlineTags ? rawBody : undefined })
    }
  }

  if (cues.length > 0) {
    cues.sort((a, b) => a.start - b.start)
    return cues.map((c, idx) => {
      const nextStart = idx + 1 < cues.length ? cues[idx + 1].start : maxDurationSec ?? c.start + 3.2
      const end = round3(Math.max(c.start + 0.6, Math.min(nextStart, c.start + 6.5)))
      return c.taggedText ? { start: c.start, end, text: c.text, taggedText: c.taggedText } : { start: c.start, end, text: c.text }
    })
  }

  if (fallbackShots && fallbackShots.length > 0) {
    return fallbackShots
      .filter((s) => s.lyricLine && s.lyricLine.trim())
      .map((s) => ({ start: s.startSec, end: s.endSec, text: s.lyricLine.trim() }))
  }

  return []
}
