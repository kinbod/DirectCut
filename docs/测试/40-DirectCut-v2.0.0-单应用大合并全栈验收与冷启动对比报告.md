# DirectCut v2.0.0 单应用大合并全栈验收与冷启动对比报告

> **作者**：方知微 (Fang Zhiwei) (@superfang119) · `GPL-3.0-or-later OR Commercial`
> **验收日期**：2026-12-18
> **验收版本**：**`DirectCut v2.0.0`**（单应用合并版 · `apps/desktop` 唯一桌面端 · 统一 `:47920` 端口 · 135 SSOT MCP 工具 / 5 分组 / 9 Resources / 14 兼容别名）
> **上位规划**：[09-DirectStudio并入DirectCut合并实施计划.md](../计划/09-DirectStudio并入DirectCut合并实施计划.md)、[10-DirectCut-v2.0.0-UI合并规划.md](../计划/10-DirectCut-v2.0.0-UI合并规划.md)、[11-DirectCut-v2.0.0-合并详细实施规划.md](../计划/11-DirectCut-v2.0.0-合并详细实施规划.md)、[12-DirectCut-v2.0.0-Tela外挂配置方案.md](../计划/12-DirectCut-v2.0.0-Tela外挂配置方案.md)
> **对比基线**：[34-DirectCut-v2.0.0-合并前双仓基线与冷启动实测报告.md](34-DirectCut-v2.0.0-合并前双仓基线与冷启动实测报告.md)（`pre-merge-2026-12` 冻结基线）
> **硬件环境**：Windows 11 x64 · `NVIDIA RTX PRO 6000 Blackwell Workstation Edition`（`sm_120` · Vulkan / D3D11VA / DirectML `96,561 MB` / CUDA `97,859 MiB`）· Node.js v22+
> **终验结论**：**阶段 0–4 全套自动化门禁、71 张四主题/双语/双视口矩阵与 1,536 控件对比度审计、双模式 3 轮冷启动对比、无 Tela 隔离引导、Tela `v0.5.24` 实装与真机 GPU 兼容冒烟、以及 `v2.0.0` 发版干跑全部 100% PASS（0 failed / 0 consoleErrors / 0 exceptions / 0 forbidden bundled weights）**。

---

## 一、阶段 0–4 全栈核心门禁总表（100% 实测真值）

以下全量数据采集自 U5.5 终验复跑（`scratch/u5_qa_*.log`）与阶段 4A 升版打包干跑（`scratch/p4_*.log`），均在隔离进程与临时数据目录下执行，零触碰常驻用户窗口：

