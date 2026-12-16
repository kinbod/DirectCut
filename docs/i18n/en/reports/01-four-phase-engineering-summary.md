> **Languages**: **English** · [简体中文](../../../总结/20-DirectCut四阶段深度工程优化总报告.md) · [日本語](../../ja/reports/01-four-phase-engineering-summary.md) · [한국어](../../ko/reports/01-four-phase-engineering-summary.md)

# 20 - DirectCut Four-Phase Deep Engineering Optimization Summary Report (Formal Invariants · Property-Based Testing · Hot-Path Acceleration · Zero-Breakage Reduction)

> **Origin**: Centered on four core engineering objectives—(1) discovering all implicit invariants and formally proving them or constructing counterexamples (Phase 1), (2) distilling historical bug fixes into property-based tests (Phase 2), (3) 10×–100×+ hot-path acceleration (Phase 3), and (4) zero-breakage code reduction (Phase 4)—executed sequentially as closed loops (**Phase 1 → 2 → 3 → 4**), verified across full dual-track gates, and delivered atomically to `origin/main`.  
> **Phase Commit Chain**: Phase 1+2 Commit [`dc14bc5`](../../../../README.md) → Phase 3 Commit [`2b03d2e`](../../../../README.md) → Phase 4 (this delivery).  
> **Detailed Topic Reports**: [03-formal-invariants-and-property-tests.md](03-formal-invariants-and-property-tests.md) and [04-hotpath-performance-benchmarks.md](04-hotpath-performance-benchmarks.md).

---

## 1. Phase 1: 12 System Implicit Invariants, 7 Formal Proofs & 7 Source-Level Counterexample Fixes

1. **Core Mathematical & System-Level Proofs**: Formalized specifications across **12 critical invariants** covering undo/redo state (`EditorModel` media orthogonality), multi-track topology (`resolve_overlaps` locked-track isolation and open-interval mutual exclusion), speed-ramp integration (`SpeedRamp` strictly positive speed + breakpoint sorting + interior limit), curve splitting (Cubic Bézier `de Casteljau` subdivision affine invariance), persistence idempotence (`.room`/`.dcut` roundtrip and `FlexCrop` exemption), pixel-slot geometry (closed-form affine invertibility), and audio mastering (equal-power crossfade + dual-stage BS.1770-4 + 192kHz `alimiter` `-1.3 dBTP` ceiling).
2. **7 Real Source-Level Counterexamples Caught & Root-Caused by Auditing & Property-Based Testing**:
   - **Counterexample #1 (Zombie Media Resurrection on Undo)**: `add_asset()` now synchronously appends to stack snapshots, while `undo()`/`redo()` remove the asset-merging loop, eliminating `remove_media -> undo -> redo` zombie resurrection ([editor_model.cpp](../../../../native/core/src/editor_model.cpp#L59-L99)).
   - **Counterexample #2 (Locked-Track Leak & Same-Track Keeping Overlaps)**: Both C++ and TS skip geometry reads/writes on locked tracks and only clear dangling `link_id`s, adding Pass 3 to subtract internal overlaps within the same-track keeping set on a later-wins basis ([types.hpp](../../../../native/core/include/directcut/types.hpp#L1186-L1295), [project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts#L2335-L2468)).
   - **Counterexample #3 (`freeze_frame` Losing Wave 2 / FFmpeg Modifiers)**: `freeze_frame` now preserves static visual modifiers and `ffmpeg_vf` while strictly prohibiting copying animated keyframes ([mcp_tools_timeline.cpp](../../../../native/mcp/src/mcp_tools_timeline.cpp#L764-L780)).
   - **Counterexample #4 (`FlexCrop` Offsets Erroneously Clamped)**: `Project::sanitize()` and the shared frontend helper `hasClipFreeCropFreedom()` uniformly exempt `FlexCrop` full-frame offsets, preventing save/reopen or interactive drags from snapping PiP back to center ([room_io.cpp](../../../../native/core/src/room_io.cpp#L804-L826)).
   - **Counterexamples #5 & #6 (`SpeedRamp` Division-by-Zero NaN & 7.767 ms Point-Jump Drift)**: Both C++ and TS added `safe_speed()`, breakpoint sorting, and interior-limit sampling `eps_in` on ramp segments to eliminate Simpson first-term boundary jump errors ([types.hpp](../../../../native/core/include/directcut/types.hpp#L362-L415)).
   - **Counterexample #7 (Bézier `de Casteljau` Handle Clamping Causing `0.0356` Distortion)**: `trial=55` caught a sub-curve $X$ handle naturally exceeding $1.0$ (`1.024997`); expanding the valid horizontal handle bounds on both ends to `[-0.5, 1.5]` reduced split error to zero (`max_err=0.000000`) ([keyframes.cpp](../../../../native/core/src/keyframes.cpp), [wave2Catalog.ts](../../../../apps/desktop/src/shared/wave2Catalog.ts)).

