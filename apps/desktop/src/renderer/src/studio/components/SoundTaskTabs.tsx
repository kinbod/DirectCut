// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { StudioIcon } from '../../components/Icons'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'

export type SoundTask = 'music' | 'voice'

export interface SoundTaskTabsProps {
  active: SoundTask
  onChange: (task: SoundTask) => void
  onOpenStems?: () => void
  stemsActive?: boolean
  lang?: UILanguage
}

export const SoundTaskTabs: React.FC<SoundTaskTabsProps> = ({ active, onChange, onOpenStems, stemsActive = false, lang }) => {
  const { t } = useStudioI18n(lang)
  return (
    <nav className="sound-task-tabs" aria-label={t('soundTaskTabs')} data-testid="sound-task-tabs">
      <button
        type="button"
        role="tab"
        aria-selected={active === 'music'}
        className={`sound-task-tab ${active === 'music' ? 'active' : ''}`}
        data-testid="sound-task-music"
        onClick={() => onChange('music')}
      >
        <StudioIcon name="music" size={12} />
        <span>{t('soundTaskMusic')}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === 'voice'}
        className={`sound-task-tab ${active === 'voice' ? 'active' : ''}`}
        data-testid="sound-task-voice"
        onClick={() => onChange('voice')}
      >
        <StudioIcon name="mic" size={12} />
        <span>{t('soundTaskVoice')}</span>
      </button>
      {onOpenStems && (
        <button
          type="button"
          className={`sound-task-tab ${stemsActive ? 'active' : ''}`}
          data-testid="sound-task-stems"
          onClick={onOpenStems}
        >
          <StudioIcon name="layers" size={12} />
          <span>{t('musicNavStems')}</span>
        </button>
      )}
    </nav>
  )
}
