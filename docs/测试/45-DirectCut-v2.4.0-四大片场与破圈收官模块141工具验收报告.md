<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 45 · DirectCut v2.4.0 四大片场与破圈收官模块 141 工具验收报告

> **结论**：**ALL 11 GATES PASS** · **版本**：`DirectCut v2.4.0` · **统一 SSOT MCP 工具**：`141`（`edit=61, studio=38, media=12, export=7, system=23`，`editPack=103`，`aliases=14`，`totalWithAliases=155`） · **作者**：方知微 (Fang Zhiwei) (@superfang119)

## 1. 全栈 11 道强制质量门禁总表

| # | 门禁命令 | 实测结果 | 关键指标 / 摘要 |
| ---: | :--- | :--- | :--- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `total=141 v2.4.0 sha256=ab88f159296c max_tool_json=5114B [set_ui_state] \| mcp_schemas.cpp=141/141 (100% synced, ssot_full_driven=true)` |
| 2 | `node scripts/check-studio-i18n.mjs` | **PASS** | `49` files scanned, hardcoded Chinese: `0`, functional emojis: `0` |
| 3 | `node scripts/check-testid-conflicts.mjs` | **PASS** | `148` files scanned, `764` unique static `data-testid`, conflicts: `0` (verified mutually-exclusive legacy compat pairs: `9`) |
| 4 | `native/build/cli/Release/directcut-cli.exe --selftest` | **PASS** | `338 passed, 0 failed` (`SELFTEST OK`, 含 `V240_FINALE_SUITE.interchange_color_bgm_blocking2d_overnight_sizzle_ssrf — ex=1 grade=1 bgm=1 s2d=1 ov=1 preset=1 sz=1`) |
| 5 | `native/build-studio/studio_cli/Release/directstudio-cli.exe --selftest` | **PASS** | `57/57 passed, 0 failed` (`STUDIO SELFTEST OK`, 含 `v240.blocking2d_coverage12_overnight_and_sizzle`) |
| 6 | `pnpm test:unit` | **PASS** | `tests 122 / pass 122 / fail 0`（含 `v24OvernightAndSizzle.test.ts`） |
| 7 | `pnpm typecheck && pnpm build` | **PASS** | `exit=0`（`tsc` 零错误，`vite build 1.77s`） |
| 8 | `pnpm mcp:check` | **PASS** | `DIRECTCUT MCP CHECK PASS (141 tools, 5 groups, 9 resources, 14 aliases)` |
| 9 | `node scripts/mcp-e2e-selftest.mjs` | **PASS** | `115 passed, 0 failed (33.62s)`；硬门禁 `called=141/141 missing=none` |
| 10 | `node scripts/ui-e2e-selftest.mjs` | **PASS** | `42 passed, 0 failed (161.51s)`；`M10 mcpTools=103 / noTelaLog=true`，`M19 PASS`，`UI.11 exceptions=0 consoleErrors=0` |
| 11 | `node scripts/make-icon.mjs --check && node scripts/release.mjs --dry-run` | **PASS** | `icon.png/ico/icns OK`，`scanned=285 staged files, forbidden=0`，`DRY-RUN OK (v2.4.0)` |

## 2. `v2.4.0` 专项回归验证明细

### 2.1 HTTP `:47920/mcp` 专项（`V240_FINALE.blocking2d_overnight_color_bgm_sizzle_interchange_presets`）

实测输出：
`[PASS] V240_FINALE.blocking2d_overnight_color_bgm_sizzle_interchange_presets — b2d=true cov=true(n=12,e=4,cut=true) ov=true presets=true(n=5) grade=true(m=2) bgm=true(loops=4,outro=1.2) ex=true(zip=43081) sizzle=true(luma=29.7,ssrf=true/true)`

