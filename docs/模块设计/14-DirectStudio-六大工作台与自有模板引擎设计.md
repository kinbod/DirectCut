# DirectStudio 六大工作台与自有模板引擎设计

> **对应范围**：`native/studio` (`studio_templates`, `studio_types`, `studio_model`) + `native/studio_mcp` (`48` 工具) + `apps/studio`（Electron IPC + React 19 六大工作台）  
> **前置规格**：[13-DirectStudio-OpenTV深度分析与六大工作台规格.md](../需求/13-DirectStudio-OpenTV深度分析与六大工作台规格.md)  
> **版权与开源声明**：**DirectStudio** 由 **方知微 (Fang Zhiwei) / `@superfang119`** 原创研发，采用 **`GPL-3.0-or-later OR Commercial`** 双许可。

---

## 一、总体分层架构与跨端数据流

本次升级在 `DirectStudio` 既有的 **C++20 核心层 → N-API 异步桥接 / MCP 48 工具层 → Electron 桌面壳 → React 19 UI 层** 上横向扩展 4 个核心领域引擎与 6 大前端工作台，保持 100% 本地离线可运行与零额外重型前端依赖：

```text
apps/studio/src/renderer (React 19 六大工作台)
  ├── HomeStudioView + TemplateDetailModal   ──▶ manage_templates / list_recent_projects
  ├── CanvasStudioView (升级)                ──▶ mutate_canvas_graph / manage_templates
  ├── Director3DStageView + stage3dEngine.ts ──▶ saveDataUrlImage (IPC) + manage_stage3d
  ├── DramaAdaptView                         ──▶ adapt_short_drama
  ├── AssetsHubView                          ──▶ list_assets / import_asset / bake_refmod / bind_shot_refs
  └── ExportShareView                        ──▶ export_rough_cut / export_to_directcut / list_recent_projects
        │
        ▼  window.directStudio (Preload ContextBridge) + studioBridge.ts
native/studio_addon (N-API v8)  &  native/studio_mcp (48 工具 Streamable HTTP :47921 + Stdio)
        │
        ▼
native/studio (C++20 Core)
  ├── studio_types      (扩展 extra_fields["stage3d"]、StudioTemplateInfo 富元数据)
  ├── studio_templates  (16 套内置模板 + 自定义模板磁盘读写 + UUID 重映射 + 离线短剧改编/3D预设逻辑)
  └── studio_model      (200 步 Undo/Redo + 原子 JSON 落盘)
```

---

## 二、自有模板引擎设计（C++20 + TS 双端对齐与自定义持久化）

### 1. `StudioTemplateInfo` 富元数据模型（向后兼容扩展）

在 `studio_templates.hpp/.cpp` 与 `apps/studio/src/shared/studioTypes.ts` 中同步扩展 `StudioTemplateInfo`：
- **保留既有字段**：`id`, `name`, `category`, `aspectRatio`, `resolution`, `shotCount`, `description`, `tags`；
- **新增可选扩展字段**（兼容既有序列化与调用方）：
  - `author?: string`、`badge?: string`、`estTimeHint?: string`、`builtin?: boolean`；
  - `posterGradient?: string`、`posterAccent?: string`、`posterTag?: string`（纯 CSS 渐变电影海报渲染，不依赖任何远程图片服务）；
  - `workflowHighlights?: string[]`（工作流核心节点路径标签数组）；
  - `samplePremise?: string`（示例剧情梗概与适用说明）。

### 2. 16 套内置模板与 `extra_fields.stage3d` 预置

- **C++ / TS 双端事实源一致**：`native/studio/src/studio_templates.cpp` 的 `list_studio_templates()` 与 `studioTypes.ts` 的 `STUDIO_TEMPLATES` 严格对齐 16 套模板 ID 与核心指标（6 套旧版 + 10 套新版）。
- **完整工程级实例化**：每套模板不再只是占位空壳，而是内置完整分镜序列（`StudioShot` 含 `prompt`, `audioPrompt`, `speaker`, `dialogue`, `cutToNext` 连戏线索）、匹配字幕轨（`StudioSubtitleCue`）、自动布局 DAG（`StudioCanvasGraph`）以及针对 3D 预演类模板（`tpl_stage3d_blocking_16x9`、`tpl_period_romance_9x16`、`tpl_scifi_noir_16x9`）预置的 `project.extra_fields["stage3d"]` 场景配置。

### 3. 用户自定义模板持久化与实例化隔离

