> **언어 / Languages**: [English](../../en/guides/02-ai-agent-mcp-cases-guide.md) · [简体中文](../../../培训/02-AI-Agent-MCP接入与自动剪辑实战.md) · [日本語](../../ja/guides/02-ai-agent-mcp-cases-guide.md) · **한국어**

# Editroom 커뮤니티 실제 활용 조사 및 OpenEditroom AI Agent 실전 매뉴얼 (`v1.2.0`)

본 매뉴얼은 **2026년 11–12월 전 세계 커뮤니티(X / GitHub / shattered.io / Reddit / 중화권 크리에이터 커뮤니티)**에서 실제 사용자들이 오리지널 `robbietilton/Editroom`을 사용하며 검증한 5대 고빈도 워크플로와 함정 회피 수칙을 정리하고, Windows 네이티브 **OpenEditroom `v1.2.0` (65 MCP 도구 + 소프트웨어 내장 5대 사례 라이브러리)** 환경에서 실기 테스트, 내장 즉시 사용 템플릿, 원클릭 재현 스크립트까지 축적한 가이드입니다.

> **로컬에서 전체 5대 실제 사례 한 번에 재실행하기**:
> ```bash
> pnpm demo:cases
> # 내보내기 산출물 디렉터리 지정:
> node scripts/run-community-cases.mjs --out ./out_cases
> # 로컬 AI로 생성한 1:1 커뮤니티 동일 주제 전용 에셋 디렉터리를 마운트하여 재실행:
> node scripts/run-community-cases.mjs --assets-dir ./community_ai_assets --out ./out_ai_cases
> ```

---

## 1. 글로벌 커뮤니티 실제 활용 및 페인 포인트 전경

| 실제 출처 | 커뮤니티 시나리오 및 대표 활용법 | 오리지널 Editroom의 한계 / 커뮤니티 페인 포인트 | OpenEditroom `v1.2.0`의 네이티브 기능 및 강화점 |
|---|---|---|---|
| **X `@KiwiCoderWu`** (12-05) | 위챗 미니게임 광고용 9:16 세로형 숏폼 영상 (5단계 블라인드 편집 방지: 콘택트 시트 확인 → 드리프트 방지 순차 트랙 배치 → 2× 배속 → 하단 안전 영역 자막 `get_frame` 표본 검사 → `-14 LUFS` 믹싱 내보내기) | 트랙 배치 후 일괄 변속 시 타임라인 드리프트 발생; AI가 "블라인드 편집"을 하거나 HUD 위에 글자를 겹치기 쉬움; 배속 시 피치가 날카롭게 변함 | 내장 `look_at_media` 콘택트 시트 + `set_speed(preserve_pitch: true)` **WSOLA 피치 유지 배속** + `get_frame` 표본 검사로 가로 영상 레터박스 감지 후 자동 `set_transform(scale: 3.16)` 전체 화면 채움 |
| **X `@KobinFlow`** (12-05) | 54초 블랙 & 골드 시네마틱 단편 《Time Kintsugi》 (`127.0.0.1:47920/mcp` 직결 5트랙 정밀 편집: `Film print` + 속도 커브 + 오버레이 레터박스/타이틀 + 무음 정지 + 컬러 비트 마커) | 클립마다 수동으로 색보정 복사-붙여넣기가 번거로움; 실시간 파형 / RGB 퍼레이드 스코프 부재 | 동일 포트 `127.0.0.1:47920/mcp` + **`#61 copy_attributes`** 원클릭 일괄 그레이딩 붙여넣기 + **`#59 get_scopes`** RGB Parade 색검증 + 12개 컬러 비트 마커 |
| **X `@robbietilton` / `@mikenevermiss` / `@justinxjx`** | 공식 대표 Magic/MCP 프롬프트: `"Make an intro montage from the best moments. Cut to the beat. Slow-mo on @clip"` + `@클립명` / `@playhead` + 무손실 실행 취소 | Apple 온디바이스 로컬 모델 품질이 불안정함 (`@Globetown` 피드백); 적용 전 Diff 미리보기 부재 | 로컬 STFT 비트 검출 + 7차원 품질 점수 `auto_edit` + **`draft_session` 격리 시험 편집 샌드박스(Diff 리뷰 후 Commit)** + 200단계 Undo/Redo |
| **YouTube / Podcaster 커뮤니티** | 토크 및 팟캐스트 편집 (그린스크린 배경 교체 + 숨소리/무음 구간 제거 + 음성 자막 변환 + 오탈자 교정 + `-14/-16 LUFS` 라우드니스 준수) | 오리지널은 자동 무음 점프컷과 표준 `.srt`/`.vtt` 내보내기가 없었으며, 자막 입력창에서 단축키가 오작동했음 (`@lenymo`) | **`#58 remove_silences`** 자동 무음 점프컷 + **MMSE-LSA 보컬 노이즈 제거** + **`#64 transcribe_media`** 오프라인 ASR + `captionFixes` 오탈자 교정 + **`#60 import_export_captions`** + IME/입력창 4중 단축키 격리 |
| **`shattered.io` Jarlan Perez & X Windows 사용자 그룹** | **Headless CLI 제로 윈도우 백그라운드 렌더링 모드**(AI Agent의 백그라운드 자동 렌더링 제어)와 **Windows 네이티브 지원** 강력 요청 | 오리지널은 macOS 전용이며 Headless 렌더 서버가 없음 | Windows 네이티브 RTX/Vulkan/NVENC + **`openeditroom-cli --mcp-serve`** 제로 윈도우 Headless MCP 서버 + **`#63 relink_media`** 기기 간 유실 미디어 재연결 + **`#62 project_health_check`** + **ProRes 422 HQ / HEVC 10-bit HLG HDR / FCPXML 1.10** |

