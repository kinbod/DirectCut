# DirectStudio UI 效率改版实施计划（P0–P2 一次推进）

> **迭代版本**：`v1.3.0`（10 工具标签 → **5 大流程阶段** · 四区统一布局 · 全局状态栏 · 共享组件去重 · 命令面板与快捷键）  
> **需求基准**：[14-DirectStudio-UI效率改版调研与方案.md](../需求/14-DirectStudio-UI效率改版调研与方案.md)（已批准·实施中）  
> **目标屏幕**：`1920×1080` 为主力，同时保证 `1280×800` 笔记本视口零溢出、零重叠、零裁剪。  
> **用户画像与原则**：以作者本人高频专业制片使用为主（紧凑密度、快捷键优先、tooltip 标注快捷键、少引导文案），**不删任何既有功能**，**保留所有既有 `data-testid`**。  
> **版权与开源声明**：**DirectStudio** 由 **方知微 (Fang Zhiwei) / `@superfang119`** 原创研发，采用 **`GPL-3.0-or-later OR Commercial`** 双许可。

---

## 一、改版总体决策与共享契约

本轮将原方案中的 P0（检视器固定底栏/通知中心/监看分组/故事板折叠/快捷键）、P1（5 阶段侧栏/精简顶栏/状态栏/四区可调布局）、P2（`AssetBrowser`/`MediaViewer`/`UpscaleDrawer` 去重与首页启动台化）及命令面板 **一次性协同推进落地**：

### 1. 五阶段信息架构映射（`shell/stages.ts`）

保持底层 `WorkspaceMode` 类型不变（作为阶段内子视图），顶层收编为 **5 个制片流程阶段 (`StudioStage`)**：

| 阶段 ID (`StudioStage`) | 阶段名称 | 快捷键 | 包含子视图 (`WorkspaceMode`) | 默认子视图 | 阶段核心职责 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `start` | ① 开始 | `1` | `home`, `adapt` | `home` | 启动台续作、模板库、短剧拉片改编向导 |
| `assets` | ② 资产 | `2` | `assets`, `image`, `upscale` | `assets` | 统一素材库、AI 绘图建卡、批量超分放大 |
| `compose` | ③ 编排 | `3` | `canvas`, `director3d`, `interactive` | `canvas` | 无限画布 DAG、3D 导演台、互动影游分支 |
| `produce` | ④ 制片 | `4` | `video` | `video` | 资产侧栏 + 监看舞台 + 四分页检视器 + 可折叠故事板 |
| `deliver` | ⑤ 交付 | `5` | `export` | `export` | 成片导出、多语种本地化、分享清单与 DirectCut 交接 |

### 2. 跨组并行共享接口契约

1. **`stages.ts` 唯一事实源**：导出 `StudioStage`、`STAGE_DEFS`（含 `id`/`label`/`icon`/`shortcut`/`modes`/`defaultMode`）与 `stageOfMode(mode)`，其余组件只读导入。
2. **统一资产拖拽协议**：MIME 固定为 `application/x-directstudio-asset`，载荷文本为 `assetId`；`AssetBrowser` 卡片写入，`ShotInspector` 各参考插槽读取绑定。
3. **全局统一通知**：维持 `notify(msg, err?)` 签名并由 `App.tsx` 注入各视图，禁止各工作台自建局部 Toast 浮层；统一收口至顶部居中通知条 + 状态栏通知中心历史面板。
4. **全局唯一超分抽屉**：共享组件组导出 `UpscaleDrawer`，`App.tsx` 统一挂载单个抽屉实例；各视图通过可选 prop `onOpenUpscaleDrawer?: (target: { inputPath: string; assetId?: string; shotId?: string; title: string }) => void` 唤起。
5. **向后兼容约束**：所有已有组件对外 props 仅新增可选属性，降低总装耦合面；除已明确收进菜单或删除冗余条目的节点外，全部既有 `data-testid` 原样保留。

---

## 二、分模块并行任务分解

### 模块 A：共享组件去重与启动台精简

- [ ] **T-A1 `AssetBrowser.tsx`（`variant: 'full' | 'compact'`）**：沉淀统一过滤、搜索、卡片渲染、详情检验、拖拽 MIME 写入与悬停「⋯」操作菜单；`AssetSidebar` 切为 `compact` 模式、`AssetsHubView` 切为 `full` 模式、`ImageStudioView` 右侧画廊切为 `compact`（仅筛 `image`）。
- [ ] **T-A2 `MediaViewer.tsx`**：统一封装「`对比 ▾`（卷帘/接触表）· `超分 ▾`（RelayVSR 2×/4×/SeedVR2 7B/打开超分抽屉…）· `检查 ▾`（QA/Kitty/1:1）· `定位`」分组工具条，接入 `MonitorStage`、`ImageStudioView` 与 `UpscaleStudioView`。
- [ ] **T-A3 `UpscaleDrawer.tsx`**：从 `UpscaleStudioView` 抽出参数表单（引擎/倍率/量化/显存/`color-fix`/高级参数）并记忆上次参数，`UpscaleStudioView` 与抽屉复用同一表单。
- [ ] **T-A4 `HomeStudioView.tsx` 启动台化**：首屏聚焦「继续上次工程」大卡 + 最近工程横轨 + 模板墙；Hero 压为一行，移除 4 张 KPI 卡片（指标迁入状态栏），短剧改编/互动影游/3D 收为一行紧凑快捷入口。

