// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState
} from 'react'
import { createPortal } from 'react-dom'
import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { createEmptyHistoryState, HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin'
import { PlainTextPlugin } from '@lexical/react/LexicalPlainTextPlugin'
import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isLineBreakNode,
  $isParagraphNode,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  BLUR_COMMAND,
  COMMAND_PRIORITY_HIGH,
  COMMAND_PRIORITY_LOW,
  COPY_COMMAND,
  CUT_COMMAND,
  FOCUS_COMMAND,
  HISTORY_PUSH_TAG,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
  KEY_TAB_COMMAND,
  PASTE_COMMAND,
  SELECTION_CHANGE_COMMAND,
  type EditorState,
  type LexicalEditor,
  type LexicalNode,
  type RangeSelection
} from 'lexical'
import { ContextMenu } from '../../../components/ContextMenu'
import { useStudioI18n, type UILanguage } from '../../../i18nStudio'
import {
  encodePromptReferenceClipboard,
  parsePromptReferenceClipboard,
  parsePromptText,
  PROMPT_REFS_MIME,
  promptSegmentsToText,
  type PromptMentionRef,
  type PromptSegment
} from './promptMentionModel'
import {
  $createPromptMentionNode,
  $isPromptMentionNode,
  PromptMentionNode,
  PromptMentionNodeContext
} from './PromptMentionNode'
import '../../../components/PromptInput.css'
import './LexicalPromptEditor.css'

export type PromptMentionMenuKey = 'up' | 'down' | 'confirm' | 'escape'

export interface LexicalPromptEditorHandle {
  focus: () => void
  insertAtTrigger: () => void
  insertMention: (ref: PromptMentionRef, triggerQuery?: string | null) => void
  clear: () => void
  pasteText: (text: string) => void
}

interface LexicalPromptEditorProps {
  value: string
  refs: readonly PromptMentionRef[]
  placeholder: string
  disabled?: boolean
  lang?: UILanguage
  mentionMenuOpen: boolean
  onChange: (value: string) => void
  onAtTrigger: (query: string | null) => void
  onMenuKey: (key: PromptMentionMenuKey) => void
  onRunShortcut?: () => void
  onBlur?: () => void
  onLocateNode: (nodeId: string) => void
}

const EXTERNAL_SYNC_TAG = 'directcut-prompt-external-sync'
const AT_TRIGGER_RE = /(?:^|[^A-Za-z0-9_])@([^\s@[\]]{0,24})$/
let recentReferenceClipboard: { plain: string; encoded: string } | null = null

function $createNodesForSegments(segments: readonly PromptSegment[]): LexicalNode[] {
  const nodes: LexicalNode[] = []
  for (const segment of segments) {
    if (segment.type === 'mention') {
      nodes.push($createPromptMentionNode(segment.ref))
      continue
    }
    segment.text.replace(/\r\n?/g, '\n').split('\n').forEach((line, index) => {
      if (index > 0) nodes.push($createLineBreakNode())
      if (line) nodes.push($createTextNode(line))
    })
  }
  return nodes
}

function $populateRoot(value: string, refs: readonly PromptMentionRef[]): void {
  const root = $getRoot()
  root.clear()
  let paragraph = $createParagraphNode()
  root.append(paragraph)
  for (const segment of parsePromptText(value, refs)) {
    if (segment.type === 'mention') {
      paragraph.append($createPromptMentionNode(segment.ref))
      continue
    }
    segment.text.replace(/\r\n?/g, '\n').split('\n').forEach((line, index) => {
      if (index > 0) {
        paragraph = $createParagraphNode()
        root.append(paragraph)
      }
      if (line) paragraph.append($createTextNode(line))
    })
  }
}

function serializePrompt(editorState: EditorState): string {
  return editorState.read(() => {
    const paragraphs = $getRoot().getChildren()
    return paragraphs.map((block, blockIndex) => {
      const parts: string[] = []
      if ($isElementNode(block)) {
        for (const child of block.getChildren()) {
          if ($isLineBreakNode(child)) parts.push('\n')
          else parts.push(child.getTextContent())
        }
      } else {
        parts.push(block.getTextContent())
      }
      return `${blockIndex > 0 ? '\n' : ''}${parts.join('')}`
    }).join('')
  })
}

