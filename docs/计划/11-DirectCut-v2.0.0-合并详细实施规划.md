# DirectCut v2.0.0 合并详细实施规划

> **文档状态**：**已完成 · 阶段 0–5 全绿收口**（阶段 0–4 全栈终验及阶段 5 全局规则与跨智能体技能同步全部落地）· 终验见 [测试 40](../测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)，总结见 [总结 25](../总结/25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md)
> **上位文档**：[09-DirectStudio并入DirectCut合并实施计划.md](09-DirectStudio并入DirectCut合并实施计划.md)（总体路线）、[10-DirectCut-v2.0.0-UI合并规划.md](10-DirectCut-v2.0.0-UI合并规划.md)（UI 方案）
> **作者**：方知微 (Fang Zhiwei) (@superfang119) · `GPL-3.0-or-later OR Commercial`

---

## 一、已确认决策

| # | 决策 | 确认日期 |
|---|---|---|
| D1 | 合并后产品统一命名 **DirectCut** | 2026-12-18 |
| D2 | 合并后版本号 **v2.0.0** | 2026-12-18 |
| D3 | 最终形态为**单应用**；在原 5 阶段中插入「剪辑」作为第 5 阶段，共 6 阶段：开始 / 资产 / 编排 / 制片 / 剪辑 / 交付 | 2026-12-18 |
| D4 | 打开程序**默认进入「开始」启动台** | 2026-12-18 |
| D5 | `Ctrl+K` 合并为一个入口：**关键词 = 执行命令；以 `>` 开头 = 交给 Magic AI** | 2026-12-18 |
| D6 | 阶段快捷键改为 **`Ctrl+1–6`** | 2026-12-18 |
| D7 | v2.0.0 中 DirectStudio 来源的界面**只提供中文与英文** | 2026-12-18 |
| D8 | **Tela 由 DirectCut 管理与下载**：安装包不内置 Tela 与模型；DirectCut 提供 Tela 版本安装/切换与模型库下载、接管已有目录、断点续传与校验；未安装时剪辑功能完全可用。细则见 [12-DirectCut-v2.0.0-Tela外挂配置方案.md](12-DirectCut-v2.0.0-Tela外挂配置方案.md)（落到阶段 1.6、1.7、2.6、U1、U3、U5、阶段 4） | 2026-12-18 |

### 本规划采用的默认处理（如有异议请指出）

| # | 事项 | 默认处理 |
|---|---|---|
| A1 | D7 下日/法/德/韩四种语言怎么办 | 语言菜单仍保留 6 种（不削减 DirectCut 现有能力）；剪辑相关界面照常显示对应语言，AI 制片相关界面在这四种语言下回退为英文，并在语言菜单中标注「部分界面为英文」 |
| A2 | MCP 旧工具名兼容期 | v2.x 全系列保留旧名别名，v3.0.0 移除；调用旧名时在返回结果中附带“已更名”提示 |
| A3 | 打开某个工程后进入哪个阶段 | 程序启动固定进入「开始」；从启动台打开工程时，恢复该工程上次停留的阶段（新工程或首次打开：有分镜进「制片」，只有时间线进「剪辑」） |

---

## 二、总体路线与依赖

```mermaid
flowchart LR
  P0["阶段0 冻结基线"] --> P1["阶段1 代码迁入与core统一"]
  P1 --> P2["阶段2 MCP统一"]
  P1 --> U0["U0 设计体系与中英i18n"]
  U0 --> U1["U1 统一壳层"]
  U1 --> U2["U2 剪辑阶段嵌入"]
  P2 --> U3["U3 制片与剪辑数据打通"]
  U2 --> U3
  U3 --> U4["U4 交付合并"]
  U4 --> U5["U5 收尾与仅剪辑模式"]
  U5 --> P4["阶段4 v2.0.0发版"]
  P4 --> P5["阶段5 规则与技能同步"]
```

- UI 工作（U0–U5）必须在**阶段 1 完成后**开始：两套前端要在同一仓库、同一构建中才能合并。
- 阶段 2（MCP 统一）可与 U0–U2 并行，但必须在 U3 之前完成，因为“上时间线”会用到统一后的工具。
- 每个阶段结束都有验收门禁；**U1 完成后安排一次用户评审**（看新框架截图），确认后再继续。

---

## 三、前置阶段（引用总计划，补充细节）

