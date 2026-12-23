// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import type { UILanguage } from '../../i18nStudio'
import { AgentCrewDrawer } from './AgentCrewDrawer'

export interface ByoaDirectorDrawerProps {
  lang?: UILanguage
  open: boolean
  projectSummary: string
  initialDeskId?: string
  onClose: () => void
  onRefreshWorkspace: () => Promise<void>
  onNotify: (msg: string, err?: boolean) => void
  onOpenAnnotate?: (deskId?: string) => void
  onOpenInbox?: () => void
  onJumpToTimecode?: (sec: number) => void
  onPreviewGhostClips?: (worker: string, color: string, ghostClips: Array<Record<string, unknown>>) => void
}

/**
 * Compatibility wrapper preserving existing lazy import and data-testid="drawer-byoa"
 * while upgrading the drawer experience to the dual-pane v2.2.0 AgentCrewDrawer.
 */
export const ByoaDirectorDrawer: React.FC<ByoaDirectorDrawerProps> = (props) => {
  return <AgentCrewDrawer {...props} />
}
