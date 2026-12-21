// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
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
const { AgentCrewManager } = await import('../studio/agentCrewManager')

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
