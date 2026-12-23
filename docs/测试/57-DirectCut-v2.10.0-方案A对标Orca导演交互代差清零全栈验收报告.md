# DirectCut `v2.10.0` 方案 A 对标 Orca 导演交互代差清零全栈验收报告

> **版本**：`DirectCut v2.10.0`（衔接 `ce69272` `v2.9.0` 语义化顺延升版，SSOT 零膨胀维持 **`148` MCP 工具**）  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)  
> **日期**：2026-12-23  
> **关联设计**：[31-DirectCut-v2.9.0-方案A对标Orca导演交互代差清零架构设计.md](../模块设计/31-DirectCut-v2.9.0-方案A对标Orca导演交互代差清零架构设计.md)  
> **关联计划**：[25-DirectCut-v2.9.0-方案A对标Orca导演交互代差清零实施计划.md](../计划/25-DirectCut-v2.9.0-方案A对标Orca导演交互代差清零实施计划.md)

---

## 1. 验收范围（四大核心模块 + 3 项拍板细则）

1. **M1 暂停帧矢量画圈标注 + 归一化 ROI 直通 + 可自定义 PNG 存放目录**：
   - `DirectorAnnotateOverlay` 支持 `16:9` 实时抓帧底图上绘制矩形 / 椭圆 / 箭头（3 色 + 撤销 / 清空 / 重抓帧），自动计算联合归一化 ROI 边界框（`[x, y, w, h]`）并合成标注 PNG；
   - 默认存放在 `%APPDATA%/DirectCut/director-notes/`，支持在标注弹窗与记忆页签通过系统目录选择器自定义存放路径或一键恢复默认（持久化至 `director-notes-config.json`，隔离态纯内存零落盘，清理已解决批注时自动回收自有 PNG）；
   - 派发至工位时在 Prompt 中精准注入 `roi=[x,y,w,h]` 与 `annotated_image=<path>`。
2. **M2 工位自动排队 + 一键合并排队项 + CLI `session_id` 真续聊 + 回合变更卡**：
   - 工位运行中点击发送默认自动入队排队（`queueIfBusy: true`），回合结束自动顺序出队续跑；
   - 提供独立 **「合并所有排队项」**（`btn-crew-flush-queue`）与 **「清空队列」** / 单条删减控制；
   - 自动解析 Claude / Codex NDJSON `session_id`，后续回合优先走 `claude --resume <id>` / `codex exec resume <id>` 保持上下文连续，失败自动冷启回退一次；
   - 回合前后采集工程指标生成结构化 `CrewTurnSummary` 变更卡（耗时 + 片段/镜头/轨道/时长增量）。
3. **M3 统一 `Needs You` 待办收件箱 + 行内文字回复续跑**：
   - 底部统一状态栏（`statusbar-crew-inbox-btn`）与指挥舱顶栏（`btn-crew-open-inbox`）实时聚合 `Needs You`、未派发导演批注与待审记忆提议；
   - `CrewInboxPopover` 支持 `Ctrl+F` 实时过滤、卡片行内直接写文字回复并立即续跑对应工位、记忆提议一键接受/忽略及批注跳时间码/派发。
4. **M4 双层 `CREW_MEMORY.md` 导演记忆与提案确认门禁**：
   - 新增 `crewMemoryStore.ts` 维护全局 + 项目双层明文 `CREW_MEMORY.md`，原子写入并按 2,400 字裁剪注入每轮 Prompt；
   - Agent 仅能提交记忆提案（`propose_memory`），严禁静默覆盖，须经导演在指挥舱「记忆」页签或待办收件箱人工确认后写入。

---

## 2. 全量 10 大双轨自测门禁实测结果

