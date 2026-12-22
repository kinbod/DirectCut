// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { describe, it } from 'node:test'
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

const { EXTRAS_GENRE_PRESETS } = await import('../../shared/extrasPresets')
const {
  compileExtrasPrompt,
  computeGridCellRect,
  computeRef2vaTargetSize,
  listExtrasPresetsSummary,
  sanitizeLifelikeText,
  shuffleExtrasRoster,
  validateCellSelectionForVideo
} = await import('../../shared/extrasStudioEngine')
const {
  cropExtrasSheetCells,
  decodePngRgba,
  downscaleExtrasSheet,
  encodePngRgba,
  patchExtrasSheetCell,
  saveRgbaToPng
} = await import('../extrasImageOps')
const { LOCAL_GPU_HEAVY_TOOLS, shouldAcquireLocalGpuLock } = await import('../gpuSerialMutex')

function makeDistinctGridSheet(width: number, height: number) {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const row = y < height / 2 ? 0 : 1
    for (let x = 0; x < width; x++) {
      const col = Math.min(5, Math.floor((x * 6) / width))
      const cellIdx = row * 6 + col
      const off = (y * width + x) * 4
      data[off] = (cellIdx * 21 + 15) & 0xff
      data[off + 1] = ((11 - cellIdx) * 19 + 30) & 0xff
      data[off + 2] = ((cellIdx * 37 + (x & 15)) & 0xff)
      data[off + 3] = 255
    }
  }
  return { width, height, data }
}

function makeSolidImage(width: number, height: number, r: number, g: number, b: number) {
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
    data[i + 3] = 255
  }
  return { width, height, data }
}

