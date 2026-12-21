<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 35 · DirectCut v2.4.0 四大片场与破圈收官模块升级总结

> **版本**：`DirectCut v2.4.0` · **定位**：在 `v2.3.0` 片场智能闭环三件套基础上，落地 2D 俯视走位与 12 套经典场记机位覆盖、Overnight Batch Hunt 夜间挂机选片与晨报、跨模型色彩中值拉齐 / BGM 小节对齐循环 / FCP7·EDL·ZIP 交换导出、`#141 build_website_sizzle` 一键多轨宣传片与 5 套算力快速预设，实现 `v2.x` 全栈收官 · **作者**：方知微 (Fang Zhiwei) (@superfang119)

## 1. 核心交付一览

1. **8m×8m 2D 俯视走位几何编译器与 12 套经典场记机位覆盖（`#127 manage_stage3d`）**
   - 新增 `blocking_and_sizzle` 几何引擎与 `Stage2DBlockingPanel`，将俯视站位与 FOV 视锥实时编译为 `screen-left`/`center`/`screen-right` 与景深层次（`foreground`/`midground`/`background`）正向提示词，附带 180° 轴线越轴检测与 `2d_to_3d`/`3d_to_2d` 双向同步。
   - 内置 `12` 套经典电影场记机位覆盖方案（如正反打、三人对话、过肩推进等），一键扇出分镜、`cutToNext` 剪辑衔接与无悬空画布连线。
2. **Overnight Batch Hunt 夜间挂机批量抽卡与晨报（`#117 batch_render_shots`）**
   - C++ 与 Electron 主进程 `OvernightHuntManager` 协同支持 `plan_overnight`、`start_overnight`（真实 `powerSaveBlocker` 防休眠与 `dryRun` 模式）、`overnight_status`、`cancel_overnight`、`dailies_report`（6 维 Top-3 晨报）与 `apply_dailies_winners`（一键采纳并更新自适应权重）。
   - 桌面端新增 `OvernightHuntModal`，提供变体数滑杆（`2..12`）、4 种变化策略、防休眠开关与晨报审阅视图。
3. **跨模型色彩中值拉齐、短 BGM 4 拍小节对齐循环与 FCP7/EDL/ZIP 交换导出（`#19`/`#27`/`#29`）**
   - `set_grade` 新增 `auto_match_timeline`（160×90 中点采样、温和钳位收敛、备份 `asShotGrade`）与 `toggle_as_shot`（`as_shot` ↔ `matched` 零损往返），检视器「调节」页签直达。
   - `auto_edit(action="fit_bgm_bars")` 按 4 拍小节线无缝循环切片并施加末段淡出。
   - `interchange_exporter` 新增 `fcp7_xml`（`<xmeml version="4">`）、`edl`（CMX3600 `DROP`/`NON-DROP FRAME`）与 `interchange_zip`（打包 `project.fcpxml` + `project_fcp7.xml` + `project.edl` + `README.txt` + 可选相对路径媒体），交付页一键导出。
4. **Website Sizzle 真实卖点提取宣传片（`#141 build_website_sizzle`）与 5 套算力快速预设（`#136 manage_providers`）**
   - SSRF 守卫的网页 HTML / 离线文案提取（剥离脚本/样式、解码实体、提取 `meta`/`theme-color`/`#RRGGBB`/`h1-h3`/`li`，零虚构卖点），自动构建五幕宣传片蓝图并 `one_click` 铺出多轨时间轴（V1 底板/截图 + V2 品牌色条 + V3 标题字卡 + 可选 BGM）。
   - 新增 `WebsiteSizzleModal` 两步式弹窗；`manage_providers(action="list_presets")` 提供 `5` 套零捆绑权重远程/云端算力快速模板。

## 2. 质量基线跃迁（`v2.3.0` → `v2.4.0`）

| 指标 | `v2.3.0` | `v2.4.0` | 变化 |
| :--- | :---: | :---: | :--- |
| SSOT MCP 主工具数 | `140` | **`141`** | `+1`（`studio: 37 → 38`） |
| 含 14 兼容别名总数 | `154` | **`155`** | `+1` |
| 仅剪辑模式工具集 (`editPack`) | `103` | **`103`** | 保持零新增开销 |
| `directcut-cli --selftest` | `337/337` | **`338/338`** | `+1`（`V240_FINALE_SUITE`） |
| `directstudio-cli --selftest` | `56/56` | **`57/57`** | `+1`（`v240.blocking2d...`） |
| 前端单元测试 (`pnpm test:unit`) | `113/113` | **`122/122`** | `+9`（含 `v24OvernightAndSizzle.test.ts`） |
| HTTP MCP E2E (`pnpm test:mcp`) | `114/114` | **`115/115`** | `called=141/141 missing=none` |
| CDP UI E2E (`pnpm test:ui`) | `41/41` | **`42/42`** | `+1`（`M19`，`0` 异常/错误） |
| `?compact=1` Schema 瘦身 | `54.2%` | **`54.5%`** | `179,288 B → 81,623 B` |

## 3. 关联文档

- 架构设计：[21-DirectCut-v2.4.0-2D走位场记覆盖夜间挂机色彩匹配与Sizzle宣传片架构设计.md](../模块设计/21-DirectCut-v2.4.0-2D走位场记覆盖夜间挂机色彩匹配与Sizzle宣传片架构设计.md)
- 实施计划：[18-DirectCut-v2.4.0-四大片场与破圈收官模块实施计划.md](../计划/18-DirectCut-v2.4.0-四大片场与破圈收官模块实施计划.md)
- 验收报告：[45-DirectCut-v2.4.0-四大片场与破圈收官模块141工具验收报告.md](../测试/45-DirectCut-v2.4.0-四大片场与破圈收官模块141工具验收报告.md)
