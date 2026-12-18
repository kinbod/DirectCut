# DirectStudio Tela 新引擎与全栈扩展（Round-2）阶段总结

- **日期**：2026-12-18
- **工程路径**：`E:\codexproject\DirectStudio`
- **版本里程碑**：`v1.0.0+BYOA` → **51 工具 MCP + `pi-H3 1.5` 两段式 1080p + `Viggle-Remake NVFP4` + 互动影游 + `Sculta .glb` + 多语种 `.srt` + 18 套模板**

---

## 一、Round-2 核心演进与交付成果

在 Round-1 六大工作台与 48 工具 MCP 基线上，Round-2 同步完成了底层 Tela 视频引擎代际扩展与全链路创作工作台纵深升级：

1. **Tela 新引擎矩阵与可控超分管线（[`prompt_compiler.cpp`](../../native/studio/src/prompt_compiler.cpp) / [`studio_mcp_render_qa.cpp`](../../native/studio_mcp/src/studio_mcp_render_qa.cpp) / [`ShotInspector.tsx`](../../apps/desktop/src/renderer/src/studio/components/ShotInspector.tsx)）**：
   - **原生接入 `pi-H3 1.5`**：支持 `4-step` 主力剧情近景与 `2-step` 极速预演（`--dwd` + `max_raw_t=1.0`），配合 `SeedVR2 7B (lab 锁色)` / `RelayVSR 2x` 实现 `768p → 1080p` 两段式自动接力出片，RTX PRO 6000 Blackwell 实测短帧端到端 `31.86s` 输出 `1922×1098`。
   - **新增 `Viggle-Remake NVFP4` 角色替换与场景编辑模式（`viggle_swap` / `viggle_edit`）**：通过 `bind_shot_refs` 注入目标参考图与 `--pins` 姿态密度参数，真机实测 `19.52s` 完成角色换装替换且保留原视频木车场景与手部动作一致性。
   - **受控 `--spectral` 频域缓存实验开关**：仅限独立 CLI 渲染显式开启并展示顶部轻微闪烁提示，常驻 `tela serve` 路径强制隔离禁用。

2. **18 套自研模板与画布高频交互提效（[`studioTypes.ts`](../../apps/desktop/src/renderer/src/studio/studioTypes.ts) / [`CanvasStudioView.tsx`](../../apps/desktop/src/renderer/src/studio/components/CanvasStudioView.tsx)）**：
   - 模板库扩充至 **18 套**（新增 `Viggle 场景重构` 与 `pi-H3 1.5 两段式 1080p` 等场景），首页增加引擎/专题标签筛选。
   - 画布工作台新增双击空白呼出 `QuickSpawnPicker`、选中节点底部悬浮 `NodeParamDock`（免跳转切换工作台即可调节模式/引擎/帧数并触发 Draft）及 `TemplateQuickEdit`。

3. **互动影游分支工作台（[`InteractiveStoryView.tsx`](../../apps/desktop/src/renderer/src/studio/components/InteractiveStoryView.tsx) / [`studio_extensions.cpp`](../../native/studio/src/studio_extensions.cpp)）**：
   - 新增独立第 10 工作模式「🎮 影游」，支持多分支剧情节点、4 种互动触发样式、HUD 状态变量条件表达式、实时交互模拟器、**BFS 图可达性校验**（防孤立/死端节点）以及单文件零依赖离线 `.html` 导出。

4. **3D `Sculta .glb` 建模软光栅与多语种本地化（[`Director3DStageView.tsx`](../../apps/desktop/src/renderer/src/studio/components/Director3DStageView.tsx) / [`stage3dEngine.ts`](../../apps/desktop/src/renderer/src/studio/components/stage3dEngine.ts) / [`ExportShareView.tsx`](../../apps/desktop/src/renderer/src/studio/components/ExportShareView.tsx)）**：
   - `Director3DStageView` 接入纯前端二进制 glTF 2.0（`.glb`）解析器与内置 `Sculta-Pipe` 5 套白盒几何脚本建模，支持即时生成 `.glb`、挂载至软光栅 3D 片场并一键导出 3 视角参考图。
   - `ExportShareView` 新增「多语种本地化」工作页，支持 `en-US` / `ja-JP` / `ko-KR` / `es-ES` 逐镜台词翻译、48kHz 配音口型触发及全语种 `.srt` 字幕包导出。

5. **C++20 / MCP 底座扩展（`48 → 51` 工具）**：
   - 新增 `manage_interactive_story`、`manage_sculta_3d`、`manage_localization` 三个 MCP 工具，并完整通过 C++ 自测、MCP 51/51 E2E 与 TopBar 双视口（默认 `1469px` & `1280×800`）零裁剪 UI 验收。

---

## 二、全量门禁与工程沉淀

- **最终验证数字**：`selftest` **45/45**、`test:unit` **11/11**、`mcp:check` **51 tools / 7 resources**、`test:mcp` **51/51**、`test:ui` **29/29**（`51.69s`，0 console error / 0 exception）、RTX PRO 6000 Blackwell 双引擎真机 GPU 冒烟 **PASS**。
- **验收报告**：[38-DirectStudio-Tela新引擎与OpenTV进阶扩展验收报告.md](../测试/38-DirectStudio-Tela新引擎与OpenTV进阶扩展验收报告.md)
- **经验沉淀**：
  1. `Viggle-Remake` 模式下除原视频 `src_video` 外，必须显式通过 `bind_shot_refs` 挂载至少一张目标参考图，否则 Tela CLI 会拦截缺失 `--ref <image.png>`。
  2. 10 模式高密度顶栏需按实际默认桌面视口（`1440px–1680px`）与紧凑视口（`1280×800`）分别配置断点与 `overflow-x: hidden` 锁定，且 E2E 需同时验证左右两端关键按钮（`brand-badge` 与 `btn-redo`）零裁剪。
