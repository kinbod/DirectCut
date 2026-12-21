// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { app, shell } from 'electron'
import { createHash } from 'crypto'
import {
  copyFileSync,
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'fs'
import { tmpdir } from 'os'
import { dirname, extname, isAbsolute, join, relative, resolve } from 'path'
import type {
  ModelBundleFileSpec,
  ModelDownloadProgress,
  ModelKind,
  ModelMirrorMode
} from '../shared/desktopContracts'
import {
  createDefaultNetworkSettings,
  type DownloadQueueState,
  type DownloadTask
} from '../shared/telaEngineTypes'
import { getNativeAddon, getOnnxRuntimeStatusSafe } from './nativeBridge'
import { computeFileSha256, TelaDownloadEngine } from './telaDownloadEngine'

export type { ModelBundleFileSpec, ModelDownloadProgress, ModelKind, ModelMirrorMode }

const ALL_MODEL_KINDS: readonly ModelKind[] = [
  'whisper',
  'face_onnx',
  'vision_onnx',
  'aesthetic_onnx',
  'vad_onnx',
  'matting_onnx',
  'interactive_matte_onnx',
  'enhance_onnx',
  'audio_sep_onnx',
  'stem_onnx',
  'tts_onnx',
  'tts_clone_onnx'
]

export interface ModelCatalogSpec {
  id: string
  kind: ModelKind
  name: string
  filename: string
  approxBytes: number
  recommended?: boolean
  repo: string
  repoFile: string
  directUrl?: string
  license: string
  licenseUrl: string
  expectedSha256?: string
  bundleFiles?: ModelBundleFileSpec[]
  descriptionZh: string
  descriptionEn: string
}

export type ModelCatalogEntry = ModelCatalogSpec

export interface InstalledModelRecord {
  id: string
  kind: ModelKind
  filename: string
  path: string
  bytes: number
  sha256: string
  installedAt: string
}

export interface ModelRegistryFile {
  version: number
  mirror?: ModelMirrorMode
  active: Partial<Record<ModelKind, string>>
  installed: Record<string, InstalledModelRecord>
}

export interface ModelListItem extends ModelCatalogSpec {
  installed: boolean
  active: boolean
  localPath?: string
  bytesOnDisk?: number
  sha256?: string
  installedAt?: string
  downloading?: ModelDownloadProgress
}

export interface OnnxRuntimeStatus {
  ok?: boolean
  available: boolean
  path: string
  apiVersion: number
  versionString?: string
  executionProvider?: string
  epPreference?: string
  dmlAvailable?: boolean
  cudaAvailable?: boolean
  availableProviders?: string[]
  lastSessionEp?: string
}

export interface ModelManagerSnapshot {
  modelsDir: string
  registryPath: string
  mirror: ModelMirrorMode
  customBaseUrl?: string
  customOnnxRuntimePath?: string
  onnxRuntime: OnnxRuntimeStatus
  totalBytes: number
  active: Partial<Record<ModelKind, string>>
  items: ModelListItem[]
  queue: DownloadQueueState
}

export const BUILTIN_MODEL_CATALOG: ReadonlyArray<ModelCatalogSpec> = [
  {
    id: 'whisper-tiny',
    kind: 'whisper',
    name: 'Whisper Tiny (GGML)',
    filename: 'ggml-tiny.bin',
    approxBytes: 77_700_000,
    repo: 'ggerganov/whisper.cpp',
    repoFile: 'resolve/main/ggml-tiny.bin',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/ggerganov/whisper.cpp',
    descriptionZh: '极速轻量级多语种语音转写，适合低内存预览与快速粗剪',
    descriptionEn: 'Ultra-fast lightweight multilingual ASR for rapid rough cuts'
  },
  {
    id: 'whisper-base',
    kind: 'whisper',
    name: 'Whisper Base (GGML)',
    filename: 'ggml-base.bin',
    approxBytes: 147_950_000,
    recommended: true,
    repo: 'ggerganov/whisper.cpp',
    repoFile: 'resolve/main/ggml-base.bin',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/ggerganov/whisper.cpp',
    descriptionZh: '速度与精度均衡的默认离线转写模型，适合日常字幕与口播防腰斩',
    descriptionEn: 'Balanced speed and accuracy for daily subtitles and speech-safe cuts'
  },
  {
    id: 'whisper-small',
    kind: 'whisper',
    name: 'Whisper Small (GGML)',
    filename: 'ggml-small.bin',
    approxBytes: 487_600_000,
    repo: 'ggerganov/whisper.cpp',
    repoFile: 'resolve/main/ggml-small.bin',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/ggerganov/whisper.cpp',
    descriptionZh: '高精度中英双语字幕识别，专有名词与嘈杂环境表现更佳',
    descriptionEn: 'Higher accuracy bilingual ASR for noisy audio and proper nouns'
  },
  {
    id: 'whisper-large-v3-turbo-q5',
    kind: 'whisper',
    name: 'Whisper Large-v3-Turbo Q5 (GGML)',
    filename: 'ggml-large-v3-turbo-q5_0.bin',
    approxBytes: 574_000_000,
    repo: 'ggerganov/whisper.cpp',
    repoFile: 'resolve/main/ggml-large-v3-turbo-q5_0.bin',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/ggerganov/whisper.cpp',
    descriptionZh: '旗舰级 Q5 量化转写模型，兼顾极高准确率与高速本地推理',
    descriptionEn: 'Flagship Q5 quantized model combining studio accuracy with fast local inference'
  },
  {
    id: 'onnx-yunet-face',
    kind: 'face_onnx',
    name: 'YuNet Face Detector (ONNX)',
    filename: 'face_detection_yunet_2023mar.onnx',
    approxBytes: 233_000,
    recommended: true,
    repo: 'opencv/face_detection_yunet',
    repoFile: 'resolve/main/face_detection_yunet_2023mar.onnx',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/opencv/face_detection_yunet',
    descriptionZh: '超轻量人脸检测与关键点定位，驱动人像筛选、自动构图与竖屏跟焦',
    descriptionEn: 'Ultra-light ONNX face detection for portrait filtering and smart reframing'
  },
  {
    id: 'onnx-clip-vit-b32-visual',
    kind: 'vision_onnx',
    name: 'CLIP ViT-B/32 Visual INT8 (ONNX)',
    filename: 'clip-vit-b32-visual-int8.onnx',
    approxBytes: 91_800_000,
    recommended: true,
    repo: 'Qdrant/clip-ViT-B-32-vision',
    repoFile: 'resolve/main/model.onnx',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/Qdrant/clip-ViT-B-32-vision',
    descriptionZh: '本地语义视觉编码器，增强镜头场景标签、自然语言搜片与智能粗剪',
    descriptionEn: 'Local visual semantic encoder for scene tagging and natural-language search'
  },
  {
    id: 'onnx-aesthetic-v2',
    kind: 'aesthetic_onnx',
    name: 'Aesthetic Scorer v2 MLP (ONNX)',
    filename: 'aesthetic_scorer_mlp.onnx',
    approxBytes: 2_097_152,
    repo: 'shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE',
    repoFile: 'resolve/main/model.onnx',
    license: 'MIT (Code) / Upstream Model Card',
    licenseUrl: 'https://huggingface.co/shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE',
    descriptionZh: '画面构图与美学评分模型，用于优选最佳高光镜头与智能重排',
    descriptionEn: 'Visual composition and aesthetic scorer for selecting hero shots'
  },
  {
    id: 'silero-vad',
    kind: 'vad_onnx',
    name: 'Silero VAD v5 (ONNX)',
    filename: 'silero_vad.onnx',
    approxBytes: 2_300_000,
    recommended: true,
    repo: 'onnx-community/silero-vad',
    repoFile: 'resolve/main/onnx/model.onnx',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/onnx-community/silero-vad',
    descriptionZh: '轻量级神经网络人声端点检测（MIT，~2.2 MB），显著提升去静音与转写分段精度',
    descriptionEn: 'Lightweight neural voice activity detector (MIT, ~2.2 MB) for cleaner silence cuts & ASR gating'
  },
  {
    id: 'onnx-modnet-portrait',
    kind: 'matting_onnx',
    name: 'MODNet Portrait Matting (ONNX)',
    filename: 'modnet_photographic_portrait_matting.onnx',
    approxBytes: 25_888_640,
    recommended: true,
    repo: 'Xenova/modnet',
    repoFile: 'resolve/main/onnx/model.onnx',
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/Xenova/modnet',
    descriptionZh: '无绿幕 AI 人像抠像与一键「字在人后」分割模型（Apache-2.0，~24.7 MB）',
    descriptionEn: 'Green-screen-free portrait matting & Text-Behind-Person ONNX model (Apache-2.0, ~24.7 MB)'
  },
  {
    id: 'rvm-mobilenetv3',
    kind: 'matting_onnx',
    name: 'Robust Video Matting MobileNetV3 (ONNX)',
    filename: 'rvm-mobilenetv3.onnx',
    approxBytes: 15_000_000,
    repo: 'PeterL1n/RobustVideoMatting',
    repoFile: 'releases/download/v1.0.0/rvm_mobilenetv3_fp32.onnx',
    license: 'GPL-3.0',
    licenseUrl: 'https://github.com/PeterL1n/RobustVideoMatting',
    descriptionZh: '时序一致视频人像抠像模型（GPL-3.0，发丝边缘更稳定）',
    descriptionEn: 'Temporal-consistent video portrait matting model (GPL-3.0, crisp hair edges)'
  },
  {
    id: 'isnet-general-use',
    kind: 'matting_onnx',
    name: 'IS-Net General Object Segmentation (ONNX)',
    filename: 'isnet-general-use.onnx',
    approxBytes: 176_000_000,
    repo: 'onnx-community/isnet-general-use',
    repoFile: 'resolve/main/onnx/model.onnx',
    license: 'Apache-2.0',
    licenseUrl: 'https://github.com/xuebinqin/DIS',
    descriptionZh: '通用任意物体抠图分割模型（Apache-2.0，支持非人物主体一键抠像）',
    descriptionEn: 'General salient object segmentation ONNX model (Apache-2.0, non-human subject cutout)'
  },
  {
    id: 'slimsam-77-encoder',
    kind: 'interactive_matte_onnx',
    name: 'SlimSAM-77 Vision Encoder (ONNX)',
    filename: 'slimsam-77-encoder.onnx',
    approxBytes: 23_276_014,
    recommended: true,
    repo: 'Xenova/slimsam-77-uniform',
    repoFile: 'resolve/main/onnx/vision_encoder.onnx',
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/Xenova/slimsam-77-uniform',
    expectedSha256: '9f8433273a6750b587779baa0cf5508111001bf7e7acfcf585d370139fd366d0',
    descriptionZh: '交互式画笔/点选任意物体分割视觉编码器（Apache-2.0，配合解码器实现毫秒级同帧点选抠图）',
    descriptionEn: 'Interactive point-prompt object segmentation vision encoder (Apache-2.0, paired with SlimSAM-77 decoder)'
  },
  {
    id: 'slimsam-77-decoder',
    kind: 'interactive_matte_onnx',
    name: 'SlimSAM-77 Prompt & Mask Decoder (ONNX)',
    filename: 'slimsam-77-decoder.onnx',
    approxBytes: 16_557_892,
    recommended: true,
    repo: 'Xenova/slimsam-77-uniform',
    repoFile: 'resolve/main/onnx/prompt_encoder_mask_decoder.onnx',
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/Xenova/slimsam-77-uniform',
    expectedSha256: 'f4514391764fbd56e08e119060d874ecd7d52994bfb1968af159e12d4943b5bb',
    descriptionZh: '交互式点选任意物体分割提示与遮罩解码器（Apache-2.0，支持正/负点提示与实时微调）',
    descriptionEn: 'Interactive prompt encoder & mask decoder (Apache-2.0, positive/negative point prompts)'
  },
  {
    id: 'realesr-general-x4v3',
    kind: 'enhance_onnx',
    name: 'Real-ESRGAN General x4v3 (ONNX)',
    filename: 'realesr-general-x4v3.onnx',
    approxBytes: 5_100_000,
    recommended: true,
    repo: 'onnx-community/realesrgan-x4v3',
    repoFile: 'resolve/main/onnx/model.onnx',
    license: 'BSD-3-Clause',
    licenseUrl: 'https://github.com/xinntao/Real-ESRGAN',
    descriptionZh: '轻量级 2K 画质增强与去压缩噪点超分模型（BSD-3-Clause，~5 MB）',
    descriptionEn: 'Lightweight 2K super-resolution & deblocking enhancer (BSD-3-Clause, ~5 MB)'
  },
  {
    id: 'spleeter-2stems-vocals',
    kind: 'stem_onnx',
    name: 'Spleeter 2-Stems Vocals FP16 (ONNX)',
    filename: 'spleeter-2stems-vocals.fp16.onnx',
    approxBytes: 19_681_017,
    recommended: true,
    repo: 'csukuangfj/sherpa-onnx-spleeter-2stems-fp16',
    repoFile: 'resolve/main/vocals.fp16.onnx',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/csukuangfj/sherpa-onnx-spleeter-2stems-fp16',
    expectedSha256: '24cef84aedcd1fe87c0b743ef3370ad34dc1fabf6c9014d6128a75a538c7b668',
    descriptionZh: 'Spleeter 双轨人声 FP16 神经网络分离模型（MIT，配合伴奏模型实现保相位双轨分离）',
    descriptionEn: 'Spleeter 2-stems FP16 neural vocals separator (MIT, paired with accompaniment model)'
  },
  {
    id: 'spleeter-2stems-accompaniment',
    kind: 'stem_onnx',
    name: 'Spleeter 2-Stems Accompaniment FP16 (ONNX)',
    filename: 'spleeter-2stems-accompaniment.fp16.onnx',
    approxBytes: 19_681_024,
    recommended: true,
    repo: 'csukuangfj/sherpa-onnx-spleeter-2stems-fp16',
    repoFile: 'resolve/main/accompaniment.fp16.onnx',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/csukuangfj/sherpa-onnx-spleeter-2stems-fp16',
    expectedSha256: 'd14cea55793cc531a5875f5f4da08207d1c5ab9292e8e0099a104eecb014fcc0',
    descriptionZh: 'Spleeter 双轨伴奏 FP16 神经网络分离模型（MIT，高保真音乐伴奏提取）',
    descriptionEn: 'Spleeter 2-stems FP16 neural accompaniment separator (MIT, clean backing track extraction)'
  },
  {
    id: 'kokoro-82m-v1.0',
    kind: 'tts_onnx',
    name: 'Kokoro 82M v1.0 Multilingual TTS (ONNX)',
    filename: 'kokoro-v1.0.onnx',
    approxBytes: 325_532_387,
    recommended: true,
    repo: 'onnx-community/Kokoro-82M-v1.0-ONNX',
    repoFile: 'resolve/main/onnx/model.onnx',
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX',
    descriptionZh: 'Kokoro 82M v1.0 完整精度本地多语种神经语音合成模型（Apache-2.0，中英日欧多语自然朗读）',
    descriptionEn: 'Kokoro 82M v1.0 full-precision multilingual neural TTS model (Apache-2.0, natural local speech)'
  },
  {
    id: 'kokoro-82m-voices',
    kind: 'tts_onnx',
    name: 'Kokoro 82M v1.0 54-Voice Pack (voices-v1.0.bin)',
    filename: 'voices-v1.0.bin',
    approxBytes: 28_214_398,
    recommended: true,
    repo: 'thewh1teagle/kokoro-onnx',
    repoFile: 'releases/download/model-files-v1.0/voices-v1.0.bin',
    directUrl: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin',
    license: 'Apache-2.0',
    licenseUrl: 'https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0',
    expectedSha256: 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d',
    descriptionZh: 'Kokoro 82M 官方 54 款多语种音色嵌入包（Apache-2.0，voices-v1.0.bin，配合 Kokoro 82M 主模型使用）',
    descriptionEn: 'Kokoro 82M official 54-voice style embeddings pack (Apache-2.0, voices-v1.0.bin)'
  },
  {
    id: 'kokoro-v1.0-int8',
    kind: 'tts_onnx',
    name: 'Kokoro v1.0 Multilingual TTS INT8 (ONNX)',
    filename: 'kokoro-v1.0-int8.onnx',
    approxBytes: 88_000_000,
    repo: 'onnx-community/Kokoro-82M-v1.0-ONNX',
    repoFile: 'resolve/main/onnx/model_quantized.onnx',
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX',
    descriptionZh: '轻量级本地多语种文字转语音量化模型（Apache-2.0 INT8，~88 MB）',
    descriptionEn: 'Lightweight local multilingual TTS INT8 ONNX model (Apache-2.0, ~88 MB)'
  },
  {
    id: 'chatterbox-turbo-onnx',
    kind: 'tts_clone_onnx',
    name: 'Chatterbox Turbo Zero-Shot Voice Cloning (ONNX)',
    filename: 'chatterbox-turbo-speech-encoder.onnx',
    approxBytes: 120_000_000,
    repo: 'ResembleAI/chatterbox-turbo-ONNX',
    repoFile: 'resolve/main/onnx/speech_encoder.onnx',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/ResembleAI/chatterbox-turbo-ONNX',
    descriptionZh: 'Chatterbox Turbo 零样本参考音频克隆语音编码器（MIT，支持 3–15 秒干声克隆）',
    descriptionEn: 'Chatterbox Turbo zero-shot voice cloning encoder (MIT, 3–15s reference audio cloning)'
  },
  {
    id: 'pocket-tts-onnx',
    kind: 'tts_clone_onnx',
    name: 'Pocket TTS Neural Speech & Cloning (ONNX)',
    filename: 'pocket-tts-flow-lm-main.onnx',
    approxBytes: 95_000_000,
    repo: 'KevinAHM/pocket-tts-onnx',
    repoFile: 'resolve/main/onnx/flow_lm_main.onnx',
    license: 'CC-BY-4.0',
    licenseUrl: 'https://huggingface.co/KevinAHM/pocket-tts-onnx',
    descriptionZh: 'Pocket TTS 轻量化神经语音合成与流式克隆模型（CC-BY-4.0，低延迟 CPU 友好）',
    descriptionEn: 'Pocket TTS lightweight neural speech & cloning model (CC-BY-4.0, fast CPU inference)'
  },
  {
    id: 'slimsam-77-bundle',
    kind: 'interactive_matte_onnx',
    name: 'SlimSAM-77 Complete Bundle (Encoder + Decoder)',
    filename: 'slimsam-77-bundle',
    approxBytes: 39_833_906,
    recommended: true,
    repo: 'Xenova/slimsam-77-uniform',
    repoFile: 'resolve/main/onnx/vision_encoder.onnx',
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/Xenova/slimsam-77-uniform',
    bundleFiles: [
      {
        filename: 'slimsam-77-encoder.onnx',
        hfPath: 'Xenova/slimsam-77-uniform/resolve/main/onnx/vision_encoder.onnx',
        approxBytes: 23_276_014,
        sha256: '9f8433273a6750b587779baa0cf5508111001bf7e7acfcf585d370139fd366d0'
      },
      {
        filename: 'slimsam-77-decoder.onnx',
        hfPath: 'Xenova/slimsam-77-uniform/resolve/main/onnx/prompt_encoder_mask_decoder.onnx',
        approxBytes: 16_557_892,
        sha256: 'f4514391764fbd56e08e119060d874ecd7d52994bfb1968af159e12d4943b5bb'
      }
    ],
    descriptionZh: '一键打包下载 SlimSAM-77 视觉编码器 + 遮罩解码器双文件（Apache-2.0，开箱即用点选抠图与 DirectML GPU 加速）',
    descriptionEn: 'One-click SlimSAM-77 Vision Encoder + Mask Decoder bundle (Apache-2.0, ready for interactive matting)'
  },
  {
    id: 'spleeter-2stems-bundle',
    kind: 'stem_onnx',
    name: 'Spleeter 2-Stems Complete Bundle (Vocals + Accompaniment)',
    filename: 'spleeter-2stems-bundle',
    approxBytes: 39_362_041,
    recommended: true,
    repo: 'csukuangfj/sherpa-onnx-spleeter-2stems-fp16',
    repoFile: 'resolve/main/vocals.fp16.onnx',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/csukuangfj/sherpa-onnx-spleeter-2stems-fp16',
    bundleFiles: [
      {
        filename: 'spleeter-2stems-vocals.fp16.onnx',
        hfPath: 'csukuangfj/sherpa-onnx-spleeter-2stems-fp16/resolve/main/vocals.fp16.onnx',
        approxBytes: 19_681_017,
        sha256: '24cef84aedcd1fe87c0b743ef3370ad34dc1fabf6c9014d6128a75a538c7b668'
      },
      {
        filename: 'spleeter-2stems-accompaniment.fp16.onnx',
        hfPath: 'csukuangfj/sherpa-onnx-spleeter-2stems-fp16/resolve/main/accompaniment.fp16.onnx',
        approxBytes: 19_681_024,
        sha256: 'd14cea55793cc531a5875f5f4da08207d1c5ab9292e8e0099a104eecb014fcc0'
      }
    ],
    descriptionZh: '一键打包下载 Spleeter 双轨人声 + 伴奏 FP16 完整套件（MIT，支持 DirectML GPU 16× 加速分离）',
    descriptionEn: 'One-click Spleeter 2-Stems Vocals + Accompaniment FP16 bundle (MIT, DirectML GPU accelerated)'
  },
  {
    id: 'chatterbox-turbo-bundle',
    kind: 'tts_clone_onnx',
    name: 'Chatterbox Turbo Complete Bundle (5-File Voice Cloning)',
    filename: 'chatterbox-turbo-bundle',
    approxBytes: 580_000_000,
    repo: 'ResembleAI/chatterbox-turbo-ONNX',
    repoFile: 'resolve/main/onnx/speech_encoder.onnx',
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/ResembleAI/chatterbox-turbo-ONNX',
    bundleFiles: [
      {
        filename: 'speech_encoder.onnx',
        hfPath: 'ResembleAI/chatterbox-turbo-ONNX/resolve/main/onnx/speech_encoder.onnx',
        approxBytes: 120_000_000
      },
      {
        filename: 'embed_tokens.onnx',
        hfPath: 'ResembleAI/chatterbox-turbo-ONNX/resolve/main/onnx/embed_tokens.onnx',
        approxBytes: 40_000_000
      },
      {
        filename: 'language_model.onnx',
        hfPath: 'ResembleAI/chatterbox-turbo-ONNX/resolve/main/onnx/language_model.onnx',
        approxBytes: 280_000_000
      },
      {
        filename: 'conditional_decoder.onnx',
        hfPath: 'ResembleAI/chatterbox-turbo-ONNX/resolve/main/onnx/conditional_decoder.onnx',
        approxBytes: 138_000_000
      },
      {
        filename: 'tokenizer.json',
        hfPath: 'ResembleAI/chatterbox-turbo-ONNX/resolve/main/tokenizer.json',
        approxBytes: 2_000_000
      }
    ],
    descriptionZh: '一键打包下载 Chatterbox Turbo 全部 5 个组件（编码器/词嵌入/语言模型/解码器/分词器，MIT 零样本声音克隆）',
    descriptionEn: 'One-click Chatterbox Turbo complete 5-file bundle (MIT, full zero-shot voice cloning pipeline)'
  },
  {
    id: 'pocket-tts-bundle',
    kind: 'tts_clone_onnx',
    name: 'Pocket TTS Complete Bundle (4-File Neural Cloning)',
    filename: 'pocket-tts-bundle',
    approxBytes: 220_000_000,
    repo: 'KevinAHM/pocket-tts-onnx',
    repoFile: 'resolve/main/onnx/flow_lm_main.onnx',
    license: 'CC-BY-4.0',
    licenseUrl: 'https://huggingface.co/KevinAHM/pocket-tts-onnx',
    bundleFiles: [
      {
        filename: 'mimi_encoder.onnx',
        hfPath: 'KevinAHM/pocket-tts-onnx/resolve/main/onnx/mimi_encoder.onnx',
        approxBytes: 45_000_000
      },
      {
        filename: 'flow_lm_main.onnx',
        hfPath: 'KevinAHM/pocket-tts-onnx/resolve/main/onnx/flow_lm_main.onnx',
        approxBytes: 95_000_000
      },
      {
        filename: 'mimi_decoder.onnx',
        hfPath: 'KevinAHM/pocket-tts-onnx/resolve/main/onnx/mimi_decoder.onnx',
        approxBytes: 78_000_000
      },
      {
        filename: 'tokenizer.model',
        hfPath: 'KevinAHM/pocket-tts-onnx/resolve/main/tokenizer.model',
        approxBytes: 2_000_000
      }
    ],
    descriptionZh: '一键打包下载 Pocket TTS 全部 4 个组件（Mimi 编解码器 + Flow LM + 分词器，CC-BY-4.0 低延迟本地克隆）',
    descriptionEn: 'One-click Pocket TTS complete 4-file bundle (CC-BY-4.0, fast CPU-friendly speech & cloning)'
  }
]

import { BRAND_NAME, getBrandEnv } from '../shared/brand'

export function resolveSharedAiCacheRoot(): string {
  const envDir = getBrandEnv('CACHE_DIR')
  if (envDir) return envDir
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    return join(process.env.LOCALAPPDATA, BRAND_NAME)
  }
  if (process.platform !== 'win32' && process.env.HOME) {
    return join(process.env.HOME, '.cache', BRAND_NAME)
  }
  return join(tmpdir(), `${BRAND_NAME}Cache`)
}

