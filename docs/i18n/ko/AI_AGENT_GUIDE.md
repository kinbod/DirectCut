> **언어 / Languages**: [English](../../AI_AGENT_GUIDE.md) · [简体中文](../zh-CN/AI_AGENT_GUIDE.md) · [日本語](../ja/AI_AGENT_GUIDE.md) · **한국어**

# DirectCut AI 에이전트 가이드 (`v1.0.0+` · 83/83 전체 소프트웨어 MCP)

> **목적**: 이 문서는 외부 AI 에이전트(**Claude Code, Codex CLI, Cursor, Antigravity, Windsurf 또는 커스텀 MCP 클라이언트**)가 첫 시도에서 블라인드 컷, 스키마 불일치, 색상/레이아웃 함정 없이 **DirectCut**을 정확하게 제어할 수 있도록 작성되었습니다.
> **실전 상세 가이드**: [docs/i18n/ko/guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)

---

## 1. 멘탈 모델과 DirectCut의 강점 영역

**DirectCut**은 **모든 83개 기능**이 MCP로 노출된 로컬 우선 **C++20 + WebGPU(`wgpu-native`) + FFmpeg 9.1 LGPL + `miniaudio`** 비선형 영상 편집기입니다.

- **DirectCut을 직접 사용 (100% 네이티브 최적 영역)**:
  - 멀티 샷 내러티브 드라마, 뮤직비디오(MV), 토킹 헤드 / 팟캐스트 가편집 및 정밀 편집(`remove_silences`, `transcript_edit`, `script_edit`).
  - 좌우 비교 영상, 리액션 레이아웃, 멀티 트랙 PiP(`apply_layout_and_reframe` → `set_pixel_slot`).
  - 얼굴 회피 안전 영역이 적용된 9:16 세로 리프레임(`apply_layout_and_reframe`, `track_and_safe_zones`).
  - GPU 32³ `.cube` 3D LUT 컬러 그레이딩(`set_grade`), 18종 WGSL FX(`set_fx_stack`), 16종 GPU 트랜지션(`set_transition`), 12종 프로 텍스트 애니메이션(`add_title` + `set_title_style`), `libass` 자막 번인(`set_captions`).
  - 방송 규격 마스터링(`-14.0 LUFS`, `<= -1.3 dBTP`, `0.0 ms` A/V 오차, BT.709/BT.2020 색공간)과 비파괴 **`.dcut` + `.room`** 오픈 프로젝트 파일.
- **필요 시 상위 모션 그래픽 엔진과 결합**:
  - DirectCut은 **2D 트랙 기반 NLE**(9개 속성 3차 베지어 키프레임 지원)이며, Chromium HTML/CSS3D/SVG DOM 렌더러가 **아닙니다**.
  - 복잡한 코드 기반 동적 차트, 숫자 카운트업, 3D 원근 카메라 스웨이, SVG 패스 드로잉 인포그래픽이 필요할 때는 해당 짧은 애니메이션 구간만 Remotion / Three.js / Blender에서 렌더링한 뒤, 전체 영상, 발표자 푸티지, 좌우 비교 B-roll, 트랜지션, 오디오 믹스, NVENC 내보내기를 DirectCut에서 통합 완성하세요.
  - *참고*: `verify_export_qa`에서 `100/100` 점수를 목표로 한다면 V1 트랙에 움직임 없는 정적 PNG 인포그래픽을 장시간(`> 6s`) 배치하지 마세요. QA 게이트가 긴 정지 화면을 의도적으로 `FREEZE_FRAMES`로 플래그합니다.

---

## 2. DirectCut MCP 연결하기 (2가지 전송 방식)

### 옵션 A — 라이브 데스크톱 Streamable HTTP MCP (시각적 피드백 권장)
DirectCut Desktop을 실행하면 루프백 MCP가 `http://127.0.0.1:47920/mcp`에서 자동 시작됩니다:

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

