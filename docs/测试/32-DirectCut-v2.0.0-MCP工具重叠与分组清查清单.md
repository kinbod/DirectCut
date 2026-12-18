# DirectCut v2.0.0 MCP 工具重叠与分组清查清单

> **作者**：方知微 (Fang Zhiwei) (@superfang119) · `GPL-3.0-or-later OR Commercial`
> **文档阶段**：DirectCut v2.0.0 合并 · 阶段 0.3 只读深度盘点（为阶段 2 MCP 统一与阶段 1.4/U3 数据打通提供权威施工依据）
> **核验日期**：2026-12-18
> **上位规划**：[09-DirectStudio并入DirectCut合并实施计划.md](../计划/09-DirectStudio并入DirectCut合并实施计划.md)、[11-DirectCut-v2.0.0-合并详细实施规划.md](../计划/11-DirectCut-v2.0.0-合并详细实施规划.md)（阶段 2 / 决策 A2）、[12-DirectCut-v2.0.0-Tela外挂配置方案.md](../计划/12-DirectCut-v2.0.0-Tela外挂配置方案.md)（第六节 `manage_engine`）
> **数据来源（只读实测）**：
> - DirectCut：`e:\codexproject\自动剪辑\schemas\mcp-tools.ssot.json` + `native\mcp\src\mcp_schemas.cpp`
> - DirectStudio：`E:\codexproject\DirectStudio\native\studio_mcp\src\studio_mcp_schemas.cpp` + 4 个 dispatcher 源文件（`studio_mcp_engine.cpp` / `studio_mcp_render_qa.cpp` / `studio_mcp_byoa_drama.cpp` / `studio_mcp_features.cpp`）

---

## 一、核心盘点结论与数字总览

| 指标 | 实测数值 | 说明 |
|---|---:|---|
| DirectCut 现有 MCP 工具数 | **97** | 100% 由 `schemas/mcp-tools.ssot.json` 自动生成（`mcp_generated_catalog.hpp`），现分 10 个 category；默认端口 `:47920`；Resources 为 **0** |
| DirectStudio 现有 MCP 工具数 | **51** | `studio_mcp_schemas.cpp` 声明与 4 个 dispatcher 分发（19+19+6+7）100% 一致；默认端口 `:47921`；Resources 为 **7** |
| 合并前原始工具合计 | **148** | `97 + 51`；其中存在 **1 处精确同名冲突**（`history`） |
| 识别出的重叠/高关联项总数 | **23** | **15 项实质重叠（合并去重）** + **8 项部分重叠/语义邻近（保留双实现并划清边界或迁移子功能）** |
| 合并去重净减少工具数 | **-15** | 1 项同名冲突就地统一（`history`） + 14 项 DirectStudio 旧工具降为 **A2 兼容别名**（v2.x 全周期保留并返回 `renamed` 提示，v3.0.0 移除） |
| 阶段 2 新增统一工具数 | **+2** | `studio_shots_to_timeline`（制片镜头直推时间线）、`manage_engine`（Tela 版本与模型库管理） |
| **合并后保留主实现工具总数** | **135** | `97 (DC 全部保留) + 36 (DS 独有保留) + 2 (新增) = 135`；另附 **14 个** A2 兼容别名可供 `tools/call` 调用 |
| 合并后 MCP Resources 数 | **7（+建议新增 2）** | 完整继承 DS 7 个 Resources（主 URI 升级 `directcut://`，兼容 `directstudio://` 旧 URI），建议新增 `directcut://tools/groups` 与 `directcut://skills/editor` |
| 统一服务端口 | **47920** | 停用 `:47921`，统一复用 `http://127.0.0.1:47920/mcp` 与 `directcut-cli --mcp` stdio |

---

## 二、双仓 MCP 工具与 Resources 原始基线全量清点

### 2.1 DirectCut 现有 97 个工具（SSOT 10 分类）

