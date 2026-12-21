<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 49 · DirectCut v2.4.0 YuE2 音乐工坊全栈 11 大门禁与真机联调验收报告

> **结论**：**ALL 11 GATES PASS（11/11 全绿、本机真机冒烟联调全绿、零本机路径泄漏、零禁用云服务名、零控制台报错）**  
> **版本**：`DirectCut v2.4.0` · **统一 SSOT MCP 工具**：`142`（`edit=61, studio=39, media=12, export=7, system=23`, `aliases=14`, `editOnly=103`）  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)

---

## 1. 验收范围与测试环境

本次终验覆盖 DirectCut `v2.4.0` 集成外挂 `YuE2 Studio` 音乐工坊的全栈交付内容，包括：

- **SSOT 与 C++ 原生层**：`#142 manage_music_studio`（**22 actions**，含五档引擎预设、`list_music_engines`、`install_music_recipe`、`music_pair_unload` 及 `PENDING_USER_CONFIRMATION` 未确认门禁）、`#92 separate_vocals` 扩展（`bsroformer` / `htdemucs_6stems` + `export_6stems`）、`LocalTelaConfig.yue2_*` 配置持久化与 `DIRECTCUT_YUE2_CONFIG_PATH=none` 强隔离、`buildMcpAboutPayload` 默认工具数同步至 `142`。
- **桌面端主进程与纯 TS 核心**：`yue2AbcEngine.ts`（BigInt `Frac` 原生双声部 ABC 引擎、6 段式曲风与纯音乐双保险、CJK 卡拉 OK 字幕强锁）、`MusicStudioManager`（JSON+SSE HTTP MCP、五档预设路由与「ACE 写谱 + YuE2 渲染」两阶段组合流、`ace_flash` 默认 `hotstep` + `depth=3`、按需安装确认门禁、隔离态零探测、本地 CLI 分轨、分镜人声切片、显存自动释放）、`GpuSerialMutex` 14 项纯 CPU/只读/管理动作豁免。
- **桌面端 UI 与 6 阶段壳层**：资产阶段 `mode-music`（`MusicStudioView` 五档预设栏、动态参数、内联按需安装二次确认栏、卸载切模显存与隔离态徽章防闪现）、音频检查器 5 引擎下拉与 6 轨导出、画布快捷直达、设置 → Tela → 存储外挂桥接卡片、四主题与 `1280×800` 零溢出布局。
- **双轨自动化与真机联调**：扩写 `scripts/mcp-e2e-selftest.mjs`（`V240_MUSIC_STUDIO_YUE2` 含五档预设与安装确认门禁 + `142/142` 全覆盖）与 `scripts/ui-e2e-selftest.mjs`（`M20_v24_yue2_music_studio_abc_stems_and_settings` 含 `presets=true` 与 `depth=3`），并对宿主机已安装 `YuE2 Studio v6.0.0` 执行只读不改库的真机冒烟与 `listMusicEngines()` 配方缺项探测。

---

## 2. 强制双轨质量门禁实测结果（11/11 PASS）

