// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import { buildMediaUrl, isVideoPath, type AssetKind, type StudioAsset } from '../studioTypes'
import { ASSET_DRAG_MIME } from '../dragConstants'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
import '../styles/studio-shared.css'
import '../styles/studio-workbenches-a.css'

export interface UpscaleTarget {
  inputPath: string
  assetId?: string
  shotId?: string
  title: string
}

export interface AssetBrowserProps {
  variant: 'full' | 'compact'
  assets: StudioAsset[]
  selectedAssetId: string
  hasSelectedShot?: boolean
  selectedShotLabel?: string
  busy: boolean
  lang?: UILanguage
  /** Compact mode customization */
  title?: string
  regionTestId?: string
  searchTestId?: string
  tabTestIdPrefix?: string
  imageOnly?: boolean
  reverseOrder?: boolean
  emptyHint?: React.ReactNode
  headerExtraActions?: React.ReactNode
  onSelectAsset: (assetId: string) => void
  onImportAsset?: (kind: AssetKind) => Promise<void> | void
  onOpenGenModal?: () => void
  onGotoImageStudio?: () => void
  onGotoDirector3D?: () => void
  onInspectKitty?: (asset: StudioAsset) => Promise<void> | void
  onBakeRefMod?: (asset: StudioAsset) => Promise<void> | void
  onBindShot?: (asset: StudioAsset, role: 'first_frame' | 'last_frame' | 'ref' | 'motion') => Promise<void> | void
  onBindViggle?: (asset: StudioAsset, mode: 'viggle_swap' | 'viggle_edit') => Promise<void> | void
  onOpenUpscaleDrawer?: (target: UpscaleTarget) => void
  onOpenFolder?: (filePath: string) => void
  onEditImageAsset?: (asset: StudioAsset) => void
  onReuseImagePrompt?: (asset: StudioAsset) => void
  onDeleteAsset: (assetId: string) => Promise<void> | void
}

const WAVE_BARS = [16, 28, 22, 36, 18, 32, 26, 40, 20, 34, 24, 30, 14]
const STAGE3D_CAPTURE_RE = /stage3d|3d\u622a\u5e27|3d_capture/i

const MENU_LABEL_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6
}

export function isStage3dCapture(asset: StudioAsset): boolean {
  const hay = `${asset.name} ${asset.filePath} ${asset.tags.join(' ')}`
  return STAGE3D_CAPTURE_RE.test(hay) || asset.tags.some((tag) => tag.toLowerCase() === '3d')
}

export function isGlbAsset(asset: StudioAsset): boolean {
  const pathLow = (asset.filePath || '').toLowerCase()
  if (/\.(glb|gltf)$/i.test(pathLow)) return true
  return asset.tags.some((tag) => {
    const tl = tag.toLowerCase()
    return tl === 'glb' || tl === 'gltf' || tl === 'sculta'
  })
}

