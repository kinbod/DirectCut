# DirectStudio 并入 DirectCut 合并实施计划

> **文档状态**：**已完成 · 阶段 0–5 全绿收口**（含全栈终验、发版干跑与全局规则/跨智能体技能统一同步）· 终验见 [测试 40](../测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)，总结见 [总结 25](../总结/25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md)
> **目标仓库**：`E:\codexproject\自动剪辑`（DirectCut）
> **被并入仓库**：`E:\codexproject\DirectStudio`（DirectStudio）
> **作者**：方知微 (Fang Zhiwei) (@superfang119) · `GPL-3.0-or-later OR Commercial`

---

## 一、现状事实（2026-12-18 实测盘点）

| 项目 | DirectCut | DirectStudio |
|---|---|---|
| 仓库位置 | `E:\codexproject\自动剪辑` | `E:\codexproject\DirectStudio` |
| 最新提交 | `393f6bd` v1.5.0（提交说明：89 MCP 工具） | `9b9c478` Tela v0.5.23 适配 |
| 未提交变更 | 127 个文件 | 86 个文件（Round-1~3 全部改动均未提交） |
| 桌面端 | `apps/desktop`（CapCut 式四区布局，41 个 TSX） | `apps/studio`（五阶段壳层，App.tsx 1858 行） |
| MCP | `native/mcp`（89 工具） | `native/studio_mcp`（51 工具 / 7 Resources） |
| 共享底层 | `native/core`（`room_io.cpp` 2668 行、`editor_model.cpp` 1756 行，9 个头文件） | `native/core` 是**旧快照**（`room_io.cpp` 1319 行、`editor_model.cpp` 537 行，8 个头文件） |

**两个关键发现：**

1. **DirectCut 仓库里已经有一份 DirectStudio 的早期副本**：`apps/studio`（App.tsx 只有 451 行、5 个组件）、`native/studio*`、`scripts/studio-*`，以及 `package.json` 中全套 `studio:*` 脚本和 `pnpm-workspace` 的 `apps/*` 配置。也就是说，DirectStudio 最初就在 DirectCut 的 monorepo 里孵化，后来才拆出独立仓库继续迭代。**合并在工程上属于“回归”，脚手架已经就位。**
2. **共享 core 已严重分叉**：DirectStudio 用的是旧版 DirectCut core，合并时必须让 DirectStudio 改用 DirectCut 的新 core，并修复由此产生的 API 不兼容。这是合并中最主要的技术风险。

---

## 二、最终形态选项

| 方案 | 说明 | 优点 | 代价 |
|---|---|---|---|
| **A. 单应用深度合并** | 只保留一个桌面程序。DirectStudio 的五阶段成为 DirectCut 内的“AI 制片”工作区，DirectCut 的时间线编辑器直接作为流程中的「剪辑」阶段 | 一个窗口走完全流程，不再需要导出 `.room` 再切换程序；只装一个安装包 | UI 整合工作量最大；需要处理两套设计语言；不做 AI 的用户也会加载更多代码（需按需加载 Tela） |
| **B. 同仓双应用** | 代码回到 DirectCut monorepo，共用 core、构建、测试与发版流程，但仍是两个桌面程序 | 风险小、可快速完成；两个程序各自保持轻量 | 用户仍要在两个程序间切换；MCP 仍是两个服务 |
| **推荐：先 B 后 A** | 第 1–2 阶段完成同仓合并与 core 统一（即方案 B，可独立交付）；第 3 阶段起再做单应用 UI 整合 | 每一步都可验收、可回退；第 2 阶段结束后即可停下 | 总周期最长 |

---

## 三、分阶段计划（按推荐路线）

### 阶段 0 · 冻结基线（前置，必须先做）
1. 两个仓库各自把当前未提交改动整理成本地提交（DirectCut 127 个、DirectStudio 86 个），打标签 `pre-merge-2026-12`。**不推送远程**，除非您另行要求。
2. 在 DirectCut 仓库新建分支 `merge/directstudio`，后续所有合并工作在该分支进行。
3. 输出两份清单：
   - **MCP 工具重叠清单**：逐个比对 89 + 51 个工具，标出功能重复项（已知候选：粗剪导出、字幕、超分、FFmpeg 滤镜、媒体 QA、工程健康检查、`.room` 打开）。
   - **core API 差异清单**：列出 DirectStudio 调用的 core 函数在新版 core 中的签名变化。

**验收**：两仓库工作区干净、标签存在、两份清单落盘。

### 阶段 1 · 代码迁入与 core 统一（方案 B 的主体）
1. 删除 DirectCut 仓库中的旧版 `apps/studio`、`native/studio*`、`scripts/studio-*`，换成 DirectStudio 独立仓库的最新代码。
2. 删除 DirectStudio 自带的旧 `native/core`，统一链接 DirectCut 的 `native/core`；按阶段 0 的差异清单修复编译与行为差异。
3. 合并 CMake：一棵 `native/CMakeLists.txt` 同时产出 `directcut-cli`、`directcut.node`、`directstudio-cli`、`directstudio_core.node`。
4. 合并 `package.json` 脚本（已有 `studio:*` 前缀，更新为新版命令集）、合并 `third_party`、`skills/`、`scripts/`。
5. 文档迁移：DirectStudio 的 `docs/` 并入 DirectCut 的 `docs/` 六大分类，统一重新编号，所有 `INDEX.md` 同步更新。

