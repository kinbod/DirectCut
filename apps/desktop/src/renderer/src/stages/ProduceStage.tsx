// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { Suspense, useEffect, useRef, useState } from 'react'
import '../studio/styles/index.css'
import { StudioIcon } from '../components/Icons'
import { PromptTextarea } from '../components/PromptInput'
import type { AppLanguage } from '../i18n'
import { StudioI18nProvider } from '../i18nStudio'
import { StageToolbar } from '../shell/StageToolbar'
import type { ShellSubModeId } from '../shell/stages'
import { AssetSidebar } from '../studio/components/AssetSidebar'
import { DirectorPresetDrawer } from '../studio/components/DirectorPresetDrawer'
import { MonitorStage } from '../studio/components/MonitorStage'
import { ShotInspector } from '../studio/components/ShotInspector'
import { StoryboardDock } from '../studio/components/StoryboardDock'
import { CreationWorkflowBar } from '../studio/components/CreationWorkflowBar'
import { CreationBatchBar } from '../studio/components/CreationBatchBar'
import { appendPresetSnippet } from '../studio/directorPresets'
import {
  IMAGE_ASPECT_RATIOS,
  getFallbackImageModels,
  getImageResolutionTiers,
  resolveImageDimensions,
  type ImageAspectRatio,
  type ImageModelId,
  type ImageResolutionTier,
  type QualityTier
} from '../studio/studioTypes'
import type { StudioWorkspaceController } from './useStudioWorkspace'

const LazyTelaFirstRunWizard = React.lazy(() =>
  import('../components/TelaFirstRunWizard').then((m) => ({ default: m.TelaFirstRunWizard }))
)

export interface ProduceStageProps {
  language: AppLanguage
  studio: StudioWorkspaceController
  onNavigateSubMode: (mode: ShellSubModeId) => void
  onOpenTelaSettings: () => void
  onOpenModelDownload?: (packId?: string) => void
  onOpenHealthCheck: () => void
  timelineShotCount?: number
  checkedShotIds: string[]
  onCheckedShotIdsChange: React.Dispatch<React.SetStateAction<string[]>>
  onPushShotsToTimeline: (opts: { scope: 'current' | 'selected' | 'all'; shotIds?: string[] }) => Promise<void>
  onNotify: (msg: string, err?: boolean) => void
}

function readNum(key: string, fallback: number, min: number, max: number): number {
  try {
    const v = Number(window.localStorage.getItem(key))
    if (Number.isFinite(v) && v >= min && v <= max) return v
  } catch {
    // ignore
  }
  return fallback
}

function readBool(key: string, fallback = false): boolean {
  try {
    const v = window.localStorage.getItem(key)
    if (v === '1') return true
    if (v === '0') return false
  } catch {
    // ignore
  }
  return fallback
}

