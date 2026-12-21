> **语言 / Languages**: [English](../../AI_AGENT_GUIDE.md) · **简体中文** · [日本語](../ja/AI_AGENT_GUIDE.md) · [한국어](../ko/AI_AGENT_GUIDE.md)

# DirectCut AI 智能体指南（`v2.4.0` · 141/141 统一 SSOT MCP）

> **编写目的**：本文档专为外部 AI 智能体（**Claude Code、Codex CLI、Cursor、Antigravity、Windsurf 或自研 MCP 客户端**）编写，帮助你在单一 `:47920` 入口上一次性准确驱动 **DirectCut `v2.4.0`**——覆盖 **2D 俯视走位与 12 套经典场记机位覆盖（`#127`）、Overnight Batch Hunt 夜间挂机选片与晨报（`#117`）、跨模型色彩中值拉齐 / BGM 小节对齐循环 / FCP7·EDL·ZIP 交换导出（`#19`/`#27`/`#29`）、一键 Website Sizzle 宣传片（`#141`）与 5 套算力预设（`#136`）**、**时间轴原地生成（`#140 timeline_generative_edit`）、6 维 Take 排分与自动修复 Lint、Spend Desk 预算熔断 / 本地 ETA 预测 / 白话报错解释**、**多 Agent 剧组指挥舱（`#138`）与导演批注闭环（`#139`）**、**AI 制片（创作画布 `v2.5`、双轨算力网关、跨集剧集圣经、24 套模板 Remix 与 Tela `v0.5.25+`）** 与 **4K60 专业非编剪辑**，彻底避开盲剪与 Schema 错配。
> **中文完整实战手册（剪辑核心）**：[docs/培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md](../../培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md)

---

## 1. 心智模型与 DirectCut `v2.4.0` 核心优势

**DirectCut `v2.4.0`** 是一款本地优先的 **C++20 + WebGPU（`wgpu-native`）+ FFmpeg 9.1 LGPL + DirectML ONNX + `miniaudio`** 一体化桌面单应用，**全部 141 项能力**（5 分组 `edit[61]/studio[38]/media[12]/export[7]/system[23]` / 9 Resources / 14 个 v2.x 兼容别名）统一暴露在同一 MCP 端口：

- **四大片场与破圈收官模块（`v2.4.0`）**：
  - **`manage_stage3d`（#127）**：`compile_blocking_2d`（8m×8m 俯视几何→`screen-left`/`center`/`screen-right` 与景深层次正向提示词 + 180° 轴线检测）、`list_coverage_plans`（12 套经典场记机位覆盖）、`apply_coverage_plan`（一键扇出分镜/`cutToNext`/画布边）及 `sync_blocking_2d`。
  - **`batch_render_shots`（#117）**：`plan_overnight`、`start_overnight`（支持 `powerSaveBlocker` 与 `dryRun`）、`overnight_status`、`cancel_overnight`、`dailies_report`（Top-3 6 维晨报）与 `apply_dailies_winners`。
  - **交换导出、色彩拉齐与 BGM 小节对齐（`#19`/`#27`/`#29`）**：`set_grade(action="auto_match_timeline"|"toggle_as_shot")`、`auto_edit(action="fit_bgm_bars")`、`export(format="fcp7_xml"|"edl"|"interchange_zip")`。
  - **`build_website_sizzle`（#141）与 `manage_providers(action="list_presets")`（#136）**：SSRF 防护的真实 HTML 卖点与 `#RRGGBB` 提取（零虚构）→ 五幕宣传片分镜与一键多轨成片，以及 5 套零捆绑权重远程/云端算力预设。

