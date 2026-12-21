> **언어 / Languages**: [English](../../AI_AGENT_GUIDE.md) · [简体中文](../zh-CN/AI_AGENT_GUIDE.md) · [日本語](../ja/AI_AGENT_GUIDE.md) · **한국어**

# DirectCut AI 에이전트 가이드 (`v2.4.0` · 141/141 통합 SSOT MCP)

> **목적**: 외부 AI 에이전트(**Claude Code, Codex CLI, Cursor, Antigravity, Windsurf 또는 커스텀 MCP 클라이언트**)가 단일 `:47920` 엔드포인트에서 **DirectCut `v2.4.0`**의 **2D 탑다운 블로킹·12종 커버리지(`#127`), Overnight Batch Hunt 야간 배치·모닝 데일리즈(`#117`), 컬러 자동 매칭·BGM 마디 루프·FCP7/EDL/ZIP 교환 내보내기(`#19`/`#27`/`#29`), 원클릭 Website Sizzle(`#141`), 5 프리셋(`#136`)**, **타임라인 제자리 생성 편집(`#140`)·6차원 Take 랭커·자동 수정 Lint·Spend Desk 예산 차단·로컬 ETA 예측·쉬운 오류 해설**, **멀티 Agent 크루(`#138`)·디렉터 메모(`#139`)**, **AI 제작(캔버스 `v2.5`, 듀얼 트랙 게이트웨이, 시리즈 성경, 24 템플릿 Remix & Tela `v0.5.25+`)**, **4K60 NLE 편집**을 첫 시도부터 정확히 제어하기 위한 레퍼런스입니다.
> **실전 상세 가이드(편집 코어)**: [docs/i18n/ko/guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)

---

## 1. 멘탈 모델과 DirectCut `v2.4.0` 강점

**DirectCut `v2.4.0`**은 로컬 퍼스트 **C++20 + WebGPU(`wgpu-native`) + FFmpeg 9.1 LGPL + DirectML ONNX + `miniaudio`** 통합 앱으로 **전체 141개 기능**(5그룹 `edit[61]/studio[38]/media[12]/export[7]/system[23]` / 9 Resources / 14 호환 별칭)을 단일 포트로 노출합니다:

