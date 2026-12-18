// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import {
  BUILTIN_LOOK_NAMES,
  FX_PRESETS,
  FX_PRESET_MAP,
  MASK_BLEND_MODE_DEFS,
  MASK_SHAPE_DEFS,
  NAMED_LAYOUT_PRESETS,
  SPEED_RAMP_PRESETS,
  VOICE_FX_PRESETS,
  type NamedLayoutId,
  type Wave2FxKind
} from '../../../shared/wave2Catalog'
import { getTranslations, type AppLanguage } from '../i18n'
import { getExtraTranslations } from '../i18nExtra'
import { getWaveBTranslations } from '../i18nWaveB'
import {
  buildSpeedRampFromPreset,
  clampTransformOffsets,
  hasClipFreeCropFreedom,
  clipSourceLength,
  makeUuid,
  normalizeMoveMode,
  type AxisMove,
  type ChromaKey,
  type Clip,
  type ClipBackgroundFill,
  type ClipFlexCrop,
  type ClipMask,
  type ClipMaskItem,
  type ClipTransform,
  type ColorGrade,
  type DropShadow,
  type EnhanceConfig,
  type FxEffectItem,
  type FxPackageManifest,
  type HueSaturation,
  type InteractiveMatteConfig,
  type InteractiveMatteEngine,
  type InteractiveMattePointTrack,
  type LevelsAdjust,
  type MaskBlendMode,
  type MaskShape,
  type PortraitMatte,
  type ScopeMode,
  type SpeedCurvePoint,
  type SpeedRamp,
  type StabilizeConfig,
  type StemEngineKind,
  type VoiceFxConfig,
  type VoiceIsolation
} from '../types/project'
import { CurveEditor, type CurveHandle } from './CurveEditor'
import { CollapsibleSection, ParamValueInput } from './InspectorPrimitives'
import { hexToRgba, rgbaToHex } from './InspectorTextSolid'
import { KeyframeEditor } from './KeyframeEditor'
import { VideoScopesPanel } from './VideoScopesPanel'

const BUILTIN_LOOKS: readonly string[] = BUILTIN_LOOK_NAMES

const HUE_RANGES = [
  { id: 'master', label: 'All' },
  { id: 'reds', label: 'R' },
  { id: 'yellows', label: 'Y' },
  { id: 'greens', label: 'G' },
  { id: 'cyans', label: 'C' },
  { id: 'blues', label: 'B' },
  { id: 'magentas', label: 'M' }
]

// 0.1x (10%) .. 50x (5000%) 对数滑杆映射
const SPEED_MIN = 0.1
const SPEED_MAX = 50
const SPEED_LOG_SPAN = Math.log(SPEED_MAX / SPEED_MIN)

function speedToLogSlider(speed: number): number {
  const clamped = Math.max(SPEED_MIN, Math.min(SPEED_MAX, speed))
  return Math.log(clamped / SPEED_MIN) / SPEED_LOG_SPAN
}

function logSliderToSpeed(t: number): number {
  const raw = SPEED_MIN * Math.exp(Math.max(0, Math.min(1, t)) * SPEED_LOG_SPAN)
  if (raw < 2) return Math.round(raw * 20) / 20
  if (raw < 10) return Math.round(raw * 10) / 10
  return Math.round(raw * 2) / 2
}

// Module-level per-section clipboard so copied effects persist across clip selection changes
const effectSectionClipboard: {
  look?: { look?: string; lookIntensity: number }
  levels?: LevelsAdjust
  hueSaturation?: HueSaturation
  greenScreen?: ChromaKey
  portraitMatte?: PortraitMatte
  interactiveMatte?: InteractiveMatteConfig
  mask?: ClipMask
  dropShadow?: DropShadow
  transform?: ClipTransform
  speed?: { speed: number; ramp?: SpeedRamp; preservePitch?: boolean }
  voiceIsolation?: VoiceIsolation
} = {}

interface InspectorEffectsProps {
  clip: Clip
  grade: ColorGrade
  language: AppLanguage
  scopeMode: ScopeMode
  playheadRef?: React.MutableRefObject<number>
  onScopeModeChange: (mode: ScopeMode) => void
  onUpdateGrade: (patch: Partial<ColorGrade>) => void
  onUpdateClipLive: (patch: Partial<Clip>) => void
  onRetimeClips?: (patch: { speed?: number; ramp?: SpeedRamp | undefined; preservePitch?: boolean }, live?: boolean) => void
  onCommit: () => void
  onToast?: (msg: string) => void
  onOpenGallery?: (tab: 'fx' | 'transitions' | 'looks' | 'layouts') => void
  onApplyNamedLayout?: (layoutId: NamedLayoutId) => void
  onRunAutoReframe?: () => void
  onRunObjectTrack?: () => void
  onApplyRoomJson?: (roomJson: string, toastMsg?: string) => void
  interactiveMattePickMode?: boolean
  interactiveMattePositive?: boolean
  onToggleInteractiveMattePickMode?: (next?: boolean) => void
  onInteractiveMattePositiveChange?: (positive: boolean) => void
  fxPackages?: FxPackageManifest[]
  sectionGroup?: 'all' | 'video' | 'audio' | 'speed' | 'adjust'
}

