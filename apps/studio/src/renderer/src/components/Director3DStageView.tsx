// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildMediaUrl,
  type ScultaBuildResult,
  type Stage3DActor,
  type Stage3DActorPose,
  type Stage3DCamera,
  type Stage3DProp,
  type Stage3DSceneState,
  type StudioAsset,
  type StudioShot
} from '@shared/studioTypes'
import {
  ACTOR_COLOR_PALETTE,
  ACTOR_POSE_OPTIONS,
  STAGE3D_LIGHTING_PRESETS,
  STAGE3D_PRESETS,
  applyCameraFramingPreset,
  compileStage3DToH3Prompt,
  createPresetSceneState,
  lensMmToFovDeg,
  makeCameraBasis,
  computeOrbitEye,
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
}

const SCULTA_PRESETS: Array<{ id: string; label: string; code: string }> = [
  {
    id: 'cyber_street_lamp',
    label: '赛博霓虹路灯',
    code: 'cyl(0.12, 3.6, segs=12, at=(0,1.8,0)) | mat("pole", color=(0.35,0.42,0.52), metallic=0.8)\nbox(0.85, 0.22, 0.14, at=(0.35,3.5,0)) | mat("arm", color=(0.22,0.8,0.95), metallic=0.3)\nbox(0.32, 0.48, 0.1, at=(0.68,3.35,0)) | mat("lamp", color=(0.95,0.3,0.72), metallic=0.1)'
  },
  {
    id: 'scifi_airlock_door',
    label: '科幻气闸舱门',
    code: 'arch(2.2, 2.8, 0.45, at=(0,0,0)) | mat("frame", color=(0.48,0.55,0.65), metallic=0.7)\nbox(0.35, 0.35, 2.4, at=(-1.25,1.2,0)) | mat("ribL", color=(0.25,0.68,0.95), metallic=0.6)\nbox(0.35, 0.35, 2.4, at=(1.25,1.2,0)) | mat("ribR", color=(0.25,0.68,0.95), metallic=0.6)'
  },
  {
    id: 'tang_pavilion_base',
    label: '唐风朱栏台基',
    code: 'box(3.4, 3.4, 0.32, at=(0,0.16,0)) | mat("stone", color=(0.48,0.45,0.42), roughness=0.8)\npillar(0.16, 2.8, at=(-1.3,1.5,1.3)) | mat("col1", color=(0.74,0.14,0.14))\npillar(0.16, 2.8, at=(1.3,1.5,1.3)) | mat("col2", color=(0.74,0.14,0.14))\nbox(3.2, 3.2, 0.25, at=(0,2.95,0)) | mat("roof", color=(0.25,0.22,0.24))'
  },
  {
    id: 'hero_prop_pedestal',
    label: '英雄道具展台',
    code: 'cyl(0.95, 0.24, segs=16, at=(0,0.12,0)) | mat("base", color=(0.2,0.24,0.3))\ncyl(0.62, 0.9, segs=16, at=(0,0.68,0)) | mat("pedestal", color=(0.82,0.65,0.32), metallic=0.7)\nsphere(0.32, segs=14, at=(0,1.48,0)) | mat("orb", color=(0.24,0.78,0.98), metallic=0.4)'
  },
  {
    id: 'interior_stage_room',
    label: '室内片场桌椅',
    code: 'box(1.8, 0.9, 0.08, at=(0,0.78,0)) | mat("tabletop", color=(0.56,0.4,0.26))\ncyl(0.06, 0.76, segs=8, at=(-0.75,0.38,-0.32)) | mat("leg1", color=(0.2,0.22,0.25))\ncyl(0.06, 0.76, segs=8, at=(0.75,0.38,0.32)) | mat("leg2", color=(0.2,0.22,0.25))\nbox(0.55, 0.5, 0.85, at=(0,0.42,0.95)) | mat("chair", color=(0.9,0.42,0.2))'
  }
]

const DEFAULT_ORBIT: Stage3DOrbitView = {
  yaw: 0.48,
  pitch: 0.34,
  distance: 10.2,
  target: [0, 1.0, -0.4]
}

