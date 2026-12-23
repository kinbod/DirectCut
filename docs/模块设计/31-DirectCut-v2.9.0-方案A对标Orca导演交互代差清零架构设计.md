# DirectCut `v2.9.0` — 方案 A：对标 Orca 导演交互代差清零架构设计

> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **目标版本**：`DirectCut v2.9.0`（在 `v2.8.1` 基础上演进）  
> **对标参考**：`stablyai/orca`（`v1.4.310 → v1.4.319` 最新架构与交互打磨）  
> **核心原则**：**KISS 简洁至上 · 零新增原生/npm 依赖 · SSOT 零工具膨胀（维持 `146` 工具）· Edit-Only 零开销**

---

## 1. 背景与目标

`DirectCut v2.2.0` 已具备视频原生护城河（C++20 32 槽 `DraftSession` 赛马沙盒 + 主进程 `GpuSerialMutex` 单卡串行锁），但对照 `Orca v1.4.315–v1.4.319` 的最新实战交互，在 **画面级批注、对话连续性与消息排队、`Needs You` 行内审批续跑、以及导演个人记忆沉淀** 四处存在明显体验代差。

本设计聚焦 **4 大高收益模块**，零外部服务依赖、全量经既有 `#138 manage_agent_crew` 与 `#139 manage_director_notes` MCP 闭环可控：

| 模块 | 对标 Orca 能力 | DirectCut 视频原生反超点 |
| :--- | :--- | :--- |
| **M1 暂停帧画圈标注 + ROI 直通** | `v1.4.315` Video Notes | 暂停抓帧 + 矩形/画圈/箭头标注 → 自动落盘合成 PNG + 归一化 `roi=[x,y,w,h]` 直喂多模态 Agent 与 `manage_masks` / `interactive_matte` / `timeline_generative_edit` |
| **M2 工位消息队列 + 真续聊 + 回合变更卡** | `v1.4.315 / v1.4.318` Queued Follow-ups & Turn Card | 忙碌态无缝排队/合并下发；自动提取 CLI `session_id` 走 `--resume` 续聊；每回合结束自动做轻量时间轴 Diff 输出可跳转的「变更收尾卡」 |
| **M3 统一 `Needs You` 收件箱 + 行内回复续跑** | `v1.4.317` Items Inbox Inline Reply | 状态栏 `BYOA` 红点浮层聚合 `Needs You` / `Spend Desk` / 开放批注 / 待确认记忆；卡片内直接打字回复并**真实驱动对应工位续跑下一轮** |
| **M4 双层导演工作记忆 `CREW_MEMORY.md`** | Bot `SOUL.md` / `MEMORY.md` | 全局 + 项目双层明文 Markdown 记忆自动注入所有工位；Agent 仅可提议（`propose_memory`），经导演确认后落盘，抽屉内随时可视化直编 |

---

## 2. 数据契约扩展（`apps/desktop/src/shared/agentCrewTypes.ts`）

所有新增字段均严格设为可选（`?`），保证 100% 向后兼容旧快照与既有单测。

