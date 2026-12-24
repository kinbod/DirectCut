// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import { type QualityTier, type StudioShot, type TelaHardwareStatus } from '../../studioTypes'
import type { EngineStatusSnapshot } from '../../../../../shared/telaEngineTypes'
import type { RenderEtaResult, RenderEtaSource } from '../../../../../shared/spendDeskTypes'
import {
  tStudio,
  useStudioI18n,
  type StudioTranslationKey,
  type UILanguage
} from '../../../i18nStudio'
import { StudioIcon } from '../../../components/Icons'
import '../../styles/studio-shared.css'

export interface MissingCapabilityInfo {
  capabilityName: string
  missingFiles: string[]
  packId?: string
}

export interface CapabilityStatusEntry {
  ready: boolean
  missingFiles: string[]
  packIds?: string[]
  /** Optional compatibility with Tela CapabilityReadiness.recommendedPackIds */
  recommendedPackIds?: string[]
  nameZh?: string
  nameEn?: string
}

export type CapabilityStatusMap = Record<string, CapabilityStatusEntry>

const CAPABILITY_NAME_KEYS: Record<string, StudioTranslationKey> = {
  h3_fl2va: 'capNameH3Fl2va',
  h3_ref2va: 'capNameH3Ref2va',
  fasth3_omniref: 'capNameFastH3',
  pi_h3_1_5: 'capNamePiH3',
  viggle_remake: 'capNameViggle',
  h3_image: 'capNameH3Image',
  ideogram_4_6: 'capNameIdeogram',
  relayvsr_x2: 'capNameRelayX2',
  relayvsr_x4: 'capNameRelayX4',
  seedvr2_3b: 'capNameSeed3b',
  seedvr2_7b: 'capNameSeed7b',
  seedvr2_7b_sharp: 'capNameSeed7bSharp',
  h3_latent_upscaler: 'capNameLatentUp',
  fun_controlnet: 'capNameControlNet',
  taomate_refvsr: 'capNameTaomateRefvsr',
  anyflow2_ref2va: 'capNameAnyflow2Ref',
  anyflow2_t2va: 'capNameAnyflow2T2v',
  pika_h3_flex: 'capNamePikaFlex',
  lightx2v_turbo: 'capNameLightx2v',
  singularity_v1_3: 'capNameSingularity',
  codec_opsd_ref2va: 'capNameCodecOpsd'
}

const CAPABILITY_DEFAULT_PACK: Record<string, string> = {
  h3_fl2va: 'h3_fl2va',
  h3_ref2va: 'h3_ref2va',
  fasth3_omniref: 'fasth3_omniref',
  pi_h3_1_5: 'pi_h3_1_5',
  viggle_remake: 'viggle_remake',
  h3_image: 'h3_image',
  ideogram_4_6: 'ideogram_4_6',
  relayvsr_x2: 'relayvsr_x2',
  relayvsr_x4: 'relayvsr_x4',
  seedvr2_3b: 'seedvr2_3b',
  seedvr2_7b: 'seedvr2_7b',
  seedvr2_7b_sharp: 'seedvr2_7b_sharp',
  h3_latent_upscaler: 'h3_latent_upscaler',
  fun_controlnet: 'fun_controlnet',
  taomate_refvsr: 'taomate_refvsr',
  anyflow2_ref2va: 'anyflow2_ref2va',
  anyflow2_t2va: 'anyflow2_t2va',
  pika_h3_flex: 'pika_h3_flex',
  lightx2v_turbo: 'lightx2v_turbo',
  singularity_v1_3: 'singularity_v1_3',
  codec_opsd_ref2va: 'codec_opsd_ref2va'
}

const H3_COMMON_FILE_RE = /(qwen3vl_32b|video_vae|audio_vae)/i

