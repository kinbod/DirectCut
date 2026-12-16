> **Languages**: **English** · [简体中文](i18n/zh-CN/AI_AGENT_GUIDE.md) · [日本語](i18n/ja/AI_AGENT_GUIDE.md) · [한국어](i18n/ko/AI_AGENT_GUIDE.md)

# DirectCut AI Agent Guide (`v1.0.0+` · 83/83 Full-Software MCP)

> **Purpose**: This document is written specifically for external AI agents (**Claude Code, Codex CLI, Cursor, Antigravity, Windsurf, or custom MCP clients**) so you can drive **DirectCut** accurately on the first try without blind cuts, schema mismatches, or color/layout traps.
> **中文完整实战手册**：[docs/培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md](培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md)

---

## 1. Mental Model & Where DirectCut Shines

**DirectCut** is a local-first **C++20 + WebGPU (`wgpu-native`) + FFmpeg 9.1 LGPL + `miniaudio`** non-linear video editor where **all 83 capabilities** are exposed over MCP.

- **Use DirectCut directly (100% native sweet spot)**:
  - Multi-shot narrative dramas, music videos (MV), talking-head / podcast rough & fine cuts (`remove_silences`, `transcript_edit`, `script_edit`).
  - Side-by-side comparison videos, reaction layouts, and multi-track PiP (`apply_layout_and_reframe` → `set_pixel_slot`).
  - 9:16 vertical reframing with face-avoidance safe zones (`apply_layout_and_reframe`, `track_and_safe_zones`).
  - GPU 32³ `.cube` 3D LUT color grading (`set_grade`), 18 WGSL FX (`set_fx_stack`), 16 GPU transitions (`set_transition`), 12 pro text animations (`add_title` + `set_title_style`), and `libass` captions (`set_captions`).
  - Broadcast mastering (`-14.0 LUFS`, `<= -1.3 dBTP`, `0.0 ms` A/V drift, BT.709/BT.2020 color matrix) with non-destructive **`.dcut` + `.room`** open project files.
- **Combine with an upstream motion-graphics engine when needed**:
  - DirectCut is a **2D-track NLE** (with 9-property cubic Bezier keyframes), **not** a Chromium HTML/CSS3D/SVG DOM renderer.
  - For complex code-driven animated charts, counting numbers, 3D perspective camera sway, or SVG path-drawing infographics, render only those short animated segments in Remotion / Three.js / Blender, then assemble the full video, presenter footage, side-by-side B-roll, transitions, audio mix, and NVENC export inside DirectCut.
  - *Note*: Avoid placing long static PNG infographics (`> 6s`) on V1 with no motion if you expect `verify_export_qa` to score `100/100` — the QA gate intentionally flags long static frames as `FREEZE_FRAMES`.

---

## 2. Connecting to DirectCut MCP (2 Transports)

### Option A — Live Desktop Streamable HTTP MCP (Recommended for Visual Feedback)
Launch DirectCut Desktop (auto-starts loopback MCP on `http://127.0.0.1:47920/mcp`):

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

- **Protocol details**: JSON-RPC 2.0 `POST /mcp`. Store and forward the `Mcp-Session-Id` response header on subsequent calls.
- **Draft Sandbox**: Call `draft_session({ action: "open" })` to receive a `token`, then append `?draft=<token>` to `/mcp` URLs while staging multi-step edits. Finish with `draft_session({ action: "commit", token })` or `"discard"`.
- **Isolated headless/CI multi-instance launch (Windows)**: Set environment variables `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`, `DIRECTCUT_MCP_PORT=<free_port>` and pass `--user-data-dir=<temp_dir>` to Electron; read `MCP Server listening at http://127.0.0.1:<port>/mcp` from stdout/stderr.

### Option B — Headless CLI Stdio MCP (Zero GUI Window)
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

## 3. Mandatory 6-Step Safe Workflow (Never Blind-Cut)

