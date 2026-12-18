// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type {
  Stage3DActor,
  Stage3DActorPose,
  Stage3DCamera,
  Stage3DLightingPreset,
  Stage3DProp,
  Stage3DSceneState,
  Stage3DVec3
} from '../studioTypes'
import { tStudio, type UILanguage } from '../../i18nStudio'

export type Stage3DPresetId =
  | 'cyber_alley'
  | 'orbital_station'
  | 'tang_courtyard'
  | 'studio_portrait'
  | 'rooftop_noir'
  | 'kpop_runway'

export type Stage3DLightingId =
  | 'daylight_5600k'
  | 'cyber_neon'
  | 'golden_sunset'
  | 'stage_5000k'
  | 'studio_soft'

export type Stage3DFocalLength = 24 | 35 | 50 | 85
export type Stage3DAspectRatio = '16:9' | '9:16' | '21:9'
export type Stage3DShotFraming = 'wide' | 'mcu' | 'low_angle' | 'ots_a' | 'ots_b'

export interface Stage3DOrbitView {
  yaw: number // radians
  pitch: number // radians
  distance: number
  target: Stage3DVec3
}

export function getStage3DLightingPresets(
  lang?: UILanguage
): Array<Stage3DLightingPreset & { id: Stage3DLightingId; promptDesc: string }> {
  return [
    {
      id: 'daylight_5600k',
      name: tStudio(lang, 's3dLightDaylight'),
      keyColor: '#fff8ea',
      keyIntensity: 0.85,
      keyAzimuthDeg: 38,
      keyElevationDeg: 54,
      fillColor: '#a8cdf5',
      fillIntensity: 0.34,
      ambientColor: '#cde1f8',
      ambientIntensity: 0.42,
      skyTopColor: '#234972',
      skyBottomColor: '#91badb',
      fogColor: '#8db2d0',
      fogDensity: 0.015,
      promptDesc: 'bright natural 5600K daylight, crisp soft shadows, clear azure sky bounce'
    },
    {
      id: 'cyber_neon',
      name: tStudio(lang, 's3dLightCyberNeon'),
      keyColor: '#38dcff',
      keyIntensity: 0.82,
      keyAzimuthDeg: 45,
      keyElevationDeg: 38,
      fillColor: '#f43fb4',
      fillIntensity: 0.65,
      ambientColor: '#4c5e9c',
      ambientIntensity: 0.32,
      skyTopColor: '#070b1a',
      skyBottomColor: '#1d153b',
      fogColor: '#181434',
      fogDensity: 0.032,
      promptDesc: 'cyberpunk night lighting with cyan key light and magenta neon rim highlights on wet pavement'
    },
    {
      id: 'golden_sunset',
      name: tStudio(lang, 's3dLightGoldenSunset'),
      keyColor: '#ffb35c',
      keyIntensity: 0.9,
      keyAzimuthDeg: 62,
      keyElevationDeg: 20,
      fillColor: '#93a3f8',
      fillIntensity: 0.35,
      ambientColor: '#ba8291',
      ambientIntensity: 0.38,
      skyTopColor: '#2b2042',
      skyBottomColor: '#d97745',
      fogColor: '#a66253',
      fogDensity: 0.022,
      promptDesc: 'warm golden hour sunset low-angle raking sunlight with amber highlights and cool violet shadow fill'
    },
    {
      id: 'stage_5000k',
      name: tStudio(lang, 's3dLightStage5000k'),
      keyColor: '#fffaf4',
      keyIntensity: 0.96,
      keyAzimuthDeg: 18,
      keyElevationDeg: 70,
      fillColor: '#78a5ff',
      fillIntensity: 0.52,
      ambientColor: '#666b8a',
      ambientIntensity: 0.25,
      skyTopColor: '#06070c',
      skyBottomColor: '#151828',
      fogColor: '#111424',
      fogDensity: 0.028,
      promptDesc: 'dramatic 5000K overhead concert spotlight cutting through subtle haze with crisp cool rim light'
    },
    {
      id: 'studio_soft',
      name: tStudio(lang, 's3dLightStudioSoft'),
      keyColor: '#fffcf6',
      keyIntensity: 0.64,
      keyAzimuthDeg: 48,
      keyElevationDeg: 42,
      fillColor: '#e8f2ff',
      fillIntensity: 0.52,
      ambientColor: '#e4e8ee',
      ambientIntensity: 0.54,
      skyTopColor: '#2c313c',
      skyBottomColor: '#5c6472',
      fogColor: '#484f5c',
      fogDensity: 0.01,
      promptDesc: 'clean commercial studio dual softbox lighting, balanced wrap-around illumination and gentle roll-off'
    }
  ]
}

export const STAGE3D_LIGHTING_PRESETS: Array<Stage3DLightingPreset & { id: Stage3DLightingId; promptDesc: string }> =
  getStage3DLightingPresets('en')

export function getStage3DPresets(
  lang?: UILanguage
): Array<{
  id: Stage3DPresetId
  label: string
  badge: string
  defaultLighting: Stage3DLightingId
  promptEnv: string
}> {
  return [
    {
      id: 'cyber_alley',
      label: tStudio(lang, 's3dPresetCyberAlleyName'),
      badge: tStudio(lang, 's3dPresetCyberAlleyTag'),
      defaultLighting: 'cyber_neon',
      promptEnv: 'narrow futuristic urban alley flanked by towering facades, vertical glowing signage and wet asphalt'
    },
    {
      id: 'orbital_station',
      label: tStudio(lang, 's3dPresetOrbitalName'),
      badge: tStudio(lang, 's3dPresetOrbitalTag'),
      defaultLighting: 'stage_5000k',
      promptEnv: 'sleek orbital space station corridor with structural ribs, observation viewport and console deck'
    },
    {
      id: 'tang_courtyard',
      label: tStudio(lang, 's3dPresetTangName'),
      badge: tStudio(lang, 's3dPresetTangTag'),
      defaultLighting: 'golden_sunset',
      promptEnv: 'traditional Tang dynasty wooden courtyard veranda with vermilion pillars, stone steps and gate arch'
    },
    {
      id: 'studio_portrait',
      label: tStudio(lang, 's3dPresetPortraitName'),
      badge: tStudio(lang, 's3dPresetPortraitTag'),
      defaultLighting: 'studio_soft',
      promptEnv: 'clean curved seamless cyclorama photography studio with softbox rigs and pedestal stage'
    },
    {
      id: 'rooftop_noir',
      label: tStudio(lang, 's3dPresetRooftopName'),
      badge: tStudio(lang, 's3dPresetRooftopTag'),
      defaultLighting: 'golden_sunset',
      promptEnv: 'high-rise urban concrete rooftop with parapet walls, HVAC units, iron doorway and skyline silhouette'
    },
    {
      id: 'kpop_runway',
      label: tStudio(lang, 's3dPresetKpopName'),
      badge: tStudio(lang, 's3dPresetKpopTag'),
      defaultLighting: 'stage_5000k',
      promptEnv: 'elevated catwalk performance stage with towering LED backdrop frame and symmetrical lighting trusses'
    }
  ]
}

export const STAGE3D_PRESETS = getStage3DPresets('en')

export function getActorPoseOptions(
  lang?: UILanguage
): Array<{ id: Stage3DActorPose; label: string; promptEn: string }> {
  return [
    { id: 'hero_stand', label: tStudio(lang, 's3dPoseHeroStand'), promptEn: 'standing poised upright in hero stance' },
    { id: 'talk', label: tStudio(lang, 's3dPoseTalk'), promptEn: 'gesturing mid-conversation' },
    { id: 'walk', label: tStudio(lang, 's3dPoseWalk'), promptEn: 'walking steadily across the set' },
    { id: 'run', label: tStudio(lang, 's3dPoseRun'), promptEn: 'striding forward in dynamic motion' },
    { id: 'action', label: tStudio(lang, 's3dPoseAction'), promptEn: 'in an alert combat stance with one arm raised' },
    { id: 'sit', label: tStudio(lang, 's3dPoseSit'), promptEn: 'seated calmly' },
    { id: 'idle', label: tStudio(lang, 's3dPoseIdle'), promptEn: 'standing naturally' }
  ]
}

export const ACTOR_POSE_OPTIONS = getActorPoseOptions('en')

export function getActorColorPalette(lang?: UILanguage): Array<{ label: string; value: string }> {
  return [
    { label: tStudio(lang, 's3dColorFlameOrange'), value: '#ff6b35' },
    { label: tStudio(lang, 's3dColorSkyBlue'), value: '#38bdf8' },
    { label: tStudio(lang, 's3dColorNeonPurple'), value: '#a855f7' },
    { label: tStudio(lang, 's3dColorEmeraldGreen'), value: '#10b981' },
    { label: tStudio(lang, 's3dColorAmberGold'), value: '#f59e0b' },
    { label: tStudio(lang, 's3dColorRoseRed'), value: '#fb7185' }
  ]
}

export const ACTOR_COLOR_PALETTE = getActorColorPalette('en')

export function lensMmToFovDeg(lensMm: number): number {
  const sensorHeightMm = 22
  return Math.round((2 * Math.atan(sensorHeightMm / (2 * Math.max(12, lensMm))) * 180) / Math.PI)
}

export function getLightingPresetById(
  id: string,
  lang?: UILanguage
): Stage3DLightingPreset & { promptDesc?: string } {
  const list = getStage3DLightingPresets(lang)
  return list.find((l) => l.id === id) || list[0]
}

