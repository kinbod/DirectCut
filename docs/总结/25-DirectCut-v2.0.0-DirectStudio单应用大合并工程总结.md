# DirectCut v2.0.0 DirectStudio 单应用大合并工程总结

> **作者**：方知微 (Fang Zhiwei) (@superfang119) · `GPL-3.0-or-later OR Commercial`
> **完成日期**：2026-12-18
> **里程碑版本**：**`DirectCut v2.0.0`**（单应用大合并：阶段 0 → 阶段 4 全面收口，仅余阶段 5 全局技能同步）
> **上位规划与终验报告**：[09-DirectStudio并入DirectCut合并实施计划.md](../计划/09-DirectStudio并入DirectCut合并实施计划.md) · [10-DirectCut-v2.0.0-UI合并规划.md](../计划/10-DirectCut-v2.0.0-UI合并规划.md) · [11-DirectCut-v2.0.0-合并详细实施规划.md](../计划/11-DirectCut-v2.0.0-合并详细实施规划.md) · [12-DirectCut-v2.0.0-Tela外挂配置方案.md](../计划/12-DirectCut-v2.0.0-Tela外挂配置方案.md) · [40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md](../测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)

---

## 一、合并背景与核心架构决策（D1–D8 与 A1–A3）

在 `v1.5.0`（Wave 7）与 `DirectStudio`（Round-3）双线高速演进后，创作者与 AI 智能体面临“双进程、双端口（`:47920` / `:47921`）、双安装包、`.room` 手动导出再打开、共享 `native/core` 逐步分叉”的结构性割裂。为此，`DirectCut v2.0.0` 确立了**「先同仓合核、再统一 MCP、后深度单应用融合」**的演进路径，并严格落盘全部 **8 项核心决策（D1–D8）**与 **3 项默认机制（A1–A3）**：

| 决策编号 | 核心架构决策 | `v2.0.0` 落地结果 |
| :---: | :--- | :--- |
| **D1 / D2** | 统一产品名 **DirectCut**、统一版本号 **`v2.0.0`** | 根/桌面 `package.json`、`native/CMakeLists.txt`、`mcp_ssot::kSsotVersion`、`mcp_schemas.cpp`、`addon.cpp` 五源 100% 锁定 `2.0.0`；清理废弃的 `apps/studio/` 与 `start-directstudio.bat`；原独立仓 `DirectStudio` 本地归档只读指向 DirectCut |
| **D3 / D4** | **单应用 6 阶段工作台**（开始/资产/编排/制片/剪辑/交付），启动默认进「开始」 | `apps/desktop` 成为唯一桌面端，原 DirectCut 四区编辑器完整迁入第 5 阶段「剪辑」，启动默认落入启动台（`stage-start` / `mode-home`） |
| **D5** | `Ctrl+K` 融合命令面板与 Magic AI（关键词 = 命令，`>` 前缀 = Magic AI） | 统一 `CommandPalette.tsx` 聚合 45+ 全局/阶段命令，输入 `>` 无缝切入 Magic AI 编排器与 `?draft=` 沙箱审阅，退役独立 `MagicBar` 浮层 |
| **D6** | 阶段快捷键统一为 **`Ctrl+1–6`**，作用域严格隔离 | 取消旧裸数字 `1–5`；`useGlobalShortcuts.ts` 按 全局 / 制片 / 剪辑 三作用域分发，输入框聚焦仅放行 `Ctrl+S` 与 `Esc`，经 `M03` 验证剪辑与制片 `←/→` 零互相干扰 |
| **D7 / A1** | DirectStudio 来源界面发中英双语；保留 6 语言菜单，日/法/德/韩在 AI 阶段回退英文并标注 | 抽取 `i18nStudio.ts` **1,523 键** 100% 键集对齐字典，`check-studio-i18n.mjs` 门禁 0 硬编码中文；`ja`/`fr`/`de`/`ko` 剪辑台原语种、制片区回退英文并带 A1 标注 |
| **D8** | **Tela 由 DirectCut 外挂下载与管理，安装包零捆绑 Tela 与权重** | `TelaEngineManager` + `resources/engines/tela-catalog.json` 支持 `v0.5.24` 官方/镜像源安装、多版本切换、最小/标准/全量模型包、Blackwell NVFP4 推荐、零拷贝接管本机目录、`manage_engine` 5 GB/许可门禁；`release.mjs` 强制扫描断言 `forbidden=0` |
| **A2** | MCP 重叠旧名在 `v2.x` 全周期保留兼容别名，返回 `_deprecation` 提示，`v3.0.0` 移除 | 14 个兼容别名在 `tools/call` 全程受理并注入 `remove_in: "v3.0.0"`，默认不污染 `tools/list` |
| **A3** | 启动固定进「开始」，从启动台打开工程恢复上次停留阶段 | `stages.ts` 实现工程级阶段与 17 子视图记忆（首次打开按有分镜进「制片」、仅时间线进「剪辑」） |

