# DirectCut `v2.2.0` — 方案 A：原生多 Agent 剧组指挥舱（Agent Crew）与单卡 GPU 串行锁架构设计

> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **版本目标**：`DirectCut v2.2.0`  
> **当前状态**：已完成全栈 10 大门禁验收（含 4 项源码级工程补强，详见 [43 号验收报告](../测试/43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md)）  
> **设计原则**：KISS（零 `node-pty` 原生依赖 / 零内置 Git IDE / 零破坏 `Edit-Only` 模式）· 复用现有 `v2.1.0` 90% 底座（`?draft=` 多沙盒、`byoaAgents.ts`、`mcpServer.ts`、`SwarmEvent` 蜂群演出、`MagicNotePopover`）

---

## 1. 第一性原理：为什么不把完整 Orca 硬塞进 DirectCut？

Orca（`stablyai/orca`，MIT 协议）解决的是「程序员一人同时指挥多个 AI 编程 Agent」；它的核心武器是 **工位隔离（`git worktree`）+ 多 Agent 调度 + `Annotate AI Diff` 批注闭环**。

直接把 Orca（213 MB Electron 壳 + Git IDE + 远程 VM + 模拟器）塞进 DirectCut 会严重违背 KISS 原则，且 90% 视频创作者不懂 Git。相反，`DirectCut v2.1.0` 已经在 C++20 内核与 Electron 35 主进程中天然具备了**更适合视频领域的底层原语**：

| 维度 | Orca（面向代码） | DirectCut `v2.2.0` 方案 A（面向视频） | 现有代码复用率 |
| :--- | :--- | :--- | :---: |
| **工位隔离机制** | `git worktree`（适合纯文本） | **C++ 原生 `?draft=<token>` 语义沙盒 + `.dcut` 版本快照**（`mcp_engine.cpp:drafts_`） | 90% 已就绪 |
| **Agent 托管与流式输出** | PTY 终端 + Chat UI | **复用 `byoaAgents.ts`（9 款本地 CLI + NDJSON `stream-json`）**，单例改 `Map<deskId, Session>` | 75% 已就绪 |
| **角色权限边界** | 靠 Prompt 软约束 | **硬协议隔离**：按工位自动拼装 `?draft=<tok>&groups=<scope>&compact=1&client=<deskId>` | 95% 已就绪 |
| **可视化批注闭环** | 代码行 `Annotate AI Diff` (`c`) | **导演级 `Director Annotate` (`C`)**：挂在播放帧时间码 / 分镜卡 / 鬼影 Diff 上一键发回指定工位 | 60% 已就绪 |
| **多工位视觉协同** | 左侧栏状态指示 | **复用 `MagicShowOverlay` 蜂群多色光标**（每工位专属颜色标牌 + 实时动词流） | 85% 已就绪 |
| **单卡显存防撞车** | 无（代码编译不抢 VRAM） | **DirectCut 独有杀手锏：主进程 `GpuSerialMutex` 统一串行闸门**（覆盖 Tela / DirectML / NVENC） | 新增轻量核心 |

---

## 2. 总体架构图

