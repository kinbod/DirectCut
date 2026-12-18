# DirectCut v2.0.0 合并前双仓基线与冷启动实测报告（阶段 0.4）

> **测试目的**：在 DirectCut v2.0.0 合并 DirectStudio 动工前，建立两座独立仓库在统一冻结锚点（`pre-merge-2026-12`）上的**真机可复现性能、冷启动、UI 视觉与全链路门禁基线**，作为后续分阶段合入的零回归对照基准。  
> **实测日期**：2026-12-18  
> **硬件与系统环境**：Windows 11 x64 · `NVIDIA RTX PRO 6000 Blackwell Workstation Edition`（Vulkan 合成 / DirectML `96,561 MB` / Tela CUDA `97,859 MiB`）· Node.js v22+  
> **隔离与只读守则**：全程零修改任何源代码与 `docs/测试/INDEX.md`；未并行运行任何 MSBuild；DirectCut 与 DirectStudio 全部桌面实测均在独立临时 `--user-data-dir`、独立缓存与随机 loopback 端口下执行，结束后仅按子进程 PID 树精准回收，未触碰任何常规用户窗口。

---

## 一、双仓冻结基线与现成构建产物核对

| 仓库 | 本地路径 | Git 分支 / Commit / Tag | 版本定位 | 现成构建产物核验 |
| :--- | :--- | :--- | :--- | :--- |
| **DirectCut** | `e:\codexproject\自动剪辑` | `merge/directstudio-v2` · `f82a921` · `tag: pre-merge-2026-12` | `v1.5.0`（Wave 5–7、97 MCP SSOT、DirectML） | `apps/desktop/out/main/index.js` (`421,906 B`, `17:27:15`)<br>`native/build/cli/Release/directcut-cli.exe` (`7,917,568 B`, `17:16:16`)<br>`native/build-addon/Release/directcut_core.node` (`6,913,536 B`, `17:16:32`) |
| **DirectStudio** | `E:\codexproject\DirectStudio` | `main` · `ed76fcf` · `tag: pre-merge-2026-12` | `v1.0.0+BYOA` Round-3（5 阶段 UI、Tela v0.5.23、51 MCP） | `native/build-studio/studio_cli/Release/directstudio-cli.exe`（现成 Release 产物）<br>`native/build-studio-addon/Release/directstudio_core.node` (`2,566,144 B`, `14:42:27`)<br>`apps/studio/out/main/index.js` (`33,824 B`) + `out/renderer/assets/index-2tfV1i3s.js` (`420,866 B`) |

---

## 二、DirectCut v1.5.0 隔离冷启动 3 轮实测

### 2.1 测量方法与隔离实现

实测脚本归档于 `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\scratch\measure_cold_start.mjs`（参照 `scripts/ui-e2e-selftest.mjs`、`scripts/mcp-e2e-selftest.mjs` 与 `apps/desktop/src/main/index.ts`）：

