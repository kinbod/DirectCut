// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type { DownloadConfirmationReason, LicenseSpec } from '../../../shared/telaEngineTypes'
import type {
  AgentConfirmationResponseResult,
  AgentDownloadConfirmationRequest
} from '../../../shared/telaIpcTypes'
import { useDialogA11y } from '../hooks/useDialogA11y'
import type { AppLanguage } from '../i18n'
import { StudioIcon } from './Icons'

export interface AgentDownloadConfirmModalProps {
  language: AppLanguage
  onToast?: (msg: string, ms?: number) => void
  onResolved?: (res: AgentConfirmationResponseResult) => void
}

function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const gib = 1024 * 1024 * 1024
  const mib = 1024 * 1024
  if (bytes >= gib) return `${(bytes / gib).toFixed(2)} GB`
  if (bytes >= mib) return `${(bytes / mib).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${Math.round(bytes)} B`
}

function formatReasonLabel(reason: DownloadConfirmationReason, isZh: boolean): string {
  if (reason === 'LICENSE_ACCEPTANCE_REQUIRED') {
    return isZh ? '需要您本人确认上游许可' : 'Upstream License Acceptance Required'
  }
  return isZh ? '超过 Agent 自动下载体积阈值' : 'Exceeds Agent Download Size Threshold'
}