- **片场智能闭环三件套（`v2.3.0`）**：
  - **`timeline_generative_edit`（#140）**：时间轴原地 `bridge_gap` / `extend_clip` / `dub_or_retake` / `apply_take`（单 Undo 事务与可选波纹顺延）/ `list_ops`，自动继承上游分镜血缘并支持无 GPU 预演计划。
  - **6 维 Take 排分、静默镜头清洗与自动修复 Lint（`#114 manage_takes`、`#122 lint_h3_prompt`、`#134 studio_shots_to_timeline`）**：支持 `rank`（6 维分数 + `cleanStretch`）、`record_pick` 自适应权重更新、`review_memory` 重复缺陷策略升级、`apply_fix: true` 自动修复（含 `17k+5` `recommendedFrames`）及 `use_clean_stretch` 入轨。
  - **Spend Desk 预算熔断、本地 ETA 预测与白话报错解释（`#135 manage_engine`、`#136 manage_providers`）**：远端付费调用前 `checkAndReserve` 硬熔断（返回 `SPEND_CONFIRMATION_REQUIRED` 并置工位 `needs_you`）；200 条 FIFO 本地耗时预测；8 类常见报错白话翻译与修复按钮。

- **多 Agent 剧组指挥舱与单卡 GPU 串行锁（`system` 23 工具）**：
  - **`manage_agent_crew`（#138）**：支持最多 4 个并发本地 CLI 工位，自动注入最小权限 `?groups=...&compact=1&client=<deskId>&draft=<tok>`、C++ `pinned` 防淘汰草稿沙盒（`kMaxDrafts=32`）、赛马对比与合并前自动快照保护，以及跨全入口的 FIFO 单卡 GPU 串行锁（`gpu_lock_status`）。
  - **`manage_director_notes`（#139）**：支持时间码/镜头/Diff 三类锚点批注（界面 `Shift+C`），完整管理 `open → dispatched → resolved` 生命周期。

- **AI 前期制片（`studio` 36 工具 + 外挂 Tela `v0.5.25+` + 双轨算力网关）**：
  - **双轨算力网关（`manage_providers`, #136）**：支持局域网远程 `tela_remote`、`openai_compatible`（生图/VLM/TTS）、`ollama_local`、`rest_video_async`，API Key 脱敏仅存本机 `providers.json`。
  - **跨集剧集资产圣经（`manage_series_bible`, #137）**：跨多集共享角色母卡、衣橱换装、固定声纹、场景/道具锚点与全剧光学风格锁，支持幂等挂载、漂移检测与 `SERIES_BIBLE.md` 导出。
  - **24 套内置模板 + `Agent-Remix` + 静态源订阅（`manage_templates`）** 及 **参考视频 FFmpeg 关键帧接触表 + VLM 拉片（`adapt_short_drama`）**。
  - 角色/道具/场景三卡资产、MiniMax H3-Image `4K`/`16MP` & Ideogram 4.6 dev 原生局部重绘（Inpaint）、`TaoMate-RefVSR` 2× 潜空间超分 / RelayVSR / SeedVR2。
  - **新一代流式创作画布 `v2.5`**：`get_canvas_graph` / `mutate_canvas_graph`（断线反向解绑、级联 `stale` BFS、`alignNodes`、`branchAb`、`fanoutStage3dCameras`、`historyAction: "undo"|"redo"` 与 `assignCanvasPage`）。
  - 多 Take 分镜渲染（T2VA / I2VA·FL2VA / Ref2VA / Motion2VA、`pi-H3 1.5`、Viggle-Remake、`v0.5.25` 6 大新视频引擎、1,433f 长视频滑窗），以及同进程 **`studio_shots_to_timeline`** 推轨上时间线。
