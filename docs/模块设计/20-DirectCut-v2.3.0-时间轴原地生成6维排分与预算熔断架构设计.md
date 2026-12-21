<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 20 · DirectCut v2.3.0 时间轴原地生成、6 维排分与预算熔断架构设计

> **状态**：已完成验收 · **版本**：`DirectCut v2.3.0`（SSOT `140` 统一 MCP 工具：`edit=61, studio=37, media=12, export=7, system=23`，`editPack=103`，`aliases=14`，`totalWithAliases=154`）

## 1. 设计目标与三大模块

围绕“剪辑与制片合一、本地生成可预期、远端花费可熔断”的目标，在 `v2.2.0` 多 Agent 剧组指挥舱的基础上新增片场智能闭环三件套：

1. **模块 1 · 时间轴原地生成（`#140 timeline_generative_edit`）**
   - 直接在剪辑阶段对相邻镜头缺口执行 `bridge_gap`（自动提取左尾帧 + 右首帧构造 `FL2VA` 首尾帧桥接镜头，时长钳制 `2.0..15.0s`），对单片段执行 `extend_clip`（提取尾帧构造 `I2VA` 续写镜头），对时间区间执行 `dub_or_retake`（`dub_lipsync | retake_visual | retake_both` 补录/局部重拍）。
   - 支持 `dry_run` / `plan_only` 无 GPU 预演计划，支持 `apply_take` 在单个可撤销 `active.mutate(...)` 事务内导入媒体、插入/延长/切分替换目标视频轨片段、打上 `studio_shot_id` / `studio_take_id` 血缘并按需波纹顺延后续片段，并通过 `list_ops` 列出所有 `timelineGenOp` 记录与候选 Take。
   - 继承原片段关联镜头的 `refs`、`lora_path`、`lora_strength`、`video_aspect_ratio`、`video_resolution`、`scene_tag`、`video_engine` 等血缘配置。

2. **模块 2 · 静默镜头清洗、提示词自动修复与 6 维 Take 排分器（`take_ranker` / `lint_h3_prompt` / `manage_takes`）**
   - `shot_has_spoken_dialogue` 识别无台词镜头并自动剥离音频参考轨（`--audio`），避免静默画面被错误配音或干扰。
   - `lint_h3_prompt` 扩展 `duration_sec` / `dialogue` / `has_identity_lora` / `apply_fix` / `audit_project`，实现 CFG=1.0 否定词、台词节奏超载（给出 `17k+5` 推荐帧数）和 LoRA 人脸过描写的自动修复与 `@mention` 未绑定巡检。
   - `take_ranker`（`RankWeights`、`CleanStretch`、`TakeScoreBreakdown`）对多个候选 Take 执行 6 维加权打分与自适应权重更新，结果写入 `extra_fields`（`rankScore`、`cleanStretch`、`reviewHistory`），并在 `studio_types.cpp` 读回持久化；`studio_shots_to_timeline` 新增 `use_clean_stretch` 参数优先截取干净区间入轨。

3. **模块 3 · Spend Desk 预算熔断、本地 ETA 预测与白话报错解释器**
   - `SpendDeskManager`（配置文件 `DIRECTCUT_SPENDING_CONFIG_PATH` 或 `%APPDATA%/DirectCut/engines/spending.json`）提供 `get_budget` / `set_budget` / `estimate_cost` / `approve_spend` / `reject_spend`，在付费远端调用前执行 `checkAndReserve`，超额或需确认时返回 `SPEND_CONFIRMATION_REQUIRED` + `approvalId` 并驱动 `AgentCrew` 对应工位进入 `needs_you` 状态；本地/免费/`dry_run`/`plan_only` 自动豁免。
   - `RenderEtaPredictor`（配置文件 `DIRECTCUT_RENDER_TIMING_PATH` 或 `%APPDATA%/DirectCut/engines/render-timing.json`）维护最多 200 条 FIFO 样本，按 `exact_median` → `work_scaled` → `reference_fallback` 三级回退输出本地渲染预估耗时。
   - `explainRenderFailure`（纯 TS 模块）将 8 类常见故障与未知异常翻译为面向创作者的标题、白话原因、修复按钮及原始详情，通过 `FailureExplainCard` 在弹窗与剧组抽屉中统一呈现。

## 2. 并发锁、持久化与向后兼容

- **GPU 串行锁豁免**：`gpuSerialMutex.ts` 将 `timeline_generative_edit` 纳入重型 GPU 工具集合，但豁免 `dry_run`、`plan_only`、`list_ops`、`apply_take` 等无推理操作。
- **双端统一 fallback**：桌面端由 Electron 主进程单例（`SpendDeskManager` / `RenderEtaPredictor` / `explainRenderFailure`）拦截处理；无头 CLI 通过 C++ 原生读写相同 JSON 文件路径提供等价能力。
- **工程格式兼容**：`.dcut` v2 / `.room` / `.dstudio` 保持双向无损，`extra_fields` 中的 `rankScore`、`cleanStretch`、`reviewHistory`、`timelineGenOp` 完整读写回。
