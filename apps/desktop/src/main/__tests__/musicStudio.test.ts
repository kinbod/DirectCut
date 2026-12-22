// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.4.0+ YuE2 Studio 音乐工坊核心单元测试。
 *
 * 运行命令：
 *   node --test --experimental-strip-types apps/desktop/src/main/__tests__/musicStudio.test.ts
 */

import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import * as http from 'node:http'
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

const {
  AbcError,
  Frac,
  compareAbc,
  compileEventsToAbc,
  compileMusicStyle,
  containsCjkText,
  inspectAbc,
  instrumentalizeAbc,
  parseAbc,
  parseEnhancedLrcToCaptions,
  stripAbcChords
} = await import('../../shared/yue2AbcEngine')

const { MusicStudioManager, DEFAULT_YUE2_HARMONY, formatYue2ToolError } = await import('../musicStudioManager')
const { LOCAL_GPU_HEAVY_TOOLS, shouldAcquireLocalGpuLock } = await import('../gpuSerialMutex')

function makeNative(
  vocal: string,
  ins: string,
  opts?: { meter?: string; key?: string; bpm?: number; extra?: string }
): string {
  const meter = opts?.meter ?? '4/4'
  const key = opts?.key ?? 'C'
  const bpm = opts?.bpm ?? 96
  const extra = opts?.extra ?? ''
  return (
    `X:1\nT:\nM:${meter}\nL:1/32\nQ:1/4=${bpm}\n` +
    'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"\n' +
    'V: Ins clef=treble name="Ins Melody" snm="Inst."\n' +
    `K:${key}\n% verse\nV: Vocal\n${vocal}\nV: Ins\n${ins}\n${extra}`
  )
}

const EXAMPLE_INS_ABC = `X:1
T:
M:4/4
L:1/32
Q:1/4=96
V: Vocal clef=treble name="Vocal Melody" snm="Vocal"
V: Ins clef=treble name="Ins Melody" snm="Inst."
K:G
% verse
V: Vocal
"G"z32|"D7"z32|"G"z32|"D7"z32|
V: Ins
d8e6d2B8z8|F8F8=F8z8|d8e6d2B8z8|F8F8=F8z8|
% outro
V: Vocal
M:5/8
"Em"z16z4|z4"G"z16|
V: Ins
M:5/8
E8G8B4-|B4G8D8|
`

