// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import { buildMediaUrl, isVideoPath, type LivePreviewState, type UpscalerEngineId } from '@shared/studioTypes'
import type { UpscaleTarget } from './AssetBrowser'
import '../styles/studio-shared.css'

export interface MediaCompareSide {
  path: string
  label: string
}

export interface MediaViewerProps {
  regionTestId?: string
  title: string
  subtitle?: string
  mediaPath: string
  upscaleTarget?: UpscaleTarget | null
  busy?: boolean
  /** Compare mode */
  canCompare?: boolean
  compareActive?: boolean
  compareLeft?: MediaCompareSide | null
  compareRight?: MediaCompareSide | null
  compareLabel?: string
  compareAspectRatio?: string
  compareButtonTestId?: string
  splitCompareTestId?: string
  onToggleCompare?: () => void
  /** Actions inside grouped menus */
  onContactSheet?: () => void
  onQuickUpscale?: (engine: UpscalerEngineId) => void
  onOpenUpscaleDrawer?: (target: UpscaleTarget) => void
  onOpenUpscalePage?: () => void
  onVerifyQa?: () => void
  onInspectKitty?: () => void
  kittyButtonTestId?: string
  onBakeRefMod?: () => void
  onOpenFolder?: (filePath: string) => void
  /** Live preview & custom slots */
  livePreview?: LivePreviewState | null
  livePreviewActive?: boolean
  livePreviewTestId?: string
  emptyContent?: React.ReactNode
  viewportOverride?: React.ReactNode
  footerBar?: React.ReactNode
}

type OpenMenuGroup = '' | 'compare' | 'upscale' | 'inspect'