### 阶段 0 · 冻结基线
| 任务 | 说明 |
|---|---|
| 0.1 | DirectCut 仓库 127 个未提交文件、DirectStudio 仓库 86 个未提交文件分别整理为本地提交，打标签 `pre-merge-2026-12`（**不推送远程**） |
| 0.2 | DirectCut 仓库新建分支 `merge/directstudio-v2` |
| 0.3 | 输出 `docs/测试/` 下两份清单：MCP 工具重叠清单（DirectCut 97 个 + DirectStudio 51 个逐个比对）、core API 差异清单 |
| 0.4 | 记录基线指标：DirectCut 冷启动时间、两套 E2E 通过数（DC UI 19 项、DS UI 35 项、DS MCP 51 项、两边 selftest） |

### 阶段 1 · 代码迁入与 core 统一
| 任务 | 说明 |
|---|---|
| 1.1 | 删除 DirectCut 仓库中旧版 `apps/studio`、`native/studio*`、`scripts/studio-*`，迁入 DirectStudio 最新代码 |
| 1.2 | DirectStudio 改为链接 DirectCut 的 `native/core`（新版 `room_io.cpp` 2668 行、`editor_model.cpp` 1756 行），按差异清单修复 |
| 1.3 | 合并 CMake：一棵树产出 `directcut-cli`、`directcut.node`、`directstudio-cli`、`directstudio_core.node` |
| 1.4 | **数据层前置**：在 core 的片段（clip）结构中增加可选元数据 `studioShotId`、`studioTakeId`；在 `.dcut` 工程中增加可选字段 `studioProjectPath` 指向同目录 `.dstudio`。两者均向后兼容旧文件 |
| 1.5 | 文档并入 DirectCut `docs/` 六大分类并重新编号 |
| 验收 | 同仓库内两套门禁全部通过（见总计划阶段 1） |

### 阶段 2 · MCP 统一
| 任务 | 说明 |
|---|---|
| 2.1 | 统一服务端口 `47920`；DirectStudio 原 `47921` 停用，客户端配置自动迁移 |
| 2.2 | 去重：重叠工具保留更完整的实现，另一方改为别名 |
| 2.3 | 工具分组：`edit` / `studio` / `media` / `export` 等，`tools/list` 默认暴露常用组，其余按需开启 |
| 2.4 | 新增工具 `studio_shots_to_timeline`（镜头 Take 追加到时间线，供 U3 与 Agent 使用） |
| 2.5 | 旧名别名与“已更名”提示（按 A2） |
| 验收 | 统一 MCP E2E 覆盖全部保留工具；别名可调用；`mcp:check` 通过 |

---

## 四、目标代码结构

单应用以 `apps/desktop` 为唯一桌面工程，`apps/studio` 在迁移完成后删除。

```
apps/desktop/src/
├─ main/
│  ├─ index.ts                 # 现有 DirectCut 主进程（2906 行），负责加载两个原生插件
│  ├─ studio/                  # 迁入 DirectStudio 主进程逻辑（原 307 行 + byoaAgents / mcpHosts / studioBridge）
│  └─ ……                       # 现有 mcpServer / magicOrchestrator / exportQueue 等
├─ preload/
│  └─ index.ts                 # 同时暴露 window.directCut 与 window.directStudio（保留两个命名空间，减少改动）
└─ renderer/src/
   ├─ shell/                   # 新：全局壳层
   │  ├─ stages.ts             # 6 阶段定义、子视图、Ctrl+1–6、阶段记忆
   │  ├─ AppShell.tsx          # 侧栏 + 标题栏 + 工作区 + 状态栏
   │  ├─ StageRail.tsx
   │  ├─ TitleBar.tsx          # 由 DC TopTitleBar 改造：工程页签 + 面包屑 + ⌘K + 主操作 + 窗口控制
   │  ├─ StatusBar.tsx         # 合并 DC 顶栏状态 + DS 状态栏
   │  ├─ TaskCenter.tsx        # 渲染 / 超分 / 导出统一任务中心
   │  ├─ CommandPalette.tsx    # ⌘K：命令 + “>” Magic AI
   │  ├─ NotificationCenter.tsx
   │  └─ useGlobalShortcuts.ts # 全局键 + 按阶段分发
   ├─ stages/                  # 新：每个阶段一个容器
   │  ├─ StartStage.tsx  AssetsStage.tsx  ComposeStage.tsx
   │  ├─ ProduceStage.tsx
   │  ├─ EditStage.tsx         # 从 DC App.tsx（4649 行）抽出的剪辑工作区
   │  └─ DeliverStage.tsx
   ├─ studio/                  # 迁入 DirectStudio 渲染组件（AssetBrowser、ShotInspector、CanvasStudioView 等）
   ├─ components/              # 现有 DirectCut 组件（保持原位）
   ├─ i18n/                    # 现有 i18n.ts / i18nExtra.ts / i18nWaveB.ts + 新增 i18nStudio.ts（zh-CN、en）
   └─ styles/
      ├─ theme.css             # DC 设计体系（唯一令牌来源）
      ├─ studio-alias.css      # 过渡期：DS 令牌 → DC 令牌别名层（U5 结束前删除）
      └─ ……
```

