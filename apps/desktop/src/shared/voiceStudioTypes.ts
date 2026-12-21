// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.5.0+ 本地配音与声纹工坊共享类型定义（VoxCPM2 48kHz + IndexTTS 2.5 + Voice QC）。
 */

export type VoiceStudioAction =
  | 'status'
  | 'configure'
  | 'unload'
  | 'design_voice'
  | 'clone_voice'
  | 'synthesize_line'
  | 'batch_synthesize_shots'
  | 'analyze_voice_qc'
  | 'bind_bible_voice'
  | 'apply_scene_reverb'

export type VoiceEngineMode = 'auto' | 'voxcpm2_indextts' | 'indextts' | 'voxcpm2' | 'kokoro'
export type VoiceEmotionMode = 'inherit' | 'audio' | 'vector' | 'text'
export type VoiceReverbPreset = 'none' | 'room_045s' | 'stage_pa_15s'
export type VoiceTargetGender = 'female_adult' | 'male_adult' | 'neutral'
export type VoiceQcVerdict = 'pass' | 'warn' | 'fail'

export interface VoiceStudioConfig {
  indexttsDir: string
  voxcpm2Dir: string
  autoUnloadVram: boolean
  workerIdleTimeoutSec: number
  defaultEngine: VoiceEngineMode
}

export interface VoiceStudioConfigPatch {
  indexttsDir?: string
  voxcpm2Dir?: string
  autoUnloadVram?: boolean
  workerIdleTimeoutSec?: number
  defaultEngine?: VoiceEngineMode
}

export interface VoiceWorkerRuntimeState {
  running: boolean
  pid?: number
  modelLoaded: boolean
  useQwenEmo?: boolean
  lastUsedAt?: number
  requestCount: number
}

export interface VoiceStatusSnapshot {
  ok: boolean
  configured: boolean
  isolated: boolean
  configSource: 'tela_json' | 'env' | 'none'
  configPath: string
  config: VoiceStudioConfig
  indexttsReady: boolean
  indexttsVersion?: '2.5' | '2.0'
  voxcpm2Ready: boolean
  workers: {
    voxcpm2: VoiceWorkerRuntimeState
    indextts: VoiceWorkerRuntimeState
  }
  statusText: 'ready' | 'partial' | 'unconfigured' | 'isolated'
  zeroBundledWeights: true
  error?: string
}

export interface VoiceQcReport {
  ok: boolean
  audioPath?: string
  language: string
  targetGender: VoiceTargetGender
  sampleRate?: number
  channels?: number
  bitsPerSample?: number
  durationSec: number
  speakingDurationSec?: number
  speakingRatio?: number
  cjkChars: number
  englishWords: number
  effectiveCps?: number
  effectiveWpm?: number
  medianF0Hz?: number
  p90F0Hz?: number
  voicedFrames?: number
  peakDbfs?: number
  rmsDbfs?: number
  dcOffset?: number
  verdict: VoiceQcVerdict
  issues: string[]
  suggestions: string[]
}

export interface VoiceDesignRequest {
  speaker?: string
  voiceDescription: string
  sampleText: string
  language?: string
  targetGender?: VoiceTargetGender
  cfgValue?: number
  inferenceTimesteps?: number
  masterPostprocess?: boolean
  outWavPath?: string
  outputDir?: string
}

export interface VoiceCloneRequest {
  speaker?: string
  text: string
  ttsText?: string
  promptWavPath: string
  promptText?: string
  voiceDescription?: string
  language?: string
  targetGender?: VoiceTargetGender
  cfgValue?: number
  inferenceTimesteps?: number
  reverbPreset?: VoiceReverbPreset
  outWavPath?: string
  outputDir?: string
}

export interface VoiceSynthesizeRequest {
  engine?: VoiceEngineMode
  speaker?: string
  text: string
  ttsText?: string
  language?: string
  voiceDescription?: string
  speakerAudioPath?: string
  promptWavPath?: string
  promptText?: string
  emoMode?: VoiceEmotionMode
  emoAudioPrompt?: string
  emoAlpha?: number
  emoVector?: number[]
  emoText?: string
  durationFactor?: number
  cfgValue?: number
  inferenceTimesteps?: number
  targetGender?: VoiceTargetGender
  masterPostprocess?: boolean
  reverbPreset?: VoiceReverbPreset
  intervalSilenceMs?: number
  outWavPath?: string
  outputDir?: string
}

export interface VoiceDesignResult {
  ok: boolean
  engine: 'voxcpm2'
  wavPath?: string
  rawWavPath?: string
  speaker?: string
  sampleRate: number
  durationSec?: number
  masterPostprocessed: boolean
  qc?: VoiceQcReport
  reusedWorker: boolean
  elapsedMs: number
  error?: string
}

export interface VoiceSynthesizeResult {
  ok: boolean
  engineUsed: string
  wavPath?: string
  rawWavPath?: string
  designedMasterPath?: string
  speaker?: string
  displayText: string
  spokenText: string
  sampleRate: number
  durationSec?: number
  emoVectorClamped?: number[]
  emoClampedReason?: string
  reverbApplied?: VoiceReverbPreset
  reusedWorker: boolean
  elapsedMs: number
  qc?: VoiceQcReport
  error?: string
}

export interface VoiceBatchShotInput {
  shotId: string
  speaker?: string
  text: string
  ttsText?: string
  speakerAudioPath?: string
  voiceDescription?: string
  emoMode?: VoiceEmotionMode
  emoVector?: number[]
  emoAudioPrompt?: string
  emoAlpha?: number
  durationFactor?: number
  reverbPreset?: VoiceReverbPreset
}

export interface VoiceBatchShotItemResult {
  shotId: string
  ok: boolean
  speaker?: string
  wavPath?: string
  engineUsed?: string
  durationSec?: number
  qcVerdict?: VoiceQcVerdict
  reusedWorker?: boolean
  elapsedMs: number
  error?: string
}

export interface VoiceBatchResult {
  ok: boolean
  total: number
  succeeded: number
  failed: number
  items: VoiceBatchShotItemResult[]
  elapsedMs: number
}

export interface VoiceReverbResult {
  ok: boolean
  preset: VoiceReverbPreset
  inputPath: string
  outputPath?: string
  sampleRate: number
  channels: number
  durationSec?: number
  error?: string
}
