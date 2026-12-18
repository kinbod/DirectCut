> **Languages**: **English** · [简体中文](THIRD_PARTY_NOTICES.zh-CN.md) · [日本語](THIRD_PARTY_NOTICES.ja.md) · [한국어](THIRD_PARTY_NOTICES.ko.md)

# Third-Party Notices, Dependencies, External AI Engines & Model Licenses

**DirectCut** (`GPL-3.0-or-later OR Commercial`) strictly separates its core software license from dynamically linked libraries, external AI production engines, build/runtime tools, and user-downloaded local AI model weights.

---

## 1. Upstream Inspiration & `.room` Ecosystem

- **Editroom** (`https://github.com/robbietilton/Editroom`, created by Robbie Tilton) — **MIT License**
  - Inspired the `.room` single-file project interchange paradigm, editing UX philosophy, and AI tool surface. DirectCut's clean-room C++20/WebGPU engine maintains lossless bidirectional `.room` project compatibility alongside `.dcut` and `.dstudio`.

---

## 2. Dynamically Linked Audio/Video Engine — FFmpeg 9.1 (GNU LGPL v3.0)

- **Component**: FFmpeg shared libraries (`avcodec-63.dll`, `avdevice-63.dll`, `avfilter-12.dll`, `avformat-63.dll`, `avutil-61.dll`, `swresample-7.dll`, `swscale-10.dll`)
- **License**: **GNU Lesser General Public License v3.0 (GNU LGPL v3.0)**
- **Build Profile (`ffmpeg-n9.1-latest-win64-lgpl-shared`)**:
  - Verified build flags include `--enable-shared --enable-version3` and **explicitly exclude** `--enable-gpl`, `libx264`, `libx265`, `libxvid`, `libfdk-aac`, and `--enable-nonfree`.
- **Distribution & User Replacement Rights (LGPL v3 Section 4)**:
  - FFmpeg DLLs are placed **outside** `app.asar` in `resources/native/`, alongside the verbatim LGPL v3 license text at `resources/licenses/ffmpeg-lgpl/LICENSE.txt`. Users may inspect or swap compatible FFmpeg shared libraries freely.
  - **Corresponding FFmpeg Source Code**:
    - Upstream source: https://github.com/FFmpeg/FFmpeg (tag `n9.1`)
    - Reproducible build recipes & exact release archive (`ffmpeg-n9.1-latest-win64-lgpl-shared-9.1.zip`): https://github.com/FFmpeg-Builds/FFmpeg-Builds

---

## 3. Bundled / Linked Native & Frontend Open-Source Libraries

| Component | Purpose | License | Source / Repository |
|---|---|---|---|
| **wgpu-native** | Cross-platform WebGPU (`DX12` / `Vulkan` / `Metal`) C API & WGSL shader execution | **MIT OR Apache-2.0** | https://github.com/gfx-rs/wgpu-native |
| **nlohmann/json** | Header-only C++ JSON serialization (`.room` / `.dcut` / `.dstudio` / MCP payloads) | **MIT License** | https://github.com/nlohmann/json |
| **miniaudio** | Low-latency audio playback clock & WASAPI/CoreAudio/ALSA I/O | **MIT-0 / Public Domain** | https://github.com/mackron/miniaudio |
| **Electron / React / Vite / TypeScript** | Desktop application shell & UI renderer | **MIT License** | https://www.electronjs.org / https://react.dev |

> **Frontend Rendering Compliance**: DirectCut uses zero proprietary or seat-gated video rendering frameworks (no Remotion or similar commercial-threshold dependencies). All timeline playback, effects, transitions, and pro text animations execute locally on our own C++20 + WGSL + FFmpeg `libavfilter`/`libass` stack.

---

## 4. Optional Local NLE AI Models & Inference Runtimes (Code / Weights Separation)

DirectCut **installers and source repositories bundle ZERO AI model weights and zero ONNX Runtime / sherpa-onnx binaries**. When a user triggers on-demand downloads in **Settings → Models** (or via `model_manager`), weights are fetched directly from their upstream Hugging Face / user-selected mirror repositories into the user's local cache (`%LOCALAPPDATA%\DirectCut\Models` on Windows).

