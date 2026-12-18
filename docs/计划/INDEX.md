# 计划文档索引（`v2.0.0` 合并中）

## 已完成
- [01-总路线图与里程碑.md](01-总路线图与里程碑.md) — Phase 0 至 Phase 5 及 `v1.1.0` 超越版 Windows 优先全量开发路线与验收门禁（**全部已完成 · `v1.1.0`**）
- [02-Phase1详细迭代任务书.md](02-Phase1详细迭代任务书.md) — Phase 1（FFmpeg D3D11VA + WGSL 多轨合成 + miniaudio WASAPI + Node-API + Electron MVP）详细任务分解
- [03-Phase2-MCP与AI分析任务书.md](03-Phase2-MCP与AI分析任务书.md) — Phase 2（STFT 节拍 + 7 维打分 + AutoPlanner + 44 MCP 工具 + `--mcp` 桥接）详细迭代任务书
- [04-Phase3-专业调色与广播级音频母带任务书.md](04-Phase3-专业调色与广播级音频母带任务书.md) — Phase 3（8 Look / `.cube` LUT / WGSL 特效 / Apple Log & FSR 1.0 / BS.1770 & Sinc / FCPXML 1.10）原子任务书
- [05-Phase4-Magic编排与蜂群光标演出任务书.md](05-Phase4-Magic编排与蜂群光标演出任务书.md) — Phase 4（中文 IME `@` 提及、11 组确定性快路径、本地 LLM 编排、Draft Diff 与全窗蜂群光标演出）原子任务书
- [06-Phase5-全量验收4K60压测与三端发布任务书.md](06-Phase5-全量验收4K60压测与三端发布任务书.md) — Phase 5（`v1.0.0` Editroom 全功能收口、57 工具 MCP、9:16 安全区、色卡与 4K60 压测、三端 CI 与 Windows 打包发布）任务书
- [07-v1.1.0-他有我有他无我也有超越版任务书.md](07-v1.1.0-他有我有他无我也有超越版任务书.md) — **`v1.1.0` 超越版**（最后 5% 时间轴/调色细节清零 + 静音跳剪/三合一示波器/SRT-VTT 双向字幕/属性批量粘贴/AI 工程体检 5 大杀手锏，MCP 扩至 62 工具，**已完成验收**）
- **Wave 4–7 里程碑（`DirectCut v1.2.0 → v1.5.0` 全栈精进，全部已完成验收）** — 以设计驱动直接落地，架构设计与全栈门禁报告已完整归档：
  - **Wave 4**（帧精确/磁性/多时间线/8 混合模式/DirectWrite，89 MCP）：[设计 10](../模块设计/10-DirectCut-Wave4帧精确磁性多时间线混合模式与DirectWrite排版架构设计.md) · [验收 28](../测试/28-DirectCut-Wave4全栈7大门禁与89工具100%覆盖验收报告.md)
  - **Wave 5**（全栈 11 项 Concat 对标，95 MCP）：[设计 11](../模块设计/11-DirectCut-Wave5全栈能力对标Concat架构设计.md) · [验收 29](../测试/29-DirectCut-Wave5全栈双轨与95工具100%覆盖验收报告.md)
  - **Wave 6**（神经语音/Spleeter/交互抠图/声明式特效包/SSOT，97 MCP）：[设计 12](../模块设计/12-DirectCut-Wave6神经语音Spleeter交互抠图特效包与SSOT架构设计.md) · [验收 30](../测试/30-DirectCut-Wave6全栈8大门禁与97工具100%覆盖验收报告.md)
  - **Wave 7**（DirectML GPU 加速/真权重 KV-Cache/跨帧追点/双纹理转场包，97 SSOT 全驱动）：[设计 13](../模块设计/13-DirectCut-Wave7-DirectML加速真权重KV-Cache自回归跨帧追点与双纹理转场架构设计.md) · [验收 31](../测试/31-DirectCut-Wave7全栈8大门禁与真权重DirectML实测验收报告.md)
