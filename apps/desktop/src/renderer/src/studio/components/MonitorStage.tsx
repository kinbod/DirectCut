// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import type { LivePreviewState, ShotTake, StudioShot, UpscalerEngineId } from '../studioTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
import type { UpscaleTarget } from './AssetBrowser'
import { MediaViewer } from './MediaViewer'

export interface MonitorStageProps {
  shot: StudioShot | null
  busy: boolean
  leftTakeId: string
  rightTakeId: string
  livePreview?: LivePreviewState | null
  lang?: UILanguage
  onSelectTake: (takeId: string) => void
  onSetCompareTakes: (leftId: string, rightId: string) => void
  onUpscaleTake: (engine: UpscalerEngineId) => void
  onOpenUpscaleDrawer?: (target: UpscaleTarget) => void
  onContactSheet: () => void
  onVerifyQa: () => void
  onInspectKitty?: () => void
  onOpenFolder: (filePath: string) => void
  onAddShot?: () => void
  onRenderDraft?: () => void
}

export const MonitorStage: React.FC<MonitorStageProps> = ({
  shot,
  busy,
  leftTakeId,
  rightTakeId,
  livePreview,
  lang,
  onSelectTake,
  onSetCompareTakes,
  onUpscaleTake,
  onOpenUpscaleDrawer,
  onContactSheet,
  onVerifyQa,
  onInspectKitty,
  onOpenFolder,
  onAddShot,
  onRenderDraft
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [compareMode, setCompareMode] = useState(false)

  const tierLabel = (tier: ShotTake['tier']): string =>
    tier === 'draft'
      ? t('uxcpTierDraft')
      : tier === 'balanced_latent_up'
        ? t('uxcpTierLatent')
        : tier === 'native_1080p'
          ? t('uxcpTierNative')
          : t('uxcpTier7b')
  const tierTech = (tier: ShotTake['tier']): string =>
    tier === 'draft'
      ? 'Draft'
      : tier === 'balanced_latent_up'
        ? 'LatentUp'
        : tier === 'native_1080p'
          ? 'Native1080p'
          : 'SeedVR7B'

  const takes = shot?.takes || []
  const activeTake: ShotTake | null =
    takes.find((tk) => tk.id === shot?.activeTakeId) || (takes.length > 0 ? takes[takes.length - 1] : null)

  const leftTake = takes.find((tk) => tk.id === leftTakeId) || takes[0] || null
  const rightTake = takes.find((tk) => tk.id === rightTakeId) || takes[takes.length - 1] || null
  const canCompare = takes.length >= 2 && Boolean(leftTake && rightTake && leftTake.id !== rightTake.id)

  const title = shot ? `${shot.code} · ${shot.title}` : t('uxcpMonTitle')
  const subtitle = activeTake
    ? `${activeTake.width}×${activeTake.height} · ${activeTake.wallSec.toFixed(2)}s${activeTake.peakVramGib > 0 ? ` · ${activeTake.peakVramGib.toFixed(1)} GiB` : ''}`
    : undefined

  const effectiveFps =
    shot?.fps && shot.fps > 0
      ? shot.fps
      : activeTake && activeTake.frames > 0 && activeTake.durationSec > 0
        ? Math.max(1, Math.round(activeTake.frames / activeTake.durationSec))
        : 24
  const totalFramesHint =
    activeTake && activeTake.frames > 0
      ? activeTake.frames
      : shot && shot.frames > 0
        ? shot.frames
        : undefined
  const aspectW = activeTake?.width || shot?.width || 0
  const aspectH = activeTake?.height || shot?.height || 0
  const compareAspectRatio = aspectW > 0 && aspectH > 0 ? `${aspectW}/${aspectH}` : undefined

  return (
    <MediaViewer
      regionTestId="region-monitor"
      title={title}
      subtitle={subtitle}
      mediaPath={activeTake?.outputPath || ''}
      fps={effectiveFps}
      totalFramesHint={totalFramesHint}
      upscaleTarget={
        activeTake && shot
          ? { inputPath: activeTake.outputPath, shotId: shot.id, title: `${shot.code} · ${shot.title}` }
          : null
      }
      busy={busy}
      lang={activeLang}
      canCompare={canCompare}
      compareActive={compareMode}
      compareLabel={t('uxcpCompareLabel')}
      compareAspectRatio={compareAspectRatio}
      compareButtonTestId="btn-split-compare"
      splitCompareTestId="split-compare-stage"
      compareLeft={
        leftTake
          ? { path: leftTake.outputPath, label: t('uxcpCompareLeft', { tier: tierLabel(leftTake.tier), width: leftTake.width }) }
          : null
      }
      compareRight={
        rightTake
          ? { path: rightTake.outputPath, label: t('uxcpCompareRight', { tier: tierLabel(rightTake.tier), width: rightTake.width }) }
          : null
      }
      onToggleCompare={() => {
        if (!compareMode && takes.length >= 2) {
          onSetCompareTakes(takes[0].id, takes[takes.length - 1].id)
        }
        setCompareMode((v) => !v)
      }}
      onContactSheet={activeTake ? onContactSheet : undefined}
      onQuickUpscale={activeTake ? onUpscaleTake : undefined}
      onOpenUpscaleDrawer={activeTake ? onOpenUpscaleDrawer : undefined}
      onVerifyQa={activeTake ? onVerifyQa : undefined}
      onInspectKitty={activeTake ? onInspectKitty : undefined}
      onOpenFolder={onOpenFolder}
      livePreview={livePreview}
      livePreviewTestId="monitor-kitty-live-hud"
      emptyContent={
        shot ? (
          <div className="dc-empty-state-card" data-testid="produce-monitor-empty-card">
            <div className="dc-empty-state-icon" aria-hidden="true">
              <StudioIcon name="clapper" size={20} />
            </div>
            <div className="dc-empty-state-title">{t('monEmptyTitle')}</div>
            <div className="dc-empty-state-desc">
              <span>{t('monEmptyHintBefore')} </span>
              <strong style={{ color: 'var(--text)' }}>{t('uxcpRenderDraft')}</strong>
              <span> {t('monEmptyHintAfter')}</span>
            </div>
            {onRenderDraft && (
              <div className="dc-empty-state-actions">
                <button
                  type="button"
                  className="btn btn-xs"
                  disabled={busy}
                  onClick={onRenderDraft}
                  title={t('uxcpRenderDraftTitle')}
                >
                  <StudioIcon name="bolt" size={12} />
                  <span>{t('uxcpRenderDraft')}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="dc-empty-state-card" data-testid="produce-monitor-empty-card">
            <div className="dc-empty-state-icon" aria-hidden="true">
              <StudioIcon name="clapper" size={20} />
            </div>
            <div className="dc-empty-state-title">{t('uxcpMonEmptyNoShotTitle')}</div>
            <div className="dc-empty-state-desc">{t('uxcpMonEmptyNoShotDesc')}</div>
            {onAddShot && (
              <div className="dc-empty-state-actions">
                <button
                  type="button"
                  className="btn btn-xs"
                  disabled={busy}
                  onClick={onAddShot}
                >
                  <StudioIcon name="plus" size={12} />
                  <span>{t('adaptBtnAddShot')}</span>
                </button>
              </div>
            )}
          </div>
        )
      }
      footerBar={
        <div className="monitor-bar">
          <div className="take-pills">
            <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>{t('uxcpTakeLabel')}</span>
            {takes.length === 0 ? (
              <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>{t('monTakeEmpty')}</span>
            ) : (
              takes.map((tk, idx) => (
                <button
                  key={tk.id}
                  data-testid={`take-pill-${idx}`}
                  className={`take-pill ${activeTake?.id === tk.id ? 'active' : ''}`}
                  title={`T${idx + 1} · ${tierTech(tk.tier)} (${tk.width}×${tk.height})`}
                  onClick={() => onSelectTake(tk.id)}
                >
                  T{idx + 1} · {tierLabel(tk.tier)} ({tk.width}×{tk.height})
                </button>
              ))
            )}
          </div>
          {compareMode && leftTake && rightTake && (
            <div className="take-compare-controls" data-testid="take-compare-controls">
              {(['left', 'right'] as const).map((side) => {
                const sideTake = side === 'left' ? leftTake : rightTake
                const otherTake = side === 'left' ? rightTake : leftTake
                return (
                  <label key={side} className="take-compare-picker">
                    <span>{side === 'left' ? 'A' : 'B'}</span>
                    <select
                      data-testid={`compare-${side}-select`}
                      aria-label={t(side === 'left' ? 'creationCompareLeftTake' : 'creationCompareRightTake')}
                      value={sideTake.id}
                      onChange={(event) => {
                        const nextId = event.target.value
                        if (nextId === otherTake.id) return
                        onSetCompareTakes(side === 'left' ? nextId : leftTake.id, side === 'right' ? nextId : rightTake.id)
                      }}
                    >
                      {takes.map((take) => {
                        const index = takes.indexOf(take)
                        return (
                          <option key={take.id} value={take.id} disabled={take.id === otherTake.id}>
                            T{index + 1} · {tierLabel(take.tier)}
                          </option>
                        )
                      })}
                    </select>
                    <button
                      type="button"
                      className="btn btn-xs"
                      data-testid={`compare-use-${side}`}
                      disabled={activeTake?.id === sideTake.id}
                      onClick={() => onSelectTake(sideTake.id)}
                    >
                      {t('creationCompareSetActive', { side: side === 'left' ? 'A' : 'B' })}
                    </button>
                  </label>
                )
              })}
              <span className="take-compare-keep-note">{t('creationCompareKeepNote')}</span>
            </div>
          )}
          {activeTake?.engineSummary && (
            <span
              style={{
                color: 'var(--text-faint)',
                fontSize: 10,
                maxWidth: 420,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {activeTake.engineSummary}
            </span>
          )}
        </div>
      }
    />
  )
}
