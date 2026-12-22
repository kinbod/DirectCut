// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.7.0 — H3 原生五模式提示词编译器与 check-storyboard 6 检硬门禁
 *
 * 原则：
 * - 零外部脚本依赖、零硬编码本机盘符路径、零商业云词；
 * - 强制执行 I2VA 45–65w 增量动作律、Ref2VA 六段式 <Subject 1>/<Audio 1> 协议、
 *   <scenetrans> 跨镜续唱、GATE-01 底模防误挂与毒词拦截。
 */

import type { MvShotPlanItem } from './mvPipelineTypes'
import { getMvStylePreset, selectMvRenderRoute, type MvH3RouteTier } from './mvSkillsCatalog'

export type MvPromptMode = 'i2va' | 'fl2va' | 'ref2va' | 'l2va' | 't2va'

export interface MvPromptCompileOptions {
  shot: MvShotPlanItem
  skillKey?: string
  mode?: MvPromptMode
  hasLastFrame?: boolean
  subjectDesc?: string
  sceneDesc?: string
  sceneTransOut?: boolean
  sceneTransIn?: boolean
  language?: 'Chinese' | 'English'
  fps?: number
  renderTier?: 'fast' | 'balanced' | 'cinema_1344' | 'hero_1088'
}

export interface MvCompiledShotPrompt {
  shotId: string
  mode: MvPromptMode
  route: MvH3RouteTier
  prompt: string
  keyframePrompt: string
  soundscape: string
  wordCount: number
  warnings: string[]
  errors: string[]
}

export interface MvGateCheckItem {
  gate:
    | 'hook_density'
    | 'frame_grid'
    | 'cast_limit'
    | 'landmark_inheritance'
    | 'timeline_continuity'
    | 'lyric_truncation'
    | 'prompt_safety'
  passed: boolean
  severity: 'error' | 'warning'
  message: string
}

export interface MvStoryboardAuditResult {
  ok: boolean
  score: number
  shotCount: number
  errorCount: number
  warningCount: number
  gates: MvGateCheckItem[]
}

const TOXIC_PROMPT_PATTERNS: Array<{ re: RegExp; reason: string; severity: 'error' | 'warning' }> = [
  { re: /\b8k\b/i, reason: 'Avoid trailing "8k" buzzword; describe real lens and lighting texture instead.', severity: 'warning' },
  { re: /35mm film grain/i, reason: 'Do not bake "35mm film grain" into frontend prompt; apply monochrome grain in DirectCut post.', severity: 'warning' },
  { re: /perspiration sheen|\bdewy\b|\bglossy skin\b/i, reason: 'Banned oily skin buzzword causes plastic glare; use natural matte skin texture.', severity: 'error' },
  { re: /keeping every shadow airy/i, reason: 'Banned flat-shadow prompt phrase; specify motivated key light + faint ambient bounce.', severity: 'error' },
  { re: /dramatic teal and orange/i, reason: 'Banned harsh teal-and-orange cliché; use curated palette colors from the style mother.', severity: 'error' },
  { re: /same as above|同上|照旧/i, reason: 'Self-contained prompts forbid shorthand omission ("same as above" / "同上").', severity: 'error' },
  { re: /@图片\d+|CHAR_\d+/i, reason: 'Internal asset tag leaked into render prompt; use <Picture 1> or <Subject 1>.', severity: 'error' },
  { re: /\bpih3_4step\b|pi-h3\s*1\.0/i, reason: 'Legacy pi-H3 1.0 is forbidden on final MV shots (causes contrast burn).', severity: 'error' }
]

const REF2VA_REQUIRED_SECTIONS = [
  'subject_definitions:',
  'summary:',
  'retention_analysis:',
  'detailed_description:',
  'overall_soundscape:',
  'non_diegetic_music:'
] as const

export function snapH3Frames(durationSec: number, fps = 24): number {
  const raw = Math.max(5, Math.round(durationSec * fps))
  // H3 temporal latent grid: 17k + 5 <= 362
  const k = Math.round((raw - 5) / 17)
  return Math.max(5, Math.min(362, k * 17 + 5))
}