---

## 五、UI 实施细则（U0–U5）

### U0 · 设计体系对齐与中英 i18n 基础

| 任务 | 内容 | 验收 |
|---|---|---|
| U0.1 令牌别名层 | 新建 `studio-alias.css`：`--bg-0→--bg`、`--bg-1→--panel`、`--bg-2→--sheet`、`--bg-3→--raised`、`--border→--stroke`、`--border-hi→--control`、`--text-0→--text`、`--text-1→--text-dim`、`--text-2→--text-faint`；`--accent` 两边一致无需映射；DS 的 `--green/--purple/--amber/--red` 补进 DC 四套主题 | DS 全部页面在 DC 暗黑/深灰/琥珀/亮色四套主题下截图无白底白字、无控件隐身 |
| U0.2 主题切换 | DS 原“暗/亮”切换改为 DC 的四套主题选择，统一存储键 | 四套主题切换后所有阶段即时生效 |
| U0.3 图标 | DS 组件中的 emoji 图标替换为 DC `Icons.tsx` 图标；缺失图标补进 `Icons.tsx` | 全部阶段无 emoji 作为功能图标 |
| U0.4 i18n 接入 | 新建 `i18nStudio.ts`（zh-CN、en 两本字典），沿用 DC 的 `getTranslations` 机制；DS 组件文案全部改为字典取值；日/法/德/韩回退英文（按 A1） | 中英切换后 DS 来源界面无遗漏中文/英文；新增静态检查脚本扫描 `studio/` 目录下硬编码中文，结果为 0（测试正则与注释除外） |
| U0.5 密度 | 全局「紧凑 / 标准」密度设置（来自 DS 第二轮方案），作用于两边组件 | 两档切换下 1280 无溢出 |

### U1 · 统一壳层

**6 阶段定义（`shell/stages.ts`）**

| 阶段 | testid | 快捷键 | 子视图（testid） | 默认子视图 |
|---|---|---|---|---|
| 开始 | `stage-start` | `Ctrl+1` | 启动台 `mode-home` · 短剧改编 `mode-adapt` | 启动台 |
| 资产 | `stage-assets` | `Ctrl+2` | 素材库 `mode-assets` · 生成与编辑 `mode-image` · 超分 `mode-upscale` | 素材库 |
| 编排 | `stage-compose` | `Ctrl+3` | 无限画布 `mode-canvas` · 3D 预演 `mode-director3d` · 互动分支 `mode-interactive` | 无限画布 |
| 制片 | `stage-produce` | `Ctrl+4` | 分镜制片台 `mode-video` | — |
| **剪辑** | `stage-edit` | `Ctrl+5` | 时间线 `mode-edit-timeline` · 多机位 `mode-edit-multicam` · 脚本/转写 `mode-edit-script` · 画廊 `mode-edit-gallery` | 时间线 |
| 交付 | `stage-deliver` | `Ctrl+6` | 成片导出 `mode-export` · 多语种本地化 `mode-localization` · 分享与模板 `mode-share` · 版本快照 `mode-versions` | 成片导出 |

- 只有 1 个子视图时隐藏子标签条（如制片）。
- 程序启动进入「开始」（D4）；阶段与子视图按工程记忆（A3）。

**标题栏（由 DC `TopTitleBar` 改造）**

| 区域 | 内容 | testid |
|---|---|---|
| 左 | Logo · 工程页签（保留 DC 多工程）· 新建页签 | 沿用 DC 现有 |
| 页签右键 / 下拉 | 新建 · 打开 · 保存 · 另存为 · 导出便携包 · 从模板新建 · 最近工程 | `btn-project-menu`、`btn-templates`、`btn-export-bundle` |
| 中 | 阶段 › 子视图面包屑 + 子标签条 | `stage-subtabs` |
| 右 | `⌘K` 入口 · 阶段主操作（每阶段唯一）· 窗口控制 | `btn-command-palette`、`btn-stage-primary-action` |

