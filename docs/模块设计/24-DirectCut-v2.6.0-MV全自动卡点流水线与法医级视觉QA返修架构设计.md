# DirectCut v2.6.0 — MV 全自动卡点流水线与法医级 5 维视觉 QA 自动返修架构设计

- **版本**：`DirectCut v2.6.0`
- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)
- **状态**：已完成实现与全栈验收（11/11 双轨门禁全绿 + 原创 MV《海盐晨光 / Sea-Salt Morning》真机全链路实测）

## 1. 背景与设计目标

在 `DirectCut v2.5.0` 打通本地配音与声纹工坊后，`DirectCut v2.6.0` 聚焦两条工业化闭环：
1. **方向 B · MV 全自动卡点流水线（`#144 build_mv_pipeline`）**：从原创曲目的双声部 ABC 乐谱/BPM/歌词直接生成强拍对齐的多镜分镜表，串联 `BS-RoFormer` 零鼓点纯净干声分离与 48kHz 对口型切片，并一键按强拍铺入 `V1` 视频轨 + `A1` 母带轨 + 电影感/卡拉 OK 歌词字幕。
2. **方向 C · 法医级 5 维视觉 QA 与有界自动返修闭环（`#145 forensic_qa_repair`）**：在 C++20 原生 `verify_export_qa` 单通解码管线中零额外解码开销累加 5 维法医视觉/音画指标，再由主进程 `ForensicRepairManager` 融合 `voiceQcEngine` 语速/呼吸检测与 `ReviewMemory` 防死循环熔断机制，自动执行色彩拉齐、高光柔化、响度母带与复杂瑕疵升级导演批注。

## 2. SSOT 契约与分组策略

| 指标 | `v2.5.0` | `v2.6.0` | 变化说明 |
| :--- | :---: | :---: | :--- |
| 主工具总数 | `143` | **`145`** | 新增 `#144 build_mv_pipeline`、`#145 forensic_qa_repair` |
| `studio` 分组 | `40` | **`42`** | 仅剪辑模式 `DIRECTCUT_EDIT_ONLY=1` 仍严格保持 **`103`** |
| 含 14 个兼容别名 | `157` | **`159`** | 保持 100% 向后兼容 |
| 增强现有工具 | `#93` | **`#75 verify_export_qa`** | 返回 `forensics` 5 维扩展对象与对应 `repair_patches` |
| SSOT 哈希 | `59e2d614ae57` | **`2d67829a41ee`** | `ssot_full_driven=true` |

## 3. 核心模块架构

### 3.1 C++20 原生 5 维法医视觉扫描（`native/media/src/export_qa.cpp`）

在既有单通 `160×90` RGBA 解码循环中直接计算 `ForensicVisualMetrics`（定义于 `native/media/include/directcut/media_engine.hpp`）：
1. **肤色高光与油光（`skin_optics`）**：基于标准 YCbCr 肤色判定掩码统计肤色覆盖率 `skin_coverage_pct`、肤色过曝占比 `skin_clip_pct`（`Y >= 242`）及肤色亮度分位油光差 `oil_gap = (skin_P95 - skin_P50) / 255.0`（仅当 `skin_coverage_pct >= 1.5%` 触发 `SKIN_CLIP_HIGH`/`OIL_GLARE_HIGH`，避免非人像纯色画面误报）。
2. **冻帧率与最长冻帧（`freeze_motion`）**：统计连续 `MAD < 1.0` 的采样帧占比 `freeze_ratio_pct` 及最长连续冻帧时长 `max_freeze_sec`。
3. **跨镜跳色与亮度跳变（`cut_color_drift`）**：在 `cut_times` 交叉点或强硬切（`MAD >= 24.0`）处计算前后帧均值欧氏 RGB 色差 `rgb_drift`（0–441）与 `luma_jump`（0–255），输出 `cut_drifts[]`、`cut_color_drift_max`、`cut_luma_jump_max`。
4. **光学动态范围与饱和度（`dynamic_range_sat`）**：基于全片 256-bin 亮度直方图统计归一化黑脚 `luma_p5`、高光 `luma_p95` 与平均 HSV 饱和度 `sat_mean`。
5. **唇动与音频包络相关（`lip_audio_sync`）**：采样画面中下部人像嘴部 ROI（`x ∈ [0.35W, 0.65W], y ∈ [0.55H, 0.82H]`）帧间运动度，与 48kHz 音频同窗 `±50ms` RMS 计算皮尔逊相关系数 `lip_motion_audio_corr`（样本 `>= 6` 且方差非零时标记 `lip_sync_measured = true`）。