describe('Extras Casting Studio: 28 presets, lifelike compiler, M4 guard & lossless PNG pixel ops', () => {
  it('exposes exactly 28 validated presets across drama(8), commercial(8), lifelike(12) each with 12 roster slots', () => {
    assert.equal(EXTRAS_GENRE_PRESETS.length, 28)
    assert.equal(listExtrasPresetsSummary({ category: 'drama' }).length, 8)
    assert.equal(listExtrasPresetsSummary({ category: 'commercial' }).length, 8)
    assert.equal(listExtrasPresetsSummary({ category: 'lifelike' }).length, 12)
    const ids = new Set(EXTRAS_GENRE_PRESETS.map((p) => p.id))
    assert.equal(ids.size, 28)
    for (const preset of EXTRAS_GENRE_PRESETS) {
      assert.equal(preset.roster.length, 12, `preset ${preset.id} must have 12 slots`)
      assert.ok(preset.pitfallsZh.length >= 1 && preset.pitfallsEn.length >= 1)
    }
  })

  it('sanitizes toxic skin & hype terms and compiles 16MP 2x6 / 1x6+1x6 / single_replace prompts accurately', () => {
    const scrub = sanitizeLifelikeText(
      'Portrait with wind-reddened cheeks, flawless porcelain skin, airbrushed 8K masterpiece and rosy cheeks'
    )
    assert.ok(scrub.sanitizedTerms.includes('wind-reddened cheeks'))
    assert.ok(scrub.sanitizedTerms.includes('rosy cheeks'))
    assert.ok(scrub.sanitizedTerms.includes('flawless porcelain skin'))
    assert.ok(!/wind-reddened|rosy cheeks|porcelain|airbrushed/i.test(scrub.text))

    const c16 = compileExtrasPrompt({
      presetId: 'night_bbq_streetfood',
      layoutMode: 'grid_2x6',
      model: 'h3_image',
      resolution: '16mp',
      hasStyleReference: true
    })
    assert.equal(c16.width, 5472)
    assert.equal(c16.height, 3072)
    assert.equal(c16.cellWidth, 912)
    assert.equal(c16.cellHeight, 1536)
    assert.equal(c16.m4GuardActive, false)
    assert.deepEqual(c16.sanitizedTerms, [])
    assert.ok(c16.prompt.includes('DO NOT copy the reference person'))

    const cAct = compileExtrasPrompt({
      presetId: 'sitcom_comedy_acting',
      layoutMode: 'acting_1x6_1x6',
      model: 'ideogram_4_6',
      resolution: '16mp'
    })
    assert.equal(cAct.m4GuardActive, true)
    assert.equal(cAct.resolution, '2k')
    assert.equal(cAct.width, 2048)
    assert.ok(cAct.warnings.length >= 1)

    const cRep = compileExtrasPrompt({
      presetId: 'urban_family_drama',
      layoutMode: 'single_replace',
      targetCellId: 'R2C3',
      targetCellFraming: 'closeup',
      replaceDescription: '35yo man wearing black leather boots standing on the floor'
    })
    assert.ok(cRep.warnings.some((w) => w.includes('Same-framing guard')))
  })

  it('enforces M4 hard safety guard on acting sheets and 3-slot Ref2VA maximum', () => {
    const blockedMerge = validateCellSelectionForVideo('acting_1x6_1x6', ['R1C1'], {
      mergeVerticalActingColumn: true
    })
    assert.equal(blockedMerge.allowed, false)
    assert.equal(blockedMerge.code, 'M4_VERTICAL_ACTING_PAIR_BLOCKED')

    const blockedPair = validateCellSelectionForVideo('acting_1x6_1x6', ['R1C2', 'R2C2'])
    assert.equal(blockedPair.allowed, false)
    assert.equal(blockedPair.code, 'M4_VERTICAL_ACTING_PAIR_BLOCKED')

    const okActingSingleRow = validateCellSelectionForVideo('acting_1x6_1x6', ['R1C1', 'R1C3', 'R1C5'])
    assert.equal(okActingSingleRow.allowed, true)

    const blockedSlots = validateCellSelectionForVideo('grid_2x6', ['R1C1', 'R1C2', 'R1C3', 'R1C4'])
    assert.equal(blockedSlots.allowed, false)
    assert.equal(blockedSlots.code, 'MAX_REF_SLOTS_EXCEEDED')
  })

  it('computes 16-aligned Ref2VA dimensions and deterministically shuffles rosters', () => {
    const sz = computeRef2vaTargetSize(912, 1536, 1024)
    assert.equal(sz.height, 1024)
    assert.equal(sz.width % 16, 0)
    assert.equal(sz.height % 16, 0)
    assert.ok(sz.width <= 1024 && sz.height <= 1024)

    const s1 = shuffleExtrasRoster('urban_family_drama', 42)
    const s2 = shuffleExtrasRoster('urban_family_drama', 42)
    assert.deepEqual(
      s1.map((x) => x.roleEn),
      s2.map((x) => x.roleEn)
    )
    assert.equal(s1[0].cellId, 'R1C1')
    assert.equal(s1[11].cellId, 'R2C6')
  })

  it('performs bit-exact PNG cell cropping, 4MP downscaling, and feathered patch-grid with PSNR=inf on all 11 untouched cells', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dc-extras-test-'))
    try {
      const sheet = makeDistinctGridSheet(600, 320) // 6 cols x 100px, 2 rows x 160px
      const sheetPath = join(dir, 'master_2x6.png')
      saveRgbaToPng(sheet, sheetPath)

      const decoded = decodePngRgba(encodePngRgba(sheet))
      assert.equal(decoded.width, 600)
      assert.equal(decoded.height, 320)
      assert.deepEqual(decoded.data, sheet.data)

      // 1. Crop two cells + <=1024 Ref2VA copies
      const cropped = await cropExtrasSheetCells({
        sheetPath,
        cells: ['R1C2', 'R2C5'],
        outputDir: dir,
        insetRatio: 0.02,
        generateRef2vaCopy: true
      })
      assert.equal(cropped.items.length, 2)
      assert.equal(cropped.items[0].cellId, 'R1C2')
      assert.equal(cropped.items[0].width, 96)
      assert.equal(cropped.items[0].height, 154)
      assert.ok(cropped.items[0].ref2vaFilePath)

      // 2. Patch ONLY R1C2 with bright magenta candidate and verify ALL OTHER 11 CELLS are 100% bit-exact (maxDiff === 0)
      const candPath = join(dir, 'cand_r1c2.png')
      saveRgbaToPng(makeSolidImage(120, 192, 240, 20, 210), candPath)

      const patched = await patchExtrasSheetCell({
        sheetPath,
        patchImagePath: candPath,
        cellId: 'R1C2',
        outputDir: dir,
        featherPx: 4
      })
      assert.equal(patched.ok, true)
      assert.equal(patched.untouchedCellsLossless, true)

      const patchedImg = decodePngRgba(readFileSync(patched.outputPath))
      const targetRect = computeGridCellRect(600, 320, 1, 2, 0)
      let maxOutsideDiff = 0
      for (let y = 0; y < 320; y++) {
        for (let x = 0; x < 600; x++) {
          const inTarget =
            x >= targetRect.x &&
            x < targetRect.x + targetRect.width &&
            y >= targetRect.y &&
            y < targetRect.y + targetRect.height
          if (inTarget) continue
          const off = (y * 600 + x) * 4
          for (let c = 0; c < 4; c++) {
            const d = Math.abs(patchedImg.data[off + c] - sheet.data[off + c])
            if (d > maxOutsideDiff) maxOutsideDiff = d
          }
        }
      }
      assert.equal(maxOutsideDiff, 0, 'Every pixel outside R1C2 must remain 100% bit-exact (PSNR = inf)')

      // Center of R1C2 must reflect magenta candidate (240, 20, 210)
      const cx = targetRect.x + Math.floor(targetRect.width / 2)
      const cy = targetRect.y + Math.floor(targetRect.height / 2)
      const cOff = (cy * 600 + cx) * 4
      assert.equal(patchedImg.data[cOff], 240)
      assert.equal(patchedImg.data[cOff + 1], 20)
      assert.equal(patchedImg.data[cOff + 2], 210)

      // 3. Downscale master sheet while keeping original intact
      const down = await downscaleExtrasSheet({
        sheetPath,
        outputDir: dir,
        targetWidth: 300,
        targetHeight: 160
      })
      assert.equal(down.width, 300)
      assert.equal(down.height, 160)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('registers manage_extras_studio in LOCAL_GPU_HEAVY_TOOLS and exempts CPU-only actions', () => {
    assert.equal(LOCAL_GPU_HEAVY_TOOLS.has('manage_extras_studio'), true)
    for (const cpuAct of ['status', 'list_presets', 'compile_prompt', 'crop_cells', 'patch_cell', 'downscale_sheet', 'dispatch_to_shot']) {
      assert.equal(shouldAcquireLocalGpuLock('manage_extras_studio', { action: cpuAct }), false)
    }
    assert.equal(shouldAcquireLocalGpuLock('manage_extras_studio', { action: 'generate_sheet' }), true)
  })

  it('ships complete built-in case8/case9 templates and 5 extras casting sample sheets with zero forbidden terms', () => {
    const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..')
    const casesDir = join(repoRoot, 'samples', 'cases')
    const catRaw = readFileSync(join(casesDir, 'catalog.json'), 'utf8')
    assert.ok(!/seedream|jimeng|dreamina|即梦/i.test(catRaw), 'case catalog must not leak internal cloud vendor names')
    const cat = JSON.parse(catRaw) as { cases: Array<{ id: string; thumb: string; template: string }> }
    for (const id of ['case8_extras_lifelike_showcase', 'case9_extras_drama_genres']) {
      const entry = cat.cases.find((c: { id: string }) => c.id === id)
      assert.ok(entry, `missing case entry: ${id}`)
      assert.ok(existsSync(join(casesDir, entry.thumb)), `missing thumb for ${id}`)
      const tplPath = join(casesDir, entry.template)
      assert.ok(existsSync(tplPath), `missing template for ${id}`)
      const tpl = JSON.parse(readFileSync(tplPath, 'utf8'))
      assert.ok(Array.isArray(tpl.project?.assets) && tpl.project.assets.length >= 5)
      assert.ok(Array.isArray(tpl.project?.clips) && tpl.project.clips.length >= 15)
      for (const a of tpl.project.assets) {
        const fname = String(a.path || '').replace('{{CASES_MEDIA}}/', '')
        assert.ok(existsSync(join(casesDir, 'media', fname)), `missing media ${fname}`)
      }
    }

    const extrasCatRaw = readFileSync(join(casesDir, 'extras', 'catalog.json'), 'utf8')
    assert.ok(!/seedream|jimeng|dreamina|即梦/i.test(extrasCatRaw), 'extras catalog must not leak internal cloud vendor names')
    const extrasCat = JSON.parse(extrasCatRaw)
    assert.equal(extrasCat.samples.length, 5)
    for (const s of extrasCat.samples) {
      assert.ok(existsSync(join(casesDir, 'extras', s.file)), `missing sample sheet ${s.file}`)
      if (s.patchCandidateFile) {
        assert.ok(existsSync(join(casesDir, 'extras', s.patchCandidateFile)), `missing patch candidate ${s.patchCandidateFile}`)
      }
    }
  })
})
