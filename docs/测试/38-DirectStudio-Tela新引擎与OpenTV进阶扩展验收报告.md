# DirectStudio Tela 新引擎与全栈扩展（Round-2）验收报告

- **日期**：2026-12-18
- **工程路径**：`E:\codexproject\DirectStudio`
- **版本基线**：`v1.0.0+BYOA` Round-2（51/51 MCP 工具 · 7 Resources · 18 套自研模板 · `pi-H3 1.5` + 两段式 `SeedVR2 7B / RelayVSR 2x` 1080p · `Viggle-Remake NVFP4` · `--spectral` 隔离开关 · 互动影游工作台 · `Sculta .glb` 建模与软光栅 · 多语种本地化 `.srt`）
- **实测日志**：
  - 全量 1–8 门禁：`outputs/full_gate_v2_1_8.log`
  - 最终前端构建、单测与 UI E2E 复测：`outputs/full_gate_v2_final_ui.log`
  - RTX PRO 6000 Blackwell 真机 GPU 冒烟：`outputs/r2_gpu_smoke_run2.log`
- **视觉截图目录**：`outputs/ui_verify_v2/` & `outputs/r2_gpu_smoke/`

---

## 一、全量构建与自动化门禁汇总（9/9 全绿）

| 序号 | 验证项 | 执行命令 | 实测结果 | 备注 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | 原生 C++20 CLI 编译 | `pnpm build:native` | 退出码 `0` | 生成 `directstudio-cli.exe`（含 `studio_extensions.cpp`） |
| 2 | Electron N-API Addon 编译 | `pnpm build:addon` | 退出码 `0` | 生成 `directstudio_core.node` |
| 3 | C++ 无头核心自测 | `pnpm selftest` | `STUDIO SELFTEST OK (45/45 passed, 0 failed)` | 较 Round-1 新增 4 项：`engines.pih3_viggle_and_controlled_spectral`、`r2.interactive_story_bfs_sim_and_html`、`r2.sculta_3d_glb_compile_and_import`、`r2.localization_i18n_vo_and_srt_bundle` |
| 4 | TypeScript 静态类型检查 | `pnpm typecheck` | 退出码 `0` | `tsconfig.node.json` & `tsconfig.web.json` 零错误 |
| 5 | Electron 主进程/渲染端打包 | `pnpm build` | 退出码 `0` | `out/main/index.js` (`33.82 kB`)、`out/preload/index.js` (`1.90 kB`)、renderer (`51 modules transformed`, CSS `51.64 kB`, JS `381.61 kB`) |
| 6 | 前端单元测试 | `pnpm test:unit` | `# tests 11 / # pass 11 / # fail 0` | 覆盖 18 套模板校验、`parseGlbArrayBuffer` 二进制 `.glb` 解析与软光栅挂载渲染 |
| 7 | MCP 协议握手与清单自检 | `pnpm mcp:check` | `DIRECTSTUDIO MCP CHECK PASS (51 tools, 7 resources)` | Stdio 握手、`tools/list`（51 工具）与 7 项 Resources 校验 |
| 8 | 51 工具真机 Tela + FFmpeg E2E | `pnpm test:mcp` | `DIRECTSTUDIO MCP E2E PASS` (`called=51/51 missing=none`) | 覆盖 RTX PRO 6000 Blackwell 分治（97859 MiB）、真实生图/超分/Draft/1088p、48kHz 粗剪、DirectCut `.room` 及新增 `manage_interactive_story` / `manage_sculta_3d` / `manage_localization` |
| 9 | CDP 点击级桌面 UI E2E + 像素核验 | `pnpm test:ui --save-screenshots E:\codexproject\DirectStudio\outputs\ui_verify_v2` | `29 passed, 0 failed (51.69s)` | `exceptions=0 consoleErrors=0`，含 `1469px` 默认宽度与 `1280×800` 双重 TopBar 零重叠零裁剪校验 |

---

## 二、RTX PRO 6000 Blackwell 真机 GPU 冒烟实测（`outputs/r2_gpu_smoke_run2.log`）

通过独立调用编译后的 `directstudio-cli.exe --serve --port 0` MCP 服务在 `NVIDIA RTX PRO 6000 Blackwell Workstation Edition` 上完成真实短帧（`13f`）渲染与 `ffprobe` / 抽帧验证（`R2_REAL_GPU_SMOKE_PASS`）：