export const InspectorEffects: React.FC<InspectorEffectsProps> = React.memo(({
  clip,
  grade,
  language,
  scopeMode,
  playheadRef,
  onScopeModeChange,
  onUpdateGrade,
  onUpdateClipLive,
  onRetimeClips,
  onCommit,
  onToast,
  onOpenGallery,
  onApplyNamedLayout,
  onRunAutoReframe,
  onRunObjectTrack,
  onApplyRoomJson,
  interactiveMattePickMode = false,
  interactiveMattePositive = true,
  onToggleInteractiveMattePickMode,
  onInteractiveMattePositiveChange,
  fxPackages = [],
  sectionGroup = 'all'
}) => {
  const tr = getTranslations(language)
  const ex = getExtraTranslations(language)
  const wb = getWaveBTranslations(language)
  const zh = language === 'zh-CN'
  const [hueRange, setHueRange] = useState<string>('master')
  const [fxToAdd, setFxToAdd] = useState<Wave2FxKind>('glow')
  const [layoutToApply, setLayoutToApply] = useState<NamedLayoutId>('split_2h')
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null)
  const [newMaskShape, setNewMaskShape] = useState<MaskShape>('rectangle')
  const [selectedKfProp, setSelectedKfProp] = useState<string>('scale')
  const [selectedRampIdx, setSelectedRampIdx] = useState<number | null>(null)
  const [stabilizeBusy, setStabilizeBusy] = useState(false)
  const [stemsBusy, setStemsBusy] = useState(false)
  const [matteTrackBusy, setMatteTrackBusy] = useState(false)
  const [, setClipVer] = useState(0)
  const [enhanceProg, setEnhanceProg] = useState<{ active: boolean; progress: number; stage?: string } | null>(null)
  const isVisual = clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'solid'
  const hasAudio = clip.kind === 'video' || clip.kind === 'audio'

  const isLegacyFaded = grade.look === 'Faded'
  const isCustomCube = Boolean(grade.look && !BUILTIN_LOOKS.includes(grade.look) && !isLegacyFaded)
  const levels: LevelsAdjust = clip.levels ?? { on: false, black: 0, white: 255, midtones: 1.0, midtonesGamma: true }
  const hueSat: HueSaturation = clip.hueSaturation ?? { on: false, shifts: {} }
  const activeShift = hueSat.shifts[hueRange] ?? { hue: 0, saturation: 0, lightness: 0 }
  const ja = language === 'ja'
  const ko = language === 'ko'
  const chroma: ChromaKey = clip.greenScreen ?? { on: false, blue: false, threshold: 40, feather: 10 }
  const portraitMatte: PortraitMatte = clip.portraitMatte ?? {
    on: false,
    mode: 'cutout',
    threshold: 50,
    feather: 15,
    erode: 0
  }
  const interactiveMatte: InteractiveMatteConfig = clip.interactiveMatte ?? {
    enabled: false,
    points: [],
    feather: 8,
    erode: 0,
    invert: false,
    engine: 'auto'
  }
  const fxPackageMap = useMemo(() => {
    const map = new Map<string, FxPackageManifest>()
    for (const pkg of fxPackages) {
      if (pkg?.id) map.set(pkg.id, pkg)
    }
    return map
  }, [fxPackages])
  const resolveFxPackage = (kind: string): FxPackageManifest | undefined => {
    const clean = kind.startsWith('pkg:') ? kind.slice(4) : kind
    return fxPackageMap.get(clean)
  }
  const mask: ClipMask = clip.mask ?? {
    on: false,
    x: 0.5,
    y: 0.5,
    width: 0.65,
    height: 0.65,
    feather: 12,
    corners: 16,
    shadow: 20,
    rotation: 0,
    keepOutside: false
  }
  const masks: ClipMaskItem[] = clip.masks ?? []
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
  const dropShadow: DropShadow = {
    on: clip.dropShadow?.on ?? false,
    color: clip.dropShadow?.color ?? { r: 0, g: 0, b: 0, a: 1 },
    opacity: clip.dropShadow?.opacity ?? 0.65,
    blur: clip.dropShadow?.blur ?? 20,
    offsetX: clip.dropShadow?.offsetX ?? 0,
    offsetY: clip.dropShadow?.offsetY ?? (clip.dropShadow?.distance ?? 8)
  }
  const tf: ClipTransform = clip.transform ?? { scale: 1, x: 0, y: 0 }
  const voiceIso: VoiceIsolation = clip.voiceIsolation ?? {
    on: false,
    amount: 85,
    vocalGain: 100,
    backgroundGain: 15,
    sepMode: 'custom'
  }
  const voiceFx: VoiceFxConfig = clip.voiceFx ?? {
    enabled: false,
    preset: 'none',
    intensity: 80,
    pitchSemitones: 0,
    oneClickClean: false
  }
  const fxStack: FxEffectItem[] = clip.fxStack ?? []
  const flexCrop: ClipFlexCrop = clip.flexCrop ?? { top: 0, bottom: 0, left: 0, right: 0, cornerRadius: 0 }
  const hasFreeCropFreedom = hasClipFreeCropFreedom({ mask, masks, flexCrop })
  const bgFill: ClipBackgroundFill = clip.backgroundFill ?? {
    mode: 'none',
    blurRadius: 24,
    dim: 0.35,
    color: { r: 0.06, g: 0.07, b: 0.1, a: 1 }
  }

  // Poll Voice Isolation enhancement progress when enabled on this clip
  useEffect(() => {
    if (!voiceIso.on || !window.directCut?.getEnhanceProgress) {
      setEnhanceProg(null)
      return
    }
    let alive = true
    const poll = async (): Promise<void> => {
      try {
        const res = await window.directCut?.getEnhanceProgress?.(clip.assetID)
        if (!alive || !res) return
        const item = clip.assetID ? res.items?.[clip.assetID] : undefined
        const active = Boolean(item?.active ?? res.active)
        const progress = typeof item?.progress === 'number' ? item.progress : res.progress
        const stage = item?.stage ?? res.stage
        setEnhanceProg(active ? { active, progress: Math.max(0, Math.min(1, progress)), stage } : null)
      } catch {
        // ignore
      }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), 450)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [voiceIso.on, clip.assetID])

  const copySection = <K extends keyof typeof effectSectionClipboard>(
    key: K,
    value: (typeof effectSectionClipboard)[K],
    label: string
  ): void => {
    effectSectionClipboard[key] = JSON.parse(JSON.stringify(value))
    setClipVer((v) => v + 1)
    onToast?.(language === 'zh-CN' ? `已复制 ${label}` : `Copied ${label}`)
  }

  const updateHueShift = (patch: Partial<{ hue: number; saturation: number; lightness: number }>): void => {
    const nextShift = { ...activeShift, ...patch }
    const nextShifts = { ...hueSat.shifts, [hueRange]: nextShift }
    onUpdateClipLive({ hueSaturation: { on: true, shifts: nextShifts } })
  }

  const updateLevels = (patch: Partial<LevelsAdjust>): void => {
    const next: LevelsAdjust = { ...levels, ...patch, midtonesGamma: true }
    if (next.white <= next.black) next.white = Math.min(255, next.black + 1)
    onUpdateClipLive({ levels: next })
  }

  const updateMask = (patch: Partial<ClipMask>): void => {
    onUpdateClipLive({ mask: { ...mask, ...patch } })
  }

  const activeMaskItem: ClipMaskItem | undefined =
    masks.find((m) => m.id === selectedMaskId) ?? masks[0]

  const addMaskItem = (shape: MaskShape = newMaskShape): void => {
    const item: ClipMaskItem = {
      id: makeUuid(),
      enabled: true,
      shape,
      mode: 'add',
      x: 0.5,
      y: 0.5,
      width: shape === 'linear' ? 1.0 : 0.6,
      height: shape === 'mirror' ? 1.0 : 0.6,
      rotation: 0,
      feather: 12,
      corners: shape === 'rectangle' ? 16 : 0,
      erode: 0,
      keepOutside: false,
      shadow: 0
    }
    const baseList =
      masks.length === 0 && mask.on
        ? [
            {
              id: makeUuid(),
              enabled: true,
              shape: 'rectangle' as MaskShape,
              mode: 'add' as MaskBlendMode,
              x: mask.x,
              y: mask.y,
              width: mask.width,
              height: mask.height,
              rotation: mask.rotation ?? 0,
              feather: mask.feather,
              corners: mask.corners,
              erode: 0,
              keepOutside: mask.keepOutside,
              shadow: mask.shadow
            },
            item
          ]
        : [...masks, item]
    onUpdateClipLive({ masks: baseList })
    setSelectedMaskId(item.id)
    onCommit()
  }

  const updateMaskItem = (id: string, patch: Partial<ClipMaskItem>, commitNow = false): void => {
    const next = masks.map((m) => (m.id === id ? { ...m, ...patch } : m))
    onUpdateClipLive({ masks: next })
    if (commitNow) onCommit()
  }

  const moveMaskItem = (idx: number, dir: -1 | 1): void => {
    const targetIdx = idx + dir
    if (targetIdx < 0 || targetIdx >= masks.length) return
    const next = [...masks]
    const [picked] = next.splice(idx, 1)
    next.splice(targetIdx, 0, picked)
    onUpdateClipLive({ masks: next })
    onCommit()
  }

  const removeMaskItem = (id: string): void => {
    const next = masks.filter((m) => m.id !== id)
    onUpdateClipLive({ masks: next.length > 0 ? next : undefined })
    if (selectedMaskId === id) setSelectedMaskId(next[0]?.id ?? null)
    onCommit()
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

  const updateVoiceFx = (patch: Partial<VoiceFxConfig>, commitNow = false): void => {
    const next: VoiceFxConfig = { ...voiceFx, ...patch }
    onUpdateClipLive({ voiceFx: next })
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

  const handleExportStems = async (): Promise<void> => {
    if (!window.directCut?.callMcpTool || stemsBusy) return
    setStemsBusy(true)
    try {
      const stemEngine: StemEngineKind = voiceIso.stemEngine ?? 'auto'
      const res = await window.directCut.callMcpTool('separate_vocals', {
        action: 'export_stems',
        clip_id: clip.id,
        stem_engine: stemEngine,
        import_to_timeline: true
      })
      const backendUsed = String(res?.data?.backend_used ?? res?.data?.engine ?? '').trim()
      const engineSuffix = backendUsed ? ` (${backendUsed})` : ''
      if (res?.ok && res.updatedRoomJson && onApplyRoomJson) {
        onApplyRoomJson(
          res.updatedRoomJson,
          zh
            ? `已导出人声/伴奏双轨并自动落入时间线${engineSuffix}`
            : `Exported vocal & instrumental stems to timeline${engineSuffix}`
        )
      } else if (res?.ok) {
        onToast?.(
          zh ? `双轨分轨导出完成${engineSuffix}` : `Vocal/background stems exported${engineSuffix}`
        )
      } else {
        onToast?.(res?.error || (zh ? '双轨分轨导出失败' : 'Stem export failed'))
      }
    } finally {
      setStemsBusy(false)
    }
  }

  const updateDropShadow = (patch: Partial<DropShadow>): void => {
    const next: DropShadow = {
      on: dropShadow.on,
      color: dropShadow.color,
      opacity: dropShadow.opacity,
      blur: dropShadow.blur,
      offsetX: dropShadow.offsetX ?? 0,
      offsetY: dropShadow.offsetY ?? 8,
      ...patch
    }
    onUpdateClipLive({ dropShadow: next })
  }

  const updateChroma = (patch: Partial<ChromaKey>): void => {
    onUpdateClipLive({ greenScreen: { ...chroma, ...patch } })
  }

  const updatePortraitMatte = (patch: Partial<PortraitMatte>): void => {
    onUpdateClipLive({ portraitMatte: { ...portraitMatte, ...patch } })
  }

  const updateInteractiveMatte = (patch: Partial<InteractiveMatteConfig>, commitNow = false): void => {
    const hasTracksOverride = Object.prototype.hasOwnProperty.call(patch, 'pointTracks')
    const rawTracks: InteractiveMattePointTrack[] | undefined = hasTracksOverride
      ? patch.pointTracks
      : interactiveMatte.pointTracks
    const clonedTracks =
      Array.isArray(rawTracks) && rawTracks.length > 0
        ? rawTracks
            .filter((tr) => Array.isArray(tr.keyframes) && tr.keyframes.length > 0)
            .map((tr) => ({
              positive: tr.positive !== false,
              keyframes: tr.keyframes.map((kf) => ({ ...kf }))
            }))
        : undefined
    const next: InteractiveMatteConfig = {
      ...interactiveMatte,
      ...patch,
      points: patch.points ? patch.points.map((pt) => ({ ...pt })) : interactiveMatte.points.map((pt) => ({ ...pt }))
    }
    if (clonedTracks && clonedTracks.length > 0) next.pointTracks = clonedTracks
    else delete next.pointTracks
    if (next.engine === 'auto') delete next.engine
    onUpdateClipLive({ interactiveMatte: next })
    if (commitNow) onCommit()
  }

  const interactiveMatteTracks: InteractiveMattePointTrack[] = interactiveMatte.pointTracks ?? []
  const trackedPointCount = interactiveMatteTracks.filter((tr) => tr.keyframes.length > 0).length
  const trackedKeyframeCount = interactiveMatteTracks.reduce((sum, tr) => sum + tr.keyframes.length, 0)

  const handleTrackInteractiveMattePoints = async (): Promise<void> => {
    if (matteTrackBusy || interactiveMatte.points.length === 0) return
    if (!window.directCut?.trackInteractiveMattePoints) {
      onToast?.(zh ? '未连接原生跨帧追点引擎' : 'Native point tracking bridge unavailable')
      return
    }
    setMatteTrackBusy(true)
    try {
      const res = await window.directCut.trackInteractiveMattePoints(clip.id, {
        sampleStepSec: 0.25,
        windowRadius: 0.08
      })
      if (!res?.ok) {
        onToast?.(res?.error || (zh ? '跨帧点位追踪失败' : 'Point tracking failed'))
        return
      }
      const tracks: InteractiveMattePointTrack[] = Array.isArray(res.pointTracks) ? res.pointTracks : []
      if (tracks.length > 0) {
        const totalKfs = tracks.reduce((sum, tr) => sum + tr.keyframes.length, 0)
        updateInteractiveMatte({ enabled: true, pointTracks: tracks }, true)
        onToast?.(
          zh
            ? `🎯 已完成 ${tracks.length} 个点位跨帧追踪（共 ${totalKfs} 关键帧）`
            : `🎯 Tracked ${tracks.length} pts across frames (${totalKfs} keyframes)`
        )
      } else if (res.updatedRoomJson && onApplyRoomJson) {
        onApplyRoomJson(
          res.updatedRoomJson,
          zh ? '🎯 跨帧点位追踪已完成' : '🎯 Cross-frame point tracking complete'
        )
      } else {
        onToast?.(zh ? '未生成有效点位轨迹' : 'No point tracks produced')
      }
    } finally {
      setMatteTrackBusy(false)
    }
  }

  const removeInteractiveMattePointAt = (idx: number): void => {
    const nextPts = interactiveMatte.points.filter((_, i) => i !== idx)
    const nextTracks =
      interactiveMatteTracks.length === interactiveMatte.points.length
        ? interactiveMatteTracks.filter((_, i) => i !== idx)
        : interactiveMatteTracks
    updateInteractiveMatte(
      {
        points: nextPts,
        pointTracks: nextPts.length > 0 && nextTracks.length > 0 ? nextTracks : undefined
      },
      true
    )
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

  const applyRetime = (
    patch: { speed?: number; ramp?: SpeedRamp | undefined; preservePitch?: boolean },
    live = true
  ): void => {
    if (onRetimeClips) {
      onRetimeClips(patch, live)
    } else {
      onUpdateClipLive(patch)
      if (!live) onCommit()
    }
  }

  const hasActiveCurve = Boolean(
    tf.zoom || tf.xMove || tf.yMove || clip.ramp || (clip.keyframes && Object.keys(clip.keyframes).length > 0)
  )
  const [playheadSec, setPlayheadSec] = useState<number>(() => playheadRef?.current ?? 0)
  useEffect(() => {
    if (!hasActiveCurve || !playheadRef) return
    let last = playheadRef.current
    setPlayheadSec(last)
    const timer = window.setInterval(() => {
      const cur = playheadRef.current
      if (Math.abs(cur - last) > 1e-3) {
        last = cur
        setPlayheadSec(cur)
      }
    }, 66)
    return () => window.clearInterval(timer)
  }, [hasActiveCurve, playheadRef])

  const clipPlayheadNorm: number | null =
    playheadSec >= clip.start && playheadSec <= clip.start + clip.duration
      ? (playheadSec - clip.start) / Math.max(0.05, clip.duration)
      : null

  const addQuickKeyframe = (propKey: string, val: number): void => {
    const dur = Math.max(0.1, clip.duration)
    const localT = Number(Math.max(0, Math.min(dur, playheadSec - clip.start)).toFixed(3))
    const prevTrack = clip.keyframes?.[propKey] ?? []
    const idx = prevTrack.findIndex((p) => Math.abs(p.time - localT) < 0.04)
    const nextTrack =
      idx >= 0
        ? prevTrack.map((p, i) => (i === idx ? { ...p, value: Number(val.toFixed(3)) } : p))
        : [...prevTrack, { time: localT, value: Number(val.toFixed(3)), easing: 'ease_in_out' as const }].sort(
            (a, b) => a.time - b.time
          )
    onUpdateClipLive({ keyframes: { ...(clip.keyframes ?? {}), [propKey]: nextTrack } })
    setSelectedKfProp(propKey)
    onCommit()
    onToast?.(zh ? `已打关键帧 ${propKey} @ ${localT.toFixed(2)}s` : `Keyframe set ${propKey} @ ${localT.toFixed(2)}s`)
  }

  const handlePickCube = async (): Promise<void> => {
    const path = await window.directCut?.openCubeDialog()
    if (path) {
      onUpdateGrade({ look: path, lookIntensity: grade.lookIntensity || 1 })
      onCommit()
    }
  }

  // ZoomMove 76pt curve handles (vertical axis maps 0.5x .. 4.0x)
  const zoomToNorm = (sc: number): number => Math.max(0, Math.min(1, (sc - 0.5) / 3.5))
  const normToZoom = (ny: number): number => Math.round((0.5 + Math.max(0, Math.min(1, ny)) * 3.5) * 50) / 50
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

  const axisToNorm = (v: number): number => Math.max(0, Math.min(1, (v + 1) * 0.5))
  const normToAxis = (ny: number): number => Math.round((Math.max(0, Math.min(1, ny)) * 2 - 1) * 100) / 100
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

  // SpeedRamp 76pt curve handles (normalized against 0.25x .. 4.0x; exact integral source span)
  const ramp = clip.ramp
  const speedToNorm = (sp: number): number => Math.max(0, Math.min(1, (sp - 0.25) / 3.75))
  const normToSpeed = (ny: number): number => Math.round((0.25 + ny * 3.75) * 20) / 20
  const rampSpan = Math.max(0.1, clipSourceLength(clip))

  const hueSatModified = hueSat.on && Object.values(hueSat.shifts).some((s) => s.hue !== 0 || s.saturation !== 0 || s.lightness !== 0)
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
  const speedModified = Math.abs(clip.speed - 1) > 1e-3 || Boolean(ramp)
  const keyframeCountTotal = Object.values(clip.keyframes ?? {}).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  )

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
      {isVisual && (sectionGroup === 'all' || sectionGroup === 'adjust') && (
        <>
          {/* Look & .cube 3D LUT */}
          <CollapsibleSection
            id="look"
            title={ex.secLookLut}
            language={language}
            modified={Boolean(grade.look)}
            onCopySection={() => copySection('look', { look: grade.look, lookIntensity: grade.lookIntensity }, ex.secLookLut)}
            onPasteSection={() => {
              if (!effectSectionClipboard.look) return
              onUpdateGrade({ ...effectSectionClipboard.look })
              onCommit()
              onToast?.(language === 'zh-CN' ? `已粘贴 ${ex.secLookLut}` : `Pasted ${ex.secLookLut}`)
            }}
            canPasteSection={Boolean(effectSectionClipboard.look)}
            onResetSection={() => {
              onUpdateGrade({ look: undefined, lookIntensity: 1 })
              onCommit()
            }}
            headerRight={
              <div style={{ display: 'flex', gap: 3 }}>
                {grade.look && (
                  <button
                    type="button"
                    className="tool-btn"
                    style={{ height: 18, fontSize: 10, padding: '0 6px', color: '#ff6b5b' }}
                    onClick={() => {
                      onUpdateGrade({ look: undefined })
                      onCommit()
                    }}
                    title="Clear active Look / .cube LUT"
                  >
                    ×
                  </button>
                )}
                <button type="button" className="tool-btn" style={{ height: 18, fontSize: 10, padding: '0 6px' }} onClick={() => void handlePickCube()}>
                  +.cube
                </button>
                {onOpenGallery && (
                  <button
                    type="button"
                    className="tool-btn"
                    style={{ height: 18, fontSize: 10, padding: '0 6px' }}
                    onClick={() => onOpenGallery('looks')}
                    title={zh ? '在可视化画廊预览全部 14 套胶片 Look' : 'Browse all 14 Film Looks in Gallery'}
                  >
                    {zh ? '画廊' : 'Gallery'}
                  </button>
                )}
              </div>
            }
          >
            <div className="param-row" style={{ gridTemplateColumns: '64px 1fr' }}>
              <span style={{ color: 'var(--text-dim)' }}>{ex.lblLook}</span>
              <select
                className="search-box"
                style={{ margin: 0, height: 24, fontSize: 11 }}
                value={isCustomCube ? '__cube__' : (grade.look ?? '')}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '__cube__') return
                  onUpdateGrade({ look: val || undefined })
                  onCommit()
                }}
              >
                <option value="">{ex.lblNoneRec709}</option>
                {BUILTIN_LOOKS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
                {isLegacyFaded && <option value="Faded">Faded (Legacy)</option>}
                {isCustomCube && (
                  <option value="__cube__">
                    LUT: {grade.look?.split(/[\\/]/).pop()}
                  </option>
                )}
              </select>
            </div>
            {grade.look && (
              <div className="param-row">
                <span style={{ color: 'var(--text-dim)' }}>{ex.lblIntensity}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={grade.lookIntensity}
                  onChange={(e) => onUpdateGrade({ lookIntensity: Number(e.target.value) })}
                  onMouseUp={onCommit}
                />
                <ParamValueInput
                  value={Math.round(grade.lookIntensity * 100)}
                  min={0}
                  max={100}
                  step={1}
                  display={`${Math.round(grade.lookIntensity * 100)}%`}
                  language={language}
                  onChange={(v) => onUpdateGrade({ lookIntensity: v / 100 })}
                  onCommit={onCommit}
                />
              </div>
            )}
          </CollapsibleSection>

          {/* Levels + 3-in-1 Live Video Scopes */}
          <CollapsibleSection
            id="levels"
            title={ex.secScopesLevels}
            language={language}
            modified={levels.on}
            onCopySection={() => copySection('levels', levels, ex.secScopesLevels)}
            onPasteSection={() => {
              if (!effectSectionClipboard.levels) return
              onUpdateClipLive({ levels: { ...effectSectionClipboard.levels } })
              onCommit()
              onToast?.(language === 'zh-CN' ? `已粘贴 ${ex.secScopesLevels}` : `Pasted ${ex.secScopesLevels}`)
            }}
            canPasteSection={Boolean(effectSectionClipboard.levels)}
            onResetSection={() => {
              onUpdateClipLive({ levels: { on: false, black: 0, white: 255, midtones: 1.0, midtonesGamma: true } })
              onCommit()
            }}
            headerRight={
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <div className="scope-mode-tabs">
                  {(
                    [
                      ['histogram', ex.tabHist],
                      ['waveform', ex.tabWave],
                      ['parade', ex.tabParade]
                    ] as const
                  ).map(([modeId, label]) => (
                    <button
                      key={modeId}
                      type="button"
                      className={`scope-tab-btn ${scopeMode === modeId ? 'active' : ''}`}
                      onClick={() => onScopeModeChange(modeId)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={levels.on}
                    onChange={(e) => {
                      updateLevels({ on: e.target.checked })
                      onCommit()
                    }}
                  />
                  Lv
                </label>
              </div>
            }
          >
            <VideoScopesPanel
              scopeMode={scopeMode}
              levelsOn={levels.on}
              levelsBlack={levels.black}
              levelsMidtones={levels.midtones}
              levelsWhite={levels.white}
              onDragLevels={(patch) => updateLevels({ on: true, ...patch })}
              onCommitLevels={onCommit}
            />
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{ex.lblBlack}</span>
              <input
                type="range"
                min={0}
                max={240}
                step={1}
                value={levels.black}
                onChange={(e) => updateLevels({ on: true, black: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <ParamValueInput
                value={Math.round(levels.black)}
                min={0}
                max={240}
                step={1}
                display={`${Math.round(levels.black)}`}
                language={language}
                onChange={(v) => updateLevels({ on: true, black: v })}
                onCommit={onCommit}
              />
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{tr.midtones}</span>
              <input
                type="range"
                min={0.1}
                max={4.0}
                step={0.02}
                value={levels.midtones}
                onChange={(e) => updateLevels({ on: true, midtones: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <ParamValueInput
                value={levels.midtones}
                min={0.1}
                max={4.0}
                step={0.02}
                display={levels.midtones.toFixed(2)}
                language={language}
                onChange={(v) => updateLevels({ on: true, midtones: v })}
                onCommit={onCommit}
              />
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{ex.lblWhite}</span>
              <input
                type="range"
                min={15}
                max={255}
                step={1}
                value={levels.white}
                onChange={(e) => updateLevels({ on: true, white: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <ParamValueInput
                value={Math.round(levels.white)}
                min={15}
                max={255}
                step={1}
                display={`${Math.round(levels.white)}`}
                language={language}
                onChange={(v) => updateLevels({ on: true, white: v })}
                onCommit={onCommit}
              />
            </div>
          </CollapsibleSection>

          {/* 7-Range Hue / Saturation */}
          <CollapsibleSection
            id="huesat"
            title={ex.secHueSat}
            language={language}
            modified={hueSatModified}
            defaultOpen={false}
            onCopySection={() => copySection('hueSaturation', hueSat, ex.secHueSat)}
            onPasteSection={() => {
              if (!effectSectionClipboard.hueSaturation) return
              onUpdateClipLive({ hueSaturation: JSON.parse(JSON.stringify(effectSectionClipboard.hueSaturation)) })
              onCommit()
              onToast?.(language === 'zh-CN' ? `已粘贴 ${ex.secHueSat}` : `Pasted ${ex.secHueSat}`)
            }}
            canPasteSection={Boolean(effectSectionClipboard.hueSaturation)}
            onResetSection={() => {
              onUpdateClipLive({ hueSaturation: { on: false, shifts: {} } })
              onCommit()
            }}
            headerRight={
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={hueSat.on}
                  onChange={(e) => {
                    onUpdateClipLive({ hueSaturation: { ...hueSat, on: e.target.checked } })
                    onCommit()
                  }}
                />
                {ex.lblOn}
              </label>
            }
          >
            <div style={{ display: 'flex', gap: 3, marginBottom: 6 }}>
              {HUE_RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`tool-btn ${hueRange === r.id ? 'active' : ''}`}
                  style={{ flex: 1, height: 20, fontSize: 10, padding: 0 }}
                  onClick={() => setHueRange(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{ex.lblHue}</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={activeShift.hue}
                onChange={(e) => updateHueShift({ hue: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <ParamValueInput
                value={Math.round(activeShift.hue)}
                min={-180}
                max={180}
                step={1}
                display={`${Math.round(activeShift.hue)}°`}
                language={language}
                onChange={(v) => updateHueShift({ hue: v })}
                onCommit={onCommit}
              />
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{ex.lblSat}</span>
              <input
                type="range"
                min={-100}
                max={100}
                step={1}
                value={activeShift.saturation}
                onChange={(e) => updateHueShift({ saturation: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <ParamValueInput
                value={Math.round(activeShift.saturation)}
                min={-100}
                max={100}
                step={1}
                display={`${Math.round(activeShift.saturation)}`}
                language={language}
                onChange={(v) => updateHueShift({ saturation: v })}
                onCommit={onCommit}
              />
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{ex.lblLight}</span>
              <input
                type="range"
                min={-100}
                max={100}
                step={1}
                value={activeShift.lightness}
                onChange={(e) => updateHueShift({ lightness: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <ParamValueInput
                value={Math.round(activeShift.lightness)}
                min={-100}
                max={100}
                step={1}
                display={`${Math.round(activeShift.lightness)}`}
                language={language}
                onChange={(v) => updateHueShift({ lightness: v })}
                onCommit={onCommit}
              />
            </div>
          </CollapsibleSection>
        </>
      )}

      {isVisual && (sectionGroup === 'all' || sectionGroup === 'video') && (
        <>
          {/* Green / Blue Screen Chroma Key V2 */}
          <CollapsibleSection
            id="chroma"
            title={ex.secChromaKey}
            language={language}
            modified={chroma.on}
            defaultOpen={false}
            onCopySection={() => copySection('greenScreen', chroma, ex.secChromaKey)}
            onPasteSection={() => {
              if (!effectSectionClipboard.greenScreen) return
              onUpdateClipLive({ greenScreen: { ...effectSectionClipboard.greenScreen } })
              onCommit()
              onToast?.(language === 'zh-CN' ? `已粘贴 ${ex.secChromaKey}` : `Pasted ${ex.secChromaKey}`)
            }}
            canPasteSection={Boolean(effectSectionClipboard.greenScreen)}
            onResetSection={() => {
              onUpdateClipLive({ greenScreen: { on: false, blue: false, threshold: 40, feather: 10 } })
              onCommit()
            }}
            headerRight={
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={chroma.on}
                  onChange={(e) => {
                    updateChroma({ on: e.target.checked })
                    onCommit()
                  }}
                />
                {ex.lblOn}
              </label>
            }
          >
            <div data-testid="chroma-key-section">
              {chroma.on && (
                <>
                  <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                    <button
                      type="button"
                      className={`tool-btn ${!chroma.blue && !chroma.keyColor ? 'active' : ''}`}
                      style={{ flex: 1, height: 22, fontSize: 11 }}
                      onClick={() => {
                        updateChroma({ blue: false, autoPick: false, keyColor: { r: 0.08, g: 0.78, b: 0.18, a: 1 } })
                        onCommit()
                      }}
                    >
                      {ex.lblGreenScreen}
                    </button>
                    <button
                      type="button"
                      className={`tool-btn ${chroma.blue ? 'active' : ''}`}
                      style={{ flex: 1, height: 22, fontSize: 11 }}
                      onClick={() => {
                        updateChroma({ blue: true, autoPick: false, keyColor: { r: 0.08, g: 0.28, b: 0.88, a: 1 } })
                        onCommit()
                      }}
                    >
                      {ex.lblBlueScreen}
                    </button>
                  </div>
                  <div className="inspector-subrow" style={{ marginBottom: 4, gap: 8 }}>
                    <label className="inspector-check">
                      <input
                        type="checkbox"
                        data-testid="chroma-auto-pick"
                        checked={Boolean(chroma.autoPick)}
                        onChange={(e) => {
                          updateChroma({ autoPick: e.target.checked })
                          onCommit()
                        }}
                      />
                      <span>{zh ? '自动吸色' : 'Auto Pick'}</span>
                    </label>
                    <label className="inspector-check">
                      <input
                        type="checkbox"
                        data-testid="chroma-view-matte"
                        checked={Boolean(chroma.viewMatte)}
                        onChange={(e) => {
                          updateChroma({ viewMatte: e.target.checked })
                          onCommit()
                        }}
                      />
                      <span>{zh ? '黑白遮罩预览' : 'View Matte'}</span>
                    </label>
                  </div>
                  <div className="param-row" style={{ gridTemplateColumns: '64px 32px 1fr' }}>
                    <span style={{ color: 'var(--text-dim)' }}>{zh ? '取色器' : 'Key Color'}</span>
                    <input
                      type="color"
                      data-testid="chroma-key-color"
                      className="color-input-swatch"
                      value={rgbaToHex(
                        chroma.keyColor ?? (chroma.blue ? { r: 0.08, g: 0.28, b: 0.88, a: 1 } : { r: 0.08, g: 0.78, b: 0.18, a: 1 })
                      )}
                      onChange={(e) => {
                        updateChroma({ autoPick: false, keyColor: hexToRgba(e.target.value, 1) })
                        onCommit()
                      }}
                    />
                    <span className="param-val mono">
                      {rgbaToHex(
                        chroma.keyColor ?? (chroma.blue ? { r: 0.08, g: 0.28, b: 0.88, a: 1 } : { r: 0.08, g: 0.78, b: 0.18, a: 1 })
                      ).toUpperCase()}
                    </span>
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblThreshold}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={chroma.threshold}
                      onChange={(e) => updateChroma({ threshold: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <ParamValueInput
                      value={Math.round(chroma.threshold)}
                      min={0}
                      max={100}
                      step={1}
                      display={`${Math.round(chroma.threshold)}`}
                      language={language}
                      onChange={(v) => updateChroma({ threshold: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblFeather}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={chroma.feather}
                      onChange={(e) => updateChroma({ feather: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <ParamValueInput
                      value={Math.round(chroma.feather)}
                      min={0}
                      max={100}
                      step={1}
                      display={`${Math.round(chroma.feather)}`}
                      language={language}
                      onChange={(v) => updateChroma({ feather: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{zh ? '溢色抑制' : 'Spill'}</span>
                    <input
                      type="range"
                      data-testid="chroma-spill"
                      min={0}
                      max={100}
                      step={1}
                      value={chroma.spill ?? 45}
                      onChange={(e) => updateChroma({ spill: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <span className="param-val mono">{Math.round(chroma.spill ?? 45)}%</span>
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{zh ? '黑电平' : 'Clip Black'}</span>
                    <input
                      type="range"
                      data-testid="chroma-clip-black"
                      min={0}
                      max={100}
                      step={1}
                      value={chroma.clipBlack ?? 0}
                      onChange={(e) => updateChroma({ clipBlack: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <span className="param-val mono">{Math.round(chroma.clipBlack ?? 0)}</span>
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{zh ? '白电平' : 'Clip White'}</span>
                    <input
                      type="range"
                      data-testid="chroma-clip-white"
                      min={0}
                      max={100}
                      step={1}
                      value={chroma.clipWhite ?? 100}
                      onChange={(e) => updateChroma({ clipWhite: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <span className="param-val mono">{Math.round(chroma.clipWhite ?? 100)}</span>
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{zh ? '阴影补偿' : 'Shadows'}</span>
                    <input
                      type="range"
                      data-testid="chroma-shadows"
                      min={0}
                      max={100}
                      step={1}
                      value={chroma.shadows ?? 0}
                      onChange={(e) => updateChroma({ shadows: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <span className="param-val mono">{Math.round(chroma.shadows ?? 0)}%</span>
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{zh ? '亮度恢复' : 'Restore'}</span>
                    <input
                      type="range"
                      data-testid="chroma-restore"
                      min={0}
                      max={100}
                      step={1}
                      value={chroma.restore ?? 0}
                      onChange={(e) => updateChroma({ restore: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <span className="param-val mono">{Math.round(chroma.restore ?? 0)}%</span>
                  </div>
                </>
              )}
            </div>
          </CollapsibleSection>

          {/* AI Green-Screen-Free Portrait / Object Matte & One-Click Text Behind Subject */}
          {(clip.kind === 'video' || clip.kind === 'image') && (
            <CollapsibleSection
              id="portraitMatte"
              title={
                zh
                  ? 'AI 抠图（人物/物体）· 字在人后'
                  : ja
                    ? 'AI 人物・物体切り抜き・文字背面'
                    : ko
                      ? 'AI 인물·사물 누끼 / 글자 뒤배치'
                      : 'AI Matte (Person/Object) / Text Behind'
              }
              language={language}
              modified={portraitMatte.on}
              defaultOpen={false}
              onCopySection={() =>
                copySection(
                  'portraitMatte',
                  portraitMatte,
                  zh ? 'AI 抠图' : 'AI Subject Matte'
                )
              }
              onPasteSection={() => {
                if (!effectSectionClipboard.portraitMatte) return
                onUpdateClipLive({ portraitMatte: { ...effectSectionClipboard.portraitMatte } })
                onCommit()
                onToast?.(zh ? '已粘贴 AI 抠图设置' : 'Pasted AI Subject Matte')
              }}
              canPasteSection={Boolean(effectSectionClipboard.portraitMatte)}
              onResetSection={() => {
                onUpdateClipLive({
                  portraitMatte: { on: false, mode: 'cutout', threshold: 50, feather: 15, erode: 0 }
                })
                onCommit()
              }}
              headerRight={
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={portraitMatte.on}
                    onChange={(e) => {
                      updatePortraitMatte({ on: e.target.checked })
                      onCommit()
                    }}
                  />
                  {ex.lblOn}
                </label>
              }
            >
              {portraitMatte.on && (
                <>
                  <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                    <button
                      type="button"
                      data-testid="matte-subject-person"
                      className={`tool-btn ${portraitMatte.subjectType !== 'object' ? 'active' : ''}`}
                      style={{ flex: 1, height: 22, fontSize: 11 }}
                      onClick={() => {
                        updatePortraitMatte({ subjectType: undefined })
                        onCommit()
                      }}
                    >
                      {zh ? '人物抠像' : 'Person'}
                    </button>
                    <button
                      type="button"
                      data-testid="matte-subject-object"
                      className={`tool-btn ${portraitMatte.subjectType === 'object' ? 'active' : ''}`}
                      style={{ flex: 1, height: 22, fontSize: 11 }}
                      onClick={() => {
                        updatePortraitMatte({ subjectType: 'object' })
                        onCommit()
                      }}
                    >
                      {zh ? '物体抠图' : 'Object'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                    <button
                      type="button"
                      className={`tool-btn ${portraitMatte.mode !== 'text_behind' ? 'active' : ''}`}
                      style={{ flex: 1, height: 22, fontSize: 11 }}
                      onClick={() => {
                        updatePortraitMatte({ mode: 'cutout' })
                        onCommit()
                      }}
                    >
                      {zh ? '纯抠像换背景' : ja ? '背景切り抜き' : ko ? '인물 누끼' : 'Cutout'}
                    </button>
                    <button
                      type="button"
                      className={`tool-btn ${portraitMatte.mode === 'text_behind' ? 'active' : ''}`}
                      style={{ flex: 1, height: 22, fontSize: 11 }}
                      onClick={() => {
                        updatePortraitMatte({ mode: 'text_behind' })
                        onCommit()
                      }}
                    >
                      {zh ? '一键字在人后' : ja ? '文字を人物背面へ' : ko ? '글자 뒤배치' : 'Text Behind'}
                    </button>
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblThreshold}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={portraitMatte.threshold}
                      onChange={(e) => updatePortraitMatte({ threshold: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <ParamValueInput
                      value={Math.round(portraitMatte.threshold)}
                      min={0}
                      max={100}
                      step={1}
                      display={`${Math.round(portraitMatte.threshold)}`}
                      language={language}
                      onChange={(v) => updatePortraitMatte({ threshold: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblFeather}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={portraitMatte.feather}
                      onChange={(e) => updatePortraitMatte({ feather: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <ParamValueInput
                      value={Math.round(portraitMatte.feather)}
                      min={0}
                      max={100}
                      step={1}
                      display={`${Math.round(portraitMatte.feather)}`}
                      language={language}
                      onChange={(v) => updatePortraitMatte({ feather: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>
                      {zh ? '边缘收缩' : ja ? '境界収縮' : ko ? '경계 수축' : 'Edge Erode'}
                    </span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      step={1}
                      value={portraitMatte.erode}
                      onChange={(e) => updatePortraitMatte({ erode: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <ParamValueInput
                      value={Math.round(portraitMatte.erode)}
                      min={-50}
                      max={50}
                      step={1}
                      display={`${Math.round(portraitMatte.erode)}`}
                      language={language}
                      onChange={(v) => updatePortraitMatte({ erode: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-faint)', lineHeight: 1.45, marginTop: 4 }}>
                    {zh
                      ? '人物模式支持 RVM/MODNet ONNX，物体模式支持 IS-Net 通用物体分割（可在「设置 → 模型管理」按需下载）或内置零依赖 CV 回退。'
                      : 'Person mode uses RVM/MODNet ONNX; Object mode uses IS-Net ONNX (Settings → Models) with zero-dep CV fallback.'}
                  </div>
                </>
              )}
            </CollapsibleSection>
          )}

          {/* Wave 6: Interactive Point-Prompt Object Matte (SlimSAM-77 ONNX + Geodesic Offline Fallback) */}
          {(clip.kind === 'video' || clip.kind === 'image') && (
            <CollapsibleSection
              id="interactiveMatte"
              title={
                zh
                  ? '点选任意物体抠图 (SlimSAM)'
                  : ja
                    ? 'クリック物体切り抜き (SlimSAM)'
                    : ko
                      ? '포인트 사물 누끼 (SlimSAM)'
                      : 'Interactive Object Matte (SlimSAM)'
              }
              language={language}
              modified={Boolean(
                interactiveMatte.enabled && (interactiveMatte.points.length > 0 || trackedPointCount > 0)
              )}
              defaultOpen={true}
              onCopySection={() =>
                copySection(
                  'interactiveMatte',
                  interactiveMatte,
                  zh ? '点选抠图' : 'Interactive Matte'
                )
              }
              onPasteSection={() => {
                if (!effectSectionClipboard.interactiveMatte) return
                onUpdateClipLive({
                  interactiveMatte: JSON.parse(JSON.stringify(effectSectionClipboard.interactiveMatte)) as InteractiveMatteConfig
                })
                onCommit()
                onToast?.(zh ? '已粘贴点选抠图设置' : 'Pasted Interactive Matte')
              }}
              canPasteSection={Boolean(effectSectionClipboard.interactiveMatte)}
              onResetSection={() => {
                onToggleInteractiveMattePickMode?.(false)
                onUpdateClipLive({ interactiveMatte: undefined })
                onCommit()
              }}
              headerRight={
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    data-testid="interactive-matte-toggle"
                    checked={interactiveMatte.enabled}
                    onChange={(e) => {
                      const nextOn = e.target.checked
                      if (!nextOn) onToggleInteractiveMattePickMode?.(false)
                      updateInteractiveMatte({ enabled: nextOn }, true)
                    }}
                  />
                  {ex.lblOn}
                </label>
              }
            >
              <div data-testid="interactive-matte-section" className="interactive-matte-panel">
                <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                  <button
                    type="button"
                    data-testid="interactive-matte-pick-btn"
                    className={`tool-btn ${interactiveMattePickMode ? 'active' : ''}`}
                    style={{ flex: 1, height: 24, fontSize: 10.5, justifyContent: 'center' }}
                    onClick={() => {
                      const nextMode = !interactiveMattePickMode
                      if (nextMode && !interactiveMatte.enabled) {
                        updateInteractiveMatte({ enabled: true }, true)
                      }
                      onToggleInteractiveMattePickMode?.(nextMode)
                    }}
                  >
                    {interactiveMattePickMode
                      ? zh
                        ? '✦ 退出画布点选 (Esc)'
                        : ja
                          ? '✦ 選択終了 (Esc)'
                          : ko
                            ? '✦ 선택 종료 (Esc)'
                            : '✦ Exit Pick Mode (Esc)'
                      : zh
                        ? '⌖ 画布点选任意物体'
                        : ja
                          ? '⌖ キャンバスで点選択'
                          : ko
                            ? '⌖ 캔버스 포인트 선택'
                            : '⌖ Pick Subject on Canvas'}
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                  <button
                    type="button"
                    data-testid="interactive-matte-mode-pos"
                    className={`tool-btn interactive-matte-pos-btn ${interactiveMattePositive ? 'active' : ''}`}
                    style={{ flex: 1, height: 22, fontSize: 10.5, justifyContent: 'center' }}
                    onClick={() => onInteractiveMattePositiveChange?.(true)}
                  >
                    + {zh ? '前景' : ja ? '前景' : ko ? '전경' : 'Foreground'}
                  </button>
                  <button
                    type="button"
                    data-testid="interactive-matte-mode-neg"
                    className={`tool-btn interactive-matte-neg-btn ${!interactiveMattePositive ? 'active' : ''}`}
                    style={{ flex: 1, height: 22, fontSize: 10.5, justifyContent: 'center' }}
                    onClick={() => onInteractiveMattePositiveChange?.(false)}
                  >
                    − {zh ? '背景' : ja ? '背景' : ko ? '배경' : 'Background'}
                  </button>
                  <button
                    type="button"
                    data-testid="interactive-matte-clear-btn"
                    className="tool-btn"
                    style={{ height: 22, fontSize: 10, padding: '0 7px', color: '#ff6b5b' }}
                    disabled={interactiveMatte.points.length === 0 && trackedPointCount === 0}
                    onClick={() => updateInteractiveMatte({ points: [], pointTracks: undefined }, true)}
                  >
                    {zh ? '清空' : ja ? 'クリア' : ko ? '초기화' : 'Clear'}
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                  <button
                    type="button"
                    data-testid="interactive-matte-track-btn"
                    className={`tool-btn ${trackedPointCount > 0 ? 'active' : ''}`}
                    style={{ flex: 1, height: 23, fontSize: 10.5, justifyContent: 'center' }}
                    disabled={matteTrackBusy || interactiveMatte.points.length === 0}
                    onClick={() => void handleTrackInteractiveMattePoints()}
                    title={
                      zh
                        ? '基于光流块匹配跨帧自动追踪所有正/负点位（步长 0.25s）'
                        : 'Track all FG/BG prompt points across frames (0.25s step)'
                    }
                  >
                    {matteTrackBusy
                      ? zh
                        ? '⏳ 跨帧追踪中…'
                        : '⏳ Tracking…'
                      : zh
                        ? '🎯 跨帧追踪点位'
                        : ja
                          ? '🎯 フレーム間ポイント追従'
                          : ko
                            ? '🎯 프레임 간 포인트 추적'
                            : '🎯 Track Points Across Frames'}
                  </button>
                </div>

                {trackedPointCount > 0 && (
                  <div className="interactive-matte-track-bar">
                    <span
                      data-testid="interactive-matte-track-badge"
                      className="interactive-matte-track-badge mono"
                    >
                      {zh
                        ? `🎯 已追踪 ${trackedPointCount} 点 · ${trackedKeyframeCount} 关键帧`
                        : `🎯 Tracked ${trackedPointCount} pts · ${trackedKeyframeCount} kfs`}
                    </span>
                    <button
                      type="button"
                      data-testid="interactive-matte-clear-tracks-btn"
                      className="tool-btn"
                      style={{ height: 19, fontSize: 9.5, padding: '0 6px', color: '#ff6b5b', flexShrink: 0 }}
                      onClick={() => updateInteractiveMatte({ pointTracks: undefined }, true)}
                    >
                      {zh ? '清除轨迹' : 'Clear Tracks'}
                    </button>
                  </div>
                )}

                <div className="param-row" style={{ gridTemplateColumns: '64px 1fr' }}>
                  <span style={{ color: 'var(--text-dim)' }}>
                    {zh ? '分割引擎' : ja ? 'エンジン' : ko ? '엔진' : 'Engine'}
                  </span>
                  <select
                    data-testid="interactive-matte-engine-select"
                    className="search-box"
                    style={{ margin: 0, height: 22, fontSize: 10.5, padding: '0 4px' }}
                    value={interactiveMatte.engine ?? 'auto'}
                    onChange={(e) => {
                      const nextEng = e.target.value as InteractiveMatteEngine
                      updateInteractiveMatte({ engine: nextEng }, true)
                    }}
                  >
                    <option value="auto">Auto (SlimSAM-77 → Geodesic)</option>
                    <option value="slimsam">SlimSAM-77 ONNX</option>
                    <option value="geodesic">
                      {zh ? 'Geodesic 离线测地' : ja ? 'Geodesic オフライン' : ko ? 'Geodesic 오프라인' : 'Geodesic Offline'}
                    </option>
                  </select>
                </div>

                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>{ex.lblFeather}</span>
                  <input
                    type="range"
                    data-testid="interactive-matte-feather"
                    min={0}
                    max={40}
                    step={0.5}
                    value={interactiveMatte.feather}
                    onChange={(e) => updateInteractiveMatte({ enabled: true, feather: Number(e.target.value) })}
                    onMouseUp={onCommit}
                  />
                  <span className="param-val mono">{interactiveMatte.feather.toFixed(1)}</span>
                </div>

                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>
                    {zh ? '边缘腐蚀' : ja ? 'エッジ収縮' : ko ? '경계 침식' : 'Erode'}
                  </span>
                  <input
                    type="range"
                    data-testid="interactive-matte-erode"
                    min={-20}
                    max={20}
                    step={0.5}
                    value={interactiveMatte.erode}
                    onChange={(e) => updateInteractiveMatte({ enabled: true, erode: Number(e.target.value) })}
                    onMouseUp={onCommit}
                  />
                  <span className="param-val mono">{interactiveMatte.erode.toFixed(1)}</span>
                </div>

                <div className="inspector-subrow" style={{ marginTop: 4, marginBottom: 4 }}>
                  <label className="inspector-check">
                    <input
                      type="checkbox"
                      data-testid="interactive-matte-invert"
                      checked={interactiveMatte.invert}
                      onChange={(e) => updateInteractiveMatte({ enabled: true, invert: e.target.checked }, true)}
                    />
                    <span>{zh ? '反选遮罩' : ja ? 'マスク反転' : ko ? '마스크 반전' : 'Invert Mask'}</span>
                  </label>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--text-faint)' }}>
                    {interactiveMatte.points.length} {zh ? '个点位' : 'pts'}
                  </span>
                </div>

                {interactiveMatte.points.length > 0 ? (
                  <div className="interactive-matte-points-list" data-testid="interactive-matte-points-list">
                    {interactiveMatte.points.map((pt, idx) => (
                      <button
                        key={`${idx}-${pt.x}-${pt.y}`}
                        type="button"
                        data-testid={`interactive-matte-point-pill-${idx}`}
                        className={`interactive-matte-point-pill mono ${pt.positive ? 'is-pos' : 'is-neg'}`}
                        title={zh ? '点击删除该点位' : 'Click to remove point'}
                        onClick={() => removeInteractiveMattePointAt(idx)}
                      >
                        <span>{pt.positive ? '+' : '−'}{idx + 1}</span>
                        <span>
                          ({Math.round(pt.x * 100)}%, {Math.round(pt.y * 100)}%)
                        </span>
                        <span className="pill-x">×</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 10, color: 'var(--text-faint)', lineHeight: 1.45 }}>
                    {zh
                      ? '开启「画布点选」后，在画面左键添加绿色前景点、右键添加红色背景点；按 Esc 退出点选。'
                      : 'Enable Canvas Pick Mode, then left-click to add green FG points or right-click for red BG points (Esc exits).'}
                  </div>
                )}
              </div>
            </CollapsibleSection>
          )}

          {/* Multi-Mask Stack (6 Shapes + Boolean Add/Subtract/Intersect + Keyframes) & Legacy Single Mask */}
          <CollapsibleSection
            id="mask"
            title={masks.length > 0 ? `${ex.secMask} (${masks.length})` : ex.secMask}
            language={language}
            modified={mask.on || masks.some((m) => m.enabled)}
            defaultOpen={false}
            onCopySection={() => copySection('mask', mask, ex.secMask)}
            onPasteSection={() => {
              if (!effectSectionClipboard.mask) return
              onUpdateClipLive({ mask: { ...effectSectionClipboard.mask } })
              onCommit()
              onToast?.(language === 'zh-CN' ? `已粘贴 ${ex.secMask}` : `Pasted ${ex.secMask}`)
            }}
            canPasteSection={Boolean(effectSectionClipboard.mask)}
            onResetSection={() => {
              onUpdateClipLive({
                masks: undefined,
                mask: {
                  on: false,
                  x: 0.5,
                  y: 0.5,
                  width: 0.65,
                  height: 0.65,
                  feather: 12,
                  corners: 16,
                  shadow: 20,
                  rotation: 0,
                  keepOutside: false
                }
              })
              onCommit()
            }}
            headerRight={
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={masks.length > 0 ? masks.some((m) => m.enabled) : mask.on}
                  onChange={(e) => {
                    if (masks.length > 0) {
                      onUpdateClipLive({ masks: masks.map((m) => ({ ...m, enabled: e.target.checked })) })
                      onCommit()
                    } else {
                      updateMask({ on: e.target.checked })
                      onCommit()
                    }
                  }}
                />
                {ex.lblOn}
              </label>
            }
          >
            <div data-testid="masks-section">
              <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                <select
                  className="search-box"
                  style={{ margin: 0, height: 22, fontSize: 10.5, flex: 1, padding: '0 4px' }}
                  value={newMaskShape}
                  onChange={(e) => setNewMaskShape(e.target.value as MaskShape)}
                >
                  {MASK_SHAPE_DEFS.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {zh ? sh.nameZh : sh.nameEn}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid="btn-add-mask"
                  className="tool-btn active"
                  style={{ height: 22, fontSize: 10.5, padding: '0 8px' }}
                  onClick={() => addMaskItem(newMaskShape)}
                >
                  + {zh ? '添加蒙版' : 'Add Mask'}
                </button>
              </div>

              {masks.length > 0 && (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 6 }}>
                    {masks.map((m, idx) => {
                      const shLabel = MASK_SHAPE_DEFS.find((s) => s.id === m.shape)
                      const isSel = activeMaskItem?.id === m.id
                      return (
                        <div
                          key={m.id}
                          data-testid={`mask-item-${idx}`}
                          onClick={() => setSelectedMaskId(m.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 6px',
                            borderRadius: 5,
                            cursor: 'pointer',
                            background: isSel ? 'rgba(255,74,28,0.16)' : 'var(--field)',
                            border: `1px solid ${isSel ? 'var(--accent)' : 'var(--stroke)'}`
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={m.enabled}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => updateMaskItem(m.id, { enabled: e.target.checked }, true)}
                          />
                          <span style={{ flex: 1, fontSize: 10.5, fontWeight: 500 }}>
                            #{idx + 1} {zh ? shLabel?.nameZh : shLabel?.nameEn} ·{' '}
                            <span className="mono" style={{ opacity: 0.75 }}>{m.mode}</span>
                          </span>
                          <button
                            type="button"
                            className="tool-btn"
                            style={{ height: 17, fontSize: 9, padding: '0 4px' }}
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation()
                              moveMaskItem(idx, -1)
                            }}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="tool-btn"
                            style={{ height: 17, fontSize: 9, padding: '0 4px' }}
                            disabled={idx === masks.length - 1}
                            onClick={(e) => {
                              e.stopPropagation()
                              moveMaskItem(idx, 1)
                            }}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="tool-btn"
                            style={{ height: 17, fontSize: 9.5, padding: '0 4px', color: '#ff6b5b' }}
                            onClick={(e) => {
                              e.stopPropagation()
                              removeMaskItem(m.id)
                            }}
                          >
                            ×
                          </button>
                        </div>
                      )
                    })}
                  </div>

                  {activeMaskItem && (
                    <>
                      <div style={{ display: 'flex', gap: 3, marginBottom: 4, flexWrap: 'wrap' }}>
                        {MASK_SHAPE_DEFS.map((sh) => (
                          <button
                            key={sh.id}
                            type="button"
                            data-testid={`mask-shape-${sh.id}`}
                            className={`tool-btn ${activeMaskItem.shape === sh.id ? 'active' : ''}`}
                            style={{ flex: '1 1 30%', height: 20, fontSize: 10, justifyContent: 'center' }}
                            onClick={() => updateMaskItem(activeMaskItem.id, { shape: sh.id }, true)}
                          >
                            {zh ? sh.nameZh : sh.nameEn}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 3, marginBottom: 6 }}>
                        {MASK_BLEND_MODE_DEFS.map((md) => (
                          <button
                            key={md.id}
                            type="button"
                            data-testid={`mask-mode-${md.id}`}
                            className={`tool-btn ${activeMaskItem.mode === md.id ? 'active' : ''}`}
                            style={{ flex: 1, height: 20, fontSize: 10, justifyContent: 'center' }}
                            onClick={() => updateMaskItem(activeMaskItem.id, { mode: md.id }, true)}
                          >
                            {zh ? md.nameZh : md.nameEn}
                          </button>
                        ))}
                      </div>
                      {(
                        [
                          ['x', ex.lblPosX, 0, 1, 0.01, (v: number) => `${Math.round(v * 100)}%`],
                          ['y', ex.lblPosY, 0, 1, 0.01, (v: number) => `${Math.round(v * 100)}%`],
                          ['width', ex.lblWidth, 0.02, 1.5, 0.01, (v: number) => `${Math.round(v * 100)}%`],
                          ['height', ex.lblHeight, 0.02, 1.5, 0.01, (v: number) => `${Math.round(v * 100)}%`],
                          ['rotation', wb.lblRotation, -180, 180, 1, (v: number) => `${Math.round(v)}°`],
                          ['feather', ex.lblFeather, 0, 150, 1, (v: number) => `${Math.round(v)}`],
                          ['corners', ex.lblCorners, 0, 100, 1, (v: number) => `${Math.round(v)}%`],
                          ['erode', zh ? '腐蚀' : 'Erode', -50, 50, 1, (v: number) => `${Math.round(v)}`]
                        ] as const
                      ).map(([field, lbl, min, max, step, fmt]) => {
                        const rawVal =
                          field === 'rotation'
                            ? activeMaskItem.rotation ?? 0
                            : field === 'erode'
                              ? activeMaskItem.erode ?? 0
                              : activeMaskItem[field]
                        return (
                          <div key={field} className="param-row" style={{ gridTemplateColumns: '58px 1fr 44px 24px' }}>
                            <span style={{ color: 'var(--text-dim)', fontSize: 10.5 }}>{lbl}</span>
                            <input
                              type="range"
                              min={min}
                              max={max}
                              step={step}
                              value={rawVal}
                              onChange={(e) => updateMaskItem(activeMaskItem.id, { [field]: Number(e.target.value) })}
                              onMouseUp={onCommit}
                            />
                            <span className="param-val mono" style={{ fontSize: 10 }}>{fmt(rawVal)}</span>
                            <button
                              type="button"
                              className="tool-btn"
                              data-testid={`mask-kf-${field}`}
                              style={{ height: 18, fontSize: 9.5, padding: 0, justifyContent: 'center' }}
                              title={zh ? `为蒙版 ${field} 打关键帧` : `Keyframe mask ${field}`}
                              onClick={() => addQuickKeyframe(`mask:${activeMaskItem.id}.${field}`, rawVal)}
                            >
                              ◆
                            </button>
                          </div>
                        )
                      })}
                      <div className="param-row">
                        <span style={{ color: 'var(--text-dim)' }}>{ex.lblShadow}</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={activeMaskItem.shadow ?? 0}
                          onChange={(e) => updateMaskItem(activeMaskItem.id, { shadow: Number(e.target.value) })}
                          onMouseUp={onCommit}
                        />
                        <span className="param-val mono">{Math.round(activeMaskItem.shadow ?? 0)}</span>
                      </div>
                      <div className="inspector-subrow" style={{ marginTop: 4 }}>
                        <label className="inspector-check">
                          <input
                            type="checkbox"
                            checked={Boolean(activeMaskItem.keepOutside)}
                            onChange={(e) => updateMaskItem(activeMaskItem.id, { keepOutside: e.target.checked }, true)}
                          />
                          <span>{wb.lblInvertMask}</span>
                        </label>
                      </div>
                    </>
                  )}
                </>
              )}

              {masks.length === 0 && mask.on && (
                <>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblWidth}</span>
                    <input type="range" min={0.05} max={1.5} step={0.01} value={mask.width} onChange={(e) => updateMask({ width: Number(e.target.value) })} onMouseUp={onCommit} />
                    <ParamValueInput
                      value={Math.round(mask.width * 100)}
                      min={5}
                      max={150}
                      step={1}
                      display={`${Math.round(mask.width * 100)}%`}
                      language={language}
                      onChange={(v) => updateMask({ width: v / 100 })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblHeight}</span>
                    <input type="range" min={0.05} max={1.5} step={0.01} value={mask.height} onChange={(e) => updateMask({ height: Number(e.target.value) })} onMouseUp={onCommit} />
                    <ParamValueInput
                      value={Math.round(mask.height * 100)}
                      min={5}
                      max={150}
                      step={1}
                      display={`${Math.round(mask.height * 100)}%`}
                      language={language}
                      onChange={(v) => updateMask({ height: v / 100 })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblCorners}</span>
                    <input type="range" min={0} max={100} step={1} value={mask.corners} onChange={(e) => updateMask({ corners: Number(e.target.value) })} onMouseUp={onCommit} />
                    <ParamValueInput
                      value={Math.round(mask.corners)}
                      min={0}
                      max={100}
                      step={1}
                      display={`${Math.round(mask.corners)}%`}
                      language={language}
                      onChange={(v) => updateMask({ corners: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblFeather}</span>
                    <input type="range" min={0} max={150} step={1} value={mask.feather} onChange={(e) => updateMask({ feather: Number(e.target.value) })} onMouseUp={onCommit} />
                    <ParamValueInput
                      value={Math.round(mask.feather)}
                      min={0}
                      max={150}
                      step={1}
                      display={`${Math.round(mask.feather)}`}
                      language={language}
                      onChange={(v) => updateMask({ feather: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{wb.lblRotation}</span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={mask.rotation ?? 0}
                      onChange={(e) => updateMask({ rotation: Number(e.target.value) })}
                      onMouseUp={onCommit}
                    />
                    <ParamValueInput
                      value={Math.round(mask.rotation ?? 0)}
                      min={-180}
                      max={180}
                      step={1}
                      display={`${Math.round(mask.rotation ?? 0)}°`}
                      language={language}
                      onChange={(v) => updateMask({ rotation: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="param-row">
                    <span style={{ color: 'var(--text-dim)' }}>{ex.lblShadow}</span>
                    <input type="range" min={0} max={100} step={1} value={mask.shadow} onChange={(e) => updateMask({ shadow: Number(e.target.value) })} onMouseUp={onCommit} />
                    <ParamValueInput
                      value={Math.round(mask.shadow)}
                      min={0}
                      max={100}
                      step={1}
                      display={`${Math.round(mask.shadow)}`}
                      language={language}
                      onChange={(v) => updateMask({ shadow: v })}
                      onCommit={onCommit}
                    />
                  </div>
                  <div className="inspector-subrow" style={{ marginTop: 4 }}>
                    <label className="inspector-check">
                      <input
                        type="checkbox"
                        checked={Boolean(mask.keepOutside)}
                        onChange={(e) => {
                          updateMask({ keepOutside: e.target.checked })
                          onCommit()
                        }}
                      />
                      <span>{wb.lblInvertMask}</span>
                    </label>
                  </div>
                </>
              )}
            </div>
          </CollapsibleSection>

          {/* Standalone Drop Shadow (shared contract Clip.dropShadow) */}
          <CollapsibleSection
            id="dropShadow"
            title={wb.secDropShadow}
            language={language}
            modified={dropShadow.on}
            defaultOpen={false}
            onCopySection={() => copySection('dropShadow', dropShadow, wb.secDropShadow)}
            onPasteSection={() => {
              if (!effectSectionClipboard.dropShadow) return
              onUpdateClipLive({ dropShadow: JSON.parse(JSON.stringify(effectSectionClipboard.dropShadow)) })
              onCommit()
              onToast?.(language === 'zh-CN' ? `已粘贴 ${wb.secDropShadow}` : `Pasted ${wb.secDropShadow}`)
            }}
            canPasteSection={Boolean(effectSectionClipboard.dropShadow)}
            onResetSection={() => {
              onUpdateClipLive({
                dropShadow: { on: false, color: { r: 0, g: 0, b: 0, a: 1 }, opacity: 0.65, blur: 20, offsetX: 0, offsetY: 8 }
              })
              onCommit()
            }}
            headerRight={
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={dropShadow.on}
                  onChange={(e) => {
                    updateDropShadow({ on: e.target.checked })
                    onCommit()
                  }}
                />
                {ex.lblOn}
              </label>
            }
          >
            {dropShadow.on && (
              <>
                <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
                  <span style={{ color: 'var(--text-dim)' }}>{ex.lblColor}</span>
                  <input
                    type="color"
                    className="color-input-swatch"
                    value={rgbaToHex(dropShadow.color)}
                    onChange={(e) => {
                      updateDropShadow({ color: hexToRgba(e.target.value, 1) })
                      onCommit()
                    }}
                  />
                  <span className="param-val mono">{rgbaToHex(dropShadow.color)}</span>
                </div>
                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>{ex.lblOpacity}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={dropShadow.opacity}
                    onChange={(e) => updateDropShadow({ opacity: Number(e.target.value) })}
                    onMouseUp={onCommit}
                  />
                  <ParamValueInput
                    value={Math.round(dropShadow.opacity * 100)}
                    min={0}
                    max={100}
                    step={1}
                    display={`${Math.round(dropShadow.opacity * 100)}%`}
                    language={language}
                    onChange={(v) => updateDropShadow({ opacity: v / 100 })}
                    onCommit={onCommit}
                  />
                </div>
                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>{ex.lblBlur}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={dropShadow.blur}
                    onChange={(e) => updateDropShadow({ blur: Number(e.target.value) })}
                    onMouseUp={onCommit}
                  />
                  <ParamValueInput
                    value={Math.round(dropShadow.blur)}
                    min={0}
                    max={100}
                    step={1}
                    display={`${Math.round(dropShadow.blur)}`}
                    language={language}
                    onChange={(v) => updateDropShadow({ blur: v })}
                    onCommit={onCommit}
                  />
                </div>
                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>{wb.lblOffsetX}</span>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={1}
                    value={dropShadow.offsetX ?? 0}
                    onChange={(e) => updateDropShadow({ offsetX: Number(e.target.value) })}
                    onMouseUp={onCommit}
                  />
                  <ParamValueInput
                    value={Math.round(dropShadow.offsetX ?? 0)}
                    min={-100}
                    max={100}
                    step={1}
                    display={`${Math.round(dropShadow.offsetX ?? 0)}`}
                    language={language}
                    onChange={(v) => updateDropShadow({ offsetX: v })}
                    onCommit={onCommit}
                  />
                </div>
                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>{wb.lblOffsetY}</span>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={1}
                    value={dropShadow.offsetY ?? 8}
                    onChange={(e) => updateDropShadow({ offsetY: Number(e.target.value) })}
                    onMouseUp={onCommit}
                  />
                  <ParamValueInput
                    value={Math.round(dropShadow.offsetY ?? 8)}
                    min={-100}
                    max={100}
                    step={1}
                    display={`${Math.round(dropShadow.offsetY ?? 8)}`}
                    language={language}
                    onChange={(v) => updateDropShadow({ offsetY: v })}
                    onCommit={onCommit}
                  />
                </div>
              </>
            )}
          </CollapsibleSection>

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
            onCopySection={() => copySection('transform', tf, ex.secTransformZoom)}
            onPasteSection={() => {
              if (!effectSectionClipboard.transform) return
              onUpdateClipLive({ transform: clampTransformOffsets(JSON.parse(JSON.stringify(effectSectionClipboard.transform)), hasFreeCropFreedom) })
              onCommit()
              onToast?.(language === 'zh-CN' ? `已粘贴 ${ex.secTransformZoom}` : `Pasted ${ex.secTransformZoom}`)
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
                  const pkgManifest = resolveFxPackage(item.kind)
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
                          onClick={() => addQuickKeyframe(`fx:${item.id}.intensity`, intensity)}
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
      )}

      {/* Wave 2: Universal Cubic Bezier Keyframe Curve Editor (9 properties) */}
      {(sectionGroup === 'all' || sectionGroup === 'video') && (
        <CollapsibleSection
          id="keyframes"
          title={zh ? `贝塞尔关键帧 (${keyframeCountTotal})` : `Bezier Keyframes (${keyframeCountTotal})`}
          language={language}
          modified={keyframeCountTotal > 0}
          defaultOpen={keyframeCountTotal > 0}
          onResetSection={() => {
            onUpdateClipLive({ keyframes: undefined })
            onCommit()
          }}
        >
          <KeyframeEditor
            clip={clip}
            language={language}
            playheadSec={playheadSec}
            selectedPropKey={selectedKfProp}
            onSelectPropKey={setSelectedKfProp}
            onUpdateKeyframesLive={(next) => onUpdateClipLive({ keyframes: next })}
            onCommit={onCommit}
          />
        </CollapsibleSection>
      )}

      {/* Speed (10% - 5000% log slider) & 76pt SpeedRamp Curve + WSOLA Pitch Preservation */}
      {(clip.kind === 'video' || clip.kind === 'audio') &&
        (sectionGroup === 'all' || sectionGroup === 'speed') && (
        <CollapsibleSection
          id="speed"
          title={ex.secSpeedRamp}
          language={language}
          modified={speedModified}
          onCopySection={() =>
            copySection('speed', { speed: clip.speed, ramp: clip.ramp, preservePitch: clip.preservePitch }, ex.secSpeedRamp)
          }
          onPasteSection={() => {
            if (!effectSectionClipboard.speed) return
            applyRetime(JSON.parse(JSON.stringify(effectSectionClipboard.speed)), false)
            onToast?.(language === 'zh-CN' ? `已粘贴 ${ex.secSpeedRamp}` : `Pasted ${ex.secSpeedRamp}`)
          }}
          canPasteSection={Boolean(effectSectionClipboard.speed)}
          onResetSection={() => {
            applyRetime({ speed: 1, ramp: undefined, preservePitch: true }, false)
          }}
          headerRight={
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(ramp)}
                onChange={(e) => {
                  if (e.target.checked) {
                    const s0 = clip.sourceStart
                    const sr: SpeedRamp = {
                      inFrom: s0,
                      inTo: s0 + rampSpan * 0.25,
                      outFrom: s0 + rampSpan * 0.75,
                      outTo: s0 + rampSpan,
                      startSpeed: 1.0,
                      endSpeed: 1.0
                    }
                    applyRetime({ ramp: sr }, false)
                  } else {
                    applyRetime({ ramp: undefined }, false)
                  }
                }}
              />
              {ex.lblRamp}
            </label>
          }
        >
          <div className="param-row">
            <span style={{ color: 'var(--text-dim)' }}>{ex.lblSpeed}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.005}
              value={speedToLogSlider(clip.speed)}
              onChange={(e) => applyRetime({ speed: logSliderToSpeed(Number(e.target.value)) }, true)}
              onMouseUp={onCommit}
            />
            <ParamValueInput
              value={Math.round(clip.speed * 100)}
              min={10}
              max={5000}
              step={5}
              display={`${Math.round(clip.speed * 100)}%`}
              language={language}
              parseDisplay={(raw) => {
                const s = raw.trim().toLowerCase()
                if (s.endsWith('x') || s.endsWith('×')) {
                  const n = Number(s.slice(0, -1))
                  return Number.isFinite(n) ? n * 100 : null
                }
                const n = Number(s.replace(/%$/, ''))
                return Number.isFinite(n) ? n : null
              }}
              onChange={(pct) => applyRetime({ speed: Math.max(SPEED_MIN, Math.min(SPEED_MAX, pct / 100)) }, true)}
              onCommit={onCommit}
            />
          </div>
          <div className="inspector-subrow" style={{ marginTop: 4, marginBottom: 4 }}>
            <label className="inspector-check">
              <input
                type="checkbox"
                checked={clip.preservePitch !== false}
                onChange={(e) => {
                  applyRetime({ preservePitch: e.target.checked }, false)
                }}
              />
              <span>{ex.lblPreservePitch}</span>
            </label>
          </div>
          {/* Wave 5: 6 Speed Ramp Curve Presets */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 6 }}>
            {SPEED_RAMP_PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                data-testid={`speed-preset-${pr.id}`}
                className={`tool-btn ${ramp?.preset === pr.id ? 'active' : ''}`}
                style={{ height: 21, fontSize: 10, justifyContent: 'center', padding: '0 4px' }}
                onClick={() => {
                  const nextRamp = buildSpeedRampFromPreset(pr.id, clip.sourceStart, rampSpan)
                  setSelectedRampIdx(null)
                  applyRetime({ ramp: nextRamp }, false)
                }}
              >
                {zh ? pr.nameZh : pr.nameEn}
              </button>
            ))}
          </div>
          {clip.freeze && (
            <div style={{ fontSize: 10, color: '#f5c542', marginBottom: 4 }}>
              {zh ? '当前片段为定格帧（Freeze），取消定格后变速曲线生效。' : 'Clip is frozen; unfreeze to hear/see speed ramp playback.'}
            </div>
          )}
          {ramp && (() => {
            const ensureCurvePoints = (): SpeedCurvePoint[] => {
              if (ramp.curvePoints && ramp.curvePoints.length >= 2) {
                return [...ramp.curvePoints].sort((a, b) => a.timeNorm - b.timeNorm)
              }
              const s0 = clip.sourceStart
              const sp = Math.max(0.1, rampSpan)
              return [
                { timeNorm: Math.max(0, Math.min(1, (ramp.inFrom - s0) / sp)), speed: ramp.startSpeed, smooth: true },
                { timeNorm: Math.max(0, Math.min(1, (ramp.inTo - s0) / sp)), speed: clip.speed, smooth: true },
                { timeNorm: Math.max(0, Math.min(1, (ramp.outFrom - s0) / sp)), speed: clip.speed, smooth: true },
                { timeNorm: Math.max(0, Math.min(1, (ramp.outTo - s0) / sp)), speed: ramp.endSpeed, smooth: true }
              ]
            }
            const curvePts = ensureCurvePoints()
            const freeHandles: CurveHandle[] = curvePts.map((pt, idx) => ({
              id: String(idx),
              x: pt.timeNorm,
              y: speedToNorm(pt.speed),
              smooth: pt.smooth
            }))
            const selCurvePt = selectedRampIdx !== null ? curvePts[selectedRampIdx] ?? null : null
            const allSmooth = curvePts.every((p) => p.smooth)

            const commitCurvePoints = (nextPts: SpeedCurvePoint[], live: boolean): void => {
              const sorted = [...nextPts]
                .map((p) => ({
                  ...p,
                  timeNorm: Math.max(0, Math.min(1, Number(p.timeNorm.toFixed(4)))),
                  speed: Math.max(0.1, Math.min(10, Number(p.speed.toFixed(3))))
                }))
                .sort((a, b) => a.timeNorm - b.timeNorm)
              const nextRamp: SpeedRamp = {
                ...ramp,
                inFrom: clip.sourceStart,
                outTo: clip.sourceStart + rampSpan,
                startSpeed: sorted[0]?.speed ?? 1,
                endSpeed: sorted[sorted.length - 1]?.speed ?? 1,
                preset: undefined,
                curvePoints: sorted
              }
              applyRetime({ ramp: nextRamp }, live)
            }

            return (
              <>
                <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                  <button
                    type="button"
                    data-testid="speed-curve-smooth-toggle"
                    className={`tool-btn ${(selCurvePt ? selCurvePt.smooth : allSmooth) ? 'active' : ''}`}
                    style={{ flex: 1, height: 20, fontSize: 10, justifyContent: 'center' }}
                    onClick={() => {
                      if (selCurvePt && selectedRampIdx !== null) {
                        const next = curvePts.map((p, i) => (i === selectedRampIdx ? { ...p, smooth: !p.smooth } : p))
                        commitCurvePoints(next, false)
                      } else {
                        const targetSmooth = !allSmooth
                        commitCurvePoints(curvePts.map((p) => ({ ...p, smooth: targetSmooth })), false)
                      }
                    }}
                  >
                    {(selCurvePt ? selCurvePt.smooth : allSmooth)
                      ? (zh ? '〜 平滑 (Smooth)' : '〜 Smooth')
                      : (zh ? '⟋ 直线 (Linear)' : '⟋ Linear')}
                  </button>
                  <button
                    type="button"
                    data-testid="speed-curve-add-point"
                    className="tool-btn"
                    style={{ height: 20, fontSize: 10, padding: '0 6px' }}
                    onClick={() => {
                      const tNorm = clipPlayheadNorm ?? 0.5
                      const next = [...curvePts, { timeNorm: tNorm, speed: clip.speed || 1, smooth: true }]
                      commitCurvePoints(next, false)
                    }}
                  >
                    + {zh ? '加点' : 'Pt'}
                  </button>
                  {selCurvePt && selectedRampIdx !== null && curvePts.length > 2 && (
                    <button
                      type="button"
                      data-testid="speed-curve-delete-point"
                      className="tool-btn"
                      style={{ height: 20, fontSize: 10, padding: '0 6px', color: '#ff6b5b' }}
                      onClick={() => {
                        const next = curvePts.filter((_, i) => i !== selectedRampIdx)
                        setSelectedRampIdx(null)
                        commitCurvePoints(next, false)
                      }}
                    >
                      {zh ? '删点' : 'Del'}
                    </button>
                  )}
                </div>
                <CurveEditor
                  testId="speed-curve-editor"
                  height={84}
                  handles={freeHandles}
                  smooth={allSmooth}
                  baselineY={speedToNorm(1.0)}
                  yLabels={['4.0×', '0.25×']}
                  playheadNorm={clipPlayheadNorm}
                  selectedHandleId={selectedRampIdx !== null ? String(selectedRampIdx) : null}
                  onSelectHandle={(id) => setSelectedRampIdx(id !== null ? Number(id) : null)}
                  onAddPoint={(nx, ny) => {
                    const next = [...curvePts, { timeNorm: nx, speed: normToSpeed(ny), smooth: allSmooth }]
                    commitCurvePoints(next, false)
                  }}
                  onDeletePoint={(id) => {
                    const idx = Number(id)
                    if (curvePts.length <= 2 || !Number.isFinite(idx)) return
                    const next = curvePts.filter((_, i) => i !== idx)
                    setSelectedRampIdx(null)
                    commitCurvePoints(next, false)
                  }}
                  onChange={(id, nx, ny) => {
                    const idx = Number(id)
                    if (!Number.isFinite(idx) || !curvePts[idx]) return
                    const sp = normToSpeed(ny)
                    const next = curvePts.map((pt, i) => (i === idx ? { ...pt, timeNorm: nx, speed: sp } : pt))
                    commitCurvePoints(next, true)
                  }}
                  onCommit={onCommit}
                />
                <div className="mono" style={{ fontSize: 9.5, color: 'var(--text-faint)', marginTop: 3 }}>
                  {zh ? '点击曲线空白处加点 · 右键节点删除 · 拖拽塑形' : 'Click canvas to add · Right-click node to delete · Drag to shape'}
                </div>
              </>
            )
          })()}
        </CollapsibleSection>
      )}

      {/* Dual-Stem Vocal Separation (Vocals / Accompaniment Sliders + Export Stems) */}
      {hasAudio && (sectionGroup === 'all' || sectionGroup === 'audio') && (
        <CollapsibleSection
          id="voiceIso"
          title={ex.secVoiceIso}
          language={language}
          modified={voiceIso.on}
          defaultOpen={true}
          onCopySection={() => copySection('voiceIsolation', voiceIso, ex.secVoiceIso)}
          onPasteSection={() => {
            if (!effectSectionClipboard.voiceIsolation) return
            onUpdateClipLive({ voiceIsolation: { ...effectSectionClipboard.voiceIsolation } })
            onCommit()
            onToast?.(language === 'zh-CN' ? `已粘贴 ${ex.secVoiceIso}` : `Pasted ${ex.secVoiceIso}`)
          }}
          canPasteSection={Boolean(effectSectionClipboard.voiceIsolation)}
          onResetSection={() => {
            onUpdateClipLive({ voiceIsolation: { on: false, amount: 85, vocalGain: 100, backgroundGain: 15, sepMode: 'custom' } })
            onCommit()
          }}
          headerRight={
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={voiceIso.on}
                onChange={(e) => {
                  onUpdateClipLive({ voiceIsolation: { ...voiceIso, on: e.target.checked } })
                  onCommit()
                }}
              />
              {ex.lblOn}
            </label>
          }
        >
          <div data-testid="voice-isolation-section">
            <div className="param-row" style={{ gridTemplateColumns: '64px 1fr', marginBottom: 6 }}>
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '分离引擎' : 'Engine'}</span>
              <select
                data-testid="stem-engine-select"
                className="search-box"
                style={{ margin: 0, height: 22, fontSize: 10.5, padding: '0 4px' }}
                value={voiceIso.stemEngine ?? 'auto'}
                onChange={(e) => {
                  const nextEngine = e.target.value as StemEngineKind
                  onUpdateClipLive({
                    voiceIsolation: {
                      ...voiceIso,
                      on: true,
                      stemEngine: nextEngine === 'auto' ? undefined : nextEngine
                    }
                  })
                  onCommit()
                }}
              >
                <option value="auto">
                  {zh ? 'Auto (优先 Spleeter FP16 ONNX)' : 'Auto (Prefer Spleeter FP16 ONNX)'}
                </option>
                <option value="spleeter">Spleeter 2-stems FP16</option>
                <option value="dsp">{zh ? '7-Stage 高精度 DSP' : '7-Stage Precision DSP'}</option>
              </select>
            </div>
            {voiceIso.on && (
              <>
                {enhanceProg && enhanceProg.active && (
                  <div style={{ marginBottom: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dim)', marginBottom: 2 }}>
                      <span>{enhanceProg.stage || (language === 'zh-CN' ? '语音分离处理中…' : 'Enhancing voice…')}</span>
                      <span className="mono">{Math.round(enhanceProg.progress * 100)}%</span>
                    </div>
                    <div style={{ height: 4, borderRadius: 2, background: 'var(--stroke)', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.max(4, Math.round(enhanceProg.progress * 100))}%`,
                          background: 'var(--accent)',
                          transition: 'width 120ms linear'
                        }}
                      />
                    </div>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                  <button
                    type="button"
                    data-testid="voice-sep-mode-vocals_only"
                    className={`tool-btn ${voiceIso.sepMode === 'vocals_only' ? 'active' : ''}`}
                    style={{ flex: 1, height: 21, fontSize: 10, justifyContent: 'center' }}
                    onClick={() => {
                      onUpdateClipLive({
                        voiceIsolation: { ...voiceIso, on: true, sepMode: 'vocals_only', vocalGain: 100, backgroundGain: 0 }
                      })
                      onCommit()
                    }}
                  >
                    {zh ? '仅保留人声' : 'Vocals Only'}
                  </button>
                  <button
                    type="button"
                    data-testid="voice-sep-mode-remove_vocals"
                    className={`tool-btn ${voiceIso.sepMode === 'remove_vocals' ? 'active' : ''}`}
                    style={{ flex: 1, height: 21, fontSize: 10, justifyContent: 'center' }}
                    onClick={() => {
                      onUpdateClipLive({
                        voiceIsolation: { ...voiceIso, on: true, sepMode: 'remove_vocals', vocalGain: 0, backgroundGain: 100 }
                      })
                      onCommit()
                    }}
                  >
                    {zh ? '消除人声(伴奏)' : 'Remove Vocals'}
                  </button>
                </div>
                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>{zh ? '人声音量' : 'Vocal Gain'}</span>
                  <input
                    type="range"
                    data-testid="vocal-gain-slider"
                    min={0}
                    max={200}
                    step={1}
                    value={voiceIso.vocalGain ?? 100}
                    onChange={(e) =>
                      onUpdateClipLive({
                        voiceIsolation: {
                          ...voiceIso,
                          on: true,
                          sepMode: 'custom',
                          vocalGain: Number(e.target.value)
                        }
                      })
                    }
                    onMouseUp={onCommit}
                  />
                  <span className="param-val mono">{Math.round(voiceIso.vocalGain ?? 100)}%</span>
                </div>
                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>{zh ? '伴奏音量' : 'BG Gain'}</span>
                  <input
                    type="range"
                    data-testid="background-gain-slider"
                    min={0}
                    max={200}
                    step={1}
                    value={voiceIso.backgroundGain ?? 15}
                    onChange={(e) =>
                      onUpdateClipLive({
                        voiceIsolation: {
                          ...voiceIso,
                          on: true,
                          sepMode: 'custom',
                          backgroundGain: Number(e.target.value)
                        }
                      })
                    }
                    onMouseUp={onCommit}
                  />
                  <span className="param-val mono">{Math.round(voiceIso.backgroundGain ?? 15)}%</span>
                </div>
                <div className="param-row">
                  <span style={{ color: 'var(--text-dim)' }}>{ex.lblAmount}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={voiceIso.amount}
                    onChange={(e) => onUpdateClipLive({ voiceIsolation: { ...voiceIso, on: true, amount: Number(e.target.value) } })}
                    onMouseUp={onCommit}
                  />
                  <ParamValueInput
                    value={Math.round(voiceIso.amount)}
                    min={0}
                    max={100}
                    step={1}
                    display={`${Math.round(voiceIso.amount)}%`}
                    language={language}
                    onChange={(v) => onUpdateClipLive({ voiceIsolation: { ...voiceIso, on: true, amount: v } })}
                    onCommit={onCommit}
                  />
                </div>
                <button
                  type="button"
                  data-testid="btn-export-stems"
                  className="tool-btn"
                  style={{ width: '100%', height: 24, fontSize: 10.5, justifyContent: 'center', marginTop: 4 }}
                  disabled={stemsBusy}
                  onClick={() => void handleExportStems()}
                >
                  {stemsBusy ? (zh ? '分离双轨中…' : 'Separating stems…') : (zh ? '⎇ 导出人声 / 伴奏双轨到时间线' : '⎇ Export Dual Stems to Timeline')}
                </button>
              </>
            )}
          </div>
        </CollapsibleSection>
      )}

      {/* Declarative Audio FX Packages (shown on Audio tab when audio package items are attached) */}
      {hasAudio &&
        (sectionGroup === 'all' || sectionGroup === 'audio') &&
        fxStack.some((item) => resolveFxPackage(item.kind)?.kind === 'audio') && (
          <CollapsibleSection
            id="audio-fx-packages"
            title={zh ? '音频扩展特效包 (Audio FX)' : 'Declarative Audio FX Packages'}
            language={language}
            modified={fxStack.some((item) => resolveFxPackage(item.kind)?.kind === 'audio' && item.enabled !== false)}
            defaultOpen={true}
          >
            <div className="fx-stack-list" data-testid="audio-fx-packages-list">
              {fxStack
                .filter((item) => resolveFxPackage(item.kind)?.kind === 'audio')
                .map((item) => {
                  const pkgManifest = resolveFxPackage(item.kind)!
                  const enabled = item.enabled !== false
                  const intensity = item.intensity ?? 1.0
                  return (
                    <div key={item.id} className={`fx-stack-row${enabled ? '' : ' muted'}`}>
                      <div className="fx-stack-row-head">
                        <label className="inspector-check" style={{ gap: 5, flex: 1, minWidth: 0 }}>
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) => updateFxItem(item.id, { enabled: e.target.checked }, true)}
                          />
                          <span style={{ fontWeight: 500, fontSize: 11 }}>
                            {zh ? pkgManifest.nameZh || pkgManifest.name : pkgManifest.name}
                          </span>
                          <span className="fx-pkg-kind-badge mono is-audio">AUDIO</span>
                        </label>
                        <button
                          type="button"
                          className="tool-btn"
                          style={{ height: 17, fontSize: 10, padding: '0 4px', color: '#ff6b5b' }}
                          onClick={() => removeFxItem(item.id)}
                          title={zh ? '移除音频包' : 'Remove Audio FX'}
                        >
                          ×
                        </button>
                      </div>
                      <div className="param-row" style={{ marginTop: 2, gridTemplateColumns: '64px 1fr 44px' }}>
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
                      </div>
                      {pkgManifest.params.length > 0 && (
                        <div className="fx-pkg-dynamic-params" data-testid={`fx-pkg-params-${pkgManifest.id}`}>
                          {pkgManifest.params.map((param) => {
                            const curVal =
                              typeof item.params?.[param.id] === 'number' && Number.isFinite(item.params[param.id])
                                ? item.params[param.id]
                                : param.defaultValue
                            const pLabel = zh ? param.labelZh || param.label : param.label
                            const decimals = param.step >= 1 ? 0 : param.step >= 0.1 ? 1 : 2
                            return (
                              <div key={param.id} className="param-row" style={{ gridTemplateColumns: '64px 1fr 44px' }}>
                                <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>{pLabel}</span>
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
          </CollapsibleSection>
        )}

      {/* One-Click Voice Clean & 8 Fun Voice FX Presets */}
      {hasAudio && (sectionGroup === 'all' || sectionGroup === 'audio') && (
        <CollapsibleSection
          id="voiceFx"
          title={zh ? '一键人声净化 · 趣味变声' : 'Voice Clean · 8 Voice FX'}
          language={language}
          modified={Boolean(voiceFx.enabled && (voiceFx.oneClickClean || voiceFx.preset !== 'none'))}
          defaultOpen={false}
          onResetSection={() => {
            onUpdateClipLive({ voiceFx: undefined })
            onCommit()
          }}
          headerRight={
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                data-testid="voice-fx-toggle"
                checked={voiceFx.enabled}
                onChange={(e) => updateVoiceFx({ enabled: e.target.checked }, true)}
              />
              {ex.lblOn}
            </label>
          }
        >
          <div data-testid="voice-fx-section">
            <div className="inspector-subrow" style={{ marginBottom: 6 }}>
              <label className="inspector-check">
                <input
                  type="checkbox"
                  data-testid="voice-clean-toggle"
                  checked={Boolean(voiceFx.oneClickClean)}
                  onChange={(e) =>
                    updateVoiceFx({
                      enabled: e.target.checked ? true : voiceFx.enabled,
                      oneClickClean: e.target.checked
                    }, true)
                  }
                />
                <span>{zh ? '✨ 一键人声净化 (去混响降噪+清晰EQ)' : '✨ One-Click Voice Clean'}</span>
              </label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 6 }}>
              {VOICE_FX_PRESETS.map((vf) => (
                <button
                  key={vf.id}
                  type="button"
                  data-testid={`voice-fx-${vf.id}`}
                  className={`tool-btn ${voiceFx.preset === vf.id ? 'active' : ''}`}
                  style={{ height: 22, fontSize: 10, justifyContent: 'center', padding: '0 4px' }}
                  onClick={() =>
                    updateVoiceFx({
                      enabled: vf.id !== 'none' || Boolean(voiceFx.oneClickClean),
                      preset: vf.id
                    }, true)
                  }
                >
                  {zh ? vf.nameZh : vf.nameEn}
                </button>
              ))}
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '效果强度' : 'Intensity'}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={voiceFx.intensity}
                onChange={(e) => updateVoiceFx({ enabled: true, intensity: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <span className="param-val mono">{Math.round(voiceFx.intensity)}%</span>
            </div>
            <div className="param-row">
              <span style={{ color: 'var(--text-dim)' }}>{zh ? '音调微调' : 'Pitch'}</span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={voiceFx.pitchSemitones ?? 0}
                onChange={(e) => updateVoiceFx({ enabled: true, pitchSemitones: Number(e.target.value) })}
                onMouseUp={onCommit}
              />
              <span className="param-val mono">{(voiceFx.pitchSemitones ?? 0) > 0 ? `+${voiceFx.pitchSemitones}` : voiceFx.pitchSemitones ?? 0} st</span>
            </div>
          </div>
        </CollapsibleSection>
      )}
    </>
  )
})

InspectorEffects.displayName = 'InspectorEffects'
