> **Languages**: **English** · [简体中文](../../../培训/02-AI-Agent-MCP接入与自动剪辑实战.md) · [日本語](../../ja/guides/02-ai-agent-mcp-cases-guide.md) · [한국어](../../ko/guides/02-ai-agent-mcp-cases-guide.md)

# Editroom Community Real-World Usage Research and OpenEditroom AI Agent Field Guide (`v1.2.0`)

This guide summarizes the five most frequent workflows and pitfalls observed among real users of the original `robbietilton/Editroom` across the web **(X / GitHub / shattered.io / Reddit / Chinese creator communities) from November to December 2026**, together with real-machine test results, built-in out-of-the-box templates, and one-click reproduction scripts on Windows-native **OpenEditroom `v1.2.0` (65 MCP tools + 5 built-in software case libraries)**.

> **Re-run all 5 real-world cases locally with one command**:
> ```bash
> pnpm demo:cases
> # Specify output artifact directory:
> node scripts/run-community-cases.mjs --out ./out_cases
> # Re-run with a local AI-generated 1:1 community-matched custom assets directory:
> node scripts/run-community-cases.mjs --assets-dir ./community_ai_assets --out ./out_ai_cases
> ```

---

## 1. Landscape of Real-World Community Usage and Pain Points

| Real Source | Community Scenario & Representative Workflow | Limitations of Original Editroom / Community Pain Points | Native Capabilities & Enhancements in OpenEditroom `v1.2.0` |
|---|---|---|---|
| **X `@KiwiCoderWu`** (12-05) | WeChat mini-game user-acquisition 9:16 vertical short video (5-step anti-blind-editing flow: contact-sheet inspection → sequential track placement to prevent drift → 2× speed-up → bottom safe-zone overlay text `get_frame` spot-check → `-14 LUFS` mixed export) | Cannot apply uniform speed changes after laying down all tracks without timeline drift; AI is prone to "blind editing" or placing text over HUD elements; speed-up causes chipmunk pitch shift | Built-in `look_at_media` contact sheet + `set_speed(preserve_pitch: true)` **WSOLA pitch-preserving time-stretch** + `get_frame` spot-check detects landscape letterboxing and automatically applies `set_transform(scale: 3.16)` to fill the vertical frame |
| **X `@KobinFlow`** (12-05) | 54-second black-and-gold cinematic short film *Time Kintsugi* (direct connection to `127.0.0.1:47920/mcp`, 5-track fine edit: `Film print` + speed ramp + overlay mattes/titles + silent pauses + color-coded beat markers) | Tedious manual copy-paste of color grading across clips; lacks real-time waveform / RGB parade scopes | Same endpoint `127.0.0.1:47920/mcp` + **`#61 copy_attributes`** one-click batch grade paste + **`#59 get_scopes`** RGB Parade verification + 12 color-coded beat markers |
| **X `@robbietilton` / `@mikenevermiss` / `@justinxjx`** | Official classic Magic/MCP prompt: `"Make an intro montage from the best moments. Cut to the beat. Slow-mo on @clip"` + `@clipname` / `@playhead` + lossless undo | Apple on-device local models produce unstable results (`@Globetown` feedback); lacks pre-apply diff preview | Local STFT beat detection + 7-dimension quality-scoring `auto_edit` + **`draft_session` isolated trial-edit sandbox (review diff before Commit)** + 200-step Undo/Redo |
| **YouTube / Podcaster Community** | Talking-head & podcast editing (green-screen background replacement + silence/breath-pause removal + speech-to-captions + typo correction + `-14/-16 LUFS` loudness compliance) | Original lacked automatic silence jump-cutting and standard `.srt`/`.vtt` export; caption text inputs previously misfired global shortcuts (`@lenymo`) | **`#58 remove_silences`** automatic pause jump-cutting + **MMSE-LSA vocal denoising** + **`#64 transcribe_media`** offline ASR + `captionFixes` typo correction + **`#60 import_export_captions`** + 4-layer CJK IME/input-box shortcut isolation |
| **`shattered.io` Jarlan Perez & X Windows Users** | Strong demand for **Headless CLI zero-window background rendering mode** (letting AI Agents automate background delivery) and **native Windows support** | Original was macOS-only with no Headless rendering server | Native Windows RTX/Vulkan/NVENC + **`openeditroom-cli --mcp-serve`** zero-window Headless MCP server + **`#63 relink_media`** cross-machine missing-media relinking + **`#62 project_health_check`** + **ProRes 422 HQ / HEVC 10-bit HLG HDR / FCPXML 1.10** |

