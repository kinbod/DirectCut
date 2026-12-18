// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import {
  type ShotMode,
  type StudioShot,
  type TelaHardwareStatus,
  type VideoEngineId
} from '@shared/studioTypes'

export const VIDEO_MODE_SEGMENTS: Array<{
  id: 't2va' | 'i2va' | 'ref2va' | 'motion2va' | 'viggle_swap' | 'viggle_edit'
  icon: string
  label: string
  shortLabel: string
  tooltip: string
}> = [
  { id: 't2va', icon: '📝', label: '文生', shortLabel: '文生', tooltip: 'T2VA · 纯文生视频' },
  { id: 'i2va', icon: '🖼️', label: '图生', shortLabel: '图生', tooltip: 'I2VA / FL2VA · 首尾帧图生视频' },
  { id: 'ref2va', icon: '🧩', label: '参考', shortLabel: '参考', tooltip: 'Ref2VA · 多参考图与 RefMod' },
  { id: 'motion2va', icon: '🕺', label: '动作', shortLabel: '动作', tooltip: 'Motion2VA · 参考动作迁移' },
  { id: 'viggle_swap', icon: '🎭', label: '换角', shortLabel: '换角', tooltip: 'Viggle-Remake NVFP4 换角 (Swap)' },
  { id: 'viggle_edit', icon: '✨', label: '改景', shortLabel: '改景', tooltip: 'Viggle-Remake NVFP4 改景 (Edit)' }
]

export const STANDALONE_VIDEO_ENGINES: Array<{ id: VideoEngineId; label: string; shortLabel: string }> = [
  { id: 'auto', label: '自动路由 (Auto)', shortLabel: '自动路由' },
  { id: 'h3_fl2va', label: 'H3 FL2VA / I2VA 标准', shortLabel: 'H3 标准' },
  { id: 'fasth3_omniref', label: 'FastH3 OmniRef 8-Step', shortLabel: 'FastH3 8步' },
  { id: 'pi_h3_1_5_4step', label: 'pi-H3 1.5 · 4步 DWD (推荐剧情近景)', shortLabel: 'pi-H3 1.5 · 4步' },
  { id: 'pi_h3_1_5_2step', label: 'pi-H3 1.5 · 2步 DWD (极速预演)', shortLabel: 'pi-H3 1.5 · 2步' },
  { id: 'h3_full_30step', label: 'H3 30步满血 (慢镜/核心特写)', shortLabel: 'H3 30步满血' }
]

export function describeAutoEngine(shot: StudioShot, hwStatus?: TelaHardwareStatus | null): {
  summary: string
  isOverride: boolean
} {
  if (shot.mode === 'viggle_swap') {
    return {
      summary: `自动：Viggle-Remake NVFP4 Swap · ${shot.viggleQuant || 'nvfp4'}`,
      isOverride: false
    }
  }
  if (shot.mode === 'viggle_edit') {
    return {
      summary: `自动：Viggle-Remake NVFP4 Edit · ${shot.viggleQuant || 'nvfp4'}`,
      isOverride: false
    }
  }
  if (shot.mode === 'image') {
    return { summary: '自动：静态关键帧生成', isOverride: false }
  }
  if (shot.mode === 'upscale_only') {
    return { summary: '自动：独立超分增强', isOverride: false }
  }

  const eng = shot.videoEngine || 'auto'
  const upscalerSuffix =
    shot.twoStageUpscaler === 'seedvr2_7b_lab_1080p'
      ? ' + SeedVR2 7B'
      : shot.twoStageUpscaler === 'relayvsr_x2'
        ? ' + RelayVSR 2×'
        : ''

  if (eng !== 'auto' && eng !== 'viggle_swap' && eng !== 'viggle_edit') {
    const matched = STANDALONE_VIDEO_ENGINES.find((item) => item.id === eng)
    return {
      summary: `覆盖：${matched?.shortLabel || eng}${upscalerSuffix}`,
      isOverride: true
    }
  }

  const resTag = shot.videoResolution || '768p'
  if (shot.frames > 107) {
    return {
      summary: `自动：H3 8步/30步 · 慢镜稳态 ${resTag}${upscalerSuffix}`,
      isOverride: false
    }
  }
  if ((shot.mode === 'i2va' || shot.mode === 'fl2va') && hwStatus?.videoCapabilities?.piH3154Step !== false) {
    return {
      summary: `自动：pi-H3 1.5 · ${shot.mode.toUpperCase()} ${resTag} 最快${upscalerSuffix}`,
      isOverride: false
    }
  }
  if (shot.mode === 'ref2va') {
    return {
      summary: `自动：FastH3 OmniRef · 多卡锁脸 ${resTag}${upscalerSuffix}`,
      isOverride: false
    }
  }
  return {
    summary: `自动：H3 标准 · ${shot.mode.toUpperCase()} ${resTag}${upscalerSuffix}`,
    isOverride: false
  }
}

