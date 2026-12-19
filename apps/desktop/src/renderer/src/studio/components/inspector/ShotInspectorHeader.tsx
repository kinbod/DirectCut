// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import {
  type ShotMode,
  type StudioShot,
  type TelaHardwareStatus,
  type VideoEngineId
} from '../../studioTypes'
import { tStudio, useStudioI18n, type UILanguage } from '../../../i18nStudio'
import { StudioIcon, type StudioIconName } from '../../../components/Icons'

export interface VideoModeSegmentItem {
  id: 't2va' | 'i2va' | 'ref2va' | 'motion2va' | 'viggle_swap' | 'viggle_edit'
  icon: StudioIconName
  label: string
  shortLabel: string
  tooltip: string
}

export function getVideoModeSegments(lang?: UILanguage): VideoModeSegmentItem[] {
  return [
    {
      id: 't2va',
      icon: 'edit',
      label: tStudio(lang, 'inspModeT2vaLabel'),
      shortLabel: tStudio(lang, 'inspModeT2vaShort'),
      tooltip: tStudio(lang, 'inspModeT2vaTip')
    },
    {
      id: 'i2va',
      icon: 'image',
      label: tStudio(lang, 'inspModeI2vaLabel'),
      shortLabel: tStudio(lang, 'inspModeI2vaShort'),
      tooltip: tStudio(lang, 'inspModeI2vaTip')
    },
    {
      id: 'ref2va',
      icon: 'puzzle',
      label: tStudio(lang, 'inspModeRef2vaLabel'),
      shortLabel: tStudio(lang, 'inspModeRef2vaShort'),
      tooltip: tStudio(lang, 'inspModeRef2vaTip')
    },
    {
      id: 'motion2va',
      icon: 'motion',
      label: tStudio(lang, 'inspModeMotion2vaLabel'),
      shortLabel: tStudio(lang, 'inspModeMotion2vaShort'),
      tooltip: tStudio(lang, 'inspModeMotion2vaTip')
    },
    {
      id: 'viggle_swap',
      icon: 'mask',
      label: tStudio(lang, 'inspModeViggleSwapLabel'),
      shortLabel: tStudio(lang, 'inspModeViggleSwapShort'),
      tooltip: tStudio(lang, 'inspModeViggleSwapTip')
    },
    {
      id: 'viggle_edit',
      icon: 'spark',
      label: tStudio(lang, 'inspModeViggleEditLabel'),
      shortLabel: tStudio(lang, 'inspModeViggleEditShort'),
      tooltip: tStudio(lang, 'inspModeViggleEditTip')
    }
  ]
}

export const VIDEO_MODE_SEGMENTS: VideoModeSegmentItem[] = getVideoModeSegments('en')

export function getStandaloneVideoEngines(
  lang?: UILanguage
): Array<{ id: VideoEngineId; label: string; shortLabel: string }> {
  return [
    { id: 'auto', label: tStudio(lang, 'inspEngAutoLabel'), shortLabel: tStudio(lang, 'inspEngAutoShort') },
    { id: 'h3_fl2va', label: tStudio(lang, 'inspEngH3Fl2vaLabel'), shortLabel: tStudio(lang, 'inspEngH3Fl2vaShort') },
    { id: 'fasth3_omniref', label: tStudio(lang, 'inspEngFastH3Label'), shortLabel: tStudio(lang, 'inspEngFastH3Short') },
    { id: 'pi_h3_1_5_4step', label: tStudio(lang, 'inspEngPiH34Label'), shortLabel: tStudio(lang, 'inspEngPiH34Short') },
    { id: 'pi_h3_1_5_2step', label: tStudio(lang, 'inspEngPiH32Label'), shortLabel: tStudio(lang, 'inspEngPiH32Short') },
    { id: 'h3_full_30step', label: tStudio(lang, 'inspEngH3FullLabel'), shortLabel: tStudio(lang, 'inspEngH3FullShort') },
    { id: 'anyflow2_ref2va', label: tStudio(lang, 'engVideoAnyflow2Ref'), shortLabel: 'AnyFlow2 Ref2VA' },
    { id: 'anyflow2_t2va', label: tStudio(lang, 'engVideoAnyflow2T2v'), shortLabel: 'AnyFlow2 T2VA' },
    { id: 'pika_h3_flex', label: tStudio(lang, 'engVideoPikaFlex'), shortLabel: 'Pika H3 Flex' },
    { id: 'lightx2v_turbo', label: tStudio(lang, 'engVideoLightx2v'), shortLabel: 'LightX2V Turbo' },
    { id: 'singularity_v1_3', label: tStudio(lang, 'engVideoSingularity'), shortLabel: 'Singularity v1.3' },
    { id: 'codec_opsd_ref2va', label: tStudio(lang, 'engVideoCodecOpsd'), shortLabel: 'Codec OPSD' }
  ]
}

