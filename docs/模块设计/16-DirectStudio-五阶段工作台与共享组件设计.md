# DirectStudio 五阶段工作台与共享组件架构设计

> **对应范围**：`apps/studio/src/renderer/src/`（`shell/`、`hooks/`、`components/`、`components/inspector/`、`styles/`）  
> **前置规格与计划**：[14-DirectStudio-UI效率改版调研与方案.md](../需求/14-DirectStudio-UI效率改版调研与方案.md) · [14-DirectStudio-UI效率改版实施计划.md](../计划/14-DirectStudio-UI效率改版实施计划.md)  
> **版权与开源声明**：**DirectStudio** 由 **方知微 (Fang Zhiwei) / `@superfang119`** 原创研发，采用 **`GPL-3.0-or-later OR Commercial`** 双许可。

---

## 一、五阶段壳层架构与组件树

本次改版保持底层 C++20 引擎、`studioTypes.ts` 与 `51` 工具 MCP 契约不变，在前端渲染层建立**「左侧 StageRail + 精简 TopBar + 四区可调舞台 + 底部 StatusBar」**的统一交互壳层：

```text
App.tsx (全局状态、快捷键、单实例 UpscaleDrawer、Modal 调度)
 ├── TopBar.tsx (约 8 个核心控件：Logo / 工程菜单 / 撤销重做 / ⌘K / 阶段主操作 / DirectCut)
 ├── NotificationCenter.tsx (顶栏下方居中短提示 3s 消隐 + 状态栏通知历史抽屉)
 ├── CommandPalette.tsx (Ctrl+K 模糊搜索指令执行面板)
 ├── StudioBody (Flex 行容器)
 │    ├── StageRail.tsx (左侧 ~56px 5 阶段竖栏：stage-start..stage-deliver)
 │    └── StageContainer (按 StudioStage 渲染)
 │         ├── 阶段子标签条 (沿用 mode-* data-testid，按阶段记忆最后子视图)
 │         ├── start   ─▶ HomeStudioView (启动台) / DramaAdaptView
 │         ├── assets  ─▶ AssetsHubView / ImageStudioView / UpscaleStudioView
 │         ├── compose ─▶ CanvasStudioView / Director3DStageView / InteractiveStoryView
 │         ├── produce ─▶ AssetBrowser(compact) + MediaViewer/MonitorStage + StoryboardDock + ShotInspector
 │         └── deliver ─▶ ExportShareView
 ├── StatusBar.tsx (底部 ~28px：GPU 显存 / 热机数 / 全局队列进度 / MCP 51 / BYOA / 主题 / 通知铃)
 └── UpscaleDrawer.tsx (全软件唯一超分参数抽屉实例)
```

---

## 二、阶段映射、布局记忆与快捷键表

### 1. 五阶段映射契约（`shell/stages.ts`）

| `StudioStage` | 中文名 | 子视图列表 (`WorkspaceMode[]`) | 默认子视图 | 快捷键 |
| :--- | :--- | :--- | :--- | :---: |
| `start` | 开始 | `['home', 'adapt']` | `'home'` | `1` |
| `assets` | 资产 | `['assets', 'image', 'upscale']` | `'assets'` | `2` |
| `compose` | 编排 | `['canvas', 'director3d', 'interactive']` | `'canvas'` | `3` |
| `produce` | 制片 | `['video']` | `'video'` | `4` |
| `deliver` | 交付 | `['export']` | `'export'` | `5` |

- **阶段记忆机制**：`App.tsx` 维护 `lastModeByStage: Record<StudioStage, WorkspaceMode>`；点击左侧 `stage-*` 切入阶段时恢复该阶段上次停留的子视图；点击顶部子标签条或命令面板直达特定 `WorkspaceMode` 时，同步通过 `stageOfMode(mode)` 更新激活阶段与记忆映射。
- **四区可调宽度与 `localStorage` 持久化**：左面板宽度、右检视器宽度及折叠状态按 `stage` 维度存储于 `localStorage`（如 `directstudio.layout.<stage>`），提供拖拽分割线手势并在 `1280×800` 下钳制最小/最大安全宽度防止主舞台被挤瘪。

### 2. 全局快捷键表（`hooks/useStudioShortcuts.ts`）

当焦点位于 `INPUT`、`TEXTAREA`、`SELECT` 或 `isContentEditable` 元素内时自动禁用单键快捷键（保留 `Ctrl+K` / `Ctrl+S` / `Esc` 等组合或退出控制键）：

