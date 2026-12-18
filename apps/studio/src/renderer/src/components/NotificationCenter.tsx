// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'

export interface StudioNotificationItem {
  id: string
  msg: string
  err: boolean
  timestamp: string
}

interface NotificationCenterProps {
  activeToast: StudioNotificationItem | null
  history: StudioNotificationItem[]
  panelOpen: boolean
  onDismissToast: () => void
  onClosePanel: () => void
  onClearHistory: () => void
  onOpenPanel: () => void
  onCopyText: (text: string) => void
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  activeToast,
  history,
  panelOpen,
  onDismissToast,
  onClosePanel,
  onClearHistory,
  onOpenPanel,
  onCopyText
}) => {
  return (
    <>
      {activeToast && (
        <div
          className={`shell-toast ${activeToast.err ? 'err' : ''}`}
          data-testid="studio-toast"
          role={activeToast.err ? 'alert' : 'status'}
        >
          <span className="shell-toast-dot">{activeToast.err ? '⚠' : '✓'}</span>
          <span className="shell-toast-msg">{activeToast.msg}</span>
          {activeToast.err && (
            <button
              type="button"
              className="btn btn-xs"
              onClick={onOpenPanel}
              title="查看完整通知与错误历史"
            >
              历史
            </button>
          )}
          <button
            type="button"
            className="shell-toast-close"
            onClick={onDismissToast}
            aria-label="关闭通知"
          >
            ✕
          </button>
        </div>
      )}

      {panelOpen && (
        <div
          className="notification-panel"
          data-testid="notification-panel"
          role="dialog"
          aria-label="通知中心"
        >
          <div className="panel-header">
            <span className="panel-title">🔔 通知与操作历史 ({history.length})</span>
            <div style={{ display: 'flex', gap: 6 }}>
              {history.length > 0 && (
                <button type="button" className="btn btn-xs" onClick={onClearHistory}>
                  清空
                </button>
              )}
              <button type="button" className="btn btn-xs" onClick={onClosePanel}>
                关闭
              </button>
            </div>
          </div>
          <div className="notification-list">
            {history.length === 0 ? (
              <div className="notification-empty">暂无通知记录</div>
            ) : (
              history.map((item) => (
                <div key={item.id} className={`notification-item ${item.err ? 'err' : ''}`}>
                  <div className="notification-item-head">
                    <span>{item.err ? '⚠ 异常' : '✓ 完成'}</span>
                    <span>{item.timestamp}</span>
                  </div>
                  <div className="notification-item-msg">{item.msg}</div>
                  {item.err && (
                    <button
                      type="button"
                      className="btn btn-xs"
                      style={{ alignSelf: 'flex-start', marginTop: 4 }}
                      onClick={() => onCopyText(item.msg)}
                    >
                      复制错误信息
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  )
}
