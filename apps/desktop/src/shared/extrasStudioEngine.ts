// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * Pure deterministic engine for DirectCut Extras Casting Studio:
 * - Two-layer decoupled lifelike prompt compilation & toxic-word sanitization
 * - 16MP / 4K / 2K grid cell geometry & Ref2VA <=1024px 16-aligned scaling math
 * - M4 hard safety guard (blocks stacked full-body + closeup vertical pairing)
 * - Same-framing single-cell replacement check & deterministic roster shuffling
 */

import { ALL_GRID_CELL_IDS, EXTRAS_GENRE_PRESETS, getExtrasPresetById } from './extrasPresets'
import type {
  ExtrasCellId,
  ExtrasCellRect,
  ExtrasCellSlot,
  ExtrasCompileOptions,
  ExtrasCompileResult,
  ExtrasImageModel,
  ExtrasLayoutMode,
  ExtrasResolutionPreset,
  ExtrasVideoGuardResult
} from './extrasStudioTypes'

interface SanitizeRule {
  re: RegExp
  label: string
  replacement: string
}

const TOXIC_SKIN_AND_HYPE_RULES: readonly SanitizeRule[] = [
  { re: /\bwind[- ]reddened cheeks?\b/gi, label: 'wind-reddened cheeks', replacement: 'natural even complexion' },
  { re: /\brosy cheeks?\b/gi, label: 'rosy cheeks', replacement: 'natural skin tone' },
  { re: /\bflushed cheeks?\b/gi, label: 'flushed cheeks', replacement: 'natural matte skin' },
  { re: /\bpeach flush\b/gi, label: 'peach flush', replacement: 'natural warm complexion' },
  { re: /\bflawless porcelain skin\b/gi, label: 'flawless porcelain skin', replacement: 'authentic textured skin' },
  { re: /\bporcelain skin\b/gi, label: 'porcelain skin', replacement: 'authentic natural skin' },
  { re: /\bairbrushed\b/gi, label: 'airbrushed', replacement: 'unretouched' },
  { re: /\bplastic skin\b/gi, label: 'plastic skin', replacement: 'natural skin pores' },
  { re: /\b8k\b/gi, label: '8K', replacement: 'high-clarity 35mm optical detail' },
  { re: /\bmasterpiece\b/gi, label: 'masterpiece', replacement: 'cinematic documentary realism' },
  { re: /\bhyperrealistic\b/gi, label: 'hyperrealistic', replacement: 'photographic realism' },
  { re: /\bperspiration sheen\b/gi, label: 'perspiration sheen', replacement: 'semi-matte natural skin' },
  { re: /\bdewy\b/gi, label: 'dewy', replacement: 'semi-matte' },
  { re: /\bglossy skin\b/gi, label: 'glossy skin', replacement: 'semi-matte skin' },
  { re: /\bcartoon face print\b/gi, label: 'cartoon face print', replacement: 'plain unprinted fabric' },
  { re: /\banime face print\b/gi, label: 'anime face print', replacement: 'plain unprinted fabric' }
]

const SHOE_OR_FLOOR_RE = /\b(shoes?|boots?|sneakers?|sandals?|heels?|loafers?|footwear|standing on (?:the )?floor|full[- ]?body)\b/i

export function sanitizeLifelikeText(input: string): { text: string; sanitizedTerms: string[] } {
  let text = String(input || '')
  const sanitized = new Set<string>()
  for (const rule of TOXIC_SKIN_AND_HYPE_RULES) {
    if (rule.re.test(text)) {
      sanitized.add(rule.label)
      text = text.replace(rule.re, rule.replacement)
    }
    rule.re.lastIndex = 0
  }
  return {
    text: text.replace(/\s{2,}/g, ' ').trim(),
    sanitizedTerms: [...sanitized]
  }
}

