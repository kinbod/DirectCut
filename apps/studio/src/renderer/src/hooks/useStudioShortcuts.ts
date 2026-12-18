// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { useEffect } from 'react'
import { STAGE_DEFS, type StudioStage } from '../shell/stages'

interface StudioShortcutHandlers {
  onSelectStage: (stage: StudioStage) => void
  onToggleCommandPalette: () => void
  onRenderCurrentShot: () => void
  onBatchDraft: () => void
  onPrevShot: () => void
  onNextShot: () => void
  onPrevTake: () => void
  onNextTake: () => void
  onUndo: () => void
  onRedo: () => void
  onSave: () => void
  onEscape: () => boolean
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
    const onKeyDown = (e: KeyboardEvent) => {
      const keyLower = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey

      if (e.key === 'Escape') {
        if (handlers.onEscape()) {
          e.preventDefault()
        }
        return
      }

      if (mod && keyLower === 'k') {
        e.preventDefault()
        handlers.onToggleCommandPalette()
        return
      }

      if (mod && keyLower === 'z' && !e.shiftKey) {
        if (!isEditableElement(document.activeElement)) {
          e.preventDefault()
          handlers.onUndo()
        }
        return
      }

      if (mod && (keyLower === 'y' || (e.shiftKey && keyLower === 'z'))) {
        if (!isEditableElement(document.activeElement)) {
          e.preventDefault()
          handlers.onRedo()
        }
        return
      }

      if (mod && keyLower === 's') {
        e.preventDefault()
        handlers.onSave()
        return
      }

      // Single-key / non-ctrl shortcuts disabled while typing inside form inputs
      if (isEditableElement(document.activeElement) || mod || e.altKey) {
        return
      }

      const stageMatch = STAGE_DEFS.find((s) => s.shortcut === e.key)
      if (stageMatch) {
        e.preventDefault()
        handlers.onSelectStage(stageMatch.id)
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
