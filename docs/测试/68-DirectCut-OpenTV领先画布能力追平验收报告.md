# DirectCut OpenTV 领先画布能力追平验收报告

> **日期**：2026-12-25<br>
> **版本**：DirectCut v2.11.0<br>
> **范围**：受控语义边、边多选与重连、子图复制粘贴、定位动画、失败恢复、提示词重名消歧与 Pointer Events 连线<br>
> **架构说明**：[17-DirectCut 对标 OpenTV 新一代流式创作画布架构设计](../模块设计/17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md)

## 1. 本轮交付范围

以 [66 号报告](66-DirectCut-画布易用性与OpenTV交互借鉴验收报告.md) 的导航与输入改进、[67 号报告](67-DirectCut-ReactFlow受控画布迁移验收报告.md) 的 React Flow 13.1 受控底座为基础，本轮补齐图编辑与失败恢复能力：

| 能力 | 落地行为 |
|---|---|
| 真实受控边 | 原生 `StudioCanvasEdge[]` 映射为 React Flow `Edge[]`，保留通道颜色、端口标签、选中、运行流光和断开按钮 |
| 多边选择 | 点击选择单条边，Shift／Ctrl／Cmd 追加选择；Delete／Backspace 一次删除全部已选边，Undo 恢复 |
| 边重连 | 拖动 React Flow 重连端点，在同一次原生图事务内添加新 ID 边并移除旧边；新边保持选中，Undo 恢复原端点 |
| 子图复制粘贴 | Ctrl+C／Ctrl+V 与右键入口共用快照；按指针世界坐标落点，复制内部边并选中新节点；一次 Undo 移除完整子图及复制镜头 |
| 视图定位 | `requestAnimationFrame` 平滑定位可取消，考虑当前缩放与参数坞高度；新指针或缩放操作可中断旧动画 |
| 提示词消歧 | 同名上游／资产显示为 `名称 · 1`、`名称 · 2`；菜单、chip、插入 token 和原子删除使用相同名称 |
| 触控连线 | 端口使用 Pointer Events 与指针捕获；释放时按实际指针坐标命中目标，避免依赖触控不存在的 hover |
| 失败恢复 | 每个镜头仅显示最新失败任务；提供白话错误、镜头定位及批量重试，沿用真实渲染队列 |

提示词编辑器继续使用轻量 `textarea` 和确定性 token。本轮没有引入富文本框架，也没有新增 MCP 主工具；既有 `mutate_canvas_graph` 增加复制偏移和内部边控制参数，SSOT 总数保持 **148**。

## 2. 关键实现

- [`ReactFlowCanvas.tsx`](../../apps/desktop/src/renderer/src/studio/components/canvas/ReactFlowCanvas.tsx)：自定义 `SemanticFlowEdge`、受控边选择、`onReconnect`、业务 Handle、节点尺寸缓存与可视元素渲染。
- [`CanvasStudioView.tsx`](../../apps/desktop/src/renderer/src/studio/components/CanvasStudioView.tsx)：节点／边选择状态、原子删除、重连、剪贴板、快捷键、定位动画与失败恢复入口。
- [`canvasInteractionModel.ts`](../../apps/desktop/src/renderer/src/studio/components/canvas/canvasInteractionModel.ts)：受保护节点过滤、深拷贝快照、子图落点、重名消歧与最新失败任务筛选。
- [`CanvasRecoveryBar.tsx`](../../apps/desktop/src/renderer/src/studio/components/canvas/CanvasRecoveryBar.tsx)：失败摘要、定位与重试控件。
- [`ComposeStage.tsx`](../../apps/desktop/src/renderer/src/stages/ComposeStage.tsx)：复用 `mutate_canvas_graph` 写回图并返回 `createdNodeIds`，粘贴后同步分镜与任务状态。
- [`studio_model.cpp`](../../native/studio/src/studio_model.cpp)：`duplicateOffset`、`duplicateInternalEdges`、端点重映射及历史快照。
- [`mcp-tools.ssot.json`](../../schemas/mcp-tools.ssot.json)：新增复制参数字典，C++／TS 生成物保持严格同步。

## 3. 唯一失败项与根因修复

