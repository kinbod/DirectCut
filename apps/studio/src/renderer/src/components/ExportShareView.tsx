// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import {
  buildMediaUrl,
  type LocaleEntry,
  type LocaleShotLine,
  type LocalizationState,
  type ProjectAuditReport,
  type ShareExportManifest,
  type StudioProject,
  type StudioSubtitleCue
} from '@shared/studioTypes'
import '../styles/studio-workbenches-b.css'

export type ExportPlatformPresetId =
  | 'reelshort_9x16'
  | 'bilibili_youtube_16x9'
  | 'douyin_tiktok_subtitled'
  | 'directcut_room_handoff'

interface PlatformPresetSpec {
  id: ExportPlatformPresetId
  label: string
  ratioHint: string
  burnSubtitles: boolean
  embedSubtitles: boolean
  normalizeLoudness: boolean
  summary: string
}

const PLATFORM_PRESETS: PlatformPresetSpec[] = [
  {
    id: 'reelshort_9x16',
    label: 'ReelShort / 红果 9:16 竖屏母带',
    ratioHint: '9:16 · 48kHz · -14 LUFS',
    burnSubtitles: true,
    embedSubtitles: true,
    normalizeLoudness: true,
    summary: '适配海外/国内竖屏微短剧平台投流母带，强制烧录高对比字幕与广播级响度对齐。'
  },
  {
    id: 'bilibili_youtube_16x9',
    label: 'B站 / YouTube 16:9 48kHz 母带',
    ratioHint: '16:9 · 48kHz · 软字幕封装',
    burnSubtitles: false,
    embedSubtitles: true,
    normalizeLoudness: true,
    summary: '保留干净原始 16:9 电影画面，封装独立软字幕轨并保持 -14.0 LUFS 流媒体响度标准。'
  },
  {
    id: 'douyin_tiktok_subtitled',
    label: '抖音 / TikTok 烧录字幕成片',
    ratioHint: '9:16 / 16:9 · 烧录硬字幕',
    burnSubtitles: true,
    embedSubtitles: false,
    normalizeLoudness: true,
    summary: '一键硬压字幕条防平台转码丢字，适合短视频高频分发。'
  },
  {
    id: 'directcut_room_handoff',
    label: 'DirectCut 精剪工程交接',
    ratioHint: '无损 .room / .dcut 时间线',
    burnSubtitles: false,
    embedSubtitles: true,
    normalizeLoudness: false,
    summary: '保留每镜多轨道时间线、配音干声与字幕节点，直接移交 DirectCut 精剪与 WGSL 调色。'
  }
]

const TARGET_LOCALE_PRESETS: Array<{ locale: string; label: string }> = [
  { locale: 'en-US', label: 'English (en-US)' },
  { locale: 'ja-JP', label: '日本語 (ja-JP)' },
  { locale: 'ko-KR', label: '한국어 (ko-KR)' },
  { locale: 'es-ES', label: 'Español (es-ES)' }
]

export interface ExportShareViewProps {
  project: StudioProject | null
  projectFilePath: string
  subtitles: StudioSubtitleCue[]
  busy: boolean
  onRefreshState: () => Promise<void>
  onExportBundle: () => Promise<void>
  onSendToDirectCut: () => Promise<void>
  onRunAudit: () => Promise<void>
  onNotify: (msg: string, err?: boolean) => void
}

