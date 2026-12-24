# DirectCut 统一素材工作台验收报告

> **日期**：2026-12-24<br>
> **版本**：DirectCut v2.10.0<br>
> **范围**：任务式 UI 改版批次 B／P1-03 首轮；统一剪辑媒体与参考资产的浏览、筛选、预览、详情和现有引用统计<br>
> **结论**：统一浏览首轮通过全部已执行门禁；版本状态、删除影响、版本比较／替换和其余高级管理不属于本轮完成范围<br>
> **上游文档**：[26 号实施与交接计划](../计划/26-DirectCut-任务式UI与创作闭环优化实施及Agent交接计划.md)、[32 号信息架构与组件清单](../模块设计/32-DirectCut-六页面任务式信息架构与组件改造清单.md)

---

## 1. 验收边界

本报告只证明以下产品化改动真实落地并通过回归：

1. 素材页默认进入“全部素材”，同一工作台组合展示剪辑媒体与参考资产。
2. 提供全部、视频、音频、图片、3D、RefMod、其他参考七类筛选，以及名称、路径、提示词和标签搜索。
3. 支持网格／表格切换、结果计数、无结果清除和空库导入入口。
4. 选中素材后可查看预览、来源、类型、规格、FPS、音轨、ID、路径、标签、提示词、引用和剪辑媒体离线状态。
5. 剪辑媒体继续复用原“上时间线”；参考资产继续复用原绑定、检查、3D 和镜头定位能力。
6. 原“参考资产”高级管理视图保留，既有媒体、参考资产、GLB、AI 生图和群演入口未删除。
7. 修复创作画布自动布局／适应画布后，焦点或 `scrollIntoView` 程序滚动视口导致节点视觉上移出的既有问题。

本报告**不代表**统一版本八态、新旧版本比较、保留剪辑点的版本替换、删除影响确认、批量操作、跨工程引用定位、缺失资产重新定位、统一任务中心或运行前检查已经完成。

## 2. 实现与数据契约

### 2.1 只读适配，不建立第二资产数据库

- `studio/unifiedAssetModel.ts` 将 `MediaAsset` 与 `StudioAsset` 归一化为查询视图项，同时保留原始对象、原始 ID 和 `edit-media:`／`reference:` 命名空间。
- 数据仍来自 `project.assets`、Studio 状态、现有缩略图、真实离线集合和当前工程时间线；没有新增平行持久化仓库。
- 搜索和类型计数都是现有数据的派生结果，不写回工程，不复制资产生命周期。

### 2.2 真实引用统计

- 剪辑媒体引用按当前工程时间线片段的 `assetID` 统计，并显示被使用的时间线名称。
- 多时间线集合存在时遍历 `project.timelines`；不存在时使用 `project.clips` 作为当前主时间线回退，避免同一批片段重复计数。
- 参考资产检查镜头首帧、尾帧、运动视频和普通参考绑定；同一资产在同一镜头的多个绑定槽中只计一次。
- 参考资产引用可点击定位镜头；剪辑媒体本轮只显示时间线名称和次数，未伪造逐片段定位能力。

### 2.3 页面与操作复用

- `stages/AssetsStage.tsx` 统一“全部素材”和“剪辑媒体”的浏览视图；“参考资产”继续进入原高级管理视图。
- `studio/components/UnifiedAssetLibraryView.tsx` 提供筛选、搜索、网格／表格、预览和详情，操作回调复用 `AssetsStage` 与 `App.tsx` 的既有实现。
- 视图偏好沿用 `directcut.mediaViewMode`；中英文文案进入 `i18nStudio.ts`，布局进入 `studio-workbenches-a.css`。
- 页面保留一个实心主操作层级，导入菜单按当前来源提供真实可用入口。

### 2.4 主要代码与测试入口

| 文件 | 职责 |
|---|---|
| `apps/desktop/src/renderer/src/studio/unifiedAssetModel.ts` | 统一查询模型、类型识别、搜索筛选、类型计数与引用归并 |
| `apps/desktop/src/renderer/src/studio/components/UnifiedAssetLibraryView.tsx` | 素材网格／表格、预览详情与既有操作入口 |
| `apps/desktop/src/renderer/src/stages/AssetsStage.tsx` | 来源导航、导入菜单、原高级视图兼容与回调接线 |
| `apps/desktop/src/renderer/src/App.tsx` | 提供真实离线集合和多时间线媒体引用统计 |
| `apps/desktop/src/renderer/src/studio/__tests__/unifiedAssetModel.test.ts` | 4 项统一查询模型单元测试 |
| `scripts/ui-e2e-selftest.mjs` | M27 点击级专项回归与既有 M15 真实命中验证 |