- **4K60 专业非编剪辑（`edit` 61 / `media` 12 / `export` 7 / `system` 21）**：
  - 多镜头短剧、MV、口播/播客粗精剪（`remove_silences`、`transcript_edit`、`script_edit`）。
  - 左右分屏与画中画（`apply_layout_and_reframe` → `set_pixel_slot`）、9:16 避脸安全区（`track_and_safe_zones`）。
  - GPU 32³ `.cube` 3D LUT（`set_grade`）、44 WGSL 特效（`set_fx_stack`）、32 GPU 转场（`set_transition` / `manage_transition_clip`）、12 套开放声明式特效/双纹理转场包（`manage_fx_packages`）、12 种文字动效（`add_title` + `set_title_style`）、DirectWrite 彩色 Emoji & 15 语种排版以及 `libass` 字幕（`set_captions`）。
  - DirectML ONNX：SlimSAM-77 交互抠图跨帧追点（`interactive_matte`）、Spleeter 2-stems 分离（`separate_vocals`）、Kokoro/Chatterbox/Pocket TTS（`generate_speech`）、SenseVoice ASR（`transcribe_media`）、Silero-VAD、MODNet 人像抠像与一键字在人后。
  - 广电母带（`-14.0 LUFS`、`<= -1.3 dBTP`、`0.0 ms` 漂移），默认保存为 **统一单文件 `.dcut` v2 容器**（100% 双向无损兼容 `.room` 与 `.dstudio`）。
- **外挂 Tela 安全门禁（`manage_engine`）**：安装包零捆绑 Tela 与权重。下载超过 **5 GB** 或涉及未确认上游许可一律返回 `PENDING_USER_CONFIRMATION`（严禁代签绕过）；未配置 Tela 时调用依赖工具返回 `ENGINE_NOT_CONFIGURED`。
- **上游动态图形协同**：DirectCut 是 2D 多轨非编（非 Chromium CSS3D/SVG DOM 渲染器）；复杂代码动画请在外部预渲短片段再入轨混音导出，并避免在 V1 放 `> 6s` 纯静止 PNG 以免触发 `verify_export_qa` 冻帧告警。

---

## 2. 连接 DirectCut `v2.0.0` MCP（`:47920` 统一入口）

### 方式 A — 桌面实时 Streamable HTTP MCP（推荐）
```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp?groups=all&compact=1"
    }
  }
}
```
- **查询参数**：
  - `?groups=all`：暴露全部 **135** 个主工具。省略时默认返回精简 **101** 工具剪辑组（`edit,media,export,system`，`DIRECTCUT_EDIT_ONLY=1` 默认值），或按需指定 `?groups=edit,studio,export`。
  - **`?compact=1`**：将 `tools/list` JSON Schema 体积压缩 **54.0%**（`157.4 KB → 72.4 KB`），大幅节省智能体上下文 Token。
  - `?draft=<token>`：配合 `draft_session` 在隔离草稿沙箱内编排多步改动。
- **协议细节**：JSON-RPC 2.0 `POST /mcp`（旧 `:47921` 已停用），后续调用必须透传响应头 `Mcp-Session-Id`。
- **隔离多实例 CI 启动（Windows）**：设置 `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`、`DIRECTCUT_NO_QUIT_PROMPT=1`、`DIRECTCUT_MCP_PORT=<free_port>`（可选 `DIRECTCUT_EDIT_ONLY=1`）并传 `--user-data-dir=<temp_dir>`；从日志读取 `MCP Server listening at http://127.0.0.1:<port>/mcp`。

### 方式 B — 无头 CLI Stdio MCP（零 GUI 窗口）
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--groups=all", "--from", "codex"]
    }
  }
}
```
*（使用无头 HTTP 服务 `directcut-cli --mcp-serve --port 0` 时务必保持 `stdin` 管道打开；关闭 `stdin` 会直接退出进程。）*

---

## 3. 强制 6 步安全工作流（严禁盲剪）

1. **初始化与巡检**：调用 `new_project({ mode: "edit"|"studio", title, width, height, fps, hdr })`（或 `get_project` / `get_workspace_state`）。AI 制片前先跑 `manage_engine({ action: "status", run_doctor: true })` 并读取 `directcut://project/current/canvas`。
2. **批量导入与 ID 映射**：调用 `import_media({ paths })`（单次 `<= 25` 条），再 `list_media()` 建立路径 → `asset.id` 映射；AI 制片工程可直接调 `studio_shots_to_timeline` 同进程推轨。
3. **先看后剪**：切入/出点前必调 `look_at_media`、`analyze_media` 或 `get_transcript`。
4. **草稿沙箱与原子批处理**：
   - 打开 `draft_session({ action: "open" })`（或将最多 64 步编辑/制片操作打包进 `batch_edit`）。
   - 片段变速务必按“放片段 → 立即 `set_speed(..., preserve_pitch: true)` → 读更新后的 `end` → 放下一段”顺序执行。
   - 静音 B-roll 若带联动音轨，依次调 `detach_audio` → `delete_clips(..., ripple: false)`。
