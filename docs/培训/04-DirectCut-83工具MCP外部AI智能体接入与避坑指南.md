> **语言 / Languages**: [English](../i18n/en/guides/04-mcp-83-tools-agent-guide.md) · **简体中文** · [日本語](../i18n/ja/guides/04-mcp-83-tools-agent-guide.md) · [한국어](../i18n/ko/guides/04-mcp-83-tools-agent-guide.md)

# DirectCut 83 工具 MCP 外部 AI 智能体接入与避坑实战指南（`v1.0.0+`）

> **目标读者**：所有准备通过 MCP 驱动 DirectCut 的外部 AI 编程/创作智能体（**Claude Code、Codex CLI、Cursor、Antigravity、Windsurf 或自研 Agent**）及其开发者。
> **英文机器速查版**：[docs/AI_AGENT_GUIDE.md](../AI_AGENT_GUIDE.md)

---

## 一、先建立准确心智模型：DirectCut 是什么、强在哪、边界在哪

DirectCut 是 100% 本地运行、MIT 开源的 **C++20 + WebGPU (`wgpu-native`) + FFmpeg 9.1 LGPL + `miniaudio`** AI 原生非编工作台，全软件 **83/83 项剪辑、调色、特效、音频、导出与质检能力**全部暴露给 MCP。

| 任务类型 | 推荐策略 | 原因 |
| :--- | :--- | :--- |
| **短剧混剪 / AI MV / 数字人口播 / 播客去气口 / 双屏同步评测 / 9:16 避脸竖屏** | **100% 全部交由 DirectCut 原生完成** | WebGPU 合成 + NVENC 导出实测 `52–107 fps`（较 Python/FFmpeg/Remotion 快 `4.3×–14.6×`）、全线 **`0.0 ms`** 绝对零漂移、`-14.0 LUFS / <= -2.0 dBTP` 广电一次通关，并同步保留 `.dcut` + `.room` 开放工程供人类随时进桌面端微调。 |
| **重度代码数据可视化长片**（滚动数字、SVG 曲线画线、CSS 3D 透视相机呼吸摇摆、聚光灯虚化卡片） | **混合黄金架构：上游代码引擎（Remotion / Three.js / Blender）仅出高动效信息图短段 + DirectCut 负责全片多轨总装与混音导出** | DirectCut 是 2D 轨道非编引擎（含 9 属性三次贝塞尔关键帧），不内置 Chromium DOM/SVG 引擎；若强行塞入大量 `>6s` 静态 PNG 卡，不仅缺少数据动画，`verify_export_qa` 也会诚实报 `FREEZE_FRAMES`。 |

---

## 二、30 秒两种接入方式（HTTP 实时可视 vs Headless 无头）

### 方式 A：Streamable HTTP MCP（连接桌面端，所见即所得实时预览 + 幽灵轨动画）
启动 DirectCut 桌面端后自动监听本地回环 `http://127.0.0.1:47920/mcp`（也可在软件内点一键配置向导自动写入各客户端）：

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

- **会话头透传**：首次 `initialize` 响应会返回 `Mcp-Session-Id`，后续所有 `tools/call` 务必在 HTTP Header 中原样带回。
- **沙箱试剪（强烈推荐）**：先调 `draft_session({ action: "open" })` 取到 `token`，把所有批量修改请求发往 `http://127.0.0.1:47920/mcp?draft=<token>`，审片满意后 `commit`，不满意一键 `discard` 零污染主时间线。
- **自动化脚本隔离多开（Windows）**：为避免污染用户正在剪辑的主窗口，启动 Electron 时设置环境变量 `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`、`DIRECTCUT_NO_QUIT_PROMPT=1`、`DIRECTCUT_MCP_PORT=<空闲端口>` 并传 `--user-data-dir=<临时目录>`，从标准输出捕获 `MCP Server listening at http://127.0.0.1:<port>/mcp` 即可完全隔离运行。

