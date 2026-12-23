// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.9.0 双层明文导演工作记忆（CREW_MEMORY.md）管理器。
 *
 * - 全局层：<appData>/DirectCut/CREW_MEMORY.md（记录导演常用声纹、字体/字幕偏好、禁用风格词等）
 * - 项目层：<workspaceDir>/.directcut/CREW_MEMORY.md（记录当前工程的视觉基调、客户硬需求等）
 * - 提案确认门：Agent 调用 propose() 仅产生待审批提案，必须由导演确认 acceptProposal() 才落盘。
 * - 零 Electron 顶层依赖，严格尊重 DIRECTCUT_CREW_MEMORY_DIR=none / DIRECTCUT_TELA_CONFIG_PATH=none 隔离门禁。
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type {
  CrewMemoryProposal,
  CrewMemoryScope,
  CrewMemorySnapshot
} from '../../shared/agentCrewTypes'

export interface CrewMemoryStoreOptions {
  env?: NodeJS.ProcessEnv
  getWorkspaceDir?: () => string
}

function isDisabledSentinel(val: string | undefined): boolean {
  const low = String(val || '').trim().toLowerCase()
  return low === 'none' || low === 'disabled' || low === 'off'
}

function resolveDefaultGlobalDir(env: NodeJS.ProcessEnv): string {
  if (process.platform === 'win32') {
    const appData = env.APPDATA?.trim() || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'DirectCut')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'DirectCut')
  }
  const xdg = env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config')
  return join(xdg, 'DirectCut')
}

function readUtf8Safe(filePath: string): string {
  try {
    if (!filePath || !existsSync(filePath)) return ''
    return readFileSync(filePath, 'utf-8')
  } catch {
    return ''
  }
}

