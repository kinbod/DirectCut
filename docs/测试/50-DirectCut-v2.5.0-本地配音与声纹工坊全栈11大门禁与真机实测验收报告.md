<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 50 · DirectCut v2.5.0 本地配音与声纹工坊全栈 11 大门禁与真机实测验收报告

> **结论**：**ALL 11 GATES PASS（11/11 全绿、真机 `VoxCPM2` + `IndexTTS 2.5` 常驻 Worker 实测全绿、零本机路径泄漏、零禁用云服务名、零控制台报错）**  
> **版本**：`DirectCut v2.5.0` · **统一 SSOT MCP 工具**：`143`（`edit=61, studio=40, media=12, export=7, system=23`, `aliases=14`, `withAliases=157`, `editOnly=103`）  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)

---

## 1. 验收范围

- **SSOT 与 C++20 底座**：版本号统一升至 `2.5.0`，新增 `#143 manage_voice_studio`（10 actions）与增强 `#93 generate_speech`；`SeriesVoiceProfile` 向后兼容扩增 `voice_description` / `median_f0_hz` / `sample_rate` / `emo_presets`；`tela_runtime` 支持 `DIRECTCUT_VOICE_CONFIG_PATH=none` 隔离零探测；`directcut-cli`、`directcut_core.node`、`directstudio-cli` 三目标全量编译通过。
- **核心引擎与单测**：纯 TS `voiceQcEngine.ts`（PCM16 WAV 解析、自相关 `F0` 防童声门禁、中英自然语速/发声占比、8 维情感防抽泣限幅、`Kokoro` 语速护栏）、`voiceStudioManager.ts`（双常驻 NDJSON Python Worker、空闲自动卸载、`unload()`、48kHz 黄金母带、立体声场景混响、批配）与 `voiceStudio.test.ts`。
- **桌面 UI 与双轨 E2E**：资产阶段 `mode-voice`（`VoiceStudioView`）、设置 → 存储 `TelaVoiceCard`、角色圣经 `F0`/采样率徽章、四主题与 `1280×800` 零溢出、`mcp-e2e` `143/143` 与 `ui-e2e` `M21`。
- **宿主机真机实测**：直连本机预置 `VoxCPM2` 与 `IndexTTS 2.5` 环境完成全链路生成、复用提速、混响与显存卸载实测。

---

## 2. 强制双轨质量门禁实测结果（11/11 PASS）

| # | 门禁命令 | 实测结果 | 关键指标 |
| ---: | :--- | :--- | :--- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `total=143 v2.5.0 sha256=59e2d614ae57`, `max_tool_json=6110B`, `mcp_schemas.cpp=143/143`, `ssot_full_driven=true` |
| 2 | `node scripts/check-studio-i18n.mjs` | **PASS** | 扫描 `51` 文件，`hardcoded Chinese: 0`, `functional emojis: 0` |
| 3 | `node scripts/check-testid-conflicts.mjs` | **PASS** | 扫描 `152` 文件，`858` 个唯一静态 `data-testid`，`conflicts: 0` |
| 4 | `pnpm selftest`（`directcut-cli --selftest`） | **PASS** | **`341 passed, 0 failed`** (`SELFTEST OK`)，含 `V250_VOICE_STUDIO` (`vs=1`) |
| 5 | `pnpm studio:selftest`（`directstudio-cli --selftest`） | **PASS** | **`58/58 passed, 0 failed`** (`STUDIO SELFTEST OK`) |
| 6 | `pnpm test:unit` | **PASS** | **`155/155 pass, 0 fail`**（`suites 47`，含 `voiceStudio.test.ts`） |
| 7 | `pnpm typecheck && pnpm build` | **PASS** | `tsconfig.node.json` & `tsconfig.web.json` `0` 错误；前端构建 `1.61s` |
| 8 | `pnpm mcp:check` | **PASS** | **`143 tools, 5 groups, 9 resources, 14 aliases`** |
| 9 | `node scripts/mcp-e2e-selftest.mjs` | **PASS** | **`119 passed, 0 failed`（`34.83s`）**，**`called=143/143 missing=none`** |
| 10 | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS** | **`DRY-RUN OK (v2.5.0)`**，`scanned=287 staged files, forbidden=0` |
| 11 | `node scripts/ui-e2e-selftest.mjs` | **PASS** | **`44 passed, 0 failed`（`168.29s`）**，`exceptions=0 consoleErrors=0`，`M21` 全绿 |

---

## 3. 双轨 E2E 新增用例明细

