// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

export function replacePromptSelection(value: string, selection: { start: number; end: number }, text: string): { value: string; caret: number } {
  const start = Math.max(0, Math.min(value.length, Math.min(selection.start, selection.end)))
  const end = Math.max(start, Math.min(value.length, Math.max(selection.start, selection.end)))
  return { value: `${value.slice(0, start)}${text}${value.slice(end)}`, caret: start + text.length }
}
