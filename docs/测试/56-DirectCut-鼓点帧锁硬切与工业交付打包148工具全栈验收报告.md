# DirectCut `v2.8.1+` 鼓点帧锁硬切与工业交付打包（`148` MCP 工具）全栈验收报告

- **测试日期**：2026-12-22 / 2026-12-23
- **版本基线**：`DirectCut v2.8.1+`（增量叠加在 `#147 manage_extras_studio` 之上，SSOT `147 → 148`，5 分组 `edit[61] / studio[43] / media[12] / export[8] / system[24]`，Edit-Only `105` 工具零 Tela 探测，9 Resources，14 个 v2.x 兼容别名）
- **架构设计**：[30-DirectCut-鼓点帧锁硬切与工业交付打包148工具MCP架构设计.md](../模块设计/30-DirectCut-鼓点帧锁硬切与工业交付打包148工具MCP架构设计.md)
- **验收结论**：**全栈 6 大门禁 + 视觉肉眼复检 100% 绿灯通过（0 失败 / 0 回归 / `called=148/148 missing=none`）**

---

## 一、全栈门禁真机实测总表

| 门禁编号 | 门禁项与执行命令 | 实测结果 | 关键输出证据 |
| :---: | :--- | :---: | :--- |
| **G1** | SSOT 严格同步 + Studio i18n + `data-testid` 冲突检查<br/>`codegen-mcp-schema --check --strict-cpp && check-studio-i18n && check-testid-conflicts` | **PASS** | `total=148 v2.8.1 sha256=3e845e5d495f \| mcp_schemas.cpp=148/148 (100% synced, ssot_full_driven=true)`；`hardcoded Chinese: 0, functional emojis: 0`；`1000 unique data-testid, conflicts: 0` |
| **G2** | 串行 Release 编译原生 CLI 与 N-API 插件<br/>`cmake --build native/build --target directcut-cli -j 4` → `cmake --build native/build-addon -j 4` | **PASS** | `REBUILD_CLI=0 REBUILD_ADDON=0`，`directcut-cli.exe` 与 `directcut_core.node` 均 0 错误产出 |
| **G3** | C++20 无头原生自测（含新增 `V282` 5 项全链路套件）<br/>`directcut-cli.exe --selftest` | **PASS (`351/351`)** | `=== Summary: 351 passed, 0 failed === (SELFTEST OK)`；`MERGE_P2.tools_148_and_5_groups_filter` `def=105 all=148 groups=61/43/12/8/24 aliases=162` |
| **G4** | 桌面端单测 + 双端 TS 类型检查 + Electron 生产构建<br/>`pnpm test:unit && pnpm typecheck && pnpm build` | **PASS (`191/191`)** | `tests 191 / pass 191 / fail 0`（含新增 `deliveryPack.test.ts`）；`tsc --noEmit` 0 错误；`electron-vite build` (`846ms + 17ms + 1.83s`) 0 错 |
| **G5** | Stdio MCP 协议与目录探活<br/>`pnpm mcp:check` | **PASS** | `DIRECTCUT MCP CHECK PASS (148 tools, 5 groups, 9 resources, 14 aliases)` |
| **G6** | 隔离端口全量 HTTP MCP E2E（强制 100% 全工具覆盖）<br/>`pnpm test:mcp` | **PASS (`123/123`)** | `=== MCP E2E Self-Test Summary: 123 passed, 0 failed (37.42s) ===`；`MCP.100pct_all_148_tools_called_and_passed — called=148/148 missing=none` |

---

## 二、新增核心能力逐项实测明细

### 1. `#27 auto_edit(action="beat_onset_cut")` 纯鼓轨 / BGM 帧锁硬切
- **C++20 原生测试（`V282.auto_edit_beat_onset_cut_drum_stem`）**：在合成的 6.0s 周期 75Hz 底鼓脉冲（含 0.6s 静音前奏）WAV 上实测：
  - `drum_mode = true`，成功检出 `6` 刀；
  - 自动识别并跳过无鼓前奏 `introSkip = 0.580000s`；
  - 帧边界吸附最大误差 **`snapErr = 0.000000` 帧**；
  - `plan_only=false` 单次原子 `mutate` 正确铺满 `V1` 切镜片段与 `A1` BGM 淡入淡出轨并静音 `A2`。
- **HTTP MCP E2E（`MANAGE_DELIVERY_PACK.beat_onset_blind_plaque_dual_and_covers`）**：5.0s 底鼓脉冲切出 `5` 刀且 `max_frame_snap_error_frames < 0.01`。

### 2. `#148 manage_delivery_pack` 工业交付打包 5 动作全量实测
- **`status` & `blind_review`**：
  - 实测命中 AI 设问（`你是否曾经`）、空洞修饰废词（`总而言之/令人惊叹`）与模板过渡词（`接下来让我们`）并返回 `verdict="REVISE", flagged_shots=2`；
  - 洁净分镜放行返回 `verdict="PASS", flagged_shots=0`；
  - 严守冷启动零回归（未初始化 Studio 时不构造 `StudioMcpEngine`）。
- **`generate_vertical_plaque`**：
  - 原生 C++20 + DirectWrite 渲染出有效透明 RGBA8 PNG（PNG 魔数校验通过，`1920×1080` 宣纸朱砂双框竖排「全本地卡点」+ 红方印「原创」+ 左下角署名条 `58,755 B`）；
  - `place_on_track: "V2"` 自动创建 `V2` 视频轨、注册图片资产并铺满全片时长。
- **`export_dual_versions`**：
  - 同工程一键输出 `_clean.mp4`（自动隐藏 `V2` 题签轨）、`_signed.mp4`（保留 `V2` 题签轨）、`.room` 与 `.dcut` 双可编辑工程文件，且导出过程经 `MuUnlockScope` 释放主锁防读查询卡顿、`GpuSerialMutex` 精准仅对 `export_dual_versions` 加锁（其余 4 项纯 CPU 动作豁免）。
- **`generate_covers`（含视觉抽检缺陷闭环修复）**：
  - **视觉肉眼抽检发现与修复**：首轮视觉抽检发现在 `V2` 已放置竖排题签的工程上直接调 `render_project_frame` 会在封面右上角叠加双层题签重影；随即在 `mcp_tools_effects_export.cpp` 克隆 `hero_proj` 并将 `overlay_track`（默认 `V2`）设为 `hidden = true` 后渲染干净母帧；
  - **修复后重检确认**：复检 `16:9 (1600×900)` 与 `3:4 (1080×1440)` 封面 PNG，右上角竖排题签单层干净、抗锯齿中文锐利零乱码、零重影、零拉伸变形，并完整生成四平台 `platform_publish_drafts.json`（抖音 / 小红书 / B站 / X）。

---

## 三、同步升级的技能与配套离线 CLI 回归

- **DirectCut 双份技能对齐 `v2.8.1+`（`148` MCP）**：同步更新仓内与全局 `directstudio-director/SKILL.md` 与 `directcut-editor/SKILL.md`。
- **`h3-media-creator-studio` 升级至 `v2.9.6`**：
  - `drama_crew_cli.py` 新增 `blind-review`（含 `--strict`）与 `init` 自动生成 `DELIVERABLES.md`；
  - `video-editing-studio/scripts/` 新增离线备选 CLI `beat_cut_planner.py` 与 `pack_delivery_assets.py`（`contact-sheet` / `vertical-plaque` / `covers`）；
  - 上述 3 个 Python CLI 全部真机实跑自测 `ALL_V296_PYTHON_CLIS_OK` 通过。
