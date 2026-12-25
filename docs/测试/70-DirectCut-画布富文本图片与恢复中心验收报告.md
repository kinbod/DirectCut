# DirectCut 画布富文本、图片粘贴与恢复中心验收报告

> **日期**：2026-12-25<br>
> **版本**：DirectCut v2.12.0<br>
> **范围**：Lexical 行内引用、剪贴板图片入画布、按原因分组的失败恢复中心<br>
> **状态**：DC-F14、DC-F15、DC-F16 三项均已完成单项验收；完整 UI 汇总与剩余 M15 波动见第 5 节

## 1. 交付摘要

本轮没有新增 MCP 工具，SSOT 主工具保持 **148**。三项工作均复用既有 `mutate_canvas_graph`、`update_shot`、`import_asset`、渲染任务队列和历史快照路径。

| 需求 | 实现 | 当前验收状态 |
|---|---|---|
| **DC-F14** | Lexical 引用节点、稳定身份、兼容文本序列化、历史、IME、原子删除、自定义剪贴板与右键粘贴 | **已完成**：`--prompt-input-only` **1/1（9.11s）**，文本粘贴与原生保存均通过 |
| **DC-F15** | PNG／JPEG／WebP 文件粘贴、SHA-256 位图落盘、路径资产去重、横向多图落点、一次 Undo、系统位图只读回退 | **已完成**：`--canvas-image-paste-only` **1/1（7.21s）**，文件与系统位图路径均通过 |
| **DC-F16** | 共享错误解释分类、组标题与镜头列表、逐镜头定位、组重试、全部重试、防重复、Escape 与视口约束 | **已完成**：单元与隔离真实失败任务专项通过 |

## 2. 实现明细

### 2.1 Lexical 行内引用

- 新增 [`PromptMentionNode.tsx`](../../apps/desktop/src/renderer/src/studio/components/canvas/PromptMentionNode.tsx)：内部保存 `PromptMentionRef`，`getTextContent()` 输出兼容的 `@[label]`；chip 可携带缩略图并定位源节点。
- 新增 [`LexicalPromptEditor.tsx`](../../apps/desktop/src/renderer/src/studio/components/canvas/LexicalPromptEditor.tsx)：接入 `PlainTextPlugin`、`HistoryPlugin`、外部受控同步和 IME 守卫。支持 Backspace／Delete 相邻引用原子删除、`Ctrl/⌘+Enter`、@ 菜单键盘导航、清空 Undo、普通文本回退解析与自定义引用剪贴板。
- 新增 [`promptMentionModel.ts`](../../apps/desktop/src/renderer/src/studio/components/canvas/promptMentionModel.ts)：解析旧 `@[名称]`、重名不确定不绑定、序列化内部剪贴板并拒绝异常 payload。
- [`PromptMentionInput.tsx`](../../apps/desktop/src/renderer/src/studio/components/canvas/PromptMentionInput.tsx) 保留上游 chip 条、同名消歧、资产自动绑定、参数坞 dirty 守卫、450ms 防抖保存和原 props。
- 普通非 @ 提示词仍使用共享 `PromptInput`，不把 25 个入口全部替换成富文本。

开发期间定位并修复两个真实同步问题：

1. 外部同步 effect 只依赖稳定 ref，未把 `value` 列入依赖，导致初始编辑区 DOM 为空但按钮数据非空。现在 effect 随实际 `value` 执行，同步只在非合成且外部值不同步时发生。
2. 初始空值被历史插件记录成基线，导致首次清空 Undo 回到空值。现在使用外部历史状态同步当前基线，清空更新通过 `HISTORY_PUSH_TAG` 进入标准撤销栈。

### 2.2 剪贴板图片

- 新增 [`clipboardImageModel.ts`](../../apps/desktop/src/renderer/src/studio/components/canvas/clipboardImageModel.ts)，处理格式过滤、路径规范化、内容哈希、确定文件名和横向比例布局。
- [`CanvasStudioView.tsx`](../../apps/desktop/src/renderer/src/studio/components/CanvasStudioView.tsx) 注册画布 `paste` 监听：跳过输入控件、contenteditable、select、弹窗和其他容器目标；同一时刻只处理一批图片。
- 文件有本地路径时直接复用／导入；无路径位图读取为 data URL，经 `saveDataUrlImage` 保存为 `clipboard_<hash>`，再导入。相同规范化路径和当前批次已导入路径均复用资产 ID。
- 新增只读 `clipboard:read-image` IPC、`directStudio.readImage()` 和三份桥接类型。主进程读取 `clipboard.readImage()`，`isEmpty()` 返回 `null`，非空输出 PNG data URL。
- 多图只执行一次 `onMutateGraph({ addNodes })`，成功后选中新节点并清空边选择，一次 Undo 删除全部新增节点。