Each third-party model weight and optional runtime library remains **strictly governed by its own upstream license**, independent of DirectCut's software license:

| Model / Runtime ID | Filename / Bundle | Category | Upstream Repository | Upstream License |
|---|---|---|---|---|
| `whisper-tiny` / `base` / `small` / `large-v3-turbo-q5` | `ggml-*.bin` | Speech ASR (`whisper.cpp`) | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `onnx-yunet-face` | `face_detection_yunet_2023mar.onnx` | Face Detection (ONNX) | https://huggingface.co/opencv/face_detection_yunet | **MIT License** |
| `onnx-clip-vit-b32-visual` | `clip-vit-b32-visual-int8.onnx` | Visual Semantics (ONNX) | https://huggingface.co/Qdrant/clip-ViT-B-32-vision | **MIT License** |
| `onnx-aesthetic-v2` | `aesthetic_scorer_mlp.onnx` | Aesthetic Scoring (ONNX) | https://huggingface.co/shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE | **MIT (Code) / Upstream Model Card** |
| `silero-vad` | `silero_vad.onnx` | Voice Activity Detection (ONNX) | https://huggingface.co/onnx-community/silero-vad | **MIT License** |
| `onnx-modnet-portrait` | `modnet_photographic_portrait_matting.onnx` | Portrait Matting (ONNX) | https://huggingface.co/Xenova/modnet | **Apache-2.0 License** |
| `sherpa-sensevoice-small-int8` | `sherpa-sensevoice-small-int8/` | Multilingual Speech ASR (`sherpa-onnx`) | https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17 | **Apache-2.0 / FunASR Model License** |
| `sherpa-paraformer-zh-int8` | `sherpa-paraformer-zh-int8/` | ZH/EN Speech ASR (`sherpa-onnx`) | https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2024-03-09 | **Apache-2.0 / FunASR Model License** |
| `spleeter-2stems-fp16` | `spleeter_2stems_fp16.onnx` | Neural Vocal/BGM Separation (ONNX) | https://huggingface.co/onnx-community/spleeter-2stems | **MIT License** |
| `slimsam-77-uniform` | Encoder + Decoder ONNX Bundle | Interactive Object Matting (ONNX) | https://huggingface.co/Xenova/slimsam-77-uniform | **Apache-2.0 License** |
| `kokoro-82m-v1.0` | `model_quantized.onnx` + `voices-v1.0.bin` | Neural Text-to-Speech (ONNX) | https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX | **Apache-2.0 License** |
| `chatterbox-turbo` / `pocket-tts` | Multi-file ONNX Bundles | Zero-Shot Voice Cloning / TTS | Upstream Hugging Face (`ResembleAI` / `Kyutai` ONNX exports) | **MIT / CC-BY-4.0 (per Model Card)** |
| **ONNX Runtime / DirectML** *(user-supplied)* | `onnxruntime.dll` / `onnxruntime_dml.dll` | Neural Inference Runtime | https://github.com/microsoft/onnxruntime | **MIT License** |
| **sherpa-onnx C-API** *(user-supplied)* | `sherpa-onnx-c-api.dll` | Offline Speech Recognition Runtime | https://github.com/k2-fsa/sherpa-onnx | **Apache-2.0 License** |

---

## 5. External AI Production Engine (Tela) & Generative Model Repositories (Not Bundled / Not Redistributed)

Beginning with **DirectCut `v2.0.0`**, the unified application integrates AI pre-production and generative video/image workflows backed by the external **Tela** inference engine (`tela.exe`).

> **Zero Bundling & Non-Redistribution Notice**: DirectCut installers, portable executables, and source repositories **DO NOT contain, bundle, or redistribute** `tela.exe`, optional `tela_w4a4` DLLs, or any generative diffusion / upscaling model weights. DirectCut acts strictly as a **local client-side download and environment manager**: only after the user explicitly reviews and accepts the applicable upstream license(s) in the UI does DirectCut download files directly from official GitHub / Hugging Face endpoints (or a user-configured mirror) to the user's local machine, or adopt an already-installed local directory. External AI agents invoking `manage_engine` cannot accept licenses on the user's behalf.

### 5.1 External Inference Engine

