<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 34 · DirectCut v2.3.0 片场智能闭环三件套升级总结

> **版本**：`DirectCut v2.3.0` · **定位**：在 `v2.2.0` 多 Agent 剧组指挥舱基础上，补齐“时间轴原地生成 + 6 维智能排分/静默清洗/自动修复 + Spend Desk 预算熔断/本地 ETA/白话报错解释”三大片场闭环能力 · **作者**：方知微 (Fang Zhiwei) (@superfang119)

## 1. 核心交付一览

1. **时间轴原地生成式编辑（`#140 timeline_generative_edit`）**
   - 打通剪辑与制片的最后一米：支持 `bridge_gap`（`FL2VA` 首尾帧桥接空隙）、`extend_clip`（`I2VA` 尾帧续写延长）、`dub_or_retake`（配音对嘴/局部重拍）、`apply_take`（单 Undo 事务入轨与可选波纹顺延）与 `list_ops`（操作台账）。
   - 自动继承上游分镜的 `refs`、`lora_path`、`lora_strength`、`scene_tag` 与画幅/分辨率血缘；`gpuSerialMutex.ts` 自动豁免 `dry_run`、`plan_only`、`list_ops` 与 `apply_take`。
   - 桌面端新增 `TimelineGenerativeModal` 弹窗与视频片段/黑场缺口右键入口，实时展示本地 ETA 徽标与血缘信息。
2. **静默镜头清洗、提示词自动修复与 6 维 Take 排分器**
   - `shot_has_spoken_dialogue` 自动识别无对白静默镜头并剥离冗余音频参考轨；`#122 lint_h3_prompt` 升级为可自动修复 CFG=1.0 禁用词、身份 LoRA 人脸过描写与对白节奏超载（给出 `17k+5` 推荐帧数，支持 `apply_fix: true` 直接写回镜头）。
   - `take_ranker` 实现 6 维候选 Take 打分、`cleanStretch` 干净区间推荐（供 `#134 studio_shots_to_timeline(use_clean_stretch)` 使用）、`record_pick` 自适应权重迭代及 `review_memory` 重复缺陷策略升级（如 `revise_prompt` → `use_clean_stretch`），并经 `extra_fields` 无损跨重开持久化。
3. **Spend Desk 预算熔断、本地 ETA 预测与白话报错解释器**
   - `#136 manage_providers` 新增 `get_budget`、`set_budget`、`estimate_cost`、`approve_spend`、`reject_spend`，在付费远端调用前执行 `checkAndReserve` 熔断并联动 `AgentCrew` 置 `needs_you` 状态（本地/免费/`dry_run`/`plan_only` 豁免）。
   - `#135 manage_engine` 新增 `estimate_eta`、`record_render_sample`（最多 200 条样本，`exact_median → work_scaled → reference_fallback` 三级估计）与 `explain_failure`（8 类故障白话解释与修复动作，`FailureExplainCard` 统一渲染）。
   - 桌面端与无头 CLI 读写同一份 JSON 配置文件，确保智能体在任意运行模式下语义一致。

## 2. 质量基线跃迁（`v2.2.0` → `v2.3.0`）

| 指标 | `v2.2.0` | `v2.3.0` | 变化 |
| :--- | :---: | :---: | :--- |
| SSOT MCP 主工具数 | `139` | **`140`** | `+1`（`studio: 36 → 37`） |
| 含 14 兼容别名总数 | `153` | **`154`** | `+1` |
| 仅剪辑模式工具集 (`editPack`) | `103` | **`103`** | 保持零新增开销 |
| `directcut-cli --selftest` | `336/336` | **`337/337`** | `+1`（`V230_SMART_SET`） |
| `directstudio-cli --selftest` | `55/55` | **`56/56`** | `+1`（`v230.quiet_shots...`） |
| 前端单元测试 (`pnpm test:unit`) | `107/107` | **`113/113`** | `+6`（`spendEtaFailure.test.ts`） |
| HTTP MCP E2E (`pnpm test:mcp`) | `113/113` | **`114/114`** | `called=140/140 missing=none` |
| CDP UI E2E (`pnpm test:ui`) | `40/40` | **`41/41`** | `+1`（`M18`，`0` 异常/错误） |
| `?compact=1` Schema 瘦身 | `54.0%` | **`54.2%`** | `173,681 B → 79,531 B` |

## 3. 关联文档

- 架构设计：[20-DirectCut-v2.3.0-时间轴原地生成6维排分与预算熔断架构设计.md](../模块设计/20-DirectCut-v2.3.0-时间轴原地生成6维排分与预算熔断架构设计.md)
- 实施计划：[17-DirectCut-v2.3.0-片场智能闭环三件套实施计划.md](../计划/17-DirectCut-v2.3.0-片场智能闭环三件套实施计划.md)
- 验收报告：[44-DirectCut-v2.3.0-片场智能闭环三件套与140工具验收报告.md](../测试/44-DirectCut-v2.3.0-片场智能闭环三件套与140工具验收报告.md)
