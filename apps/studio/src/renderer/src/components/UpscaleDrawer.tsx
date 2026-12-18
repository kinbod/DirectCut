// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import {
  FALLBACK_UPSCALER_MODELS,
  buildMediaUrl,
  isVideoPath,
  type PreviewConfig,
  type TelaHardwareStatus,
  type UpscalerColorFix,
  type UpscalerEngineId,
  type UpscalerModelDescriptor,
  type UpscalerQuant
} from '@shared/studioTypes'
import type { UpscaleTarget } from './AssetBrowser'
import '../styles/studio-shared.css'

export interface UpscaleRunRequest {
  inputPath: string
  assetId?: string
  engine: UpscalerEngineId
  scale?: number
  quant: UpscalerQuant
  colorFix?: UpscalerColorFix
  interval?: number
  detail?: number
  batch?: number
  overlap?: number
  tile?: number
  tileOverlap?: number
  noise?: number
  seed?: number
  vramBudget: string
  autoImport: boolean
}

export interface UpscaleRunResult {
  ok: boolean
  inputPath: string
  outputPath: string
  inputWidth?: number
  inputHeight?: number
  width: number
  height: number
  wallSec: number
  peakVram?: string
  engine: UpscalerEngineId
  scale: number
  isVideo: boolean
  importedAssetId?: string
  perf?: { peakVram?: string }
}

export interface UpscaleFormState {
  engine: UpscalerEngineId
  scale: number
  quant: UpscalerQuant
  vramBudget: string
  interval: number
  colorFix: UpscalerColorFix
  detail: number
  batch: number
  overlap: number
  tile: number
  tileOverlap: number
  noise: number
  seed: number
  autoImport: boolean
}

const PREFS_KEY = 'directstudio.upscale.prefs.v1'

export const DEFAULT_UPSCALE_FORM: UpscaleFormState = {
  engine: 'relayvsr_x2',
  scale: 2,
  quant: 'int8',
  vramBudget: 'auto',
  interval: 15,
  colorFix: 'lab',
  detail: -1,
  batch: 0,
  overlap: 0,
  tile: 0,
  tileOverlap: 0,
  noise: -1,
  seed: 0,
  autoImport: true
}

export function loadUpscalePrefs(): UpscaleFormState {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return DEFAULT_UPSCALE_FORM
    const parsed = JSON.parse(raw) as Partial<UpscaleFormState>
    return { ...DEFAULT_UPSCALE_FORM, ...parsed }
  } catch {
    return DEFAULT_UPSCALE_FORM
  }
}

export function saveUpscalePrefs(state: UpscaleFormState): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(state))
  } catch {
    // ignore storage quota errors
  }
}

export interface UpscaleParameterFormProps {
  form: UpscaleFormState
  onChange: (next: UpscaleFormState) => void
  models: UpscalerModelDescriptor[]
  sourceWidth?: number
  sourceHeight?: number
  previewConfig?: PreviewConfig | null
  onUpdatePreviewConfig?: (patch: { previewMode?: 'off' | 'auto' | 'on'; previewProto?: 'kitty' | 'auto' | 'off'; previewScale?: number }) => Promise<void>
}

