# DirectCut v2.0.0 对标 OpenTV 新一代流式创作画布架构设计

> 作者：方知微 (Fang Zhiwei) (`@superfang119`) | 许可：`GPL-3.0-or-later OR Commercial`

## 1. 背景与设计原则
基于对 `nexu-io/opentv` 创作画布（23 份核心源码）的源码级对标，结合 DirectCut **零第三方重型图依赖（原生 DOM/SVG + RAF）**与**同进程 C++20/WebGPU 4K60 剪辑时间线**优势，一次性完成 Phase 1–3 全量升级。

## 2. P0 修复与 C++20 双向图同步闭环
- **修复前后端协议错位**：[studio_model.cpp](../../native/studio/src/studio_model.cpp) 与 [mcp-tools.ssot.json](../../schemas/mcp-tools.ssot.json)（工具 `#123 mutate_canvas_graph`，严格维持 `135/5/9/14` 基线）同时兼容 `deleteNodeIds`/`removeNodeIds`、`connectEdges`/`addEdges`、`disconnectEdgeIds`/`removeEdgeIds`。
- **断线反向解绑**：移除边前自动解绑 `StudioShot` 的 `first_frame_asset_id`、`last_frame_asset_id`、`motion_video_asset_id`/`path` 或对应 `refs`，杜绝 `sync_canvas_from_project` 时旧边复活。
- **真分镜创建与级联过期**：`createLinkedEntities`（默认 `true`）在新增无 `refId` 的 `shot` 节点时自动创建真实 `StudioShot` 并原子重映射 `tmpId -> node_shot_<id>`；`StudioModel::add_take` 清除当前节点 `stale` 并沿 DAG BFS 传播 `data.stale = true` 至下游已完成节点。
- **创作生产力原语**：原生支持 `alignNodes`（`left`/`top`/`center-y`/`distribute-x`）、`duplicateNodeIds` + `branchAb`（一键 A/B 分支抽卡换 seed）、`fanoutStage3dCameras`（3D 导演台多机位扇出为分镜并连线资产）。

## 3. 前端模块化架构（0 硬编码中文、0 `⌘`、四主题高对比度）
- **纯函数内核**：`apps/desktop/src/renderer/src/studio/components/canvas/canvasPortsAndLayout.ts`（画幅自适应尺寸、通道与兼容判定、无重叠出生坐标、拓扑排序、`@` 上游引用收集）。
- **语义流光边**：`SemanticEdgesLayer.tsx`（`overflow: visible` 无限 SVG、通道配色、运行态虚线流光动画、中点语义胶囊标签与悬停一键断线、拖拽实时贝塞尔箭头连线）。
- **画幅自适应富媒体卡**：`CanvasRichNodeCard.tsx`（`React.memo`、`9:16`–`21:9` 无裁切比例、视频节点内联播放/拖帧/静音 HUD、屏幕恒定尺寸 5 键 `NodeActions`、3D 机位扇出卡、`export` DirectCut 时间线汇聚卡）。
- **交互菜单与浮动栏**：`QuickConnectMenu.tsx`（空白松手/单击端口弹出上下游衍生菜单）、`CanvasFloatingBars.tsx`（底部 `CanvasBottomBar`、`MultiSelectBar`、`CanvasContextMenu`、`CanvasMediaLightbox`）。
- **原位参数坞与 `@` 引用**：`PromptMentionInput.tsx`（缩略图芯片定位源节点、`@` 触发资产候选并自动建边绑定）、`NodeParamDock.tsx`（选中节点正下方自适应翻转悬浮胶囊坞、450ms 防抖自动保存、`Ctrl+Enter` 直跑）。
- **总装与时间线直通**：`CanvasStudioView.tsx` 与 `ComposeStage.tsx`（光标中心缩放、触控板双指平移、`V/H/Space/Ctrl+D/Ctrl+A/Del/F/Esc`、框选多选、OS 文件/资产库直拖上画布、一键 `studio_shots_to_timeline` 推轨与增量更新过期镜头）。

## 4. v2.5 单点微交互全面反超（6 项补齐）
- **卡面多版本 Take 快速轮播 & 视频定格帧续写下一镜**：`CanvasRichNodeCard` 内建 `‹ m/n ›` Take 翻页胶囊（`set_active_take` 联动下游 BFS `stale` 传播）与 `A/B` 分支徽章；视频 HUD 新增一键离屏抽帧 → 保存 PNG → 导入资产 → 在右侧创建 `i2va` 续写分镜并连 `first_frame` / `flow` 边。
- **运行前预检弹窗与分支作用域**：新建 `CanvasRunReviewModal`（`Reuse / Run / Blocked` 分类、行内修复下拉、一键自动纠偏全部、强制重跑勾选），底栏运行钮旁附 `Active branch / Stale only / All shots` 分支作用域菜单。
- **画布级原子 Undo/Redo 闭环**：SSOT `#123 mutate_canvas_graph` 扩展 `historyAction: undo | redo` 并返回 `canUndo/canRedo/undoDepth/redoDepth`；修复被动 `sync_canvas_from_project(false)` 清空 Redo 栈的隐患；底栏与全局快捷键无缝衔接。
- **引擎-模式联动与导演风格预设**：`NodeParamDock` 根据 `ENGINE_CAPABILITY_MAP` 禁用不兼容引擎并在切换模式时自动回退至 `auto`；新增 `+ 风格` 弹窗（3 大分类 9 项清透院线光学预设，幂等增删）。
- **`@` 原子退格与芯片双向联动**：`PromptMentionInput` 支持 `Backspace` 整颗删除 `@[名称]` 标记，并在顶栏已引用芯片上提供 `×` 移除按钮。
- **轻量多子画布页签 & 输入手势显式切换**：视口左上角悬浮 `CanvasPagesBar`（`assignCanvasPage` 经 `make_or_preserve` 无损持久化），底栏新增 `Auto / Mouse / Pad` 手势模式切换按钮。

## 5. 验证覆盖
- C++ 自测：`canvas_v2.bidirectional_stale_align_branch_fanout` + `canvas_v2_5.undo_redo_take_switch_and_pages`（`pnpm studio:selftest 52/52`）
- HTTP MCP E2E：`CANVAS_V2.bidirectional_mutate_stale_align_branch_and_3d_fanout` 含 `v25(undo, keepsRedo, redo, page)`（`pnpm test:mcp 111/111`）
- CDP 真机 UI E2E：`M15_opentv_canvas_v2_dock_quickconnect_and_bars` 含 `pages` / `inputMode` / `undoRedo` / `presets` / `reviewModal` + 既有 `M08`/`M09`/`M12`/`M14`/`UI.11`（`pnpm test:ui 38/38`）