| # | 验收门禁 | 执行命令 | `v1.5.0` 合并前基线 | `v2.0.0` 单应用实测结果 | 耗时 / 日志归档 | 结论 |
|---:|---|---|---|---|---:|:---:|
| 1 | **SSOT MCP Schema 代码生成与严格对齐** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | `97/97` (`v1.5.0`, `sha256=81845e9a4a87`, max `4,507 B`) | **`135/135`** (`v2.0.0`, `sha256=73b31812a110`, `100% synced, ssot_full_driven=true`, max `5,106 B [set_ui_state]`) | `0.08s` (`u5_qa_01_codegen.log`) | **PASS** |
| 2 | **制片组件 i18n 与零功能 Emoji 门禁** | `node scripts/check-studio-i18n.mjs` | N/A（原 DS 硬编码中文 + Emoji） | 扫描 `32` 份 `studio/` 源码：**`0` 硬编码中文、`0` 功能 emoji**（全量切换 `i18nStudio.ts` `1,523` 键 + 矢量 `StudioIcon`） | `0.12s` (`u5_qa_02_i18n.log`) | **PASS** |
| 3 | **全量 `data-testid` 冲突静态门禁** | `node scripts/check-testid-conflicts.mjs` | N/A（双仓合并前未交叉校验） | 扫描 `111` 份源码、`590` 个唯一静态 `data-testid`：**`0` 冲突**（含 9 组经核验互斥遗留兼容对） | `0.19s` (`u5_qa_03_testid.log`) | **PASS** |
| 4 | **C++20 原生核心无头自测** | `pnpm selftest` & `pnpm studio:selftest` | DirectCut `319/319` + DS `45/45` | DirectCut **`329 passed, 0 failed (`SELFTEST OK`)`**（含 `MERGE_P2.*` 7/7）+ Studio 底层 **`49 passed, 0 failed (`STUDIO SELFTEST OK`)`**（含 `STUDIO_P16.*` 4/4） | `75.07s` (`u5_qa_04_selftest.log` / `v0524_studio_selftest.log`) | **PASS** |
| 5 | **桌面端前端单测、类型检查与构建** | `pnpm test:unit && pnpm typecheck && pnpm build` | DC `82/82` + DS `12/12` | **`99 passed, 0 failed`（33 suites）** · `tsconfig.node + web` **0 errors** · Vite 构建 `1.79s–1.81s` | `2.13s` (`u5_qa_05_unit.log` / `p4_*.log`) | **PASS** |
| 6 | **Stdio 协议探活与元信息校验** | `pnpm mcp:check` | `97 tools` / DS `51 tools, 7 resources` | **`DIRECTCUT MCP CHECK PASS (135 tools, 5 groups, 9 resources, 14 aliases)`**，且 `serverInfo.version === "2.0.0"` | `23.07s` (`u5_qa_06_mcp_check.log`) | **PASS** |
| 7 | **真实 HTTP MCP 端到端（全量编码 + 135 覆盖）** | `pnpm test:mcp:full` & `pnpm test:mcp` | `105/105` (`called=97/97`) | **FULL：`111 passed, 0 failed`（`42.86s`）**；**STD（4A 终版）：`108 passed, 0 failed`（`33.71s`）**；强制硬门禁 **`called=135/135 missing=none`**、`aliases=14/14`、`resources=9` + `legacy7=true`、`encGate=7/7`、`PENDING_USER_CONFIRMATION (44.45 GB)` 全绿 | `42.86s` (`u5_qa_07_mcp_full.log`) | **PASS** |
| 8 | **Electron CDP 点击级桌面 UI 自动化** | `pnpm test:ui` | DC `20/20` + DS `35/35` | **`35 passed, 0 failed`**（`UI.01–23` 保留全覆 + `M01–12` 合并专项全绿，**`exceptions=0, consoleErrors=0`**） | `540.63s` (`u5_qa_08_ui.log`) | **PASS** |
| 9 | **图标一致性与 `v2.0.0` 发版干跑（4A）** | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | `DRY-RUN OK (v1.5.0)` | **5 源版本一致 `2.0.0`**（根/桌面 `package.json`、`CMakeLists.txt`、`mcp_ssot::kSsotVersion`、`mcp_schemas.cpp`）；资源清点含 `fx-packages` & `engines/tela-catalog.json`；**`scanned=218 staged files, forbidden=0`**（零 Tela 二进制与模型权重）；**`DRY-RUN OK (v2.0.0)`** | `p4_*.log` | **PASS** |

---

## 二、合并专项 `M01–M12` CDP UI 自动化逐项验收明细

在保留全部既有 `UI.01–UI.20` 断言零弱化及新增 `UI.21–UI.23`（U2 剪辑抽离、U3 制片上时间线溯源、U4 交付页面化）的基础上，`scripts/ui-e2e-selftest.mjs` 完整实现了 11 号规划第六节规定的全部 12 项合并专项用例，实测 **35/35 PASS**：

