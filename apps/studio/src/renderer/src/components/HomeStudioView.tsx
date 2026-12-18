// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  STUDIO_TEMPLATES,
  type McpStatus,
  type RecentProjectEntry,
  type StudioProject,
  type StudioTemplateInfo,
  type TelaHardwareStatus,
  type WorkspaceMode
} from '@shared/studioTypes'
import { TemplateDetailModal } from './TemplateDetailModal'
import '../styles/studio-workbenches-a.css'

export interface HomeStudioViewProps {
  project: StudioProject | null
  availableTemplates?: StudioTemplateInfo[]
  hwStatus?: TelaHardwareStatus | null
  mcpStatus?: McpStatus | null
  busy: boolean
  onBlankCanvas: () => Promise<void> | void
  onGoto3D: () => void
  onGotoAdapt: () => void
  onGotoInteractive?: () => void
  onOpenProjectFile: () => Promise<void> | void
  onOpenRecentProject: (projectPath: string) => Promise<void>
  onRefreshState: () => Promise<void>
  onAfterInstantiateTemplate?: (template: StudioTemplateInfo, targetMode: 'canvas' | 'video') => void
  onChangeWorkspaceMode: (mode: WorkspaceMode) => void
  onNotify: (msg: string, err?: boolean) => void
}

type CategoryKey =
  | 'all'
  | 'short-drama'
  | 'comic-drama'
  | 'music-mv'
  | 'commercial'
  | 'motion-ref'
  | 'director3d'
  | 'ab-test'
  | 'custom'

const CATEGORY_TABS: Array<{ key: CategoryKey; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'short-drama', label: '短剧' },
  { key: 'comic-drama', label: '漫剧' },
  { key: 'music-mv', label: '舞台MV' },
  { key: 'commercial', label: '商业广告' },
  { key: 'motion-ref', label: '动作参考' },
  { key: 'director3d', label: '3D预演' },
  { key: 'ab-test', label: '评测对比' },
  { key: 'custom', label: '我的自定义' }
]

const RATIO_FILTERS = ['all', '16:9', '9:16', '1:1', '3:4', '4:3']
const FEATURED_TAG_FILTERS = [
  'Viggle Swap',
  'Viggle Edit',
  'pi-H3 1.5',
  'SeedVR2 7B',
  '3D 预设',
  '对白字幕',
  'Motion2VA',
  '快切'
]

