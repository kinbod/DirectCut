// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { StudioIcon } from '../components/Icons'
import { TelaFirstRunWizard } from '../components/TelaFirstRunWizard'
import type { AppLanguage } from '../i18n'
import type { ShellSubModeId } from '../shell/stages'
import { CanvasStudioView, Director3DStageView, InteractiveStoryView } from '../studio'
import type { StudioCanvasGraph, StudioSubtitleCue } from '../studio/studioTypes'
import type { StudioWorkspaceController } from './useStudioWorkspace'

export interface ComposeStageProps {
  language: AppLanguage
  subMode: ShellSubModeId
  studio: StudioWorkspaceController
  onNavigateSubMode: (mode: ShellSubModeId) => void
  onOpenTelaSettings: () => void
  onNotify: (msg: string, err?: boolean) => void
}

export const ComposeStage: React.FC<ComposeStageProps> = ({
  language,
  subMode,
  studio,
  onNavigateSubMode,
  onOpenTelaSettings,
  onNotify
}) => {
  const zh = language === 'zh-CN'

  const renderTelaGate = () => (
    <>
      {studio.showTelaUnconfiguredBanner && (
        <div className="dc-tela-banner">
          <div className="dc-tela-banner-main">
            <StudioIcon name="alert" size={13} />
            <span>
              {zh
                ? '编排画布与 3D 预演支持离线设计；渲染视频前请配置 Tela AI 引擎。'
                : 'Canvas and 3D previz work offline; configure Tela before rendering video.'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="tool-btn" onClick={() => studio.setWizardDismissed(false)}>
              {zh ? '打开四步引导' : 'Setup Wizard'}
            </button>
            <button type="button" className="pill-btn" onClick={onOpenTelaSettings}>
              {zh ? '配置 AI 引擎' : 'AI Engine'}
            </button>
          </div>
        </div>
      )}
      {studio.showTelaFirstRunWizard && (
        <div className="dc-tela-wizard-overlay">
          <TelaFirstRunWizard
            language={language}
            status={studio.telaStatus}
            onDismiss={() => studio.setWizardDismissed(true)}
            onConfigured={(st) => {
              studio.setTelaStatus(st)
              studio.setWizardDismissed(true)
            }}
            onOpenSettings={onOpenTelaSettings}
            onToast={(m) => onNotify(m, false)}
          />
        </div>
      )}
    </>
  )

  if (subMode === 'mode-director3d') {
    return (
      <div className="dc-stage-page" data-testid="stage-view-director3d">
        {renderTelaGate()}
        <Director3DStageView
          lang={language}
          initialStage3d={studio.project?.stage3d}
          shots={studio.shots}
          assets={studio.assets}
          selectedShotId={studio.selectedShot?.id || ''}
          busy={studio.busy}
          onRefreshState={studio.refreshState}
          onSyncShotPrompt={async (shotId, prompt) => {
            await studio.runAction(
              'update_shot',
              { shotId, patch: { prompt } },
              zh ? '已将 3D 空间提示词同步至分镜' : 'Synced 3D spatial prompt to shot'
            )
          }}
          onOpenShotInVideo={(shotId) => {
            void studio.runAction('set_studio_ui', { selectedShotId: shotId }, undefined, false)
            onNavigateSubMode('mode-video')
          }}
          onNotify={onNotify}
        />
      </div>
    )
  }

  if (subMode === 'mode-interactive') {
    return (
      <div className="dc-stage-page" data-testid="stage-view-interactive">
        {renderTelaGate()}
        <InteractiveStoryView
          lang={language}
          initialStory={studio.project?.interactiveStory || null}
          assets={studio.assets}
          shots={studio.shots}
          busy={studio.busy}
          onRefreshState={studio.refreshState}
          onOpenShotInVideo={(shotId) => {
            void studio.runAction('set_studio_ui', { selectedShotId: shotId }, undefined, false)
            onNavigateSubMode('mode-video')
          }}
          onNotify={onNotify}
        />
      </div>
    )
  }

  // Default: mode-canvas
  return (
    <div className="dc-stage-page" data-testid="stage-view-canvas">
      {renderTelaGate()}
      <CanvasStudioView
        lang={language}
        graph={studio.canvasGraph}
        subtitles={(studio.project?.subtitles || []) as StudioSubtitleCue[]}
        assets={studio.assets}
        shots={studio.shots}
        hwStatus={studio.hwStatus}
        busy={studio.busy}
        onRefreshGraph={studio.refreshCanvasGraph}
        onMutateGraph={async (ops, expectedRevision, quiet) => {
          const res = await studio.runAction<StudioCanvasGraph>(
            'mutate_canvas_graph',
            {
              ...ops,
              ...(expectedRevision !== undefined ? { expectedRevision } : {})
            },
            quiet ? undefined : zh ? '画布已更新' : 'Canvas updated',
            false
          )
          if (res) {
            studio.setCanvasGraph({ revision: res.revision, nodes: res.nodes || [], edges: res.edges || [] })
            return true
          }
          return false
        }}
        onOpenShot={(shotId) => {
          void studio.runAction('set_studio_ui', { selectedShotId: shotId }, undefined, false)
          onNavigateSubMode('mode-video')
        }}
        onSynthesizeAndLipSync={async (shotId, text, speaker) => {
          const vo = await studio.runAction<{ outputPath: string; durationSec: number }>('synthesize_voiceover', {
            shotId,
            text,
            speaker,
            engine: 'auto',
            bindToShot: true,
            updateSubtitle: true
          })
          if (!vo) return
          await studio.runAction(
            'apply_lip_sync',
            { shotId, tier: 'draft', async: true },
            zh ? `已合成 ${vo.durationSec.toFixed(2)}s 配音并提交口型同步` : `Voiceover synthesized (${vo.durationSec.toFixed(2)}s) & lip-sync queued`,
            false
          )
          await studio.refreshCanvasGraph(false)
        }}
        onAutoSubtitles={async () => {
          const r = await studio.runAction<{ cueCount: number }>('manage_subtitles', { action: 'auto_from_shots' })
          if (r) {
            onNotify(zh ? `已自动生成 ${r.cueCount} 条字幕` : `Generated ${r.cueCount} subtitle cues`)
            await studio.refreshCanvasGraph(false)
          }
        }}
        onExportSubtitledCut={async () => {
          const r = await studio.runAction<{ outputPath: string }>('export_rough_cut', {
            burnSubtitles: true,
            embedSubtitles: true,
            normalizeLoudness: true
          })
          if (r) onNotify(zh ? `已导出带字幕成片: ${r.outputPath}` : `Exported cut: ${r.outputPath}`)
        }}
        onSaveTemplate={async () => {
          const tplName = `${studio.project?.name || 'Canvas'} Template`
          await studio.runAction(
            'manage_templates',
            {
              action: 'save_current',
              name: tplName,
              category: 'short-drama',
              description: `Saved from DAG canvas (${studio.canvasGraph?.nodes?.length || 0} nodes)`,
              badge: 'Canvas',
              tags: ['canvas', 'custom']
            },
            zh ? `已保存模板「${tplName}」` : `Saved template "${tplName}"`
          )
        }}
        onSyncShotPrompt={async (shotId, prompt, title) => {
          await studio.runAction(
            'update_shot',
            { shotId, patch: { prompt, ...(title ? { title } : {}) } },
            zh ? '节点与分镜提示词已同步' : 'Synced shot prompt',
            false
          )
        }}
        onPatchShot={async (shotId, patch) => {
          await studio.runAction('update_shot', { shotId, patch }, undefined, false)
          await studio.refreshCanvasGraph(false)
        }}
        onRenderShotDraft={(shotId) => {
          void studio.runAction('render_shot_draft', { shotId, async: true }, zh ? '已提交 Draft 渲染队列' : 'Queued Draft render', false)
        }}
        onRefineShot={(shotId, tier) => {
          void studio.runAction('refine_shot', { shotId, tier, async: true }, zh ? `已提交 ${tier} 精修队列` : `Queued ${tier} refine`, false)
        }}
      />
    </div>
  )
}
