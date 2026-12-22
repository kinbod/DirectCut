// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut — 纯 TS 干声 VAD 能量起音吸附与跨间奏防漂移精修引擎。
 *
 * 零 Node / Electron / DOM 依赖，前后端与纯 Node 单测通用：
 * 1. 基于 10ms RMS dBFS 能量包络自适应提取真实人声活跃岛（支持短换气谷切分）；
 * 2. 拦截跨间奏静音吞并（ASR 将前段纯伴奏静音拉进句首字）并精准吸附至真实起唱点；
 * 3. 拦截串句前侵（句首误挂在前句尾音，主歌词落在下一活跃岛）并推进至新岛起音；
 * 4. 拦截滞后起唱（新岛早于标定行首且前句已完结）并平滑回拉至真实起音；
 * 5. 消除同时间戳相邻字（强制 >= 0.06s 单调递增），输出校准增强 LRC、结构化字幕轨与量化诊断报告。
 */

import type { KaraokeCaptionCue } from './musicStudioTypes'
import { parseEnhancedLrcToCaptions } from './yue2AbcEngine'

export interface VocalIsland {
  startSec: number
  endSec: number
  peakDb: number
  meanDb: number
}

export interface VadAlignOptions {
  /** 10ms RMS 包络步长（秒，默认 0.01） */
  stepSec?: number
  /** 基础人声门限 dBFS（默认 -34，会随底噪自动抬升不超过 -26） */
  thresholdDb?: number
  /** 合并同一岛的最大短静音间隙（秒，默认 0.25，保留 >=0.25s 明显换气/间奏） */
  mergeGapSec?: number
  /** 过滤短呼吸杂音脉冲的最短有效人声时长（秒，默认 0.12） */
  minIslandSec?: number
  /** 句内同时间戳消重的最小字间距（秒，默认 0.06） */
  minWordStepSec?: number
}

export interface VadLineDiffItem {
  lineIndex: number
  text: string
  oldStartSec: number
  newStartSec: number
  shiftSec: number
  reason: 'interlude_silence_snap' | 'prev_tail_bleed_snap' | 'late_onset_pullback' | 'duplicate_ts_fix' | 'monotonic_fix'
  silenceCharsBefore: number
  silenceCharsAfter: number
}

export interface VadAlignReport {
  applied: boolean
  thresholdDb: number
  noiseFloorDb: number
  stepSec: number
  audioDurationSec: number
  islandsCount: number
  totalLines: number
  repairedLines: number
  silenceCharsBefore: number
  silenceCharsAfter: number
  duplicateTsFixed: number
  maxShiftSec: number
  lineDiffs: VadLineDiffItem[]
}

export interface VadAlignResult {
  refinedLrc: string
  cues: KaraokeCaptionCue[]
  islands: VocalIsland[]
  report: VadAlignReport
}

interface ParsedWordToken {
  time: number
  text: string
  spaceBefore: boolean
}

interface ParsedLrcRow {
  lineStart: number
  words: ParsedWordToken[]
  plainText: string
}

const HAN_CHAR_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/

function parseTsToken(raw: string): number {
  const clean = raw.trim().replace(':', ':')
  const colon = clean.indexOf(':')
  if (colon <= 0) return 0
  const m = Number(clean.slice(0, colon))
  const s = Number(clean.slice(colon + 1))
  if (!Number.isFinite(m) || !Number.isFinite(s)) return 0
  return Math.max(0, m * 60 + s)
}

