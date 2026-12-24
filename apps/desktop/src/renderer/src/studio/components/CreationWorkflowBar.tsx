// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { StudioIcon, type StudioIconName } from '../../components/Icons'
import { useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import { summarizeCreationWorkflow } from '../creationWorkflowModel'
import type { RenderJob, StudioShot } from '../studioTypes'

export interface CreationWorkflowBarProps {
  shots: StudioShot[]
  jobs: RenderJob[]
  timelineShotCount: number
  pushMenuOpen?: boolean
  onOpenScript: () => void
  onOpenStoryboard: () => void
  onOpenPushMenu: () => void
  lang?: UILanguage
}

export const CreationWorkflowBar: React.FC<CreationWorkflowBarProps> = ({
  shots,
  jobs,
  timelineShotCount,
  pushMenuOpen = false,
  onOpenScript,
  onOpenStoryboard,
  onOpenPushMenu,
  lang
}) => {
  const { t } = useStudioI18n(lang)
  const summary = summarizeCreationWorkflow(shots, jobs)
  const steps: Array<{
    id: 'script' | 'storyboard' | 'review' | 'timeline'
    icon: StudioIconName
    labelKey: StudioTranslationKey
    status: string
    active?: boolean
    disabled?: boolean
    onClick: () => void
  }> = [
    {
      id: 'script',
      icon: 'book',
      labelKey: 'creationFlowScript',
      status: t('creationFlowLocal'),
      onClick: onOpenScript
    },
    {
      id: 'storyboard',
      icon: 'layers',
      labelKey: 'creationFlowStoryboard',
      status: t('creationFlowShotCount', { count: summary.totalShots }),
      onClick: onOpenStoryboard
    },
    {
      id: 'review',
      icon: 'clapper',
      labelKey: 'creationFlowReview',
      status: summary.activeShots > 0
        ? t('creationFlowActiveCount', { count: summary.activeShots })
        : summary.failedShots > 0
          ? t('creationFlowFailedCount', { count: summary.failedShots })
          : `${t('creationFlowReadyCount', { count: summary.readyShots })} · ${t('creationFlowCompareCount', { count: summary.compareShots })}`,
      active: true,
      onClick: () => undefined
    },
    {
      id: 'timeline',
      icon: 'scissors',
      labelKey: 'creationFlowTimeline',
      status: t('creationFlowTimelineCount', { count: timelineShotCount }),
      active: pushMenuOpen,
      disabled: summary.readyShots === 0,
      onClick: onOpenPushMenu
    }
  ]
  return (
    <nav className="creation-workflow-bar" aria-label={t('creationFlowLabel')} data-testid="creation-workflow-bar">
      {steps.map((step, index) => (
        <React.Fragment key={step.id}>
          {index > 0 && <span className="creation-workflow-separator" aria-hidden="true">›</span>}
          <button
            type="button"
            className={`creation-workflow-step ${step.active ? 'active' : ''}`}
            data-testid={`creation-flow-${step.id}`}
            data-state={step.id === 'review' && summary.failedShots > 0 ? 'attention' : 'normal'}
            aria-current={step.id === 'review' ? 'step' : undefined}
            disabled={step.disabled}
            onClick={step.onClick}
          >
            <StudioIcon name={step.icon} size={12} />
            <span>{step.labelKey}</span>
            <small>{step.status}</small>
          </button>
        </React.Fragment>
      ))}
    </nav>
  )
}