| 原 SSOT Category | 工具数 | 全部工具名（按 `mcp-tools.ssot.json` 顺序） |
|---|---:|---|
| `project` | 10 | `get_project`, `set_sequence`, `history`, `save_project`, `new_project`, `open_project`, `project_health_check`, `case_library`, `manage_versions`, `manage_timelines` |
| `media` | 12 | `list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies` |
| `timeline` | 26 | `add_clip`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `split_clip`, `delete_clips`, `add_track`, `set_marker`, `delete_markers`, `set_in_out`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `draft_session`, `batch_edit`, `copy_attributes`, `quick_timeline_ops`, `multicam_edit`, `merge_clips` |
| `titles_captions` | 8 | `get_transcript`, `add_title`, `set_captions`, `set_title_style`, `import_export_captions`, `transcribe_media`, `script_edit`, `transcript_edit` |
| `color` | 4 | `set_grade`, `list_looks`, `get_histogram`, `get_scopes` |
| `effects` | 15 | `set_transition`, `set_effects`, `set_transform`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `manage_masks`, `enhance_and_stabilize`, `interactive_matte`, `manage_fx_packages` |
| `audio` | 7 | `set_audio`, `measure_loudness`, `remove_silences`, `sound_library`, `separate_vocals`, `generate_speech`, `record_voiceover` |
| `ai` | 3 | `auto_edit`, `model_manager`, `magic_director` |
| `export` | 5 | `get_frame`, `export`, `export_status`, `verify_export_qa`, `view_contact_sheet` |
| `workspace` | 7 | `playback`, `set_ui_state`, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater` |
| **合计** | **97** | **Resources：0**（`mcp_schemas.cpp:102` 当前返回空数组） |

### 2.2 DirectStudio 现有 51 个工具（9 分区 / 4 个 Dispatcher 文件）

| 原分区（`studio_mcp_schemas.cpp`） | 工具数 | Dispatcher 源文件 | 全部工具名 |
|---|---:|---|---|
| 1. Project & Tela Runtime | 6 | `studio_mcp_engine.cpp` (4) + `studio_mcp_render_qa.cpp` (2) | `get_studio_state`, `new_studio_project`, `open_studio_project`, `save_studio_project`, `get_hardware_and_tela_status`, `manage_tela_workers` |
| 2. Three-Card Assets & RefMod | 7 | `studio_mcp_engine.cpp` (4) + `studio_mcp_render_qa.cpp` (3) | `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`, `inspect_asset_frame` |
| 3. Storyboard & Multi-Take | 8 | `studio_mcp_engine.cpp` (8) | `list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes` |
| 4. Tela Rendering & Upscaling Queue | 8 | `studio_mcp_render_qa.cpp` (8) | `render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt` |
| 5. Visual QA & DirectCut Interop | 6 | `studio_mcp_render_qa.cpp` (6) | `get_shot_contact_sheet`, `compare_takes`, `export_rough_cut`, `export_to_directcut`, `open_in_directcut`, `verify_media_qa` |
| 6. History, Atomic Batch & UI | 3 | `studio_mcp_engine.cpp` (3) | `history`, `batch_studio_ops`, `set_studio_ui` |
| 7. Native BYOA Canvas, Drama, Voiceover, Lip-Sync & Subtitles | 6 | `studio_mcp_byoa_drama.cpp` (6) | `get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `synthesize_voiceover`, `apply_lip_sync`, `manage_subtitles` |
| 8. Templates, Stage3D, Drama Adapt & Recent/Share | 4 | `studio_mcp_features.cpp` (4) | `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `list_recent_projects` |
| 9. Interactive Story, Sculta 3D & Localization | 3 | `studio_mcp_features.cpp` (3) | `manage_interactive_story`, `manage_sculta_3d`, `manage_localization` |
| **合计** | **51** | `engine(19)+render_qa(19)+byoa(6)+features(7)` | **100% 校验闭合，无未分发或未声明工具** |

### 2.3 DirectStudio 现有 7 个 MCP Resources 及合并迁移策略

| # | 原 URI（v2.x 保留只读兼容） | 合并后主 URI | MIME | 用途与升级建议 |
|---|---|---|---|---|
| 1 | `directstudio://skills/director` | `directcut://skills/director` | `text/markdown` | 保留 H3 CFG=1.0 正向语法、三卡、跨镜 `cutToNext` 规范；更新发射前巡检指引指向 `project_health_check(scope="studio")` |
| 2 | `directstudio://skills/short-drama` | `directcut://skills/short-drama` | `text/markdown` | 9:16 竖屏短剧、Draft→1088p Refine 与增量指纹复用指南 |
| 3 | `directstudio://skills/motion2va` | `directcut://skills/motion2va` | `text/markdown` | OmniRef Motion 与 Fun ControlNet Union Canny 双路由说明 |
| 4 | `directstudio://skills/upscaler` | `directcut://skills/upscaler` | `text/markdown` | RelayVSR 2x/4x 与 SeedVR2 3B/7B 独立进程超分路由指南 |
| 5 | `directstudio://project/current/state` | `directcut://project/current/state` | `application/json` | 升级同时返回剪辑时间线摘要 + 制片资产/分镜摘要 + 联合体检结果 |
| 6 | `directstudio://skills/drama-byoa` | `directcut://skills/drama-byoa` | `text/markdown` | BYOA 短剧执导 SOP；步骤 7 升级为优先调用 `studio_shots_to_timeline` + `export` |
| 7 | `directstudio://project/current/canvas` | `directcut://project/current/canvas` | `application/json` | 无限画布 DAG（revision/nodes/edges）与字幕轨实时快照 |
| *新1* | — | `directcut://tools/groups` | `application/json` | **建议新增**：列出 5 大分组（`edit`/`studio`/`media`/`export`/`system`）、当前激活组及全部 135 个主工具 + 14 个别名映射索引 |
| *新2* | — | `directcut://skills/editor` | `text/markdown` | **建议新增**：DirectCut 剪辑、脚本/转写双轨剪辑、无绿幕抠图与交付 QA 规范 |

---

## 三、逐项功能重叠清查、保留主实现与参数对齐差异

### 3.1 A2 兼容别名统一响应协议（v2.x 全周期保留，v3.0.0 移除）

依据 11 号规划默认处理 **A2**：
- 所有 14 个旧名别名在 `tools/list` 中**默认不重复展开**（避免上下文膨胀和 Agent 误选），但 `tools/call` **全程受理**且通过统一参数适配层转发至保留主实现。
- 调用旧名时，返回 JSON 载荷（或文本响应尾部结构化块）强制附加标准弃用提示字段：
  ```json
  {
    "_deprecation": {
      "deprecated": true,
      "old_name": "export_rough_cut",
      "renamed_to": "export",
      "remove_in": "v3.0.0",
      "hint": "Tool 'export_rough_cut' has been renamed/merged into 'export' (with source='storyboard'). Old name remains supported throughout v2.x."
    }
  }
  ```
- 命名风格对齐原则：DirectCut 全量 97 工具统一采用 `snake_case` 参数；DirectStudio 51 工具采用 `camelCase` 参数。阶段 2 合并后的主实现对外契约以 `snake_case` 为主（在转发层同时接受原 `camelCase` 参数别名），确保既有 DirectStudio Agent/脚本零修改继续运行。

### 3.2 A 类：实质重叠合并项（共 15 项：1 项同名冲突合并 + 14 项降为 A2 兼容别名）

