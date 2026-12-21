// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import type { CrewDeskSession, DirectorNoteAnchorKind } from '../../../../shared/agentCrewTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'

export interface DirectorAnnotateContext {
  anchorKind: DirectorNoteAnchorKind
  stage: string
  timecodeSec?: number
  clipId?: string
  shotId?: string
  deskId?: string
}

export interface DirectorAnnotateOverlayProps {
  lang?: UILanguage
  open: boolean
  context: DirectorAnnotateContext
  desks: CrewDeskSession[]
  onClose: () => void
  onSaved: (dispatched: boolean) => void
  onNotify: (msg: string, err?: boolean) => void
}

export const DirectorAnnotateOverlay: React.FC<DirectorAnnotateOverlayProps> = ({
  lang,
  open,
  context,
  desks,
  onClose,
  onSaved,
  onNotify
}) => {
  const { t } = useStudioI18n(lang)
  const [comment, setComment] = useState('')
  const [targetDeskId, setTargetDeskId] = useState(context.deskId || '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setComment('')
      setTargetDeskId(context.deskId || desks[0]?.deskId || '')
    }
  }, [open, context.deskId, desks])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onClose])

  if (!open) return null

  const save = async (dispatchNow: boolean) => {
    if (!comment.trim()) return
    setSaving(true)
    try {
      const note = await window.directCutCrew.addNote({
        anchorKind: context.anchorKind,
        stage: context.stage,
        timecodeSec: context.timecodeSec,
        clipId: context.clipId,
        shotId: context.shotId,
        deskId: targetDeskId || undefined,
        comment: comment.trim()
      })
      if (dispatchNow && targetDeskId) {
        const res = await window.directCutCrew.dispatchNotes([note.noteId], targetDeskId)
        onNotify(t('crewNotifyDispatched', { count: res.count }))
        onSaved(true)
      } else {
        onNotify(t('crewNotifyNoteSaved'))
        onSaved(false)
      }
      onClose()
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      data-testid="modal-director-annotate"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 96,
        background: 'rgba(0, 0, 0, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
    >
      <div
        style={{
          width: 420,
          maxWidth: '94vw',
          background: 'var(--panel)',
          border: '1px solid var(--control)',
          borderRadius: 12,
          padding: 14,
          boxShadow: '0 20px 56px rgba(0, 0, 0, 0.5)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          color: 'var(--text)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
            <StudioIcon name="flag" size={14} /> {t('crewAnnotateTitle')}
          </div>
          <button type="button" className="btn btn-xs" onClick={onClose}>
            {t('commonClose')}
          </button>
        </div>

        <div style={{ fontSize: 11, color: 'var(--text-dim)', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <span>{context.stage}</span>
          {typeof context.timecodeSec === 'number' && <span>@{context.timecodeSec.toFixed(2)}s</span>}
          {context.clipId && <span>clip={context.clipId.slice(0, 8)}</span>}
          {context.shotId && <span>shot={context.shotId.slice(0, 8)}</span>}
        </div>

        <textarea
          autoFocus
          className="textarea"
          data-testid="input-director-note-comment"
          style={{ minHeight: 88 }}
          placeholder={t('crewAnnotatePlaceholder')}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />

        <div className="field" style={{ marginBottom: 0 }}>
          <label className="field-label">{t('crewAnnotateDeskLabel')}</label>
          <select
            className="select"
            data-testid="select-director-note-desk"
            value={targetDeskId}
            onChange={(e) => setTargetDeskId(e.target.value)}
          >
            <option value="">{t('crewAnnotateAutoDesk')}</option>
            {desks.map((d) => (
              <option key={d.deskId} value={d.deskId}>
                {d.title}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-xs"
            data-testid="btn-director-note-save"
            disabled={saving || !comment.trim()}
            onClick={() => void save(false)}
          >
            {t('crewAnnotateSave')}
          </button>
          <button
            type="button"
            className="btn btn-xs btn-accent"
            data-testid="btn-director-note-dispatch"
            disabled={saving || !comment.trim() || !targetDeskId}
            onClick={() => void save(true)}
          >
            {t('crewAnnotateSaveDispatch')}
          </button>
        </div>
      </div>
    </div>
  )
}