5. **视觉/健康巡检与统一保存**：
   - 提交草稿 `draft_session({ action: "commit", token })`。
   - `get_frame` / `view_contact_sheet` 查画面、`get_scopes` 查示波器。
   - 运行联合体检 `project_health_check({ auto_fix: false, check_loudness: true })`。
   - 调 `save_project({ path })` 保存 **`.dcut` v2** 统一单文件工程（并按需另存 `.room` 方便互通）。
6. **硬件导出与双工质检**：
   - `export({ ..., wait: false })` → 轮询 `export_status` 至 `raw_status === "done"` → 执行 `verify_export_qa` + `view_contact_sheet(review_36/108)`。

---

## 4. 高价值避坑清单与实测精确公式

| 主题 | 精确规则 / 必避陷阱 |
| :--- | :--- |
| **1. `add_*` 返回 ID 结构差异** | `add_clip` 返回 `{ added: [{ id, track, start, end }, ...] }`（数组）；`add_title` 返回 `{ clip_id, added: { id, ... }, clips: [...] }`（优先读 `clip_id \|\| added?.id \|\| added?.[0]?.id`）；`add_solid` 返回数组 `[{ id, ... }]`；`split_clip` 返回 `{ left: [...], right: [...] }`。 |
| **2. 标题叠加防重叠** | `add_title` 支持单次直接传入 `x`/`y`（`0..1`）、`color`、`bold`、`size`、`animation`；默认 `(0.5, 0.5)`，主副标题务必传不同 `y`（如 `0.42` / `0.58`）。 |
| **3. 32³ `.cube` 3D LUT** | 路径传入 `set_grade` 的 **`look`** 字段（而非 `lut`）：`set_grade({ clip_id, look: "path/to/film.cube", look_intensity: 1.0 })`（GPU `MAE = 0.309 / 255`）。 |
| **4. 电影光学 `set_fx_stack` 标定** | `halation`（`intensity: 0.04, params: { threshold: 0.76 }`）、`vignette`（`intensity: 0.06, params: { radius: 0.95, softness: 0.55 }`）、`film_grain`（`intensity: 0.03..0.05`）；暗场保持 `clarity <= 0.10`。 |
| **5. `set_transition` 接缝守卫** | 同轨相邻片段必须帧对齐紧贴（`\|prev.end - next.start\| <= 1e-4` s），且 `duration <= 0.4 * min(prevDur, curDur)`。 |
| **6. `set_captions`（`ffmpeg_ass`）公式** | 1080p 下 `libass` `Fontsize` ≈ `0.78×` CSS `fontSize`（匹配 `64px` 粗体设 `size: 72..76`, `outline_width: 4.5..5.5`）。底边距公式：`margin_v = round((1 - position) * 1080 - size * 0.35)`（`size: 52, position: 0.872` → `MarginV = 120px`）。重写全量字幕时传 `clear_overrides: true`。 |
| **7. 精确像素槽位与关键帧** | 优先用 `apply_layout_and_reframe({ action: "set_pixel_slot", clip_id, shape, x, y, width, height, focus_y })`；`auto_reframe` 后的 `scale` 关键帧务必从当前 `transform.scale` 起算而非 `1.0`。 |
| **8. 广播级导出配方** | `codec: "h264"`, `color_space: "sdr"`, `quality: "high"`, `loudness: -14.0`, `mastering_engine: "ffmpeg_avfilter"`, `subtitle_engine: "ffmpeg_ass"`（`0.0 ms` 漂移、`-14.0 LUFS`、`<= -2.0 dBTP`、`BT.709`）。 |