export function resolveExtrasSheetDimensions(
  model: ExtrasImageModel,
  resolution: ExtrasResolutionPreset
): { width: number; height: number; effectiveResolution: ExtrasResolutionPreset } {
  if (model !== 'h3_image' && (resolution === '16mp' || resolution === '4k')) {
    return { width: 2048, height: 1152, effectiveResolution: '2k' }
  }
  if (resolution === '16mp') {
    // 16:9 exact 2x6 supersampling master: 5472 / 6 = 912, 3072 / 2 = 1536 (both 32-aligned)
    return { width: 5472, height: 3072, effectiveResolution: '16mp' }
  }
  if (resolution === '4k') {
    // 4MP / 2.7K balanced preview master: 2688 / 6 = 448, 1536 / 2 = 768
    return { width: 2688, height: 1536, effectiveResolution: '4k' }
  }
  return { width: 2048, height: 1152, effectiveResolution: '2k' }
}

export function parseCellId(cellId: string): { cellId: ExtrasCellId; row: 1 | 2; col: 1 | 2 | 3 | 4 | 5 | 6 } | null {
  const m = String(cellId || '')
    .trim()
    .toUpperCase()
    .match(/^R([12])C([1-6])$/)
  if (!m) return null
  const row = Number(m[1]) as 1 | 2
  const col = Number(m[2]) as 1 | 2 | 3 | 4 | 5 | 6
  return { cellId: `R${row}C${col}` as ExtrasCellId, row, col }
}

export function computeGridCellRect(
  sheetWidth: number,
  sheetHeight: number,
  row: 1 | 2,
  col: 1 | 2 | 3 | 4 | 5 | 6,
  insetRatio = 0.02
): ExtrasCellRect {
  const clampedInset = Math.max(0, Math.min(0.12, Number.isFinite(insetRatio) ? insetRatio : 0.02))
  const rawX0 = Math.round(((col - 1) * sheetWidth) / 6)
  const rawX1 = Math.round((col * sheetWidth) / 6)
  const rawY0 = Math.round(((row - 1) * sheetHeight) / 2)
  const rawY1 = Math.round((row * sheetHeight) / 2)
  const cellW = Math.max(16, rawX1 - rawX0)
  const cellH = Math.max(16, rawY1 - rawY0)
  const insetPxX = Math.floor(cellW * clampedInset)
  const insetPxY = Math.floor(cellH * clampedInset)
  const x = Math.max(0, Math.min(sheetWidth - 8, rawX0 + insetPxX))
  const y = Math.max(0, Math.min(sheetHeight - 8, rawY0 + insetPxY))
  const width = Math.max(8, Math.min(sheetWidth - x, cellW - insetPxX * 2))
  const height = Math.max(8, Math.min(sheetHeight - y, cellH - insetPxY * 2))
  return {
    cellId: `R${row}C${col}` as ExtrasCellId,
    row,
    col,
    x,
    y,
    width,
    height,
    insetPxX,
    insetPxY
  }
}

export function computeRef2vaTargetSize(
  srcWidth: number,
  srcHeight: number,
  maxSide = 1024
): { width: number; height: number } {
  const w0 = Math.max(16, Math.round(srcWidth))
  const h0 = Math.max(16, Math.round(srcHeight))
  const cap = Math.max(256, Math.min(1536, Math.round(maxSide)))
  const scale = Math.min(1, cap / Math.max(w0, h0))
  const align16 = (v: number) => Math.max(16, Math.round((v * scale) / 16) * 16)
  return {
    width: align16(w0),
    height: align16(h0)
  }
}

