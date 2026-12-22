// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.7.0 — 内置 MV 导演技能库（原生融合 agy-mv-studio 实证方法论）
 *
 * 原则：
 * - 零外部 Python 脚本依赖、零模型权重捆绑、零硬编码本机盘符绝对路径；
 * - 纯 TypeScript 数据驱动，同时服务桌面 UI、#144 build_mv_pipeline MCP 与单测；
 * - 支持通过环境变量 DIRECTCUT_MV_SKILLS_DIR 挂载用户自定义母版 JSON 扩展或覆盖。
 */

export type MvH3RouteTier =
  | 'turbo4'
  | 'pih3_1_5_4step'
  | 'turbo8'
  | 'fasth3_omniref_8step'
  | 'fasth3_pika045_10step'
  | 'ref2v_turbo4'
  | 'l2va_turbo8'

export type MvTrackMixId = 'narrative_perf' | 'cinema_story' | 'live_band' | 'vertical_viral'

export interface MvStyleMotherPreset {
  skillKey: string
  nameZh: string
  nameEn: string
  paletteHex: [string, string, string, string]
  lightingFormula: string
  mediumAndLens: string
  defaultRoute: MvH3RouteTier
  lipSyncRoute: MvH3RouteTier
  recommendedLookId: string
  skipRelayVsrOnCloseup: boolean
  filmGrainStrength: number
  sunlitDefault: boolean
  staticFrameSkeletonHint: string
  forbiddenNote?: string
}

export interface MvGenreMapping {
  genreKey: string
  nameZh: string
  nameEn: string
  keywords: string[]
  bpmRange: [number, number]
  skillKey: string
  trackMix: MvTrackMixId
  shotDurRangeSec: [number, number]
  defaultRoute: MvH3RouteTier
  recommendedCaptionStyle: 'cinema' | 'karaoke' | 'handwritten'
}

export interface MvTrackMixSpec {
  id: MvTrackMixId
  nameZh: string
  nameEn: string
  ratioLabel: string
  storyPct: number
  concertPct: number
  brollFoleyPct: number
  defaultAslSec: number
}

export interface MvAssetCardRule {
  mode: 'A' | 'B' | 'C' | 'D'
  nameZh: string
  nameEn: string
  aspectHint: string
  isolationRule: string
}

export interface MvRouteTierSpec {
  id: MvH3RouteTier
  labelZh: string
  labelEn: string
  checkpointRole: string
  loraSpec?: string
  steps: number
  sampler: string
  bestFor: string
  restriction: string
}

