// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import { type QualityTier, type StudioShot } from '../../studioTypes'
import { tStudio, useStudioI18n, type UILanguage } from '../../../i18nStudio'
import { StudioIcon } from '../../../components/Icons'

export function getRefineTierOptions(
  lang?: UILanguage
): Array<{ value: QualityTier; label: string; shortLabel: string }> {
  return [
    {
      value: 'balanced_latent_up',
      label: tStudio(lang, 'inspRefineLatentLabel'),
      shortLabel: tStudio(lang, 'inspRefineLatentShort')
    },
    {
      value: 'native_1080p',
      label: tStudio(lang, 'inspRefineNativeLabel'),
      shortLabel: tStudio(lang, 'inspRefineNativeShort')
    },
    {
      value: 'refine_7b',
      label: tStudio(lang, 'inspRefine7bLabel'),
      shortLabel: tStudio(lang, 'inspRefine7bShort')
    }
  ]
}

export const REFINE_TIER_OPTIONS: Array<{ value: QualityTier; label: string; shortLabel: string }> =
  getRefineTierOptions('en')

export interface ShotRenderFooterProps {
  shot: StudioShot
  busy?: boolean
  disabledReason?: string
  compact?: boolean
  lang?: UILanguage
  onBeforeRender?: () => void
  onRenderDraft: (shotId: string) => void
  onRefineShot?: (shotId: string, tier: QualityTier) => void
  onPatchShot?: (shotId: string, patch: Record<string, unknown>) => Promise<void>
}

export const ShotRenderFooter: React.FC<ShotRenderFooterProps> = ({
  shot,
  busy = false,
  disabledReason,
  compact = false,
  lang,
  onBeforeRender,
  onRenderDraft,
  onRefineShot,
  onPatchShot
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [refineTier, setRefineTier] = useState<QualityTier>('balanced_latent_up')
  const [refineMenuOpen, setRefineMenuOpen] = useState(false)

  useEffect(() => {
    if (shot.preferredTier && shot.preferredTier !== 'draft') {
      setRefineTier(shot.preferredTier)
    } else {
      setRefineTier('balanced_latent_up')
    }
    setRefineMenuOpen(false)
  }, [shot.id, shot.preferredTier])

  const refineOptions = getRefineTierOptions(activeLang)
  const activeTake =
    shot.takes.find((item) => item.id === shot.activeTakeId) || shot.takes[shot.takes.length - 1]
  const hasTelemetry = Boolean(activeTake && (activeTake.wallSec > 0 || activeTake.peakVramGib > 0))
  const vramText = activeTake && activeTake.peakVramGib > 0 ? `${activeTake.peakVramGib.toFixed(1)} GB` : '—'
  const wallText = activeTake && activeTake.wallSec > 0 ? `${activeTake.wallSec.toFixed(1)}s` : '—'

  const blocked = Boolean(busy || disabledReason)

  const triggerRefine = (tier: QualityTier) => {
    setRefineMenuOpen(false)
    setRefineTier(tier)
    if (onPatchShot && tier !== shot.preferredTier) {
      void onPatchShot(shot.id, { preferredTier: tier })
    }
    onBeforeRender?.()
    onRefineShot?.(shot.id, tier)
  }

  const activeTierShort = refineOptions.find((x) => x.value === refineTier)?.shortLabel || refineTier

  return (
    <div className={`inspector-fixed-footer ${compact ? 'is-compact' : ''}`} data-testid="inspector-render-footer">
      <div className="inspector-telemetry-row" data-testid="inspector-perf-estimate">
        <span>{t('inspTelemetryLabel')}</span>
        <b>{hasTelemetry ? `${wallText} · ${vramText}` : '—'}</b>
      </div>

      <div className="inspector-footer-actions">
        <button
          type="button"
          className="btn btn-accent inspector-draft-btn"
          data-testid="btn-render-draft"
          title={disabledReason || t('inspBtnRenderDraftTitle')}
          disabled={blocked}
          onClick={() => {
            onBeforeRender?.()
            onRenderDraft(shot.id)
          }}
        >
          <StudioIcon name="bolt" size={13} style={{ marginRight: 4 }} />
          {t('inspBtnRenderDraft')}
        </button>

        {onRefineShot && (
          <div className="inspector-refine-split">
            <button
              type="button"
              className="btn btn-purple inspector-refine-main"
              data-testid="btn-refine-shot"
              title={disabledReason || t('inspBtnRefineTitle', { tier: activeTierShort })}
              disabled={blocked}
              onClick={() => triggerRefine(refineTier)}
            >
              <StudioIcon name="spark" size={13} style={{ marginRight: 4 }} />
              {t('inspBtnRefine')}
            </button>
            <button
              type="button"
              className="btn btn-purple inspector-refine-caret"
              data-testid="btn-refine-menu"
              title={t('inspBtnRefineMenuTitle')}
              disabled={blocked}
              onClick={() => setRefineMenuOpen((v) => !v)}
            >
              ▾
            </button>

            {refineMenuOpen && (
              <div className="inspector-refine-popover" data-testid="refine-tier-menu">
                {refineOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`btn-refine-tier-${opt.value}`}
                    className={`inspector-refine-option ${refineTier === opt.value ? 'active' : ''}`}
                    onClick={() => triggerRefine(opt.value)}
                  >
                    <span>{compact ? opt.shortLabel : opt.label}</span>
                    {refineTier === opt.value && <span>✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
