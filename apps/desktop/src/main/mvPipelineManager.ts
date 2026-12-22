// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import * as fs from 'fs'
import * as path from 'path'
import { parseEnhancedLrcToCaptionCues, planMvStoryboard } from '../shared/mvBeatPlanner'
import { refineEnhancedLrcWithVocalEnvelope, type VadAlignReport } from '../shared/vocalVadAlign'
import { extractAudioRmsEnvelope } from './vocalVadAudio'
import { checkStoryboard6Gates, compileMvShotPrompt } from '../shared/mvH3PromptCompiler'
import {
  getMvStylePreset,
  mergeExternalMvSkills,
  MV_ASSET_CARD_RULES,
  MV_GATE01_ROUTE_SPECS,
  MV_GENRE_MAPPINGS,
  MV_NATURAL_BRIDGE_LOCKS,
  MV_STYLE_MOTHER_PRESETS,
  MV_TRACK_MIX_SPECS,
  MV_VERTICAL_SAFE_ZONE,
  resolveMvRenderDimensions,
  type MvStyleMotherPreset
} from '../shared/mvSkillsCatalog'
import type {
  MvCaptionStyle,
  MvPipelineStatus,
  MvShotPlanItem,
  MvStoryboardPlan,
  MvVocalSliceSpec
} from '../shared/mvPipelineTypes'
import type { MusicStudioManager } from './musicStudioManager'

export interface MvPipelineToolDispatchResult {
  ok: boolean
  data?: Record<string, unknown>
  error?: string
}

export interface MvPipelineDependencies {
  musicStudio: Pick<MusicStudioManager, 'separateStemsLocal' | 'sliceVocalsForShots'>
  dispatchNativeTool: (name: string, args: Record<string, unknown>) => Promise<MvPipelineToolDispatchResult>
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function asFiniteNumber(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

function normalizeClipPaths(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) out.push(item.trim())
    else if (item && typeof item === 'object') {
      const p = asString((item as Record<string, unknown>).path)
      if (p) out.push(p)
    }
  }
  return out
}

function normalizeStoryboardInput(raw: unknown): MvShotPlanItem[] {
  if (!Array.isArray(raw)) return []
  const out: MvShotPlanItem[] = []
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return
    const rec = item as Record<string, unknown>
    const startSec = asFiniteNumber(rec.startSec) ?? asFiniteNumber(rec.start_sec) ?? 0
    const endSec = asFiniteNumber(rec.endSec) ?? asFiniteNumber(rec.end_sec) ?? startSec + 3
    out.push({
      shotIndex: asFiniteNumber(rec.shotIndex) ?? idx + 1,
      shotId: asString(rec.shotId) || `MV_${String(idx + 1).padStart(2, '0')}`,
      section: (asString(rec.section) as MvShotPlanItem['section']) || 'verse',
      startSec,
      endSec,
      durationSec: Math.max(0.2, asFiniteNumber(rec.durationSec) ?? endSec - startSec),
      bars: asFiniteNumber(rec.bars) ?? 2,
      energy: asFiniteNumber(rec.energy) ?? 0.6,
      shotScale: (asString(rec.shotScale) as MvShotPlanItem['shotScale']) || 'MS',
      cameraMove: asString(rec.cameraMove) || 'gentle dolly-in',
      lipSync: Boolean(rec.lipSync ?? rec.lip_sync),
      lyricLine: asString(rec.lyricLine) || asString(rec.lyric_line),
      promptHint: asString(rec.promptHint) || asString(rec.prompt_hint)
    })
  })
  return out
}

/**
 * Orchestrates DirectCut v2.6.0 automated MV beat-sync storyboard planning,
 * BS-RoFormer clean vocal slicing, and timeline assembly.
 */
export class MvPipelineManager {
  private readonly deps: MvPipelineDependencies
  private lastPlan: MvStoryboardPlan | null = null
  private lastSongPath = ''
  private lastVocalStemPath = ''
  private slicedVocalCount = 0
  private assembledClipCount = 0
  private updatedAt = ''

  constructor(deps: MvPipelineDependencies) {
    this.deps = deps
  }

