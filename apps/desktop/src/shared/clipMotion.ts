// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * Pure TypeScript mirror of C++20 `directcut::clip_motion` & `ShapeStyle` catalog.
 * Zero Electron/DOM dependencies so Vitest, Node 22, Vite & Electron Main all load cleanly.
 * Guarantees live 30fps pre-selection motion cards show the exact pose curve rendered by C++20 + WebGPU.
 */

export type ShapeKind =
  | 'rounded_rect'
  | 'rectangle'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'star'
  | 'arrow'
  | 'capsule'

export interface ShapePresetDef {
  id: ShapeKind
  nameEn: string
  nameZh: string
  defaultWidth: number
  defaultHeight: number
  defaultCornerRadius: number
  defaultPoints: number
  accent: string
}

export const SHAPE_PRESETS: readonly ShapePresetDef[] = [
  { id: 'rounded_rect', nameEn: 'Rounded Rect', nameZh: '圆角矩形', defaultWidth: 0.30, defaultHeight: 0.24, defaultCornerRadius: 0.18, defaultPoints: 5, accent: '#2e8fff' },
  { id: 'rectangle', nameEn: 'Rectangle', nameZh: '直角矩形', defaultWidth: 0.30, defaultHeight: 0.24, defaultCornerRadius: 0.0, defaultPoints: 5, accent: '#60a5fa' },
  { id: 'circle', nameEn: 'Circle', nameZh: '正圆', defaultWidth: 0.26, defaultHeight: 0.26, defaultCornerRadius: 0.0, defaultPoints: 5, accent: '#a855f7' },
  { id: 'ellipse', nameEn: 'Ellipse', nameZh: '椭圆', defaultWidth: 0.34, defaultHeight: 0.22, defaultCornerRadius: 0.0, defaultPoints: 5, accent: '#ec4899' },
  { id: 'triangle', nameEn: 'Triangle', nameZh: '三角形', defaultWidth: 0.26, defaultHeight: 0.24, defaultCornerRadius: 0.0, defaultPoints: 3, accent: '#f59e0b' },
  { id: 'star', nameEn: 'Star', nameZh: '星形', defaultWidth: 0.26, defaultHeight: 0.26, defaultCornerRadius: 0.0, defaultPoints: 5, accent: '#eab308' },
  { id: 'arrow', nameEn: 'Arrow', nameZh: '箭头', defaultWidth: 0.32, defaultHeight: 0.20, defaultCornerRadius: 0.0, defaultPoints: 5, accent: '#10b981' },
  { id: 'capsule', nameEn: 'Capsule', nameZh: '胶囊条', defaultWidth: 0.38, defaultHeight: 0.12, defaultCornerRadius: 0.50, defaultPoints: 5, accent: '#14b8a6' },
] as const

export type InOutMotionId =
  | 'fade'
  | 'slide_left'
  | 'slide_right'
  | 'slide_up'
  | 'slide_down'
  | 'zoom_in'
  | 'zoom_out'
  | 'pop'
  | 'drop'
  | 'rise'
  | 'spin'
  | 'flip_x'
  | 'flip_y'
  | 'swing'
  | 'squash'
  | 'whip_blur'

export type LoopMotionId =
  | 'float'
  | 'pulse'
  | 'heartbeat'
  | 'shake'
  | 'sway'
  | 'spin_cw'
  | 'bounce'
  | 'jitter'
  | 'pendulum'
  | 'flash'
  | 'jelly'
  | 'orbit'

export interface MotionPresetDef {
  id: InOutMotionId | LoopMotionId
  slotKind: 'in_out' | 'loop'
  category: 'basic' | 'slide' | 'zoom' | 'dynamic' | 'ambient'
  nameEn: string
  nameZh: string
  defaultDuration: number
  defaultSpeed: number
}

