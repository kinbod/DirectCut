> **语言 / Languages**: [English](i18n/en/INDEX.md) · **简体中文** · [日本語](i18n/ja/INDEX.md) · [한국어](i18n/ko/INDEX.md)

# DirectCut 文档总索引（`v2.0.0` 合并中 · Wave 7 `97/97` SSOT + `DirectStudio` 六大分类全量并入）

> **品牌与兼容声明**：本项目已完成全仓品牌重构与发布为 **`DirectCut`**（原生二进制 `directcut-cli` / `directcut_core.node`、桌面包 `@directcut/desktop`、Windows 启动脚本 `start-directcut.bat`），当前正在推进 **`DirectCut v2.0.0`**（将兄弟工程 `DirectStudio` 合并为统一 6 阶段单应用，阶段 0 基线已冻结清查、阶段 1 进行中，阶段 1.5 全量文档迁入与重编号已完成）。**100% 保持对 `.room` / `.dcut` / `.dstudio` 工程格式双向无损兼容**；历史阶段归档文档保留原貌只读留痕，远端仓库地址：`https://github.com/superfang-119/DirectCut`。

本项目严格按**需求、计划、模块设计、测试、总结、培训**六大目录分类维护文档（共 **115 篇**业务文档）；每个子目录下均维护独立 `INDEX.md`，持续追踪已完成与待完成内容。

| 目录 | 职责 | 索引入口 | 当前状态 |
|---|---|---|---|
| **需求** | 产品规格、`.room`/`.dcut` 兼容契约、全软件 MCP 契约与 103 IPC 映射、快捷键/中文 IME 规格、原版 93 文件六轮对账、OpenChatCut 净室路线图及 **`DirectStudio` 制片需求/OpenTV 六大工作台/UI 效率改版一二轮规格** | [docs/需求/INDEX.md](需求/INDEX.md) | **共 15 篇**（已完成 14 篇 + 合并收口中 1 篇；含 DirectCut `01–12` 与迁入 DirectStudio `13–15`） |
| **计划** | Windows 优先总路线图、Phase 0–5 & `v1.1.0`、Wave 4–7 里程碑指引、DirectStudio 历史实施计划及 **`DirectCut v2.0.0` 合并与 Tela 外挂配置方案** | [docs/计划/INDEX.md](计划/INDEX.md) | **共 14 篇**（已完成 10 篇含 DirectStudio 迁入 `13–14` + Wave 4–7 指引；`09–12` 阶段 0 已冻结清查 · 阶段 1 进行中） |
| **模块设计** | 总体架构、Electron 零拷贝、C++20 核心与 NLE 状态机、WGSL/FFmpeg 9.1/音频/MCP、12 种文字动效、**Wave 4–7（磁性/Concat 对标/神经语音/DirectML）** & **DirectStudio Tela 引擎/六大工作台/五阶段共享组件设计** | [docs/模块设计/INDEX.md](模块设计/INDEX.md) | **共 17 篇**（DirectCut 14 篇含 `FFmpeg原生集成` 与 Wave 4–7 `10–13` + 迁入 DirectStudio `14–16` 全部落盘） |
| **测试** | 无头 `--selftest`、前端单测、色卡与 10-bit HLG/PQ、4K60+ 压测、Wave 7 `97/97` SSOT 与真权重 DirectML 验收、**阶段 0 清查与双仓冷启动基线（`32–34`）** 及 **DirectStudio Phase 2–4 / BYOA / Round-2 / Round-3 全链路报告（`35–39`）** | [docs/测试/INDEX.md](测试/INDEX.md) | **共 39 篇**（DirectCut Wave 7 全绿 `319/319` · `82/82` · `97/97` · `20/20` + 阶段 0 清查/基线 `32–34` + DirectStudio 迁入 `35–39` 全绿 `45/45` · `12/12` · `51/51` · `35/35`） |
| **总结** | Phase 0–5、`v1.1.0–v1.9.0`、Wave 2、四阶段深度工程优化、12 种文字动效交付总结及 **DirectStudio 六大工作台/Tela 新引擎/UI 效率改版阶段总结（`22–24`）** | [docs/总结/INDEX.md](总结/INDEX.md) | **共 24 篇**（DirectCut `01–21` + 迁入 DirectStudio `22–24` 全部归档） |
| **培训** | Windows 开发构建、AI Agent 5 大案例库实战、跨平台签名发版/三端 CI 运维、外部 AI 智能体 MCP 接入与避坑、无绿幕 AI 人像抠像与双工视觉二审闭环指南 | [docs/培训/INDEX.md](培训/INDEX.md) | **共 6 篇**（`01–06`）+ 英文机器速查版 [docs/AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md) |