| # | 门禁命令 | 实测结果 | 关键指标 |
| ---: | :--- | :--- | :--- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `total=142 v2.4.0 sha256=66dbc8eaa8ac`, `max_tool_json=6110B`, `mcp_schemas.cpp=142/142`, `ssot_full_driven=true` |
| 2 | `node scripts/check-studio-i18n.mjs` | **PASS** | 扫描 `50` 文件，`hardcoded Chinese: 0`, `functional emojis: 0` |
| 3 | `node scripts/check-testid-conflicts.mjs` | **PASS** | 扫描 `150` 文件，`833` 个唯一静态 `data-testid`，`conflicts: 0` |
| 4 | `pnpm selftest`（`directcut-cli --selftest`） | **PASS** | **`340 passed, 0 failed`** (`SELFTEST OK`)，`V240_MUSIC_STUDIO_YUE2` (`ms=1 sep_fb=1`) |
| 5 | `pnpm studio:selftest`（`directstudio-cli --selftest`） | **PASS** | **`58/58 passed, 0 failed`** (`STUDIO SELFTEST OK`) |
| 6 | `pnpm test:unit` | **PASS** | **`148/148 pass, 0 fail`**（`suites 45`，含 `v6.0.0` 真实协议契约回归单测） |
| 7 | `pnpm typecheck && pnpm build` | **PASS** | `tsconfig.node.json` & `tsconfig.web.json` `0` 错误；前端构建 `1.70s` |
| 8 | `pnpm mcp:check` | **PASS** | **`142 tools, 5 groups, 9 resources, 14 aliases`** |
| 9 | `node scripts/mcp-e2e-selftest.mjs` | **PASS** | **`118 passed, 0 failed`（`37.08s`）**，**`called=142/142 missing=none`**，`multi=true(presets=5,gate=PENDING_USER_CONFIRMATION)` |
| 10 | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS** | **`DRY-RUN OK (v2.4.0)`**，`scanned=286 staged files, forbidden=0` |
| 11 | `node scripts/ui-e2e-selftest.mjs` | **PASS** | **`43 passed, 0 failed`（`170.94s`）**，`exceptions=0 consoleErrors=0`，`M20` 含 `presets=true` 全绿 |

---

## 3. 双轨 E2E 新增用例明细

### 3.1 HTTP MCP E2E（`V240_MUSIC_STUDIO_YUE2`）

- 隔离环境变量新增 `DIRECTCUT_YUE2_CONFIG_PATH: 'none'`，实测无配置零探测：`status` 返回 `configured=false, isolated=true, bsroformerReady=false`。
- `compile_style` 纯音乐模式自动注入前缀 `Instrumental,` 与尾部 `no vocals` 双保险。
- 原生双声部 ABC 全套纯 CPU 动作通过：`abc_inspect`、`abc_compare`、`abc_strip_chords`、`abc_compile`、`abc_instrumentalize`。
- `slice_vocals_for_shots` 基于合成 `2s 48kHz stereo PCM16` WAV 输出 `S01_vocal.wav`（实测 `sr=48000, dur=1.50s, n=1`）。
- 多引擎扩展断言通过：`list_music_engines` 返回 5 档预设、`music_pair_unload` 隔离态无报错、`install_music_recipe` 未传 `confirm_install=true` 严格拦截返回 `PENDING_USER_CONFIRMATION`（`multi=true(presets=5,gate=PENDING_USER_CONFIRMATION)`）。
- `#92 separate_vocals(action="export_stems", stem_engine="bsroformer")` 在隔离态无报错优雅回退内置分离器（`err=false, fb=true`）。
- 工具分组与瘦身门禁：`editPack=103`, `split=61/39/12/7/23`, `withAliases=156`, `?compact=1` 体积缩减 `54.7%`（`185,642B → 84,181B`）。

### 3.2 CDP 点击级 UI E2E（`M20` 及回归不变量）

- `M20_v24_yue2_music_studio_abc_stems_and_settings` 全绿：`style=true presets=true abc=true tabs=true noOverflow=true inspector=true settingsCard=true`（已断言五档预设栏、切换 `music-preset-ace-flash` 默认 `loop_depth=3` 及隔离态徽章不闪现 `探测中`/`Checking`）。
- 关键回归不变量保持全绿：
  - `M10_edit_only_mode_isolated_process`：`stages=[stage-start,stage-edit,stage-deliver]`, `ctrl4Blocked=true`, `mcpTools=103`, `noTelaLog=true`。
  - `M14_ux_v2_polish_invariants`：全部 6 阶段 `tbAligned=true`（工具栏 `top=40, h=36` 严格对齐）。
  - `M13_u36_precision_monitor_guides_and_ab_frame_sync`：`abSync(stepDiff=0.0000s,scrubDiff=0.0000s,playDiff=0.0016s,pauseDiff=0.0007s)`（首轮偶发超时，重试一次即全绿通过）。
  - `UI.11_zero_console_errors_and_uncaught_exceptions`：`exceptions=0 consoleErrors=0`。

---

## 4. 宿主机真机 `YuE2 Studio` 冒烟联调结果