无头桥 `native/mcp/src/mcp_tools_studio_bridge.cpp` 同步支持 `#144 build_mv_pipeline`（`status`、`plan_storyboard`、`run_full_mv(dry_run)`）与 `#145 forensic_qa_repair`（`status`、`audit_media` 直接调用原生 `verify_export_qa_file`、`auto_repair_loop` 计划输出）。

### 3.2 TS 编排引擎与单卡 GPU 串行锁

- **`apps/desktop/src/shared/mvPipelineTypes.ts` + `mvBeatPlanner.ts`**：纯 TS 零外部依赖节拍规划器。优先解析 ABC 乐谱（兼容双声部完整解析与仅 `Q:/M:/T:` 头部降级解析），按 `bpm` / `meter` / `[Section]` 歌词标签生成强拍网格 `beats[]`、`downbeats[]`、副歌密切（1 小节）主歌舒展（2 小节）的 `shots[]` 与带 `±0.08s` 安全余量的 `vocalSlices[]`；同时提供 `parseEnhancedLrcToCaptionCues()` 解析 `<mm:ss.xx>` 逐词增强 LRC。
- **`apps/desktop/src/main/mvPipelineManager.ts`**：编排 `planStoryboard`、`sliceVocals`（调用 `MusicStudioManager.separateStemsLocal` + `sliceVocalsForShots`）、`assembleBeatCut`（批量 `import_media` → `add_clip` 强拍铺 `V1` 静音原声 → 完整母带铺 `A1` → 可选 `set_transition` → `set_captions`）与 `runFullMv`（支持 `dry_run`）。
- **`apps/desktop/src/shared/forensicQaTypes.ts` + `apps/desktop/src/main/forensicRepairManager.ts`**：融合 C++ 5 维视觉法医指标、响度/真峰值与可选 `voiceQcEngine.analyzeVoiceQcFromBuffer` 输出加权总分（肤色 `22%` / 冻帧 `20%` / 跳色 `20%` / 光学 `16%` / 同步与母带 `22%`）与精确 `ForensicPrescription[]`。`autoRepairLoop` 默认 `target_score = 95`、`max_rounds = 3`，支持 `dry_run` 预演、同一处方签名失败 2 次触发 `ReviewMemory` 熔断及非自动可修项升级写入导演批注。
- **`apps/desktop/src/main/gpuSerialMutex.ts`**：纳管 `build_mv_pipeline` 与 `forensic_qa_repair`，并豁免纯 CPU/只读/`dry_run` 动作（`status`/`plan_storyboard`/`assemble_beat_cut`/`audit_media`/`audit_project_shots` 及 `dry_run: true`）。

### 3.3 桌面端极简 UI

- **`MusicStudioView.tsx`**：右侧扩展第 4 标签页 `MV 卡点`（`music-tab-mv` / `music-pane-mv`），支持一键「规划节拍分镜 / 干声切片 / 一键卡点上轨」，并可视化每镜 `shotId`、`section`、起止时间、景别与对口型徽章。
- **`ForensicQaPanel.tsx`**：轻量独立组件（`forensic-qa-panel`），挂载于 Deliver 阶段 `ExportShareView.tsx` 的 `share` 视图中，支持优先通过 `window.directCut.callMcpTool`（回退 `window.directStudio.callTool`）执行法医体检、预演返修与自动返修闭环，实时渲染 5 维评分网格与处方清单。
- **国际化与测试标识**：所有新增文案统一写入 `apps/desktop/src/renderer/src/i18nStudio.ts`（中/英双表完整），0 硬编码中文、0 功能 emoji、0 `data-testid` 冲突。

## 4. 合规与零捆绑保证

- 不新增任何第三方二进制或大模型权重，严禁硬编码本机盘符绝对路径；
- `DIRECTCUT_EDIT_ONLY=1` 仅剪辑模式下 `MvPipelineManager` 与 `ForensicRepairManager` 零实例化、零 Tela 探测。
