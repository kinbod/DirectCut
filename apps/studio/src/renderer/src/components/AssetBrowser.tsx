// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import { buildMediaUrl, isVideoPath, type AssetKind, type StudioAsset } from '@shared/studioTypes'
import { ASSET_DRAG_MIME } from '../shell/stages'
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

const ASSET_TABS: Array<{ key: 'all' | AssetKind; label: string; shortLabel: string }> = [
  { key: 'all', label: '全部资产', shortLabel: '全部' },
  { key: 'character', label: '角色卡', shortLabel: '角色卡' },
  { key: 'prop', label: '道具卡', shortLabel: '道具卡' },
  { key: 'scene', label: '场景空镜', shortLabel: '场景空镜' },
  { key: 'refmod', label: 'RefMod', shortLabel: 'RefMod' },
  { key: 'audio', label: '音频', shortLabel: '音频' }
]

const KIND_LABELS: Record<AssetKind, string> = {
  character: '角色',
  prop: '道具',
  scene: '场景',
  refmod: 'RefMod',
  audio: '音频'
}

const WAVE_BARS = [16, 28, 22, 36, 18, 32, 26, 40, 20, 34, 24, 30, 14]

export function isStage3dCapture(asset: StudioAsset): boolean {
  const hay = `${asset.name} ${asset.filePath} ${asset.tags.join(' ')}`.toLowerCase()
  return (
    hay.includes('stage3d') ||
    hay.includes('3d截帧') ||
    hay.includes('3d_capture') ||
    asset.tags.some((t) => t.toLowerCase() === '3d')
  )
}