export const IN_OUT_MOTION_PRESETS: readonly MotionPresetDef[] = [
  { id: 'fade', slotKind: 'in_out', category: 'basic', nameEn: 'Fade', nameZh: '淡入淡出', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'slide_left', slotKind: 'in_out', category: 'slide', nameEn: 'Slide Left', nameZh: '左滑', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'slide_right', slotKind: 'in_out', category: 'slide', nameEn: 'Slide Right', nameZh: '右滑', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'slide_up', slotKind: 'in_out', category: 'slide', nameEn: 'Slide Up', nameZh: '上滑', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'slide_down', slotKind: 'in_out', category: 'slide', nameEn: 'Slide Down', nameZh: '下滑', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'zoom_in', slotKind: 'in_out', category: 'zoom', nameEn: 'Zoom In', nameZh: '放大切入', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'zoom_out', slotKind: 'in_out', category: 'zoom', nameEn: 'Zoom Out', nameZh: '缩小切入', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'pop', slotKind: 'in_out', category: 'dynamic', nameEn: 'Elastic Pop', nameZh: 'Q弹弹出', defaultDuration: 0.50, defaultSpeed: 1.0 },
  { id: 'drop', slotKind: 'in_out', category: 'dynamic', nameEn: 'Bounce Drop', nameZh: '重力坠落', defaultDuration: 0.55, defaultSpeed: 1.0 },
  { id: 'rise', slotKind: 'in_out', category: 'basic', nameEn: 'Gentle Rise', nameZh: '轻柔上浮', defaultDuration: 0.50, defaultSpeed: 1.0 },
  { id: 'spin', slotKind: 'in_out', category: 'dynamic', nameEn: 'Spin', nameZh: '旋转飞入', defaultDuration: 0.50, defaultSpeed: 1.0 },
  { id: 'flip_x', slotKind: 'in_out', category: 'dynamic', nameEn: 'Flip X', nameZh: '水平翻转', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'flip_y', slotKind: 'in_out', category: 'dynamic', nameEn: 'Flip Y', nameZh: '垂直翻转', defaultDuration: 0.45, defaultSpeed: 1.0 },
  { id: 'swing', slotKind: 'in_out', category: 'dynamic', nameEn: 'Hinge Swing', nameZh: '钟摆切入', defaultDuration: 0.55, defaultSpeed: 1.0 },
  { id: 'squash', slotKind: 'in_out', category: 'dynamic', nameEn: 'Squash Pop', nameZh: '挤压弹跳', defaultDuration: 0.50, defaultSpeed: 1.0 },
  { id: 'whip_blur', slotKind: 'in_out', category: 'zoom', nameEn: 'Whip Blur', nameZh: '高速甩糊', defaultDuration: 0.40, defaultSpeed: 1.0 },
] as const

export const LOOP_MOTION_PRESETS: readonly MotionPresetDef[] = [
  { id: 'float', slotKind: 'loop', category: 'ambient', nameEn: 'Float', nameZh: '轻柔悬浮', defaultDuration: 0, defaultSpeed: 1.0 },
  { id: 'pulse', slotKind: 'loop', category: 'ambient', nameEn: 'Pulse', nameZh: '呼吸缩放', defaultDuration: 0, defaultSpeed: 1.0 },
  { id: 'heartbeat', slotKind: 'loop', category: 'dynamic', nameEn: 'Heartbeat', nameZh: '双拍心跳', defaultDuration: 0, defaultSpeed: 1.0 },
  { id: 'shake', slotKind: 'loop', category: 'dynamic', nameEn: 'Shake', nameZh: '手持抖动', defaultDuration: 0, defaultSpeed: 1.5 },
  { id: 'sway', slotKind: 'loop', category: 'ambient', nameEn: 'Sway', nameZh: '左右摇曳', defaultDuration: 0, defaultSpeed: 1.0 },
  { id: 'spin_cw', slotKind: 'loop', category: 'dynamic', nameEn: 'Continuous Spin', nameZh: '连续旋转', defaultDuration: 0, defaultSpeed: 0.8 },
  { id: 'bounce', slotKind: 'loop', category: 'dynamic', nameEn: 'Bounce', nameZh: '上下弹跳', defaultDuration: 0, defaultSpeed: 1.2 },
  { id: 'jitter', slotKind: 'loop', category: 'dynamic', nameEn: 'Micro Jitter', nameZh: '微颤抖', defaultDuration: 0, defaultSpeed: 2.0 },
  { id: 'pendulum', slotKind: 'loop', category: 'ambient', nameEn: 'Pendulum', nameZh: '钟摆晃动', defaultDuration: 0, defaultSpeed: 1.0 },
  { id: 'flash', slotKind: 'loop', category: 'basic', nameEn: 'Flash', nameZh: '闪烁脉冲', defaultDuration: 0, defaultSpeed: 1.4 },
  { id: 'jelly', slotKind: 'loop', category: 'dynamic', nameEn: 'Jelly Wobble', nameZh: '果冻果弹', defaultDuration: 0, defaultSpeed: 1.2 },
  { id: 'orbit', slotKind: 'loop', category: 'ambient', nameEn: 'Orbit Drift', nameZh: '环形游走', defaultDuration: 0, defaultSpeed: 1.0 },
] as const

