# 26 · DirectCut v2.0.0 P0 + P1 代码复用重构总结

- **日期**：2026-12-19
- **分支**：`merge/directstudio-v2`
- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)
- **规模统计**：既有 18 文件 `+178 / -1,173`，新增 5 个共享单源模块 `+684`，**净减 311 行代码**，零行为回退。

## 1. 六项核心复用收敛

| 优先级 | 复用项 | 新增/复用唯一真源 | 收敛调用方 |
| :--- | :--- | :--- | :--- |
| P0 #1 | TS 主进程 / Preload 共享类型单源化 | `apps/desktop/src/shared/desktopContracts.ts`（252 行，零运行时开销） | `mcpServer.ts`、`caseLibrary.ts`、`magicOrchestrator.ts`、`modelManager.ts`、`preload/index.d.ts`（统一重导出保兼容） |
| P0 #2 | TS 主进程工具函数收敛 | `magicLoopHelpers.ts`（`extractMcpToolPayload`）与 `telaDownloadEngine.ts`（1 MB 流式 `computeFileSha256`） | `magicOrchestrator.ts`、`nativeBridge.ts`、`main/index.ts`、`modelManager.ts` |
| P0 #3 | C++ Base64 与回环 HTTP 单源化 | `native/core/include/directcut/base64.hpp`（70 行）、`loopback_http.hpp`（117 行，复用 `str_util.hpp`） | `media_intelligence.cpp`、`kitty_preview.cpp`、`tela_runtime.cpp`、`mcp_transport.cpp`、`studio_mcp_transport.cpp` |
| P1 #4 | FFmpeg 音频解码与重采样复用 | `audio_mastering.hpp` 既有 `decode_audio_file_48k_stereo` | `media_probe.cpp`（净删约 90 行重复解码与 `SwrContext` 初始化） |
| P1 #5 | 时间区间拆分裁切复用 | `native/ai/src/clip_cut_util.hpp`（79 行） | `silence_cutter.cpp`、`script_transcript_edit.cpp` |
| P1 #6 | 前端快捷键录制与分组列表复用 | `apps/desktop/src/renderer/src/components/ShortcutEditorPanel.tsx`（166 行） | `SettingsModal.tsx`、`ShortcutsModal.tsx` |

附带修复：`StudioPrecisionPlayer.tsx` 帧号计算容差从 `1e-4` 调至 `1e-2`（0.01 帧 ≈ 0.4 ms），根治 `<video>.currentTime` 微小向下量化导致偶发显示少 1 帧（`M13` `F3` 误落 `F2`）。

## 2. 双轨全栈验证结果

| 门禁 | 实测结果 |
| :--- | :--- |
| `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS**（`135/135` 同步） |
| `node scripts/check-studio-i18n.mjs` | **PASS**（33 文件，0 硬编码中文，0 功能 emoji） |
| `node scripts/check-testid-conflicts.mjs` | **PASS**（116 文件，628 unique，0 冲突） |
| `pnpm test:unit` | **PASS**（**100/100**） |
| `pnpm typecheck && pnpm build` | **PASS**（0 error，`SettingsModal` chunk `114.81 → 113.22 kB`） |
| `pnpm build:native` + `pnpm build:addon` + `pnpm studio:build:native` | **PASS**（串行编译零报错） |
| `pnpm selftest` / `pnpm studio:selftest` | **PASS**（**329/329** / **49/49**） |
| `pnpm mcp:check` | **PASS**（135 tools / 5 groups / 9 resources / 14 aliases） |
| `pnpm test:mcp:full` | **PASS**（**111/111**，`45.67s`，`called=135/135 missing=none`） |
| `pnpm test:ui` | **PASS**（**37/37**，`116.94s`，`M13 F1->F4->F3` 与 `M14` 全绿，`exceptions=0 consoleErrors=0`） |

## 3. 后续可选 P2 拆解方向

- 拆分超大单文件（`theme.css` 9,117 行、`App.tsx` 6,221 行、`InspectorEffects.tsx` 3,872 行、`TimelineCanvas.tsx` 3,394 行）；
- 将 `modelManager.ts` 下载管线进一步迁入 `telaDownloadEngine.ts`（统一重试、断点续传与限速）。
