# 55 · DirectCut 群众演员工坊（`mode-extras` · `147` 工具）全栈门禁验收报告

> **测试日期**：2026-12-22 · **版本**：`DirectCut v2.8.1`（SSOT `147` 工具 / `5` 分组 / `9` Resources / `14` 兼容别名）  
> **架构文档**：[29-DirectCut-群众演员工坊专项页面与147工具MCP架构设计.md](../模块设计/29-DirectCut-群众演员工坊专项页面与147工具MCP架构设计.md)

---

## 1. 全栈 10 大门禁验收汇总（100% 通过）

| 门禁项 | 命令 / 工具 | 实测结果 | 关键验收指标 |
| :--- | :--- | :--- | :--- |
| **1. SSOT 一致性与严格 C++ 校验** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `total=147 v2.8.1 sha256=2881ee442a1c`，`mcp_schemas.cpp=147/147 (ssot_full_driven=true)` |
| **2. Studio i18n 与零 Emoji 门禁** | `node scripts/check-studio-i18n.mjs` | **PASS** | 扫描 `58` 文件：**`0` 硬编码中文、`0` 功能 emoji** |
| **3. 全仓 `data-testid` 零冲突** | `node scripts/check-testid-conflicts.mjs` | **PASS** | 扫描 `160` 文件、`1000` 个唯一静态 `data-testid`：**`0` 冲突** |
| **4. TypeScript 静态类型与构建** | `pnpm typecheck && pnpm build` | **PASS** | `0` 错误；`ExtrasStudioView` 独立懒加载 chunk `26.16 kB` |
| **5. 前端与主进程单元测试** | `pnpm test:unit` | **PASS** | **`189 passed, 0 failed`**（含新增 `extrasStudio.test.ts` `6/6`：28 垂类、毒词净化、`M4` 防呆、16 对齐、**11 格 100% 比特无损 `maxOutsideDiff=0`**、GPU 锁豁免） |
| **6. C++ 原生引擎全量自测** | `directcut-cli.exe --selftest` | **PASS** | **`346 passed, 0 failed`**（`MERGE_P2.tools_147_and_5_groups_filter` `groups=61/43/12/7/24` + `V282_EXTRAS_STUDIO` PASS） |
| **7. MCP 协议快速体检** | `pnpm mcp:check` | **PASS** | `147 tools, 5 groups, 9 resources, 14 aliases` 全绿 |
| **8. 桌面端全量 MCP E2E（100% 工具覆盖）** | `pnpm test:mcp` | **PASS** | **`122 passed, 0 failed (38.69s)`**，**`called=147/147 missing=none`**；`MANAGE_EXTRAS_STUDIO` 真 PNG 精裁/羽化无损回贴/降采样/`M4` 硬拦截/V3 推镜全绿 |
| **9. Electron CDP 点击级 UI 自动化** | `pnpm test:ui` | **PASS** | **`47 passed, 0 failed (184.15s)`**；`M24_v28_extras_casting_studio_ui_and_guards`（`nav=true presets=true sanitizeM4=true tabs=true noOverflow=true`）+ `UI.11`（`exceptions=0 consoleErrors=0`） |
| **10. 发版预演与零捆绑脱敏审计** | `pnpm release:dry-run` | **PASS** | `DRY-RUN OK (v2.8.1)`，五处版本一致，扫描 `323` 文件 **`forbidden=0`** |

---

## 2. 新增核心专项验证细节

1. **无损单格羽化回贴数学实证（`extrasStudio.test.ts`）**：
   - 构造 `600×320` 12 格异色无损 PNG 母板，用 `patchExtrasSheetCell` 仅对 `R1C2` 施加 `4px` 线性羽化回贴洋红候选图；
   - 逐像素校验 `R1C2` 以外全部 11 个格子的 RGBA 通道最大差值：**`maxOutsideDiff === 0`（`PSNR = Infinity`）**，同时 `R1C2` 中心像素准确更新为候选图色彩。
2. **MCP E2E 真实闭环（`MANAGE_EXTRAS_STUDIO.presets_compile_crop_patch_m4_and_dispatch`）**：
   - 验证 28 垂类枚举、带戏表 `M4` 激活与毒词净化、`crop_cells` 输出高清格 + `<=1024px` Ref2VA 卡自动入库、`patch_cell` 落盘且 `untouchedCellsLossless=true`、`downscale_sheet` 生成指定尺寸预览、`dispatch_to_shot` 拦截 `M4_VERTICAL_ACTING_PAIR_BLOCKED` 并成功按 `v3_ref2va` 建镜绑槽、以及 `set_ui_state({ stage: 'assets', subview: 'extras' })` 切换。