---

## 5. 即拷即用 MCP 配方（4 套生产级模式）

### 模式 A — 32³ `.cube` LUT + 无框电影字幕
```json
{ "name": "set_grade", "arguments": { "clip_id": "<V1_ID>", "look": "C:/luts/drama_35mm.cube", "look_intensity": 1.0 } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "halation", "intensity": 0.04, "params": { "threshold": 0.76 } } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "film_grain", "intensity": 0.04 } }
{ "name": "set_captions", "arguments": { "preset": "cinema_clean", "motion": "none", "anchor": "bottom_center", "size": 52, "position": 0.872, "text_color": "#F4F9FE", "outline": true, "outline_width": 2.0, "outline_color": "#121212", "pill_bg": false, "edit": [{ "at": 0.5, "text": "第一句台词" }, { "at": 3.2, "text": " " }] } }
{ "name": "ffmpeg_filter", "arguments": { "action": "set_subtitle_engine", "engine": "ffmpeg_ass" } }
```

### 模式 B — 1080p GPU 左右同框对比
```json
{ "name": "add_solid", "arguments": { "color": "#0C1018", "start": 0, "duration": 35.375, "track": "V1" } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<LEFT_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<RIGHT_ID>", "shape": "rect", "x": 960, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
```

### 模式 C — 堆叠动效标题卡
```json
{ "name": "add_title", "arguments": { "text": "主标题示例", "start": 0.08, "duration": 2.4, "track": "V4", "size": 104, "x": 0.42, "y": 0.42, "color": "#F6FAFF", "bold": true, "animation": "rapid_zoom", "animation_duration": 0.65, "animation_accent": "#FF7A1A" } }
{ "name": "add_title", "arguments": { "text": "副标题说明", "start": 0.25, "duration": 2.2, "track": "V5", "size": 48, "x": 0.42, "y": 0.58, "color": "#FFC44E", "bold": true, "animation": "blur_reveal", "animation_duration": 0.55 } }
```

### 模式 D — 创作画布 `v2.5` AI 制片 → 同进程推轨精剪
```json
// 1. 检查外挂 Tela 引擎并搭建短剧 DAG
{ "name": "manage_engine", "arguments": { "action": "status", "run_doctor": true } }
{ "name": "build_drama_workflow", "arguments": { "title": "Coastal_Short", "aspectRatio": "9:16" } }
// 2. 画布 v2.5 原子撤销/重做与多子画布归类
{ "name": "mutate_canvas_graph", "arguments": { "historyAction": "undo" } }
{ "name": "mutate_canvas_graph", "arguments": { "assignCanvasPage": { "nodeIds": ["<SHOT_NODE_ID>"], "pageId": "ep1_main" } } }
// 3. 批量出片并零拷贝推入剪辑时间线（保留 Take 溯源）
{ "name": "batch_render_shots", "arguments": { "tier": "draft", "reuseUnchanged": true, "wait": true } }
{ "name": "studio_shots_to_timeline", "arguments": { "action": "append", "video_track": "V1", "audio_track": "A1", "add_markers": true, "sync_subtitles": true } }
```

---

## 6. 速查表：全部 135 个统一 MCP 工具（5 分组 · 9 Resources · 14 兼容别名）

