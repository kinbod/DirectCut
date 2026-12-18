<div align="center">

<img src="apps/desktop/build/icon.png" alt="DirectCut Logo" width="108" />

# DirectCut

**开源、本地优先的 AI 原生视频剪辑工作台 —— C++20 & WebGPU 4K 135 FPS（缓存 363.9 FPS）实时合成、89/89 全软件 MCP 可控、剪映风格四区专业工作台、零月费、100% 兼容 `.room` 工程格式。**

[![正式版 v1.5.0](https://img.shields.io/badge/正式版-v1.5.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![Windows x64 下载](https://img.shields.io/badge/下载-Windows%20x64-0078d6?style=for-the-badge&logo=windows)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![MCP 工具 89/89](https://img.shields.io/badge/MCP%20工具-89%2F89%20(100%25)-10b981?style=for-the-badge)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![4K GPU 135 FPS](https://img.shields.io/badge/4K%20GPU-135.2%20FPS-8b5cf6?style=for-the-badge)](#已验证的-v150-实测性能与质量门禁)
[![License GPLv3 OR Commercial](https://img.shields.io/badge/License-GPLv3%20%2F%20Commercial-3b82f6?style=for-the-badge)](LICENSE)

[![三端 CI](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml/badge.svg)](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml)

[下载 v1.5.0](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) ·
[AI 实时剪辑演示](#-ai-实时自动剪辑演示) ·
[30 秒接入智能体](#-快速上手下载安装包与-30-秒接入-ai) ·
[AI 智能体指南](docs/i18n/zh-CN/AI_AGENT_GUIDE.md) ·
[核心能力](#-核心能力与可视化画廊) ·
[性能基准](#已验证的-v150-实测性能与质量门禁) ·
[常见问题](#-常见问题-faq) ·
[English](README.md) ·
[日本語](README.ja.md) ·
[한국어](README.ko.md)

<br />

<img src="docs/assets/hero-workspace.jpg" alt="DirectCut v1.5.0 剪映风格四区桌面工作台 —— 常驻 7 类左侧资源坞、WebGPU 实时预览、5 组属性检查器、多时间线多轨时间轴与 89 工具 MCP 状态" width="100%" />

<sub><em>剪映风格四区工作台：常驻 7 类资源坞与 30fps 悬停实时预览卡片、WebGPU 零拷贝预览合成器、右侧 5 组一级属性面板、帧精确磁性多时间线与 89 工具 MCP 控制中枢 100% 运行在本地机器上。</em></sub>

</div>

---

## ✨ 为什么选择 DirectCut？

市面上的 AI 视频工具，要么要求付费订阅并把原始素材传上云端，要么只在传统软件角落挂个“聊天框”，连一条贝塞尔关键帧都调不动。**DirectCut 从底层架构出发解决这一断层**：它是一套基于 **C++20 + `wgpu-native` + FFmpeg 9.1 LGPL** 的桌面级非编软件，且从第一天起就把全部剪辑能力完整开放给 AI 智能体。

- 🤖 **真正 100% 全软件 MCP 可控（`89 / 89` 工具 + OS 原生弹窗全打通）**：帧精确磁性剪辑与 `merge_clips`、同工程多时间线（`manage_timelines`）、112 项 WGSL 实时视觉特效/转场/滤镜库、8 种 GPU 混合模式与 H/V 翻转、DirectWrite 多语言彩色排版、28 种通用片段出入场与循环动画、8 种参数化 2D SDF 矢量形状、可独立移动修剪的转场片段、30 项 CC0 离线 AI 音频资产、立方贝塞尔关键帧、多机位同步切机位、脚本/文字联动剪辑与导出封装，全部通过 Streamable HTTP（`/mcp`）与 stdio（`directcut-cli --mcp`）开放，并受自动化 `89/89` 覆盖门禁强制守卫。
- ⚡ **C++20 + WebGPU 4K 135 FPS 与离线极速语音字幕**：进程内原生集成 **`sherpa-onnx` C-API**（`SenseVoice-Small INT8` + `Silero-VAD v5`），配合 PCM 起音吸附与防堆屏动态字幕同步（`max_chars_per_line` + 变速曲线联动）、双槽 Staging Ring（4K 三层 **`7.40 ms / 135.19 fps`**）、常驻静态源纹理缓存（**`2.75 ms / 363.89 fps`**，提速 `2.69×`）及 SPSC 导出（1080p 静态 **`351.98 fps`**）。
- 🛡️ **沙箱试剪（`?draft=`）与原子回滚**：AI 可在隔离的 `?draft=` 草稿时间轴上排布 Ghost Clips，你在预览窗按空格看完效果后再决定点“完成”还是“撤销”，支持 200 步撤销重做与工程版本快照。
- 🔄 **100% 双向无损兼容 `.room` 与 `.dcut`**：无缝读写标准 `.room` 工程（兼容 [robbietilton/Editroom](https://github.com/robbietilton/Editroom)）与原生 `.dcut` 文件，未启用扩展特性时不产生任何冗余字段。

| 对比维度 | 云端 AI 剪辑 SaaS | 传统桌面剪辑软件 | **DirectCut `v1.5.0`** |
|---|---|---|---|
| **费用与隐私** | 月费订阅 · 素材需上传云端 | 买断或订阅 · 纯本地 | **GPLv3 开源免费 · 100% 本地离线** |
| **AI 控制粒度** | 黑盒抽卡 · 难微调细节 | 无 API 或仅限封闭脚本 | **89 / 89 全功能 MCP + OS 弹窗 + `?draft=` 沙箱** |
| **预览与导出** | 云端排队等待编码 | GPU 流畅但插件封闭 | **C++20 + WebGPU（4K `135.2 fps` · 缓存 `363.9 fps`）+ NVENC** |
| **语音与文本剪辑** | 多限口播短视频 | 依赖第三方付费插件 | **`sherpa-onnx` + 防堆屏动态字幕 + `timeline.md`** |
| **工程可迁移性** | 私有格式锁定平台 | 私有二进制工程 | **无损 `.room` + `.dcut` + FCPXML 1.10** |

---

## 🎬 AI 实时自动剪辑演示

下面这段实录展示了外部 AI 智能体通过 **Streamable HTTP MCP** 连接 DirectCut，以群飞 Ghost Clips 动画在多轨时间轴自动拼装镜头、挂载转场与圆形画中画，并在 `?draft=` 沙箱中一次提交 **96 条剪辑操作**：

<div align="center">

<img src="docs/assets/demo-mcp-live.gif" alt="DirectCut AI MCP 实时自动剪辑实录 —— 多智能体群飞落位、转场设置、画中画排版与草稿确认" width="96%" />

</div>

**连接上之后，你可以直接让 AI 帮你完成这些操作：**

> *“导入素材文件夹里的全部实拍片段，用 Silero-VAD 检测人声与静音段，去掉多余停顿，在草稿沙箱里粗剪一条 60 秒精剪到 V1/A1。”*

> *“把工程转为 `9:16` 竖屏，开启 `18×32` 避脸安全区并应用爆款胶囊字幕，再输出一份多帧缩略接触表让我核对剪辑点。”*

> *“给主镜头挂上 Film Print 胶片 Look 与轻度 Handheld Shake WGSL 特效，音频标准化到 `-14 LUFS`（`-1.0 dBTP` 真峰值限幅），跑完导出 QA 后输出 1080p NVENC MP4。”*

> *“按音频波形互相关自动对齐这 3 路机位并建为多机位组，跟着鼓点平滑切换机位且保证音画零漂移。”*

---

## 🚀 快速上手：下载安装包与 30 秒接入 AI

### 1. 下载 DirectCut `v1.5.0`（Windows x64）

开箱即用，无需另装 Python、无需手动配置环境变量——安装包内已随附动态链接的 **FFmpeg 9.1（LGPL v3.0）**、`wgpu_native.dll`、WGSL 着色器、30 项离线 CC0 音频资产与 `directcut-cli.exe`。

| 分发包 | 适用场景 | 下载入口 |
|---|---|---|
| **Windows x64 安装版（NSIS Setup）** | 常规桌面使用，支持开始菜单/桌面快捷方式及 `.room`/`.dcut` 文件关联 | [**`DirectCut-1.5.0-win-x64-setup.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |
| **Windows x64 便携版（Portable）** | 免安装单文件直接运行，适合 U 盘随身携带或临时工作站 | [**`DirectCut-1.5.0-win-x64-portable.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |
| **校验码与更新清单** | 核对文件完整性的校验数据（`SHA256SUMS.txt`、`latest.yml`、`appcast.xml`） | [**查看 Release 资产**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |

> **关于未签名提示：** 当前 `v1.5.0` Windows 安装包采用无签名构建（`--unsigned`）。若 Windows SmartScreen 首次弹窗提醒，可对照 `SHA256SUMS.txt` 核验 SHA-256 哈希一致后，点击 **更多信息 → 仍要运行**。macOS（`dmg`/`zip`）与 Linux（`AppImage`/`deb`）已在 [ci-cross-platform.yml](.github/workflows/ci-cross-platform.yml) 完成工作流配置，可按需从源码构建。

### 2. 30 秒接入你的 AI 智能体

打开 DirectCut 桌面端后，内置环回 MCP 服务会自动在本地启动（带 DNS Rebinding 防护）；软件内还内置 **Claude Code、Codex CLI、Claude Desktop、Cursor、Antigravity、Windsurf** 一键安装弹窗。

**方式 A — Streamable HTTP MCP（联动桌面实时画面与动画）**

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

**方式 B — 无头 Stdio 桥接（`directcut-cli --mcp`）**

```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "cursor"]
    }
  }
}
```

**方式 C — 官方通用 Agent Skill（`directcut-editor`）**

将 [skills/directcut-editor/SKILL.md](skills/directcut-editor/SKILL.md) 安装或加载到 **Antigravity、Claude Code、Codex CLI 或 Cursor**，即可让智能体一键获得完整 **89 工具 MCP 编目**、4 大实战配方、8 大接口避坑护栏、量化 + 视觉**双工审片闭环 SOP**，以及零依赖 Node 22 探测与审片脚本（`check_directcut_mcp.mjs` 与 `dual_review_runner.mjs`）。

---

## 🎨 核心能力与可视化画廊

<div align="center">

<img src="docs/assets/features-showcase.jpg" alt="DirectCut 核心界面展示 —— 多智能体群飞入轨、5标签 GPU 实时特效与文字动效画廊、多层画中画合成、9:16 竖屏 Auto-Reframe" width="100%" />

<sub><em>顺时针四格展示：AI 多智能体群飞落位与 Ghost Clips · 5 标签 GPU 实时特效与文字动效画廊 · 9:16 竖屏避脸重构预览 · 多层画中画与动态对比成片。</em></sub>

<br /><br />

<img src="docs/assets/text-animations-12-grid.jpg" alt="DirectCut 12 种专业文字动效实机渲染总览 —— 遮罩浮现、虚焦清晰、字距呼吸、弹性坠落、急速缩放、重点划线、逐字渐显、波浪律动、描边转实心、交错滑切、水平分割、宽窄形变" width="100%" />

<sub><em>C++20 原生光栅 + `h264_nvenc` 1080p60 实机导出 12 种文字动效总览（高级感入场 / 制造冲击力 / 时尚律动 / 专业切换，4 大类 × 3）。</em></sub>

<br /><br />

<img src="docs/assets/portrait-matte-showcase.jpg" alt="DirectCut 无绿幕 AI 人像抠像与一键字在人后实战效果四联图 —— 无绿幕自然日光实拍原片、一键字在人后三明治合成、MODNet ONNX 海滨换背景、以及双引擎 A/B 对比" width="100%" />

<sub><em>零绿幕 2K 自然日光实拍实测：一键「字在人后」<code>text_behind</code>（前景遮挡大字且顶层字幕清晰）、按需下载 25MB Apache-2.0 <code>MODNet ONNX</code> 无绿幕换背景，以及与零依赖 C++20 引导滤波回退引擎同帧对比。</em></sub>

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🎞️ 帧精确磁性多时间线、GPU 混合模式与 DirectWrite 排版
- **帧精确量化 & 磁性时间线与叠加联动**：全链路严格对齐整帧网格确保**预览与导出像素级一致**；支持磁性主轨自动吸附、叠层与字幕跟随主轨联动，以及 **`merge_clips`** 一键合并相邻片段
- **单工程多时间线（`manage_timelines`）& 8 种 GPU 混合模式 / H·V 翻转**：同一 `.dcut`/`.room` 工程内并行管理多套剪辑序列并一键切换；支持 8 种 WGSL 实时混合模式（`Normal`, `Multiply`, `Screen`, `Overlay`, `Darken`, `Lighten`, `ColorDodge`, `Add`）与水平/垂直瞬时翻转
- **DirectWrite + Direct2D 彩色 Emoji · 15 语言预设 · 圆角底板 & 形状精修**：Windows 原生 DirectWrite 彩色 Emoji 渲染、含中文/阿拉伯语/印地语/泰语等 **15 种语言模板与 RTL 双向文本（BiDi）**、圆角标题底板（`TextBackground`），以及星形/渐变/轮廓/阴影全参数 2D SDF 形状控制（`manage_shape`）
- **剪映四区工作台 & 112 项实时 WGSL 库（`44 + 32 + 36`）**：7 类常驻资源坞 + 5 组属性检查器 + **30fps 悬停实时预览卡片**；44 套特效、32 种 GPU 转场（含独立 **`Transition` 片段**）、36 套胶片 Look + 28 种通用动画（`set_clip_motion`）
- **19 套字幕预设 · 12 种文字动效 & 9 属性贝塞尔关键帧**：支持 `de Casteljau` 拆分、**FlexCrop / 8 模板**、**Auto-Reframe**、**`18×32` 避脸安全区**、**NCC 追踪**、**多机位同步**与 **`Y` 键双屏 Slip**

</td>
<td width="50%" valign="top">

### 🔊 广电级音频、30 项 AI 音效库与专业导出
- **内置 30 项 CC0 离线 AI 音频资产（`sound_library`）**：免版权高动态 BGM 与音效资产包（经编译期 SHA-256 校验），支持资源坞试听及一步混音落轨
- **硬件加速编码（NVENC / HEVC）**：10-bit **HLG 与 PQ HDR**、Apple **ProRes 422 HQ / 4444**、24-bit WAV、FCPXML 1.10、`.srt` / `.vtt`
- **`ffmpeg_filter` 滤镜管线**：原生 `libavfilter` 图校验、像素级画中画槽位、`libass` 字幕烧录与真峰值 `alimiter` 限幅（`<= -1.3 dBTP`）
- **`miniaudio` 独立主时钟**：WASAPI / CoreAudio / PipeWire 无锁混音器、自动闪避（`duckUnder`）、**ITU-R BS.1770-4** 响度测量与 `-14 LUFS` 标准化、WSOLA 变速不变调与双阶段 **MMSE-LSA 人声增强**
- **三合一视频示波器**：64-bin PMF 直方图、RGB 分量与波形示波，含 12 色相偏向诊断

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧠 本地 AI 推理与文字/脚本双轨剪辑
- **动态 ONNX Runtime（C API v28）**：统一管理 9 款本地模型（含 **Silero-VAD**、`YuNet` 人脸检测、`CLIP ViT-B/32`、Aesthetic MLP 与 **MODNet** 人像抠像），支持镜像切换、SHA-256 校验与 SSRF 下载防护
- **无绿幕 AI 人像抠像与一键「字在人后」**：通过 `portrait_matte`（`cutout` / `text_behind`）在 WebGPU 合成器直接插入前后夹层，无需复制轨道即可让大号标题、12 种文字动效精准穿过人物背后（支持 MODNet ONNX 与零依赖快速回退）
- **声明式 `timeline.md`（`script_edit`）**：像编辑 Markdown 一样调整结构，内置内容指纹校验防过期或篡改，音画同步落轨
- **词级口播文字剪辑（`transcript_edit`）**：按词组、口水词与静音区间联动裁剪视频与音轨
- **双工视觉二审闭环**：`verify_export_qa` 单遍扫描黑场、冻帧、`>4.2s` 呆板静机位、高光过曝与字幕 Y 跳变并生成结构化 `repair_patches`，配合 `view_contact_sheet`（`review_36`/`review_108` 分页图板直扫成片）与 `?draft=` 沙箱闭环返修

</td>
<td width="50%" valign="top">

### 🔒 形式化不变量与属性测试护城河
- **12 大系统隐式不变量规约**：覆盖撤销重做资产隔离、锁轨防重叠保护、定格帧静态修饰继承、FlexCrop 越界豁免、SpeedRamp 积分单调性与 `de Casteljau` 贝塞尔精准分割
- **确定性 PRNG 属性测试**：C++20 套件（10 项 `PROP.*`，每项 150–400 轮随机压测）+ TypeScript 套件（6 项，每项 150–300 轮）
- **零滞后同步守卫**：时间轴/字幕查表降至 $O(\log N)$ + 单调序号守卫（`localSyncSeqRef`）彻底杜绝渲染器旧状态倒灌

</td>
</tr>
</table>

<details>
<summary><b>🧰 查看全部 89 个 MCP 工具清单（自动化 E2E 门禁 100% 强制覆盖）</b></summary>

| 分类 | 工具列表 | 数量 |
|---|---|---:|
| **媒体管理与 AI 分析** | `list_media`, `import_media`, `download_media`, `analyze_media`, `get_transcript`, `look_at_media`, `note_media`, `search_media`, `organize_media`, `relink_media`, `transcribe_media`, `model_manager` | 12 |
| **时间轴、多时间线、形状与脚本** | `get_project`, `add_clip`, `add_title`, `manage_shape`, `move_clip`, `trim_clip`, `split_clip`, `merge_clips`, `delete_clips`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `add_track`, `set_track`, `delete_track`, `add_solid`, `set_solid_color`, `close_gaps`, `set_in_out`, `set_marker`, `delete_markers`, `set_sequence`, `manage_timelines`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `multicam_edit`, `manage_transition_clip` | 29 |
| **特效、动画、调色与构图** | `set_speed`, `set_speed_ramp`, `set_captions`, `import_export_captions`, `set_grade`, `list_looks`, `set_effects`, `set_transform`, `set_transition`, `set_title_style`, `set_clip_motion`, `copy_attributes`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter` | 17 |
| **音频、音效库、示波器与导出** | `set_audio`, `sound_library`, `remove_silences`, `measure_loudness`, `get_frame`, `get_histogram`, `get_scopes`, `view_contact_sheet`, `export`, `export_status`, `verify_export_qa` | 11 |
| **智能导演、沙箱与桌面控制** | `auto_edit`, `magic_director`, `batch_edit`, `draft_session`, `history`, `playback`, `new_project`, `open_project`, `save_project`, `load_demo_media`, `remove_media`, `project_health_check`, `case_library`, `manage_versions`, `set_ui_state`, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater` | 20 |

<sub>全部 89 个工具（`12 + 29 + 17 + 11 + 20 = 89`，定义于 `native/mcp/src/mcp_schemas.cpp`）均在 `pnpm test:mcp` 与 `pnpm test:mcp:full` 中强制执行 `called=89/89 missing=none` 全覆盖断言。</sub>

</details>

---

## 🏗️ 系统架构

```mermaid
flowchart LR
    Agent["AI 智能体 (Claude / Codex / Cursor / Antigravity)"] <-->|"Streamable HTTP /mcp 或 --mcp stdio"| MCP["89 工具 MCP 控制中枢 + ?draft= 沙箱"]
    MCP <-->|"Node-API v8 (directcut_core.node)"| Desktop["Electron 35 + React 19 桌面端 (剪映式四区 + 多时间线 + WebGL2 PBO)"]
    MCP --> Core["C++20 原生引擎 (.room / .dcut / 帧精确磁性 / 撤销栈 / 关键帧 / 脚本剪辑)"]
    Core --> GPU["wgpu-native WGSL GPU (8 混合模式 + 112 项特效滤镜 + DirectWrite 排版)"]
    Core --> Media["FFmpeg 9.1 LGPL v3.0 (D3D11VA / NVENC / ProRes / libavfilter / libass)"]
    Core --> Audio["miniaudio 独立时钟 (WASAPI / BS.1770-4 / 30 项 CC0 音频)"]
    Core --> AI["动态 ONNX & sherpa-onnx C-API (SenseVoice / Silero-VAD / MODNet / YuNet / CLIP)"]
```

---

<a id="已验证的-v150-实测性能与质量门禁"></a>

## 📊 已验证的 `v1.5.0` 实测性能与质量门禁

基于 Windows 11 x64（`NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / NVENC]`）真机实测：

| # | 门禁 / 性能指标 | 执行命令 | 实测结果 | 状态 |
|---:|---|---|---|---|
| 1 | **4K 三层 GPU 实时合成** | `pnpm bench` | 常驻源纹理缓存：**`2.75 ms / 363.89 fps`**（提速 `2.69×`）；双槽 Staging Ring：**`7.40 ms / 135.19 fps`**；基础三层：**`11.36 ms / 88.02 fps`**；4K 32³ LUT：**`7.96 ms / 125.59 fps`** | **PASS** |
| 2 | **1080p SPSC 双线程导出** | `pnpm bench` | 静态快路径：**`351.98 fps`**（`426.17 ms` / 150 帧）；动态 + 32³ LUT：**`112.18 fps`**（`1337.09 ms`，`h264_nvenc`）；12fps mmap 倒放：**`1417.48 fps`**（`0.71 ms`） | **PASS** |
| 3 | **C++20 原生无头自测** | `pnpm selftest` | **299 / 299 通过，0 失败**（含 `WAVE4`、`10 PROP.*`、`ASR_V1_2.*`、`sherpa-onnx 1.13.8`、`TEXT_ANIM.*`、`PORTRAIT_MATTE.*` 与 `DUAL_REVIEW.*`） | **PASS** |
| 4 | **色卡与 10-bit HDR 往返** | `pnpm format-check` | `Film print` 32³ LUT `MAE = 0.3093`, `max_abs_err = 1/255`；H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ | **PASS** |
| 5 | **前端单测、类型与打包** | `pnpm test:unit && pnpm typecheck && pnpm build` | **74 / 74 通过，0 失败**（`skipped = 0`）· **0 TS 错误** · Vite 构建 `1.06s` | **PASS** |
| 6 | **真实 HTTP MCP 89/89 端到端** | `pnpm test:mcp:full` | **95 / 95 通过**（`30.39s`，强制 **`called=89/89 missing=none`**）+ 全量 NVENC 720p / 9:16 导出与安全红线校验 | **PASS** |
| 7 | **Electron CDP 点击级 UI 验收** | `pnpm test:ui` | **17 / 17 通过**（`249.68s`）；验证 `blendOpts=8`、H/V 翻转交互、多时间线标签（`tabs=2`）（**0 异常 / 0 报错**） | **PASS** |
| 8 | **发行预检与 Windows 打包** | `pnpm release:dry-run` / `pnpm dist:win` | **`DRY-RUN OK (v1.5.0)`** · 安装包 `163.55 MiB` + 便携版 `147.79 MiB` + `SHA256SUMS.txt` | **PASS** |

---

<details>
<summary><b>🛠️ 从源码编译与本地打包（Windows 10/11）</b></summary>

### 环境要求
- Windows 10/11 x64，Visual Studio 2022+（MSVC C++20）与 CMake 3.24+
- Node.js 22+ 与 `pnpm` 10+

```powershell
# 1. 拉取原生三方依赖（wgpu-native, FFmpeg 9.1 LGPL, miniaudio, nlohmann/json）
pwsh -File scripts/fetch-deps.ps1

# 2. 安装前端依赖并串行编译 CLI 与 Node-API 插件
pnpm install
pnpm build:native
pnpm build:addon

# 3. 运行全套双轨验证
pnpm selftest
pnpm format-check
pnpm bench
pnpm test:unit && pnpm typecheck && pnpm build
pnpm release:dry-run
pnpm test:mcp:full
pnpm test:ui

# 4. 启动桌面端或打包 Windows NSIS + 便携版到 ./dist/
.\start-directcut.bat
# 或开发模式：
pnpm dev
# 或打包安装包：
npx --yes electron-builder --config electron-builder.yml --projectDir apps/desktop --win nsis portable --x64 --publish never "--c.electronDist=node_modules/electron/dist"
```

</details>

---

## ❓ 常见问题 (FAQ)

<details>
<summary><b>1. 我原来的 `.room` 工程文件打开后还能兼容回去吗？</b></summary>
可以。DirectCut 原生支持标准 `.room` 工程的双向无损读写，所有 `v1.5.0` 新增字段（特效栈、贝塞尔关键帧、FlexCrop、多机位、通用片段动画 `clipMotion`、2D SDF 矢量形状、独立转场片段、帧精确/磁性联动 `frameQuantize` / `magneticTimeline` / `linkage`、多时间线 `timelines`、混合模式与翻转 `blendMode` / `flipH` / `flipV`、标题底板 `TextBackground` 及排版方向 `writingDirection` 等）均采用稀疏存储，未启用时不会产生任何字段污染，且受 C++ `--selftest` 与 Node 属性测试双重保障。
</details>

<details>
<summary><b>2. 会不会把我的本地视频上传到云端，或必须绑特定 API Key？</b></summary>
不会。画面渲染、音频波形、Silero-VAD、ONNX 视觉/人脸分析、响度标准化与 NVENC/ProRes 导出全部 100% 在本地运行。你只需要接上自己日常使用的 AI 客户端（Claude Code、Codex、Cursor 等），也可在不接外部大模型的情况下跑内置本地快速路径。
</details>

<details>
<summary><b>3. 万一 AI 智能体把我的时间轴剪乱了怎么办？</b></summary>
DirectCut 内置三重安全防线：`?draft=` 独立沙箱草稿预览（带 Ghost Clips 实时预览与确认条）、`batch_edit` 检验失败自动原子回滚、命名与里程碑版本快照（`manage_versions`），以及 200 步完整撤销/重做栈。
</details>

<details>
<summary><b>4. 为什么首次打开 Windows 安装包会提示未识别应用（SmartScreen）？</b></summary>
目前 `v1.5.0` Windows 安装包以开源 `--unsigned` 模式编译，尚未购买商业 EV 代码签名证书。每次发版均随附 `SHA256SUMS.txt`、`latest.yml` 与 `appcast.xml`，建议核对 SHA-256 哈希无误后点击 **更多信息 → 仍要运行**。
</details>

<details>
<summary><b>5. DirectCut、FFmpeg 与本地 AI 模型的开源及商业合规如何划分？</b></summary>
DirectCut 采用 **GNU GPL v3.0 或更高版本** 与 **商业双许可**（详见 [LICENSE](LICENSE) 英文法律正本、[COMMERCIAL_LICENSE.zh-CN.md](COMMERCIAL_LICENSE.zh-CN.md)、[CLA.zh-CN.md](CLA.zh-CN.md) 与 [TRADEMARKS.zh-CN.md](TRADEMARKS.zh-CN.md)）：创作者导出的成片成果归用户所有，外部 AI 智能体通过 MCP HTTP/stdio 跨进程调用亦不会触发 GPL 传染；仅商业闭源分发或换皮 OEM 需购买商业授权。FFmpeg 9.1 严格采用纯 **GNU LGPL v3.0** 动态库（`avcodec-63.dll`、`avformat-63.dll` 等，未启用 `--enable-gpl`、`libx264` 或 `libx265`），独立置于 `app.asar` 之外的 `resources/native/` 目录。可选 AI 模型权重安装包零捆绑，由用户按需下载并各自独立遵循上游许可（见 [THIRD_PARTY_NOTICES.zh-CN.md](THIRD_PARTY_NOTICES.zh-CN.md)）。
</details>

---

## 📄 开源协议、分类文档与致谢

- **开源与商业双许可**：主代码遵循 **[GPL-3.0-or-later](LICENSE)**（闭源/OEM 商业授权见 [COMMERCIAL_LICENSE.zh-CN.md](COMMERCIAL_LICENSE.zh-CN.md)，贡献者协议见 [CLA.zh-CN.md](CLA.zh-CN.md)，商标保护见 [TRADEMARKS.zh-CN.md](TRADEMARKS.zh-CN.md)，第三方依赖与模型权重分离声明见 [THIRD_PARTY_NOTICES.zh-CN.md](THIRD_PARTY_NOTICES.zh-CN.md)，贡献指南见 [CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)）。FFmpeg 9.1 共享库依据 GNU LGPL v3.0 动态链接并独立随包分发。
- **工程与测试文档（中 · EN · 日 · 韩四语同步）**：按需求 / 计划 / 模块设计 / 测试 / 总结 / 培训六大目录维护，总入口见 [docs/INDEX.md](docs/INDEX.md)（可重点查阅 **[Wave 4 架构设计](docs/模块设计/10-DirectCut-Wave4帧精确磁性多时间线混合模式与DirectWrite排版架构设计.md)**、**[Wave 4 全栈 7 大门禁与 89 工具验收报告](docs/测试/28-DirectCut-Wave4全栈7大门禁与89工具100%覆盖验收报告.md)**、**[AI 智能体 MCP 接入速查手册](docs/i18n/zh-CN/AI_AGENT_GUIDE.md)**、**[官方 `directcut-editor` Agent Skill](skills/directcut-editor/SKILL.md)**、[外部 AI 智能体 MCP 接入与避坑指南](docs/培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md)、**[无绿幕 AI 人像抠像与一键字在人后实战案例](docs/培训/05-DirectCut-无绿幕AI人像抠像与一键字在人后实战案例.md)**、**[双工视觉二审闭环实战指南](docs/培训/06-DirectCut-双工视觉二审闭环实战指南.md)**、**[双工审片闭环实测验收报告](docs/测试/27-DirectCut-双工审片闭环实测验收报告.md)**、**[人像抠像真机实测报告](docs/测试/26-DirectCut-无绿幕AI人像抠像与一键字在人后真机实测报告.md)**、[四阶段深度优化总报告](docs/总结/20-DirectCut四阶段深度工程优化总报告.md)、[12 种专业文字动效架构设计](docs/模块设计/08-DirectCut-12种专业文字动效引擎与MCP架构设计.md)、[12 种文字动效双轨与 1080p60 实拍验收报告](docs/测试/23-DirectCut-12种专业文字动效双轨自测与1080p60实拍验收报告.md)、[隐式不变量形式化证明与属性测试报告](docs/测试/21-DirectCut系统隐式不变量形式化证明与属性测试报告.md) 与 [热路径极限加速实测基准报告](docs/测试/22-DirectCut热路径极限加速实测基准报告.md)）。
- **致谢**：远端仓库 `https://github.com/superfang-119/DirectCut`，致敬 [robbietilton/Editroom](https://github.com/robbietilton/Editroom)（MIT）开创了 `.room` 单文件开放剪辑格式。

<div align="center">

<br />

**如果 DirectCut 帮你省下了大量重复剪辑时间，欢迎点击右上角给仓库一颗 ⭐ Star！**

[![下载 DirectCut v1.5.0](https://img.shields.io/badge/立即获取-DirectCut%20v1.5.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![English README](https://img.shields.io/badge/Read-English%20README-3b82f6?style=for-the-badge)](README.md)
[![日本語 README](https://img.shields.io/badge/読む-日本語版%20README-8b5cf6?style=for-the-badge)](README.ja.md)
[![한국어 README](https://img.shields.io/badge/읽기-한국어%20README-ec4899?style=for-the-badge)](README.ko.md)

</div>
