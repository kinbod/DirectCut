# 46 · DirectCut v2.4.0《AURA CHRONO 曜时 · 光铸一瞬》商业大片全功能实战测试报告（真 GPU 动态主角终版）

- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)
- **测试日期**：2026-12-21
- **软件版本**：`DirectCut v2.4.0`（`141` 个统一 MCP 工具 / `5` 大分组 / `9` Resources / `14` 个 v2.x 兼容别名）
- **测试项目**：《AURA CHRONO 曜时 · 光铸一瞬》30 秒 16:9 奢侈级钛合金陀飞轮腕表全球发布片 + 15 秒 Website Sizzle 品牌落地页宣传片
- **推理环境**：本机 `NVIDIA RTX PRO 6000 Blackwell Workstation Edition` + 外挂 `Tela v0.5.24`（`h3_fl2va` 常驻推理 `manage_tela_workers`）
- **执行脚本**：`outputs/aura_chrono_tvc/produce_aura_chrono_tvc.mjs`
- **隔离运行环境**：独立多实例 Desktop Electron + Streamable HTTP `?groups=all`（不干扰用户现有桌面窗口；脚本 `finally` 自动执行 `manage_tela_workers(stop_all)` 释放显存）

> **迭代说明**：首轮测试因显存暂占曾用静态图加人工 `scale/x` 推拉占位，用户直观反馈“主角都不会动”。本终版已将全部主角与产品镜头彻底替换为 **100% 本机真 GPU `I2VA`/`T2VA` 动态 AI 视频（`90f = 3.75s @ 24fps`）**，主时间轴 **ZERO 人工 `scale/x` 关键帧**，完全依靠真实主角表演、机械运转与镜头推进通过 `verify_export_qa` 满分 **`100/100`** 验真。

---

## 一、实战测试覆盖范围（近期全部新增功能 100% 真机串联）

| 阶段 | 功能模块 | 调用的核心工具 | 实测结果 |
| :---: | :--- | :--- | :--- |
| 1 | 协议握手与工具全编目 | `initialize`, `tools/list?groups=all` | **PASS**（`version=2.4.0`, `tools=141`, `presetsCount=5`） |
| 2 | 算力预设 / 引擎体检 / 常驻推理 / 多 Agent 剧组 | `#136 manage_providers(list_presets/list)`, `#135 manage_engine(status)`, `manage_tela_workers(start/stop_all)`, `#138 manage_agent_crew(list_desks/gpu_lock_status)` | **PASS**（`5` 套零闭源捆绑预设，`telaConfigured=true`，`tela serve (h3_fl2va)` 正常启停释放显存） |
| 3 | 跨集资产圣经 & 导演批注闭环 | `#137 manage_series_bible(create)`, `#139 manage_director_notes(add)` | **PASS**（男主 Lin / 女主 Claire 与钛合金光学一致性锁已写入，登记真动态硬约束批注） |
| 4 | `8m × 8m` 2D 俯视走位 + 12 套经典场记机位覆盖 | `#127 manage_stage3d(compile_blocking_2d/list_coverage_plans)` | **PASS**（`12` 套预设，`axis180Ok=true`） |
| 5 | 夜间防休眠挂机抽卡 & 6 维次日选片晨报 | `#117 batch_render_shots(plan_overnight/start_overnight/overnight_status/dailies_report/apply_dailies_winners)`, `manage_takes(add)` | **PASS**（规划 `15` 组变体，结束后 **`sleepBlockerActive=false`**；对 6 条真 GPU 动态视频 Take 真实像素打分 **`avgTop1 = 98.4`**（`98.36`），`S03` 双 Seed 变体自动选出 **`99.9`** 分胜出 Take，暗场 `S05` 自动标定 `1.25s–2.75s` 净段） |
| 6 | 同进程推轨与血缘热替换 | `studio_shots_to_timeline(append/replace_outdated)`, `refine_shot(balanced_latent_up)` | **PASS**（`S01` 经 8 步 `turbo8` 精修生成 `s01_refined.mp4` 后执行 `replace_outdated` 完成 **`replaced=1`** 无损热替换） |
| 7 | 时间轴原地生成桥接（v2.3.0） | `#140 timeline_generative_edit(bridge_gap/apply_take/list_ops)` | **PASS**（真 GPU `T2VA` 生成地中海悬崖海浪航拍 `s_bridge_t2va.mp4` 并原地回填 `[15.00s..18.75s]`，记录 `opId=tgo_89DD30B3-5`） |
| 8 | 跨镜色彩中值拉齐 & `Matched / As shot` | `#19 set_grade(auto_match_timeline/toggle_as_shot)`, `get_frame` | **PASS**（拉齐 `8` 镜，**冷调真视频 S03 `rbDiff -10.99 → +0.67`，暖调真视频 S04 `rbDiff +45.27 → +23.51`，跨镜色温落差从 `56.26` 收敛至 `22.84`（降幅 `59.4%`）**；`as_shot ↔ matched` 无损往返） |
| 9 | 短 BGM 按 4 拍小节线无缝循环 | `#27 auto_edit(fit_bgm_bars)` | **PASS**（`96 BPM`, `2.5s`/小节，`2` 轮无缝铺满 `30.00s` 并施加 `0.16s` 交叉淡化与 `1.8s` 尾声渐弱） |
| 10 | 专业文字动效 & 渐变图形装饰条 & 混音 | `add_title`（`tracking_expand`/`blur_reveal`/`mask_reveal`/`highlight_underline`）, `manage_shape(capsule)`, `set_transition`, `set_audio`, `set_marker` | **PASS**（**零人工 `scale/x` 关键帧**；End Card 香槟金扫光与胶囊细线排版干净高级） |
| 11 | Website Sizzle 真实落地页抓取 + SSRF 防护 | `#141 build_website_sizzle(one_click/analyze_and_plan)` | **PASS**（抓取本机落地页识别 `#c9a45c` 品牌金并导出 `8.38 MB` Sizzle MP4；`169.254.169.254` 与 `192.168.1.1` **100% 拦截**） |
| 12 | 全格式工业交换包 & 三格式工程归档 | `save_project(.dcut/.room/.dstudio)`, `export(video/fcpxml/fcp7_xml/edl/interchange_zip)` | **PASS**（详见第三节交付物总表） |
| 13 | 量化 + 多模态视觉双审闭环 | `verify_export_qa`, `view_contact_sheet`, 三帧横向运动对比条与像素 `MAD` 统计 | **PASS**（**`score=100`, `pass=true`, `issues=[]`, `static_shot_segments=[]`, `freeze_segments=[]`**） |

