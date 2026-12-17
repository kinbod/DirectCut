// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import {
  IN_OUT_MOTION_PRESETS,
  LOOP_MOTION_PRESETS,
  restPose,
  sampleMotionCardFrames,
  type ClipMotion,
  type MotionPose,
  type MotionSlot
} from '../../../shared/clipMotion'

export type MotionSlotTab = 'in' | 'out' | 'loop'

interface MotionCardProps {
  slotTab: MotionSlotTab
  presetId: string
  label: string
  zh: boolean
  selected: boolean
  isNone?: boolean
  thumbUrl?: string | null
  compact?: boolean
  onSelect: () => void
}

function poseToCardStyle(p: MotionPose): React.CSSProperties {
  const tx = (p.dx * 100).toFixed(2)
  const ty = (p.dy * 100).toFixed(2)
  const sx = Math.max(0.02, p.scale * p.sx).toFixed(3)
  const sy = Math.max(0.02, p.scale * p.sy).toFixed(3)
  const rot = p.rotation.toFixed(1)
  const blurPx = (p.blur * 5.0).toFixed(2)
  return {
    transform: `translate(${tx}%, ${ty}%) scale(${sx}, ${sy}) rotate(${rot}deg)`,
    opacity: Math.max(0, Math.min(1, p.opacity)),
    filter: p.blur > 0.01 ? `blur(${blurPx}px)` : undefined
  }
}

const LiveMotionCard: React.FC<MotionCardProps> = ({
  slotTab,
  presetId,
  label,
  zh,
  selected,
  isNone = false,
  thumbUrl,
  compact = false,
  onSelect
}) => {
  const [hovered, setHovered] = useState(false)
  const [frameIdx, setFrameIdx] = useState(0)

  const sample = useMemo(() => {
    if (isNone) return null
    return sampleMotionCardFrames(slotTab, presetId, 30)
  }, [isNone, slotTab, presetId])

  const playing = !isNone && Boolean(sample) && (hovered || selected)

  useEffect(() => {
    if (!playing || !sample || sample.frames.length === 0) {
      setFrameIdx(0)
      return
    }
    setFrameIdx(0)
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % sample.frames.length)
    }, 33)
    return () => window.clearInterval(timer)
  }, [playing, sample])

  const pose: MotionPose = useMemo(() => {
    if (isNone || !sample) return restPose()
    return playing ? (sample.frames[frameIdx % sample.frames.length] ?? sample.still) : sample.still
  }, [isNone, sample, playing, frameIdx])

  const boxSize = compact ? 58 : 78

  return (
    <button
      type="button"
      data-testid={`motion-card-${slotTab}-${presetId}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onSelect}
      title={`${label}${isNone ? '' : zh ? '（悬停实时播放）' : ' (hover to play live)'}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
        padding: compact ? 4 : 6,
        borderRadius: 8,
        background: selected ? 'rgba(255, 74, 28, 0.14)' : 'rgba(255,255,255,0.03)',
        border: selected
          ? '1.5px solid var(--accent)'
          : hovered
            ? '1px solid rgba(255,255,255,0.28)'
            : '1px solid rgba(255,255,255,0.08)',
        cursor: 'pointer',
        color: 'var(--text)',
        transition: 'border-color 0.12s, background 0.12s'
      }}
    >
      <div
        style={{
          width: boxSize,
          height: Math.round(boxSize * 0.72),
          borderRadius: 6,
          overflow: 'hidden',
          position: 'relative',
          background: isNone
            ? 'rgba(255,255,255,0.03)'
            : 'radial-gradient(circle at 30% 25%, #1d2738, #0c0f16)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        {isNone ? (
          <span style={{ fontSize: 15, color: 'var(--text-dim)', fontWeight: 600 }}>⊘</span>
        ) : (
          <div
            style={{
              width: '74%',
              height: '74%',
              borderRadius: 5,
              overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: thumbUrl
                ? '#111'
                : 'linear-gradient(135deg, #2e8fff 0%, #9442fa 100%)',
              willChange: 'transform, opacity',
              ...poseToCardStyle(pose)
            }}
          >
            {thumbUrl ? (
              <img
                src={thumbUrl}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
              />
            ) : (
              <span
                style={{
                  fontSize: compact ? 10 : 12,
                  fontWeight: 700,
                  color: '#fff',
                  letterSpacing: 0.5,
                  textShadow: '0 1px 2px rgba(0,0,0,0.5)'
                }}
              >
                DC
              </span>
            )}
          </div>
        )}
        {playing && (
          <span
            style={{
              position: 'absolute',
              top: 3,
              right: 3,
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: 'var(--accent)',
              boxShadow: '0 0 6px var(--accent)'
            }}
          />
        )}
      </div>
      <span
        style={{
          fontSize: compact ? 10 : 11,
          lineHeight: '14px',
          maxWidth: boxSize + 8,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          color: selected ? 'var(--accent)' : 'var(--text-dim)'
        }}
      >
        {label}
      </span>
    </button>
  )
}

interface MotionPickerPanelProps {
  motion?: ClipMotion
  language: string
  thumbUrl?: string | null
  compact?: boolean
  searchQuery?: string
  onChangeMotion: (next: ClipMotion | undefined, commit: boolean) => void
}

