# 10 · DirectCut Wave 4 帧精确磁性时间轴、多时间线、GPU 混合模式与 DirectWrite 排版架构设计

> **适用范围**：DirectCut 纯剪辑核心引擎与桌面端（`.room` / `.dcut` 双向无损兼容，MCP 工具面扩展至 **89/89**）

---

## 一、总体设计目标

Wave 4 分三大阶段补齐专业 NLE 剪辑体验与全球化图形排版能力：
1. **Phase 1（剪辑精确性与流动性）**：帧精确对齐（`frameQuantize`，兼容 integer & NTSC 帧率）、主轨 `V1` 磁性时间轴与上层叠层/字幕覆盖联动（`magneticTimeline` + `linkage`）、以及同轨连续片段与联动音频的无损合并（`merge_clips`）。
2. **Phase 2（多时间线与 GPU 图层合成）**：单项目多时间线管理（方案 A，`TimelineSequence` 双向激活镜像 + MCP `#89 manage_timelines`）、8 种 GPU 混合模式（`BlendMode`）与水平/垂直像素镜像翻转（`flip_h` / `flip_v`）。
3. **Phase 3（全球化图文排版与矢量精修）**：Windows 原生 DirectWrite + Direct2D 彩色 Emoji/复杂脚本及自动/显式 RTL BiDi 排版、圆角标题底板（`TextBackground`）、15 种多语言预设、以及 `ShapeRenderer` 8 种参数化形状外扩画布精修。

---

## 二、Phase 1：帧精确对齐、磁性时间轴与片段合并

### 2.1 `.room` / `.dcut` 稀疏序列化契约
为保持老工程与默认新建工程 JSON 零冗余，3 个控制开关均采用稀疏缺省策略：
- `frameQuantize`：默认 `true`（仅显式关闭 `false` 时写入 JSON）
- `magneticTimeline`：默认 `false`（仅显式开启 `true` 时写入 JSON）
- `linkage`：默认 `true`（仅显式关闭 `false` 时写入 JSON）

### 2.2 NTSC 与整数帧率精确对齐
- 在 C++ 核心（`EditorModel` / `Project`）与 TypeScript 前端（[project.ts](../../apps/desktop/src/renderer/src/types/project.ts)）同步实现 `effectiveFps` / `snapToFrame` / `snap_frame`：在 `frameQuantize` 启用时将添加、移动、裁剪与分割边界吸附至精确帧栅格，并经 `set_sequence`、`get_project` 与 `get_workspace_state` 实时暴露 `frame_quantize`、`magnetic_timeline`、`linkage`。
- 预览渲染与成片导出共用统一帧时间戳，实测 `WAVE4A.preview_export_frame_parity` 帧一致性 `worst_mae=3.347124/255`。

### 2.3 磁性主轨 `V1` 波纹与叠层/字幕联动
- 当 `magneticTimeline=true` 时，对主轨 `V1` 的删除/裁边编辑自动执行无隙波纹收拢（即便外部传 `ripple=false`）；
- 当 `linkage=true` 时，波纹删除会同步移除落在被删片段区间内的上层叠加片段（`V2+`）及字幕时间轴覆盖（`captions.overrides`），并将下游叠层与后续 `captions.overrides` 按精确时间增量同步左移或右移；关闭 `linkage` 后则仅移动主轨 `V1`，保留上层叠层与字幕覆盖原位。

### 2.4 同轨连续片段合并（`EditorModel::merge_clips` & MCP `#88 merge_clips`）
- **合并准入不变量**：要求至少 2 个同一未锁定轨道上的连续片段（同 `kind`、同 `asset_id`、同 `speed`、同倒放方向，且时间轴起止点与源素材时间轴首尾严密衔接）；存在时间轴间隙、源素材跳跃、跨轨或倍速不一致时统一拒绝且保持时间轴零修改。
- **联动音频与关键帧保留**：同步合并配对的连续联动音频切片（返回 `linked_audio_merged`），保留首尾淡入淡出（`fade_in` / `fade_out` / 曲线）并按合并后总时长重映射各片段关键帧坐标。
- **前端工具栏与菜单**：[TimelineToolbarAndHeaders.tsx](../../apps/desktop/src/renderer/src/components/TimelineToolbarAndHeaders.tsx) 新增 `toggle-frame-quantize`、`toggle-magnetic-timeline`、`toggle-linkage` 与 `btn-merge-clips`（以及右键菜单 Merge Clips）。

---

## 三、Phase 2：单项目多时间线（方案 A）、8 种 GPU 混合模式与翻转

### 3.1 `TimelineSequence` 双向激活镜像与 `#89 manage_timelines`
- **数据结构与稀疏策略**：`TimelineSequence` 封装独立序列元数据与轨道/片段/标记/出入点/字幕（`{ id, name, width, height, fps, hdr?, frameQuantize?, magneticTimeline?, linkage?, videoTracks, audioTracks, clips, markers?, inPoint?, outPoint?, captions? }`）。仅当 `timelines.length >= 2` 时才向 JSON 写入顶层 `timelines` 与 `activeTimelineId`（单序列完全零污染）；激活序列永远双向镜像到顶层 `videoTracks`/`audioTracks`/`clips` 等字段。
- **MCP `#89 manage_timelines`**：支持 `list`、`create`、`duplicate`、`switch`、`rename`、`delete`，切换或删除后立即隔离各时间线片段与序列参数，删回 1 条自动恢复单序列稀疏结构。
- **桌面端 UI**：[TimelineToolbarAndHeaders.tsx](../../apps/desktop/src/renderer/src/components/TimelineToolbarAndHeaders.tsx) 顶部新增 `TimelineTabsBar`（`timeline-tabs-bar`、`timeline-tab-<id>`、`btn-add-timeline`、`btn-duplicate-timeline`、`btn-duplicate-vertical-timeline`、`btn-delete-timeline-<id>`），支持行内双击重命名与单键快速复制 9:16 竖屏分支。