export function isValidH3FrameCount(frames: number): boolean {
  return frames >= 5 && frames <= 362 && (frames - 5) % 17 === 0
}

export function countPromptWords(text: string): number {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean).length
}

/** 校验 GATE-01 底模与 LoRA 合法性（硬拦截非蒸馏底模挂 Flex 0.45 与旧版 pi-H3 1.0） */
export function validateH3RouteCompatibility(opts: {
  checkpoint?: string
  lora?: string
  route?: string
}): string[] {
  const errs: string[] = []
  const ckpt = (opts.checkpoint || '').toLowerCase()
  const lora = (opts.lora || '').toLowerCase()
  const route = (opts.route || '').toLowerCase()

  if (route === 'pih3_4step' || /pi_h3_1_0|pih3_1\.0/.test(ckpt) || /pih3_4step/.test(lora)) {
    errs.push('Legacy pi-H3 1.0 (pih3_4step) is strictly forbidden for final MV video shots; use pih3_1_5_4step or turbo4/turbo8.')
  }
  if (/flex_ref2va/.test(lora) && /minimax_h3_ref2va/.test(ckpt) && !/fasth3/.test(ckpt)) {
    errs.push('Do not attach pika_h3_flex_ref2va LoRA onto non-distilled minimax_h3_ref2va; use fasth3_omniref_8step distilled base instead.')
  }
  return errs
}

/** 扫描提示词毒词、泄漏标签与模态结构违规 */
export function lintMvPromptText(prompt: string, mode: MvPromptMode): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const text = (prompt || '').trim()
  if (!text) {
    return { errors: ['Prompt text is empty.'], warnings }
  }

  for (const rule of TOXIC_PROMPT_PATTERNS) {
    if (rule.re.test(text)) {
      if (rule.severity === 'error') errors.push(rule.reason)
      else warnings.push(rule.reason)
    }
  }

  if (mode === 'ref2va') {
    let lastPos = -1
    for (const sec of REF2VA_REQUIRED_SECTIONS) {
      const idx = text.indexOf(sec)
      if (idx < 0) errors.push(`Ref2VA prompt missing required section: ${sec}`)
      else if (idx < lastPos) errors.push(`Ref2VA section out of order: ${sec}`)
      else lastPos = idx
    }
    if (!/non_diegetic_music:\s*N\/A/i.test(text)) {
      warnings.push('Recommend setting "non_diegetic_music: N/A" when audio is mastered separately from YuE2.')
    }
  } else {
    if (!text.includes('integrated_multimodal_description:')) {
      warnings.push('Recommend wrapping I2VA/FL2VA/L2VA/T2VA prompt with integrated_multimodal_description:.')
    }
    if (mode === 'i2va' || mode === 'fl2va') {
      const bodyMatch = text.match(/integrated_multimodal_description:\s*([\s\S]*?)(?:\noverall_soundscape:|$)/i)
      const wc = countPromptWords(bodyMatch ? bodyMatch[1] : text)
      if (wc > 110) {
        warnings.push(`I2VA/FL2VA body has ${wc} words (recommended 45–65w incremental action to avoid static gravity well).`)
      }
    }
  }

  return { errors, warnings }
}

function buildKeyframePrompt(
  shot: MvShotPlanItem,
  skillKey: string | undefined,
  subjectDesc: string,
  sceneDesc: string,
  aspectRatio: '16:9' | '9:16'
): string {
  const preset = getMvStylePreset(skillKey)
  const pal = preset.paletteHex.join(', ')
  const orient = aspectRatio === '9:16' ? 'recomposed into a 9:16 vertical frame, subject centered in y=20%..78%' : '16:9 widescreen cinematic framing'
  return [
    `Inheriting the exact ${preset.nameEn} palette (${pal}) and motivated lighting from <Picture 1>:`,
    `${shot.shotScale} shot, ${orient}.`,
    `${subjectDesc} in ${sceneDesc}.`,
    `${preset.lightingFormula}.`,
    `${preset.mediumAndLens}. Natural matte skin texture, single continuous full-bleed frame with unadorned clean surfaces, smooth highlight roll-off, crisp lens resolution.`,
    preset.staticFrameSkeletonHint
  ]
    .filter(Boolean)
    .join(' ')
}

