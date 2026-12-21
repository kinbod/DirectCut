// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StudioIcon } from '../../components/Icons'
import { useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import type { Stage3DActor, Stage3DCamera } from '../studioTypes'

export interface Blocking2DActor {
  id: string
  name: string
  roleTag?: string
  x: number
  z: number
  yawDeg: number
  moveToX?: number
  moveToZ?: number
  gazeTargetId?: string
  color: string
}

export interface Blocking2DCamera {
  id: string
  label: string
  x: number
  z: number
  yawDeg: number
  focalMm: number
  heightM: number
  fovDeg: number
}

export interface Blocking2DState {
  widthM: number
  depthM: number
  actors: Blocking2DActor[]
  camera: Blocking2DCamera
}

export interface CoveragePlanOption {
  id: string
  nameEn: string
  nameZh: string
  category?: string
  shotCount: number
  defaultAspect?: string
  descriptionEn?: string
  descriptionZh?: string
}

export interface Stage2DBlockingPanelProps {
  initialBlocking?: Partial<Blocking2DState>
  stage3dActors?: Stage3DActor[]
  stage3dCamera?: Stage3DCamera
  coveragePlans?: CoveragePlanOption[]
  busy?: boolean
  lang?: UILanguage
  onBlockingChange?: (state: Blocking2DState, compiledPrompt: string) => void
  onSyncToStage3D?: (state: Blocking2DState, compiledPrompt: string) => Promise<void> | void
  onApplyCoveragePlan?: (planId: string, state: Blocking2DState) => Promise<void> | void
  onNotify?: (msg: string, err?: boolean) => void
}

const STAGE_SIZE_M = 8
const HALF_STAGE_M = STAGE_SIZE_M / 2
const SVG_SIZE = 380
const SVG_PAD = 30
const GRID_PX = SVG_SIZE - SVG_PAD * 2
const PX_PER_M = GRID_PX / STAGE_SIZE_M

const ACTOR_COLORS = ['#38bdf8', '#fb923c', '#34d399', '#a78bfa', '#f472b6', '#facc15']
const FOCAL_OPTIONS = [24, 35, 50, 85]

interface BuiltinCoverageMeta {
  id: string
  labelKey: StudioTranslationKey
  descKey: StudioTranslationKey
  shotCount: number
}

const BUILTIN_COVERAGE_PLANS: BuiltinCoverageMeta[] = [
  { id: 'dialogue_ots_pair', labelKey: 'v24BlkCovDialogueOtsPair', descKey: 'v24BlkCovDescDialogueOtsPair', shotCount: 3 },
  { id: 'three_way_standoff', labelKey: 'v24BlkCovThreeWayStandoff', descKey: 'v24BlkCovDescThreeWayStandoff', shotCount: 4 },
  { id: 'corridor_walk_and_talk', labelKey: 'v24BlkCovCorridorWalkTalk', descKey: 'v24BlkCovDescCorridorWalkTalk', shotCount: 3 },
  { id: 'reveal_push_in', labelKey: 'v24BlkCovRevealPushIn', descKey: 'v24BlkCovDescRevealPushIn', shotCount: 3 },
  { id: 'table_negotiation', labelKey: 'v24BlkCovTableNegotiation', descKey: 'v24BlkCovDescTableNegotiation', shotCount: 4 },
  { id: 'chase_intercept', labelKey: 'v24BlkCovChaseIntercept', descKey: 'v24BlkCovDescChaseIntercept', shotCount: 3 },
  { id: 'solo_monologue_arc', labelKey: 'v24BlkCovSoloMonologueArc', descKey: 'v24BlkCovDescSoloMonologueArc', shotCount: 3 },
  { id: 'doorway_entrance_hook', labelKey: 'v24BlkCovDoorwayEntranceHook', descKey: 'v24BlkCovDescDoorwayEntranceHook', shotCount: 3 },
  { id: 'product_hero_tvc', labelKey: 'v24BlkCovProductHeroTvc', descKey: 'v24BlkCovDescProductHeroTvc', shotCount: 3 },
  { id: 'stage_performance_cut', labelKey: 'v24BlkCovStagePerformanceCut', descKey: 'v24BlkCovDescStagePerformanceCut', shotCount: 4 },
  { id: 'martial_clash_exchange', labelKey: 'v24BlkCovMartialClashExchange', descKey: 'v24BlkCovDescMartialClashExchange', shotCount: 4 },
  { id: 'cliffhanger_exit', labelKey: 'v24BlkCovCliffhangerExit', descKey: 'v24BlkCovDescCliffhangerExit', shotCount: 3 }
]

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}