### 3.2 8 种 GPU 混合模式与 WGSL `flip_h`/`flip_v`
- **Uniform 零膨胀复用**：将 `LayerUniforms`（保持 192 bytes 对齐布局）原有 `_ds_pad` 复用为 `blend_mode : u32`，支持 8 种混合算子：`normal`（默认，不写入 `.room`）、`multiply`、`screen`、`add`、`lighten`、`darken`、`overlay`、`soft_light`。
- **遮挡剔除安全旁路**：在 `wgpu_compositor.cpp` 中，当图层 `blend_mode != Normal` 时自动禁用不透明遮挡剔除（opaque occlusion culling），确保上层全不透明片段仍正确与下层混合。
- **像素级镜像翻转**：在 `u.flags` 中以 `32u` 表示 `flip_h`、`64u` 表示 `flip_v`，同步在 WGSL（SDR/HDR16F）主采样与 `sample_layer_alpha_at` 中镜像 `src_uv`（确保遮罩与阴影同步翻转），`ClipTransform.is_identity()` 纳入 `!flip_h && !flip_v`。
- **检查器与 MCP 入口**：MCP 扩展 `set_transform`（`flip_h` / `flip_v` / `blend_mode`）与 `set_effects`（`blend_mode`）；桌面端 [InspectorPane.tsx](../../apps/desktop/src/renderer/src/components/InspectorPane.tsx) 与 [InspectorEffects.tsx](../../apps/desktop/src/renderer/src/components/InspectorEffects.tsx) 新增 `select-blend-mode`、`btn-flip-h`、`btn-flip-v`。

---

## 四、Phase 3：DirectWrite + Direct2D 排版、标题底板与形状精修

### 4.1 `.room` 文本扩展与 15 种多语言预设
- `TextStyle` 新增稀疏字段：`background`（`TextBackground { on, color, opacity, paddingX, paddingY, radius }`）、`preset`（`string`）、`writingDirection`（`"ltr" | "rtl"`，默认自动检测时不写入）。
- [text_renderer.cpp](../../native/media/src/text_renderer.cpp) 与 [project.ts](../../apps/desktop/src/renderer/src/types/project.ts) 共享 15 种精确多语言预设清单（`arabic`、`chinese`、`chinese_traditional`、`hindi`、`thai`、`japanese`、`korean`、`hebrew`、`persian`、`urdu`、`bengali`、`vietnamese`、`russian`、`ukrainian`、`greek`），可通过 `set_title_style(action="list_presets")` 或 `get_workspace_state` 查询，桌面端 [ResourceDockPane.tsx](../../apps/desktop/src/renderer/src/components/ResourceDockPane.tsx) 提供 15 张一键插入卡片（`dock-title-preset-<id>`）。

### 4.2 Windows DirectWrite + Direct2D 四层彩色排版管线
- 在 `native/media/CMakeLists.txt` 链接 `gdiplus d2d1 dwrite windowscodecs`，[text_renderer.cpp](../../native/media/src/text_renderer.cpp) 使用 `ID2D1Factory` + `IDWriteFactory2` + `IWICImagingFactory` 渲染 `32bppPBGRA` 位图并做无损反预乘转 RGBA8：
  - **自动 / 显式 RTL BiDi**：扫描阿拉伯语/希伯来语等 RTL Unicode 区间或显式 `writing_direction="rtl"` 时设置 `DWRITE_READING_DIRECTION_RIGHT_TO_LEFT`。
  - **四层绘制顺序**：圆角底板（`TextBackground` / 字幕 `pill_bg`）→ 柔和阴影 → 自定义 `IDWriteTextRenderer` 外描边（内部调用 `TranslateColorGlyphRun` 自动识别彩色 Emoji 并跳过黑白描边，防止 Emoji 轮廓发黑糊成一团）→ 正文与 `D2D1_DRAW_TEXT_OPTIONS_ENABLE_COLOR_FONT` 原生彩色 Emoji。
  - 既有 12 种专业文字动效保持兼容并叠加底层 `TextBackground`。

### 4.3 GPU 静态纹理缓存键完整性修复与形状精修
- **GPU 缓存键防碰撞根治**：`WAVE4C` 端到端实测发现 [media_exporter.cpp](../../native/media/src/media_exporter.cpp) 中 `compute_text_cache_key()` 未将 `ts.background`、`ts.preset` 与 `ts.writing_direction` 纳入 FNV-1a 哈希，导致在线开关标题底板时 `src_cache_key` 碰撞并命中 GPU 静态源纹理缓存旧帧。修复后已将该 3 组属性全部编入哈希，并通过 `WAVE4C` 双向缓存失效检验（`gpu_bg_diff=3910`、`bgDiff=true`）。
- **参数化矢量形状精修**：[shape_renderer.cpp](../../native/media/src/shape_renderer.cpp) 外扩画布边距并优化星形（`points` 3..16 & `inner_ratio`）、双色线性渐变角度 `gradient_angle`、轮廓 `stroke` 与 `shadow` 抗锯齿边缘，桌面端 [InspectorShape.tsx](../../apps/desktop/src/renderer/src/components/InspectorShape.tsx) 补齐全部可视化控件。
