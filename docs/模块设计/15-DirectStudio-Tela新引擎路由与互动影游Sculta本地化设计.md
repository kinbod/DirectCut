# DirectStudio Tela 新引擎路由与互动影游、Sculta、本地化模块设计

> **对应范围**：`native/studio`（`prompt_compiler`, `tela_runtime`, `studio_audit`, `studio_templates`）+ `native/studio_mcp`（51 工具）+ `apps/studio`（`InteractiveStoryView`, `ShotInspector`, `CanvasStudioView`, `stage3dEngine.ts`, `Director3DStageView`, `ExportShareView`）  
> **实施计划**：[13-DirectStudio-Tela新引擎与OpenTV进阶扩展实施计划.md](../计划/13-DirectStudio-Tela新引擎与OpenTV进阶扩展实施计划.md)  
> **版权与开源声明**：**DirectStudio** 由 **方知微 (Fang Zhiwei) / `@superfang119`** 原创研发，采用 **`GPL-3.0-or-later OR Commercial`** 双许可。

---

## 一、pi-H3 1.5 与两段式 1080p 渲染路由设计

### 1. 模型自动探测 (`tela_runtime`)

`TelaRuntime` 启动及硬件自检时按优先级扫描 `TELA_MODELS`、`COMFYUI_MODELS` 与本地回退目录 `E:\ai\tela\models\loras`：
- 探测 `pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors` -> `videoCapabilities.piH3154Step` & `piH3154StepPath`；
- 探测 `pi_h3_1_5_2step_dwd_adapter_int8_convrot.safetensors` -> `videoCapabilities.piH3152Step` & `piH3152StepPath`；
- 结合 GPU 架构名称（如 Blackwell / RTX PRO 6000）与 `tela` 版本标记 `blackwellNvfp4Ready`。

### 2. CLI 参数互斥编译 (`prompt_compiler`)

当 `shot.videoEngine` 为 `pi_h3_1_5_4step` 或 `pi_h3_1_5_2step` 时，严格遵守非蒸馏底模与 DWD Adapter 互斥铁律：

```text
底模选择：minimax_h3_fl2va (I2VA/FL2VA) 或 minimax_h3_ref2va (Ref2VA)
参数注入：--lora none --dwd-adapter <resolved_dwd_path> --steps <4|2> --cfg 1.0 --shift 12.0,3.0
严禁项  ：禁止同时叠加 fl2v_turbo_4step/8step 或 ref2v_turbo_4step（防权重双倍过冲与噪点）
```

### 3. 独立子进程两段式 1080p 超分链（防 `deload` 隔离）

若 `shot.twoStageUpscaler != "none"`，渲染调度器拆分为两步独立子进程（绝不将 `--upscaler` 注入 `tela serve`）：
1. **Stage 1**：调用独立 `tela render` 以 `768p`（如 `1344×768` / `768×1344`）生成母片至临时路径 `<tmp_stage1.mp4>`（耗时记为 `stage1WallSec`）；
2. **Stage 2**：立即启动独立超分进程 `build_tela_upscale_args`：
   - 当 `twoStageUpscaler == "seedvr2_7b_lab_1080p"`：传递 `SeedVR2 7B` 规格 `:x1.43:color-fix=lab:seed=<shot.seed>`，输出真 1088p 锁色高清片；
   - 当 `twoStageUpscaler == "relayvsr_x2"`：传递 `RelayVSR 2x` 规格输出超采样成片；
3. **Take 归档**：将最终成片写入 `ShotTake`，在 `engineSummary` 标注两段式参数与总耗时（如 `pi-H3 1.5 (4step, 12.4s) -> SeedVR2 7B x1.43 lab (18.6s)`）。

---

## 二、Viggle-Remake NVFP4 Swap / Edit 引擎设计

### 1. 模型与预设探测

扫描 `diffusion_models/` 与 `presets/`（含 `E:\ai\tela\v0.5.23\presets\viggle-remake.txt`）：
- `viggle-remake-swap-nvfp4.safetensors` -> `videoCapabilities.viggleSwap` & `viggleSwapPath`
- `viggle-remake-edit-nvfp4.safetensors` -> `videoCapabilities.viggleEdit` & `viggleEditPath`

### 2. CLI 编译规则与参数展开

针对 `ShotMode::ViggleSwap` 与 `ShotMode::ViggleEdit`：
- **预设注入**：若探测到 `viggle-remake.txt` 则输出 `--preset <path>`；若未检测到预设文件则确定性展开内置等价参数：
  `--remake on --lora none --sampler euler --cfg 1.0 --knots 1.0,0.990476,0.965243,0.923077,0.8,0.631579,0.0 --audio forced --megapixels <viggleMegapixels> --keyframe-until 0.9 --spark on`
