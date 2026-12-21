<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 48 · DirectCut v2.4.0 模型下载管理与全链路断点续传验收报告

> **结论**：**ALL 11 GATES PASS（零回归、零本机路径泄漏、零控制台报错）** · **版本**：`DirectCut v2.4.0` · **统一 SSOT MCP 工具**：`141`（`edit=61, studio=38, media=12, export=7, system=23`，`aliases=14`） · **作者**：方知微 (Fang Zhiwei) (@superfang119)

---

## 1. 升级范围与架构总览

本次升级针对 DirectCut 的**两套模型下载链路**与 C++ 原生模型下载器统一落地**完整下载队列管理**与**全链路 HTTP Range `.part` 断点续传**，同时保持 `DIRECTCUT_EDIT_ONLY=1` 仅剪辑模式零 Tela 探测不变量：

| # | 模块 | 关键文件 | 核心能力 |
| ---: | :--- | :--- | :--- |
| 1 | 通用下载引擎加固 | `apps/desktop/src/shared/telaEngineTypes.ts`、`apps/desktop/src/main/telaDownloadEngine.ts`、`apps/desktop/src/main/telaEngineManager.ts`、`apps/desktop/src/main/index.ts` | `DownloadTask['kind']` 扩展 `'local_ai_model'`，`DownloadQueueState` 新增 `failedCount` / `completedCount`；新增 `resolveTaskUrl` 钩子支持暂停或失败后切换官方/镜像源动态刷新 URL 并基于既有 `.part` 发起 HTTP Range 续传；`enqueue()` 自动复用同 `id`/同 `targetPath` 的 `paused`/`failed` `.part` 与分块进度；处理 `HTTP 416`（已满字节直接校验 SHA-256，坏块自动清零重下一次）；支持异常退出孤儿 `downloading`/`verifying` 自愈为 `paused`；新增 `pauseAll()`、`resumeAll()`、`removeTask(taskId, { deletePart })` 并广播队列刷新 |
| 2 | 本地剪辑模型队列与 C++ 断点续传 | `apps/desktop/src/main/modelManager.ts`、`apps/desktop/src/shared/desktopContracts.ts`、`apps/desktop/src/shared/telaIpcTypes.ts`、`apps/desktop/src/preload/index.ts`、`apps/desktop/src/preload/index.d.ts`、`native/ai/include/directcut/ai_engine.hpp`、`native/ai/src/model_registry.cpp` | `DesktopModelManager` 移除旧版裸 `fetch` 失败删 `.part` 逻辑，改为内嵌独立 `TelaDownloadEngine` 实例（持久化至 `<ModelsDir>/download-queue.json`，支持 `DIRECTCUT_CACHE_DIR` 隔离、零 `TelaEngineManager` 依赖）；覆盖单文件（`local_model:<id>`）与多文件 Bundle（`local_model:<id>:<filename>`，已完成子文件免重下）；补齐 `models:queue` / `models:pause` / `models:resume` / `models:cancel-all` / `models:clear-finished` / `models:remove-download` IPC 及 `shutdown()` 保留 `.part`；C++ `download_builtin_model` 新增 `resume = true` 与 `curl -C -` Range 续传，遇 HTML 错误页、`4xx` 或 SHA-256 不匹配立即删除损坏 `.part`，遇网络断流保留合法 `.part` |
| 3 | SSOT MCP 协议扩展（保持 `141` 工具） | `schemas/mcp-tools.ssot.json`、`native/mcp/include/directcut/mcp_generated_catalog.hpp`、`apps/desktop/src/shared/mcpGeneratedCatalog.ts`、`apps/desktop/src/shared/magicLoopHelpers.ts`、`apps/desktop/src/main/mcpServer.ts`、`apps/desktop/src/main/mcpDesktopBridge.ts`、`native/mcp/src/mcp_tools_media_ai.cpp`、`native/mcp/src/mcp_tools_studio_bridge.cpp` | `#66 model_manager` 新增 `action`: `list_downloads \| pause_download \| resume_download \| cancel_download \| clear_downloads` 与 `resume` / `async_enqueue` / `task_id`；`#135 manage_engine` 新增 `action`: `list_downloads \| pause_download \| resume_download \| retry_download \| clear_downloads`，全量 141 工具双端 100% 同步 |
| 4 | 三处桌面 UI 下载管理闭环 | `apps/desktop/src/renderer/src/components/SettingsModal.tsx`、`TelaEngineSettingsTabs.tsx`、`TelaModelsSubTab.tsx`、`TelaStorageSubTab.tsx`、`TaskCenter.tsx`、`StatusBar.tsx`、`App.tsx` | 本地模型页新增 `local-models-download-manager` 批量控制栏（全部暂停 / 全部继续 / 全部取消 / 清除已完成）与卡片级暂停/继续/重试续传/取消；Tela 模型页新增活跃队列快捷栏与子文件级控制，存储页队列面板新增 5 态筛选、Range 分块标识、`tela-queue-pause-all`/`tela-queue-resume-all`/`tela-queue-clear-finished`、失败重试、完成定位与单条移除；底部任务中心按 `local_model:` 前缀统一合并两套下载队列并严格隔离 `editOnlyMode` |
| 5 | UI 测试环境隔离与 6 阶段工具栏对齐修复 | `scripts/ui-e2e-selftest.mjs`、`apps/desktop/src/renderer/src/stages/ProduceStage.tsx`、`ComposeStage.tsx`、`apps/desktop/src/renderer/src/studio/components/Director3DStageView.tsx`、`InteractiveStoryView.tsx`、`CanvasStudioView.tsx` | 对齐 MCP E2E 为 UI E2E 隔离进程补齐 `DIRECTCUT_TELA_CONFIG_PATH: 'none'` 与独立 `render_timing`/`spending` 状态路径（避免触发宿主机已安装引擎的 GPU `doctor` 探测，总耗时从 `705s` 骤降至 `163.41s`）；顺带修复隔离态下暴露的真实布局不一致：将 `ProduceStage` 与 `ComposeStage` 三个子视图的 `dc-tela-banner` 统一移至 `StageToolbar` 正下方，确保 6 个阶段在有无 Tela 状态下均保持 `top=40, h=36` 严格对齐 |