  getStatus(): MvPipelineStatus {
    return {
      ok: true,
      ready: true,
      hasPlan: this.lastPlan !== null,
      lastPlanTitle: this.lastPlan?.title,
      lastPlanShotCount: this.lastPlan?.shotCount,
      lastBpm: this.lastPlan?.bpm,
      lastSkillKey: this.lastPlan?.skillKey,
      lastSongPath: this.lastSongPath || undefined,
      lastVocalStemPath: this.lastVocalStemPath || undefined,
      slicedVocalCount: this.slicedVocalCount,
      assembledClipCount: this.assembledClipCount,
      updatedAt: this.updatedAt || undefined
    }
  }

  private loadSkillPresetsWithOptionalExternal(): MvStyleMotherPreset[] {
    const extDir = (process.env.DIRECTCUT_MV_SKILLS_DIR || '').trim()
    if (!extDir || !fs.existsSync(extDir)) return [...MV_STYLE_MOTHER_PRESETS]
    const custom: Partial<MvStyleMotherPreset>[] = []
    try {
      for (const name of fs.readdirSync(extDir)) {
        if (!name.toLowerCase().endsWith('.json')) continue
        const raw = JSON.parse(fs.readFileSync(path.join(extDir, name), 'utf8'))
        if (Array.isArray(raw)) custom.push(...raw)
        else if (raw && typeof raw === 'object') custom.push(raw as Partial<MvStyleMotherPreset>)
      }
    } catch {
      // ignore malformed optional external presets
    }
    return mergeExternalMvSkills(custom)
  }

  listSkills(): Record<string, unknown> {
    const styleMothers = this.loadSkillPresetsWithOptionalExternal()
    return {
      ok: true,
      action: 'list_skills',
      styleMotherCount: styleMothers.length,
      genreCount: MV_GENRE_MAPPINGS.length,
      trackMixCount: MV_TRACK_MIX_SPECS.length,
      styleMothers,
      genres: MV_GENRE_MAPPINGS,
      trackMixes: MV_TRACK_MIX_SPECS,
      assetCardRules: MV_ASSET_CARD_RULES,
      routeSpecs: MV_GATE01_ROUTE_SPECS,
      bridgeLocks: MV_NATURAL_BRIDGE_LOCKS,
      verticalSafeZone: MV_VERTICAL_SAFE_ZONE,
      externalSkillsLoaded: Boolean(process.env.DIRECTCUT_MV_SKILLS_DIR?.trim())
    }
  }

  compilePrompts(args: Record<string, unknown>): Record<string, unknown> {
    const providedShots = normalizeStoryboardInput(args.storyboard)
    const activeShots = providedShots.length > 0 ? providedShots : this.lastPlan?.shots ?? []
    if (!activeShots.length) {
      return { ok: false, action: 'compile_prompts', error: 'No storyboard shots available. Call plan_storyboard first or pass storyboard[].' }
    }
    const skillKey = asString(args.skill_key ?? args.skillKey) || this.lastPlan?.skillKey || 'lofi_vlog'
    const subjectDesc = asString(args.subject_desc ?? args.subjectDesc) || undefined
    const renderTierRaw = asString(args.render_tier ?? args.renderTier)
    const renderTier =
      renderTierRaw === 'fast' || renderTierRaw === 'balanced' || renderTierRaw === 'hero_1088' ? renderTierRaw : 'cinema_1344'
    const compiled = activeShots.map((shot, idx) =>
      compileMvShotPrompt({
        shot,
        skillKey,
        subjectDesc,
        sceneDesc: shot.sceneEnvironment || undefined,
        renderTier,
        sceneTransOut: Boolean(shot.lipSync && idx + 1 < activeShots.length && activeShots[idx + 1].lipSync),
        sceneTransIn: Boolean(shot.lipSync && idx > 0 && activeShots[idx - 1].lipSync)
      })
    )
    const errorCount = compiled.reduce((acc, c) => acc + c.errors.length, 0)
    const warningCount = compiled.reduce((acc, c) => acc + c.warnings.length, 0)
    return {
      ok: errorCount === 0,
      action: 'compile_prompts',
      skillKey,
      renderTier,
      compiledCount: compiled.length,
      errorCount,
      warningCount,
      prompts: compiled
    }
  }

  checkStoryboard(args: Record<string, unknown>): Record<string, unknown> {
    const providedShots = normalizeStoryboardInput(args.storyboard)
    const activeShots = providedShots.length > 0 ? providedShots : this.lastPlan?.shots ?? []
    const skillKey = asString(args.skill_key ?? args.skillKey) || this.lastPlan?.skillKey || 'lofi_vlog'
    const compiled = activeShots.map((shot) => compileMvShotPrompt({ shot, skillKey }))
    const audit = checkStoryboard6Gates(activeShots, { skillKey, compiledPrompts: compiled })
    return {
      ...audit,
      action: 'check_storyboard',
      skillKey
    }
  }

