> **语言 / Languages**: [English](i18n/en/INDEX.md) · **简体中文** · [日本語](i18n/ja/INDEX.md) · [한국어](i18n/ko/INDEX.md)

# DirectCut 文档总索引（`v2.10.0` · 7 个一级工作台 / 20 个子模式 · `148/148` 统一 SSOT MCP）

> **品牌与兼容声明**：当前基线为 **`DirectCut v2.10.0`**，唯一桌面应用为 `@directcut/desktop`，统一 `:47920` 端口提供 **148 个主工具 / 5 分组 `edit[61]/studio[43]/media[12]/export[8]/system[24]` / 9 Resources / 14 兼容别名**，仅剪辑模式为 **105 工具**。当前功能图谱与任务式 UI 改版需求见 [需求 16](需求/16-DirectCut-v2.10.0-全功能基线与任务式UI改版需求.md)，后续实施与 Agent 交接见 [计划 26](计划/26-DirectCut-任务式UI与创作闭环优化实施及Agent交接计划.md)。统一单文件 `.dcut` v2 容器，保持既有工程兼容路径；安装包零捆绑 Tela 与大模型权重。远端仓库：`https://github.com/superfang-119/DirectCut`；作者：**方知微 (Fang Zhiwei) (@superfang119)**。

本项目严格按**需求、计划、模块设计、测试、总结、培训**六大目录分类维护文档（共 **176 篇**业务文档）；每个子目录下均维护独立 `INDEX.md`，持续追踪已完成与待完成内容。

| 目录 | 职责 | 索引入口 | 当前状态 |
|---|---|---|---|
| **需求** | 产品规格、工程兼容契约、MCP 契约、快捷键／IME、历史对账、DirectStudio 制片与 UI 规格，以及 **`v2.10.0` 全功能基线与任务式 UI 改版需求（`16`）** | [docs/需求/INDEX.md](需求/INDEX.md) | **共 16 篇**（`01–15` 已完成；`16` 待评审、待实施） |
| **计划** | 总路线图、Phase 0–5、Wave 4–7、DirectStudio 与 `v2.x` 演进计划，以及 **任务式 UI 与创作闭环优化实施及 Agent 交接计划（`26`）** | [docs/计划/INDEX.md](计划/INDEX.md) | **共 26 篇**（`01–25` 已完成；`26` 待评审、待实施） |
| **模块设计** | 总体架构、Electron 零拷贝、C++20 核心与 NLE 状态机、WGSL／FFmpeg／音频／MCP、Wave 4–7、画布、算力网关、多 Agent、时间线生成、音乐、导演交互与 **`32` 六页面任务式信息架构和组件改造清单** | [docs/模块设计/INDEX.md](模块设计/INDEX.md) | **共 33 篇**（`01–32` + `FFmpeg原生集成`） |
| **测试** | 无头 `--selftest`、前端单测、色卡与 10-bit HLG/PQ、4K60+ 压测、DirectStudio、`40–56` 及 **`57` 导演交互全栈验收报告** | [docs/测试/INDEX.md](测试/INDEX.md) | **共 57 篇**（最新见 [57 号报告](测试/57-DirectCut-v2.10.0-方案A对标Orca导演交互代差清零全栈验收报告.md)） |
| **总结** | Phase 0–5、历史版本、Wave 2、DirectStudio、单应用合并、音乐与 **`38` 导演交互升级总结** | [docs/总结/INDEX.md](总结/INDEX.md) | **共 38 篇**（`01–38` 全部归档） |
| **培训** | Windows 开发构建、AI Agent 案例、跨平台签名发版／CI、外部智能体 MCP、无绿幕抠像与双工视觉二审指南 | [docs/培训/INDEX.md](培训/INDEX.md) | **共 6 篇**（`01–06`）+ 四语机器速查版 [docs/AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md) |
