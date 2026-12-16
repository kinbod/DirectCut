> **语言 / Languages**: [English](../i18n/en/guides/05-portrait-matte-text-behind-guide.md) · **简体中文** · [日本語](../i18n/ja/guides/05-portrait-matte-text-behind-guide.md) · [한국어](../i18n/ko/guides/05-portrait-matte-text-behind-guide.md)

# 05 · DirectCut 无绿幕 AI 人像抠像与「一键字在人后」实战案例手册

> 适用版本：DirectCut `v1.0.0+`（Commit `001a97c` 及以上）· 底层引擎：`MODNet Portrait Matting (ONNX, Apache-2.0)` + 纯 C++20 快速引导滤波离线回退 + `wgpu-native` WGSL 三明治合成器

![DirectCut 无绿幕 AI 人像抠像与一键字在人后实战效果四联图](../assets/portrait-matte-showcase.jpg)

---

## 一、功能概述与双引擎架构

传统剪辑软件想把巨大标题放进「人物背后」，往往需要绿幕拍摄、再手动复制一份前景层叠加遮罩，一旦调整文字时间或开启 `Auto-Reframe` 竖屏重排极易错位。DirectCut 原生内置 **AI 人像抠像（`portrait_matte`）**：

1. **两种开箱即用模式**：
   - **纯抠像换背景（`mode: "cutout"`）**：自动去除复杂自然背景，将人像直接透出至下层轨道（海滨实景、演播室、纯色/模糊背景等）。
   - **一键「字在人后」（`mode: "text_behind"`）**：**无需手动复制人物轨道**。只需在单条视频/图片片段开启 `text_behind`，渲染器会在同一帧自动构建四层物理三明治结构：
     ```text
     [Layer 4 顶层] CaptionTrack 语音字幕（永远居最上层，确保说话字幕不被人物遮挡）
     [Layer 3 前景] AI 抠出的人像前景 Matte 层（自动剥离阴影与底框）
     [Layer 2 中景] 上方视频轨叠加的大字标题 / 12 种专业文字动效
     [Layer 1 底图] 原始实景背景帧
     ```
     当该片段上方不存在重叠 `Text` 片段时，引擎会自动跳过抠像零开销直通渲染。
2. **双层推理策略（Apache-2.0 合规，零权重随包分发）**：
   - **主力神经网络模式（`modnet_onnx`）**：支持在软件内按需下载第 9 款内置开源模型 **`onnx-modnet-portrait`**（`MODNet Portrait Matting ONNX`，`25,888,640 B ≈ 24.7 MB`，`Apache-2.0` 协议），经本地 `ONNX Runtime (C API v28)` 推理实现发丝与复杂日光逆光场景零穿帮抠像。
   - **零依赖离线回退（`builtin_portrait_cv`）**：未下载模型或离线环境时自动切换至纯 C++20 实现（边缘背景采样 + BT.601 YCbCr 肤色似然 + 椭圆中心先验 + Fast Guided Filter 快速引导滤波），适合纯色或高对比背景应急预览。
3. **64 槽 LRU 帧级缓存**：相同内容指纹与抠像参数的静止/重复帧二次访问直接命中缓存（1080p `get_frame` 实测从 `117–276 ms` 降至 `15–21 ms`）；切换模型时自动原子失效旧缓存。

---

## 二、准备：按需下载 `MODNet` 模型（推荐，仅 25MB）