  async renderMvShots(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const providedShots = normalizeStoryboardInput(args.storyboard)
    const activeShots = providedShots.length > 0 ? providedShots : this.lastPlan?.shots ?? []
    if (!activeShots.length) {
      return { ok: false, action: 'render_mv_shots', error: 'No storyboard shots available. Call plan_storyboard first or pass storyboard[].' }
    }
    const skillKey = asString(args.skill_key ?? args.skillKey) || this.lastPlan?.skillKey || 'lofi_vlog'
    const aspectRaw = asString(args.aspect_ratio ?? args.aspectRatio) || this.lastPlan?.aspectRatio || '16:9'
    const aspectRatio: '16:9' | '9:16' = aspectRaw === '9:16' ? '9:16' : '16:9'
    const tierRaw = asString(args.render_tier ?? args.renderTier) || this.lastPlan?.renderTier || 'cinema_1344'
    const renderTier = tierRaw === 'fast' || tierRaw === 'balanced' || tierRaw === 'hero_1088' ? tierRaw : 'cinema_1344'
    const twoStep = args.two_step_keyframes !== false && args.twoStepKeyframes !== false
    const styleMother = getMvStylePreset(skillKey)
    const dryRun = args.dry_run !== false && args.dryRun !== false

    const plan = activeShots.map((shot) => {
      const compiled = compileMvShotPrompt({ shot, skillKey, renderTier })
      const isHeroCloseup = shot.shotScale === 'CU' || shot.shotScale === 'ECU'
      const dims = resolveMvRenderDimensions(aspectRatio, renderTier, isHeroCloseup)
      const useTwoStep = twoStep && !shot.lipSync
      return {
        shotId: shot.shotId,
        mode: compiled.mode,
        route: compiled.route,
        twoStepKeyframe: useTwoStep,
        keyframeSize: useTwoStep ? `${dims.keyframeWidth}x${dims.keyframeHeight}` : null,
        videoSize: `${dims.width}x${dims.height}`,
        skipRelayVsr: Boolean(isHeroCloseup && styleMother.skipRelayVsrOnCloseup),
        prompt: compiled.prompt,
        keyframePrompt: compiled.keyframePrompt,
        lintErrors: compiled.errors
      }
    })

    const audit = checkStoryboard6Gates(activeShots, { skillKey })
    if (dryRun) {
      return {
        ok: audit.ok,
        action: 'render_mv_shots',
        dry_run: true,
        skillKey,
        aspectRatio,
        renderTier,
        twoStepKeyframes: twoStep,
        recommendedLookId: styleMother.recommendedLookId,
        auditScore: audit.score,
        shots: plan
      }
    }

    return {
      ok: true,
      action: 'render_mv_shots',
      dry_run: false,
      skillKey,
      renderTier,
      twoStepKeyframes: twoStep,
      recommendedLookId: styleMother.recommendedLookId,
      shots: plan,
      note: 'Execute queued two-step renders serially via TelaEngineManager / batch_render_shots to honor single-GPU FIFO mutex.'
    }
  }

