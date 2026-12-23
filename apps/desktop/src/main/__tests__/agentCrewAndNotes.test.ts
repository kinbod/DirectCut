// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

const { DirectorNoteStore } = await import('../directorNoteStore')
const { AgentCrewManager, buildCrewCliArgs, buildCrewInboxItems } = await import('../studio/agentCrewManager')
const { resolveWindowsCliSpawn } = await import('../studio/byoaAgents')
const { CrewMemoryStore } = await import('../studio/crewMemoryStore')

describe('AgentCrewManager & DirectorNoteStore (v2.2.0)', () => {
  it('enforces maxActiveDesks cap, builds scoped ?draft= URLs, and cleans up drafts on close', async () => {
    const nativeCalls: Array<{ tool: string; args: Record<string, unknown> }> = []
    let tokSeq = 0
    const mgr = new AgentCrewManager(
      {
        getMcpEndpoint: () => 'http://127.0.0.1:47920/mcp',
        getWorkspaceDir: () => process.cwd(),
        callNativeTool: async (toolName, args) => {
          nativeCalls.push({ tool: toolName, args })
          if (toolName === 'draft_session' && args.action === 'open') {
            return { ok: true, data: { ok: true, token: `tok_${++tokSeq}` } }
          }
          if (toolName === 'draft_session' && args.action === 'commit') {
            return { ok: true, data: { ok: true, committed: true, diff: { added: [1] } } }
          }
          return { ok: true, data: { ok: true } }
        },
        computeDraftDiff: (tok) => ({ ok: true, token: tok, added: [{ id: 'c1' }], removed: [], modified: [], duration_delta: 2.5 }),
        savePreMergeSnapshot: async () => {
          nativeCalls.push({ tool: 'manage_versions', args: { action: 'save' } })
        },
        discoverAgents: () => []
      },
      2
    )

    const s1 = await mgr.spawnDesk({ deskId: 'd-edit-1', role: 'editor', title: 'Editor A' })
    const s2 = await mgr.spawnDesk({ deskId: 'd-race-2', role: 'race', title: 'Race B' })
    assert.equal(s1.ok, true)
    assert.equal(s2.ok, true)
    assert.equal(s1.desk?.draftToken, 'tok_1')
    assert.ok(s1.desk?.mcpEndpointUrl.includes('draft=tok_1'))
    assert.ok(s1.desk?.mcpEndpointUrl.includes('groups=edit%2Cexport%2Cmedia'))
    assert.ok(s1.desk?.mcpEndpointUrl.includes('compact=1'))
    assert.ok(s1.desk?.mcpEndpointUrl.includes('client=d-edit-1'))

    const s3 = await mgr.spawnDesk({ role: 'qa' })
    assert.equal(s3.ok, false)
    assert.match(s3.error || '', /MAX_CREW_DESKS_REACHED/)

    const cmp = await mgr.compareDrafts('d-edit-1', 'd-race-2')
    assert.equal(cmp.ok, true)
    assert.equal(cmp.diffA?.addedCount, 1)
    assert.equal(cmp.diffB?.durationDeltaSec, 2.5)

    const mrg = await mgr.mergeDraft('d-edit-1', { saveSnapshot: true, discardLoserDeskId: 'd-race-2' })
    assert.equal(mrg.ok, true)
    assert.equal(mrg.snapshotSaved, true)
    assert.ok(nativeCalls.some((c) => c.tool === 'manage_versions'))
    assert.ok(nativeCalls.some((c) => c.tool === 'draft_session' && c.args.action === 'unpin' && c.args.token === 'tok_2'))

    await mgr.closeDesk('d-edit-1')
    await mgr.closeDesk('d-race-2')
    assert.equal(mgr.listDesks().length, 0)
  })

  it('tracks director annotations across open -> dispatched -> resolved and formats anchor prompt', () => {
    const store = new DirectorNoteStore()
    const n1 = store.add({
      anchorKind: 'timeline_frame',
      stage: 'edit',
      timecodeSec: 12.34,
      clipId: 'CLIP-1',
      comment: 'Switch to flash white transition'
    })
    const n2 = store.add({
      anchorKind: 'shot_card',
      stage: 'produce',
      shotId: 'SHOT-9',
      comment: 'Brighten key light slightly'
    })
    assert.equal(store.list({ status: 'open' }).length, 2)

    const dispatched = store.markDispatched([n1.noteId], 'd-edit-1')
    assert.equal(dispatched.length, 1)
    assert.equal(dispatched[0].status, 'dispatched')
    assert.equal(dispatched[0].deskId, 'd-edit-1')

    const formatted = store.formatDispatchPrompt(dispatched)
    assert.ok(formatted.includes(n1.noteId))
    assert.ok(formatted.includes('12.34s'))
    assert.ok(formatted.includes('CLIP-1'))

    store.resolve([n1.noteId])
    assert.equal(store.list({ status: 'resolved' }).length, 1)
    assert.equal(store.clearResolved(), 1)
    assert.equal(store.list().length, 1)
    assert.equal(store.list()[0].noteId, n2.noteId)
  })
})

