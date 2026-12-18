// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { STAGE_DEFS, type StudioStage } from '../shell/stages'

interface StageRailProps {
  activeStage: StudioStage
  onSelectStage: (stage: StudioStage) => void
  onOpenCommandPalette: () => void
}

export const StageRail: React.FC<StageRailProps> = ({
  activeStage,
  onSelectStage,
  onOpenCommandPalette
}) => {
  return (
    <nav className="stage-rail" data-testid="region-stage-rail" aria-label="流程阶段导航">
      <div className="stage-rail-list">
        {STAGE_DEFS.map((st) => {
          const active = activeStage === st.id
          return (
            <button
              key={st.id}
              type="button"
              data-testid={st.testId}
              className={`stage-rail-btn ${active ? 'active' : ''}`}
              onClick={() => onSelectStage(st.id)}
              title={`${st.label}阶段（快捷键 ${st.shortcut}）· ${st.subModes.map((m) => m.label).join(' / ')}`}
            >
              <span className="stage-rail-shortcut">{st.shortcut}</span>
              <span className="stage-rail-icon">{st.icon}</span>
              <span className="stage-rail-label">{st.shortLabel}</span>
            </button>
          )
        })}
      </div>

      <div className="stage-rail-footer">
        <button
          type="button"
          className="stage-rail-btn stage-rail-cmd-btn"
          onClick={onOpenCommandPalette}
          title="打开命令面板与快捷键速查 (Ctrl+K)"
        >
          <span className="stage-rail-icon">⌘</span>
          <span className="stage-rail-label">命令</span>
        </button>
      </div>
    </nav>
  )
}
