<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 22 · DirectCut v2.4.0：YuE2 音乐工坊与原生 ABC 分轨集成架构设计

> **版本**：`DirectCut v2.4.0`  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)  
> **状态**：已完成验收（SSOT `142` 工具 / 统一 6 阶段桌面端）

---

## 1. 背景与设计目标

在 `DirectCut v2.4.0` 已落地的 2D 俯视走位、夜间挂机选片、跨模型色彩匹配与 Website Sizzle 宣传片基础上，影视短剧与商业成片制作仍然高度依赖**零版权风险的原创配乐、纯音乐双保险控制、零鼓点纯净人声分离与逐词卡拉 OK 字幕对齐**。

本次集成遵循 DirectCut 单应用架构与外挂引擎隔离铁律：

1. **零捆绑外挂桥接**：源码仓与安装包**绝不捆绑** `YuE2-Studio.exe` 或任何音频模型权重，由 `MusicStudioManager` 通过 `<configDir>/tela.json` 的 `yue2` 节点或环境变量 `DIRECTCUT_YUE2_DIR` / `DIRECTCUT_YUE2_MCP_URL` 动态接管用户本机安装目录。
2. **仅剪辑模式与测试强隔离**：支持 `DIRECTCUT_YUE2_CONFIG_PATH=none`（及继承 `DIRECTCUT_TELA_CONFIG_PATH=none`）实现零探测完全隔离；`DIRECTCUT_EDIT_ONLY=1` 时主进程绝不实例化 `MusicStudioManager`，对外 MCP 保持 `103` 工具纯净裁剪面。
3. **纯 TypeScript 精确有理数原生 ABC 引擎**：零依赖、零浮点误差（BigInt `Frac`），将双声部原生 ABC 解析、校验、比较、去和弦、事件编译与人声转纯音乐移轨直接内置到桌面端与无头桥接层，无需启动外部 GPU 服务即可秒级运行。
4. **单卡 GPU 显存友好调度**：`manage_music_studio` 的重算力动作统一纳入 `GpuSerialMutex` 串行锁，豁免 14 个纯 CPU / 只读 / 暂停 / 配方管理动作（新增 `list_music_engines`、`install_music_recipe`、`music_pair_unload`）；歌曲导出与分轨完成后默认执行 `engine_pause` 自动释放显存。

---

## 2. 系统分层与数据流

```mermaid
flowchart TB
  UI["资产阶段 · 配乐工坊 (MusicStudioView)\n音频检查器 (InspectorAudioFxSection)\n设置 · 存储 (TelaMusicCard)"]
  PRELOAD["Preload 轻量桥\nwindow.directCut.music.*"]
  BRIDGE["Electron 主进程\nmcpDesktopBridge.ts\n(#142 manage_music_studio / #92 separate_vocals)"]
  ABC["共享纯 TS 引擎\nyue2AbcEngine.ts\n(BigInt Frac / 6 段式曲风 / Enhanced LRC)"]
  MGR["外挂调度器\nMusicStudioManager\n(tela.json -> yue2 / JSON+SSE MCP / 本地 CLI)"]
  LOCK["单卡 GPU 串行锁\nGpuSerialMutex"]
  CPP["C++20 无头引擎\nmcp_tools_studio_bridge.cpp\nmcp_tools_wave5.cpp\nLocalTelaConfig.yue2_*"]
  EXT["外部本机 YuE2 Studio\nStreamable HTTP MCP (:8791/mcp)\nBS-RoFormer / HT-Demucs 6-Stem / Apollo / LoRA"]

  UI --> PRELOAD --> MGR
  UI --> BRIDGE
  BRIDGE --> ABC
  BRIDGE --> LOCK --> MGR
  BRIDGE --> CPP
  MGR --> EXT
```

---

## 3. 核心模块设计

### 3.1 SSOT 协议升版（`141 → 142`）

- 唯一真源 `schemas/mcp-tools.ssot.json` 同步生成 C++ 与 TS 编目（`sha256=66dbc8eaa8ac`）：
  - 分组分布：`edit=61` / `studio=39` / `media=12` / `export=7` / `system=23`，合计 **`142`** 个主工具 + `14` 个 A2 兼容别名（`include_aliases=true` 为 `156`），`DIRECTCUT_EDIT_ONLY=1` 维持 **`103`**。
