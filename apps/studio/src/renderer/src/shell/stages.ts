// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type { WorkspaceMode } from '@shared/studioTypes'

export type StudioStage = 'start' | 'assets' | 'compose' | 'produce' | 'deliver'

export const ASSET_DRAG_MIME = 'application/x-directstudio-asset'

export interface StageSubModeDef {
  mode: WorkspaceMode
  label: string
  icon: string
  testId: string
  title: string
}

export interface StageDef {
  id: StudioStage
  label: string
  shortLabel: string
  icon: string
  shortcut: '1' | '2' | '3' | '4' | '5'
  testId: string
  defaultMode: WorkspaceMode
  subModes: StageSubModeDef[]
  primaryActionLabel: string
}

export const STAGE_DEFS: StageDef[] = [
  {
    id: 'start',
    label: '开始',
    shortLabel: '开始',
    icon: '🏠',
    shortcut: '1',
    testId: 'stage-start',
    defaultMode: 'home',
    primaryActionLabel: '新建工程',
    subModes: [
      { mode: 'home', label: '启动台与模板', icon: '🏠', testId: 'mode-home', title: '继续上次工程、最近工程与 18 套自研模板库' },
      { mode: 'adapt', label: '短剧改编向导', icon: '📖', testId: 'mode-adapt', title: '4 步短剧拉片拆解与改编投产向导' }
    ]
  },
  {
    id: 'assets',
    label: '资产',
    shortLabel: '资产',
    icon: '🗂',
    shortcut: '2',
    testId: 'stage-assets',
    defaultMode: 'assets',
    primaryActionLabel: '导入素材',
    subModes: [
      { mode: 'assets', label: '素材库', icon: '🗂', testId: 'mode-assets', title: '项目素材中心（角色/道具/场景/RefMod/音频/.glb）' },
      { mode: 'image', label: '生成与编辑', icon: '🎨', testId: 'mode-image', title: '多模型 AI 图片生成与局部重绘精修' },
      { mode: 'upscale', label: '批量超分', icon: '🔍', testId: 'mode-upscale', title: 'RelayVSR (2×/4×) 与 SeedVR2 (3B/7B) 独立批量超分' }
    ]
  },
  {
    id: 'compose',
    label: '编排',
    shortLabel: '编排',
    icon: '🕸',
    shortcut: '3',
    testId: 'stage-compose',
    defaultMode: 'canvas',
    primaryActionLabel: '自动排版',
    subModes: [
      { mode: 'canvas', label: '无限画布', icon: '🕸', testId: 'mode-canvas', title: '无限画布 DAG 与配音口型字幕编排' },
      { mode: 'director3d', label: '3D 预演', icon: '🎥', testId: 'mode-director3d', title: '纯软件 3D 导演台与 Sculta .glb 建模' },
      { mode: 'interactive', label: '互动分支', icon: '🎮', testId: 'mode-interactive', title: '互动影游分支 DAG 与离线 HTML 导出' }
    ]
  },
  {
    id: 'produce',
    label: '制片',
    shortLabel: '制片',
    icon: '🎬',
    shortcut: '4',
    testId: 'stage-produce',
    defaultMode: 'video',
    primaryActionLabel: '批量 Draft',
    subModes: [
      { mode: 'video', label: '分镜制片台', icon: '🎬', testId: 'mode-video', title: '视频分镜监看、参数检视器与故事板/时间线' }
    ]
  },
  {
    id: 'deliver',
    label: '交付',
    shortLabel: '交付',
    icon: '🚀',
    shortcut: '5',
    testId: 'stage-deliver',
    defaultMode: 'export',
    primaryActionLabel: '导出粗剪',
    subModes: [
      { mode: 'export', label: '成片导出与本地化', icon: '🚀', testId: 'mode-export', title: '平台母带预设、多语种 SRT/配音、分享清单与模板沉淀' }
    ]
  }
]

const MODE_TO_STAGE: Record<WorkspaceMode, StudioStage> = {
  home: 'start',
  adapt: 'start',
  assets: 'assets',
  image: 'assets',
  upscale: 'assets',
  canvas: 'compose',
  director3d: 'compose',
  interactive: 'compose',
  video: 'produce',
  export: 'deliver'
}

export function stageOfMode(mode: WorkspaceMode): StudioStage {
  return MODE_TO_STAGE[mode] || 'produce'
}

export function getStageDef(stage: StudioStage): StageDef {
  return STAGE_DEFS.find((s) => s.id === stage) || STAGE_DEFS[3]
}
