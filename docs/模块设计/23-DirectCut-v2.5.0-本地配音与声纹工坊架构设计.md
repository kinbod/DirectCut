<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 23 · DirectCut v2.5.0：本地配音与声纹工坊架构设计

> **版本**：`DirectCut v2.5.0`  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)  
> **状态**：已完成验收（SSOT `143` 工具 / 统一 6 阶段桌面端）

---

## 1. 背景与设计目标

在 `DirectCut v2.4.0` 打通原创配乐与分轨（`#142 manage_music_studio`）后，影视短剧、商业广告与知识口播仍缺少**零版权原创声线定制、48kHz 全频宽零样本克隆、高一致性多情绪与多音字演绎、量化自然听感质检（Voice QC）以及常驻显存友好调度**的一体化本地工坊。

本次 `DirectCut v2.5.0` 遵循单应用架构、零捆绑与“声音自然好听优先”原则：

1. **零捆绑外挂桥接**：源码仓与安装包**绝不捆绑** Python 虚拟环境或 `VoxCPM2` / `IndexTTS 2.5` 任何权重；通过 `<configDir>/tela.json`（同步读写顶层 `indexttsDir` / `voxcpm2Dir` 与 `voice` 节点）或环境变量 `DIRECTCUT_VOXCPM2_DIR` / `DIRECTCUT_INDEXTTS_DIR` 接管用户本机安装目录。
2. **强隔离与仅剪辑模式**：支持 `DIRECTCUT_VOICE_CONFIG_PATH=none`（及继承 `DIRECTCUT_TELA_CONFIG_PATH=none`）实现零探测完全隔离；`DIRECTCUT_EDIT_ONLY=1` 时主进程绝不实例化 `VoiceStudioManager`，对外 MCP 稳守 **`103`** 工具纯净裁剪面。
3. **常驻按需 NDJSON Worker**：摒弃旧版逐句冷启动 Python 重载模型的低效做法，改为按引擎懒拉起双子进程池（`voxcpm2` 与 `indextts`），**单次加载连续多句秒级复用**，支持空闲自动卸载与显式 `unload()` 释放 GPU 显存。
4. **自然听感与呼吸节奏硬门禁**：内置纯 TS 零依赖 `voiceQcEngine.ts`，自动测算 `48kHz` 采样率、有效语速（中 `3.8–4.6 字/秒`，英 `130–160 词/分`）、20ms 能量帧发声占比（`65%–78%`）与自相关中位基频 `F0`（成年女声 `195–275 Hz`，`>= 350 Hz` 拦截童声漂移）；严格禁止为卡秒数做暴力 `atempo` 加速。

---

## 2. 系统分层与数据流

```mermaid
flowchart TB
  UI["资产阶段 · 配音工坊 (VoiceStudioView)\n设置 · 存储 (TelaVoiceCard)\n剧集圣经 (SeriesBibleModal)"]
  BRIDGE["Electron 主进程\nmcpDesktopBridge.ts\n(#143 manage_voice_studio / #93 generate_speech)"]
  QC["共享纯 TS 质检引擎\nvoiceQcEngine.ts\n(WAV PCM16 / 自相关 F0 / 情感限幅 / Kokoro 限速)"]
  MGR["外挂调度器\nVoiceStudioManager\n(双常驻 NDJSON Worker / 黄金母带 / 立体声混响)"]
  LOCK["单卡 GPU 串行锁\nGpuSerialMutex"]
  CPP["C++20 无头引擎\nmcp_tools_studio_bridge.cpp\nSeriesVoiceProfile (F0/48kHz/desc/emoPresets)"]
  EXT["本机外挂 Python 环境\nVoxCPM2 (48kHz 捏声线/克隆)\nIndexTTS 2.5 (BF16 多情绪/多音字)"]

  UI --> BRIDGE
  BRIDGE --> QC
  BRIDGE --> LOCK --> MGR
  BRIDGE --> CPP
  MGR --> EXT
```

---

## 3. 核心模块设计

### 3.1 SSOT 协议升版（`142 → 143`）

- 唯一真源 `schemas/mcp-tools.ssot.json` 同步生成 C++/TS 编目（`v2.5.0`, `sha256=59e2d614ae57`, `ssot_full_driven=true`）：
  - 分组分布：`edit=61` / `studio=40` / `media=12` / `export=7` / `system=23`，合计 **`143`** 主工具 + `14` 个 A2 兼容别名（`include_aliases=true` 为 **`157`**），`DIRECTCUT_EDIT_ONLY=1` 维持 **`103`**。