export const AgentDownloadConfirmModal: React.FC<AgentDownloadConfirmModalProps> = ({
  language,
  onToast,
  onResolved
}) => {
  const isZh = language === 'zh-CN'
  const [queue, setQueue] = useState<AgentDownloadConfirmationRequest[]>([])
  const [checkedLicenses, setCheckedLicenses] = useState<Record<string, boolean>>({})
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // 严格只订阅主进程推送事件，挂载时绝不主动探测 Tela 状态
  useEffect(() => {
    const telaApi = window.directCut?.tela
    if (!telaApi || typeof telaApi.onConfirmationRequired !== 'function') return
    const unsub = telaApi.onConfirmationRequired((req) => {
      if (!req || !req.confirmationId) return
      setQueue((prev) => {
        const idx = prev.findIndex((item) => item.confirmationId === req.confirmationId)
        if (idx >= 0) {
          const next = [...prev]
          next[idx] = req
          return next
        }
        return [...prev, req]
      })
    })
    return () => {
      try {
        unsub?.()
      } catch {
        // ignore unsubscribe errors
      }
    }
  }, [])

  const current = queue[0] ?? null
  const pendingLicenses: LicenseSpec[] = useMemo(
    () => current?.authorization?.pendingLicenses ?? [],
    [current]
  )

  useEffect(() => {
    setCheckedLicenses({})
    setErrorMsg('')
  }, [current?.confirmationId, pendingLicenses.length])

  const allLicensesChecked = useMemo(() => {
    if (pendingLicenses.length === 0) return true
    return pendingLicenses.every((lic) => Boolean(checkedLicenses[lic.id]))
  }, [pendingLicenses, checkedLicenses])

  const handleToggleLicense = useCallback((licenseId: string) => {
    setCheckedLicenses((prev) => ({ ...prev, [licenseId]: !prev[licenseId] }))
  }, [])

  const handleCheckAll = useCallback(() => {
    const next: Record<string, boolean> = {}
    for (const lic of pendingLicenses) {
      next[lic.id] = true
    }
    setCheckedLicenses(next)
  }, [pendingLicenses])

  const handleRespond = useCallback(
    async (approved: boolean) => {
      if (!current || submitting) return
      const telaApi = window.directCut?.tela
      if (!telaApi || typeof telaApi.respondAgentConfirmation !== 'function') {
        setErrorMsg(isZh ? '当前环境未连接 Tela 桌面桥接服务' : 'Tela desktop bridge is unavailable')
        return
      }
      if (approved && !allLicensesChecked) {
        setErrorMsg(
          isZh
            ? '请先阅读并勾选全部待确认的上游许可证'
            : 'Please review and check all pending upstream licenses first'
        )
        return
      }

      setSubmitting(true)
      setErrorMsg('')
      try {
        const acceptedIds = approved ? pendingLicenses.map((lic) => lic.id) : []
        const res = await telaApi.respondAgentConfirmation(current.confirmationId, approved, acceptedIds)

        if (approved && res.needsUserConfirmation && res.authorization) {
          setQueue((prev) => {
            if (prev.length === 0) return prev
            const updated: AgentDownloadConfirmationRequest = {
              ...prev[0],
              authorization: res.authorization!
            }
            return [updated, ...prev.slice(1)]
          })
          setErrorMsg(
            res.authorization.reason ||
              (isZh ? '仍有新的许可条款需要确认' : 'Additional license confirmation is required')
          )
          return
        }

        if (!res.ok && res.error) {
          setErrorMsg(res.error)
          onToast?.(res.error, 3500)
          onResolved?.(res)
          setQueue((prev) => prev.filter((item) => item.confirmationId !== current.confirmationId))
          return
        }

        setQueue((prev) => prev.filter((item) => item.confirmationId !== current.confirmationId))
        onResolved?.(res)
        if (approved) {
          onToast?.(
            current.action === 'install_tela'
              ? isZh
                ? '已批准安装 Tela 引擎，任务已启动'
                : 'Approved Tela engine installation'
              : isZh
                ? '已批准模型下载并加入后台队列'
                : 'Approved model download; queued in background',
            2800
          )
        } else {
          onToast?.(
            isZh ? '已拒绝本次 Agent 下载请求' : 'Rejected Agent download request',
            2200
          )
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        setErrorMsg(msg)
        onToast?.(msg, 3500)
      } finally {
        setSubmitting(false)
      }
    },
    [allLicensesChecked, current, isZh, onResolved, onToast, pendingLicenses, submitting]
  )

  const dialogRef = useDialogA11y(
    Boolean(current),
    () => {
      if (!submitting) void handleRespond(false)
    },
    { busy: submitting }
  )

  if (!current) return null

  const auth = current.authorization
  const actionLabel =
    current.action === 'install_tela'
      ? isZh
        ? '安装 Tela 外挂引擎'
        : 'Install Tela Engine'
      : isZh
        ? '下载 AI 模型权重'
        : 'Download AI Model Weights'

  const targetSummaryParts: string[] = []
  if (current.action === 'install_tela') {
    if (current.version) targetSummaryParts.push(`v${current.version.replace(/^v/i, '')}`)
    if (current.cudaVariant) targetSummaryParts.push(`CUDA: ${current.cudaVariant}`)
    if (current.includeW4a4) targetSummaryParts.push('W4A4 DLL')
  } else {
    if (current.preset) {
      targetSummaryParts.push(isZh ? `配置档位: ${current.preset}` : `Preset: ${current.preset}`)
    }
    if (Array.isArray(current.packIds) && current.packIds.length > 0) {
      targetSummaryParts.push(
        isZh ? `模型包: ${current.packIds.join(', ')}` : `Packs: ${current.packIds.join(', ')}`
      )
    }
    if (current.quantVariant) {
      targetSummaryParts.push(isZh ? `量化变体: ${current.quantVariant}` : `Quant: ${current.quantVariant}`)
    }
  }

  const totalGbText =
    Number.isFinite(auth.totalGb) && auth.totalGb > 0
      ? `${auth.totalGb.toFixed(2)} GB`
      : formatBytesHuman(auth.totalBytes)

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={isZh ? 'Agent 下载授权确认' : 'Agent Download Authorization'}
        data-testid="agent-download-confirm-modal"
        className="modal-sheet"
        style={{
          width: 'min(620px, calc(100vw - 32px))',
          maxHeight: 'calc(100vh - 36px)',
          overflowY: 'auto',
          outline: 'none'
        }}
      >
        {/* 顶栏 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 9,
                background: 'var(--amber-soft, var(--accent-soft))',
                border: '1px solid var(--amber)',
                color: 'var(--amber)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <StudioIcon name="shield" size={17} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>
                  {isZh ? 'Agent 下载安全确认' : 'Agent Download Confirmation'}
                </span>
                {queue.length > 1 && (
                  <span
                    className="mono"
                    style={{
                      fontSize: 10.5,
                      padding: '1px 7px',
                      borderRadius: 999,
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--stroke)'
                    }}
                  >
                    1 / {queue.length}
                  </span>
                )}
              </div>
              <div className="settings-hint" style={{ marginTop: 2 }}>
                {isZh
                  ? '外部智能体通过 MCP 发起下载任务，需经您本人核验体积与上游许可后方可执行。'
                  : 'An external AI agent requested a download via MCP. Review size and upstream licenses before proceeding.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="tool-btn"
            disabled={submitting}
            onClick={() => void handleRespond(false)}
            aria-label={isZh ? '拒绝并关闭' : 'Reject and close'}
            style={{ padding: '0 8px', height: 26, flexShrink: 0 }}
          >
            {isZh ? '关闭' : 'Close'}
          </button>
        </div>

        {/* 请求概览 */}
        <div className="settings-section" style={{ gap: 10 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <StudioIcon name={current.action === 'install_tela' ? 'rocket' : 'package'} size={14} />
              <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>{actionLabel}</span>
            </div>
            <span
              className="mono"
              style={{ fontSize: 10.5, color: 'var(--text-faint)' }}
              title={current.confirmationId}
            >
              ID: {current.confirmationId.slice(0, 12)}
            </span>
          </div>

          {targetSummaryParts.length > 0 && (
            <div
              className="mono"
              style={{
                fontSize: 11,
                color: 'var(--text-dim)',
                padding: '6px 9px',
                borderRadius: 6,
                background: 'var(--field)',
                border: '1px solid var(--stroke)',
                wordBreak: 'break-all'
              }}
            >
              {targetSummaryParts.join(' · ')}
            </div>
          )}

          {/* 体积与阈值指标 */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 8
            }}
          >
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 7,
                background: 'var(--field)',
                border: '1px solid var(--stroke)'
              }}
            >
              <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                {isZh ? '待下载文件数' : 'Files to Download'}
              </div>
              <div className="mono" style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', marginTop: 2 }}>
                {auth.filesToDownloadCount}
              </div>
            </div>

            <div
              style={{
                padding: '8px 10px',
                borderRadius: 7,
                background: 'var(--field)',
                border: '1px solid var(--stroke)'
              }}
            >
              <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                {isZh ? '预计总下载大小' : 'Total Download Size'}
              </div>
              <div
                className="mono"
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: auth.totalGb > auth.thresholdGb ? 'var(--amber)' : 'var(--text)',
                  marginTop: 2
                }}
              >
                {totalGbText}
              </div>
            </div>

            <div
              style={{
                padding: '8px 10px',
                borderRadius: 7,
                background: 'var(--field)',
                border: '1px solid var(--stroke)'
              }}
            >
              <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                {isZh ? '当前确认阈值' : 'Confirm Threshold'}
              </div>
              <div className="mono" style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', marginTop: 2 }}>
                {auth.thresholdGb} GB
              </div>
            </div>
          </div>

          {/* 触发原因 */}
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 7,
              background: 'var(--raised)',
              border: '1px solid var(--stroke)',
              display: 'flex',
              flexDirection: 'column',
              gap: 5
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <StudioIcon name="alert" size={13} style={{ color: 'var(--amber)' }} />
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text)' }}>
                {isZh ? '触发确认原因' : 'Why Confirmation Is Required'}
              </span>
              {(auth.reasons ?? []).map((reasonCode) => (
                <span
                  key={reasonCode}
                  style={{
                    fontSize: 10.5,
                    padding: '1px 7px',
                    borderRadius: 999,
                    background: 'var(--accent-soft)',
                    color: 'var(--text)',
                    border: '1px solid var(--stroke)'
                  }}
                >
                  {formatReasonLabel(reasonCode, isZh)}
                </span>
              ))}
            </div>
            {auth.reason && (
              <div className="settings-hint" style={{ color: 'var(--text-dim)' }}>
                {auth.reason}
              </div>
            )}
            {Array.isArray(auth.localImportOnlyPacks) && auth.localImportOnlyPacks.length > 0 && (
              <div className="settings-hint" style={{ color: 'var(--amber)' }}>
                {isZh
                  ? `提示：以下模型包仅支持本地导入，不会自动下载：${auth.localImportOnlyPacks.join(', ')}`
                  : `Note: Local-import-only packs will be skipped: ${auth.localImportOnlyPacks.join(', ')}`}
              </div>
            )}
          </div>
        </div>

        {/* 待确认许可证列表 */}
        {pendingLicenses.length > 0 ? (
          <div className="settings-section" style={{ gap: 8 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8
              }}
            >
              <div className="section-label" style={{ margin: 0 }}>
                {isZh
                  ? `待确认上游许可证 (${pendingLicenses.length})`
                  : `Pending Upstream Licenses (${pendingLicenses.length})`}
              </div>
              {pendingLicenses.length > 1 && (
                <button
                  type="button"
                  className="tool-btn"
                  disabled={submitting}
                  onClick={handleCheckAll}
                  style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
                >
                  {isZh ? '全部勾选' : 'Check All'}
                </button>
              )}
            </div>

            <div className="settings-hint">
              {isZh
                ? 'DirectCut 仅从上游官方源直连下载至本机，不代为接受任何第三方许可协议。请逐项确认：'
                : 'DirectCut downloads directly from upstream sources and never accepts licenses on your behalf. Confirm each item:'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {pendingLicenses.map((lic) => {
                const checked = Boolean(checkedLicenses[lic.id])
                return (
                  <label
                    key={lic.id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 9,
                      padding: '9px 11px',
                      borderRadius: 8,
                      background: 'var(--field)',
                      border: `1px solid ${checked ? 'var(--green)' : 'var(--stroke)'}`,
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      data-testid={`agent-confirm-license-${lic.id}`}
                      checked={checked}
                      disabled={submitting}
                      onChange={() => handleToggleLicense(lic.id)}
                      style={{ marginTop: 2, accentColor: 'var(--accent)', cursor: 'pointer' }}
                    />
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
                            {lic.name}
                          </span>
                          <span
                            className="mono"
                            style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: 'var(--raised)',
                              border: '1px solid var(--stroke)',
                              color: 'var(--text-dim)'
                            }}
                          >
                            {lic.id}
                          </span>
                        </div>
                        {lic.url && (
                          <a
                            href={lic.url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 11,
                              color: 'var(--accent)',
                              textDecoration: 'none'
                            }}
                          >
                            <span>{isZh ? '查看原文' : 'License Text'}</span>
                            <StudioIcon name="external" size={11} />
                          </a>
                        )}
                      </div>
                      {lic.repo && (
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                          {isZh ? '仓库：' : 'Repo: '}
                          {lic.repo}
                        </div>
                      )}
                      <div className="settings-hint" style={{ color: 'var(--text-dim)' }}>
                        {isZh ? lic.summaryZh : lic.summaryEn}
                      </div>
                    </div>
                  </label>
                )
              })}
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: 8,
              background: 'var(--panel)',
              border: '1px solid var(--stroke)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--text-dim)',
              fontSize: 11.5
            }}
          >
            <StudioIcon name="shield" size={14} style={{ color: 'var(--green)' }} />
            <span>
              {isZh
                ? '涉及的上游许可证均已接受；本次弹窗仅因下载总体积超过设定阈值而请求确认。'
                : 'All upstream licenses are already accepted; confirmation is required solely due to total download size.'}
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            style={{
              padding: '8px 11px',
              borderRadius: 7,
              background: 'var(--raised)',
              border: '1px solid var(--red)',
              color: 'var(--red)',
              fontSize: 11.5,
              display: 'flex',
              alignItems: 'center',
              gap: 7
            }}
          >
            <StudioIcon name="alert" size={14} />
            <span style={{ wordBreak: 'break-word' }}>{errorMsg}</span>
          </div>
        )}

        {/* 底部操作栏 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            paddingTop: 2
          }}
        >
          <span className="settings-hint">
            {pendingLicenses.length > 0 && !allLicensesChecked
              ? isZh
                ? '勾选全部待确认许可证后即可批准下载'
                : 'Check all pending licenses to enable approval'
              : isZh
                ? '批准后任务将在后台队列执行，不会阻塞当前剪辑'
                : 'Approved downloads run in the background queue without blocking editing'}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              data-testid="agent-confirm-reject"
              className="pill-btn"
              disabled={submitting}
              onClick={() => void handleRespond(false)}
            >
              {isZh ? '拒绝下载' : 'Reject'}
            </button>
            <button
              type="button"
              data-testid="agent-confirm-approve"
              className="pill-btn prominent"
              disabled={submitting || !allLicensesChecked}
              onClick={() => void handleRespond(true)}
            >
              <StudioIcon name="shield" size={12} />
              <span>
                {submitting
                  ? isZh
                    ? '正在处理...'
                    : 'Processing...'
                  : isZh
                    ? '批准下载'
                    : 'Approve Download'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
