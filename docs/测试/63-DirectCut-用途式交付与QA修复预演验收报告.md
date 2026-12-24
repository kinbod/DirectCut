# DirectCut 用途式交付与 QA 修复预演验收报告

> **日期**：2026-12-24<br>
> **版本**：DirectCut v2.10.0<br>
> **范围**：任务式 UI 改版批次 F 首轮；用途预设、输出摘要、白话 QA、修复预演与真实交付记录<br>
> **结论**：本轮全部已执行门禁通过；自定义预设、多序列批量交付、快照 Diff 和逐项独立接受修复不在本轮完成范围<br>
> **上游文档**：[26 号实施与交接计划](../计划/26-DirectCut-任务式UI与创作闭环优化实施及Agent交接计划.md)、[32 号信息架构与组件清单](../模块设计/32-DirectCut-六页面任务式信息架构与组件改造清单.md)

---

## 1. 验收边界

本报告证明以下本体改动真实落地并通过回归：

1. 交付页先选择横屏发布、9:16 竖屏、ProRes HDR 母版或 FCPXML 交换用途；每种用途直接驱动既有格式、画幅、编码、色彩和响度参数。
2. 高级格式与编码在交付页默认折叠，展开后仍可访问全部旧控件；既有 UI.18 的 AV1／AV1 10-bit 与 4K60 回归继续通过。
3. 执行前摘要显示当前工程、片段数、有效时长、输出格式与规格、预估体积、真实目标路径和新建／覆盖行为；入出点选择前移到摘要。
4. QA 首层用白话说明可以交付、需要复核或暂不建议交付，并区分阻断与警告；原始错误码、技术消息、指标和接触表进入可展开详情。
5. QA 结果绑定目标文件与检查参数签名，文件或参数变化后保留旧结果但明确要求复检；有时间码的问题可返回剪辑时间线。
6. 修复面板必须先完成当前文件与目标分数对应的 dry-run，才能正式执行；预演显示逐项计划、前后分数和“未修改工程”说明。
7. 最近交付记录读取真实导出队列，显示状态、格式、尺寸、体积、耗时与错误；完成项通过 `statFiles` 检查真实文件，缺失项禁用定位按钮。

本轮没有新增平行 MCP 工具、导出引擎、QA 引擎或交付数据库。

## 2. 实现与架构

### 2.1 用途与输出摘要

- `ExportModal.tsx` 为既有四种 `ExportPlatformPreset` 增加用途说明、选中语义和真实参数映射。
- 选择用途会清除上一次 4K60 帧率覆盖，避免界面已切换预设而导出仍沿用旧覆盖。
- 新增共享 `DeliverySummaryCard`，嵌入交付页与旧导出弹窗读取同一组 React 导出状态，不复制配置。
- 高级编码区使用原生 `<details>`；范围、时长和输出位置在摘要中持续可见。

### 2.2 白话 QA 与结果新鲜度

- 新增 `studio/deliveryModel.ts`，统一原始 QA 严重度、分数、指标、时间码、证据与目标文件字段。
- `summarizeDeliveryQa` 输出阻断数、警告数、`ready / review / blocked` 状态和首个主要问题。
- `deliveryQaConfigSignature` 绑定目标路径、宽高、帧率和目标响度；`isDeliveryQaCurrent` 防止把旧结果冒充当前设置结果。
- `DeliveryQaCard` 在共享 `DeliveryPanels.tsx` 中实现，两个出口共用同一套白话标题、问题列表、技术详情和定位行为。
- 正在排队或运行的输出不会提前开放 QA；对应任务完成后才使用真实输出路径。

### 2.3 修复预演与桌面路由修正

- `ForensicQaPanel.tsx` 在 `defaultPath` 更新时同步当前文件；路径或目标分数变化会清空旧报告与预演。
- 正式修复按钮在匹配 dry-run 之前禁用；执行期间锁定文件和目标分数，异常转化为面板错误而不是未处理 Promise。
- dry-run 显示计划数、逐项工具与状态、修复前／当前分数；正式执行后显示真实复检结果、逐项状态和剩余人工项。
- 修复执行仍由既有 `ForensicRepairManager` 负责，不可自动修复项继续进入导演待办。

