# DirectCut 剪辑检查器与声音任务闭环验收报告

> **日期**：2026-12-24<br>
> **版本**：DirectCut v2.10.0<br>
> **范围**：任务式 UI 改版批次 E 首轮；多选上下文检查器、片段生成式编辑入口、音乐／配音任务归并与现有音频送回时间线<br>
> **结论**：本轮全部已执行门禁通过；完整时间线版本替换和声音资产版本管理不属于本轮完成范围<br>
> **上游文档**：[26 号实施与交接计划](../计划/26-DirectCut-任务式UI与创作闭环优化实施及Agent交接计划.md)、[32 号信息架构与组件清单](../模块设计/32-DirectCut-六页面任务式信息架构与组件改造清单.md)

---

## 1. 验收边界

本报告覆盖以下本体改动：

1. 时间线多选后，检查器显示真实选中数量、视频／音频／其他类型分布和共同速度；选中内容可变速时，可一次应用统一速度。
2. 锁定轨道、定格片段、非音视频或失效选择不会被误判为可批量变速。
3. 单视频片段属性菜单新增“AI 延长”和“重配／重拍”入口，复用现有生成式编辑对话框、ETA 与既有 `timeline_generative_edit` 执行链。
4. 仅剪辑模式隐藏上述 AI 入口，继续只暴露首页／剪辑／交付和 105 个工具，并保持零 Tela 探测。
5. 声音页以共享任务页签连接音乐制作、配音与声纹；音乐页签可直接打开既有分轨抽屉。
6. 配音工作台可显示最近生成文件或参考音频槽中的现有文件，支持定位文件并真实导入、追加到当前时间线后进入剪辑。

本轮多选共有属性先落地统一速度，其他属性继续沿用现有分类编辑器；完整时间线版本替换和冲突处理仍属于 Phase 2。声音内部任务先完成音乐、配音和分轨入口归并，完整声音资产版本管理按后续工作包推进。

## 2. 实现与架构

### 2.1 多选上下文检查器

- 新增 `studio/editSelectionModel.ts`，只读汇总当前 `Project` 与真实 `selectedClipIds`，输出数量、类型分布、共同速度和 `canRetimeAll`。
- `InspectorPane.tsx` 在多选时显示 `selection-context-panel`；速度输入区分共同值和多个不同值，并通过既有 `onRetimeClips` 批量写入全部选中片段。
- 批量可用性由每个选中片段的 `clipPlaysSource` 与轨道锁定状态共同决定，不在界面复制一套可编辑状态。
- 新增 `data-selection-count`、`data-can-retime` 和稳定操作标识，供真实渲染与点击级断言使用。

### 2.2 选中片段的生成式入口

- 单视频片段的既有属性菜单增加延长和重配／重拍入口；锁定轨道上的按钮禁用，多选时不伪装成单片段操作。
- `App.tsx` 提取共享 `openTimelineGenerative`，同时供既有上下文菜单和新检查器入口使用，继续复用 `TimelineGenerativeModal`、本地 ETA、生成结果与 Take 应用路径。
- 仅剪辑模式不传入生成式入口回调，菜单不渲染 AI 操作；既有懒加载边界保持不变。

### 2.3 声音任务与输出

- 新增 `studio/components/SoundTaskTabs.tsx`，统一音乐、配音和分轨入口的文案、激活语义与测试标识。
- `MusicStage.tsx` 接入音乐／配音切换及既有 `MusicPostDrawer` 分轨页；`VoiceStudioView.tsx` 提供返回音乐的同构入口；`AssetsStage.tsx` 保留配音深链并完成共享回调接线。
- 配音输出条使用 `lastWavPath || refAudioPath.trim()` 选择当前真实文件，既有生成结果优先；无文件时不显示输出操作。
- `App.tsx` 提取共享 `importAudioToTimeline`，顺序执行既有 `importFiles`、`appendAssetToTimeline` 和剪辑时间线导航。音乐与配音输出共用该链路，不新增音频导入或时间线平行实现。
- 新增双语文案及 `studio-workbenches-b.css` 响应式布局，窄视口下多选速度操作和输出路径可换行或省略显示。

## 3. 自动化覆盖

### 3.1 新增选择模型单测

`studio/__tests__/editSelectionModel.test.ts` 新增 3 项，并加入 `apps/desktop/package.json` 的 `test:unit`：

