# DirectCut 共享运行前检查与任务中心验收报告

> **日期**：2026-12-24<br>
> **版本**：DirectCut v2.10.0<br>
> **范围**：任务式 UI 改版批次 C／P1-02 首轮；AI 镜头生成、普通导出、模型／引擎下载三条代表性链路<br>
> **结论**：本批次全部已执行门禁通过；完整批量预检、其余任务类型及 Phase 2 队列灾难恢复不属于本轮完成范围<br>
> **上游文档**：[26 号实施与交接计划](../计划/26-DirectCut-任务式UI与创作闭环优化实施及Agent交接计划.md)、[32 号信息架构与组件清单](../模块设计/32-DirectCut-六页面任务式信息架构与组件改造清单.md)

---

## 1. 验收边界

本报告证明以下产品化改动真实落地并通过回归：

1. 全局任务中心统一聚合 AI 镜头、成片导出和双轨下载任务，保留原始 `RenderJob`、`ExportQueueJob`、`DownloadTask` 数据源。
2. 状态栏和任务中心展示真实运行数、待处理数、文字状态、可用进度、当前阶段、可用 ETA、输出信息和错误解释。
3. 渲染与导出只暴露现有取消、定位和文件操作；下载按真实状态提供暂停、继续、取消、重试、文件定位和设置定位。
4. 镜头检查器新增运行前检查，展示当前镜头、模式规格、引擎、所需模型、已知显存／磁盘及本机 ETA，并提供依赖修复入口。
5. 交付页将未选择输出目录表达为待确认；空时间线或零有效时长在按钮与执行函数两层阻断。
6. 任务弹层支持 Escape、展开状态与可访问名称；仅剪辑模式仍可操作任务中心且不初始化 Tela。
7. M28 使用真实导出和隔离本地 HTTP 下载，验证活跃、取消、失败、重试、筛选、跨页定位及错误详情，不使用静态任务卡片。

本报告不代表所有生成、音乐、配音、Agent、自动修复任务均已接入，也不代表渲染／导出暂停恢复、完整批量复用统计、输出磁盘预检、队列重启恢复或时间线版本替换已经完成。

## 2. 实现与数据契约

### 2.1 统一只读任务视图

- `shell/taskCenterModel.ts` 将三类真实任务归一化为统一条目、计数、状态、进度、错误和操作集合，不新建任务队列。
- `TaskCenter.tsx` 只消费该视图；切换分类不会删除或重置其他分类记录，空分类提供返回全部入口。
- `StatusBar.tsx` 复用同一汇总，修正导出 `0–1` 进度到百分比的显示，待处理任务使用文字和角标共同表达。
- `App.tsx` 将镜头定位、交付返回、模型／引擎／存储／算力通道设置跳转接到现有导航和 IPC，不复制权限或恢复逻辑。

### 2.2 真实能力动作

| 任务 | 本轮展示 | 可用动作边界 |
|---|---|---|
| AI 镜头 | 排队、生成、完成、失败、取消；镜头、档位、耗时、输出和白话错误 | 活跃任务取消；镜头定位；按既有解释器进入引擎、模型、存储或算力通道设置 |
| 普通导出 | 排队、等待 GPU、准备、编码、合成、音频、封装、写入、完成、失败、取消；0–100% 进度和可用 ETA | 活跃任务取消；回到交付；完成后定位文件；失败保留原始详情，不伪造重试 |
| 模型／引擎下载 | 排队、下载、校验、解压、暂停、完成、失败、取消；字节数、速度、进度和可用 ETA | 按真实状态暂停、继续、取消、失败重试、定位模型／下载设置和完成文件 |

### 2.3 镜头运行前检查

- `ShotRenderFooter.tsx` 复用 `telaStatus`、`capabilities`、`hwStatus` 和 `estimateRenderEta`。
- 展开后展示目标、模式、分辨率、帧数／帧率、引擎、所需模型、已知显存／磁盘和 ETA。
- ETA 区分加载中与不可用；有结果时同时展示估算来源和样本量。上次耗时／峰值显存改名为真实历史含义，不再标成预计值。
- 缺模型继续复用既有模型包下载入口；缺引擎可进入正确设置页；显存数值明确为当前参考，不承诺一定足够。

