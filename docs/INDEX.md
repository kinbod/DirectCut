> **语言 / Languages**: [English](i18n/en/INDEX.md) · **简体中文** · [日本語](i18n/ja/INDEX.md) · [한국어](i18n/ko/INDEX.md)

# DirectCut 文档总索引（`v2.4.0` · 6 阶段工作台 + 四大片场与破圈收官模块 + 片场智能闭环三件套 + `141/141` 统一 SSOT MCP）

> **品牌与兼容声明**：本项目已升级至 **`DirectCut v2.4.0`**——将原独立兄弟工程 **`DirectStudio`** 深度整合进唯一桌面应用 `@directcut/desktop`（原生二进制 `directcut-cli` / 唯一插件 `directcut_core.node`，统一 `:47920` 端口 **141** 工具 / 5 分组 `edit[61]/studio[38]/media[12]/export[7]/system[23]` / 9 Resources / 14 兼容别名、`?compact=1` 瘦身 **54.5%**），新增 **2D 俯视走位与 12 套经典场记机位覆盖（`#127`）**、**Overnight Batch Hunt 夜间挂机选片与晨报（`#117`）**、**跨模型色彩中值拉齐 / BGM 小节对齐循环 / FCP7·EDL·ZIP 交换导出（`#19`/`#27`/`#29`）**、**一键 Website Sizzle 宣传片（`#141 build_website_sizzle`）与 5 套算力预设（`#136`）**，保留时间轴原地生成式编辑（`#140`）、静默镜头清洗与 6 维 Take 排分器 / 自动修复 Lint、Spend Desk 预算熔断与本地 ETA 预测、多 Agent 剧组指挥舱（`#138`）、导演批注闭环（`#139`）、单卡 GPU 串行锁、外挂 **Tela `v0.5.25+`**、跨集剧集资产圣经（`#137`）与 `24` 套模板 `Agent-Remix`（安装包零捆绑 Tela 与权重）。**升级统一单文件 `.dcut` v2 容器，并 100% 保持对 `.room` / `.dstudio` 的双向无损兼容**；远端仓库地址：`https://github.com/superfang-119/DirectCut`；作者：**方知微 (Fang Zhiwei) (@superfang119)**。

本项目严格按**需求、计划、模块设计、测试、总结、培训**六大目录分类维护文档（共 **142 篇**业务文档）；每个子目录下均维护独立 `INDEX.md`，持续追踪已完成与待完成内容。

| 目录 | 职责 | 索引入口 | 当前状态 |
|---|---|---|---|
| **需求** | 产品规格、`.room`/`.dcut`/`.dstudio` 兼容契约、全软件 MCP 契约与 103 IPC 映射、快捷键/中文 IME 规格、原版 93 文件六轮对账、OpenChatCut 净室路线图及 **`DirectStudio` 制片需求/六大工作台/UI 效率改版一二轮规格** | [docs/需求/INDEX.md](需求/INDEX.md) | **共 15 篇**（全部已完成收口；含 DirectCut `01–12` 与迁入 DirectStudio `13–15`） |
| **计划** | Windows 优先总路线图、Phase 0–5 & `v1.1.0`、Wave 4–7 里程碑指引、DirectStudio 历史实施计划、`v2.0.0–v2.3.0` 及 **`v2.4.0` 四大片场与破圈收官模块计划（`18`）** | [docs/计划/INDEX.md](计划/INDEX.md) | **共 18 篇**（`01–18` **全部已完成验收**） |
| **模块设计** | 总体架构、Electron 零拷贝、C++20 核心与 NLE 状态机、WGSL/FFmpeg 9.1/音频/MCP、Wave 4–7、`17` 画布 `v2.5`、`18` 算力网关、`19` 多 Agent 剧组指挥舱、`20` 时间轴原地生成/6 维排分及 **`21` 2D 走位/夜间挂机/色彩匹配/Sizzle** | [docs/模块设计/INDEX.md](模块设计/INDEX.md) | **共 22 篇**（`01–21` + `FFmpeg原生集成` 全部落盘验收） |
| **测试** | 无头 `--selftest`、前端单测、色卡与 10-bit HLG/PQ、4K60+ 压测、Wave 7、DirectStudio、`40–45` 及 **`AURA CHRONO` 商业大片全功能实战报告（`46`）** | [docs/测试/INDEX.md](测试/INDEX.md) | **共 46 篇**（**`v2.4.0` 全栈 11 大门禁 + 商业大片 `score=100` 全绿** · 详情见 [45 号](测试/45-DirectCut-v2.4.0-四大片场与破圈收官模块141工具验收报告.md) / [46 号报告](测试/46-DirectCut-v2.4.0-AURA-CHRONO商业大片全功能实战测试报告.md)） |
| **总结** | Phase 0–5、`v1.1.0–v1.9.0`、Wave 2、四阶段深度优化、12 种文字动效、DirectStudio、`25` 单应用合并、`31–34` 及 **`v2.4.0` 升级总结（`35`）** | [docs/总结/INDEX.md](总结/INDEX.md) | **共 35 篇**（`01–35` 全部归档） |
| **培训** | Windows 开发构建、AI Agent 5 大案例库实战、跨平台签名发版/三端 CI 运维、外部 AI 智能体 MCP 接入与避坑、无绿幕 AI 人像抠像与双工视觉二审闭环指南 | [docs/培训/INDEX.md](培训/INDEX.md) | **共 6 篇**（`01–06`）+ 四语 `141/141` 机器速查版 [docs/AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md) |
