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
  onOpenFolder
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [compareMode, setCompareMode] = useState(false)

  const takes = shot?.takes || []
  const activeTake: ShotTake | null =
    takes.find((tk) => tk.id === shot?.activeTakeId) || (takes.length > 0 ? takes[takes.length - 1] : null)

  const leftTake = takes.find((tk) => tk.id === leftTakeId) || takes[0] || null
  const rightTake = takes.find((tk) => tk.id === rightTakeId) || takes[takes.length - 1] || null
  const canCompare = takes.length >= 2 && Boolean(leftTake && rightTake && leftTake.id !== rightTake.id)

  const title = shot ? `${shot.code} · ${shot.title}` : t('monTitleEmpty')
  const subtitle = activeTake
    ? `${activeTake.width}×${activeTake.height} · ${activeTake.wallSec.toFixed(2)}s${activeTake.peakVramGib > 0 ? ` · ${activeTake.peakVramGib.toFixed(1)} GiB` : ''}`
    : undefined

  return (
    <MediaViewer
      regionTestId="region-monitor"
      title={title}
      subtitle={subtitle}
      mediaPath={activeTake?.outputPath || ''}
      upscaleTarget={
        activeTake && shot
          ? { inputPath: activeTake.outputPath, shotId: shot.id, title: `${shot.code} · ${shot.title}` }
          : null
      }
      busy={busy}
      lang={activeLang}
      canCompare={canCompare}
      compareActive={compareMode}
      compareLabel={t('monCompareLabel')}
      compareButtonTestId="btn-split-compare"
      splitCompareTestId="split-compare-stage"
      compareLeft={
        leftTake
          ? { path: leftTake.outputPath, label: t('monCompareLeft', { tier: leftTake.tier, width: leftTake.width }) }
          : null
      }
      compareRight={
        rightTake
          ? { path: rightTake.outputPath, label: t('monCompareRight', { tier: rightTake.tier, width: rightTake.width }) }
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
        <div style={{ textAlign: 'center', color: 'var(--text-2)', lineHeight: 1.8 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>{t('monEmptyTitle')}</div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
            <span>{t('monEmptyHintBefore')}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 600, color: 'var(--text-1)' }}>
              <StudioIcon name="bolt" size={12} />
              {t('inspBtnRenderDraft')}
            </span>
            <span>{t('monEmptyHintAfter')}</span>
          </div>
        </div>
      }
      footerBar={
        <div className="monitor-bar">
          <div className="take-pills">
            <span style={{ color: 'var(--text-2)', fontSize: 11 }}>{t('monTakeLabel')}</span>
            {takes.length === 0 ? (
              <span style={{ color: 'var(--text-2)', fontSize: 11 }}>{t('monTakeEmpty')}</span>
            ) : (
              takes.map((tk, idx) => (
                <button
                  key={tk.id}
                  data-testid={`take-pill-${idx}`}
                  className={`take-pill ${activeTake?.id === tk.id ? 'active' : ''}`}
                  onClick={() => onSelectTake(tk.id)}
                >
                  T{idx + 1} ·{' '}
                  {tk.tier === 'draft'
                    ? 'Draft'
                    : tk.tier === 'balanced_latent_up'
                      ? 'LatentUp'
                      : tk.tier === 'native_1080p'
                        ? 'Native1080p'
                        : 'SeedVR7B'}{' '}
                  ({tk.width}×{tk.height})
                </button>
              ))
            )}
          </div>
          {activeTake?.engineSummary && (
            <span
              style={{
                color: 'var(--text-2)',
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