> **开源合规说明**：DirectCut 安装包本身不包含任何 AI 模型权重。`onnx-modnet-portrait` 由用户按需本地下载至 `%LOCALAPPDATA%\DirectCut\Models\`，独立遵守上游 `Apache-2.0` 许可协议。

- **桌面端操作**：打开右上角 **设置（Settings）→ 模型管理（Models）**，找到 **「MODNet 人像抠像（`onnx-modnet-portrait`）」**，点击 **下载并激活**（国内网络环境可切换 `hf-mirror` 镜像）。
- **AI Agent / MCP 一键下载激活**：
  ```json
  {
    "name": "model_manager",
    "arguments": {
      "action": "download",
      "model_id": "onnx-modnet-portrait",
      "activate": true
    }
  }
  ```

---

## 三、桌面端 4 步实操指南（以真实 2K 日光工作室素材为例）

### 场景 A：一键「字在人后」+ 12 种文字动效 + 顶层字幕

1. **导入素材铺底**：把无绿幕自然日光实拍人像放上 `V1` 轨道（`0.0s–4.0s`）。
2. **开启「字在人后」**：选中 `V1` 人像片段，打开右侧 **效果（Effects）检查器 → AI 人像抠像（Portrait Matte）**：
   - 打开开关，模式选择 **字在人后（Text Behind Person）**；
   - 默认推荐参数：`阈值 Threshold = 50`、`羽化 Feather = 8`、`边缘收缩/扩展 Erode = 0`。
3. **叠加背后大字与动效**：在 `V2` 轨道同时间段添加大字标题 `"DIRECTCUT"`（建议字号 `220–260`、高对比色如 `#FFD61F`、垂直位置 `y = 0.44` 让字符正好穿过肩颈与双耳两侧），并可叠加任意 **12 种文字动效**（如 `blur_reveal` 模糊渐显），文字会自动从人物背后柔和浮现。
4. **添加语音/口播字幕**：在顶部字幕轨导入 `.srt` 或使用语音转字幕；因为 `CaptionTrack` 严格合成于人像前景层之上，底部口播字幕会稳定呈现在最前方、不会被衣领或手臂挡住。

### 场景 B：无绿幕人像抠像换背景（`cutout`）

1. 将目标新背景（如阳光海滨露台空镜）放入 `V1` 轨道；
2. 将实拍人像素材放入 `V2` 轨道上方；
3. 选中 `V2` 人像片段，在 **效果 → AI 人像抠像** 中开启并切换为 **纯抠像（Cutout）**；
4. 若新旧背景反差极大且人物外轮廓有轻微原背景溢边，可将 **缩边（Erode）** 调至 `+2 ~ +6`、**羽化（Feather）** 调至 `5 ~ 8` 完成自然融合。

---

## 四、AI Agent（MCP）完整自动化剧本（三幕 1080p60 Showcase）

任何接入 `DirectCut` HTTP MCP（默认 `http://127.0.0.1:47920/mcp` 或无头服务 `directcut-cli --mcp-serve --port 47935`）的智能体可直接复现本次实测的三幕成片（`0–3s` 原片展示 → `3–7s` 字在人后 → `7–10.5s` 无绿幕海滨换景）：