export function createPresetSceneState(presetId: Stage3DPresetId, lang?: UILanguage): Stage3DSceneState {
  const presets = getStage3DPresets(lang)
  const meta = presets.find((p) => p.id === presetId) || presets[0]
  const lighting = getLightingPresetById(meta.defaultLighting, lang)
  const baseCameras: Stage3DCamera[] = [
    {
      id: 'cam_main',
      name: tStudio(lang, 's3dCamMainName'),
      lensMm: 35,
      position: [0.3, 1.55, 5.4],
      target: [0, 1.15, 0],
      fov: lensMmToFovDeg(35),
      aspectRatio: '16:9',
      shotType: 'wide'
    },
    {
      id: 'cam_close',
      name: tStudio(lang, 's3dCamCloseName'),
      lensMm: 50,
      position: [-1.8, 1.5, 2.7],
      target: [0.1, 1.35, -0.3],
      fov: lensMmToFovDeg(50),
      aspectRatio: '16:9',
      shotType: 'mcu'
    }
  ]

  switch (presetId) {
    case 'cyber_alley':
      return {
        presetId,
        sceneName: meta.label,
        environment: meta.promptEnv,
        groundSize: 16,
        gridEnabled: true,
        activeCameraId: 'cam_main',
        lighting,
        actors: [
          {
            id: 'actor_1',
            name: tStudio(lang, 's3dActorLeadA'),
            role: 'lead',
            position: [-0.55, 0, 0.4],
            rotationY: 22,
            scale: 1,
            pose: 'hero_stand',
            color: '#ff6b35',
            visible: true
          },
          {
            id: 'actor_2',
            name: tStudio(lang, 's3dActorRivalB'),
            role: 'rival',
            position: [0.85, 0, -1.2],
            rotationY: -152,
            scale: 1,
            pose: 'talk',
            color: '#38bdf8',
            visible: true
          }
        ],
        props: [
          { id: 'prop_lwall', name: tStudio(lang, 's3dPropLeftBuilding'), kind: 'crate', position: [-4.2, 2.6, -1.5], rotationY: 0, scale: [1.8, 5.2, 9.5], color: '#2b344b' },
          { id: 'prop_rwall', name: tStudio(lang, 's3dPropRightBuilding'), kind: 'crate', position: [4.2, 2.9, -1.5], rotationY: 0, scale: [1.8, 5.8, 9.5], color: '#272f44' },
          { id: 'prop_lamp1', name: tStudio(lang, 's3dPropAlleyLamp'), kind: 'lamp', position: [-2.7, 0, 1.4], rotationY: 0, scale: [1, 1, 1], color: '#38bdf8' },
          { id: 'prop_neon1', name: tStudio(lang, 's3dPropNeonSign'), kind: 'screen', position: [2.85, 2.7, -1.4], rotationY: 0, scale: [0.3, 1.6, 1.2], color: '#ec4899' },
          { id: 'prop_gate', name: tStudio(lang, 's3dPropAlleyArch'), kind: 'arch', position: [0, 0, -5.2], rotationY: 0, scale: [1.5, 1.4, 1], color: '#475569' }
        ],
        cameras: baseCameras
      }

    case 'orbital_station':
      return {
        presetId,
        sceneName: meta.label,
        environment: meta.promptEnv,
        groundSize: 16,
        gridEnabled: true,
        activeCameraId: 'cam_main',
        lighting,
        actors: [
          {
            id: 'actor_1',
            name: tStudio(lang, 's3dActorCommander'),
            role: 'commander',
            position: [-0.4, 0, 0.2],
            rotationY: 18,
            scale: 1,
            pose: 'talk',
            color: '#38bdf8',
            visible: true
          },
          {
            id: 'actor_2',
            name: tStudio(lang, 's3dActorPilot'),
            role: 'pilot',
            position: [1.05, 0, -0.8],
            rotationY: -135,
            scale: 1,
            pose: 'hero_stand',
            color: '#f59e0b',
            visible: true
          }
        ],
        props: [
          { id: 'prop_console', name: tStudio(lang, 's3dPropCenterConsole'), kind: 'table', position: [0.1, 0, -1.3], rotationY: 0, scale: [2.2, 1.05, 0.9], color: '#64748b' },
          { id: 'prop_p1', name: tStudio(lang, 's3dPropLeftPillar'), kind: 'pillar', position: [-3.1, 0, -2.0], rotationY: 0, scale: [1, 1.2, 1], color: '#475569' },
          { id: 'prop_p2', name: tStudio(lang, 's3dPropRightPillar'), kind: 'pillar', position: [3.1, 0, -2.0], rotationY: 0, scale: [1, 1.2, 1], color: '#475569' },
          { id: 'prop_airlock', name: tStudio(lang, 's3dPropAirlockArch'), kind: 'arch', position: [0, 0, -4.6], rotationY: 0, scale: [1.4, 1.25, 1.2], color: '#94a3b8' },
          { id: 'prop_win', name: tStudio(lang, 's3dPropViewportWall'), kind: 'crate', position: [-4.1, 1.8, -0.5], rotationY: 0, scale: [0.5, 3.6, 8.2], color: '#334155' }
        ],
        cameras: baseCameras
      }

    case 'tang_courtyard':
      return {
        presetId,
        sceneName: meta.label,
        environment: meta.promptEnv,
        groundSize: 16,
        gridEnabled: true,
        activeCameraId: 'cam_main',
        lighting,
        actors: [
          {
            id: 'actor_1',
            name: tStudio(lang, 's3dActorHeroine'),
            role: 'heroine',
            position: [-0.7, 0, 0.4],
            rotationY: 36,
            scale: 1,
            pose: 'action',
            color: '#fb7185',
            visible: true
          },
          {
            id: 'actor_2',
            name: tStudio(lang, 's3dActorAssassin'),
            role: 'assassin',
            position: [1.0, 0, -1.1],
            rotationY: -145,
            scale: 1,
            pose: 'hero_stand',
            color: '#a855f7',
            visible: true
          }
        ],
        props: [
          { id: 'prop_pil1', name: tStudio(lang, 's3dPropCrimsonPillarL'), kind: 'pillar', position: [-2.6, 0, -2.2], rotationY: 0, scale: [1, 1.15, 1], color: '#b91c1c' },
          { id: 'prop_pil2', name: tStudio(lang, 's3dPropCrimsonPillarR'), kind: 'pillar', position: [2.6, 0, -2.2], rotationY: 0, scale: [1, 1.15, 1], color: '#b91c1c' },
          { id: 'prop_gate', name: tStudio(lang, 's3dPropMoonGate'), kind: 'arch', position: [0, 0, -4.5], rotationY: 0, scale: [1.35, 1.2, 1], color: '#991b1b' },
          { id: 'prop_tbl', name: tStudio(lang, 's3dPropStoneTable'), kind: 'table', position: [-1.9, 0, 0.9], rotationY: 15, scale: [1.3, 0.85, 0.8], color: '#78716c' },
          { id: 'prop_wall', name: tStudio(lang, 's3dPropScreenWall'), kind: 'crate', position: [0, 1.5, -5.3], rotationY: 0, scale: [8.8, 3.0, 0.5], color: '#57534e' }
        ],
        cameras: baseCameras
      }

    case 'studio_portrait':
      return {
        presetId,
        sceneName: meta.label,
        environment: meta.promptEnv,
        groundSize: 14,
        gridEnabled: true,
        activeCameraId: 'cam_main',
        lighting,
        actors: [
          {
            id: 'actor_1',
            name: tStudio(lang, 's3dActorHost'),
            role: 'host',
            position: [0, 0, 0],
            rotationY: 0,
            scale: 1,
            pose: 'hero_stand',
            color: '#ff6b35',
            visible: true
          }
        ],
        props: [
          { id: 'prop_cyc', name: tStudio(lang, 's3dPropCycWall'), kind: 'crate', position: [0, 1.9, -3.4], rotationY: 0, scale: [6.8, 3.8, 0.35], color: '#cbd5e1' },
          { id: 'prop_desk', name: tStudio(lang, 's3dPropDisplayDesk'), kind: 'table', position: [1.3, 0, 0.2], rotationY: -18, scale: [1.1, 0.95, 0.65], color: '#94a3b8' },
          { id: 'prop_softl', name: tStudio(lang, 's3dPropSoftboxL'), kind: 'lamp', position: [-2.5, 0, 1.6], rotationY: 35, scale: [0.9, 0.8, 0.9], color: '#f8fafc' },
          { id: 'prop_softr', name: tStudio(lang, 's3dPropSoftboxR'), kind: 'lamp', position: [2.5, 0, 1.6], rotationY: -35, scale: [0.9, 0.8, 0.9], color: '#f8fafc' }
        ],
        cameras: [
          { ...baseCameras[0], position: [0, 1.48, 3.8], target: [0, 1.25, 0], lensMm: 85, fov: lensMmToFovDeg(85), aspectRatio: '9:16' },
          { ...baseCameras[1], position: [1.2, 1.45, 3.1], target: [0, 1.2, 0], lensMm: 50, fov: lensMmToFovDeg(50), aspectRatio: '9:16' }
        ]
      }

    case 'rooftop_noir':
      return {
        presetId,
        sceneName: meta.label,
        environment: meta.promptEnv,
        groundSize: 16,
        gridEnabled: true,
        activeCameraId: 'cam_main',
        lighting,
        actors: [
          {
            id: 'actor_1',
            name: tStudio(lang, 's3dActorMaleLead'),
            role: 'lead',
            position: [-0.8, 0, 0.3],
            rotationY: 42,
            scale: 1,
            pose: 'talk',
            color: '#ff6b35',
            visible: true
          },
          {
            id: 'actor_2',
            name: tStudio(lang, 's3dActorMysterious'),
            role: 'antagonist',
            position: [0.95, 0, -0.85],
            rotationY: -135,
            scale: 1,
            pose: 'hero_stand',
            color: '#38bdf8',
            visible: true
          }
        ],
        props: [
          { id: 'prop_parapet', name: tStudio(lang, 's3dPropParapet'), kind: 'crate', position: [0, 0.55, -4.2], rotationY: 0, scale: [9.5, 1.1, 0.35], color: '#475569' },
          { id: 'prop_hvac', name: tStudio(lang, 's3dPropHvac'), kind: 'crate', position: [-3.0, 0.75, -1.8], rotationY: 0, scale: [1.8, 1.5, 1.4], color: '#64748b' },
          { id: 'prop_door', name: tStudio(lang, 's3dPropIronDoor'), kind: 'arch', position: [3.2, 0, -1.6], rotationY: -90, scale: [1.0, 1.05, 1.0], color: '#334155' },
          { id: 'prop_sky1', name: tStudio(lang, 's3dPropSkyscraperL'), kind: 'crate', position: [-3.4, 2.2, -7.2], rotationY: 0, scale: [2.2, 4.4, 2.2], color: '#1e293b' },
          { id: 'prop_sky2', name: tStudio(lang, 's3dPropSkyscraperR'), kind: 'crate', position: [2.6, 2.7, -7.6], rotationY: 0, scale: [2.6, 5.4, 2.2], color: '#1e293b' }
        ],
        cameras: baseCameras
      }

    case 'kpop_runway':
    default:
      return {
        presetId: 'kpop_runway',
        sceneName: meta.label,
        environment: meta.promptEnv,
        groundSize: 18,
        gridEnabled: true,
        activeCameraId: 'cam_main',
        lighting,
        actors: [
          {
            id: 'actor_1',
            name: tStudio(lang, 's3dActorCenterVocal'),
            role: 'center',
            position: [0, 0.25, 0.8],
            rotationY: 0,
            scale: 1,
            pose: 'run',
            color: '#ff6b35',
            visible: true
          },
          {
            id: 'actor_2',
            name: tStudio(lang, 's3dActorDancerL'),
            role: 'dancer',
            position: [-1.35, 0.25, -0.9],
            rotationY: 8,
            scale: 0.96,
            pose: 'hero_stand',
            color: '#a855f7',
            visible: true
          },
          {
            id: 'actor_3',
            name: tStudio(lang, 's3dActorDancerR'),
            role: 'dancer',
            position: [1.35, 0.25, -0.9],
            rotationY: -8,
            scale: 0.96,
            pose: 'hero_stand',
            color: '#38bdf8',
            visible: true
          }
        ],
        props: [
          { id: 'prop_runway', name: tStudio(lang, 's3dPropRunwayDeck'), kind: 'crate', position: [0, 0.125, -0.8], rotationY: 0, scale: [4.2, 0.25, 8.8], color: '#27272a' },
          { id: 'prop_led', name: tStudio(lang, 's3dPropLedBackdrop'), kind: 'screen', position: [0, 2.3, -5.1], rotationY: 0, scale: [6.4, 3.6, 0.3], color: '#6366f1' },
          { id: 'prop_truss1', name: tStudio(lang, 's3dPropTrussL'), kind: 'pillar', position: [-3.4, 0, -4.5], rotationY: 0, scale: [1, 1.5, 1], color: '#52525b' },
          { id: 'prop_truss2', name: tStudio(lang, 's3dPropTrussR'), kind: 'pillar', position: [3.4, 0, -4.5], rotationY: 0, scale: [1, 1.5, 1], color: '#52525b' }
        ],
        cameras: [
          { ...baseCameras[0], position: [0.2, 1.35, 5.8], target: [0, 1.35, 0], lensMm: 35, fov: lensMmToFovDeg(35), aspectRatio: '16:9' },
          { ...baseCameras[1], position: [-1.2, 1.55, 3.1], target: [0, 1.35, 0.6], lensMm: 50, fov: lensMmToFovDeg(50), aspectRatio: '16:9' }
        ]
      }
  }
}

