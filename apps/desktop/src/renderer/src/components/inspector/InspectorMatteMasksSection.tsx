// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import { MASK_BLEND_MODE_DEFS, MASK_SHAPE_DEFS } from '../../../../shared/wave2Catalog'
import type { AppLanguage } from '../../i18n'
import { getExtraTranslations } from '../../i18nExtra'
import { getWaveBTranslations } from '../../i18nWaveB'
import {
  makeUuid,
  type ChromaKey,
  type Clip,
  type ClipMask,
  type ClipMaskItem,
  type DropShadow,
  type InteractiveMatteConfig,
  type InteractiveMatteEngine,
  type InteractiveMattePointTrack,
  type MaskBlendMode,
  type MaskShape,
  type PortraitMatte
} from '../../types/project'
import { CollapsibleSection, ParamValueInput } from '../InspectorPrimitives'
import { hexToRgba, rgbaToHex } from '../InspectorTextSolid'
import { effectSectionClipboard, type CopyEffectSectionFn } from './inspectorEffectsUtils'

export interface InspectorMatteMasksSectionProps {
  clip: Clip
  language: AppLanguage
  clipboardVer: number
  interactiveMattePickMode: boolean
  interactiveMattePositive: boolean
  onUpdateClipLive: (patch: Partial<Clip>) => void
  onCommit: () => void
  onCopySection: CopyEffectSectionFn
  onAddQuickKeyframe: (propKey: string, val: number) => void
  onToast?: (msg: string) => void
  onApplyRoomJson?: (roomJson: string, toastMsg?: string) => void
  onToggleInteractiveMattePickMode?: (next?: boolean) => void
  onInteractiveMattePositiveChange?: (positive: boolean) => void
}

export const InspectorMatteMasksSection: React.FC<InspectorMatteMasksSectionProps> = React.memo(({
  clip,
  language,
  clipboardVer: _clipboardVer,
  interactiveMattePickMode,
  interactiveMattePositive,
  onUpdateClipLive,
  onCommit,
  onCopySection,
  onAddQuickKeyframe,
  onToast,
  onApplyRoomJson,
  onToggleInteractiveMattePickMode,
  onInteractiveMattePositiveChange
}) => {
  const ex = getExtraTranslations(language)
  const wb = getWaveBTranslations(language)
  const zh = language === 'zh-CN'
  const ja = language === 'ja'
  const ko = language === 'ko'

  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null)
  const [newMaskShape, setNewMaskShape] = useState<MaskShape>('rectangle')
  const [matteTrackBusy, setMatteTrackBusy] = useState(false)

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
  const dropShadow: DropShadow = {
    on: clip.dropShadow?.on ?? false,
    color: clip.dropShadow?.color ?? { r: 0, g: 0, b: 0, a: 1 },
    opacity: clip.dropShadow?.opacity ?? 0.65,
    blur: clip.dropShadow?.blur ?? 20,
    offsetX: clip.dropShadow?.offsetX ?? 0,
    offsetY: clip.dropShadow?.offsetY ?? (clip.dropShadow?.distance ?? 8)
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

  return (
    <>
      {/* Green / Blue Screen Chroma Key V2 */}
      <CollapsibleSection
        id="chroma"
        title={ex.secChromaKey}
        language={language}
        modified={chroma.on}
        defaultOpen={false}
        onCopySection={() => onCopySection('greenScreen', chroma, ex.secChromaKey)}
        onPasteSection={() => {
          if (!effectSectionClipboard.greenScreen) return
          onUpdateClipLive({ greenScreen: { ...effectSectionClipboard.greenScreen } })
          onCommit()
          onToast?.(zh ? `已粘贴 ${ex.secChromaKey}` : `Pasted ${ex.secChromaKey}`)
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
            onCopySection(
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
            onCopySection(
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
        onCopySection={() => onCopySection('mask', mask, ex.secMask)}
        onPasteSection={() => {
          if (!effectSectionClipboard.mask) return
          onUpdateClipLive({ mask: { ...effectSectionClipboard.mask } })
          onCommit()
          onToast?.(zh ? `已粘贴 ${ex.secMask}` : `Pasted ${ex.secMask}`)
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
                          onClick={() => onAddQuickKeyframe(`mask:${activeMaskItem.id}.${field}`, rawVal)}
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
        onCopySection={() => onCopySection('dropShadow', dropShadow, wb.secDropShadow)}
        onPasteSection={() => {
          if (!effectSectionClipboard.dropShadow) return
          onUpdateClipLive({ dropShadow: JSON.parse(JSON.stringify(effectSectionClipboard.dropShadow)) })
          onCommit()
          onToast?.(zh ? `已粘贴 ${wb.secDropShadow}` : `Pasted ${wb.secDropShadow}`)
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
    </>
  )
})
InspectorMatteMasksSection.displayName = 'InspectorMatteMasksSection'