export function resolveModelsDir(): string {
  return join(resolveSharedAiCacheRoot(), 'Models')
}

export function resolveRegistryPath(): string {
  return join(resolveModelsDir(), 'registry.json')
}

function modelPrefsPath(): string {
  return join(app.getPath('userData'), 'model-prefs.json')
}

interface ModelPrefsFile {
  mirror: ModelMirrorMode
  onnxRuntimePath?: string
}

function loadModelPrefs(): ModelPrefsFile {
  try {
    const p = modelPrefsPath()
    if (!existsSync(p)) return { mirror: 'official' }
    const raw = JSON.parse(readFileSync(p, 'utf-8')) as { mirror?: string; onnxRuntimePath?: string }
    const onnxRuntimePath =
      typeof raw.onnxRuntimePath === 'string' && raw.onnxRuntimePath.trim()
        ? raw.onnxRuntimePath.trim()
        : undefined
    return {
      mirror: raw.mirror === 'hf-mirror' ? 'hf-mirror' : 'official',
      ...(onnxRuntimePath ? { onnxRuntimePath } : {})
    }
  } catch {
    return { mirror: 'official' }
  }
}

function saveModelPrefs(prefs: ModelPrefsFile): void {
  try {
    const p = modelPrefsPath()
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, JSON.stringify(prefs, null, 2), 'utf-8')
  } catch {
    // ignore preference write failure
  }
}