- **量化与参考绑定**：
  `--checkpoint <ckpt> --quant dit=<nvfp4|nvfp4a8> --ref <src_video> [--ref <char_or_pin>...] [--pins <vigglePins>] --frames <aligned_frames> --seed <seed> --prompt "<prompt>"`
- 其中 `src_video` 来自 `shot.motionVideoPath` 或 `motionVideoAssetId` 对应视频资产，目标替换角色图或编辑局部参考图来自 `shot.refs` 顺序展开，默认 `vigglePins = "12"`、`viggleMegapixels = 0.38`。

---

## 三、`--spectral` 受控实验开关与安全门禁

为兼顾实验性吞吐加速与正片画质安全，`--spectral` 采用受控三态开关：
- **字段定义**：`spectralMode: 'off' | 'on' | 'fixed'`（默认 `'off'`），`spectralSchedule: string`（默认 `'0.65@0,1.0@2'`）。
- **注入隔离**：
  - 仅在独立 `tela render` CLI 构造器 `build_tela_render_args` 中判断：`'off'` 时**绝不发射**任何 `--spectral` 参数；`'on'` 时发射 `--spectral on`；`'fixed'` 时发射 `--spectral fixed:<spectralSchedule>`。
  - `build_serve_payload_safe` 保留永久性校验：严禁 `spectral=` 键进入 `tela serve` 请求体。
- **静态审计告警 (`studio_audit.cpp`)**：当检测到分镜启用 `spectralMode != 'off'` 时生成 `warning` 级别诊断条目，明确提醒用户：**「实验性 `--spectral` 加速可提速 ~20–30%，但可能引起画面顶部轻微闪烁伪影并禁用 CUDA Graph」**。

---

## 四、互动影游 DAG 状态机与零依赖离线 HTML 导出 (`manage_interactive_story`)

借鉴 OpenTV `shared/interactive-types.ts`、`interactive-validator.ts`、`interactive-engine.ts` 与 `server/interactive/exporter.ts` 的核心状态机并向 C++20 引擎落地：

### 1. 数据持久化与 3 套内置预设

- 互动影游文档存储于 `project.extra_fields["interactiveStory"]`（对应 TS `InteractiveStoryState`），包含 `title`, `aspectRatio`, `startNodeId`, `variables: StoryVariableDef[]`, `nodes: StoryNode[]`（支持 `drama_buttons | character_walk | prop_drag | scene_hotspots` 四种互动样式与条件/变量效果 `set/add/sub/toggle`）。
- **内置 3 套预设**：`urban_suspense`（都市悬疑多结局）、`palace_intrigue`（古风宫廷权谋分支）、`cyber_escape`（赛博密室逃脱 HUD 变量线），并支持 `import_from_shots` 一键把现有分镜表转换为顺序可玩节点图。

### 2. BFS 图校验与确定性模拟器

- **`validate`（BFS 遍历）**：从 `startNodeId` 出发做广度优先遍历，检测并返回结构化问题清单：
  1. `missing_entry`（入口节点缺失）；
  2. `dangling_target`（选项/后继指向不存在的节点）；
  3. `dead_end`（非 `ending` 节点无有效出边）；
  4. `unreachable_node` / `unreachable_ending`（从入口不可达的孤岛节点或结局）；
  5. `illegal_cycle`（无变量收敛保护的死循环检测）。
- **`simulate`**：支持给定初始变量或选择序列推进状态机，返回经过的节点路径、最终 HUD 变量快照与抵达的结局信息。

### 3. 零外部依赖离线 `.html` 导出 (`export_html`)

- 生成完全自包含的单文件 HTML5 播放器：内嵌 `<script type="application/json" id="story">` 剧本数据、轻量原生 JS 状态机（变量评估、分支跳转、回退上一步选择、`localStorage` 存档）与深色影游交互 UI（支持图片/视频/占位卡呈现与 4 种交互样式）；
- 附带严格 CSP 头（`default-src 'none'; img-src 'self' data: blob: file:; media-src 'self' data: blob: file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'`）与路径脱敏，确保断网双击即可在任意现代浏览器游玩。

---

## 五、Sculta-Pipe 建模桥接与纯 TS 二进制 `.glb` 软光栅管线 (`manage_sculta_3d`)

### 1. 许可边界与双模后端生成

