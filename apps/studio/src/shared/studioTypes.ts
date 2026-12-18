// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

export type AssetKind = 'character' | 'prop' | 'scene' | 'refmod' | 'audio'
export type ShotMode =
  | 'image'
  | 't2va'
  | 'i2va'
  | 'fl2va'
  | 'ref2va'
  | 'motion2va'
  | 'viggle_swap'
  | 'viggle_edit'
  | 'upscale_only'
export type QualityTier = 'draft' | 'balanced_latent_up' | 'native_1080p' | 'refine_7b'
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
export type VideoEngineId =
  | 'auto'
  | 'h3_fl2va'
  | 'fasth3_omniref'
  | 'pi_h3_1_5_4step'
  | 'pi_h3_1_5_2step'
  | 'h3_full_30step'
  | 'viggle_swap'
  | 'viggle_edit'
export type TwoStageUpscalerId = 'none' | 'seedvr2_7b_lab_1080p' | 'relayvsr_x2'
export type ViggleQuantMode = 'nvfp4' | 'nvfp4a8'
export type SpectralMode = 'off' | 'on' | 'fixed'
export type WorkspaceMode =
  | 'home'
  | 'canvas'
  | 'director3d'
  | 'adapt'
  | 'interactive'
  | 'assets'
  | 'video'
  | 'image'
  | 'upscale'
  | 'export'
export type UpscalerEngineId =
  | 'relayvsr_x2'
  | 'relayvsr_x4'
  | 'seedvr2_3b'
  | 'seedvr2_7b'
  | 'seedvr2_7b_sharp'
export type UpscalerColorFix = 'lab' | 'wavelet' | 'adain' | 'off'
export type UpscalerQuant = 'int8' | 'bf16'

export interface UpscalerModelDescriptor {
  id: UpscalerEngineId
  label: string
  family: 'relayvsr' | 'seedvr2'
  defaultScale: number
  supportsCustomScale: boolean
  supportsQuantSwitch: boolean
  supportsColorFix: boolean
  supportsInterval: boolean
  detectedQuant?: string
  description: string
  recommendedFor?: string
  checkpointPath: string
  resolvedCheckpoint?: string
  resolvedVae?: string
  missingFiles?: string[]
  available: boolean
}
export type ImageTaskMode = 't2i' | 'edit' | 'inpaint'
export type ImageModelId =
  | 'ideogram_4_6'
  | 'h3_image'
  | 'fasth3_omniref_still'
  | 'h3_fl2va_still'
  | 'h3_ref2va_still'
  | 'custom'
export type ImageResolutionTier = '720p' | '1k' | '1.5k' | '2k' | 'custom'
export type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '3:4' | '4:3' | '2:3' | '3:2' | '21:9'
export type VideoResolutionTier = '480p' | '544p' | '768p' | '1080p' | 'custom'
export type VideoAspectRatio = '16:9' | '9:16' | '1:1' | '4:3' | '3:4' | '21:9'

export interface ImageModelDescriptor {
  id: ImageModelId
  label: string
  family: string
  primary?: boolean
  repoUrl?: string
  supportedVariants?: string[]
  detectedQuant?: string
  defaultSteps: number
  supportsSkinLora: boolean
  supportsRefs: boolean
  description: string
  checkpointPath: string
  resolvedCheckpoint?: string
  resolvedTextEncoder?: string
  resolvedVae?: string
  missingFiles?: string[]
  available: boolean
}

export interface DiscoveredModelInfo {
  name: string
  path: string
  source?: string
  family?: string
  sizeMb?: number
  canImage?: boolean
  canVideo?: boolean
}

export interface StudioAsset {
  id: string
  kind: AssetKind
  name: string
  filePath: string
  relativePath?: string
  refmodPath?: string
  prompt: string
  tags: string[]
  width: number
  height: number
  duration: number
  hasAudio: boolean
}

export interface ShotRefBinding {
  assetId: string
  role: 'ref' | 'first_frame' | 'last_frame' | 'audio' | string
  sizeMode: 'match' | 'max' | 'prompt' | 'raw' | string
  strength: number
}

export interface ShotTake {
  id: string
  tier: QualityTier
  outputPath: string
  audioPath?: string
  seed: number
  width: number
  height: number
  frames: number
  durationSec: number
  wallSec: number
  peakVramGib: number
  hasAudio: boolean
  inputFingerprint?: string
  engineSummary: string
  createdAt: string
}

export interface ShotCutToNext {
  kind: 'action' | 'reaction' | ''
  leadOut: string
  nextFrame: string
  match: string
}

export interface StudioShot {
  id: string
  code: string
  title: string
  mode: ShotMode
  preferredTier: QualityTier
  prompt: string
  audioPrompt: string
  speaker?: string
  dialogue?: string
  width: number
  height: number
  videoResolution?: VideoResolutionTier
  videoAspectRatio?: VideoAspectRatio
  durationSec?: number
  frames: number
  fps: number
  steps: number
  seed: number
  spark: boolean
  generateAudio: boolean
  firstFrameAssetId?: string
  lastFrameAssetId?: string
  motionVideoAssetId?: string
  motionVideoPath?: string
  motionEngine?: 'omniref_motion' | 'controlnet_canny'
  motionStrength?: number
  motionEndPct?: number
  motionAudioMode?: 'forced' | 'generate' | 'none'
  refCacheDna?: boolean
  videoEngine?: VideoEngineId
  twoStageUpscaler?: TwoStageUpscalerId
  viggleQuant?: ViggleQuantMode
  vigglePins?: string
  viggleMegapixels?: number
  spectralMode?: SpectralMode
  spectralSchedule?: string
  refs: ShotRefBinding[]
  dials: string[]
  loraPath?: string
  loraStrength?: number
  takes: ShotTake[]
  activeTakeId?: string
  sceneTag?: string
  cutToNext?: ShotCutToNext
  notes: string
}

export interface StudioCanvasNode {
  id: string
  kind: 'script' | 'character' | 'prop' | 'scene' | 'shot' | 'voice' | 'subtitle' | 'export' | string
  refId: string
  label: string
  x: number
  y: number
  width: number
  height: number
  data: Record<string, unknown>
}

export interface StudioCanvasEdge {
  id: string
  fromNodeId: string
  toNodeId: string
  port: 'ref' | 'first_frame' | 'last_frame' | 'audio' | 'flow' | 'subtitle' | string
}

export interface StudioCanvasGraph {
  revision: number
  nodes: StudioCanvasNode[]
  edges: StudioCanvasEdge[]
}

export interface StudioSubtitleCue {
  id: string
  shotId: string
  speaker: string
  text: string
  startSec: number
  endSec: number
}