| # | 重叠能力域 | DirectCut 工具 | DirectStudio 工具 | 保留主实现 | 旧名别名（A2） | 精确参数对齐与行为差异改造要求 |
|---:|---|---|---|---|---|---|
| 1 | **撤销/重做（精确同名冲突）** | `history` | `history` | **`history`** | *(同名合并，无别名)* | **冲突点**：DC `action` 枚举仅 `undo\|redo`（不支持 `status`，无栈可撤时抛错，返回纯文本）；DS `action` 枚举 `undo\|redo\|status`（返回 `{ok, undone/redone, canUndo, canRedo, undoDepth, redoDepth}`）。<br>**对齐方案**：主实现 `action` 扩展为 `undo\|redo\|status`，新增可选 `scope: "auto"\|"edit"\|"studio"`（默认 `auto` 按当前活动阶段路由）；返回结构化 JSON（保留兼容文本摘要）并在无栈时按 `strict` 或兼容策略清晰回报。 |
| 2 | **原子批量事务** | `batch_edit` | `batch_studio_ops` | **`batch_edit`** | `batch_studio_ops` | **参数差异**：DC 用 `steps: [{tool, arguments}]` + `stop_on_error`（默认 true，上限 64）；DS 用 `ops: [{tool, arguments}]`（始终首错回滚，禁止嵌套）。<br>**对齐方案**：`batch_edit` 升级为双引擎联合事务（同时对 `EditorModel` 与 `StudioModel` 做快照回滚），允许一步内混编 `edit` + `studio` 工具；别名自动把 `ops` 映射为 `steps` 并固定 `stop_on_error=true`。 |
| 3 | **桌面 UI 状态控制** | `set_ui_state` | `set_studio_ui` | **`set_ui_state`** | `set_studio_ui` | **参数差异**：DC 支持 30+ 剪辑 UI/主题/语言/弹窗/OS 动作参数；DS 支持 `viewMode`（`storyboard\|timeline`）、`selectedShotId`、`selectedAssetId`、`leftTakeId`、`rightTakeId` 及 Tela Kitty 终端预览（`previewMode`/`previewProto`/`previewScale`）。<br>**对齐方案**：`set_ui_state` 新增 `stage`（`start\|assets\|compose\|produce\|edit\|deliver`）、`subview`、`studio_view_mode`、`selected_shot_id`、`selected_asset_id`、`left_take_id`、`right_take_id`、`tela_preview_mode/proto/scale`；别名做 camelCase 映射并返回兼容的 `uiState` + `previewConfig` 字段。 |
| 4 | **新建工程** | `new_project` | `new_studio_project` | **`new_project`** | `new_studio_project` | **参数差异**：DC 用 `title`, `width`, `height`, `fps(默认30)`, `hdr`；DS 用 `name`, `templateId`(18模板), `width`, `height`, `fps(默认24)`, `projectPath`, `workspaceDir`。<br>**对齐方案**：`new_project` 新增可选 `mode: "edit"\|"studio"\|"hybrid"`、`template_id`、`project_path`、`workspace_dir`（接受 `name` 作为 `title` 别名）；传 `template_id` 或通过旧名调用时默认 `fps=24` 并初始化 `StudioProject`。 |
| 5 | **打开工程** | `open_project` | `open_studio_project` | **`open_project`** | `open_studio_project` | **参数差异**：DC 支持 `.room`/`.dcut`/`.cutplay`；DS 支持 `.dstudio`/`.dstudio.zip` 且带可选 `extractDir`。<br>**对齐方案**：`open_project` 按文件扩展名自动路由加载（支持全部 5 种格式），新增可选 `extract_dir`；若打开的 `.dcut` 含 `studioProjectPath`（阶段 1.4），自动联动加载同目录 `.dstudio`；按决策 A3 恢复工程上次停留阶段。 |
| 6 | **跨进程打开 `.room`** | `open_project` | `open_in_directcut` | **`open_project`** | `open_in_directcut` | **行为差异**：DS 原通过 HTTP POST `:47920/mcp` 远程通知外部 DirectCut 打开 `roomPath`（参数 `roomPath`, `mcpUrl`）。合并单应用同端口 `:47920` 后跨进程通知已冗余。<br>**对齐方案**：别名直接调用进程内 `open_project(path=roomPath)` 并切入 `stage="edit"`，返回 `{ok, roomPath, directcutReachable: true, opened: true, _deprecation}`；仅当 `mcpUrl` 显式指向非本机当前端口时保留 HTTP 转发回退。 |
| 7 | **保存与便携打包工程** | `save_project` | `save_studio_project` | **`save_project`** | `save_studio_project` | **参数差异**：DC 仅 `path`（保存 `.room`/`.dcut`）；DS 支持 `path`, `bundle: bool`, `includeTakes: bool`（导出便携 `.dstudio.zip`）。<br>**对齐方案**：`save_project` 新增可选 `target: "auto"\|"edit"\|"studio"\|"both"`、`bundle`、`include_takes`；当路径后缀为 `.dstudio`/`.zip` 或 `bundle=true` 时走原子 `.dstudio`/便携包保存；关联双工程时支持一次保存两边。 |
| 8 | **成片与粗剪导出** | `export` | `export_rough_cut` | **`export`** | `export_rough_cut` | **参数差异**：DC 支持 MP4/MOV/H.264/HEVC/10-bit HDR/AV1/ProRes/WAV/FCPXML、`loudness`、FFmpeg `alimiter`、`libass` 字幕烧录、9:16 Reframe、FSR1；DS `export_rough_cut` 直接拼接分镜活跃 Take，参数为 `outPath`, `width`, `height`, `bgmPath`, `bgmVolume`, `normalizeLoudness(默认true→-14 LUFS)`, `burnSubtitles`, `embedSubtitles`, `srtPath`, `subtitles`, `subtitleFont`, `subtitleFontSize`。<br>**对齐方案**：`export` 新增 `source: "timeline"\|"storyboard"`（默认 `timeline`），并补充 `bgm_path`、`bgm_volume`、`burn_subtitles`、`embed_subtitles`、`srt_path`、`subtitles`、`subtitle_font`、`subtitle_font_size` 参数；别名转发为 `export(source="storyboard", loudness=normalizeLoudness?-14:null, output_path=outPath, ...)`。 |
| 9 | **导出 `.room`/`.dcut` 交换文件** | `export` | `export_to_directcut` | **`export`** | `export_to_directcut` | **定位变化**：按 11 号规划 U3，应用内从制片到剪辑改为零拷贝内存调用 **`studio_shots_to_timeline`**；外部交换用的 `.room`/`.dcut` 导出并入交付 `export`。<br>**对齐方案**：`export.format` 枚举新增 `"room"` 与 `"dcut"`（搭配 `source="storyboard"` 与 `verify_roundtrip` 默认 true）；`export_to_directcut(roomPath, verifyRoundtrip)` 转发至 `export(format="room", source="storyboard", output_path=roomPath, verify_roundtrip=...)`。 |
| 10 | **媒体与成片质量验收（Media QA）** | `verify_export_qa` | `verify_media_qa` | **`verify_export_qa`** | `verify_media_qa` | **参数与能力差异**：DC 必填 `path`，单次原生扫描 9 维质量问题（黑帧/冻帧/>4.2s 静镜/过曝/字幕 Y 跳动/静音/TruePeak/规格偏差/字幕边缘安全）并返回 0..100 评分与 `repair_patches`；DS 支持 `path` 或 `shotId`（自动取活跃 Take），检测 `ffmpeg -v error -xerror` 严格解流与 `maxAvDriftMs`（默认 30ms）音画漂移。<br>**对齐方案**：`verify_export_qa` 取消 `path` 强必填（改为 `path` 或 `shot_id` 二选一），并吸收 `max_av_drift_ms` 与 `check_decode_xerror`（默认 true）两项硬指标；别名映射 `shotId`/`maxAvDriftMs` 并在结果中同时输出兼容字段 `pass`/`avDriftMs`/`decodeXerrorOk`。 |
| 11 | **多帧拼图审片（Contact Sheet）** | `view_contact_sheet` | `get_shot_contact_sheet` | **`view_contact_sheet`** | `get_shot_contact_sheet` | **参数差异**：DC 支持 `source: timeline\|asset\|file`、最多 108 帧分页（`review_36`/`review_108`）、`cols`/`count`/`tile_width`/`output_dir`；DS 支持 `mode: single\|continuity_strip`、`shotId`/`shotIds`、`cols`(3)/`rows`(2)、`outPath`、`includeImage`(base64 PNG 附件)、`maxImageWidth`(1280)。<br>**对齐方案**：`view_contact_sheet.source` 扩展为 `timeline\|asset\|file\|shot\|continuity_strip`，补充 `shot_id`、`shot_ids`、`rows`、`out_path`、`include_image`、`max_image_width`；别名自动换算 `count = cols * rows` 并映射 `mode`。 |
| 12 | **单帧媒体抽帧看图** | `look_at_media` | `inspect_asset_frame` | **`look_at_media`** | `inspect_asset_frame` | **参数差异**：DC 必填 `asset_id`，支持 `frames`/`times`；DS 支持 `path`/`assetId`/`shotId` 三选一、`timeSec`、`outPath`、`includeImage`、`maxImageWidth` 及 Kitty 终端内联预览（`kittyPreview`/`kittyCols`/`kittyRows`/`kittyScale`）。<br>**对齐方案**：`look_at_media` 改为 `asset_id`/`shot_id`/`path` 三选一（向后兼容旧必填），新增 `time_sec`、`out_path`、`include_image`、`max_image_width`、`kitty_preview/cols/rows/scale`；注：`get_frame` 专注渲染合成后的时间线实时帧，独立保留不合并。 |
| 13 | **字幕轨与 SRT/VTT 读写** | `import_export_captions` | `manage_subtitles` | **`import_export_captions`** | `manage_subtitles` | **参数差异**：DC 仅 `action: import\|export` + `path` + `format(srt\|vtt)` + `apply_fixes` + `replace`（操作时间线字幕）；DS `manage_subtitles` 支持 `action: list\|set\|auto_from_shots\|import_srt\|export_srt\|clear`、`cues`、`srtPath`、`showSpeakerPrefix`（操作 `StudioProject.subtitles`）。<br>**对齐方案**：`import_export_captions` 扩展 `action` 为 `import\|export\|list\|set\|auto_from_shots\|clear`，新增 `scope: "auto"\|"timeline"\|"studio"`、`cues`、`show_speaker_prefix`；别名映射 `import_srt→import`、`export_srt→export`、`srtPath→path` 并默认 `scope="studio"`。注：`set_captions` 专注时间线字幕样式/19 预设/动效/双语/词修复，独立保留。 |
| 14 | **本地语音合成（TTS）** | `generate_speech` | `synthesize_voiceover` | **`generate_speech`** | `synthesize_voiceover` | **参数与后端差异**：DC 支持 `action: list_voices\|synthesize`、原生 C++/ONNX `kokoro\|chatterbox\|pocket\|sapi5` + Few-shot 克隆 + 上时间线；DS `synthesize_voiceover` 支持 `indextts`(2.5) / `voxcpm2`(Voice Design `voiceDescription`) / `sapi`、`ttsText` 读音覆写、`speaker`、绑定至 `shotId` 音频槽并回写字幕。<br>**对齐方案**：`generate_speech.engine` 扩展为 `auto\|kokoro\|chatterbox\|pocket\|indextts\|voxcpm2\|sapi5`，新增可选 `tts_text`、`speaker`、`voice_description`、`shot_id`、`bind_to_shot`、`update_subtitle`（同时兼容 `speakerAudioPath→clone_ref_audio_path`、`outPath→out_wav_path`、`lang→language`）；别名默认 `action="synthesize"` 并 `add_to_timeline=false`。 |
| 15 | **硬件与 Tela 引擎诊断** | *(新增)* `manage_engine` | `get_hardware_and_tela_status` | **`manage_engine`** | `get_hardware_and_tela_status` | **定位整合**：12 号规划第六节明确新增 `manage_engine`（归 `system` 组），其 `action="status"` 返回 Tela 当前版本、来源、GPU/VRAM、能力表、热机数、ExecutionPlan 与模型目录空间，完整覆盖 `get_hardware_and_tela_status`。<br>**对齐方案**：`get_hardware_and_tela_status` 转为 A2 兼容别名，内部调用 `manage_engine(action="status", run_doctor=true)` 并保持原有 `hardware`/`executionPlan`/`workers` 返回键位兼容。 |