- **프로토콜 세부 사항**: JSON-RPC 2.0 `POST /mcp`. 응답 헤더 `Mcp-Session-Id`를 저장하여 이후 호출에 전달하세요.
- **드래프트 샌드박스**: `draft_session({ action: "open" })`를 호출해 `token`을 발급받고, 다단계 편집을 스테이징하는 동안 `/mcp` URL 뒤에 `?draft=<token>`을 붙입니다. 완료 시 `draft_session({ action: "commit", token })` 또는 `"discard"`를 호출합니다.
- **격리된 헤드리스/CI 멀티 인스턴스 실행 (Windows)**: 환경 변수 `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`, `DIRECTCUT_MCP_PORT=<free_port>`를 설정하고 Electron에 `--user-data-dir=<temp_dir>`를 전달한 뒤 stdout/stderr에서 `MCP Server listening at http://127.0.0.1:<port>/mcp`를 읽으세요.

### 옵션 B — 헤드리스 CLI Stdio MCP (GUI 창 없음)
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "codex"]
    }
  }
}
```

---

## 3. 필수 6단계 안전 워크플로 (블라인드 컷 금지)

1. **초기화 및 트랙 구성**: `new_project({ title, width, height, fps, hdr })`를 호출하고 `get_project()`를 확인한 뒤 `add_track({ kind: "video" | "audio" })`로 필요한 트랙을 추가합니다.
2. **일괄 가져오기 및 ID 매핑**: `import_media({ paths })`를 호출(호출당 `<= 25`개 경로로 분할)한 다음 `list_media()`로 정규화된 파일 경로를 `asset.id`에 매핑합니다.
3. **편집 전 미디어 점검**: 인/아웃 포인트를 정하기 전에 `look_at_media`(컨택트 시트), `analyze_media`(BPM/피크/무음 구간) 또는 `get_transcript`를 먼저 호출합니다.
4. **드래프트 내부에서 편집 스테이징**:
   - `draft_session({ action: "open" })`을 엽니다.
   - 클립 속도를 변경할 때는 **항상 클립 배치 → 즉시 `set_speed(..., preserve_pitch: true)` 호출 → 갱신된 `end` 읽기 → 다음 클립 배치** 순서를 지켜 후속 클립 타이밍이 밀리지 않게 하세요.
   - 오디오 스트림이 포함된 영상에서 무음 B-roll을 배치할 때는 `add_clip` 반환값의 `added`를 확인하여 연동된 `A*` 클립이 생성되었다면 `detach_audio({ clip_id: vClip.id })` 후 `delete_clips({ clip_ids: [aClip.id], ripple: false })`를 호출하세요.
5. **시각·상태 점검 및 이중 저장**:
   - 드래프트를 커밋합니다(`draft_session({ action: "commit", token })`).
   - `get_frame` / `view_contact_sheet`로 프레임을 확인하고 `get_scopes`로 컬러 스코프를 검증합니다.
   - `project_health_check({ auto_fix: false, check_loudness: true })`를 실행합니다.
   - 사람이 언제든 데스크톱 UI에서 열어 미세 조정할 수 있도록 `save_project({ path })`로 `.dcut`과 `.room`을 모두 저장하세요.
6. **하드웨어 내보내기 및 자동 QA**:
   - `export({ ..., wait: false })`를 호출하고 `raw_status === "done"`이 될 때까지 `export_status({ action: "status", job_id })`를 폴링한 뒤 `verify_export_qa`를 실행합니다.

---

## 4. 핵심 실전 주의사항 및 검증된 파라미터 공식

| 주제 | 정확한 규칙 / 피해야 할 함정 |
| :--- | :--- |
| **1. `add_*` 도구별 반환 ID 형태** | `add_clip`은 `{ added: [{ id, track, start, end }, ...] }` (배열; `V*`와 `A*` 연동 클립 모두 포함 가능)를 반환합니다. `add_title`은 `{ clip_id, added: { id, track, start, end }, clips: [...] }`를 반환하므로 `res.clip_id \|\| res.added?.id \|\| res.added?.[0]?.id`를 읽으세요. `add_solid`는 배열 `[{ id, ... }]`을 반환합니다. |
| **2. 겹침 없는 타이틀 배치** | `add_title`은 **한 번의 호출에서** `x`(`0..1`, 중심), `y`(`0..1`, 중심), `color`(`#RRGGBB`), `bold`, `size`, `animation`을 직접 받습니다(`set_title_style`로 사후 보정도 가능). 기본 `(x, y)`는 `(0.5, 0.5)`이므로 `V4`/`V5`에 제목+부제를 겹쳐 올릴 때는 반드시 서로 다른 `y` 값(예: `0.42`와 `0.58`)을 전달하세요. |
| **3. 32³ `.cube` 3D LUT 로드** | `.cube` 파일 경로는 `set_grade`의 **`look`** 필드(`lut` 아님)에 전달합니다: `set_grade({ clip_id, look: "path/to/film.cube", look_intensity: 1.0 })`. DirectCut의 `grade_lut.wgsl`은 GPU에서 32³ LUT를 `MAE = 0.309 / 255` 정밀도로 실행합니다. |
| **4. 시네마 광학용 `set_fx_stack` 캘리브레이션** | 기본 `fx_post.wgsl` 임계값은 일반 편집용으로 다소 강합니다. 소프트 토우 `.cube` LUT와 함께 절제된 35mm 필름 광학 효과를 원한다면 명시적으로 값을 지정하세요: `halation`(`intensity: 0.04`, `params: { threshold: 0.76 }`), `vignette`(`intensity: 0.06`, `params: { radius: 0.95, softness: 0.55 }`), `film_grain`(`intensity: 0.03..0.05`). 어두운 장면에서는 `clarity <= 0.10`을 유지하세요(RGB 공간 연산). |
| **5. `set_transition` 정확한 경계 가드** | `set_transition`은 대상 클립의 `start`가 같은 트랙 이전 클립의 **프레임 스냅된 실제 `end`**(부동소수점 누적치가 아닌 `add_clip` 반환 `actualEnd`)와 일치해야 하며, `duration <= 0.4 * min(prevDur, curDur)` 조건을 만족해야 합니다. |
| **6. `set_captions`(`ffmpeg_ass`) 크기 및 하단 여백** | 1080p `libass`에서 `Fontsize`는 전체 GDI 줄 높이(CSS `fontSize`의 약 `0.78×`)를 기준으로 측정됩니다. CSS `64px` 굵은 자막과 맞추려면 `size: 72..76`, `outline_width: 4.5..5.5`를 사용하세요. 정확한 하단 여백 공식: `margin_v = round((1 - position) * 1080 - size * 0.35)`. `size = 52`에서 `MarginV = 120px`에 맞추려면 `position: 0.872`를 전달합니다. |
| **7. 분할 화면 및 PiP 정밀 픽셀 배치** | 캔버스 픽셀 좌표(`1920×1080`)를 직접 받는 `apply_layout_and_reframe({ action: "set_pixel_slot", clip_id, shape: "rect"\|"rounded"\|"circle", x, y, width, height, focus_y })`를 우선 사용하세요. 짧은 B-roll을 루프할 때는 각 루프를 프레임 경계에 맞춘 `srcDur - 2/fps`로 트림하세요. |
| **8. 방송 규격 내보내기 레시피** | 항상 `codec: "h264"`, `color_space: "sdr"`, `quality: "high"`, `loudness: -14.0`, `mastering_engine: "ffmpeg_avfilter"`, `subtitle_engine: "ffmpeg_ass"`를 전달하세요. `0.0 ms` A/V 오차, `-14.0 LUFS`, `<= -2.0 dBTP` 및 정확한 `BT.709` 매트릭스 태깅을 보장합니다. |