## 3. 画布问题根因与修复

本轮完整 UI 回归暴露并根治了创作画布适配后的节点命中问题：

1. 富媒体卡根节点增加 `data-node-id`，测试和布局逻辑可读取真实卡片边界。
2. `onRefreshGraph` 允许返回最终规范化图数据；自动布局使用本次返回的坐标，而不是可能滞后的本地快照。
3. `handleFitView` 使用真实节点尺寸，并支持针对目标节点适配；顶部、底部和右键自动布局入口共用同一逻辑。
4. `.canvas-viewport` 保留 `overflow: hidden` 并增加 `overflow: clip`，禁止焦点或 `scrollIntoView` 对视口进行隐式程序滚动。

根因不是节点坐标错误或等待时间不足，而是 `overflow: hidden` 容器仍可被 `scrollIntoView` 程序滚动，造成正确适配后的节点在视觉上移出屏幕。没有通过延长等待、删除真实点击断言或篡改节点坐标规避问题。

## 4. 最终实测结果

| 门禁 | 最终结果 |
|---|---|
| SSOT 严格同步 | `148/148`，`ssot_full_driven=true`，C++／TS 生成物一致 |
| 协议静态探活 | `148 tools, 5 groups, 9 resources, 14 aliases` |
| Studio 文案 | 扫描 61 个文件，硬编码中文 0、功能 emoji 0 |
| 测试标识 | 扫描 163 个文件，1055 个唯一静态值，冲突 0 |
| 前端单元测试 | **201/201 通过**，失败 0、取消 0、跳过 0；含 4 项统一素材模型测试 |
| Node／Web 类型检查 | 两套 TypeScript 配置均无错误 |
| 生产构建 | 成功；仅有既有 chunk 循环和动态／静态导入警告 |
| HTTP MCP E2E | **125/125 通过**，`called=148/148 missing=none` |
| CDP 点击级 UI | **50/50 通过**，`exceptions=0 consoleErrors=0`，186.32 秒 |
| 脚本语法 | 两份 E2E 脚本 `node --check` 通过 |

### 4.1 M27 统一素材专项

最终实测摘要：

```text
M27_unified_asset_library_filters_details_and_legacy_view —
items=7 filters=7 details=true views=true search=true mediaOnly=true legacyRef=true
overflow={"document":0,"shell":0}
```

覆盖内容：

- 默认“全部素材”和七个类型筛选入口。
- 真实卡片选择、详情和文件位置操作。
- 网格 → 表格 → 网格切换及表格行选择。
- 无匹配搜索、清除筛选和结果恢复。
- “剪辑媒体”来源只显示 `edit-media:` 项。
- 原“参考资产”高级管理视图及剧集圣经入口保留。
- 文档与统一素材容器横向溢出均为 0。

### 4.2 M15 画布回归

```text
M15_opentv_canvas_v2_dock_quickconnect_and_bars — PASS
```

保留并通过了适应画布后的真实镜头标题点击、富媒体卡、参数 Dock、QuickConnect、底部栏和多子画布等既有断言。

### 4.3 MCP 与零错误汇总

```text
MCP.100pct_all_148_tools_called_and_passed — called=148/148 missing=none
=== MCP E2E Self-Test Summary: 125 passed, 0 failed (46.88s) ===
MCP SELFTEST OK

=== UI E2E Self-Test Summary: 50 passed, 0 failed (186.32s) ===
UI E2E SELFTEST OK
UI.11_zero_console_errors_and_uncaught_exceptions — exceptions=0 consoleErrors=0
```

全量 HTTP MCP 继续覆盖 148/148 工具、5 大分组、9 Resources、14 个别名、compact Schema、工程往返、创作／剪辑／声音／交付既有能力以及协议安全门禁。本轮没有新增 MCP 工具，SSOT 数量与 Hash 均未改变。

## 5. 实际执行命令

当前宿主默认 `node` 是客户端模拟运行时，完整测试使用真实 Node 22。

### 5.1 静态门禁与脚本语法

