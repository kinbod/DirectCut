> **Languages**: **English** · [简体中文](../../../测试/27-DirectCut-双工审片闭环实测验收报告.md) · [日本語](../../ja/reports/07-dual-review-qa-verification-report.md) · [한국어](../../ko/reports/07-dual-review-qa-verification-report.md)

# DirectCut Dual-Review Visual Second-Pass Closed-Loop Verification Report (`v1.1.0`)

> **Author**: Fang Zhiwei (DirectCut Project)  
> **Scope Under Test**: `#75 verify_export_qa` (static locked-off shots / highlight overexposure / subtitle Y-axis jump / `repair_patches`) and `#76 view_contact_sheet` (`review_36` / `review_108` paginated sheets / `source="file"` direct scan / `output_dir` disk write)  
> **Verification Summary**: All five core gates passed on the first run (**`selftest 276/276`**, **`test:unit 60/60`**, **`typecheck+build 0 err`**, **`test:mcp 85/85` [`called=83/83 missing=none`]**, **`test:ui 14/14` [`exceptions=0, consoleErrors=0`]**).

---

## 1. Change List (Pure DirectCut Core)

1. [native/media/include/directcut/media_engine.hpp](../../../../native/media/include/directcut/media_engine.hpp)
   - Added to `ExportQaOptions`: `max_static_shot_sec = 4.2`, `overexposure_luma_pct = 12.0`, `subtitle_jump_ratio = 0.06`.
   - Added struct `ExportQaSubtitleJump`; added to `ExportQaReport`: `overexposed_frames`, `peak_overexposure_pct`, `static_shot_segments`, `overexposed_segments`, `subtitle_y_jumps`.
2. [native/media/src/export_qa.cpp](../../../../native/media/src/export_qa.cpp)
   - Implemented inside the single-pass `160×90` decode scan loop:
     - Highlight overexposure detection (computes ratio of pixels with `luma >= 245`, triggering `OVEREXPOSED_FRAMES`);
     - Static locked-off shot detection (`mad < 6.5 && luma_delta < 10.0` exceeding `max_static_shot_sec` with `< 80%` overlap against `freeze_segments`, triggering `STATIC_SHOT_TOO_LONG`);
     - Bottom subtitle vertical jump detection (scans the bottom subtitle band Y-coordinate and records `subtitle_y_jumps` on non-hard-cut frames with `mad < 22.0`, triggering `SUBTITLE_Y_JUMP`).
3. [native/mcp/src/mcp_schemas.cpp](../../../../native/mcp/src/mcp_schemas.cpp) & [native/mcp/src/mcp_tools_v190.cpp](../../../../native/mcp/src/mcp_tools_v190.cpp)
   - `#75 verify_export_qa`: exposed the 3 threshold parameters above and added structured `repair_patches[]` output (`issue_code`, `severity`, `summary`, `suggested_tool`, `arguments_hint`, `time`).
   - `#76 view_contact_sheet`: added `source: "file"` + `path` direct MP4/MOV scan, `preset: "custom" | "review_36" | "review_108"`, `count (1..108)`, `cols (1..8)`, `frames_per_sheet (1..36)`, `jpeg_quality (2..15)`, and `output_dir` (writing `review_sheet_01.jpg..review_sheet_NN.jpg` to disk).
4. Automated Regression Suites:
   - [native/cli/src/main.cpp](../../../../native/cli/src/main.cpp): added `DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2`;
   - [scripts/mcp-e2e-selftest.mjs](../../../../scripts/mcp-e2e-selftest.mjs): added `DUAL_REVIEW.contact_sheet_36_108_and_qa_repair_patches`.

---

## 2. Full Gate Measurement Summary

| Gate Suite | Command Executed | Measured Result | Elapsed Time / Key Logs |
| :--- | :--- | :--- | :--- |
| **C++20 Native Self-Test** | `pnpm selftest` | **276 passed, 0 failed** | `SELFTEST OK` |
| **Frontend Unit Tests** | `pnpm test:unit` | **60 passed, 0 failed** | `319.34 ms` |
| **Typecheck & Build** | `pnpm typecheck && pnpm build` | **0 errors** | main `256ms` / preload `12ms` / renderer `1.05s` |
| **Real HTTP MCP E2E** | `pnpm test:mcp` | **85 passed, 0 failed** | `17.06 s`, `called=83/83 missing=none` |
| **Desktop CDP Click-Level UI E2E** | `pnpm test:ui` | **14 passed, 0 failed** | `220.46 s`, `exceptions=0 consoleErrors=0` |

---

## 3. Dedicated Case Output Evidence

### 3.1 C++ Native Engine Dedicated Tests (`pnpm selftest`)
- `[OK] V190_WAVE1.verify_export_qa_clean_defective_and_cut_sheet - clean_score=100 bad_score=0 tail_blk=1 img=1`
- `[OK] V190_WAVE1.view_contact_sheet_and_scopes_12_hues - tiles=4 red_pct=100.000000`
- `[OK] DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2 - st=1 ox=1 sj=1 imgs108=3 files=1`
  - Verified cases: synthesized `5.2s` low-motion static shot MP4 (`st=1`), bright overexposed whiteout MP4 (`ox=1`), MP4 with bottom subtitle vertical position jumping from `0.88` to `0.66` (`sj=1`), `review_36` / `review_108` paginated sheet generation (`imgs108=3`), and `output_dir` disk persistence (`files=1`).

### 3.2 Real HTTP MCP E2E Dedicated Tests (`pnpm test:mcp`)
- `[PASS] MCP.initialize_v2_0_0 — name=DirectCut title=DirectCut version=1.1.0`
- `[PASS] MCP.tools_list_83 — count=83 missing=none`
- `[PASS] V190.view_contact_sheet_timeline_and_asset — tl=47778B(728x272) asset=31498B`
- `[PASS] V190.verify_export_qa_metrics_and_cut_sheet — score=90 dim=640x360 sheet=21918B blackDet=true`
- `[PASS] DUAL_REVIEW.contact_sheet_36_108_and_qa_repair_patches — 36=36 108imgs=3 disk=true ox=true patch=true`
  - Verified over the real Streamable HTTP JSON-RPC 2.0 endpoint: `review_36` returned `36`-tile coordinate metadata, `review_108` output `3` Base64 JPEG sheets and persisted files to disk (`disk=true`), and `verify_export_qa` triggered overexposure warnings on overexposed output (`ox=true`) while emitting structured `repair_patches` remediation suggestions (`patch=true`).
- `[PASS] MCP.100pct_all_83_tools_called_and_passed — called=83/83 missing=none`

### 3.3 Desktop CDP UI E2E (`pnpm test:ui`)
- All 14 UI test cases passed (covering `UI.01_boot_and_core_layout` through `UI.14_track_headers_full_height_scroll_alignment` and `UI.11_zero_console_errors_and_uncaught_exceptions`), with zero console errors or uncaught exceptions.
