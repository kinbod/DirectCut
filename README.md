<div align="center">

<img src="apps/desktop/build/icon.png" alt="DirectCut Logo" width="108" />

# DirectCut

**Open-source, local-first AI-native video editor — native C++20 & WebGPU at 4K 236 FPS, full-software 83-tool MCP control, zero subscriptions, and 100% lossless `.room` compatibility.**

[![Release v1.3.0](https://img.shields.io/badge/Release-v1.3.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v1.3.0)
[![Windows x64](https://img.shields.io/badge/Download-Windows%20x64-0078d6?style=for-the-badge&logo=windows)](https://github.com/superfang-119/DirectCut/releases/tag/v1.3.0)
[![MCP Tools 83/83](https://img.shields.io/badge/MCP%20Tools-83%2F83%20(100%25)-10b981?style=for-the-badge)](https://github.com/superfang-119/DirectCut/releases/tag/v1.3.0)
[![4K GPU 236 FPS](https://img.shields.io/badge/4K%20GPU-236.5%20FPS-8b5cf6?style=for-the-badge)](#verified-v130-benchmarks--quality-gates)
[![License GPLv3 OR Commercial](https://img.shields.io/badge/License-GPLv3%20%2F%20Commercial-3b82f6?style=for-the-badge)](LICENSE)

[![Cross-Platform CI](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml/badge.svg)](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml)

[Download v1.3.0](https://github.com/superfang-119/DirectCut/releases/tag/v1.3.0) ·
[Live Demo](#-live-ai-editing-demo) ·
[30s Agent Setup](#-quick-start-download--connect-your-ai) ·
[AI Agent Guide](docs/AI_AGENT_GUIDE.md) ·
[Capabilities](#-capabilities--visual-showcase) ·
[Benchmarks](#verified-v130-benchmarks--quality-gates) ·
[FAQ](#-faq) ·
[简体中文](README.zh-CN.md) ·
[日本語](README.ja.md) ·
[한국어](README.ko.md)

<br />

<img src="docs/assets/hero-workspace.jpg" alt="DirectCut v1.3.0 Desktop Studio — Multi-track timeline, real-time WebGPU preview, waveform scopes, and 83-tool MCP status" width="100%" />

<sub><em>Multi-track timeline, real-time WebGPU compositor, audio waveforms, and live MCP agent control running 100% locally.</em></sub>

</div>

---

## ✨ Why DirectCut?

Most AI video tools either lock your footage behind expensive cloud subscriptions or tack on a toy chatbot that can barely cut a clip. **DirectCut flips the model**: it is a hardware-accelerated **C++20 + `wgpu-native` + FFmpeg 9.1 LGPL** non-linear editor engineered from day one so AI agents can drive **every single capability** cleanly and safely.

- 🤖 **100% Full-Software MCP (`83 / 83` Tools + OS GUI Parity)**: Every timeline edit, color grade, WGSL shader stack, keyframe curve, multicam switch, script/transcript cut, native OS open/save dialog, clipboard/Explorer reveal, arbitrary Hex marker color, and render export is exposed over Streamable HTTP (`/mcp`) and stdio (`directcut-cli --mcp`)—verified by a mandatory `83/83` automated E2E coverage gate.
- ⚡ **4K 236 FPS WebGPU, NVENC & 78× Offline ASR Sync**: In-process **`sherpa-onnx` C-API** (`SenseVoice-Small INT8` + `Silero-VAD v5`, ~`78×` real-time) with PCM onset-snapped anti-pileup dynamic captions (`max_chars_per_line` + speed-ramp sync), async background native engine init (`609 ms → 11.9 ms`, `-98%`), lazy WGSL pipeline compilation, 24-slot texture cache (`4.23 ms` / `236.52 fps` on 4K 3-layer compositing), and 3-slot SPSC export (`319.56 fps` static fast-path).
- 🛡️ **Sandboxed AI Edits (`?draft=`) & Atomic Rollback**: Agents can stage edits inside an isolated `?draft=` timeline, inspect diffs and contact sheets, let you preview with Spacebar, and commit—or roll back cleanly in one click.
- 🔄 **100% Lossless `.room` & `.dcut` Interop**: Open, edit, and roundtrip standard `.room` projects (compatible with [robbietilton/Editroom](https://github.com/robbietilton/Editroom)) alongside native `.dcut` projects with zero schema pollution when Wave 2 features are unused.

| Dimension | Cloud AI Video SaaS | Traditional Desktop NLE | **DirectCut `v1.3.0`** |
|---|---|---|---|
| **Cost & Privacy** | Monthly fee · uploads raw footage | Perpetual or subscription · local | **GPLv3 Open Source · 100% Local** |
| **AI Control Depth** | Black-box prompts, weak fine edits | None or isolated plugins | **83 / 83 Native MCP Tools + OS GUI + `?draft=`** |
| **Preview & Render** | Cloud queue wait | Fast GPU, closed plugin SDKs | **C++20 + WebGPU (`236 fps` 4K) + NVENC** |
| **Text & Speech Sync** | Limited to talking-head tools | Paid add-ons or rigid | **`sherpa-onnx` (`78×` RT) + Anti-Pileup Dynamic Captions + `timeline.md`** |
| **Project Portability** | Proprietary lock-in | Proprietary binaries | **Lossless `.room` + `.dcut` + FCPXML 1.10** |

---

## 🎬 Live AI Editing Demo

Watch an external AI agent connect to DirectCut over **Streamable HTTP MCP**, animate Ghost Clips directly onto the multi-track timeline, configure transitions and circular PiP overlays inside a `?draft=` sandbox, and apply **96 edits** in real time:

<div align="center">

<img src="docs/assets/demo-mcp-live.gif" alt="Live AI MCP Editing in DirectCut — Multi-agent animated Ghost Clips, transitions, PiP layout, and draft confirmation" width="96%" />

</div>

**What you can ask your AI agent to do out of the box:**

> *"Import the clips in my shoot folder, detect speech with Silero-VAD, remove silences and dead air, and rough-cut a 60-second highlight on V1/A1 inside a draft."*

> *"Reframe the sequence to 9:16 vertical, turn on `18×32` face-avoidance safe zones, apply the Bilibili/TikTok viral caption preset, and render a contact sheet so I can inspect the cuts."*

> *"Apply Film Print look + subtle Handheld Shake WGSL FX, normalize audio to `-14 LUFS` (`-1.0 dBTP` limiter), run Export QA, and render 1080p NVENC MP4."*

> *"Sync my 3 camera angles by audio cross-correlation into a multicam group and switch angles every beat without breaking A/V sync."*

---

## 🚀 Quick Start: Download & Connect Your AI

### 1. Download DirectCut `v1.3.0` (Windows x64)

No Python environment, manual FFmpeg install, or compiler needed—FFmpeg 9.1 (LGPL v3.0 shared libraries), `wgpu_native.dll`, WGSL shaders, and `directcut-cli.exe` are bundled cleanly out of the box.

| Package | Best For | Download |
|---|---|---|
| **Windows x64 Installer (NSIS Setup)** | Everyday desktop use, Start Menu shortcut & `.room`/`.dcut` file associations | [**`DirectCut-1.3.0-win-x64-setup.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v1.3.0) |
| **Windows x64 Portable** | Zero-install single executable for USB drives or sandboxed workstations | [**`DirectCut-1.3.0-win-x64-portable.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v1.3.0) |
| **Checksums & Update Metadata** | Verifying download integrity (`SHA256SUMS.txt`, `latest.yml`, `appcast.xml`) | [**View Release Assets**](https://github.com/superfang-119/DirectCut/releases/tag/v1.3.0) |

> **Note on unsigned Windows builds:** DirectCut `v1.3.0` binaries are currently unsigned (`--unsigned`). If Windows SmartScreen prompts on first launch, verify the SHA-256 hash against `SHA256SUMS.txt`, then select **More info → Run anyway**. macOS (`dmg`/`zip`) and Linux (`AppImage`/`deb`) targets are supported in [ci-cross-platform.yml](.github/workflows/ci-cross-platform.yml) and can be built from source.

### 2. Connect Your AI Agent in 30 Seconds

Launch DirectCut Desktop (its built-in MCP server starts automatically on loopback with DNS-rebinding protection), or use the built-in one-click installer modal inside the app for **Claude Code, Codex CLI, Claude Desktop, Cursor, Antigravity, and Windsurf**.

**Option A — Streamable HTTP MCP (Live Desktop Control)**

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

**Option B — Headless Stdio Bridge (`directcut-cli --mcp`)**

```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "cursor"]
    }
  }
}
```

**Option C — Official Cross-Agent Skill (`directcut-editor`)**

Install or load [skills/directcut-editor/SKILL.md](skills/directcut-editor/SKILL.md) in **Antigravity, Claude Code, Codex CLI, or Cursor** to equip your agent with the complete **83-tool MCP catalog**, 4 production JSON recipes, field-tested parameter guardrails, Quantitative + Visual **Dual-Review QA SOP**, and zero-dependency Node 22 scripts (`check_directcut_mcp.mjs` & `dual_review_runner.mjs`).

---

## 🎨 Capabilities & Visual Showcase

<div align="center">

<img src="docs/assets/features-showcase.jpg" alt="DirectCut Features — Multi-agent Ghost Clips, Live GPU Visual Gallery (18 FX / 16 Transitions / 14 Looks / 8 Layouts / 12 Text Animations), Multi-layer PiP & Captions, 9:16 Auto-Reframe" width="100%" />

<sub><em>Clockwise from top-left: Multi-agent Ghost Clips timeline orchestration · 5-tab GPU Visual Gallery · 9:16 Auto-Reframe & Safe Zones · Multi-layer PiP & dynamic comparison overlay.</em></sub>

<br /><br />

<img src="docs/assets/text-animations-12-grid.jpg" alt="DirectCut 12 Pro Text Animations — Mask Reveal, Blur Reveal, Tracking Expand, Bounce Drop, Rapid Zoom, Highlight Underline, Char Stagger, Wave Motion, Outline Fill, Cross Slide, Slice Split, Width Morph" width="100%" />

<sub><em>Native C++20 1080p60 render of all 12 built-in pro text animations across 4 categories (Entrance, Impact, Stylish, Transition).</em></sub>

<br /><br />

<img src="docs/assets/portrait-matte-showcase.jpg" alt="DirectCut AI Portrait Matte & Text Behind Person — Green-Screen-Free Natural Daylight Input, Text Behind Person Sandwiching, MODNet ONNX Background Swap, and Built-in Guided-Filter Fallback Comparison" width="100%" />

<sub><em>Green-screen-free 2K real-world test: one-click <code>text_behind</code> sandwiching (with top-most captions), <code>cutout</code> background swap via on-demand 25 MB Apache-2.0 MODNet ONNX, and side-by-side comparison against zero-dependency C++20 guided-filter fallback.</em></sub>

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🎞️ GPU Visuals, FX & Motion
- **18 WGSL Post FX Stack** (`fx_post.wgsl`) with zero-pass bypass when unused
- **16 Cinematic GPU Transitions** & **14 Film Formula Looks** + `.cube` 3D LUT (32³ / 64³)
- **19 Viral Caption Presets** with rounded pills, 5 frame-deterministic motions, semantic CJK wrapping, `libass` parity, and UTF-16 `djb2` bilingual fingerprint
- **12 Pro Text Animations (4 Categories × 3)**: Mask Reveal, Blur Reveal, Tracking Expand, Bounce Drop, Rapid Zoom, Highlight Underline, Char Stagger, Wave Motion, Outline Fill, Cross Slide, Slice Split, and Width Morph — native 60Hz cached vector rasterizer, CSS gallery tab (`text_anim`), inspector controls & full MCP control via `add_title` / `set_title_style`
- **9-Property Cubic Bezier Keyframes** with exact overshoot-safe `de Casteljau` clip splitting
- **FlexCrop / BackgroundFill / 8 Layouts** + dynamic **Auto-Reframe**, **`18×32` Monotone-Stack Safe Zones**, two-stage **NCC Tracking**, **3-Stage Multicam Sync**, and **`Y`-key 2-Up Slip**

</td>
<td width="50%" valign="top">

### 🔊 Broadcast Audio, FFmpeg 9.1 & Pro Export
- **Hardware Encode (`NVENC` / `HEVC`)**: 10-bit **HLG & PQ HDR**, Apple **ProRes 422 HQ / 4444**, 24-bit WAV, FCPXML 1.10, `.srt` / `.vtt`
- **`ffmpeg_filter` Engine**: Native `libavfilter` graph validation, pixel-slot PiP placement, `libass` subtitle burning, and true-peak `alimiter` (`<= -1.3 dBTP`)
- **`miniaudio` Master Clock**: WASAPI / CoreAudio / PipeWire lock-free mixer, rolling prebuffer, auto-ducking (`duckUnder`), **ITU-R BS.1770-4** loudness (`-14 LUFS`), WSOLA pitch-preserving speed & dual-stage **MMSE-LSA voice isolation**
- **3-in-1 Video Scopes**: Histogram (64-bin PMF), Parade, Waveform + 12-hue tonal & cast diagnostics

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧠 Local AI, Script & Transcript Editing
- **Dynamic ONNX Runtime (C API v28)**: Built-in **Silero-VAD**, `YuNet` face boxes, `CLIP ViT-B/32`, Aesthetic MLP, and **MODNet** across 9 managed local models (with SHA-256 & SSRF download guard)
- **Green-Screen-Free AI Portrait Matte & Text Behind Person**: One-click `portrait_matte` (`cutout` / `text_behind`) powered by MODNet ONNX + automatic C++20 guided-filter fallback, sandwiching bold titles cleanly behind speakers at 60 FPS with zero extra tracks
- **Declarative `timeline.md` (`script_edit`)**: Edit your cut as readable Markdown with content-hash stale/tamper guards and linked A/V apply
- **Word-Level Transcript Edit (`transcript_edit`)**: Strip filler words, long pauses, and silence spans synced across video and audio
- **Dual-Review Export QA & 36/108-Frame Inspection**: `verify_export_qa` detects black/frozen frames, `>4.2s` stale static shots, highlight overexposure, and subtitle Y-jumps with structured `repair_patches`, paired with `view_contact_sheet` (`review_36` / `review_108` paginated MP4/MOV boards) for `?draft=` second-pass fixing

</td>
<td width="50%" valign="top">

### 🔒 Formal Invariants & Property-Tested Core
- **12 Formal System Invariants**: Specified across Undo/Redo asset isolation, lock-track overlap resolution, freeze-frame static modifier preservation, FlexCrop bounds, SpeedRamp integral monotonicity, and exact `de Casteljau` Bezier splitting
- **Deterministic Property-Based Testing**: C++20 PRNG suite (`10 PROP.*` suites, 150–400 trials each) + TypeScript suite (`6` suites, 150–300 trials each)
- **Zero-Allocation Hot Paths**: $O(\log N)$ binary-search timeline/caption lookup + monotonic `localSyncSeqRef` race guards preventing renderer snapshot overwrite

</td>
</tr>
</table>

<details>
<summary><b>🧰 Complete List of All 83 MCP Tools (100% Covered in Automated E2E Gate)</b></summary>

| Category | Tools | Count |
|---|---|---:|
| **Media & AI Analysis** | `list_media`, `import_media`, `download_media`, `analyze_media`, `get_transcript`, `look_at_media`, `note_media`, `search_media`, `organize_media`, `relink_media`, `transcribe_media`, `model_manager` | 12 |
| **Timeline, Script & Multicam** | `get_project`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `split_clip`, `delete_clips`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `add_track`, `set_track`, `delete_track`, `add_solid`, `set_solid_color`, `close_gaps`, `set_in_out`, `set_marker`, `delete_markers`, `set_sequence`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `multicam_edit` | 25 |
| **FX, Color, Keyframes & Reframe** | `set_speed`, `set_speed_ramp`, `set_captions`, `import_export_captions`, `set_grade`, `list_looks`, `set_effects`, `set_transform`, `set_transition`, `set_title_style`, `copy_attributes`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter` | 16 |
| **Audio, Scopes & Export** | `set_audio`, `remove_silences`, `measure_loudness`, `get_frame`, `get_histogram`, `get_scopes`, `view_contact_sheet`, `export`, `export_status`, `verify_export_qa` | 10 |
| **Director, Sandbox & Desktop Control** | `auto_edit`, `magic_director`, `batch_edit`, `draft_session`, `history`, `playback`, `new_project`, `open_project`, `save_project`, `load_demo_media`, `remove_media`, `project_health_check`, `case_library`, `manage_versions`, `set_ui_state`, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater` | 20 |

<sub>All 83 tools (`12 + 25 + 16 + 10 + 20 = 83`, defined in `native/mcp/src/mcp_schemas.cpp`) are exercised and asserted via `called=83/83 missing=none` in every `pnpm test:mcp` and `pnpm test:mcp:full` run.</sub>

</details>

---

## 🏗️ Architecture

```mermaid
flowchart LR
    Agent["AI Agent (Claude / Codex / Cursor / Antigravity)"] <-->|"Streamable HTTP /mcp or --mcp stdio"| MCP["83-Tool MCP Control Plane + ?draft= Sandbox"]
    MCP <-->|"Node-API v8 (directcut_core.node)"| Desktop["Electron 35 + React 19 UI (WebGL2 Dual-PBO + SharedFrameRing)"]
    MCP --> Core["C++20 Core Engine (.room / .dcut / Undo / Keyframes / Script Edit)"]
    Core --> GPU["wgpu-native WGSL GPU (Staging Ring + 24-Slot Tex Cache)"]
    Core --> Media["FFmpeg 9.1 LGPL v3.0 (D3D11VA / NVENC / ProRes / libavfilter / libass)"]
    Core --> Audio["miniaudio Master Clock (WASAPI / BS.1770-4 / MMSE-LSA)"]
    Core --> AI["Dynamic ONNX & sherpa-onnx C-API (SenseVoice / Silero-VAD / MODNet / YuNet / CLIP)"]
```

---

<a id="verified-v130-benchmarks--quality-gates"></a>

## 📊 Verified `v1.3.0` Benchmarks & Quality Gates

Measured on Windows 11 x64 (`NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / NVENC]`):

| # | Gate / Benchmark | Command | Verified Result | Status |
|---:|---|---|---|---|
| 1 | **4K 3-Layer GPU Compositing** | `pnpm bench` | **`4.23 ms / 236.52 fps`** (`p50 = 4.13 ms`, 24-slot static tex cache, `2.20×` over ring baseline) | **PASS** |
| 2 | **1080p SPSC Pipeline Export** | `pnpm bench` | Static fast-path: **`319.56 fps`** (`469.39 ms` / 150f); Dynamic + 32³ LUT: **`108.16 fps`** (`h264_nvenc`) | **PASS** |
| 3 | **Offline `sherpa-onnx` ASR Sync** | `pnpm selftest` | `SenseVoice-Small INT8` + `Silero-VAD v5`: **`145 ms` / `11.26s` audio (`RTF 0.013`, `78×` RT)**, onset error `-4..+8 ms` | **PASS** |
| 4 | **C++20 Headless Self-Test** | `pnpm selftest` | **280 / 280 passed, 0 failed** (incl. `ASR_V1_2.*`, `sherpa-onnx`, Hex markers, OS GUI MCP, `TEXT_ANIM.*`, `PORTRAIT_MATTE.*`, `DUAL_REVIEW.*`) | **PASS** |
| 5 | **Color Card & HDR10 Matrix** | `pnpm format-check` | Film print 32³ LUT `MAE = 0.3093`, `max_abs_err = 1/255`; H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ | **PASS** |
| 6 | **Desktop Unit & Typecheck** | `pnpm test:unit && pnpm typecheck && pnpm build` | **60 / 60 passed, 0 failed** (incl. 6 TS property-test suites) · **0 TS errors** · Initial JS `-23.3%` | **PASS** |
| 7 | **Live HTTP MCP E2E (83/83)** | `pnpm test:mcp` / `pnpm test:mcp:full` | **88 / 88 passed** (`27.89s`, **`called=83/83 missing=none`**) + 19/19 red-team parity checks (`0` schema gaps) | **PASS** |
| 8 | **CDP Click-Level Desktop UI** | `pnpm test:ui` | **14 / 14 passed** (`17.73s`); 5-tab Visual Gallery (`text_anim=12`), 11 AI models (`SenseVoice`/`MODNet`), & **0 errors** | **PASS** |
| 9 | **Cold Start & Packaging** | `pnpm release:dry-run` / `pnpm dist:win` | **`DRY-RUN OK (v1.3.0)`** · Main-thread init **`-98%`** (`609→11.9 ms`) · Setup (`162.21 MiB`) + Portable (`146.54 MiB`) | **PASS** |

---

<details>
<summary><b>🛠️ Build from Source & Package (Windows 10/11)</b></summary>

### Prerequisites
- Windows 10/11 x64 with Visual Studio 2022+ (MSVC C++20) & CMake 3.24+
- Node.js 22+ & `pnpm` 10+

```powershell
# 1. Fetch native dependencies (wgpu-native, FFmpeg 9.1 LGPL, miniaudio, nlohmann/json)
pwsh -File scripts/fetch-deps.ps1

# 2. Install JS dependencies & build native CLI + Node-API addon (serial build)
pnpm install
pnpm build:native
pnpm build:addon

# 3. Verify all dual-track gates
pnpm selftest
pnpm format-check
pnpm bench
pnpm test:unit && pnpm typecheck && pnpm build
pnpm release:dry-run
pnpm test:mcp:full
pnpm test:ui

# 4. Launch desktop app or build Windows NSIS + Portable installers into ./dist/
.\start-directcut.bat
# or:
pnpm dev
# or package installers:
npx --yes electron-builder --config electron-builder.yml --projectDir apps/desktop --win nsis portable --x64 --publish never "--c.electronDist=node_modules/electron/dist"
```

</details>

---

## ❓ FAQ

<details>
<summary><b>1. Are my `.room` projects 100% compatible back and forth?</b></summary>
Yes. DirectCut reads and writes standard `.room` files without breaking older projects. All `v1.3.0` fields (WGSL FX stacks, Bezier keyframes, FlexCrop, multicam groups, `textAnimation`, `portraitMatte`, `maxCharsPerLine`, Hex marker tints) are stored sparsely and omitted when unused—tested with dedicated `.room` & `.dcut` roundtrip assertions in both C++ `--selftest` and Node property tests.
</details>

<details>
<summary><b>2. Does DirectCut upload my videos or require a cloud API key to edit?</b></summary>
No. Playback, GPU shaders, waveforms, Silero-VAD, Whisper/ONNX inference, loudness normalization, and NVENC/ProRes export all execute locally on your machine. You only connect the AI coding/assistant client you already use (Claude Code, Codex, Cursor, etc.) via loopback MCP, or run offline deterministic fast-paths without any external model.
</details>

<details>
<summary><b>3. What happens if an AI agent makes a destructive edit on my timeline?</b></summary>
DirectCut supports isolated `?draft=` MCP sessions (with live Ghost Clip previews and a confirmation banner inside the viewer), atomic `batch_edit` rollback on validation failure, named & milestone project snapshots (`manage_versions`), and a 200-step undo/redo history stack.
</details>

<details>
<summary><b>4. Why does Windows show a SmartScreen warning on the `v1.3.0` installer?</b></summary>
DirectCut `v1.3.0` Windows installers are built cleanly in `--unsigned` mode without an Authenticode EV certificate. Every release ships with `SHA256SUMS.txt`, `latest.yml`, and `appcast.xml` so you can verify exact binary checksums before launching.
</details>

<details>
<summary><b>5. How are DirectCut, FFmpeg, and local AI models licensed?</b></summary>
DirectCut is dual-licensed under **GNU GPL v3.0 or later** ([LICENSE](LICENSE)) and an optional **Commercial License** ([COMMERCIAL_LICENSE.md](COMMERCIAL_LICENSE.md) · [CLA.md](CLA.md) · [TRADEMARKS.md](TRADEMARKS.md)). Creator-exported videos and external AI agents connected over out-of-process MCP HTTP/stdio are **never** subject to GPL copyleft. FFmpeg 9.1 is dynamically linked using pure **GNU LGPL v3.0** shared libraries (`avcodec-63.dll`, `avformat-63.dll`, etc., with no `--enable-gpl`, `libx264`, or `libx265` bundled) placed outside `app.asar` under `resources/native/`. Optional AI weights are downloaded on demand by the user and governed by their own upstream licenses ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
</details>

---

## 📄 License, Documentation & Credits

- **License & Governance**: **GPL-3.0-or-later OR Commercial** — see [LICENSE](LICENSE), [COMMERCIAL_LICENSE.md](COMMERCIAL_LICENSE.md), [CLA.md](CLA.md), [TRADEMARKS.md](TRADEMARKS.md), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and [CONTRIBUTING.md](CONTRIBUTING.md). FFmpeg 9.1 shared libraries are dynamically linked outside `app.asar` under GNU LGPL v3.0.
- **Documentation (English · 简体中文 · 日本語 · 한국어)**: Browse all categorized engineering reports, architecture specs, and formal verification notes in [docs/i18n/en/INDEX.md](docs/i18n/en/INDEX.md) (see **[AI Agent Guide (83 MCP Tools & Field-Tested Gotchas)](docs/AI_AGENT_GUIDE.md)**, **[Official `directcut-editor` Agent Skill](skills/directcut-editor/SKILL.md)**, [83-Tool External AI Agent Integration & Pitfall Guide](docs/i18n/en/guides/04-mcp-83-tools-agent-guide.md), **[Portrait Matting & Text-Behind Case Guide](docs/i18n/en/guides/05-portrait-matte-text-behind-guide.md)**, **[Dual-Review Visual QA Guide](docs/i18n/en/guides/06-dual-review-visual-qa-guide.md)**, **[Dual-Review QA Benchmark](docs/i18n/en/reports/07-dual-review-qa-verification-report.md)**, **[Portrait Matting Real-World Benchmark](docs/i18n/en/reports/06-portrait-matte-benchmark-report.md)**, [Summary Report](docs/i18n/en/reports/01-four-phase-engineering-summary.md), [12 Pro Text Animations Architecture](docs/i18n/en/reports/02-12-pro-text-animations-architecture.md), [12-Animation E2E & 1080p60 Report](docs/i18n/en/reports/05-12-pro-text-animations-verification.md), [Formal Invariants & Property Tests](docs/i18n/en/reports/03-formal-invariants-and-property-tests.md), and [Hot-Path Benchmarks](docs/i18n/en/reports/04-hotpath-performance-benchmarks.md)).
- **Inspiration**: Built with gratitude toward [robbietilton/Editroom](https://github.com/robbietilton/Editroom) (MIT) for pioneering the `.room` open editing paradigm.

<div align="center">

<br />

**If DirectCut saves you hours of editing or unlocks local AI video workflows, consider giving the repo a ⭐ Star!**

[![Download v1.3.0](https://img.shields.io/badge/Get%20DirectCut%20v1.3.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v1.3.0)
[![简体中文首页](https://img.shields.io/badge/阅读-简体中文说明-10b981?style=for-the-badge)](README.zh-CN.md)
[![日本語 README](https://img.shields.io/badge/読む-日本語版%20README-8b5cf6?style=for-the-badge)](README.ja.md)
[![한국어 README](https://img.shields.io/badge/읽기-한국어%20README-ec4899?style=for-the-badge)](README.ko.md)

</div>