- **存储路径与格式**：用户通过「保存当前工程为模板」保存至 `<workspaceDir>/templates/<slug>.dstudio-template.json`（`<slug>` 由模板名清洗安全字符生成并防路径穿越），文件结构包含 `{ "meta": StudioTemplateInfo, "projectSnapshot": StudioProject }`。
- **纯净度剥离与 UUID 重映射**：
  1. `save_current` 保存时将 `meta.builtin` 设为 `false`，自动统计当前 `shots.length`、`aspectRatio` 与 `workflowHighlights`；
  2. `instantiate` 实例化自定义模板时执行深拷贝，为新工程、所有 `assets`、`shots`、`takes`、`subtitles` 与 `canvas.nodes/edges` 重新分配唯一 ID（或刷新 `studio_model` 内部图 ID 映射），并保留已绑定相对路径或按新工程目录安全解析，避免多开工程间状态互相污染。

### 4. `manage_templates` MCP 契约（7 动作）

- `list`：合并返回 16 套内置模板 + `<workspaceDir>/templates/` 下全部用户自定义模板；
- `get`：返回指定 `templateId` 的完整 `meta` 与分镜/工作流摘要；
- `save_current`：将当前工程保存为自定义模板 JSON；
- `instantiate`：基于内置或自定义模板创建新工程，支持自定义 `projectName`；
- `delete`：仅允许删除用户自定义模板（内置模板返回明确保护错误）；
- `export_json` / `import_json`：实现模板 JSON 字符串的便携导入与导出。

---

## 三、纯软件 Canvas2D 3D 导演台引擎设计（`stage3dEngine.ts` + `manage_stage3d`）

### 1. 为什么放弃 Three.js 采用纯软件 Canvas2D 软光栅

OpenTV 使用 `three` + `WebGLRenderer`，在无 GPU 或禁用硬件加速的 Headless Electron CDP 自动化测试环境中极易出现 WebGL 上下文创建失败、黑屏或驱动差异。DirectStudio 设计零外部 npm 依赖的 `stage3dEngine.ts`，全部数学投影与多边形着色均在标准 HTML5 `CanvasRenderingContext2D` 中执行：
- **确定性像素渲染**：100% 跨平台、无 WebGL 上下文丢失风险、headless CDP 截帧与像素断言零抖动；
- **轻量化低延迟**：双画布架构（主视口 `stage3d-viewport-canvas` + 右上角实时主摄影机取景器 `stage3d-viewfinder-canvas`）共享同一份 `Stage3DSceneState` 在每帧内同步重绘，单帧渲染耗时 `< 5 ms`。

### 2. 3D 数学管线与渲染原语（`stage3dEngine.ts`）

```text
世界坐标 (x, y, z)
   │  模型变换（位置平移 + Yaw 朝向旋转 + 缩放）
   ▼
相机视图矩阵 ViewMatrix(eye, target, up)
   │  透视投影（基于 35mm 传感器高度 24mm：fov = 2 * atan(24 / (2 * focalLengthMm))）
   ▼
近裁剪面裁剪 + 屏幕映射 (sx, sy, depth)
   │  按多边形中心视线深度 Z 从远到近 Painter 排序 + 背面剔除
   ▼
Lambert 漫反射 + 环境光着色（5 套灯光预设）→ Canvas2D path fill & stroke
```

- **5 套灯光预设**：晴空日光 `5600K`、赛博霓虹（青/品红双色边光）、金色夕阳、舞台 `5000K` 追光、棚拍双柔光；
- **6 套内置 3D 预设场景白盒**（前后端 ID 严格统一）：`cyber_alley`（赛博雨夜街巷）、`orbital_station`（近地轨道空间站）、`tang_courtyard`（唐风庭院回廊）、`studio_portrait`（棚拍人像片场）、`rooftop_noir`（天台黑色悬疑）、`kpop_runway`（舞台 T 台追光）；
- **可动白盒元素**：
  1. **人形白盒演员 (`Stage3DActor`)**：包含头部、躯干、四肢多边形分段、脚底朝向箭头与主色识别标签，支持 `standing/dialogue/running/sword_draw/sitting` 姿态预设、位置坐标与水平 `yaw` 旋转；
  2. **场景道具 (`Stage3DProp`)**：桌案、门框、路灯、柱廊等几何体组合；
  3. **多虚拟摄像机 (`Stage3DCamera`)**：三维相机壳体 + 依焦段 (`24/35/50/85mm`) 与画幅 (`16:9 / 9:16 / 21:9`) 实时计算的视锥体线框。

### 3. 提示词编译与 `capture_to_shot` 资产闭环