export function validateCellSelectionForVideo(
  layoutMode: ExtrasLayoutMode,
  selectedCells: readonly ExtrasCellId[],
  options?: { mergeVerticalActingColumn?: boolean; maxSlots?: number }
): ExtrasVideoGuardResult {
  const maxSlots = options?.maxSlots ?? 3
  const unique = [...new Set(selectedCells)]
  if (unique.length === 0) {
    return {
      allowed: false,
      code: 'NO_CELLS_SELECTED',
      messageZh: '请至少勾选 1 个已精裁的群演单格。',
      messageEn: 'Select at least 1 cropped extra cell first.',
      maxSlots
    }
  }
  if (layoutMode === 'acting_1x6_1x6' && options?.mergeVerticalActingColumn) {
    return {
      allowed: false,
      code: 'M4_VERTICAL_ACTING_PAIR_BLOCKED',
      messageZh: 'M4 防呆拦截：带戏母表严禁将“上排全身 + 下排大头特写”合并成竖图直塞视频，请横劈为独立单格后分别绑定。',
      messageEn: 'M4 Guard Blocked: Never feed stacked full-body + closeup columns from an acting sheet directly into video; split into single cells.',
      maxSlots
    }
  }
  if (layoutMode === 'acting_1x6_1x6') {
    const byCol = new Map<number, Set<number>>()
    for (const cid of unique) {
      const parsed = parseCellId(cid)
      if (!parsed) continue
      if (!byCol.has(parsed.col)) byCol.set(parsed.col, new Set())
      byCol.get(parsed.col)!.add(parsed.row)
    }
    for (const [col, rows] of byCol.entries()) {
      if (rows.has(1) && rows.has(2)) {
        return {
          allowed: false,
          code: 'M4_VERTICAL_ACTING_PAIR_BLOCKED',
          messageZh: `M4 防呆拦截：第 C${col} 列同时勾选了上排全身与下排大头特写，严禁合并竖拼直塞视频；请只选单格全身卡或分开建槽。`,
          messageEn: `M4 Guard Blocked: Column C${col} selects both full-body (R1) and closeup (R2); never combine vertical acting pairs for video—use a single cell instead.`,
          maxSlots
        }
      }
    }
  }
  if (unique.length > maxSlots) {
    return {
      allowed: false,
      code: 'MAX_REF_SLOTS_EXCEEDED',
      messageZh: `单镜头最多绑定 ${maxSlots} 位群演参考槽（当前已选 ${unique.length} 格），避免特征稀释与身份串脸。`,
      messageEn: `Bind at most ${maxSlots} extra reference slots per shot (${unique.length} selected) to prevent identity dilution.`,
      maxSlots
    }
  }
  return {
    allowed: true,
    messageZh: `已通过 M4 与槽位校验（${unique.length}/${maxSlots} 槽就绪）。`,
    messageEn: `M4 & slot check passed (${unique.length}/${maxSlots} slots ready).`,
    maxSlots
  }
}

