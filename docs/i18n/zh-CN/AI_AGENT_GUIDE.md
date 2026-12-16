> **语言 / Languages**: [English](../../AI_AGENT_GUIDE.md) · **简体中文** · [日本語](../ja/AI_AGENT_GUIDE.md) · [한국어](../ko/AI_AGENT_GUIDE.md)

# DirectCut AI 智能体指南（`v1.0.0+` · 83/83 全软件 MCP）

> **编写目的**：本文档专为外部 AI 智能体（**Claude Code、Codex CLI、Cursor、Antigravity、Windsurf 或自研 MCP 客户端**）编写，帮助你在首次调用时即准确驱动 **DirectCut**，彻底避开盲剪、Schema 不匹配与色彩/排版陷阱。
> **中文完整实战手册**：[docs/培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md](../../培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md)

---

## 1. 心智模型与 DirectCut 的核心优势场景

**DirectCut** 是一款本地优先的 **C++20 + WebGPU（`wgpu-native`）+ FFmpeg 9.1 LGPL + `miniaudio`** 非线性视频编辑器，**全部 83 项能力** 均已完整暴露给 MCP 协议。

- **直接使用 DirectCut（100% 原生黄金场景）**：
  - 多镜头叙事短剧、音乐录影带（MV）、口播 / 播客粗剪与精剪（`remove_silences`、`transcript_edit`、`script_edit`）。
  - 左右分屏对比视频、Reaction 布局与多轨画中画（`apply_layout_and_reframe` → `set_pixel_slot`）。
  - 9:16 竖屏重构与避脸安全区（`apply_layout_and_reframe`、`track_and_safe_zones`）。
  - GPU 32³ `.cube` 3D LUT 调色（`set_grade`）、18 种 WGSL 特效（`set_fx_stack`）、16 种 GPU 转场（`set_transition`）、12 种专业文字动效（`add_title` + `set_title_style`）以及 `libass` 字幕压制（`set_captions`）。
  - 广播级母带输出（`-14.0 LUFS`、`<= -1.3 dBTP`、`0.0 ms` 音画漂移、精确 BT.709/BT.2020 色彩矩阵）与无损开放工程文件 **`.dcut` + `.room`**。
- **按需与上游动态图形引擎协同**：
  - DirectCut 是一款 **2D 多轨非编（NLE）**（支持 9 属性立方贝塞尔关键帧），**并非** Chromium HTML/CSS3D/SVG DOM 渲染器。
  - 若需要极其复杂的代码驱动动态图表、数字滚动计数、3D 透视相机摇移或 SVG 路径描边信息图，只需在 Remotion / Three.js / Blender 中渲染那几段短动画，再将完整成片、主讲人画面、左右对比 B-roll、转场、混音与 NVENC 导出统一交由 DirectCut 装配完成。
  - *注意*：如果你期望 `verify_export_qa` 获得 `100/100` 满分，请避免在 V1 主轨长时间放置无运动的纯静态 PNG 信息图（`> 6s`）——QA 门禁会主动将长静帧标记为 `FREEZE_FRAMES`。

---

## 2. 连接 DirectCut MCP（2 种传输方式）

### 方式 A — 桌面实时 Streamable HTTP MCP（推荐，支持可视化反馈）
启动 DirectCut 桌面端（会自动在环回地址 `http://127.0.0.1:47920/mcp` 拉起 MCP 服务）：

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

- **协议细节**：JSON-RPC 2.0 `POST /mcp`。保存并在后续调用中透传响应头 `Mcp-Session-Id`。
- **草稿沙箱**：调用 `draft_session({ action: "open" })` 获取 `token`，随后在编排多步剪辑期间将 `?draft=<token>` 拼接到 `/mcp` URL 后。最终通过 `draft_session({ action: "commit", token })` 提交或 `"discard"` 丢弃。
- **隔离的无头/CI 多实例启动（Windows）**：设置环境变量 `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`、`DIRECTCUT_NO_QUIT_PROMPT=1`、`DIRECTCUT_MCP_PORT=<free_port>` 并向 Electron 传入 `--user-data-dir=<temp_dir>`；从 stdout/stderr 读取 `MCP Server listening at http://127.0.0.1:<port>/mcp`。