1. **结构化英语 H3 首帧空间提示词编译器**：读取当前活动机位的焦段、机位高度（仰拍/俯拍/平视）、景别（全景/中近景/特写）、光照色温、演员相对左右站位与朝向，确定性拼装无负向词、符合 H3 规范的英语首帧空间描述。
2. **双阶段安全截帧闭环**：
   - 前端将 `stage3d-viewfinder-canvas.toDataURL('image/png')` 通过 Electron IPC `window.directStudio.saveDataUrlImage(dataUrl, suggestedName)` 安全写入 `<workspaceDir>/stage3d_captures/<name>.png`；
   - 随后调用 MCP 工具 `manage_stage3d({ action: 'capture_to_shot', capturedImagePath, shotId, createNewShot, compiledPrompt })`，由 C++ 后端执行 `import_asset(kind='scene')`、将资产绑定至目标/新建分镜的首帧与参考槽、回写提示词并刷新 `canvas` DAG 与 `extra_fields["stage3d"]`。

---

## 四、创作画布升级设计（`CanvasStudioView.tsx`）

在保留 DirectStudio 原生 `view-canvas-studio` 全部已有 `data-testid`（`canvas-revision-badge`、`btn-canvas-autolayout`、`btn-canvas-auto-subtitles`、`btn-canvas-export-subtitled`、`canvas-node-*`）及右侧配音/口型/字幕控制台的前提下，吸纳 OpenTV 画布高效交互：

1. **快速添加节点工具栏 (`btn-canvas-add-node`)**：支持一键在当前视口中心或偏移位置生成 `script / character / prop / scene / shot / voice / subtitle / export` 节点，调用 `mutate_canvas_graph({ addNodes })`。
2. **交互式端口连线与边管理**：每个节点左右边缘提供输入/输出端口热区；点击源端口进入待连接状态并绘制实时预览线，点击目标节点即按语义推断或显式选择 `flow / ref / first_frame / last_frame / audio / subtitle` 调用 `mutate_canvas_graph({ addEdges })`；支持点击选中边并一键删除。
3. **节点内嵌缩略图**：从 `project.assets` 与 `project.shots` 中按 `refId` 检索 `filePath` 或最新 Take 路径，通过 `buildMediaUrl` 在节点卡片内轻量渲染缩略图（不额外加载全尺寸视频流）。
4. **右下角实时小地图 (`canvas-minimap`) 与视口适配 (`btn-canvas-fit`)**：在画布右下角渲染微缩框图（标示全部节点色块与当前可视区矩形框），支持点击小地图跳转视野；`btn-canvas-fit` 一键计算所有节点包围盒并自动缩放居中。
5. **画布沉淀模板 (`btn-canvas-save-template`)**：工具栏一键调用 `manage_templates(action='save_current')` 将当前整条编排链路固化为可复用自定义模板。

---

## 五、离线短剧拉片改编引擎设计（`adapt_short_drama` + `DramaAdaptView.tsx`）

借鉴 OpenTV `AdaptStudio` 三步状态机与 `creative-sop.ts` 的因果链方法论，DirectStudio 构建完全离线的确定性 4 步改编引擎（零外部 LLM 依赖也可稳定执行闭环，兼容未来接入 BYOA 智能体二次润色）：

1. **Step 1 · 样本与输入拆解 (`list_samples` / `analyze`)**：
   - 内置 4 套经典短剧拆解样本（都市悬疑反转、古风替嫁打脸、科幻封闭危机、萌宠治愈日常），支持直接填入剧情/小说文本，或通过 `window.directStudio.pickFile` 选择本地参考视频（C++ 侧调用 `ffprobe` 提取时长/分辨率/帧率/音轨特征）；
   - 输出结构化 `AdaptAnalysisResult`：核心梗概、4 维爆款节奏公式、戏剧因果链节点、人物清单与 3 套差异化改编方向（含题材标签、主角转换、保留因果结构与视觉风格建议）。
2. **Step 2 · 改编方向决策与剧本草拟 (`draft_script`)**：
   - 用户单选 3 套改编方向之一，或输入 `customDirection` 进行魔改/覆盖，设定目标画幅（`9:16`/`16:9`）、目标风格与分镜数；
   - 生成可编辑的 `AdaptDraftScript`（含适配标题、角色表、场景表与逐镜分镜表：`index`, `title`, `camera`, `mode: i2va/fl2va/ref2va`, `prompt`, `dialogue`, `speaker`, `cutToNext` 连戏线索）。
3. **Step 3 · 逐镜精修编辑**：
   - 前端提供结构化分镜编辑表格，支持修改单镜画面提示词、台词、连戏标注，以及增删镜头与调整模式。
