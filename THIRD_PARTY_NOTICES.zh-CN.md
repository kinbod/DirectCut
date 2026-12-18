> **语言 / Languages**: [English](THIRD_PARTY_NOTICES.md) · **简体中文** · [日本語](THIRD_PARTY_NOTICES.ja.md) · [한국어](THIRD_PARTY_NOTICES.ko.md)

> **说明**：本简体中文译文仅供参考；如在解释上存在任何歧义，一律以[英文原版](THIRD_PARTY_NOTICES.md)为准。

# 第三方声明、依赖组件、外挂 AI 引擎与模型许可

**DirectCut**（`GPL-3.0-or-later OR Commercial`）将核心软件许可与动态链接库、外挂 AI 制片引擎、构建／运行时工具以及用户自行下载的本地 AI 模型权重严格分离。

---

## 1. 上游灵感来源与 `.room` 生态

- **Editroom**（`https://github.com/robbietilton/Editroom`，由 Robbie Tilton 创建）— **MIT License**
  - 启发了 `.room` 单文件工程交换范式、剪辑交互体验理念以及 AI 工具接口层。DirectCut 的净室（Clean-Room）C++20/WebGPU 引擎保持对 `.room`、`.dcut` 与 `.dstudio` 工程的双向无损兼容。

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
| **nlohmann/json** | 仅头文件 C++ JSON 序列化（`.room` / `.dcut` / `.dstudio` / MCP 载荷） | **MIT License** | https://github.com/nlohmann/json |
| **miniaudio** | 低延迟音频回放时钟与 WASAPI/CoreAudio/ALSA I/O | **MIT-0 / Public Domain** | https://github.com/mackron/miniaudio |
| **Electron / React / Vite / TypeScript** | 桌面应用外壳与 UI 渲染器 | **MIT License** | https://www.electronjs.org / https://react.dev |

> **前端渲染合规性**：DirectCut 不使用任何专有或按席位收费的视频渲染框架（不含 Remotion 或类似设有商业门槛的依赖）。所有时间轴回放、特效、转场与专业文字动效均在我们自研的 C++20 + WGSL + FFmpeg `libavfilter`/`libass` 技术栈上本地执行。

---

## 4. 可选本地剪辑 AI 模型与推理运行时（代码 / 权重分离）

DirectCut 的**安装包与源码仓库均零捆绑 AI 模型权重，亦零捆绑 ONNX Runtime / sherpa-onnx 二进制文件**。当用户在 **设置 → 模型（Settings → Models）** 中（或通过 `model_manager`）触发按需下载时，权重将直接从其上游 Hugging Face / 用户自选镜像仓库拉取至用户的本地缓存目录（Windows 下为 `%LOCALAPPDATA%\DirectCut\Models`）。

每项第三方模型权重及可选运行时库均**严格受其各自上游许可证的约束**，独立于 DirectCut 的软件许可之外：

| 模型 / 运行时 ID | 文件名 / Bundle | 类别 | 上游仓库 | 上游许可证 |
|---|---|---|---|---|
| `whisper-tiny` / `base` / `small` / `large-v3-turbo-q5` | `ggml-*.bin` | 语音识别 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `onnx-yunet-face` | `face_detection_yunet_2023mar.onnx` | 人脸检测（ONNX） | https://huggingface.co/opencv/face_detection_yunet | **MIT License** |
| `onnx-clip-vit-b32-visual` | `clip-vit-b32-visual-int8.onnx` | 视觉语义（ONNX） | https://huggingface.co/Qdrant/clip-ViT-B-32-vision | **MIT License** |
| `onnx-aesthetic-v2` | `aesthetic_scorer_mlp.onnx` | 美学评分（ONNX） | https://huggingface.co/shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE | **MIT (Code) / Upstream Model Card** |
| `silero-vad` | `silero_vad.onnx` | 语音活动检测 VAD（ONNX） | https://huggingface.co/onnx-community/silero-vad | **MIT License** |
| `onnx-modnet-portrait` | `modnet_photographic_portrait_matting.onnx` | 人像抠图（ONNX） | https://huggingface.co/Xenova/modnet | **Apache-2.0 License** |
| `sherpa-sensevoice-small-int8` | `sherpa-sensevoice-small-int8/` | 多语种语音识别 ASR（`sherpa-onnx`） | https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17 | **Apache-2.0 / FunASR Model License** |
| `sherpa-paraformer-zh-int8` | `sherpa-paraformer-zh-int8/` | 中英语音识别 ASR（`sherpa-onnx`） | https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2024-03-09 | **Apache-2.0 / FunASR Model License** |
| `spleeter-2stems-fp16` | `spleeter_2stems_fp16.onnx` | 神经人声/伴奏分离（ONNX） | https://huggingface.co/onnx-community/spleeter-2stems | **MIT License** |
| `slimsam-77-uniform` | Encoder + Decoder ONNX 套件 | 交互式目标抠图（ONNX） | https://huggingface.co/Xenova/slimsam-77-uniform | **Apache-2.0 License** |
| `kokoro-82m-v1.0` | `model_quantized.onnx` + `voices-v1.0.bin` | 神经文本转语音（ONNX） | https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX | **Apache-2.0 License** |
| `chatterbox-turbo` / `pocket-tts` | 多文件 ONNX 套件 | 零样本音色克隆 / TTS | 上游 Hugging Face（`ResembleAI` / `Kyutai` ONNX 导出） | **MIT / CC-BY-4.0（详见各 Model Card）** |
| **ONNX Runtime / DirectML** *（用户自行提供）* | `onnxruntime.dll` / `onnxruntime_dml.dll` | 神经网络推理运行时 | https://github.com/microsoft/onnxruntime | **MIT License** |
| **sherpa-onnx C-API** *（用户自行提供）* | `sherpa-onnx-c-api.dll` | 离线语音识别推理运行时 | https://github.com/k2-fsa/sherpa-onnx | **Apache-2.0 License** |