| Component | Upstream Repository | License | How Obtained |
|---|---|---|---|
| **Tela** (`tela.exe`, optional `tela_w4a4-*.dll`) | https://github.com/sfumato-ai/tela | **Business Source License 1.1 (`BUSL-1.1`)** — see [LICENSE](https://github.com/sfumato-ai/tela/blob/main/LICENSE) | Downloaded directly by the user from GitHub Releases (`SHA256SUMS.txt` verified) via **Settings → AI Engine (Tela)** or adopted from an existing local installation; executed as an isolated external process |

### 5.2 User-Downloaded Hugging Face Diffusion, Upscaling & Preview Model Repositories

DirectCut ships only a lightweight metadata catalog (`resources/engines/tela-catalog.json`) listing upstream repositories, filenames, SHA-256 digests, and license URLs. Each repository is governed solely by its own upstream license / Model Card:

| Repository Family | Official Hugging Face Repository | Capabilities Covered | Upstream License Reference |
|---|---|---|---|
| **`Comfy-Org/*`** | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3)<br>[Comfy-Org/MiniMax-H3-Image](https://huggingface.co/Comfy-Org/MiniMax-H3-Image)<br>[Comfy-Org/RelayVSR](https://huggingface.co/Comfy-Org/RelayVSR)<br>[Comfy-Org/SeedVR2](https://huggingface.co/Comfy-Org/SeedVR2) | MiniMax H3 FL2VA / Ref2VA video base models, Qwen3VL-32B text encoder, Video/Audio VAEs, Turbo & Flex LoRAs, Fun ControlNet Union, MiniMax H3 Image, RelayVSR 2×/4× & SeedVR2 3B/7B/7B-Sharp upscalers | MiniMax H3 Community License (`MiniMax-H3-*`) · **Apache-2.0** (`RelayVSR`, `SeedVR2`) — see respective HF Model Cards |
| **`sfumato-ai/*`** | [sfumato-ai/MiniMax-H3-NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)<br>[sfumato-ai/MiniMax-H3-INT4](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4)<br>[sfumato-ai/Viggle-Remake-NVFP4](https://huggingface.co/sfumato-ai/Viggle-Remake-NVFP4)<br>[sfumato-ai/Viggle-Remake-INT4](https://huggingface.co/sfumato-ai/Viggle-Remake-INT4)<br>[sfumato-ai/TAEH3](https://huggingface.co/sfumato-ai/TAEH3) | Blackwell `sm_120` NVFP4 & low-VRAM INT4 quantized H3 checkpoints, Viggle-Remake Swap/Edit models, and TAEH3 (~10 MB) live latent preview decoder | MiniMax H3 Community License (`MiniMax-H3-*`) · Upstream Viggle-Remake terms (`Viggle-Remake-*`) · **MIT License** (`TAEH3`) |
| **`FastVideo/*`** | [FastVideo/FastH3-Omni-Comfy](https://huggingface.co/FastVideo/FastH3-Omni-Comfy) | FastH3 OmniRef 8-step video motion/reference base model | **Apache-2.0 License** (subject to base model terms) |
| **`Lakonik/*`** | [Lakonik/pi-H3](https://huggingface.co/Lakonik/pi-H3) | `pi-H3 1.5` 4-step / 2-step DWD fast adapter weights | Upstream `Lakonik/pi-H3` Model Card License |
| **`ideogram-ai/*`** | [ideogram-ai/Ideogram-4.6-dev-Comfy](https://huggingface.co/ideogram-ai/Ideogram-4.6-dev-Comfy) | Ideogram 4.6 dev image generation & instruction editing (`qwen3vl_8b`, `flux2-vae`, optional magic prompt LoRA) | Ideogram 4.6 Dev Model License (see HF Model Card) |
| **User-Provided Local Weights** | Local import / user-supplied URL | `minimax_h3_latent_upscaler_3d_conv_v1_bf16` (3D latent upscaler) and custom / community LoRAs | Governed by the respective upstream license chosen by the user |

> Users engaging in commercial production with Tela or any optional local AI model are solely responsible for reviewing and complying with the corresponding upstream licenses (including Tela's `BUSL-1.1` revenue/hosted-service conditions and each Hugging Face Model Card's terms).