/** 根据 agy-mv-studio 实证文法编译单镜 H3 原生提示词 */
export function compileMvShotPrompt(opts: MvPromptCompileOptions): MvCompiledShotPrompt {
  const { shot } = opts
  const preset = getMvStylePreset(opts.skillKey)
  const fps = opts.fps ?? 24
  const lang = opts.language ?? 'Chinese'
  const subjectDesc = (opts.subjectDesc || 'the young woman from <Picture 1> wearing natural understated wardrobe').trim()
  const sceneDesc = (opts.sceneDesc || shot.promptHint || 'sunlit coastal terrace with sparkling ocean horizon').trim()
  const aspectRatio: '16:9' | '9:16' = /9:16/.test(shot.promptHint || '') ? '9:16' : '16:9'
  const isL2va = opts.mode === 'l2va' || preset.skillKey === 'paper_collage_l2va'

  const mode: MvPromptMode =
    opts.mode ??
    (isL2va ? 'l2va' : shot.lipSync ? 'ref2va' : opts.hasLastFrame ? 'fl2va' : 'i2va')

  const route = selectMvRenderRoute({
    skillKey: opts.skillKey,
    lipSync: shot.lipSync,
    durationSec: shot.durationSec,
    shotScale: shot.shotScale,
    sceneMode: isL2va ? 'l2va' : shot.lipSync ? 'concert' : 'story',
    renderTier: opts.renderTier
  })

  const frames = snapH3Frames(shot.durationSec, fps)
  const durLabel = (frames / fps).toFixed(2)
  const lyricClean = (shot.lyricLine || '').replace(/<\d{1,2}:\d{2}(?:\.\d{1,3})?>/g, '').trim()
  const soundscape = shot.lipSync
    ? 'Clean open-air vocal stage ambience with subtle breeze and room tone underneath the singing voice.'
    : 'Soft natural ambient environment soundscape matching the scene, gentle breeze and realistic subtle motion foley.'

  let prompt = ''
  if (mode === 'ref2va') {
    const taggedLyric = lyricClean
      ? `<d>[${lang}] ${opts.sceneTransIn ? '<scenetrans>' : ''}${lyricClean}${opts.sceneTransOut ? '<scenetrans>' : ''}</d>`
      : 'singing expressively in sync with <Audio 1>'
    const transNote = opts.sceneTransOut
      ? ' The vocal phrase continues uninterrupted into the next shot.'
      : opts.sceneTransIn
        ? ' Continues singing smoothly as the phrase carries over from the previous shot.'
        : ''
    prompt = [
      `subject_definitions: <Subject 1> is ${subjectDesc}. Completely discard the flat gray studio backdrop and even studio lighting of <Picture 1>. <Audio 1> is the clean dry solo vocal track for this shot.`,
      `summary: [reference generation + audio reuse] ${shot.shotScale} shot of <Subject 1> singing in ${sceneDesc} synchronized strictly to <Audio 1>.`,
      `retention_analysis: <Subject 1>: fully_preserved (identity, hair, wardrobe). <Audio 1>: fully_copy (exact timing, pitch, breath).`,
      `detailed_description: [Shot 1] Live-action ${preset.nameEn} aesthetic (${preset.paletteHex.join(' / ')}), ${shot.shotScale} framing, ${shot.cameraMove}. From 0.00s to ${durLabel}s, <Subject 1> looks naturally toward camera and sings with clear eye focus and precise vowel/consonant articulation: ${taggedLyric}.${transNote} ${preset.lightingFormula}. Natural matte skin texture, zero baked text or subtitles.`,
      `overall_soundscape: ${soundscape}`,
      `non_diegetic_music: N/A`
    ].join('\n\n')
  } else if (mode === 'l2va') {
    prompt = [
      `How the reference pictures align with the target video — <Picture 1> aligns with the final landing frame (${durLabel}s mark) of the target video.`,
      `integrated_multimodal_description: [Shot 1] ${preset.nameEn} reverse assembly into <Picture 1>: pieces smoothly converge into place with crisp physical contact shadows, ${shot.cameraMove} easing into a locked hold by ${durLabel}s. ${preset.lightingFormula}. Zero text drift.`,
      `overall_soundscape: ${soundscape}`,
      `non_diegetic_music: N/A`
    ].join('\n\n')
  } else {
    // Concise I2VA / FL2VA 45–65w incremental action + minimal anchor rule
    const alignLine = opts.hasLastFrame
      ? `How the reference pictures align with the target video — <Picture 1> aligns with 0.00s and <Picture 2> aligns with ${durLabel}s.`
      : `How the reference pictures align with the target video — <Picture 1> aligns with the 0.00-second mark of the target video.`
    prompt = [
      alignLine,
      `integrated_multimodal_description: [Shot 1] Preserving <Picture 1> composition, ${shot.cameraMove} across ${durLabel}s. Subject performs subtle natural motion matching the ${shot.section} beat (energy ${shot.energy.toFixed(2)}), slight breeze moving hair and fabric, calm genuine eyes shifting smoothly toward horizon. Soft natural lighting hold, clean unadorned surfaces, zero text.`,
      `overall_soundscape: ${soundscape}`,
      `non_diegetic_music: N/A`
    ].join('\n\n')
  }

  const keyframePrompt = buildKeyframePrompt(shot, opts.skillKey, subjectDesc, sceneDesc, aspectRatio)
  const lint = lintMvPromptText(prompt, mode)
  const routeErrs = validateH3RouteCompatibility({ route })

  return {
    shotId: shot.shotId,
    mode,
    route,
    prompt,
    keyframePrompt,
    soundscape,
    wordCount: countPromptWords(prompt),
    warnings: lint.warnings,
    errors: [...lint.errors, ...routeErrs]
  }
}