export const ProduceStage: React.FC<ProduceStageProps> = ({
  language,
  studio,
  onNavigateSubMode,
  onOpenTelaSettings,
  onOpenModelDownload,
  onOpenHealthCheck,
  timelineShotCount = 0,
  checkedShotIds,
  onCheckedShotIdsChange,
  onPushShotsToTimeline,
  onNotify
}) => {
  const zh = language === 'zh-CN'

  const [leftColWidth, setLeftColWidth] = useState(() => readNum('dc.produce.leftW', 256, 200, 420))
  const [rightColWidth, setRightColWidth] = useState(() => readNum('dc.produce.rightW', 340, 270, 500))
  const [leftCollapsed, setLeftCollapsed] = useState(() => readBool('dc.produce.leftCollapsed', false))
  const [rightCollapsed, setRightCollapsed] = useState(() => readBool('dc.produce.rightCollapsed', false))
  const [storyboardCollapsed, setStoryboardCollapsed] = useState(() => readBool('dc.produce.sbCollapsed', false))
  const [showPresetStrip, setShowPresetStrip] = useState(false)
  const [pushMenuOpen, setPushMenuOpen] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const setCheckedShotIds = onCheckedShotIdsChange
  const pushMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const validIds = new Set(studio.shots.map((shot) => shot.id))
    setCheckedShotIds((prev) => {
      const next = prev.filter((id) => validIds.has(id))
      return next.length === prev.length ? prev : next
    })
  }, [studio.shots])

  useEffect(() => {
    if (!pushMenuOpen) return
    const onDown = (e: MouseEvent): void => {
      if (pushMenuRef.current && !pushMenuRef.current.contains(e.target as Node)) {
        setPushMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPushMenuOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [pushMenuOpen])

  // Quick image card generator modal state
  const [genKind, setGenKind] = useState<'character' | 'prop' | 'scene'>('character')
  const [genName, setGenName] = useState('Hero_Portrait')
  const [genModel, setGenModel] = useState<ImageModelId>('ideogram_4_6')
  const [genResTier, setGenResTier] = useState<Exclude<ImageResolutionTier, 'custom'>>('1k')
  const [genRatio, setGenRatio] = useState<ImageAspectRatio>('1:1')
  const [genPrompt, setGenPrompt] = useState(
    'Bright natural daylight portrait, 85mm lens, clean warm background, Kodak Portra 400., skntxtr'
  )

  const startResizeColumn = (side: 'left' | 'right', e: React.MouseEvent<HTMLDivElement>): void => {
    e.preventDefault()
    const startX = e.clientX
    const startW = side === 'left' ? leftColWidth : rightColWidth
    let latestW = startW
    const onMove = (mv: MouseEvent): void => {
      const delta = mv.clientX - startX
      latestW =
        side === 'left'
          ? Math.max(200, Math.min(420, startW + delta))
          : Math.max(270, Math.min(500, startW - delta))
      if (side === 'left') setLeftColWidth(latestW)
      else setRightColWidth(latestW)
    }
    const onUp = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      try {
        window.localStorage.setItem(side === 'left' ? 'dc.produce.leftW' : 'dc.produce.rightW', String(latestW))
      } catch {
        // ignore
      }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const selectedShot = studio.selectedShot
  const shotsWithTakes = studio.shots.filter((s) => Array.isArray(s.takes) && s.takes.length > 0)
  const effectiveSelectedIds = checkedShotIds.length > 0
    ? checkedShotIds.filter((id) => studio.shots.some((s) => s.id === id))
    : selectedShot
      ? [selectedShot.id]
      : []

  const runPushAction = async (scope: 'current' | 'selected' | 'all'): Promise<void> => {
    if (pushBusy) return
    setPushMenuOpen(false)
    const shotIds =
      scope === 'current'
        ? selectedShot
          ? [selectedShot.id]
          : []
        : scope === 'selected'
          ? effectiveSelectedIds
          : undefined
    if (scope !== 'all' && (!shotIds || shotIds.length === 0)) {
      onNotify(zh ? '请先选中至少一个已渲染 Take 的镜头' : 'Select at least one shot with a rendered take', true)
      return
    }
    setPushBusy(true)
    try {
      await onPushShotsToTimeline({ scope, shotIds })
    } finally {
      setPushBusy(false)
    }
  }

  const runCheckedDraft = (): void => {
    const shotIds = checkedShotIds.filter((id) => studio.shots.some((shot) => shot.id === id))
    if (shotIds.length === 0) return
    void studio.runAction(
      'batch_render_shots',
      { shotIds, tier: 'draft', reuseUnchanged: true, wait: false },
      zh ? `已提交 ${shotIds.length} 个选中镜头；相同输入由执行器复用` : `Queued ${shotIds.length} selected shots; matching inputs are reused by the executor`,
      false
    )
  }

  return (
    <StudioI18nProvider lang={language}>
      <div className="dc-stage-page" data-testid="stage-view-produce">
      {/* Unified Produce StageToolbar (P1 #9 / #7 / #8) */}
      <StageToolbar
        testId="produce-stage-toolbar"
        className="uxcp-stage-toolbar"
        left={
          <>
            <button
              type="button"
              className={`tool-btn uxcp-toggle ${showPresetStrip ? 'is-selected' : ''}`}
              data-testid="produce-toggle-presets"
              onClick={() => setShowPresetStrip((v) => !v)}
            >
              <StudioIcon name="sliders" size={12} />
              <span>{zh ? '导演预设抽屉' : 'Director Presets'}</span>
            </button>
            <button
              type="button"
              className="tool-btn"
              data-testid="produce-btn-health-check"
              onClick={onOpenHealthCheck}
              title={zh ? '发射前 5 维巡检与工程体检' : 'Preflight 5D audit & project health check'}
            >
              <StudioIcon name="shield" size={12} />
              <span>{zh ? '工程体检' : 'Health Check'}</span>
            </button>
          </>
        }
        right={
          <div ref={pushMenuRef} className="dc-push-menu-wrap">
            <button
              type="button"
              className={`tool-btn uxcp-toggle ${pushMenuOpen ? 'is-selected' : ''}`}
              data-testid="btn-push-to-timeline"
              disabled={pushBusy}
              aria-haspopup="menu"
              aria-expanded={pushMenuOpen}
              onClick={() => setPushMenuOpen((v) => !v)}
              title={zh ? '将分镜活跃渲染版本推送至剪辑时间线（保留镜头/版本血缘与标记）' : 'Push storyboard takes to editing timeline'}
            >
              <StudioIcon name="scissors" size={12} />
              <span>{zh ? '上时间线 ▾' : 'To Timeline ▾'}</span>
            </button>

            {pushMenuOpen && (
              <div className="dc-popover dc-push-menu-popover" role="menu" data-testid="push-to-timeline-menu">
                <button
                  type="button"
                  role="menuitem"
                  data-testid="btn-push-current-shot"
                  className="dc-menu-item"
                  disabled={!selectedShot}
                  onClick={() => void runPushAction('current')}
                >
                  <span className="dc-menu-item-main">
                    <StudioIcon name="clapper" size={12} />
                    <span>
                      {zh
                        ? `推送当前镜头${selectedShot ? ` (${selectedShot.code})` : ''}`
                        : `Push Current Shot${selectedShot ? ` (${selectedShot.code})` : ''}`}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="btn-push-selected-shots"
                  className="dc-menu-item"
                  disabled={effectiveSelectedIds.length === 0}
                  onClick={() => void runPushAction('selected')}
                >
                  <span className="dc-menu-item-main">
                    <StudioIcon name="layers" size={12} />
                    <span>
                      {zh
                        ? `推送选中镜头 (${effectiveSelectedIds.length})`
                        : `Push Selected Shots (${effectiveSelectedIds.length})`}
                    </span>
                  </span>
                </button>
                <div className="dc-menu-divider" />
                <button
                  type="button"
                  role="menuitem"
                  data-testid="btn-push-all-shots"
                  className="dc-menu-item"
                  disabled={studio.shots.length === 0}
                  onClick={() => void runPushAction('all')}
                >
                  <span className="dc-menu-item-main">
                    <StudioIcon name="rocket" size={12} />
                    <span>
                      {zh
                        ? `推送全部镜头 (${shotsWithTakes.length}/${studio.shots.length})`
                        : `Push All Shots (${shotsWithTakes.length}/${studio.shots.length})`}
                    </span>
                  </span>
                </button>
                {selectedShot && (
                  <>
                    <div className="dc-menu-divider" />
                    <button
                      type="button"
                      role="menuitem"
                      className="dc-menu-item"
                      onClick={() => {
                        setCheckedShotIds((prev) =>
                          prev.includes(selectedShot.id)
                            ? prev.filter((id) => id !== selectedShot.id)
                            : [...prev, selectedShot.id]
                        )
                      }}
                    >
                      <span className="dc-menu-item-main">
                        <StudioIcon name="pin" size={12} />
                        <span>
                          {checkedShotIds.includes(selectedShot.id)
                            ? zh ? `移出多选队列 (${selectedShot.code})` : `Remove ${selectedShot.code} from selection`
                            : zh ? `加入多选队列 (${selectedShot.code})` : `Add ${selectedShot.code} to selection`}
                        </span>
                      </span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        }
      />

      <CreationWorkflowBar
        lang={language}
        shots={studio.shots}
        jobs={studio.jobs}
        timelineShotCount={timelineShotCount}
        pushMenuOpen={pushMenuOpen}
        onOpenScript={() => onNavigateSubMode('mode-adapt')}
        onOpenStoryboard={() => onNavigateSubMode('mode-canvas')}
        onOpenPushMenu={() => setPushMenuOpen(true)}
      />

      {studio.showTelaUnconfiguredBanner && (
        <div className="dc-tela-banner">
          <div className="dc-tela-banner-main">
            <StudioIcon name="alert" size={13} />
            <span>
              {zh
                ? '尚未安装或接管 Tela 引擎；分镜与资产编排可用，启动渲染前请配置 AI 引擎。'
                : 'Tela engine not configured yet. Configure Tela before rendering shots.'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="tool-btn" onClick={() => studio.setWizardDismissed(false)}>
              {zh ? '打开四步引导' : 'Setup Wizard'}
            </button>
            <button type="button" className="pill-btn" onClick={onOpenTelaSettings}>
              {zh ? 'AI 引擎设置' : 'AI Engine'}
            </button>
          </div>
        </div>
      )}

      <CreationBatchBar
        lang={language}
        shots={studio.shots}
        selectedShotIds={checkedShotIds}
        jobs={studio.jobs}
        telaStatus={studio.telaStatus}
        busy={pushBusy || studio.busy}
        onClear={() => setCheckedShotIds([])}
        onRun={runCheckedDraft}
        onPush={() => void runPushAction('selected')}
        onOpenEngineSettings={onOpenTelaSettings}
      />

      {showPresetStrip && (
        <div style={{ padding: '6px 10px', borderBottom: '1px solid var(--stroke)', background: 'var(--panel)' }}>
          <DirectorPresetDrawer
            lang={language}
            defaultOpen
            compact
            onApplySnippet={(snippet) => {
              if (!selectedShot) {
                onNotify(zh ? '请先选中一个分镜镜头' : 'Select a shot first', true)
                return
              }
              const merged = appendPresetSnippet(selectedShot.prompt || '', snippet)
              void studio.runAction(
                'update_shot',
                { shotId: selectedShot.id, patch: { prompt: merged } },
                zh ? '已将导演预设注入当前镜头提示词' : 'Applied director preset to shot',
                false
              )
            }}
          />
        </div>
      )}

      {/* 4-Region Produce Workbench */}
      <div className="produce-grid">
        {leftCollapsed ? (
          <div className="produce-collapsed-strip">
            <button
              type="button"
              className="produce-collapsed-btn"
              data-testid="btn-expand-assets"
              onClick={() => {
                setLeftCollapsed(false)
                try {
                  window.localStorage.setItem('dc.produce.leftCollapsed', '0')
                } catch {
                  // ignore
                }
              }}
            >
              {zh ? '素材库' : 'Assets'}
            </button>
          </div>
        ) : (
          <>
            <div className="produce-col-left" style={{ width: leftColWidth }}>
              <AssetSidebar
                lang={language}
                assets={studio.assets}
                selectedAssetId={studio.uiState?.selectedAssetId || ''}
                hasSelectedShot={Boolean(selectedShot)}
                busy={studio.busy}
                onSelectAsset={(id) => void studio.runAction('set_studio_ui', { selectedAssetId: id }, undefined, false)}
                onImportAsset={(k) => void studio.handleImportAsset(k)}
                onOpenGenModal={() => studio.setShowGenModal(true)}
                onBakeRefMod={(a) =>
                  void studio.runAction(
                    'bake_refmod',
                    { refAssetId: a.id, name: `rm_${a.name}`, description: a.prompt || a.name },
                    zh ? `参考模型烘焙完成: ${a.name}` : `Baked RefMod: ${a.name}`
                  )
                }
                onBindShot={(a, role) => void studio.handleBindShot(a, role)}
                onBindViggle={studio.handleBindViggle}
                onOpenUpscaleDrawer={(target) => studio.setUpscaleDrawerTarget(target)}
                onInspectKitty={(a) => studio.handleInspectKitty({ assetId: a.id, title: a.name })}
                onOpenFolder={(p) => void window.directStudio?.openPath?.(p)}
                onDeleteAsset={(id) => void studio.runAction('delete_asset', { assetId: id }, zh ? '已移除资产' : 'Asset removed')}
              />
            </div>
            <div
              className="produce-resizer-v"
              onMouseDown={(e) => startResizeColumn('left', e)}
              title={zh ? '拖拽调整素材栏宽度' : 'Resize assets sidebar'}
            />
          </>
        )}

        <div className="produce-col-center">
          <MonitorStage
            lang={language}
            shot={selectedShot}
            busy={studio.busy}
            leftTakeId={studio.uiState?.leftTakeId || ''}
            rightTakeId={studio.uiState?.rightTakeId || ''}
            livePreview={studio.livePreview}
            onSelectTake={(tid) =>
              selectedShot &&
              void studio.runAction('manage_takes', { shotId: selectedShot.id, action: 'set_active', takeId: tid }, undefined, false)
            }
            onSetCompareTakes={(l, r) =>
              void studio.runAction('set_studio_ui', { leftTakeId: l, rightTakeId: r }, undefined, false)
            }
            onUpscaleTake={(engine) =>
              selectedShot &&
              void studio.runAction('upscale_media', { shotId: selectedShot.id, engine, async: true }, zh ? `已入队 ${engine} 超分` : `Queued ${engine} upscale`, false)
            }
            onOpenUpscaleDrawer={(target) => studio.setUpscaleDrawerTarget(target)}
            onContactSheet={async () => {
              if (!selectedShot) return
              const r = await studio.runAction<{ outputPath: string }>('get_shot_contact_sheet', {
                shotId: selectedShot.id,
                cols: 3,
                rows: 2
              })
              if (r?.outputPath) onNotify(zh ? `3×2 接触表已生成: ${r.outputPath}` : `Contact sheet saved: ${r.outputPath}`)
            }}
            onVerifyQa={async () => {
              if (!selectedShot) return
              const r = await studio.runAction<{
                pass: boolean
                width: number
                height: number
                avDriftMs: number
                decodeXerrorOk: boolean
              }>('verify_media_qa', { shotId: selectedShot.id })
              if (r) {
                onNotify(
                  `QA ${r.pass ? 'PASS' : 'FAIL'} · ${r.width}×${r.height} · Drift=${r.avDriftMs}ms`,
                  !r.pass
                )
              }
            }}
            onInspectKitty={() =>
              selectedShot &&
              void studio.handleInspectKitty({
                shotId: selectedShot.id,
                title: `${selectedShot.code} · ${selectedShot.title}`
              })
            }
            onOpenFolder={(p) => void window.directStudio?.openPath?.(p)}
            onAddShot={() => void studio.handleAddShot()}
            onRenderDraft={studio.handleRenderCurrentShot}
          />
        </div>

        {rightCollapsed ? (
          <div className="produce-collapsed-strip">
            <button
              type="button"
              className="produce-collapsed-btn"
              data-testid="btn-expand-inspector"
              onClick={() => {
                setRightCollapsed(false)
                try {
                  window.localStorage.setItem('dc.produce.rightCollapsed', '0')
                } catch {
                  // ignore
                }
              }}
            >
              {zh ? '参数检视' : 'Inspector'}
            </button>
          </div>
        ) : (
          <>
            <div
              className="produce-resizer-v"
              onMouseDown={(e) => startResizeColumn('right', e)}
              title={zh ? '拖拽调整检视器宽度' : 'Resize inspector'}
            />
            <div className="produce-col-right" style={{ width: rightColWidth }}>
              <ShotInspector
                lang={language}
                shot={selectedShot}
                shots={studio.shots}
                assets={studio.assets}
                hwStatus={studio.hwStatus}
                telaStatus={studio.telaStatus}
                onOpenEngineSettings={onOpenTelaSettings}
                busy={studio.busy}
                capabilities={studio.telaStatus?.capabilities ?? null}
                onOpenModelDownload={onOpenModelDownload}
                onPatchShot={async (shotId, patch) => {
                  await studio.runAction('update_shot', { shotId, patch }, undefined, false)
                }}
                onBindRefs={async (shotId, refs) => {
                  await studio.runAction('bind_shot_refs', { shotId, refs }, undefined, false)
                }}
                onClearRef={studio.handleClearRef}
                onPickAndBindImage={studio.handlePickAndBindImage}
                onPickMotionVideo={studio.handlePickMotionVideo}
                onRenderDraft={(shotId) =>
                  void studio.runAction('render_shot_draft', { shotId, async: true }, zh ? '已提交草稿渲染队列' : 'Queued Draft render', false)
                }
                onRefineShot={(shotId, tier: QualityTier) =>
                  void studio.runAction('refine_shot', { shotId, tier, async: true }, zh ? `已提交 ${tier} 精修队列` : `Queued ${tier} refine`, false)
                }
              />
            </div>
          </>
        )}
      </div>

      <StoryboardDock
        lang={language}
        shots={studio.shots}
        selectedShotId={selectedShot?.id || ''}
        checkedShotIds={checkedShotIds}
        onToggleCheckedShot={(shotId) =>
          setCheckedShotIds((prev) => prev.includes(shotId) ? prev.filter((id) => id !== shotId) : [...prev, shotId])
        }
        onToggleAllShots={() =>
          setCheckedShotIds((prev) => prev.length === studio.shots.length ? [] : studio.shots.map((shot) => shot.id))
        }
        viewMode={studio.uiState?.viewMode || 'storyboard'}
        jobs={studio.jobs}
        busy={studio.busy}
        collapsed={storyboardCollapsed}
        onToggleCollapse={() => {
          setStoryboardCollapsed((v) => {
            const next = !v
            try {
              window.localStorage.setItem('dc.produce.sbCollapsed', next ? '1' : '0')
            } catch {
              // ignore
            }
            return next
          })
        }}
        onChangeView={(m) => void studio.runAction('set_studio_ui', { viewMode: m }, undefined, false)}
        onSelectShot={(id) => void studio.runAction('set_studio_ui', { selectedShotId: id }, undefined, false)}
        onAddShot={() => void studio.handleAddShot()}
        onDeleteShot={(id) => void studio.runAction('delete_shots', { shotIds: [id] }, zh ? '已删除镜头' : 'Shot deleted')}
        onMoveShot={async (id, delta) => {
          const idx = studio.shots.findIndex((s) => s.id === id)
          if (idx < 0 || idx + delta < 0 || idx + delta >= studio.shots.length) return
          const order = studio.shots.map((s) => s.id)
          const [item] = order.splice(idx, 1)
          order.splice(idx + delta, 0, item)
          await studio.runAction('reorder_shots', { orderedShotIds: order })
        }}
        onOpenAuditModal={onOpenHealthCheck}
        onBatchDraft={studio.handleBatchDraft}
        onExportRoughCut={() => onNavigateSubMode('mode-export')}
        onCancelJob={(jid) => void studio.runAction('cancel_job', { jobId: jid }, zh ? '已取消任务' : 'Job cancelled', false)}
      />

      {studio.showTelaFirstRunWizard && (
        <div className="dc-tela-wizard-overlay">
          <Suspense fallback={null}>
            <LazyTelaFirstRunWizard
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
          </Suspense>
        </div>
      )}

      {/* Quick AI Image Card Generator Modal */}
      {studio.showGenModal && (
        <div className="modal-backdrop" onClick={() => studio.setShowGenModal(false)}>
          <div className="modal-sheet" style={{ width: 540, maxWidth: '94vw', padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>{zh ? '快速 AI 生图建卡' : 'Quick AI Image Card'}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => {
                    studio.setShowGenModal(false)
                    onNavigateSubMode('mode-image')
                  }}
                >
                  {zh ? '打开完整绘图台 →' : 'Full Image Studio →'}
                </button>
                <button type="button" className="tool-btn" onClick={() => studio.setShowGenModal(false)}>
                  ×
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                <span>{zh ? '生图模型' : 'Model'}</span>
                <select className="inspector-select" value={genModel} onChange={(e) => setGenModel(e.target.value as ImageModelId)}>
                  {(studio.hwStatus?.imageModels?.length ? studio.hwStatus.imageModels : getFallbackImageModels(language)).map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                <span>{zh ? '分辨率' : 'Resolution'}</span>
                <select className="inspector-select" value={genResTier} onChange={(e) => setGenResTier(e.target.value as Exclude<ImageResolutionTier, 'custom'>)}>
                  {getImageResolutionTiers(language).map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                <span>{zh ? '宽高比' : 'Aspect'}</span>
                <select className="inspector-select" value={genRatio} onChange={(e) => setGenRatio(e.target.value as ImageAspectRatio)}>
                  {IMAGE_ASPECT_RATIOS.map((r) => {
                    const d = resolveImageDimensions(genResTier, r.id)
                    return <option key={r.id} value={r.id}>{r.label} ({d.width}×{d.height})</option>
                  })}
                </select>
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                <span>{zh ? '三卡分类' : 'Category'}</span>
                <select className="inspector-select" value={genKind} onChange={(e) => setGenKind(e.target.value as 'character' | 'prop' | 'scene')}>
                  <option value="character">{zh ? '角色卡' : 'Character'}</option>
                  <option value="prop">{zh ? '道具卡' : 'Prop'}</option>
                  <option value="scene">{zh ? '场景空镜' : 'Scene'}</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                <span>{zh ? '资产名称' : 'Name'}</span>
                <input className="inspector-input" value={genName} onChange={(e) => setGenName(e.target.value)} />
              </label>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, marginBottom: 12 }}>
              <span>{zh ? '生图提示词' : 'Prompt'}</span>
              <PromptTextarea
                className="inspector-input"
                data-testid="produce-gen-prompt"
                style={{ minHeight: 72, padding: 8, resize: 'vertical' }}
                value={genPrompt}
                lang={language}
                onChange={setGenPrompt}
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="tool-btn" onClick={() => studio.setShowGenModal(false)}>
                {zh ? '取消' : 'Cancel'}
              </button>
              <button
                type="button"
                className="pill-btn prominent"
                disabled={studio.busy || !genPrompt.trim()}
                onClick={async () => {
                  studio.setShowGenModal(false)
                  const dims = resolveImageDimensions(genResTier, genRatio)
                  await studio.runAction(
                    'generate_asset_image',
                    {
                      kind: genKind,
                      name: genName || 'Hero_Card',
                      model: genModel,
                      resolution: genResTier,
                      aspectRatio: genRatio,
                      prompt: genPrompt,
                      width: dims.width,
                      height: dims.height,
                      steps: genModel === 'h3_ref2va_still' ? 12 : 8,
                      useSkinLora: true
                    },
                    zh ? `AI 建卡完成: ${genName}` : `Generated card: ${genName}`
                  )
                }}
              >
                {zh ? '立即生成' : 'Generate'}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </StudioI18nProvider>
  )
}
