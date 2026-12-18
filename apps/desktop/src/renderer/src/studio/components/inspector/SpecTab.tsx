// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import {
  VIDEO_ASPECT_RATIOS,
  VIDEO_DURATION_PRESETS,
  getVideoResolutionTiers,
  alignDim32,
  alignH3Frames,
  framesFromDurationSec,
  resolveVideoDimensions,
  type StudioShot,
  type VideoAspectRatio,
  type VideoResolutionTier
} from '../../studioTypes'
import { useStudioI18n, type UILanguage } from '../../../i18nStudio'
import { StudioIcon } from '../../../components/Icons'

export interface SpecTabProps {
  shot: StudioShot
  lang?: UILanguage
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
}

export const SpecTab: React.FC<SpecTabProps> = ({ shot, lang, onPatchShot }) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [expanded, setExpanded] = useState(false)

  const resolutionTiers = getVideoResolutionTiers(activeLang)
  const curRes: VideoResolutionTier = shot.videoResolution || '544p'
  const curRatio: VideoAspectRatio = shot.videoAspectRatio || '16:9'
  const effFps = shot.fps > 0 ? shot.fps : 24
  const alignedFrames = alignH3Frames(shot.frames)
  const alignedW = alignDim32(shot.width)
  const alignedH = alignDim32(shot.height)
  const durSec = Number((alignedFrames / effFps).toFixed(2))
  const mp = ((alignedW * alignedH) / 1e6).toFixed(2)

  const applyResAndRatio = (nextRes: VideoResolutionTier, nextRatio: VideoAspectRatio, nextFrames?: number) => {
    if (nextRes === 'custom') {
      void onPatchShot(shot.id, {
        videoResolution: 'custom',
        videoAspectRatio: nextRatio,
        ...(typeof nextFrames === 'number' ? { frames: nextFrames } : {})
      })
      return
    }
    const d = resolveVideoDimensions(nextRes, nextRatio)
    void onPatchShot(shot.id, {
      videoResolution: nextRes,
      videoAspectRatio: nextRatio,
      width: d.width,
      height: d.height,
      ...(typeof nextFrames === 'number' ? { frames: nextFrames } : {})
    })
  }

  const isDraftPreset = curRes === '544p' && alignedFrames <= 73
  const isStandardPreset = curRes === '768p' && alignedFrames >= 107 && alignedFrames <= 141
  const isFinalPreset = curRes === '1080p'

  return (
    <div className="inspector-tab-content" data-testid="inspector-panel-spec">
      {/* Three one-click spec presets */}
      <div className="field">
        <label className="field-label">
          <span>{t('inspSpecPresetsTitle')}</span>
          <span style={{ color: 'var(--text-faint)' }}>
            {alignedW}×{alignedH} · {alignedFrames}f
          </span>
        </label>
        <div className="inspector-spec-presets">
          <button
            type="button"
            data-testid="spec-preset-draft"
            className={`inspector-spec-card ${isDraftPreset ? 'active' : ''}`}
            onClick={() => applyResAndRatio('544p', curRatio, framesFromDurationSec(2, effFps))}
          >
            <b style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <StudioIcon name="bolt" size={12} />
              {t('inspSpecPresetDraft')}
            </b>
            <span>544p · 2s</span>
          </button>
          <button
            type="button"
            data-testid="spec-preset-standard"
            className={`inspector-spec-card ${isStandardPreset ? 'active' : ''}`}
            onClick={() => applyResAndRatio('768p', curRatio, framesFromDurationSec(5, effFps))}
          >
            <b style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <StudioIcon name="clapper" size={12} />
              {t('inspSpecPresetStandard')}
            </b>
            <span>768p · 5s</span>
          </button>
          <button
            type="button"
            data-testid="spec-preset-final"
            className={`inspector-spec-card ${isFinalPreset ? 'active' : ''}`}
            onClick={() => applyResAndRatio('1080p', curRatio)}
          >
            <b style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <StudioIcon name="gem" size={12} />
              {t('inspSpecPresetFinal')}
            </b>
            <span>{t('inspSpecPresetFinalSub')}</span>
          </button>
        </div>
      </div>

      {/* Compact summary + expandable detail params */}
      <div className="inspector-spec-summary-card">
        <div className="inspector-spec-summary-grid">
          <div>
            <span>{t('inspSpecSummaryDim')}</span>
            <b>
              {alignedW}×{alignedH} ({mp} MP)
            </b>
          </div>
          <div>
            <span>{t('inspSpecSummaryRatioFps')}</span>
            <b>
              {curRatio} · {effFps} fps
            </b>
          </div>
          <div>
            <span>{t('inspSpecSummaryDuration')}</span>
            <b>
              {alignedFrames}f · {durSec.toFixed(2)}s
            </b>
          </div>
          <div>
            <span>{t('inspSpecSummarySeed')}</span>
            <b>{shot.seed}</b>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-xs inspector-spec-expand-btn"
          data-testid="btn-spec-expand"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? t('inspSpecCollapseBtn') : t('inspSpecExpandBtn')}
        </button>
      </div>

      {expanded && (
        <div className="inspector-spec-details" data-testid="inspector-spec-details">
          <div className="field">
            <div className="field-label">
              <span>{t('inspSpecResLabel')}</span>
              <span style={{ color: 'var(--text-faint)' }}>
                {alignedW}×{alignedH} · {mp} MP
              </span>
            </div>
            <div className="tier-segment" data-testid="video-res-tiers">
              {resolutionTiers.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  data-testid={`video-res-${tier.id}`}
                  className={`tier-btn ${curRes === tier.id ? 'active' : ''}`}
                  onClick={() => applyResAndRatio(tier.id, curRatio)}
                  title={tier.hint}
                >
                  {tier.label}
                </button>
              ))}
              <button
                type="button"
                data-testid="video-res-custom"
                className={`tier-btn ${curRes === 'custom' ? 'active' : ''}`}
                onClick={() => void onPatchShot(shot.id, { videoResolution: 'custom' })}
              >
                {t('inspSpecResCustom')}
              </button>
            </div>
          </div>

          <div className="field">
            <div className="field-label">
              <span>{t('inspSpecRatioLabel')}</span>
              <span style={{ color: 'var(--text-faint)' }}>{curRatio}</span>
            </div>
            <div className="ratio-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }} data-testid="video-ratio-grid">
              {VIDEO_ASPECT_RATIOS.map((r) => {
                const maxDim = 12
                const gw = r.rw >= r.rh ? maxDim : Math.max(5, Math.round((maxDim * r.rw) / r.rh))
                const gh = r.rh >= r.rw ? maxDim : Math.max(5, Math.round((maxDim * r.rh) / r.rw))
                const tid = `video-ratio-${r.id.replace(':', '-')}`
                return (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={tid}
                    className={`ratio-btn ${curRatio === r.id ? (curRes === 'custom' ? 'soft' : 'active') : ''}`}
                    onClick={() => applyResAndRatio(curRes === 'custom' ? '544p' : curRes, r.id)}
                  >
                    <span className="ratio-glyph" style={{ width: gw, height: gh }} />
                    <span>{r.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="dim-row" style={{ marginBottom: 8 }}>
            <div className="dim-input-wrap">
              <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>W</span>
              <input
                className="input"
                data-testid="video-width-input"
                type="number"
                step={32}
                min={256}
                max={2560}
                value={shot.width}
                onChange={(e) =>
                  void onPatchShot(shot.id, { width: Number(e.target.value) || 960, videoResolution: 'custom' })
                }
              />
            </div>
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-video-swap-dims"
              title={t('inspSpecSwapDimsTitle')}
              onClick={() =>
                void onPatchShot(shot.id, { width: shot.height, height: shot.width, videoResolution: 'custom' })
              }
            >
              ⇄
            </button>
            <div className="dim-input-wrap">
              <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>H</span>
              <input
                className="input"
                data-testid="video-height-input"
                type="number"
                step={32}
                min={256}
                max={2560}
                value={shot.height}
                onChange={(e) =>
                  void onPatchShot(shot.id, { height: Number(e.target.value) || 544, videoResolution: 'custom' })
                }
              />
            </div>
          </div>

          <div className="field" data-testid="video-duration-controls">
            <div className="field-label">
              <span>{t('inspSpecDurationLabel')}</span>
              <span style={{ color: 'var(--text-faint)' }}>
                {alignedFrames}f · {durSec.toFixed(2)}s
              </span>
            </div>
            <div className="tier-segment" style={{ gridTemplateColumns: 'repeat(6, 1fr)', marginBottom: 6 }}>
              {VIDEO_DURATION_PRESETS.map((d) => {
                const targetFrames = framesFromDurationSec(d.sec, effFps)
                return (
                  <button
                    key={d.sec}
                    type="button"
                    data-testid={`video-dur-${d.sec}s`}
                    className={`tier-btn ${alignedFrames === targetFrames ? 'active' : ''}`}
                    onClick={() => void onPatchShot(shot.id, { frames: targetFrames })}
                  >
                    {d.label}
                  </button>
                )
              })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="range"
                min={0.5}
                max={15}
                step={0.5}
                value={Math.min(15, Math.max(0.5, durSec))}
                onChange={(e) =>
                  void onPatchShot(shot.id, { frames: framesFromDurationSec(Number(e.target.value) || 2.3, effFps) })
                }
                style={{ flex: 1 }}
                aria-label={t('inspSpecDurationSliderAria')}
              />
              <input
                className="input"
                data-testid="video-duration-input"
                type="number"
                step={0.5}
                min={0.5}
                max={15}
                style={{ width: 58, padding: '4px 6px' }}
                value={durSec}
                onChange={(e) =>
                  void onPatchShot(shot.id, { frames: framesFromDurationSec(Number(e.target.value) || 2.3, effFps) })
                }
                title={t('inspSpecDurationSecTitle')}
              />
              <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>s</span>
              <input
                className="input"
                data-testid="video-frames-input"
                type="number"
                min={5}
                max={362}
                style={{ width: 58, padding: '4px 6px' }}
                value={shot.frames}
                onChange={(e) => void onPatchShot(shot.id, { frames: Number(e.target.value) || 56 })}
                title={t('inspFramesInputTitle')}
              />
              <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>f</span>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label className="field-label">{t('inspSpecSeedLabel')}</label>
            <input
              className="input"
              type="number"
              value={shot.seed}
              onChange={(e) => void onPatchShot(shot.id, { seed: Number(e.target.value) || 20261215 })}
            />
          </div>
        </div>
      )}
    </div>
  )
}
