// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useState } from 'react'
import type { HealthCheckReport, HealthIssue } from '../../../preload/index.d'
import { useDialogA11y } from '../hooks/useDialogA11y'
import { getTranslations, type AppLanguage } from '../i18n'
import { getExtraTranslations } from '../i18nExtra'
import type { Project } from '../types/project'
import { StudioIcon } from './Icons'

export interface StudioAuditCheckItem {
  name: string
  pass: boolean
  detail?: string
  severity?: string
}

export interface StudioAuditReport {
  ok?: boolean
  score?: number
  checks?: StudioAuditCheckItem[]
  warnings?: string[]
  errors?: string[]
}

interface HealthCheckModalProps {
  project: Project
  language: AppLanguage
  embedded?: boolean
  studioAuditReport?: StudioAuditReport | null
  onRefreshStudioAudit?: () => void
  onApplyFixedProject: (nextProject: Project, summaryMsg: string) => void
  onClose?: () => void
}

function scoreColor(score: number): string {
  if (score >= 85) return '#46d997'
  if (score >= 60) return '#f2c14e'
  return '#ff6b5b'
}

function severityBadgeStyle(severity: HealthIssue['severity']): React.CSSProperties {
  if (severity === 'error') {
    return { background: 'rgba(255, 92, 74, 0.2)', color: '#ff6b5b', borderColor: 'rgba(255, 92, 74, 0.45)' }
  }
  if (severity === 'warning') {
    return { background: 'rgba(242, 193, 78, 0.18)', color: '#f2c14e', borderColor: 'rgba(242, 193, 78, 0.45)' }
  }
  return { background: 'rgba(91, 155, 240, 0.18)', color: '#6ba8f8', borderColor: 'rgba(91, 155, 240, 0.45)' }
}