1. **`pi-H3 1.5 (768p) → SeedVR2 7B (lab 锁色) 两段式 1080p`**：
   - **渲染耗时**：`31.86s`（Tela 执行 `wallSec=31.77s`）。
   - **输出成片**：`outputs/r2_gpu_smoke/PI1_draft_C14391D5.mp4`。
   - **FFprobe 实测**：分辨率 `1922×1098`，帧率 `24/1`，时长 `0.928000s`，`hasAudio: true`。
   - **抽帧视觉核验**（`outputs/r2_gpu_smoke/pih3_frame5.png`）：阳光建筑与庭院木饰面纹理清晰锐利，光影过渡自然，无高频颗粒痘坑或暗斑过冲。
2. **`Viggle-Remake Swap (NVFP4, pins=12)`**：
   - **前置条件与发现**：首轮测试因仅传 `add_shot` 未调用 `bind_shot_refs` 绑定目标换装参考图而触发 `remake mode requires at least one reference image` 错误；通过 `bind_shot_refs` 绑定 `pin_swap_f12.png` 后一次跑通。
   - **渲染耗时**：`19.52s`（Tela 执行 `wallSec=19.45s`）。
   - **输出成片**：`outputs/r2_gpu_smoke/VG1_draft_8D2C417A.mp4`。
   - **FFprobe 实测**：分辨率 `832×480`，帧率 `24/1`，时长 `0.917000s`，`hasAudio: true`。
   - **抽帧视觉核验**（`outputs/r2_gpu_smoke/viggle_frame5.png`）：木车上人物服装与头身身份准确替换，手握木栏杆与缰绳自然，木车、瓦檐及陶罐背景完整保留，无鬼影重影。

---

## 三、Round-2 自动化测试增量清单

### 1. 前端单元测试增量（原独立仓 `apps/studio/src/renderer/src/__tests__/studio.test.ts`，合并后见 [`apps/desktop/src/renderer/src/studio/__tests__/i18nStudio.test.ts`](../../apps/desktop/src/renderer/src/studio/__tests__/i18nStudio.test.ts)）
- **#9 `validates 18 built-in studio templates metadata, IDs, and compliance`**：校验 `STUDIO_TEMPLATES` 18 套内置模板（新增 `tpl_viggle_scene_edit_16x9` 与 `tpl_pih3_768_to_1080_fast`）ID 唯一性、元数据完整度及合规禁用词零命中。
- **#11 `parses binary glTF 2.0 (.glb) meshes and soft-rasterizes mounted GLB placements`**：构造并解析合规 glTF 2.0 二进制 `.glb` 资产，验证 `parseGlbArrayBuffer` 顶点/三角面解析与 `renderStage3DCanvas` 挂载 `.glb` 实体后的软光栅像素绘制。

### 2. CDP 桌面端交互 E2E 增量（[`scripts/studio-ui-e2e-selftest.mjs`](../../scripts/studio-ui-e2e-selftest.mjs)）
- **保留原有 `01–23` 与 `15` 全部基线断言**（已同步扩展模板计数 `templates=18`）。
- **新增 Round-2 场景闭环（`24–29`）**：
  - `STUDIO_UI.24_shot_inspector_pih3_viggle_and_spectral`：验证制片检查器切换 `pi-H3 1.5 (4步极速)`、`两段式 768p -> SeedVR2 7B 1080p`、`Viggle-Remake NVFP4 Swap/Edit` 与开启 `--spectral` 频域缓存后的警告提示展示。
  - `STUDIO_UI.25_canvas_quick_edit_param_dock_and_quick_spawn`：验证画布双击空白处呼出 `QuickSpawnPicker`、底部悬浮 `NodeParamDock` 联动、以及 `TemplateQuickEdit` 快捷编辑，节点数 `9 -> 10`。
  - `STUDIO_UI.26_director3d_sculta_glb_and_multiview`：验证 3D 导演台切换 `Sculta .glb` 页签、调用内置引擎生成 88 面（`9.8 KiB`）`.glb` 模型挂载至视口（`vpLuma=71.4`）并执行 3/3 多视角参考图渲染入库。
  - `STUDIO_UI.27_interactive_story_validate_and_export_html`：验证互动影游工作台加载古风预设、推进状态模拟、执行 `BFS 图校验通过 (5/5 可达)` 并导出单文件离线交互 `.html`。
  - `STUDIO_UI.28_export_localization_and_srt_bundle`：验证导出中心切换「多语种本地化」、添加 `English (en-US)` 台词翻译行并一键导出 `.srt` 字幕包。
  - `STUDIO_UI.29_topbar_10_modes_1280x800_no_overflow`：双重校验默认桌面宽度（`w=1469`, `brandL=8`, `redoClip=false`, `gap=6px`）与 `1280×800` 紧凑视口（`w=1280`, `brandL=8`, `redoClip=false`, `gap=6px`, `overlap=0px`）下 10 模式单行零折行、零溢出、零裁剪与零重叠。

