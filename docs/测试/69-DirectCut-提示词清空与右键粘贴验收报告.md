# DirectCut 提示词清空与右键粘贴验收报告

> **日期**：2026-12-25<br>
> **版本**：DirectCut v2.11.0<br>
> **范围**：提示词与 AI 创作指令输入框的清空、文本剪贴板读取、右键粘贴、选区替换与保存链路

## 1. 交付内容

新增共享 [`PromptInput.tsx`](../../apps/desktop/src/renderer/src/components/PromptInput.tsx) 与 [`PromptInput.css`](../../apps/desktop/src/renderer/src/components/PromptInput.css)，提供 `PromptTextarea` 和 `PromptTextInput` 两种类型：

- 输入非空且可编辑时，右上角显示 `×` 清空按钮，具备中／英文可访问名称。
- 右键打开“粘贴”菜单，从真实系统文本剪贴板读取内容。
- 按原选区替换文本；粘贴后恢复输入焦点和光标位置。
- 支持中文输入法、正常 Ctrl+V、原有 `@` 引用、Enter／Ctrl+Enter 和保存回调。
- 禁用状态不显示清空操作，也不打开粘贴菜单。
- 剪贴板读取失败时显示白话状态，不写入内容。

共接入 **25 个提示词／创作指令输入位置**，包括：

- 画布 `@` 参数坞、节点检查器、镜头视觉检查器、时间线原地生成。
- 生图、3D 编译、互动节点、短剧改编、群演编译／替换／补充说明。
- 模板 Remix、音乐灵感与风格、声音克隆／情绪提示。
- Agent 指令、Agent 记忆、导演批注、待办行内回复。
- Magic Bar 与命令面板中的 AI 输入。

未改动搜索、文件名、文件路径选择、纯歌词、ABC 源码等非提示词字段的语义。

## 2. 剪贴板桥接

沿用 Electron 已有 `clipboard:write` 路径，新增只读 `clipboard:read`：

- 主进程 [`index.ts`](../../apps/desktop/src/main/index.ts) 调用 `clipboard.readText()`。
- preload [`index.ts`](../../apps/desktop/src/preload/index.ts) 暴露 `directStudio.readText()`。
- [`index.d.ts`](../../apps/desktop/src/preload/index.d.ts) 与 [`studioBridgeTypes.ts`](../../apps/desktop/src/renderer/src/studio/studioBridgeTypes.ts) 同步声明。
- 剪贴板内容只在用户主动选择粘贴后写入当前输入框；无新增 MCP 工具，SSOT 总数保持 `148`。

## 3. 实际修复的问题

1. **检查器输入被旧值覆盖**：`CanvasStudioView` 的表单初始化 effect 原先依赖每次渲染都变化的翻译函数。现改为只随节点、镜头和语言变化，不再在输入时重置草稿。
2. **右键菜单偏移**：固定定位菜单遇到带 transform 的参数坞会以其为包含块。现通过 `createPortal` 挂载到 `document.body`，按真实视口坐标约束位置。
3. **右键后选区丢失**：Windows 右键可能先把光标移到点击位置。现于右键按下阶段保存原选区，并在选择粘贴后按该选区替换。
4. **旧快照覆盖草稿**：`NodeParamDock` 对同一节点存在未保存修改时跳过外部表单重置，避免粘贴结果被旧原生快照覆盖。

## 4. 自动化验证

### 4.1 纯函数

新增 [`promptInputModel.test.ts`](../../apps/desktop/src/renderer/src/components/__tests__/promptInputModel.test.ts)，覆盖：

- 光标处插入并保留后缀；
- 中文选区替换；
- 反向选区与越界光标的确定性处理。

### 4.2 真实 Electron UI

`ui-e2e-selftest.mjs` 新增可独立执行的 `--prompt-input-only` 场景，同时纳入完整套件 `M33_prompt_input_clear_context_paste_and_native_save`：

- 清空画布参数坞提示词并确认按钮消失；
- 在 `Start|End` 光标处右键粘贴为 `Start + End`；
- 检查菜单完整位于视口内；
- 通过 `get_studio_state` 确认粘贴与清空均保存到真实镜头；
- 在普通节点检查器输入、清空、右键粘贴，并使用既有“保存节点修改”写回；
- 全流程 `exceptions=0 consoleErrors=0`。

专项实测：**1/1 通过，6.53s**。

## 5. 全栈验收矩阵

| 门禁 | 实测结果 |
|---|---|
| `pnpm typecheck` | 主进程、preload、Renderer 通过 |
| `pnpm build` | 生产构建通过 |
| `pnpm test:unit` | **227/227**，`67` suites，`0 failed` |
| SSOT 严格检查 | **148/148**，SHA-256 前缀 `17bad9fe4c2f` |
| Studio i18n | `71` 文件，硬编码中文 `0`，功能 emoji `0` |
| testid 冲突 | `177` 文件，`1125` 个静态 testid，冲突 `0` |
| 完整 HTTP MCP | **128/128**，`called=148/148 missing=none`，**92.66s** |
| 提示词专项 CDP UI | **1/1**，`0` 异常、`0` 控制台错误 |
| 完整 CDP UI | 最近一次为 `34 passed / 1 failed`：在 M13 双视频同步播放等待超时；提示词专项独立 **1/1** 通过，不能据此宣称完整套件全绿 |

全量单测初次为 `226/227`，失败来自模型下载暂停测试的 `.part` 保留断言；该文件单独运行 **14/14** 通过，完整单测复跑 **227/227** 通过。提示词选区新增测试在两次完整运行中均通过。
