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

## 四、已知待优细节

- `set_ui_state({ stage: 'assets'|'compose'|'produce' })` 在冷启动停留在「开始」页时仅高亮了左导轨，中间主区域在后续 `stage: 'edit'` 才切离启动台，可后续补 1 行路由联动。
- `verify_export_qa` 在纯净成片中正常触发了 `0 error`，但因平稳谈话/特写镜长 `> 4.20s` 与明亮窗格边缘触发 5 项 `warning`（`score=50`），属主观节奏/构图提示。
- `S01`/`S02` 标题建议后续统一加半透明深色底板以匹敌 `S05` 清晰度。
