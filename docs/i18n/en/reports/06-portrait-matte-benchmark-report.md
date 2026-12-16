> **Languages**: **English** · [简体中文](../../../测试/26-DirectCut-无绿幕AI人像抠像与一键字在人后真机实测报告.md) · [日本語](../../ja/reports/06-portrait-matte-benchmark-report.md) · [한국어](../../ko/reports/06-portrait-matte-benchmark-report.md)

# 26 · DirectCut Green-Screen-Free AI Portrait Matting and One-Click Text-Behind-Person Benchmark & Verification Report

> Commit: `001a97c` (`feat(ai): add green-screen-free portrait matting (MODNet + CV fallback) and one-click text-behind-person`)  
> Environment: Windows 11 x64 · `DirectCut CLI v1.0.0` · `ONNX Runtime 1.28.2 (C API v28)` · `h264_nvenc`

![DirectCut Green-Screen-Free AI Portrait Matting & One-Click Text-Behind-Person Real 2K Capture Showcase](../../../assets/portrait-matte-showcase.jpg)

---

## 1. Repository-Wide Dual-Track Automated Verification Gate Summary

Before committing any code changes, the full suite of C++20, frontend, real HTTP MCP, and Electron CDP UI end-to-end checks passed:

| # | Verification Gate | Command Executed | Measured Result | Portrait Matting Regression Coverage |
|---:|---|---|---|---|
| 1 | **C++20 Native Build** | `cmake --build native/build --config Release --target directcut-cli -j 4 && pnpm build:addon` | **0 error** | Full build passing across `types`/`room_io`/`onnx_runtime_runner`/`media_exporter`/`mcp`/`addon` |
| 2 | **C++20 Headless Self-Test** | `pnpm selftest` | **275 passed, 0 failed (`SELFTEST OK`)** | `V190_WAVE1` verified `tools=83 models=9` including `matting_onnx`; `PORTRAIT_MATTE.room_roundtrip_cutout_and_text_behind_pixels` measured `sparse=1 rt=1 cutout=1 textBehind=1 front=1 occ=1 bg=1` |
| 3 | **Frontend Unit Tests & Type Build** | `pnpm test:unit && pnpm typecheck && pnpm build` | **60 passed, 0 failed · 0 TS errors** | [project.test.ts](../../../../apps/desktop/src/renderer/src/types/__tests__/project.test.ts) covers `PortraitMatte` cloning, attribute copy/paste, and `'matting_onnx'` normalization |
| 4 | **Real HTTP MCP E2E** | `pnpm test:mcp` | **84 passed, 0 failed (`called=83/83 missing=none`, `17.61s`)** | `PORTRAIT_MATTE.cutout_and_text_behind_via_mcp` verified audio clip rejection `audRej=true`, `cutDiff=true`, `tbDiff=true` |
| 5 | **Electron CDP Click-Level UI** | `pnpm test:ui` | **14 passed, 0 failed (`exceptions=0, consoleErrors=0`, `18.05s`)** | `UI.02` verified Settings model cards `cards=9`, `modnet=true`, `onnxReady=true` |

---

## 2. A/B Dual-Engine Benchmark on Real 2K Natural-Daylight Footage

### 2.1 Test Assets & On-Demand Model Acquisition

- **Portrait Footage**: `2560×1440` PNG (`3,703,879 B`), real studio front-facing half-body portrait by a sunlit floor-to-ceiling window (warm white curtains and dark solid-wood bookshelf background, **completely green-screen-free**).
- **Replacement Background Asset**: `2560×1440` PNG (`4,175,450 B`), clear seaside glass terrace live-action plate.
- **On-Demand Online Model Download Test**: Downloaded and activated from the official repository (`Xenova/modnet/resolve/main/onnx/model.onnx`) via MCP `model_manager({ action: "download", model_id: "onnx-modnet-portrait", activate: true })`:
  - Download & activation elapsed time: **`6,199.3 ms`**
  - Model size & checksum: **`25,888,640 bytes`** (SHA-256: `07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9`)
  - License & local storage: `Apache-2.0`, stored in the user local directory as `modnet_photographic_portrait_matting.onnx`, active slot `active.matting_onnx = "onnx-modnet-portrait"`.

### 2.2 Performance Benchmark & 64-Slot LRU Cache Measurements

Measured end-to-end MCP `get_frame` round-trip latency under a `1920×1080 @ 60fps` project using headless `directcut-cli --mcp-serve --port 47935`:

