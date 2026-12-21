# DirectCut `v2.2.0` — 多 Agent 剧组指挥舱与单卡 GPU 串行锁升级总结

> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **版本**：`DirectCut v2.2.0`  
> **完成日期**：`2026-12-20`  
> **关联设计**：[19-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁架构设计.md](../模块设计/19-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁架构设计.md)  
> **关联计划**：[16-DirectCut-v2.2.0-方案A多Agent剧组指挥舱实施计划.md](../计划/16-DirectCut-v2.2.0-方案A多Agent剧组指挥舱实施计划.md)  
> **关联验收**：[43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md](../测试/43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md)

---

## 1. 核心交付一览

`DirectCut v2.2.0` 以**零新增原生依赖**（不引入 `node-pty` 与内置 Git）落地 **方案 A：原生多 Agent 剧组指挥舱**，完整打通视频原生多工位并发协同、单卡显存安全防撞与导演级批注闭环：

1. **多工位并行编排引擎（`agentCrewManager.ts` + `agentCrewTypes.ts`）**：
   - 将原 `byoaAgents.ts` 全局单例平滑演进为 `Map<deskId, CrewDeskSession>`（默认软上限 `4` 个活跃工位，完整保留 9 款本地 CLI 探测与旧接口兼容）；
   - 按角色自动注入最小权限协议 URL（`?groups=...&compact=1&client=<deskId>[&draft=<tok>]`），支持 `needs_you` 挂起提醒与单工位精准进程树 `taskkill`；
   - 重点打磨 **Codex CLI / Claude Code / Antigravity CLI** 三大梯队。
2. **主进程统一单卡 GPU 独占串行锁（`gpuSerialMutex.ts`）**：
   - 对 Tela 生图/生视频/超分/精修、DirectML 重度推理与 `DesktopExportQueue` 导出实行严格 FIFO 串行调度，覆盖 `mcpServer.ts`（不绕过 `draftToken`）、`studioBridge.ts` 与 `exportQueue.ts` 全入口；
   - 新增 `waitForNativeRenderIdleIfNeeded()` 轮询等待异步 `RenderJobQueue` 归零后放锁，根治 `1ms` 假锁；
   - 远程 `providerId` / `dryRun` / 规划动作自动豁免本机锁；`StatusBar` 的 `statusbar-gpu-lock` 胶囊空闲隐藏、排队/持锁时高亮。
3. **C++20 `DraftSession` `pin/unpin` 扩容与赛马 A/B 合并**：
   - `kMaxDrafts` 扩至 **`32`**，LRU 淘汰仅回收 `!pinned` 槽位，全 `pinned` 时显式抛 `DRAFT_SLOTS_EXHAUSTED`；
   - 支持双工位草稿对比与合并前默认自动调 `manage_versions(save)` 保留防后悔快照。
4. **导演批注闭环（`directorNoteStore.ts` + `DirectorAnnotateOverlay.tsx`）**：
   - 支持时间码/镜头/Diff 三类锚点，快捷键采用 **`Shift+C`**（非输入焦点）+ 显式按钮 `btn-open-director-annotate`，避免与单键剪辑热键冲突；
   - 完整实现 `open → dispatched → resolved` 批注生命周期与一键打包派发。
5. **SSOT MCP 工具面精准演进（`137 → 139`）**：
   - 仅新增 **`#138 manage_agent_crew`** 与 **`#139 manage_director_notes`**（均归属 `system` 分组，`edit[61]/studio[36]/media[12]/export[7]/system[23]`，含 14 兼容别名 `= 153`）；
   - `?compact=1` 仍保持 **`54.0%`** 瘦身率（`168,175 B → 77,399 B`），`Edit-Only` 模式保持零冷启动 Tela 探测（`103` 工具）。

---

## 2. 顺手根治的 3 个基线与工程问题

- **修复 `v2.1.0` 遗留 `M15` 参数坞小视口越界**：`NodeParamDock.tsx` 增加 `dockRef` + `useLayoutEffect` 真实 DOM 边界钳制，CDP `M15` 达标 `dock=true(inVp=true)`。
- **加固 Win32 `directcut-cli rpc` 子进程句柄继承**：在 `native/cli/src/main.cpp` 使用可继承 `NUL` 设备句柄绑定 `hStdInput/hStdError`，并兼容前置日志干扰，使 `WAVE5.CLI_RPC_AND_ROOM_ROUNDTRIP` 在任何重定向管道下稳定通过。
- **清除遗留硬编码本机路径**：移除 `native/cli/src/main.cpp` 第 `12346` 行的历史绝对路径，改用 `DIRECTCUT_VISUAL_QA_DIR` 环境变量或自动清理临时目录。

---

## 3. 验收与后续演进

- 本版本全部 **10 大双轨门禁**（SSOT、i18n、`data-testid`、`selftest 336/336`、`studio:selftest 55/55`、`test:unit 107/107`、`typecheck & build`、`mcp:check 139/5/9/14`、`test:mcp 113/113 [called=139/139]`、`test:ui 40/40 [exceptions=0 consoleErrors=0]`）一次性全绿。
- 后续若需进一步拓展多卡并行调度、真机双 CLI 长时间实战录屏或远程工位协作，将在 `v2.3+` 路线中继续演进。