function makeSandbox(prefix: string): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), `directcut-music-${prefix}-`))
  return {
    dir,
    cleanup: () => {
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

describe('yue2AbcEngine — native two-voice ABC inspection & comparison', () => {
  it('propagates accidentals across octaves within a bar and resets at barline', () => {
    const text = makeNative('"C"^F8f8F8z8|F32|', 'Z2|')
    const score = parseAbc(text)
    assert.deepEqual(
      score.voices.Vocal.notes.map((n) => n.pitch),
      [66, 78, 66, 65]
    )
  })

  it('retains tied accidental across barline without altering later untied note', () => {
    const text = makeNative('^F32-|F8F24|', 'Z2|')
    const notes = parseAbc(text).voices.Vocal.notes
    assert.equal(notes.length, 2)
    assert.equal(notes[0].onset.toString(), '0')
    assert.equal(notes[0].pitch, 66)
    assert.equal(notes[0].duration.toString(), '5')
    assert.equal(notes[1].onset.toString(), '5')
    assert.equal(notes[1].pitch, 65)
    assert.equal(notes[1].duration.toString(), '3')
  })

  it('strips chords while preserving header quotes, melody, and single-voice silence option', () => {
    const text = makeNative('"C"C8D8"G7"E16|', 'G16A16|')
    const stripped = stripAbcChords(text, 'both')
    assert.ok(stripped.includes('name="Vocal Melody"'))
    const after = parseAbc(stripped)
    assert.equal(after.voices.Vocal.chords.length, 0)
    assert.equal(compareAbc(text, stripped).match, true)

    const vocalOnly = stripAbcChords(text, 'Vocal')
    const parsedVo = parseAbc(vocalOnly)
    assert.equal(parsedVo.voices.Ins.notes.length, 0)
    assert.equal(parsedVo.voices.Vocal.chords.length, 0)
    assert.equal(compareAbc(text, vocalOnly, { voices: 'Vocal' }).match, true)
  })

  it('detects rearticulation vs tie and respects allowTempoChange', () => {
    const tied = makeNative('"C"C16-"G"C16|', 'Z|', { bpm: 90 })
    const reattacked = makeNative('"C"C16"G"C16|', 'Z|', { bpm: 90 })
    assert.equal(compareAbc(tied, reattacked).match, false)

    const faster = makeNative('"C"C16-"G"C16|', 'Z|', { bpm: 108 })
    assert.equal(compareAbc(tied, faster, { allowTempoChange: false }).match, false)
    assert.equal(compareAbc(tied, faster, { allowTempoChange: true }).match, true)
  })

  it('rejects invalid native ABC constructs', () => {
    const badCases = [
      makeNative('C10z22|', 'Z|'),
      makeNative('C16-z16|', 'Z|'),
      makeNative('C32-|', 'Z|'),
      makeNative('"Cmaj9"C32|', 'Z|'),
      makeNative('C32|', '"C"Z|'),
      makeNative('C32|', 'Z|', { meter: '4/3' }),
      makeNative('C16|', 'Z|')
    ]
    for (const bad of badCases) {
      assert.throws(() => parseAbc(bad), AbcError)
    }
  })

  it('uses exact BigInt Frac arithmetic with zero float drift', () => {
    const a = Frac.parse('1/3')
    const b = Frac.parse('2/3')
    assert.equal(a.add(b).toString(), '1')
    assert.throws(() => Frac.parse(0.5))
  })
})

describe('yue2AbcEngine — compileEventsToAbc & instrumentalizeAbc', () => {
  it('roundtrips mixed meters, chords, and sections accurately', () => {
    const source = parseAbc(EXAMPLE_INS_ABC)
    const bars = source.voices.Ins.bars.map((b, i) => ({
      meter: `${b.meter[0]}/${b.meter[1]}`,
      ...(i === 0 ? { section: 'verse' as const } : i === 4 ? { section: 'outro' as const } : {})
    }))
    const { abc, check } = compileEventsToAbc({
      bpm: source.bpm,
      key: 'G',
      bars,
      notes: source.voices.Ins.notes.map((n) => [n.onset.toString(), n.duration.toString(), n.pitch]),
      chords: source.voices.Vocal.chords.map((c) => [c.time.toString(), c.symbol])
    })
    const actual = parseAbc(abc)
    assert.equal(actual.voices.Ins.notes.length, 19)
    assert.equal(actual.voices.Ins.time.toString(), '21')
    assert.equal(check.nominal_duration_seconds, 13.125)
    assert.equal(actual.voices.Vocal.notes.length, 0)
    assert.equal(check.event_roundtrip, true)
  })

  it('splits long tied note across meter and key changes and preserves all MIDI pitches', () => {
    const { abc } = compileEventsToAbc({
      bpm: 90,
      key: 'C',
      bars: [{}, { meter: '5/8', key: 'F#' }],
      notes: [[3, '7/2', 66]]
    })
    const score = parseAbc(abc)
    assert.equal(score.voices.Ins.notes[0].duration.toString(), '7/2')
    assert.equal(score.voices.Ins.notes[0].pitch, 66)

    for (const key of ['C', 'Bm', 'Db', 'C#', 'Cb', 'F#m']) {
      const res = compileEventsToAbc({
        bpm: 80,
        key,
        bars: Array.from({ length: 32 }, () => ({})),
        notes: Array.from({ length: 128 }, (_, i) => [i, 1, i] as [number, number, number])
      })
      assert.deepEqual(
        parseAbc(res.abc).voices.Ins.notes.map((n) => n.pitch),
        Array.from({ length: 128 }, (_, i) => i)
      )
    }
  })

  it('rejects invalid event inputs', () => {
    const base = { bpm: 90, key: 'C', bars: [{}], notes: [[0, 4, 60] as [number, number, number]] }
    assert.throws(() => compileEventsToAbc({ ...base, notes: [[0, 5, 60]] }))
    assert.throws(() => compileEventsToAbc({ ...base, notes: [[0, 3, 60], [2, 1, 62]] }))
    assert.throws(() => compileEventsToAbc({ ...base, notes: [[0, '1/3', 60]] }))
    assert.throws(() => compileEventsToAbc({ ...base, notes: [[0.5, 1, 60]] }))
    assert.throws(() => compileEventsToAbc({ ...base, chords: [[0, 'C13']] }))
    assert.throws(() => compileEventsToAbc({ ...base, chords: [[0, 'C'], [0, 'G']] }))
    assert.throws(() => compileEventsToAbc({ ...base, bpm: 0 }))
  })

  it('transfers Vocal melody into Ins with interval subtraction and transfer audit', () => {
    const text = makeNative('z8C16z8|', 'G32|')
    const { abc, transfer } = instrumentalizeAbc(text, { overlap: 'vocal', keepChords: true })
    const out = parseAbc(abc)
    assert.deepEqual(
      out.voices.Ins.notes.map((n) => [n.onset.toString(), n.pitch, n.duration.toString()]),
      [
        ['0', 67, '1'],
        ['1', 60, '2'],
        ['3', 67, '1']
      ]
    )
    assert.deepEqual(transfer.affected_ins_notes[0].retained_segments, [
      ['0', '1'],
      ['3', '1']
    ])
    assert.throws(() => instrumentalizeAbc(makeNative('C32|', 'E32|'), { overlap: 'error' }), /overlap/i)
    assert.throws(() => instrumentalizeAbc(makeNative('C8[K:G]F24|', 'z8[K:G]z24|')), /inline key/i)

    const drop = instrumentalizeAbc(makeNative('"C"C8"G7"D8"Am"E16|', 'Z|'), { keepChords: false })
    assert.equal(parseAbc(drop.abc).voices.Vocal.chords.length, 0)
    assert.equal(drop.transfer.chords, 'removed for melody cover')
  })

  it('inspects already instrumental score cleanly', () => {
    const rep = inspectAbc(EXAMPLE_INS_ABC)
    assert.equal(rep.bpm, 96)
    assert.equal(rep.voices.Ins.sounding_notes, 19)
  })
})

describe('yue2AbcEngine — style compiler, CJK detection & enhanced LRC', () => {
  it('compiles 6-slot style and enforces instrumental double-insurance + ABC section labels', () => {
    const vocalRes = compileMusicStyle({
      language: 'Mandarin',
      genre: '2020s indie piano pop ballad',
      vocal: 'clear emotional female soprano vocal',
      instruments: 'warm upright piano and fingerstyle guitar',
      mood: 'nostalgic bittersweet',
      bpm: 136
    })
    assert.equal(
      vocalRes.style,
      'Mandarin, 2020s indie piano pop ballad, clear emotional female soprano vocal, warm upright piano and fingerstyle guitar, nostalgic bittersweet, 136 BPM'
    )
    assert.equal(vocalRes.instrumental, false)

    const instRes = compileMusicStyle({
      instrumental: true,
      genre: 'cinematic orchestral',
      instruments: 'strings and french horn',
      mood: 'hopeful soaring',
      bpm: 92,
      abc: EXAMPLE_INS_ABC
    })
    assert.ok(instRes.style.startsWith('Instrumental,'))
    assert.ok(instRes.style.includes('no vocals, no singing, no choir, no spoken words.'))
    assert.ok(instRes.emptyLyricsTemplate.includes('[Verse]'))
    assert.ok(instRes.emptyLyricsTemplate.includes('[Outro]'))
  })

  it('detects CJK scripts and parses enhanced word-level LRC into DirectCut captions', () => {
    assert.equal(containsCjkText('风吹过夏夜'), true)
    assert.equal(containsCjkText('さくら'), true)
    assert.equal(containsCjkText('안녕'), true)
    assert.equal(containsCjkText('Neon lights at midnight'), false)

    const lrc = [
      '[ti:Sample]',
      '[ar:Test]',
      '[00:01.00]<00:01.00>风 <00:01.50>吹 <00:02.00>过',
      '[00:03.50]夏夜星光'
    ].join('\n')
    const cues = parseEnhancedLrcToCaptions(lrc)
    assert.equal(cues.length, 2)
    assert.equal(cues[0].text, '风 吹 过')
    assert.equal(cues[0].start, 1)
    assert.ok(cues[0].end >= 3.2 && cues[0].end <= 3.5, `expected natural tail end in [3.2, 3.5], got ${cues[0].end}`)
    assert.equal(cues[0].words?.length, 3)
    assert.equal(cues[1].text, '夏夜星光')
    assert.equal(cues[1].start, 3.5)

    // Interlude gap: natural end must retire before a distant next line
    const gapCues = parseEnhancedLrcToCaptions([
      '[00:10.00]<00:10.00>声<00:10.30>音<00:10.60>落',
      '[00:18.00]<00:18.00>再<00:18.30>起'
    ].join('\n'))
    assert.ok(gapCues[0].end < 14.0, `expected interlude clear before 14s, got ${gapCues[0].end}`)
  })
})

describe('MusicStudioManager & gpuSerialMutex', () => {
  it('performs zero probes when isolated by DIRECTCUT_YUE2_CONFIG_PATH=none or DIRECTCUT_TELA_CONFIG_PATH=none', async () => {
    let fetchCalls = 0
    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1
      throw new Error('fetch must not be called in isolated mode')
    }
    const mgr1 = new MusicStudioManager({
      env: { DIRECTCUT_YUE2_CONFIG_PATH: 'none' },
      fetchFn: mockFetch
    })
    const st1 = await mgr1.getStatus()
    assert.equal(st1.isolated, true)
    assert.equal(st1.configured, false)
    assert.equal(st1.online, false)
    assert.equal(fetchCalls, 0)

    const mgr2 = new MusicStudioManager({
      env: { DIRECTCUT_TELA_CONFIG_PATH: 'none' },
      fetchFn: mockFetch
    })
    const st2 = await mgr2.getStatus()
    assert.equal(st2.isolated, true)
    assert.equal(fetchCalls, 0)
  })

  it('persists yue2 config node into tela.json without erasing existing keys and lists local LoRAs', () => {
    const sb = makeSandbox('cfg-lora')
    try {
      const telaCfgPath = join(sb.dir, 'tela.json')
      writeFileSync(telaCfgPath, JSON.stringify({ activeVersion: 'v0.5.25', customFlag: 42 }, null, 2))
      const yue2Dir = join(sb.dir, 'mock-yue2')
      const loraDir = join(yue2Dir, 'data', 'adapters', 'guofeng-erhu')
      mkdirSync(loraDir, { recursive: true })
      writeFileSync(
        join(loraDir, 'adapter.json'),
        JSON.stringify({ id: 'guofeng-erhu', name: 'Guofeng Erhu', style: 'guofeng', instrumental: true })
      )

      const mgr = new MusicStudioManager({
        env: { DIRECTCUT_TELA_CONFIG_PATH: telaCfgPath }
      })
      mgr.configure({ installDir: yue2Dir, mcpUrl: 'http://127.0.0.1:18791/mcp', autoPauseVram: true })
      const saved = JSON.parse(readFileSync(telaCfgPath, 'utf-8')) as Record<string, unknown>
      assert.equal(saved.activeVersion, 'v0.5.25')
      assert.equal(saved.customFlag, 42)
      assert.deepEqual(saved.yue2, {
        installDir: yue2Dir,
        mcpUrl: 'http://127.0.0.1:18791/mcp',
        autoPauseVram: true
      })

      const loras = mgr.listLocalLoras()
      assert.equal(loras.length, 1)
      assert.equal(loras[0].id, 'guofeng-erhu')
      assert.equal(loras[0].instrumental, true)
    } finally {
      sb.cleanup()
    }
  })

  it('runs createSong (SSE/JSON), auto engine_pause, and forces crisperwhisper-turbo for CJK karaoke alignment', async () => {
    const sb = makeSandbox('mock-mcp')
    const calls: Array<{ name: string; args: Record<string, unknown> }> = []
    let karaokeProvider = 'parakeet-tdt-0.6b-v3'
    const exportedWav = join(sb.dir, 'out.wav')

    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c as Buffer))
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
          id: number
          params: { name: string; arguments: Record<string, unknown> }
        }
        const { name, arguments: args } = body.params
        calls.push({ name, args })

        let payload: Record<string, unknown> = { ok: true }
        if (name === 'studio_status') {
          payload = { ok: true, version: '5.0.0', keep_loaded_free_gb: 11.4, paused: false }
        } else if (name === 'song_create') {
          payload = { job_id: 'job_1', song_id: 'song_1' }
        } else if (name === 'studio_wait') {
          payload = { done: true, status: 'completed', song_id: 'song_1' }
        } else if (name === 'song_export') {
          writeFileSync(exportedWav, Buffer.alloc(64))
          payload = { ok: true, path: exportedWav }
        } else if (name === 'engine_pause') {
          payload = { ok: true, paused: true }
        } else if (name === 'karaoke_settings_get') {
          payload = { provider: karaokeProvider }
        } else if (name === 'karaoke_settings_set') {
          karaokeProvider = String(args.provider || karaokeProvider)
          payload = { provider: karaokeProvider }
        } else if (name === 'karaoke_make') {
          payload = { ok: true, song_id: args.song_id }
        } else if (name === 'library_song_get') {
          payload = {
            song_id: args.song_id,
            enhanced_lrc: '[00:00.50]<00:00.50>你好 <00:01.00>世界\n[00:02.50]晚风轻吹'
          }
        }

        // 模拟 Streamable HTTP SSE 响应格式测试兼容性
        if (name === 'song_create') {
          const sse = `event: message\ndata: ${JSON.stringify({
            jsonrpc: '2.0',
            id: body.id,
            result: { content: [{ type: 'text', text: JSON.stringify(payload) }] }
          })}\n\n`
          res.writeHead(200, { 'Content-Type': 'text/event-stream' })
          res.end(sse)
          return
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: body.id,
            result: { content: [{ type: 'text', text: JSON.stringify(payload) }] }
          })
        )
      })
    })

    await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', () => resolveListen()))
    const addr = server.address() as { port: number }
    const mcpUrl = `http://127.0.0.1:${addr.port}/mcp`

    try {
      const mgr = new MusicStudioManager({
        env: { DIRECTCUT_TELA_CONFIG_PATH: 'none', DIRECTCUT_YUE2_MCP_URL: mcpUrl }
      })
      const songRes = await mgr.createSong({
        title: 'Test BGM',
        instrumental: true,
        styleSpec: { genre: 'ambient piano', instruments: 'soft felt piano', mood: 'calm', bpm: 78 },
        outputDir: sb.dir
      })
      assert.equal(songRes.ok, true)
      assert.equal(songRes.songId, 'song_1')
      assert.equal(songRes.wavPath, exportedWav)
      assert.equal(songRes.autoPausedVram, true)
      assert.equal(songRes.sampleRate, 48000)
      assert.equal(songRes.bitDepth, 16)
      assert.equal(songRes.targetLufs, -14)
      assert.ok(songRes.style.startsWith('Instrumental,'))
      assert.ok(songRes.style.includes('no vocals'))

      const createCall = calls.find((c) => c.name === 'song_create')
      assert.deepEqual(createCall?.args.harmony, DEFAULT_YUE2_HARMONY)
      assert.ok(calls.some((c) => c.name === 'engine_pause'))

      const exportCall = calls.find((c) => c.name === 'song_export')
      assert.equal(exportCall?.args.folder, sb.dir)
      assert.equal(exportCall?.args.sample_rate, 48000)
      assert.equal(exportCall?.args.bit_depth, '16')
      assert.deepEqual(exportCall?.args.loudness, { target_lufs: -14, ceiling_dbtp: -1 })

      // CJK 歌词必须强锁切换 crisperwhisper-turbo
      const karaokeRes = await mgr.alignKaraoke('song_1', '你好世界\n晚风轻吹')
      assert.equal(karaokeRes.ok, true)
      assert.equal(karaokeRes.containsCjk, true)
      assert.equal(karaokeRes.providerSwitched, true)
      assert.equal(karaokeProvider, 'crisperwhisper-turbo')
      assert.equal(karaokeRes.cues.length, 2)
      assert.equal(karaokeRes.cues[0].text, '你好 世界')
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
      sb.cleanup()
    }
  })

  it('registers manage_music_studio in LOCAL_GPU_HEAVY_TOOLS and exempts pure-CPU/read-only actions', () => {
    assert.equal(LOCAL_GPU_HEAVY_TOOLS.has('manage_music_studio'), true)
    const exemptActions = [
      'status',
      'configure',
      'list_loras',
      'compile_style',
      'abc_inspect',
      'abc_compare',
      'abc_strip_chords',
      'abc_compile',
      'abc_instrumentalize',
      'engine_pause',
      'slice_vocals_for_shots',
      'refine_lrc_vad'
    ]
    for (const action of exemptActions) {
      assert.equal(
        shouldAcquireLocalGpuLock('manage_music_studio', { action }),
        false,
        `action ${action} must be exempt from GPU lock`
      )
    }

    const gpuActions = [
      'create_song',
      'split_stems',
      'compose_score',
      'transcribe_score',
      'align_karaoke_to_captions',
      'restore_audio',
      'engine_resume',
      'raw_mcp'
    ]
    for (const action of gpuActions) {
      assert.equal(
        shouldAcquireLocalGpuLock('manage_music_studio', { action }),
        true,
        `action ${action} must acquire GPU lock`
      )
    }

    // v2.4.0+ multi-engine control actions must be exempt from local GPU lock
    for (const action of ['list_music_engines', 'install_music_recipe', 'music_pair_unload']) {
      assert.equal(
        shouldAcquireLocalGpuLock('manage_music_studio', { action }),
        false,
        `action ${action} must be exempt from GPU lock`
      )
    }
  })

  it('orchestrates ACE compose -> score_check/fix -> instrumentalize -> pair_unload -> YuE2 render combo', async () => {
    const sb = makeSandbox('combo-ace-yue2')
    const calls: Array<{ name: string; args: Record<string, unknown> }> = []
    const exportedWav = join(sb.dir, 'combo.wav')
    const validAbc = [
      'X:1',
      'T:',
      'M:4/4',
      'L:1/32',
      'Q:1/4=96',
      'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"',
      'V: Ins clef=treble name="Ins Melody" snm="Inst."',
      'K:C',
      '% verse',
      'V: Vocal',
      '"C"C8D8E8F8|',
      'V: Ins',
      'Z|',
      ''
    ].join('\n')

    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c as Buffer))
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
          id: number
          params: { name: string; arguments: Record<string, unknown> }
        }
        const { name, arguments: args } = body.params
        calls.push({ name, args })
        let payload: Record<string, unknown> = { ok: true }
        if (name === 'studio_status') {
          payload = { ok: true, version: '6.0.0' }
        } else if (name === 'song_create') {
          const isAce = (args.music_source as Record<string, unknown>)?.engine === 'acemusic-cpp'
          payload = isAce
            ? { job_id: 'ace_j1', song_id: 'ace_s1', abc: 'BROKEN_ABC' }
            : { job_id: 'yue_j1', song_id: 'yue_s1' }
        } else if (name === 'studio_wait') {
          payload =
            args.job_id === 'ace_j1'
              ? { done: true, status: 'completed', song_id: 'ace_s1', abc: 'BROKEN_ABC' }
              : { done: true, status: 'completed', song_id: 'yue_s1' }
        } else if (name === 'score_check') {
          payload = { problem: { code: 'header_missing', fixable: true } }
        } else if (name === 'score_fix') {
          payload = { abc: validAbc }
        } else if (name === 'song_export') {
          writeFileSync(exportedWav, Buffer.alloc(64))
          payload = { ok: true, path: exportedWav }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { isError: false, content: [{ type: 'text', text: JSON.stringify(payload) }] } }))
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const addr = server.address() as { port: number }
    const mcpUrl = `http://127.0.0.1:${addr.port}/mcp`

    try {
      const telaCfgPath = join(sb.dir, 'tela.json')
      const mgr = new MusicStudioManager({ env: { DIRECTCUT_TELA_CONFIG_PATH: telaCfgPath } })
      mgr.configure({ mcpUrl, autoPauseVram: true })

      const res = await mgr.createSong({
        title: 'Combo Test',
        enginePreset: 'ace_compose_yue2_render',
        instrumental: true,
        styleSpec: { genre: 'Ambient', instruments: 'piano, strings', mood: 'warm', bpm: 96 },
        outputDir: sb.dir
      })

      assert.equal(res.ok, true)
      assert.equal(res.enginePreset, 'ace_compose_yue2_render')
      assert.deepEqual(res.pipelineStages, ['ace_compose', 'abc_verify', 'pair_unload', 'yue2_render'])
      assert.equal(res.autoUnloadedPair, true)
      assert.equal(res.autoPausedVram, true)
      assert.ok(res.composedAbc?.includes('V: Ins'))

      const names = calls.map((c) => c.name)
      assert.ok(names.includes('score_check'))
      assert.ok(names.includes('score_fix'))
      assert.ok(names.includes('music_pair_unload'))
      assert.ok(names.includes('engine_pause'))

      const fixCall = calls.find((c) => c.name === 'score_fix')
      assert.equal(fixCall?.args.code, 'header_missing')
      const unloadCall = calls.find((c) => c.name === 'music_pair_unload')
      assert.equal((unloadCall?.args.music_source as Record<string, unknown>)?.engine, 'acemusic-cpp')

      const songCalls = calls.filter((c) => c.name === 'song_create')
      assert.equal(songCalls.length, 2)
      assert.equal((songCalls[0].args.music_source as Record<string, unknown>)?.engine, 'acemusic-cpp')
      assert.equal((songCalls[0].args.parameters as Record<string, unknown>)?.generate_score, true)
      assert.equal((songCalls[0].args.parameters as Record<string, unknown>)?.stream, false)
      assert.deepEqual(songCalls[1].args.music_source, { kind: 'local' })
      assert.equal(songCalls[1].args.harmony, undefined)
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
      sb.cleanup()
    }
  })

  it('defaults loop_depth=3 for ace_flash and routes minimax_music3 / acestep_1_5 modes properly', async () => {
    const sb = makeSandbox('multi-preset-route')
    const calls: Array<{ name: string; args: Record<string, unknown> }> = []
    const exportedWav = join(sb.dir, 'out.wav')

    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c as Buffer))
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
          id: number
          params: { name: string; arguments: Record<string, unknown> }
        }
        const { name, arguments: args } = body.params
        calls.push({ name, args })
        let payload: Record<string, unknown> = { ok: true }
        if (name === 'studio_status') payload = { ok: true, version: '6.0.0' }
        else if (name === 'song_create') payload = { job_id: 'j1', song_id: 's1' }
        else if (name === 'studio_wait') payload = { done: true, status: 'completed', song_id: 's1' }
        else if (name === 'song_export') {
          writeFileSync(exportedWav, Buffer.alloc(32))
          payload = { ok: true, path: exportedWav }
        } else if (name === 'ace_plan') {
          payload = { ok: true, plan: 'structured plan' }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { isError: false, content: [{ type: 'text', text: JSON.stringify(payload) }] } }))
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const addr = server.address() as { port: number }
    const mcpUrl = `http://127.0.0.1:${addr.port}/mcp`

    try {
      const mgr = new MusicStudioManager({ env: { DIRECTCUT_TELA_CONFIG_PATH: join(sb.dir, 'tela.json') } })
      mgr.configure({ mcpUrl, autoPauseVram: true })

      const aceRes = await mgr.createSong({
        enginePreset: 'ace_flash',
        style: 'Mandarin, synth pop, female vocal, bright synths, happy, 122 BPM',
        lyrics: '[Chorus]\nHello',
        outputDir: sb.dir
      })
      assert.equal(aceRes.ok, true)
      assert.equal(aceRes.loopDepth, 3)
      const aceCall = calls.find((c) => c.name === 'song_create')
      assert.equal((aceCall?.args.music_source as Record<string, unknown>)?.engine, 'hotstep')
      assert.equal((aceCall?.args.parameters as Record<string, unknown>)?.depth, 3)
      assert.equal(aceRes.autoUnloadedPair, true)

      calls.length = 0
      const mmRes = await mgr.createSong({
        enginePreset: 'minimax_music3',
        style: 'Mandarin, ballad, male vocal, piano, warm, 80 BPM',
        synthBatchSize: 3,
        outputDir: sb.dir
      })
      assert.equal(mmRes.ok, true)
      const mmCall = calls.find((c) => c.name === 'song_create')
      assert.equal((mmCall?.args.music_source as Record<string, unknown>)?.engine, 'minimaxmusic-cpp')
      assert.equal(mmCall?.args.synth_batch_size, 3)

      calls.length = 0
      const planRes = await mgr.createSong({
        enginePreset: 'acestep_1_5',
        acestepMode: 'plan',
        style: 'English, acoustic folk, warm guitar, 90 BPM',
        lyrics: '[Verse]\nSunlit hills'
      })
      assert.equal(planRes.ok, true)
      assert.ok(calls.some((c) => c.name === 'ace_plan'))
      assert.equal(calls.some((c) => c.name === 'song_create'), false)
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
      sb.cleanup()
    }
  })

  it('keeps listMusicEngines zero-probe when isolated and enforces confirmInstall gate', async () => {
    let fetchCalls = 0
    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1
      throw new Error('fetch must not be called')
    }
    const isoMgr = new MusicStudioManager({
      env: { DIRECTCUT_YUE2_CONFIG_PATH: 'none' },
      fetchFn: mockFetch
    })
    const cat = await isoMgr.listMusicEngines()
    assert.equal(cat.isolated, true)
    assert.equal(cat.online, false)
    assert.equal(cat.presets.length, 5)
    assert.equal(fetchCalls, 0)

    const sb = makeSandbox('install-gate')
    let installTriggered = false
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c as Buffer))
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as { id: number; params: { name: string } }
        let payload: Record<string, unknown> = { ok: true }
        if (body.params.name === 'music_recipe_list') {
          payload = {
            profiles: [
              {
                engine: 'acemusic-cpp',
                model: 'acemusic-flash-bf16',
                family: 'ace_music',
                title: 'ACE Music V1 Flash',
                ready: false,
                installable: true,
                missing_bytes: 10685093940,
                abc: true,
                default_for_family: true
              }
            ]
          }
        } else if (body.params.name === 'music_recipe_install') {
          installTriggered = true
          payload = { ok: true, started: true }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { isError: false, content: [{ type: 'text', text: JSON.stringify(payload) }] } }))
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const addr = server.address() as { port: number }
    try {
      const mgr = new MusicStudioManager({ env: { DIRECTCUT_TELA_CONFIG_PATH: join(sb.dir, 'tela.json') } })
      mgr.configure({ mcpUrl: `http://127.0.0.1:${addr.port}/mcp` })

      const gate = await mgr.installMusicRecipe({
        recipeEngine: 'acemusic-cpp',
        recipeModel: 'acemusic-flash-bf16',
        confirmInstall: false
      })
      assert.equal(gate.ok, true)
      assert.equal(gate.status, 'PENDING_USER_CONFIRMATION')
      assert.equal(gate.missingGb, 10.69)
      assert.equal(installTriggered, false)
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
      sb.cleanup()
    }
  })

  it('auto-resumes when studio_status.engine is null and extracts generation_settings.abc via song_job_get', async () => {
    const sb = makeSandbox('v6-real-contract')
    const calls: Array<{ name: string; args: Record<string, unknown> }> = []
    let resumed = false
    const exportedWav = join(sb.dir, 'V6 Real Song.wav')
    const validAbc = [
      'X:1',
      'T:',
      'M:4/4',
      'L:1/16',
      'Q:1/4=110',
      'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"',
      'V: Ins clef=treble name="Ins Melody" snm="Inst."',
      'K:D',
      '% verse',
      'V: Vocal',
      '"D"f4a4"A"e4d4|',
      'V: Ins',
      'Z|',
      ''
    ].join('\n')

    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c as Buffer))
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
          id: number
          params: { name: string; arguments: Record<string, unknown> }
        }
        const { name, arguments: args } = body.params
        calls.push({ name, args })
        let payload: Record<string, unknown> = { ok: true }
        if (name === 'studio_status') {
          payload = { engine: resumed ? { max_seq: 24576 } : null }
        } else if (name === 'engine_resume') {
          resumed = true
          payload = { engine_paused: false }
        } else if (name === 'song_create') {
          const isAce = (args.music_source as Record<string, unknown>)?.engine === 'acemusic-cpp'
          payload = { id: isAce ? 'ace_job_v6' : 'yue_job_v6', status: 'running', songs: [] }
        } else if (name === 'studio_wait') {
          payload = { done: true, state: { song_jobs: [] } }
        } else if (name === 'song_job_get') {
          payload =
            args.job_id === 'ace_job_v6'
              ? { status: 'completed', songs: [{ id: 'ace_song_v6' }] }
              : { status: 'completed', songs: [{ id: 'yue_song_v6' }] }
        } else if (name === 'library_song_get') {
          payload = { id: args.song_id, generation_settings: { abc: validAbc } }
        } else if (name === 'score_check') {
          payload = { problem: null }
        } else if (name === 'song_export') {
          writeFileSync(exportedWav, Buffer.alloc(128))
          payload = { id: 'export_job_v6' }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: body.id,
            result: { isError: false, content: [{ type: 'text', text: JSON.stringify(payload) }] }
          })
        )
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const addr = server.address() as { port: number }
    try {
      const mgr = new MusicStudioManager({ env: { DIRECTCUT_TELA_CONFIG_PATH: join(sb.dir, 'tela.json') } })
      mgr.configure({ mcpUrl: `http://127.0.0.1:${addr.port}/mcp`, autoPauseVram: true })

      const res = await mgr.createSong({
        title: 'V6 Real Song',
        enginePreset: 'ace_compose_yue2_render',
        styleSpec: { genre: 'indie pop', instruments: 'guitar', mood: 'sunny', bpm: 110 },
        lyrics: '[Verse]\nHello sun',
        outputDir: sb.dir
      })
      assert.equal(res.ok, true)
      assert.equal(res.wavPath, exportedWav)
      assert.ok(res.composedAbc?.includes('K:D'))
      assert.equal(resumed, true)
      assert.ok(calls.some((c) => c.name === 'engine_resume'))
      assert.ok(calls.some((c) => c.name === 'song_job_get' && c.args.job_id === 'ace_job_v6'))
      assert.ok(calls.some((c) => c.name === 'library_song_get' && c.args.song_id === 'ace_song_v6'))
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
      sb.cleanup()
    }
  })

  it('resumes paused engine, waits through checking_files/switching stages, and retries transient busy errors cleanly', async () => {
    const sb = makeSandbox('busy-race-retry')
    const calls: Array<{ name: string; args: Record<string, unknown> }> = []
    let resumed = false
    let pairStatusPolls = 0
    let aceCreateAttempts = 0
    const exportedWav = join(sb.dir, 'Busy Retry Song.wav')
    const validAbc = [
      'X:1',
      'T:',
      'M:4/4',
      'L:1/16',
      'Q:1/4=96',
      'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"',
      'V: Ins clef=treble name="Ins Melody" snm="Inst."',
      'K:G',
      '% verse',
      'V: Vocal',
      '"G"g4b4"D"a4g4|',
      'V: Ins',
      'Z|',
      ''
    ].join('\n')

    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c as Buffer))
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
          id: number
          params: { name: string; arguments: Record<string, unknown> }
        }
        const { name, arguments: args } = body.params
        calls.push({ name, args })
        let isError = false
        let payload: Record<string, unknown> = { ok: true }
        if (name === 'studio_status') {
          payload = { engine: resumed ? { max_seq: 24576 } : null }
        } else if (name === 'engine_resume') {
          resumed = true
          payload = { engine_paused: false }
        } else if (name === 'music_pair_status') {
          pairStatusPolls += 1
          const stages = ['checking_files', 'switching', 'loading', 'ready']
          payload = { stage: stages[Math.min(pairStatusPolls - 1, stages.length - 1)] }
        } else if (name === 'song_create') {
          if (!resumed) {
            isError = true
            payload = {
              id: 'rejected-paused',
              engine_id: 'acemusic-cpp',
              status: 'failed',
              message: 'The local YuE2 engine is paused. Resume it before starting a new task.'
            }
          } else {
            const isAce = (args.music_source as Record<string, unknown>)?.engine === 'acemusic-cpp'
            if (isAce) {
              aceCreateAttempts += 1
              if (aceCreateAttempts <= 2) {
                isError = true
                payload = {
                  id: `rejected-${aceCreateAttempts}`,
                  engine_id: 'acemusic-cpp',
                  status: 'failed',
                  dispatch: 'not_configured',
                  lyrics: 'SECRET_LYRICS_SHOULD_NOT_LEAK',
                  message: 'The local music engine is busy.'
                }
              } else {
                payload = { id: 'ace_job_ok', status: 'running', songs: [] }
              }
            } else {
              payload = { id: 'yue_job_ok', status: 'running', songs: [] }
            }
          }
        } else if (name === 'studio_wait') {
          payload = { done: true, state: { song_jobs: [] } }
        } else if (name === 'song_job_get') {
          payload =
            args.job_id === 'ace_job_ok'
              ? { status: 'completed', songs: [{ id: 'ace_song_ok' }] }
              : { status: 'completed', songs: [{ id: 'yue_song_ok' }] }
        } else if (name === 'library_song_get') {
          payload = { id: args.song_id, generation_settings: { abc: validAbc } }
        } else if (name === 'score_check') {
          payload = { problem: null }
        } else if (name === 'song_export') {
          writeFileSync(exportedWav, Buffer.alloc(128))
          payload = { id: 'export_job_ok' }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: body.id,
            result: { isError, content: [{ type: 'text', text: JSON.stringify(payload) }] }
          })
        )
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const addr = server.address() as { port: number }
    try {
      const mgr = new MusicStudioManager({
        env: { DIRECTCUT_TELA_CONFIG_PATH: join(sb.dir, 'tela.json') },
        retryBackoffMs: [15, 25, 35, 45],
        pollIntervalMs: 15
      })
      mgr.configure({ mcpUrl: `http://127.0.0.1:${addr.port}/mcp`, autoPauseVram: true })

      const res = await mgr.createSong({
        title: 'Busy Retry Song',
        enginePreset: 'ace_compose_yue2_render',
        styleSpec: { genre: 'indie pop', instruments: 'acoustic guitar', mood: 'warm', bpm: 96 },
        lyrics: '[Verse]\nGardenia breeze',
        outputDir: sb.dir
      })
      assert.equal(res.ok, true)
      assert.equal(res.wavPath, exportedWav)
      assert.equal(aceCreateAttempts, 3)
      assert.ok(pairStatusPolls >= 4, `expected polling through checking_files -> switching -> loading -> ready, got ${pairStatusPolls}`)

      const firstResumeIdx = calls.findIndex((c) => c.name === 'engine_resume')
      const firstSongCreateIdx = calls.findIndex((c) => c.name === 'song_create')
      assert.ok(firstResumeIdx >= 0, 'must resume paused engine')
      assert.ok(firstSongCreateIdx > firstResumeIdx, 'song_create must run after engine_resume settles')
    } finally {
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
      sb.cleanup()
    }
  })

  it('formats YuE2 tool errors cleanly without leaking lyrics payload', async () => {
    const clean = formatYue2ToolError('song_create', {
      id: 'rejected-123',
      engine_id: 'acemusic-cpp',
      lyrics: '超长歌词不应该出现在错误弹窗里...',
      message: 'The local music engine is busy.'
    })
    assert.equal(clean, 'YuE2 tool song_create failed (acemusic-cpp): The local music engine is busy.')
    assert.equal(clean.includes('超长歌词'), false)

    const fallback = formatYue2ToolError('song_create', { blob: 'x'.repeat(500) })
    assert.ok(fallback.length <= 280)
    assert.ok(fallback.endsWith('...'))
  })
})