export const HealthCheckModal: React.FC<HealthCheckModalProps> = ({
  project,
  language,
  embedded = false,
  studioAuditReport,
  onRefreshStudioAudit,
  onApplyFixedProject,
  onClose
}) => {
  const tr = getTranslations(language)
  const ex = getExtraTranslations(language)
  const zh = language === 'zh-CN'
  const safeClose = onClose ?? (() => {})

  const [report, setReport] = useState<HealthCheckReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [fixing, setFixing] = useState(false)
  const [error, setError] = useState('')
  const [checkLoudness, setCheckLoudness] = useState(false)
  const [pruneUnused, setPruneUnused] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')

  const runScan = useCallback(
    async (withLoudness: boolean) => {
      if (!window.directCut?.runProjectHealthCheck) {
        setError('Health check bridge unavailable')
        return
      }
      setLoading(true)
      setError('')
      try {
        const roomJson = JSON.stringify({ version: 1, project })
        const res = await window.directCut.runProjectHealthCheck(roomJson, {
          auto_fix: false,
          check_loudness: withLoudness
        })
        if (res.ok && res.report) {
          setReport(res.report)
        } else {
          setError(res.error || 'Health scan failed')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setLoading(false)
      }
    },
    [project]
  )

  useEffect(() => {
    void runScan(checkLoudness)
  }, [runScan, checkLoudness])

  const dialogRef = useDialogA11y(!embedded, safeClose, { busy: fixing })

  const handleAutoFix = async (fixCodes?: string[]): Promise<void> => {
    if (!window.directCut?.runProjectHealthCheck || fixing) return
    setFixing(true)
    setError('')
    setStatusMsg('')
    try {
      const roomJson = JSON.stringify({ version: 1, project })
      const res = await window.directCut.runProjectHealthCheck(roomJson, {
        auto_fix: true,
        fix_codes: fixCodes,
        prune_unused_media: Boolean(pruneUnused || fixCodes?.includes('UNUSED_MEDIA')),
        check_loudness: checkLoudness
      })
      if (!res.ok) {
        setError(res.error || 'Auto fix failed')
        return
      }
      if (res.report) setReport(res.report)
      if (res.roomJson) {
        const parsed = JSON.parse(res.roomJson) as { project?: Project }
        const nextProj = (parsed.project ?? parsed) as Project
        const actions = res.report?.fixed_actions ?? []
        const msg = actions.length > 0 ? `Health fixed: ${actions.join(', ')}` : 'Health auto-fix applied'
        setStatusMsg(msg)
        onApplyFixedProject(nextProj, msg)
      } else {
        setStatusMsg('No auto-fixable changes needed')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setFixing(false)
    }
  }

  const handleRelinkFile = async (assetId: string): Promise<void> => {
    if (!window.directCut?.relinkMediaFileDialog || fixing) return
    setFixing(true)
    setError('')
    setStatusMsg('')
    try {
      const res = await window.directCut.relinkMediaFileDialog(assetId)
      if (res.canceled) return
      if (!res.ok) {
        setError(res.error || 'Relink failed')
        return
      }
      if (res.roomJson) {
        const parsed = JSON.parse(res.roomJson) as { project?: Project }
        const nextProj = (parsed.project ?? parsed) as Project
        const msg = `${ex.relinkFile}: ${res.relinkedCount ?? 1} OK`
        setStatusMsg(msg)
        onApplyFixedProject(nextProj, msg)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setFixing(false)
    }
  }

  const handleRelinkFolder = async (): Promise<void> => {
    if (!window.directCut?.relinkMediaDirDialog || fixing) return
    setFixing(true)
    setError('')
    setStatusMsg('')
    try {
      const res = await window.directCut.relinkMediaDirDialog()
      if (res.canceled) return
      if (!res.ok) {
        setError(res.error || 'Relink folder failed')
        return
      }
      if (res.roomJson && (res.relinkedCount ?? 0) > 0) {
        const parsed = JSON.parse(res.roomJson) as { project?: Project }
        const nextProj = (parsed.project ?? parsed) as Project
        const msg = `${ex.relinkFolder}: ${res.relinkedCount} OK`
        setStatusMsg(msg)
        onApplyFixedProject(nextProj, msg)
      } else {
        setStatusMsg(`${ex.relinkFolder}: 0 matched`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setFixing(false)
    }
  }

  const dcScore = report ? Math.max(0, Math.min(100, Math.round(report.score))) : 100
  const issues = report?.issues ?? []
  const fixableCount = report?.summary?.auto_fixable ?? issues.filter((i) => i.auto_fixable).length
  const hasMissingMedia = issues.some((i) => i.code === 'MISSING_MEDIA')
  const dcErrors = report?.summary?.errors ?? 0
  const dcWarnings = report?.summary?.warnings ?? 0
  const dcInfo = report?.summary?.info ?? 0

  const dsChecks = studioAuditReport?.checks ?? []
  const dsErrorsList = studioAuditReport?.errors ?? []
  const dsWarningsList = studioAuditReport?.warnings ?? []
  const dsPassedChecks = dsChecks.filter((c) => c.pass).length
  const dsFailedErrors = dsChecks.filter(
    (c) => !c.pass && (c.severity === 'error' || !c.severity)
  ).length
  const dsFailedWarnings = dsChecks.filter((c) => !c.pass && c.severity === 'warning').length
  const dsErrorCount = studioAuditReport ? Math.max(dsErrorsList.length, dsFailedErrors) : 0
  const dsWarningCount = studioAuditReport ? Math.max(dsWarningsList.length, dsFailedWarnings) : 0
  const dsScore = studioAuditReport
    ? typeof studioAuditReport.score === 'number'
      ? Math.max(0, Math.min(100, Math.round(studioAuditReport.score)))
      : dsChecks.length > 0
        ? Math.round((dsPassedChecks / dsChecks.length) * 100)
        : studioAuditReport.ok === false
          ? 60
          : 100
    : null

  const combinedScore = dsScore !== null ? Math.round((dcScore + dsScore) / 2) : dcScore
  const totalErrors = dcErrors + dsErrorCount
  const totalWarnings = dcWarnings + dsWarningCount
  const totalIssueCount = issues.length + dsErrorCount + dsWarningCount
  const unifiedTitle = zh ? '工程体检' : 'Project Health Audit'
  const unifiedSubtitle = zh
    ? '联合诊断：剪辑时间线 7 维健康巡检 + 制片分镜 5 维发射前巡检'
    : 'Unified Diagnostics: 7-point Timeline Audit + 5-point Studio Preflight Audit'

  const handleRescanAll = (): void => {
    void runScan(checkLoudness)
    onRefreshStudioAudit?.()
  }

  const content = (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <div style={{ fontSize: embedded ? 15 : 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 7 }}>
            <StudioIcon name="shield" size={15} style={{ color: 'var(--accent)' }} />
            <span>{unifiedTitle}</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>{unifiedSubtitle}</div>
        </div>
        {!embedded && (
          <button className="tool-btn" onClick={safeClose} disabled={fixing} title={`${tr.close} (Esc)`}>
            ✕
          </button>
        )}
      </div>

      {/* Unified Summary Banner */}
      <div className="health-score-card" data-testid="health-unified-summary">
        <div
          className="health-score-ring mono"
          style={{ borderColor: scoreColor(combinedScore), color: scoreColor(combinedScore) }}
        >
          {loading ? '…' : combinedScore}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>
            {loading
              ? ex.healthScanning
              : totalIssueCount === 0
                ? ex.healthAllClear
                : zh
                  ? `联合巡检发现 ${totalIssueCount} 项待关注条目`
                  : `${totalIssueCount} ${ex.healthItemsFound}`}
          </div>
          <div className="health-summary-pills mono">
            <span style={{ color: '#ff6b5b' }}>
              {ex.healthErrors}: {totalErrors}
            </span>
            <span style={{ color: '#f2c14e' }}>
              {ex.healthWarnings}: {totalWarnings}
            </span>
            <span style={{ color: '#6ba8f8' }}>
              {ex.healthInfo}: {dcInfo}
            </span>
            <span style={{ color: '#46d997' }}>
              {ex.healthAutoFixable}: {fixableCount}
            </span>
            <span style={{ color: 'var(--text-dim)' }}>
              DC {dcScore}
              {dsScore !== null ? ` · DS ${dsScore}` : ''}
            </span>
          </div>
          {report?.loudness && typeof report.loudness.integrated_lufs === 'number' && (
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)', marginTop: 4 }}>
              {ex.exportLoudness}: {report.loudness.integrated_lufs.toFixed(1)} LUFS · True Peak:{' '}
              {(report.loudness.true_peak_dbtp ?? -1).toFixed(2)} dBTP
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {hasMissingMedia && (
            <button className="tool-btn active" disabled={loading || fixing} onClick={() => void handleRelinkFolder()}>
              {ex.relinkFolder}
            </button>
          )}
          <button
            className="tool-btn"
            data-testid="btn-health-rescan"
            disabled={loading || fixing}
            onClick={handleRescanAll}
          >
            <StudioIcon name="refresh" size={12} />
            <span>{ex.healthRescan}</span>
          </button>
        </div>
      </div>

      {/* Dual-section Audit Grid: DC 7-dim + DS 5-dim */}
      <div className={`health-audit-sections${embedded ? ' is-embedded' : ''}`}>
        {/* Section 1: DirectCut 7-Dimension Timeline Audit */}
        <section className="health-audit-section" data-testid="health-section-dc">
          <div className="health-audit-section-head">
            <div className="health-audit-section-title">
              <StudioIcon name="film" size={13} style={{ color: 'var(--accent)' }} />
              <span>{zh ? '剪辑时间线体检（DC 7 维）' : 'Timeline Edit Audit (DC 7-Point)'}</span>
            </div>
            <span
              className="health-section-score mono"
              style={{ color: scoreColor(dcScore), borderColor: scoreColor(dcScore) }}
            >
              {loading ? '…' : `${dcScore}/100`}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <label className="inspector-check">
              <input
                type="checkbox"
                checked={checkLoudness}
                onChange={(e) => setCheckLoudness(e.target.checked)}
                disabled={loading || fixing}
              />
              <span>{ex.healthIncludeLoudness}</span>
            </label>
            <label className="inspector-check">
              <input
                type="checkbox"
                checked={pruneUnused}
                onChange={(e) => setPruneUnused(e.target.checked)}
                disabled={fixing}
              />
              <span>{ex.healthAllowPrune}</span>
            </label>
          </div>

          <div className="health-issue-list">
            {error && (
              <div className="mono" style={{ color: '#ff6b5b', fontSize: 11, padding: '8px 10px' }}>
                {error}
              </div>
            )}
            {!loading && !error && issues.length === 0 && (
              <div style={{ textAlign: 'center', color: 'var(--text-faint)', padding: '18px 10px', fontSize: 11.5 }}>
                {ex.healthEmptyOk}
              </div>
            )}
            {issues.map((issue) => (
              <div key={issue.id} className="health-issue-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                    <span className="health-sev-badge mono" style={severityBadgeStyle(issue.severity)}>
                      {issue.severity.toUpperCase()}
                    </span>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                      {issue.code}
                    </span>
                    {issue.targets && issue.targets.length > 0 && (
                      <span className="mono" style={{ fontSize: 10, color: 'var(--text-faint)' }}>
                        ({issue.targets.length})
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text)', lineHeight: 1.4 }}>{issue.message}</div>
                </div>
                {issue.code === 'MISSING_MEDIA' && issue.targets && issue.targets.length > 0 && (
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="tool-btn active"
                      disabled={fixing}
                      onClick={() => void handleRelinkFile(issue.targets![0])}
                    >
                      {ex.relinkFile}
                    </button>
                    <button
                      type="button"
                      className="tool-btn"
                      disabled={fixing}
                      onClick={() => void handleRelinkFolder()}
                    >
                      {ex.relinkFolder}
                    </button>
                  </div>
                )}
                {issue.auto_fixable && (
                  <button
                    type="button"
                    className="tool-btn active"
                    disabled={fixing}
                    onClick={() => void handleAutoFix([issue.code])}
                    title={issue.fix_action || `${ex.healthFix} ${issue.code}`}
                  >
                    {ex.healthFix}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Section 2: DirectStudio 5-Dimension Preflight Audit */}
        <section className="health-audit-section" data-testid="health-section-ds">
          <div className="health-audit-section-head">
            <div className="health-audit-section-title">
              <StudioIcon name="clapper" size={13} style={{ color: 'var(--purple)' }} />
              <span>{zh ? '制片分镜发射前巡检（DS 5 维）' : 'Studio Preflight Audit (DS 5-Point)'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {dsScore !== null && (
                <span
                  className="health-section-score mono"
                  style={{ color: scoreColor(dsScore), borderColor: scoreColor(dsScore) }}
                >
                  {dsScore}/100
                </span>
              )}
              {onRefreshStudioAudit && (
                <button
                  type="button"
                  className="tool-btn"
                  data-testid="btn-refresh-studio-audit"
                  style={{ height: 22, fontSize: 10.5 }}
                  onClick={onRefreshStudioAudit}
                >
                  <StudioIcon name="refresh" size={11} />
                  <span>{zh ? '刷新巡检' : 'Refresh'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="health-issue-list">
            {!studioAuditReport ? (
              <div className="health-ds-empty">
                <StudioIcon name="compass" size={20} style={{ opacity: 0.55 }} />
                <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
                  {zh ? '暂无制片分镜巡检数据' : 'No Studio preflight audit loaded yet'}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                  {zh
                    ? '检查分镜脚本完整性、角色定妆锁脸、音频口型与活跃 Take 渲染状态。'
                    : 'Checks storyboard completeness, character sheets, voiceover sync & active take readiness.'}
                </div>
                {onRefreshStudioAudit && (
                  <button
                    type="button"
                    className="tool-btn active"
                    style={{ marginTop: 4 }}
                    onClick={onRefreshStudioAudit}
                  >
                    <StudioIcon name="refresh" size={11} />
                    <span>{zh ? '立即运行制片巡检' : 'Run Studio Preflight'}</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {dsChecks.map((chk, idx) => {
                  const sev: HealthIssue['severity'] = chk.pass
                    ? 'info'
                    : chk.severity === 'warning'
                      ? 'warning'
                      : 'error'
                  return (
                    <div key={`${chk.name}-${idx}`} className="health-issue-row">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: chk.detail ? 3 : 0 }}>
                          <span
                            className="health-sev-badge mono"
                            style={
                              chk.pass
                                ? {
                                    background: 'rgba(70, 217, 151, 0.16)',
                                    color: '#46d997',
                                    borderColor: 'rgba(70, 217, 151, 0.42)'
                                  }
                                : severityBadgeStyle(sev)
                            }
                          >
                            {chk.pass ? 'PASS' : (chk.severity || 'FAIL').toUpperCase()}
                          </span>
                          <span style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--text)' }}>{chk.name}</span>
                        </div>
                        {chk.detail && (
                          <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.4 }}>{chk.detail}</div>
                        )}
                      </div>
                      <StudioIcon
                        name={chk.pass ? 'shield' : 'alert'}
                        size={13}
                        style={{ color: chk.pass ? '#46d997' : sev === 'warning' ? '#f2c14e' : '#ff6b5b' }}
                      />
                    </div>
                  )
                })}

                {dsErrorsList.map((msg, idx) => (
                  <div key={`ds-err-${idx}`} className="health-issue-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <span className="health-sev-badge mono" style={severityBadgeStyle('error')}>
                          ERROR
                        </span>
                        <span className="mono" style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                          STUDIO_PREFLIGHT
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text)', lineHeight: 1.4 }}>{msg}</div>
                    </div>
                  </div>
                ))}

                {dsWarningsList.map((msg, idx) => (
                  <div key={`ds-warn-${idx}`} className="health-issue-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <span className="health-sev-badge mono" style={severityBadgeStyle('warning')}>
                          WARN
                        </span>
                        <span className="mono" style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                          STUDIO_PREFLIGHT
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text)', lineHeight: 1.4 }}>{msg}</div>
                    </div>
                  </div>
                ))}

                {dsChecks.length === 0 && dsErrorsList.length === 0 && dsWarningsList.length === 0 && (
                  <div style={{ textAlign: 'center', color: '#46d997', padding: '18px 10px', fontSize: 11.5 }}>
                    {zh ? '制片分镜发射前 5 维巡检全部通过。' : 'All 5 Studio preflight checks passed.'}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {statusMsg && (
        <div className="mono" style={{ fontSize: 11, color: '#46d997' }}>
          {statusMsg}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        {!embedded && (
          <button className="pill-btn" onClick={safeClose} disabled={fixing}>
            {tr.close}
          </button>
        )}
        <button
          className="pill-btn prominent"
          disabled={fixing || loading || fixableCount === 0}
          onClick={() => void handleAutoFix(undefined)}
        >
          {fixing ? ex.healthFixing : `${ex.healthFixAll} (${fixableCount})`}
        </button>
      </div>
    </>
  )

  if (embedded) {
    return (
      <div
        className="embedded-stage-page health-embedded"
        data-testid="health-check-modal"
        role="region"
        aria-label={unifiedTitle}
      >
        {content}
      </div>
    )
  }

  return (
    <div
      className="modal-backdrop"
      data-shortcut-surface="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !fixing) safeClose()
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={unifiedTitle}
        data-testid="health-check-modal"
        className="modal-sheet health-sheet"
      >
        {content}
      </div>
    </div>
  )
}
