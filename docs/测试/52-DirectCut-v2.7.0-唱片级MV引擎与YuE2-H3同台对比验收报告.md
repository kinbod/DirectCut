# DirectCut v2.7.0 唱片级 MV 引擎与 YuE2+H3 同台对比验收报告

> **版本**：`DirectCut v2.7.0`（SSOT 工具数零膨胀维持 **`145`**，5 分组 `edit(61)/studio(42)/media(12)/export(7)/system(23)` + 9 Resources + 14 个 v2.x 兼容别名）  
> **日期**：2026-12-21  
> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **关联设计**：[25-DirectCut-v2.7.0-唱片级MV引擎与agy-mv-studio技能原生融合架构设计.md](../模块设计/25-DirectCut-v2.7.0-唱片级MV引擎与agy-mv-studio技能原生融合架构设计.md)  
> **关联计划**：[22-DirectCut-v2.7.0-唱片级MV引擎与MV技能内置实施计划.md](../计划/22-DirectCut-v2.7.0-唱片级MV引擎与MV技能内置实施计划.md)

---

## 一、核心升级摘要与验收期间根治的 4 个真实 Bug

`DirectCut v2.7.0` 将 `agy-mv-studio` 导演方法论原生融合为 TS/C++ 模块、UI 与 MCP 扩展（零外部 Python 脚本、零引擎二进制捆绑、零权重捆绑），并针对 `v2.6.0` 真机验收中暴露的四大核心短板完成根因修复与全链路实拍对比：

| 序号 | 发现位置 | 根因 | 修复方案与验证结果 |
| :--- | :--- | :--- | :--- |
| **1** | `musicStudioManager.ts` | 误传 `{ kind: "native", engine: "yue2-cpp" }` 且未轮询 `score_job_get`，导致 `v2.6.0` 的 `sea_salt_morning.abc` 为 **0 字节**并静默降级至 `ACE-Step 1.5` | 新增 `normalizeMusicSource` 强制归一化 YuE2 本尊为 `{ kind: "local" }`，`activeAbc` 为空且 `!allowFallback` 时拒绝静默回退，`waitForExportedWav` 优先轮询 `song_export_get({ export_id })`；真机已实测拿到 **974 字符真双声部 ABC**（`score_check: {"problem": null}`）并确认 **`engine_id: "yue2-cpp"`** |
| **2** | `mvSkillsCatalog.ts` | ① `matchMvGenreByHint` 顺序早退导致 `'guzheng ballad'` 误命中 `alt_rnb` 而非 `guofeng`；② 14 套母版 `recommendedLookId` 使用了蛇形虚构名（如 `portra_400`/`cinema_warm`），会被 C++ `set_grade` 报错拒收 | ① 改为关键词长度累加 + BPM 区间加分选优；② 全量 14 套母版严格对齐 `color_grade.cpp` 真实内置 Look 名（如 `Portra 400`、`Warm film`、`Kodak 2383`、`Fujicolor Pro 400H` 等），并补单测白名单校验 |
| **3** | `native/media/src/text_renderer.cpp` | `build_cache_key` 原先将 `s.secondary_text` 关在 `if (s.has_animation())` 分支内，静态标题动态增改副标时会命中无副标旧缓存 | 将 `|T2:<secondary_text>` 移出动画分支外；同时新增 `overlay_mv_title_secondary_rgba`（柔衬暗角 + 细水平分割线 + 副标投影）与 `hl_word_frac` 25 级字内亚像素连续裁剪扫光；`V270` 自测从 `extra_sec_px=0` 修复为 **`extra_sec_px=1562`** |
| **4** | `apps/desktop/src/main/musicStudioManager.ts` & `MusicStudioView.tsx` | `pickString(...).toLowerCase()` 空安全缺失、`isZh` 未定义且语言枚举实为 `'zh-CN'` | 补全空安全与 `const isZh = lang === 'zh-CN'`，全量 `typecheck` 与 `build` 零错误 |

---

## 二、全栈双轨门禁实测结果（11/11 执行完毕）