function focalToFovDeg(focalMm: number): number {
  // Horizontal FOV on 36mm full-frame sensor
  const rad = 2 * Math.atan(36 / (2 * Math.max(12, focalMm)))
  return Math.round((rad * 180) / Math.PI)
}

function worldToSvg(x: number, z: number): { sx: number; sy: number } {
  return {
    sx: SVG_PAD + (x + HALF_STAGE_M) * PX_PER_M,
    sy: SVG_PAD + (z + HALF_STAGE_M) * PX_PER_M
  }
}

function svgToWorld(sx: number, sy: number): { x: number; z: number } {
  return {
    x: round2(clamp((sx - SVG_PAD) / PX_PER_M - HALF_STAGE_M, -HALF_STAGE_M + 0.2, HALF_STAGE_M - 0.2)),
    z: round2(clamp((sy - SVG_PAD) / PX_PER_M - HALF_STAGE_M, -HALF_STAGE_M + 0.2, HALF_STAGE_M - 0.2))
  }
}

function computeAxisSide(a: Blocking2DActor, b: Blocking2DActor, cam: Blocking2DCamera): number {
  const vx = b.x - a.x
  const vz = b.z - a.z
  const len = Math.hypot(vx, vz)
  if (len < 0.15) return 0
  const cross = vx * (cam.z - a.z) - vz * (cam.x - a.x)
  const signedDist = cross / len
  if (Math.abs(signedDist) < 0.22) return 0
  return signedDist >= 0 ? 1 : -1
}

function evaluateActorScreenPlacement(
  actor: Blocking2DActor,
  cam: Blocking2DCamera
): { zoneEn: string; zoneZh: string; depthEn: string; depthZh: string; dist: number; inFrustum: boolean } {
  const rad = (cam.yawDeg * Math.PI) / 180
  // yaw=0 faces north (-Z), yaw=90 faces east (+X)
  const fwdX = Math.sin(rad)
  const fwdZ = -Math.cos(rad)
  const rightX = Math.cos(rad)
  const rightZ = Math.sin(rad)

  const dx = actor.x - cam.x
  const dz = actor.z - cam.z
  const localFwd = dx * fwdX + dz * fwdZ
  const localRight = dx * rightX + dz * rightZ
  const dist = Math.hypot(dx, dz)

  const halfFovRad = ((cam.fovDeg || focalToFovDeg(cam.focalMm)) * 0.5 * Math.PI) / 180
  const angle = Math.atan2(localRight, localFwd)
  const inFrustum = localFwd > 0.25 && Math.abs(angle) <= halfFovRad
  const norm = localFwd > 0.1 ? localRight / (localFwd * Math.tan(halfFovRad)) : localRight >= 0 ? 2 : -2

  let zoneEn = 'center'
  let zoneZh = 'center'
  if (norm < -0.55) {
    zoneEn = 'screen-left'
    zoneZh = 'left'
  } else if (norm < -0.18) {
    zoneEn = 'center-left'
    zoneZh = 'center-left'
  } else if (norm <= 0.18) {
    zoneEn = 'center'
    zoneZh = 'center'
  } else if (norm <= 0.55) {
    zoneEn = 'center-right'
    zoneZh = 'center-right'
  } else {
    zoneEn = 'screen-right'
    zoneZh = 'right'
  }

  let depthEn = 'midground'
  let depthZh = 'midground'
  if (localFwd < 2.0) {
    depthEn = 'foreground'
    depthZh = 'foreground'
  } else if (localFwd > 4.5) {
    depthEn = 'background'
    depthZh = 'background'
  }

  return { zoneEn, zoneZh, depthEn, depthZh, dist: round2(dist), inFrustum }
}

function compileBlockingPrompt(state: Blocking2DState, axis180Ok: boolean): string {
  const { camera, actors } = state
  const parts: string[] = [
    `${camera.focalMm}mm lens (${camera.fovDeg}deg FOV), camera at (${camera.x.toFixed(1)}m, ${camera.z.toFixed(1)}m) aiming ${Math.round(camera.yawDeg)}deg`
  ]
  for (const actor of actors) {
    const p = evaluateActorScreenPlacement(actor, camera)
    const vis = p.inFrustum ? 'in frame' : 'just off frame'
    const moveClause =
      actor.moveToX !== undefined && actor.moveToZ !== undefined
        ? `, moving toward (${actor.moveToX.toFixed(1)}m, ${actor.moveToZ.toFixed(1)}m)`
        : ''
    const gazeTarget = actor.gazeTargetId ? actors.find((a) => a.id === actor.gazeTargetId) : undefined
    const gazeClause = gazeTarget ? `, gazing toward ${gazeTarget.name}` : ''
    parts.push(
      `${actor.name} placed ${p.zoneEn} in ${p.depthEn} (${p.dist.toFixed(1)}m, facing ${Math.round(actor.yawDeg)}deg, ${vis}${moveClause}${gazeClause})`
    )
  }
  parts.push(axis180Ok ? 'consistent 180-degree camera axis' : 'camera crosses 180-degree line for reverse tension')
  return parts.join('; ') + '.'
}