  async planStoryboard(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const captionRaw = asString(args.caption_style ?? args.captionStyle)
    const captionStyle: MvCaptionStyle | undefined =
      captionRaw === 'karaoke' || captionRaw === 'handwritten' || captionRaw === 'cinema' ? captionRaw : undefined
    const aspectRaw = asString(args.aspect_ratio ?? args.aspectRatio)
    const aspectRatio: '16:9' | '9:16' = aspectRaw === '9:16' ? '9:16' : '16:9'
    const tierRaw = asString(args.render_tier ?? args.renderTier)
    const renderTier = tierRaw === 'fast' || tierRaw === 'balanced' || tierRaw === 'hero_1088' ? tierRaw : 'cinema_1344'
    const trackMixRaw = asString(args.track_mix ?? args.trackMix)
    const trackMix =
      trackMixRaw === 'narrative_perf' ||
      trackMixRaw === 'cinema_story' ||
      trackMixRaw === 'live_band' ||
      trackMixRaw === 'vertical_viral'
        ? trackMixRaw
        : undefined

    let detectedBeats: number[] | undefined
    let detectedBpm: number | undefined
    const songPath = asString(args.song_path ?? args.songPath)
    if (args.use_real_beats === true && songPath && fs.existsSync(songPath)) {
      const ana = await this.deps.dispatchNativeTool('analyze_media', { path: songPath, beats: true })
      const rawBeats = (ana.data as { beats?: unknown } | undefined)?.beats
      if (Array.isArray(rawBeats)) {
        detectedBeats = rawBeats.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
      }
      const rawBpm = asFiniteNumber((ana.data as { bpm?: unknown } | undefined)?.bpm)
      if (rawBpm && rawBpm >= 40 && rawBpm <= 220) detectedBpm = rawBpm
    }

    const plan = planMvStoryboard({
      title: asString(args.title) || undefined,
      abcScore: asString(args.abc_score ?? args.abcScore) || undefined,
      lyrics: asString(args.lyrics) || undefined,
      bpm: detectedBpm ?? asFiniteNumber(args.bpm),
      durationSec: asFiniteNumber(args.duration_sec ?? args.durationSec),
      targetShotCount: asFiniteNumber(args.target_shot_count ?? args.targetShotCount),
      aspectRatio,
      stylePreset: asString(args.style_preset ?? args.stylePreset) || undefined,
      skillKey: asString(args.skill_key ?? args.skillKey) || undefined,
      genreKey: asString(args.genre_key ?? args.genreKey) || undefined,
      trackMix,
      renderTier,
      detectedBeats,
      captionStyle
    })

    this.lastPlan = plan
    this.updatedAt = new Date().toISOString()

    let syncedCount = 0
    if (args.sync_shots === true || args.syncShots === true) {
      for (const shot of plan.shots) {
        const res = await this.deps.dispatchNativeTool('add_shot', {
          title: `${shot.shotId} [${shot.section}] ${shot.shotScale}`,
          duration_sec: shot.durationSec,
          prompt: shot.promptHint,
          dialogue: shot.lyricLine || undefined
        })
        if (res.ok) syncedCount++
      }
    }

    return {
      ok: true,
      action: 'plan_storyboard',
      plan,
      syncedShotCount: syncedCount
    }
  }

  async sliceVocals(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const songPath = asString(args.song_path ?? args.songPath) || this.lastSongPath
    let vocalStemPath = asString(args.vocal_stem_path ?? args.vocalStemPath) || this.lastVocalStemPath
    const outDir = asString(args.out_dir ?? args.outDir) || path.join(path.dirname(songPath || vocalStemPath || process.cwd()), 'mv_vocal_slices')
    const providedShots = normalizeStoryboardInput(args.storyboard)
    const activeShots = providedShots.length > 0 ? providedShots : this.lastPlan?.shots ?? []

    if (!activeShots.length) {
      return {
        ok: false,
        action: 'slice_vocals',
        error: 'No storyboard shots available. Call plan_storyboard first or pass storyboard[].'
      }
    }

    if (args.dry_run === true || args.dryRun === true) {
      const slices = activeShots.filter((s) => s.lipSync).map((s) => ({
        shotId: s.shotId,
        startSec: s.startSec,
        endSec: s.endSec + 0.6
      }))
      return { ok: true, action: 'slice_vocals', dry_run: true, outDir, vocalStemPath: vocalStemPath || null, slices }
    }

    if (!vocalStemPath) {
      if (!songPath) {
        return { ok: false, action: 'slice_vocals', error: 'song_path or vocal_stem_path is required for slice_vocals.' }
      }
      this.lastSongPath = songPath
      const sepRes = await this.deps.musicStudio.separateStemsLocal(songPath, {
        engine: 'bsroformer',
        outputDir: outDir
      })
      if (!sepRes || sepRes.ok === false) {
        return { ok: false, action: 'slice_vocals', error: String(sepRes?.error || 'BS-RoFormer stem separation failed.') }
      }
      const vocalFromList = Array.isArray(sepRes.stems)
        ? sepRes.stems.find((s) => String(s.name).toLowerCase().includes('vocal'))?.path
        : undefined
      vocalStemPath = asString(sepRes.vocalPath ?? vocalFromList)
      if (!vocalStemPath) {
        return { ok: false, action: 'slice_vocals', error: 'Vocal stem file was not returned by BS-RoFormer separator.' }
      }
    }

    this.lastVocalStemPath = vocalStemPath
    fs.mkdirSync(outDir, { recursive: true })

    const lipShots = activeShots.filter((s) => s.lipSync)
    const sliceItems = await this.deps.musicStudio.sliceVocalsForShots(
      vocalStemPath,
      lipShots.map((s) => ({
        shotId: s.shotId,
        startSec: s.startSec,
        endSec: s.endSec + 0.6,
        label: s.section
      })),
      outDir
    )

    const slices: MvVocalSliceSpec[] = lipShots.map((s, idx) => {
      const match = sliceItems[idx]
      return {
        shotId: s.shotId,
        shotIndex: s.shotIndex,
        startSec: s.startSec,
        endSec: s.endSec + 0.6,
        durationSec: Math.max(0.2, s.endSec - s.startSec + 0.6),
        lyricLine: s.lyricLine,
        outputPath: match?.path || undefined
      }
    })

    this.slicedVocalCount = slices.length
    this.updatedAt = new Date().toISOString()

    return {
      ok: true,
      action: 'slice_vocals',
      vocalStemPath,
      outDir,
      slicedCount: slices.length,
      slices
    }
  }

