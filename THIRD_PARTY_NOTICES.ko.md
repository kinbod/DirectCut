> **언어 / Languages**: [English](THIRD_PARTY_NOTICES.md) · [简体中文](THIRD_PARTY_NOTICES.zh-CN.md) · [日本語](THIRD_PARTY_NOTICES.ja.md) · **한국어**

> **참고**: 본 한국어 번역은 참고용이며, 해석상 차이가 있을 경우 [영문 원본](THIRD_PARTY_NOTICES.md)이 우선합니다.

# 제3자 고지, 종속성, 외부 AI 엔진 및 모델 라이선스

**DirectCut**(`GPL-3.0-or-later OR Commercial`)은 핵심 소프트웨어 라이선스를 동적 링크 라이브러리, 외부 AI 제작 엔진, 빌드/런타임 도구 및 사용자가 직접 다운로드하는 로컬 AI 모델 가중치와 엄격히 분리합니다.

---

## 1. 상위 영감 및 `.room` 생태계

- **Editroom**(`https://github.com/robbietilton/Editroom`, Robbie Tilton 제작) — **MIT License**
  - `.room` 단일 파일 프로젝트 교환 패러다임, 편집 UX 철학 및 AI 도구 인터페이스에 영감을 주었습니다. DirectCut의 클린룸 C++20/WebGPU 엔진은 `.room`, `.dcut`, `.dstudio` 프로젝트와의 무손실 양방향 호환성을 유지합니다.

---

## 2. 동적 링크 오디오/비디오 엔진 — FFmpeg 9.1 (GNU LGPL v3.0)

- **구성 요소**: FFmpeg 공유 라이브러리(`avcodec-63.dll`, `avdevice-63.dll`, `avfilter-12.dll`, `avformat-63.dll`, `avutil-61.dll`, `swresample-7.dll`, `swscale-10.dll`)
- **라이선스**: **GNU Lesser General Public License v3.0 (GNU LGPL v3.0)**
- **빌드 프로필(`ffmpeg-n9.1-latest-win64-lgpl-shared`)**:
  - 검증된 빌드 플래그에는 `--enable-shared --enable-version3`가 포함되며, `--enable-gpl`, `libx264`, `libx265`, `libxvid`, `libfdk-aac` 및 `--enable-nonfree`는 **명시적으로 제외**되어 있습니다.
- **배포 및 사용자 교체 권리(LGPL v3 제4조)**:
  - FFmpeg DLL은 `app.asar` **외부**의 `resources/native/`에 배치되며, `resources/licenses/ffmpeg-lgpl/LICENSE.txt`에 LGPL v3 라이선스 원문이 함께 제공됩니다. 사용자는 호환되는 FFmpeg 공유 라이브러리를 자유롭게 검사하거나 교체할 수 있습니다.
  - **해당 FFmpeg 소스 코드**:
    - 상위 소스: https://github.com/FFmpeg/FFmpeg (태그 `n9.1`)
    - 재현 가능한 빌드 레시피 및 정확한 릴리스 아카이브(`ffmpeg-n9.1-latest-win64-lgpl-shared-9.1.zip`): https://github.com/FFmpeg-Builds/FFmpeg-Builds

---

## 3. 번들 / 링크된 네이티브 및 프런트엔드 오픈소스 라이브러리

| 구성 요소 | 용도 | 라이선스 | 소스 / 저장소 |
|---|---|---|---|
| **wgpu-native** | 크로스 플랫폼 WebGPU(`DX12` / `Vulkan` / `Metal`) C API 및 WGSL 셰이더 실행 | **MIT OR Apache-2.0** | https://github.com/gfx-rs/wgpu-native |
| **nlohmann/json** | 헤더 전용 C++ JSON 직렬화(`.room` / `.dcut` / `.dstudio` / MCP 페이로드) | **MIT License** | https://github.com/nlohmann/json |
| **miniaudio** | 저지연 오디오 재생 클록 및 WASAPI/CoreAudio/ALSA I/O | **MIT-0 / Public Domain** | https://github.com/mackron/miniaudio |
| **Electron / React / Vite / TypeScript** | 데스크톱 애플리케이션 셸 및 UI 렌더러 | **MIT License** | https://www.electronjs.org / https://react.dev |

> **프런트엔드 렌더링 준수**: DirectCut은 독점적이거나 시트 수 기반 과금 비디오 렌더링 프레임워크를 전혀 사용하지 않습니다(Remotion 또는 유사한 상용 임계값 종속성 없음). 모든 타임라인 재생, 효과, 전환 및 프로 텍스트 애니메이션은 자체 C++20 + WGSL + FFmpeg `libavfilter`/`libass` 스택에서 로컬로 실행됩니다.

---

## 4. 선택적 로컬 편집 AI 모델 및 추론 런타임 (코드 / 가중치 분리)

