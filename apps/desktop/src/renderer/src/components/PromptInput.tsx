// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AppLanguage } from '../i18n'
import { useStudioI18n } from '../i18nStudio'
import { ContextMenu } from './ContextMenu'
import { replacePromptSelection } from './promptInputModel'
import './PromptInput.css'

type PromptElement = HTMLInputElement | HTMLTextAreaElement
type Selection = { start: number; end: number }

interface PromptController {
  value: string
  onChange: (next: string) => void
  disabled?: boolean
}

function usePromptController({ value, onChange, disabled }: PromptController) {
  const inputRef = useRef<PromptElement | null>(null)
  const selectionRef = useRef<Selection>({ start: value.length, end: value.length })
  const contextPointerRef = useRef(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [readFailed, setReadFailed] = useState(false)

  const rememberSelection = useCallback(() => {
    const input = inputRef.current
    const start = input?.selectionStart ?? value.length
    selectionRef.current = { start, end: input?.selectionEnd ?? start }
  }, [value.length])

  const rememberContextSelection = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 2) return
    rememberSelection()
    contextPointerRef.current = true
  }, [rememberSelection])

  const rememberSelectionChange = useCallback(() => {
    if (!contextPointerRef.current) rememberSelection()
  }, [rememberSelection])

  const focusAt = useCallback((position: number) => {
    window.requestAnimationFrame(() => {
      const input = inputRef.current
      if (!input) return
      input.focus()
      input.setSelectionRange(position, position)
    })
  }, [])

  const openMenu = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (disabled) return
    event.preventDefault()
    event.stopPropagation()
    if (!contextPointerRef.current) rememberSelection()
    contextPointerRef.current = false
    setReadFailed(false)
    setMenu({ x: event.clientX, y: event.clientY })
  }, [disabled, rememberSelection])

  const clear = useCallback(() => {
    onChange('')
    setMenu(null)
    focusAt(0)
  }, [focusAt, onChange])

  const paste = useCallback(async () => {
    try {
      const text = window.directStudio?.readText
        ? await window.directStudio.readText()
        : await navigator.clipboard.readText()
      const next = replacePromptSelection(value, selectionRef.current, text)
      onChange(next.value)
      setMenu(null)
      focusAt(next.caret)
    } catch {
      setReadFailed(true)
    }
  }, [focusAt, onChange, value])

  return { inputRef, menu, readFailed, openMenu, clear, paste, rememberContextSelection, rememberSelectionChange, closeMenu: () => setMenu(null) }
}

interface PromptControlsProps {
  testId: string
  lang?: AppLanguage
  hasValue: boolean
  disabled?: boolean
  controller: ReturnType<typeof usePromptController>
}

function PromptControls({ testId, lang, hasValue, disabled, controller }: PromptControlsProps) {
  const { t } = useStudioI18n(lang)
  return (
    <>
      {hasValue && !disabled && (
        <button
          type="button"
          className="dc-prompt-clear nodrag"
          data-testid={`${testId}-clear`}
          title={t('promptInputClear')}
          aria-label={t('promptInputClear')}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation()
            controller.clear()
          }}
        >
          ×
        </button>
      )}
      {controller.menu && createPortal(
        <ContextMenu
          x={controller.menu.x}
          y={controller.menu.y}
          testId="prompt-input-context-menu"
          items={[{
            label: t(controller.readFailed ? 'promptInputPasteUnavailable' : 'promptInputPaste'),
            shortcut: 'Ctrl+V',
            disabled: controller.readFailed,
            testId: 'prompt-context-paste',
            onSelect: () => void controller.paste()
          }]}
          onClose={controller.closeMenu}
        />,
        document.body
      )}
    </>
  )
}

export interface PromptTextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  value: string
  onChange: (next: string) => void
  inputRef?: React.Ref<HTMLTextAreaElement>
  lang?: AppLanguage
  containerClassName?: string
  'data-testid'?: string
}

export function PromptTextarea({ value, onChange, inputRef, lang, containerClassName = '', className = '', 'data-testid': testId, ...props }: PromptTextareaProps) {
  const controller = usePromptController({ value, onChange, disabled: props.disabled })
  return (
    <div className={`dc-prompt-input-wrap ${containerClassName}`} onPointerDownCapture={controller.rememberContextSelection} data-prompt-input="textarea">
      <textarea
        {...props}
        data-testid={testId}
        ref={(node) => {
          controller.inputRef.current = node
          if (typeof inputRef === 'function') inputRef(node)
          else if (inputRef) inputRef.current = node
        }}
        className={`dc-prompt-input ${className}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onContextMenu={controller.openMenu}
        onSelect={(event) => {
          controller.rememberSelectionChange()
          props.onSelect?.(event)
        }}
      />
      <PromptControls testId={testId || 'prompt'} lang={lang} hasValue={value.length > 0} disabled={props.disabled} controller={controller} />
    </div>
  )
}

export interface PromptTextInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string
  onChange: (next: string) => void
  inputRef?: React.Ref<HTMLInputElement>
  lang?: AppLanguage
  containerClassName?: string
  'data-testid'?: string
}

export function PromptTextInput({ value, onChange, inputRef, lang, containerClassName = '', className = '', 'data-testid': testId, ...props }: PromptTextInputProps) {
  const controller = usePromptController({ value, onChange, disabled: props.disabled })
  return (
    <div className={`dc-prompt-input-wrap ${containerClassName}`} onPointerDownCapture={controller.rememberContextSelection} data-prompt-input="input">
      <input
        {...props}
        data-testid={testId}
        ref={(node) => {
          controller.inputRef.current = node
          if (typeof inputRef === 'function') inputRef(node)
          else if (inputRef) inputRef.current = node
        }}
        className={`dc-prompt-input ${className}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onContextMenu={controller.openMenu}
        onSelect={(event) => {
          controller.rememberSelectionChange()
          props.onSelect?.(event)
        }}
      />
      <PromptControls testId={testId || 'prompt'} lang={lang} hasValue={value.length > 0} disabled={props.disabled} controller={controller} />
    </div>
  )
}
