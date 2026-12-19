// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import { SPEED_RAMP_PRESETS } from '../../../../shared/wave2Catalog'
import type { AppLanguage } from '../../i18n'
import { getExtraTranslations } from '../../i18nExtra'
import {
  buildSpeedRampFromPreset,
  clipSourceLength,
  type Clip,
  type SpeedCurvePoint,
  type SpeedRamp
} from '../../types/project'
import { CurveEditor, type CurveHandle } from '../CurveEditor'
import { CollapsibleSection, ParamValueInput } from '../InspectorPrimitives'
import {
  SPEED_MAX,
  SPEED_MIN,
  effectSectionClipboard,
  logSliderToSpeed,
  normToSpeed,
  speedToLogSlider,
  speedToNorm,
  type CopyEffectSectionFn
} from './inspectorEffectsUtils'

export interface InspectorSpeedSectionProps {
  clip: Clip
  language: AppLanguage
  clipboardVer: number
  clipPlayheadNorm: number | null
  onApplyRetime: (
    patch: { speed?: number; ramp?: SpeedRamp | undefined; preservePitch?: boolean },
    live?: boolean
  ) => void
  onCommit: () => void
  onCopySection: CopyEffectSectionFn
  onToast?: (msg: string) => void
}

export const InspectorSpeedSection: React.FC<InspectorSpeedSectionProps> = React.memo(({
  clip,
  language,
  clipboardVer: _clipboardVer,
  clipPlayheadNorm,
  onApplyRetime,
  onCommit,
  onCopySection,
  onToast
}) => {
  const ex = getExtraTranslations(language)
  const zh = language === 'zh-CN'
  const [selectedRampIdx, setSelectedRampIdx] = useState<number | null>(null)

  const ramp = clip.ramp
  const rampSpan = Math.max(0.1, clipSourceLength(clip))
  const speedModified = Math.abs(clip.speed - 1) > 1e-3 || Boolean(ramp)

  return (
    <CollapsibleSection
      id="speed"
      title={ex.secSpeedRamp}
      language={language}
      modified={speedModified}
      onCopySection={() =>
        onCopySection('speed', { speed: clip.speed, ramp: clip.ramp, preservePitch: clip.preservePitch }, ex.secSpeedRamp)
      }
      onPasteSection={() => {
        if (!effectSectionClipboard.speed) return
        onApplyRetime(JSON.parse(JSON.stringify(effectSectionClipboard.speed)), false)
        onToast?.(zh ? `已粘贴 ${ex.secSpeedRamp}` : `Pasted ${ex.secSpeedRamp}`)
      }}
      canPasteSection={Boolean(effectSectionClipboard.speed)}
      onResetSection={() => {
        onApplyRetime({ speed: 1, ramp: undefined, preservePitch: true }, false)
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
                onApplyRetime({ ramp: sr }, false)
              } else {
                onApplyRetime({ ramp: undefined }, false)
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
          onChange={(e) => onApplyRetime({ speed: logSliderToSpeed(Number(e.target.value)) }, true)}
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
          onChange={(pct) => onApplyRetime({ speed: Math.max(SPEED_MIN, Math.min(SPEED_MAX, pct / 100)) }, true)}
          onCommit={onCommit}
        />
      </div>
      <div className="inspector-subrow" style={{ marginTop: 4, marginBottom: 4 }}>
        <label className="inspector-check">
          <input
            type="checkbox"
            checked={clip.preservePitch !== false}
            onChange={(e) => {
              onApplyRetime({ preservePitch: e.target.checked }, false)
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
              onApplyRetime({ ramp: nextRamp }, false)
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
          onApplyRetime({ ramp: nextRamp }, live)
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
  )
})
InspectorSpeedSection.displayName = 'InspectorSpeedSection'