1. **进程与状态隔离**：直接 `spawn` `apps/desktop/node_modules/electron/dist/electron.exe`（`shell: false`，消除外壳壳层延迟与 PID 漂移），传入 `.`、`--remote-debugging-port=0` 与每轮独立的 `--user-data-dir=<tmpdir>`，注入 `DIRECTCUT_CACHE_DIR=<tmpdir>`、`DIRECTCUT_ALLOW_MULTI_INSTANCE=1`、`DIRECTCUT_NO_QUIT_PROMPT=1` 及预分配的空闲随机端口 `DIRECTCUT_MCP_PORT=<freePort>`（完全绕开默认 `47920`），清除 `ELECTRON_RUN_AS_NODE`。
2. **关于 HTTP MCP `/health` 路由的真实行为说明**：核查 `apps/desktop/src/main/mcpServer.ts:466` 确认，DirectCut v1.5.0 的 `DesktopMcpServer` 仅开放 `/mcp` 路径，对 `GET /health` 会直接返回 `HTTP 404`（无独立 `/health` 路由）。因此实测从 `t0`（`spawn` 时刻）起以 `10 ms` 间隔双轨并发测量：
   - **HTTP 监听与路由层就绪**：`mcpListenLogMs`（stdout 首次输出 `MCP Server listening`）与 `mcpHealthHttpMs`（`GET /health` 首次收到 `HTTP 404` 响应，证明 TCP 监听套接字与 HTTP handler 已就绪）；
   - **MCP JSON-RPC 2.0 业务层就绪**：`mcpJsonRpcInitMs`（`POST /mcp` 发送 `initialize` 返回 `HTTP 200`，此调用触发 `ensureNativeAddonAsync()` 完成 `directcut_core.node` + Vulkan/FFmpeg 初始化）与 `mcpToolsListMs`（`tools/list` 返回全部 `97` 工具）；
   - **主窗口 DOM 与首帧就绪**：经 CDP（`15 ms` 轮询）依次捕获 `cdpListeningMs` → `cdpConnectedMs` → `domCoreMountedMs`（与 `UI.01` 一致的 6 大核心区域 `media-library-pane` / `preview-canvas` / `timeline-canvas` / `inspector-pane` / `top-bar-settings` / `top-bar-magic` 均为非零包围盒且 `window.directCut` 就绪）→ `firstFrameRafMs`（双 `requestAnimationFrame` 合成器首帧提交）→ `firstFrameScreenshotMs`（`Page.captureScreenshot` 像素解码核验非黑渲染画面）。
3. **精准进程回收**：每轮结束仅执行 `taskkill /PID <spawnedPid> /T /F` 并等待退出事件，随后清理临时目录并间隔 `1,500 ms` 进入下一轮，连续执行 3 轮。

### 2.2 三轮实测明细与统计汇总（单位：ms）

原始数据归档：`scratch/m0_dc_cold_start.log` 与 `scratch/m0_dc_cold_start.json`。

| 冷启动里程碑指标 | Round 1 (`PID 91000`) | Round 2 (`PID 88352`) | Round 3 (`PID 75524`) | 最小值 (Min) | **中位数 (Median)** | **平均值 (Mean)** | 最大值 (Max) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `cdpListeningMs`（DevTools 端口就绪） | `177.0` | `169.8` | `164.2` | `164.2` | **`169.8`** | **`170.3`** | `177.0` |
| `mcpListenLogMs`（MCP 监听日志输出） | `249.9` | `222.2` | `228.8` | `222.2` | **`228.8`** | **`233.6`** | `249.9` |
| **`mcpHealthHttpMs`**（`GET /health` 首次响应 `404`） | `261.9` | `232.2` | `237.1` | `232.2` | **`237.1`** | **`243.7`** | `261.9` |
| `cdpConnectedMs`（CDP 连上主渲染页） | `338.1` | `294.0` | `303.7` | `294.0` | **`303.7`** | **`311.9`** | `338.1` |
| `didFinishLoadLogMs`（主进程 `did-finish-load`） | `343.7` | `318.3` | `327.9` | `318.3` | **`327.9`** | **`330.0`** | `343.7` |
| `readyToShowLogMs`（主进程 `ready-to-show`） | `956.2` | `875.0` | `873.6` | `873.6` | **`875.0`** | **`901.6`** | `956.2` |
| **`domCoreMountedMs`**（6 大核心 DOM + Bridge 就绪） | `985.5` | `888.9` | `419.4` | `419.4` | **`888.9`** | **`764.6`** | `985.5` |
| **`mcpJsonRpcInitMs`**（`POST /mcp initialize` `200`） | `952.6` | `892.6` | `905.4` | `892.6` | **`905.4`** | **`916.9`** | `952.6` |
| `mcpToolsListMs`（`POST /mcp tools/list` 97 工具） | `1,001.3` | `907.9` | `918.0` | `907.9` | **`918.0`** | **`942.4`** | `1,001.3` |
| **`firstFrameRafMs`**（双 `rAF` 合成首帧就绪） | `1,142.7` | `1,024.5` | `914.0` | `914.0` | **`1,024.5`** | **`1,027.1`** | `1,142.7` |
| `firstFrameScreenshotMs`（首帧 PNG 抓图 + 像素核验） | `1,347.4` | `1,274.3` | `1,242.0` | `1,242.0` | **`1,274.3`** | **`1,287.9`** | `1,347.4` |
| `nativeEngineStatusMs`（IPC `getEngineStatus` 返回） | `1,425.9` | `1,346.5` | `1,316.4` | `1,316.4` | **`1,346.5`** | **`1,362.9`** | `1,425.9` |

