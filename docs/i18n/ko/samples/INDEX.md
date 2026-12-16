> **언어 / Languages**: [English](../../en/samples/INDEX.md) · [简体中文](../../../../samples/INDEX.md) · [日本語](../../ja/samples/INDEX.md) · **한국어**

# DirectCut 내장 기본 테스트 미디어 및 5대 커뮤니티 사례집 색인 (`samples/`)

이 디렉터리는 바로 사용할 수 있는 두 가지 오픈소스 내장 에셋 모음을 제공합니다:
1. **[`samples/media/`](../../../../samples/media/) (기본 데모 미디어 팩, 7종)**: 로컬 **MiniMax H3-Image**와 **MiniMax H3**로 네이티브 생성되었으며, 첫 실행 체험 및 기본 기능 회귀 테스트에 사용됩니다(MEDIA 패널에서 **`Demo`** 또는 **`+ Load Demo Media`** 클릭 시 원클릭 가져오기).
2. **[`samples/cases/`](../../../../samples/cases/) (내장 5대 실제 커뮤니티 사례집, 25개 파일, 총 `9,933,046 B` / `9.47 MB`)**: 실제 Editroom 커뮤니티에서 호평받은 워크플로를 기반으로 제작된 경량 고화질 프로젝트 팩입니다. 소프트웨어 내 **Cases / 사례집** 창에서 원클릭으로 **"프로젝트 열기"** 또는 **"✨ AI 연출 재현"**을 실행하거나 MCP `#65 case_library`를 통해 전 과정을 자동화할 수 있습니다([`apps/desktop/electron-builder.yml`](../../../../apps/desktop/electron-builder.yml) `extraResources`에도 함께 패키징됨).

---

## 1. 기본 테스트 미디어 목록 ([`samples/media/`](../../../../samples/media/))

| 번호 | 파일명 | 유형 | 해상도 / 비율 | 생성 엔진 | 핵심 테스트 시나리오 |
|---|---|---|---|---|---|
| 01 | `01_coastal_cafe_16x9.mp4` | 영상 (오디오 포함) | `1280×720` (`16:9`) | H3-Image → MiniMax H3 (`turbo8` + `kj_sol`) | 16:9 메인 트랙 재생, Look / 3D LUT 색보정, 트랜지션 및 자연 파도 사운드스케이프 |
| 02 | `02_sunny_street_portrait_9x16.mp4` | 영상 (음성 대사 포함) | `720×1280` (`9:16`) | H3-Image → MiniMax H3 (`turbo8` + `kj_sol`) | 9:16 세로 원본 비율 및 16:9 필러박스, 네이티브 영어 대사, 보컬 분리 및 오디오 덕킹 |
| 03 | `03_golden_retriever_run_16x9.mp4` | 영상 (고역동 오디오 포함) | `1280×720` (`16:9`) | H3-Image → MiniMax H3 (`pih3_1_5_4step` + `kj_sol`) | 고역동 모션 트래킹, 7차원 AI 품질 채점, Auto Edit 자동 몽타주 및 속도 커브 |
| 04 | `04_sunlit_coffee_desk_16x9.jpg` | 이미지 | `1920×1080` (`16:9`) | MiniMax H3-Image (`4MP`) | 스틸 이미지 트랙 배치, Ken Burns 줌 인/아웃, Levels 히스토그램 및 7색상 영역 Hue/Sat 보정 |
| 05 | `05_botanical_poster_2x3.jpg` | 이미지 | `1080×1620` (`2:3`) | MiniMax H3-Image (`4MP`) | 2:3 세로 이미지 레터박스 표시, 둥근 페더 마스크 및 PiP 합성 |
| 06 | `06_greenscreen_host_1x1.jpg` | 이미지 (순수 그린스크린) | `1080×1080` (`1:1`) | MiniMax H3-Image (`4MP`, 4:4:4) | 1:1 정사각형 비율 테스트, 48³ Chroma Key 그린스크린 크로마키 및 스필 억제 |
| 07 | [`07_upbeat_124bpm_demo.m4a`](../../../../samples/media/07_upbeat_124bpm_demo.m4a) | 오디오 전용 | `48kHz Stereo` (`124 BPM`) | 결정론적 합성 드럼 + 일렉트릭 피아노 코드 | STFT 124 BPM 비트 검출, 타임라인 파형, Auto Edit 비트 싱크, 덕킹 및 `-14 LUFS` 정규화([`samples/cases/`](../../../../samples/cases/) 공용 BGM 겸용) |

