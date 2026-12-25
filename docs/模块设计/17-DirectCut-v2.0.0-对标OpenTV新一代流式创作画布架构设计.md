# DirectCut v2.0.0 对标 OpenTV 新一代流式创作画布架构设计

> 作者：方知微 (Fang Zhiwei) (`@superfang119`) | 许可：`GPL-3.0-or-later OR Commercial`

## 1. 背景与设计原则
基于对 `nexu-io/opentv` 创作画布（23 份核心源码）的源码级对标，结合 DirectCut **原生 DOM/SVG 业务卡片**与**同进程 C++20/WebGPU 4K60 剪辑时间线**优势完成 Phase 1–3 升级；当前画布底座已迁移至 React Flow，见第 7 节。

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

## 6. v2.11.0 画布导航与输入易用性

参考 `nexu-io/opentv` 提交 `ad7e543156deed983d6ecafd0302546b217c4f0e` 的 `CanvasWorkspace.tsx`、`CanvasBottomBar.tsx`、`MultiSelectBar.tsx` 与 `CanvasContextMenu.tsx`，沿用 DirectCut 既有 DOM/SVG 画布、图状态和 MCP 同步路径补充以下交互：

- **直接缩放控制**：底栏百分比按钮打开缩放面板，提供 `8%–300%` 滑杆、`50/75/100/125/150/200%` 预设，以及适配全部和适配所选入口；缩放继续以视口中心为锚点。
- **快捷导航**：`0` 恢复 `100%`，`Ctrl/⌘+0` 适配全部，`Ctrl/⌘+=`／`Ctrl/⌘+-` 缩放，`Shift+F` 适配所选节点。`Ctrl+1–6` 保留给主工作台切换，画布撤销／重做继续由全局快捷键统一管理。
- **明确选择输入模式**：输入设备按钮展开 `自动 / 鼠标 / 触控板` 菜单，当前项可见；选择持久化到 `directcut.canvas.inputMode`，重启后恢复。
- **输入与焦点保护**：输入法合成期间跳过画布快捷键；窗口失焦时清除按住 Space 的临时平移状态，避免返回画布后仍停留在平移工具。
- **就地操作指南**：底栏帮助按钮提供导航、缩放、连线与选择快捷键说明，支持 Escape 关闭；缩放菜单、输入菜单和帮助面板共用外部点击关闭逻辑，并在小视口限制尺寸。

真实 CDP 点击级回归与全栈验收见 [66-DirectCut-画布易用性与OpenTV交互借鉴验收报告.md](../测试/66-DirectCut-画布易用性与OpenTV交互借鉴验收报告.md)。

## 7. v2.11.0 React Flow 13.1 受控画布底座

新增 `@xyflow/react@^13.1.0`，以 `ReactFlowCanvas.tsx` 作为既有 `StudioCanvasGraph` 与 React Flow 之间的适配层：

- **受控节点与业务卡复用**：将原生节点 `id/x/y/width/height` 映射为 React Flow 节点；`CanvasRichNodeCard` 通过 `flowLayout` 关闭旧的绝对坐标定位，保留分镜、资产、Take、A/B、运行状态和媒体控制。
- **受控视口**：`pan/zoom` 是唯一视口状态源，通过 `viewport` 与 `onViewportChange` 同步；浮动参数坞继续读取同一状态，避免 React 状态与 React Flow 内部视口相互覆盖。
- **统一位置写回**：拖动中的坐标只更新 Renderer；最终 `position.dragging=false` 变更批量映射为 `updateNodes`，按当前图 revision 调用既有 MCP 原生路径。
- **真实尺寸适配**：测量结果按节点 ID 保留，避免受控节点更新时重置 `measured`；根据业务节点坐标与当前 React Flow 卡片 DOM 尺寸计算边界，再以统一边距与中心公式计算受控视口；缩放范围为 `8%–300%`。
- **受控语义边**：原生 `StudioCanvasEdge[]` 映射为 React Flow 的真实 `Edge[]`；自定义边保留通道颜色、标签、运行流光、选中与断开行为，拖拽中的临时连线继续使用 `ViewportPortal`。端口快速连线继续使用既有上下游业务规则。
- **导航与焦点**：React Flow 负责框选、多选、拖拽和可拖动／缩放的小地图；Space 由 `useKeyPress` 管理并在窗口失焦时复位，其余画布快捷键继续执行输入框与 IME 守卫。

