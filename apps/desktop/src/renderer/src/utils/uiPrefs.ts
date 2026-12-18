// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { useEffect, useState } from 'react'

/**
 * 轻量界面偏好（localStorage 持久化 + 跨组件事件同步）。
 * - showPerfInfo：是否在主界面显示渲染耗时 / 预览后端 / MCP 端口等调试信息（默认隐藏）。
 */

const SHOW_PERF_INFO_KEY = 'directcut.ui.showPerfInfo'
export const UI_PREFS_CHANGED_EVENT = 'directcut:ui-prefs-changed'

export function loadShowPerfInfo(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(SHOW_PERF_INFO_KEY) === '1'
  } catch {
    return false
  }
}

export function saveShowPerfInfo(enabled: boolean): void {
  try {
    localStorage.setItem(SHOW_PERF_INFO_KEY, enabled ? '1' : '0')
  } catch {
    // ignore storage failure
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UI_PREFS_CHANGED_EVENT, { detail: { showPerfInfo: enabled } }))
  }
}

export function useShowPerfInfo(): boolean {
  const [value, setValue] = useState<boolean>(() => loadShowPerfInfo())
  useEffect(() => {
    const sync = (): void => setValue(loadShowPerfInfo())
    window.addEventListener(UI_PREFS_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(UI_PREFS_CHANGED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  return value
}
