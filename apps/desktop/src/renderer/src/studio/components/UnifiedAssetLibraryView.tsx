// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import { readBrandStorage, writeBrandStorage } from '../../../../shared/brand'
import { StudioIcon, type StudioIconName } from '../../components/Icons'
import { useStudioI18n } from '../../i18nStudio'
import { buildMediaUrl } from '../studioTypes'
import {
  buildUnifiedAssetItems,
  countUnifiedAssetTypes,
  filterUnifiedAssetItems,
  type MediaUsageSummary,
  type UnifiedAssetItem,
  type UnifiedAssetSource,
  type UnifiedAssetType
} from '../unifiedAssetModel'
import type { MediaAsset } from '../../types/project'
import type { StudioAsset, StudioShot } from '../studioTypes'

export interface UnifiedAssetLibraryViewProps {
  source: UnifiedAssetSource
  editMediaAssets: MediaAsset[]
  referenceAssets: StudioAsset[]
  shots: StudioShot[]
  editMediaThumbs: Record<string, string>
  editMediaOfflinePaths: Set<string>
  editMediaUsage: Record<string, MediaUsageSummary>
  selectedReferenceId: string
  selectedShotLabel?: string
  hasSelectedShot: boolean
  busy: boolean
  onSelectReference: (assetId: string) => void
  onAppendMedia: (asset: MediaAsset) => void
  onImportMedia: () => void
  onImportReference: () => void
  onGotoImageStudio: () => void
  onGotoDirector3D: () => void
  onOpenPath: (path: string) => void
  onInspectReference: (asset: StudioAsset) => void
  onBindReference: (asset: StudioAsset, role: 'first_frame' | 'last_frame' | 'ref' | 'motion') => void
  onLocateReferenceShot: (shotId: string) => void
}

const TYPE_FILTERS: Array<'all' | UnifiedAssetType> = ['all', 'video', 'audio', 'image', '3d', 'refmod', 'reference']

function readViewMode(): 'grid' | 'list' {
  return readBrandStorage('directcut.mediaViewMode') === 'list' ? 'list' : 'grid'
}

function formatDuration(value: number): string {
  const seconds = Math.max(0, value || 0)
  const minutes = Math.floor(seconds / 60)
  const rest = seconds - minutes * 60
  return minutes > 0 ? `${minutes}:${rest.toFixed(1).padStart(4, '0')}` : `${rest.toFixed(1)}s`
}