---

## 2. 5대 커뮤니티 사례의 OpenEditroom 실기 테스트 결과

**NVIDIA RTX PRO 6000 Blackwell + Windows 11** 실기에서 `node scripts/run-community-cases.mjs`(스크립트: [scripts/run-community-cases.mjs](../../../../scripts/run-community-cases.mjs))를 실행한 결과, 5개 사례 전체가 단번에 100% 통과했으며 `get_frame` 육안 검수 및 `ffprobe` 검증을 완료했습니다:

| 사례 | 실행 채널 | 소요 시간 | 주요 실측 수치 (`ffprobe` + MCP 텔레메트리) |
|---|---|---:|---|
| **사례 1: `@KiwiCoderWu` 5단계 세로형 UA 파이프라인** | Desktop MCP (`127.0.0.1`) | `2.65s` | 콘택트 시트 `130.9 KB`; 순차 트랙 배치 `1.5×/2.0×` WSOLA 피치 유지 배속; `get_frame` 표본 검사로 16:9→9:16 풀스크린 스케일 자동 보정; `540×960` `h264_nvenc` 내보내기 (`2.27 MB`, **`-14.07 LUFS`**) |
| **사례 2: `@KobinFlow` 블랙 & 골드 멀티트랙 정밀 편집** | Desktop MCP (`127.0.0.1`) | `5.14s` | STFT 실측 **`124.23 BPM`**; `copy_attributes`로 `Film print` `2`개 클립 일괄 복사; V2 SDF 라운드 코너 PiP + V3 챕터 타이틀 + **12개 컬러 비트 마커**; `get_scopes` `neutral / luma=0.53`; `1280×720` 내보내기 (`7.53 MB`) |
| **사례 3: 공식 비트 동기화 몽타주 + Draft 샌드박스** | Desktop MCP (`127.0.0.1`) | `0.31s` | 시맨틱 검색 `search_media` 매칭; `auto_edit` `9`개 클립 자동 배치; `draft_session` 샌드박스 `draftIsolated=true` (`+1 added, ~6 modified`) 리뷰 후 커밋, `history`로 `10→9→10` 무손실 가역성 검증 |
| **사례 4: 팟캐스트/토크 그린스크린 + 무음 제거 + 오프라인 ASR** | Desktop MCP (`127.0.0.1`) | `2.46s` | 48³ GPU 그린스크린 키잉 녹색 테두리 제로; MMSE-LSA 노이즈 제거 + `remove_silences`로 `2`개 정지 구간 정밀 컷 (**`-1.40s`**); `transcribe_media`로 `5`개 자막 기록 및 `captionFixes`로 `"OpenEditRoom" → "OpenEditroom"` 100% 교정; `-14 LUFS` MP4 (`3.93 MB`) + 24-bit WAV (`1.56 MB`) + `.srt/.vtt` 내보내기 |
| **사례 5: Jarlan Perez 제로 윈도우 Headless CLI 마스터 인계** | **Headless CLI** (`openeditroom-cli --mcp-serve`) | `5.12s` | Mac 이관 모의 유실 `.room` 열기 → `relink_media`로 유실 영상 `1`건 복구 → `project_health_check`로 블랙 프레임 및 경계 이탈 타이틀 수정(건강도 점수 **`74 → 100`**) → 제로 윈도우로 **ProRes 422 HQ `.mov`** (`yuv422p10le + pcm_s24le`, `22.1 MB`), **HEVC 10-bit HLG HDR `.mp4`** (`Main 10 / yuv420p10le / bt2020nc / arib-std-b67`, `1.31 MB`) 및 **FCPXML 1.10** 직접 출력 |