### 3.3 B 类：部分重叠 / 语义邻近项（共 8 项：保留双实现，明确分工或迁移子能力）

以下 8 项虽在名称或业务域上存在交集，但底层数据模型、性能特征或执行边界有本质区别，**不应强行合并为一个工具**，而应按下列规则划清边界：

| # | 能力域 | DirectCut 工具 | DirectStudio 工具 | 处置方案与分工边界 |
|---:|---|---|---|---|
| 1 | **工程体检 vs 提示词门禁** | `project_health_check` | `lint_h3_prompt` | **子能力合并 + 双留**：按 11 号规划 U4.5，`project_health_check` 新增 `scope: "all"\|"edit"\|"studio"` 与 `tier`，吸收 DS 5 维度发射前巡检（与 DC 7 维体检统一出报告）；`lint_h3_prompt` 保留在 `studio` 组专职单条 H3 CFG=1.0 提示词与 `17k+5`/32px 编译校验（旧调用传 `scope="project"` 或 `auditProject=true` 时内部转发至 `project_health_check(scope="studio")` 并附迁移提示）。 |
| 2 | **超分与画质增强** | `enhance_and_stabilize`（及 `export.upscale_fsr1`） | `upscale_media` | **明确双留**：`enhance_and_stabilize` 是**时间线 Clip 级非破坏性属性**（LK+RANSAC 防抖 `.stab` + 实时/导出 2K RealESRGAN ONNX/C++20 增强）；`upscale_media` 是**独立 Tela GPU 重型扩散/视频超分引擎**（RelayVSR 2x/4x & SeedVR2 3B/7B/7B Sharp，产出新文件/新 Take 且避免 deload `tela serve`）。在两者 `description` 中显式互指边界。 |
| 3 | **FFmpeg 滤镜与多媒体调用** | `ffmpeg_filter` | *(无独立工具；内部调 FFmpeg CLI)* | **唯一主实现**：仅保留 `ffmpeg_filter`（归 `edit` 组）；阶段 1–2 统一让 DirectStudio 侧复用 `DIRECTCUT_FFMPEG` / `DIRECTCUT_FFPROBE` 与 `third_party/ffmpeg` 9.1 LGPL 运行时，消除双份查找逻辑。 |
| 4 | **剪辑媒体池 vs 制片三卡资产库** | `list_media`, `import_media`, `remove_media` | `list_assets`, `import_asset`, `update_asset`, `delete_asset` | **双轨并存**：前者管理时间线媒体资产 `Project.assets`（`video/audio/image` + 代理/转写/文件夹）；后者管理 AI 生成参考卡 `StudioProject.assets`（`character/prop/scene/refmod/audio` + prompt/refmodPath/tags）。对应 UI 资产阶段「参考资产 / 剪辑媒体」双标签（11 号规划 U3.5）。 |
| 5 | **工程状态只读快照** | `get_project`, `get_workspace_state` | `get_studio_state` | **按载荷拆分双留**：`get_project` 仅返回剪辑时间线模型，`get_studio_state` 仅返回制片分镜/资产/画布模型，避免单次查询上下文 token 翻倍；`get_workspace_state` 升级为统一轻量入口，同时返回剪辑与制片的摘要计数、当前阶段与 Tela 状态。 |
| 6 | **后台异步任务队列** | `export_status` | `get_job_queue`, `cancel_job`, `wait_for_jobs` | **MCP 保留 + UI 统一**：UI 合并为状态栏「任务中心」（`TaskCenter.tsx`）；MCP 侧 `export_status`（归 `export` 组）专管导出任务与 OS 文件夹定位，`get_job_queue`/`cancel_job`/`wait_for_jobs`（归 `studio` 组）专管 Tela 渲染/超分队列；可选在 `get_job_queue` 增加 `include_exports: bool` 实现跨队总览。 |
| 7 | **AI 模型与引擎管理** | `model_manager` | *(新增)* `manage_engine` + `manage_tela_workers` | **分层双留**：`model_manager` 管理 DirectCut 23 项轻量本地 ONNX/Whisper/Sherpa/TTS/抠图模型与 DirectML/CUDA/CPU EP；`manage_engine` 管理 Tela 程序多版本安装切换与数十~数百 GB 扩散/超分模型包（两者共用 `modelManager.ts` 断点续传与 SHA-256 校验引擎）；`manage_tela_workers` 专管常驻 `tela serve` 热机进程启停。 |
| 8 | **模板与案例库** | `case_library` | `manage_templates` | **互补双留**：`case_library` 提供 5 个多轨剪辑示范工程与 MagicShow 演出；`manage_templates` 提供 18 个内置制片流派模板与自定义 `.dstudio-template.json` CRUD。UI 合并到「开始」阶段模板墙两类页签（10 号规划 4.5）。 |

