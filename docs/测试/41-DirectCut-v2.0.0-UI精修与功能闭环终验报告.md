# 41 · DirectCut v2.0.0 UI 精修与功能闭环终验报告

- **日期**：2026-12-19
- **分支**：`merge/directstudio-v2`（前置 UI 提交 `fade8b3`，本报告随功能闭环提交落盘）
- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)

## 1. 本轮闭环范围

1. **全量 18 项 UI 调整与冷启动预览双根因修复（`fade8b3`）**：
   - P0 #1–#6、P1 #7–#11、P2 #12–#18 全部落地，6 阶段统一 `36px` `StageToolbar`（`top=40, h=36`）、每屏严格 1 个橙色实心主按钮（`btn-stage-primary-action`）、Windows 界面 `0 ⌘`、1280/1920 资源坞 8 页签全可见（`ov=0`）、时间线可见按钮固定 14 个、默认隐藏性能条与端口且设置开关即时生效；
   - 默认工程 0s 预览纯黑双重根治：首段 Solid 改为 `fadeIn: 0` + 主进程 `onlyIfPristine` 零竞态冷启动同步（`UI.01` `nonBlk=100.0%, mean=66.6`）；
   - 复拍对比 24/24 全绿，目视审查顺手清理 4 处细节（`.mv-play-btn`、`browseCasesCta`、`btn-one-click-captions`、`HomeStudioView` 标题兜底）。
2. **三项 Tela 真实隐患修复与底层统一闭环**：
   - **`tela serve` HTTP `lora=` bare filename 限制**：`native/studio/src/prompt_compiler.cpp` 的 `append_serve_lora_option()` 提取 bare filename 后再拼接强度，同步更新 `native/studio_cli/src/main.cpp` 中 `perf.v0523_serve_per_request_lora_and_no_spectral` 断言（`lora=Motion_Repair_V2.safetensors:0.55`、`lora=custom_portrait_style.safetensors:0.65`）；
   - **大文件下载瞬断自动退避重试**：`apps/desktop/src/main/telaDownloadEngine.ts` 为分块 Range、单流及 `fetchTextWithNetwork` 增加最多 3 次指数退避自动重试（`400ms → 1000ms → 2500ms`，仅针对 `NETWORK_ERROR` 与 HTTP `429/500/502/503/504`，不吞 `CANCELLED`/`HTML_RESPONSE`/`UNTRUSTED_URL`/`SHA256_MISMATCH`），暴露 `maxTransientRetries` 构造选项（默认 `3`），并在 `telaEngineManager.test.ts` 新增第 12 条回归单测（同时让第 2 条以 `maxTransientRetries: 0` 保留重启 `.part` 续传覆盖）；
   - **失效镜像清理**：本机 DNS 实测 `ghfast.top` 不存在、`gh-proxy.com`（`172.64.145.202`）与 `hf-mirror.com`（`104.250.143.22`）解析正常；从 `resources/engines/tela-catalog.json`（升版 `2026.12.19.1`）与 `TelaEngineSettingsTabs.tsx` 移除 `ghfast.top`，默认 `githubMirrorId` 切至 `gh-proxy`，单测实证旧配置 `ghfast` 自动平滑回退至 `gh-proxy.com`；
   - **底层默认工程名统一**：`studio_types.hpp`、`studio_types.cpp`、`studio_mcp_engine.cpp` 中 `"Untitled DirectStudio"` 统一改为 `"Untitled DirectCut"`。
3. **测试基建加固**：
   - `scripts/ui-e2e-selftest.mjs` 新增 `restoreBaseViewport()`（宿主物理显示器小于 `1280×760` 时自动通过 CDP 锁定 `1480×940` 基准桌面视口，标准大屏下保持透明）。

## 2. 全栈双轨终验门禁实测结果

| 门禁 | 实测结果 |
| :--- | :--- |
| `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS**（`135/135` 同步，`sha256=73b31812a110`，`ssot_full_driven=true`） |
| `node scripts/check-studio-i18n.mjs` | **PASS**（33 文件，0 硬编码中文，0 功能 emoji） |
| `node scripts/check-testid-conflicts.mjs` | **PASS**（115 文件，628 unique，0 冲突） |
| `pnpm test:unit` | **PASS**（**100/100**，含新增分块断流与 503 自动退避重试及 `ghfast` 回退断言） |
| `pnpm typecheck && pnpm build` | **PASS**（0 error，主入口 `index-*.js` `216.39 kB`） |
| `pnpm release:dry-run` | **PASS**（`DRY-RUN OK (v2.0.0)`，`scanned=248 staged files, forbidden=0`） |
| `pnpm build:native` + `pnpm build:addon` + `pnpm studio:build:native` | **PASS**（串行编译零报错；`directcut-cli.exe` 占用时 NTFS 热改名零杀进程） |
| `pnpm selftest` | **PASS**（**329/329**，`SELFTEST OK`） |
| `pnpm studio:selftest` | **PASS**（**49/49**，`STUDIO SELFTEST OK`） |
| `pnpm mcp:check` | **PASS**（135 tools / 5 groups / 9 resources / 14 aliases） |
| `pnpm test:mcp:full` | **PASS**（**111/111**，`51.54s`，`called=135/135 missing=none`，含 AV1 8-bit/10-bit） |
| `pnpm test:ui` | **PASS**（**37/37**，`116.45s`，含 `M14_ux_v2_polish_invariants` 与 `UI.01` 默认非纯黑断言，`exceptions=0 consoleErrors=0`） |

## 3. 待用户决策的外部/发布操作

下列操作涉及分支切换、安装器分发、远端推送或仓库外全局配置，本轮未擅自执行：

- 将 `merge/directstudio-v2` 合回 `main`；
- 执行 `pnpm dist:win` 构建 Windows NSIS / Portable 安装包并做脱离源码树冷启动复测；
- 推送至 `origin/main`；
- 清理 `C:\Users\admin\.gemini\config\mcp_config.json` 中遗留的旧 `directstudio` 条目（统一收口至 `directcut` `:47920/mcp`）。