```bash
npx --yes --package node@22 node scripts/codegen-mcp-schema.mjs --check --strict-cpp
npx --yes --package node@22 node scripts/check-mcp.mjs
npx --yes --package node@22 node scripts/check-studio-i18n.mjs
npx --yes --package node@22 node scripts/check-testid-conflicts.mjs
npx --yes --package node@22 node --check scripts/ui-e2e-selftest.mjs
npx --yes --package node@22 node --check scripts/mcp-e2e-selftest.mjs
```

Node／Web 类型检查分别使用桌面包的两套 `tsconfig` 执行；生产构建、MCP 与 UI 命令如下：

```bash
npx --yes pnpm --config.verify-deps-before-run=false --dir apps/desktop build
npx --yes --package node@22 node scripts/mcp-e2e-selftest.mjs
npx --yes --package node@22 node scripts/ui-e2e-selftest.mjs
```

### 5.2 完整单测

在 `apps/desktop` 下执行，真实 Node 目录加入 PATH，以兼容 Windows shim 用例：

```bash
npx --yes --package node@22 node -e "const {spawnSync}=require('child_process'),p=require('path');const script=require('./package.json').scripts['test:unit'];const args=script.replace(/^node\s+/,'').split(/\s+/);const env={...process.env,PATH:p.dirname(process.execPath)+p.delimiter+process.env.PATH};const r=spawnSync(process.execPath,args,{stdio:'inherit',env});process.exit(r.status??1)"
```

最终汇总：

```text
# tests 201
# suites 61
# pass 201
# fail 0
# cancelled 0
# skipped 0
```

## 6. 测试观察与处理

一次与全量 MCP 并行执行的单测中，既有 `telaEngineManager.test.ts` 第 3 项在固定等待 80ms 后暂停，出现“暂停后必须保留 `.part` 临时文件”断言失败；该轮为 200 通过、1 失败。

随后未修改产品或测试代码，按以下方式复验：

1. 单独执行 `telaEngineManager.test.ts`：14/14 通过。
2. 在无其他重型测试并发的情况下重新执行完整单测：201/201 通过。

因此最终门禁以最后一次完整结果为准，同时保留此次时序敏感观察，不把第一次失败隐去，也不宣称已修复下载引擎缺陷。若后续稳定复现，应单列为下载暂停测试／实现的竞态调查，不应靠放宽素材页断言处理。

## 7. 未执行项与原因

本批次未修改 `native/`、色彩／编解码、渲染性能、图标资源或发版流程，因此未重跑：

- `pnpm selftest` 与 `pnpm studio:selftest`；
- `pnpm format-check` 与 `pnpm bench`；
- `node scripts/make-icon.mjs --check` 与 `pnpm release:dry-run`。

本轮执行常规 `scripts/mcp-e2e-selftest.mjs` 全工具覆盖；未因 UI 改动额外宣称执行编码／渲染专用的 `test:mcp:full`。全量 MCP 的工程往返通过不等于为每一种历史工程格式新增了本批次专项样例。

## 8. 遗留事项与下一批入口

1. 版本八态、版本来源血缘、新旧比较和保留剪辑属性的替换仍待实施；完整时间线版本替换属于 P2-05。
2. 删除影响确认、源文件／缓存语义、批量操作、跨工程引用定位和缺失资产重新定位未实施，不得在 UI 上提前伪装可用。
3. 参考资产离线检测、媒体逐片段定位、排序和高级筛选未在本轮扩展。
4. 首页待处理事项、统一任务中心、运行前检查和共享状态徽章仍未完成。
5. 创作、剪辑、声音、交付的内部深度改造仍按 32 号清单实施；不得宣称六页全部深改完成。
6. 四主题现有自动化回归通过不等于全部文本通过 WCAG AA 认证。

**下一批建议**：批次 C／P1-02，统一运行前检查、真实任务状态和白话错误反馈。优先接入 AI 镜头生成、普通导出和模型下载三条代表性链路，能力、ETA、费用、暂停／恢复必须来自真实实现。

## 9. 交付状态

- 改动存在于 DirectCut 本体 `apps/desktop` 与自动化脚本，不是仅修改独立原型。
- 文档已回写实施状态并纳入索引。
- 未提交、未推送代码；工作区中其他既有改动和未跟踪文件未被回滚或清理。