export function compileExtrasPrompt(options: ExtrasCompileOptions): ExtrasCompileResult {
  const preset = getExtrasPresetById(options.presetId)
  const layoutMode: ExtrasLayoutMode = options.layoutMode || preset.recommendedLayout
  const model: ExtrasImageModel = options.model || preset.recommendedModel || 'h3_image'
  const requestedRes: ExtrasResolutionPreset = options.resolution || (model === 'h3_image' ? '16mp' : '2k')
  const { width, height, effectiveResolution } = resolveExtrasSheetDimensions(model, requestedRes)
  const lifelikeSkin = options.lifelikeSkin !== false
  const hasStyleRef = Boolean(options.hasStyleReference)
  const warnings: string[] = []
  const allSanitized = new Set<string>()

  if (model !== 'h3_image' && (requestedRes === '16mp' || requestedRes === '4k')) {
    warnings.push('Ideogram 4.6 caps sheet output at 2K (2048x1152); switch to H3-Image for 16MP (5472x3072) supersampling.')
  }

  const lifelikeBlock = lifelikeSkin
    ? 'Lifelike photographic realism: natural subtle skin pores, authentic age creases, stray baby hairs near temples, semi-matte cheeks with restrained T-zone specular, relaxed 10-20 degree natural shoulder angle, candid unposed breathing posture, zero waxy influencer symmetry, zero glossy oil glaze, zero printed faces or garbled text on clothing.'
    : 'Clean production casting clarity with crisp garment details and zero garbled text on clothing.'

  const antiContamBlock = hasStyleRef
    ? 'STYLE-ONLY REFERENCE LOCK: Match ONLY the film grain, lens optics, and lighting realism of the reference image; DO NOT copy the reference person face, bone structure, hairstyle, age, or wardrobe onto any background extra.'
    : ''

  const sunlitNote = options.sunlitDefault
    ? 'Bright clear natural daylight tone, Kodak Portra 400 optical clarity, open airy shadows.'
    : preset.lightingSpec

  const roster: ExtrasCellSlot[] =
    Array.isArray(options.customRoster) && options.customRoster.length === 12
      ? options.customRoster
      : preset.roster

  let rawPrompt = ''
  if (layoutMode === 'single_replace') {
    const parsed = parseCellId(options.targetCellId || 'R1C1') || { cellId: 'R1C1' as ExtrasCellId, row: 1 as const, col: 1 as const }
    const slot = roster.find((r) => r.cellId === parsed.cellId) || roster[0]
    const framing = options.targetCellFraming || (preset.recommendedLayout === 'acting_1x6_1x6' && parsed.row === 2 ? 'closeup' : 'full_body')
    const rawDesc = (options.replaceDescription || '').trim() || `${slot.ageGender}, ${slot.facialTrait}, wearing ${slot.wardrobe}`

    if (framing !== 'full_body' && SHOE_OR_FLOOR_RE.test(rawDesc)) {
      warnings.push(
        `Same-framing guard (${parsed.cellId}): target cell is ${framing}, avoid mentioning shoes/floor so the replacement figure does not shrink relative to neighboring cells.`
      )
    }

    const framingText =
      framing === 'closeup'
        ? 'tight head-and-shoulders expressive portrait close-up filling the vertical frame'
        : framing === 'upper_body'
          ? 'waist-up medium portrait maintaining consistent head height and scale'
          : 'full-body standing casting portrait head-to-toe centered cleanly with slight 10-15 degree shoulder turn'

    rawPrompt = [
      `Single background-extra casting replacement portrait for cell ${parsed.cellId} (${preset.nameEn}).`,
      `Framing: ${framingText} against a clean uniform neutral light-gray seamless studio backdrop matching the master sheet.`,
      `Subject: ${rawDesc}.`,
      `World & wardrobe tone: ${preset.sceneAnchor}; ${preset.costumePalette}.`,
      sunlitNote,
      lifelikeBlock,
      antiContamBlock,
      options.extraNotes?.trim() || ''
    ]
      .filter(Boolean)
      .join(' ')
  } else if (layoutMode === 'acting_1x6_1x6') {
    const topRow = roster.slice(0, 6)
    const botRow = roster.slice(6, 12)
    const castLines = topRow
      .map((s, idx) => {
        const expr = botRow[idx]?.expression || s.expression || 'candid expressive reaction'
        return `Column ${idx + 1} (${s.roleEn}): ${s.ageGender}, ${s.facialTrait}, wearing ${s.wardrobe}; Row 2 matching close-up expression: ${expr}.`
      })
      .join(' ')

    rawPrompt = [
      `Seamless 2-row by 6-column casting acting reference sheet (1x6 full-body + 1x6 matching facial expression close-ups, zero borders, zero text labels, uniform edge-to-edge neutral light-gray studio backdrop) for ${preset.nameEn}.`,
      `Top row (R1C1-R1C6): 6 completely distinct ordinary background extras shown full-body head-to-toe in relaxed natural standing posture, evenly spaced across 6 equal columns.`,
      `Bottom row (R2C1-R2C6): directly beneath each corresponding column, an expressive head-and-shoulders close-up of the EXACT same person reacting vividly in character.`,
      `Setting & palette: ${preset.sceneAnchor}; ${preset.costumePalette}.`,
      castLines,
      sunlitNote,
      lifelikeBlock,
      antiContamBlock,
      options.extraNotes?.trim() || ''
    ]
      .filter(Boolean)
      .join(' ')
  } else {
    const castLines = roster
      .map(
        (s) =>
          `${s.cellId} (${s.roleEn}): ${s.ageGender}, ${s.facialTrait}, wearing ${s.wardrobe}.`
      )
      .join(' ')

    rawPrompt = [
      `Seamless 2-row by 6-column background-extras casting contact sheet showing 12 completely different ordinary people (zero grid borders, zero text labels, zero watermarks, uniform neutral light-gray seamless studio backdrop) for ${preset.nameEn}.`,
      `Every cell contains exactly one standalone full-body head-to-toe person centered in equal 2x6 cells, varied height, age, facial bone structure, hairstyle, and natural everyday wardrobe.`,
      `Setting & palette: ${preset.sceneAnchor}; ${preset.costumePalette}.`,
      castLines,
      sunlitNote,
      lifelikeBlock,
      antiContamBlock,
      options.extraNotes?.trim() || ''
    ]
      .filter(Boolean)
      .join(' ')
  }

  const sanitized = sanitizeLifelikeText(rawPrompt)
  for (const term of sanitized.sanitizedTerms) allSanitized.add(term)

  return {
    presetId: preset.id,
    layoutMode,
    model,
    resolution: effectiveResolution,
    width,
    height,
    cellWidth: Math.round(width / 6),
    cellHeight: Math.round(height / 2),
    prompt: sanitized.text,
    sanitizedTerms: [...allSanitized],
    warnings,
    m4GuardActive: layoutMode === 'acting_1x6_1x6',
    recommendedDispatch: preset.recommendedDispatch
  }
}