/* =========================================================================
 * Pure Software 3D Math, Near-Plane Clipping & Painter Rasterizer
 * ========================================================================= */

type Vec3 = [number, number, number]

function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

function scale3(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s]
}

function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ]
}

function norm3(a: Vec3): Vec3 {
  const len = Math.hypot(a[0], a[1], a[2])
  if (len < 1e-6) return [0, 0, 1]
  return [a[0] / len, a[1] / len, a[2] / len]
}

function rotY(p: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]
}

function rotX(p: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]
}

function rotZ(p: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]
}

function hexToRgb(hex: string): [number, number, number] {
  const m = (hex || '').trim().replace('#', '')
  if (m.length === 3) {
    return [
      parseInt(m[0] + m[0], 16) || 180,
      parseInt(m[1] + m[1], 16) || 180,
      parseInt(m[2] + m[2], 16) || 180
    ]
  }
  if (m.length >= 6) {
    return [
      parseInt(m.slice(0, 2), 16) || 180,
      parseInt(m.slice(2, 4), 16) || 180,
      parseInt(m.slice(4, 6), 16) || 180
    ]
  }
  return [180, 180, 195]
}

export interface CameraBasis {
  eye: Vec3
  right: Vec3
  up: Vec3
  forward: Vec3
  focalPx: number
  cx: number
  cy: number
}

export function computeOrbitEye(orbit: Stage3DOrbitView): Vec3 {
  const cosP = Math.cos(orbit.pitch)
  const sinP = Math.sin(orbit.pitch)
  const sinY = Math.sin(orbit.yaw)
  const cosY = Math.cos(orbit.yaw)
  return [
    orbit.target[0] + orbit.distance * cosP * sinY,
    orbit.target[1] + orbit.distance * sinP,
    orbit.target[2] + orbit.distance * cosP * cosY
  ]
}

export function makeCameraBasis(
  eye: Vec3,
  target: Vec3,
  lensMm: number,
  viewportW: number,
  viewportH: number
): CameraBasis {
  const forward = norm3(sub3(target, eye))
  const worldUp: Vec3 = Math.abs(forward[1]) > 0.98 ? [0, 0, -1] : [0, 1, 0]
  const right = norm3(cross3(forward, worldUp))
  const up = norm3(cross3(right, forward))
  const sensorHeightMm = 22
  const vFov = 2 * Math.atan(sensorHeightMm / (2 * Math.max(12, lensMm)))
  const focalPx = (viewportH * 0.5) / Math.tan(vFov * 0.5)
  return {
    eye,
    right,
    up,
    forward,
    focalPx,
    cx: viewportW * 0.5,
    cy: viewportH * 0.5
  }
}

function worldToCam(p: Vec3, cam: CameraBasis): Vec3 {
  const d = sub3(p, cam.eye)
  return [dot3(d, cam.right), dot3(d, cam.up), dot3(d, cam.forward)]
}

function camToScreen(c: Vec3, cam: CameraBasis): [number, number] {
  const z = Math.max(0.05, c[2])
  return [cam.cx + (c[0] / z) * cam.focalPx, cam.cy - (c[1] / z) * cam.focalPx]
}

export function projectPointToScreen(
  p: Vec3,
  cam: CameraBasis
): { x: number; y: number; depth: number; visible: boolean } {
  const c = worldToCam(p, cam)
  if (c[2] <= 0.12) return { x: 0, y: 0, depth: c[2], visible: false }
  const [x, y] = camToScreen(c, cam)
  return { x, y, depth: c[2], visible: true }
}

export function screenToGroundPlane(
  sx: number,
  sy: number,
  cam: CameraBasis,
  planeY = 0
): Vec3 | null {
  const ndcX = (sx - cam.cx) / cam.focalPx
  const ndcY = (cam.cy - sy) / cam.focalPx
  const rayDir = norm3(add3(add3(scale3(cam.right, ndcX), scale3(cam.up, ndcY)), cam.forward))
  if (Math.abs(rayDir[1]) < 1e-4) return null
  const t = (planeY - cam.eye[1]) / rayDir[1]
  if (t <= 0.1 || t > 120) return null
  return add3(cam.eye, scale3(rayDir, t))
}

interface RenderPoly {
  pts: Vec3[]
  color: [number, number, number]
  emissive?: boolean
  stroke?: string
}

interface PreparedPoly {
  screenPts: Array<[number, number]>
  depth: number
  fillStyle: string
  strokeStyle: string
}

const NEAR_Z = 0.18

function clipPolyNearPlane(camPts: Vec3[]): Vec3[] {
  if (camPts.length < 3) return []
  const out: Vec3[] = []
  for (let i = 0; i < camPts.length; i++) {
    const a = camPts[i]
    const b = camPts[(i + 1) % camPts.length]
    const aIn = a[2] >= NEAR_Z
    const bIn = b[2] >= NEAR_Z
    if (aIn && bIn) {
      out.push(b)
    } else if (aIn && !bIn) {
      const t = (NEAR_Z - a[2]) / (b[2] - a[2])
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR_Z])
    } else if (!aIn && bIn) {
      const t = (NEAR_Z - a[2]) / (b[2] - a[2])
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR_Z])
      out.push(b)
    }
  }
  return out
}