DirectCut의 **설치 프로그램 및 소스 저장소에는 AI 모델 가중치와 ONNX Runtime / sherpa-onnx 바이너리가 전혀 번들되어 있지 않습니다**. 사용자가 **설정 → 모델(Settings → Models)** 에서(또는 `model_manager`를 통해) 온디맨드 다운로드를 실행하면, 가중치는 상위 Hugging Face / 사용자 선택 미러 저장소에서 사용자의 로컬 캐시(Windows의 경우 `%LOCALAPPDATA%\DirectCut\Models`)로 직접 다운로드됩니다.

각 제3자 모델 가중치 및 선택적 런타임 라이브러리는 DirectCut의 소프트웨어 라이선스와 무관하게 **해당 상위 라이선스의 엄격한 적용을 받습니다**:

| 모델 / 런타임 ID | 파일명 / 번들 | 범주 | 상위 저장소 | 상위 라이선스 |
|---|---|---|---|---|
| `whisper-tiny` / `base` / `small` / `large-v3-turbo-q5` | `ggml-*.bin` | 음성 인식 ASR(`whisper.cpp`) | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `onnx-yunet-face` | `face_detection_yunet_2023mar.onnx` | 얼굴 검출(ONNX) | https://huggingface.co/opencv/face_detection_yunet | **MIT License** |
| `onnx-clip-vit-b32-visual` | `clip-vit-b32-visual-int8.onnx` | 시각적 의미(ONNX) | https://huggingface.co/Qdrant/clip-ViT-B-32-vision | **MIT License** |
| `onnx-aesthetic-v2` | `aesthetic_scorer_mlp.onnx` | 심미성 점수 평가(ONNX) | https://huggingface.co/shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE | **MIT (Code) / Upstream Model Card** |
| `silero-vad` | `silero_vad.onnx` | 음성 활동 감지 VAD(ONNX) | https://huggingface.co/onnx-community/silero-vad | **MIT License** |
| `onnx-modnet-portrait` | `modnet_photographic_portrait_matting.onnx` | 인물 매팅(ONNX) | https://huggingface.co/Xenova/modnet | **Apache-2.0 License** |
| `sherpa-sensevoice-small-int8` | `sherpa-sensevoice-small-int8/` | 다국어 음성 인식 ASR(`sherpa-onnx`) | https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17 | **Apache-2.0 / FunASR Model License** |
| `sherpa-paraformer-zh-int8` | `sherpa-paraformer-zh-int8/` | 중/영 음성 인식 ASR(`sherpa-onnx`) | https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2024-03-09 | **Apache-2.0 / FunASR Model License** |
| `spleeter-2stems-fp16` | `spleeter_2stems_fp16.onnx` | 신경망 보컬/배경음 분리(ONNX) | https://huggingface.co/onnx-community/spleeter-2stems | **MIT License** |
| `slimsam-77-uniform` | Encoder + Decoder ONNX 번들 | 인터랙티브 객체 매팅(ONNX) | https://huggingface.co/Xenova/slimsam-77-uniform | **Apache-2.0 License** |
| `kokoro-82m-v1.0` | `model_quantized.onnx` + `voices-v1.0.bin` | 신경망 음성 합성 TTS(ONNX) | https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX | **Apache-2.0 License** |
| `chatterbox-turbo` / `pocket-tts` | 다중 파일 ONNX 번들 | 제로샷 보이스 클로닝 / TTS | 상위 Hugging Face(`ResembleAI` / `Kyutai` ONNX 내보내기) | **MIT / CC-BY-4.0 (각 Model Card 참조)** |
| **ONNX Runtime / DirectML** *(사용자 제공)* | `onnxruntime.dll` / `onnxruntime_dml.dll` | 신경망 추론 런타임 | https://github.com/microsoft/onnxruntime | **MIT License** |
| **sherpa-onnx C-API** *(사용자 제공)* | `sherpa-onnx-c-api.dll` | 오프라인 음성 인식 런타임 | https://github.com/k2-fsa/sherpa-onnx | **Apache-2.0 License** |

---

## 5. 외부 AI 제작 엔진(Tela) 및 생성형 모델 저장소 (미번들 · 재배포 금지)

**DirectCut `v2.0.0`**부터 단일 애플리케이션 내에 외부 **Tela** 추론 엔진(`tela.exe`)으로 구동되는 AI 제작 워크벤치(이미지 생성 · 영상 생성 · 업스케일 · 실시간 프리뷰)가 통합되었습니다.

> **미번들 및 비재배포 고지**: DirectCut 설치 파일, 포터블 실행 파일 및 소스 저장소는 `tela.exe`, 선택적 `tela_w4a4` DLL 또는 어떠한 확산/업스케일링 모델 가중치도 **포함하거나 번들하거나 재배포하지 않습니다**. DirectCut은 순수하게 **클라이언트 측 다운로드 및 로컬 환경 관리 도구**로만 동작합니다. 사용자가 UI에서 해당 상위 라이선스를 명시적으로 검토하고 동의한 경우에만 공식 GitHub / Hugging Face 또는 사용자가 선택한 미러에서 로컬 PC로 직접 다운로드하거나 기존 로컬 디렉터리를 연결합니다. 외부 AI 에이전트가 `manage_engine` MCP를 통해 사용자를 대신하여 라이선스에 동의할 수 없습니다.