- **`edit`（61）**：`get_transcript`、`add_clip`、`add_title`、`move_clip`、`trim_clip`、`set_speed`、`set_speed_ramp`、`set_captions`、`split_clip`、`delete_clips`、`set_grade`、`list_looks`、`set_audio`、`set_transition`、`add_track`、`auto_edit`、`set_marker`、`delete_markers`、`set_in_out`、`set_effects`、`set_transform`、`set_title_style`、`freeze_frame`、`reverse_clip`、`detach_audio`、`duplicate_clip`、`set_track`、`add_solid`、`set_solid_color`、`delete_track`、`close_gaps`、`get_histogram`、`measure_loudness`、`draft_session`、`remove_silences`、`get_scopes`、`import_export_captions`、`copy_attributes`、`transcribe_media`、`magic_director`、`quick_timeline_ops`、`script_edit`、`transcript_edit`、`set_fx_stack`、`manage_keyframes`、`apply_layout_and_reframe`、`track_and_safe_zones`、`multicam_edit`、`ffmpeg_filter`、`manage_shape`、`set_clip_motion`、`manage_transition_clip`、`sound_library`、`merge_clips`、`manage_masks`、`enhance_and_stabilize`、`separate_vocals`、`generate_speech`、`record_voiceover`、`interactive_matte`、`manage_fx_packages`
- **`studio`（34）**：`get_studio_state`、`list_assets`、`import_asset`、`generate_asset_image`、`bake_refmod`、`update_asset`、`delete_asset`、`list_shots`、`add_shot`、`update_shot`、`reorder_shots`、`delete_shots`、`bind_shot_refs`、`set_shot_prompt`、`manage_takes`、`render_shot_draft`、`refine_shot`、`upscale_media`、`batch_render_shots`、`get_job_queue`、`cancel_job`、`wait_for_jobs`、`lint_h3_prompt`、`compare_takes`、`get_canvas_graph`、`mutate_canvas_graph`、`build_drama_workflow`、`apply_lip_sync`、`manage_templates`、`manage_stage3d`、`adapt_short_drama`、`manage_interactive_story`、`manage_sculta_3d`、`studio_shots_to_timeline`
- **`media`（12）**：`list_media`、`import_media`、`download_media`、`analyze_media`、`look_at_media`、`note_media`、`search_media`、`load_demo_media`、`remove_media`、`organize_media`、`relink_media`、`manage_proxies`
- **`export`（7）**：`get_frame`、`export`、`export_status`、`verify_export_qa`、`view_contact_sheet`、`manage_localization`、`list_recent_projects`
- **`system`（21）**：`get_project`、`set_sequence`、`playback`、`history`、`save_project`、`new_project`、`open_project`、`set_ui_state`、`get_workspace_state`、`batch_edit`、`project_health_check`、`case_library`、`model_manager`、`manage_tabs`、`get_telemetry`、`manage_shortcuts`、`app_updater`、`manage_versions`、`manage_timelines`、`manage_tela_workers`、`manage_engine`

**9 项 MCP Resources**（主 `directcut://` + 7 项 `directstudio://` 只读兼容）：`directcut://skills/director`、`directcut://skills/short-drama`、`directcut://skills/motion2va`、`directcut://skills/upscaler`、`directcut://skills/drama-byoa`、`directcut://skills/editor`、`directcut://project/current/state`、`directcut://project/current/canvas`、`directcut://tools/groups`。

**14 个 v2.x 兼容别名**（带 `_deprecation` 提示，计划 `v3.0.0` 移除）：`batch_studio_ops→batch_edit`、`set_studio_ui→set_ui_state`、`new_studio_project→new_project`、`open_studio_project→open_project`、`open_in_directcut→open_project`、`save_studio_project→save_project`、`export_rough_cut→export`、`export_to_directcut→export`、`verify_media_qa→verify_export_qa`、`get_shot_contact_sheet→view_contact_sheet`、`inspect_asset_frame→look_at_media`、`manage_subtitles→import_export_captions`、`synthesize_voiceover→generate_speech`、`get_hardware_and_tela_status→manage_engine`。