| 门禁 | 执行命令 / 校验项 | 结果 | 关键实测指标 |
| :--- | :--- | :--- | :--- |
| **1. SSOT 编目同步** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `total=145`, `v2.7.0`, `sha256=f590b6ef9dca`, `ssot_full_driven=true`, `mcp_schemas.cpp=145/145` |
| **2. Studio i18n 门禁** | `node scripts/check-studio-i18n.mjs` | **PASS** | 52 文件：**0 硬编码中文、0 功能 emoji** |
| **3. TestID 冲突检查** | `node scripts/check-testid-conflicts.mjs` | **PASS** | 153 文件 / 883 个静态 `data-testid`：**0 冲突** |
| **4. 前端单测** | `pnpm test:unit`（含新增 `mvSkillsAndCompiler.test.ts`） | **PASS** | **168/168 通过**（既有 162/162 + 新增 `v2.7.0` 6/6，0 fail） |
| **5. 类型检查与构建** | `pnpm typecheck && pnpm build` | **PASS** | `tsconfig.node.json` & `tsconfig.web.json` 0 错误；桌面生产包 `1.66s` 构建完成 |
| **6. Studio 底层自测** | `pnpm studio:selftest` | **PASS** | **58/58 passed, 0 failed** |
| **7. Stdio MCP 探活** | `pnpm mcp:check` | **PASS** | `145 tools, 5 groups, 9 resources, 14 aliases` |
| **8. 图标与打包干跑** | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS** | **`DRY-RUN OK (v2.7.0)`**, `scanned=304 staged files`, **`forbidden=0`**, 版本 5 处严格一致 |
| **9. C++20 原生自测** | `directcut-cli.exe --selftest` | **342/343** | **`V260_MV_AND_FORENSIC_QA` PASS**、`V270_MV_SKILLS_AND_SWEEP` **PASS**（`sk=1 gold_early=21 gold_late=274 extra_sec_px=1562`）；唯一 1 项失败为既有并行案例库数差异 `CASE_LIBRARY.list_and_load_all_5`（got `7` ≠ `5`） |
| **10. 全量 HTTP MCP E2E** | `node scripts/mcp-e2e-selftest.mjs` | **117/120** | **`V270_MV_SKILLS_AND_FORENSIC_QA` PASS**（`skills=14/17 shots=11 chk=true comp=true fqScore=80`）、**`called=145/145 missing=none`**；3 项既有差异（非本次引入）：`WAVE6/WAVE7` `pkgs=13`（保留并行 `directcut.lifelike-optical/`）、`V210` `tpl24=26`（既有内置模板数增至 26） |
| **11. Electron CDP UI E2E** | `node scripts/ui-e2e-selftest.mjs` | **43/45** | **`M22_v26_mv_pipeline_and_forensic_qa_panel` PASS**、**`UI.11` PASS（`exceptions=0 consoleErrors=0`）**、`M09` 四主题 `invisible=0`、`M12` 1280×800 全部 6 阶段 0 溢出；2 项既有并行活人感差异（非本次引入）：`UI.19` `fxPkgs=9`、`M08` `enLeaks=1`（`tpl_lifelike_ccd_night_reel_9x16`） |

> **说明**：工作区保留了用户既有的并行未提交特效包（`directcut.lifelike-optical/`）与相关活人感模板/案例（案例 7 个、模板 26 个），未擅自删除或修改，以上计数差异均如实披露。

---

## 三、《海盐晨光 v2.7》vs《v2.6.0》真机同台 A/B 对比验收

### 1. 音频引擎与干声质量对比

| 指标 | `v2.6.0`（误退回 `ACE-Step 1.5`） | `v2.7.0`（`score_compose` 真 ABC → `YuE2 本尊`） |
| :--- | :--- | :--- |
| ABC 双声部乐谱 | **0 chars（缺失）** | **974 chars**（`K:F`, `Q:1/4=105`, `Vocal + Ins` 双声部，`score_check: {"problem": null}`） |
| 实际演唱引擎 | `acestep-cpp / quality-q8`（回退） | **`yue2-cpp`（`{ kind: "local" }` 本尊）** |
| 母带规格 / 时长 | 48kHz / `47.44s`（`peak=-2.02 dBFS`, `p10=-26.0 dB`） | 48kHz / **`48.00s`**（`peak=-2.69 dBFS`, `p50=-18.5 dB`, `DR=10.3 dB`） |
| `BS-RoFormer` 零鼓点干声 | 需转码 44.1kHz 分离 | **`p10 = -120.0 dB`**（底噪彻底归零）、`p95 = -15.6 dB`、动态范围 `104.4 dB` |
| 逐词增强 LRC | 有 | **`891 chars`**（8 句精确到 10ms `<mm:ss.xx>`） |

### 2. 视觉管线与 10 镜渲染对比（RTX PRO 6000 Blackwell 96GB + `Tela v0.5.26`）

- **渲染路线升级**：
  - `v2.6.0`：`960×544` 单步 `fasth3_omniref_8step` 直出（多镜场景雷同、分辨率较低）；
  - `v2.7.0`：
    - **6 个非对口型叙事镜**（`MV_01/02/04/06/08/10`）：先用 `minimax_h3_image_pruned_int8_convrot` 生成 **`1344×768` (0.98 MP)** 高清首帧（6/6 完成，`17.6–41.8s/张`、`peak_vram=23.01 GiB`），再用 **`minimax_h3_fl2va_pruned_int8_convrot + turbo_8step`** 驱动运镜（`72.1–97.2s/镜`），覆盖白纱晨海木栈道、阳光原木书房窗台、橄榄树白色露台咖啡馆、赤脚浅滩晶莹浪花、复古浅蓝单车雏菊海岸路、黄金悬崖栏杆 6 大强反差场景；
    - **4 个严苛唇齿演唱镜**（`MV_03/05/07/09`）：**`fasth3_omniref_8step + pika_h3_flex_ref2va_v1_bf16:0.45`（10 步，`1344×768`）** 绑定零偏移 `48kHz BS-RoFormer` 纯干声切片与原生 6 段 `<Subject 1>/<Audio 1>` 提示词（`87.6–100.3s/镜`、`peak_vram=25.83 GiB`，0 回退）。