export const MediaViewer: React.FC<MediaViewerProps> = ({
  regionTestId,
  title,
  subtitle,
  mediaPath,
  upscaleTarget,
  busy = false,
  canCompare = false,
  compareActive = false,
  compareLeft,
  compareRight,
  compareLabel = '卷帘对比',
  compareAspectRatio,
  compareButtonTestId = 'btn-split-compare',
  splitCompareTestId = 'split-compare-stage',
  onToggleCompare,
  onContactSheet,
  onQuickUpscale,
  onOpenUpscaleDrawer,
  onOpenUpscalePage,
  onVerifyQa,
  onInspectKitty,
  kittyButtonTestId = 'btn-kitty-preview',
  onBakeRefMod,
  onOpenFolder,
  livePreview,
  livePreviewActive,
  livePreviewTestId = 'monitor-kitty-live-hud',
  emptyContent,
  viewportOverride,
  footerBar
}) => {
  const [openGroup, setOpenGroup] = useState<OpenMenuGroup>('')
  const [splitPct, setSplitPct] = useState(50)
  const [zoomActual, setZoomActual] = useState(false)

  useEffect(() => {
    if (!openGroup) return
    const close = () => setOpenGroup('')
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenGroup('')
    }
    window.addEventListener('click', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [openGroup])

  const hasMedia = Boolean(mediaPath)
  const isVid = isVideoPath(mediaPath)
  const showCompareGroup = Boolean((canCompare && onToggleCompare) || onContactSheet)
  const showUpscaleGroup = Boolean(hasMedia && (onQuickUpscale || onOpenUpscaleDrawer || onOpenUpscalePage))
  const showInspectGroup = Boolean(hasMedia && (onVerifyQa || onInspectKitty || !isVid || onBakeRefMod))

  const renderMediaTag = (filePath: string, actualSize = false) => {
    const url = buildMediaUrl(filePath)
    if (!url) return null
    if (isVideoPath(filePath)) {
      return <video key={url} className="monitor-media" src={url} controls loop playsInline />
    }
    return (
      <img
        key={url}
        className="monitor-media"
        src={url}
        alt={title || 'Preview'}
        style={actualSize ? { maxWidth: 'none', maxHeight: 'none' } : undefined}
      />
    )
  }

  return (
    <section className="mv-stage" data-testid={regionTestId || 'region-monitor'}>
      <div className="mv-toolbar">
        <div className="mv-title-group">
          <span className="panel-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {title}
          </span>
          {subtitle && (
            <span style={{ color: 'var(--text-1)', fontSize: 11, whiteSpace: 'nowrap' }}>
              {subtitle}
            </span>
          )}
        </div>

        <div className="mv-actions-group" onClick={(e) => e.stopPropagation()}>
          {showCompareGroup && (
            <div className="mv-menu-wrap">
              <button
                type="button"
                className={`btn btn-xs ${compareActive || openGroup === 'compare' ? 'btn-accent' : ''}`}
                data-testid="mv-group-compare"
                onClick={() => setOpenGroup((g) => (g === 'compare' ? '' : 'compare'))}
              >
                对比 ▾
              </button>
              {openGroup === 'compare' && (
                <div className="mv-dropdown">
                  {canCompare && onToggleCompare && (
                    <button
                      type="button"
                      className={`mv-dropdown-item ${compareActive ? 'active' : ''}`}
                      data-testid={compareButtonTestId}
                      onClick={() => {
                        setOpenGroup('')
                        onToggleCompare()
                      }}
                    >
                      <span>{compareActive ? `✓ 退出${compareLabel}` : `⚖ ${compareLabel}`}</span>
                    </button>
                  )}
                  {onContactSheet && hasMedia && (
                    <button
                      type="button"
                      className="mv-dropdown-item"
                      data-testid="btn-contact-sheet"
                      disabled={busy}
                      onClick={() => {
                        setOpenGroup('')
                        onContactSheet()
                      }}
                    >
                      <span>🎞 3×2 接触表</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {showUpscaleGroup && (
            <div className="mv-menu-wrap">
              <button
                type="button"
                className={`btn btn-xs ${openGroup === 'upscale' ? 'btn-accent' : ''}`}
                data-testid="mv-group-upscale"
                disabled={busy}
                onClick={() => setOpenGroup((g) => (g === 'upscale' ? '' : 'upscale'))}
              >
                超分 ▾
              </button>
              {openGroup === 'upscale' && (
                <div className="mv-dropdown">
                  {onQuickUpscale && (
                    <>
                      <button
                        type="button"
                        className="mv-dropdown-item"
                        data-testid="mv-upscale-relayvsr-x2"
                        disabled={busy}
                        onClick={() => {
                          setOpenGroup('')
                          onQuickUpscale('relayvsr_x2')
                        }}
                      >
                        <span>⚡ RelayVSR 2×</span>
                      </button>
                      <button
                        type="button"
                        className="mv-dropdown-item"
                        data-testid="mv-upscale-relayvsr-x4"
                        disabled={busy}
                        onClick={() => {
                          setOpenGroup('')
                          onQuickUpscale('relayvsr_x4')
                        }}
                      >
                        <span>4K RelayVSR 4×</span>
                      </button>
                      <button
                        type="button"
                        className="mv-dropdown-item"
                        data-testid="mv-upscale-seedvr2-7b"
                        disabled={busy}
                        onClick={() => {
                          setOpenGroup('')
                          onQuickUpscale('seedvr2_7b')
                        }}
                      >
                        <span>💎 SeedVR2 7B 精修</span>
                      </button>
                    </>
                  )}
                  {onOpenUpscaleDrawer && (upscaleTarget || mediaPath) && (
                    <button
                      type="button"
                      className="mv-dropdown-item"
                      data-testid="mv-open-upscale-drawer"
                      disabled={busy}
                      onClick={() => {
                        setOpenGroup('')
                        onOpenUpscaleDrawer(
                          upscaleTarget || {
                            inputPath: mediaPath,
                            title: title || 'Upscale'
                          }
                        )
                      }}
                    >
                      <span>🎛 打开超分抽屉…</span>
                    </button>
                  )}
                  {onOpenUpscalePage && (
                    <button
                      type="button"
                      className="mv-dropdown-item"
                      data-testid="mv-open-upscale-page"
                      disabled={busy}
                      onClick={() => {
                        setOpenGroup('')
                        onOpenUpscalePage()
                      }}
                    >
                      <span>🔍 批量超分工作台 →</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {showInspectGroup && (
            <div className="mv-menu-wrap">
              <button
                type="button"
                className={`btn btn-xs ${openGroup === 'inspect' ? 'btn-accent' : ''}`}
                data-testid="mv-group-inspect"
                onClick={() => setOpenGroup((g) => (g === 'inspect' ? '' : 'inspect'))}
              >
                检查 ▾
              </button>
              {openGroup === 'inspect' && (
                <div className="mv-dropdown">
                  {onVerifyQa && (
                    <button
                      type="button"
                      className="mv-dropdown-item"
                      data-testid="btn-verify-qa"
                      disabled={busy}
                      onClick={() => {
                        setOpenGroup('')
                        onVerifyQa()
                      }}
                    >
                      <span>🛡 QA 音画体检</span>
                    </button>
                  )}
                  {onInspectKitty && (
                    <button
                      type="button"
                      className="mv-dropdown-item"
                      data-testid={kittyButtonTestId}
                      disabled={busy}
                      onClick={() => {
                        setOpenGroup('')
                        onInspectKitty()
                      }}
                    >
                      <span>🐱 Kitty 终端预览</span>
                    </button>
                  )}
                  {!isVid && (
                    <button
                      type="button"
                      className={`mv-dropdown-item ${zoomActual ? 'active' : ''}`}
                      data-testid="btn-media-zoom-actual"
                      onClick={() => {
                        setOpenGroup('')
                        setZoomActual((z) => !z)
                      }}
                    >
                      <span>{zoomActual ? '✓ 适应画布' : '🔎 1:1 原始像素'}</span>
                    </button>
                  )}
                  {onBakeRefMod && (
                    <button
                      type="button"
                      className="mv-dropdown-item"
                      data-testid="mv-bake-refmod"
                      disabled={busy}
                      onClick={() => {
                        setOpenGroup('')
                        onBakeRefMod()
                      }}
                    >
                      <span>🧬 烘焙 RefMod</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {hasMedia && onOpenFolder && (
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-media-locate"
              onClick={() => onOpenFolder(mediaPath)}
              title="在资源管理器中定位文件"
            >
              定位
            </button>
          )}
        </div>
      </div>

      <div className="monitor-viewport" style={{ overflow: zoomActual && !compareActive && !viewportOverride ? 'auto' : 'hidden' }}>
        {viewportOverride ? (
          viewportOverride
        ) : !hasMedia ? (
          emptyContent || (
            <div style={{ textAlign: 'center', color: 'var(--text-2)', lineHeight: 1.8 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>等待渲染预览</div>
              <div>选择素材或点击右下角按钮开始生成</div>
            </div>
          )
        ) : compareActive && compareLeft && compareRight ? (
          <div className="split-compare" data-testid={splitCompareTestId}>
            <div className="split-layer" style={compareAspectRatio ? { aspectRatio: compareAspectRatio } : undefined}>
              {isVideoPath(compareRight.path) ? (
                <video src={buildMediaUrl(compareRight.path)} autoPlay muted loop />
              ) : (
                <img src={buildMediaUrl(compareRight.path)} alt={compareRight.label} />
              )}
              <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}>
                {isVideoPath(compareLeft.path) ? (
                  <video src={buildMediaUrl(compareLeft.path)} autoPlay muted loop />
                ) : (
                  <img src={buildMediaUrl(compareLeft.path)} alt={compareLeft.label} />
                )}
              </div>
              <div className="split-divider" style={{ left: `${splitPct}%` }} />
              <span className="split-tag" style={{ left: 8 }}>{compareLeft.label}</span>
              <span className="split-tag" style={{ right: 8 }}>{compareRight.label}</span>
              <input
                type="range"
                min={5}
                max={95}
                value={splitPct}
                onChange={(e) => setSplitPct(Number(e.target.value))}
                style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'ew-resize', width: '100%', height: '100%' }}
                aria-label="对比滑块"
              />
            </div>
          </div>
        ) : (
          renderMediaTag(mediaPath, zoomActual)
        )}

        {(livePreviewActive || livePreview?.active) && (
          <div className="kitty-live-hud" data-testid={livePreviewTestId}>
            {livePreview?.frameDataUrl && (
              <img className="kitty-live-thumb" src={livePreview.frameDataUrl} alt="Kitty Live" />
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div>
                <b>🐱 Kitty Live Preview</b> · {livePreview?.stage || 'running'} ({livePreview?.proto || 'kitty'})
                {livePreview?.kittyFrameCount ? ` · #${livePreview.kittyFrameCount} 帧` : ''}
              </div>
              {livePreview?.stepText && (
                <div style={{ color: '#9aa3b2', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {livePreview.stepText}
                </div>
              )}
              {livePreview?.vramText && <div style={{ color: '#9aa3b2' }}>{livePreview.vramText}</div>}
            </div>
          </div>
        )}
      </div>

      {footerBar}
    </section>
  )
}