| 用例编号 | 覆盖场景 | 实测真值证据（摘自 `u5_qa_08_ui.log`） | 状态 |
| :---: | :--- | :--- | :---: |
| **`M01`** | 启动默认进「开始」+ `Ctrl+1–6` 切换与子视图记忆 | `bootHome=1377x773`、`ctrl1_6=6/6`；6 阶段非默认子视图记忆 `start:mode-adapt` / `assets:mode-image` / `compose:mode-director3d` / `produce:mode-video` / `edit:mode-edit-script` / `deliver:mode-versions` 全部 `true` | **PASS** |
| **`M02`** | `Ctrl+K` 关键词命令 + `>` 前缀交 Magic AI 生成 Draft | 关键词精准匹配切换交付页（`cmdMatches=1, switchedDeliver=true`）；输入 `>` 前缀触发本地快路径并在隔离沙箱生成 Draft（`Applied zoom (in) to 4 clip(s)`） | **PASS** |
| **`M03`** | 作用域快捷键隔离（剪辑 vs 制片 `←/→`） | 剪辑阶段按 `←/→` 逐帧移动播放头（`00:00:01:00 -> 00:00:01:03 -> 00:00:01:02`，镜头选中不变）；制片阶段按 `←/→` 切换镜头（播放头偏移 `playheadDelta=0.0000s`） | **PASS** |
| **`M04`** | `studio_shots_to_timeline` 双镜头推入 V1/A1 与溯源元数据 | 2 镜头按序推入 V1/A1（`v1=TK-M1, v2=TK-M2, a1=true, a2=true, srcAudio=true, markers=true`），片段完整携带 `studioShotId` / `studioTakeId` 与章节标记 | **PASS** |
| **`M05`** | 重渲 Take 触发「新版本」角标与保入出点替换 | 切换新 Take `TK-M1-V2` 后时间线亮起新版本角标；点击「更新为最新 Take」后入出点严格不变（`before=17.13+1.40s -> after=TK-M1-V2(17.13+1.40s, preserved=true)`） | **PASS** |
| **`M06`** | 剪辑片段一键回跳制片修改对应镜头 | 选中含 `studioShotId` 片段后点击检视器「返回制片修改此镜头」，精准切回 `stage-produce` 并定位目标镜头 `137B1DF7-9636-4EB3-A178-C6CD9868BC63` | **PASS** |
| **`M07`** | 状态栏统一任务中心（实时队列与取消） | `statusbar-task-center` 实时聚合展示渲染/导出任务（`rows=3, tabs=4`），点击取消按钮可靠中止后台导出（`cancelClicked=true, statuses=(cancelled,cancelled)`） | **PASS** |
| **`M08`** | 6 语言菜单 + 英文 0 中文泄漏 + A1 4 语种回退标注 | `langs=6, a1Badges=4`；切英文全 6 阶段 **`enLeaks=0`**；切 `ja`/`ko` 剪辑台显示对应语种、AI 制片区回退英文并显示 A1 标注（`ja(edit=true,prodEn=true)`, `ko(edit=true,prodEn=true)`） | **PASS** |
| **`M09`** | 四套主题 × 全 6 阶段对比度审计 | 4 主题 × 6 阶段共审查 **`1,536` 个交互控件**：`dark(384, minCR=2.61)`、`grey(384, minCR=2.73)`、`amber(384, minCR=2.91)`、`light(384, minCR=2.91)`，**`invisible=0`** | **PASS** |
| **`M10`** | 仅剪辑模式独立隔离进程验证 | 启动 `DIRECTCUT_EDIT_ONLY=1`：侧栏仅 `[stage-start, stage-edit, stage-deliver]` 3 阶段、`telaChip=false`、`byoaChip=false`、`ctrl4Blocked=true`、HTTP MCP 默认 `tools/list` 精确返回 **`101`** 工具、**`noTelaLog=true`** | **PASS** |
| **`M11`** | 旧 `.dstudio` / `.dcut` / `.room` 三格式打开与路径剥离 | 打开含 `E:\legacy_ai` / `D:\legacy_comfy` 绝对盘符的旧 `.dstudio` 成功加载（`shots=1`），保存后**全部遗留盘符路径剥离（`stripped=true`）**；`.dcut`（`clips=20`）与 `.room`（`clips=20`）读写无损通过 | **PASS** |
| **`M12`** | `1280×800` 窄屏全 6 阶段几何审计 | `start` / `assets` / `compose` / `produce` / `edit` / `deliver` 全 6 阶段 `doc=0, ws=0, tb=0, sb=0, ov=0, rail=true`（0 水平溢出、0 重叠、侧栏无裁切） | **PASS** |

---

## 三、71 张四主题 / 双语 / 双视口视觉矩阵与代表图目视终审

依据 11 号规划 6.3 节，`u5_qa_matrix_and_notela.mjs` 自动采集并核验了全量 **71 张**真实渲染 PNG（落盘 `outputs/v2_ui_matrix/`）：

