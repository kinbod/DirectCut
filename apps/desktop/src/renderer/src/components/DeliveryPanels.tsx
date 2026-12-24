// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import type { ExportQueueJob } from '../../../preload/index.d'
import type { AppLanguage } from '../i18n'
import { isDeliveryQaCurrent, selectRecentDeliveryJobs, summarizeDeliveryQa, type DeliveryQaReport } from '../studio/deliveryModel'
import { ForensicQaPanel } from '../studio/components/ForensicQaPanel'
import { StudioIcon } from './Icons'

interface DeliverySummaryCardProps {
  language: AppLanguage
  projectName: string
  clipCount: number
  durationSec: number
  formatLabel: string
  specLabel: string
  outputPath: string
  estimatedSize: string
  targetExists: boolean
  blocked: boolean
  hasRange: boolean
  rangeOnly: boolean
  inPoint?: number
  outPoint?: number
  onRangeOnlyChange?: (value: boolean) => void
}

export const DeliverySummaryCard: React.FC<DeliverySummaryCardProps> = ({
  language,
  projectName,
  clipCount,
  durationSec,
  formatLabel,
  specLabel,
  outputPath,
  estimatedSize,
  targetExists,
  blocked,
  hasRange,
  rangeOnly,
  inPoint,
  outPoint,
  onRangeOnlyChange
}) => {
  const zh = language === 'zh-CN'
  const state = blocked ? 'blocked' : targetExists ? 'overwrite' : outputPath ? 'ready' : 'pending'
  const stateLabel = blocked
    ? zh ? '时间线尚未就绪' : 'Timeline not ready'
    : targetExists
      ? zh ? '将覆盖同名文件' : 'Overwrites existing file'
      : outputPath
        ? zh ? '输出信息已确认' : 'Output ready'
        : zh ? '导出时选择目录' : 'Choose folder on export'
  return (
    <section className="export-card delivery-summary-card" data-testid="delivery-output-summary" data-output-state={state}>
      <div className="export-card-head">
        <StudioIcon name="package" size={13} />
        <span>{zh ? '本次交付摘要' : 'Delivery Summary'}</span>
        <span className={`delivery-state-badge is-${state}`}>{stateLabel}</span>
      </div>
      <div className="delivery-summary-grid">
        <div><span>{zh ? '来源工程' : 'Source'}</span><strong title={projectName}>{projectName}</strong></div>
        <div><span>{zh ? '内容与时长' : 'Content'}</span><strong>{clipCount} {zh ? '片段' : 'clips'} · {durationSec.toFixed(2)}s</strong></div>
        <div><span>{zh ? '格式与规格' : 'Format / Specs'}</span><strong>{formatLabel} · {specLabel}</strong></div>
        <div><span>{zh ? '预估体积' : 'Estimated size'}</span><strong>{estimatedSize}</strong></div>
      </div>
      <div className="delivery-summary-output">
        <span>{zh ? '输出位置' : 'Destination'}</span>
        <code title={outputPath || undefined}>{outputPath || (zh ? '开始导出时选择本机目录' : 'Choose a local folder when export starts')}</code>
      </div>
      {hasRange && onRangeOnlyChange && (
        <label className="delivery-range-toggle">
          <input
            type="checkbox"
            data-testid="delivery-range-only"
            checked={rangeOnly}
            onChange={(event) => onRangeOnlyChange(event.target.checked)}
          />
          <span>{zh ? '仅导出入点／出点范围' : 'Export only the In / Out range'}</span>
          <span className="mono">{rangeOnly ? `${(inPoint ?? 0).toFixed(2)}–${(outPoint ?? durationSec).toFixed(2)}s` : zh ? '完整时间线' : 'Full timeline'}</span>
        </label>
      )}
      <div className="delivery-summary-note">
        {targetExists
          ? zh ? '正式导出只覆盖上述输出文件，不修改当前工程。' : 'Export overwrites only the destination file; the current project is not modified.'
          : zh ? '正式导出创建输出文件，不修改当前工程。' : 'Export creates an output file without modifying the current project.'}
      </div>
    </section>
  )
}

const QA_ISSUE_LABELS: Record<string, { zh: string; en: string }> = {
  PARAM_MISMATCH: { zh: '输出参数与预期不一致', en: 'Output parameters differ from the selected settings' },
  BLACK_FRAMES: { zh: '检测到黑帧区间', en: 'Black frames detected' },
  FREEZE_FRAMES: { zh: '检测到冻结或静止画面', en: 'Frozen or static frames detected' },
  STATIC_SHOT_TOO_LONG: { zh: '低运动镜头持续时间较长', en: 'A low-motion shot runs longer than recommended' },
  AUDIO_CLIPPING: { zh: '音频真峰值削波', en: 'Audio true-peak clipping detected' },
  AUDIO_SILENCE: { zh: '检测到持续静音区间', en: 'A prolonged silence was detected' },
  LOUDNESS_DEVIATION: { zh: '整体响度偏离目标', en: 'Integrated loudness differs from the target' },
  OVEREXPOSED_FRAMES: { zh: '部分画面高光过曝', en: 'Some frames have clipped highlights' },
  SUBTITLE_Y_JUMP: { zh: '字幕位置发生突变', en: 'Subtitle position jumps between frames' },
  CUT_COLOR_DRIFT: { zh: '相邻镜头存在色彩漂移', en: 'Adjacent shots have a visible color shift' },
  SKIN_CLIP_HIGH: { zh: '肤色高光区域过曝', en: 'Skin highlights are clipped' },
  OIL_GLARE_HIGH: { zh: '肤色高光反差异常', en: 'Skin glare exceeds the current threshold' },
  EDGE_SAFE_TEXT: { zh: '文字或图形靠近画面边缘', en: 'Text or graphics crowd the outer safe margin' }
}