### 2.3 每轮附带校验事实与关键洞察

- **三轮一致性校验**：三轮均稳定返回 `mcpServerName="DirectCut"`、`mcpServerVersion="1.5.0"`、`mcpToolCount=97`、`engineStatus={addonLoaded:true, gpuAvailable:true, backendName:"Vulkan", version:"1.5.0"}`；首帧全窗截图均为 `3256×2068`（高 DPI），像素分布完全一致（`nonBlackRatio=0.7246`，`uniqueColors=72 / 72 / 77`），证实主界面无白屏/黑屏。
- **性能拆解洞察**：
  1. 主进程零阻塞异步启动架构生效：`DesktopMcpServer` 套接字在 **`228.8–237.1 ms`（中位数）** 即可响应 HTTP；
  2. `POST /mcp initialize`（中位数 **`905.4 ms`**）比裸 HTTP 监听多出的 ~670 ms 主要消耗在首次异步加载 `directcut_core.node` 与 Vulkan 适配器初始化；一旦加载完成，97 工具枚举仅耗时 **~12.6 ms**（`905.4 → 918.0 ms`）；
  3. 渲染器在 `did-finish-load`（`327.9 ms`）后即可完成 React 挂载（Round 3 仅 `419.4 ms` 即挂齐 6 大核心 DOM），而 Round 1/2 受窗口 `ready-to-show` 节流与首帧合成调度收敛至 `888.9–985.5 ms`，双 `rAF` 合成首帧稳定在 **`1,024.5 ms`（中位数，~1.02 s）**。
  4. **v2.0.0 合并冷启动回归红线建议**：合并 DirectStudio 视图与 MCP 子系统后，须坚持渲染端按需懒加载与 Studio 后端延迟初始化，控制合并后冷启动退化幅度：**HTTP 监听 ≤ 300 ms、MCP `initialize` ≤ 1,100 ms、双 `rAF` 首帧 ≤ 1,200 ms**。

---

## 三、DirectCut 13 张 UI 合并基线截图与 Wave 7 全栈基线核对

### 3.1 `outputs/ui_merge_baseline/` 13 张视觉基线截图清单

全部 13 张 PNG 均生成于 `2026-12-18 16:26:24–42`（UTC `08:26:24–42`），经逐文件 PNG `IHDR` 头部与 SHA-256 核验全部合法完好：

| 序号 | 文件名 | 分辨率 | 精确体积 (Bytes) | SHA-256 前 12 位 | 对应 `ui-e2e-selftest.mjs` 断言与覆盖场景 |
| :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | `ui_01_settings_models.png` | `3256×2068` | `668,862` | `7e1380a48aad` | `UI.02`：设置 5 页签、ONNX Runtime 徽章与模型管理卡片 |
| 2 | `ui_02_case_library.png` | `3256×2068` | `2,157,217` | `17c3aa18919e` | `UI.03`：案例模板库弹窗（≥ 5 套内置工程） |
| 3 | `ui_03_workspace_loaded.png` | `3256×2068` | `1,656,887` | `05155a0b8079` | `UI.04`：工程载入后主工作区、预览画布与时间轴真实像素渲染 |
| 4 | `ui_04_export_modal.png` | `3256×2068` | `974,436` | `7def318c6689` | `UI.08`：导出设置弹窗与内嵌实时预览画布 |
| 5 | `ui_05_fullscreen_viewer.png` | `3256×2068` | `1,838,994` | `ee3dccea972d` | `UI.06`：`F` 快捷键全屏检视器 |
| 6 | `ui_06_magic_bar.png` | `3256×2068` | `1,469,758` | `7a676d58ea72` | `UI.07`：Magic Bar 浮层、Effort 与 Engine 模式切换 |
| 7 | `ui_07_versions_modal.png` | `3256×2068` | `1,182,153` | `6858bf62d365` | `UI.09`：版本历史快照弹窗 |
| 8 | `ui_08_transcript_panel.png` | `3256×2068` | `1,173,475` | `27ca3e0e5b78` | `UI.09`：逐字稿/脚本双轨剪辑面板 |
| 9 | `ui_09_gallery_modal.png` | `3256×2068` | `1,056,580` | `7eefe1b12524` | `UI.10`：特效/转场/风格/版式视觉画廊弹窗 |
| 10 | `ui_10_multicam_modal.png` | `3256×2068` | `746,197` | `6935f1ae31ce` | `UI.10`：多机位同步切机位弹窗 |
| 11 | `ui_11_layout_1280x720.png` | `1280×720` | `237,130` | `bc7bc3a57ae9` | `UI.12` / `UI.15`：`1280×720` 窄屏零溢出零重叠审计与时间轴开关栏 |
| 12 | `ui_12_inspector_selected_clip.png` | `3256×2068` | `914,177` | `c246849b7266` | `UI.12`：时间轴选中片段后的右侧检查器无横向溢出审计 |
| 13 | `ui_16_phase2_timelines_1280x720.png` | `1280×720` | `171,613` | `ff7a4d2abf88` | `UI.16`：`1280×720` 多时间轴标签、混合模式与翻转控件审计 |