### 2.2 로컬 AI 1:1 커뮤니티 동일 주제 복제 에셋 2차 실기 검증 (`--assets-dir`)

오리지널 `robbietilton/Editroom` 저장소 및 X 커뮤니티 사례는 원본 미디어 파일을 공개하지 않으므로, 로컬 풀스택 AI 엔진(**MiniMax H3-Image 4MP** 키 첫 프레임 11장 + **MiniMax H3 Video `turbo4/turbo8`** 원음 영상 10편 + **VoxCPM2 48kHz** 중·영문 실제 성우 보이스오버 + **1920×1080 RGBA 투명 2.39:1 매트 PNG**)을 사용해 5대 사례 원주제에 맞춰 1:1 전용 에셋 세트를 생성한 뒤 OpenEditroom `v1.2.0`에서 2차 전체 재실행 및 육안/수치 이중 검수를 완료했습니다:

| 사례 | AI 복제 전용 에셋 | 편집 및 내보내기 시간 | 실측 진값 (육안 검수 + `ffprobe` + `ebur128`) |
|---|---|---:|---|
| **사례 1: `@KiwiCoderWu` 세로형 수박 자르기 광고** | 네이티브 9:16 수박 자르기/콤보 과즙 스플래시 모바일 게임 실기 영상 2편 (`768×1344`) + VoxCPM2 활기찬 중국어 해설 `5.67s` + 124 BPM BGM | `4.38s` | 이중 에셋 콘택트 시트로 블라인드 편집 방지 → `1.25×/1.65×` WSOLA 피치 유지 배속 → 3트랙 믹싱(A1 게임 원음 `-9dB` / A2 중국어 내레이션 `+2dB` / A3 덕킹 BGM) → **`1080×1920`** 풀프레임 `h264_nvenc` 직접 출력 (`11.94 MB`, 실측 **`-14.0 LUFS`**) |
| **사례 2: `@KobinFlow` 블랙 & 골드 《Time Kintsugi》** | 24K 액체 금 킨츠기 찻잔 + 회중시계 황동 기어 + 블랙 벨벳 금박 영상 3편 + **RGBA 투명 2.39:1 블랙골드 매트 PNG** | `9.89s` | 회중시계 기어에 `1.0×→0.45×→1.0×` SpeedRamp + `Film print` 일괄 `copy_attributes` + V2 전 구간 투명 매트 흰 테두리 제로 + V3 챕터 타이틀 + 12 비트 마커 + `get_scopes` (`warm / luma=0.143`) → **`1920×1080`** (`23.62 MB`) |
| **사례 3: `@birthday-party` 케이크 던지기 슬로우 모션** | 햇살 잔디밭 딸기 케이크 던지기 + 생일 촛불 끄기 + 친구 건배 영상 3편(파일명에 `birthday-party` 포함) + 124 BPM 음원 | `3.23s` | `search_media({ shows: "cake" })` 매칭 → `auto_edit` 자동 비트 컷 7클립 → `draft_session` 샌드박스로 `cake_throw`를 정밀 타겟팅하여 `0.55×` 슬로우 모션 및 하단 안전 영역 타이틀(`y=0.85`, 케이크와 웃는 얼굴 미가림) 적용 → `8→7→8` 무손실 실행 취소/다시 실행 + `720p` MP4 내보내기 (`4.21 MB`) |
| **사례 4: YouTube 그린스크린 실사 토크 전 공정** | `turbo8` 균일 `#00B140` 그린스크린 아시아계 테크 유튜버 + 4MP 햇살 오크 스튜디오 배경 + VoxCPM2 영문 3문장 실제 음성(`0.85s` 경미한 룸 노이즈 공백 2곳 및 의도적 오탈자 `.srt` 포함) | `7.41s` | 48³ GPU 크로마키 녹색 테두리 제로 + MMSE-LSA 보컬 노이즈 제거 + **`remove_silences`로 `2`곳 공백 실컷(`-1.83s`)** + `transcribe_media` 7개 자막을 `captionFixes`로 `"OpenEditRoom" → "OpenEditroom"` 100% 교정 → **`1920×1080`** MP4 (`17.69 MB`, **`-14.0 LUFS`**) + 24-bit WAV (`3.63 MB`, **`-16.0 LUFS`**) 내보내기 |
| **사례 5: Jarlan Perez 헤드리스 CLI HDR 마스터** | 알프스 설산 황금빛 일몰 초고다이나믹레인지 항공 촬영 영상 (Mac 유실 `.room` 프로젝트 모의) | `28.02s` | 제로 윈도우 `openeditroom-cli --mcp-serve` → `relink_media`로 유실 영상 `1`건 자동 복구 → `project_health_check`로 블랙 프레임 및 경계 이탈 타이틀 수정 (**`74 → 100`**) → `1.02×` 오버스캔 풀프레임 **`1920×1080` ProRes 422 HQ `.mov`** (`yuv422p10le + pcm_s24le`, `132.30 MB`), **HEVC 10-bit HLG HDR `.mp4`** (`bt2020nc / arib-std-b67`, `8.92 MB`) 및 **FCPXML 1.10** 직접 출력 |

