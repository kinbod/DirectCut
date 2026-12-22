// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut — 100% 开源可商用（SIL OFL 1.1）中文字体目录与字体下载管理契约。
 *
 * 设计红线：
 * 1. 安装包零捆绑字体文件，全部通过 HTTP Range 断点续传按需下载至用户目录；
 * 2. 全部内置条目均经实测 HTTP 200 OK + SIL OFL 1.1 开源可商用协议核验；
 * 3. 严格锁定 SC（简体中文）字形，并主动探测系统内可能混入的 JP（日文版）思源字体发出预警。
 */

import type { DownloadQueueState, DownloadTask } from './telaEngineTypes'

export type FontMirrorMode = 'official' | 'gh-proxy' | 'custom'

export type FontCategory = 'variable_sc' | 'static_sans_sc' | 'static_serif_sc' | 'display_ofl'

export type FontPackId = 'core_vf' | 'static_8_otf' | 'display_pack'

export interface FontCatalogSpec {
  id: string
  /** 显示名称（中文） */
  nameZh: string
  /** 显示名称（英文） */
  nameEn: string
  /** DirectWrite / CSS 逻辑字体家族名（严格锁定 SC） */
  family: string
  /** 精确字重数值（100..900）或可变字体默认预览字重 */
  weight: number
  /** 字重范围文本，例如 "100–900" 或 "500 Medium" */
  weightLabel: string
  /** 是否为可变全字重字体 */
  variable: boolean
  category: FontCategory
  filename: string
  /** 官方开源直链（SIL OFL 1.1，已实测 HTTP 200 + Accept-Ranges: bytes） */
  url: string
  approxBytes: number
  license: 'SIL OFL 1.1'
  licenseUrl: string
  recommended?: boolean
  previewText: string
  usageHintZh: string
  usageHintEn: string
  /** 用于识别系统已安装的同名文件或族关键词（小写匹配） */
  systemMatchKeys: string[]
}

export interface FontPackSpec {
  id: FontPackId
  nameZh: string
  nameEn: string
  descriptionZh: string
  descriptionEn: string
  fontIds: string[]
}

export interface InstalledFontRecord {
  id: string
  filename: string
  family: string
  weight: number
  managedPath: string
  systemUserPath?: string
  registryValueName?: string
  bytes: number
  sha256: string
  license: string
  installedAt: string
}

export interface FontDownloadProgress {
  fontId: string
  taskId: string
  state: DownloadTask['state']
  progress: number
  downloadedBytes: number
  totalBytes: number
  speedBytesPerSec: number
  etaSeconds?: number
  error?: string
}

export interface FontListItem extends FontCatalogSpec {
  installed: boolean
  managedInstalled: boolean
  systemInstalled: boolean
  localPath?: string
  bytesOnDisk?: number
  sha256?: string
  installedAt?: string
  downloading?: FontDownloadProgress
}

export interface JpConflictWarning {
  filename: string
  path: string
  reasonZh: string
  reasonEn: string
}

export interface FontManagerSnapshot {
  fontsDir: string
  userSystemFontsDir: string
  registryPath: string
  mirror: FontMirrorMode
  customBaseUrl?: string
  items: FontListItem[]
  packs: FontPackSpec[]
  queue: DownloadQueueState
  systemOflCount: number
  managedInstalledCount: number
  jpConflictWarnings: JpConflictWarning[]
}

export const BUILTIN_FONT_PACKS: FontPackSpec[] = [
  {
    id: 'core_vf',
    nameZh: '思源可变 2 件套（推荐）',
    nameEn: 'Source Han VF Pair (Recommended)',
    descriptionZh: '思源黑体 SC + 思源宋体 SC 可变字体（2 枚覆盖 100–900 全字重，约 43 MB）。',
    descriptionEn: 'Noto Sans SC + Noto Serif SC variable fonts covering weights 100–900 (~43 MB).',
    fontIds: ['noto-sans-sc-vf', 'noto-serif-sc-vf']
  },
  {
    id: 'static_8_otf',
    nameZh: '思源静态 8 字重 OTF 包',
    nameEn: 'Source Han Static 8 OTF Pack',
    descriptionZh: '黑体 R/M/B/Black + 宋体 M/SB/B/Black，兼容旧版剪辑软件与命令行脚本（约 167 MB）。',
    descriptionEn: 'Static OTF weights for maximum compatibility across editors and scripts (~167 MB).',
    fontIds: [
      'noto-sans-sc-regular',
      'noto-sans-sc-medium',
      'noto-sans-sc-bold',
      'noto-sans-sc-black',
      'noto-serif-sc-medium',
      'noto-serif-sc-semibold',
      'noto-serif-sc-bold',
      'noto-serif-sc-black'
    ]
  },
  {
    id: 'display_pack',
    nameZh: '人文楷体与花字扩展包',
    nameEn: 'WenKai & Display OFL Pack',
    descriptionZh: '霞鹜文楷（常规/中等）+ 站酷快乐体 + 站酷小薇体 + 马善政毛笔楷书（约 65 MB）。',
    descriptionEn: 'LXGW WenKai, ZCOOL KuaiLe/XiaoWei, and Ma Shan Zheng brush script (~65 MB).',
    fontIds: [
      'lxgw-wenkai-regular',
      'lxgw-wenkai-medium',
      'zcool-kuaile',
      'zcool-xiaowei',
      'ma-shan-zheng'
    ]
  }
]

