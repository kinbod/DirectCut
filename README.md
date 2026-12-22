<div align="center">

<img src="apps/desktop/build/icon.png" alt="DirectCut Logo" width="108" />

# DirectCut

**Open-source, local-first AI video production, dedicated songwriting & music studio, and 4K60 NLE unified desktop app — 7-stage workflow (`Ctrl+1–7`) with a new Extras Casting Studio (`#147` · 28 presets, 16MP `2×6`/`1×6+1×6` lifelike sheets, `M4` guard & lossless feathered single-cell patching), Beat-Onset Drum-Lock Cut (`#27 beat_onset_cut`) & Industrial Delivery Pack (`#148` · blind review gate, vertical Chinese plaque, dual clean/signed export & 3-ratio covers), Dedicated Music Production Studio (Option B centered serif songbook canvas, AI songwriting/rhyme polish, 8 classic chord progressions with Web Audio audition, spinning vinyl waveform player & 560px slide-over 6-stem M/S mixer / ABC soft-synth / Qwen3+VAD karaoke & MV drawer), record-grade MV engine (`#142–145`) with Vocal VAD Onset Snap + `Qwen3-ForcedAligner 0.6B`, OFL Source Han SC 4-genre typography & built-in font manager (`#146`), 5D Forensic Visual QA & YuNet lip-sync audit, local Voice & Voiceprint Studio (VoxCPM2 48kHz / IndexTTS 2.5), Lifelike Optical WGSL pack & 9 curated cases + 5 built-in extras sample sheets, 2D top-down blocking, Overnight Batch Hunt, Website Sizzle (`#141`), in-place timeline generative editing (`#140`), Multi-Agent Crew with single-GPU serial mutex, next-gen Canvas `v2.5`, 148-tool unified MCP (`:47920` · `?compact=1` -55% tokens), dual-track providers, Series Bible, 26 templates + Agent-Remix, external Tela `v0.5.26` full suite, native C++20 & WebGPU at 4K 145+ FPS (338+ FPS cached), and single-file `.dcut` v2 container.**

