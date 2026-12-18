// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { DIRECTOR_PRESET_CARDS, DIRECTOR_PRESET_TABS, appendPresetSnippet } from '../../../shared/directorPresets.ts'
import { detectAgentHosts, setupAgentHost } from '../../../../../../scripts/setup-mcp.mjs'
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_RESOLUTION_TIERS,
  STAGE3D_PRESET_SUMMARIES,
  STUDIO_TEMPLATES,
  VIDEO_ASPECT_RATIOS,
  VIDEO_RESOLUTION_TIERS,
  alignDim32,
  alignH3Frames,
  buildAgentMcpConfigs,
  buildMediaUrl,
  detectPromptWarnings,
  framesFromDurationSec,
  isVideoPath,
  resolveImageDimensions,
  resolveVideoDimensions
} from '../../../shared/studioTypes.ts'
import {
  ASSET_DRAG_MIME,
  STAGE_DEFS,
  getStageDef,
  stageOfMode
} from '../shell/stages.ts'
import {
  ACTOR_POSE_OPTIONS,
  STAGE3D_LIGHTING_PRESETS,
  STAGE3D_PRESETS,
  applyCameraFramingPreset,
  compileStage3DToH3Prompt,
  computeOrbitEye,
  createPresetSceneState,
  lensMmToFovDeg,
  makeCameraBasis,
  parseGlbArrayBuffer,
  pickStage3DEntity,
  projectPointToScreen,
  renderStage3DCanvas,
  screenToGroundPlane
} from '../components/stage3dEngine.ts'