| 快捷键 | 作用域 | 执行动作 | 说明 |
| :---: | :--- | :--- | :--- |
| `1` – `5` | 全局 | 切换至对应流程阶段（开始/资产/编排/制片/交付） | 恢复该阶段上次子视图 |
| `Ctrl+K` | 全局 | 打开 / 关闭全局命令面板 (`command-palette`) | 支持模糊搜索阶段/镜头/渲染/导出/弹窗 |
| `R` | 全局（制片优先） | 触发当前选中镜头的 Draft 渲染 | 受控于输入校验门禁 |
| `Shift+R` | 全局 | 触发全部镜头批量 Draft 入队 | 等同故事板「批量 Draft 入队」 |
| `←` / `→` | 制片 / 编排 | 切换上一镜 / 下一镜 | 同步高亮故事板与检视器 |
| `[` / `]` | 制片 | 在当前镜头的历史 Take 之间前/后切换 | 同步更新监看器激活 Take |
| `Ctrl+Z` / `Ctrl+Y` | 全局 | 撤销 / 重做（`btn-undo` / `btn-redo`） | 沿用 C++20 200 步历史栈 |
| `Ctrl+S` | 全局 | 原子保存当前 `.dstudio` 工程 | 同步更新最近工程列表 |
| `Esc` | 全局 | 依次关闭命令面板 / 超分抽屉 / 通知历史 / 模态框 | 优先关闭最上层浮层 |

---

## 三、核心共享组件设计（消重与统一）

### 1. `AssetBrowser.tsx`（资产浏览与拖放源）

将 `AssetSidebar`（制片左栏）、`AssetsHubView`（独立素材大厅）与 `ImageStudioView`（绘图右栏画廊）三处重复逻辑合为单组件，通过 `variant: 'compact' | 'full'` 切换密度与视图形态：
- **`compact` 模式**：紧凑卡片网格、类型筛选条与搜索框，适配 `produce` 左栏及 `image` 右栏（可通过 `lockedKinds` 或默认过滤仅看 `image`）。
- **`full` 模式**：完整大厅工具栏（网格/表格双视图切换、`.glb`/3D 筛选、本地导入与 AI 建卡引导）+ 右侧常驻大预览详情检验面板。
- **悬停「⋯」操作菜单与拖拽绑定**：
  - 去掉每张卡片底部平铺的 5 个小按钮，改为卡片右上角悬停显现「⋯」菜单触发器，展开后提供「设为首帧 / 设为尾帧 / +参考 / 设为动作源 / 设为 Viggle Swap 驱动 / 设为 Viggle Edit 原视频 / 烘焙 RefMod / 超分放大 / 定位文件 / 删除」，原 `data-testid` 完整保留在菜单项上；
  - 卡片开启 `draggable`，`onDragStart` 写入 `e.dataTransfer.setData('application/x-directstudio-asset', asset.id)`。

### 2. `MediaViewer.tsx`（统一预览与分组工具条）

提炼 `MonitorStage`、`ImageStudioView` 与 `UpscaleStudioView` 共用的预览工具条与视口容器：
- **四组下拉工具条**：
  1. `对比 ▾`：Draft vs Refine 卷帘对比 (`btn-split-compare`)、3×2 接触表 (`btn-contact-sheet`)、图像前后对比 (`btn-image-compare` / `btn-upscale-compare`)；
  2. `超分 ▾`：快速 RelayVSR 2×、RelayVSR 4×、SeedVR2 7B 精修、以及「打开超分抽屉…」触发 `onOpenUpscaleDrawer`；
  3. `检查 ▾`：QA 体检 (`btn-verify-qa`)、Kitty 终端高清预览 (`btn-kitty-preview`)、1:1 像素与适应画幅缩放开关；
  4. `定位`：打开系统资源管理器并选中本地文件。

### 3. `UpscaleDrawer.tsx`（统一超分参数抽屉）

从 `UpscaleStudioView.tsx` 抽离标准超分参数表单（引擎卡片选择 `relayvsr_x2/x4` / `seedvr2_3b/7b/7b_sharp`、自定义倍率、量化 `int8/bf16`、显存预算、`color-fix` 与高级分块参数），使用 `localStorage` 记忆用户上次偏好参数。抽屉与 `UpscaleStudioView` 共用同一参数表单组件，保证两处超分体验与默认护栏完全一致。

---

## 四、制片检视器（`ShotInspector`）与 `NodeParamDock` 融合设计

将 1290 行单列长表单重构成**「固定头 + 四分页 + 固定底」**结构，消除重复控件并确保核心操作零滚动可达：

1. **固定头 (`ShotInspectorHeader.tsx`)**：
   - 展示镜头编码、可编辑标题与**唯一**的模态分段控件（文生 / 图生 / 参考图 / 参考动作 / Viggle 换角 / Viggle 改景，沿用 `video-mode-*` `data-testid`）；
   - 显示自动引擎决策标签（如 `自动：pi-H3 1.5 · I2VA 768p 最快`），点击可直接跳至引擎分页覆盖；
   - 头部右侧「更多 ▾」小下拉收纳低频的 `select-shot-mode`（`image` / `upscale_only` / `fl2va`）；`select-video-engine` 下拉中移除 `viggle_swap` / `viggle_edit` 重复项。