function createDefaultBlocking(
  defaultActorA: string,
  defaultActorB: string,
  stage3dActors?: Stage3DActor[],
  stage3dCamera?: Stage3DCamera
): Blocking2DState {
  const actors: Blocking2DActor[] =
    stage3dActors && stage3dActors.length > 0
      ? stage3dActors.slice(0, 6).map((a, idx) => ({
          id: a.id || `actor-${idx + 1}`,
          name: a.name || `Actor ${idx + 1}`,
          roleTag: a.role,
          x: round2(clamp(a.position[0], -3.6, 3.6)),
          z: round2(clamp(a.position[2], -3.6, 3.6)),
          yawDeg: Math.round(((a.rotationY * 180) / Math.PI) % 360),
          color: a.color || ACTOR_COLORS[idx % ACTOR_COLORS.length]
        }))
      : [
          {
            id: 'actor-a',
            name: defaultActorA,
            roleTag: 'Lead',
            x: -1.4,
            z: -0.6,
            yawDeg: 115,
            moveToX: -0.4,
            moveToZ: -0.2,
            gazeTargetId: 'actor-b',
            color: ACTOR_COLORS[0]
          },
          {
            id: 'actor-b',
            name: defaultActorB,
            roleTag: 'Counterpart',
            x: 1.5,
            z: -0.9,
            yawDeg: 245,
            gazeTargetId: 'actor-a',
            color: ACTOR_COLORS[1]
          }
        ]

  const focalMm = stage3dCamera?.lensMm || 35
  const camera: Blocking2DCamera = stage3dCamera
    ? {
        id: stage3dCamera.id || 'cam-main',
        label: stage3dCamera.name || 'Cam A',
        x: round2(clamp(stage3dCamera.position[0], -3.8, 3.8)),
        z: round2(clamp(stage3dCamera.position[2], -3.8, 3.8)),
        yawDeg: Math.round(
          (Math.atan2(stage3dCamera.target[0] - stage3dCamera.position[0], -(stage3dCamera.target[2] - stage3dCamera.position[2])) * 180) /
            Math.PI
        ),
        focalMm,
        heightM: round2(clamp(stage3dCamera.position[1], 0.4, 3.5)),
        fovDeg: stage3dCamera.fov || focalToFovDeg(focalMm)
      }
    : {
        id: 'cam-main',
        label: 'Cam A',
        x: -0.3,
        z: 2.9,
        yawDeg: 6,
        focalMm: 35,
        heightM: 1.55,
        fovDeg: focalToFovDeg(35)
      }

  return { widthM: STAGE_SIZE_M, depthM: STAGE_SIZE_M, actors, camera }
}

type DragTarget =
  | { kind: 'actor'; id: string }
  | { kind: 'moveTarget'; id: string }
  | { kind: 'camera' }