function $selectionSegments(selection: RangeSelection): PromptSegment[] {
  const start = selection.isBackward() ? selection.focus : selection.anchor
  const end = selection.isBackward() ? selection.anchor : selection.focus
  const segments: PromptSegment[] = []
  let previousParent: string | null = null
  const appendText = (text: string) => {
    if (!text) return
    const previous = segments[segments.length - 1]
    if (previous?.type === 'text') previous.text += text
    else segments.push({ type: 'text', text })
  }
  for (const node of selection.getNodes()) {
    if ($isParagraphNode(node)) continue
    const parent = node.getParent()?.getKey() || null
    if (previousParent !== null && parent !== previousParent) appendText('\n')
    if (parent) previousParent = parent
    if ($isPromptMentionNode(node)) {
      segments.push({ type: 'mention', ref: node.getRef() })
    } else if ($isLineBreakNode(node)) {
      appendText('\n')
    } else if ($isTextNode(node)) {
      const text = node.getTextContent()
      const from = node.getKey() === start.key && start.type === 'text' ? start.offset : 0
      const to = node.getKey() === end.key && end.type === 'text' ? end.offset : text.length
      appendText(text.slice(Math.min(from, to), Math.max(from, to)))
    }
  }
  return segments
}

function $detectAtTrigger(): string | null {
  const selection = $getSelection()
  if (!$isRangeSelection(selection) || !selection.isCollapsed() || selection.anchor.type !== 'text') return null
  const text = selection.anchor.getNode().getTextContent().slice(0, selection.anchor.offset)
  return AT_TRIGGER_RE.exec(text)?.[1] ?? null
}

function $insertSegments(segments: readonly PromptSegment[], saved?: RangeSelection | null): void {
  if (saved) $setSelection(saved.clone())
  let selection = $getSelection()
  if (!$isRangeSelection(selection)) {
    $getRoot().selectEnd()
    selection = $getSelection()
  }
  if (!$isRangeSelection(selection)) return
  const nodes = $createNodesForSegments(segments)
  if (nodes.length > 0) selection.insertNodes(nodes)
  else if (!selection.isCollapsed()) selection.removeText()
}

function $removeMentionOnBackspace(): boolean {
  const selection = $getSelection()
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false
  const anchor = selection.anchor.getNode()
  if ($isTextNode(anchor) && selection.anchor.offset === 0) {
    const previous = anchor.getPreviousSibling()
    if ($isPromptMentionNode(previous)) {
      previous.remove()
      return true
    }
  }
  if ($isElementNode(anchor) && selection.anchor.offset > 0) {
    const previous = anchor.getChildAtIndex(selection.anchor.offset - 1)
    if ($isPromptMentionNode(previous)) {
      previous.remove()
      return true
    }
  }
  return false
}

function $removeMentionOnDelete(): boolean {
  const selection = $getSelection()
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false
  const anchor = selection.anchor.getNode()
  if ($isTextNode(anchor) && selection.anchor.offset === anchor.getTextContentSize()) {
    const next = anchor.getNextSibling()
    if ($isPromptMentionNode(next)) {
      next.remove()
      return true
    }
  }
  if ($isElementNode(anchor)) {
    const next = anchor.getChildAtIndex(selection.anchor.offset)
    if ($isPromptMentionNode(next)) {
      next.remove()
      return true
    }
  }
  return false
}

interface EditorCommandsProps {
  value: string
  refsRef: React.MutableRefObject<readonly PromptMentionRef[]>
  lastSerializedRef: React.MutableRefObject<string>
  savedSelectionRef: React.MutableRefObject<RangeSelection | null>
  historyState: ReturnType<typeof createEmptyHistoryState>
  menuOpenRef: React.MutableRefObject<boolean>
  onChangeRef: React.MutableRefObject<(value: string) => void>
  onAtTriggerRef: React.MutableRefObject<(query: string | null) => void>
  onMenuKeyRef: React.MutableRefObject<(key: PromptMentionMenuKey) => void>
  onRunShortcutRef: React.MutableRefObject<(() => void) | undefined>
  onBlurRef: React.MutableRefObject<(() => void) | undefined>
}

