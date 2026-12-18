> **语言 / Languages**: [English](i18n/en/INDEX.md) · **简体中文** · [日本語](i18n/ja/INDEX.md) · [한국어](i18n/ko/INDEX.md)

# DirectCut 文档总索引（`v1.5.0` · 89/89 全软件 MCP、帧精确磁性多时间线、8 GPU 混合模式、DirectWrite 多语言排版 & Wave 4 全栈精进）

> **品牌与兼容声明**：本项目已完成全仓品牌重构与正式发布为 **`DirectCut`**（原生二进制 `directcut-cli` / `directcut_core.node`、桌面包 `@directcut/desktop`、Windows 启动脚本 `start-directcut.bat`），**100% 保持对 `.room` 工程格式双向无损兼容，同时支持 `.dcut` 专属后缀**；历史阶段归档文档保留原貌只读留痕，远端仓库地址：`https://github.com/superfang-119/DirectCut`。

本项目严格按**需求、计划、模块设计、测试、总结、培训**六大目录分类维护文档；每个子目录下均维护独立 `INDEX.md`，持续追踪已完成与待完成内容。

| 目录 | 职责 | 索引入口 | 当前状态 |
|---|---|---|---|
| **需求** | 产品规格、`.room`/`.dcut` 兼容契约、全软件 MCP 工具契约与 103 IPC 映射、快捷键/中文 IME 规格、原版 93 文件六轮对账及 OpenChatCut 净室路线图 | [docs/需求/INDEX.md](需求/INDEX.md) | 已落盘 **11 篇**（含 `04`–`09` 六轮对账、`10` MCP 103 IPC 核验、`11` 净室路线图，Wave 1–4 已全量扩至 **`89/89` MCP**） |
| **计划** | Windows 优先总路线图、阶段里程碑与任务分解 | [docs/计划/INDEX.md](计划/INDEX.md) | 已落盘 **8 篇**规划归档（**Phase 0–5 (`v1.0.0`)、`v1.1.0` 超越版与 `v1.2.0` 迭代规划全部闭环归档**） |
| **模块设计** | 总体架构、Electron 零拷贝、C++20 核心与 NLE 状态机、`wgpu-native` WGSL、音频、MCP、FFmpeg 9.1 管线、12 种专业文字动效 & Wave 4 架构 | [docs/模块设计/INDEX.md](模块设计/INDEX.md) | **10 篇核心架构与模块设计文档全部落盘**（最新新增 **`10-DirectCut-Wave4帧精确磁性多时间线混合模式与DirectWrite排版架构设计.md`**） |
| **测试** | 无头 `--selftest`、前端单测、色卡与 10-bit HLG/PQ、4K60+ 压测、89/89 双模式 MCP 实测验收、形式化属性证明、人像抠像、双工视觉审片与 CDP 点击级 UI 审片报告 | [docs/测试/INDEX.md](测试/INDEX.md) | **DirectCut `v1.5.0` (Wave 4) 全栈双轨门禁全绿**：`selftest` **299/299** + `test:unit` **74/74** + **`test:mcp:full` 95/95 (`called=89/89 missing=none`)** + `test:ui` **17/17**（共 **26 篇** DirectCut 测试报告，最新新增 **`28-DirectCut-Wave4全栈7大门禁与89工具100%覆盖验收报告.md`**） |
| **总结** | 阶段复盘、极限性能优化、差距清零、四阶段深度优化、`v1.0.0–v1.2.0` 发版与 12 种文字动效交付总结 | [docs/总结/INDEX.md](总结/INDEX.md) | 已归档 Phase 0–5 至 **四阶段深度工程优化总报告** 与 **12 种专业文字动效原生集成与验收总结**（共 **21 篇**） |
| **培训** | Windows 开发构建、AI Agent 5 大案例库实战、三端 CI 运维、83 工具 MCP 接入避坑、无绿幕人像抠像与字在人后实战、双工视觉二审闭环实战指南 | [docs/培训/INDEX.md](培训/INDEX.md) | 已落盘 **6 篇**（含 `01` Windows 构建、`02` 5 大案例库实战、`03` 三端 CI 运维、`04` 83 工具 MCP 接入避坑、`05` 无绿幕人像抠像与字在人后、`06` 双工视觉二审闭环实战指南） |

---

## 核心双语 / 四语入口导航（`v1.5.0`）

- **外部 AI 智能体速查与实战手册**：[AI_AGENT_GUIDE.md (English)](AI_AGENT_GUIDE.md) · [简体中文速查版](i18n/zh-CN/AI_AGENT_GUIDE.md) · [中文 83 工具接入与避坑实战指南](培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md)
- **核心精选指南（`培训/01–06`）**：
  - [01-Windows开发与构建指南.md](培训/01-Windows开发与构建指南.md)
  - [02-AI-Agent-MCP接入与自动剪辑实战.md](培训/02-AI-Agent-MCP接入与自动剪辑实战.md)
  - [03-跨平台签名发版与三端CI运维手册.md](培训/03-跨平台签名发版与三端CI运维手册.md)
  - [04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md](培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md)
  - [05-DirectCut-无绿幕AI人像抠像与一键字在人后实战案例.md](培训/05-DirectCut-无绿幕AI人像抠像与一键字在人后实战案例.md)
  - [06-DirectCut-双工视觉二审闭环实战指南.md](培训/06-DirectCut-双工视觉二审闭环实战指南.md)
- **核心架构与验收报告精选**：
  - [20-DirectCut四阶段深度工程优化总报告.md](总结/20-DirectCut四阶段深度工程优化总报告.md)
  - [21-DirectCut系统隐式不变量形式化证明与属性测试报告.md](测试/21-DirectCut系统隐式不变量形式化证明与属性测试报告.md)
  - [22-DirectCut热路径极限加速实测基准报告.md](测试/22-DirectCut热路径极限加速实测基准报告.md)
  - [08-DirectCut-12种专业文字动效引擎与MCP架构设计.md](模块设计/08-DirectCut-12种专业文字动效引擎与MCP架构设计.md)
  - [23-DirectCut-12种专业文字动效双轨自测与1080p60实拍验收报告.md](测试/23-DirectCut-12种专业文字动效双轨自测与1080p60实拍验收报告.md)
  - [26-DirectCut-无绿幕AI人像抠像与一键字在人后真机实测报告.md](测试/26-DirectCut-无绿幕AI人像抠像与一键字在人后真机实测报告.md)
  - [27-DirectCut-双工审片闭环实测验收报告.md](测试/27-DirectCut-双工审片闭环实测验收报告.md)
  - [10-DirectCut-Wave4帧精确磁性多时间线混合模式与DirectWrite排版架构设计.md](模块设计/10-DirectCut-Wave4帧精确磁性多时间线混合模式与DirectWrite排版架构设计.md)
  - [28-DirectCut-Wave4全栈7大门禁与89工具100%覆盖验收报告.md](测试/28-DirectCut-Wave4全栈7大门禁与89工具100%覆盖验收报告.md)
- **内置素材与 5 大社区案例库**：[samples/INDEX.md](../samples/INDEX.md)
- **多语言文档总索引**：[English](i18n/en/INDEX.md) · [日本語](i18n/ja/INDEX.md) · [한국어](i18n/ko/INDEX.md)
