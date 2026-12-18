// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import { useDialogA11y } from '../hooks/useDialogA11y'
import { setShortcutRecordingActive } from '../hooks/useEditorShortcuts'
import { getTranslations, type AppLanguage } from '../i18n'
import { getExtraTranslations } from '../i18nExtra'
import { getWaveBTranslations } from '../i18nWaveB'
import {
  eventToCombo,
  formatComboDisplay,
  getResolvedShortcuts,
  getShortcutLabel,
  rebindShortcut,
  resetAllShortcuts,
  resetOneShortcut,
  SHORTCUT_DEFS,
  subscribeShortcutChanges,
  type ShortcutActionId,
  type ShortcutGroupId
} from '../utils/shortcuts'
import { kbd } from '../shell/kbd'

interface ShortcutsModalProps {
  language: AppLanguage
  onClose: () => void
  onToast?: (msg: string, ms?: number) => void
}

interface ScopedStaticShortcut {
  id: string
  labelZh: string
  labelEn: string
  combo: string
}

const GLOBAL_STATIC_SHORTCUTS: ScopedStaticShortcut[] = [
  { id: 'stage-1', labelZh: '切换到「开始」阶段', labelEn: 'Switch to Start stage', combo: 'Ctrl+1' },
  { id: 'stage-2', labelZh: '切换到「资产」阶段', labelEn: 'Switch to Assets stage', combo: 'Ctrl+2' },
  { id: 'stage-3', labelZh: '切换到「编排」阶段', labelEn: 'Switch to Compose stage', combo: 'Ctrl+3' },
  { id: 'stage-4', labelZh: '切换到「制片」阶段', labelEn: 'Switch to Produce stage', combo: 'Ctrl+4' },
  { id: 'stage-5', labelZh: '切换到「剪辑」阶段', labelEn: 'Switch to Edit stage', combo: 'Ctrl+5' },
  { id: 'stage-6', labelZh: '切换到「交付」阶段', labelEn: 'Switch to Deliver stage', combo: 'Ctrl+6' },
  { id: 'cmdk', labelZh: '统一命令面板 / 输入 > 调起 Magic AI', labelEn: 'Unified Command Palette / > Magic AI', combo: 'Ctrl+K' },
  { id: 'save-global', labelZh: '保存当前工程（输入框聚焦时仍有效）', labelEn: 'Save project (active even in inputs)', combo: 'Ctrl+S' },
  { id: 'open-global', labelZh: '打开工程', labelEn: 'Open project', combo: 'Ctrl+O' },
  { id: 'undo-redo', labelZh: '撤销 / 重做（跟随当前阶段）', labelEn: 'Undo / Redo (active stage)', combo: 'Ctrl+Z / Ctrl+Y' },
  { id: 'tabs-cycle', labelZh: '切换工程页签', labelEn: 'Cycle project tabs', combo: 'Ctrl+Tab' },
  { id: 'esc-close', labelZh: '关闭当前弹层 / 退出全屏', labelEn: 'Close active overlay / exit fullscreen', combo: 'Esc' }
]

