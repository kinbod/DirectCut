# OpenTV 深度分析与六大工作台规格

> **文档状态**：已定稿（对标基线源码：`nexu-io/opentv`）  
> **适用范围**：`DirectStudio` 六大新工作台（创作首页、创作画布升级、3D 导演台、项目素材中心、短剧改编、导出与分享中心）、自有模板引擎及 `44 -> 48` 工具 MCP 契约。  
> **版权与开源声明**：**DirectStudio** 由 **方知微 (Fang Zhiwei) / `@superfang119`** 原创研发，采用 **`GPL-3.0-or-later OR Commercial`** 双许可。

---

## 一、OpenTV 参考架构总览与差异化转化战略

OpenTV（`nexu-io/opentv`）是一套面向 AI 视频生成的桌面/Web 工作台产品，其前端基于 React + ReactFlow + Three.js，后端基于 Node.js/TypeScript，结合远程 Prism CMS 与 R2 CDN 分发模板。DirectStudio 在架构底座上与 OpenTV 存在本质差异，因此采取**「吸收交互精髓与工作流闭环、去除云端托管与重型外部依赖、深度耦合 C++20 裸金属与 DirectCut 生态」**的转化策略：

| 维度 | OpenTV 实现机制 | DirectStudio 转化与升级策略 |
| :--- | :--- | :--- |
| **底层渲染与核心引擎** | Node.js 后端代理多家云端生图/生视频 API | **C++20 制片引擎 + Tela 本地隔离调度**（96GB 常驻防驱逐 / 8–24GB 流式卸载 + 48 工具 MCP + DirectCut `.room` 无损协同） |
| **模板来源与分发** | `PrismTemplateCatalog` 拉取远程 `manifest.json`/`main.json` + R2 `.zip` SHA-256 校验，离线回退 `templates/workflows/` | **100% 本地自研模板引擎**：C++20 `studio_templates` 与 TS `STUDIO_TEMPLATES` 同源对齐 **16 套原创精品模板** + `<workspaceDir>/templates/*.dstudio-template.json` 自定义模板持久化，渐变海报与角标纯 CSS 渲染，零外网依赖 |
| **3D 导演台** | 依赖 `three`（WebGLRenderer + OrbitControls + TransformControls + GLTFLoader） | **零外部依赖纯软件 Canvas2D 软光栅 (`stage3dEngine.ts`)**：确定性 3D 透视矩阵投影 + Painter 深度排序 + 5 档灯光着色，确保在无 GPU 加速的 headless CDP 环境与 96GB 工作站上均 100% 稳定像素渲染 |
| **创作画布** | ReactFlow 节点图（`text`/`script`/`image`/`video`/`director`/`editor`/`audio`/`stage3d`）+ 浮动 `NodeParamDock` | 保留 DirectStudio 原生轻量化 DAG（`character`/`prop`/`scene`/`shot`/`voice`/`subtitle`/`export`），叠加**快速添加节点栏、端口连线交互、节点缩略图、右下角小地图、Fit 适配与画布保存模板** |
| **短剧改编** | `AdaptStudio` 3 步流程 + 云端多模态 LLM 拉片/编剧 API | **4 步确定性本地拉片改编引擎 (`adapt_short_drama`)**：内置 4 套短剧样本 + 文本/FFprobe 视频特征拆解因果链与 3 套改编方向，逐镜可编辑并一键产出完整 `StudioProject` + `subtitles` + `canvas` |
| **导出与分享** | `ExportModal`（空间序拼接 MP4 + `.opendesign-tv.zip` 完整/轻量分享包） | **独立导出与分享中心 (`ExportShareView`)**：平台交付预设、`-14 LUFS` 响度与字幕导出、`.dstudio.zip` 归档、DirectCut `.room` 无损交接、合规审计及分享清单（`Markdown + JSON`）生成 |

---

## 二、OpenTV 六大模块与模板系统源码级深度解构

### 1. 创作首页与模板墙（`HomeView.tsx` / `FeaturedTemplateWall.tsx` / `TemplateDetailModal.tsx` / `RecentProjects.tsx`）

1. **顶部开工入口与最近工程横轨（`HomeView.tsx`, `RecentProjects.tsx`）**：
   - `HomeView` 顶部提供「新建画布 (`new-canvas-card`)」与支持文件/ZIP 拖拽落盘的「导入文件 (`import-files-card`)」快速入口。
   - `RecentProjects` 按 `updatedAt` 降序截取最近 **8 个**工程渲染为水平滚动轨道（`otv-recent-track`），通过 `ResizeObserver` 动态计算左右溢出的渐变遮罩（`data-fade-right`）与左右步进箭头按钮。
