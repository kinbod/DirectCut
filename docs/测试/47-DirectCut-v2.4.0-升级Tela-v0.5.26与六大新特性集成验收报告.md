<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 47 · DirectCut v2.4.0 升级 Tela v0.5.26 与六大新特性集成验收报告

> **结论**：**ALL 11 GATES PASS + RTX PRO 6000 Blackwell 真机冒烟全绿** · **版本**：`DirectCut v2.4.0` + 外挂 **`Tela v0.5.26 (cu134 + tela_w4a4, abi v5)`** · **统一 SSOT MCP 工具**：`141`（`edit=61, studio=38, media=12, export=7, system=23`，`aliases=14`） · **作者**：方知微 (Fang Zhiwei) (@superfang119)

---

## 1. 本机 Tela `v0.5.24 (cu128)` → `v0.5.26 (cu134 + tela_w4a4)` 真机升级与冒烟实测

升级目标与配置位于用户本机数据目录（不随源码仓库或安装包分发）：
- 安装目录：`%LOCALAPPDATA%/DirectCut/engines/tela/0.5.26`（保留原 `0.5.24` 目录互不干扰）
- 配置文件：`%APPDATA%/DirectCut/engines/tela.json`（`activeVersionId = "managed-0.5.26-cu134"`）

### 1.1 自动优选与安装校验

| 检查项 | 实测值 |
| :--- | :--- |
| 驱动环境 | `NVIDIA RTX PRO 6000 Blackwell Workstation Edition`（`cc=120`, `CUDA UMD Version: 13.4`） |
| 自动选择构建变体 | `cu134`（体积较 `cu128` 缩减 `125 MB`；启用 CUDA 13.4 `L2::cache_hint` 与 Blackwell `sm_120a` 128B TMA 核） |
| W4A4 量化插件 | `tela_w4a4-windows-x86_64-cu134.dll`（`hasW4a4: true`） |
| 主二进制 SHA-256 | `2c7bd3c4231fe8b67dcc29606f2ab6118b900084d6b5ede31d9263126f03fd8e` |
| 安装总耗时 | `199.22 s` |
| `tela --version` | `sfumato tela 0.5.26 (abi v5)` |
| `tela doctor --json` | `ok=true, cc=120, version="0.5.26"` |
| `tela pull --list` | 正常列出 `ref2va` 等 SHA-256 模型配方与许可条款 |

### 1.2 RTX PRO 6000 Blackwell 新特性真机冒烟

| 冒烟项 | 实测输出 / 关键指标 |
| :--- | :--- |
| `#135 manage_engine(list_recipes)` | `ok=true, exitCode=0` |
| `#135 manage_engine(verify_recipe, recipe="ref2va")` | `ok=true, verified=false, exitCode=1`（按预期报告缺项配方状态） |
| `#134 manage_tela_workers(start, startFree=true, idleUnloadSeconds=120)` | **`0.72 s` 零显存秒启动**，`vramDelta=-85 MiB`；`/health` 返回 `ready=true, vram_loaded=false, vram_free_mb=95319, vram_total_mb=97859, idle_unload_seconds=120` |
| `render_shot_draft(T2VA, 960×544, 39f)` | 按需自动热加载完成渲染，`wallSec=71.47 s`（引擎内 `71.14s`），产出 `3,346,032 B` MP4，`deloadDetected=false`；抽帧目视确认阳光海岸、松林、礁石与碧绿海浪清透自然 |
| `#134 manage_tela_workers(free)` | 不断进程调用 `POST /free`，响应 `ok=true, status="ok"`；worker `/health.vram_free_mb` 从 **`72,027 MiB`** 恢复至 **`95,313 MiB`**（单 worker 释放 **`23,286 MiB`** ≈ `22.74 GiB`），宿主机整卡 `nvidia-smi` 实测 `usedMib` 同步下降 **`11,832 MiB`**（`87,810 -> 75,978 MiB`，同时期存在其他活跃渲染进程） |

---

