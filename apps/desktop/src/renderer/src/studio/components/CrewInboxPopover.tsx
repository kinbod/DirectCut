// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CrewDeskSession, CrewInboxItem } from '../../../../shared/agentCrewTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
import { PromptTextInput } from '../../components/PromptInput'

export interface CrewInboxPopoverProps {
  lang?: UILanguage
  open: boolean
  desks: CrewDeskSession[]
  projectSummary: string
  onClose: () => void
  onOpenDesk: (deskId?: string) => void
  onJumpToTimecode?: (sec: number) => void
  onNotify: (msg: string, err?: boolean) => void
}

export const CrewInboxPopover: React.FC<CrewInboxPopoverProps> = ({
  lang,
  open,
  desks,
  projectSummary,
  onClose,
  onOpenDesk,
  onJumpToTimecode,
  onNotify
}) => {
  const { t } = useStudioI18n(lang)
  const [items, setItems] = useState<CrewInboxItem[]>([])
  const [query, setQuery] = useState('')
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState('')
  const searchRef = useRef<HTMLInputElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const refresh = useCallback(async () => {
    if (!window.directCutCrew?.getInbox) return
    try {
      const list = await window.directCutCrew.getInbox()
      setItems(Array.isArray(list) ? list : [])
    } catch {
      // ignore transient error
    }
  }, [])

  useEffect(() => {
    if (!open) return
    void refresh()
    const off = window.directCutCrew?.onStateUpdated?.(() => {
      void refresh()
    })
    return () => off?.()
  }, [open, refresh])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node | null
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        const el = target as HTMLElement
        if (
          el.closest?.('[data-testid="statusbar-crew-inbox-btn"]') ||
          el.closest?.('[data-testid="btn-crew-open-inbox"]')
        ) {
          return
        }
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('mousedown', onDown)
    }
  }, [open, onClose])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.body.toLowerCase().includes(q) ||
        (it.deskId || '').toLowerCase().includes(q)
    )
  }, [items, query])

  if (!open) return null

  const handleReplyNeedsYou = async (item: CrewInboxItem, approved: boolean, withReply: boolean) => {
    if (!item.deskId) return
    setBusyId(item.id)
    try {
      if (item.approvalId) {
        if (approved && window.directCut?.approveSpendRequest) {
          await window.directCut.approveSpendRequest(item.approvalId)
        } else if (!approved && window.directCut?.rejectSpendRequest) {
          await window.directCut.rejectSpendRequest(item.approvalId)
        }
      }
      const replyText = withReply ? (replyDrafts[item.id] || '').trim() : ''
      await window.directCutCrew.resolveNeedsYou(item.deskId, approved, replyText, projectSummary, {
        autoContinue: approved || Boolean(replyText)
      })
      setReplyDrafts((prev) => {
        const next = { ...prev }
        delete next[item.id]
        return next
      })
      await refresh()
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusyId('')
    }
  }

  const handleMemoryDecision = async (item: CrewInboxItem, accept: boolean) => {
    if (!item.proposalId) return
    setBusyId(item.id)
    try {
      if (accept) {
        await window.directCutCrew.acceptMemory(item.proposalId)
        onNotify(t('crewMemoryAccepted'))
      } else {
        await window.directCutCrew.rejectMemory(item.proposalId)
        onNotify(t('crewMemoryRejected'))
      }
      await refresh()
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusyId('')
    }
  }

  const handleDispatchNote = async (item: CrewInboxItem) => {
    if (!item.noteId) return
    setBusyId(item.id)
    try {
      let deskId = item.deskId || desks[0]?.deskId
      if (!deskId) {
        const sp = await window.directCutCrew.spawnDesk({ role: 'editor' })
        if (sp.ok && sp.desk) deskId = sp.desk.deskId
      }
      if (!deskId) return
      const res = await window.directCutCrew.dispatchNotes([item.noteId], deskId)
      onNotify(t('crewNotifyDispatched', { count: res.count }))
      await refresh()
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setBusyId('')
    }
  }

  return (
    <div
      ref={containerRef}
      data-testid="popover-crew-inbox"
      style={{
        position: 'fixed',
        right: 16,
        bottom: 38,
        zIndex: 94,
        width: 410,
        maxWidth: '94vw',
        maxHeight: '72vh',
        background: 'var(--panel)',
        border: '1px solid var(--control)',
        borderRadius: 12,
        boxShadow: '0 20px 52px rgba(0, 0, 0, 0.52)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        color: 'var(--text)'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 12px',
          borderBottom: '1px solid var(--stroke)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
          <StudioIcon name="bell" size={13} /> {t('crewInboxTitle')}
          <span className="status-pill" style={{ fontSize: 10, padding: '1px 6px' }}>
            {items.length}
          </span>
        </div>
        <button type="button" className="btn btn-xs" data-testid="btn-close-crew-inbox" onClick={onClose}>
          {t('commonClose')}
        </button>
      </div>

      <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--stroke)' }}>
        <input
          ref={searchRef}
          type="text"
          className="input"
          data-testid="input-crew-inbox-search"
          style={{ width: '100%', fontSize: 11.5 }}
          placeholder={t('crewInboxSearchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div
        data-testid="crew-inbox-list"
        style={{
          flex: 1,
          minHeight: 120,
          overflowY: 'auto',
          padding: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }}
      >
        {filtered.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-faint)', textAlign: 'center', padding: '24px 8px' }}>
            {t('crewInboxEmpty')}
          </div>
        ) : (
          filtered.map((item) => {
            const isBusy = busyId === item.id
            const badgeText =
              item.kind === 'needs_you'
                ? t('crewInboxKindNeedsYou')
                : item.kind === 'memory_proposal'
                  ? t('crewInboxKindMemory')
                  : t('crewInboxKindNote')
            const borderColor =
              item.kind === 'needs_you'
                ? 'rgba(239, 68, 68, 0.5)'
                : item.kind === 'memory_proposal'
                  ? 'rgba(245, 158, 11, 0.45)'
                  : 'var(--stroke)'

            return (
              <div
                key={item.id}
                data-testid={`crew-inbox-item-${item.kind}`}
                style={{
                  padding: 9,
                  borderRadius: 8,
                  border: `1px solid ${borderColor}`,
                  background: 'var(--sheet)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    {item.deskColor && (
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: item.deskColor,
                          flexShrink: 0
                        }}
                      />
                    )}
                    <span style={{ fontSize: 11.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title}
                    </span>
                  </div>
                  <span className="status-pill" style={{ fontSize: 9.5, padding: '1px 5px', flexShrink: 0 }}>
                    {badgeText}
                  </span>
                </div>

                {item.framePreviewUrl && (
                  <img
                    src={item.framePreviewUrl}
                    alt={item.title}
                    style={{
                      width: '100%',
                      maxHeight: 110,
                      objectFit: 'cover',
                      borderRadius: 6,
                      border: '1px solid var(--stroke)'
                    }}
                  />
                )}

                <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.4, wordBreak: 'break-word' }}>
                  {item.body}
                </div>

                {item.roi && (
                  <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>
                    ROI [{item.roi.x.toFixed(2)}, {item.roi.y.toFixed(2)}, {item.roi.w.toFixed(2)}, {item.roi.h.toFixed(2)}]
                  </div>
                )}

                {item.kind === 'needs_you' && item.deskId && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <PromptTextInput
                      type="text"
                      className="input"
                      data-testid={`input-inbox-reply-${item.deskId}`}
                      style={{ width: '100%', fontSize: 11 }}
                      placeholder={t('crewNeedsYouReplyPlaceholder')}
                      value={replyDrafts[item.id] || ''}
                      onChange={(value) => setReplyDrafts((prev) => ({ ...prev, [item.id]: value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (replyDrafts[item.id] || '').trim()) {
                          e.preventDefault()
                          void handleReplyNeedsYou(item, true, true)
                        }
                      }}
                    />
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-xs btn-accent"
                        data-testid={`btn-inbox-reply-send-${item.deskId}`}
                        disabled={isBusy}
                        onClick={() => void handleReplyNeedsYou(item, true, true)}
                      >
                        {t('crewNeedsYouReplySend')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs"
                        disabled={isBusy}
                        onClick={() => void handleReplyNeedsYou(item, false, Boolean((replyDrafts[item.id] || '').trim()))}
                      >
                        {t('crewDecline')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => {
                          onOpenDesk(item.deskId)
                          onClose()
                        }}
                      >
                        {t('crewInboxOpenDesk')}
                      </button>
                    </div>
                  </div>
                )}

                {item.kind === 'memory_proposal' && item.proposalId && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-xs btn-accent"
                      data-testid={`btn-inbox-mem-accept-${item.proposalId}`}
                      disabled={isBusy}
                      onClick={() => void handleMemoryDecision(item, true)}
                    >
                      {t('crewMemoryAccept')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-xs"
                      data-testid={`btn-inbox-mem-reject-${item.proposalId}`}
                      disabled={isBusy}
                      onClick={() => void handleMemoryDecision(item, false)}
                    >
                      {t('crewMemoryReject')}
                    </button>
                  </div>
                )}

                {item.kind === 'open_note' && item.noteId && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-xs btn-accent"
                      data-testid={`btn-inbox-dispatch-note-${item.noteId}`}
                      disabled={isBusy}
                      onClick={() => void handleDispatchNote(item)}
                    >
                      {t('crewAnnotateSaveDispatch')}
                    </button>
                    {typeof item.timecodeSec === 'number' && onJumpToTimecode && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => onJumpToTimecode(item.timecodeSec!)}
                      >
                        {t('crewTurnJumpTc')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