function appendBoxPolys(
  polys: RenderPoly[],
  center: Vec3,
  size: Vec3,
  rotRadY: number,
  color: [number, number, number],
  opts?: { emissive?: boolean; stroke?: string; localRotX?: number; localRotZ?: number; pivotOffset?: Vec3 }
) {
  const hx = size[0] * 0.5
  const hy = size[1] * 0.5
  const hz = size[2] * 0.5
  const rawVerts: Vec3[] = [
    [-hx, -hy, hz],
    [hx, -hy, hz],
    [hx, hy, hz],
    [-hx, hy, hz],
    [-hx, -hy, -hz],
    [hx, -hy, -hz],
    [hx, hy, -hz],
    [-hx, hy, -hz]
  ]
  const piv = opts?.pivotOffset || [0, 0, 0]
  const verts = rawVerts.map((v) => {
    let p: Vec3 = [v[0] + piv[0], v[1] + piv[1], v[2] + piv[2]]
    if (opts?.localRotX) p = rotX(p, opts.localRotX)
    if (opts?.localRotZ) p = rotZ(p, opts.localRotZ)
    if (rotRadY) p = rotY(p, rotRadY)
    return add3(center, p)
  })

  const faces: number[][] = [
    [0, 1, 2, 3],
    [5, 4, 7, 6],
    [4, 0, 3, 7],
    [1, 5, 6, 2],
    [3, 2, 6, 7],
    [4, 5, 1, 0]
  ]
  for (const f of faces) {
    polys.push({
      pts: [verts[f[0]], verts[f[1]], verts[f[2]], verts[f[3]]],
      color,
      emissive: opts?.emissive,
      stroke: opts?.stroke
    })
  }
}

function normalizePose(pose: string): 'stand' | 'talk' | 'run' | 'walk' | 'action' | 'sit' {
  if (pose === 'sit' || pose === 'sitting') return 'sit'
  if (pose === 'run' || pose === 'running') return 'run'
  if (pose === 'walk') return 'walk'
  if (pose === 'talk' || pose === 'talking') return 'talk'
  if (pose === 'action' || pose === 'sword_draw') return 'action'
  return 'stand'
}

function appendActorPolys(polys: RenderPoly[], actor: Stage3DActor, isSelected: boolean) {
  if (actor.visible === false) return
  const s = actor.scale && actor.scale > 0.3 ? actor.scale : 1
  const rad = (actor.rotationY * Math.PI) / 180
  const baseRgb = hexToRgb(actor.color || '#ff6b35')
  const skinRgb: [number, number, number] = [235, 208, 188]
  const darkRgb: [number, number, number] = [
    Math.max(25, Math.round(baseRgb[0] * 0.48)),
    Math.max(25, Math.round(baseRgb[1] * 0.48)),
    Math.max(25, Math.round(baseRgb[2] * 0.48))
  ]
  const stroke = isSelected ? 'rgba(255, 255, 255, 0.78)' : 'rgba(15, 23, 42, 0.38)'
  const pose = normalizePose(actor.pose)

  const hipY = (pose === 'sit' ? 0.52 : 0.88) * s
  const torsoTilt = pose === 'run' ? 0.22 : pose === 'action' ? 0.14 : pose === 'walk' ? 0.08 : 0

  const place = (local: Vec3): Vec3 => {
    const p = rotY([local[0] * s, local[1] * s, local[2] * s], rad)
    return add3(actor.position, p)
  }

  if (pose === 'sit') {
    appendBoxPolys(polys, place([-0.12, 0.44, 0.2]), [0.15 * s, 0.15 * s, 0.46 * s], rad, darkRgb, { stroke })
    appendBoxPolys(polys, place([0.12, 0.44, 0.2]), [0.15 * s, 0.15 * s, 0.46 * s], rad, darkRgb, { stroke })
    appendBoxPolys(polys, place([-0.12, 0.22, 0.38]), [0.13 * s, 0.44 * s, 0.14 * s], rad, darkRgb, { stroke })
    appendBoxPolys(polys, place([0.12, 0.22, 0.38]), [0.13 * s, 0.44 * s, 0.14 * s], rad, darkRgb, { stroke })
  } else {
    const lLegPitch = pose === 'run' ? -0.45 : pose === 'walk' ? -0.24 : pose === 'action' ? -0.25 : 0
    const rLegPitch = pose === 'run' ? 0.48 : pose === 'walk' ? 0.24 : pose === 'action' ? 0.28 : 0
    appendBoxPolys(polys, place([-0.12, hipY / s, 0]), [0.15 * s, 0.86 * s, 0.16 * s], rad, darkRgb, {
      stroke,
      localRotX: lLegPitch,
      pivotOffset: [0, -0.43 * s, 0]
    })
    appendBoxPolys(polys, place([0.12, hipY / s, 0]), [0.15 * s, 0.86 * s, 0.16 * s], rad, darkRgb, {
      stroke,
      localRotX: rLegPitch,
      pivotOffset: [0, -0.43 * s, 0]
    })
  }

  const torsoY = hipY / s + 0.32
  appendBoxPolys(polys, place([0, torsoY, 0]), [0.42 * s, 0.56 * s, 0.24 * s], rad, baseRgb, {
    stroke,
    localRotX: torsoTilt
  })

  const lArmX = pose === 'run' ? 0.55 : pose === 'walk' ? 0.25 : pose === 'talk' ? -0.65 : pose === 'action' ? -0.35 : 0.08
  const rArmX = pose === 'run' ? -0.55 : pose === 'walk' ? -0.25 : pose === 'talk' ? -0.95 : pose === 'action' ? -1.45 : 0.08
  const rArmZ = pose === 'action' ? -0.35 : pose === 'talk' ? -0.18 : 0
  appendBoxPolys(polys, place([-0.29, torsoY + 0.22, 0]), [0.12 * s, 0.54 * s, 0.12 * s], rad, baseRgb, {
    stroke,
    localRotX: lArmX,
    pivotOffset: [0, -0.24 * s, 0]
  })
  appendBoxPolys(polys, place([0.29, torsoY + 0.22, 0]), [0.12 * s, 0.54 * s, 0.12 * s], rad, baseRgb, {
    stroke,
    localRotX: rArmX,
    localRotZ: rArmZ,
    pivotOffset: [0, -0.24 * s, 0]
  })

  if (pose === 'action') {
    appendBoxPolys(polys, place([0.42, torsoY + 0.42, 0.48]), [0.04 * s, 0.06 * s, 0.85 * s], rad, [226, 232, 240], {
      emissive: true,
      localRotX: -0.32
    })
  }

  const headY = torsoY + 0.44
  appendBoxPolys(polys, place([0, headY, 0.03 * Math.sin(torsoTilt)]), [0.24 * s, 0.26 * s, 0.24 * s], rad, skinRgb, {
    stroke
  })
  appendBoxPolys(polys, place([0, headY + 0.03, 0.125 + 0.03 * Math.sin(torsoTilt)]), [0.18 * s, 0.06 * s, 0.03 * s], rad, [30, 41, 59], {
    emissive: true
  })
}

function appendPropPolys(polys: RenderPoly[], prop: Stage3DProp, isSelected: boolean) {
  const rad = (prop.rotationY * Math.PI) / 180
  const rgb = hexToRgb(prop.color || '#64748b')
  const stroke = isSelected ? 'rgba(255, 255, 255, 0.78)' : 'rgba(15, 23, 42, 0.35)'
  const sx = prop.scale[0] || 1
  const sy = prop.scale[1] || 1
  const sz = prop.scale[2] || 1
  const place = (local: Vec3): Vec3 => add3(prop.position, rotY(local, rad))

  if (prop.kind === 'table') {
    const topY = 0.78 * sy
    appendBoxPolys(polys, place([0, topY, 0]), [sx, 0.09 * sy, sz], rad, rgb, { stroke })
    const lx = sx * 0.42
    const lz = sz * 0.38
    const legH = topY - 0.04 * sy
    for (const dx of [-lx, lx]) {
      for (const dz of [-lz, lz]) {
        appendBoxPolys(polys, place([dx, legH * 0.5, dz]), [0.08 * sx, legH, 0.08 * sz], rad, rgb, { stroke })
      }
    }
  } else if (prop.kind === 'chair') {
    appendBoxPolys(polys, place([0, 0.46 * sy, 0]), [0.46 * sx, 0.07 * sy, 0.46 * sz], rad, rgb, { stroke })
    appendBoxPolys(polys, place([0, 0.74 * sy, -0.2 * sz]), [0.46 * sx, 0.52 * sy, 0.07 * sz], rad, rgb, { stroke })
    for (const dx of [-0.18 * sx, 0.18 * sx]) {
      for (const dz of [-0.18 * sz, 0.18 * sz]) {
        appendBoxPolys(polys, place([dx, 0.22 * sy, dz]), [0.06 * sx, 0.44 * sy, 0.06 * sz], rad, rgb, { stroke })
      }
    }
  } else if (prop.kind === 'arch' || prop.kind === 'doorframe') {
    const w = 1.6 * sx
    const h = 2.4 * sy
    const d = 0.24 * sz
    appendBoxPolys(polys, place([-w * 0.45, h * 0.5, 0]), [0.18 * sx, h, d], rad, rgb, { stroke })
    appendBoxPolys(polys, place([w * 0.45, h * 0.5, 0]), [0.18 * sx, h, d], rad, rgb, { stroke })
    appendBoxPolys(polys, place([0, h + 0.1 * sy, 0]), [w + 0.22 * sx, 0.22 * sy, d * 1.15], rad, rgb, { stroke })
  } else if (prop.kind === 'lamp' || prop.kind === 'streetlight') {
    const h = 3.5 * sy
    appendBoxPolys(polys, place([0, h * 0.5, 0]), [0.12 * sx, h, 0.12 * sz], rad, [100, 116, 139], { stroke })
    appendBoxPolys(polys, place([0.35 * sx, h - 0.08, 0]), [0.78 * sx, 0.1 * sy, 0.14 * sz], rad, [148, 163, 184], { stroke })
    appendBoxPolys(polys, place([0.65 * sx, h - 0.16, 0]), [0.28 * sx, 0.09 * sy, 0.22 * sz], rad, rgb, { emissive: true })
  } else if (prop.kind === 'pillar') {
    const h = 3.2 * sy
    appendBoxPolys(polys, place([0, 0.12, 0]), [0.55 * sx, 0.24, 0.55 * sz], rad, rgb, { stroke })
    appendBoxPolys(polys, place([0, h * 0.5, 0]), [0.34 * sx, h, 0.34 * sz], rad, rgb, { stroke })
    appendBoxPolys(polys, place([0, h, 0]), [0.58 * sx, 0.22, 0.58 * sz], rad, rgb, { stroke })
  } else if (prop.kind === 'car') {
    appendBoxPolys(polys, place([0, 0.48 * sy, 0]), [1.85 * sx, 0.65 * sy, 4.1 * sz], rad, rgb, { stroke })
    appendBoxPolys(polys, place([0, 0.98 * sy, -0.15 * sz]), [1.55 * sx, 0.52 * sy, 2.1 * sz], rad, rgb, { stroke })
  } else if (prop.kind === 'screen' || prop.kind === 'neon_sign') {
    appendBoxPolys(polys, prop.position, [sx, sy, sz], rad, rgb, {
      emissive: true,
      stroke: isSelected ? '#ffffff' : 'rgba(255,255,255,0.45)'
    })
  } else {
    appendBoxPolys(polys, prop.position, [sx, sy, sz], rad, rgb, { stroke })
  }
}

