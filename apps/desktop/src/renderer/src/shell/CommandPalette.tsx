// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  DetectedLocalModels,
  MagicConfig,
  MagicEffort,
  MagicProviderKind,
  MagicRunResult
} from '../../../preload/index.d'
import { readBrandStorage, writeBrandStorage } from '../../../shared/brand'
import { stripMagicHistoryForRollback } from '../../../shared/magicLoopHelpers'
import { StudioIcon, type StudioIconName } from '../components/Icons'
import { PromptTextarea } from '../components/PromptInput'
import type { AppLanguage } from '../i18n'
import { getExtraTranslations } from '../i18nExtra'
import { kbd } from './kbd'
import {
  agentColor,
  parseProjectSafe,
  prefersReducedMotion,
  synthesizeShowPlanFromProjects,
  type MagicNotePayload,
  type MagicShowPlan,
  type MagicStageEvent
} from '../types/magicAnim'
import type { MagicHistoryEntry, Project } from '../types/project'

export interface CommandPaletteAction {
  id: string
  category: string
  label: string
  hint?: string
  shortcut?: string
  keywords?: string
  icon?: StudioIconName
  run: () => void | Promise<void>
}

export interface CommandPaletteProps {
  open: boolean
  initialMagicMode?: boolean
  initialQuery?: string
  language: AppLanguage
  actions: CommandPaletteAction[]
  // Magic AI integration (D5)
  project: Project
  playheadRef: React.MutableRefObject<number>
  selectedClipId: string | null
  swarmEnabled: boolean
  onClose: () => void
  onEnterEditStage: () => void
  onOpenMagicSettings: () => void
  onAutoEdit?: () => void
  onRecordHistory: (entry: MagicHistoryEntry) => void
  onToast: (msg: string, ms?: number) => void
  onMagicStageChange?: (ev: MagicStageEvent) => void
  onStartShowPlan?: (plan: MagicShowPlan) => void
  onMagicNote?: (note: MagicNotePayload) => void
}

const RECENT_CMDS_KEY = 'directcut.cmdkRecent.v1'
const EFFORT_STORAGE_KEY = 'directcut.magicEffort.v1'

type MagicEngineTier = 'local' | 'cli' | 'api'

function providerToEngineTier(p: MagicProviderKind): MagicEngineTier {
  if (p === 'fastpath') return 'local'
  if (p === 'claude-cli' || p === 'codex-cli') return 'cli'
  return 'api'
}

function loadRecentCmdIds(): string[] {
  try {
    const raw = readBrandStorage(RECENT_CMDS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 8) : []
  } catch {
    return []
  }
}

function recordRecentCmdId(id: string): void {
  const prev = loadRecentCmdIds().filter((x) => x !== id)
  const next = [id, ...prev].slice(0, 8)
  writeBrandStorage(RECENT_CMDS_KEY, JSON.stringify(next))
}

function loadStoredEffort(): MagicEffort {
  const v = readBrandStorage(EFFORT_STORAGE_KEY)
  if (v === 'low' || v === 'high') return v
  return 'medium'
}

const QUICK_MAGIC_PROMPTS: Array<{ labelZh: string; labelEn: string; promptZh: string; promptEn: string }> = [
  {
    labelZh: '一键去除气口静音',
    labelEn: 'Remove silences',
    promptZh: '切除当前时间轴里超过 0.45 秒的静音空白，并收拢间隙',
    promptEn: 'Remove silences longer than 0.45s across the timeline and close gaps'
  },
  {
    labelZh: '电影暖金胶片感',
    labelEn: 'Warm cinematic look',
    promptZh: '给 @selected 应用电影暖金风格，微提对比度与自然饱和度',
    promptEn: 'Apply a warm cinematic film grade to @selected with gentle contrast'
  },
  {
    labelZh: '相邻片段加 0.4s 叠化',
    labelEn: 'Add 0.4s dissolves',
    promptZh: '在 @track:V1 相邻片段接缝处添加 0.4 秒平滑叠化转场',
    promptEn: 'Add 0.4s smooth dissolve transitions between clips on @track:V1'
  },
  {
    labelZh: '工程体检并自动修复',
    labelEn: 'Health check & fix',
    promptZh: '对当前工程执行完整健康体检，自动修复黑场空隙与响度异常',
    promptEn: 'Run project health check and auto-fix black gaps and loudness issues'
  }
]

