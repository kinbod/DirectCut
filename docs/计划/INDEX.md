# 计划文档索引（`v1.1.0`）

## 已完成
- [01-总路线图与里程碑.md](01-总路线图与里程碑.md) — Phase 0 至 Phase 5 及 `v1.1.0` 超越版 Windows 优先全量开发路线与验收门禁（**全部已完成 · `v1.1.0`**）
- [02-Phase1详细迭代任务书.md](02-Phase1详细迭代任务书.md) — Phase 1（FFmpeg D3D11VA + WGSL 多轨合成 + miniaudio WASAPI + Node-API + Electron MVP）详细任务分解
- [03-Phase2-MCP与AI分析任务书.md](03-Phase2-MCP与AI分析任务书.md) — Phase 2（STFT 节拍 + 7 维打分 + AutoPlanner + 44 MCP 工具 + `--mcp` 桥接）详细迭代任务书
- [04-Phase3-专业调色与广播级音频母带任务书.md](04-Phase3-专业调色与广播级音频母带任务书.md) — Phase 3（8 Look / `.cube` LUT / WGSL 特效 / Apple Log & FSR 1.0 / BS.1770 & Sinc / FCPXML 1.10）原子任务书
- [05-Phase4-Magic编排与蜂群光标演出任务书.md](05-Phase4-Magic编排与蜂群光标演出任务书.md) — Phase 4（中文 IME `@` 提及、11 组确定性快路径、本地 LLM 编排、Draft Diff 与全窗蜂群光标演出）原子任务书
- [06-Phase5-全量验收4K60压测与三端发布任务书.md](06-Phase5-全量验收4K60压测与三端发布任务书.md) — Phase 5（`v1.0.0` Editroom 全功能收口、57 工具 MCP、9:16 安全区、色卡与 4K60 压测、三端 CI 与 Windows 打包发布）任务书
- [07-v1.1.0-他有我有他无我也有超越版任务书.md](07-v1.1.0-他有我有他无我也有超越版任务书.md) — **`v1.1.0` 超越版**（最后 5% 时间轴/调色细节清零 + 静音跳剪/三合一示波器/SRT-VTT 双向字幕/属性批量粘贴/AI 工程体检 5 大杀手锏，MCP 扩至 62 工具，**已完成验收**）
- [08-DirectStudio四阶段实施路线图与Phase1任务书.md](08-DirectStudio四阶段实施路线图与Phase1任务书.md) — **`DirectStudio` AI 自媒体制片工作台（DirectCut 同系列 C++20 底座）四阶段实施路线图**：✅ Phase 1（C++20 核心引擎）、✅ Phase 2（38 工具 MCP 控制中枢、`called=38/38 missing=none` 真机 Tela E2E）、✅ Phase 3（`directstudio_core.node` + `apps/studio` 桌面端）与 ✅ Phase 4（CDP 点击级 UI `12/12` + DirectCut 联调 + `dist-studio/` Windows NSIS/Portable 独立发版）**全部完成验收**

## 未完成
- [09-DirectStudio并入DirectCut合并实施计划.md](09-DirectStudio并入DirectCut合并实施计划.md) — **DirectStudio 并入 DirectCut 合并实施计划（待评审）**：基于两仓库实测盘点（DirectCut 内已有 DirectStudio 早期副本、共享 core 已分叉、两仓库共 213 个未提交文件），给出单应用/同仓双应用两种形态、推荐“先同仓后单应用”的 0–5 阶段计划、验收门禁、风险与待确认事项。已确认：合并后统一命名 DirectCut、版本号 v2.0.0。
- [10-DirectCut-v2.0.0-UI合并规划.md](10-DirectCut-v2.0.0-UI合并规划.md) — **DirectCut v2.0.0 UI 合并规划（待评审）**：基于两端实机截图对照，确定 6 阶段信息架构（开始/资产/编排/制片/剪辑/交付）、DC 编辑器整体迁入「剪辑」阶段、统一标题栏/状态栏/任务中心、⌘K 与 Magic AI 合并、设计令牌与 6 语言 i18n 统一、U0–U5 分步实施与验收。已确认：6 阶段（剪辑为第 5 阶段）、启动进入「开始」、⌘K 关键词=命令/`>`=Magic AI、`Ctrl+1–6`、v2.0.0 AI 制片界面先发中英。
- [11-DirectCut-v2.0.0-合并详细实施规划.md](11-DirectCut-v2.0.0-合并详细实施规划.md) — **DirectCut v2.0.0 合并详细实施规划（决策已确认 · 待开工指令）**：7 项已确认决策与 3 项默认处理、阶段依赖图、目标代码结构、U0–U5 逐项任务与验收、6 阶段/子视图/testid/快捷键/主操作定义、⌘K 规则、M01–M12 合并专项 E2E、截图矩阵与冷启动指标、Swarm 文件所有权分工与风险清单。
- [12-DirectCut-v2.0.0-Tela外挂配置方案.md](12-DirectCut-v2.0.0-Tela外挂配置方案.md) — **Tela 引擎与模型管理方案（已确认下载源可切换、引导默认装 v0.5.24；Latent Upscaler 来源待确认）**：DirectCut 负责下载安装 Tela（GitHub Releases，cu128/cu134，SHA256 校验，多版本切换）与模型（Comfy-Org / sfumato-ai / FastVideo / Lakonik / ideogram-ai 等 HF 仓库，按能力分包、最小/标准/全量约 47/128/204 GB、按显卡推荐 NVFP4/INT8/INT4 变体）、接管已有目录、断点续传与空间预检、许可确认、`manage_engine` MCP 与 Agent 下载确认机制；安装包仍不内置 Tela 与模型。
