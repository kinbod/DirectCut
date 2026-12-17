---
name: directcut-editor
description: Control the local-first AI-native video editor DirectCut over its 83-tool Streamable HTTP or stdio MCP interface to plan, inspect, cut, grade, composite WGSL FX, animate 12 pro text titles, matte portraits without green screen, edit by timeline.md script or transcript words, auto-reframe 9:16 with face-safe zones, master broadcast audio (-14 LUFS), export MP4/MOV/WAV/FCPXML, and run quantitative + visual dual-review QA. Activate when editing, trimming, assembling, color-grading, captioning, reframing, exporting, or QA-reviewing videos with DirectCut; do NOT use for pure 3D modeling or image generation tasks.
license: GPL-3.0-or-later OR Commercial
metadata:
  author: Fang Zhiwei (@superfang119)
  version: "1.2.1"
  mcp_tools: "83"
  platforms: "Windows, macOS, Linux"
---

# DirectCut Editor (`directcut-editor`)

Drive **DirectCut**—a local-first C++20 + WebGPU + FFmpeg 9.1 (LGPL) video editor where **100% of software capabilities (83 MCP tools)** are exposed to AI agents—safely, deterministically, and without blind cuts.

---

## When to Use vs. When Not to Use

- **Use this skill** for: multi-track timeline assembly, J/L cuts, Silero-VAD silence removal, transcript word-level deletion (`transcript_edit`), frame-free `timeline.md` scripting (`script_edit`), 18 WGSL FX (`set_fx_stack`), 16 GPU transitions (`set_transition`), 14 film looks & `.cube` 3D LUTs (`set_grade`), 19 caption presets + bilingual subtitles (`set_captions`), 12 pro text animations (`add_title` / `set_title_style`), green-screen-free AI portrait matting & `text_behind` sandwiching (`set_effects`), 9-property cubic Bezier keyframes (`manage_keyframes`), 9:16 Auto-Reframe & `18x32` face-avoiding safe zones (`apply_layout_and_reframe`, `track_and_safe_zones`), 3-tier multicam sync (`multicam_edit`), BS.1770-4 loudness mastering & `ffmpeg_filter` graphs, and dual-review export QA (`verify_export_qa` + `view_contact_sheet`).
- **Do NOT use this skill** for: generating raw video/images/music from scratch (generate assets upstream first, then import into DirectCut) or replacing heavy 3D/DOM-rendered charts (pre-render dynamic animated plates upstream and assemble + master them in DirectCut).

---

## Connecting to DirectCut MCP

### Option A — Live Desktop Studio (Streamable HTTP, WYSIWYG Preview)

When DirectCut Desktop is open, it listens on loopback `http://127.0.0.1:47920/mcp` (with DNS-rebinding & Origin checks).

1. Send JSON-RPC `initialize` (`protocolVersion: "2025-03-26"` or `"2024-11-05"`).
2. Capture the `Mcp-Session-Id` response header and include it on **every** subsequent `tools/call` HTTP request.
3. For speculative or multi-step edits, open a draft sandbox first via `draft_session({ action: "open" })` and post edits to `?draft=<token>`, or use `batch_edit`.

### Option B — Headless CLI Server (`directcut-cli --mcp-serve`) or Stdio Bridge (`--mcp`)

For automated CI pipelines or windowless batch editing, spawn headless MCP mode:

```bash
# Stdio MCP transport (for Claude Code / Cursor / Codex CLI configs)
directcut-cli --mcp --from cursor

# Loopback HTTP MCP server without launching Electron UI (ephemeral free port)
directcut-cli --mcp-serve --port 0
```

> **CRITICAL Process Rule (`--mcp-serve`)**: When spawning `directcut-cli --mcp-serve` from Node/Python, keep `stdin` as an open pipe (`stdio: ['pipe', 'pipe', 'pipe']`). Closing stdin (or passing `'ignore'`) sends immediate EOF to `std::getline(std::cin, ...)`, causing the server to exit cleanly with code `0` before receiving any requests. Send `"quit\n"` and close stdin to shut down gracefully.

Verify connectivity and exact tool count (`83`) before editing using the bundled health probe:

```bash
node scripts/check_directcut_mcp.mjs --url http://127.0.0.1:47920/mcp
```

---

## Five Non-Negotiable Editing Rules

1. **No Blind Cutting — Look & Analyze Before Touching the Timeline**
   Never place clips from filenames alone. Call `get_workspace_state` + `get_project` + `list_media`, then inspect footage with `look_at_media` (frames/contact sheet), `analyze_media` (focus, exposure, faces, music BPM/beats), and `get_transcript` / `transcribe_media`. Save observations via `note_media`.