---

## 2. Phase 2: Distilling Historical Bugs into Deterministic Property-Based Test Suites

- **C++20 Native Suite** ([property_tests.hpp](../../../../native/cli/src/property_tests.hpp) → wired into `--selftest`): 10 `PROP.*` tests (150–400 deterministic PRNG-driven trials), covering Undo group law / `remove_media`, locked-track isolation, `SpeedRamp` bijection, Bézier `de Casteljau`, `.room` roundtrip, `sanitize` idempotence, freeze-frame attribute parity, closed-form pixel slots, equal-power + `alimiter` ceiling, and SSRF / path-traversal / FFmpeg protocol security fuzzing.
- **TypeScript Desktop Suite** ([property.test.ts](../../../../apps/desktop/src/renderer/src/types/__tests__/property.test.ts) → wired into `pnpm test:unit`): 6 PRNG property tests (150–300 trials), covering TS `SpeedRamp` bijection, TS locked-track & overlap resolution, TS Bézier splitting, `FlexCrop` offset exemption, `magicHistory` $O(2^N)$ anti-bloat stripping & bilingual fingerprint monotonicity, and the `localSyncSeqRef` monotonic anti-backflow guard.

---

## 3. Phase 3: Hot-Path Extreme Acceleration & Concurrent Shutdown Race Resolution (Measured Comparison)

1. **Long-Timeline $O(\log N)$ Binary Index & $O(1)$ Asset Lookup**: `prepare_project_context()` pre-builds track `prefix_max_end` and `asset_by_id`; `resolve_caption_cue_at()` uses zero-heap-allocation `std::upper_bound` when sorted in ascending order, achieving **`0.23 ms`** for 400 captions × 1,000 lookups (**`0.23 μs` per lookup, `5.10×` speedup**).
2. **Immutable Frame UID + 24-Slot GPU Resident Static Texture Cache**: `VideoFrameRGBA::frame_uid` and deterministic 64-bit keys for titles/captions enable `WgpuCompositor` to skip redundant `wgpuQueueWriteTexture` PCIe uploads. 4K 3-layer compositing jumped from `9.30 ms / 107.52 fps` (uncached Staging Ring) and `14.45 ms / 69.21 fps` (default `[2]`) to **`4.23 ms / 236.52 fps` (`2.20×–3.42×`)**.
3. **Export Frame Fingerprint Zero-Redraw Reuse + 3-Slot SPSC Dual-Thread Pipeline**: Strictly complete `layers_semantically_equal()` (conservatively forcing redraw whenever `fx_stack` is attached) paired with FFmpeg `AVBufferRef` zero-copy YUV reuse and a dedicated encoder thread:
   - **1080p 150-frame static segment export (`h264_nvenc`)**: **`469.39 ms` (`319.56 fps`, `reused=149/150`)** (near-zero render compute, leaving only encode/mux overhead);
   - **1080p 150-frame full dynamic composited video + 32³ LUT export**: **`1,386.80 ms` (`108.16 fps`)**.