### 2.4 交付前阻断

- 未选择输出目录时为 `pending`，不误报“无重名冲突”。
- 空时间线或没有有效时长时为 `warn`，两个导出按钮形态均禁用，`handleExport` 同步拦截直接调用。
- 已有输出摘要、预估体积、重名提示和高级编码／交换设置保持可达。

## 3. 自动化覆盖

### 3.1 任务读模型单测

`shell/__tests__/taskCenterModel.test.ts` 共 9 项，覆盖：

- 三类任务的文字状态、真实进度、阶段、ETA、活动数与待处理数；
- 缺模型、显存不足、算力通道、磁盘和下载结构化错误；
- 下载暂停／继续／重试／取消／定位与导出无伪造重试；
- 校验中下载不提供暂停；
- 空分类计数保留、GPU 等待、未知 ETA 与数值 0 的边界；
- 中英文状态和 ETA 格式。

### 3.2 M28 真实点击级专项

最终汇总：

```text
M28_shared_preflight_and_actionable_task_center — core=true download=true
preflight=6/~19s/true settings=true
export(active=导出中 · 1%@1%,emptyFilter=true,cancel=true,failed=导出未完成,locate=true,escape=true)
emptyTimeline=warn/true output=ok
download(pause=true,failure=文件校验未通过,retry=true,cancel=true,locate=true)
```

主隔离实例实际完成：

1. 进入创作／制片，点击运行前检查，核对镜头目标、规格、依赖、ETA 和来源，并进入引擎设置后用 Escape 返回。
2. 通过现有 `enqueueExport` 创建真实 4K60 后台导出，核对百分比、阶段、分类计数和空分类记录保留，再点击取消。
3. 将输出目标设为已存在目录，产生真实写入失败；核对白话说明、技术详情、待处理角标、无伪造重试，并点击回到交付。
4. 新建 Untitled 工程后，通过真实 `delete_clips` 删除默认色块，确认空时间线为 `warn` 且导出按钮禁用；输出目录按当轮真实状态为 `ok`。

第二隔离实例实际完成：

1. 使用本机 HTTP 服务和独立模型目录启动 `slimsam-77-encoder` 下载，全程不访问远端模型源。
2. 点击暂停并确认 `已暂停`，点击继续；本地夹具提供错误内容，使真实 SHA-256 校验失败。
3. 核对“文件校验未通过”、`SHA256_MISMATCH` 技术详情和待处理角标。
4. 点击重试、取消，再定位到真实模型设置页并用 Escape 关闭。

M07 原有后台导出取消、M10 仅剪辑任务中心和零 Tela 探测、M12 的 1280×800 六页溢出检查及全部既有 UI 用例继续通过。

## 4. 最终实测结果

| 门禁 | 最终结果 |
|---|---|
| SSOT 严格同步 | `148/148`，`ssot_full_driven=true`，C++／TS 生成物一致 |
| 协议静态探活 | `148 tools, 5 groups, 9 resources, 14 aliases` |
| Studio 文案 | 扫描 61 个文件，硬编码中文 0、功能 emoji 0 |
| 测试标识 | 扫描 164 个文件，1065 个唯一静态值，冲突 0 |
| 前端单元测试 | **210/210 通过**，62 suites，失败／取消／跳过均为 0 |
| Node／Web 类型检查 | 两套 TypeScript 配置均无错误 |
| 生产构建 | 成功；仅有既有 chunk 循环和动态／静态导入警告 |
| HTTP MCP E2E | **125/125 通过**，`called=148/148 missing=none`，54.55 秒 |
| CDP 点击级 UI | **51/51 通过**，217.63 秒，`exceptions=0 consoleErrors=0` |
| 脚本与差异格式 | 两份 E2E 脚本 `node --check` 通过；`git diff --check` 无错误 |

最终汇总：

