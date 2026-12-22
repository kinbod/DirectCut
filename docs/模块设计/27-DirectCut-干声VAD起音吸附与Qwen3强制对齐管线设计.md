# DirectCut 干声 VAD 能量起音吸附与 Qwen3-ForcedAligner 强制对齐管线架构设计

- **文档分类**：模块设计（`docs/模块设计/`）
- **适用版本**：`DirectCut v2.7.0+`
- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)
- **状态**：已完成实现、双轨门禁与 CUDA 真机验收（详见 [测试 53](../测试/53-DirectCut-干声VAD起音吸附与Qwen3强制对齐全栈与真机实测验收报告.md)）

---

## 1. 问题根源与设计目标

在《栀子风来时》MV 全链路实测中，我们对 `YuE2-Studio` 开源源码（`crates/music-server/src/lyrics_sync.rs`、`app/services/lrc-parser.ts`）与 `DirectCut` 渲染管线做了代码级复盘，发现传统 ASR（`CrisperWhisper 2.0 Turbo`）对齐中文字幕存在 **四大结构性痛点**：

1. **自由转写 + 丢弃 `word.end` 导致跨间奏静音吞并**：`YuE2-Studio` 的 `align_lyrics_words()` 只取 `word.start`，在句首漏听时将前导字均匀插值到 `[prev_time, next_anchor]` 之间（导致跨 3–5 秒纯伴奏间奏时，句首 1–2 字被直接铺进 `-180 dBFS` 纯静音，提前 2.5s–4.6s 干挂上屏）。
2. **缺少声学起音能量校验**：上游与原有 `DirectCut` 均未对 BS-RoFormer / HT-Demucs 干声做 RMS 能量包络核验，无法自动拦截「字落静音谷」或「句首晚于真实起唱点」的漂移。
3. **`align_karaoke_to_captions` 桥接丢失逐字标签**：旧版 [mcpDesktopBridge.ts](file:///e:/codexproject/自动剪辑/apps/desktop/src/main/mcpDesktopBridge.ts) 将对齐结果降级为纯文本 SRT 导入时间轴，丢失了 `<mm:ss.xx>` 内联逐字时间戳，导致 `karaoke_pulse` 无法真正按唱词逐字扫光。
4. **本地 `audiocpp_server.exe` 的原生强制对齐能力尚未激活**：已实证本机 `audio.cpp`（`a6aca20a`）原生支持 `--family qwen3_forced_aligner --task align --mode offline` 与 `POST /v1/audio/alignments`（multipart `file`, `model`, `text`, `language`），只需**单模型 1.06 GB**（`qwen3-forced-aligner-0.6b-q8_0.gguf`，无需同时加载 ASR 模型，避免二次转写错听词与 DP 猜行对应）。

### 核心目标（恪守 KISS & 零捆绑原则）
- **双保险精准对齐**：上游优先用 **单模型 `Qwen3-ForcedAligner 0.6B`** 做非自回归强制对齐（11 语种含中/粤/日/韩/英），不可用时平滑回退至 `CrisperWhisper 2.0 Turbo`；**无论哪一档上游产出 LRC，均默认经过纯本地「干声 VAD 能量起音吸附引擎」精修**。
- **100% 零捆绑、零本机硬编码路径、用户确认下载门禁**：安装包不包含 `audiocpp_server.exe` 或任何 `.gguf` 权重；零拷贝接管已安装的 `YuE2 Studio` 下的 `audiocpp_server.exe`；权重由内置 `TelaDownloadEngine` 经用户明示确认后从 HuggingFace 固定 commit 断点续传下载并做严格 SHA-256 校验。
- **SSOT 零工具数膨胀**：保持 **146/146** 统一 MCP 工具数不变，仅在 `#142 manage_music_studio` 内扩展动作 `refine_lrc_vad` 与对齐参数，同步贯穿 `mvPipelineManager` 与桌面 `MusicStudioView`。

---

## 2. 总体数据流架构

```mermaid
flowchart LR
    A["输入: 干声 WAV/混音 + 歌词文本"] --> B{"align_engine 策略"}
    B -- "auto / qwen3_forced_aligner (已就绪)" --> C["Qwen3AlignerClient\naudiocpp_server.exe\nPOST /v1/audio/alignments\n(单卡 GPU 串行锁)"]
    B -- "crisperwhisper / 未安装回退" --> D["YuE2 Studio MCP\nkaraoke_make\n(CrisperWhisper 2.0 Turbo)"]
    B -- "refine_lrc_vad (已有 LRC 纯本地)" --> E["直接进入精修"]
    C --> F["原始逐字 Enhanced LRC"]
    D --> F
    E --> F
    F --> G{"vad_snap == true\n且有干声/音频?"}
    G -- "是" --> H["vocalVadAudio.ts\n10ms RMS dBFS 能量包络"]
    H --> I["vocalVadAlign.ts\n1. 活跃人声岛提取\n2. 静音吞并拦截与起音吸附\n3. 滞后句首回拉\n4. 同时间戳消重与单调化"]
    I --> J["校准后 Enhanced LRC\n+ VadAlignReport 诊断"]
    G -- "否" --> J
    J --> K["DirectCut 时间轴字幕轨\nset_captions (保留 <mm:ss.xx> 逐字标签\n+ karaoke_pulse + C++ 自然间奏退场)"]
```

---

## 3. 核心模块设计

### 3.1 模块 A：纯 TS 干声 VAD 能量起音吸附引擎
- **文件划分**：
  - [vocalVadAlign.ts](file:///e:/codexproject/自动剪辑/apps/desktop/src/shared/vocalVadAlign.ts)（纯函数，零 Node/Electron 依赖，供主进程、渲染端与毫秒级单测复用）
  - [vocalVadAudio.ts](file:///e:/codexproject/自动剪辑/apps/desktop/src/main/vocalVadAudio.ts)（Node 音频解码：WAV 原生零进程直接解析 PCM16/PCM24/PCM32/Float32；MP3/FLAC/M4A 走 FFmpeg `pipe:1` 单通解码为 16kHz 单声道 Float32，零临时文件）
- **核心算法（4 步确定性精修）**：
  1. **10ms RMS 包络与人声活跃岛提取（`extractVocalIslands`）**：
     - 窗口 `20ms`、步进 `10ms`，计算每帧 `dBFS`；
     - 自适应底噪门限 `effThresholdDb = max(thresholdDb, min(-26, noiseFloorDb + 14))`（默认 `thresholdDb = -34 dBFS`）；
     - 连续 `>= 60ms` 超过门限记为发声区，间距 `< 280ms` 的短气口合并为同一句岛（保留 `>= 280ms` 明显换气/间奏作为独立岛边界），过滤 `< 120ms` 的呼吸杂音脉冲。
  2. **跨间奏静音吞并拦截（前移吸附）**：
     - 对每行解析 `[lineStart]` 与 `<t_0>c_0 ... <t_{n-1}>c_{n-1}`；
     - 若 `lineStart` 或前导字 `c_0..c_{k-1}` 落在深度静音区（`< effThresholdDb - 4 dB`）或与后续首个真实发声字间存在 `>= 0.35s` 连续静音谷：
       - 查找涵盖该行核心发声锚点（或位于 `[lineStart, nextLineStart]` 内的首个主岛）的活跃岛 `targetIsland`；
       - 将行首与前导失效字吸附到 `targetIsland.start`（若本行后半段存在落在发声区内的可靠锚点 `t_k`，则将前导 `0..k-1` 字按音节权重均匀分布在 `[targetIsland.start, t_k]`；若整行漂移则按权重分布于 `[targetIsland.start, min(targetIsland.end - 0.18, nextBoundary - 0.12)]`）。
  3. **滞后起唱回拉（后移纠偏）**：
     - 若本行 `lineStart` 落在某活跃岛内部，且该岛起音点 `targetIsland.start` 位于 `[prevLineLastWordEnd + 0.18s, lineStart - 0.30s]` 之间（说明上一句已结束、当前岛开头确属本句而 ASR 识别滞后，如《栀子风来时》L04 晚了 `0.83s`），自动将行首与首段字平滑回拉至 `targetIsland.start`。
  4. **同时间戳消重、严格单调与量化报告（`VadAlignReport`）**：
     - 相邻字时间差强制 `>= 0.06s`（绝不越过下句起点）；
     - 统计并返回 `totalLines`、`repairedLines`、`silenceCharsBefore`、`silenceCharsAfter`、`duplicateTsFixed`、`maxShiftSec`、`islandsCount` 及 `lineDiffs[]`。

### 3.2 模块 B：`Qwen3-ForcedAligner 0.6B` 零捆绑直驱客户端
- **文件**：[qwenAlignerClient.ts](file:///e:/codexproject/自动剪辑/apps/desktop/src/main/qwenAlignerClient.ts)（纯 Node 22，零 Electron 依赖）
- **固定模型规格（实测验证 `HTTP 200 + Accept-Ranges: bytes`）**：
  - `id`: `qwen3-align-06b-q8`
  - `filename`: `qwen3-forced-aligner-0.6b-q8_0.gguf`
  - `bytes`: `1,142,622,368`（约 `1.06 GB`）
  - `sha256`: `d37d7be5f34ee71a495fe7f391267f1cab88e91b7b7b257df07061eecdea936e`
  - `url`: `https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/3c1b13f7af7c29d14e312acf62679025cc67b01e/Qwen3-ForcedAligner-0.6B-GGUF/qwen3-forced-aligner-0.6b-q8_0.gguf`
  - `licenseUrl`: `https://huggingface.co/Qwen/Qwen3-ForcedAligner-0.6B/blob/main/LICENSE`（Apache-2.0）
- **零拷贝发现与隔离门禁**：
  - 当 `DIRECTCUT_YUE2_CONFIG_PATH=none` 或 `DIRECTCUT_TELA_CONFIG_PATH=none` 时，**严格零探测、零拉起进程、零网络请求**。
  - **运行时发现顺序**：`DIRECTCUT_AUDIOCPP_BIN` → `<yue2.installDir>/data/audiocpp/runtime/audiocpp/audiocpp_server.exe` → `<directcutModelsDir>/audiocpp/audiocpp_server.exe`。
  - **权重发现顺序**：`DIRECTCUT_QWEN_ALIGNER_PATH` → `<directcutModelsDir>/qwen3-karaoke/qwen3-forced-aligner-0.6b-q8_0.gguf` → `<yue2.installDir>/data/karaoke/models/qwen3-karaoke/qwen3-forced-aligner-0.6b-q8_0.gguf`。
- **调用协议（与本机 `audiocpp_server.exe` OpenAPI 1:1 匹配）**：
  - 动态分配本机空闲端口拉起短生命周期子进程：
    `audiocpp_server.exe --host 127.0.0.1 --port <freePort> --no-ui --backend cuda --max-loaded-models 1 --idle-unload-ms 15000 --model <ggufPath> --family qwen3_forced_aligner --model-id qwen3-align --task align --mode offline --request-option clamp_timestamps_to_audio=true`（若无 CUDA 自动降级 `--backend cpu`）；
  - 轮询 `GET /health` 就绪后，对单曲干声（转为 16kHz 单声道 WAV 内存缓冲）发起 `POST /v1/audio/alignments`（`multipart/form-data`: `model=qwen3-align`, `language=<Chinese|English|Japanese|Korean|Cantonese|...>`, `text=<cleanLyrics>`, `file=<wavBlob>`）；
  - **按原歌词行结构重建增强 LRC**：将响应 `words: [{ word, start, end }]` 顺序映射回原歌词每一行（保留标点与分行，绝不篡改原词），请求结束立即 `POST /v1/tasks/unload_all_models` 并关闭子进程，**释放 100% 显存**；
  - 全程包裹在 `gpuSerialMutex`（单卡 GPU 串行锁）内，禁止与 Tela / YuE2 抢显存 OOM。
- **按需下载（复用 `TelaDownloadEngine`）**：
  - 接入 `MusicStudioManager.listMusicEngines()` 与 `installMusicRecipe()`（`recipe_engine='qwen3_forced_aligner'`, `recipe_model='qwen3-align-06b-q8'`）；
  - 未传 `confirm_install: true` 时返回 `PENDING_USER_CONFIRMATION`（附带准确体积 `1.06 GB`、官方 URL、SHA-256 与 Apache-2.0 许可链接）；
  - 确认后复用 `TelaDownloadEngine` 执行分块断点续传与 SHA-256 校验，落盘至 `%LOCALAPPDATA%/DirectCut/models/qwen3-karaoke/`（支持自定义镜像与磁盘余量预检）。

### 3.3 模块 C：正式管线贯通（SSOT / Bridge / MV 流水线 / 桌面 UI）
1. **SSOT 契约（`schemas/mcp-tools.ssot.json` 维持 `146/146`）**：
   - `#142 manage_music_studio` 新增动作 `refine_lrc_vad`（纯 CPU，豁免 GPU 串行锁）；
   - 新增参数：`align_engine`（`auto | qwen3_forced_aligner | crisperwhisper`）、`vad_snap`（boolean，默认 `true`）、`vad_threshold_db`（number，默认 `-34`）、`language`（string）、`lrc_text`（string）。
2. **修复 `mcpDesktopBridge.ts` `align_karaoke_to_captions` 丢逐字标签漏洞**：
   - 当对齐结果包含增强逐字 `<mm:ss.xx>` 时，直接将每行带标签文本写入 `set_captions`（`overrides` + 间奏空白清场标记 + `motion: 'karaoke_pulse'` + `highlight: true`），完整激活 C++20 DirectWrite 字内平滑扫光与自然间奏退场；无逐字标签时才降级纯文本 SRT。
3. **`mvPipelineManager.ts` 自动联动**：
   - `assembleBeatCut()` 在检测到 `lrcText` 且存在 `vocal_path`（或 `song_path`）且 `vad_snap !== false` 时，自动调用 `vocalVadAudio + vocalVadAlign` 做起音吸附精修，返回 `vadReport` 诊断摘要。
4. **桌面 UI（[MusicStudioView.tsx](file:///e:/codexproject/自动剪辑/apps/desktop/src/renderer/src/studio/components/MusicStudioView.tsx) Karaoke Tab）**：
   - 新增对齐引擎选择下拉框（`Auto (Qwen3 优先)` / `Qwen3 ForcedAligner 0.6B` / `CrisperWhisper 2.0 Turbo`）+ 就绪状态胶囊与未装时的「安装 Qwen3 强制对齐模型（1.06 GB）」按钮（走二次确认）；
   - 新增「干声 VAD 起音吸附」勾选框（默认勾选）；
   - 对齐预览区顶部展示 `VadAlignReport` 徽章（如引擎名、修复行数、消除静音字数、最大纠偏秒数）；
   - 全部文案严格通过 `i18nStudio.ts` 管理（`check-studio-i18n.mjs` 0 硬编码中文 / 0 功能 emoji）。

---

## 4. 验收标准与双轨门禁

1. **静态与 SSOT 门禁**：`codegen-mcp-schema.mjs --check --strict-cpp`（`146/146`）、`check-studio-i18n.mjs`（`0/0`）、`check-testid-conflicts.mjs`（`0` 冲突）、`pnpm --dir apps/desktop typecheck && build`。
2. **新增单元测试**：
   - `vocalVadAlign.test.ts`：覆盖跨 5 秒间奏静音吞并吸附（复现《栀子风来时》L05/L15 真实数据）、滞后起唱回拉（L04）、同时间戳消重、静音诊断统计与纯 WAV PCM16/Float32 解析；
   - `qwenAlignerClient.test.ts`：覆盖隔离零探测、`audiocpp_server` Mock HTTP `/health` + `/v1/audio/alignments` 端到端对齐、语言码映射、多行 LRC 重建与 `confirm_install` 门禁 + `TelaDownloadEngine` Mock 断点续传校验；
   - `musicStudio.test.ts` & `mvAndForensicQa.test.ts` 回归全绿。
3. **C++ / MCP / UI 门禁**：增量编译 `directcut-cli.exe` + `directcut_core.node`（热替换零杀窗口），过 `pnpm mcp:check`（`146 tools`）、`pnpm test:mcp`、`pnpm test:ui` 与 `pnpm release:dry-run`（`forbidden=0`）。
4. **真机实测验证**：
   - 必做：用新沉淀的 `refine_lrc_vad` 对《栀子风来时》原漂移 `gardenia_e.lrc` + `vocal_gardenia_e_48k.wav` 做零人工全自动精修，验证 L05/L15 漂移自动归零；
   - 可选（经用户同意下载 `1.06 GB` 权重后）：在真实 CUDA `audiocpp_server.exe` 上直接跑 `Qwen3-ForcedAligner 0.6B` + VAD 吸附，量化对比与旧 `CrisperWhisper` 的逐句起音误差。