---

## 四、逐页视觉核查记录（`outputs/ui_verify_v2/*.png`）

经 `read_file` 逐张人工视觉核查全部关键与新增界面截图，全部无重叠、无裁切、无黑屏及异常溢色：

| 截图文件 | 验证页面 | 视觉核查结论 |
| :--- | :--- | :--- |
| `14_home_studio_dark.png` | 创作首页 + 18 模板墙 | 5 张快捷开工卡（含互动影游）、4 格 KPI（18 套模板）、引擎/专题筛选标签（`#Viggle Swap` / `#pi-H3 1.5` 等）与顶栏 10 模式单行完整无裁切 |
| `22_inspector_viggle_spectral_dark.png` | 制片检视器（Viggle + 1080p + `--spectral`） | 清晰展示 `Viggle-Remake NVFP4 Edit`、两段式 `SeedVR2 7B 1080p` 选择器、`--spectral` 频域参数开关与顶部轻微闪烁提示黄框 |
| `23_canvas_quick_spawn_dock_dark.png` | 无限画布（QuickSpawn + Dock + MiniMap） | 左侧双击快建面板、居中悬浮节点参数 Dock、通道着色连线与右下角小地图清晰无遮挡 |
| `24_director3d_sculta_glb_dark.png` | 3D 导演台（`Sculta .glb` + 多视角） | 左侧 `Sculta_Prop_01` (`88 面 · 9.8 KiB`) 构建参数、中央白色金属赛博路灯网格透视渲染与右上取景器同步显示 |
| `25_interactive_story_dark.png` | 互动影游工作台 (`view-interactive-story`) | 5 节点左栏、HUD 状态变量（`influence`/`jade_paired`）、中栏编辑器、右侧交互模拟器、BFS `5/5 可达` 校验与离线 `.html` 导出提示完整清晰 |
| `26_export_localization_dark.png` | 导出中心多语种本地化页签 | `en-US` 4 镜台词对译行、48kHz 配音+口型按钮与 `.srt` 字幕包导出成果区对齐工整 |
| `27_topbar_1280x800_no_overflow.png` | `1280×800` 紧凑视口顶栏 | 10 模式导航、`新建/模板/打开/保存/导出包/撤销/重做` 与右侧 `96G / BYOA (8) / MCP 51 / 送入 DirectCut` 留白明确（`6px`），完全无重叠无裁剪 |

---

## 五、质量问题闭环与合规扫描

1. **TopBar 10 模式在 `1280×800` 及 `1421px–1680px` 宽度的横向重叠/裁剪闭环**：
   - 首轮视觉核查发现 `1280×800` 下 `.topbar-file-actions` 与右侧 `.topbar-right-group` 存在重叠；修复紧凑断点后，复查默认 `1469px` 截图又发现 `@media (max-width: 1420px)` 尚未触发导致 `.proj-pill` 挤窄为单字且 `btn-redo` 与左上角 `S` 徽标轻微裁边。
   - 由 `@ui-canvas-3d-export` 将收紧断点扩展至 `@media (max-width: 1680px)`、隐藏该档位 `.proj-pill` 并对 `.studio-shell` 与 `.topbar` 加固 `overflow-x: hidden` 后，复测 `STUDIO_UI.29` 双视口全绿，`22`/`25`/`27` 实拍截图确认 `brandL=8`、`redoClip=false`、`overlap=0px`。
2. **禁用词扫描与版权许可头核查**：
   - 对 `native`、`apps`、`scripts`、`docs`、`README.md`、`README.zh-CN.md` 执行 bounded `rg` 内部云端生图禁用词正则扫描，除 `studio.test.ts` 第 121、204、230 行用于拦截禁词的正则断言外，全仓库 **0 命中**。
   - Round-2 新增源码文件（`studio_extensions.hpp`、`studio_extensions.cpp`、`InteractiveStoryView.tsx`、`studio-interactive.css`）头部均规范标注 `Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio`、`Author: 方知微 (@superfang119)` 与 `GPL-3.0-or-later OR Commercial`。
