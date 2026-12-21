// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { execFileSync, spawn, type ChildProcess } from 'child_process'
import {
  CREW_ROLE_DEFAULTS,
  type CrewDeskSession,
  type CrewDraftComparisonResult,
  type CrewDraftDiffSummary,
  type CrewRole,
  type CrewSpawnDeskOptions
} from '../../shared/agentCrewTypes'
import type { StudioByoaAgentInfo, StudioByoaStreamEvent } from '../../shared/telaIpcTypes'
import { discoverLocalByoaAgents } from './byoaAgents'

export interface AgentCrewBridgeDeps {
  getMcpEndpoint: () => string
  getWorkspaceDir: () => string
  callNativeTool: (
    toolName: string,
    args: Record<string, unknown>,
    clientName?: string,
    draftToken?: string
  ) => Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }>
  computeDraftDiff?: (token: string) => Record<string, unknown> | null
  savePreMergeSnapshot?: (label: string) => Promise<void>
  discoverAgents?: () => StudioByoaAgentInfo[]
  spawnProcess?: typeof spawn
}

const MAX_EVENTS_PER_DESK = 400
const NEEDS_YOU_RE = /PENDING_USER_CONFIRMATION|needs?\s+your\s+confirm|请确认|是否继续|approve\?/i

function killProcessTree(child: ChildProcess): void {
  const pid = child.pid
  try {
    if (process.platform === 'win32' && pid) {
      execFileSync('taskkill', ['/T', '/F', '/PID', String(pid)], {
        stdio: 'ignore',
        timeout: 5000
      })
      return
    }
    child.kill('SIGTERM')
  } catch {
    try {
      child.kill()
    } catch {
      // ignore
    }
  }
}

function parseCrewLine(agentId: string, rawLine: string, model?: string): StudioByoaStreamEvent {
  const now = new Date().toISOString()
  const trimmed = rawLine.trim()
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>
      const typ = String(obj.type || '')
      if (typ.includes('tool') || obj.tool_name || obj.name) {
        return {
          type: 'tool',
          agentId,
          model,
          text: String(obj.tool_name || obj.name || typ || trimmed),
          timestamp: now
        }
      }
      if (typeof obj.text === 'string' && obj.text.trim()) {
        return { type: 'assistant', agentId, model, text: obj.text, timestamp: now }
      }
      if (obj.message && typeof obj.message === 'object') {
        const msg = obj.message as Record<string, unknown>
        if (typeof msg.content === 'string') {
          return { type: 'assistant', agentId, model, text: msg.content, timestamp: now }
        }
      }
    } catch {
      // fall through as plain log line
    }
  }
  return { type: 'log', agentId, model, text: rawLine, timestamp: now }
}

function buildCliArgs(agentId: string, model: string, fullPrompt: string): string[] {
  if (agentId === 'codex') {
    const args = ['exec', '--json', '--skip-git-repo-check']
    if (model) args.push('-m', model)
    args.push(fullPrompt)
    return args
  }
  if (agentId === 'claude') {
    const args = ['-p', fullPrompt, '--output-format', 'stream-json', '--verbose']
    if (model) args.push('--model', model)
    return args
  }
  if (agentId === 'agy') {
    const args = ['--output-format', 'stream-json', '-p', fullPrompt]
    if (model) args.push('--model', model)
    return args
  }
  if (agentId === 'dsh') {
    return ['--profile', 'headless', fullPrompt]
  }
  if (agentId === 'gemini' || agentId === 'kimi') {
    const args = ['-p', fullPrompt]
    if (model) args.push('-m', model)
    return args
  }
  return [fullPrompt]
}

function summarizeDiffPayload(
  raw: Record<string, unknown> | null,
  deskId?: string,
  token?: string
): CrewDraftDiffSummary {
  if (!raw || raw.ok === false) {
    return {
      ok: false,
      deskId,
      token,
      addedCount: 0,
      removedCount: 0,
      modifiedCount: 0,
      durationDeltaSec: 0,
      error: typeof raw?.error === 'string' ? raw.error : 'Draft diff unavailable'
    }
  }
  const added = Array.isArray(raw.added) ? raw.added : []
  const removed = Array.isArray(raw.removed) ? raw.removed : []
  const modified = Array.isArray(raw.modified) ? raw.modified : []
  const ghostClips = Array.isArray(raw.ghostClips)
    ? (raw.ghostClips as Array<Record<string, unknown>>)
    : undefined
  const durationDeltaSec =
    typeof raw.duration_delta === 'number'
      ? raw.duration_delta
      : typeof raw.durationDeltaSec === 'number'
        ? raw.durationDeltaSec
        : 0
  return {
    ok: true,
    deskId,
    token,
    addedCount: added.length,
    removedCount: removed.length,
    modifiedCount: modified.length,
    durationDeltaSec,
    raw,
    ghostClips
  }
}

