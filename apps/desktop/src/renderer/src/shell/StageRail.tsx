// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { StudioIcon } from '../components/Icons'
import type { AppLanguage } from '../i18n'
import { getTranslations } from '../i18n'
import { getStageLabel, getVisibleStages, type ShellStageId } from './stages'
import { kbd } from './kbd'

export interface StageRailProps {
  language: AppLanguage
  activeStage: ShellStageId
  editOnlyMode: boolean
  showSettings: boolean
  showShortcuts: boolean
  onSelectStage: (stage: ShellStageId) => void
  onOpenSettings: () => void
  onOpenShortcuts: () => void
}

export const StageRail: React.FC<StageRailProps> = React.memo(({
  language,
  activeStage,
  editOnlyMode,
  showSettings,
  showShortcuts,
  onSelectStage,
  onOpenSettings,
  onOpenShortcuts
}) => {
  const tr = getTranslations(language)
  const stages = getVisibleStages(editOnlyMode)

  return (
    <nav
      className="dc-stage-rail"
      aria-label={language === 'zh-CN' ? '工作流阶段导航' : 'Workflow stages'}
      data-testid="shell-stage-rail"
    >
      <div className="dc-stage-rail-list">
        {stages.map((st) => {
          const active = st.id === activeStage
          const label = getStageLabel(st, language)
          return (
            <React.Fragment key={st.id}>
              {st.id === 'music' && <div className="dc-stage-rail-sep" aria-hidden="true" />}
              <button
                type="button"
                data-testid={st.testId}
                className={`dc-stage-btn ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectStage(st.id)}
                title={`${label} (${kbd(st.shortcutLabel)})`}
              >
                <span className="dc-stage-btn-bar" aria-hidden="true" />
                <span className="dc-stage-btn-icon" aria-hidden="true">
                  <StudioIcon name={st.icon} size={17} />
                </span>
                <span className="dc-stage-btn-label">{label}</span>
              </button>
            </React.Fragment>
          )
        })}
      </div>

      <div className="dc-stage-rail-footer">
        <button
          type="button"
          data-testid="top-bar-settings"
          className={`dc-rail-util-btn ${showSettings ? 'active' : ''}`}
          onClick={onOpenSettings}
          title={`${tr.settings} (${kbd('Ctrl+,')})`}
          aria-label={tr.settings}
        >
          <StudioIcon name="gear" size={16} />
          <span className="dc-rail-util-label">{language === 'zh-CN' ? '设置' : 'Prefs'}</span>
        </button>

        <button
          type="button"
          data-testid="btn-shortcuts-help"
          className={`dc-rail-util-btn ${showShortcuts ? 'active' : ''}`}
          onClick={onOpenShortcuts}
          title={`${tr.shortcuts} (?)`}
          aria-label={tr.shortcuts}
        >
          <StudioIcon name="bulb" size={16} />
          <span className="dc-rail-util-label">{language === 'zh-CN' ? '快捷键' : 'Keys'}</span>
        </button>
      </div>
    </nav>
  )
})

StageRail.displayName = 'StageRail'