---

## 5. 복사-붙여넣기 MCP 레시피 (3가지 실전 패턴)

### 패턴 A — 32³ `.cube` LUT + 테두리 없는 시네마 자막 드라마 컷
```json
// 1. 35mm 필름 소프트 토우 .cube LUT 적용
{ "name": "set_grade", "arguments": { "clip_id": "<V1_ID>", "look": "C:/luts/drama_35mm.cube", "look_intensity": 1.0 } }
// 2. 절제된 광학 할레이션 & 필름 그레인
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "halation", "intensity": 0.04, "params": { "threshold": 0.76 } } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "film_grain", "intensity": 0.04 } }
// 3. 시네마 무테 자막 (1080p 기준 MarginV = 120px)
{ "name": "set_captions", "arguments": { "preset": "cinema_clean", "motion": "none", "anchor": "bottom_center", "size": 52, "position": 0.872, "text_color": "#F4F9FE", "outline": true, "outline_width": 2.0, "outline_color": "#121212", "pill_bg": false, "edit": [{ "at": 0.5, "text": "첫 번째 대사" }, { "at": 3.2, "text": " " }] } }
{ "name": "ffmpeg_filter", "arguments": { "action": "set_subtitle_engine", "engine": "ffmpeg_ass" } }
```

### 패턴 B — 1080p GPU 좌우 비교 레이아웃 (OpenCV 오버헤드 제로)
```json
// V1 단색 배경 + V2 좌측 슬롯 + V3 우측 슬롯 + V4 투명 RGBA HUD PNG
{ "name": "add_solid", "arguments": { "color": "#0C1018", "start": 0, "duration": 35.375, "track": "V1" } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<LEFT_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<RIGHT_ID>", "shape": "rect", "x": 960, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
```

