// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import {
  FX_PRESETS,
  FX_PRESET_MAP,
  NAMED_LAYOUT_PRESETS,
  type NamedLayoutId,
  type Wave2FxKind
} from '../../../../shared/wave2Catalog'
import type { AppLanguage } from '../../i18n'
import { getExtraTranslations } from '../../i18nExtra'
import { getWaveBTranslations } from '../../i18nWaveB'
import {
  clampTransformOffsets,
  hasClipFreeCropFreedom,
  makeUuid,
  normalizeMoveMode,
  type AxisMove,
  type Clip,
  type ClipBackgroundFill,
  type ClipFlexCrop,
  type ClipMask,
  type ClipTransform,
  type EnhanceConfig,
  type FxEffectItem,
  type FxPackageManifest,
  type StabilizeConfig
} from '../../types/project'
import { CurveEditor, type CurveHandle } from '../CurveEditor'
import { CollapsibleSection, ParamValueInput } from '../InspectorPrimitives'
import { hexToRgba, rgbaToHex } from '../InspectorTextSolid'
import {
  axisToNorm,
  effectSectionClipboard,
  normToAxis,
  normToZoom,
  resolveFxPackageFromMap,
  zoomToNorm,
  type CopyEffectSectionFn
} from './inspectorEffectsUtils'

export interface InspectorTransformFxSectionProps {
  clip: Clip
  language: AppLanguage
  clipboardVer: number
  clipPlayheadNorm: number | null
  fxPackageMap: Map<string, FxPackageManifest>
  onUpdateClipLive: (patch: Partial<Clip>) => void
  onCommit: () => void
  onCopySection: CopyEffectSectionFn
  onAddQuickKeyframe: (propKey: string, val: number) => void
  onToast?: (msg: string) => void
  onOpenGallery?: (tab: 'fx' | 'transitions' | 'looks' | 'layouts') => void
  onApplyNamedLayout?: (layoutId: NamedLayoutId) => void
  onRunAutoReframe?: () => void
  onRunObjectTrack?: () => void
  onApplyRoomJson?: (roomJson: string, toastMsg?: string) => void
}

