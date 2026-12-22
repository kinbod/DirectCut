// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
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

const {
  MV_STYLE_MOTHER_PRESETS,
  MV_GENRE_MAPPINGS,
  MV_TRACK_MIX_SPECS,
  MV_ASSET_CARD_RULES,
  MV_GATE01_ROUTE_SPECS,
  MV_NATURAL_BRIDGE_LOCKS,
  getMvStylePreset,
  matchMvGenreByHint,
  selectMvRenderRoute,
  resolveMvRenderDimensions,
  mergeExternalMvSkills
} = await import('../../shared/mvSkillsCatalog')

const {
  compileMvShotPrompt,
  checkStoryboard6Gates,
  lintMvPromptText,
  validateH3RouteCompatibility,
  snapH3Frames,
  isValidH3FrameCount
} = await import('../../shared/mvH3PromptCompiler')

const { MusicStudioManager } = await import('../musicStudioManager')

describe('DirectCut v2.7.0 agy-mv-studio Skills Catalog', () => {
  it('bundles all 14 style mothers, 17 genres, 4 track mixes, 4 asset cards, and 5 bridge locks', () => {
    assert.equal(MV_STYLE_MOTHER_PRESETS.length, 14)
    assert.equal(MV_GENRE_MAPPINGS.length, 17)
    assert.equal(MV_TRACK_MIX_SPECS.length, 4)
    assert.equal(MV_ASSET_CARD_RULES.length, 4)
    assert.equal(MV_GATE01_ROUTE_SPECS.length, 7)
    assert.equal(MV_NATURAL_BRIDGE_LOCKS.length, 5)

    const validLooks = new Set([
      'Warm film', 'Golden hour', 'Film print', 'Teal and orange', 'Pastel', 'Bleach bypass',
      'Mono', 'Cool night', 'Classic Chrome', 'Portra 400', 'Velvia 50', 'Ricoh GR',
      'Kodak Gold 200', 'CineStill 800T', 'Fuji Eterna', 'Kodak 2383', 'Kodak Vision3 500T',
      'Agfa Vista 400', 'Ilford HP5', 'Tri-X 400', 'Fujicolor Pro 400H', 'Cyberpunk Neon',
      'Tokyo Night', 'Nordic Frost', 'Desert Dune', 'Emerald Forest', 'Sunset Amber',
      'Vintage 70s', 'Moody Matte'
    ])
    for (const p of MV_STYLE_MOTHER_PRESETS) {
      assert.equal(p.paletteHex.length, 4)
      assert.ok(validLooks.has(p.recommendedLookId), `Unknown DirectCut look id: ${p.recommendedLookId}`)
    }
    assert.equal(getMvStylePreset('guofeng').recommendedLookId, 'Warm film')
    assert.equal(getMvStylePreset('lofi_vlog').recommendedLookId, 'Portra 400')
    assert.equal(matchMvGenreByHint('海盐晨光 coastal acoustic pop', 108).genreKey, 'coastal_pop')
    assert.equal(matchMvGenreByHint('guzheng ballad', 76).skillKey, 'guofeng')
  })

  it('routes shots via GATE-01 and resolves 1344x768 / 1920x1088 / 9:16 dimensions', () => {
    assert.equal(
      selectMvRenderRoute({ skillKey: 'lofi_vlog', lipSync: true, durationSec: 3.5, shotScale: 'CU', renderTier: 'cinema_1344' }),
      'fasth3_pika045_10step'
    )
    assert.equal(
      selectMvRenderRoute({ skillKey: 'paper_collage_l2va', lipSync: false, durationSec: 4.0 }),
      'l2va_turbo8'
    )
    assert.equal(
      selectMvRenderRoute({ skillKey: 'lofi_vlog', lipSync: false, durationSec: 5.2, renderTier: 'balanced' }),
      'turbo8'
    )
    const d16 = resolveMvRenderDimensions('16:9', 'cinema_1344', false)
    assert.equal(d16.width, 1344)
    assert.equal(d16.height, 768)
    const dHero = resolveMvRenderDimensions('16:9', 'hero_1088', true)
    assert.equal(dHero.width, 1920)
    assert.equal(dHero.height, 1088)
    const d9 = resolveMvRenderDimensions('9:16', 'cinema_1344', false)
    assert.equal(d9.width, 768)
    assert.equal(d9.height, 1344)
    assert.equal(d9.keyframeWidth, 1536)
    assert.equal(d9.keyframeHeight, 2688)

    const merged = mergeExternalMvSkills([{ skillKey: 'custom_neon', nameZh: '自定义霓虹', paletteHex: ['#111111', '#222222', '#333333', '#444444'] }])
    assert.equal(merged.length, 15)
  })
})