第一轮完整 HTTP MCP 为 **127/128**，148/148 工具均调用成功；唯一失败为 `CANVAS_V2` 新增复制撤销断言。实际通过偏移复制和内部边复制，但 `pasteUndo=false`。

根因位于 `build_synced_canvas_graph`：旧逻辑将所有 `edge_` 前缀都视为系统自动边，导致 Undo 重建时误删用户边。React Flow 的重连边、复制内部边以及 MCP 自定义边都可能使用该前缀。

修复后只在 **ID 与受管端点同时匹配** 时识别自动生成的首帧、尾帧、运动、引用、镜头流、出口和字幕边；其他自定义 `edge_*` ID 均保留。Studio 回归进一步验证：

1. 原内部边在 Undo 后按原 ID 恢复。
2. 复制子图的 `edge_paste_*` 内部边在 Redo 后恢复。
3. 再次 Undo 移除所有复制节点，后续历史测试保持原状态。

第二轮完整 HTTP MCP 为 **128/128**，`pasteUndo=true`，其余回归同时通过。

## 4. 自动化覆盖

### 4.1 纯函数与原生回归

- 新增 4 项画布模型单测：深拷贝与保护节点、子图偏移、确定性重名标签、最新失败任务去重。
- Studio `canvas_v2_5.duplicate_offset_internal_edges_atomic` 覆盖精确偏移、内部边、一次 Undo、Redo 与再次 Undo。
- HTTP MCP `CANVAS_V2` 新增 `duplicateOffset={x:135,y:90}`、两节点复制、内部边端点重映射、原子重连和一次撤销断言。

### 4.2 真实 CDP 点击级回归

M15 扩展真实 Electron 输入与原生图双重校验：

- 创建两个同名上游节点，确认 `@` 菜单出现 `Canvas Mention Twin · 1/2`。
- Ctrl 多选脚本与镜头，Ctrl+C／Ctrl+V 在指针落点复制，核对新 ID、内部边、新节点选择、原节点坐标与镜头数量。
- Shift 选择两条真实边，Delete 后原生图同时移除；Undo 按原 ID 恢复。
- 拖动 `.react-flow__edgeupdater.target` 到另一业务节点，核对旧边消失和新端点，再 Undo。
- 使用 CDP `Input.dispatchTouchEvent` 完成真实触控连线。

新增 M32 使用第二个隔离 Electron 实例与独立缓存、配置、端口，以本机 Node 可执行文件作为必然失败的受控测试进程，验证真实任务失败后显示恢复条、定位镜头并重试产生新任务 ID。测试不读取或修改用户引擎配置，结束后回收实例。

## 5. 全栈验收矩阵

| 门禁 | 实测结果 |
|---|---|
| 测试脚本 `node --check` | UI 与 MCP 脚本语法通过 |
| `pnpm typecheck` | 主进程与 Renderer TypeScript 检查通过 |
| `pnpm build` | Electron 主进程、preload 与 Renderer 生产构建通过 |
| `pnpm test:unit` | **224/224**，`66` suites，`0 failed` |
| DirectCut 原生 | **353/353**，`SELFTEST OK` |
| Studio 原生 | **62/62**，含复制内部边历史回归 |
| SSOT 严格检查 | **148/148**，`ssot_full_driven=true`，SHA-256 前缀 `17bad9fe4c2f` |
| Studio i18n | 扫描 `71` 个文件，硬编码中文 `0`，功能 emoji `0` |
| testid 冲突 | 扫描 `175` 个文件，`1120` 个静态 testid，冲突 `0` |
| MCP 探活 | **148 tools / 5 groups / 9 resources / 14 aliases** |
| 完整 HTTP MCP | **128/128**，`called=148/148 missing=none`，耗时 **54.09s** |
| 完整 CDP UI | 尚未形成全绿记录；最近一次完整回归在既有 M13 双视频同步播放等待超时，需后续复跑确认画布段与 M32/M33 |

Windows 下使用 `npx pnpm@12.30.1 --config.verify-deps-before-run=false` 执行对应脚本；CDP 与完整 MCP 使用 Node 22。原生 CLI、Studio CLI 和 Node-API 插件均按串行方式重编。
