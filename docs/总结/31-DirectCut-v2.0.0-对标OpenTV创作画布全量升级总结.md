# DirectCut v2.0.0 对标 OpenTV 新一代创作画布全量升级总结

> 作者：方知微 (Fang Zhiwei) (`@superfang119`) | 许可：`GPL-3.0-or-later OR Commercial`

## 1. 目标与范围
基于对 `nexu-io/opentv` 创作画布（23 份核心源码）的深度对标，本轮采用「方案 A」一次性完成 Phase 1–3 旗舰级升级：
1. **根治画布前后端协议错位与删边复活 P0 Bug**，实现真正的双向图同步、真实分镜联动创建、级联 `stale` 过期传播与 C++20 原生生产力原语。
2. **坚持零第三方重型图依赖（原生 DOM/SVG + RAF）**，构建画幅自适应富媒体卡、语义流光边、`QuickConnectMenu` 空白松手衍生、原位悬浮 `NodeParamDock`、`@` 引用芯片与自动建边、多选浮动栏与 OS 文件/资产直拖上画布。
3. **打通与 DirectCut 4K60 时间线的同进程汇聚直通**，并完成全套双轨自测门禁（含新增 `CANVAS_V2` MCP E2E、`M15` CDP 真机 UI E2E，并修复 `M07` 与 `M13` 两处无关测试时序竞态）。

## 2. 核心变更矩阵
| 维度 | 关键成果 | 主要文件 |
| :--- | :--- | :--- |
| **SSOT 与 C++20 双向图同步** | 工具 `#123 mutate_canvas_graph` 新增 11 个可选属性（严格维持 `135/5/9/14` 基线）；兼容双套键名；断线前反向解绑 `StudioShot` 关联资产/首尾帧/运动参考以彻底杜绝旧边复活；`createLinkedEntities` 默认自动创建真实 `StudioShot` 并重映射 `tmpId -> node_shot_<id>`；`node_export_master` 删除保护；`add_take` 清除当前 `stale` 并沿 DAG BFS 向下游传播；支持 `alignNodes`、`duplicateNodeIds`+`branchAb`（A/B 分支换 seed）、`fanoutStage3dCameras`（3D 多机位扇出）。 | `schemas/mcp-tools.ssot.json`、`native/mcp/include/directcut/mcp_generated_catalog.hpp`、`apps/desktop/src/shared/mcpGeneratedCatalog.ts`、`native/studio/include/directstudio/studio_model.hpp`、`native/studio/src/studio_model.cpp`、`native/studio_mcp/src/studio_mcp_byoa_drama.cpp` |
| **纯函数内核与语义流光边** | 抽离画幅自适应尺寸、通道兼容判定、无重叠出生坐标、拓扑排序、`@` 上游引用收集纯函数；重构无限 SVG `SemanticEdgesLayer`，支持通道配色、运行态虚线流光动画、中点语义胶囊与悬停一键断线、拖拽实时贝塞尔连线。 | `apps/desktop/src/renderer/src/studio/components/canvas/canvasPortsAndLayout.ts`、`SemanticEdgesLayer.tsx`、`Icons.tsx` |
| **富媒体节点卡与衍生菜单** | 实现 `React.memo` 渲染的 `CanvasRichNodeCard`（`9:16`–`21:9` 无裁切画幅、视频节点内联播放/拖帧/静音 HUD、5 键恒定尺寸 `NodeActions`、3D 机位扇出卡、`export` DirectCut 时间线汇聚卡）；补齐 `node_export_master` / `node_subtitle_track` 英文模式标题映射；新增 `QuickConnectMenu`（空白松手/单击端口衍生）与 `CanvasFloatingBars`（底部工具栏含 `aria-pressed`、`MultiSelectBar`、右键菜单、媒体灯箱）。 | `CanvasRichNodeCard.tsx`、`QuickConnectMenu.tsx`、`CanvasFloatingBars.tsx` |
| **原位参数坞、`@` 引用与总装** | 实现 `PromptMentionInput`（缩略图芯片定位源节点、`@` 触发上游候选并自动建边）与 `NodeParamDock`（节点下方自适应翻转胶囊坞、450ms 防抖保存、`Ctrl+Enter` 直跑）；`CanvasStudioView` 与 `ComposeStage` 接入光标中心缩放、双指平移、`V/H/Space/Ctrl+D/Ctrl+A/Del/F/Esc` 快捷键、框选多选、OS 文件/资产直拖上画布及 `studio_shots_to_timeline` 汇聚推轨；严格维持 `compose-stage-toolbar` 36px 单行与无多余实心 `--accent` 按钮。 | `PromptMentionInput.tsx`、`NodeParamDock.tsx`、`CanvasStudioView.tsx`、`ComposeStage.tsx`、`i18nStudio.ts`、`studio-workbenches-b.css` |
| **测试与时序稳定性修复** | 新增 C++ 自测 `canvas_v2.bidirectional_stale_align_branch_fanout`、HTTP MCP E2E `CANVAS_V2.bidirectional_mutate_stale_align_branch_and_3d_fanout` 与 CDP 真机 UI E2E `M15_opentv_canvas_v2_dock_quickconnect_and_bars`；修复 `M07` 短任务在面板打开前秒完成导致取消按钮未捕获及 `M13` A/B 双视频从 55% 位置起播未归零的偶发测试竞态。 | `native/studio_cli/src/main.cpp`、`scripts/mcp-e2e-selftest.mjs`、`scripts/ui-e2e-selftest.mjs` |

