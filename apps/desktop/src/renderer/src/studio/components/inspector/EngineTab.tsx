// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import {
  type SpectralMode,
  type StudioShot,
  type TelaHardwareStatus,
  type TwoStageUpscalerId,
  type VideoEngineId
} from '../../studioTypes'
import { tStudio, useStudioI18n, type UILanguage } from '../../../i18nStudio'
import { StudioIcon } from '../../../components/Icons'
import { describeAutoEngine, getStandaloneVideoEngines } from './ShotInspectorHeader'

function getTwoStageUpscalers(lang?: UILanguage): Array<{ id: TwoStageUpscalerId; label: string }> {
  return [
    { id: 'none', label: tStudio(lang, 'inspEngUpscalerNone') },
    { id: 'seedvr2_7b_lab_1080p', label: tStudio(lang, 'inspEngUpscalerSeedvr2') },
    { id: 'relayvsr_x2', label: tStudio(lang, 'inspEngUpscalerRelay') },
    { id: 'relayvsr_x4', label: tStudio(lang, 'engTwoStageRelayX4') },
    { id: 'taomate_refvsr', label: tStudio(lang, 'engTwoStageTaomate') },
    { id: 'h3_latent_upscaler', label: tStudio(lang, 'engTwoStageLatent3d') }
  ]
}

const LONG_DURATION_PRESETS = [10, 15, 30, 60] as const

function framesForDurationSec(sec: number, fps = 24): number {
  const effFps = fps > 0 ? fps : 24
  const clamped = Math.max(1, Math.min(60, sec))
  const raw = Math.round(clamped * effFps)
  if (raw <= 362) {
    const k = Math.max(0, Math.round((raw - 5) / 17))
    return Math.max(5, Math.min(362, 17 * k + 5))
  }
  return raw
}

export interface EngineTabProps {
  shot: StudioShot
  hwStatus?: TelaHardwareStatus | null
  lang?: UILanguage
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
}

