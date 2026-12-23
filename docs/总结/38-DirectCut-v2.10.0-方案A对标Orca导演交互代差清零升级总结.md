# DirectCut `v2.10.0` 方案 A 对标 Orca 导演交互代差清零升级总结

> **版本**：`DirectCut v2.10.0`（SSOT 零膨胀维持 **`148` MCP 工具**）  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)  
> **日期**：2026-12-23  
> **验收报告**：[57-DirectCut-v2.10.0-方案A对标Orca导演交互代差清零全栈验收报告.md](../测试/57-DirectCut-v2.10.0-方案A对标Orca导演交互代差清零全栈验收报告.md)

---

## 1. 升级背景与目标

对标 `Orca v1.4.319`（2026-12）多 Agent 并发交互体验，在不引入任何原生新依赖、不膨胀 MCP 工具总数（维持 **`148` 工具**）的前提下，补齐视频剪辑/AI 制片场景下多 Agent 协作的最后 4 处人机交互代差，并落实用户拍板的 3 项细节要求（标注 PNG 目录可自定义、运行中默认自动入队 + 一键合并所有排队项、全仓升级版本号至 **`v2.10.0`**）。

---

## 2. 核心架构与功能交付

| 模块 | 核心代码路径 | 关键能力 |
| :--- | :--- | :--- |
| **M1 暂停帧画圈标注与 ROI 直通** | `directorNoteStore.ts`、`DirectorAnnotateOverlay.tsx` | `16:9` 实时抓帧画布支持矩形/椭圆/箭头 3 色矢量标注、撤销/清空/重抓帧、联合归一化 `roi=[x,y,w,h]` 实时徽章与合成 PNG 落盘；默认存放 `%APPDATA%/DirectCut/director-notes/`，支持系统目录选择器自定义与恢复默认，派发 Prompt 自动附带 `roi` 与 `annotated_image` 路径 |
| **M2 自动排队 / 合并 / 真续聊 / 变更卡** | `agentCrewManager.ts`、`AgentCrewDrawer.tsx` | 工位运行中发送默认自动入队并在回合结束后顺序续跑；提供 **「合并所有排队项」** 与单条管理；NDJSON 解析 `session_id` 自动走 `claude --resume` / `codex exec resume`（失效自动冷启回退一次）；每回合自动计算片段/镜头/轨道/时长增量的 `CrewTurnSummary` 变更卡 |
| **M3 统一待办收件箱与行内续跑** | `agentCrewManager.ts` (`buildCrewInboxItems`)、`CrewInboxPopover.tsx`、`StatusBar.tsx` | 底部状态栏红点角标与指挥舱顶栏同步聚合 `Needs You` / 导演批注 / 记忆提议；浮层支持 `Ctrl+F` 检索、卡片内直接文字回复并触发工位续跑、一键接受/忽略记忆提案及跳时间码定位 |
| **M4 双层 `CREW_MEMORY.md` 与确认门禁** | `crewMemoryStore.ts`、`AgentCrewDrawer.tsx` | 全局 + 项目双层明文 Markdown 记忆原子读写与 2,400 字裁剪注入；Agent 仅能提交提案须人工确认后落盘；支持 `DIRECTCUT_CREW_MEMORY_DIR=none` 隔离门禁 |
| **SSOT 零膨胀扩展 & 全仓升版** | `schemas/mcp-tools.ssot.json`、`mcpDesktopBridge.ts`、全仓版本文件 | 复用 `#138 manage_agent_crew`（新增 12 个队列/预设/收件箱/记忆 action，含 `spawn_preset` 与 `flush_queue(dry_run)`）、`#139 manage_director_notes`（新增 `get_storage_dir`/`set_storage_dir`/`annotations`/`roi`）与 `#135 manage_engine`（四档显卡预设与低显存运行参数），工具数零膨胀保持 `148`；全仓同步升至 `v2.10.0` |
| **P0+P1 小剧组真机加固包（8 项）** | `byoaAgents.ts`、`agentCrewManager.ts`、`mcpServer.ts`、`gpuSerialMutex.ts`、`tela_runtime.cpp`、`prompt_compiler.cpp`、`TelaStorageSubTab.tsx`、`AgentCrewDrawer.tsx` | ① Windows `.cmd`/`.bat` 8/8 CLI 零 `EINVAL` 启动器；② 外部 CLI 强绑定工位 `?groups=&client=&draft=` + 服务端 `-32003` 越权硬拒；③ 中文 Windows 调 Tela 自动清除 `PROGRAMFILES`/`PROGRAMW6432`；④ 消费级显卡四档一键预设 + NVMe `--spill-dir` + `int8:bf16` 量化 VAE；⑤ `lint_h3_prompt` 拦油光+逆光大窗毒词；⑥ 参考图 `<=1024px`（16px 对齐）自动无损预缩；⑦ 一键「3 工位小剧组」+ 3 套派单模板 + `Ctrl+Shift+J` 0.5s 模糊切工位；⑧ `GpuSerialMutex` 跨进程 OS 原子锁文件与 Stale PID 自动回收 |

---

## 3. 工程质量与体验加固亮点

- **零额外依赖 & 零捆绑合规**：未新增任何第三方 npm/原生依赖；`release:dry-run` 审计 `368` 个拟打包文件，`forbidden=0`。
- **端到端抓真 Bug 闭环**：借助真实 Electron CDP 点击级测试（`pnpm test:ui`），一次性根治了「弹窗打开期间父渲染误清画框与评论」「指挥舱每次按钮点击重复扫描 9 个本机 CLI 导致连点卡顿」「抽屉底边盖住底部 `26px` 统一状态栏」3 项真实交互缺陷。
- **全套门禁 100% 绿灯**：`codegen 148/148`、`i18n 0/0`、`testid 1038/0`、`selftest 352/352`、`studio:selftest 61/61`、`test:unit 197/197`、`mcp:check 148/5/9/14`、`test:mcp 125/125 [called=148/148]`、`test:ui 48/48 [exceptions=0, consoleErrors=0]`、`release:dry-run v2.10.0`。

---

## 4. 下一步建议

当前全部改动已在本地通过全量双轨自测并保持工作区干净待提交，经用户确认后即可执行原子 `git commit`、打包 Windows 安装包与便携版，并推送发布 `DirectCut v2.10.0` GitHub Release。
