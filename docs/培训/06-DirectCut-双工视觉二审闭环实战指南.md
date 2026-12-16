> **语言 / Languages**: [English](../i18n/en/guides/06-dual-review-visual-qa-guide.md) · **简体中文** · [日本語](../i18n/ja/guides/06-dual-review-visual-qa-guide.md) · [한국어](../i18n/ko/guides/06-dual-review-visual-qa-guide.md)

# DirectCut 双工视觉二审闭环实战指南（`v1.1.0+`）

> **作者**：方知微（DirectCut Project）  
> **适用工具**：`#75 verify_export_qa` · `#76 view_contact_sheet` · `#41 draft_session` · `#44 batch_edit`

在 AI 自动剪辑工作流中，负责初剪的导演智能体往往只关注“片段是否上轨、对白是否连贯”，很容易出现**单一机位停留超过 4.2 秒（节奏呆板）**、**局部高光过曝死白**、**底区字幕垂直位置前后乱跳**等“看似剪完了、但成片质感拉胯”的问题。

DirectCut 围绕 **「机器量化体检 + 高密图板视觉二审 + `?draft=` 沙箱定点返修」** 构建了**双工视觉二审闭环（Dual-Review Loop）**，让「初剪制作模型」与「独立视觉审片模型」职责分离、基于事实数据协同打磨成片。

---

## 1. 闭环架构总览

```text
初剪导演导出成片 (export)
   │
   ▼
[机器量化体检] #75 verify_export_qa (单遍 FFmpeg + BS.1770-4)
   ├─ 黑帧 / 冻帧 / >4.2s 呆板静机位 / 高光过曝 / 字幕 Y 跳变 / 静音 / 削波
   └─ 自动生成结构化 repair_patches[] (含 time、suggested_tool、arguments_hint)
   │
   ▼
[高密图板展开] #76 view_contact_sheet (review_36 / review_108)
   └─ 支持 source="file" 直扫成片，按 6×6 自动分页落盘 review_sheet_01.jpg..NN.jpg
   │
   ▼
[独立视觉二审] 外部视觉模型/人类审片官核验 36/108 帧图板 + repair_patches
   │
   ▼
[沙箱定点返修] #41 draft_session(create) → #44 batch_edit / set_grade / set_transform / set_captions
   └─ 核验无误后 commit，否则 discard 回滚 → 重新导出复检放行
```

---

## 2. 双核心工具升级详解

### 2.1 `#76 view_contact_sheet`：36 / 108 帧分页审片图板与直扫成片

升级后的 `view_contact_sheet` 既可在 MCP 响应内直接返回 Base64 JPEG 供多模态模型直接识图，也可指定 `output_dir` 将图板持久化写入磁盘以便人工或批处理审片。

| 参数 | 类型 / 可选值 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `source` | `"timeline"` \| `"asset"` \| `"file"` | `"timeline"` | 新增 `"file"` 模式，无需建工程即可直扫任意 MP4/MOV 成片 |
| `path` | `string` | `""` | 当 `source="file"` 时必填，成片绝对路径 |
| `preset` | `"custom"` \| `"review_36"` \| `"review_108"` | `"custom"` | `review_36` 默认 `36` 帧（1 张 6×6）；`review_108` 默认 `108` 帧（3 张 6×6） |
| `count` | `integer (1..108)` | `6`（`review_36`=36，`review_108`=108） | 全片/指定区间内均匀采样的总帧数 |
| `cols` | `integer (1..8)` | `3`（预设模式为 `6`） | 每页图板列数 |
| `frames_per_sheet` | `integer (1..36)` | `36` | 单页最大贴片数量；当 `count > frames_per_sheet` 时自动分页 |
| `tile_width` | `integer (120..640)` | `320`（预设模式为 `240`） | 单个缩略图宽度（自动偶数对齐） |
| `jpeg_quality` | `integer (2..15)` | `5` | FFmpeg MJPEG 质量系数，数值越小画质越锐利 |
| `output_dir` | `string` | `""` | 可选磁盘目录；传入后按 `review_sheet_01.jpg`..`review_sheet_NN.jpg` 写入并在 `sheets[].path` 返回路径 |