interface DeliveryQaCardProps {
  language: AppLanguage
  report: DeliveryQaReport | null
  targetPath: string
  configSignature: string
  rangeOffsetSec?: number
  onSeekTo?: (timeSec: number) => void
}

export const DeliveryQaCard: React.FC<DeliveryQaCardProps> = ({
  language,
  report,
  targetPath,
  configSignature,
  rangeOffsetSec = 0,
  onSeekTo
}) => {
  const zh = language === 'zh-CN'
  if (!report) return null
  const current = isDeliveryQaCurrent(report, targetPath, configSignature)
  const summary = summarizeDeliveryQa(report)
  const title = summary.status === 'ready'
    ? zh ? '可以交付：本次检查未发现问题' : 'Ready to deliver: no issues found'
    : summary.status === 'blocked'
      ? zh ? `暂不建议交付：${summary.errors} 项阻断问题` : `Review before delivery: ${summary.errors} blocking issue(s)`
      : zh ? `需要复核：${summary.warnings} 项警告` : `Review recommended: ${summary.warnings} warning(s)`
  return (
    <section className={`export-qa-card delivery-qa-card is-${summary.status}`} data-testid="export-qa-report" data-qa-status={summary.status}>
      <div className="delivery-qa-head">
        <StudioIcon name={summary.status === 'ready' ? 'shield' : 'alert'} size={14} />
        <strong>{title}</strong>
        <span className="delivery-qa-score mono">{report.score}/100</span>
      </div>
      <div className="delivery-qa-target" title={report.targetPath}>{report.targetPath}</div>
      {!current && (
        <div className="delivery-qa-stale" data-testid="export-qa-stale">
          {zh ? '输出文件或检查参数已变化；以下保留上次结果，请重新检查。' : 'The output or check settings changed. These are the previous results; run QA again.'}
        </div>
      )}
      {report.issues.length > 0 && (
        <div className="delivery-qa-issue-list">
          {report.issues.slice(0, 6).map((issue, index) => {
            const labels = QA_ISSUE_LABELS[issue.code || '']
            const time = typeof issue.time === 'number' ? issue.time + rangeOffsetSec : null
            return (
              <article key={`${issue.code || 'issue'}-${index}`} className={`delivery-qa-issue is-${issue.severity}`} data-testid="delivery-qa-issue">
                <div className="delivery-qa-issue-head">
                  <span className="delivery-qa-severity">{issue.severity === 'error' ? zh ? '阻断' : 'Blocking' : zh ? '警告' : 'Warning'}</span>
                  <span>{labels ? (zh ? labels.zh : labels.en) : issue.code || (zh ? '需要人工复核' : 'Manual review required')}</span>
                  {time !== null && onSeekTo && (
                    <button
                      type="button"
                      className="tool-btn"
                      data-testid={`delivery-qa-locate-${index}`}
                      data-time-sec={time}
                      onClick={() => onSeekTo(time)}
                    >
                      {time.toFixed(2)}s
                    </button>
                  )}
                </div>
                <details className="delivery-qa-technical">
                  <summary>{zh ? '技术详情' : 'Technical details'}</summary>
                  <code>{issue.code || 'QA_ISSUE'}</code>
                  <p>{issue.message}</p>
                </details>
              </article>
            )
          })}
        </div>
      )}
      {(report.metrics || report.contactSheetDataUrl) && (
        <details className="delivery-qa-technical delivery-qa-evidence">
          <summary>{zh ? '检查指标与画面证据' : 'Metrics and visual evidence'}</summary>
          {report.metrics && <pre>{JSON.stringify(report.metrics, null, 2)}</pre>}
          {report.contactSheetDataUrl && <img src={report.contactSheetDataUrl} alt={zh ? 'QA 切点前后对比' : 'QA before and after cut contact sheet'} />}
        </details>
      )}
      <div className="delivery-qa-note">
        {summary.status === 'ready'
          ? zh ? '可以继续导出或归档当前输出。' : 'You can continue with delivery or archive this output.'
          : zh ? '可先查看修复预演，或返回剪辑处理对应时间码。' : 'Review the repair preview or inspect the corresponding timeline timecodes.'}
      </div>
    </section>
  )
}