**各阶段主操作（全局唯一，页面内不再重复）**

| 阶段 | 主操作 |
|---|---|
| 开始 | 新建工程 |
| 资产 | 导入素材 |
| 编排 | 自动排版 |
| 制片 | 批量 Draft |
| 剪辑 | 导出（跳转交付阶段并预选当前时间线） |
| 交付 | 开始导出 |

**状态栏**：GPU/显存 · Tela 热机数 · 任务中心（渲染/超分/导出进度与取消，`statusbar-task-center`）· MCP（统一端口）· BYOA · 语言 · 主题 · 通知（只计错误与警告）。

**⌘K（D5）**

| 输入 | 行为 |
|---|---|
| 关键词 | 模糊匹配命令（切阶段与子视图、新建镜头、渲染当前镜头、批量 Draft、上时间线、导出、体检、保存、切主题、切语言、打开设置……），回车执行；空输入时显示最近使用 |
| `>` + 自然语言 | 交给 DC Magic AI 编排器；面板内显示模型通道切换（本地快路径 / Claude / Codex / API·Ollama）与 Draft 审阅入口 |
| `Esc` | 关闭 |

DC 原 `MagicBar` 不再作为独立弹层，其模型设置迁到「设置 › Magic AI」。

**快捷键作用域（D6）**

| 作用域 | 键位 |
|---|---|
| 全局 | `Ctrl+1–6` 切阶段 · `Ctrl+K` 命令面板 · `Ctrl+S/O/Z/Y` · `Ctrl+Tab` 切工程页签（沿用 DC）· `Esc` |
| 剪辑阶段 | DC 现有完整键位表（播放、逐帧、J/K/L 穿梭、刀片、波纹修剪、入出点、标记、复制粘贴属性等）不变 |
| 制片阶段 | `R` 渲染当前镜头 · `Shift+R` 批量 Draft · `←/→` 切镜头 · `[ ]` 切 Take |
| 输入框聚焦时 | 除 `Ctrl+S`、`Esc` 外全部不响应 |

DC 快捷键面板（`ShortcutsModal`）扩展为按作用域分组显示。DS 原裸数字 `1–5` 取消。

**U1 验收**：DC 原顶栏控件逐项按 [10 号规划 3.1 表](10-DirectCut-v2.0.0-UI合并规划.md) 找到新位置；`Ctrl+1–6`、⌘K 两种用法可用；启动进入「开始」；**提交 6 阶段 × 1920/1280 截图给用户评审**。

### U2 · 剪辑阶段嵌入

| 任务 | 内容 |
|---|---|
| U2.1 抽出 `EditStage.tsx` | 把 DC `App.tsx` 中资源坞 / 预览 / 检视器 / 时间线 / 旁白条 / 转写面板整体迁入，壳层只保留全局状态 |
| U2.2 顶栏按钮迁移 | 画廊 / 多机位 / 脚本 → 剪辑子视图；一键混剪 / 自动字幕 / 代理 → 时间线工具条右侧「AI 工具 ▾」；体检 → 交付工具区 + ⌘K；快照 → 交付「版本快照」 |
| U2.3 弹窗改页面 | 多机位（`MulticamModal`）、画廊（`VisualGalleryModal`）改为子视图内嵌 |
| U2.4 E2E 迁移 | DC 原 19 项 UI E2E 改为先点 `stage-edit` 再操作 |
| 验收 | DC 原 19 项全部通过；剪辑阶段截图与 v1.5.0 基线（`outputs/ui_merge_baseline/`）对比，四区比例与功能一致 |

### U3 · 制片与剪辑数据打通