**返回 JSON 关键字段**：
- `sheet_count`：总分页数（例如 `review_108` 返回 `3`）
- `sheets[]`：每页元数据数组，含 `sheet_index`、`width`、`height`、`cols`、`rows`、`frame_start`、`frame_end`、`count`、`bytes` 与可选 `path`
- `tiles[]`：每格采样点索引、所属页码、角标 `label`（如 `[1] 0.00s`）及精确时间戳 `time`

### 2.2 `#75 verify_export_qa`：呆板静机位 / 过曝 / 字幕跳变与 `repair_patches`

`verify_export_qa` 在原有的单遍 FFmpeg + BS.1770-4 解码扫描（黑屏、冻帧、静音、真峰值削波 `> -0.3 dBTP`、响度偏移、封装参数错配、5% 边缘安全区文字裁切）基础上，新增三大画面节律与光学质检指标，所有新增阈值均支持传入 `<= 0` 单独关闭：

| 新增参数 | 默认值 | 检测目标 & 输出指标 | 触发告警 `code` |
| :--- | :--- | :--- | :--- |
| `max_static_shot_sec` | `4.2`（秒） | 画面极低运动（`mad < 6.5 && luma_delta < 10.0`）持续超时，自动排除已判定为 `freeze_segments`（重叠 `>= 80%`）的硬冻帧，产出 `metrics.static_shot_segments` | `STATIC_SHOT_TOO_LONG` |
| `overexposure_luma_pct` | `12.0`（`%`） | 单帧亮度 `luma >= 245` 像素占比超标，产出 `metrics.overexposed_frames`、`metrics.peak_overexposure_pct` 与 `metrics.overexposed_segments` | `OVEREXPOSED_FRAMES` |
| `subtitle_jump_ratio` | `0.06` | 非切镜状态下（`mad < 22.0`）底部字幕条垂直位置归一化跳变超出阈值，产出 `metrics.subtitle_y_jumps[]`（含 `time`、`prev_y_norm`、`cur_y_norm`、`delta_y_norm`、`delta_px`） | `SUBTITLE_Y_JUMP` |

同时，返回体根部新增 **`repair_patches[]`** 数组，将每一个 `issues[]` 自动映射为标准返修动作建议：

| `issue_code` | 默认 `suggested_tool` | 典型 `arguments_hint` |
| :--- | :--- | :--- |
| `STATIC_SHOT_TOO_LONG` | `set_transform` | `{ "time": ..., "scale": 1.12, "move": "inOut", "note": "Insert cut/B-roll or Ken Burns punch-in" }` |
| `OVEREXPOSED_FRAMES` | `set_grade` | `{ "time": ..., "highlights": -0.25, "exposure": -0.20 }` |
| `SUBTITLE_Y_JUMP` | `set_captions` | `{ "position": 0.84, "anchor": "bottom_center", "note": "Normalize caption vertical anchor/position" }` |
| `BLACK_FRAMES` | `close_gaps` | `{ "track": "V1", "at": ... }` |
| `FREEZE_FRAMES` | `trim_clip` | `{ "at": ..., "note": "Trim held/frozen tail or insert B-roll" }` |
| `AUDIO_CLIPPING` / `LOUDNESS_DEVIATION` | `set_audio` | `{ "target_lufs": -14.0, "true_peak_ceiling_db": -1.3 }` |
| `AUDIO_SILENCE` | `remove_silences` | `{ "threshold_db": -38.0, "min_silence_sec": 0.5 }` |

---

## 3. 五步标准实战 SOP（含 MCP 调用示例）

### 第 1 步：导出待审样片
先通过 `export` 产出初剪版本（建议 `mp4` / `h264_nvenc` 快速出样），记录输出绝对路径（例如 `E:/renders/draft_cut_v1.mp4`）。