export interface StudioProject {
  version: number
  id: string
  name: string
  targetWidth: number
  targetHeight: number
  targetFps: number
  assets: StudioAsset[]
  shots: StudioShot[]
  canvas?: StudioCanvasGraph
  subtitles?: StudioSubtitleCue[]
  stage3d?: Stage3DSceneState
  interactiveStory?: InteractiveStoryState
  localization?: LocalizationState
}

export interface StudioUiState {
  viewMode: 'storyboard' | 'timeline'
  selectedShotId: string
  selectedAssetId: string
  leftTakeId: string
  rightTakeId: string
}

export interface PreviewConfig {
  previewMode: 'off' | 'auto' | 'on'
  previewProto: 'kitty' | 'auto' | 'off'
  previewScale: number
  terminalKittySupported: boolean
}

export interface LivePreviewState {
  active: boolean
  stage: string
  stepText: string
  vramText: string
  computeText: string
  proto: string
  kittyFrameCount: number
  frameDataUrl: string
}

export interface StudioTemplateInfo {
  id: string
  name: string
  category: string
  aspectRatio: string
  resolution: string
  shotCount: number
  description: string
  tags: string[]
  author?: string
  badge?: string
  posterGradient?: string
  posterAccent?: string
  posterTag?: string
  estTimeHint?: string
  builtin?: boolean
  workflowHighlights?: string[]
  samplePremise?: string
}

export interface CustomTemplateBundle {
  meta: StudioTemplateInfo
  projectSnapshot: StudioProject
  createdAt: string
  updatedAt: string
}

export type StoryInteractionStyle = 'drama_buttons' | 'character_walk' | 'prop_drag' | 'scene_hotspots' | string

export interface StoryVariableDef {
  key: string
  label: string
  type: 'number' | 'boolean' | 'string'
  initialValue: number | boolean | string
  min?: number
  max?: number
}

export interface StoryChoice {
  id: string
  label: string
  targetNodeId: string
  conditionExpr?: string
  effectExpr?: string
  hotspotX?: number
  hotspotY?: number
}

export interface StoryNode {
  id: string
  code: string
  title: string
  speaker?: string
  dialogue: string
  prompt?: string
  shotId?: string
  assetId?: string
  mediaPath?: string
  interactionStyle: StoryInteractionStyle
  isEnding?: boolean
  endingTag?: string
  choices: StoryChoice[]
}

export interface InteractiveStoryState {
  presetId?: string
  title: string
  genre?: string
  startNodeId: string
  variables: StoryVariableDef[]
  nodes: StoryNode[]
  updatedAt?: string
}

export interface ScultaBuildResult {
  ok?: boolean
  presetId?: string
  name: string
  glbPath: string
  assetId?: string
  engine: 'sculta_cli' | 'builtin_sculta_pipe' | string
  vertexCount: number
  triangleCount: number
  bytes: number
  code?: string
  error?: string
}

export interface LocaleShotLine {
  shotId: string
  shotCode: string
  speaker: string
  sourceText: string
  translatedText: string
  audioAssetId?: string
  audioPath?: string
  lipSynced?: boolean
}

export interface LocaleEntry {
  locale: string
  label: string
  lines: LocaleShotLine[]
  srtPath?: string
  updatedAt?: string
}

export interface LocalizationState {
  sourceLocale: string
  locales: LocaleEntry[]
  updatedAt?: string
}

export type Stage3DVec3 = [number, number, number]
export type Stage3DActorPose = 'idle' | 'walk' | 'run' | 'sit' | 'talk' | 'action' | 'hero_stand' | string

export interface Stage3DActor {
  id: string
  name: string
  role: string
  assetId?: string
  position: Stage3DVec3
  rotationY: number
  scale: number
  pose: Stage3DActorPose
  color: string
  visible?: boolean
}

export interface Stage3DCamera {
  id: string
  name: string
  lensMm: number
  position: Stage3DVec3
  target: Stage3DVec3
  fov: number
  aspectRatio: string
  shotType?: string
}

export interface Stage3DProp {
  id: string
  name: string
  kind: 'table' | 'chair' | 'pillar' | 'car' | 'crate' | 'screen' | 'lamp' | 'arch' | string
  position: Stage3DVec3
  rotationY: number
  scale: Stage3DVec3
  color: string
}

export interface Stage3DLightingPreset {
  id: string
  name: string
  keyColor: string
  keyIntensity: number
  keyAzimuthDeg: number
  keyElevationDeg: number
  fillColor: string
  fillIntensity: number
  ambientColor: string
  ambientIntensity: number
  skyTopColor: string
  skyBottomColor: string
  fogColor?: string
  fogDensity?: number
}

export interface Stage3DSceneState {
  presetId: string
  sceneName: string
  environment: string
  groundSize: number
  gridEnabled: boolean
  activeCameraId: string
  lighting: Stage3DLightingPreset
  actors: Stage3DActor[]
  props: Stage3DProp[]
  cameras: Stage3DCamera[]
  notes?: string
  updatedAt?: string
}

export const STAGE3D_PRESET_SUMMARIES: Array<{ id: string; name: string; tag: string; desc: string }> = [
  { id: 'cyber_alley', name: '雨夜霓虹巷口', tag: '赛博/悬疑', desc: '双侧霓虹广告牌与潮湿反射街面，适合对峙与追逐走位' },
  { id: 'orbital_station', name: '近地轨道观测舱', tag: '科幻/太空', desc: '全景环形观察窗与冷调控制台，适合科幻独白与调度' },
  { id: 'tang_courtyard', name: '晨光朱廊庭院', tag: '古风/言情', desc: '朱漆廊柱、青石阶与庭院花影，适合古装正反打站位' },
  { id: 'studio_portrait', name: '柔光肖像摄影棚', tag: '口播/TVC', desc: '标准三点布光加环形轮廓灯，适合人物定妆与产品演示' },
  { id: 'rooftop_noir', name: '都市天台对峙台', tag: '都市/悬疑', desc: '天台女儿墙、楼梯间入口与城市天际线，适配短剧黄金开篇' },
  { id: 'kpop_runway', name: 'T台聚光灯主舞台', tag: 'MV/打歌', desc: '纵深灯阵跑道与群舞后排错落站位，适合多机位切换' }
]

export interface AdaptSampleInfo {
  id: string
  title: string
  genre: string
  aspectRatio: VideoAspectRatio
  style: string
  durationHint: string
  logline: string
  storyText: string
  tags: string[]
}

export interface AdaptCharacterInfo {
  name: string
  role: string
  archetype: string
  visualPrompt: string
  voiceStyle: string
}

export interface AdaptSceneInfo {
  tag: string
  name: string
  timeOfDay: string
  visualPrompt: string
}