interface ResolvedLightRig {
  keyDir: Vec3
  keyColor: [number, number, number]
  keyStrength: number
  fillDir: Vec3
  fillColor: [number, number, number]
  fillStrength: number
  ambientColor: [number, number, number]
  ambientStrength: number
  skyTop: string
  skyBottom: string
  floorBase: string
  gridColor: string
}

function resolveLightRig(lp: Stage3DLightingPreset): ResolvedLightRig {
  const az = ((lp.keyAzimuthDeg ?? 42) * Math.PI) / 180
  const el = ((lp.keyElevationDeg ?? 48) * Math.PI) / 180
  const keyDir: Vec3 = norm3([
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    Math.cos(el) * Math.cos(az)
  ])
  const fillDir: Vec3 = norm3([-keyDir[0], Math.max(0.25, keyDir[1] * 0.6), -keyDir[2]])
  const isDark = lp.id === 'cyber_neon' || lp.id === 'stage_5000k'
  return {
    keyDir,
    keyColor: hexToRgb(lp.keyColor || '#fff8ea'),
    keyStrength: lp.keyIntensity ?? 0.85,
    fillDir,
    fillColor: hexToRgb(lp.fillColor || '#a8cdf5'),
    fillStrength: lp.fillIntensity ?? 0.38,
    ambientColor: hexToRgb(lp.ambientColor || '#cde1f8'),
    ambientStrength: lp.ambientIntensity ?? 0.42,
    skyTop: lp.skyTopColor || '#192234',
    skyBottom: lp.skyBottomColor || '#526584',
    floorBase: isDark ? '#151824' : '#3d4554',
    gridColor: isDark ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.2)'
  }
}

function shadeColor(
  base: [number, number, number],
  normal: Vec3,
  light: ResolvedLightRig,
  emissive?: boolean
): string {
  if (emissive) {
    return `rgb(${Math.min(255, base[0] + 25)}, ${Math.min(255, base[1] + 25)}, ${Math.min(255, base[2] + 25)})`
  }
  const kd = Math.max(0, dot3(normal, light.keyDir))
  const rd = Math.max(0, dot3(normal, light.fillDir))
  const hemi = 0.5 + 0.5 * normal[1]

  const r = Math.min(
    255,
    Math.round(
      (base[0] / 255) *
        (light.ambientColor[0] * light.ambientStrength * (0.7 + 0.3 * hemi) +
          light.keyColor[0] * light.keyStrength * kd +
          light.fillColor[0] * light.fillStrength * rd)
    )
  )
  const g = Math.min(
    255,
    Math.round(
      (base[1] / 255) *
        (light.ambientColor[1] * light.ambientStrength * (0.7 + 0.3 * hemi) +
          light.keyColor[1] * light.keyStrength * kd +
          light.fillColor[1] * light.fillStrength * rd)
    )
  )
  const b = Math.min(
    255,
    Math.round(
      (base[2] / 255) *
        (light.ambientColor[2] * light.ambientStrength * (0.7 + 0.3 * hemi) +
          light.keyColor[2] * light.keyStrength * kd +
          light.fillColor[2] * light.fillStrength * rd)
    )
  )
  return `rgb(${r}, ${g}, ${b})`
}

export interface GlbTriangle {
  pts: [Vec3, Vec3, Vec3]
  color: [number, number, number]
}

export interface ParsedGlbMesh {
  triangles: GlbTriangle[]
  triangleCount: number
  vertexCount: number
  boundsMin: Vec3
  boundsMax: Vec3
  center: Vec3
  radius: number
}

export interface Stage3DGlbPlacement {
  id: string
  name: string
  mesh: ParsedGlbMesh
  position: Vec3
  rotationY: number
  scale: number
}

export interface RenderViewportOptions {
  orbit?: Stage3DOrbitView
  selectedKind?: 'actor' | 'prop' | 'camera' | null
  selectedId?: string
  showFloorGrid?: boolean
  showCameras?: boolean
  showActorWidgets?: boolean
  renderCameraId?: string
  glbModels?: Stage3DGlbPlacement[]
}