describe('DirectCut v2.7.0 H3 Prompt Compiler & 6-Gate Storyboard QC', () => {
  it('compiles 6-section Ref2VA lip-sync prompts with <Audio 1> and <scenetrans>', () => {
    const out = compileMvShotPrompt({
      shot: {
        shotIndex: 4,
        shotId: 'MV_04',
        section: 'chorus',
        startSec: 12.0,
        endSec: 16.0,
        durationSec: 4.0,
        bars: 2,
        energy: 0.9,
        shotScale: 'CU',
        cameraMove: 'gentle push-in',
        lipSync: true,
        lyricLine: '晨光落在白色窗台边',
        promptHint: 'sunlit seaside balcony'
      },
      skillKey: 'lofi_vlog',
      sceneTransOut: true,
      renderTier: 'cinema_1344'
    })
    assert.equal(out.mode, 'ref2va')
    assert.equal(out.route, 'fasth3_pika045_10step')
    assert.equal(out.errors.length, 0)
    assert.ok(out.prompt.includes('subject_definitions:'))
    assert.ok(out.prompt.includes('<Audio 1>: fully_copy'))
    assert.ok(out.prompt.includes('<scenetrans>'))
    assert.ok(out.prompt.includes('non_diegetic_music: N/A'))
    assert.ok(isValidH3FrameCount(snapH3Frames(4.0, 24)))
  })

  it('blocks toxic buzzwords, legacy pi-H3 1.0, and Flex 0.45 on non-distilled bases', () => {
    const badLint = lintMvPromptText('same as above, dramatic teal and orange, perspiration sheen, pih3_4step, 8k', 'i2va')
    assert.ok(badLint.errors.length >= 4)
    assert.ok(badLint.warnings.some((w) => w.includes('8k')))

    const routeErrs = validateH3RouteCompatibility({
      checkpoint: 'minimax_h3_ref2va_pruned_int8.safetensors',
      lora: 'pika_h3_flex_ref2va_v1_bf16.safetensors:0.45'
    })
    assert.equal(routeErrs.length, 1)
    assert.ok(validateH3RouteCompatibility({ route: 'pih3_4step' }).length === 1)
  })

  it('audits storyboard with 6-gate checks and catches frame/continuity/safety violations', () => {
    const good = checkStoryboard6Gates([
      { shotIndex: 1, shotId: 'S1', section: 'intro', startSec: 0, endSec: 3.0, durationSec: 3.0, bars: 2, energy: 0.5, shotScale: 'WS', cameraMove: 'slow push', lipSync: false, lyricLine: '', promptHint: 'empty sunny boardwalk' },
      { shotIndex: 2, shotId: 'S2', section: 'verse', startSec: 3.0, endSec: 6.0, durationSec: 3.0, bars: 2, energy: 0.72, shotScale: 'MS', cameraMove: 'dolly side', lipSync: false, lyricLine: '', promptHint: 'coastal window reading book' },
      { shotIndex: 3, shotId: 'S3', section: 'chorus', startSec: 6.0, endSec: 8.5, durationSec: 2.5, bars: 1, energy: 0.92, shotScale: 'CU', cameraMove: 'orbit', lipSync: true, lyricLine: 'hi', promptHint: 'terrace singing warmly' }
    ])
    assert.equal(good.ok, true)
    assert.equal(good.errorCount, 0)

    const bad = checkStoryboard6Gates([
      { shotIndex: 1, shotId: 'S1', section: 'intro', startSec: 0, endSec: 18.0, durationSec: 18.0, bars: 8, energy: 0.4, shotScale: 'WS', cameraMove: 'static', lipSync: false, lyricLine: '', promptHint: 'same as above' },
      { shotIndex: 2, shotId: 'S2', section: 'chorus', startSec: 19.5, endSec: 20.5, durationSec: 1.0, bars: 1, energy: 0.9, shotScale: 'WS', cameraMove: 'cut', lipSync: true, lyricLine: 'hi', promptHint: 'fine' }
    ])
    assert.equal(bad.ok, false)
    assert.ok(bad.errorCount >= 3)
  })
})

describe('DirectCut v2.7.0 MusicStudioManager YuE2 contract guard', () => {
  it('normalizes accidental native/yue2-cpp to local YuE2 source without silent fallback', () => {
    const mgr = new MusicStudioManager({ env: { DIRECTCUT_YUE2_CONFIG_PATH: 'none', DIRECTCUT_TELA_CONFIG_PATH: 'none' } })
    const norm = (mgr as unknown as { normalizeMusicSource: (r: Record<string, unknown>) => Record<string, unknown> }).normalizeMusicSource({
      kind: 'native',
      engine: 'yue2-cpp',
      model: 'local'
    })
    assert.deepEqual(norm, { kind: 'local' })
  })
})