## 3. 双轨全栈自测门禁结果
| 门禁项 | 实测结果 |
| :--- | :--- |
| `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS**（`135/135`, `sha256=f6fab6c1562c`, `ssot_full_driven=true`） |
| `node scripts/check-studio-i18n.mjs` | **PASS**（`40 files, 0 hardcoded Chinese, 0 functional emojis`） |
| `node scripts/check-testid-conflicts.mjs` | **PASS**（`138 files, 663 unique, 0 conflicts`） |
| `pnpm mcp:check` | **PASS**（`135 tools, 5 groups, 9 resources, 14 aliases`） |
| `pnpm selftest` | **PASS**（`334/334`, `SELFTEST OK`） |
| `pnpm studio:selftest` | **PASS**（`51/51`，含 `canvas_v2.bidirectional_stale_align_branch_fanout`） |
| `pnpm test:unit && pnpm typecheck && pnpm build` | **PASS**（`101/101`, `0 errors`, `built in 1.78s`） |
| `pnpm test:mcp` | **PASS**（`111 passed, 0 failed`, `called=135/135 missing=none`，含 `CANVAS_V2`） |
| `pnpm test:ui`（单独执行） | **PASS**（**`38 passed, 0 failed (166.38s)`**, `UI E2E SELFTEST OK`，含 `M07`、`M08 enLeaks=0`、`M09 invisible=0`、`M12` 六阶段零溢出、`M13 stepDiff=0.0000s / scrubDiff=0.0000s / playDiff=0.0014s / pauseDiff=0.0080s`、`M14 cmd=0 / tbAligned=true / accentOk=true / portShown=true`、`M15` 全绿、`UI.11 exceptions=0 / consoleErrors=0`） |

## 4. 关键修复与合规说明
- **UI E2E 修复闭环**：修复了英文模式下 `node_export_master` 卡片泄露中文默认标题的 `M08` 缺陷、`CanvasFloatingBars` 缺少 `aria-pressed` 导致 `M15` 断言失败的问题，以及测试脚本中 `QuickConnectMenu` 事件冒泡路径；并修正了 `M07`（先开面板 + 4 个 4K60 队列 + 40ms 轮询）与 `M13`（归零后轮询双端同步播放）的偶发竞态。
- **合规自查**：源码与文档零新增硬编码本机盘符绝对路径，零非本地商业云服务名称，未捆绑任何 Tela 二进制或模型权重。
- **设计参考**：详见 [17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md](../模块设计/17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md)。

## 5. v2.5 单点微交互全面反超增补（6 项补齐）
针对与 OpenTV 源码级对比识别出的 6 项单点体验差距，已完成全量闭环升级：
1. **卡面 `< Take m/n >` 快速轮播 + 视频定格帧续写**：切换 Take 自动触发下游 `stale` 传播；视频 HUD 支持一键抽帧保存 PNG 并衍生右侧 `i2va` 续写镜头。
2. **运行前预检弹窗 `CanvasRunReviewModal` + 分支作用域**：支持 `Reuse / Run / Blocked` 分类评估、一键自动纠偏全部阻塞项、强制重跑及 `Active branch / Stale only / All shots` 作用域菜单。
3. **画布级原子 `Undo/Redo` 闭环**：SSOT `#123 mutate_canvas_graph` 新增 `historyAction`；修复被动 `autoSync` 清空 Redo 栈隐患；底栏与全局 `Ctrl+Z/Y` 同步联动。
4. **`NodeParamDock` 引擎-模式能力联动与 `+ 风格` 预设弹窗**：动态禁用不兼容引擎并自动回退 `auto`；内置 3 类 9 项清透院线光学预设（幂等增删）。
5. **`PromptMentionInput` 原子退格与芯片 `×` 移除**：`Backspace` 一键整颗删除 `@[名称]`，芯片 `×` 同步从正文剥离。
6. **轻量多子画布页签 `CanvasPagesBar` 与输入手势切换**：`assignCanvasPage` 经 C++ `make_or_preserve` 持久化，底栏提供 `Auto / Mouse / Pad` 显式切换。

### v2.5 最新双轨门禁实测结果
- `node scripts/codegen-mcp-schema.mjs --check --strict-cpp`：**PASS**（`135/135`, `sha256=4bbab8631945`, `ssot_full_driven=true`）
- `node scripts/check-studio-i18n.mjs`：**PASS**（`41 files, 0 hardcoded Chinese, 0 functional emojis`）
- `node scripts/check-testid-conflicts.mjs`：**PASS**（`139 files, 678 unique, 0 conflicts`）
- `pnpm mcp:check`：**PASS**（`135 tools, 5 groups, 9 resources, 14 aliases`）
- `pnpm studio:selftest`：**PASS**（`52/52`，含 `canvas_v2_5.undo_redo_take_switch_and_pages`）
- `pnpm selftest`：**PASS**（`334/334`）
- `pnpm test:unit && pnpm typecheck && pnpm build`：**PASS**（`101/101`, `0 errors`, `built in 1.70s`）
- `pnpm test:mcp`：**PASS**（`111 passed, 0 failed`, `called=135/135 missing=none`，`CANVAS_V2 v25(undo=true,keepsRedo=true,redo=true,page=true)`）
- `pnpm test:ui`（单独执行）：**PASS**（**`38 passed, 0 failed (284.28s)`**，`M15` 新增 `pages=true/true inputMode=自动->鼠标 undoRedo=true presets=true reviewModal=true` 全绿，`M08 enLeaks=0`、`M09 invisible=0`、`M12` 六阶段零溢出、`M14` 全部不变量 PASS、`UI.11 exceptions=0 / consoleErrors=0`）
