# DirectStudio UI 效率改版（P0–P2）阶段总结

- **日期**：2026-12-18
- **工程路径**：`E:\codexproject\DirectStudio`
- **版本里程碑**：`v1.0.0+BYOA` Round-3 → **5 流程阶段工作台 · 统一四区壳层 · 共享组件去重 · `Ctrl+K` 与键盘流 · 全局队列状态栏**

---

## 一、改版动因与核心成果

针对此前 10 个平铺工作台导致顶栏过载（~24 控件且小屏隐藏工程名）、素材/超分/预览条三处重复、检视器单列 1290 行需长滚动、右下 Toast 遮挡主操作按钮等效率瓶颈，本轮按 `14-DirectStudio-UI效率改版调研与方案.md` 一次性落地 P0–P2 全量改版：

1. **5 阶段流程导轨 + 统一四区壳层（[`shell/stages.ts`](../../apps/desktop/src/renderer/src/shell/stages.ts) / [`StageRail.tsx`](../../apps/desktop/src/renderer/src/shell/StageRail.tsx) / [`TitleBar.tsx`](../../apps/desktop/src/renderer/src/shell/TitleBar.tsx) / [`StatusBar.tsx`](../../apps/desktop/src/renderer/src/shell/StatusBar.tsx)）**：
   - 将 10 个工作模式归并为 **① 开始 (`home`/`adapt`) · ② 资产 (`assets`/`image`/`upscale`) · ③ 编排 (`canvas`/`director3d`/`interactive`) · ④ 制片 (`video`) · ⑤ 交付 (`export`)**，左轨切阶段自动记忆上次子视图。
   - 顶栏常驻显示工程名下拉菜单与撤销/重做，删掉小屏隐藏工程名的断点；GPU/热机/全局渲染队列/MCP/BYOA/主题/通知中心下沉至 28px 底部状态栏。

2. **共享组件去重与统一抽屉（[`AssetBrowser.tsx`](../../apps/desktop/src/renderer/src/studio/components/AssetBrowser.tsx) / [`MediaViewer.tsx`](../../apps/desktop/src/renderer/src/studio/components/MediaViewer.tsx) / [`UpscaleDrawer.tsx`](../../apps/desktop/src/renderer/src/studio/components/UpscaleDrawer.tsx)）**：
   - 抽离双形态 `AssetBrowser`（`full` 全屏素材中心 + `compact` 制片左栏与绘图右画廊），卡片收起平铺 5 小按钮为悬停「⋯」菜单并支持 `application/x-directstudio-asset` 拖放绑定。
   - 抽离 `MediaViewer` 统一监看、绘图与超分工具条（`对比 ▾` / `超分 ▾` / `检查 ▾` / `定位`），并在任意媒体上直呼共用 `UpscaleDrawer`（参数自动持久化）。
   - `HomeStudioView` 压缩为启动台形态：首屏直接置顶「继续当前/上次工程」大卡与模板精选墙。

3. **检视器四分页重构与画布复用（[`ShotInspector.tsx`](../../apps/desktop/src/renderer/src/studio/components/ShotInspector.tsx) / [`ShotInspectorHeader.tsx`](../../apps/desktop/src/renderer/src/studio/components/inspector/ShotInspectorHeader.tsx) / [`ShotRenderFooter.tsx`](../../apps/desktop/src/renderer/src/studio/components/inspector/ShotRenderFooter.tsx) / [`StoryboardDock.tsx`](../../apps/desktop/src/renderer/src/studio/components/StoryboardDock.tsx)）**：
   - 制片检视器拆分为**固定头**（唯一模态分段 + 自动引擎标签）+ **四分页**（画面/规格/引擎/连戏，引擎下拉移除重复 Viggle）+ **固定底**（`Draft 渲染` / `精修 ▾` / 耗时显存预估，任意滚动位置常驻可见）；画布 `NodeParamDock` 直接复用同一组头/底组件。
   - `StoryboardDock` 支持一键折叠收缩与上下拖拽调高。

4. **效率键盘流与安全通知（[`CommandPalette.tsx`](../../apps/desktop/src/renderer/src/shell/CommandPalette.tsx) / [`useStudioShortcuts.ts`](../../apps/desktop/src/renderer/src/studio/hooks/useStudioShortcuts.ts) / [`NotificationCenter.tsx`](../../apps/desktop/src/renderer/src/shell/NotificationCenter.tsx)）**：
   - 接入 `Ctrl+K` 全局命令面板与非输入框单键快捷键（`1–5` 切阶段、`R` 渲染当前镜头、`Shift+R` 批量 Draft、`←/→` 切镜、`[/]` 切 Take、`Ctrl+Z/Y/S`、`Esc`）。
   - 通知中心采用底部安全区 Toast（`pointer-events: none` 不阻挡操作区）+ 状态栏历史面板。

---

## 二、质量闭环与经验沉淀

- **全量验证结果**：`selftest` **45/45**、`test:unit` **12/12**、`mcp:check` **51 tools / 7 resources**、`test:mcp` **51/51**、`test:ui` **35/35**（`75.18s`，0 console error / 0 exception），且在 `1920×1080` 与 `1280×800` 双视口全阶段截图均零重叠、零裁剪、零溢出。
- **关联设计文档**：
  - 需求调研：[14-DirectStudio-UI效率改版调研与方案.md](../需求/14-DirectStudio-UI效率改版调研与方案.md)
  - 实施计划：[14-DirectStudio-UI效率改版实施计划.md](../计划/14-DirectStudio-UI效率改版实施计划.md)
  - 模块设计：[16-DirectStudio-五阶段工作台与共享组件设计.md](../模块设计/16-DirectStudio-五阶段工作台与共享组件设计.md)
  - 验收报告：[39-DirectStudio-UI效率改版五阶段与共享组件验收报告.md](../测试/39-DirectStudio-UI效率改版五阶段与共享组件验收报告.md)
- **关键工程经验**：
  1. 浮层 Toast 即使放在顶部居中也可能盖住子工作台首行工具条（如 `MediaViewer` `.mv-toolbar`），应优先配置 `pointer-events: none`（仅内部按钮响应）并落在不与主工具栏/右侧渲染按钮交叠的底栏安全区。
  2. 缩略图组件（如 `CanvasStudioView` 节点卡片）应严格按媒体后缀区分图片/视频/3D `.glb` 徽标占位，避免将二进制模型路径交给 `<img>`；高密度分段按钮统一短标签配完整 tooltip 并设 `white-space: nowrap` 可兼顾 `1280×800` 与 `1920×1080` 不折行。