---

## 5. 外挂 AI 制片引擎（Tela）与生成式模型仓库（不捆绑、不再分发）

自 **DirectCut `v2.0.0`** 起，单应用整合了由外部 **Tela** 推理引擎（`tela.exe`）驱动的 AI 制片（生图、生视频、超分与实时预览）工作台。

> **零捆绑与不再分发声明**：DirectCut 的安装包、便携版可执行文件与源码仓库**不包含、不捆绑且不再分发** `tela.exe`、可选 `tela_w4a4` DLL 或任何扩散/超分大模型权重文件。DirectCut 仅作为**客户端本地下载与环境管理工具**：只有在用户在界面明示查阅并确认对应上游许可之后，DirectCut 才直接从官方 GitHub / Hugging Face 源（或用户自选镜像源）将文件下载至用户本机，或零拷贝接管用户本机已有目录。外部 AI 智能体通过 `manage_engine` MCP 工具发起操作时，不可代替用户静默接受许可。

### 5.1 外挂推理引擎

| 组件 | 上游仓库 | 许可证 | 获取与运行方式 |
|---|---|---|---|
| **Tela**（`tela.exe` 及可选 `tela_w4a4-*.dll`） | https://github.com/sfumato-ai/tela | **Business Source License 1.1 (`BUSL-1.1`)** — 详见 [LICENSE](https://github.com/sfumato-ai/tela/blob/main/LICENSE) | 用户在 **设置 → AI 引擎（Tela）** 确认许可后直接从 GitHub Releases 下载（经 `SHA256SUMS.txt` 校验）或接管本机已有安装；作为独立外部子进程运行 |

### 5.2 用户自行下载的 Hugging Face 扩散 / 超分 / 预览模型仓库

DirectCut 仅随包附带轻量元数据清单（`resources/engines/tela-catalog.json`），记录上游仓库路径、文件名、SHA-256 摘要与许可链接。以下各模型仓库均独立受其各自上游许可证 / Model Card 约束：

| 仓库家族 | 官方 Hugging Face 仓库 | 覆盖能力 | 上游许可参考 |
|---|---|---|---|
| **`Comfy-Org/*`** | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3)<br>[Comfy-Org/MiniMax-H3-Image](https://huggingface.co/Comfy-Org/MiniMax-H3-Image)<br>[Comfy-Org/RelayVSR](https://huggingface.co/Comfy-Org/RelayVSR)<br>[Comfy-Org/SeedVR2](https://huggingface.co/Comfy-Org/SeedVR2) | MiniMax H3 FL2VA / Ref2VA 视频底模、Qwen3VL-32B 文本编码器、视频/音频 VAE、Turbo 与 Flex LoRA、Fun ControlNet Union、MiniMax H3 Image、RelayVSR 2×/4× 与 SeedVR2 3B/7B/7B-Sharp 超分 | MiniMax H3 Community License（`MiniMax-H3-*`）· **Apache-2.0**（`RelayVSR`、`SeedVR2`），详见各 HF Model Card |
| **`sfumato-ai/*`** | [sfumato-ai/MiniMax-H3-NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)<br>[sfumato-ai/MiniMax-H3-INT4](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4)<br>[sfumato-ai/Viggle-Remake-NVFP4](https://huggingface.co/sfumato-ai/Viggle-Remake-NVFP4)<br>[sfumato-ai/Viggle-Remake-INT4](https://huggingface.co/sfumato-ai/Viggle-Remake-INT4)<br>[sfumato-ai/TAEH3](https://huggingface.co/sfumato-ai/TAEH3) | Blackwell `sm_120` NVFP4 与低显存 INT4 量化 H3 底模、Viggle-Remake 角色替换/编辑模型、TAEH3（约 10 MB）实时潜空间预览解码器 | MiniMax H3 Community License（`MiniMax-H3-*`）· 上游 Viggle-Remake 条款（`Viggle-Remake-*`）· **MIT License**（`TAEH3`） |
| **`FastVideo/*`** | [FastVideo/FastH3-Omni-Comfy](https://huggingface.co/FastVideo/FastH3-Omni-Comfy) | FastH3 OmniRef 8 步极速参考与动作驱动底模 | **Apache-2.0 License**（同时遵守基座模型条款） |
| **`Lakonik/*`** | [Lakonik/pi-H3](https://huggingface.co/Lakonik/pi-H3) | `pi-H3 1.5` 4 步 / 2 步 DWD 极速适配器权重 | 上游 `Lakonik/pi-H3` Model Card 许可 |
| **`ideogram-ai/*`** | [ideogram-ai/Ideogram-4.6-dev-Comfy](https://huggingface.co/ideogram-ai/Ideogram-4.6-dev-Comfy) | Ideogram 4.6 dev 商业级生图与指令编辑（含 `qwen3vl_8b`、`flux2-vae` 及可选 Magic Prompt LoRA） | Ideogram 4.6 Dev Model License（详见 HF Model Card） |
| **用户自行提供的本地权重** | 本地导入 / 用户自定义地址 | `minimax_h3_latent_upscaler_3d_conv_v1_bf16`（3D 潜空间超分器）及社区/自训 LoRA | 遵循用户所选对应上游仓库的原始许可条款 |

> 使用 Tela 或任何可选本地 AI 模型从事商业生产的用户，须自行负责查阅并遵守对应上游许可条款（包括 Tela 的 `BUSL-1.1` 营收与托管服务限制，以及各 Hugging Face Model Card 的具体约定）。