---

## 2. 新增自动化测试覆盖

1. **Node 主进程单元测试（`apps/desktop/src/main/__tests__/modelDownloadResume.test.ts`，4 大场景全绿）**：
   - 暂停保留 `.part` → 继续发送 HTTP `Range` (`206`) 续传完成且 SHA-256 一致；
   - 暂停后切换镜像源（Server A → Server B）动态刷新 URL 无缝续传已有 `.part`；
   - 网络异常断流保留 `.part`，重试后直接从断点续传完毕；
   - `DesktopModelManager` 持久化队列孤儿 `downloading` 自愈规整为 `paused` 及 `pauseDownload` / `resumeDownload` / `clearFinishedDownloads` 状态机校验。
2. **C++ 原生与 HTTP MCP 回归**：
   - `native/cli/src/main.cpp` 新增 `V240_MODEL_DOWNLOAD_RESUME.queue_actions_and_contract`；
   - `scripts/mcp-e2e-selftest.mjs` 测试服务升级支持 `HEAD` 与 `Range 206`，新增 `DOWNLOAD_RESUME_MGR.queue_actions_and_contract`（`asyncEnq=true`）。
3. **CDP 点击级 UI 回归**：
   - `scripts/ui-e2e-selftest.mjs` 的 `UI.02` 增加 `local-models-download-manager` 与 `tela-queue-pause-all`/`tela-queue-resume-all`/`tela-queue-clear-finished` 真实渲染断言（`telaQueueBtns=true`）；
   - `M14` 在纯净隔离无 Tela 态下校验全部 6 个阶段 `StageToolbar` 严格对齐（`top=40, h=36, tbAligned=true`）。

---

## 3. 全栈双轨质量门禁实测总表（11/11 PASS）

| # | 门禁命令 | 实测结果 |
| ---: | :--- | :--- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS**（`total=141 v2.4.0 sha256=82fc92d81103`, `141/141 synced, ssot_full_driven=true`） |
| 2 | `node scripts/check-studio-i18n.mjs` | **PASS**（`49 files — hardcoded Chinese: 0, functional emojis: 0`） |
| 3 | `node scripts/check-testid-conflicts.mjs` | **PASS**（`148 files, 772 unique static data-testid — conflicts: 0`） |
| 4 | `pnpm selftest`（`directcut-cli --selftest`） | **PASS**（`339 passed, 0 failed`, `SELFTEST OK`） |
| 5 | `pnpm studio:selftest` | **PASS**（`58/58 passed, 0 failed`, `STUDIO SELFTEST OK`） |
| 6 | `pnpm test:unit`（含新增 `modelDownloadResume.test.ts`） | **PASS**（`127/127 pass, 0 fail`） |
| 7 | `pnpm typecheck && pnpm build` | **PASS**（`0 errors`，前端构建 `2.03s`） |
| 8 | `pnpm mcp:check` | **PASS**（`141 tools, 5 groups, 9 resources, 14 aliases`） |
| 9 | `node scripts/mcp-e2e-selftest.mjs` | **PASS**（`117 passed, 0 failed (35.23s)`, `called=141/141 missing=none`, `asyncEnq=true`） |
| 10 | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS**（`DRY-RUN OK (v2.4.0)`, `scanned=285 staged files, forbidden=0`） |
| 11 | `node scripts/ui-e2e-selftest.mjs`（纯净隔离无 Tela 态） | **PASS**（`42 passed, 0 failed (163.41s)`, `UI.02 telaQueueBtns=true`, `M10 mcpTools=103 noTelaLog=true`, `M13 playDiff=0.0015s`, `M14 tbAligned=true [6/6 top=40,h=36]`, `exceptions=0 consoleErrors=0`, `UI E2E SELFTEST OK`） |
