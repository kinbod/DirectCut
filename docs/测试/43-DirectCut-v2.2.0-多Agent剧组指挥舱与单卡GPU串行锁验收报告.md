# DirectCut `v2.2.0` — 多 Agent 剧组指挥舱与单卡 GPU 串行锁验收报告

> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **版本**：`DirectCut v2.2.0`  
> **验收日期**：`2026-12-20`  
> **验收结论**：**全部 10 大门禁一次性通过（0 failed / 0 errors / 0 conflicts / 0 forbidden）**  
> **关联架构设计**：[19-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁架构设计.md](../模块设计/19-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁架构设计.md)  
> **关联实施计划**：[16-DirectCut-v2.2.0-方案A多Agent剧组指挥舱实施计划.md](../计划/16-DirectCut-v2.2.0-方案A多Agent剧组指挥舱实施计划.md)  
> **关联升级总结**：[33-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁升级总结.md](../总结/33-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁升级总结.md)

---

## 1. 全栈 10 大门禁实测成绩总览

| # | 门禁项 | 实测命令 | 真实输出结论 | 状态 |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **SSOT Schema 与 C++ 强同步** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | `total=139 v2.2.0 sha256=8a5824b0d17e max_tool_json=5114B [set_ui_state] \| mcp_schemas.cpp=139/139 (100% synced, ssot_full_driven=true)` | PASS |
| 2 | **Studio i18n 与零 emoji 静态门禁** | `node scripts/check-studio-i18n.mjs` | `Scanned 44 files — hardcoded Chinese: 0, functional emojis: 0 (OK)` | PASS |
| 3 | **`data-testid` 零冲突门禁** | `node scripts/check-testid-conflicts.mjs` | `Scanned 143 files, 714 unique static data-testid values — conflicts: 0` | PASS |
| 4 | **C++20 核心无头自测** | `directcut-cli.exe --selftest` | `=== Summary: 336 passed, 0 failed ===` (`SELFTEST OK`, `44.2s`) | PASS |
| 5 | **C++20 制片底层自测** | `directstudio-cli.exe --selftest` | `STUDIO SELFTEST OK (55/55 passed, 0 failed)` (`5.0s`) | PASS |
| 6 | **前端/主进程单元测试** | `pnpm test:unit` | `tests 107 / suites 35 / pass 107 / fail 0` (`2.52s`) | PASS |
| 7 | **TypeScript 类型检查与生产构建** | `pnpm typecheck && pnpm build` | `tsc` 双配置 0 错误；`electron-vite build` 成功（`1.78s`，主进程 `711.15 kB`） | PASS |
| 8 | **Stdio MCP 协议探活** | `pnpm mcp:check` | `DIRECTCUT MCP CHECK PASS (139 tools, 5 groups, 9 resources, 14 aliases)` | PASS |
| 9 | **全量 HTTP MCP E2E（139/139）** | `node scripts/mcp-e2e-selftest.mjs` | `=== MCP E2E Self-Test Summary: 113 passed, 0 failed (31.91s) ===` (`called=139/139 missing=none`) | PASS |
| 10 | **真实 Electron CDP 点击级 UI E2E** | `node scripts/ui-e2e-selftest.mjs` | `=== UI E2E Self-Test Summary: 40 passed, 0 failed (150.66s) ===` (`exceptions=0 consoleErrors=0`) | PASS |

---

## 2. `v2.2.0` 关键新增能力专项验证明细

### 2.1 C++20 `DraftSession` 多沙盒防淘汰与 `#138–#139` 内核校验
- `V220_AGENT_CREW.pinned_drafts_crew_race_and_director_notes`：`exhaust=1 tokA=1 merge=1 notes=1`（验证 `kMaxDrafts=32`、全 `pinned` 抛出 `DRAFT_SLOTS_EXHAUSTED` 不死循环、`pin/unpin/owner`、`draft` 穿透调用与合并）。
- `MERGE_P2.tools_139_and_5_groups_filter`：`def=103 all=139 groups=61/36/12/7/23 aliases=153`。
- `MCP_OPT.compact_schema_cache_and_contract`：`fullB=168195 compactB=77399 savedPct=53.98%`。

