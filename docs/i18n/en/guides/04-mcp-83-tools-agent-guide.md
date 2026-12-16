> **Languages**: **English** · [简体中文](../../../培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md) · [日本語](../../ja/guides/04-mcp-83-tools-agent-guide.md) · [한국어](../../ko/guides/04-mcp-83-tools-agent-guide.md)

# DirectCut 83-Tool MCP External AI Agent Integration & Pitfall Guide (`v1.0.0+`)

> **Target Audience**: All external AI coding/creative agents (**Claude Code, Codex CLI, Cursor, Antigravity, Windsurf, or custom Agents**) and their developers preparing to drive DirectCut via MCP.
> **English Machine Quick-Reference**: [docs/AI_AGENT_GUIDE.md](../../../AI_AGENT_GUIDE.md)

---

## 1. Establish an Accurate Mental Model First: What DirectCut Is, Where It Excels, and Its Boundaries

DirectCut is a 100% locally run, MIT-open-source **C++20 + WebGPU (`wgpu-native`) + FFmpeg 9.1 LGPL + `miniaudio`** AI-native NLE workstation. All **83/83 editing, color grading, VFX, audio, export, and QA capabilities** across the entire application are exposed to MCP.

| Task Type | Recommended Strategy | Reason |
| :--- | :--- | :--- |
| **Short-drama montages / AI MVs / Talking-head videos / Podcast silence removal / Dual-screen sync reviews / 9:16 face-aware vertical edits** | **Handled 100% natively by DirectCut** | WebGPU compositing + NVENC export measured at `52–107 fps` (`4.3×–14.6×` faster than Python/FFmpeg/Remotion), strict **`0.0 ms`** zero A/V drift across the board, single-pass broadcast compliance at `-14.0 LUFS / <= -2.0 dBTP`, while keeping both `.dcut` + `.room` open project files for human fine-tuning in the desktop app at any time. |
| **Heavy code-driven data-visualization features** (rolling counters, animated SVG curves, CSS 3D perspective camera breathing/sway, spotlight blurred cards) | **Hybrid Golden Architecture: Upstream code engines (Remotion / Three.js / Blender) output only high-motion infographic short clips + DirectCut handles full-film multi-track assembly and audio mixing/export** | DirectCut is a 2D track-based NLE engine (including 9-property cubic Bezier keyframes) without a built-in Chromium DOM/SVG engine; stuffing many `>6s` static PNG cards not only lacks data animation, but `verify_export_qa` will also honestly report `FREEZE_FRAMES`. |

---

## 2. Two Ways to Connect in 30 Seconds (HTTP Live Preview vs. Headless)

### Method A: Streamable HTTP MCP (Connected to Desktop App, WYSIWYG Live Preview + Ghost-Track Animations)
After launching the DirectCut desktop app, it automatically listens on loopback `http://127.0.0.1:47920/mcp` (you can also click the one-click setup wizard inside the app to write the config automatically for each client):

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

- **Session Header Passthrough**: The initial `initialize` response returns `Mcp-Session-Id`; be sure to send it back verbatim in the HTTP Header for all subsequent `tools/call` requests.
- **Sandbox Trial Editing (Strongly Recommended)**: First call `draft_session({ action: "open" })` to obtain a `token`, send all batch modification requests to `http://127.0.0.1:47920/mcp?draft=<token>`, then `commit` once review passes—or one-click `discard` with zero pollution to the main timeline.
- **Isolated Multi-Instance Automation (Windows)**: To avoid polluting a main window the user is actively editing in, launch Electron with environment variables `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`, `DIRECTCUT_MCP_PORT=<free port>`, and pass `--user-data-dir=<temp dir>`. Capture `MCP Server listening at http://127.0.0.1:<port>/mcp` from stdout for completely isolated execution.

