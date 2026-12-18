// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { SHAPE_PRESETS, type ShapeKind } from '../../../shared/clipMotion'
import {
  FILM_LOOK_PRESETS,
  FX_PRESETS,
  TEXT_ANIMATION_PRESETS,
  TRANSITION_PRESETS,
  type TextAnimationId,
  type Wave2FxKind,
  type Wave2TransitionKind
} from '../../../shared/wave2Catalog'
import { getWaveBTranslations } from '../i18nWaveB'
import { TITLE_LANGUAGE_PRESETS, type Clip } from '../types/project'
import { ShapeSvgIcon } from './InspectorShape'
import { MediaLibraryPane, type MediaLibraryPaneProps } from './MediaLibraryPane'
import type { GalleryTab, SoundLibraryAssetInfo } from './VisualGalleryModal'

export type DockTab = 'media' | 'audio' | 'text' | 'fx' | 'transitions' | 'looks' | 'shapes'

export interface ResourceDockPaneProps extends Omit<MediaLibraryPaneProps, 'embedded'> {
  selectedClip: Clip | null
  activeLookId?: string
  onApplyFx: (fxKind: Wave2FxKind) => void
  onApplyTransition: (kind: Wave2TransitionKind, duration: number) => void
  onAddTransitionClip: (kind: Wave2TransitionKind, duration: number) => void
  onApplyLook: (lookId: string) => void
  onApplyTextAnimation: (
    animId: Exclude<TextAnimationId, 'none'>,
    sampleText: string,
    secondarySample?: string
  ) => void
  onAddShape: (shapeKind: ShapeKind) => void
  onAddPlainTitle: () => void
  onAddTitlePreset?: (presetId: string) => void
  onInsertSoundAsset: (item: {
    id: string
    name: string
    absPath: string
    category: string
    duration: number
  }) => Promise<void> | void
  onOpenGallery: (tab: GalleryTab) => void
}

const FX_CAT_COLOR: Readonly<Record<string, string>> = {
  blur: '#38bdf8',
  optics: '#818cf8',
  film: '#f59e0b',
  kinetic: '#f43f5e',
  retro: '#ec4899',
  stylize: '#a855f7',
  keying: '#10b981'
}

const DOCK_TABS: ReadonlyArray<{ id: DockTab; icon: string; zh: string; en: string }> = [
  { id: 'media', icon: '◫', zh: '媒体', en: 'Media' },
  { id: 'audio', icon: '♫', zh: '音频', en: 'Audio' },
  { id: 'text', icon: 'T', zh: '文本', en: 'Text' },
  { id: 'fx', icon: '✦', zh: '特效', en: 'FX' },
  { id: 'transitions', icon: '⇄', zh: '转场', en: 'Trans' },
  { id: 'looks', icon: '◐', zh: '滤镜', en: 'Looks' },
  { id: 'shapes', icon: '◇', zh: '形状', en: 'Shapes' }
]

