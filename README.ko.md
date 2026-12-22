<div align="center">

<img src="apps/desktop/build/icon.png" alt="DirectCut Logo" width="108" />

# DirectCut

**오픈소스 · 로컬 퍼스트 통합 AI 영상 제작 · 전용 음악 스튜디오 & 4K60 전문 NLE 단일 데스크톱 앱 —— 7단계 워크벤치(`Ctrl+1–7`), 신규 엑스트라 캐스팅 스튜디오(`#147` · 28개 프리셋 · 16MP `2×6`/`1×6+1×6` 리얼 인물 시트 · `M4` 가드 · `PSNR=∞` 무손실 단일 셀 교체), 비트 온셋 드럼 락 컷(`#27 beat_onset_cut`) & 산업 납품 팩(`#148` · 블라인드 검수 · 세로 한자 현판 · 클린/서명 듀얼 익스포트 · 3비율 커버), 전용 음악 제작 페이지(중앙 세리프 송북 캔버스 · AI 작사/운율 다듬기 · 클래식 8종 코드 진행 Web Audio 시연 · 회전 바이닐 파형 플레이어 · 560px 슬라이드오버 6-스템 M/S 믹서 / ABC 소프트신스 / 가사 정렬 & MV 드로어), 음반급 AI MV 엔진(`#142–145`) · 보컬 VAD 어택 흡착 / `Qwen3-ForcedAligner 0.6B`, OFL 본고딕/본명조 SC 4대 장르 타이포그래피 & 내장 폰트 관리자(`#146`), 5D 포렌식 시각 QA, 로컬 보이스·성문 스튜디오, 리얼 인물 광학 WGSL 팩 & 엄선 9개 케이스 + 내장 엑스트라 샘플 시트 5종, 2D 탑다운 블로킹, Overnight Batch Hunt, Website Sizzle(`#141`), 타임라인 제자리 생성 편집(`#140`), 멀티 Agent 크루 & 단일 GPU 직렬 락, 차세대 캔버스 `v2.5`, 148개 통합 MCP(`:47920` · `?compact=1` ~55% 토큰 절감), 26 템플릿 + Agent-Remix, 외부 Tela `v0.5.26` 전체 모델 지원, C++20 & WebGPU 4K 145+ FPS(캐시 338+ FPS), 통합 단일 `.dcut` v2 컨테이너.**