export function formatLrcStamp(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0)
  const totalCs = Math.round(safe * 100)
  const cs = totalCs % 100
  const totalSec = Math.floor(totalCs / 100)
  const s = totalSec % 60
  const m = Math.floor(totalSec / 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

/** 将纯文本拆分为与 C++ / YuE2 一致的逐字（CJK 单字 / 拉丁词）单元 */
export function splitLyricDisplayTokens(text: string): Array<{ text: string; spaceBefore: boolean }> {
  const trimmed = text.trim()
  if (!trimmed) return []
  const out: Array<{ text: string; spaceBefore: boolean }> = []
  const parts = trimmed.split(/\s+/)
  for (let pi = 0; pi < parts.length; pi += 1) {
    const part = parts[pi]
    if (!part) continue
    let cur = ''
    let firstInPart = true
    for (const ch of Array.from(part)) {
      if (HAN_CHAR_RE.test(ch)) {
        if (cur) {
          out.push({ text: cur, spaceBefore: pi > 0 && firstInPart })
          firstInPart = false
          cur = ''
        }
        out.push({ text: ch, spaceBefore: pi > 0 && firstInPart && out.length > 0 && !HAN_CHAR_RE.test(out[out.length - 1].text) })
        firstInPart = false
      } else {
        cur += ch
      }
    }
    if (cur) {
      out.push({ text: cur, spaceBefore: pi > 0 && firstInPart })
    }
  }
  return out
}

function parseEnhancedLrcRows(lrcText: string): ParsedLrcRow[] {
  const rows: ParsedLrcRow[] = []
  const lineRe = /^((?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+)(.*)$/
  const singleLineRe = /\[(\d{1,3}:\d{2}(?:[.:]\d{1,3})?)\]/g
  const wordRe = /<(\d{1,3}:\d{2}(?:[.:]\d{1,3})?)>([^<]*)/g

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || /^\[[a-zA-Z]{1,12}:/.test(line)) continue
    const m = lineRe.exec(line)
    if (!m) continue
    const tagPart = m[1]
    const body = m[2]
    const starts: number[] = []
    singleLineRe.lastIndex = 0
    let sm: RegExpExecArray | null
    while ((sm = singleLineRe.exec(tagPart)) !== null) {
      starts.push(parseTsToken(sm[1]))
    }
    if (starts.length === 0) continue

    const rawWords: ParsedWordToken[] = []
    wordRe.lastIndex = 0
    let wm: RegExpExecArray | null
    let lastEnd = 0
    while ((wm = wordRe.exec(body)) !== null) {
      const ts = parseTsToken(wm[1])
      const rawTxt = wm[2]
      const hadLeadingSpace = /^\s/.test(rawTxt) || /\s$/.test(body.slice(lastEnd, wm.index))
      lastEnd = wm.index + wm[0].length
      const txt = rawTxt.trim()
      if (!txt) continue
      const subTokens = splitLyricDisplayTokens(txt)
      if (subTokens.length <= 1) {
        rawWords.push({
          time: ts,
          text: txt,
          spaceBefore: rawWords.length > 0 && hadLeadingSpace
        })
      } else {
        for (let si = 0; si < subTokens.length; si += 1) {
          rawWords.push({
            time: ts,
            text: subTokens[si].text,
            spaceBefore: si === 0 ? rawWords.length > 0 && hadLeadingSpace : subTokens[si].spaceBefore
          })
        }
      }
    }

    for (const ls of starts) {
      if (rawWords.length > 0) {
        const plain = rawWords.map((w, idx) => (idx > 0 && w.spaceBefore ? ' ' : '') + w.text).join('')
        if (!plain.trim() || /^\[.*\]$/.test(plain.trim())) continue
        rows.push({
          lineStart: ls,
          words: rawWords.map((w) => ({ ...w })),
          plainText: plain
        })
      } else {
        const plain = body.trim()
        if (!plain || /^\[.*\]$/.test(plain)) continue
        const toks = splitLyricDisplayTokens(plain)
        if (toks.length === 0) continue
        rows.push({
          lineStart: ls,
          words: toks.map((tk, idx) => ({
            time: ls + idx * 0.22,
            text: tk.text,
            spaceBefore: idx > 0 && tk.spaceBefore
          })),
          plainText: plain
        })
      }
    }
  }

  rows.sort((a, b) => a.lineStart - b.lineStart)
  return rows
}

export function serializeEnhancedLrcRow(row: ParsedLrcRow): string {
  const body = row.words
    .map((w, idx) => `${idx > 0 && w.spaceBefore ? ' ' : ''}<${formatLrcStamp(w.time)}>${w.text}`)
    .join('')
  return `[${formatLrcStamp(row.lineStart)}]${body}`
}

/** 从 10ms RMS dBFS 包络中估计底噪并提取活跃人声岛 */
export function extractVocalIslands(
  rmsDb: ArrayLike<number>,
  opts: VadAlignOptions = {}
): { islands: VocalIsland[]; thresholdDb: number; noiseFloorDb: number } {
  const stepSec = Math.max(0.002, opts.stepSec ?? 0.01)
  const baseThreshold = opts.thresholdDb ?? -34
  const mergeGapSec = Math.max(0.05, opts.mergeGapSec ?? 0.25)
  const minIslandSec = Math.max(0.04, opts.minIslandSec ?? 0.12)
  const n = rmsDb.length
  if (n === 0) {
    return { islands: [], thresholdDb: baseThreshold, noiseFloorDb: -120 }
  }

  // 取最低 20% 帧的中位数作为噪声基底估计（排除 -180 纯数字零导致过低，自适应伴奏轻漏音）
  const sampleStep = Math.max(1, Math.floor(n / 1500))
  const samples: number[] = []
  for (let i = 0; i < n; i += sampleStep) {
    const v = rmsDb[i]
    if (Number.isFinite(v)) samples.push(v)
  }
  samples.sort((a, b) => a - b)
  const lowCount = Math.max(1, Math.floor(samples.length * 0.2))
  const noiseFloorDb = samples.length > 0 ? samples[Math.floor(lowCount * 0.5)] : -120
  const effThresholdDb = Math.max(baseThreshold, Math.min(-26, noiseFloorDb + 14))

  // 要求至少 4 帧（40ms）持续超过门限才启动活跃岛，滤除瞬态爆点
  const minOnFrames = Math.max(2, Math.round(0.04 / stepSec))
  const maxGapFrames = Math.max(1, Math.round(mergeGapSec / stepSec))

  const rawIslands: Array<{ s: number; e: number; peak: number; sum: number; cnt: number }> = []
  let inIsland = false
  let curStart = 0
  let curLastActive = 0
  let curPeak = -180
  let curSum = 0
  let curCnt = 0
  let runActive = 0

  for (let i = 0; i < n; i += 1) {
    const db = rmsDb[i]
    const active = Number.isFinite(db) && db >= effThresholdDb
    if (!inIsland) {
      if (active) {
        runActive += 1
        if (runActive >= minOnFrames) {
          inIsland = true
          curStart = i - runActive + 1
          curLastActive = i
          curPeak = -180
          curSum = 0
          curCnt = 0
          for (let k = curStart; k <= i; k += 1) {
            const v = rmsDb[k]
            if (v > curPeak) curPeak = v
            curSum += v
            curCnt += 1
          }
        }
      } else {
        runActive = 0
      }
    } else if (active) {
      curLastActive = i
      if (db > curPeak) curPeak = db
      curSum += db
      curCnt += 1
    } else if (i - curLastActive > maxGapFrames) {
      rawIslands.push({ s: curStart, e: curLastActive + 1, peak: curPeak, sum: curSum, cnt: curCnt })
      inIsland = false
      runActive = 0
    }
  }
  if (inIsland) {
    rawIslands.push({ s: curStart, e: curLastActive + 1, peak: curPeak, sum: curSum, cnt: curCnt })
  }

  const islands: VocalIsland[] = []
  for (const r of rawIslands) {
    const startSec = Number((r.s * stepSec).toFixed(3))
    const endSec = Number((r.e * stepSec).toFixed(3))
    if (endSec - startSec < minIslandSec) continue
    islands.push({
      startSec,
      endSec,
      peakDb: Number(r.peak.toFixed(1)),
      meanDb: Number((r.sum / Math.max(1, r.cnt)).toFixed(1))
    })
  }

  return {
    islands,
    thresholdDb: Number(effThresholdDb.toFixed(1)),
    noiseFloorDb: Number(noiseFloorDb.toFixed(1))
  }
}

function distributeWordsInRange(words: ParsedWordToken[], startIdx: number, endIdxExclusive: number, t0: number, t1: number): void {
  const count = endIdxExclusive - startIdx
  if (count <= 0) return
  const span = Math.max(0.06 * count, t1 - t0)
  const weights: number[] = []
  let totalW = 0
  for (let i = startIdx; i < endIdxExclusive; i += 1) {
    const w = Math.max(1, Array.from(words[i].text).length)
    weights.push(w)
    totalW += w
  }
  let acc = 0
  for (let i = 0; i < count; i += 1) {
    words[startIdx + i].time = Number((t0 + (span * acc) / Math.max(1, totalW)).toFixed(3))
    acc += weights[i]
  }
}

/**
 * 基于干声 10ms RMS dBFS 能量包络对增强 LRC 做确定性起音吸附与跨间奏防漂移精修。
 */
export function refineEnhancedLrcWithVocalEnvelope(
  lrcText: string,
  rmsDb: ArrayLike<number>,
  opts: VadAlignOptions = {}
): VadAlignResult {
  const stepSec = Math.max(0.002, opts.stepSec ?? 0.01)
  const minWordStep = Math.max(0.04, opts.minWordStepSec ?? 0.06)
  const audioDurationSec = Number((rmsDb.length * stepSec).toFixed(3))

  const rows = parseEnhancedLrcRows(lrcText)
  if (rows.length === 0 || rmsDb.length === 0) {
    const cues = parseEnhancedLrcToCaptions(lrcText)
    return {
      refinedLrc: lrcText,
      cues,
      islands: [],
      report: {
        applied: false,
        thresholdDb: opts.thresholdDb ?? -34,
        noiseFloorDb: -120,
        stepSec,
        audioDurationSec,
        islandsCount: 0,
        totalLines: rows.length,
        repairedLines: 0,
        silenceCharsBefore: 0,
        silenceCharsAfter: 0,
        duplicateTsFixed: 0,
        maxShiftSec: 0,
        lineDiffs: []
      }
    }
  }

  const { islands, thresholdDb, noiseFloorDb } = extractVocalIslands(rmsDb, opts)

  const maxDbInWindow = (t: number, pre = 0.02, post = 0.05): number => {
    const i0 = Math.max(0, Math.floor((t - pre) / stepSec))
    const i1 = Math.min(rmsDb.length - 1, Math.ceil((t + post) / stepSec))
    let best = -180
    for (let i = i0; i <= i1; i += 1) {
      if (rmsDb[i] > best) best = rmsDb[i]
    }
    return best
  }

  const isDeepSilenceAt = (t: number): boolean => maxDbInWindow(t, 0.03, 0.04) < thresholdDb - 5
  const isVoicedAt = (t: number): boolean => maxDbInWindow(t, 0.02, 0.06) >= thresholdDb - 2

  const hasSilenceGapBetween = (tA: number, tB: number, minGap = 0.30): boolean => {
    if (tB - tA < minGap) return false
    const i0 = Math.max(0, Math.floor(tA / stepSec))
    const i1 = Math.min(rmsDb.length - 1, Math.ceil(tB / stepSec))
    const need = Math.max(1, Math.round(minGap / stepSec))
    let run = 0
    for (let i = i0; i <= i1; i += 1) {
      if (rmsDb[i] < thresholdDb - 3) {
        run += 1
        if (run >= need) return true
      } else {
        run = 0
      }
    }
    return false
  }

  const findIslandCovering = (t: number, tol = 0.14): VocalIsland | null => {
    for (const isl of islands) {
      if (t >= isl.startSec - tol && t <= isl.endSec + tol) return isl
    }
    return null
  }

  const findNextIslandAfter = (t: number, maxLimit: number): VocalIsland | null => {
    for (const isl of islands) {
      if (isl.endSec <= t) continue
      if (isl.startSec > maxLimit) break
      if (isl.startSec >= t - 0.12) return isl
    }
    return null
  }

  let totalSilBefore = 0
  let totalSilAfter = 0
  let totalDupFixed = 0
  let maxShiftSec = 0
  const lineDiffs: VadLineDiffItem[] = []
  let prevLineLastWordEnd = 0

  for (let li = 0; li < rows.length; li += 1) {
    const row = rows[li]
    const nextRowStart = li + 1 < rows.length ? rows[li + 1].lineStart : Math.max(audioDurationSec, row.lineStart + 5)
    const oldStart = row.lineStart
    const nWords = row.words.length
    if (nWords === 0) continue

    const silBefore = row.words.reduce((acc, w) => acc + (isDeepSilenceAt(w.time) ? 1 : 0), 0)
    totalSilBefore += silBefore

    // 检测当前行内是否发生跨静音拉伸或前导字坠入静音
    let lastCrossIdx = -1
    for (let wi = 0; wi + 1 < nWords; wi += 1) {
      const gap = row.words[wi + 1].time - row.words[wi].time
      if (gap >= 0.75 && hasSilenceGapBetween(row.words[wi].time, row.words[wi + 1].time, 0.30)) {
        lastCrossIdx = wi
      }
    }

    const startInSilence = isDeepSilenceAt(oldStart) || isDeepSilenceAt(row.words[0].time)
    const hugeLeadGap = row.words[0].time - oldStart > 0.45 && hasSilenceGapBetween(oldStart, row.words[0].time, 0.25)

    // 检测串句前侵：前半少数在上一岛尾部，后半主词跨静音谷落在下一个活跃岛
    const startIsland = findIslandCovering(oldStart, 0.10)
    const tailAnchorWord = row.words[Math.floor(nWords * 0.65)]
    const bodyIsland = findIslandCovering(tailAnchorWord.time, 0.14)
    const prevTailBleed =
      Boolean(startIsland && bodyIsland && bodyIsland.startSec > startIsland.endSec + 0.18) &&
      bodyIsland!.startSec > oldStart + 0.35

    let repairReason: VadLineDiffItem['reason'] | null = null

    if (startInSilence || hugeLeadGap || lastCrossIdx >= 0) {
      // 情形 1：跨间奏静音吞并 / 行首与前导字掉进静音 -> 吸附至真实人声活跃岛起音
      const anchorStartSearch = lastCrossIdx >= 0 ? lastCrossIdx + 1 : 0
      let firstReliableIdx = -1
      for (let wi = anchorStartSearch; wi < nWords; wi += 1) {
        if (isVoicedAt(row.words[wi].time)) {
          firstReliableIdx = wi
          break
        }
      }

      let targetIsland: VocalIsland | null = null
      if (firstReliableIdx >= 0) {
        targetIsland = findIslandCovering(row.words[firstReliableIdx].time, 0.16)
      }
      if (!targetIsland) {
        targetIsland = findNextIslandAfter(Math.max(oldStart, prevLineLastWordEnd), Math.min(audioDurationSec, nextRowStart + 1.5))
      }

      if (targetIsland) {
        // 静音吞并吸附只能把掉进前导静音的字向前推进至真实发声帧，严禁向后倒退到比 oldStart 更早的弱气声处
        let voicedOnset = targetIsland.startSec
        if (voicedOnset < oldStart && startInSilence) {
          const scanEnd = Math.min(rmsDb.length - 1, Math.ceil(Math.min(targetIsland.endSec, oldStart + 1.2) / stepSec))
          const scanStart = Math.max(0, Math.floor(oldStart / stepSec))
          for (let k = scanStart; k <= scanEnd; k += 1) {
            if (rmsDb[k] >= thresholdDb) {
              voicedOnset = Number((k * stepSec).toFixed(3))
              break
            }
          }
        }
        const snappedStart = Number(Math.max(prevLineLastWordEnd + 0.05, oldStart, voicedOnset).toFixed(3))
        if (Math.abs(snappedStart - oldStart) >= 0.05 || silBefore > 0) {
          row.lineStart = snappedStart
          if (firstReliableIdx > 0 && row.words[firstReliableIdx].time >= snappedStart + 0.10 * firstReliableIdx) {
            // 保留后段精准锚点，仅将跌入静音的前导字按音节权重分布到 [snappedStart, reliableAnchor]
            const reliableTime = row.words[firstReliableIdx].time
            distributeWordsInRange(row.words, 0, firstReliableIdx, snappedStart, reliableTime)
            // 同时检查后续是否仍压过岛尾/早截尾：若末字过早缩在前 65% 且下句跨岛，略作自然伸展
            const lastT = row.words[nWords - 1].time
            const naturalSpanEnd = Math.min(targetIsland.endSec - 0.18, nextRowStart - 0.18)
            if (naturalSpanEnd > lastT + 0.55 && nWords >= 4) {
              const oldSpan = Math.max(0.2, lastT - snappedStart)
              const targetSpan = Math.max(oldSpan, naturalSpanEnd - snappedStart)
              if (targetSpan / oldSpan <= 1.75) {
                for (let wi = 1; wi < nWords; wi += 1) {
                  const ratio = (row.words[wi].time - snappedStart) / oldSpan
                  row.words[wi].time = Number((snappedStart + ratio * targetSpan).toFixed(3))
                }
              }
            }
          } else {
            const targetEnd = Math.min(
              targetIsland.endSec - 0.15,
              nextRowStart - 0.15,
              snappedStart + Math.max(1.2, nWords * 0.42)
            )
            distributeWordsInRange(row.words, 0, nWords, snappedStart, Math.max(snappedStart + 0.35, targetEnd))
          }
          repairReason = 'interlude_silence_snap'
        }
      }
    } else if (prevTailBleed && bodyIsland) {
      // 情形 2：串句前侵 -> 推进至主歌词所在的下一活跃岛起音
      const snappedStart = Number(Math.max(prevLineLastWordEnd + 0.05, bodyIsland.startSec).toFixed(3))
      row.lineStart = snappedStart
      let anchorIdx = -1
      for (let wi = 0; wi < nWords; wi += 1) {
        if (row.words[wi].time >= bodyIsland.startSec + 0.18) {
          anchorIdx = wi
          break
        }
      }
      if (anchorIdx > 0 && row.words[anchorIdx].time >= snappedStart + 0.12 * anchorIdx) {
        distributeWordsInRange(row.words, 0, anchorIdx, snappedStart, row.words[anchorIdx].time)
      } else {
        const targetEnd = Math.min(bodyIsland.endSec - 0.15, nextRowStart - 0.15)
        distributeWordsInRange(row.words, 0, nWords, snappedStart, Math.max(snappedStart + 0.35, targetEnd))
      }
      repairReason = 'prev_tail_bleed_snap'
    } else if (startIsland) {
      // 情形 3：滞后起唱回拉（前句已完结，本岛起音明确早于标定行首 0.30..2.50s）
      const deltaToIslandStart = oldStart - startIsland.startSec
      const clearFromPrev = li === 0 || startIsland.startSec >= prevLineLastWordEnd + 0.15
      if (clearFromPrev && deltaToIslandStart >= 0.30 && deltaToIslandStart <= 2.50) {
        const snappedStart = Number(startIsland.startSec.toFixed(3))
        const oldFirst = row.words[0].time
        const oldLast = row.words[nWords - 1].time
        const targetLast = Math.max(snappedStart + 0.35, Math.min(oldLast, startIsland.endSec - 0.18))
        row.lineStart = snappedStart
        if (oldLast > oldFirst + 0.25) {
          const oldSpan = oldLast - oldFirst
          const newSpan = targetLast - snappedStart
          for (let wi = 0; wi < nWords; wi += 1) {
            const u = Math.max(0, Math.min(1, (row.words[wi].time - oldFirst) / oldSpan))
            row.words[wi].time = Number((snappedStart + u * newSpan).toFixed(3))
          }
        } else {
          distributeWordsInRange(row.words, 0, nWords, snappedStart, targetLast)
        }
        repairReason = 'late_onset_pullback'
      }
    }

    // 情形 4：同时间戳消重与严格单调化（防止 <00:14.52>巷<00:14.52>口 触发渲染卡死）
    let lineDupFixed = 0
    if (row.words[0].time < row.lineStart) {
      row.words[0].time = row.lineStart
    } else if (row.words[0].time - row.lineStart > 0.20) {
      row.lineStart = Number(Math.max(0, row.words[0].time - 0.08).toFixed(3))
    }

    let wi = 0
    while (wi < nWords) {
      let wj = wi + 1
      while (wj < nWords && row.words[wj].time <= row.words[wi].time + 0.03) {
        wj += 1
      }
      if (wj > wi + 1) {
        lineDupFixed += wj - wi - 1
        const gStart = row.words[wi].time
        const ceiling = wj < nWords
          ? row.words[wj].time
          : Math.min(nextRowStart - 0.08, gStart + Math.max(0.18, minWordStep * (wj - wi)))
        const span = Math.max(minWordStep * (wj - wi), ceiling - gStart)
        const step = Math.min(span / (wj - wi), Math.max(minWordStep, (ceiling - gStart) / (wj - wi)))
        for (let k = wi + 1; k < wj; k += 1) {
          row.words[k].time = Number((gStart + step * (k - wi)).toFixed(3))
        }
      }
      wi = wj
    }

    // 最终单调守卫，绝不倒退
    let monoAdjusted = false
    for (let k = 1; k < nWords; k += 1) {
      if (row.words[k].time < row.words[k - 1].time + minWordStep * 0.5) {
        row.words[k].time = Number((row.words[k - 1].time + minWordStep).toFixed(3))
        monoAdjusted = true
      }
    }
    row.lineStart = Number(Math.min(row.lineStart, row.words[0].time).toFixed(3))

    totalDupFixed += lineDupFixed
    const silAfter = row.words.reduce((acc, w) => acc + (isDeepSilenceAt(w.time) ? 1 : 0), 0)
    totalSilAfter += silAfter

    const shiftSec = Number((row.lineStart - oldStart).toFixed(3))
    if (Math.abs(shiftSec) > maxShiftSec) maxShiftSec = Number(Math.abs(shiftSec).toFixed(3))

    if (!repairReason && lineDupFixed > 0) repairReason = 'duplicate_ts_fix'
    else if (!repairReason && monoAdjusted) repairReason = 'monotonic_fix'

    if (repairReason) {
      lineDiffs.push({
        lineIndex: li + 1,
        text: row.plainText,
        oldStartSec: Number(oldStart.toFixed(3)),
        newStartSec: Number(row.lineStart.toFixed(3)),
        shiftSec,
        reason: repairReason,
        silenceCharsBefore: silBefore,
        silenceCharsAfter: silAfter
      })
    }

    // 估计本行真实结束点（给下一行的清场判断提供边界）
    const lastWordT = row.words[nWords - 1].time
    const lastIsland = findIslandCovering(lastWordT, 0.14)
    const nextIsDifferentIsland =
      li + 1 < rows.length &&
      Boolean(lastIsland && rows[li + 1].lineStart > lastIsland.endSec + 0.15)
    prevLineLastWordEnd = nextIsDifferentIsland && lastIsland
      ? Math.min(lastIsland.endSec, lastWordT + 1.2)
      : lastWordT + 0.25
  }

  const refinedLrc = rows.map(serializeEnhancedLrcRow).join('\n') + '\n'
  const cues = parseEnhancedLrcToCaptions(refinedLrc)

  // 把带逐字标签的原始行正文附挂到每个 cue 上，便于 DirectCut 写入 set_captions 保留 karaoke_pulse
  for (let i = 0; i < cues.length && i < rows.length; i += 1) {
    const taggedBody = rows[i].words
      .map((w, idx) => `${idx > 0 && w.spaceBefore ? ' ' : ''}<${formatLrcStamp(w.time)}>${w.text}`)
      .join('')
    ;(cues[i] as KaraokeCaptionCue & { taggedText?: string }).taggedText = taggedBody
  }

  return {
    refinedLrc,
    cues,
    islands,
    report: {
      applied: true,
      thresholdDb,
      noiseFloorDb,
      stepSec,
      audioDurationSec,
      islandsCount: islands.length,
      totalLines: rows.length,
      repairedLines: lineDiffs.length,
      silenceCharsBefore: totalSilBefore,
      silenceCharsAfter: totalSilAfter,
      duplicateTsFixed: totalDupFixed,
      maxShiftSec,
      lineDiffs
    }
  }
}
