# DirectStudio 六大工作台与自研模板系统全链路验收报告

- **日期**：2026-12-18
- **工程路径**：`E:\codexproject\DirectStudio`
- **版本基线**：`v1.0.0+BYOA`（48/48 MCP 工具 · 7 Resources · 16 套内置自研模板 + 自定义模板持久化 · 六大创作工作台）
- **实测日志**：`outputs/full_gate_1_8.log`、`outputs/full_gate_8_9.log`、`outputs/full_gate_9_ui.log`
- **视觉截图目录**：`outputs/ui_verify_opentv/`（共 21 张 CDP 实机 PNG 截图）

---

## 一、全量构建与自动化门禁汇总（9/9 全绿）

| 序号 | 验证项 | 执行命令 | 实测结果 | 备注 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | 原生 C++20 CLI 编译 | `pnpm build:native` | 退出码 `0` | 生成 `directstudio-cli.exe` |
| 2 | Electron N-API Addon 编译 | `pnpm build:addon` | 退出码 `0` | 生成 `directstudio_core.node` |
| 3 | C++ 无头核心自测 | `pnpm selftest` | `STUDIO SELFTEST OK (41/41 passed, 0 failed)` | 含模板深拷贝、Stage3D 6 预设、短剧改编、历史记录与分享清单 4 项新增自测 |
| 4 | TypeScript 静态类型检查 | `pnpm typecheck` | 退出码 `0` | `tsconfig.node.json` & `tsconfig.web.json` 零错误 |
| 5 | Electron 主进程/渲染端打包 | `pnpm build` | 退出码 `0` | `out/main/index.js` (33.82 kB)、`out/preload/index.js` (1.90 kB)、renderer (49 modules) |
| 6 | 前端单元测试 | `pnpm test:unit` | `# tests 10 / # pass 10 / # fail 0` | 覆盖 16 套模板校验、`stage3dEngine.ts` 软光栅/镜头数学/射线拾取/H3 提示词编译 |
| 7 | MCP 协议握手与清单自检 | `pnpm mcp:check` | `DIRECTSTUDIO MCP CHECK PASS (48 tools, 7 resources)` | Stdio 握手、`tools/list` 与 7 项 Resources 校验 |
| 8 | 48 工具真机 Tela + FFmpeg E2E | `pnpm test:mcp` | `DIRECTSTUDIO MCP E2E PASS` (`called=48/48 missing=none`) | 覆盖 RTX PRO 6000 Blackwell 常驻分治、真实生图/超分/Draft/1088p、48kHz 粗剪、DirectCut `.room` 及新增 4 工具 |
| 9 | CDP 点击级桌面 UI E2E + 像素核验 | `pnpm test:ui --save-screenshots outputs/ui_verify_opentv` | `23 passed, 0 failed (43.25s)` | `exceptions=0 consoleErrors=0`，产出 21 张逐页实拍 PNG |

---

## 二、新增工作台与核心模块 E2E 测试覆盖清单

### 1. 前端单元测试增量（原独立仓 `apps/studio/src/renderer/src/__tests__/studio.test.ts`，合并后见 [`apps/desktop/src/renderer/src/studio/__tests__/i18nStudio.test.ts`](../../apps/desktop/src/renderer/src/studio/__tests__/i18nStudio.test.ts)）
- **#9 `validates 16 built-in studio templates metadata, IDs, and compliance`**：校验 `STUDIO_TEMPLATES` 16 套模板 ID 唯一性（含原 6 套兼容模板与新增 10 套原创模板）、海报渐变/角标/`workflowHighlights`/`samplePremise` 完整度及合规关键词零命中。
- **#10 `validates Stage 3D presets, lens math, framing presets, ray picking, and H3 prompt compiler`**：校验 6 套 3D 白盒预设（`cyber_alley` / `orbital_station` / `tang_courtyard` / `studio_portrait` / `rooftop_noir` / `kpop_runway`）、5 套灯光预设、7+ 种姿态、`24/35/50/85mm` 焦段单调性、`wide`/`mcu`/`low_angle`/`ots_a`/`ots_b` 机位预设、射线拾取与地面反投、Headless Mock Canvas 软光栅渲染及 H3 提示词编译器（`detectPromptWarnings(..., 'fl2va') === 0`）。

### 2. CDP 桌面端交互 E2E 增量（[`scripts/studio-ui-e2e-selftest.mjs`](../../scripts/studio-ui-e2e-selftest.mjs)）
- **保留全部原有基线（1–14, 16, 17, 15）**：5 区挂载、3 卡资源、Split Compare、CFG=1.0 静态门禁、Undo/Redo、时间线与队列、暗黑/亮色像素差、4 弹窗 Esc 关闭、3×2 接触表与 QA PASS、8 路并发 MCP + 403 DNS Rebinding + DirectCut 实时联动、AI 绘图台、超分台、4 种视频模式、6 维导演预设与发射前巡检、无限画布与 BYOA 抽屉。
- **新增工作台全链路闭环（18–23）**：
  - `STUDIO_UI.18_home_studio_16_templates_custom_and_remix`：验证创作首页挂载 16+ 模板、保存自定义模板写入工作区、搜索过滤及 `TemplateDetailModal` 一键 Remix 创建工程跳转画布。
  - `STUDIO_UI.19_canvas_minimap_and_add_node`：验证画布小地图（`canvas-minimap`，实测 `178×117`，`rects=7`）渲染与快速添加分镜节点（`6 -> 7`）。
  - `STUDIO_UI.20_director3d_raster_and_capture_to_shot`：验证切换 `tang_courtyard` 白盒与 `golden_sunset` 光照及 `ots_a` 过肩机位、H3 空间提示词编译（`681` 字符）、主视口（`vpLuma=35.3`）与取景器（`vfLuma=26.8`）双 Canvas 非黑屏像素渲染，以及一键截帧写入分镜并导入素材库（`stage3d_tang_courtyard_*.png`）。
  - `STUDIO_UI.21_drama_adapt_4step_workflow`：验证短剧改编 4 步状态机（加载样本 `sample_rooftop_betrayal` → 因果链与 3 方向拆解 → 可编辑 4 镜剧本 → 一键落地 9 节点画布工程）。
  - `STUDIO_UI.22_assets_hub_grid_list_and_search`：验证项目素材中心网格/表格视图切换与关键词搜索过滤恢复。
  - `STUDIO_UI.23_export_share_preset_audit_and_manifest`：验证平台预设（`reelshort_9x16`）、内联合规审计与分享清单 Markdown 预览生成（`manifestLen=543`）。

