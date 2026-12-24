// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import {
  alignH3Frames,
  detectPromptWarnings,
  type QualityTier,
  type StudioAsset,
  type StudioShot,
  type TelaHardwareStatus
} from '../studioTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import type { EngineStatusSnapshot } from '../../../../shared/telaEngineTypes'
import { StudioIcon } from '../../components/Icons'
import { ShotInspectorHeader } from './inspector/ShotInspectorHeader'
import {
  ShotRenderFooter,
  type CapabilityStatusMap,
  type MissingCapabilityInfo
} from './inspector/ShotRenderFooter'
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
  telaStatus?: EngineStatusSnapshot | null
  onOpenEngineSettings?: () => void
  busy: boolean
  lang?: UILanguage
  missingCapabilityInfo?: MissingCapabilityInfo | null
  capabilities?: CapabilityStatusMap | null
  onOpenModelDownload?: (packId?: string) => void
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
  telaStatus,
  onOpenEngineSettings,
  busy,
  lang,
  missingCapabilityInfo,
  capabilities,
  onOpenModelDownload,
  onPatchShot,
  onBindRefs,
  onClearRef,
  onPickAndBindImage,
  onPickMotionVideo,
  onRenderDraft,
  onRefineShot
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [activeTab, setActiveTab] = useState<InspectorTabId>('visual')
  const [prompt, setPrompt] = useState('')

  useEffect(() => {
    setPrompt(shot?.prompt || '')
  }, [shot?.id, shot?.prompt])

  if (!shot) {
    return (
      <aside className="panel inspector-panel-shell" data-testid="region-inspector">
        <div className="panel-header">
          <span className="panel-title">{t('inspTitle')}</span>
        </div>
        <div className="panel-body" style={{ paddingTop: 28 }}>
          <div className="dc-empty-state-card compact" data-testid="produce-inspector-empty-card">
            <div className="dc-empty-state-icon" aria-hidden="true">
              <StudioIcon name="sliders" size={16} />
            </div>
            <div className="dc-empty-state-desc">{t('inspEmptySelectShot')}</div>
          </div>
        </div>
      </aside>
    )
  }

  const warnings = detectPromptWarnings(prompt, shot.mode, activeLang)
  const ellipsisWarn = t('promptWarnEllipsisSubtitle')
  const blockingWarning = warnings.find((w) => w !== ellipsisWarn)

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
      {/* 1. Fixed header: shot code/title + mode segments + auto engine pill */}
      <ShotInspectorHeader
        shot={shot}
        hwStatus={hwStatus}
        busy={busy}
        lang={activeLang}
        onPatchShot={onPatchShot}
        onJumpToEngineTab={() => setActiveTab('engine')}
      />

      {/* 2. Four-tab navigation bar */}
      <div className="inspector-tabs" data-testid="inspector-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'visual'}
          data-testid="inspector-tab-visual"
          className={`inspector-tab-btn ${activeTab === 'visual' ? 'active' : ''}`}
          onClick={() => setActiveTab('visual')}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <StudioIcon name="clapper" size={13} />
            {t('inspTabVisual')}
          </span>
          {warnings.length > 0 && <span className="inspector-tab-dot warn" title={t('inspTabVisualWarnTip')} />}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'spec'}
          data-testid="inspector-tab-spec"
          className={`inspector-tab-btn ${activeTab === 'spec' ? 'active' : ''}`}
          onClick={() => setActiveTab('spec')}
          title={t('inspTabSpecTitle', { spec: specBadge })}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <StudioIcon name="ruler" size={13} />
            {t('inspTabSpec')}
          </span>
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
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <StudioIcon name="gear" size={13} />
            {t('inspTabEngine')}
          </span>
          {engineActive && <span className="inspector-tab-dot ok" title={t('inspTabEngineActiveTip')} />}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'continuity'}
          data-testid="inspector-tab-continuity"
          className={`inspector-tab-btn ${activeTab === 'continuity' ? 'active' : ''}`}
          onClick={() => setActiveTab('continuity')}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <StudioIcon name="link" size={13} />
            {t('inspTabContinuity')}
          </span>
          {continuityActive && <span className="inspector-tab-dot ok" title={t('inspTabContinuityActiveTip')} />}
        </button>
      </div>

      {/* 3. Single scrollable body */}
      <div className="panel-body inspector-tab-scroll" data-testid="inspector-scroll-body">
        {activeTab === 'visual' && (
          <VisualTab
            shot={shot}
            shots={shots}
            assets={assets}
            hwStatus={hwStatus}
            prompt={prompt}
            warnings={warnings}
            lang={activeLang}
            onChangePrompt={setPrompt}
            onCommitPrompt={commitPromptIfChanged}
            onPatchShot={onPatchShot}
            onBindRefs={onBindRefs}
            onClearRef={onClearRef}
            onPickAndBindImage={onPickAndBindImage}
            onPickMotionVideo={onPickMotionVideo}
          />
        )}

        {activeTab === 'spec' && <SpecTab shot={shot} lang={activeLang} onPatchShot={onPatchShot} />}

        {activeTab === 'engine' && (
          <EngineTab shot={shot} hwStatus={hwStatus} lang={activeLang} onPatchShot={onPatchShot} />
        )}

        {activeTab === 'continuity' && (
          <ContinuityTab
            shot={shot}
            shots={shots}
            prompt={prompt}
            lang={activeLang}
            onChangePrompt={setPrompt}
            onPatchShot={onPatchShot}
          />
        )}
      </div>

      {/* 4. Fixed footer: always-visible Draft / Refine / telemetry */}
      <ShotRenderFooter
        shot={shot}
        busy={busy}
        disabledReason={blockingWarning}
        lang={activeLang}
        telaStatus={telaStatus}
        hwStatus={hwStatus}
        onOpenEngineSettings={onOpenEngineSettings}
        missingCapabilityInfo={missingCapabilityInfo}
        capabilities={capabilities}
        onOpenModelDownload={onOpenModelDownload}
        onBeforeRender={commitPromptIfChanged}
        onRenderDraft={onRenderDraft}
        onRefineShot={onRefineShot}
        onPatchShot={onPatchShot}
      />
    </aside>
  )
}
