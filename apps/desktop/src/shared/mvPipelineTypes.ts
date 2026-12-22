// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

export type MvSectionType = 'intro' | 'verse' | 'pre-chorus' | 'chorus' | 'bridge' | 'outro'

export type MvCaptionStyle = 'cinema' | 'karaoke' | 'handwritten'

export interface MvBeatMarker {
  index: number
  timeSec: number
  bar: number
  beatInBar: number
  isDownbeat: boolean
}

export interface MvShotPlanItem {
  shotIndex: number
  shotId: string
  section: MvSectionType
  startSec: number
  endSec: number
  durationSec: number
  bars: number
  energy: number
  shotScale: 'WS' | 'MS' | 'MCU' | 'CU' | 'ECU'
  cameraMove: string
  lipSync: boolean
  lyricLine: string
  promptHint: string
  recommendedRoute?: string
  sceneEnvironment?: string
}

export interface MvVocalSliceSpec {
  shotId: string
  shotIndex: number
  startSec: number
  endSec: number
  durationSec: number
  lyricLine: string
  outputPath?: string
}

export interface MvStoryboardPlan {
  title: string
  bpm: number
  meter: string
  beatsPerBar: number
  beatSec: number
  barSec: number
  durationSec: number
  aspectRatio: '16:9' | '9:16'
  stylePreset: string
  skillKey?: string
  genreKey?: string
  trackMix?: string
  renderTier?: 'fast' | 'balanced' | 'cinema_1344' | 'hero_1088'
  recommendedLookId?: string
  usedRealBeats?: boolean
  captionStyle: MvCaptionStyle
  sourceMode: 'abc' | 'lyrics' | 'beats' | 'fallback'
  shotCount: number
  lipSyncShotCount: number
  beats: MvBeatMarker[]
  downbeats: number[]
  shots: MvShotPlanItem[]
  vocalSlices: MvVocalSliceSpec[]
  createdAt: string
}

export interface MvCaptionCue {
  start: number
  end: number
  text: string
  taggedText?: string
}

export interface MvPipelineStatus {
  ok: boolean
  ready: boolean
  hasPlan: boolean
  lastPlanTitle?: string
  lastPlanShotCount?: number
  lastBpm?: number
  lastSkillKey?: string
  lastSongPath?: string
  lastVocalStemPath?: string
  slicedVocalCount: number
  assembledClipCount: number
  updatedAt?: string
}

export interface MvPlanInput {
  title?: string
  abcScore?: string
  lyrics?: string
  bpm?: number
  durationSec?: number
  targetShotCount?: number
  aspectRatio?: '16:9' | '9:16'
  stylePreset?: string
  skillKey?: string
  genreKey?: string
  trackMix?: 'narrative_perf' | 'cinema_story' | 'live_band' | 'vertical_viral'
  renderTier?: 'fast' | 'balanced' | 'cinema_1344' | 'hero_1088'
  detectedBeats?: number[]
  detectedDownbeats?: number[]
  energyCurve?: Array<{ timeSec: number; energy: number }>
  captionStyle?: MvCaptionStyle
}
