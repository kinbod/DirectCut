// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'

export interface CommandPaletteAction {
  id: string
  category: string
  label: string
  hint?: string
  shortcut?: string
  keywords?: string
  run: () => void | Promise<void>
}

interface CommandPaletteProps {
  open: boolean
  actions: CommandPaletteAction[]
  onClose: () => void
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, actions, onClose }) => {
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)

  useEffect(() => {
    if (open) {
      setQuery('')
      setCursor(0)
    }
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return actions
    return actions.filter((a) => {
      const hay = `${a.category} ${a.label} ${a.hint || ''} ${a.keywords || ''}`.toLowerCase()
      return q.split(/\s+/).every((tok) => hay.includes(tok))
    })
  }, [actions, query])

  useEffect(() => {
    setCursor(0)
  }, [query])

  if (!open) return null

  const executeItem = (item?: CommandPaletteAction) => {
    if (!item) return
    onClose()
    void item.run()
  }

  return (
    <div className="cmd-palette-backdrop" onClick={onClose}>
      <div
        className="cmd-palette-card"
        data-testid="command-palette"
        role="dialog"
        aria-label="全局命令面板"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cmd-palette-input-row">
          <span style={{ color: 'var(--accent)', fontWeight: 800 }}>⌘K</span>
          <input
            autoFocus
            className="cmd-palette-input"
            data-testid="command-palette-input"
            value={query}
            placeholder="搜索阶段、工作台、渲染、超分、导出或模板命令..."
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setCursor((c) => Math.min(Math.max(0, filtered.length - 1), c + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setCursor((c) => Math.max(0, c - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                executeItem(filtered[cursor] || filtered[0])
              }
            }}
          />
          <button type="button" className="btn btn-xs" onClick={onClose}>
            Esc
          </button>
        </div>

        <div className="cmd-palette-list">
          {filtered.length === 0 ? (
            <div className="cmd-palette-empty">未找到匹配命令</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                data-testid={`cmd-item-${item.id}`}
                className={`cmd-palette-item ${idx === cursor ? 'active' : ''}`}
                onMouseEnter={() => setCursor(idx)}
                onClick={() => executeItem(item)}
              >
                <span className="cmd-palette-cat">{item.category}</span>
                <span className="cmd-palette-label">{item.label}</span>
                {item.hint && <span className="cmd-palette-hint">{item.hint}</span>}
                {item.shortcut && <kbd className="cmd-palette-kbd">{item.shortcut}</kbd>}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