export function pickCapabilityPackId(
  capId: string,
  entry?: CapabilityStatusEntry
): string | undefined {
  const candidates =
    entry?.packIds && entry.packIds.length > 0
      ? entry.packIds
      : entry?.recommendedPackIds && entry.recommendedPackIds.length > 0
        ? entry.recommendedPackIds
        : []

  if (candidates.length > 0) {
    const missing = entry?.missingFiles || []
    if (
      candidates.includes('h3_common') &&
      missing.length > 0 &&
      missing.every((f) => H3_COMMON_FILE_RE.test(f))
    ) {
      return 'h3_common'
    }
    return candidates.find((id) => id !== 'h3_common') || candidates[0]
  }
  return CAPABILITY_DEFAULT_PACK[capId] || capId
}

export function resolveCapabilityDisplayName(
  capId: string,
  entry: CapabilityStatusEntry | undefined,
  lang?: UILanguage
): string {
  if (lang === 'zh-CN' && entry?.nameZh) return entry.nameZh
  if (lang !== 'zh-CN' && entry?.nameEn) return entry.nameEn
  const key = CAPABILITY_NAME_KEYS[capId]
  if (key) return tStudio(lang, key)
  return entry?.nameEn || entry?.nameZh || capId
}

export function resolveMissingCapabilityFromMap(
  capId: string | null | undefined,
  capabilities: CapabilityStatusMap | null | undefined,
  lang?: UILanguage
): MissingCapabilityInfo | null {
  if (!capId || !capabilities) return null
  const entry = capabilities[capId]
  if (!entry || entry.ready !== false) return null
  return {
    capabilityName: resolveCapabilityDisplayName(capId, entry, lang),
    missingFiles: Array.isArray(entry.missingFiles) ? entry.missingFiles : [],
    packId: pickCapabilityPackId(capId, entry)
  }
}

export function resolveShotRenderCapabilities(
  shot: StudioShot,
  refineTier: QualityTier,
  capabilities: CapabilityStatusMap | null | undefined,
  lang?: UILanguage
): {
  baseMissing: MissingCapabilityInfo | null
  refineMissing: MissingCapabilityInfo | null
} {
  if (!capabilities) return { baseMissing: null, refineMissing: null }

  const check = (capId: string) => resolveMissingCapabilityFromMap(capId, capabilities, lang)

  let primaryMissing: MissingCapabilityInfo | null = null
  const engine = shot.videoEngine || 'auto'

  if (
    shot.mode === 'viggle_swap' ||
    shot.mode === 'viggle_edit' ||
    engine === 'viggle_swap' ||
    engine === 'viggle_edit'
  ) {
    primaryMissing = check('viggle_remake')
  } else if (engine === 'pi_h3_1_5_4step' || engine === 'pi_h3_1_5_2step') {
    primaryMissing = check('pi_h3_1_5')
  } else if (engine === 'fasth3_omniref') {
    primaryMissing = check('fasth3_omniref')
  } else if (engine === 'h3_fl2va') {
    primaryMissing = check('h3_fl2va')
  } else if (engine === 'h3_full_30step') {
    primaryMissing = check(shot.mode === 'ref2va' ? 'h3_ref2va' : 'h3_fl2va')
  } else if (
    engine === 'anyflow2_ref2va' ||
    engine === 'anyflow2_t2va' ||
    engine === 'pika_h3_flex' ||
    engine === 'lightx2v_turbo' ||
    engine === 'singularity_v1_3' ||
    engine === 'codec_opsd_ref2va'
  ) {
    primaryMissing = check(engine)
  } else {
    // Auto routing by shot.mode
    if (shot.mode === 'ref2va') {
      const refMiss = check('h3_ref2va')
      const fastReady = capabilities.fasth3_omniref?.ready === true
      primaryMissing = refMiss && !fastReady ? refMiss : null
    } else if (shot.mode === 'motion2va') {
      primaryMissing = check('fun_controlnet') || check('h3_fl2va')
    } else if (shot.mode === 'image') {
      const ideoMiss = check('ideogram_4_6')
      const h3ImgReady = capabilities.h3_image?.ready === true
      primaryMissing = ideoMiss && !h3ImgReady ? ideoMiss : null
    } else if (shot.mode === 'upscale_only') {
      primaryMissing = check('seedvr2_7b')
    } else {
      primaryMissing = check('h3_fl2va')
    }
  }

  let twoStageMissing: MissingCapabilityInfo | null = null
  if (!primaryMissing) {
    if (shot.twoStageUpscaler === 'seedvr2_7b_lab_1080p') {
      twoStageMissing = check('seedvr2_7b')
    } else if (shot.twoStageUpscaler === 'relayvsr_x2') {
      twoStageMissing = check('relayvsr_x2')
    } else if (shot.twoStageUpscaler === 'relayvsr_x4') {
      twoStageMissing = check('relayvsr_x4')
    } else if (shot.twoStageUpscaler === 'taomate_refvsr') {
      twoStageMissing = check('taomate_refvsr')
    } else if (shot.twoStageUpscaler === 'h3_latent_upscaler') {
      twoStageMissing = check('h3_latent_upscaler')
    }
  }

  const baseMissing = primaryMissing || twoStageMissing
  let refineMissing: MissingCapabilityInfo | null = baseMissing
  if (!refineMissing) {
    if (refineTier === 'balanced_latent_up') {
      refineMissing = check('h3_latent_upscaler')
    } else if (refineTier === 'refine_7b') {
      refineMissing = check('seedvr2_7b')
    }
  }

  return { baseMissing, refineMissing }
}