### 3.2 DirectCut Wave 7 已验证全栈 8 大门禁基线精确核对

精确核对自 [`31-DirectCut-Wave7全栈8大门禁与真权重DirectML实测验收报告.md`](./31-DirectCut-Wave7全栈8大门禁与真权重DirectML实测验收报告.md)（与本分支 `f82a921` / `pre-merge-2026-12` 对应）：

| 门禁 | 验收命令 | Wave 7 冻结基线结果 | 关键基线指标 |
| :---: | :--- | :--- | :--- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `97/97` 工具 `100% synced, ssot_full_driven=true`, `v1.5.0`, `sha256=81845e9a4a87`, `max_tool_json=4,507 B` |
| 2 | `pnpm selftest` | **319 passed, 0 failed** (`SELFTEST OK`) | 含 6 项 `WAVE7.*` 真权重/GPU 硬断言（DirectML `1.24.4` API `v24` + `sherpa-onnx 1.13.8` 同进程隔离共存） |
| 3 | `pnpm format-check` | **PASS (`FORMAT_CHECK OK`)** | 32³ LUT `MAE=0.3093, max_abs_err=1/255`；H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ 全 PASS |
| 4 | `pnpm bench` | **PASS (`BENCH OK`)** | 4K 32³ LUT **`145.40 fps`**；4K GPU 静态源纹理缓存 **`338.39 fps`**；1080p NVENC 静态导出 **`348.90 fps`**；ScrubCache `mmap` **`1,236.63 fps`** |
| 5 | `pnpm --filter @directcut/desktop test:unit && typecheck && build` | **82 passed, 0 failed** (31 suites) / **0 errors** | `node --test` `384.77 ms`；`tsc --noEmit` 0 错；`electron-vite build` 0 错 |
| 6 | `pnpm test:mcp:full` | **105 passed, 0 failed** (`36.72s`) | **`called=97/97 missing=none`**；含 3 组 `WAVE7.*` 真权重/跨帧追点/转场包 E2E（23 模型含 4 Bundle、12 声明式包 / 28 夹具） |
| 7 | `pnpm test:ui` | **20 passed, 0 failed** (`47.27s`) | CDP 点击级全覆盖（含 `UI.20`），**`exceptions=0, consoleErrors=0`** |
| 8 | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS (`DRY-RUN OK v1.5.0`)** | 图标校验与发版元数据 `SHA256SUMS` / `latest.yml` / `appcast.xml` 干跑全通过 |

---

## 四、DirectStudio（`pre-merge-2026-12`）现行 4 大门禁真机串行复验

在 `E:\codexproject\DirectStudio`（commit `ed76fcf`, tag `pre-merge-2026-12`）基于现成构建产物，严格按 `selftest → test:unit → test:mcp → test:ui` 串行实跑，全部日志重定向至 `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\scratch\m0_ds_*.log`：