```mermaid
flowchart TB
    subgraph UI["Renderer (React 19 · 零额外依赖)"]
        Drawer["AgentCrewDrawer\n(演进自 ByoaDirectorDrawer)\n左: 工位列表 | 右: 会话/工具流/Draft Diff"]
        Annot["DirectorAnnotateOverlay\n时间轴/播放器/分镜卡按 C 批注\n一键 Send to Desk"]
        Swarm["MagicShowOverlay (复用)\n多工位同屏多色光标 + 鬼影片段"]
        Status["StatusBar Task Center (复用)\n实时展示 GPU 串行锁持有者与排队数"]
    end

    subgraph MAIN["Electron Main Process (Node 22)"]
        CrewMgr["agentCrewManager.ts\nMap<deskId, CrewDeskSession>\n支持 4 角色模板 & 自动建 ?draft="]
        GpuLock["gpuSerialMutex.ts\n统一单卡 GPU 独占互斥队列\n(防 OOM / 防并发掉速 2.6x)"]
        NoteStore["directorNoteStore.ts\n时间戳/镜头/Draft 批注队列\n(打包 JSON 投递至指定工位)"]
        McpSrv["mcpServer.ts (:47920/mcp)\n新增不绕过 draftToken 的 gpuLockGate\n+ #138 manage_agent_crew\n+ #139 manage_director_notes"]
    end

    subgraph CLI["本机多路 BYOA CLI 子进程 (child_process.spawn, 零 node-pty)"]
        A1["工位 1 · 编剧/分镜 Agent\n?groups=studio&compact=1"]
        A2["工位 2 · 制片/渲染 Agent\n?groups=studio,media&compact=1"]
        A3["工位 3 · 剪辑/交付 Agent\n?draft=tok_edit&groups=edit,export&compact=1"]
        A4["工位 4 · 赛马剪辑 B 方案\n?draft=tok_race&groups=edit&compact=1"]
    end

    subgraph CORE["C++20 Native Core & GPU Engines"]
        Drafts["McpEngine::drafts_\n多并发 DraftSession (扩容至 12 + Pin 保护)"]
        Tela["Tela Workers / DirectML / NVENC\n严格串行获取 GpuSerialMutex"]
    end

    Drawer <--> CrewMgr
    Annot --> NoteStore --> CrewMgr
    CrewMgr --> A1 & A2 & A3 & A4
    A1 & A2 & A3 & A4 -->|Streamable HTTP MCP| McpSrv
    McpSrv --> GpuLock --> Tela
    McpSrv --> Drafts
    GpuLock -.状态推送.-> Status
    McpSrv -.SwarmEvent.-> Swarm
```

---

## 3. 五大核心模块详细设计

### 模块 1：多工位会话管理器（`apps/desktop/src/main/studio/agentCrewManager.ts`）

**定位**：彻底消除当前 `byoaAgents.ts` 第 150 行 `let activeChild: ChildProcess | null = null` 的全局单工位瓶颈，向下 100% 兼容原有 `runByoaDirectorTurn` / `cancelByoaDirectorTurn` IPC 调用。

1. **核心数据结构（`apps/desktop/src/shared/agentCrewTypes.ts`）**：
   - `CrewRole`：`'director' | 'storyboard' | 'producer' | 'editor' | 'qa' | 'custom'`
   - `CrewDeskSession`：
     - `deskId: string`（如 `desk-storyboard-1`）
     - `title: string`、`role: CrewRole`、`color: string`（复用 `resolveAgentColor` 确定性分配）
     - `agentId: string`（复用 `discoverLocalByoaAgents()` 的 9 款 CLI：`codex`/`agy`/`claude`/`dsh`/`workbuddy`/`opencode`/`gemini`/`kimi`/`cursor`）
     - `model: string`、`mcpGroups: string`（按角色默认最小权限：分镜 `studio`、制片 `studio,media`、剪辑 `edit,export,media`、质检 `edit,system`）
     - `isolationMode: 'live' | 'draft'`（编辑/赛马工位默认 `'draft'`，创建工位时自动调 `draft_session(action='open')` 绑定独立 `draftToken`，关闭工位前若未合并则提示保留或 `discard`）
     - `draftToken?: string`、`mcpEndpointUrl: string`（自动拼装 `http://127.0.0.1:47920/mcp?groups=...&compact=1&client=<deskId>[&draft=<tok>]`）
     - `status: 'idle' | 'running' | 'waiting_gpu' | 'needs_you' | 'done' | 'error'`
     - `pendingQuestion?: string`（借鉴 Orca **Needs You** 挂起提醒：当 Agent 请求确认大额下载、审稿或二选一时高亮红点）
     - `childPid?: number`、`events: StudioByoaStreamEvent[]`（有界环形缓冲最多保留 400 条，防内存膨胀）
