# DirectCut 创作页主流程与 Take 选版验收报告

> **日期**：2026-12-24<br>
> **版本**：DirectCut v2.10.0<br>
> **范围**：任务式 UI 改版批次 D 首轮；创作任务入口、流程导航、分镜多选、批量运行前检查、Take A/B 选版和实际送上时间线<br>
> **结论**：本轮全部已执行门禁通过；完整模板元数据重构、6 维排分深度改版和 Phase 2 版本替换不属于本轮完成范围<br>
> **上游文档**：[26 号实施与交接计划](../计划/26-DirectCut-任务式UI与创作闭环优化实施及Agent交接计划.md)、[32 号信息架构与组件清单](../模块设计/32-DirectCut-六页面任务式信息架构与组件改造清单.md)

---

## 1. 验收边界

本报告证明以下产品化改动真实落地并通过回归：

1. 首页“AI 创作”先进入任务选择器，可进入短剧改编、商业模板 Remix 或新建空白画布工程；选择本身不触发生成。
2. 制片台新增剧本与任务、分镜编排、生成与选版、上时间线四步流程条，数量来自当前真实工程和当前时间线。
3. 分镜卡显示未生成、排队、生成中、已就绪、待处理状态，支持单选、多选、全选和取消。
4. 选中镜头后显示真实就绪／可比较数量；运行前检查展示处理范围、已有 Take、引擎状态和本机 ETA。
5. 批量生成使用现有 `batch_render_shots(shotIds)`；输入指纹复用由执行器决定，界面不预先猜测复用数量。
6. Take 对比支持明确选择 A/B、同步分屏播放、将任一侧设为当前主版本，同时保留其他 Take。
7. 选中镜头可实际送上时间线并保留血缘，随后可进入剪辑；画布／制片切换和页面卸载后选择仍保留。

本报告不代表完整剧本编辑器重写、模板依赖自动修复、6 维排分界面重构、批量交付或时间线版本替换已完成。

## 2. 实现与架构

### 2.1 任务入口

- 新增 `studio/components/CreationTaskWizard.tsx`，使用既有对话框焦点恢复和 Escape 行为。
- `HomeStudioView.tsx` 将任务卡改为先选任务：短剧进入现有改编向导，广告／宣传片进入真实商业模板筛选，空白创作继续调用现有 `new_studio_project`。
- 任务选择器只负责导航和项目创建，不复制模板、生成或权限逻辑。

### 2.2 共享流程与状态模型

- 新增 `studio/creationWorkflowModel.ts`，从 `StudioShot` 和 `RenderJob` 派生状态、就绪、可比较、活动和选中统计。
- 活动中的任务优先于历史终态；历史失败不会覆盖后续成功。最新终态失败后仍保留既有可用 Take，但明确显示待处理。
- `CreationWorkflowBar.tsx` 在制片台串联剧本、画布、选版和既有上时间线菜单；时间线数量取当前 `project.clips` 中去重后的 `studioShotId`。
- `CreationBatchBar.tsx` 提供选中汇总、运行前检查、真实 ETA、引擎修复、生成草稿和上时间线。ETA 依赖包含选中 ID 与帧数、步数、宽高，修改参数后会重新估算。

### 2.3 分镜多选与生命周期

- `StoryboardDock.tsx` 为卡片增加真实状态、复选框、全选／取消全选和选中视觉状态。
- 选中 ID 由 `App.tsx` 持有，`ProduceStage.tsx` 只负责按当前工程过滤失效 ID；因此创作子页面卸载／恢复不会清空选择。
- 批量生成以 `lockUi=false` 调用既有队列，长任务继续进入批次 C 的全局任务中心，用户可编辑其他镜头。
- 上时间线继续使用 `studio_shots_to_timeline` 和既有镜头／Take 血缘、标记及动作通知。

### 2.4 Take 选版