export function resolveEngineBadge(engine: VideoEngineId | undefined, lang?: UILanguage): string {
  if (!engine || engine === 'auto') return tStudio(lang, 'inspEngAutoShort')
  const matched = getStandaloneVideoEngines(lang).find((item) => item.id === engine)
  if (matched) return matched.shortLabel
  if (engine === 'viggle_swap') return 'Viggle Swap'
  if (engine === 'viggle_edit') return 'Viggle Edit'
  return engine
}

export const STANDALONE_VIDEO_ENGINES: Array<{ id: VideoEngineId; label: string; shortLabel: string }> =
  getStandaloneVideoEngines('en')

export function describeAutoEngine(
  shot: StudioShot,
  lang?: UILanguage
): { summary: string; isOverride: boolean; label: string }
export function describeAutoEngine(
  shot: StudioShot,
  hwStatus?: TelaHardwareStatus | null,
  lang?: UILanguage
): { summary: string; isOverride: boolean; label: string }
export function describeAutoEngine(
  shot: StudioShot,
  hwStatusOrLang?: TelaHardwareStatus | null | UILanguage,
  lang?: UILanguage
): { summary: string; isOverride: boolean; label: string } {
  let hwStatus: TelaHardwareStatus | null | undefined
  let resolvedLang: UILanguage | undefined = lang
  if (typeof hwStatusOrLang === 'string') {
    resolvedLang = hwStatusOrLang
  } else {
    hwStatus = hwStatusOrLang
  }

  if (shot.mode === 'viggle_swap') {
    return {
      summary: tStudio(resolvedLang, 'inspAutoViggleSwap', { quant: shot.viggleQuant || 'nvfp4' }),
      label: tStudio(resolvedLang, 'uxcpAutoViggleSwap'),
      isOverride: false
    }
  }
  if (shot.mode === 'viggle_edit') {
    return {
      summary: tStudio(resolvedLang, 'inspAutoViggleEdit', { quant: shot.viggleQuant || 'nvfp4' }),
      label: tStudio(resolvedLang, 'uxcpAutoViggleEdit'),
      isOverride: false
    }
  }
  if (shot.mode === 'image') {
    const s = tStudio(resolvedLang, 'inspAutoImage')
    return { summary: s, label: s, isOverride: false }
  }
  if (shot.mode === 'upscale_only') {
    const s = tStudio(resolvedLang, 'inspAutoUpscaleOnly')
    return { summary: s, label: s, isOverride: false }
  }

  const eng = shot.videoEngine || 'auto'
  const upscalerSuffix =
    shot.twoStageUpscaler === 'seedvr2_7b_lab_1080p'
      ? ' + SeedVR2 7B'
      : shot.twoStageUpscaler === 'relayvsr_x2'
        ? ' + RelayVSR 2×'
        : shot.twoStageUpscaler === 'relayvsr_x4'
          ? ' + RelayVSR 4×'
          : shot.twoStageUpscaler === 'taomate_refvsr'
            ? ' + TaoMate-RefVSR'
            : shot.twoStageUpscaler === 'h3_latent_upscaler'
              ? ' + H3 Latent 3D'
              : ''
  const friendlySuffix = upscalerSuffix ? tStudio(resolvedLang, 'uxcpAutoUpscaleSuffix') : ''

  if (eng !== 'auto' && eng !== 'viggle_swap' && eng !== 'viggle_edit') {
    const s = tStudio(resolvedLang, 'inspAutoOverride', {
      engine: resolveEngineBadge(eng, resolvedLang),
      suffix: upscalerSuffix
    })
    return {
      summary: s,
      label: s,
      isOverride: true
    }
  }

  const resTag = shot.videoResolution || '768p'
  if (shot.frames > 107) {
    return {
      summary: tStudio(resolvedLang, 'inspAutoSlowStable', { res: resTag, suffix: upscalerSuffix }),
      label: tStudio(resolvedLang, 'uxcpAutoSlowStable', { res: resTag }) + friendlySuffix,
      isOverride: false
    }
  }
  if ((shot.mode === 'i2va' || shot.mode === 'fl2va') && hwStatus?.videoCapabilities?.piH3154Step !== false) {
    return {
      summary: tStudio(resolvedLang, 'inspAutoPiH3Fast', {
        mode: shot.mode.toUpperCase(),
        res: resTag,
        suffix: upscalerSuffix
      }),
      label: tStudio(resolvedLang, 'uxcpAutoFast', { res: resTag }) + friendlySuffix,
      isOverride: false
    }
  }
  if (shot.mode === 'ref2va') {
    return {
      summary: tStudio(resolvedLang, 'inspAutoOmniRef', { res: resTag, suffix: upscalerSuffix }),
      label: tStudio(resolvedLang, 'uxcpAutoOmniRef', { res: resTag }) + friendlySuffix,
      isOverride: false
    }
  }
  return {
    summary: tStudio(resolvedLang, 'inspAutoH3Std', {
      mode: shot.mode.toUpperCase(),
      res: resTag,
      suffix: upscalerSuffix
    }),
    label: tStudio(resolvedLang, 'uxcpAutoStd', { res: resTag }) + friendlySuffix,
    isOverride: false
  }
}