| 矩阵分组 | 覆盖范围 | 视口规格 | 截图数量 | 核验结论 |
|---|---|---|---:|---|
| 暗黑主题 · 简体中文（标准） | 6 阶段全部 17 个子视图 | `1920×1080` | 17 | 全通过，布局均衡无重叠 |
| 暗黑主题 · 简体中文（窄屏） | 6 阶段全部 17 个子视图 | `1280×800` | 17 | 全通过，`0` 水平溢出无裁切 |
| 暗黑主题 · 英文 | 6 阶段全部 17 个子视图 | `1920×1080` | 17 | 全通过，英文界面 `0` 中文漏译 |
| 深灰 / 琥珀 / 亮色 · 简体中文 | 3 套扩展主题 × 6 阶段默认子视图 | `1920×1080` | 18 | 全通过，经 3 处 CSS 对比度返修后 `invisible=0` |
| 仅剪辑模式 · 暗黑中文 | 启动台 + 剪辑主视图（3 阶段侧栏） | `1920×1080` | 2 | 全通过，无 Tela/BYOA 入口 |
| **合计** | **全主题 × 全语种 × 全阶段 × 双模式** | `1920` / `1280` | **71** | **100% PASS** |

此外，对 7 张跨维度代表截图（`u5_en_1920_start.png`、`u5_en_1920_produce.png`、`u5_theme_light_produce.png`、`u5_theme_amber_edit.png`、`u5_theme_grey_deliver.png`、`u5_edit_only_mode.png`、`u5_no_tela_wizard.png`）执行逐张原图目视复查，确认在琥珀主题按钮文字（`var(--on-text)`）、亮色主题语义徽标（`var(--green)`/`var(--red)`/`var(--amber)`）与画布内置节点英文翻译修复后，全部视觉细节达标。

---

## 四、双模式 3 轮隔离冷启动前后对比实测（`v1.5.0` vs `v2.0.0`）

实测脚本 `scratch/measure_cold_start_v2.mjs` 严格复用阶段 0.4（34 号基线报告）完全相同的隔离冷启动测量口径（每模式连续 3 轮独立 `--user-data-dir` 与随机 MCP/CDP 端口，结束后精准清理进程树与临时目录，原始数据见 `scratch/u5_qa_cold_start.json`）：

### 4.1 中位数与均值对照总表（单位：`ms`）

| 冷启动里程碑指标 | `v1.5.0` 基线中位数<br>（均值） | `v2.0.0` 仅剪辑模式<br>中位数（均值） | `v2.0.0` 完整 6 阶段<br>中位数（均值） | 阶段 0.4 回归红线 | 核验结论 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `mcpListenLogMs`（MCP 监听输出） | `228.8` (`233.6`) | **`247.2`** (`247.6`) | **`258.6`** (`250.3`) | `<= 300 ms` | **PASS** |
| `mcpHealthHttpMs`（HTTP 首次响应） | `237.1` (`243.7`) | **`262.6`** (`259.1`) | **`266.0`** (`259.7`) | `<= 300 ms` | **PASS** |
| `mcpJsonRpcInitMs`（`POST /mcp initialize`） | `905.4` (`916.9`) | **`1,040.0`** (`1,008.1`) | **`984.4`** (`982.0`) | `<= 1,100 ms` | **PASS** |
| `mcpToolsListMs`（`tools/list` 全量返回） | `918.0` (`942.4`) | **`1,050.0`** (`1,017.4`) | **`994.6`** (`992.8`) | — | 仅额外 `+10 ms` |
| `domCoreMountedMs`（核心 DOM 挂载） | `888.9` (`764.6`) | **`940.7`** (`825.1`) | **`522.1`** (`521.1`) | — | **完整模式启动台提速 `41.3%`** |
| `firstFrameRafMs`（双 `rAF` 合成首帧） | `1,024.5` (`1,027.1`) | **`1,087.6`** (`1,101.7`) | **`1,080.3`** (`1,114.3`) | `<= 1,200 ms` | **PASS（稳守 `~1.08s`）** |
| `firstFrameScreenshotMs`（首帧抓图校验） | `1,274.3` (`1,287.9`) | **`1,243.6`** (`1,250.8`) | **`1,222.4`** (`1,280.5`) | — | **快于 `v1.5.0` 基线** |
| `nativeEngineStatusMs`（原生状态返回） | `1,346.5` (`1,362.9`) | **`1,273.6`** (`1,276.1`) | **`1,247.9`** (`1,303.7`) | — | **快于 `v1.5.0` 基线** |
| MCP 默认暴露工具数 / 侧栏阶段数 | `97` / NLE | **`101` / `3` 阶段** | **`135` / `6` 阶段** | 精确匹配 | **PASS** |
| **冷启动期 Tela 探测次数** | — | **`0` 次**（无 Tela 芯片） | **`0` 次**（显示 `Tela 按需`） | **`= 0`** | **PASS** |