export interface MotionPose {
  dx: number
  dy: number
  scale: number
  sx: number
  sy: number
  rotation: number
  opacity: number
  blur: number
}

export interface MotionSlot {
  kind: string
  duration?: number
  intensity?: number
  speed?: number
}

export interface ClipMotion {
  in?: MotionSlot
  out?: MotionSlot
  loop?: MotionSlot
}

export function restPose(): MotionPose {
  return { dx: 0, dy: 0, scale: 1, sx: 1, sy: 1, rotation: 0, opacity: 1, blur: 0 }
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0
}

function clamp(v: number, lo: number, hi: number): number {
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo
}

function easeOutCubic(u: number): number {
  const t = 1 - clamp01(u)
  return 1 - t * t * t
}

function easeInCubic(u: number): number {
  const t = clamp01(u)
  return t * t * t
}

function easeOutBack(u: number): number {
  const t = clamp01(u) - 1
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * t * t * t + c1 * t * t
}

function easeInBack(u: number): number {
  const t = clamp01(u)
  const c1 = 1.70158
  const c3 = c1 + 1
  return c3 * t * t * t - c1 * t * t
}

function easeOutBounce(u: number): number {
  let x = clamp01(u)
  const n1 = 7.5625
  const d1 = 2.75
  if (x < 1 / d1) return n1 * x * x
  if (x < 2 / d1) {
    x -= 1.5 / d1
    return n1 * x * x + 0.75
  }
  if (x < 2.5 / d1) {
    x -= 2.25 / d1
    return n1 * x * x + 0.9375
  }
  x -= 2.625 / d1
  return n1 * x * x + 0.984375
}

function composePoses(base: MotionPose, overlay: MotionPose): MotionPose {
  return {
    dx: base.dx + overlay.dx,
    dy: base.dy + overlay.dy,
    scale: Math.max(0.001, base.scale * overlay.scale),
    sx: Math.max(0.001, base.sx * overlay.sx),
    sy: Math.max(0.001, base.sy * overlay.sy),
    rotation: base.rotation + overlay.rotation,
    opacity: clamp01(base.opacity * overlay.opacity),
    blur: clamp01(base.blur + overlay.blur),
  }
}

export function normalizeMotionId(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s-]+/g, '_')
}