```ts
// ---- M1: 画面矢量标注与归一化 ROI ----
export type DirectorAnnotationShapeKind = 'rect' | 'ellipse' | 'arrow'

export interface DirectorAnnotationShape {
  kind: DirectorAnnotationShapeKind
  /** 归一化坐标 [0, 1] */
  x1: number
  y1: number
  x2: number
  y2: number
  color?: string
}

export interface NormalizedRoiBox {
  x: number
  y: number
  w: number
  h: number
}

// 扩展 DirectorNote / DirectorNoteInput:
// + annotations?: DirectorAnnotationShape[]
// + roi?: NormalizedRoiBox
// + annotatedFramePath?: string  // 主进程落盘 PNG 路径，避免大 base64 撑爆 CLI 参数

// ---- M2: 消息排队、多轮续聊与回合变更卡 ----
export interface CrewQueuedPrompt {
  queueId: string
  prompt: string
  createdAt: number
  noteIds?: string[]
}

export interface CrewTurnSummary {
  turnIndex: number
  startedAt: number
  finishedAt: number
  durationMs: number
  exitCode: number | null
  toolCalls: string[]
  clipsDelta?: number
  captionsDelta?: number
  shotsDelta?: number
  durationDeltaSec?: number
  anchorTimecodeSec?: number
  headline: string
}

// 扩展 CrewDeskSession:
// + sessionId?: string
// + turnCount?: number
// + queuedPrompts?: CrewQueuedPrompt[]
// + turnSummaries?: CrewTurnSummary[]  // 最近 12 轮摘要

// ---- M3 + M4: 收件箱聚合与导演记忆 ----
export type CrewMemoryScope = 'global' | 'project'

export interface CrewMemoryProposal {
  proposalId: string
  scope: CrewMemoryScope
  entry: string
  reason?: string
  deskId?: string
  createdAt: number
}

export interface CrewMemorySnapshot {
  globalPath: string
  projectPath: string
  globalContent: string
  projectContent: string
  proposals: CrewMemoryProposal[]
}

export interface CrewInboxItem {
  id: string
  kind: 'needs_you' | 'open_note' | 'memory_proposal'
  title: string
  body: string
  createdAt: number
  deskId?: string
  noteId?: string
  proposalId?: string
  approvalId?: string
  timecodeSec?: number
  framePreviewUrl?: string
  roi?: NormalizedRoiBox
}
```

---

## 3. 四大模块详细设计

### 3.1 M1：暂停帧画圈标注与 ROI 直通

- **抓帧通道**：
  - 前端 `App.tsx` 打开 `DirectorAnnotateOverlay` 时传入 `captureFrame: () => Promise<string | null>`：
    - 在 `edit` 阶段：优先尝试当前监视器 canvas 截帧（零延迟），回退调用 `window.directCut.callMcpTool('get_frame', { time: timecodeSec, width: 960 })`；
    - 在 `produce` / `compose` 阶段：取当前选中镜头最新 Take 的缩略图或媒体预览图；
    - 无画面时直接展示简洁纯文本批注态。
- **前端矢量标注画布（`DirectorAnnotateOverlay.tsx`）**：
  - 弹窗宽度按有底图（`680px`）/ 无底图（`440px`）自适应，保证 1280×800 视口零溢出；
  - 顶部工具条：`矩形框 (rect)` / `画圈 (ellipse)` / `箭头 (arrow)` + 3 色快选（`#ff4a1c` / `#f59e0b` / `#38bdf8`）+ `撤销` + `清空`；
  - 鼠标拖拽绘制，坐标按容器绘制区归一化到 `[0, 1]`，实时计算全部图元的联合包围盒 `roi = { x, y, w, h }`；
  - 点击「保存」或「保存并派发」时，在离屏 `<canvas>` 将底图 + 矢量标注合成输出 `frameDataUrl`（PNG），连同 `annotations` 与 `roi` 提交给 `window.directCutCrew.addNote(...)`。
- **主进程 PNG 落盘与 Prompt 格式化（`directorNoteStore.ts`）**：
  - 当 `frameDataUrl` 为 `data:image/png;base64,...` 或 `jpeg` 且非隔离态（`DIRECTCUT_CREW_STATE_PATH !== 'none'`）时，自动原子写入 `<stateDir>/director-notes/<noteId>.png` 并把绝对路径记录到 `note.annotatedFramePath`；
  - `formatDispatchPrompt()` 新增锚点输出：
    ```text
    1. [note_1_xxx] (kind=timeline_frame, stage=edit, time=00:12.40 (12.40s), clip=c_02, roi=[0.620,0.180,0.240,0.310], shapes=2[rect,arrow], annotated_image=".../note_1_xxx.png") => 主角右手有重影，请用局部重绘或替换 Take 修复
    ```
  - 同步在 `manage_director_notes(action="add")` 支持外部 Agent 直接传 `annotations` / `roi` / `frame_data_url`，实现 100% AI 可控。

### 3.2 M2：工位消息排队 + 多轮真续聊 + 回合变更卡