---

## 四、统一 MCP 5 大分组方案与默认 `tools/list` 暴露策略

### 4.1 五大统一分组总览（135 个保留主实现，100% 闭合校验零遗漏）

| 分组名 | 工具数 | 核心职责 | 对应 6 阶段产品视图 |
|---|---:|---|---|
| `edit` | **61** | 时间线编辑、轨道/标记/多机位、字幕与标题、调色示波器、WGSL 特效/转场/关键帧/遮罩/抠图/防抖/FFmpeg 滤镜、混音/配音/人声分离、AI 自动剪辑与 Magic 导演 | ⑤ 剪辑 |
| `studio` | **34** | 制片状态、三卡资产与 RefMod、分镜与多 Take 编排、Tela Draft/Refine/超分队列、提示词门禁、无限画布 DAG、短剧编排与口型同步、模板/3D预演/改编/互动/Sculta3D、**上时间线桥接** | ① 开始 / ② 资产 / ③ 编排 / ④ 制片 |
| `media` | **12** | 剪辑媒体库导入/下载/检索/标注/分析、单帧看图、目录监听与重连、演示素材、4K 代理 | ② 资产（剪辑媒体）/ ⑤ 剪辑 |
| `export` | **7** | 实时帧预览、成片与格式导出、导出队列与定位、质量验收 QA、多帧拼图审片、多语种本地化、最近工程与平台分享清单 | ⑥ 交付 |
| `system` | **21** | 工程新建/打开/保存/序列设置/多时间线/版本快照/案例库、联合体检、撤销重做、跨引擎原子批处理、工作区 UI/播放/标签页/快捷键/遥测/更新、ONNX 模型管理、Tela 热机与 **Tela 引擎/大模型管理** | 全局壳层 / 设置 |
| **合计** | **135** | **零重复、零遗漏**（另有 **14 个** A2 兼容别名不在默认 `tools/list` 展开） | 全 6 阶段 100% AI 可控 |

