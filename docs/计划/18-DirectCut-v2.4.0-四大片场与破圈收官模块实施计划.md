# 18 · DirectCut v2.4.0 四大片场与破圈收官模块实施计划

> **版本**：`DirectCut v2.4.0`  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)  
> **目标**：在 `v2.3.0` 基线上无损扩充四大片场与破圈能力，SSOT 升至 `141/141` 工具，全面保持 100% AI 可控与全栈双轨门禁通过。

---

## 1. 分波次实施分解

### Wave 1：独立模块并行实现（已完成）
- `main-overnight-24`：新建 `overnightSizzleTypes.ts`、`overnightHuntManager.ts`、`websiteSizzleFetcher.ts` 及 `v24OvernightAndSizzle.test.ts`（9/9 passed）。
- `cpp-core-24`：新建 `interchange_exporter.{hpp,cpp}`（FCP 7 XML / CMX3600 EDL / Interchange ZIP / 色彩中值匹配 / BGM 4 拍小节线规划）。
- `cpp-studio-24`：新建 `blocking_and_sizzle.{hpp,cpp}`（8m×8m 2D 走位 / 12 套机位覆盖 / 夜间规划与晨报 / Website Sizzle 5 幕提取 / 5 套算力预设）及 `directstudio-cli` 第 57 项自测。
- `ui-v24`：新建 `Stage2DBlockingPanel.tsx`、`WebsiteSizzleModal.tsx`、`OvernightHuntModal.tsx` 及 `i18nStudio.ts` 对称 130 组 `v24*` 词条。

### Wave 2：全栈集成与基础门禁（当前波次）
1. 架构设计与实施计划文档落盘及索引更新；
2. `schemas/mcp-tools.ssot.json` 升版 `2.4.0`（`141` 工具）并运行 `codegen-mcp-schema.mjs --write`；
3. 更新 `native/CMakeLists.txt`、`native/core/CMakeLists.txt`、`native/studio/CMakeLists.txt` 并核查 `room_io.cpp` 与 `studio_types.cpp`；
4. 接线 C++ MCP 路由（`#19` / `#27` / `#29` / `#117` / `#127` / `#136` / `#141`）与 `directcut-cli` `V240_FINALE_SUITE` 自测；
5. 更新版本号与硬编码工具计数锚点（`2.4.0` / `141` / `38` / `155`），完成 `mcpDesktopBridge.ts` 拦截增强及 5 处 Renderer UI 入口挂载与四语词条；
6. 严格串行编译（`directstudio-cli` → `directcut-cli` → `directcut_core.node`）并通过 7 项基础验证门禁。

### Wave 3：全量 E2E 验收与文档归档（后续波次）
- 扩充 `scripts/mcp-e2e-selftest.mjs` 与 `scripts/ui-e2e-selftest.mjs` 覆盖 `v2.4.0` 全部新增路由与 UI 交互路径；
- 执行全量 HTTP MCP E2E（141/141 全调用）与 CDP 点击级 UI 验收（零异常、四主题零溢出）；
- 归档 `docs/测试/` 与 `docs/总结/` 验收报告。

---

## 2. 验收门禁清单（Wave 2）

| 序号 | 检查项 | 目标 |
| --- | --- | --- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | `141/141 synced` |
| 2 | `node scripts/check-studio-i18n.mjs` | `0 hardcoded Chinese, 0 functional emojis` |
| 3 | `node scripts/check-testid-conflicts.mjs` | `0 conflicts` |
| 4 | `directstudio-cli.exe --selftest` | `57/57 passed` |
| 5 | `directcut-cli.exe --selftest` | `0 failed, SELFTEST OK` |
| 6 | `pnpm test:unit && pnpm typecheck && pnpm build` | 零错误通过 |
| 7 | `pnpm mcp:check` | `141 tools, 5 groups, 9 resources, 14 aliases` |
