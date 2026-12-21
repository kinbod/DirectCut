# DirectCut `v2.2.0` — 方案 A（原生多 Agent 剧组指挥舱）详细实施计划

> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **版本目标**：`v2.2.0`  
> **当前状态**：已完成全栈 10 大门禁验收（见 [43 号验收报告](../测试/43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md)）  
> **关联架构设计**：[19-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁架构设计.md](../模块设计/19-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁架构设计.md)

---

## 1. 目标与成功标准

把 Orca 最核心的「多 Agent 并行工位 + 可视化批注闭环 + 编排调度」以**视频原生、零冗余依赖**的方式集成进 `DirectCut v2.2.0`，同时补齐 Orca 不具备的 **单卡 GPU 独占串行锁**，达成以下量化指标：

1. **多工位真并行**：单窗口内支持同时运行最多 `4` 个角色化本地 CLI 工位（复用现有 9 款 BYOA CLI 探测，零 `node-pty` 依赖），每个编辑/赛马工位自动绑定独立且防淘汰（`pinned`）的 `?draft=<token>` 沙盒；
2. **单卡 0 OOM**：所有重 GPU MCP 工具（含带 `?draft=` 的调用）与导出队列强制走 `GpuSerialMutex` 统一串行排队，底栏实时可视、支持随时取消排队；
3. **导演批注闭环**：在播放器帧、时间轴片段、分镜卡片或 Draft Diff 上按 `C` 写修改意见，一键打包注入对应工位执行，并同步开放 `#139 manage_director_notes` MCP；
4. **零退化与低膨胀**：SSOT MCP 工具从 `137 → 139`（仅增 `#138 manage_agent_crew` 与 `#139 manage_director_notes`），`Edit-Only` 模式仍保持 `0` 冷启动探测，安装包体积增幅 `< 1 MB`。

---

## 2. 原子任务分解清单（待审核通过后依次执行）

### Phase 1 · 底座引擎（多工位管理 + 单卡 GPU 串行锁 + C++ `DraftSession` 加固）
- [x] **T1.1（C++ 内核）**：在 `native/mcp/src/mcp_engine.cpp` / `.hpp` 将 `kMaxDrafts` 扩容至 **`32`**，为 `DraftSession` 增加 `pinned` 标记与 `draft_session(action='pin'|'unpin'|'owner')`，全 `pinned` 时显式抛 `DRAFT_SLOTS_EXHAUSTED` 防死循环；补充 `V220_AGENT_CREW.pinned_drafts_crew_race_and_director_notes` 断言并通过 `directcut-cli --selftest`（`336/336`）。
- [x] **T1.2（主进程 GPU 锁）**：新建 `apps/desktop/src/main/gpuSerialMutex.ts`，实现 FIFO 异步互斥队列、可取消 `AbortSignal`、超时看门狗、`waitForNativeRenderIdleIfNeeded()` 异步渲染真锁、远程 `providerId` 豁免与实时状态广播；接入 `exportQueue.ts`、`studioBridge.ts` 与 `mcpServer.ts` 全量 `gpuLockGate`（强制覆盖带 `draftToken` 的调用）。
- [x] **T1.3（多工位引擎）**：新建 `apps/desktop/src/shared/agentCrewTypes.ts` 与 `apps/desktop/src/main/studio/agentCrewManager.ts`，支持 `Map<deskId, CrewDeskSession>`（默认上限 `4` 个活跃工位），按角色自动拼装 `?groups=...&compact=1&client=<deskId>[&draft=<tok>]`，支持 `needs_you` 挂起检测与精准进程树 `taskkill`；保留旧 `byoaAgents.ts` 兼容包装。
- [x] **T1.4（单测验证）**：新建 `apps/desktop/src/main/__tests__/gpuSerialMutex.test.ts` 与 `agentCrewAndNotes.test.ts`，覆盖双工位 FIFO 抢锁排队、取消排队、异步渲染等待归零、工位上限与 Draft 合并快照释放（`pnpm test:unit` `107/107` 全绿）。