export interface AdaptCausalLink {
  step: number
  beat: string
  cause: string
  effect: string
  tensionLevel: number
}

export interface AdaptDirection {
  id: string
  title: string
  hookStrategy: string
  tone: string
  summary: string
  recommendedAspectRatio: VideoAspectRatio
  recommendedStyle: string
}

export interface AdaptAnalysisResult {
  ok?: boolean
  title: string
  sourceType: 'sample' | 'text' | 'video' | string
  sampleId?: string
  videoMeta?: {
    path: string
    width: number
    height: number
    durationSec: number
    fps: number
    hasAudio: boolean
  }
  logline: string
  genre: string
  causalChain: AdaptCausalLink[]
  characters: AdaptCharacterInfo[]
  scenes: AdaptSceneInfo[]
  directions: AdaptDirection[]
}

export interface AdaptDraftShot {
  code: string
  title: string
  sceneTag: string
  mode: ShotMode
  durationSec: number
  speaker: string
  dialogue: string
  prompt: string
  audioPrompt: string
  refNames: string[]
  cutToNext?: ShotCutToNext
}

export interface AdaptDraftScript {
  ok?: boolean
  title: string
  directionId: string
  aspectRatio: VideoAspectRatio
  resolution: VideoResolutionTier
  style: string
  characters: AdaptCharacterInfo[]
  scenes: AdaptSceneInfo[]
  shots: AdaptDraftShot[]
}

export interface RecentProjectEntry {
  id: string
  name: string
  projectPath: string
  workspaceDir?: string
  shotCount: number
  aspectRatio: string
  templateId?: string
  lastOutputPath?: string
  updatedAt: string
}

export interface ShareExportManifest {
  ok?: boolean
  projectName: string
  projectPath?: string
  outputPath: string
  platformPreset: string
  aspectRatio: string
  resolution: string
  durationSec: number
  shotCount: number
  titleSuggestions: string[]
  hashtags: string[]
  description: string
  checklist: Array<{ label: string; passed: boolean; detail?: string }>
  markdownPath: string
  jsonPath: string
  markdownContent: string
  createdAt: string
}

export interface AuditIssue {
  severity: 'error' | 'warning'
  code: string
  shotId: string
  shotCode: string
  message: string
  suggestion: string
}

export interface ShotAuditRow {
  shotId: string
  shotCode: string
  title: string
  mode: string
  status: 'reuse' | 'ready' | 'warning' | 'blocked'
  inputFingerprint: string
  reusableTakeId: string
  durationSec: number
  issues: AuditIssue[]
}

export interface ProjectAuditReport {
  ok: boolean
  tier: string
  totalShots: number
  reusableShots: number
  readyShots: number
  warningShots: number
  blockedShots: number
  totalDurationSec: number
  aspectRatios: string[]
  projectIssues: AuditIssue[]
  shots: ShotAuditRow[]
}

export interface AgentHostStatus {
  host: string
  label: string
  configPath: string
  detected: boolean
  configExists: boolean
  configured: boolean
  transportMode: string
}

export interface AgentHostSetupResult {
  ok: boolean
  host: string
  label: string
  transport: string
  configPath: string
  skillsInstalled?: boolean
  error?: string
}

export interface ByoaAgentInfo {
  id: string
  label: string
  binary: string
  installed: boolean
  resolvedPath: string
  defaultModels: string[]
  mcpConfigured: boolean
  mcpTransport: string
  description: string
}

export interface ByoaStreamEvent {
  type: 'start' | 'log' | 'assistant' | 'tool' | 'done' | 'error'
  agentId: string
  model?: string
  text: string
  exitCode?: number
  timestamp: string
}

