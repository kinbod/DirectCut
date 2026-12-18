# DirectStudio UI 效率改版（P0–P2 五阶段与共享组件）全链路验收报告

- **日期**：2026-12-18
- **工程路径**：`E:\codexproject\DirectStudio`
- **版本基线**：`v1.0.0+BYOA` Round-3（5 阶段导轨 + 10 子视图 · 共享 `AssetBrowser` / `MediaViewer` / `UpscaleDrawer` · 检视器固定头/四分页/固定底 · `Ctrl+K` 命令面板 & 快捷键 · 底部 `StatusBar` 与 `NotificationCenter`）
- **实测日志**：
  - 原生编译：`outputs/full_gate_v3_1_8.log`（`build:native` / `build:addon` / `selftest` / `typecheck` / `build`）
  - 门禁 3–8 全套：`outputs/full_gate_v3_3_8.log`（`selftest` / `typecheck` / `build` / `test:unit` / `mcp:check` / `test:mcp`）
  - 门禁 9 UI E2E：`outputs/full_gate_v3_9_ui_polish.log`（微瑕修复后 35 项全绿终验，耗时 `75.18s`；首轮全量基线见 `outputs/full_gate_v3_9_ui_run5.log`）
- **视觉截图目录**：`outputs/ui_verify_v3/`（含 `1920×1080` 全 10 子视图 + `1280×800` 全 5 阶段截图）

---

## 一、全量构建与自动化门禁汇总（9/9 全绿）

| 序号 | 验证项 | 执行命令 | 实测结果 | 备注 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | 原生 C++20 CLI 编译 | `pnpm build:native` | 退出码 `0` | 生成 `directstudio-cli.exe` |
| 2 | Electron N-API Addon 编译 | `pnpm build:addon` | 退出码 `0` | 生成 `directstudio_core.node` |
| 3 | C++ 无头核心自测 | `pnpm selftest` | `STUDIO SELFTEST OK (45/45 passed, 0 failed)` | 核心底座与 51 工具契约全绿 |
| 4 | TypeScript 静态类型检查 | `pnpm typecheck` | 退出码 `0` | `tsconfig.node.json` & `tsconfig.web.json` 零错误 |
| 5 | Electron 主进程/渲染端打包 | `pnpm build` | 退出码 `0` | `out/main/index.js` (`33.82 kB`)、`out/preload/index.js` (`1.90 kB`)、renderer (`68 modules transformed`, CSS `74.02 kB`, JS `419.86 kB`) |
| 6 | 前端单元测试 | `pnpm test:unit` | `# tests 12 / # pass 12 / # fail 0` | 新增 #12 `STAGE_DEFS` 5 阶段、快捷键 `1–5` 与 10 模式映射单测 |
| 7 | MCP 协议握手与清单自检 | `pnpm mcp:check` | `DIRECTSTUDIO MCP CHECK PASS (51 tools, 7 resources)` | Stdio 握手、`tools/list` 与 7 项 Resources 校验 |
| 8 | 51 工具真机 Tela + FFmpeg E2E | `pnpm test:mcp` | `DIRECTSTUDIO MCP E2E PASS` (`called=51/51 missing=none`) | RTX PRO 6000 Blackwell 分治（97859 MiB）全覆盖 |
| 9 | CDP 点击级桌面 UI E2E + 双视口核验 | `pnpm test:ui --save-screenshots E:\codexproject\DirectStudio\outputs\ui_verify_v3` | `35 passed, 0 failed (75.18s)` | `exceptions=0 consoleErrors=0`，覆盖 01–35 全量回归、Round-3 新增效率场景与终轮微瑕修复复测 |

---

## 二、Round-3 迁移与新增 E2E 覆盖清单

### 1. 单元测试新增（原独立仓 `apps/studio/src/renderer/src/__tests__/studio.test.ts`，合并后见 [`apps/desktop/src/renderer/src/studio/__tests__/i18nStudio.test.ts`](../../apps/desktop/src/renderer/src/studio/__tests__/i18nStudio.test.ts)）
- **#12 `validates Round-3 5-stage shell definitions, shortcuts 1-5, and 10-mode mappings`**：校验 `ASSET_DRAG_MIME === 'application/x-directstudio-asset'`、`STAGE_DEFS` 五阶段顺序与 `1–5` 快捷键唯一性，以及 `stageOfMode` / `getStageDef` 对全部 10 个 `WorkspaceMode` 的无遗漏映射。