### 4.2 全部 135 个主工具精确分组明细表

#### 1) `edit` 组（61 个）
- **时间线与轨道编排（25）**：`add_clip`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `split_clip`, `delete_clips`, `add_track`, `set_marker`, `delete_markers`, `set_in_out`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `draft_session`, `copy_attributes`, `quick_timeline_ops`, `multicam_edit`, `merge_clips`
- **标题、字幕与文字剪辑（8）**：`get_transcript`, `add_title`, `set_captions`, `set_title_style`, `import_export_captions`*(吸收 `manage_subtitles`)*, `transcribe_media`, `script_edit`, `transcript_edit`
- **调色与示波器（4）**：`set_grade`, `list_looks`, `get_histogram`, `get_scopes`
- **特效、转场、构图、抠像与 FFmpeg 滤镜（15）**：`set_transition`, `set_effects`, `set_transform`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `manage_masks`, `enhance_and_stabilize`, `interactive_matte`, `manage_fx_packages`
- **音频、混音、语音合成与录音（7）**：`set_audio`, `measure_loudness`, `remove_silences`, `sound_library`, `separate_vocals`, `generate_speech`*(吸收 `synthesize_voiceover`)*, `record_voiceover`
- **AI 智能剪辑（2）**：`auto_edit`, `magic_director`

#### 2) `studio` 组（34 个）
- **制片工程与状态（1）**：`get_studio_state`
- **三卡资产与 RefMod（6）**：`list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`
- **分镜与多 Take 编排（8）**：`list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`
- **Tela 渲染、超分队列与审片门禁（9）**：`render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`
- **无限画布、短剧编排与口型同步（4）**：`get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`
- **模板、3D 预演、短剧改编、互动与 Sculta 3D（5）**：`manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`
- **制片→剪辑桥接（1 · 新增）**：`studio_shots_to_timeline`

#### 3) `media` 组（12 个）
- `list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`*(吸收 `inspect_asset_frame`)*, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies`

#### 4) `export` 组（7 个）
- `get_frame`, `export`*(吸收 `export_rough_cut` & `export_to_directcut`)*, `export_status`, `verify_export_qa`*(吸收 `verify_media_qa`)*, `view_contact_sheet`*(吸收 `get_shot_contact_sheet`)*, `manage_localization`, `list_recent_projects`

#### 5) `system` 组（21 个）
- **工程生命周期与体检（10）**：`get_project`, `new_project`*(吸收 `new_studio_project`)*, `open_project`*(吸收 `open_studio_project` & `open_in_directcut`)*, `save_project`*(吸收 `save_studio_project`)*, `set_sequence`, `history`*(同名合并)*, `project_health_check`*(吸收 5 维巡检)*, `case_library`, `manage_versions`, `manage_timelines`
- **统一工作区控制（7）**：`playback`, `set_ui_state`*(吸收 `set_studio_ui`)*, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`
- **统一原子批处理与 AI 运行时/模型管理（4）**：`batch_edit`*(吸收 `batch_studio_ops`)*, `model_manager`, `manage_tela_workers`, `manage_engine`*(新增，吸收 `get_hardware_and_tela_status`)*

### 4.3 `tools/list` 默认暴露组与按需开启机制

为兼顾 Agent 上下文 Token 控制、仅剪辑模式零干扰（决策 D8 / U5.1）及全工具可控性：

1. **默认暴露组（`tools/list` 无参数时）**：
   - **仅剪辑模式 / 未安装 Tela 环境**：默认暴露 **`edit` + `media` + `export` + `system`（共 101 个工具；剔除 `studio` 34 个）**，避免向不做 AI 制片的剪辑 Agent 塞入 34 个不可用工具。
   - **完整模式（已配置 Tela 且未启用仅剪辑模式）**：默认暴露 **`system` + `media` + `edit` + `export`**（101 个），并在 `instructions` 与 `directcut://tools/groups` 引导按需开启 `studio` 组；当当前已打开 `.dstudio` 工程或处于 `assets`/`compose`/`produce` 阶段时，自动追加暴露 **`studio`** 组（全 135 个），并通过 `notifications/tools/list_changed` 通知客户端刷新！
2. **显式分组开关（多入口一致生效）**：
   - HTTP Query：`http://127.0.0.1:47920/mcp?groups=edit,media,export,system` 或 `?groups=studio,export,system` 或 `?groups=all`（含全部 135 个主工具；`?include_aliases=true` 可选显式列出 14 个别名供审计）。
   - CLI / 环境变量：`directcut-cli --mcp --groups=all` 或 `DIRECTCUT_MCP_GROUPS=edit,studio,media,export,system`。
   - 运行时动态切换：`set_ui_state` 新增 `mcp_groups` 字段（或配置持久化），允许 Agent 在会话中开启/收起 `studio` 组。
3. **关键保底规则（解耦发现与调用）**：
   - **`tools/call` 永远受理全部 135 个主工具与 14 个 A2 兼容别名**，不受 `tools/list` 过滤组限制；
   - 若调用依赖 Tela 的 `studio` 组工具时本机尚未配置 Tela，统一返回结构化错误码 **`ENGINE_NOT_CONFIGURED`** 与 `manage_engine` 引导参数（符合 12 号规划第六节）。

---