---

## 三、逐页视觉核查记录（`outputs/ui_verify_opentv/*.png`）

经人工使用多模态识图逐张核查全部新工作台与核心视图截图，均无布局错位、文字裁切、黑屏或主题破坏问题：

| 截图文件 | 验证页面 | 视觉核查结论 |
| :--- | :--- | :--- |
| `01_initial_dark.png` | 顶栏 9 模式导航 + 制片主工作台 | 单行 9 模式按钮排列紧凑无折行溢出；三卡侧边栏、监看器与参数面板比例协调 |
| `04_light_theme.png` | 亮色主题 (`light`) 回归 | 亮色 CSS 变量对比度清晰，无白底白字或控件隐身 |
| `14_home_studio_dark.png` | 创作首页 (`view-home-studio`) | Hero 横幅、4 张快捷开工卡、4 格 KPI、最近工程横轨与 16 套梯度海报模板墙排版工整 |
| `15_template_detail_modal.png` | 模板详情弹窗 (`modal-template-detail`) | 9:16 毛玻璃比例海报舞台居中显示，右侧 4 宫格指标与 Remix CTA 清晰，同类推荐 4 卡对齐 |
| `16_canvas_upgraded_minimap_dark.png` | 创作画布升级 (`view-canvas-studio`) | 通道着色连线、字幕/交付节点、右下角实时 `MiniMap` 与右侧配音字幕检视面板完整无裁切 |
| `17_director3d_stage_dark.png` | 纯软件 3D 导演台 (`view-director-3d`) | `tang_courtyard` 三栏布局完整；主视口人偶关节/朝向箭矢/视锥体立体清晰，右上角 9:16 50mm 取景器带三分线与安全框 |
| `18_drama_adapt_step1_dark.png` | 短剧改编 Step 1 (`adapt-step-1`) | 4 步进度条清晰，4 套样本卡、画幅/分镜数选择与剧情输入区无溢出 |
| `19_drama_adapt_step3_dark.png` | 短剧改编 Step 3 (`adapt-step-3`) | 逐镜模式、台词、H3 提示词与 `cutToNext` 连戏线索卡片可滚动编辑，排版整洁 |
| `20_assets_hub_grid_dark.png` | 项目素材中心 (`view-assets-hub`) | 左侧多分类标签计数、视图切换与右侧常驻详情检验面板布局清晰 |
| `21_export_share_dark.png` | 导出与分享中心 (`view-export-share`) | 4 大平台预设卡片、3 栏导出/清单/交付自检卡片及 Markdown 预览窗格对齐无错位 |

---

## 四、测试过程中发现并闭环修复的问题

1. **`scripts/studio-mcp-e2e-selftest.mjs` 复跑 `EBUSY` 锁定与生产端口串扰**：
   - **现象**：首次复跑 `pnpm test:mcp` 时因清理 `outputs/studio_mcp_e2e/S01_balanced_latent_up_AE2EDB6A.mp4` 触发 `EBUSY` 失败；排查确认本机运行的 DirectCut Desktop（`PID=16904`）占用着上次测试通过 `http://127.0.0.1:47920/mcp` 推送过去的 `.room` 媒体句柄。
   - **修复**：由 `@backend-core` 在 `studio-mcp-e2e-selftest.mjs` 增加 `safeCleanDir` 跳过外部锁定的历史文件，并将 `open_in_directcut` 测试改连脚本内临时本地 HTTP MCP stub（端口 `0`），复跑 48/48 全绿。
2. **`DramaAdaptView` 样本 ID 契约对齐**：
   - **现象**：`studio-ui-e2e-selftest.mjs` 初始按前端 fallback ID `sample_rooftop_contract` 点击超时；排查确认后端 `adapt_short_drama(list_samples)` 返回的真实 ID 为 `sample_rooftop_betrayal`、`sample_palace_reunion`、`sample_orbital_signal`、`sample_ink_lantern`。
   - **修复**：更新 E2E 选择器对齐真实后端样本 ID 后，23/23 全量通过。

---

## 五、开源许可与合规扫描

- **禁用词扫描**：执行全仓 `rg -n -i --max-columns 300 --max-columns-preview --max-filesize 2M` 内部生图引擎禁用词正则扫描（覆盖 `native`、`apps`、`scripts`、`docs`、`README*.md`），除 `studio.test.ts` 中用于静态拦截的正则断言外，全仓源码、脚本与文档 **0 命中**。
- **版权许可头核查**：全量新增的 12 个 C++/TS/TSX/CSS 文件头部均规范标注 `Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio`、`Author: 方知微 (@superfang119)` 与 `GPL-3.0-or-later OR Commercial`。
