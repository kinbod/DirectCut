// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import {
  type SpectralMode,
  type StudioShot,
  type TelaHardwareStatus,
  type TwoStageUpscalerId,
  type VideoEngineId
} from '@shared/studioTypes'
import { STANDALONE_VIDEO_ENGINES, describeAutoEngine } from './ShotInspectorHeader'

const TWO_STAGE_UPSCALERS: Array<{ id: TwoStageUpscalerId; label: string }> = [
  { id: 'none', label: '关闭 (保持原分镜分辨率)' },
  { id: 'seedvr2_7b_lab_1080p', label: '两段式 768p → SeedVR2 7B 1080p (lab 锁色)' },
  { id: 'relayvsr_x2', label: '两段式 → RelayVSR 2× 极速超分' }
]

export interface EngineTabProps {
  shot: StudioShot
  hwStatus?: TelaHardwareStatus | null
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
}

export const EngineTab: React.FC<EngineTabProps> = ({ shot, hwStatus, onPatchShot }) => {
  const [loraPath, setLoraPath] = useState(shot.loraPath || '')
  const [loraStrength, setLoraStrength] = useState(
    typeof shot.loraStrength === 'number' && shot.loraStrength > 0 ? shot.loraStrength : 0.75
  )

  useEffect(() => {
    setLoraPath(shot.loraPath || '')
    setLoraStrength(typeof shot.loraStrength === 'number' && shot.loraStrength > 0 ? shot.loraStrength : 0.75)
  }, [shot.id, shot.loraPath, shot.loraStrength])

  const autoInfo = describeAutoEngine(shot, hwStatus)
  const isViggleMode = shot.mode === 'viggle_swap' || shot.mode === 'viggle_edit'
  const effectiveEngineValue: VideoEngineId =
    shot.videoEngine === 'viggle_swap' || shot.videoEngine === 'viggle_edit'
      ? 'auto'
      : shot.videoEngine || 'auto'

  return (
    <div className="inspector-tab-content" data-testid="inspector-panel-engine">
      {/* 1. 视频推理引擎覆盖（不含 Viggle） */}
      <div className="field">
        <label className="field-label">
          <span>视频推理引擎</span>
          <span style={{ fontSize: 10, color: hwStatus?.videoCapabilities?.piH3154Step ? 'var(--green)' : 'var(--text-2)' }}>
            {hwStatus?.videoCapabilities?.piH3154Step ? '● pi-H3 1.5 就绪' : 'Tela 自动路由'}
          </span>
        </label>
        <div className="inspector-auto-explain">
          当前策略：<b>{autoInfo.summary}</b>
          {isViggleMode && '（Viggle 模态已接管主推理路径）'}
        </div>
        <select
          className="select"
          data-testid="select-video-engine"
          disabled={isViggleMode}
          value={effectiveEngineValue}
          onChange={(e) => void onPatchShot(shot.id, { videoEngine: e.target.value as VideoEngineId })}
        >
          {STANDALONE_VIDEO_ENGINES.map((eng) => (
            <option key={eng.id} value={eng.id}>{eng.label}</option>
          ))}
        </select>
      </div>

      {/* 2. 两段式 1080p 超分 */}
      <div className="field">
        <label className="field-label">两段式 1080p 后处理超分（独立子进程隔离）</label>
        <select
          className="select"
          data-testid="select-two-stage-upscaler"
          value={shot.twoStageUpscaler || 'none'}
          onChange={(e) => void onPatchShot(shot.id, { twoStageUpscaler: e.target.value as TwoStageUpscalerId })}
        >
          {TWO_STAGE_UPSCALERS.map((up) => (
            <option key={up.id} value={up.id}>{up.label}</option>
          ))}
        </select>
      </div>

      {/* 3. 分镜动态 LoRA */}
      <div className="field">
        <label className="field-label">分镜动态 LoRA（tela serve 请求级切换，零重启）</label>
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
            <option value="">-- 默认 / 跟随 Worker --</option>
            {(hwStatus?.discoveredLoras || []).map((lr) => (
              <option key={lr.path} value={lr.path}>{lr.name}</option>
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
            title="LoRA 权重 (0.10..1.50)"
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

      {/* 4. 实验加速开关 --spectral */}
      <div
        className="field"
        data-testid="toggle-advanced-engine-drawer"
        style={{
          border: '1px solid var(--border)',
          borderRadius: 6,
          padding: '8px 10px',
          background: 'rgba(255,255,255,0.02)',
          marginBottom: 0
        }}
      >
        <div className="field-label" style={{ marginBottom: 6 }}>
          <span>🧪 实验加速参数 (--spectral · {(shot.spectralMode || 'off').toUpperCase()})</span>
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
            <span>启用 `--spectral` 频域缓存实验加速</span>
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
                  <option value="on">on (自适应频域缓存)</option>
                  <option value="fixed">fixed (自定义调度)</option>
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
                  lineHeight: 1.45
                }}
              >
                ⚠ 实验性加速提示：可提速 ~20–30%，但可能引起画面顶部轻微闪烁伪影并禁用 CUDA Graph（仅独立 CLI 渲染生效，常驻 serve 永久禁用）。
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
