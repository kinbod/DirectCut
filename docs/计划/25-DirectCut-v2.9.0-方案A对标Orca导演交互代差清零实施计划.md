# DirectCut `v2.9.0` — 方案 A：对标 Orca 导演交互代差清零实施计划

> **关联架构设计**：[31-DirectCut-v2.9.0-方案A对标Orca导演交互代差清零架构设计.md](../模块设计/31-DirectCut-v2.9.0-方案A对标Orca导演交互代差清零架构设计.md)  
> **目标版本**：`DirectCut v2.9.0`（SSOT 维持 `146` 工具零膨胀）  
> **实施策略**：4 阶段原子递进，每阶段结束即时过静态门禁与单测，末阶段跑全量双轨自测。

---

## Phase 1：主进程底座升级（队列、真续聊、变更卡、ROI 落盘与导演记忆）

- **任务 1.1**：扩展 `apps/desktop/src/shared/agentCrewTypes.ts`（`DirectorAnnotationShape`、`NormalizedRoiBox`、`CrewQueuedPrompt`、`CrewTurnSummary`、`CrewMemorySnapshot`、`CrewMemoryProposal`、`CrewInboxItem`），严格向后兼容。
- **任务 1.2**：新建纯 Node 22 零依赖模块 `apps/desktop/src/main/studio/crewMemoryStore.ts`，实现全局/项目双层 `CREW_MEMORY.md` 原子读写、提案队列（`propose` / `accept` / `reject`）、2400 字裁剪注入与 `none` 隔离模式。
- **任务 1.3**：升级 `apps/desktop/src/main/directorNoteStore.ts`：
  - 支持 `annotations` 归一化校验、自动计算联合 `roi`、`frameDataUrl` 落盘 PNG 得 `annotatedFramePath`；
  - 升级 `formatDispatchPrompt()` 输出精确 `roi=[x,y,w,h]` 与 `annotated_image` 路径提示。
- **任务 1.4**：升级 `apps/desktop/src/main/studio/agentCrewManager.ts`：
  - 忙碌态自动入队 `queuedPrompts`、`flushQueue` 合并、`clearQueue`/`removeQueuedPrompt` 与回合完成自动出队续跑；
  - 解析 `session_id` 实现 `claude --resume` / `codex exec resume` 多轮续聊及失效回退；
  - 回合前后 `captureProjectMetrics()` 生成 `CrewTurnSummary` 变更卡；
  - `resolveNeedsYou` 支持 `replyText` 并真实续跑；注入 `CREW_MEMORY.md` 与可选会话轻持久化。
- **Phase 1 验收**：扩展 `apps/desktop/src/main/__tests__/agentCrewAndNotes.test.ts` 覆盖上述 4 项核心行为，纯 Node 单测全绿。

---

## Phase 2：SSOT 零膨胀扩展、IPC 桥接与 MCP E2E

- **任务 2.1**：更新 `schemas/mcp-tools.ssot.json` 中 `#138 manage_agent_crew` 与 `#139 manage_director_notes` 的 action/字段定义（工具总数维持 `146`），运行 `node scripts/codegen-mcp-schema.mjs --write && --check --strict-cpp`。
- **任务 2.2**：打通 `apps/desktop/src/main/mcpDesktopBridge.ts`、`apps/desktop/src/main/index.ts` 与 `apps/desktop/src/preload/index.ts`/`index.d.ts` 新 IPC 与 MCP 动作（含统一 `getInbox()` 与 `captureCurrentFrame()`）。
- **任务 2.3**：更新 `scripts/mcp-e2e-selftest.mjs` 新增 `V290_ORCA_PARITY` 断言组（覆盖画面 ROI 批注、队列排队/合并、行内回复 `needs_you`、导演记忆提案与确认落盘、`list_inbox`）。
- **Phase 2 验收**：若 C++ 同步了 SSOT 生成头文件，串行编译 `directcut-cli` & `directcut_core.node`，通过 `pnpm selftest`、`pnpm mcp:check` 与 `pnpm test:unit`。

---

## Phase 3：桌面 UI 交互落地（画圈标注、收件箱浮层、队列/变更卡/记忆页签）

- **任务 3.1**：升级 `apps/desktop/src/renderer/src/studio/components/DirectorAnnotateOverlay.tsx`：
  - 自动截取当前渲染帧（或选中镜头帧）作为底图；
  - 实现纯 Canvas 2D 矢量标注工具条（矩形框 / 画圈 / 箭头 + 3 色 + 撤销/清空）与实时 ROI 显示，保存合成带标注 PNG。
- **任务 3.2**：新增 `apps/desktop/src/renderer/src/studio/components/CrewInboxPopover.tsx` 并挂载至 `StatusBar.tsx` 的 `BYOA` 芯片红点徽章（不新增状态栏宽按钮，保证 `1280×800` 零溢出），支持 `Ctrl+F` 搜索过滤、卡片行内文字回复续跑、批注一键派发与记忆提案一键接受/拒绝。
- **任务 3.3**：升级 `apps/desktop/src/renderer/src/studio/components/AgentCrewDrawer.tsx`：
  - 显示排队消息胶囊条（支持删除与「合并为下一轮」）；
  - 对话流每回合末尾渲染可折叠「回合变更卡（Turn Summary Card）」并支持跳转时间码/Diff；
  - 新增第 4 页签 `记忆（Memory）` 直编全局与项目双层 `CREW_MEMORY.md`；
  - 全量中英文词条写入 `i18nStudio.ts`（严格过 `check-studio-i18n` 0 硬编码中文、0 功能 emoji）。

---

## Phase 4：全栈双轨验收、文档沉淀与交付准备

- **任务 4.1**：在 `scripts/ui-e2e-selftest.mjs` 新增 `M24_v29_orca_parity_video_notes_queue_inbox_memory` 点击级 CDP 自动化用例（实测：打开 `Shift+C` 画框标注保存 → 状态栏红点展开 `CrewInboxPopover` 行内回复/搜索 → 抽屉排队胶囊、回合变更卡与 `Memory` 页签编辑保存 → 1280×800 零溢出 & 四主题对比度）。
- **任务 4.2**：跑通全部双轨门禁：`codegen-mcp-schema --check --strict-cpp`、`check-studio-i18n`、`check-testid-conflicts`、`pnpm selftest`、`pnpm test:unit`、`pnpm typecheck && pnpm build`、`pnpm mcp:check`、`pnpm test:mcp`、`pnpm test:ui`、`pnpm release:dry-run`。
- **任务 4.3**：归档验收报告（`docs/测试/`）与升级总结（`docs/总结/`），同步更新所有 `INDEX.md`，提请用户确认是否升版发布 `v2.9.0`。
