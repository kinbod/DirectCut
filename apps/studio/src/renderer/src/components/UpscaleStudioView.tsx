// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import {
  buildMediaUrl,
  FALLBACK_UPSCALER_MODELS,
  isVideoPath,
  type LivePreviewState,
  type PreviewConfig,
  type StudioAsset,
  type StudioShot,
  type TelaHardwareStatus,
  type UpscalerModelDescriptor
} from '@shared/studioTypes'
import { isGlbAsset } from './AssetBrowser'
import { MediaViewer } from './MediaViewer'
import {
  UpscaleParameterForm,
  loadUpscalePrefs,
  type UpscaleFormState,
  type UpscaleRunRequest,
  type UpscaleRunResult
} from './UpscaleDrawer'

export type { UpscaleRunRequest, UpscaleRunResult }

export interface UpscaleStudioViewProps {
  assets: StudioAsset[]
  shots: StudioShot[]
  preselectedAssetId?: string
  busy: boolean
  hwStatus: TelaHardwareStatus | null
  previewConfig: PreviewConfig | null
  livePreview: LivePreviewState | null
  onUpdatePreviewConfig: (patch: { previewMode?: 'off' | 'auto' | 'on'; previewProto?: 'kitty' | 'auto' | 'off'; previewScale?: number }) => Promise<void>
  onRunUpscale: (req: UpscaleRunRequest) => Promise<UpscaleRunResult | null>
  onInspectKittyPath: (filePath: string, title: string) => Promise<void>
  onCreateShotFromUpscaledImage: (filePath: string, name: string, width: number, height: number) => Promise<void>
  onOpenFolder: (filePath: string) => void
}

interface UpscaleHistoryEntry {
  id: string
  title: string
  engine: UpscaleRunRequest['engine']
  scale: number
  inputPath: string
  outputPath: string
  inputWidth: number
  inputHeight: number
  width: number
  height: number
  wallSec: number
  peakVram: string
  isVideo: boolean
}

