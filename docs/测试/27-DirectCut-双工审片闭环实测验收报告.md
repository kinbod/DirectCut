> **语言 / Languages**: [English](../i18n/en/reports/07-dual-review-qa-verification-report.md) · **简体中文** · [日本語](../i18n/ja/reports/07-dual-review-qa-verification-report.md) · [한국어](../i18n/ko/reports/07-dual-review-qa-verification-report.md)

# DirectCut 双工视觉二审闭环实测验收报告（`v1.1.0`）

> **作者**：方知微（DirectCut Project）  
> **测试对象**：`#75 verify_export_qa`（呆板静机位 / 高光过曝 / 字幕 Y 跳变 / `repair_patches`）与 `#76 view_contact_sheet`（`review_36` / `review_108` 分页图板 / `source="file"` 直扫 / `output_dir` 落盘）  
> **实测结论**：五大核心门禁全部一次通过（**`selftest 276/276`**、**`test:unit 60/60`**、**`typecheck+build 0 err`**、**`test:mcp 85/85` [`called=83/83 missing=none`]**、**`test:ui 14/14` [`exceptions=0, consoleErrors=0`]**）。

---

## 1. 本次变更清单（纯 DirectCut 核心）

1. [native/media/include/directcut/media_engine.hpp](../../native/media/include/directcut/media_engine.hpp)
   - `ExportQaOptions` 新增：`max_static_shot_sec = 4.2`、`overexposure_luma_pct = 12.0`、`subtitle_jump_ratio = 0.06`。
   - 新增结构体 `ExportQaSubtitleJump`；`ExportQaReport` 新增：`overexposed_frames`、`peak_overexposure_pct`、`static_shot_segments`、`overexposed_segments`、`subtitle_y_jumps`。
2. [native/media/src/export_qa.cpp](../../native/media/src/export_qa.cpp)
   - 在单遍 `160×90` 解码扫描循环中实现：
     - 高光过曝检测（统计 `luma >= 245` 像素占比，触发 `OVEREXPOSED_FRAMES`）；
     - 呆板静机位检测（`mad < 6.5 && luma_delta < 10.0` 超出 `max_static_shot_sec` 且与 `freeze_segments` 重叠 `< 80%`，触发 `STATIC_SHOT_TOO_LONG`）；
     - 底区字幕垂直跳变检测（扫描底部字幕带 Y 坐标并在非硬切镜 `mad < 22.0` 时记录 `subtitle_y_jumps`，触发 `SUBTITLE_Y_JUMP`）。
3. [native/mcp/src/mcp_schemas.cpp](../../native/mcp/src/mcp_schemas.cpp) & [native/mcp/src/mcp_tools_v190.cpp](../../native/mcp/src/mcp_tools_v190.cpp)
   - `#75 verify_export_qa`：暴露上述 3 项阈值参数并输出 `repair_patches[]`（`issue_code`、`severity`、`summary`、`suggested_tool`、`arguments_hint`、`time`）。
   - `#76 view_contact_sheet`：新增 `source: "file"` + `path` 直扫 MP4/MOV、`preset: "custom" | "review_36" | "review_108"`、`count (1..108)`、`cols (1..8)`、`frames_per_sheet (1..36)`、`jpeg_quality (2..15)` 与 `output_dir`（按 `review_sheet_01.jpg..review_sheet_NN.jpg` 落盘）。
4. 自动化回归套件：
   - [native/cli/src/main.cpp](../../native/cli/src/main.cpp)：新增 `DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2`；
   - [scripts/mcp-e2e-selftest.mjs](../../scripts/mcp-e2e-selftest.mjs)：新增 `DUAL_REVIEW.contact_sheet_36_108_and_qa_repair_patches`。

---

## 2. 全量门禁实测总表

| 门禁套件 | 执行命令 | 实测结果 | 耗时 / 关键日志 |
| :--- | :--- | :--- | :--- |
| **C++20 原生自测** | `pnpm selftest` | **276 passed, 0 failed** | `SELFTEST OK` |
| **前端单元测试** | `pnpm test:unit` | **60 passed, 0 failed** | `319.34 ms` |
| **类型检查与构建** | `pnpm typecheck && pnpm build` | **0 errors** | main `256ms` / preload `12ms` / renderer `1.05s` |
| **真实 HTTP MCP E2E** | `pnpm test:mcp` | **85 passed, 0 failed** | `17.06 s`，`called=83/83 missing=none` |
| **桌面 CDP 点击级 UI E2E** | `pnpm test:ui` | **14 passed, 0 failed** | `220.46 s`，`exceptions=0 consoleErrors=0` |

---

## 3. 专项用例关键输出证据

### 3.1 C++ 原生引擎专项（`pnpm selftest`）
- `[OK] V190_WAVE1.verify_export_qa_clean_defective_and_cut_sheet - clean_score=100 bad_score=0 tail_blk=1 img=1`
- `[OK] V190_WAVE1.view_contact_sheet_and_scopes_12_hues - tiles=4 red_pct=100.000000`
- `[OK] DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2 - st=1 ox=1 sj=1 imgs108=3 files=1`
  - 验证内容：构造 `5.2s` 低运动静机位 MP4（`st=1`）、高亮过曝白屏 MP4（`ox=1`）、底区字幕垂直位置由 `0.88` 跳变至 `0.66` MP4（`sj=1`），以及 `review_36` / `review_108` 分页图板生成（`imgs108=3`）与 `output_dir` 写盘（`files=1`）。

### 3.2 真实 HTTP MCP E2E 专项（`pnpm test:mcp`）
- `[PASS] MCP.initialize_v2_0_0 — name=DirectCut title=DirectCut version=1.1.0`
- `[PASS] MCP.tools_list_83 — count=83 missing=none`
- `[PASS] V190.view_contact_sheet_timeline_and_asset — tl=47778B(728x272) asset=31498B`
- `[PASS] V190.verify_export_qa_metrics_and_cut_sheet — score=90 dim=640x360 sheet=21918B blackDet=true`
- `[PASS] DUAL_REVIEW.contact_sheet_36_108_and_qa_repair_patches — 36=36 108imgs=3 disk=true ox=true patch=true`
  - 经由真实 Streamable HTTP JSON-RPC 2.0 端点验证：`review_36` 返回 `36` 格坐标元数据、`review_108` 输出 `3` 张 Base64 JPEG 并落盘写文件（`disk=true`）、`verify_export_qa` 对过曝成片触发告警（`ox=true`）并生成结构化 `repair_patches` 返修建议（`patch=true`）。
- `[PASS] MCP.100pct_all_83_tools_called_and_passed — called=83/83 missing=none`

### 3.3 桌面端 CDP UI E2E（`pnpm test:ui`）
- 全部 14 项 UI 用例通过（含 `UI.01_boot_and_core_layout` 至 `UI.14_track_headers_full_height_scroll_alignment` 及 `UI.11_zero_console_errors_and_uncaught_exceptions`），无任何控制台报错或未捕获异常。