**验收**：在 DirectCut 仓库内同时跑通两套门禁——
- DirectCut：`build:native`、`build:addon`、`selftest`、`typecheck`、`build`、`test:unit`、`test:mcp`、`test:ui`
- DirectStudio：`studio:build:native`、`studio:build:addon`、`studio:selftest`（45/45）、`studio:typecheck`、`studio:build`、`studio:test:unit`（12/12）、`studio:test:mcp`（51/51）、`studio:test:ui`（35/35）

### 阶段 2 · MCP 统一与工具精简
1. 提供一个统一入口（如 `directcut-cli --mcp`），同时承载剪辑与制片两组工具。
2. 处理工具数量膨胀（89 + 51 ≈ 140）：
   - 合并重复工具，保留更完整的一方实现；
   - 按工具集分组（如 `edit` / `studio` / `media` / `export`），`tools/list` 默认只暴露常用集，其余通过分组开关或 Resource 指引按需加载；
   - 旧工具名保留一段时间的兼容别名，避免已接入的 Agent 配置失效。
3. 更新 BYOA 一键接入、`directcut-editor` / `directstudio-director` 等技能说明与 MCP Resources。

**验收**：统一 MCP 的 E2E 覆盖全部保留工具，旧名称别名可用，`mcp:check` 通过。

> **第 2 阶段结束即为方案 B 的完整交付点**，可以在此停下评估是否继续做单应用整合。

### 阶段 3 · 单应用 UI 整合（方案 A）
1. 以 DirectStudio 的五阶段壳层为外框（左侧阶段导航、底部状态栏、命令面板），把 DirectCut 的四区剪辑界面作为「剪辑」阶段嵌入，替代现在的“导出 `.room` → 打开 DirectCut”流程。
2. 工程数据打通：`.dstudio` 制片工程与 `.room` 剪辑时间线在内存中直接转换，镜头 Take 一键上时间线，剪辑结果可回溯到对应镜头。
3. 统一设计规范：颜色、字号、密度、图标、快捷键（两边已有的快捷键做冲突梳理）。
4. 性能：Tela 运行时与 GPU worker 改为按需加载，只做剪辑时不初始化 AI 引擎，保证启动速度不退化。
5. 两个 Node 插件合并或按需加载，打包为单一安装包。

**验收**：单程序内完成“模板 → 生成 → 剪辑 → 导出”全流程 E2E；冷启动时间与改造前的 DirectCut 对比不退化；1920 与 1280 双视口截图核查。

### 阶段 4 · 发版与收尾
1. 版本号建议升为 **DirectCut v2.0.0**（产品形态变化）。
2. 生成单一安装包与便携版；更新多语 README、THIRD_PARTY_NOTICES、商标与许可文件。
3. DirectStudio 独立仓库归档：README 改为指向 DirectCut，不再单独发版。

### 阶段 5 · 规则与技能同步
- 更新您的全局规则与路由（`01-ai-media-h3.md`、`video-editing-studio`、`directstudio-director`、`directstudio-short-drama`、`directcut-editor` 等技能），把“DirectStudio 制片 + DirectCut 精剪”两工具描述改为合并后的单一入口。
- 按您的规则，修改 AI 媒体技能前需实机验证，这一步会在阶段 3 的真机 E2E 通过之后进行。

---

## 四、主要风险与应对

| 风险 | 应对 |
|---|---|
| core 分叉导致 DirectStudio 编译或行为不一致 | 阶段 0 先出差异清单；阶段 1 以 DirectStudio 的 45 项 selftest 与 51 项 MCP E2E 作为回归基准 |
| MCP 工具过多，Agent 选错工具 | 阶段 2 去重 + 分组按需加载 + 兼容别名 |
| 两仓库都有大量未提交改动，合并时混乱 | 阶段 0 先各自提交、打标签、在独立分支操作，随时可回退 |
| 单应用启动变慢、显存被提前占用 | 阶段 3 将 Tela 按需加载，并把冷启动时间列为验收指标 |
| 两套 UI 设计语言冲突 | 阶段 3 先统一设计规范，再嵌入剪辑界面 |

---

## 五、待确认事项

1. **最终形态**：按推荐“先 B 后 A”，还是只做 B（同仓双应用），或者直接做 A？
2. ~~**合并后的产品名**~~ **已确认（2026-12-18）**：统一命名为 **DirectCut**，制片作为其中的工作区。
3. ~~**版本号**~~ **已确认（2026-12-18）**：合并后发布 **DirectCut v2.0.0**。UI 合并细化见 [10-DirectCut-v2.0.0-UI合并规划.md](10-DirectCut-v2.0.0-UI合并规划.md)。
4. **MCP 兼容**：已接入的 Agent 配置里旧工具名需要保留多久的兼容别名？
5. **DirectStudio 第二轮 UI 优化**（`DirectStudio/docs/需求/06`）：是否在合并完成后，放到统一界面里一起处理？
