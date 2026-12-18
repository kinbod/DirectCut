# DirectStudio Tela 新引擎与 OpenTV 进阶扩展实施计划

> **迭代版本**：`v1.2.0`（`48 -> 51` MCP 工具 · `16 -> 18` 原创模板 · `9 -> 10` 工作台模式）  
> **实施基准**：承接 `v1.1.0` 六大工作台底座，在不破坏既有 `41/41` C++ 自测、`48/48` MCP 与 `23/23` CDP UI 门禁的前提下，追加四大 Tela 新视频引擎能力与四大 OpenTV 进阶工作台能力。  
> **版权与开源声明**：**DirectStudio** 由 **方知微 (Fang Zhiwei) / `@superfang119`** 原创研发，采用 **`GPL-3.0-or-later OR Commercial`** 双许可。

---

## 一、迭代范围总览（4+4 核心能力矩阵）

### 1. 四大 Tela 新引擎能力（面向 Blackwell / RTX PRO 6000 实证优化）

| 能力项 | 目标模型 / 参数实证 | 关键工程约束 |
| :--- | :--- | :--- |
| **pi-H3 1.5 极速推理 + 两段式 1080p** | `pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors` / `pi_h3_1_5_2step_dwd_adapter_int8_convrot.safetensors` | 仅配非蒸馏底模 (`minimax_h3_fl2va` / `minimax_h3_ref2va`)，强制 `--lora none --dwd-adapter <path> --steps 4|2 --cfg 1.0 --shift 12/3`；若开启 `twoStageUpscaler`（`seedvr2_7b_lab_1080p` / `relayvsr_x2`），必须在独立 CLI 子进程执行，严禁塞入 `tela serve` |
| **Viggle-Remake NVFP4 Swap / Edit** | `viggle-remake-swap-nvfp4.safetensors` / `viggle-remake-edit-nvfp4.safetensors` + `viggle-remake.txt` | 新增 `ShotMode::ViggleSwap` 与 `ShotMode::ViggleEdit`；支持 `--quant dit=nvfp4|nvfp4a8`、`--pins`、多路 `--ref` 与 `megapixels=0.38` |
| **`--spectral` 受控实验加速开关** | `spectralMode` (`off` / `on` / `fixed`) + `spectralSchedule` (`0.65@0,1.0@2`) | 默认 `off` 绝不注入；仅独立 CLI 渲染允许按开关注入；`build_serve_payload_safe` 永久禁入 `spectral=`；开启时审计器发 Warning 提示伪影风险与禁用 CUDA Graph |
| **硬件探测能力扩展** | `TelaHardwareStatus.videoCapabilities` | 探测本地 `TELA_MODELS` / `COMFYUI_MODELS` / `E:\ai\tela\models` 下 DWD adapter 与 Viggle-Remake 资产并上报 `blackwellNvfp4Ready` |

### 2. 四大 OpenTV 进阶扩展能力（零重型外部依赖本地化）

| 能力项 | 对应 OpenTV 源型 | DirectStudio 本地化交付形态 |
| :--- | :--- | :--- |
| **互动影游工作台 + 离线 HTML 导出** | `InteractiveStudioView` / `interactive-engine.ts` / `exporter.ts` | 新增 `WorkspaceMode = 'interactive'`、`InteractiveStoryView.tsx`、3 套内置预设与 BFS 图校验 + 零依赖单文件离线 `.html` 导出（`manage_interactive_story`） |
| **Sculta 3D 建模桥接 & `.glb` 解析** | `server/media/sculta.ts` | 严守 GPL-3.0/LGPL 边界不入 `package.json`：优先探测外部 `sculta` CLI，否则 C++20 内置 Sculta-Pipe 子集编译器直接输出 glTF 2.0 `.glb`（`manage_sculta_3d`），前端纯 TS 二进制解析进 Canvas2D 软光栅 |
| **多语种配音与字幕本地化** | `i18n` 与多语种配音本地化工作流 | 新增 `manage_localization` 与导出中心「🌍 多语种本地化」页签，支持 `zh-CN/en-US/ja-JP/ko-KR/es-ES` 逐镜对照、48kHz 配音口型同步与批量 `.srt` 导出 |
| **画布三大交互精修** | `TemplateQuickEdit` / `QuickSpawnPicker` / `NodeParamDock` | 升级 `CanvasStudioView.tsx` 顶部快速定位条、双击搜索快建浮窗与节点上下智能翻转参数坞 |

---

## 二、分阶段实施路线与任务拆解

### Phase A：共享契约与类型冻结（前置阻塞项）

