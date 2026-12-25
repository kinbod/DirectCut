# DirectCut React Flow 受控画布迁移验收报告

> **日期**：2026-12-25<br>
> **版本**：DirectCut v2.11.0<br>
> **依赖**：`@xyflow/react 13.1.0` / `@xyflow/system 1.0.2`<br>
> **架构说明**：[17-DirectCut 对标 OpenTV 新一代流式创作画布架构设计](../模块设计/17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md)

## 1. 迁移范围

DirectCut 创作画布的节点渲染、拖拽、框选、多选、小地图和平移／缩放底座已迁移到 React Flow。既有 `StudioCanvasGraph`、原生 revision、MCP 操作、分镜与 Take 实体继续作为业务真源。

本轮保留并验收：

- 富媒体节点卡、节点参数坞、`@` 引用、节点右键菜单与媒体灯箱。
- 上游／下游快速连线、端口兼容状态、语义边标签、运行流光与断开操作。
- 多子画布、多选对齐、批量运行、撤销／重做、运行前检查与镜头上时间线。
- 鼠标／触控板输入模式、缩放面板、快捷键、Space 平移和窗口失焦恢复。

## 2. 最终实现

### 2.1 React Flow 适配层

新增 [`ReactFlowCanvas.tsx`](../../apps/desktop/src/renderer/src/studio/components/canvas/ReactFlowCanvas.tsx)：

- 将 `StudioCanvasNode` 映射为受控 React Flow 节点，业务卡通过 context 复用。
- `NodeChangeset` 按 React Flow 13 的可迭代变更协议处理位置、尺寸与选择。
- 节点位置在拖动过程中只更新 Renderer，最终 `position.dragging=false` 时批量调用既有 `updateNodes` 原生路径。
- `onlyRenderVisibleElements` 启用；测量结果按节点 ID 保存，防止受控节点对象更新时重置 `measured`。
- 小地图使用 React Flow 的 `pannable` 与 `zoomable` 能力，并保留节点类型颜色和选中状态。
- Space 使用 React Flow `useKeyPress`，窗口失焦由同一状态机复位。

### 2.2 受控视口与真实尺寸

[`CanvasStudioView.tsx`](../../apps/desktop/src/renderer/src/studio/components/CanvasStudioView.tsx) 中的 `pan/zoom` 通过 `viewport` 与 `onViewportChange` 驱动 React Flow，节点参数坞读取同一状态。

适配全部和适配所选使用业务节点坐标与当前卡片 DOM 的实际尺寸，沿用既有边距和中心定位公式。支持 `8%–300%` 缩放范围，避免纵向媒体卡因固定初始高度被错误测量。

### 2.3 业务卡与语义边

- `CanvasRichNodeCard` 新增 `flowLayout`，在 React Flow 中使用相对布局，由节点容器负责世界坐标定位。
- `SemanticEdgesLayer` 通过 React Flow 官方 `ViewportPortal` 渲染，继续处理通道颜色、标签、选中、运行状态和断开操作。
- 端口快速连线保留既有业务规则，无需复制一套实体创建或连线逻辑。

### 2.4 依赖与安装检查

`apps/desktop/package.json` 与 `pnpm-lock.yaml` 已登记 React Flow 13.1.0。`pnpm-workspace.yaml` 使用当前 pnpm 的 `allowBuilds` 格式明确许可 Electron 与 esbuild 构建脚本；`pnpm install --frozen-lockfile` 实测通过。

## 3. 真实 UI 验收

M15 新增并通过了以下真实 CDP 操作：

1. 检查 React Flow viewport、业务节点与原生节点的绑定。
2. 对照原生图的一条真实边，确认 Portal 中一条边和一条有效可见路径。
3. 用鼠标拖动镜头卡头，随后调用 `get_canvas_graph`，确认横纵坐标均已写回原生图。
4. 点击 `125%` 预设、普通 `0` 恢复 `100%`、`Ctrl+=` 放大至 `110%`。
5. `Ctrl+0` 适配全部、`Shift+F` 适配所选，几何断言均通过。
6. Space 进入平移，模拟窗口失焦后清除平移状态。
7. 既有参数坞、`@` 引用、快速连线、多子画布、撤销／重做、风格预设和运行检查全部通过。

最终 M15 关键结果：

```text
reactFlow=true dragPersisted=true
flowEdges: expectedEdges=1 inputEdges=1 edgeCount=1 visiblePaths=1
fitAll=true fitSelection=true
spacePan=true blurClear=true
help.visible=true help.inViewport=true barOverflow=0
inputMenu=true mouse=true auto=true
```

截图复核确认富媒体卡保持自然高度，语义边、参数坞、小地图和底部工具栏均实际渲染。完整 UI 最终 **54/54**，耗时 **219.18s**，`exceptions=0 consoleErrors=0`。

## 4. 全栈验收矩阵

| 门禁 | 最终结果 |
|---|---|
| 依赖冻结安装 | `pnpm install --frozen-lockfile` 通过；Electron 与 esbuild 构建许可明确 |
| `pnpm typecheck` | 主进程与 Renderer 通过 |
| `pnpm build` | Electron 主进程、preload 与 Renderer 生产构建通过 |
| `pnpm test:unit` | **220/220**，`65` suites，`0 failed` |
| SSOT 严格检查 | **148/148**，`ssot_full_driven=true`，SHA-256 前缀 `ba721e6dbaeb` |
| Studio i18n | 扫描 `69` 个文件，硬编码中文 `0`，功能 emoji `0` |
| testid 冲突 | 扫描 `173` 个文件，`1117` 个静态 testid，冲突 `0` |
| MCP 探活 | **148 tools / 5 groups / 9 resources / 14 aliases** |
| 完整 HTTP MCP | **128/128**，`called=148/148 missing=none`，耗时 **43.94s** |
| 完整 CDP UI | **54/54**，`exceptions=0 consoleErrors=0` |

完整 MCP 同时覆盖 `.dcut`／`.room` 往返、画布双向图同步、Undo/Redo、子画布、分镜上时间线、真实渲染与导出、安全门禁和本地模型推理。