describe('DirectCut v2.9.0 — Orca Parity (Visual ROI Notes, Queue/Resume/TurnCard, Inline Inbox & Crew Memory)', () => {
  const TINY_PNG_DATA_URL =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8X8AAAAASUVORK5CYII='

  it('persists annotated frame PNGs to customizable storageDir, computes union ROI, and cleans up on clearResolved', () => {
    const tmpBase = mkdtempSync(join(tmpdir(), 'dc-v29-notes-'))
    const customDir = join(tmpBase, 'custom-annotations')
    try {
      const store = new DirectorNoteStore({ env: { APPDATA: tmpBase } })
      const defInfo = store.getStorageInfo()
      assert.equal(defInfo.isolated, false)
      assert.equal(defInfo.isCustom, false)

      const updated = store.setStorageDir(customDir)
      assert.equal(updated.isCustom, true)
      assert.equal(updated.dir, resolve(customDir))

      const note = store.add({
        anchorKind: 'timeline_frame',
        stage: 'edit',
        timecodeSec: 4.5,
        clipId: 'C_HERO',
        comment: 'Fix hand artifact inside red circle',
        frameDataUrl: TINY_PNG_DATA_URL,
        annotations: [
          { kind: 'rect', x1: 0.2, y1: 0.1, x2: 0.5, y2: 0.4, color: '#ff4a1c' },
          { kind: 'arrow', x1: 0.6, y1: 0.5, x2: 0.45, y2: 0.35, color: '#38bdf8' }
        ]
      })
      assert.ok(note.annotatedFramePath && existsSync(note.annotatedFramePath))
      assert.ok(note.annotatedFramePath.startsWith(resolve(customDir)))
      assert.deepEqual(note.roi, { x: 0.2, y: 0.1, w: 0.4, h: 0.4 })

      const prompt = store.formatDispatchPrompt([note])
      assert.ok(prompt.includes('roi=[0.200,0.100,0.400,0.400]'))
      assert.ok(prompt.includes('shapes=2[rect,arrow]'))
      assert.ok(prompt.includes(note.annotatedFramePath))

      const savedPath = note.annotatedFramePath
      store.resolve([note.noteId])
      assert.equal(store.clearResolved(), 1)
      assert.equal(existsSync(savedPath), false)
    } finally {
      rmSync(tmpBase, { recursive: true, force: true })
    }
  })

  it('queues follow-up prompts while busy, merges with flushQueue, resumes CLI session_id, builds Turn Summary Card, and continues on inline reply', async () => {
    const spawnedCalls: Array<{ cmd: string; args: string[] }> = []
    const fakeChildren: Array<EventEmitter & { stdout: EventEmitter; stderr: EventEmitter; pid: number; kill: () => void }> = []
    let metricStep = 0
    const metricSnapshots = [
      { clipCount: 2, captionCount: 1, shotCount: 3, durationSec: 10, playheadSec: 2.5 },
      { clipCount: 4, captionCount: 2, shotCount: 3, durationSec: 14.2, playheadSec: 6.0 },
      { clipCount: 4, captionCount: 2, shotCount: 3, durationSec: 14.2, playheadSec: 6.0 },
      { clipCount: 5, captionCount: 3, shotCount: 4, durationSec: 16.5, playheadSec: 8.5 }
    ]

    const fakeSpawn = ((cmd: string, args: string[]) => {
      spawnedCalls.push({ cmd, args })
      const proc = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
        pid: 9000 + spawnedCalls.length,
        kill: () => {}
      })
      fakeChildren.push(proc)
      return proc
    }) as unknown as typeof import('node:child_process').spawn

    const mgr = new AgentCrewManager(
      {
        getMcpEndpoint: () => 'http://127.0.0.1:47920/mcp',
        getWorkspaceDir: () => process.cwd(),
        callNativeTool: async () => ({ ok: true, data: { ok: true } }),
        captureProjectMetrics: () => metricSnapshots[Math.min(metricStep++, metricSnapshots.length - 1)],
        getMemoryPromptSection: () => '[Director Working Memory — CREW_MEMORY.md]\n- Always prefer 24fps warm film grade.',
        discoverAgents: () => [
          {
            id: 'claude',
            label: 'Claude Code',
            binary: 'claude',
            installed: true,
            resolvedPath: 'claude.exe',
            defaultModels: ['sonnet'],
            mcpConfigured: true,
            mcpTransport: 'http',
            description: 'mock claude'
          }
        ],
        spawnProcess: fakeSpawn
      },
      4
    )

    const sp = await mgr.spawnDesk({ deskId: 'd-director', role: 'director', agentId: 'claude', model: 'sonnet' })
    assert.equal(sp.ok, true)

    // Turn 1 starts running
    const r1 = mgr.sendPrompt('d-director', 'Cut intro tighter', 'demo project')
    assert.equal(r1.ok, true)
    assert.equal(spawnedCalls.length, 1)
    assert.ok(spawnedCalls[0].args.some((a) => a.includes('Always prefer 24fps warm film grade')))

    // Send 2 follow-ups while running -> queued automatically instead of failing
    const q1 = mgr.sendPrompt('d-director', 'Raise vocal by 2dB', 'demo project')
    const q2 = mgr.sendPrompt('d-director', 'Add soft crossfade on cut 2', 'demo project')
    assert.equal(q1.ok, true)
    assert.equal(q1.queued, true)
    assert.equal(q2.ok, true)
    assert.equal(q2.queueLength, 2)

    // Merge all queued items while still running
    const flushed = mgr.flushQueue('d-director')
    assert.equal(flushed.ok, true)
    assert.equal(flushed.mergedCount, 2)
    assert.equal(flushed.dispatched, false)
    assert.equal(mgr.getDesk('d-director')?.queuedPrompts?.length, 1)

    // Emit session_id + tool call and complete Turn 1
    fakeChildren[0].stdout.emit('data', Buffer.from('{"type":"init","session_id":"sess_abc_99"}\n'))
    fakeChildren[0].stdout.emit('data', Buffer.from('{"type":"tool_use","tool_name":"trim_clip"}\n'))
    fakeChildren[0].emit('close', 0)

    const afterT1 = mgr.getDesk('d-director')
    assert.equal(afterT1?.sessionId, 'sess_abc_99')
    assert.equal(afterT1?.turnSummaries?.length, 1)
    assert.equal(afterT1?.turnSummaries?.[0].clipsDelta, 2)
    assert.deepEqual(afterT1?.turnSummaries?.[0].toolCalls, ['trim_clip'])

    // Wait for auto-drain timer to launch Turn 2 with --resume sess_abc_99
    await new Promise((r) => setTimeout(r, 80))
    assert.equal(spawnedCalls.length, 2)
    assert.ok(spawnedCalls[1].args.includes('--resume'))
    assert.ok(spawnedCalls[1].args.includes('sess_abc_99'))
    assert.ok(spawnedCalls[1].args.some((a) => a.includes('Raise vocal by 2dB') && a.includes('Add soft crossfade')))

    // Complete Turn 2
    fakeChildren[1].emit('close', 0)

    // Flag needs_you and resolve with inline replyText -> triggers Turn 3 automatically
    mgr.flagNeedsYou('d-director', 'Should I keep the ambient rain SFX?')
    assert.equal(mgr.getDesk('d-director')?.status, 'needs_you')
    const rep = mgr.resolveNeedsYou('d-director', true, 'Keep rain at -22dB and proceed')
    assert.equal(rep.ok, true)
    assert.equal(rep.continued, true)
    assert.equal(spawnedCalls.length, 3)
    assert.ok(spawnedCalls[2].args.some((a) => a.includes('Keep rain at -22dB and proceed')))

    // Verify codex resume args format as well
    const codexArgs = buildCrewCliArgs('codex', 'gpt-6.3-astra', 'Continue', 'codex_sid_42')
    assert.deepEqual(codexArgs.slice(0, 3), ['exec', 'resume', 'codex_sid_42'])
    mgr.disposeAll()
  })

  it('manages dual-layer CREW_MEMORY.md with confirmation gate and builds prioritized unified inbox', () => {
    const tmpBase = mkdtempSync(join(tmpdir(), 'dc-v29-mem-'))
    const wsDir = join(tmpBase, 'project-a')
    try {
      const mem = new CrewMemoryStore({
        env: { DIRECTCUT_CREW_MEMORY_DIR: join(tmpBase, 'global') },
        getWorkspaceDir: () => wsDir
      })
      const prop = mem.propose('global', 'Default Chinese narration uses Fang Zhiwei 48kHz voiceprint', {
        reason: 'Director repeated 3 times',
        deskId: 'd-director'
      })
      // Proposal does NOT write to disk until director accepts
      assert.equal(mem.getSnapshot().globalContent, '')
      assert.equal(mem.getSnapshot().proposals.length, 1)

      const noteStore = new DirectorNoteStore({ storageDir: 'none' })
      const note = noteStore.add({ comment: 'Tighten beat cut at 00:08', timecodeSec: 8 })
      const inbox = buildCrewInboxItems(
        [
          {
            deskId: 'd-qa',
            title: 'QA Review',
            role: 'qa',
            color: '#14b8a6',
            agentId: 'codex',
            model: '',
            mcpGroups: 'all',
            isolationMode: 'live',
            mcpEndpointUrl: 'http://127.0.0.1:47920/mcp',
            status: 'needs_you',
            pendingQuestion: 'Approve 4K export?',
            createdAt: 100,
            updatedAt: 200,
            events: []
          }
        ],
        noteStore.list(),
        mem.getSnapshot()
      )
      assert.deepEqual(
        inbox.map((i) => i.kind),
        ['needs_you', 'memory_proposal', 'open_note']
      )
      assert.equal(inbox[2].noteId, note.noteId)

      const accepted = mem.acceptProposal(prop.proposalId)
      assert.equal(accepted.ok, true)
      assert.equal(accepted.snapshot.proposals.length, 0)
      assert.ok(readFileSync(accepted.snapshot.globalPath, 'utf-8').includes('Fang Zhiwei 48kHz'))

      mem.save('project', '# Project Rules\n- Keep teal shadows airy.\n')
      const injected = mem.formatForPrompt(2400)
      assert.ok(injected.includes('Global Director Preferences'))
      assert.ok(injected.includes('Project Crew Memory'))
      assert.ok(injected.includes('Keep teal shadows airy'))
    } finally {
      rmSync(tmpBase, { recursive: true, force: true })
    }
  })

  it('resolves Windows .cmd npm shims without EINVAL, binds MCP URLs per desk, and spawns 3-desk presets', async () => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'dc-v210-cli-'))
    try {
      // 1) Windows .cmd npm shim resolution (extracts real JS entry so Node spawns cleanly without cmd.exe EINVAL)
      const jsDir = join(tmpDir, 'node_modules', '@fake', 'cli')
      mkdirSync(jsDir, { recursive: true })
      const fakeJs = join(jsDir, 'cli.mjs')
      writeFileSync(fakeJs, 'console.log("ok")\n', 'utf-8')
      const fakeCmd = join(tmpDir, 'claude.cmd')
      writeFileSync(
        fakeCmd,
        `@ECHO off\r\n"%_prog%" "%dp0%\\node_modules\\@fake\\cli\\cli.mjs" %*\r\n`,
        'utf-8'
      )
      const resolvedNpm = resolveWindowsCliSpawn(fakeCmd, ['--version'], 'win32')
      assert.equal(resolvedNpm.resolvedVia, 'node_shim')
      assert.ok(/node(\.exe)?$/i.test(resolvedNpm.command))
      assert.equal(resolvedNpm.args[0], fakeJs)
      assert.equal(resolvedNpm.args[1], '--version')

      // Fallback generic .cmd resolves through cmd.exe /d /s /c (still shell:false safe)
      const plainCmd = join(tmpDir, 'plain.cmd')
      writeFileSync(plainCmd, '@echo hello\r\n', 'utf-8')
      const resolvedFallback = resolveWindowsCliSpawn(plainCmd, ['--help'], 'win32')
      assert.ok(/cmd(\.exe)?$/i.test(resolvedFallback.command))
      assert.deepEqual(resolvedFallback.args.slice(0, 3), ['/d', '/s', '/c'])

      // 2) MCP endpoint binding for Claude (--mcp-config tmp file) & Codex (-c mcp_servers.directcut.url=...)
      const scopedUrl = 'http://127.0.0.1:47920/mcp?groups=studio&compact=1&client=render-desk'
      const codexBound = buildCrewCliArgs('codex', 'gpt-5', 'Render S01', undefined, {
        mcpEndpointUrl: scopedUrl
      })
      assert.ok(codexBound.includes('-c'))
      assert.ok(codexBound.some((a) => a.includes('mcp_servers.directcut.url=') && a.includes('groups=studio')))

      const mcpCfgPath = join(tmpDir, 'claude-mcp.json')
      const claudeBound = buildCrewCliArgs('claude', '', 'Render S01', undefined, {
        mcpEndpointUrl: scopedUrl,
        claudeMcpConfigPath: mcpCfgPath
      })
      assert.ok(claudeBound.includes('--mcp-config'))
      assert.ok(claudeBound.includes(mcpCfgPath))

      // 3) One-click 3-desk mini-crew preset spawns isolated script/render/edit desks idempotently
      const mgr = new AgentCrewManager(
        {
          getMcpEndpoint: () => 'http://127.0.0.1:47920/mcp',
          getWorkspaceDir: () => tmpDir,
          callNativeTool: async () => ({ ok: true, data: { ok: true, token: 'tok_preset_edit' } }),
          computeDraftDiff: () => ({ ok: true }),
          savePreMergeSnapshot: async () => {},
          discoverAgents: () => [
            {
              id: 'codex',
              label: 'Codex',
              binary: 'codex',
              installed: true,
              resolvedPath: 'codex.exe',
              defaultModels: [''],
              mcpConfigured: true,
              mcpTransport: 'http',
              description: 'mock codex'
            }
          ]
        },
        4
      )
      const p1 = await mgr.spawnPreset('h3_3desk_studio', { agentId: 'codex' })
      assert.equal(p1.ok, true)
      assert.equal(p1.desks.length, 3)
      assert.deepEqual(
        p1.desks.map((d) => d.deskId),
        ['h3-script-desk', 'h3-render-desk', 'h3-edit-desk']
      )
      assert.ok(p1.desks[0].mcpEndpointUrl.includes('groups=studio'))
      assert.ok(p1.desks[0].mcpEndpointUrl.includes('client=h3-script-desk'))
      assert.ok(p1.desks[2].mcpEndpointUrl.includes('draft=tok_preset_edit'))
      // Second call reuses existing desks without error or duplication
      const p2 = await mgr.spawnPreset('h3_3desk_studio', { agentId: 'codex' })
      assert.equal(p2.ok, true)
      assert.equal(mgr.listDesks().length, 3)
      mgr.disposeAll()
    } finally {
      rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