  async assembleBeatCut(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const providedShots = normalizeStoryboardInput(args.storyboard)
    const activeShots = providedShots.length > 0 ? providedShots : this.lastPlan?.shots ?? []
    const clipPaths = normalizeClipPaths(args.clip_paths ?? args.clipPaths)
    const songPath = asString(args.song_path ?? args.songPath) || this.lastSongPath
    const lrcText = asString(args.lrc_text ?? args.lrcText)
    const transitionType = asString(args.transition_type ?? args.transitionType) || 'cut'
    const captionStyle = asString(args.caption_style ?? args.captionStyle) || this.lastPlan?.captionStyle || 'cinema'
    const dryRun = args.dry_run === true || args.dryRun === true

    if (!activeShots.length) {
      return { ok: false, action: 'assemble_beat_cut', error: 'No storyboard shots available for beat-cut assembly.' }
    }
    if (dryRun) {
      return {
        ok: true,
        action: 'assemble_beat_cut',
        dry_run: true,
        shotCount: activeShots.length,
        clipCount: clipPaths.length,
        hasSong: Boolean(songPath),
        captionStyle,
        transitionType
      }
    }

    const importedVideoIds: string[] = []
    for (const cp of clipPaths) {
      const imp = await this.deps.dispatchNativeTool('import_media', { path: cp })
      if (!imp.ok) {
        return { ok: false, action: 'assemble_beat_cut', error: `Failed to import clip: ${cp} (${imp.error || 'unknown'})` }
      }
      const assetId = asString(imp.data?.id ?? imp.data?.asset_id)
      importedVideoIds.push(assetId || cp)
    }

    let placedClips = 0
    for (let i = 0; i < activeShots.length && i < importedVideoIds.length; i++) {
      const shot = activeShots[i]
      const addRes = await this.deps.dispatchNativeTool('add_clip', {
        track: 'V1',
        media: importedVideoIds[i],
        at: shot.startSec,
        duration: shot.durationSec,
        source_in: 0,
        mute_audio: true
      })
      if (addRes.ok) {
        placedClips++
        // Hard-cut cleanly into lip-sync shots to avoid dissolve ghosting over singing faces
        if (transitionType !== 'cut' && i > 0 && !shot.lipSync) {
          await this.deps.dispatchNativeTool('set_transition', {
            at: shot.startSec,
            type: transitionType,
            duration: 0.25
          })
        }
        // v2.7.0: Apply curated 35mm Look matching the active MV style mother
        if (args.apply_film_look !== false && args.applyFilmLook !== false) {
          const styleMother = getMvStylePreset(asString(args.skill_key ?? args.skillKey) || this.lastPlan?.skillKey)
          const placedClipId = asString((addRes.data as { clip_id?: unknown } | undefined)?.clip_id)
          if (placedClipId) {
            await this.deps.dispatchNativeTool('set_grade', {
              clip_id: placedClipId,
              look: styleMother.recommendedLookId
            })
          }
        }
      }
    }

    let songPlaced = false
    if (songPath) {
      this.lastSongPath = songPath
      const sImp = await this.deps.dispatchNativeTool('import_media', { path: songPath })
      if (sImp.ok) {
        const sid = asString(sImp.data?.id ?? sImp.data?.asset_id) || songPath
        const aRes = await this.deps.dispatchNativeTool('add_clip', {
          track: 'A1',
          media: sid,
          at: 0,
          volume: 1.0
        })
        songPlaced = aRes.ok
      }
    }

    const totalDur = activeShots[activeShots.length - 1]?.endSec
    let effectiveLrc = lrcText
    let vadReport: VadAlignReport | undefined
    const vadSnapEnabled = args.vad_snap !== false && args.vadSnap !== false
    const vadAudioCandidate =
      asString(args.vocal_path ?? args.vocalPath) || this.lastVocalStemPath || songPath
    if (vadSnapEnabled && effectiveLrc.trim() && vadAudioCandidate && fs.existsSync(vadAudioCandidate)) {
      try {
        const envRes = await extractAudioRmsEnvelope(vadAudioCandidate, { stepSec: 0.01 })
        const refined = refineEnhancedLrcWithVocalEnvelope(effectiveLrc, envRes.rmsDb, {
          stepSec: envRes.stepSec,
          thresholdDb: asFiniteNumber(args.vad_threshold_db ?? args.vadThresholdDb) ?? -34
        })
        if (refined.report.applied && refined.refinedLrc.trim()) {
          effectiveLrc = refined.refinedLrc
          vadReport = refined.report
        }
      } catch {
        // non-fatal: keep original LRC when audio envelope extraction is unavailable
      }
    }
    const cues = parseEnhancedLrcToCaptionCues(effectiveLrc, activeShots, totalDur)
    let captionCount = 0
    if (cues.length > 0) {
      const isKaraoke = captionStyle === 'karaoke'
      const overrides: Array<{ at: number; text: string }> = []
      for (let i = 0; i < cues.length; i++) {
        const c = cues[i]
        overrides.push({ at: c.start, text: isKaraoke && c.taggedText ? c.taggedText : c.text })
        const nextStart = i + 1 < cues.length ? cues[i + 1].start : undefined
        if (nextStart === undefined || nextStart - c.end > 0.25) {
          overrides.push({ at: c.end, text: ' ' })
        }
      }
      const capArgs: Record<string, unknown> = isKaraoke
        ? {
            overrides,
            replace: true,
            hidden: false,
            position: 0.85,
            size: 56,
            preset: 'cinema_gold',
            motion: 'karaoke_pulse',
            highlight: true,
            highlight_color: '#FFE484',
            text_color: { r: 1.0, g: 1.0, b: 1.0, a: 0.84 },
            outline: true,
            outline_width: 2.2
          }
        : {
            overrides,
            replace: true,
            hidden: false,
            position: 0.84,
            size: 52,
            preset: 'cinema_clean',
            motion: 'fade_up'
          }
      const capRes = await this.deps.dispatchNativeTool('set_captions', capArgs)
      if (capRes.ok) captionCount = cues.length
    }

    this.assembledClipCount = placedClips
    this.updatedAt = new Date().toISOString()

    return {
      ok: true,
      action: 'assemble_beat_cut',
      placedClips,
      songPlaced,
      captionCount,
      transitionType,
      captionStyle,
      ...(vadReport ? { vadReport } : {})
    }
  }