2. **零 `node-pty` 进程托管与 Windows 进程树清理**：
   - 继续使用 Node 原生 `child_process.spawn`（`shell: false` 防注入），支持多工位并发运行（默认软上限 **`4`** 个活跃工位，避免本机内存与用户心智过载）；
   - 取消单个工位时仅 `taskkill /T /F /PID <deskPid>`，绝不影响其他并行工位；
   - 主进程退出（`before-quit`）统一遍历清理全部活跃子进程并释放对应临时锁。
3. **跨工位「总导演拆单（Orchestrate）」协议**：
   - 当用户在「总导演工位（`role='director'`）」输入一句话整片需求时，该工位可直接调用新增的 MCP 工具 **`#138 manage_agent_crew`**（`spawn` / `send` / `status` / `compare_drafts` / `merge_draft` / `close`）自动拉起子工位并等待汇报，形成与 Orca `orchestration` 等价、但完全面向视频时间轴与分镜的原生编排能力。

---

### 模块 2：主进程统一单卡 GPU 独占串行锁（`apps/desktop/src/main/gpuSerialMutex.ts`）

**定位**：这是 DirectCut 相对 Orca 的**核心差异化护城河**。此前真机压测已证明：哪怕在 96GB RTX PRO 6000 上，两个并行 Tela 进程争抢显存带宽也会导致单路耗时从 `69.91s` 恶化至 `182.64s`（慢 `2.6×`），消费级 8G–24G 卡则直接 OOM 闪退。

1. **受控 GPU 重负载工具白名单（无论是否带 `?draft=` 均强制入锁）**：
   - **Tela 生图/生视频/超分/口型**：`generate_asset_image`、`render_shot_draft`、`batch_render_shots`、`apply_lip_sync`、`upscale_shot`、`inpaint_image`、`render_3d_views`；
   - **DirectML ONNX 重度推理**：`separate_vocals`、`interactive_matte`、`enhance_and_stabilize`、`transcribe_media`（可选轻量档）；
   - **NVENC / AV1 硬件导出**：`DesktopExportQueue.pump()` 与 `export` MCP 工具。
2. **修复关键源码盲区（`mcpServer.ts:586`）**：
   - 现有 `mcpServer.ts` 的 `toolDelegate.interceptToolCall` 仅在 `!draftToken` 时触发。
   - **本方案在 `mcpServer.ts` 路由前段新增独立 `gpuLockGate`**：凡命中上述重 GPU 工具白名单，**无论请求是否携带 `draftToken`、无论来自内置工位还是外部 IDE，一律先 `await gpuSerialMutex.acquire({ holder, tool, deskId })` 再执行**，执行完毕在 `finally` 中必释放。
3. **可观测性与防死锁**：
   - 队列变更通过 IPC 实时推送到 `StatusBar.tsx`（示例：`GPU 锁：工位2 渲染中 · 排队 1`），点击可展开查看等待队列并支持取消排队项；
   - 支持单任务可配置超时看门狗（默认渲染 `1800s`）与 `AbortSignal` 取消排队（取消排队中的工位立即从队列摘除，不卡死后续工位）；
   - 同时保留 `DIRECTCUT_GPU_CONCURRENCY=1` 默认值（未来多卡工作站可按需放宽至卡数）。

---

### 模块 3：C++20 `DraftSession` 多工位加固与赛马 A/B 对比（`native/mcp/src/mcp_engine.cpp`）

**定位**：确保 3–4 个工位同时长期持有 `?draft=` 沙盒时绝对不被误淘汰，且用户可像看代码 Diff 一样直观对比两版剪辑方案。

