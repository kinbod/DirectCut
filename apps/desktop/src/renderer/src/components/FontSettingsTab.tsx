// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  FontCategory,
  FontDownloadProgress,
  FontListItem,
  FontManagerSnapshot,
  FontMirrorMode,
  FontPackId
} from '../../../shared/fontCatalogTypes'
import type { DownloadQueueState } from '../../../shared/telaEngineTypes'
import type { AppLanguage } from '../i18n'

type FontFilterId = 'all' | FontCategory | 'installed'

interface FontSettingsTabProps {
  language: AppLanguage
  onToast?: (msg: string, ms?: number) => void
}

function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${Math.round(bytes)} B`
}

export function FontSettingsTab({ language, onToast }: FontSettingsTabProps): React.ReactElement {
  const zh = language === 'zh-CN'
  const ja = language === 'ja'
  const ko = language === 'ko'

  const [snap, setSnap] = useState<FontManagerSnapshot | null>(null)
  const [queue, setQueue] = useState<DownloadQueueState | null>(null)
  const [progressMap, setProgressMap] = useState<Record<string, FontDownloadProgress>>({})
  const [filter, setFilter] = useState<FontFilterId>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [customMirrorDraft, setCustomMirrorDraft] = useState<string>('')
  const [showCustomInput, setShowCustomInput] = useState<boolean>(false)

  const refresh = useCallback(async () => {
    const next = await window.directCut?.listFonts?.()
    if (next) {
      setSnap(next)
      setQueue(next.queue)
      if (next.customBaseUrl && !customMirrorDraft) {
        setCustomMirrorDraft(next.customBaseUrl)
      }
      if (next.mirror === 'custom') setShowCustomInput(true)
    }
  }, [customMirrorDraft])

  useEffect(() => {
    void refresh()
    const offProg = window.directCut?.onFontProgress?.((ev) => {
      if (!ev || !ev.fontId) return
      setProgressMap((prev) => {
        if (ev.state === 'completed' || ev.state === 'cancelled') {
          const next = { ...prev }
          delete next[ev.fontId]
          return next
        }
        return { ...prev, [ev.fontId]: ev }
      })
      if (ev.state === 'completed' || ev.state === 'cancelled' || ev.state === 'failed' || ev.state === 'paused') {
        void window.directCut?.listFonts?.().then((next) => {
          if (next) {
            setSnap(next)
            setQueue(next.queue)
          }
        })
      }
    })
    const offQueue = window.directCut?.onFontQueue?.((q) => {
      if (q) setQueue(q)
    })
    return () => {
      offProg?.()
      offQueue?.()
    }
  }, [refresh])

  const handleMirror = async (mirror: FontMirrorMode): Promise<void> => {
    if (mirror === 'custom') {
      setShowCustomInput(true)
      if (!customMirrorDraft.trim()) return
    } else {
      setShowCustomInput(false)
    }
    const res = await window.directCut?.setFontMirror?.(mirror, mirror === 'custom' ? customMirrorDraft.trim() : undefined)
    if (res && !res.ok) {
      onToast?.(res.error || (zh ? '自定义镜像地址必须以 https:// 开头' : 'Custom mirror URL must start with https://'), 3600)
      return
    }
    await refresh()
    onToast?.(
      mirror === 'gh-proxy'
        ? zh
          ? '已切换至 GH-Proxy 加速源，暂停任务可直接续传'
          : 'Switched to GH-Proxy mirror; paused downloads can resume'
        : mirror === 'custom'
          ? zh
            ? '已保存自定义 HTTPS 镜像源'
            : 'Saved custom HTTPS font mirror'
          : zh
            ? '已切换至 GitHub 官方源'
            : 'Switched to official GitHub source',
      2600
    )
  }

  const handleDownload = async (item: FontListItem): Promise<void> => {
    setBusyId(item.id)
    try {
      const res = await window.directCut?.downloadFont?.(item.id)
      if (res?.alreadyInstalled) {
        onToast?.(zh ? `${item.nameZh} 已在托管库中就绪` : `${item.nameEn} is already installed`, 2200)
      } else if (res && !res.ok) {
        onToast?.(res.error || (zh ? '加入下载队列失败' : 'Failed to queue font download'), 3200)
      } else {
        onToast?.(zh ? `已加入队列：${item.nameZh}` : `Queued: ${item.nameEn}`, 2000)
      }
      await refresh()
    } finally {
      setBusyId(null)
    }
  }

  const handleDownloadPack = async (packId: FontPackId, label: string): Promise<void> => {
    setBusyId(`pack:${packId}`)
    try {
      const res = await window.directCut?.downloadFontPack?.(packId)
      if (!res?.ok) {
        onToast?.(res?.error || (zh ? '批量装包失败' : 'Failed to queue font pack'), 3200)
      } else {
        onToast?.(
          zh
            ? `已加入「${label}」：新增 ${res.queuedCount} 枚，跳过已装 ${res.skippedCount} 枚`
            : `Queued ${label}: ${res.queuedCount} new, ${res.skippedCount} skipped`,
          2800
        )
      }
      await refresh()
    } finally {
      setBusyId(null)
    }
  }

  const handlePause = async (id?: string): Promise<void> => {
    await window.directCut?.pauseFontDownload?.(id)
    await refresh()
  }

  const handleResume = async (id?: string): Promise<void> => {
    await window.directCut?.resumeFontDownload?.(id)
    await refresh()
  }

  const handleCancel = async (id: string): Promise<void> => {
    await window.directCut?.cancelFontDownload?.(id)
    await refresh()
  }

  const handleClearFinished = async (): Promise<void> => {
    await window.directCut?.clearFinishedFontDownloads?.()
    await refresh()
  }

  const handleRemove = async (item: FontListItem): Promise<void> => {
    setBusyId(item.id)
    try {
      const res = await window.directCut?.removeFont?.(item.id)
      if (res?.ok) {
        onToast?.(zh ? `已卸载托管字体：${item.nameZh}` : `Removed managed font: ${item.nameEn}`, 2400)
      } else if (res?.error) {
        onToast?.(res.error, 3000)
      }
      await refresh()
    } finally {
      setBusyId(null)
    }
  }

  const handleImport = async (item: FontListItem): Promise<void> => {
    setBusyId(item.id)
    try {
      const res = await window.directCut?.importLocalFont?.(item.id)
      if (res?.canceled) return
      if (res?.ok) {
        setSnap(res.snapshot)
        setQueue(res.snapshot.queue)
        onToast?.(zh ? `已导入并登记：${item.nameZh}` : `Imported & registered: ${item.nameEn}`, 2600)
      } else {
        onToast?.(res?.error || (zh ? '导入字体失败（请确认是合法 TTF/OTF/TTC）' : 'Font import failed'), 3400)
      }
    } finally {
      setBusyId(null)
    }
  }

  const handleApplyToCaption = async (item: FontListItem): Promise<void> => {
    try {
      const res = await window.directCut?.callMcpTool?.('set_title_style', {
        font_family: item.family,
        font_weight: item.weight
      })
      if (res?.ok) {
        onToast?.(
          zh
            ? `已应用 ${item.family} (${item.weight}) 至当前选中标题/字幕`
            : `Applied ${item.family} (${item.weight}) to selected title/caption`,
          2600
        )
      } else {
        onToast?.(
          zh ? '请先在时间轴选中一个标题或字幕片段后再应用字体' : 'Select a title/caption clip on the timeline first',
          3200
        )
      }
    } catch {
      onToast?.(
        zh ? '请先在时间轴选中一个标题或字幕片段后再应用字体' : 'Select a title/caption clip on the timeline first',
        3200
      )
    }
  }

  const filteredItems = useMemo(() => {
    const list = snap?.items ?? []
    if (filter === 'all') return list
    if (filter === 'installed') return list.filter((x) => x.installed)
    return list.filter((x) => x.category === filter)
  }, [snap, filter])

  const filterChips: Array<{ id: FontFilterId; label: string }> = [
    { id: 'all', label: zh ? '全部' : ja ? 'すべて' : ko ? '전체' : 'All' },
    { id: 'variable_sc', label: zh ? '思源可变' : ja ? '可変フォント' : ko ? '가변 글꼴' : 'Variable SC' },
    { id: 'static_sans_sc', label: zh ? '思源黑体' : ja ? '角ゴシック' : ko ? '산스 SC' : 'Sans SC' },
    { id: 'static_serif_sc', label: zh ? '思源宋体' : ja ? '明朝体' : ko ? '세리프 SC' : 'Serif SC' },
    { id: 'display_ofl', label: zh ? '人文与花字' : ja ? 'デザイン書体' : ko ? '디스플레이' : 'Display OFL' },
    { id: 'installed', label: zh ? '已安装' : ja ? '導入済み' : ko ? '설치됨' : 'Installed' }
  ]

  const renderFontCard = (item: FontListItem): React.ReactElement => {
    const live = progressMap[item.id] ?? item.downloading
    const isQueued = live?.state === 'queued'
    const isDownloading = live?.state === 'downloading' || live?.state === 'verifying' || isQueued
    const isPaused = live?.state === 'paused'
    const isFailed = live?.state === 'failed'
    const pct = Math.max(0, Math.min(100, Math.round((live?.progress ?? 0) * 100)))
    const sizeText = item.bytesOnDisk ? formatBytesHuman(item.bytesOnDisk) : `~${formatBytesHuman(item.approxBytes)}`
    const title = zh ? item.nameZh : item.nameEn
    const hint = zh ? item.usageHintZh : item.usageHintEn
    const cssFontFamily = `"${item.family}", "Noto Sans SC", "Microsoft YaHei", sans-serif`

    return (
      <div
        key={item.id}
        data-testid={`font-card-${item.id}`}
        className={`model-card ${item.installed ? 'is-installed' : ''}`}
      >
        <div className="model-card-top">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="model-card-title-row">
              <span className="model-card-name">{title}</span>
              {item.recommended && (
                <span className="model-badge is-rec">{zh ? '推荐' : ja ? '推奨' : ko ? '추천' : 'Recommended'}</span>
              )}
              <span className="model-badge" title={item.licenseUrl} data-testid={`font-license-${item.id}`}>
                {item.license}
              </span>
              {item.managedInstalled && (
                <span className="model-badge is-active">{zh ? '托管已装' : ja ? '管理済み' : ko ? '관리 설치됨' : 'Managed'}</span>
              )}
              {!item.managedInstalled && item.systemInstalled && (
                <span className="model-badge is-installed">{zh ? '系统已装' : ja ? 'システム' : ko ? '시스템' : 'System'}</span>
              )}
              {isPaused && (
                <span className="model-badge" style={{ color: 'var(--amber)', borderColor: 'var(--amber)' }}>
                  {zh ? `已暂停 ${pct}%` : `Paused ${pct}%`}
                </span>
              )}
            </div>
            <div
              style={{
                fontFamily: cssFontFamily,
                fontWeight: item.weight,
                fontSize: 15.5,
                lineHeight: 1.45,
                color: 'var(--text)',
                marginTop: 4,
                letterSpacing: item.category === 'static_serif_sc' ? '0.06em' : '0.01em',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
              title={item.previewText}
            >
              {item.previewText}
            </div>
            <div className="model-card-meta mono" style={{ marginTop: 2 }}>
              <span>{item.filename}</span>
              <span>·</span>
              <span>{item.weightLabel}</span>
              <span>·</span>
              <span>{sizeText}</span>
              {item.sha256 && (
                <>
                  <span>·</span>
                  <span title={item.sha256}>sha256:{item.sha256.slice(0, 8)}</span>
                </>
              )}
            </div>
            <div className="settings-hint" style={{ marginTop: 2 }}>
              {hint}
            </div>
          </div>

          <div className="model-card-actions" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {isDownloading ? (
              <>
                <button type="button" className="tool-btn" onClick={() => void handlePause(item.id)}>
                  {zh ? '暂停' : 'Pause'}
                </button>
                <button type="button" className="tool-btn" onClick={() => void handleCancel(item.id)}>
                  {zh ? '取消' : 'Cancel'}
                </button>
              </>
            ) : isPaused ? (
              <>
                <button type="button" className="pill-btn active" onClick={() => void handleResume(item.id)}>
                  {zh ? '继续' : 'Resume'}
                </button>
                <button type="button" className="tool-btn" onClick={() => void handleCancel(item.id)}>
                  {zh ? '取消' : 'Cancel'}
                </button>
              </>
            ) : isFailed && !item.managedInstalled ? (
              <>
                <button type="button" className="pill-btn prominent" onClick={() => void handleResume(item.id)}>
                  {zh ? '重试续传' : 'Retry'}
                </button>
                <button type="button" className="tool-btn" onClick={() => void handleCancel(item.id)}>
                  {zh ? '取消' : 'Cancel'}
                </button>
              </>
            ) : item.installed ? (
              <>
                <button
                  type="button"
                  className="pill-btn active"
                  onClick={() => void handleApplyToCaption(item)}
                  title={zh ? '将此开源字体应用到当前选中的标题或字幕片段' : 'Apply font to selected title/caption clip'}
                >
                  {zh ? '应用字幕' : 'Apply'}
                </button>
                {item.managedInstalled && (
                  <button
                    type="button"
                    className="tool-btn"
                    disabled={busyId === item.id}
                    onClick={() => void handleRemove(item)}
                  >
                    {zh ? '卸载' : 'Remove'}
                  </button>
                )}
                {!item.managedInstalled && (
                  <button
                    type="button"
                    className="tool-btn"
                    disabled={busyId === item.id}
                    onClick={() => void handleDownload(item)}
                    title={zh ? '下载一份到 DirectCut 托管目录以便跨工程锁定' : 'Cache a copy in DirectCut managed fonts dir'}
                  >
                    {zh ? '缓存托管' : 'Cache'}
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="pill-btn prominent"
                  disabled={busyId === item.id}
                  onClick={() => void handleDownload(item)}
                >
                  {zh ? '下载' : 'Download'}
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  disabled={busyId === item.id}
                  onClick={() => void handleImport(item)}
                  title={zh ? '导入本地已有的 .ttf / .otf / .ttc 字体文件' : 'Import local .ttf / .otf / .ttc font file'}
                >
                  {zh ? '导入本地' : 'Import'}
                </button>
              </>
            )}
          </div>
        </div>

        {(isDownloading || isPaused) && live && (
          <div className="model-progress-wrap">
            <div className="export-progress-track">
              <div
                className="export-progress-fill"
                style={{
                  width: `${Math.max(3, pct)}%`,
                  background: isPaused ? 'var(--amber)' : undefined
                }}
              />
            </div>
            <div className="model-progress-meta mono">
              <span>
                {live.state === 'verifying'
                  ? zh
                    ? '校验魔数与 SHA-256…'
                    : 'Verifying header & SHA-256…'
                  : live.state === 'queued'
                    ? zh
                      ? '排队等待中…'
                      : 'Queued…'
                    : isPaused
                      ? zh
                        ? `已暂停 · ${pct}% · ${formatBytesHuman(live.downloadedBytes)} / ${formatBytesHuman(live.totalBytes)}`
                        : `Paused · ${pct}% · ${formatBytesHuman(live.downloadedBytes)} / ${formatBytesHuman(live.totalBytes)}`
                      : `${pct}% · ${formatBytesHuman(live.downloadedBytes)} / ${formatBytesHuman(live.totalBytes)}`}
              </span>
              {!isPaused && live.speedBytesPerSec > 0 && (
                <span>
                  {formatBytesHuman(live.speedBytesPerSec)}/s
                  {live.etaSeconds && live.etaSeconds > 0 ? ` · ETA ${Math.round(live.etaSeconds)}s` : ''}
                </span>
              )}
            </div>
          </div>
        )}
        {live?.state === 'failed' && live.error && (
          <div className="mono" style={{ fontSize: 10.5, color: '#ff6b5b', marginTop: 4 }}>
            {live.error}
          </div>
        )}
      </div>
    )
  }

  return (
    <div data-testid="fonts-settings-tab">
      <div className="settings-section">
        <div className="section-label">
          {zh
            ? '开源可商用中文字体库（SIL OFL 1.1）'
            : ja
              ? '商用可能オープンソース中国語フォント（SIL OFL 1.1）'
              : ko
                ? '상업용 오픈소스 중문 글꼴 라이브러리 (SIL OFL 1.1)'
                : 'Open-Source Commercial CJK Fonts (SIL OFL 1.1)'}
        </div>
        <div className="models-summary-bar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <div
            className="mono"
            style={{ fontSize: 11, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
            title={snap?.fontsDir || 'fonts/'}
          >
            {snap?.fontsDir || 'fonts/'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div className="settings-hint" style={{ margin: 0, whiteSpace: 'nowrap' }}>
              {zh
                ? `系统已装 ${snap?.systemOflCount ?? 0} 枚 · 托管已装 ${snap?.managedInstalledCount ?? 0} 枚 · 安装包零捆绑`
                : `System: ${snap?.systemOflCount ?? 0} · Managed: ${snap?.managedInstalledCount ?? 0} · Zero bundled fonts`}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, whiteSpace: 'nowrap' }}>
              <div className="settings-seg-group">
                <button
                  type="button"
                  data-testid="fonts-mirror-official"
                  className={`pill-btn ${snap?.mirror !== 'gh-proxy' && snap?.mirror !== 'custom' ? 'active' : ''}`}
                  onClick={() => void handleMirror('official')}
                >
                  GitHub
                </button>
                <button
                  type="button"
                  data-testid="fonts-mirror-ghproxy"
                  className={`pill-btn ${snap?.mirror === 'gh-proxy' ? 'active' : ''}`}
                  onClick={() => void handleMirror('gh-proxy')}
                >
                  GH-Proxy
                </button>
                <button
                  type="button"
                  data-testid="fonts-mirror-custom"
                  className={`pill-btn ${snap?.mirror === 'custom' ? 'active' : ''}`}
                  onClick={() => void handleMirror('custom')}
                >
                  {zh ? '自定义' : 'Custom'}
                </button>
              </div>
              <button
                type="button"
                className="pill-btn"
                onClick={() => void window.directCut?.openFontsFolder?.()}
              >
                {zh ? '打开目录' : 'Open Folder'}
              </button>
            </div>
          </div>
        </div>

        {showCustomInput && (
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <input
              type="text"
              className="inspector-input mono"
              style={{ flex: 1 }}
              placeholder="https://mirror.example.com/fonts/{filename}"
              value={customMirrorDraft}
              onChange={(e) => setCustomMirrorDraft(e.target.value)}
            />
            <button type="button" className="pill-btn active" onClick={() => void handleMirror('custom')}>
              {zh ? '应用镜像' : 'Save Mirror'}
            </button>
          </div>
        )}

        {(snap?.jpConflictWarnings?.length ?? 0) > 0 && (
          <div
            data-testid="fonts-jp-conflict-warning"
            style={{
              marginTop: 8,
              padding: '8px 10px',
              borderRadius: 6,
              border: '1px solid var(--amber)',
              background: 'color-mix(in srgb, var(--amber) 12%, transparent)',
              fontSize: 11.5,
              lineHeight: 1.5,
              color: 'var(--text)'
            }}
          >
            <strong style={{ color: 'var(--amber)' }}>
              {zh ? '检测到日文版 (JP) 思源字体冲突风险：' : 'Japanese (JP) Source Han Font Warning: '}
            </strong>
            <span className="mono">
              {snap!.jpConflictWarnings.map((w) => w.filename).join(', ')}
            </span>
            <div className="settings-hint" style={{ marginTop: 2 }}>
              {zh
                ? '已强制锁定 SC（简体中文）字形防混杂，建议安装下方 SC 官方包。'
                : 'DirectCut enforces SC glyph locking to avoid mixed strokes; installing the official SC pack below is recommended.'}
            </div>
          </div>
        )}

        <div className="settings-hint" style={{ marginTop: 8, lineHeight: 1.5 }}>
          {zh
            ? '版权零风险声明：全部内置清单均为 SIL Open Font License 1.1 开源可商用协议（可免费用于抖音/B站/YouTube 商业成片与字幕内嵌），下载后自动免管理员注册至当前用户字体库。'
            : ja
              ? 'ライセンス表記：収録フォントはすべて SIL Open Font License 1.1（商用利用・動画埋め込み可）です。オンデマンド取得後、管理者権限なしでユーザーフォントへ自動登録されます。'
              : ko
                ? '라이선스 고지: 목록의 모든 글꼴은 SIL Open Font License 1.1(상업적 영상 및 자막 임베드 가능)입니다. 다운로드 후 관리자 권한 없이 사용자 글꼴 폴더에 등록됩니다.'
                : 'All listed fonts use SIL Open Font License 1.1 (free for commercial video & embedding). Downloaded fonts register to your user font directory without administrator privileges.'}
        </div>
      </div>

      <div className="settings-section" data-testid="fonts-download-manager">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="section-label" style={{ margin: 0 }}>
              {zh ? '下载队列与一键装包' : 'Download Queue & Font Packs'}
            </div>
            <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
              {zh
                ? `进行中 ${queue?.activeCount ?? 0} · 排队 ${queue?.queuedCount ?? 0} · 已暂停 ${queue?.pausedCount ?? 0} · 失败 ${queue?.failedCount ?? 0}`
                : `Active ${queue?.activeCount ?? 0} · Queued ${queue?.queuedCount ?? 0} · Paused ${queue?.pausedCount ?? 0} · Failed ${queue?.failedCount ?? 0}`}
              {(queue?.aggregateSpeedBytesPerSec ?? 0) > 0
                ? ` · ${formatBytesHuman(queue!.aggregateSpeedBytesPerSec)}/s`
                : ''}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="btn-fonts-pause-all"
              className="tool-btn"
              disabled={((queue?.activeCount ?? 0) + (queue?.queuedCount ?? 0)) === 0}
              onClick={() => void handlePause()}
            >
              {zh ? '全部暂停' : 'Pause All'}
            </button>
            <button
              type="button"
              data-testid="btn-fonts-resume-all"
              className="tool-btn"
              disabled={((queue?.pausedCount ?? 0) + (queue?.failedCount ?? 0)) === 0}
              onClick={() => void handleResume()}
            >
              {zh ? '全部继续' : 'Resume All'}
            </button>
            <button
              type="button"
              data-testid="btn-fonts-clear-finished"
              className="tool-btn"
              disabled={
                !(queue?.tasks ?? []).some(
                  (t) => t.state === 'completed' || t.state === 'cancelled' || t.state === 'failed'
                )
              }
              onClick={() => void handleClearFinished()}
            >
              {zh ? '清除已完成' : 'Clear Done'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {(snap?.packs ?? []).map((pack) => (
            <button
              key={pack.id}
              type="button"
              data-testid={`btn-font-pack-${pack.id}`}
              className="pill-btn"
              disabled={busyId === `pack:${pack.id}`}
              onClick={() => void handleDownloadPack(pack.id, zh ? pack.nameZh : pack.nameEn)}
              title={zh ? pack.descriptionZh : pack.descriptionEn}
            >
              {zh ? `一键装齐：${pack.nameZh}` : `Install: ${pack.nameEn}`}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <div className="section-label" style={{ margin: 0 }}>
            {zh ? `字体清单（${filteredItems.length}）` : `Font Catalog (${filteredItems.length})`}
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {filterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                data-testid={`fonts-filter-${chip.id}`}
                className={`pill-btn ${filter === chip.id ? 'active' : ''}`}
                onClick={() => setFilter(chip.id)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
        <div className="models-card-list">{filteredItems.map(renderFontCard)}</div>
      </div>
    </div>
  )
}