- 新增 **`#143 manage_voice_studio`**（`group: "studio"`, `category: "audio"`），共 **10** 个 `action`：
  - 状态与资源：`status`、`configure`、`unload`
  - 创作与演绎：`design_voice`、`clone_voice`、`synthesize_line`、`batch_synthesize_shots`
  - 质检与绑定：`analyze_voice_qc`、`bind_bible_voice`、`apply_scene_reverb`
- 增强 **`#93 generate_speech`**：补充 `emo_vector`、`emo_audio_prompt`、`emo_alpha`、`duration_factor`、`prompt_text` 参数；桌面端直通新引擎，并对 `Kokoro ONNX` 施加自然语速护栏（中文默认 `0.95`，上限 `1.02`；英文默认 `0.98`，上限 `1.08`）。

### 3.2 纯 TS 声学质检与护栏引擎（`voiceQcEngine.ts`）

- **零依赖 PCM16 WAV 解析器**：直接计算 `sampleRate`、`channels`、`durationSec`、`dcOffset`、`peakDbfs`、`rmsDbfs` 与 20ms 能量帧 `speakingRatio`。
- **防童声基频估算（`estimatePitchSeriesHz`）**：70–550 Hz 归一化自相关 + 首峰优选防八度倍频误差 + 抛物线插值；成年女声目标 `195–275 Hz`，`>= 350 Hz` 直接判 `fail`。
- **8 维情感向量防抽泣护栏（`clampIndexTtsEmoVector`）**：按 `[happy, angry, sad, afraid, disgusted, melancholic, surprised, calm]` 顺序，强制 `sad`（idx 2）/ `melancholic`（idx 5）`<= 0.12`，总和 `<= 0.80`。

### 3.3 常驻 NDJSON Worker 调度器（`voiceStudioManager.ts`）

- **环境变量严格隔离**：`VoxCPM2` 启动时强制将 `TMP`/`TEMP`/`HF_HOME`/`MODELSCOPE_CACHE` 指向其自身目录并传 `local_files_only=True`；`IndexTTS 2.5` 固定工作目录与 `checkpoints/hf_cache`。
- **48kHz 黄金母带后处理（`masterGoldenReferenceWav`）**：
  - 采用 `highpass=f=20` 消直流 → 正向 `silenceremove=start_periods=1:-42dB` 裁首静音 → `areverse` 反向裁尾静音（**避免 `stop_periods=1` 误杀句中呼吸气口**）→ 首尾 `15ms` 淡入淡出 → `80ms` 呼吸留白 → `loudnorm=I=-16:TP=-1.5:LRA=7` → `48kHz stereo PCM16`。
- **场景立体声混响（`applySceneReverb`）**：提供 `room_045s`（室内房感轻混响）与 `stage_pa_15s`（全频宽 `125Hz–15.5kHz` + `1.5s` 混响，严禁 `< 13.5kHz` 砖墙低通）。
- **GPU 互斥锁**：`LOCAL_GPU_HEAVY_TOOLS` 纳管 `manage_voice_studio`，豁免 6 项非 GPU 动作（`status`/`configure`/`unload`/`analyze_voice_qc`/`bind_bible_voice`/`apply_scene_reverb`）。
- **C++20 `SeriesVoiceProfile` 向后兼容扩展**：新增 `voice_description`、`median_f0_hz`、`sample_rate`、`emo_presets`，旧版剧集圣经 JSON 零破坏加载。

### 3.4 桌面 UI 与 6 阶段壳层联动

- **资产阶段新增 `mode-voice` 子模式**（`VoiceStudioView.tsx`，通过 `check-studio-i18n.mjs` 0 硬编码中文 / 0 功能 emoji 校验）：支持 4 档模式切换（一键串联 / 捏声线 / 48kHz 克隆 / IndexTTS 演绎）、字幕 `text` 与多音字 `tts_text` 双框分离、8 维情绪滑块与限幅提示、右侧三标签页（Voice QC 仪表盘 + 试听 / 角色声纹圣经绑定 / 分镜批配与对口型）。
- **设置面板与角色圣经**：`TelaVoiceCard.tsx` 挂载于设置 → Tela → 存储子 Tab 底部；`SeriesBibleModal.tsx` 展示角色声纹引擎、采样率与 `F0` 数值徽章。

---

## 4. 安全与合规约束

- 零捆绑 Python 环境与大模型权重；`release:dry-run` 扫描 `287` 个 staged 文件 `forbidden=0`。
- 源码与对外文档零硬编码本机盘符绝对路径与禁用商业云服务名。
- 应用退出 `before-quit` / `window-all-closed` 自动调用 `voiceStudioManager.unload('all')` 回收常驻子进程。
