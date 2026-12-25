// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { createContext, useContext } from 'react'
import {
  $applyNodeReplacement,
  DecoratorNode,
  type DOMExportOutput,
  type EditorConfig,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread
} from 'lexical'
import { buildMediaUrl } from '../../studioTypes'
import { StudioIcon } from '../../../components/Icons'
import type { PromptMentionRef } from './promptMentionModel'

export const PromptMentionNodeContext = createContext<{
  refs: readonly PromptMentionRef[]
  onLocateNode?: (nodeId: string) => void
}>({ refs: [] })

export type SerializedPromptMentionNode = Spread<
  { ref: PromptMentionRef },
  SerializedLexicalNode
>

function MentionChip({ sourceRef }: { sourceRef: PromptMentionRef }) {
  const { refs, onLocateNode } = useContext(PromptMentionNodeContext)
  const ref = refs.find((item) => item.refId === sourceRef.refId) || sourceRef
  const locate = ref.nodeId && onLocateNode ? () => onLocateNode(ref.nodeId!) : undefined
  return (
    <span
      className={`dc-canvas-inline-mention ${locate ? 'is-locatable' : ''}`}
      data-mention-ref-id={ref.refId}
      data-mention-node-id={ref.nodeId || ''}
      data-mention-asset-id={ref.assetId || ''}
      title={ref.label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        if (!locate) return
        event.preventDefault()
        event.stopPropagation()
        locate()
      }}
    >
      {ref.thumbPath ? (
        <img src={buildMediaUrl(ref.thumbPath)} alt="" draggable={false} />
      ) : (
        <StudioIcon name={ref.kind === 'audio' ? 'mic' : ref.kind === 'video' ? 'play' : 'image'} size={11} />
      )}
      <span>@{ref.label}</span>
    </span>
  )
}

export class PromptMentionNode extends DecoratorNode<React.ReactElement> {
  __ref: PromptMentionRef

  static getType(): string {
    return 'directcut-prompt-mention'
  }

  static clone(node: PromptMentionNode): PromptMentionNode {
    return new PromptMentionNode({ ...node.__ref }, node.__key)
  }

  static importJSON(serializedNode: SerializedPromptMentionNode): PromptMentionNode {
    return $createPromptMentionNode(serializedNode.ref)
  }

  constructor(ref: PromptMentionRef, key?: NodeKey) {
    super(key)
    this.__ref = { ...ref }
  }

  exportJSON(): SerializedPromptMentionNode {
    return {
      ...super.exportJSON(),
      type: 'directcut-prompt-mention',
      version: 1,
      ref: { ...this.__ref }
    }
  }

  createDOM(_config: EditorConfig): HTMLElement {
    const element = document.createElement('span')
    element.className = 'dc-canvas-inline-mention-slot'
    element.setAttribute('data-mention-ref-id', this.__ref.refId)
    return element
  }

  updateDOM(): false {
    return false
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement('span')
    element.setAttribute('data-mention-ref-id', this.__ref.refId)
    element.textContent = `@[${this.__ref.label}]`
    return { element }
  }

  getRef(): PromptMentionRef {
    return { ...this.getLatest().__ref }
  }

  getTextContent(): string {
    return `@[${this.__ref.label}]`
  }

  isInline(): true {
    return true
  }

  isIsolated(): true {
    return true
  }

  decorate(): React.ReactElement {
    return <MentionChip sourceRef={this.__ref} />
  }
}

export function $createPromptMentionNode(ref: PromptMentionRef): PromptMentionNode {
  return $applyNodeReplacement(new PromptMentionNode(ref))
}

export function $isPromptMentionNode(node: LexicalNode | null | undefined): node is PromptMentionNode {
  return node instanceof PromptMentionNode
}
