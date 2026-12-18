// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { NotificationCenter, type NotificationCenterProps } from './NotificationCenter'
import { StageRail, type StageRailProps } from './StageRail'
import { StatusBar, type StatusBarProps } from './StatusBar'
import { TitleBar, type TitleBarProps } from './TitleBar'

export interface AppShellProps {
  titleBar: TitleBarProps
  stageRail: StageRailProps
  statusBar: StatusBarProps
  notificationCenter: NotificationCenterProps
  onDragOver?: React.DragEventHandler<HTMLDivElement>
  onDragLeave?: React.DragEventHandler<HTMLDivElement>
  onDrop?: React.DragEventHandler<HTMLDivElement>
  children: React.ReactNode
}

export const AppShell: React.FC<AppShellProps> = ({
  titleBar,
  stageRail,
  statusBar,
  notificationCenter,
  onDragOver,
  onDragLeave,
  onDrop,
  children
}) => {
  return (
    <div
      className="dc-app-shell"
      data-testid="dc-app-shell"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <TitleBar {...titleBar} />
      <div className="dc-shell-body">
        <StageRail {...stageRail} />
        <main className="dc-stage-workspace" data-testid="shell-stage-workspace">
          {children}
        </main>
      </div>
      <StatusBar {...statusBar} />
      <NotificationCenter {...notificationCenter} />
    </div>
  )
}