function isValidOnnxLibFile(filePath: string): boolean {
  if (!filePath || !existsSync(filePath)) return false
  try {
    if (!statSync(filePath).isFile()) return false
  } catch {
    return false
  }
  const low = filePath.toLowerCase()
  const ext = extname(low)
  if (process.platform === 'win32') return ext === '.dll'
  if (process.platform === 'darwin') return ext === '.dylib'
  return ext === '.so' || low.includes('.so.')
}

export function detectOnnxRuntimeStatus(customPath?: string): OnnxRuntimeStatus {
  // 1. Prefer live C++ OrtGetApiBase + ExecutionProvider probe when available
  try {
    const nativeOrt = getOnnxRuntimeStatusSafe()
    if (nativeOrt && nativeOrt.available) {
      return nativeOrt
    }
  } catch {
    // fallback to filesystem probe
  }

  const libName =
    process.platform === 'win32'
      ? 'onnxruntime.dll'
      : process.platform === 'darwin'
        ? 'libonnxruntime.dylib'
        : 'libonnxruntime.so'

  const candidates: Array<{ path: string; isDml: boolean }> = []
  const envDll = getBrandEnv('ONNXRUNTIME_DLL')
  if (envDll) candidates.push({ path: envDll, isDml: envDll.toLowerCase().includes('dml') })
  if (customPath && customPath.trim()) {
    candidates.push({ path: customPath.trim(), isDml: customPath.toLowerCase().includes('dml') })
  }
  if (process.platform === 'win32') {
    candidates.push({ path: join(resolveModelsDir(), 'runtime-dml', 'onnxruntime_dml.dll'), isDml: true })
  }
  candidates.push({ path: join(resolveModelsDir(), 'runtime-dml', libName), isDml: true })
  candidates.push({ path: join(resolveModelsDir(), 'runtime', libName), isDml: false })

  const pathDirs = (process.env.PATH || '').split(process.platform === 'win32' ? ';' : ':')
  for (const dir of pathDirs) {
    if (dir && dir.trim()) {
      candidates.push({ path: join(dir.trim(), libName), isDml: dir.toLowerCase().includes('dml') })
    }
  }
  if (process.platform === 'win32') {
    candidates.push({
      path: 'E:/ai/Speech-Studio-0.3.5-portable-windows-x64/models/runtime/onnxruntime-win-x64-1.28.2/lib/onnxruntime.dll',
      isDml: false
    })
  }

  for (const cand of candidates) {
    if (isValidOnnxLibFile(cand.path)) {
      const dmlAvailable = cand.isDml && process.platform === 'win32'
      return {
        ok: true,
        available: true,
        path: resolve(cand.path).replace(/\\/g, '/'),
        apiVersion: cand.isDml ? 24 : 17,
        versionString: '',
        executionProvider: dmlAvailable ? 'directml' : 'cpu',
        epPreference: 'auto',
        dmlAvailable,
        cudaAvailable: false,
        availableProviders: dmlAvailable ? ['directml', 'cpu'] : ['cpu'],
        lastSessionEp: dmlAvailable ? 'directml' : 'cpu'
      }
    }
  }
  return {
    ok: true,
    available: false,
    path: '',
    apiVersion: 0,
    versionString: '',
    executionProvider: 'cpu',
    epPreference: 'auto',
    dmlAvailable: false,
    cudaAvailable: false,
    availableProviders: ['cpu'],
    lastSessionEp: 'cpu'
  }
}

