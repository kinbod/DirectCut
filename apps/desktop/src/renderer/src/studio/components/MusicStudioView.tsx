// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import type { AppLanguage } from '../../i18n'
import { MusicStage } from '../../stages/music/MusicStage'
import type { StudioAsset, StudioShot } from '../studioTypes'

export interface MusicStudioViewProps {
  lang?: AppLanguage
  assets: StudioAsset[]
  shots: StudioShot[]
  editOnlyMode?: boolean
  onOpenSettings: () => void
  onRefreshState?: () => Promise<void> | void
  onNotify: (msg: string, isError?: boolean) => void
  onApplyRoomJson?: (roomJson: string, toast?: string) => void
}

/**
 * Legacy compatibility wrapper forwarding to the dedicated v2.8 MusicStage
 * (Option B Centered Literary Songbook).
 */
export const MusicStudioView: React.FC<MusicStudioViewProps> = ({
  lang = 'zh-CN',
  assets,
  shots,
  editOnlyMode,
  onOpenSettings,
  onRefreshState,
  onNotify,
  onApplyRoomJson
}) => (
  <MusicStage
    language={lang}
    assets={assets}
    shots={shots}
    editOnlyMode={editOnlyMode}
    onOpenSettings={onOpenSettings}
    onRefreshState={onRefreshState}
    onNotify={onNotify}
    onApplyRoomJson={onApplyRoomJson}
  />
)
