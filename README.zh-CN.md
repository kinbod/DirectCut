<div align="center">

<img src="apps/desktop/build/icon.png" alt="DirectCut Logo" width="108" />

# DirectCut

**开源、本地优先的一体化 AI 制片、独立音乐创作与 4K60 专业非编剪辑单应用 —— 7 阶段全流程工作台（`Ctrl+1–7`），新增群众演员工坊专项页面（`#147` · 28 大垂类、16MP `2×6`/`1×6+1×6` 活人感母表、`M4` 带戏防呆与 `PSNR=∞` 无损羽化单格回贴）、鼓点帧锁硬切（`#27 beat_onset_cut`）与工业交付打包（`#148` · 零上下文盲审、竖排中文题签、同工程纯净+署名双版导出与三比例封面打包）、独立一级音乐制作工作台（方案 B 极简中心思源宋体歌本画布、AI 写歌/单句润色/押韵分析、8 套经典和弦走向 Web Audio 钢琴试听、雕塑感旋转黑胶真声波播控、底部毛玻璃编曲浮层与右侧 560px 6 轨 M/S 分轨混音 / ABC 软合成 / 对词与 MV 侧滑抽屉）、唱片级 AI MV 引擎（`#142–145`）与干声 VAD 起音吸附 / `Qwen3-ForcedAligner 0.6B` 逐字卡拉 OK 对齐、OFL 开源思源 SC 四大题材排版与内置字体管理器（`#146`）、5D 法医级视觉 QA 与 YuNet 嘴角唇动核验、本地配音与声纹工作室（VoxCPM2 48kHz / IndexTTS 2.5）、活人感光学 WGSL 包与 9 套精选案例 + 5 套开箱即用群演示范母表、2D 俯视走位与 12 套覆盖、Overnight Batch Hunt、Website Sizzle（`#141`）、时间轴原地生成（`#140`）、多 Agent 剧组指挥舱与单卡 GPU 串行锁、新一代流式创作画布 `v2.5`、148 工具统一 MCP（`:47920` · `?compact=1` 瘦身 55%）、双轨算力网关、跨集剧集资产圣经、26 套内置模板与 Agent-Remix、外挂 Tela `v0.5.26` 全量模型、C++20 & WebGPU 4K 145+ FPS（缓存 338+ FPS），以及统一单文件 `.dcut` v2 容器。**

