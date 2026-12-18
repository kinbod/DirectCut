// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import type { LivePreviewState, ShotTake, StudioShot, UpscalerEngineId } from '@shared/studioTypes'
import type { UpscaleTarget } from './AssetBrowser'
import { MediaViewer } from './MediaViewer'

export interface MonitorStageProps {
  shot: StudioShot | null
  busy: boolean
  leftTakeId: string
  rightTakeId: string
  livePreview?: LivePreviewState | null
  onSelectTake: (takeId: string) => void
  onSetCompareTakes: (leftId: string, rightId: string) => void
  onUpscaleTake: (engine: UpscalerEngineId) => void
  onOpenUpscaleDrawer?: (target: UpscaleTarget) => void
  onContactSheet: () => void
  onVerifyQa: () => void
  onInspectKitty?: () => void
  onOpenFolder: (filePath: string) => void
}

export const MonitorStage: React.FC<MonitorStageProps> = ({
  shot,
  busy,
  leftTakeId,
  rightTakeId,
  livePreview,
  onSelectTake,
  onSetCompareTakes,
  onUpscaleTake,
  onOpenUpscaleDrawer,
  onContactSheet,
  onVerifyQa,
  onInspectKitty,
  onOpenFolder
}) => {
  const [compareMode, setCompareMode] = useState(false)

  const takes = shot?.takes || []
  const activeTake: ShotTake | null =
    takes.find((t) => t.id === shot?.activeTakeId) || (takes.length > 0 ? takes[takes.length - 1] : null)

  const leftTake = takes.find((t) => t.id === leftTakeId) || takes[0] || null
  const rightTake = takes.find((t) => t.id === rightTakeId) || takes[takes.length - 1] || null
  const canCompare = takes.length >= 2 && Boolean(leftTake && rightTake && leftTake.id !== rightTake.id)

  const title = shot ? `${shot.code} · ${shot.title}` : '监视器 (请选中或新建镜头)'
  const subtitle = activeTake
    ? `${activeTake.width}×${activeTake.height} · ${activeTake.wallSec.toFixed(2)}s${activeTake.peakVramGib > 0 ? ` · ${activeTake.peakVramGib.toFixed(1)} GiB` : ''}`
    : undefined

  return (
    <MediaViewer
      regionTestId="region-monitor"
      title={title}
      subtitle={subtitle}
      mediaPath={activeTake?.outputPath || ''}
      upscaleTarget={
        activeTake && shot
          ? { inputPath: activeTake.outputPath, shotId: shot.id, title: `${shot.code} · ${shot.title}` }
          : null
      }
      busy={busy}
      canCompare={canCompare}
      compareActive={compareMode}
      compareLabel="Draft vs Refine 卷帘"
      compareButtonTestId="btn-split-compare"
      splitCompareTestId="split-compare-stage"
      compareLeft={leftTake ? { path: leftTake.outputPath, label: `左: ${leftTake.tier} (${leftTake.width}p)` } : null}
      compareRight={rightTake ? { path: rightTake.outputPath, label: `右: ${rightTake.tier} (${rightTake.width}p)` } : null}
      onToggleCompare={() => {
        if (!compareMode && takes.length >= 2) {
          onSetCompareTakes(takes[0].id, takes[takes.length - 1].id)
        }
        setCompareMode((v) => !v)
      }}
      onContactSheet={activeTake ? onContactSheet : undefined}
      onQuickUpscale={activeTake ? onUpscaleTake : undefined}
      onOpenUpscaleDrawer={activeTake ? onOpenUpscaleDrawer : undefined}
      onVerifyQa={activeTake ? onVerifyQa : undefined}
      onInspectKitty={activeTake ? onInspectKitty : undefined}
      onOpenFolder={onOpenFolder}
      livePreview={livePreview}
      livePreviewTestId="monitor-kitty-live-hud"
      emptyContent={
        <div style={{ textAlign: 'center', color: 'var(--text-2)', lineHeight: 1.8 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>等待渲染预览</div>
          <div>在右侧导演检查器点击「⚡ Draft 渲染」或按 R 快捷键提交渲染</div>
        </div>
      }
      footerBar={
        <div className="monitor-bar">
          <div className="take-pills">
            <span style={{ color: 'var(--text-2)', fontSize: 11 }}>Take 版本:</span>
            {takes.length === 0 ? (
              <span style={{ color: 'var(--text-2)', fontSize: 11 }}>无已渲染版本</span>
            ) : (
              takes.map((t, idx) => (
                <button
                  key={t.id}
                  data-testid={`take-pill-${idx}`}
                  className={`take-pill ${activeTake?.id === t.id ? 'active' : ''}`}
                  onClick={() => onSelectTake(t.id)}
                >
                  T{idx + 1} · {t.tier === 'draft' ? 'Draft' : t.tier === 'balanced_latent_up' ? 'LatentUp' : t.tier === 'native_1080p' ? 'Native1080p' : 'SeedVR7B'} ({t.width}×{t.height})
                </button>
              ))
            )}
          </div>
          {activeTake?.engineSummary && (
            <span style={{ color: 'var(--text-2)', fontSize: 10, maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeTake.engineSummary}
            </span>
          )}
        </div>
      }
    />
  )
}