export function evaluateInOutPose(rawKind: string, s: number, intensity = 1): MotionPose {
  const kind = normalizeMotionId(rawKind)
  if (!kind || kind === 'none' || !Number.isFinite(s)) return restPose()
  const sc = clamp(s, -1, 1)
  const gone = Math.abs(sc)
  if (gone <= 1e-7) return restPose()

  const k = clamp(intensity, 0.05, 3)
  const entering = sc < 0
  const uIn = 1 - gone
  const travel = entering ? -(1 - easeOutCubic(uIn)) : easeInCubic(gone)
  const away = Math.abs(travel)
  const p = restPose()

  switch (kind) {
    case 'fade':
      p.opacity = clamp01(1 - away)
      break
    case 'slide_left':
      p.dx = travel * 1.05 * k
      p.opacity = clamp01(1 - Math.pow(gone, 3.5))
      break
    case 'slide_right':
      p.dx = -travel * 1.05 * k
      p.opacity = clamp01(1 - Math.pow(gone, 3.5))
      break
    case 'slide_up':
      p.dy = travel * 1.05 * k
      p.opacity = clamp01(1 - Math.pow(gone, 3.5))
      break
    case 'slide_down':
      p.dy = -travel * 1.05 * k
      p.opacity = clamp01(1 - Math.pow(gone, 3.5))
      break
    case 'zoom_in':
      p.scale = Math.max(0.05, entering ? 1 - 0.85 * k * away : 1 + 1.25 * k * away)
      p.opacity = clamp01(1 - gone * 0.92)
      break
    case 'zoom_out':
      p.scale = Math.max(0.05, entering ? 1 + 1.25 * k * away : 1 - 0.85 * k * away)
      p.opacity = clamp01(1 - gone * 0.92)
      break
    case 'pop': {
      const b = entering ? easeOutBack(uIn) : 1 - easeInBack(gone)
      p.scale = Math.max(0.02, 1 + (b - 1) * clamp(k, 0.2, 2))
      p.opacity = clamp01(1 - Math.pow(gone, 4))
      break
    }
    case 'drop':
      p.dy = entering ? -(1 - easeOutBounce(uIn)) * 0.85 * k : easeInCubic(gone) * 0.95 * k
      p.opacity = clamp01(1 - Math.pow(gone, 3.2))
      break
    case 'rise':
      p.dy = (entering ? away : -away) * 0.22 * k
      p.opacity = clamp01(1 - away)
      break
    case 'spin':
      p.rotation = travel * 180 * k
      p.scale = Math.max(0.08, 1 - 0.72 * away)
      p.opacity = clamp01(1 - Math.pow(gone, 2.2))
      break
    case 'flip_x':
      p.sx = Math.max(0.02, Math.cos(away * Math.PI * 0.48))
      p.opacity = clamp01(1 - Math.pow(gone, 3))
      break
    case 'flip_y':
      p.sy = Math.max(0.02, Math.cos(away * Math.PI * 0.48))
      p.opacity = clamp01(1 - Math.pow(gone, 3))
      break
    case 'swing': {
      const damp = Math.sin(away * Math.PI * 1.5) * 0.25 + away
      p.rotation = travel * 38 * k * clamp01(damp + 0.35)
      p.dx = travel * 0.14 * k
      p.opacity = clamp01(1 - Math.pow(gone, 2.8))
      break
    }
    case 'squash':
      if (entering) {
        const b = easeOutBack(uIn)
        const stretch = Math.sin(uIn * Math.PI) * 0.32 * k
        p.sx = Math.max(0.15, b + stretch)
        p.sy = Math.max(0.15, b - stretch * 0.65)
      } else {
        const stretch = easeInCubic(gone) * 0.45 * k
        p.sx = Math.max(0.1, 1 + stretch)
        p.sy = Math.max(0.05, 1 - gone * 0.85)
      }
      p.opacity = clamp01(1 - Math.pow(gone, 3.5))
      break
    case 'whip_blur':
      p.dx = travel * 0.65 * k
      p.scale = 1 + 0.18 * k * Math.sin(away * Math.PI * 0.5)
      p.blur = clamp01(away * 0.85 * k)
      p.opacity = clamp01(1 - Math.pow(gone, 2.5))
      break
    default:
      break
  }
  return p
}

export function evaluateLoopPose(rawKind: string, phase01: number, intensity = 1): MotionPose {
  const kind = normalizeMotionId(rawKind)
  if (!kind || kind === 'none') return restPose()
  let ph = Number.isFinite(phase01) ? phase01 % 1 : 0
  if (ph < 0) ph += 1
  const k = clamp(intensity, 0.05, 3)
  const theta = ph * Math.PI * 2
  const p = restPose()

  switch (kind) {
    case 'float':
      p.dy = Math.sin(theta) * 0.035 * k
      p.dx = Math.sin(theta * 0.5) * 0.008 * k
      break
    case 'pulse':
      p.scale = Math.max(0.2, 1 + Math.sin(theta) * 0.075 * k)
      break
    case 'heartbeat': {
      let beat = 0
      if (ph < 0.18) beat = Math.sin((ph / 0.18) * Math.PI) * 0.12
      else if (ph >= 0.24 && ph < 0.42) beat = Math.sin(((ph - 0.24) / 0.18) * Math.PI) * 0.085
      p.scale = Math.max(0.2, 1 + beat * k)
      break
    }
    case 'shake':
      p.dx = (Math.sin(theta * 3) * 0.018 + Math.cos(theta * 5) * 0.008) * k
      p.dy = (Math.cos(theta * 4) * 0.015 + Math.sin(theta * 6) * 0.006) * k
      p.rotation = Math.sin(theta * 3 + 0.6) * 2.2 * k
      break
    case 'sway':
      p.dx = Math.sin(theta) * 0.045 * k
      p.rotation = Math.sin(theta) * 4.5 * k
      break
    case 'spin_cw':
      p.rotation = ph * 360 * k
      break
    case 'bounce': {
      const b = Math.abs(Math.sin(theta))
      p.dy = -b * 0.075 * k
      const sq = (1 - b) * 0.08 * k
      p.sx = Math.max(0.4, 1 + sq)
      p.sy = Math.max(0.4, 1 - sq * 0.75)
      break
    }
    case 'jitter':
      p.dx = Math.sin(theta * 7) * 0.0075 * k
      p.dy = Math.cos(theta * 9 + 1.1) * 0.0075 * k
      p.rotation = Math.sin(theta * 6) * 1.1 * k
      break
    case 'pendulum':
      p.rotation = Math.sin(theta) * 11 * k
      p.dx = Math.sin(theta) * 0.024 * k
      break
    case 'flash':
      p.opacity = clamp01(1 - (0.5 - 0.5 * Math.cos(theta)) * 0.62 * clamp01(k))
      break
    case 'jelly': {
      const wave = Math.sin(theta * 2)
      p.sx = Math.max(0.4, 1 + wave * 0.11 * k)
      p.sy = Math.max(0.4, 1 - wave * 0.09 * k)
      p.rotation = Math.cos(theta) * 3 * k
      break
    }
    case 'orbit':
      p.dx = Math.cos(theta) * 0.036 * k
      p.dy = Math.sin(theta) * 0.026 * k
      break
    default:
      break
  }
  return p
}