| Inference Engine | Compositing Mode | First-Frame Cold Inference | Same-Frame Hit (64-Slot LRU Cache) | Cache Speedup | Rendered PNG Size |
|---|---|---:|---:|---:|---:|
| **`builtin_portrait_cv`** (0MB offline fallback) | `text_behind` (text behind person + top captions) | `40.26 ms` | `15.01 ms` | `2.68×` | `350,861 B` |
| **`builtin_portrait_cv`** (0MB offline fallback) | `cutout` (seaside background swap) | `111.05 ms` | `15.70 ms` | `7.07×` | `420,688 B` |
| **`modnet_onnx`** (`onnx-modnet-portrait`) | `text_behind` (text behind person + top captions) | `275.59 ms` | `15.66 ms` | `17.60×` | `351,943 B` |
| **`modnet_onnx`** (`onnx-modnet-portrait`) | `cutout` (seaside swap, default params) | `117.54 ms` | `21.04 ms` | `5.59×` | `429,829 B` |
| **`modnet_onnx`** (`threshold=52, feather=6, erode=4`) | `cutout` (recomputed with tuned params) | `132.19 ms` | — | — | `428,434 B` |

### 2.3 Frame-by-Frame Hardware Visual Inspection Conclusions

1. **Offline Fallback Engine (`builtin_portrait_cv`) Actual Performance**:
   - Completes matting and sandwich-layer compositing with zero crashes in completely offline environments with no downloaded models;
   - When facing high-contrast complex natural daylight backgrounds (bright warm white curtains on the right closely matching sunlit facial highlights, and top hair strands near the ceiling sampling zone), pure color-difference and skin-tone heuristics cause localized bleed-through on facial highlights and the right shoulder contour (see the left half of Panel 4 in the showcase image). **Intended Role: offline emergency fallback, lightweight rough-cut preview, or clean solid-color backgrounds.**
2. **Neural Network Engine (`modnet_onnx`) Actual Performance**:
   - **One-Click "Text Behind Person" (Panel 2 of showcase)**: Hair strands, outer ear contours, neck, and shirt collar cleanly occlude the bright yellow `DIRECTCUT` headline, while the bottom `bold_outline` Chinese talking-head captions remain sharp and legible on the top foreground layer with zero haloing or jagged edges;
   - **Green-Screen-Free Background Replacement (Panel 3 & right half of Panel 4)**: Complex window frames and bookshelf backgrounds are cleanly stripped away; after compositing onto the sunny seaside terrace, hair edges remain soft and natural with no color spill from the original wall, and tuning (`erode: 4`) further tightens bright highlight fringing along the shoulder line.

---

## 3. 10.5s `1080p60` Case Render Export & Dual-Project Compatibility Verification

Orchestrated a complete 3-act `1920×1080 @ 60fps` demo project via MCP (`0–3.0s` original plate → `3.0–7.0s` `text_behind` + `blur_reveal` animated title → `7.0–10.5s` `cutout` seaside swap + `slice_split` title, accompanied throughout by top-layer Chinese captions):

1. **Dual Project Format Save Verification**:
   - `portrait_matte_case.dcut`: **`9,217 bytes`** (written successfully)
   - `portrait_matte_case.room`: **`9,217 bytes`** (byte-level bidirectional lossless equivalence with `.dcut`)
2. **Pre-Export Health Check (`project_health_check`)**:
   - Score: **`94`** (`errors: 0`, with only 1 expected `TIMELINE_GAP` notice between V2 act titles).
3. **NVENC 1080p60 Export & `ffprobe` Measurements**:
   - Encoder: `h264_nvenc` (`quality: "high"`), export duration: **`7,103.9 ms`**, output file size: **`7,582,550 bytes`**;
   - `ffprobe` stream metadata: `h264 (High)` / `yuv420p` / `bt709` / `1920x1080` / `60/1 fps` / `nb_frames = 630` / `duration = 10.500000s` / `bit_rate = 5,774,491 bps`.
4. **Single-Pass Export QA & Contact Sheet (`verify_export_qa` + `view_contact_sheet`)**:
   - `verify_export_qa`: `passed: true`, `sampled_frames = 126`, **`black_frames = 0`**, **`edge_safe_violations = 0`**, `cut_contact_sheet = 644×364 (2 pairs)`; overall score `70` stems from 3 expected `FREEZE_FRAMES` notices (`0.25s–2.92s`, `3.42s–5.92s`, `7.00s–9.92s`) because all three acts hold static 2K live-action stills for over 2 seconds.
   - `view_contact_sheet` generated a 6-frame 3×2 contact sheet; visual inspection confirmed that all 3 act transitions and caption safe-zone placements are accurate.