通过临时 scratch 驱动脚本设置环境变量 `DIRECTCUT_YUE2_DIR`（未写入仓库源码与文档，未修改用户安装目录），经 `MusicStudioManager` 与 `yue2AbcEngine` 完成真机联调：

| 联调项 | 实测结果 | 关键数据 |
| :--- | :--- | :--- |
| 状态探测与组件识别 | **PASS** | `configured=true, exeExists=true, online=true, bsroformerReady=true, htdemucsReady=true, apolloReady=true` |
| 本地 LoRA 适配器枚举 | **PASS** | 实时读取 **`39`** 款本地风格适配器（示例：`yue2-1980s-eurodisco`、`yue2-1980s-italo-disco`、`yue2-1980s-two-tone-ska`、`yue2-bulgarian-voices`、`yue2-canzone-italiana`） |
| 原生 ABC 引擎校验与移轨 | **PASS** | `bpm=96`, `nominal_duration_seconds=5`, `vocalMeasures=2`, `vocalNotes=7`, `insNotesAfter=7`, `vocalPreserved=true`, `cmpMatch=false`, `cmpDiffCount=2` |
| 真机 `BS-RoFormer` 双轨分离 + `ffprobe` | **PASS** | 首次 `1,663 ms` / 热态 `748 ms`；输出 `vocals` 与 `instrumental` 均为 **`pcm_s16le`, `48000 Hz`, `2 channels`, `16-bit`, `duration=2.000000s`, `384,078 bytes`** |
| 显存释放收尾 (`engine_pause`) | **PASS** | `wasOnline=true`, 返回 `{ "engine_paused": true }` |

### 4.1 宿主机 `YuE2 Studio v6.0.0` 只读 `listMusicEngines()` 配方状态探测

经只读接口向宿主机在线 `YuE2 Studio v6.0.0` 探测（`online=true`，已确认本机 `ace-music-native` 目录预置完整 `acemusic-flash-bf16` 权重 `9.81 GB`；未就绪档位严守 `5 GB` 大下载确认门禁，**未触发任何下载**）：

| 五档预设 (`engine_preset`) | 对应引擎 / 配方 | 本机状态 (`ready`) | 缺失权重体积 (`missingGb`) |
| :--- | :--- | :---: | ---: |
| `ace_compose_yue2_render` | `acemusic-cpp / acemusic-flash-bf16` | **`true`** | **`0 GB`（已就绪）** |
| `ace_flash` | `acemusic-cpp / acemusic-flash-bf16` | **`true`** | **`0 GB`（已就绪）** |
| `yue2` | `yue2-cpp / local` | **`true`** | **`0 GB`（已就绪）** |
| `minimax_music3` | `minimaxmusic-cpp / minimal` | `false` | **`6.54 GB`** |
| `acestep_1_5` | `acestep-cpp / minimal` | `false` | **`2.16 GB`** |

### 4.2 本机零下载真机 A/B 实测对比（`ace_flash` 单模型直出 vs `ace_compose_yue2_render` 组合流）

在同风格（明快独立流行中文短歌，`112 BPM`）、同歌词、同 `seed=20261221` 与同导出目标（`48000 Hz / 16-bit / stereo / -14.0 LUFS / -1.0 dBTP`）下完成真机端到端生成与 `ffprobe` / `ffmpeg`（`ebur128` + `astats`）量化对比：