### 2. CDP 桌面交互 E2E 迁移与新增（[`scripts/studio-ui-e2e-selftest.mjs`](../../scripts/studio-ui-e2e-selftest.mjs)）
- **已迁移原有 `01–28` 全量基线**：
  - 全部跨页切换迁移为 `switchStageAndMode(stage, mode)`（先点击 `stage-*` 左侧导轨再点击顶部 `mode-*` 子标签）；
  - 模板入口改为先开启 `btn-project-menu` 再点 `btn-templates`；
  - 监看器/画廊工具条操作改为先展开 `MediaViewer` 分组菜单（`mv-group-compare` / `mv-group-upscale` / `mv-group-inspect`）再点击对应子菜单项；
  - 检视器规格与引擎/连戏测试迁移至对应分页（`inspector-tab-spec` + `btn-spec-expand`、`inspector-tab-engine`、`inspector-tab-continuity`），并验证 `select-video-engine` 已彻底剔除 Viggle 重复选项。
- **双视口全阶段检验与新增效率场景（`29–35`）**：
  - `STUDIO_UI.29_dual_viewport_shell_1920_1280_no_overflow`：在 **`1920×1080` 与 `1280×800`** 两个视口对 5 阶段全部视图截图，断言工程名常显、顶栏/底栏零横向溢出、零左右裁剪、零交叠：`1920(w=1920,ov=false,clip=false,lr=0,cr=0)`、`1280(w=1280,ov=false,clip=false,lr=0,cr=0)`。
  - `STUDIO_UI.30_stage_rail_memory_and_shortcuts_1_5`：验证 `compose` 切换至 `director3d` 后，经 `4` 切至 `produce` 再按 `3` 切回 `compose` 时精准记忆 `mode-director3d`。
  - `STUDIO_UI.31_command_palette_ctrl_k_statusbar_queue_and_notifications`：验证 `Ctrl+K` 呼出 `command-palette` 搜索并执行切换主题再恢复，验证 `StatusBar` 全局队列弹窗 `statusbar-queue-popover` 与通知中心 `notification-panel`。
  - `STUDIO_UI.32_inspector_sticky_footer_and_toast_non_overlap`：验证 `inspector-scroll-body` 滚动在顶部和底部时 `btn-render-draft` 均 100% 处于视口内 (`sticky=(true,true)`)，且触发通知时 `studio-toast` (`toastTop=798`) 与 `btn-render-draft` (`draftTop=580`) 矩形零交叠 (`intersects=false`)。
  - `STUDIO_UI.33_drag_drop_asset_to_first_frame_slot`：构造携带 `application/x-directstudio-asset` 的真实 `DragEvent` 从素材卡片拖放至 `drop-slot-first-frame`，校验 `select-first-frame` 精确绑定该资产 ID。
  - `STUDIO_UI.34_asset_browser_menu_mediaviewer_and_upscale_drawer`：验证 `AssetBrowser` 紧凑卡片「⋯」悬停菜单弹出与关闭，以及从监看器「超分 ▾ -> 打开超分抽屉」挂载并关闭 `upscale-drawer`。
  - `STUDIO_UI.35_storyboard_collapse_and_shortcut_R_render`：验证 `btn-storyboard-collapse` 故事板折叠收缩与展开恢复，以及非编辑焦点按快捷键 `R` 触发 Draft 渲染入队提示（`✓已提交 S01 Draft 渲染`）并通过状态栏队列清理收尾。

---

## 三、双视口逐阶段视觉核查记录（`outputs/ui_verify_v3/*.png`）

经 `read_file` 逐张审查 `1920×1080`（10 张）与 `1280×800`（5 张）实机截图：