---

## 二、五大核心技术架构突破

### 2.1 单进程、单 `.node` 插件与严格懒加载双引擎合流
- **共享 `native/core` 零分叉合流**：经阶段 0.3 逐文件比对 17 份 `native/core` 源码确认 309/309 处 `directcut::` 调用零破坏差异，在片段结构中以向后兼容可选字段植入 `studioShotId`、`studioTakeId` 与 `.dcut` 的 `studioProjectPath`，彻底消除 `.room` 跨进程导出的割裂感。
- **唯一 `directcut_core.node` + 双层懒加载**：主进程 `studioBridge.ts` 复用唯一 `directcut_core.node`（不再额外加载第二个 `.node` 插件）；C++ 侧 `McpEngine` 通过 `std::unique_ptr<StudioMcpEngine>` 按需懒构造；Node 主进程 `getTelaEngineManager()` 同样在进入 AI 阶段或打开 AI 引擎设置时才初始化。
- **冷启动实测印证**：双模式 3 轮冷启动均实现 **0 次 Tela 探测**，完整 6 阶段 DOM 核心挂载（`522.1 ms`）比 `v1.5.0`（`888.9 ms`）快 `41.3%`，双 `rAF` 首帧稳定在 `1,080–1,087 ms`（稳守 `<= 1,200 ms` 红线）。

### 2.2 135 工具 SSOT 统一控制面（`:47920` · 5 分组 · 9 Resources · 14 别名）
- **去重与精简**：将 DirectCut 97 工具与 DirectStudio 51 工具（合计 148）盘点合并——1 项同名冲突 `history` 就地统一、14 项重叠工具转为 A2 兼容别名、新增 `studio_shots_to_timeline`（制片镜头一键上时间线/替换新版本/保留入出点）与 `manage_engine`（Tela 版本与模型库管理），最终锁定 **135 个主工具**，按 **`edit(61)` / `studio(34)` / `media(12)` / `export(7)` / `system(21)`** 5 组管理。
- **上下文友好按需暴露**：默认无参 `tools/list` 仅暴露 101 个剪辑核心工具（仅剪辑模式亦精确返回 101），传 `?groups=all` 展开全部 135 工具，`tools/call` 全程受理 135 + 14 别名；统一停用旧端口 `:47921`，`setup-mcp.mjs` 自动迁移 12 类宿主旧配置。
- **100% SSOT 代码生成**：`schemas/mcp-tools.ssot.json` 自动生成 `mcp_generated_catalog.hpp` 与 `mcpGeneratedCatalog.ts`，单工具最大 wire JSON 仅 `5,106 B`（远低于 MSVC `C2026` 8 KB 限制），由 `--check --strict-cpp` 门禁 100% 锁定。

### 2.3 U0–U5 六阶段统一壳层与设计体系收口
- **U0（设计对齐与 i18n 筑底）**：以 DirectCut 4 套主题（暗黑/深灰/琥珀/亮色）为唯一视觉真源，扩充 `Icons.tsx` 至 81 个线条矢量图标替换全部功能 emoji，全量迁入 40 份 `studio/` 组件并完成 1,523 键中英字典抽取与静态门禁。
- **U1（统一壳层与 Tela UI）**：落地 40px 自绘标题栏（严格避让 Windows 142px 窗口控制区）+ 60px 6 阶段竖栏 + 26px 底部统一状态栏（聚合 GPU/Tela/任务中心/MCP/BYOA/语言/主题/通知）+ 设置 › AI 引擎（Tela）三页签 + 四步首次引导。
- **U2–U4（深水打通与交付页面化）**：从 `App.tsx` 抽出 `EditStage.tsx` 并移除顶部冗余辅助条（收口至时间线「AI 工具 ▾」）；打通制片「上时间线 ▾」、资源坞第 8 页签「生成片段」、重渲 Take 橙色「新版本」角标与保入出点替换、检视器一键回跳制片；将多机位、视觉画廊、导出、版本历史与联合体检（DC 7 维 + DS 5 维）全部转为页面化嵌入式体验，导出队列唯一收口至状态栏任务中心。
- **U5（收尾与清债）**：闭环仅剪辑模式（`DIRECTCUT_EDIT_ONLY=1`）；将 29 份文件中 653 处旧别名 CSS 变量彻底改写为原生变量并删除过渡期 `studio-alias.css`；建立 `check-testid-conflicts.mjs` 扫描 590 个静态 testid 归零冲突；完成 71 张矩阵视觉审查与 `M01–M12` 合并专项 E2E。

