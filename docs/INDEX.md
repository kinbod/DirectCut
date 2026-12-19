> **语言 / Languages**: [English](i18n/en/INDEX.md) · **简体中文** · [日本語](i18n/ja/INDEX.md) · [한국어](i18n/ko/INDEX.md)

# DirectCut 文档总索引（`v2.0.0` 正式发版 · 6 阶段工作台 + 创作画布 `v2.5` + `135/135` 统一 SSOT MCP + Tela `v0.5.25`）

> **品牌与兼容声明**：本项目已正式发布 **`DirectCut v2.0.0`**——将原独立兄弟工程 **`DirectStudio`** 深度整合进唯一桌面应用 `@directcut/desktop`（原生二进制 `directcut-cli` / 唯一插件 `directcut_core.node`，统一 `:47920` 端口 **135** 工具 / 5 分组 / 9 Resources / 14 兼容别名、`?compact=1` 瘦身 **54.0%**），内置外挂 **Tela `v0.5.25+`** 引擎与模型管理中心（安装包零捆绑 Tela 与权重）。**升级统一单文件 `.dcut` v2 容器，并 100% 保持对 `.room` / `.dstudio` 的双向无损兼容**；远端仓库地址：`https://github.com/superfang-119/DirectCut`；作者：**方知微 (Fang Zhiwei) (@superfang119)**。

本项目严格按**需求、计划、模块设计、测试、总结、培训**六大目录分类维护文档（共 **125 篇**业务文档）；每个子目录下均维护独立 `INDEX.md`，持续追踪已完成与待完成内容。

| 目录 | 职责 | 索引入口 | 当前状态 |
|---|---|---|---|
| **需求** | 产品规格、`.room`/`.dcut`/`.dstudio` 兼容契约、全软件 MCP 契约与 103 IPC 映射、快捷键/中文 IME 规格、原版 93 文件六轮对账、OpenChatCut 净室路线图及 **`DirectStudio` 制片需求/六大工作台/UI 效率改版一二轮规格** | [docs/需求/INDEX.md](需求/INDEX.md) | **共 15 篇**（全部已完成收口；含 DirectCut `01–12` 与迁入 DirectStudio `13–15`） |
| **计划** | Windows 优先总路线图、Phase 0–5 & `v1.1.0`、Wave 4–7 里程碑指引、DirectStudio 历史实施计划及 **`DirectCut v2.0.0` 单应用合并与 Tela 外挂配置方案（`09–12`）** | [docs/计划/INDEX.md](计划/INDEX.md) | **共 14 篇**（`01–14` **已完成 · 正式发版上线**） |
| **模块设计** | 总体架构、Electron 零拷贝、C++20 核心与 NLE 状态机、WGSL/FFmpeg 9.1/音频/MCP、12 种文字动效、**Wave 4–7（磁性/Concat 对标/神经语音/DirectML）**、**DirectStudio 设计**及 **`17` 对标 OpenTV 创作画布 `v2.5` 架构设计** | [docs/模块设计/INDEX.md](模块设计/INDEX.md) | **共 18 篇**（`01–17` + `FFmpeg原生集成` 全部落盘） |
| **测试** | 无头 `--selftest`、前端单测、色卡与 10-bit HLG/PQ、4K60+ 压测、Wave 7 `97/97` DirectML 验收、阶段 0 基线（`32–34`）、DirectStudio 报告（`35–39`）及 **`v2.0.0` 全栈终验（`40`）与 UI 精修闭环终验（`41`）** | [docs/测试/INDEX.md](测试/INDEX.md) | **共 41 篇**（**`v2.0.0` 全栈门禁全绿**：`codegen 135/135` · `i18n 0/0` · `testid 0` · `selftest 334/334 + 52/52` · `unit 101/101` · `mcp:check 135/5/9/14` · `test:mcp 111/111 [called=135/135]` · `test:ui 38/38 [0 errors]` · `release:dry-run v2.0.0 [forbidden=0]`） |
| **总结** | Phase 0–5、`v1.1.0–v1.9.0`、Wave 2、四阶段深度优化、12 种文字动效、DirectStudio（`22–24`）、单应用合并（`25`）及 **代码复用/MCP Compact/`.dcut` v2/UI 组件化/Tela `v0.5.25`/创作画布 `v2.5`（`26–31`）** | [docs/总结/INDEX.md](总结/INDEX.md) | **共 31 篇**（`01–31` 全部归档） |
| **培训** | Windows 开发构建、AI Agent 5 大案例库实战、跨平台签名发版/三端 CI 运维、外部 AI 智能体 MCP 接入与避坑、无绿幕 AI 人像抠像与双工视觉二审闭环指南 | [docs/培训/INDEX.md](培训/INDEX.md) | **共 6 篇**（`01–06`）+ 四语 `135/135` 机器速查版 [docs/AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md) |