export const UnifiedAssetLibraryView: React.FC<UnifiedAssetLibraryViewProps> = ({
  source,
  editMediaAssets,
  referenceAssets,
  shots,
  editMediaThumbs,
  editMediaOfflinePaths,
  editMediaUsage,
  selectedReferenceId,
  selectedShotLabel,
  hasSelectedShot,
  busy,
  onSelectReference,
  onAppendMedia,
  onImportMedia,
  onImportReference,
  onGotoImageStudio,
  onGotoDirector3D,
  onOpenPath,
  onInspectReference,
  onBindReference,
  onLocateReferenceShot
}) => {
  const { t } = useStudioI18n()
  const [query, setQuery] = useState('')
  const [type, setType] = useState<'all' | UnifiedAssetType>('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(readViewMode)
  const [selectedKey, setSelectedKey] = useState('')

  const items = useMemo(
    () =>
      buildUnifiedAssetItems({
        editMediaAssets,
        referenceAssets,
        shots,
        editMediaThumbs,
        editMediaOfflinePaths,
        editMediaUsage
      }),
    [editMediaAssets, referenceAssets, shots, editMediaThumbs, editMediaOfflinePaths, editMediaUsage]
  )
  const sourceItems = useMemo(
    () => filterUnifiedAssetItems(items, { source, type: 'all', query: '' }),
    [items, source]
  )
  const typeCounts = useMemo(() => countUnifiedAssetTypes(sourceItems), [sourceItems])
  const filtered = useMemo(
    () => filterUnifiedAssetItems(items, { source, type, query }),
    [items, source, type, query]
  )
  const selected = filtered.find((item) => item.key === selectedKey) || null

  useEffect(() => {
    if (selectedReferenceId) setSelectedKey(`reference:${selectedReferenceId}`)
  }, [selectedReferenceId])

  useEffect(() => {
    if (type !== 'all' && typeCounts[type] === 0) setType('all')
  }, [type, typeCounts])

  const typeLabel = (value: UnifiedAssetType): string => {
    const keys = {
      video: 'ualTypeVideo',
      audio: 'ualTypeAudio',
      image: 'ualTypeImage',
      '3d': 'ualType3d',
      refmod: 'ualTypeRefmod',
      reference: 'ualTypeReference'
    } as const
    return t(keys[value])
  }

  const sourceLabel = (item: UnifiedAssetItem): string =>
    item.source === 'edit-media' ? t('ualSourceMedia') : t('ualSourceReference')

  const kindLabel = (item: UnifiedAssetItem): string => {
    if (item.source === 'edit-media') return typeLabel(item.type)
    if (item.type === '3d' || item.type === 'refmod') return typeLabel(item.type)
    const keys = {
      character: 'assetsKindCharacter',
      prop: 'assetsKindProp',
      scene: 'assetsKindScene',
      refmod: 'ualTypeRefmod',
      audio: 'assetsKindAudio'
    } as const
    return t(keys[item.reference.kind])
  }

  const selectItem = (item: UnifiedAssetItem): void => {
    setSelectedKey(item.key)
    if (item.source === 'reference') onSelectReference(item.id)
  }

  const changeViewMode = (mode: 'grid' | 'list'): void => {
    setViewMode(mode)
    writeBrandStorage('directcut.mediaViewMode', mode)
  }

  const itemIcon = (item: UnifiedAssetItem): StudioIconName => {
    if (item.type === 'audio') return 'music'
    if (item.type === 'video') return 'video'
    if (item.type === 'image') return 'image'
    if (item.type === '3d') return 'brick'
    if (item.type === 'refmod') return 'puzzle'
    return 'folderStack'
  }

  const previewUrl = (item: UnifiedAssetItem): string => {
    if (item.thumb) return item.thumb
    if (item.source === 'reference' || item.type === 'image') return buildMediaUrl(item.path)
    return ''
  }

  const renderThumb = (item: UnifiedAssetItem, table = false): React.ReactNode => {
    if (item.offline) {
      return (
        <div className="ual-offline-preview">
          <StudioIcon name="alert" size={table ? 13 : 22} />
          {!table && <span>{t('ualOffline')}</span>}
        </div>
      )
    }
    const url = previewUrl(item)
    if (item.type === 'image' && url) return <img src={url} alt={item.name} loading="lazy" draggable={false} />
    if (item.source === 'reference' && item.type === 'video' && url && !table) {
      return <video src={url} muted preload="metadata" />
    }
    return <StudioIcon name={itemIcon(item)} size={table ? 15 : 26} />
  }

  const specLabel = (item: UnifiedAssetItem): string => {
    const dimensions = item.width > 0 && item.height > 0 ? `${item.width}×${item.height}` : ''
    const duration = item.type !== 'image' && item.duration > 0 ? formatDuration(item.duration) : ''
    return [dimensions, duration].filter(Boolean).join(' · ') || t('commonNone')
  }

  const usageLabel = (item: UnifiedAssetItem): string => {
    if (item.usageCount <= 0) return t('ualNoUsage')
    return item.source === 'edit-media'
      ? t('ualTimelineUsage', { count: item.usageCount })
      : t('ualShotUsage', { count: item.usageCount })
  }

  const renderDetailPreview = (item: UnifiedAssetItem): React.ReactNode => {
    if (item.offline) {
      return (
        <div className="ual-detail-offline">
          <StudioIcon name="alert" size={26} />
          <strong>{t('ualOffline')}</strong>
          <span>{t('ualOfflineHint')}</span>
        </div>
      )
    }
    const url = previewUrl(item) || buildMediaUrl(item.path)
    if (item.type === 'audio' && url) return <audio src={url} controls preload="metadata" />
    if (item.type === 'video' && url) return <video key={url} src={url} controls preload="metadata" playsInline />
    if (item.type === 'image' && url) return <img key={url} src={url} alt={item.name} />
    return (
      <div className="ual-detail-icon">
        <StudioIcon name={itemIcon(item)} size={38} />
        <span>{typeLabel(item.type)}</span>
      </div>
    )
  }

  return (
    <div className="ual-shell" data-testid="unified-asset-library">
      <div className="ual-toolbar">
        <div className="ual-type-filters" role="group" aria-label={t('ualType')}>
          {TYPE_FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              className={`tab-chip ${type === value ? 'active' : ''}`}
              data-testid={`unified-asset-type-${value}`}
              aria-pressed={type === value}
              onClick={() => setType(value)}
            >
              {value === 'all' ? t('ualTypeAll') : typeLabel(value)}
              {typeCounts[value] > 0 ? ` ${typeCounts[value]}` : ''}
            </button>
          ))}
        </div>
        <div className="ual-toolbar-actions">
          <input
            className="input ual-search"
            data-testid="unified-asset-search"
            aria-label={t('commonSearch')}
            placeholder={t('ualSearchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <span className="ual-result-count" aria-live="polite">{t('ualResultCount', { count: filtered.length })}</span>
          <div className="mode-switch" role="group" aria-label={t('assetsViewSwitchAria')}>
            <button
              type="button"
              className={`mode-switch-btn ${viewMode === 'grid' ? 'active' : ''}`}
              data-testid="unified-asset-view-grid"
              aria-pressed={viewMode === 'grid'}
              onClick={() => changeViewMode('grid')}
            >
              {t('assetsViewGrid')}
            </button>
            <button
              type="button"
              className={`mode-switch-btn ${viewMode === 'list' ? 'active' : ''}`}
              data-testid="unified-asset-view-list"
              aria-pressed={viewMode === 'list'}
              onClick={() => changeViewMode('list')}
            >
              {t('assetsViewList')}
            </button>
          </div>
        </div>
      </div>

      <div className="ual-layout">
        <section className="ual-results" aria-label={t('assetsDetailTitle')}>
          {filtered.length === 0 ? (
            <div className="dc-empty-state-card ual-empty" data-testid="unified-asset-empty">
              <div className="dc-empty-state-icon" aria-hidden="true"><StudioIcon name="folderStack" size={20} /></div>
              <div className="dc-empty-state-title">{items.length > 0 ? t('ualNoMatches') : t('ualEmptyTitle')}</div>
              <div className="dc-empty-state-desc">{t('ualEmptyDesc')}</div>
              <div className="dc-empty-state-actions">
                {items.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="unified-asset-clear-filters"
                    onClick={() => {
                      setQuery('')
                      setType('all')
                    }}
                  >
                    {t('ualClearFilters')}
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn btn-xs" data-testid="unified-asset-import-media" onClick={onImportMedia}>
                      <StudioIcon name="film" size={12} /> {t('ualImportMedia')}
                    </button>
                    <button type="button" className="btn btn-xs" data-testid="unified-asset-import-reference" onClick={onImportReference}>
                      <StudioIcon name="user" size={12} /> {t('ualImportReference')}
                    </button>
                    <button type="button" className="btn btn-xs" onClick={onGotoImageStudio}>
                      <StudioIcon name="palette" size={12} /> {t('assetsBtnGotoImage')}
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="ual-grid" data-testid="unified-asset-grid">
              {filtered.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`ual-card ${selected?.key === item.key ? 'active' : ''}`}
                  data-testid={`unified-asset-card-${item.source}-${item.id}`}
                  data-asset-key={item.key}
                  aria-pressed={selected?.key === item.key}
                  onClick={() => selectItem(item)}
                >
                  <span className="ual-card-preview">
                    {renderThumb(item)}
                    <span className="ual-source-badge">{sourceLabel(item)}</span>
                    {item.offline && <span className="ual-offline-badge">{t('ualOffline')}</span>}
                  </span>
                  <span className="ual-card-body">
                    <span className="ual-card-title" title={item.name}>{item.name}</span>
                    <span className="ual-card-meta"><span>{kindLabel(item)}</span><span>{specLabel(item)}</span></span>
                    <span className={`ual-usage ${item.usageCount > 0 ? 'used' : ''}`}>{usageLabel(item)}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="ual-table-wrap" data-testid="unified-asset-table">
              <table className="ual-table">
                <thead>
                  <tr>
                    <th>{t('assetsColPreview')}</th>
                    <th>{t('assetsColName')}</th>
                    <th>{t('ualSource')}</th>
                    <th>{t('assetsColKind')}</th>
                    <th>{t('assetsColSpec')}</th>
                    <th>{t('ualUsage')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr
                      key={item.key}
                      className={selected?.key === item.key ? 'active' : ''}
                      data-testid={`unified-asset-row-${item.source}-${item.id}`}
                      data-asset-key={item.key}
                      tabIndex={0}
                      onClick={() => selectItem(item)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          selectItem(item)
                        }
                      }}
                    >
                      <td><div className="ual-table-thumb">{renderThumb(item, true)}</div></td>
                      <td><strong>{item.name}</strong>{item.offline && <span className="ual-table-offline">{t('ualOffline')}</span>}</td>
                      <td>{sourceLabel(item)}</td>
                      <td>{kindLabel(item)}</td>
                      <td>{specLabel(item)}</td>
                      <td>{usageLabel(item)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="ual-inspector" data-testid="unified-asset-inspector">
          {!selected ? (
            <div className="ual-no-selection">
              <StudioIcon name="panelRight" size={25} />
              <strong>{t('ualNoSelectionTitle')}</strong>
              <span>{t('ualNoSelectionDesc')}</span>
            </div>
          ) : (
            <div className="ual-inspector-content">
              <div className="ual-inspector-header">
                <div>
                  <span className="ual-eyebrow">{t('ualDetails')}</span>
                  <h2 title={selected.name}>{selected.name}</h2>
                </div>
                <button type="button" className="btn btn-xs" aria-label={t('commonClose')} onClick={() => setSelectedKey('')}>
                  {t('commonClose')}
                </button>
              </div>

              <div className="ual-detail-preview">{renderDetailPreview(selected)}</div>

              <div className="ual-primary-actions">
                {selected.source === 'edit-media' ? (
                  <button
                    type="button"
                    className="pill-btn uxsa-btn-strong"
                    data-testid="unified-asset-add-timeline"
                    disabled={selected.offline}
                    onClick={() => onAppendMedia(selected.media)}
                  >
                    <StudioIcon name="plus" size={12} /> {t('ualToTimeline')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="pill-btn uxsa-btn-strong"
                    data-testid="unified-asset-bind-reference"
                    disabled={busy || !hasSelectedShot}
                    title={selectedShotLabel}
                    onClick={() => onBindReference(selected.reference, 'ref')}
                  >
                    <StudioIcon name="link" size={12} /> {t('assetsMenuAddRef')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-xs"
                  data-testid="unified-asset-reveal"
                  disabled={!selected.path}
                  onClick={() => onOpenPath(selected.path)}
                >
                  <StudioIcon name="folder" size={12} /> {t('assetsMenuRevealFile')}
                </button>
              </div>

              {selected.source === 'reference' && (
                <div className="ual-reference-actions">
                  <button
                    type="button"
                    className="btn btn-xs"
                    disabled={busy || !hasSelectedShot || selected.type !== 'image'}
                    onClick={() => onBindReference(selected.reference, 'first_frame')}
                  >
                    {t('assetsActionBindFirst')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs"
                    disabled={busy || !hasSelectedShot || selected.type !== 'image'}
                    onClick={() => onBindReference(selected.reference, 'last_frame')}
                  >
                    {t('assetsActionBindLast')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs"
                    disabled={busy || !hasSelectedShot || selected.type !== 'video'}
                    onClick={() => onBindReference(selected.reference, 'motion')}
                  >
                    {t('assetsMenuSetMotion')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs"
                    disabled={busy || selected.type === 'audio' || selected.type === 'refmod' || selected.type === '3d'}
                    onClick={() => onInspectReference(selected.reference)}
                  >
                    {t('uxsaInspect')}
                  </button>
                  {selected.type === '3d' && (
                    <button type="button" className="btn btn-xs" onClick={onGotoDirector3D}>
                      {t('assetsBtnGotoDirector3d')}
                    </button>
                  )}
                </div>
              )}

              <dl className="ual-metadata">
                <div><dt>{t('ualSource')}</dt><dd>{sourceLabel(selected)}</dd></div>
                <div><dt>{t('assetsColKind')}</dt><dd>{kindLabel(selected)}</dd></div>
                <div><dt>{t('assetsColSpec')}</dt><dd>{specLabel(selected)}</dd></div>
                {selected.fps > 0 && <div><dt>FPS</dt><dd>{selected.fps}</dd></div>}
                {selected.hasAudio && <div><dt>{t('ualTypeAudio')}</dt><dd>{t('assetsMetaHasAudio')}</dd></div>}
                <div><dt>{t('ualUsage')}</dt><dd>{usageLabel(selected)}</dd></div>
                <div><dt>ID</dt><dd className="mono">{selected.id}</dd></div>
              </dl>

              {selected.usageLabels.length > 0 && (
                <section className="ual-detail-section">
                  <h3>{selected.source === 'edit-media' ? t('ualTimelineNames') : t('ualShotNames')}</h3>
                  <div className="ual-usage-list">
                    {selected.usageLabels.map((label, index) =>
                      selected.source === 'reference' ? (
                        <button
                          key={selected.usageIds[index]}
                          type="button"
                          className="ual-usage-link"
                          onClick={() => onLocateReferenceShot(selected.usageIds[index])}
                        >
                          <StudioIcon name="film" size={11} /> {label}
                        </button>
                      ) : (
                        <span key={label}>{label}</span>
                      )
                    )}
                  </div>
                </section>
              )}

              {selected.tags.length > 0 && (
                <section className="ual-detail-section">
                  <h3>{t('assetsSectionTags')}</h3>
                  <div className="tpl-tag-row">{selected.tags.map((tag) => <span key={tag} className="tpl-tag">#{tag}</span>)}</div>
                </section>
              )}

              {selected.prompt && (
                <section className="ual-detail-section">
                  <h3>{t('assetsSectionPrompt')}</h3>
                  <div className="code-block ual-prompt">{selected.prompt}</div>
                </section>
              )}

              <section className="ual-detail-section">
                <h3>{t('assetsSectionLocalPath')}</h3>
                <div className="code-block ual-path">{selected.relativePath || selected.path || t('assetsNoDiskPath')}</div>
              </section>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