export const STUDIO_TEMPLATES: StudioTemplateInfo[] = [
  {
    id: 'tpl_short_drama_9x16',
    name: '9:16 都市悬疑竖屏短剧 (3镜连戏)',
    category: 'short-drama',
    aspectRatio: '9:16',
    resolution: '544p',
    shotCount: 3,
    description: '开篇 3 秒钩子 + 同场正反打 action/reaction 连戏，适配竖屏短剧流快速验证。',
    tags: ['9:16 竖屏', '连戏', '短剧钩子'],
    author: 'DirectStudio 官方',
    badge: '热门',
    posterGradient: 'linear-gradient(135deg, #1b2838 0%, #3a4f6d 55%, #8b5e3c 100%)',
    posterAccent: '#f59e0b',
    posterTag: '悬疑钩子 · 连戏',
    estTimeHint: '约 2 分钟出片',
    builtin: true,
    workflowHighlights: ['开篇 3 秒天台钩子', 'Action/Reaction 双向连戏编译器', '自动对白字幕轨同步'],
    samplePremise: '天台突发来电引出神秘信封交接，3 镜完成起承悬念。'
  },
  {
    id: 'tpl_comic_16x9',
    name: '16:9 国风动画漫剧模板 (3镜)',
    category: 'comic-drama',
    aspectRatio: '16:9',
    resolution: '544p',
    shotCount: 3,
    description: '锐利工笔墨线 + 明亮日照长街与剑气动态，适合横屏国风动画漫剧。',
    tags: ['16:9 横屏', '漫剧', '国风'],
    author: 'DirectStudio 官方',
    badge: '精选',
    posterGradient: 'linear-gradient(135deg, #143638 0%, #2e6b62 55%, #d9a05b 100%)',
    posterAccent: '#34d399',
    posterTag: '工笔墨线 · 漫剧',
    estTimeHint: '约 2 分钟出片',
    builtin: true,
    workflowHighlights: ['晨光长街推镜定场', '拔剑蓄势动作衔接', '高速破风特写张力'],
    samplePremise: '晨雾石桥之上，青衣剑客一步拔剑破风迎战。'
  },
  {
    id: 'tpl_mv_stage',
    name: '16:9 音乐舞台 MV 快切模板 (3镜)',
    category: 'music-mv',
    aspectRatio: '16:9',
    resolution: '768p',
    shotCount: 3,
    description: '低饱和莫兰迪舞台配独立 5000K 追光、反应切镜不断律动，1.5–3s 快切节奏。',
    tags: ['MV 舞台', '快切', '768p'],
    author: 'DirectStudio 官方',
    badge: '768p 黄金画质',
    posterGradient: 'linear-gradient(135deg, #1e293b 0%, #475569 55%, #6366f1 100%)',
    posterAccent: '#818cf8',
    posterTag: '莫兰迪舞台 · 快切',
    estTimeHint: '约 3 分钟出片',
    builtin: true,
    workflowHighlights: ['0.98MP 768p 高清舞台基线', '1.5–3s 律动切镜', '前景主唱+纵深伴舞构图'],
    samplePremise: '5000K 追光锁定主唱，副歌环绕推镜点燃现场。'
  },
  {
    id: 'tpl_product_tvc',
    name: '9:16 商业产品广告模板 (3镜)',
    category: 'commercial',
    aspectRatio: '9:16',
    resolution: '768p',
    shotCount: 3,
    description: '清透日光棚拍开箱特写 + 手持产品口播节奏 + 质感收尾定格。',
    tags: ['TVC 广告', '手持特写', '清透日光'],
    author: 'DirectStudio 官方',
    badge: '商业交付',
    posterGradient: 'linear-gradient(135deg, #3b352d 0%, #8c7a64 55%, #e2d5c1 100%)',
    posterAccent: '#fbbf24',
    posterTag: '日光棚拍 · 产品广告',
    estTimeHint: '约 3 分钟出片',
    builtin: true,
    workflowHighlights: ['桌面微距质感开场', 'UGC 手持自然互动', '极简定版焦距转换'],
    samplePremise: '银色金属相机在晨光橡木桌面上完成开箱与手持演示。'
  },
  {
    id: 'tpl_motion2va_dance',
    name: '9:16 动作参考驱动 (Motion2VA) 模板',
    category: 'motion-ref',
    aspectRatio: '9:16',
    resolution: '544p',
    shotCount: 2,
    description: 'OmniRef 0.25mp 与 Fun ControlNet 骨骼双路线动作复刻模板，可直接绑定参考舞蹈视频。',
    tags: ['Motion2VA', '动作复刻', 'ControlNet'],
    author: 'DirectStudio 官方',
    badge: '动作驱动',
    posterGradient: 'linear-gradient(135deg, #1b1b3a 0%, #4a2c6b 55%, #ec4899 100%)',
    posterAccent: '#f472b6',
    posterTag: 'OmniRef + Canny 双引擎',
    estTimeHint: '约 2 分钟出片',
    builtin: true,
    workflowHighlights: ['OmniRef 0.25mp 锁脸迁移', 'Fun ControlNet 轮廓复刻', 'RefCache DNA 身份锁定'],
    samplePremise: '一套参考舞蹈视频同时对比 OmniRef 与 ControlNet 双路线效果。'
  },
  {
    id: 'tpl_ab_compare',
    name: '16:9 双规格对比评测模板 (2镜)',
    category: 'ab-test',
    aspectRatio: '16:9',
    resolution: '544p',
    shotCount: 2,
    description: '同一叙事提示词对比 T2VA 与 Ref2VA / 480p 与 768p 视觉与帧率表现。',
    tags: ['A/B 对比', '评测', '16:9'],
    author: 'DirectStudio 官方',
    badge: '基准评测',
    posterGradient: 'linear-gradient(135deg, #0f172a 0%, #1e40af 55%, #06b6d4 100%)',
    posterAccent: '#22d3ee',
    posterTag: '同词双轨对比',
    estTimeHint: '约 2 分钟出片',
    builtin: true,
    workflowHighlights: ['同提示词 544p vs 768p 对照', '支持 Take 横向滑杆盲测', '自动输出像素对比图'],
    samplePremise: '黄金时刻海滨公路航拍双规格清晰度与时序连贯性实测。'
  },
  {
    id: 'tpl_period_romance_9x16',
    name: '9:16 古装权谋言情短剧 (4镜+3D庭院)',
    category: 'short-drama',
    aspectRatio: '9:16',
    resolution: '768p',
    shotCount: 4,
    description: '朱廊庭院晨光正反打 + 对白配音与字幕轨预设，内置 tang_courtyard 3D 机位调度。',
    tags: ['古装言情', '9:16 竖屏', '3D 预设', '对白字幕'],
    author: 'DirectStudio 原创',
    badge: '新上线',
    posterGradient: 'linear-gradient(135deg, #3b1725 0%, #7c2d3b 55%, #d4a373 100%)',
    posterAccent: '#fb7185',
    posterTag: '朱廊庭院 · 4镜言情',
    estTimeHint: '约 4 分钟出片',
    builtin: true,
    workflowHighlights: ['内置 tang_courtyard 3D 机位', '4 镜古风对峙情感递进', '完整中文对白与 SRT 字幕轨'],
    samplePremise: '晨露未散的朱漆长廊，密信重逢揭开十年旧约。'
  },
  {
    id: 'tpl_scifi_noir_16x9',
    name: '16:9 轨道空间站科幻悬疑 (4镜+3D舱室)',
    category: 'short-drama',
    aspectRatio: '16:9',
    resolution: '768p',
    shotCount: 4,
    description: '冷调轨道观测舱内景连戏 + 警报光影变换 + 太空窗景纵深，内置 orbital_station 3D 预设。',
    tags: ['科幻悬疑', '16:9 电影感', '3D 预设', '对白字幕'],
    author: 'DirectStudio 原创',
    badge: '电影感',
    posterGradient: 'linear-gradient(135deg, #09111e 0%, #173a5e 55%, #38bdf8 100%)',
    posterAccent: '#38bdf8',
    posterTag: '轨道观测舱 · 科幻剧',
    estTimeHint: '约 4 分钟出片',
    builtin: true,
    workflowHighlights: ['内置 orbital_station 3D 场景', '主控室双人调度与正反打', '含科幻对白与环境声景提示'],
    samplePremise: '近地轨道观测舱捕获异常脉冲信号，领航员必须在三分钟内做出抉择。'
  },
  {
    id: 'tpl_folklore_ink_16x9',
    name: '16:9 东方志怪水墨漫剧 (3镜)',
    category: 'comic-drama',
    aspectRatio: '16:9',
    resolution: '768p',
    shotCount: 3,
    description: '宣纸泼墨肌理 + 竹林灯笼微光 + 纸鹤化灵奇幻转场，兼顾国画留白与动态张力。',
    tags: ['水墨志怪', '漫剧', '16:9 横屏'],
    author: 'DirectStudio 原创',
    badge: '国风美学',
    posterGradient: 'linear-gradient(135deg, #1b2421 0%, #3a4f49 55%, #cbd5c0 100%)',
    posterAccent: '#a7f3d0',
    posterTag: '宣纸泼墨 · 志怪',
    estTimeHint: '约 3 分钟出片',
    builtin: true,
    workflowHighlights: ['水墨留白与纸面纤维质感', '竹林灯影Action连戏', '含旁白诗句字幕轨'],
    samplePremise: '暮色竹林提灯独行，一只朱砂折纸鹤振翅引路。'
  },
  {
    id: 'tpl_kpop_multicam_16x9',
    name: '16:9 多机位偶像舞台打歌 MV (4镜+3D T台)',
    category: 'music-mv',
    aspectRatio: '16:9',
    resolution: '768p',
    shotCount: 4,
    description: '摇臂全景 + 前景主舞特写 + 侧面群舞纵深 + 终场定格，内置 kpop_runway 3D 机位预设。',
    tags: ['多机位 MV', '偶像舞台', '3D 预设', '快切'],
    author: 'DirectStudio 原创',
    badge: '舞台旗舰',
    posterGradient: 'linear-gradient(135deg, #1f1035 0%, #6d28d9 55%, #f43f5e 100%)',
    posterAccent: '#e879f9',
    posterTag: '多机位 · T台打歌',
    estTimeHint: '约 4 分钟出片',
    builtin: true,
    workflowHighlights: ['内置 kpop_runway 4 机位舞台', '1.5s–2.5s 强节拍快切', '主舞前景锁脸+后排纵深群舞'],
    samplePremise: '全景激光开启，主舞踏步走上玻璃 T 台完成高潮四机位轮切。'
  },
  {
    id: 'tpl_pet_ip_comedy_9x16',
    name: '9:16 萌宠 IP 日常轻喜剧 (3镜)',
    category: 'short-drama',
    aspectRatio: '9:16',
    resolution: '544p',
    shotCount: 3,
    description: '阳光客厅里的拟人化萌宠偷吃翻车三连拍，自带搞笑旁白台词与快节奏反转字幕。',
    tags: ['萌宠 IP', '轻喜剧', '9:16 竖屏'],
    author: 'DirectStudio 原创',
    badge: '爆款竖屏',
    posterGradient: 'linear-gradient(135deg, #422006 0%, #b45309 55%, #fde68a 100%)',
    posterAccent: '#fcd34d',
    posterTag: '萌宠反转 · 轻喜剧',
    estTimeHint: '约 2 分钟出片',
    builtin: true,
    workflowHighlights: ['高亮度日光家居影调', '动作-反应喜剧切镜', '自带槽点旁白与 SRT 字幕'],
    samplePremise: '橘猫趁主人倒水企图偷走桌面小鱼干，结果被自动相机抓个正着。'
  },
  {
    id: 'tpl_action_camera_tvc_16x9',
    name: '16:9 极限运动相机商业广告 (3镜)',
    category: 'commercial',
    aspectRatio: '16:9',
    resolution: '768p',
    shotCount: 3,
    description: '山地骑行第一视角穿梭 + 飞跃慢镜水花 + 品牌质感定版，突出高速动态与广角张力。',
    tags: ['运动 TVC', '第一视角', '768p'],
    author: 'DirectStudio 原创',
    badge: '动感 TVC',
    posterGradient: 'linear-gradient(135deg, #064e3b 0%, #0d9488 55%, #fef08a 100%)',
    posterAccent: '#2dd4bf',
    posterTag: 'FPV 穿梭 · 极限广告',
    estTimeHint: '约 3 分钟出片',
    builtin: true,
    workflowHighlights: ['广角高动态速度感', '自然日光溪谷飞溅', '768p 原生高帧质感'],
    samplePremise: '黎明山林赛道疾驰，涉水飞跃后稳稳定格运动相机防抖镜头。'
  },
  {
    id: 'tpl_talking_head_ugc_9x16',
    name: '9:16 口播评测与知识博主 UGC (3镜)',
    category: 'commercial',
    aspectRatio: '9:16',
    resolution: '768p',
    shotCount: 3,
    description: '书房自然窗光中景口播 + 切入桌面产品细节 B-Roll + 回到人物总结 CTA，适合口型对齐。',
    tags: ['口播 UGC', '对嘴配音', '9:16 竖屏'],
    author: 'DirectStudio 原创',
    badge: '口播利器',
    posterGradient: 'linear-gradient(135deg, #1e293b 0%, #334155 55%, #38bdf8 100%)',
    posterAccent: '#60a5fa',
    posterTag: 'A/B-Roll 口播结构',
    estTimeHint: '约 3 分钟出片',
    builtin: true,
    workflowHighlights: ['A-Roll 口播 + B-Roll 插画穿插', '预置 3 段完整口播台词与字幕', '可直接触发 IndexTTS/SAPI 对嘴'],
    samplePremise: '创作者在明亮书桌前分享本地 AI 视频工作流的三条提效秘诀。'
  },
  {
    id: 'tpl_viggle_character_swap_9x16',
    name: '9:16 Viggle-Remake 角色替换与动作迁移 (3镜)',
    category: 'motion-ref',
    aspectRatio: '9:16',
    resolution: '544p',
    shotCount: 3,
    description: '基于 Viggle-Remake NVFP4 (--pins 12) 一键替换原视频角色并保留光影动态，搭配 Ref2VA 定妆与收尾。',
    tags: ['Viggle Swap', 'NVFP4', '角色替换', 'Motion2VA'],
    author: 'DirectStudio 原创',
    badge: 'Viggle NVFP4',
    posterGradient: 'linear-gradient(135deg, #311042 0%, #7e22ce 55%, #22d3ee 100%)',
    posterAccent: '#c084fc',
    posterTag: 'Viggle Swap · pins 12',
    estTimeHint: '约 3 分钟出片',
    builtin: true,
    workflowHighlights: ['Viggle-Remake NVFP4 Swap', '--pins 12 时空锚点防漂移', '原视频动作+声场强制继承'],
    samplePremise: '将原创角色卡无缝替换进参考舞蹈/剧情视频并保持服饰与光影一致性。'
  },
  {
    id: 'tpl_stage3d_blocking_16x9',
    name: '16:9 3D 导演台走位机位预设工程 (3镜)',
    category: 'director3d',
    aspectRatio: '16:9',
    resolution: '768p',
    shotCount: 3,
    description: '专为 3D 导演台打造的双人对峙调度工程，内置 rooftop_noir 三机位与道具布局。',
    tags: ['3D 导演台', '机位调度', 'rooftop_noir'],
    author: 'DirectStudio 原创',
    badge: '3D 协同',
    posterGradient: 'linear-gradient(135deg, #111827 0%, #1f2937 55%, #f97316 100%)',
    posterAccent: '#fb923c',
    posterTag: '三机位调度 · 3D 场景',
    estTimeHint: '约 3 分钟出片',
    builtin: true,
    workflowHighlights: ['内置 3 机位 3D 走位图 (主镜/特写/过肩)', '支持取景器一键截帧绑首帧', '自动同步 H3 空间构图提示词'],
    samplePremise: '天台双人走位，机位 1 远景定场，机位 2 近景台词，机位 3 过肩反应。'
  },
  {
    id: 'tpl_multi_ep_trailer_9x16',
    name: '9:16 连载短剧高燃预告片 (4镜)',
    category: 'short-drama',
    aspectRatio: '9:16',
    resolution: '768p',
    shotCount: 4,
    description: '四场跨时空高能快切 + 强冲突台词钩子 + 悬念定格片尾，适合多集预告与投流测试。',
    tags: ['高燃预告', '多场景快切', '9:16 竖屏', '对白字幕'],
    author: 'DirectStudio 原创',
    badge: '预告片模板',
    posterGradient: 'linear-gradient(135deg, #2b0b18 0%, #991b1b 55%, #f59e0b 100%)',
    posterAccent: '#f87171',
    posterTag: '4镜跨景 · 强钩子预告',
    estTimeHint: '约 4 分钟出片',
    builtin: true,
    workflowHighlights: ['4 组跨时空高反差分镜', '强冲突台词与字幕同步', '适配 9:16 信息流投流首帧'],
    samplePremise: '雨夜归来、档案解密、霓虹追击、天台亮牌四连击预告。'
  },
  {
    id: 'tpl_viggle_scene_edit_16x9',
    name: '16:9 Viggle-Remake 视频重绘与换景 (3镜)',
    category: 'motion-ref',
    aspectRatio: '16:9',
    resolution: '768p',
    shotCount: 3,
    description: '基于 viggle-remake-edit-nvfp4 原视频直改装扮、背景与时代氛围，保持主体运动轨迹不变。',
    tags: ['Viggle Edit', 'NVFP4', '视频换景', '16:9'],
    author: 'DirectStudio 原创',
    badge: 'Viggle Edit',
    posterGradient: 'linear-gradient(135deg, #0f172a 0%, #0e7490 55%, #22d3ee 100%)',
    posterAccent: '#22d3ee',
    posterTag: 'Viggle Edit · 实拍重绘',
    estTimeHint: '约 3 分钟出片',
    builtin: true,
    workflowHighlights: ['Viggle-Remake Edit NVFP4', '保留原片节奏改写服饰与光景', '支持 0.38MP–0.5MP 精细重绘'],
    samplePremise: '将现代街头实拍人物一键重绘为未来赛博或古风廊道场景。'
  },
  {
    id: 'tpl_pih3_768_to_1080_fast',
    name: '16:9 pi-H3 1.5 极速 768p → 1080p 两段母带 (3镜)',
    category: 'ab-test',
    aspectRatio: '16:9',
    resolution: '768p',
    shotCount: 3,
    description: '非蒸馏底模 + pi-H3 1.5 4步 DWD Adapter 直出 768p 后自动串联 SeedVR2 7B (:x1.43:lab) 直出 1080p。',
    tags: ['pi-H3 1.5', 'SeedVR2 7B', '两段1080p', '4步极速'],
    author: 'DirectStudio 原创',
    badge: 'pi-H3 1.5',
    posterGradient: 'linear-gradient(135deg, #172554 0%, #2563eb 55%, #38bdf8 100%)',
    posterAccent: '#60a5fa',
    posterTag: 'pi-H3 1.5 + SeedVR2 7B',
    estTimeHint: '约 2 分钟 1080p',
    builtin: true,
    workflowHighlights: ['pi_h3_1_5_4step_dwd_adapter 无痘坑直出', '自动两段式 SeedVR2 7B lab 锁色 1080p', '16:9 电影级近景与台词字幕'],
    samplePremise: '3 镜剧情近景以 4 步 pi-H3 1.5 极速生成并自动升格为 1080p 零偏色母带。'
  }
]

