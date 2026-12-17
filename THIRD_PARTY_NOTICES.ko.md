> **언어 / Languages**: [English](THIRD_PARTY_NOTICES.md) · [简体中文](THIRD_PARTY_NOTICES.zh-CN.md) · [日本語](THIRD_PARTY_NOTICES.ja.md) · **한국어**

> **참고**: 본 한국어 번역은 참고용이며, 해석상 차이가 있을 경우 [영문 원본](THIRD_PARTY_NOTICES.md)이 우선합니다.

# 제3자 고지, 종속성 및 AI 모델 라이선스

**DirectCut**(`GPL-3.0-or-later OR Commercial`)은 핵심 소프트웨어 라이선스를 동적 링크 라이브러리, 빌드/런타임 도구 및 사용자가 직접 다운로드하는 로컬 AI 모델 가중치와 분리합니다.

---

## 1. 상위 영감 및 `.room` 생태계

- **Editroom**(`https://github.com/robbietilton/Editroom`, Robbie Tilton 제작) — **MIT License**
  - `.room` 단일 파일 프로젝트 교환 패러다임, 편집 UX 철학 및 AI 도구 인터페이스에 영감을 주었습니다. DirectCut의 클린룸 C++20/WebGPU 엔진은 `.room` 프로젝트와의 무손실 양방향 호환성을 유지합니다.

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
| **nlohmann/json** | 헤더 전용 C++ JSON 직렬화(`.room` / `.dcut` / MCP 페이로드) | **MIT License** | https://github.com/nlohmann/json |
| **miniaudio** | 저지연 오디오 재생 클록 및 WASAPI/CoreAudio/ALSA I/O | **MIT-0 / Public Domain** | https://github.com/mackron/miniaudio |
| **Electron / React / Vite / TypeScript** | 데스크톱 애플리케이션 셸 및 UI 렌더러 | **MIT License** | https://www.electronjs.org / https://react.dev |

> **프런트엔드 렌더링 준수**: DirectCut은 독점적이거나 시트 수 기반 과금 비디오 렌더링 프레임워크를 전혀 사용하지 않습니다(Remotion 또는 유사한 상용 임계값 종속성 없음). 모든 타임라인 재생, 효과, 전환 및 프로 텍스트 애니메이션은 자체 C++20 + WGSL + FFmpeg `libavfilter`/`libass` 스택에서 로컬로 실행됩니다.

---

## 4. 선택적 로컬 AI 모델 및 추론 런타임 (코드 / 가중치 분리)

DirectCut의 **설치 프로그램 및 소스 저장소에는 AI 모델 가중치와 ONNX Runtime 바이너리가 전혀 번들되어 있지 않습니다**. 사용자가 **설정 → 모델(Settings → Models)** 에서(또는 `model_manager`를 통해) 온디맨드 다운로드를 실행하면, 가중치는 상위 HuggingFace / `hf-mirror` 저장소에서 사용자의 로컬 캐시(Windows의 경우 `%LOCALAPPDATA%\DirectCut\Models`)로 직접 다운로드됩니다.

각 제3자 모델 가중치 및 선택적 런타임 라이브러리는 DirectCut의 소프트웨어 라이선스와 무관하게 **해당 상위 라이선스의 엄격한 적용을 받습니다**:

| 모델 ID | 파일명 | 범주 | 상위 저장소 | 상위 라이선스 |
|---|---|---|---|---|
| `whisper-tiny` | `ggml-tiny.bin` | 음성 인식 ASR(`whisper.cpp`) | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-base` | `ggml-base.bin` | 음성 인식 ASR(`whisper.cpp`) | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-small` | `ggml-small.bin` | 음성 인식 ASR(`whisper.cpp`) | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-large-v3-turbo-q5` | `ggml-large-v3-turbo-q5_0.bin` | 음성 인식 ASR(`whisper.cpp`) | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `onnx-yunet-face` | `face_detection_yunet_2023mar.onnx` | 얼굴 검출(ONNX) | https://huggingface.co/opencv/face_detection_yunet | **MIT License** |
| `onnx-clip-vit-b32-visual` | `clip-vit-b32-visual-int8.onnx` | 시각적 의미(ONNX) | https://huggingface.co/Qdrant/clip-ViT-B-32-vision | **MIT License** |
| `onnx-aesthetic-v2` | `aesthetic_scorer_mlp.onnx` | 심미성 점수 평가(ONNX) | https://huggingface.co/shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE | **MIT (Code) / Upstream Model Card** |
| `silero-vad` | `silero_vad.onnx` | 음성 활동 감지 VAD(ONNX) | https://huggingface.co/onnx-community/silero-vad | **MIT License** |
| `onnx-modnet-portrait` | `modnet_photographic_portrait_matting.onnx` | 인물 매팅(ONNX) | https://huggingface.co/Xenova/modnet | **Apache-2.0 License** |
| `sherpa-sensevoice-small-int8` | `sherpa-sensevoice-small-int8/`(`model.int8.onnx` + `tokens.txt`) | 다국어 음성 인식 ASR(`sherpa-onnx` / SenseVoice) | https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17 | **Apache-2.0 / FunASR Model License** |
| `sherpa-paraformer-zh-int8` | `sherpa-paraformer-zh-int8/`(`model.int8.onnx` + `tokens.txt`) | 중/영 음성 인식 ASR(`sherpa-onnx` / Paraformer) | https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2024-03-09 | **Apache-2.0 / FunASR Model License** |
| **ONNX Runtime** *(사용자 제공)* | `onnxruntime.dll` / `libonnxruntime` | 신경망 추론 런타임 | https://github.com/microsoft/onnxruntime | **MIT License** |
| **sherpa-onnx C-API** *(사용자 제공)* | `sherpa-onnx-c-api.dll` / `libsherpa-onnx-c-api` | 오프라인 음성 인식 런타임 | https://github.com/k2-fsa/sherpa-onnx | **Apache-2.0 License** |

> 선택적 로컬 AI 모델을 사용하여 상업적 제작을 수행하는 사용자는 상위 Model Card 약관(특히 `onnx-aesthetic-v2`와 같은 데이터셋 파생 가중치)을 검토할 책임이 있습니다.