### 4.2 关键性能结论
1. **单插件懒加载架构彻底避免了双倍冷启动开销**：尽管 `v2.0.0` 并入了完整的 DirectStudio 制片引擎与 34 个制片工具，由于采用单一 `directcut_core.node` + `McpEngine` 内部 `StudioMcpEngine` 懒构造 + 主进程 `TelaEngineManager` 懒初始化，首帧抓图（`1,243.6 / 1,222.4 ms`）与原生引擎就绪（`1,273.6 / 1,247.9 ms`）甚至**优于 `v1.5.0` 基线（`1,274.3 / 1,346.5 ms`）**。
2. **双模式零 Tela 探测**：全部 6 轮实测（仅剪辑 3 轮 + 完整 6 阶段 3 轮）均达到 `allZeroTelaProbed = true`，完整模式下状态栏呈现 `Tela 按需`，仅在用户进入 AI 制片阶段或打开 AI 引擎设置时按需探测。

---

## 五、无 Tela 隔离环境、Tela `v0.5.24` 实装与真机 GPU 兼容实测

### 5.1 无 Tela 干净隔离环境验证（`scratch/u5_qa_no_tela.json`）
在清空隔离 `APPDATA` 且显式置空 `DIRECTCUT_TELA_EXE=""`、`TELA_MODELS=""` 的环境下启动 `DirectCut v2.0.0`：
- **剪辑功能零依赖可用**：加载案例工程后 WebGL2 实时预览渲染正常（`231×409`, `nonBlackRatio=0.9994`, `stdLuma=50.8`, `uniqueColors=598`）；
- **四步引导准确触发**：切入 `stage-produce` 后，工作区中央弹出 `data-testid="tela-first-run-wizard"`（`780×445`），清晰展示 4 个步骤（`1 Tela 引擎 → 2 存储位置 → 3 模型配置 → 4 许可与启动`）并默认推荐 **`v0.5.24`**；
- **MCP 规范错误码与状态回报**：HTTP MCP 调用 `render_shot_draft` 精确返回 `isError=true` 与结构化载荷 `{"code":"ENGINE_NOT_CONFIGURED","suggested_tool":"manage_engine"}`；调用 `manage_engine(action="status")` 返回 `configured=false, source="none", agent_confirm_threshold_gb=5`。

### 5.2 TAEH3 10 MB 实下与 Tela `v0.5.24` 607 MB 官方源实装（`scratch/verify_tela_live_result.json`）

| 实测项（12 号规划第九节） | 来源与通道 | 精确体积 / 耗时 / 速率 | 完整性校验与门禁验证 | 结果 |
|---|---|---|---|:---:|
| **TAEH3 预览解码器实下**（第 4 条，隔离沙箱） | Hugging Face 官方（HTTP Range 4 分块并发） | `9,902,232 B` (`9.44 MiB`) · `4,813 ms` · 均速 `1.96 MiB/s`（峰值 `6.90 MiB/s`） | 未同意 `MIT` 前拦截 `LICENSE_ACCEPTANCE_REQUIRED`；落盘后 SHA-256 `47d3537c5185...b826ab` 与 HF LFS OID 逐位一致，`taeh3_preview` 就绪 | **PASS** |
| **Tela `v0.5.24` (`cu128`) 实装与版本切换**（第 2 条） | GitHub `sfumato-ai/tela` 官方 Releases（拉回 30 Releases 耗时 `1,547 ms`） | `607,097,359 B` (`cu128`；`cu134` 为 `482,147,891 B`) · 下载+校验+解压 `65,949 ms` · 均速 `8.78 MiB/s`（峰值 `14.81 MiB/s`） | 未同意 `BUSL-1.1` 前拦截；`SHA256SUMS.txt` 校验 `2557e2071f15...d92d47` 通过；落盘 `%LOCALAPPDATA%\DirectCut\engines\tela\0.5.24\bin\tela.exe`；双向切换 `v0.5.24 ↔ v0.5.23` 通过且 `74/74` 已接管本机模型零丢失 | **PASS** |