### 模块 B：制片检视器重构与故事板优化

- [ ] **T-B1 `ShotInspector` 结构拆分**（`components/inspector/`）：
  - `ShotInspectorHeader.tsx`：镜头编号/标题 + **唯一**视频模态分段控件（保留 `video-mode-*`）+ 自动引擎标签 + 头部「更多 ▾」收纳 `select-shot-mode`（`image/upscale_only/fl2va`）；推理引擎下拉 `select-video-engine` 剔除重复的 Viggle 项；
  - 4 个分页（`inspector-tab-visual|spec|engine|continuity`）：画面（提示词+静态门禁+支持拖拽 MIME 的首尾帧/参考/动作源插槽）、规格（`spec-preset-draft` 544p·2s / `spec-preset-standard` 768p·5s / `spec-preset-final` 1080p 一键预设 + 展开自定义维度）、引擎（引擎覆盖/两段式超分/LoRA/`toggle-experimental-spectral`）、连戏（`cutToNext`/场次/导演预设）；
  - `ShotRenderFooter.tsx`：固定底部常驻 `Draft 渲染` · `精修 ▾` · 历史耗时/显存摘要，确保任意滚动位置立即可见可点。
- [ ] **T-B2 `StoryboardDock.tsx` 折叠与调高**：新增 `btn-storyboard-collapse` 折叠开关与顶部拖拽调整高度，少镜头时自动压缩占用高度。
- [ ] **T-B3 `CanvasStudioView.tsx` 消重**：`NodeParamDock` 直接复用 `ShotInspectorHeader` 与 `ShotRenderFooter`，保留 `canvas-node-param-dock`。

### 模块 C：五阶段骨架、全局交互与总装

- [ ] **T-C1 `StageRail.tsx` & 阶段子标签条**：左侧 ~56px 竖向阶段导轨（`stage-start`..`stage-deliver`）+ 顶部阶段子标签条（沿用 `mode-*`），切换阶段自动记忆并恢复上次激活的子视图。
- [ ] **T-C2 `TopBar.tsx` 精简**：保留 Logo（`btn-about-studio`）、常驻工程名（点击展开 `btn-project-menu`：新建/模板 `btn-templates`/打开/保存/导出包 `btn-export-bundle`/最近）、`btn-undo`/`btn-redo`、`btn-command-palette`（`⌘K`）、右侧阶段主操作与 `btn-send-directcut`，彻底移除隐藏工程名的旧响应式断点。
- [ ] **T-C3 `StatusBar.tsx` & `NotificationCenter.tsx`**：约 28px 底部状态栏收纳 GPU/显存（`btn-tela-status`）、Tela 热机数、全局渲染队列进度面板、MCP（`btn-mcp-status`）、BYOA（`btn-byoa-director`）、主题（`btn-theme-toggle`）与通知铃（`btn-notifications`）；短提示改至顶栏下方居中显示 3s 自动消失，错误常驻可关闭。
- [ ] **T-C4 `CommandPalette.tsx` & `useStudioShortcuts.ts`**：`Ctrl+K` 模糊搜索指令面板与全局快捷键绑定（`1–5`、`R`、`Shift+R`、`←/→`、`[`/`]`、`Ctrl+Z/Y/S`、`Esc`，输入焦点时自动避让）。
- [ ] **T-C5 四区可调布局与总装**：左右面板支持拖拽调宽与折叠并按 `StudioStage` 持久化至 `localStorage`，统一挂载 `UpscaleDrawer` 到 `App.tsx`。

---

## 三、测试迁移、视觉验收与交付门禁

1. **E2E 迁移与新增断言**（`studio.test.ts` & `scripts/studio-ui-e2e-selftest.mjs`）：
   - 导航切换迁移为「先点 `stage-*`，必要时再点阶段内 `mode-*`」；收进下拉菜单的动作改为「先展开菜单再点原 `data-testid` 按钮」；
   - 新增断言：5 阶段记忆恢复、`Ctrl+K` 执行命令、快捷键 `1–5`/`R`、状态栏队列进度可见、通知矩形与检视器底部渲染按钮零交叠、检视器长滚动下 `Draft` 渲染按钮仍在视口内、资产卡拖拽至首帧插槽绑定、`AssetBrowser` 双形态、`MediaViewer` 分组菜单、监看器打开 `UpscaleDrawer`、故事板折叠。
2. **双视口全量门禁**：
   - 运行完整 9 步门禁：`build:native` -> `build:addon` -> `selftest` -> `typecheck` -> `build` -> `test:unit` -> `mcp:check` -> `test:mcp` -> `test:ui`；
   - 在 **`1920×1080` 与 `1280×800`** 两个视口截取全部 5 个阶段及其子视图 PNG 至 `outputs/ui_verify_v3/`，逐张目视核查零溢出、零重叠、零裁剪。
3. **文档与合规门禁**：
   - 严禁出现敏感云端生图商业名称，新文件规范写入 `方知微 (Fang Zhiwei) (@superfang119) | GPL-3.0-or-later OR Commercial` 版权头，验收后归档 `docs/测试/30`（并入 DirectCut 后编号 `docs/测试/39`）与 `docs/总结/06`（并入 DirectCut 后编号 `docs/总结/24`）并同步全部 `INDEX.md`。
