// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type { NamedLayoutId } from '../../../shared/wave2Catalog'
import type { AppLanguage } from '../i18n'
import type {
  Clip,
  ColorGrade,
  FxPackageManifest,
  ScopeMode,
  SpeedRamp
} from '../types/project'
import { CollapsibleSection } from './InspectorPrimitives'
import { KeyframeEditor } from './KeyframeEditor'
import { InspectorAudioFxSection } from './inspector/InspectorAudioFxSection'
import { InspectorColorGradeSection } from './inspector/InspectorColorGradeSection'
import { InspectorMatteMasksSection } from './inspector/InspectorMatteMasksSection'
import { InspectorSpeedSection } from './inspector/InspectorSpeedSection'
import { InspectorTransformFxSection } from './inspector/InspectorTransformFxSection'
import {
  effectSectionClipboard,
  type CopyEffectSectionFn
} from './inspector/inspectorEffectsUtils'

export interface InspectorEffectsProps {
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
  const zh = language === 'zh-CN'
  const [selectedKfProp, setSelectedKfProp] = useState<string>('scale')
  const [clipboardVer, setClipboardVer] = useState(0)

  const isVisual = clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'solid'
  const hasAudio = clip.kind === 'video' || clip.kind === 'audio'

  const fxPackageMap = useMemo(() => {
    const map = new Map<string, FxPackageManifest>()
    for (const pkg of fxPackages) {
      if (pkg?.id) map.set(pkg.id, pkg)
    }
    return map
  }, [fxPackages])

  const copySection: CopyEffectSectionFn = useCallback(
    (key, value, label) => {
      effectSectionClipboard[key] = JSON.parse(JSON.stringify(value))
      setClipboardVer((v) => v + 1)
      onToast?.(zh ? `已复制 ${label}` : `Copied ${label}`)
    },
    [onToast, zh]
  )

  const applyRetime = useCallback(
    (
      patch: { speed?: number; ramp?: SpeedRamp | undefined; preservePitch?: boolean },
      live = true
    ): void => {
      if (onRetimeClips) {
        onRetimeClips(patch, live)
      } else {
        onUpdateClipLive(patch)
        if (!live) onCommit()
      }
    },
    [onCommit, onRetimeClips, onUpdateClipLive]
  )

  const tf = clip.transform
  const hasActiveCurve = Boolean(
    tf?.zoom || tf?.xMove || tf?.yMove || clip.ramp || (clip.keyframes && Object.keys(clip.keyframes).length > 0)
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

  const addQuickKeyframe = useCallback(
    (propKey: string, val: number): void => {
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
    },
    [clip.duration, clip.keyframes, clip.start, onCommit, onToast, onUpdateClipLive, playheadSec, zh]
  )

  const keyframeCountTotal = Object.values(clip.keyframes ?? {}).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  )

  return (
    <>
      {isVisual && (sectionGroup === 'all' || sectionGroup === 'adjust') && (
        <InspectorColorGradeSection
          clip={clip}
          grade={grade}
          language={language}
          scopeMode={scopeMode}
          clipboardVer={clipboardVer}
          onScopeModeChange={onScopeModeChange}
          onUpdateGrade={onUpdateGrade}
          onUpdateClipLive={onUpdateClipLive}
          onCommit={onCommit}
          onCopySection={copySection}
          onToast={onToast}
          onOpenGallery={onOpenGallery}
        />
      )}

      {isVisual && (sectionGroup === 'all' || sectionGroup === 'video') && (
        <>
          <InspectorMatteMasksSection
            clip={clip}
            language={language}
            clipboardVer={clipboardVer}
            interactiveMattePickMode={interactiveMattePickMode}
            interactiveMattePositive={interactiveMattePositive}
            onUpdateClipLive={onUpdateClipLive}
            onCommit={onCommit}
            onCopySection={copySection}
            onAddQuickKeyframe={addQuickKeyframe}
            onToast={onToast}
            onApplyRoomJson={onApplyRoomJson}
            onToggleInteractiveMattePickMode={onToggleInteractiveMattePickMode}
            onInteractiveMattePositiveChange={onInteractiveMattePositiveChange}
          />
          <InspectorTransformFxSection
            clip={clip}
            language={language}
            clipboardVer={clipboardVer}
            clipPlayheadNorm={clipPlayheadNorm}
            fxPackageMap={fxPackageMap}
            onUpdateClipLive={onUpdateClipLive}
            onCommit={onCommit}
            onCopySection={copySection}
            onAddQuickKeyframe={addQuickKeyframe}
            onToast={onToast}
            onOpenGallery={onOpenGallery}
            onApplyNamedLayout={onApplyNamedLayout}
            onRunAutoReframe={onRunAutoReframe}
            onRunObjectTrack={onRunObjectTrack}
            onApplyRoomJson={onApplyRoomJson}
          />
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
          <InspectorSpeedSection
            clip={clip}
            language={language}
            clipboardVer={clipboardVer}
            clipPlayheadNorm={clipPlayheadNorm}
            onApplyRetime={applyRetime}
            onCommit={onCommit}
            onCopySection={copySection}
            onToast={onToast}
          />
        )}

      {/* Dual-Stem Vocal Separation, Declarative Audio FX Packages & Voice Clean/FX */}
      {hasAudio && (sectionGroup === 'all' || sectionGroup === 'audio') && (
        <InspectorAudioFxSection
          clip={clip}
          language={language}
          clipboardVer={clipboardVer}
          fxPackageMap={fxPackageMap}
          onUpdateClipLive={onUpdateClipLive}
          onCommit={onCommit}
          onCopySection={copySection}
          onToast={onToast}
          onApplyRoomJson={onApplyRoomJson}
        />
      )}
    </>
  )
})

InspectorEffects.displayName = 'InspectorEffects'
