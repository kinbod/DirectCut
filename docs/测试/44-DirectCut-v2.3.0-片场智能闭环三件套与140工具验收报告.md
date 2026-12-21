<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 44 · DirectCut v2.3.0 片场智能闭环三件套与 140 工具验收报告

> **结论**：**ALL 11 GATES PASS** · **版本**：`DirectCut v2.3.0` · **统一 SSOT MCP 工具**：`140`（`edit=61, studio=37, media=12, export=7, system=23`，`editPack=103`，`aliases=14`，`totalWithAliases=154`） · **作者**：方知微 (Fang Zhiwei) (@superfang119)

## 1. 全栈 11 道强制质量门禁总表

| # | 门禁命令 | 实测结果 | 关键指标 / 摘要 |
| ---: | :--- | :--- | :--- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `total=140 v2.3.0 sha256=a2520c6dfcba max_tool_json=5114B [set_ui_state] \| mcp_schemas.cpp=140/140 (ssot_full_driven=true)` |
| 2 | `node scripts/check-studio-i18n.mjs` | **PASS** | `46` files scanned, hardcoded Chinese: `0`, functional emojis: `0` |
| 3 | `node scripts/check-testid-conflicts.mjs` | **PASS** | `145` files scanned, `732` unique static `data-testid`, conflicts: `0` (verified mutually-exclusive legacy pairs: `9`) |
| 4 | `native/build/cli/Release/directcut-cli.exe --selftest` | **PASS** | `337 passed, 0 failed` (`SELFTEST OK`, 含 `V230_SMART_SET.timeline_gen_6d_ranker_quiet_shot_and_spend_eta`) |
| 5 | `native/build-studio/studio_cli/Release/directstudio-cli.exe --selftest` | **PASS** | `56/56 passed, 0 failed` (`STUDIO SELFTEST OK`, 含 `v230.quiet_shots_autofix_lint_and_6d_ranker`) |
| 6 | `pnpm test:unit` | **PASS** | `tests 113 / suites 38 / pass 113 / fail 0` (含 `spendEtaFailure.test.ts`) |
| 7 | `pnpm typecheck && pnpm build` | **PASS** | `exit=0` (`main 469ms / preload 19ms / renderer 1.71s`) |
| 8 | `pnpm mcp:check` | **PASS** | `DIRECTCUT MCP CHECK PASS (140 tools, 5 groups, 9 resources, 14 aliases)` |
| 9 | `node scripts/mcp-e2e-selftest.mjs` | **PASS** | `114 passed, 0 failed (34.06s)`；硬门禁 `called=140/140 missing=none` |
| 10 | `node scripts/ui-e2e-selftest.mjs` | **PASS** | `41 passed, 0 failed (153.83s)`；`M10 mcpTools=103 / noTelaLog=true`，`M15 inVp=true`，`M16/M17/M18 PASS`，`UI.11 exceptions=0 consoleErrors=0` |
| 11 | `node scripts/make-icon.mjs --check && node scripts/release.mjs --dry-run` | **PASS** | `icon.png/ico/icns OK`，`scanned=285 staged files, forbidden=0`，`DRY-RUN OK (v2.3.0)` |

## 2. `v2.3.0` 专项回归验证明细

### 2.1 HTTP `:47920/mcp` 专项（`V230_SMART_SET.timeline_gen_ranker_quiet_lint_and_spend_eta`）

实测输出：
`[PASS] V230_SMART_SET.timeline_gen_ranker_quiet_lint_and_spend_eta — tge=true(ops=3,apply=4->5->4) lint=true(recF=158) rankMem=true(strat=use_clean_stretch) etaFail=true(11.7->42.5,src=exact_median,cat=oom_vram) spend=true(est=$0.75)`