## 五、阶段 2 新增工具输入输出契约草案

### 5.1 `studio_shots_to_timeline`（归属 `studio` 组 · 阶段 2.4 / U3.1）

**职责**：将 DirectStudio 故事板中的镜头（当前镜头 / 选中镜头 / 全部镜头）的活跃 Take（或指定 Take）直接按故事板顺序追加/插入/替换到 DirectCut 当前（或指定）时间线的 `V1` / `A1`，自动导入媒体池、关联音视频 `linkID`、写入阶段 1.4 元数据 `studioShotId` / `studioTakeId`、可选写入镜头编号时间线标记与同步对白字幕，并可检测/替换已上线的旧 Take（保留原入出点与特效）。

#### 输入 Schema 草案（`inputSchema`）
```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "action": {
      "type": "string",
      "enum": ["append", "insert", "replace_outdated", "sync_status"],
      "description": "append（默认，末尾追加）| insert（从 start_time 插入）| replace_outdated（按 studioShotId 原位替换已更新 Take 并保留入出点/特效）| sync_status（只读比对时间线片段与当前镜头活跃 Take 是否存在新版本）"
    },
    "shot_ids": {
      "type": "array",
      "items": { "type": "string" },
      "description": "要推送的镜头 ID 列表；为空时按故事板顺序推送全部具备可用 Take 的镜头（兼容 camelCase: shotIds）"
    },
    "take_overrides": {
      "type": "object",
      "additionalProperties": { "type": "string" },
      "description": "可选 {shotId: takeId} 映射；未指定时使用各镜头 activeTakeId（若为空回退最新 Take）"
    },
    "timeline_id": {
      "type": "string",
      "description": "目标时间线 ID；省略时使用当前活动时间线"
    },
    "video_track": {
      "type": "string",
      "description": "目标视频轨名称，默认 V1"
    },
    "audio_track": {
      "type": "string",
      "description": "目标音频轨名称，默认 A1"
    },
    "start_time": {
      "type": "number",
      "description": "仅 action='insert' 时生效的起始秒数；省略时取当前播放头"
    },
    "add_markers": {
      "type": "boolean",
      "description": "是否为每个镜头在起始时间添加镜头编号/标题 Marker（默认 true）"
    },
    "sync_subtitles": {
      "type": "boolean",
      "description": "是否把对应镜头的 dialogue/subtitles 同步写入时间线字幕轨（默认 false）"
    },
    "preserve_in_out": {
      "type": "boolean",
      "description": "仅 action='replace_outdated' 时生效：替换媒体时保持片段原 start/duration/sourceStart 及调色/特效/关键帧（默认 true）"
    },
    "switch_to_edit": {
      "type": "boolean",
      "description": "完成后是否通过 UI 事件提示或切换到剪辑阶段（默认 false，仅在返回体附带建议）"
    }
  }
}
```

#### 输出 Payload 草案
```json
{
  "ok": true,
  "action": "append",
  "timeline_id": "tl_main",
  "studio_project_path": "my_drama.dstudio",
  "pushed_shots": 4,
  "skipped_shots": [
    { "shot_id": "shot_05", "code": "S05", "reason": "NO_RENDERED_TAKE" }
  ],
  "clips": [
    {
      "shot_id": "shot_01",
      "shot_code": "S01",
      "take_id": "take_abc",
      "asset_id": "dc_asset_01",
      "video_clip_id": "clip_v_01",
      "audio_clip_id": "clip_a_01",
      "start": 0.0,
      "duration": 3.041667,
      "replaced": false
    }
  ],
  "markers_added": 4,
  "outdated_clips": [],
  "total_timeline_duration": 12.166667,
  "undo_recorded": true
}
```
- **事务与不变量**：整次推送包裹在 `EditorModel` 单一 Undo 事务中（一键 `history(action="undo")` 可完整撤销）；若关联工程尚未设置 `Project.studio_project_path`，自动写入当前 `.dstudio` 的相对路径；`replace_outdated` 替换 `asset_id` 与 `studio_take_id` 时若新 Take 时长短于原片段，自动安全夹紧 `duration` 与 `source_start` 并保留 `grade`/`effects`/`keyframes`。

---

### 5.2 `manage_engine`（归属 `system` 组 · 阶段 2.6 / 12 号规划第六节）

**职责**：统一管理 DirectCut v2.0.0 的外挂 Tela 引擎版本（安装、切换、接管、探测）与模型库（模型包查询、显卡变体推荐、断点续传下载/取消、已有目录接管、下载源/代理配置），并强制执行大体积下载与许可确认安全门禁。

#### 输入 Schema 草案（`inputSchema`）
```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["action"],
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "status",
        "list_tela_versions",
        "install_tela",
        "activate_tela",
        "list_models",
        "download_models",
        "cancel_download",
        "adopt",
        "set_config"
      ],
      "description": "引擎与模型库管理动作"
    },
    "version": {
      "type": "string",
      "description": "Tela 版本号（如 v0.5.24、latest），用于 install_tela / activate_tela"
    },
    "cuda_variant": {
      "type": "string",
      "enum": ["auto", "cu128", "cu134"],
      "description": "install_tela CUDA 包变体（默认 auto 按驱动推荐，无法判断时回退 cu128）"
    },
    "include_w4a4": {
      "type": "boolean",
      "description": "install_tela 是否同时下载可选 tela_w4a4 DLL（默认 false）"
    },
    "preset": {
      "type": "string",
      "enum": ["minimal", "standard", "full"],
      "description": "download_models 推荐模型包配置（minimal 约47GB / standard 约128GB / full 约204GB）"
    },
    "pack_ids": {
      "type": "array",
      "items": { "type": "string" },
      "description": "download_models 指定的模型包 ID 列表（如 ['h3_fl2va', 'ideogram_4_6', 'seedvr2_7b']）"
    },
    "quant_variant": {
      "type": "string",
      "enum": ["auto", "nvfp4", "int8_convrot", "int4", "bf16"],
      "description": "模型量化变体（auto 在 Blackwell sm_120 优先 nvfp4，其余优先 int8_convrot）"
    },
    "download_id": {
      "type": "string",
      "description": "cancel_download 目标下载任务 ID（省略或传 '*' 取消全部排队下载）"
    },
    "adopt_kind": {
      "type": "string",
      "enum": ["tela_exe", "models_dir", "comfyui_models_dir"],
      "description": "adopt 接管对象类型"
    },
    "path": {
      "type": "string",
      "description": "adopt 要接管的本机 tela.exe 或模型目录路径（不复制文件，仅扫描登记）"
    },
    "refresh_remote": {
      "type": "boolean",
      "description": "list_tela_versions / list_models 是否联网刷新 GitHub Releases / HF 清单（默认 false 使用本地 catalog）"
    },
    "run_doctor": {
      "type": "boolean",
      "description": "status 是否实时执行 tela doctor --json 探测 GPU/显存/执行计划（默认 true；未安装时跳过）"
    },
    "config": {
      "type": "object",
      "description": "set_config 配置补丁：{modelsRootDir, extraModelsDirs, hfMirror ('official'|'hf-mirror'|customUrl), githubMirror, proxyUrl, hfToken, maxConcurrency, rateLimitMbps, confirmThresholdGb (默认5.0), cacheDir}"
    }
  }
}
```