| # | 门禁命令 | 实测结果 | 关键指标 / 证据 |
| :-: | :--- | :---: | :--- |
| 1 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `total=148 v2.10.0 sha256=b4a8f58ba306`, `mcp_schemas.cpp=148/148 (ssot_full_driven=true)` |
| 2 | `node scripts/check-studio-i18n.mjs` | **PASS** | 扫描 `59` 文件，硬编码中文 `0`，功能 emoji `0` |
| 3 | `node scripts/check-testid-conflicts.mjs` | **PASS** | 扫描 `161` 文件，`1038` 个唯一静态 `data-testid`，冲突 `0` |
| 4 | `pnpm build:native && pnpm studio:build:native && pnpm build:addon` | **PASS** | C++20 `directcut-cli.exe`、`directstudio-cli.exe` 与唯一 Node-API `directcut_core.node`（`v2.10.0`）零告警编过（未强杀已开桌面窗口） |
| 5 | `pnpm selftest` + `pnpm studio:selftest` | **PASS** | **`352 passed, 0 failed` (`SELFTEST OK`)**；**`61 passed, 0 failed` (`STUDIO SELFTEST OK`)**（新增中文 Windows 环境变量剔除、油光+逆光毒词门禁、`--spill-dir`+量化 VAE+`<=1024px` 预缩回归） |
| 6 | `pnpm test:unit` | **PASS** | **`197 passed, 0 failed`**（含 `resolveWindowsCliSpawn`、CLI MCP 强绑定、3 工位一键预设与跨进程 OS 锁文件争用/死 PID 清理单测） |
| 7 | `pnpm typecheck && pnpm build` | **PASS** | `tsconfig.node.json` + `tsconfig.web.json` 0 错误；`electron-vite build` 全量打包通过（renderer `2.09s`） |
| 8 | `pnpm mcp:check` | **PASS** | **`148 tools, 5 groups, 9 resources, 14 aliases`**（`edit[61]/studio[43]/media[12]/export[8]/system[24]`） |
| 9 | `pnpm test:mcp` | **PASS** | **`125 passed, 0 failed` (`MCP SELFTEST OK`)**，`called=148/148 missing=none`；`V290_ORCA_PARITY` 与 `V210_ARTICLE_HARDENING` 全 PASS（`deny=-32003`, `lint=lifelike_oil_glare_term,lifelike_backlight_trap`, `preset=3`, `flushDry=true`, `vram=true`） |
| 10 | `pnpm test:ui` + `pnpm release:dry-run` | **PASS** | **`48 passed, 0 failed` (`181.15s`, `UI E2E SELFTEST OK`)**，含 `M10` (`mcpTools=105`)、`M17` (`desks=2`)、`M25` (`markupRoi=true inbox=true queueFlush=true memoryTab=true presetJump=true`)、`UI.11` (`exceptions=0 consoleErrors=0`)；`release:dry-run` 输出 **`DRY-RUN OK (v2.10.0)`**（5 处版本号一致，`scanned=368, forbidden=0`） |

---

## 2.5 「1 人顶 4 人小剧组」P0 四大必修 + P1 四大高频项实机补全验收

基于《1 人顶 4 人小剧组》全链路真机复测，在保持 **`148` MCP 零膨胀**前提下一次清零 8 大核心缺口，并实机复跑验收：

| 项 | 加固内容 | 实机复测证据 |
| :-: | :--- | :--- |
| **P0-1** | Windows `.cmd`/`.bat` CLI 零 `EINVAL` 启动器（`resolveWindowsCliSpawn`） | 本机 8/8 真实 CLI 全部 `exitCode=0`（`claude.cmd`/`opencode.cmd` 经 `exe_shim` 直起，`gemini.cmd` 经 `node_shim` 直起，`dsh.cmd`/`cursor.cmd`（含空格 `Program Files`）经 `cmd_comspec` `windowsVerbatimArguments` 零 `EINVAL` 启动） |
| **P0-2** | 外部 CLI 真绑定工位 `?groups=&client=&draft=` + 服务端 `-32003` 硬拦截 | `codex -c mcp_servers.directcut.url=...` 与 `claude --mcp-config <tmp.json>` 自动绑定与清理；`h3-script-desk`（`?groups=studio`）越权调 `get_project` 被服务端硬拦截返回 **`-32003 GROUP_SCOPE_DENIED`**；双工位并发导出锁队列精准展示 `h3-render-desk:export` / `h3-edit-desk:export` |
| **P0-3** | 中文 Windows 调 `tela.exe` 自动剔除 `PROGRAMFILES` / `PROGRAMW6432` | `TelaRuntime::build_child_env()` 通过哨兵强制从子进程环境块删除 `PROGRAMFILES` 与 `PROGRAMW6432`（`v210.tela_child_env_strips_programfiles_for_zh_windows` PASS） |
| **P0-4** | 消费级显卡四档一键预设（6G–8G / 12G–16G / 24G / 32G+）+ `--spill-dir` + 量化 VAE + 草稿受控 `--spectral on` | `TelaStorageSubTab` 卡片与 `manage_engine(set_config)` 全通；`vram_6_8g` 自动下发 `--vram-budget 6gb`、`--spill-dir`、`--quant vae-video-dec=int8:bf16` 与草稿期 `--spectral on`（精修期保持禁开） |
| **P1-5** | `lint_h3_prompt` 补齐油光词与逆光大窗毒词拦截及自动净化 | 实测文章 `ep01_shots.json` S01 检出 2 条精准警告（`lifelike_oil_glare_term` + `lifelike_backlight_trap`）并返回洁净 `fixedPrompt` |
| **P1-6** | 参考图喂 `tela` 前自动预缩至 `<=1024px`（16px 对齐，原图无损缓存复用） | `prepare_ref_image_1024_aligned()` 零依赖读 PNG/BMP/JPEG 头，超限自动 `ffmpeg lanczos` 写入 `.ref1024_cache`，已合规图零开销直通 |
| **P1-7** | 一键「3 工位小剧组」编队 + 3 套角色派单模板 + `Ctrl+Shift+J` 模糊切工位 | `manage_agent_crew(spawn_preset)`、`btn-crew-spawn-preset-3desk`、`btn-crew-tpl-tpl_script_h3` 与 `Ctrl+Shift+J` 模糊面板在 `M25` 与真机脚本中全部实测通过（顺带修复 `flush_queue` 透传 `dry_run`） |
| **P1-8** | `GpuSerialMutex` 联动跨进程 OS 原子锁文件（`~/.directcut/gpu_serial.lock`）+ Stale PID 自动清理 | 双实例跨进程锁单测 + 双工位 `0.35s` 并发 `1080×1920` 硬件导出真机实测 `sawSerializedQueue=true, maxConcurrentActive=1, av_drift_ms=0, bt709_4of4=true` |