---

## 2. Real-Machine Test Results of the 5 Community Cases on OpenEditroom

Running `node scripts/run-community-cases.mjs` (script: [scripts/run-community-cases.mjs](../../../../scripts/run-community-cases.mjs)) on a real **NVIDIA RTX PRO 6000 Blackwell + Windows 11** machine achieved a 100% pass rate across all 5 cases in a single run, verified via `get_frame` visual review and `ffprobe`:

| Case | Execution Channel | Duration | Key Measured Truth (`ffprobe` + MCP Telemetry) |
|---|---|---:|---|
| **Case 1: `@KiwiCoderWu` 5-Step Vertical UA Pipeline** | Desktop MCP (`127.0.0.1`) | `2.65s` | Contact sheet `130.9 KB`; sequential track placement with `1.5×/2.0×` WSOLA pitch-preserving speed; `get_frame` spot-check auto-fixed 16:9→9:16 full-frame fill; exported `540×960` `h264_nvenc` (`2.27 MB`, **`-14.07 LUFS`**) |
| **Case 2: `@KobinFlow` Black-and-Gold Multi-Track Fine Cut** | Desktop MCP (`127.0.0.1`) | `5.14s` | STFT measured **`124.23 BPM`**; `Film print` batch-copied across `2` clips via `copy_attributes`; V2 SDF rounded-corner PiP + V3 chapter title + **12 color-coded beat markers**; `get_scopes` `neutral / luma=0.53`; exported `1280×720` (`7.53 MB`) |
| **Case 3: Official Beat-Synced Montage + Draft Sandbox** | Desktop MCP (`127.0.0.1`) | `0.31s` | Semantic `search_media` hit; `auto_edit` arranged `9` clips; `draft_session` sandbox `draftIsolated=true` (`+1 added, ~6 modified`) committed after review, `history` verified `10→9→10` lossless reversibility |
| **Case 4: Podcast/Talking-Head Green Screen + Silence Removal + Offline ASR** | Desktop MCP (`127.0.0.1`) | `2.46s` | 48³ GPU green-screen keying with zero green spill; MMSE-LSA denoising + `remove_silences` trimmed `2` pauses (**`-1.40s`**); `transcribe_media` wrote `5` captions and `captionFixes` corrected `"OpenEditRoom" → "OpenEditroom"` at 100%; exported `-14 LUFS` MP4 (`3.93 MB`) + 24-bit WAV (`1.56 MB`) + `.srt/.vtt` |
| **Case 5: Jarlan Perez Zero-Window Headless CLI Master Handoff** | **Headless CLI** (`openeditroom-cli --mcp-serve`) | `5.12s` | Opened simulated Mac-migrated broken `.room` → `relink_media` recovered `1` missing video → `project_health_check` fixed black frames and out-of-bounds title (health score **`74 → 100`**) → zero-window direct export of **ProRes 422 HQ `.mov`** (`yuv422p10le + pcm_s24le`, `22.1 MB`), **HEVC 10-bit HLG HDR `.mp4`** (`Main 10 / yuv420p10le / bt2020nc / arib-std-b67`, `1.31 MB`), and **FCPXML 1.10** |

### 2.2 Round-2 Real-Machine Verification with Local AI 1:1 Community-Matched Assets (`--assets-dir`)

Because the original `robbietilton/Editroom` repository and X community cases do not publish raw source media files, we used our local full-stack AI engines (**MiniMax H3-Image 4MP** for 11 key first frames + **MiniMax H3 Video `turbo4/turbo8`** for 10 native-audio clips + **VoxCPM2 48kHz** for Chinese/English voiceovers + **1920×1080 RGBA transparent 2.39:1 letterbox matte PNG**) to generate a complete 1:1 asset set matching the themes of the 5 cases, then ran a full Round-2 verification on OpenEditroom `v1.2.0` with visual and metric dual-track acceptance:

| Case | AI-Matched Custom Assets | Edit & Export Duration | Measured Truth (Visual Review + `ffprobe` + `ebur128`) |
|---|---|---:|---|
| **Case 1: `@KiwiCoderWu` Vertical Fruit-Slicing UA Ad** | 2 native 9:16 watermelon-slicing/combo juice-splash mobile gameplay clips (`768×1344`) + VoxCPM2 energetic Chinese commentary `5.67s` + 124 BPM BGM | `4.38s` | Dual-asset contact sheets to prevent blind edits → `1.25×/1.65×` WSOLA pitch-preserving speed → 3-track mix (A1 game SFX `-9dB` / A2 Chinese VO `+2dB` / A3 ducked BGM) → direct **`1080×1920`** full-bleed `h264_nvenc` export (`11.94 MB`, measured **`-14.0 LUFS`**) |
| **Case 2: `@KobinFlow` Black-and-Gold *Time Kintsugi*** | 3 clips (24K liquid gold kintsugi tea bowl + brass pocket-watch gears + black velvet gold leaf) + **RGBA transparent 2.39:1 black-gold matte PNG** | `9.89s` | Pocket-watch gears with `1.0×→0.45×→1.0×` SpeedRamp + batch `Film print` via `copy_attributes` + V2 full-duration transparent matte with zero white fringes + V3 chapter title + 12 beat markers + `get_scopes` (`warm / luma=0.143`) → **`1920×1080`** (`23.62 MB`) |
| **Case 3: `@birthday-party` Cake-Throw Slow-Mo** | 3 clips (sunny lawn strawberry cake throw + blowing birthday candles + friends clinking glasses, filenames containing `birthday-party`) + 124 BPM track | `3.23s` | `search_media({ shows: "cake" })` hit → `auto_edit` beat-synced 7 clips → `draft_session` sandbox targeted `cake_throw` with `0.55×` slow-mo and bottom safe-zone title (`y=0.85`, clear of cake and faces) → `8→7→8` lossless undo/redo + exported `720p` MP4 (`4.21 MB`) |
| **Case 4: YouTube Green-Screen Talking-Head End-to-End** | `turbo8` flat `#00B140` green-screen Asian tech host + 4MP sunlit oak studio background + VoxCPM2 3-sentence English voiceover (including 2× `0.85s` light room-tone pauses and intentional typo `.srt`) | `7.41s` | 48³ GPU green-screen key with zero green spill + MMSE-LSA vocal denoising + **`remove_silences` cut `2` pauses (`-1.83s`)** + `transcribe_media` 7 captions 100% corrected via `captionFixes` (`"OpenEditRoom" → "OpenEditroom"`) → exported **`1920×1080`** MP4 (`17.69 MB`, **`-14.0 LUFS`**) + 24-bit WAV (`3.63 MB`, **`-16.0 LUFS`**) |
| **Case 5: Jarlan Perez Headless CLI HDR Master** | High-dynamic-range Alpine snow-peak golden-red sunset aerial footage (simulating Mac missing-media `.room` project) | `28.02s` | Zero-window `openeditroom-cli --mcp-serve` → `relink_media` automatically recovered `1` missing video → `project_health_check` fixed black frames and out-of-bounds title (**`74 → 100`**) → `1.02×` overscan full-bleed export of **`1920×1080` ProRes 422 HQ `.mov`** (`yuv422p10le + pcm_s24le`, `132.30 MB`), **HEVC 10-bit HLG HDR `.mp4`** (`bt2020nc / arib-std-b67`, `8.92 MB`), and **FCPXML 1.10** |

> **Real Engineering Bug Fixed During Round-2 Testing**: Under high-frequency `new_project → import_media` stress testing, we caught a race where `localSyncSeqRef` initialized to `1` (higher than `syncedSeqRef=0`) on desktop mount, causing a slow-loading Electron window to overwrite an active MCP session with an empty project snapshot. Both refs were aligned to `0==0` in `apps/desktop/src/renderer/src/App.tsx`, verified by full regression passing `pnpm typecheck && pnpm build` and `pnpm test:mcp` (`33/33 PASS`).

---

## 3. Four Golden Operating Rules for AI Agents (Claude Code / Codex / Antigravity)

Based on `@KiwiCoderWu`, `@KobinFlow`, and OpenEditroom field testing, include these 4 rules whenever instructing an AI assistant connected to `127.0.0.1:47920/mcp`:

1. **No Blind Editing**: Before making any cut, call `look_at_media` to inspect contact sheets and `analyze_media` to retrieve BPM and highlight timestamps—never guess in/out points.
2. **Sequential Track Placement with Speed Changes**: For retimed clips, always follow **`add_clip` → immediately `set_speed(..., preserve_pitch: true)` → read the new end point before calling `add_clip` for the next clip** to eliminate downstream timeline drift.
3. **Closed-Loop Visual Self-Check**: After adding titles, green-screen keys, or cross-aspect-ratio footage, always call `get_frame` to inspect head/middle/tail keyframes (if landscape footage leaves top/bottom black bars in a 9:16 timeline, immediately call `set_transform(scale: 3.16)` to fill the frame, and keep text safe zones within `y ∈ [0.15, 0.85]`).
4. **Pre-Delivery Health Check Safeguard**: Before every export, run `project_health_check` (missing media, black frames, title safe zones, loudness risks) and `get_scopes` (to prevent clipping/color cast); for complex or high-risk edits, stage changes in `draft_session` and review the diff before committing.

---

## 4. Built-in 5 Case Libraries and One-Click MCP `#65 case_library` Reproduction

Lightweight HD assets for the 5 real community cases above (25 files, `9.47 MB`, bundled via `electron-builder.yml`) and zero-hardcoded-path `.room.json` project templates are built directly into **`samples/cases/`** (index: [samples/INDEX.md](../../../../samples/INDEX.md)). No CLI commands or manual asset prep are required—launch the app and try them right away:

### 4.1 One-Click Open & "✨ AI Magic Replay" in Desktop UI
- **Dual Direct Entry Points**: Click **`案例库 / Cases`** in the left MEDIA panel header, or click **`✨ 浏览 5 大社区案例库`** in the empty-project onboarding area (supports 6-language switching, 5 high-contrast themes, category filtering, and responsive scrolling on `1280×720` screens).
- **Two Loading Modes**:
  1. **Open Project**: Instantly loads the complete multi-track timeline, color grading, green-screen keying, captions, and beat markers, supporting immediate `Space` real-time playback and single-step `Ctrl+Z` undo (clears the template disk path so built-in templates are never accidentally overwritten).
  2. **✨ AI Magic Replay**: Silently populates the media bin and thumbnails, then plays the full 1:1 Editroom animation pipeline—`MagicThinking` (spotlight mask + media scan + `DotField` matrix + marching-ants ghost slots) → `MagicShow` (14–64 golden-angle swarm bees dragging real thumbnails onto tracks, inspector stacked grade card sliders, simulated cut-point right-click transition menu, and preview flash shot selection) → settles with `MagicNotePopover` (`Undo` / `Done`).

### 4.2 Full Automation via MCP `#65 case_library` and `set_ui_state({ modal: "cases" })`
Any AI Agent (Claude Code / Codex / Antigravity) connected to `http://127.0.0.1:47920/mcp` or `openeditroom-cli --mcp` can list, open, or swarm-replay all 5 cases directly via tool **#65**:

```json
// 1. Open the desktop "Cases" modal
{ "name": "set_ui_state", "arguments": { "modal": "cases" } }

// 2. List the 5 built-in community cases (including 6-language metadata, highlight tags, and recommended export specs)
{ "name": "case_library", "arguments": { "action": "list" } }

// 3. Load Case 4 green-screen podcast project directly (records a clean Undo point)
{ "name": "case_library", "arguments": { "action": "load", "case_id": "case4_podcast_greenscreen" } }

// 4. Replay Case 2 "Time Kintsugi" in AI swarm animation mode (triggers MagicThinking -> MagicShow -> MagicNotePopover)
{ "name": "case_library", "arguments": { "action": "load", "case_id": "case2_kobin_kintsugi", "animate": true } }
```

- **Available `case_id` Values**: `case1_kiwi_vertical`, `case2_kobin_kintsugi`, `case3_birthday_montage`, `case4_podcast_greenscreen`, `case5_alpine_hdr_headless`.
- **Acceptance Report**: See [08-内置5大社区案例库双轨自测与视觉审片报告.md](../../../测试/08-内置5大社区案例库双轨自测与视觉审片报告.md) for full dual-track self-test results (`pnpm selftest` 159/159, `pnpm test:mcp` 36/36 in `7.24s`) and 6-frame visual inspection.