export const MV_STYLE_MOTHER_PRESETS: ReadonlyArray<MvStyleMotherPreset> = [
  {
    skillKey: 'jp_anime',
    nameZh: '日系青春动画',
    nameEn: 'JP Youth Anime',
    paletteHex: ['#2E476E', '#F2C97D', '#C59B43', '#EAE6DF'],
    lightingFormula: 'Cool/warm split daylight through classroom or coastal window, soft bloom diffusion, gentle rain or sea mist',
    mediumAndLens: '2D cel-shaded anime airiness, watercolor backgrounds, wide-angle depth perspective',
    defaultRoute: 'turbo4',
    lipSyncRoute: 'fasth3_omniref_8step',
    recommendedLookId: 'Fujicolor Pro 400H',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 0.0,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Crisp cel linework, airy translucent shadows, zero heavy grit'
  },
  {
    skillKey: 'bw_high_contrast',
    nameZh: '高反差黑白胶片',
    nameEn: 'High-Contrast B&W Film',
    paletteHex: ['#080808', '#5A5D63', '#B8BEC6', '#E8EBEF'],
    lightingFormula: 'Single-side cool white tube backlight with negative fill and faint ambient floor bounce through stage haze',
    mediumAndLens: '35mm monochrome silver-halide contrast, shallow depth-of-field portrait lens',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'fasth3_pika045_10step',
    recommendedLookId: 'Tri-X 400',
    skipRelayVsrOnCloseup: true,
    filmGrainStrength: 3.0,
    sunlitDefault: false,
    staticFrameSkeletonHint: 'Clean tonal separation with protected soft black toe'
  },
  {
    skillKey: 'nocturnal_emotional',
    nameZh: '暗夜情绪 R&B',
    nameEn: 'Nocturnal Emotional R&B',
    paletteHex: ['#1C3B4D', '#799AA8', '#C78842', '#0D1821'],
    lightingFormula: 'Blue-hour window ambient paired with distant warm sodium-lamp bokeh through rain droplets, 4:1 ratio',
    mediumAndLens: '50mm/85mm large-aperture cinema prime, subtle window glass refraction',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'fasth3_pika045_10step',
    recommendedLookId: 'Kodak Vision3 500T',
    skipRelayVsrOnCloseup: true,
    filmGrainStrength: 2.5,
    sunlitDefault: false,
    staticFrameSkeletonHint: 'Do not mix fine dust motes and skin pores in the same close-up line'
  },
  {
    skillKey: 'citypop_social',
    nameZh: '蒸汽波复古',
    nameEn: 'City Pop Retro',
    paletteHex: ['#C85A82', '#2D2159', '#6D5BD0', '#DF9A78'],
    lightingFormula: 'Sunset rose-violet backlight through car window with cool indigo dashboard rim bounce',
    mediumAndLens: '90s OVA cel aesthetic, crisp nostalgic silhouettes, warm-violet shadow shift',
    defaultRoute: 'turbo4',
    lipSyncRoute: 'fasth3_omniref_8step',
    recommendedLookId: 'Cyberpunk Neon',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 1.5,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Keep clean retro signage surfaces free of garbled text'
  },
  {
    skillKey: 'guofeng',
    nameZh: '国风美学',
    nameEn: 'Guofeng Aesthetic',
    paletteHex: ['#9C5427', '#8F241E', '#E5A952', '#25201D'],
    lightingFormula: 'Golden sunset sidelight with soft natural negative fill, silk veil diffusion and gentle floating dust',
    mediumAndLens: '35mm historical cinema prime, natural silk weave and aged bronze hairpin speculars',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'fasth3_pika045_10step',
    recommendedLookId: 'Warm film',
    skipRelayVsrOnCloseup: true,
    filmGrainStrength: 2.0,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Mineral earth pigments with restrained dignified highlights'
  },
  {
    skillKey: 'lofi_vlog',
    nameZh: '复古 Lo-fi 日记',
    nameEn: 'Lo-fi Vintage Diary',
    paletteHex: ['#DFB16B', '#5C7583', '#433226', '#1E1916'],
    lightingFormula: 'Late-afternoon slanted sunlight grazing hair and shoulder through a train or balcony window, 2:1 ratio',
    mediumAndLens: 'Warm vintage home-cam look, gentle breathing handheld framing, natural matte skin',
    defaultRoute: 'turbo4',
    lipSyncRoute: 'fasth3_pika045_10step',
    recommendedLookId: 'Portra 400',
    skipRelayVsrOnCloseup: true,
    filmGrainStrength: 2.5,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Everyday candid realism, smooth sunlit highlight roll-off'
  },
  {
    skillKey: 'art_deco_jazz',
    nameZh: '鎏金爵士',
    nameEn: 'Art Deco Jazz',
    paletteHex: ['#D6A556', '#8C5E2A', '#100D08', '#D8C6A2'],
    lightingFormula: 'Warm tungsten marquee bulbs with wet-asphalt specular reflections and velvet ambient fill, 4:1 ratio',
    mediumAndLens: '35mm anamorphic bokeh, silky satin highlight roll-off',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'fasth3_pika045_10step',
    recommendedLookId: 'Golden hour',
    skipRelayVsrOnCloseup: true,
    filmGrainStrength: 2.0,
    sunlitDefault: false,
    staticFrameSkeletonHint: 'Rich brass and mahogany tones without crushed pitch shadows'
  },
  {
    skillKey: 'latin_sunset',
    nameZh: '热情拉丁',
    nameEn: 'Latin Sunset',
    paletteHex: ['#EA8D3B', '#C84231', '#43572E', '#9E7858'],
    lightingFormula: 'Low tropical golden-hour long shadows with warm stucco wall bounce along sunlit coastline',
    mediumAndLens: '35mm widescreen lively handheld tracking, healthy sun-kissed skin, flowing linen skirt',
    defaultRoute: 'turbo4',
    lipSyncRoute: 'fasth3_omniref_8step',
    recommendedLookId: 'Sunset Amber',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 1.0,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Vibrant sunlit energy with balanced natural saturation'
  },
  {
    skillKey: 'felt_toy',
    nameZh: '毛毡偶动画',
    nameEn: 'Needle-Felt Stop-Motion',
    paletteHex: ['#F5C757', '#5F6B3A', '#5E788E', '#53311C'],
    lightingFormula: 'Warm golden forest sunlight piercing mist with softly glowing miniature practical props',
    mediumAndLens: 'Tilt-shift macro lens, visible wool needle-felt fibers, stop-motion tactile depth',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'turbo8',
    recommendedLookId: 'Kodak Gold 200',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 0.0,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Keep miniature scale cues and matte tactile wool fibers consistent'
  },
  {
    skillKey: 'surreal',
    nameZh: '超现实梦境',
    nameEn: 'Surreal Dreamscape',
    paletteHex: ['#DDE3EC', '#7E93AB', '#C6BDB4', '#2A313D'],
    lightingFormula: 'Cool moonlight shafts through tall colonnade mist with drifting petals and mirror-water floor bounce',
    mediumAndLens: 'Epic wide-angle perspective, serene symmetrical reflection, ethereal sheer fabric',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'fasth3_pika045_10step',
    recommendedLookId: 'Nordic Frost',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 1.0,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Calm atmospheric volume with crisp architectural geometry'
  },
  {
    skillKey: 'handdrawn_live_hybrid',
    nameZh: '2D 手绘×实拍',
    nameEn: 'Hand-Drawn × Live Hybrid',
    paletteHex: ['#FFF2D6', '#FF8A3D', '#5A4636', '#4B6274'],
    lightingFormula: 'Natural window daylight accented by warm bounce from glowing chalk doodles onto fingertips and desk',
    mediumAndLens: 'Live-action camera seamlessly morphing with frame-boiling glowing crayon/chalk strokes',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'turbo8',
    recommendedLookId: 'Pastel',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 0.5,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Continuous transformation without harsh mask occlusion cuts'
  },
  {
    skillKey: 'papercraft_stop_motion',
    nameZh: '4 层纸艺定格',
    nameEn: '4-Layer Papercraft',
    paletteHex: ['#F3ECE1', '#D9A441', '#3D7A74', '#2C241E'],
    lightingFormula: 'Overhead side-angled warm tungsten desk lamp (3:1) casting real tactile contact shadows across paper planes',
    mediumAndLens: '4 explicit depth planes: foreground cutout, mid puppet, folded mountain, sky backdrop at 12fps stop-motion feel',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'turbo8',
    recommendedLookId: 'Vintage 70s',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 1.0,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Emphasize crisp cut-paper edges and subtle cotton paper grain'
  },
  {
    skillKey: 'pixar_3d_elastic',
    nameZh: '皮克斯 3D 弹性',
    nameEn: '3D Elastic Musical',
    paletteHex: ['#F29B7E', '#F4B950', '#3B5B8C', '#1E2233'],
    lightingFormula: 'Clean three-point global illumination with warm ear/cheek subsurface scattering',
    mediumAndLens: 'Expressive stylized 3D silhouette, grouped hair clumps, squash-and-stretch 4-beat acting arcs',
    defaultRoute: 'turbo8',
    lipSyncRoute: 'turbo8',
    recommendedLookId: 'Velvia 50',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 0.0,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Use clean neutral-gray hero turnaround card without baked text'
  },
  {
    skillKey: 'paper_collage_l2va',
    nameZh: '半调纸拼贴倒推',
    nameEn: 'Halftone Collage L2VA',
    paletteHex: ['#1F3B34', '#D8A334', '#C45B3E', '#F3EAD8'],
    lightingFormula: '5400K copy-stand softbox lighting casting 3mm physical layered paper shadows',
    mediumAndLens: 'Matte cardstock base, halftone monochrome cutouts, hand-torn accent trim assembled via reverse L2VA',
    defaultRoute: 'l2va_turbo8',
    lipSyncRoute: 'l2va_turbo8',
    recommendedLookId: 'Kodak 2383',
    skipRelayVsrOnCloseup: false,
    filmGrainStrength: 1.5,
    sunlitDefault: true,
    staticFrameSkeletonHint: 'Treat reference image strictly as the landing LAST frame for L2VA assembly'
  }
]

