// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { useDialogA11y } from '../../hooks/useDialogA11y'

export interface ModalShellProps {
  open?: boolean
  onClose: () => void
  busy?: boolean
  focusContainer?: boolean
  ariaLabel: string
  'data-testid'?: string
  backdropClassName?: string
  sheetClassName?: string
  sheetStyle?: React.CSSProperties
  sheetShortcutSurface?: boolean
  closeOnBackdropClick?: boolean
  children: React.ReactNode
}

export const ModalShell: React.FC<ModalShellProps> = ({
  open = true,
  onClose,
  busy = false,
  focusContainer,
  ariaLabel,
  'data-testid': dataTestId,
  backdropClassName,
  sheetClassName = 'modal-sheet',
  sheetStyle,
  sheetShortcutSurface = false,
  closeOnBackdropClick = true,
  children
}) => {
  const dialogRef = useDialogA11y(open, onClose, { busy, focusContainer })

  if (!open) return null

  return (
    <div
      className={backdropClassName ? `modal-backdrop ${backdropClassName}` : 'modal-backdrop'}
      data-shortcut-surface="modal"
      onClick={(e) => {
        if (closeOnBackdropClick && !busy && e.target === e.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        data-testid={dataTestId}
        data-shortcut-surface={sheetShortcutSurface ? 'modal' : undefined}
        className={sheetClassName}
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