### Method B: Headless Stdio MCP (Windowless Background Batch Processing)
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "antigravity"]
    }
  }
}
```

---

## 3. The 6-Step Golden SOP to Prevent Blind Cutting by External AI Agents

1. **Create Project & Verify Track Layout**: `new_project({ title, width, height, fps, hdr })` → call `get_project()` to confirm initial track counts → call `add_track({ kind: "video" | "audio" })` as needed.
2. **Batch Import & Path Mapping**: `import_media({ paths })` (`<= 25` files per batch recommended) → `list_media()` and map `path -> asset.id` using normalized lowercase forward-slash paths.
3. **Look Before You Cut (Strictly No Blind Cutting)**: Before making edits, inspect contact sheets with `look_at_media`, obtain BPM/highlights/silence intervals with `analyze_media`, or read word-level timestamps with `get_transcript`.
4. **Sequential Track Placement in Sandbox & Strip Embedded Audio**:
   - When speed changes are involved, strictly follow **`add_clip` → immediate `set_speed(..., preserve_pitch: true)` → read the new `end` → place the next clip**. Never lay down all clips first and batch-adjust speed afterward, which causes timeline misalignment.
   - If video footage includes embedded audio but requires external multi-track mastered audio, inspect the `added` array returned by `add_clip` for any `A*` audio clip; if present, immediately follow with `detach_audio({ clip_id: vClip.id })` + `delete_clips({ clip_ids: [aClip.id], ripple: false })`.
5. **Multi-Dimensional Self-Check + Dual Project Save**:
   - Call `draft_session({ action: "commit", token })` to commit;
   - Call `get_frame` / `view_contact_sheet` to spot-check start/middle/end frames, and call `get_scopes` to inspect exposure and color cast;
   - Call `project_health_check({ auto_fix: false, check_loudness: true })` to rule out offline media, black gaps, or audio clipping;
   - **Mandatory dual save to both `.dcut` and `.room`** (two `save_project` calls) so humans can always resume fine-tuning in the desktop app.
6. **Hardware Export + QA Closed Loop**:
   - Call `export({ ..., wait: false })` → poll `export_status` until `raw_status === "done"` → call `verify_export_qa` to verify resolution, frame rate, black frames, freeze frames, safe zones, and final loudness.

---

## 4. Field-Tested Pitfall Guide & Exact Conversion Formulas (Save 90% of Trial-and-Error)

### Pitfall 1: Return Structure Differences Across `add_*` Tools (and New Patch-Compatible Pattern)
- `add_clip` returns `{"added": [{ "id": "...", "track": "V1", "start": 0, "end": 4.2 }, ...]}` (**an array**, containing linked video + audio entries);
- `add_solid` returns `[{ "id": "...", ... }]` (an array of clips);
- `add_title` has been upgraded to return a unified backward-compatible structure: `{"clip_id": "...", "added": { "id": "...", "track": "V4", "start": ..., "end": ... }, "clips": [...]}`.
- **Recommended Universal ID Extraction Pattern**:
  - Titles: `const titleId = res.parsed?.clip_id || res.parsed?.added?.id || res.parsed?.added?.[0]?.id`
  - Moreover, **`add_title` now directly supports optional parameters `x` (`0..1`), `y` (`0..1`), `color` (`#RRGGBB`), and `bold`**, allowing dual-track primary/secondary titles to be positioned in one step without piling up and overlapping at default `(0.5, 0.5)`.

### Pitfall 2: Pass `look`, NOT `lut`, When Attaching a Custom 32³ `.cube` 3D LUT!
- `set_grade` shares the **`look`** parameter + **`look_intensity`** (`0.0..1.0`) for both built-in looks and external `.cube` LUTs:
  ```json
  { "name": "set_grade", "arguments": { "clip_id": "<CLIP_ID>", "look": "C:/luts/drama_35mm_soft_toe.cube", "look_intensity": 1.0 } }
  ```
- **Measured Gains**: Baking a custom Python/CPU 35mm soft toe (`k_toe`) + `tanh` highlight shoulder + highlight desaturation curve into a `32³ .cube` and feeding it to `set_grade` yields a single-frame error of only **`MAE = 0.309 / 255`** on DirectCut's WebGPU `grade_lut.wgsl`. In a 4-shot drama test against the original CPU optical stack, full-frame `SSIM` jumped from `0.8215` to **`0.9743` (peak `0.9827`)** while running `6.6×` faster!

### Pitfall 3: Cinematic Optical Safe Zones for `set_fx_stack` (Don't Stack All Defaults on Dark Scenes)
- Default thresholds in `fx_post.wgsl` are tuned for general stylization; stacking them at high intensity on dark realistic portraits easily crushes shadow toe and oversaturates skin:
  - `halation`: Default threshold `0.58` turns mid-bright skin tones reddish; for realistic cinema, explicitly pass `params: { threshold: 0.76 }` + `intensity: 0.04~0.06`;
  - `vignette`: Default `r_inner = 0.32` darkens aggressively; for a soft cinematic vignette, pass `params: { radius: 0.95, softness: 0.55 }` + `intensity: 0.05~0.07`;
  - `film_grain`: Keep fine 35mm silver halide within `intensity: 0.03~0.05`;
  - `clarity`: Boosts contrast across all RGB channels; for dark-scene drama, disable or keep `<= 0.08` (let the 3D LUT govern tonal curve).