const PRODUCE_STATIC_SHORTCUTS: ScopedStaticShortcut[] = [
  { id: 'prod-render', labelZh: '渲染当前镜头 Draft', labelEn: 'Render current shot Draft', combo: 'R' },
  { id: 'prod-batch', labelZh: '批量 Draft 智能入队', labelEn: 'Smart Batch Draft queue', combo: 'Shift+R' },
  { id: 'prod-shot-nav', labelZh: '切换上一个 / 下一个镜头', labelEn: 'Previous / Next shot', combo: '← / →' },
  { id: 'prod-take-nav', labelZh: '切换上一个 / 下一个 Take', labelEn: 'Previous / Next take', combo: '[ / ]' }
]

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ language, onClose, onToast }) => {
  const tr = getTranslations(language)
  const ex = getExtraTranslations(language)
  const wb = getWaveBTranslations(language)
  const zh = language === 'zh-CN'

  const [query, setQuery] = useState('')
  const [bindings, setBindings] = useState<Record<ShortcutActionId, string>>(() => getResolvedShortcuts())
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null)
  const dialogRef = useDialogA11y(true, onClose, { busy: recordingId !== null })

  useEffect(() => {
    return subscribeShortcutChanges(() => {
      setBindings(getResolvedShortcuts())
    })
  }, [])

  // Keep global recorder gate in sync & capture next key combination when recording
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

  const groupMeta: Array<{ id: ShortcutGroupId; title: string }> = [
    { id: 'playback', title: `${zh ? '剪辑 · ' : 'Edit · '}${ex.scGroupPlayback}` },
    { id: 'timeline', title: `${zh ? '剪辑 · ' : 'Edit · '}${ex.scGroupTimeline}` },
    { id: 'workspace', title: `${zh ? '剪辑 · ' : 'Edit · '}${ex.scGroupWorkspace}` }
  ]

  const q = query.trim().toLowerCase()

  const filteredGlobal = useMemo(() => {
    if (!q) return GLOBAL_STATIC_SHORTCUTS
    return GLOBAL_STATIC_SHORTCUTS.filter((s) => {
      const label = (zh ? s.labelZh : s.labelEn).toLowerCase()
      return label.includes(q) || s.combo.toLowerCase().includes(q)
    })
  }, [q, zh])

  const filteredProduce = useMemo(() => {
    if (!q) return PRODUCE_STATIC_SHORTCUTS
    return PRODUCE_STATIC_SHORTCUTS.filter((s) => {
      const label = (zh ? s.labelZh : s.labelEn).toLowerCase()
      return label.includes(q) || s.combo.toLowerCase().includes(q)
    })
  }, [q, zh])

  const filteredByGroup = useMemo(() => {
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
  }, [bindings, language, q, ex.scGroupPlayback, ex.scGroupTimeline, ex.scGroupWorkspace, zh])

  const hasAnyCustom = SHORTCUT_DEFS.some((d) => bindings[d.id] !== d.defaultCombo)

  return (
    <div
      className="modal-backdrop"
      data-shortcut-surface="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !recordingId) onClose()
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ex.shortcutsTitle}
        data-testid="shortcuts-modal"
        className="modal-sheet shortcuts-sheet shortcuts-sheet-wide"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{ex.shortcutsTitle}</div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>
              {zh
                ? '按作用域隔离（全局 / 制片 / 剪辑）；输入框聚焦时仅放行 Ctrl+S 与 Esc'
                : 'Scoped by workflow stage (Global / Produce / Edit). Inside text inputs, only Ctrl+S and Esc fire.'}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="text"
              className="search-box"
              style={{ margin: 0, width: 190, height: 26 }}
              placeholder={wb.scSearchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {hasAnyCustom && (
              <button
                type="button"
                className="tool-btn"
                style={{ height: 26 }}
                onClick={() => {
                  setRecordingId(null)
                  resetAllShortcuts()
                }}
              >
                {wb.scResetAll}
              </button>
            )}
            <button className="tool-btn" onClick={onClose} title={`${tr.close} (Esc)`}>
              ×
            </button>
          </div>
        </div>

        <div className="shortcuts-grid">
          {filteredGlobal.length > 0 && (
            <div className="shortcuts-group">
              <div className="section-label" style={{ marginBottom: 8 }}>
                {zh ? '全局作用域（全阶段）' : 'Global Scope'}
              </div>
              <div className="shortcuts-list">
                {filteredGlobal.map((item) => (
                  <div key={item.id} className="shortcut-row">
                    <span className="shortcut-desc">{zh ? item.labelZh : item.labelEn}</span>
                    <span className="shortcut-kbd-btn mono" style={{ cursor: 'default' }}>
                      {kbd(item.combo)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredProduce.length > 0 && (
            <div className="shortcuts-group">
              <div className="section-label" style={{ marginBottom: 8 }}>
                {zh ? `制片阶段作用域（${kbd('Ctrl+4')}）` : 'Produce Stage Scope'}
              </div>
              <div className="shortcuts-list">
                {filteredProduce.map((item) => (
                  <div key={item.id} className="shortcut-row">
                    <span className="shortcut-desc">{zh ? item.labelZh : item.labelEn}</span>
                    <span className="shortcut-kbd-btn mono" style={{ cursor: 'default' }}>
                      {kbd(item.combo)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredByGroup.map((g) => (
            <div key={g.id} className="shortcuts-group">
              <div className="section-label" style={{ marginBottom: 8 }}>{g.title}</div>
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
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="pill-btn" onClick={onClose}>
            {ex.shortcutsDone}
          </button>
        </div>
      </div>
    </div>
  )
}