### 4.1 四项门禁真机实测结果与历史文档（29 / 30）精确对照

| 序号 | 门禁命令 | 本次真机实跑结果 | 退出码 & 耗时 | 文档 29 基线（Round-2） | 文档 30 基线（Round-3） | 对照核验结论 | 日志文件 |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| a | `pnpm selftest` | **45 passed, 0 failed**<br>(`STUDIO SELFTEST OK`) | `RC=0`<br>`5.40s` | `45/45` | `45/45` | **100% 一致**（覆盖 51 工具契约、7 Resources、`.room` 往返、Round-2 `pi-H3/Viggle/互动影游/Sculta/本地化`） | `m0_ds_selftest.log` |
| b | `pnpm test:unit` | **12 passed, 0 failed**<br>(`1 suite, 153.26 ms`) | `RC=0`<br>`0.64s` | `11/11` | `12/12` | **与 Round-3 基线 100% 一致**（较文档 29 新增 #12 五阶段壳层、快捷键 `1–5` 与 10 模式映射单测） | `m0_ds_unit.log` |
| c | `pnpm test:mcp` | **51/51 tools PASS**<br>(`called=51/51 missing=none`, **0 skipped**) | `RC=0`<br>`61.47s` | `51/51` | `51/51` | **100% 一致且零跳过**（真机 RTX PRO 6000 Blackwell `97,859 MiB` 完整跑通 Tela + FFmpeg QA + `.room` + Stdio） | `m0_ds_mcp.log` |
| d | `pnpm test:ui` | **35 passed, 0 failed**<br>(`exceptions=0, consoleErrors=0`) | `RC=0`<br>`71.25s`（内核 `70.94s`） | `29/29` | `35/35` | **与 Round-3 基线 100% 一致**（较文档 29 新增 `STUDIO_UI.30–35`；双视口零溢出零交叠 + `directcut-cli` 实时互操作全通） | `m0_ds_ui.log` |

### 4.2 各项门禁实测关键细节摘录

1. **`pnpm selftest`（`m0_ds_selftest.log`）**：全部 45 项 C++20 无头核心断言逐项 `[PASS]`，含 `runtime.live_tela_doctor`、`mcp.schema_51_tools_unique`、`mcp.http_dns_rebinding_403`、`bridge.directcut_room_roundtrip`、`engines.pih3_viggle_and_controlled_spectral`、`r2.interactive_story_bfs_sim_and_html`、`r2.sculta_3d_glb_compile_and_import` 与 `r2.localization_i18n_vo_and_srt_bundle`。
2. **`pnpm test:unit`（`m0_ds_unit.log`）**：`node --test --experimental-strip-types` 执行 12 项单元测试全部 `ok`（`# tests 12 / # pass 12 / # fail 0 / # skipped 0`，纯运行耗时 `153.26 ms`）。
3. **`pnpm test:mcp`（`m0_ds_mcp.log`）**：
   - 无任何用例跳过或降级，全程实机命中本机 Tela 运行时与 GPU：`GPU: NVIDIA RTX PRO 6000 Blackwell Workstation Edition (97859 MiB) -> plan=high_vram_split_workers`；
   - 关键真实 GPU/媒体链路实测耗时：`manage_tela_workers` `8.20s`、`generate_asset_image` `11.41s`、`upscale_media` `2.46s`、`bake_refmod` `1.10s`、`render_shot_draft` `14.50s`、`wait_for_jobs` (Refine) `18.94s`、`export_rough_cut` `0.96s` / `0.84s`、`synthesize_voiceover` `0.42s`；
   - 覆盖率与 Stdio 终验：`[E2E COVERAGE] called=51/51 missing=none`，`[E2E STDIO] --mcp initialize + tools/list (51 tools) OK`，输出 `DIRECTSTUDIO MCP E2E PASS (51/51 tools + real Tela + FFmpeg QA + Subtitles + DirectCut .room)`。