---

## 2. 내장 5대 커뮤니티 사례집 목록 ([`samples/cases/`](../../../../samples/cases/) · 25개 파일 · `9.47 MB`)

### 2.1 SSOT 카탈로그, 템플릿 및 썸네일 (11개 파일)
- **SSOT 카탈로그**: [`samples/cases/catalog.json`](../../../../samples/cases/catalog.json) (`9,841 B`, `en / zh-CN / ja / fr / de / ko` 6개 언어 제목·소개, `prompt`, `highlights`, `recommendedExport` 포함)
- **경로 하드코딩 없는 5종 프로젝트 템플릿 ([`samples/cases/templates/`](../../../../samples/cases/templates/) `*.room.json`)**: 모두 `{{CASES_MEDIA}}` 및 `{{DEMO_MEDIA}}` 플레이스홀더를 사용하며, 런타임에 C++ `McpEngine`과 Electron 메인 프로세스 `caseLibrary.ts`가 로컬 절대 경로로 동적 해석합니다:
  1. [`case1_kiwi_vertical.room.json`](../../../../samples/cases/templates/case1_kiwi_vertical.room.json) (`10,042 B` · `1080×1920` 9:16 · 9클립 / 4에셋 · `6.80s` · `@KiwiCoderWu`)
  2. [`case2_kobin_kintsugi.room.json`](../../../../samples/cases/templates/case2_kobin_kintsugi.room.json) (`16,268 B` · `1920×1080` 16:9 · 11클립 / 5에셋 · `13.57s` · `@KobinFlow`)
  3. [`case3_birthday_montage.room.json`](../../../../samples/cases/templates/case3_birthday_montage.room.json) (`10,751 B` · `1920×1080` 16:9 · 8클립 / 4에셋 · `5.45s` · `@robbietilton`)
  4. [`case4_podcast_greenscreen.room.json`](../../../../samples/cases/templates/case4_podcast_greenscreen.room.json) (`9,742 B` · `1920×1080` 16:9 · 8클립 / 3에셋 · `10.77s` · `YouTube & Podcast`)
  5. [`case5_alpine_hdr_headless.room.json`](../../../../samples/cases/templates/case5_alpine_hdr_headless.room.json) (`5,784 B` · `1920×1080` 16:9 HDR · 4클립 / 2에셋 · `4.80s` · `Jarlan Perez`)
- **5장 `480×270` 실사 JPEG 썸네일 ([`samples/cases/thumbs/`](../../../../samples/cases/thumbs/) `*.jpg`)**:
  - [`case1_kiwi_vertical.jpg`](../../../../samples/cases/thumbs/case1_kiwi_vertical.jpg) (`17,399 B`), [`case2_kobin_kintsugi.jpg`](../../../../samples/cases/thumbs/case2_kobin_kintsugi.jpg) (`19,781 B`), [`case3_birthday_montage.jpg`](../../../../samples/cases/thumbs/case3_birthday_montage.jpg) (`39,599 B`), [`case4_podcast_greenscreen.jpg`](../../../../samples/cases/thumbs/case4_podcast_greenscreen.jpg) (`28,419 B`), [`case5_alpine_hdr_headless.jpg`](../../../../samples/cases/thumbs/case5_alpine_hdr_headless.jpg) (`42,884 B`)

### 2.2 전용 경량 HD 미디어 팩 ([`samples/cases/media/`](../../../../samples/cases/media/) · 14개 파일)

