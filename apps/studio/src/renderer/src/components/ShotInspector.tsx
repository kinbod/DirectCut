// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import {
  alignH3Frames,
  detectPromptWarnings,
  type QualityTier,
  type StudioAsset,
  type StudioShot,
  type TelaHardwareStatus
} from '@shared/studioTypes'
import { ShotInspectorHeader } from './inspector/ShotInspectorHeader'
import { ShotRenderFooter } from './inspector/ShotRenderFooter'
import { VisualTab } from './inspector/VisualTab'
import { SpecTab } from './inspector/SpecTab'
import { EngineTab } from './inspector/EngineTab'
import { ContinuityTab } from './inspector/ContinuityTab'

export type InspectorTabId = 'visual' | 'spec' | 'engine' | 'continuity'

export interface ShotInspectorProps {
  shot: StudioShot | null
  shots?: StudioShot[]
  assets: StudioAsset[]
  hwStatus?: TelaHardwareStatus | null
  busy: boolean
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
  onBindRefs: (shotId: string, refs: Array<{ assetId: string; role: string; sizeMode: string; strength: number }>) => Promise<void>
  onClearRef: (shotId: string, role: 'first_frame' | 'last_frame' | 'motion' | 'ref_index', index?: number) => Promise<void>
  onPickAndBindImage?: (shotId: string, role: 'first_frame' | 'last_frame' | 'ref') => Promise<void>
  onPickMotionVideo?: (shotId: string) => Promise<void>
  onRenderDraft: (shotId: string) => void
  onRefineShot: (shotId: string, tier: QualityTier) => void
}

export const ShotInspector: React.FC<ShotInspectorProps> = ({
  shot,
  shots = [],
  assets,
  hwStatus,
  busy,
  onPatchShot,
  onBindRefs,
  onClearRef,
  onPickAndBindImage,
  onPickMotionVideo,
  onRenderDraft,
  onRefineShot
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTabId>('visual')
  const [prompt, setPrompt] = useState('')

  useEffect(() => {
    setPrompt(shot?.prompt || '')
  }, [shot?.id, shot?.prompt])

  if (!shot) {
    return (
      <aside className="panel inspector-panel-shell" data-testid="region-inspector">
        <div className="panel-header"><span className="panel-title">导演参数检视器</span></div>
        <div className="panel-body" style={{ color: 'var(--text-2)', paddingTop: 40, textAlign: 'center' }}>
          请在下方故事板选择或新增镜头
        </div>
      </aside>
    )
  }

  const warnings = detectPromptWarnings(prompt, shot.mode)
  const blockingWarning = warnings.find((w) => w.includes('禁用') || w.includes('为空'))

  const commitPromptIfChanged = () => {
    if (prompt !== shot.prompt) {
      void onPatchShot(shot.id, { prompt })
    }
  }

  const effFps = shot.fps > 0 ? shot.fps : 24
  const durRounded = Math.max(1, Math.round(alignH3Frames(shot.frames) / effFps))
  const specBadge = `${shot.videoResolution || '544p'}·${durRounded}s`
  const engineActive =
    (shot.videoEngine && shot.videoEngine !== 'auto') ||
    (shot.twoStageUpscaler && shot.twoStageUpscaler !== 'none') ||
    Boolean(shot.loraPath) ||
    (shot.spectralMode || 'off') !== 'off'
  const continuityActive = Boolean(shot.cutToNext?.kind || shot.sceneTag)

  return (
    <aside className="panel inspector-panel-shell" data-testid="region-inspector">
      {/* 1. 固定头：镜头编号/标题 + 唯一模态分段 + 自动引擎标签 */}
      <ShotInspectorHeader
        shot={shot}
        hwStatus={hwStatus}
        busy={busy}
        onPatchShot={onPatchShot}
        onJumpToEngineTab={() => setActiveTab('engine')}
      />

      {/* 2. 四分页标签栏 */}
      <div className="inspector-tabs" data-testid="inspector-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'visual'}
          data-testid="inspector-tab-visual"
          className={`inspector-tab-btn ${activeTab === 'visual' ? 'active' : ''}`}
          onClick={() => setActiveTab('visual')}
        >
          <span>🎬 画面</span>
          {warnings.length > 0 && <span className="inspector-tab-dot warn" title="提示词存在门禁告警" />}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'spec'}
          data-testid="inspector-tab-spec"
          className={`inspector-tab-btn ${activeTab === 'spec' ? 'active' : ''}`}
          onClick={() => setActiveTab('spec')}
          title={`当前规格：${specBadge}`}
        >
          <span>📐 规格</span>
          <span className="inspector-tab-hint">{specBadge}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'engine'}
          data-testid="inspector-tab-engine"
          className={`inspector-tab-btn ${activeTab === 'engine' ? 'active' : ''}`}
          onClick={() => setActiveTab('engine')}
        >
          <span>⚙ 引擎</span>
          {engineActive && <span className="inspector-tab-dot ok" title="已配置引擎/超分/LoRA/加速" />}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'continuity'}
          data-testid="inspector-tab-continuity"
          className={`inspector-tab-btn ${activeTab === 'continuity' ? 'active' : ''}`}
          onClick={() => setActiveTab('continuity')}
        >
          <span>🔗 连戏</span>
          {continuityActive && <span className="inspector-tab-dot ok" title="已配置跨镜连戏或场次标签" />}
        </button>
      </div>

      {/* 3. 中间唯一滚动体 */}
      <div className="panel-body inspector-tab-scroll" data-testid="inspector-scroll-body">
        {activeTab === 'visual' && (
          <VisualTab
            shot={shot}
            shots={shots}
            assets={assets}
            hwStatus={hwStatus}
            prompt={prompt}
            warnings={warnings}
            onChangePrompt={setPrompt}
            onCommitPrompt={commitPromptIfChanged}
            onPatchShot={onPatchShot}
            onBindRefs={onBindRefs}
            onClearRef={onClearRef}
            onPickAndBindImage={onPickAndBindImage}
            onPickMotionVideo={onPickMotionVideo}
          />
        )}

        {activeTab === 'spec' && (
          <SpecTab shot={shot} onPatchShot={onPatchShot} />
        )}

        {activeTab === 'engine' && (
          <EngineTab shot={shot} hwStatus={hwStatus} onPatchShot={onPatchShot} />
        )}

        {activeTab === 'continuity' && (
          <ContinuityTab
            shot={shot}
            shots={shots}
            prompt={prompt}
            onChangePrompt={setPrompt}
            onPatchShot={onPatchShot}
          />
        )}
      </div>

      {/* 4. 固定底：任何滚动位置都可见的 Draft 渲染 / 精修 ▾ / 预计耗时显存 */}
      <ShotRenderFooter
        shot={shot}
        busy={busy}
        disabledReason={blockingWarning}
        onBeforeRender={commitPromptIfChanged}
        onRenderDraft={onRenderDraft}
        onRefineShot={onRefineShot}
        onPatchShot={onPatchShot}
      />
    </aside>
  )
}