- **消息队列（`AgentCrewManager`）**：
  - `sendPrompt(deskId, prompt, projectSummary, opts)` 新增 `opts.queueIfBusy`（默认 `true`）：
    - 当 `this.children.has(deskId)` 时，不再返回错误，而是将指令压入 `desk.queuedPrompts` 并返回 `{ ok: true, queued: true, queueLength, desk }`；
    - 新增 `removeQueuedPrompt(deskId, queueId)`、`clearQueue(deskId)` 与 `flushQueue(deskId)`（将多条排队消息合并为一条结构化复合指令）；
    - 在 `child.on('close')` 中，若退出码 `code === 0` 且 `desk.status !== 'needs_you'` 且 `desk.queuedPrompts.length > 0`，自动 `shift()` 出队并延迟 `50ms` 触发下一轮执行。
- **多轮 CLI `session_id` 续聊**：
  - 在 `parseCrewLine()` 解析 NDJSON 中的 `session_id` / `sessionId` / `conversation_id` / `thread_id`，捕获后写入 `desk.sessionId`；
  - `buildCliArgs(agentId, model, fullPrompt, sessionId?)`：
    - `claude`：有 `sessionId` 时附加 `--resume <sessionId>`；
    - `codex`：有 `sessionId` 时使用 `['exec', 'resume', sessionId, '--json', '--skip-git-repo-check', ...(model ? ['-m', model] : []), fullPrompt]`；
    - 容错兜底：若携带 `sessionId` 的子进程非零退出且输出命中 `/session.*not found|unknown session|invalid.*resume/i`，清空 `desk.sessionId` 并自动回退冷启重跑一次（附带最近 3 轮摘要），确保绝不因旧会话过期卡死。
- **回合收尾变更卡（Turn Summary Card）**：
  - `AgentCrewBridgeDeps` 增加可选 `captureProjectMetrics?: () => { clipCount: number; captionCount: number; shotCount: number; durationSec: number; playheadSec?: number } | null`；
  - 每轮启动前记录 `beforeMetrics` 和 `startedAt`，本轮捕获的 `tool` 事件去重收集到 `turnToolCalls`；
  - `child.on('close')` 时再采样 `afterMetrics`，计算增量并写入 `desk.turnSummaries`（保留最近 12 轮）；
  - 在 `AgentCrewDrawer` 对话流底部展示紧凑的回合变更卡，支持一键跳转到 `anchorTimecodeSec` 或切换到 `Diff` 视图。
- **轻量持久化**：
  - 仅在非隔离态将工位元数据（`deskId/title/role/agentId/model/sessionId/turnCount/turnSummaries/queuedPrompts`）原子保存至 `<stateDir>/crew-sessions.json`（受 `DIRECTCUT_CREW_STATE_PATH=none` 屏蔽，隔离测试零读写）。

### 3.3 M3：统一 `Needs You` 收件箱 + 行内回复续跑

- **状态栏极简接入（零宽度膨胀，1280×800 零溢出）**：
  - 不在 `StatusBar` 新增独立宽按钮，而是在既有 `statusbar-byoa` 芯片内叠加紧凑红点计数徽章 `statusbar-crew-inbox-badge`（仅当 `inboxCount > 0` 时显示），点击徽章直接展开 `CrewInboxPopover`（同时支持从 `AgentCrewDrawer` 顶部切换打开）。
- **收件箱卡片交互（`CrewInboxPopover.tsx`）**：
  - 顶部带实时搜索过滤框（`input-crew-inbox-search`，支持 `Ctrl+F` 聚焦）；
  - 聚合三类待办并按紧急度排序：`needs_you`（含 Spend Desk 审批）> `memory_proposal`（待确认记忆）> `open_note`（未派发画面批注）；
  - **`needs_you` 卡片行内回复**：内嵌单行输入框 + `回复并继续` / `批准` / `拒绝` 按钮。