const PROP_TEMPLATES: Array<{ kind: Stage3DProp['kind']; label: string; scale: [number, number, number]; color: string }> = [
  { kind: 'table', label: '桌案', scale: [1.5, 1.0, 0.8], color: '#94a3b8' },
  { kind: 'arch', label: '门框', scale: [1.1, 1.1, 1.0], color: '#64748b' },
  { kind: 'lamp', label: '路灯', scale: [1.0, 1.0, 1.0], color: '#38bdf8' },
  { kind: 'pillar', label: '柱廊', scale: [1.0, 1.15, 1.0], color: '#78716c' },
  { kind: 'screen', label: '灯牌', scale: [1.8, 1.1, 0.2], color: '#ec4899' }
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
  onNotify
}) => {
  const [scene, setScene] = useState<Stage3DSceneState>(() =>
    initialStage3d && initialStage3d.actors ? initialStage3d : createPresetSceneState('cyber_alley')
  )
  const [orbit, setOrbit] = useState<Stage3DOrbitView>(DEFAULT_ORBIT)
  const [selectedEntity, setSelectedEntity] = useState<{ kind: 'actor' | 'prop' | 'camera'; id: string } | null>(() => {
    const firstActor = initialStage3d?.actors?.[0]
    return firstActor ? { kind: 'actor', id: firstActor.id } : null
  })
  const [dragMode, setDragMode] = useState<'smart' | 'orbit' | 'move'>('smart')
  const [showGuides, setShowGuides] = useState(true)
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
      : createPresetSceneState(presetId)
    setScene(next)
    setPromptDirty(false)
    if (next.actors[0]) {
      setSelectedEntity({ kind: 'actor', id: next.actors[0].id })
    }
    onNotify(`已切换 3D 场景白盒: ${next.sceneName || presetId}`)
  }

  const handleAddActor = () => {
    const idx = scene.actors.length
    const colorObj = ACTOR_COLOR_PALETTE[idx % ACTOR_COLOR_PALETTE.length]
    const newActor: Stage3DActor = {
      id: `actor_${Date.now().toString(36)}`,
      name: `演员 ${String.fromCharCode(65 + (idx % 26))}`,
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

  const handleAddProp = (tpl: (typeof PROP_TEMPLATES)[number]) => {
    const newProp: Stage3DProp = {
      id: `prop_${Date.now().toString(36)}`,
      name: `${tpl.label} #${scene.props.length + 1}`,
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
      name: `机位 #${idx}`,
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
        onNotify(saveRes.error || '3D 取景器截帧落盘失败', true)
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
        onNotify(res.error || '写入分镜失败', true)
        return
      }
      await onRefreshState()
      onNotify(`3D 取景器已截帧导入素材并绑定首帧 (${saveRes.filePath.split(/[\\/]/).pop()})`)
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
      const parsed = parseGlbArrayBuffer(buf)
      const placement: Stage3DGlbPlacement = {
        id: `glb_${Date.now().toString(36)}`,
        name: label,
        mesh: parsed,
        position: [0, 0, -0.4],
        rotationY: 0,
        scale: 1
      }
      setGlbModels((prev) => [...prev, placement])
      onNotify(`已加载 .glb 模型「${label}」(${parsed.triangleCount} 三角面 / ${parsed.vertexCount} 顶点)`)
    } catch (err) {
      onNotify(`解析 .glb 失败: ${err instanceof Error ? err.message : String(err)}`, true)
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
        onNotify(res.error || 'Sculta 生成 .glb 失败', true)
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
      onNotify(`已完成 ${imported}/3 张多视角 3D 参考图渲染并导入素材库`)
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
    <div className="stage3d-shell" data-testid="view-director-3d">
      {/* Left Narrow Rail: Presets, Lighting, Scene Roster / Sculta .glb */}
      <aside className="stage3d-left-rail">
        <div className="panel-header" style={{ padding: '6px 8px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, width: '100%' }}>
            <button
              type="button"
              className={`btn btn-xs ${leftTab === 'scene' ? 'btn-accent' : ''}`}
              onClick={() => setLeftTab('scene')}
            >
              🎬 片场调度
            </button>
            <button
              type="button"
              data-testid="tab-stage3d-sculta"
              className={`btn btn-xs ${leftTab === 'sculta' ? 'btn-accent' : ''}`}
              onClick={() => setLeftTab('sculta')}
            >
              🧱 Sculta .glb
            </button>
          </div>
        </div>
        {leftTab === 'sculta' ? (
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div className="field">
              <label className="field-label">5 套 Sculta 建模预设脚本</label>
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
                    setScultaName(p.label)
                  }
                }}
              >
                {SCULTA_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field-label">模型名称</label>
              <input
                className="input"
                value={scultaName}
                onChange={(e) => setScultaName(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">Sculta-Pipe 建模指令</label>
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
                className="btn btn-xs btn-accent"
                style={{ flex: 1 }}
                data-testid="btn-stage3d-sculta-build"
                disabled={busy || buildingGlb}
                onClick={() => void handleScultaBuildGlb()}
              >
                {buildingGlb ? '生成中...' : '🧱 生成 .glb 并渲染'}
              </button>
              <button
                type="button"
                className="btn btn-xs"
                onClick={async () => {
                  const p = await window.directStudio.pickFile({
                    title: '打开本地 glTF Binary (.glb)',
                    filters: [{ name: 'glTF Binary', extensions: ['glb'] }]
                  })
                  if (p) {
                    await window.directStudio.callTool('manage_sculta_3d', { action: 'import_glb', outputPath: p })
                    await onRefreshState()
                    await loadGlbFileIntoStage(p, p.split(/[\\/]/).pop() || 'Model.glb')
                  }
                }}
              >
                📂 打开
              </button>
            </div>

            {lastScultaResult && (
              <div className="stage3d-subpanel" style={{ fontSize: 10.5, lineHeight: 1.5 }} data-testid="sculta-build-result">
                <div style={{ color: 'var(--green)', fontWeight: 700 }}>✓ 已构建: {lastScultaResult.glbPath.split(/[\\/]/).pop()}</div>
                <div style={{ color: 'var(--text-1)' }}>
                  引擎: {lastScultaResult.engine} · {lastScultaResult.triangleCount} 面 · {(lastScultaResult.bytes / 1024).toFixed(1)} KiB
                </div>
              </div>
            )}

            {assets.some((a) => /\.glb$/i.test(a.filePath)) && (
              <div className="field">
                <label className="field-label">工程内 .glb 资产快速挂载</label>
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
                        <span>🧊 {a.name}</span>
                        <span style={{ color: 'var(--accent)' }}>＋ 挂载</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {glbModels.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                <div className="field-label">视口内已挂载 .glb ({glbModels.length})</div>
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
                          卸载
                        </button>
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-2)', marginBottom: 4 }}>
                        {gm.mesh.triangleCount} 三角面 · 缩放 {gm.scale.toFixed(2)}× · 旋转 {gm.rotationY}°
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
              className="btn btn-xs btn-purple"
              data-testid="btn-stage3d-multiview-capture"
              disabled={busy || capturing}
              onClick={() => void handleMultiviewCaptureToAssets()}
            >
              📸 一键三视角截帧导入素材库
            </button>
          </div>
        ) : (
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="field">
            <label className="field-label">6 套预设 3D 场景白盒</label>
            <select
              className="select"
              data-testid="stage3d-preset-select"
              value={scene.presetId}
              onChange={(e) => void handleLoadPreset(e.target.value as Stage3DPresetId)}
            >
              {STAGE3D_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label} ({p.badge})</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label">5 种光照着色预设</label>
            <div className="stage3d-lighting-list">
              {STAGE3D_LIGHTING_PRESETS.map((lp) => {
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

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span className="field-label" style={{ margin: 0 }}>演员调度 ({scene.actors.length})</span>
              <button
                className="btn btn-xs btn-accent"
                data-testid="btn-stage3d-add-actor"
                onClick={handleAddActor}
              >
                ＋ 演员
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

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span className="field-label" style={{ margin: 0 }}>虚拟摄像机 ({scene.cameras.length})</span>
              <button
                className="btn btn-xs btn-purple"
                data-testid="btn-stage3d-add-camera"
                onClick={handleAddCamera}
              >
                ＋ 机位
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
                    <span>📷</span>
                    <span className="stage3d-entity-name">{c.name}</span>
                    <span className="stage3d-entity-meta">{c.lensMm}mm · {c.aspectRatio}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <div className="field-label">快速放置道具 ({scene.props.length})</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
              {PROP_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.kind}
                  className="btn btn-xs"
                  onClick={() => handleAddProp(tpl)}
                >
                  ＋{tpl.label}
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
        <div className="stage3d-viewport-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="status-pill">
              🎬 纯软件 3D 透视软光栅 · {scene.sceneName || scene.presetId}
            </span>
            <button
              className={`btn btn-xs ${dragMode === 'smart' ? 'btn-accent' : ''}`}
              onClick={() => setDragMode('smart')}
              title="点中演员/道具/机位拖拽移动，点空白旋转视角"
            >
              ✋ 智能交互
            </button>
            <button
              className={`btn btn-xs ${dragMode === 'orbit' ? 'btn-accent' : ''}`}
              onClick={() => setDragMode('orbit')}
            >
              🔄 仅旋转视角
            </button>
            <button
              className="btn btn-xs"
              onClick={() => setOrbit(DEFAULT_ORBIT)}
            >
              ⟲ 重置观察角
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={scene.gridEnabled !== false}
                onChange={(e) => updateScene((prev) => ({ ...prev, gridEnabled: e.target.checked }))}
              />
              地板网格
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={showGuides}
                onChange={(e) => setShowGuides(e.target.checked)}
              />
              三分线/安全框
            </label>
          </div>
        </div>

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
            左键拖空白：Orbit 旋转 · 左键拖物体：地面走位 · 滚轮：缩放 · Shift+拖拽/右键：平移地板
          </div>
        </div>
      </div>

      {/* Right Column: Live Camera Viewfinder + Framing + H3 Prompt Compiler */}
      <aside className="stage3d-right-inspector">
        <div className="panel-header">
          <span className="panel-title">📷 主摄影机取景器 &amp; 导演台</span>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Viewfinder Box */}
          <div className="stage3d-viewfinder-card">
            <div className="stage3d-viewfinder-head">
              <b>{activeCamera?.name || '主摄影机'}</b>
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
                      className={`btn btn-xs ${activeCamera.lensMm === mm ? 'btn-accent' : ''}`}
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
                      className={`btn btn-xs ${activeCamera.aspectRatio === ar ? 'btn-purple' : ''}`}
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
                  {(
                    [
                      ['wide', '全景'],
                      ['mcu', '中近景'],
                      ['low_angle', '低仰拍'],
                      ['ots_a', '过肩正打'],
                      ['ots_b', '过肩反打']
                    ] as Array<[Stage3DShotFraming, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      className="btn btn-xs"
                      data-testid={`btn-stage3d-framing-${id}`}
                      onClick={() => handleFramingPreset(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Selected Actor / Prop / Camera Inspector */}
          {selectedActor && (
            <div className="stage3d-subpanel">
              <div className="stage3d-subpanel-title">🧑 演员属性 · {selectedActor.name}</div>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label">名称</label>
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
                  <label className="field-label">姿态预设</label>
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
                    {ACTOR_POSE_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label className="field-label">水平朝向 ({Math.round(selectedActor.rotationY)}°)</label>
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
                <span style={{ fontSize: 10.5, color: 'var(--text-1)' }}>主色:</span>
                {ACTOR_COLOR_PALETTE.map((c) => (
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
                    删除
                  </button>
                )}
              </div>
            </div>
          )}

          {selectedProp && (
            <div className="stage3d-subpanel">
              <div className="stage3d-subpanel-title">🧱 道具属性 · {selectedProp.name}</div>
              <div className="field">
                <label className="field-label">水平旋转 ({Math.round(selectedProp.rotationY)}°)</label>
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
                删除道具
              </button>
            </div>
          )}

          {/* H3 Prompt Compiler & Capture to Shot */}
          <div className="stage3d-subpanel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span className="stage3d-subpanel-title" style={{ margin: 0 }}>✨ H3 首帧空间提示词编译器</span>
              <button
                className="btn btn-xs"
                onClick={() => {
                  setPromptDirty(false)
                  setCompiledPrompt(compileStage3DToH3Prompt(scene))
                }}
              >
                重新编译
              </button>
            </div>
            <textarea
              className="textarea"
              data-testid="stage3d-compiled-prompt"
              style={{ minHeight: 74, fontSize: 11 }}
              value={compiledPrompt}
              onChange={(e) => {
                setPromptDirty(true)
                setCompiledPrompt(e.target.value)
              }}
            />
            <div className="field" style={{ marginTop: 6 }}>
              <label className="field-label">目标分镜（留空则自动新建分镜）</label>
              <select
                className="select"
                value={targetShotId}
                onChange={(e) => setTargetShotId(e.target.value)}
              >
                <option value="">＋ 自动新建分镜</option>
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
                  仅同步提示词
                </button>
              )}
              <button
                className="btn btn-accent"
                style={{ flex: 1 }}
                data-testid="btn-stage3d-capture-shot"
                disabled={busy || capturing}
                onClick={() => void handleCaptureToShot()}
              >
                {capturing ? '截帧绑定中...' : '📸 截帧写入分镜并导入素材'}
              </button>
            </div>
            {targetShotId && (
              <button
                className="btn btn-xs"
                style={{ width: '100%', marginTop: 6 }}
                onClick={() => onOpenShotInVideo(targetShotId)}
              >
                前往视频制片台查看该分镜 →
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
