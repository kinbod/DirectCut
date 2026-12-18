// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import type { StudioTemplateInfo } from '@shared/studioTypes'
import '../styles/studio-workbenches-a.css'

export interface TemplateDetailModalProps {
  template: StudioTemplateInfo | null
  allTemplates?: StudioTemplateInfo[]
  busy: boolean
  onClose: () => void
  onSelectTemplate?: (tpl: StudioTemplateInfo) => void
  onRemix: (template: StudioTemplateInfo, projectName: string, targetMode: 'canvas' | 'video') => Promise<void>
  onExportJson: (template: StudioTemplateInfo) => Promise<void>
  onDeleteCustom?: (template: StudioTemplateInfo) => Promise<void>
}

const CATEGORY_LABELS: Record<string, string> = {
  'short-drama': '短剧',
  'comic-drama': '漫剧',
  'music-mv': '舞台 MV',
  commercial: '商业广告',
  'motion-ref': '动作参考',
  director3d: '3D 预演',
  'ab-test': '对比评测',
  custom: '我的自定义'
}

export const TemplateDetailModal: React.FC<TemplateDetailModalProps> = ({
  template,
  allTemplates = [],
  busy,
  onClose,
  onSelectTemplate,
  onRemix,
  onExportJson,
  onDeleteCustom
}) => {
  const [projectName, setProjectName] = useState('')
  const [targetMode, setTargetMode] = useState<'canvas' | 'video'>('canvas')
  const [detailTab, setDetailTab] = useState<'workflow' | 'premise'>('workflow')

  useEffect(() => {
    if (!template) return
    setProjectName(`${template.name} · 创作副本`)
    setTargetMode(template.category === 'director3d' ? 'canvas' : 'canvas')
    setDetailTab('workflow')
  }, [template])

  useEffect(() => {
    if (!template) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [template, onClose])

  const relatedTemplates = useMemo(() => {
    if (!template) return []
    return allTemplates
      .filter((t) => t.id !== template.id && (t.category === template.category || t.aspectRatio === template.aspectRatio))
      .slice(0, 4)
  }, [allTemplates, template])

  if (!template) return null

  const gradient = template.posterGradient || 'linear-gradient(135deg, #1b2838 0%, #3a4f6d 55%, #ff4a1c 100%)'
  const accent = template.posterAccent || '#ff4a1c'
  const isPortrait = template.aspectRatio === '9:16' || template.aspectRatio === '3:4' || template.aspectRatio === '2:3'
  const isCustom = template.builtin === false || template.category === 'custom'
  const highlights = template.workflowHighlights && template.workflowHighlights.length > 0
    ? template.workflowHighlights
    : ['模板工程初始化', `${template.shotCount} 镜分镜连戏`, 'Tela 本地渲染与导出']

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card tpl-modal-card"
        data-testid="modal-template-detail"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span className="panel-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              🎬 {template.name}
            </span>
            {template.badge && (
              <span className="wb-pill accent">{template.badge}</span>
            )}
            {isCustom && (
              <span className="wb-pill purple">自定义模板</span>
            )}
          </div>
          <button className="btn btn-xs" onClick={onClose} data-testid="btn-template-detail-close" title="关闭 (Esc)">关闭</button>
        </div>

        <div className="modal-body">
          <div className="tpl-modal-split">
            <div className="tpl-modal-stage">
              <div className="tpl-modal-stage-backdrop" style={{ background: gradient }} />
              <div
                className={`tpl-modal-poster ${isPortrait ? 'portrait' : ''}`}
                style={{ background: gradient }}
              >
                <div className="tpl-poster-top">
                  <span className="tpl-poster-badge" style={{ borderColor: accent }}>
                    {template.posterTag || CATEGORY_LABELS[template.category] || template.category}
                  </span>
                  <span className="tpl-poster-badge">
                    {template.aspectRatio} · {template.resolution}
                  </span>
                </div>
                <div style={{ margin: '12px 0' }}>
                  <div style={{ fontSize: 11, opacity: 0.85, marginBottom: 4 }}>
                    {template.author || 'DirectStudio 原创'}
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>
                    {template.name}
                  </div>
                </div>
                <div className="tpl-poster-bottom">
                  <span className="tpl-poster-badge">{template.shotCount} 镜脚本</span>
                  <span className="tpl-poster-badge">{template.estTimeHint || '约 3 分钟出片'}</span>
                </div>
              </div>
            </div>

            <div className="tpl-modal-inspector">
              <div className="tpl-modal-meta-grid">
                <div className="tpl-modal-meta-item">
                  <div className="tpl-modal-meta-k">画幅 / 分辨率</div>
                  <div className="tpl-modal-meta-v">{template.aspectRatio} · {template.resolution}</div>
                </div>
                <div className="tpl-modal-meta-item">
                  <div className="tpl-modal-meta-k">分镜结构</div>
                  <div className="tpl-modal-meta-v">{template.shotCount} 镜工程</div>
                </div>
                <div className="tpl-modal-meta-item">
                  <div className="tpl-modal-meta-k">预计渲染提示</div>
                  <div className="tpl-modal-meta-v">{template.estTimeHint || '约 3 分钟'}</div>
                </div>
                <div className="tpl-modal-meta-item">
                  <div className="tpl-modal-meta-k">所属分类</div>
                  <div className="tpl-modal-meta-v">{CATEGORY_LABELS[template.category] || template.category}</div>
                </div>
              </div>

              <div style={{ fontSize: 12, color: 'var(--text-1)', lineHeight: 1.6 }}>
                {template.description}
              </div>

              <div className="field" style={{ marginBottom: 4 }}>
                <label className="field-label">新工程名称</label>
                <input
                  className="input"
                  data-testid="input-template-project-name"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="输入要创建的新工程名称..."
                />
              </div>

              <div className="field" style={{ marginBottom: 6 }}>
                <label className="field-label">套用后进入工作台</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`tab-chip ${targetMode === 'canvas' ? 'active' : ''}`}
                    onClick={() => setTargetMode('canvas')}
                  >
                    🕸 无限画布 (DAG)
                  </button>
                  <button
                    type="button"
                    className={`tab-chip ${targetMode === 'video' ? 'active' : ''}`}
                    onClick={() => setTargetMode('video')}
                  >
                    🎬 视频分镜制片台
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
                <button
                  className="btn btn-accent"
                  style={{ flex: 1 }}
                  data-testid="btn-template-remix"
                  disabled={busy}
                  onClick={() => void onRemix(template, projectName.trim() || template.name, targetMode)}
                >
                  ⚡ 一键套用 Remix 创建工程
                </button>
                <button
                  className="btn"
                  data-testid="btn-template-export-json"
                  disabled={busy}
                  onClick={() => void onExportJson(template)}
                >
                  导出 JSON
                </button>
                {isCustom && onDeleteCustom && (
                  <button
                    className="btn"
                    style={{ borderColor: 'rgba(239, 68, 68, 0.5)', color: 'var(--red)' }}
                    data-testid="btn-template-delete"
                    disabled={busy}
                    onClick={() => void onDeleteCustom(template)}
                  >
                    删除模板
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="tab-row" style={{ paddingLeft: 0, paddingRight: 0, marginBottom: 10 }}>
            <button
              className={`tab-chip ${detailTab === 'workflow' ? 'active' : ''}`}
              onClick={() => setDetailTab('workflow')}
            >
              工作流节点路径 ({highlights.length})
            </button>
            <button
              className={`tab-chip ${detailTab === 'premise' ? 'active' : ''}`}
              onClick={() => setDetailTab('premise')}
            >
              参考样例梗概 &amp; 标签
            </button>
          </div>

          {detailTab === 'workflow' ? (
            <div className="tpl-workflow-strip" style={{ padding: '10px 12px', marginBottom: 12 }}>
              {highlights.map((step, idx) => (
                <React.Fragment key={idx}>
                  <span className="tpl-wf-step" style={{ padding: '4px 9px', fontSize: 11 }}>
                    {idx + 1}. {step}
                  </span>
                  {idx < highlights.length - 1 && <span className="tpl-wf-arrow">→</span>}
                </React.Fragment>
              ))}
            </div>
          ) : (
            <div className="tpl-modal-premise">
              <div style={{ fontWeight: 700, color: 'var(--text-0)', marginBottom: 4 }}>
                参考剧情 / 样例梗概
              </div>
              <div>{template.samplePremise || template.description}</div>
              <div className="tpl-tag-row" style={{ marginTop: 10 }}>
                {template.tags.map((tag) => (
                  <span key={tag} className="tpl-tag">#{tag}</span>
                ))}
              </div>
            </div>
          )}

          {relatedTemplates.length > 0 && onSelectTemplate && (
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>
                同类或同画幅模板推荐
              </div>
              <div className="tpl-related-grid">
                {relatedTemplates.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    className="tpl-related-card"
                    onClick={() => onSelectTemplate(rel)}
                  >
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-0)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>
                      {rel.name}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-2)' }}>
                      {rel.aspectRatio} · {rel.resolution} · {rel.shotCount} 镜
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