  async runFullMv(args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const planRes = await this.planStoryboard(args)
    if (!planRes.ok) return planRes
    const dryRun = args.dry_run === true || args.dryRun === true
    if (dryRun) {
      return {
        ok: true,
        action: 'run_full_mv',
        dry_run: true,
        steps: ['plan_storyboard', 'slice_vocals', 'assemble_beat_cut'],
        plan: planRes.plan
      }
    }

    const steps: Record<string, unknown> = { plan_storyboard: planRes }
    if (asString(args.song_path ?? args.songPath) || asString(args.vocal_stem_path ?? args.vocalStemPath)) {
      const sliceRes = await this.sliceVocals(args)
      steps.slice_vocals = sliceRes
      if (!sliceRes.ok) {
        return { ok: false, action: 'run_full_mv', error: String(sliceRes.error || 'slice_vocals failed'), steps }
      }
    }

    const clips = normalizeClipPaths(args.clip_paths ?? args.clipPaths)
    if (clips.length > 0) {
      const asmRes = await this.assembleBeatCut(args)
      steps.assemble_beat_cut = asmRes
      if (!asmRes.ok) {
        return { ok: false, action: 'run_full_mv', error: String(asmRes.error || 'assemble_beat_cut failed'), steps }
      }
    }

    return {
      ok: true,
      action: 'run_full_mv',
      dry_run: false,
      steps
    }
  }
}
