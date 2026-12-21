# DirectCut 项目级工程与验收铁律（Workspace Rules）

凡在本仓库（**`DirectCut`**，原 OpenEditroom，已于 **`v2.0.0`** 将兄弟项目 `DirectStudio` 深度合并为单应用，于 **`v2.1.0`** 吸纳双轨算力网关、跨集剧集资产圣经与 24 套模板 Remix，于 **`v2.2.0`** 落地多 Agent 剧组指挥舱、单卡 GPU 串行锁与导演批注闭环，于 **`v2.3.0`** 落地时间轴原地生成、静默清洗与 6 维排分器、Spend Desk 预算熔断与本地 ETA 预测，并于 **`v2.4.0`** 落地 2D 俯视走位与 12 套经典场记机位覆盖、Overnight Batch Hunt 夜间挂机选片与晨报、跨模型色彩中值拉齐 / BGM 小节对齐循环 / FCP7·EDL·ZIP 交换导出、`#141 build_website_sizzle` 与 5 套算力预设，远端仓库 `https://github.com/superfang-119/DirectCut`）进行任何功能开发、Bug 修复、AI 制片/剪辑/渲染/音频修改或桌面端改版，必须严格遵守以下交付门禁：

## 1. 单应用形态与合规红线（`v2.4.0`）
- **唯一单应用架构**：全仓以 `apps/desktop`（`@directcut/desktop`）为唯一桌面端，提供统一 **6 阶段工作台**（开始 / 资产 / 编排 / 制片 / 剪辑 / 交付，`Ctrl+1–6` 切换，默认进入「开始」启动台；支持「仅剪辑模式」隐藏 AI 阶段且冷启动零 Tela 探测）。
- **严禁捆绑 Tela 与大模型权重**：安装包与源码仓库**绝对不得包含** `tela.exe`（`BUSL-1.1`）、`tela_w4a4` DLL 或任何 `.safetensors`/`.onnx`/`.bin` 大模型权重文件，由内置 `TelaEngineManager` 在用户明示确认许可后直接从官方或自选镜像源按需下载至用户本机目录，或零拷贝接管本机已有目录。源码中（测试样例除外）**零硬编码本机盘符绝对路径**。
- **对外合规脱敏**：任何对外 README、文档、界面文案、代码注释与发版说明严禁露出非本地商业云服务名称；作者统一署名 `方知微 (Fang Zhiwei) (@superfang119)`。

## 2. 强制双轨全栈自测门禁（缺一不可，提交前必跑）
每次开发或修改完功能后，**必须在本地真机通过以下全套自测后方可提交与汇报完成**：
1. **SSOT 与前端静态门禁**：
   - `node scripts/codegen-mcp-schema.mjs --check --strict-cpp`：要求 `schemas/mcp-tools.ssot.json` 与 C++/TS 生成物 **141/141** 100% 同步（`ssot_full_driven=true`）；
   - `node scripts/check-studio-i18n.mjs`：要求 `apps/desktop/src/renderer/src/studio/` 下 **0 硬编码中文、0 功能 emoji**；
   - `node scripts/check-testid-conflicts.mjs`：要求全量 `data-testid` **0 冲突**。
2. **C++20 原生自测**（改动 `native/` 时必跑）：
   - 串行编译 CLI（`directcut-cli.exe`）与唯一 Node-API 插件（`directcut_core.node`）（`-j 4`，绝不并行跑两个 MSBuild；若 `directcut_core.node` 或 DLL 被用户桌面窗口锁定，用 NTFS 热改名替换，**严禁强杀用户已打开的桌面窗口**）；
   - 运行 `pnpm selftest`（`directcut-cli.exe --selftest`），要求 **0 failed (`SELFTEST OK`，v2.4.0 基线 `338/338`)**；改动制片底层引擎时同步运行 `pnpm studio:selftest`（`57/57`）；涉及色彩/编解码或 4K60+ 性能改动时同步运行 `pnpm format-check`（色卡与 H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ 往返）与 `pnpm bench`（4K60+ WGSL 合成、双槽 Staging Ring、常驻纹理缓存与倒放基准）。
3. **前端单测、类型检查与构建**（改动 `apps/desktop/` 时必跑）：
   - 运行 `pnpm test:unit && pnpm typecheck && pnpm build`（`@directcut/desktop`，v2.4.0 基线 `122/122` 单测）零错误通过；改动图标、资源目录或发版流程时同步运行 `node scripts/make-icon.mjs --check` 与 `pnpm release:dry-run`（断言输出 `v2.4.0`、`DRY-RUN OK`，且不包含 Tela 二进制与模型权重）。