### 2.2 主进程 `GpuSerialMutex` 单卡串行锁与 `AgentCrewManager` / `DirectorNoteStore` 单测
- `GpuSerialMutex` 4 项单测全绿：严格 FIFO 串行、`AbortSignal` 取消排队不阻塞后续任务、远程 `providerId` / `dryRun` / 规划动作豁免本地锁、异步 `RenderJobQueue` 轮询等待空闲后再放锁（根治 `1ms` 假锁）。
- `AgentCrewManager & DirectorNoteStore` 2 项单测全绿：软上限 `maxActiveDesks` 拦截（`MAX_CREW_DESKS_REACHED`）、角色最小权限 `?groups=...&compact=1&client=<deskId>&draft=<tok>` URL 拼装、赛马对比与合并前自动 `manage_versions(save)` 快照及败者草稿 `unpin` 清理、批注 `open → dispatched → resolved` 生命周期。

### 2.3 HTTP MCP 全覆盖 E2E 关键断言
- `V220_AGENT_CREW.desks_draft_race_gpu_lock_and_director_notes`：`agents=9 toks=true/true isolated=true merged=true gpuConc=1 notes=1` `[PASS]`。
- `MERGE_P2.http_groups_filter_and_aliases`：`editPack=103 split=61/36/12/7/23 withAliases=153` `[PASS]`。
- `MCP_OPT.http_compact_tools_list`：`fullB=168175 compactB=77399 saved=54.0% match=true` `[PASS]`。
- `MCP.100pct_all_139_tools_called_and_passed`：`called=139/139 missing=none` `[PASS]`。

### 2.4 真实 Electron CDP 点击级 UI E2E 关键断言
- `M10_edit_only_mode_isolated_process`：`mcpTools=103 noTelaLog=true`（仅剪辑模式冷启动零 Tela 探测，新增 `system` 工具保持零开销）[PASS]。
- `M15_opentv_canvas_v2_dock_quickconnect_and_bars`：`bottomBar=true selTool=true dock=true(inVp=true) mention=true quickConnect=true pages=true/true inputMode=自动->鼠标 undoRedo=true presets=true reviewModal=true`（修复 `v2.1.0` 遗留的小视口参数坞越界问题）[PASS]。
- `M16_v21_providers_series_bible_and_template_remix`：`providers=true tplCount=24 syncFeed=true remixInput=true bibleModal=true` `[PASS]`。
- `M17_v22_agent_crew_desks_annotate_and_draft_compare`：`drawer=true desks=2 tabs=true compare=true noteBadge=true` `[PASS]`。
- `UI.11_zero_console_errors_and_uncaught_exceptions`：`exceptions=0 consoleErrors=0` `[PASS]`。

---

## 3. 本轮收尾顺手修复的工程隐患

1. **`WAVE5.CLI_RPC_AND_ROOM_ROUNDTRIP` Win32 子进程句柄继承稳定性**：在 `native/cli/src/main.cpp` 为 `CreateProcessW` 显式创建可继承 `NUL` 设备句柄分别绑定 `hStdInput` / `hStdError`，并从首个 `'['` 开始解析 stdout JSON，消除外部管道包裹时继承无效 `STD_ERROR_HANDLE` 的偶发失败。
2. **清除历史硬编码本机路径**：移除 `native/cli/src/main.cpp` 第 `12346` 行写死的本机脑目录路径，改为读取 `DIRECTCUT_VISUAL_QA_DIR` 环境变量或自动清理的临时目录。
3. **TS 模块导入与 Node 22 `--experimental-strip-types` 对齐**：修正 `AgentCrewDrawer.tsx` 与 `DirectorAnnotateOverlay.tsx` 对 `agentCrewTypes` 的相对路径层级；修正 `index.ts`（`getNativeAddon`）、`mcpDesktopBridge.ts`（消除重复 `ok` 字段）、`agentCrewManager.ts`（`StudioByoaAgentInfo` 类型）及新单测的 `registerHooks` 相对 `.ts` 解析。
