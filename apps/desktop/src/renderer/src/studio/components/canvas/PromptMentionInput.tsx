// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildMediaUrl, isVideoPath, type StudioAsset } from '../../studioTypes'
import { useStudioI18n, type UILanguage } from '../../../i18nStudio'
import { StudioIcon } from '../../../components/Icons'
import type { MentionCandidate } from './canvasPortsAndLayout'

export interface PromptMentionInputProps {
  value: string
  onChange: (nextValue: string) => void
  onBlur?: () => void
  onRunShortcut?: () => void
  upstreamMentions: MentionCandidate[]
  assets: StudioAsset[]
  placeholder?: string
  disabled?: boolean
  lang?: UILanguage
  onLocateNode: (nodeId: string) => void
  onAutoBindAsset: (assetId: string) => void
}

interface PickerItem {
  id: string
  group: 'upstream' | 'asset'
  token: string
  label: string
  kind: string
  assetId?: string
  nodeId?: string
  thumbPath?: string
  slotIndex?: number
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|bmp|avif|gif)$/i

function isImagePath(filePath?: string): boolean {
  if (!filePath) return false
  const clean = filePath.split('?')[0].split('#')[0]
  return !isVideoPath(clean) && IMAGE_EXT_RE.test(clean)
}

export const PromptMentionInput: React.FC<PromptMentionInputProps> = ({
  value,
  onChange,
  onBlur,
  onRunShortcut,
  upstreamMentions,
  assets,
  placeholder,
  disabled,
  lang,
  onLocateNode,
  onAutoBindAsset
}) => {
  const { t } = useStudioI18n(lang)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [triggerRange, setTriggerRange] = useState<{ start: number; end: number } | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)

  const upstreamAssetIds = useMemo(() => {
    const ids = new Set<string>()
    for (const m of upstreamMentions) {
      if (m.assetId) ids.add(m.assetId)
    }
    return ids
  }, [upstreamMentions])

  const pickerItems = useMemo<PickerItem[]>(() => {
    const q = query.trim().toLowerCase()
    const upItems: PickerItem[] = upstreamMentions.map((m) => ({
      id: `up_${m.nodeId}_${m.assetId || m.token}`,
      group: 'upstream',
      token: m.token,
      label: m.label,
      kind: m.kind,
      assetId: m.assetId,
      nodeId: m.nodeId,
      thumbPath: m.thumbPath,
      slotIndex: m.slotIndex
    }))
    const projectItems: PickerItem[] = assets
      .filter((a) => !upstreamAssetIds.has(a.id))
      .map((a) => ({
        id: `asset_${a.id}`,
        group: 'asset',
        token: a.name,
        label: a.name,
        kind: a.kind,
        assetId: a.id,
        thumbPath: a.filePath
      }))
    const all = [...upItems, ...projectItems]
    if (!q) return all.slice(0, 24)
    return all
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.token.toLowerCase().includes(q) ||
          item.kind.toLowerCase().includes(q)
      )
      .slice(0, 24)
  }, [assets, query, upstreamAssetIds, upstreamMentions])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, menuOpen])

  const detectMentionTrigger = useCallback((text: string, caret: number) => {
    const before = text.slice(0, caret)
    const match = before.match(/@([^\s@]{0,20})$/)
    if (match) {
      const start = caret - match[0].length
      setTriggerRange({ start, end: caret })
      setQuery(match[1] || '')
      setMenuOpen(true)
    } else {
      setMenuOpen(false)
      setTriggerRange(null)
      setQuery('')
    }
  }, [])

  const insertMention = useCallback(
    (item: PickerItem) => {
      const el = textareaRef.current
      const start = triggerRange ? triggerRange.start : (el?.selectionStart ?? value.length)
      const end = triggerRange ? triggerRange.end : (el?.selectionEnd ?? value.length)
      const tokenText = `@[${item.label}] `
      const next = `${value.slice(0, start)}${tokenText}${value.slice(end)}`
      onChange(next)
      setMenuOpen(false)
      setTriggerRange(null)
      setQuery('')

      if (item.assetId && item.group === 'asset') {
        onAutoBindAsset(item.assetId)
      }

      window.requestAnimationFrame(() => {
        if (!textareaRef.current) return
        const pos = start + tokenText.length
        textareaRef.current.focus()
        textareaRef.current.setSelectionRange(pos, pos)
      })
    },
    [onAutoBindAsset, onChange, triggerRange, value]
  )

  const handleTriggerButton = useCallback(() => {
    const el = textareaRef.current
    const caret = el?.selectionStart ?? value.length
    setTriggerRange({ start: caret, end: caret })
    setQuery('')
    setMenuOpen((prev) => !prev)
    window.requestAnimationFrame(() => {
      el?.focus()
    })
  }, [value.length])

  const handleRemoveMentionToken = useCallback(
    (label: string) => {
      const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(`@\\[${escaped}\\]\\s?`, 'g')
      const next = value.replace(re, '').replace(/\s{2,}/g, ' ').trimStart()
      onChange(next)
    },
    [onChange, value]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        setMenuOpen(false)
        onRunShortcut?.()
        return
      }
      // Atomic Backspace deletion for @[label] mention tokens
      if (e.key === 'Backspace' && !menuOpen) {
        const el = e.currentTarget
        const start = el.selectionStart ?? 0
        const end = el.selectionEnd ?? 0
        if (start === end && start > 0) {
          const before = value.slice(0, start)
          const match = before.match(/@\[[^\]]+\]\s?$/)
          if (match) {
            e.preventDefault()
            const newStart = start - match[0].length
            const next = `${value.slice(0, newStart)}${value.slice(end)}`
            onChange(next)
            window.requestAnimationFrame(() => {
              if (!textareaRef.current) return
              textareaRef.current.focus()
              textareaRef.current.setSelectionRange(newStart, newStart)
            })
            return
          }
        }
      }
      if (!menuOpen) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        if (pickerItems.length > 0) {
          setActiveIndex((idx) => (idx + 1) % pickerItems.length)
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        if (pickerItems.length > 0) {
          setActiveIndex((idx) => (idx - 1 + pickerItems.length) % pickerItems.length)
        }
      } else if (e.key === 'Enter') {
        if (pickerItems[activeIndex]) {
          e.preventDefault()
          insertMention(pickerItems[activeIndex])
        }
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setMenuOpen(false)
        setTriggerRange(null)
      }
    },
    [activeIndex, insertMention, menuOpen, onChange, onRunShortcut, pickerItems, value]
  )

  const upstreamItems = pickerItems.filter((it) => it.group === 'upstream')
  const assetItems = pickerItems.filter((it) => it.group === 'asset')

  return (
    <div className="dc-canvas-mention-wrap">
      {upstreamMentions.length > 0 && (
        <div className="dc-canvas-dock-ref-strip">
          {upstreamMentions.map((m) => {
            const hasToken = value.includes(`@[${m.label}]`)
            return (
              <div key={`${m.nodeId}_${m.token}`} className="dc-canvas-ref-chip-wrap">
                <button
                  type="button"
                  className={`dc-canvas-ref-chip ${hasToken ? 'is-referenced' : ''}`}
                  title={`${t('canvasDockLocateRef')}: ${m.label}`}
                  onClick={() => onLocateNode(m.nodeId)}
                >
                  {m.thumbPath && isImagePath(m.thumbPath) && (
                    <img src={buildMediaUrl(m.thumbPath)} alt={m.label} loading="lazy" />
                  )}
                  {typeof m.slotIndex === 'number' && (
                    <span className="dc-canvas-ref-chip-slot">{`<Picture_${m.slotIndex}>`}</span>
                  )}
                  <span className="dc-canvas-ref-chip-label">{m.label}</span>
                </button>
                {hasToken && (
                  <button
                    type="button"
                    className="dc-canvas-ref-chip-remove"
                    data-testid={`btn-canvas-mention-remove-${m.nodeId}`}
                    title={t('canvasMentionRemove')}
                    onClick={() => handleRemoveMentionToken(m.label)}
                  >
                    ×
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      <div className="dc-canvas-mention-editor">
        <textarea
          ref={textareaRef}
          className="dc-canvas-mention-textarea"
          data-testid="canvas-dock-prompt"
          disabled={disabled}
          value={value}
          placeholder={placeholder || t('canvasDockPlaceholder')}
          onChange={(e) => {
            const nextVal = e.target.value
            onChange(nextVal)
            detectMentionTrigger(nextVal, e.target.selectionStart ?? nextVal.length)
          }}
          onClick={(e) => {
            detectMentionTrigger(value, e.currentTarget.selectionStart ?? value.length)
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            window.setTimeout(() => {
              setMenuOpen(false)
            }, 140)
            onBlur?.()
          }}
        />
        <button
          type="button"
          className="dc-canvas-mention-at-btn"
          data-testid="btn-canvas-dock-at"
          title={t('canvasDockAtTitle')}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleTriggerButton}
        >
          <StudioIcon name="at" size={12} />
        </button>

        {menuOpen && (
          <div
            className="dc-canvas-mention-menu"
            data-testid="canvas-mention-menu"
            onMouseDown={(e) => e.preventDefault()}
          >
            {pickerItems.length === 0 ? (
              <div style={{ padding: '8px', fontSize: 11, color: 'var(--text-faint)' }}>
                {t('canvasMentionEmpty')}
              </div>
            ) : (
              <>
                {upstreamItems.length > 0 && (
                  <>
                    <div className="dc-canvas-mention-section">{t('canvasMentionUpstream')}</div>
                    {upstreamItems.map((item) => {
                      const idx = pickerItems.indexOf(item)
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`dc-canvas-mention-item ${idx === activeIndex ? 'is-active' : ''}`}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => insertMention(item)}
                        >
                          {item.thumbPath && isImagePath(item.thumbPath) ? (
                            <img src={buildMediaUrl(item.thumbPath)} alt={item.label} />
                          ) : (
                            <StudioIcon name="link" size={12} />
                          )}
                          {typeof item.slotIndex === 'number' && (
                            <span className="dc-canvas-ref-chip-slot">{`<Picture_${item.slotIndex}>`}</span>
                          )}
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.label}
                          </span>
                          <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{item.kind}</span>
                        </button>
                      )
                    })}
                  </>
                )}
                {assetItems.length > 0 && (
                  <>
                    <div className="dc-canvas-mention-section">{t('canvasMentionAssets')}</div>
                    {assetItems.map((item) => {
                      const idx = pickerItems.indexOf(item)
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`dc-canvas-mention-item ${idx === activeIndex ? 'is-active' : ''}`}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => insertMention(item)}
                        >
                          {item.thumbPath && isImagePath(item.thumbPath) ? (
                            <img src={buildMediaUrl(item.thumbPath)} alt={item.label} />
                          ) : (
                            <StudioIcon name={item.kind === 'audio' ? 'mic' : 'image'} size={12} />
                          )}
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.label}
                          </span>
                          <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{item.kind}</span>
                        </button>
                      )
                    })}
                  </>
                )}
                <div className="dc-canvas-mention-hint">{t('canvasMentionHint')}</div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