1. **Initialize & Track Setup**: Call `new_project({ title, width, height, fps, hdr })`, inspect `get_project()`, and add required tracks via `add_track({ kind: "video" | "audio" })`.
2. **Batch Import & ID Map**: Call `import_media({ paths })` (chunk to `<= 25` paths per call), then call `list_media()` and map normalized file paths to `asset.id`.
3. **Inspect Before Cutting**: Call `look_at_media` (contact sheet), `analyze_media` (BPM/peaks/silences), or `get_transcript` before choosing in/out points.
4. **Stage Edits Inside a Draft**:
   - Open `draft_session({ action: "open" })`.
   - When changing clip speed, **always place clip → immediately call `set_speed(..., preserve_pitch: true)` → read updated `end` → place next clip** so downstream clips never drift.
   - When placing silent B-roll from a video that contains an audio stream, inspect `added` from `add_clip`; if an `A*` clip was linked, call `detach_audio({ clip_id: vClip.id })` followed by `delete_clips({ clip_ids: [aClip.id], ripple: false })`.
5. **Visual & Health Inspection + Dual Save**:
   - Commit the draft (`draft_session({ action: "commit", token })`).
   - Verify frames with `get_frame` / `view_contact_sheet` and colors with `get_scopes`.
   - Run `project_health_check({ auto_fix: false, check_loudness: true })`.
   - Always save both `.dcut` and `.room` via `save_project({ path })` so humans can reopen and tweak edits in the desktop UI at any time.
6. **Hardware Export & Automated QA**:
   - Call `export({ ..., wait: false })`, poll `export_status({ action: "status", job_id })` until `raw_status === "done"`, then run `verify_export_qa`.

---

## 4. High-Value Gotchas & Exact Parameter Formulas (Field-Tested)

| Topic | Exact Rule / Pitfall to Avoid |
| :--- | :--- |
| **1. Return-ID shapes across `add_*` tools** | `add_clip` returns `{ added: [{ id, track, start, end }, ...] }` (array; may contain both `V*` and `A*` linked clips). `add_title` returns `{ clip_id, added: { id, track, start, end }, clips: [...] }` — read `res.clip_id \|\| res.added?.id \|\| res.added?.[0]?.id`. `add_solid` returns an array `[{ id, ... }]`. |
| **2. Placing titles without overlap** | `add_title` accepts `x` (`0..1`, center), `y` (`0..1`, center), `color` (`#RRGGBB`), `bold`, `size`, and `animation` **directly in one call** (or refine via `set_title_style`). Default `(x, y)` is `(0.5, 0.5)`; always pass distinct `y` values (e.g., `0.42` and `0.58`) when stacking title + subtitle on `V4`/`V5`. |
| **3. Loading a 32³ `.cube` 3D LUT** | Pass the `.cube` file path in `set_grade`'s **`look`** field (NOT `lut`): `set_grade({ clip_id, look: "path/to/film.cube", look_intensity: 1.0 })`. DirectCut's `grade_lut.wgsl` executes 32³ LUTs on GPU with `MAE = 0.309 / 255`. |
| **4. Calibrating `set_fx_stack` for cinema optics** | Default `fx_post.wgsl` thresholds are punchy for general edits. For subtle 35mm film optics alongside a soft-toe `.cube` LUT, pass explicit params: `halation` (`intensity: 0.04`, `params: { threshold: 0.76 }`), `vignette` (`intensity: 0.06`, `params: { radius: 0.95, softness: 0.55 }`), `film_grain` (`intensity: 0.03..0.05`). Keep `clarity <= 0.10` on dark scenes (it operates in RGB). |
| **5. `set_transition` exact-boundary guard** | `set_transition` requires the target clip's `start` to match the previous clip's **actual frame-snapped `end`** on the same track (`actualEnd` returned by `add_clip`, never accumulated floats), and `duration <= 0.4 * min(prevDur, curDur)`. |
| **6. `set_captions` (`ffmpeg_ass`) size & vertical margin** | In `libass` at 1080p, `Fontsize` measures full GDI line height (`~0.78×` of CSS `fontSize`). To match CSS `64px` bold subtitles, use `size: 72..76`, `outline_width: 4.5..5.5`. Exact bottom margin formula: `margin_v = round((1 - position) * 1080 - size * 0.35)`. To align `MarginV = 120px` at `size = 52`, pass `position: 0.872`. |
| **7. Exact pixel placement for split-screen & PiP** | Prefer `apply_layout_and_reframe({ action: "set_pixel_slot", clip_id, shape: "rect"\|"rounded"\|"circle", x, y, width, height, focus_y })` using direct canvas pixel coordinates (`1920×1080`). When looping short B-roll, trim each loop to `srcDur - 2/fps` snapped to frame boundaries. |
| **8. Broadcast-ready export recipe** | Always pass `codec: "h264"`, `color_space: "sdr"`, `quality: "high"`, `loudness: -14.0`, `mastering_engine: "ffmpeg_avfilter"`, `subtitle_engine: "ffmpeg_ass"`. Delivers `0.0 ms` A/V drift, `-14.0 LUFS`, `<= -2.0 dBTP`, and exact `BT.709` matrix tagging. |