export interface MissingCapabilityBannerProps {
  info: MissingCapabilityInfo
  lang?: UILanguage
  compact?: boolean
  onOpenModelDownload?: (packId?: string) => void
}

export const MissingCapabilityBanner: React.FC<MissingCapabilityBannerProps> = ({
  info,
  lang,
  compact = false,
  onOpenModelDownload
}) => {
  const { t } = useStudioI18n(lang)
  const files = info.missingFiles || []
  const maxInline = 2
  const inlineList = files.slice(0, maxInline).join(', ')
  const filesSummary =
    files.length > maxInline
      ? `${inlineList} (${t('capMissingMore', { count: files.length })})`
      : inlineList

  return (
    <div
      className={`studio-missing-cap-banner ${compact ? 'is-compact' : ''}`}
      data-testid="missing-capability-banner"
      role="status"
    >
      <div className="studio-missing-cap-head">
        <span
          className="studio-missing-cap-title"
          title={t('capMissingTitle', { capability: info.capabilityName })}
        >
          <StudioIcon name="alert" size={12} />
          <span>{t('capMissingTitle', { capability: info.capabilityName })}</span>
        </span>
        <button
          type="button"
          className="studio-missing-cap-btn"
          data-testid="btn-download-missing-model"
          title={t('capBtnDownloadModelTitle')}
          onClick={() => onOpenModelDownload?.(info.packId)}
        >
          <StudioIcon name="package" size={11} />
          <span>{t('capBtnDownloadModel')}</span>
        </button>
      </div>
      {files.length > 0 && (
        <div className="studio-missing-cap-files" title={files.join(', ')}>
          {t('capMissingFiles', { files: filesSummary })}
        </div>
      )}
    </div>
  )
}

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

const ETA_SOURCE_KEYS: Record<RenderEtaSource, StudioTranslationKey> = {
  exact_median: 'preflightEtaExact',
  work_scaled: 'preflightEtaScaled',
  reference_fallback: 'preflightEtaReference'
}

function formatPreflightBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(0, Math.round(bytes / 1024))} KB`
}

function formatPreflightEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—'
  if (seconds < 60) return `~${Math.max(1, Math.round(seconds))}s`
  const minutes = Math.floor(seconds / 60)
  const secs = Math.round(seconds % 60)
  return `~${minutes}m${secs > 0 ? ` ${secs}s` : ''}`
}

export interface ShotRenderFooterProps {
  shot: StudioShot
  telaStatus?: EngineStatusSnapshot | null
  hwStatus?: TelaHardwareStatus | null
  onOpenEngineSettings?: () => void
  busy?: boolean
  disabledReason?: string
  compact?: boolean
  lang?: UILanguage
  /** Plan 12 §5.3: explicit missing-capability descriptor (takes precedence over capabilities map) */
  missingCapabilityInfo?: MissingCapabilityInfo | null
  /** Plan 12 §5.3: capability readiness map keyed by CapabilityId; omitted = legacy compat mode */
  capabilities?: CapabilityStatusMap | null
  /** Plan 12 §5.3: jump directly to Settings › AI Engine › Model Library for the given packId */
  onOpenModelDownload?: (packId?: string) => void
  onBeforeRender?: () => void
  onRenderDraft: (shotId: string) => void
  onRefineShot?: (shotId: string, tier: QualityTier) => void
  onPatchShot?: (shotId: string, patch: Record<string, unknown>) => Promise<void>
}

export const ShotRenderFooter: React.FC<ShotRenderFooterProps> = ({
  shot,
  telaStatus,
  hwStatus,
  onOpenEngineSettings,
  busy = false,
  disabledReason,
  compact = false,
  lang,
  missingCapabilityInfo,
  capabilities,
  onOpenModelDownload,
  onBeforeRender,
  onRenderDraft,
  onRefineShot,
  onPatchShot
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [refineTier, setRefineTier] = useState<QualityTier>('balanced_latent_up')
  const [refineMenuOpen, setRefineMenuOpen] = useState(false)
  const [preflightOpen, setPreflightOpen] = useState(false)
  const [etaResult, setEtaResult] = useState<RenderEtaResult | null>(null)
  const [etaState, setEtaState] = useState<'idle' | 'loading' | 'ready' | 'unavailable'>('idle')

  useEffect(() => {
    if (shot.preferredTier && shot.preferredTier !== 'draft') {
      setRefineTier(shot.preferredTier)
    } else {
      setRefineTier('balanced_latent_up')
    }
    setRefineMenuOpen(false)
  }, [shot.id, shot.preferredTier])

  useEffect(() => {
    if (!preflightOpen || !onOpenEngineSettings) return
    const estimate = window.directCut?.estimateRenderEta
    if (!estimate) {
      setEtaResult(null)
      setEtaState('unavailable')
      return
    }
    let cancelled = false
    setEtaResult(null)
    setEtaState('loading')
    void estimate({
      kind: shot.mode === 'image' ? 'image' : shot.mode === 'upscale_only' ? 'upscale' : 'video',
      mode: shot.mode,
      width: shot.width,
      height: shot.height,
      frames: shot.frames,
      durationSec: shot.durationSec,
      fps: shot.fps,
      takes: 1,
      steps: shot.steps
    })
      .then((result) => {
        if (cancelled) return
        if (result && Number.isFinite(result.estimatedSec) && result.estimatedSec > 0) {
          setEtaResult(result)
          setEtaState('ready')
        } else {
          setEtaResult(null)
          setEtaState('unavailable')
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEtaResult(null)
          setEtaState('unavailable')
        }
      })
    return () => {
      cancelled = true
    }
  }, [
    onOpenEngineSettings,
    preflightOpen,
    shot.durationSec,
    shot.fps,
    shot.frames,
    shot.height,
    shot.id,
    shot.mode,
    shot.steps,
    shot.width
  ])

  const refineOptions = getRefineTierOptions(activeLang)
  const activeTake =
    shot.takes.find((item) => item.id === shot.activeTakeId) || shot.takes[shot.takes.length - 1]
  const hasTelemetry = Boolean(activeTake && (activeTake.wallSec > 0 || activeTake.peakVramGib > 0))
  const vramText = activeTake && activeTake.peakVramGib > 0 ? `${activeTake.peakVramGib.toFixed(1)} GB` : '—'
  const wallText = activeTake && activeTake.wallSec > 0 ? `${activeTake.wallSec.toFixed(1)}s` : '—'

  const resolvedCaps = resolveShotRenderCapabilities(shot, refineTier, capabilities, activeLang)
  const effectiveDraftMissing = missingCapabilityInfo ?? resolvedCaps.baseMissing
  const effectiveRefineMissing = missingCapabilityInfo ?? resolvedCaps.refineMissing
  const bannerMissing = effectiveDraftMissing ?? (onRefineShot ? effectiveRefineMissing : null)

  const draftBlocked = Boolean(busy || disabledReason || effectiveDraftMissing)
  const refineBlocked = Boolean(busy || disabledReason || effectiveRefineMissing)

  const triggerRefine = (tier: QualityTier) => {
    setRefineMenuOpen(false)
    setRefineTier(tier)
    if (onPatchShot && tier !== shot.preferredTier) {
      void onPatchShot(shot.id, { preferredTier: tier })
    }
    const targetMissing =
      missingCapabilityInfo ?? resolveShotRenderCapabilities(shot, tier, capabilities, activeLang).refineMissing
    if (targetMissing) return
    onBeforeRender?.()
    onRefineShot?.(shot.id, tier)
  }

  const activeTierShort = refineOptions.find((x) => x.value === refineTier)?.shortLabel || refineTier

  const draftTitle = effectiveDraftMissing
    ? t('capBlockedTooltip', { capability: effectiveDraftMissing.capabilityName })
    : disabledReason || t('uxcpRenderDraftTitle')

  const refineTitle = effectiveRefineMissing
    ? t('capBlockedTooltip', { capability: effectiveRefineMissing.capabilityName })
    : disabledReason || t('inspBtnRefineTitle', { tier: activeTierShort })

  const preflightSummary = disabledReason
    ? t('preflightBlockedParam')
    : effectiveDraftMissing
      ? t('preflightMissingModel')
      : telaStatus?.configured && capabilities
        ? t('preflightReady')
        : t('preflightUnknown')
  const preflightTone = disabledReason || effectiveDraftMissing ? 'is-warn' : telaStatus?.configured && capabilities ? 'is-ready' : 'is-unknown'
  const engineLabel = telaStatus
    ? telaStatus.configured
      ? telaStatus.activeVersion?.version || t('preflightEngineConfigured')
      : t('preflightEngineMissing')
    : t('preflightEngineUnknown')
  const modelLabel = effectiveDraftMissing
    ? effectiveDraftMissing.capabilityName
    : capabilities
      ? t('preflightModelReady')
      : t('preflightModelUnknown')
  const hasVram = Boolean(hwStatus?.gpu && hwStatus.gpu.totalVramMiB > 0)
  const diskLabel = telaStatus?.diskSpace ? formatPreflightBytes(telaStatus.diskSpace.availableBytes) : ''

  return (
    <div className={`inspector-fixed-footer ${compact ? 'is-compact' : ''}`} data-testid="inspector-render-footer">
      {onOpenEngineSettings && (
        <div className={`inspector-preflight ${preflightOpen ? 'is-open' : ''}`}>
          <button
            type="button"
            className="inspector-preflight-toggle"
            data-testid="btn-shot-preflight"
            aria-expanded={preflightOpen}
            aria-controls="shot-preflight-panel"
            onClick={() => setPreflightOpen((value) => !value)}
          >
            <StudioIcon name={effectiveDraftMissing || disabledReason ? 'alert' : 'shield'} size={12} />
            <span>{t('preflightToggle')}</span>
            <span className={`inspector-preflight-summary ${preflightTone}`}>{preflightSummary}</span>
            <span className="inspector-preflight-chevron" aria-hidden="true">›</span>
          </button>
          {preflightOpen && (
            <div className="inspector-preflight-panel" id="shot-preflight-panel" data-testid="shot-preflight-panel">
              <div className="inspector-preflight-grid">
                <div className="inspector-preflight-item is-wide">
                  <span>{t('preflightTarget')}</span>
                  <b title={`${shot.code} · ${shot.title}`}>{shot.code} · {shot.title}</b>
                </div>
                <div className="inspector-preflight-item is-wide">
                  <span>{t('preflightSpec')}</span>
                  <b>{shot.mode.toUpperCase()} · {shot.width}×{shot.height} · {shot.frames}f / {shot.fps || 24}fps</b>
                </div>
                <div className="inspector-preflight-item">
                  <span>{t('preflightEngine')}</span>
                  <b>{engineLabel}</b>
                </div>
                <div className="inspector-preflight-item">
                  <span>{t('preflightModel')}</span>
                  <b title={effectiveDraftMissing?.missingFiles.join(', ')}>{modelLabel}</b>
                </div>
                {hasVram && hwStatus?.gpu && (
                  <div className="inspector-preflight-item">
                    <span>{t('preflightVram')}</span>
                    <b>{(hwStatus.gpu.freeVramMiB / 1024).toFixed(1)} / {(hwStatus.gpu.totalVramMiB / 1024).toFixed(1)} GB</b>
                  </div>
                )}
                {diskLabel && (
                  <div className="inspector-preflight-item">
                    <span>{t('preflightDisk')}</span>
                    <b>{diskLabel}</b>
                  </div>
                )}
                <div className="inspector-preflight-item is-wide" data-testid="shot-preflight-eta">
                  <span>{t('preflightEta')}</span>
                  <b>
                    {etaState === 'loading'
                      ? t('preflightEtaLoading')
                      : etaResult
                        ? formatPreflightEta(etaResult.estimatedSec)
                        : t('preflightEtaUnknown')}
                  </b>
                  {etaResult && (
                    <small>
                      {t(ETA_SOURCE_KEYS[etaResult.source])}
                      {etaResult.sampleCount > 0 ? ` · ${t('preflightEtaSamples', { count: etaResult.sampleCount })}` : ''}
                    </small>
                  )}
                </div>
              </div>
              {hasVram && <div className="inspector-preflight-note">{t('preflightVramHint')}</div>}
              {!telaStatus?.configured && (
                <button type="button" className="tool-btn inspector-preflight-engine-btn" data-testid="btn-shot-preflight-engine" onClick={onOpenEngineSettings}>
                  {t('preflightOpenEngine')}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="inspector-telemetry-row" data-testid="inspector-perf-estimate">
        <span>{t('inspTelemetryLabel')}</span>
        <b>{hasTelemetry ? `${wallText} · ${vramText}` : '—'}</b>
      </div>

      {bannerMissing && (
        <MissingCapabilityBanner
          info={bannerMissing}
          lang={activeLang}
          compact={compact}
          onOpenModelDownload={onOpenModelDownload}
        />
      )}

      <div className="inspector-footer-actions">
        <button
          type="button"
          className="btn inspector-draft-btn uxcp-draft-btn"
          data-testid="btn-render-draft"
          title={draftTitle}
          disabled={draftBlocked}
          onClick={() => {
            onBeforeRender?.()
            onRenderDraft(shot.id)
          }}
        >
          <StudioIcon name="bolt" size={13} style={{ marginRight: 4 }} />
          {t('uxcpRenderDraft')}
        </button>

        {onRefineShot && (
          <div className="inspector-refine-split">
            <button
              type="button"
              className="btn inspector-refine-main"
              data-testid="btn-refine-shot"
              title={refineTitle}
              disabled={refineBlocked}
              onClick={() => triggerRefine(refineTier)}
            >
              <StudioIcon name="spark" size={13} style={{ marginRight: 4 }} />
              {t('inspBtnRefine')}
            </button>
            <button
              type="button"
              className="btn inspector-refine-caret uxcp-refine-caret"
              data-testid="btn-refine-menu"
              title={t('inspBtnRefineMenuTitle')}
              disabled={Boolean(busy || disabledReason)}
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
