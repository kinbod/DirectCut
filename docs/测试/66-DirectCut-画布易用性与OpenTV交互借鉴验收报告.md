# DirectCut 画布易用性与 OpenTV 交互借鉴验收报告

> **日期**：2026-12-25<br>
> **版本**：DirectCut v2.11.0<br>
> **范围**：创作页无限画布的缩放、视图定位、输入模式、快捷键、焦点恢复与内置操作指南<br>
> **架构说明**：[17-DirectCut 对标 OpenTV 新一代流式创作画布架构设计](../模块设计/17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md)

## 1. 参考来源与落地范围

参考 [`nexu-io/opentv`](https://github.com/nexu-io/opentv) 提交 [`ad7e543156deed983d6ecafd0302546b217c4f0e`](https://github.com/nexu-io/opentv/tree/ad7e543156deed983d6ecafd0302546b217c4f0e) 中的 `CanvasWorkspace.tsx`、`CanvasBottomBar.tsx`、`MultiSelectBar.tsx` 和 `CanvasContextMenu.tsx`，重点吸收直接缩放、明确选择输入设备、键盘导航和失焦恢复等交互。

DirectCut 继续使用既有 DOM/SVG 画布、节点图状态、多选、快速连线、小地图、撤销／重做和 MCP 同步路径。本轮没有新增 MCP 工具，SSOT 保持 `148` 个主工具。

## 2. 实际改进

| 交互 | 落地行为 |
|---|---|
| 缩放面板 | 点击底栏百分比打开面板；支持 `25%–220%` 滑杆和 `50/75/100/125/150/200%` 预设，缩放保持视口中心锚点 |
| 键盘缩放 | `0` 恢复 `100%`；`Ctrl/⌘+0` 适配全部；`Ctrl/⌘+=`／`Ctrl/⌘+-` 连续缩放 |
| 选中节点定位 | `Shift+F` 或缩放菜单中的“适配所选节点”聚焦当前选择；`Ctrl+1–6` 保留给工作台切换 |
| 输入模式 | 通过菜单明确选择 `自动 / 鼠标 / 触控板`，显示当前项，并写入 `directcut.canvas.inputMode` 持久化 |
| 输入与焦点保护 | 输入法合成时跳过画布快捷键；窗口失焦时清除 Space 临时平移状态 |
| 内置指南 | 底栏帮助按钮展示导航、缩放、连线和选择快捷键；支持外部点击、关闭按钮和 Escape 关闭 |
| 小视口与可访问性 | 菜单具备可访问名称、展开状态和选中状态；限制帮助面板尺寸并支持纵向滚动 |

主要实现位于：

- [`CanvasStudioView.tsx`](../../apps/desktop/src/renderer/src/studio/components/CanvasStudioView.tsx)：快捷键、输入模式持久化、焦点恢复和视图回调。
- [`CanvasFloatingBars.tsx`](../../apps/desktop/src/renderer/src/studio/components/canvas/CanvasFloatingBars.tsx)：缩放、输入模式与帮助面板，以及统一关闭逻辑。
- [`studio-workbenches-b.css`](../../apps/desktop/src/renderer/src/studio/styles/studio-workbenches-b.css)：菜单布局、焦点样式、小视口尺寸与滚动约束。
- [`i18nStudio.ts`](../../apps/desktop/src/renderer/src/i18nStudio.ts)：中英文新增文案，其他语言沿用既有英文回退策略。

## 3. 真实点击级回归

在既有 `M15_opentv_canvas_v2_dock_quickconnect_and_bars` 内扩展断言，测试总数保持不变。通过真实 Electron CDP 点击和键盘事件验证：

1. 打开缩放菜单并点击 `125%`，百分比显示为 `125%`；普通 `0` 恢复 `100%`，`Ctrl+=` 放大至 `110%`。
2. `Ctrl+0` 后所有镜头卡片均位于画布视口内。
3. 在 `1280×800` 视口打开四段操作指南，面板完全位于窗口内，底栏横向溢出为 `0`；Escape 成功关闭。
4. 重新选择镜头节点后，`Shift+F` 将选中卡片完整适配到视口。
5. 仅发送 Space `keydown` 后进入平移；模拟窗口 `blur` 后 `is-pan-tool` 被清除。
6. 输入模式菜单包含三项；选择 `mouse` 后 localStorage 为 `mouse`，恢复 `auto` 后为 `auto`，菜单均正常关闭。
7. 既有浮动参数坞、`@` 引用、快速连线、多子画布、撤销／重做、风格预设和运行前检查继续通过。

最终 M15 实测摘要：

```text
zoom125=true reset100=true ctrlPlus=true(110) fitAll=true
help={"visible":true,"inViewport":true,"barOverflow":0} helpClosed=true
fitSelection=true spacePan=true blurClear=true
inputMenu=true mouse=true auto=true undoRedo=true presets=true reviewModal=true
```

### M28 唯一失败项处理

第一轮完整 UI 为 `53/54`：M28 的第二隔离实例在等待 `task-filter-download` 可点击时超时。该按钮由展开后的任务中心渲染。测试流程现已补充首启引导关闭、任务中心 `aria-expanded=true` 确认、下载分类 `aria-selected=true` 确认，以及失败时的真实 DOM 状态诊断。

第二轮 M28 为 `core=true download=true`，真实导出取消、失败定位、空分类记录、本地下载暂停／继续、校验失败、重试、取消和模型设置定位均通过。完整 UI 最终为 **54/54**，且 **`exceptions=0 consoleErrors=0`**。

## 4. 最终验收矩阵

| 门禁 | 实测结果 |
|---|---|
| `node --check scripts/ui-e2e-selftest.mjs` | 通过 |
| `pnpm test:unit` | **220/220**，`65` 个 suites，`0 failed` |
| `pnpm typecheck` | 主进程与 Renderer TypeScript 检查通过 |
| `pnpm build` | Electron 主进程、preload 与 Renderer 生产构建通过 |
| SSOT `codegen --check --strict-cpp` | **148/148**，`v2.11.0`，`ssot_full_driven=true`，SHA-256 前缀 `ba721e6dbaeb` |
| `check-studio-i18n` | 扫描 `68` 个文件，硬编码中文 `0`，功能 emoji `0` |
| `check-testid-conflicts` | 扫描 `172` 个文件，`1117` 个静态 testid，冲突 `0` |
| `pnpm mcp:check` | **148 tools / 5 groups / 9 resources / 14 aliases** |
| `pnpm test:mcp:full` | **128/128**，`called=148/148 missing=none`，`MCP SELFTEST OK` |
| `pnpm test:ui` | **54/54**，`225.11s`，`exceptions=0 consoleErrors=0`，`UI E2E SELFTEST OK` |

Windows 环境通过 `npx pnpm --config.verify-deps-before-run=false` 执行对应 pnpm 脚本；CDP 与完整 MCP 使用 Node 22。全部 UI 实例使用独立用户目录、缓存与端口，测试结束后回收。