- 新增 **`#142 manage_music_studio`**（`group: "studio"`, `category: "audio"`），共 **22** 个 `action`：
  - **状态、引擎目录与生命周期**：`status`、`configure`、`engine_pause`、`engine_resume`、`list_loras`、`list_music_engines`、`install_music_recipe`、`music_pair_unload`
  - **纯 CPU 编排与乐谱**：`compile_style`、`abc_inspect`、`abc_compare`、`abc_strip_chords`、`abc_compile`、`abc_instrumentalize`
  - **AI 创作与音频后期**：`compose_score`、`transcribe_score`、`create_song`、`split_stems`、`slice_vocals_for_shots`、`align_karaoke_to_captions`、`restore_audio`、`raw_mcp`
  - **多引擎扩展参数**：`engine_preset`、`music_source`、`ace_backend`、`ace_variant`、`loop_depth`（`1..3`）、`sampler_mode`、`steps`、`redo`、`keyscale`、`timesignature`、`synth_batch_size`（`1..4`）、`acestep_mode`、`recipe_engine`、`recipe_model`、`confirm_install`。
- 扩展 **`#92 separate_vocals`**：
  - `stem_engine` 枚举扩展至 `["auto", "bsroformer", "htdemucs_6stems", "spleeter", "dsp"]`；
  - 新增 `export_6stems` 布尔参数；桌面端就绪时直走 `YuE2` 分轨引擎，无头或未安装环境按约定返回结构化提示或优雅回退内置 C++ 分离器。

### 3.2 纯 TS 原生双声部 ABC 与曲风引擎（`yue2AbcEngine.ts`）

- **精确有理数 `Frac`（BigInt）**：彻底消除长乐谱多连音与附点节拍累积误差。
- **严格原生双声部规则校验**：
  - 仅允许 `Vocal` 与 `Ins` 两个规范声部；
  - 强制原生和弦符号归属 `Vocal` 声部（在 `Ins` 声部出现和弦即抛 `AbcError`）；
  - 跨小节连音延音变音记号保留与同小节跨八度变音传播；
- **6 段式曲风编译与纯音乐双保险**：
  - `compileMusicStyle` 自动拼接流派/情绪/速度/调式/配器/补充描述；
  - 勾选纯音乐时自动注入前缀 `Instrumental,` 与尾部 `no vocals`，并依据乐谱 `% section` 生成空结构模板；
- **CJK 卡拉 OK 字幕强锁**：
  - `containsCjkText` 自动识别中日韩歌词并切换至多语对齐模型（如 `crisperwhisper-turbo`），`parseEnhancedLrcToCaptions` 解析逐词时间戳输出 DirectCut 字幕轨。

### 3.3 外挂调度器 `MusicStudioManager`

- **配置持久化与隔离**：将 `installDir`、`mcpUrl`、`autoPauseVram` 持久化在 `tela.json -> yue2` 节点（不破坏既有 Tela 字段）；无头 C++ `LocalTelaConfig` 同源读取并同步支持环境变量覆盖。
- **Streamable HTTP MCP（JSON + SSE）**：自动兼容普通 JSON 与 `text/event-stream` 双响应模式，配合任务轮询完成 `create_song`、`compose_score`、`transcribe_score`、`restore_audio` 等长耗时任务。
- **本地 CLI 分轨管线**：
  - `bsroformer`：先通过 `bs_roformer-cli` + `voc_fv6-Q8_0.gguf` 提取零鼓点纯净干声，再以 48kHz 浮点域精确相减合成无相位伪影伴奏，输出 `48000 Hz / 2ch / PCM16` WAV；
  - `htdemucs_6stems`：输出人声/鼓/贝斯/吉他/钢琴/其他 6 轨 WAV，支持一键铺满时间轴 `A1..A6`。
