// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { useDialogA11y } from '../../hooks/useDialogA11y'
import { StudioIcon, type StudioIconName } from '../../components/Icons'
import { useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'

export type CreationTaskTarget = 'drama' | 'commercial' | 'blank'

export interface CreationTaskWizardProps {
  open: boolean
  lang?: UILanguage
  busy?: boolean
  onClose: () => void
  onSelect: (target: CreationTaskTarget) => void
}

export const CreationTaskWizard: React.FC<CreationTaskWizardProps> = ({ open, lang, busy = false, onClose, onSelect }) => {
  const { t } = useStudioI18n(lang)
  const dialogRef = useDialogA11y(open, onClose, { busy })
  if (!open) return null
  const options: Array<{
    id: CreationTaskTarget
    icon: StudioIconName
    titleKey: StudioTranslationKey
    descKey: StudioTranslationKey
    metaKey: StudioTranslationKey
  }> = [
    {
      id: 'drama',
      icon: 'book',
      titleKey: 'creationWizardDramaTitle',
      descKey: 'creationWizardDramaDesc',
      metaKey: 'creationWizardDramaMeta'
    },
    {
      id: 'commercial',
      icon: 'spark',
      titleKey: 'creationWizardCommercialTitle',
      descKey: 'creationWizardCommercialDesc',
      metaKey: 'creationWizardCommercialMeta'
    },
    {
      id: 'blank',
      icon: 'graph',
      titleKey: 'creationWizardBlankTitle',
      descKey: 'creationWizardBlankDesc',
      metaKey: 'creationWizardBlankMeta'
    }
  ]
  return (
    <div
      className="modal-backdrop"
      data-shortcut-surface="modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-sheet creation-task-wizard"
        role="dialog"
        aria-modal="true"
        aria-labelledby="creation-task-wizard-title"
        data-testid="creation-task-wizard"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="creation-task-wizard-head">
          <div>
            <h2 id="creation-task-wizard-title">{t('creationWizardTitle')}</h2>
            <p>{t('creationWizardSubtitle')}</p>
          </div>
          <button type="button" className="tool-btn" onClick={onClose} disabled={busy} aria-label={t('commonClose')}>
            ×
          </button>
        </div>
        <div className="creation-task-options">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              className="creation-task-option"
              data-testid={`creation-task-${option.id}`}
              disabled={busy}
              onClick={() => onSelect(option.id)}
            >
              <span className="creation-task-option-icon"><StudioIcon name={option.icon} size={19} /></span>
              <strong>{t(option.titleKey)}</strong>
              <span className="creation-task-option-desc">{t(option.descKey)}</span>
              <span className="creation-task-option-meta">{t(option.metaKey)}</span>
            </button>
          ))}
        </div>
        <div className="creation-task-wizard-foot">{t('creationWizardFoot')}</div>
      </div>
    </div>
  )
}