function emptyRegistry(): ModelRegistryFile {
  return {
    version: 1,
    active: {},
    installed: {}
  }
}

export function readModelRegistry(): ModelRegistryFile {
  const regPath = resolveRegistryPath()
  if (!existsSync(regPath)) return emptyRegistry()
  try {
    const parsed = JSON.parse(readFileSync(regPath, 'utf-8')) as Partial<ModelRegistryFile>
    const reg: ModelRegistryFile = {
      version: 1,
      ...(parsed.mirror === 'hf-mirror' || parsed.mirror === 'official' ? { mirror: parsed.mirror } : {}),
      active: {},
      installed: {}
    }
    if (parsed.installed && typeof parsed.installed === 'object') {
      for (const [id, rec] of Object.entries(parsed.installed)) {
        if (!rec || typeof rec !== 'object' || typeof rec.path !== 'string') continue
        // Only expose records whose disk artifact still exists
        if (!existsSync(rec.path)) continue
        let bytes = typeof rec.bytes === 'number' && Number.isFinite(rec.bytes) ? rec.bytes : 0
        try {
          const st = statSync(rec.path)
          if (st.isFile()) {
            bytes = st.size
          } else if (st.isDirectory()) {
            let dirSum = 0
            for (const entryName of readdirSync(rec.path)) {
              try {
                const est = statSync(join(rec.path, entryName))
                if (est.isFile()) dirSum += est.size
              } catch {
                // ignore unreadable child entry
              }
            }
            bytes = dirSum
          }
        } catch {
          // keep recorded size
        }
        const rawInstalledAt = (rec as { installedAt?: unknown; installed_at?: unknown }).installedAt ??
          (rec as { installed_at?: unknown }).installed_at
        const installedAtIso =
          typeof rawInstalledAt === 'string' && rawInstalledAt.trim()
            ? rawInstalledAt.trim()
            : typeof rawInstalledAt === 'number' && Number.isFinite(rawInstalledAt)
              ? new Date(rawInstalledAt).toISOString()
              : new Date().toISOString()
        reg.installed[id] = {
          id: typeof rec.id === 'string' && rec.id ? rec.id : id,
          kind: (rec.kind as ModelKind) || 'whisper',
          filename: typeof rec.filename === 'string' ? rec.filename : '',
          path: rec.path.replace(/\\/g, '/'),
          bytes,
          sha256: typeof rec.sha256 === 'string' ? rec.sha256 : '',
          installedAt: installedAtIso
        }
      }
    }
    if (parsed.active && typeof parsed.active === 'object') {
      for (const k of ALL_MODEL_KINDS) {
        const aid = parsed.active[k]
        if (typeof aid === 'string' && aid && reg.installed[aid]) {
          reg.active[k] = aid
        }
      }
    }
    return reg
  } catch {
    return emptyRegistry()
  }
}

export function writeModelRegistry(reg: ModelRegistryFile): void {
  const dir = resolveModelsDir()
  mkdirSync(dir, { recursive: true })
  const regPath = resolveRegistryPath()
  const tmpPath = `${regPath}.${process.pid}.${Date.now()}.tmp`
  const activePayload: Record<string, string> = {}
  for (const k of ALL_MODEL_KINDS) {
    activePayload[k] = reg.active[k] || ''
  }
  const payload: Record<string, unknown> = {
    version: 1,
    mirror: reg.mirror === 'hf-mirror' ? 'hf-mirror' : 'official',
    active: activePayload,
    installed: reg.installed
  }
  writeFileSync(tmpPath, JSON.stringify(payload, null, 2) + '\n', 'utf-8')
  renameSync(tmpPath, regPath)
}

function isAllowedModelUrl(urlStr: string, hasCustomBase: boolean): boolean {
  try {
    const u = new URL(urlStr)
    if (hasCustomBase) {
      if (u.protocol === 'https:') return true
      if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true
      return false
    }
    if (u.protocol !== 'https:') return false
    const host = u.hostname.toLowerCase()
    return (
      host === 'huggingface.co' ||
      host.endsWith('.huggingface.co') ||
      host === 'hf.co' ||
      host.endsWith('.hf.co') ||
      host === 'hf-mirror.com' ||
      host.endsWith('.hf-mirror.com') ||
      host === 'github.com' ||
      host.endsWith('.github.com') ||
      host === 'objects.githubusercontent.com' ||
      host === 'release-assets.githubusercontent.com'
    )
  } catch {
    return false
  }
}