---

## 二、真 GPU 动态视频渲染规格、耗时与像素运动幅度（`MAD`）验真

### 2.1 全量真 GPU 渲染素材（7 条 `I2VA` + 1 条 `#140 T2VA`）

| 镜头文件（相对 `outputs/aura_chrono_tvc/renders_gpu/`） | 模式 / 档位 | 分辨率 / 帧数 / 帧率 | 文件大小 | 渲染耗时 | 画面动态目视验收结论 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `s01_draft.mp4` | `I2VA` 4-step draft | `1344×768` / `90f` / `24fps` (`3.75s`) | `3,284,629 B` | `18.50s` | 男主望海转头、抬腕看表、微笑，发丝与亚麻衬衫随海风真实起伏 |
| `s01_refined.mp4` | `I2VA` 8-step `balanced_latent_up` | `1344×768` / `90f` / `24fps` (`3.75s`) | `4,304,722 B` | `33.56s` | 精修纹理与光影更通透，完成 `replace_outdated` 血缘热替换入主片 |
| `s02_draft.mp4` | `I2VA` 4-step draft | `1344×768` / `90f` / `24fps` (`3.75s`) | `4,137,100 B` | `16.96s` | 黄金陀飞轮高速旋转、蓝宝石表镜反光位移，滑轨微距平稳推进 |
| `s03_draft.mp4` | `I2VA` 4-step draft (Seed 1) | `1344×768` / `90f` / `24fps` (`3.75s`) | `2,353,846 B` | `16.63s` | 女主端杯、抬腕看表、窗外海浪流动，零崩脸多手 |
| `s03_draft_seed2.mp4` | `I2VA` 4-step draft (Seed 2) | `1344×768` / `90f` / `24fps` (`3.75s`) | `2,457,235 B` | 同批渲染 | 眼神与手腕角度更舒展，6 维选片晨报评出 Top-1 **`99.9` 分**胜出 |
| `s04_draft.mp4` | `I2VA` 4-step draft | `1344×768` / `90f` / `24fps` (`3.75s`) | `1,936,894 B` | `16.79s` | 夕阳金光下男女主自然微笑倾身交谈与手势互动 |
| `s05_draft.mp4` | `I2VA` 4-step draft | `1344×768` / `90f` / `24fps` (`3.75s`) | `1,677,950 B` | `16.78s` | 黑金展台悬浮腕表陀飞轮持续转动，香槟金扫光与体积薄雾流动 |
| `s_bridge_t2va.mp4` | `#140 T2VA` 4-step draft | `960×544` / `90f` / `24fps` (`3.75s`) | `6,987,174 B` | 同批渲染 | 地中海悬崖航拍，海浪波光真实翻涌，光线从晴亮过渡至夕阳暖辉 |