export interface StudioStateSnapshot {
  workspaceDir: string
  projectFilePath: string
  canUndo: boolean
  canRedo: boolean
  undoDepth: number
  uiState: StudioUiState
  availableTemplates?: StudioTemplateInfo[]
  previewConfig?: PreviewConfig
  jobSummary: { running: number; queued: number; completed: number; failed: number }
  project: StudioProject
}

export interface RenderJob {
  jobId: string
  shotId: string
  label: string
  tier: QualityTier
  status: JobStatus
  outputPath: string
  logPath: string
  wallSec: number
  error: string
  perf?: {
    load?: string
    enc?: string
    dit?: string
    vae?: string
    total?: string
    peakVram?: string
    deloadDetected?: boolean
  }
}

export interface TelaWorkerInfo {
  workerId: string
  modelLabel: string
  port: number
  running: boolean
  ready: boolean
  logPath: string
}

export interface TelaHardwareStatus {
  telaExe: string
  telaVersion: string
  gpu: {
    ok: boolean
    name: string
    totalVramMiB: number
    freeVramMiB: number
    smArch: number
  }
  missingComponents: string[]
  imageModels?: ImageModelDescriptor[]
  upscalerModels?: UpscalerModelDescriptor[]
  videoCapabilities?: {
    t2va: boolean
    i2va: boolean
    fl2va: boolean
    ref2va: boolean
    motion2vaOmniref: boolean
    motion2vaControlnet: boolean
    controlnetUnionPath?: string
    piH3154Step?: boolean
    piH3152Step?: boolean
    viggleSwap?: boolean
    viggleEdit?: boolean
    piH3154StepPath?: string
    viggleSwapPath?: string
    viggleEditPath?: string
    blackwellNvfp4Ready?: boolean
  }
  discoveredCheckpoints?: DiscoveredModelInfo[]
  discoveredLoras?: DiscoveredModelInfo[]
  executionPlan: {
    mode: string
    recommendedVramBudget: string
    allowConcurrentServeAndUpscale: boolean
    allowPixelUpscalerInServe: boolean
    rationale: string
  }
  workers: TelaWorkerInfo[]
  error: string
}