2. **Sequential Track Placement When Speed Changes**
   When applying `set_speed` (`0.05..100`, `preserve_pitch: true`), **always** execute sequentially:
   `add_clip` → immediate `set_speed` → read updated `end` from timeline → place the next clip at that `end`.
   Batch-placing clips first and changing speed later creates gaps or overwrites adjacent linked clips.
3. **Respect Linked A/V Pairs & Same-Track Overwrites**
   Video clips with audio are placed as linked pairs (`V1` + `A1` with shared link ID): moving, trimming, splitting, or deleting either moves both unless `detach_audio` is called. Placing/moving/trimming over an existing clip on the same track **overwrites** what sits underneath (and trims linked audio).
4. **Always Edit Inside a Draft Sandbox or Atomic Batch**
   Before large edits, call `draft_session({ action: "open" })` (or wrap edits in `batch_edit({ stop_on_error: true, steps: [...] })`). Inspect diff via `draft_session({ action: "diff", token })` before `commit` (or `discard` cleanly). For multi-file milestones, save checkpoints with `manage_versions`.
5. **Visual & Scope Verification After Every Material Change**
   Never declare an edit finished without inspecting `get_frame` (640px render check) and `get_scopes` (Histogram, Luma Waveform, RGB Parade, clipping alerts), and after exporting, running the **Dual-Review QA Loop** (`verify_export_qa` + `view_contact_sheet`).

---

## End-to-End 6-Step Standard Workflow

```text
[1. Connect & Audit]     get_workspace_state -> get_project -> list_media (or import_media / new_project)
         │
         ▼
[2. Inspect Footage]     look_at_media + analyze_media + get_transcript / transcribe_media -> note_media
         │
         ▼
[3. Sandbox & Rough Cut] draft_session(open) -> script_edit / transcript_edit / remove_silences / sequential add_clip
         │
         ▼
[4. Polish & Composite]  set_fx_stack / set_transition / set_grade / set_effects(portrait_matte) /
                         add_title(12 animations) / set_captions / apply_layout_and_reframe / track_and_safe_zones
         │
         ▼
[5. Mix & Inspect]       set_audio / quick_timeline_ops(even_out_audio) / measure_loudness (-14 LUFS) /
                         get_frame + get_scopes -> draft_session(commit)
         │
         ▼
[6. Export & Dual-Review] export(wait: true) -> verify_export_qa + view_contact_sheet(review_36/108)
                         -> if issues[], fix in ?draft= sandbox -> re-export & re-verify score=100
```

---

## Fast Execution Playbook (Maximize Skill Throughput)

1. **Collapse Round-Trips with `batch_edit`**: After sequential clip placement (where `set_speed` changes clip duration), pack all independent styling/FX/audio/keyframe/caption operations (up to 64 steps per call) into **one `batch_edit`** call (or `client.batch([...])` from `scripts/check_directcut_mcp.mjs`). This cuts 20+ HTTP round-trips down to 1 atomic undo step.
2. **Broadcast Attributes Instead of Looping**: Apply global looks with `set_grade({ clip_ids: ["*"], ... })` and clone setups across clips with `copy_attributes`.
3. **Reuse One Persistent MCP Session**: Keep one `DirectCutMcpClient` open across edit → export → Dual-Review by importing `runDualReview(client, opts)` from `scripts/dual_review_runner.mjs` (or `connectDirectCut()` which auto-reuses a live server before spawning headless CLI).
4. **Scope `portrait_matte` Only to Overlaid Spans**: AI portrait matting runs ONNX inference per frame during export. For `text_behind`, `split_clip` the exact span overlapped by large titles and enable `portrait_matte` **only** on that sub-clip (unoverlapped spans skip inference automatically and cut export time dramatically).
5. **Tune Analysis & Preview Costs**: Use `sample_step_sec: 0.75..1.0` for `auto_reframe` on steady talking-head shots, `frames: 4..6` on `look_at_media`, and `range_only: true` (with `set_in_out`) when iterating on a short segment before final full export.

---

## High-Value Tool Pitfalls (Read Full Details in `references/`)

- **`add_clip` / `add_title` / `add_solid` Return Shapes Differ**:
  - `add_clip` returns `{ added: [{ id, track, start, end, ... }] }` (an **array**!)
  - `add_title` returns `{ clip_id, added: { id, ... }, clips: [...] }` (an **object**)
  - `add_solid` returns `[{ id, ... }]` (a top-level **array**)
  - `split_clip` returns `{ left: [{ id, ... }], right: [{ id, ... }] }` (both are **arrays**; use `DirectCutMcpClient.extractSplitIds(res).rightId`)
  - Use `DirectCutMcpClient.extractClipId(res)` or `(Array.isArray(res) ? res[0]?.id : Array.isArray(res?.added) ? res.added[0]?.id : (res?.clip_id ?? res?.added?.id ?? res?.id))`.