2. **模板墙双模路由与去重排序（`FeaturedTemplateWall.tsx`）**：
   - 模板被抽象为 **`canvas`（含完整节点图）** 与 **`agent-remix`（无节点图或仅参考骨架，写入提示词引导 AI 复刻）** 两种模式（`resolveTemplateMode`）。
   - 首页默认展示上限 `HOME_VISIBLE_LIMIT = 18`，提供分类标签（`recommended`、`short-drama`、`comic-drama`、`pet-ip`、`game-ad`、`commercial`、`mv`、`workflow`）及模式筛选（全部 / 含画布 / AI 复刻），并避免相邻卡片标题或封面连续重复。
3. **详情弹窗与舞台适配（`TemplateDetailModal.tsx`）**：
   - **左舞台自适应**：根据媒体宽高比自动切换竖屏模式（`data-portrait="true"`）与窄画幅毛玻璃背景（`otv-tpl-media-blur`），视频播放器支持键盘快捷键（`Space/K` 播放暂停、`←/→` 快进退 5s、`M` 静音、`F` 全屏）及倍速/画中画。
   - **右固定 Inspector**：依次呈现模式/分类/画幅徽章、4 项核心指标（节点数、预估成本、参考时长/集数）、可折叠模型芯片（默认最多显示 4 个，其余折为 `+N`）、主按钮「一键做同款 (`use-preview-template`)」与复制提示词/分享深链按钮。
   - **底部双 Tab**：Tab 1 展示工作流节点网格（含节点类型徽章与模型名）或 4 拍镜头骨架（`Shot Beats`，含类别默认钩子兜底）；Tab 2 展示完整参考提示词与一键复制；底部附带 4 个同类推荐卡片。

### 2. 创作画布与参数坞（`CanvasWorkspace.tsx` / `NodeParamDock.tsx` / `TemplateQuickEdit.tsx`）

1. **画布核心交互（`CanvasWorkspace.tsx`）**：
   - 支持 **8 类节点**（`text`, `script`, `image`, `video`, `director`, `editor`, `audio`, `stage3d`）与带通道语义的边（`SemanticEdge` + `PortChannel`）。
   - **高效创编手势**：空白画布双击唤起带搜索框的 `QuickSpawnPicker`（支持输入搜索回车生成节点，底部附「上传本地文件」与「从生成历史选择」）；从端口拖拽到空白处触发 `QuickConnectMenu`，自动按源/目标端口通道推断下游节点并连线。
   - **导航与多选**：右下角集成可点击居中和拖拽平移的 `MiniMap`；多选（`selectedNodeIds.length > 1`）时顶部弹出 `MultiSelectBar`（对齐、批量运行、复制、删除）；支持全画布拖拽文件导入落盘为节点。
2. **悬浮参数坞与快速修改条（`NodeParamDock.tsx`, `TemplateQuickEdit.tsx`）**：
   - 选中单节点时根据节点在视口中的位置与估算高度（`estimateDockHeight`）动态选择在节点上方或下方渲染 `NodeParamDock`，避免遮挡节点与连线；`stage3d` 节点拥有专属参数坞（上传 GLB、循环切换灯光、添加参考人偶、展开 AI 3D 提示词）。
   - `TemplateQuickEdit` 在画布顶部提供轻量胶囊条，按「修改故事 (`script`) / 角色与画面 (`image`) / 调整运镜 (`video`)」三类聚合目标节点，一键选中并聚焦画布视野（`focusCanvasNode`）。

### 3. 3D 导演台（`Director3DWorkbench.tsx` / `Director3DViewport.tsx` / `mannequin.ts` / `sceneBuilder.ts`）

1. **三栏专业片场布局（`Director3DWorkbench.tsx`）**：
   - **顶栏**：返回/撤销重做（保留 25 步局部 `Stage3DState` 历史栈）、视口模式切换（「导演视角 `director`」vs「机位视角 `camera`」）、右端三大画布输出动作（「批量同步全部机位」、「录制 A→B 运镜」、「截取当前视角 → 画布」）。
   - **左窄图标轨 + 可折叠面板**：6 个页签覆盖场景预设、角色列表（上限 `STAGE_ACTOR_LIMIT`）、机位列表、白盒道具目录（10 种：`box/cylinder/sphere/wall/floor/desk/chair/pillar/stairs/arch`）、灯光配置（`studio`/`cyber`/`golden` + 主光角度与环境光强度）及快照画廊（最多保留 24 张）。
   - **中央视口 + 底部悬浮工具条**：支持 `W/E/R`（移动/旋转/缩放）热键切换、地面网格开关、九宫格三分线开关，以及自然语言片场搭建栏（`buildSceneFromPrompt`，通过中英文关键词正则确定性解析赛博/古风/科幻/室内场景、1–3 人站位阵型与 4 台默认机位）。
   - **右属性与姿势面板**：支持角色 XYZ 位置、Yaw 朝向、等比缩放、标识颜色及 8 种姿态预设（`idle/dialogue/walk/run/sit/action/crouch/point`）与 9 个关节角度（`headYaw/headPitch/torsoLean/leftArmRaise/rightArmRaise/leftElbow/rightElbow/leftLegSwing/rightLegSwing`）细调。