export interface McpStatus {
  running: boolean
  port: number
  url: string
  toolCount: number
}

export interface ToolCallResult<T = Record<string, unknown>> {
  ok: boolean
  data?: T
  error?: string
}

/** Aligns H3 frames to `17k + 5` inside [5, 362]. */
export function alignH3Frames(frames: number): number {
  const clamped = Math.max(5, Math.min(362, Math.round(frames)))
  const k = Math.max(0, Math.round((clamped - 5) / 17))
  return Math.max(5, Math.min(362, 17 * k + 5))
}

/** Converts duration in seconds (at `fps`, default 24) to the aligned H3 `17k + 5` frame count. */
export function framesFromDurationSec(durationSec: number, fps = 24): number {
  const effFps = fps > 0 ? fps : 24
  const clampedSec = Math.max(0.2, Math.min(20, durationSec))
  return alignH3Frames(Math.round(clampedSec * effFps))
}

/** Aligns width/height to a positive multiple of 32. */
export function alignDim32(dim: number): number {
  const clamped = Math.max(64, Math.round(dim))
  return Math.max(64, Math.floor((clamped + 16) / 32) * 32)
}

export const VIDEO_RESOLUTION_TIERS: Array<{ id: Exclude<VideoResolutionTier, 'custom'>; label: string; hint: string }> = [
  { id: '480p', label: '480p', hint: '极速抽卡' },
  { id: '544p', label: '544p', hint: '标准流畅' },
  { id: '768p', label: '768p', hint: '0.98MP黄金' },
  { id: '1080p', label: '1080p', hint: '全高清直出' }
]