| 任务 | 内容 | 依赖 |
|---|---|---|
| U3.1 上时间线 | 制片阶段「上时间线 ▾」：当前镜头 / 选中镜头 / 全部镜头，按故事板顺序追加到当前时间线的 V1/A1，片段携带 `studioShotId`、`studioTakeId`，并在时间线加镜头编号标记；完成后提示“前往剪辑” | 1.4、2.4 |
| U3.2 生成片段页签 | 剪辑资源坞新增第 8 页签「生成片段」：列出各镜头当前 Take，可拖上时间线 | 1.4 |
| U3.3 新版本提示 | 镜头切换或重渲 Take 后，时间线上对应片段显示“有新版本”角标，点击替换（保留原入出点） | 1.4 |
| U3.4 回跳制片 | 选中带 `studioShotId` 的片段时，检视器顶部显示“返回制片修改此镜头” | 1.4 |
| U3.5 素材库合并 | 资产阶段素材库顶部切换「参考资产 / 剪辑媒体」；剪辑媒体与 DC 媒体库同源 | — |
| U3.6（可选） | 制片监看器改用 DC 预览引擎（帧精确、统一传输控制） | — |
| 删除 | DS 原「送入 DirectCut / 导出 `.room` / 在 DirectCut 中打开」入口全部移除（`.room` 导出能力保留在交付阶段，供外部使用） | — |
| 验收 | 端到端 E2E：模板新建 → 生成 2 个镜头 → 上时间线 → 剪辑阶段修剪 → 交付导出，全程不离开程序；替换新版本后片段入出点不变 |

### U4 · 交付合并

| 任务 | 内容 |
|---|---|
| U4.1 成片导出页面 | DC `ExportModal` 改为页面：左参数（平台预设、格式编码、字幕与响度、FCPXML、`.room`）· 右大尺寸预览 + 自检摘要；DS 原导出卡片的平台预设并入 |
| U4.2 本地化 | 沿用 DS 多语种本地化（台词翻译、48kHz 配音、`.srt` 包） |
| U4.3 分享与模板 | 沿用 DS 分享清单、便携包、保存为模板 |
| U4.4 版本快照 | DC `VersionHistoryModal` 改为子视图 |
| U4.5 工程体检 | DC 体检与 DS 发射前巡检合并为一个「工程体检」，结果统一展示 |
| U4.6 任务中心 | DC 导出队列（`exportQueue.ts`）接入状态栏任务中心 |
| 验收 | DC 与 DS 导出相关 E2E 全部通过；导出进度只在任务中心显示一处 |

### U5 · 收尾

| 任务 | 内容 |
|---|---|
| U5.1 仅剪辑模式 | 设置「隐藏 AI 阶段」：侧栏只剩 开始 / 剪辑 / 交付，Tela 运行时与 studio 插件不加载 |
| U5.2 别名层清理 | DS 样式改写为原生 DC 令牌，删除 `studio-alias.css` |
| U5.3 testid 冲突清理 | 全量扫描两边 `data-testid`，冲突项加前缀，同步 E2E |
| U5.4 DS 第二轮遗留项 | 并入处理 DS 第二轮方案中仍适用的项：紧凑素材库自适应列数、绘图参数台分页、占位卡与空状态、画布悬浮面板避让（其余已被本规划覆盖） |
| U5.5 E2E 合并 | DC 19 + DS 35 项合并为一套 UI E2E，并新增合并专项（见第六节） |
| 验收 | 全部门禁通过；截图矩阵核查通过；冷启动指标达标 |

---

## 六、测试与验收计划

### 6.1 门禁（每个 U 步骤结束都跑）
1. `build:native` · `build:addon`（两个插件）
2. `selftest`（DirectCut）· `studio:selftest`（45 项基线）
3. `typecheck` · `build` · `test:unit`
4. `mcp:check` · `test:mcp`（统一 MCP）
5. `test:ui`（合并后的 UI E2E）

### 6.2 合并专项 E2E（新增）
| 编号 | 场景 |
|---|---|
| M01 | 启动进入「开始」；`Ctrl+1–6` 切换 6 阶段并记忆子视图 |
| M02 | ⌘K 关键词执行命令；`>` 前缀交给 Magic AI（本地快路径）并生成 Draft |
| M03 | 剪辑阶段 DC 键位与制片阶段键位互不干扰（如 `←/→` 在剪辑为逐帧、在制片为切镜头） |
| M04 | 上时间线：2 个镜头追加到 V1/A1，标记与元数据正确 |
| M05 | 重渲 Take 后时间线出现“有新版本”，替换后入出点不变 |
| M06 | 片段回跳制片定位到对应镜头 |
| M07 | 任务中心同时显示渲染与导出任务并可取消 |
| M08 | 中英切换：全部阶段无遗漏文案；日/法/德/韩下 AI 阶段回退英文且有标注 |
| M09 | 四套主题切换全部阶段无隐身控件 |
| M10 | 仅剪辑模式：侧栏 3 阶段、不加载 Tela |
| M11 | 旧 `.dstudio` / `.dcut` / `.room` 工程可正常打开 |
| M12 | 1280×800 下 6 阶段无溢出、无裁切、无遮挡 |

