<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 20 · DirectCut v2.5.0：本地配音与声纹工坊实施计划

> **版本**：`DirectCut v2.5.0`  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)  
> **状态**：**全部已完成并通过 11/11 双轨门禁与真机实测**

---

## Step 0 · 锁定 `v2.4.0` 本地基线（已完成）
- [x] 核查工作区无 `.old`/权重/二进制误入，执行本地原子提交锁定 `DirectCut v2.4.0` 基线（commit `95050e4`，不推送远端）。

## Phase 1 · SSOT 升级（`142 → 143`）与 C++20 底座（已完成）
- [x] 全仓版本号升至 `2.5.0`（根/桌面 `package.json`、`native/CMakeLists.txt`、`schemas/mcp-tools.ssot.json`、下载器 UA、标题栏与测试脚本）。
- [x] 新增 `#143 manage_voice_studio`（10 actions）并增强 `#93 generate_speech`，生成物通过 `codegen --check --strict-cpp`（`sha256=59e2d614ae57`, `ssot_full_driven=true`）。
- [x] 扩展 C++20 `SeriesVoiceProfile`（`voice_description`, `median_f0_hz`, `sample_rate`, `emo_presets`），加固 `tela_runtime` 隔离态零探测与 `studio_mcp_byoa_drama` 缓存隔离/去暴力 `atempo`。
- [x] 新增无头 `#143` 桥接分支与 `V250_VOICE_STUDIO` 自测，串行编译 `directcut-cli`、`directcut_core.node`、`directstudio-cli` 并跑通 `selftest 341/341`、`studio:selftest 58/58`。

## Phase 2 · 核心引擎（Voice QC + 常驻 Worker）与单测（已完成）
- [x] 落地 `voiceStudioTypes.ts` 与纯 TS 零依赖 `voiceQcEngine.ts`（PCM16 WAV 解析、自相关 `F0` 防童声门禁、CPS/WPM/发声占比、8 维情感防抽泣限幅、`Kokoro` 自然语速护栏）。
- [x] 落地 `voiceStudioManager.ts`（双常驻 NDJSON Worker、空闲自动卸载、`unload()`、48kHz 黄金母带、立体声场景混响、串联与分镜批配）。
- [x] 接入 `gpuSerialMutex.ts`、`mcpDesktopBridge.ts`（含 `bind_bible_voice` 联动圣经与 `#93` 直通）、`index.ts`（懒实例化 + 退出自动卸载）。
- [x] 新增 `voiceStudio.test.ts` 并纳入 `test:unit`（`155/155 pass`）。

## Phase 3 · 桌面 UI 与双轨 E2E 扩充（已完成）
- [x] 资产阶段新增 `mode-voice`（`VoiceStudioView.tsx` + `.voice-*` 样式 + `i18nStudio.ts` 双语键，0 硬编码中文 / 0 功能 emoji）。
- [x] 设置 → Tela → 存储挂载 `TelaVoiceCard.tsx`；`SeriesBibleModal.tsx` 显示声纹引擎/`F0`/采样率徽章。
- [x] 扩充 `mcp-e2e-selftest.mjs`（`V250_VOICE_STUDIO` + `143/143` 覆盖）与 `ui-e2e-selftest.mjs`（`M21_v25_voice_studio_qc_and_settings`）。

## Phase 4 · 真机实测、11 大门禁终验与文档归档（已完成）
- [x] 宿主机真机全链路实测（`VoxCPM2` 48kHz 黄金母带 + `IndexTTS 2.5` 常驻复用提速 `6.76×` + 情感防抽泣 + 多音字 + 混响 + 卸载显存），修复 `silenceremove` 句中截断 Bug。
- [x] 全部 11 道强制双轨质量门禁全绿（详见 [50 号验收报告](../测试/50-DirectCut-v2.5.0-本地配音与声纹工坊全栈11大门禁与真机实测验收报告.md)）。
- [x] 归档设计/计划/验收三份文档并同步索引，脱敏扫描 `0` 命中。