- **피날레 4대 모듈(`v2.4.0`)**: `manage_stage3d`(#127: 2D 블로킹·12종 커버리지), `batch_render_shots`(#117: 야간 배치·모닝 데일리즈), `set_grade(auto_match_timeline|toggle_as_shot)`·`auto_edit(fit_bgm_bars)`·`export(fcp7_xml|edl|interchange_zip)`, `build_website_sizzle`(#141: SSRF 방어 + 5막 자동 조립) & `manage_providers(list_presets)`(5 프리셋).

- **현장 스마트 루프 3종(`v2.3.0`)**: `timeline_generative_edit`(#140: `bridge_gap` / `extend_clip` / `dub_or_retake` / `apply_take` / `list_ops`), 6차원 Take 랭커·자동 수정 Lint(`#114` / `#122` / `#134 use_clean_stretch`), Spend Desk 예산 차단·로컬 ETA 예측·쉬운 오류 해설(`#135` / `#136`).

- **멀티 Agent 크루 & 단일 GPU 직렬 락(`system` 23도구)**: `manage_agent_crew`(#138: 최대 4 병렬 CLI 데스크, `pinned` `?draft=` 격리, 병합 전 자동 스냅샷, FIFO 단일 GPU 락), `manage_director_notes`(#139: `Shift+C` 타임코드/샷/Diff 주석).

- **AI 사전 제작(`studio` 36도구 + 외부 Tela `v0.5.25+` + 듀얼 트랙 게이트웨이)**: `manage_providers`(#136: `tela_remote` / `openai_compatible` / `ollama_local` / `rest_video_async`, API Key 마스킹 저장), `manage_series_bible`(#137: 다회차 공유 캐릭터·의상·보이스·스타일 락 & `SERIES_BIBLE.md` 내보내기), **24 템플릿 + Remix + 피드 동기화(`manage_templates`)** & FFmpeg 접촉 시트 VLM 분석(`adapt_short_drama`), 3카드 레퍼런스, MiniMax H3-Image `4K`/`16MP` & Ideogram 4.6 dev 네이티브 Inpaint, `TaoMate-RefVSR` 2× 업스케일, **스트리밍 캔버스 `v2.5`**(양방향 연결 해제, 연쇄 `stale`, `alignNodes`/`branchAb`/`fanoutStage3dCameras`, `historyAction: undo|redo`, `assignCanvasPage`), 6 신규 영상 엔진 & 1,433f 슬라이딩 윈도우, 동일 프로세스 **`studio_shots_to_timeline`**.
- **4K60 NLE 편집(`edit` 61 / `media` 12 / `export` 7 / `system` 21)**: 스크립트/대본 편집, 분할/PiP, 9:16 얼굴 회피 리프레임, 32³ `.cube` LUT, 44 WGSL FX, 32 GPU 전환, 12 선언형 FX·전환 패키지, 12 프로 텍스트 애니메이션, DirectWrite 15개 언어, DirectML ONNX(SlimSAM-77 / Spleeter / Kokoro / Chatterbox·Pocket / SenseVoice / Silero-VAD / MODNet), `-14.0 LUFS` 마스터링, **통합 단일 `.dcut` v2 컨테이너**(`.room` / `.dstudio` 무손실 호환).
- **외부 Tela 안전 게이트(`manage_engine`)**: 설치 파일은 Tela·모델 미포함. **5 GB** 초과 또는 미동의 라이선스 시 `PENDING_USER_CONFIRMATION`, 미구성 시 `ENGINE_NOT_CONFIGURED`를 반환합니다.

---

## 2. DirectCut `v2.0.0` MCP 연결 (`:47920`)

### 옵션 A — 라이브 데스크톱 Streamable HTTP MCP (권장)
```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp?groups=all&compact=1"
    }
  }
}
```
- `?groups=all`: 전체 **135**도구 노출(생략 시 편집 기본 **101**도구, `DIRECTCUT_EDIT_ONLY=1` 기본값).
- **`?compact=1`**: `tools/list` JSON **54.0%** 축소(`157.4 KB → 72.4 KB`).
- `?draft=<token>`: `draft_session` 격리 샌드박스. 이후 모든 호출에 `Mcp-Session-Id` 헤더를 포함하세요(구 `:47921` 폐지).
- **격리 멀티 인스턴스 실행(Windows)**: `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`, `DIRECTCUT_MCP_PORT=<free_port>`, `--user-data-dir=<temp_dir>`.

### 옵션 B — 헤드리스 CLI Stdio MCP
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--groups=all", "--from", "codex"]
    }
  }
}
```
*(`directcut-cli --mcp-serve --port 0` 사용 시 `stdin` 파이프를 열어 두어야 합니다.)*

---

## 3. 필수 6단계 안전 워크플로

1. **초기화·점검**: `new_project({ mode: "edit"|"studio", ... })` 또는 `get_project()`; AI 제작 전 `manage_engine({ action: "status", run_doctor: true })` 및 `directcut://project/current/canvas` 확인.
2. **가져오기 & ID 매핑**: `import_media`(`<= 25`/호출) → `list_media`(제작 샷은 `studio_shots_to_timeline`으로 즉시 푸시).
3. **편집 전 확인**: `look_at_media` / `analyze_media` / `get_transcript`.
4. **샌드박스 편집**: `draft_session(open)` 또는 `batch_edit`(최대 64스텝 원자 실행). 속도 변경 시 "배치 → 즉시 `set_speed` → `end` 확인 → 다음 배치" 준수.
5. **시각·상태 점검 및 통합 저장**: `draft_session(commit)` → `get_frame` / `get_scopes` → `project_health_check` → `save_project`(**`.dcut` v2** + 필요 시 `.room`).
6. **내보내기 & 듀얼 검수**: `export(wait: false)` → `export_status` 폴링 → `verify_export_qa` + `view_contact_sheet(review_36/108)`.

---

## 4. 핵심 실전 주의사항 및 공식

| 주제 | 정확한 규칙 |
| :--- | :--- |
| **1. `add_*` 반환 ID** | `add_clip`은 배열 `added[]`, `add_title`은 `clip_id \|\| added?.id`, `add_solid`는 `[{ id }]`, `split_clip`은 `{ left: [], right: [] }`. |
| **2. 타이틀 중첩 방지** | `add_title`에 `x`/`y`(`0..1`), `color`, `bold`, `size`, `animation` 직접 전달. 복수 줄은 서로 다른 `y`(예 `0.42`, `0.58`) 지정. |
| **3. 32³ `.cube` LUT** | `set_grade`의 **`look`** 필드에 경로 전달(`MAE = 0.309 / 255`). |
| **4. 광학 FX 캘리브레이션** | `halation`(`0.04, threshold: 0.76`), `vignette`(`0.06`), `film_grain`(`0.03..0.05`), 암부 `clarity <= 0.10`. |
| **5. 전환 경계 가드** | 동일 트랙에서 `\|prev.end - next.start\| <= 1e-4` s, `duration <= 0.4 * min(prevDur, curDur)`. |
| **6. 자막 `ffmpeg_ass`** | `margin_v = round((1 - position) * 1080 - size * 0.35)`(`size: 52, position: 0.872` → `120px`). 전체 교체 시 `clear_overrides: true`. |
| **7. 픽셀 슬롯/키프레임** | `set_pixel_slot` 우선 사용. `auto_reframe` 이후 `scale` KF는 현재 `transform.scale`에서 시작. |
| **8. 방송 규격 내보내기** | `codec: "h264", color_space: "sdr", quality: "high", loudness: -14.0, mastering_engine: "ffmpeg_avfilter", subtitle_engine: "ffmpeg_ass"`. |

---

## 5. 실전 MCP 레시피 (4가지 패턴)

### 패턴 A — 32³ `.cube` LUT + 무테 시네마 자막
```json
{ "name": "set_grade", "arguments": { "clip_id": "<V1_ID>", "look": "C:/luts/drama_35mm.cube", "look_intensity": 1.0 } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "halation", "intensity": 0.04, "params": { "threshold": 0.76 } } }
{ "name": "set_captions", "arguments": { "preset": "cinema_clean", "motion": "none", "anchor": "bottom_center", "size": 52, "position": 0.872, "text_color": "#F4F9FE", "outline": true, "outline_width": 2.0, "outline_color": "#121212", "pill_bg": false, "edit": [{ "at": 0.5, "text": "첫 번째 대사" }, { "at": 3.2, "text": " " }] } }
{ "name": "ffmpeg_filter", "arguments": { "action": "set_subtitle_engine", "engine": "ffmpeg_ass" } }
```

### 패턴 B — 좌우 비교 1080p GPU 레이아웃
```json
{ "name": "add_solid", "arguments": { "color": "#0C1018", "start": 0, "duration": 35.375, "track": "V1" } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<LEFT_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<RIGHT_ID>", "shape": "rect", "x": 960, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
```

### 패턴 C — 적층형 애니메이션 타이틀 카드
```json
{ "name": "add_title", "arguments": { "text": "메인 타이틀", "start": 0.08, "duration": 2.4, "track": "V4", "size": 104, "x": 0.42, "y": 0.42, "color": "#F6FAFF", "bold": true, "animation": "rapid_zoom", "animation_duration": 0.65, "animation_accent": "#FF7A1A" } }
```

### 패턴 D — 캔버스 `v2.5` AI 제작 → 타임라인 직결
```json
{ "name": "manage_engine", "arguments": { "action": "status", "run_doctor": true } }
{ "name": "mutate_canvas_graph", "arguments": { "historyAction": "undo" } }
{ "name": "mutate_canvas_graph", "arguments": { "assignCanvasPage": { "nodeIds": ["<SHOT_NODE_ID>"], "pageId": "ep1_main" } } }
{ "name": "studio_shots_to_timeline", "arguments": { "action": "append", "video_track": "V1", "audio_track": "A1", "add_markers": true, "sync_subtitles": true } }
```

---

## 6. 빠른 참조: 전체 135개 통합 MCP 도구 (5그룹 · 9 Resources · 14 별칭)

- **`edit` (61)**: `get_transcript`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `set_captions`, `split_clip`, `delete_clips`, `set_grade`, `list_looks`, `set_audio`, `set_transition`, `add_track`, `auto_edit`, `set_marker`, `delete_markers`, `set_in_out`, `set_effects`, `set_transform`, `set_title_style`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `get_histogram`, `measure_loudness`, `draft_session`, `remove_silences`, `get_scopes`, `import_export_captions`, `copy_attributes`, `transcribe_media`, `magic_director`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `multicam_edit`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `sound_library`, `merge_clips`, `manage_masks`, `enhance_and_stabilize`, `separate_vocals`, `generate_speech`, `record_voiceover`, `interactive_matte`, `manage_fx_packages`
- **`studio` (34)**: `get_studio_state`, `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`, `list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`, `render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`, `get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`, `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`, `studio_shots_to_timeline`
- **`media` (12)**: `list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies`
- **`export` (7)**: `get_frame`, `export`, `export_status`, `verify_export_qa`, `view_contact_sheet`, `manage_localization`, `list_recent_projects`
- **`system` (21)**: `get_project`, `set_sequence`, `playback`, `history`, `save_project`, `new_project`, `open_project`, `set_ui_state`, `get_workspace_state`, `batch_edit`, `project_health_check`, `case_library`, `model_manager`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`, `manage_versions`, `manage_timelines`, `manage_tela_workers`, `manage_engine`

**9 Resources**: `directcut://skills/{director,short-drama,motion2va,upscaler,drama-byoa,editor}`, `directcut://project/current/{state,canvas}`, `directcut://tools/groups` (+ 7 `directstudio://` 호환).

**14 v2.x 호환 별칭** (`v3.0.0` 제거 예정): `batch_studio_ops→batch_edit`, `set_studio_ui→set_ui_state`, `new_studio_project→new_project`, `open_studio_project→open_project`, `open_in_directcut→open_project`, `save_studio_project→save_project`, `export_rough_cut→export`, `export_to_directcut→export`, `verify_media_qa→verify_export_qa`, `get_shot_contact_sheet→view_contact_sheet`, `inspect_asset_frame→look_at_media`, `manage_subtitles→import_export_captions`, `synthesize_voiceover→generate_speech`, `get_hardware_and_tela_status→manage_engine`.