为严守 `GPL-3.0-or-later` 许可边界且不向 `package.json` 引入外部重型包：
1. **外部 CLI 可选加速**：优先探测 `SCULTA_BIN` / `PATH` 上的本地原生 `sculta` 二进制，若存在且可用则调用其 `eval --scene --out <abs.glb>`；
2. **C++20 内置零依赖 Sculta-Pipe 子集编译器（保底全离线可用）**：
   - 解析核心几何原语：`box(w, d, h, at=(x,y,z))`、`cyl(r, h, segs=N, at=(x,y,z))`、`cone(r1, r2, h, segs=N, at=(x,y,z))`、`sphere(r, segs=N, at=(x,y,z))`、`pillar(...)`、`arch(...)` 及管道链 `| mat("...", color=(r,g,b), metallic=..., roughness=...)`；
   - 三角化生成法线与顶点颜色/PBR 材质表，严格按 **glTF 2.0 Binary (`.glb`) 规范**封装 `12B Header (0x46546C67, v2)` + `JSON Chunk (0x4E4F534A)` + `BIN Chunk (0x004E4942)` 写入 `<projectDir>/assets/3d/<slug>.glb` 并自动调用 `import_asset` 注册为 `prop` / `scene` 资产；
   - 内置 **5 套标准脚本预设**：`cyber_street_lamp`、`scifi_airlock_door`、`tang_pavilion_base`、`hero_prop_pedestal`、`interior_stage_room`。

### 2. 前端纯 TS 二进制 `.glb` 解析与软光栅渲染 (`stage3dEngine.ts`)

- 在 `stage3dEngine.ts` 中编写 ~120 行零依赖纯 TS 二进制解析器 `parseGlbToMesh(arrayBuffer)`：校验 `glTF` 魔数与版本 `2`，切分 JSON chunk 与 BIN chunk，解析 `meshes[].primitives[]` 的 `POSITION`、`INDICES`（支持 `UNSIGNED_SHORT`/`UNSIGNED_INT`）与 `materials[].pbrMetallicRoughness.baseColorFactor`；
- 将提取的三角面列表直接注入软光栅管线参与视角变换、背面剔除、深度排序与 5 档灯光着色，实现在 3D 导演台中无 WebGL 旋转预览并多角度截帧导入分镜。

---

## 六、多语种配音本地化引擎 (`manage_localization`)

- **数据结构**：存储于 `project.extra_fields["localization"]`（`LocalizationState`），以语种代码（`zh-CN`, `en-US`, `ja-JP`, `ko-KR`, `es-ES`）为主键维护 `LocaleEntry`，逐镜保存 `LocaleShotLine`（`shotId`, `speaker`, `text`, `audioAssetId?`, `audioPath?`, `durationSec?`）。
- **核心动作**：
  - `auto_init_locale`：按当前工程全部 `shots` 的台词自动初始化指定目标语种条目骨架；
  - `upsert_locale`：更新单镜或多镜翻译文案、说话人与音频绑定；
  - `sync_voiceover`：复用现有本地 TTS / 声音合成桥接为指定语种的指定镜头生成 48kHz 配音 WAV 并记录回 `LocaleShotLine`；
  - `export_srt_bundle`：按镜头时长与起止偏移计算时间轴，批量导出 `<outputDir>/<project>_<locale>.srt` 标准字幕包。

---

## 七、画布增强与 18 套模板对齐

1. **画布三项效率增强 (`CanvasStudioView.tsx`)**：
   - **`TemplateQuickEdit` (`canvas-quick-edit`)**：顶部胶囊栏聚合同类节点（剧本 / 角色与场景 / 分镜与运镜 / 配音与字幕），点击直接选中节点并平滑缩放居中定位视野；
   - **`QuickSpawnPicker` (`canvas-quick-spawn`)**：画布空白处双击在光标附近弹出搜索选择器，支持过滤 8 类节点与已有项目资产，回车即落点新建；
   - **`NodeParamDock` (`canvas-node-param-dock`)**：单选节点时依据视口上下余量自动选择在节点下方或上方弹出紧凑参数条，就地修改分镜引擎、模态、帧数、节点文案或一键触发渲染。
2. **模板扩充 (`16 -> 18`)**：
   - 升级 `tpl_viggle_character_swap_9x16`：绑定 `ShotMode::ViggleSwap`、`viggleQuant = "nvfp4"`、`vigglePins = "12"`；
   - 新增 `tpl_viggle_scene_edit_16x9`：16:9 场景局部换装/道具替换（`ShotMode::ViggleEdit`）；
   - 新增 `tpl_pih3_768_to_1080_fast`：16:9 极速两段式流水线（`pi_h3_1_5_4step` + `seedvr2_7b_lab_1080p`）。