export const UpscaleParameterForm: React.FC<UpscaleParameterFormProps> = ({
  form,
  onChange,
  models,
  sourceWidth = 0,
  sourceHeight = 0,
  previewConfig,
  onUpdatePreviewConfig
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false)

  const activeModel = models.find((m) => m.id === form.engine) || models[0]
  const isSeedvr2 = activeModel.family === 'seedvr2'
  const effectiveScale = isSeedvr2 ? form.scale : activeModel.defaultScale
  const estWidth = sourceWidth > 0 ? Math.round(sourceWidth * effectiveScale) : 0
  const estHeight = sourceHeight > 0 ? Math.round(sourceHeight * effectiveScale) : 0

  const relayModels = models.filter((m) => m.family === 'relayvsr')
  const seedvrModels = models.filter((m) => m.family === 'seedvr2')

  const patch = (partial: Partial<UpscaleFormState>) => {
    const next = { ...form, ...partial }
    onChange(next)
    saveUpscalePrefs(next)
  }

  const handleSelectEngine = (id: UpscalerEngineId) => {
    const m = models.find((x) => x.id === id)
    if (m && !m.supportsCustomScale) {
      patch({ engine: id, scale: m.defaultScale })
    } else {
      patch({ engine: id })
    }
  }

  return (
    <>
      <div className="field" data-testid="upscaler-engine-grid">
        <div className="upscale-group-title">⚡ RelayVSR（极速光流扩散 · 零驱逐）</div>
        <div className="primary-model-grid" style={{ marginBottom: 8 }}>
          {relayModels.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`upscaler-card-${m.id}`}
              className={`primary-model-card ${form.engine === m.id ? 'active' : ''}`}
              onClick={() => handleSelectEngine(m.id)}
              title={m.description}
            >
              <div className="model-card-top">
                <span className="model-card-title">{m.label}</span>
                <span className={`model-dot ${m.available ? 'ok' : 'warn'}`} />
              </div>
              <div className="model-card-sub">
                <span className="quant-pill">{m.detectedQuant || 'INT8'}</span>
                <span>{m.defaultScale}×</span>
              </div>
            </button>
          ))}
        </div>

        <div className="upscale-group-title">💎 SeedVR2（单步扩散细节与肤质精修）</div>
        <div className="primary-model-grid">
          {seedvrModels.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`upscaler-card-${m.id}`}
              className={`primary-model-card ${form.engine === m.id ? 'active' : ''}`}
              onClick={() => handleSelectEngine(m.id)}
              title={m.description}
            >
              <div className="model-card-top">
                <span className="model-card-title">{m.label}</span>
                <span className={`model-dot ${m.available ? 'ok' : 'warn'}`} />
              </div>
              <div className="model-card-sub">
                <span className="quant-pill">{m.detectedQuant || 'INT8'}</span>
                <span>{m.available ? '1.25–4×' : '缺权重'}</span>
              </div>
            </button>
          ))}
        </div>

        <div style={{ fontSize: 10, color: 'var(--text-1)', marginTop: 6, lineHeight: 1.45 }}>
          {activeModel.description}
          {activeModel.recommendedFor ? ` · 适用：${activeModel.recommendedFor}` : ''}
        </div>

        {!activeModel.available && (
          <div className="missing-box" data-testid="upscaler-missing-hint">
            未检测到完整 <b>{activeModel.label}</b> 本地权重：
            <div style={{ marginTop: 3, fontFamily: 'monospace', fontSize: 10 }}>
              {(activeModel.missingFiles || []).join(' ; ')}
            </div>
          </div>
        )}
      </div>

      <div className="field">
        <div className="field-label">
          <span>放大倍率</span>
          {estWidth > 0 && (
            <span className="upscale-dim-preview">{sourceWidth}×{sourceHeight} → {estWidth}×{estHeight}</span>
          )}
        </div>
        <div className="tier-segment" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {[2, 3, 4].map((s) => {
            const lockedOut = !activeModel.supportsCustomScale && activeModel.defaultScale !== s
            return (
              <button
                key={s}
                type="button"
                data-testid={`upscale-scale-${s}`}
                className={`tier-btn ${effectiveScale === s ? 'active' : ''}`}
                disabled={lockedOut}
                onClick={() => patch({ scale: s })}
              >
                {s}×
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid-2">
        <div className="field">
          <label className="field-label">DiT 量化精度</label>
          <select
            className="select"
            data-testid="select-upscale-quant"
            value={form.quant}
            onChange={(e) => patch({ quant: e.target.value as UpscalerQuant })}
          >
            <option value="int8">INT8-ConvRot (推荐)</option>
            <option value="bf16">BF16 原生精度</option>
          </select>
        </div>
        <div className="field">
          <label className="field-label">显存预算</label>
          <select
            className="select"
            data-testid="select-upscale-vram"
            value={form.vramBudget}
            onChange={(e) => patch({ vramBudget: e.target.value })}
          >
            <option value="auto">auto (全速驻留)</option>
            <option value="6gb">6gb (中等流式)</option>
            <option value="3gb">3gb (省24G显存极限)</option>
          </select>
        </div>
      </div>

      {!isSeedvr2 ? (
        <div className="grid-2">
          <div className="field">
            <label className="field-label">RelayVSR 关键帧间隔</label>
            <select
              className="select"
              data-testid="select-upscale-interval"
              value={String(form.interval)}
              onChange={(e) => patch({ interval: Number(e.target.value) || 15 })}
            >
              <option value="15">15 (默认高质量)</option>
              <option value="49">49 (极速 3.1s 模式)</option>
              <option value="8">8 (高频强运动)</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label">细节注入 ({form.detail < 0 ? '默认' : form.detail.toFixed(2)})</label>
            <input
              type="range"
              min={-0.05}
              max={1}
              step={0.05}
              value={form.detail}
              onChange={(e) => patch({ detail: Number(e.target.value) })}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>
        </div>
      ) : (
        <div className="field">
          <label className="field-label">SeedVR2 色彩锁正 (`color-fix`)</label>
          <select
            className="select"
            data-testid="select-upscale-colorfix"
            value={form.colorFix}
            onChange={(e) => patch({ colorFix: e.target.value as UpscalerColorFix })}
          >
            <option value="lab">lab (零色偏推荐)</option>
            <option value="wavelet">wavelet (小波频域保色)</option>
            <option value="adain">adain</option>
            <option value="off">off (关闭色彩矫正)</option>
          </select>
        </div>
      )}

      <div className="field">
        <button
          type="button"
          className="btn btn-xs"
          style={{ width: '100%', justifyContent: 'space-between' }}
          onClick={() => setShowAdvanced(!showAdvanced)}
        >
          <span>高级分块与种子参数 (tile / batch / seed)</span>
          <span>{showAdvanced ? '▲ 收起' : '▼ 展开'}</span>
        </button>
        {showAdvanced && (
          <div style={{ marginTop: 8, padding: 8, borderRadius: 6, background: 'var(--bg-2)', border: '1px solid var(--border)' }}>
            <div className="grid-2">
              <div className="field">
                <label className="field-label">Tile 分块 (px, 0=关闭)</label>
                <input
                  type="number"
                  className="input"
                  value={form.tile}
                  min={0}
                  step={64}
                  onChange={(e) => patch({ tile: Math.max(0, Number(e.target.value) || 0) })}
                />
              </div>
              <div className="field">
                <label className="field-label">Tile Overlap (px)</label>
                <input
                  type="number"
                  className="input"
                  value={form.tileOverlap}
                  min={0}
                  step={16}
                  onChange={(e) => patch({ tileOverlap: Math.max(0, Number(e.target.value) || 0) })}
                />
              </div>
            </div>
            {isSeedvr2 && (
              <div className="grid-2">
                <div className="field">
                  <label className="field-label">视频 Batch (4k+1, 0=自动)</label>
                  <input
                    type="number"
                    className="input"
                    value={form.batch}
                    min={0}
                    onChange={(e) => patch({ batch: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
                <div className="field">
                  <label className="field-label">时域 Overlap (帧)</label>
                  <input
                    type="number"
                    className="input"
                    value={form.overlap}
                    min={0}
                    onChange={(e) => patch({ overlap: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
              </div>
            )}
            <div className="grid-2">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label">Seed (0=默认)</label>
                <input
                  type="number"
                  className="input"
                  value={form.seed}
                  min={0}
                  onChange={(e) => patch({ seed: Math.max(0, Number(e.target.value) || 0) })}
                />
              </div>
              {isSeedvr2 && (
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">Noise (-1=默认)</label>
                  <input
                    type="number"
                    className="input"
                    value={form.noise}
                    step={0.05}
                    min={-1}
                    max={1}
                    onChange={(e) => patch({ noise: Number(e.target.value) })}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="kitty-bar">
        {onUpdatePreviewConfig && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={(previewConfig?.previewMode || 'on') !== 'off'}
              onChange={(e) =>
                void onUpdatePreviewConfig({
                  previewMode: e.target.checked ? 'on' : 'off',
                  previewProto: 'kitty'
                })
              }
            />
            <span>🐱 Kitty 实时预览</span>
          </label>
        )}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={form.autoImport}
            onChange={(e) => patch({ autoImport: e.target.checked })}
          />
          <span>自动入库</span>
        </label>
      </div>
    </>
  )
}

export interface UpscaleDrawerProps {
  open: boolean
  target: UpscaleTarget | null
  hwStatus: TelaHardwareStatus | null
  previewConfig?: PreviewConfig | null
  busy: boolean
  onClose: () => void
  onUpdatePreviewConfig?: (patch: { previewMode?: 'off' | 'auto' | 'on'; previewProto?: 'kitty' | 'auto' | 'off'; previewScale?: number }) => Promise<void>
  onRunUpscale: (req: UpscaleRunRequest) => Promise<UpscaleRunResult | null>
  onOpenFolder?: (filePath: string) => void
  onOpenFullUpscalePage?: () => void
}

export const UpscaleDrawer: React.FC<UpscaleDrawerProps> = ({
  open,
  target,
  hwStatus,
  previewConfig,
  busy,
  onClose,
  onUpdatePreviewConfig,
  onRunUpscale,
  onOpenFolder,
  onOpenFullUpscalePage
}) => {
  const [form, setForm] = useState<UpscaleFormState>(() => loadUpscalePrefs())
  const [running, setRunning] = useState(false)
  const [lastResult, setLastResult] = useState<UpscaleRunResult | null>(null)

  const models: UpscalerModelDescriptor[] = useMemo(() => {
    return hwStatus?.upscalerModels && hwStatus.upscalerModels.length > 0
      ? hwStatus.upscalerModels
      : FALLBACK_UPSCALER_MODELS
  }, [hwStatus])

  useEffect(() => {
    if (!open) return
    setForm(loadUpscalePrefs())
    setLastResult(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, target?.inputPath, onClose])

  if (!open || !target) return null

  const activeModel = models.find((m) => m.id === form.engine) || models[0]
  const isSeedvr2 = activeModel.family === 'seedvr2'
  const effectiveScale = isSeedvr2 ? form.scale : activeModel.defaultScale

  const handleRun = async () => {
    if (!target.inputPath || !activeModel.available) return
    setRunning(true)
    try {
      const res = await onRunUpscale({
        inputPath: target.inputPath,
        assetId: target.assetId,
        engine: form.engine,
        scale: effectiveScale,
        quant: form.quant,
        colorFix: isSeedvr2 ? form.colorFix : undefined,
        interval: !isSeedvr2 ? form.interval : undefined,
        detail: form.detail >= 0 ? form.detail : undefined,
        batch: isSeedvr2 && form.batch > 0 ? form.batch : undefined,
        overlap: isSeedvr2 && form.overlap > 0 ? form.overlap : undefined,
        tile: form.tile > 0 ? form.tile : undefined,
        tileOverlap: form.tile > 0 && form.tileOverlap > 0 ? form.tileOverlap : undefined,
        noise: isSeedvr2 && form.noise >= 0 ? form.noise : undefined,
        seed: form.seed > 0 ? form.seed : undefined,
        vramBudget: form.vramBudget,
        autoImport: form.autoImport
      })
      if (res) setLastResult(res)
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="ud-backdrop" onClick={onClose}>
      <aside className="ud-drawer" data-testid="upscale-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <span className="panel-title">🔍 超分放大抽屉</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {onOpenFullUpscalePage && (
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => {
                  onClose()
                  onOpenFullUpscalePage()
                }}
              >
                批量工作台 →
              </button>
            )}
            <button type="button" className="btn btn-xs" data-testid="btn-upscale-drawer-close" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>

        <div className="ud-drawer-body">
          <div className="edit-box" style={{ marginBottom: 0 }}>
            <div className="edit-source-row" style={{ marginBottom: 0 }}>
              {isVideoPath(target.inputPath) ? (
                <video className="edit-source-thumb" src={buildMediaUrl(target.inputPath)} muted />
              ) : (
                <img className="edit-source-thumb" src={buildMediaUrl(target.inputPath)} alt={target.title} />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {target.title}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={target.inputPath}>
                  {target.inputPath}
                </div>
              </div>
            </div>
          </div>

          <UpscaleParameterForm
            form={form}
            onChange={setForm}
            models={models}
            previewConfig={previewConfig}
            onUpdatePreviewConfig={onUpdatePreviewConfig}
          />

          {lastResult?.ok && (
            <div className="ud-result-card" data-testid="upscale-drawer-result">
              <b>✓ 超分完成：{lastResult.width}×{lastResult.height} ({lastResult.wallSec.toFixed(2)}s)</b>
              <div style={{ wordBreak: 'break-all', fontSize: 10.5 }}>{lastResult.outputPath}</div>
              {onOpenFolder && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-xs" onClick={() => onOpenFolder(lastResult.outputPath)}>
                    📂 定位输出文件
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="ud-drawer-footer">
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>取消</button>
            <button
              type="button"
              className="btn btn-accent"
              style={{ flex: 1 }}
              data-testid="btn-upscale-drawer-run"
              disabled={busy || running || !target.inputPath || !activeModel.available}
              onClick={() => void handleRun()}
            >
              {running ? '⏳ 正在超分处理...' : `🚀 开始放大 (${activeModel.label})`}
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
