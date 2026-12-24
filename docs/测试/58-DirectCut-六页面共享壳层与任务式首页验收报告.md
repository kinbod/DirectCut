# DirectCut 六页面共享壳层与任务式首页验收报告

> **日期**：2026-12-23<br>
> **版本**：DirectCut v2.10.0<br>
> **范围**：任务式 UI 改版批次 A／P1-01；共享壳层、六页主导航兼容与任务式首页<br>
> **结论**：本批次通过全部已执行门禁；素材、创作、剪辑、声音、交付五页的内部深度改造尚未实施<br>
> **上游文档**：[26 号实施与交接计划](../计划/26-DirectCut-任务式UI与创作闭环优化实施及Agent交接计划.md)、[32 号信息架构与组件清单](../模块设计/32-DirectCut-六页面任务式信息架构与组件改造清单.md)

---

## 1. 验收边界

本报告只证明以下产品化改动真实落地并通过回归：

1. 一级入口归并为**首页／素材／创作／剪辑／声音／交付**六页。
2. 首页提供剪辑、创作、音乐／MV 三张任务卡，以及基于真实工程状态的继续入口。
3. 高级创作能力折叠展示，既有底层 Stage ID、子模式、命令和快捷键保持可达。
4. 修复“配音 → 素材”时错误恢复配音记忆的导航问题。
5. 仅剪辑模式仍只有首页／剪辑／交付，冷启动不探测 Tela。

本报告**不代表**统一素材数据库视图、统一任务中心、运行前检查、五页内部信息架构、快照 Diff、队列恢复或时间线版本替换已经完成。

## 2. 实现与兼容核对

### 2.1 六页映射

- 创作页收纳短剧改编、无限画布、3D、互动和制片等既有底层入口。
- 声音页收纳音乐与配音；素材页不再重复呈现配音。
- 主导航和标题栏使用同一套页面归并逻辑，子模式仍使用原有 ID，不修改工程格式。
- 从配音点击素材主入口时过滤旧配音记忆，能够进入素材及其有效子模式。

### 2.2 首页任务入口

- 剪辑任务进入本地剪辑流程，不要求先配置 AI。
- 创作任务进入创作工作区。
- 音乐／MV 任务进入既有音乐工作台。
- 仅当前工程或真实最近工程存在时显示继续入口。
- 空白画布、3D、短剧、互动和 Website Sizzle 收进“更多创作”；最近工程和模板墙保留。

### 2.3 兼容决策

- 旧快捷键不按新视觉顺序重排：`Ctrl+4` 制片、`Ctrl+5` 剪辑、`Ctrl+6` 交付、`Ctrl+7` 声音保持原行为。
- 命令面板保留旧名称与别名，并补充首页、创作、制片和声音入口；旧 Produce 命令经实际 Enter 执行验证。
- 仅剪辑模式仍为主工具子集 105 个，不为显示素材入口而初始化制片能力。
- 本轮没有新增 MCP 能力，未修改 `schemas/mcp-tools.ssot.json`；真源仍为 148 个主工具、5 组、9 Resources、14 别名。

## 3. 最终实测结果

| 门禁 | 最终结果 |
|---|---|
| SSOT 严格同步 | `148/148`，`ssot_full_driven=true`，C++／TS 生成物一致 |
| 协议静态探活 | `148 tools, 5 groups, 9 resources, 14 aliases` |
| Studio 文案 | 扫描 59 个文件，硬编码中文 0、功能 emoji 0 |
| 测试标识 | 扫描 161 个文件，1043 个唯一静态值，冲突 0 |
| 前端单元测试 | **197/197 通过**，失败 0、取消 0、跳过 0 |
| Node／Web 类型检查 | 两套 TypeScript 配置均无错误 |
| 生产构建 | 成功；仅有既有 chunk 循环和动态／静态导入警告 |
| HTTP MCP E2E | **125/125 通过**，`called=148/148 missing=none` |
| CDP 点击级 UI | **49/49 通过**，`exceptions=0 consoleErrors=0` |
| 脚本语法 | 两份 E2E 脚本 `node --check` 通过 |

### 3.1 UI 专项覆盖

- M26 验证六页准确顺序、首页三任务卡、高级创作入口、模板墙、创作组制片入口、旧快捷键与旧 Produce 命令实际执行。
- M24 验证“配音 → 素材 → 群演”的返回路径，覆盖本轮修复的真实回归。
- M01、M08、M09、M12、M14、M19、M21、M23、M24 等旧入口假设已适配六页导航；既有功能没有因测试绕路而被跳过。
- 仅剪辑模式实测为 `stage-start / stage-edit / stage-deliver`，105 工具，`noTelaLog=true`。
- 1280×800 下既有底层工作区的文档、工作区、标题栏和状态栏溢出检查均为 0。
- 四主题现有对比度回归通过；采样最低值为 2.61／2.73／2.91／2.91，因此**不能将本结果表述为全部文本达到 WCAG AA**。