> 注：以上 7 条 `1344×768` 视频耗时取自首轮直连 `tela serve` 渲染实测日志；终版脚本复跑导出时直接复用磁盘已验真 MP4 并在 `26.54s` 内完成选片、热替换、桥接回填、调色、导出、QA 与 `MAD` 统计。

### 2.2 主片 6 镜真实像素运动幅度（`MAD`，零人工 `scale/x` 关键帧）

采样时间点：`0.25s`、`1.80s`、`3.30s`（横向拼接对比条位于 `outputs/aura_chrono_tvc/frames/motion_strip_*.png`；`activePct` 为像素平均通道差 `>= 12` 的占比）。

| 镜头 | `MAD (0.25s → 1.80s)` | `activePct` | `MAD (1.80s → 3.30s)` | `activePct` | **`MAD (0.25s → 3.30s)`** | **`activePct`** | 对比条文件 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `S01`（精修男主露台） | `26.24` | `48.69%` | `25.09` | `46.23%` | **`33.36`** | **`56.53%`** | `frames/motion_strip_s01.png` |
| `S02`（陀飞轮微距） | `45.33` | `77.73%` | `53.52` | `79.94%` | **`68.58`** | **`86.56%`** | `frames/motion_strip_s02.png` |
| `S03`（女主玻璃中庭） | `25.41` | `47.08%` | `20.88` | `41.55%` | **`31.04`** | **`55.93%`** | `frames/motion_strip_s03.png` |
| `S04`（夕阳双人对话） | `14.16` | `21.46%` | `20.86` | `31.66%` | **`15.80`** | **`23.98%`** | `frames/motion_strip_s04.png` |
| `S05`（黑金悬浮展台） | `10.65` | `17.45%` | `10.61` | `18.88%` | **`10.27`** | **`21.47%`** | `frames/motion_strip_s05.png` |
| `S_BRIDGE`（#140 海浪航拍） | `50.03` | `81.95%` | `46.84` | `72.13%` | **`65.50`** | **`90.21%`** | `frames/motion_strip_bridge.png` |

---

## 三、交付物与量化指标总表

| 交付文件（相对仓库根目录） | 大小 / 规格 | 核心校验结论 |
| :--- | :--- | :--- |
| `outputs/aura_chrono_tvc/exports/aura_chrono_30s_1080p.mp4` | `37,558,827 B` (`35.82 MB`) | `1920×1080`, `24fps`, `h264_nvenc`, `30.00s`, **`-14.18 LUFS`**, **`-1.69 dBTP`**, `black_frames=0`, `freeze_segments=[]`, `static_shot_segments=[]`, `peak_overexposure_pct=1.403`, **`score=100`**, **`pass=true`** |
| `outputs/aura_chrono_tvc/exports/aura_chrono_sizzle_15s.mp4` | `8,786,610 B` (`8.38 MB`) | 真实抓取落地页 `#c9a45c` 品牌金一键成片，5 幕视频 + 5 幕字卡 |
| `outputs/aura_chrono_tvc/exports/aura_chrono_30s.dcut` | `65,717 B` | 统一单文件可编辑工程 |
| `outputs/aura_chrono_tvc/exports/aura_chrono_30s.room` | `65,717 B` | 标准 `.room` 工程，与 `.dcut` 双向无损兼容 |
| `outputs/aura_chrono_tvc/exports/aura_chrono_30s.dstudio` | `16,514 B` | 制片工程无损兼容归档 |
| `outputs/aura_chrono_tvc/exports/aura_chrono_30s.fcpxml` | `15,826 B` | FCPXML 1.10 |
| `outputs/aura_chrono_tvc/exports/aura_chrono_30s_fcp7.xml` | `42,357 B` (`1,200` 行) | 合法 FCP7 XML |
| `outputs/aura_chrono_tvc/exports/aura_chrono_30s.edl` | `2,776 B` (`42` 行) | `CMX3600 EDL` 24fps 帧精确事件 |
| `outputs/aura_chrono_tvc/exports/aura_chrono_30s_interchange.zip` | `24,215,675 B` (`23.09 MB`) | 共 `19` 个压缩条目，含完整工程交换文件与 **`13` 个归集媒体文件** |
| `outputs/aura_chrono_tvc/overnight_dailies_report.md` | `11` 行 | 6 维排分双语选片晨报（5 镜 6 Take，均分 **`98.4`**） |
| `outputs/aura_chrono_tvc/frames/gpu_master_contact_sheet.png` | `6×4` 网格审片图 | 6 格主片关键时刻审片通过 |
| `outputs/aura_chrono_tvc/frames/gpu_master_endcard_28.2s.png` | `1920×1080` PNG | 香槟金扫光划过蓝宝石表盘，End Card 排版通透干净 |

