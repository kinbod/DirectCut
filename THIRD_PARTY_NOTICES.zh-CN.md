> **语言 / Languages**: [English](THIRD_PARTY_NOTICES.md) · **简体中文** · [日本語](THIRD_PARTY_NOTICES.ja.md) · [한국어](THIRD_PARTY_NOTICES.ko.md)

> **说明**：本简体中文译文仅供参考；如在解释上存在任何歧义，一律以[英文原版](THIRD_PARTY_NOTICES.md)为准。

# 第三方声明、依赖组件与 AI 模型许可

**DirectCut**（`GPL-3.0-or-later OR Commercial`）将核心软件许可与动态链接库、构建／运行时工具以及用户自行下载的本地 AI 模型权重相分离。

---

## 1. 上游灵感来源与 `.room` 生态

- **Editroom**（`https://github.com/robbietilton/Editroom`，由 Robbie Tilton 创建）— **MIT License**
  - 启发了 `.room` 单文件工程交换范式、剪辑交互体验理念以及 AI 工具接口层。DirectCut 的净室（Clean-Room）C++20/WebGPU 引擎保持对 `.room` 工程的双向无损兼容。

---

## 2. 动态链接音视频引擎 — FFmpeg 9.1（GNU LGPL v3.0）

- **组件**：FFmpeg 共享库（`avcodec-63.dll`、`avdevice-63.dll`、`avfilter-12.dll`、`avformat-63.dll`、`avutil-61.dll`、`swresample-7.dll`、`swscale-10.dll`）
- **许可证**：**GNU Lesser General Public License v3.0 (GNU LGPL v3.0)**
- **构建配置（`ffmpeg-n9.1-latest-win64-lgpl-shared`）**：
  - 经验证的构建参数包含 `--enable-shared --enable-version3`，并**明确排除了** `--enable-gpl`、`libx264`、`libx265`、`libxvid`、`libfdk-aac` 以及 `--enable-nonfree`。
- **分发与用户替换权利（LGPL v3 第 4 条）**：
  - FFmpeg DLL 放置于 `app.asar` **外部**的 `resources/native/` 目录中，并在 `resources/licenses/ffmpeg-lgpl/LICENSE.txt` 附带完整的 LGPL v3 许可正文。用户可自由检查或替换兼容的 FFmpeg 共享库。
  - **对应的 FFmpeg 源代码**：
    - 上游源码：https://github.com/FFmpeg/FFmpeg（标签 `n9.1`）
    - 可复现构建脚本与精确发行归档（`ffmpeg-n9.1-latest-win64-lgpl-shared-9.1.zip`）：https://github.com/FFmpeg-Builds/FFmpeg-Builds

---

## 3. 随附 / 链接的原生与前端开源库

| 组件 | 用途 | 许可证 | 源码 / 仓库 |
|---|---|---|---|
| **wgpu-native** | 跨平台 WebGPU（`DX12` / `Vulkan` / `Metal`）C API 与 WGSL 着色器执行 | **MIT OR Apache-2.0** | https://github.com/gfx-rs/wgpu-native |
| **nlohmann/json** | 仅头文件 C++ JSON 序列化（`.room` / `.dcut` / MCP 载荷） | **MIT License** | https://github.com/nlohmann/json |
| **miniaudio** | 低延迟音频回放时钟与 WASAPI/CoreAudio/ALSA I/O | **MIT-0 / Public Domain** | https://github.com/mackron/miniaudio |
| **Electron / React / Vite / TypeScript** | 桌面应用外壳与 UI 渲染器 | **MIT License** | https://www.electronjs.org / https://react.dev |

> **前端渲染合规性**：DirectCut 不使用任何专有或按席位收费的视频渲染框架（不含 Remotion 或类似设有商业门槛的依赖）。所有时间轴回放、特效、转场与专业文字动效均在我们自研的 C++20 + WGSL + FFmpeg `libavfilter`/`libass` 技术栈上本地执行。

---

## 4. 可选本地 AI 模型与推理运行时（代码 / 权重分离）

DirectCut 的**安装包与源码仓库均零捆绑 AI 模型权重，亦零捆绑 ONNX Runtime 二进制文件**。当用户在 **设置 → 模型（Settings → Models）** 中（或通过 `model_manager`）触发按需下载时，权重将直接从其上游 HuggingFace / `hf-mirror` 仓库拉取至用户的本地缓存目录（Windows 下为 `%LOCALAPPDATA%\DirectCut\Models`）。

每项第三方模型权重及可选运行时库均**严格受其各自上游许可证的约束**，独立于 DirectCut 的软件许可之外：

| 模型 ID | 文件名 | 类别 | 上游仓库 | 上游许可证 |
|---|---|---|---|---|
| `whisper-tiny` | `ggml-tiny.bin` | 语音识别 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-base` | `ggml-base.bin` | 语音识别 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-small` | `ggml-small.bin` | 语音识别 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-large-v3-turbo-q5` | `ggml-large-v3-turbo-q5_0.bin` | 语音识别 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `onnx-yunet-face` | `face_detection_yunet_2023mar.onnx` | 人脸检测（ONNX） | https://huggingface.co/opencv/face_detection_yunet | **MIT License** |
| `onnx-clip-vit-b32-visual` | `clip-vit-b32-visual-int8.onnx` | 视觉语义（ONNX） | https://huggingface.co/Qdrant/clip-ViT-B-32-vision | **MIT License** |
| `onnx-aesthetic-v2` | `aesthetic_scorer_mlp.onnx` | 美学评分（ONNX） | https://huggingface.co/shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE | **MIT (Code) / Upstream Model Card** |
| `silero-vad` | `silero_vad.onnx` | 语音活动检测 VAD（ONNX） | https://huggingface.co/onnx-community/silero-vad | **MIT License** |
| `onnx-modnet-portrait` | `modnet_photographic_portrait_matting.onnx` | 人像抠图（ONNX） | https://huggingface.co/Xenova/modnet | **Apache-2.0 License** |
| `sherpa-sensevoice-small-int8` | `sherpa-sensevoice-small-int8/`（`model.int8.onnx` + `tokens.txt`） | 多语种语音识别 ASR（`sherpa-onnx` / SenseVoice） | https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17 | **Apache-2.0 / FunASR Model License** |
| `sherpa-paraformer-zh-int8` | `sherpa-paraformer-zh-int8/`（`model.int8.onnx` + `tokens.txt`） | 中英语音识别 ASR（`sherpa-onnx` / Paraformer） | https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2024-03-09 | **Apache-2.0 / FunASR Model License** |
| **ONNX Runtime** *（用户自行提供）* | `onnxruntime.dll` / `libonnxruntime` | 神经网络推理运行时 | https://github.com/microsoft/onnxruntime | **MIT License** |
| **sherpa-onnx C-API** *（用户自行提供）* | `sherpa-onnx-c-api.dll` / `libsherpa-onnx-c-api` | 离线语音识别推理运行时 | https://github.com/k2-fsa/sherpa-onnx | **Apache-2.0 License** |

> 使用可选本地 AI 模型从事商业生产的用户，须自行负责查阅并遵守对应上游 Model Card 的条款（尤其是基于特定数据集训练衍生的权重，例如 `onnx-aesthetic-v2`）。