本轮实测并修复了一个真实路由问题：桌面 `mcp:call-tool` 此前没有拦截 `forensic_qa_repair`，导致组件收到原生只读计划的 `dry_run + plannedFixes` 精简字段，而组件期待桌面管理器的完整执行结果。`apps/desktop/src/main/index.ts` 现已把该工具交给现有桌面管理器，预演和正式执行共享完整契约；原生无头只读行为保持不变。

### 2.4 真实交付记录

- `App.tsx` 将既有 `exportJobs` 同时传给 `DeliverStage` 与 `AppModalsHost`，交付页和旧弹窗共享同一真实队列。
- `DeliveryHistoryCard` 对任务按 `createdAt` 排序、按 `jobId` 去重并限制首层数量，不新增第二份任务仓库。
- 完成项通过现有 `statFiles` 核验路径、存在性和实际字节数；核验中时明确显示待确认，缺失时禁止定位。
- 活跃任务继续进入批次 C 的任务中心，保留已有取消、失败解释与定位能力。

## 3. 自动化覆盖

### 3.1 新增模型单测

`studio/__tests__/deliveryModel.test.ts` 新增 4 项并加入 `test:unit`：

1. 混合严重度归一化、分数取整、证据保留和首个阻断问题优先级。
2. 零问题、仅警告和无明细待复核三种结论。
3. QA 结果对目标文件、宽高和目标响度变化的过期判断。
4. 交付记录最新优先、重复任务 ID 去重、数量限制和输入数组不变。

最终完整单测为 **220/220、65 suites**。

### 3.2 M31 点击级真实交付链路

M31 在隔离临时目录创建一秒白色画面，并从真实交付按钮完成导出。白色画幅用于稳定产生可解释的过曝／高光复核项，不调用远端生成。

最终实测：

```text
M31_purpose_delivery_qa_repair_preview_and_history — PASS
purpose=true
advancedClosed=true
export=true
history=true/true
qa=true
repair=true/2/true
dryRunPreserved=true
locate=true
```

覆盖路径：

- 真实文件名、临时输出目录、1.00 秒时长和输出就绪状态进入摘要。
- 选择 9:16 用途后，摘要和实际导出参数均为 1080×1920 MP4；高级编码初始折叠。
- 从 `btn-export-start` 启动并等待真实任务完成，不是仅检查 JSON 状态。
- 交付记录中的任务 ID 与真实导出任务一致，`statFiles` 确认文件存在且定位按钮可用。
- `verify_export_qa` 返回白话复核结论和问题证据；报告路径与实际输出完全一致。
- 修复面板路径等于 QA 文件；正式修复在 dry-run 前禁用，在返回 2 项计划后可用。
- dry-run 前后原生工程片段 JSON 完全一致；前后分数与逐项计划均真实显示。
- 点击问题时间码返回可见剪辑时间线。
- 删除该临时输出并重新进入交付页后，记录变为“文件缺失”且定位禁用。

M31 不点击正式修复，避免改变测试工程；本轮验证的是新界面的预演门禁、真实 dry-run 和桌面管理器路由，不把该结果表述为新增修复算法的实片效果认证。

### 3.3 共享回归

- UI.18 先展开高级编码，再检查 AV1、AV1 10-bit 和 4K60，原断言未删除。
- UI.08／UI.23 继续验证嵌入导出、实时像素、工程导出和旧入口。
- M28 继续验证真实队列、取消、失败解释、空时间线阻断和任务定位。
- M22 继续覆盖原法医级面板入口；M30 的剪辑与声音链路保持通过。
- 完整 UI 最终 `exceptions=0 consoleErrors=0`。

## 4. 最终实测结果

