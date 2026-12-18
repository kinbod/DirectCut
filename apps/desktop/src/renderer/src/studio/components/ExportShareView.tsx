// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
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
} from '../studioTypes'
import { tStudio, useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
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

const TARGET_LOCALE_SPECS: Array<{ locale: string; labelKey: StudioTranslationKey }> = [
  { locale: 'en-US', labelKey: 'exportLocaleEnUs' },
  { locale: 'ja-JP', labelKey: 'exportLocaleJaJp' },
  { locale: 'ko-KR', labelKey: 'exportLocaleKoKr' },
  { locale: 'es-ES', labelKey: 'exportLocaleEsEs' }
]

export interface ExportShareViewProps {
  lang?: UILanguage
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
  lang,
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
  const { lang: activeLang, t } = useStudioI18n(lang)

  const platformPresets = useMemo<PlatformPresetSpec[]>(
    () => [
      {
        id: 'reelshort_9x16',
        label: tStudio(activeLang, 'exportPresetReelShortLabel'),
        ratioHint: tStudio(activeLang, 'exportPresetReelShortRatio'),
        burnSubtitles: true,
        embedSubtitles: true,
        normalizeLoudness: true,
        summary: tStudio(activeLang, 'exportPresetReelShortSummary')
      },
      {
        id: 'bilibili_youtube_16x9',
        label: tStudio(activeLang, 'exportPresetBiliYtLabel'),
        ratioHint: tStudio(activeLang, 'exportPresetBiliYtRatio'),
        burnSubtitles: false,
        embedSubtitles: true,
        normalizeLoudness: true,
        summary: tStudio(activeLang, 'exportPresetBiliYtSummary')
      },
      {
        id: 'douyin_tiktok_subtitled',
        label: tStudio(activeLang, 'exportPresetDouyinTikTokLabel'),
        ratioHint: tStudio(activeLang, 'exportPresetDouyinTikTokRatio'),
        burnSubtitles: true,
        embedSubtitles: false,
        normalizeLoudness: true,
        summary: tStudio(activeLang, 'exportPresetDouyinTikTokSummary')
      },
      {
        id: 'directcut_room_handoff',
        label: tStudio(activeLang, 'exportPresetDirectCutLabel'),
        ratioHint: tStudio(activeLang, 'exportPresetDirectCutRatio'),
        burnSubtitles: false,
        embedSubtitles: true,
        normalizeLoudness: false,
        summary: tStudio(activeLang, 'exportPresetDirectCutSummary')
      }
    ],
    [activeLang]
  )

  const targetLocalePresets = useMemo(
    () => TARGET_LOCALE_SPECS.map((sp) => ({ locale: sp.locale, label: tStudio(activeLang, sp.labelKey) })),
    [activeLang]
  )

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
    project?.name ? t('exportDefaultTplName', { name: project.name }) : t('exportFallbackTplName')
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
        onNotify(res.error || t('exportNotifyInitLocaleFail', { locale }), true)
        return
      }
      if (res.data?.localization) setLocalization(res.data.localization)
      setSelectedLocale(locale)
      await onRefreshState()
      onNotify(t('exportNotifyInitLocaleOk', { locale }))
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
        onNotify(res.error || t('exportNotifyVoiceFail', { locale }), true)
        return
      }
      if (res.data?.localization) setLocalization(res.data.localization)
      await onRefreshState()
      onNotify(t('exportNotifyVoiceOk', { locale }))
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
        onNotify(res.error || t('exportNotifySrtFail'), true)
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
      onNotify(t('exportNotifySrtOk', { count: fallbackList.length }))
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
      const hasAudioRef = s.refs.some((r) => r.role === 'audio') || s.takes.some((tk) => tk.hasAudio) || s.generateAudio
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

  const activePresetMeta = platformPresets.find((p) => p.id === platformPreset) || platformPresets[0]

  const handleSelectPreset = (id: ExportPlatformPresetId) => {
    setPlatformPreset(id)
    const p = platformPresets.find((x) => x.id === id)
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
        onNotify(res.error || t('exportNotifyRoughCutFail'), true)
        return
      }
      setLastRoughCutPath(res.data.outputPath)
      setLastRoughCutMeta({
        durationSec: Number(res.data.durationSec || 0),
        avDriftMs: Number(res.data.avDriftMs || 0),
        srtPath: res.data.srtPath
      })
      await onRefreshState()
      onNotify(
        t('exportNotifyRoughCutOk', {
          sec: res.data.durationSec.toFixed(2),
          drift: res.data.avDriftMs
        })
      )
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
        onNotify(res.error || t('exportNotifyManifestFail'), true)
        return
      }
      setManifest(res.data)
      onNotify(
        t('exportNotifyManifestOk', { file: res.data.markdownPath.split(/[\\/]/).pop() || '' })
      )
    } finally {
      setGeneratingManifest(false)
    }
  }

  const handleSaveAsTemplate = async () => {
    const name = templateName.trim() || t('exportDefaultTplName', { name: project?.name || 'DirectStudio' })
    setSavingTemplate(true)
    try {
      const res = await window.directStudio.callTool('manage_templates', {
        action: 'save_current',
        name,
        category: templateCategory,
        description:
          templateDesc.trim() ||
          t('exportDefaultTplDesc', { name: project?.name || 'Untitled', count: shots.length }),
        badge: t('exportTplBadgeDefault'),
        tags: [t('exportTplTagDefault'), activePresetMeta.ratioHint.split('·')[0].trim()]
      })
      if (!res.ok) {
        onNotify(res.error || t('exportNotifySaveTplFail'), true)
        return
      }
      await onRefreshState()
      onNotify(t('exportNotifySaveTplOk', { name }))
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
          ? t('exportNotifyAuditOk', { total: r.data.totalShots, warnings: r.data.warningShots })
          : t('exportNotifyAuditBlocked', { blocked: r.data.blockedShots }),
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
          <h2 className="export-share-title">
            <StudioIcon name="rocket" size={15} /> {t('exportTitle')}
          </h2>
          <p className="export-share-subtitle">
            {t('exportSubtitlePrefix')}
            <b>{project?.name || 'Untitled DirectStudio'}</b> · {project?.targetWidth || 960}×{project?.targetHeight || 544} @ {project?.targetFps || 24}fps · {t('exportSubtitleCounts', { shots: shots.length, assets: assets.length })}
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
              <StudioIcon name="rocket" size={12} /> {t('exportTabDelivery')}
            </button>
            <button
              type="button"
              className={`btn btn-xs ${activeTab === 'localization' ? 'btn-accent' : ''}`}
              data-testid="export-tab-localization"
              onClick={() => setActiveTab('localization')}
            >
              <StudioIcon name="globe" size={12} /> {t('exportTabLocalization', { count: localization?.locales?.length || 0 })}
            </button>
          </div>
          <button
            className="btn btn-xs"
            data-testid="btn-export-run-audit"
            disabled={busy}
            onClick={() => void handleQuickInlineAudit()}
          >
            <StudioIcon name="shield" size={12} /> {t('exportBtnRunAudit')}
          </button>
          <button
            className="btn btn-xs btn-white"
            disabled={busy}
            onClick={() => void onSendToDirectCut()}
          >
            {t('exportBtnSendDirectCut')}
          </button>
        </div>
      </div>

      {activeTab === 'localization' ? (
        <div className="export-localization-panel" data-testid="export-localization-panel">
          <div className="export-card">
            <div className="export-card-head">
              <span className="panel-title">
                <StudioIcon name="globe" size={13} /> {t('exportLocCardTitle')}
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {targetLocalePresets.map((lp) => {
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
                      {exists ? (
                        `✓ ${lp.label}`
                      ) : (
                        <>
                          <StudioIcon name="plus" size={11} /> {t('exportLocAddPrefix', { label: lp.label })}
                        </>
                      )}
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
                  <StudioIcon name="package" size={12} /> {t('exportBtnExportSrtBundle')}
                </button>
              </div>
            </div>
            <div className="export-card-body">
              {!activeLocaleEntry ? (
                <div className="export-preview-empty" style={{ padding: '28px 12px' }}>
                  {t('exportLocEmptyBefore')}
                  <code>{t('exportLocEmptyCode')}</code>
                  {t('exportLocEmptyAfter')}
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span className="status-pill">
                      {t('exportLocCurrentPrefix')}
                      <b>{activeLocaleEntry.label || activeLocaleEntry.locale}</b> · {t('exportLocLineCount', { count: activeLocaleEntry.lines.length })}
                    </span>
                    {activeLocaleEntry.srtPath && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => void window.directStudio.openPath(activeLocaleEntry.srtPath!)}
                      >
                        <StudioIcon name="folder" size={12} /> {t('exportLocOpenSrt', { locale: activeLocaleEntry.locale })}
                      </button>
                    )}
                  </div>

                  <div className="export-locale-table">
                    {activeLocaleEntry.lines.map((ln) => (
                      <div key={ln.shotId} className="export-locale-row" data-testid={`locale-row-${ln.shotCode}`}>
                        <div className="export-locale-meta">
                          <b>{ln.shotCode}</b>
                          <span>{ln.speaker || t('exportNarrator')}</span>
                          <div className="export-locale-src" title={ln.sourceText}>
                            {t('exportLocSourceLabel', { text: ln.sourceText || t('exportLocNoDialogue') })}
                          </div>
                        </div>
                        <textarea
                          className="textarea"
                          style={{ minHeight: 48, flex: 1 }}
                          value={ln.translatedText}
                          placeholder={t('exportLocInputPh', { locale: activeLocaleEntry.locale })}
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
                            <StudioIcon name="mic" size={12} /> {t('exportLocSyncVoiceBtn')}
                          </button>
                          <span style={{ fontSize: 10, color: ln.audioPath ? 'var(--green)' : 'var(--text-2)' }}>
                            {ln.audioPath
                              ? `${t('exportLocDubbed')}${ln.lipSynced ? t('exportLocLipSynced') : ''}`
                              : t('exportLocPendingDub')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {exportedSrts.length > 0 && (
                    <div className="export-result-box" data-testid="exported-srt-bundle-list">
                      <b style={{ fontSize: 11, color: 'var(--green)' }}>{t('exportLocSrtGenerated')}</b>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                        {exportedSrts.map((item) => (
                          <button
                            key={item.locale}
                            type="button"
                            className="btn btn-xs"
                            onClick={() => void window.directStudio.openPath(item.srtPath)}
                          >
                            <StudioIcon name="doc" size={12} /> {item.locale} ({item.srtPath.split(/[\\/]/).pop()})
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
            {platformPresets.map((p) => {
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
                <span className="panel-title">
                  <StudioIcon name="clapper" size={13} /> {t('exportSec1Title')}
                </span>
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
                      <b>{t('exportOptBurnTitle')}</b>
                      <span>{t('exportOptBurnDesc')}</span>
                    </div>
                  </label>

                  <label className="export-toggle-item">
                    <input
                      type="checkbox"
                      checked={embedSubtitles}
                      onChange={(e) => setEmbedSubtitles(e.target.checked)}
                    />
                    <div>
                      <b>{t('exportOptEmbedTitle')}</b>
                      <span>{t('exportOptEmbedDesc')}</span>
                    </div>
                  </label>

                  <label className="export-toggle-item">
                    <input
                      type="checkbox"
                      checked={normalizeLoudness}
                      onChange={(e) => setNormalizeLoudness(e.target.checked)}
                    />
                    <div>
                      <b>{t('exportOptLoudnessTitle')}</b>
                      <span>{t('exportOptLoudnessDesc')}</span>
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
                    {exportingCut ? (
                      <>
                        <StudioIcon name="hourglass" size={13} /> {t('exportBtnRoughCutBusy')}
                      </>
                    ) : (
                      <>
                        <StudioIcon name="clapper" size={13} /> {t('exportBtnRoughCut')}
                      </>
                    )}
                  </button>

                  <button
                    className="btn btn-white"
                    data-testid="btn-export-directcut"
                    disabled={busy}
                    onClick={() => void onSendToDirectCut()}
                  >
                    <StudioIcon name="scissors" size={13} /> {t('exportBtnDirectCutFull')}
                  </button>
                </div>

                {lastRoughCutPath && (
                  <div className="export-result-box">
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--green)' }}>
                      {t('exportResultGenerated', { file: lastRoughCutPath.split(/[\\/]/).pop() || '' })}
                    </div>
                    {lastRoughCutMeta && (
                      <div style={{ fontSize: 10.5, color: 'var(--text-1)', marginTop: 2 }}>
                        {t('exportResultMeta', {
                          sec: lastRoughCutMeta.durationSec.toFixed(2),
                          drift: lastRoughCutMeta.avDriftMs
                        })}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button
                        className="btn btn-xs"
                        onClick={() => void window.directStudio.openPath(lastRoughCutPath)}
                      >
                        <StudioIcon name="folder" size={12} /> {t('exportBtnRevealFile')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Section 2: Portable Bundle, Share Manifest & Reusable Template */}
            <section className="export-card">
              <div className="export-card-head">
                <span className="panel-title">
                  <StudioIcon name="package" size={13} /> {t('exportSec2Title')}
                </span>
              </div>
              <div className="export-card-body">
                <div className="export-action-stack">
                  <button
                    className="btn"
                    data-testid="btn-export-bundle-panel"
                    disabled={busy}
                    onClick={() => void onExportBundle()}
                  >
                    <StudioIcon name="package" size={13} /> {t('exportBtnBundle')}
                  </button>

                  <button
                    className="btn btn-purple"
                    data-testid="btn-export-share-manifest"
                    disabled={busy || generatingManifest}
                    onClick={() => void handleExportShareManifest()}
                  >
                    {generatingManifest ? (
                      t('exportBtnManifestBusy')
                    ) : (
                      <>
                        <StudioIcon name="clipboard" size={13} /> {t('exportBtnManifest')}
                      </>
                    )}
                  </button>
                </div>

                <div className="export-template-box">
                  <div className="field-label" style={{ marginBottom: 6 }}>
                    <StudioIcon name="star" size={12} /> {t('exportTplBoxTitle')}
                  </div>
                  <div className="grid-2">
                    <input
                      className="input"
                      value={templateName}
                      placeholder={t('exportTplNamePh')}
                      onChange={(e) => setTemplateName(e.target.value)}
                    />
                    <select
                      className="select"
                      value={templateCategory}
                      onChange={(e) => setTemplateCategory(e.target.value)}
                    >
                      <option value="short-drama">{t('exportTplCatShortDrama')}</option>
                      <option value="comic-drama">{t('exportTplCatComic')}</option>
                      <option value="music-mv">{t('exportTplCatMv')}</option>
                      <option value="commercial">{t('exportTplCatCommercial')}</option>
                      <option value="director3d">{t('exportTplCat3d')}</option>
                    </select>
                  </div>
                  <input
                    className="input"
                    style={{ marginTop: 6 }}
                    value={templateDesc}
                    placeholder={t('exportTplDescPh')}
                    onChange={(e) => setTemplateDesc(e.target.value)}
                  />
                  <button
                    className="btn btn-xs btn-accent"
                    style={{ width: '100%', marginTop: 6 }}
                    data-testid="btn-export-save-template"
                    disabled={busy || savingTemplate}
                    onClick={() => void handleSaveAsTemplate()}
                  >
                    {savingTemplate ? (
                      t('exportBtnSaveTplBusy')
                    ) : (
                      <>
                        <StudioIcon name="save" size={12} /> {t('exportBtnSaveTpl')}
                      </>
                    )}
                  </button>
                </div>

                {manifest && (
                  <div className="export-manifest-preview" data-testid="export-manifest-preview">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <b style={{ fontSize: 11 }}>
                        <StudioIcon name="doc" size={12} /> {t('exportManifestPreviewTitle')}
                      </b>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className="btn btn-xs"
                          onClick={() => {
                            void window.directStudio.copyText(manifest.markdownContent)
                            onNotify(t('exportNotifyCopyMd'))
                          }}
                        >
                          {t('exportBtnCopyMd')}
                        </button>
                        <button
                          className="btn btn-xs"
                          onClick={() => void window.directStudio.openPath(manifest.markdownPath)}
                        >
                          {t('exportBtnOpenFile')}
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
                <span className="panel-title">
                  <StudioIcon name="shield" size={13} /> {t('exportSec3Title')}
                </span>
                <span className="status-pill" style={{ fontSize: 10, color: metrics.renderedPct === 100 ? 'var(--green)' : 'var(--amber)' }}>
                  {t('exportRenderedBadge', { rendered: metrics.renderedShots, total: metrics.totalShots })}
                </span>
              </div>
              <div className="export-card-body">
                <div className="export-kpi-grid">
                  <div className="export-kpi-item">
                    <span>{t('exportKpiRenderProgress')}</span>
                    <b>{metrics.renderedPct}%</b>
                  </div>
                  <div className="export-kpi-item">
                    <span>{t('exportKpiEstDuration')}</span>
                    <b>{metrics.estDurationSec.toFixed(1)}s</b>
                  </div>
                  <div className="export-kpi-item">
                    <span>{t('exportKpiAudioCoverage')}</span>
                    <b>{metrics.audioPct}%</b>
                  </div>
                  <div className="export-kpi-item">
                    <span>{t('exportKpiSubtitleCoverage')}</span>
                    <b>{t('exportKpiSubtitleValue', { count: metrics.subtitleCount, pct: metrics.subtitlePct })}</b>
                  </div>
                </div>

                {inlineAudit && (
                  <div className="export-audit-summary">
                    <div style={{ fontWeight: 700, marginBottom: 4, color: inlineAudit.ok ? 'var(--green)' : 'var(--red)' }}>
                      {inlineAudit.ok
                        ? t('exportAuditPassed')
                        : t('exportAuditBlocked', { count: inlineAudit.blockedShots })}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-1)' }}>
                      {t('exportAuditBreakdown', {
                        reusable: inlineAudit.reusableShots,
                        ready: inlineAudit.readyShots,
                        warnings: inlineAudit.warningShots
                      })}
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
                      <div style={{ marginBottom: 6 }}>
                        <StudioIcon name="film" size={22} />
                      </div>
                      <div>{t('exportPreviewEmptyLine1')}</div>
                      <div>{t('exportPreviewEmptyLine2')}</div>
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