1. **C++ 内核最小精准改动（< 40 行，严格 KISS）**：
   - `kMaxDrafts` 确认扩容至至少 **`12`**；
   - `DraftSession` 新增 `bool pinned = false` 字段（`draft_session(action='pin' | 'unpin')`），凡绑定在活跃工位上的 draft 自动设 `pinned = true`，LRU 淘汰仅回收未 pinned 的孤儿草稿，彻底防止工位干到一半沙盒被挤掉！
   - 保持现有 `draft_session(action='open' | 'diff' | 'commit' | 'discard' | 'list')` 与 `computeDraftDiff(token)` 100% 向下兼容。
2. **双工位剪辑赛马（Draft A/B Compare）**：
   - 当两个剪辑工位（如 `desk-edit-fast` 快节奏剪法 vs `desk-edit-cinematic` 电影感剪法）各自在独立 `?draft=` 沙盒完成剪辑后，用户在 `AgentCrewDrawer` 顶部点击 **「对比草稿」**：
     - 播放器实时预览切换 `主轨 / 工位 A 鬼影 / 工位 B 鬼影`；
     - 复用现有 `computeDraftDiff` 展示增删改片段数、总时长变化、响度预估与 QA 评分；
     - 选中赢家点击 **「合并入主时间轴」**（底层自动 `manage_versions(save)` 留一份防后悔快照 → `draft_session(commit)` → 自动清理败者草稿）。

---

### 模块 4：视频原生「导演批注 → 一键派单」（`directorNoteStore.ts` + `DirectorAnnotateOverlay.tsx`）

**定位**：将 Orca 最令人上瘾的 `Annotate AI Diff`（按 `c` 划行批注 → 打包 `Send to agent`）翻译为**视频导演语言**。

1. **三大批注锚点（均支持快捷键 `C` 或右键菜单）**：
   - **时间轴 / 播放器帧锚点**：自动捕获 `{ stage: 'edit', timecodeSec, clipId, track, draftToken }`，顺手可勾选附带当前帧压缩截图（复用 `get_frame`）；
   - **分镜卡 / 画布节点锚点**：自动捕获 `{ stage: 'compose' | 'produce', shotId, takeId, nodeId }`；
   - **Draft Diff 条目锚点**：在草稿变更清单上直接对某条 `added/modified` 片段写批注（「这里转场换 0.3s 闪白」「标题往上移避开额头」）。
2. **批注收集箱与一键打包派发**：
   - 每条批注暂存于内存/项目侧边列表（不污染 `.room` 规范字段，或稀疏存于 `magicHistory` 兼容区），标注待发目标工位；
   - 点击 **「打包发给工位（Send N Notes）」**，主进程将 N 条结构化锚点 + 导演意见组装为精准指令注入目标工位会话，发送成功后批注自动切为 `dispatched` → 工位完成工具调用后切为 `resolved`。
3. **对外 MCP 暴露（`#139 manage_director_notes`）**：
   - 即使外部 IDE（如 Cursor / Antigravity / Claude Code）接入 DirectCut，也能通过 `manage_director_notes(action='list' | 'add' | 'resolve')` 读写导演在界面上打的批注，实现 **100% 内外 Agent 同构**。

---

### 模块 5：UI/UX 极简集成（零膨胀、零打扰纯剪辑模式）

严格遵循 DirectCut `v2.0.0` UI 合并规范（48px 顶栏避让、4 主题对比度达标、6 语种 i18n、Edit-Only 零加载）：