export const EngineTab: React.FC<EngineTabProps> = ({ shot, hwStatus, lang, onPatchShot }) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [loraPath, setLoraPath] = useState(shot.loraPath || '')
  const [loraStrength, setLoraStrength] = useState(
    typeof shot.loraStrength === 'number' && shot.loraStrength > 0 ? shot.loraStrength : 0.75
  )

  useEffect(() => {
    setLoraPath(shot.loraPath || '')
    setLoraStrength(typeof shot.loraStrength === 'number' && shot.loraStrength > 0 ? shot.loraStrength : 0.75)
  }, [shot.id, shot.loraPath, shot.loraStrength])

  const standaloneEngines = getStandaloneVideoEngines(activeLang)
  const twoStageUpscalers = getTwoStageUpscalers(activeLang)
  const autoInfo = describeAutoEngine(shot, hwStatus, activeLang)
  const isViggleMode = shot.mode === 'viggle_swap' || shot.mode === 'viggle_edit'
  const effectiveEngineValue: VideoEngineId =
    shot.videoEngine === 'viggle_swap' || shot.videoEngine === 'viggle_edit'
      ? 'auto'
      : shot.videoEngine || 'auto'

  const effFps = shot.fps > 0 ? shot.fps : 24
  const curDurSec = Math.max(1, Math.min(60, Math.round((shot.frames / effFps) * 10) / 10))
  const isLongWindowed = shot.frames > 362

  return (
    <div className="inspector-tab-content" data-testid="inspector-panel-engine">
      {/* 1. Video inference engine override (excluding Viggle) */}
      <div className="field">
        <label className="field-label">
          <span>{t('inspEngLabel')}</span>
          <span
            style={{
              fontSize: 10,
              color: hwStatus?.videoCapabilities?.piH3154Step ? 'var(--green)' : 'var(--text-faint)'
            }}
          >
            {hwStatus?.videoCapabilities?.piH3154Step ? t('inspEngPiH3Ready') : t('inspEngAutoRoute')}
          </span>
        </label>
        <div className="inspector-auto-explain">
          {t('inspEngCurrentPolicy')}
          <b>{autoInfo.summary}</b>
          {isViggleMode && t('inspEngViggleTakeover')}
        </div>
        <select
          className="select"
          data-testid="select-video-engine"
          disabled={isViggleMode}
          value={effectiveEngineValue}
          onChange={(e) => void onPatchShot(shot.id, { videoEngine: e.target.value as VideoEngineId })}
        >
          {standaloneEngines.map((eng) => (
            <option key={eng.id} value={eng.id}>
              {eng.label}
            </option>
          ))}
        </select>
      </div>

      {/* 2. Two-stage 1080p post-upscaler */}
      <div className="field">
        <label className="field-label">{t('inspEngTwoStageLabel')}</label>
        <select
          className="select"
          data-testid="select-two-stage-upscaler"
          value={shot.twoStageUpscaler || 'none'}
          onChange={(e) => void onPatchShot(shot.id, { twoStageUpscaler: e.target.value as TwoStageUpscalerId })}
        >
          {twoStageUpscalers.map((up) => (
            <option key={up.id} value={up.id}>
              {up.label}
            </option>
          ))}
        </select>
      </div>

      {/* 2b. Long-video duration (up to 60s) & windowBlend */}
      <div className="field">
        <label className="field-label">
          <span>{t('engDurationLabel')}</span>
          <span style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
            {curDurSec.toFixed(1)}s · {shot.frames}f
          </span>
        </label>
        <div className="grid-4" data-testid="engine-duration-presets" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, marginBottom: 6 }}>
          {LONG_DURATION_PRESETS.map((sec) => {
            const targetFrames = framesForDurationSec(sec, effFps)
            const active = Math.abs(shot.frames - targetFrames) <= 8
            return (
              <button
                key={sec}
                type="button"
                data-testid={`btn-engine-dur-${sec}s`}
                className={`tier-btn ${active ? 'active' : ''}`}
                onClick={() => void onPatchShot(shot.id, { frames: targetFrames, durationSec: sec })}
              >
                {sec}s
              </button>
            )
          })}
        </div>
        <input
          type="range"
          data-testid="input-engine-duration"
          min={2}
          max={60}
          step={1}
          value={Math.min(60, Math.max(2, Math.round(curDurSec)))}
          onChange={(e) => {
            const sec = Number(e.target.value) || 5
            void onPatchShot(shot.id, { frames: framesForDurationSec(sec, effFps), durationSec: sec })
          }}
          style={{ width: '100%' }}
        />
        <div style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 2 }}>{t('engDurationHint')}</div>
        {isLongWindowed && (
          <div className="field" style={{ marginTop: 6, marginBottom: 0 }}>
            <label className="field-label">{t('engWindowBlendLabel')}</label>
            <select
              className="select"
              data-testid="select-window-blend"
              value={shot.windowBlend || 'average'}
              onChange={(e) => void onPatchShot(shot.id, { windowBlend: e.target.value })}
            >
              <option value="off">{t('engWindowBlendOff')}</option>
              <option value="average">{t('engWindowBlendAverage')}</option>
              <option value="pin">{t('engWindowBlendPin')}</option>
              <option value="warmup">{t('engWindowBlendWarmup')}</option>
            </select>
          </div>
        )}
      </div>

      {/* 2c. Inference speed & quality controls (StepCache / RefTokens / FaceFix) */}
      <div className="grid-2">
        <div className="field">
          <label className="field-label">{t('engStepCacheLabel')}</label>
          <select
            className="select"
            data-testid="select-step-cache"
            value={shot.stepCache || 'off'}
            onChange={(e) => void onPatchShot(shot.id, { stepCache: e.target.value })}
          >
            <option value="off">{t('engStepCacheOff')}</option>
            <option value="liteca">{t('engStepCacheLiteca')}</option>
            <option value="tea">{t('engStepCacheTea')}</option>
          </select>
        </div>
        <div className="field">
          <label className="field-label">{t('engRefTokensCodecLabel')}</label>
          <select
            className="select"
            data-testid="select-ref-tokens-mode"
            value={shot.refTokensMode || 'auto'}
            onChange={(e) => void onPatchShot(shot.id, { refTokensMode: e.target.value })}
          >
            <option value="auto">{t('engRefTokensAuto')}</option>
            <option value="full">{t('engRefTokensFull')}</option>
            <option value="codec">{t('engRefTokensCodec')}</option>
          </select>
        </div>
      </div>

      <div className="field" style={{ marginTop: -2 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, cursor: 'pointer' }}>
          <input
            type="checkbox"
            data-testid="toggle-engine-facefix"
            checked={Boolean(shot.facefix)}
            onChange={(e) => void onPatchShot(shot.id, { facefix: e.target.checked })}
          />
          <span>{t('engFacefixLabel')}</span>
        </label>
      </div>

      {/* 3. Dynamic per-shot LoRA */}
      <div className="field">
        <label className="field-label">{t('inspEngLoraLabel')}</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <select
            className="select"
            data-testid="shot-lora-select"
            style={{ flex: 1 }}
            value={loraPath}
            onChange={(e) => {
              const v = e.target.value
              setLoraPath(v)
              void onPatchShot(shot.id, { loraPath: v, loraStrength })
            }}
          >
            <option value="">{t('inspEngLoraDefault')}</option>
            {(hwStatus?.discoveredLoras || []).map((lr) => (
              <option key={lr.path} value={lr.path}>
                {lr.name}
              </option>
            ))}
          </select>
          <input
            className="input"
            data-testid="shot-lora-strength"
            type="number"
            min={0.1}
            max={1.5}
            step={0.05}
            style={{ width: 68 }}
            title={t('inspEngLoraStrengthTitle')}
            value={loraStrength}
            onChange={(e) => {
              const raw = Number(e.target.value)
              const clamped = Number.isFinite(raw) ? Math.min(1.5, Math.max(0.1, raw)) : 0.75
              setLoraStrength(clamped)
              if (loraPath) {
                void onPatchShot(shot.id, { loraPath, loraStrength: clamped })
              }
            }}
          />
        </div>
      </div>

      {/* 4. Experimental acceleration (--spectral) */}
      <div
        className="field"
        data-testid="toggle-advanced-engine-drawer"
        style={{
          border: '1px solid var(--stroke)',
          borderRadius: 6,
          padding: '8px 10px',
          background: 'rgba(255,255,255,0.02)',
          marginBottom: 0
        }}
      >
        <div className="field-label" style={{ marginBottom: 6 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <StudioIcon name="flask" size={13} />
            {t('inspEngSpectralHeading', { mode: (shot.spectralMode || 'off').toUpperCase() })}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, cursor: 'pointer' }}>
            <input
              type="checkbox"
              data-testid="toggle-experimental-spectral"
              checked={(shot.spectralMode || 'off') !== 'off'}
              onChange={(e) =>
                void onPatchShot(shot.id, {
                  spectralMode: (e.target.checked ? 'on' : 'off') as SpectralMode
                })
              }
            />
            <span>{t('inspEngSpectralEnable')}</span>
          </label>

          {(shot.spectralMode || 'off') !== 'off' && (
            <>
              <div className="grid-2">
                <select
                  className="select"
                  data-testid="select-spectral-mode"
                  value={shot.spectralMode || 'on'}
                  onChange={(e) => void onPatchShot(shot.id, { spectralMode: e.target.value as SpectralMode })}
                >
                  <option value="on">{t('inspEngSpectralOn')}</option>
                  <option value="speed">{t('engSpectralSpeed')}</option>
                  <option value="fixed">{t('inspEngSpectralFixed')}</option>
                </select>
                <input
                  className="input"
                  data-testid="input-spectral-schedule"
                  disabled={shot.spectralMode !== 'fixed'}
                  value={shot.spectralSchedule || '0.65@0,1.0@2'}
                  onChange={(e) => void onPatchShot(shot.id, { spectralSchedule: e.target.value })}
                />
              </div>
              <div
                data-testid="spectral-warning-banner"
                style={{
                  padding: '5px 7px',
                  borderRadius: 5,
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  background: 'rgba(245, 158, 11, 0.1)',
                  color: 'var(--amber)',
                  fontSize: 10.5,
                  lineHeight: 1.45,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 5
                }}
              >
                <StudioIcon name="alert" size={13} style={{ marginTop: 1 }} />
                <span>{t('inspEngSpectralWarn')}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