export const MV_GENRE_MAPPINGS: ReadonlyArray<MvGenreMapping> = [
  { genreKey: 'coastal_pop', nameZh: '阳光海滨清新流行', nameEn: 'Coastal Acoustic Pop', keywords: ['coastal', 'sea', 'morning', 'acoustic pop', 'breeze', '海盐', '海边', '晨光', '清新'], bpmRange: [95, 118], skillKey: 'lofi_vlog', trackMix: 'narrative_perf', shotDurRangeSec: [1.8, 4.2], defaultRoute: 'turbo4', recommendedCaptionStyle: 'karaoke' },
  { genreKey: 'live_rock', nameZh: '现场摇滚 / Livehouse', nameEn: 'Live Rock', keywords: ['rock', 'livehouse', 'drums', 'electric guitar', '摇滚', '现场', '乐队'], bpmRange: [120, 145], skillKey: 'bw_high_contrast', trackMix: 'live_band', shotDurRangeSec: [1.6, 3.8], defaultRoute: 'turbo4', recommendedCaptionStyle: 'cinema' },
  { genreKey: 'citypop', nameZh: 'City Pop / 复古电子', nameEn: 'City Pop / Synthwave', keywords: ['city pop', 'synth', 'slap bass', 'retro', 'vaporwave', '蒸汽波', '复古'], bpmRange: [105, 122], skillKey: 'citypop_social', trackMix: 'narrative_perf', shotDurRangeSec: [2.0, 4.2], defaultRoute: 'turbo4', recommendedCaptionStyle: 'karaoke' },
  { genreKey: 'cold_wave', nameZh: '冷潮 / 后朋克 / Techno', nameEn: 'Cold Wave / Techno', keywords: ['cold wave', 'post-punk', 'techno', 'darkwave', '后朋克', '电子'], bpmRange: [125, 140], skillKey: 'bw_high_contrast', trackMix: 'live_band', shotDurRangeSec: [1.4, 3.2], defaultRoute: 'pih3_1_5_4step', recommendedCaptionStyle: 'cinema' },
  { genreKey: 'hiphop', nameZh: 'Hip-Hop / Trap 说唱', nameEn: 'Hip-Hop / Trap', keywords: ['hip-hop', 'hiphop', 'trap', '808', 'rap', '说唱'], bpmRange: [85, 150], skillKey: 'bw_high_contrast', trackMix: 'live_band', shotDurRangeSec: [1.5, 3.4], defaultRoute: 'turbo4', recommendedCaptionStyle: 'karaoke' },
  { genreKey: 'alt_rnb', nameZh: '另类 R&B / 情绪抒情', nameEn: 'Alternative R&B / Ballad', keywords: ['r&b', 'rnb', 'emo', 'ballad', 'falsetto', '抒情', '暗夜', '蓝调'], bpmRange: [72, 95], skillKey: 'nocturnal_emotional', trackMix: 'cinema_story', shotDurRangeSec: [3.2, 5.8], defaultRoute: 'turbo8', recommendedCaptionStyle: 'cinema' },
  { genreKey: 'latin_pop', nameZh: '拉丁流行 / Reggaeton', nameEn: 'Latin Pop / Reggaeton', keywords: ['latin', 'reggaeton', 'dembow', 'brass', '拉丁', '热带'], bpmRange: [92, 108], skillKey: 'latin_sunset', trackMix: 'narrative_perf', shotDurRangeSec: [1.8, 4.0], defaultRoute: 'turbo4', recommendedCaptionStyle: 'karaoke' },
  { genreKey: 'bedroom_pop', nameZh: 'Bedroom Pop / Lo-fi', nameEn: 'Bedroom Pop / Lo-fi', keywords: ['bedroom pop', 'lo-fi', 'lofi', 'tape', 'diary', '日记', '胶片'], bpmRange: [75, 95], skillKey: 'lofi_vlog', trackMix: 'cinema_story', shotDurRangeSec: [2.8, 5.2], defaultRoute: 'turbo8', recommendedCaptionStyle: 'handwritten' },
  { genreKey: 'saloon_duel', nameZh: '西部 Trap / 蓝调摇滚', nameEn: 'Outlaw Country / Blues', keywords: ['western', 'slide guitar', 'blues rock', '西部', '旷野'], bpmRange: [88, 112], skillKey: 'art_deco_jazz', trackMix: 'cinema_story', shotDurRangeSec: [2.4, 4.6], defaultRoute: 'turbo4', recommendedCaptionStyle: 'cinema' },
  { genreKey: 'guofeng_ost', nameZh: '国风 / 仙侠 OST', nameEn: 'Guofeng / OST', keywords: ['guofeng', 'guzheng', 'erhu', 'xianxia', '国风', '古风', '仙侠', '古筝'], bpmRange: [68, 92], skillKey: 'guofeng', trackMix: 'cinema_story', shotDurRangeSec: [3.5, 6.2], defaultRoute: 'turbo8', recommendedCaptionStyle: 'handwritten' },
  { genreKey: 'pastoral_folk', nameZh: '田园民谣 / 治愈纯乐', nameEn: 'Pastoral Folk', keywords: ['folk', 'fingerpicked', 'pastoral', '民谣', '田园', '治愈'], bpmRange: [80, 105], skillKey: 'jp_anime', trackMix: 'cinema_story', shotDurRangeSec: [2.6, 5.0], defaultRoute: 'turbo4', recommendedCaptionStyle: 'handwritten' },
  { genreKey: 'kpop_idol', nameZh: 'K-Pop / 偶像舞曲', nameEn: 'K-Pop / Dance', keywords: ['k-pop', 'kpop', 'idol', 'synth bass', 'dance', '女团', '舞曲', '打歌'], bpmRange: [118, 132], skillKey: 'citypop_social', trackMix: 'vertical_viral', shotDurRangeSec: [1.4, 2.8], defaultRoute: 'pih3_1_5_4step', recommendedCaptionStyle: 'karaoke' },
  { genreKey: 'country_road', nameZh: '旷野乡村 / 根源摇滚', nameEn: 'Country / Heartland', keywords: ['country', 'pedal steel', 'road', '乡村', '公路'], bpmRange: [95, 118], skillKey: 'lofi_vlog', trackMix: 'narrative_perf', shotDurRangeSec: [2.6, 5.0], defaultRoute: 'turbo4', recommendedCaptionStyle: 'cinema' },
  { genreKey: 'jazz_lounge', nameZh: '爵士 / 氛围酒廊', nameEn: 'Jazz Lounge', keywords: ['jazz', 'sax', 'saxophone', 'lounge', 'brushed', '爵士', '萨克斯'], bpmRange: [65, 110], skillKey: 'art_deco_jazz', trackMix: 'cinema_story', shotDurRangeSec: [3.4, 6.0], defaultRoute: 'turbo8', recommendedCaptionStyle: 'cinema' },
  { genreKey: 'whimsical_indie', nameZh: '奇幻手绘独立流行', nameEn: 'Whimsical Indie Pop', keywords: ['whimsical', 'toy piano', 'doodle', 'handdrawn', '手绘', '奇幻'], bpmRange: [95, 118], skillKey: 'handdrawn_live_hybrid', trackMix: 'narrative_perf', shotDurRangeSec: [2.4, 4.8], defaultRoute: 'turbo8', recommendedCaptionStyle: 'handwritten' },
  { genreKey: 'chamber_folk', nameZh: '童趣纸艺民谣', nameEn: 'Chamber Paper Folk', keywords: ['music box', 'celesta', 'chamber folk', 'papercraft', '纸艺', '童趣'], bpmRange: [80, 108], skillKey: 'papercraft_stop_motion', trackMix: 'cinema_story', shotDurRangeSec: [2.8, 5.0], defaultRoute: 'turbo8', recommendedCaptionStyle: 'handwritten' },
  { genreKey: 'animated_musical', nameZh: '动画音乐剧 / 放克', nameEn: 'Animated Musical Funk', keywords: ['musical', 'funk', '3d', 'pixar', 'animation', '音乐剧', '放克', '动画'], bpmRange: [110, 136], skillKey: 'pixar_3d_elastic', trackMix: 'narrative_perf', shotDurRangeSec: [1.8, 4.0], defaultRoute: 'turbo8', recommendedCaptionStyle: 'karaoke' }
]

