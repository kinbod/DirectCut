// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CREW_PROMPT_TEMPLATES,
  type CrewDeskSession,
  type CrewDraftComparisonResult,
  type CrewMemoryScope,
  type CrewMemorySnapshot,
  type CrewRole,
  type DirectorNote,
  type DirectorNoteStorageInfo
} from '../../../../shared/agentCrewTypes'
import type { ByoaAgentInfo } from '../studioTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
import { PromptTextarea } from '../../components/PromptInput'
import { FailureExplainCard, normalizeFailureCardData, type FailureCardData } from './FailureExplainCard'

export interface AgentCrewDrawerProps {
  lang?: UILanguage
  open: boolean
  projectSummary: string
  initialDeskId?: string
  onClose: () => void
  onRefreshWorkspace: () => Promise<void>
  onNotify: (msg: string, err?: boolean) => void
  onOpenAnnotate?: (deskId?: string) => void
  onOpenInbox?: () => void
  onJumpToTimecode?: (sec: number) => void
  onPreviewGhostClips?: (worker: string, color: string, ghostClips: Array<Record<string, unknown>>) => void
}

type DrawerTab = 'chat' | 'diff' | 'logs' | 'memory'

export const AgentCrewDrawer: React.FC<AgentCrewDrawerProps> = ({
  lang,
  open,
  projectSummary,
  initialDeskId,
  onClose,
  onRefreshWorkspace,
  onNotify,
  onOpenAnnotate,
  onOpenInbox,
  onJumpToTimecode,
  onPreviewGhostClips
}) => {
  const { t } = useStudioI18n(lang)

  const [agents, setAgents] = useState<ByoaAgentInfo[]>([])
  const [desks, setDesks] = useState<CrewDeskSession[]>([])
  const [maxDesks, setMaxDesks] = useState(4)
  const [notes, setNotes] = useState<DirectorNote[]>([])
  const [notesStorage, setNotesStorage] = useState<DirectorNoteStorageInfo | null>(null)
  const [memorySnap, setMemorySnap] = useState<CrewMemorySnapshot | null>(null)
  const [memoryScope, setMemoryScope] = useState<CrewMemoryScope>('global')
  const [memoryDraft, setMemoryDraft] = useState('')
  const [inboxCount, setInboxCount] = useState(0)
  const [activeDeskId, setActiveDeskId] = useState('')
  const [activeTab, setActiveTab] = useState<DrawerTab>('chat')
  const [selectedAgentId, setSelectedAgentId] = useState('codex')
  const [selectedModel, setSelectedModel] = useState('')
  const [prompt, setPrompt] = useState('')
  const [needsYouReply, setNeedsYouReply] = useState('')
  const [comparison, setComparison] = useState<CrewDraftComparisonResult | null>(null)
  const [busyAction, setBusyAction] = useState(false)
  const [deskFailure, setDeskFailure] = useState<FailureCardData | null>(null)
  const onNotifyRef = useRef(onNotify)
  onNotifyRef.current = onNotify
  const wasOpenRef = useRef(false)

  const applyCrewSnap = useCallback((crewSnap: Awaited<ReturnType<typeof window.directCutCrew.getState>>) => {
    setDesks(crewSnap.desks || [])
    setMaxDesks(crewSnap.maxDesks || 4)
    setNotes(crewSnap.notes || [])
    if (crewSnap.notesStorage) setNotesStorage(crewSnap.notesStorage)
    if (crewSnap.memory) setMemorySnap(crewSnap.memory)
    if (typeof crewSnap.inboxCount === 'number') setInboxCount(crewSnap.inboxCount)
    setActiveDeskId((prev) => {
      if (prev && (crewSnap.desks || []).some((d) => d.deskId === prev)) return prev
      return crewSnap.desks?.[0]?.deskId || ''
    })
  }, [])

  const refreshCrewState = useCallback(async () => {
    try {
      const crewSnap = await window.directCutCrew.getState()
      applyCrewSnap(crewSnap)
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : String(err), true)
    }
  }, [applyCrewSnap])

  const refreshAll = useCallback(async () => {
    try {
      const [agentList, crewSnap] = await Promise.all([
        window.directStudio.discoverByoaAgents(),
        window.directCutCrew.getState()
      ])
      setAgents(agentList)
      applyCrewSnap(crewSnap)
      const firstInstalled = agentList.find((a) => a.installed) || agentList[0]
      if (firstInstalled) {
        setSelectedAgentId((prev) =>
          agentList.some((x) => x.id === prev && x.installed) ? prev : firstInstalled.id
        )
      }
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : String(err), true)
    }
  }, [applyCrewSnap])

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      void refreshAll()
    }
    wasOpenRef.current = open
  }, [open, refreshAll])

  useEffect(() => {
    if (initialDeskId && desks.some((d) => d.deskId === initialDeskId)) {
      setActiveDeskId(initialDeskId)
    }
  }, [initialDeskId, desks])

  useEffect(() => {
    if (!window.directCutCrew?.onStateUpdated) return
    const off = window.directCutCrew.onStateUpdated((snap) => {
      applyCrewSnap(snap)
    })
    return off
  }, [applyCrewSnap])

  useEffect(() => {
    if (!memorySnap) return
    setMemoryDraft(memoryScope === 'global' ? memorySnap.globalContent : memorySnap.projectContent)
  }, [memorySnap, memoryScope])

  const activeAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || agents[0] || null,
    [agents, selectedAgentId]
  )

  useEffect(() => {
    if (activeAgent && activeAgent.defaultModels.length > 0) {
      setSelectedModel(activeAgent.defaultModels[0])
    }
  }, [activeAgent?.id])

  const activeDesk = useMemo(
    () => desks.find((d) => d.deskId === activeDeskId) || desks[0] || null,
    [desks, activeDeskId]
  )

  const pendingSpendApprovalId = useMemo(() => {
    const q = activeDesk?.pendingQuestion || ''
    const m = /SPEND_CONFIRMATION_REQUIRED[^:]*:\s*([A-Za-z0-9_-]+)/.exec(q)
    return m ? m[1] : ''
  }, [activeDesk?.pendingQuestion])

  useEffect(() => {
    if (activeDesk?.status !== 'error') {
      setDeskFailure(null)
      return
    }
    const errText = activeDesk.pendingQuestion || activeDesk.events.slice().reverse().find((e) => e.type === 'error')?.text || ''
    const fn = window.directCut?.explainRenderFailure
    if (!errText || !fn) {
      setDeskFailure(null)
      return
    }
    let cancelled = false
    void fn(errText, lang?.startsWith('en') ? 'en' : 'zh')
      .then((res) => {
        if (!cancelled && res) setDeskFailure(normalizeFailureCardData(res))
      })
      .catch(() => {
        if (!cancelled) setDeskFailure(null)
      })
    return () => {
      cancelled = true
    }
  }, [activeDesk?.deskId, activeDesk?.status, activeDesk?.pendingQuestion, activeDesk?.events.length, lang])

  const openNotes = useMemo(() => notes.filter((n) => n.status === 'open'), [notes])
  const draftDesks = useMemo(() => desks.filter((d) => Boolean(d.draftToken)), [desks])
  const queuedList = activeDesk?.queuedPrompts || []
  const turnSummaries = activeDesk?.turnSummaries || []
  const memoryProposals = memorySnap?.proposals || []

  const roleLabel = useCallback(
    (role: CrewRole) => {
      switch (role) {
        case 'director': return t('crewRoleDirector')
        case 'storyboard': return t('crewRoleStoryboard')
        case 'producer': return t('crewRoleProducer')
        case 'editor': return t('crewRoleEditor')
        case 'race': return t('crewRoleRace')
        case 'qa': return t('crewRoleQa')
        default: return t('crewRoleCustom')
      }
    },
    [t]
  )

  const statusLabel = useCallback(
    (st: CrewDeskSession['status']) => {
      switch (st) {
        case 'running': return t('crewStatusRunning')
        case 'waiting_gpu': return t('crewStatusWaitingGpu')
        case 'needs_you': return t('crewStatusNeedsYou')
        case 'done': return t('crewStatusDone')
        case 'error': return t('crewStatusError')
        default: return t('crewStatusIdle')
      }
    },
    [t]
  )

  const handleSpawn = async (role: CrewRole) => {
    setBusyAction(true)
    try {
      const res = await window.directCutCrew.spawnDesk({
        role,
        agentId: selectedAgentId,
        model: selectedModel
      })
      if (!res.ok || !res.desk) {
        onNotify(res.error || 'Failed to spawn desk', true)
        return
      }
      setActiveDeskId(res.desk.deskId)
      onNotify(t('crewNotifySpawned', { title: res.desk.title }))
      await refreshCrewState()
    } finally {
      setBusyAction(false)
    }
  }

  const handleSpawnPreset3Desk = async () => {
    if (!window.directCutCrew?.spawnPreset) return
    setBusyAction(true)
    try {
      const res = await window.directCutCrew.spawnPreset('h3_3desk_studio', {
        agentId: selectedAgentId,
        model: selectedModel
      })
      if (!res.ok && res.desks.length === 0) {
        onNotify(res.errors[0] || 'Failed to spawn preset desks', true)
        return
      }
      if (res.desks[0]) setActiveDeskId(res.desks[0].deskId)
      onNotify(t('crewNotifyPresetSpawned', { count: res.desks.length }))
      await refreshCrewState()
    } finally {
      setBusyAction(false)
    }
  }

  const handleRun = async () => {
    if (!prompt.trim()) return
    setBusyAction(true)
    try {
      let targetDesk = activeDesk
      if (!targetDesk) {
        const sp = await window.directCutCrew.spawnDesk({
          role: 'director',
          agentId: selectedAgentId,
          model: selectedModel
        })
        if (!sp.ok || !sp.desk) {
          onNotify(sp.error || t('byoaNotifyRunFail'), true)
          return
        }
        targetDesk = sp.desk
        setActiveDeskId(sp.desk.deskId)
      }
      const res = await window.directCutCrew.sendPrompt(
        targetDesk.deskId,
        prompt.trim(),
        projectSummary,
        { agentId: selectedAgentId, model: selectedModel, queueIfBusy: true }
      )
      setPrompt('')
      if (!res.ok && res.error) {
        onNotify(res.error, true)
      } else if (res.queued) {
        onNotify(t('crewNotifyQueued', { count: res.queueLength ?? 1 }), false)
      } else if (res.error) {
        onNotify(res.error, false)
      }
      await refreshCrewState()
    } finally {
      setBusyAction(false)
    }
  }

  const handleFlushQueue = async () => {
    if (!activeDesk || queuedList.length === 0) return
    setBusyAction(true)
    try {
      const res = await window.directCutCrew.flushQueue(activeDesk.deskId, { projectSummary })
      if (!res.ok && res.error) {
        onNotify(res.error, true)
      } else {
        onNotify(t('crewNotifyFlushed', { count: res.mergedCount }))
      }
      await refreshCrewState()
    } finally {
      setBusyAction(false)
    }
  }

  const handleResolveNeedsYou = async (approved: boolean) => {
    if (!activeDesk) return
    setBusyAction(true)
    try {
      if (pendingSpendApprovalId) {
        if (approved && window.directCut?.approveSpendRequest) {
          await window.directCut.approveSpendRequest(pendingSpendApprovalId)
        } else if (!approved && window.directCut?.rejectSpendRequest) {
          await window.directCut.rejectSpendRequest(pendingSpendApprovalId)
        }
      }
      const cleanReply = needsYouReply.trim()
      await window.directCutCrew.resolveNeedsYou(
        activeDesk.deskId,
        approved,
        cleanReply,
        projectSummary,
        { autoContinue: approved || Boolean(cleanReply) }
      )
      setNeedsYouReply('')
      await refreshCrewState()
    } finally {
      setBusyAction(false)
    }
  }

  const handleSaveMemory = async () => {
    if (!window.directCutCrew?.saveMemory) return
    setBusyAction(true)
    try {
      const next = await window.directCutCrew.saveMemory(memoryScope, memoryDraft)
      setMemorySnap(next)
      onNotify(t('crewMemorySaved'))
    } finally {
      setBusyAction(false)
    }
  }

  const handleCompare = async () => {
    if (draftDesks.length === 0) {
      onNotify(t('crewCompareEmpty'), false)
      return
    }
    const deskA = activeDesk?.draftToken ? activeDesk.deskId : draftDesks[0].deskId
    const deskB = draftDesks.find((d) => d.deskId !== deskA)?.deskId
    const res = await window.directCutCrew.compareDrafts(deskA, deskB)
    setComparison(res)
    setActiveTab('diff')
  }

  const handleMerge = async () => {
    if (!activeDesk?.draftToken) return
    setBusyAction(true)
    try {
      const loser = draftDesks.find((d) => d.deskId !== activeDesk.deskId)?.deskId
      const res = await window.directCutCrew.mergeDraft(activeDesk.deskId, {
        saveSnapshot: true,
        discardLoserDeskId: loser
      })
      if (!res.ok) {
        onNotify(res.error || 'Merge failed', true)
        return
      }
      onNotify(t('crewNotifyMerged'))
      await onRefreshWorkspace()
      await refreshCrewState()
    } finally {
      setBusyAction(false)
    }
  }

  const handleDispatchNotes = async () => {
    if (openNotes.length === 0) return
    let targetDeskId = activeDesk?.deskId
    if (!targetDeskId) {
      const sp = await window.directCutCrew.spawnDesk({
        role: 'editor',
        agentId: selectedAgentId,
        model: selectedModel
      })
      if (!sp.ok || !sp.desk) {
        onNotify(sp.error || 'Failed to spawn desk for notes', true)
        return
      }
      targetDeskId = sp.desk.deskId
      setActiveDeskId(targetDeskId)
    }
    const res = await window.directCutCrew.dispatchNotes(
      openNotes.map((n) => n.noteId),
      targetDeskId
    )
    onNotify(t('crewNotifyDispatched', { count: res.count }))
    await refreshCrewState()
  }

  if (!open) return null

  const deskEvents = activeDesk?.events || []
  const chatEvents = deskEvents.filter((e) => e.type !== 'log')

  return (
    <aside
      className="byoa-drawer"
      data-testid="drawer-byoa"
      style={{ width: 540, maxWidth: '94vw', display: 'flex', flexDirection: 'column' }}
    >
      <div className="panel-header">
        <span className="panel-title">
          <StudioIcon name="bot" size={14} /> {t('crewTitle')}
        </span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {onOpenInbox && (
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-crew-open-inbox"
              onClick={onOpenInbox}
            >
              <StudioIcon name="bell" size={12} /> {t('crewBtnInbox')}
              {inboxCount > 0 && (
                <span
                  style={{
                    marginLeft: 4,
                    padding: '0 5px',
                    borderRadius: 9,
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: 10,
                    fontWeight: 700
                  }}
                >
                  {inboxCount}
                </span>
              )}
            </button>
          )}
          {onOpenAnnotate && (
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-open-director-annotate"
              onClick={() => onOpenAnnotate(activeDesk?.deskId)}
            >
              <StudioIcon name="message" size={12} /> {t('crewBtnAnnotate')}
            </button>
          )}
          <button type="button" className="btn btn-xs" onClick={() => void refreshAll()}>
            {t('crewRefreshAgents')}
          </button>
          <button type="button" className="btn btn-xs" data-testid="btn-close-byoa" onClick={onClose}>
            {t('commonClose')}
          </button>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        {/* Left narrow desk rail */}
        <div
          data-testid="crew-desk-list"
          style={{
            width: 172,
            flexShrink: 0,
            borderRight: '1px solid var(--stroke)',
            display: 'flex',
            flexDirection: 'column',
            padding: 8,
            gap: 8,
            background: 'var(--sheet)'
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)' }}>
            {t('crewDesksTitle', { count: desks.length, max: maxDesks })}
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
            {desks.length === 0 ? (
              <div style={{ fontSize: 11, color: 'var(--text-faint)', padding: '8px 4px', lineHeight: 1.4 }}>
                {t('crewEmptyDesks')}
              </div>
            ) : (
              desks.map((d) => {
                const isActive = activeDesk?.deskId === d.deskId
                const qLen = d.queuedPrompts?.length || 0
                return (
                  <button
                    key={d.deskId}
                    type="button"
                    data-testid={`crew-desk-item-${d.deskId}`}
                    onClick={() => setActiveDeskId(d.deskId)}
                    style={{
                      textAlign: 'left',
                      padding: '6px 8px',
                      borderRadius: 7,
                      border: `1px solid ${isActive ? 'var(--accent)' : 'var(--stroke)'}`,
                      background: isActive ? 'var(--raised)' : 'var(--panel)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: d.color,
                          flexShrink: 0
                        }}
                      />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                        {d.title}
                      </span>
                      {qLen > 0 && (
                        <span style={{ fontSize: 9.5, color: 'var(--accent)', fontWeight: 700 }}>+{qLen}</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dim)' }}>
                      <span>{roleLabel(d.role)}</span>
                      <span style={{ color: d.status === 'needs_you' ? '#ef4444' : d.draftToken ? 'var(--accent)' : 'var(--text-faint)' }}>
                        {statusLabel(d.status)}
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
            <button
              type="button"
              className="btn btn-xs btn-accent"
              data-testid="btn-crew-spawn-preset-3desk"
              title={t('crewPreset3DeskTitle')}
              disabled={busyAction}
              onClick={() => void handleSpawnPreset3Desk()}
              style={{ width: '100%' }}
            >
              <StudioIcon name="layers" size={11} /> {t('crewPreset3Desk')}
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              <button type="button" className="btn btn-xs" data-testid="btn-crew-spawn-storyboard" disabled={busyAction} onClick={() => void handleSpawn('storyboard')}>
                {t('crewSpawnStoryboard')}
              </button>
              <button type="button" className="btn btn-xs" data-testid="btn-crew-spawn-editor" disabled={busyAction} onClick={() => void handleSpawn('editor')}>
                {t('crewSpawnEditor')}
              </button>
              <button type="button" className="btn btn-xs" data-testid="btn-crew-spawn-race" disabled={busyAction} onClick={() => void handleSpawn('race')}>
                {t('crewSpawnRace')}
              </button>
              <button type="button" className="btn btn-xs" data-testid="btn-crew-spawn-qa" disabled={busyAction} onClick={() => void handleSpawn('qa')}>
                {t('crewSpawnQa')}
              </button>
            </div>
          </div>
        </div>

        {/* Right main workspace */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', padding: 10, gap: 8 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <select
              className="select"
              data-testid="byoa-select-agent"
              style={{ width: 120 }}
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <select
              className="select"
              data-testid="byoa-select-model"
              style={{ width: 132 }}
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
            >
              {(activeAgent?.defaultModels || ['default']).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            {activeDesk && (
              <span className="status-pill" style={{ fontSize: 10, padding: '2px 6px' }}>
                {activeDesk.draftToken ? `Draft #${activeDesk.draftToken.slice(0, 4)}` : 'Live'}
              </span>
            )}
            {activeDesk?.sessionId && (
              <span
                className="status-pill"
                data-testid="crew-session-resume-badge"
                style={{ fontSize: 10, padding: '2px 6px' }}
                title={activeDesk.sessionId}
              >
                {t('crewSessionBadge')}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-crew-compare-drafts"
              onClick={() => void handleCompare()}
            >
              <StudioIcon name="gitBranch" size={11} /> {t('crewBtnCompare')}
            </button>
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-crew-merge-draft"
              disabled={!activeDesk?.draftToken || busyAction}
              onClick={() => void handleMerge()}
            >
              <StudioIcon name="check" size={11} /> {t('crewBtnMerge')}
            </button>
            {activeDesk && (
              <button
                type="button"
                className="btn btn-xs"
                data-testid="btn-crew-close-desk"
                onClick={async () => {
                  await window.directCutCrew.closeDesk(activeDesk.deskId)
                  await refreshCrewState()
                }}
              >
                <StudioIcon name="trash" size={11} /> {t('crewBtnCloseDesk')}
              </button>
            )}
          </div>

          {activeDesk?.status === 'needs_you' && (
            <div
              data-testid="crew-needs-you-banner"
              style={{
                padding: '7px 8px',
                borderRadius: 6,
                border: '1px solid rgba(239, 68, 68, 0.55)',
                background: 'rgba(239, 68, 68, 0.12)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700 }}>{t('crewNeedsYouTitle')}</div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{activeDesk.pendingQuestion}</div>
              <input
                type="text"
                className="input"
                data-testid="input-crew-needs-you-reply"
                style={{ width: '100%', fontSize: 11 }}
                placeholder={t('crewNeedsYouReplyPlaceholder')}
                value={needsYouReply}
                onChange={(e) => setNeedsYouReply(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && needsYouReply.trim()) {
                    e.preventDefault()
                    void handleResolveNeedsYou(true)
                  }
                }}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-xs btn-accent"
                  data-testid="btn-crew-approve"
                  disabled={busyAction}
                  onClick={() => void handleResolveNeedsYou(true)}
                >
                  {needsYouReply.trim() ? t('crewNeedsYouReplySend') : t('crewApprove')}
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  data-testid="btn-crew-decline"
                  disabled={busyAction}
                  onClick={() => void handleResolveNeedsYou(false)}
                >
                  {t('crewDecline')}
                </button>
              </div>
            </div>
          )}

          {activeDesk?.status === 'error' && deskFailure && (
            <FailureExplainCard
              lang={lang}
              failure={deskFailure}
              compact
              onDismiss={() => setDeskFailure(null)}
            />
          )}

          {/* 4-Tab body */}
          <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--stroke)', paddingBottom: 6 }}>
            <button
              type="button"
              className={`btn btn-xs ${activeTab === 'chat' ? 'btn-accent' : ''}`}
              data-testid="crew-tab-chat"
              onClick={() => setActiveTab('chat')}
            >
              {t('crewTabChat')}
            </button>
            <button
              type="button"
              className={`btn btn-xs ${activeTab === 'diff' ? 'btn-accent' : ''}`}
              data-testid="crew-tab-diff"
              onClick={() => setActiveTab('diff')}
            >
              {t('crewTabDiff')}
            </button>
            <button
              type="button"
              className={`btn btn-xs ${activeTab === 'logs' ? 'btn-accent' : ''}`}
              data-testid="crew-tab-logs"
              onClick={() => setActiveTab('logs')}
            >
              {t('crewTabLogs')}
            </button>
            <button
              type="button"
              className={`btn btn-xs ${activeTab === 'memory' ? 'btn-accent' : ''}`}
              data-testid="crew-tab-memory"
              onClick={() => setActiveTab('memory')}
            >
              {t('crewTabMemory')}
              {memoryProposals.length > 0 && ` (${memoryProposals.length})`}
            </button>
          </div>

          <div
            className="byoa-log-box"
            data-testid={`crew-panel-${activeTab}`}
            style={{ flex: 1, minHeight: 150, overflowY: 'auto' }}
          >
            {activeTab === 'chat' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {chatEvents.length === 0 ? (
                  <span style={{ color: 'var(--text-faint)' }}>{t('byoaStreamEmpty')}</span>
                ) : (
                  chatEvents.map((ev, i) => (
                    <div key={i} className={`byoa-log-line ${ev.type}`}>
                      <span style={{ opacity: 0.65 }}>[{ev.type}]</span> {ev.text}
                    </div>
                  ))
                )}
                {turnSummaries.length > 0 && (
                  <div
                    data-testid="crew-turn-summary-list"
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTop: '1px dashed var(--stroke)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5
                    }}
                  >
                    {turnSummaries.slice(-3).map((ts) => (
                      <div
                        key={ts.turnIndex}
                        data-testid={`crew-turn-summary-${ts.turnIndex}`}
                        style={{
                          padding: '6px 8px',
                          borderRadius: 6,
                          border: '1px solid var(--stroke)',
                          background: 'var(--panel)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, fontWeight: 700 }}>
                          <span>{t('crewTurnSummaryTitle')} · {ts.headline}</span>
                          {typeof ts.anchorTimecodeSec === 'number' && onJumpToTimecode && (
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() => onJumpToTimecode(ts.anchorTimecodeSec!)}
                            >
                              {t('crewTurnJumpTc')}
                            </button>
                          )}
                        </div>
                        {ts.toolCalls.length > 0 && (
                          <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>
                            {ts.toolCalls.slice(0, 6).join(', ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'diff' && (
              !comparison?.ok ? (
                <span style={{ color: 'var(--text-faint)' }}>{t('crewNoDraftDiff')}</span>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[comparison.diffA, comparison.diffB].filter(Boolean).map((item, idx) => (
                    <div
                      key={item?.token || idx}
                      style={{
                        padding: 8,
                        borderRadius: 6,
                        border: '1px solid var(--stroke)',
                        background: 'var(--panel)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 11 }}>
                        {item?.deskId || `Draft ${idx === 0 ? 'A' : 'B'}`} · #{item?.token?.slice(0, 6)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                        {t('crewDiffSummary', {
                          added: item?.addedCount ?? 0,
                          removed: item?.removedCount ?? 0,
                          modified: item?.modifiedCount ?? 0,
                          delta: Number(item?.durationDeltaSec ?? 0).toFixed(2)
                        })}
                      </div>
                      {onPreviewGhostClips && item?.ghostClips && item.ghostClips.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() => onPreviewGhostClips(item.deskId || 'Draft', '#38bdf8', item.ghostClips || [])}
                        >
                          {t('crewPreviewGhost')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}

            {activeTab === 'logs' && (
              deskEvents.length === 0 ? (
                <span style={{ color: 'var(--text-faint)' }}>{t('byoaStreamEmpty')}</span>
              ) : (
                deskEvents.map((ev, i) => (
                  <div key={i} className={`byoa-log-line ${ev.type}`}>
                    <span style={{ opacity: 0.65 }}>[{ev.type}]</span> {ev.text}
                  </div>
                ))
              )
            )}

            {activeTab === 'memory' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {memoryProposals.length > 0 && (
                  <div
                    data-testid="crew-memory-proposals"
                    style={{
                      padding: 8,
                      borderRadius: 6,
                      border: '1px solid rgba(245, 158, 11, 0.45)',
                      background: 'rgba(245, 158, 11, 0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 700 }}>
                      {t('crewMemoryProposalsTitle', { count: memoryProposals.length })}
                    </div>
                    {memoryProposals.map((p) => (
                      <div
                        key={p.proposalId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          fontSize: 11
                        }}
                      >
                        <span style={{ flex: 1, wordBreak: 'break-word' }}>
                          [{p.scope}] {p.entry}
                        </span>
                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-xs btn-accent"
                            data-testid={`btn-mem-accept-${p.proposalId}`}
                            onClick={async () => {
                              await window.directCutCrew.acceptMemory(p.proposalId)
                              onNotify(t('crewMemoryAccepted'))
                              await refreshCrewState()
                            }}
                          >
                            {t('crewMemoryAccept')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs"
                            data-testid={`btn-mem-reject-${p.proposalId}`}
                            onClick={async () => {
                              await window.directCutCrew.rejectMemory(p.proposalId)
                              onNotify(t('crewMemoryRejected'))
                              await refreshCrewState()
                            }}
                          >
                            {t('crewMemoryReject')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`btn btn-xs ${memoryScope === 'global' ? 'btn-accent' : ''}`}
                    data-testid="btn-crew-memory-scope-global"
                    onClick={() => setMemoryScope('global')}
                  >
                    {t('crewMemoryGlobalTab')}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${memoryScope === 'project' ? 'btn-accent' : ''}`}
                    data-testid="btn-crew-memory-scope-project"
                    onClick={() => setMemoryScope('project')}
                  >
                    {t('crewMemoryProjectTab')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs btn-accent"
                    data-testid="btn-crew-memory-save"
                    style={{ marginLeft: 'auto' }}
                    disabled={busyAction}
                    onClick={() => void handleSaveMemory()}
                  >
                    {t('crewMemorySave')}
                  </button>
                </div>

                <PromptTextarea
                  className="textarea"
                  data-testid="textarea-crew-memory"
                  style={{ minHeight: 118, fontFamily: 'var(--font-mono)', fontSize: 11 }}
                  placeholder={t('crewMemoryPlaceholder')}
                  value={memoryDraft}
                  onChange={setMemoryDraft}
                />

                {/* Director Note PNG Storage Dir quick setting */}
                <div
                  style={{
                    paddingTop: 6,
                    borderTop: '1px solid var(--stroke)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, color: 'var(--text-dim)' }}>
                    <span>{t('crewNotesStorageLabel')}</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn-xs"
                        data-testid="btn-memory-storage-browse"
                        disabled={notesStorage?.isolated}
                        onClick={async () => {
                          const r = await window.directCutCrew.pickNotesStorageDir()
                          if (r?.storage) setNotesStorage(r.storage)
                        }}
                      >
                        {t('crewNotesStorageBrowse')}
                      </button>
                      {notesStorage?.isCustom && (
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={async () => {
                            const info = await window.directCutCrew.setNotesStorage('')
                            setNotesStorage(info)
                          }}
                        >
                          {t('crewNotesStorageReset')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: 'var(--text-faint)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                    title={notesStorage?.isolated ? t('crewNotesStorageIsolated') : notesStorage?.dir || ''}
                  >
                    {notesStorage?.isolated ? t('crewNotesStorageIsolated') : notesStorage?.dir || notesStorage?.defaultDir || '...'}
                  </div>
                </div>
              </div>
            )}
          </div>

          {openNotes.length > 0 && (
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-crew-dispatch-notes"
              onClick={() => void handleDispatchNotes()}
              style={{ alignSelf: 'flex-start' }}
            >
              <StudioIcon name="flag" size={11} /> {t('crewBtnDispatchNotes', { count: openNotes.length })}
            </button>
          )}

          {/* Follow-up Queue Strip (with Merge All Queued button) */}
          {activeDesk && queuedList.length > 0 && (
            <div
              data-testid="crew-queue-strip"
              style={{
                padding: '6px 8px',
                borderRadius: 7,
                border: '1px solid var(--stroke)',
                background: 'var(--sheet)',
                display: 'flex',
                flexDirection: 'column',
                gap: 5
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-dim)' }}>
                  {t('crewQueueHeader', { count: queuedList.length })}
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-xs btn-accent"
                    data-testid="btn-crew-flush-queue"
                    disabled={busyAction}
                    onClick={() => void handleFlushQueue()}
                  >
                    {t('crewQueueFlush')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="btn-crew-clear-queue"
                    disabled={busyAction}
                    onClick={async () => {
                      await window.directCutCrew.clearQueue(activeDesk.deskId)
                      await refreshCrewState()
                    }}
                  >
                    {t('crewQueueClear')}
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 74, overflowY: 'auto' }}>
                {queuedList.map((q, idx) => (
                  <div
                    key={q.queueId}
                    data-testid={`crew-queued-item-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 10.5,
                      color: 'var(--text-dim)'
                    }}
                  >
                    <span style={{ opacity: 0.6 }}>{idx + 1}.</span>
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {q.prompt}
                    </span>
                    <button
                      type="button"
                      className="btn btn-xs"
                      style={{ padding: '0 5px', minWidth: 18 }}
                      onClick={async () => {
                        await window.directCutCrew.removeQueued(activeDesk.deskId, q.queueId)
                        await refreshCrewState()
                      }}
                    >
                      x
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{t('crewPromptTplTitle')}</span>
              {CREW_PROMPT_TEMPLATES.map((tpl) => {
                const label =
                  tpl.id === 'tpl_script_h3'
                    ? t('crewTplScriptLabel')
                    : tpl.id === 'tpl_render_h3'
                      ? t('crewTplRenderLabel')
                      : t('crewTplEditLabel')
                const isEn = Boolean(lang?.startsWith('en'))
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className="btn btn-xs"
                    data-testid={`btn-crew-tpl-${tpl.id}`}
                    style={{ fontSize: 10, padding: '1px 6px' }}
                    onClick={() => setPrompt(isEn ? tpl.promptEn : tpl.promptZh)}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            <PromptTextarea
              className="textarea"
              data-testid="crew-prompt-input"
              style={{ minHeight: 68 }}
              placeholder={t('crewPromptPlaceholder')}
              value={prompt}
              onChange={setPrompt}
            />
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-accent"
                data-testid="btn-byoa-run"
                style={{ flex: 1 }}
                disabled={busyAction || !prompt.trim()}
                onClick={() => void handleRun()}
              >
                <StudioIcon name={activeDesk?.status === 'running' ? 'layers' : 'play'} size={12} />{' '}
                {activeDesk?.status === 'running' ? t('crewBtnQueueSend') : t('byoaBtnRun')}
              </button>
              {activeDesk?.status === 'running' && (
                <button
                  type="button"
                  className="btn"
                  data-testid="btn-byoa-stop"
                  onClick={async () => {
                    await window.directCutCrew.cancelDesk(activeDesk.deskId)
                    onNotify(t('byoaNotifyCancelled'))
                    await refreshCrewState()
                  }}
                >
                  <StudioIcon name="stop" size={12} /> {t('byoaBtnStop')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}