## 2. 同步合入 DirectCut `v2.4.0` 的 `Tela v0.5.25–v0.5.26` 六大升级模块

| # | 升级模块 | 涉及关键文件 | 核心能力说明 |
| ---: | :--- | :--- | :--- |
| 1 | 引擎目录与 `cu134` 自动探测 | `resources/engines/tela-catalog.json`、`apps/desktop/src/main/telaEngineManager.ts`、`apps/desktop/src/renderer/src/components/TelaFirstRunWizard.tsx`、`apps/desktop/src/main/mcpDesktopBridge.ts` | 目录更新至 `2026.12.21.1`（`recommendedTelaVersion="0.5.26"`，`cu128` + `cu134` 四资产哈希与字节校验）；新增 `parseCudaVariantFromNvidiaSmiOutput`（兼容 `CUDA Version` 与 R616+ `CUDA UMD Version` / `Driver/KMD >= 580` 自动优选 `cu134`）；`#135 manage_engine(install_tela)` 透传 `cuda_variant` / `include_w4a4` |
| 2 | 零显存待命与按需卸载 | `schemas/mcp-tools.ssot.json`、`native/studio/include/directstudio/tela_runtime.hpp`、`native/studio/src/tela_runtime.cpp`、`native/studio_mcp/src/studio_mcp_render_qa.cpp` | `#134 manage_tela_workers` 新增 `startFree`（`--start-free`）、`idleUnloadSeconds`（`--idle-unload-seconds`）、`allowLocalPaths`（`--allow-local-paths`）及 `free` / `free_all` 动作（`POST /free` 不断进程释放显存）；状态读取优先采用 `/health.vram_loaded` 并透出 `vram_free_mb`、`jobs_in_progress` |
| 3 | 热驻留直通与无锁实时预览 | `native/studio/src/tela_runtime.cpp` | `try_render_video_via_serve` 解锁 `BalancedLatentUp` 与零附加权重 `inplace_refine` 热服务 `latent-upscaler=...` 直通；轮询期间拉取 `GET /v1/videos/{id}/preview`（含 `WinHttpQueryHeaders` 解析 `X-Tela-Preview-Step/Steps/Seq`）写入 `live_preview_`；任务结束后自动发送 `DELETE /v1/videos/{id}` 回收服务端缓存 |
| 4 | 原生模型配方拉取与 HF 桥接 | `native/mcp/src/mcp_tools_studio_bridge.cpp`、`apps/desktop/src/main/mcpServer.ts`、`native/addon/src/addon.cpp`、`native/studio/src/tela_runtime.cpp` | `#135 manage_engine` 新增免锁只读 `list_recipes`（`tela pull --list`）与 `verify_recipe`（`tela pull --verify`）并透传 `recipe`；自动将 `tela.json` 的 `hf-mirror` / `hfToken` 注入子进程 `HF_ENDPOINT` / `HF_TOKEN`，`run_doctor` 兼容 `v0.5.25+` HuggingFace Hub Cache 探测 |
| 5 | 编译器与 Studio 检视器升级 | `native/studio/src/prompt_compiler.cpp`、`apps/desktop/src/renderer/src/studio/studioTypes.ts`、`apps/desktop/src/renderer/src/i18nStudio.ts`、`apps/desktop/src/renderer/src/studio/components/inspector/EngineTab.tsx` | 将已废弃的 `--spectral fixed:...` 平滑兼容映射为 `--spectral on`（UI 下拉简化为 `on / speed`）；新增零附加权重 `inplace_refine`（`--latent-upscaler none:denoise=0.40:steps=4`）双语选项；`extra_fields` 支持 `stopAfterStep` + `stopPreviewPath`（`--stop-preview`）、`saveRequestPath`（`--save-request`）、`requestPath`（`--request`） |
| 6 | 全栈自动化测试扩展与稳固 | `native/studio_cli/src/main.cpp`、`apps/desktop/src/main/__tests__/telaEngineManager.test.ts`、`scripts/mcp-e2e-selftest.mjs`、`scripts/ui-e2e-selftest.mjs` | 新增 `studio:selftest` 第 `58` 项 `v0526.tela_pull_serve_free_inplace_refine_and_stop_preview`、`telaEngineManager.test.ts` 第 `14` 项 `parseCudaVariantFromNvidiaSmiOutput` 单测、`mcp-e2e-selftest.mjs` 第 `116` 项 `TELA_V0526.recipes_and_worker_free_all`；修复 `ui-e2e-selftest.mjs` `M07` 在多任务（`rows=7`）滚动场景下限定 `.kind-export` 行并对目标取消按钮调用 `scrollIntoView` 与边界校验 |

