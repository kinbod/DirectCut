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

export interface CrewQueuedPrompt {
  queueId: string
  prompt: string
  createdAt: number
  noteIds?: string[]
}

export interface CrewProjectMetrics {
  clipCount: number
  captionCount: number
  shotCount: number
  durationSec: number
  playheadSec?: number
}

export interface CrewTurnSummary {
  turnIndex: number
  startedAt: number
  finishedAt: number
  durationMs: number
  exitCode: number | null
  toolCalls: string[]
  clipsDelta?: number
  captionsDelta?: number
  shotsDelta?: number
  durationDeltaSec?: number
  anchorTimecodeSec?: number
  headline: string
}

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
  sessionId?: string
  turnCount?: number
  queuedPrompts?: CrewQueuedPrompt[]
  turnSummaries?: CrewTurnSummary[]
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

export interface CrewSendPromptOptions {
  agentId?: string
  model?: string
  dryRun?: boolean
  queueIfBusy?: boolean
  noteIds?: string[]
}

export interface CrewSendPromptResult {
  ok: boolean
  desk?: CrewDeskSession
  queued?: boolean
  queueId?: string
  queueLength?: number
  error?: string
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
  lockFilePath?: string
}

export type DirectorNoteAnchorKind = 'timeline_frame' | 'shot_card' | 'draft_diff'
export type DirectorNoteStatus = 'open' | 'dispatched' | 'resolved'
export type DirectorAnnotationShapeKind = 'rect' | 'ellipse' | 'arrow'

export interface DirectorAnnotationShape {
  kind: DirectorAnnotationShapeKind
  /** 归一化坐标 [0, 1] */
  x1: number
  y1: number
  x2: number
  y2: number
  color?: string
}

export interface NormalizedRoiBox {
  x: number
  y: number
  w: number
  h: number
}

export interface DirectorNoteStorageInfo {
  dir: string
  defaultDir: string
  isCustom: boolean
  isolated: boolean
}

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
  annotatedFramePath?: string
  annotations?: DirectorAnnotationShape[]
  roi?: NormalizedRoiBox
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
  annotations?: DirectorAnnotationShape[]
  roi?: NormalizedRoiBox
  deskId?: string
}

export type CrewMemoryScope = 'global' | 'project'

export interface CrewMemoryProposal {
  proposalId: string
  scope: CrewMemoryScope
  entry: string
  reason?: string
  deskId?: string
  createdAt: number
}

export interface CrewMemorySnapshot {
  globalPath: string
  projectPath: string
  globalContent: string
  projectContent: string
  proposals: CrewMemoryProposal[]
  isolated: boolean
}

export interface CrewInboxItem {
  id: string
  kind: 'needs_you' | 'open_note' | 'memory_proposal'
  title: string
  body: string
  createdAt: number
  deskId?: string
  deskRole?: CrewRole
  deskColor?: string
  noteId?: string
  proposalId?: string
  scope?: CrewMemoryScope
  approvalId?: string
  timecodeSec?: number
  framePreviewUrl?: string
  annotatedFramePath?: string
  roi?: NormalizedRoiBox
}

export interface CrewStateSnapshot {
  desks: CrewDeskSession[]
  maxDesks: number
  gpuLock: GpuLockSnapshot
  notes: DirectorNote[]
  notesStorage?: DirectorNoteStorageInfo
  memory?: CrewMemorySnapshot
  inboxCount?: number
}

export type CrewPresetId = 'h3_3desk_studio' | 'h3_4desk_race'

export interface CrewPromptTemplateItem {
  id: string
  role: CrewRole
  labelZh: string
  labelEn: string
  promptZh: string
  promptEn: string
}

export const CREW_PROMPT_TEMPLATES: readonly CrewPromptTemplateItem[] = [
  {
    id: 'tpl_script_h3',
    role: 'storyboard',
    labelZh: '分镜与门禁模板',
    labelEn: 'Storyboard & Lint',
    promptZh:
      '把当前主题拆成 3 个竖屏 9:16 分镜并写入工程：① 单镜口播严格压在 12 秒 50–55 字，全用清晰口语短句；② 画面提示词严禁油光词（dewy/glossy）和逆光大窗词，改用前侧漫射自然光与哑光自然肤质；③ 写完立即调用 lint_h3_prompt 检查并停下等导演按 C 批注确认，不调用显卡。',
    promptEn:
      'Break the topic into 3 vertical 9:16 shots: (1) keep spoken dialogue concise for natural pacing; (2) avoid oily/glossy skin or strong backlit window cues, using soft front-side daylight and semi-matte natural skin; (3) run lint_h3_prompt and wait for director review before any GPU render.'
  },
  {
    id: 'tpl_render_h3',
    role: 'producer',
    labelZh: '显卡串行渲染模板',
    labelEn: 'Serial GPU Render',
    promptZh:
      '按已确认分镜串行渲染素材：① 确认参考图已自动预缩至 <=1024px（16px 对齐），按本机显卡档位（6G–24G）调用 render_shot_draft；② 每镜出片后调用 look_at_media 抽帧检查曝光与口型，异常镜标红并向导演汇报。',
    promptEn:
      'Render approved shots serially via GpuSerialMutex: (1) ensure reference images are <=1024px 16px-aligned and use the configured VRAM preset; (2) inspect frames with look_at_media and flag any exposure or sync anomaly to the director.'
  },
  {
    id: 'tpl_edit_deliver',
    role: 'editor',
    labelZh: '自动剪辑交付模板',
    labelEn: 'Auto-Edit & Deliver',
    promptZh:
      '在当前隔离 ?draft= 沙箱内完成精剪交付：① 用 studio_shots_to_timeline 或 add_clip 顺序上轨，配 WGSL 转场与顶部安全区（y=0.13）中文动效标；② 用 get_frame 与 get_scopes 抽检构图安全区与亮度；③ 完成后汇报等待导演对比合入，并导出 -14.0 LUFS 母带过 verify_export_qa。',
    promptEn:
      'Edit inside this isolated ?draft= sandbox: (1) place clips with WGSL transitions and safe-area titles (y=0.13); (2) inspect frames with get_frame and get_scopes; (3) summarize changes for director merge, then export -14.0 LUFS master and run verify_export_qa.'
  }
] as const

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
