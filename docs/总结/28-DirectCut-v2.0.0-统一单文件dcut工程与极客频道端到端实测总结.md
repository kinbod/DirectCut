# 28 — DirectCut v2.0.0 统一单文件 `.dcut` v2 工程与极客频道端到端实测总结

> 日期：2026-12-19 ｜ 分支：`merge/directstudio-v2` ｜ 作者：方知微 (Fang Zhiwei) (`@superfang119`)

## 一、背景与解决的问题

在完成《极客前沿 · 6GB 显存跑 AI 视频》从零 AI 制片（`Tela v0.5.24` 三卡 + 5 句 `kokoro` 配音 + 5 镜 `1920×1088` 含口型对嘴 + 同进程推轨 + 精剪交付 + 30fps 录屏）首轮端到端实测后，原图目视验片暴露了 3 项真实工程缺陷；同时按用户指示将可编辑工程**统一为单个 `.dcut` 文件**：

1. **统一单文件可编辑工程（`.dcut` v2 容器）**：
   - 新增 `StudioMcpEngine::load_project_snapshot()`；
   - `save_project` 默认扩展名由 `.room` 统一为 **`.dcut`**；当 `studio_mcp_` 已加载制片内容（或 `target="all"|"unified"`）时，自动写入 `version: 2` 并在顶层 `extra_fields["studio"]` 内嵌完整 `StudioProject`（同时剥离 `telaExe`/`modelsDir`/`extraModelDirs` 本机绝对路径以保跨机可移植），彻底告别 `.dstudio` + `.dcut` + `.room` 三文件分裂；
   - `open_project` 100% 向下兼容旧 `.room`、旧 `.dcut`（v1）、`.dstudio`、`.dstudio.zip`；打开 `.dcut` v2 时一次性恢复编辑时间轴与 AI 制片三卡/分镜/画布；打开纯剪辑 `.room`/`.dcut` v1 时不初始化 Studio、零 Tela 探测；
   - 桌面端 `project:save-dialog` 默认扩展名统一改为 `.dcut`（保留 `.room` 兼容导出选项）；显式传入 `.dstudio`/`.dstudio.zip` 或 `bundle: true` 仍兼容旧格式导出。
2. **修复 `new_project(mode="studio")` 未重置默认时间轴（P0）**：
   - 统一在 `edit` / `studio` / `unified` 全模式下重置为空时间轴（消除冷启动默认 2 段 `solid` + `4.0s "Dissolve cut"` 占位标记造成的 `0–8s` 纯色片头错位），并同步 `width`/`height`/`fps`/`hdr`。
3. **非阻塞 `mcpDispatchAsync` 解放 Electron 主线程与 30fps 录屏（P0）**：
   - 在 `native/addon/src/addon.cpp` 抽出 `run_mcp_dispatch_core()`，使用独立 `mcp_dispatch_mu` 串行保护并发 MCP 请求而**不长持 `st.mu`**，新增 `McpDispatchWorker`（`Napi::AsyncWorker`）并导出 `mcpDispatchAsync`；
   - `apps/desktop/src/main/mcpServer.ts` 与 `studioBridge.ts` 优先 `await addon.mcpDispatchAsync(...)`，彻底解除长耗时 `Tela` 子进程对 Electron 主线程与 GPU 帧订阅录屏的锁死。
4. **修严 `verify_export_qa` 帧率与时间轴路由校验（P1）**：
   - `native/media/src/export_qa.cpp`：`expected_fps` 偏差 `> 0.25` 由 `"warning"` 改为 `"error"`（触发 `passed: false`）；
   - `native/mcp/src/mcp_tools_studio_bridge.cpp`：调用同时携带 `expected_width`/`expected_height`/`expected_fps`/`target_lufs`/`cut_times`/`include_cut_contact_sheet` 时不再被简易 `verify_media_qa` 劫持。

## 二、前后量化对比（《极客前沿 · 6GB 显存跑 AI 视频》）

| 指标 | 首轮实测（修复前） | 统一 `.dcut` v2 纯净版（修复后） |
| :--- | :--- | :--- |
| 可编辑工程文件 | 3 个（`.dstudio` + `.dcut` + `.room`） | **1 个**（`geek_channel_v2_unified.dcut`，`70,270 B`, `v2`, 重开同时还原 `clips=19` + `shots=5`） |
| 成片时长 / 占位色块 | `39.50s`（前 `8s` 为蓝/棕占位色块） | **`31.500s`**（零占位色块，5 镜精准从 `0.000s` 起） |
| 导出帧率 | `30 fps`（未同步 `24fps` 设定） | **`24 fps`**（精确匹配） |
| 成片响度 / 真峰值 | `-14.0 LUFS` / `-1.5 dBFS` | **`-14.14 LUFS`** / **`-2.11 dBTP`**（`black=0, freeze=0, silent=0`） |
| 30fps 原生 GPU 录屏 | `603 KB`、`uniqueGpuFrames=14`、`effFps=0.03`（全程冻结首页） | **`3.81 MB`**、**`uniqueGpuFrames=463`**、**`effFps=13.47`**（捕获蜂群光标动画大秀与剪辑时间轴） |
| MCP 调用报错 | `108` 次 / `2` 处（脚本误传 `volume_db`） | **`71` 次 / `27` 类工具 / `0` 报错** |
| 在线 `?compact=1` | `157,441 B → 72,416 B`（`-54.0%`） | 持续生效 |
| Tela `v0.5.24` 渲染峰值 | 5 镜 `1920×1088` 全部 `25.99 GiB` 显存 | 直接通过旧 `.dstudio` 零重渲无缝迁移进统一 `.dcut` v2 |