export const HomeStudioView: React.FC<HomeStudioViewProps> = ({
  project,
  availableTemplates,
  hwStatus,
  mcpStatus,
  busy,
  onBlankCanvas,
  onGoto3D,
  onGotoAdapt,
  onGotoInteractive,
  onOpenProjectFile,
  onOpenRecentProject,
  onRefreshState,
  onAfterInstantiateTemplate,
  onChangeWorkspaceMode,
  onNotify
}) => {
  const [templates, setTemplates] = useState<StudioTemplateInfo[]>(
    availableTemplates && availableTemplates.length > 0 ? availableTemplates : STUDIO_TEMPLATES
  )
  const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>([])
  const [loadingRecent, setLoadingRecent] = useState(false)
  const [localBusy, setLocalBusy] = useState(false)

  const [categoryFilter, setCategoryFilter] = useState<CategoryKey>('all')
  const [ratioFilter, setRatioFilter] = useState<string>('all')
  const [tagFilter, setTagFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [detailTemplate, setDetailTemplate] = useState<StudioTemplateInfo | null>(null)

  const [showSaveCustomForm, setShowSaveCustomForm] = useState(false)
  const [customTplName, setCustomTplName] = useState('')
  const [customTplCategory, setCustomTplCategory] = useState('short-drama')
  const [customTplBadge, setCustomTplBadge] = useState('自定义')
  const [customTplDesc, setCustomTplDesc] = useState('')
  const [customTplTags, setCustomTplTags] = useState('自定义模板, 精选工程')

  const recentRowRef = useRef<HTMLDivElement | null>(null)
  const importFileInputRef = useRef<HTMLInputElement | null>(null)

  const loadTemplatesAndRecent = useCallback(async () => {
    setLoadingRecent(true)
    try {
      const [tplRes, recentRes] = await Promise.all([
        window.directStudio.callTool<{ templates?: StudioTemplateInfo[] }>('manage_templates', { action: 'list' }).catch(() => null),
        window.directStudio.callTool<{
          projects?: RecentProjectEntry[]
          entries?: RecentProjectEntry[]
          recentProjects?: RecentProjectEntry[]
        }>('list_recent_projects', { action: 'list' }).catch(() => null)
      ])
      if (tplRes?.ok && Array.isArray(tplRes.data?.templates) && tplRes.data.templates.length > 0) {
        setTemplates(tplRes.data.templates)
      } else if (availableTemplates && availableTemplates.length > 0) {
        setTemplates(availableTemplates)
      }
      if (recentRes?.ok && recentRes.data) {
        const list =
          recentRes.data.projects ||
          recentRes.data.entries ||
          recentRes.data.recentProjects ||
          []
        setRecentProjects(Array.isArray(list) ? list.slice(0, 8) : [])
      }
    } finally {
      setLoadingRecent(false)
    }
  }, [availableTemplates])

  useEffect(() => {
    void loadTemplatesAndRecent()
  }, [loadTemplatesAndRecent])

  useEffect(() => {
    if (availableTemplates && availableTemplates.length > 0) {
      setTemplates((prev) => (prev.length >= availableTemplates.length ? prev : availableTemplates))
    }
  }, [availableTemplates])

  const effectiveBusy = busy || localBusy

  const isCustomTemplate = (tpl: StudioTemplateInfo): boolean =>
    tpl.builtin === false || tpl.category === 'custom'

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryKey, number> = {
      all: templates.length,
      'short-drama': 0,
      'comic-drama': 0,
      'music-mv': 0,
      commercial: 0,
      'motion-ref': 0,
      director3d: 0,
      'ab-test': 0,
      custom: 0
    }
    for (const tpl of templates) {
      if (isCustomTemplate(tpl)) counts.custom += 1
      if (tpl.category in counts && tpl.category !== 'all' && tpl.category !== 'custom') {
        counts[tpl.category as CategoryKey] += 1
      }
    }
    return counts
  }, [templates])

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return templates.filter((tpl) => {
      if (categoryFilter === 'custom') {
        if (!isCustomTemplate(tpl)) return false
      } else if (categoryFilter !== 'all') {
        if (tpl.category !== categoryFilter) return false
      }
      if (ratioFilter !== 'all' && tpl.aspectRatio !== ratioFilter) return false
      if (tagFilter !== 'all') {
        const tf = tagFilter.toLowerCase()
        const tagMatch =
          tpl.tags.some((t) => t.toLowerCase().includes(tf)) ||
          (tpl.badge || '').toLowerCase().includes(tf) ||
          tpl.name.toLowerCase().includes(tf)
        if (!tagMatch) return false
      }
      if (!q) return true
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q)) ||
        (tpl.posterTag || '').toLowerCase().includes(q) ||
        (tpl.samplePremise || '').toLowerCase().includes(q)
      )
    })
  }, [templates, categoryFilter, ratioFilter, tagFilter, searchQuery])

  const handleOpenSaveCustomForm = () => {
    setCustomTplName(project?.name ? `${project.name} 模板` : '我的自研模板')
    setCustomTplDesc(`基于当前工程「${project?.name || 'Untitled'}」（${project?.shots?.length || 0} 镜）沉淀的可复用导演模板。`)
    setShowSaveCustomForm((v) => !v)
  }

  const handleSaveCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = customTplName.trim()
    if (!name) {
      onNotify('请输入自定义模板名称', true)
      return
    }
    setLocalBusy(true)
    try {
      const tags = customTplTags
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      const res = await window.directStudio.callTool<{ template?: StudioTemplateInfo; templateId?: string }>('manage_templates', {
        action: 'save_current',
        name,
        category: customTplCategory,
        description: customTplDesc.trim() || `${name} 自定义模板`,
        badge: customTplBadge.trim() || '自定义',
        tags: tags.length > 0 ? tags : ['自定义模板']
      })
      if (!res.ok) {
        onNotify(res.error || '保存自定义模板失败', true)
        return
      }
      setShowSaveCustomForm(false)
      setCategoryFilter('custom')
      await loadTemplatesAndRecent()
      await onRefreshState()
      onNotify(`已保存自定义模板：${name}`)
    } finally {
      setLocalBusy(false)
    }
  }

  const handleRemixTemplate = async (
    tpl: StudioTemplateInfo,
    projectName: string,
    targetMode: 'canvas' | 'video'
  ) => {
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool('manage_templates', {
        action: 'instantiate',
        templateId: tpl.id,
        projectName
      })
      if (!res.ok) {
        // Fallback to legacy new_studio_project if instantiate fails on older state
        const fallback = await window.directStudio.callTool('new_studio_project', {
          templateId: tpl.id,
          name: projectName
        })
        if (!fallback.ok) {
          onNotify(res.error || fallback.error || '套用模板失败', true)
          return
        }
      }
      setDetailTemplate(null)
      await onRefreshState()
      await loadTemplatesAndRecent()
      if (onAfterInstantiateTemplate) {
        onAfterInstantiateTemplate(tpl, targetMode)
      } else {
        onChangeWorkspaceMode(targetMode)
      }
      onNotify(`已基于模板创建工程：${projectName}`)
    } finally {
      setLocalBusy(false)
    }
  }

  const handleExportTemplateJson = async (tpl: StudioTemplateInfo) => {
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool<{
        json?: string
        templateJson?: string
        filePath?: string
        bundle?: unknown
      }>('manage_templates', {
        action: 'export_json',
        templateId: tpl.id
      })
      if (!res.ok) {
        onNotify(res.error || '导出模板 JSON 失败', true)
        return
      }
      const jsonText =
        res.data?.templateJson ||
        res.data?.json ||
        (res.data?.bundle ? JSON.stringify(res.data.bundle, null, 2) : JSON.stringify(res.data, null, 2))
      await window.directStudio.copyText(jsonText)
      try {
        const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${tpl.id}.dstudio-template.json`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      } catch {
        // Clipboard copy already succeeded
      }
      onNotify(
        res.data?.filePath
          ? `模板 JSON 已导出并复制：${res.data.filePath}`
          : `已导出并复制模板 JSON：${tpl.name}`
      )
    } finally {
      setLocalBusy(false)
    }
  }

  const handleDeleteCustomTemplate = async (tpl: StudioTemplateInfo) => {
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool('manage_templates', {
        action: 'delete',
        templateId: tpl.id
      })
      if (!res.ok) {
        onNotify(res.error || '删除自定义模板失败', true)
        return
      }
      setDetailTemplate(null)
      await loadTemplatesAndRecent()
      await onRefreshState()
      onNotify(`已删除自定义模板：${tpl.name}`)
    } finally {
      setLocalBusy(false)
    }
  }

  const handleImportTemplateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      setLocalBusy(true)
      const res = await window.directStudio.callTool('manage_templates', {
        action: 'import_json',
        templateJson: text
      })
      if (!res.ok) {
        onNotify(res.error || '导入模板 JSON 失败', true)
        return
      }
      setCategoryFilter('custom')
      await loadTemplatesAndRecent()
      await onRefreshState()
      onNotify(`已导入自定义模板：${file.name}`)
    } catch (err) {
      onNotify(`读取模板文件失败: ${String(err)}`, true)
    } finally {
      setLocalBusy(false)
    }
  }

  const scrollRecent = (delta: number) => {
    recentRowRef.current?.scrollBy({ left: delta, behavior: 'smooth' })
  }

  const currentShotCount = project?.shots?.length || 0
  const currentAssetCount = project?.assets?.length || 0
  const latestSavedProject = recentProjects.find((r) => Boolean(r.projectPath))

  return (
    <div className="wb-view-shell" data-testid="view-home-studio">
      <div className="wb-scroll-body">
        <div className="wb-container">
          {/* 单行紧凑启动台顶栏 */}
          <section className="home-hero-bar">
            <div className="home-hero-bar-left">
              <span className="wb-pill accent">DirectStudio 启动台</span>
              <h1 className="home-hero-title">全流程本地 AI 导演创作工作台</h1>
              <span className="wb-pill">
                {hwStatus?.gpu?.ok
                  ? `${hwStatus.gpu.name.replace('NVIDIA ', '')} · ${Math.round(hwStatus.gpu.totalVramMiB / 1024)}G`
                  : 'Tela 就绪'}
              </span>
              <span className="wb-pill green">MCP {mcpStatus?.toolCount || 51}</span>
            </div>

            <div className="home-hero-actions">
              <input
                ref={importFileInputRef}
                type="file"
                accept=".json,.dstudio-template.json"
                style={{ display: 'none' }}
                onChange={(e) => void handleImportTemplateFile(e)}
              />
              <button
                className="btn btn-xs"
                data-testid="btn-import-template-json"
                disabled={effectiveBusy}
                onClick={() => importFileInputRef.current?.click()}
                title="从本地 .dstudio-template.json 导入模板"
              >
                导入模板 JSON
              </button>
              <button
                className="btn btn-xs btn-accent"
                data-testid="btn-save-custom-template"
                disabled={effectiveBusy}
                onClick={handleOpenSaveCustomForm}
                title="将当前工程保存为自定义可复用模板"
              >
                ＋ 存为自定义模板
              </button>
            </div>
          </section>

          {showSaveCustomForm && (
            <form className="home-save-tpl-box" onSubmit={(e) => void handleSaveCustomTemplate(e)} data-testid="form-save-custom-template">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b style={{ fontSize: 13 }}>保存当前工程为自定义模板（写入 templates/）</b>
                <button type="button" className="btn btn-xs" onClick={() => setShowSaveCustomForm(false)}>取消</button>
              </div>
              <div className="grid-3">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">模板名称</label>
                  <input
                    className="input"
                    data-testid="input-save-custom-tpl-name"
                    value={customTplName}
                    onChange={(e) => setCustomTplName(e.target.value)}
                    placeholder="例如：9:16 甜宠短剧标准模版"
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">分类归属</label>
                  <select className="select" value={customTplCategory} onChange={(e) => setCustomTplCategory(e.target.value)}>
                    <option value="short-drama">短剧</option>
                    <option value="comic-drama">漫剧</option>
                    <option value="music-mv">舞台MV</option>
                    <option value="commercial">商业广告</option>
                    <option value="motion-ref">动作参考</option>
                    <option value="director3d">3D预演</option>
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">封面徽章</label>
                  <input className="input" value={customTplBadge} onChange={(e) => setCustomTplBadge(e.target.value)} />
                </div>
              </div>
              <div className="grid-2">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">模板简介</label>
                  <input className="input" value={customTplDesc} onChange={(e) => setCustomTplDesc(e.target.value)} />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">标签（逗号分隔）</label>
                  <input className="input" value={customTplTags} onChange={(e) => setCustomTplTags(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="submit" className="btn btn-accent" data-testid="btn-confirm-save-custom-template" disabled={effectiveBusy}>
                  确认保存模板
                </button>
              </div>
            </form>
          )}

          {/* 首屏：继续上次工程大卡 + 一行紧凑快捷入口 */}
          <section className="home-launch-grid">
            <button
              type="button"
              className="home-continue-card"
              data-testid="btn-home-continue-project"
              disabled={effectiveBusy}
              onClick={() => onChangeWorkspaceMode('video')}
              title="直接进入当前工程分镜制片台（快捷键 4 · 命令面板 Ctrl+K）"
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%' }}>
                <span className="wb-pill accent">▶ 继续当前 / 上次工程</span>
                <span style={{ fontSize: 11, color: 'var(--text-2)' }}>快捷键 4</span>
              </div>
              <div style={{ fontSize: 16, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>
                {project?.name || latestSavedProject?.name || 'Untitled DirectStudio'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', fontSize: 11, color: 'var(--text-1)' }}>
                <span>{currentShotCount} 镜 · {currentAssetCount} 资产</span>
                <span style={{ color: 'var(--accent)', fontWeight: 700 }}>进入分镜制片台 →</span>
              </div>
            </button>

            <div className="home-quick-grid">
              <button
                className="home-quick-card accent"
                data-testid="btn-home-blank"
                disabled={effectiveBusy}
                onClick={() => void onBlankCanvas()}
                title="新建空白工程并进入无限画布 (快捷键 3)"
              >
                <span className="home-quick-icon">🕸</span>
                <span className="home-quick-title">空白画布</span>
                <span className="home-quick-sub">DAG 新工程</span>
              </button>

              <button
                className="home-quick-card purple"
                data-testid="btn-home-goto-3d"
                disabled={effectiveBusy}
                onClick={onGoto3D}
                title="打开 3D 导演台与 Sculta .glb 建模 (编排阶段 · 3)"
              >
                <span className="home-quick-icon">🎥</span>
                <span className="home-quick-title">3D 导演台</span>
                <span className="home-quick-sub">机位 / .glb</span>
              </button>

              <button
                className="home-quick-card green"
                data-testid="btn-home-goto-adapt"
                disabled={effectiveBusy}
                onClick={onGotoAdapt}
                title="打开短剧因果链拉片改编向导 (开始阶段 · 1)"
              >
                <span className="home-quick-icon">🎭</span>
                <span className="home-quick-title">短剧改编</span>
                <span className="home-quick-sub">拉片 / 成剧</span>
              </button>

              <button
                className="home-quick-card amber"
                data-testid="btn-home-goto-interactive"
                disabled={effectiveBusy}
                onClick={() => (onGotoInteractive ? onGotoInteractive() : onChangeWorkspaceMode('interactive'))}
                title="打开互动影游分支编排台 (编排阶段 · 3)"
              >
                <span className="home-quick-icon">🎮</span>
                <span className="home-quick-title">互动影游</span>
                <span className="home-quick-sub">分支 / HTML</span>
              </button>

              <button
                className="home-quick-card"
                data-testid="btn-home-open-project"
                disabled={effectiveBusy}
                onClick={() => void onOpenProjectFile()}
                title="从磁盘打开 .dstudio 或 .dstudio.zip 工程"
              >
                <span className="home-quick-icon">📂</span>
                <span className="home-quick-title">导入工程</span>
                <span className="home-quick-sub">.dstudio / .zip</span>
              </button>
            </div>
          </section>

          <section data-testid="home-recent-section">
            <div className="wb-section-head" style={{ marginBottom: 6 }}>
              <div>
                <span className="wb-section-title" style={{ fontSize: 13.5 }}>🕘 最近工程</span>
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                <button className="btn btn-xs" onClick={() => scrollRecent(-300)} disabled={recentProjects.length === 0}>←</button>
                <button className="btn btn-xs" onClick={() => scrollRecent(300)} disabled={recentProjects.length === 0}>→</button>
                <button className="btn btn-xs" onClick={() => void loadTemplatesAndRecent()} disabled={loadingRecent}>
                  {loadingRecent ? '刷新中...' : '刷新'}
                </button>
              </div>
            </div>

            {recentProjects.length === 0 ? (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px dashed var(--border-hi)',
                  background: 'var(--bg-1)',
                  color: 'var(--text-2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  fontSize: 11.5
                }}
              >
                <span>暂无已保存的最近工程记录。</span>
                <button className="btn btn-xs" onClick={() => void onOpenProjectFile()} disabled={effectiveBusy}>
                  打开工程文件
                </button>
              </div>
            ) : (
              <div className="home-recent-track-wrap">
                <div className="home-recent-row" ref={recentRowRef}>
                  {recentProjects.map((entry) => (
                    <div key={entry.id || entry.projectPath || entry.name} className="home-recent-card" data-testid={`recent-project-${entry.id}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className="home-recent-name" title={entry.name}>{entry.name}</span>
                        <span className="wb-pill">{entry.aspectRatio || '16:9'}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--text-1)' }}>
                        <span>{entry.shotCount} 镜</span>
                        <span>·</span>
                        <span>{entry.updatedAt ? entry.updatedAt.slice(0, 16).replace('T', ' ') : '刚刚'}</span>
                      </div>
                      <div className="home-recent-path" title={entry.projectPath || '尚未保存为 .dstudio 文件'}>
                        {entry.projectPath || '未落盘草稿'}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                        <button
                          className="btn btn-xs btn-accent"
                          disabled={effectiveBusy || !entry.projectPath}
                          onClick={() => entry.projectPath && void onOpenRecentProject(entry.projectPath)}
                        >
                          {entry.projectPath ? '打开 →' : '未落盘'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 自研模板精选墙 */}
          <section>
            <div className="wb-section-head" style={{ marginBottom: 8 }}>
              <div>
                <span className="wb-section-title" style={{ fontSize: 13.5 }}>🎬 自研模板精选墙 ({filteredTemplates.length})</span>
              </div>
            </div>

            <div className="home-filter-bar">
              <div className="home-filter-tabs">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat.key}
                    data-testid={`home-tpl-cat-${cat.key}`}
                    className={`tab-chip ${categoryFilter === cat.key ? 'active' : ''}`}
                    onClick={() => setCategoryFilter(cat.key)}
                  >
                    {cat.label} ({categoryCounts[cat.key]})
                  </button>
                ))}
              </div>

              <div className="home-filter-controls">
                <select
                  className="select"
                  style={{ width: 112 }}
                  data-testid="home-tpl-ratio-select"
                  value={ratioFilter}
                  onChange={(e) => setRatioFilter(e.target.value)}
                >
                  {RATIO_FILTERS.map((r) => (
                    <option key={r} value={r}>{r === 'all' ? '全部画幅' : r}</option>
                  ))}
                </select>
                <input
                  className="input"
                  style={{ width: 220 }}
                  data-testid="home-template-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索模板名称、标签、剧情..."
                />
              </div>
            </div>

            <div className="home-tag-filter-row" data-testid="home-tpl-tag-filters">
              <span style={{ fontSize: 11, color: 'var(--text-2)', fontWeight: 600 }}>引擎与专题标签：</span>
              <button
                type="button"
                data-testid="home-tpl-tag-all"
                className={`tab-chip ${tagFilter === 'all' ? 'active' : ''}`}
                onClick={() => setTagFilter('all')}
              >
                全部标签
              </button>
              {FEATURED_TAG_FILTERS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  data-testid={`home-tpl-tag-${tag}`}
                  className={`tab-chip ${tagFilter === tag ? 'active' : ''}`}
                  onClick={() => setTagFilter((cur) => (cur === tag ? 'all' : tag))}
                >
                  #{tag}
                </button>
              ))}
            </div>

            {filteredTemplates.length === 0 ? (
              <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-2)', background: 'var(--bg-1)', borderRadius: 12, border: '1px solid var(--border)' }}>
                未找到匹配的模板，请切换分类或清空搜索词。
              </div>
            ) : (
              <div className="tpl-grid" data-testid="home-template-grid">
                {filteredTemplates.map((tpl) => {
                  const gradient = tpl.posterGradient || 'linear-gradient(135deg, #1b2838 0%, #3a4f6d 55%, #ff4a1c 100%)'
                  const accent = tpl.posterAccent || '#ff4a1c'
                  const custom = isCustomTemplate(tpl)
                  const wf = tpl.workflowHighlights && tpl.workflowHighlights.length > 0
                    ? tpl.workflowHighlights
                    : [`${tpl.shotCount} 镜分镜`, `${tpl.resolution} 规格`]

                  return (
                    <article
                      key={tpl.id}
                      className="tpl-card"
                      data-testid={`btn-open-template-detail-${tpl.id}`}
                      onClick={() => setDetailTemplate(tpl)}
                    >
                      <div className="tpl-poster" style={{ background: gradient }}>
                        <div className="tpl-poster-top">
                          <span className="tpl-poster-badge" style={{ borderColor: accent }}>
                            {custom ? '自定义' : tpl.badge || '精选'}
                          </span>
                          <span className="tpl-poster-badge">
                            {tpl.aspectRatio} · {tpl.resolution}
                          </span>
                        </div>
                        <div className="tpl-poster-mark">{tpl.posterTag || tpl.name}</div>
                        <div className="tpl-poster-bottom">
                          <span className="tpl-poster-badge">{tpl.shotCount} 镜</span>
                          <span className="tpl-poster-badge">{tpl.estTimeHint || '约 3 分钟出片'}</span>
                        </div>
                      </div>

                      <div className="tpl-card-body">
                        <div className="tpl-card-title">{tpl.name}</div>
                        <div className="tpl-card-desc">{tpl.description}</div>

                        <div className="tpl-workflow-strip">
                          {wf.slice(0, 3).map((step, i) => (
                            <React.Fragment key={i}>
                              <span className="tpl-wf-step">{step}</span>
                              {i < Math.min(wf.length, 3) - 1 && <span className="tpl-wf-arrow">→</span>}
                            </React.Fragment>
                          ))}
                        </div>

                        <div className="tpl-card-footer">
                          <div className="tpl-tag-row">
                            {tpl.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="tpl-tag">{tag}</span>
                            ))}
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                            详情 / Remix →
                          </span>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <TemplateDetailModal
        template={detailTemplate}
        allTemplates={templates}
        busy={effectiveBusy}
        onClose={() => setDetailTemplate(null)}
        onSelectTemplate={(tpl) => setDetailTemplate(tpl)}
        onRemix={handleRemixTemplate}
        onExportJson={handleExportTemplateJson}
        onDeleteCustom={handleDeleteCustomTemplate}
      />
    </div>
  )
}
