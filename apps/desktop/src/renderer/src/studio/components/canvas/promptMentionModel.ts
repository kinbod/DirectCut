// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

export interface PromptMentionRef {
  refId: string
  nodeId?: string
  assetId?: string
  label: string
  kind: string
  thumbPath?: string
  slotIndex?: number
}

export type PromptSegment =
  | { type: 'text'; text: string }
  | { type: 'mention'; ref: PromptMentionRef }

export const PROMPT_REFS_MIME = 'application/x-directcut-prompt-refs'

export function parsePromptText(value: string, refs: readonly PromptMentionRef[]): PromptSegment[] {
  const segments: PromptSegment[] = []
  const appendText = (text: string) => {
    if (!text) return
    const previous = segments[segments.length - 1]
    if (previous?.type === 'text') previous.text += text
    else segments.push({ type: 'text', text })
  }
  let offset = 0
  for (const match of value.matchAll(/@\[([^\]\r\n]+)\]/g)) {
    const index = match.index ?? 0
    if (index > offset) appendText(value.slice(offset, index))
    const ref = resolvePromptMentionRef(match[1], refs)
    if (ref) segments.push({ type: 'mention', ref })
    else appendText(match[0])
    offset = index + match[0].length
  }
  if (offset < value.length) appendText(value.slice(offset))
  return segments.length > 0 ? segments : [{ type: 'text', text: '' }]
}

export function resolvePromptMentionRef(label: string, refs: readonly PromptMentionRef[]): PromptMentionRef | null {
  const exact = refs.filter((ref) => ref.label === label)
  if (exact.length === 1) return exact[0]
  const normalized = label.trim().toLocaleLowerCase()
  const candidates = refs.filter((ref) => ref.label.trim().toLocaleLowerCase() === normalized)
  return candidates.length === 1 ? candidates[0] : null
}

export function promptSegmentsToText(segments: readonly PromptSegment[]): string {
  return segments.map((segment) => segment.type === 'text' ? segment.text : `@[${segment.ref.label}]`).join('')
}

export function encodePromptReferenceClipboard(segments: readonly PromptSegment[]): string {
  return JSON.stringify({ version: 1, segments })
}

export function parsePromptReferenceClipboard(raw: string, refs: readonly PromptMentionRef[]): PromptSegment[] | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as { version?: number; segments?: unknown }
    if (data.version !== 1 || !Array.isArray(data.segments)) return null
    const segments: PromptSegment[] = []
    for (const segment of data.segments) {
      if (!segment || typeof segment !== 'object') return null
      if (segment.type === 'text' && typeof segment.text === 'string') {
        segments.push({ type: 'text', text: segment.text })
        continue
      }
      if (segment.type !== 'mention' || !segment.ref || typeof segment.ref !== 'object') return null
      const source = segment.ref as Partial<PromptMentionRef>
      if (typeof source.refId !== 'string' || !source.refId || typeof source.label !== 'string' || !source.label) return null
      const current = refs.find((ref) => ref.refId === source.refId)
      segments.push({
        type: 'mention',
        ref: current || {
          ...source,
          refId: source.refId,
          label: source.label,
          kind: typeof source.kind === 'string' ? source.kind : 'unknown'
        }
      })
    }
    return segments
  } catch {
    return null
  }
}