export interface ShotInspectorHeaderProps {
  shot: StudioShot
  hwStatus?: TelaHardwareStatus | null
  busy?: boolean
  compact?: boolean
  lang?: UILanguage
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
  onJumpToEngineTab?: () => void
  onOpenShot?: (shotId: string) => void
  onCloseDock?: () => void
}

export const ShotInspectorHeader: React.FC<ShotInspectorHeaderProps> = ({
  shot,
  hwStatus,
  busy = false,
  compact = false,
  lang,
  onPatchShot,
  onJumpToEngineTab,
  onOpenShot,
  onCloseDock
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [title, setTitle] = useState(shot.title || '')
  const [moreOpen, setMoreOpen] = useState(false)
  const [inlineEngineOpen, setInlineEngineOpen] = useState(false)

  useEffect(() => {
    setTitle(shot.title || '')
  }, [shot.id, shot.title])

  useEffect(() => {
    setMoreOpen(false)
    setInlineEngineOpen(false)
  }, [shot.id])

  const commitTitleIfChanged = () => {
    const trimmed = title.trim()
    if (trimmed && trimmed !== shot.title) {
      void onPatchShot(shot.id, { title: trimmed })
    }
  }

  const modeSegments = getVideoModeSegments(activeLang)
  const standaloneEngines = getStandaloneVideoEngines(activeLang)

  const isModeTabActive = (tab: VideoModeSegmentItem['id']) => {
    if (tab === 'i2va') return shot.mode === 'i2va' || shot.mode === 'fl2va'
    return shot.mode === tab
  }

  const selectModeTab = (tab: VideoModeSegmentItem['id']) => {
    if (tab === 'i2va') {
      const next: ShotMode = shot.lastFrameAssetId ? 'fl2va' : 'i2va'
      void onPatchShot(shot.id, { mode: next })
    } else if (tab === 'viggle_swap' || tab === 'viggle_edit') {
      void onPatchShot(shot.id, {
        mode: tab,
        viggleQuant: shot.viggleQuant || 'nvfp4',
        vigglePins: shot.vigglePins ?? '12',
        viggleMegapixels: shot.viggleMegapixels ?? 0.38
      })
    } else {
      void onPatchShot(shot.id, { mode: tab })
    }
  }

  const autoEngine = describeAutoEngine(shot, hwStatus, activeLang)
  const effectiveEngineValue: VideoEngineId =
    shot.videoEngine === 'viggle_swap' || shot.videoEngine === 'viggle_edit'
      ? 'auto'
      : shot.videoEngine || 'auto'

  return (
    <div className={`inspector-fixed-header ${compact ? 'is-compact' : ''}`}>
      <div className="panel-header inspector-header-top">
        <div className="inspector-code-title">
          <span className="inspector-shot-code">{shot.code}</span>
          {compact ? (
            <span className="inspector-compact-title" title={shot.title}>
              {shot.title}
            </span>
          ) : (
            <input
              className="input inspector-title-input"
              data-testid="inspector-shot-title"
              value={title}
              disabled={busy}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={commitTitleIfChanged}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur()
                }
              }}
              placeholder={t('inspTitlePlaceholder')}
            />
          )}
        </div>

        <div className="inspector-header-actions">
          <div className="inspector-more-wrap">
            <button
              type="button"
              className={`btn btn-xs uxcp-toggle ${moreOpen ? 'is-selected' : ''}`}
              data-testid="btn-shot-mode-more"
              onClick={() => setMoreOpen((v) => !v)}
              title={t('inspBtnMoreTitle')}
            >
              {t('inspBtnMore')}
            </button>
            {moreOpen && (
              <div className="inspector-more-popover" data-testid="shot-mode-more-menu">
                <label className="field-label" style={{ marginBottom: 4 }}>
                  <span>{t('inspFineModeLabel')}</span>
                  <span style={{ color: 'var(--text-faint)' }}>{shot.mode.toUpperCase()}</span>
                </label>
                <select
                  className="select"
                  data-testid="select-shot-mode"
                  value={shot.mode}
                  onChange={(e) => {
                    void onPatchShot(shot.id, { mode: e.target.value })
                    setMoreOpen(false)
                  }}
                >
                  <option value="t2va">{t('inspOptModeT2va')}</option>
                  <option value="i2va">{t('inspOptModeI2va')}</option>
                  <option value="fl2va">{t('inspOptModeFl2va')}</option>
                  <option value="ref2va">{t('inspOptModeRef2va')}</option>
                  <option value="motion2va">{t('inspOptModeMotion2va')}</option>
                  <option value="viggle_swap">{t('inspOptModeViggleSwap')}</option>
                  <option value="viggle_edit">{t('inspOptModeViggleEdit')}</option>
                  <option value="image">{t('inspOptModeImage')}</option>
                  <option value="upscale_only">{t('inspOptModeUpscale')}</option>
                </select>
              </div>
            )}
          </div>

          {compact && onOpenShot && (
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => onOpenShot(shot.id)}
              title={t('inspBtnTuneTitle')}
            >
              {t('inspBtnTune')}
            </button>
          )}
          {compact && onCloseDock && (
            <button type="button" className="btn btn-xs" onClick={onCloseDock} title={t('inspBtnCloseDockTitle')}>
              ×
            </button>
          )}
        </div>
      </div>

      {/* Primary shot mode segmented tabs */}
      <div className="video-mode-tabs inspector-mode-segments" data-testid="video-mode-tabs">
        {modeSegments.map((m) => {
          const active = isModeTabActive(m.id)
          const flBadge = m.id === 'i2va' && shot.mode === 'fl2va'
          return (
            <button
              key={m.id}
              type="button"
              data-testid={`video-mode-${m.id}`}
              className={`video-mode-tab ${active ? 'active' : ''}`}
              title={flBadge ? t('inspModeFl2vaTip') : m.tooltip}
              onClick={() => selectModeTab(m.id)}
            >
              <StudioIcon name={m.icon} size={13} />
              <span>{flBadge ? t('inspModeFl2vaShort') : compact ? m.shortLabel : m.label}</span>
            </button>
          )
        })}
      </div>

      {/* Auto engine pill (click to jump to engine tab or override inline) */}
      <div className="inspector-auto-engine-row">
        <button
          type="button"
          className={`inspector-auto-engine-pill ${autoEngine.isOverride ? 'is-override' : ''}`}
          data-testid="badge-auto-engine"
          title={`${autoEngine.summary}\n${t('inspAutoEngineTitle')}`}
          onClick={() => {
            if (onJumpToEngineTab) {
              onJumpToEngineTab()
            } else {
              setInlineEngineOpen((v) => !v)
            }
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <StudioIcon name="gear" size={12} />
            {autoEngine.label}
          </span>
          <span className="inspector-auto-engine-action">
            {onJumpToEngineTab
              ? t('inspOverrideJump')
              : inlineEngineOpen
                ? t('inspOverrideCollapse')
                : t('inspOverrideExpand')}
          </span>
        </button>
        {(shot.spectralMode || 'off') !== 'off' && (
          <span
            className="inspector-spectral-chip"
            title={t('inspSpectralActiveTitle')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
          >
            <StudioIcon name="bolt" size={11} />
            {t('uxcpSpectralChip')}
          </span>
        )}
      </div>

      {compact && inlineEngineOpen && (
        <div className="inspector-compact-engine-row">
          <select
            className="select"
            value={effectiveEngineValue}
            onChange={(e) => void onPatchShot(shot.id, { videoEngine: e.target.value as VideoEngineId })}
          >
            {standaloneEngines.map((eng) => (
              <option key={eng.id} value={eng.id}>
                {eng.shortLabel}
              </option>
            ))}
          </select>
          <input
            className="input"
            type="number"
            min={5}
            max={362}
            style={{ width: 68 }}
            value={shot.frames}
            onChange={(e) => void onPatchShot(shot.id, { frames: Number(e.target.value) || 56 })}
            title={t('inspFramesInputTitle')}
          />
        </div>
      )}
    </div>
  )
}