### Phase 2 · SSOT MCP 扩展（`137 → 139`）与导演批注数据层
- [x] **T2.1（导演批注存储）**：新建 `apps/desktop/src/main/directorNoteStore.ts`，实现时间码/镜头/Diff 三类锚点批注 CRUD、按工位打包格式化 Prompt 与状态流转（`open → dispatched → resolved`）。
- [x] **T2.2（SSOT Schema 与代码生成）**：在 `schemas/mcp-tools.ssot.json` 登记 `#138 manage_agent_crew` 与 `#139 manage_director_notes`，升版 `2.2.0`，通过 `codegen-mcp-schema.mjs --check --strict-cpp`（`139/139 synced`）；在 `mcpServer.ts` / `mcpDesktopBridge.ts` 接入桌面端委托执行。
- [x] **T2.3（MCP 全覆盖 E2E）**：扩展 `scripts/mcp-e2e-selftest.mjs` 断言 `called=139/139 missing=none`，实测 `manage_agent_crew`、`manage_director_notes`、并发 `?draft=` 写隔离与 `gpu_lock_status`（`113/113` 全绿，`31.91s`）。

### Phase 3 · 桌面 UI（`AgentCrewDrawer` + `Shift+C` 导演批注 + 赛马合并）
- [x] **T3.1（Preload & IPC）**：在 `src/preload/index.ts`、`index.d.ts` 与 `src/main/index.ts` 暴露 `window.directCutCrew` IPC（工位 CRUD、事件流订阅、GPU 锁状态流、批注 CRUD 与一键派发）。
- [x] **T3.2（剧组抽屉 UI）**：新建双栏 `AgentCrewDrawer.tsx`（`ByoaDirectorDrawer.tsx` 包装转发），支持左侧工位列表 + 右侧「对话流 / Diff 变更 / 原始日志」三页签 + 顶部草稿对比与合并前自动 `manage_versions(save)` 快照保护，遵循 4 主题对比度、48px 顶栏避让与 i18n（`check-studio-i18n` `0/0`）。
- [x] **T3.3（导演批注交互）**：新建 `DirectorAnnotateOverlay.tsx`，采用 **`Shift+C`**（非输入焦点）+ 显式按钮 `btn-open-director-annotate` 弹出轻量批注框，在抽屉底栏显示待发角标并支持一键打包发送；同步联动 `StatusBar` `statusbar-gpu-lock` 空闲隐藏胶囊。
- [x] **T3.4（UI 自动化验收）**：扩展 `scripts/ui-e2e-selftest.mjs` 新增 `M17_v22_agent_crew_desks_annotate_and_draft_compare` 并修复 `M15` `NodeParamDock` 真实 DOM 视口硬钳制，实测 `40/40` 全绿（`M15 inVp=true`、`M17` PASS、`exceptions=0 consoleErrors=0`）。

### Phase 4 · 回归验证与文档收口
- [x] **T4.1（协议与无头自测）**：通过 `directcut-cli --selftest`（`336/336`）、`directstudio-cli --selftest`（`55/55`）、`mcp:check`（`139/5/9/14`）与 `test:mcp`（`113/113`, `called=139/139`）；同时清除了 `main.cpp` 中历史硬编码本机路径并修复了 Win32 `CreateProcessW` `hNul` 可继承句柄。
- [x] **T4.2（文档与打包干跑）**：归档 `42`/`43` 测试报告与 `33` 总结，同步四语 `README` / `INDEX.md` / `AI_AGENT_GUIDE.md` / `AGENTS.md` / 仓内 Skills，跑通 `make-icon --check` 与 `release:dry-run`。

---

## 3. 已落地的 3 项拍板决策

1. **优先适配的本地 CLI 梯队**：底层 9 款 CLI 探测全保留，重点打磨 **Codex CLI + Claude Code + Antigravity CLI**；
2. **默认并发工位上限**：桌面 UI 默认允许同时活跃 **`4`** 个工位（单卡显存任务仍由 `GpuSerialMutex` 严格串行）；
3. **赛马草稿合并策略**：点击「合并入主时间轴」时，默认先调 `manage_versions(save)` 自动留一份合并前快照，支持一键回滚。