| 门禁 | 最终结果 |
|---|---|
| SSOT 严格同步 | `148/148`，`ssot_full_driven=true`，Hash `b4a8f58ba306` 未变 |
| 协议静态探活 | `148 tools, 5 groups, 9 resources, 14 aliases` |
| Studio 文案 | 扫描 68 个文件，硬编码中文 0、功能 emoji 0 |
| 测试标识 | 扫描 172 个文件，1106 个唯一静态值，冲突 0 |
| 前端单元测试 | **220/220 通过**，65 suites，失败／取消／跳过均为 0 |
| Node／Web 类型检查 | 两套 TypeScript 配置均无错误 |
| 生产构建 | 成功，Renderer 222 个模块；仅有既有 chunk 循环和动态／静态导入警告 |
| HTTP MCP E2E | **125/125 通过**，`called=148/148 missing=none`，48.77 秒 |
| CDP 点击级 UI | **54/54 通过**，230.98 秒，`exceptions=0 consoleErrors=0` |
| 脚本与差异格式 | E2E `node --check` 与 `git diff --check` 通过 |
| 文档链接 | 238 份 Markdown、1319 个本地链接、0 死链 |

最终汇总：

```text
# tests 220
# suites 65
# pass 220
# fail 0

MCP.100pct_all_148_tools_called_and_passed — called=148/148 missing=none
=== MCP E2E Self-Test Summary: 125 passed, 0 failed (48.77s) ===
MCP SELFTEST OK

=== UI E2E Self-Test Summary: 54 passed, 0 failed (230.98s) ===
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

## 6. 测试观察与处理

1. 首轮模型测试发现“相同时间戳下排序稳定性”的预期写错；实现按最新时间并保持原始相对顺序，修正测试数据预期后 4/4 通过，未改动排序实现迎合错误假设。
2. M31 首轮走到 dry-run 时暴露原生精简响应与桌面完整响应的字段错位，并产生一个未捕获异常。根因定位为桌面 IPC 缺少 `forensic_qa_repair` 拦截；修正路由后完整 UI 54/54、零异常通过。
3. 高级编码折叠后，旧 UI.18 改为真实点击 `<summary>` 展开再检查编码器，没有绕过控件或降低断言。
4. 文件缺失复检通过删除测试自己创建的临时输出并重新挂载交付页完成；未删除用户素材、工程或既有导出。
5. 本轮完整单测一次通过 220/220，未出现此前偶发的 Tela `.part` 固定等待失败。

## 7. 未执行项与原因

本批次未修改 `native/`、色彩／编解码、渲染性能、图标资源或发版流程，因此未重跑：

- `pnpm selftest` 与 `pnpm studio:selftest`；
- `pnpm format-check` 与 `pnpm bench`；
- `node scripts/make-icon.mjs --check` 与 `pnpm release:dry-run`。

本轮执行常规全量 HTTP MCP，未因 UI 重组额外宣称完成编码／渲染专用的 `test:mcp:full`。

## 8. 遗留事项与下一批入口

1. 当前正式修复接受当前全部可自动修复项；逐项独立接受、撤销与更细粒度冲突处理需要后续真实执行契约支持。
2. 自定义预设的保存、复制、导入导出，多序列／多比例批量交付、文件名变量和磁盘预检仍属于 Phase 2。
3. 交付记录首轮覆盖普通导出队列；工程交换、交付包和更多历史来源的统一归档仍需深化。
4. 四主题现有采样最低值为 2.61／2.73／2.91／2.91，本报告不将其表述为全部文本通过 WCAG AA。

**下一批入口**：批次 G／Phase 2 增强，优先建立工程快照可视化 Diff、恢复前确认与真实恢复点，再按后端能力推进自定义预设和批量交付。

## 9. 交付状态

- 改动存在于 DirectCut 本体 `apps/desktop` 与既有 UI／单元测试。
- 文档已回写实施状态并纳入索引。
- 未提交、未推送代码；既有未提交改动和调试产物未被回滚或清理。