export function isGlbAsset(asset: StudioAsset): boolean {
  const pathLow = (asset.filePath || '').toLowerCase()
  if (/\.(glb|gltf)$/i.test(pathLow)) return true
  return asset.tags.some((t) => {
    const tl = t.toLowerCase()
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
        a.tags.some((t) => t.toLowerCase().includes(q))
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
        <span style={{ color: 'var(--green)', fontWeight: 700, fontSize: 11 }}>♪</span>
      ) : (
        <div className="hub-audio-wave" aria-label="音频波形占位">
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
          <div style={{ fontSize: 20 }}>🧱</div>
          <div style={{ fontSize: 10, fontWeight: 700 }}>3D .GLB</div>
        </div>
      )
    }
    if (isVid && url) {
      return <video src={url} muted preload="metadata" />
    }
    if (url) {
      return <img src={url} alt={asset.name} loading="lazy" />
    }
    return <span style={{ color: 'var(--text-2)', fontSize: 11 }}>无预览</span>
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
              <span>🖼 设为首帧</span>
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
              <span>🎞 设为尾帧</span>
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
            <span>🕺 设为动作源</span>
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
              <span>🎭 Viggle Swap 驱动</span>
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
              <span>✨ Viggle Edit 原视频</span>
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
            <span>➕ 加入参考槽</span>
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
            <span>🖌 以此图编辑</span>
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
            <span>📌 复用提示词</span>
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
            <span>🧩 烘焙 RefMod</span>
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
            <span>🔍 超分放大…</span>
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
            <span>🐱 Kitty 检视</span>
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
            <span>📂 定位文件</span>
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
          <span>🗑 删除资产</span>
        </button>
      </div>
    )
  }

  const renderCard = (a: StudioAsset) => {
    const is3d = isStage3dCapture(a)
    const isGlb = isGlbAsset(a)
    const mTag = imageOnly ? a.tags.find((t) => t.startsWith('model:'))?.slice(6) : ''
    const tTag = imageOnly ? a.tags.find((t) => t.startsWith('task:'))?.slice(5) : ''

    return (
      <div
        key={a.id}
        draggable
        onDragStart={(e) => handleDragStart(e, a)}
        data-testid={variant === 'full' ? `assets-hub-card-${a.id}` : `asset-card-${a.id}`}
        className={`ab-card ${selectedAsset?.id === a.id ? 'active' : ''}`}
        onClick={() => onSelectAsset(a.id)}
        title={`${a.name}（可拖拽至检视器插槽直接绑定）`}
      >
        <div className="ab-card-thumb">
          {renderThumbContent(a)}
          <span className="asset-badge">{imageOnly && a.width > 0 ? `${a.width}×${a.height}` : KIND_LABELS[a.kind]}</span>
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
            title="更多操作（首帧/尾帧/参考/超分/删除）"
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
          <div style={{ fontSize: 10, color: 'var(--text-2)', display: 'flex', justifyContent: 'space-between', gap: 4 }}>
            <span>
              {mTag
                ? `${mTag}${tTag && tTag !== 't2i' ? ` · ${tTag}` : ''}`
                : a.width > 0
                  ? `${a.width}×${a.height}`
                  : a.duration > 0
                    ? `${a.duration.toFixed(1)}s`
                    : a.kind === 'refmod'
                      ? 'RefMod'
                      : '本地资产'}
            </span>
            {a.refmodPath && <span style={{ color: 'var(--purple)' }}>已烘焙</span>}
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
        <div className="panel-header">
          <span className="panel-title">{title || `三卡参考库 (${baseAssets.length})`}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {headerExtraActions}
            {onOpenGenModal && (
              <button className="btn btn-xs btn-accent" data-testid="btn-open-gen" onClick={onOpenGenModal} disabled={busy}>
                + AI 建卡
              </button>
            )}
            {onImportAsset && (
              <button
                className="btn btn-xs"
                onClick={() => void onImportAsset(kindTab === 'all' ? 'character' : kindTab)}
                disabled={busy}
              >
                + 导入
              </button>
            )}
          </div>
        </div>

        <div style={{ padding: '6px 10px 0' }}>
          <input
            className="input"
            data-testid={resolvedSearchId}
            placeholder={imageOnly ? '搜索生成图片、模型标签...' : '搜索角色、道具、标签...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {!imageOnly && (
          <div className="tab-row">
            {ASSET_TABS.map((t) => (
              <button
                key={t.key}
                data-testid={`${resolvedTabPrefix}-${t.key}`}
                className={`tab-chip ${kindTab === t.key ? 'active' : ''}`}
                onClick={() => setKindTab(t.key)}
              >
                {t.shortLabel}
              </button>
            ))}
          </div>
        )}

        {hasSelectedShot && (
          <div className="ab-drag-hint">
            <span>拖放卡片到检视器插槽可绑定 · 点 ⋯ 更多</span>
          </div>
        )}

        <div className="panel-body">
          {filtered.length === 0 ? (
            <div style={{ color: 'var(--text-2)', textAlign: 'center', marginTop: 32, lineHeight: 1.7 }}>
              {emptyHint || (
                <>
                  暂无三卡资产<br />点击右上角「+ AI 建卡」或「+ 导入」
                </>
              )}
            </div>
          ) : (
            <div className="asset-grid">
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
              <span className="panel-title" style={{ fontSize: 14 }}>🗂 项目素材中心 ({baseAssets.length})</span>
              <div className="tab-row" style={{ borderBottom: 'none', padding: 0 }}>
                {ASSET_TABS.map((t) => (
                  <button
                    key={t.key}
                    data-testid={`assets-hub-tab-${t.key}`}
                    className={`tab-chip ${kindTab === t.key ? 'active' : ''}`}
                    onClick={() => setKindTab(t.key)}
                  >
                    {t.label} ({counts[t.key]})
                  </button>
                ))}
                <button
                  data-testid="assets-hub-filter-3d"
                  className={`tab-chip ${only3dCaptures ? 'active' : ''}`}
                  onClick={() => setOnly3dCaptures((v) => !v)}
                  title="筛选来自 3D 导演台取景器的截帧资产"
                >
                  🎥 3D 截帧 ({counts.stage3d})
                </button>
                <button
                  data-testid="assets-hub-filter-glb"
                  className={`tab-chip ${onlyGlbModels ? 'active' : ''}`}
                  onClick={() => setOnlyGlbModels((v) => !v)}
                  title="筛选 Sculta / 本地导入的 .glb 3D 模型资产"
                >
                  🧱 3D 模型 .glb ({counts.glb})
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
                placeholder="搜索名称、提示词、标签、路径..."
              />
              <div className="mode-switch" role="group" aria-label="视图切换">
                <button
                  type="button"
                  data-testid="btn-assets-view-grid"
                  className={`mode-switch-btn ${viewMode === 'grid' ? 'active' : ''}`}
                  onClick={() => setViewMode('grid')}
                >
                  网格
                </button>
                <button
                  type="button"
                  data-testid="btn-assets-view-list"
                  className={`mode-switch-btn ${viewMode === 'list' ? 'active' : ''}`}
                  onClick={() => setViewMode('list')}
                >
                  表格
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
                    + 导入本地素材
                  </button>
                  <button
                    className="btn btn-xs"
                    data-testid="btn-assets-import-glb"
                    disabled={busy}
                    onClick={() => void onImportAsset('prop')}
                    title="导入本地 .glb/.gltf 模型到道具/场景库（也可前往 3D 导演台使用 Sculta 生成 .glb）"
                  >
                    + 导入 .glb 模型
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
                  🎨 跳转 AI 生图
                </button>
              )}
            </div>
          </div>

          <div className="panel-body" style={{ padding: viewMode === 'grid' ? '14px 16px' : '0' }}>
            {filtered.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-2)', padding: '56px 16px', lineHeight: 1.8 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }}>暂无符合条件的项目素材</div>
                <div>可点击右上角「+ 导入本地素材」或「🎨 跳转 AI 生图」沉淀角色、道具、场景或 3D 导演台截帧</div>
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
                      <th style={{ width: 72 }}>预览</th>
                      <th>名称</th>
                      <th>分类</th>
                      <th>规格 / 时长</th>
                      <th>标签</th>
                      <th>路径</th>
                      <th style={{ width: 165 }}>快捷操作</th>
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
                          <div style={{ fontWeight: 700, color: 'var(--text-0)' }}>{a.name}</div>
                          {isStage3dCapture(a) && (
                            <span className="wb-pill purple" style={{ marginTop: 3 }}>3D 导演台截帧</span>
                          )}
                          {isGlbAsset(a) && (
                            <span className="wb-pill" style={{ marginTop: 3, color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}>
                              GLB 3D 模型
                            </span>
                          )}
                        </td>
                        <td>{KIND_LABELS[a.kind]}</td>
                        <td>
                          {a.width > 0 ? `${a.width}×${a.height}` : '-'}
                          {a.duration > 0 ? ` · ${a.duration.toFixed(1)}s` : ''}
                        </td>
                        <td>
                          <div className="tpl-tag-row">
                            {a.tags.slice(0, 3).map((t) => (
                              <span key={t} className="tpl-tag">{t}</span>
                            ))}
                          </div>
                        </td>
                        <td
                          style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-2)' }}
                          title={a.filePath}
                        >
                          {a.relativePath || a.filePath}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {hasSelectedShot && onBindShot && a.kind !== 'audio' && a.kind !== 'refmod' && !isVideoPath(a.filePath) && !isGlbAsset(a) && (
                              <button className="btn btn-xs" disabled={busy} onClick={() => void onBindShot(a, 'first_frame')}>首帧</button>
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
                            <button className="btn btn-xs" disabled={busy} onClick={() => void onDeleteAsset(a.id)}>删</button>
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

        {/* 右侧常驻详情面板 */}
        <aside className="hub-detail-pane" data-testid="assets-hub-detail">
          <div className="panel-header">
            <span className="panel-title">资产详情与检验面板</span>
            {selectedShotLabel && <span className="wb-pill">当前镜头：{selectedShotLabel}</span>}
          </div>

          <div className="panel-body">
            {!selectedAsset ? (
              <div style={{ color: 'var(--text-2)', textAlign: 'center', marginTop: 48, lineHeight: 1.7 }}>
                请在左侧选择或拖拽资产到检视器插槽，查看高清预览、标签、Kitty 检视或一键超分。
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
                          <div style={{ fontSize: 16, fontWeight: 800 }}>🧩 RefMod 概念模块</div>
                          <div style={{ fontSize: 11, color: 'var(--text-1)', marginTop: 6 }}>
                            {selectedAsset.refmodPath || selectedAsset.filePath}
                          </div>
                        </div>
                      )
                    }
                    if (isGlbAsset(selectedAsset)) {
                      return (
                        <div style={{ textAlign: 'center', color: '#38bdf8', padding: 16, lineHeight: 1.7 }}>
                          <div style={{ fontSize: 28 }}>🧱</div>
                          <div style={{ fontSize: 14, fontWeight: 800 }}>glTF 2.0 二进制 3D 模型 (.glb)</div>
                          <div style={{ fontSize: 11, color: 'var(--text-1)' }}>
                            可在 3D 导演台「Sculta 建模 &amp; .glb」面板实时旋转取景并多视角截帧导入分镜。
                          </div>
                          {onGotoDirector3D && (
                            <button
                              type="button"
                              className="btn btn-xs btn-purple"
                              style={{ marginTop: 8 }}
                              onClick={onGotoDirector3D}
                            >
                              🎥 前往 3D 导演台加载预览 →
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
                    return <span style={{ color: 'var(--text-2)' }}>无可用媒体文件</span>
                  })()}
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <b style={{ fontSize: 14, wordBreak: 'break-word' }}>{selectedAsset.name}</b>
                    <span className="wb-pill accent">{KIND_LABELS[selectedAsset.kind]}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span>ID: {selectedAsset.id}</span>
                    {selectedAsset.width > 0 && <span>分辨率: {selectedAsset.width}×{selectedAsset.height}</span>}
                    {selectedAsset.duration > 0 && <span>时长: {selectedAsset.duration.toFixed(2)}s</span>}
                    {selectedAsset.hasAudio && <span>含音轨</span>}
                  </div>
                </div>

                {selectedAsset.tags.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-1)', marginBottom: 5 }}>资产标签</div>
                    <div className="tpl-tag-row">
                      {selectedAsset.tags.map((t) => (
                        <span key={t} className="tpl-tag">#{t}</span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedAsset.prompt && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-1)', marginBottom: 4 }}>提示词 / 备注</div>
                    <div className="code-block" style={{ maxHeight: 110, overflowY: 'auto' }}>{selectedAsset.prompt}</div>
                  </div>
                )}

                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-1)', marginBottom: 4 }}>本地路径</div>
                  <div className="code-block" style={{ fontSize: 10.5 }}>{selectedAsset.filePath || '未写入磁盘路径'}</div>
                </div>

                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-1)', marginBottom: 6 }}>
                    绑定当前分镜与工具链操作
                  </div>
                  <div className="hub-action-grid">
                    {onInspectKitty && (
                      <button
                        className="btn btn-xs"
                        data-testid="btn-hub-kitty"
                        disabled={busy || selectedAsset.kind === 'audio' || selectedAsset.kind === 'refmod' || isGlbAsset(selectedAsset)}
                        onClick={() => void onInspectKitty(selectedAsset)}
                      >
                        🐱 Kitty 高清检视
                      </button>
                    )}

                    {onBakeRefMod && (
                      <button
                        className="btn btn-xs btn-purple"
                        data-testid="btn-hub-bake-refmod"
                        disabled={busy || isGlbAsset(selectedAsset) || !(selectedAsset.kind === 'character' || selectedAsset.kind === 'prop' || selectedAsset.kind === 'scene')}
                        onClick={() => void onBakeRefMod(selectedAsset)}
                      >
                        🧩 烘焙 RefMod
                      </button>
                    )}

                    {onOpenUpscaleDrawer && (
                      <button
                        className="btn btn-xs"
                        data-testid="btn-hub-open-upscale"
                        disabled={busy || !selectedAsset.filePath || selectedAsset.kind === 'audio' || selectedAsset.kind === 'refmod' || isGlbAsset(selectedAsset)}
                        onClick={() => onOpenUpscaleDrawer({ inputPath: selectedAsset.filePath, assetId: selectedAsset.id, title: selectedAsset.name })}
                      >
                        🔍 超分放大…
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
                          🖼 绑为首帧
                        </button>

                        <button
                          className="btn btn-xs"
                          data-testid="btn-hub-bind-last"
                          disabled={busy || !hasSelectedShot || selectedAsset.kind === 'audio' || selectedAsset.kind === 'refmod' || isVideoPath(selectedAsset.filePath) || isGlbAsset(selectedAsset)}
                          onClick={() => void onBindShot(selectedAsset, 'last_frame')}
                        >
                          🎞 绑为尾帧
                        </button>

                        <button
                          className="btn btn-xs"
                          data-testid="btn-hub-bind-ref"
                          disabled={busy || !hasSelectedShot}
                          onClick={() => void onBindShot(selectedAsset, 'ref')}
                        >
                          ➕ 加入参考槽
                        </button>

                        <button
                          className="btn btn-xs"
                          data-testid="btn-hub-bind-motion"
                          disabled={busy || !hasSelectedShot || !isVideoPath(selectedAsset.filePath)}
                          onClick={() => void onBindShot(selectedAsset, 'motion')}
                        >
                          🕺 设为动作源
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
                          title="绑定为 Viggle-Remake NVFP4 角色替换驱动源视频"
                        >
                          🎭 设为 Viggle Swap 驱动
                        </button>
                        <button
                          className="btn btn-xs btn-accent"
                          data-testid="btn-hub-viggle-edit"
                          disabled={busy || !hasSelectedShot}
                          onClick={() => void (onBindViggle ? onBindViggle(selectedAsset, 'viggle_edit') : onBindShot?.(selectedAsset, 'motion'))}
                          title="绑定为 Viggle-Remake NVFP4 视频重绘/换景原视频"
                        >
                          ✨ 设为 Viggle Edit 原视频
                        </button>
                      </>
                    )}

                    {onOpenFolder && (
                      <button
                        className="btn btn-xs"
                        disabled={busy || !selectedAsset.filePath}
                        onClick={() => onOpenFolder(selectedAsset.filePath)}
                      >
                        📂 定位文件
                      </button>
                    )}

                    <button
                      className="btn btn-xs"
                      data-testid="btn-hub-delete-asset"
                      style={{ color: 'var(--red)', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                      disabled={busy}
                      onClick={() => void onDeleteAsset(selectedAsset.id)}
                    >
                      🗑 删除资产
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
