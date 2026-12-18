// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import { StudioIcon } from '../components/Icons'
import { TelaFirstRunWizard } from '../components/TelaFirstRunWizard'
import type { AppLanguage } from '../i18n'
import type { ShellSubModeId } from '../shell/stages'
import {
  AssetSidebar,
  DirectorPresetDrawer,
  MonitorStage,
  ShotInspector,
  StoryboardDock,
  appendPresetSnippet
} from '../studio'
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

export interface ProduceStageProps {
  language: AppLanguage
  studio: StudioWorkspaceController
  onNavigateSubMode: (mode: ShellSubModeId) => void
  onOpenTelaSettings: () => void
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
  onNotify
}) => {
  const zh = language === 'zh-CN'

  const [leftColWidth, setLeftColWidth] = useState(() => readNum('dc.produce.leftW', 256, 200, 420))
  const [rightColWidth, setRightColWidth] = useState(() => readNum('dc.produce.rightW', 340, 270, 500))
  const [leftCollapsed, setLeftCollapsed] = useState(() => readBool('dc.produce.leftCollapsed', false))
  const [rightCollapsed, setRightCollapsed] = useState(() => readBool('dc.produce.rightCollapsed', false))
  const [storyboardCollapsed, setStoryboardCollapsed] = useState(() => readBool('dc.produce.sbCollapsed', false))
  const [showPresetStrip, setShowPresetStrip] = useState(false)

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

  return (
    <div className="dc-stage-page" data-testid="stage-view-produce">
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

      {/* Compact Produce Action Strip */}
      <div className="dc-edit-quickbar">
        <div className="dc-edit-quickbar-left">
          <button
            type="button"
            className={`tool-btn ${showPresetStrip ? 'active' : ''}`}
            data-testid="produce-toggle-presets"
            onClick={() => setShowPresetStrip((v) => !v)}
          >
            <StudioIcon name="sliders" size={12} />
            <span>{zh ? '导演预设抽屉' : 'Director Presets'}</span>
          </button>
          <button type="button" className="tool-btn" onClick={() => void studio.handleAddShot()}>
            <StudioIcon name="plus" size={12} />
            <span>{zh ? '新建镜头' : 'Add Shot'}</span>
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={() => void studio.handleRunAudit('draft')}
          >
            <StudioIcon name="shield" size={12} />
            <span>{zh ? '发射前巡检' : 'Preflight Audit'}</span>
          </button>
        </div>

        <div className="dc-edit-quickbar-right">
          <button
            type="button"
            className="pill-btn"
            data-testid="produce-send-to-timeline"
            onClick={() => void studio.handleSendShotsToTimeline()}
            title={zh ? '将分镜 Take 按故事板顺序追加至剪辑时间线' : 'Append storyboard takes to editing timeline'}
          >
            <StudioIcon name="scissors" size={12} />
            <span>{zh ? '上时间线' : 'To Timeline'}</span>
          </button>
        </div>
      </div>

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
                    zh ? `RefMod 烘焙完成: ${a.name}` : `Baked RefMod: ${a.name}`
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
                busy={studio.busy}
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
                  void studio.runAction('render_shot_draft', { shotId, async: true }, zh ? '已提交 Draft 渲染队列' : 'Queued Draft render', false)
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
        onOpenAuditModal={() => void studio.handleRunAudit('draft')}
        onBatchDraft={studio.handleBatchDraft}
        onExportRoughCut={() => onNavigateSubMode('mode-export')}
        onCancelJob={(jid) => void studio.runAction('cancel_job', { jobId: jid }, zh ? '已取消任务' : 'Job cancelled', false)}
      />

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
              <textarea
                className="inspector-input"
                style={{ minHeight: 72, padding: 8, resize: 'vertical' }}
                value={genPrompt}
                onChange={(e) => setGenPrompt(e.target.value)}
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
  )
}