1. **入口统一**：复用现有顶栏/侧栏「AI 剧组 / BYOA」按钮（快捷键 `Ctrl+Shift+A`），展开右侧可调宽抽屉 `AgentCrewDrawer`（从现有 `ByoaDirectorDrawer.tsx` 平滑升级，不新增额外顶层导航栏或 7th Stage）。
2. **抽屉双栏布局（对标 Orca 极简心智）**：
   - **左窄栏（176px）**：工位清单（颜色圆点 + 角色名 + 状态徽章：`运行中` / `等 GPU` / `待你确认` / `有 Diff`）+ 底部「+ 新建工位（选角色预设：分镜 / 制片 / 剪辑 / QA / 赛马）」。
   - **右主区**：
     - 顶栏：工位名称、绑定 Agent/模型下拉、沙盒徽章（`Live` 或 `Draft #a3f2 · +4/-1`）、操作按钮（`预览鬼影` / `合并` / `丢弃` / `停止`）；
     - 中区 3 页签：`对话流`（渲染结构化工具调用折叠卡 + 导演批注气泡）| `Diff 变更`（可直接按 `C` 批注）| `原始日志`（等效终端视图）；
     - 底栏：输入框 + 待发批注角标（如 `已挂 3 条导演批注`）+ 发送/停止。
3. **蜂群光标与状态栏联动**：
   - 多个工位同时操作时，`MagicShowOverlay` 直接复用现有 `SwarmEvent` 按工位专属颜色展示各自活动（例如「蓝色·分镜工位 正在优化 S02」「绿色·剪辑工位 正在加转场」）；
   - `StatusBar.tsx` 增加紧凑型 **GPU 锁状态胶囊**，空闲隐藏、排队时高亮，不占常驻空间。

---

## 4. SSOT MCP 工具面增量规划（`137 → 139`，精准克制）

严格维持 `schemas/mcp-tools.ssot.json` 单一真源，仅新增 **2 个高内聚系统/协同工具**（均归属 `system` 分组，单工具定义 `< 4 KB`，`?compact=1` 下增量 `< 1.2 KB`）：

| 编号 | 工具名 | 分组 | 核心 `action` 列表 | 作用 |
| :---: | :--- | :---: | :--- | :--- |
| `#138` | `manage_agent_crew` | `system` | `list_agents`, `list_desks`, `spawn_desk`, `send_prompt`, `cancel_desk`, `close_desk`, `compare_drafts`, `merge_draft`, `gpu_lock_status` | 让总导演 Agent 或外部编排器完全以程序化方式管理多工位生命周期、草稿合并与查看单卡 GPU 锁队列 |
| `#139` | `manage_director_notes` | `system` | `list`, `add`, `update`, `remove`, `dispatch`, `resolve` | 读写、按时间码/镜头锚定并批量派发导演批注，打通桌面 UI 与内外 Agent 的 `Annotate Diff` 闭环 |

- **仅剪辑模式（`DIRECTCUT_EDIT_ONLY=1`）**：默认完全不启动 `agentCrewManager` 子进程扫描（零冷启动损耗），保持 pure NLE 轻快启动。

---

## 5. 分阶段实施路线与风险控制（4 个 Phase，预计可控增量）

| 阶段 | 核心交付物 | 预计改动范围 | 硬性验收门禁 |
| :--- | :--- | :--- | :--- |
| **Phase 1：底层互斥锁 + 多工位引擎** | `gpuSerialMutex.ts`、`agentCrewManager.ts`、`mcpServer.ts` 不绕过 `draftToken` 的 `gpuLockGate`、C++ `DraftSession` `pinned` + `kMaxDrafts=12` | 主进程 3 文件 + C++ 1 文件 + 单元测试 | 双工位并发调重 GPU 工具严格串行 0 OOM；4 工位同时建独立 `?draft=` 互不污染、不被 LRU 淘汰；`pnpm typecheck && pnpm test:unit` 全绿 |
| **Phase 2：SSOT MCP `#138–#139` + 导演批注后端** | `schemas/mcp-tools.ssot.json` 升 `2.2.0`、`directorNoteStore.ts`、同步生成 C++/TS 契约与 `mcp-e2e-selftest.mjs` 139/139 全覆盖 | SSOT + 生成脚本 + 1 业务模块 + E2E | `called=139/139 missing=none`、`?compact=1` 瘦身率保持 `> 50%`、`directcut-cli --selftest` 全绿 |
| **Phase 3：桌面 UI `AgentCrewDrawer` + `C` 键导演批注 + 赛马合并** | `ByoaDirectorDrawer.tsx` 演进为双栏 `AgentCrewDrawer`、`DirectorAnnotateOverlay.tsx`、`StatusBar` GPU 锁胶囊、4 主题与 6 语种 i18n | Renderer 4–5 组件 + i18n | `pnpm test:ui`（Electron CDP 点击级自测）：0 console errors / 48px 避让 / 新建 2 工位并切 Draft 预览 / 按 `C` 打批注打包发送 / Edit-Only 0 探测 |
| **Phase 4：真机端到端演练 + 文档打包收口** | 本机真实挂 2 个本地 CLI（如 Codex + Claude/Agy）在 DirectCut 内并行跑「分镜 + 剪辑」并导出 QA 100 分成片；同步 `README` / 技能 / 打包干跑 | 验收报告 + 索引 | 真实多工位出片 0 冲突、安装包体积增幅 `< 1 MB`、`release:dry-run` 全绿 |