- **`#140 timeline_generative_edit`**：在 `V1` 上创建带空隙的两段视频片段，完整验证 `bridge_gap (plan_only)`、`extend_clip (dry_run)`、`dub_or_retake (dry_run)`、`list_ops (ops=3)` 与 `apply_take`（传入真实本地媒体路径入轨，`clips: 4 -> 5`，单次 `history undo` 精确回滚至 `4`）。
- **`#122 lint_h3_prompt`**：传入 CFG=1.0 禁用否定词（`no music, without blur`）、绑定身份 LoRA 下的过细脸部描写及短镜头超载对白，返回 `autoFixable: true`、剔除否定词后的 `fixedPrompt`、`recommendedFrames: 158`，并通过 `apply_fix: true` 直接写回目标镜头。
- **`#114 manage_takes`**：验证 6 维 `rank`（含 `cleanStretch`）、`record_pick` 自适应权重落盘，以及 `review_memory` 连续两次遇到 `identity_drift` 后判定 `recurring: true` 并自动将推荐策略升级为 `use_clean_stretch`。
- **`#135 manage_engine`**：验证 `estimate_eta (11.7s)` → `record_render_sample (42.5s)` → `estimate_eta (42.5s, source=exact_median)`；验证 `explain_failure` 识别 CUDA OOM（`category=oom_vram` 并给出修复动作按钮）。
- **`#136 manage_providers`**：在隔离临时配置文件下验证 `get_budget`、`set_budget (autoApproveWithinBudget=false)`、远端付费视频 `estimate_cost`（`5s × $0.15/s = $0.75`），结束后恢复初始策略并删除临时 provider。
- **分组与瘦身**：`MERGE_P2.http_groups_filter_and_aliases` 通过（`editPack=103 split=61/37/12/7/23 withAliases=154`）；`?compact=1` payload 从 `173,681 B` 降至 `79,531 B`（节省 **`54.2%`**）。

### 2.2 CDP 点击级 UI 专项（`M18_v23_timeline_generative_spend_eta_and_failure_card`）

实测输出：
`[PASS] M18_v23_timeline_generative_spend_eta_and_failure_card — menu=true modal=true controls=true dialogue=true feedback=true`

- 在 `stage-edit` 验证 `V1` 视频片段右键菜单出现 AI 延长与重拍/配音对嘴入口并成功打开 `modal-timeline-generative`。
- 核验 `select-v23-gen-action`、`badge-v23-eta`（实时展示预估耗时如 `~21s`）、`input-v23-gen-prompt`、`toggle-v23-gen-dry-run`、`btn-v23-gen-run`、`btn-v23-apply-take` 均正常挂载。
- 切换至 `dub_or_retake` 后动态呈现 `input-v23-gen-dialogue` 并完成 dry-run 规划反馈验证；Esc 关闭弹窗干净无残留。

## 3. 验收期间发现并闭环修复的问题

1. **桌面端 Spend Desk `providerKind` 漏传缺陷（已修复并复测通过）**
   - 现象：`apps/desktop/src/main/mcpDesktopBridge.ts` 在 `manage_providers(action="estimate_cost")` 与远端收费调用前 `spend.checkAndReserve(...)` 两处未传 `providerKind`，导致默认按 `'local'` 豁免计费与绕过预算熔断；同时 `spendDeskManager.ts` 的 `VIDEO_TOOLS` 未收录 `timeline_generative_edit` 与 `upscale_media`。
   - 修复：新增 `resolveProviderMetaForSpend(...)` 读取 `provider_kind` 或本地 provider 配置真实 `kind`/`free`，并在 `estimate_cost` 与 `checkAndReserve` 两处透传（同时豁免 `list_ops`/`apply_take`）；将 `timeline_generative_edit`、`upscale_media` 纳入 `VIDEO_TOOLS`。重建后实测 `estimate_cost=$0.75` 精准命中。
2. **测试脚本覆盖补齐**：
   - 在 `scripts/mcp-e2e-selftest.mjs` 新增隔离环境变量 `DIRECTCUT_RENDER_TIMING_PATH` / `DIRECTCUT_SPENDING_CONFIG_PATH`，防止污染用户 `%APPDATA%`。
   - 在 `scripts/ui-e2e-selftest.mjs` 新增 `M18` 并采用 `timelineLayout.ts` 轨道坐标与自动铺轨兜底，确保 `stage-edit` 空时间轴状态下也可稳定触发视频片段右键菜单。

## 4. 合规与发版预检

- `node scripts/release.mjs --dry-run` 扫描 `285` 个暂存文件，`forbidden=0`（零捆绑 Tela 二进制与大模型权重）。
- 全量新增与修改源码、文档、界面文案零违禁品牌名、零硬编码本机绝对路径。