> **2차 실측 중 함께 근절한 실제 엔지니어링 잠재 결함**: 고빈도 `new_project → import_media` 스트레스 테스트 중 데스크톱 초기 마운트 시 `localSyncSeqRef` 초기값이 `1`(`syncedSeqRef=0`보다 큼)로 설정되어 Electron 창의 느린 로딩 완료 순간 빈 프로젝트 스냅샷이 진행 중인 MCP 세션을 역류 덮어쓰기하는 문제를 포착했습니다. `apps/desktop/src/renderer/src/App.tsx`에서 두 값을 `0==0`으로 일치시켰으며, `pnpm typecheck && pnpm build` 및 `pnpm test:mcp` (`33/33 PASS`) 전체 회귀 검증을 통과했습니다.

---

## 3. AI Agent(Claude Code / Codex / Antigravity)를 위한 4가지 황금 작업 수칙

`@KiwiCoderWu`, `@KobinFlow` 및 OpenEditroom 실측 경험을 바탕으로 `127.0.0.1:47920/mcp`에 연결된 모든 AI 어시스턴트에 지시할 때 다음 4가지 규율을 항상 함께 전달하는 것을 권장합니다:

1. **블라인드 편집 금지 철칙**: 컷 편집 전 반드시 `look_at_media`로 콘택트 시트를 확인하고 `analyze_media`로 BPM 및 하이라이트 타임스탬프를 확보할 것. 인/아웃 포인트를 어림짐작으로 추측해서는 안 됩니다.
2. **순차 트랙 배치 및 즉시 변속**: 배속 클립이 포함된 경우 **`add_clip` → 즉시 `set_speed(..., preserve_pitch: true)` → 새 종료 지점을 읽은 뒤 다음 클립을 `add_clip`** 순서로 실행하여 후속 타임라인 밀림을 원천 차단할 것.
3. **시각적 폐루프 자체 점검**: 자막 추가, 그린스크린 키잉 또는 다른 화면비 소재 배치 후에는 반드시 `get_frame`으로 시작/중간/끝 키프레임을 추출 검사할 것(9:16 세로 화면에 가로 영상의 상하 검은 여백이 보이면 즉시 `set_transform(scale: 3.16)`으로 꽉 채우고, 텍스트 안전 영역은 `y ∈ [0.15, 0.85]`를 유지할 것).
4. **납품 전 상태 점검 안전장치**: 매 내보내기 전 `project_health_check`(유실 미디어, 블랙 프레임, 타이틀 안전 영역, 라우드니스 리스크 점검)와 `get_scopes`(클리핑/색편향 방지)를 1회 호출하고, 고위험 복합 편집은 `draft_session`으로 Diff를 먼저 검토한 뒤 Commit 할 것.

---

## 4. 소프트웨어 내장 5대 사례 라이브러리 및 MCP `#65 case_library` 원클릭 재현