export interface ShotInspectorHeaderProps {
  shot: StudioShot
  hwStatus?: TelaHardwareStatus | null
  busy?: boolean
  compact?: boolean
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
  onJumpToEngineTab?: () => void
  onOpenShot?: (shotId: string) => void
  onCloseDock?: () => void
}

export const ShotInspectorHeader: React.FC<ShotInspectorHeaderProps> = ({
  shot,
  hwStatus,
  busy = false,
  compact = false,
  onPatchShot,
  onJumpToEngineTab,
  onOpenShot,
  onCloseDock
}) => {
  const [title, setTitle] = useState(shot.title || '')
  const [moreOpen, setMoreOpen] = useState(false)
  const [inlineEngineOpen, setInlineEngineOpen] = useState(false)

  useEffect(() => {
    setTitle(shot.title || '')
  }, [shot.id, shot.title])

  useEffect(() => {
    setMoreOpen(false)
    setInlineEngineOpen(false)
  }, [shot.id])

  const commitTitleIfChanged = () => {
    const trimmed = title.trim()
    if (trimmed && trimmed !== shot.title) {
      void onPatchShot(shot.id, { title: trimmed })
    }
  }

  const isModeTabActive = (tab: (typeof VIDEO_MODE_SEGMENTS)[number]['id']) => {
    if (tab === 'i2va') return shot.mode === 'i2va' || shot.mode === 'fl2va'
    return shot.mode === tab
  }

  const selectModeTab = (tab: (typeof VIDEO_MODE_SEGMENTS)[number]['id']) => {
    if (tab === 'i2va') {
      const next: ShotMode = shot.lastFrameAssetId ? 'fl2va' : 'i2va'
      void onPatchShot(shot.id, { mode: next })
    } else if (tab === 'viggle_swap' || tab === 'viggle_edit') {
      void onPatchShot(shot.id, {
        mode: tab,
        viggleQuant: shot.viggleQuant || 'nvfp4',
        vigglePins: shot.vigglePins ?? '12',
        viggleMegapixels: shot.viggleMegapixels ?? 0.38
      })
    } else {
      void onPatchShot(shot.id, { mode: tab })
    }
  }

  const autoEngine = describeAutoEngine(shot, hwStatus)
  const effectiveEngineValue: VideoEngineId =
    shot.videoEngine === 'viggle_swap' || shot.videoEngine === 'viggle_edit'
      ? 'auto'
      : shot.videoEngine || 'auto'

  return (
    <div className={`inspector-fixed-header ${compact ? 'is-compact' : ''}`}>
      <div className="panel-header inspector-header-top">
        <div className="inspector-code-title">
          <span className="inspector-shot-code">{shot.code}</span>
          {compact ? (
            <span className="inspector-compact-title" title={shot.title}>
              {shot.title}
            </span>
          ) : (
            <input
              className="input inspector-title-input"
              data-testid="inspector-shot-title"
              value={title}
              disabled={busy}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={commitTitleIfChanged}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur()
                }
              }}
              placeholder="镜头标题"
            />
          )}
        </div>

        <div className="inspector-header-actions">
          <div className="inspector-more-wrap">
            <button
              type="button"
              className={`btn btn-xs ${moreOpen ? 'btn-accent' : ''}`}
              data-testid="btn-shot-mode-more"
              onClick={() => setMoreOpen((v) => !v)}
              title="切换 image / upscale_only / FL2VA 等精细模态"
            >
              更多 ▾
            </button>
            {moreOpen && (
              <div className="inspector-more-popover" data-testid="shot-mode-more-menu">
                <label className="field-label" style={{ marginBottom: 4 }}>
                  <span>精细模态</span>
                  <span style={{ color: 'var(--text-2)' }}>{shot.mode.toUpperCase()}</span>
                </label>
                <select
                  className="select"
                  data-testid="select-shot-mode"
                  value={shot.mode}
                  onChange={(e) => {
                    void onPatchShot(shot.id, { mode: e.target.value })
                    setMoreOpen(false)
                  }}
                >
                  <option value="t2va">T2VA (纯文生视频)</option>
                  <option value="i2va">I2VA (单首帧生视频)</option>
                  <option value="fl2va">FL2VA (首尾帧过渡)</option>
                  <option value="ref2va">Ref2VA (多卡全参考)</option>
                  <option value="motion2va">Motion2VA (参考动作)</option>
                  <option value="viggle_swap">Viggle Swap (NVFP4 角色替换)</option>
                  <option value="viggle_edit">Viggle Edit (NVFP4 视频编辑)</option>
                  <option value="image">Image (静态底图)</option>
                  <option value="upscale_only">Upscale (仅超分)</option>
                </select>
              </div>
            )}
          </div>

          {compact && onOpenShot && (
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => onOpenShot(shot.id)}
              title="进入制片台精调"
            >
              精调 →
            </button>
          )}
          {compact && onCloseDock && (
            <button type="button" className="btn btn-xs" onClick={onCloseDock} title="收起悬浮窗">
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 唯一模态分段控件 */}
      <div className="video-mode-tabs inspector-mode-segments" data-testid="video-mode-tabs">
        {VIDEO_MODE_SEGMENTS.map((m) => {
          const active = isModeTabActive(m.id)
          const flBadge = m.id === 'i2va' && shot.mode === 'fl2va'
          return (
            <button
              key={m.id}
              type="button"
              data-testid={`video-mode-${m.id}`}
              className={`video-mode-tab ${active ? 'active' : ''}`}
              title={flBadge ? '已绑定尾帧 · 自动走 FL2VA 双帧过渡' : m.tooltip}
              onClick={() => selectModeTab(m.id)}
            >
              <span>{m.icon}</span>
              <span>{flBadge ? '首尾帧' : compact ? m.shortLabel : m.label}</span>
            </button>
          )
        })}
      </div>

      {/* 自动引擎标签（点击可跳至引擎页或就地覆盖） */}
      <div className="inspector-auto-engine-row">
        <button
          type="button"
          className={`inspector-auto-engine-pill ${autoEngine.isOverride ? 'is-override' : ''}`}
          data-testid="badge-auto-engine"
          title="点击切换或手动覆盖视频推理引擎"
          onClick={() => {
            if (onJumpToEngineTab) {
              onJumpToEngineTab()
            } else {
              setInlineEngineOpen((v) => !v)
            }
          }}
        >
          <span>⚙ {autoEngine.summary}</span>
          <span className="inspector-auto-engine-action">{onJumpToEngineTab ? '覆盖 ▸' : inlineEngineOpen ? '收起 ▲' : '覆盖 ▾'}</span>
        </button>
        {(shot.spectralMode || 'off') !== 'off' && (
          <span className="inspector-spectral-chip" title="已开启 --spectral 实验加速">
            ⚡spectral
          </span>
        )}
      </div>

      {compact && inlineEngineOpen && (
        <div className="inspector-compact-engine-row">
          <select
            className="select"
            value={effectiveEngineValue}
            onChange={(e) => void onPatchShot(shot.id, { videoEngine: e.target.value as VideoEngineId })}
          >
            {STANDALONE_VIDEO_ENGINES.map((eng) => (
              <option key={eng.id} value={eng.id}>{eng.shortLabel}</option>
            ))}
          </select>
          <input
            className="input"
            type="number"
            min={5}
            max={362}
            style={{ width: 68 }}
            value={shot.frames}
            onChange={(e) => void onPatchShot(shot.id, { frames: Number(e.target.value) || 56 })}
            title="H3 帧数 (17k+5)"
          />
        </div>
      )}
    </div>
  )
}