### 真视频色彩中值拉齐实测对比（`strength = 0.85`）

| 镜头 | 采样时刻 | 状态 | `meanLuma` | `meanR / G / B` | `R - B` 色偏 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| S03 海岸玻璃中庭（真视频，偏冷） | `13.1s` | `As shot` | `142.60` | `138.92 / 142.96 / 149.91` | `-10.99` |
| S03 海岸玻璃中庭（真视频，拉齐后） | `13.1s` | `Matched` | `115.48` | `116.70 / 115.06 / 116.03` | `+0.67` |
| S04 夕阳天台对话（真视频，偏暖） | `20.6s` | `As shot` | `113.01` | `135.47 / 108.63 / 90.21` | `+45.27` |
| S04 夕阳天台对话（真视频，拉齐后） | `20.6s` | `Matched` | `111.04` | `123.37 / 108.50 / 99.86` | `+23.51` |

> 真视频两镜 `R - B` 色温落差由 **`56.26`** 收敛至 **`22.84`**（降幅 **`59.4%`**），冷青玻璃厅自然回归高级中性电影灰暖，同时保留夕阳对话的黄金氛围。

---

## 四、真机实战中抓出并根治的 2 个 P1 Bug 与 2 条观察项

### 已根治的 2 个真实代码级 Bug

1. **P1 · `mcpServer.ts` 未重序列化 `interceptToolCall` 原地注入的网页快照参数**
   - **现象**：通过 `#141 build_website_sizzle(url=...)` 传入 URL 时，即使主进程抓取成功，C++ 引擎仍报 `No grounded product text found`。
   - **修复**：在 `apps/desktop/src/main/mcpServer.ts` 转发 `tools/call` 前检测 `toolArgs` 变更并重新序列化为 `dispatchBodyStr`。
   - **验证**：`aura_chrono_landing.html` 实测抓出 `#c9a45c` 并导出 `8.38 MB` Sizzle MP4。

2. **P1 · Windows 下 `get_env_directcut` / 裸 `std::getenv` 返回 ACP 导致中文路径环境变量崩溃**
   - **现象**：`DIRECTCUT_CACHE_DIR` 等环境变量含中文路径时，首次调用 `studio` 分组工具报编码映射错误。
   - **修复**：在 `native/core/include/directcut/types.hpp` 新增跨平台 `get_env_utf8`（Windows 下走 `_wdupenv_s` + `std::filesystem::path::u8string()`），并替换 7 处调用。
   - **验证**：隔离缓存位于含中文路径下全链路通过，并完成全部原生与前端回归门禁。

### 本轮真 GPU 联调新增的 2 条观察记录

1. **门禁生效确认（非缺陷）**：`render_shot_draft` 在 `CFG=1.0` 下正确拦截 `#140 bridge_gap` 提示词中的禁用负向词 `'no text'`，改为 `'clean unobstructed natural horizon'` 后一次性通过渲染。
2. **待跟进观察项（`apply_take` 快照一致性）**：在长耗时 `render_shot_draft`（实连 `tela serve` 渲染新建 `bridge_gap` shot）刚结束立即调用 `timeline_generative_edit(apply_take)` 时，曾偶发 `apply_take could not locate matching timelineGenOp shot`；而通过 `manage_takes(action:"add")` 显式绑定该 MP4 后复测 `list_ops count=1` 且 `apply_take` 一次成功。后续可专项排查 `render_shot_draft` 完成后 `studio` 快照同步或 `extraFields.timelineGenOp` 保留逻辑。

---

## 五、修复后回归门禁复验（基线）

- `directstudio-cli.exe --selftest`：**PASS**（`57/57 passed, 0 failed`）
- `directcut-cli.exe --selftest`：**PASS**（`338 passed, 0 failed`, `SELFTEST OK`）
- `pnpm test:unit`：**PASS**（`122/122 pass, 0 fail`）
- `node scripts/mcp-e2e-selftest.mjs`：**PASS**（`115 passed, 0 failed`, `called=141/141 missing=none`, `MCP SELFTEST OK`）