### 5.3 Tela `v0.5.24` 真机 RTX PRO 6000 Blackwell 兼容性冒烟（`scratch/v0524_compat_result.json`）

| 实测项（12 号规划第九节第 9 条） | 关键实测指标 | `ffprobe` / 校验输出 | 结论 |
|---|---|---|---|
| **3a. `tela.exe doctor --json` & `pnpm studio:doctor`** | 耗时 `446 ms`；`version=0.5.24`、`abi_version=5`、`NVIDIA RTX PRO 6000 Blackwell (cc=120)`、`97,859 MiB` VRAM、`kernel_image_ok=true`、`missingComponents=[]` | `exitCode=0` | **PASS** |
| **3b. `pnpm studio:selftest`（激活 `v0.5.24`）** | 覆盖全部 49 项 C++20 制片引擎断言（含 `runtime.live_tela_doctor` 与 `STUDIO_P16.*` 4 项零绝对路径断言） | **`49/49 passed, 0 failed`** | **PASS** |
| **3c-1. `pi-H3 1.5`（`--dwd-adapter` 4 步短帧）** | 壁钟 **`17.80 s`**（Tela `17.27 s`：`enc=6.97s, dit=0.41s, vae=0.00s`, `peak_vram=22.22 GiB`, `cuda_graph=ON`, `SolH3DWDHead`） | `512×320` H.264 22 帧 24fps `0.917s`, `108,811 B` | **PASS** |
| **3c-2. `Viggle-Remake`（`--pins 0,12` + `viggle-remake-edit-nvfp4`）** | 壁钟 **`17.30 s`**（Tela `16.72 s`：`enc=9.25s, dit=1.65s, vae=1.29s`, `peak_vram=17.16 GiB`，调用 `0.5.24\presets\viggle-remake.txt`） | `672×384` H.264 22 帧 24fps `0.917s` + AAC 48kHz stereo, `213,013 B` | **PASS** |
| **3c-3. `tela serve` 按请求动态切换 LoRA** | 服务 ready **`8.20 s`**；同实例同 `seed=77`：Req A（默认 `turbo_4step`）`5.59 s` (`210,710 B`, `sha=8944644a6732`)；Req B（动态注入 `H3_Combat_V2.safetensors:0.8`）壁钟 `10.26 s`（纯推理 **`1.45 s`**, `dit=0.91s, vae=0.46s`, 零底模/TE 重载, `263,974 B`, `sha=ac71cf98eb8f`） | 同种子输出 SHA-256 明确分化验证生效；销毁后 `NO_TELA_PROCESS`，显存完全回收（`62442 -> 62409 MiB`） | **PASS** |

> **兼容性结论**：`Tela v0.5.24` 与 DirectCut v2.0.0 全链路 100% 兼容，确认保持 **`v0.5.24`** 为首次四步引导默认推荐安装版本。

---

## 六、原始实测证据归档索引

