// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  CrewDeskSession,
  CrewDraftComparisonResult,
  CrewRole,
  DirectorNote
} from '../../../../shared/agentCrewTypes'
import type { ByoaAgentInfo } from '../studioTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
import { FailureExplainCard, normalizeFailureCardData, type FailureCardData } from './FailureExplainCard'

export interface AgentCrewDrawerProps {
  lang?: UILanguage
  open: boolean
  projectSummary: string
  onClose: () => void
  onRefreshWorkspace: () => Promise<void>
  onNotify: (msg: string, err?: boolean) => void
  onOpenAnnotate?: (deskId?: string) => void
  onPreviewGhostClips?: (worker: string, color: string, ghostClips: Array<Record<string, unknown>>) => void
}

type DrawerTab = 'chat' | 'diff' | 'logs'

export const AgentCrewDrawer: React.FC<AgentCrewDrawerProps> = ({
  lang,
  open,
  projectSummary,
  onClose,
  onRefreshWorkspace,
  onNotify,
  onOpenAnnotate,
  onPreviewGhostClips
}) => {
  const { t } = useStudioI18n(lang)

  const [agents, setAgents] = useState<ByoaAgentInfo[]>([])
  const [desks, setDesks] = useState<CrewDeskSession[]>([])
  const [maxDesks, setMaxDesks] = useState(4)
  const [notes, setNotes] = useState<DirectorNote[]>([])
  const [activeDeskId, setActiveDeskId] = useState('')
  const [activeTab, setActiveTab] = useState<DrawerTab>('chat')
  const [selectedAgentId, setSelectedAgentId] = useState('codex')
  const [selectedModel, setSelectedModel] = useState('')
  const [prompt, setPrompt] = useState('')
  const [comparison, setComparison] = useState<CrewDraftComparisonResult | null>(null)
  const [busyAction, setBusyAction] = useState(false)
  const [deskFailure, setDeskFailure] = useState<FailureCardData | null>(null)

  const refreshAll = useCallback(async () => {
    try {
      const [agentList, crewSnap] = await Promise.all([
        window.directStudio.discoverByoaAgents(),
        window.directCutCrew.getState()
      ])
      setAgents(agentList)
      setDesks(crewSnap.desks || [])
      setMaxDesks(crewSnap.maxDesks || 4)
      setNotes(crewSnap.notes || [])
      const firstInstalled = agentList.find((a) => a.installed) || agentList[0]
      if (firstInstalled) {
        setSelectedAgentId((prev) =>
          agentList.some((x) => x.id === prev && x.installed) ? prev : firstInstalled.id
        )
      }
      setActiveDeskId((prev) => {
        if (prev && (crewSnap.desks || []).some((d) => d.deskId === prev)) return prev
        return crewSnap.desks?.[0]?.deskId || ''
      })
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true)
    }
  }, [onNotify])

  useEffect(() => {
    if (!open) return
    void refreshAll()
  }, [open, refreshAll])

  useEffect(() => {
    if (!window.directCutCrew?.onStateUpdated) return
    const off = window.directCutCrew.onStateUpdated((snap) => {
      setDesks(snap.desks || [])
      setMaxDesks(snap.maxDesks || 4)
      setNotes(snap.notes || [])
      setActiveDeskId((prev) => {
        if (prev && (snap.desks || []).some((d) => d.deskId === prev)) return prev
        return snap.desks?.[0]?.deskId || ''
      })
    })
    return off
  }, [])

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

  const openNotes = useMemo(
    () => notes.filter((n) => n.status === 'open'),
    [notes]
  )

  const draftDesks = useMemo(
    () => desks.filter((d) => Boolean(d.draftToken)),
    [desks]
  )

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
      await refreshAll()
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
        { agentId: selectedAgentId, model: selectedModel }
      )
      setPrompt('')
      if (!res.ok && res.error) {
        onNotify(res.error, true)
      } else if (res.error) {
        onNotify(res.error, false)
      }
      await refreshAll()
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
      await refreshAll()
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
    await refreshAll()
  }

  if (!open) return null

  const deskEvents = activeDesk?.events || []
  const chatEvents = deskEvents.filter((e) => e.type !== 'log')

  return (
    <aside
      className="byoa-drawer"
      data-testid="drawer-byoa"
      style={{ width: 520, maxWidth: '94vw', display: 'flex', flexDirection: 'column' }}
    >
      <div className="panel-header">
        <span className="panel-title">
          <StudioIcon name="bot" size={14} /> {t('crewTitle')}
        </span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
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
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {d.title}
                      </span>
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

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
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
              <span
                className="status-pill"
                style={{ fontSize: 10, padding: '2px 6px' }}
              >
                {activeDesk.draftToken ? `Draft #${activeDesk.draftToken.slice(0, 4)}` : 'Live'}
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
                  await refreshAll()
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
                padding: '6px 8px',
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
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-xs"
                  data-testid="btn-crew-approve"
                  onClick={async () => {
                    if (pendingSpendApprovalId && window.directCut?.approveSpendRequest) {
                      await window.directCut.approveSpendRequest(pendingSpendApprovalId)
                    }
                    await window.directCutCrew.resolveNeedsYou(activeDesk.deskId, true)
                    await refreshAll()
                  }}
                >
                  {t('crewApprove')}
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  data-testid="btn-crew-decline"
                  onClick={async () => {
                    if (pendingSpendApprovalId && window.directCut?.rejectSpendRequest) {
                      await window.directCut.rejectSpendRequest(pendingSpendApprovalId)
                    }
                    await window.directCutCrew.resolveNeedsYou(activeDesk.deskId, false)
                    await refreshAll()
                  }}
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

          {/* 3-Tab body */}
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
          </div>

          <div
            className="byoa-log-box"
            data-testid={`crew-panel-${activeTab}`}
            style={{ flex: 1, minHeight: 160, overflowY: 'auto' }}
          >
            {activeTab === 'chat' && (
              chatEvents.length === 0 ? (
                <span style={{ color: 'var(--text-faint)' }}>{t('byoaStreamEmpty')}</span>
              ) : (
                chatEvents.map((ev, i) => (
                  <div key={i} className={`byoa-log-line ${ev.type}`}>
                    <span style={{ opacity: 0.65 }}>[{ev.type}]</span> {ev.text}
                  </div>
                ))
              )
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <textarea
              className="textarea"
              data-testid="crew-prompt-input"
              style={{ minHeight: 72 }}
              placeholder={t('crewPromptPlaceholder')}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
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
                <StudioIcon name={activeDesk?.status === 'running' ? 'hourglass' : 'play'} size={12} />{' '}
                {activeDesk?.status === 'running' ? t('byoaBtnRunning') : t('byoaBtnRun')}
              </button>
              {activeDesk?.status === 'running' && (
                <button
                  type="button"
                  className="btn"
                  data-testid="btn-byoa-stop"
                  onClick={async () => {
                    await window.directCutCrew.cancelDesk(activeDesk.deskId)
                    onNotify(t('byoaNotifyCancelled'))
                    await refreshAll()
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
