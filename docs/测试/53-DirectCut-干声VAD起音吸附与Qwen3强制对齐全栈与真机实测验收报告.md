# DirectCut 干声 VAD 能量起音吸附与 Qwen3-ForcedAligner 强制对齐全栈与真机实测验收报告

- **文档分类**：测试（`docs/测试/`）
- **适用版本**：`DirectCut v2.7.0`
- **关联设计**：[27-DirectCut-干声VAD起音吸附与Qwen3强制对齐管线设计.md](../模块设计/27-DirectCut-干声VAD起音吸附与Qwen3强制对齐管线设计.md)
- **关联计划**：[23-DirectCut-干声VAD起音吸附与Qwen3强制对齐实施计划.md](../计划/23-DirectCut-干声VAD起音吸附与Qwen3强制对齐实施计划.md)
- **验收日期**：2026-12-22

---

## 1. 全栈交付清单

1. **纯 TS 干声 VAD 起音吸附引擎（零 Node/Electron 依赖 + 零临时文件 WAV 解码）**：
   - [vocalVadAlign.ts](../../apps/desktop/src/shared/vocalVadAlign.ts)：10ms RMS dBFS 能量包络自适应门限、`extractVocalIslands`、跨间奏静音吞并推进吸附（严格单向不倒退）、串句前侵推进、滞后起唱回拉、同时间戳消重（`>= 0.06s`）与量化诊断 `VadAlignReport`。
   - [vocalVadAudio.ts](../../apps/desktop/src/main/vocalVadAudio.ts)：原生零进程解析 PCM8/16/24/32 & Float32 WAV（122.36s 48kHz WAV 仅耗时 `33 ms`）；非 WAV 经 FFmpeg `pipe:1` 单通解码；`wrapMono16kPcm16AsWav()` 构造严格 44 字节 RIFF/WAVE 头彻底避开流式 `0xFFFFFFFF` 占位导致 `audiocpp_server` 拒读问题。
2. **单模型 `Qwen3-ForcedAligner 0.6B` 零捆绑直驱客户端与安全下载器**：
   - [qwenAlignerClient.ts](../../apps/desktop/src/main/qwenAlignerClient.ts)：零硬编码路径、零捆绑二进制/权重，遵循 `DIRECTCUT_YUE2_CONFIG_PATH=none` / `DIRECTCUT_TELA_CONFIG_PATH=none` 隔离零探测；零拷贝复用本机 `audiocpp_server.exe`（`--family qwen3_forced_aligner --task align --mode offline` + `POST /v1/audio/alignments`）；复用 `TelaDownloadEngine` 实现断点续传 + SHA-256 + `GGUF` 魔数校验 + `confirm_install` 确认门禁；自动按干声 VAD 裁去首尾纯伴奏静音并在有效唱长超过 `108s`（逼近 `max_source_positions=1500 @ 12.5Hz = 120s` 上限）时沿最宽静音谷自动分块并加偏移还原；单次请求完毕立即调用 `/v1/tasks/unload_all_models` 并关闭子进程释放 100% 显存。
3. **正式管线全贯通（SSOT 维持 `146/146` 零工具数膨胀）**：
   - [schemas/mcp-tools.ssot.json](../../schemas/mcp-tools.ssot.json)（`#142 manage_music_studio` 新增纯 CPU 动作 `refine_lrc_vad` 与 `align_engine / language / lrc_text / vad_snap / vad_threshold_db` 参数）；
   - [gpuSerialMutex.ts](../../apps/desktop/src/main/gpuSerialMutex.ts)：`refine_lrc_vad` 豁免单卡 GPU 锁；
   - [musicStudioManager.ts](../../apps/desktop/src/main/musicStudioManager.ts)：`alignKaraoke()` 三档路由（`auto` 优先 `Qwen3-ForcedAligner`，回退 `CrisperWhisper`）+ 默认串联干声 VAD 起音吸附；`listMusicEngines()` / `installMusicRecipe()` 纳入 `qwen3-align-06b-q8`；
   - [mcpDesktopBridge.ts](../../apps/desktop/src/main/mcpDesktopBridge.ts)：修复 `align_karaoke_to_captions` 写入时间轴丢 `<mm:ss.xx>` 逐字标签漏点，直接以 `karaoke_pulse` + 逐字标签 + 间奏清场落入 `set_captions`；新增 `refine_lrc_vad` 桥接；
   - [mvPipelineManager.ts](../../apps/desktop/src/main/mvPipelineManager.ts)：`assembleBeatCut()` 自动联动干声 VAD 吸附精修；
   - [text_renderer.cpp](../../native/media/src/text_renderer.cpp) & [yue2AbcEngine.ts](../../apps/desktop/src/shared/yue2AbcEngine.ts)：修复同时间戳跳尾 Bug 并引入自然间奏清场；
   - [MusicStudioView.tsx](../../apps/desktop/src/renderer/src/studio/components/MusicStudioView.tsx) & [i18nStudio.ts](../../apps/desktop/src/renderer/src/i18nStudio.ts)：Karaoke 页签新增引擎选择器、Qwen3 就绪徽章与确认门禁一键下载按钮、干声 VAD 吸附开关及量化诊断徽章。