export const VIDEO_ASPECT_RATIOS: Array<{ id: VideoAspectRatio; label: string; rw: number; rh: number }> = [
  { id: '16:9', label: '16:9', rw: 16, rh: 9 },
  { id: '9:16', label: '9:16', rw: 9, rh: 16 },
  { id: '1:1', label: '1:1', rw: 1, rh: 1 },
  { id: '4:3', label: '4:3', rw: 4, rh: 3 },
  { id: '3:4', label: '3:4', rw: 3, rh: 4 },
  { id: '21:9', label: '21:9', rw: 21, rh: 9 }
]

export const VIDEO_DURATION_PRESETS: Array<{ sec: number; label: string }> = [
  { sec: 2, label: '2s' },
  { sec: 3, label: '3s' },
  { sec: 5, label: '5s' },
  { sec: 8, label: '8s' },
  { sec: 10, label: '10s' },
  { sec: 15, label: '15s' }
]

const VIDEO_PRESET_MATRIX: Record<VideoAspectRatio, Record<Exclude<VideoResolutionTier, 'custom'>, [number, number]>> = {
  '16:9': { '480p': [832, 480], '544p': [960, 544],  '768p': [1344, 768],  '1080p': [1920, 1088] },
  '9:16': { '480p': [480, 832], '544p': [544, 960],  '768p': [768, 1344],  '1080p': [1088, 1920] },
  '1:1':  { '480p': [608, 608], '544p': [736, 736],  '768p': [992, 992],   '1080p': [1440, 1440] },
  '4:3':  { '480p': [704, 544], '544p': [832, 640],  '768p': [1152, 864],  '1080p': [1664, 1248] },
  '3:4':  { '480p': [544, 704], '544p': [640, 832],  '768p': [864, 1152],  '1080p': [1248, 1664] },
  '21:9': { '480p': [960, 416], '544p': [1120, 480], '768p': [1536, 640],  '1080p': [2176, 928] }
}

/** Resolves 32px-aligned (width, height) for a video resolution tier and aspect ratio. */
export function resolveVideoDimensions(
  tier: VideoResolutionTier,
  ratio: VideoAspectRatio
): { width: number; height: number } {
  const effectiveTier: Exclude<VideoResolutionTier, 'custom'> = tier === 'custom' ? '544p' : tier
  const pair = VIDEO_PRESET_MATRIX[ratio]?.[effectiveTier] || [960, 544]
  return { width: pair[0], height: pair[1] }
}

export const IMAGE_RESOLUTION_TIERS: Array<{ id: Exclude<ImageResolutionTier, 'custom'>; label: string; hint: string }> = [
  { id: '720p', label: '720p', hint: '极速预览' },
  { id: '1k', label: '1K', hint: '标准推荐' },
  { id: '1.5k', label: '1.5K', hint: '高清精绘' },
  { id: '2k', label: '2K', hint: '大画幅' }
]

export const IMAGE_ASPECT_RATIOS: Array<{ id: ImageAspectRatio; label: string; rw: number; rh: number }> = [
  { id: '1:1', label: '1:1', rw: 1, rh: 1 },
  { id: '16:9', label: '16:9', rw: 16, rh: 9 },
  { id: '9:16', label: '9:16', rw: 9, rh: 16 },
  { id: '3:4', label: '3:4', rw: 3, rh: 4 },
  { id: '4:3', label: '4:3', rw: 4, rh: 3 },
  { id: '2:3', label: '2:3', rw: 2, rh: 3 },
  { id: '3:2', label: '3:2', rw: 3, rh: 2 },
  { id: '21:9', label: '21:9', rw: 21, rh: 9 }
]

const IMAGE_PRESET_MATRIX: Record<ImageAspectRatio, Record<Exclude<ImageResolutionTier, 'custom'>, [number, number]>> = {
  '1:1':  { '720p': [768, 768],   '1k': [1024, 1024], '1.5k': [1344, 1344], '2k': [1536, 1536] },
  '16:9': { '720p': [1024, 576],  '1k': [1344, 768],  '1.5k': [1792, 1024], '2k': [2048, 1152] },
  '9:16': { '720p': [576, 1024],  '1k': [768, 1344],  '1.5k': [1024, 1792], '2k': [1152, 2048] },
  '3:4':  { '720p': [672, 896],   '1k': [896, 1184],  '1.5k': [1152, 1536], '2k': [1344, 1792] },
  '4:3':  { '720p': [896, 672],   '1k': [1184, 896],  '1.5k': [1536, 1152], '2k': [1792, 1344] },
  '2:3':  { '720p': [640, 960],   '1k': [832, 1248],  '1.5k': [1088, 1632], '2k': [1248, 1888] },
  '3:2':  { '720p': [960, 640],   '1k': [1248, 832],  '1.5k': [1632, 1088], '2k': [1888, 1248] },
  '21:9': { '720p': [1152, 512],  '1k': [1536, 672],  '1.5k': [2048, 896],  '2k': [2304, 992] }
}

/** Resolves 32px-aligned (width, height) for the selected resolution tier and aspect ratio. */
export function resolveImageDimensions(
  tier: ImageResolutionTier,
  ratio: ImageAspectRatio
): { width: number; height: number } {
  const effectiveTier: Exclude<ImageResolutionTier, 'custom'> = tier === 'custom' ? '1k' : tier
  const pair = IMAGE_PRESET_MATRIX[ratio]?.[effectiveTier] || [1024, 1024]
  return { width: pair[0], height: pair[1] }
}