function normalizePathForCompare(p: string): string {
  let resolved = resolve(p)
  try {
    resolved = realpathSync(resolved)
  } catch {
    // keep lexical resolved path when target does not exist yet
  }
  return process.platform === 'win32' ? resolved.replace(/^[a-z]:/, (m) => m.toUpperCase()) : resolved
}

function isPathStrictlyInsideDir(rootDir: string, targetPath: string): boolean {
  const rootNorm = normalizePathForCompare(rootDir)
  const targetNorm = normalizePathForCompare(targetPath)
  const rel = relative(rootNorm, targetNorm)
  if (!rel || rel === '.' || isAbsolute(rel)) return false
  const parts = rel.split(/[\\/]/)
  return !parts.includes('..')
}

function mapTaskStateToModelState(state: DownloadTask['state']): ModelDownloadProgress['state'] {
  switch (state) {
    case 'queued':
      return 'queued'
    case 'downloading':
    case 'extracting':
      return 'downloading'
    case 'paused':
      return 'paused'
    case 'verifying':
      return 'verifying'
    case 'completed':
      return 'done'
    case 'cancelled':
      return 'cancelled'
    case 'failed':
      return 'error'
  }
}

export class DesktopModelManager {
  private mirror: ModelMirrorMode
  private customOnnxRuntimePath?: string
  private activeDownloads = new Map<string, Promise<{ ok: boolean; paused?: boolean; error?: string; snapshot: ModelManagerSnapshot }>>()
  private progressCache = new Map<string, ModelDownloadProgress>()
  private dlEngine: TelaDownloadEngine | null = null
  private dlEngineDir = ''
  private onProgress: (ev: ModelDownloadProgress) => void
  private onQueueChange?: (queue: DownloadQueueState) => void

  constructor(
    onProgress: (ev: ModelDownloadProgress) => void,
    onQueueChange?: (queue: DownloadQueueState) => void
  ) {
    this.onProgress = onProgress
    this.onQueueChange = onQueueChange
    const prefs = loadModelPrefs()
    this.mirror = prefs.mirror
    this.customOnnxRuntimePath = prefs.onnxRuntimePath
    if (this.customOnnxRuntimePath && !getBrandEnv('ONNXRUNTIME_DLL') && isValidOnnxLibFile(this.customOnnxRuntimePath)) {
      // Set env synchronously; native setOnnxRuntimeDll is applied once ensureNativeAddonAsync() settles.
      process.env.DIRECTCUT_ONNXRUNTIME_DLL = this.customOnnxRuntimePath
    }
  }

  private buildEngineNetworkSettings() {
    const base = createDefaultNetworkSettings()
    return {
      ...base,
      hfSourceMode: this.mirror === 'hf-mirror' ? ('mirror' as const) : ('official' as const),
      hfMirrorId: 'hf-mirror',
      maxConcurrentFiles: 2,
      chunkConcurrency: 4
    }
  }