- `MonitorStage.tsx` 在既有 `MediaViewer`／`StudioPrecisionPlayer` 对比模式上增加 A/B 版本选择器。
- “用 A/B 作为主版本”调用既有 `manage_takes(action=set_active)`；当前活动侧按钮禁用，防止无意义重复提交。
- 选版不删除其他 Take，既有帧锁同步、分屏、标尺、监看和精修入口保持可用。

## 3. 自动化覆盖

### 3.1 新增模型单测

`studio/__tests__/creationWorkflowModel.test.ts` 新增 3 项：

1. 未生成、已就绪、排队、生成中、失败的状态优先级，以及后续成功／取消覆盖历史失败。
2. 仅统计真实媒体和有效选中 ID，忽略重复选择与不存在的镜头。
3. 空输出或重复 Take ID 不会被误计为可比较版本。

该文件已加入 `apps/desktop/package.json` 的 `test:unit`，最终完整单测为 213/213。

### 3.2 M29 点击级专项

M29 自行创建独立 Studio 工程，使用真实视频注册两个镜头、三个 Take，不依赖前序用例残留数据，也不触发远端生成。

最终实测：

```text
M29_creation_task_storyboard_batch_and_take_workflow — PASS
wizard=3/true/true
flow=4/0
batch(selected=true,eta=true,dry=true,preserved=true,overflow={"document":0,"workflow":0,"batch":0})
compare=true/true/2
pushed=true clear=true
```

覆盖路径：

- 任务选择器三种入口、商业模板真实筛选、Escape、短剧工作区定位。
- 四步流程条、当前时间线数量、画布往返和既有范围菜单。
- 两个镜头多选、批量 ETA、缺引擎时的生成阻断与设置修复入口。
- 对这两个选中 ID 执行真实 `batch_render_shots(dryRun=true)`，验证规划链路而不启动 GPU 生成。
- 1280×800 下文档、流程条和批量栏横向溢出均为 0。
- 创作子页面切换后选择保留；A/B 互切主版本且 Take 数保持为 2。
- 实际推送两个选中镜头，原生工程同时以 `studioShotId`／`studio_shot_id` 兼容字段校验血缘，再进入剪辑并清除选择。

### 3.3 共享状态回归

- M28 继续使用双隔离实例验证运行前检查、导出、下载、白话错误和设置定位。
- M28 活跃导出夹具改为三个真实任务，点击仍可取消的任务，避免单个任务已完成后按钮消失造成假失败。
- M28 会自行补充可播放时间线，不再依赖 M29 是否已执行上时间线。
- M07、M10、M13、M15、M19、M20、M23、M27 等旧用例全部在最终完整运行中通过。

## 4. 最终实测结果

| 门禁 | 最终结果 |
|---|---|
| SSOT 严格同步 | `148/148`，`ssot_full_driven=true`，Hash 未变 |
| 协议静态探活 | `148 tools, 5 groups, 9 resources, 14 aliases` |
| Studio 文案 | 扫描 65 个文件，硬编码中文 0、功能 emoji 0 |
| 测试标识 | 扫描 168 个文件，1077 个唯一静态值，冲突 0 |
| 前端单元测试 | **213/213 通过**，63 suites，失败／取消／跳过均为 0 |
| Node／Web 类型检查 | 两套 TypeScript 配置均无错误 |
| 生产构建 | 成功；仅有既有 chunk 循环和动态／静态导入警告 |
| HTTP MCP E2E | **125/125 通过**，`called=148/148 missing=none`，50.25 秒 |
| CDP 点击级 UI | **52/52 通过**，210.48 秒，`exceptions=0 consoleErrors=0` |
| 脚本与差异格式 | E2E 脚本 `node --check` 与 `git diff --check` 通过 |

最终汇总：

```text
# tests 213
# suites 63
# pass 213
# fail 0

MCP.100pct_all_148_tools_called_and_passed — called=148/148 missing=none
=== MCP E2E Self-Test Summary: 125 passed, 0 failed (50.25s) ===
MCP SELFTEST OK

=== UI E2E Self-Test Summary: 52 passed, 0 failed (210.48s) ===
UI E2E SELFTEST OK
UI.11_zero_console_errors_and_uncaught_exceptions — exceptions=0 consoleErrors=0
```