- [08-DirectStudio四阶段实施路线图与Phase1任务书.md](08-DirectStudio四阶段实施路线图与Phase1任务书.md) — **`DirectStudio` AI 自媒体制片工作台（DirectCut 同系列 C++20 底座）四阶段实施路线图**：✅ Phase 1（C++20 核心引擎）、✅ Phase 2（38 工具 MCP 控制中枢、`called=38/38 missing=none` 真机 Tela E2E）、✅ Phase 3（`directstudio_core.node` + `apps/studio` 桌面端）与 ✅ Phase 4（CDP 点击级 UI `12/12` + DirectCut 联调 + `dist-studio/` Windows NSIS/Portable 独立发版）**全部完成验收**
- [13-DirectStudio-Tela新引擎与OpenTV进阶扩展实施计划.md](13-DirectStudio-Tela新引擎与OpenTV进阶扩展实施计划.md) — **`DirectStudio` 迁入 · Tela 新引擎与 OpenTV 进阶扩展实施计划（Round-2 `v1.2.0`，已完成验收）**：四大 Tela 新能力（`pi-H3 1.5` + 两段式 1088p、`Viggle-Remake NVFP4`、`--spectral` 受控开关、Blackwell 硬件探测）与四大 OpenTV 进阶扩展（互动影游 + 离线 HTML、`Sculta .glb`、多语种本地化、画布 QuickEdit/QuickSpawn/NodeParamDock），对应 18 套模板与 51 工具 MCP（验收见 [测试 38](../测试/38-DirectStudio-Tela新引擎与OpenTV进阶扩展验收报告.md)）
- [14-DirectStudio-UI效率改版实施计划.md](14-DirectStudio-UI效率改版实施计划.md) — **`DirectStudio` 迁入 · UI 效率改版实施计划（Round-3 `v1.3.0` P0–P2 一次推进，已完成验收）**：5 大流程阶段映射（`start/assets/compose/produce/deliver`）、跨组共享契约（`stages.ts` / 拖拽 MIME / `UpscaleDrawer` / 统一通知）、三组并行分解、双视口截图与 E2E 迁移验收门禁（验收见 [测试 39](../测试/39-DirectStudio-UI效率改版五阶段与共享组件验收报告.md)）

## 未完成
- [09-DirectStudio并入DirectCut合并实施计划.md](09-DirectStudio并入DirectCut合并实施计划.md) — **阶段 0 已冻结并完成清查 · 阶段 1 进行中**：基于两仓库实测盘点，确立单应用路线与 0–5 阶段实施计划、验收门禁与风险控制；统一命名 `DirectCut`、版本号 `v2.0.0`（阶段 0 清查与基线见 [测试 32](../测试/32-DirectCut-v2.0.0-MCP工具重叠与分组清查清单.md) / [33](../测试/33-DirectCut-v2.0.0-Core-API差异与本机路径清单.md) / [34](../测试/34-DirectCut-v2.0.0-合并前双仓基线与冷启动实测报告.md)）。
- [10-DirectCut-v2.0.0-UI合并规划.md](10-DirectCut-v2.0.0-UI合并规划.md) — **阶段 0 已冻结并完成清查 · 阶段 1 进行中**：确定 6 阶段信息架构（开始/资产/编排/制片/剪辑/交付）、DC 编辑器整体迁入「剪辑」阶段、统一标题栏/状态栏/任务中心、⌘K 与 Magic AI 合并、设计令牌与 6 语言 i18n 统一、U0–U5 分步实施与验收。
- [11-DirectCut-v2.0.0-合并详细实施规划.md](11-DirectCut-v2.0.0-合并详细实施规划.md) — **阶段 0 已冻结并完成清查 · 阶段 1 进行中**：8 项已确认决策（D1–D8）与 3 项默认处理（A1–A3）、阶段依赖图、目标代码结构、U0–U5 逐项任务与验收、6 阶段/子视图/testid/快捷键/主操作定义、⌘K 规则、M01–M12 合并专项 E2E、截图矩阵与冷启动指标、Swarm 文件所有权分工与风险清单。
- [12-DirectCut-v2.0.0-Tela外挂配置方案.md](12-DirectCut-v2.0.0-Tela外挂配置方案.md) — **阶段 0 已冻结并完成清查 · 阶段 1 进行中**：DirectCut 负责下载安装 Tela（GitHub Releases，cu128/cu134，SHA256 校验，多版本切换，引导默认装 `v0.5.24`）与模型按能力分包（最小/标准/全量约 47/128/204 GB、按显卡推荐 NVFP4/INT8/INT4 变体）、接管已有目录、断点续传与空间预检、许可确认、`manage_engine` MCP 与 Agent 下载确认机制；安装包不内置 Tela 与模型。