export const AssetBrowser: React.FC<AssetBrowserProps> = ({
  variant,
  assets,
  selectedAssetId,
  hasSelectedShot = false,
  selectedShotLabel,
  busy,
  lang,
  title,
  regionTestId,
  searchTestId,
  tabTestIdPrefix,
  imageOnly = false,
  reverseOrder = false,
  emptyHint,
  headerExtraActions,
  onSelectAsset,
  onImportAsset,
  onOpenGenModal,
  onGotoImageStudio,
  onGotoDirector3D,
  onInspectKitty,
  onBakeRefMod,
  onBindShot,
  onBindViggle,
  onOpenUpscaleDrawer,
  onOpenFolder,
  onEditImageAsset,
  onReuseImagePrompt,
  onDeleteAsset
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)

  const assetTabs = useMemo<Array<{ key: 'all' | AssetKind; label: string; shortLabel: string }>>(
    () => [
      { key: 'all', label: t('assetsTabAll'), shortLabel: t('assetsTabAllShort') },
      { key: 'character', label: t('assetsTabCharacter'), shortLabel: t('assetsTabCharacterShort') },
      { key: 'prop', label: t('assetsTabProp'), shortLabel: t('assetsTabPropShort') },
      { key: 'scene', label: t('assetsTabScene'), shortLabel: t('assetsTabSceneShort') },
      { key: 'refmod', label: t('assetsTabRefmod'), shortLabel: t('assetsTabRefmod') },
      { key: 'audio', label: t('assetsTabAudio'), shortLabel: t('assetsTabAudioShort') }
    ],
    [activeLang]
  )

  const kindLabels = useMemo<Record<AssetKind, string>>(
    () => ({
      character: t('assetsKindCharacter'),
      prop: t('assetsKindProp'),
      scene: t('assetsKindScene'),
      refmod: t('assetsTabRefmod'),
      audio: t('assetsKindAudio')
    }),
    [activeLang]
  )

  const [kindTab, setKindTab] = useState<'all' | AssetKind>('all')
  const [only3dCaptures, setOnly3dCaptures] = useState(false)
  const [onlyGlbModels, setOnlyGlbModels] = useState(false)
  const [query, setQuery] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [openMenuId, setOpenMenuId] = useState<string>('')

  useEffect(() => {
    if (!openMenuId) return
    const close = () => setOpenMenuId('')
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId('')
    }
    window.addEventListener('click', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [openMenuId])

  const baseAssets = useMemo(() => {
    let list = assets
    if (imageOnly) {
      list = list.filter(
        (a) => a.kind !== 'audio' && a.kind !== 'refmod' && !isVideoPath(a.filePath) && !isGlbAsset(a)
      )
    }
    return reverseOrder ? [...list].reverse() : list
  }, [assets, imageOnly, reverseOrder])

  const counts = useMemo(() => {
    const map: Record<'all' | AssetKind, number> = {
      all: baseAssets.length,
      character: 0,
      prop: 0,
      scene: 0,
      refmod: 0,
      audio: 0
    }
    let count3d = 0
    let countGlb = 0
    for (const a of baseAssets) {
      map[a.kind] += 1
      if (isStage3dCapture(a)) count3d += 1
      if (isGlbAsset(a)) countGlb += 1
    }
    return { ...map, stage3d: count3d, glb: countGlb }
  }, [baseAssets])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return baseAssets.filter((a) => {
      if (kindTab !== 'all' && a.kind !== kindTab) return false
      if (only3dCaptures && !isStage3dCapture(a)) return false
      if (onlyGlbModels && !isGlbAsset(a)) return false
      if (!q) return true
      return (
        a.name.toLowerCase().includes(q) ||
        a.prompt.toLowerCase().includes(q) ||
        a.filePath.toLowerCase().includes(q) ||
        a.tags.some((tag) => tag.toLowerCase().includes(q))
      )
    })
  }, [baseAssets, kindTab, only3dCaptures, onlyGlbModels, query])

  const selectedAsset = useMemo(
    () => baseAssets.find((a) => a.id === selectedAssetId) || filtered[0] || null,
    [baseAssets, filtered, selectedAssetId]
  )

  const handleDragStart = (e: React.DragEvent, asset: StudioAsset) => {
    e.dataTransfer.setData(ASSET_DRAG_MIME, asset.id)
    e.dataTransfer.setData('text/plain', asset.id)
    e.dataTransfer.effectAllowed = 'copyLink'
  }

  const renderThumbContent = (asset: StudioAsset, compactThumb = false) => {
    const url = buildMediaUrl(asset.filePath)
    const isVid = isVideoPath(asset.filePath)

    if (asset.kind === 'audio') {
      return compactThumb ? (
        <StudioIcon name="music" size={12} style={{ color: 'var(--green)' }} />
      ) : (
        <div className="hub-audio-wave" aria-label={t('assetsAudioWaveAria')}>
          {WAVE_BARS.map((h, idx) => (
            <span key={idx} className="hub-audio-bar" style={{ height: `${h}px` }} />
          ))}
        </div>
      )
    }
    if (asset.kind === 'refmod' && !url) {
      return <span style={{ color: 'var(--purple)', fontWeight: 700, fontSize: compactThumb ? 10 : 12 }}>RefMod</span>
    }
    if (isGlbAsset(asset)) {
      return compactThumb ? (
        <span style={{ color: '#38bdf8', fontWeight: 700, fontSize: 10 }}>GLB</span>
      ) : (
        <div style={{ textAlign: 'center', color: '#38bdf8', padding: 8 }}>
          <div>
            <StudioIcon name="brick" size={20} />
          </div>
          <div style={{ fontSize: 10, fontWeight: 700, marginTop: 2 }}>3D .GLB</div>
        </div>
      )
    }
    if (isVid && url) {
      return <video src={url} muted preload="metadata" />
    }
    if (url) {
      return <img src={url} alt={asset.name} loading="lazy" />
    }
    return <span style={{ color: 'var(--text-faint)', fontSize: 11 }}>{t('assetsNoPreview')}</span>
  }

  const renderAssetMenu = (a: StudioAsset) => {
    if (openMenuId !== a.id) return null
    const isVid = isVideoPath(a.filePath)
    const isGlb = isGlbAsset(a)
    const isImageLike = a.kind !== 'audio' && a.kind !== 'refmod' && !isVid && !isGlb
    const canUpscale = Boolean(onOpenUpscaleDrawer && a.filePath && a.kind !== 'audio' && a.kind !== 'refmod' && !isGlb)
    const canBake = Boolean(onBakeRefMod && !isGlb && (a.kind === 'character' || a.kind === 'prop' || a.kind === 'scene'))

    return (
      <div
        className="ab-menu"
        data-testid={`asset-menu-popover-${a.id}`}
        onClick={(e) => e.stopPropagation()}
      >
        {hasSelectedShot && onBindShot && isImageLike && (
          <>
            <button
              type="button"
              className="ab-menu-item"
              data-testid={`btn-asset-bind-first-${a.id}`}
              disabled={busy}
              onClick={() => {
                setOpenMenuId('')
                void onBindShot(a, 'first_frame')
              }}
            >
              <span style={MENU_LABEL_STYLE}>
                <StudioIcon name="image" size={13} />
                {t('assetsMenuSetFirstFrame')}
              </span>
            </button>
            <button
              type="button"
              className="ab-menu-item"
              data-testid={`btn-asset-bind-last-${a.id}`}
              disabled={busy}
              onClick={() => {
                setOpenMenuId('')
                void onBindShot(a, 'last_frame')
              }}
            >
              <span style={MENU_LABEL_STYLE}>
                <StudioIcon name="film" size={13} />
                {t('assetsMenuSetLastFrame')}
              </span>
            </button>
          </>
        )}
        {hasSelectedShot && onBindShot && isVid && (
          <button
            type="button"
            className="ab-menu-item"
            data-testid={`btn-asset-bind-motion-${a.id}`}
            disabled={busy}
            onClick={() => {
              setOpenMenuId('')
              void onBindShot(a, 'motion')
            }}
          >
            <span style={MENU_LABEL_STYLE}>
              <StudioIcon name="motion" size={13} />
              {t('assetsMenuSetMotion')}
            </span>
          </button>
        )}
        {hasSelectedShot && isVid && (onBindViggle || onBindShot) && (
          <>
            <button
              type="button"
              className="ab-menu-item"
              disabled={busy}
              onClick={() => {
                setOpenMenuId('')
                void (onBindViggle ? onBindViggle(a, 'viggle_swap') : onBindShot?.(a, 'motion'))
              }}
            >
              <span style={MENU_LABEL_STYLE}>
                <StudioIcon name="mask" size={13} />
                {t('assetsMenuViggleSwap')}
              </span>
            </button>
            <button
              type="button"
              className="ab-menu-item"
              disabled={busy}
              onClick={() => {
                setOpenMenuId('')
                void (onBindViggle ? onBindViggle(a, 'viggle_edit') : onBindShot?.(a, 'motion'))
              }}
            >
              <span style={MENU_LABEL_STYLE}>
                <StudioIcon name="spark" size={13} />
                {t('assetsMenuViggleEdit')}
              </span>
            </button>
          </>
        )}
        {hasSelectedShot && onBindShot && (
          <button
            type="button"
            className="ab-menu-item"
            data-testid={`btn-asset-bind-ref-${a.id}`}
            disabled={busy}
            onClick={() => {
              setOpenMenuId('')
              void onBindShot(a, 'ref')
            }}
          >
            <span style={MENU_LABEL_STYLE}>
              <StudioIcon name="plus" size={13} />
              {t('assetsMenuAddRef')}
            </span>
          </button>
        )}

        {onEditImageAsset && isImageLike && (
          <button
            type="button"
            className="ab-menu-item"
            disabled={busy}
            onClick={() => {
              setOpenMenuId('')
              onEditImageAsset(a)
            }}
          >
            <span style={MENU_LABEL_STYLE}>
              <StudioIcon name="brush" size={13} />
              {t('assetsMenuEditImage')}
            </span>
          </button>
        )}
        {onReuseImagePrompt && isImageLike && (
          <button
            type="button"
            className="ab-menu-item"
            disabled={busy}
            onClick={() => {
              setOpenMenuId('')
              onReuseImagePrompt(a)
            }}
          >
            <span style={MENU_LABEL_STYLE}>
              <StudioIcon name="pin" size={13} />
              {t('assetsMenuReusePrompt')}
            </span>
          </button>
        )}

        {(hasSelectedShot || onEditImageAsset || onReuseImagePrompt) && <div className="ab-menu-sep" />}

        {canBake && (
          <button
            type="button"
            className="ab-menu-item"
            disabled={busy}
            onClick={() => {
              setOpenMenuId('')
              void onBakeRefMod?.(a)
            }}
          >
            <span style={MENU_LABEL_STYLE}>
              <StudioIcon name="puzzle" size={13} />
              {t('assetsMenuBakeRefmod')}
            </span>
          </button>
        )}
        {canUpscale && (
          <button
            type="button"
            className="ab-menu-item"
            disabled={busy}
            onClick={() => {
              setOpenMenuId('')
              onOpenUpscaleDrawer?.({ inputPath: a.filePath, assetId: a.id, title: a.name })
            }}
          >
            <span style={MENU_LABEL_STYLE}>
              <StudioIcon name="zoom" size={13} />
              {t('assetsMenuUpscale')}
            </span>
          </button>
        )}
        {onInspectKitty && a.kind !== 'audio' && a.kind !== 'refmod' && !isGlb && (
          <button
            type="button"
            className="ab-menu-item"
            disabled={busy}
            onClick={() => {
              setOpenMenuId('')
              void onInspectKitty(a)
            }}
          >
            <span style={MENU_LABEL_STYLE}>
              <StudioIcon name="eye" size={13} />
              {t('assetsMenuKittyInspect')}
            </span>
          </button>
        )}
        {onOpenFolder && a.filePath && (
          <button
            type="button"
            className="ab-menu-item"
            disabled={busy}
            onClick={() => {
              setOpenMenuId('')
              onOpenFolder(a.filePath)
            }}
          >
            <span style={MENU_LABEL_STYLE}>
              <StudioIcon name="folder" size={13} />
              {t('assetsMenuRevealFile')}
            </span>
          </button>
        )}
        <button
          type="button"
          className="ab-menu-item danger"
          data-testid={`btn-asset-delete-${a.id}`}
          disabled={busy}
          onClick={() => {
            setOpenMenuId('')
            void onDeleteAsset(a.id)
          }}
        >
          <span style={MENU_LABEL_STYLE}>
            <StudioIcon name="trash" size={13} />
            {t('assetsMenuDelete')}
          </span>
        </button>
      </div>
    )
  }

  const renderCard = (a: StudioAsset) => {
    const is3d = isStage3dCapture(a)
    const isGlb = isGlbAsset(a)
    const mTag = imageOnly ? a.tags.find((tag) => tag.startsWith('model:'))?.slice(6) : ''
    const tTag = imageOnly ? a.tags.find((tag) => tag.startsWith('task:'))?.slice(5) : ''

    return (
      <div
        key={a.id}
        draggable
        onDragStart={(e) => handleDragStart(e, a)}
        data-testid={variant === 'full' ? `assets-hub-card-${a.id}` : `asset-card-${a.id}`}
        className={`ab-card ${selectedAsset?.id === a.id ? 'active' : ''}`}
        onClick={() => onSelectAsset(a.id)}
        title={t('assetsCardDragTitle', { name: a.name })}
      >
        <div className="ab-card-thumb">
          {renderThumbContent(a)}
          <span className="asset-badge">{imageOnly && a.width > 0 ? `${a.width}×${a.height}` : kindLabels[a.kind]}</span>
          {isGlb ? (
            <span className="asset-badge" style={{ left: 'auto', right: 28, background: 'rgba(14, 116, 144, 0.9)' }}>
              GLB
            </span>
          ) : is3d && (
            <span className="asset-badge" style={{ left: 'auto', right: 28, background: 'rgba(139, 92, 246, 0.85)' }}>
              3D
            </span>
          )}
          <button
            type="button"
            className={`ab-more-btn ${openMenuId === a.id ? 'open' : ''}`}
            data-testid={`btn-asset-menu-${a.id}`}
            title={t('assetsMoreActionsTitle')}
            onClick={(e) => {
              e.stopPropagation()
              setOpenMenuId((cur) => (cur === a.id ? '' : a.id))
            }}
          >
            ⋯
          </button>
        </div>
        {renderAssetMenu(a)}

        <div className="ab-card-meta">
          <div className="ab-card-title-row">
            <div className="asset-name" title={a.name}>{a.name}</div>
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-faint)', display: 'flex', justifyContent: 'space-between', gap: 4 }}>
            <span>
              {mTag
                ? `${mTag}${tTag && tTag !== 't2i' ? ` · ${tTag}` : ''}`
                : a.width > 0
                  ? `${a.width}×${a.height}`
                  : a.duration > 0
                    ? `${a.duration.toFixed(1)}s`
                    : a.kind === 'refmod'
                      ? 'RefMod'
                      : t('assetsLocalAsset')}
            </span>
            {a.refmodPath && <span style={{ color: 'var(--purple)' }}>{t('assetsBaked')}</span>}
          </div>
          {variant === 'full' && a.tags.length > 0 && (
            <div className="tpl-tag-row" style={{ marginTop: 2 }}>
              {a.tags.slice(0, 2).map((tag) => (
                <span key={tag} className="tpl-tag">{tag}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  /* ==================== COMPACT VARIANT ==================== */
  if (variant === 'compact') {
    const resolvedRegionId = regionTestId || 'region-assets'
    const resolvedSearchId = searchTestId || 'asset-search'
    const resolvedTabPrefix = tabTestIdPrefix || 'asset-tab'

    return (
      <aside className="panel ab-compact-panel" data-testid={resolvedRegionId}>
        <div className="panel-header ab-compact-header">
          <span className="panel-title ab-compact-title" title={title || t('assetsCompactTitle', { count: baseAssets.length })}>
            {title || t('assetsCompactTitle', { count: baseAssets.length })}
          </span>
          <div className="ab-compact-actions">
            {headerExtraActions}
            {onOpenGenModal && (
              <button className="btn btn-xs btn-accent" data-testid="btn-open-gen" onClick={onOpenGenModal} disabled={busy}>
                {t('assetsBtnAiCreate')}
              </button>
            )}
            {onImportAsset && (
              <button
                className="btn btn-xs"
                onClick={() => void onImportAsset(kindTab === 'all' ? 'character' : kindTab)}
                disabled={busy}
              >
                {t('assetsBtnImport')}
              </button>
            )}
          </div>
        </div>

        <div className="ab-compact-search-wrap">
          <input
            className="input"
            data-testid={resolvedSearchId}
            placeholder={imageOnly ? t('assetsSearchImagesPlaceholder') : t('assetsSearchAssetsPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {!imageOnly && (
          <div className="tab-row ab-compact-tabs" data-testid={`${resolvedTabPrefix}-bar`}>
            {assetTabs.map((tab) => (
              <button
                key={tab.key}
                data-testid={`${resolvedTabPrefix}-${tab.key}`}
                className={`tab-chip ${kindTab === tab.key ? 'active' : ''}`}
                onClick={() => setKindTab(tab.key)}
              >
                {tab.shortLabel}
              </button>
            ))}
          </div>
        )}

        {hasSelectedShot && (
          <div className="ab-drag-hint">
            <span>{t('assetsDragHint')}</span>
          </div>
        )}

        <div className="panel-body ab-compact-body">
          {filtered.length === 0 ? (
            <div className="dc-empty-state-card compact" data-testid="assets-compact-empty-card" style={{ marginTop: 18 }}>
              <div className="dc-empty-state-icon" aria-hidden="true">
                <StudioIcon name="folderStack" size={16} />
              </div>
              <div className="dc-empty-state-desc">
                {emptyHint || (
                  <>
                    {t('assetsEmptyCompactLine1')}<br />{t('assetsEmptyCompactLine2')}
                  </>
                )}
              </div>
              {(onImportAsset || onOpenGenModal || onGotoImageStudio) && (
                <div className="dc-empty-state-actions">
                  {onImportAsset && (
                    <button
                      type="button"
                      className="btn btn-xs"
                      disabled={busy}
                      onClick={() => onImportAsset('character')}
                    >
                      <StudioIcon name="folder" size={11} />
                      <span>{t('assetsBtnImport')}</span>
                    </button>
                  )}
                  {(onOpenGenModal || onGotoImageStudio) && (
                    <button
                      type="button"
                      className="btn btn-xs btn-accent"
                      disabled={busy}
                      onClick={() => (onOpenGenModal ? onOpenGenModal() : onGotoImageStudio?.())}
                    >
                      <StudioIcon name="spark" size={11} />
                      <span>{onOpenGenModal ? t('assetsBtnAiCreate') : t('assetsBtnGotoImage')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="asset-grid ab-compact-grid">
              {filtered.map((a) => renderCard(a))}
            </div>
          )}
        </div>
      </aside>
    )
  }

  /* ==================== FULL VARIANT (AssetsHubView) ==================== */
  return (
    <div className="wb-view-shell" data-testid={regionTestId || 'view-assets-hub'}>
      <div className="hub-layout">
        <section className="hub-main-pane">
          <div className="hub-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="panel-title" style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <StudioIcon name="folderStack" size={14} />
                {t('assetsHubTitle', { count: baseAssets.length })}
              </span>
              <div className="tab-row" style={{ borderBottom: 'none', padding: 0 }}>
                {assetTabs.map((tab) => (
                  <button
                    key={tab.key}
                    data-testid={`assets-hub-tab-${tab.key}`}
                    className={`tab-chip ${kindTab === tab.key ? 'active' : ''}`}
                    onClick={() => setKindTab(tab.key)}
                  >
                    {tab.label} ({counts[tab.key]})
                  </button>
                ))}
                <button
                  data-testid="assets-hub-filter-3d"
                  className={`tab-chip ${only3dCaptures ? 'active' : ''}`}
                  onClick={() => setOnly3dCaptures((v) => !v)}
                  title={t('assetsFilter3dCapturesTitle')}
                >
                  <StudioIcon name="video" size={12} style={{ marginRight: 4 }} />
                  {t('assetsFilter3dCaptures', { count: counts.stage3d })}
                </button>
                <button
                  data-testid="assets-hub-filter-glb"
                  className={`tab-chip ${onlyGlbModels ? 'active' : ''}`}
                  onClick={() => setOnlyGlbModels((v) => !v)}
                  title={t('assetsFilterGlbTitle')}
                >
                  <StudioIcon name="brick" size={12} style={{ marginRight: 4 }} />
                  {t('assetsFilterGlb', { count: counts.glb })}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ width: 210 }}
                data-testid={searchTestId || 'assets-hub-search'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('assetsHubSearchPlaceholder')}
              />
              <div className="mode-switch" role="group" aria-label={t('assetsViewSwitchAria')}>
                <button
                  type="button"
                  data-testid="btn-assets-view-grid"
                  className={`mode-switch-btn ${viewMode === 'grid' ? 'active' : ''}`}
                  onClick={() => setViewMode('grid')}
                >
                  {t('assetsViewGrid')}
                </button>
                <button
                  type="button"
                  data-testid="btn-assets-view-list"
                  className={`mode-switch-btn ${viewMode === 'list' ? 'active' : ''}`}
                  onClick={() => setViewMode('list')}
                >
                  {t('assetsViewList')}
                </button>
              </div>
              {onImportAsset && (
                <>
                  <button
                    className="btn btn-xs"
                    data-testid="btn-assets-import"
                    disabled={busy}
                    onClick={() => void onImportAsset(kindTab === 'all' ? 'character' : kindTab)}
                  >
                    {t('assetsBtnImportLocal')}
                  </button>
                  <button
                    className="btn btn-xs"
                    data-testid="btn-assets-import-glb"
                    disabled={busy}
                    onClick={() => void onImportAsset('prop')}
                    title={t('assetsBtnImportGlbTitle')}
                  >
                    {t('assetsBtnImportGlb')}
                  </button>
                </>
              )}
              {onGotoImageStudio && (
                <button
                  className="btn btn-xs btn-accent"
                  data-testid="btn-assets-goto-image"
                  disabled={busy}
                  onClick={onGotoImageStudio}
                >
                  <StudioIcon name="palette" size={12} style={{ marginRight: 4 }} />
                  {t('assetsBtnGotoImage')}
                </button>
              )}
            </div>
          </div>

          <div className="panel-body" style={{ padding: viewMode === 'grid' ? '14px 16px' : '0' }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '44px 16px' }}>
                <div className="dc-empty-state-card" data-testid="assets-hub-empty-card">
                  <div className="dc-empty-state-icon" aria-hidden="true">
                    <StudioIcon name="folderStack" size={20} />
                  </div>
                  <div className="dc-empty-state-title">{t('assetsEmptyHubTitle')}</div>
                  <div className="dc-empty-state-desc">{t('assetsEmptyHubHint')}</div>
                  <div className="dc-empty-state-actions">
                    {onImportAsset && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        disabled={busy}
                        onClick={() => onImportAsset('character')}
                      >
                        <StudioIcon name="folder" size={12} />
                        <span>{t('assetsBtnImportLocal')}</span>
                      </button>
                    )}
                    {onGotoImageStudio && (
                      <button
                        type="button"
                        className="btn btn-xs btn-accent"
                        disabled={busy}
                        onClick={onGotoImageStudio}
                      >
                        <StudioIcon name="palette" size={12} />
                        <span>{t('assetsBtnGotoImage')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="hub-grid" data-testid="assets-hub-grid">
                {filtered.map((a) => renderCard(a))}
              </div>
            ) : (
              <div className="hub-table-wrap" data-testid="assets-hub-table">
                <table className="hub-table">
                  <thead>
                    <tr>
                      <th style={{ width: 72 }}>{t('assetsColPreview')}</th>
                      <th>{t('assetsColName')}</th>
                      <th>{t('assetsColKind')}</th>
                      <th>{t('assetsColSpec')}</th>
                      <th>{t('assetsColTags')}</th>
                      <th>{t('assetsColPath')}</th>
                      <th style={{ width: 165 }}>{t('assetsColActions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((a) => (
                      <tr
                        key={a.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, a)}
                        data-testid={`assets-hub-row-${a.id}`}
                        className={selectedAsset?.id === a.id ? 'active' : ''}
                        onClick={() => onSelectAsset(a.id)}
                      >
                        <td>
                          <div className="hub-table-thumb">{renderThumbContent(a, true)}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: 'var(--text)' }}>{a.name}</div>
                          {isStage3dCapture(a) && (
                            <span className="wb-pill purple" style={{ marginTop: 3 }}>{t('assetsBadge3dCapture')}</span>
                          )}
                          {isGlbAsset(a) && (
                            <span className="wb-pill" style={{ marginTop: 3, color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}>
                              {t('assetsBadgeGlbModel')}
                            </span>
                          )}
                        </td>
                        <td>{kindLabels[a.kind]}</td>
                        <td>
                          {a.width > 0 ? `${a.width}×${a.height}` : '-'}
                          {a.duration > 0 ? ` · ${a.duration.toFixed(1)}s` : ''}
                        </td>
                        <td>
                          <div className="tpl-tag-row">
                            {a.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="tpl-tag">{tag}</span>
                            ))}
                          </div>
                        </td>
                        <td
                          style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-faint)' }}
                          title={a.filePath}
                        >
                          {a.relativePath || a.filePath}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {hasSelectedShot && onBindShot && a.kind !== 'audio' && a.kind !== 'refmod' && !isVideoPath(a.filePath) && !isGlbAsset(a) && (
                              <button className="btn btn-xs" disabled={busy} onClick={() => void onBindShot(a, 'first_frame')}>
                                {t('assetsQuickFirstFrame')}
                              </button>
                            )}
                            {hasSelectedShot && isVideoPath(a.filePath) && (
                              <>
                                <button
                                  className="btn btn-xs"
                                  disabled={busy}
                                  onClick={() => void (onBindViggle ? onBindViggle(a, 'viggle_swap') : onBindShot?.(a, 'motion'))}
                                >
                                  Swap
                                </button>
                                <button
                                  className="btn btn-xs"
                                  disabled={busy}
                                  onClick={() => void (onBindViggle ? onBindViggle(a, 'viggle_edit') : onBindShot?.(a, 'motion'))}
                                >
                                  Edit
                                </button>
                              </>
                            )}
                            {onInspectKitty && (
                              <button className="btn btn-xs" disabled={busy} onClick={() => void onInspectKitty(a)}>Kitty</button>
                            )}
                            <button className="btn btn-xs" disabled={busy} onClick={() => void onDeleteAsset(a.id)}>
                              {t('assetsQuickDelete')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Right persistent inspector pane */}
        <aside className="hub-detail-pane" data-testid="assets-hub-detail">
          <div className="panel-header">
            <span className="panel-title">{t('assetsDetailTitle')}</span>
            {selectedShotLabel && <span className="wb-pill">{t('assetsCurrentShot', { label: selectedShotLabel })}</span>}
          </div>

          <div className="panel-body">
            {!selectedAsset ? (
              <div style={{ color: 'var(--text-faint)', textAlign: 'center', marginTop: 48, lineHeight: 1.7 }}>
                {t('assetsDetailEmpty')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="hub-detail-preview">
                  {(() => {
                    const url = buildMediaUrl(selectedAsset.filePath)
                    const isVid = isVideoPath(selectedAsset.filePath)
                    if (selectedAsset.kind === 'audio') {
                      return (
                        <div style={{ padding: 16, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                          <div className="hub-audio-wave">
                            {WAVE_BARS.map((h, i) => (
                              <span key={i} className="hub-audio-bar" style={{ height: `${h + 8}px` }} />
                            ))}
                          </div>
                          {url && <audio src={url} controls style={{ width: '100%' }} />}
                        </div>
                      )
                    }
                    if (selectedAsset.kind === 'refmod' && !url) {
                      return (
                        <div style={{ textAlign: 'center', color: 'var(--purple)', padding: 16 }}>
                          <div style={{ fontSize: 16, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <StudioIcon name="puzzle" size={16} />
                            {t('assetsRefmodConceptTitle')}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 6 }}>
                            {selectedAsset.refmodPath || selectedAsset.filePath}
                          </div>
                        </div>
                      )
                    }
                    if (isGlbAsset(selectedAsset)) {
                      return (
                        <div style={{ textAlign: 'center', color: '#38bdf8', padding: 16, lineHeight: 1.7 }}>
                          <div>
                            <StudioIcon name="brick" size={28} />
                          </div>
                          <div style={{ fontSize: 14, fontWeight: 800, marginTop: 4 }}>{t('assetsGlbTitle')}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                            {t('assetsGlbDesc')}
                          </div>
                          {onGotoDirector3D && (
                            <button
                              type="button"
                              className="btn btn-xs btn-purple"
                              style={{ marginTop: 8 }}
                              onClick={onGotoDirector3D}
                            >
                              <StudioIcon name="video" size={12} style={{ marginRight: 4 }} />
                              {t('assetsBtnGotoDirector3d')}
                            </button>
                          )}
                        </div>
                      )
                    }
                    if (isVid && url) {
                      return <video key={url} src={url} controls loop playsInline />
                    }
                    if (url) {
                      return <img key={url} src={url} alt={selectedAsset.name} />
                    }
                    return <span style={{ color: 'var(--text-faint)' }}>{t('assetsNoMediaFile')}</span>
                  })()}
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <b style={{ fontSize: 14, wordBreak: 'break-word' }}>{selectedAsset.name}</b>
                    <span className="wb-pill accent">{kindLabels[selectedAsset.kind]}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span>ID: {selectedAsset.id}</span>
                    {selectedAsset.width > 0 && (
                      <span>{t('assetsMetaResolution', { width: selectedAsset.width, height: selectedAsset.height })}</span>
                    )}
                    {selectedAsset.duration > 0 && (
                      <span>{t('assetsMetaDuration', { duration: selectedAsset.duration.toFixed(2) })}</span>
                    )}
                    {selectedAsset.hasAudio && <span>{t('assetsMetaHasAudio')}</span>}
                  </div>
                </div>

                {selectedAsset.tags.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', marginBottom: 5 }}>{t('assetsSectionTags')}</div>
                    <div className="tpl-tag-row">
                      {selectedAsset.tags.map((tag) => (
                        <span key={tag} className="tpl-tag">#{tag}</span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedAsset.prompt && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', marginBottom: 4 }}>{t('assetsSectionPrompt')}</div>
                    <div className="code-block" style={{ maxHeight: 110, overflowY: 'auto' }}>{selectedAsset.prompt}</div>
                  </div>
                )}

                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', marginBottom: 4 }}>{t('assetsSectionLocalPath')}</div>
                  <div className="code-block" style={{ fontSize: 10.5 }}>{selectedAsset.filePath || t('assetsNoDiskPath')}</div>
                </div>

                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', marginBottom: 6 }}>
                    {t('assetsSectionActions')}
                  </div>
                  <div className="hub-action-grid">
                    {onInspectKitty && (
                      <button
                        className="btn btn-xs"
                        data-testid="btn-hub-kitty"
                        disabled={busy || selectedAsset.kind === 'audio' || selectedAsset.kind === 'refmod' || isGlbAsset(selectedAsset)}
                        onClick={() => void onInspectKitty(selectedAsset)}
                      >
                        <StudioIcon name="eye" size={12} style={{ marginRight: 4 }} />
                        {t('assetsActionKittyInspect')}
                      </button>
                    )}

                    {onBakeRefMod && (
                      <button
                        className="btn btn-xs btn-purple"
                        data-testid="btn-hub-bake-refmod"
                        disabled={busy || isGlbAsset(selectedAsset) || !(selectedAsset.kind === 'character' || selectedAsset.kind === 'prop' || selectedAsset.kind === 'scene')}
                        onClick={() => void onBakeRefMod(selectedAsset)}
                      >
                        <StudioIcon name="puzzle" size={12} style={{ marginRight: 4 }} />
                        {t('assetsMenuBakeRefmod')}
                      </button>
                    )}

                    {onOpenUpscaleDrawer && (
                      <button
                        className="btn btn-xs"
                        data-testid="btn-hub-open-upscale"
                        disabled={busy || !selectedAsset.filePath || selectedAsset.kind === 'audio' || selectedAsset.kind === 'refmod' || isGlbAsset(selectedAsset)}
                        onClick={() => onOpenUpscaleDrawer({ inputPath: selectedAsset.filePath, assetId: selectedAsset.id, title: selectedAsset.name })}
                      >
                        <StudioIcon name="zoom" size={12} style={{ marginRight: 4 }} />
                        {t('assetsMenuUpscale')}
                      </button>
                    )}

                    {onBindShot && (
                      <>
                        <button
                          className="btn btn-xs btn-accent"
                          data-testid="btn-hub-bind-first"
                          disabled={busy || !hasSelectedShot || selectedAsset.kind === 'audio' || selectedAsset.kind === 'refmod' || isVideoPath(selectedAsset.filePath) || isGlbAsset(selectedAsset)}
                          onClick={() => void onBindShot(selectedAsset, 'first_frame')}
                        >
                          <StudioIcon name="image" size={12} style={{ marginRight: 4 }} />
                          {t('assetsActionBindFirst')}
                        </button>

                        <button
                          className="btn btn-xs"
                          data-testid="btn-hub-bind-last"
                          disabled={busy || !hasSelectedShot || selectedAsset.kind === 'audio' || selectedAsset.kind === 'refmod' || isVideoPath(selectedAsset.filePath) || isGlbAsset(selectedAsset)}
                          onClick={() => void onBindShot(selectedAsset, 'last_frame')}
                        >
                          <StudioIcon name="film" size={12} style={{ marginRight: 4 }} />
                          {t('assetsActionBindLast')}
                        </button>

                        <button
                          className="btn btn-xs"
                          data-testid="btn-hub-bind-ref"
                          disabled={busy || !hasSelectedShot}
                          onClick={() => void onBindShot(selectedAsset, 'ref')}
                        >
                          <StudioIcon name="plus" size={12} style={{ marginRight: 4 }} />
                          {t('assetsMenuAddRef')}
                        </button>

                        <button
                          className="btn btn-xs"
                          data-testid="btn-hub-bind-motion"
                          disabled={busy || !hasSelectedShot || !isVideoPath(selectedAsset.filePath)}
                          onClick={() => void onBindShot(selectedAsset, 'motion')}
                        >
                          <StudioIcon name="motion" size={12} style={{ marginRight: 4 }} />
                          {t('assetsMenuSetMotion')}
                        </button>
                      </>
                    )}

                    {isVideoPath(selectedAsset.filePath) && (onBindViggle || onBindShot) && (
                      <>
                        <button
                          className="btn btn-xs btn-purple"
                          data-testid="btn-hub-viggle-swap"
                          disabled={busy || !hasSelectedShot}
                          onClick={() => void (onBindViggle ? onBindViggle(selectedAsset, 'viggle_swap') : onBindShot?.(selectedAsset, 'motion'))}
                          title={t('assetsActionViggleSwapTitle')}
                        >
                          <StudioIcon name="mask" size={12} style={{ marginRight: 4 }} />
                          {t('assetsActionViggleSwap')}
                        </button>
                        <button
                          className="btn btn-xs btn-accent"
                          data-testid="btn-hub-viggle-edit"
                          disabled={busy || !hasSelectedShot}
                          onClick={() => void (onBindViggle ? onBindViggle(selectedAsset, 'viggle_edit') : onBindShot?.(selectedAsset, 'motion'))}
                          title={t('assetsActionViggleEditTitle')}
                        >
                          <StudioIcon name="spark" size={12} style={{ marginRight: 4 }} />
                          {t('assetsActionViggleEdit')}
                        </button>
                      </>
                    )}

                    {onOpenFolder && (
                      <button
                        className="btn btn-xs"
                        disabled={busy || !selectedAsset.filePath}
                        onClick={() => onOpenFolder(selectedAsset.filePath)}
                      >
                        <StudioIcon name="folder" size={12} style={{ marginRight: 4 }} />
                        {t('assetsMenuRevealFile')}
                      </button>
                    )}

                    <button
                      className="btn btn-xs"
                      data-testid="btn-hub-delete-asset"
                      style={{ color: 'var(--red)', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                      disabled={busy}
                      onClick={() => void onDeleteAsset(selectedAsset.id)}
                    >
                      <StudioIcon name="trash" size={12} style={{ marginRight: 4 }} />
                      {t('assetsMenuDelete')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