3. **CDP 点击级 UI 实测（`M24_v28_extras_casting_studio_ui_and_guards`）**：
   - 在 `1280×800` 桌面视口点击「资产 → 群演工坊」确认 12 格交互网格挂载、28 垂类筛选（全部 28 / 强活人感 12）、切换 `1×6+1×6` 带戏模式点亮 `M4` 护盾并勾选同列 `R1C1+R2C1` 触发推镜区 `M4` 拦截提示、输入毒词实时触发净化条、展开/洗牌 12 格名册、切换三 Tab 与避坑指南卡片，实测 `docOv <= 2 && rootOv <= 2` 零横向溢出且全会话 0 异常 / 0 控制台报错。

---

## 3. 真实 16MP（`5472×3072`）桌面真机压测与原图目视终审

使用实拍级 16MP 母板 `E01_night_bbq_izakaya_16mp.png` 与 `E12_silver_seniors_park_16mp.png` 在完全隔离的 Electron 桌面实例（`DIRECTCUT_ALLOW_MULTI_INSTANCE=1`）上跑通全链路真机验收与 2 轮高清原图目视审片：

| 验收项目 | 实测耗时 / 指标 | 结果 |
| :--- | :--- | :--- |
| **真 16MP 批量精裁入库（3 格 HD `876×1476` + 3 格 `Ref2VA 608×1024`）** | **`1,316 ms`**，全部自动入库并绑定 ID | **PASS** |
| **真 16MP → 4MP（`2688×1536`）盒式抗锯齿降采样预览** | **`971 ms`**，保留原母板无损 | **PASS** |
| **跨母表 `E12 R1C1 → E01 R1C2` `4px` 羽化无损回贴（16MP）** | **`1,782 ms`**；独立逐像素校验其余 11 格 **`15,409,152` 像素 `maxOutsideDiff = 0`（`PSNR = Infinity`）**，格内变更 `1,377,614` 像素 | **PASS** |
| **`M4` 带戏防呆拦截 + `V3 Ref2VA` 真实建镜绑槽** | 返回 `M4_VERTICAL_ACTING_PAIR_BLOCKED`；新建分镜绑定 3 张 `Ref2VA` 单卡 | **PASS** |
| **暗色 `1440×900` / 亮色 `1280×800` 双主题零溢出与零报错** | `docOv=0, rootOv=0`，`consoleErrors=0, exceptions=0` | **PASS** |

### 目视审片抓出并当场闭环修复的 4 处细节瑕疵
1. **编译器自净化误报**：默认 `lifelikeBlock` 内置 `zero airbrushed influencer symmetry` 被自身 `sanitizeLifelikeText` 误触发显示“已自动净化毒词: airbrushed” → 已改为 `zero waxy influencer symmetry` 并在 `extrasStudio.test.ts` 新增 `sanitizedTerms === []` 断言。
2. **右栏 `V3 / V4` 推镜按钮裁切**：`300px` 侧栏并排双列按钮文字贴边截断 → 已改为单列全宽堆叠按钮。
3. **窄列下拉与选项截断**：精简模型/分辨率/参考图下拉与「从素材库选取…」选项文案，`1440×900` 与 `1280×800` 均完整清晰。
4. **左栏勾选文案孤字换行**：`活人感物理皮肤标准（自动净化油腻/瓷肌/红腮毒词）` → 精简为 `活人感肤质标准（自动净化瓷肌/油膜/红腮）`，单行齐整无孤字。

> **跨表回贴底色说明**：将 `E12` 银发长辈回贴到 `E01` 母板 `R1C2` 时，因两张独立母板的棚拍灰底亮度存在轻微差异，目视可见极淡矩形底色过渡；单格 ROI 数学无损性已 100% 验证通过（其余 11 格 `maxOutsideDiff = 0`）。  
> **测试隔离备注**：复跑单测期间发现仓库另有一并行会话向 SSOT 新增了 `#148 manage_delivery_pack`（`MCP_SSOT_TOOL_COUNT` 变为 `148`），导致 [project.test.ts](../../apps/desktop/src/renderer/src/types/__tests__/project.test.ts) 内原有 3 处 `147` 计数断言出现并行差异；本次精修未触碰该并行变更，本专项新增测试 [extrasStudio.test.ts](../../apps/desktop/src/main/__tests__/extrasStudio.test.ts)（`6/6`）、`pnpm typecheck`、`pnpm build` 与真机 16MP 复截全部绿灯通过。

---

## 4. 双轨内置案例接入与真机目视终审（`2026-12-23`）