### Pitfall 4: `set_transition` Fails with `Nothing ends where this clip starts on its track`
- DirectCut requires adjacent clips on the same track to abut head-to-tail seamlessly (frame-aligned).
- **Correct Approach**: Always use **`actualEnd`** from the previous `add_clip` response object as the `start` of the next clip—never accumulate floating-point durations manually; and strictly clamp transition duration to `Math.min(reqDur, prevDur * 0.4, curDur * 0.4)`.

### Pitfall 5: Exact Font Size & `MarginV` Conversion for `set_captions` (`ffmpeg_ass` Engine)
- `libass` computes `Fontsize` using Windows GDI full line height, so visual glyph height is roughly **`0.78×`** CSS `fontSize`:
  - Clean single-line borderless cinema drama subtitles: `preset: "cinema_clean", size: 52, outline_width: 2.0`;
  - High-legibility 1080p explainer/tutorial titles (matching CSS `64px`): set **`size: 72~76, outline_width: 4.5~5.5`**.
- Exact internal formula used by DirectCut to compute bottom margin (`ffmpeg_filter.cpp:449`):
  $$\text{MarginV} = \mathrm{round}\big((1 - \text{position}) \times H - 0.35 \times \text{size}\big)$$
  - For example, to strictly match `MarginV = 120px` at 1080p (`size = 52`), solve backward and pass **`position = 0.872`**; to align tutorial captions to `top = 922` (bottom gap `~94px`), pass **`position = 0.89`**.

### Pitfall 6: Prefer `set_pixel_slot` for Side-by-Side Split Screens and PiP
- Rather than manually converting normalized offset/scale for `set_transform`, call directly:
  ```json
  { "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<CLIP_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
  ```
- Supports `rect` / `rounded` / `circle` crop shapes, aligns pixel-accurately with transparent RGBA HUD PNGs, and incurs zero CPU scaling overhead. When looping filler clips, keep each segment duration within `srcDur - 2/fps` and aligned to the frame grid.

### Pitfall 7: Golden Parameters for Broadcast-Grade Zero-Drift Export
```json
{
  "name": "export",
  "arguments": {
    "output_path": "E:/out/master_1080p.mp4",
    "format": "mp4",
    "shape": "original",
    "height": 1080,
    "codec": "h264",
    "color_space": "sdr",
    "quality": "high",
    "include_audio": true,
    "loudness": -14.0,
    "mastering_engine": "ffmpeg_avfilter",
    "subtitle_engine": "ffmpeg_ass",
    "wait": false
  }
}
```
- Combined with full-pipeline `BT.709 / BT.2020` `sws_setColorspaceDetails` color-matrix precision calibration, real-world tests consistently achieve **`0.0 ms` exact A/V sync, `-14.0 LUFS`, `<= -2.0 dBTP`, and compliant standard `BT.709 (tv)` output**.

---

## 5. Quick Reference: Three High-Frequency Genre Assembly Templates

1. **Narrative Short Drama / AI MV (1 Video Track + 3–4 Audio Tracks)**: `V1` straight cuts + `set_grade(look=".cube")` + subtle `halation/vignette/film_grain`; `A1` dialogue (optionally chain `broadcast_voice` or `highpass` via `ffmpeg_filter`), `A2–A4` split tracks for ambience floor, Foley, and `450ms` early J-Cut soundscapes; `set_captions("cinema_clean")` + `ffmpeg_ass`.
2. **Side-by-Side Comparison Review (4 Video Tracks + 1–2 Audio Tracks)**: `V1` `add_solid` solid backdrop → `V2` left slot `set_pixel_slot(0, 244, 960, 540)` → `V3` right slot `set_pixel_slot(960, 244, 960, 540)` → `V4` 1920×1080 transparent HUD PNG → `A1` 48kHz synced native audio + `set_marker` chapter markers.
3. **Deep-Dive Explainer Hybrid Master Assembly (6 Video Tracks + 3 Audio Tracks)**: `V1` host talking-head shots + blueprint/paper backdrop + Remotion-exported high-motion infographic clips (with `set_transition` 16 GPU transitions) → `V2/V3` side-by-side live comparison via `set_pixel_slot` → `V4/V5` `add_title` one-step positioned primary/secondary animated titles + transparent HUD → `V6` persistent bottom-right watermark/seal → `A1` voice (`broadcast_voice`) + `A2/A3` alternating collision-free cue SFX → `set_captions` + NVENC ultra-fast final assembly.