迁移后的真实回归与截图验收记录见 [67-DirectCut-ReactFlow受控画布迁移验收报告.md](../测试/67-DirectCut-ReactFlow受控画布迁移验收报告.md)。

## 8. 画布图编辑、恢复与输入补全

- **选择与删除**：节点和边分别维护有序多选集合；点击节点默认清空边选择，点击边默认清空节点选择，Shift／Ctrl／Cmd 支持追加选择。Delete／Backspace 通过一次 `mutate_canvas_graph` 原子删除当前节点与边选择，受保护的时间线出口不进入可删除节点集合。
- **真实边重连**：React Flow `onReconnect` 读取旧边和新端点，先校验节点类型兼容性与自环，再通过同一次原生图操作 `connectEdges + removeEdgeIds` 替换旧边。新边 ID 在操作成功后进入选中态，Undo 恢复重连前端点。
- **子图复制粘贴**：`canvasInteractionModel.ts` 保存深拷贝的节点快照并过滤受保护节点；粘贴时依据全部源节点的最小世界坐标与当前指针／右键落点计算 `duplicateOffset`。既有 `mutate_canvas_graph` 的 `duplicateNodeIds` 配合 `duplicateInternalEdges=true` 重映射内部边端点，返回 `createdNodeIds` 供新子图一次性选中；复制镜头复用原生实体复制与历史快照路径。
- **提示词重名消歧**：`@` 上游和资产候选按规范化名称分组，重名项稳定排序为 `名称 · 1`、`名称 · 2`。菜单、引用 chip、插入的 `@[名称]` 与原子删除共用同一显示名称。当前已升级为 Lexical 行内引用节点，稳定身份与兼容文本格式见第 10 节。
- **触控连线**：端口拖拽统一使用 Pointer Events 与指针捕获；释放时以 `document.elementFromPoint` 命中实际指针下的节点，并保留已有 hover 状态兜底，避免触控无 hover 或指针捕获导致无法连接。
- **定位与失败恢复**：镜头定位立即提交目标视口并避让参数坞；失败恢复按镜头只保留最新失败任务，支持原因分组、镜头定位、组重试和全部重试，错误通过既有 `explainRenderFailure` 转为可操作提示。

真实鼠标、Shift 多边选择、重连、触控连线、复制粘贴、Undo 和隔离失败队列回归见 [68-DirectCut-OpenTV领先画布能力追平验收报告.md](../测试/68-DirectCut-OpenTV领先画布能力追平验收报告.md)。

## 9. 统一提示词输入控件

`PromptTextarea` 与 `PromptTextInput` 为提示词和 AI 创作指令提供共享清空、文本剪贴板读取和右键粘贴能力。控件记录右键按下前的选区，粘贴通过 `replacePromptSelection` 计算新文本与光标位置；右键菜单以 Portal 挂载至 `document.body`，避免参数坞 transform 改变固定定位的包含块。Electron preload 的 `directStudio.readText()` 连接主进程 `clipboard.readText()`，无新增 MCP 工具。

节点参数坞对同一节点的未保存修改跳过外部表单重置；节点检查器只在节点、镜头或语言实际变化时初始化。保存仍沿用既有 `mutate_canvas_graph`、`update_shot` 和各业务模块回调。

覆盖范围与真实 UI 验收见 [69-DirectCut-提示词清空与右键粘贴验收报告.md](../测试/69-DirectCut-提示词清空与右键粘贴验收报告.md)。

## 10. Lexical 行内引用、图片粘贴与分组恢复

### 10.1 行内引用身份与序列化