/**
 * 全部 15 枚内置开源可商用（SIL OFL 1.1）中文字体目录。
 * 所有 URL 均经 2026-12-22 实测 HTTP 200 OK 且支持 Accept-Ranges: bytes 断点续传。
 */
export const BUILTIN_FONT_CATALOG: FontCatalogSpec[] = [
  {
    id: 'noto-sans-sc-vf',
    nameZh: '思源黑体 SC（可变全字重）',
    nameEn: 'Noto Sans SC (Variable)',
    family: 'Noto Sans SC',
    weight: 500,
    weightLabel: '100–900 VF',
    variable: true,
    category: 'variable_sc',
    filename: 'NotoSansSC-VF.ttf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/Variable/TTF/Subset/NotoSansSC-VF.ttf',
    approxBytes: 17_773_132,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    recommended: true,
    previewText: '思源黑体 SC · 现代口播与科技讲解 1234',
    usageHintZh: '1 枚通吃 Regular/Medium/Bold/Heavy，现代口播、短剧与数码评测首选',
    usageHintEn: 'Single variable font covering Regular/Medium/Bold/Heavy for modern & tech videos',
    systemMatchKeys: ['notosanssc-vf', 'noto sans sc']
  },
  {
    id: 'noto-serif-sc-vf',
    nameZh: '思源宋体 SC（可变全字重）',
    nameEn: 'Noto Serif SC (Variable)',
    family: 'Noto Serif SC',
    weight: 500,
    weightLabel: '200–900 VF',
    variable: true,
    category: 'variable_sc',
    filename: 'NotoSerifSC-VF.ttf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Serif/Variable/TTF/Subset/NotoSerifSC-VF.ttf',
    approxBytes: 25_125_232,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    recommended: true,
    previewText: '栀子风来时 · 思源宋体 SC 电影字幕',
    usageHintZh: '1 枚通吃 ExtraLight/Medium/SemiBold/Bold/Heavy，MV、古风与纪录片首选',
    usageHintEn: 'Single variable font covering ExtraLight–Heavy for MVs, historical & cinema titles',
    systemMatchKeys: ['notoserifsc-vf', 'noto serif sc']
  },
  {
    id: 'noto-sans-sc-regular',
    nameZh: '思源黑体 SC Regular',
    nameEn: 'Noto Sans CJK SC Regular',
    family: 'Noto Sans CJK SC',
    weight: 400,
    weightLabel: '400 Regular',
    variable: false,
    category: 'static_sans_sc',
    filename: 'NotoSansCJKsc-Regular.otf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf',
    approxBytes: 16_437_364,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    previewText: '00:12:04 · 角标时间轴与数据出处',
    usageHintZh: '副标题、角标、时间轴与参数表常规字重',
    usageHintEn: 'Corner labels, timelines, subtitles and metadata',
    systemMatchKeys: ['notosanscjksc-regular']
  },
  {
    id: 'noto-sans-sc-medium',
    nameZh: '思源黑体 SC Medium',
    nameEn: 'Noto Sans CJK SC Medium',
    family: 'Noto Sans CJK SC',
    weight: 500,
    weightLabel: '500 Medium',
    variable: false,
    category: 'static_sans_sc',
    filename: 'NotoSansCJKsc-Medium.otf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Medium.otf',
    approxBytes: 16_523_632,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    previewText: '横屏口播对白字幕与数码评测正文',
    usageHintZh: '横屏 16:9 常规对白、科普与科技讲解主力字重',
    usageHintEn: 'Primary weight for 16:9 talking-head and tech explainer captions',
    systemMatchKeys: ['notosanscjksc-medium']
  },
  {
    id: 'noto-sans-sc-bold',
    nameZh: '思源黑体 SC Bold',
    nameEn: 'Noto Sans CJK SC Bold',
    family: 'Noto Sans CJK SC',
    weight: 700,
    weightLabel: '700 Bold',
    variable: false,
    category: 'static_sans_sc',
    filename: 'NotoSansCJKsc-Bold.otf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Bold.otf',
    approxBytes: 17_002_248,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    previewText: '竖屏高对比对白 · 章节标题 2026',
    usageHintZh: '竖屏 9:16 短剧对白与科技章节小标抗平台二压',
    usageHintEn: 'Crisp high-legibility weight for 9:16 vertical dialogue & chapter headings',
    systemMatchKeys: ['notosanscjksc-bold']
  },
  {
    id: 'noto-sans-sc-black',
    nameZh: '思源黑体 SC Heavy / Black',
    nameEn: 'Noto Sans CJK SC Black',
    family: 'Noto Sans CJK SC',
    weight: 900,
    weightLabel: '900 Black',
    variable: false,
    category: 'static_sans_sc',
    filename: 'NotoSansCJKsc-Black.otf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Black.otf',
    approxBytes: 17_797_908,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    previewText: '封面与片头特粗主标题',
    usageHintZh: '抖音/B站封面主标与现代片头视觉冲击大字',
    usageHintEn: 'High-impact display weight for covers and opening title cards',
    systemMatchKeys: ['notosanscjksc-black']
  },
  {
    id: 'noto-serif-sc-medium',
    nameZh: '思源宋体 SC Medium',
    nameEn: 'Noto Serif CJK SC Medium',
    family: 'Noto Serif CJK SC',
    weight: 500,
    weightLabel: '500 Medium',
    variable: false,
    category: 'static_serif_sc',
    filename: 'NotoSerifCJKsc-Medium.otf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Serif/OTF/SimplifiedChinese/NotoSerifCJKsc-Medium.otf',
    approxBytes: 24_805_308,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    previewText: '我在盛夏晚风写下你名字',
    usageHintZh: '横竖屏 MV 歌词字幕黄金字重（0px 描边 + 弥散阴影）',
    usageHintEn: 'Ideal weight for poetic MV lyrics with 0px stroke and soft shadow',
    systemMatchKeys: ['notoserifcjksc-medium']
  },
  {
    id: 'noto-serif-sc-semibold',
    nameZh: '思源宋体 SC SemiBold',
    nameEn: 'Noto Serif CJK SC SemiBold',
    family: 'Noto Serif CJK SC',
    weight: 600,
    weightLabel: '600 SemiBold',
    variable: false,
    category: 'static_serif_sc',
    filename: 'NotoSerifCJKsc-SemiBold.otf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Serif/OTF/SimplifiedChinese/NotoSerifCJKsc-SemiBold.otf',
    approxBytes: 24_700_256,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    previewText: '古风叙事与历史人文旁白',
    usageHintZh: '古装短剧、历史解说与情感旁白主力（避开太细横画发糊）',
    usageHintEn: 'Historical narration & classical drama subtitles without hairline blurring',
    systemMatchKeys: ['notoserifcjksc-semibold']
  },
  {
    id: 'noto-serif-sc-bold',
    nameZh: '思源宋体 SC Bold',
    nameEn: 'Noto Serif CJK SC Bold',
    family: 'Noto Serif CJK SC',
    weight: 700,
    weightLabel: '700 Bold',
    variable: false,
    category: 'static_serif_sc',
    filename: 'NotoSerifCJKsc-Bold.otf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Serif/OTF/SimplifiedChinese/NotoSerifCJKsc-Bold.otf',
    approxBytes: 25_521_460,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    previewText: '橘色夕阳把影子拉成诗',
    usageHintZh: '文艺/电影感剧名片头、MV 歌名与金句居中大字',
    usageHintEn: 'Cinematic MV song titles, documentary cards and pull quotes',
    systemMatchKeys: ['notoserifcjksc-bold']
  },
  {
    id: 'noto-serif-sc-black',
    nameZh: '思源宋体 SC Heavy / Black',
    nameEn: 'Noto Serif CJK SC Black',
    family: 'Noto Serif CJK SC',
    weight: 900,
    weightLabel: '900 Black',
    variable: false,
    category: 'static_serif_sc',
    filename: 'NotoSerifCJKsc-Black.otf',
    url: 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Serif/OTF/SimplifiedChinese/NotoSerifCJKsc-Black.otf',
    approxBytes: 24_063_000,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/notofonts/noto-cjk/blob/main/LICENSE',
    previewText: '山河岁月 · 纪录片大标题',
    usageHintZh: '历史大片章节主标、宽字距转场黑屏大字',
    usageHintEn: 'Heavy serif hero title for historical & documentary films',
    systemMatchKeys: ['notoserifcjksc-black']
  },
  {
    id: 'lxgw-wenkai-regular',
    nameZh: '霞鹜文楷 Regular',
    nameEn: 'LXGW WenKai Regular',
    family: 'LXGW WenKai',
    weight: 400,
    weightLabel: '400 Regular',
    variable: false,
    category: 'display_ofl',
    filename: 'LXGWWenKai-Regular.ttf',
    url: 'https://raw.githubusercontent.com/lxgw/LxgwWenKai/main/fonts/TTF/LXGWWenKai-Regular.ttf',
    approxBytes: 25_928_940,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/lxgw/LxgwWenKai/blob/main/LICENSE',
    previewText: '慢镜头手写日记与读书 Vlog',
    usageHintZh: '温润人文楷书，适合读书分享、情感日记与治愈慢视频',
    usageHintEn: 'Warm humanist Kai script for literary vlogs and gentle essays',
    systemMatchKeys: ['lxgwwenkai-regular', 'lxgw wenkai']
  },
  {
    id: 'lxgw-wenkai-medium',
    nameZh: '霞鹜文楷 Medium',
    nameEn: 'LXGW WenKai Medium',
    family: 'LXGW WenKai',
    weight: 500,
    weightLabel: '500 Medium',
    variable: false,
    category: 'display_ofl',
    filename: 'LXGWWenKai-Medium.ttf',
    url: 'https://raw.githubusercontent.com/lxgw/LxgwWenKai/main/fonts/TTF/LXGWWenKai-Medium.ttf',
    approxBytes: 25_800_076,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/lxgw/LxgwWenKai/blob/main/LICENSE',
    previewText: '国风竖屏歌词 · 清晰温润耐压',
    usageHintZh: '中粗手写楷书，竖屏小字抗压缩效果优于常规体',
    usageHintEn: 'Medium Kai weight staying legible on mobile vertical screens',
    systemMatchKeys: ['lxgwwenkai-medium']
  },
  {
    id: 'zcool-kuaile',
    nameZh: '站酷快乐体',
    nameEn: 'ZCOOL KuaiLe',
    family: 'ZCOOL KuaiLe',
    weight: 400,
    weightLabel: '400 Display',
    variable: false,
    category: 'display_ofl',
    filename: 'ZCOOLKuaiLe-Regular.ttf',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/zcoolkuaile/ZCOOLKuaiLe-Regular.ttf',
    approxBytes: 1_514_968,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/google/fonts/blob/main/ofl/zcoolkuaile/OFL.txt',
    previewText: '哇塞！综艺花字与内心吐槽 OS',
    usageHintZh: '轻量圆趣花字（仅 1.5 MB），适合生活化注释与搞笑梗图',
    usageHintEn: 'Playful rounded display font (1.5 MB) for variety captions & notes',
    systemMatchKeys: ['zcoolkuaile', 'zcool kuaile']
  },
  {
    id: 'zcool-xiaowei',
    nameZh: '站酷小薇体',
    nameEn: 'ZCOOL XiaoWei',
    family: 'ZCOOL XiaoWei',
    weight: 400,
    weightLabel: '400 Display',
    variable: false,
    category: 'display_ofl',
    filename: 'ZCOOLXiaoWei-Regular.ttf',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/zcoolxiaowei/ZCOOLXiaoWei-Regular.ttf',
    approxBytes: 6_313_808,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/google/fonts/blob/main/ofl/zcoolxiaowei/OFL.txt',
    previewText: '文艺清甜片头 · 杂志风标题',
    usageHintZh: '柔美优雅衬线体，适合美妆、旅行与青春短片标题',
    usageHintEn: 'Delicate editorial serif ideal for travel, lifestyle & youth titles',
    systemMatchKeys: ['zcoolxiaowei', 'zcool xiaowei']
  },
  {
    id: 'ma-shan-zheng',
    nameZh: '马善政毛笔楷书',
    nameEn: 'Ma Shan Zheng',
    family: 'Ma Shan Zheng',
    weight: 400,
    weightLabel: '400 Brush',
    variable: false,
    category: 'display_ofl',
    filename: 'MaShanZheng-Regular.ttf',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/mashanzheng/MaShanZheng-Regular.ttf',
    approxBytes: 5_857_936,
    license: 'SIL OFL 1.1',
    licenseUrl: 'https://github.com/google/fonts/blob/main/ofl/mashanzheng/OFL.txt',
    previewText: '盛夏旧梦 · 国风书法大标题',
    usageHintZh: '豪迈毛笔书法体，适合国风 MV、历史剧集与片头题字',
    usageHintEn: 'Expressive Chinese brush script for historical & guofeng titles',
    systemMatchKeys: ['mashanzheng', 'ma shan zheng']
  }
]