export const MV_TRACK_MIX_SPECS: ReadonlyArray<MvTrackMixSpec> = [
  { id: 'narrative_perf', nameZh: '叙事 + 演奏融合', nameEn: 'Story + Performance', ratioLabel: '60:30:10', storyPct: 60, concertPct: 30, brollFoleyPct: 10, defaultAslSec: 2.8 },
  { id: 'cinema_story', nameZh: '纯剧情电影感', nameEn: 'Cinema Story', ratioLabel: '80:5:15', storyPct: 80, concertPct: 5, brollFoleyPct: 15, defaultAslSec: 3.6 },
  { id: 'live_band', nameZh: '现场乐队驱动', nameEn: 'Live Band Driven', ratioLabel: '20:70:10', storyPct: 20, concertPct: 70, brollFoleyPct: 10, defaultAslSec: 2.2 },
  { id: 'vertical_viral', nameZh: '竖屏爆款快切', nameEn: 'Vertical Viral Cuts', ratioLabel: '85:15:0', storyPct: 85, concertPct: 15, brollFoleyPct: 0, defaultAslSec: 1.8 }
]

export const MV_ASSET_CARD_RULES: ReadonlyArray<MvAssetCardRule> = [
  { mode: 'A', nameZh: '角色锁脸设定卡', nameEn: 'Character Turnaround Card', aspectHint: '3:4 Hero / 2:3 2x2', isolationRule: 'Empty relaxed hands, zero complex instruments/props, <= 3 recurring cast, prescale <= 1024px for Ref2VA' },
  { mode: 'B', nameZh: '纯净场景空镜卡', nameEn: 'Clean Plate Card', aspectHint: '16:9 / 9:16', isolationRule: 'Strictly empty architectural or natural scene, zero people, zero garbled text or signage' },
  { mode: 'C', nameZh: '叙事道具与载具卡', nameEn: 'Prop / Vehicle Card', aspectHint: '1:1 / 16:9', isolationRule: 'Neutral gray studio backdrop, orthogonal or 3/4 view with subtle realistic wear and tear' },
  { mode: 'D', nameZh: '空间图形文字包装卡', nameEn: 'Typography Style Card', aspectHint: '16:9 / 9:16', isolationRule: 'Typography/color/motion reference only, zero faces or real scenes; never occlude eyes or singing mouth' }
]