- **`#127 manage_stage3d`**：`compile_blocking_2d` 正确编译 `8m×8m` 双人俯视站位为包含 `screen-left`/`screen-right` 与景深层次的正向提示词；`list_coverage_plans` 返回精确 `12` 套方案；`apply_coverage_plan` 自动扇出分镜、`cutToNext` 与 `4` 条画布连边（经 `get_canvas_graph` 核验）。
- **`#117 batch_render_shots`**：在隔离 `DIRECTCUT_OVERNIGHT_STATE_PATH` 下完整通过 `plan_overnight`、`start_overnight(dryRun=true, preventSleep=true)`、`overnight_status`、`dailies_report` 与 `apply_dailies_winners` 全流程。
- **`#136 manage_providers`**：`list_presets` 返回 `5` 套快速预设且 `zeroBundledWeights === true`。
- **`#19 set_grade`**：在暖橙/冷蓝两个真实合成 MP4 片段上执行 `auto_match_timeline(strength=0.8)`（`matched_count=2`）与 `toggle_as_shot`（`as_shot` ↔ `matched` 零损往返）。
- **`#27 auto_edit`**：用 `2.5s` 音频铺满 `8.0s` 主轨（`fit_bgm_bars, bpm=120, beats_per_bar=4, outro_fade_sec=1.2`），生成 `4` 段小节对齐循环片段且末段 `fade_out=1.2s`。
- **`#29 export`**：`fcp7_xml` 包含 `<xmeml version="4">`；`edl` 包含 `TITLE:`、`FCM:` 与 `001` 事件；`interchange_zip` 产出 `43,081 B` 合法 ZIP，经 `tar -tf` 验证包含 `project.fcpxml`、`project_fcp7.xml`、`project.edl` 与 `README.txt`。
- **`#141 build_website_sizzle`**：离线产品 HTML 真实提取标题与 `#e11d48` 主色且零脚本泄露、零虚构卖点；`one_click` 铺出多轨宣传片时间轴并经 `get_frame(1.5s)` 校验非黑帧（`meanLuma=29.7`）；`http://127.0.0.1:9999/internal` 与 `http://169.254.169.254/latest/meta-data/` 均被 SSRF 守卫拒绝。
- **分组与瘦身**：`MERGE_P2.http_groups_filter_and_aliases` 通过（`editPack=103 split=61/38/12/7/23 withAliases=155`）；`?compact=1` payload 从 `179,288 B` 降至 `81,623 B`（节省 **`54.5%`**）。

### 2.2 CDP 点击级 UI 专项（`M19_v24_2d_blocking_sizzle_overnight_and_interchange`）

实测输出：
`[PASS] M19_v24_2d_blocking_sizzle_overnight_and_interchange — sizzle=true blocking2d=true overnight=true colorMatch=true interchange=true noOverflow=true`

- **开始页 → Website Sizzle**：真实点击 `btn-v24-open-website-sizzle` 打开两步弹窗，验证 Step 1 表单控件并点击规划进入 Step 2（`row-v24-sizzle-act-1` 与 `btn-v24-sizzle-assemble` 就绪）后安全关闭。
- **编排 → 3D 预演 → 2D 俯视走位**：点击 `btn-v24-toggle-blocking-2d` 展开 `panel-v24-blocking-2d`，验证 `8m×8m` SVG 走位图、12 套场记机位覆盖下拉切换与同步/扇出按钮。
- **制片 → Overnight Batch Hunt**：点击 `btn-v24-open-overnight-hunt` 打开 `modal-v24-overnight-hunt`，核验变体滑杆、防休眠开关与晨报视图切换并安全关闭。
- **剪辑台与交付页**：在 `inspector-tab-adjust` 核验 `btn-v24-auto-match-color` 与 `btn-v24-toggle-as-shot`；在交付导出视图核验 `export-fmt-fcp7`、`export-fmt-edl` 与 `export-fmt-interchange-zip`。全程 `1280×800` 零水平溢出、四主题对比度达标、`exceptions=0 consoleErrors=0`。

## 3. 验收期间发现并闭环修复的问题

1. **E2E 测试 `DIRECTCUT_OVERNIGHT_STATE_PATH` 环境隔离遗漏（已修复并复测通过）**
   - 现象：`mcp-e2e-selftest.mjs` 第 2 轮运行因固定 `batchId` 命中用户本机持久化的 `overnight-batches.json` 而抛出重复批次异常（`ov=false`）。
   - 修复：在 `scripts/mcp-e2e-selftest.mjs` 与 `scripts/ui-e2e-selftest.mjs` 中为隔离测试进程补充 `DIRECTCUT_OVERNIGHT_STATE_PATH` 环境变量指向临时缓存目录，并改用时间戳唯一 `ovBatchId`；同时清理首轮遗留测试记录。复测 `115/115` 稳定全绿。
2. **E2E 测试脚本契约对齐**：
   - `mcp-e2e-selftest.mjs` 中 `decodePngRgba` 读取 `.data` 字段、`apply_coverage_plan` 边数量经 `get_canvas_graph` 核验；
   - `ui-e2e-selftest.mjs` `M19` 对齐两步式弹窗（Step 1 → Step 2，`row-v24-sizzle-act-1`）与检视器真实页签 `inspector-tab-adjust`。

## 4. 合规与发版预检

- `node scripts/release.mjs --dry-run` 扫描 `285` 个暂存文件，`forbidden=0`（零捆绑 Tela 二进制与大模型权重）。
- 全部新建与修改源码、文档、界面文案零违禁商业云名称、零硬编码本机绝对路径，新建源码文件版权抬头一致。