### 第 2 步：运行单遍量化体检
```json
{
  "tool": "verify_export_qa",
  "arguments": {
    "path": "E:/renders/draft_cut_v1.mp4",
    "expected_width": 1920,
    "expected_height": 1080,
    "expected_fps": 60,
    "target_lufs": -14.0,
    "max_static_shot_sec": 4.2,
    "overexposure_luma_pct": 12.0,
    "subtitle_jump_ratio": 0.06
  }
}
```
> 若返回的 `passed === true` 且 `score === 100`，仍建议走完第 3 步做全局视觉语义核对（防止“参数达标但构图/剧情不连贯”）。

### 第 3 步：生成 36 帧或 108 帧高密全景图板
- 短视频（15–60s）推荐使用 `review_36`（1 张 `6×6`）：
```json
{
  "tool": "view_contact_sheet",
  "arguments": {
    "source": "file",
    "path": "E:/renders/draft_cut_v1.mp4",
    "preset": "review_36",
    "output_dir": "E:/renders/review_boards"
  }
}
```
- 长视频（>60s）推荐使用 `review_108`（3 张 `6×6` 自动分页写入 `review_sheet_01.jpg` ~ `review_sheet_03.jpg`）：
```json
{
  "tool": "view_contact_sheet",
  "arguments": {
    "source": "file",
    "path": "E:/renders/draft_cut_v1.mp4",
    "preset": "review_108",
    "output_dir": "E:/renders/review_boards"
  }
}
```

### 第 4 步：独立二审模型阅图并在 `?draft=` 沙箱中执行定点返修
1. 将 `review_sheet_*.jpg` 与 `repair_patches[]` 一并交由独立的视觉二审模型/审片员，定位需要修改的时间点 `time` 与目标片段。
2. 先创建隔离草稿沙箱，避免污染主时间轴工程：
```json
{
  "tool": "draft_session",
  "arguments": { "action": "create", "label": "dual-review-fix" }
}
```
3. 根据 `repair_patches` 的 `suggested_tool` 与 `arguments_hint`，对准相应 clip 执行返修（例如给超过 4.2s 的静态镜头加缓推、给过曝镜头降高光与曝光、统一字幕 `position=0.84`）。可直接使用 `batch_edit` 一次性合并提交多个原子操作。
4. 沙箱内用 `view_contact_sheet(source="timeline", preset="review_36")` 确认修复生效后，提交沙箱合并至主工程：
```json
{
  "tool": "draft_session",
  "arguments": { "action": "commit" }
}
```

### 第 5 步：重新导出并二次复检放行
执行正式 `export`（如 `E:/renders/final_cut_v2.mp4`），再次调用 `verify_export_qa` 验证各项异常清零且 `score == 100`，闭环结束。

---

## 4. 常见场景阈值调校与避坑

1. **教程录屏 / PPT 解说类静态画面**：大段界面停留超过 4.2s 属于正常表现，可将 `max_static_shot_sec` 放宽至 `10.0` 或设为 `0` 关闭该项检测，避免无意义的 `STATIC_SHOT_TOO_LONG` 干扰评分。
2. **高概念闪白转场 / 极亮科技感背景**：若片头或转场有意设计短暂大面积高亮，可将 `overexposure_luma_pct` 调高至 `25.0` 或 `0`（关闭），或者仅对主镜头时间段人工对照图板确认。
3. **跨切镜时的假性字幕位置跳变**：如果同一段画面在人物切换镜头时更换了字幕样式，内部已使用 `mad < 22.0` 过滤硬切镜；若仍有连续渐隐叠化切镜触发告警，建议先用 `view_contact_sheet` 查看对应 `time` 前后两格再决定是否统一 `set_captions`。
4. **`output_dir` 缓存清理**：`view_contact_sheet` 每次写入 `review_sheet_01.jpg..NN.jpg` 会覆盖同名文件，若先前用过 `review_108`（3 张）而下一次改用 `review_36`（1 张），建议为每轮审片新建子目录（如 `round_01/`、`round_02/`），避免旧的 `02`/`03` 图板混淆。