4. **Step 4 · 一键构建完整工程 (`build_project`)**：
   - 调用 `adapt_short_drama(action='build_project')`，在 C++20 引擎侧一次性原子创建 `StudioProject`，写入全部 `StudioShot`（含 `cutToNext`）、对应 `StudioSubtitleCue` 字幕轨，并自动生成排版完备的 `StudioCanvasGraph`（包含剧本、角色卡、场景卡、分镜、配音、字幕与导出节点）。

---

## 六、创作首页、素材中心与导出分享中心设计

### 1. 创作首页与最近工程记录（`HomeStudioView.tsx` + `TemplateDetailModal.tsx` + `list_recent_projects`）

- 后端在 `<workspaceDir>/recent_projects.json` 维护最近使用工程列表（`new_studio_project`、`open_studio_project`、`save_studio_project`、`export_rough_cut` 时自动原子更新，保留最近 20 条含 `projectPath`, `name`, `shotCount`, `aspectRatio`, `updatedAt`, `lastOutputPath`）。
- 首页 `HomeStudioView` 聚合 4 张快捷入口、最近工程条与自研模板精选墙（支持 8 个分类筛选、画幅筛选、关键词搜索与 CSS 电影渐变海报卡片）；点击模板进入 `TemplateDetailModal` 查看节点路径、预计渲染提示与参考梗概，支持命名并一键 Remix 或导出 JSON/删除自定义模板。

### 2. 项目素材中心（`AssetsHubView.tsx`）

- 以全宽独立工作台形式呈现工程内全量 `character / prop / scene / refmod / audio` 资产（含 3D 导演台截帧），支持网格与表格双视图切换及实时关键词筛选。
- 右侧常驻详情检验面板：大图/视频/音频预览、分辨率与时长标签、**Inline Kitty 终端高清帧检视**、`bake_refmod` 烘焙概念包、以及一键绑定至当前选中镜头的「首帧 (`first_frame`) / 尾帧 (`last_frame`) / 参考槽 (`ref`) / 动作参考 (`motion`)」快捷操作。

### 3. 导出与分享中心（`ExportShareView.tsx` + `export_share_manifest`）

- **平台交付预设**：提供 4 套行业交付配置（`ReelShort / 红果 9:16 竖屏母带`、`B站 / YouTube 16:9 48kHz 母带`、`抖音 / TikTok 烧录字幕成片`、`DirectCut 精剪工程交接`）。
- **三大功能分区**：
  1. **成片渲染与工程交接**：控制硬字幕烧录/软字幕封装/`-14 LUFS` 响度均衡，一键触发粗剪成片导出（`export_rough_cut`）与无损写入 DirectCut `.room` 工程（`export_to_directcut`）；
  2. **便携归档与复盘分享**：一键导出 `.dstudio.zip` 便携归档包、调用 `list_recent_projects(export_share_manifest)` 在输出目录生成标准 `Markdown + JSON` 制片复盘与分镜分享清单（并在页面内即时预览），以及将当前作品沉淀为自定义模板；
  3. **交付自检摘要**：实时汇总已出片镜头占比、成片总时长、音轨/字幕覆盖率、合规提示词审计（`audit_project_pipeline`）及粗剪成片内嵌预览播放。

---

## 七、MCP 工具扩展（`44 -> 48`）与安全质量门禁

1. **4 个新增 MCP 工具与既有体系对齐**：
   - `manage_templates`（模板目录与自定义持久化）
   - `manage_stage3d`（3D 导演台状态、6 套场景预设与截帧自动建镜绑卡）
   - `adapt_short_drama`（离线短剧拉片拆解与一键成工程）
   - `list_recent_projects`（最近工程历史与分享清单生成）
   - 同步更新 `studio_addon.cpp`、`studioBridge.ts`、`native/studio_cli/src/main.cpp`、`scripts/check-mcp.mjs` 与 `scripts/studio-mcp-e2e-selftest.mjs` 的工具注册与 `48/48` 覆盖断言。
2. **全量构建与自动化测试门禁**：
   - C++ 与 Native 门禁：`pnpm build:native && pnpm build:addon && pnpm selftest`
   - 类型与前端构建：`pnpm typecheck && pnpm build`
   - 单元测试与 MCP 端到端：`pnpm test:unit && pnpm mcp:check && pnpm test:mcp`
   - UI 点击与视觉截图验收：`pnpm test:ui --save-screenshots outputs/ui_verify_opentv`
   - 合规静态扫描：确认新增/变更源码均含版权头，且全仓零出现敏感云端生图服务字样与 `--spectral` 禁用参数。