### 6.3 截图核查矩阵
| 维度 | 范围 |
|---|---|
| 暗黑主题 · 中文 | 6 阶段全部子视图 × 1920 与 1280 |
| 英文 · 暗黑 | 6 阶段全部子视图 × 1920 |
| 深灰 / 琥珀 / 亮色 · 中文 | 6 阶段默认子视图 × 1920 |

### 6.4 性能指标
- 仅剪辑模式冷启动 **不慢于** DirectCut v1.5.0 基线（阶段 0.4 记录）。
- 完整模式冷启动与基线对比记录在验收报告中，Tela 只在进入 AI 阶段时初始化。

---

## 七、执行组织（沿用 Swarm，严格文件所有权）

| 角色 | 负责 | 独占范围 |
|---|---|---|
| 工程迁移 | 阶段 0、1（仓库、CMake、core 统一、数据层 1.4） | `native/**`、根 `package.json`、`scripts/` 构建脚本 |
| MCP 统一 | 阶段 2 | `native/mcp/**`、`native/studio_mcp/**`、`apps/desktop/src/main/mcp*` |
| 壳层 | U0.1–U0.3、U0.5、U1、U5.1 | `renderer/src/shell/**`、`styles/theme.css`、`styles/studio-alias.css`、`main/index.ts` 中窗口与 IPC 部分 |
| 剪辑迁移 | U2、U4 | `renderer/src/stages/EditStage.tsx`、`DeliverStage.tsx`、DC `components/**` |
| 制片迁移 | U0.4（i18n 抽取）、U3、U5.4 | `renderer/src/studio/**`、`stages/Start|Assets|Compose|ProduceStage.tsx`、`i18n/i18nStudio.ts` |
| 验收 | 每步门禁、合并专项 E2E、截图矩阵、文档 | `scripts/*e2e*`、`docs/测试/**`、`docs/总结/**` |
| 文档 | 计划、设计文档与索引 | `docs/计划/**`、`docs/模块设计/**`、`docs/需求/**` |

- `App.tsx` 与 `preload` 在 U1 期间只由「壳层」修改；U2 起 `App.tsx` 逐步缩减为壳层入口。
- 每步结束由验收角色出报告，协调者抽查截图后进入下一步。

---

## 八、风险清单

| 风险 | 等级 | 应对 |
|---|---|---|
| core 分叉导致 DirectStudio 行为变化 | 高 | 阶段 0 差异清单；以 DS 45 项 selftest、51 项 MCP E2E 为回归基准 |
| DC `App.tsx` 4649 行拆分引入回归 | 高 | U2 只搬迁不改逻辑；以 DC 19 项 UI E2E 和基线截图对比把关 |
| 快捷键冲突 | 中 | 作用域分发 + M03 专项测试 |
| 两边 `data-testid` 冲突 | 中 | U5.3 全量扫描 + 加前缀 |
| i18n 抽取遗漏 | 中 | U0.4 静态扫描脚本纳入门禁 |
| 内部“v2.0.0 Wave2”命名与对外 v2.0.0 混淆 | 低 | 发版前将 `docs/模块设计/07` 标题与 `mcp_tools_v200.cpp` 等内部命名改为“Wave2” |
| 仅剪辑用户启动变慢 | 中 | 仅剪辑模式 + 冷启动指标 |

---

## 九、发版与收尾（阶段 4–5 摘要）

- **阶段 4**：版本号 `v2.0.0`（根 `package.json`、`apps/desktop/package.json`、CMake `project(... VERSION 2.0.0)`）；单一安装包与便携版；中英 README 与发版说明；DirectStudio 独立仓库 README 改为指向 DirectCut 并归档。
- **阶段 5**：更新全局规则路由（`01-ai-media-h3.md`）与技能（`video-editing-studio`、`directcut-editor`、`directstudio-director`、`directstudio-short-drama`），把“DirectStudio + DirectCut 两个工具”改为 DirectCut v2.0.0 单一入口；按您的规则在实机验证通过后再改技能。

---

## 十、开工前需确认

1. 第一节「默认处理」A1–A3 是否同意？
2. 阶段 0 需要把两个仓库当前的未提交改动（DirectCut 127 个、DirectStudio 86 个文件）整理成**本地提交**并打标签，是否同意执行？（不推送远程）