- **HTTP MCP E2E（`V250_VOICE_STUDIO.status_qc_reverb_and_unload`）**：
  - `iso=true`, `f0Pass=220.7(pass)`, `f0Child=400(fail)`, `rev=true(sr=48000,ch=2)`, `ul=true`。
  - 分组与瘦身门禁：`editPack=103`, `split=61/40/12/7/23`, `withAliases=157`, `?compact=1` 体积缩减 **`54.4%`**（`191,596B → 87,345B`）。
- **CDP 点击级 UI E2E（`M21_v25_voice_studio_qc_and_settings`）**：
  - `view=true controls=true tabs=true noOverflow=true settingsCard=true`（已验证 4 档模式、双文本框、8 维情绪滑块、隔离态徽章不闪现 `探测中`/`Checking`、三 Tab 切换、`1280×800` 零溢出及设置 → 存储 `tela-voice-bridge-card`）。
  - 关键回归不变量：`M10` `mcpTools=103 noTelaLog=true`；`M14` 全部 6 阶段 `tbAligned=true`；`M09` 四主题对比度 `invisible=0`；`UI.11` `exceptions=0 consoleErrors=0`。

---

## 4. 宿主机真机全链路实测结果（`VoxCPM2` 48kHz + `IndexTTS 2.5` 常驻 Worker）

通过临时 scratch 脚本注入环境变量（未写入仓库源码与文档，未污染系统盘缓存）：

| 实测环节 | 模式 / 复用 | 耗时 | 采样率 | 时长 | 有效语速 | 发声占比 | 中位 `F0` | Voice QC |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| 1. `VoxCPM2` 捏成年女声黄金母带 | 首次加载 | `27.40s` | `48000 Hz` | **`8.019s`** | `3.37 字/秒` | **`68.2%`** | **`196.5 Hz`** | **`PASS`** |
| 2. `IndexTTS 2.5` 第 1 句（平稳继承） | 冷载 Worker | `22.72s` | `48000 Hz` | **`5.062s`** | **`4.15 字/秒`** | **`65.2%`** | **`195.0 Hz`** | **`PASS`** |
| 3. `IndexTTS 2.5` 第 2 句（情绪+多音字+混响） | **常驻复用** | **`3.36s`（提速 `6.76×`）** | `48000 Hz` | **`5.271s`** | **`3.98 字/秒`** | **`68.8%`** | `292.5 Hz` | `WARN`（喜悦抬高音调） |
| 4. 显存卸载 (`unload`) | `voxcpm2` / `indextts` | — | — | — | — | — | — | **`PASS`** |

> 第 2 句传入 `[0.45, 0, 0.25, 0, 0, 0, 0.15, 0.1]` 时，防抽泣护栏实测自动触发：`sad capped to 0.12; sum scaled from 0.82 to 0.80`；多音字 `<重|ZHONG4>宝` 与 `room_045s` 立体声混响均正常生效。

---

## 5. 实测过程中发现并闭环的问题

1. **黄金母带 FFmpeg `silenceremove` 句中误截断 Bug（真机发现并根治）**：
   - 旧滤镜 `silenceremove=...:stop_periods=1:-42dB` 会在句中第一个轻微呼吸停顿处把后半句音频截断（实测 `6.72s` 被截成 `1.03s`）；
   - 改为正向裁首静音 + `areverse` 反向裁尾静音，完整保留句中自然呼吸，复测黄金母带恢复为 **`8.019s` (`PASS`)**。
2. **协议与常量对齐修复**：
   - `mcpBridgeHelpers.ts` 默认 `toolCount` 更新至 `143`；
   - `main.cpp`、`check-mcp.mjs`、`mcp-e2e-selftest.mjs`、`project.test.ts` 中旧 `142`/`39`/`156` 常量同步至 `143`/`40`/`157`；
   - `VoiceStudioView.tsx` 对齐 `StudioShot` 实际字段名 `title` / `dialogue`；
   - `voiceStudio.test.ts` 动态导入去掉 `.ts` 后缀以通过 `tsconfig.node.json` 严格类型检查。

---

## 6. 归档文档与脱敏合规结论

- 新增设计文档：`docs/模块设计/23-DirectCut-v2.5.0-本地配音与声纹工坊架构设计.md`
- 新增计划文档：`docs/计划/20-DirectCut-v2.5.0-本地配音与声纹工坊实施计划.md`
- 新增测试报告：`docs/测试/50-DirectCut-v2.5.0-本地配音与声纹工坊全栈11大门禁与真机实测验收报告.md`
- 同步更新 `docs/模块设计/INDEX.md`、`docs/计划/INDEX.md`、`docs/测试/INDEX.md`；全部 6 份文件经本机盘符路径、用户名与禁用商业云名称正则扫描 **0 命中**（`rg` 退出码 `1`）。