export class AgentCrewManager {
  readonly maxActiveDesks: number
  private deps: AgentCrewBridgeDeps
  private desks = new Map<string, CrewDeskSession>()
  private children = new Map<string, ChildProcess>()
  private seq = 0
  private listeners = new Set<(desks: CrewDeskSession[]) => void>()
  private eventListeners = new Set<(deskId: string, evt: StudioByoaStreamEvent) => void>()

  constructor(deps: AgentCrewBridgeDeps, maxActiveDesks?: number) {
    this.deps = deps
    const envMax = Number.parseInt(process.env.DIRECTCUT_MAX_CREW_DESKS || '4', 10)
    const fallback = Number.isFinite(envMax) && envMax >= 1 ? envMax : 4
    this.maxActiveDesks =
      typeof maxActiveDesks === 'number' && Number.isFinite(maxActiveDesks) && maxActiveDesks >= 1
        ? Math.floor(maxActiveDesks)
        : fallback
  }

  configure(deps: AgentCrewBridgeDeps): void {
    this.deps = deps
  }

  onDesksChange(listener: (desks: CrewDeskSession[]) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  onDeskEvent(listener: (deskId: string, evt: StudioByoaStreamEvent) => void): () => void {
    this.eventListeners.add(listener)
    return () => {
      this.eventListeners.delete(listener)
    }
  }

  private emitDesks(): void {
    if (this.listeners.size === 0) return
    const snap = this.listDesks()
    for (const fn of this.listeners) {
      try {
        fn(snap)
      } catch {
        // ignore listener errors
      }
    }
  }

  private pushEvent(desk: CrewDeskSession, evt: StudioByoaStreamEvent): void {
    desk.events.push(evt)
    if (desk.events.length > MAX_EVENTS_PER_DESK) {
      desk.events.splice(0, desk.events.length - MAX_EVENTS_PER_DESK)
    }
    desk.updatedAt = Date.now()
    for (const fn of this.eventListeners) {
      try {
        fn(desk.deskId, evt)
      } catch {
        // ignore
      }
    }
    this.emitDesks()
  }

  listAgents(): StudioByoaAgentInfo[] {
    return (this.deps.discoverAgents ?? discoverLocalByoaAgents)()
  }

  listDesks(): CrewDeskSession[] {
    return Array.from(this.desks.values()).map((d) => ({
      ...d,
      events: d.events.slice(-120)
    }))
  }

  getDesk(deskId: string): CrewDeskSession | null {
    const d = this.desks.get(deskId)
    return d ? { ...d, events: [...d.events] } : null
  }

  buildEndpointUrl(mcpGroups: string, deskId: string, draftToken?: string): string {
    const baseRaw = this.deps.getMcpEndpoint() || 'http://127.0.0.1:47920/mcp'
    const base = baseRaw.split('?')[0]
    const qs = new URLSearchParams()
    qs.set('groups', mcpGroups || 'all')
    qs.set('compact', '1')
    qs.set('client', deskId)
    if (draftToken) qs.set('draft', draftToken)
    return `${base}?${qs.toString()}`
  }

  async spawnDesk(opts: CrewSpawnDeskOptions = {}): Promise<{ ok: boolean; desk?: CrewDeskSession; error?: string }> {
    if (this.desks.size >= this.maxActiveDesks) {
      return {
        ok: false,
        error: `MAX_CREW_DESKS_REACHED: maximum ${this.maxActiveDesks} active desks allowed (override via DIRECTCUT_MAX_CREW_DESKS).`
      }
    }

    const role: CrewRole = opts.role && opts.role in CREW_ROLE_DEFAULTS ? opts.role : 'editor'
    const preset = CREW_ROLE_DEFAULTS[role]
    const cleanRequestedId = (opts.deskId || '').trim()
    const deskId = cleanRequestedId || `desk-${role}-${++this.seq}`
    if (this.desks.has(deskId)) {
      return { ok: false, error: `Crew desk already exists: ${deskId}` }
    }

    const isolationMode = opts.isolationMode || preset.isolationMode
    const mcpGroups = (opts.mcpGroups || '').trim() || preset.groups
    const agentId = (opts.agentId || '').trim() || 'codex'
    const model = (opts.model || '').trim()
    const title = (opts.title || '').trim() || `${preset.titleEn} #${this.seq || 1}`

    let draftToken: string | undefined
    if (isolationMode === 'draft' && !opts.skipDraftOpen) {
      const opened = await this.deps.callNativeTool(
        'draft_session',
        { action: 'open', pin: true, owner: deskId },
        deskId,
        ''
      )
      const tok =
        typeof opened.data?.token === 'string' && opened.data.token.trim()
          ? opened.data.token.trim()
          : ''
      if (!opened.ok || !tok) {
        return { ok: false, error: opened.error || 'Failed to open pinned draft sandbox for crew desk' }
      }
      draftToken = tok
    }

    const now = Date.now()
    const desk: CrewDeskSession = {
      deskId,
      title,
      role,
      color: preset.color,
      agentId,
      model,
      mcpGroups,
      isolationMode,
      ...(draftToken ? { draftToken } : {}),
      mcpEndpointUrl: this.buildEndpointUrl(mcpGroups, deskId, draftToken),
      status: 'idle',
      createdAt: now,
      updatedAt: now,
      events: []
    }
    this.desks.set(deskId, desk)
    this.emitDesks()
    return { ok: true, desk: { ...desk, events: [] } }
  }

  private buildDeskPrompt(desk: CrewDeskSession, rawPrompt: string, projectSummary: string): string {
    return [
      `[DirectCut v2.2.0 Multi-Agent Crew Context]`,
      `- Desk: ${desk.deskId} (${desk.title}) | Role: ${desk.role}`,
      `- Scoped MCP Endpoint: ${desk.mcpEndpointUrl}`,
      `- Isolation: ${desk.isolationMode}${desk.draftToken ? ` (pinned draft=${desk.draftToken})` : ' (live)'}`,
      `- Project Snapshot: ${projectSummary}`,
      `- Tip: Heavy local GPU calls are serialized automatically by GpuSerialMutex; resolve review notes via manage_director_notes(action="resolve").`,
      ``,
      `User / Director Instruction:`,
      rawPrompt
    ].join('\n')
  }

  sendPrompt(
    deskId: string,
    prompt: string,
    projectSummary = '',
    opts?: { agentId?: string; model?: string; dryRun?: boolean }
  ): { ok: boolean; desk?: CrewDeskSession; error?: string } {
    const desk = this.desks.get(deskId)
    if (!desk) return { ok: false, error: `Unknown crew desk: ${deskId}` }
    const text = String(prompt || '').trim()
    if (!text) return { ok: false, error: 'prompt is required' }

    if (opts?.agentId) desk.agentId = opts.agentId.trim()
    if (opts?.model !== undefined) desk.model = opts.model.trim()

    if (this.children.has(deskId)) {
      return { ok: false, error: `Desk ${deskId} is already running a turn` }
    }

    const fullPrompt = this.buildDeskPrompt(desk, text, projectSummary)
    this.pushEvent(desk, {
      type: 'assistant',
      agentId: desk.agentId,
      model: desk.model,
      text: `[prompt] ${text}`,
      timestamp: new Date().toISOString()
    })

    if (opts?.dryRun) {
      desk.status = 'idle'
      desk.updatedAt = Date.now()
      this.emitDesks()
      return { ok: true, desk: this.getDesk(deskId) || undefined }
    }

    const agents = this.listAgents()
    const target = agents.find((a) => a.id === desk.agentId)
    if (!target || !target.installed || !target.resolvedPath) {
      const msg = `Local CLI not detected for agent "${desk.agentId}". You can still drive this desk externally via ${desk.mcpEndpointUrl}.`
      desk.status = 'idle'
      this.pushEvent(desk, {
        type: 'log',
        agentId: desk.agentId,
        model: desk.model,
        text: msg,
        timestamp: new Date().toISOString()
      })
      return { ok: true, desk: this.getDesk(deskId) || undefined, error: msg }
    }

    const model = desk.model || target.defaultModels[0] || ''
    const args = buildCliArgs(target.id, model, fullPrompt)
    const wsDir = this.deps.getWorkspaceDir() || process.cwd()
    const spawner = this.deps.spawnProcess ?? spawn

    try {
      const child = spawner(target.resolvedPath, args, {
        cwd: wsDir,
        windowsHide: true,
        shell: false,
        env: {
          ...process.env,
          DIRECTCUT_MCP_URL: desk.mcpEndpointUrl,
          DIRECTCUT_CREW_DESK_ID: desk.deskId,
          ...(desk.draftToken ? { DIRECTCUT_DRAFT_TOKEN: desk.draftToken } : {})
        }
      })
      this.children.set(deskId, child)
      desk.status = 'running'
      desk.childPid = child.pid
      desk.updatedAt = Date.now()
      this.emitDesks()

      let outBuf = ''
      child.stdout?.on('data', (chunk: Buffer) => {
        outBuf += chunk.toString('utf8')
        const lines = outBuf.split(/\r?\n/)
        outBuf = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.trim()) continue
          const evt = parseCrewLine(target.id, line, model)
          if (NEEDS_YOU_RE.test(evt.text)) {
            desk.status = 'needs_you'
            desk.pendingQuestion = evt.text.slice(0, 240)
          }
          this.pushEvent(desk, evt)
        }
      })

      child.stderr?.on('data', (chunk: Buffer) => {
        const line = chunk.toString('utf8').trim()
        if (!line) return
        if (NEEDS_YOU_RE.test(line)) {
          desk.status = 'needs_you'
          desk.pendingQuestion = line.slice(0, 240)
        }
        this.pushEvent(desk, {
          type: 'log',
          agentId: target.id,
          model,
          text: line,
          timestamp: new Date().toISOString()
        })
      })

      child.on('error', (err) => {
        this.children.delete(deskId)
        desk.childPid = undefined
        desk.status = 'error'
        this.pushEvent(desk, {
          type: 'error',
          agentId: target.id,
          model,
          text: err.message,
          timestamp: new Date().toISOString()
        })
      })

      child.on('close', (code) => {
        this.children.delete(deskId)
        desk.childPid = undefined
        if (desk.status === 'running') {
          desk.status = code === 0 ? 'done' : 'error'
        }
        this.pushEvent(desk, {
          type: code === 0 ? 'done' : 'error',
          agentId: target.id,
          model,
          text: code === 0 ? `${target.label} completed turn` : `${target.label} exited with code ${code ?? -1}`,
          timestamp: new Date().toISOString()
        })
      })

      return { ok: true, desk: this.getDesk(deskId) || undefined }
    } catch (err) {
      desk.status = 'error'
      const msg = err instanceof Error ? err.message : String(err)
      this.pushEvent(desk, {
        type: 'error',
        agentId: target.id,
        model,
        text: msg,
        timestamp: new Date().toISOString()
      })
      return { ok: false, error: msg }
    }
  }

  cancelDesk(deskId: string): boolean {
    const child = this.children.get(deskId)
    const desk = this.desks.get(deskId)
    if (child) {
      this.children.delete(deskId)
      killProcessTree(child)
    }
    if (desk) {
      desk.childPid = undefined
      if (desk.status === 'running' || desk.status === 'waiting_gpu') {
        desk.status = 'idle'
      }
      desk.updatedAt = Date.now()
      this.emitDesks()
    }
    return Boolean(child || desk)
  }

  flagNeedsYou(deskId: string, question: string): boolean {
    const desk = this.desks.get(deskId)
    if (!desk) return false
    desk.status = 'needs_you'
    desk.pendingQuestion = question.slice(0, 320)
    desk.updatedAt = Date.now()
    this.emitDesks()
    return true
  }

  resolveNeedsYou(deskId: string, approved: boolean): { ok: boolean; desk?: CrewDeskSession; error?: string } {
    const desk = this.desks.get(deskId)
    if (!desk) return { ok: false, error: `Unknown crew desk: ${deskId}` }
    desk.pendingQuestion = undefined
    desk.status = 'idle'
    this.pushEvent(desk, {
      type: 'assistant',
      agentId: desk.agentId,
      model: desk.model,
      text: approved ? '[approved by director]' : '[declined by director]',
      timestamp: new Date().toISOString()
    })
    return { ok: true, desk: this.getDesk(deskId) || undefined }
  }

  async compareDrafts(deskIdA?: string, deskIdB?: string): Promise<CrewDraftComparisonResult> {
    const resolveToken = (idOrTok?: string): { deskId?: string; token?: string } => {
      if (!idOrTok) return {}
      const d = this.desks.get(idOrTok)
      if (d?.draftToken) return { deskId: d.deskId, token: d.draftToken }
      return { token: idOrTok }
    }

    const a = resolveToken(deskIdA)
    const b = resolveToken(deskIdB)
    if (!a.token && !b.token) {
      return { ok: false, error: 'No draft token found for compare_drafts' }
    }

    const readDiff = async (item: { deskId?: string; token?: string }): Promise<CrewDraftDiffSummary | undefined> => {
      if (!item.token) return undefined
      if (this.deps.computeDraftDiff) {
        const raw = this.deps.computeDraftDiff(item.token)
        return summarizeDiffPayload(raw, item.deskId, item.token)
      }
      const res = await this.deps.callNativeTool('draft_session', { action: 'diff', token: item.token })
      return summarizeDiffPayload(res.data || null, item.deskId, item.token)
    }

    const [diffA, diffB] = await Promise.all([readDiff(a), readDiff(b)])
    return { ok: true, diffA, diffB }
  }

  async mergeDraft(
    deskId: string,
    opts?: { saveSnapshot?: boolean; discardLoserDeskId?: string }
  ): Promise<{ ok: boolean; diff?: Record<string, unknown>; snapshotSaved?: boolean; error?: string }> {
    const desk = this.desks.get(deskId)
    if (!desk) return { ok: false, error: `Unknown crew desk: ${deskId}` }
    if (!desk.draftToken) return { ok: false, error: `Desk ${deskId} has no draft sandbox to merge` }

    let snapshotSaved = false
    if (opts?.saveSnapshot !== false && this.deps.savePreMergeSnapshot) {
      try {
        await this.deps.savePreMergeSnapshot(`pre-merge-${deskId}`)
        snapshotSaved = true
      } catch {
        // never block merge if snapshot backend is unavailable
      }
    }

    const tok = desk.draftToken
    const res = await this.deps.callNativeTool('draft_session', { action: 'commit', token: tok })
    if (!res.ok) {
      return { ok: false, error: res.error || 'Failed to commit draft sandbox' }
    }
    desk.draftToken = undefined
    desk.status = 'done'
    desk.mcpEndpointUrl = this.buildEndpointUrl(desk.mcpGroups, desk.deskId)
    desk.updatedAt = Date.now()

    if (opts?.discardLoserDeskId && opts.discardLoserDeskId !== deskId) {
      const loser = this.desks.get(opts.discardLoserDeskId)
      if (loser?.draftToken) {
        await this.deps.callNativeTool('draft_session', { action: 'unpin', token: loser.draftToken }).catch(() => null)
        await this.deps.callNativeTool('draft_session', { action: 'discard', token: loser.draftToken }).catch(() => null)
        loser.draftToken = undefined
        loser.mcpEndpointUrl = this.buildEndpointUrl(loser.mcpGroups, loser.deskId)
        loser.updatedAt = Date.now()
      }
    }
    this.emitDesks()
    return {
      ok: true,
      snapshotSaved,
      diff: (res.data?.diff as Record<string, unknown> | undefined) ?? res.data
    }
  }

  async closeDesk(deskId: string): Promise<{ ok: boolean; closed?: string; error?: string }> {
    const desk = this.desks.get(deskId)
    if (!desk) return { ok: false, error: `Unknown crew desk: ${deskId}` }
    this.cancelDesk(deskId)
    if (desk.draftToken) {
      const tok = desk.draftToken
      await this.deps.callNativeTool('draft_session', { action: 'unpin', token: tok }).catch(() => null)
      await this.deps.callNativeTool('draft_session', { action: 'discard', token: tok }).catch(() => null)
    }
    this.desks.delete(deskId)
    this.emitDesks()
    return { ok: true, closed: deskId }
  }

  disposeAll(): void {
    for (const [, child] of this.children) {
      killProcessTree(child)
    }
    this.children.clear()
  }
}

let sharedCrewManager: AgentCrewManager | null = null

export function getSharedAgentCrewManager(deps?: AgentCrewBridgeDeps): AgentCrewManager {
  if (!sharedCrewManager) {
    sharedCrewManager = new AgentCrewManager(
      deps ?? {
        getMcpEndpoint: () => 'http://127.0.0.1:47920/mcp',
        getWorkspaceDir: () => process.cwd(),
        callNativeTool: async () => ({ ok: false, error: 'Crew manager not configured' })
      }
    )
  } else if (deps) {
    sharedCrewManager.configure(deps)
  }
  return sharedCrewManager
}