#### 输出 Payload 与安全确认门禁草案
1. **`action="status"` 成功返回**：
   ```json
   {
     "ok": true,
     "configured": true,
     "engine": {
       "active_version": "v0.5.24",
       "source": "managed",
       "tela_exe": "C:\\Users\\...\\AppData\\Local\\DirectCut\\engines\\tela\\v0.5.24\\bin\\tela.exe",
       "min_supported_version": "0.5.23",
       "update_available": false,
       "installed_versions": [
         { "version": "v0.5.24", "source": "managed", "active": true },
         { "version": "v0.5.23", "source": "adopted", "active": false }
       ]
     },
     "hardware": {
       "gpu_name": "NVIDIA RTX PRO 6000 Blackwell",
       "arch": "sm_120",
       "total_vram_mib": 98304,
       "free_vram_mib": 95200,
       "recommended_quant": "nvfp4"
     },
     "execution_plan": { "mode": "high_vram_split_workers", "recommended_vram_budget": "auto" },
     "active_serve_workers": 0,
     "storage": {
       "models_root": "...",
       "extra_models_dirs": ["..."],
       "free_bytes": 1200000000000
     },
     "capabilities": {
       "h3_fl2va": { "ready": true, "missing_files": [] },
       "ideogram_4_6": { "ready": true, "missing_files": [] },
       "seedvr2_7b": { "ready": false, "missing_files": ["seedvr2_7b_int8_convrot.safetensors"] }
     },
     "active_downloads": []
   }
   ```
2. **安全确认门禁返回（触发条件：下载总大小 > `confirmThresholdGb` [默认 5 GB] 或涉及尚未接受的 `BUSL-1.1` / HF 仓库许可）**：
   ```json
   {
     "ok": true,
     "status": "PENDING_USER_CONFIRMATION",
     "confirmation_id": "cfm_9a2f1c",
     "reason": ["EXCEEDS_SIZE_THRESHOLD", "LICENSE_ACCEPTANCE_REQUIRED"],
     "total_download_gb": 47.2,
     "threshold_gb": 5.0,
     "licenses_to_accept": [
       { "id": "BUSL-1.1", "repo": "sfumato-ai/tela", "url": "https://github.com/sfumato-ai/tela/blob/main/LICENSE" },
       { "id": "MiniMax-H3-License", "repo": "Comfy-Org/MiniMax-H3", "url": "https://huggingface.co/Comfy-Org/MiniMax-H3" }
     ],
     "ui_prompt_dispatched": true,
     "message": "下载请求已推送至 DirectCut 桌面界面等待用户确认许可与磁盘空间；Agent 不可代替用户接受许可。"
   }
   ```
3. **未安装 Tela 时依赖 Tela 的工具统一错误响应**：
   ```json
   {
     "isError": true,
     "content": [{
       "type": "text",
       "text": "{\"code\":\"ENGINE_NOT_CONFIGURED\",\"message\":\"Tela AI engine is not installed or configured. Call manage_engine(action='status') or guide user to Settings -> AI Engine to install/adopt Tela.\",\"suggested_tool\":\"manage_engine\"}"
     }]
   }
   ```

---

## 六、阶段 2 实施检查点与回归门禁建议

1. **SSOT 统一生成**：将 DirectStudio 36 个保留独有工具 + 2 个新增工具并入 `schemas/mcp-tools.ssot.json`（总计 135 个主工具 + `groups` 字段 + `aliases` 声明表），继续由 `scripts/codegen-mcp-schema.mjs` 100% 自动生成 C++ schema，杜绝手工漂移。
2. **端口与宿主配置迁移**：`scripts/setup-mcp.mjs`、`scripts/check-mcp.mjs` 与 `apps/desktop/src/main/studio/mcpHosts.ts` 将默认端口从 `47921` 迁移至 `47920`，并将既有宿主配置中的 `directstudio` 条目平滑提示迁移至 `directcut` 单一服务。
3. **阶段 2 验收门禁**：
   - `tools/list?groups=all` 精确返回 **135** 个主工具，5 组分布为 `edit(61) / studio(34) / media(12) / export(7) / system(21)`；
   - `resources/list` 精确返回至少 **7** 个（建议 9 个）Resources，且新旧 `directcut://` / `directstudio://` URI 均可读；
   - 14 个 A2 旧名别名全部在 E2E 中验证可调用且返回 `_deprecation.renamed_to`；
   - `studio_shots_to_timeline` 完成追加、替换保入出点、Undo 一键回滚验证；
   - `manage_engine` 在无 Tela 环境下验证 `ENGINE_NOT_CONFIGURED` 与 >5GB 下载触发 `PENDING_USER_CONFIRMATION` 门禁。
