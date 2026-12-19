// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { StudioIcon } from '../../../components/Icons'
import { PORT_CHANNEL_COLORS, type QuickSpawnItem } from './canvasPortsAndLayout'

export interface QuickConnectMenuProps {
  screenX: number
  screenY: number
  viewportWidth: number
  viewportHeight: number
  direction: 'downstream' | 'upstream'
  anchorLabel: string
  items: QuickSpawnItem[]
  isZh: boolean
  labels?: Record<string, string>
  translateItem?: (item: QuickSpawnItem) => { label: string; desc: string }
  onSelect: (item: QuickSpawnItem) => void
  onClose: () => void
}

const MENU_WIDTH = 276
const ESTIMATED_ROW_H = 50
const MENU_CHROME_H = 68

export const QuickConnectMenu: React.FC<QuickConnectMenuProps> = ({
  screenX,
  screenY,
  viewportWidth,
  viewportHeight,
  direction,
  anchorLabel,
  items,
  labels,
  translateItem,
  onSelect,
  onClose
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    setActiveIndex(0)
  }, [items, direction])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((prev) => (items.length > 0 ? (prev - 1 + items.length) % items.length : 0))
      } else if (e.key === 'Enter') {
        if (items[activeIndex]) {
          e.preventDefault()
          onSelect(items[activeIndex])
        }
      }
    }

    const onPointerDown = (e: MouseEvent) => {
      const el = containerRef.current
      if (el && !el.contains(e.target as Node)) {
        onClose()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mousedown', onPointerDown)
    }
  }, [activeIndex, items, onClose, onSelect])

  const pos = useMemo(() => {
    const estimatedH = Math.min(380, MENU_CHROME_H + Math.max(1, items.length) * ESTIMATED_ROW_H)
    let left = screenX + 8
    let top = screenY - 12
    if (left + MENU_WIDTH > viewportWidth - 12) {
      left = screenX - MENU_WIDTH - 8
    }
    if (top + estimatedH > viewportHeight - 16) {
      top = viewportHeight - estimatedH - 16
    }
    left = Math.max(12, Math.min(left, Math.max(12, viewportWidth - MENU_WIDTH - 12)))
    top = Math.max(12, Math.min(top, Math.max(12, viewportHeight - 160)))
    return { left, top }
  }, [items.length, screenX, screenY, viewportHeight, viewportWidth])

  const headerTitle =
    direction === 'downstream'
      ? labels?.titleDownstream || 'Add Downstream Node'
      : labels?.titleUpstream || 'Add Upstream Input'

  return (
    <div
      ref={containerRef}
      className="dc-canvas-quick-connect"
      data-testid="canvas-quick-connect-menu"
      style={{ left: pos.left, top: pos.top, width: MENU_WIDTH }}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="dc-canvas-qc-head">
        <div className="dc-canvas-qc-title">{headerTitle}</div>
        <div className="dc-canvas-qc-anchor" title={anchorLabel}>
          {anchorLabel}
        </div>
      </div>

      <div className="dc-canvas-qc-list" role="listbox">
        {items.length === 0 ? (
          <div className="dc-canvas-qc-empty">{labels?.emptyHint || 'No compatible nodes'}</div>
        ) : (
          items.map((item, idx) => {
            const text = translateItem
              ? translateItem(item)
              : { label: item.labelEn, desc: item.descEn }
            const color = PORT_CHANNEL_COLORS[item.channel]
            const isActive = idx === activeIndex
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={isActive}
                className={`dc-canvas-qc-item ${isActive ? 'is-active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => onSelect(item)}
              >
                <span
                  className="dc-canvas-qc-icon"
                  style={{ color, borderColor: `color-mix(in srgb, ${color} 45%, var(--stroke))` }}
                >
                  <StudioIcon name={item.icon} size={13} />
                </span>
                <span className="dc-canvas-qc-copy">
                  <span className="dc-canvas-qc-label">
                    {text.label}
                    {item.badge && <span className="dc-canvas-qc-badge">{item.badge}</span>}
                  </span>
                  <span className="dc-canvas-qc-desc">{text.desc}</span>
                </span>
              </button>
            )
          })
        )}
      </div>

      <div className="dc-canvas-qc-foot">
        <span>{labels?.escHint || 'Up/Down · Enter · Esc'}</span>
      </div>
    </div>
  )
}