export const ResourceDockPane: React.FC<ResourceDockPaneProps> = React.memo((props) => {
  const {
    language,
    libWidth,
    dragHover,
    selectedClip,
    activeLookId,
    onApplyFx,
    onApplyTransition,
    onAddTransitionClip,
    onApplyLook,
    onApplyTextAnimation,
    onAddShape,
    onAddPlainTitle,
    onAddTitlePreset,
    onInsertSoundAsset,
    onOpenGallery,
    ...mediaProps
  } = props

  const zh = language.toLowerCase().startsWith('zh')
  const wb = getWaveBTranslations(language)
  const [dockTab, setDockTab] = useState<DockTab>('media')
  const [dockSearch, setDockSearch] = useState('')
  const [fxCat, setFxCat] = useState<string>('all')
  const [trCat, setTrCat] = useState<string>('all')
  const [trMode, setTrMode] = useState<'clip' | 'seam'>('clip')
  const [lookCat, setLookCat] = useState<string>('all')
  const [audioCat, setAudioCat] = useState<string>('all')
  const [soundItems, setSoundItems] = useState<SoundLibraryAssetInfo[]>([])
  const [playingId, setPlayingId] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (dockTab !== 'audio') {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      setPlayingId(null)
      return
    }
    if (soundItems.length > 0) return
    let cancelled = false
    void window.directCut
      ?.listSoundLibrary?.()
      .then((res) => {
        if (!cancelled && res?.ok && Array.isArray(res.items)) {
          setSoundItems(res.items)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [dockTab, soundItems.length])

  const handleTogglePreview = async (item: SoundLibraryAssetInfo): Promise<void> => {
    if (playingId === item.id) {
      audioRef.current?.pause()
      audioRef.current = null
      setPlayingId(null)
      return
    }
    audioRef.current?.pause()
    audioRef.current = null
    setPlayingId(null)
    try {
      const res = await window.directCut?.readSoundLibraryPreview?.(item.id)
      if (!res?.ok || !res.dataUrl) return
      const el = new Audio(res.dataUrl)
      audioRef.current = el
      setPlayingId(item.id)
      el.onended = () => {
        if (audioRef.current === el) {
          audioRef.current = null
          setPlayingId(null)
        }
      }
      await el.play().catch(() => setPlayingId(null))
    } catch {
      setPlayingId(null)
    }
  }

  const q = dockSearch.trim().toLowerCase()
  const activeFxSet = useMemo(
    () => new Set((selectedClip?.fxStack ?? []).map((f) => f.kind)),
    [selectedClip?.fxStack]
  )

  const filteredFx = useMemo(
    () =>
      FX_PRESETS.filter((f) => {
        if (fxCat !== 'all' && f.category !== fxCat) return false
        if (!q) return true
        return f.id.includes(q) || f.nameEn.toLowerCase().includes(q) || f.nameZh.includes(q)
      }),
    [fxCat, q]
  )

  const filteredTr = useMemo(
    () =>
      TRANSITION_PRESETS.filter((t) => {
        if (trCat !== 'all' && t.category !== trCat) return false
        if (!q) return true
        return t.id.toLowerCase().includes(q) || t.nameEn.toLowerCase().includes(q) || t.nameZh.includes(q)
      }),
    [trCat, q]
  )

  const filteredLooks = useMemo(
    () =>
      FILM_LOOK_PRESETS.filter((l) => {
        if (lookCat !== 'all' && l.group !== lookCat) return false
        if (!q) return true
        return l.id.toLowerCase().includes(q) || l.nameZh.includes(q)
      }),
    [lookCat, q]
  )

  const filteredAudio = useMemo(
    () =>
      soundItems.filter((it) => {
        if (audioCat !== 'all' && it.category !== audioCat) return false
        if (!q) return true
        return (
          it.id.toLowerCase().includes(q) ||
          it.name_en.toLowerCase().includes(q) ||
          it.name_zh.includes(q) ||
          (it.tags ?? []).some((tg) => tg.toLowerCase().includes(q))
        )
      }),
    [soundItems, audioCat, q]
  )

  const filteredTextAnims = useMemo(
    () =>
      TEXT_ANIMATION_PRESETS.filter(
        (ta) => !q || ta.id.includes(q) || ta.nameEn.toLowerCase().includes(q) || ta.nameZh.includes(q)
      ),
    [q]
  )

  const filteredTitleLangPresets = useMemo(
    () =>
      TITLE_LANGUAGE_PRESETS.filter(
        (tp) =>
          !q ||
          tp.id.includes(q) ||
          tp.nativeName.toLowerCase().includes(q) ||
          tp.englishName.toLowerCase().includes(q) ||
          tp.sampleText.toLowerCase().includes(q)
      ),
    [q]
  )

  const filteredShapes = useMemo(
    () =>
      SHAPE_PRESETS.filter(
        (sp) => !q || sp.id.includes(q) || sp.nameEn.toLowerCase().includes(q) || sp.nameZh.includes(q)
      ),
    [q]
  )

  const mapDockToGallery = (d: DockTab): GalleryTab => {
    if (d === 'text') return 'text_anim'
    if (d === 'audio') return 'audio'
    if (d === 'transitions') return 'transitions'
    if (d === 'looks') return 'looks'
    if (d === 'shapes') return 'shapes'
    return 'fx'
  }

  return (
    <aside
      className="library-pane"
      data-shortcut-surface={dockTab === 'media' ? 'media' : undefined}
      data-testid="media-library-pane"
      data-swarm-zone="media"
      data-magic-anchor="library"
      style={{
        width: libWidth,
        outline: dragHover ? '2px solid var(--accent)' : 'none',
        outlineOffset: -2
      }}
    >
      <nav className="resource-dock-nav" aria-label={zh ? '剪辑资源导航' : 'Resource Dock'}>
        {DOCK_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`dock-tab-${t.id}`}
            className={`resource-dock-tab${dockTab === t.id ? ' active' : ''}`}
            onClick={() => setDockTab(t.id)}
            title={zh ? t.zh : t.en}
          >
            <span className="resource-dock-tab-ico" aria-hidden="true">
              {t.icon}
            </span>
            <span className="resource-dock-tab-lbl">{zh ? t.zh : t.en}</span>
          </button>
        ))}
      </nav>

      <div className="resource-dock-body">
        {dockTab === 'media' ? (
          <MediaLibraryPane
            {...mediaProps}
            embedded
            language={language}
            libWidth={libWidth}
            dragHover={dragHover}
          />
        ) : (
          <div className="dock-panel-wrap">
            <div className="dock-panel-head">
              <input
                className="search-box"
                style={{ margin: 0, flex: 1, minWidth: 0, height: 26 }}
                placeholder={zh ? '搜索资源预设…' : 'Search presets…'}
                value={dockSearch}
                onChange={(e) => setDockSearch(e.target.value)}
              />
              <button
                type="button"
                className="tool-btn"
                style={{ height: 26, padding: '0 8px', flexShrink: 0 }}
                onClick={() => onOpenGallery(mapDockToGallery(dockTab))}
                title={zh ? '在放大画廊中全屏实时预演' : 'Open full preview gallery'}
              >
                {zh ? '放大' : 'Expand'}
              </button>
            </div>

            {dockTab === 'audio' && (
              <div className="dock-filter-pills">
                {(
                  [
                    ['all', zh ? '全部' : 'All'],
                    ['bgm', 'AI 配乐'],
                    ['transition', 'Whoosh'],
                    ['impact', zh ? '重音' : 'Impact'],
                    ['riser', 'Riser'],
                    ['ui', 'UI'],
                    ['ambience', zh ? '环境' : 'Amb']
                  ] as const
                ).map(([cat, lbl]) => (
                  <button
                    key={cat}
                    type="button"
                    className={`dock-pill${audioCat === cat ? ' active' : ''}`}
                    onClick={() => setAudioCat(cat)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            {dockTab === 'fx' && (
              <div className="dock-filter-pills">
                {(
                  [
                    ['all', zh ? '全部(44)' : 'All'],
                    ['blur', zh ? '模糊' : 'Blur'],
                    ['optics', zh ? '光学' : 'Optics'],
                    ['film', zh ? '胶片' : 'Film'],
                    ['kinetic', zh ? '抖动' : 'Kinetic'],
                    ['retro', zh ? '复古' : 'Retro'],
                    ['stylize', zh ? '风格' : 'Stylize']
                  ] as const
                ).map(([cat, lbl]) => (
                  <button
                    key={cat}
                    type="button"
                    className={`dock-pill${fxCat === cat ? ' active' : ''}`}
                    onClick={() => setFxCat(cat)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            {dockTab === 'transitions' && (
              <>
                <div className="dock-filter-pills" style={{ justifyContent: 'space-between' }}>
                  <button
                    type="button"
                    className={`dock-pill${trMode === 'clip' ? ' active' : ''}`}
                    onClick={() => setTrMode('clip')}
                  >
                    {zh ? '⇄ 独立转场片段' : '⇄ Transition Clip'}
                  </button>
                  <button
                    type="button"
                    className={`dock-pill${trMode === 'seam' ? ' active' : ''}`}
                    onClick={() => setTrMode('seam')}
                  >
                    {zh ? '◧ 接缝转场' : '◧ Seam'}
                  </button>
                </div>
                <div className="dock-filter-pills">
                  {(
                    [
                      ['all', zh ? '全部(32)' : 'All'],
                      ['classic', zh ? '经典' : 'Classic'],
                      ['kinetic', zh ? '冲击' : 'Kinetic'],
                      ['optical', zh ? '光学' : 'Optical'],
                      ['geometric', zh ? '几何' : 'Geom']
                    ] as const
                  ).map(([cat, lbl]) => (
                    <button
                      key={cat}
                      type="button"
                      className={`dock-pill${trCat === cat ? ' active' : ''}`}
                      onClick={() => setTrCat(cat)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </>
            )}

            {dockTab === 'looks' && (
              <div className="dock-filter-pills">
                {(
                  [
                    ['all', zh ? '全部(36)' : 'All'],
                    ['film_stock', zh ? '胶片' : 'Film'],
                    ['cinema', zh ? '电影' : 'Cinema'],
                    ['mono_retro', zh ? '黑白/复古' : 'Mono'],
                    ['classic', zh ? '经典' : 'Classic']
                  ] as const
                ).map(([cat, lbl]) => (
                  <button
                    key={cat}
                    type="button"
                    className={`dock-pill${lookCat === cat ? ' active' : ''}`}
                    onClick={() => setLookCat(cat)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            <div className="dock-panel-scroll">
              {dockTab === 'audio' && (
                <div className="dock-card-grid">
                  {filteredAudio.map((it) => {
                    const isPlay = playingId === it.id
                    return (
                      <div
                        key={it.id}
                        data-testid={`dock-audio-${it.id}`}
                        className={`dock-card${isPlay ? ' active' : ''}`}
                        style={{ cursor: 'default' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                          <button
                            type="button"
                            className="tool-btn"
                            style={{ height: 22, padding: '0 6px', fontSize: 10 }}
                            onClick={() => void handleTogglePreview(it)}
                          >
                            {isPlay ? '⏹' : '▶'}
                          </button>
                          <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-dim)' }}>
                            {it.duration.toFixed(1)}s
                          </span>
                        </div>
                        <span className="dock-card-title" title={zh ? it.name_zh : it.name_en}>
                          {zh ? it.name_zh : it.name_en}
                        </span>
                        <button
                          type="button"
                          className="tool-btn active"
                          style={{ width: '100%', height: 22, fontSize: 10, justifyContent: 'center' }}
                          disabled={!it.exists}
                          onClick={() =>
                            void Promise.resolve(
                              onInsertSoundAsset({
                                id: it.id,
                                name: zh ? it.name_zh : it.name_en,
                                absPath: it.absPath,
                                category: it.category,
                                duration: it.duration
                              })
                            )
                          }
                        >
                          {zh ? '＋ 插轨' : '＋ Add'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}

              {dockTab === 'text' && (
                <>
                  <button
                    type="button"
                    className="pill-btn prominent"
                    style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }}
                    onClick={onAddPlainTitle}
                  >
                    {zh ? '＋ 添加默认字幕 / 标题' : '＋ Add Title Overlay'}
                  </button>

                  {filteredTitleLangPresets.length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      <div
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          color: 'var(--text-dim)',
                          marginBottom: 5,
                          letterSpacing: 0.2
                        }}
                      >
                        {wb.dockMultilangPresets}
                      </div>
                      <div className="dock-card-grid">
                        {filteredTitleLangPresets.map((tp) => (
                          <button
                            key={tp.id}
                            type="button"
                            data-testid={`dock-title-preset-${tp.id}`}
                            className="dock-card"
                            onClick={() => onAddTitlePreset?.(tp.id)}
                            title={`${tp.nativeName} (${tp.englishName}) · ${tp.direction.toUpperCase()}`}
                          >
                            <div
                              dir={tp.direction}
                              style={{
                                height: 34,
                                borderRadius: 5,
                                padding: '0 6px',
                                background: `rgba(${Math.round(tp.backdropColor.r * 255)},${Math.round(tp.backdropColor.g * 255)},${Math.round(tp.backdropColor.b * 255)},0.92)`,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: 11,
                                color: `rgba(${Math.round(tp.textColor.r * 255)},${Math.round(tp.textColor.g * 255)},${Math.round(tp.textColor.b * 255)},1)`,
                                overflow: 'hidden',
                                whiteSpace: 'nowrap',
                                textOverflow: 'ellipsis'
                              }}
                            >
                              {tp.sampleText}
                            </div>
                            <span className="dock-card-title">{tp.nativeName}</span>
                            <span className="dock-card-sub mono">
                              {tp.id} · {tp.direction.toUpperCase()}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="dock-card-grid">
                    {filteredTextAnims.map((ta) => (
                      <button
                        key={ta.id}
                        type="button"
                        data-testid={`dock-text-${ta.id}`}
                        className="dock-card"
                        onClick={() =>
                          onApplyTextAnimation(ta.id, ta.sampleText, ta.secondarySample)
                        }
                      >
                        <div
                          style={{
                            height: 36,
                            borderRadius: 5,
                            background: 'linear-gradient(135deg, #1b2232, #101218)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: 12,
                            color: ta.accentRgba
                              ? `rgba(${Math.round(ta.accentRgba.r * 255)},${Math.round(ta.accentRgba.g * 255)},${Math.round(ta.accentRgba.b * 255)},1)`
                              : '#f1f5f9'
                          }}
                        >
                          {ta.sampleText.slice(0, 6)}
                        </div>
                        <span className="dock-card-title">{zh ? ta.nameZh : ta.nameEn}</span>
                        <span className="dock-card-sub mono">{ta.id}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {dockTab === 'fx' && (
                <div className="dock-card-grid">
                  {filteredFx.map((fx) => {
                    const active = activeFxSet.has(fx.id)
                    const catAccent = FX_CAT_COLOR[fx.category] ?? '#ff4a1c'
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        data-testid={`dock-fx-${fx.id}`}
                        className={`dock-card${active ? ' active' : ''}`}
                        onClick={() => onApplyFx(fx.id)}
                      >
                        <div
                          style={{
                            height: 32,
                            borderRadius: 5,
                            background: `linear-gradient(135deg, ${catAccent}33, #12151f)`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 10.5,
                            fontWeight: 600,
                            color: catAccent
                          }}
                        >
                          {active ? (zh ? '已启用' : 'ON') : fx.category.toUpperCase()}
                        </div>
                        <span className="dock-card-title">{zh ? fx.nameZh : fx.nameEn}</span>
                        <span className="dock-card-sub mono">{fx.id}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {dockTab === 'transitions' && (
                <div className="dock-card-grid">
                  {filteredTr.map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      data-testid={`dock-tr-${tr.id}`}
                      className="dock-card"
                      onClick={() =>
                        trMode === 'clip'
                          ? onAddTransitionClip(tr.id, tr.defaultDuration)
                          : onApplyTransition(tr.id, tr.defaultDuration)
                      }
                    >
                      <div
                        style={{
                          height: 32,
                          borderRadius: 5,
                          background: `linear-gradient(90deg, ${tr.accent}28, #141722, ${tr.accent}44)`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 600,
                          color: tr.accent
                        }}
                      >
                        ⇄ {tr.defaultDuration.toFixed(2)}s
                      </div>
                      <span className="dock-card-title">{zh ? tr.nameZh : tr.nameEn}</span>
                      <span className="dock-card-sub mono">{tr.id}</span>
                    </button>
                  ))}
                </div>
              )}

              {dockTab === 'looks' && (
                <div className="dock-card-grid">
                  {filteredLooks.map((lk) => {
                    const active = activeLookId === lk.id
                    return (
                      <button
                        key={lk.id}
                        type="button"
                        data-testid={`dock-look-${lk.id}`}
                        className={`dock-card${active ? ' active' : ''}`}
                        onClick={() => onApplyLook(lk.id)}
                      >
                        <div
                          style={{
                            height: 28,
                            borderRadius: 5,
                            background: `linear-gradient(90deg, ${lk.swatch[0]}, ${lk.swatch[1]}, ${lk.swatch[2]})`
                          }}
                        />
                        <span className="dock-card-title">{zh ? lk.nameZh : lk.id}</span>
                        <span className="dock-card-sub">{lk.id}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {dockTab === 'shapes' && (
                <div className="dock-card-grid">
                  {filteredShapes.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      data-testid={`dock-shape-${sp.id}`}
                      className="dock-card"
                      onClick={() => onAddShape(sp.id)}
                    >
                      <div
                        style={{
                          height: 44,
                          borderRadius: 5,
                          background: 'radial-gradient(circle at 35% 30%, #1d2738, #0f121a)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <ShapeSvgIcon kind={sp.id} size={28} color={sp.accent} />
                      </div>
                      <span className="dock-card-title">{zh ? sp.nameZh : sp.nameEn}</span>
                      <span className="dock-card-sub mono">{sp.id}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  )
})

ResourceDockPane.displayName = 'ResourceDockPane'
