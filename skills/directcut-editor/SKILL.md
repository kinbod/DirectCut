---
name: directcut-editor
description: Control the local-first unified AI production & 4K60 video editor DirectCut v2.8.1+ over its 148-tool Streamable HTTP (http://127.0.0.1:47920/mcp) or stdio (directcut-cli --mcp) MCP interface across 5 groups (edit 61 / studio 43 / media 12 / export 8 / system 24), 9 resources, and 14 v2.x aliases. Covers 6+1 stage unified workflows (Start/Assets/Compose/Produce/Edit/Deliver/Music), drum-stem/BGM frame-locked hard cutting (auto_edit beat_onset_cut), native delivery pack (manage_delivery_pack: zero-context blind review gate, parameterized vertical Chinese title plaque overlay, one-click dual clean/signed MP4 + .room/.dcut export, and 3:4/4:3/16:9 multi-ratio covers + 4-platform drafts), Extras Casting Studio (#147), Music/Voice/MV/Forensic/Fonts studios (#142-#146), Multi-Agent Crew Desks (manage_agent_crew), Director Notes (manage_director_notes), single-GPU serial mutex, in-process studio_shots_to_timeline bridging, external Tela v0.5.25+ engine/model management (manage_engine), edit-only mode (DIRECTCUT_EDIT_ONLY=1, 105 tools, zero Tela probe), frame-accurate magnetic timelines, WGSL & declarative FX/transition packs, DirectML ONNX, 12 pro text animations, 9:16 face-safe Auto-Reframe, -14 LUFS mastering, lossless .room/.dcut/.dstudio export, and dual-review QA. Activate when editing, beat-cutting, blind-reviewing, dual-exporting, cover-packaging, assembling, bridging AI studio shots, color-grading, captioning, reframing, exporting, or QA-reviewing videos with DirectCut; do NOT use for pure CAD/3D modeling tasks.
license: GPL-3.0-or-later OR Commercial
metadata:
  author: Fang Zhiwei (@superfang119)
  version: "2.8.1"
  mcp_tools: "148"
  platforms: "Windows, macOS, Linux"
---

# DirectCut Editor (`directcut-editor` · `v2.8.1+` · 148 MCP)

Drive **DirectCut `v2.8.1+`**—a local-first C++20 + WebGPU + FFmpeg 9.1 (LGPL) + DirectML ONNX unified single app combining **AI pre-production**, **Multi-Agent Crew orchestration (`#138`–`#139`) with single-GPU serial mutex**, **drum-stem frame-locked hard cutting (`#27 auto_edit beat_onset_cut`)**, **industrial delivery packaging (`#148 manage_delivery_pack`)**, and **4K60 professional NLE** across a **6+1 stage workbench** (`Ctrl+1–7`), where **100% of software capabilities (148 SSOT MCP tools, 5 groups, 9 resources, 14 v2.x compatibility aliases)** are exposed on a single unified MCP endpoint (`:47920`)—safely, deterministically, and without blind cuts.

---

## Verified `v2.0.0` Architecture & Quality Gate Baseline

- **Unified 6-Stage Workbench (`Ctrl+1–6`) & Edit-Only Mode**:
  - `Ctrl+1` **Start** (Launcher / Templates / Case Library / Drama Adaptation) → `Ctrl+2` **Assets** (Library / Image Gen & Edit / 2D·3D Upscale) → `Ctrl+3` **Compose** (Infinite Canvas DAG / 3D Previz Stage / Interactive Story) → `Ctrl+4` **Produce** (Storyboard & Video Takes) → `Ctrl+5` **Edit** (4K60 NLE Timeline / Multicam / Script & Transcript / Gallery) → `Ctrl+6` **Deliver** (Export / Localization / Share & Templates / Versions).
  - Unified `Ctrl+K` command palette: plain keywords run commands; prefix `>` routes to Magic AI Director (local fast-paths / LLM with `?draft=` preview).
  - **Edit-Only Mode (`DIRECTCUT_EDIT_ONLY=1`)**: Hides AI stages (`Start / Edit / Deliver` 3-stage rail), performs **0 Tela probes** at cold start, and defaults `tools/list` to the **101** editing-group tools (`edit + media + export + system`).
- **External Tela Engine Manager (`manage_engine`)**: Installers bundle **zero** Tela binaries (`BUSL-1.1`) and **zero** large model weights. Use `manage_engine` to inspect/install/activate external Tela (`v0.5.25+`, compatible with `v0.5.24`), adopt existing local directories, or manage model packs. Downloads exceeding **5 GB** (`agent_confirm_threshold_gb: 5.0`) or requiring unaccepted third-party licenses return `PENDING_USER_CONFIRMATION` (never bypass user approval); calling Tela-backed tools before configuration returns `ENGINE_NOT_CONFIGURED`.
- **In-Process Studio → Edit Lineage (`studio_shots_to_timeline`)**: Push rendered storyboard takes directly onto timeline tracks `V1`/`A1` in-process with `studioShotId`/`studioTakeId` lineage metadata, markers, optional `sync_subtitles`, and atomic Undo (`action: "append" | "insert" | "replace_outdated" | "sync_status"`). Re-rendered takes surface an in-timeline "New Version" badge for in/out-preserving swap and one-click jump back to Produce.
- **Lossless Three-Format Compatibility**: Unified single-file **`.dcut` v2** container (stores both `project` + `studio`) with 100% bidirectional `.room` + `.dstudio`/`.dstudio.zip` compatibility (opening legacy `.dstudio` files strips stale local drive paths on save).
- **Verified `v2.0.0` Gates**: SSOT codegen `135/135` (`ssot_full_driven=true`, `?compact=1` `-54.0%`), C++20 `selftest 334/334` + `studio:selftest 52/52`, `test:unit 101/101`, `mcp:check` (`135 tools, 5 groups, 9 resources, 14 aliases`), `test:mcp 111/111` (`called=135/135 missing=none`), `test:ui 38/38` (`UI.01–23` + `M01–15`, `0 consoleErrors/exceptions`), and live Tela `v0.5.24–v0.5.25` catalog & GPU smoke passed.

---

## When to Use vs. When Not to Use

- **Use this skill** for: multi-track frame-accurate magnetic timeline assembly (`merge_clips`, `manage_timelines`), bridging AI studio takes (`studio_shots_to_timeline`), J/L cuts, Silero-VAD silence removal, transcript word-level deletion (`transcript_edit`), frame-free `timeline.md` scripting (`script_edit`), 44 WGSL FX (`set_fx_stack`), 32 GPU transitions (`set_transition` / `manage_transition_clip`), 12 open declarative WGSL FX/transition packs (`manage_fx_packages`), 36 film looks & `.cube` 3D LUTs (`set_grade`), 19 caption presets + bilingual subtitles (`set_captions`), DirectWrite typography + 12 pro text animations (`add_title` / `set_title_style`), DirectML ONNX AI tools (`interactive_matte` SlimSAM-77 + cross-frame tracking, `separate_vocals` Spleeter 2-stems, `generate_speech` Kokoro/Chatterbox/Pocket/IndexTTS/VoxCPM2, `transcribe_media` SenseVoice, `set_effects` MODNet `portrait_matte` & `text_behind`), 9-property cubic Bezier keyframes (`manage_keyframes`), 9:16 Auto-Reframe & `18x32` face-avoiding safe zones (`apply_layout_and_reframe`, `track_and_safe_zones`), 3-tier multicam sync (`multicam_edit`), BS.1770-4 loudness mastering (`-14 LUFS`) & `ffmpeg_filter` graphs, AV1/NVENC/ProRes/10-bit HLG·PQ export, and dual-review QA (`verify_export_qa` + `view_contact_sheet`).
- **Use `directstudio-director` / `directstudio-short-drama`** when orchestrating full AI pre-production (`studio` group: 3-card assets, infinite canvas DAG, storyboard batch rendering, lip-sync) on the same `:47920/mcp` server before calling `studio_shots_to_timeline`.
- **Do NOT use this skill** for: standalone CAD/3D engineering modeling or replacing specialized domain generators when explicitly requested by the user (pre-render specialized plates upstream and assemble + master them in DirectCut).

---

## Connecting to DirectCut `v2.0.0` Unified MCP (`:47920`)

### 5 Tool Groups, `?groups=` Dynamic Filtering, 9 Resources & 14 A2 Aliases

| Group | Count | Scope |
| :--- | ---: | :--- |
| **`edit`** | 61 | Timeline, tracks, clips, `auto_edit` (incl. `beat_onset_cut` & `fit_bgm_bars`), speed/ramps, captions, titles, shapes, masks, grades, WGSL FX, declarative FX/transition packs, DirectML matte/stems/TTS, keyframes, layouts, multicam, `ffmpeg_filter`, `draft_session` |
| **`studio`** | 43 | AI studio state, 3-card assets & image gen, storyboard shots & takes, batch rendering, H3 prompt lint, infinite canvas DAG, lip-sync, 3D previz, series bible, music/voice/MV/forensic/extras studios, **`studio_shots_to_timeline`** |
| **`media`** | 12 | Media library, import/download, analysis, visual frame inspection (`look_at_media`), notes, search, folders/disk watch, relink, 960p proxies |
| **`export`** | 8 | Frame preview (`get_frame`), video/audio/FCPXML/FCP7/EDL/ZIP/project export (`export`, `export_status`), `verify_export_qa`, `view_contact_sheet`, `manage_localization`, `list_recent_projects`, **`manage_delivery_pack`** |
| **`system`** | 24 | Project/sequence lifecycle, playback, history, UI stage control, workspace state, cross-engine atomic `batch_edit`, joint `project_health_check`, ONNX `model_manager`, `manage_fonts`, `manage_agent_crew`, `manage_director_notes`, `manage_tela_workers`, **`manage_engine`** |

- **Group Filtering (`?groups=`)**:
  - Full **148** tools: `http://127.0.0.1:47920/mcp?groups=all&compact=1` (add `&compact=1` to shrink `tools/list` JSON by >50%, or CLI `--groups=all`).
  - Lean editing-only **105** tools (automatic default under `DIRECTCUT_EDIT_ONLY=1`, 0 Tela probes; includes `auto_edit(beat_onset_cut)` & `manage_delivery_pack`): `http://127.0.0.1:47920/mcp?groups=edit,media,export,system`.
  - Custom slice: e.g. `?groups=edit,studio,export,system`.
  - Regardless of `tools/list` filtering, `tools/call` **always** accepts all **148** canonical tools plus all **14** v2.x A2 compatibility aliases (`batch_studio_ops→batch_edit`, `set_studio_ui→set_ui_state`, `new_studio_project→new_project`, `open_studio_project→open_project`, `open_in_directcut→open_project`, `save_studio_project→save_project`, `export_rough_cut→export`, `export_to_directcut→export`, `verify_media_qa→verify_export_qa`, `get_shot_contact_sheet→view_contact_sheet`, `inspect_asset_frame→look_at_media`, `manage_subtitles→import_export_captions`, `synthesize_voiceover→generate_speech`, `get_hardware_and_tela_status→manage_engine`, each returning a `_deprecation` hint and slated for removal in `v3.0.0`).
- **9 MCP Resources** (`directcut://` canonical, plus 7 legacy `directstudio://` read-only aliases):
  `directcut://skills/director`, `directcut://skills/short-drama`, `directcut://skills/motion2va`, `directcut://skills/upscaler`, `directcut://skills/drama-byoa`, `directcut://skills/editor`, `directcut://project/current/state`, `directcut://project/current/canvas`, `directcut://tools/groups`.

### Option A — Live Desktop Studio (Streamable HTTP, WYSIWYG Preview)

When DirectCut Desktop is open, it listens on loopback `http://127.0.0.1:47920/mcp` (legacy `:47921` is retired; strict DNS-rebinding & Origin `403` guards active).

1. Send JSON-RPC `initialize` (`protocolVersion: "2025-03-26"` or `"2024-11-05"`).
2. Capture the `Mcp-Session-Id` response header and include it on **every** subsequent `tools/call` HTTP request.
3. For speculative or multi-step edits, open a draft sandbox first via `draft_session({ action: "open" })` and post edits to `?draft=<token>`, or use `batch_edit`.

### Option B — Headless CLI Server (`directcut-cli --mcp-serve`) or Stdio Bridge (`--mcp`)

For automated CI pipelines or windowless batch editing, spawn headless MCP mode:

```bash
# Stdio MCP transport (for Claude Code / Cursor / Codex / Antigravity configs)
directcut-cli --mcp --groups=all --from cursor

# Loopback HTTP MCP server without launching Electron UI (ephemeral free port)
directcut-cli --mcp-serve --port 0
```

> **CRITICAL Process Rule (`--mcp-serve`)**: When spawning `directcut-cli --mcp-serve` from Node/Python, keep `stdin` as an open pipe (`stdio: ['pipe', 'pipe', 'pipe']`). Closing stdin (or passing `'ignore'`) sends immediate EOF to `std::getline(std::cin, ...)`, causing the server to exit cleanly with code `0` before receiving any requests. Send `"quit\n"` and close stdin to shut down gracefully.

Verify connectivity, protocol version (`2.0.0`), and exact tool catalog (`135 tools, 5 groups, 9 resources, 14 aliases`) via `pnpm mcp:check` (repo) or probe a live HTTP endpoint with `node scripts/check_directcut_mcp.mjs --url http://127.0.0.1:47920/mcp?groups=all`.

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
   Before large edits, call `draft_session({ action: "open" })` (or wrap edits—including mixed timeline + studio ops—in `batch_edit({ stop_on_error: true, steps: [...] })`). Inspect diff via `draft_session({ action: "diff", token })` before `commit` (or `discard` cleanly). Save checkpoints with `manage_versions`.
5. **Visual, Health & Dual-Review Verification + Editable Project Archival**
   Never declare an edit finished without inspecting `get_frame` and `get_scopes` (Histogram, Luma Waveform, RGB Parade, clipping alerts), running joint `project_health_check`, saving editable `.dcut` + `.room` project files via `save_project`, and running the **Dual-Review QA Loop** (`verify_export_qa` + `view_contact_sheet`) after export.

---

## End-to-End 6-Step Standard Workflow

```text
[1. Connect & Audit]     get_workspace_state -> get_project -> list_media (or studio_shots_to_timeline / import_media / new_project)
         │
         ▼
[2. Inspect Footage]     look_at_media + analyze_media + get_transcript / transcribe_media -> note_media
         │
         ▼
[3. Sandbox & Rough Cut] draft_session(open) -> script_edit / transcript_edit / remove_silences / sequential add_clip
         │
         ▼
[4. Polish & Composite]  set_fx_stack / manage_fx_packages / set_transition / set_grade /
                         set_effects(portrait_matte) / interactive_matte / add_title(12 animations) /
                         set_captions / apply_layout_and_reframe / track_and_safe_zones
         │
         ▼
[5. Mix & Inspect]       set_audio / separate_vocals / quick_timeline_ops(even_out_audio) / measure_loudness (-14 LUFS) /
                         get_frame + get_scopes + project_health_check -> draft_session(commit) -> save_project (.dcut + .room)
         │
         ▼
[6. Export & Dual-Review] export(wait: true) -> verify_export_qa + view_contact_sheet(review_36/108)
                         -> if issues[], fix in ?draft= sandbox -> re-export & re-verify score=100
```

---

## Fast Execution Playbook (Maximize Skill Throughput)

1. **Collapse Round-Trips with `batch_edit`**: After sequential clip placement (where `set_speed` changes clip duration), pack all independent styling/FX/audio/keyframe/caption (and studio) operations (up to 64 steps per call) into **one `batch_edit`** call. This cuts 20+ HTTP round-trips down to 1 atomic undo step.
2. **In-Process Studio Push (`studio_shots_to_timeline`)**: When editing AI-produced storyboards, never export intermediate `.room` files to bridge apps—call `studio_shots_to_timeline({ action: "append", add_markers: true, sync_subtitles: true })` directly, and use `action: "replace_outdated"` after re-rendering takes to preserve timeline trim points.
3. **Broadcast Attributes Instead of Looping**: Apply global looks with `set_grade({ clip_ids: ["*"], ... })` and clone setups across clips with `copy_attributes`.
4. **Reuse One Persistent MCP Session**: Keep one `DirectCutMcpClient` open across edit → export → Dual-Review via `scripts/dual_review_runner.mjs`.
5. **Scope Heavy Per-Frame AI Inference**: For `portrait_matte` (`text_behind`) or `interactive_matte`, `split_clip` the exact overlapped span and enable matting **only** on that sub-clip.
6. **Tune Analysis & Preview Costs**: Use `sample_step_sec: 0.75..1.0` for `auto_reframe` on steady talking-head shots, `frames: 4..6` on `look_at_media`, and `range_only: true` (with `set_in_out`) when iterating on a short segment before full export.

---

## High-Value Tool Pitfalls (Read Full Details in `references/`)

- **`add_clip` / `add_title` / `add_solid` / `split_clip` Return Shapes Differ**:
  - `add_clip` returns `{ added: [{ id, track, start, end, ... }] }` (**array**);
  - `add_title` returns `{ clip_id, added: { id, ... }, clips: [...] }` (**object**);
  - `add_solid` returns `[{ id, ... }]` (top-level **array**);
  - `split_clip` returns `{ left: [{ id, ... }], right: [{ id, ... }] }` (both **arrays**);
  - Use `DirectCutMcpClient.extractClipId(res)` / `extractSplitIds(res)` rather than assuming `res.id`.
- **`draft_session` Actions**: Valid actions are strictly `"open"`, `"diff"`, `"commit"`, `"discard"`, `"list"` (no `"create"` action). `manage_versions(action: "restore")` is blocked inside active draft sandboxes.
- **`manage_engine` Confirmation Gate**: Any `download_models` or `install_tela` request exceeding `agent_confirm_threshold_gb` (default `5.0` GB) or lacking prior user acceptance of upstream licenses (`BUSL-1.1` / HF model licenses) returns `PENDING_USER_CONFIRMATION`. Prompt the user to confirm in Desktop Settings › AI Engine; never attempt to bypass it.
- **`set_grade.look`**: Only accepts `"none"`, built-in look names returned by `list_looks`, or an absolute `.cube` file path. Do **not** pass invented preset strings.
- **`set_fx_stack` vs. `set_effects` vs. `manage_fx_packages`**: Use `set_fx_stack` for built-in WGSL FX, `manage_fx_packages` for open declarative `effect.toml + effect.wgsl` FX & dual-texture transition packs, and `set_effects` for `hue_saturation`, `levels`, `mask`, `green_screen`, `portrait_matte` (`"cutout"` | `"text_behind"`), `drop_shadow`, and `voice_isolation`.
- **Exact-Boundary Transition Guard**: `set_transition` requires adjacent clips on the **same track** to touch at an exact boundary (`|prev.end - next.start| <= 1e-4` s, both long enough for `duration`).
- **`set_captions` Presets & Atomic Replace**: Pass `"cinema_clean"` or any of the 19 `preset` enum values; when rewriting all captions in a second review pass, pass **`clear_overrides: true`** (or call `set_captions({ remove: true })` first) to avoid stale cue overlap.
- **`manage_keyframes(scale)` After `auto_reframe`**: `auto_reframe` sets `transform.scale` to cover the target aspect (e.g., `3.1605` for 16:9→9:16). Subsequent `scale` keyframes MUST start from the current `transform.scale`, NOT `1.0`.
- **Exact Canvas Pixel Slots**: Call `apply_layout_and_reframe({ action: "set_pixel_slot", clip_id, x, y, width, height, shape: "rect" | "circle" | "rounded", corner_radius, focus_y })` instead of hand-computing normalized coordinates.
- **Multi-Instance Automation Isolation**: Launch an isolated instance with `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`, `DIRECTCUT_MCP_PORT=<free_port>` (plus optional `DIRECTCUT_EDIT_ONLY=1`), and a temporary `--user-data-dir`, or prefer headless `directcut-cli --mcp-serve --port 0`. Never kill an active user Desktop window.

---

## Reference Map (Load Only What Your Current Task Needs)

| Reference / Script | When to Load / Run |
| :--- | :--- |
| `directcut://tools/groups` & `schemas/mcp-tools.ssot.json` | Authoritative `v2.0.0` SSOT registry of all **135** tools (5 groups), 9 resources, and 14 v2.x aliases. |
| [references/mcp-tools-catalog.md](references/mcp-tools-catalog.md) | Detailed parameter reference for the core timeline, media, color, FX, audio & export editing tools. |
| [references/production-recipes.md](references/production-recipes.md) | Battle-tested JSON recipes: Talking-head 9:16 shorts, `text_behind` portrait sandwiching, 3-tier Multicam, Hybrid upstream plate + `-14 LUFS` mastering. |
| [references/dual-review-sop.md](references/dual-review-sop.md) | Quantitative + visual Dual-Review QA (`verify_export_qa` thresholds, `repair_patches`, `review_36` / `review_108` boards, `?draft=` patching). |
| [references/troubleshooting-and-gotchas.md](references/troubleshooting-and-gotchas.md) | Debugging parameter rejections, `libass` vs native captions, isolated instance env vars, transition boundary errors, or headless server lifecycles. |
| [scripts/check_directcut_mcp.mjs](scripts/check_directcut_mcp.mjs) | Probing live HTTP MCP health and `Mcp-Session-Id` handshake (use `pnpm mcp:check` in-repo to assert full `135/5/9/14`). |
| [scripts/dual_review_runner.mjs](scripts/dual_review_runner.mjs) | One-command automated Dual-Review QA (`verify_export_qa` + `view_contact_sheet`) outputting `qa_report.json` + `review_sheet_*.jpg`. |
| [evals/evals.json](evals/evals.json) | Triggering & functional test suite covering positive and out-of-scope boundaries. |
| `resources/fx-packages/directcut.lifelike-optical` | Built-in WGSL anti-AI optical finish (`desharpen`, `bloom`, `toe_lift`, mono `grain`); use `standard` (`0.28/0.075/0.025/0.014`) for Ideogram/Z-Image/Qwen or `h3_safe` (`0.14/0.02/0.022/0.011`) for MiniMax H3. |
| `stage-music` (`Ctrl+7`) & `#142 manage_music_studio` | Dedicated `v2.8.0` Music Production Studio (Option B centered serif songbook, `write_song` / `list_library` / `save_library_item` / `delete_library_item`, 8 chord progressions audition, 6-stem M/S mixer, ABC soft-synth, Qwen3+VAD karaoke & 6-step MV pipeline). |
| `#27 auto_edit(beat_onset_cut)` & `#148 manage_delivery_pack` | Pure C++20 drum-stem/BGM 24fps frame-locked hard cutting (35–260Hz kick transient flux, intro skip, atomic V1+A1 assembly) + Delivery Pack (zero-context `blind_review`, DirectWrite `generate_vertical_plaque` with auto `V2` placement, one-click `export_dual_versions` clean/signed + `.room`/`.dcut`, and `generate_covers` 3:4/4:3/16:9 + 4-platform publish drafts). |
