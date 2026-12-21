<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 17 · DirectCut v2.3.0 片场智能闭环三件套实施计划

> **状态**：已完成验收 · **目标版本**：`v2.3.0`（SSOT `140` 工具 / 5 分组 `edit[61]/studio[37]/media[12]/export[7]/system[23]` / 9 Resources / 14 兼容别名）

## 1. 阶段拆解

| 阶段 | 内容 | 负责与交付物 | 状态 |
| :--- | :--- | :--- | :--- |
| Wave 1 · UI 组件 | `FailureExplainCard`、`TimelineGenerativeModal`、视频片段/缺口右键菜单入口、48 个 `v23*` i18n 键 | `ui-gen` | [x] 已完成 |
| Wave 1 · C++ 内核 | `take_ranker` 6 维排分与权重更新、静默镜头剥离、`lint_h3_prompt` 自动修复、`manage_takes` 扩展、`studio_cli` 自测 | `cpp-studio` | [x] 已完成 |
| Wave 1 · 预算与 ETA | `spendDeskTypes`、`renderFailureExplainer`、`spendDeskManager`、`renderEtaPredictor` 与单元测试 | `spend-eta` | [x] 已完成 |
| Wave 2 · 全栈集成 | SSOT `2.3.0`（`140` 工具）生成、`CMake` 注册、`extra_fields` 持久化、`#140 timeline_generative_edit` 与 `#134–#136` C++ 桥接、Electron 主/预加载/渲染层接线、版本锚点更新、Spend Desk `providerKind` 透传修复与 `VIDEO_TOOLS` 计费分类补齐 | `integrator` | [x] 已完成 |
| Wave 3 · 独立验收 | 更新 `mcp-e2e-selftest.mjs` 与 `ui-e2e-selftest.mjs`（`V230_SMART_SET` & `M18`）、11 道全栈强制门禁实测全绿、文档与四语索引收口（详见 [测试 44](../测试/44-DirectCut-v2.3.0-片场智能闭环三件套与140工具验收报告.md)） | `qa-v23` | [x] 已完成 |

## 2. 核心门禁清单

- [x] `node scripts/codegen-mcp-schema.mjs --check --strict-cpp`（`140/140`, `ssot_full_driven=true`）
- [x] `node scripts/check-studio-i18n.mjs`（`0` 硬编码中文、`0` 功能 emoji）
- [x] `node scripts/check-testid-conflicts.mjs`（`732` unique `data-testid`, `0` 冲突）
- [x] `directcut-cli.exe --selftest`（`337/337`, `SELFTEST OK`）
- [x] `directstudio-cli.exe --selftest`（`56/56`, `STUDIO SELFTEST OK`）
- [x] `pnpm test:unit`（`113/113`, `38` suites）
- [x] `pnpm typecheck && pnpm build`（`exit=0`, Renderer `1.71s`）
- [x] `pnpm mcp:check`（`140 tools, 5 groups, 9 resources, 14 aliases`）
- [x] `node scripts/mcp-e2e-selftest.mjs`（`114/114`, `called=140/140 missing=none`）
- [x] `node scripts/ui-e2e-selftest.mjs`（`41/41`, `M18` PASS, `exceptions=0, consoleErrors=0`）
- [x] `node scripts/make-icon.mjs --check && node scripts/release.mjs --dry-run`（`DRY-RUN OK (v2.3.0)`, `forbidden=0`）
