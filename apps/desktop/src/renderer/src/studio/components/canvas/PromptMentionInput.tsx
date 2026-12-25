// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useMemo, useRef, useState } from 'react'
import { buildMediaUrl, isVideoPath, type StudioAsset } from '../../studioTypes'
import { useStudioI18n, type UILanguage } from '../../../i18nStudio'
import { StudioIcon } from '../../../components/Icons'
import type { MentionCandidate } from './canvasPortsAndLayout'
import { disambiguateMentionLabels } from './canvasInteractionModel'
import { LexicalPromptEditor, type LexicalPromptEditorHandle, type PromptMentionMenuKey } from './LexicalPromptEditor'
import type { PromptMentionRef } from './promptMentionModel'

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
  displayLabel: string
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
  const editorRef = useRef<LexicalPromptEditorHandle | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const upstreamAssetIds = useMemo(() => {
    const ids = new Set<string>()
    for (const mention of upstreamMentions) {
      if (mention.assetId) ids.add(mention.assetId)
    }
    return ids
  }, [upstreamMentions])

  const mentionLabels = useMemo(() => disambiguateMentionLabels([
    ...upstreamMentions.map((mention) => ({ id: mention.nodeId, label: mention.label })),
    ...assets.map((asset) => ({ id: asset.id, label: asset.name }))
  ]), [assets, upstreamMentions])

  const allPickerItems = useMemo<PickerItem[]>(() => {
    const upstreamItems: PickerItem[] = upstreamMentions.map((mention) => ({
      id: `up_${mention.nodeId}_${mention.assetId || mention.token}`,
      group: 'upstream',
      token: mention.token,
      label: mention.label,
      displayLabel: mentionLabels.get(mention.nodeId) || mention.label,
      kind: mention.kind,
      assetId: mention.assetId,
      nodeId: mention.nodeId,
      thumbPath: mention.thumbPath,
      slotIndex: mention.slotIndex
    }))
    const projectItems: PickerItem[] = assets
      .filter((asset) => !upstreamAssetIds.has(asset.id))
      .map((asset) => ({
        id: `asset_${asset.id}`,
        group: 'asset',
        token: asset.name,
        label: asset.name,
        displayLabel: mentionLabels.get(asset.id) || asset.name,
        kind: asset.kind,
        assetId: asset.id,
        thumbPath: asset.filePath
      }))
    return [...upstreamItems, ...projectItems]
  }, [assets, mentionLabels, upstreamAssetIds, upstreamMentions])

  const pickerItems = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return allPickerItems.slice(0, 24)
    return allPickerItems.filter((item) =>
      item.label.toLowerCase().includes(normalized) ||
      item.token.toLowerCase().includes(normalized) ||
      item.kind.toLowerCase().includes(normalized) ||
      item.displayLabel.toLowerCase().includes(normalized)
    ).slice(0, 24)
  }, [allPickerItems, query])

  const closeMenu = useCallback(() => {
    setMenuOpen(false)
    setQuery('')
    setActiveIndex(0)
  }, [])

  const handleAtTrigger = useCallback((nextQuery: string | null) => {
    if (nextQuery === null) {
      closeMenu()
      return
    }
    setQuery(nextQuery)
    setActiveIndex(0)
    setMenuOpen(true)
  }, [closeMenu])

  const insertMention = useCallback((item: PickerItem) => {
    const ref: PromptMentionRef = {
      refId: item.id,
      nodeId: item.nodeId,
      assetId: item.assetId,
      label: item.displayLabel,
      kind: item.kind,
      thumbPath: item.thumbPath,
      slotIndex: item.slotIndex
    }
    editorRef.current?.insertMention(ref, query)
    if (item.assetId && item.group === 'asset') onAutoBindAsset(item.assetId)
    closeMenu()
  }, [closeMenu, onAutoBindAsset, query])

  const handleMenuKey = useCallback((key: PromptMentionMenuKey) => {
    if (key === 'escape') {
      closeMenu()
      return
    }
    if (key === 'confirm') {
      const item = pickerItems[activeIndex]
      if (item) insertMention(item)
      return
    }
    if (pickerItems.length === 0) return
    setActiveIndex((current) => key === 'down'
      ? (current + 1) % pickerItems.length
      : (current - 1 + pickerItems.length) % pickerItems.length)
  }, [activeIndex, closeMenu, insertMention, pickerItems])

  const handleRemoveMentionToken = useCallback((label: string) => {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern = new RegExp(`@\\[${escaped}\\]\\s?`, 'g')
    onChange(value.replace(pattern, '').replace(/\s{2,}/g, ' ').trimStart())
  }, [onChange, value])

  const upstreamItems = pickerItems.filter((item) => item.group === 'upstream')
  const assetItems = pickerItems.filter((item) => item.group === 'asset')

  return (
    <div className="dc-canvas-mention-wrap">
      {upstreamMentions.length > 0 && (
        <div className="dc-canvas-dock-ref-strip">
          {upstreamMentions.map((mention) => {
            const displayLabel = mentionLabels.get(mention.nodeId) || mention.label
            const hasToken = value.includes(`@[${displayLabel}]`)
            return (
              <div key={`${mention.nodeId}_${mention.token}`} className="dc-canvas-ref-chip-wrap">
                <button
                  type="button"
                  className={`dc-canvas-ref-chip ${hasToken ? 'is-referenced' : ''}`}
                  title={`${t('canvasDockLocateRef')}: ${mention.label}`}
                  onClick={() => onLocateNode(mention.nodeId)}
                >
                  {mention.thumbPath && isImagePath(mention.thumbPath) && (
                    <img src={buildMediaUrl(mention.thumbPath)} alt={mention.label} loading="lazy" />
                  )}
                  {typeof mention.slotIndex === 'number' && (
                    <span className="dc-canvas-ref-chip-slot">{`<Picture_${mention.slotIndex}>`}</span>
                  )}
                  <span className="dc-canvas-ref-chip-label">{displayLabel}</span>
                </button>
                {hasToken && (
                  <button
                    type="button"
                    className="dc-canvas-ref-chip-remove"
                    data-testid={`btn-canvas-mention-remove-${mention.nodeId}`}
                    title={t('canvasMentionRemove')}
                    onClick={() => handleRemoveMentionToken(displayLabel)}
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
        <LexicalPromptEditor
          ref={editorRef}
          value={value}
          refs={allPickerItems.map((item) => ({
            refId: item.id,
            nodeId: item.nodeId,
            assetId: item.assetId,
            label: item.displayLabel,
            kind: item.kind,
            thumbPath: item.thumbPath,
            slotIndex: item.slotIndex
          }))}
          placeholder={placeholder || t('canvasDockPlaceholder')}
          disabled={disabled}
          lang={lang}
          mentionMenuOpen={menuOpen}
          onChange={onChange}
          onAtTrigger={handleAtTrigger}
          onMenuKey={handleMenuKey}
          onRunShortcut={onRunShortcut}
          onBlur={() => {
            window.setTimeout(closeMenu, 140)
            onBlur?.()
          }}
          onLocateNode={onLocateNode}
        />
        <button
          type="button"
          className="dc-canvas-mention-at-btn"
          data-testid="btn-canvas-dock-at"
          title={t('canvasDockAtTitle')}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (menuOpen) closeMenu()
            else editorRef.current?.insertAtTrigger()
          }}
        >
          <StudioIcon name="at" size={12} />
        </button>

        {menuOpen && (
          <div
            className="dc-canvas-mention-menu"
            data-testid="canvas-mention-menu"
            onMouseDown={(event) => event.preventDefault()}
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
                      const index = pickerItems.indexOf(item)
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`dc-canvas-mention-item ${index === activeIndex ? 'is-active' : ''}`}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => insertMention(item)}
                        >
                          {item.thumbPath && isImagePath(item.thumbPath) ? (
                            <img src={buildMediaUrl(item.thumbPath)} alt={item.displayLabel} />
                          ) : (
                            <StudioIcon name="link" size={12} />
                          )}
                          {typeof item.slotIndex === 'number' && (
                            <span className="dc-canvas-ref-chip-slot">{`<Picture_${item.slotIndex}>`}</span>
                          )}
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.displayLabel}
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
                      const index = pickerItems.indexOf(item)
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`dc-canvas-mention-item ${index === activeIndex ? 'is-active' : ''}`}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => insertMention(item)}
                        >
                          {item.thumbPath && isImagePath(item.thumbPath) ? (
                            <img src={buildMediaUrl(item.thumbPath)} alt={item.displayLabel} />
                          ) : (
                            <StudioIcon name={item.kind === 'audio' ? 'mic' : 'image'} size={12} />
                          )}
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.displayLabel}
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