### 方式 B — 无头 CLI Stdio MCP（零 GUI 窗口）
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "codex"]
    }
  }
}
```

---

## 3. 强制 6 步安全工作流（严禁盲剪）

1. **初始化与轨道搭建**：调用 `new_project({ title, width, height, fps, hdr })`，检查 `get_project()`，再通过 `add_track({ kind: "video" | "audio" })` 添加所需轨道。
2. **批量导入与 ID 映射**：调用 `import_media({ paths })`（单次调用分片控制在 `<= 25` 条路径），随后调用 `list_media()` 将规范化文件路径映射到 `asset.id`。
3. **先看后剪**：在选择出入点之前，先调用 `look_at_media`（接触表缩略图）、`analyze_media`（BPM / 峰值 / 静音段）或 `get_transcript`。
4. **在草稿沙箱内编排编辑**：
   - 打开 `draft_session({ action: "open" })`。
   - 调整片段变速时，**务必按“先放片段 → 立即调用 `set_speed(..., preserve_pitch: true)` → 读取更新后的 `end` → 再放下一段”的顺序执行**，以免后续片段时间点发生漂移。
   - 放置带音频流的静音 B-roll 视频时，检查 `add_clip` 返回的 `added`；若同时生成了联动的 `A*` 音频片段，调用 `detach_audio({ clip_id: vClip.id })`，接着调用 `delete_clips({ clip_ids: [aClip.id], ripple: false })`。
5. **视觉与健康巡检 + 双格式保存**：
   - 提交草稿（`draft_session({ action: "commit", token })`）。
   - 使用 `get_frame` / `view_contact_sheet` 抽查画面，并使用 `get_scopes` 核验色彩示波器。
   - 运行 `project_health_check({ auto_fix: false, check_loudness: true })`。
   - 始终通过 `save_project({ path })` 同时保存 `.dcut` 与 `.room` 两份工程文件，方便人工随时在桌面 UI 中打开微调。
6. **硬件导出与自动化 QA**：
   - 调用 `export({ ..., wait: false })`，轮询 `export_status({ action: "status", job_id })` 直至 `raw_status === "done"`，然后运行 `verify_export_qa`。

---

## 4. 高价值避坑清单与实测精确参数公式

| 主题 | 精确规则 / 必避陷阱 |
| :--- | :--- |
| **1. `add_*` 工具的返回 ID 结构差异** | `add_clip` 返回 `{ added: [{ id, track, start, end }, ...] }`（数组；可能同时包含 `V*` 与 `A*` 联动片段）。`add_title` 返回 `{ clip_id, added: { id, track, start, end }, clips: [...] }` —— 请读取 `res.clip_id \|\| res.added?.id \|\| res.added?.[0]?.id`。`add_solid` 返回数组 `[{ id, ... }]`。 |
| **2. 标题叠加防重叠定位** | `add_title` 支持在**单次调用内直接传入** `x`（`0..1`，中心）、`y`（`0..1`，中心）、`color`（`#RRGGBB`）、`bold`、`size` 与 `animation`（也可后续用 `set_title_style` 精调）。默认 `(x, y)` 为 `(0.5, 0.5)`；当在 `V4`/`V5` 叠放主标题 + 副标题时，务必传入不同的 `y` 值（例如 `0.42` 与 `0.58`）。 |
| **3. 加载 32³ `.cube` 3D LUT** | 请将 `.cube` 文件路径传入 `set_grade` 的 **`look`** 字段（而非 `lut`）：`set_grade({ clip_id, look: "path/to/film.cube", look_intensity: 1.0 })`。DirectCut 的 `grade_lut.wgsl` 在 GPU 上执行 32³ LUT，实测误差仅 `MAE = 0.309 / 255`。 |
| **4. 电影光学质感 `set_fx_stack` 标定** | 默认 `fx_post.wgsl` 阈值偏重常规剪辑强度。若配合柔肩暗脚 `.cube` LUT 追求克制的 35mm 胶片光学质感，请显式传参：`halation`（`intensity: 0.04`, `params: { threshold: 0.76 }`）、`vignette`（`intensity: 0.06`, `params: { radius: 0.95, softness: 0.55 }`）、`film_grain`（`intensity: 0.03..0.05`）。暗场镜头请保持 `clarity <= 0.10`（其在 RGB 空间运算）。 |
| **5. `set_transition` 精确接缝守卫** | `set_transition` 要求目标片段的 `start` 必须严格等于同轨前一片段的**实际帧对齐 `end`**（即 `add_clip` 返回的 `actualEnd`，切勿手动累加浮点数），且 `duration <= 0.4 * min(prevDur, curDur)`。 |
| **6. `set_captions`（`ffmpeg_ass`）字号与垂直边距** | 在 1080p `libass` 渲染下，`Fontsize` 度量的是完整 GDI 行高（约为 CSS `fontSize` 的 `0.78×`）。要匹配 CSS `64px` 粗体字幕视觉大小，请设 `size: 72..76`、`outline_width: 4.5..5.5`。精确底边距公式：`margin_v = round((1 - position) * 1080 - size * 0.35)`。若要在 `size = 52` 时对齐 `MarginV = 120px`，请传 `position: 0.872`。 |
| **7. 分屏与画中画的精确像素排布** | 优先使用 `apply_layout_and_reframe({ action: "set_pixel_slot", clip_id, shape: "rect"\|"rounded"\|"circle", x, y, width, height, focus_y })`，直接使用画布像素坐标（`1920×1080`）。循环拼接短 B-roll 时，每次循环将片段裁剪至帧边界对齐的 `srcDur - 2/fps`。 |
| **8. 广播级成片导出配方** | 始终传入 `codec: "h264"`, `color_space: "sdr"`, `quality: "high"`, `loudness: -14.0`, `mastering_engine: "ffmpeg_avfilter"`, `subtitle_engine: "ffmpeg_ass"`。可稳定交付 `0.0 ms` 音画漂移、`-14.0 LUFS`、`<= -2.0 dBTP` 与精确 `BT.709` 色彩矩阵标签。 |