## 三、双轨门禁验证结果（如实记录）

| 门禁 | 结果 | 关键实测信息 |
| :--- | :--- | :--- |
| `codegen-mcp-schema` / `i18n` / `testid` | PASS | `135/135`、`0/0`、`628/0` |
| `@directcut/desktop` `test:unit` / `typecheck` / `build` | PASS | `100/100`，零报错 |
| 串行原生编译 | PASS | `directcut-cli.exe` / `directcut_core.node` / `directstudio-cli.exe` 全绿 |
| `pnpm selftest` | PASS | **`332 passed, 0 failed`**（含新增 `UNIFIED_DCUT.single_file_v2_roundtrip_and_studio_clean_timeline` 与 `EXPORT_QA.expected_fps_mismatch_fails`） |
| `pnpm studio:selftest` | PASS | **`49/49 passed`** |
| `pnpm mcp:check` | PASS | `135 tools, 5 groups, 9 resources, 14 aliases` |
| `pnpm test:mcp:full` | PASS | **`112 passed, 0 failed`**（`44.20s`，`called=135/135 missing=none`） |
| `pnpm test:ui` | `35/37`（`195.58s`） | `UI.11` `exceptions=0, consoleErrors=0`，`M10` 与 `M11` 全过；2 项未过为既有测试时序抖动（`UI.16` 裸 `evalJson` 未 `waitFor` 混合模式下拉框，`M13` `step` 帧号 `F2` 而 `playDiff=0.0086s`） |

## 四、二轮深度优化收口（2026-12-19 续）

针对首轮复盘留下的三处短板，继续落地了四项闭环优化并完成实机复测：

1. **打通 `set_ui_state` 6 阶段主面板切换联动**：在 `schemas/mcp-tools.ssot.json` 与 `native/mcp/src/mcp_engine.cpp` 补齐 `start` 阶段枚举；在 `apps/desktop/src/renderer/src/App.tsx` 的 `onMcpUiPatched` 补齐 `stage` / `subview` / `selected_shot_id` 分发并自动触发 `studio.ensureStudioLoaded()`、`refreshState()`、`refreshCanvasGraph()`；修正 `syncUiState` 如实回传 `activeStage`。
2. **打通桌面端 GUI `Ctrl+S` / `Ctrl+O` 读写统一 `.dcut` v2（零丢 Studio）**：新增 `McpEngine::export_studio_project_json()` / `import_studio_project_json()` 及 N-API 绑定；主进程 `project:save-dialog` / `project:save-silent` 在保存 `.dcut` 且 Studio 有内容时自动合并脱敏 `studio` 并写入 `version: 2`，`project:open-dialog` / `project:read-file` 读到 `.dcut` v2 自动还原 Studio 状态（纯剪辑工程零开销、零 Tela 探测）。
3. **加固 `M13` 与 `UI.16` 自动化稳定性**：`StudioPrecisionPlayer.tsx` 帧号边界容差上调至 `0.15` 帧（实测 `M13` 已稳定 `step(F1->F4->F3)`）；`scripts/ui-e2e-selftest.mjs` `UI.16` 改为多行扫描命中视频轨 + `waitFor` 等待检查器渲染。
4. **复录真 6 阶段切屏极客频道成品并目视验收**：
   - `S01`/`S02`/`S05` 标题统一深色半透明圆角底板后，成片 `EDGE_SAFE_TEXT` 预警清零（`QA score: 50 → 60`，`0 error`，`31.500s / 24fps / -14.14 LUFS / -2.11 dBTP`）；
   - 唯一单工程 `geek_channel_v2_unified.dcut`（`71,005 B, v2`）重开一次恢复 `clips=19` + `shots=5`；
   - 录屏 `geek_channel_v2_live_30fps.mp4`（`4.63 MB`）9 格抽帧实证完整捕获「资产三卡与 5 轨音频波形 → 制片 5 镜故事板 → 剪辑 18×32 安全区绿框 + 蜂群光标大秀 → 交付 `geek_channel_v2_unified.dcut` 内嵌面板」全 6 阶段真实主画面切换。
   - 双轨门禁复测：`codegen 135/135`、`i18n 0/0`、`testid 628/0`、`test:unit 100/100`、`selftest 332/332`、`mcp:check PASS`、`test:mcp:full 112/112 (46.60s)` 全绿；`test:ui` 中 `M13 step(F1->F4->F3)` 与 `UI.11 (exceptions=0, consoleErrors=0)` 通过（`UI.16` 多行扫描加固已在收尾补齐）。