export const ExportShareView: React.FC<ExportShareViewProps> = ({
  project,
  projectFilePath,
  subtitles,
  busy,
  onRefreshState,
  onExportBundle,
  onSendToDirectCut,
  onRunAudit,
  onNotify
}) => {
  const [platformPreset, setPlatformPreset] = useState<ExportPlatformPresetId>('bilibili_youtube_16x9')
  const [burnSubtitles, setBurnSubtitles] = useState(false)
  const [embedSubtitles, setEmbedSubtitles] = useState(true)
  const [normalizeLoudness, setNormalizeLoudness] = useState(true)

  const [exportingCut, setExportingCut] = useState(false)
  const [lastRoughCutPath, setLastRoughCutPath] = useState('')
  const [lastRoughCutMeta, setLastRoughCutMeta] = useState<{ durationSec: number; avDriftMs: number; srtPath?: string } | null>(null)

  const [generatingManifest, setGeneratingManifest] = useState(false)
  const [manifest, setManifest] = useState<ShareExportManifest | null>(null)

  const [templateName, setTemplateName] = useState(() =>
    project?.name ? `${project.name} 复刻模板` : '自研模板'
  )
  const [templateCategory, setTemplateCategory] = useState('short-drama')
  const [templateDesc, setTemplateDesc] = useState('')
  const [savingTemplate, setSavingTemplate] = useState(false)

  const [inlineAudit, setInlineAudit] = useState<ProjectAuditReport | null>(null)
  const [activeTab, setActiveTab] = useState<'delivery' | 'localization'>('delivery')
  const [localization, setLocalization] = useState<LocalizationState | null>(() => project?.localization || null)
  const [selectedLocale, setSelectedLocale] = useState<string>('en-US')
  const [locBusy, setLocBusy] = useState(false)
  const [exportedSrts, setExportedSrts] = useState<Array<{ locale: string; srtPath: string }>>([])

  useEffect(() => {
    if (project?.localization) {
      setLocalization(project.localization)
    }
  }, [project?.localization])

  useEffect(() => {
    if (activeTab !== 'localization') return
    void window.directStudio
      .callTool<{ localization?: LocalizationState }>('manage_localization', { action: 'get' })
      .then((res) => {
        if (res.ok && res.data?.localization) {
          setLocalization(res.data.localization)
          if (res.data.localization.locales[0] && !res.data.localization.locales.some((l) => l.locale === selectedLocale)) {
            setSelectedLocale(res.data.localization.locales[0].locale)
          }
        }
      })
  }, [activeTab])

  const activeLocaleEntry: LocaleEntry | null = useMemo(
    () => localization?.locales?.find((l) => l.locale === selectedLocale) || localization?.locales?.[0] || null,
    [localization, selectedLocale]
  )

  const handleInitLocale = async (locale: string) => {
    setLocBusy(true)
    try {
      const res = await window.directStudio.callTool<{ localization?: LocalizationState }>('manage_localization', {
        action: 'auto_init_locale',
        locale
      })
      if (!res.ok) {
        onNotify(res.error || `初始化语种 ${locale} 失败`, true)
        return
      }
      if (res.data?.localization) setLocalization(res.data.localization)
      setSelectedLocale(locale)
      await onRefreshState()
      onNotify(`已初始化语种「${locale}」逐镜台词骨架`)
    } finally {
      setLocBusy(false)
    }
  }

  const handleUpdateLocaleLine = async (locale: string, shotId: string, patch: Partial<LocaleShotLine>) => {
    const entry = localization?.locales.find((l) => l.locale === locale)
    if (!entry) return
    const nextLines = entry.lines.map((ln) => (ln.shotId === shotId ? { ...ln, ...patch } : ln))
    setLocalization((prev) =>
      prev
        ? { ...prev, locales: prev.locales.map((l) => (l.locale === locale ? { ...l, lines: nextLines } : l)) }
        : prev
    )
    await window.directStudio.callTool('manage_localization', {
      action: 'upsert_locale',
      locale,
      lines: nextLines
    })
  }

  const handleSyncLocaleVoiceover = async (locale: string, shotId: string) => {
    setLocBusy(true)
    try {
      const res = await window.directStudio.callTool<{ localization?: LocalizationState; audioPath?: string }>(
        'manage_localization',
        {
          action: 'sync_voiceover',
          locale,
          shotId
        }
      )
      if (!res.ok) {
        onNotify(res.error || `配音同步失败 (${locale})`, true)
        return
      }
      if (res.data?.localization) setLocalization(res.data.localization)
      await onRefreshState()
      onNotify(`已为 ${locale} 镜头生成 48kHz 配音并同步口型`)
    } finally {
      setLocBusy(false)
    }
  }

  const handleExportSrtBundle = async () => {
    setLocBusy(true)
    try {
      const res = await window.directStudio.callTool<{
        files?: Array<{ locale: string; srtPath?: string; path?: string }>
        srtPaths?: string[]
        localization?: LocalizationState
      }>('manage_localization', {
        action: 'export_srt_bundle'
      })
      if (!res.ok) {
        onNotify(res.error || '导出多语种 SRT 字幕包失败', true)
        return
      }
      if (res.data?.localization) setLocalization(res.data.localization)
      const list = (res.data?.files || []).map((f) => ({
        locale: f.locale,
        srtPath: f.srtPath || f.path || ''
      })).filter((x) => Boolean(x.srtPath))
      const fallbackList = list.length > 0
        ? list
        : (res.data?.srtPaths || []).map((p, i) => ({
            locale: localization?.locales[i]?.locale || `locale_${i + 1}`,
            srtPath: p
          }))
      setExportedSrts(fallbackList)
      onNotify(`已导出 ${fallbackList.length} 个语种标准 .srt 字幕文件`)
    } finally {
      setLocBusy(false)
    }
  }

  const shots = project?.shots || []
  const assets = project?.assets || []

  const metrics = useMemo(() => {
    const totalShots = shots.length
    let renderedShots = 0
    let totalFrames = 0
    let audioCovered = 0
    let dialogueCount = 0

    for (const s of shots) {
      const hasTake = s.takes.length > 0
      if (hasTake) renderedShots++
      totalFrames += s.frames || 56
      const hasAudioRef = s.refs.some((r) => r.role === 'audio') || s.takes.some((t) => t.hasAudio) || s.generateAudio
      if (hasAudioRef) audioCovered++
      if ((s.dialogue || '').trim()) dialogueCount++
    }
    const fps = project?.targetFps || 24
    const estDurationSec = totalFrames / Math.max(1, fps)
    const renderedPct = totalShots > 0 ? Math.round((renderedShots / totalShots) * 100) : 0
    const audioPct = totalShots > 0 ? Math.round((audioCovered / totalShots) * 100) : 0
    const subtitlePct =
      dialogueCount > 0
        ? Math.min(100, Math.round((subtitles.length / dialogueCount) * 100))
        : subtitles.length > 0
          ? 100
          : 0

    return {
      totalShots,
      renderedShots,
      renderedPct,
      estDurationSec,
      audioCovered,
      audioPct,
      subtitleCount: subtitles.length,
      subtitlePct
    }
  }, [project?.targetFps, shots, subtitles.length])

  const activePresetMeta = PLATFORM_PRESETS.find((p) => p.id === platformPreset) || PLATFORM_PRESETS[0]

  const handleSelectPreset = (id: ExportPlatformPresetId) => {
    setPlatformPreset(id)
    const p = PLATFORM_PRESETS.find((x) => x.id === id)
    if (p) {
      setBurnSubtitles(p.burnSubtitles)
      setEmbedSubtitles(p.embedSubtitles)
      setNormalizeLoudness(p.normalizeLoudness)
    }
  }

  const handleExportRoughCut = async () => {
    setExportingCut(true)
    try {
      const res = await window.directStudio.callTool<{
        outputPath: string
        durationSec: number
        avDriftMs: number
        srtPath?: string
      }>('export_rough_cut', {
        burnSubtitles,
        embedSubtitles,
        normalizeLoudness
      })
      if (!res.ok || !res.data?.outputPath) {
        onNotify(res.error || '粗剪导出失败（请先确保至少有一镜已渲染成片）', true)
        return
      }
      setLastRoughCutPath(res.data.outputPath)
      setLastRoughCutMeta({
        durationSec: Number(res.data.durationSec || 0),
        avDriftMs: Number(res.data.avDriftMs || 0),
        srtPath: res.data.srtPath
      })
      await onRefreshState()
      onNotify(`母带粗剪已导出 (${res.data.durationSec.toFixed(2)}s · Drift=${res.data.avDriftMs}ms)`)
    } finally {
      setExportingCut(false)
    }
  }

  const handleExportShareManifest = async () => {
    setGeneratingManifest(true)
    try {
      const res = await window.directStudio.callTool<ShareExportManifest>('list_recent_projects', {
        action: 'export_share_manifest',
        projectPath: projectFilePath || undefined,
        name: project?.name || 'DirectStudio Project',
        shotCount: shots.length,
        aspectRatio: `${project?.targetWidth || 960}x${project?.targetHeight || 544}`,
        outputPath: lastRoughCutPath || undefined,
        platformPreset
      })
      if (!res.ok || !res.data) {
        onNotify(res.error || '生成分享清单失败', true)
        return
      }
      setManifest(res.data)
      onNotify(`已生成分镜与复盘分享清单: ${res.data.markdownPath.split(/[\\/]/).pop()}`)
    } finally {
      setGeneratingManifest(false)
    }
  }

  const handleSaveAsTemplate = async () => {
    const name = templateName.trim() || `${project?.name || 'DirectStudio'} 模板`
    setSavingTemplate(true)
    try {
      const res = await window.directStudio.callTool('manage_templates', {
        action: 'save_current',
        name,
        category: templateCategory,
        description:
          templateDesc.trim() ||
          `由工程「${project?.name || 'Untitled'}」（${shots.length} 镜）沉淀的自研可复用模板。`,
        badge: '自研沉淀',
        tags: ['自研模板', activePresetMeta.ratioHint.split('·')[0].trim()]
      })
      if (!res.ok) {
        onNotify(res.error || '保存自定义模板失败', true)
        return
      }
      await onRefreshState()
      onNotify(`已沉淀为可复用模板「${name}」，可在首页模板墙查看`)
    } finally {
      setSavingTemplate(false)
    }
  }

  const handleQuickInlineAudit = async () => {
    const r = await window.directStudio.callTool<ProjectAuditReport>('lint_h3_prompt', {
      scope: 'project',
      tier: 'draft'
    })
    if (r.ok && r.data) {
      setInlineAudit(r.data)
      onNotify(
        r.data.ok
          ? `合规审计通过：${r.data.totalShots} 镜，${r.data.warningShots} 条告警`
          : `审计发现 ${r.data.blockedShots} 处阻塞问题`,
        !r.data.ok
      )
    } else {
      await onRunAudit()
    }
  }

  return (
    <div className="export-share-shell" data-testid="view-export-share">
      <div className="export-share-header">
        <div>
          <h2 className="export-share-title">🚀 成片导出与分发分享中心</h2>
          <p className="export-share-subtitle">
            当前工程：<b>{project?.name || 'Untitled DirectStudio'}</b> · {project?.targetWidth || 960}×{project?.targetHeight || 544} @ {project?.targetFps || 24}fps · {shots.length} 镜 / {assets.length} 素材
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div className="export-subtab-switch">
            <button
              type="button"
              className={`btn btn-xs ${activeTab === 'delivery' ? 'btn-accent' : ''}`}
              data-testid="export-tab-delivery"
              onClick={() => setActiveTab('delivery')}
            >
              🚀 成片导出与分享
            </button>
            <button
              type="button"
              className={`btn btn-xs ${activeTab === 'localization' ? 'btn-accent' : ''}`}
              data-testid="export-tab-localization"
              onClick={() => setActiveTab('localization')}
            >
              🌍 多语种本地化 ({localization?.locales?.length || 0})
            </button>
          </div>
          <button
            className="btn btn-xs"
            data-testid="btn-export-run-audit"
            disabled={busy}
            onClick={() => void handleQuickInlineAudit()}
          >
            🛡 一键合规与提示词审计
          </button>
          <button
            className="btn btn-xs btn-white"
            disabled={busy}
            onClick={() => void onSendToDirectCut()}
          >
            送入 DirectCut 精剪 →
          </button>
        </div>
      </div>

      {activeTab === 'localization' ? (
        <div className="export-localization-panel" data-testid="export-localization-panel">
          <div className="export-card">
            <div className="export-card-head">
              <span className="panel-title">🌍 多语种翻译、48kHz 配音口型同步与 SRT 字幕包导出</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {TARGET_LOCALE_PRESETS.map((lp) => {
                  const exists = localization?.locales.some((l) => l.locale === lp.locale)
                  return (
                    <button
                      key={lp.locale}
                      type="button"
                      className={`btn btn-xs ${exists && selectedLocale === lp.locale ? 'btn-accent' : ''}`}
                      data-testid={`btn-locale-add-${lp.locale}`}
                      disabled={busy || locBusy}
                      onClick={() =>
                        exists ? setSelectedLocale(lp.locale) : void handleInitLocale(lp.locale)
                      }
                    >
                      {exists ? `✓ ${lp.label}` : `＋ 添加 ${lp.label}`}
                    </button>
                  )
                })}
                <button
                  type="button"
                  className="btn btn-xs btn-purple"
                  data-testid="btn-export-srt-bundle"
                  disabled={busy || locBusy || !localization?.locales?.length}
                  onClick={() => void handleExportSrtBundle()}
                >
                  📦 一键导出全部 .srt 字幕包
                </button>
              </div>
            </div>
            <div className="export-card-body">
              {!activeLocaleEntry ? (
                <div className="export-preview-empty" style={{ padding: '28px 12px' }}>
                  点击上方 <code>＋ 添加 en-US / ja-JP / ko-KR / es-ES</code>，立即基于当前分镜台词初始化逐镜多语种本地化轨道。
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span className="status-pill">
                      当前编辑语种：<b>{activeLocaleEntry.label || activeLocaleEntry.locale}</b> · 共 {activeLocaleEntry.lines.length} 镜台词
                    </span>
                    {activeLocaleEntry.srtPath && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => void window.directStudio.openPath(activeLocaleEntry.srtPath!)}
                      >
                        📂 打开 {activeLocaleEntry.locale}.srt
                      </button>
                    )}
                  </div>

                  <div className="export-locale-table">
                    {activeLocaleEntry.lines.map((ln) => (
                      <div key={ln.shotId} className="export-locale-row" data-testid={`locale-row-${ln.shotCode}`}>
                        <div className="export-locale-meta">
                          <b>{ln.shotCode}</b>
                          <span>{ln.speaker || '旁白'}</span>
                          <div className="export-locale-src" title={ln.sourceText}>
                            原文：{ln.sourceText || '（无台词）'}
                          </div>
                        </div>
                        <textarea
                          className="textarea"
                          style={{ minHeight: 48, flex: 1 }}
                          value={ln.translatedText}
                          placeholder={`输入 ${activeLocaleEntry.locale} 翻译台词...`}
                          onChange={(e) =>
                            void handleUpdateLocaleLine(activeLocaleEntry.locale, ln.shotId, {
                              translatedText: e.target.value
                            })
                          }
                        />
                        <div className="export-locale-actions">
                          <button
                            type="button"
                            className="btn btn-xs btn-accent"
                            disabled={busy || locBusy || !ln.translatedText.trim()}
                            onClick={() => void handleSyncLocaleVoiceover(activeLocaleEntry.locale, ln.shotId)}
                          >
                            🎙 48kHz 配音+口型
                          </button>
                          <span style={{ fontSize: 10, color: ln.audioPath ? 'var(--green)' : 'var(--text-2)' }}>
                            {ln.audioPath ? `✓ 已配音${ln.lipSynced ? ' · 已对口型' : ''}` : '○ 待配音'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {exportedSrts.length > 0 && (
                    <div className="export-result-box" data-testid="exported-srt-bundle-list">
                      <b style={{ fontSize: 11, color: 'var(--green)' }}>✓ 已生成多语种 .srt 字幕包：</b>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                        {exportedSrts.map((item) => (
                          <button
                            key={item.locale}
                            type="button"
                            className="btn btn-xs"
                            onClick={() => void window.directStudio.openPath(item.srtPath)}
                          >
                            📄 {item.locale} ({item.srtPath.split(/[\\/]/).pop()})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>

      {/* Platform Preset Bar */}
      <div className="export-preset-strip" data-testid="export-platform-preset">
        {PLATFORM_PRESETS.map((p) => {
          const active = platformPreset === p.id
          return (
            <button
              key={p.id}
              type="button"
              className={`export-preset-card ${active ? 'active' : ''}`}
              data-testid={`export-preset-${p.id}`}
              onClick={() => handleSelectPreset(p.id)}
            >
              <div className="export-preset-top">
                <b>{p.label}</b>
                <span className="export-preset-badge">{p.ratioHint}</span>
              </div>
              <div className="export-preset-desc">{p.summary}</div>
            </button>
          )
        })}
      </div>

      <div className="export-grid-3">
        {/* Section 1: Render & Master Export */}
        <section className="export-card">
          <div className="export-card-head">
            <span className="panel-title">1️⃣ 渲染与母带成片导出</span>
            <span className="status-pill" style={{ fontSize: 10 }}>{activePresetMeta.ratioHint}</span>
          </div>
          <div className="export-card-body">
            <div className="export-toggle-list">
              <label className="export-toggle-item">
                <input
                  type="checkbox"
                  checked={burnSubtitles}
                  onChange={(e) => setBurnSubtitles(e.target.checked)}
                />
                <div>
                  <b>烧录硬字幕（ASS/SRT 压制）</b>
                  <span>防止短视频平台二次转码丢失字幕，适合竖屏投流</span>
                </div>
              </label>

              <label className="export-toggle-item">
                <input
                  type="checkbox"
                  checked={embedSubtitles}
                  onChange={(e) => setEmbedSubtitles(e.target.checked)}
                />
                <div>
                  <b>封装独立软字幕轨（mov_text / .srt）</b>
                  <span>B站 / YouTube 播放器可自由切换或挂载外挂字幕</span>
                </div>
              </label>

              <label className="export-toggle-item">
                <input
                  type="checkbox"
                  checked={normalizeLoudness}
                  onChange={(e) => setNormalizeLoudness(e.target.checked)}
                />
                <div>
                  <b>广播级响度均衡（-14.0 LUFS / 48kHz）</b>
                  <span>遵循 EBU R128 规范并保持 0 ms 整数采样音画锁死</span>
                </div>
              </label>
            </div>

            <div className="export-action-stack">
              <button
                className="btn btn-accent"
                data-testid="btn-export-roughcut"
                disabled={busy || exportingCut}
                onClick={() => void handleExportRoughCut()}
              >
                {exportingCut ? '⏳ FFmpeg 48kHz 母带合成中...' : '🎬 一键导出 48kHz 粗剪成片'}
              </button>

              <button
                className="btn btn-white"
                data-testid="btn-export-directcut"
                disabled={busy}
                onClick={() => void onSendToDirectCut()}
              >
                ✂ 导出无损 .room 送入 DirectCut 精剪 →
              </button>
            </div>

            {lastRoughCutPath && (
              <div className="export-result-box">
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--green)' }}>
                  ✓ 已生成成片：{lastRoughCutPath.split(/[\\/]/).pop()}
                </div>
                {lastRoughCutMeta && (
                  <div style={{ fontSize: 10.5, color: 'var(--text-1)', marginTop: 2 }}>
                    时长 {lastRoughCutMeta.durationSec.toFixed(2)}s · 音画漂移 {lastRoughCutMeta.avDriftMs}ms
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <button
                    className="btn btn-xs"
                    onClick={() => void window.directStudio.openPath(lastRoughCutPath)}
                  >
                    📂 在资源管理器中定位
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Section 2: Portable Bundle, Share Manifest & Reusable Template */}
        <section className="export-card">
          <div className="export-card-head">
            <span className="panel-title">2️⃣ 便携归档 · 分享清单 · 模板沉淀</span>
          </div>
          <div className="export-card-body">
            <div className="export-action-stack">
              <button
                className="btn"
                data-testid="btn-export-bundle-panel"
                disabled={busy}
                onClick={() => void onExportBundle()}
              >
                📦 导出自包含便携工程包 (.dstudio.zip)
              </button>

              <button
                className="btn btn-purple"
                data-testid="btn-export-share-manifest"
                disabled={busy || generatingManifest}
                onClick={() => void handleExportShareManifest()}
              >
                {generatingManifest ? '生成中...' : '📋 生成制作复盘与分镜分享清单 (Markdown)'}
              </button>
            </div>

            <div className="export-template-box">
              <div className="field-label" style={{ marginBottom: 6 }}>⭐ 沉淀为自定义可复用模板</div>
              <div className="grid-2">
                <input
                  className="input"
                  value={templateName}
                  placeholder="输入模板名称..."
                  onChange={(e) => setTemplateName(e.target.value)}
                />
                <select
                  className="select"
                  value={templateCategory}
                  onChange={(e) => setTemplateCategory(e.target.value)}
                >
                  <option value="short-drama">短剧模板</option>
                  <option value="comic-drama">漫剧模板</option>
                  <option value="music-mv">舞台 MV</option>
                  <option value="commercial">商业广告</option>
                  <option value="director3d">3D 预演</option>
                </select>
              </div>
              <input
                className="input"
                style={{ marginTop: 6 }}
                value={templateDesc}
                placeholder="模板适用场景说明（可选）..."
                onChange={(e) => setTemplateDesc(e.target.value)}
              />
              <button
                className="btn btn-xs btn-accent"
                style={{ width: '100%', marginTop: 6 }}
                data-testid="btn-export-save-template"
                disabled={busy || savingTemplate}
                onClick={() => void handleSaveAsTemplate()}
              >
                {savingTemplate ? '正在归档模板...' : '💾 保存当前作品为可复用模板'}
              </button>
            </div>

            {manifest && (
              <div className="export-manifest-preview" data-testid="export-manifest-preview">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <b style={{ fontSize: 11 }}>📄 分镜分享清单预览</b>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="btn btn-xs"
                      onClick={() => {
                        void window.directStudio.copyText(manifest.markdownContent)
                        onNotify('已复制分享清单 Markdown')
                      }}
                    >
                      复制 MD
                    </button>
                    <button
                      className="btn btn-xs"
                      onClick={() => void window.directStudio.openPath(manifest.markdownPath)}
                    >
                      打开文件
                    </button>
                  </div>
                </div>
                <pre className="code-block" style={{ maxHeight: 165, overflowY: 'auto', fontSize: 10.5 }}>
                  {manifest.markdownContent}
                </pre>
              </div>
            )}
          </div>
        </section>

        {/* Section 3: Delivery QA Checklist & Rough Cut Preview */}
        <section className="export-card">
          <div className="export-card-head">
            <span className="panel-title">3️⃣ 成片交付自检摘要</span>
            <span className="status-pill" style={{ fontSize: 10, color: metrics.renderedPct === 100 ? 'var(--green)' : 'var(--amber)' }}>
              {metrics.renderedShots}/{metrics.totalShots} 已出片
            </span>
          </div>
          <div className="export-card-body">
            <div className="export-kpi-grid">
              <div className="export-kpi-item">
                <span>出片进度</span>
                <b>{metrics.renderedPct}%</b>
              </div>
              <div className="export-kpi-item">
                <span>预估总时长</span>
                <b>{metrics.estDurationSec.toFixed(1)}s</b>
              </div>
              <div className="export-kpi-item">
                <span>音轨覆盖</span>
                <b>{metrics.audioPct}%</b>
              </div>
              <div className="export-kpi-item">
                <span>字幕覆盖</span>
                <b>{metrics.subtitleCount} 条 ({metrics.subtitlePct}%)</b>
              </div>
            </div>

            {inlineAudit && (
              <div className="export-audit-summary">
                <div style={{ fontWeight: 700, marginBottom: 4, color: inlineAudit.ok ? 'var(--green)' : 'var(--red)' }}>
                  {inlineAudit.ok ? '✓ 合规提示词审计通过' : `✕ 存在 ${inlineAudit.blockedShots} 处阻塞项`}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-1)' }}>
                  可复用 {inlineAudit.reusableShots} 镜 · 待渲染 {inlineAudit.readyShots} 镜 · 告警 {inlineAudit.warningShots} 镜
                </div>
              </div>
            )}

            <div className="export-preview-stage">
              {lastRoughCutPath ? (
                <video
                  src={buildMediaUrl(lastRoughCutPath)}
                  controls
                  style={{ width: '100%', maxHeight: 210, borderRadius: 8, background: '#000' }}
                />
              ) : (
                <div className="export-preview-empty">
                  <div style={{ fontSize: 22, marginBottom: 4 }}>🎞</div>
                  <div>点击左侧「一键导出 48kHz 粗剪成片」后</div>
                  <div>可在此处直接回放预览母带成片</div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
        </>
      )}
    </div>
  )
}
