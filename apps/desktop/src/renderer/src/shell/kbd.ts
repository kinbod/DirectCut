// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { formatComboDisplay } from '../utils/shortcuts'

/**
 * 把界面上写死的快捷键文本（如 `Ctrl+K`、`Ctrl+Z / Ctrl+Y`、`Mod+Shift+S`）
 * 统一转换为平台显示：Windows/Linux → `Ctrl + K`，macOS → `⌘ + K`。
 * 非组合键（`Esc`、`R`、`← / →`）原样返回。
 */
export function kbd(combo: string): string {
  if (!combo) return ''
  return combo
    .split(' / ')
    .map((part) => {
      const p = part.trim()
      if (!p.includes('+') || p === '+') return p
      return formatComboDisplay(p.replace(/^(Ctrl|Cmd|⌘)\+/i, 'Mod+'))
    })
    .join(' / ')
}