2. **摄影机光学模型与骨骼人偶（`sceneBuilder.ts`, `mannequin.ts`）**：
   - 以 35mm 全画幅传感器高度 `SENSOR_HEIGHT_MM = 24` 严格换算焦段与垂直视场角（`focalLengthToFov` / `fovToFocalLength`），内置 `16/24/35/50/85/135mm` 六档镜头预设与 `16:9 / 9:16 / 1:1 / 2.39:1` 画幅门框裁切。
   - `mannequin.ts` 构建了以局部 `+X` 为正前方的可动人偶层级骨架，脚底地面附带选区光环与朝向箭头，头部附带面罩与鼻脊棱线以直观辨识朝向。

### 4. 项目素材中心（`AssetsView.tsx`）

- 跨项目聚合所有已生成图片、视频、音频与脚本/3D 模型，按类型 `all / image / video / audio / script` 分 Tab 统计计数与过滤，支持名称/工程名/提示词关键词搜索与每页 24 条分页。
- **中间产物净化**：明确过滤 `orig-shot-*`、`remake-image-*`、`role-*` 等中间过程文件与 `README`，避免用户被临时切片干扰。
- **媒体预览自适应**：图片/视频点击弹窗大图/播放；音频卡片直接内嵌柱状波纹与 `<audio controls preload="none">`；右下角提供「打开项目」直达对应工程画布。

### 5. 导出与分享（`ExportModal.tsx` / `exportPlan.ts`）

- **拓扑定序与画幅推断（`exportPlan.ts`）**：按画布空间位置 `(y, x)`（行容差 `20px`）自动串联所有有效视频节点输出，无视频时自动降级为静态图片（每张默认 3 秒）幻灯片；统计缺少素材的跳过节点数 `missing` 与音频轨数 `audioCount`；并按输出媒体像素尺寸自动推断默认导出画幅。
- **双页签分离导出与归档（`ExportModal.tsx`）**：
  - 「成片导出」支持导出到本地 `.mp4` 或回写至画布指定 `editor` 节点，展示源片段逐镜轮播预览、画幅/分辨率表（如 `9:16 -> 1080×1920`、`16:9 -> 1280×720`）与状态告警；
  - 「分享项目包」支持打包全工程为 `.opendesign-tv.zip`，提供「完整项目包（含全部历史版本）」与「轻量分享包（仅画布引用素材）」两种模式及对话记录脱敏开关，打包时自动剥离本机绝对路径。

### 6. 短剧拉片与改编（`RemakePage.tsx` / `AdaptStudio.tsx` / `server/remake/adapt.ts` / `creative-sop.ts`）

- **三步渐进解锁工作流（`AdaptStudio.tsx`）**：`Step 1 拆解与方向 → Step 2 选角与分镜 → Step 3 投产`。
  - **Step 1**：支持文本/样片/本地视频/URL 四种输入；拆解输出含 `logline`、4 维爆款公式（`openingHook`, `coreConflict`, `turningPoint`, `pacingNote`）、`characters`、`relationships` 关系图、`beats` 节奏节拍与 3 套互斥题材 `suggestions`；支持「换一批建议」或勾选「自己写改编方向」并点击题材标签芯片拼接要求。
  - **Step 2**：可逐一编辑改编片名、角色人设与提示词、场景与各分镜的标题/景别/时长/台词/说话人/首帧与运镜提示词，支持 `handoff` 及 `cutToNext` 动作/反应连戏结构。
  - **Step 3**：自动生成含策划书、分镜剧本、角色定妆、场景设定、各镜首帧/视频节点及合成 `editor` 节点的完整工作流并持久化 `snapshot.json`。

### 7. 模板系统（`server/projects/templates.ts` / `prism-templates.ts` / `templates/workflows/*`）