---

## 3. 全栈 11 道强制质量门禁实测总表

| # | 门禁命令 | 实测结果 | 关键指标 / 摘要 |
| ---: | :--- | :--- | :--- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `141/141 synced`（`sha256=0ead19a6ed6a`, `ssot_full_driven=true`） |
| 2 | `node scripts/check-studio-i18n.mjs` | **PASS** | `49 files — hardcoded Chinese: 0, functional emojis: 0` |
| 3 | `node scripts/check-testid-conflicts.mjs` | **PASS** | `148 files, 763 unique data-testid — conflicts: 0` |
| 4 | `pnpm studio:selftest` | **PASS** | `58/58 passed, 0 failed`（`STUDIO SELFTEST OK`） |
| 5 | `pnpm selftest` | **PASS** | `338 passed, 0 failed`（`SELFTEST OK`） |
| 6 | `pnpm test:unit` | **PASS** | `123/123 pass, 0 fail` |
| 7 | `pnpm typecheck && pnpm build` | **PASS** | `exit=0`（0 类型错误，构建通过） |
| 8 | `pnpm mcp:check` | **PASS** | `DIRECTCUT MCP CHECK PASS (141 tools, 5 groups, 9 resources, 14 aliases)` |
| 9 | `node scripts/mcp-e2e-selftest.mjs` | **PASS** | `116 passed, 0 failed (41.85s)`；硬门禁 `called=141/141 missing=none` |
| 10 | `node scripts/ui-e2e-selftest.mjs` | **PASS** | `42 passed, 0 failed (185.84s)`；`M07 rows=7 tabs=4 cancelClicked=true statuses=(cancelled,cancelled,cancelled,done)`、`M10 mcpTools=103 / noTelaLog=true`、`M19 PASS`、`UI.11 exceptions=0 consoleErrors=0` |
| 11 | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS** | `DRY-RUN OK (v2.4.0)`（`scanned=285, forbidden=0`，零捆绑 Tela 二进制与模型权重） |

---

## 4. `M07` 滚动视口问题根因与修复记录

- **现象**：本机升级 `Tela v0.5.26` 后，`%APPDATA%/DirectCut/engines/download-queue.json` 保留了已完成的引擎下载记录，导致 `ui-e2e-selftest.mjs` 运行 `M07` 时 `TaskCenter` 同时渲染 `7` 行并产生内部滚动条；此前测试脚本直接读取 `btns[btns.length - 1].getBoundingClientRect()` 且未执行 `scrollIntoView`，点击落点超出弹窗底部从而触发面板外关闭监听，导致 `4` 条导出任务均未收到取消指令。
- **修复**：在 `scripts/ui-e2e-selftest.mjs` 的 `M07` 检查与点击循环中，限定仅匹配包含 `.kind-export` 的 `.dc-task-row` 内取消按钮，并在读取点击坐标前调用 `scrollIntoView({ block: 'center', inline: 'nearest' })` 与面板边界校验。复测后稳定通过 `M07` 及全部 `42/42` 项断言。

---

## 5. 合规确认

- 源码仓库与发版预检零捆绑 `tela.exe`、`tela_w4a4*.dll` 与大模型权重（`forbidden=0`）；
- 本报告与索引文件零硬编码本机盘符绝对路径、零违禁商业云名称；
- 升级与全部测试过程中未强杀任何用户既有桌面窗口或其活跃渲染子进程。