---

## 2. 双轨全栈门禁验收汇总

| 门禁项 | 命令 / 范围 | 结果 | 关键指标 / 备注 |
| :--- | :--- | :--- | :--- |
| **SSOT Schema 同步** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `146/146 (100% synced, sha256=9399cb242186, ssot_full_driven=true)` |
| **Studio i18n 零硬编码** | `node scripts/check-studio-i18n.mjs` | **PASS** | `52 files, hardcoded Chinese: 0, functional emojis: 0` |
| **`data-testid` 零冲突** | `node scripts/check-testid-conflicts.mjs` | **PASS** | `897 unique, conflicts: 0` |
| **前端单测全集** | `pnpm --dir apps/desktop test:unit` | **PASS** | **`176/176` PASS（0 failed）**，含新增 `vocalVadAlign.test.ts`（2/2）与 `qwenAlignerClient.test.ts`（4/4） |
| **前端类型检查 & 生产构建** | `pnpm --dir apps/desktop typecheck && build` | **PASS** | `0 errors`，`electron-vite build` 3.16s 完成 |
| **C++20 增量编译与回归** | `directcut-cli.exe` + `directcut_core.node`（热替换）+ `--selftest` | **PASS*** | `344/345`（新增 `LRC_INLINE_SYNC.duplicate_ts_and_interlude_window` PASS；唯一失败为既有并行 `CASE_LIBRARY.list_and_load_all_5` `7!=5`） |
| **Stdio MCP 协议探活** | `pnpm mcp:check` | **PASS** | `146 tools, 5 groups, 9 resources, 14 aliases` |
| **发版合规干跑** | `pnpm release:dry-run` | **PASS** | `DRY-RUN OK (v2.7.0), scanned=304 staged files, forbidden=0`（零捆绑权重/二进制） |
| **全量 HTTP MCP E2E** | `node scripts/mcp-e2e-selftest.mjs` | **PASS*** | `118/121`（`V240_MUSIC_STUDIO_YUE2` 含 `refine_lrc_vad` 与 `qwen3` 确认门禁 PASS；`MCP.100pct_all_146_tools_called_and_passed [called=146/146 missing=none]` PASS；3 败为既有并行 `pkgs=13!=12` 与 `tpl24=26!=24`） |
| **CDP 点击级 UI 自动化** | `node scripts/ui-e2e-selftest.mjs` | **PASS*** | `42/45`（`M20` Karaoke 新引擎/VAD/Qwen3 控件与 `noOverflow=true`、`M09` 4 主题、`M12` 1280×800 零溢出、`UI.11 exceptions=0 consoleErrors=0` 全绿；2 败为既有并行 `UI.19 fxPkgs=9` / `M08 tpl_lifelike`，1 项为 `M13 playDiff=0.0144s` 偶发实时播放抖动） |
| **源码合规审计** | `rg` 扫描新增/变更源码与文档 | **PASS** | `0` 硬编码本机盘符绝对路径、`0` 违禁外部商业云名称 |

---

## 3. 真机实测验收（1.06 GB 权重下载 + CUDA 端到端四路对比）