4. **`ShutdownEngine()` Concurrent Exit Race Resolution**: `addon.cpp` introduces `WorkerFlightGuard` reference-count draining (capped at `800 ms`) across all in-flight workers, paired with `mainWin.destroy()` before exiting in the main process `app:report-scrub-test` handler, eliminating the prior intermittent `0xC0000409` (`3221226505`) `--scrub-test` exit crash.

---

## 4. Phase 4: Zero-Breakage Structural Code Reduction & First-Principles Security/Scope Analysis

### 1. Five Zero-Breakage Precision Reductions & Measured Results

| Step | Target Files & Approach | Source LOC Delta | Zero-Breakage Verification |
|---|---|---|---|
| **Step 1** | Deleted unreferenced shell `SwarmOverlay.tsx` (`-2`); cleaned 18 dead CSS classes and legacy `.swarm-*` rule blocks in [theme.css](../../../../apps/desktop/src/renderer/src/styles/theme.css) (precisely preserving dynamically concatenated classes such as `rank-1` / `is-ok` / `is-tight` / `is-insufficient` / `viewer-source-badge-trim`) | `-146` lines (`theme.css` `-144`, deleted `1` empty file) | `pnpm test:ui` 14/14 PASS (`1280×720` zero layout overflow) |
| **Step 2** | Extracted header-only utility [str_util.hpp](../../../../native/core/include/directcut/str_util.hpp) (`to_lower_ascii` / `to_upper_ascii` / `trim_ascii`), removing 4 local duplicates in `magic_fastpath.cpp`, `media_intelligence.cpp`, `model_registry.cpp`, and `script_transcript_edit.cpp` | Net `-23` lines (+34/-57) | `cmake --build` and `--selftest` 271/271 PASS |
| **Step 3** | Added generic `LambdaAsyncWorker<ResultT>` and `queue_async_worker` in [addon.cpp](../../../../native/addon/src/addon.cpp), consolidating 11 isomorphic async workers (keeping 3 specialized workers) and eliminating MSVC warning `C4456` in `ExportWithProgressWorker` | Net `-265` lines (removed `465` lines of duplicate classes, introduced `200` lines of template & call sites) | `pnpm build:addon` 0 warnings, `pnpm test:mcp` 82/82 PASS |
| **Step 4** | Removed 326+ lines of manual interfaces in [i18nExtra.ts](../../../../apps/desktop/src/renderer/src/i18nExtra.ts) (`-400`) and [i18n.ts](../../../../apps/desktop/src/renderer/src/i18n.ts) (`-119`) in favor of `typeof EN...` automatic inference, and pruned 94 entries identical to English via `mergeExtra` / `mergeLang` | Net **`-519` lines** | Script key-by-key assertion `merged === orig` 100% byte-identical + `typecheck` 0 errors |
| **Step 5** | Added `enum_prop` / `str_arr_prop` / `num_arr_prop` in [mcp_schemas.cpp](../../../../native/mcp/src/mcp_schemas.cpp), replacing 93 JSON property boilerplate blocks via zero-cross-block regex (confirming the original file was already highly single-lined) | Net `-4` lines (93 repetitive boilerplates converged to concise calls) | 83/83 MCP tool list and parameter schemas 100% equivalent |
| **Total** | Deleted 1 empty shell file, extracted 1 common header, unified `9` source structures | `139,660` → **`138,718 LOC`**<br>(`150 files`, net **`-942 LOC / -0.67%`**; `1,333` legacy lines removed cumulatively) | All dual-track gates **100% PASS, zero functional regression** |

### 2. First-Principles Honest Conclusion: Why Cannot We Arbitrarily Slash Codebase Size by Half (-50%) Against Engineering Reality?
Running the exact same source-composition scan methodology used before Phase 4 (`138,718 LOC` / `150 files`), the entire repository actually consists of 5 orthogonal subsystems:

| Code Domain | Measured LOC Post-Phase 4 | Share | Engineering Reason Why It Cannot Be Arbitrarily Halved |
|---|---|---|---|
| **C++20 Native Core Engine** (`native/core|audio|gpu|media|ai|mcp|addon`) | `55,565 LOC` | `40.06%` | Encompasses D3D11VA/NVENC/ProRes/10-bit HLG codecs, WGSL multi-track/18 FX/16 transitions/64³ LUT compositor, BS.1770-4/WSOLA/MMSE-LSA/alimiter audio, ONNX Runtime inference, FFmpeg `libavfilter`/`libass` pipeline, and 83 MCP tool executors |
| **Electron Desktop Frontend Logic** (`apps/desktop/src` excl. CSS/i18n/tests) | `50,849 LOC` | `36.66%` | React timeline canvas interactions (Ripple/Slip/Keyframe/SafeZone/Multicam/MagicBar/Draft Diff/12 modals & multilingual inspectors) and dual-end model sync |
| **Full-Chain Tests & QA Moat** (`main.cpp` / `property_tests.hpp` / `mcp-e2e` / `ui-e2e` / `__tests__`) | `20,426 LOC` | `14.72%` | 271 native headless selftests, 82/85 live HTTP MCP regressions, 14 CDP click-level UI tests, and 59 TS unit + property tests |
| **6-Language Packs & Visual Styles** (`i18n.ts` / `i18nExtra.ts` / `theme.css`) | `9,255 LOC` | `6.67%` | Supports 6 languages × hundreds of UI strings and 5 zero-overflow responsive themes |
| **Engineering Scripts & Production/CI Automation** (`scripts/` excl. E2E test scripts) | `2,623 LOC` | `1.89%` | Icon generation, release packaging checks, and production scripts |

Forcibly deleting 50% of total LOC (~70,000 LOC) could only be achieved by gutting the native GPU/audio pipelines, stripping the 83 MCP tools, removing Wave 1/2 features, dropping 6-language support, or demolishing the 20,426-line dual-track test moat—which would completely violate the fundamental premise of "**without breaking anything**". Through Phase 4's surgical convergence, all genuinely safe-to-remove dead code, dead CSS, cross-file duplicate helpers, async worker boilerplate, manual dictionary declarations, and English-identical redundant keys have been thoroughly eliminated, achieving a **zero-breakage net reduction of `-942 LOC` (`1,333` legacy lines removed cumulatively)** with zero compiler warnings and all gates green.

---

## 5. Final Full Dual-Track Gate Summary Across Four-Phase Delivery (Phase 4 Final Run)

| Gate Command | Verification Scope | Latest Final Measured Verdict |
|---|---|---|
| `cmake --build ... && pnpm build:addon` | All C++20 core/CLI libraries and Node-API native extension `directcut_core.node` | **Build passed** (`addon.cpp` **0 warnings**) |
| `pnpm test:unit && pnpm typecheck && pnpm build` | TS unit tests across 24 suites (53 existing + 6 property), global typecheck, and Electron main/renderer build | **59 passed, 0 failed**, `0` TS errors, build exit `0` |
| `pnpm selftest` (`directcut-cli.exe --selftest`) | 258 native engine + 6 FFmpeg + 10 property (`PROP.*`) + 3 hot-path (`PERF.*`) tests | **271 passed, 0 failed (`SELFTEST OK`)** |
| `pnpm test:mcp` | Live isolated desktop Streamable HTTP MCP full tool regression | **82 passed, 0 failed (`19.22s`, `MCP SELFTEST OK`)**, `called=83/83 missing=none` |
| `pnpm test:ui` | Pure Node 22 zero-dependency live Electron CDP click-level UI automation (incl. `1280×720` zero-overflow audit) | **14 passed, 0 failed (`17.45s`, `UI E2E SELFTEST OK`)**, `exceptions=0, consoleErrors=0` |
| `pnpm format-check` & `pnpm bench` *(Measured on same Phase 3 engine pipeline)* | 32³ Film print color chart + H.264/HEVC 16:9/9:16 + 10-bit HLG/PQ + 4K60/export benchmarks | **`FORMAT_CHECK OK` / `BENCH OK`** (4K static cache `236.52 fps`, 1080p static export `319.56 fps`) |