- **三层合并与优先级**：用户自定义（`~/.opentv/templates.json`） > 远程 Prism CMS 发布版（带本地 `publication.json` 快照与 5 分钟退避缓存） > 本地仓库目录（`templates/workflows/<slug>/template.json`）与内置兜底数组 `BUILTIN_WORKFLOW_TEMPLATES`（4 套：`tpl-short-drama-9x16`, `tpl-comic-changan-16x9`, `tpl-digital-human-lipsync`, `tpl-ab-compare-h3-happywan`）。
- **安全深拷贝与防重叠排版**：实例化时 `cloneAndRemapTemplateGraph` 重新生成全部节点与边 UUID、重置运行状态与错误缓存，并调用 `ensureNonOverlappingLayout` 保证画布不重叠；`saveTemplate` 会剥离节点运行态与 `stale` 标记确保模板纯净。

---

## 三、DirectStudio 六大工作台与自有模板产品规格

结合 DirectStudio 的本地 C++20 引擎、Tela 渲染队列、`44 -> 48` 工具 MCP 与 DirectCut `.room` 互通优势，定义六大工作台规格如下：

### 1. 工作台导航架构（`WorkspaceMode` 扩展）

顶栏单行紧凑导航切换条覆盖 9 个工作模式（默认打开已有分镜工程保持进入 `video`，支持随时切换）：
- `home`（🏠 首页） · `canvas`（🕸 画布） · `director3d`（🎥 3D导演） · `adapt`（📖 短剧改编） · `assets`（🗂 素材） · `video`（🎬 制片） · `image`（🎨 绘图） · `upscale`（🔍 超分） · `export`（🚀 导出）

### 2. 六大工作台核心规格与验收锚点

| 工作台 | 主容器 `data-testid` | 核心输入与交互能力 | 关键输出与后端契约 |
| :--- | :--- | :--- | :--- |
| **创作首页** | `view-home-studio` | 4 张快速开工卡（空白工程 `btn-home-blank`、3D 导演台 `btn-home-goto-3d`、短剧改编 `btn-home-goto-adapt`、打开工程 `btn-home-open-project`）；最近工程条；16 套+自定义模板精选墙（分类/画幅/关键词搜索 `home-template-search` + 详情模态 `modal-template-detail` + Remix `btn-template-remix` + 保存当前工程为模板 `btn-save-custom-template`） | 调用 `list_recent_projects(list)` 与 `manage_templates(list/get/instantiate/save_current/delete/export_json/import_json)` |
| **创作画布（升级）** | `view-canvas-studio` | 保留既有 revision 徽章、自动排版、自动字幕、带字幕导出与音频口型控制；新增快速添加节点工具栏 (`btn-canvas-add-node`)、端口连线与边删除、节点内嵌缩略图、右下角小地图 (`canvas-minimap`)、视口适配 (`btn-canvas-fit`) 及保存画布为模板 (`btn-canvas-save-template`) | 调用 `mutate_canvas_graph` 与 `manage_templates(save_current)` |
| **3D 导演台** | `view-director-3d` | **零 WebGL 纯软件 Canvas2D 软光栅**：主视口 (`stage3d-viewport-canvas`) 支持左键 Orbit 旋转、滚轮缩放与拖拽对象；右上小窗实时取景器 (`stage3d-viewfinder-canvas`) 按焦段 `24/35/50/85mm` + 画幅裁切并叠加三分线/安全框；6 套预设场景 (`stage3d-preset-select`)；5 套灯光预设；人形白盒 (`btn-stage3d-add-actor`) 5+ 姿态与朝向；虚拟摄像机 (`btn-stage3d-add-camera`)；一键景别/机位与结构化英语 H3 空间提示词编译；截帧落盘并导入绑定分镜 (`btn-stage3d-capture-shot`) | Electron IPC `saveDataUrlImage` 落盘至 `<workspaceDir>/stage3d_captures/`；调用 `manage_stage3d(get/update/load_preset/capture_to_shot)` 写入 `project.extra_fields["stage3d"]` |
| **项目素材中心** | `view-assets-hub` | 覆盖全部 `character/prop/scene/refmod/audio` 资产（含 3D 截帧）；类型 Tab 筛选、关键词搜索 (`assets-hub-search`)、网格 (`btn-assets-view-grid`) 与表格 (`btn-assets-view-list`) 切换、导入本地素材 (`btn-assets-import`)；右侧常驻详情面板（媒体预览、尺寸与标签、Kitty 终端高清检视、烘焙 RefMod、一键绑定至当前镜头首帧/尾帧/参考槽/动作源、删除） | 复用既有 `list_assets` / `import_asset` / `bake_refmod` / `bind_shot_refs` / `inspect_asset_frame` / `delete_asset` |
| **短剧改编** | `view-drama-adapt` | 4 步离线确定性拉片改编：Step 1 4 套内置样本 (`btn-adapt-sample-*`) + 剧情文本 (`adapt-story-input`) + 本地视频 FFprobe 选择 + 风格画幅选择 + 拆解因果链 (`btn-adapt-analyze`)；Step 2 因果链/角色卡片 + 3 个改编方向单选 + 自定义方向 + 生成分镜剧本 (`btn-adapt-draft`)；Step 3 逐镜编辑标题/景别/模式/提示词/台词/连戏并支持增删镜；Step 4 一键生成工程 (`btn-adapt-build-project`) | 调用 `adapt_short_drama(list_samples/analyze/draft_script/build_project)`，直接落地 `StudioProject` + `subtitles` + `canvas` |
| **导出与分享中心** | `view-export-share` | 平台交付预设 (`export-platform-preset`：ReelShort/红果 9:16、B站/YouTube 16:9 48kHz、抖音/TikTok 烧录字幕、DirectCut 精剪工程)；分区 1 成片参数（硬/软字幕、`-14 LUFS`）+ 导出粗剪 (`btn-export-roughcut`) + 送入 DirectCut `.room` (`btn-export-directcut`)；分区 2 导出 `.dstudio.zip` (`btn-export-bundle-panel`) + 导出分享清单 (`btn-export-share-manifest`) + 沉淀为自定义模板 (`btn-export-save-template`)；分区 3 交付自检摘要（出片占比、时长、音轨/字幕覆盖率、提示词合规审计、成片预览） | 调用 `export_rough_cut` / `export_to_directcut` / `list_recent_projects(export_share_manifest)` / `manage_templates(save_current)` / `audit_project_pipeline` |