export const MV_GATE01_ROUTE_SPECS: ReadonlyArray<MvRouteTierSpec> = [
  { id: 'turbo4', labelZh: '快切与 FL2VA 对嘴主力', labelEn: 'Fast-cut / FL2VA 4-step', checkpointRole: 'minimax_h3_fl2va', loraSpec: 'turbo_4step:1.0', steps: 4, sampler: 'euler', bestFor: 'Fast story cuts (<=4.5s), 2D anime, last-frame continuation & FL2VA lip-sync', restriction: 'Upgrade portraits >4.5s or dark micro-expressions to turbo8' },
  { id: 'pih3_1_5_4step', labelZh: '新版 1.5 首尾帧极速', labelEn: 'pi-H3 1.5 4-step', checkpointRole: 'minimax_h3_fl2va', loraSpec: 'pi_h3_1_5:1.0', steps: 4, sampler: 'euler', bestFor: 'Anchored I2VA/FL2VA close-ups and crisp hard-cut multi-beat sequences', restriction: 'Requires first/last frame anchor and detailed H3 schema prompt; never use legacy pi-H3 1.0 on final shots' },
  { id: 'turbo8', labelZh: '特写慢推与材质精修', labelEn: 'Hero Close-up 8-step', checkpointRole: 'minimax_h3_fl2va', loraSpec: 'turbo_8step:1.0', steps: 8, sampler: 'res_multistep', bestFor: 'Hero close-ups, >4.5s slow push-ins, moody low-key lighting, stop-motion & 3D elastic arcs', restriction: 'Reserve for hero/narrative focus shots' },
  { id: 'fasth3_omniref_8step', labelZh: '舞台与多卡均衡档', labelEn: 'FastH3 OmniRef 8-step', checkpointRole: 'fasth3_omniref_8step', steps: 8, sampler: 'euler', bestFor: 'Half-body stage movement (+26.5% motion) & 2-3 card composite shots', restriction: 'Prescale reference images to <=1024px long edge' },
  { id: 'fasth3_pika045_10step', labelZh: '严苛唇齿近景精修档', labelEn: 'FastH3 + Flex Ref2VA 10-step', checkpointRole: 'fasth3_omniref_8step', loraSpec: 'pika_h3_flex_ref2va_v1_bf16:0.45', steps: 10, sampler: 'euler', bestFor: 'Strict frontal lip-sync close-ups and studio vocal performance', restriction: 'Never attach Flex 0.45 LoRA to non-distilled base checkpoints' },
  { id: 'ref2v_turbo4', labelZh: '单卡中远景大动作极速', labelEn: 'Ref2VA Turbo 4-step', checkpointRole: 'minimax_h3_ref2va', loraSpec: 'ref2v_turbo4:1.0', steps: 4, sampler: 'euler', bestFor: 'Wide/medium high-energy entrances, running, stage turns', restriction: 'Prefer fasth3_pika045_10step for tight lip-sync close-ups' },
  { id: 'l2va_turbo8', labelZh: '单尾帧倒推组装档', labelEn: 'L2VA Reverse 8-step', checkpointRole: 'minimax_h3_fl2va', loraSpec: 'turbo_8step:1.0', steps: 8, sampler: 'res_multistep', bestFor: 'Paper collage assembly and landing-frame reveal transitions', restriction: 'Anchor reference image strictly as LAST frame' }
]

