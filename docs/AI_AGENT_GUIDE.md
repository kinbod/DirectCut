> **Languages**: **English** · [简体中文](i18n/zh-CN/AI_AGENT_GUIDE.md) · [日本語](i18n/ja/AI_AGENT_GUIDE.md) · [한국어](i18n/ko/AI_AGENT_GUIDE.md)

# DirectCut AI Agent Guide (`v2.4.0` · 141/141 Unified SSOT MCP)

> **Purpose**: Machine-readable guide for external AI agents (**Claude Code, Codex CLI, Cursor, Antigravity, Windsurf, or custom MCP clients**) to drive **DirectCut `v2.4.0`** accurately on the first try—covering **2D top-down blocking & 12 classic coverage plans (`#127`), Overnight Batch Hunt & morning dailies (`#117`), cross-model color auto-match / bar-aligned BGM / FCP7·EDL·ZIP interchange (`#19`/`#27`/`#29`), one-click Website Sizzle (`#141 build_website_sizzle`), provider presets (`#136`)**, **in-place timeline generative editing (`#140 timeline_generative_edit`), 6D take ranking & auto-fix lint, Spend Desk budget guardrails & local ETA predictor / failure explainer**, **Multi-Agent Crew Desks (`#138`), Director Notes (`#139`), single-GPU serial mutex**, **AI pre-production (Canvas `v2.5`, Dual-Track Providers, Series Bible, 24 Templates & Tela `v0.5.25+`)**, and **4K60 NLE editing** over one unified `:47920` endpoint without blind cuts or schema mismatches.
> **Detailed Chinese Field Manual (Editing Core)**: [docs/培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md](培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md)

---

## 1. Mental Model & Where DirectCut `v2.4.0` Shines

**DirectCut `v2.4.0`** is a unified local-first **C++20 + WebGPU (`wgpu-native`) + FFmpeg 9.1 LGPL + DirectML ONNX + `miniaudio`** desktop studio where **all 141 capabilities** (5 groups: `edit[61]/studio[38]/media[12]/export[7]/system[23]` / 9 resources / 14 v2.x aliases) are exposed over one MCP endpoint:

- **Studio & Growth Finale Suite (`v2.4.0`)**:
  - **`manage_stage3d` (#127)**: `compile_blocking_2d` (8m×8m top-down geometry → `screen-left`/`center`/`screen-right` & depth-layer positive prompts + 180° axis guard), `list_coverage_plans` (12 classic script-supervisor schemes), `apply_coverage_plan` (fan out shots + `cutToNext` + canvas edges), `sync_blocking_2d`.
  - **`batch_render_shots` (#117)**: `plan_overnight`, `start_overnight` (with `powerSaveBlocker` & `dryRun` support), `overnight_status`, `cancel_overnight`, `dailies_report` (Top-3 6D picks), and `apply_dailies_winners`.
  - **Interchange, Color Match & Bar-Aligned BGM (`#19`, `#27`, `#29`)**: `set_grade(action="auto_match_timeline"|"toggle_as_shot")`, `auto_edit(action="fit_bgm_bars")`, and `export(format="fcp7_xml"|"edl"|"interchange_zip")`.
  - **`build_website_sizzle` (#141) & `manage_providers(action="list_presets")` (#136)**: SSRF-guarded real HTML/claim extraction (zero fabrication) → 5-act brand promo storyboard + one-click multi-track timeline assembly, plus 5 zero-bundled-weights compute presets.

- **Set-Smart-Loop Trio (`v2.3.0`)**:
  - **`timeline_generative_edit` (#140)**: in-place `bridge_gap`, `extend_clip`, `dub_or_retake`, `apply_take` (single atomic Undo + optional ripple), and `list_ops` with upstream shot lineage inheritance and dry-run/plan-only modes exempt from the GPU serial mutex.
  - **6D Take Ranker, Quiet-Shot Stripping & Auto-Fix Lint (`#114 manage_takes`, `#122 lint_h3_prompt`, `#134 studio_shots_to_timeline`)**: `rank` (6D score + `cleanStretch`), `record_pick` (adaptive weight updates), `review_memory` (recurring defect escalation), `apply_fix: true` on CFG=1.0 negative phrases / LoRA face over-description / dialogue pacing overload (`17k+5` `recommendedFrames`), and `use_clean_stretch`.
  - **Spend Desk, Local ETA Predictor & Failure Explainer (`#135 manage_engine`, `#136 manage_providers`)**: `get_budget` / `set_budget` / `estimate_cost` / `approve_spend` / `reject_spend` (hard circuit breaker returning `SPEND_CONFIRMATION_REQUIRED` and flagging crew desk `needs_you` before chargeable remote calls), `estimate_eta` / `record_render_sample` (200-sample FIFO predictor), and `explain_failure` (8 categories with actionable fix buttons).

- **Multi-Agent Crew & Single-GPU Serial Mutex (`system` 23 tools)**:
  - **`manage_agent_crew` (#138)**: spawn up to 4 concurrent local CLI desks with role-scoped `?groups=...&compact=1&client=<deskId>&draft=<tok>`, pinned C++ `?draft=` isolation (`kMaxDrafts=32`), draft A/B comparison & pre-merge snapshot protection, and unified FIFO single-GPU lock queue (`gpu_lock_status`).
  - **`manage_director_notes` (#139)**: timestamped frame/shot/diff review annotations (`Shift+C` in UI) with `open → dispatched → resolved` lifecycle.

- **AI Pre-Production (`studio` 36 tools + external Tela `v0.5.25+` + dual-track providers)**:
  - **Dual-Track AI Providers (`manage_providers`, #136)**: LAN `tela_remote`, `openai_compatible` (image/VLM/TTS), `ollama_local`, and `rest_video_async` with masked API keys stored strictly in local `providers.json`.
  - **Cross-Episode Series Bible (`manage_series_bible`, #137)**: shared character master cards, wardrobes, voice profiles, scene/prop anchors, and optical style locks with idempotent mount/sync and `SERIES_BIBLE.md` export.
  - **24 Built-in Templates + `Agent-Remix` + Static Feed Sync (`manage_templates`) & Keyframe Contact-Sheet VLM Breakdown (`adapt_short_drama`)**.
  - 3-card character/prop/scene assets, MiniMax H3-Image `4K`/`16MP` & Ideogram 4.6 dev native Inpainting, `TaoMate-RefVSR` 2× latent upscaling / RelayVSR / SeedVR2.
  - **Streaming Canvas `v2.5`** (`get_canvas_graph`, `mutate_canvas_graph` with bidirectional edge unbinding, cascading `stale` BFS, `alignNodes`, `branchAb`, `fanoutStage3dCameras`, `historyAction: "undo"|"redo"`, and `assignCanvasPage`).
  - Storyboard multi-take generation (T2VA / I2VA·FL2VA / Ref2VA / Motion2VA, `pi-H3 1.5`, Viggle-Remake, 6 new `v0.5.25` video engines, 1,433f sliding windows) and in-process **`studio_shots_to_timeline`** push onto `V1`/`A1` with lineage tracking.
- **4K60 Non-Linear Editing (`edit` 61 / `media` 12 / `export` 7 / `system` 21)**:
  - Multi-shot narrative dramas, MV, talking-head/podcast rough & fine cuts (`remove_silences`, `transcript_edit`, `script_edit`).
  - Side-by-side comparison layouts, PiP (`apply_layout_and_reframe` → `set_pixel_slot`), 9:16 vertical face-safe reframing (`track_and_safe_zones`).
  - GPU 32³ `.cube` 3D LUTs (`set_grade`), 44 WGSL post FX (`set_fx_stack`), 32 GPU transitions (`set_transition` / `manage_transition_clip`), 12 hot-loadable declarative FX/transition packs (`manage_fx_packages`), 12 pro text animations (`add_title` + `set_title_style`), DirectWrite color emoji + 15 languages, and `libass` captions (`set_captions`).
  - DirectML ONNX AI: SlimSAM-77 interactive tracked matting (`interactive_matte`), Spleeter 2-stems (`separate_vocals`), Kokoro/Chatterbox/Pocket TTS (`generate_speech`), SenseVoice ASR (`transcribe_media`), Silero-VAD, and MODNet portrait matte / `text_behind`.
  - Broadcast mastering (`-14.0 LUFS`, `<= -1.3 dBTP`, `0.0 ms` A/V drift) into **unified single-file `.dcut` v2 containers** (losslessly compatible with `.room` and legacy `.dstudio`).
- **Safety Gate for External Tela (`manage_engine`)**: Installers bundle **zero** Tela binaries or model weights. Calls exceeding **5 GB** (`agent_confirm_threshold_gb`) or requiring unaccepted upstream licenses return `PENDING_USER_CONFIRMATION` (never bypass user approval). Unconfigured Tela-dependent calls return `ENGINE_NOT_CONFIGURED`.
- **Combine with upstream motion-graphics only when needed**: DirectCut is a 2D-track NLE (not a Chromium CSS3D/DOM renderer). Render complex code-driven SVG/3D infographics externally, assemble + master inside DirectCut, and avoid `> 6s` static PNGs on V1 if targeting `verify_export_qa` score `100/100`.

---

## 2. Connecting to DirectCut `v2.0.0` MCP (`:47920`)

### Option A — Live Desktop Streamable HTTP MCP (Recommended)
```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp?groups=all&compact=1"
    }
  }
}
```
- **Query parameters**:
  - `?groups=all`: exposes all **135** canonical tools. Omit for the lean default **101** editing tools (`edit,media,export,system`; automatic default under `DIRECTCUT_EDIT_ONLY=1`), or slice via `?groups=edit,studio,export`.
  - **`?compact=1`**: slims `tools/list` JSON schema by **54.0%** (`157.4 KB → 72.4 KB`) to save LLM context tokens while preserving full functionality.
  - `?draft=<token>`: isolates speculative edits inside a draft sandbox (`draft_session`).
- **Protocol details**: JSON-RPC 2.0 `POST /mcp` (legacy `:47921` is retired). Always echo the `Mcp-Session-Id` response header on subsequent calls.
- **Isolated multi-instance CI launch (Windows)**: Set `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`, `DIRECTCUT_MCP_PORT=<free_port>` (optional `DIRECTCUT_EDIT_ONLY=1`) and pass `--user-data-dir=<temp_dir>`; parse `MCP Server listening at http://127.0.0.1:<port>/mcp`.

### Option B — Headless CLI Stdio MCP (Zero GUI Window)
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
*(For headless HTTP server mode `directcut-cli --mcp-serve --port 0`, keep `stdin` open as a pipe—closing `stdin` exits cleanly with code `0`.)*

---

## 3. Mandatory 6-Step Safe Workflow (Never Blind-Cut)

1. **Initialize & Audit**: Call `new_project({ mode: "edit"|"studio", title, width, height, fps, hdr })` (or `get_project` / `get_workspace_state`). For AI production, check `manage_engine({ action: "status", run_doctor: true })` and read `directcut://project/current/canvas`.
2. **Batch Import & ID Map**: Call `import_media({ paths })` (`<= 25` paths/call), then `list_media()` to map normalized paths to `asset.id`. (Or build/render studio shots and bridge in-process via `studio_shots_to_timeline`.)
3. **Inspect Before Cutting**: Call `look_at_media`, `analyze_media`, or `get_transcript` before choosing in/out points.
4. **Stage Edits Inside a Draft or Atomic Batch**:
   - Open `draft_session({ action: "open" })` (or pack up to 64 edit/studio ops into `batch_edit`).
   - Speed changes: **always place clip → immediately `set_speed(..., preserve_pitch: true)` → read updated `end` → place next clip**.
   - Silent B-roll with linked audio: `detach_audio({ clip_id: vClip.id })` → `delete_clips({ clip_ids: [aClip.id], ripple: false })`.
5. **Visual/Health Inspection & Unified Save**:
   - Commit the draft (`draft_session({ action: "commit", token })`).
   - Verify frames with `get_frame` / `view_contact_sheet` and colors with `get_scopes`.
   - Run joint `project_health_check({ auto_fix: false, check_loudness: true })`.
   - Save unified **`.dcut` v2** (plus `.room` when sharing with Editroom users) via `save_project({ path })`.
6. **Hardware Export & Dual-Review QA**:
   - Call `export({ ..., wait: false })`, poll `export_status({ action: "status", job_id })` until `raw_status === "done"`, then run `verify_export_qa` + `view_contact_sheet(review_36/108)`.

---

## 4. High-Value Gotchas & Exact Parameter Formulas (Field-Tested)

| Topic | Exact Rule / Pitfall to Avoid |
| :--- | :--- |
| **1. Return-ID shapes across `add_*` tools** | `add_clip` returns `{ added: [{ id, track, start, end }, ...] }` (array). `add_title` returns `{ clip_id, added: { id, ... }, clips: [...] }` — read `res.clip_id \|\| res.added?.id \|\| res.added?.[0]?.id`. `add_solid` returns `[{ id, ... }]`. `split_clip` returns `{ left: [...], right: [...] }`. |
| **2. Placing titles without overlap** | Pass `x` (`0..1`), `y` (`0..1`), `color`, `bold`, `size`, `animation` directly in `add_title`. Default is `(0.5, 0.5)`; use distinct `y` (e.g., `0.42`, `0.58`) when stacking title + subtitle. |
| **3. Loading a 32³ `.cube` 3D LUT** | Pass the path in `set_grade`'s **`look`** field (NOT `lut`): `set_grade({ clip_id, look: "path/to/film.cube", look_intensity: 1.0 })` (`MAE = 0.309 / 255` on GPU). |
| **4. Calibrating `set_fx_stack` for cinema optics** | Use `halation` (`intensity: 0.04, params: { threshold: 0.76 }`), `vignette` (`intensity: 0.06, params: { radius: 0.95, softness: 0.55 }`), `film_grain` (`intensity: 0.03..0.05`). Keep `clarity <= 0.10` on dark scenes. |
| **5. `set_transition` exact-boundary guard** | Adjacent clips on the same track must touch exactly (`|prev.end - next.start| <= 1e-4` s) with `duration <= 0.4 * min(prevDur, curDur)`. |
| **6. `set_captions` (`ffmpeg_ass`) size & margin** | At 1080p, `libass` `Fontsize` ≈ `0.78×` CSS `fontSize`. Match `64px` CSS bold with `size: 72..76`, `outline_width: 4.5..5.5`. Formula: `margin_v = round((1 - position) * 1080 - size * 0.35)` (`size: 52`, `position: 0.872` → `MarginV = 120px`). Pass `clear_overrides: true` when rewriting cues. |
| **7. Exact pixel slots & keyframes** | Prefer `apply_layout_and_reframe({ action: "set_pixel_slot", clip_id, shape, x, y, width, height, focus_y })`. After `auto_reframe`, start `scale` keyframes from current `transform.scale`, not `1.0`. |
| **8. Broadcast-ready export recipe** | Pass `codec: "h264"`, `color_space: "sdr"`, `quality: "high"`, `loudness: -14.0`, `mastering_engine: "ffmpeg_avfilter"`, `subtitle_engine: "ffmpeg_ass"` (`0.0 ms` drift, `-14.0 LUFS`, `<= -2.0 dBTP`, `BT.709`). |

---

## 5. Copy-Paste MCP Recipes (4 Production Patterns)

### Pattern A — Cinema Drama Shot with 32³ `.cube` LUT + Borderless Captions
```json
{ "name": "set_grade", "arguments": { "clip_id": "<V1_ID>", "look": "C:/luts/drama_35mm.cube", "look_intensity": 1.0 } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "halation", "intensity": 0.04, "params": { "threshold": 0.76 } } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "film_grain", "intensity": 0.04 } }
{ "name": "set_captions", "arguments": { "preset": "cinema_clean", "motion": "none", "anchor": "bottom_center", "size": 52, "position": 0.872, "text_color": "#F4F9FE", "outline": true, "outline_width": 2.0, "outline_color": "#121212", "pill_bg": false, "edit": [{ "at": 0.5, "text": "First line" }, { "at": 3.2, "text": " " }] } }
{ "name": "ffmpeg_filter", "arguments": { "action": "set_subtitle_engine", "engine": "ffmpeg_ass" } }
```

### Pattern B — Side-by-Side 1080p GPU Comparison
```json
{ "name": "add_solid", "arguments": { "color": "#0C1018", "start": 0, "duration": 35.375, "track": "V1" } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<LEFT_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<RIGHT_ID>", "shape": "rect", "x": 960, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
```

### Pattern C — Stacked Animated Title Card
```json
{ "name": "add_title", "arguments": { "text": "Hero Title", "start": 0.08, "duration": 2.4, "track": "V4", "size": 104, "x": 0.42, "y": 0.42, "color": "#F6FAFF", "bold": true, "animation": "rapid_zoom", "animation_duration": 0.65, "animation_accent": "#FF7A1A" } }
{ "name": "add_title", "arguments": { "text": "Subtitle Line", "start": 0.25, "duration": 2.2, "track": "V5", "size": 48, "x": 0.42, "y": 0.58, "color": "#FFC44E", "bold": true, "animation": "blur_reveal", "animation_duration": 0.55 } }
```

### Pattern D — Canvas `v2.5` AI Production → In-Process Timeline Push
```json
// 1. Check external Tela engine status & build storyboard workflow
{ "name": "manage_engine", "arguments": { "action": "status", "run_doctor": true } }
{ "name": "build_drama_workflow", "arguments": { "title": "Coastal_Short", "aspectRatio": "9:16" } }
// 2. Canvas v2.5 atomic undo/redo & page assignment
{ "name": "mutate_canvas_graph", "arguments": { "historyAction": "undo" } }
{ "name": "mutate_canvas_graph", "arguments": { "assignCanvasPage": { "nodeIds": ["<SHOT_NODE_ID>"], "pageId": "ep1_main" } } }
// 3. Batch render & push winning takes directly into Edit timeline (preserving lineage)
{ "name": "batch_render_shots", "arguments": { "tier": "draft", "reuseUnchanged": true, "wait": true } }
{ "name": "studio_shots_to_timeline", "arguments": { "action": "append", "video_track": "V1", "audio_track": "A1", "add_markers": true, "sync_subtitles": true } }
```

---

## 6. Quick Reference: All 135 Unified MCP Tools (5 Groups · 9 Resources · 14 Aliases)

- **`edit` (61)**: `get_transcript`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `set_captions`, `split_clip`, `delete_clips`, `set_grade`, `list_looks`, `set_audio`, `set_transition`, `add_track`, `auto_edit`, `set_marker`, `delete_markers`, `set_in_out`, `set_effects`, `set_transform`, `set_title_style`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `get_histogram`, `measure_loudness`, `draft_session`, `remove_silences`, `get_scopes`, `import_export_captions`, `copy_attributes`, `transcribe_media`, `magic_director`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `multicam_edit`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `sound_library`, `merge_clips`, `manage_masks`, `enhance_and_stabilize`, `separate_vocals`, `generate_speech`, `record_voiceover`, `interactive_matte`, `manage_fx_packages`
- **`studio` (34)**: `get_studio_state`, `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`, `list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`, `render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`, `get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`, `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`, `studio_shots_to_timeline`
- **`media` (12)**: `list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies`
- **`export` (7)**: `get_frame`, `export`, `export_status`, `verify_export_qa`, `view_contact_sheet`, `manage_localization`, `list_recent_projects`
- **`system` (21)**: `get_project`, `set_sequence`, `playback`, `history`, `save_project`, `new_project`, `open_project`, `set_ui_state`, `get_workspace_state`, `batch_edit`, `project_health_check`, `case_library`, `model_manager`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`, `manage_versions`, `manage_timelines`, `manage_tela_workers`, `manage_engine`

**9 MCP Resources** (`directcut://` canonical + 7 `directstudio://` read-only aliases): `directcut://skills/director`, `directcut://skills/short-drama`, `directcut://skills/motion2va`, `directcut://skills/upscaler`, `directcut://skills/drama-byoa`, `directcut://skills/editor`, `directcut://project/current/state`, `directcut://project/current/canvas`, `directcut://tools/groups`.

**14 v2.x Compatibility Aliases** (return `_deprecation` hints; slated for removal in `v3.0.0`): `batch_studio_ops→batch_edit`, `set_studio_ui→set_ui_state`, `new_studio_project→new_project`, `open_studio_project→open_project`, `open_in_directcut→open_project`, `save_studio_project→save_project`, `export_rough_cut→export`, `export_to_directcut→export`, `verify_media_qa→verify_export_qa`, `get_shot_contact_sheet→view_contact_sheet`, `inspect_asset_frame→look_at_media`, `manage_subtitles→import_export_captions`, `synthesize_voiceover→generate_speech`, `get_hardware_and_tela_status→manage_engine`.