```jsonc
// 1. 新建 1080p60 工程并创建 V2/V3 视频轨
{ "tool": "new_project", "arguments": { "title": "Portrait_Matte_Case.dcut", "width": 1920, "height": 1080, "fps": 60 } }
{ "tool": "add_track", "arguments": { "kind": "video" } }
{ "tool": "add_track", "arguments": { "kind": "video" } }

// 2. 导入自然光人像与实景背景
{ "tool": "import_media", "arguments": { "paths": ["D:/assets/portrait_creator_studio.png", "D:/assets/bg_sunlit_coast_studio.png"] } }

// 3. 第一幕（0.0–3.0s）：零绿幕原片 + 左上角标识
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V1", "start": 0.0, "duration": 3.0 } }
{ "tool": "add_title", "arguments": { "track": "V2", "start": 0.2, "duration": 2.6, "text": "ORIGINAL · 无绿幕实景原片", "size": 46, "bold": true, "color": "#FFFFFF", "x": 0.24, "y": 0.12 } }

// 4. 第二幕（3.0–7.0s）：V1 开启 text_behind + V2 放置 blur_reveal 大字
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V1", "start": 3.0, "duration": 4.0 } }
{ "tool": "set_effects", "arguments": { "clip_id": "<ACT2_CLIP_ID>", "portrait_matte": { "on": true, "mode": "text_behind", "threshold": 50, "feather": 8, "erode": 0 } } }
{ "tool": "add_title", "arguments": { "track": "V2", "start": 3.1, "duration": 3.8, "text": "DIRECTCUT", "size": 240, "bold": true, "color": "#FFD61F", "x": 0.5, "y": 0.44, "animation": "blur_reveal", "animation_duration": 0.85 } }

// 5. 第三幕（7.0–10.5s）：V1 放海滨背景 + V2 人像开启 cutout + V3 slice_split 标题
{ "tool": "add_clip", "arguments": { "asset_id": "<BG_ID>", "track": "V1", "start": 7.0, "duration": 3.5 } }
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V2", "start": 7.0, "duration": 3.5 } }
{ "tool": "set_effects", "arguments": { "clip_id": "<ACT3_CLIP_ID>", "portrait_matte": { "on": true, "mode": "cutout", "threshold": 50, "feather": 8, "erode": 2 } } }
{ "tool": "add_title", "arguments": { "track": "V3", "start": 7.15, "duration": 3.2, "text": "CUTOUT · MODNet ONNX", "size": 46, "bold": true, "color": "#FFFFFF", "x": 0.22, "y": 0.12, "animation": "slice_split", "animation_duration": 0.7, "animation_accent": "#FFD61F" } }

// 6. 导入顶层字幕（自动置于所有前景人物之上）
{ "tool": "import_export_captions", "arguments": { "action": "import", "path": "D:/assets/showcase.srt", "format": "srt" } }
{ "tool": "set_captions", "arguments": { "size": 46, "position": 0.86, "preset": "bold_outline" } }

// 7. 视觉抽检、健康体检、双工程保存与 1080p60 NVENC 导出
{ "tool": "get_frame", "arguments": { "time": 5.0 } }
{ "tool": "project_health_check", "arguments": {} }
{ "tool": "save_project", "arguments": { "path": "D:/out/portrait_matte_case.dcut" } }
{ "tool": "save_project", "arguments": { "path": "D:/out/portrait_matte_case.room" } }
{ "tool": "export", "arguments": { "format": "mp4", "height": 1080, "codec": "h264", "quality": "high", "include_audio": false, "output_path": "D:/out/portrait_matte_showcase_1080p60.mp4", "wait": true } }
```

---

## 五、参数调优秘籍与避坑清单

| 参数 / 场景 | 取值范围 | 实战建议与注意事项 |
|---|---|---|
| `threshold`（阈值） | `0..100`（默认 `50`） | 控制前景置信度分界点。暗光/复杂背景可适度下调至 `42–48` 保留碎发；若背景杂物略被误纳入前景可升至 `52–58`。 |
| `feather`（羽化） | `0..100`（默认 `8`） | 边缘柔化像素带。推荐 `5–10`；做大字 `text_behind` 时轻微羽化（`6–8`）可让肩膀与字符交界极其自然。 |
| `erode`（缩边/扩边） | `-50..50`（默认 `0`） | **正值向内收缩**，**负值向外扩张**。换掉浅色背景移入深色夜景时建议 `erode = 2..5` 消去亮边；极细发丝保留可取 `-2..0`。 |
| 适用片段类型 | 仅 `Video` / `Image` | `set_effects` 对纯音频（`Audio`）片段开启 `portrait_matte` 会直接校验报错拒绝；粘贴属性（`copy_attributes`）亦会跳过不兼容片段。 |
| 复杂实景推荐引擎 | `modnet_onnx` 优先 | 面对大面积落地窗反光、近肤色服装或杂物书架等真实场景，离线 `builtin_portrait_cv` 因依赖色彩/边缘启发式可能漏抠，务必激活 `onnx-modnet-portrait`。 |
| 轨道与文字位置关系 | `V(text) > V(person)` | 使用 `text_behind` 时，文字片段必须放在开启抠像的人像片段**上方轨道**（例如人像在 `V1`、大字在 `V2`）；若文字字号太小完全躲在背景空隙里就看不出“穿过人物背后”的纵深感，建议大字横向跨过肩部或头部边缘。 |
| 无头 CLI 调度保活 | `stdin` 管道 | 在外部脚本调用 `directcut-cli --mcp-serve --port <P>` 时，请保持 `stdin` 为 `pipe` 状态（主线程监听标准输入直到 `quit`/`exit` 或 EOF 才退出）。 |