**顺带修复的真实入库缺陷**：[`ComposeStage.tsx`](../../apps/desktop/src/renderer/src/stages/ComposeStage.tsx) 原有 `onImportDroppedFile` 发送 `filePath` 并读取 `id`，但原生 `import_asset` 要求 `path` 并返回 `assetId`。现已改为同时提供 `path`／`filePath`、读取 `assetId`／`asset.id`，并在导入前按规范化路径复用资产。修复前图片落盘成功但资产入库为 0；修复后专项通过。

### 2.3 分组恢复中心

- [`canvasInteractionModel.ts`](../../apps/desktop/src/renderer/src/studio/components/canvas/canvasInteractionModel.ts) 的 `groupFailedShotJobs` 复用最新失败过滤和 `explainRenderFailure` 的分类、标题和说明，不复制错误正则。
- [`CanvasRecoveryBar.tsx`](../../apps/desktop/src/renderer/src/studio/components/canvas/CanvasRecoveryBar.tsx) 默认紧凑摘要，展开后显示各组说明、数量、镜头定位按钮、组重试和全部重试。重试期间禁用全部重试按钮，Escape 收起并恢复焦点。
- [`CanvasRecoveryBar.css`](../../apps/desktop/src/renderer/src/studio/components/canvas/CanvasRecoveryBar.css) 限制展开面板最大高度，列表内部滚动。
- 镜头定位改为立即提交目标视口；React Flow `onMoveStart` 只在真实用户拖动事件存在时取消动画。独立测试运行入口改用选中镜头后的参数坞“运行”按钮，避免节点悬浮按钮受适配动画影响。

## 3. 自动化测试覆盖

新增并纳入 `test:unit`：

- `promptMentionModel.test.ts`：**5 项**（旧文本解析、重名不确定不绑定、内部剪贴板恢复身份、暂时缺少候选时保留身份、异常负载拒绝）。
- `clipboardImageModel.test.ts`：**4 项**（格式过滤、Windows／UNC 路径规范化、SHA-256 文件名、横向比例节点）。
- `canvasInteractionModel.test.ts` 新增分组测试：验证同类合并、共享分类标题和“另一镜头最新任务已完成则不再计入”。

UI 脚本提供三个独立入口，并保留在完整套件中：

| 独立入口 | 完整套件对应项 | 范围 |
|---|---|---|
| `--prompt-input-only` | M33 | 清空、Undo、右键选区粘贴、原生保存、引用插入／原子删除、普通检查器 |
| `--canvas-image-paste-only` | M34 | 两个 PNG File、共享资产、选中、一次 Undo |
| `--canvas-recovery-only` | M32（独立隔离实例） | 真实失败渲染、分组、视口、Escape、定位、组重试、全部重试 |

## 4. 已通过的实测

### 4.1 静态、单测与协议

| 门禁 | 实测结果 |
|---|---|
| SSOT `codegen --check --strict-cpp` | **148/148**，`ssot_full_driven=true`，SHA-256 前缀 `5a47ee903cbc` |
| `check-mcp` | **PASS**：148 tools、5 groups、9 resources、14 aliases |
| Studio i18n | **75** 文件，硬编码中文 `0`，功能 emoji `0` |
| testid 冲突 | **181** 文件，**1128** 个静态 testid，冲突 `0` |
| `test:unit` | **237/237**，`69` suites，`0 failed` |
| C++20 `selftest`／`studio:selftest` | **353/353**（`SELFTEST OK`）／**62/62**（`STUDIO SELFTEST OK`），均 `0 failed` |
| `typecheck` | 主进程、preload、Renderer 通过 |
| `build` | 最新生产构建通过 |
| 全量 HTTP MCP | **128/128**，`called=148/148 missing=none`，**43.53s**（`serverInfo.version=2.12.0`） |

### 4.2 真实 Electron 专项

- **图片文件与系统位图粘贴：最新扩充场景 1/1 通过，7.21s**。先通过右键菜单把 `paste_seed_script` 放入画布内部节点剪贴板，再合成两个真实 PNG 字节 File 触发 `paste`。结果只产生 2 个新 `scene` 节点，内部 seed 未重复；两节点共享同一 `refId`，资产库只新增 1 个资产，2 个节点都被选中。执行一次 Undo 后两节点全部消失；随后 `Ctrl+V` 内部兜底仍能复制出 1 个 script 节点。再用临时 Electron 主进程通过 `nativeImage` 写入系统剪贴板并保持进程存活，发出无文本、无文件附件的 `paste` 事件，`directStudio.readImage()` 返回非空 PNG data URL，并自动落成一个新 `scene` 节点。结束后恢复原文本剪贴板，全流程 `errors=0/0`。

