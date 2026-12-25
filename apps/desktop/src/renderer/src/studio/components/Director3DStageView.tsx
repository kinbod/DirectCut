// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildMediaUrl,
  getStage3DPresetSummaries,
  type ScultaBuildResult,
  type Stage3DActor,
  type Stage3DActorPose,
  type Stage3DCamera,
  type Stage3DProp,
  type Stage3DSceneState,
  type StudioAsset,
  type StudioShot
} from '../studioTypes'
import { useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
import { PromptTextarea } from '../../components/PromptInput'
import { StageToolbar } from '../../shell/StageToolbar'
import { Stage2DBlockingPanel } from './Stage2DBlockingPanel'
import {
  applyCameraFramingPreset,
  compileStage3DToH3Prompt,
  computeOrbitEye,
  createPresetSceneState,
  getActorColorPalette,
  getActorPoseOptions,
  getStage3DLightingPresets,
  lensMmToFovDeg,
  makeCameraBasis,
  parseGlbArrayBuffer,
  pickStage3DEntity,
  renderStage3DCanvas,
  screenToGroundPlane,
  type CameraBasis,
  type Stage3DAspectRatio,
  type Stage3DFocalLength,
  type Stage3DGlbPlacement,
  type Stage3DOrbitView,
  type Stage3DPresetId,
  type Stage3DShotFraming
} from './stage3dEngine'
import '../styles/studio-workbenches-b.css'

interface Director3DStageViewProps {
  initialStage3d?: Stage3DSceneState
  shots: StudioShot[]
  assets?: StudioAsset[]
  selectedShotId: string
  busy: boolean
  onRefreshState: () => Promise<void>
  onSyncShotPrompt: (shotId: string, prompt: string) => Promise<void>
  onOpenShotInVideo: (shotId: string) => void
  onNotify: (msg: string, err?: boolean) => void
  topBanner?: React.ReactNode
  lang?: UILanguage
}

const SCULTA_PRESETS: Array<{ id: string; labelKey: StudioTranslationKey; code: string }> = [
  {
    id: 'cyber_street_lamp',
    labelKey: 's3dScultaStreetLamp',
    code: 'cyl(0.12, 3.6, segs=12, at=(0,1.8,0)) | mat("pole", color=(0.35,0.42,0.52), metallic=0.8)\nbox(0.85, 0.22, 0.14, at=(0.35,3.5,0)) | mat("arm", color=(0.22,0.8,0.95), metallic=0.3)\nbox(0.32, 0.48, 0.1, at=(0.68,3.35,0)) | mat("lamp", color=(0.95,0.3,0.72), metallic=0.1)'
  },
  {
    id: 'scifi_airlock_door',
    labelKey: 's3dScultaAirlockDoor',
    code: 'arch(2.2, 2.8, 0.45, at=(0,0,0)) | mat("frame", color=(0.48,0.55,0.65), metallic=0.7)\nbox(0.35, 0.35, 2.4, at=(-1.25,1.2,0)) | mat("ribL", color=(0.25,0.68,0.95), metallic=0.6)\nbox(0.35, 0.35, 2.4, at=(1.25,1.2,0)) | mat("ribR", color=(0.25,0.68,0.95), metallic=0.6)'
  },
  {
    id: 'tang_pavilion_base',
    labelKey: 's3dScultaTangPavilion',
    code: 'box(3.4, 3.4, 0.32, at=(0,0.16,0)) | mat("stone", color=(0.48,0.45,0.42), roughness=0.8)\npillar(0.16, 2.8, at=(-1.3,1.5,1.3)) | mat("col1", color=(0.74,0.14,0.14))\npillar(0.16, 2.8, at=(1.3,1.5,1.3)) | mat("col2", color=(0.74,0.14,0.14))\nbox(3.2, 3.2, 0.25, at=(0,2.95,0)) | mat("roof", color=(0.25,0.22,0.24))'
  },
  {
    id: 'hero_prop_pedestal',
    labelKey: 's3dScultaHeroPedestal',
    code: 'cyl(0.95, 0.24, segs=16, at=(0,0.12,0)) | mat("base", color=(0.2,0.24,0.3))\ncyl(0.62, 0.9, segs=16, at=(0,0.68,0)) | mat("pedestal", color=(0.82,0.65,0.32), metallic=0.7)\nsphere(0.32, segs=14, at=(0,1.48,0)) | mat("orb", color=(0.24,0.78,0.98), metallic=0.4)'
  },
  {
    id: 'interior_stage_room',
    labelKey: 's3dScultaStageRoom',
    code: 'box(1.8, 0.9, 0.08, at=(0,0.78,0)) | mat("tabletop", color=(0.56,0.4,0.26))\ncyl(0.06, 0.76, segs=8, at=(-0.75,0.38,-0.32)) | mat("leg1", color=(0.2,0.22,0.25))\ncyl(0.06, 0.76, segs=8, at=(0.75,0.38,0.32)) | mat("leg2", color=(0.2,0.22,0.25))\nbox(0.55, 0.5, 0.85, at=(0,0.42,0.95)) | mat("chair", color=(0.9,0.42,0.2))'
  }
]

const DEFAULT_ORBIT: Stage3DOrbitView = {
  yaw: 0.48,
  pitch: 0.34,
  distance: 10.2,
  target: [0, 1.0, -0.4]
}

interface PropTemplateSpec {
  kind: Stage3DProp['kind']
  labelKey: StudioTranslationKey
  scale: [number, number, number]
  color: string
}

const PROP_TEMPLATES: PropTemplateSpec[] = [
  { kind: 'table', labelKey: 's3dPropTplTable', scale: [1.5, 1.0, 0.8], color: '#94a3b8' },
  { kind: 'arch', labelKey: 's3dPropTplArch', scale: [1.1, 1.1, 1.0], color: '#64748b' },
  { kind: 'lamp', labelKey: 's3dPropTplLamp', scale: [1.0, 1.0, 1.0], color: '#38bdf8' },
  { kind: 'pillar', labelKey: 's3dPropTplPillar', scale: [1.0, 1.15, 1.0], color: '#78716c' },
  { kind: 'screen', labelKey: 's3dPropTplScreen', scale: [1.8, 1.1, 0.2], color: '#ec4899' }
]

const FRAMING_PRESET_BUTTONS: Array<{ id: Stage3DShotFraming; labelKey: StudioTranslationKey }> = [
  { id: 'wide', labelKey: 's3dFramingWide' },
  { id: 'mcu', labelKey: 's3dFramingMcu' },
  { id: 'low_angle', labelKey: 's3dFramingLowAngle' },
  { id: 'ots_a', labelKey: 's3dFramingOtsA' },
  { id: 'ots_b', labelKey: 's3dFramingOtsB' }
]

export const Director3DStageView: React.FC<Director3DStageViewProps> = ({
  initialStage3d,
  shots,
  assets = [],
  selectedShotId,
  busy,
  onRefreshState,
  onSyncShotPrompt,
  onOpenShotInVideo,
  onNotify,
  topBanner,
  lang
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)

  const presetSummaries = useMemo(() => getStage3DPresetSummaries(activeLang), [activeLang])
  const lightingPresets = useMemo(() => getStage3DLightingPresets(activeLang), [activeLang])
  const actorPoseOptions = useMemo(() => getActorPoseOptions(activeLang), [activeLang])
  const actorColorPalette = useMemo(() => getActorColorPalette(activeLang), [activeLang])

  const [scene, setScene] = useState<Stage3DSceneState>(() =>
    initialStage3d && initialStage3d.actors ? initialStage3d : createPresetSceneState('cyber_alley', activeLang)
  )
  const [orbit, setOrbit] = useState<Stage3DOrbitView>(DEFAULT_ORBIT)
  const [selectedEntity, setSelectedEntity] = useState<{ kind: 'actor' | 'prop' | 'camera'; id: string } | null>(() => {
    const firstActor = initialStage3d?.actors?.[0]
    return firstActor ? { kind: 'actor', id: firstActor.id } : null
  })
  const [dragMode, setDragMode] = useState<'smart' | 'orbit' | 'move'>('smart')
  const [showGuides, setShowGuides] = useState(true)
  const [showBlocking2D, setShowBlocking2D] = useState(false)
  const [compiledPrompt, setCompiledPrompt] = useState('')
  const [promptDirty, setPromptDirty] = useState(false)
  const [targetShotId, setTargetShotId] = useState(selectedShotId || shots[0]?.id || '')
  const [capturing, setCapturing] = useState(false)
  const [leftTab, setLeftTab] = useState<'scene' | 'sculta'>('scene')
  const [scultaPresetId, setScultaPresetId] = useState(SCULTA_PRESETS[0].id)
  const [scultaName, setScultaName] = useState('Sculta_Prop_01')
  const [scultaCode, setScultaCode] = useState(SCULTA_PRESETS[0].code)
  const [buildingGlb, setBuildingGlb] = useState(false)
  const [lastScultaResult, setLastScultaResult] = useState<ScultaBuildResult | null>(null)
  const [glbModels, setGlbModels] = useState<Stage3DGlbPlacement[]>([])

  const viewportCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewfinderCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const lastBasisRef = useRef<CameraBasis | null>(null)
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const pointerDragRef = useRef<{
    mode: 'orbit' | 'pan' | 'move_entity'
    startX: number
    startY: number
    originOrbit: Stage3DOrbitView
    entityKind?: 'actor' | 'prop' | 'camera'
    entityId?: string
    originPos?: [number, number, number]
    originTarget?: [number, number, number]
  } | null>(null)

  // Hydrate from backend manage_stage3d on mount
  useEffect(() => {
    let active = true
    void window.directStudio
      .callTool<{ stage3d?: Stage3DSceneState }>('manage_stage3d', { action: 'get' })
      .then((res) => {
        if (!active) return
        if (res.ok && res.data?.stage3d && Array.isArray(res.data.stage3d.actors)) {
          setScene(res.data.stage3d)
          if (res.data.stage3d.actors[0]) {
            setSelectedEntity({ kind: 'actor', id: res.data.stage3d.actors[0].id })
          }
        }
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (selectedShotId) setTargetShotId(selectedShotId)
  }, [selectedShotId])

  const persistStage3d = useCallback((nextScene: Stage3DSceneState) => {
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
    syncTimerRef.current = setTimeout(() => {
      void window.directStudio.callTool('manage_stage3d', {
        action: 'update',
        stage3d: nextScene
      })
    }, 280)
  }, [])

  const updateScene = useCallback(
    (updater: (prev: Stage3DSceneState) => Stage3DSceneState) => {
      setScene((prev) => {
        const next = updater(prev)
        persistStage3d(next)
        return next
      })
    },
    [persistStage3d]
  )

  // Auto-compile English H3 prompt unless user manually edited
  useEffect(() => {
    if (!promptDirty) {
      setCompiledPrompt(compileStage3DToH3Prompt(scene))
    }
  }, [scene, promptDirty])

  const activeCamera = useMemo(
    () => scene.cameras.find((c) => c.id === scene.activeCameraId) || scene.cameras[0] || null,
    [scene.activeCameraId, scene.cameras]
  )

  const activePresetDisplayName = useMemo(() => {
    const matched = presetSummaries.find((p) => p.id === scene.presetId)
    return matched?.name || scene.sceneName || scene.presetId
  }, [presetSummaries, scene.presetId, scene.sceneName])

  const viewfinderDims = useMemo(() => {
    const ar = activeCamera?.aspectRatio || '16:9'
    if (ar === '9:16') return { w: 540, h: 960, cssAspect: '9 / 16' }
    if (ar === '21:9') return { w: 1050, h: 450, cssAspect: '21 / 9' }
    return { w: 960, h: 540, cssAspect: '16 / 9' }
  }, [activeCamera?.aspectRatio])

  // Render both 3D software canvases synchronously on animation frame
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const vp = viewportCanvasRef.current
      if (vp) {
        const rect = vp.getBoundingClientRect()
        const w = Math.max(480, Math.round(rect.width || 800))
        const h = Math.max(320, Math.round(rect.height || 520))
        if (vp.width !== w || vp.height !== h) {
          vp.width = w
          vp.height = h
        }
        lastBasisRef.current = renderStage3DCanvas(vp, scene, {
          orbit,
          selectedKind: selectedEntity?.kind || null,
          selectedId: selectedEntity?.id,
          showFloorGrid: scene.gridEnabled !== false,
          showCameras: true,
          showActorWidgets: true,
          glbModels
        })
      }
      const vf = viewfinderCanvasRef.current
      if (vf) {
        if (vf.width !== viewfinderDims.w || vf.height !== viewfinderDims.h) {
          vf.width = viewfinderDims.w
          vf.height = viewfinderDims.h
        }
        renderStage3DCanvas(vf, scene, {
          renderCameraId: scene.activeCameraId,
          showFloorGrid: scene.gridEnabled !== false,
          showCameras: false,
          showActorWidgets: false,
          glbModels
        })
      }
    })
    return () => cancelAnimationFrame(raf)
  }, [scene, orbit, selectedEntity, viewfinderDims, glbModels])

  const handleLoadPreset = async (presetId: Stage3DPresetId) => {
    const res = await window.directStudio.callTool<{ stage3d?: Stage3DSceneState }>('manage_stage3d', {
      action: 'load_preset',
      presetId
    })
    const next = res.ok && res.data?.stage3d?.actors
      ? res.data.stage3d
      : createPresetSceneState(presetId, activeLang)
    setScene(next)
    setPromptDirty(false)
    if (next.actors[0]) {
      setSelectedEntity({ kind: 'actor', id: next.actors[0].id })
    }
    const presetLabel = presetSummaries.find((p) => p.id === presetId)?.name || next.sceneName || presetId
    onNotify(t('s3dNotifyPresetSwitched', { name: presetLabel }))
  }

  const handleAddActor = () => {
    const idx = scene.actors.length
    const colorObj = actorColorPalette[idx % actorColorPalette.length]
    const newActor: Stage3DActor = {
      id: `actor_${Date.now().toString(36)}`,
      name: t('s3dDefaultActorName', { letter: String.fromCharCode(65 + (idx % 26)) }),
      role: 'supporting',
      position: [Number((((idx % 5) - 2) * 0.9).toFixed(2)), 0, Number((Math.floor(idx / 5) * -1.2).toFixed(2))],
      rotationY: 0,
      scale: 1,
      pose: 'hero_stand',
      color: colorObj.value,
      visible: true
    }
    updateScene((prev) => ({ ...prev, actors: [...prev.actors, newActor] }))
    setSelectedEntity({ kind: 'actor', id: newActor.id })
  }

  const handleAddProp = (tpl: PropTemplateSpec) => {
    const newProp: Stage3DProp = {
      id: `prop_${Date.now().toString(36)}`,
      name: `${t(tpl.labelKey)} #${scene.props.length + 1}`,
      kind: tpl.kind,
      position: [Number((((scene.props.length % 4) - 1.5) * 1.1).toFixed(2)), 0, -1.5],
      rotationY: 0,
      scale: tpl.scale,
      color: tpl.color
    }
    updateScene((prev) => ({ ...prev, props: [...prev.props, newProp] }))
    setSelectedEntity({ kind: 'prop', id: newProp.id })
  }

  const handleAddCamera = () => {
    const idx = scene.cameras.length + 1
    const newCam: Stage3DCamera = {
      id: `cam_${Date.now().toString(36)}`,
      name: t('s3dDefaultCameraName', { index: idx }),
      lensMm: 35,
      position: [Number(((idx % 2 === 0 ? 1 : -1) * 2.2).toFixed(2)), 1.55, 4.2],
      target: [0, 1.2, 0],
      fov: lensMmToFovDeg(35),
      aspectRatio: activeCamera?.aspectRatio || '16:9',
      shotType: 'custom'
    }
    updateScene((prev) => ({
      ...prev,
      activeCameraId: newCam.id,
      cameras: [...prev.cameras, newCam]
    }))
    setSelectedEntity({ kind: 'camera', id: newCam.id })
  }

  const handleFramingPreset = (framing: Stage3DShotFraming) => {
    const updatedCam = applyCameraFramingPreset(scene, framing)
    if (!updatedCam) return
    updateScene((prev) => ({
      ...prev,
      cameras: prev.cameras.map((c) => (c.id === updatedCam.id ? updatedCam : c))
    }))
  }

  const handleCaptureToShot = async () => {
    const vf = viewfinderCanvasRef.current
    if (!vf) return
    setCapturing(true)
    try {
      // Ensure clean render right before snapshot
      renderStage3DCanvas(vf, scene, {
        renderCameraId: scene.activeCameraId,
        showFloorGrid: scene.gridEnabled !== false,
        showCameras: false,
        showActorWidgets: false
      })
      const dataUrl = vf.toDataURL('image/png')
      const saveRes = await window.directStudio.saveDataUrlImage(
        dataUrl,
        `stage3d_${scene.presetId}_${Date.now()}.png`
      )
      if (!saveRes.ok || !saveRes.filePath) {
        onNotify(saveRes.error || t('s3dErrCaptureSave'), true)
        return
      }
      const res = await window.directStudio.callTool<{ shotId?: string; assetId?: string }>('manage_stage3d', {
        action: 'capture_to_shot',
        stage3d: scene,
        cameraId: activeCamera?.id,
        shotId: targetShotId || undefined,
        createNewShot: !targetShotId,
        capturedImagePath: saveRes.filePath,
        compiledPrompt
      })
      if (!res.ok) {
        onNotify(res.error || t('s3dErrCaptureWriteShot'), true)
        return
      }
      await onRefreshState()
      onNotify(t('s3dNotifyCaptureOk', { file: saveRes.filePath.split(/[\\/]/).pop() || '' }))
      if (res.data?.shotId) {
        setTargetShotId(res.data.shotId)
      }
    } finally {
      setCapturing(false)
    }
  }

  const loadGlbFileIntoStage = async (glbPath: string, label: string) => {
    try {
      const resp = await fetch(buildMediaUrl(glbPath))
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const buf = await resp.arrayBuffer()
      const parsed = parseGlbArrayBuffer(buf, 3200, activeLang)
      const placement: Stage3DGlbPlacement = {
        id: `glb_${Date.now().toString(36)}`,
        name: label,
        mesh: parsed,
        position: [0, 0, -0.4],
        rotationY: 0,
        scale: 1
      }
      setGlbModels((prev) => [...prev, placement])
      onNotify(t('s3dNotifyGlbLoaded', { name: label, tris: parsed.triangleCount, verts: parsed.vertexCount }))
    } catch (err) {
      onNotify(t('s3dErrGlbParse', { err: err instanceof Error ? err.message : String(err) }), true)
    }
  }

  const handleScultaBuildGlb = async () => {
    setBuildingGlb(true)
    try {
      const res = await window.directStudio.callTool<ScultaBuildResult>('manage_sculta_3d', {
        action: 'build_glb',
        presetId: scultaPresetId,
        name: scultaName.trim() || scultaPresetId,
        code: scultaCode
      })
      if (!res.ok || !res.data?.glbPath) {
        onNotify(res.error || t('s3dErrScultaBuild'), true)
        return
      }
      setLastScultaResult(res.data)
      await onRefreshState()
      await loadGlbFileIntoStage(res.data.glbPath, res.data.name || scultaName)
    } finally {
      setBuildingGlb(false)
    }
  }

  const handleMultiviewCaptureToAssets = async () => {
    const vf = viewfinderCanvasRef.current
    if (!vf || !activeCamera) return
    setCapturing(true)
    try {
      const views: Array<{ tag: string; pos: [number, number, number]; target: [number, number, number] }> = [
        { tag: 'front', pos: [0, 1.4, 3.8], target: [0, 1.0, -0.4] },
        { tag: 'side45', pos: [2.8, 1.5, 2.4], target: [0, 1.0, -0.4] },
        { tag: 'high34', pos: [-2.4, 2.6, 2.6], target: [0, 0.9, -0.4] }
      ]
      let imported = 0
      for (const v of views) {
        const tempScene: Stage3DSceneState = {
          ...scene,
          cameras: scene.cameras.map((c) =>
            c.id === activeCamera.id ? { ...c, position: v.pos, target: v.target } : c
          )
        }
        renderStage3DCanvas(vf, tempScene, {
          renderCameraId: activeCamera.id,
          showFloorGrid: scene.gridEnabled !== false,
          showCameras: false,
          showActorWidgets: false,
          glbModels
        })
        const saveRes = await window.directStudio.saveDataUrlImage(
          vf.toDataURL('image/png'),
          `sculta_view_${v.tag}_${Date.now()}.png`
        )
        if (saveRes.ok && saveRes.filePath) {
          const imp = await window.directStudio.callTool('import_asset', {
            path: saveRes.filePath,
            kind: 'prop',
            name: `${scultaName || '3D_Asset'}_${v.tag}`,
            tags: ['stage3d', 'multiview', v.tag]
          })
          if (imp.ok) imported++
        }
      }
      // Restore viewfinder
      renderStage3DCanvas(vf, scene, {
        renderCameraId: scene.activeCameraId,
        showFloorGrid: scene.gridEnabled !== false,
        showCameras: false,
        showActorWidgets: false,
        glbModels
      })
      await onRefreshState()
      onNotify(t('s3dNotifyMultiviewDone', { count: imported }))
    } finally {
      setCapturing(false)
    }
  }

  // Viewport pointer interaction
  const handleViewportMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = viewportCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const basis = lastBasisRef.current || makeCameraBasis(computeOrbitEye(orbit), orbit.target, 35, canvas.width, canvas.height)

    if (e.button === 2 || e.shiftKey) {
      pointerDragRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        originOrbit: orbit
      }
      return
    }

    const hit = pickStage3DEntity(sx, sy, scene, basis)
    if (hit && dragMode !== 'orbit') {
      setSelectedEntity(hit)
      if (hit.kind === 'camera') {
        updateScene((prev) => ({ ...prev, activeCameraId: hit.id }))
      }
      const entPos: [number, number, number] =
        hit.kind === 'actor'
          ? scene.actors.find((a) => a.id === hit.id)?.position || [0, 0, 0]
          : hit.kind === 'prop'
            ? scene.props.find((p) => p.id === hit.id)?.position || [0, 0, 0]
            : scene.cameras.find((c) => c.id === hit.id)?.position || [0, 1.5, 4]
      const entTarget = hit.kind === 'camera' ? scene.cameras.find((c) => c.id === hit.id)?.target : undefined

      pointerDragRef.current = {
        mode: 'move_entity',
        startX: e.clientX,
        startY: e.clientY,
        originOrbit: orbit,
        entityKind: hit.kind,
        entityId: hit.id,
        originPos: [...entPos] as [number, number, number],
        originTarget: entTarget ? ([...entTarget] as [number, number, number]) : undefined
      }
      return
    }

    pointerDragRef.current = {
      mode: 'orbit',
      startX: e.clientX,
      startY: e.clientY,
      originOrbit: orbit
    }
  }

  const handleViewportMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const drag = pointerDragRef.current
    const canvas = viewportCanvasRef.current
    if (!drag || !canvas) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY

    if (drag.mode === 'orbit') {
      setOrbit({
        ...drag.originOrbit,
        yaw: drag.originOrbit.yaw - dx * 0.008,
        pitch: Math.max(0.06, Math.min(1.25, drag.originOrbit.pitch + dy * 0.008))
      })
    } else if (drag.mode === 'pan') {
      const sinY = Math.sin(drag.originOrbit.yaw)
      const cosY = Math.cos(drag.originOrbit.yaw)
      const speed = drag.originOrbit.distance * 0.0022
      const tx = drag.originOrbit.target[0] - (dx * cosY - dy * sinY) * speed
      const tz = drag.originOrbit.target[2] + (dx * sinY + dy * cosY) * speed
      setOrbit({
        ...drag.originOrbit,
        target: [Number(tx.toFixed(2)), drag.originOrbit.target[1], Number(tz.toFixed(2))]
      })
    } else if (drag.mode === 'move_entity' && drag.entityId && drag.originPos) {
      const rect = canvas.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const basis = lastBasisRef.current
      if (!basis) return
      const planeY = drag.originPos[1]
      const gNow = screenToGroundPlane(sx, sy, basis, planeY)
      const gStart = screenToGroundPlane(drag.startX - rect.left, drag.startY - rect.top, basis, planeY)
      if (!gNow || !gStart) return
      const wx = Number(Math.max(-9, Math.min(9, drag.originPos[0] + (gNow[0] - gStart[0]))).toFixed(2))
      const wz = Number(Math.max(-9, Math.min(9, drag.originPos[2] + (gNow[2] - gStart[2]))).toFixed(2))
      const newPos: [number, number, number] = [wx, drag.originPos[1], wz]

      if (drag.entityKind === 'actor') {
        updateScene((prev) => ({
          ...prev,
          actors: prev.actors.map((a) => (a.id === drag.entityId ? { ...a, position: newPos } : a))
        }))
      } else if (drag.entityKind === 'prop') {
        updateScene((prev) => ({
          ...prev,
          props: prev.props.map((p) => (p.id === drag.entityId ? { ...p, position: newPos } : p))
        }))
      } else if (drag.entityKind === 'camera') {
        updateScene((prev) => ({
          ...prev,
          cameras: prev.cameras.map((c) => (c.id === drag.entityId ? { ...c, position: newPos } : c))
        }))
      }
    }
  }

  const handleViewportMouseUp = () => {
    pointerDragRef.current = null
  }

  const selectedActor = selectedEntity?.kind === 'actor'
    ? scene.actors.find((a) => a.id === selectedEntity.id) || null
    : null
  const selectedProp = selectedEntity?.kind === 'prop'
    ? scene.props.find((p) => p.id === selectedEntity.id) || null
    : null

  return (
    <div className="uxcp-compose-subview" data-testid="view-director-3d">
      <StageToolbar
        testId="compose-stage-toolbar"
        className="uxcp-stage-toolbar"
        left={
          <>
            <span className="status-pill uxcp-toolbar-badge">
              <StudioIcon name="clapper" size={12} />
              <span className="uxcp-toolbar-badge-text">{t('s3dViewportPill', { name: activePresetDisplayName })}</span>
            </span>
            <button
              type="button"
              className={`btn btn-xs uxcp-icon-btn uxcp-toggle ${dragMode === 'smart' ? 'is-selected' : ''}`}
              onClick={() => setDragMode('smart')}
              title={t('s3dModeSmartTitle')}
            >
              <StudioIcon name="hand" size={12} />
              {t('s3dModeSmart')}
            </button>
            <button
              type="button"
              className={`btn btn-xs uxcp-icon-btn uxcp-toggle ${dragMode === 'orbit' ? 'is-selected' : ''}`}
              onClick={() => setDragMode('orbit')}
            >
              <StudioIcon name="refresh" size={12} />
              {t('s3dModeOrbit')}
            </button>
            <button
              type="button"
              className="btn btn-xs uxcp-icon-btn"
              onClick={() => setOrbit(DEFAULT_ORBIT)}
            >
              <StudioIcon name="compass" size={12} />
              {t('s3dBtnResetOrbit')}
            </button>
            <button
              type="button"
              data-testid="btn-v24-toggle-blocking-2d"
              className={`btn btn-xs uxcp-icon-btn uxcp-toggle ${showBlocking2D ? 'is-selected' : ''}`}
              onClick={() => setShowBlocking2D((v) => !v)}
              title={t('v24BlkTitle')}
            >
              <StudioIcon name="layers" size={12} />
              {t('v24BlkTitle')}
            </button>
          </>
        }
        right={
          <>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              <input
                type="checkbox"
                checked={scene.gridEnabled !== false}
                onChange={(e) => updateScene((prev) => ({ ...prev, gridEnabled: e.target.checked }))}
              />
              {t('s3dToggleGrid')}
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              <input
                type="checkbox"
                checked={showGuides}
                onChange={(e) => setShowGuides(e.target.checked)}
              />
              {t('s3dToggleGuides')}
            </label>
          </>
        }
      />
      {topBanner}
      <div className="stage3d-shell" style={showBlocking2D ? { display: 'none' } : undefined}>
      {/* Left Narrow Rail: Presets, Lighting, Scene Roster / Sculta .glb */}
      <aside className="stage3d-left-rail">
        <div className="panel-header" style={{ padding: '6px 8px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, width: '100%' }}>
            <button
              type="button"
              className={`btn btn-xs uxcp-toggle ${leftTab === 'scene' ? 'is-selected' : ''}`}
              onClick={() => setLeftTab('scene')}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
            >
              <StudioIcon name="clapper" size={12} />
              {t('s3dTabScene')}
            </button>
            <button
              type="button"
              data-testid="tab-stage3d-sculta"
              className={`btn btn-xs uxcp-toggle ${leftTab === 'sculta' ? 'is-selected' : ''}`}
              onClick={() => setLeftTab('sculta')}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
            >
              <StudioIcon name="brick" size={12} />
              {t('s3dTabSculta')}
            </button>
          </div>
        </div>
        {leftTab === 'sculta' ? (
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div className="field">
              <label className="field-label">{t('s3dScultaPresetLabel')}</label>
              <select
                className="select"
                data-testid="select-sculta-preset"
                value={scultaPresetId}
                onChange={(e) => {
                  const id = e.target.value
                  setScultaPresetId(id)
                  const p = SCULTA_PRESETS.find((x) => x.id === id)
                  if (p) {
                    setScultaCode(p.code)
                    setScultaName(t(p.labelKey))
                  }
                }}
              >
                {SCULTA_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{t(p.labelKey)}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field-label">{t('s3dScultaNameLabel')}</label>
              <input
                className="input"
                value={scultaName}
                onChange={(e) => setScultaName(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">{t('s3dScultaCodeLabel')}</label>
              <textarea
                className="textarea"
                data-testid="stage3d-sculta-code"
                style={{ minHeight: 96, fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 10.5 }}
                value={scultaCode}
                onChange={(e) => setScultaCode(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-xs"
                style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                data-testid="btn-stage3d-sculta-build"
                disabled={busy || buildingGlb}
                onClick={() => void handleScultaBuildGlb()}
              >
                {!buildingGlb && <StudioIcon name="brick" size={12} />}
                {buildingGlb ? t('s3dScultaBuilding') : t('s3dScultaBuildBtn')}
              </button>
              <button
                type="button"
                className="btn btn-xs"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                onClick={async () => {
                  const p = await window.directStudio.pickFile({
                    title: t('s3dPickGlbTitle'),
                    filters: [{ name: 'glTF Binary', extensions: ['glb'] }]
                  })
                  if (p) {
                    await window.directStudio.callTool('manage_sculta_3d', { action: 'import_glb', outputPath: p })
                    await onRefreshState()
                    await loadGlbFileIntoStage(p, p.split(/[\\/]/).pop() || 'Model.glb')
                  }
                }}
              >
                <StudioIcon name="folder" size={12} />
                {t('s3dBtnOpen')}
              </button>
            </div>

            {lastScultaResult && (
              <div className="stage3d-subpanel" style={{ fontSize: 10.5, lineHeight: 1.5 }} data-testid="sculta-build-result">
                <div style={{ color: 'var(--green)', fontWeight: 700 }}>
                  {t('s3dScultaBuiltOk', { file: lastScultaResult.glbPath.split(/[\\/]/).pop() || '' })}
                </div>
                <div style={{ color: 'var(--text-dim)' }}>
                  {t('s3dScultaEngineStats', {
                    engine: lastScultaResult.engine,
                    tris: lastScultaResult.triangleCount,
                    kib: (lastScultaResult.bytes / 1024).toFixed(1)
                  })}
                </div>
              </div>
            )}

            {assets.some((a) => /\.glb$/i.test(a.filePath)) && (
              <div className="field">
                <label className="field-label">{t('s3dProjectGlbLabel')}</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {assets
                    .filter((a) => /\.glb$/i.test(a.filePath))
                    .map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="btn btn-xs"
                        style={{ justifyContent: 'space-between' }}
                        onClick={() => void loadGlbFileIntoStage(a.filePath, a.name)}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <StudioIcon name="cube" size={12} />
                          {a.name}
                        </span>
                        <span style={{ color: 'var(--accent)' }}>{t('s3dBtnMount')}</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {glbModels.length > 0 && (
              <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
                <div className="field-label">{t('s3dMountedGlbLabel', { count: glbModels.length })}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {glbModels.map((gm) => (
                    <div key={gm.id} className="stage3d-subpanel">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <b style={{ fontSize: 11 }}>{gm.name}</b>
                        <button
                          type="button"
                          className="btn btn-xs"
                          style={{ color: 'var(--red)' }}
                          onClick={() => setGlbModels((prev) => prev.filter((x) => x.id !== gm.id))}
                        >
                          {t('s3dBtnUnmount')}
                        </button>
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-faint)', marginBottom: 4 }}>
                        {t('s3dGlbStats', {
                          tris: gm.mesh.triangleCount,
                          scale: gm.scale.toFixed(2),
                          rot: gm.rotationY
                        })}
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={2.8}
                        step={0.1}
                        value={gm.scale}
                        onChange={(e) => {
                          const sc = Number(e.target.value)
                          setGlbModels((prev) => prev.map((x) => (x.id === gm.id ? { ...x, scale: sc } : x)))
                        }}
                      />
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={10}
                        value={gm.rotationY}
                        onChange={(e) => {
                          const ry = Number(e.target.value)
                          setGlbModels((prev) => prev.map((x) => (x.id === gm.id ? { ...x, rotationY: ry } : x)))
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-stage3d-multiview-capture"
              disabled={busy || capturing}
              onClick={() => void handleMultiviewCaptureToAssets()}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <StudioIcon name="camera" size={12} />
              {t('s3dBtnMultiviewCapture')}
            </button>
          </div>
        ) : (
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="field">
              <label className="field-label">{t('s3dPresetWhiteboxLabel')}</label>
              <select
                className="select"
                data-testid="stage3d-preset-select"
                value={scene.presetId}
                onChange={(e) => void handleLoadPreset(e.target.value as Stage3DPresetId)}
              >
                {presetSummaries.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.tag})</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label">{t('s3dLightingPresetsLabel')}</label>
              <div className="stage3d-lighting-list">
                {lightingPresets.map((lp) => {
                  const active = scene.lighting?.id === lp.id
                  return (
                    <button
                      key={lp.id}
                      type="button"
                      className={`stage3d-light-chip ${active ? 'active' : ''}`}
                      data-testid={`btn-stage3d-light-${lp.id}`}
                      onClick={() => updateScene((prev) => ({ ...prev, lighting: lp }))}
                    >
                      <span className="stage3d-light-swatch" style={{ background: lp.keyColor }} />
                      <span>{lp.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="field-label" style={{ margin: 0 }}>{t('s3dActorsSection', { count: scene.actors.length })}</span>
                <button
                  className="btn btn-xs"
                  data-testid="btn-stage3d-add-actor"
                  onClick={handleAddActor}
                >
                  {t('s3dBtnAddActor')}
                </button>
              </div>
              <div className="stage3d-entity-list">
                {scene.actors.map((a) => {
                  const isSel = selectedEntity?.kind === 'actor' && selectedEntity.id === a.id
                  return (
                    <div
                      key={a.id}
                      className={`stage3d-entity-row ${isSel ? 'active' : ''}`}
                      onClick={() => setSelectedEntity({ kind: 'actor', id: a.id })}
                    >
                      <span className="stage3d-color-dot" style={{ background: a.color }} />
                      <span className="stage3d-entity-name">{a.name}</span>
                      <span className="stage3d-entity-meta">{a.pose}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="field-label" style={{ margin: 0 }}>{t('s3dCamerasSection', { count: scene.cameras.length })}</span>
                <button
                  className="btn btn-xs"
                  data-testid="btn-stage3d-add-camera"
                  onClick={handleAddCamera}
                >
                  {t('s3dBtnAddCamera')}
                </button>
              </div>
              <div className="stage3d-entity-list">
                {scene.cameras.map((c) => {
                  const isActive = scene.activeCameraId === c.id
                  return (
                    <div
                      key={c.id}
                      className={`stage3d-entity-row ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        updateScene((prev) => ({ ...prev, activeCameraId: c.id }))
                        setSelectedEntity({ kind: 'camera', id: c.id })
                      }}
                    >
                      <StudioIcon name="camera" size={12} />
                      <span className="stage3d-entity-name">{c.name}</span>
                      <span className="stage3d-entity-meta">{c.lensMm}mm · {c.aspectRatio}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 8 }}>
              <div className="field-label">{t('s3dPropsSection', { count: scene.props.length })}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                {PROP_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.kind}
                    className="btn btn-xs"
                    onClick={() => handleAddProp(tpl)}
                  >
                    +{t(tpl.labelKey)}
                  </button>
                ))}
              </div>
              <div className="stage3d-entity-list" style={{ maxHeight: 110, overflowY: 'auto' }}>
                {scene.props.map((pr) => {
                  const isSel = selectedEntity?.kind === 'prop' && selectedEntity.id === pr.id
                  return (
                    <div
                      key={pr.id}
                      className={`stage3d-entity-row ${isSel ? 'active' : ''}`}
                      onClick={() => setSelectedEntity({ kind: 'prop', id: pr.id })}
                    >
                      <span className="stage3d-color-dot" style={{ background: pr.color }} />
                      <span className="stage3d-entity-name">{pr.name}</span>
                      <span className="stage3d-entity-meta">{pr.kind}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Center Main 3D Software Raster Viewport */}
      <div className="stage3d-center">
        <div className="stage3d-viewport-wrap">
          <canvas
            ref={viewportCanvasRef}
            data-testid="stage3d-viewport-canvas"
            className="stage3d-viewport-canvas"
            onContextMenu={(e) => e.preventDefault()}
            onMouseDown={handleViewportMouseDown}
            onMouseMove={handleViewportMouseMove}
            onMouseUp={handleViewportMouseUp}
            onMouseLeave={handleViewportMouseUp}
            onWheel={(e) => {
              const delta = e.deltaY > 0 ? 0.8 : -0.8
              setOrbit((prev) => ({
                ...prev,
                distance: Math.max(3.5, Math.min(24, Number((prev.distance + delta).toFixed(2))))
              }))
            }}
          />
          <div className="stage3d-viewport-hint">
            {t('s3dViewportHint')}
          </div>
        </div>
      </div>

      {/* Right Column: Live Camera Viewfinder + Framing + H3 Prompt Compiler */}
      <aside className="stage3d-right-inspector">
        <div className="panel-header">
          <span className="panel-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <StudioIcon name="camera" size={13} />
            {t('s3dRightPanelTitle')}
          </span>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Viewfinder Box */}
          <div className="stage3d-viewfinder-card">
            <div className="stage3d-viewfinder-head">
              <b>{activeCamera?.name || t('s3dMainCameraFallback')}</b>
              <span>{activeCamera?.lensMm || 35}mm · {activeCamera?.aspectRatio || '16:9'}</span>
            </div>
            <div className="stage3d-viewfinder-frame">
              <div
                className="stage3d-viewfinder-aspect"
                style={{ aspectRatio: viewfinderDims.cssAspect }}
              >
                <canvas
                  ref={viewfinderCanvasRef}
                  data-testid="stage3d-viewfinder-canvas"
                  className="stage3d-viewfinder-canvas"
                />
                {showGuides && (
                  <svg className="stage3d-viewfinder-guides" viewBox="0 0 100 100" preserveAspectRatio="none">
                    {/* Rule of thirds */}
                    <line x1="33.33" y1="0" x2="33.33" y2="100" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                    <line x1="66.66" y1="0" x2="66.66" y2="100" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                    <line x1="0" y1="33.33" x2="100" y2="33.33" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                    <line x1="0" y1="66.66" x2="100" y2="66.66" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                    {/* 90% broadcast safe frame */}
                    <rect x="5" y="5" width="90" height="90" fill="none" stroke="rgba(56,189,248,0.45)" strokeWidth="0.5" strokeDasharray="2 2" />
                  </svg>
                )}
              </div>
            </div>

            {/* Camera Focal & Aspect Controls */}
            {activeCamera && (
              <div className="stage3d-cam-controls">
                <div className="stage3d-btn-row">
                  {([24, 35, 50, 85] as Stage3DFocalLength[]).map((mm) => (
                    <button
                      key={mm}
                      className={`btn btn-xs uxcp-toggle ${activeCamera.lensMm === mm ? 'is-selected' : ''}`}
                      onClick={() =>
                        updateScene((prev) => ({
                          ...prev,
                          cameras: prev.cameras.map((c) =>
                            c.id === activeCamera.id ? { ...c, lensMm: mm, fov: lensMmToFovDeg(mm) } : c
                          )
                        }))
                      }
                    >
                      {mm}mm
                    </button>
                  ))}
                  <span style={{ width: 4 }} />
                  {(['16:9', '9:16', '21:9'] as Stage3DAspectRatio[]).map((ar) => (
                    <button
                      key={ar}
                      className={`btn btn-xs uxcp-toggle ${activeCamera.aspectRatio === ar ? 'is-selected' : ''}`}
                      onClick={() =>
                        updateScene((prev) => ({
                          ...prev,
                          cameras: prev.cameras.map((c) =>
                            c.id === activeCamera.id ? { ...c, aspectRatio: ar } : c
                          )
                        }))
                      }
                    >
                      {ar}
                    </button>
                  ))}
                </div>

                <div className="stage3d-btn-row" style={{ marginTop: 6 }}>
                  {FRAMING_PRESET_BUTTONS.map((btn) => (
                    <button
                      key={btn.id}
                      className="btn btn-xs"
                      data-testid={`btn-stage3d-framing-${btn.id}`}
                      onClick={() => handleFramingPreset(btn.id)}
                    >
                      {t(btn.labelKey)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Selected Actor / Prop / Camera Inspector */}
          {selectedActor && (
            <div className="stage3d-subpanel">
              <div className="stage3d-subpanel-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <StudioIcon name="user" size={12} />
                {t('s3dActorInspectorTitle', { name: selectedActor.name })}
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label">{t('s3dFieldName')}</label>
                  <input
                    className="input"
                    value={selectedActor.name}
                    onChange={(e) =>
                      updateScene((prev) => ({
                        ...prev,
                        actors: prev.actors.map((a) => (a.id === selectedActor.id ? { ...a, name: e.target.value } : a))
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label">{t('s3dFieldPose')}</label>
                  <select
                    className="select"
                    value={selectedActor.pose}
                    onChange={(e) =>
                      updateScene((prev) => ({
                        ...prev,
                        actors: prev.actors.map((a) =>
                          a.id === selectedActor.id ? { ...a, pose: e.target.value as Stage3DActorPose } : a
                        )
                      }))
                    }
                  >
                    {actorPoseOptions.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label className="field-label">{t('s3dFieldFacing', { deg: Math.round(selectedActor.rotationY) })}</label>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={selectedActor.rotationY}
                  onChange={(e) => {
                    const deg = Number(e.target.value)
                    updateScene((prev) => ({
                      ...prev,
                      actors: prev.actors.map((a) => (a.id === selectedActor.id ? { ...a, rotationY: deg } : a))
                    }))
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{t('s3dFieldPrimaryColor')}</span>
                {actorColorPalette.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    className={`stage3d-swatch-btn ${selectedActor.color === c.value ? 'active' : ''}`}
                    style={{ background: c.value }}
                    onClick={() =>
                      updateScene((prev) => ({
                        ...prev,
                        actors: prev.actors.map((a) => (a.id === selectedActor.id ? { ...a, color: c.value } : a))
                      }))
                    }
                  />
                ))}
                {scene.actors.length > 1 && (
                  <button
                    className="btn btn-xs"
                    style={{ marginLeft: 'auto', color: 'var(--red)' }}
                    onClick={() => {
                      updateScene((prev) => ({
                        ...prev,
                        actors: prev.actors.filter((a) => a.id !== selectedActor.id)
                      }))
                      setSelectedEntity(null)
                    }}
                  >
                    {t('s3dBtnDelete')}
                  </button>
                )}
              </div>
            </div>
          )}

          {selectedProp && (
            <div className="stage3d-subpanel">
              <div className="stage3d-subpanel-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <StudioIcon name="brick" size={12} />
                {t('s3dPropInspectorTitle', { name: selectedProp.name })}
              </div>
              <div className="field">
                <label className="field-label">{t('s3dFieldRotation', { deg: Math.round(selectedProp.rotationY) })}</label>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={selectedProp.rotationY}
                  onChange={(e) => {
                    const deg = Number(e.target.value)
                    updateScene((prev) => ({
                      ...prev,
                      props: prev.props.map((p) => (p.id === selectedProp.id ? { ...p, rotationY: deg } : p))
                    }))
                  }}
                />
              </div>
              <button
                className="btn btn-xs"
                style={{ color: 'var(--red)' }}
                onClick={() => {
                  updateScene((prev) => ({ ...prev, props: prev.props.filter((p) => p.id !== selectedProp.id) }))
                  setSelectedEntity(null)
                }}
              >
                {t('s3dBtnDeleteProp')}
              </button>
            </div>
          )}

          {/* H3 Prompt Compiler & Capture to Shot */}
          <div className="stage3d-subpanel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span className="stage3d-subpanel-title" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <StudioIcon name="spark" size={12} />
                {t('s3dPromptCompilerTitle')}
              </span>
              <button
                className="btn btn-xs"
                onClick={() => {
                  setPromptDirty(false)
                  setCompiledPrompt(compileStage3DToH3Prompt(scene))
                }}
              >
                {t('s3dBtnRecompile')}
              </button>
            </div>
            <PromptTextarea
              className="textarea"
              data-testid="stage3d-compiled-prompt"
              style={{ minHeight: 74, fontSize: 11 }}
              value={compiledPrompt}
              onChange={(value) => {
                setPromptDirty(true)
                setCompiledPrompt(value)
              }}
            />
            <div className="field" style={{ marginTop: 6 }}>
              <label className="field-label">{t('s3dTargetShotLabel')}</label>
              <select
                className="select"
                value={targetShotId}
                onChange={(e) => setTargetShotId(e.target.value)}
              >
                <option value="">{t('s3dTargetShotAutoNew')}</option>
                {shots.map((s) => (
                  <option key={s.id} value={s.id}>{s.code} · {s.title}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              {targetShotId && (
                <button
                  className="btn btn-xs"
                  disabled={busy}
                  onClick={() => void onSyncShotPrompt(targetShotId, compiledPrompt)}
                >
                  {t('s3dBtnSyncPromptOnly')}
                </button>
              )}
              <button
                className="btn uxcp-draft-btn"
                style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                data-testid="btn-stage3d-capture-shot"
                disabled={busy || capturing}
                onClick={() => void handleCaptureToShot()}
              >
                {!capturing && <StudioIcon name="camera" size={12} />}
                {capturing ? t('s3dCapturingBtn') : t('s3dBtnCaptureToShot')}
              </button>
            </div>
            {targetShotId && (
              <button
                className="btn btn-xs"
                style={{ width: '100%', marginTop: 6 }}
                onClick={() => onOpenShotInVideo(targetShotId)}
              >
                {t('s3dBtnOpenShotVideo')}
              </button>
            )}
          </div>
        </div>
      </aside>
      </div>
      {showBlocking2D && (
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 12 }}>
          <Stage2DBlockingPanel
            stage3dActors={scene.actors}
            stage3dCamera={scene.cameras.find((c) => c.id === scene.activeCameraId) ?? scene.cameras[0]}
            busy={busy}
            lang={lang}
            onNotify={onNotify}
            onSyncToStage3D={async (bState) => {
              const res = await window.directCut?.callMcpTool?.('manage_stage3d', {
                action: 'sync_blocking_2d',
                direction: '2d_to_3d',
                blocking2d: bState,
                persist: true
              })
              if (res && !res.ok) {
                onNotify(res.error || 'Sync failed', true)
                return
              }
              await onRefreshState()
            }}
            onApplyCoveragePlan={async (planId) => {
              const res = await window.directCut?.callMcpTool?.('manage_stage3d', {
                action: 'apply_coverage_plan',
                planId
              })
              if (res && !res.ok) {
                onNotify(res.error || 'Apply coverage failed', true)
                return
              }
              await onRefreshState()
            }}
          />
        </div>
      )}
    </div>
  )
}