2. **四分页主体（`inspector-tab-visual | spec | engine | continuity`）**：
   - **画面 (`VisualTab`)**：画面提示词编辑、H3 静态门禁结果条、首帧/尾帧/参考图/动作源插槽（支持 `onDragOver` 高亮与 `onDrop` 读取 `application/x-directstudio-asset` 自动调用 `onPatchShot` / `onBindRefs` 绑定）；
   - **规格 (`SpecTab`)**：顶部 3 个一键规格预设按钮 `spec-preset-draft`（544p · 2s）、`spec-preset-standard`（768p · 5s）、`spec-preset-final`（1080p），下方可展开修改具体分辨率、画幅比例、宽高（32px 对齐）与帧数（`17k+5` 网格）；
   - **引擎 (`EngineTab`)**：推理引擎覆盖、两段式 1080p 超分、`LoRA` 路径与强度、以及折叠的 `--spectral` 实验开关与警告条；
   - **连戏 (`ContinuityTab`)**：场次标签、`cutToNext`（action/reaction、leadOut、nextFrame、match）与 `DirectorPresetDrawer` 导演预设卡。
3. **固定底 (`ShotRenderFooter.tsx`)**：
   - 始终锁定在检视器底部（`flex-shrink: 0`）：主按钮「⚡ Draft 渲染」· 次按钮「✨ 精修 ▾」（含 `balanced_latent_up` / `native_1080p` / `refine_7b` 档位切换）· 预计耗时与峰值显存（取该镜头最新 Take 实测 `wallSec` / `peakVramGib`，无记录时显示 `—`）。
4. **`CanvasStudioView` 复用**：画布中单选节点触发的 `NodeParamDock`（`canvas-node-param-dock`）直接挂载 `ShotInspectorHeader` 与 `ShotRenderFooter`，彻底消除两套参数表单的维护分歧。

---

## 五、`data-testid` 迁移对照表（E2E 零破坏指南）

| 原所在组件 / 位置 | `data-testid` | 改版后新位置 / 归属 | 迁移操作说明 |
| :--- | :--- | :--- | :--- |
| `TopBar` 10 模式切换条 | `mode-home`, `mode-adapt`, `mode-assets`, `mode-image`, `mode-upscale`, `mode-canvas`, `mode-director3d`, `mode-interactive`, `mode-video`, `mode-export` | 阶段内顶部子标签条 | **保持不变**；E2E 需先点击对应左侧 `stage-*` 再点击 `mode-*`（或仅在切换子视图时点击） |
| `TopBar` 左侧按钮 | `btn-about-studio`, `btn-undo`, `btn-redo` | `TopBar` 常驻区 | **保持不变**，且在 `1280×800` 下再也不被断点隐藏 |
| `TopBar` 文件按钮 | `btn-templates`, `btn-export-bundle` | `TopBar` 工程下拉菜单 (`btn-project-menu`) | 先点击 `btn-project-menu` 展开菜单，再点击对应按钮 |
| `TopBar` 右侧状态胶囊 | `btn-tela-status`, `btn-mcp-status`, `btn-byoa-director`, `btn-theme-toggle` | 底部 `StatusBar` | 位置迁至底部状态栏，testid **保持不变** |
| `TopBar` 右侧主按钮 | `btn-send-directcut` | `TopBar` 右侧主操作区 | **保持不变** |
| `HomeStudioView` | `view-home-studio`, `btn-home-*`, `home-template-*` | `start` 阶段首页 | **保持不变**；仅移除冗余的 `home-kpi-strip`（指标迁入状态栏） |
| `AssetSidebar` / `AssetsHubView` | `region-assets`, `asset-search`, `asset-tab-*`, `view-assets-hub`, `assets-hub-*`, `btn-assets-*` | `AssetBrowser` (`compact` / `full`) | 容器与搜索/筛选 testid 保持不变；卡片内操作按钮（如 `btn-hub-viggle-swap` 等）收进卡片悬停「⋯」菜单内，先打开菜单再点原 testid |
| `MonitorStage` / `ImageStudioView` / `UpscaleStudioView` | `btn-split-compare`, `btn-contact-sheet`, `btn-verify-qa`, `btn-kitty-preview`, `btn-image-compare`, `btn-upscale-compare` | `MediaViewer` 分组菜单（`对比 ▾` / `检查 ▾`） | 先点击分组下拉触发器，再点击菜单项上的原 testid |
| `ShotInspector` | `video-mode-*`, `select-shot-mode`, `select-video-engine`, `inspector-prompt`, `toggle-experimental-spectral` 等 | `ShotInspectorHeader` + 四分页 (`inspector-tab-*`) + `ShotRenderFooter` | `select-shot-mode` 迁至头部「更多 ▾」菜单；参数与渲染栏迁至对应分页与固定底，testid **全部保留** |
| `StoryboardDock` | `region-storyboard`, `btn-view-storyboard`, `btn-view-timeline`, `btn-add-shot`, `btn-preflight-audit`, `btn-toggle-queue` | `produce` 阶段底部可折叠区 | 新增 `btn-storyboard-collapse`；`btn-toggle-queue` 保留同时状态栏常驻全局队列 |
| 新增全局壳层控件 | `stage-start`, `stage-assets`, `stage-compose`, `stage-produce`, `stage-deliver`, `btn-project-menu`, `btn-command-palette`, `command-palette`, `btn-notifications`, `spec-preset-draft`, `spec-preset-standard`, `spec-preset-final` | `StageRail` / `TopBar` / `CommandPalette` / `StatusBar` / `SpecTab` | 本轮新增 E2E 断言锚点 |
