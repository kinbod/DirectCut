// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { app, shell } from 'electron'
import { createHash } from 'crypto'
import {
  copyFileSync,
  createReadStream,
  createWriteStream,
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
import { getNativeAddon, getOnnxRuntimeStatusSafe } from './nativeBridge'

export type ModelKind =
  | 'whisper'
  | 'face_onnx'
  | 'vision_onnx'
  | 'aesthetic_onnx'
  | 'vad_onnx'
  | 'matting_onnx'
  | 'interactive_matte_onnx'
  | 'enhance_onnx'
  | 'audio_sep_onnx'
  | 'stem_onnx'
  | 'tts_onnx'
  | 'tts_clone_onnx'
export type ModelMirrorMode = 'official' | 'hf-mirror'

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

export interface ModelBundleFileSpec {
  filename: string
  hfPath: string
  approxBytes: number
  sha256?: string
}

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

export interface ModelDownloadProgress {
  id: string
  state: 'downloading' | 'verifying' | 'done' | 'cancelled' | 'error'
  downloadedBytes: number
  totalBytes: number
  speedBps: number
  progress: number
  error?: string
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

async function computeFileSha256(filePath: string): Promise<string> {
  return await new Promise((resolvePromise, reject) => {
    const hash = createHash('sha256')
    const rs = createReadStream(filePath)
    rs.on('data', (chunk) => hash.update(chunk))
    rs.on('error', reject)
    rs.on('end', () => resolvePromise(hash.digest('hex')))
  })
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

function isSafeRedirectedModelUrl(urlStr: string, hasCustomBase: boolean): boolean {
  try {
    const u = new URL(urlStr)
    if (u.protocol === 'https:') return true
    if (
      hasCustomBase &&
      u.protocol === 'http:' &&
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]')
    ) {
      return true
    }
    return false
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

export class DesktopModelManager {
  private mirror: ModelMirrorMode
  private customOnnxRuntimePath?: string
  private activeDownloads = new Map<string, { ac: AbortController; progress: ModelDownloadProgress }>()
  private onProgress: (ev: ModelDownloadProgress) => void

  constructor(onProgress: (ev: ModelDownloadProgress) => void) {
    this.onProgress = onProgress
    const prefs = loadModelPrefs()
    this.mirror = prefs.mirror
    this.customOnnxRuntimePath = prefs.onnxRuntimePath
    if (this.customOnnxRuntimePath && !getBrandEnv('ONNXRUNTIME_DLL') && isValidOnnxLibFile(this.customOnnxRuntimePath)) {
      // Set env synchronously; native setOnnxRuntimeDll is applied once ensureNativeAddonAsync() settles.
      process.env.DIRECTCUT_ONNXRUNTIME_DLL = this.customOnnxRuntimePath
    }
  }

  getCustomOnnxRuntimePath(): string | undefined {
    return this.customOnnxRuntimePath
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

    let totalBytes = 0
    const items: ModelListItem[] = BUILTIN_MODEL_CATALOG.map((spec) => {
      const rec = reg.installed[spec.id]
      const installed = Boolean(rec && existsSync(rec.path))
      if (installed && rec) totalBytes += rec.bytes
      const dl = this.activeDownloads.get(spec.id)?.progress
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
      items
    }
  }

  setMirror(mirror: ModelMirrorMode): ModelManagerSnapshot {
    this.mirror = mirror === 'hf-mirror' ? 'hf-mirror' : 'official'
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

  private async streamDownloadToPart(
    url: string,
    hasCustomBase: boolean,
    tmpPath: string,
    ac: AbortController,
    onChunkBytes: (deltaBytes: number, headerContentLen: number) => void
  ): Promise<{ downloadedBytes: number; sha256: string }> {
    const resp = await fetch(url, {
      signal: ac.signal,
      redirect: 'follow',
      headers: { 'User-Agent': `${BRAND_NAME}/1.5.0` }
    })
    if (!resp.ok || !resp.body) {
      throw new Error(`HTTP ${resp.status}`)
    }
    if (resp.url && !isSafeRedirectedModelUrl(resp.url, hasCustomBase)) {
      try {
        await resp.body.cancel()
      } catch {
        // ignore body cancel error
      }
      throw new Error(`Blocked insecure redirect URL: ${resp.url}`)
    }
    const contentType = (resp.headers.get('content-type') || '').toLowerCase()
    if (contentType.includes('text/html')) {
      try {
        await resp.body.cancel()
      } catch {
        // ignore body cancel error
      }
      throw new Error('Unexpected HTML error page received instead of model binary')
    }
    const headerLen = Number(resp.headers.get('content-length') || 0)
    const hash = createHash('sha256')
    const out = createWriteStream(tmpPath)
    let writeErr: Error | null = null
    out.on('error', (e) => {
      if (!writeErr) writeErr = e instanceof Error ? e : new Error(String(e))
    })
    const reader = resp.body.getReader()
    let downloadedBytes = 0

    try {
      while (true) {
        if (writeErr) throw writeErr
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        if (writeErr) throw writeErr
        const buf = Buffer.from(value)
        hash.update(buf)
        if (!out.write(buf)) {
          await new Promise<void>((res, rej) => {
            if (writeErr) {
              rej(writeErr)
              return
            }
            const onDrain = (): void => {
              out.off('error', onErr)
              out.off('close', onClose)
              res()
            }
            const onErr = (err: Error): void => {
              out.off('drain', onDrain)
              out.off('close', onClose)
              rej(err)
            }
            const onClose = (): void => {
              out.off('drain', onDrain)
              out.off('error', onErr)
              rej(writeErr || new Error('Output stream closed unexpectedly'))
            }
            out.once('drain', onDrain)
            out.once('error', onErr)
            out.once('close', onClose)
          })
        }
        downloadedBytes += buf.byteLength
        onChunkBytes(buf.byteLength, headerLen)
      }
    } finally {
      if (writeErr || out.destroyed) {
        out.destroy()
      } else {
        await new Promise<void>((res) => {
          const doneClose = (): void => {
            out.off('finish', doneClose)
            out.off('error', doneClose)
            out.off('close', doneClose)
            res()
          }
          out.once('finish', doneClose)
          out.once('error', doneClose)
          out.once('close', doneClose)
          out.end()
        })
      }
    }

    if (writeErr) throw writeErr
    if (ac.signal.aborted) throw new Error('CANCELLED')
    if (downloadedBytes <= 0) throw new Error('Downloaded model file is empty')
    return { downloadedBytes, sha256: hash.digest('hex') }
  }

  private emitProgress(ev: ModelDownloadProgress): void {
    const slot = this.activeDownloads.get(ev.id)
    if (slot) slot.progress = ev
    this.onProgress(ev)
  }

  async downloadModel(id: string): Promise<{ ok: boolean; error?: string; snapshot: ModelManagerSnapshot }> {
    const spec = BUILTIN_MODEL_CATALOG.find((m) => m.id === id)
    if (!spec) {
      return { ok: false, error: `Unknown model id: ${id}`, snapshot: this.getSnapshot() }
    }
    if (this.activeDownloads.has(id)) {
      return { ok: false, error: 'Model is already downloading', snapshot: this.getSnapshot() }
    }

    const dir = resolveModelsDir()
    mkdirSync(dir, { recursive: true })

    // Multi-file atomic bundle download path
    if (spec.bundleFiles && spec.bundleFiles.length > 0) {
      const resolvedFiles = spec.bundleFiles.map((bf) => {
        const { url, hasCustomBase } = this.resolveDownloadUrlForPath(bf.hfPath, bf.filename)
        return { bf, url, hasCustomBase }
      })
      for (const rf of resolvedFiles) {
        if (!isAllowedModelUrl(rf.url, rf.hasCustomBase)) {
          return { ok: false, error: `Blocked untrusted model URL: ${rf.url}`, snapshot: this.getSnapshot() }
        }
      }

      const bundleDir = join(dir, spec.id)
      const bundleDirExisted = existsSync(bundleDir)
      mkdirSync(bundleDir, { recursive: true })

      const ac = new AbortController()
      const approxTotal = spec.bundleFiles.reduce((sum, bf) => sum + (bf.approxBytes || 0), 0) || spec.approxBytes
      const initProg: ModelDownloadProgress = {
        id,
        state: 'downloading',
        downloadedBytes: 0,
        totalBytes: approxTotal,
        speedBps: 0,
        progress: 0
      }
      this.activeDownloads.set(id, { ac, progress: initProg })
      this.emitProgress(initProg)

      const stagedParts: Array<{ tmpPath: string; finalPath: string; filename: string; sha256: string; bytes: number }> = []
      const startedAt = Date.now()
      let cumulativeDownloaded = 0
      let lastEmit = 0

      try {
        for (const { bf, url, hasCustomBase } of resolvedFiles) {
          const finalPath = join(bundleDir, bf.filename)
          const tmpPath = `${finalPath}.${process.pid}.${Date.now()}.part`
          stagedParts.push({ tmpPath, finalPath, filename: bf.filename, sha256: '', bytes: 0 })
          const curEntry = stagedParts[stagedParts.length - 1]
          const res = await this.streamDownloadToPart(url, hasCustomBase, tmpPath, ac, (deltaBytes) => {
            cumulativeDownloaded += deltaBytes
            const now = Date.now()
            if (now - lastEmit >= 120) {
              lastEmit = now
              const elapsedSec = Math.max(0.05, (now - startedAt) / 1000)
              const estTotal = Math.max(approxTotal, cumulativeDownloaded)
              this.emitProgress({
                id,
                state: 'downloading',
                downloadedBytes: cumulativeDownloaded,
                totalBytes: estTotal,
                speedBps: Math.round(cumulativeDownloaded / elapsedSec),
                progress: estTotal > 0 ? Math.min(0.98, cumulativeDownloaded / estTotal) : 0.5
              })
            }
          })
          if (bf.sha256 && res.sha256.toLowerCase() !== bf.sha256.toLowerCase()) {
            throw new Error(`SHA-256 mismatch for ${bf.filename} (got ${res.sha256.slice(0, 12)}…)`)
          }
          curEntry.sha256 = res.sha256
          curEntry.bytes = res.downloadedBytes
        }

        this.emitProgress({
          id,
          state: 'verifying',
          downloadedBytes: cumulativeDownloaded,
          totalBytes: cumulativeDownloaded || approxTotal,
          speedBps: 0,
          progress: 0.99
        })

        const manifestHash = createHash('sha256')
        let finalBytes = 0
        for (const st of stagedParts) {
          renameSync(st.tmpPath, st.finalPath)
          const fsz = statSync(st.finalPath).size
          finalBytes += fsz
          manifestHash.update(`${st.filename}:${st.sha256}\n`)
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

        this.activeDownloads.delete(id)
        this.onProgress({
          id,
          state: 'done',
          downloadedBytes: finalBytes,
          totalBytes: finalBytes,
          speedBps: 0,
          progress: 1
        })
        return { ok: true, snapshot: this.getSnapshot() }
      } catch (err) {
        for (const st of stagedParts) {
          try {
            if (existsSync(st.tmpPath)) unlinkSync(st.tmpPath)
          } catch {
            // ignore cleanup failure
          }
        }
        if (!bundleDirExisted) {
          try {
            if (existsSync(bundleDir) && readdirSync(bundleDir).length === 0) {
              rmSync(bundleDir, { recursive: true, force: true })
            }
          } catch {
            // ignore cleanup failure
          }
        }
        const isCancelled =
          ac.signal.aborted || (err instanceof Error && (err.name === 'AbortError' || err.message === 'CANCELLED'))
        const errMsg = isCancelled ? 'Download cancelled' : err instanceof Error ? err.message : String(err)
        this.activeDownloads.delete(id)
        this.onProgress({
          id,
          state: isCancelled ? 'cancelled' : 'error',
          downloadedBytes: 0,
          totalBytes: approxTotal,
          speedBps: 0,
          progress: 0,
          error: isCancelled ? undefined : errMsg
        })
        return { ok: false, error: errMsg, snapshot: this.getSnapshot() }
      }
    }

    const { url, hasCustomBase } = this.resolveDownloadUrl(spec)
    if (!isAllowedModelUrl(url, hasCustomBase)) {
      return { ok: false, error: `Blocked untrusted model URL: ${url}`, snapshot: this.getSnapshot() }
    }

    const targetPath = join(dir, spec.filename)
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.part`

    const ac = new AbortController()
    const initProg: ModelDownloadProgress = {
      id,
      state: 'downloading',
      downloadedBytes: 0,
      totalBytes: spec.approxBytes,
      speedBps: 0,
      progress: 0
    }
    this.activeDownloads.set(id, { ac, progress: initProg })
    this.emitProgress(initProg)

    try {
      const startedAt = Date.now()
      let downloadedBytes = 0
      let totalBytes = spec.approxBytes
      let lastEmit = 0

      const dl = await this.streamDownloadToPart(url, hasCustomBase, tmpPath, ac, (deltaBytes, headerLen) => {
        if (headerLen > 0) totalBytes = headerLen
        downloadedBytes += deltaBytes
        const now = Date.now()
        if (now - lastEmit >= 120) {
          lastEmit = now
          const elapsedSec = Math.max(0.05, (now - startedAt) / 1000)
          this.emitProgress({
            id,
            state: 'downloading',
            downloadedBytes,
            totalBytes,
            speedBps: Math.round(downloadedBytes / elapsedSec),
            progress: totalBytes > 0 ? Math.min(0.99, downloadedBytes / totalBytes) : 0.5
          })
        }
      })

      this.emitProgress({
        id,
        state: 'verifying',
        downloadedBytes: dl.downloadedBytes,
        totalBytes: dl.downloadedBytes || totalBytes,
        speedBps: 0,
        progress: 0.99
      })

      const sha256 = dl.sha256
      if (spec.expectedSha256 && sha256.toLowerCase() !== spec.expectedSha256.toLowerCase()) {
        throw new Error(`SHA-256 mismatch (got ${sha256.slice(0, 12)}…)`)
      }

      renameSync(tmpPath, targetPath)
      const finalBytes = statSync(targetPath).size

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

      this.activeDownloads.delete(id)
      this.onProgress({
        id,
        state: 'done',
        downloadedBytes: finalBytes,
        totalBytes: finalBytes,
        speedBps: 0,
        progress: 1
      })
      return { ok: true, snapshot: this.getSnapshot() }
    } catch (err) {
      try {
        if (existsSync(tmpPath)) unlinkSync(tmpPath)
      } catch {
        // ignore cleanup failure
      }
      const isCancelled = ac.signal.aborted || (err instanceof Error && (err.name === 'AbortError' || err.message === 'CANCELLED'))
      const errMsg = isCancelled ? 'Download cancelled' : err instanceof Error ? err.message : String(err)
      this.activeDownloads.delete(id)
      this.onProgress({
        id,
        state: isCancelled ? 'cancelled' : 'error',
        downloadedBytes: 0,
        totalBytes: spec.approxBytes,
        speedBps: 0,
        progress: 0,
        error: isCancelled ? undefined : errMsg
      })
      return { ok: false, error: errMsg, snapshot: this.getSnapshot() }
    }
  }

  cancelDownload(id: string): boolean {
    const slot = this.activeDownloads.get(id)
    if (!slot) return false
    slot.ac.abort()
    return true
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

  cancelAll(): void {
    for (const slot of this.activeDownloads.values()) {
      slot.ac.abort()
    }
    this.activeDownloads.clear()
  }
}