### 5.1 외부 추론 엔진

| 구성 요소 | 상위 저장소 | 라이선스 | 확보 및 실행 방식 |
|---|---|---|---|
| **Tela** (`tela.exe`, 선택 `tela_w4a4-*.dll`) | https://github.com/sfumato-ai/tela | **Business Source License 1.1 (`BUSL-1.1`)** — [LICENSE](https://github.com/sfumato-ai/tela/blob/main/LICENSE) 참조 | 사용자가 **설정 → AI 엔진(Tela)** 에서 라이선스 동의 후 GitHub Releases에서 직접 다운로드(`SHA256SUMS.txt` 검증)하거나 기존 설치를 연결하여 독립 외부 프로세스로 실행 |

### 5.2 사용자 다운로드 Hugging Face 확산 · 업스케일 · 프리뷰 모델 저장소

DirectCut에는 상위 저장소 경로, 파일명, SHA-256 해시 및 라이선스 링크가 담긴 경량 메타데이터 카탈로그(`resources/engines/tela-catalog.json`)만 포함됩니다. 각 모델 저장소는 고유한 상위 라이선스 및 Model Card 약관을 따릅니다:

| 저장소 패밀리 | 공식 Hugging Face 저장소 | 지원 기능 | 상위 라이선스 참조 |
|---|---|---|---|
| **`Comfy-Org/*`** | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3)<br>[Comfy-Org/MiniMax-H3-Image](https://huggingface.co/Comfy-Org/MiniMax-H3-Image)<br>[Comfy-Org/RelayVSR](https://huggingface.co/Comfy-Org/RelayVSR)<br>[Comfy-Org/SeedVR2](https://huggingface.co/Comfy-Org/SeedVR2) | MiniMax H3 FL2VA / Ref2VA 영상 베이스 모델, Qwen3VL-32B 텍스트 인코더, 비디오/오디오 VAE, Turbo·Flex LoRA, Fun ControlNet Union, MiniMax H3 Image, RelayVSR 2×/4× 및 SeedVR2 3B/7B/7B-Sharp 업스케일러 | MiniMax H3 Community License(`MiniMax-H3-*`) · **Apache-2.0**(`RelayVSR`, `SeedVR2`) — 각 HF Model Card 참조 |
| **`sfumato-ai/*`** | [sfumato-ai/MiniMax-H3-NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)<br>[sfumato-ai/MiniMax-H3-INT4](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4)<br>[sfumato-ai/Viggle-Remake-NVFP4](https://huggingface.co/sfumato-ai/Viggle-Remake-NVFP4)<br>[sfumato-ai/Viggle-Remake-INT4](https://huggingface.co/sfumato-ai/Viggle-Remake-INT4)<br>[sfumato-ai/TAEH3](https://huggingface.co/sfumato-ai/TAEH3) | Blackwell `sm_120` NVFP4 및 저 VRAM INT4 양자화 H3 모델, Viggle-Remake Swap/Edit 모델, TAEH3(약 10 MB) 실시간 잠재 프리뷰 디코더 | MiniMax H3 Community License(`MiniMax-H3-*`) · 상위 Viggle-Remake 약관 · **MIT License**(`TAEH3`) |
| **`FastVideo/*`** | [FastVideo/FastH3-Omni-Comfy](https://huggingface.co/FastVideo/FastH3-Omni-Comfy) | FastH3 OmniRef 8스텝 고속 레퍼런스/모션 기반 모델 | **Apache-2.0 License** (기반 모델 약관 병행 적용) |
| **`Lakonik/*`** | [Lakonik/pi-H3](https://huggingface.co/Lakonik/pi-H3) | `pi-H3 1.5` 4스텝 / 2스텝 DWD 고속 어댑터 | 상위 `Lakonik/pi-H3` Model Card 라이선스 |
| **`ideogram-ai/*`** | [ideogram-ai/Ideogram-4.6-dev-Comfy](https://huggingface.co/ideogram-ai/Ideogram-4.6-dev-Comfy) | Ideogram 4.6 dev 이미지 생성 및 지시 편집(`qwen3vl_8b`, `flux2-vae`, 선택 Magic Prompt LoRA) | Ideogram 4.6 Dev Model License (HF Model Card 참조) |
| **사용자 제공 로컬 가중치** | 로컬 가져오기 / 사용자 URL | `minimax_h3_latent_upscaler_3d_conv_v1_bf16`(3D 잠재 업스케일러) 및 커뮤니티/자체 학습 LoRA | 사용자가 선택한 상위 저장소의 원본 라이선스 준수 |

> Tela 또는 선택적 로컬 AI 모델을 사용하여 상업적 제작을 수행하는 사용자는 해당 상위 라이선스 약관(Tela의 `BUSL-1.1` 매출/호스팅 제한 및 각 Hugging Face Model Card 약관 포함)을 직접 검토하고 준수할 책임이 있습니다.