export const MV_NATURAL_BRIDGE_LOCKS: ReadonlyArray<{ id: string; nameZh: string; rule: string }> = [
  { id: 'vocal_sync_lock', nameZh: '人声口型锁', rule: 'Cut on breaths or strong beats; avoid cutting mid-vowel unless stitched or marked <scenetrans>.' },
  { id: 'beat_grid_lock', nameZh: '音乐拍点锁', rule: 'Bind entire MV to one master WAV and snap cuts to 1/4 or 1/8 beat grid via SongRefResolver.' },
  { id: 'optical_contrast_lock', nameZh: '光学统一与跨场反差锁', rule: 'Keep optical texture unified across film while intentionally shifting palette/temperature across song sections.' },
  { id: 'spatial_stitch_lock', nameZh: '空间与末帧续首帧锁', rule: 'Extract last valid non-black frame for same-room continuations; hard-cut across distinct locations.' },
  { id: 'typo_motion_lock', nameZh: '空间字卡动态锁', rule: 'Exit prior typography on sub-drop and slam next cue on downbeat without covering eyes or mouth.' }
]

export const MV_VERTICAL_SAFE_ZONE = {
  topTitleReservePct: 12,
  bottomCaptionReservePct: 18,
  subjectYMinPct: 20,
  subjectYMaxPct: 78
} as const