function writeUtf8Atomic(filePath: string, content: string): void {
  const dir = dirname(filePath)
  mkdirSync(dir, { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, content, 'utf-8')
  renameSync(tmp, filePath)
}

export class CrewMemoryStore {
  private readonly env: NodeJS.ProcessEnv
  private getWorkspaceDirFn: () => string
  private memoryGlobalContent = ''
  private memoryProjectContent = ''
  private proposals: CrewMemoryProposal[] = []
  private seq = 0
  private listeners = new Set<(snap: CrewMemorySnapshot) => void>()

  constructor(opts?: CrewMemoryStoreOptions) {
    this.env = opts?.env ?? process.env
    this.getWorkspaceDirFn = opts?.getWorkspaceDir ?? (() => '')
  }

  configure(opts: { getWorkspaceDir?: () => string }): void {
    if (opts.getWorkspaceDir) {
      this.getWorkspaceDirFn = opts.getWorkspaceDir
    }
  }

  onChange(listener: (snap: CrewMemorySnapshot) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    if (this.listeners.size === 0) return
    const snap = this.getSnapshot()
    for (const fn of this.listeners) {
      try {
        fn(snap)
      } catch {
        // ignore listener errors
      }
    }
  }

  isIsolated(): boolean {
    const memEnv = this.env.DIRECTCUT_CREW_MEMORY_DIR?.trim()
    if (isDisabledSentinel(memEnv)) return true
    if (!memEnv && isDisabledSentinel(this.env.DIRECTCUT_TELA_CONFIG_PATH)) return true
    return false
  }

  resolvePaths(): { globalPath: string; projectPath: string; isolated: boolean } {
    const isolated = this.isIsolated()
    if (isolated) {
      return { globalPath: '', projectPath: '', isolated: true }
    }
    const overrideDir = this.env.DIRECTCUT_CREW_MEMORY_DIR?.trim()
    const globalDir = overrideDir ? resolve(overrideDir) : resolveDefaultGlobalDir(this.env)
    const globalPath = join(globalDir, 'CREW_MEMORY.md')
    const ws = String(this.getWorkspaceDirFn?.() || '').trim()
    const projectPath = ws ? join(resolve(ws), '.directcut', 'CREW_MEMORY.md') : ''
    return { globalPath, projectPath, isolated: false }
  }

  getSnapshot(): CrewMemorySnapshot {
    const { globalPath, projectPath, isolated } = this.resolvePaths()
    const globalContent = isolated ? this.memoryGlobalContent : readUtf8Safe(globalPath)
    const projectContent = isolated || !projectPath ? this.memoryProjectContent : readUtf8Safe(projectPath)
    return {
      globalPath,
      projectPath,
      globalContent,
      projectContent,
      proposals: this.proposals.map((p) => ({ ...p })),
      isolated
    }
  }

  save(scope: CrewMemoryScope, content: string): CrewMemorySnapshot {
    const clean = String(content ?? '').replace(/\r\n/g, '\n')
    const { globalPath, projectPath, isolated } = this.resolvePaths()
    if (scope === 'global') {
      if (isolated) {
        this.memoryGlobalContent = clean
      } else {
        writeUtf8Atomic(globalPath, clean)
      }
    } else {
      if (isolated || !projectPath) {
        this.memoryProjectContent = clean
      } else {
        writeUtf8Atomic(projectPath, clean)
      }
    }
    const snap = this.getSnapshot()
    this.emit()
    return snap
  }

  propose(
    scope: CrewMemoryScope,
    entry: string,
    meta?: { reason?: string; deskId?: string }
  ): CrewMemoryProposal {
    const cleanEntry = String(entry || '').trim()
    if (!cleanEntry) throw new Error('memory entry is required')
    const safeScope: CrewMemoryScope = scope === 'project' ? 'project' : 'global'
    const dup = this.proposals.find((p) => p.scope === safeScope && p.entry === cleanEntry)
    if (dup) return { ...dup }
    const proposal: CrewMemoryProposal = {
      proposalId: `mem_${++this.seq}_${Date.now().toString(36)}`,
      scope: safeScope,
      entry: cleanEntry.slice(0, 600),
      ...(meta?.reason?.trim() ? { reason: meta.reason.trim().slice(0, 240) } : {}),
      ...(meta?.deskId?.trim() ? { deskId: meta.deskId.trim() } : {}),
      createdAt: Date.now()
    }
    this.proposals.push(proposal)
    this.emit()
    return { ...proposal }
  }

  acceptProposal(proposalId: string): { ok: boolean; snapshot: CrewMemorySnapshot; error?: string } {
    const idx = this.proposals.findIndex((p) => p.proposalId === proposalId)
    if (idx < 0) {
      return { ok: false, snapshot: this.getSnapshot(), error: `Unknown memory proposal: ${proposalId}` }
    }
    const target = this.proposals[idx]
    const snap = this.getSnapshot()
    const current = target.scope === 'global' ? snap.globalContent : snap.projectContent
    const bullet = target.entry.startsWith('- ') ? target.entry : `- ${target.entry}`
    const alreadyExists = current
      .split(/\r?\n/)
      .some((line) => line.trim() === bullet.trim() || line.trim() === target.entry.trim())
    const header =
      target.scope === 'global'
        ? '# Director Crew Memory (Global)\n'
        : '# Director Crew Memory (Project)\n'
    const nextContent = alreadyExists
      ? current
      : current.trim()
        ? `${current.trimEnd()}\n${bullet}\n`
        : `${header}\n${bullet}\n`
    this.proposals.splice(idx, 1)
    const updated = this.save(target.scope, nextContent)
    return { ok: true, snapshot: updated }
  }

  rejectProposal(proposalId: string): { ok: boolean; snapshot: CrewMemorySnapshot; error?: string } {
    const idx = this.proposals.findIndex((p) => p.proposalId === proposalId)
    if (idx < 0) {
      return { ok: false, snapshot: this.getSnapshot(), error: `Unknown memory proposal: ${proposalId}` }
    }
    this.proposals.splice(idx, 1)
    const snap = this.getSnapshot()
    this.emit()
    return { ok: true, snapshot: snap }
  }

  formatForPrompt(maxChars = 2400): string {
    const snap = this.getSnapshot()
    const sections: string[] = []
    const g = snap.globalContent.trim()
    const p = snap.projectContent.trim()
    if (g) sections.push(`## Global Director Preferences\n${g}`)
    if (p) sections.push(`## Project Crew Memory\n${p}`)
    if (sections.length === 0) return ''
    const combined = sections.join('\n\n')
    const trimmed =
      combined.length > maxChars
        ? `${combined.slice(0, Math.max(200, maxChars - 32)).trimEnd()}\n...(truncated)`
        : combined
    return `[Director Working Memory — CREW_MEMORY.md]\n${trimmed}`
  }
}

let sharedCrewMemoryStore: CrewMemoryStore | null = null

export function getSharedCrewMemoryStore(opts?: CrewMemoryStoreOptions): CrewMemoryStore {
  if (!sharedCrewMemoryStore) {
    sharedCrewMemoryStore = new CrewMemoryStore(opts)
  } else if (opts?.getWorkspaceDir) {
    sharedCrewMemoryStore.configure({ getWorkspaceDir: opts.getWorkspaceDir })
  }
  return sharedCrewMemoryStore
}
