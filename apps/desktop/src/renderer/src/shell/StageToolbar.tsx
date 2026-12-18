// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import './stageToolbar.css'

export interface StageToolbarProps {
  /** 左侧：视图切换 / 上下文信息 */
  left?: React.ReactNode
  /** 右侧：本阶段次要操作（主操作统一放标题栏，不放这里） */
  right?: React.ReactNode
  testId?: string
  className?: string
}

/**
 * 6 个阶段统一的二级工具栏槽位（固定 36px）。
 * 无内容时仍保留占位，保证切换阶段时工作区顶边位置不跳动。
 */
export const StageToolbar: React.FC<StageToolbarProps> = ({ left, right, testId, className }) => (
  <div className={`dc-stage-toolbar${className ? ` ${className}` : ''}`} data-testid={testId}>
    <div className="dc-stage-toolbar-left">{left}</div>
    <div className="dc-stage-toolbar-right">{right}</div>
  </div>
)