export function getMvStylePreset(skillKey?: string): MvStyleMotherPreset {
  const key = (skillKey || '').trim().toLowerCase()
  return MV_STYLE_MOTHER_PRESETS.find((p) => p.skillKey === key) ?? MV_STYLE_MOTHER_PRESETS[5] // lofi_vlog sunlit default
}

export function getMvGenreMapping(genreKey?: string): MvGenreMapping | undefined {
  const key = (genreKey || '').trim().toLowerCase()
  return MV_GENRE_MAPPINGS.find((g) => g.genreKey === key)
}

export function matchMvGenreByHint(hint?: string, bpm?: number): MvGenreMapping {
  const low = (hint || '').trim().toLowerCase()
  if (low) {
    for (const g of MV_GENRE_MAPPINGS) {
      if (g.genreKey === low || g.nameEn.toLowerCase() === low || g.nameZh === hint?.trim()) return g
    }
    let best: MvGenreMapping | undefined
    let bestScore = 0
    for (const g of MV_GENRE_MAPPINGS) {
      let score = 0
      for (const kw of g.keywords) {
        const kwLow = kw.toLowerCase()
        if (low.includes(kwLow)) {
          score += kwLow.length
        }
      }
      if (score > 0 && typeof bpm === 'number' && Number.isFinite(bpm) && bpm >= g.bpmRange[0] && bpm <= g.bpmRange[1]) {
        score += 0.5
      }
      if (score > bestScore) {
        bestScore = score
        best = g
      }
    }
    if (best) return best
  }
  if (typeof bpm === 'number' && Number.isFinite(bpm)) {
    const byBpm = MV_GENRE_MAPPINGS.find((g) => bpm >= g.bpmRange[0] && bpm <= g.bpmRange[1])
    if (byBpm) return byBpm
  }
  return MV_GENRE_MAPPINGS[0] // coastal_pop sunlit default
}

