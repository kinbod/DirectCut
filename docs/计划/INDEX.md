# 计划文档索引（`DirectCut v2.8.0`）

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
- [08-DirectStudio四阶段实施路线图与Phase1任务书.md](08-DirectStudio四阶段实施路线图与Phase1任务书.md) — **`DirectStudio` AI 自媒体制片工作台（DirectCut 同系列 C++20 底座）四阶段实施路线图**：Phase 1–4 **全部完成验收**
- [13-DirectStudio-Tela新引擎与OpenTV进阶扩展实施计划.md](13-DirectStudio-Tela新引擎与OpenTV进阶扩展实施计划.md) — **`DirectStudio` 迁入 · Tela 新引擎与 OpenTV 进阶扩展实施计划（Round-2 `v1.2.0`，已完成验收）**：四大 Tela 新能力与四大 OpenTV 进阶扩展，对应 18 套模板与 51 工具 MCP（验收见 [测试 38](../测试/38-DirectStudio-Tela新引擎与OpenTV进阶扩展验收报告.md)）
- [14-DirectStudio-UI效率改版实施计划.md](14-DirectStudio-UI效率改版实施计划.md) — **`DirectStudio` 迁入 · UI 效率改版实施计划（Round-3 `v1.3.0` P0–P2，已完成验收）**：5 流程阶段映射、共享契约与双视口验收（验收见 [测试 39](../测试/39-DirectStudio-UI效率改版五阶段与共享组件验收报告.md)）
- [09-DirectStudio并入DirectCut合并实施计划.md](09-DirectStudio并入DirectCut合并实施计划.md) — **`DirectCut v2.0.0` 单应用合并总体路线（已完成 · 阶段 0–5 全绿收口）**：完成双仓冻结基线、同仓 `core` 统一、`:47920` 135 工具统一 MCP、单应用 6 阶段合并、`v2.0.0` 升版打包干跑及全局规则与跨智能体技能同步（终验见 [测试 40](../测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)，总结见 [总结 25](../总结/25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md)）
- [10-DirectCut-v2.0.0-UI合并规划.md](10-DirectCut-v2.0.0-UI合并规划.md) — **`DirectCut v2.0.0` UI 合并规划（已完成 · 阶段 0–5 全绿收口）**：6 阶段信息架构（开始/资产/编排/制片/剪辑/交付）、剪辑工作台嵌入、统一标题栏/状态栏/任务中心、`⌘K` 与 Magic AI 合并、四套主题与 6 语种收口（71 张矩阵 + 1,536 控件对比度审计全绿）
- [11-DirectCut-v2.0.0-合并详细实施规划.md](11-DirectCut-v2.0.0-合并详细实施规划.md) — **`DirectCut v2.0.0` 合并详细实施规划（已完成 · 阶段 0–5 全绿收口）**：决策 D1–D8 与 A1–A3 100% 落地、`M01–M12` 专项 E2E 35/35 全绿、冷启动双模式全达标、发版门禁全过及全局规则/跨智能体技能统一收口
- [12-DirectCut-v2.0.0-Tela外挂配置方案.md](12-DirectCut-v2.0.0-Tela外挂配置方案.md) — **`DirectCut v2.0.0` Tela 外挂配置与模型管理方案（已完成 · 阶段 0–5 全绿收口）**：源码零本机路径、安装包零捆绑（`forbidden=0`）、设置三页签与四步引导、官方/镜像切换、断点续传与 SHA-256、`manage_engine` 5 GB/许可门禁、TAEH3 10 MB 实下及 Tela `v0.5.24` 607 MB 实装与三路真机 GPU 兼容冒烟全部通过
- [15-DirectCut-v2.1.0-吸纳OpenDesignTV三大长处演进实施计划.md](15-DirectCut-v2.1.0-吸纳OpenDesignTV三大长处演进实施计划.md) — **`DirectCut v2.1.0` 吸纳 OpenDesign TV 三大长处演进实施计划（已完成验收）**：模块 A（`#136 manage_providers` 双轨算力网关）、模块 B（`#137 manage_series_bible` 跨集剧集资产圣经）、模块 C（24 套内置模板 / Agent-Remix / 静态模板源订阅 / 参考视频 FFmpeg 关键帧接触表 + VLM 拉片），SSOT `137/137`（`studio[36]`）
- [16-DirectCut-v2.2.0-方案A多Agent剧组指挥舱实施计划.md](16-DirectCut-v2.2.0-方案A多Agent剧组指挥舱实施计划.md) — **`DirectCut v2.2.0` 方案 A 多 Agent 剧组指挥舱实施计划（已完成验收）**：原生多工位并发 BYOA 编排、单卡 GPU FIFO 串行锁、C++ `DraftSession` `pin/unpin` 扩容与赛马合并、`Shift+C` 导演批注闭环及 `#138–#139` SSOT MCP，10 大门禁全绿（验收见 [测试 43](../测试/43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md)）
- [17-DirectCut-v2.3.0-片场智能闭环三件套实施计划.md](17-DirectCut-v2.3.0-片场智能闭环三件套实施计划.md) — **`DirectCut v2.3.0` 片场智能闭环三件套实施计划（已完成验收）**：`#140 timeline_generative_edit` 时间轴原地生成、静默镜头清洗与 6 维 Take 排分器、Spend Desk 预算熔断与本地 ETA 预测及白话报错解释，11 大门禁全绿（验收见 [测试 44](../测试/44-DirectCut-v2.3.0-片场智能闭环三件套与140工具验收报告.md)）
- [18-DirectCut-v2.4.0-四大片场与破圈收官模块实施计划.md](18-DirectCut-v2.4.0-四大片场与破圈收官模块实施计划.md) — **`DirectCut v2.4.0` 四大片场与破圈收官模块实施计划（已完成验收）**：2D 走位与 12 套机位覆盖、Overnight Batch Hunt 夜间挂机选片、跨模型色彩匹配/BGM 小节对齐/FCP7-EDL-ZIP 交换导出、`#141 build_website_sizzle` 与 5 套算力预设（验收见 [测试 45](../测试/45-DirectCut-v2.4.0-四大片场与破圈收官模块141工具验收报告.md)）
- [19-DirectCut-v2.4.0-YuE2音乐工坊与全链路音频集成实施计划.md](19-DirectCut-v2.4.0-YuE2音乐工坊与全链路音频集成实施计划.md) — **`DirectCut v2.4.0` YuE2 音乐工坊与全链路音频集成实施计划（已完成验收）**：四角色并行交付（`native-ssot`/`music-core`/`music-ui`/`qa-docs`）、SSOT `142` 工具、全量 11 大双轨门禁与真机 `BS-RoFormer` 冒烟联调收口（验收见 [测试 49](../测试/49-DirectCut-v2.4.0-YuE2音乐工坊全栈11大门禁与真机联调验收报告.md)）
- [20-DirectCut-v2.5.0-本地配音与声纹工坊实施计划.md](20-DirectCut-v2.5.0-本地配音与声纹工坊实施计划.md) — **`DirectCut v2.5.0` 本地配音与声纹工坊实施计划（已完成验收）**：Step 0 锁定 `v2.4.0` 基线、`#143 manage_voice_studio`、`VoxCPM2` + `IndexTTS 2.5` 常驻 Worker、Voice QC、`mode-voice` 工作台、`11/11` 双轨门禁与真机实测收口（验收见 [测试 50](../测试/50-DirectCut-v2.5.0-本地配音与声纹工坊全栈11大门禁与真机实测验收报告.md)）
- [21-DirectCut-v2.6.0-MV卡点与法医级QA自动返修实施计划.md](21-DirectCut-v2.6.0-MV卡点与法医级QA自动返修实施计划.md) — **`DirectCut v2.6.0` MV 卡点流水线与法医级 QA 自动返修实施计划（已完成验收）**：Step 0 锁定 `v2.5.0`（`f83f2bc`）、SSOT `143 → 145`、C++20 5 维法医引擎、TS 编排与 UI 闭环、11/11 双轨门禁与原创 MV《海盐晨光》全链路真机实测（验收见 [测试 51](../测试/51-DirectCut-v2.6.0-全栈11大门禁与完整原创MV真机实测验收报告.md)）
- [22-DirectCut-v2.7.0-唱片级MV引擎与MV技能内置实施计划.md](22-DirectCut-v2.7.0-唱片级MV引擎与MV技能内置实施计划.md) — **`DirectCut v2.7.0` 唱片级 MV 引擎与 `agy-mv-studio` 技能内置实施计划（已完成验收）**：Phase 0–5 全量落地，含全栈 11 大双轨门禁与《海盐晨光 v2.7》真 ABC→YuE2 本尊→`1344×768` 两步法+`Flex 0.45` 10 步同台 A/B 真机实拍验收（验收见 [测试 52](../测试/52-DirectCut-v2.7.0-唱片级MV引擎与YuE2-H3同台对比验收报告.md)）
- [23-DirectCut-干声VAD起音吸附与Qwen3强制对齐实施计划.md](23-DirectCut-干声VAD起音吸附与Qwen3强制对齐实施计划.md) — **干声 VAD 能量起音吸附与 `Qwen3-ForcedAligner 0.6B` 接入实施计划（已完成验收）**：Phase 1–4 落地纯本地干声 VAD 吸附引擎、单模型 `Qwen3-ForcedAligner` 零捆绑直驱、`#142 manage_music_studio` 扩展、全栈双轨门禁与 CUDA 真机实测对比收口（验收见 [测试 53](../测试/53-DirectCut-干声VAD起音吸附与Qwen3强制对齐全栈与真机实测验收报告.md)）
- [24-DirectCut-独立音乐制作工作台页面实施计划.md](24-DirectCut-独立音乐制作工作台页面实施计划.md) — **独立音乐制作工作台页面（方案 B · 极简中心歌本舞台）实施计划（已完成验收）**：Phase 1–4 落地一级 `stage-music`（`Ctrl+7`）、纯 TS 词曲/押韵/和弦引擎、歌本与作品库持久化、Web Audio 柱状真波形与 6 轨同步混音/ABC 软合成试听、方案 B 高定主屏 + 编曲浮层 + 侧滑三抽屉及全栈 11 项双轨门禁全绿（验收见 [测试 54](../测试/54-DirectCut-独立音乐制作工作台页面全栈与真机验收报告.md)）

## 未完成
- （当前暂无待执行里程碑，后续需求将按序登记于本节。）