export const DeliveryRepairPreview: React.FC<{ language: AppLanguage; targetPath: string }> = ({ language, targetPath }) => {
  const zh = language === 'zh-CN'
  return (
    <details className="delivery-repair-preview" data-testid="delivery-repair-preview">
      <summary data-testid="delivery-repair-preview-toggle">
        <StudioIcon name="sliders" size={12} />
        <span>{zh ? '修复预演与执行' : 'Repair preview and execution'}</span>
      </summary>
      <div className="delivery-repair-note">
        {zh
          ? '先运行 dry-run 查看拟执行项；正式执行处理当前全部可自动修复项，不可修复项转入导演待办。'
          : 'Run dry-run first to inspect planned actions. Execution covers all currently auto-fixable items; other items are escalated to Director Notes.'}
      </div>
      <ForensicQaPanel key={targetPath} lang={language} defaultPath={targetPath} />
    </details>
  )
}

function formatFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return ''
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${Math.round(bytes)} B`
}

interface DeliveryHistoryCardProps {
  language: AppLanguage
  jobs: readonly ExportQueueJob[]
}

export const DeliveryHistoryCard: React.FC<DeliveryHistoryCardProps> = ({ language, jobs }) => {
  const zh = language === 'zh-CN'
  const recentJobs = useMemo(() => selectRecentDeliveryJobs(jobs), [jobs])
  const [fileStats, setFileStats] = useState<Record<string, { exists: boolean; mtimeMs: number; size: number }>>({})
  const donePathKey = recentJobs.filter((job) => job.status === 'done' && job.outputPath).map((job) => job.outputPath).join('\n')
  useEffect(() => {
    let alive = true
    const paths = donePathKey ? donePathKey.split('\n') : []
    const statFiles = window.directCut?.statFiles
    if (!statFiles || paths.length === 0) {
      setFileStats({})
      return
    }
    void statFiles(paths).then((stats) => {
      if (alive) setFileStats(stats)
    }).catch(() => {
      if (alive) setFileStats({})
    })
    return () => { alive = false }
  }, [donePathKey])
  const statusLabels = {
    queued: zh ? '排队中' : 'Queued',
    running: zh ? '导出中' : 'Exporting',
    done: zh ? '已完成' : 'Done',
    failed: zh ? '失败' : 'Failed',
    cancelled: zh ? '已取消' : 'Cancelled'
  }
  return (
    <section className="export-card delivery-history-card" data-testid="delivery-history-card">
      <div className="export-card-head">
        <StudioIcon name="doc" size={13} />
        <span>{zh ? '最近交付记录' : 'Recent Deliveries'}</span>
        <span className="delivery-history-count mono">{recentJobs.length}</span>
      </div>
      {recentJobs.length === 0 ? (
        <div className="delivery-history-empty" data-testid="delivery-history-empty">
          {zh ? '完成导出后，可在这里核对真实文件、状态和输出位置。' : 'After export, verify the real file, status, and destination here.'}
        </div>
      ) : (
        <div className="delivery-history-list">
          {recentJobs.map((job) => {
            const stat = job.status === 'done' ? fileStats[job.outputPath] : undefined
            const fileState = job.status !== 'done' ? 'not-applicable' : stat ? (stat.exists ? 'confirmed' : 'missing') : 'unknown'
            const fileStateLabel = fileState === 'confirmed'
              ? zh ? '文件已确认' : 'File confirmed'
              : fileState === 'missing'
                ? zh ? '文件缺失' : 'File missing'
                : fileState === 'unknown'
                  ? zh ? '等待文件核验' : 'File verification pending'
                  : ''
            const size = stat?.exists ? stat.size : job.bytes
            const elapsed = job.finishedAt ? Math.max(0, job.finishedAt - job.createdAt) / 1000 : null
            return (
              <article key={job.jobId} className={`delivery-history-row is-${job.status}`} data-testid="delivery-history-row" data-job-id={job.jobId}>
                <div className="delivery-history-main">
                  <strong title={job.outputPath}>{job.filename}</strong>
                  <span className={`delivery-history-status is-${job.status}`}>{statusLabels[job.status]}</span>
                </div>
                <div className="delivery-history-meta mono">
                  {job.format.toUpperCase()}{job.width > 0 && job.height > 0 ? ` · ${job.width}×${job.height}` : ''}
                  {size !== undefined ? ` · ${formatFileSize(size)}` : ''}{elapsed !== null ? ` · ${elapsed.toFixed(1)}s` : ''}
                </div>
                {(job.status === 'running' || job.status === 'queued') && (
                  <div className="delivery-history-progress"><span>{Math.round(Math.max(0, Math.min(1, job.progress)) * 100)}%</span><span>{job.stage}</span></div>
                )}
                {job.error && <div className="delivery-history-error">{job.error}</div>}
                <div className="delivery-history-footer">
                  {fileStateLabel && <span data-testid="delivery-history-file-state" data-file-state={fileState}>{fileStateLabel}</span>}
                  {job.status === 'done' && job.outputPath && (
                    <button
                      type="button"
                      className="tool-btn"
                      data-testid="delivery-history-locate"
                      disabled={fileState === 'missing'}
                      onClick={() => void window.directCut?.showExportInFolder?.(job.outputPath)}
                    >
                      {zh ? '定位文件' : 'Reveal file'}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