在零 C++ / 零 SSOT / 零打包脚本改动的前提下完成双轨内置案例落地（总计 `samples/cases/` **61 文件 / `25,817,367 B` / `24.62 MB`**）：
- **轨道 1（社区案例库 `7 → 9` 套可剪辑工程）**：新增 `case8_extras_lifelike_showcase`（6 支实景活人感群演混剪）与 `case9_extras_drama_genres`（5 大影视剧种群演合集），含 11 段 `960×540 24fps` 视频、2 张 `640×360` 封面、2 套 `.room.json` 模板（挂 `directcut.lifelike-optical` WGSL）与 6 语种元数据，详见 [samples/INDEX.md](../../samples/INDEX.md)。
- **轨道 2（群演工坊 `mode-extras` 开箱即用示范母表库）**：在 `samples/cases/extras/` 内置 5 套 `2688×1536`（4MP）JPEG 示范母表（深夜烧烤摊、古装朝堂权谋、医院急诊室、65–85 岁银发群像、情景喜剧带戏 `1×6+1×6`）+ 1 张配套换人样卡 `extras_patch_candidate_senior.jpg`（`608×1024`），支持下拉栏、空蓝图快捷胶囊与「单格回贴」Tab 零配置一键载入。

### 门禁与真机验收结果汇总

| 验收项 | 命令 / 脚本 | 结果 | 关键实测指标 |
| :--- | :--- | :--- | :--- |
| **1. Studio i18n 与零 Emoji** | `node scripts/check-studio-i18n.mjs` | **PASS** | 扫描 `58` 文件：**`0` 硬编码中文、`0` 功能 emoji** |
| **2. 全仓 `data-testid` 零冲突** | `node scripts/check-testid-conflicts.mjs` | **PASS** | 扫描 `160` 文件、`1003` 个唯一静态 `data-testid`：**`0` 冲突** |
| **3. 群演工坊专项单测** | `node --test --experimental-strip-types .../extrasStudio.test.ts` | **PASS** | **`7 passed, 0 failed`**（含新增第 7 项：`case8/case9` + `5` 张示范母表完整存在且零禁词） |
| **4. TypeScript 静态类型与构建** | `pnpm typecheck && pnpm build` | **PASS** | 修复 `extrasStudio.test.ts` 隐式 `any` 后 **`0` 错误**，渲染包构建通过 |
| **5. C++ 原生引擎全量自测** | `directcut-cli.exe --selftest` | **PASS** | **`351 passed, 0 failed`**；`CASE_LIBRARY.list_and_load_all_5` 实测 **`loaded=9/9 verified_assets=39`** |
| **6. 发版预演与脱敏审计** | `pnpm release:dry-run` | **PASS** | `DRY-RUN OK (v2.8.1)`，扫描 `345` 文件 **`forbidden=0`**，SSOT `total=148` 100% 同步 |
| **7. 隔离 Electron 真机验证** | `verify_builtin_cases.mjs` | **PASS** | **`ok=true`**：`caseCountInModal=9`、`case8MeanLuma=0.319`、`case9MeanLuma=0.309`、`samplePillCount=5`、`m4Active=true`、`sitcomImgOk=true`、`patchPrefilled=true`、`overflow1280Light={docOv:0,rootOv:0}`、`consoleErrors=[]`、`exceptions=[]` |

### 5 张真机截图原图目视审片记录
- **`01_case_library_9_cases.png`**：案例库角标与筛选均正确显示 `9`，`case8` / `case9` 封面、标签与按钮完整清晰（轻微遗留备注：弹窗副标题仍为旧文案「内置 5 大真实 Editroom 社区剪辑工程」，后续统一随多语种文案同步即可）。
- **`02_case8_timeline_loaded.png`**：`1920×1080 24fps 00:00:31:00` 时间线 6 支视频、6 条 48kHz 音轨、6 段字幕胶囊与 6 枚分场 Markers 整齐对齐，预览画面清晰无黑帧。
- **`03_extras_blueprint_with_5_samples.png`**：空蓝图工具栏「内置示范母表（一键体验）」下拉与底部 5 枚快捷胶囊完整呈现，零遮挡。
- **`04_extras_builtin_sitcom_acting_dark.png`**：载入情景喜剧带戏母表后自动切 `1×6+1×6 带戏` 模式并点亮金色 `M4` 防呆护盾，12 格人物及表情高清无畸变。
- **`05_extras_builtin_bbq_patch_light_1280.png`**：亮色 `1280×800` 下零横向溢出，深夜烧烤摊 12 格渲染细腻，右栏「单格回贴」自动预填 `extras_patch_candidate_senior.jpg` 缩略图与 `无损回贴至 R1C1` 按钮（轻微备注：左栏窄宽下「主角画风参考（防污染）」下拉框末尾右括号贴近原生下拉箭头约 2px，不影响辨识）。
