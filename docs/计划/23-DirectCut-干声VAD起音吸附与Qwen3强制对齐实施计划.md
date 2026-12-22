# DirectCut 干声 VAD 能量起音吸附与 Qwen3-ForcedAligner 接入实施计划

- **文档分类**：计划（`docs/计划/`）
- **关联架构设计**：[27-DirectCut-干声VAD起音吸附与Qwen3强制对齐管线设计.md](../模块设计/27-DirectCut-干声VAD起音吸附与Qwen3强制对齐管线设计.md)
- **状态**：Phase 1–4 已全部完成并验收收口（详见 [测试 53](../测试/53-DirectCut-干声VAD起音吸附与Qwen3强制对齐全栈与真机实测验收报告.md)）

---

## 阶段分解（Phase 1 → Phase 4）

### Phase 1：纯 TS 干声 VAD 起音吸附引擎与 WAV/FFmpeg 能量提取
- 新增 `apps/desktop/src/shared/vocalVadAlign.ts`：实现 10ms RMS 包络解析、自适应门限活跃人声岛检测、跨间奏静音吞并拦截吸附、滞后句首回拉、同时间戳消重与 `VadAlignReport` 量化报告。
- 新增 `apps/desktop/src/main/vocalVadAudio.ts`：实现零依赖 PCM WAV 解码 + 非 WAV FFmpeg `pipe:1` 单通解码，输出 10ms RMS dBFS 数组。
- 编写 `apps/desktop/src/main/__tests__/vocalVadAlign.test.ts`，以真实《栀子风来时》漂移样本形态做确定性回归。

### Phase 2：`Qwen3-ForcedAligner 0.6B` 零捆绑直驱客户端与安全下载
- 新增 `apps/desktop/src/main/qwenAlignerClient.ts`：
  - 零硬编码探测 `audiocpp_server.exe` 与 `qwen3-forced-aligner-0.6b-q8_0.gguf`（严格遵守 `DIRECTCUT_YUE2_CONFIG_PATH=none` / `DIRECTCUT_TELA_CONFIG_PATH=none` 零探测）；
  - 实现短生命周期 `audiocpp_server` 拉起、`/health` 探活、`/v1/audio/alignments` multipart 强制对齐、原歌词分行重建增强 LRC 与用后立即卸载释放显存；
  - 复用 `TelaDownloadEngine` 提供带 `confirm_install` 许可门禁 + SHA-256 校验的断点续传下载。
- 编写 `apps/desktop/src/main/__tests__/qwenAlignerClient.test.ts`（含本地 Mock HTTP 服务全流程与零探测验证）。

### Phase 3：正式管线贯通（SSOT / Bridge / MV 流水线 / 桌面 UI）
- 更新 `apps/desktop/src/shared/musicStudioTypes.ts` 与 `schemas/mcp-tools.ssot.json`（`#142 manage_music_studio` 新增 `refine_lrc_vad` 与对齐参数，SSOT 保持 `146/146`），运行 `node scripts/codegen-mcp-schema.mjs` 同步 C++/TS 编目，同步更新 `native/mcp/src/mcp_tools_studio_bridge.cpp` 白名单。
- 升级 `apps/desktop/src/main/musicStudioManager.ts`：`alignKaraoke()` 支持三档引擎路由（`auto` 优先 `Qwen3-ForcedAligner`，回退 `CrisperWhisper`）+ 默认串联干声 VAD 起音吸附；`listMusicEngines()` / `installMusicRecipe()` 纳入 `qwen3-align-06b-q8`。
- 升级 `apps/desktop/src/main/mcpDesktopBridge.ts`：`align_karaoke_to_captions` 改为直接写入含 `<mm:ss.xx>` 逐字标签的 `set_captions`（激活 `karaoke_pulse` 逐字扫光与间奏退场）；新增 `refine_lrc_vad` 分发（纯 CPU，豁免 `gpuSerialMutex`）。
- 升级 `apps/desktop/src/main/mvPipelineManager.ts`：`assembleBeatCut()` 在有干声/音频时自动跑干声 VAD 吸附精修。
- 升级 `apps/desktop/src/renderer/src/studio/components/MusicStudioView.tsx` 与 `i18nStudio.ts`：Karaoke 页签新增引擎选择、Qwen3 模型就绪状态/一键按需安装（确认门禁）、VAD 起音吸附开关与量化诊断徽章。

### Phase 4：全栈双轨门禁与真机实测收口
- 串行编译 `directcut-cli.exe` 与 `directcut_core.node`（若锁定采用 NTFS 热改名，不强杀用户窗口）。
- 跑通全套静态与双轨门禁：`codegen-mcp-schema --check --strict-cpp`、`check-studio-i18n`、`check-testid-conflicts`、`pnpm --dir apps/desktop test:unit && typecheck && build`、`pnpm mcp:check`、`pnpm test:mcp`、`pnpm test:ui`、`pnpm release:dry-run`（`forbidden=0`）。
- 真机实测：对《栀子风来时》真实干声 + 原始漂移 `gardenia_e.lrc` 跑通全自动 `refine_lrc_vad`（若用户批准下载 `1.06 GB` 权重，同步实测 `Qwen3-ForcedAligner 0.6B` 真机对齐对比并归档验收报告）。