export const Stage2DBlockingPanel: React.FC<Stage2DBlockingPanelProps> = ({
  initialBlocking,
  stage3dActors,
  stage3dCamera,
  coveragePlans,
  busy = false,
  lang,
  onBlockingChange,
  onSyncToStage3D,
  onApplyCoveragePlan,
  onNotify
}) => {
  const { t, isZh } = useStudioI18n(lang)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const dragRef = useRef<DragTarget | null>(null)

  const [state, setState] = useState<Blocking2DState>(() => {
    const base = createDefaultBlocking(
      t('v24BlkDefaultActorA'),
      t('v24BlkDefaultActorB'),
      stage3dActors,
      stage3dCamera
    )
    if (!initialBlocking) return base
    return {
      widthM: initialBlocking.widthM ?? base.widthM,
      depthM: initialBlocking.depthM ?? base.depthM,
      actors: initialBlocking.actors && initialBlocking.actors.length > 0 ? initialBlocking.actors : base.actors,
      camera: initialBlocking.camera ?? base.camera
    }
  })

  const [selectedActorId, setSelectedActorId] = useState<string>(() => state.actors[0]?.id ?? '')
  const [lockedAxisSide, setLockedAxisSide] = useState<number>(() =>
    state.actors.length >= 2 ? computeAxisSide(state.actors[0], state.actors[1], state.camera) || 1 : 1
  )
  const [coveragePlanId, setCoveragePlanId] = useState<string>(BUILTIN_COVERAGE_PLANS[0].id)
  const [syncing, setSyncing] = useState(false)
  const [applyingCoverage, setApplyingCoverage] = useState(false)

  const resolvedCoverageOptions = useMemo(() => {
    if (coveragePlans && coveragePlans.length > 0) {
      return coveragePlans.map((p) => ({
        id: p.id,
        label: isZh ? p.nameZh : p.nameEn,
        desc: isZh ? p.descriptionZh || '' : p.descriptionEn || '',
        shotCount: p.shotCount
      }))
    }
    return BUILTIN_COVERAGE_PLANS.map((p) => ({
      id: p.id,
      label: t(p.labelKey),
      desc: t(p.descKey),
      shotCount: p.shotCount
    }))
  }, [coveragePlans, isZh, t])

  const selectedCoverage = useMemo(
    () => resolvedCoverageOptions.find((o) => o.id === coveragePlanId) ?? resolvedCoverageOptions[0],
    [resolvedCoverageOptions, coveragePlanId]
  )

  const currentAxisSide = useMemo(() => {
    if (state.actors.length < 2) return 0
    return computeAxisSide(state.actors[0], state.actors[1], state.camera)
  }, [state.actors, state.camera])

  const axis180Ok = currentAxisSide === 0 || lockedAxisSide === 0 || currentAxisSide === lockedAxisSide
  const compiledPrompt = useMemo(() => compileBlockingPrompt(state, axis180Ok), [state, axis180Ok])

  useEffect(() => {
    onBlockingChange?.(state, compiledPrompt)
  }, [state, compiledPrompt, onBlockingChange])

  const selectedActor = useMemo(
    () => state.actors.find((a) => a.id === selectedActorId) ?? state.actors[0] ?? null,
    [state.actors, selectedActorId]
  )

  const getPointerWorld = useCallback((e: React.PointerEvent<SVGElement>) => {
    const svg = svgRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_SIZE
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_SIZE
    return svgToWorld(sx, sy)
  }, [])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const target = dragRef.current
      if (!target) return
      const w = getPointerWorld(e)
      if (!w) return
      setState((prev) => {
        if (target.kind === 'camera') {
          return { ...prev, camera: { ...prev.camera, x: w.x, z: w.z } }
        }
        return {
          ...prev,
          actors: prev.actors.map((a) => {
            if (a.id !== target.id) return a
            if (target.kind === 'actor') return { ...a, x: w.x, z: w.z }
            return { ...a, moveToX: w.x, moveToZ: w.z }
          })
        }
      })
    },
    [getPointerWorld]
  )

  const handlePointerUp = useCallback(() => {
    dragRef.current = null
  }, [])

  const startDrag = useCallback((target: DragTarget, e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation()
    dragRef.current = target
    if (target.kind === 'actor' || target.kind === 'moveTarget') {
      setSelectedActorId(target.id)
    }
    try {
      svgRef.current?.setPointerCapture(e.pointerId)
    } catch {
      // Ignore synthetic pointer events without active capture id
    }
  }, [])

  const handleAddActor = () => {
    setState((prev) => {
      if (prev.actors.length >= 6) return prev
      const idx = prev.actors.length
      const next: Blocking2DActor = {
        id: `actor-${Date.now().toString(36)}-${idx}`,
        name: t('v24BlkDefaultActorNew', { n: idx + 1 }),
        x: round2(((idx % 3) - 1) * 1.4),
        z: round2(-1.2 + Math.floor(idx / 3) * 1.4),
        yawDeg: 180,
        color: ACTOR_COLORS[idx % ACTOR_COLORS.length]
      }
      setSelectedActorId(next.id)
      return { ...prev, actors: [...prev.actors, next] }
    })
  }

  const handleReset = () => {
    const next = createDefaultBlocking(t('v24BlkDefaultActorA'), t('v24BlkDefaultActorB'))
    setState(next)
    setSelectedActorId(next.actors[0]?.id ?? '')
    setLockedAxisSide(computeAxisSide(next.actors[0], next.actors[1], next.camera) || 1)
  }

  const handleLockAxis = () => {
    if (currentAxisSide !== 0) {
      setLockedAxisSide(currentAxisSide)
      onNotify?.(t('v24BlkAxisLockedToast'))
    }
  }

  const handleSync3D = async () => {
    setSyncing(true)
    try {
      if (onSyncToStage3D) {
        await onSyncToStage3D(state, compiledPrompt)
      }
      onNotify?.(t('v24BlkSyncedToast'))
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : String(err), true)
    } finally {
      setSyncing(false)
    }
  }

  const handleApplyCoverage = async () => {
    setApplyingCoverage(true)
    try {
      if (onApplyCoveragePlan) {
        await onApplyCoveragePlan(coveragePlanId, state)
      }
      onNotify?.(t('v24BlkCoverageAppliedToast', { name: selectedCoverage?.label ?? coveragePlanId }))
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : String(err), true)
    } finally {
      setApplyingCoverage(false)
    }
  }

  const updateSelectedActor = (patch: Partial<Blocking2DActor>) => {
    if (!selectedActor) return
    setState((prev) => ({
      ...prev,
      actors: prev.actors.map((a) => (a.id === selectedActor.id ? { ...a, ...patch } : a))
    }))
  }

  // Camera FOV wedge geometry
  const camSvg = worldToSvg(state.camera.x, state.camera.z)
  const camRad = (state.camera.yawDeg * Math.PI) / 180
  const halfFovRad = (state.camera.fovDeg * 0.5 * Math.PI) / 180
  const coneLenPx = 5.4 * PX_PER_M
  const leftX = camSvg.sx + Math.sin(camRad - halfFovRad) * coneLenPx
  const leftY = camSvg.sy - Math.cos(camRad - halfFovRad) * coneLenPx
  const rightX = camSvg.sx + Math.sin(camRad + halfFovRad) * coneLenPx
  const rightY = camSvg.sy - Math.cos(camRad + halfFovRad) * coneLenPx
  const fovPath = `M ${camSvg.sx} ${camSvg.sy} L ${leftX} ${leftY} A ${coneLenPx} ${coneLenPx} 0 0 1 ${rightX} ${rightY} Z`

  const gridLines = useMemo(() => Array.from({ length: STAGE_SIZE_M + 1 }, (_, i) => i - HALF_STAGE_M), [])
  const axisLine =
    state.actors.length >= 2
      ? {
          p1: worldToSvg(state.actors[0].x, state.actors[0].z),
          p2: worldToSvg(state.actors[1].x, state.actors[1].z)
        }
      : null

  return (
    <section
      data-testid="panel-v24-blocking-2d"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: 12,
        background: 'var(--panel)',
        border: '1px solid var(--stroke)',
        borderRadius: 10,
        color: 'var(--text)',
        minWidth: 0
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
            <StudioIcon name="compass" size={14} style={{ color: 'var(--accent)' }} />
            <span>{t('v24BlkTitle')}</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{t('v24BlkSubtitle')}</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span
            data-testid="badge-v24-axis-180"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '3px 8px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 600,
              border: `1px solid ${axis180Ok ? 'color-mix(in srgb, var(--green) 42%, transparent)' : 'color-mix(in srgb, var(--red) 45%, transparent)'}`,
              background: axis180Ok ? 'var(--green-soft)' : 'var(--red-soft)',
              color: axis180Ok ? 'var(--green)' : 'var(--red)'
            }}
          >
            <StudioIcon name={axis180Ok ? 'check' : 'alert'} size={11} />
            <span>{axis180Ok ? t('v24BlkAxisOk') : t('v24BlkAxisWarn')}</span>
          </span>
          {!axis180Ok && (
            <button type="button" className="btn btn-xs" onClick={handleLockAxis}>
              {t('v24BlkAxisLockBtn')}
            </button>
          )}
          <button type="button" className="btn btn-xs" onClick={handleAddActor} disabled={state.actors.length >= 6}>
            <StudioIcon name="plus" size={11} /> {t('v24BlkAddActorBtn')}
          </button>
          <button type="button" className="btn btn-xs" onClick={handleReset}>
            <StudioIcon name="refresh" size={11} /> {t('v24BlkResetBtn')}
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(280px, 390px) minmax(240px, 1fr)',
          gap: 12,
          alignItems: 'start'
        }}
      >
        {/* Interactive 8m x 8m SVG Floor */}
        <div
          style={{
            background: 'var(--bg)',
            border: '1px solid var(--stroke)',
            borderRadius: 10,
            padding: 8,
            display: 'flex',
            flexDirection: 'column',
            gap: 6
          }}
        >
          <svg
            ref={svgRef}
            data-testid="canvas-v24-floor-8m"
            role="application"
            aria-label={t('v24BlkFloorAria')}
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              touchAction: 'none',
              userSelect: 'none',
              cursor: dragRef.current ? 'grabbing' : 'default'
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <radialGradient id="v24StageFloorDisc" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="var(--raised)" stopOpacity="0.85" />
                <stop offset="100%" stopColor="var(--panel)" stopOpacity="0.35" />
              </radialGradient>
              <linearGradient id="v24CamFovGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.04" />
              </linearGradient>
              <marker id="v24MoveArrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="var(--text-dim)" />
              </marker>
            </defs>

            {/* Circular stage backdrop */}
            <circle
              cx={SVG_SIZE / 2}
              cy={SVG_SIZE / 2}
              r={GRID_PX / 2}
              fill="url(#v24StageFloorDisc)"
              stroke="var(--stroke)"
              strokeWidth="1"
            />

            {/* 1m Grid */}
            {gridLines.map((m) => {
              const pX = worldToSvg(m, 0).sx
              const pY = worldToSvg(0, m).sy
              const isAxis = m === 0
              return (
                <g key={m}>
                  <line
                    x1={pX}
                    y1={SVG_PAD}
                    x2={pX}
                    y2={SVG_SIZE - SVG_PAD}
                    stroke={isAxis ? 'var(--stroke)' : 'var(--hairline)'}
                    strokeWidth={isAxis ? 1.4 : 1}
                  />
                  <line
                    x1={SVG_PAD}
                    y1={pY}
                    x2={SVG_SIZE - SVG_PAD}
                    y2={pY}
                    stroke={isAxis ? 'var(--stroke)' : 'var(--hairline)'}
                    strokeWidth={isAxis ? 1.4 : 1}
                  />
                  {m % 2 === 0 && (
                    <>
                      <text x={pX} y={SVG_SIZE - 10} textAnchor="middle" fontSize="9" fill="var(--text-faint)">
                        {m}m
                      </text>
                      <text x={14} y={pY + 3} textAnchor="middle" fontSize="9" fill="var(--text-faint)">
                        {m}
                      </text>
                    </>
                  )}
                </g>
              )
            })}

            {/* Outer 8x8 frame */}
            <rect
              x={SVG_PAD}
              y={SVG_PAD}
              width={GRID_PX}
              height={GRID_PX}
              rx={6}
              fill="none"
              stroke="var(--stroke)"
              strokeWidth="1.2"
            />

            {/* 180-degree Axis line between primary two actors */}
            {axisLine && (
              <line
                x1={axisLine.p1.sx}
                y1={axisLine.p1.sy}
                x2={axisLine.p2.sx}
                y2={axisLine.p2.sy}
                stroke={axis180Ok ? 'var(--green)' : 'var(--red)'}
                strokeWidth="1.2"
                strokeDasharray="4 4"
                opacity="0.7"
              />
            )}

            {/* Camera FOV Cone */}
            <path
              d={fovPath}
              fill="url(#v24CamFovGrad)"
              stroke="var(--accent)"
              strokeOpacity="0.55"
              strokeWidth="1.1"
              style={{ pointerEvents: 'none' }}
            />

            {/* Actors movement vectors + draggable discs */}
            {state.actors.map((actor) => {
              const p = worldToSvg(actor.x, actor.z)
              const placement = evaluateActorScreenPlacement(actor, state.camera)
              const isSelected = selectedActor?.id === actor.id
              const yawRad = (actor.yawDeg * Math.PI) / 180
              const arrowX = p.sx + Math.sin(yawRad) * 18
              const arrowY = p.sy - Math.cos(yawRad) * 18
              const moveTarget =
                actor.moveToX !== undefined && actor.moveToZ !== undefined
                  ? worldToSvg(actor.moveToX, actor.moveToZ)
                  : null

              return (
                <g key={actor.id}>
                  {moveTarget && (
                    <>
                      <line
                        x1={p.sx}
                        y1={p.sy}
                        x2={moveTarget.sx}
                        y2={moveTarget.sy}
                        stroke={actor.color}
                        strokeWidth="1.6"
                        strokeDasharray="5 4"
                        markerEnd="url(#v24MoveArrow)"
                        opacity="0.85"
                      />
                      <g
                        data-testid={`handle-v24-move-${actor.id}`}
                        style={{ cursor: 'grab' }}
                        onPointerDown={(e) => startDrag({ kind: 'moveTarget', id: actor.id }, e)}
                      >
                        <rect
                          x={moveTarget.sx - 6}
                          y={moveTarget.sy - 6}
                          width={12}
                          height={12}
                          rx={2}
                          transform={`rotate(45 ${moveTarget.sx} ${moveTarget.sy})`}
                          fill="var(--sheet)"
                          stroke={actor.color}
                          strokeWidth="1.8"
                        />
                      </g>
                    </>
                  )}

                  <g
                    data-testid={`actor-v24-disc-${actor.id}`}
                    style={{ cursor: 'grab' }}
                    onPointerDown={(e) => startDrag({ kind: 'actor', id: actor.id }, e)}
                  >
                    {isSelected && (
                      <circle cx={p.sx} cy={p.sy} r={18} fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeDasharray="3 2" />
                    )}
                    {/* Facing arrow */}
                    <line x1={p.sx} y1={p.sy} x2={arrowX} y2={arrowY} stroke={actor.color} strokeWidth="2.4" strokeLinecap="round" />
                    <circle cx={arrowX} cy={arrowY} r={2.6} fill={actor.color} />
                    {/* Actor disc */}
                    <circle
                      cx={p.sx}
                      cy={p.sy}
                      r={12}
                      fill={actor.color}
                      fillOpacity={placement.inFrustum ? 0.92 : 0.45}
                      stroke="var(--sheet)"
                      strokeWidth="2"
                    />
                    <text
                      x={p.sx}
                      y={p.sy + 3.5}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#0b1120"
                      style={{ pointerEvents: 'none' }}
                    >
                      {actor.name.slice(0, 2)}
                    </text>
                    <text
                      x={p.sx}
                      y={p.sy + 26}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill="var(--text)"
                      style={{ pointerEvents: 'none' }}
                    >
                      {actor.name}
                    </text>
                  </g>
                </g>
              )
            })}

            {/* Draggable Camera Node */}
            <g
              data-testid="handle-v24-camera"
              transform={`translate(${camSvg.sx}, ${camSvg.sy}) rotate(${state.camera.yawDeg})`}
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => startDrag({ kind: 'camera' }, e)}
            >
              <polygon points="0,-13 10,8 -10,8" fill="var(--accent)" stroke="var(--sheet)" strokeWidth="1.8" />
              <circle cx="0" cy="0" r="3" fill="var(--sheet)" />
            </g>
            <text
              x={camSvg.sx}
              y={camSvg.sy + 22}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fill="var(--accent)"
              style={{ pointerEvents: 'none' }}
            >
              {`${state.camera.label} · ${state.camera.focalMm}mm`}
            </text>
          </svg>
          <div style={{ fontSize: 10.5, color: 'var(--text-faint)', textAlign: 'center' }}>{t('v24BlkDragHint')}</div>
        </div>

        {/* Right Controls & Live Prompt */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
          {/* Camera Controls */}
          <div
            style={{
              background: 'var(--sheet)',
              border: '1px solid var(--hairline)',
              borderRadius: 8,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <StudioIcon name="camera" size={12} style={{ color: 'var(--accent)' }} />
                {t('v24BlkCameraLabel')}
              </span>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                {`(${state.camera.x.toFixed(1)}m, ${state.camera.z.toFixed(1)}m) · ${state.camera.fovDeg}°`}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{t('v24BlkFocalLabel')}</span>
              {FOCAL_OPTIONS.map((mm) => (
                <button
                  key={mm}
                  type="button"
                  className={`pill-btn ${state.camera.focalMm === mm ? 'active' : ''}`}
                  style={{ fontSize: 10.5, padding: '2px 8px' }}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      camera: { ...prev.camera, focalMm: mm, fovDeg: focalToFovDeg(mm) }
                    }))
                  }
                >
                  {mm}mm
                </button>
              ))}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--text-dim)' }}>
              <span style={{ minWidth: 58 }}>{t('v24BlkYawLabel')}</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={state.camera.yawDeg}
                style={{ flex: 1, accentColor: 'var(--accent)' }}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    camera: { ...prev.camera, yawDeg: Number(e.target.value) }
                  }))
                }
              />
              <span className="mono" style={{ minWidth: 38, textAlign: 'right' }}>{`${state.camera.yawDeg}°`}</span>
            </label>
          </div>

          {/* Selected Actor Inspector */}
          {selectedActor ? (
            <div
              style={{
                background: 'var(--sheet)',
                border: '1px solid var(--hairline)',
                borderRadius: 8,
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 7
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: selectedActor.color }} />
                  {`${t('v24BlkSelectedActor')}: ${selectedActor.name}`}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: evaluateActorScreenPlacement(selectedActor, state.camera).inFrustum
                      ? 'var(--green-soft)'
                      : 'var(--raised)',
                    color: evaluateActorScreenPlacement(selectedActor, state.camera).inFrustum
                      ? 'var(--green)'
                      : 'var(--text-faint)'
                  }}
                >
                  {evaluateActorScreenPlacement(selectedActor, state.camera).inFrustum
                    ? t('v24BlkInFrustum')
                    : t('v24BlkOutFrustum')}
                </span>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--text-dim)' }}>
                <span style={{ minWidth: 58 }}>{t('v24BlkYawLabel')}</span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={((selectedActor.yawDeg % 360) + 360) % 360}
                  style={{ flex: 1, accentColor: selectedActor.color }}
                  onChange={(e) => updateSelectedActor({ yawDeg: Number(e.target.value) })}
                />
                <span className="mono" style={{ minWidth: 38, textAlign: 'right' }}>
                  {`${((selectedActor.yawDeg % 360) + 360) % 360}°`}
                </span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedActor.moveToX !== undefined && selectedActor.moveToZ !== undefined}
                    onChange={(e) => {
                      if (e.target.checked) {
                        updateSelectedActor({
                          moveToX: round2(clamp(selectedActor.x + 1.0, -3.6, 3.6)),
                          moveToZ: round2(clamp(selectedActor.z + 0.4, -3.6, 3.6))
                        })
                      } else {
                        updateSelectedActor({ moveToX: undefined, moveToZ: undefined })
                      }
                    }}
                  />
                  <span>{t('v24BlkMoveToggle')}</span>
                </label>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-dim)', marginLeft: 'auto' }}>
                  <span>{t('v24BlkGazeLabel')}</span>
                  <select
                    className="input"
                    style={{ fontSize: 11, padding: '2px 6px', height: 24 }}
                    value={selectedActor.gazeTargetId ?? ''}
                    onChange={(e) => updateSelectedActor({ gazeTargetId: e.target.value || undefined })}
                  >
                    <option value="">{t('v24BlkGazeNone')}</option>
                    {state.actors
                      .filter((a) => a.id !== selectedActor.id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 11, color: 'var(--text-faint)', padding: 10 }}>{t('v24BlkNoActors')}</div>
          )}

          {/* Live Compiled Prompt Preview */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)' }}>{t('v24BlkPromptLabel')}</div>
            <div
              data-testid="preview-v24-blocking-prompt"
              className="mono"
              style={{
                fontSize: 11,
                lineHeight: 1.45,
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--bg)',
                border: '1px solid var(--stroke)',
                color: 'var(--text)',
                minHeight: 56,
                maxHeight: 96,
                overflowY: 'auto'
              }}
            >
              {compiledPrompt}
            </div>
            <button
              type="button"
              className="btn btn-xs btn-accent"
              data-testid="btn-v24-sync-stage3d"
              disabled={busy || syncing}
              onClick={() => void handleSync3D()}
              style={{ alignSelf: 'flex-start' }}
            >
              <StudioIcon name="cube" size={12} />
              <span>{syncing ? t('v24BlkSyncing') : t('v24BlkSync3dBtn')}</span>
            </button>
          </div>

          {/* 12 Classic Coverage Plans */}
          <div
            style={{
              background: 'var(--sheet)',
              border: '1px solid var(--hairline)',
              borderRadius: 8,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 6
            }}
          >
            <label htmlFor="select-v24-coverage-plan" style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)' }}>
              {t('v24BlkCoverageLabel')}
            </label>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                id="select-v24-coverage-plan"
                data-testid="select-v24-coverage-plan"
                className="input"
                value={coveragePlanId}
                onChange={(e) => setCoveragePlanId(e.target.value)}
                style={{ flex: 1, minWidth: 180, fontSize: 11.5, padding: '4px 8px', height: 28 }}
              >
                {resolvedCoverageOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {`${opt.label} (${t('v24BlkShotsUnit', { n: opt.shotCount })})`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-xs"
                data-testid="btn-v24-apply-coverage"
                disabled={busy || applyingCoverage}
                onClick={() => void handleApplyCoverage()}
              >
                <StudioIcon name="layers" size={12} />
                <span>{applyingCoverage ? t('v24BlkApplying') : t('v24BlkApplyCoverageBtn')}</span>
              </button>
            </div>
            {selectedCoverage?.desc && (
              <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{selectedCoverage.desc}</div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