export const FALLBACK_IMAGE_MODELS: ImageModelDescriptor[] = [
  {
    id: 'ideogram_4_6',
    label: 'Ideogram 4.6 dev',
    family: 'ideogram4',
    primary: true,
    repoUrl: 'https://huggingface.co/ideogram-ai/Ideogram-4.6-dev-Comfy',
    supportedVariants: ['int8_convrot', 'bf16'],
    detectedQuant: 'INT8',
    defaultSteps: 8,
    supportsSkinLora: true,
    supportsRefs: true,
    description: '官方 9.3B 文字排版、精准局部重绘与写实人像主力模型（需 Qwen3-VL-8B + FLUX.2 VAE）',
    checkpointPath: '',
    available: true
  },
  {
    id: 'h3_image',
    label: 'MiniMax-H3-Image',
    family: 'h3',
    primary: true,
    repoUrl: 'https://huggingface.co/Comfy-Org/MiniMax-H3-Image',
    supportedVariants: ['int8_convrot', 'bf16', 'w4a8', 'nvfp4'],
    detectedQuant: 'INT8',
    defaultSteps: 8,
    supportsSkinLora: false,
    supportsRefs: true,
    description: '官方 33.1B 原生高分辨率（最高 16MP）文生图与多图编辑主力模型（需 Qwen3-VL-32B + H3 Image VAE）',
    checkpointPath: '',
    available: true
  },
  {
    id: 'fasth3_omniref_still',
    label: 'FastH3 OmniRef 8-Step',
    family: 'h3',
    primary: false,
    defaultSteps: 8,
    supportsSkinLora: false,
    supportsRefs: true,
    description: '多参考图锁脸、角色换装与三卡融合静帧（8 步极速收敛）',
    checkpointPath: '',
    available: true
  },
  {
    id: 'h3_fl2va_still',
    label: 'H3 FL2VA 视频同源首帧',
    family: 'h3',
    primary: false,
    defaultSteps: 8,
    supportsSkinLora: false,
    supportsRefs: true,
    description: '首尾帧视频同源静态渲染，确保后续 I2VA/FL2VA 零风格跳变',
    checkpointPath: '',
    available: true
  },
  {
    id: 'h3_ref2va_still',
    label: 'H3 Ref2VA 满血静帧',
    family: 'h3',
    primary: false,
    defaultSteps: 12,
    supportsSkinLora: false,
    supportsRefs: true,
    description: '高动态主体控制与复杂多参考图构图（推荐 12 步）',
    checkpointPath: '',
    available: true
  }
]

export const FALLBACK_UPSCALER_MODELS: UpscalerModelDescriptor[] = [
  {
    id: 'relayvsr_x2',
    label: 'RelayVSR 2×',
    family: 'relayvsr',
    defaultScale: 2,
    supportsCustomScale: false,
    supportsQuantSwitch: true,
    supportsColorFix: false,
    supportsInterval: true,
    detectedQuant: 'INT8',
    description: '极速光流扩散 2 倍超分（3.1–3.8s 1080p，4.4 GiB 零损流式）',
    recommendedFor: '大场景/建筑/极速预演/4-6GB低显存',
    checkpointPath: '',
    available: true
  },
  {
    id: 'relayvsr_x4',
    label: 'RelayVSR 4× (4K)',
    family: 'relayvsr',
    defaultScale: 4,
    supportsCustomScale: false,
    supportsQuantSwitch: true,
    supportsColorFix: false,
    supportsInterval: true,
    detectedQuant: 'INT8',
    description: '6.98s 一步直出 3840×2176 真 4K 高清超分（Flash VAE x4）',
    recommendedFor: '直接从 544p/720p/1K 步进至 4K 母带',
    checkpointPath: '',
    available: true
  },
  {
    id: 'seedvr2_3b',
    label: 'SeedVR2 3B',
    family: 'seedvr2',
    defaultScale: 2,
    supportsCustomScale: true,
    supportsQuantSwitch: true,
    supportsColorFix: true,
    supportsInterval: false,
    detectedQuant: 'INT8',
    description: '轻量单步扩散图像/视频细节超分（支持 1.25×–4× 与色彩锁正）',
    recommendedFor: '2D静帧锐化与快速迭代（视频特写优先 7B）',
    checkpointPath: '',
    available: true
  },
  {
    id: 'seedvr2_7b',
    label: 'SeedVR2 7B',
    family: 'seedvr2',
    defaultScale: 2,
    supportsCustomScale: true,
    supportsQuantSwitch: true,
    supportsColorFix: true,
    supportsInterval: false,
    detectedQuant: 'INT8',
    description: '旗舰级 7B 真实毛发/毛孔/皮肤纹理重构（支持 lab/wavelet 零偏色锁色）',
    recommendedFor: '人像微距/主角特写/成片精修首选',
    checkpointPath: '',
    available: true
  },
  {
    id: 'seedvr2_7b_sharp',
    label: 'SeedVR2 7B Sharp',
    family: 'seedvr2',
    defaultScale: 2,
    supportsCustomScale: true,
    supportsQuantSwitch: true,
    supportsColorFix: true,
    supportsInterval: false,
    detectedQuant: 'INT8',
    description: '7B 高频锐化增强版（需额外放置完整 7B Sharp 权重文件）',
    recommendedFor: '极限高频细节与商业广告特写',
    checkpointPath: '',
    available: false
  }
]

const BANNED_CFG1_NEGATIVES = [
  'no music',
  'no background music',
  'no crying',
  'no text',
  'no subtitle',
  'without music',
  'without blur',
  'no crowd'
]

export function detectPromptWarnings(prompt: string, mode: ShotMode): string[] {
  const warnings: string[] = []
  const trimmed = prompt.trim()
  if (!trimmed) {
    warnings.push('提示词为空')
    return warnings
  }
  if (mode !== 'image') {
    const low = trimmed.toLowerCase()
    for (const phrase of BANNED_CFG1_NEGATIVES) {
      if (low.includes(phrase)) {
        warnings.push(`CFG=1.0 禁用负向词: "${phrase}"（请改写为正向现场声/画面描述）`)
      }
    }
    if (low.includes('...') && (trimmed.includes('"') || trimmed.includes('“'))) {
      warnings.push('16:9 下引号内含省略号易诱导底部烧录字幕，建议改为干净语句')
    }
  }
  return warnings
}

export function buildMediaUrl(filePath: string): string {
  if (!filePath) return ''
  return `studio-media://local?path=${encodeURIComponent(filePath)}`
}

export function isVideoPath(filePath: string): boolean {
  return /\.(mp4|mov|mkv|webm|avi)$/i.test(filePath)
}

export function buildAgentMcpConfigs(mcpUrl: string, cliExePath: string): Record<string, string> {
  const url = mcpUrl || 'http://127.0.0.1:47921/mcp'
  const httpConfig = {
    mcpServers: {
      directstudio: { url }
    }
  }
  const stdioConfig = {
    mcpServers: {
      directstudio: {
        command: cliExePath || 'directstudio-cli.exe',
        args: ['--mcp']
      }
    }
  }
  return {
    'Streamable HTTP (联动当前桌面界面 · 推荐)': JSON.stringify(httpConfig, null, 2),
    '无头 Stdio (Claude Code / Codex / Cursor / Antigravity)': JSON.stringify(stdioConfig, null, 2)
  }
}