export function renderStage3DCanvas(
  canvas: HTMLCanvasElement,
  scene: Stage3DSceneState,
  opts: RenderViewportOptions = {}
): CameraBasis {
  const ctx = canvas.getContext('2d')
  const w = canvas.width || 640
  const h = canvas.height || 360
  const light = resolveLightRig(scene.lighting || getLightingPresetById('daylight_5600k'))

  let eye: Vec3
  let target: Vec3
  let lensMm = 35
  if (opts.renderCameraId) {
    const camObj = scene.cameras.find((c) => c.id === opts.renderCameraId) || scene.cameras[0]
    eye = camObj ? camObj.position : [0, 1.6, 5]
    target = camObj ? camObj.target : [0, 1.1, 0]
    lensMm = camObj ? camObj.lensMm || 35 : 35
  } else {
    const orbit: Stage3DOrbitView = opts.orbit || { yaw: 0.48, pitch: 0.32, distance: 10, target: [0, 1, 0] }
    eye = computeOrbitEye(orbit)
    target = orbit.target
    lensMm = 35
  }

  const cam = makeCameraBasis(eye, target, lensMm, w, h)
  if (!ctx) return cam

  // 1. Sky + Horizon Ground Gradient
  const horizonProj = projectPointToScreen(add3(cam.eye, [cam.forward[0] * 40, 0, cam.forward[2] * 40]), cam)
  const horizonY = Math.max(h * 0.14, Math.min(h * 0.84, horizonProj.visible ? horizonProj.y : h * 0.46))

  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY)
  skyGrad.addColorStop(0, light.skyTop)
  skyGrad.addColorStop(1, light.skyBottom)
  ctx.fillStyle = skyGrad
  ctx.fillRect(0, 0, w, Math.ceil(horizonY) + 1)

  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h)
  floorGrad.addColorStop(0, light.skyBottom)
  floorGrad.addColorStop(0.18, light.floorBase)
  floorGrad.addColorStop(1, '#090b10')
  ctx.fillStyle = floorGrad
  ctx.fillRect(0, Math.floor(horizonY), w, h - Math.floor(horizonY))

  // 2. Floor Grid Lines
  const showGrid = opts.showFloorGrid !== undefined ? opts.showFloorGrid : scene.gridEnabled !== false
  if (showGrid) {
    ctx.strokeStyle = light.gridColor
    ctx.lineWidth = 1
    const gridMax = Math.max(6, Math.min(12, Math.round((scene.groundSize || 16) * 0.5)))
    const drawSeg = (a: Vec3, b: Vec3) => {
      const ca = worldToCam(a, cam)
      const cb = worldToCam(b, cam)
      if (ca[2] < NEAR_Z && cb[2] < NEAR_Z) return
      let p1 = ca
      let p2 = cb
      if (p1[2] < NEAR_Z) {
        const t = (NEAR_Z - p1[2]) / (p2[2] - p1[2])
        p1 = [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t, NEAR_Z]
      } else if (p2[2] < NEAR_Z) {
        const t = (NEAR_Z - p2[2]) / (p1[2] - p2[2])
        p2 = [p2[0] + (p1[0] - p2[0]) * t, p2[1] + (p1[1] - p2[1]) * t, NEAR_Z]
      }
      const s1 = camToScreen(p1, cam)
      const s2 = camToScreen(p2, cam)
      ctx.beginPath()
      ctx.moveTo(s1[0], s1[1])
      ctx.lineTo(s2[0], s2[1])
      ctx.stroke()
    }
    for (let i = -gridMax; i <= gridMax; i++) {
      drawSeg([i, 0, -gridMax], [i, 0, gridMax])
      drawSeg([-gridMax, 0, i], [gridMax, 0, i])
    }
  }

  // 3. Collect Scene Polygons
  const polys: RenderPoly[] = []

  for (const actor of scene.actors) {
    if (actor.visible === false) continue
    const r = 0.38 * (actor.scale || 1)
    const y = Math.max(0.01, actor.position[1] + 0.01)
    const ax = actor.position[0]
    const az = actor.position[2]
    polys.push({
      pts: [
        [ax - r, y, az + r],
        [ax + r, y, az + r],
        [ax + r, y, az - r],
        [ax - r, y, az - r]
      ],
      color: [14, 18, 28],
      stroke: opts.selectedKind === 'actor' && opts.selectedId === actor.id ? '#ff6b35' : undefined
    })
    appendActorPolys(polys, actor, opts.selectedKind === 'actor' && opts.selectedId === actor.id)
  }

  for (const prop of scene.props) {
    appendPropPolys(polys, prop, opts.selectedKind === 'prop' && opts.selectedId === prop.id)
  }

  if (opts.glbModels && opts.glbModels.length > 0) {
    for (const gm of opts.glbModels) {
      appendGlbMeshPolys(polys, gm)
    }
  }

  if (opts.showCameras !== false && !opts.renderCameraId) {
    for (const c of scene.cameras) {
      const fwd = norm3(sub3(c.target, c.position))
      const yaw = Math.atan2(fwd[0], fwd[2])
      const isSel =
        (opts.selectedKind === 'camera' && opts.selectedId === c.id) || scene.activeCameraId === c.id
      const camRgb: [number, number, number] = isSel ? [255, 110, 48] : [56, 189, 248]
      appendBoxPolys(polys, c.position, [0.28, 0.2, 0.36], yaw, camRgb, {
        emissive: isSel,
        stroke: isSel ? '#ffffff' : 'rgba(255,255,255,0.45)'
      })
    }
  }

  // 4. Transform, Backface-Cull, Clip, Shade & Painter Sort
  const prepared: PreparedPoly[] = []
  for (const poly of polys) {
    if (poly.pts.length < 3) continue
    const e1 = sub3(poly.pts[1], poly.pts[0])
    const e2 = sub3(poly.pts[2], poly.pts[0])
    const normal = norm3(cross3(e1, e2))
    const toEye = sub3(cam.eye, poly.pts[0])
    if (dot3(normal, toEye) <= 0 && !poly.emissive) continue
    const camPts = poly.pts.map((p) => worldToCam(p, cam))
    const clipped = clipPolyNearPlane(camPts)
    if (clipped.length < 3) continue
    let depthSum = 0
    const screenPts: Array<[number, number]> = []
    for (const cp of clipped) {
      depthSum += cp[2]
      screenPts.push(camToScreen(cp, cam))
    }
    prepared.push({
      screenPts,
      depth: depthSum / clipped.length,
      fillStyle: shadeColor(poly.color, normal, light, poly.emissive),
      strokeStyle: poly.stroke || 'rgba(10, 14, 24, 0.22)'
    })
  }

  prepared.sort((a, b) => b.depth - a.depth)

  for (const p of prepared) {
    ctx.beginPath()
    ctx.moveTo(p.screenPts[0][0], p.screenPts[0][1])
    for (let i = 1; i < p.screenPts.length; i++) {
      ctx.lineTo(p.screenPts[i][0], p.screenPts[i][1])
    }
    ctx.closePath()
    ctx.fillStyle = p.fillStyle
    ctx.fill()
    ctx.strokeStyle = p.strokeStyle
    ctx.lineWidth = 0.85
    ctx.stroke()
  }

  // 5. Actor Facing Arrows & Labels (Orbit Viewport only)
  if (opts.showActorWidgets !== false && !opts.renderCameraId) {
    for (const actor of scene.actors) {
      if (actor.visible === false) continue
      const rad = (actor.rotationY * Math.PI) / 180
      const fwd = rotY([0, 0, 0.85 * (actor.scale || 1)], rad)
      const p0 = projectPointToScreen([actor.position[0], actor.position[1] + 0.04, actor.position[2]], cam)
      const p1 = projectPointToScreen(
        [actor.position[0] + fwd[0], actor.position[1] + 0.04, actor.position[2] + fwd[2]],
        cam
      )
      if (p0.visible && p1.visible) {
        ctx.strokeStyle = actor.color || '#ff6b35'
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.moveTo(p0.x, p0.y)
        ctx.lineTo(p1.x, p1.y)
        ctx.stroke()
        ctx.fillStyle = actor.color || '#ff6b35'
        ctx.beginPath()
        ctx.arc(p1.x, p1.y, 3.5, 0, Math.PI * 2)
        ctx.fill()
      }
      const headLbl = projectPointToScreen(
        [actor.position[0], actor.position[1] + 2.05 * (actor.scale || 1), actor.position[2]],
        cam
      )
      if (headLbl.visible) {
        ctx.font = 'bold 11px "HarmonyOS Sans SC", "Segoe UI", sans-serif'
        ctx.textAlign = 'center'
        ctx.fillStyle = 'rgba(0,0,0,0.65)'
        const tw = ctx.measureText(actor.name).width + 10
        ctx.fillRect(headLbl.x - tw * 0.5, headLbl.y - 13, tw, 17)
        ctx.fillStyle = opts.selectedKind === 'actor' && opts.selectedId === actor.id ? '#ff8b5e' : '#f8fafc'
        ctx.fillText(actor.name, headLbl.x, headLbl.y)
      }
    }
  }

  // 6. Camera Frustum Wireframes (Orbit Viewport only)
  if (opts.showCameras !== false && !opts.renderCameraId) {
    for (const c of scene.cameras) {
      const isActive = c.id === scene.activeCameraId
      const isSel = opts.selectedKind === 'camera' && opts.selectedId === c.id
      const basis = makeCameraBasis(c.position, c.target, c.lensMm || 35, 160, 90)
      const frustumDist = 2.4
      const aspect = c.aspectRatio === '9:16' ? 9 / 16 : c.aspectRatio === '21:9' ? 21 / 9 : 16 / 9
      const halfH = Math.tan(Math.atan(11 / Math.max(12, c.lensMm || 35))) * frustumDist
      const halfW = halfH * aspect
      const fc = add3(c.position, scale3(basis.forward, frustumDist))
      const corners: Vec3[] = [
        add3(fc, add3(scale3(basis.right, -halfW), scale3(basis.up, halfH))),
        add3(fc, add3(scale3(basis.right, halfW), scale3(basis.up, halfH))),
        add3(fc, add3(scale3(basis.right, halfW), scale3(basis.up, -halfH))),
        add3(fc, add3(scale3(basis.right, -halfW), scale3(basis.up, -halfH)))
      ]
      const pEye = projectPointToScreen(c.position, cam)
      const pCorners = corners.map((pt) => projectPointToScreen(pt, cam))
      if (pEye.visible && pCorners.every((pt) => pt.visible)) {
        ctx.strokeStyle = isActive || isSel ? 'rgba(255, 107, 53, 0.9)' : 'rgba(56, 189, 248, 0.55)'
        ctx.lineWidth = isActive || isSel ? 1.8 : 1.1
        ctx.beginPath()
        for (const pc of pCorners) {
          ctx.moveTo(pEye.x, pEye.y)
          ctx.lineTo(pc.x, pc.y)
        }
        ctx.moveTo(pCorners[0].x, pCorners[0].y)
        for (let i = 1; i < 4; i++) ctx.lineTo(pCorners[i].x, pCorners[i].y)
        ctx.closePath()
        ctx.stroke()
      }
      if (pEye.visible) {
        ctx.font = 'bold 10px "Segoe UI", sans-serif'
        ctx.textAlign = 'center'
        ctx.fillStyle = isActive ? '#ff6b35' : '#38bdf8'
        ctx.fillText(`${c.name} (${c.lensMm}mm)`, pEye.x, pEye.y - 14)
      }
    }
  }

  return cam
}

export function pickStage3DEntity(
  sx: number,
  sy: number,
  scene: Stage3DSceneState,
  cam: CameraBasis
): { kind: 'actor' | 'prop' | 'camera'; id: string } | null {
  const candidates: Array<{ kind: 'actor' | 'prop' | 'camera'; id: string; dist: number; depth: number }> = []
  const testCandidate = (kind: 'actor' | 'prop' | 'camera', id: string, worldPos: Vec3, radiusPx: number) => {
    const p = projectPointToScreen(worldPos, cam)
    if (!p.visible) return
    const d = Math.hypot(p.x - sx, p.y - sy)
    if (d <= radiusPx) {
      candidates.push({ kind, id, dist: d, depth: p.depth })
    }
  }

  for (const a of scene.actors) {
    if (a.visible === false) continue
    testCandidate('actor', a.id, [a.position[0], a.position[1] + 1.05 * (a.scale || 1), a.position[2]], 38)
  }
  for (const c of scene.cameras) {
    testCandidate('camera', c.id, c.position, 26)
  }
  for (const pr of scene.props) {
    testCandidate('prop', pr.id, [pr.position[0], pr.position[1] + 0.6, pr.position[2]], 30)
  }
  if (candidates.length === 0) return null
  candidates.sort((a, b) => (Math.abs(a.depth - b.depth) <= 0.3 ? a.dist - b.dist : a.depth - b.depth))
  return { kind: candidates[0].kind, id: candidates[0].id }
}