### 方式 B：Headless Stdio MCP（无窗口纯后台批处理）
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "antigravity"]
    }
  }
}
```

---

## 三、外部 AI 智能体防盲剪 6 步黄金 SOP

1. **建工程与轨位核对**：`new_project({ title, width, height, fps, hdr })` → 调 `get_project()` 确认初始轨数 → 按需 `add_track({ kind: "video" | "audio" })`。
2. **分批导入与路径映射**：`import_media({ paths })`（建议每批 `<= 25` 个文件）→ `list_media()` 用统一小写正斜杠路径映射 `path -> asset.id`。
3. **先看后剪（严禁盲剪）**：下刀前必须用 `look_at_media` 看接触表、`analyze_media` 拿 BPM/高光/静音区间或 `get_transcript` 读逐词时间戳。
4. **沙箱内顺序上轨与去自带音轨**：
   - 涉及变速时严格执行 **`add_clip` → 立即 `set_speed(..., preserve_pitch: true)` → 读取新 `end` → 放下一段**，严禁全铺完再批量变速导致时间线错位；
   - 若视频素材自带原声但需外接精混多轨音频，从 `add_clip` 返回的 `added` 数组中检查是否存在 `A*` 音频片段，如有则紧跟 `detach_audio({ clip_id: vClip.id })` + `delete_clips({ clip_ids: [aClip.id], ripple: false })`。
5. **多维自检 + 双工程落盘**：
   - `draft_session({ action: "commit", token })` 提交；
   - 调用 `get_frame` / `view_contact_sheet` 抽检头中尾画面，调用 `get_scopes` 检查曝光与偏色；
   - 调用 `project_health_check({ auto_fix: false, check_loudness: true })` 排除失联/黑场/爆音；
   - **强制同步落盘 `.dcut` 与 `.room`**（两次 `save_project`），确保人类随时能在桌面端继续微调。
6. **硬件导出 + QA 闭环**：
   - 调用 `export({ ..., wait: false })` → 轮询 `export_status` 直到 `raw_status === "done"` → 调用 `verify_export_qa` 校验分辨率、帧率、黑帧、冻帧、安全区与最终响度。

---

## 四、一线真机踩坑排雷与精确换算手册（读完少走 90% 弯路）

### 坑 1：不同 `add_*` 工具的返回结构差异（及新补丁兼容写法）
- `add_clip` 返回 `{"added": [{ "id": "...", "track": "V1", "start": 0, "end": 4.2 }, ...]}`（**数组**，含音视频关联双项）；
- `add_solid` 返回 `[{ "id": "...", ... }]`（片段数组）；
- `add_title` 现已升级为统一向后兼容返回：`{"clip_id": "...", "added": { "id": "...", "track": "V4", "start": ..., "end": ... }, "clips": [...]}`。
- **推荐通用取 ID 写法**：
  - 标题：`const titleId = res.parsed?.clip_id || res.parsed?.added?.id || res.parsed?.added?.[0]?.id`
  - 并且 **`add_title` 现已直接支持可选参数 `x`（`0..1`）、`y`（`0..1`）、`color`（`#RRGGBB`）、`bold`**，双轨主副标题一步定位即可避免全堆在默认 `(0.5, 0.5)` 重叠！

### 坑 2：挂载自定义 32³ `.cube` 3D LUT 要传 `look`，不是 `lut`！
- `set_grade` 的内置风格与外部 `.cube` LUT 共用 **`look`** 参数 + **`look_intensity`**（`0.0..1.0`）：
  ```json
  { "name": "set_grade", "arguments": { "clip_id": "<CLIP_ID>", "look": "C:/luts/drama_35mm_soft_toe.cube", "look_intensity": 1.0 } }
  ```
- **实测红利**：把定制 Python/CPU 35mm 软黑脚（`k_toe`）+ `tanh` 高光柔肩 + 高光去饱和曲线烘焙成 `32³ .cube` 喂给 `set_grade`，DirectCut 在 WebGPU `grade_lut.wgsl` 上单帧误差仅 **`MAE = 0.309 / 255`**，实测将 4 镜短剧与 CPU 光学栈原版的全画幅 `SSIM` 从 `0.8215` 直接拉升至 **`0.9743`（最高 `0.9827`）**，同时提速 `6.6×`！

### 坑 3：`set_fx_stack` 电影光学参数安全区（别全用默认值叠暗场）
- `fx_post.wgsl` 默认阈值偏通用风格化，在暗场写实人像中直接高强度堆叠容易压低暗部黑脚与拉高饱和度：
  - `halation`：默认阈值 `0.58` 会让中亮肤色泛红，写实电影请显式传 `params: { threshold: 0.76 }` + `intensity: 0.04~0.06`；
  - `vignette`：默认 `r_inner = 0.32` 起压暗，柔和电影暗角请传 `params: { radius: 0.95, softness: 0.55 }` + `intensity: 0.05~0.07`；
  - `film_grain`：细腻 35mm 银盐请控在 `intensity: 0.03~0.05`；
  - `clarity`：在 RGB 三通道增强反差，暗场短剧建议关闭或 `<= 0.08`（由 3D LUT 控影调）。