[![Release v2.9.0](https://img.shields.io/badge/Version-v2.9.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![Windows x64](https://img.shields.io/badge/Download-Windows%20x64-0078d6?style=for-the-badge&logo=windows)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![MCP Tools 148/148](https://img.shields.io/badge/MCP%20Tools-148%2F148%20(5%20Groups)-10b981?style=for-the-badge)](#mcp-135-en)
[![7-Stage Unified App](https://img.shields.io/badge/Workflow-7--Stage%20Video%20%2B%20Music%20%2B%20NLE-f59e0b?style=for-the-badge)](#why-en)
[![4K GPU 145 FPS](https://img.shields.io/badge/4K%20GPU-145.4%20FPS%20%7C%20338.4%20Cached-8b5cf6?style=for-the-badge)](#benchmarks-en)
[![License GPLv3 OR Commercial](https://img.shields.io/badge/License-GPLv3%20%2F%20Commercial-3b82f6?style=for-the-badge)](LICENSE)

[![Cross-Platform CI](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml/badge.svg)](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml)

[Download v2.9.0](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) ·
[Enable Local AI Production (Tela)](#tela-ai-production-en) ·
[Live Demo](#demo-en) ·
[30s Agent Setup (135 MCP)](#quickstart-en) ·
[Capabilities](#capabilities-en) ·
[v2.0.0 Benchmarks](#benchmarks-en) ·
[FAQ](#faq-en) ·
[简体中文](README.zh-CN.md) ·
[日本語](README.ja.md) ·
[한국어](README.ko.md)

<br />

<img src="docs/assets/hero-workspace.jpg" alt="DirectCut v2.0.0 Unified 6-Stage AI Production & 4K60 NLE Desktop Studio — Real-time WebGPU preview, persistent resource dock, inspector, magnetic multi-timeline, and 135-tool MCP control" width="100%" />

<sub><em>DirectCut v2.0.0 unifies AI pre-production (DirectStudio) and 4K60 non-linear editing into a single C++20 + WebGPU + Electron 35 application with 6 stages, unified `:47920` MCP (135 tools / 5 groups / 9 resources), and zero-overhead Edit-Only mode.</em></sub>

</div>

---

<a id="why-en"></a>

## ✨ Why DirectCut `v2.0.0`?

AI filmmaking breaks when character cards, infinite canvas DAGs, generative video/image synthesis, lip-sync, upscaling, and frame-exact timeline editing live in disconnected scripts or cloud subscriptions. **DirectCut `v2.0.0`** merges **DirectStudio** and **DirectCut** into **one open-source, local-first desktop application** powered by **C++20 + `wgpu-native` + FFmpeg 9.1 LGPL + DirectML ONNX**—with optional external **Tela** AI engine management:

- 🎬 **Unified 6-Stage Studio (`Ctrl+1–6`) + Next-Gen Canvas `v2.5` + Edit-Only Mode**: Move seamlessly inside one window from **① Start** (18 AI Templates / Case Library / 4-step Drama Adapt) → **② Assets** (3-Card Reference & Media / Image Gen & Inpaint / 2D·3D Upscale) → **③ Compose** (**Canvas `v2.5` surpassing OpenTV**, Software 3D Previz & Sculta `.glb`, Interactive Branching Story) → **④ Produce** (Storyboard Studio, Multi-Take `A/B` Frame-Locked Compare, 6 new video engines & long-video sliding windows) → **⑤ Edit** (4K60 NLE, in-process `studio_shots_to_timeline`, **New Version** badges with trim-preserving replace & jump back to Produce) → **⑥ Deliver** (Dual-Column Export, Localization, Share & Templates, Version History, Joint Health Check). Pure editors can enable **Edit-Only Mode** with **0 Tela probes**.
- 🤖 **Unified 135-Tool SSOT MCP (`:47920` · `?compact=1` -54.0% · 5 Groups · 9 Resources · 14 Aliases)**: Single Streamable HTTP (`http://127.0.0.1:47920/mcp`) and headless stdio (`directcut-cli --mcp`) plane with dynamic group filtering (`edit` 61 / `studio` 34 / `media` 12 / `export` 7 / `system` 21), **`?compact=1`** schema slimming (`157.4 KB → 72.4 KB`), unified `Ctrl+K` Command Palette + `>` Magic AI director, `?draft=` sandboxes, atomic cross-engine undo rollback, and mandatory `called=135/135 missing=none` E2E coverage.
- ⚡ **4K 145+ FPS WebGPU, Lock-Free 60Hz Playback, DirectML AI & Declarative FX Packs**: Resident GPU texture caching (**`338.39 fps`** 4K 3-layer), decoupled MCP locks + `ETag/304` async caching & RAF/Memo canvas optimizations, SPSC NVENC/AV1/ProRes/10-bit HLG·PQ HDR export (**`348.90 fps`** static fast-path), **DirectML GPU ONNX** (SlimSAM-77 tracked matting `20.74×`, Spleeter 2-stem separation `3.39×`, Kokoro 82M TTS, Chatterbox/Pocket voice cloning, SenseVoice ASR, Silero-VAD, MODNet portrait matte & text-behind-person), plus 12 hot-loadable declarative WGSL FX & dual-texture transition packs.
- 🔄 **Unified Single-File `.dcut` v2 Container + Lossless `.room` / `.dstudio` Compatibility**: `.dcut` v2 bundles both editing `project` and AI production `studio` inside one file while roundtripping standard `.room` ([robbietilton/Editroom](https://github.com/robbietilton/Editroom)) and legacy `.dstudio`/`.dstudio.zip` projects (automatically stripping legacy drive paths on save).

| Dimension | Cloud AI Video SaaS | Traditional Desktop NLE | **DirectCut `v2.0.0`** |
|---|---|---|---|
| **Workflow Scope** | Fragmented clips, weak timeline | Editing only, no native AI production | **Single App: 6-Stage AI Production + 4K60 NLE** |
| **Cost & Privacy** | Monthly fee · uploads raw footage | Perpetual or subscription · local | **GPLv3 Open Source · 100% Local · Zero Forced Weights** |
| **AI Control Depth** | Black-box prompts | None or closed scripts | **135 / 135 SSOT MCP (5 Groups + 9 Resources) + `?draft=`** |
| **Preview & Render** | Cloud queue wait | Fast GPU, closed SDKs | **C++20 + WebGPU (`145.4 fps` 4K LUT · `338.4 fps` cached) + NVENC/AV1** |
| **Project Portability** | Proprietary lock-in | Proprietary binaries | **Lossless `.room` + `.dcut` + `.dstudio` + FCPXML 1.10** |

---

<a id="tela-ai-production-en"></a>

## 🧠 Enable Local AI Production (External Tela Engine & Model Manager)

DirectCut `v2.0.0` separates **editing** from **heavy generative AI inference** by design:

- **Zero Bundled Tela Binary or Model Weights**: DirectCut installers and portable executables **do NOT bundle `tela.exe` (`BUSL-1.1`) or any generative model weights**. Out of the box, pure video editing, color grading, DirectWrite titles, audio mastering, and hardware export work immediately with zero extra setup—and **Edit-Only Mode** hides AI stages with **0 Tela probes** at startup.
- **Settings › AI Engine (Tela) — 3 Dedicated Tabs & First-Run 4-Step Wizard**:
  1. **Tela Version Tab**: Fetch GitHub `sfumato-ai/tela` Releases, install the recommended stable release (catalog updated to **`v0.5.25`**, compatible with **`v0.5.24`**; `cu128` / `cu134` + optional `tela_w4a4` DLL) with `SHA256SUMS.txt` verification, switch/rollback across multiple versions (`v0.5.25` ↔ `v0.5.24` ↔ `v0.5.23`), or **adopt an existing local `tela.exe`** without copying files.
  2. **Model Library Tab (`v0.5.25` · +8 New Packs)**: Choose one-click recommended profiles—**Minimal (~47 GB)**, **Standard (Recommended, ~128 GB)**, or **Full (~204 GB)**—covering MiniMax H3 FL2VA/Ref2VA, FastH3 OmniRef, `pi-H3 1.5`, Viggle-Remake, **MiniMax H3-Image `4K`/`16MP` & Ostris 2D VAE**, **Ideogram 4.6 dev native Inpainting**, **6 new video & distilled engines (`anyflow2_ref2va`, `anyflow2_t2va`, `pika_h3_flex`, `lightx2v_turbo`, `singularity_v1_3`, `codec_opsd_ref2va`)**, **`TaoMate-RefVSR` 2× latent video upscaling**, RelayVSR 2×/4×, SeedVR2 3B/7B/7B-Sharp, and TAEH3 (~10 MB), plus **1,433-frame long-video sliding windows & `--step-cache`**. On **Blackwell (`sm_120`) GPUs**, DirectCut recommends compact **NVFP4** variants (INT8 / INT4 otherwise). **`minimax_h3_latent_upscaler_3d_conv_v1_bf16`** and custom LoRAs support **local file import** or custom URL registration.
  3. **Downloads & Storage Tab**: Pick primary writable + read-only extra model directories (`TELA_MODELS` / `COMFYUI_MODELS`), **adopt existing Tela or ComfyUI model folders** (zero re-download, background SHA-256 verification), switch seamlessly at any time between **Official GitHub / Hugging Face** and **mirror / custom endpoints**, configure HTTP proxy / HF Token / concurrency / speed limit, with **HTTP Range resume**, **disk-space preflight checks**, **LFS SHA-256 verification**, and unified **StatusBar Task Center** progress/cancel controls.
- **First-Run 4-Step Wizard**: Entering an AI stage without Tela opens a centered 4-step wizard (*1. Tela Engine → 2. Storage Path → 3. Model Profile → 4. License Review & Start*) that downloads in the background while you keep editing.
- **MCP Safety Gate (`manage_engine`)**: AI agents can inspect engine/capability status or request downloads via `manage_engine`, but downloads exceeding **5 GB** (configurable) or requiring unaccepted upstream licenses (`BUSL-1.1` / model cards) always pause with `PENDING_USER_CONFIRMATION` and prompt explicit human approval in the desktop UI. When Tela is unconfigured, Tela-dependent MCP tools cleanly return `ENGINE_NOT_CONFIGURED`.

<br />

<div align="center">

<img src="docs/assets/tela-v0525-engine-center.jpg" alt="DirectCut v2.0.0 Tela v0.5.25 Model Library & Pre-Run Canvas Review Modal" width="100%" />

<sub><em>Left: Settings › AI Engine (Tela) Model Library (Catalog 2026.12.19.2 · 3 one-click profiles & AI readiness matrix with sanitized paths). Right: Canvas <code>CanvasRunReviewModal</code> pre-run gate (<code>Run / Reuse / Blocked</code> summary, one-click auto-fix, and branch scope).</em></sub>

</div>

---

<a id="demo-en"></a>

## 🎬 Live AI Editing Demo

Watch an external AI agent connect to DirectCut over **Streamable HTTP MCP (`:47920/mcp`)**, animate Ghost Clips onto the multi-track timeline, configure transitions and circular PiP inside a `?draft=` sandbox, and apply **96 edits** in real time:

<div align="center">

<img src="docs/assets/demo-mcp-live.gif" alt="Live AI MCP Editing in DirectCut — Multi-agent animated Ghost Clips, transitions, PiP layout, and draft confirmation" width="96%" />

</div>

**What you can ask your AI agent to do out of the box:**

> *"Create a 4-shot 9:16 short drama in Produce, render Draft takes via Tela, push winning takes onto V1/A1 with `studio_shots_to_timeline`, trim beats in Edit, and export `-14 LUFS` 1080p NVENC MP4."*

> *"Reframe the sequence to 9:16 vertical, turn on `18×32` face-avoidance safe zones, apply viral captions with DirectWrite typography, and inspect a 36-frame contact sheet before final export."*

> *"Separate vocals with DirectML Spleeter, apply interactive SlimSAM object matting with cross-frame tracking, add a declarative CRT WGSL FX package, and run `verify_export_qa`."*

---

<a id="quickstart-en"></a>

## 🚀 Quick Start: Download & Connect Your AI (135 MCP Tools)

### 1. Download DirectCut `v2.9.0` (Windows x64)

No Python environment, manual FFmpeg install, or compiler needed—FFmpeg 9.1 (GNU LGPL v3.0 shared libraries), `wgpu_native.dll`, declarative WGSL FX/transition packages, `tela-catalog.json`, 30 offline CC0 audio assets, and `directcut-cli.exe` are bundled out of the box (**zero Tela binary or model weights bundled**).

| Package | Best For | Download |
|---|---|---|
| **Windows x64 Installer (NSIS Setup)** | Everyday desktop use, Start Menu shortcut & `.room`/`.dcut`/`.dstudio` associations | [**`DirectCut-2.9.0-win-x64-setup.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) (`181.73 MiB`) |
| **Windows x64 Portable** | Zero-install single executable for USB drives or workstations | [**`DirectCut-2.9.0-win-x64-portable.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) (`165.03 MiB`) |
| **Checksums & Update Metadata** | Verifying download integrity (`SHA256SUMS.txt`, `latest.yml`, `appcast.xml`) | [**View Release Assets**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) |

> **Note on unsigned Windows builds:** DirectCut `v2.0.0` Windows installers are built in `--unsigned` mode. Verify the SHA-256 hash against `SHA256SUMS.txt`, then click **More info → Run anyway** if SmartScreen prompts. macOS and Linux CI workflows live in [ci-cross-platform.yml](.github/workflows/ci-cross-platform.yml).

### 2. Connect Your AI Agent in 30 Seconds (`:47920` Unified Endpoint)

DirectCut `v2.0.0` consolidates both editing and AI production onto **one loopback port (`:47920`, retiring legacy `:47921`)** with DNS-rebinding (`403`) defense. Run `pnpm setup:mcp` or use the in-app **BYOA / MCP Setup** modal to configure **Claude Code, Codex CLI, Claude Desktop, Cursor, Antigravity, Windsurf, DeepSeek DSH, WorkBuddy, OpenCode, Gemini CLI, Kimi Code, or Qwen** (legacy `directstudio:47921` configs are auto-detected and migrated).

**Option A — Streamable HTTP MCP (Full 135 Tools or Group-Filtered)**

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp?groups=all"
    }
  }
}
```

<sub>Tip: Omit `?groups=all` to expose the lean default 101-tool NLE set (`edit,media,export,system`). Add **`&compact=1`** (e.g., `/mcp?groups=all&compact=1`) to shrink `tools/list` JSON from `157.4 KB` to `72.4 KB` (**-54.0%** tokens). `tools/call` always accepts all 135 canonical tools plus 14 v2.x aliases.</sub>

**Option B — Headless Stdio Bridge (`directcut-cli --mcp`)**

```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--groups=all", "--from", "cursor"]
    }
  }
}
```

---

<a id="capabilities-en"></a>

## 🎨 Capabilities & Visual Showcase

<div align="center">

<img src="docs/assets/music-studio-v28-showcase.jpg" alt="DirectCut v2.8.0 Dedicated Music Production Studio — Centered serif songbook canvas, floating composer & chord popover, spinning vinyl player, and 560px slide-over 6-stem mixer / ABC synth / MV drawer" width="100%" />

<sub><em><strong>NEW in <code>v2.8.0</code> · Dedicated Music Production Studio (<code>Ctrl+7</code> · Zero Tela Gate):</strong> Top: Centered Source Han Serif songbook canvas with inline AI lyric polish, rhyme cues, collapsible songbook drafts, floating glass generate dock &amp; sculptural spinning vinyl waveform player · Bottom-left: Upward composer popover (AI one-line full song, 8 style presets, 8 classic chord progressions with Web Audio audition, 5-tier local engines) · Bottom-right: 560px frosted slide-over post drawer (6-stem M/S mixer, ABC soft-synth preview, Qwen3+VAD karaoke alignment &amp; 6-step MV pipeline).</em></sub>

<br /><br />

<img src="docs/assets/canvas-v25-showcase.jpg" alt="DirectCut v2.0.0 Streaming Canvas v2.5 — Multi-page tabs, aspect-adaptive video cards, Take carousel, A/B branches, semantic glowing edges, and floating NodeParamDock" width="100%" />

<sub><em><strong>Next-Gen Streaming Canvas <code>v2.5</code> (③ Compose):</strong> Zero-bloat RAF 60Hz pan/zoom, multi-page tabs (<code>CanvasPagesBar</code>), aspect-adaptive <code>16:9</code>/<code>9:16</code> media cards, inline <code>&lt; 2/2 &gt;</code> Take carousel &amp; frame-grab-to-<code>i2va</code> continuation, <code>A/B</code> branches, semantic glowing edges, floating <code>NodeParamDock</code> (<code>@</code> mention chips + <code>×</code> remove + <code>+ Style</code> 9 cinema presets), atomic <code>Undo/Redo</code>, and <code>Auto / Mouse / Pad</code> input modes.</em></sub>

<br /><br />

<img src="docs/assets/six-stage-studio-grid.jpg" alt="DirectCut v2.0.0 6-Stage Unified Workbench — Start 18 AI Templates, Produce Storyboard & Multi-Take, Edit Lineage New Version Badge, Deliver Dual-Column Master Export" width="100%" />

<sub><em><strong>6-Stage End-to-End Studio (<code>Ctrl+1–6</code>):</strong> Top-left ① Start (18 AI templates + case library + drama adapt) · Top-right ④ Produce (3-card refs + H3 CFG=1.0 lint + multi-take <code>A/B</code> frame-locked compare) · Bottom-left ⑤ Edit (in-process <code>studio_shots_to_timeline</code> + orange <strong>New Version</strong> badge preserving trim In/Out + dual-color captions) · Bottom-right ⑥ Deliver (dual-column export + localization + green preflight checklist).</em></sub>

<br /><br />

<img src="docs/assets/features-showcase.jpg" alt="DirectCut Features — Multi-agent Ghost Clips, Live GPU Visual Gallery, Multi-layer PiP & Captions, 9:16 Auto-Reframe" width="100%" />

<sub><em>Clockwise from top-left: Multi-agent Ghost Clips timeline orchestration · Embedded GPU Visual Gallery · 9:16 Auto-Reframe &amp; Safe Zones · Multi-layer PiP &amp; dynamic overlay.</em></sub>

<br /><br />

<img src="docs/assets/directml-fx-transitions-grid.jpg" alt="DirectCut DirectML SlimSAM Matting, Declarative WGSL FX & Dual-Texture Transition Packs, Vector Gradient Shapes & DirectWrite 15-Language Typography" width="100%" />

<sub><em>Top-left: DirectML SlimSAM-77 interactive matting + declarative CRT WGSL FX pack · Top-right: ZNCC cross-frame tracking + 4 dual-texture transition packs &amp; handle guard · Bottom-left: Gradient-stroked stars &amp; arrows · Bottom-right: DirectWrite color emoji &amp; RTL Arabic/Hindi/Thai/CJK 15-language typography.</em></sub>

<br /><br />

<img src="docs/assets/text-animations-12-grid.jpg" alt="DirectCut 12 Pro Text Animations — Mask Reveal, Blur Reveal, Tracking Expand, Bounce Drop, Rapid Zoom, Highlight Underline, Char Stagger, Wave Motion, Outline Fill, Cross Slide, Slice Split, Width Morph" width="100%" />

<sub><em>Native C++20 1080p60 render of all 12 built-in pro text animations across 4 categories (Entrance, Impact, Stylish, Transition).</em></sub>

<br /><br />

<img src="docs/assets/portrait-matte-showcase.jpg" alt="DirectCut AI Portrait Matte & Text Behind Person Showcase" width="100%" />

<sub><em>Green-screen-free 2K real-world test: one-click <code>text_behind</code> sandwiching, <code>cutout</code> background swap via on-demand MODNet ONNX, and zero-dependency C++20 guided-filter fallback comparison.</em></sub>

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🎬 6-Stage AI Production & Canvas `v2.5` (Start · Assets · Compose · Produce)
- **3-Card Assets, Inpaint & 2D/3D Upscaling**: Character/Prop/Scene cards with RefMod baking; MiniMax H3-Image `4K`/`16MP` & Ostris 2D VAE; Ideogram 4.6 dev native Inpainting; isolated **`TaoMate-RefVSR` 2× latent upscale**, RelayVSR 2×/4× & SeedVR2 3B/7B/7B-Sharp
- **Streaming Canvas `v2.5`**: Bidirectional DAG (disconnect unbinds slots + cascading `stale` propagation), `QuickConnectMenu`, floating `NodeParamDock` + engine compatibility & 9 clean cinema presets, `@` auto-edges & atomic backspace, card `< Take m/n >` carousel + **video frame-grab to `i2va` continuation**, `CanvasRunReviewModal` auto-fix, A/B branching & 3D camera fanout, atomic `Undo/Redo`, `CanvasPagesBar`, and `Auto/Mouse/Pad` gesture modes
- **Full Video Engines & Live Lineage to Edit**: T2VA / I2VA·FL2VA / Ref2VA / Motion2VA, `pi-H3 1.5`, Viggle-Remake NVFP4, 6 new `v0.5.25` video engines, **1,433-frame sliding-window long video** & `--step-cache`; `studio_shots_to_timeline`, **Generated Takes** dock tab, **New Version** badges (preserving In/Out), and one-click jump back to Produce

</td>
<td width="50%" valign="top">

### 🎞️ 4K60 NLE, Declarative WGSL Packages & DirectWrite Typography
- **Frame-Exact Magnetic Multi-Timeline**: Strict frame-grid quantization, magnetic ripple & linked overlays/captions, `merge_clips`, multi-timeline sequences (`manage_timelines`), 8 GPU blend modes, H/V flip, 6-shape boolean SDF masks, ChromaKey V2, multi-point speed curves, LK+RANSAC stabilization, and 960p All-Intra proxies
- **112+ Real-Time WGSL Catalog & 12 Hot-Loadable Packages**: 44 post FX, 32 GPU transitions (incl. independent `Transition` clips), 36 film looks, 28 clip motions, plus open declarative `effect.toml + effect.wgsl` FX & dual-texture transition packages (12 packages / 28 fixtures)
- **DirectWrite Color Emoji, 15 Languages & 12 Pro Text Animations**: RTL BiDi, rounded `TextBackground` pills, 19 viral caption templates, 9-property cubic Bezier `de Casteljau` keyframes, FlexCrop / 8 layouts, Auto-Reframe, `18×32` face-avoidance, NCC tracking, and 3-stage multicam sync

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧠 DirectML Neural AI, Script/Transcript Edit & Dual-Review QA
- **DirectML GPU ONNX Runtime**: Hardware-accelerated **SlimSAM-77** interactive point matting with 2-level ZNCC cross-frame tracking, **Spleeter 2-stems FP16** vocal/BGM separation, **Kokoro 82M** neural TTS, **Chatterbox Turbo / Pocket** zero-shot voice cloning, **`sherpa-onnx` SenseVoice** ASR, **Silero-VAD**, and **MODNet** portrait matte / text-behind-person
- **Declarative `timeline.md` & Word-Level Transcript Edit**: Content-hashed Markdown structural cuts (`script_edit`) and filler/silence removal (`transcript_edit`) synced across V/A tracks
- **Dual-Review QA & Unified Health Check**: `verify_export_qa` (`>4.2s` stale shots, overexposure, subtitle Y-jumps, black/frozen frames + `repair_patches`), `view_contact_sheet` (`review_36`/`review_108`), and unified DC 7-dim + Studio 5-dim **Project Health Check**

</td>
<td width="50%" valign="top">

### 🔊 Broadcast Audio, Embedded Delivery & Security Guardrails
- **Embedded Delivery Stage (`Ctrl+6`)**: Dual-column export (NVENC H.264/HEVC, **AV1 8/10-bit**, 10-bit **HLG/PQ HDR**, Apple **ProRes 422 HQ/4444**, 24-bit WAV, FCPXML 1.10, `.room`/`.dcut`), multi-language localization (dubbing + `.srt` bundles), share/template manager, and embedded Version History
- **`miniaudio` Master Clock & 30 CC0 Audio Assets**: WASAPI/CoreAudio/PipeWire lock-free mixer, live voiceover recording, 8 voice effects, **ITU-R BS.1770-4** (`-14 LUFS`, `alimiter <= -1.3 dBTP`), WSOLA pitch-preserving speed, and 3-in-1 video scopes
- **Safety First**: Isolated `?draft=` sandbox, atomic `batch_edit` rollback across both engines, 200-step undo, HTTP `403` DNS Rebinding & SSRF 3xx defenses, and 12 formally specified invariants with deterministic property tests

</td>
</tr>
</table>

<a id="mcp-135-en"></a>

<details>
<summary><b>🧰 Complete List of All 135 Unified MCP Tools (5 Groups · 9 Resources · 14 v2.x Aliases)</b></summary>

| Group | Count | Canonical Tools (`schemas/mcp-tools.ssot.json` · `v2.0.0`) |
|---|---:|---|
| **`edit`** | 61 | `get_transcript`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `set_captions`, `split_clip`, `delete_clips`, `set_grade`, `list_looks`, `set_audio`, `set_transition`, `add_track`, `auto_edit`, `set_marker`, `delete_markers`, `set_in_out`, `set_effects`, `set_transform`, `set_title_style`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `get_histogram`, `measure_loudness`, `draft_session`, `remove_silences`, `get_scopes`, `import_export_captions`, `copy_attributes`, `transcribe_media`, `magic_director`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `multicam_edit`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `sound_library`, `merge_clips`, `manage_masks`, `enhance_and_stabilize`, `separate_vocals`, `generate_speech`, `record_voiceover`, `interactive_matte`, `manage_fx_packages` |
| **`studio`** | 34 | `get_studio_state`, `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`, `list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`, `render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`, `get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`, `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`, `studio_shots_to_timeline` |
| **`media`** | 12 | `list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies` |
| **`export`** | 7 | `get_frame`, `export`, `export_status`, `verify_export_qa`, `view_contact_sheet`, `manage_localization`, `list_recent_projects` |
| **`system`** | 21 | `get_project`, `set_sequence`, `playback`, `history`, `save_project`, `new_project`, `open_project`, `set_ui_state`, `get_workspace_state`, `batch_edit`, `project_health_check`, `case_library`, `model_manager`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`, `manage_versions`, `manage_timelines`, `manage_tela_workers`, `manage_engine` |

- **9 MCP Resources** (`directcut://` canonical + 7 `directstudio://` read-only compatibility URIs): `directcut://skills/director`, `directcut://skills/short-drama`, `directcut://skills/motion2va`, `directcut://skills/upscaler`, `directcut://skills/drama-byoa`, `directcut://skills/editor`, `directcut://project/current/state`, `directcut://project/current/canvas`, `directcut://tools/groups`.
- **14 v2.x Compatibility Aliases** (retained through `v2.x` with `_deprecation` hints, scheduled for removal in `v3.0.0`): `batch_studio_ops→batch_edit`, `set_studio_ui→set_ui_state`, `new_studio_project→new_project`, `open_studio_project→open_project`, `open_in_directcut→open_project`, `save_studio_project→save_project`, `export_rough_cut→export`, `export_to_directcut→export`, `verify_media_qa→verify_export_qa`, `get_shot_contact_sheet→view_contact_sheet`, `inspect_asset_frame→look_at_media`, `manage_subtitles→import_export_captions`, `synthesize_voiceover→generate_speech`, `get_hardware_and_tela_status→manage_engine`.

</details>

---

## 🏗️ Unified Single-Process Architecture

```mermaid
flowchart LR
    Agent["AI Agents (Claude / Codex / Cursor / Antigravity / BYOA)"] <-->|"Streamable HTTP :47920/mcp (?groups= & ?compact=1) or --mcp"| MCP["135-Tool SSOT MCP (5 Groups · 9 Resources · 14 Aliases) + ?draft="]
    MCP <-->|"Single Node-API v8 (directcut_core.node)"| Desktop["Electron 35 + React 19 · 6-Stage Shell (Canvas v2.5 · Ctrl+K/>Magic · 4 Themes · 6 Langs)"]
    MCP --> Core["C++20 Core Engine (.dcut v2 Unified / .room / .dstudio · Magnetic · Undo)"]
    MCP -.->|"Lazy-Loaded on AI Stage"| Studio["C++20 Studio Engine (Bidirectional DAG · 3-Card · Stale BFS · Lint · Templates)"]
    Studio -.->|"Isolated External Process (User-Downloaded)"| Tela["Tela v0.5.25+ Engine (H3 / AnyFlow2 / Pika Flex / Ideogram Inpaint / TaoMate-RefVSR)"]
    Core --> GPU["wgpu-native WGSL GPU (8 Blends · 112+ FX · 12 Declarative Packages · DirectWrite)"]
    Core --> Media["FFmpeg 9.1 LGPL v3.0 (D3D11VA / NVENC / AV1 / ProRes / libavfilter / libass)"]
    Core --> Audio["miniaudio Master Clock (WASAPI / BS.1770-4 / 30 CC0 Assets)"]
    Core --> AI["DirectML ONNX & sherpa-onnx (SlimSAM / Spleeter / Kokoro / SenseVoice / MODNet)"]
```

---

<a id="benchmarks-en"></a>

## 📊 Verified `v2.0.0` Benchmarks, Cold-Start & Full-Stack Quality Gates

Measured on Windows 11 x64 (`NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / DirectML / NVENC]`):

| # | Gate / Benchmark | Command | Verified `v2.0.0` Result | Status |
|---:|---|---|---|---|
| 1 | **SSOT Schema Codegen** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **`135/135`** synced (`v2.0.0`, `sha256=4bbab8631945`, `ssot_full_driven=true`, max tool `5,114 B`) | **PASS** |
| 2 | **i18n & TestID Static Gates** | `check-studio-i18n.mjs` & `check-testid-conflicts.mjs` | `41` Studio files: **`0` hardcoded Chinese, `0` functional emojis** · `139` files / `678` static testids: **`0` conflicts** | **PASS** |
| 3 | **C++20 Native Self-Tests** | `pnpm selftest` & `pnpm studio:selftest` | DirectCut **`334/334`** (`SELFTEST OK`) + Studio engine **`52/52`** (incl. `canvas_v2_5`) | **PASS** |
| 4 | **Frontend Unit & Build** | `pnpm test:unit && pnpm typecheck && pnpm build` | **`101/101`** passed (`33 suites`) · **0 TS errors** · Vite bundle `1.70s` | **PASS** |
| 5 | **Stdio MCP Protocol Probe** | `pnpm mcp:check` | **`135 tools, 5 groups, 9 resources, 14 aliases`** (`?compact=1` **`-54.0%`**) | **PASS** |
| 6 | **Live HTTP MCP E2E (135/135)** | `pnpm test:mcp` / `pnpm test:mcp:full` | **`111/111`** passed (`32.02s`, **`called=135/135 missing=none`**, incl. `CANVAS_V2 v2.5`, NVENC/AV1/ProRes/HDR10 & DirectML) | **PASS** |
| 7 | **CDP Click-Level UI E2E** | `pnpm test:ui` | **`38/38`** passed (`UI.01–23` + `M01–15` merge & Canvas `v2.5` suite, `exceptions=0, consoleErrors=0`), 1,536 controls audited | **PASS** |
| 8 | **4K GPU, Lock-Free Playback & Cold-Start** | `pnpm bench` & cold-start harness | 4K LUT **`145.40 fps`**, cached 4K **`338.39 fps`**, 1080p static export **`348.90 fps`**; `ETag/304` async cache & lock-free 60Hz playback; **0 Tela probes** | **PASS** |
| 9 | **Tela `v0.5.24–v0.5.25` Compatibility** | `TelaEngineManager` + real GPU smoke | `v0.5.25` catalog (+8 new packs) + `SHA256SUMS.txt` verified install & `pi-H3 1.5` / `Viggle-Remake` / `tela serve` per-request LoRA smoke | **PASS** |

---

<details>
<summary><b>🛠️ Build from Source & Package (Windows 10/11)</b></summary>

### Prerequisites
- Windows 10/11 x64 with Visual Studio 2022+ (MSVC C++20) & CMake 3.24+
- Node.js 22+ & `pnpm` 10+

```powershell
# 1. Fetch native dependencies (wgpu-native, FFmpeg 9.1 LGPL, miniaudio, nlohmann/json)
pwsh -File scripts/fetch-deps.ps1

# 2. Install JS dependencies & build native CLI + unified Node-API addon (serial build)
pnpm install
pnpm build:native
pnpm build:addon

# 3. Verify full v2.0.0 quality gates
node scripts/codegen-mcp-schema.mjs --check --strict-cpp
node scripts/check-studio-i18n.mjs
node scripts/check-testid-conflicts.mjs
pnpm selftest
pnpm test:unit && pnpm typecheck && pnpm build
pnpm mcp:check
pnpm release:dry-run
pnpm test:mcp:full
pnpm test:ui

# 4. Launch desktop app or package Windows NSIS + Portable installers into ./dist/
.\start-directcut.bat
# or:
pnpm dev
pnpm dist:win
```

</details>

---

<a id="faq-en"></a>

## ❓ FAQ

<details>
<summary><b>1. Are my `.room`, `.dcut`, and legacy DirectStudio `.dstudio` projects compatible?</b></summary>
Yes. DirectCut `v2.0.0` introduces the **unified single-file `.dcut` v2 container** (storing both editing `project` and AI production `studio` in one file), while maintaining 100% lossless compatibility with standard `.room` and legacy `.dstudio`/`.dstudio.zip` projects. New v2.0.0 lineage fields (`studioShotId`, `studioTakeId`, `studioProjectPath`) are stored sparsely when unused; opening a legacy `.dstudio` containing hardcoded local drive paths offers to adopt local engine settings and automatically strips drive paths when saved.
</details>

<details>
<summary><b>2. Do I have to install Tela or download 47–204 GB of models just to edit video?</b></summary>
No. DirectCut installers ship zero Tela binaries and zero model weights. All 4K60 timeline editing, color grading, WGSL FX, DirectWrite typography, audio mastering, and hardware export work immediately without Tela. You can also turn on **Edit-Only Mode** in Settings (or launch with `DIRECTCUT_EDIT_ONLY=1`) to hide AI production stages completely with zero Tela detection.
</details>

<details>
<summary><b>3. What happens if an AI agent tries to download large models or make destructive timeline edits?</b></summary>
For model/engine management, `manage_engine` enforces a **5 GB** threshold and upstream license gate (`PENDING_USER_CONFIRMATION`)—agents can never accept licenses silently. For timeline edits, DirectCut provides isolated `?draft=` sandboxes with Ghost Clip previews, atomic `batch_edit` rollback across both edit and studio states, named version snapshots (`manage_versions`), and a 200-step undo/redo stack.
</details>

<details>
<summary><b>4. Why does Windows show a SmartScreen warning on the `v2.0.0` installer?</b></summary>
DirectCut `v2.0.0` Windows installers are built cleanly in `--unsigned` mode without an Authenticode EV certificate. Every release ships with `SHA256SUMS.txt`, `latest.yml`, and `appcast.xml` so you can verify exact binary checksums before clicking **More info → Run anyway**.
</details>

<details>
<summary><b>5. How are DirectCut, FFmpeg, Tela, and AI models licensed?</b></summary>
DirectCut is dual-licensed under **GNU GPL v3.0 or later** ([LICENSE](LICENSE)) and an optional **Commercial License** ([COMMERCIAL_LICENSE.md](COMMERCIAL_LICENSE.md) · [CLA.md](CLA.md) · [TRADEMARKS.md](TRADEMARKS.md)). Creator-exported videos/images/audio and external AI agents connected over out-of-process MCP HTTP/stdio are **never** subject to GPL copyleft. FFmpeg 9.1 is dynamically linked using pure **GNU LGPL v3.0** shared libraries outside `app.asar`. External **Tela** (`BUSL-1.1`) and all Hugging Face AI models are **never bundled or redistributed** by DirectCut; users download them directly from upstream after reviewing each license ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
</details>

---

## 📄 Author, License, Documentation & Credits

- **Author & Copyright Holder**: **方知微 (Fang Zhiwei)** ([`@superfang119`](https://github.com/superfang119))
- **License & Governance**: **GPL-3.0-or-later OR Commercial** — see [LICENSE](LICENSE), [COMMERCIAL_LICENSE.md](COMMERCIAL_LICENSE.md), [CLA.md](CLA.md), [TRADEMARKS.md](TRADEMARKS.md), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and [CONTRIBUTING.md](CONTRIBUTING.md).
- **Documentation (English · 简体中文 · 日本語 · 한국어)**: Browse 125 categorized engineering specs, benchmarks, and reports in [docs/i18n/en/INDEX.md](docs/i18n/en/INDEX.md) and [docs/INDEX.md](docs/INDEX.md) — highlights include **[v2.0.0 Canvas v2.5 Upgrade Summary (ZH)](docs/总结/31-DirectCut-v2.0.0-对标OpenTV创作画布全量升级总结.md)**, **[v2.0.0 Tela v0.5.25 & Performance Summary (ZH)](docs/总结/30-DirectCut-v2.0.0-Tela全量模型接入与全栈性能优化总结.md)**, **[v2.0.0 Full-Stack Verification & Cold-Start Report (ZH)](docs/测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)**, **[v2.0.0 UI Polish & Closure Report (ZH)](docs/测试/41-DirectCut-v2.0.0-UI精修与功能闭环终验报告.md)**, **[AI Agent Guide (`135/135`)](docs/AI_AGENT_GUIDE.md)**, and **[Official `directcut-editor` Agent Skill](skills/directcut-editor/SKILL.md)**.
- **Inspiration**: Built with gratitude toward [robbietilton/Editroom](https://github.com/robbietilton/Editroom) (MIT) for pioneering the `.room` open editing paradigm.

<div align="center">

<br />

**If DirectCut v2.0.0 unifies your local AI production and 4K60 editing workflow, consider giving the repo a ⭐ Star!**

[![Download v2.0.0](https://img.shields.io/badge/Get%20DirectCut%20v2.0.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v2.0.0)
[![简体中文首页](https://img.shields.io/badge/阅读-简体中文说明-10b981?style=for-the-badge)](README.zh-CN.md)
[![日本語 README](https://img.shields.io/badge/読む-日本語版%20README-8b5cf6?style=for-the-badge)](README.ja.md)
[![한국어 README](https://img.shields.io/badge/읽기-한국어%20README-ec4899?style=for-the-badge)](README.ko.md)

</div>