### 3.2 MCP 专项覆盖

全量 HTTP MCP 验收覆盖 148/148 工具、5 大分组、9 Resources、14 个别名、compact Schema、工程往返、DirectML／ONNX 路径、创作／剪辑／声音／交付既有能力以及 DNS Rebinding、SSRF 和协议安全门禁。最终汇总：

```text
=== MCP E2E Self-Test Summary: 125 passed, 0 failed ===
MCP SELFTEST OK
MCP.100pct_all_148_tools_called_and_passed — called=148/148 missing=none
```

### 3.3 点击级 UI 最终汇总

最后一次完整 UI 验收在 `App.tsx` 素材记忆修复之后执行：

```text
=== UI E2E Self-Test Summary: 49 passed, 0 failed ===
UI E2E SELFTEST OK
exceptions=0 consoleErrors=0
```

## 4. 实际执行命令

当前宿主默认 `node` 是客户端模拟运行时，完整测试使用真实 Node 22；Electron 依赖已就绪，本轮未重复安装。

### 4.1 静态门禁与类型检查

```bash
node --check scripts/mcp-e2e-selftest.mjs
node --check scripts/ui-e2e-selftest.mjs
node scripts/codegen-mcp-schema.mjs --check --strict-cpp
node scripts/check-mcp.mjs
node scripts/check-studio-i18n.mjs
node scripts/check-testid-conflicts.mjs
npx --yes pnpm --dir apps/desktop exec tsc --noEmit -p tsconfig.node.json
npx --yes pnpm --dir apps/desktop exec tsc --noEmit -p tsconfig.web.json
```

### 4.2 单测

在 `apps/desktop` 下执行，真实 Node 目录加入 PATH，以兼容剧组 Windows shim 用例：

```bash
npx --yes --package node@22 node -e "const {spawnSync}=require('child_process'),p=require('path');const script=require('./package.json').scripts['test:unit'];const args=script.replace(/^node\s+/,'').split(/\s+/);const env={...process.env,PATH:p.dirname(process.execPath)+p.delimiter+process.env.PATH};const r=spawnSync(process.execPath,args,{stdio:'inherit',env});process.exit(r.status??1)"
```

结果：`tests 197 / pass 197 / fail 0`。

### 4.3 构建、MCP 与 UI

```bash
npx --yes pnpm --config.verify-deps-before-run=false --dir apps/desktop build
npx --yes --package node@22 node scripts/mcp-e2e-selftest.mjs
npx --yes --package node@22 node scripts/ui-e2e-selftest.mjs
```

## 5. 测试基础设施修复

- `scripts/mcp-e2e-selftest.mjs` 的 scrub 子进程使用独立环境并移除 `ELECTRON_RUN_AS_NODE`，避免继承客户端模拟运行时。
- Windows ZIP 列表检查显式调用 `%SystemRoot%\System32\tar.exe`，避免误用 Git 的 GNU tar，并移除该系统 tar 不支持的 `--force-local`。
- `scripts/ui-e2e-selftest.mjs` 新增统一制片入口辅助函数，更新旧入口路径并增加 M26；这些调整用于验证新导航，不削弱既有断言。

## 6. 未执行项与原因

本批次未修改 `native/`、色彩／编解码、渲染性能、图标资源或发版流程，因此未重跑：

- `pnpm selftest` 与 `pnpm studio:selftest`；
- `pnpm format-check` 与 `pnpm bench`；
- `node scripts/make-icon.mjs --check` 与 `pnpm release:dry-run`。

本轮执行的是常规 `scripts/mcp-e2e-selftest.mjs` 全工具覆盖；未因 UI 改动额外宣称执行编码／渲染专用的 `test:mcp:full`。既有历史报告数字不冒充本轮结果。

## 7. 遗留事项与下一批入口

1. 素材页仍是既有工作区归并，统一媒体／参考资产浏览、筛选、预览、详情和引用视图尚未完成。
2. 首页待处理事项、统一任务中心、运行前检查和共享状态徽章尚未完成。
3. 创作、剪辑、声音、交付的内部深度改造仍按 32 号清单实施。
4. 首页最后对象／播放头恢复、按任务过滤模板和完整异常空态仍需真实状态支撑。
5. 调试截图保留在 `test-artifacts/ui-batch-a/`，不是本报告的产品交付物，也未擅自删除。

**下一批建议**：批次 B／P1-03，优先实施素材页统一媒体与参考资产工作台。先读真实类型和未提交改动，只做有现有数据源支撑的聚合；新增用户可见编辑能力须先登记 SSOT，删除、转换和版本替换必须带真实影响确认与回归。

## 8. 交付状态

- 改动存在于 DirectCut 本体 `apps/desktop` 与自动化脚本，不是仅修改独立原型。
- 文档已回写实施状态并纳入索引。
- 未提交、未推送代码；工作区中其他既有改动和未跟踪文件未被回滚或清理。