export const InspectorTransformFxSection: React.FC<InspectorTransformFxSectionProps> = React.memo(({
  clip,
  language,
  clipboardVer: _clipboardVer,
  clipPlayheadNorm,
  fxPackageMap,
  onUpdateClipLive,
  onCommit,
  onCopySection,
  onAddQuickKeyframe,
  onToast,
  onOpenGallery,
  onApplyNamedLayout,
  onRunAutoReframe,
  onRunObjectTrack,
  onApplyRoomJson
}) => {
  const ex = getExtraTranslations(language)
  const wb = getWaveBTranslations(language)
  const zh = language === 'zh-CN'

  const [fxToAdd, setFxToAdd] = useState<Wave2FxKind>('glow')
  const [layoutToApply, setLayoutToApply] = useState<NamedLayoutId>('split_2h')
  const [stabilizeBusy, setStabilizeBusy] = useState(false)

  const mask: ClipMask | undefined = clip.mask
  const masks = clip.masks ?? []
  const stabilizeCfg: StabilizeConfig = clip.stabilize ?? {
    enabled: false,
    smoothness: 55,
    maxZoom: 1.18,
    method: 'similarity'
  }
  const enhanceCfg: EnhanceConfig = clip.enhance ?? {
    enabled: false,
    strength: 60,
    maxLongEdge: 2560,
    maxShortEdge: 1440,
    mode: 'auto'
  }
  const tf: ClipTransform = clip.transform ?? { scale: 1, x: 0, y: 0 }
  const fxStack: FxEffectItem[] = clip.fxStack ?? []
  const flexCrop: ClipFlexCrop = clip.flexCrop ?? { top: 0, bottom: 0, left: 0, right: 0, cornerRadius: 0 }
  const hasFreeCropFreedom = hasClipFreeCropFreedom({ mask, masks, flexCrop })
  const bgFill: ClipBackgroundFill = clip.backgroundFill ?? {
    mode: 'none',
    blurRadius: 24,
    dim: 0.35,
    color: { r: 0.06, g: 0.07, b: 0.1, a: 1 }
  }

  const updateStabilize = (patch: Partial<StabilizeConfig>, commitNow = false): void => {
    const next: StabilizeConfig = { ...stabilizeCfg, ...patch }
    onUpdateClipLive({ stabilize: next })
    if (commitNow) onCommit()
  }

  const updateEnhance = (patch: Partial<EnhanceConfig>, commitNow = false): void => {
    const next: EnhanceConfig = { ...enhanceCfg, ...patch }
    onUpdateClipLive({ enhance: next })
    if (commitNow) onCommit()
  }

  const handleRunStabilizeAnalyze = async (): Promise<void> => {
    if (!window.directCut?.callMcpTool || stabilizeBusy) return
    setStabilizeBusy(true)
    try {
      const res = await window.directCut.callMcpTool('enhance_and_stabilize', {
        clip_id: clip.id,
        action: 'stabilize_analyze',
        stabilize: {
          enabled: true,
          smoothness: stabilizeCfg.smoothness,
          max_zoom: stabilizeCfg.maxZoom,
          method: stabilizeCfg.method || 'similarity'
        }
      })
      if (res?.ok && res.updatedRoomJson && onApplyRoomJson) {
        onApplyRoomJson(
          res.updatedRoomJson,
          zh ? '防抖运动轨迹分析完成并已启用' : 'Stabilization trajectory analyzed & enabled'
        )
      } else if (res?.ok) {
        updateStabilize({ enabled: true }, true)
        onToast?.(zh ? '防抖已启用' : 'Stabilization enabled')
      } else {
        onToast?.(res?.error || (zh ? '防抖分析失败' : 'Stabilize analyze failed'))
      }
    } finally {
      setStabilizeBusy(false)
    }
  }

  const updateTransform = (patch: Partial<ClipTransform>): void => {
    const merged: ClipTransform = clampTransformOffsets({ ...tf, ...patch }, hasFreeCropFreedom)
    if (merged.rotation !== undefined && Math.abs(merged.rotation) < 1e-4) delete merged.rotation
    if (merged.scaleX !== undefined && Math.abs(merged.scaleX - 1) < 1e-4) delete merged.scaleX
    if (merged.scaleY !== undefined && Math.abs(merged.scaleY - 1) < 1e-4) delete merged.scaleY
    if (merged.flipH !== true) delete merged.flipH
    if (merged.flipV !== true) delete merged.flipV
    onUpdateClipLive({ transform: merged })
  }

  const zoom = tf.zoom
  const zoomFromVal = zoom?.from ?? 1.0
  const zoomScaleVal = tf.scale || 1.0
  const zoomHandles: CurveHandle[] = zoom
    ? [
        {
          id: 'p1',
          x: zoom.p1 / Math.max(0.05, clip.duration),
          y: normalizeMoveMode(zoom.mode) === 'out' ? zoomToNorm(zoomScaleVal) : zoomToNorm(zoomFromVal)
        },
        { id: 'p2', x: zoom.p2 / Math.max(0.05, clip.duration), y: zoomToNorm(zoomScaleVal) },
        { id: 'p3', x: zoom.p3 / Math.max(0.05, clip.duration), y: zoomToNorm(zoomScaleVal) },
        {
          id: 'p4',
          x: zoom.p4 / Math.max(0.05, clip.duration),
          y: normalizeMoveMode(zoom.mode) === 'in' ? zoomToNorm(zoomScaleVal) : zoomToNorm(zoomFromVal)
        }
      ]
    : []

  const buildAxisHandles = (axis: AxisMove | undefined, targetVal: number): CurveHandle[] => {
    if (!axis) return []
    const dur = Math.max(0.05, clip.duration)
    const mode = normalizeMoveMode(axis.mode)
    return [
      { id: 'p1', x: axis.p1 / dur, y: mode === 'out' ? axisToNorm(targetVal) : axisToNorm(axis.from) },
      { id: 'p2', x: axis.p2 / dur, y: axisToNorm(targetVal) },
      { id: 'p3', x: axis.p3 / dur, y: axisToNorm(targetVal) },
      { id: 'p4', x: axis.p4 / dur, y: mode === 'in' ? axisToNorm(targetVal) : axisToNorm(axis.from) }
    ]
  }

  const renderAxisGraph = (axisKey: 'xMove' | 'yMove', label: string, targetVal: number): React.ReactNode => {
    const axis = tf[axisKey]
    const activeMode = axis ? normalizeMoveMode(axis.mode) : 'off'
    return (
      <div className="axis-move-block">
        <div className="axis-move-head">
          <span className="axis-move-label">{label}</span>
          <div style={{ display: 'flex', gap: 3, flex: 1 }}>
            {(['off', 'in', 'inOut', 'out'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`tool-btn ${activeMode === m ? 'active' : ''}`}
                style={{ flex: 1, height: 19, fontSize: 10, padding: 0 }}
                onClick={() => {
                  if (m === 'off') {
                    updateTransform({ [axisKey]: undefined })
                  } else {
                    const d = Math.max(0.2, clip.duration)
                    const span = Math.min(d * 0.3, 1.5)
                    const nextAxis: AxisMove = {
                      mode: m,
                      from: axis?.from ?? (axisKey === 'xMove' ? -0.18 : 0.18),
                      p1: 0,
                      p2: m === 'out' ? 0 : span,
                      p3: m === 'in' ? d : Math.max(span, d - span),
                      p4: d,
                      smooth: axis?.smooth ?? true
                    }
                    updateTransform({ [axisKey]: nextAxis })
                  }
                  onCommit()
                }}
              >
                {m === 'inOut' ? 'In/Out' : m.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        {axis && (
          <>
            <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
              <span style={{ color: 'var(--text-dim)' }}>{ex.lblFrom}</span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.01}
                value={axis.from}
                onChange={(e) => updateTransform({ [axisKey]: { ...axis, from: Number(e.target.value) } })}
                onMouseUp={onCommit}
              />
              <ParamValueInput
                value={axis.from}
                min={-1}
                max={1}
                step={0.01}
                display={axis.from.toFixed(2)}
                language={language}
                onChange={(v) => updateTransform({ [axisKey]: { ...axis, from: v } })}
                onCommit={onCommit}
              />
            </div>
            <div className="inspector-subrow" style={{ marginBottom: 4 }}>
              <label className="inspector-check">
                <input
                  type="checkbox"
                  checked={axis.smooth}
                  onChange={(e) => {
                    updateTransform({ [axisKey]: { ...axis, smooth: e.target.checked } })
                    onCommit()
                  }}
                />
                <span>{ex.lblSmoothEase}</span>
              </label>
            </div>
            <CurveEditor
              height={76}
              handles={buildAxisHandles(axis, targetVal)}
              smooth={axis.smooth}
              baselineY={0.5}
              yLabels={['+1.00', '−1.00']}
              playheadNorm={clipPlayheadNorm}
              onChange={(id, nx, ny) => {
                const t = nx * clip.duration
                const val = normToAxis(ny)
                const mode = normalizeMoveMode(axis.mode)
                const next = { ...axis }
                const targetProp = axisKey === 'xMove' ? 'x' : 'y'
                const patch: Partial<ClipTransform> = {}
                if (id === 'p1') {
                  next.p1 = Math.min(t, next.p2)
                  if (mode === 'out') patch[targetProp] = val
                  else next.from = val
                } else if (id === 'p2') {
                  next.p2 = Math.max(next.p1, Math.min(t, next.p3))
                  patch[targetProp] = val
                } else if (id === 'p3') {
                  next.p3 = Math.max(next.p2, Math.min(t, next.p4))
                  patch[targetProp] = val
                } else if (id === 'p4') {
                  next.p4 = Math.max(next.p3, t)
                  if (mode === 'in') patch[targetProp] = val
                  else next.from = val
                }
                updateTransform({ ...patch, [axisKey]: next })
              }}
              onCommit={onCommit}
            />
          </>
        )}
      </div>
    )
  }

  const tfModified =
    Math.abs(tf.scale - 1) > 1e-3 ||
    Math.abs(tf.x) > 1e-3 ||
    Math.abs(tf.y) > 1e-3 ||
    Math.abs(tf.rotation ?? 0) > 1e-3 ||
    Math.abs((tf.scaleX ?? 1) - 1) > 1e-3 ||
    Math.abs((tf.scaleY ?? 1) - 1) > 1e-3 ||
    Boolean(tf.flipH || tf.flipV) ||
    Boolean(tf.zoom || tf.xMove || tf.yMove)

  const flexCropModified =
    flexCrop.top > 1e-3 ||
    flexCrop.bottom > 1e-3 ||
    flexCrop.left > 1e-3 ||
    flexCrop.right > 1e-3 ||
    (flexCrop.cornerRadius ?? 0) > 1e-3 ||
    bgFill.mode !== 'none'

  const addFxItem = (kind: Wave2FxKind): void => {
    const def = FX_PRESET_MAP[kind]
    const nextItem: FxEffectItem = {
      id: makeUuid(),
      kind,
      enabled: true,
      intensity: def?.defaultIntensity ?? 0.5,
      ...(def?.defaultParams ? { params: { ...def.defaultParams } } : {})
    }
    onUpdateClipLive({ fxStack: [...fxStack, nextItem] })
    onCommit()
  }

  const updateFxItem = (id: string, patch: Partial<FxEffectItem>, commitNow = false): void => {
    const next = fxStack.map((item) => (item.id === id ? { ...item, ...patch } : item))
    onUpdateClipLive({ fxStack: next })
    if (commitNow) onCommit()
  }

  const moveFxItem = (idx: number, dir: -1 | 1): void => {
    const targetIdx = idx + dir
    if (targetIdx < 0 || targetIdx >= fxStack.length) return
    const next = [...fxStack]
    const [picked] = next.splice(idx, 1)
    next.splice(targetIdx, 0, picked)
    onUpdateClipLive({ fxStack: next })
    onCommit()
  }

  const removeFxItem = (id: string): void => {
    const next = fxStack.filter((item) => item.id !== id)
    onUpdateClipLive({ fxStack: next.length > 0 ? next : undefined })
    onCommit()
  }

  const updateFlexCrop = (patch: Partial<ClipFlexCrop>): void => {
    const top = Math.max(0, Math.min(0.49, patch.top ?? flexCrop.top))
    const bottom = Math.max(0, Math.min(0.49, patch.bottom ?? flexCrop.bottom))
    const left = Math.max(0, Math.min(0.49, patch.left ?? flexCrop.left))
    const right = Math.max(0, Math.min(0.49, patch.right ?? flexCrop.right))
    const cornerRadius = Math.max(0, Math.min(0.5, patch.cornerRadius ?? flexCrop.cornerRadius ?? 0))
    if (top < 1e-4 && bottom < 1e-4 && left < 1e-4 && right < 1e-4 && cornerRadius < 1e-4) {
      onUpdateClipLive({ flexCrop: undefined })
      return
    }
    const merged: ClipFlexCrop = {
      top,
      bottom,
      left,
      right,
      ...(cornerRadius >= 1e-4 ? { cornerRadius } : {})
    }
    onUpdateClipLive({ flexCrop: merged })
  }

  const updateBgFill = (patch: Partial<ClipBackgroundFill>, commitNow = false): void => {
    const merged: ClipBackgroundFill = { ...bgFill, ...patch }
    if (merged.mode === 'none') {
      onUpdateClipLive({ backgroundFill: undefined })
    } else if (merged.mode === 'blur') {
      onUpdateClipLive({
        backgroundFill: {
          mode: 'blur',
          blurRadius: merged.blurRadius ?? 24,
          dim: merged.dim ?? 0.35
        }
      })
    } else {
      onUpdateClipLive({
        backgroundFill: {
          mode: 'solid',
          color: merged.color ?? { r: 0.06, g: 0.07, b: 0.1, a: 1 }
        }
      })
    }
    if (commitNow) onCommit()
  }

  return (
    <>
      {/* AI 2K Quality Enhance & Video Stabilization */}
      {(clip.kind === 'video' || clip.kind === 'image') && (
        <CollapsibleSection
          id="enhance"
          title={zh ? '画质增强 (2K 上限)' : 'Quality Enhance (2K)'}
          language={language}
          modified={enhanceCfg.enabled}
          defaultOpen={false}
          onResetSection={() => {
            onUpdateClipLive({ enhance: undefined })
            onCommit()
          }}
          headerRight={
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                data-testid="enhance-toggle"
                checked={enhanceCfg.enabled}
                onChange={(e) => updateEnhance({ enabled: e.target.checked }, true)}
              />
              {ex.lblOn}
            </label>
          }
        >
          <div data-testid="enhance-section">
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '增强强度' : 'Strength'}</span>
              <input
                type="range"
                data-testid="enhance-strength"
                min={0}
                max={100}
                step={1}
                value={enhanceCfg.strength}
                onChange={(e) => updateEnhance({ enabled: true, strength: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <span className="param-val mono">{Math.round(enhanceCfg.strength)}%</span>
            </div>
            <div className="param-row" style={{ gridTemplateColumns: '64px 1fr' }}>
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '分辨率上限' : 'Cap'}</span>
              <select
                className="search-box"
                style={{ margin: 0, height: 22, fontSize: 10.5 }}
                value={enhanceCfg.maxLongEdge ?? 2560}
                onChange={(e) => {
                  const edge = Number(e.target.value) || 2560
                  updateEnhance({
                    enabled: true,
                    maxLongEdge: edge,
                    maxShortEdge: edge <= 1920 ? 1080 : 1440
                  }, true)
                }}
              >
                <option value={2560}>2K (2560×1440)</option>
                <option value={1920}>1080p (1920×1080)</option>
              </select>
            </div>
          </div>
        </CollapsibleSection>
      )}

      {clip.kind === 'video' && (
        <CollapsibleSection
          id="stabilize"
          title={zh ? '视频防抖 (Stabilize)' : 'Video Stabilization'}
          language={language}
          modified={stabilizeCfg.enabled}
          defaultOpen={false}
          onResetSection={() => {
            onUpdateClipLive({ stabilize: undefined })
            onCommit()
          }}
          headerRight={
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                data-testid="stabilize-toggle"
                checked={stabilizeCfg.enabled}
                onChange={(e) => updateStabilize({ enabled: e.target.checked }, true)}
              />
              {ex.lblOn}
            </label>
          }
        >
          <div data-testid="stabilize-section">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <button
                type="button"
                data-testid="btn-stabilize-analyze"
                className="tool-btn active"
                style={{ flex: 1, height: 23, fontSize: 10.5, justifyContent: 'center' }}
                disabled={stabilizeBusy}
                onClick={() => void handleRunStabilizeAnalyze()}
              >
                {stabilizeBusy ? (zh ? '分析轨迹中…' : 'Analyzing…') : (zh ? '⚡ 一键分析防抖' : '⚡ Analyze Stabilize')}
              </button>
              <span className="mono" style={{ fontSize: 10, color: stabilizeCfg.cacheKey ? '#38d37b' : 'var(--text-faint)' }}>
                {stabilizeCfg.cacheKey ? (zh ? '已分析' : 'Ready') : (zh ? '实时' : 'Live')}
              </span>
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '平滑度' : 'Smooth'}</span>
              <input
                type="range"
                data-testid="stabilize-smoothness"
                min={0}
                max={100}
                step={1}
                value={stabilizeCfg.smoothness}
                onChange={(e) => updateStabilize({ enabled: true, smoothness: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <span className="param-val mono">{Math.round(stabilizeCfg.smoothness)}%</span>
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '最大缩放' : 'Max Zoom'}</span>
              <input
                type="range"
                data-testid="stabilize-max-zoom"
                min={1}
                max={1.5}
                step={0.01}
                value={stabilizeCfg.maxZoom}
                onChange={(e) => updateStabilize({ enabled: true, maxZoom: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <span className="param-val mono">{stabilizeCfg.maxZoom.toFixed(2)}×</span>
            </div>
          </div>
        </CollapsibleSection>
      )}

      {/* Transform + 76pt Zoom Curve + X/Y AxisMove Curves */}
      <CollapsibleSection
        id="transform"
        title={ex.secTransformZoom}
        language={language}
        modified={tfModified}
        onCopySection={() => onCopySection('transform', tf, ex.secTransformZoom)}
        onPasteSection={() => {
          if (!effectSectionClipboard.transform) return
          onUpdateClipLive({ transform: clampTransformOffsets(JSON.parse(JSON.stringify(effectSectionClipboard.transform)), hasFreeCropFreedom) })
          onCommit()
          onToast?.(zh ? `已粘贴 ${ex.secTransformZoom}` : `Pasted ${ex.secTransformZoom}`)
        }}
        canPasteSection={Boolean(effectSectionClipboard.transform)}
        onResetSection={() => {
          onUpdateClipLive({ transform: { scale: 1, x: 0, y: 0 } })
          onCommit()
        }}
      >
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblScale}</span>
          <input type="range" min={0.1} max={4} step={0.02} value={tf.scale} onChange={(e) => updateTransform({ scale: Number(e.target.value) })} onMouseUp={onCommit} />
          <ParamValueInput
            value={tf.scale}
            min={0.1}
            max={4}
            step={0.02}
            display={`${tf.scale.toFixed(2)}×`}
            language={language}
            onChange={(v) => updateTransform({ scale: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblPosX}</span>
          <input type="range" min={-1} max={1} step={0.01} value={tf.x} onChange={(e) => updateTransform({ x: Number(e.target.value) })} onMouseUp={onCommit} />
          <ParamValueInput
            value={tf.x}
            min={-1}
            max={1}
            step={0.01}
            display={tf.x.toFixed(2)}
            language={language}
            onChange={(v) => updateTransform({ x: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{ex.lblPosY}</span>
          <input type="range" min={-1} max={1} step={0.01} value={tf.y} onChange={(e) => updateTransform({ y: Number(e.target.value) })} onMouseUp={onCommit} />
          <ParamValueInput
            value={tf.y}
            min={-1}
            max={1}
            step={0.01}
            display={tf.y.toFixed(2)}
            language={language}
            onChange={(v) => updateTransform({ y: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{zh ? '旋转角度' : 'Rotation'}</span>
          <input
            type="range"
            min={-360}
            max={360}
            step={1}
            value={tf.rotation ?? 0}
            onChange={(e) => updateTransform({ rotation: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={Math.round(tf.rotation ?? 0)}
            min={-360}
            max={360}
            step={1}
            display={`${Math.round(tf.rotation ?? 0)}°`}
            language={language}
            onChange={(v) => updateTransform({ rotation: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{zh ? '水平缩放' : 'Scale X'}</span>
          <input
            type="range"
            min={0.1}
            max={4}
            step={0.02}
            value={tf.scaleX ?? 1}
            onChange={(e) => updateTransform({ scaleX: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={tf.scaleX ?? 1}
            min={0.1}
            max={4}
            step={0.02}
            display={`${(tf.scaleX ?? 1).toFixed(2)}×`}
            language={language}
            onChange={(v) => updateTransform({ scaleX: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{zh ? '垂直缩放' : 'Scale Y'}</span>
          <input
            type="range"
            min={0.1}
            max={4}
            step={0.02}
            value={tf.scaleY ?? 1}
            onChange={(e) => updateTransform({ scaleY: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <ParamValueInput
            value={tf.scaleY ?? 1}
            min={0.1}
            max={4}
            step={0.02}
            display={`${(tf.scaleY ?? 1).toFixed(2)}×`}
            language={language}
            onChange={(v) => updateTransform({ scaleY: v })}
            onCommit={onCommit}
          />
        </div>
        <div className="param-row" style={{ gridTemplateColumns: '68px 1fr 1fr', gap: 4 }}>
          <span style={{ color: 'var(--text-dim)' }}>{wb.lblFlip}</span>
          <button
            type="button"
            className={`tool-btn ${tf.flipH ? 'active' : ''}`}
            data-testid="btn-flip-h"
            style={{ height: 22, fontSize: 10.5, justifyContent: 'center' }}
            onClick={() => {
              updateTransform({ flipH: tf.flipH ? undefined : true })
              onCommit()
            }}
          >
            ⇄ {wb.btnFlipH}
          </button>
          <button
            type="button"
            className={`tool-btn ${tf.flipV ? 'active' : ''}`}
            data-testid="btn-flip-v"
            style={{ height: 22, fontSize: 10.5, justifyContent: 'center' }}
            onClick={() => {
              updateTransform({ flipV: tf.flipV ? undefined : true })
              onCommit()
            }}
          >
            ⇅ {wb.btnFlipV}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 3, margin: '6px 0' }}>
          {(['off', 'in', 'inOut', 'out'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`tool-btn ${(zoom ? normalizeMoveMode(zoom.mode) : 'off') === m ? 'active' : ''}`}
              style={{ flex: 1, height: 20, fontSize: 10, padding: 0 }}
              onClick={() => {
                if (m === 'off') {
                  updateTransform({ zoom: undefined })
                } else {
                  const d = Math.max(0.2, clip.duration)
                  const span = Math.min(d * 0.3, 1.5)
                  updateTransform({
                    scale: tf.scale <= 1.01 ? 1.35 : tf.scale,
                    zoom: {
                      mode: m,
                      from: 1.0,
                      p1: 0,
                      p2: m === 'out' ? 0 : span,
                      p3: m === 'in' ? d : Math.max(span, d - span),
                      p4: d,
                      smooth: true
                    }
                  })
                }
                onCommit()
              }}
            >
              {m === 'inOut' ? 'In/Out' : m.toUpperCase()}
            </button>
          ))}
        </div>
        {zoom && (
          <>
            <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
              <span style={{ color: 'var(--text-dim)' }}>{ex.lblFrom}</span>
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.02}
                value={zoom.from ?? 1.0}
                onChange={(e) => updateTransform({ zoom: { ...zoom, from: Number(e.target.value) } })}
                onMouseUp={onCommit}
              />
              <ParamValueInput
                value={zoom.from ?? 1.0}
                min={0.5}
                max={2.5}
                step={0.02}
                display={`${(zoom.from ?? 1.0).toFixed(2)}×`}
                language={language}
                onChange={(v) => updateTransform({ zoom: { ...zoom, from: v } })}
                onCommit={onCommit}
              />
            </div>
            <div className="inspector-subrow" style={{ marginBottom: 4 }}>
              <label className="inspector-check">
                <input
                  type="checkbox"
                  checked={zoom.smooth}
                  onChange={(e) => {
                    updateTransform({ zoom: { ...zoom, smooth: e.target.checked } })
                    onCommit()
                  }}
                />
                <span>{ex.lblSmoothEase}</span>
              </label>
            </div>
            <CurveEditor
              height={76}
              handles={zoomHandles}
              smooth={zoom.smooth}
              baselineY={zoomToNorm(1.0)}
              yLabels={['4.0×', '0.5×']}
              playheadNorm={clipPlayheadNorm}
              onChange={(id, nx, ny) => {
                const t = nx * clip.duration
                const scVal = normToZoom(ny)
                const mode = normalizeMoveMode(zoom.mode)
                const next = { ...zoom }
                let nextScale: number | undefined
                if (id === 'p1') {
                  next.p1 = Math.min(t, next.p2)
                  if (mode === 'out') nextScale = scVal
                  else next.from = Math.max(0.5, Math.min(2.5, scVal))
                } else if (id === 'p2') {
                  next.p2 = Math.max(next.p1, Math.min(t, next.p3))
                  nextScale = scVal
                } else if (id === 'p3') {
                  next.p3 = Math.max(next.p2, Math.min(t, next.p4))
                  nextScale = scVal
                } else if (id === 'p4') {
                  next.p4 = Math.max(next.p3, t)
                  if (mode === 'in') nextScale = scVal
                  else next.from = Math.max(0.5, Math.min(2.5, scVal))
                }
                updateTransform(nextScale !== undefined ? { scale: nextScale, zoom: next } : { zoom: next })
              }}
              onCommit={onCommit}
            />
          </>
        )}

        {/* X / Y AxisMove Motion Curves */}
        <div className="axis-move-section">
          <div className="axis-move-title">{wb.secAxisMove}</div>
          {renderAxisGraph('xMove', wb.lblAxisX, tf.x)}
          {renderAxisGraph('yMove', wb.lblAxisY, tf.y)}
        </div>
      </CollapsibleSection>

      {/* Wave 2: WGSL FX Stack (44 Clean-Room Shaders + Declarative FX Packages) */}
      <CollapsibleSection
        id="fx-stack"
        title={zh ? `WGSL 特效栈 (${fxStack.length})` : `WGSL FX Stack (${fxStack.length})`}
        language={language}
        modified={fxStack.some((f) => f.enabled !== false)}
        defaultOpen={fxStack.length > 0}
        autoExpandWhen={fxStack.length > 0}
        onResetSection={() => {
          onUpdateClipLive({ fxStack: undefined })
          onCommit()
        }}
        headerRight={
          onOpenGallery ? (
            <button
              type="button"
              className="tool-btn"
              style={{ height: 18, fontSize: 10, padding: '0 6px' }}
              onClick={() => onOpenGallery('fx')}
            >
              {zh ? '画廊 18' : 'Gallery 18'}
            </button>
          ) : undefined
        }
      >
        <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
          <select
            className="search-box"
            style={{ margin: 0, height: 22, fontSize: 10.5, flex: 1, padding: '0 5px' }}
            value={fxToAdd}
            onChange={(e) => setFxToAdd(e.target.value as Wave2FxKind)}
          >
            {FX_PRESETS.map((fx) => (
              <option key={fx.id} value={fx.id}>
                {zh ? `${fx.nameZh} (${fx.id})` : fx.nameEn}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="tool-btn active"
            style={{ height: 22, fontSize: 10.5, padding: '0 8px' }}
            onClick={() => addFxItem(fxToAdd)}
          >
            + {zh ? '添加' : 'Add'}
          </button>
        </div>
        {fxStack.length === 0 ? (
          <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
            {zh ? '未添加特效，可从上方选择或打开可视化画廊预览。' : 'No active FX. Pick above or open the Visual Gallery.'}
          </div>
        ) : (
          <div className="fx-stack-list" data-testid="fx-stack-list">
            {fxStack.map((item, idx) => {
              const meta = FX_PRESET_MAP[item.kind]
              const pkgManifest = resolveFxPackageFromMap(fxPackageMap, item.kind)
              const enabled = item.enabled !== false
              const intensity = item.intensity ?? (pkgManifest ? 1.0 : meta?.defaultIntensity ?? 0.5)
              const displayTitle = pkgManifest
                ? zh
                  ? pkgManifest.nameZh || pkgManifest.name
                  : pkgManifest.name
                : meta
                  ? zh
                    ? meta.nameZh
                    : meta.nameEn
                  : item.kind
              return (
                <div key={item.id} className={`fx-stack-row${enabled ? '' : ' muted'}`}>
                  <div className="fx-stack-row-head">
                    <label className="inspector-check" style={{ gap: 5, flex: 1, minWidth: 0 }}>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => updateFxItem(item.id, { enabled: e.target.checked }, true)}
                      />
                      <span
                        style={{
                          fontWeight: 500,
                          fontSize: 11,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                        title={item.kind}
                      >
                        {displayTitle}
                      </span>
                      {pkgManifest && (
                        <span
                          className={`fx-pkg-kind-badge mono ${pkgManifest.kind === 'audio' ? 'is-audio' : 'is-wgsl'}`}
                        >
                          {pkgManifest.kind === 'audio' ? 'AUDIO' : 'WGSL'}
                        </span>
                      )}
                    </label>
                    <div style={{ display: 'flex', gap: 2 }}>
                      <button
                        type="button"
                        className="tool-btn"
                        style={{ height: 17, fontSize: 9.5, padding: '0 4px' }}
                        disabled={idx === 0}
                        onClick={() => moveFxItem(idx, -1)}
                        title={zh ? '上移' : 'Move up'}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="tool-btn"
                        style={{ height: 17, fontSize: 9.5, padding: '0 4px' }}
                        disabled={idx === fxStack.length - 1}
                        onClick={() => moveFxItem(idx, 1)}
                        title={zh ? '下移' : 'Move down'}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="tool-btn"
                        style={{ height: 17, fontSize: 10, padding: '0 4px', color: '#ff6b5b' }}
                        onClick={() => removeFxItem(item.id)}
                        title={zh ? '移除特效' : 'Remove FX'}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  <div className="param-row" style={{ marginTop: 2, gridTemplateColumns: '56px 1fr 40px 24px' }}>
                    <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>{zh ? '强度' : 'Intensity'}</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={intensity}
                      onChange={(e) => updateFxItem(item.id, { intensity: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <span className="param-val mono">{Math.round(intensity * 100)}%</span>
                    <button
                      type="button"
                      className="tool-btn"
                      data-testid={`fx-kf-${item.id}`}
                      style={{ height: 18, fontSize: 9.5, padding: 0, justifyContent: 'center' }}
                      title={zh ? '为该特效强度打关键帧' : 'Keyframe FX intensity'}
                      onClick={() => onAddQuickKeyframe(`fx:${item.id}.intensity`, intensity)}
                    >
                      ◆
                    </button>
                  </div>
                  {pkgManifest && pkgManifest.params.length > 0 && (
                    <div className="fx-pkg-dynamic-params" data-testid={`fx-pkg-params-${pkgManifest.id}`}>
                      {pkgManifest.params.map((param) => {
                        const curVal =
                          typeof item.params?.[param.id] === 'number' && Number.isFinite(item.params[param.id])
                            ? item.params[param.id]
                            : param.defaultValue
                        const pLabel = zh ? param.labelZh || param.label : param.label
                        if (param.type === 'bool') {
                          return (
                            <label key={param.id} className="inspector-check" style={{ fontSize: 10.5, marginTop: 2 }}>
                              <input
                                type="checkbox"
                                data-testid={`fx-pkg-param-${pkgManifest.id}-${param.id}`}
                                checked={curVal >= 0.5}
                                onChange={(e) =>
                                  updateFxItem(
                                    item.id,
                                    { params: { ...(item.params ?? {}), [param.id]: e.target.checked ? 1 : 0 } },
                                    true
                                  )
                                }
                              />
                              <span>{pLabel}</span>
                            </label>
                          )
                        }
                        const decimals = param.step >= 1 ? 0 : param.step >= 0.1 ? 1 : 2
                        return (
                          <div key={param.id} className="param-row" style={{ gridTemplateColumns: '64px 1fr 44px' }}>
                            <span
                              style={{
                                color: 'var(--text-dim)',
                                fontSize: 10,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}
                              title={pLabel}
                            >
                              {pLabel}
                            </span>
                            <input
                              type="range"
                              data-testid={`fx-pkg-param-${pkgManifest.id}-${param.id}`}
                              min={param.minValue}
                              max={param.maxValue}
                              step={param.step > 0 ? param.step : 0.01}
                              value={curVal}
                              onChange={(e) =>
                                updateFxItem(item.id, {
                                  params: { ...(item.params ?? {}), [param.id]: Number(e.target.value) }
                                })
                              }
                              onMouseUp={onCommit}
                            />
                            <span className="param-val mono" style={{ fontSize: 10 }}>
                              {curVal.toFixed(decimals)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </CollapsibleSection>

      {/* Wave 2: FlexCrop, Background Fill, Named Layouts & Reframe/Track */}
      <CollapsibleSection
        id="flex-crop-fill"
        title={zh ? '四边裁切 · 背景填充 · 智能构图' : 'FlexCrop · Fill · Reframe'}
        language={language}
        modified={flexCropModified}
        defaultOpen={false}
        onResetSection={() => {
          onUpdateClipLive({ flexCrop: undefined, backgroundFill: undefined })
          onCommit()
        }}
      >
        {(
          [
            ['top', zh ? '上裁切' : 'Top'],
            ['bottom', zh ? '下裁切' : 'Bottom'],
            ['left', zh ? '左裁切' : 'Left'],
            ['right', zh ? '右裁切' : 'Right']
          ] as const
        ).map(([edge, label]) => (
          <div key={edge} className="param-row">
            <span style={{ color: 'var(--text-dim)' }}>{label}</span>
            <input
              type="range"
              min={0}
              max={0.49}
              step={0.01}
              value={flexCrop[edge]}
              onChange={(e) => updateFlexCrop({ [edge]: Number(e.target.value) })}
              onMouseUp={onCommit}
            />
            <span className="param-val mono">{Math.round(flexCrop[edge] * 100)}%</span>
          </div>
        ))}
        <div className="param-row">
          <span style={{ color: 'var(--text-dim)' }}>{zh ? '圆角半径' : 'Corner R'}</span>
          <input
            type="range"
            min={0}
            max={0.5}
            step={0.01}
            value={Math.max(0, Math.min(0.5, flexCrop.cornerRadius ?? 0))}
            onChange={(e) => updateFlexCrop({ cornerRadius: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <span className="param-val mono">{Math.round(Math.max(0, Math.min(0.5, flexCrop.cornerRadius ?? 0)) * 100)}%</span>
        </div>

        <div className="param-row" style={{ gridTemplateColumns: '64px 1fr', marginTop: 6 }}>
          <span style={{ color: 'var(--text-dim)' }}>{zh ? '背景填充' : 'BG Fill'}</span>
          <select
            className="search-box"
            style={{ margin: 0, height: 22, fontSize: 10.5, padding: '0 5px' }}
            value={bgFill.mode}
            onChange={(e) =>
              updateBgFill({ mode: e.target.value as ClipBackgroundFill['mode'] }, true)
            }
          >
            <option value="none">{zh ? '无填充 (黑边)' : 'None (Black)'}</option>
            <option value="blur">{zh ? '高斯模糊背景' : 'Gaussian Blur Fill'}</option>
            <option value="solid">{zh ? '纯色背景' : 'Solid Color Fill'}</option>
          </select>
        </div>
        {bgFill.mode === 'blur' && (
          <>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '模糊半径' : 'Blur R'}</span>
              <input
                type="range"
                min={2}
                max={64}
                step={1}
                value={bgFill.blurRadius ?? 24}
                onChange={(e) => updateBgFill({ blurRadius: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <span className="param-val mono">{Math.round(bgFill.blurRadius ?? 24)}px</span>
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '压暗程度' : 'Dim'}</span>
              <input
                type="range"
                min={0}
                max={0.9}
                step={0.02}
                value={bgFill.dim ?? 0.35}
                onChange={(e) => updateBgFill({ dim: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <span className="param-val mono">{Math.round((bgFill.dim ?? 0.35) * 100)}%</span>
            </div>
          </>
        )}
        {bgFill.mode === 'solid' && (
          <div className="param-row" style={{ gridTemplateColumns: '64px 32px 1fr' }}>
            <span style={{ color: 'var(--text-dim)' }}>{zh ? '填充色' : 'Fill Color'}</span>
            <input
              type="color"
              className="color-picker-input"
              value={rgbaToHex(bgFill.color ?? { r: 0.06, g: 0.07, b: 0.1, a: 1 })}
              onChange={(e) => updateBgFill({ color: hexToRgba(e.target.value, 1) })}
              onBlur={onCommit}
            />
            <span className="param-val mono">
              {rgbaToHex(bgFill.color ?? { r: 0.06, g: 0.07, b: 0.1, a: 1 }).toUpperCase()}
            </span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
          <select
            className="search-box"
            style={{ margin: 0, height: 22, fontSize: 10.5, flex: 1, padding: '0 4px' }}
            value={layoutToApply}
            onChange={(e) => setLayoutToApply(e.target.value as NamedLayoutId)}
          >
            {NAMED_LAYOUT_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {zh ? l.nameZh : l.nameEn}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="tool-btn"
            style={{ height: 22, fontSize: 10, padding: '0 6px' }}
            onClick={() => onApplyNamedLayout?.(layoutToApply)}
          >
            {zh ? '套用布局' : 'Layout'}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
          {onRunAutoReframe && (
            <button
              type="button"
              className="tool-btn"
              style={{ flex: 1, height: 22, fontSize: 10, justifyContent: 'center' }}
              onClick={onRunAutoReframe}
            >
              {zh ? '自动竖屏构图' : 'Auto-Reframe'}
            </button>
          )}
          {onRunObjectTrack && (
            <button
              type="button"
              className="tool-btn"
              style={{ flex: 1, height: 22, fontSize: 10, justifyContent: 'center' }}
              onClick={onRunObjectTrack}
            >
              {zh ? 'NCC 目标追踪' : 'Track Object'}
            </button>
          )}
        </div>
      </CollapsibleSection>
    </>
  )
})
InspectorTransformFxSection.displayName = 'InspectorTransformFxSection'
