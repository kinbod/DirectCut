<div align="center">

<img src="apps/desktop/build/icon.png" alt="DirectCut Logo" width="108" />

# DirectCut

**오픈소스 · 로컬 퍼스트 AI 네이티브 영상 편집 스튜디오 —— C++20 & WebGPU 4K 135 FPS(캐시 시 363.9 FPS) 실시간 합성, 전체 기능 89/89 MCP 제어, CapCut 스타일 4구역 스튜디오, 월 구독료 없음, `.room` 프로젝트 100% 무손실 양방향 호환.**

[![Release v1.5.0](https://img.shields.io/badge/Release-v1.5.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![Windows x64](https://img.shields.io/badge/Download-Windows%20x64-0078d6?style=for-the-badge&logo=windows)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![MCP Tools 89/89](https://img.shields.io/badge/MCP%20Tools-89%2F89%20(100%25)-10b981?style=for-the-badge)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![4K GPU 135 FPS](https://img.shields.io/badge/4K%20GPU-135.2%20FPS-8b5cf6?style=for-the-badge)](#benchmarks-ko)
[![License GPLv3 OR Commercial](https://img.shields.io/badge/License-GPLv3%20%2F%20Commercial-3b82f6?style=for-the-badge)](LICENSE)

[![Cross-Platform CI](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml/badge.svg)](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml)

[v1.5.0 다운로드](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) ·
[AI 편집 데모](#demo-ko) ·
[30초 빠른 시작](#quickstart-ko) ·
[AI Agent 가이드](docs/i18n/ko/AI_AGENT_GUIDE.md) ·
[주요 기능](#capabilities-ko) ·
[벤치마크](#benchmarks-ko) ·
[FAQ](#faq-ko) ·
[English](README.md) ·
[简体中文](README.zh-CN.md) ·
[日本語](README.ja.md)

<br />

<img src="docs/assets/hero-workspace.jpg" alt="DirectCut v1.5.0 CapCut 스타일 4구역 데스크톱 스튜디오 —— 상시 7종 리소스 독, 실시간 WebGPU 프리뷰, 5탭 속성 인스펙터, 멀티 타임라인, 89개 MCP 도구 상태" width="100%" />

<sub><em>CapCut 스타일 4구역 워크스페이스: 30fps 호버 라이브 카드가 탑재된 7종 리소스 독, WebGPU 제로카피 합성 프리뷰, 5탭 속성 인스펙터, 프레임 단위 마그네틱 멀티 타임라인 및 89개 MCP 제어 평면이 모두 로컬에서 실행됩니다.</em></sub>

</div>

---

<a id="why-ko"></a>

## ✨ 왜 DirectCut인가요?

대부분의 AI 영상 도구는 비싼 월 구독료와 함께 원본 영상을 클라우드에 업로드하게 만들거나, 기존 편집기 구석에 컷 편집조차 서툰 작은 채팅창만 붙여 놓았습니다. **DirectCut은 아키텍처부터 완전히 다릅니다.** 하드웨어 가속 기반의 **C++20 + `wgpu-native` + FFmpeg 9.1 LGPL** 논리니어 영상 편집기(NLE)로, 설계 첫날부터 **모든 편집 기능을 AI 에이전트가 안전하고 정밀하게 직접 제어**할 수 있도록 구현되었습니다.

- 🤖 **100% 전체 소프트웨어 MCP 제어 (`89 / 89` 도구 + OS GUI 네이티브 대화상자 연동)**: 프레임 정밀 마그네틱 편집, 클립 병합(`merge_clips`), 단일 프로젝트 내 멀티 타임라인 관리(`manage_timelines`), 112종 실시간 WGSL FX·트랜지션·룩, 8종 GPU 블렌드 모드 및 수평/수직 반전, DirectWrite 컬러 이모지·15개 언어 프리셋, 28종 범용 클립 모션, 8종 2D SDF 도형, 30종 CC0 오프라인 AI 오디오 에셋, 베지어 키프레임, 멀티캠 전환, 스크립트·자막 연동까지 Streamable HTTP(`/mcp`)와 stdio(`directcut-cli --mcp`)로 완전 공개합니다.
- ⚡ **C++20 + WebGPU 4K 135 FPS & 오프라인 음성 자막 동기화**: 프로세스 내 **`sherpa-onnx` C-API**(`SenseVoice-Small INT8` + `Silero-VAD v5`) 및 PCM 온셋 스냅 기반 줄겹침 방지 동적 자막, 듀얼 스테이징 링(4K 3레이어 **`7.40 ms / 135.19 fps`**), 상주 정적 텍스처 캐시(**`2.75 ms / 363.89 fps`**, **`2.69×` 가속**), SPSC 내보내기(1080p 정적 **`351.98 fps`**)를 제공합니다.
- 🛡️ **샌드박스 가편집(`?draft=`) & 원자적 롤백**: AI가 격리된 `?draft=` 타임라인 위에서 Ghost Clips 애니메이션과 함께 편집안을 구성하면, 사용자가 스페이스바로 미리보기를 확인한 뒤 한 번의 클릭으로 적용하거나 깔끔하게 되돌릴 수 있습니다(200단계 실행 취소 및 버전 스냅샷 지원).
- 🔄 **`.room` & `.dcut` 100% 무손실 양방향 호환**: 표준 `.room` 프로젝트([robbietilton/Editroom](https://github.com/robbietilton/Editroom) 호환)와 네이티브 `.dcut` 프로젝트를 손실 없이 읽고 저장하며, 확장 기능을 쓰지 않을 때는 불필요한 필드 오염이 전혀 남지 않습니다.

| 비교 항목 | 클라우드 AI 영상 SaaS | 기존 데스크톱 NLE | **DirectCut `v1.5.0`** |
|---|---|---|---|
| **비용 및 개인정보** | 월 구독료 · 원본 영상 클라우드 전송 | 영구 구매 또는 구독 · 로컬 실행 | **GPLv3 오픈소스 · 100% 로컬 완결** |
| **AI 제어 깊이** | 블랙박스 생성 · 세밀한 수정 어려움 | API 없음 또는 제한적 플러그인 | **89 / 89 네이티브 MCP + OS GUI + `?draft=`** |
| **미리보기 및 렌더링** | 클라우드 대기열 지연 | 빠른 GPU · 폐쇄적 플러그인 SDK | **C++20 + WebGPU (4K `135.2 fps` · 캐시 `363.9 fps`) + NVENC** |
| **음성·대본 편집** | 토킹헤드 위주 제한 | 유료 애드온 또는 경직된 워크플로 | **`sherpa-onnx` + 과밀 방지 동적 자막 + `timeline.md`** |
| **프로젝트 호환성** | 플랫폼 종속 포맷 | 독점 바이너리 포맷 | **무손실 `.room` + `.dcut` + FCPXML 1.10** |

---

<a id="demo-ko"></a>

## 🎬 실시간 AI 자동 편집 데모

외부 AI 에이전트가 **Streamable HTTP MCP**로 DirectCut에 연결해 멀티트랙 타임라인에 Ghost Clips 애니메이션으로 클립을 배치하고, 트랜지션과 원형 PIP(화면 속 화면)를 구성하며, `?draft=` 샌드박스에서 **96개 편집 작업**을 실시간 적용하는 화면입니다:

<div align="center">

<img src="docs/assets/demo-mcp-live.gif" alt="DirectCut 실시간 AI MCP 편집 데모 —— 멀티 에이전트 Ghost Clips 배치, 트랜지션, PIP 레이아웃 및 드래프트 확인" width="96%" />

</div>

**연결 즉시 AI 에이전트에게 시킬 수 있는 작업 예시:**

> *"촬영 폴더의 클립들을 가져와서 Silero-VAD로 음성 구간을 감지하고 무음과 군더더기 구간을 잘라낸 뒤, 드래프트 내 V1/A1 트랙에 60초 하이라이트 가편집을 구성해 줘."*

> *"시퀀스를 9:16 세로 화면으로 리프레임하고 `18×32` 얼굴 회피 안전 영역을 켠 다음, 바이럴 캡슐 자막 프리셋을 적용하고 컷 확인용 콘택트 시트를 출력해 줘."*

> *"메인 클립에 Film Print 룩과 은은한 Handheld Shake WGSL 효과를 적용하고, 오디오를 `-14 LUFS`(`-1.0 dBTP` 리미터)로 정규화한 뒤 Export QA를 거쳐 1080p NVENC MP4로 내보내 줘."*

> *"3대의 카메라 앵글을 오디오 상호상관으로 멀티캠 그룹에 동기화하고, 음향 싱크 어긋남 없이 비트에 맞춰 앵글을 전환해 줘."*

---

<a id="quickstart-ko"></a>

## 🚀 빠른 시작: 다운로드 & 30초 만에 AI 연결

### 1. DirectCut `v1.5.0` 다운로드 (Windows x64)

별도의 Python 환경, 수동 FFmpeg 설치, 컴파일러 없이 바로 실행할 수 있습니다. 동적 링크된 **FFmpeg 9.1(LGPL v3.0)**, `wgpu_native.dll`, WGSL 셰이더, 30종 오프라인 CC0 오디오 에셋, `directcut-cli.exe`가 모두 깔끔하게 패키징되어 있습니다.

| 패키지 | 추천 대상 | 다운로드 |
|---|---|---|
| **Windows x64 설치 버전 (NSIS Setup)** | 일반 데스크톱 사용, 시작 메뉴 등록 및 `.room`/`.dcut` 파일 연결 | [**`DirectCut-1.5.0-win-x64-setup.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |
| **Windows x64 포터블 버전 (Portable)** | 설치 없는 단일 실행 파일 (USB 또는 테스트 워크스테이션용) | [**`DirectCut-1.5.0-win-x64-portable.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |
| **체크섬 및 업데이트 메타데이터** | 다운로드 무결성 검증 (`SHA256SUMS.txt`, `latest.yml`, `appcast.xml`) | [**릴리스 에셋 전체 보기**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |

> **미서명 빌드 안내:** 현재 `v1.5.0` Windows 바이너리는 상용 EV 코드 서명 없이 `--unsigned` 모드로 빌드되었습니다. 최초 실행 시 Windows SmartScreen 경고가 나타나면 `SHA256SUMS.txt`의 SHA-256 해시를 검증한 후 **추가 정보 → 실행**을 눌러 시작하세요. macOS(`dmg`/`zip`) 및 Linux(`AppImage`/`deb`) 빌드 워크플로도 [ci-cross-platform.yml](.github/workflows/ci-cross-platform.yml)에 구성되어 있어 소스에서 직접 빌드할 수 있습니다.

### 2. 30초 만에 AI 에이전트 연결하기

DirectCut 데스크톱을 실행하면 DNS 리바인딩 보호가 적용된 로컬 루프백 MCP 서버가 자동 시작됩니다. 앱 내 원클릭 설치 모달을 통해 **Claude Code, Codex CLI, Claude Desktop, Cursor, Antigravity, Windsurf**에 바로 연결할 수 있습니다.

**옵션 A — Streamable HTTP MCP (데스크톱 실시간 화면 & 애니메이션 연동)**

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

**옵션 B — 헤드리스 Stdio 브리지 (`directcut-cli --mcp`)**

```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "cursor"]
    }
  }
}
```

**옵션 C — 공식 크로스 에이전트 Skill (`directcut-editor`)**

**Antigravity, Claude Code, Codex CLI, Cursor**에 [skills/directcut-editor/SKILL.md](skills/directcut-editor/SKILL.md)를 설치하거나 불러오면 **89개 MCP 도구 카탈로그**, 4대 실전 레시피, 파라미터 주의사항, 정량 + 시각 **듀얼 리뷰 QA SOP**, 무의존 Node 22 검증 스크립트(`check_directcut_mcp.mjs` / `dual_review_runner.mjs`)를 즉시 활용할 수 있습니다.

---

<a id="capabilities-ko"></a>

## 🎨 주요 기능 및 비주얼 갤러리

<div align="center">

<img src="docs/assets/features-showcase.jpg" alt="DirectCut 기능 쇼케이스 —— 멀티 에이전트 Ghost Clips, 5탭 GPU 비주얼 갤러리 (18 FX / 16 트랜지션 / 14 룩 / 8 레이아웃 / 12 텍스트 애니메이션), 다중 레이어 PIP 및 자막, 9:16 Auto-Reframe" width="100%" />

<sub><em>왼쪽 위부터 시계 방향: 멀티 에이전트 Ghost Clips 타임라인 오케스트레이션 · 5탭 GPU 비주얼 갤러리 · 9:16 Auto-Reframe & 얼굴 회피 안전 영역 · 다중 레이어 PIP & 비교 오버레이.</em></sub>

<br /><br />

<img src="docs/assets/text-animations-12-grid.jpg" alt="DirectCut 12종 프로 텍스트 애니메이션 실기 렌더링 —— Mask Reveal, Blur Reveal, Tracking Expand, Bounce Drop, Rapid Zoom, Highlight Underline, Char Stagger, Wave Motion, Outline Fill, Cross Slide, Slice Split, Width Morph" width="100%" />

<sub><em>네이티브 C++20 + `h264_nvenc` 1080p60으로 렌더링된 내장 12종 프로 텍스트 애니메이션 (4개 카테고리 × 3: Entrance / Impact / Stylish / Transition).</em></sub>

<br /><br />

<img src="docs/assets/portrait-matte-showcase.jpg" alt="DirectCut AI 인물 누끼 & 원클릭 글자 뒤배치 쇼케이스 —— 크로마키 없는 자연광 실사 원본, 글자 뒤배치 샌드위치 합성, MODNet ONNX 배경 교체, 내장 가이드 필터 비교" width="100%" />

<sub><em>크로마키 없는 2K 실사 테스트: 원클릭 글자 뒤배치 <code>text_behind</code> (인물 전경 + 최상단 자막), 온디맨드 25 MB Apache-2.0 <code>MODNet ONNX</code> 배경 합성(<code>cutout</code>) 및 무의존 C++20 가이드 필터 폴백 A/B 비교.</em></sub>

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🎞️ 프레임 정밀 멀티 타임라인 · GPU 블렌드 · DirectWrite 타이포그래피
- **프레임 정밀 퀀타이즈 · 마그네틱 연동 · 클립 병합(`merge_clips`)**: 프레임 경계 퀀타이즈로 **미리보기와 내보내기 픽셀 일치**를 보장하며, 마그네틱 타임라인과 오버레이/자막 연동 및 인접 클립 병합(`merge_clips`) 지원
- **단일 프로젝트 멀티 타임라인(`manage_timelines`) & 8종 GPU 블렌드 · H/V 반전**: 하나의 프로젝트에 여러 편집 시퀀스를 탭으로 구성·전환하고, 8종 실시간 WGSL 블렌드 모드 및 수평/수직 반전(`flipH`/`flipV`) 적용
- **DirectWrite + Direct2D 컬러 이모지 · 15개 언어 프리셋 · 둥근 배경 & 도형 정밀 제어**: Windows 네이티브 DirectWrite 컬러 이모지, 한국어·중국어·아랍어·힌디어·태국어 등 **15개 언어 프리셋 및 RTL(BiDi)**, 둥근 타이틀 배경(`TextBackground`), 별/그라데이션/윤곽선/그림자 2D SDF 도형(`manage_shape`)
- **CapCut 4구역 스튜디오 · 112종 WGSL 카탈로그(`44 + 32 + 36`)**: 7종 독 + 5탭 인스펙터 + **30fps 호버 카드**, 44종 FX, 32종 독립 **`Transition` 클립**, 36종 필름 룩, 28종 모션(`set_clip_motion`)
- **19종 자막 · 12종 텍스트 애니메이션 & 9속성 베지어**: `de Casteljau` 분할, **FlexCrop / 8종 레이아웃**, **Auto-Reframe**, **`18×32` 얼굴 회피**, **NCC 트래킹**, **멀티캠 동기화**, **`Y` 키 Slip**

</td>
<td width="50%" valign="top">

### 🔊 방송급 오디오 · 30종 AI 음원 · FFmpeg 9.1 내보내기
- **내장 30종 CC0 오프라인 AI 오디오 에셋(`sound_library`)**: 빌드 시 SHA-256 무결성 검증된 로열티 프리 BGM & SFX 라이브러리를 즉시 미리듣기 및 트랙 믹싱 지원
- **하드웨어 인코딩 (`NVENC` / `HEVC`)**: 10-bit **HLG & PQ HDR**, Apple **ProRes 422 HQ / 4444**, 24-bit WAV, FCPXML 1.10, `.srt` / `.vtt`
- **`ffmpeg_filter` 파이프라인**: 네이티브 `libavfilter` 그래프 검증, 픽셀 슬롯 PIP 배치, `libass` 자막 하드코딩, 트루 피크 `alimiter`(`<= -1.3 dBTP`)
- **`miniaudio` 마스터 클럭**: WASAPI / CoreAudio / PipeWire 락프리 믹서, 자동 더킹(`duckUnder`), **ITU-R BS.1770-4** 라우드니스 정규화(`-14 LUFS`), WSOLA 피치 유지 배속 및 2단계 **MMSE-LSA 음성 분리**
- **3-in-1 비디오 스코프**: 64-bin PMF 히스토그램, RGB 퍼레이드, 웨이브폼 (12색상 톤 및 색편향 진단 포함)

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧠 로컬 AI · 스크립트 & 대본 기반 편집
- **동적 ONNX Runtime (C API v28)**: **Silero-VAD**, `YuNet` 얼굴 검출, `CLIP ViT-B/32`, Aesthetic MLP, **MODNet** 인물 누끼 등 9개 로컬 모델 통합 관리 (SHA-256 검증 · SSRF 차단 · 모델별 독립 라이선스 표시)
- **크로마키 없는 AI 인물 누끼 & 원클릭 글자 뒤배치 (Text Behind)**: `portrait_matte` (`cutout` / `text_behind`)로 트랙 복제 없이 상단 타이틀과 12종 텍스트 애니메이션을 인물 뒤로 깔끔하게 샌드위치 합성
- **선언형 `timeline.md` (`script_edit`)**: Markdown을 편집하듯 타임라인 구조를 바꾸고, 콘텐츠 해시 검증으로 오래된/변조된 편집을 막으며 영상·오디오에 동기 적용
- **단어 단위 대본 편집 (`transcript_edit`)**: 추임새, 긴 공백, 무음 구간을 영상과 오디오 트랙에 맞춰 연동 컷 편집
- **듀얼 리뷰 시각 검수 루프**: `verify_export_qa`가 블랙/프리즈/`>4.2s` 정적 샷/과다 노출/자막 Y 점프를 탐지해 구조화된 `repair_patches`를 생성하며, `view_contact_sheet`(`review_36`/`review_108` 페이지네이션 직스캔) 및 `?draft=` 샌드박스로 정밀 보완 수정 지원

</td>
<td width="50%" valign="top">

### 🔒 형식적 불변량 & 속성 기반 테스트
- **12대 시스템 불변량 명세**: 실행 취소/다시 실행 자산 격리, 잠긴 트랙 겹침 해결, 정지 프레임 정적 수정자 보존, FlexCrop 경계 처리, SpeedRamp 적분 단조성, `de Casteljau` 분할 오차 한계 증명
- **결정적 PRNG 속성 기반 테스트**: C++20 스위트(10개 `PROP.*`, 각 150–400회 무작위 검증) + TypeScript 스위트(6개, 각 150–300회)
- **제로 할당 핫패스**: $O(\log N)$ 이진 탐색 타임라인/자막 조회 + 단조 증가 `localSyncSeqRef` 가드로 렌더러 구버전 스냅샷 역전 덮어쓰기 원천 차단

</td>
</tr>
</table>

<details>
<summary><b>🧰 전체 89개 MCP 도구 목록 (자동 E2E 게이트에서 100% 커버리지 검증)</b></summary>

| 분류 | 도구 이름 | 개수 |
|---|---|---:|
| **미디어 관리 · AI 분석** | `list_media`, `import_media`, `download_media`, `analyze_media`, `get_transcript`, `look_at_media`, `note_media`, `search_media`, `organize_media`, `relink_media`, `transcribe_media`, `model_manager` | 12 |
| **타임라인 · 멀티 타임라인 · 도형 · 스크립트** | `get_project`, `add_clip`, `add_title`, `manage_shape`, `move_clip`, `trim_clip`, `split_clip`, `merge_clips`, `delete_clips`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `add_track`, `set_track`, `delete_track`, `add_solid`, `set_solid_color`, `close_gaps`, `set_in_out`, `set_marker`, `delete_markers`, `set_sequence`, `manage_timelines`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `multicam_edit`, `manage_transition_clip` | 29 |
| **FX · 모션 · 컬러 · 구도** | `set_speed`, `set_speed_ramp`, `set_captions`, `import_export_captions`, `set_grade`, `list_looks`, `set_effects`, `set_transform`, `set_transition`, `set_title_style`, `set_clip_motion`, `copy_attributes`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter` | 17 |
| **오디오 · 음원 라이브러리 · 내보내기** | `set_audio`, `sound_library`, `remove_silences`, `measure_loudness`, `get_frame`, `get_histogram`, `get_scopes`, `view_contact_sheet`, `export`, `export_status`, `verify_export_qa` | 11 |
| **디렉터 · 샌드박스 · UI 제어** | `auto_edit`, `magic_director`, `batch_edit`, `draft_session`, `history`, `playback`, `new_project`, `open_project`, `save_project`, `load_demo_media`, `remove_media`, `project_health_check`, `case_library`, `manage_versions`, `set_ui_state`, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater` | 20 |

<sub>총 89개 도구(`12 + 29 + 17 + 11 + 20 = 89`, `native/mcp/src/mcp_schemas.cpp` 정의)는 매 `pnpm test:mcp` 및 `pnpm test:mcp:full` 실행 시 `called=89/89 missing=none` 단언문으로 100% 검증됩니다.</sub>

</details>

---

## 🏗️ 시스템 아키텍처

```mermaid
flowchart LR
    Agent["AI 에이전트 (Claude / Codex / Cursor / Antigravity)"] <-->|"Streamable HTTP /mcp 또는 --mcp stdio"| MCP["89도구 MCP 제어 평면 + ?draft= 샌드박스"]
    MCP <-->|"Node-API v8 (directcut_core.node)"| Desktop["Electron 35 + React 19 UI (CapCut 4구역 + 멀티 타임라인 + WebGL2 PBO)"]
    MCP --> Core["C++20 코어 엔진 (.room / .dcut / 프레임 정밀 마그네틱 / Undo / Script)"]
    Core --> GPU["wgpu-native WGSL GPU (8 블렌드 + 112 FX + DirectWrite 텍스트)"]
    Core --> Media["FFmpeg 9.1 LGPL v3.0 (D3D11VA / NVENC / ProRes / libavfilter / libass)"]
    Core --> Audio["miniaudio 마스터 클럭 (WASAPI / BS.1770-4 / 30종 CC0 음원)"]
    Core --> AI["동적 ONNX & sherpa-onnx C-API (SenseVoice / Silero-VAD / MODNet / YuNet / CLIP)"]
```

---

<a id="benchmarks-ko"></a>

## 📊 검증된 `v1.5.0` 성능 벤치마크 및 품질 게이트

Windows 11 x64 (`NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / NVENC]`) 실측 결과:

| # | 게이트 / 벤치마크 | 실행 명령 | 검증 결과 | 상태 |
|---:|---|---|---|---|
| 1 | **4K 3레이어 GPU 합성** | `pnpm bench` | 상주 텍스처 캐시: **`2.75 ms / 363.89 fps`** (`2.69×` 가속); 스테이징 링 **`7.40 ms / 135.19 fps`**; 기본 3레이어 **`11.36 ms / 88.02 fps`**; 4K 32³ LUT **`7.96 ms / 125.59 fps`** | **PASS** |
| 2 | **1080p SPSC 듀얼 스레드 내보내기** | `pnpm bench` | 정적 패스트패스: **`351.98 fps`** (`426.17 ms` / 150f); 동적 + 32³ LUT: **`112.18 fps`** (`1337.09 ms`, `h264_nvenc`); 12fps mmap 역재생: **`1417.48 fps`** (`0.71 ms`) | **PASS** |
| 3 | **C++20 헤드리스 셀프테스트** | `pnpm selftest` | **299 / 299 passed, 0 failed** (`WAVE4`, `10 PROP.*`, `ASR_V1_2.*`, `sherpa-onnx 1.13.8`, `TEXT_ANIM.*`, `PORTRAIT_MATTE.*`, `DUAL_REVIEW.*` 포함) | **PASS** |
| 4 | **컬러 카드 & HDR10 왕복** | `pnpm format-check` | Film print 32³ LUT `MAE = 0.3093`, `max_abs_err = 1/255`; H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ | **PASS** |
| 5 | **데스크톱 단위 테스트 & 타입 체크** | `pnpm test:unit && pnpm typecheck && pnpm build` | **74 / 74 passed, 0 failed** (`skipped = 0`) · **0 TS errors** · Vite 빌드 `1.06s` | **PASS** |
| 6 | **실제 HTTP MCP E2E (89/89)** | `pnpm test:mcp:full` | **95 / 95 passed** (`30.39s`, **`called=89/89 missing=none`**) + NVENC 720p / 9:16 내보내기 및 보안 검증 | **PASS** |
| 7 | **CDP 클릭 수준 데스크톱 UI** | `pnpm test:ui` | **17 / 17 passed** (`249.68s`); `blendOpts=8`, H/V 반전, 멀티 타임라인(`tabs=2`) 검증 (**0 에러**) | **PASS** |
| 8 | **릴리스 드라이런 & 패키징** | `pnpm release:dry-run` / `pnpm dist:win` | **`DRY-RUN OK (v1.5.0)`** · Setup `163.55 MiB` + Portable `147.79 MiB` + `SHA256SUMS.txt` | **PASS** |

---

<details>
<summary><b>🛠️ 소스에서 빌드 및 패키징 (Windows 10/11)</b></summary>

### 필수 요구 사항
- Windows 10/11 x64, Visual Studio 2022+ (MSVC C++20) & CMake 3.24+
- Node.js 22+ & `pnpm` 10+

```powershell
# 1. 네이티브 의존성 가져오기 (wgpu-native, FFmpeg 9.1 LGPL v3.0, miniaudio, nlohmann/json)
pwsh -File scripts/fetch-deps.ps1

# 2. JS 의존성 설치 및 네이티브 CLI / Node-API 애드온 직렬 빌드
pnpm install
pnpm build:native
pnpm build:addon

# 3. 전체 듀얼 트랙 검증 게이트 실행
pnpm selftest
pnpm format-check
pnpm bench
pnpm test:unit && pnpm typecheck && pnpm build
pnpm release:dry-run
pnpm test:mcp:full
pnpm test:ui

# 4. 데스크톱 앱 실행 또는 ./dist/에 Windows 설치 파일 빌드
.\start-directcut.bat
# 또는:
pnpm dev
# 설치 패키지 생성:
npx --yes electron-builder --config electron-builder.yml --projectDir apps/desktop --win nsis portable --x64 --publish never "--c.electronDist=node_modules/electron/dist"
```

</details>

---

<a id="faq-ko"></a>

## ❓ 자주 묻는 질문 (FAQ)

<details>
<summary><b>1. 기존 `.room` 프로젝트 파일과 100% 양방향 호환되나요?</b></summary>
네. DirectCut은 표준 `.room` 파일을 손상 없이 읽고 쓸 수 있습니다. `v1.5.0`에서 추가된 필드(WGSL 이펙트 스택, 베지어 키프레임, FlexCrop, 멀티캠 그룹, `clipMotion`, 2D SDF 도형, 독립 트랜지션 클립, `textAnimation`, `portraitMatte`, `maxCharsPerLine`, Hex 마커 색상, `frameQuantize` / `magneticTimeline` / `linkage`, 멀티 타임라인 `timelines`, `blendMode` / `flipH` / `flipV`, `TextBackground`, `writingDirection` 등)는 희소 저장(sparse storage) 방식을 사용하여 미사용 시 전혀 출력되지 않으며, C++ `--selftest`와 Node 속성 테스트 양쪽에서 왕복 검증을 통과했습니다.
</details>

<details>
<summary><b>2. 내 영상이 클라우드에 업로드되거나 API 키가 필수인가요?</b></summary>
아니요. 타임라인 재생, GPU 셰이더, 오디오 파형, Silero-VAD, Whisper/ONNX 추론, 라우드니스 정규화 및 NVENC/ProRes 내보내기까지 모든 처리가 로컬 머신에서 100% 실행됩니다. 평소 사용하는 AI 클라이언트(Claude Code, Codex, Cursor 등)를 로컬 루프백 MCP로 연결하거나, 외부 모델 없이 로컬 결정적 패스트패스만으로 작동할 수 있습니다.
</details>

<details>
<summary><b>3. AI 에이전트가 타임라인을 잘못 편집하면 어떻게 복구하나요?</b></summary>
DirectCut은 3중 안전장치를 제공합니다: 격리된 `?draft=` 샌드박스(Ghost Clips 실시간 미리보기 및 확정 바 제공), 검증 실패 시 `batch_edit` 자동 원자적 롤백, 이름 지정 및 마일스톤 버전 스냅샷(`manage_versions`), 그리고 200단계 완전 실행 취소/다시 실행 스택을 지원합니다.
</details>

<details>
<summary><b>4. Windows `v1.5.0` 설치 시 SmartScreen 경고가 뜨는 이유는 무엇인가요?</b></summary>
현재 `v1.5.0` Windows 설치 파일은 상용 EV 코드 서명 인증서 없이 `--unsigned` 모드로 깔끔하게 빌드되었습니다. 모든 릴리스에는 `SHA256SUMS.txt`, `latest.yml`, `appcast.xml`이 함께 제공되므로, 바이너리 체크섬을 대조한 뒤 **추가 정보 → 실행**을 클릭하시면 됩니다.
</details>

<details>
<summary><b>5. DirectCut, FFmpeg 및 로컬 AI 모델의 라이선스 구조는 어떻게 나뉘나요?</b></summary>
DirectCut 본체는 **GNU GPL v3.0 or later**([LICENSE](LICENSE) 영문 원본)와 **상업용 듀얼 라이선스**([COMMERCIAL_LICENSE.ko.md](COMMERCIAL_LICENSE.ko.md) · [CLA.ko.md](CLA.ko.md) · [TRADEMARKS.ko.md](TRADEMARKS.ko.md))를 따릅니다. 창작자가 DirectCut으로 편집·내보낸 영상 결과물의 저작권은 100% 사용자에게 있으며, 외부 AI 에이전트가 프로세스 간 MCP HTTP/stdio로 연결해도 외부 코드로 GPL이 전염되지 않습니다(클로즈드 소스 상용 배포·OEM·App Store 배포 시에만 상업용 라이선스가 필요합니다). FFmpeg 9.1은 순수 **GNU LGPL v3.0** 공유 라이브러리(`avcodec-63.dll` 등, `--enable-gpl` / `libx264` / `libx265` 미포함)로 `app.asar` 외부 `resources/native/`에 동적 링크되어 있습니다. 선택적 AI 모델 가중치는 설치 파일에 포함되지 않고 사용자가 필요 시 온디맨드로 내려받으며 각 모델의 상류 라이선스를 따릅니다([THIRD_PARTY_NOTICES.ko.md](THIRD_PARTY_NOTICES.ko.md)).
</details>

---

## 📄 라이선스 · 문서 · 크레딧

- **작성자**: **方知微 (Fang Zhiwei)** ([`@superfang119`](https://x.com/superfang119))
- **듀얼 라이선스 · 거버넌스**: **GPL-3.0-or-later OR Commercial** — [LICENSE](LICENSE)(영문 원본), [COMMERCIAL_LICENSE.ko.md](COMMERCIAL_LICENSE.ko.md), [CLA.ko.md](CLA.ko.md), [TRADEMARKS.ko.md](TRADEMARKS.ko.md), [THIRD_PARTY_NOTICES.ko.md](THIRD_PARTY_NOTICES.ko.md), [CONTRIBUTING.ko.md](CONTRIBUTING.ko.md)를 참고하세요. FFmpeg 9.1 공유 라이브러리는 `app.asar` 외부에 GNU LGPL v3.0으로 동적 링크됩니다.
- **엔지니어링 문서(4개 국어 동기화)**: 분류된 아키텍처 설계서, 벤치마크 및 형식 검증 문서는 [docs/i18n/ko/INDEX.md](docs/i18n/ko/INDEX.md)에서 확인할 수 있습니다 (**[AI Agent 가이드 (89 MCP 도구)](docs/i18n/ko/AI_AGENT_GUIDE.md)**, **[공식 `directcut-editor` Agent Skill](skills/directcut-editor/SKILL.md)**, [Wave 4 아키텍처 설계(중국어 원문)](docs/模块设计/10-DirectCut-Wave4帧精确磁性多时间线混合模式与DirectWrite排版架构设计.md), [Wave 4 전 게이트 89도구 검증 보고서(중국어 원문)](docs/测试/28-DirectCut-Wave4全栈7大门禁与89工具100%覆盖验收报告.md), [MCP 연동 & 함정 회피 가이드](docs/i18n/ko/guides/04-mcp-83-tools-agent-guide.md), **[인물 누끼 & 글자 뒤배치 실전 가이드](docs/i18n/ko/guides/05-portrait-matte-text-behind-guide.md)**, **[듀얼 리뷰 시각 검수 실전 가이드](docs/i18n/ko/guides/06-dual-review-visual-qa-guide.md)**, **[듀얼 리뷰 실기 검수 보고서](docs/i18n/ko/reports/07-dual-review-qa-verification-report.md)**, **[인물 누끼 실기 벤치마크 보고서](docs/i18n/ko/reports/06-portrait-matte-benchmark-report.md)**, [4단계 심층 최적화 총괄 보고서](docs/i18n/ko/reports/01-four-phase-engineering-summary.md), [12종 프로 텍스트 애니메이션 아키텍처](docs/i18n/ko/reports/02-12-pro-text-animations-architecture.md), [12종 애니메이션 검증 & 1080p60 보고서](docs/i18n/ko/reports/05-12-pro-text-animations-verification.md), [형식적 불변량 및 속성 테스트 보고서](docs/i18n/ko/reports/03-formal-invariants-and-property-tests.md), [핫패스 벤치마크 보고서](docs/i18n/ko/reports/04-hotpath-performance-benchmarks.md)).
- **크레딧**: `.room` 단일 파일 오픈 편집 패러다임을 개척한 [robbietilton/Editroom](https://github.com/robbietilton/Editroom) (MIT License)에 깊은 감사를 전합니다.

<div align="center">

<br />

**DirectCut이 영상 편집 시간을 줄여주고 로컬 AI 워크플로를 열어주었다면 저장소에 ⭐ Star를 눌러 응원해 주세요!**

[![Download v1.5.0](https://img.shields.io/badge/Get%20DirectCut%20v1.5.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![English README](https://img.shields.io/badge/Read-English%20README-3b82f6?style=for-the-badge)](README.md)
[![简体中文 README](https://img.shields.io/badge/阅读-简体中文说明-10b981?style=for-the-badge)](README.zh-CN.md)
[![日本語 README](https://img.shields.io/badge/読む-日本語版%20README-8b5cf6?style=for-the-badge)](README.ja.md)

</div>