| 소속 사례 | 파일명 | 규격 및 인코딩 설명 | 크기 |
|---|---|---|---:|
| **Case 1** | `case1_game_slice_01_9x16.mp4` | `540×960` 세로 게임 실플레이 (H.264 CRF 24, `+faststart`, 48kHz AAC) | `1,145,604 B` |
| **Case 1** | `case1_game_slice_02_9x16.mp4` | `540×960` 세로 콤보 이펙트 클립 (H.264 CRF 24, `+faststart`, 48kHz AAC) | `1,091,566 B` |
| **Case 1** | `case1_kiwi_vo_zh.m4a` | 활기찬 중국어 광고 내레이션 (48kHz 128k AAC) | `91,926 B` |
| **Case 2** | `case2_kintsugi_gold_16x9.mp4` | `960×540` 24K 액체 금빛 킨츠기 다완 (H.264 CRF 23, `+faststart`) | `453,717 B` |
| **Case 2** | `case2_watch_gears_16x9.mp4` | `960×540` 회중시계 황동 톱니바퀴 (`0.45×` SpeedRamp용, H.264 CRF 23) | `1,061,657 B` |
| **Case 2** | `case2_gold_foil_16x9.mp4` | `960×540` 블랙 벨벳 & 금박 질감 샷 (H.264 CRF 23) | `737,140 B` |
| **Case 2** | `case2_kintsugi_frame_overlay.png` | 무손실 `1920×1080` RGBA 투명 2.39:1 블랙-골드 시네마스코프 마스크 | `19,499 B` |
| **Case 3** | `case3_birthday-party_cake_throw_16x9.mp4` | `960×540` 딸기 케이크 던지는 순간 (`0.55×` 슬로우 모션 및 줌 인용, H.264 CRF 24) | `1,015,690 B` |
| **Case 3** | `case3_birthday-party_candles_16x9.mp4` | `960×540` 생일 촛불 끄기 샷 (H.264 CRF 24) | `636,320 B` |
| **Case 3** | `case3_party_toast_16x9.mp4` | `960×540` 친구들과 건배 샷 (H.264 CRF 24) | `715,544 B` |
| **Case 4** | `case4_greenscreen_host_voiced_16x9.mp4` | `960×540` 균일 그린스크린 호스트 (순수 크로마 엣지 보존용 CRF 21 + 48kHz 원음) | `1,059,425 B` |
| **Case 4** | `case4_greenscreen_host_voiced_16x9.srt` | 동반 영어 사이드카 자막 (`captionFixes` 데모용 오타 포함) | `298 B` |
| **Case 4** | `case4_podcast_studio_bg_16x9.jpg` | `1920×1080` 햇살 비치는 오크 팟캐스트 스튜디오 배경 (JPEG Q86) | `245,860 B` |
| **Case 5** | `case5_hdr_alpine_sunset_16x9.mp4` | `1280×720` 알프스 붉은 노을 HDR 항공 샷 (CRF 22) | `1,448,290 B` |

> 공용 124 BPM 음악 트랙은 [`samples/media/07_upbeat_124bpm_demo.m4a`](../../../../samples/media/07_upbeat_124bpm_demo.m4a)를 중복 없이 재사용합니다. 전체 패키지 총합 **25개 파일, `9,933,046 B` (`9.47 MB <= 10 MB`)**.

---

## 3. 듀얼 트랙 프롬프트 아카이브 ([`samples/prompts/`](../../../../samples/prompts/))

- [`samples/prompts/raw/`](../../../../samples/prompts/raw/): 원본 중국어 기획 요구 기록
- [`samples/prompts/expanded_h3/`](../../../../samples/prompts/expanded_h3/): H3-Image 4MP 단일 문단 영어 프롬프트
- [`samples/prompts/video_h3/`](../../../../samples/prompts/video_h3/): `h3_director_cli.py lint` (0 errors, 0 warnings) 검증을 통과한 MiniMax H3 `I2VA` 3단 멀티모달 비디오 프롬프트
- [`samples/prompts/prompt_pairs.json`](../../../../samples/prompts/prompt_pairs.json): 이미지 듀얼 트랙 생성 메타데이터 색인
