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
    { id: 'relayvsr_x2', label: tStudio(lang, 'inspEngUpscalerRelay') }
  ]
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