| 客观声学与链路指标 | A 组：`ace_flash` 单模型直出 (`acemusic-flash-bf16`) | B 组：`ace_compose_yue2_render` 组合流 (`ACE 写谱 + YuE2 渲染`) |
| :--- | :--- | :--- |
| 全链路阶段 | `ace_flash_render` | `ace_compose → abc_verify → pair_unload → yue2_render → engine_pause` |
| 端到端耗时 | ~18s（首次 45s 为等待同名跳过覆盖） | **`31.13s`** |
| 编码规格与时长（目标 `25s`） | `pcm_s16le`, `48000 Hz`, `2ch`, `16-bit`, `19.36s` | `pcm_s16le`, `48000 Hz`, `2ch`, `16-bit`, `19.08s` |
| 综合响度 `I`（目标 `-14.0 LUFS`） | `-15.9 LUFS` | **`-14.1 LUFS`**（精准贴合播出标准） |
| True Peak | `-1.0 dBFS` | `-1.0 dBFS` |
| 底噪 `Noise floor dB` | `-69.48 dB` | **`-inf dB`**（彻底零底噪） |
| `10 kHz+` 高频嘶声 RMS / Peak | `-38.21 dB` / `-12.12 dB` | **`-41.13 dB` / `-14.53 dB`**（低约 **`2.9 dB`**） |
| 动态范围 (`Dynamic range`) | `94.61 dB` | **`95.28 dB`** |
| 原生双声部 ABC 乐谱产出 | 内部生成 D 大调双声部 ABC | 导出并复用 `390B` 原生 D 大调 ABC（`V: Vocal`/`V: Ins`、`% verse`/`% chorus`） |

---

## 5. 终验过程中发现并闭环的问题

1. **漏改默认工具数（已由 `native-ssot` 修复并复测全绿）**：
   - `apps/desktop/src/shared/mcpBridgeHelpers.ts:133` 的 `buildMcpAboutPayload` 默认参数残留 `toolCount = 141`，导致 `project.test.ts:1303` 失败（`143/144`）。更新为 `142` 后，`pnpm test:unit` 达到 `144/144` 全绿。
2. **E2E 测试样例契约对齐（已修复并复测全绿）**：
   - 原生双声部 ABC 规则强制和弦符号仅允许出现在 `Vocal` 声部（`Ins` 声部写和弦会正确触发 `AbcError`），已统一修正双轨 E2E 与真机冒烟样例。
   - `V240_MUSIC_STUDIO_YUE2` 修正 `style_spec` 单数字符串字段（`genre`/`instruments`）与 `slice_vocals_for_shots` 显式切片区间后，`118/118` 一次全过。
3. **真机 A/B 实测暴露并闭环 9 处 `YuE2 Studio v6.0.0` 真实协议契约缺陷（已全部补入 `musicStudioManager.ts` 与单测）**：
   - `song_export` 必填字段由 `output_dir` 改为 `folder`、`bit_depth` 改为字符串枚举（`"16"|"24"|"32f"`），并支持异步任务 `{ id }` 轮询落盘与同名跳过覆盖 `2.5s` 兜底返回；
   - `song_create` 完整 `abc` 场景移除非法 `harmony: false`，LoRA 改为 `adapters: [{ id, scales }]`，`acemusic-cpp` 显式传 `stream: false`；
   - `music_pair_unload` 自动回查 `music_pair_status` 补齐必填 `music_source`；
   - `score_fix` 仅在 `problem.fixable !== false` 且 `code` 为 `header_missing` 或 `stray_colons` 时携带 `code` 调用；
   - `ensureStudioRunning()` 自动识别 `studio_status.engine === null` 暂停态并执行 `engine_resume`（根治自动暂停后下次做歌失败）；
   - `song_create` 识别返回作业字段 `id`（非仅 `job_id`）并经 `song_job_get` 提取 `songs[0].id`，再从 `library_song_get` 的 `generation_settings.abc` 提取原生双声部 ABC 乐谱。

---

## 6. 归档文档与脱敏合规结论

- 新增设计文档：`docs/模块设计/22-DirectCut-v2.4.0-YuE2音乐工坊与原生ABC分轨集成架构设计.md`
- 新增计划文档：`docs/计划/19-DirectCut-v2.4.0-YuE2音乐工坊与全链路音频集成实施计划.md`
- 新增测试报告：`docs/测试/49-DirectCut-v2.4.0-YuE2音乐工坊全栈11大门禁与真机联调验收报告.md`
- 同步更新 `docs/模块设计/INDEX.md`、`docs/计划/INDEX.md`、`docs/测试/INDEX.md`；全部 6 份文件经本机盘符路径、用户名路径与禁用商业云名称正则扫描 **0 命中**（`rg` 退出码 `1`）。