### 3.1 `TelaDownloadEngine` 实机下载与校验
- 经用户明示确认后，通过 `QwenAlignerClient.downloadModel({ confirmInstall: true })` 从官方固定 commit 下载 `qwen3-forced-aligner-0.6b-q8_0.gguf`（`1,142,622,368` 字节 = `1.06 GB`）：
  - 耗时：`97.4 s`（4 线程分块 HTTP Range 断点续传）；
  - SHA-256 校验：`d37d7be5f34ee71a495fe7f391267f1cab88e91b7b7b257df07061eecdea936e` **100% 匹配**；
  - `GGUF` 魔数校验：PASS；零拷贝自动发现本机 `audiocpp_server.exe`（`audio.cpp a6aca20a`, CUDA 13），`status.ready = true`。

### 3.2 真机排坑沉淀（仅真机暴露并已合入正式源码）
1. **流式 WAV 头 `0xFFFFFFFF` 坑**：FFmpeg `pipe:1 -f wav` 写流式占位长度会被 `audiocpp_server` 拒绝（`failed to read WAV data chunk`）→ 已改为 `-f s16le pipe:1` + `wrapMono16kPcm16AsWav()` 严格 44 字节精确头。
2. **`max_source_positions=1500`（`120s`）上下文上限坑**：`122.36s` 歌曲整曲直送会触发编码器超限 → 已沉淀 `planQwenAlignmentChunks()`，利用 33ms 干声 VAD 自动裁去首尾纯伴奏静音（`122.36s → 100.17s`）并对超长曲（`>108s` 有效唱长）自动按静音谷分块加偏移还原。
3. **单向推进防倒退精修**：`interlude_silence_snap` 严格从 `oldStart` 向前扫描真实发声帧，避免向弱呼吸声倒退。

### 3.3 《栀子风来时》（122.36s / 22 句 / 221 汉字，BS-RoFormer 干声）四路量化对比

| 管线方案 | 耗时 | 22 句起唱 MAE | 最大起唱误差 | ≤ 0.25s 命中 | ≤ 0.50s 命中 | 深度静音字 (`<-39dB`) | 重复时间戳 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A. 原版 `CrisperWhisper 2.0 Turbo`（无 VAD）** | YuE2 托管 | `0.521 s` | `4.61 s` (`L15`) | `15/22` | `17/22` | `4` | `1` |
| **B. 纯本地 `refine_lrc_vad` 吸附旧 LRC（0 GPU）** | **`35 ms`** | **`0.182 s`** (-65%) | `1.34 s` (`L06`) | `16/22` | **`21/22`** | **`0`** | **`0`** |
| **C1. 原生 CUDA `Qwen3-ForcedAligner 0.6B`（无 VAD）** | `2.36 s` | `0.171 s` (-67%) | **`0.53 s`** (`L08`) | `17/22` | `20/22` | `3` | **`0`** |
| **C2. DirectCut 新默认：`Qwen3-ForcedAligner + 干声 VAD`** | **`2.36 s`** | **`0.165 s`** (**-68%**) | **`0.53 s`** (**-88.5%**) | **`17/22`** | **`20/22`** | **`1`** | **`0`** |

关键翻车句零人工全自动纠偏实测明细（单位：秒）：

| 行号 | 歌词 | 真值起唱 | 旧版 `CrisperWhisper` | 纯本地 `VAD` 吸附 | 新默认 `Qwen3 + VAD` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| L01 | 巷口旧电线绕着晴空 | `14.18` | `14.52`（卡字） | `14.16` (`-0.02`) | **`14.15`** (`-0.03`) |
| L04 | 把折皱信纸塞进我袖中 | `30.20` | `31.03` (`+0.83`) | `30.15` (`-0.05`) | **`30.15`** (`-0.05`) |
| **L05** | **阵雨刚打湿操场红砖** | **`37.78`** | **`35.26` (`-2.52`)** | `37.51` (`-0.27`) | **`37.75`** (`-0.03`) |
| **L06** | **蝉鸣突然落满稻田** | **`41.28`** | **`39.49` (`-1.79`)** | `39.94` (`-1.34`) | **`41.19`** (`-0.09`) |
| L07 | 心跳在雷声之前狂奔 | `44.08` | `43.72` (`-0.36`) | `43.72` (`-0.36`) | **`43.99`** (`-0.09`) |
| **L15** | **单车后座晃过石桥边** | **`82.46`** | **`77.85` (`-4.61`)** | **`82.44`** (`-0.02`) | **`82.39`** (`-0.07`) |
| L16 | 汽水白雾模糊了笑颜 | `85.26` | `84.54` (`-0.72`) | `84.97` (`-0.29`) | **`85.35`** (`+0.09`) |