## 5. 实际执行命令

完整测试使用真实 Node 22，重型单测、MCP 和 UI 不并行执行：

```bash
npx --yes --package node@22 node scripts/codegen-mcp-schema.mjs --check --strict-cpp
npx --yes --package node@22 node scripts/check-mcp.mjs
npx --yes --package node@22 node scripts/check-studio-i18n.mjs
npx --yes --package node@22 node scripts/check-testid-conflicts.mjs
npx --yes --package node@22 node --check scripts/ui-e2e-selftest.mjs
npx --yes pnpm --config.verify-deps-before-run=false --dir apps/desktop typecheck
npx --yes pnpm --config.verify-deps-before-run=false --dir apps/desktop build
npx --yes --package node@22 node scripts/mcp-e2e-selftest.mjs
npx --yes --package node@22 node scripts/ui-e2e-selftest.mjs
```

完整单测沿用仓库的脚本展开方式：

```bash
npx --yes --package node@22 node -e "const {spawnSync}=require('child_process'),p=require('path');const script=require('./package.json').scripts['test:unit'];const args=script.replace(/^node\s+/,'').split(/\s+/);const env={...process.env,PATH:p.dirname(process.execPath)+p.delimiter+process.env.PATH};const r=spawnSync(process.execPath,args,{stdio:'inherit',env});process.exit(r.status??1)"
```

## 6. 测试观察与处理

1. M29 首轮曾依赖前序用例留下的可比较镜头，随后改为测试内独立工程和真实 Take；对比点击先选择非活动侧，避免当前主版本按钮按设计禁用造成等待。
2. 原生血缘断言同时接受 `studioShotId` 与 `studio_shot_id`，与既有 M04 的兼容契约一致，没有修改产品字段来适应测试。
3. 过程中曾出现 M13／M19／M20／M23 等待超时和 M28 单任务已完成后的取消竞态；未放宽这些旧用例。修正 M28 夹具并在无残留测试进程时重跑后，最终完整 52/52 通过。
4. 一次完整单测出现既有 Tela `.part` 固定等待失败（212/213）；单独 14/14 与随后完整 213/213 通过，未修改该下载实现或测试。

## 7. 未执行项与原因

本批次未修改 `native/`、色彩／编解码、渲染性能、图标资源或发版流程，因此未重跑：

- `pnpm selftest` 与 `pnpm studio:selftest`；
- `pnpm format-check` 与 `pnpm bench`；
- `node scripts/make-icon.mjs --check` 与 `pnpm release:dry-run`。

本轮执行常规全量 HTTP MCP，未因 UI 组合额外宣称完成编码／渲染专用的 `test:mcp:full`。

## 8. 遗留事项与下一批入口

1. 创作任务选择器首轮只组织现有入口；模板用途、依赖、费用级别与预计耗时的完整统一展示仍需深化。
2. 批量栏不预测指纹复用数量；后续可在执行器 dry-run 返回上构建更详细的逐项复用／新渲染／阻断视图。
3. 6 维排分推荐原因、导演批注与 Take 比较的深度布局仍按后续创作增强处理。
4. 时间线版本替换、保留剪辑属性的降级说明和冲突处理属于 Phase 2。
5. 四主题现有采样最低值为 2.61／2.73／2.91／2.91，本报告不将其表述为全部文本通过 WCAG AA。

**下一批建议**：批次 E 剪辑＋声音，优先做选中对象上下文检查器、生成式编辑版本入口和声音内部任务归并，继续复用批次 C 的任务中心与错误解释。

## 9. 交付状态

- 改动存在于 DirectCut 本体 `apps/desktop` 与既有 UI／单元测试。
- 文档已回写实施状态并纳入索引。
- 未提交、未推送代码；既有未提交改动和调试产物未被回滚或清理。
