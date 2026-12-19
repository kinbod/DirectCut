// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import type { LicenseSpec } from '../../../../shared/telaEngineTypes'
import { StudioIcon } from '../Icons'
import type { PendingLicenseConfirmState } from './telaSettingsHelpers'

export interface TelaInlineLicenseConfirmProps {
  isZh: boolean
  targetKind: PendingLicenseConfirmState['kind']
  pendingConfirm: PendingLicenseConfirmState | null
  confirmChecks: Record<string, boolean>
  confirmSubmitting: boolean
  onToggleCheck: (licenseId: string) => void
  onCheckAll: (licenseIds: string[]) => void
  onCancel: () => void
  onAccept: () => void
}

export const TelaInlineLicenseConfirm: React.FC<TelaInlineLicenseConfirmProps> = React.memo(({
  isZh,
  targetKind,
  pendingConfirm,
  confirmChecks,
  confirmSubmitting,
  onToggleCheck,
  onCheckAll,
  onCancel,
  onAccept
}) => {
  if (!pendingConfirm || pendingConfirm.kind !== targetKind) return null
  const pendingList: LicenseSpec[] = pendingConfirm.authorization.pendingLicenses ?? []
  const allChecked = pendingList.every((lic) => Boolean(confirmChecks[lic.id]))

  return (
    <div
      data-testid="tela-inline-license-confirm"
      className="settings-section"
      style={{
        borderColor: 'var(--amber)',
        background: 'var(--sheet)',
        gap: 9
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <StudioIcon name="shield" size={15} style={{ color: 'var(--amber)' }} />
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>
            {isZh ? '下载前请确认上游许可证' : 'Confirm Upstream Licenses Before Downloading'}
          </span>
        </div>
        {pendingList.length > 1 && (
          <button
            type="button"
            className="tool-btn"
            disabled={confirmSubmitting}
            onClick={() => onCheckAll(pendingList.map((l) => l.id))}
            style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
          >
            {isZh ? '全部勾选' : 'Check All'}
          </button>
        )}
      </div>

      <div className="settings-hint">
        {pendingConfirm.authorization.reason ||
          (isZh
            ? '以下第三方组件将从上游官方源直连下载至本机，请阅读并勾选同意其独立许可条款：'
            : 'These upstream components download directly from their official sources. Confirm each license below:')}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {pendingList.map((lic) => {
          const checked = Boolean(confirmChecks[lic.id])
          return (
            <label
              key={lic.id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 7,
                background: 'var(--field)',
                border: `1px solid ${checked ? 'var(--green)' : 'var(--stroke)'}`,
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={confirmSubmitting}
                onChange={() => onToggleCheck(lic.id)}
                style={{ marginTop: 2, accentColor: 'var(--accent)', cursor: 'pointer' }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text)' }}>
                    {lic.name}{' '}
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-faint)' }}>
                      [{lic.id}]
                    </span>
                  </span>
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
                      <span>{isZh ? '许可原文' : 'License Text'}</span>
                      <StudioIcon name="external" size={11} />
                    </a>
                  )}
                </div>
                {lic.repo && (
                  <div className="mono" style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 1 }}>
                    {lic.repo}
                  </div>
                )}
                <div className="settings-hint" style={{ marginTop: 2 }}>
                  {isZh ? lic.summaryZh : lic.summaryEn}
                </div>
              </div>
            </label>
          )
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
        <button
          type="button"
          className="pill-btn"
          disabled={confirmSubmitting}
          onClick={onCancel}
        >
          {isZh ? '取消' : 'Cancel'}
        </button>
        <button
          type="button"
          data-testid="tela-inline-license-accept-btn"
          className="pill-btn prominent"
          disabled={confirmSubmitting || !allChecked}
          onClick={onAccept}
        >
          <StudioIcon name="shield" size={12} />
          <span>
            {confirmSubmitting
              ? isZh
                ? '正在继续...'
                : 'Continuing...'
              : targetKind === 'install_version'
                ? isZh
                  ? '同意许可并继续安装'
                  : 'Accept & Install'
                : isZh
                  ? '同意许可并开始下载'
                  : 'Accept & Download'}
          </span>
        </button>
      </div>
    </div>
  )
})
TelaInlineLicenseConfirm.displayName = 'TelaInlineLicenseConfirm'
