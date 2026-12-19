// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { ModalShell } from './ModalShell'

export interface ConfirmDialogAction {
  key: string
  label: string
  variant?: 'default' | 'danger' | 'prominent'
  autoFocus?: boolean
  disabled?: boolean
  testId?: string
  onClick: () => void
}

export interface ConfirmDialogProps {
  open: boolean
  title: string
  ariaLabel?: string
  body: React.ReactNode
  highlightName?: React.ReactNode
  actions: ConfirmDialogAction[]
  onCancel: () => void
  busy?: boolean
  'data-testid'?: string
  sheetClassName?: string
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  ariaLabel,
  body,
  highlightName,
  actions,
  onCancel,
  busy = false,
  'data-testid': dataTestId,
  sheetClassName = 'modal-sheet unsaved-confirm-modal'
}) => {
  return (
    <ModalShell
      open={open}
      onClose={onCancel}
      busy={busy}
      ariaLabel={ariaLabel ?? title}
      data-testid={dataTestId}
      sheetClassName={sheetClassName}
    >
      <div className="unsaved-confirm-title">{title}</div>
      <div className="unsaved-confirm-body">
        {body}
        {highlightName != null && <div className="unsaved-confirm-name mono">{highlightName}</div>}
      </div>
      <div className="unsaved-confirm-actions">
        {actions.map((action) => {
          const variantClass =
            action.variant === 'danger'
              ? ' danger'
              : action.variant === 'prominent'
                ? ' prominent'
                : ''
          return (
            <button
              key={action.key}
              type="button"
              autoFocus={action.autoFocus}
              disabled={action.disabled || busy}
              data-testid={action.testId}
              className={`pill-btn${variantClass}`}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          )
        })}
      </div>
    </ModalShell>
  )
}