4. **真实 MCP 探活、全量 HTTP MCP 与 CDP 点击级 UI 端到端自测（每次功能开发完毕强制必跑，不得仅凭单测或编译通过宣告完成！）**：
   - **Stdio 协议探活**：运行 **`pnpm mcp:check`**，必须通过 **`141 tools, 5 groups, 9 resources, 14 aliases`** 校验；
   - **全量 HTTP MCP E2E**：常规变动运行 **`pnpm test:mcp`**，涉及编码/渲染/合成/导出格式变更运行 **`pnpm test:mcp:full`**（自动拉起隔离临时端口与子进程的最新版 DirectCut Electron 实例，经统一端口 `:47920/mcp` 校验 **141/141 统一工具**、5 大分组 `edit(61)/studio(38)/media(12)/export(7)/system(23)`、9 Resources、14 个 v2.x A2 兼容别名、`?compact=1` Schema 瘦身、`studio_shots_to_timeline` 制片上时间线、`timeline_generative_edit` 原地生成、`build_website_sizzle` 一键多轨宣传片与 SSRF 防护、`manage_stage3d` 2D 走位与 12 套覆盖、`batch_render_shots` 夜间挂机选片与晨报、`set_grade` 自动色彩拉齐、`auto_edit(fit_bgm_bars)`、`export(fcp7_xml|edl|interchange_zip)`、`manage_engine` 5 GB / 许可确认门禁 / ETA 预测 / 白话报错、`manage_providers` 脱敏路由 / 5 套预设 / Spend Desk 预算熔断、`manage_series_bible` 跨集圣经与 `24` 套模板 `remix`/`sync_feed`、`manage_agent_crew` 多工位与单卡 GPU 锁、`manage_director_notes` 导演批注闭环、`.dcut` v2 / `.room` / `.dstudio` 无损往返、DirectML 真权重推理、声明式特效与转场包、4K60/AV1/ProRes/10-bit HLG 导出、DNS Rebinding / SSRF / 双头软断连安全门禁，强制通过 `MCP.100pct_all_141_tools_called_and_passed` [`called=141/141 missing=none`]，结束后自动回收临时进程）；
   - **CDP 点击级 UI 自动化**：涉及桌面界面布局、6 阶段壳层、主题、多语言、弹窗或交互路径改动时运行 **`pnpm test:ui`**（纯 Node 22 零依赖真实 Electron CDP 点击级 UI 自动化，v2.4.0 涵盖 `UI.01–23` + `M01–19` 合并、创作画布 `v2.5`、算力网关、剧集圣经、24 套模板、多 Agent 剧组指挥舱、时间轴原地生成弹窗、Website Sizzle、2D 走位面板、夜间挂机选片弹窗与 FCP7/EDL/ZIP 导出，强制要求 `exceptions=0, consoleErrors=0` 与四主题对比度、1280×800 零溢出及真实像素渲染核验）。

## 3. 100% AI 可控、三格式兼容与回归沉淀原则
- **新增任何用户可见功能或编辑/制片能力**，必须先登记至唯一真源 `schemas/mcp-tools.ssot.json`，通过 `node scripts/codegen-mcp-schema.mjs` 同步生成 C++/TS 编目，并在 `scripts/mcp-e2e-selftest.mjs` 与 `directcut-cli --selftest` 中补充对应自动化回归断言，确保软件始终保持 100% 全功能可由智能体控制。
- **工程格式与环境变量向后兼容**：必须 100% 保持对统一单文件 `.dcut` v2 容器、标准 `.room` 与历史 `.dstudio`/`.dstudio.zip` 工程格式的双向无损兼容（打开旧 `.dstudio` 时导入本机配置并在保存时剥离遗留本机绝对路径）；新增环境变量统一以 `DIRECTCUT_*` 为主并按需向下兼容 `DIRECTSTUDIO_*` / `OPENEDITROOM_*`。
- **单进程懒加载与同步守卫**：`McpEngine` 内部 `StudioMcpEngine` 与主进程 `TelaEngineManager` 必须保持严格懒初始化，禁止拖慢冷启动或在仅剪辑模式下探测 Tela；涉及 React 桌面状态与 C++ 原生引擎同步时，坚守 `localSyncSeqRef / syncedSeqRef` 单调版本守卫，禁止把滞后的 Renderer 快照倒灌回 `McpEngine`。

## 4. 文档分类与原子推送规范
- 项目文档严格按 `docs/{需求,计划,模块设计,测试,总结,培训}/` 分类归档并同步维护对应 `INDEX.md`（保证全库 0 死链、0 孤儿文档）。
- 每完成一个子任务并通过全部自测后，按用户要求做原子提交（仅在用户明确指示时推送至 `origin/main`；Windows 环境下如遇 GitHub CLI 凭据路径含空格，使用 `-c "credential.https://github.com.helper=" -c 'credential.https://github.com.helper=!"C:/Program Files/GitHub CLI/gh.exe" auth git-credential'`）。