export function evaluateClipMotion(
  motion: ClipMotion | undefined,
  localTimeSec: number,
  clipDurationSec: number
): MotionPose {
  if (!motion) return restPose()
  const dur = Math.max(1e-6, clipDurationSec)
  const t = clamp(localTimeSec, 0, dur)
  let out = restPose()

  if (motion.loop?.kind && motion.loop.kind !== 'none') {
    const speed = clamp(motion.loop.speed ?? 1, 0.1, 5)
    const period = 1.6 / speed
    const phase = (t / period) % 1
    out = composePoses(out, evaluateLoopPose(motion.loop.kind, phase, motion.loop.intensity ?? 1))
  }

  let inDur = motion.in?.kind && motion.in.kind !== 'none' ? Math.max(0.01, motion.in.duration ?? 0.45) : 0
  let outDur = motion.out?.kind && motion.out.kind !== 'none' ? Math.max(0.01, motion.out.duration ?? 0.45) : 0
  if (inDur + outDur > dur && inDur + outDur > 1e-6) {
    const ratio = dur / (inDur + outDur)
    inDur *= ratio
    outDur *= ratio
  }

  if (inDur > 1e-6 && t < inDur && motion.in) {
    const s = -1 + clamp01(t / inDur)
    out = composePoses(out, evaluateInOutPose(motion.in.kind, s, motion.in.intensity ?? 1))
  }
  if (outDur > 1e-6 && t > dur - outDur && motion.out) {
    const rem = Math.max(0, dur - t)
    const s = 1 - clamp01(rem / outDur)
    out = composePoses(out, evaluateInOutPose(motion.out.kind, s, motion.out.intensity ?? 1))
  }

  return out
}

export interface MotionCardSample {
  frames: MotionPose[]
  still: MotionPose
}

const cardSampleCache = new Map<string, MotionCardSample>()

/**
 * Pre-samples 30fps card poses directly from the engine math for hover / selected card playback.
 * Idle cards display an expressive `still` pose mid-travel so users can distinguish every move at a glance.
 */
export function sampleMotionCardFrames(
  slotType: 'in' | 'out' | 'loop',
  kind: string,
  fps = 30
): MotionCardSample {
  const cacheKey = `${slotType}:${kind}:${fps}`
  const cached = cardSampleCache.get(cacheKey)
  if (cached) return cached

  const frames: MotionPose[] = []
  if (slotType === 'loop') {
    const total = Math.max(24, Math.round(1.6 * fps))
    for (let i = 0; i < total; i++) {
      frames.push(evaluateLoopPose(kind, i / total, 1.0))
    }
    const sample: MotionCardSample = {
      frames,
      still: evaluateLoopPose(kind, 0.25, 1.0),
    }
    cardSampleCache.set(cacheKey, sample)
    return sample
  }

  // Entrance / Exit: play active move + brief rest dwell so loop reads cleanly on hover
  const moveFrames = Math.max(16, Math.round(0.65 * fps))
  const holdFrames = Math.max(8, Math.round(0.35 * fps))
  for (let i = 0; i < moveFrames; i++) {
    const u = i / (moveFrames - 1)
    const s = slotType === 'in' ? -1 + u : u
    frames.push(evaluateInOutPose(kind, s, 1.0))
  }
  for (let i = 0; i < holdFrames; i++) {
    frames.push(slotType === 'in' ? restPose() : evaluateInOutPose(kind, 1.0, 1.0))
  }
  const sample: MotionCardSample = {
    frames,
    still: evaluateInOutPose(kind, slotType === 'in' ? -0.45 : 0.45, 1.0),
  }
  cardSampleCache.set(cacheKey, sample)
  return sample
}