1. 混合视频／音频／其他类型的数量统计，以及不同速度时共同速度为空。
2. 相同速度的音视频可批量变速；轨道锁定或定格后立即禁用。
3. 不存在或已经失效的选择 ID 返回空汇总。

### 3.2 M30 点击级专项

M30 使用真实工程和现有 MCP 桥接完成以下路径：

- 通过既有 `set_ui_state(selected_clip_id)` 选中首片段，以 `playback(action=seek)` 定位第二片段，再发送带 Ctrl 修饰键的真实 CDP 鼠标点击。
- 以 `get_workspace_state().ui.selected_clip_id` 核对第二片段确实成为主选中对象，同时要求多选面板计数为 2 且允许变速。
- 在 1280×800 下检查文档、多选面板与检查器横向溢出；对两条指定片段执行 1.25× 和 1× 的真实批量变速往返。
- 恢复到一个未锁定视频片段，从属性菜单分别打开“延长”和“重配／重拍”既有对话框，核对动作类型、dry-run 控件和 Escape 关闭。
- 从音乐任务页签打开分轨抽屉，再切换到配音；把仓库中真实存在的 `samples/audio-library/ui_success_sparkle.ogg` 填入参考音频槽，从输出条送回时间线。
- 最终通过 `list_media` 验证真实音频资产，再通过 `get_project` 验证新时间线片段以相同 ID 引用该资产。

### 3.3 共享回归

- M10 在独立 `DIRECTCUT_EDIT_ONLY=1` 进程中使用受支持的单选接口打开片段属性菜单，断言 AI 延长与重配入口均不存在。
- 既有 M18 继续覆盖时间线上下文菜单的生成式编辑入口；M20／M21／M23 覆盖音乐、配音和独立音乐工作台；M26 覆盖旧音乐入口；M28／M29 覆盖共享任务中心和创作上时间线。
- 测试脚本不再调用未登记的 `select_clips`，既有单选准备路径统一改用 `set_ui_state`。

## 4. 最终实测结果

| 门禁 | 最终结果 |
|---|---|
| SSOT 严格同步 | `148/148`，`ssot_full_driven=true`，Hash `b4a8f58ba306` 未变 |
| 协议静态探活 | `148 tools, 5 groups, 9 resources, 14 aliases` |
| Studio 文案 | 扫描 67 个文件，硬编码中文 0、功能 emoji 0 |
| 测试标识 | 扫描 170 个文件，1090 个唯一静态值，冲突 0 |
| 前端单元测试 | **216/216 通过**，64 suites，失败／取消／跳过均为 0 |
| Node／Web 类型检查 | 两套 TypeScript 配置均无错误 |
| 生产构建 | 成功，Renderer 220 个模块；仅有既有 chunk 循环和动态／静态导入警告 |
| HTTP MCP E2E | **125/125 通过**，`called=148/148 missing=none`，40.68 秒 |
| CDP 点击级 UI | **53/53 通过**，208.26 秒，`exceptions=0 consoleErrors=0` |
| E2E 脚本语法 | `node --check scripts/ui-e2e-selftest.mjs` 通过 |
| 文档与差异格式 | 237 份 Markdown、1310 个本地链接、0 死链；`git diff --check` 通过 |

M30 最终实测：

```text
M30_selection_generative_entry_and_sound_output — PASS
selection=2
speed=true/true
overflow={"document":0,"panel":0,"inspector":0}
generative=true/true
sound=true/true/true
output=true/true
```

最终汇总：

```text
# tests 216
# suites 64
# pass 216
# fail 0

MCP.100pct_all_148_tools_called_and_passed — called=148/148 missing=none
=== MCP E2E Self-Test Summary: 125 passed, 0 failed (40.68s) ===
MCP SELFTEST OK

=== UI E2E Self-Test Summary: 53 passed, 0 failed (208.26s) ===
UI E2E SELFTEST OK
UI.11_zero_console_errors_and_uncaught_exceptions — exceptions=0 consoleErrors=0
```

## 5. 实际执行命令

完整测试使用真实 Node 22，重型单测、MCP 和 UI 串行执行：