export function shuffleExtrasRoster(presetId: string, seed = 1): ExtrasCellSlot[] {
  const preset = getExtrasPresetById(presetId)
  const clone = preset.roster.map((item) => ({ ...item }))
  let state = (Math.abs(Math.floor(seed)) || 1) >>> 0
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }

  if (preset.recommendedLayout === 'acting_1x6_1x6') {
    const cols = [0, 1, 2, 3, 4, 5]
    for (let i = cols.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1))
      ;[cols[i], cols[j]] = [cols[j], cols[i]]
    }
    const out: ExtrasCellSlot[] = []
    for (let c = 0; c < 6; c++) {
      const srcIdx = cols[c]
      out.push({
        ...clone[srcIdx],
        cellId: ALL_GRID_CELL_IDS[c],
        row: 1,
        col: (c + 1) as 1 | 2 | 3 | 4 | 5 | 6
      })
    }
    for (let c = 0; c < 6; c++) {
      const srcIdx = cols[c] + 6
      out.push({
        ...clone[srcIdx],
        cellId: ALL_GRID_CELL_IDS[c + 6],
        row: 2,
        col: (c + 1) as 1 | 2 | 3 | 4 | 5 | 6
      })
    }
    return out
  }

  for (let i = clone.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1))
    ;[clone[i], clone[j]] = [clone[j], clone[i]]
  }
  return clone.map((item, idx) => ({
    ...item,
    cellId: ALL_GRID_CELL_IDS[idx],
    row: (idx < 6 ? 1 : 2) as 1 | 2,
    col: ((idx % 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6
  }))
}

export function listExtrasPresetsSummary(filter?: { category?: string; query?: string }) {
  const cat = (filter?.category || '').trim().toLowerCase()
  const q = (filter?.query || '').trim().toLowerCase()
  return EXTRAS_GENRE_PRESETS.filter((p) => {
    if (cat && cat !== 'all' && p.category !== cat) return false
    if (q) {
      const hay = `${p.id} ${p.nameZh} ${p.nameEn} ${p.taglineZh} ${p.taglineEn}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  }).map((p) => ({
    id: p.id,
    category: p.category,
    nameZh: p.nameZh,
    nameEn: p.nameEn,
    taglineZh: p.taglineZh,
    taglineEn: p.taglineEn,
    recommendedLayout: p.recommendedLayout,
    recommendedDispatch: p.recommendedDispatch,
    recommendedModel: p.recommendedModel,
    pitfallsZh: p.pitfallsZh,
    pitfallsEn: p.pitfallsEn
  }))
}
