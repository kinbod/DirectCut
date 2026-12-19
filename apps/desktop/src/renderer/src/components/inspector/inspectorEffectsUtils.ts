// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { BUILTIN_LOOK_NAMES } from '../../../../shared/wave2Catalog'
import type {
  ChromaKey,
  ClipMask,
  ClipTransform,
  DropShadow,
  FxPackageManifest,
  HueSaturation,
  InteractiveMatteConfig,
  LevelsAdjust,
  PortraitMatte,
  SpeedRamp,
  VoiceIsolation
} from '../../types/project'

export const BUILTIN_LOOKS: readonly string[] = BUILTIN_LOOK_NAMES

export const HUE_RANGES = [
  { id: 'master', label: 'All' },
  { id: 'reds', label: 'R' },
  { id: 'yellows', label: 'Y' },
  { id: 'greens', label: 'G' },
  { id: 'cyans', label: 'C' },
  { id: 'blues', label: 'B' },
  { id: 'magentas', label: 'M' }
] as const

// 0.1x (10%) .. 50x (5000%) 对数滑杆映射
export const SPEED_MIN = 0.1
export const SPEED_MAX = 50
const SPEED_LOG_SPAN = Math.log(SPEED_MAX / SPEED_MIN)

export function speedToLogSlider(speed: number): number {
  const clamped = Math.max(SPEED_MIN, Math.min(SPEED_MAX, speed))
  return Math.log(clamped / SPEED_MIN) / SPEED_LOG_SPAN
}

export function logSliderToSpeed(t: number): number {
  const raw = SPEED_MIN * Math.exp(Math.max(0, Math.min(1, t)) * SPEED_LOG_SPAN)
  if (raw < 2) return Math.round(raw * 20) / 20
  if (raw < 10) return Math.round(raw * 10) / 10
  return Math.round(raw * 2) / 2
}

export function speedToNorm(sp: number): number {
  return Math.max(0, Math.min(1, (sp - 0.25) / 3.75))
}

export function normToSpeed(ny: number): number {
  return Math.round((0.25 + ny * 3.75) * 20) / 20
}

export function zoomToNorm(sc: number): number {
  return Math.max(0, Math.min(1, (sc - 0.5) / 3.5))
}

export function normToZoom(ny: number): number {
  return Math.round((0.5 + Math.max(0, Math.min(1, ny)) * 3.5) * 50) / 50
}

export function axisToNorm(v: number): number {
  return Math.max(0, Math.min(1, (v + 1) * 0.5))
}

export function normToAxis(ny: number): number {
  return Math.round((Math.max(0, Math.min(1, ny)) * 2 - 1) * 100) / 100
}

export interface EffectSectionClipboard {
  look?: { look?: string; lookIntensity: number }
  levels?: LevelsAdjust
  hueSaturation?: HueSaturation
  greenScreen?: ChromaKey
  portraitMatte?: PortraitMatte
  interactiveMatte?: InteractiveMatteConfig
  mask?: ClipMask
  dropShadow?: DropShadow
  transform?: ClipTransform
  speed?: { speed: number; ramp?: SpeedRamp; preservePitch?: boolean }
  voiceIsolation?: VoiceIsolation
}

// Module-level per-section clipboard so copied effects persist across clip selection changes
export const effectSectionClipboard: EffectSectionClipboard = {}

export type CopyEffectSectionFn = <K extends keyof EffectSectionClipboard>(
  key: K,
  value: EffectSectionClipboard[K],
  label: string
) => void

export function resolveFxPackageFromMap(
  fxPackageMap: Map<string, FxPackageManifest>,
  kind: string
): FxPackageManifest | undefined {
  const clean = kind.startsWith('pkg:') ? kind.slice(4) : kind
  return fxPackageMap.get(clean)
}