export const UpscaleStudioView: React.FC<UpscaleStudioViewProps> = ({
  assets,
  shots,
  preselectedAssetId,
  busy,
  hwStatus,
  previewConfig,
  livePreview,
  onUpdatePreviewConfig,
  onRunUpscale,
  onInspectKittyPath,
  onCreateShotFromUpscaledImage,
  onOpenFolder
}) => {
  const models: UpscalerModelDescriptor[] = useMemo(() => {
    return hwStatus?.upscalerModels && hwStatus.upscalerModels.length > 0
      ? hwStatus.upscalerModels
      : FALLBACK_UPSCALER_MODELS
  }, [hwStatus])

  const mediaAssets = useMemo(
    () =>
      [...assets]
        .filter((a) => a.kind !== 'audio' && a.kind !== 'refmod' && !isGlbAsset(a) && Boolean(a.filePath))
        .reverse(),
    [assets]
  )

  const takeSources = useMemo(() => {
    const out: Array<{ key: string; label: string; path: string; width: number; height: number }> = []
    for (const s of shots) {
      const t = s.takes.find((x) => x.id === s.activeTakeId) || s.takes[s.takes.length - 1]
      if (t?.outputPath) {
        out.push({
          key: `${s.id}:${t.id}`,
          label: `${s.code} · ${s.title} (${t.width}×${t.height})`,
          path: t.outputPath,
          width: t.width,
          height: t.height
        })
      }
    }
    return out
  }, [shots])

  const [sourceMode, setSourceMode] = useState<'asset' | 'take' | 'local'>('asset')
  const [selectedAssetId, setSelectedAssetId] = useState('')
  const [selectedTakeKey, setSelectedTakeKey] = useState('')
  const [localFilePath, setLocalFilePath] = useState('')

  const [form, setForm] = useState<UpscaleFormState>(() => loadUpscalePrefs())
  const [running, setRunning] = useState(false)
  const [compareMode, setCompareMode] = useState(false)
  const [history, setHistory] = useState<UpscaleHistoryEntry[]>([])
  const [activeOutputPath, setActiveOutputPath] = useState('')

  useEffect(() => {
    if (preselectedAssetId) {
      setSourceMode('asset')
      setSelectedAssetId(preselectedAssetId)
    } else if (!selectedAssetId && mediaAssets.length > 0) {
      setSelectedAssetId(mediaAssets[0].id)
    }
  }, [preselectedAssetId, mediaAssets, selectedAssetId])

  const activeModel = models.find((m) => m.id === form.engine) || models[0]
  const isSeedvr2 = activeModel.family === 'seedvr2'
  const effectiveScale = isSeedvr2 ? form.scale : activeModel.defaultScale

  const selectedAsset =
    mediaAssets.find((a) => a.id === selectedAssetId) || (sourceMode === 'asset' ? mediaAssets[0] || null : null)
  const selectedTake = takeSources.find((t) => t.key === selectedTakeKey) || null

  const currentSource = useMemo(() => {
    if (sourceMode === 'local' && localFilePath) {
      const name = localFilePath.split(/[\\/]/).pop() || localFilePath
      return { path: localFilePath, name, width: 0, height: 0, assetId: undefined as string | undefined }
    }
    if (sourceMode === 'take' && selectedTake) {
      return {
        path: selectedTake.path,
        name: selectedTake.label,
        width: selectedTake.width,
        height: selectedTake.height,
        assetId: undefined
      }
    }
    if (selectedAsset) {
      return {
        path: selectedAsset.filePath,
        name: selectedAsset.name,
        width: selectedAsset.width,
        height: selectedAsset.height,
        assetId: selectedAsset.id
      }
    }
    if (takeSources.length > 0) {
      const t = takeSources[0]
      return { path: t.path, name: t.label, width: t.width, height: t.height, assetId: undefined }
    }
    return { path: '', name: '', width: 0, height: 0, assetId: undefined }
  }, [sourceMode, localFilePath, selectedTake, selectedAsset, takeSources])

  const activeResult = history.find((h) => h.outputPath === activeOutputPath) || null
  const displayOutPath = activeResult?.outputPath || ''
  const displayInPath = activeResult?.inputPath || currentSource.path
  const estWidth = currentSource.width > 0 ? Math.round(currentSource.width * effectiveScale) : 0
  const estHeight = currentSource.height > 0 ? Math.round(currentSource.height * effectiveScale) : 0

  const handlePickLocalFile = async () => {
    const p = await window.directStudio.pickFile({
      title: '选择待超分放大的本地图片或视频',
      filters: [{ name: 'Media (Image & Video)', extensions: ['png', 'jpg', 'jpeg', 'webp', 'mp4', 'mov', 'mkv'] }]
    })
    if (p) {
      setLocalFilePath(p)
      setSourceMode('local')
      setActiveOutputPath('')
      setCompareMode(false)
    }
  }

  const handleRun = async () => {
    if (!currentSource.path || !activeModel.available) return
    setRunning(true)
    try {
      const res = await onRunUpscale({
        inputPath: currentSource.path,
        assetId: currentSource.assetId,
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
      if (res?.ok && res.outputPath) {
        const entry: UpscaleHistoryEntry = {
          id: `${Date.now()}`,
          title: `${currentSource.name || 'Upscale'} · ${activeModel.label}`,
          engine: form.engine,
          scale: res.scale || effectiveScale,
          inputPath: res.inputPath || currentSource.path,
          outputPath: res.outputPath,
          inputWidth: res.inputWidth || currentSource.width,
          inputHeight: res.inputHeight || currentSource.height,
          width: res.width,
          height: res.height,
          wallSec: res.wallSec,
          peakVram: res.perf?.peakVram || res.peakVram || '',
          isVideo: res.isVideo || isVideoPath(res.outputPath)
        }
        setHistory((prev) => [entry, ...prev])
        setActiveOutputPath(res.outputPath)
        setCompareMode(true)
      }
    } finally {
      setRunning(false)
    }
  }

  const upscaledGalleryAssets = useMemo(
    () => [...assets].filter((a) => a.tags.includes('upscaled')).reverse(),
    [assets]
  )

  return (
    <main className="image-studio-main" data-testid="region-upscale-studio">
      {/* Left Column: Source + Shared UpscaleParameterForm */}
      <aside className="panel">
        <div className="panel-header">
          <span className="panel-title">🔍 2D / 3D 批量超分放大台</span>
          <span style={{ color: 'var(--text-2)', fontSize: 11 }}>RelayVSR &amp; SeedVR2</span>
        </div>

        <div className="panel-body">
          <div className="edit-box">
            <div className="field-label" style={{ marginBottom: 6 }}>
              <span>输入素材源（图片 / 视频通用）</span>
              <button
                type="button"
                className="btn btn-xs btn-accent"
                data-testid="btn-upscale-pick-local"
                onClick={() => void handlePickLocalFile()}
              >
                📂 本地文件
              </button>
            </div>

            {currentSource.path && (
              <div className="edit-source-row">
                {isVideoPath(currentSource.path) ? (
                  <video className="edit-source-thumb" src={buildMediaUrl(currentSource.path)} muted />
                ) : (
                  <img className="edit-source-thumb" src={buildMediaUrl(currentSource.path)} alt={currentSource.name} />
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {currentSource.name}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-1)', marginTop: 2 }}>
                    {isVideoPath(currentSource.path) ? '3D 视频' : '2D 静帧'}
                    {currentSource.width > 0 ? ` · ${currentSource.width}×${currentSource.height}` : ''}
                    {estWidth > 0 ? ` → ${estWidth}×${estHeight}` : ''}
                  </div>
                </div>
              </div>
            )}

            <div className="field" style={{ marginBottom: takeSources.length > 0 ? 6 : 0 }}>
              <select
                className="select"
                data-testid="upscale-source-asset-select"
                value={sourceMode === 'asset' ? selectedAsset?.id || '' : ''}
                onChange={(e) => {
                  setSelectedAssetId(e.target.value)
                  setSourceMode('asset')
                  setActiveOutputPath('')
                  setCompareMode(false)
                }}
              >
                <option value="" disabled={mediaAssets.length > 0}>
                  {mediaAssets.length > 0 ? '-- 从资产库选择图片/视频 --' : '资产库暂无媒体'}
                </option>
                {mediaAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {isVideoPath(a.filePath) ? '[视频]' : '[图片]'} {a.name} ({a.width}×{a.height})
                  </option>
                ))}
              </select>
            </div>

            {takeSources.length > 0 && (
              <div className="field" style={{ marginBottom: 0 }}>
                <select
                  className="select"
                  data-testid="upscale-source-take-select"
                  value={sourceMode === 'take' ? selectedTakeKey : ''}
                  onChange={(e) => {
                    setSelectedTakeKey(e.target.value)
                    setSourceMode('take')
                    setActiveOutputPath('')
                    setCompareMode(false)
                  }}
                >
                  <option value="">-- 或直接超分分镜 Take 渲染片 --</option>
                  {takeSources.map((t) => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <UpscaleParameterForm
            form={form}
            onChange={setForm}
            models={models}
            sourceWidth={currentSource.width}
            sourceHeight={currentSource.height}
            previewConfig={previewConfig}
            onUpdatePreviewConfig={onUpdatePreviewConfig}
          />
        </div>

        <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border)', background: 'var(--bg-1)' }}>
          <button
            type="button"
            className="btn btn-accent"
            data-testid="btn-upscale-run"
            style={{ width: '100%', padding: '8px 12px', fontSize: 13 }}
            disabled={busy || running || !currentSource.path || !activeModel.available}
            onClick={() => void handleRun()}
          >
            {running
              ? '⏳ 正在超分处理，请稍候...'
              : `🚀 立即开始放大 (${activeModel.label}${estWidth > 0 ? ` · ${estWidth}×${estHeight}` : ''})`}
          </button>
        </div>
      </aside>

      {/* Center Column: Shared MediaViewer */}
      <MediaViewer
        regionTestId="upscale-studio-canvas"
        title={activeResult ? activeResult.title : currentSource.name ? `预览原材 · ${currentSource.name}` : '2D / 3D 超分对比监视台'}
        subtitle={
          activeResult
            ? `${activeResult.inputWidth > 0 ? `${activeResult.inputWidth}×${activeResult.inputHeight} → ` : ''}${activeResult.width}×${activeResult.height} · ${activeResult.wallSec.toFixed(2)}s${activeResult.peakVram ? ` · ${activeResult.peakVram}` : ''}`
            : undefined
        }
        mediaPath={displayOutPath || currentSource.path}
        busy={busy || running}
        canCompare={Boolean(displayOutPath && displayInPath)}
        compareActive={compareMode}
        compareLabel="前后卷帘对比"
        compareButtonTestId="btn-upscale-compare"
        splitCompareTestId="upscale-split-compare"
        compareAspectRatio={`${activeResult?.width || 16}/${activeResult?.height || 9}`}
        compareLeft={
          displayInPath
            ? { path: displayInPath, label: `原图 ${activeResult?.inputWidth ? `(${activeResult.inputWidth}×${activeResult.inputHeight})` : ''}` }
            : null
        }
        compareRight={
          displayOutPath
            ? { path: displayOutPath, label: `${activeResult?.engine || form.engine} (${activeResult?.width}×${activeResult?.height})` }
            : null
        }
        onToggleCompare={() => setCompareMode((v) => !v)}
        onInspectKitty={
          displayOutPath || currentSource.path
            ? () => void onInspectKittyPath(displayOutPath || currentSource.path, activeResult?.title || currentSource.name || 'Upscale')
            : undefined
        }
        onOpenFolder={onOpenFolder}
        livePreview={livePreview}
        livePreviewActive={running || livePreview?.active}
        livePreviewTestId="upscale-kitty-live-hud"
        emptyContent={
          <div style={{ textAlign: 'center', color: 'var(--text-2)', lineHeight: 1.9 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-1)' }}>支持 2D 图片与 3D 视频超分放大</div>
            <div>RelayVSR 2× / 4× 极速直出 4K · SeedVR2 3B / 7B 真实纹理精修 · 支持 3GB 低显存流式</div>
          </div>
        }
        footerBar={
          <div className="monitor-bar">
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {activeResult && !activeResult.isVideo && (
                <button
                  className="btn btn-xs btn-purple"
                  disabled={busy || running}
                  onClick={() =>
                    void onCreateShotFromUpscaledImage(
                      activeResult.outputPath,
                      activeResult.title,
                      activeResult.width,
                      activeResult.height
                    )
                  }
                >
                  🎬 以超分图新建 I2VA 镜头并切回制片 →
                </button>
              )}
            </div>
            <span style={{ color: 'var(--text-2)', fontSize: 11 }}>
              独立命令行进程运行 · 绝不驱逐 Tela Serve 常驻池
            </span>
          </div>
        }
      />

      {/* Right Column: Upscale History */}
      <aside className="panel" data-testid="upscale-history-panel">
        <div className="panel-header">
          <span className="panel-title">超分历史 ({history.length + upscaledGalleryAssets.length})</span>
        </div>
        <div className="panel-body">
          {history.length === 0 && upscaledGalleryAssets.length === 0 ? (
            <div style={{ color: 'var(--text-2)', textAlign: 'center', marginTop: 32, lineHeight: 1.7 }}>
              暂无超分记录<br />选择图片/视频并点击左下角开始放大
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {history.map((h) => (
                <div
                  key={h.id}
                  className={`asset-card ${activeOutputPath === h.outputPath ? 'active' : ''}`}
                  onClick={() => {
                    setActiveOutputPath(h.outputPath)
                    setCompareMode(true)
                  }}
                >
                  <div className="asset-thumb">
                    {h.isVideo ? (
                      <video src={buildMediaUrl(h.outputPath)} muted />
                    ) : (
                      <img src={buildMediaUrl(h.outputPath)} alt={h.title} />
                    )}
                    <span className="asset-badge">{h.width}×{h.height}</span>
                  </div>
                  <div className="asset-meta">
                    <div className="asset-name" title={h.title}>{h.title}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-1)' }}>
                      {h.wallSec.toFixed(2)}s{h.peakVram ? ` · ${h.peakVram}` : ''}
                    </div>
                  </div>
                </div>
              ))}
              {upscaledGalleryAssets
                .filter((a) => !history.some((h) => h.outputPath === a.filePath))
                .map((a) => (
                  <div
                    key={a.id}
                    className={`asset-card ${currentSource.path === a.filePath && !activeOutputPath ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedAssetId(a.id)
                      setSourceMode('asset')
                      setActiveOutputPath('')
                      setCompareMode(false)
                    }}
                  >
                    <div className="asset-thumb">
                      {isVideoPath(a.filePath) ? (
                        <video src={buildMediaUrl(a.filePath)} muted />
                      ) : (
                        <img src={buildMediaUrl(a.filePath)} alt={a.name} loading="lazy" />
                      )}
                      <span className="asset-badge">{a.width}×{a.height}</span>
                    </div>
                    <div className="asset-meta">
                      <div className="asset-name" title={a.name}>{a.name}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-1)' }}>
                        {a.tags.find((t) => t.startsWith('engine:'))?.slice(7) || 'upscaled'}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </aside>
    </main>
  )
}