[![当前版本 v2.9.0](https://img.shields.io/badge/版本-v2.9.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![Windows x64 下载](https://img.shields.io/badge/下载-Windows%20x64-0078d6?style=for-the-badge&logo=windows)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![MCP 工具 148/148](https://img.shields.io/badge/MCP%20工具-148%2F148%20(5%20分组)-10b981?style=for-the-badge)](#mcp-135-zh)
[![7 阶段单应用](https://img.shields.io/badge/工作流-7%20阶段%20视频%20%2B%20音乐%20%2B%20非编-f59e0b?style=for-the-badge)](#why-zh)
[![4K GPU 145 FPS](https://img.shields.io/badge/4K%20GPU-145.4%20FPS%20%7C%20缓存%20338.4-8b5cf6?style=for-the-badge)](#benchmarks-zh)
[![License GPLv3 OR Commercial](https://img.shields.io/badge/License-GPLv3%20%2F%20Commercial-3b82f6?style=for-the-badge)](LICENSE)

[![三端 CI](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml/badge.svg)](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml)

[下载 v2.9.0](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) ·
[启用本地 AI 制片（Tela）](#tela-ai-production-zh) ·
[AI 实时剪辑演示](#demo-zh) ·
[30 秒接入智能体（135 MCP）](#quickstart-zh) ·
[核心能力](#capabilities-zh) ·
[v2.0.0 性能与门禁](#benchmarks-zh) ·
[常见问题](#faq-zh) ·
[English](README.md) ·
[日本語](README.ja.md) ·
[한국어](README.ko.md)

<br />

<img src="docs/assets/hero-workspace.jpg" alt="DirectCut v2.0.0 一体化 6 阶段 AI 制片与 4K60 专业非编桌面工作台 —— WebGPU 实时预览、常驻资源坞、属性检查器、磁性多时间线与 135 工具 MCP 控制" width="100%" />

<sub><em>DirectCut v2.0.0 将原 DirectStudio AI 制片能力与 DirectCut 4K60 非编深度合并为统一单应用：6 阶段直通工作台、唯一 `:47920` 统一 MCP（135 工具 / 5 分组 / 9 Resources）、以及零开销「仅剪辑模式」。</em></sub>

</div>

---

<a id="why-zh"></a>

## ✨ 为什么选择 DirectCut `v2.0.0`？

当角色三卡资产、无限画布 DAG、AI 生图/生视频、口型同步、超分放大与帧精确时间轴剪辑分散在互不连通的脚本或昂贵的云端订阅平台中，创作链路就会反复断裂。**DirectCut `v2.0.0`** 将 **DirectStudio** 与 **DirectCut** 深度合流为**一款开源、本地优先的桌面单应用**，基于 **C++20 + `wgpu-native` + FFmpeg 9.1 LGPL + DirectML ONNX** 打造，并内置可选的外挂 **Tela** 引擎与模型管理中心：

- 🎬 **统一 6 阶段工作台（`Ctrl+1–6`）+ 新一代流式创作画布 `v2.5` + 「仅剪辑模式」**：同一窗口贯通 **① 开始**（18 套 AI 模板 / 剪辑案例库 / 4 步离线短剧改编）→ **② 资产**（三卡参考资产 / 生图编辑 / 2D·3D 超分）→ **③ 编排**（**对标并单点反超 OpenTV 的创作画布 `v2.5`**、纯软件 3D 预演舞台与 Sculta `.glb`、互动分支影游）→ **④ 制片**（分镜制片台、多 Take `A/B` 锁帧同步对比、6 大新视频引擎与长视频滑窗拼接）→ **⑤ 剪辑**（4K60 专业非编、`studio_shots_to_timeline` 同进程推轨、「新版本」角标保留入出点替换、一键回跳制片）→ **⑥ 交付**（双栏页面化母带导出、多语种本地化、分享与模板、版本快照、联合工程体检）。纯剪辑用户开启**「仅剪辑模式」**即隐藏 AI 阶段，冷启动 **0 次 Tela 探测**。
- 🤖 **统一 135 工具 SSOT MCP（`:47920` · `?compact=1` 瘦身 54.0% · 5 大分组 · 9 Resources · 14 兼容别名）**：全栈收敛至单一 Streamable HTTP（`http://127.0.0.1:47920/mcp`）与无头 Stdio（`directcut-cli --mcp`）控制面，支持按分组动态暴露（`edit` 61 / `studio` 34 / `media` 12 / `export` 7 / `system` 21）与 `?compact=1` Schema 瘦身（`157.4 KB → 72.4 KB`）、`Ctrl+K` 融合命令面板与 `>` Magic AI 导演、`?draft=` 沙箱预览、跨双引擎原子回滚，并受强制 `called=135/135 missing=none` 全覆盖 E2E 门禁守卫。
- ⚡ **4K 145+ FPS WebGPU、无锁 60Hz 播放、DirectML 真权重推理与声明式特效/转场包**：常驻 GPU 源纹理缓存（4K 三层 **`338.39 fps`**）、解耦 MCP 全局双锁 + `ETag/304` 异步缓存与画布 RAF/Memo 优化保障 60Hz 丝滑播放、SPSC 硬件编码导出（NVENC / AV1 8·10-bit / ProRes / 10-bit HLG·PQ HDR，1080p 静态 **`348.90 fps`**）、**DirectML GPU ONNX** 真权重推理（SlimSAM-77 交互抠图与跨帧追点 `20.74×`、Spleeter 人声分离 `3.39×`、Kokoro 82M TTS、Chatterbox/Pocket 零样本克隆、SenseVoice 字幕、Silero-VAD、MODNet 人像抠像与一键字在人后），外加 12 套开放声明式 WGSL 特效与双纹理转场包。
- 🔄 **统一单文件 `.dcut` v2 容器 + 100% 无损兼容 `.room` / `.dstudio`**：`.dcut` v2 单文件容器同时承载剪辑时间线 `project` 与 AI 制片画布/分镜 `studio`，并无缝读写标准 `.room`（兼容 [robbietilton/Editroom](https://github.com/robbietilton/Editroom)）与历史 `.dstudio`/`.dstudio.zip` 工程（打开旧 `.dstudio` 自动导入本机配置并在保存时剥离遗留本机绝对路径）。

| 对比维度 | 云端 AI 视频 SaaS | 传统桌面非编软件 | **DirectCut `v2.0.0`** |
|---|---|---|---|
| **工作流覆盖** | 碎片化生成 · 缺专业时间轴 | 仅剪辑 · 无原生 AI 制片 | **单应用全贯通：6 阶段 AI 制片 + 4K60 专业剪辑** |
| **费用与隐私** | 月费订阅 · 素材上传云端 | 买断或订阅 · 纯本地 | **GPLv3 开源免费 · 100% 本地 · 零强制捆绑权重** |
| **AI 控制深度** | 黑盒提示词 · 难微调 | 无 API 或封闭插件 | **135 / 135 SSOT MCP（5 分组 + 9 Resources）+ `?draft=`** |
| **预览与导出** | 云端排队等待 | GPU 流畅但插件封闭 | **C++20 + WebGPU（4K `145.4 fps` · 缓存 `338.4 fps`）+ NVENC/AV1** |
| **工程可迁移性** | 私有平台锁定 | 私有二进制格式 | **无损 `.room` + `.dcut` + `.dstudio` + FCPXML 1.10** |

---

<a id="tela-ai-production-zh"></a>

## 🧠 启用本地 AI 制片（Tela 外挂引擎与模型管理）

DirectCut `v2.0.0` 在架构上严格将**专业剪辑**与**重型生成式 AI 推理**解耦：

- **安装包不含 Tela 程序（`BUSL-1.1`）与大模型权重**：DirectCut 安装包与便携版均**零捆绑** `tela.exe` 与任何扩散/超分模型权重。纯剪辑模式零依赖即开即用（剪辑、调色、字幕、混音、硬件导出全部立即可用），且冷启动 **0 次 Tela 探测**。
- **设置 › AI 引擎（Tela）三页签与首次四步引导**：
  1. **「Tela 版本」页签**：联网拉取 GitHub `sfumato-ai/tela` Releases，一键自动安装推荐稳定版（目录全面升级至 **`v0.5.25`**、向下兼容 **`v0.5.24`**，可选 `cu128` / `cu134` 与 `tela_w4a4` DLL，强制 `SHA256SUMS.txt` 校验），支持多版本并存一键切换与回滚（如 `v0.5.25` ↔ `v0.5.24` ↔ `v0.5.23`），亦支持**零拷贝接管本机已有 `tela.exe`**。
  2. **「模型库」页签（`v0.5.25` +8 新模型包）**：内置三档一键推荐配置——**最小可用（约 47 GB）**、**标准推荐（约 128 GB）**、**全量套件（约 204 GB）**，覆盖 MiniMax H3 FL2VA/Ref2VA、FastH3 OmniRef、`pi-H3 1.5`、Viggle-Remake、**MiniMax H3-Image `4K`/`16MP` 原生直出 & Ostris 2D VAE**、**Ideogram 4.6 dev 原生局部重绘（Inpaint）**、**6 大新增视频生成与蒸馏引擎（`anyflow2_ref2va`、`anyflow2_t2va`、`pika_h3_flex`、`lightx2v_turbo`、`singularity_v1_3`、`codec_opsd_ref2va`）**、**`TaoMate-RefVSR` 2× 潜空间视频超分**、RelayVSR 2×/4×、SeedVR2 3B/7B/7B-Sharp、TAEH3（~10 MB），并支持**最高 1,433 帧长视频滑窗无缝拼接与 `--step-cache` 步缓存**。检测到 **Blackwell（`sm_120`）显卡时自动推荐 NVFP4** 变体（其他显卡推荐 INT8 / INT4）。**`minimax_h3_latent_upscaler_3d_conv_v1_bf16`** 与自训 LoRA 支持**本地文件导入**或自定义 URL 登记。
  3. **「下载与存储」页签**：自由指定主模型目录与只读附加目录（兼容 `TELA_MODELS` / `COMFYUI_MODELS`），**一键接管本机已有 Tela / ComfyUI 模型目录**（零重复下载、后台 SHA-256 校验）；支持在**官方 GitHub / Hugging Face 源与加速镜像/自定义源之间随时切换**；支持代理、HF Token、并发与限速、**HTTP Range 分块断点续传**、下载前**磁盘剩余空间预检**与 **LFS SHA-256 完整性校验**，并与底部状态栏**统一任务中心**打通暂停/恢复/取消控制。
- **首次进入 AI 阶段四步引导**：未安装 Tela 时进入资产/编排/制片阶段，工作区居中弹出四步引导（*1. Tela 引擎 → 2. 存储位置 → 3. 模型配置 → 4. 确认许可并开始下载*），后台下载期间可关闭引导继续剪辑。
- **`manage_engine` MCP 安全门禁**：外部智能体通过 `manage_engine` 发起下载时，凡体积超过 **5 GB** 阈值（可配置）或涉及尚未由用户确认的许可（`BUSL-1.1` / 各 HF 模型许可），一律拦截返回 `PENDING_USER_CONFIRMATION` 并在桌面端弹出显式确认框，智能体绝不能代替用户静默同意许可；未配置 Tela 时调用依赖 Tela 的工具统一返回 `ENGINE_NOT_CONFIGURED`。

<br />

<div align="center">

<img src="docs/assets/tela-v0525-engine-center.jpg" alt="DirectCut v2.0.0 Tela v0.5.25 模型库管理与画布运行前预检弹窗" width="100%" />

<sub><em>左：偏好设置 › AI 引擎（Tela）模型库页签（Catalog 2026.12.19.2 · 三档一键配置与 AI 能力就绪表，所有路径零硬编码脱敏）；右：画布 <code>CanvasRunReviewModal</code> 运行前预检弹窗（<code>将运行 / 复用跳过 / 待处理</code> 统计、一键自动纠偏与分支作用域）。</em></sub>

</div>

---

<a id="demo-zh"></a>

## 🎬 AI 实时自动剪辑演示

下面这段实录展示了外部 AI 智能体通过 **Streamable HTTP MCP（`:47920/mcp`）** 连接 DirectCut，以群飞 Ghost Clips 动画在多轨时间轴自动拼装镜头、挂载转场与圆形画中画，并在 `?draft=` 沙箱中一次提交 **96 条剪辑操作**：

<div align="center">

<img src="docs/assets/demo-mcp-live.gif" alt="DirectCut AI MCP 实时自动剪辑实录 —— 多智能体群飞落位、转场设置、画中画排版与草稿确认" width="96%" />

</div>

**连接上之后，你可以直接让 AI 帮你完成这些操作：**

> *“在制片阶段新建 4 镜 `9:16` 短剧分镜，用 Tela 渲染 Draft Take 后调用 `studio_shots_to_timeline` 推入剪辑时间线 V1/A1，卡点精剪并导出 `-14 LUFS` 1080p NVENC MP4。”*

> *“把工程转为 `9:16` 竖屏，开启 `18×32` 避脸安全区并应用爆款胶囊字幕，导出前用 36 帧高密接触表核对每个剪辑点。”*

> *“用 DirectML Spleeter 分离人声与伴奏，调用 SlimSAM 交互抠图跨帧追点，挂上声明式 CRT WGSL 特效包，最后跑 `verify_export_qa` 质检。”*

---

<a id="quickstart-zh"></a>

## 🚀 快速上手：下载安装包与 30 秒接入 AI（135 MCP）

### 1. 下载 DirectCut `v2.9.0`（Windows x64）

开箱即用，无需另装 Python、无需手动配环境变量——安装包内已随附动态链接的 **FFmpeg 9.1（GNU LGPL v3.0）**、`wgpu_native.dll`、开放声明式 WGSL 特效/转场包、`tela-catalog.json` 元数据清单、30 项离线 CC0 音频资产与 `directcut-cli.exe`（**不含任何 Tela 程序或模型权重**）。

| 分发包 | 适用场景 | 下载入口 |
|---|---|---|
| **Windows x64 安装版（NSIS Setup）** | 常规桌面使用，支持开始菜单快捷方式及 `.room`/`.dcut`/`.dstudio` 关联 | [**`DirectCut-2.9.0-win-x64-setup.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)（`181.73 MiB`） |
| **Windows x64 便携版（Portable）** | 免安装单文件直接运行，适合 U 盘或隔离工作站 | [**`DirectCut-2.9.0-win-x64-portable.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)（`165.03 MiB`） |
| **校验码与更新清单** | 核对文件完整性的校验数据（`SHA256SUMS.txt`、`latest.yml`、`appcast.xml`） | [**查看 Release 资产**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) |

> **关于未签名提示：** 当前 `v2.0.0` Windows 安装包采用开源 `--unsigned` 构建。首次打开如遇 SmartScreen 提示，可核对 `SHA256SUMS.txt` 一致后点击 **更多信息 → 仍要运行**。macOS 与 Linux CI 见 [ci-cross-platform.yml](.github/workflows/ci-cross-platform.yml)。

### 2. 30 秒接入你的 AI 智能体（统一端口 `:47920`）

DirectCut `v2.0.0` 将剪辑与 AI 制片统一收敛至单一环回端口 **`:47920`**（停用旧 `:47921`，带 `403` DNS Rebinding 防护）。可执行 `pnpm setup:mcp` 或在软件内一键接入 **Claude Code、Codex CLI、Claude Desktop、Cursor、Antigravity、Windsurf、DeepSeek DSH、WorkBuddy、OpenCode、Gemini CLI、Kimi Code、Qwen**（自动检测并迁移旧 `directstudio:47921` 配置）。

**方式 A — Streamable HTTP MCP（全量 135 工具或按分组按需加载）**

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp?groups=all"
    }
  }
}
```

<sub>提示：省略 `?groups=all` 时默认仅暴露精简 101 工具剪辑组（`edit,media,export,system`）；追加 **`&compact=1`**（如 `/mcp?groups=all&compact=1`）可将 `tools/list` JSON 从 `157.4 KB` 压缩至 `72.4 KB`（直降 **54.0%** Token）。`tools/call` 始终受理全部 135 个主工具及 14 个 v2.x 兼容别名。</sub>

**方式 B — 无头 Stdio 桥接（`directcut-cli --mcp`）**

```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--groups=all", "--from", "cursor"]
    }
  }
}
```

---

<a id="capabilities-zh"></a>

## 🎨 核心能力与可视化画廊

<div align="center">

<img src="docs/assets/music-studio-v28-showcase.jpg" alt="DirectCut v2.8.0 独立音乐制作工作台页面 —— 极简中心思源宋体歌本舞台、向上展开编曲与和弦浮层、雕塑感黑胶声波播控与右侧 560px 分轨混音/乐谱/MV 侧滑抽屉" width="100%" />

<sub><em><strong><code>v2.8.0</code> 全新重磅 · 独立音乐制作工作台（<code>Ctrl+7</code> · 零 Tela 强拦截）：</strong>上：极简暖炭居中思源宋体歌本画布（行聚焦微光 AI 改词/押韵/扩写、韵脚微线、可折叠持久化歌本栏、底部浮空毛玻璃生成条与右侧旋转黑胶声波/逐字跟唱）· 左下：向上展开编曲调音浮层（一句话 AI 写整首、8 套曲风灵感词片、8 套经典和弦转调与钢琴试听、五档本地引擎）· 右下：右侧 560px 磨砂侧滑后期抽屉（6 轨 M/S 同步混音、ABC 乐谱三音色软合成试听、Qwen3+VAD 对词与 6 步唱片级 MV 流水线）。</em></sub>

<br /><br />

<img src="docs/assets/canvas-v25-showcase.jpg" alt="DirectCut v2.0.0 新一代流式创作画布 v2.5 —— 多子画布页签、三卡与自适应富媒体分镜卡、< 2/2 > 多 Take 轮播、A/B 分支、语义流光边与原位悬浮 NodeParamDock" width="100%" />

<sub><em><strong>新一代流式创作画布 <code>v2.5</code>（③ 编排）：</strong>零重型图库 RAF 60Hz 平移缩放、多子画布页签 <code>CanvasPagesBar</code>、三卡与画幅自适应富媒体卡（<code>16:9</code>/<code>9:16</code>）、卡面 <code>&lt; 2/2 &gt;</code> Take 轮播与视频定格帧一键续写下一镜、<code>A/B</code> 分支卡、彩色语义流光边、选中原位悬浮 <code>NodeParamDock</code>（<code>@</code> 引用芯片 + <code>×</code> 移除 + <code>+ 风格</code> 9 项清透电影预设）与底部原子 <code>Undo/Redo</code> + <code>自动/鼠标/触控板</code> 手势切换。</em></sub>

<br /><br />

<img src="docs/assets/six-stage-studio-grid.jpg" alt="DirectCut v2.0.0 六阶段统一工作台四宫格 —— ① 开始 18 套模板墙、④ 制片分镜台与多 Take、⑤ 剪辑制片-剪辑「新版本」溯源角标、⑥ 交付双栏母带导出" width="100%" />

<sub><em><strong>6 阶段全流程直通（<code>Ctrl+1–6</code>）：</strong>左上 ① 开始（18 套自研 AI 制片模板 + 案例库 + 短剧改编）· 右上 ④ 制片（三卡资产 + H3 CFG=1.0 正向词门禁 + 多 Take <code>A/B</code> 锁帧对比）· 左下 ⑤ 剪辑（<code>studio_shots_to_timeline</code> 同进程推轨 + 橙色<strong>「新版本」</strong>角标保留入出点替换 + 双色爆款字幕）· 右下 ⑥ 交付（双栏母带导出 + 多语种本地化 + 交付前自检全绿）。</em></sub>

<br /><br />

<img src="docs/assets/features-showcase.jpg" alt="DirectCut 核心界面展示 —— 多智能体群飞入轨、GPU 实时特效与文字动效画廊、多层画中画合成、9:16 竖屏 Auto-Reframe" width="100%" />

<sub><em>顺时针四格展示：AI 多智能体群飞落位与 Ghost Clips · 剪辑内嵌 GPU 实时特效画廊 · 9:16 竖屏避脸重构预览 · 多层画中画与动态对比成片。</em></sub>

<br /><br />

<img src="docs/assets/directml-fx-transitions-grid.jpg" alt="DirectCut DirectML 真权重 AI、声明式 WGSL 特效与双纹理转场包、矢量形状渐变与 DirectWrite 多语种排版" width="100%" />

<sub><em>左上：DirectML SlimSAM-77 点选交互抠图 + 声明式 CRT WGSL 特效包 · 右上：ZNCC 跨帧追点 + 4 套声明式双纹理转场包与余量提示 · 左下：星形/箭头渐变描边形状引擎 · 右下：DirectWrite 彩色 Emoji 与 RTL 阿拉伯语/印地语/泰语/CJK 15 语种排版。</em></sub>

<br /><br />

<img src="docs/assets/text-animations-12-grid.jpg" alt="DirectCut 12 种专业文字动效实机渲染总览" width="100%" />

<sub><em>C++20 原生光栅 + `h264_nvenc` 1080p60 实机导出 12 种文字动效总览（高级感入场 / 制造冲击力 / 时尚律动 / 专业切换，4 大类 × 3）。</em></sub>

<br /><br />

<img src="docs/assets/portrait-matte-showcase.jpg" alt="DirectCut 无绿幕 AI 人像抠像与一键字在人后实战效果四联图" width="100%" />

<sub><em>零绿幕 2K 自然日光实拍实测：一键「字在人后」<code>text_behind</code>、按需下载 <code>MODNet ONNX</code> 无绿幕换背景，以及零依赖 C++20 引导滤波回退引擎同帧对比。</em></sub>

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🎬 6 阶段 AI 制片与创作画布 `v2.5`（开始 · 资产 · 编排 · 制片）
- **三卡资产、AI 生图 Inpaint 与 2D/3D 超分**：角色/道具/场景三卡与 RefMod 烘焙；MiniMax H3-Image `4K`/`16MP` & Ostris 2D VAE、Ideogram 4.6 dev 原生局部重绘（Inpaint）；独立进程 **`TaoMate-RefVSR` 2× 潜空间超分**、RelayVSR 2×/4× 与 SeedVR2 3B/7B/7B-Sharp
- **新一代流式创作画布 `v2.5`**：双向强一致 DAG（断线反向解绑 + 级联 `stale` 传播）、`QuickConnectMenu` 空白松手衍生、`NodeParamDock` 原位悬浮 + 引擎联动 + 9 项清透电影预设、`@` 引用自动建边与原子退格、卡面 `< Take m/n >` 轮播 + **视频定格帧一键衍生 `i2va` 续写分镜**、运行前预检弹窗 `CanvasRunReviewModal` 一键纠偏、A/B 分支与 3D 多机位扇出、原子 `Undo/Redo`、多子画布页签 `CanvasPagesBar` 与 `Auto/Mouse/Pad` 手势模式
- **全量视频引擎与制片-剪辑双向溯源**：覆盖 T2VA / I2VA·FL2VA / Ref2VA / Motion2VA、`pi-H3 1.5`、Viggle-Remake NVFP4 及 `v0.5.25` 6 大新视频引擎、最高 **1,433 帧长视频滑窗拼接**与 `--step-cache`；`studio_shots_to_timeline` 同进程推轨、资源坞**「生成片段」**、时间线**「新版本」角标**（保留入出点一键替换）与一键**返回制片修改此镜头**

</td>
<td width="50%" valign="top">

### 🎞️ 4K60 专业非编、声明式特效包与 DirectWrite 排版
- **帧精确磁性多时间线**：全链路整帧量化保证预览与导出像素一致、磁性吸附与叠层联动、`merge_clips`、单工程多时间线（`manage_timelines`）、8 种 GPU 混合模式与 H/V 翻转、6 形状布尔 SDF 蒙版栈、ChromaKey V2、多点变速曲线、LK+RANSAC 防抖与 960p All-Intra 代理
- **112+ 实时 WGSL 库与 12 套开放声明式包**：44 特效、32 转场（含独立 `Transition` 片段）、36 胶片 Look、28 通用动画，以及开放声明式 `effect.toml + effect.wgsl` 特效与双纹理转场包（12 包 / 28 夹具）
- **DirectWrite 彩色 Emoji · 15 语种 & 12 种专业文字动效**：RTL 双向文本、圆角标题底板（`TextBackground`）、19 套爆款字幕预设、9 属性立方贝塞尔 `de Casteljau` 关键帧、FlexCrop / 8 布局、Auto-Reframe、`18×32` 避脸安全区、NCC 追踪与多机位三级同步

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧠 DirectML 真权重 AI、脚本文字剪辑与双工审片
- **DirectML GPU ONNX 加速**：支持 **SlimSAM-77** 点选交互抠图 + 2 级金字塔 ZNCC 跨帧追点、**Spleeter 2-stems FP16** 人声/伴奏分离、**Kokoro 82M** 神经 TTS、**Chatterbox Turbo / Pocket** 零样本声音克隆、**`sherpa-onnx` SenseVoice** 离线语音字幕、**Silero-VAD** 与 **MODNet** 无绿幕人像抠像/字在人后
- **声明式 `timeline.md` 与词级文字剪辑**：带内容指纹防过期校验的 Markdown 结构剪辑（`script_edit`）与去口水词/静音联动剪辑（`transcript_edit`）
- **双工视觉二审与联合工程体检**：`verify_export_qa` 自动识别呆板静机位、高光过曝、字幕 Y 跳变、黑场/冻帧并输出 `repair_patches`，结合 `view_contact_sheet`（`review_36`/`review_108`）与合并后的 DC 7 维 + 制片 5 维**联合工程体检**

</td>
<td width="50%" valign="top">

### 🔊 广电音频、页面化交付与多层安全防线
- **页面化交付阶段（`Ctrl+6`）**：双栏成片导出（NVENC H.264/HEVC、**AV1 8/10-bit**、10-bit **HLG/PQ HDR**、Apple **ProRes 422 HQ/4444**、24-bit WAV、FCPXML 1.10、`.room`/`.dcut`）、多语种本地化配音与 `.srt` 包、分享清单/便携包/模板保存与内嵌版本历史
- **`miniaudio` 独立主时钟 & 30 项 CC0 音频资产**：WASAPI/CoreAudio/PipeWire 无锁混音、实时旁白录制、8 种变声、**ITU-R BS.1770-4**（`-14 LUFS`, `alimiter <= -1.3 dBTP`）、WSOLA 变速不变调与三合一视频示波器
- **三重安全护城河**：`?draft=` 沙箱预览、跨编辑+制片双引擎 `batch_edit` 原子回滚、200 步撤销重做、HTTP `403` DNS Rebinding / SSRF 3xx 防护，以及 12 项形式化不变量与确定性属性测试

</td>
</tr>
</table>

<a id="mcp-135-zh"></a>

<details>
<summary><b>🧰 查看全部 135 个统一 MCP 工具清单（5 大分组 · 9 Resources · 14 个 v2.x 兼容别名）</b></summary>

| 分组 | 数量 | 主实现工具列表（`schemas/mcp-tools.ssot.json` · `v2.0.0`） |
|---|---:|---|
| **`edit`** | 61 | `get_transcript`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `set_captions`, `split_clip`, `delete_clips`, `set_grade`, `list_looks`, `set_audio`, `set_transition`, `add_track`, `auto_edit`, `set_marker`, `delete_markers`, `set_in_out`, `set_effects`, `set_transform`, `set_title_style`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `get_histogram`, `measure_loudness`, `draft_session`, `remove_silences`, `get_scopes`, `import_export_captions`, `copy_attributes`, `transcribe_media`, `magic_director`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `multicam_edit`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `sound_library`, `merge_clips`, `manage_masks`, `enhance_and_stabilize`, `separate_vocals`, `generate_speech`, `record_voiceover`, `interactive_matte`, `manage_fx_packages` |
| **`studio`** | 34 | `get_studio_state`, `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`, `list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`, `render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`, `get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`, `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`, `studio_shots_to_timeline` |
| **`media`** | 12 | `list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies` |
| **`export`** | 7 | `get_frame`, `export`, `export_status`, `verify_export_qa`, `view_contact_sheet`, `manage_localization`, `list_recent_projects` |
| **`system`** | 21 | `get_project`, `set_sequence`, `playback`, `history`, `save_project`, `new_project`, `open_project`, `set_ui_state`, `get_workspace_state`, `batch_edit`, `project_health_check`, `case_library`, `model_manager`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`, `manage_versions`, `manage_timelines`, `manage_tela_workers`, `manage_engine` |

- **9 项 MCP Resources**（主 URI `directcut://`，同时保留 7 项 `directstudio://` 只读兼容）：`directcut://skills/director`、`directcut://skills/short-drama`、`directcut://skills/motion2va`、`directcut://skills/upscaler`、`directcut://skills/drama-byoa`、`directcut://skills/editor`、`directcut://project/current/state`、`directcut://project/current/canvas`、`directcut://tools/groups`。
- **14 个 v2.x A2 兼容别名**（v2.x 全周期可调用并返回 `_deprecation` 迁移提示，计划于 `v3.0.0` 移除）：`batch_studio_ops→batch_edit`、`set_studio_ui→set_ui_state`、`new_studio_project→new_project`、`open_studio_project→open_project`、`open_in_directcut→open_project`、`save_studio_project→save_project`、`export_rough_cut→export`、`export_to_directcut→export`、`verify_media_qa→verify_export_qa`、`get_shot_contact_sheet→view_contact_sheet`、`inspect_asset_frame→look_at_media`、`manage_subtitles→import_export_captions`、`synthesize_voiceover→generate_speech`、`get_hardware_and_tela_status→manage_engine`。

</details>

---

## 🏗️ 统一单进程架构

```mermaid
flowchart LR
    Agent["AI 智能体 (Claude / Codex / Cursor / Antigravity / BYOA)"] <-->|"Streamable HTTP :47920/mcp (?groups= & ?compact=1) 或 --mcp"| MCP["135 工具 SSOT MCP (5 分组 · 9 Resources · 14 别名) + ?draft="]
    MCP <-->|"唯一 Node-API v8 (directcut_core.node)"| Desktop["Electron 35 + React 19 · 6 阶段壳层 (画布 v2.5 · Ctrl+K/>Magic · 4 主题 · 6 语种)"]
    MCP --> Core["C++20 核心引擎 (.dcut v2 单文件容器 / .room / .dstudio · 磁性 · Undo)"]
    MCP -.->|"进入 AI 阶段才懒加载"| Studio["C++20 制片引擎 (双向 DAG · 三卡 · 级联 stale · 防坑编译 · 模板)"]
    Studio -.->|"独立外部进程 (用户按需下载)"| Tela["Tela v0.5.25+ 引擎 (H3 / AnyFlow2 / Pika Flex / Ideogram Inpaint / TaoMate-RefVSR)"]
    Core --> GPU["wgpu-native WGSL GPU (8 混合模式 · 112+ 特效 · 12 声明式包 · DirectWrite)"]
    Core --> Media["FFmpeg 9.1 LGPL v3.0 (D3D11VA / NVENC / AV1 / ProRes / libavfilter / libass)"]
    Core --> Audio["miniaudio 独立时钟 (WASAPI / BS.1770-4 / 30 项 CC0 音频)"]
    Core --> AI["DirectML ONNX & sherpa-onnx (SlimSAM / Spleeter / Kokoro / SenseVoice / MODNet)"]
```

---

<a id="benchmarks-zh"></a>

## 📊 已验证的 `v2.0.0` 全栈质量门禁与性能实测

基于 Windows 11 x64（`NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / DirectML / NVENC]`）真机实测：

| # | 门禁 / 实测维度 | 执行命令 | `v2.0.0` 实测结果 | 状态 |
|---:|---|---|---|---|
| 1 | **SSOT Schema 代码生成门禁** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **`135/135`** 100% 同步（`v2.0.0`, `sha256=4bbab8631945`, `ssot_full_driven=true`, 最大单工具 `5,114 B`） | **PASS** |
| 2 | **i18n 与 TestID 静态门禁** | `check-studio-i18n.mjs` & `check-testid-conflicts.mjs` | `41` 份制片源码 **0 硬编码中文、0 功能 emoji**；`139` 份文件 `678` 唯一 testid **0 冲突** | **PASS** |
| 3 | **C++20 原生无头自测** | `pnpm selftest` & `pnpm studio:selftest` | DirectCut **`334/334`**（`SELFTEST OK`）+ 制片底层引擎 **`52/52`**（含 `canvas_v2_5`） | **PASS** |
| 4 | **前端单测、类型与打包** | `pnpm test:unit && pnpm typecheck && pnpm build` | **`101/101`** 通过（33 套件）· **0 TS 错误** · Vite 构建 `1.70s` | **PASS** |
| 5 | **Stdio MCP 协议探活** | `pnpm mcp:check` | **`135 tools, 5 groups, 9 resources, 14 aliases`**（`?compact=1` 瘦身 **`-54.0%`**） | **PASS** |
| 6 | **真实 HTTP MCP 135/135 全量** | `pnpm test:mcp` / `pnpm test:mcp:full` | **`111/111`** 通过（`32.02s`，强制 **`called=135/135 missing=none`**，含 `CANVAS_V2 v2.5` & 全量编码/DirectML） | **PASS** |
| 7 | **Electron CDP 点击级 UI 验收** | `pnpm test:ui` | **`38/38`** 通过（`UI.01–23` + `M01–15` 合并与画布 `v2.5` 专项，**`exceptions=0, consoleErrors=0`**），四主题 1,536 控件零隐身 | **PASS** |
| 8 | **4K GPU、无锁播放与冷启动** | `pnpm bench` & 3 轮隔离冷启动 | 4K LUT **`145.40 fps`**、4K 常驻纹理 **`338.39 fps`**、1080p 静态导出 **`348.90 fps`**；`ETag/304` 异步缓存 + 无锁 60Hz 流畅播放；**0 Tela 探测** | **PASS** |
| 9 | **Tela `v0.5.24–v0.5.25` 实装与兼容** | `TelaEngineManager` + GPU 冒烟 | `v0.5.25` 目录（+8 新模型包）+ 官方源 `SHA256SUMS.txt` 实装与 `pi-H3 1.5` / `Viggle-Remake` / `tela serve` 按请求切 LoRA 真机冒烟通过 | **PASS** |

---

<details>
<summary><b>🛠️ 从源码编译与本地打包（Windows 10/11）</b></summary>

### 环境要求
- Windows 10/11 x64，Visual Studio 2022+（MSVC C++20）与 CMake 3.24+
- Node.js 22+ 与 `pnpm` 10+

```powershell
# 1. 拉取原生三方依赖（wgpu-native, FFmpeg 9.1 LGPL, miniaudio, nlohmann/json）
pwsh -File scripts/fetch-deps.ps1

# 2. 安装前端依赖并串行编译 CLI 与唯一 Node-API 插件
pnpm install
pnpm build:native
pnpm build:addon

# 3. 运行 v2.0.0 全栈门禁验证
node scripts/codegen-mcp-schema.mjs --check --strict-cpp
node scripts/check-studio-i18n.mjs
node scripts/check-testid-conflicts.mjs
pnpm selftest
pnpm test:unit && pnpm typecheck && pnpm build
pnpm mcp:check
pnpm release:dry-run
pnpm test:mcp:full
pnpm test:ui

# 4. 启动桌面端或打包 Windows NSIS + 便携版到 ./dist/
.\start-directcut.bat
# 或开发模式：
pnpm dev
pnpm dist:win
```

</details>

---

<a id="faq-zh"></a>

## ❓ 常见问题 (FAQ)

<details>
<summary><b>1. 我原来的 `.room`、`.dcut` 和旧版 DirectStudio `.dstudio` 工程都能直接打开吗？</b></summary>
可以。DirectCut `v2.0.0` 升级为 **统一单文件 `.dcut` v2 容器**（单个文件即可无损承载时间线 `project` 与 AI 制片画布/分镜 `studio`），同时 100% 双向兼容标准 `.room` 以及历史 `.dstudio`/`.dstudio.zip` 工程。新增的制片-剪辑溯源字段（`studioShotId`、`studioTakeId`、`studioProjectPath`）采用稀疏存储；打开含旧本机绝对路径的 `.dstudio` 时会自动引导导入本机引擎配置，并在保存时彻底剥离盘符绝对路径。
</details>

<details>
<summary><b>2. 如果我只做视频剪辑，必须安装 Tela 或下载 47–204 GB 模型吗？</b></summary>
完全不需要。DirectCut 安装包不含任何 Tela 二进制与大模型权重，4K60 剪辑、调色、字幕、混音与硬件导出开箱立即可用。你还可以在设置中开启**「仅剪辑模式」**（或带 `DIRECTCUT_EDIT_ONLY=1` 启动），侧栏精简为 开始/剪辑/交付 3 阶段，全程 0 次 Tela 探测。
</details>

<details>
<summary><b>3. 万一 AI 智能体想下载超大模型或把时间轴剪乱了怎么办？</b></summary>
针对模型与引擎管理，`manage_engine` 强制执行 **5 GB** 阈值与上游许可门禁（返回 `PENDING_USER_CONFIRMATION`），必须由用户在桌面端亲自勾选确认，智能体不可代签许可。针对时间轴编辑，内置 `?draft=` 独立沙箱与 Ghost Clips 实时预览、跨编辑与制片双引擎的 `batch_edit` 原子回滚、版本快照（`manage_versions`）及 200 步撤销栈。
</details>

<details>
<summary><b>4. 为什么首次打开 Windows 安装包会提示未识别应用（SmartScreen）？</b></summary>
目前 `v2.0.0` Windows 安装包采用开源 `--unsigned` 模式构建，尚未购买商业 EV 代码签名证书。每次发版均随附 `SHA256SUMS.txt`、`latest.yml` 与 `appcast.xml`，建议核对 SHA-256 哈希无误后点击 **更多信息 → 仍要运行**。
</details>

<details>
<summary><b>5. DirectCut、FFmpeg、Tela 与本地 AI 模型的开源及商业合规如何划分？</b></summary>
DirectCut 采用 **GNU GPL v3.0 或更高版本** 与 **商业双许可**（详见 [LICENSE](LICENSE) 英文法律正本、[COMMERCIAL_LICENSE.zh-CN.md](COMMERCIAL_LICENSE.zh-CN.md)、[CLA.zh-CN.md](CLA.zh-CN.md) 与 [TRADEMARKS.zh-CN.md](TRADEMARKS.zh-CN.md)）：创作者导出的成片成果归用户所有，外部 AI 智能体通过 MCP HTTP/stdio 跨进程调用亦不会触发 GPL 传染。FFmpeg 9.1 严格采用纯 **GNU LGPL v3.0** 动态库并独立置于 `app.asar` 之外。外挂 **Tela**（`BUSL-1.1`）与所有 Hugging Face AI 模型权重均**不随 DirectCut 捆绑或再分发**，由用户在确认各自许可后直接从官方或自选镜像下载至本地（详见 [THIRD_PARTY_NOTICES.zh-CN.md](THIRD_PARTY_NOTICES.zh-CN.md)）。
</details>

---

## 📄 作者、开源协议、分类文档与致谢

- **作者与版权方**：**方知微 (Fang Zhiwei)**（[`@superfang119`](https://github.com/superfang119)）
- **开源与商业双许可**：主代码遵循 **[GPL-3.0-or-later](LICENSE)**（商业授权见 [COMMERCIAL_LICENSE.zh-CN.md](COMMERCIAL_LICENSE.zh-CN.md)，贡献者协议见 [CLA.zh-CN.md](CLA.zh-CN.md)，商标保护见 [TRADEMARKS.zh-CN.md](TRADEMARKS.zh-CN.md)，第三方与外挂引擎/模型分离声明见 [THIRD_PARTY_NOTICES.zh-CN.md](THIRD_PARTY_NOTICES.zh-CN.md)，贡献指南见 [CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)）。
- **工程与测试文档（中 · EN · 日 · 韩四语同步）**：按需求 / 计划 / 模块设计 / 测试 / 总结 / 培训六大目录维护（共 125 篇），总入口见 [docs/INDEX.md](docs/INDEX.md)（重点推荐：**[v2.0.0 对标 OpenTV 创作画布 v2.5 全量升级总结](docs/总结/31-DirectCut-v2.0.0-对标OpenTV创作画布全量升级总结.md)**、**[v2.0.0 Tela v0.5.25 全量模型接入与全栈性能优化总结](docs/总结/30-DirectCut-v2.0.0-Tela全量模型接入与全栈性能优化总结.md)**、**[v2.0.0 单应用大合并全栈验收与冷启动对比报告](docs/测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)**、**[v2.0.0 UI 精修与功能闭环终验报告](docs/测试/41-DirectCut-v2.0.0-UI精修与功能闭环终验报告.md)**、**[AI 智能体 MCP 接入速查手册（`135/135`）](docs/i18n/zh-CN/AI_AGENT_GUIDE.md)** 与 **[官方 `directcut-editor` Agent Skill](skills/directcut-editor/SKILL.md)**）。
- **致谢**：远端仓库 `https://github.com/superfang-119/DirectCut`，致敬 [robbietilton/Editroom](https://github.com/robbietilton/Editroom)（MIT）开创了 `.room` 单文件开放剪辑格式。

<div align="center">

<br />

**如果 DirectCut v2.0.0 帮你打通了本地 AI 制片与 4K60 专业剪辑全链路，欢迎点击右上角给仓库一颗 ⭐ Star！**

[![下载 DirectCut v2.0.0](https://img.shields.io/badge/立即获取-DirectCut%20v2.0.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v2.0.0)
[![English README](https://img.shields.io/badge/Read-English%20README-3b82f6?style=for-the-badge)](README.md)
[![日本語 README](https://img.shields.io/badge/読む-日本語版%20README-8b5cf6?style=for-the-badge)](README.ja.md)
[![한국어 README](https://img.shields.io/badge/읽기-한국어%20README-ec4899?style=for-the-badge)](README.ko.md)

</div>