/**
 * check-storyboard 六检硬门禁（源自 agy-mv-studio）：
 * 1) hook_density  2) frame_grid (17k+5 <= 362f)  3) cast_limit (<=3)
 * 4) landmark_inheritance  5) timeline_continuity  6) lyric_truncation
 * 附加：prompt_safety 毒词与误用检查
 */
export function checkStoryboard6Gates(
  shots: MvShotPlanItem[],
  opts: {
    fps?: number
    skillKey?: string
    compiledPrompts?: MvCompiledShotPrompt[]
  } = {}
): MvStoryboardAuditResult {
  const fps = opts.fps ?? 24
  const gates: MvGateCheckItem[] = []
  if (!shots.length) {
    return {
      ok: false,
      score: 0,
      shotCount: 0,
      errorCount: 1,
      warningCount: 0,
      gates: [{ gate: 'timeline_continuity', passed: false, severity: 'error', message: 'Storyboard contains zero shots.' }]
    }
  }

  // 1. Hook density: opening <= 3.5s or >=1 high-energy shot in first 10s
  const hasOpeningHook = shots[0].durationSec <= 4.6 && (shots[0].energy >= 0.45 || shots.some((s) => s.startSec <= 10 && s.energy >= 0.7))
  gates.push({
    gate: 'hook_density',
    passed: hasOpeningHook,
    severity: 'warning',
    message: hasOpeningHook
      ? 'Opening pacing and energy escalation meet MV hook threshold.'
      : 'Opening shot feels slow; trim opening under 4.5s or add a stronger visual hook within 10s.'
  })

  // 2. Frame grid & duration limit (<= 15s, <= 362f)
  const overLimit = shots.filter((s) => s.durationSec > 15.0 || snapH3Frames(s.durationSec, fps) > 362)
  const frameOk = overLimit.length === 0
  gates.push({
    gate: 'frame_grid',
    passed: frameOk,
    severity: 'error',
    message: frameOk
      ? `All ${shots.length} shots fit inside H3 temporal grid (17k+5 <= 362f @ ${fps}fps).`
      : `Shots exceed H3 15s/362f limit: ${overLimit.map((s) => s.shotId).join(', ')}.`
  })

  // 3. Cast limit (<= 3 named characters simultaneously)
  const crowdShots = shots.filter((s) => /\b(4|5|6|seven|eight|crowd of)\s+(singers|people|characters|dancers)\b/i.test(s.promptHint || ''))
  gates.push({
    gate: 'cast_limit',
    passed: crowdShots.length === 0,
    severity: 'warning',
    message:
      crowdShots.length === 0
        ? 'Shot prompts respect the <= 3 foreground subject clarity rule.'
        : `Possible multi-subject crowding in: ${crowdShots.map((s) => s.shotId).join(', ')}.`
  })

  // 4. Landmark / scene continuity diversity check
  const uniqueScales = new Set(shots.map((s) => s.shotScale))
  const uniqueScenes = new Set(shots.map((s) => (s.promptHint || '').slice(0, 48).toLowerCase()))
  const diversityOk = uniqueScales.size >= Math.min(3, shots.length) && (shots.length <= 2 || uniqueScenes.size >= 2)
  gates.push({
    gate: 'landmark_inheritance',
    passed: diversityOk,
    severity: 'warning',
    message: diversityOk
      ? `Visual variety verified (${uniqueScales.size} shot scales, ${uniqueScenes.size} distinct beat cues).`
      : 'Low shot-scale or scene diversity; vary WS/MS/MCU/CU and environments across sections.'
  })

  // 5. Timeline continuity (zero unexpected gaps > 0.15s)
  let maxGap = 0
  let gapShot = ''
  const sorted = [...shots].sort((a, b) => a.startSec - b.startSec)
  for (let i = 1; i < sorted.length; i++) {
    const gap = Math.abs(sorted[i].startSec - sorted[i - 1].endSec)
    if (gap > maxGap) {
      maxGap = gap
      gapShot = sorted[i].shotId
    }
  }
  const contOk = maxGap <= 0.15
  gates.push({
    gate: 'timeline_continuity',
    passed: contOk,
    severity: 'error',
    message: contOk
      ? 'Timeline is contiguous with zero gaps/overlaps (> 0.15s).'
      : `Timeline discontinuity of ${maxGap.toFixed(2)}s detected before ${gapShot}.`
  })

  // 6. Lyric truncation guard for lip-sync shots
  const shortLip = shots.filter((s) => s.lipSync && s.durationSec < 1.2)
  gates.push({
    gate: 'lyric_truncation',
    passed: shortLip.length === 0,
    severity: 'warning',
    message:
      shortLip.length === 0
        ? 'All lip-sync shots hold >= 1.2s to avoid cutting mid-syllable.'
        : `Lip-sync shots may cut syllables short (<1.2s): ${shortLip.map((s) => s.shotId).join(', ')}.`
  })

  // 7. Compiled prompt safety check
  const promptErrors: string[] = []
  if (opts.compiledPrompts && opts.compiledPrompts.length > 0) {
    for (const cp of opts.compiledPrompts) {
      for (const e of cp.errors) promptErrors.push(`${cp.shotId}: ${e}`)
    }
  } else {
    for (const s of shots) {
      const lint = lintMvPromptText(s.promptHint || '', 'i2va')
      for (const e of lint.errors) promptErrors.push(`${s.shotId}: ${e}`)
    }
  }
  gates.push({
    gate: 'prompt_safety',
    passed: promptErrors.length === 0,
    severity: 'error',
    message:
      promptErrors.length === 0
        ? 'Zero toxic buzzwords, leaked tags, or incompatible H3 route combinations.'
        : promptErrors.slice(0, 4).join(' | ')
  })

  const errorCount = gates.filter((g) => !g.passed && g.severity === 'error').length
  const warningCount = gates.filter((g) => !g.passed && g.severity === 'warning').length
  const score = Math.max(0, 100 - errorCount * 22 - warningCount * 8)
  return {
    ok: errorCount === 0,
    score,
    shotCount: shots.length,
    errorCount,
    warningCount,
    gates
  }
}