[![Version v2.9.0](https://img.shields.io/badge/Version-v2.9.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![Windows x64](https://img.shields.io/badge/Download-Windows%20x64-0078d6?style=for-the-badge&logo=windows)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![MCP Tools 148/148](https://img.shields.io/badge/MCP%20Tools-148%2F148%20(5%20Groups)-10b981?style=for-the-badge)](#mcp-135-ko)
[![7-Stage Unified App](https://img.shields.io/badge/Workflow-7--Stage%20Video%20%2B%20Music%20%2B%20NLE-f59e0b?style=for-the-badge)](#why-ko)
[![4K GPU 145 FPS](https://img.shields.io/badge/4K%20GPU-145.4%20FPS%20%7C%20338.4%20Cached-8b5cf6?style=for-the-badge)](#benchmarks-ko)
[![License GPLv3 OR Commercial](https://img.shields.io/badge/License-GPLv3%20%2F%20Commercial-3b82f6?style=for-the-badge)](LICENSE)

[![Cross-Platform CI](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml/badge.svg)](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml)

[v2.9.0 다운로드](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) ·
[로컬 AI 제작 활성화 (Tela)](#tela-ai-production-ko) ·
[AI 편집 데모](#demo-ko) ·
[30초 빠른 시작 (135 MCP)](#quickstart-ko) ·
[주요 기능](#capabilities-ko) ·
[v2.0.0 벤치마크](#benchmarks-ko) ·
[FAQ](#faq-ko) ·
[English](README.md) ·
[简体中文](README.zh-CN.md) ·
[日本語](README.ja.md)

<br />

<img src="docs/assets/hero-workspace.jpg" alt="DirectCut v2.0.0 통합 6단계 AI 제작 & 4K60 NLE 데스크톱 스튜디오 —— 실시간 WebGPU 프리뷰, 리소스 독, 속성 인스펙터, 마그네틱 멀티 타임라인 및 135개 MCP 도구 제어" width="100%" />

<sub><em>DirectCut v2.0.0은 DirectStudio의 AI 제작 스튜디오와 DirectCut의 4K60 비선형 편집을 하나의 단일 앱으로 통합했습니다: 6단계 워크벤치, 단일 `:47920` MCP(135도구 / 5그룹 / 9 Resources), 제로 오버헤드 편집 전용 모드를 제공합니다.</em></sub>

</div>

---

<a id="why-ko"></a>

## ✨ 왜 DirectCut `v2.0.0`인가요?

캐릭터 카드, 무한 캔버스 DAG, AI 이미지·영상 생성, 립싱크, 업스케일링, 그리고 프레임 정밀 타임라인 편집이 서로 단절된 스크립트나 값비싼 클라우드 구독 플랫폼에 흩어져 있으면 제작 흐름이 끊깁니다. **DirectCut `v2.0.0`**은 **DirectStudio**와 **DirectCut**을 **단일 오픈소스 · 로컬 퍼스트 데스크톱 애플리케이션**으로 결합하여 **C++20 + `wgpu-native` + FFmpeg 9.1 LGPL + DirectML ONNX** 및 선택형 외부 **Tela** 엔진 관리를 한 창에서 제공합니다:

- 🎬 **통합 6단계 워크벤치(`Ctrl+1–6`) + 차세대 캔버스 `v2.5` + 편집 전용 모드**: 한 창에서 **① 시작**(18종 AI 템플릿 / 사례 라이브러리 / 4단계 숏드라마 각색) → **② 에셋**(3카드 & 편집 미디어 / 이미지 생성 & Inpaint / 2D·3D 업스케일) → **③ 구성**(**OpenTV를 넘어선 캔버스 `v2.5`**, 3D 프리비즈 & Sculta `.glb`, 분기 스토리) → **④ 제작**(스토리보드 제작대, 멀티 Take `A/B` 동기 비교, 6개 신규 영상 엔진 & 장편 슬라이딩 윈도우) → **⑤ 편집**(4K60 NLE, `studio_shots_to_timeline`, **「새 버전」** 입출력점 유지 교체) → **⑥ 납품**(2열 내보내기, 다국어 로컬라이제이션, 공유·템플릿, 통합 헬스체크)을 연결합니다. **편집 전용 모드**는 시작 시 **Tela 탐지 0회**를 보장합니다.
- 🤖 **통합 135도구 SSOT MCP(`:47920` · `?compact=1` -54.0% · 5대 그룹 · 9 Resources · 14 별칭)**: Streamable HTTP / Stdio 통합, **`?compact=1`**로 `tools/list` JSON을 `157.4 KB → 72.4 KB`로 압축, `Ctrl+K`+`>` Magic AI, `?draft=` 샌드박스 및 양 엔진 원자적 롤백을 지원합니다(`called=135/135 missing=none`).
- ⚡ **4K 145+ FPS WebGPU · 락프리 60Hz 재생 · DirectML AI · 선언형 패키지**: 상주 GPU 캐시 **`338.39 fps`**, `ETag/304` 비동기 캐시 및 RAF/Memo 최적화로 60Hz 부드러운 재생, SPSC 내보내기 **`348.90 fps`**, **DirectML GPU ONNX**(SlimSAM-77 `20.74×` · Spleeter `3.39×` · Kokoro TTS · 보이스 클로닝 · SenseVoice · Silero-VAD · MODNet) 및 12종 선언형 WGSL 이펙트·전환 패키지를 제공합니다.
- 🔄 **통합 단일 파일 `.dcut` v2 컨테이너 + `.room` / `.dstudio` 100% 무손실 호환**: `.dcut` v2 단일 파일에 편집 `project`와 AI 제작 `studio`를 함께 저장하며 표준 `.room`([robbietilton/Editroom](https://github.com/robbietilton/Editroom)) 및 구버전 `.dstudio`와 완벽히 호환됩니다.

| 비교 항목 | 클라우드 AI 영상 SaaS | 기존 데스크톱 NLE | **DirectCut `v2.0.0`** |
|---|---|---|---|
| **워크플로 범위** | 파편화된 생성 · 약한 타임라인 | 편집 전용 · AI 제작 미지원 | **단일 앱: 6단계 AI 제작 + 4K60 전문 NLE** |
| **비용 및 개인정보** | 월 구독료 · 원본 클라우드 전송 | 영구 구매 또는 구독 · 로컬 | **GPLv3 오픈소스 · 100% 로컬 · 강제 가중치 번들 0** |
| **AI 제어 깊이** | 블랙박스 생성 · 미세 제어 어려움 | API 없음 또는 제한적 플러그인 | **135 / 135 SSOT MCP (5그룹 + 9 Resources) + `?draft=`** |
| **미리보기 및 렌더링** | 클라우드 대기열 지연 | 빠른 GPU · 폐쇄적 SDK | **C++20 + WebGPU (4K `145.4 fps` · 캐시 `338.4 fps`) + NVENC/AV1** |
| **프로젝트 호환성** | 플랫폼 종속 포맷 | 독점 바이너리 | **무손실 `.room` + `.dcut` + `.dstudio` + FCPXML 1.10** |

---

<a id="tela-ai-production-ko"></a>

## 🧠 로컬 AI 제작 활성화 (외부 Tela 엔진 및 모델 관리)

DirectCut `v2.0.0`은 **영상 편집**과 **대용량 생성형 AI 추론**을 구조적으로 분리합니다:

- **설치 파일에 Tela 바이너리(`BUSL-1.1`) 및 대용량 모델 가중치 미포함**: DirectCut 설치 및 포터블 패키지에는 `tela.exe`나 확산/업스케일 모델 가중치가 **전혀 포함되지 않습니다**. 편집 전용 모드는 추가 의존성 없이 즉시 실행되며 콜드 스타트 시 Tela 탐지가 **0회**입니다.
- **설정 › AI 엔진(Tela) 3개 탭 & 최초 4단계 마법사**:
  1. **「Tela 버전」 탭**: GitHub `sfumato-ai/tela` Releases에서 권장 안정판(카탈로그 **`v0.5.25`** 지원 · **`v0.5.24`** 호환, `cu128` / `cu134` 및 선택 `tela_w4a4` DLL)을 `SHA256SUMS.txt` 검증과 함께 설치하고 다중 버전 전환 및 **기존 로컬 `tela.exe` 제로카피 연결**을 지원합니다.
  2. **「모델 라이브러리」 탭(`v0.5.25` +8 신규 팩)**: 원클릭 권장 프리셋(**최소 ~47 GB / 표준 권장 ~128 GB / 전체 ~204 GB**)과 함께 **MiniMax H3-Image `4K`/`16MP` & Ostris 2D VAE**, **Ideogram 4.6 dev 네이티브 Inpaint**, **6종 신규 영상 엔진(`anyflow2_ref2va`/`anyflow2_t2va`/`pika_h3_flex`/`lightx2v_turbo`/`singularity_v1_3`/`codec_opsd_ref2va`)**, **`TaoMate-RefVSR` 2× 잠재공간 업스케일**, **최대 1,433 프레임 장편 슬라이딩 윈도우 & `--step-cache`**를 지원합니다. Blackwell(`sm_120`)에서는 NVFP4를 자동 추천합니다.
  3. **「다운로드 및 저장소」 탭**: 기본 쓰기 디렉터리와 추가 읽기 전용 디렉터리(`TELA_MODELS` / `COMFYUI_MODELS` 호환) 지정, **기존 Tela / ComfyUI 모델 폴더 재다운로드 없는 즉시 연결**(백그라운드 SHA-256 검증), **GitHub / Hugging Face 공식 소스와 미러/커스텀 소스 간 수시 전환**, 프록시·HF Token·동시성·속도 제한, **HTTP Range 이어받기(재개)**, **디스크 여유 공간 사전 검사**, **LFS SHA-256 무결성 검증**, 하단 상태 표시줄 **통합 작업 센터** 일시정지/재개/취소 연동을 지원합니다.
- **최초 AI 단계 진입 4단계 안내 마법사**: Tela 미설치 상태에서 AI 단계에 진입하면 중앙에 4단계 마법사(*1. Tela 엔진 → 2. 저장 위치 → 3. 모델 프리셋 → 4. 라이선스 확인 및 시작*)가 표시되며 백그라운드 다운로드 중에도 편집 작업을 계속할 수 있습니다.
- **`manage_engine` MCP 안전 게이트**: 외부 AI 에이전트가 `manage_engine`으로 **5 GB**(설정 가능) 초과 다운로드나 미동의 라이선스(`BUSL-1.1` / 모델 카드)가 필요한 작업을 요청하면 `PENDING_USER_CONFIRMATION`으로 차단하고 데스크톱 UI에서 사용자의 명시적 승인을 요청합니다. Tela 미구성 시 Tela 의존 도구는 일관되게 `ENGINE_NOT_CONFIGURED`를 반환합니다.

<br />

<div align="center">

<img src="docs/assets/tela-v0525-engine-center.jpg" alt="DirectCut v2.0.0 Tela v0.5.25 모델 라이브러리 및 실행 전 검토 모달" width="100%" />

<sub><em>좌: 설정 › AI 엔진(Tela) 모델 라이브러리(Catalog 2026.12.19.2 · 원클릭 3 프리셋 & AI 준비 상태표, 경로 마스킹 완료). 우: 캔버스 <code>CanvasRunReviewModal</code> 실행 전 검토 모달(<code>실행 / 재사용 / 차단</code> 요약 · 원클릭 자동 수정 · 분기 범위).</em></sub>

</div>

---

<a id="demo-ko"></a>

## 🎬 실시간 AI 자동 편집 데모

외부 AI 에이전트가 **Streamable HTTP MCP(`:47920/mcp`)** 로 DirectCut에 연결해 멀티트랙 타임라인에 Ghost Clips 애니메이션으로 클립을 배치하고, 트랜지션과 원형 PiP를 구성하며 `?draft=` 샌드박스에서 **96개 편집 작업**을 실시간 적용하는 화면입니다:

<div align="center">

<img src="docs/assets/demo-mcp-live.gif" alt="DirectCut 실시간 AI MCP 편집 데모" width="96%" />

</div>

**연결 즉시 AI 에이전트에게 시킬 수 있는 작업 예시:**

> *"제작 단계에서 9:16 숏드라마 4컷을 만들고 Tela로 Draft Take를 렌더링한 뒤 `studio_shots_to_timeline`으로 편집 V1/A1에 보내고 비트에 맞춰 컷 편집 후 `-14 LUFS` 1080p NVENC MP4로 내보내 줘."*

> *"시퀀스를 9:16 세로 화면으로 리프레임하고 `18×32` 얼굴 회피 안전 영역과 바이럴 캡슐 자막을 적용한 다음, 내보내기 전에 36프레임 콘택트 시트로 컷 포인트를 검수해 줘."*

> *"DirectML Spleeter로 보컬을 분리하고 SlimSAM 인터랙티브 매팅과 프레임 추적, 선언형 CRT WGSL 패키지를 적용한 뒤 `verify_export_qa`를 실행해 줘."*

---

<a id="quickstart-ko"></a>

## 🚀 빠른 시작: 다운로드 & 30초 만에 AI 연결 (135 MCP)

### 1. DirectCut `v2.9.0` 다운로드 (Windows x64)

별도의 Python 환경, 수동 FFmpeg 설치, 컴파일러 없이 바로 실행됩니다. 동적 링크된 **FFmpeg 9.1(GNU LGPL v3.0)**, `wgpu_native.dll`, 선언형 WGSL 패키지, `tela-catalog.json`, 30종 CC0 오디오 에셋, `directcut-cli.exe`가 포함되어 있습니다(**Tela 바이너리 및 모델 가중치 미포함**).

| 패키지 | 추천 대상 | 다운로드 |
|---|---|---|
| **Windows x64 설치 버전 (NSIS Setup)** | 일반 데스크톱 사용, 시작 메뉴 등록 및 `.room`/`.dcut`/`.dstudio` 연결 | [**`DirectCut-2.9.0-win-x64-setup.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) (`181.73 MiB`) |
| **Windows x64 포터블 버전 (Portable)** | 설치 없는 단일 실행 파일 | [**`DirectCut-2.9.0-win-x64-portable.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) (`165.03 MiB`) |
| **체크섬 및 업데이트 메타데이터** | 다운로드 무결성 검증 (`SHA256SUMS.txt`, `latest.yml`, `appcast.xml`) | [**릴리스 에셋 전체 보기**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) |

> **미서명 빌드 안내:** 현재 `v2.0.0` Windows 설치 파일은 `--unsigned` 모드로 빌드되었습니다. `SHA256SUMS.txt` 해시를 확인한 뒤 SmartScreen 표시 시 **추가 정보 → 실행**을 선택하세요. macOS / Linux CI는 [ci-cross-platform.yml](.github/workflows/ci-cross-platform.yml)에 구성되어 있습니다.

### 2. 30초 만에 AI 에이전트 연결하기 (통합 포트 `:47920`)

DirectCut `v2.0.0`은 편집과 AI 제작을 단일 루프백 포트 **`:47920`**(구 `:47921` 폐지, `403` DNS 리바인딩 방어 적용)으로 통합했습니다. `pnpm setup:mcp` 또는 앱 내 설정으로 **Claude Code, Codex CLI, Claude Desktop, Cursor, Antigravity, Windsurf, DeepSeek DSH, WorkBuddy, OpenCode, Gemini CLI, Kimi Code, Qwen**에 바로 연결할 수 있으며 기존 `directstudio:47921` 설정을 자동 감지해 마이그레이션합니다.

**옵션 A — Streamable HTTP MCP (전체 135도구 또는 그룹 지정)**

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp?groups=all"
    }
  }
}
```

<sub>팁: `?groups=all`을 생략하면 경량 편집 기본 101도구(`edit,media,export,system`)만 노출됩니다. **`&compact=1`** 추가 시 `tools/list` JSON이 `157.4 KB → 72.4 KB`(**-54.0%** 토큰)로 축소됩니다. `tools/call`은 항상 135개 주 도구와 14개 호환 별칭을 모두 처리합니다.</sub>

**옵션 B — 헤드리스 Stdio 브리지 (`directcut-cli --mcp`)**

```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--groups=all", "--from", "cursor"]
    }
  }
}
```

---

<a id="capabilities-ko"></a>

## 🎨 주요 기능 및 비주얼 갤러리

<div align="center">

<img src="docs/assets/music-studio-v28-showcase.jpg" alt="DirectCut v2.8.0 전용 음악 제작 스튜디오" width="100%" />

<sub><em><strong><code>v2.8.0</code> 신규 · 전용 음악 제작 페이지(<code>Ctrl+7</code> · Tela 강제 차단 해제):</strong> 상단: 중앙 세리프 송북 캔버스(AI 한 줄 다듬기·운율 가이드·송북 초안·회전 바이닐 파형 재생) · 좌하: 편곡 및 클래식 8종 코드 시연 팝오버 · 우하: 560px 슬라이드오버 후반 드로어(6-스템 M/S 믹서·ABC 소프트신스·Qwen3+VAD 가사 정렬 및 MV).</em></sub>

<br /><br />

<img src="docs/assets/canvas-v25-showcase.jpg" alt="DirectCut v2.0.0 차세대 스트리밍 캔버스 v2.5" width="100%" />

<sub><em><strong>차세대 스트리밍 캔버스 <code>v2.5</code>(③ 구성):</strong> RAF 60Hz 팬/줌, 멀티 페이지 탭 <code>CanvasPagesBar</code>, 비율 적응형 <code>16:9</code>/<code>9:16</code> 카드, <code>&lt; 2/2 &gt;</code> Take 캐러셀 &amp; 정지 프레임 <code>i2va</code> 연속 샷 생성, <code>A/B</code> 분기, 시맨틱 발광 엣지, 플로팅 <code>NodeParamDock</code>(<code>@</code> 칩 + <code>+ 스타일</code> 9종 시네마 프리셋), <code>Undo/Redo</code> · <code>자동/마우스/패드</code> 전환.</em></sub>

<br /><br />

<img src="docs/assets/six-stage-studio-grid.jpg" alt="DirectCut v2.0.0 6단계 통합 워크벤치 4분할" width="100%" />

<sub><em><strong>6단계 통합 워크플로(<code>Ctrl+1–6</code>):</strong> 좌상 ① 시작(18종 AI 템플릿 &amp; 사례) · 우상 ④ 제작(3카드 &amp; 멀티 Take <code>A/B</code> 비교) · 좌하 ⑤ 편집(<code>studio_shots_to_timeline</code> + <strong>「새 버전」</strong> 유지 교체) · 우하 ⑥ 납품(2열 내보내기 &amp; 사전 점검 완료).</em></sub>

<br /><br />

<img src="docs/assets/features-showcase.jpg" alt="DirectCut 기능 쇼케이스" width="100%" />

<sub><em>왼쪽 위부터 시계 방향: 멀티 에이전트 Ghost Clips · 내장 GPU 비주얼 갤러리 · 9:16 Auto-Reframe &amp; 얼굴 회피 안전 영역 · 다중 레이어 PiP &amp; 비교 오버레이.</em></sub>

<br /><br />

<img src="docs/assets/directml-fx-transitions-grid.jpg" alt="DirectCut DirectML SlimSAM, 선언형 WGSL 패키지, 그라데이션 도형 & DirectWrite 다국어 타이포그래피" width="100%" />

<sub><em>좌상: DirectML SlimSAM-77 매팅 + CRT 선언형 FX · 우상: ZNCC 추적 + 4종 듀얼 텍스처 전환 · 좌하: 그라데이션 별/화살표 도형 · 우하: DirectWrite 컬러 이모지 &amp; 15개 언어 RTL 조판.</em></sub>

<br /><br />

<img src="docs/assets/text-animations-12-grid.jpg" alt="DirectCut 12종 프로 텍스트 애니메이션 실기 렌더링" width="100%" />

<sub><em>네이티브 C++20 + `h264_nvenc` 1080p60으로 렌더링된 내장 12종 프로 텍스트 애니메이션 (4개 카테고리 × 3).</em></sub>

<br /><br />

<img src="docs/assets/portrait-matte-showcase.jpg" alt="DirectCut AI 인물 누끼 & 글자 뒤배치 쇼케이스" width="100%" />

<sub><em>크로마키 없는 2K 실사 테스트: 원클릭 글자 뒤배치 <code>text_behind</code>, 온디맨드 <code>MODNet ONNX</code> 배경 교체 및 무의존 C++20 가이드 필터 비교.</em></sub>

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🎬 6단계 AI 제작 & 캔버스 `v2.5` (시작 · 에셋 · 구성 · 제작)
- **3카드 에셋 · Inpaint · 2D/3D 업스케일**: 캐릭터/소품/배경 카드 & RefMod, MiniMax H3-Image `4K`/`16MP` & Ostris 2D VAE, Ideogram 4.6 dev 네이티브 Inpaint, **`TaoMate-RefVSR` 2× 잠재공간 업스케일**, RelayVSR 2×/4×, SeedVR2 3B/7B/7B-Sharp
- **스트리밍 캔버스 `v2.5`**: 양방향 DAG(연결 해제 & `stale` 전파), `QuickConnectMenu`, 플로팅 `NodeParamDock`+엔진 연동 & 9종 시네마 프리셋, `@` 자동 연결 & 원자적 삭제, `< Take m/n >` 캐러셀 & **정지 프레임 `i2va` 파생**, `CanvasRunReviewModal` 자동 수정, A/B 분기 & 3D 멀티 카메라, `Undo/Redo`, `CanvasPagesBar`, `Auto/Mouse/Pad`
- **전체 영상 엔진 & 양방향 계보**: T2VA/I2VA·FL2VA/Ref2VA/Motion2VA, `pi-H3 1.5`, Viggle-Remake, `v0.5.25` 6개 신규 엔진, **1,433 프레임 슬라이딩 윈도우** & `--step-cache`; `studio_shots_to_timeline`, **「새 버전」** 유지 교체 & 원클릭 제작 복귀

</td>
<td width="50%" valign="top">

### 🎞️ 4K60 전문 NLE · 선언형 WGSL 패키지 · DirectWrite 타이포그래피
- **프레임 정밀 마그네틱 멀티 타임라인**: 프레임 퀀타이즈, 마그네틱 & 오버레이 연동, `merge_clips`, 멀티 타임라인(`manage_timelines`), 8종 GPU 블렌드 & H/V 반전, 6종 SDF 마스크, ChromaKey V2, 다점 속도 커브, LK+RANSAC 손떨림 보정, 960p All-Intra 프록시
- **112+ 실시간 WGSL 카탈로그 & 12종 선언형 패키지**: 44종 FX, 32종 전환(독립 `Transition` 클립 포함), 36종 필름 룩, 28종 모션 및 `effect.toml + effect.wgsl` 이펙트·듀얼 텍스처 전환 패키지(12 패키지 / 28 픽스처)
- **DirectWrite 컬러 이모지 · 15개 언어 & 12종 프로 텍스트 애니메이션**: RTL BiDi, 둥근 타이틀 배경, 19종 자막 프리셋, 9속성 베지어 `de Casteljau`, FlexCrop / 8종 레이아웃, Auto-Reframe, `18×32` 얼굴 회피, NCC 트래킹, 멀티캠 3단계 동기화

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧠 DirectML 실가중치 AI · 스크립트/대본 편집 · 듀얼 검수
- **DirectML GPU ONNX 추론**: **SlimSAM-77** 점 선택 인터랙티브 매팅 + 2단계 ZNCC 프레임 추적, **Spleeter 2-stems FP16** 보컬/BGM 분리, **Kokoro 82M** TTS, **Chatterbox Turbo / Pocket** 제로샷 보이스 클로닝, **`sherpa-onnx` SenseVoice** ASR, **Silero-VAD**, **MODNet** 인물 누끼 & 글자 뒤배치
- **선언형 `timeline.md` & 단어 단위 대본 편집**: 해시 검증 Markdown 구조 편집(`script_edit`) 및 추임새/무음 연동 컷(`transcript_edit`)
- **듀얼 리뷰 검수 & 통합 헬스체크**: `verify_export_qa`(정적 샷/과다 노출/자막 Y 점프/블랙·프리즈 탐지 + `repair_patches`), `view_contact_sheet`(`review_36`/`review_108`) 및 DC 7차원 + 제작 5차원 통합 프로젝트 헬스체크

</td>
<td width="50%" valign="top">

### 🔊 방송급 오디오 · 페이지형 납품 · 다층 보안 가드
- **페이지형 납품 단계 (`Ctrl+6`)**: 2열 내보내기(NVENC H.264/HEVC, **AV1 8/10-bit**, 10-bit **HLG/PQ HDR**, Apple **ProRes 422 HQ/4444**, 24-bit WAV, FCPXML 1.10, `.room`/`.dcut`), 다국어 로컬라이제이션(더빙 + `.srt`), 공유·템플릿 저장 및 내장 버전 기록
- **`miniaudio` 마스터 클럭 & 30종 CC0 오디오 에셋**: 락프리 믹서, 실시간 보이스오버 녹음, 8종 음성 변조, **ITU-R BS.1770-4**(`-14 LUFS`, `alimiter <= -1.3 dBTP`), WSOLA 피치 유지 배속, 3-in-1 비디오 스코프
- **안전 장치**: `?draft=` 격리 샌드박스, 양 엔진 통합 `batch_edit` 원자적 롤백, 200단계 Undo, HTTP `403` DNS 리바인딩 및 SSRF 3xx 방어, 12대 형식 불변량 + 결정적 속성 테스트

</td>
</tr>
</table>

<a id="mcp-135-ko"></a>

<details>
<summary><b>🧰 전체 135개 통합 MCP 도구 목록 (5대 그룹 · 9 Resources · 14개 v2.x 호환 별칭)</b></summary>

| 그룹 | 개수 | 주 구현 도구 (`schemas/mcp-tools.ssot.json` · `v2.0.0`) |
|---|---:|---|
| **`edit`** | 61 | `get_transcript`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `set_captions`, `split_clip`, `delete_clips`, `set_grade`, `list_looks`, `set_audio`, `set_transition`, `add_track`, `auto_edit`, `set_marker`, `delete_markers`, `set_in_out`, `set_effects`, `set_transform`, `set_title_style`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `get_histogram`, `measure_loudness`, `draft_session`, `remove_silences`, `get_scopes`, `import_export_captions`, `copy_attributes`, `transcribe_media`, `magic_director`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `multicam_edit`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `sound_library`, `merge_clips`, `manage_masks`, `enhance_and_stabilize`, `separate_vocals`, `generate_speech`, `record_voiceover`, `interactive_matte`, `manage_fx_packages` |
| **`studio`** | 34 | `get_studio_state`, `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`, `list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`, `render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`, `get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`, `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`, `studio_shots_to_timeline` |
| **`media`** | 12 | `list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies` |
| **`export`** | 7 | `get_frame`, `export`, `export_status`, `verify_export_qa`, `view_contact_sheet`, `manage_localization`, `list_recent_projects` |
| **`system`** | 21 | `get_project`, `set_sequence`, `playback`, `history`, `save_project`, `new_project`, `open_project`, `set_ui_state`, `get_workspace_state`, `batch_edit`, `project_health_check`, `case_library`, `model_manager`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`, `manage_versions`, `manage_timelines`, `manage_tela_workers`, `manage_engine` |

- **9개 MCP Resources** (기본 `directcut://` + 7개 `directstudio://` 읽기 전용 호환 URI): `directcut://skills/director`, `directcut://skills/short-drama`, `directcut://skills/motion2va`, `directcut://skills/upscaler`, `directcut://skills/drama-byoa`, `directcut://skills/editor`, `directcut://project/current/state`, `directcut://project/current/canvas`, `directcut://tools/groups`.
- **14개 v2.x 호환 별칭** (`v2.x` 전체 기간 동안 `_deprecation` 안내와 함께 유지, `v3.0.0` 제거 예정): `batch_studio_ops→batch_edit`, `set_studio_ui→set_ui_state`, `new_studio_project→new_project`, `open_studio_project→open_project`, `open_in_directcut→open_project`, `save_studio_project→save_project`, `export_rough_cut→export`, `export_to_directcut→export`, `verify_media_qa→verify_export_qa`, `get_shot_contact_sheet→view_contact_sheet`, `inspect_asset_frame→look_at_media`, `manage_subtitles→import_export_captions`, `synthesize_voiceover→generate_speech`, `get_hardware_and_tela_status→manage_engine`.

</details>

---

## 🏗️ 통합 단일 프로세스 아키텍처

```mermaid
flowchart LR
    Agent["AI 에이전트 (Claude / Codex / Cursor / Antigravity / BYOA)"] <-->|"Streamable HTTP :47920/mcp (?groups= & ?compact=1) 또는 --mcp"| MCP["135도구 SSOT MCP (5그룹 · 9 Resources · 14 별칭) + ?draft="]
    MCP <-->|"단일 Node-API v8 (directcut_core.node)"| Desktop["Electron 35 + React 19 · 6단계 셸 (캔버스 v2.5 · Ctrl+K/>Magic · 4테마 · 6언어)"]
    MCP --> Core["C++20 코어 엔진 (.dcut v2 통합 / .room / .dstudio · 마그네틱 · Undo)"]
    MCP -.->|"AI 단계 진입 시 지연 로드"| Studio["C++20 제작 엔진 (양방향 DAG · 3카드 · stale 전파 · 템플릿)"]
    Studio -.->|"독립 외부 프로세스 (사용자 다운로드)"| Tela["Tela v0.5.25+ 엔진 (H3 / AnyFlow2 / Pika Flex / Ideogram Inpaint / TaoMate-RefVSR)"]
    Core --> GPU["wgpu-native WGSL GPU (8 블렌드 · 112+ FX · 12 선언형 패키지 · DirectWrite)"]
    Core --> Media["FFmpeg 9.1 LGPL v3.0 (D3D11VA / NVENC / AV1 / ProRes / libavfilter / libass)"]
    Core --> Audio["miniaudio 마스터 클럭 (WASAPI / BS.1770-4 / 30종 CC0 음원)"]
    Core --> AI["DirectML ONNX & sherpa-onnx (SlimSAM / Spleeter / Kokoro / SenseVoice / MODNet)"]
```

---

<a id="benchmarks-ko"></a>

## 📊 검증된 `v2.0.0` 벤치마크 · 콜드 스타트 및 풀스택 품질 게이트

Windows 11 x64(`NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / DirectML / NVENC]`) 실측 결과:

| # | 게이트 / 벤치마크 | 실행 명령 | `v2.0.0` 실측 결과 | 상태 |
|---:|---|---|---|---|
| 1 | **SSOT 스키마 코드 생성** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **`135/135`** 동기화 (`v2.0.0`, `sha256=4bbab8631945`, `ssot_full_driven=true`, 최대 `5,114 B`) | **PASS** |
| 2 | **i18n & TestID 정적 게이트** | `check-studio-i18n.mjs` & `check-testid-conflicts.mjs` | 제작 41파일 **하드코딩 중국어 0 / 기능 emoji 0** · 139파일 678 testid **충돌 0** | **PASS** |
| 3 | **C++20 네이티브 셀프테스트** | `pnpm selftest` & `pnpm studio:selftest` | DirectCut **`334/334`** (`SELFTEST OK`) + 제작 엔진 **`52/52`** (`canvas_v2_5` 포함) | **PASS** |
| 4 | **프런트엔드 단위 테스트 & 빌드** | `pnpm test:unit && pnpm typecheck && pnpm build` | **`101/101`** 통과 (33 suites) · **0 TS errors** · Vite 빌드 `1.70s` | **PASS** |
| 5 | **Stdio MCP 프로토콜 점검** | `pnpm mcp:check` | **`135 tools, 5 groups, 9 resources, 14 aliases`** (`?compact=1` **`-54.0%`**) | **PASS** |
| 6 | **실제 HTTP MCP E2E (135/135)** | `pnpm test:mcp` / `pnpm test:mcp:full` | **`111/111`** 통과 (`32.02s`, **`called=135/135 missing=none`**, `CANVAS_V2 v2.5` & DirectML) | **PASS** |
| 7 | **CDP 클릭 수준 UI E2E** | `pnpm test:ui` | **`38/38`** 통과 (`UI.01–23` + `M01–15`, `exceptions=0, consoleErrors=0`), 4테마 1,536 컨트롤 대비 감사 | **PASS** |
| 8 | **4K GPU · 락프리 재생 & 시작** | `pnpm bench` & 격리 콜드 스타트 | 4K LUT **`145.40 fps`** · 캐시 **`338.39 fps`** · 정적 내보내기 **`348.90 fps`**; `ETag/304` 60Hz 쾌적 재생; **Tela 탐지 0회** | **PASS** |
| 9 | **Tela `v0.5.24–v0.5.25` 호환 검증** | `TelaEngineManager` + 실기 GPU 스모크 | `v0.5.25`(+8 팩) + `SHA256SUMS.txt` 설치 & `pi-H3 1.5`/`Viggle-Remake`/`tela serve` 동적 LoRA 검증 통과 | **PASS** |

---

<details>
<summary><b>🛠️ 소스에서 빌드 및 패키징 (Windows 10/11)</b></summary>

### 필수 요구 사항
- Windows 10/11 x64, Visual Studio 2022+ (MSVC C++20) & CMake 3.24+
- Node.js 22+ & `pnpm` 10+

```powershell
# 1. 네이티브 의존성 가져오기 (wgpu-native, FFmpeg 9.1 LGPL v3.0, miniaudio, nlohmann/json)
pwsh -File scripts/fetch-deps.ps1

# 2. JS 의존성 설치 및 네이티브 CLI / 단일 Node-API 애드온 직렬 빌드
pnpm install
pnpm build:native
pnpm build:addon

# 3. v2.0.0 전체 품질 게이트 실행
node scripts/codegen-mcp-schema.mjs --check --strict-cpp
node scripts/check-studio-i18n.mjs
node scripts/check-testid-conflicts.mjs
pnpm selftest
pnpm test:unit && pnpm typecheck && pnpm build
pnpm mcp:check
pnpm release:dry-run
pnpm test:mcp:full
pnpm test:ui

# 4. 데스크톱 앱 실행 또는 ./dist/에 Windows 설치 파일 빌드
.\start-directcut.bat
# 또는:
pnpm dev
pnpm dist:win
```

</details>

---

<a id="faq-ko"></a>

## ❓ 자주 묻는 질문 (FAQ)

<details>
<summary><b>1. 기존 `.room`, `.dcut` 및 구버전 DirectStudio `.dstudio` 프로젝트와 호환되나요?</b></summary>
네. DirectCut `v2.0.0`은 **통합 단일 파일 `.dcut` v2 컨테이너**(한 파일에 편집 `project`와 AI 제작 `studio`를 함께 저장)를 도입했으며 표준 `.room`, 기존 `.dstudio`/`.dstudio.zip` 프로젝트를 모두 무손실 양방향으로 지원합니다. 새 계보 필드(`studioShotId`, `studioTakeId`, `studioProjectPath`)는 미사용 시 생략되며 구버전 `.dstudio`의 하드코딩 로컬 드라이브 경로는 로컬 설정 가져오기 후 저장 시 자동 제거됩니다.
</details>

<details>
<summary><b>2. 영상 편집만 하려는데 Tela나 47–204 GB 모델을 설치해야 하나요?</b></summary>
전혀 필요 없습니다. 설치 파일에는 Tela 바이너리도 모델 가중치도 없으며 4K60 편집·컬러·자막·오디오·하드웨어 내보내기 기능이 즉시 작동합니다. 설정에서 **편집 전용 모드**(또는 `DIRECTCUT_EDIT_ONLY=1`)를 켜면 AI 단계를 완전히 숨기고 Tela 탐지도 0회로 유지됩니다.
</details>

<details>
<summary><b>3. AI 에이전트가 대용량 모델을 임의로 받거나 타임라인을 망가뜨리면 어떻게 하나요?</b></summary>
모델·엔진 관리에서는 `manage_engine`이 **5 GB** 임계치 및 미동의 라이선스 게이트(`PENDING_USER_CONFIRMATION`)를 적용해 데스크톱 UI에서 사용자의 직접 승인을 받아야만 실행됩니다. 타임라인 편집은 `?draft=` 샌드박스, 양 엔진 통합 `batch_edit` 원자적 롤백, `manage_versions` 스냅샷, 200단계 Undo가 보호합니다.
</details>

<details>
<summary><b>4. Windows `v2.0.0` 설치 시 SmartScreen 경고가 뜨는 이유는 무엇인가요?</b></summary>
현재 `v2.0.0` Windows 설치 파일은 상용 EV 코드 서명 없이 `--unsigned` 모드로 빌드되었습니다. 동봉된 `SHA256SUMS.txt` 해시를 대조한 뒤 **추가 정보 → 실행**을 클릭하세요.
</details>

<details>
<summary><b>5. DirectCut, FFmpeg, Tela 및 AI 모델의 라이선스는 어떻게 구분되나요?</b></summary>
DirectCut 본체는 **GNU GPL v3.0 or later**([LICENSE](LICENSE))와 **상업용 듀얼 라이선스**([COMMERCIAL_LICENSE.ko.md](COMMERCIAL_LICENSE.ko.md) · [CLA.ko.md](CLA.ko.md) · [TRADEMARKS.ko.md](TRADEMARKS.ko.md))를 따릅니다. 창작자가 내보낸 결과물이나 외부 프로세스 MCP 연결에는 GPL이 전염되지 않습니다. FFmpeg 9.1은 `app.asar` 외부에 순수 **GNU LGPL v3.0** 공유 라이브러리로 동적 링크됩니다. 외부 **Tela**(`BUSL-1.1`)와 Hugging Face 모델은 **번들·재배포하지 않으며**, 사용자가 각 라이선스 동의 후 직접 다운로드합니다([THIRD_PARTY_NOTICES.ko.md](THIRD_PARTY_NOTICES.ko.md)).
</details>

---

## 📄 작성자 · 라이선스 · 문서 · 크레딧

- **작성자 및 저작권자**: **方知微 (Fang Zhiwei)** ([`@superfang119`](https://github.com/superfang119))
- **듀얼 라이선스 · 거버넌스**: **GPL-3.0-or-later OR Commercial** — [LICENSE](LICENSE), [COMMERCIAL_LICENSE.ko.md](COMMERCIAL_LICENSE.ko.md), [CLA.ko.md](CLA.ko.md), [TRADEMARKS.ko.md](TRADEMARKS.ko.md), [THIRD_PARTY_NOTICES.ko.md](THIRD_PARTY_NOTICES.ko.md), [CONTRIBUTING.ko.md](CONTRIBUTING.ko.md)를 참고하세요.
- **엔지니어링 문서(4개 국어 동기화 · 총 125편)**: 총괄 색인은 [docs/i18n/ko/INDEX.md](docs/i18n/ko/INDEX.md) 및 [docs/INDEX.md](docs/INDEX.md)에서 확인할 수 있습니다 (주요 보고서: **[v2.0.0 캔버스 v2.5 업그레이드 총괄(중국어 원문)](docs/总结/31-DirectCut-v2.0.0-对标OpenTV创作画布全量升级总结.md)**, **[v2.0.0 Tela v0.5.25 & 성능 총괄(중국어 원문)](docs/总结/30-DirectCut-v2.0.0-Tela全量模型接入与全栈性能优化总结.md)**, **[v2.0.0 단일 앱 통합 풀스택 검수 보고서(중국어 원문)](docs/测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)**, **[v2.0.0 UI 정밀화·종결 검수 보고서(중국어 원문)](docs/测试/41-DirectCut-v2.0.0-UI精修与功能闭环终验报告.md)**, **[AI Agent 가이드(`135/135`)](docs/i18n/ko/AI_AGENT_GUIDE.md)**, **[공식 `directcut-editor` Agent Skill](skills/directcut-editor/SKILL.md)**).
- **크레딧**: `.room` 단일 파일 오픈 편집 패러다임을 개척한 [robbietilton/Editroom](https://github.com/robbietilton/Editroom) (MIT License)에 깊은 감사를 전합니다.

<div align="center">

<br />

**DirectCut v2.0.0이 로컬 AI 제작과 4K60 전문 편집을 하나로 이어 주었다면 저장소에 ⭐ Star를 눌러 응원해 주세요!**

[![Download v2.0.0](https://img.shields.io/badge/Get%20DirectCut%20v2.0.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v2.0.0)
[![English README](https://img.shields.io/badge/Read-English%20README-3b82f6?style=for-the-badge)](README.md)
[![简体中文 README](https://img.shields.io/badge/阅读-简体中文说明-10b981?style=for-the-badge)](README.zh-CN.md)
[![日本語 README](https://img.shields.io/badge/読む-日本語版%20README-8b5cf6?style=for-the-badge)](README.ja.md)

</div>
