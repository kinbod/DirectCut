// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { TRANSITION_PRESETS } from '../../../shared/wave2Catalog'
import type { AppLanguage } from '../i18n'
import type { Clip, FxPackageManifest, Project, TransitionClipStyle, TransitionKind } from '../types/project'
import { CollapsibleSection, ParamValueInput } from './InspectorPrimitives'

interface InspectorTransitionClipProps {
  clip: Clip
  project: Project
  language: AppLanguage
  fxPackages?: FxPackageManifest[]
  onUpdateClip: (patch: Partial<Clip>) => void
  onUpdateClipLive: (patch: Partial<Clip>) => void
  onCommit: () => void
  onOpenGallery?: (tab: 'fx' | 'transitions' | 'looks' | 'layouts' | 'text_anim' | 'motion' | 'shapes' | 'audio') => void
  onCenterAtNearestCut?: (clipId: string) => void
}

export const InspectorTransitionClipSection: React.FC<InspectorTransitionClipProps> = ({
  clip,
  project,
  language,
  fxPackages = [],
  onUpdateClip,
  onUpdateClipLive,
  onCommit,
  onOpenGallery,
  onCenterAtNearestCut
}) => {
  const zh = language === 'zh-CN'
  const tc: TransitionClipStyle = clip.transitionClip ?? {
    kind: 'dissolve',
    intensity: 1.0
  }
  const activePkg = tc.packageId
    ? fxPackages.find((p) => p.kind === 'transition' && p.id === tc.packageId)
    : undefined

  const updateTc = (patch: Partial<TransitionClipStyle>, commit = true) => {
    const next: TransitionClipStyle = { ...tc, ...patch }
    if (!next.packageId) {
      delete next.packageId
      delete next.params
    }
    if (commit) onUpdateClip({ transitionClip: next })
    else onUpdateClipLive({ transitionClip: next })
  }

  return (
    <CollapsibleSection
      id="transition-clip-editor"
      title={zh ? '独立转场片段 (可拖动/可修剪)' : 'Transition Clip (Movable / Trimmable)'}
      language={language}
      defaultOpen
      modified={
        tc.kind !== 'dissolve' ||
        Math.abs(tc.intensity - 1.0) > 0.01 ||
        Boolean(tc.targetTrackID) ||
        Boolean(tc.packageId)
      }
      onResetSection={() =>
        onUpdateClip({
          duration: 0.8,
          transitionClip: { kind: 'dissolve', intensity: 1.0 }
        })
      }
      headerRight={
        onOpenGallery && (
          <button
            type="button"
            className="tool-btn"
            style={{ height: 18, fontSize: 10, padding: '0 6px' }}
            onClick={() => onOpenGallery('transitions')}
          >
            {zh ? '转场画廊' : 'Gallery'}
          </button>
        )
      }
    >
      <div className="param-row" style={{ gridTemplateColumns: '68px 1fr' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '转场样式' : 'Preset'}</span>
        <select
          className="search-box"
          style={{ margin: 0, height: 24, fontSize: 11 }}
          data-testid="inspector-transition-clip-kind"
          value={tc.kind}
          onChange={(e) =>
            updateTc({ kind: e.target.value as TransitionKind, packageId: undefined, params: undefined }, true)
          }
        >
          {TRANSITION_PRESETS.map((tp) => (
            <option key={tp.id} value={tp.id}>
              {zh ? `${tp.nameZh} (${tp.id})` : `${tp.nameEn} (${tp.id})`}
            </option>
          ))}
        </select>
      </div>

      {activePkg && (
        <div
          className="fx-pkg-dynamic-params transition-pkg-params-box"
          data-testid={`transition-pkg-params-${activePkg.id}`}
          style={{ marginTop: 6, marginBottom: 6 }}
        >
          <div className="transition-pkg-params-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
              <span className="fx-pkg-kind-badge mono is-trans">WGSL TRANS</span>
              <span className="transition-pkg-params-name" title={activePkg.id}>
                {zh ? activePkg.nameZh || activePkg.name : activePkg.name}
              </span>
            </div>
            <button
              type="button"
              className="tool-btn"
              style={{ height: 18, fontSize: 9.5, padding: '0 5px', flexShrink: 0 }}
              onClick={() => updateTc({ packageId: undefined, params: undefined }, true)}
              title={zh ? '移除扩展转场包，回退内置转场' : 'Clear transition package'}
            >
              ×
            </button>
          </div>
          {activePkg.params.map((param) => {
            const rawVal = tc.params?.[param.id]
            const curVal = typeof rawVal === 'number' && Number.isFinite(rawVal) ? rawVal : param.defaultValue
            const pLabel = zh ? param.labelZh || param.label : param.label
            const decimals = param.step >= 1 ? 0 : param.step >= 0.1 ? 1 : 2
            return (
              <div key={param.id} className="param-row" style={{ gridTemplateColumns: '64px 1fr 44px' }}>
                <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>{pLabel}</span>
                <input
                  type="range"
                  data-testid={`transition-pkg-param-${activePkg.id}-${param.id}`}
                  min={param.minValue}
                  max={param.maxValue}
                  step={param.step > 0 ? param.step : 0.01}
                  value={curVal}
                  onChange={(e) =>
                    updateTc(
                      {
                        params: {
                          ...(tc.params ?? {}),
                          [param.id]: Number(e.target.value)
                        }
                      },
                      false
                    )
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

      <div className="param-row">
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '持续时长' : 'Duration'}</span>
        <input
          type="range"
          min={0.1}
          max={5.0}
          step={0.05}
          value={clip.duration}
          onChange={(e) => onUpdateClipLive({ duration: Number(e.target.value) })}
          onMouseUp={onCommit}
        />
        <ParamValueInput
          value={clip.duration}
          min={0.05}
          max={10.0}
          step={0.05}
          display={`${clip.duration.toFixed(2)}s`}
          language={language}
          onChange={(v) => onUpdateClip({ duration: Math.max(0.05, Math.min(10, v)) })}
        />
      </div>

      <div className="param-row">
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '混合强度' : 'Intensity'}</span>
        <input
          type="range"
          min={0.1}
          max={2.0}
          step={0.05}
          value={tc.intensity}
          onChange={(e) => updateTc({ intensity: Number(e.target.value) }, false)}
          onMouseUp={onCommit}
        />
        <ParamValueInput
          value={Math.round(tc.intensity * 100)}
          min={10}
          max={200}
          step={5}
          display={`${Math.round(tc.intensity * 100)}%`}
          language={language}
          onChange={(v) => updateTc({ intensity: Math.max(0.1, Math.min(2.0, v / 100)) }, true)}
        />
      </div>

      <div className="param-row" style={{ gridTemplateColumns: '68px 1fr' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '作用轨道' : 'Target'}</span>
        <select
          className="search-box"
          style={{ margin: 0, height: 24, fontSize: 11 }}
          value={tc.targetTrackID ?? ''}
          onChange={(e) => updateTc({ targetTrackID: e.target.value || undefined }, true)}
        >
          <option value="">{zh ? '自动匹配所在/下方轨道' : 'Auto (Same or Underlying)'}</option>
          {project.videoTracks.map((vt, idx) => (
            <option key={vt.id} value={vt.id}>
              V{idx + 1}
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        {onCenterAtNearestCut && (
          <button
            type="button"
            className="tool-btn"
            style={{ flex: 1, height: 24, fontSize: 11, justifyContent: 'center' }}
            onClick={() => onCenterAtNearestCut(clip.id)}
          >
            {zh ? '⇄ 居中对齐最近接缝' : '⇄ Snap Center to Cut'}
          </button>
        )}
      </div>

      <div style={{ fontSize: 10.5, color: 'var(--text-faint)', marginTop: 6, lineHeight: 1.4 }}>
        {zh
          ? '可在时间轴上像普通素材一样拖动偏移转场中心，或拖拽左右边缘调整长短。放在片段头尾则变为片头/片尾过渡。'
          : 'Drag on the timeline to shift the transition off-center across a cut, or trim its left/right edges freely.'}
      </div>
    </CollapsibleSection>
  )
}