```text
# tests 210
# suites 62
# pass 210
# fail 0

MCP.100pct_all_148_tools_called_and_passed — called=148/148 missing=none
=== MCP E2E Self-Test Summary: 125 passed, 0 failed (54.55s) ===
MCP SELFTEST OK

=== UI E2E Self-Test Summary: 51 passed, 0 failed (217.63s) ===
UI E2E SELFTEST OK
UI.11_zero_console_errors_and_uncaught_exceptions — exceptions=0 consoleErrors=0
```

## 5. 实际执行命令

完整测试使用真实 Node 22；单测在 `apps/desktop` 下运行，并把真实 Node 目录加入子进程 PATH。

```bash
npx --yes --package node@22 node scripts/codegen-mcp-schema.mjs --check --strict-cpp
npx --yes --package node@22 node scripts/check-mcp.mjs
npx --yes --package node@22 node scripts/check-studio-i18n.mjs
npx --yes --package node@22 node scripts/check-testid-conflicts.mjs
npx --yes --package node@22 node --check scripts/ui-e2e-selftest.mjs
npx --yes --package node@22 node --check scripts/mcp-e2e-selftest.mjs
npx --yes pnpm --config.verify-deps-before-run=false --dir apps/desktop typecheck
npx --yes pnpm --config.verify-deps-before-run=false --dir apps/desktop build
npx --yes --package node@22 node scripts/mcp-e2e-selftest.mjs
npx --yes --package node@22 node scripts/ui-e2e-selftest.mjs
```

完整单测使用仓库既有脚本展开方式：

```bash
npx --yes --package node@22 node -e "const {spawnSync}=require('child_process'),p=require('path');const script=require('./package.json').scripts['test:unit'];const args=script.replace(/^node\s+/,'').split(/\s+/);const env={...process.env,PATH:p.dirname(process.execPath)+p.delimiter+process.env.PATH};const r=spawnSync(process.execPath,args,{stdio:'inherit',env});process.exit(r.status??1)"
```

## 6. 测试观察与处理

1. M28 首轮以非法编码器名称构造失败，但该原生路径未按假设失败；随后改为输出目标为目录的真实写入失败，最终通过。测试没有修改产品编解码白名单或放宽失败断言。
2. 新工程按既有设计自带两个色块；测试使用真实 `delete_clips` 清空新 Untitled 工程，再验证空时间线阻断，没有修改默认工程内容。
3. 一次完整单测为 209/210，失败仍是既有 `telaEngineManager.test.ts` 第 3 项固定等待后的 `.part` 断言。未修改该测试或产品代码；单独 14/14 通过，随后无重型并发完整 210/210 通过。本报告不宣称已修复该时序敏感点。

## 7. 未执行项与原因

本批次未修改 `native/`、色彩／编解码、渲染性能、图标资源或发版流程，因此未重跑：

- `pnpm selftest` 与 `pnpm studio:selftest`；
- `pnpm format-check` 与 `pnpm bench`；
- `node scripts/make-icon.mjs --check` 与 `pnpm release:dry-run`。

本轮执行常规全量 HTTP MCP；未因 UI 聚合额外宣称完成编码／渲染专用的 `test:mcp:full`。

## 8. 遗留事项与下一批入口

1. 统一运行前检查目前覆盖单镜头与交付摘要；批量复用／新渲染／阻断统计继续复用画布既有运行审查，后续创作批次再统一更多入口。
2. 音乐、配音、口型、Agent、自动修复等任务类型尚未全部进入统一任务中心。
3. 渲染／导出暂停恢复、失败断点重试和进程重启恢复仍按 P2-04 的真实能力矩阵实施。
4. 输出目录磁盘预检、批量交付、存储清理、版本比较／替换和首页完整待办聚合仍待对应工作包。
5. 四主题现有回归最低采样值仍为 2.61／2.73／2.91／2.91，本报告不将其表述为全部文本通过 WCAG AA。

**下一批建议**：批次 D 创作页主流程，复用本轮运行前检查、错误解释与任务定位，把剧本、分镜、Take、精修和上时间线串成连续工作区。

## 9. 交付状态

- 改动存在于 DirectCut 本体 `apps/desktop` 与既有自动化脚本。
- 文档已回写实施状态并纳入索引。
- 未提交、未推送代码；既有未提交改动和调试产物未被回滚或清理。
