// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type { StudioByoaStreamEvent } from './telaIpcTypes'

export type CrewRole =
  | 'director'
  | 'storyboard'
  | 'producer'
  | 'editor'
  | 'race'
  | 'qa'
  | 'custom'

export type CrewIsolationMode = 'live' | 'draft'

export type CrewDeskStatus =
  | 'idle'
  | 'running'
  | 'waiting_gpu'
  | 'needs_you'
  | 'done'
  | 'error'

export interface CrewDeskSession {
  deskId: string
  title: string
  role: CrewRole
  color: string
  agentId: string
  model: string
  mcpGroups: string
  isolationMode: CrewIsolationMode
  draftToken?: string
  mcpEndpointUrl: string
  status: CrewDeskStatus
  pendingQuestion?: string
  childPid?: number
  createdAt: number
  updatedAt: number
  events: StudioByoaStreamEvent[]
}

export interface CrewSpawnDeskOptions {
  deskId?: string
  title?: string
  role?: CrewRole
  agentId?: string
  model?: string
  isolationMode?: CrewIsolationMode
  mcpGroups?: string
  skipDraftOpen?: boolean
}

export interface CrewDraftDiffSummary {
  ok: boolean
  deskId?: string
  token?: string
  addedCount: number
  removedCount: number
  modifiedCount: number
  durationDeltaSec: number
  raw?: Record<string, unknown>
  ghostClips?: Array<Record<string, unknown>>
  error?: string
}

export interface CrewDraftComparisonResult {
  ok: boolean
  diffA?: CrewDraftDiffSummary
  diffB?: CrewDraftDiffSummary
  error?: string
}

export interface GpuLockEntry {
  ticketId: string
  holder: string
  deskId?: string
  tool: string
  enqueuedAt: number
  acquiredAt?: number
}

export interface GpuLockSnapshot {
  concurrency: number
  active: GpuLockEntry[]
  queued: GpuLockEntry[]
}

export type DirectorNoteAnchorKind = 'timeline_frame' | 'shot_card' | 'draft_diff'
export type DirectorNoteStatus = 'open' | 'dispatched' | 'resolved'

export interface DirectorNote {
  noteId: string
  anchorKind: DirectorNoteAnchorKind
  stage: string
  timecodeSec?: number
  clipId?: string
  track?: string
  shotId?: string
  takeId?: string
  nodeId?: string
  draftToken?: string
  comment: string
  frameDataUrl?: string
  deskId?: string
  status: DirectorNoteStatus
  createdAt: number
  updatedAt: number
}

export interface DirectorNoteInput {
  anchorKind?: DirectorNoteAnchorKind
  stage?: string
  timecodeSec?: number
  clipId?: string
  track?: string
  shotId?: string
  takeId?: string
  nodeId?: string
  draftToken?: string
  comment: string
  frameDataUrl?: string
  deskId?: string
}

export interface CrewStateSnapshot {
  desks: CrewDeskSession[]
  maxDesks: number
  gpuLock: GpuLockSnapshot
  notes: DirectorNote[]
}

export const CREW_ROLE_DEFAULTS: Record<
  CrewRole,
  { groups: string; isolationMode: CrewIsolationMode; color: string; titleZh: string; titleEn: string }
> = {
  director: {
    groups: 'all',
    isolationMode: 'live',
    color: '#a855f7',
    titleZh: '总导演',
    titleEn: 'Director'
  },
  storyboard: {
    groups: 'studio',
    isolationMode: 'live',
    color: '#38bdf8',
    titleZh: '分镜师',
    titleEn: 'Storyboard'
  },
  producer: {
    groups: 'studio,media',
    isolationMode: 'live',
    color: '#f59e0b',
    titleZh: '制片渲染',
    titleEn: 'Producer'
  },
  editor: {
    groups: 'edit,export,media',
    isolationMode: 'draft',
    color: '#22c55e',
    titleZh: '主剪辑',
    titleEn: 'Editor'
  },
  race: {
    groups: 'edit,media',
    isolationMode: 'draft',
    color: '#ec4899',
    titleZh: '赛马B版',
    titleEn: 'Race Alt'
  },
  qa: {
    groups: 'edit,export,system',
    isolationMode: 'live',
    color: '#14b8a6',
    titleZh: '质检审片',
    titleEn: 'QA Review'
  },
  custom: {
    groups: 'edit,studio,media,export,system',
    isolationMode: 'live',
    color: '#60a5fa',
    titleZh: '自定义工位',
    titleEn: 'Custom Desk'
  }
}