export function applyCameraFramingPreset(
  scene: Stage3DSceneState,
  framing: Stage3DShotFraming
): Stage3DCamera | null {
  const cam = scene.cameras.find((c) => c.id === scene.activeCameraId) || scene.cameras[0]
  if (!cam) return null
  const a1 = scene.actors[0]
  const a2 = scene.actors[1]
  const center: Vec3 = a1
    ? [a1.position[0], a1.position[1] + 1.28 * (a1.scale || 1), a1.position[2]]
    : [0, 1.25, 0]
  const rad1 = a1 ? (a1.rotationY * Math.PI) / 180 : 0
  const fwd1 = rotY([0, 0, 1], rad1)

  if (framing === 'wide') {
    return {
      ...cam,
      position: [center[0] + 0.4, 1.85, center[2] + 5.8],
      target: [0, 1.15, -0.5],
      lensMm: 24,
      fov: lensMmToFovDeg(24),
      shotType: 'wide'
    }
  }
  if (framing === 'mcu') {
    return {
      ...cam,
      position: [center[0] + fwd1[0] * 2.1 + 0.25, center[1] + 0.08, center[2] + fwd1[2] * 2.1],
      target: [center[0], center[1] + 0.05, center[2]],
      lensMm: 50,
      fov: lensMmToFovDeg(50),
      shotType: 'mcu'
    }
  }
  if (framing === 'low_angle') {
    return {
      ...cam,
      position: [center[0] + fwd1[0] * 2.6 - 0.5, 0.52, center[2] + fwd1[2] * 2.6],
      target: [center[0], center[1] + 0.2, center[2]],
      lensMm: 35,
      fov: lensMmToFovDeg(35),
      shotType: 'low_angle'
    }
  }
  if (framing === 'ots_a' && a1 && a2) {
    const dir = norm3(sub3(a2.position, a1.position))
    const side = cross3([0, 1, 0], dir)
    return {
      ...cam,
      position: [
        a1.position[0] - dir[0] * 1.1 + side[0] * 0.48,
        a1.position[1] + 1.52,
        a1.position[2] - dir[2] * 1.1 + side[2] * 0.48
      ],
      target: [a2.position[0], a2.position[1] + 1.38, a2.position[2]],
      lensMm: 50,
      fov: lensMmToFovDeg(50),
      shotType: 'ots_a'
    }
  }
  if (framing === 'ots_b' && a1 && a2) {
    const dir = norm3(sub3(a1.position, a2.position))
    const side = cross3([0, 1, 0], dir)
    return {
      ...cam,
      position: [
        a2.position[0] - dir[0] * 1.1 - side[0] * 0.48,
        a2.position[1] + 1.52,
        a2.position[2] - dir[2] * 1.1 - side[2] * 0.48
      ],
      target: [a1.position[0], a1.position[1] + 1.38, a1.position[2]],
      lensMm: 50,
      fov: lensMmToFovDeg(50),
      shotType: 'ots_b'
    }
  }
  return {
    ...cam,
    position: [center[0] - 1.5, 1.55, center[2] + 2.4],
    target: center,
    lensMm: 50,
    fov: lensMmToFovDeg(50),
    shotType: 'mcu'
  }
}

export function compileStage3DToH3Prompt(scene: Stage3DSceneState): string {
  const preset = STAGE3D_PRESETS.find((p) => p.id === scene.presetId)
  const lightMeta = STAGE3D_LIGHTING_PRESETS.find((l) => l.id === scene.lighting?.id) || STAGE3D_LIGHTING_PRESETS[0]
  const cam = scene.cameras.find((c) => c.id === scene.activeCameraId) || scene.cameras[0]
  const eye: Vec3 = cam ? cam.position : [0, 1.5, 4.5]
  const tgt: Vec3 = cam ? cam.target : [0, 1.2, 0]
  const lensMm = cam ? cam.lensMm || 35 : 35
  const aspect = cam ? cam.aspectRatio || '16:9' : '16:9'

  const distToTarget = Math.hypot(tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2])
  const shotScale =
    lensMm >= 75 || distToTarget < 2.3
      ? 'medium close-up'
      : lensMm <= 28 || distToTarget > 4.8
        ? 'wide establishing shot'
        : 'medium two-shot'

  const heightDiff = eye[1] - tgt[1]
  const angleStr =
    heightDiff < -0.45
      ? 'heroic low-angle perspective looking slightly upward'
      : heightDiff > 0.55
        ? 'elevated high-angle perspective'
        : 'eye-level cinematic framing'

  const basis = makeCameraBasis(eye, tgt, lensMm, 1280, 720)
  const actorDescriptions = scene.actors
    .filter((a) => a.visible !== false)
    .map((a) => {
      const c = worldToCam(a.position, basis)
      const xPos =
        c[0] < -0.6
          ? 'on the left side of the frame'
          : c[0] > 0.6
            ? 'on the right side of the frame'
            : 'near the center of the frame'
      const depthPos =
        c[2] < 2.8 ? 'in the foreground' : c[2] < 5.0 ? 'in the midground' : 'in the background'
      const poseMeta = ACTOR_POSE_OPTIONS.find((p) => p.id === a.pose) || ACTOR_POSE_OPTIONS[0]
      const fwdWorld = rotY([0, 0, 1], (a.rotationY * Math.PI) / 180)
      const facingDot = dot3(fwdWorld, basis.forward)
      const facingStr =
        facingDot < -0.45
          ? 'facing toward the camera'
          : facingDot > 0.45
            ? 'seen from over-the-shoulder facing away'
            : 'in three-quarter profile'
      return `${a.name} positioned ${xPos} ${depthPos}, ${poseMeta.promptEn} and ${facingStr}`
    })

  const propSummary =
    scene.props.length > 0
      ? `Key spatial elements include ${scene.props
          .slice(0, 4)
          .map((p) => p.name)
          .join(', ')}.`
      : ''

  const envDesc = scene.environment || preset?.promptEnv || 'atmospheric film set'
  const parts = [
    `${shotScale} (${aspect} composition, ${lensMm}mm cinema lens, ${angleStr}) set in a ${envDesc}.`,
    actorDescriptions.length > 0
      ? `${actorDescriptions.join('; ')}.`
      : 'Empty atmospheric environment ready for camera movement.',
    propSummary,
    `Illuminated by ${lightMeta.promptDesc}, crisp depth separation, 35mm filmic texture, natural ambient room sound.`
  ]
  return parts.filter(Boolean).join(' ')
}

/* =========================================================================
 * Pure TypeScript Binary glTF 2.0 (.glb) Parser & Soft-Raster Adapter
 * ========================================================================= */

type Mat4 = number[] // 16 elements column-major

function mat4Identity(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

function mat4Mul(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0)
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3]
    }
  }
  return out
}

function mat4FromTRS(t?: number[], r?: number[], s?: number[]): Mat4 {
  const tx = t?.[0] ?? 0
  const ty = t?.[1] ?? 0
  const tz = t?.[2] ?? 0
  const qx = r?.[0] ?? 0
  const qy = r?.[1] ?? 0
  const qz = r?.[2] ?? 0
  const qw = r?.[3] ?? 1
  const sx = s?.[0] ?? 1
  const sy = s?.[1] ?? 1
  const sz = s?.[2] ?? 1

  const x2 = qx + qx
  const y2 = qy + qy
  const z2 = qz + qz
  const xx = qx * x2
  const xy = qx * y2
  const xz = qx * z2
  const yy = qy * y2
  const yz = qy * z2
  const zz = qz * z2
  const wx = qw * x2
  const wy = qw * y2
  const wz = qw * z2

  return [
    (1 - (yy + zz)) * sx,
    (xy + wz) * sx,
    (xz - wy) * sx,
    0,
    (xy - wz) * sy,
    (1 - (xx + zz)) * sy,
    (yz + wx) * sy,
    0,
    (xz + wy) * sz,
    (yz - wx) * sz,
    (1 - (xx + yy)) * sz,
    0,
    tx,
    ty,
    tz,
    1
  ]
}

function mat4TransformPoint(m: Mat4, p: Vec3): Vec3 {
  const x = p[0]
  const y = p[1]
  const z = p[2]
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w
  ]
}

interface GltfJson {
  scenes?: Array<{ nodes?: number[] }>
  scene?: number
  nodes?: Array<{
    mesh?: number
    children?: number[]
    matrix?: number[]
    translation?: number[]
    rotation?: number[]
    scale?: number[]
  }>
  meshes?: Array<{
    primitives?: Array<{
      attributes?: Record<string, number>
      indices?: number
      material?: number
      mode?: number
    }>
  }>
  materials?: Array<{
    pbrMetallicRoughness?: {
      baseColorFactor?: number[]
    }
  }>
  accessors?: Array<{
    bufferView?: number
    byteOffset?: number
    componentType: number
    count: number
    type: string
  }>
  bufferViews?: Array<{
    buffer?: number
    byteOffset?: number
    byteLength: number
    byteStride?: number
  }>
}

