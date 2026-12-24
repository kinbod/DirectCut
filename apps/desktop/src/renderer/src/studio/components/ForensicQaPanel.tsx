// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import { StudioIcon } from '../../components/Icons'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import type { ForensicAuditReport, ForensicRepairLoopResult } from '../../../../shared/forensicQaTypes'

export interface ForensicQaPanelProps {
  lang?: UILanguage
  defaultPath?: string
  onNotify?: (msg: string, err?: boolean) => void
}

export const ForensicQaPanel: React.FC<ForensicQaPanelProps> = ({
  lang,
  defaultPath = '',
  onNotify
}) => {
  const { t } = useStudioI18n(lang)
  const [targetPath, setTargetPath] = useState(defaultPath)
  const [targetScore, setTargetScore] = useState(95)
  const [busy, setBusy] = useState<'audit' | 'dryrun' | 'repair' | null>(null)
  const [report, setReport] = useState<ForensicAuditReport | null>(null)
  const [loopResult, setLoopResult] = useState<ForensicRepairLoopResult | null>(null)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    setTargetPath(defaultPath)
  }, [defaultPath])

  useEffect(() => {
    setReport(null)
    setLoopResult(null)
    setErrorMsg('')
  }, [targetPath, targetScore])

  const callTool = async <T,>(args: Record<string, unknown>): Promise<{ ok: boolean; data?: T; error?: string }> => {
    const dcFn = window.directCut?.callMcpTool
    if (dcFn) {
      const res = await dcFn('forensic_qa_repair', args)
      return {
        ok: Boolean(res?.ok),
        data: (res?.data as T | undefined),
        error: res?.error
      }
    }
    const dsFn = window.directStudio?.callTool
    if (dsFn) {
      return dsFn<T>('forensic_qa_repair', args)
    }
    return { ok: false, error: t('forensicBridgeUnavailable') }
  }

  const handleAudit = async () => {
    const p = targetPath.trim()
    if (!p) {
      setErrorMsg(t('forensicPathRequired'))
      onNotify?.(t('forensicPathRequired'), true)
      return
    }
    setBusy('audit')
    setErrorMsg('')
    try {
      const res = await callTool<ForensicAuditReport>({
        action: 'audit_media',
        path: p,
        target_score: targetScore
      })
      if (!res.ok || !res.data) {
        const msg = res.error || t('forensicAuditFail')
        setErrorMsg(msg)
        onNotify?.(msg, true)
        return
      }
      setReport(res.data)
      setLoopResult(null)
      onNotify?.(t('forensicAuditDone', { score: res.data.score }))
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      setErrorMsg(msg)
      onNotify?.(msg, true)
    } finally {
      setBusy(null)
    }
  }

  const handleLoop = async (dryRun: boolean) => {
    const p = targetPath.trim()
    if (!p) {
      setErrorMsg(t('forensicPathRequired'))
      onNotify?.(t('forensicPathRequired'), true)
      return
    }
    if (!dryRun && !loopResult?.dryRun) {
      const msg = t('forensicLiveRequiresPreview')
      setErrorMsg(msg)
      onNotify?.(msg, true)
      return
    }
    setBusy(dryRun ? 'dryrun' : 'repair')
    setErrorMsg('')
    try {
      const res = await callTool<ForensicRepairLoopResult>({
        action: 'auto_repair_loop',
        path: p,
        target_score: targetScore,
        max_rounds: 3,
        dry_run: dryRun
      })
      if (!res.ok || !res.data) {
        const msg = res.error || t('forensicRepairFail')
        setErrorMsg(msg)
        onNotify?.(msg, true)
        return
      }
      setLoopResult(res.data)
      onNotify?.(
        dryRun
          ? t('forensicDryRunDone', { count: res.data.rounds[0]?.executed.length ?? 0 })
          : t('forensicRepairDone', { before: res.data.initialScore, after: res.data.finalScore })
      )
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      setErrorMsg(msg)
      onNotify?.(msg, true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section
      className="forensic-qa-panel"
      data-testid="forensic-qa-panel"
      style={{
        marginTop: 12,
        padding: 12,
        borderRadius: 10,
        border: '1px solid var(--border)',
        background: 'var(--bg-elevated)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <StudioIcon name="shield" size={14} />
          <strong style={{ fontSize: 12.5 }}>{t('forensicPanelTitle')}</strong>
        </div>
        {report && (
          <span
            data-testid="forensic-score-badge"
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: 999,
              color: report.passed ? 'var(--green)' : 'var(--amber)',
              border: '1px solid var(--border)'
            }}
          >
            {report.score} / 100
          </span>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <input
          type="text"
          data-testid="forensic-path-input"
          className="music-input mono"
          style={{ flex: '1 1 220px', minWidth: 160 }}
          disabled={busy !== null}
          value={targetPath}
          placeholder={t('forensicPathPlaceholder')}
          onChange={(e) => setTargetPath(e.target.value)}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
          <span>{t('forensicTargetScoreLabel')}</span>
          <input
            type="number"
            data-testid="forensic-target-score-input"
            min={50}
            max={100}
            disabled={busy !== null}
            value={targetScore}
            onChange={(e) => setTargetScore(Math.max(50, Math.min(100, Number(e.target.value) || 95)))}
            style={{ width: 52, padding: '3px 5px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)' }}
          />
        </label>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        <button
          type="button"
          className="btn btn-xs"
          data-testid="forensic-audit-btn"
          disabled={busy !== null}
          onClick={() => void handleAudit()}
        >
          <StudioIcon name="search" size={11} />
          <span>{t('forensicAuditBtn')}</span>
        </button>
        <button
          type="button"
          className="btn btn-xs"
          data-testid="forensic-dryrun-btn"
          disabled={busy !== null}
          onClick={() => void handleLoop(true)}
        >
          <StudioIcon name="eye" size={11} />
          <span>{t('forensicDryRunBtn')}</span>
        </button>
        <button
          type="button"
          className="btn btn-xs"
          data-testid="forensic-repair-btn"
          disabled={busy !== null || !loopResult?.dryRun}
          title={t('forensicLiveRequiresPreview')}
          onClick={() => void handleLoop(false)}
        >
          <StudioIcon name="spark" size={11} />
          <span>{t('forensicRepairBtn')}</span>
        </button>
      </div>

      {errorMsg && (
        <div style={{ fontSize: 11, color: 'var(--red)' }}>{errorMsg}</div>
      )}

      {report ? (
        <div
          data-testid="forensic-dimensions-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: 6
          }}
        >
          {report.dimensions.map((d) => (
            <div
              key={d.dimension}
              style={{
                padding: 7,
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--bg-base)',
                display: 'flex',
                flexDirection: 'column',
                gap: 2
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 600 }}>
                <span>{d.label}</span>
                <span style={{ color: d.passed ? 'var(--green)' : 'var(--amber)' }}>{d.score}</span>
              </div>
              <span className="mono" style={{ fontSize: 10, color: 'var(--text-faint)' }}>{d.summary}</span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: 11, color: 'var(--text-faint)' }} data-testid="forensic-empty-hint">
          {t('forensicEmptyHint')}
        </div>
      )}

      {report && report.prescriptions.length > 0 && (
        <div data-testid="forensic-prescriptions-list" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-dim)' }}>{t('forensicRxTitle')}</div>
          {report.prescriptions.map((rx) => (
            <div
              key={rx.id}
              style={{
                fontSize: 10.5,
                padding: '5px 8px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                gap: 8
              }}
            >
              <span className="mono" style={{ fontWeight: 600 }}>{rx.code}</span>
              <span style={{ flex: 1, color: 'var(--text-dim)' }}>{rx.reason}</span>
              <span className="mono" style={{ color: 'var(--text-faint)' }}>{rx.toolName}</span>
            </div>
          ))}
        </div>
      )}

      {loopResult && (
        <div
          data-testid="forensic-loop-summary"
          data-dry-run={loopResult.dryRun}
          data-planned-count={loopResult.rounds[0]?.executed.length ?? 0}
          className="forensic-loop-summary"
          style={{ color: loopResult.converged ? 'var(--green)' : 'var(--text-dim)' }}
        >
          <div>
            {loopResult.dryRun
              ? t('forensicDryRunDone', { count: loopResult.rounds[0]?.executed.length ?? 0 })
              : t('forensicRepairDone', { before: loopResult.initialScore, after: loopResult.finalScore })}
          </div>
          <div className="forensic-score-compare" data-testid="forensic-score-compare">
            <span>{t('forensicScoreBefore')}: {loopResult.initialScore}</span>
            <span aria-hidden="true">→</span>
            <span>{t('forensicScoreAfter')}: {loopResult.finalScore}</span>
          </div>
          <div className="forensic-loop-note">
            {loopResult.dryRun ? t('forensicDryRunScoreNote') : t('forensicLiveResultNote')}
          </div>
          {(loopResult.rounds[0]?.executed.length ?? 0) > 0 && (
            <div className="forensic-action-list" data-testid="forensic-preview-list">
              {loopResult.rounds[0]?.executed.map((action, index) => (
                <div className="forensic-action-row" data-testid="forensic-preview-item" key={`${action.prescriptionId}-${index}`} title={action.reason || action.code}>
                  <span className="mono">{action.code}</span>
                  <span className="mono">{action.toolName}</span>
                  <span>
                    {loopResult.dryRun
                      ? t('forensicPreviewOnly')
                      : action.ok
                        ? t('forensicExecuted')
                        : t('forensicSkipped')}
                  </span>
                </div>
              ))}
            </div>
          )}
          {!loopResult.dryRun && loopResult.remainingPrescriptions.length > 0 && (
            <div className="forensic-loop-note">{t('forensicRemainingItems', { count: loopResult.remainingPrescriptions.length })}</div>
          )}
        </div>
      )}
    </section>
  )
}