위 5대 실제 커뮤니티 사례의 전용 경량 HD 에셋(25개 파일, `9.47 MB`, `electron-builder.yml`을 통해 패키지에 포함 배포)과 경로 하드코딩이 없는 `.room.json` 프로젝트 템플릿은 **`samples/cases/`**에 직접 내장되어 있습니다(인덱스: [samples/INDEX.md](../../../../samples/INDEX.md)). CLI나 수동 에셋 준비 없이 앱을 열면 즉시 체험할 수 있습니다:

### 4.1 데스크톱 원클릭 열기 및 「✨ AI 연출 재현 (AI Magic Replay)」
- **이중 진입 경로**: 좌측 MEDIA 패널 헤더의 **`案例库 / Cases`**를 클릭하거나, 빈 프로젝트 안내 영역의 **`✨ 浏览 5 大社区案例库`**를 클릭합니다(6개 언어 전환, 5종 고대비 테마, 카테고리 필터링 및 `1280×720` 소형 화면 반응형 스크롤 지원).
- **2가지 로드 모드**:
  1. **「프로젝트 열기 (Open Project)」**: 완전한 멀티트랙 타임라인, 색보정, 그린스크린 키잉, 자막 및 비트 마커를 즉시 불러오며, 곧바로 `Space` 실시간 미리보기 및 단일 단계 `Ctrl+Z` 실행 취소를 지원합니다(템플릿 디스크 경로를 비워 내장 템플릿을 실수로 덮어쓰지 않음).
  2. **「✨ AI 연출 재현 (AI Magic Replay)」**: 에셋 라이브러리와 썸네일을 조용히 준비한 뒤 완전한 1:1 Editroom 애니메이션 파이프라인을 자동 연계합니다——`MagicThinking` (스포트라이트 암막 + 미디어 스캔 + `DotField` 점 행렬 + 개미선 고스트 슬롯) → `MagicShow` (14–64개의 황금각 벌 떼가 실제 썸네일을 트랙으로 드래그 배치, 인스펙터 누적 그레이딩 카드 슬라이더, 컷 포인트 우클릭 트랜지션 메뉴 모의 및 프리뷰 플래시 컷 선택) → 안착 후 `MagicNotePopover` (`Undo` / `Done`) 표시.

### 4.2 MCP `#65 case_library` 및 `set_ui_state({ modal: "cases" })` 완전 자동 호출
`http://127.0.0.1:47920/mcp` 또는 `openeditroom-cli --mcp`에 연결된 모든 AI Agent(Claude Code / Codex / Antigravity)는 새로 추가된 **65번 도구**를 통해 전체 5대 사례를 직접 나열, 열기 또는 벌 떼 애니메이션으로 재현할 수 있습니다:

```json
// 1. 데스크톱 「Cases」 모달 열기
{ "name": "set_ui_state", "arguments": { "modal": "cases" } }

// 2. 내장 5대 커뮤니티 사례 목록 조회 (6개 언어 메타데이터, 하이라이트 태그 및 권장 내보내기 사양 포함)
{ "name": "case_library", "arguments": { "action": "list" } }

// 3. Case 4 그린스크린 팟캐스트 프로젝트 직접 불러오기 (깔끔한 Undo 포인트 기록, 언제든 실행 취소 가능)
{ "name": "case_library", "arguments": { "action": "load", "case_id": "case4_podcast_greenscreen" } }

// 4. Case 2 《Time Kintsugi》를 AI 벌 떼 연출 모드로 재현 (MagicThinking -> MagicShow -> MagicNotePopover 연동 트리거)
{ "name": "case_library", "arguments": { "action": "load", "case_id": "case2_kobin_kintsugi", "animate": true } }
```

- **사용 가능한 `case_id` 목록**: `case1_kiwi_vertical`, `case2_kobin_kintsugi`, `case3_birthday_montage`, `case4_podcast_greenscreen`, `case5_alpine_hdr_headless`.
- **검수 보고서**: 전체 듀얼 트랙 자체 테스트(`pnpm selftest` 159/159, `pnpm test:mcp` 36/36 `7.24s`) 및 6프레임 원본 이미지 육안 검수 상세 내용은 [08-内置5大社区案例库双轨自测与视觉审片报告.md](../../../测试/08-内置5大社区案例库双轨自测与视觉审片报告.md)를 참조하세요.