---

## 3. 多轮稳定性压测与重型编解码复测成绩单

为彻底排除偶发竞态（flaky）与边界回归，针对 `DirectCut v2.10.0` 执行了多轮连跑、边界对抗与全编码复测，结果 **100% 绿灯零失败**：

| 压测维度 | 轮次 / 规模 | 实测结果 | 关键证据 |
| :--- | :---: | :---: | :--- |
| **连续全量 CDP UI E2E（`pnpm test:ui`）** | 连续 **3 轮**（修复 `M13` 后） | **3/3 全绿（144/144）** | Round 1 `48/48 (189.25s)` / Round 2 `48/48 (176.74s)` / Round 3 `48/48 (179.07s)`；三轮均 `M13 step(F1->F4->F3, t=0.000->0.125->0.083s)`、`stepDiff=0.0000s`、`scrubDiff=0.0000s`、`exceptions=0 consoleErrors=0` |
| **《1 人顶 4 人小剧组》全链路真机复测** | 连续 **3 轮**（~18s/轮） | **3/3 全绿** | 每轮均 `clis=8/8, zeroEinval=true, vram=true, preset=true, deny=-32003, s01Lint=2, merged=2, queue=true, clientNames=true, av_drift=0, bt709=true, staleLockLeft=false` |
| **P0/P1 边界对抗专项压测** | **7 大对抗项** | **7/7 PASS** | 8 款本机真实 CLI × 3 轮 = **`24/24` 零 `EINVAL`**；真实 4 进程并发抢锁 + `SIGKILL` 模拟崩溃自动清理恢复（`maxConcurrent=1, completed=4/4, lockCleaned=true`）；15 组 `?groups=` 越权矩阵（含 A2 别名）`15/15` 精准放行/硬拒 `-32003`；四档显卡 + 中文路径 `spill_dir` 热切 + 非法档位拒收；3 次幂等编队 + 4 工位满载拦第 5 工位 + 5 条合并队列；毒词 `3/3` 全捕 + 干净词 `2/2` 零误报 |
| **重型编解码色彩往返（`pnpm format-check`）** | 全规格往返 | **PASS (`FORMAT_CHECK OK`)** | H.264 / HEVC 16:9 & 9:16、Film Print 6 色卡 `MAE=0.3093, max_abs_err=1`、HEVC 10-bit HLG & PQ 往返全绿 |
| **全量重型 HTTP MCP（`pnpm test:mcp:full` + 封板 `test:mcp`）** | 全工具 + AV1 | **PASS（128/128 + 125/125）** | `test:mcp:full` `128/128 (45.79s)` 含 AV1 8/10-bit `av1_nvenc`；封板 `mcp:check` `148 tools, 5 groups, 9 resources, 14 aliases` + `test:mcp` `125/125 (40.52s)` `called=148/148 missing=none` |
| **C++ 原生自测与发版演练** | 全项复检 | **PASS** | `selftest 352/352`、`studio:selftest 61/61`（含中文路径 `ref_中文_1333x2001.png` 缩放缓存）、`test:unit 197/197`、`release:dry-run v2.10.0 DRY-RUN OK`、`~/.directcut/gpu_serial.lock` 零残留 |

