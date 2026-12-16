> **Languages**: **English** · [简体中文](../../../测试/22-DirectCut热路径极限加速实测基准报告.md) · [日本語](../../ja/reports/04-hotpath-performance-benchmarks.md) · [한국어](../../ko/reports/04-hotpath-performance-benchmarks.md)

# 22 - DirectCut Hot-Path Extreme Acceleration Measured Benchmark Report

> **Archive Scope**: Phase 3 (Timeline & caption $O(\log N)$ indexing, GPU static texture resident VRAM cache, export content-fingerprint zero-redraw reuse + 3-slot SPSC dual-thread pipeline, and `ShutdownEngine()` shutdown race resolution)  
> **Test Environment**: NVIDIA RTX PRO 6000 Blackwell Workstation Edition (`Vulkan`), FFmpeg 9.1 LGPL (`h264_nvenc` / `hevc_nvenc` / `prores_ks`), Windows x64  
> **Verification Verdict**: All **5 full-stack gates** passed green on first run—`test:unit` **`59/59`**, `--selftest` **`271/271`** (3 new `PERF.*` tests all passed), `--format-check` **PASS** (Film print `MAE=0.3093` + 10-bit HLG/PQ both passed), `--bench` 4K resident static cache **`236.52 fps` (`4.23 ms`)** & 1080p static fast export **`319.56 fps`**, `test:mcp:full` **`85/85` (`83/83` tools + full-format exports)**, `test:ui` **`14/14`**.

---

## 1. Four Hot-Path Architectural Optimizations & Concurrent Shutdown Race Resolution

### 1. Long-Timeline Interval Binary Indexing & $O(1)$ Asset Lookup ([media_exporter.cpp](../../../../native/media/src/media_exporter.cpp), [text_renderer.cpp](../../../../native/media/src/text_renderer.cpp))
- **Mechanism**:
  - `prepare_project_context()` builds the `asset_by_id` hash map once outside the frame loop, along with each video track's `prefix_max_end[i] = max_{k <= i} clips[k].end()`, `min_start`, `max_end`, and `max_trans`;
  - `build_project_layers()` eliminates per-frame full-track scans by using `std::lower_bound(prefix_max_end, time_sec - margin)` to prune inactive clips on the left and breaking early once `c.start - margin > time_sec`, reducing per-frame search complexity from $O(N_{\text{clips}} + N_{\text{assets}})$ down to **$O(\log N_{\text{clips}} + k)$**;
  - `resolve_caption_cue_at()` first checks `std::is_sorted` and, when sorted, locates the unique candidate `CaptionOverride` directly via `std::upper_bound` with **zero heap allocation**, reducing complexity from $O(M \log M)$ (per-frame copy + sort + scan) down to **$O(\log M)$** (1,000 lookups across 400 captions took only **`0.23 ms`**, or **`0.23 μs` per lookup**).

### 2. Immutable Frame Global UID & GPU Static Source Texture Resident Cache ([media_engine.hpp](../../../../native/media/include/directcut/media_engine.hpp), [wgpu_compositor.cpp](../../../../native/gpu/src/wgpu_compositor.cpp))
- **Mechanism**:
  - `VideoFrameRGBA` adds a monotonically incrementing `frame_uid` (MSB reserved as `0`), assigned a unique UID whenever decoded pixels are produced in [hw_decoder.cpp](../../../../native/media/src/hw_decoder.cpp) and [scrub_cache.cpp](../../../../native/media/src/scrub_cache.cpp);
  - `ClipKind::Text` and non-continuously-zooming caption layers generate an isolated key `0x8000000000000000 | h` from a deterministic 64-bit FNV-1a content/style hash (continuous `word_pop` / `karaoke_pulse` automatically set `0` to route through real-time upload);
  - `WgpuCompositor` expands the source texture pool to **24 slots**, prioritizing retention of non-zero `cached_key` resident textures and **100% skipping `wgpuQueueWriteTexture` CPU→GPU PCIe transfers** upon hit; adds read-only telemetry counters `src_tex_cache_hits()` and `src_tex_uploads()`.

### 3. Export Frame Content-Fingerprint Zero-Redraw Fast Path + 3-Slot Pre-Allocated RGBA SPSC Dual-Thread Pipeline ([media_exporter.cpp](../../../../native/media/src/media_exporter.cpp))
- **Mechanism**:
  - **Conservative Completeness Check** `layers_semantically_equal()`: Verifies layer count parity between consecutive frames, `src_cache_key != 0` with identical width/height/Alpha across all layers, and all position/scale/rotation/crop/transition/LUT/mask/shadow parameters (any attached time-driven `fx_stack` forces full GPU pipeline redraw);
  - **Layer A Reuse**: On semantic match when `libass` / `master_ffmpeg_vf` is attached, skips GPU compositing and GPU readback;
  - **Layer B Zero-Copy Reuse**: On semantic match without `master_vf`, merely increments FFmpeg's `AVBufferRef` reference count (`av_frame_ref(dup_yuv_ref, prev_yuv_ref)`), bypassing **GPU compositing + Readback + RGBA copy + `sws_scale`** altogether;
  - **3-Slot Bounded SPSC Pipeline**: The main thread decodes/GPU-composites directly into pre-allocated `ExportPipeSlot::rgba` (zero per-frame heap allocation), while an independent encoder thread exclusively owns `vsws` / `vframe` / `avcodec_send_frame` / `write_packets` / `on_progress`, overlapping dynamic-motion video rendering in parallel with NVENC encoding.

