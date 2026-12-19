// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import { setShortcutRecordingActive } from '../hooks/useEditorShortcuts'
import type { AppLanguage } from '../i18n'
import { getExtraTranslations } from '../i18nExtra'
import { getWaveBTranslations } from '../i18nWaveB'
import {
  eventToCombo,
  formatComboDisplay,
  getResolvedShortcuts,
  getShortcutLabel,
  rebindShortcut,
  resetOneShortcut,
  SHORTCUT_DEFS,
  subscribeShortcutChanges,
  type ShortcutActionId,
  type ShortcutDef,
  type ShortcutGroupId
} from '../utils/shortcuts'

export interface ShortcutGroupView {
  id: ShortcutGroupId
  title: string
  items: ShortcutDef[]
}

/**
 * 共享快捷键状态与录制钩子（供 ShortcutsModal 与 SettingsModal › 快捷键 共同复用）。
 */
export function useShortcutBindings(
  language: AppLanguage,
  query: string,
  options?: {
    prefixEditLabel?: boolean
    onToast?: (msg: string, ms?: number) => void
  }
): {
  bindings: Record<ShortcutActionId, string>
  recordingId: ShortcutActionId | null
  setRecordingId: React.Dispatch<React.SetStateAction<ShortcutActionId | null>>
  filteredGroups: ShortcutGroupView[]
  hasAnyCustom: boolean
} {
  const ex = getExtraTranslations(language)
  const wb = getWaveBTranslations(language)
  const zh = language === 'zh-CN'
  const prefixEdit = Boolean(options?.prefixEditLabel)
  const onToast = options?.onToast

  const [bindings, setBindings] = useState<Record<ShortcutActionId, string>>(() => getResolvedShortcuts())
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null)

  useEffect(() => {
    return subscribeShortcutChanges(() => {
      setBindings(getResolvedShortcuts())
    })
  }, [])

  useEffect(() => {
    setShortcutRecordingActive(recordingId !== null)
    if (!recordingId) return
    const onCapture = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setRecordingId(null)
        return
      }
      const combo = eventToCombo(e)
      if (!combo) return
      const res = rebindShortcut(recordingId, combo)
      setRecordingId(null)
      if (res.conflictActionId) {
        onToast?.(`${wb.scConflictReplaced}: ${getShortcutLabel(res.conflictActionId, language)}`, 2600)
      }
    }
    window.addEventListener('keydown', onCapture, true)
    return () => {
      setShortcutRecordingActive(false)
      window.removeEventListener('keydown', onCapture, true)
    }
  }, [recordingId, language, onToast, wb.scConflictReplaced])

  const filteredGroups = useMemo<ShortcutGroupView[]>(() => {
    const q = query.trim().toLowerCase()
    const prefix = prefixEdit ? (zh ? '剪辑 · ' : 'Edit · ') : ''
    const groupMeta: Array<{ id: ShortcutGroupId; title: string }> = [
      { id: 'playback', title: `${prefix}${ex.scGroupPlayback}` },
      { id: 'timeline', title: `${prefix}${ex.scGroupTimeline}` },
      { id: 'workspace', title: `${prefix}${ex.scGroupWorkspace}` }
    ]
    return groupMeta.map((g) => ({
      ...g,
      items: SHORTCUT_DEFS.filter((def) => {
        if (def.group !== g.id) return false
        if (!q) return true
        const label = getShortcutLabel(def.id, language).toLowerCase()
        const keyStr = formatComboDisplay(bindings[def.id]).toLowerCase()
        return label.includes(q) || keyStr.includes(q)
      })
    }))
  }, [bindings, language, query, prefixEdit, zh, ex.scGroupPlayback, ex.scGroupTimeline, ex.scGroupWorkspace])

  const hasAnyCustom = SHORTCUT_DEFS.some((d) => bindings[d.id] !== d.defaultCombo)

  return { bindings, recordingId, setRecordingId, filteredGroups, hasAnyCustom }
}

/**
 * 共享可录制快捷键分组列表（零重复行渲染）。
 */
export const ShortcutEditableGroups: React.FC<{
  groups: ShortcutGroupView[]
  bindings: Record<ShortcutActionId, string>
  recordingId: ShortcutActionId | null
  setRecordingId: (id: ShortcutActionId | null) => void
  language: AppLanguage
  headingMarginBottom?: number
}> = ({ groups, bindings, recordingId, setRecordingId, language, headingMarginBottom = 6 }) => {
  const wb = getWaveBTranslations(language)
  return (
    <>
      {groups.map((g) => (
        <div key={g.id} className="shortcuts-group">
          <div className="section-label" style={{ marginBottom: headingMarginBottom }}>
            {g.title}
          </div>
          <div className="shortcuts-list">
            {g.items.map((def) => {
              const curCombo = bindings[def.id]
              const isCustom = curCombo !== def.defaultCombo
              const isRecording = recordingId === def.id
              return (
                <div key={def.id} className="shortcut-row">
                  <span className="shortcut-desc">{getShortcutLabel(def.id, language)}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className={`shortcut-kbd-btn mono ${isRecording ? 'recording' : ''} ${isCustom ? 'custom' : ''}`}
                      onClick={() => setRecordingId(isRecording ? null : def.id)}
                      title={wb.scRecordPrompt}
                    >
                      {isRecording ? wb.scRecordPrompt : formatComboDisplay(curCombo)}
                    </button>
                    {isCustom && !isRecording && (
                      <button
                        type="button"
                        className="shortcut-reset-btn"
                        onClick={() => resetOneShortcut(def.id)}
                        title={wb.scResetOne}
                      >
                        ↺
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </>
  )
}