---

## 5. 即拷即用 MCP 配方（3 套生产级模式）

### 模式 A — 32³ `.cube` LUT + 无框电影字幕戏剧镜头
```json
// 1. 加载 35mm 胶片柔肩暗脚 .cube LUT
{ "name": "set_grade", "arguments": { "clip_id": "<V1_ID>", "look": "C:/luts/drama_35mm.cube", "look_intensity": 1.0 } }
// 2. 克制的光学晕光与胶片颗粒
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "halation", "intensity": 0.04, "params": { "threshold": 0.76 } } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "film_grain", "intensity": 0.04 } }
// 3. 电影无框字幕（1080p 下 MarginV = 120px）
{ "name": "set_captions", "arguments": { "preset": "cinema_clean", "motion": "none", "anchor": "bottom_center", "size": 52, "position": 0.872, "text_color": "#F4F9FE", "outline": true, "outline_width": 2.0, "outline_color": "#121212", "pill_bg": false, "edit": [{ "at": 0.5, "text": "第一句台词" }, { "at": 3.2, "text": " " }] } }
{ "name": "ffmpeg_filter", "arguments": { "action": "set_subtitle_engine", "engine": "ffmpeg_ass" } }
```

### 模式 B — 1080p GPU 左右同框对比（零 OpenCV 开销）
```json
// V1 纯色底衬 + V2 左槽位 + V3 右槽位 + V4 透明 RGBA HUD PNG
{ "name": "add_solid", "arguments": { "color": "#0C1018", "start": 0, "duration": 35.375, "track": "V1" } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<LEFT_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<RIGHT_ID>", "shape": "rect", "x": 960, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
```

### 模式 C — 堆叠动效标题卡（单次定位 + 专业预设）
```json
{ "name": "add_title", "arguments": { "text": "主标题示例", "start": 0.08, "duration": 2.4, "track": "V4", "size": 104, "x": 0.42, "y": 0.42, "color": "#F6FAFF", "bold": true, "animation": "rapid_zoom", "animation_duration": 0.65, "animation_accent": "#FF7A1A" } }
{ "name": "add_title", "arguments": { "text": "副标题说明", "start": 0.25, "duration": 2.2, "track": "V5", "size": 48, "x": 0.42, "y": 0.58, "color": "#FFC44E", "bold": true, "animation": "blur_reveal", "animation_duration": 0.55 } }
```

---

## 6. 速查表：按分组列出全部 83 个 MCP 工具

- **媒体与 AI 分析（12）**：`list_media`、`import_media`、`download_media`、`analyze_media`、`get_transcript`、`look_at_media`、`note_media`、`search_media`、`organize_media`、`relink_media`、`transcribe_media`、`model_manager`
- **时间轴、脚本与多机位（25）**：`get_project`、`add_clip`、`add_title`、`move_clip`、`trim_clip`、`split_clip`、`delete_clips`、`freeze_frame`、`reverse_clip`、`detach_audio`、`duplicate_clip`、`add_track`、`set_track`、`delete_track`、`add_solid`、`set_solid_color`、`close_gaps`、`set_in_out`、`set_marker`、`delete_markers`、`set_sequence`、`quick_timeline_ops`、`script_edit`、`transcript_edit`、`multicam_edit`
- **特效、调色、关键帧与构图（16）**：`set_speed`、`set_speed_ramp`、`set_captions`、`import_export_captions`、`set_grade`、`list_looks`、`set_effects`、`set_transform`、`set_transition`、`set_title_style`、`copy_attributes`、`set_fx_stack`、`manage_keyframes`、`apply_layout_and_reframe`、`track_and_safe_zones`、`ffmpeg_filter`
- **音频、示波器与导出（10）**：`set_audio`、`remove_silences`、`measure_loudness`、`get_frame`、`get_histogram`、`get_scopes`、`view_contact_sheet`、`export`、`export_status`、`verify_export_qa`
- **导演编排、沙箱与桌面控制（20）**：`auto_edit`、`magic_director`、`batch_edit`、`draft_session`、`history`、`playback`、`new_project`、`open_project`、`save_project`、`load_demo_media`、`remove_media`、`project_health_check`、`case_library`、`manage_versions`、`set_ui_state`、`get_workspace_state`、`manage_tabs`、`get_telemetry`、`manage_shortcuts`、`app_updater`