- [ ] **T-A1**：更新 `apps/studio/src/shared/studioTypes.ts`：
  - `WorkspaceMode` 新增 `'interactive'`；
  - `ShotMode` 新增 `'viggle_swap' | 'viggle_edit'`；
  - `StudioShot` 扩展 `videoEngine`, `twoStageUpscaler`, `viggleQuant`, `vigglePins`, `viggleMegapixels`, `spectralMode`, `spectralSchedule`（全字段提供向后兼容默认值）；
  - 新增 `InteractiveStoryState`, `StoryNode`, `StoryChoice`, `StoryVariableDef`, `ScultaBuildResult`, `LocalizationState`, `LocaleEntry`, `LocaleShotLine`；
  - 扩展 `TelaHardwareStatus.videoCapabilities` 与 18 套 `STUDIO_TEMPLATES`。

### Phase B：C++20 核心引擎与 51 工具 MCP

- [ ] **T-B1（`studio_types` & `tela_runtime`）**：扩展 C++ 枚举/字段双向 JSON 序列化；实现 `pi_h3_1_5_*`、`viggle-remake-*` 与 `viggle-remake.txt` 自动探测及 Blackwell NVFP4 状态报告。
- [ ] **T-B2（`prompt_compiler` & `studio_audit`）**：
  - 实现 `pi-H3 1.5` 路由与独立子进程两段式 1088p 超分链（`SeedVR2 7B :x1.43:color-fix=lab` / `RelayVSR 2x`）；
  - 实现 `Viggle-Remake` 参数编译与 `--spectral` 受控开关注入及 `studio_audit.cpp` Warning；
  - `build_serve_payload_safe` 强化检查：永久阻断 `upscaler` 与 `spectral=` 进入 `tela serve`。
- [ ] **T-B3（模板扩充 `16 -> 18`）**：升级 `tpl_viggle_character_swap_9x16` 为 `ViggleSwap (nvfp4, pins="12")`，新增 `tpl_viggle_scene_edit_16x9` 与 `tpl_pih3_768_to_1080_fast`。
- [ ] **T-B4（3 个新 MCP 工具 `48 -> 51`）**：实现 `manage_interactive_story`、`manage_sculta_3d`（内置 Sculta-Pipe 子集 glTF 2.0 `.glb` 生成器 + 5 套预设）与 `manage_localization`，同步更新 `studio_addon.cpp`、`studioBridge.ts`、`main.cpp`、`check-mcp.mjs`、`studio-mcp-e2e-selftest.mjs`。

### Phase C：前端工作台与总装集成

- [ ] **T-C1（工作台组 A）**：新增 `InteractiveStoryView.tsx` + `studio-interactive.css`（三栏结构：预设/分支/HUD变量 + 节点/互动样式编辑器 + 可执行模拟器/BFS 校验/离线 `.html` 导出）；升级 `AssetsHubView.tsx`（一键设为 Viggle Swap 驱动/Edit 原视频、`.glb` 标记）与 `HomeStudioView.tsx`（增加「🎮 互动影游」入口、支持 18 套模板浏览）。
- [ ] **T-C2（工作台组 B & 总装）**：
  - 升级 `ShotInspector.tsx`（视频推理引擎选择器、两段式 1080p 超分、Viggle Swap/Edit 参数区、`--spectral` 实验折叠开关与警示文案）；
  - 升级 `CanvasStudioView.tsx`（`TemplateQuickEdit`、`QuickSpawnPicker`、`NodeParamDock`）；
  - 升级 `stage3dEngine.ts` + `Director3DStageView.tsx`（纯 TS 二进制 `.glb` 解析器 + Sculta 建模面板 5 套预设）；
  - 升级 `ExportShareView.tsx`（「🌍 多语种本地化」标签页与 `.srt` 批量导出）；
  - 总装 `TopBar.tsx` / `App.tsx` / `studio.css`（10 模式 1280×800 单行不溢出、MCP 状态显示 51、硬件弹窗展示新引擎探测状态）。

### Phase D：全量门禁、真机冒烟与归档验收

- [ ] **T-D1**：9 步全量构建与自动化门禁（`build:native` -> `build:addon` -> `selftest` -> `typecheck` -> `build` -> `test:unit` -> `mcp:check` -> `test:mcp` -> `test:ui`）。
- [ ] **T-D2**：RTX PRO 6000 Blackwell 真机短帧冒烟验证（`pi-H3 1.5 768p -> SeedVR2 7B` 两段式出片 + `Viggle-Remake Swap` 推理验证）。
- [ ] **T-D3**：逐页 PNG 视觉审查、全仓合规/版权头扫描与 `docs/测试/29` & `docs/总结/05` 归档。

---

## 三、许可合规与架构红线

1. **许可边界严守**：主项目为 `GPL-3.0-or-later OR Commercial`，`package.json` 不新增任何外部 `.glb` 解析库或 `sculta-3d` 包依赖；C++ 内置 Sculta-Pipe 编译器与 TS `.glb` 解析器均为自主实现。
2. **云端脱敏红线**：全仓库文档、代码、测试与模板严禁出现敏感云端生图商业名称，统一脱敏为“云端参考图生图服务”或“前置参考图”。
3. **版权文件头**：所有新增/修改源码头部须包含 `方知微 (Fang Zhiwei) (@superfang119)` 与 `GPL-3.0-or-later OR Commercial`。