| 截图文件 | 视口 | 验证页面 | 视觉核查结论 |
| :--- | :---: | :--- | :--- |
| `v3_1920_stage1_home.png` | `1920×1080` | 开始 › 启动台与模板 | 5 阶段左导轨 + 精简顶栏 + 单行 Hero + 置顶「继续当前工程」大卡 + 5 紧凑入口 + 最近工程 + 19 套模板墙排版通透 |
| `v3_1920_stage1_adapt.png` | `1920×1080` | 开始 › 短剧改编向导 | 4 步进度条、4 套样本卡与剧情输入区对齐居中，底部 Toast 不遮挡操作按钮 |
| `v3_1920_stage2_assets.png` | `1920×1080` | 资产 › 素材库 | 全屏 `AssetBrowser` 网格视图（含 `.glb` / 3D 截帧）与右侧详情面板比例舒朗，悬停「⋯」取代旧 5 小按钮 |
| `v3_1920_stage2_image.png` | `1920×1080` | 资产 › 生成与编辑 | 左参 + 中央共享 `MediaViewer`（分组工具条 `超分 ▾` / `检查 ▾` / `定位`）+ 右侧紧凑 `AssetBrowser` 画廊无遮挡 |
| `v3_1920_stage2_upscale.png` | `1920×1080` | 资产 › 批量超分 | 复用共享超分参数表单与 `MediaViewer` 预览舞台，右侧留出独立超分历史区 |
| `v3_1920_stage3_canvas.png` | `1920×1080` | 编排 › 无限画布 | 悬浮 `NodeParamDock` 复用头/底，右下 `MiniMap` 清晰；`.glb` 道具节点显示专属「🧊 3D .GLB」徽标卡片，无破图 |
| `v3_1920_stage3_director3d.png` | `1920×1080` | 编排 › 3D 预演 | 3D 软光栅视口、取景器与空间提示词编译器在五阶段新壳层下完整无裁切 |
| `v3_1920_stage3_interactive.png` | `1920×1080` | 编排 › 互动分支 | 三栏分支工作台（5 节点 + HUD 变量 + 模拟器）在高密度布局下清晰工整 |
| `v3_1920_stage4_produce.png` | `1920×1080` | 制片 › 分镜制片台 | 四区可调骨架 + 检视器固定头（6 模态短标签单行零折行）/四分页/固定底 `Draft 渲染` 常驻可见 + 可折叠故事板 |
| `v3_1920_stage5_deliver.png` | `1920×1080` | 交付 › 成片导出与本地化 | 平台预设、便携包/清单/模板沉淀与交付自检 3 栏卡片居中协调 |
| `v3_1280_stage1_home.png` | `1280×800` | 紧凑视口 · 开始 | 工程名（`天台密信 · 制片工程`）、撤销重做、`⌘ 命令 Ctrl+K`、`新建工程` 与 `送入 DirectCut` 全部单行无裁剪 |
| `v3_1280_stage2_assets.png` | `1280×800` | 紧凑视口 · 资产 | 网格 4 列与右侧详情检视区适配良好，底栏 `StatusBar` 信息完整无溢出 |
| `v3_1280_stage3_canvas.png` | `1280×800` | 紧凑视口 · 编排 | 无限画布、悬浮 `NodeParamDock`、小地图与右侧配音控制台紧凑可读，零重叠 |
| `v3_1280_stage4_produce.png` | `1280×800` | 紧凑视口 · 制片 | 1280×800 下三卡参考库、监看器、检视器（固定头+分页+`Draft 渲染`固定底）与可折叠故事板完整同屏 |
| `v3_1280_stage5_deliver.png` | `1280×800` | 紧凑视口 · 交付 | 导出与分发 3 栏与顶部/底部导航条零溢出、零裁切 |

---

## 四、测试过程中发现并闭环的问题与合规扫描

1. **`.shell-toast` 顶部居中遮挡 `MediaViewer` 工具条的真机点击拦截（已闭环修复）**：
   - **现象**：首次 UI E2E 运行至 `STUDIO_UI.10` 时，`ContactSheet` 生成的 640px 长 Toast 停留在 `top: 48px` 居中位置，刚好压住监看器右上角 `mv-group-inspect`（`检查 ▾`）按钮，导致真实鼠标点击被 Toast 拦截超时。
   - **修复**：由 `@ui-canvas-3d-export` 将 `.shell-toast` 迁至底栏上方居中偏左安全区（`bottom: 36px; max-width: clamp(240px, calc(100vw - 740px), 460px)`）并设置 `pointer-events: none`（仅内部关闭/历史按钮响应鼠标），复测 `STUDIO_UI.10` 与 `STUDIO_UI.32` 全部通过（`toastTop=798`, `draftTop=580`, `intersects=false`）。
2. **画布 `.glb` 节点破图与检视器模态短标签折行修复（已闭环复测）**：
   - **现象**：首轮视觉审查发现 `v3_1920_stage3_canvas.png` 中 `.glb` 道具卡因走 `<img>` 渲染出现破图图标，且 `v3_1920_stage4_produce.png` 中检视器头部 `Viggle换角`/`Viggle改景` 按钮文本轻微折行。
   - **修复**：由 `@backend-core` 在 `CanvasStudioView.tsx` 引入媒体扩展名分流（`.glb/.gltf` 统一渲染「🧊 3D .GLB」徽标卡片 `canvas-node-3d-badge`），并在 `ShotInspectorHeader.tsx` + `studio-workbenches-b.css` 将模态分段统一为短标签「换角 / 改景」（完整描述置入 `title` tooltip）加 `white-space: nowrap`。复测 `pnpm test:ui` `35/35 (75.18s)` 全绿，`v3_1920_stage3_canvas.png` 与 `v3_1920_stage4_produce.png` / `v3_1280_stage4_produce.png` 视觉复核零瑕疵。
3. **禁用词扫描与新增文件版权许可头核查**：
   - bounded `rg` 扫描全仓库（`native`、`apps`、`scripts`、`docs`、`README.md`、`README.zh-CN.md`），除 `studio.test.ts` 第 127、210、236 行单元测试禁词断言正则外，全仓库 **0 命中**。
   - Round-3 新增的全部 17 个 TS / TSX / CSS 文件头部均规范标注 `Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio`、`Author: 方知微 (@superfang119)` 与 `GPL-3.0-or-later OR Commercial`。