- **`draft_session` Actions**: Valid actions are strictly `"open"`, `"diff"`, `"commit"`, `"discard"`, `"list"` (there is **no** `"create"` action). `manage_versions(action: "restore")` is blocked inside active draft sandboxes.
- **`set_grade.look`**: Only accepts `"none"`, one of the **14 built-in look names** returned by `list_looks`, or an absolute `.cube` file path. Do **not** pass invented preset strings.
- **`set_fx_stack` vs. `set_effects`**: Use `set_fx_stack` (`action: "list_presets" | "add" | "update" | "remove" | "reorder" | "clear"`) for the 18 WGSL FX (`mosaic`, `gaussian_blur`, `magnifier`, `luma_key`, `handheld_shake`, `tilt_shift`, `glow`, `glitch`, `rgb_split`, `light_leak`, `film_grain`, `vignette`, `duotone`, `fisheye`, `clarity`, `posterize`, `halation`, `sharpen`). Use `set_effects` for `hue_saturation`, `levels`, `mask` (with `erode`), `green_screen`, `portrait_matte` (`"cutout"` | `"text_behind"`), `drop_shadow`, and `voice_isolation`.
- **Exact-Boundary Transition Guard**: `set_transition` requires the later clip and earlier clip on the **same track** to touch at an exact boundary (`|prev.end - next.start| <= 1e-4` s, and both clips must be long enough for `duration`).
- **`set_captions` Presets, Atomic Replace & `libass` Alignment**: Pass `"cinema_clean"` (borderless clean) or any of the 19 `set_captions` `preset` enum values; enable `bilingual_enabled: true` with `translation_fingerprint` staleness guards (`update_fingerprint: true`). Note that `edit` merges by timestamp—when rewriting all captions in a second review pass, pass **`clear_overrides: true`** (or call `set_captions({ remove: true })` first) to avoid stale cue overlap.
- **`manage_keyframes(scale)` After `auto_reframe`**: `auto_reframe` sets `transform.scale` to cover the target aspect (e.g., `3.1605` for 16:9→9:16). Any subsequent `scale` keyframe animation MUST start from that current `transform.scale` (e.g., `3.1605 -> 3.48`), NOT `1.0 -> 1.08`.
- **Exact Canvas Pixel Slots**: Instead of hand-computing normalized scale/center coordinates for picture-in-picture or circular webcam cutouts, call `apply_layout_and_reframe({ action: "set_pixel_slot", clip_id, x, y, width, height, shape: "rect" | "circle" | "rounded", corner_radius, focus_y })`.
- **Multi-Instance Automation Isolation**: If automating alongside an active user desktop window, launch a dedicated isolated instance with `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`, `DIRECTCUT_MCP_PORT=<free_port>`, and a temporary `--user-data-dir`, or prefer headless `directcut-cli --mcp-serve --port 0`.

---

## Reference Map (Load Only What Your Current Task Needs)

| Reference / Script | When to Load / Run |
| :--- | :--- |
| [references/mcp-tools-catalog.md](references/mcp-tools-catalog.md) | Looking up exact names, categories, actions, and required parameters across all **83** MCP tools. |
| [references/production-recipes.md](references/production-recipes.md) | Copying battle-tested JSON recipes: Talking-head 9:16 shorts, `text_behind` portrait sandwiching, 3-tier Multicam, Hybrid upstream plate + `-14 LUFS` mastering. |
| [references/dual-review-sop.md](references/dual-review-sop.md) | Running quantitative + visual Dual-Review QA (`verify_export_qa` thresholds, `repair_patches`, `review_36` / `review_108` boards, `?draft=` patching). |
| [references/troubleshooting-and-gotchas.md](references/troubleshooting-and-gotchas.md) | Debugging parameter rejections, `libass` vs native captions, isolated instance env vars, transition boundary errors, or headless server lifecycles. |
| [scripts/check_directcut_mcp.mjs](scripts/check_directcut_mcp.mjs) | Verifying live HTTP MCP health, `Mcp-Session-Id` handshake, and confirming `83` tools registered (or probing via ephemeral headless CLI). |
| [scripts/dual_review_runner.mjs](scripts/dual_review_runner.mjs) | Running one-command automated Dual-Review QA (`verify_export_qa` + `view_contact_sheet`) on any exported video into an output directory (`qa_report.json` + `review_sheet_*.jpg`). |
| [evals/evals.json](evals/evals.json) | Triggering & functional test suite (6 prompts covering positive and negative out-of-scope boundaries). |