内部剪贴板与图片同时存在时还修复了一个快捷键冲突：原实现 keydown 阶段直接执行内部节点粘贴并 `preventDefault`，会阻止图片 `paste`。现改为 120ms 延迟兜底，真实 `paste` 事件先执行并清除兜底；效果清理曾随图状态变化取消该定时器，已改为仅在组件卸载时清理。
- **失败恢复中心：连续两次 1/1 通过，分别为 5.68s、5.81s**。两次均验证：
  - 初始恢复条为紧凑模式，展开后 1 个分组和 1 个镜头定位按钮；
  - 展开面板完整位于 `1280×800` 画布视口内；
  - Escape 收起且焦点回到 `btn-canvas-recovery-toggle`；
  - 定位后节点选中、参数坞出现、节点在视口内且视口位置发生变化；
  - 组重试产生第 2 个任务 ID，全部重试产生第 3 个任务 ID，任务计数严格为 `2`、`3`；
  - 独立实例 `runtimeErrors=[]`。
- **提示词专项最终通过：1/1，9.11s**。结果为 `clear=true undo=true menu=true paste=true native=true/true mention=true/true inspector=true/true/true errors=0/0`，覆盖参数坞和普通检查器的清空、Undo、选区右键粘贴与原生保存，以及引用 chip 插入和原子删除。首次遇到 `Sta + rtEnd` 是测试在 `Input.insertText` 后立即发送 Home／方向键、早于 Lexical 状态提交所致；加入 300ms 稳定等待后按预期得到 `Start + End`，不修改生产代码或断言内容。

## 5. 历史环境阻塞与完整 UI 结果

### 5.1 Windows 剪贴板服务历史阻塞（已恢复并复测通过）

**最终复测结论**：宿主机剪贴板随后恢复，文本粘贴与 `nativeImage` 系统位图回退均已实测通过，对应 `DC-F14` 和 `DC-F15` 已全部标记为已完成。以下保留恢复前的故障证据，不再代表当前未验收状态。

在隔离 DirectCut 中多次执行：

```text
written = true
await window.directStudio.readText() = ''
```

写入通道包括 `studio:copy-text` 与 `clipboard:write`，均返回成功；轮询 3 秒读取仍为空。绕过 Electron 直接执行 Windows PowerShell：

```powershell
Set-Clipboard -Value "clipboard probe"
Get-Clipboard -Raw
```

两者同样返回 `ExternalException`（剪贴板打开失败类系统错误，输出为系统本地编码文本）。因此阻塞位于宿主机剪贴板服务或外部占用，不是当前编辑器粘贴命令。

恢复前受影响的是系统文本右键粘贴与系统位图回退。服务恢复后已分别用 `--prompt-input-only`（9.11s）和带临时 Electron `nativeImage` fixture 的 `--canvas-image-paste-only`（7.21s）复测通过，无伪造剪贴板返回值或跳过断言。

### 5.2 最新一次完整 UI 汇总（v2.12.0）

v2.12.0 最近一次完整运行结果为 **56 passed / 1 failed（254.12s）**，覆盖到最后的 M33、M34、M32 和 UI.11：

- **唯一失败：M15**。本轮夹具离开画布未按预期完成重挂载，`m15InteractionPrep` 的新增节点未进入当前 DOM；后续多项依赖这些节点的断言随之失败。其他运行中 M15 曾完整通过并进入 M16，也存在端口菜单、子图复制或适配高度的时序波动，属于尚未根治的画布交互稳定性问题。
- **M33 通过**：`clear=true undo=true menu=true paste=true native=true/true mention=true/true inspector=true/true/true errors=0/0`。
- **M34 通过（含系统位图）**：`nodes=2 sharedAsset=true newAssets=1 selected=2 imageUndo=true internalCtrlV=true nativeBitmap=true(...)`，`errors=0/0`。
- **M32 通过**：真实失败任务分组、定位、组重试和全部重试通过，`runtimeErrors=[]`。
- **`UI.11` 通过**：`exceptions=0 consoleErrors=0`。
- 其他 M01–M14、M16–M31（含 M28、M29、M30）均通过，M13 双视频锁帧 `playDiff=0.0099s`。

因此本轮三项增强在独立专项和完整套件对应断言中都通过；完整套件未全绿的唯一原因是既有 M15 波动。

## 6. 当前结论

- **`DC-F14`、`DC-F15`、`DC-F16` 全部标记为已完成**：单元、真实 Electron 专项与完整套件内对应断言均通过。
- 完整 UI 尚未全绿（`56/1`），剩余失败为 M15 夹具加载与后续交互稳定性，本报告不宣称全套通过。