export function getMvTrackMix(id?: string): MvTrackMixSpec {
  return MV_TRACK_MIX_SPECS.find((m) => m.id === id) ?? MV_TRACK_MIX_SPECS[0]
}

export function selectMvRenderRoute(opts: {
  skillKey?: string
  lipSync: boolean
  durationSec: number
  shotScale?: string
  sceneMode?: 'story' | 'concert' | 'broll' | 'l2va'
  renderTier?: 'fast' | 'balanced' | 'cinema_1344' | 'hero_1088'
}): MvH3RouteTier {
  const preset = getMvStylePreset(opts.skillKey)
  if (opts.sceneMode === 'l2va' || preset.skillKey === 'paper_collage_l2va') return 'l2va_turbo8'
  if (opts.lipSync) {
    const tight = opts.shotScale === 'MCU' || opts.shotScale === 'CU' || opts.shotScale === 'ECU'
    if (opts.renderTier === 'hero_1088' || opts.renderTier === 'cinema_1344' || tight) {
      return preset.lipSyncRoute
    }
    return preset.defaultRoute === 'turbo4' ? 'fasth3_omniref_8step' : preset.lipSyncRoute
  }
  if (opts.durationSec > 4.5 || opts.renderTier === 'hero_1088') return 'turbo8'
  if (opts.renderTier === 'fast') return 'turbo4'
  return preset.defaultRoute
}

export function resolveMvRenderDimensions(
  aspectRatio: '16:9' | '9:16',
  renderTier: 'fast' | 'balanced' | 'cinema_1344' | 'hero_1088' = 'cinema_1344',
  isHeroCloseup = false
): { width: number; height: number; keyframeWidth: number; keyframeHeight: number } {
  if (aspectRatio === '9:16') {
    if (renderTier === 'fast') return { width: 544, height: 960, keyframeWidth: 768, keyframeHeight: 1344 }
    if (renderTier === 'hero_1088' && isHeroCloseup) return { width: 1088, height: 1920, keyframeWidth: 1536, keyframeHeight: 2688 }
    return { width: 768, height: 1344, keyframeWidth: 1536, keyframeHeight: 2688 }
  }
  if (renderTier === 'fast') return { width: 960, height: 544, keyframeWidth: 1280, keyframeHeight: 720 }
  if (renderTier === 'balanced') return { width: 1280, height: 720, keyframeWidth: 1344, keyframeHeight: 768 }
  if (renderTier === 'hero_1088' && isHeroCloseup) return { width: 1920, height: 1088, keyframeWidth: 1920, keyframeHeight: 1088 }
  return { width: 1344, height: 768, keyframeWidth: 1344, keyframeHeight: 768 }
}

/** 可选加载用户外部自定义母版 JSON（零硬编码本机路径；仅在纯 Node 环境存在 DIRECTCUT_MV_SKILLS_DIR 时读取） */
export function mergeExternalMvSkills(
  customPresets: Partial<MvStyleMotherPreset>[]
): MvStyleMotherPreset[] {
  const merged = new Map<string, MvStyleMotherPreset>()
  for (const p of MV_STYLE_MOTHER_PRESETS) merged.set(p.skillKey, p)
  for (const c of customPresets) {
    if (!c || typeof c.skillKey !== 'string' || !c.skillKey.trim()) continue
    const key = c.skillKey.trim().toLowerCase()
    const base = merged.get(key) ?? MV_STYLE_MOTHER_PRESETS[5]
    merged.set(key, {
      ...base,
      ...c,
      skillKey: key,
      paletteHex:
        Array.isArray(c.paletteHex) && c.paletteHex.length === 4
          ? (c.paletteHex as [string, string, string, string])
          : base.paletteHex
    })
  }
  return Array.from(merged.values())
}