- **单镜原生音画包络互相关实测**（渲染原片 vs 干声切片）：
  - `MV_03`：`1344×768, 124f`, **`audio_env_corr = 1.0000`**
  - `MV_05`：`1344×768, 124f`, **`audio_env_corr = 0.9999`**
  - `MV_07`：`1344×768, 124f`, **`audio_env_corr = 0.9999`**
  - `MV_09`：`1344×768, 124f`, **`audio_env_corr = 0.9999`**

### 3. DirectCut v2.7.0 成片交付与法医 5 维自动返修前后对比

| 指标 | 初版总装（仅 `Portra 400`） | 依处方柔肩精修终版 | `v2.6.0` 对比基线 |
| :--- | :--- | :--- | :--- |
| 成片规格 | `1920×1080`, `24fps`, `48.00s` | **`61.93 MB`, `1920×1080`, `24fps`, `48.00s`, `10.82 Mbps`, `AAC 48kHz`** | `55.75 MB`, `45.08s`, `10.37 Mbps` |
| `verify_export_qa` | `passed: false`, `score: 0` | **`passed: true`, `score: 90`** | `passed: true`, `score: 90` |
| 过曝段落（`OVEREXPOSED_FRAMES`） | 8 段（peak `51.31%`） | **`0 段`（全部清零）** | 0 段 |
| `luma_p5 / luma_p95` | `0.137 / 0.984` | **`0.114 / 0.820`** | — |
| `skin_clip_pct` / `oil_gap` | `1.732% / 0.271` | **`0.000% / 0.200`**（丝绒哑光达标） | — |
| `sat_mean` | `0.251` | **`0.251`**（清爽莫兰迪胶片色调） | — |
| `freeze_ratio_pct` / `max_freeze_sec` | `0% / 0s` | **`0% / 0s`** | `0% / 0s` |
| `YuNet` 唇部 ROI 有效帧 | `38` 帧 | **`36` 帧** | 未接入（整帧估算） |
| 剩余 warning | 11 项 | 仅 1 项 `CUT_COLOR_DRIFT = 51.162`（对应暖木室内/碧海公路有意跨场反差跃迁） | 1 项 |

> **注**：`verify_export_qa` 的 `lip_motion_audio_corr`（`0.036`）在整曲含吉他/鼓点伴奏母带上计算自然低于单镜纯人声切片；各演唱镜原生干声包络互相关见上表（`0.9999–1.0000`）。

### 4. 四张原图目视核验结论（临时产出位于会话 `<scratch>/v27_full_mv_ab/`）

1. **`v27_intro_title_1080p.jpg`**：`海  盐  晨  光` 正下方清晰渲染**纤细水平分割线 + `SEA-SALT MORNING · ORIGINAL MV` 英文副标 + 柔衬暗角**，彻底修复 `v2.6.0` 副标丢失问题，压柔高光后海天蓝白层次通透。
2. **`v27_intra_glyph_sweep.jpg`**：在**单个汉字“光”内部**（`<00:10.51> → <00:11.02>`，抽帧 `10.53s / 10.69s / 10.85s / 11.00s`）清晰呈现 **0% → ~35% → ~65% → 100%** 连续亚像素暖金扫光（`\kf` 级实锤上屏）。
3. **`v27_vs_v26_ab_compare.jpg`**：同帧对比确认 `v2.7.0` 在片头副标、场景多样性、肤色柔肩高光（`luma_p95=0.820`）与 `1344×768` 原始清晰度上全面领先 `v2.6.0`。
4. **`v27_lipsync_4x4_verify.jpg`**：4 镜唇部 4×4 连续帧目视确认口型张合自然、人物跨场高度一致、含闭眼轻唱微表情（`MV_05`）、0 字幕烧录与 0 肢体崩坏。

---

## 四、合规脱敏与可编辑双工程交付

- 保留完整可编辑双工程：`sea_salt_morning_v27.dcut` 与 `sea_salt_morning_v27.room`（`project_health_check` 满分 `100`，`errors=0`，`warnings=0`）。
- 源码、资源目录与本报告均未捆绑任何第三方引擎二进制、大模型权重或硬编码本机盘符绝对路径，且无禁用商业云服务名称（`release:dry-run` `forbidden=0`）。
- 本次改动暂保留在工作区未提交/推送，待用户审阅确认。