function readAccessorValues(gltf: GltfJson, binView: DataView | null, accessorIdx: number): number[] {
  const acc = gltf.accessors?.[accessorIdx]
  if (!acc || acc.bufferView === undefined || !binView) return []
  const bv = gltf.bufferViews?.[acc.bufferView]
  if (!bv) return []

  const numComp =
    acc.type === 'SCALAR'
      ? 1
      : acc.type === 'VEC2'
        ? 2
        : acc.type === 'VEC3'
          ? 3
          : acc.type === 'VEC4'
            ? 4
            : acc.type === 'MAT4'
              ? 16
              : 1
  const compSize =
    acc.componentType === 5120 || acc.componentType === 5121
      ? 1
      : acc.componentType === 5122 || acc.componentType === 5123
        ? 2
        : 4
  const stride = bv.byteStride && bv.byteStride > 0 ? bv.byteStride : numComp * compSize
  const baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0)
  const out: number[] = []

  for (let i = 0; i < acc.count; i++) {
    const elemOff = baseOffset + i * stride
    for (let c = 0; c < numComp; c++) {
      const off = elemOff + c * compSize
      if (off + compSize > binView.byteLength) {
        out.push(0)
        continue
      }
      if (acc.componentType === 5126) out.push(binView.getFloat32(off, true))
      else if (acc.componentType === 5125) out.push(binView.getUint32(off, true))
      else if (acc.componentType === 5123) out.push(binView.getUint16(off, true))
      else if (acc.componentType === 5122) out.push(binView.getInt16(off, true))
      else if (acc.componentType === 5121) out.push(binView.getUint8(off))
      else if (acc.componentType === 5120) out.push(binView.getInt8(off))
      else out.push(0)
    }
  }
  return out
}

export function parseGlbArrayBuffer(buf: ArrayBuffer, maxTriangles = 3200, lang?: UILanguage): ParsedGlbMesh {
  if (!buf || buf.byteLength < 12) {
    throw new Error(tStudio(lang, 's3dErrGlbTooShort'))
  }
  const dv = new DataView(buf)
  const magic = dv.getUint32(0, true)
  const version = dv.getUint32(4, true)
  if (magic !== 0x46546c67 || version !== 2) {
    throw new Error(tStudio(lang, 's3dErrGlbUnsupported'))
  }

  let gltf: GltfJson | null = null
  let binView: DataView | null = null
  let offset = 12
  while (offset + 8 <= buf.byteLength) {
    const chunkLen = dv.getUint32(offset, true)
    const chunkType = dv.getUint32(offset + 4, true)
    const dataStart = offset + 8
    const dataEnd = Math.min(buf.byteLength, dataStart + chunkLen)
    if (chunkType === 0x4e4f534a) {
      const jsonStr = new TextDecoder('utf-8').decode(new Uint8Array(buf, dataStart, dataEnd - dataStart))
      gltf = JSON.parse(jsonStr) as GltfJson
    } else if (chunkType === 0x004e4942) {
      binView = new DataView(buf, dataStart, dataEnd - dataStart)
    }
    offset = dataStart + chunkLen
  }

  if (!gltf || !gltf.meshes || gltf.meshes.length === 0) {
    throw new Error(tStudio(lang, 's3dErrGlbNoMesh'))
  }

  const rawTris: GlbTriangle[] = []
  let totalVertices = 0

  const visitNode = (nodeIdx: number, parentMat: Mat4) => {
    const node = gltf!.nodes?.[nodeIdx]
    if (!node) return
    const localMat =
      Array.isArray(node.matrix) && node.matrix.length === 16
        ? node.matrix
        : mat4FromTRS(node.translation, node.rotation, node.scale)
    const worldMat = mat4Mul(parentMat, localMat)

    if (node.mesh !== undefined) {
      const mesh = gltf!.meshes?.[node.mesh]
      for (const prim of mesh?.primitives || []) {
        if (prim.mode !== undefined && prim.mode !== 4) continue
        const posIdx = prim.attributes?.POSITION
        if (posIdx === undefined) continue
        const posRaw = readAccessorValues(gltf!, binView, posIdx)
        const vCount = Math.floor(posRaw.length / 3)
        if (vCount < 3) continue
        totalVertices += vCount

        const transformed: Vec3[] = new Array(vCount)
        for (let i = 0; i < vCount; i++) {
          transformed[i] = mat4TransformPoint(worldMat, [posRaw[i * 3], posRaw[i * 3 + 1], posRaw[i * 3 + 2]])
        }

        const matFactor =
          prim.material !== undefined
            ? gltf!.materials?.[prim.material]?.pbrMetallicRoughness?.baseColorFactor
            : undefined
        const color: [number, number, number] =
          Array.isArray(matFactor) && matFactor.length >= 3
            ? [
                Math.max(0, Math.min(255, Math.round(matFactor[0] * 255))),
                Math.max(0, Math.min(255, Math.round(matFactor[1] * 255))),
                Math.max(0, Math.min(255, Math.round(matFactor[2] * 255)))
              ]
            : [195, 206, 224]

        const indices = prim.indices !== undefined ? readAccessorValues(gltf!, binView, prim.indices) : null
        if (indices && indices.length >= 3) {
          for (let i = 0; i + 2 < indices.length; i += 3) {
            const p0 = transformed[indices[i]]
            const p1 = transformed[indices[i + 1]]
            const p2 = transformed[indices[i + 2]]
            if (p0 && p1 && p2) {
              rawTris.push({ pts: [p0, p1, p2], color })
            }
          }
        } else {
          for (let i = 0; i + 2 < vCount; i += 3) {
            rawTris.push({
              pts: [transformed[i], transformed[i + 1], transformed[i + 2]],
              color
            })
          }
        }
      }
    }

    for (const childIdx of node.children || []) {
      visitNode(childIdx, worldMat)
    }
  }

  const rootScene = gltf.scenes?.[gltf.scene ?? 0]
  const rootNodes = rootScene?.nodes || (gltf.nodes ? gltf.nodes.map((_, i) => i) : [])
  for (const rIdx of rootNodes) {
    visitNode(rIdx, mat4Identity())
  }

  // Fallback if nodes exist without scene listing
  if (rawTris.length === 0 && gltf.nodes) {
    for (let i = 0; i < gltf.nodes.length; i++) {
      if (gltf.nodes[i].mesh !== undefined) visitNode(i, mat4Identity())
    }
  }

  // Decimate uniformly if ultra-dense mesh exceeds soft raster budget
  const step = rawTris.length > maxTriangles ? Math.ceil(rawTris.length / maxTriangles) : 1
  const triangles: GlbTriangle[] = step === 1 ? rawTris : rawTris.filter((_, i) => i % step === 0)

  const bMin: Vec3 = [Infinity, Infinity, Infinity]
  const bMax: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const tri of triangles) {
    for (const p of tri.pts) {
      bMin[0] = Math.min(bMin[0], p[0])
      bMin[1] = Math.min(bMin[1], p[1])
      bMin[2] = Math.min(bMin[2], p[2])
      bMax[0] = Math.max(bMax[0], p[0])
      bMax[1] = Math.max(bMax[1], p[1])
      bMax[2] = Math.max(bMax[2], p[2])
    }
  }
  if (!Number.isFinite(bMin[0])) {
    return {
      triangles: [],
      triangleCount: 0,
      vertexCount: totalVertices,
      boundsMin: [0, 0, 0],
      boundsMax: [0, 0, 0],
      center: [0, 0, 0],
      radius: 1
    }
  }

  const cx = (bMin[0] + bMax[0]) * 0.5
  const cy = bMin[1] // ground-aligned at y = 0
  const cz = (bMin[2] + bMax[2]) * 0.5
  const extent = Math.max(bMax[0] - bMin[0], bMax[1] - bMin[1], bMax[2] - bMin[2], 0.001)
  // Normalize oversized/micro models gently into ~1.8m director scale if out of [0.35, 6]
  const autoNormScale = extent > 6.5 || extent < 0.3 ? 1.8 / extent : 1.0

  const normalizedTris: GlbTriangle[] = triangles.map((tri) => ({
    color: tri.color,
    pts: [
      [(tri.pts[0][0] - cx) * autoNormScale, (tri.pts[0][1] - cy) * autoNormScale, (tri.pts[0][2] - cz) * autoNormScale],
      [(tri.pts[1][0] - cx) * autoNormScale, (tri.pts[1][1] - cy) * autoNormScale, (tri.pts[1][2] - cz) * autoNormScale],
      [(tri.pts[2][0] - cx) * autoNormScale, (tri.pts[2][1] - cy) * autoNormScale, (tri.pts[2][2] - cz) * autoNormScale]
    ]
  }))

  return {
    triangles: normalizedTris,
    triangleCount: rawTris.length,
    vertexCount: totalVertices,
    boundsMin: [
      (bMin[0] - cx) * autoNormScale,
      0,
      (bMin[2] - cz) * autoNormScale
    ],
    boundsMax: [
      (bMax[0] - cx) * autoNormScale,
      (bMax[1] - cy) * autoNormScale,
      (bMax[2] - cz) * autoNormScale
    ],
    center: [0, ((bMax[1] - bMin[1]) * 0.5) * autoNormScale, 0],
    radius: (extent * 0.5) * autoNormScale
  }
}

function appendGlbMeshPolys(polys: RenderPoly[], placement: Stage3DGlbPlacement) {
  const rad = (placement.rotationY * Math.PI) / 180
  const s = placement.scale > 0.05 ? placement.scale : 1
  const xform = (v: Vec3): Vec3 => add3(placement.position, rotY(scale3(v, s), rad))
  for (const tri of placement.mesh.triangles) {
    polys.push({
      pts: [xform(tri.pts[0]), xform(tri.pts[1]), xform(tri.pts[2])],
      color: tri.color,
      stroke: 'rgba(15, 23, 42, 0.14)'
    })
  }
}