function fuzzyScore(text: string, query: string): number {
  const t = text.toLowerCase()
  const q = query.toLowerCase().trim()
  if (!q) return 1
  if (t.includes(q)) return 100 - t.indexOf(q)
  const tokens = q.split(/\s+/).filter(Boolean)
  if (tokens.every((tok) => t.includes(tok))) return 60
  let ti = 0
  let hits = 0
  for (let qi = 0; qi < q.length; qi++) {
    const idx = t.indexOf(q[qi], ti)
    if (idx < 0) return 0
    ti = idx + 1
    hits++
  }
  return hits > 0 ? 20 : 0
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  initialMagicMode = false,
  initialQuery = '',
  language,
  actions,
  project,
  playheadRef,
  selectedClipId,
  swarmEnabled,
  onClose,
  onEnterEditStage,
  onOpenMagicSettings,
  onAutoEdit,
  onRecordHistory,
  onToast,
  onMagicStageChange,
  onStartShowPlan,
  onMagicNote
}) => {
  const zh = language === 'zh-CN'
  const ex = getExtraTranslations(language)

  const [mode, setMode] = useState<'commands' | 'magic'>(initialMagicMode ? 'magic' : 'commands')
  const [query, setQuery] = useState('')
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [recentIds, setRecentIds] = useState<string[]>([])

  // Magic AI state
  const [magicPrompt, setMagicPrompt] = useState('')
  const [magicBusy, setMagicBusy] = useState(false)
  const [magicResult, setMagicResult] = useState<MagicRunResult | null>(null)
  const [magicConfig, setMagicConfig] = useState<MagicConfig>({
    provider: 'auto',
    baseUrl: '',
    apiKey: '',
    model: '',
    previewInDraft: true,
    swarmEnabled: true,
    effort: loadStoredEffort()
  })
  const [effort, setEffort] = useState<MagicEffort>(() => loadStoredEffort())
  const [detected, setDetected] = useState<DetectedLocalModels | null>(null)

  const cmdInputRef = useRef<HTMLInputElement>(null)
  const magicInputRef = useRef<HTMLTextAreaElement>(null)
  const activeDraftRef = useRef('')

  useEffect(() => {
    if (!open) return
    setMode(initialMagicMode ? 'magic' : 'commands')
    setQuery(initialMagicMode ? '' : initialQuery)
    setSelectedIdx(0)
    setRecentIds(loadRecentCmdIds())
    setMagicResult(null)
    window.setTimeout(() => {
      if (initialMagicMode) magicInputRef.current?.focus()
      else cmdInputRef.current?.focus()
    }, 20)
  }, [open, initialMagicMode, initialQuery])

  // Lazily load Magic config only when Magic mode is entered
  useEffect(() => {
    if (!open || mode !== 'magic') return
    void window.directCut?.getMagicConfig?.().then((cfg) => {
      if (cfg) {
        setMagicConfig(cfg)
        if (cfg.effort === 'low' || cfg.effort === 'medium' || cfg.effort === 'high') {
          setEffort(cfg.effort)
        }
      }
    })
    if (!detected) {
      void window.directCut?.detectLocalModels?.().then((res) => {
        if (res) setDetected(res)
      })
    }
    window.setTimeout(() => magicInputRef.current?.focus(), 20)
  }, [open, mode, detected])

  const handleClose = useCallback(() => {
    if (activeDraftRef.current) {
      void window.directCut?.discardMagicDraft?.(activeDraftRef.current)
      activeDraftRef.current = ''
    }
    if (magicBusy) {
      void window.directCut?.abortMagic?.()
      onMagicStageChange?.({ state: 'idle', worker: 'Magic AI', color: agentColor('Magic AI'), ghostClips: [] })
    }
    onClose()
  }, [magicBusy, onClose, onMagicStageChange])

  const filteredActions = useMemo(() => {
    const q = query.trim()
    if (!q) {
      const byId = new Map(actions.map((a) => [a.id, a]))
      const recentList = recentIds.map((id) => byId.get(id)).filter((x): x is CommandPaletteAction => Boolean(x))
      const recentSet = new Set(recentList.map((a) => a.id))
      return [...recentList, ...actions.filter((a) => !recentSet.has(a.id))]
    }
    return actions
      .map((a) => ({
        action: a,
        score: fuzzyScore(`${a.category} ${a.label} ${a.hint || ''} ${a.keywords || ''}`, q)
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.action)
  }, [actions, query, recentIds])

  useEffect(() => {
    setSelectedIdx(0)
  }, [query, mode])

  const executeCommand = useCallback(
    (act: CommandPaletteAction) => {
      recordRecentCmdId(act.id)
      onClose()
      void act.run()
    },
    [onClose]
  )

  const handleSaveMagicConfig = useCallback(async (patch: Partial<MagicConfig>) => {
    const updated = await window.directCut?.setMagicConfig?.(patch)
    if (updated) setMagicConfig(updated)
  }, [])

  const handleSelectEngineTier = useCallback(
    async (tier: MagicEngineTier) => {
      if (tier === 'local') {
        await handleSaveMagicConfig({ provider: 'fastpath' })
        return
      }
      if (tier === 'cli') {
        const curCli = magicConfig.provider === 'claude-cli' || magicConfig.provider === 'codex-cli' ? magicConfig.provider : null
        if (curCli && detected?.claudeCli && detected?.codexCli) {
          const next = curCli === 'claude-cli' ? 'codex-cli' : 'claude-cli'
          await handleSaveMagicConfig({ provider: next, baseUrl: '', model: next === 'claude-cli' ? 'claude' : 'codex' })
        } else if (detected?.claudeCli) {
          await handleSaveMagicConfig({ provider: 'claude-cli', baseUrl: '', model: 'claude' })
        } else if (detected?.codexCli) {
          await handleSaveMagicConfig({ provider: 'codex-cli', baseUrl: '', model: 'codex' })
        } else {
          await handleSaveMagicConfig({ provider: 'claude-cli', baseUrl: '', model: 'claude' })
        }
        return
      }
      if (detected && detected.ollama.length > 0 && !magicConfig.apiKey) {
        await handleSaveMagicConfig({ provider: 'ollama', baseUrl: 'http://127.0.0.1:11434/v1', model: detected.ollama[0] })
      } else {
        await handleSaveMagicConfig({ provider: magicConfig.apiKey ? 'openai' : 'auto' })
      }
    },
    [detected, handleSaveMagicConfig, magicConfig.apiKey, magicConfig.provider]
  )

  const handleRunMagic = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText ?? magicPrompt).trim()
      if (magicBusy) return
      if (!text) {
        if (onAutoEdit) {
          handleClose()
          onEnterEditStage()
          onAutoEdit()
        }
        return
      }
      if (activeDraftRef.current) {
        await window.directCut?.discardMagicDraft?.(activeDraftRef.current)
        activeDraftRef.current = ''
      }
      const baseSnap = project
      setMagicBusy(true)
      onEnterEditStage()
      onMagicStageChange?.({
        state: 'thinking',
        worker: 'Magic AI',
        color: agentColor('Magic AI'),
        activity: text.slice(0, 48)
      })
      try {
        const res = await window.directCut?.runMagic?.({
          prompt: text,
          playhead: playheadRef.current,
          selectedClipId: selectedClipId || undefined,
          previewInDraft: magicConfig.previewInDraft,
          effort
        })
        if (!res) {
          onMagicStageChange?.({ state: 'idle', worker: 'Magic AI', color: agentColor('Magic AI'), ghostClips: [] })
          return
        }
        setMagicResult(res)
        if (res.draftToken) {
          activeDraftRef.current = res.draftToken
          onMagicStageChange?.({
            state: res.diff?.ghostClips?.length ? 'thinking' : 'idle',
            worker: 'Magic AI',
            color: agentColor('Magic AI'),
            activity: ex.magicDraftReview,
            ghostClips: res.diff?.ghostClips || []
          })
        } else if (res.ok && res.appliedImmediately) {
          const summary = res.reply.split('\n')[0].slice(0, 120)
          const pendingHistory = {
            prompt: text,
            mode: res.mode,
            summary,
            beforeRoomJson: stripMagicHistoryForRollback(baseSnap)
          }
          const canShow = swarmEnabled && !prefersReducedMotion() && Boolean(onStartShowPlan)
          if (canShow && res.showPlan?.ops?.length) {
            onClose()
            onStartShowPlan?.({ ...res.showPlan, historyEntry: pendingHistory })
          } else if (canShow && res.diff?.finalRoomJson) {
            const finalProj = parseProjectSafe(res.diff.finalRoomJson)
            if (finalProj) {
              const synth = synthesizeShowPlanFromProjects(baseSnap, finalProj, {
                worker: 'Magic AI',
                color: agentColor('Magic AI'),
                summary,
                detail: res.reply
              })
              synth.historyEntry = pendingHistory
              onClose()
              onStartShowPlan?.(synth)
            } else {
              onRecordHistory({ id: crypto.randomUUID(), time: Date.now(), ...pendingHistory })
              onMagicStageChange?.({ state: 'done', worker: 'Magic AI', color: agentColor('Magic AI'), ghostClips: [] })
              onMagicNote?.({ agent: 'Magic AI', text: summary, detail: res.reply, changed: true, color: agentColor('Magic AI') })
            }
          } else {
            onRecordHistory({ id: crypto.randomUUID(), time: Date.now(), ...pendingHistory })
            onMagicStageChange?.({ state: 'done', worker: 'Magic AI', color: agentColor('Magic AI'), ghostClips: [] })
            onMagicNote?.({ agent: 'Magic AI', text: summary, detail: res.reply, changed: true, color: agentColor('Magic AI') })
          }
          setMagicPrompt('')
          onToast(`Magic AI: ${summary.slice(0, 60)}`)
        } else {
          onMagicStageChange?.({ state: 'idle', worker: 'Magic AI', color: agentColor('Magic AI'), ghostClips: [] })
        }
      } finally {
        setMagicBusy(false)
      }
    },
    [
      effort,
      ex.magicDraftReview,
      handleClose,
      magicBusy,
      magicConfig.previewInDraft,
      magicPrompt,
      onAutoEdit,
      onClose,
      onEnterEditStage,
      onMagicNote,
      onMagicStageChange,
      onRecordHistory,
      onStartShowPlan,
      onToast,
      playheadRef,
      project,
      selectedClipId,
      swarmEnabled
    ]
  )

  const handleApplyDraft = useCallback(async () => {
    const token = magicResult?.draftToken
    if (!token) return
    const res = await window.directCut?.commitMagicDraft?.(token, true)
    activeDraftRef.current = ''
    if (res?.ok) {
      const summary = (magicResult.reply || '').split('\n')[0].slice(0, 120)
      onRecordHistory({
        id: crypto.randomUUID(),
        time: Date.now(),
        prompt: magicPrompt.trim() || 'Magic Edit',
        mode: magicResult.mode,
        summary,
        beforeRoomJson: stripMagicHistoryForRollback(project)
      })
      setMagicResult(null)
      setMagicPrompt('')
      onClose()
      onMagicStageChange?.({ state: 'done', worker: 'Magic AI', color: agentColor('Magic AI'), ghostClips: [] })
      onToast(ex.magicDraftAppliedToast)
    } else {
      onToast(ex.magicDraftCommitFailed)
    }
  }, [ex.magicDraftAppliedToast, ex.magicDraftCommitFailed, magicPrompt, magicResult, onClose, onMagicStageChange, onRecordHistory, onToast, project])

  const handleDiscardDraft = useCallback(async () => {
    const token = magicResult?.draftToken
    if (token) {
      await window.directCut?.discardMagicDraft?.(token)
      activeDraftRef.current = ''
    }
    setMagicResult(null)
    onMagicStageChange?.({ state: 'idle', worker: 'Magic AI', color: agentColor('Magic AI'), ghostClips: [] })
    onToast(ex.magicDraftDiscardedToast)
  }, [ex.magicDraftDiscardedToast, magicResult, onMagicStageChange, onToast])

  if (!open) return null

  const activeTier = providerToEngineTier(magicConfig.provider)
  const cliAvailable = Boolean(detected?.claudeCli || detected?.codexCli)
  const apiAvailable = Boolean((detected?.ollama?.length ?? 0) > 0 || (detected?.lmstudio?.length ?? 0) > 0 || magicConfig.apiKey)
  const recentSet = new Set(recentIds)

  return (
    <div
      className="dc-cmdk-backdrop"
      data-testid="command-palette"
      data-shortcut-surface="modal"
      onClick={handleClose}
    >
      <div className="dc-cmdk-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {/* Mode Switcher Bar */}
        <div className="dc-cmdk-topbar">
          <div className="dc-cmdk-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'commands'}
              data-testid="cmdk-mode-commands"
              className={`dc-cmdk-mode-btn ${mode === 'commands' ? 'active' : ''}`}
              onClick={() => {
                setMode('commands')
                window.setTimeout(() => cmdInputRef.current?.focus(), 10)
              }}
            >
              <StudioIcon name="search" size={12} />
              <span>{zh ? '命令搜索' : 'Commands'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'magic'}
              data-testid="cmdk-mode-magic"
              className={`dc-cmdk-mode-btn ${mode === 'magic' ? 'active' : ''}`}
              onClick={() => setMode('magic')}
            >
              <StudioIcon name="spark" size={12} />
              <span>&gt; Magic AI</span>
            </button>
          </div>

          <div className="dc-cmdk-topbar-right">
            {mode === 'magic' && (
              <button
                type="button"
                className="tool-btn"
                onClick={() => {
                  handleClose()
                  onOpenMagicSettings()
                }}
              >
                <StudioIcon name="gear" size={12} />
                <span>{zh ? '模型设置' : 'Settings'}</span>
              </button>
            )}
            <kbd className="dc-kbd-chip mono">Esc</kbd>
          </div>
        </div>

        {/* Mode 1: Command Search */}
        {mode === 'commands' ? (
          <>
            <div className="dc-cmdk-input-row">
              <StudioIcon name="search" size={15} />
              <input
                ref={cmdInputRef}
                type="text"
                data-testid="cmdk-input"
                className="dc-cmdk-input"
                value={query}
                placeholder={
                  zh
                    ? '搜索阶段、命令或快捷键… 输入 ">" 开头直接交由 Magic AI 执行'
                    : 'Search stages, commands… Prefix with ">" to ask Magic AI'
                }
                onChange={(e) => {
                  const val = e.target.value
                  if (val.startsWith('>')) {
                    setMagicPrompt(val.slice(1).trimStart())
                    setQuery('')
                    setMode('magic')
                    return
                  }
                  setQuery(val)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    handleClose()
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setSelectedIdx((i) => Math.min(Math.max(0, filteredActions.length - 1), i + 1))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setSelectedIdx((i) => Math.max(0, i - 1))
                  } else if (e.key === 'Enter') {
                    e.preventDefault()
                    const target = filteredActions[selectedIdx]
                    if (target) {
                      executeCommand(target)
                    } else if (query.trim()) {
                      setMagicPrompt(query.trim())
                      setMode('magic')
                    }
                  }
                }}
              />
            </div>

            <div className="dc-cmdk-list" data-testid="cmdk-list">
              {filteredActions.length === 0 ? (
                <div className="dc-cmdk-empty">
                  <div>{zh ? '未找到匹配命令' : 'No matching commands'}</div>
                  {query.trim() && (
                    <button
                      type="button"
                      className="pill-btn prominent"
                      style={{ marginTop: 8 }}
                      onClick={() => {
                        setMagicPrompt(query.trim())
                        setMode('magic')
                      }}
                    >
                      <StudioIcon name="spark" size={12} />
                      <span>
                        {zh ? `交给 Magic AI 执行：“${query.trim()}”` : `Send to Magic AI: "${query.trim()}"`}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                filteredActions.slice(0, 28).map((act, idx) => {
                  const isRecent = !query.trim() && recentSet.has(act.id)
                  return (
                    <button
                      key={act.id}
                      type="button"
                      className={`dc-cmdk-item ${idx === selectedIdx ? 'active' : ''}`}
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => executeCommand(act)}
                    >
                      <span className="dc-cmdk-item-icon">
                        <StudioIcon name={act.icon || 'bolt'} size={13} />
                      </span>
                      <span className="dc-cmdk-cat">{isRecent ? (zh ? '最近' : 'Recent') : act.category}</span>
                      <span className="dc-cmdk-label">{act.label}</span>
                      {act.hint && <span className="dc-cmdk-hint">{act.hint}</span>}
                      {act.shortcut && <kbd className="dc-kbd-chip mono">{kbd(act.shortcut)}</kbd>}
                    </button>
                  )
                })
              )}
            </div>

            <div className="dc-cmdk-footer">
              <span>{zh ? '↑↓ 选择 · Enter 执行 · 输入 > 切换 Magic AI' : '↑↓ Navigate · Enter Run · Type > for Magic AI'}</span>
              <span className="mono">{filteredActions.length} {zh ? '项命令' : 'commands'}</span>
            </div>
          </>
        ) : (
          /* Mode 2: Magic AI Orchestrator (D5) */
          <div className="dc-cmdk-magic-body" data-testid="cmdk-magic-panel">
            <div className="dc-cmdk-magic-controls">
              <div className="dc-seg-group" data-testid="magic-engine-mode">
                <button
                  type="button"
                  data-testid="magic-engine-local"
                  className={`dc-seg-btn ${activeTier === 'local' ? 'active' : ''}`}
                  onClick={() => void handleSelectEngineTier('local')}
                >
                  <span className="dc-sb-dot ok" />
                  <span>{zh ? '本地 Fastpath' : 'Local'}</span>
                </button>
                <button
                  type="button"
                  data-testid="magic-engine-cli"
                  className={`dc-seg-btn ${activeTier === 'cli' ? 'active' : ''}`}
                  onClick={() => void handleSelectEngineTier('cli')}
                >
                  <span className={`dc-sb-dot ${cliAvailable ? 'ok' : 'idle'}`} />
                  <span>{magicConfig.provider === 'codex-cli' ? 'Codex CLI' : 'Claude / Codex'}</span>
                </button>
                <button
                  type="button"
                  data-testid="magic-engine-api"
                  className={`dc-seg-btn ${activeTier === 'api' ? 'active' : ''}`}
                  onClick={() => void handleSelectEngineTier('api')}
                >
                  <span className={`dc-sb-dot ${apiAvailable ? 'ok' : 'idle'}`} />
                  <span>API / Ollama</span>
                </button>
              </div>

              <div className="dc-cmdk-magic-right-opts">
                <div className="dc-seg-group" data-testid="magic-effort-chip">
                  {(['low', 'medium', 'high'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      data-testid={`magic-effort-${lvl}`}
                      className={`dc-seg-btn mono ${effort === lvl ? 'active' : ''}`}
                      onClick={() => {
                        setEffort(lvl)
                        writeBrandStorage(EFFORT_STORAGE_KEY, lvl)
                        void handleSaveMagicConfig({ effort: lvl })
                      }}
                    >
                      {lvl === 'low' ? 'Low' : lvl === 'medium' ? 'Med' : 'High'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`tool-btn ${magicConfig.previewInDraft ? 'active' : ''}`}
                  onClick={() => void handleSaveMagicConfig({ previewInDraft: !magicConfig.previewInDraft })}
                  title={ex.magicDraftReview}
                >
                  {zh ? 'Draft 审阅' : 'Draft Review'}
                </button>
              </div>
            </div>

            <div className="dc-cmdk-magic-input-wrap">
              <PromptTextarea
                inputRef={magicInputRef}
                data-testid="magic-bar-input"
                className="dc-cmdk-magic-textarea"
                rows={3}
                disabled={magicBusy}
                lang={language}
                value={magicPrompt}
                placeholder={
                  zh
                    ? '用自然语言指挥剪辑（支持 @selected / @playhead / @track:V1），回车交由 Magic AI 并在剪辑台审阅 Draft…'
                    : 'Describe an edit in natural language (@selected, @playhead, @track:V1). Press Enter to run & review in Edit stage…'
                }
                onChange={setMagicPrompt}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    handleClose()
                  } else if (e.key === 'Backspace' && magicPrompt === '') {
                    setMode('commands')
                    window.setTimeout(() => cmdInputRef.current?.focus(), 10)
                  } else if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void handleRunMagic()
                  }
                }}
              />
              <div className="dc-cmdk-magic-submit-row">
                <div className="dc-cmdk-ideas-row">
                  {QUICK_MAGIC_PROMPTS.map((item) => (
                    <button
                      key={item.labelEn}
                      type="button"
                      className="dc-idea-chip"
                      onClick={() => setMagicPrompt(zh ? item.promptZh : item.promptEn)}
                    >
                      {zh ? item.labelZh : item.labelEn}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  data-testid="cmdk-magic-run"
                  className="dc-primary-action-btn"
                  disabled={magicBusy}
                  onClick={() => void handleRunMagic()}
                >
                  {magicBusy ? <span className="dc-mini-spinner" /> : <StudioIcon name="spark" size={12} />}
                  <span>{magicBusy ? (zh ? '编排中…' : 'Running…') : zh ? '执行 Magic AI' : 'Run Magic AI'}</span>
                </button>
              </div>
            </div>

            {magicResult && (
              <div className="dc-cmdk-magic-result" data-testid="cmdk-magic-result">
                <div className="dc-cmdk-magic-reply">{magicResult.reply}</div>
                {magicResult.draftToken && (
                  <div className="dc-cmdk-draft-bar">
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                      {zh ? '沙箱 Draft 已就绪，确认后原子写入时间线' : 'Sandbox Draft ready for atomic commit'}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="tool-btn" onClick={() => void handleDiscardDraft()}>
                        {zh ? '放弃 Draft' : 'Discard'}
                      </button>
                      <button
                        type="button"
                        data-testid="cmdk-magic-apply-draft"
                        className="dc-primary-action-btn"
                        onClick={() => void handleApplyDraft()}
                      >
                        {zh ? '应用到时间线' : 'Apply Draft'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