`LexicalPromptEditor.tsx` 与 `PromptMentionNode.tsx` 以 `DecoratorNode` 承载引用，节点内部保存 `PromptMentionRef`（`refId`、可选 `nodeId`／`assetId`、显示名称、类型和缩略图信息）。`getTextContent()` 仍输出 `@[显示名称]`，因此工程字段、`update_shot`／`mutate_canvas_graph` 和 450ms 防抖保存协议不变。

`promptMentionModel.ts` 负责三类纯转换：

- 旧提示词中的 `@[名称]` 仅在名称唯一时绑定；重名未消歧的旧文本保持普通文本，不任意绑定。
- 复制／剪切把 `PromptSegment[]` 与纯文本同时写入剪贴板；内部 JSON 带 `version: 1`，粘贴时优先按 `refId` 恢复身份并刷新当前元数据。普通外部文本回退到兼容文本解析。
- 受控外部 `value` 只在非 IME 合成且与 `lastSerializedRef` 不同步时重建节点，保留 `NodeParamDock` 的 dirty 守卫。

编辑器启用 `HistoryPlugin`，清空、引用插入和选区粘贴形成独立历史记录；Backspace／Delete 对相邻引用原子删除。菜单键盘导航、`Ctrl/⌘+Enter` 与 IME `isComposing`／`keyCode=229` 守卫集中在编辑器命令层。右键选区在 `pointerdown` 保存，菜单经 Portal 挂载，通过 `directStudio.readText()` 粘贴。普通非 `@` 提示框继续使用轻量 `PromptInput`。

### 10.2 剪贴板图片入画布

画布文档级 `paste` 监听跳过 input、textarea、select、contenteditable、弹窗和非当前画布目标，避免抢占文本粘贴。`clipboardImageModel.ts` 负责 PNG／JPEG／WebP 过滤、SHA-256 内容哈希、`clipboard_<hash>` 文件名及横向多节点布局。

- 文件带本地路径时直接使用该路径；无路径的位图经 FileReader 转为 data URL，保存到工作区 `stage3d_captures`，再导入素材库。
- 剪贴板只有位图时，主进程只读 `clipboard:read-image` 通过 `nativeImage` 输出 PNG data URL，经 `directStudio.readImage()` 返回；空剪贴板返回 `null`。
- 先按规范化 `filePath` 复用已有资产，并在当前批次缓存新导入 ID；`onImportDroppedFile` 统一使用原生要求的 `path` 参数并读取 `assetId`。相同资产可放置为多个不同节点。
- 所有新增节点通过一次 `onMutateGraph({ addNodes })` 提交并选中，所以一次 Undo 移除全部新节点；素材入库本身不回滚。内部节点剪贴板的 `Ctrl+V` 采用 120ms 兜底并与真实 `paste` 事件合并去重：图片事件到达时取消内部兜底，没有 `paste` 事件时内部节点仍可粘贴；兜底定时器只在卸载时统一清理。

### 10.3 按原因分组的恢复中心

`canvasInteractionModel.ts` 的 `groupFailedShotJobs` 先复用 `collectFailedShotJobs` 取得每镜头最新任务并过滤已删除镜头，再直接调用 `explainRenderFailure(error, lang).category` 分组。最新状态非 `failed` 的镜头会自动消失，不维护第二份失败列表。

`CanvasRecoveryBar.tsx` 默认只显示紧凑摘要。展开后每个类别显示共享解释标题、说明、镜头数和镜头定位按钮，并提供组重试和全部重试。所有重试均回到 `onRunShotsBatch`／`onRenderShotDraft`，`pendingGroup` 与 `busy` 共同防重复；Escape 收起并把焦点还给分组切换按钮。分组高度和内部滚动限制保证在 1280×800 下不溢出视口。

完整实测与系统剪贴板环境限制见 [70-DirectCut-画布富文本图片与恢复中心验收报告.md](../测试/70-DirectCut-画布富文本图片与恢复中心验收报告.md)。