```bash
npx --yes --package node@22 node scripts/codegen-mcp-schema.mjs --check --strict-cpp
npx --yes --package node@22 node scripts/check-mcp.mjs
npx --yes --package node@22 node scripts/check-studio-i18n.mjs
npx --yes --package node@22 node scripts/check-testid-conflicts.mjs
npx --yes pnpm --config.verify-deps-before-run=false --dir apps/desktop typecheck
npx --yes pnpm --config.verify-deps-before-run=false --dir apps/desktop build
npx --yes --package node@22 node scripts/mcp-e2e-selftest.mjs
node --check scripts/ui-e2e-selftest.mjs
npx --yes --package node@22 node scripts/ui-e2e-selftest.mjs
```

完整单测在 `apps/desktop` 目录执行：

```bash
npx --yes --package node@22 node -e "const {spawnSync}=require('child_process'),p=require('path');const script=require('./package.json').scripts['test:unit'];const args=script.replace(/^node\s+/,'').split(/\s+/);const env={...process.env,PATH:p.dirname(process.execPath)+p.delimiter+process.env.PATH};const r=spawnSync(process.execPath,args,{stdio:'inherit',env});process.exit(r.status??1)"
```

配音输出另用临时隔离 CDP 入口独立复验：原生 `.ogg` 探测成功，按钮进入可见时间线，`list_media` 返回真实素材，新片段的 `asset_id` 与素材 ID 一致。临时调试文件及其实例已清理；最终结论来自上述完整 UI 53/53，而非只依赖专项入口。

## 6. 测试观察与处理

1. 初版测试调用了不存在的 `select_clips`，已改为受支持的 `set_ui_state`；M30 的第二片段通过真实 Ctrl＋鼠标点击加入选择，并用 `get_workspace_state` 核对主选中 ID，未新增平行 MCP 工具或伪造状态。
2. MCP `get_project` 的片段轨道字段是 `track`，轨道数组是 `tracks`；速度为 1 时原生响应会省略 `speed`，断言按默认值 1 处理。批量目标可能是音频，因此生成式编辑检查显式恢复到一个未锁定的视频片段。
3. 时间线保活意味着隐藏画布仍可能存在于 DOM；送回时间线后必须同时要求画布宽度和高度大于 0。素材断言使用 `list_media`，片段引用断言使用 `get_project`，避免把不存在的 `get_project.assets` 当成契约。
4. 过程中两次既有 `Page.captureScreenshot` 在 M13 前或 UI.18 附近出现 30 秒 CDP 超时；未删除截图或放宽断言。最终完整运行包含全部真实像素检查并 53/53 通过。用户已打开的桌面窗口未被终止或修改。
5. 本轮完整单测一次通过 216/216，未出现此前偶发的 Tela `.part` 固定等待失败。

## 7. 未执行项与原因

本批次未修改 `native/`、色彩／编解码、渲染性能、图标资源或发版流程，因此未重跑：

- `pnpm selftest` 与 `pnpm studio:selftest`；
- `pnpm format-check` 与 `pnpm bench`；
- `node scripts/make-icon.mjs --check` 与 `pnpm release:dry-run`。

本轮执行常规全量 HTTP MCP；未因 UI 入口组合而额外宣称完成编码／渲染专用的 `test:mcp:full`，也未启动真实远端或 GPU 生成任务。

## 8. 遗留事项与下一批入口

1. 多选检查器本轮只统一速度；其他共有属性、跨类型编辑冲突和更完整的无选中／轨道／字幕信息架构可继续深化。
2. 延长／重配入口已连接既有对话框和执行链；时间线版本替换、属性保留说明与冲突处理仍属于 Phase 2。
3. 声音内部已完成音乐、配音和分轨入口首轮归并；完整声音资产版本视图、全部输出类型的统一血缘与批量失败恢复仍待后续实施。
4. 四主题现有采样最低值为 2.61／2.73／2.91／2.91，本报告不将其表述为全部文本通过 WCAG AA。

**下一批入口**：批次 F 交付页，优先实施用途预设、白话 QA、预演修复与输出摘要，复用批次 C 的任务中心和真实错误解释。

## 9. 交付状态

- 改动存在于 DirectCut 本体 `apps/desktop` 与既有 UI／单元测试。
- 文档已回写实施状态并纳入索引。
- 未提交、未推送代码；既有未提交改动和调试产物未被回滚或清理。
