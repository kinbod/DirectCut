// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { useEffect } from 'react'

export type StudioStageId = 'start' | 'assets' | 'compose' | 'produce' | 'edit' | 'deliver'

const STAGE_BY_DIGIT: Record<string, StudioStageId> = {
  '1': 'start',
  '2': 'assets',
  '3': 'compose',
  '4': 'produce',
  '5': 'edit',
  '6': 'deliver'
}

export interface StudioShortcutHandlers {
  /** Whether Studio production single-key shortcuts (R / Shift+R / ArrowLeft / ArrowRight / [ / ]) are active */
  enabled?: boolean
  onSelectStage?: (stage: StudioStageId) => void
  onToggleCommandPalette?: () => void
  onRenderCurrentShot: () => void
  onBatchDraft: () => void
  onPrevShot: () => void
  onNextShot: () => void
  onPrevTake: () => void
  onNextTake: () => void
  onUndo?: () => void
  onRedo?: () => void
  onSave?: () => void
  onEscape?: () => boolean
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  if ((el as HTMLElement).isContentEditable) return true
  return false
}

export function useStudioShortcuts(handlers: StudioShortcutHandlers): void {
  useEffect(() => {
    if (handlers.enabled === false) return

    const onKeyDown = (e: KeyboardEvent) => {
      const keyLower = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey

      if (e.key === 'Escape') {
        if (handlers.onEscape && handlers.onEscape()) {
          e.preventDefault()
        }
        return
      }

      if (mod && keyLower === 'k' && handlers.onToggleCommandPalette) {
        e.preventDefault()
        handlers.onToggleCommandPalette()
        return
      }

      if (mod && !e.shiftKey && !e.altKey && STAGE_BY_DIGIT[e.key] && handlers.onSelectStage) {
        if (!isEditableElement(document.activeElement)) {
          e.preventDefault()
          handlers.onSelectStage(STAGE_BY_DIGIT[e.key])
        }
        return
      }

      if (mod && keyLower === 'z' && !e.shiftKey && handlers.onUndo) {
        if (!isEditableElement(document.activeElement)) {
          e.preventDefault()
          handlers.onUndo()
        }
        return
      }

      if (mod && (keyLower === 'y' || (e.shiftKey && keyLower === 'z')) && handlers.onRedo) {
        if (!isEditableElement(document.activeElement)) {
          e.preventDefault()
          handlers.onRedo()
        }
        return
      }

      if (mod && keyLower === 's' && handlers.onSave) {
        e.preventDefault()
        handlers.onSave()
        return
      }

      // Single-key shortcuts are disabled while typing inside form inputs
      if (isEditableElement(document.activeElement) || mod || e.altKey) {
        return
      }

      if (keyLower === 'r') {
        e.preventDefault()
        if (e.shiftKey) {
          handlers.onBatchDraft()
        } else {
          handlers.onRenderCurrentShot()
        }
        return
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handlers.onPrevShot()
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        handlers.onNextShot()
        return
      }
      if (e.key === '[') {
        e.preventDefault()
        handlers.onPrevTake()
        return
      }
      if (e.key === ']') {
        e.preventDefault()
        handlers.onNextTake()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handlers])
}
