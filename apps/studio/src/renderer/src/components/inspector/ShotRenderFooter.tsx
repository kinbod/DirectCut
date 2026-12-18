// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import { type QualityTier, type StudioShot } from '@shared/studioTypes'

export const REFINE_TIER_OPTIONS: Array<{ value: QualityTier; label: string; shortLabel: string }> = [
  { value: 'balanced_latent_up', label: 'LatentUp 1088p (推荐 · ~25s 零驱逐)', shortLabel: 'LatentUp 1088p' },
  { value: 'native_1080p', label: '原生 1920×1088 直出 (特写最锐)', shortLabel: '原生 1080p' },
  { value: 'refine_7b', label: 'SeedVR2 7B 精修 (lab 锁色)', shortLabel: 'SeedVR2 7B' }
]

export interface ShotRenderFooterProps {
  shot: StudioShot
  busy?: boolean
  disabledReason?: string
  compact?: boolean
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
  onBeforeRender,
  onRenderDraft,
  onRefineShot,
  onPatchShot
}) => {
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

  const activeTake =
    shot.takes.find((t) => t.id === shot.activeTakeId) || shot.takes[shot.takes.length - 1]
  const hasTelemetry = Boolean(activeTake && (activeTake.wallSec > 0 || activeTake.peakVramGib > 0))
  const vramText =
    activeTake && activeTake.peakVramGib > 0
      ? `${activeTake.peakVramGib.toFixed(1)} GB`
      : '—'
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

  return (
    <div className={`inspector-fixed-footer ${compact ? 'is-compact' : ''}`} data-testid="inspector-render-footer">
      <div className="inspector-telemetry-row" data-testid="inspector-perf-estimate">
        <span>预计耗时 / 显存</span>
        <b>{hasTelemetry ? `${wallText} · ${vramText}` : '—'}</b>
      </div>

      <div className="inspector-footer-actions">
        <button
          type="button"
          className="btn btn-accent inspector-draft-btn"
          data-testid="btn-render-draft"
          title={disabledReason || '执行极速 Draft 草稿渲染 (快捷键 R)'}
          disabled={blocked}
          onClick={() => {
            onBeforeRender?.()
            onRenderDraft(shot.id)
          }}
        >
          ⚡ Draft 渲染
        </button>

        {onRefineShot && (
          <div className="inspector-refine-split">
            <button
              type="button"
              className="btn btn-purple inspector-refine-main"
              data-testid="btn-refine-shot"
              title={disabledReason || `执行精修 (${REFINE_TIER_OPTIONS.find((x) => x.value === refineTier)?.shortLabel || refineTier})`}
              disabled={blocked}
              onClick={() => triggerRefine(refineTier)}
            >
              ✨ 精修
            </button>
            <button
              type="button"
              className="btn btn-purple inspector-refine-caret"
              data-testid="btn-refine-menu"
              title="选择精修档位"
              disabled={blocked}
              onClick={() => setRefineMenuOpen((v) => !v)}
            >
              ▾
            </button>

            {refineMenuOpen && (
              <div className="inspector-refine-popover" data-testid="refine-tier-menu">
                {REFINE_TIER_OPTIONS.map((opt) => (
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