  private ensureDownloadEngine(): TelaDownloadEngine {
    const modelsDir = resolve(resolveModelsDir())
    if (this.dlEngine && this.dlEngineDir === modelsDir) {
      return this.dlEngine
    }
    this.dlEngineDir = modelsDir
    const queueStatePath = join(modelsDir, 'download-queue.json')
    const engine = new TelaDownloadEngine({
      queueStatePath,
      network: this.buildEngineNetworkSettings(),
      diskReserveBytes: 16 * 1024 * 1024,
      resolveTaskUrl: (task) => {
        if (!task.modelId) return null
        const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === task.modelId)
        if (!spec) return null
        if (spec.bundleFiles && spec.bundleFiles.length > 0) {
          const bf = spec.bundleFiles.find((f) => f.filename === task.filename)
          if (!bf) return null
          const resolved = this.resolveDownloadUrlForPath(bf.hfPath, bf.filename)
          if (!isAllowedModelUrl(resolved.url, resolved.hasCustomBase)) return null
          return { url: resolved.url, allowLocalhost: resolved.hasCustomBase }
        }
        const resolved = this.resolveDownloadUrl(spec)
        if (!isAllowedModelUrl(resolved.url, resolved.hasCustomBase)) return null
        return { url: resolved.url, allowLocalhost: resolved.hasCustomBase }
      },
      onProgress: (ev) => {
        const modelId = ev.task.modelId
        if (modelId) {
          const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === modelId)
          if (spec && (!spec.bundleFiles || spec.bundleFiles.length === 0)) {
            const mapped: ModelDownloadProgress = {
              id: modelId,
              taskId: ev.task.id,
              state: mapTaskStateToModelState(ev.task.state),
              downloadedBytes: ev.task.downloadedBytes,
              totalBytes: ev.task.totalBytes || spec.approxBytes,
              speedBps: ev.task.speedBytesPerSec,
              etaSec: ev.task.etaSec,
              supportsRange: ev.task.supportsRange,
              progress: ev.task.progress,
              ...(ev.task.errorMessage ? { error: ev.task.errorMessage } : {})
            }
            if (mapped.state === 'done' || mapped.state === 'cancelled') {
              this.progressCache.delete(modelId)
            } else {
              this.progressCache.set(modelId, mapped)
            }
            this.onProgress(mapped)
          } else if (spec && spec.bundleFiles && spec.bundleFiles.length > 0) {
            const agg = this.buildBundleProgress(spec, ev.queue)
            if (agg) {
              if (agg.state === 'done' || agg.state === 'cancelled') {
                this.progressCache.delete(modelId)
              } else {
                this.progressCache.set(modelId, agg)
              }
              this.onProgress(agg)
            }
          }
        }
        this.onQueueChange?.(ev.queue)
      }
    })
    engine.restoreQueue({ autoResume: false })
    this.dlEngine = engine
    return engine
  }

  private getTaskIdsForModel(modelId: string, queue: DownloadQueueState): string[] {
    const prefix = `local_model:${modelId}`
    return queue.tasks
      .filter((t) => t.modelId === modelId || t.id === prefix || t.id.startsWith(`${prefix}:`))
      .map((t) => t.id)
  }

  private buildBundleProgress(spec: ModelCatalogSpec, queue: DownloadQueueState): ModelDownloadProgress | undefined {
    const bundleFiles = spec.bundleFiles || []
    if (bundleFiles.length === 0) return undefined
    const tasks = queue.tasks.filter(
      (t) => t.modelId === spec.id || t.id.startsWith(`local_model:${spec.id}:`)
    )
    if (tasks.length === 0) return undefined

    const approxTotal = bundleFiles.reduce((sum, bf) => sum + (bf.approxBytes || 0), 0) || spec.approxBytes
    let totalBytes = 0
    let downloadedBytes = 0
    let speedBps = 0
    let anyActive = false
    let anyVerifying = false
    let anyQueued = false
    let anyPaused = false
    let anyFailed = false
    let allCompleted = true
    let allCancelled = true
    let firstErr: string | undefined
    let anyRange = false

    const byFilename = new Map(tasks.map((t) => [t.filename, t]))
    const bundleDir = join(resolveModelsDir(), spec.id)

    for (const bf of bundleFiles) {
      const t = byFilename.get(bf.filename)
      if (t) {
        totalBytes += t.totalBytes > 0 ? t.totalBytes : bf.approxBytes
        downloadedBytes += Math.min(t.downloadedBytes, t.totalBytes > 0 ? t.totalBytes : Math.max(bf.approxBytes, t.downloadedBytes))
        speedBps += t.speedBytesPerSec
        if (t.supportsRange) anyRange = true
        if (t.state === 'downloading' || t.state === 'extracting') anyActive = true
        if (t.state === 'verifying') anyVerifying = true
        if (t.state === 'queued') anyQueued = true
        if (t.state === 'paused') anyPaused = true
        if (t.state === 'failed') {
          anyFailed = true
          if (!firstErr && t.errorMessage) firstErr = t.errorMessage
        }
        if (t.state !== 'completed') allCompleted = false
        if (t.state !== 'cancelled') allCancelled = false
      } else {
        const finalPath = join(bundleDir, bf.filename)
        if (existsSync(finalPath)) {
          const sz = (() => {
            try { return statSync(finalPath).size } catch { return bf.approxBytes }
          })()
          totalBytes += sz
          downloadedBytes += sz
          allCancelled = false
        } else {
          totalBytes += bf.approxBytes
          allCompleted = false
          allCancelled = false
        }
      }
    }

    const effTotal = Math.max(totalBytes, approxTotal, downloadedBytes)
    const state: ModelDownloadProgress['state'] = anyActive
      ? 'downloading'
      : anyVerifying
        ? 'verifying'
        : anyQueued
          ? 'queued'
          : anyPaused
            ? 'paused'
            : anyFailed
              ? 'error'
              : allCompleted
                ? 'done'
                : allCancelled
                  ? 'cancelled'
                  : 'paused'
    const remaining = Math.max(0, effTotal - downloadedBytes)
    return {
      id: spec.id,
      taskId: tasks[0]?.id,
      state,
      downloadedBytes,
      totalBytes: effTotal,
      speedBps,
      etaSec: anyActive && speedBps > 0 ? Math.ceil(remaining / speedBps) : null,
      supportsRange: anyRange,
      progress: allCompleted ? 1 : effTotal > 0 ? Math.min(0.99, downloadedBytes / effTotal) : 0,
      ...(firstErr ? { error: firstErr } : {})
    }
  }

  getCustomOnnxRuntimePath(): string | undefined {
    return this.customOnnxRuntimePath
  }

  getDownloadQueue(): DownloadQueueState {
    return this.ensureDownloadEngine().getQueueState()
  }

  getSnapshot(): ModelManagerSnapshot {
    const modelsDir = resolveModelsDir()
    const registryPath = resolveRegistryPath()
    const reg = readModelRegistry()
    if (reg.mirror === 'hf-mirror' || reg.mirror === 'official') {
      this.mirror = reg.mirror
    }
    const customBase = getBrandEnv('MODEL_BASE_URL') || undefined
    const onnxRuntime = detectOnnxRuntimeStatus(this.customOnnxRuntimePath)
    const queue = this.ensureDownloadEngine().getQueueState()

    let totalBytes = 0
    const items: ModelListItem[] = BUILTIN_MODEL_CATALOG.map((spec) => {
      const rec = reg.installed[spec.id]
      const installed = Boolean(rec && existsSync(rec.path))
      if (installed && rec) totalBytes += rec.bytes

      let dl: ModelDownloadProgress | undefined = this.progressCache.get(spec.id)
      if (!installed) {
        if (spec.bundleFiles && spec.bundleFiles.length > 0) {
          const fromQ = this.buildBundleProgress(spec, queue)
          if (fromQ && fromQ.state !== 'done' && fromQ.state !== 'cancelled') dl = fromQ
        } else {
          const t = queue.tasks.find((item) => item.id === `local_model:${spec.id}` || item.modelId === spec.id)
          if (t && t.state !== 'completed' && t.state !== 'cancelled') {
            dl = {
              id: spec.id,
              taskId: t.id,
              state: mapTaskStateToModelState(t.state),
              downloadedBytes: t.downloadedBytes,
              totalBytes: t.totalBytes || spec.approxBytes,
              speedBps: t.speedBytesPerSec,
              etaSec: t.etaSec,
              supportsRange: t.supportsRange,
              progress: t.progress,
              ...(t.errorMessage ? { error: t.errorMessage } : {})
            }
          }
        }
      }

      return {
        ...spec,
        installed,
        active: installed && reg.active[spec.kind] === spec.id,
        localPath: rec?.path,
        bytesOnDisk: rec?.bytes,
        sha256: rec?.sha256,
        installedAt: rec?.installedAt,
        downloading: dl
      }
    })

    return {
      modelsDir,
      registryPath,
      mirror: this.mirror,
      customBaseUrl: customBase,
      customOnnxRuntimePath: this.customOnnxRuntimePath,
      onnxRuntime,
      totalBytes,
      active: reg.active,
      items,
      queue
    }
  }

  setMirror(mirror: ModelMirrorMode): ModelManagerSnapshot {
    this.mirror = mirror === 'hf-mirror' ? 'hf-mirror' : 'official'
    if (this.dlEngine) {
      this.dlEngine.updateNetworkSettings(this.buildEngineNetworkSettings())
    }
    saveModelPrefs({
      mirror: this.mirror,
      ...(this.customOnnxRuntimePath ? { onnxRuntimePath: this.customOnnxRuntimePath } : {})
    })
    try {
      const reg = readModelRegistry()
      reg.mirror = this.mirror
      writeModelRegistry(reg)
    } catch {
      // ignore registry write error when cache dir is unavailable
    }
    return this.getSnapshot()
  }

  setOnnxRuntimePath(rawPath: string): { ok: boolean; error?: string; snapshot: ModelManagerSnapshot } {
    const cleaned = (rawPath || '').trim()
    if (!cleaned) {
      this.customOnnxRuntimePath = undefined
      delete process.env.DIRECTCUT_ONNXRUNTIME_DLL
      try {
        const addon = getNativeAddon()
        if (addon?.setOnnxRuntimeDll) addon.setOnnxRuntimeDll('')
        else addon?.setOnnxRuntimePath?.('')
      } catch {
        // ignore
      }
      saveModelPrefs({ mirror: this.mirror })
      return { ok: true, snapshot: this.getSnapshot() }
    }
    if (!isValidOnnxLibFile(cleaned)) {
      return {
        ok: false,
        error: 'Selected file is not a valid ONNX Runtime library (.dll / .dylib / .so)',
        snapshot: this.getSnapshot()
      }
    }
    const normalized = resolve(cleaned).replace(/\\/g, '/')
    this.customOnnxRuntimePath = normalized
    process.env.DIRECTCUT_ONNXRUNTIME_DLL = normalized
    try {
      const addon = getNativeAddon()
      if (addon?.setOnnxRuntimeDll) addon.setOnnxRuntimeDll(normalized)
      else addon?.setOnnxRuntimePath?.(normalized)
    } catch {
      // ignore
    }
    saveModelPrefs({ mirror: this.mirror, onnxRuntimePath: normalized })
    return { ok: true, snapshot: this.getSnapshot() }
  }

  private resolveDownloadUrlForPath(
    hfPathOrUrl: string,
    filename: string,
    directUrl?: string
  ): { url: string; hasCustomBase: boolean } {
    const customBase = getBrandEnv('MODEL_BASE_URL')
    if (customBase) {
      const cleanBase = customBase.replace(/\/+$/, '')
      const lowBase = cleanBase.toLowerCase()
      const isHfHost = lowBase.includes('huggingface.co') || lowBase.includes('hf-mirror.com')
      if (isHfHost && !/^https?:\/\//i.test(hfPathOrUrl)) {
        return { url: `${cleanBase}/${hfPathOrUrl.replace(/^\/+/, '')}`, hasCustomBase: true }
      }
      return { url: `${cleanBase}/${filename}`, hasCustomBase: true }
    }
    if (directUrl && /^https?:\/\//i.test(directUrl)) {
      return { url: directUrl, hasCustomBase: false }
    }
    if (/^https?:\/\//i.test(hfPathOrUrl)) {
      return { url: hfPathOrUrl, hasCustomBase: false }
    }
    const host = this.mirror === 'hf-mirror' ? 'https://hf-mirror.com' : 'https://huggingface.co'
    return {
      url: `${host}/${hfPathOrUrl.replace(/^\/+/, '')}`,
      hasCustomBase: false
    }
  }

  private resolveDownloadUrl(spec: ModelCatalogSpec): { url: string; hasCustomBase: boolean } {
    return this.resolveDownloadUrlForPath(`${spec.repo}/${spec.repoFile}`, spec.filename, spec.directUrl)
  }

  private emitProgress(ev: ModelDownloadProgress): void {
    if (ev.state === 'done' || ev.state === 'cancelled') {
      this.progressCache.delete(ev.id)
    } else {
      this.progressCache.set(ev.id, ev)
    }
    this.onProgress(ev)
  }

  private async runDownloadModelInternal(
    spec: ModelCatalogSpec,
    taskIds: string[]
  ): Promise<{ ok: boolean; paused?: boolean; error?: string; snapshot: ModelManagerSnapshot }> {
    const engine = this.ensureDownloadEngine()
    const id = spec.id
    const dir = resolveModelsDir()

    try {
      if (spec.bundleFiles && spec.bundleFiles.length > 0) {
        const bundleDir = join(dir, spec.id)
        const settled = await Promise.all(taskIds.map((tid) => engine.waitForTask(tid)))

        const anyPaused = settled.some((t) => t.state === 'paused')
        const anyCancelled = settled.some((t) => t.state === 'cancelled')
        const failedTask = settled.find((t) => t.state === 'failed')
        if (anyPaused) {
          const agg = this.buildBundleProgress(spec, engine.getQueueState())
          if (agg) this.emitProgress(agg)
          return { ok: false, paused: true, error: 'Download paused', snapshot: this.getSnapshot() }
        }
        if (anyCancelled) {
          this.progressCache.delete(id)
          this.onProgress({
            id,
            state: 'cancelled',
            downloadedBytes: 0,
            totalBytes: spec.approxBytes,
            speedBps: 0,
            progress: 0
          })
          return { ok: false, error: 'Download cancelled', snapshot: this.getSnapshot() }
        }
        if (failedTask) {
          const errMsg = failedTask.errorMessage || `Failed to download ${failedTask.filename}`
          const agg = this.buildBundleProgress(spec, engine.getQueueState())
          if (agg) this.emitProgress({ ...agg, state: 'error', error: errMsg })
          return { ok: false, error: errMsg, snapshot: this.getSnapshot() }
        }

        // 全部子文件已通过单文件 SHA-256 并原子落盘，计算 Bundle manifestHash 并登记
        const manifestHash = createHash('sha256')
        let finalBytes = 0
        for (const bf of spec.bundleFiles) {
          const fpath = join(bundleDir, bf.filename)
          if (!existsSync(fpath)) {
            throw new Error(`Missing bundle file after download: ${bf.filename}`)
          }
          const fsz = statSync(fpath).size
          const fsha = await computeFileSha256(fpath)
          if (bf.sha256 && fsha.toLowerCase() !== bf.sha256.toLowerCase()) {
            throw new Error(`SHA-256 mismatch for ${bf.filename} (got ${fsha.slice(0, 12)}…)`)
          }
          finalBytes += fsz
          manifestHash.update(`${bf.filename}:${fsha}\n`)
        }
        const bundleSha = manifestHash.digest('hex')

        const reg = readModelRegistry()
        reg.mirror = this.mirror
        reg.installed[spec.id] = {
          id: spec.id,
          kind: spec.kind,
          filename: spec.filename,
          path: bundleDir.replace(/\\/g, '/'),
          bytes: finalBytes,
          sha256: bundleSha,
          installedAt: new Date().toISOString()
        }
        if (!reg.active[spec.kind]) {
          reg.active[spec.kind] = spec.id
        }
        writeModelRegistry(reg)

        this.progressCache.delete(id)
        this.onProgress({
          id,
          state: 'done',
          downloadedBytes: finalBytes,
          totalBytes: finalBytes,
          speedBps: 0,
          progress: 1
        })
        return { ok: true, snapshot: this.getSnapshot() }
      }

      // 单文件模型路径
      const taskId = taskIds[0]
      const task = await engine.waitForTask(taskId)
      if (task.state === 'paused') {
        return { ok: false, paused: true, error: 'Download paused', snapshot: this.getSnapshot() }
      }
      if (task.state === 'cancelled') {
        this.progressCache.delete(id)
        return { ok: false, error: 'Download cancelled', snapshot: this.getSnapshot() }
      }
      if (task.state !== 'completed') {
        const errMsg = task.errorMessage || `Download failed (${task.state})`
        return { ok: false, error: errMsg, snapshot: this.getSnapshot() }
      }

      const targetPath = task.targetPath
      const finalBytes = statSync(targetPath).size
      const sha256 = task.actualSha256 || (await computeFileSha256(targetPath))
      if (spec.expectedSha256 && sha256.toLowerCase() !== spec.expectedSha256.toLowerCase()) {
        try { unlinkSync(targetPath) } catch { /* ignore */ }
        throw new Error(`SHA-256 mismatch (got ${sha256.slice(0, 12)}…)`)
      }

      const reg = readModelRegistry()
      reg.mirror = this.mirror
      reg.installed[spec.id] = {
        id: spec.id,
        kind: spec.kind,
        filename: spec.filename,
        path: targetPath.replace(/\\/g, '/'),
        bytes: finalBytes,
        sha256,
        installedAt: new Date().toISOString()
      }
      if (!reg.active[spec.kind]) {
        reg.active[spec.kind] = spec.id
      }
      writeModelRegistry(reg)

      this.progressCache.delete(id)
      this.onProgress({
        id,
        taskId,
        state: 'done',
        downloadedBytes: finalBytes,
        totalBytes: finalBytes,
        speedBps: 0,
        progress: 1
      })
      return { ok: true, snapshot: this.getSnapshot() }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      this.emitProgress({
        id,
        state: 'error',
        downloadedBytes: 0,
        totalBytes: spec.approxBytes,
        speedBps: 0,
        progress: 0,
        error: errMsg
      })
      return { ok: false, error: errMsg, snapshot: this.getSnapshot() }
    } finally {
      this.activeDownloads.delete(id)
    }
  }

  enqueueDownload(id: string): { ok: boolean; taskIds: string[]; error?: string; snapshot: ModelManagerSnapshot } {
    const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === id)
    if (!spec) {
      return { ok: false, taskIds: [], error: `Unknown model id: ${id}`, snapshot: this.getSnapshot() }
    }

    const dir = resolveModelsDir()
    mkdirSync(dir, { recursive: true })
    const engine = this.ensureDownloadEngine()
    engine.updateNetworkSettings(this.buildEngineNetworkSettings())

    const taskIds: string[] = []
    if (spec.bundleFiles && spec.bundleFiles.length > 0) {
      const bundleDir = join(dir, spec.id)
      mkdirSync(bundleDir, { recursive: true })
      for (const bf of spec.bundleFiles) {
        const finalPath = join(bundleDir, bf.filename)
        if (existsSync(finalPath)) {
          // 已有完整子文件直接保留复用，免除重复下载
          if (!bf.sha256) continue
          try {
            const st = statSync(finalPath)
            if (st.size > 0 && (!bf.approxBytes || st.size === bf.approxBytes)) continue
          } catch {
            // 落入重新入队
          }
        }
        const { url, hasCustomBase } = this.resolveDownloadUrlForPath(bf.hfPath, bf.filename)
        if (!isAllowedModelUrl(url, hasCustomBase)) {
          return {
            ok: false,
            taskIds: [],
            error: `Blocked untrusted model URL: ${url}`,
            snapshot: this.getSnapshot()
          }
        }
        const task = engine.enqueue({
          id: `local_model:${spec.id}:${bf.filename}`,
          kind: 'local_ai_model',
          modelId: spec.id,
          label: `${spec.name} · ${bf.filename}`,
          url,
          targetPath: finalPath,
          filename: bf.filename,
          expectedSha256: bf.sha256,
          approxBytes: bf.approxBytes,
          allowLocalhost: hasCustomBase,
          sendHfToken: false
        })
        taskIds.push(task.id)
      }

      if (taskIds.length === 0) {
        // 所有子文件已存在磁盘，直接启动校验登记流程
        if (!this.activeDownloads.has(id)) {
          const p = this.runDownloadModelInternal(spec, [])
          this.activeDownloads.set(id, p)
        }
        return { ok: true, taskIds: [], snapshot: this.getSnapshot() }
      }
    } else {
      const { url, hasCustomBase } = this.resolveDownloadUrl(spec)
      if (!isAllowedModelUrl(url, hasCustomBase)) {
        return {
          ok: false,
          taskIds: [],
          error: `Blocked untrusted model URL: ${url}`,
          snapshot: this.getSnapshot()
        }
      }
      const targetPath = join(dir, spec.filename)
      const task = engine.enqueue({
        id: `local_model:${spec.id}`,
        kind: 'local_ai_model',
        modelId: spec.id,
        label: spec.name,
        url,
        targetPath,
        filename: spec.filename,
        expectedSha256: spec.expectedSha256,
        approxBytes: spec.approxBytes,
        allowLocalhost: hasCustomBase,
        sendHfToken: false
      })
      taskIds.push(task.id)
    }

    if (!this.activeDownloads.has(id)) {
      const p = this.runDownloadModelInternal(spec, taskIds)
      this.activeDownloads.set(id, p)
    }
    return { ok: true, taskIds, snapshot: this.getSnapshot() }
  }

  async downloadModel(id: string): Promise<{ ok: boolean; paused?: boolean; error?: string; snapshot: ModelManagerSnapshot }> {
    const existing = this.activeDownloads.get(id)
    if (existing) {
      return await existing
    }
    const enq = this.enqueueDownload(id)
    if (!enq.ok) {
      return { ok: false, error: enq.error, snapshot: enq.snapshot }
    }
    const active = this.activeDownloads.get(id)
    if (!active) {
      return { ok: true, snapshot: this.getSnapshot() }
    }
    return await active
  }

  pauseDownload(id?: string): { ok: boolean; paused: number; snapshot: ModelManagerSnapshot } {
    const engine = this.ensureDownloadEngine()
    const clean = (id || '').trim()
    let paused = 0
    if (!clean) {
      paused = engine.pauseAll()
    } else if (engine.getTask(clean)) {
      paused = engine.pauseTask(clean) ? 1 : 0
    } else {
      const ids = this.getTaskIdsForModel(clean, engine.getQueueState())
      for (const tid of ids) {
        if (engine.pauseTask(tid)) paused++
      }
    }
    return { ok: true, paused, snapshot: this.getSnapshot() }
  }

  resumeDownload(id?: string): { ok: boolean; resumed: number; error?: string; snapshot: ModelManagerSnapshot } {
    const engine = this.ensureDownloadEngine()
    engine.updateNetworkSettings(this.buildEngineNetworkSettings())
    const clean = (id || '').trim()
    if (!clean) {
      const q = engine.getQueueState()
      const targetModels = new Set<string>()
      for (const t of q.tasks) {
        if (t.modelId && (t.state === 'paused' || t.state === 'failed')) {
          targetModels.add(t.modelId)
        }
      }
      const resumed = engine.resumeAll()
      for (const mid of targetModels) {
        const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === mid)
        if (!spec || this.activeDownloads.has(mid)) continue
        const tids = this.getTaskIdsForModel(mid, engine.getQueueState())
        if (tids.length > 0) {
          this.activeDownloads.set(mid, this.runDownloadModelInternal(spec, tids))
        }
      }
      return { ok: true, resumed, snapshot: this.getSnapshot() }
    }

    if (engine.getTask(clean)) {
      const t = engine.getTask(clean)!
      const ok = engine.resumeTask(clean)
      if (ok && t.modelId && !this.activeDownloads.has(t.modelId)) {
        const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === t.modelId)
        if (spec) {
          const tids = this.getTaskIdsForModel(spec.id, engine.getQueueState())
          this.activeDownloads.set(spec.id, this.runDownloadModelInternal(spec, tids))
        }
      }
      return { ok: true, resumed: ok ? 1 : 0, snapshot: this.getSnapshot() }
    }

    const q = engine.getQueueState()
    const modelTaskIds = this.getTaskIdsForModel(clean, q)
    const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === clean)
    if (!spec) {
      return { ok: false, resumed: 0, error: `Unknown model id: ${clean}`, snapshot: this.getSnapshot() }
    }
    if (modelTaskIds.length > 0) {
      let resumed = 0
      for (const tid of modelTaskIds) {
        if (engine.resumeTask(tid)) resumed++
      }
      if (resumed > 0 && !this.activeDownloads.has(clean)) {
        this.activeDownloads.set(clean, this.runDownloadModelInternal(spec, modelTaskIds))
      } else if (resumed === 0) {
        const enq = this.enqueueDownload(clean)
        return { ok: enq.ok, resumed: enq.taskIds.length, error: enq.error, snapshot: enq.snapshot }
      }
      return { ok: true, resumed, snapshot: this.getSnapshot() }
    }

    const enq = this.enqueueDownload(clean)
    return { ok: enq.ok, resumed: enq.taskIds.length, error: enq.error, snapshot: enq.snapshot }
  }

  cancelDownload(id: string): boolean {
    const engine = this.ensureDownloadEngine()
    const clean = (id || '').trim()
    if (!clean) return false
    if (engine.getTask(clean)) {
      return engine.cancelTask(clean)
    }
    const ids = this.getTaskIdsForModel(clean, engine.getQueueState())
    let canceled = false
    for (const tid of ids) {
      if (engine.cancelTask(tid)) canceled = true
    }
    this.progressCache.delete(clean)
    return canceled
  }

  cancelAllDownloads(): number {
    const engine = this.ensureDownloadEngine()
    const n = engine.cancelAll()
    this.progressCache.clear()
    return n
  }

  clearFinishedDownloads(): { ok: boolean; cleared: number; snapshot: ModelManagerSnapshot } {
    const engine = this.ensureDownloadEngine()
    const cleared = engine.clearFinishedTasks()
    return { ok: true, cleared, snapshot: this.getSnapshot() }
  }

  removeDownloadTask(taskId: string): { ok: boolean; removed: boolean; snapshot: ModelManagerSnapshot } {
    const engine = this.ensureDownloadEngine()
    const removed = engine.removeTask(taskId)
    return { ok: true, removed, snapshot: this.getSnapshot() }
  }

  async importLocalModel(id: string, sourceFilePath: string): Promise<{ ok: boolean; error?: string; snapshot: ModelManagerSnapshot }> {
    const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === id)
    if (!spec) {
      return { ok: false, error: `Unknown model id: ${id}`, snapshot: this.getSnapshot() }
    }
    if (!sourceFilePath || !existsSync(sourceFilePath)) {
      return { ok: false, error: 'Selected file does not exist', snapshot: this.getSnapshot() }
    }
    let tmpPartPath = ''
    try {
      const srcStat = statSync(sourceFilePath)
      if (!srcStat.isFile()) {
        return { ok: false, error: 'Selected path is not a regular file', snapshot: this.getSnapshot() }
      }
      if (srcStat.size <= 0) {
        return { ok: false, error: 'Selected model file is empty', snapshot: this.getSnapshot() }
      }
      const dir = resolveModelsDir()
      mkdirSync(dir, { recursive: true })
      const targetPath = join(dir, spec.filename)
      const samePath =
        normalizePathForCompare(sourceFilePath).toLowerCase() === normalizePathForCompare(targetPath).toLowerCase()
      let sha256 = ''
      let bytes = srcStat.size
      if (!samePath) {
        tmpPartPath = `${targetPath}.${process.pid}.${Date.now()}.part`
        copyFileSync(sourceFilePath, tmpPartPath)
        sha256 = await computeFileSha256(tmpPartPath)
        bytes = statSync(tmpPartPath).size
        renameSync(tmpPartPath, targetPath)
        tmpPartPath = ''
      } else {
        sha256 = await computeFileSha256(targetPath)
        bytes = statSync(targetPath).size
      }
      const reg = readModelRegistry()
      reg.mirror = this.mirror
      reg.installed[spec.id] = {
        id: spec.id,
        kind: spec.kind,
        filename: spec.filename,
        path: targetPath.replace(/\\/g, '/'),
        bytes,
        sha256,
        installedAt: new Date().toISOString()
      }
      if (!reg.active[spec.kind]) {
        reg.active[spec.kind] = spec.id
      }
      writeModelRegistry(reg)
      return { ok: true, snapshot: this.getSnapshot() }
    } catch (err) {
      if (tmpPartPath) {
        try {
          if (existsSync(tmpPartPath)) unlinkSync(tmpPartPath)
        } catch {
          // ignore temp cleanup error
        }
      }
      return { ok: false, error: err instanceof Error ? err.message : String(err), snapshot: this.getSnapshot() }
    }
  }

  activateModel(id: string): { ok: boolean; error?: string; snapshot: ModelManagerSnapshot } {
    const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === id)
    if (!spec) return { ok: false, error: `Unknown model id: ${id}`, snapshot: this.getSnapshot() }
    const reg = readModelRegistry()
    const rec = reg.installed[id]
    if (!rec || !existsSync(rec.path)) {
      return { ok: false, error: 'Model is not installed', snapshot: this.getSnapshot() }
    }
    reg.active[spec.kind] = id
    writeModelRegistry(reg)
    return { ok: true, snapshot: this.getSnapshot() }
  }

  deleteModel(id: string): { ok: boolean; error?: string; snapshot: ModelManagerSnapshot } {
    this.cancelDownload(id)
    const reg = readModelRegistry()
    const rec = reg.installed[id]
    if (rec && existsSync(rec.path)) {
      const resolvedRoot = resolve(resolveModelsDir())
      const resolvedTarget = resolve(rec.path)
      if (isPathStrictlyInsideDir(resolvedRoot, resolvedTarget)) {
        try {
          const st = lstatSync(resolvedTarget)
          if (!st.isSymbolicLink()) {
            if (st.isDirectory()) {
              rmSync(resolvedTarget, { recursive: true, force: true })
            } else if (st.isFile()) {
              unlinkSync(resolvedTarget)
            }
          }
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err), snapshot: this.getSnapshot() }
        }
      }
    }
    delete reg.installed[id]
    for (const k of ALL_MODEL_KINDS) {
      if (reg.active[k] === id) {
        const fallback = Object.values(reg.installed).find((r) => r.kind === k)
        if (fallback) reg.active[k] = fallback.id
        else delete reg.active[k]
      }
    }
    writeModelRegistry(reg)
    return { ok: true, snapshot: this.getSnapshot() }
  }

  openModelsFolder(): boolean {
    const dir = resolveModelsDir()
    mkdirSync(dir, { recursive: true })
    void shell.openPath(dir)
    return true
  }

  async shutdown(): Promise<void> {
    if (this.dlEngine) {
      await this.dlEngine.shutdown()
    }
    this.activeDownloads.clear()
  }

  cancelAll(): void {
    this.cancelAllDownloads()
  }
}