---

## 5. Copy-Paste MCP Recipes (3 Production Patterns)

### Pattern A — Cinema Drama Shot with 32³ `.cube` LUT + Borderless Captions
```json
// 1. Apply 35mm film soft-toe .cube LUT
{ "name": "set_grade", "arguments": { "clip_id": "<V1_ID>", "look": "C:/luts/drama_35mm.cube", "look_intensity": 1.0 } }
// 2. Subtle optical halation & grain
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "halation", "intensity": 0.04, "params": { "threshold": 0.76 } } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "film_grain", "intensity": 0.04 } }
// 3. Cinema borderless subtitles (MarginV = 120px at 1080p)
{ "name": "set_captions", "arguments": { "preset": "cinema_clean", "motion": "none", "anchor": "bottom_center", "size": 52, "position": 0.872, "text_color": "#F4F9FE", "outline": true, "outline_width": 2.0, "outline_color": "#121212", "pill_bg": false, "edit": [{ "at": 0.5, "text": "第一句台词" }, { "at": 3.2, "text": " " }] } }
{ "name": "ffmpeg_filter", "arguments": { "action": "set_subtitle_engine", "engine": "ffmpeg_ass" } }
```

### Pattern B — Side-by-Side 1080p GPU Comparison (Zero OpenCV Overhead)
```json
// V1 solid backdrop + V2 left slot + V3 right slot + V4 transparent RGBA HUD PNG
{ "name": "add_solid", "arguments": { "color": "#0C1018", "start": 0, "duration": 35.375, "track": "V1" } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<LEFT_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<RIGHT_ID>", "shape": "rect", "x": 960, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
```

### Pattern C — Stacked Animated Title Card (One-Shot Placement + Pro Style)
```json
{ "name": "add_title", "arguments": { "text": "主标题示例", "start": 0.08, "duration": 2.4, "track": "V4", "size": 104, "x": 0.42, "y": 0.42, "color": "#F6FAFF", "bold": true, "animation": "rapid_zoom", "animation_duration": 0.65, "animation_accent": "#FF7A1A" } }
{ "name": "add_title", "arguments": { "text": "副标题说明", "start": 0.25, "duration": 2.2, "track": "V5", "size": 48, "x": 0.42, "y": 0.58, "color": "#FFC44E", "bold": true, "animation": "blur_reveal", "animation_duration": 0.55 } }
```

---

## 6. Quick Reference: All 83 MCP Tools by Group

- **Media & AI Analysis (12)**: `list_media`, `import_media`, `download_media`, `analyze_media`, `get_transcript`, `look_at_media`, `note_media`, `search_media`, `organize_media`, `relink_media`, `transcribe_media`, `model_manager`
- **Timeline, Script & Multicam (25)**: `get_project`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `split_clip`, `delete_clips`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `add_track`, `set_track`, `delete_track`, `add_solid`, `set_solid_color`, `close_gaps`, `set_in_out`, `set_marker`, `delete_markers`, `set_sequence`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `multicam_edit`
- **FX, Color, Keyframes & Reframe (16)**: `set_speed`, `set_speed_ramp`, `set_captions`, `import_export_captions`, `set_grade`, `list_looks`, `set_effects`, `set_transform`, `set_transition`, `set_title_style`, `copy_attributes`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter`
- **Audio, Scopes & Export (10)**: `set_audio`, `remove_silences`, `measure_loudness`, `get_frame`, `get_histogram`, `get_scopes`, `view_contact_sheet`, `export`, `export_status`, `verify_export_qa`
- **Director, Sandbox & Desktop Control (20)**: `auto_edit`, `magic_director`, `batch_edit`, `draft_session`, `history`, `playback`, `new_project`, `open_project`, `save_project`, `load_demo_media`, `remove_media`, `project_health_check`, `case_library`, `manage_versions`, `set_ui_state`, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`