- **真回复续跑（`AgentCrewManager.resolveNeedsYou` 升级）**：
  - 签名扩展：`resolveNeedsYou(deskId, approved, replyText?, projectSummary?)`；
  - 记录导演决策后，若 `replyText?.trim()` 非空或 `approved === true && opts?.autoContinue !== false`：
    - 构造续跑指令 `[Director Decision: APPROVED/DECLINED] <replyText>`，在非 `dryRun` 下直接走 `sendPrompt(deskId, followUp, projectSummary)` 唤醒工位继续干活（有 `sessionId` 时无损续聊）。

### 3.4 M4：双层导演工作记忆 `CREW_MEMORY.md`

- **独立轻量存储模块（`apps/desktop/src/main/studio/crewMemoryStore.ts`）**：
  - 纯 Node 22 零 Electron 依赖（可直接单测），支持：
    - 全局文件路径：`<appData>/DirectCut/CREW_MEMORY.md`（可通过 `DIRECTCUT_CREW_MEMORY_DIR` 覆盖，设为 `none` 进入纯内存隔离态）；
    - 项目级文件路径：当前打开工程所在目录（或 `<workspaceDir>/.directcut/CREW_MEMORY.md`）；
  - 提供 `getSnapshot()`、`save(scope, content)`、`propose(scope, entry, meta)`、`acceptProposal(proposalId)`（原子追加条目并去重）、`rejectProposal(proposalId)` 与 `formatForPrompt(maxChars = 2400)`；
- **注入与确认门禁**：
  - `AgentCrewManager.buildDeskPrompt()` 自动拼接 `crewMemoryStore.formatForPrompt(2400)`；
  - Agent 调用 `manage_agent_crew(action="propose_memory", ...)` 仅生成待确认提案进入 `CrewInboxPopover`；只有导演点击「记住」或调用 `save_memory` 才会写入磁盘文件；
  - `AgentCrewDrawer` 增加第 4 页签 **`记忆（Memory）`**（`crew-tab-memory`），支持切换「全局记忆 / 项目记忆」直接编辑 Markdown 并保存。

---

## 4. SSOT MCP 零膨胀扩展契约（维持 `146` 工具）

仅扩展既有 2 个 `system` 分组工具的参数枚举，**不新增工具编号**（总计保持 `146` 工具 / `5` 分组 / `9` Resources / `14` 别名，`Edit-Only` 维持 `104` 工具）：

1. **`#138 manage_agent_crew` 新增 `action`**：
   - `queue_prompt`（`desk_id`, `prompt`, `note_ids?`）
   - `flush_queue`（`desk_id`）
   - `clear_queue`（`desk_id`, `queue_id?`）
   - `reply_needs_you`（`desk_id`, `approved?`, `reply_text?`, `auto_continue?`）
   - `list_inbox`（返回统一 `CrewInboxItem[]`）
   - `get_memory` / `propose_memory` / `save_memory`（`scope`, `content`/`entry`, `proposal_id?`, `accept?`）
2. **`#139 manage_director_notes` 扩展 `add` 参数**：
   - `annotations`（数组：`{ kind, x1, y1, x2, y2, color? }`）
   - `roi`（对象：`{ x, y, w, h }`）
   - 保持 `frame_data_url` 兼容并在返回体追加 `annotatedFramePath` 与归一化 `roi`。

---

## 5. 不变量与验收门禁

1. **零新增依赖**：`apps/desktop/package.json` `dependencies` 零增项。
2. **隔离零污染**：`DIRECTCUT_CREW_STATE_PATH=none` 与 `DIRECTCUT_CREW_MEMORY_DIR=none` 下零磁盘读写、零 Tela 探测。
3. **100% AI 可控**：上述 4 大模块全部覆盖至 `schemas/mcp-tools.ssot.json`、`scripts/mcp-e2e-selftest.mjs` 与 `agentCrewAndNotes.test.ts`。
4. **界面零退化**：`check-studio-i18n`（0 硬编码中文/0 功能 emoji）、`check-testid-conflicts`（0 冲突）、`M09` 四主题对比度、`M12` `1280×800` 零溢出与 `M24` 专项 CDP 点击级 E2E 全部通过。