function EditorCommands(props: EditorCommandsProps) {
  const [editor] = useLexicalComposerContext()
  const {
    value,
    refsRef,
    lastSerializedRef,
    savedSelectionRef,
    historyState,
    menuOpenRef,
    onChangeRef,
    onAtTriggerRef,
    onMenuKeyRef,
    onRunShortcutRef,
    onBlurRef
  } = props

  useEffect(() => {
    if (lastSerializedRef.current === value || editor.isComposing()) {
      if (!historyState.current && !editor.isComposing()) {
        historyState.current = { editor, editorState: editor.getEditorState() }
      }
      return
    }
    lastSerializedRef.current = value
    editor.update(() => $populateRoot(value, refsRef.current), {
      tag: EXTERNAL_SYNC_TAG,
      discrete: true
    })
    historyState.undoStack = []
    historyState.redoStack = []
    historyState.current = { editor, editorState: editor.getEditorState() }
  }, [editor, historyState, lastSerializedRef, refsRef, value])

  useEffect(() => {
    let lastTrigger: string | null | undefined
    const emitTrigger = () => {
      if (editor.isComposing()) return
      const trigger = $detectAtTrigger()
      if (trigger === lastTrigger) return
      lastTrigger = trigger
      onAtTriggerRef.current(trigger)
    }
    return editor.registerUpdateListener(({ editorState, tags }) => {
      const serialized = serializePrompt(editorState)
      if (!tags.has(EXTERNAL_SYNC_TAG) && serialized !== lastSerializedRef.current) {
        lastSerializedRef.current = serialized
        onChangeRef.current(serialized)
      }
      editorState.read(emitTrigger)
    })
  }, [editor, lastSerializedRef, onAtTriggerRef, onChangeRef])

  useEffect(() => {
    const cleanups = [
      editor.registerCommand(FOCUS_COMMAND, () => {
        if (!$isRangeSelection($getSelection())) $getRoot().selectEnd()
        return false
      }, COMMAND_PRIORITY_LOW),
      editor.registerCommand(SELECTION_CHANGE_COMMAND, () => {
        if (!editor.isComposing()) onAtTriggerRef.current($detectAtTrigger())
        return false
      }, COMMAND_PRIORITY_LOW),
      editor.registerCommand(BLUR_COMMAND, () => {
        onBlurRef.current?.()
        return false
      }, COMMAND_PRIORITY_LOW),
      editor.registerCommand(KEY_ARROW_DOWN_COMMAND, (event) => {
        if (!menuOpenRef.current || editor.isComposing()) return false
        event?.preventDefault()
        onMenuKeyRef.current('down')
        return true
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_ARROW_UP_COMMAND, (event) => {
        if (!menuOpenRef.current || editor.isComposing()) return false
        event?.preventDefault()
        onMenuKeyRef.current('up')
        return true
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_TAB_COMMAND, (event) => {
        if (!menuOpenRef.current || editor.isComposing()) return false
        event?.preventDefault()
        onMenuKeyRef.current('confirm')
        return true
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_ESCAPE_COMMAND, (event) => {
        if (!menuOpenRef.current) return false
        event?.preventDefault()
        event?.stopPropagation()
        onMenuKeyRef.current('escape')
        return true
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_ENTER_COMMAND, (event) => {
        if (event?.isComposing || event?.keyCode === 229 || editor.isComposing()) return false
        if (menuOpenRef.current) {
          event?.preventDefault()
          onMenuKeyRef.current('confirm')
          return true
        }
        if (event && (event.ctrlKey || event.metaKey)) {
          event.preventDefault()
          onRunShortcutRef.current?.()
          return true
        }
        return false
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_BACKSPACE_COMMAND, (event) => {
        if (editor.isComposing() || !$removeMentionOnBackspace()) return false
        event?.preventDefault()
        return true
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_DELETE_COMMAND, (event) => {
        if (editor.isComposing() || !$removeMentionOnDelete()) return false
        event?.preventDefault()
        return true
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(COPY_COMMAND, (event) => {
        const data = event && 'clipboardData' in event ? event.clipboardData : null
        const selection = $getSelection()
        if (!data || !$isRangeSelection(selection) || selection.isCollapsed()) return false
        const segments = $selectionSegments(selection)
        const plain = promptSegmentsToText(segments)
        const encoded = encodePromptReferenceClipboard(segments)
        event?.preventDefault()
        data.setData('text/plain', plain)
        data.setData(PROMPT_REFS_MIME, encoded)
        recentReferenceClipboard = { plain, encoded }
        return true
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(CUT_COMMAND, (event) => {
        const data = event && 'clipboardData' in event ? event.clipboardData : null
        const selection = $getSelection()
        if (!data || !$isRangeSelection(selection) || selection.isCollapsed()) return false
        const segments = $selectionSegments(selection)
        const plain = promptSegmentsToText(segments)
        const encoded = encodePromptReferenceClipboard(segments)
        event?.preventDefault()
        data.setData('text/plain', plain)
        data.setData(PROMPT_REFS_MIME, encoded)
        recentReferenceClipboard = { plain, encoded }
        selection.removeText()
        return true
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(PASTE_COMMAND, (event) => {
        const data = event && 'clipboardData' in event ? event.clipboardData : null
        if (!data) return false
        const plain = data.getData('text/plain').replace(/\r\n?/g, '\n')
        const custom = parsePromptReferenceClipboard(data.getData(PROMPT_REFS_MIME), refsRef.current)
        if (!plain && !custom) return false
        event?.preventDefault()
        $insertSegments(custom || parsePromptText(plain, refsRef.current))
        return true
      }, COMMAND_PRIORITY_HIGH)
    ]
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [editor, menuOpenRef, onAtTriggerRef, onBlurRef, onMenuKeyRef, onRunShortcutRef, refsRef])

  return null
}

export const LexicalPromptEditor = forwardRef<LexicalPromptEditorHandle, LexicalPromptEditorProps>(
  function LexicalPromptEditor({
    value,
    refs,
    placeholder,
    disabled,
    lang,
    mentionMenuOpen,
    onChange,
    onAtTrigger,
    onMenuKey,
    onRunShortcut,
    onBlur,
    onLocateNode
  }, ref) {
    const { t } = useStudioI18n(lang)
    const editorRef = useRef<LexicalEditor | null>(null)
    const valueRef = useRef(value)
    const refsRef = useRef(refs)
    const lastSerializedRef = useRef(value)
    const savedSelectionRef = useRef<RangeSelection | null>(null)
    const contextSelectionSavedRef = useRef(false)
    const menuOpenRef = useRef(mentionMenuOpen)
    const onChangeRef = useRef(onChange)
    const onAtTriggerRef = useRef(onAtTrigger)
    const onMenuKeyRef = useRef(onMenuKey)
    const onRunShortcutRef = useRef(onRunShortcut)
    const onBlurRef = useRef(onBlur)
    const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
    const [readFailed, setReadFailed] = useState(false)
    const empty = value.length === 0
    valueRef.current = value
    refsRef.current = refs
    menuOpenRef.current = mentionMenuOpen
    onChangeRef.current = onChange
    onAtTriggerRef.current = onAtTrigger
    onMenuKeyRef.current = onMenuKey
    onRunShortcutRef.current = onRunShortcut
    onBlurRef.current = onBlur

    const historyState = useMemo(() => createEmptyHistoryState(), [])
    const initialConfig = useMemo(() => ({
      namespace: 'DirectCutPromptMentionEditor',
      nodes: [PromptMentionNode],
      editable: !disabled,
      theme: { paragraph: 'dc-canvas-lexical-paragraph' },
      editorState: () => $populateRoot(valueRef.current, refsRef.current),
      onError(error: Error) {
        console.error('Prompt mention editor error', error)
      }
    }), [])

    const saveSelection = useCallback(() => {
      const editor = editorRef.current
      if (!editor) return
      editor.getEditorState().read(() => {
        const selection = $getSelection()
        savedSelectionRef.current = $isRangeSelection(selection) ? selection.clone() : null
      })
    }, [])

    const focus = useCallback(() => {
      const editor = editorRef.current
      editor?.getRootElement()?.focus()
      editor?.focus()
    }, [])

    const clearEditor = useCallback(() => {
      focus()
      editorRef.current?.update(() => {
        const root = $getRoot()
        root.clear()
        const paragraph = $createParagraphNode()
        root.append(paragraph)
        paragraph.selectStart()
      }, { tag: HISTORY_PUSH_TAG, discrete: true })
      setMenu(null)
    }, [focus])

    useImperativeHandle(ref, () => ({
      focus,
      insertAtTrigger: () => {
        focus()
        editorRef.current?.update(() => $insertSegments([{ type: 'text', text: '@' }]), { tag: HISTORY_PUSH_TAG })
      },
      insertMention: (mentionRef, triggerQuery) => {
        focus()
        editorRef.current?.update(() => {
          let selection = $getSelection()
          if (!$isRangeSelection(selection)) {
            $getRoot().selectEnd()
            selection = $getSelection()
          }
          if (!$isRangeSelection(selection)) return
          if (typeof triggerQuery === 'string' && selection.isCollapsed() && selection.anchor.type === 'text') {
            const anchor = selection.anchor
            const before = anchor.getNode().getTextContent().slice(0, anchor.offset)
            const trigger = `@${triggerQuery}`
            if (before.endsWith(trigger)) {
              const endOffset = anchor.offset
              anchor.set(anchor.key, endOffset - trigger.length, 'text')
              selection.focus.set(anchor.key, endOffset, 'text')
            }
          }
          const trailing = $createTextNode(' ')
          selection.insertNodes([$createPromptMentionNode(mentionRef), trailing])
          trailing.selectEnd()
        }, { tag: HISTORY_PUSH_TAG })
      },
      clear: clearEditor,
      pasteText: (text) => {
        const plain = text.replace(/\r\n?/g, '\n')
        const recent = recentReferenceClipboard?.plain === plain ? recentReferenceClipboard : null
        const custom = parsePromptReferenceClipboard(recent?.encoded || '', refsRef.current)
        focus()
        editorRef.current?.update(() => {
          $insertSegments(custom || parsePromptText(plain, refsRef.current), savedSelectionRef.current)
        }, { tag: HISTORY_PUSH_TAG })
        savedSelectionRef.current = null
      }
    }), [clearEditor, focus])

    return (
      <PromptMentionNodeContext.Provider value={useMemo(() => ({ refs, onLocateNode }), [refs, onLocateNode])}>
        <div
          className="dc-prompt-input-wrap dc-canvas-lexical-wrap"
          data-prompt-input="lexical"
          onPointerDownCapture={(event) => {
            if (event.button !== 2) return
            saveSelection()
            contextSelectionSavedRef.current = true
          }}
          onContextMenu={(event) => {
            if (disabled) return
            event.preventDefault()
            event.stopPropagation()
            if (!contextSelectionSavedRef.current) saveSelection()
            contextSelectionSavedRef.current = false
            setReadFailed(false)
            setMenu({ x: event.clientX, y: event.clientY })
          }}
        >
          <LexicalComposer initialConfig={initialConfig}>
            <EditorInstance editorRef={editorRef} disabled={disabled} />
            <PlainTextPlugin
              contentEditable={
                <ContentEditable
                  className="dc-canvas-mention-textarea dc-canvas-lexical-content nowheel nodrag"
                  data-testid="canvas-dock-prompt"
                  data-prompt-value={value}
                  data-empty={empty ? 'true' : 'false'}
                  role="textbox"
                  aria-label={placeholder}
                  aria-multiline="true"
                  aria-disabled={disabled || undefined}
                  spellCheck={false}
                />
              }
              placeholder={<div className="dc-canvas-lexical-placeholder" aria-hidden="true">{placeholder}</div>}
              ErrorBoundary={LexicalErrorBoundary}
            />
            <HistoryPlugin externalHistoryState={historyState} />
            <EditorCommands
              value={value}
              refsRef={refsRef}
              lastSerializedRef={lastSerializedRef}
              savedSelectionRef={savedSelectionRef}
              historyState={historyState}
              menuOpenRef={menuOpenRef}
              onChangeRef={onChangeRef}
              onAtTriggerRef={onAtTriggerRef}
              onMenuKeyRef={onMenuKeyRef}
              onRunShortcutRef={onRunShortcutRef}
              onBlurRef={onBlurRef}
            />
          </LexicalComposer>
          {!empty && !disabled && (
            <button
              type="button"
              className="dc-prompt-clear nodrag"
              data-testid="canvas-dock-prompt-clear"
              title={t('promptInputClear')}
              aria-label={t('promptInputClear')}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.stopPropagation()
                clearEditor()
              }}
            >
              ×
            </button>
          )}
        </div>
        {menu && createPortal(
          <ContextMenu
            x={menu.x}
            y={menu.y}
            testId="prompt-input-context-menu"
            items={[{
              label: t(readFailed ? 'promptInputPasteUnavailable' : 'promptInputPaste'),
              shortcut: 'Ctrl+V',
              disabled: readFailed,
              testId: 'prompt-context-paste',
              onSelect: () => {
                void (async () => {
                  try {
                    const text = window.directStudio?.readText
                      ? await window.directStudio.readText()
                      : await navigator.clipboard.readText()
                    const plain = text.replace(/\r\n?/g, '\n')
                    const recent = recentReferenceClipboard?.plain === plain ? recentReferenceClipboard : null
                    const custom = parsePromptReferenceClipboard(recent?.encoded || '', refsRef.current)
                    focus()
                    editorRef.current?.update(() => {
                      $insertSegments(custom || parsePromptText(plain, refsRef.current), savedSelectionRef.current)
                    }, { tag: HISTORY_PUSH_TAG })
                    savedSelectionRef.current = null
                  } catch {
                    setReadFailed(true)
                  }
                })()
              }
            }]}
            onClose={() => setMenu(null)}
          />,
          document.body
        )}
      </PromptMentionNodeContext.Provider>
    )
  }
)

function EditorInstance({ editorRef, disabled }: {
  editorRef: React.MutableRefObject<LexicalEditor | null>
  disabled?: boolean
}) {
  const [editor] = useLexicalComposerContext()
  editorRef.current = editor
  useEffect(() => editor.setEditable(!disabled), [editor, disabled])
  return null
}