---

## 4. 自测与多轮压测阶段捕获并根治的 5 项真实缺陷

1. **批注弹窗打开期间父组件重渲染清空表单与画框（`DirectorAnnotateOverlay.tsx`）**：
   - 根因：父组件内联传入 `captureFrame` 引用，触发 `useEffect([open, ..., loadFrame])` 在弹窗已打开期间重复执行 `setComment('')` 与 `setShapes([])`。
   - 修复：引入 `captureFrameRef` / `contextRef` / `desksRef` / `wasOpenRef`，严格仅在 `open: false → true` 打开瞬间初始化一次；同步改用 `draftShapeRef` 落笔并压缩画布 `maxHeight: 210` 保证 `1280×800` 一屏露出操作按钮。
2. **剧组指挥舱按钮操作反复全盘扫描 9 个本机 CLI 导致连点卡顿（`AgentCrewDrawer.tsx`）**：
   - 根因：新建工位、发消息、合并队列、接受记忆等 10 余处动作均调用重型 `refreshAll()` 触发 `discoverByoaAgents()`（阻塞 `busyAction` 300–600ms，导致 `M17` 连点两个工位吞掉第二次点击）。
   - 修复：拆离 `<2ms` 内存态 `refreshCrewState()` 承接全部交互动作刷新，仅在抽屉首次打开和手动点击刷新时扫描本机 CLI。
3. **剧组指挥舱抽屉底边遮挡底部 `26px` 统一状态栏（`studio.css`）**：
   - 根因：`.byoa-drawer` 原设定 `bottom: 0; z-index: 45`，高于 `.dc-statusbar`（`z-index: 38`），抽屉打开时完全盖住右下角 `BYOA`、红点待办收件箱、语言与主题按钮。
   - 修复：调整为 `bottom: 26px` 精准停靠在状态栏顶边之上，并在 `CrewInboxPopover` 外部点击关闭守卫中同步豁免 `[data-testid="btn-crew-open-inbox"]`。
4. **Edit-Only 隔离测试 `M10` 工具总数基线同步（`ui-e2e-selftest.mjs`）**：
   - `v2.9.0` 新增 `#148 manage_delivery_pack` 归属 `export` 分组后 Edit-Only 工具数由 `104` 升至 `105`，已同步更新 `M10` 断言并验证 `noTelaLog=true`。
5. **精审监视器暂停态单步步帧被 `requestVideoFrameCallback` 异帧率 PTS 覆写倒退（`StudioPrecisionPlayer.tsx`）**：
   - 根因：暂停态仍常驻挂载 `requestVideoFrameCallback`，在 `24fps` 监视器对异帧率素材（如 `30fps`）单步步帧到 `0.0833s (F003)` 时，解码器绘制回调晚一拍带回容器实际呈现帧 `meta.mediaTime`（如 `0.0667s`）覆盖 React 时间码状态，偶发回跳至 `F002`（在连续多轮压测中被 `M13` 捕获）；同时 `pauseBoth`/`onTimeUpdate`/`onSeeked` 缺少 `prim.seeking` 守卫且 `lastFrameIdxRef` 混用 `1e-4` 容差。
   - 修复：将 `requestVideoFrameCallback` 收敛为仅在 `isPlaying` 播放态运行且回调内校验 `!prim.paused && !prim.seeking`；统一全组件帧索引容差为 `+ 0.15`，并为 `pauseBoth`、`handlePrimaryTimeUpdate`、`handlePrimarySeeked` 补全 `prim.seeking` 守卫。修复后连续 3 轮 `pnpm test:ui` `M13` 均稳定 `F1->F4->F3`。

---

## 5. 结论

`DirectCut v2.10.0` 方案 A 全部 4 大核心模块、3 项拍板细则及「1 人顶 4 人小剧组」P0+P1 8 项实机加固已 100% 落地，并顺利通过全量 10 大双轨自测与多轮高强度稳定性压测（**连续 3 轮 `test:ui 48/48`、连续 3 轮文章全链路复测、7 项边界对抗压测、`format-check`、`test:mcp:full 128/128`、`test:mcp 125/125 [148/148]`、`selftest 352/352`、`studio:selftest 61/61`、`test:unit 197/197`、`release:dry-run v2.10.0 [forbidden=0]`**），达到可随时提交与打包发版状态。
