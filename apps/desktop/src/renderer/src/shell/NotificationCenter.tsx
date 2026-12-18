// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useRef } from 'react'
import { StudioIcon } from '../components/Icons'
import type { AppLanguage } from '../i18n'

export type NotificationLevel = 'info' | 'warn' | 'error'

export interface ShellNotificationItem {
  id: string
  message: string
  level: NotificationLevel
  timestamp: string
}

export interface NotificationCenterProps {
  language: AppLanguage
  activeToast: ShellNotificationItem | null
  history: ShellNotificationItem[]
  panelOpen: boolean
  onDismissToast: () => void
  onClosePanel: () => void
  onClearHistory: () => void
  onCopyText: (text: string) => void
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  language,
  activeToast,
  history,
  panelOpen,
  onDismissToast,
  onClosePanel,
  onClearHistory,
  onCopyText
}) => {
  const zh = language === 'zh-CN'
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!panelOpen) return
    const onMouseDown = (e: MouseEvent): void => {
      const target = e.target as HTMLElement | null
      if (!target) return
      if (panelRef.current?.contains(target)) return
      if (target.closest('[data-testid="statusbar-notifications"]')) return
      onClosePanel()
    }
    window.addEventListener('mousedown', onMouseDown)
    return () => window.removeEventListener('mousedown', onMouseDown)
  }, [panelOpen, onClosePanel])

  return (
    <>
      {activeToast && (
        <div
          className={`dc-shell-toast level-${activeToast.level}`}
          role="status"
          aria-live="polite"
          data-testid="shell-toast"
        >
          <span className="dc-shell-toast-icon" aria-hidden="true">
            <StudioIcon
              name={activeToast.level === 'info' ? 'spark' : 'alert'}
              size={12}
            />
          </span>
          <span className="dc-shell-toast-msg" title={activeToast.message}>
            {activeToast.message}
          </span>
          <button
            type="button"
            className="dc-shell-toast-close"
            onClick={onDismissToast}
            aria-label={zh ? '关闭提示' : 'Dismiss'}
          >
            ×
          </button>
        </div>
      )}

      {panelOpen && (
        <div
          ref={panelRef}
          className="dc-popover dc-notif-panel"
          role="region"
          aria-label={zh ? '通知中心' : 'Notifications'}
          data-testid="notification-center-panel"
        >
          <div className="dc-popover-head">
            <span className="dc-popover-title">
              <StudioIcon name="bell" size={13} />
              <span>{zh ? '通知记录' : 'Notifications'}</span>
              <span className="dc-popover-count mono">{history.length}</span>
            </span>
            <div className="dc-popover-head-actions">
              {history.length > 0 && (
                <button type="button" className="tool-btn" onClick={onClearHistory}>
                  {zh ? '清空' : 'Clear'}
                </button>
              )}
              <button type="button" className="tool-btn" onClick={onClosePanel}>
                ×
              </button>
            </div>
          </div>

          <div className="dc-popover-body">
            {history.length === 0 ? (
              <div className="dc-popover-empty">
                {zh ? '暂无系统通知' : 'No notifications yet'}
              </div>
            ) : (
              history.map((item) => (
                <div key={item.id} className={`dc-notif-item level-${item.level}`}>
                  <div className="dc-notif-item-head">
                    <span className="dc-notif-level mono">
                      {item.level === 'error'
                        ? zh ? '错误' : 'ERROR'
                        : item.level === 'warn'
                          ? zh ? '警告' : 'WARN'
                          : zh ? '消息' : 'INFO'}
                    </span>
                    <div className="dc-notif-item-tools">
                      <span className="mono">{item.timestamp}</span>
                      <button
                        type="button"
                        className="dc-inline-link"
                        onClick={() => onCopyText(item.message)}
                        title={zh ? '复制内容' : 'Copy'}
                      >
                        {zh ? '复制' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  <div className="dc-notif-item-msg">{item.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  )
}