### 4. `ShutdownEngine()` Concurrent Exit Race Resolution ([addon.cpp](../../../../native/addon/src/addon.cpp), [main/index.ts](../../../../apps/desktop/src/main/index.ts))
- **Mechanism**:
  - `addon.cpp` introduces `WorkerFlightGuard` + `shutting_down` + `active_workers` to enforce in-flight reference-count protection across all **14** `AsyncWorker::Execute()` implementations; `ShutdownEngine()` sets the shutdown flag first and drains up to 800 ms for all active workers to exit safely before tearing down pools and audio;
  - On desktop exit in `app:report-scrub-test`, `mainWin.destroy()` is invoked first to block new IPC requests, followed by safe `shutdownNativeEngine()` + `app.exit()`, eliminating the prior intermittent `0xC0000409` (`3221226505`) shutdown race crash.

---

## 2. Pre- vs. Post-Optimization `--bench` Measured Hardware Comparison

| Benchmark Item | Pre-Phase 3 Baseline | Post-Phase 3 Measured Result | Delta / Notes |
|---|---|---|---|
| **4K 32³ LUT WGSL Compute** `[1]` | `8.95 ms` (`111.69 fps`) | `8.95 ms` (`111.77 fps`) | Steadily maintained at 111+ fps |
| **4K 3-Layer Composite + LUT + Mask + Title** `[2]` | `14.64 ms` (`68.32 fps`) | `14.45 ms` (`69.21 fps`) | — |
| **4K 3-Layer Dual-Slot Staging Ring** `[2b]` | `9.20 ms` (`108.64 fps`) | `9.30 ms` (`107.52 fps`) | — |
| **4K 3-Layer + GPU Static Texture Resident Cache** `[5]` *(New)* | — *(Reference baselines `[2b]` `9.30 ms` / `[2]` `14.45 ms`)* | **`4.23 ms` (`236.52 fps`, `p50=4.13 ms`)** | **Measured `2.20×` vs `[2b]` (`3.42×` vs `[2]`), 51 zero-reupload hits / 3 initial uploads** |
| **1080p Preview Staging Ring** `[2b]` | `6.40 ms` (`156.36 fps`) | `6.36 ms` (`157.36 fps`) | — |
| **12fps ScrubCache mmap Reverse Playback** `[3]` | `0.69 ms` (`1,455.05 fps`) | `0.80 ms` (`1,253.18 fps`) | Microsecond/sub-millisecond zero-decode reads |
| **400 Caption Overrides × 1,000 Lookups** `[4]` *(New)* | `1.16 ms` *(Unsorted `upper_bound` fallback path)* | **`0.23 ms` (`0.23 μs` per lookup)** | **`5.10×` speedup & zero heap allocation** |
| **1080p 150-Frame Dynamic Video Full-Pipeline Export (`h264_nvenc` + LUT)** `[6b]` *(New)* | — | **`1,386.80 ms` (`108.16 fps`)** | Decode/GPU overlapped with `sws_scale`/NVENC dual-thread execution breaks `108+ fps` |
| **1080p 150-Frame Static Segment Export (Content Fingerprint + YUV Ref Reuse)** `[6a]` *(New)* | — | **`469.39 ms` (`319.56 fps`, `reused=149/150`)** | Skipped 149 frames of GPU composite + Readback + `sws_scale`; **`2.95×`** faster than full dynamic flow (encoding/muxing overhead only; near-zero render compute) |

---

## 3. Latest Measured Acceptance Records Across All 5 Dual-Track Gates

| Gate Command | Test Scope | Latest Measured Verdict |
|---|---|---|
| `pnpm test:unit && pnpm typecheck && pnpm build` | TS 24 suites (incl. 6 property tests), typecheck, desktop build | **59 passed, 0 failed**, `0` TS errors, Electron build succeeded |
| `pnpm selftest` | 258 native engine + 6 FFmpeg + 10 property + 3 Phase 3 (`PERF.*`) tests | **271 passed, 0 failed (`SELFTEST OK`)**<br>• `PERF.timeline_binary_search_and_caption_parity` (`cap=1 px=1`)<br>• `PERF.gpu_static_tex_cache_zero_reupload` (`uploads=2 hits=18 diff=0`)<br>• `PERF.export_fastpath_reuse_and_pipeline_parity` (`frames=120 reused=59 dur=4.000000 diff=11024514`) |
| `pnpm format-check` | `Film print` 32³ LUT color chart & 256 grayscale + H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ | **`FORMAT_CHECK OK`** (`MAE=0.3093`, `max_abs_err=1/255`, HLG/PQ both `patch_fidelity=OK`) |
| `pnpm test:mcp:full` | Live isolated desktop 83-tool full coverage + NVENC / 9:16 / ProRes / 10-bit HLG + `--scrub-test` | **85 passed, 0 failed (`31.52s`, `MCP SELFTEST OK`)**, `called=83/83 missing=none`, `scrub rc=0` |
| `pnpm test:ui` | Pure Node CDP click-level desktop UI automation + 1280×720 zero-overflow audit + scroll/follow check | **14 passed, 0 failed (`17.79s`, `UI E2E SELFTEST OK`)**, `exceptions=0, consoleErrors=0` |