4. **`pnpm test:ui`（`m0_ds_ui.log`）**：
   - 隔离启动 Electron DirectStudio 实例并经 CDP 驱动 `01–35` 全部 35 项真实点击/键盘/拖放/像素断言，零失败；
   - 关键高危跨模块断言全部实机过关：
     - `STUDIO_UI.10_monitor_contact_sheet_and_qa_click`：`1920×1088 · Drift=0.333ms · XError=true`；
     - `STUDIO_UI.11_directcut_live_bridge_and_concurrent_stress`：`8x_stress=true dnsRebind=403 dcPort=65013 exportedShots=2 opened=true dcClips=3`；
     - `STUDIO_UI.26_director3d_sculta_glb_and_multiview`：`builtin_sculta_pipe · 88 面 · 9.8 KiB`，`vpLuma=71.3`，`3/3` 多视角参考图渲染入库；
     - `STUDIO_UI.27_interactive_story_validate_and_export_html`：`BFS 图校验通过 (5/5 可达)` + `htmlExported=true`；
     - `STUDIO_UI.29_dual_viewport_shell_1920_1280_no_overflow`：`1920(w=1920,ov=false,clip=false,lr=0,cr=0)` 与 `1280(w=1280,ov=false,clip=false,lr=0,cr=0)`；
     - `STUDIO_UI.32_inspector_sticky_footer_and_toast_non_overlap`：`sticky=(true,true) toastTop=798 draftTop=580 intersects=false`；
     - `STUDIO_UI.15_zero_console_errors_and_uncaught_exceptions`：**`exceptions=0 consoleErrors=0`**。

---

## 五、v2.0.0 合并回归红线总览与原始产物归档

### 5.1 合并后零回归目标基线（双仓合集）

| 维度 | DirectCut v1.5.0 基线 | DirectStudio v1.0.0 基线 | v2.0.0 合并后守卫要求 |
| :--- | :---: | :---: | :--- |
| **原生 C++20 无头自测** | `319/319` | `45/45` | 合计 ≥ `364` 项 `0 failed` |
| **前端单元测试** | `82/82` | `12/12` | 合计 ≥ `94` 项 `0 failed` |
| **MCP 工具协议面** | `97/97` (`100% SSOT`) | `51/51` (+ `7 Resources`) | 按统一命名/路由策略保持 `100%` 覆盖、`missing=none` |
| **CDP 点击级 UI E2E** | `20/20` (`0 errors`) | `35/35` (`0 errors`) | 原有剪辑台 + 合入制片台全覆盖、`0 exceptions / 0 consoleErrors` |
| **视觉回归截图基线** | `13` 张 (`outputs/ui_merge_baseline/`) | Round-3 双视口 15 张 (`outputs/ui_verify_v3/`) | 剪辑台视觉零退化 + 合并导航壳层双视口零重叠零溢出 |
| **DirectCut 冷启动中位数** | HTTP `237.1 ms` / MCP Init `905.4 ms` / DOM `888.9 ms` / 首帧 rAF `1,024.5 ms` | — | 合并后冷启动受控（建议：HTTP ≤ `300 ms`、MCP Init ≤ `1,100 ms`、首帧 rAF ≤ `1,200 ms`） |

### 5.2 原始实测脚本与日志归档清单

全部实测脚本、结构化 JSON 与原始终端输出均落盘于 `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\scratch\`：

- `measure_cold_start.mjs`：DirectCut v1.5.0 隔离冷启动 3 轮自动化测量脚本；
- `m0_dc_cold_start.log` / `m0_dc_cold_start.json`：DirectCut 3 轮冷启动原始日志与统计汇总 JSON；
- `m0_ds_selftest.log`：DirectStudio `pnpm selftest` 实测完整日志（`45/45`）；
- `m0_ds_unit.log`：DirectStudio `pnpm test:unit` 实测完整日志（`12/12`）；
- `m0_ds_mcp.log`：DirectStudio `pnpm test:mcp` 实测完整日志（`51/51`, `61.47s`）；
- `m0_ds_ui.log`：DirectStudio `pnpm test:ui` 实测完整日志（`35/35`, `0 errors`, `70.94s`）。