export const MotionPickerPanel: React.FC<MotionPickerPanelProps> = ({
  motion,
  language,
  thumbUrl,
  compact = false,
  searchQuery = '',
  onChangeMotion
}) => {
  const zh = language.toLowerCase().startsWith('zh')
  const [slotTab, setSlotTab] = useState<MotionSlotTab>('in')

  const activeSlot: MotionSlot | undefined =
    slotTab === 'in' ? motion?.in : slotTab === 'out' ? motion?.out : motion?.loop

  const presets = useMemo(() => {
    const list = slotTab === 'loop' ? LOOP_MOTION_PRESETS : IN_OUT_MOTION_PRESETS
    const q = searchQuery.trim().toLowerCase()
    if (!q) return list
    return list.filter((p) => p.id.includes(q) || p.nameEn.toLowerCase().includes(q) || p.nameZh.includes(q))
  }, [slotTab, searchQuery])

  const setSlot = (nextSlot: MotionSlot | undefined, commit: boolean): void => {
    const next: ClipMotion = {
      ...(motion ?? {}),
      [slotTab]: nextSlot
    }
    if (!nextSlot) delete next[slotTab]
    const hasAny =
      (next.in?.kind && next.in.kind !== 'none') ||
      (next.out?.kind && next.out.kind !== 'none') ||
      (next.loop?.kind && next.loop.kind !== 'none')
    onChangeMotion(hasAny ? next : undefined, commit)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {(
          [
            ['in', zh ? `入场 (${IN_OUT_MOTION_PRESETS.length})` : `In (${IN_OUT_MOTION_PRESETS.length})`, Boolean(motion?.in?.kind)],
            ['out', zh ? `出场 (${IN_OUT_MOTION_PRESETS.length})` : `Out (${IN_OUT_MOTION_PRESETS.length})`, Boolean(motion?.out?.kind)],
            ['loop', zh ? `循环 (${LOOP_MOTION_PRESETS.length})` : `Loop (${LOOP_MOTION_PRESETS.length})`, Boolean(motion?.loop?.kind)]
          ] as const
        ).map(([id, text, hasVal]) => (
          <button
            key={id}
            type="button"
            data-testid={`motion-tab-${id}`}
            className={`pill-btn${slotTab === id ? ' active' : ''}`}
            onClick={() => setSlotTab(id)}
            style={{
              fontSize: compact ? 10.5 : 11.5,
              padding: compact ? '3px 8px' : '4px 10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4
            }}
          >
            <span>{text}</span>
            {hasVal && (
              <span
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: '50%',
                  background: slotTab === id ? '#fff' : 'var(--accent)'
                }}
              />
            )}
          </button>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compact ? 'repeat(3, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(92px, 1fr))',
          gap: compact ? 5 : 8
        }}
      >
        <LiveMotionCard
          slotTab={slotTab}
          presetId="none"
          label={zh ? '无动画' : 'None'}
          zh={zh}
          isNone
          selected={!activeSlot?.kind || activeSlot.kind === 'none'}
          compact={compact}
          onSelect={() => setSlot(undefined, true)}
        />
        {presets.map((p) => (
          <LiveMotionCard
            key={`${slotTab}-${p.id}`}
            slotTab={slotTab}
            presetId={p.id}
            label={zh ? p.nameZh : p.nameEn}
            zh={zh}
            thumbUrl={thumbUrl}
            compact={compact}
            selected={activeSlot?.kind === p.id}
            onSelect={() =>
              setSlot(
                slotTab === 'loop'
                  ? {
                      kind: p.id,
                      speed: activeSlot?.speed ?? p.defaultSpeed ?? 1.0,
                      intensity: activeSlot?.intensity ?? 1.0
                    }
                  : {
                      kind: p.id,
                      duration: activeSlot?.duration ?? p.defaultDuration ?? 0.45,
                      intensity: activeSlot?.intensity ?? 1.0
                    },
                true
              )
            }
          />
        ))}
      </div>

      {activeSlot?.kind && activeSlot.kind !== 'none' && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: '8px 8px 6px',
            borderRadius: 6,
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          {slotTab !== 'loop' ? (
            <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
              <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>{zh ? '时长 (s)' : 'Duration'}</span>
              <input
                type="range"
                min={0.1}
                max={3.0}
                step={0.05}
                value={activeSlot.duration ?? 0.45}
                onChange={(e) => setSlot({ ...activeSlot, duration: Number(e.target.value) }, false)}
                onMouseUp={() => setSlot(activeSlot, true)}
              />
              <span className="mono" style={{ fontSize: 11, textAlign: 'right' }}>
                {(activeSlot.duration ?? 0.45).toFixed(2)}s
              </span>
            </div>
          ) : (
            <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
              <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>{zh ? '循环速率' : 'Speed'}</span>
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.1}
                value={activeSlot.speed ?? 1.0}
                onChange={(e) => setSlot({ ...activeSlot, speed: Number(e.target.value) }, false)}
                onMouseUp={() => setSlot(activeSlot, true)}
              />
              <span className="mono" style={{ fontSize: 11, textAlign: 'right' }}>
                {(activeSlot.speed ?? 1.0).toFixed(1)}x
              </span>
            </div>
          )}
          <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
            <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>{zh ? '强度' : 'Intensity'}</span>
            <input
              type="range"
              min={0.2}
              max={2.0}
              step={0.05}
              value={activeSlot.intensity ?? 1.0}
              onChange={(e) => setSlot({ ...activeSlot, intensity: Number(e.target.value) }, false)}
              onMouseUp={() => setSlot(activeSlot, true)}
            />
            <span className="mono" style={{ fontSize: 11, textAlign: 'right' }}>
              {Math.round((activeSlot.intensity ?? 1.0) * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