describe('DirectStudio Renderer Helpers', () => {
  it('aligns H3 frame counts to 17k+5 grid within [5, 362]', () => {
    assert.equal(alignH3Frames(49), 56)
    assert.equal(alignH3Frames(56), 56)
    assert.equal(alignH3Frames(90), 90)
    assert.equal(alignH3Frames(500), 362)
    assert.equal(alignH3Frames(1), 5)
  })

  it('aligns dimensions to positive multiples of 32', () => {
    assert.equal(alignDim32(480), 480)
    assert.equal(alignDim32(272), 288)
    assert.equal(alignDim32(1080), 1088)
    assert.equal(alignDim32(544), 544)
  })

  it('detects CFG=1.0 negative phrases only on video modes', () => {
    const bad = detectPromptWarnings('A quiet room with no music and no crying.', 'fl2va')
    assert.equal(bad.length, 2)
    const okImg = detectPromptWarnings('Poster with no text clutter', 'image')
    assert.equal(okImg.length, 0)
    const okVid = detectPromptWarnings('Warm morning sunlight on smiling woman turning softly.', 'i2va')
    assert.equal(okVid.length, 0)
  })

  it('builds safe studio-media URLs and MCP client configs', () => {
    const url = buildMediaUrl('E:\\中文目录\\test shot.mp4')
    assert.match(url, /^studio-media:\/\/local\?path=/)
    assert.equal(isVideoPath('clip.mp4'), true)
    assert.equal(isVideoPath('frame.png'), false)

    const cfgs = buildAgentMcpConfigs('http://127.0.0.1:47921/mcp', 'directstudio-cli.exe')
    const values = Object.values(cfgs)
    assert.equal(values.length, 2)
    assert.ok(values[0].includes('47921/mcp'))
    assert.ok(values[1].includes('--mcp'))
  })

  it('resolves 32px-aligned image dimensions across all resolution tiers and aspect ratios', () => {
    assert.deepEqual(resolveImageDimensions('2k', '16:9'), { width: 2048, height: 1152 })
    assert.deepEqual(resolveImageDimensions('1k', '9:16'), { width: 768, height: 1344 })
    assert.deepEqual(resolveImageDimensions('1.5k', '3:4'), { width: 1152, height: 1536 })
    assert.deepEqual(resolveImageDimensions('720p', '21:9'), { width: 1152, height: 512 })
    for (const tier of IMAGE_RESOLUTION_TIERS) {
      for (const ratio of IMAGE_ASPECT_RATIOS) {
        const d = resolveImageDimensions(tier.id, ratio.id)
        assert.equal(d.width % 32, 0)
        assert.equal(d.height % 32, 0)
      }
    }
  })

  it('resolves 32px-aligned video dimensions and duration-to-frame mappings', () => {
    assert.equal(framesFromDurationSec(2, 24), 56)
    assert.equal(framesFromDurationSec(3, 24), 73)
    assert.equal(framesFromDurationSec(5, 24), 124)
    assert.equal(framesFromDurationSec(8, 24), 192)
    assert.equal(framesFromDurationSec(10, 24), 243)
    assert.equal(framesFromDurationSec(15, 24), 362)

    assert.deepEqual(resolveVideoDimensions('480p', '9:16'), { width: 480, height: 832 })
    assert.deepEqual(resolveVideoDimensions('544p', '21:9'), { width: 1120, height: 480 })
    assert.deepEqual(resolveVideoDimensions('768p', '4:3'), { width: 1152, height: 864 })
    assert.deepEqual(resolveVideoDimensions('1080p', '16:9'), { width: 1920, height: 1088 })
    for (const tier of VIDEO_RESOLUTION_TIERS) {
      for (const ratio of VIDEO_ASPECT_RATIOS) {
        const d = resolveVideoDimensions(tier.id, ratio.id)
        assert.equal(d.width % 32, 0)
        assert.equal(d.height % 32, 0)
      }
    }
  })

  it('validates 6-dimension director presets have zero forbidden terms or H3 poison words', () => {
    assert.equal(DIRECTOR_PRESET_TABS.length, 6)
    assert.equal(DIRECTOR_PRESET_CARDS.length, 24)
    const forbidden = /(seedream|dreamina|jimeng|即梦|no music|no background music|without music|dewy|glossy|perspiration sheen|dramatic teal and orange)/i
    for (const c of DIRECTOR_PRESET_CARDS) {
      assert.ok(c.promptSnippet.trim().length > 20, `Preset ${c.id} snippet too short`)
      assert.equal(forbidden.test(c.promptSnippet), false, `Forbidden term in ${c.id}`)
      assert.equal(forbidden.test(c.description), false, `Forbidden term in ${c.id} desc`)
    }
    const once = appendPresetSnippet('Warm morning room', DIRECTOR_PRESET_CARDS[0].promptSnippet)
    const twice = appendPresetSnippet(once, DIRECTOR_PRESET_CARDS[0].promptSnippet)
    assert.equal(once, twice)
  })

  it('safely configures and uninstalls DirectStudio MCP entries in JSON and Codex TOML without clobbering existing servers', () => {
    const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'directstudio_mcp_setup_'))
    try {
      const jsonCfg = path.join(tmpRoot, 'claude.json')
      writeFileSync(jsonCfg, JSON.stringify({ mcpServers: { existing_tool: { command: 'foo' } }, theme: 'dark' }, null, 2))
      setupAgentHost('claude', { configFile: jsonCfg, transport: 'http', endpoint: 'http://127.0.0.1:47921/mcp' })
      const parsedAfterAdd = JSON.parse(readFileSync(jsonCfg, 'utf-8'))
      assert.deepEqual(parsedAfterAdd.mcpServers.existing_tool, { command: 'foo' })
      assert.equal(parsedAfterAdd.theme, 'dark')
      assert.deepEqual(parsedAfterAdd.mcpServers.directstudio, { url: 'http://127.0.0.1:47921/mcp' })

      setupAgentHost('claude', { configFile: jsonCfg, uninstall: true })
      const parsedAfterDel = JSON.parse(readFileSync(jsonCfg, 'utf-8'))
      assert.deepEqual(parsedAfterDel.mcpServers.existing_tool, { command: 'foo' })
      assert.equal(parsedAfterDel.mcpServers.directstudio, undefined)

      const tomlCfg = path.join(tmpRoot, 'codex_config.toml')
      writeFileSync(tomlCfg, 'model = "gpt-5"\n\n[mcp_servers.other]\ncommand = "bar"\n')
      setupAgentHost('codex', { configFile: tomlCfg, transport: 'stdio', cliExe: 'C:\\DirectStudio\\directstudio-cli.exe' })
      const tomlAdd = readFileSync(tomlCfg, 'utf-8')
      assert.ok(tomlAdd.includes('model = "gpt-5"'))
      assert.ok(tomlAdd.includes('[mcp_servers.other]'))
      assert.ok(tomlAdd.includes('[mcp_servers.directstudio]'))
      assert.ok(tomlAdd.includes('args = ["--mcp"]'))

      setupAgentHost('codex', { configFile: tomlCfg, uninstall: true })
      const tomlDel = readFileSync(tomlCfg, 'utf-8')
      assert.ok(tomlDel.includes('[mcp_servers.other]'))
      assert.equal(tomlDel.includes('[mcp_servers.directstudio]'), false)

      const hosts = detectAgentHosts({ homeDir: tmpRoot, appDataDir: tmpRoot })
      assert.equal(hosts.length, 12)
      assert.ok(hosts.some((h) => h.host === 'dsh'))
      assert.ok(hosts.some((h) => h.host === 'workbuddy'))

      const dshCfg = path.join(tmpRoot, 'dsh_mcp.json')
      const resDsh = setupAgentHost('dsh', { configFile: dshCfg, transport: 'http', homeDir: tmpRoot, installSkills: true })
      assert.equal(resDsh.ok, true)
      assert.equal(resDsh.skillsInstalled, true)
      assert.ok(JSON.parse(readFileSync(dshCfg, 'utf-8')).mcpServers.directstudio.url.includes('47921'))
    } finally {
      rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it('validates 18 built-in studio templates metadata, IDs, and compliance', () => {
    assert.equal(STUDIO_TEMPLATES.length, 18)
    const expectedIds = [
      'tpl_short_drama_9x16',
      'tpl_comic_16x9',
      'tpl_mv_stage',
      'tpl_product_tvc',
      'tpl_motion2va_dance',
      'tpl_ab_compare',
      'tpl_period_romance_9x16',
      'tpl_scifi_noir_16x9',
      'tpl_folklore_ink_16x9',
      'tpl_kpop_multicam_16x9',
      'tpl_pet_ip_comedy_9x16',
      'tpl_action_camera_tvc_16x9',
      'tpl_talking_head_ugc_9x16',
      'tpl_viggle_character_swap_9x16',
      'tpl_stage3d_blocking_16x9',
      'tpl_multi_ep_trailer_9x16',
      'tpl_viggle_scene_edit_16x9',
      'tpl_pih3_768_to_1080_fast'
    ]
    const seenIds = new Set(STUDIO_TEMPLATES.map((t) => t.id))
    assert.equal(seenIds.size, 18)
    for (const id of expectedIds) {
      assert.ok(seenIds.has(id), `Missing template id: ${id}`)
    }
    const bannedBrand = /(seedream|dreamina|jimeng|即梦)/i
    for (const t of STUDIO_TEMPLATES) {
      assert.equal(t.builtin, true, `Template ${t.id} should be builtin`)
      assert.ok(t.author && t.author.length > 0, `Template ${t.id} missing author`)
      assert.ok(t.badge && t.badge.length > 0, `Template ${t.id} missing badge`)
      assert.ok(t.posterGradient && t.posterGradient.includes('linear-gradient'), `Template ${t.id} missing posterGradient`)
      assert.ok(t.posterAccent && t.posterAccent.startsWith('#'), `Template ${t.id} missing posterAccent`)
      assert.ok(t.posterTag && t.posterTag.length > 0, `Template ${t.id} missing posterTag`)
      assert.ok(t.estTimeHint && t.estTimeHint.length > 0, `Template ${t.id} missing estTimeHint`)
      assert.ok(Array.isArray(t.workflowHighlights) && t.workflowHighlights.length >= 2, `Template ${t.id} missing highlights`)
      assert.ok(t.samplePremise && t.samplePremise.length > 5, `Template ${t.id} missing samplePremise`)
      assert.ok(t.shotCount >= 2, `Template ${t.id} shotCount < 2`)
      assert.equal(bannedBrand.test(`${t.name} ${t.description} ${t.samplePremise} ${t.tags.join(' ')} ${t.workflowHighlights.join(' ')}`), false)
    }
  })

  it('validates Stage 3D presets, lens math, framing presets, ray picking, and H3 prompt compiler', () => {
    assert.equal(STAGE3D_PRESET_SUMMARIES.length, 6)
    assert.equal(STAGE3D_PRESETS.length, 6)
    assert.equal(STAGE3D_LIGHTING_PRESETS.length, 5)
    assert.ok(ACTOR_POSE_OPTIONS.length >= 7)

    assert.ok(lensMmToFovDeg(24) > lensMmToFovDeg(35))
    assert.ok(lensMmToFovDeg(35) > lensMmToFovDeg(50))
    assert.ok(lensMmToFovDeg(50) > lensMmToFovDeg(85))

    const bannedTerms = /(seedream|dreamina|jimeng|即梦|no music|no background music|without music)/i
    for (const p of STAGE3D_PRESET_SUMMARIES) {
      const scene = createPresetSceneState(p.id as typeof STAGE3D_PRESETS[number]['id'])
      assert.equal(scene.presetId, p.id)
      assert.ok(scene.actors.length >= 1)
      assert.ok(scene.props.length >= 4)
      assert.ok(scene.cameras.length >= 2)
      assert.ok(scene.activeCameraId.length > 0)

      const prompt = compileStage3DToH3Prompt(scene)
      assert.ok(prompt.length > 60, `Compiled prompt too short for ${p.id}`)
      assert.ok(prompt.includes('mm cinema lens'))
      assert.equal(bannedTerms.test(prompt), false, `Forbidden term in Stage3D prompt for ${p.id}`)
      assert.equal(detectPromptWarnings(prompt, 'fl2va').length, 0, `Prompt lint failed for ${p.id}`)
    }

    const alley = createPresetSceneState('cyber_alley')
    for (const framing of ['wide', 'mcu', 'low_angle', 'ots_a', 'ots_b'] as const) {
      const cam = applyCameraFramingPreset(alley, framing)
      assert.ok(cam && cam.shotType === framing)
      assert.ok(cam.lensMm >= 24 && cam.lensMm <= 85)
      assert.ok(cam.fov > 10 && cam.fov < 90)
    }

    const eye = computeOrbitEye({ yaw: 0.48, pitch: 0.34, distance: 10.2, target: [0, 1.0, -0.4] })
    const basis = makeCameraBasis(eye, [0, 1.0, -0.4], 35, 800, 500)
    const proj = projectPointToScreen([alley.actors[0].position[0], 1.05, alley.actors[0].position[2]], basis)
    assert.equal(proj.visible, true)
    const hit = pickStage3DEntity(proj.x, proj.y, alley, basis)
    assert.equal(hit?.kind, 'actor')
    const groundPt = screenToGroundPlane(400, 320, basis, 0)
    assert.ok(groundPt && Math.abs(groundPt[1]) < 1e-6)

    // Verify software rasterizer executes cleanly on a headless mock canvas context
    let fillCount = 0
    let strokeCount = 0
    const mockGrad = { addColorStop: () => {} }
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'center',
      createLinearGradient: () => mockGrad,
      fillRect: () => { fillCount++ },
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      fill: () => { fillCount++ },
      stroke: () => { strokeCount++ },
      arc: () => {},
      measureText: (txt: string) => ({ width: txt.length * 6 }),
      fillText: () => {}
    }
    const mockCanvas = {
      width: 640,
      height: 360,
      getContext: () => mockCtx
    } as unknown as HTMLCanvasElement
    renderStage3DCanvas(mockCanvas, alley, { showFloorGrid: true, showCameras: true, showActorWidgets: true })
    assert.ok(fillCount > 20, `Expected >20 fill ops in software 3D rasterizer, got ${fillCount}`)
    assert.ok(strokeCount > 20, `Expected >20 stroke ops in software 3D rasterizer, got ${strokeCount}`)
  })

  it('parses binary glTF 2.0 (.glb) meshes and soft-rasterizes mounted GLB placements', () => {
    // Build a minimal valid glTF 2.0 .glb buffer with 1 triangle (3 float32 positions + 3 uint16 indices)
    const binBuf = Buffer.alloc(44) // 3*3*4 = 36 bytes positions + 3*2 = 6 bytes indices + 2 bytes padding
    const posCoords = [0, 0, 0, 1, 0, 0, 0.5, 1.2, 0]
    for (let i = 0; i < posCoords.length; i++) binBuf.writeFloatLE(posCoords[i], i * 4)
    binBuf.writeUInt16LE(0, 36)
    binBuf.writeUInt16LE(1, 38)
    binBuf.writeUInt16LE(2, 40)

    const gltfObj = {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, translation: [0, 0.5, 0] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, mode: 4 }] }],
      materials: [{ pbrMetallicRoughness: { baseColorFactor: [1.0, 0.5, 0.25, 1.0] } }],
      buffers: [{ byteLength: binBuf.length }],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: 36 },
        { buffer: 0, byteOffset: 36, byteLength: 6 }
      ],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
        { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' }
      ]
    }
    const rawJson = Buffer.from(JSON.stringify(gltfObj), 'utf8')
    const jsonPad = (4 - (rawJson.length % 4)) % 4
    const jsonChunk = Buffer.concat([rawJson, Buffer.alloc(jsonPad, 0x20)])

    const totalLen = 12 + 8 + jsonChunk.length + 8 + binBuf.length
    const glb = Buffer.alloc(totalLen)
    glb.writeUInt32LE(0x46546c67, 0) // 'glTF'
    glb.writeUInt32LE(2, 4)
    glb.writeUInt32LE(totalLen, 8)
    glb.writeUInt32LE(jsonChunk.length, 12)
    glb.writeUInt32LE(0x4e4f534a, 16) // 'JSON'
    jsonChunk.copy(glb, 20)
    const binHdrOff = 20 + jsonChunk.length
    glb.writeUInt32LE(binBuf.length, binHdrOff)
    glb.writeUInt32LE(0x004e4942, binHdrOff + 4) // 'BIN\0'
    binBuf.copy(glb, binHdrOff + 8)

    const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength)
    const parsed = parseGlbArrayBuffer(ab)
    assert.equal(parsed.triangleCount, 1)
    assert.equal(parsed.vertexCount, 3)
    assert.equal(parsed.triangles.length, 1)
    assert.deepEqual(parsed.triangles[0].color, [255, 128, 64])
    assert.equal(parsed.boundsMin[1], 0)

    assert.throws(() => parseGlbArrayBuffer(new ArrayBuffer(4)), /无效 GLB/)

    const scene = createPresetSceneState('studio_portrait')
    let fills = 0
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'center',
      createLinearGradient: () => ({ addColorStop: () => {} }),
      fillRect: () => { fills++ },
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      fill: () => { fills++ },
      stroke: () => {},
      arc: () => {},
      measureText: (txt: string) => ({ width: txt.length * 6 }),
      fillText: () => {}
    }
    const mockCanvas = { width: 640, height: 360, getContext: () => mockCtx } as unknown as HTMLCanvasElement
    renderStage3DCanvas(mockCanvas, scene, {
      glbModels: [{ id: 'g1', name: 'TestGlb', mesh: parsed, position: [0, 0, 0], rotationY: 0, scale: 1 }]
    })
    assert.ok(fills > 15)
  })

  it('validates Round-3 5-stage shell definitions, shortcuts 1-5, and 10-mode mappings', () => {
    assert.equal(ASSET_DRAG_MIME, 'application/x-directstudio-asset')
    assert.equal(STAGE_DEFS.length, 5)
    assert.deepEqual(STAGE_DEFS.map((s) => s.id), ['start', 'assets', 'compose', 'produce', 'deliver'])
    assert.deepEqual(STAGE_DEFS.map((s) => s.shortcut), ['1', '2', '3', '4', '5'])

    const allModes = STAGE_DEFS.flatMap((s) => s.subModes.map((m) => m.mode))
    assert.equal(allModes.length, 10)
    assert.equal(new Set(allModes).size, 10)

    const expectedStageByMode: Array<[Parameters<typeof stageOfMode>[0], string]> = [
      ['home', 'start'],
      ['adapt', 'start'],
      ['assets', 'assets'],
      ['image', 'assets'],
      ['upscale', 'assets'],
      ['canvas', 'compose'],
      ['director3d', 'compose'],
      ['interactive', 'compose'],
      ['video', 'produce'],
      ['export', 'deliver']
    ]
    for (const [mode, expectedStage] of expectedStageByMode) {
      assert.equal(stageOfMode(mode), expectedStage)
      const def = getStageDef(stageOfMode(mode))
      assert.ok(def.subModes.some((s) => s.mode === mode && s.testId === `mode-${mode}`))
    }
  })
})