### 2.4 外挂 Tela 生命周期与合规隔离架构
- **零绝对路径 & 零捆绑发版**：清零源码中 33 处硬编码本机盘符路径（`STUDIO_P16.*` 回归锁死）；将 `TelaConfig` 拆分为本机 `%APPDATA%\DirectCut\engines\tela.json` 与工程级偏好（不含路径）；`release.mjs` 发版预检扫描全部 `218` 个打包文件强制断言 `forbidden=0`。
- **真机全链路验证**：在 RTX PRO 6000 Blackwell 上真机验证了 Hugging Face 官方 4 分块并发下载 TAEH3（`10 MB`）、GitHub 官方下载并校验安装 Tela `v0.5.24`（`607 MB`）与 `v0.5.24 ↔ v0.5.23` 切换，以及 `pi-H3 1.5`、`Viggle-Remake` 和 `tela serve` 按请求动态切 LoRA 三条真机 GPU 冒烟全部通过。

---

## 三、关键真机排雷与返修实录

合并过程中坚持“真机全量门禁 + 视觉原图复查”，现场拦截并彻底根治了以下典型工程问题：

1. **主题对比度与亮色隐身控件（U5.5 现场返修 3 处）**：
   - 在 `M09` 四主题 1,536 控件自动化对比度审计与 71 张矩阵目视复查中，拦截出琥珀主题下 `background: var(--accent)` 按钮白字偏低对比、亮色主题下 `.interactive-matte-*` / `.fx-pkg-test-summary` / `.tts-backend-status` / `.track-gain-pill.modified` 沿用深色硬编码浅色值导致低对比，以及 `CanvasStudioView` 内置 `node_export_master` / `node_subtitle_track` 节点英文漏译。全部改用 `var(--on-text)` 与主题语义变量 `var(--green)`/`var(--red)`/`var(--amber)` 并补齐双语字典后，四主题 `minCR` 提升至 `2.61–2.91`、`invisible=0`、`enLeaks=0`。
2. **仅剪辑模式渲染/主进程双重泄露防护（U5.1）**：
   - 早期启动若依赖异步偏好读取会导致首帧闪现 6 阶段或触发 `tela.onProgress` 订阅。通过在 Preload 同步暴露 `window.directCut.initialEditOnlyMode`、`useStudioWorkspace` 全入口早退守卫与 `mcpServer.setEditOnlyMode(true)` 同步，达成首帧零闪现、0 次 Tela IPC 且 MCP 精确收敛至 101 工具。
3. **跨引擎原子事务与短 Take 替换安全夹紧（阶段 2）**：
   - 统一 `batch_edit` 支持同事务混排时间轴与制片操作并原子回滚；`studio_shots_to_timeline(action="replace_outdated", preserve_in_out=true)` 在新渲染 Take 时长短于原片段裁剪区间时自动安全夹紧，避免越界播放异常。
4. **旧工程绝对盘符路径清理与兼容迁移（阶段 1.6 & `M11`）**：
   - 打开历史 `.dstudio` 时自动识别旧本机路径并剥离持久化盘符，既保老项目 100% 可开，又防止跨机共享工程失效。
5. **Tela `v0.5.24` 实测发现的 3 项真机边界细节（已记入后续优化池）**：
   - `tela serve` HTTP `options` 的 `lora=` 严格要求裸文件名（不含路径分隔符）；
   - `Viggle-Remake` `--pins` 数量须与参考图张数严格匹配；
   - 超大 zip 分块下载遇瞬断超时后的单分块自动重试策略，以及部分第三方 GitHub 镜像站限速/DNS 失效时的自动兜底提示。

---

## 四、后续演进路线（阶段 5 及 `v2.1+` 规划）

1. **阶段 5 · 全局规则与跨智能体技能同步**：基于 `v2.0.0` 已真机验收通过的单应用形态，同步升级全局规则路由（`01-ai-media-h3.md`）与 `directcut-editor` / `directstudio-director` / `directstudio-short-drama` 技能手册，统一收敛至 `DirectCut v2.0.0`（`:47920` 135 工具）单一入口。
2. **下载韧性与引擎细节打磨（`v2.0.1` / `v2.1`）**：为 `TelaEngineManager` 大文件单分块增加指数退避自动续传重试与镜像源健康度探测；在 `prompt_compiler.cpp` 强制对 `serve` 模式 `lora=` 执行裸文件名规范化；为 `minimax_h3_latent_upscaler_3d_conv_v1_bf16` 在上游官方仓库确认后补齐直连清单。
3. **多语种全覆盖与制片监看器深化（`v2.1+`）**：按社区反馈逐步为日/法/德/韩 4 语种补齐 `i18nStudio.ts` 完整原生译文（消除 A1 回退）；推进制片监看器直连 DirectCut WebGPU 帧精确预览管线（11 号规划 U3.6 可选项）；在 `v3.0.0` 正式退役 14 个 A2 旧名别名。