### 패턴 C — 적층형 애니메이션 타이틀 카드 (원샷 배치 + 프로 스타일)
```json
{ "name": "add_title", "arguments": { "text": "메인 타이틀 예시", "start": 0.08, "duration": 2.4, "track": "V4", "size": 104, "x": 0.42, "y": 0.42, "color": "#F6FAFF", "bold": true, "animation": "rapid_zoom", "animation_duration": 0.65, "animation_accent": "#FF7A1A" } }
{ "name": "add_title", "arguments": { "text": "서브 타이틀 설명", "start": 0.25, "duration": 2.2, "track": "V5", "size": 48, "x": 0.42, "y": 0.58, "color": "#FFC44E", "bold": true, "animation": "blur_reveal", "animation_duration": 0.55 } }
```

---

## 6. 빠른 참조: 그룹별 전체 83개 MCP 도구 목록

- **미디어 및 AI 분석 (12)**: `list_media`, `import_media`, `download_media`, `analyze_media`, `get_transcript`, `look_at_media`, `note_media`, `search_media`, `organize_media`, `relink_media`, `transcribe_media`, `model_manager`
- **타임라인 · 스크립트 · 멀티캠 (25)**: `get_project`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `split_clip`, `delete_clips`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `add_track`, `set_track`, `delete_track`, `add_solid`, `set_solid_color`, `close_gaps`, `set_in_out`, `set_marker`, `delete_markers`, `set_sequence`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `multicam_edit`
- **FX · 컬러 · 키프레임 · 구도 (16)**: `set_speed`, `set_speed_ramp`, `set_captions`, `import_export_captions`, `set_grade`, `list_looks`, `set_effects`, `set_transform`, `set_transition`, `set_title_style`, `copy_attributes`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter`
- **오디오 · 스코프 · 내보내기 (10)**: `set_audio`, `remove_silences`, `measure_loudness`, `get_frame`, `get_histogram`, `get_scopes`, `view_contact_sheet`, `export`, `export_status`, `verify_export_qa`
- **디렉터 · 샌드박스 · 데스크톱 제어 (20)**: `auto_edit`, `magic_director`, `batch_edit`, `draft_session`, `history`, `playback`, `new_project`, `open_project`, `save_project`, `load_demo_media`, `remove_media`, `project_health_check`, `case_library`, `manage_versions`, `set_ui_state`, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`