### 3. 16 套自有原创精品模板矩阵规格

在保留既有 6 套基础模板 ID 完全向后兼容的基础上，扩充至 **16 套**覆盖全题材的自研模板（每套均包含完整分镜、连戏字段 `cutToNext`、对白字幕或 `extra_fields.stage3d` 预置）：

1. **既有 6 套（完全向后兼容）**：`tpl_short_drama_9x16`（9:16 都市悬疑竖屏短剧）、`tpl_comic_16x9`（16:9 国风动画漫剧）、`tpl_mv_stage`（16:9 音乐舞台 MV 快切）、`tpl_product_tvc`（9:16 商业产品广告）、`tpl_motion2va_dance`（9:16 动作参考驱动）、`tpl_ab_compare`（16:9 双规格对比评测）。
2. **新增 10 套原创精品模板**：
   - `tpl_period_romance_9x16`（9:16 古风甜虐宫廷短剧：含连戏与双人正反打对白）
   - `tpl_scifi_noir_16x9`（16:9 科幻黑色电影先导片：含 `stage3d` 轨道站预置与宽银幕构图）
   - `tpl_folklore_ink_16x9`（16:9 水墨志怪志异漫剧）
   - `tpl_kpop_multicam_16x9`（16:9 流行舞台多机位切镜 MV）
   - `tpl_pet_ip_comedy_9x16`（9:16 萌宠 IP 拟人化搞笑短剧）
   - `tpl_action_camera_tvc_16x9`（16:9 第一视角运动相机商业大片）
   - `tpl_talking_head_ugc_9x16`（9:16 真人口播与科普带货 UGC）
   - `tpl_viggle_character_swap_9x16`（9:16 动作替身角色替换工作流）
   - `tpl_stage3d_blocking_16x9`（16:9 3D 导演台空间调度预演模板：预置完整 `extra_fields.stage3d` 多机位与演员站位）
   - `tpl_multi_ep_trailer_9x16`（9:16 多集连载竖屏短剧预告片）

### 4. 安全、合规与脱敏红线

1. **云端生图服务脱敏红线**：全仓库源码、UI 文案、内置模板、测试及文档中严禁出现内部云端生图服务商业名称或画布 URL（若需引用云端参考图生图能力，统一表述为“云端参考图生图服务”或“前置参考图/精修首帧”）。
2. **渲染与 CLI 防护红线**：保留 `--spectral` 禁令、H3 `17k+5` 帧网格与 `32px` 尺寸对齐、H3 `CFG=1.0` 负向词静态门禁与 `SeedVR2 7B :color-fix=lab` 锁色护栏。
3. **开源版权声明**：所有新增与修改源码文件头部须统一标注 `方知微 (Fang Zhiwei) (@superfang119)` 与 `GPL-3.0-or-later OR Commercial`。