---

## 6. 核心防呆与安全红线

1. **绝不引入 `node-pty` 或内置 Git**：杜绝跨平台原生编译失败与安装包暴涨，彻底坚持 Node 22 原生 `child_process.spawn`（`shell: false`）。
2. **绝对防止隐私泄露进 `.dcut` / `.room`**：各工位本机 CLI 路径、临时会话日志、API Token 仅存本机 `%APPDATA%\DirectCut\crew\`，绝不写入项目工程文件。
3. **大额下载与破坏性操作仍守人工确认门**：子工位触发 `manage_engine` 超过 5 GB 下载或覆盖主时间轴时，自动挂起为 `needs_you` 状态并在桌面弹确认，绝不静默越权。
4. **单卡防并发铁律**：`gpuSerialMutex` 在 `mcpServer.ts` 层强制生效，对内置工位、外部 IDE MCP 客户端与桌面手工点击一视同仁。

---

## 7. 实装期吸纳的 4 项源码级工程补强（`v2.2.0` 定稿）

1. **根治异步渲染 `1ms` 假锁 + 全入口收口**：`batch_render_shots`（默认 `wait=false`）与 `render_shot_draft` / `refine_shot` / `upscale_shot`（`async=true`）会立即入队 C++ `RenderJobQueue` 并返回 HTTP；`GpuSerialMutex` 新增 `waitForNativeRenderIdleIfNeeded()` 轮询 `get_job_queue` 直至后台渲染归零才放锁，且同时收口 `mcpServer.ts`（不受 `!draftToken` 绕过）、`studioBridge.ts`（桌面 UI 直调）与 `exportQueue.ts`（导出队列）。
2. **重 GPU 白名单补全与远程算力豁免**：白名单补齐 `refine_shot`、`edit_image`、`upscale_media`、`generate_speech`；凡携带非本地 `providerId`（`v2.1.0` 远程算力网关）或 `dryRun`/`plan` 的调用自动豁免本机单卡锁。
3. **`DraftSession` 全 `pinned` 防死循环**：C++ `kMaxDrafts` 扩容至 **`32`**，`open_draft` 与 `draft_session(open)` 仅在 `!pinned` 槽位中做 LRU 淘汰；若全部槽位均被 `pinned`，立即返回 `DRAFT_SLOTS_EXHAUSTED` 错误而非死循环；同时允许携带 `?draft=` 的请求穿透调用 `#138 manage_agent_crew` 与 `#139 manage_director_notes`。
4. **快捷键防冲突与底栏零挤压**：导演批注快捷键采用 **`Shift+C`**（非输入焦点）+ 抽屉显式按钮 `btn-open-director-annotate`，避免误触单键剪辑热键；`StatusBar` 的 `statusbar-gpu-lock` 胶囊仅在持锁或排队非空时渲染，空闲隐藏，确保 `1280×800` 底栏零挤压重叠。