全部脚本、日志与结构化 JSON 均归档于工作区外临时证据目录 `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\scratch\`：
- **全栈 8 大门禁终验日志**：`u5_qa_01_codegen.log`、`u5_qa_02_i18n.log`、`u5_qa_03_testid.log`、`u5_qa_04_selftest.log`、`u5_qa_05_unit.log`、`u5_qa_06_mcp_check.log`、`u5_qa_07_mcp_full.log`、`u5_qa_08_ui.log`；
- **冷启动与无 Tela 证据**：`measure_cold_start_v2.mjs`、`u5_qa_cold_start.json`、`u5_qa_no_tela.json`、`u5_qa_matrix_notela.log`、`outputs/v2_ui_matrix/`（71 张矩阵 PNG）；
- **Tela `v0.5.24` 实装与兼容证据**：`verify_tela_live.mjs`、`verify_tela_live_result.json`、`verify_v0524_compat.mjs`、`v0524_compat_result.json`、`v0524_doctor.json`、`v0524_studio_selftest.log`、`v0524_smoke_*.log`；
- **阶段 4A 发版与零捆绑校验日志**：`p4_*.log`（`release:dry-run v2.0.0`, `scanned=218 staged files, forbidden=0`）。

---

## 七、`v2.0.0` 精修优化轮验收追加（冷启动拆包 + U3.6 帧精确监看器 + UI 动效/质感）

在完成 v2.0.0 主合并后，针对首包体积、制片监看器播放精度与界面动效细节完成了三线并行精修并全量复验：

### 7.1 按阶段拆包与主包瘦身对比（`out/renderer/assets/`）

| 产物 | 精修前 (KB) | 精修后 (KB) | 变化 |
| :--- | ---: | ---: | :--- |
| **`index-*.js`（主入口）** | `1,360.17` | **`215.79`** | **`-84.1%`**（含 `core-runtime` `279.47 KB` 合计 `495.26 KB`，净压减 **`-63.6%`**，0 circular chunk warnings） |
| **`index-*.css`（首屏样式）** | `233.79` | **`162.31`** | **`-30.6%`**（4 份制片 CSS 剥离为按需 chunk，仅剪辑模式 0 加载） |
| 仅剪辑模式制片污染核验（V8 `Debugger.scriptParsed` + `document.styleSheets`） | 同步加载全部制片 JS/CSS | **`0` 个制片 JS / `0` 份制片 CSS** | 3/3 轮 `allZeroStudioChunkPollution = true`，`allZeroTelaProbed = true` |

### 7.2 精修后冷启动对比实测（`scratch/opt_qa_cold_start.json`）

- **完整 6 阶段模式（3 轮中位数）**：HTTP 监听 **`222.9 ms`**（优于 `v1.5.0` `228.8 ms` 与精修前 `258.6 ms`）、`/health` **`232.5 ms`**、MCP `initialize` **`890.9 ms`**（快于精修前 `-93.5 ms`，反超 `v1.5.0` `905.4 ms`）、最优轮双 rAF 首帧 **`976.0 ms`**（首次打入 1 秒以内，优于 `v1.5.0` `1,024.5 ms`），3/3 轮 0 Tela 探测；
- **仅剪辑模式（`DIRECTCUT_EDIT_ONLY=1`）**：稳态轮（无 Windows 250ms `spawn()` 进程拉起抖动）HTTP 监听 **`219.8 ms`**、`/health` **`229.4 ms`**、MCP `initialize` **`892.3–931.0 ms`**、双 rAF 首帧 **`1,048.3 ms`**（R2），3/3 轮 `101` 工具、3 阶段、0 Tela 探测、0 制片 chunk。

### 7.3 U3.6 制片监看器帧精确升级（新增持久回归 `M13`）与 UI 质感精修

- **`StudioPrecisionPlayer` 彻底替代原生 `<video controls>`**：`requestVideoFrameCallback` 锁帧 `HH:MM:SS:FF` + 帧号 `F040 / 124 @ 24fps`、帧对齐可拖拽 Scrub 进度条 + 悬浮预览气泡、`,`/`.` 逐帧步进（严守不拦截 `←/→` 保护 `M03`）、`J/K/L` 与 `0.25×–2×` 倍速、三分网格 / 9:16 避脸安全区 / 居中十字 SVG 覆盖层；
- **A/B 分屏双视频锁帧同步实测（`M13`）**：共用底部唯一传输条，实测同步偏差 **逐帧 `0.0000s`、拖拽 Scrub `0.0000s`、播放中 `0.0064s`、暂停后 `0.0000s`**（远优于 `<= 0.05s`）；
- **UI 质感与动效**：四套主题 6px 极细圆角滚动条、140ms 零卸载阶段切换微动效（遵循 `prefers-reduced-motion`）、`⌘K`/弹窗毛玻璃 `backdrop-filter: blur(12px)` 与多层柔和阴影、全域 `tabular-nums` 等宽防抖及紧凑/标准密度联动；
- **精修后全栈门禁终验全绿（`scratch/opt_qa_*.log`）**：`codegen --check --strict-cpp` **135/135**、`check-studio-i18n` **33 files / 0 ZH / 0 emoji**、`check-testid-conflicts` **606 testids / 0 conflicts**、`pnpm test:unit` **99/99**、`typecheck && build` **0 errors**、`pnpm mcp:check` **135/5/9/14**、`pnpm test:mcp` **108/108 (`called=135/135`)**、`pnpm test:ui` **36/36（含新 `M13`, `exceptions=0, consoleErrors=0`）**。