- **分镜对口型切片（`slice_vocals_for_shots`）**：按分镜时长自动切出 `48kHz` `S01_vocal.wav` 等音频并回写分镜 `audioRef/audioPath/audio`。
- **五档场景预设与「ACE Music V1 Flash 写谱 + YuE2 演唱渲染」天花板组合流**：
  1. **`ace_compose_yue2_render`（默认推荐组合流）**：第一阶段调用 `acemusic-cpp`（`generate_score: true`，支持 `sampler_mode` / `steps` / `redo` / `keyscale` / `timesignature`）生成高质量原生 ABC 乐谱 → 经远端 `score_check`/`score_fix` 与本地 `yue2AbcEngine` 双重校验（纯音乐模式自动执行 `Vocal→Ins` 移轨）→ 调 `music_pair_unload` 卸载写谱模型释放显存 → 第二阶段切回 `YuE2` `{ kind: 'local' }` 携带 `abc` 与 `harmony: false` 渲染演唱音频，输出 `-14 LUFS` 成片并执行 `engine_pause` 收尾。
  2. **`ace_flash`（单模型流行/电子快产）**：默认后端 `hotstep`，循环深度默认推荐 **`depth=3`**（范围 `1..3`），兼顾编曲丰富度与出歌稳定性。
  3. **`yue2`（纯净人声/原声直出）**：直走本机 `yue2-cpp / local`，主打无底噪清澈声学渲染。
  4. **`minimax_music3`（长歌段落抽卡）**：支持 `synth_batch_size`（`1..4`）同批多版抽选。
  5. **`acestep_1_5`（MIT 商用/规划重绘）**：支持 `acestep_mode` 路由 `ace_plan` / `ace_understand` 等规划与精修模式。
- **按需安装许可二次确认门禁**：`install_music_recipe` 严格校验 `confirm_install === true`；未明确确认时桌面端与 C++20 无头层统一拦截并返回 `PENDING_USER_CONFIRMATION`（防止未经授权的大体积模型下载）。
- **隔离态与未配置态防闪现优化**：`listMusicEngines()` 在隔离态（`isolated === true`）或未配置时零外网/本地探测直接返回静态五档预设元数据；UI 挂载探测在未配置/隔离态提前 `return` 且仅用户手动刷新置 `probing=true`，彻底消除状态徽章闪现 `探测中...`。

### 3.4 桌面 UI 与 6 阶段壳层联动

- **资产阶段新增 `mode-music` 子模式**（`MusicStudioView.tsx`，`requiresAi: true`，严格通过 `check-studio-i18n.mjs` 0 硬编码中文 / 0 功能 emoji 校验）：
  - 创作面板：五档场景预设切换栏（`music-engine-preset-bar`）、按预设动态参数区（`music-ace-backend-select`、`music-ace-variant-select`、`music-loop-depth-select` 默认 `3`、`music-batch-size-select`、`music-acestep-mode-select`）、顶部 `music-btn-unload-pair` 显存卸载按钮、按需安装与内联许可二次确认栏（`music-btn-install-recipe` / `music-install-confirm-bar`）；歌曲/纯音乐/翻唱三模式、曲风双保险实时编译预览、本地 LoRA 下拉、防循环和声开关与自动导入时间线；
  - 右侧三工作区：`ABC 乐谱`（组合流返回 `composedAbc` 自动同步编辑器，支持编写/作曲/扒谱/校验/纯音乐移轨/去和弦）、`分轨与切片`（BS-RoFormer 双轨、HT-Demucs 6 轨、Apollo 修复、推送时间轴与分镜切片）、`卡拉 OK 对齐`（含 CJK 强锁提示与字幕预览）。
- **检查器与画布联动**：`InspectorAudioFxSection.tsx` 扩展 `bsroformer` / `htdemucs_6stems` 选项并联动 `export_6stems: true`；`CanvasStudioView.tsx` 在音色/分镜检查区提供直达配乐工坊快捷按钮。
- **设置面板**：`TelaMusicCard.tsx` 挂载于设置 → Tela → 存储子 Tab 底部，支持路径配置、目录选取、MCP URL、自动释放显存开关与实时探活。

---

## 4. 安全与合规约束

- **零闭源权重/二进制捆绑**：`release:dry-run` 扫描确保发行包零包含 `YuE2-Studio.exe` 或模型权重。
- **零本机路径泄漏**：源码与文档中零硬编码开发机盘符与用户目录路径。
- **单写者 Undo 守卫**：仅非 UI 外部 MCP 变更回推 `updatedRoomJson`，避免滞后快照覆盖编辑历史。
- **GPU 互斥防 OOM**：重算力音乐动作串行占用 `GpuSerialMutex`，纯 CPU 乐谱与状态动作即时放行。