### 坑 4：`set_transition` 报 `Nothing ends where this clip starts on its track`
- DirectCut 要求相邻两个片段在轨道上严格头尾无缝贴合（帧对齐）。
- **正确做法**：永远用上一镜 `add_clip` 返回对象里的 **`actualEnd`** 作为下一镜的 `start`，不要自己用浮点持续累加；且转场时长严格钳制为 `Math.min(reqDur, prevDur * 0.4, curDur * 0.4)`。

### 坑 5：`set_captions`（`ffmpeg_ass` 引擎）字号与 `MarginV` 精确换算
- `libass` 的 `Fontsize` 按 Windows GDI 整行高度计算，视觉实字高约为 CSS `fontSize` 的 **`0.78×`**：
  - 电影单行无框短剧字幕：`preset: "cinema_clean", size: 52, outline_width: 2.0`；
  - 1080p 科普/教学强可读大字（对齐 CSS `64px`）：建议设 **`size: 72~76, outline_width: 4.5~5.5`**。
- DirectCut 内部计算底边距的精确公式（`ffmpeg_filter.cpp:449`）：
  $$\text{MarginV} = \mathrm{round}\big((1 - \text{position}) \times H - 0.35 \times \text{size}\big)$$
  - 例如 1080p 下想严格对齐 `MarginV = 120px`（`size = 52`），反推应传 **`position = 0.872`**；教学片对齐 `top = 922`（底距 `~94px`）应传 **`position = 0.89`**。

### 坑 6：左右双屏与画中画优先用 `set_pixel_slot`
- 与其手工换算 `set_transform` 的归一化位移/缩放，直接调用：
  ```json
  { "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<CLIP_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
  ```
- 支持 `rect` / `rounded` / `circle` 三种裁切形状，像素级精准贴合透明 RGBA HUD PNG，零 CPU 缩放损耗。循环垫片时将每段单次时长控制在 `srcDur - 2/fps` 并对齐帧网格。

### 坑 7：广电级零漂移导出黄金参数
```json
{
  "name": "export",
  "arguments": {
    "output_path": "E:/out/master_1080p.mp4",
    "format": "mp4",
    "shape": "original",
    "height": 1080,
    "codec": "h264",
    "color_space": "sdr",
    "quality": "high",
    "include_audio": true,
    "loudness": -14.0,
    "mastering_engine": "ffmpeg_avfilter",
    "subtitle_engine": "ffmpeg_ass",
    "wait": false
  }
}
```
- 结合 `BT.709 / BT.2020` 全链路 `sws_setColorspaceDetails` 色彩矩阵精准校准，实测全线达成 **`0.0 ms` 绝对音画同步、`-14.0 LUFS`、`<= -2.0 dBTP`、标准 `BT.709 (tv)` 合规输出**。

---

## 五、三大高频体裁编排模板速览

1. **叙事短剧 / AI MV（1 轨视频 + 3–4 轨音频）**：`V1` 顺切镜头 + `set_grade(look=".cube")` + 轻微 `halation/vignette/film_grain`；`A1` 对白（可用 `ffmpeg_filter` 挂 `broadcast_voice` 或 `highpass`），`A2–A4` 分轨放环境底噪、Foley 与 `450ms` 提前 J-Cut 声景；`set_captions("cinema_clean")` + `ffmpeg_ass`。
2. **左右双屏评测大片（4 轨视频 + 1–2 轨音频）**：`V1` `add_solid` 纯色底板 → `V2` 左槽 `set_pixel_slot(0, 244, 960, 540)` → `V3` 右槽 `set_pixel_slot(960, 244, 960, 540)` → `V4` 1920×1080 透明 HUD PNG → `A1` 48kHz 同步原声 + `set_marker` 章节标。
3. **深度科普教学混合总装（6 轨视频 + 3 轨音频）**：`V1` 主播口播镜 + 蓝图/白纸底板 + Remotion 导出的高动效信息图短片（配 `set_transition` 16 种 GPU 转场）→ `V2/V3` 双屏实拍对比 `set_pixel_slot` → `V4/V5` `add_title` 一步定位主副动效标题 + 透明 HUD → `V6` 右下常驻印章 → `A1` 人声（`broadcast_voice`）+ `A2/A3` 交替防碰撞卡点 SFX → `set_captions` + NVENC 极速总装。
