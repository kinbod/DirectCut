# DirectCut v2.7.0 — 唱片级 MV 引擎与 `agy-mv-studio` 技能原生融合架构设计

- **版本目标**：`DirectCut v2.7.0`（基于 `v2.6.0` 工作区基线，**SSOT 保持精准 `145` 工具零膨胀**）
- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)
- **设计日期**：2026-12-21
- **状态**：待用户审核拍板（尚未改动任何业务代码）

---

## 一、设计动机与 `v2.6.0` 差距根因

基于《海盐晨光》`v2.6.0` 真机实测日志与 `YuE2 Studio + ComfyUI H3`（`agy-mv-studio` 技能）源码级对比，识别出 6 个核心落差：

1. **音频路由误降级**：独立脚本向 `music_pair_select` 误传 `native/yue2-cpp`（实际 `YuE2` 本尊契约为 `music_source: { kind: "local" }`），叠加 `ABC length=0` 与 `song_export_get` 必填键 `export_id` 缺失，导致静默退回 `acestep-cpp / quality-q8`；
2. **视觉路线与分辨率降级**：仅用 1 张定妆照盲抽 `960×544` (0.52 MP) 一步 `Ref2VA` 硬拉 1080p，未调用本机已有 `minimax_h3_fl2va` 做两步法高清首/尾帧渲染，像素面积差 2 倍且构图高度雷同；
3. **缺少 H3 原生提示词协议与六检门禁**：裸写短英文词，未内置 `agy-mv-studio` 实证沉淀的 `I2VA 45–65w` 增量动作律、`Ref2VA` 6 段式 `<Subject 1>/<Audio 1>` 协议、`<scenetrans>` 续唱与 `check-storyboard` 6 检门禁；
4. **节拍分镜为匀速数学除法**：`mvBeatPlanner.ts` 未接入 DirectCut C++ 已有 `AI_BEAT` 真实鼓点能量检测，整片呈 `4.44s` 等长幻灯片节奏；
5. **后期光学与字幕未完全发挥**：未按风格母版自动挂载 DirectCut 内置 **36 款 35mm Look** 与 WGSL 特效；DirectWrite 扫色为整字离散跳变而非字内平滑渐变，且 `add_title` 副标在高光背景下未显影；
6. **唇部 ROI 质检粗粒度**：`export_qa.cpp` 未复用 `native/ai/` 已有 `detect_faces_onnx_yunet`，对全片远景/背影帧粗算 `lip_motion_audio_corr` 易被噪声稀释。

---

## 二、总体架构与模块职责（KISS 零膨胀原则）

**不新增 MCP 工具数量（保持 `145/145`）**，通过增强既有 `#144 build_mv_pipeline`（扩展 4 个 `action`）、`#145 forensic_qa_repair`、C++ 渲染/质检内核与桌面端 `MV 卡点` Tab，原生融合 **`agy-mv-studio`** 全部核心导演文法：

```text
[用户需求 / 歌名 / 歌词 / 曲风 / 外部参考音频]
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│  mvSkillsCatalog.ts (内置 agy-mv-studio 完整方法论库)     │
│  · 14 套视觉风格母版 (HEX 色板/光影/介质/Look/H3 路由)    │
│  · 17 类曲风自动映射 + 4 套轨道配比 + 4 卡硬隔离资产清单   │
│  · GATE-01 四档真实分级路由 + 毒词与 pi-H3 1.0 禁用门禁   │
│  · 可选挂载外部自定义技能 JSON (零硬编码本机路径)          │
└──────────┬───────────────────────┬───────────────────────┘
           │                       │
           ▼                       ▼
┌─────────────────────┐  ┌─────────────────────────────────┐
│ MusicStudioManager  │  │ mvH3PromptCompiler.ts           │
│ · ACE Flash 写 ABC  │  │ · I2VA/FL2VA (45–65w 增量动作)  │
│ · 严格锁定 YuE2     │  │ · Ref2VA 六段式 <Subject>/<Audio>│
│   { kind: "local" } │  │ · L2VA 单尾帧倒推 & <scenetrans> │
│ · 零静默降级门禁     │  │ · check-storyboard 6 检硬门禁    │
│ · BS-RoFormer 48k   │  └──────────────┬──────────────────┘
└──────────┬──────────┘                 │
           │ 48kHz 母带 + 零鼓点干声切片  ▼
           │                  ┌────────────────────────────┐
           │                  │ Tela 两步法高清渲染编排     │
           │                  │ · 非对嘴: H3-Image 逐镜首帧 │
           │                  │   → minimax_h3_fl2va       │
           │                  │     (1344×768 / 末帧续首帧) │
           │                  │ · 对嘴: fasth3_omniref_8step│
           │                  │   + flex_ref2va:0.45 10步  │
           │                  │   (1344×768, 门面1920×1088)│
           │                  └──────────────┬─────────────┘
           ▼                                 ▼
┌──────────────────────────────────────────────────────────┐
│ DirectCut C++20 原生后期总装与法医质检闭环                │
│ · 真实 AI_BEAT 鼓点能量快切 + SongRefResolver 符号寻址     │
│ · 14 母版自动挂载 36 款 35mm Look + 副歌微震/银盐颗粒     │
│ · DirectWrite 字内亚像素连续平滑扫光 (PushAxisAlignedClip)│
│ · 商业级片头卡 (宽字距主标 + 细分割线 + 副标 + 暗角柔衬)   │
│ · export_qa.cpp 复用 detect_faces_onnx_yunet 唇部 ROI 精测│
└──────────────────────────────────────────────────────────┘
```

---

## 三、六大核心模块详细设计

### 模块 A：`MusicStudioManager` 修复 `YuE2` 本尊与组合流契约
- **文件**：`apps/desktop/src/main/musicStudioManager.ts`
- **改动**：
  1. 严格区分 **YuE2 本尊（`music_source: { kind: "local" }`）** 与原生扩展引擎（`acemusic-cpp` / `acestep-cpp` / `minimaxmusic-cpp`），严禁将 `yue2-cpp` 拼进 `kind: "native"`；
  2. 组合流 `ace_compose_yue2_render` 强制核查 `parameters.generate_score: true` 与 `ABC` 校验结果；若 `ACE` 未产出有效 `ABC` 或 `YuE2` 未就绪，**默认抛出可读错误（禁止静默退回 `ACE-Step 1.5`）**，仅在用户显式传 `allow_fallback: true` 时回退；
  3. 统一修正 `song_export_get` 调用参数为必填键 `export_id`（兼容旧版 `id`）；
  4. 明确标注 6 段式英文 `style` 校验与 `[Intro]/[Verse]/[Chorus]/[Bridge]/[Outro]` 标签净化。

### 模块 B：内置 `agy-mv-studio` 完整技能库与 H3 编译器（纯 TS 数据驱动）
- **新增文件**：
  - `apps/desktop/src/shared/mvSkillsCatalog.ts`：完整内置 **14 套高胜率视觉风格母版**（HEX 色板、有源光影公式、光学介质、推荐 DirectCut 35mm Look / 是否开启轻光学收尾 / 默认 H3 路由）、**17 类曲风自动映射表**、**4 大轨道配比模板**（`60:30:10` / `80:5:15` / `20:70:10` / `85:15:0`）、**4 卡硬隔离规范**（Mode A/B/C/D）、**9:16 竖屏安全区规则**（顶 12% / 底 18% / 主体 20%–78%）与 **五大自然衔接锁**；
  - `apps/desktop/src/shared/mvH3PromptCompiler.ts`：
    - 五模式提示词编译器（`I2VA`/`FL2VA` 45–65w 增量动作+最小锚点律、`Ref2VA` 6 段式 `<Subject 1>/<Audio 1>` + 去灰底解耦 + `<d>[Chinese]</d>` + `<scenetrans>`、`L2VA` 单尾帧倒推、`T2VA` 独立完整重建）；
    - `checkStoryboard6Gates()` 6 检硬门禁：Hook 密度、帧网格 `17k+5 <= 362f`、同屏 `<=3` 人、四键地标继承（`fixed_landmarks` / `character_positions` / `exited_character_status` / `lighting_baseline`）、时间轴零空洞、唱词防截断；
    - 毒词与误用拦截器：前端生图禁 `35mm film grain`/`8k` 尾缀；视频禁 `"same as above"`/`@图片1`/`keeping every shadow airy`/`perspiration sheen`/`dramatic teal and orange`；**硬拦截**旧版 `pi-H3 1.0` 上正片及在非蒸馏底模上挂 `pika_h3_flex_ref2va @ 0.45`。
- **外部技能零硬编码可扩展**：支持可选环境变量 `DIRECTCUT_MV_SKILLS_DIR` 读取用户自定义母版 JSON 覆盖/追加内置母版，**源码零本机路径、零外部脚本捆绑**。
- **合规脱敏**：所有面向界面、文档与默认提示词的说明严守零禁用商业云词规范，角色生图默认走本地 `minimax_h3_image` / 外部算力网关抽象。

### 模块 C：真实节拍能量动态分镜 + `Tela` 两步法高清渲染
- **文件**：`apps/desktop/src/shared/mvBeatPlanner.ts`、`apps/desktop/src/main/mvPipelineManager.ts`
- **改动**：
  1. **动态节奏分镜**：新增 `SongRefResolver` 符号节拍寻址（`bar9`, `bar9.3`, `line4@词 +0.5b`, `-0.1s`）；接入 DirectCut C++ `analyze_media` 返回的真实 `beats`、`downbeats` 与段落 RMS 能量，实现 **主歌 `3.2–4.5s` → 预副歌 `2.0–2.8s` → 副歌 `1.4–2.4s` 踩强拍快切**（保留纯公式模式供 `dry_run` 或无音频时回退）；
  2. **两步法渲染编排（`action: "render_mv_shots"`）**：
     - 叙事/空镜/过渡镜：先调用本地 `Tela` `minimax_h3_image` 逐镜生成强冷暖/景别反差的高清首帧（`1344×768` 或 `9:16` `768×1344`，同空间连戏镜自动抽上一镜末非黑有效帧），再调用 **`minimax_h3_fl2va`**（支持 `--first-frame`/`--last-frame`）；
     - 严苛唇齿对口型镜：`fasth3_omniref_8step + pika_h3_flex_ref2va:0.45`（`10 steps`, `1344×768` / 门面特写可选 `1920×1088`），参考图预缩提示 `<=1024px`，严格串行经过 `GpuSerialMutex`；
     - 胶片近景保护：带 35mm 胶片颗粒的写实人像近景自动标记跳过 `RelayVSR 2x` 超分防树皮化；
  3. **自动挂载后期风格**：`assembleBeatCut` 按选中母版自动挂对应 **35mm 胶片 Look**（如 `Kodak 2383` / `Portra` 等内置 Look）+ 单色亮度颗粒 + 副歌强拍轻微推拉/光晕脉冲。

### 模块 D：字内亚像素连续平滑扫光（`\kf` 级）+ 商业片头卡升级
- **文件**：`native/media/src/text_renderer.cpp`、`native/media/src/media_exporter.cpp`
- **改动**：
  1. **字内亚像素平滑扫光（Pixel-Clip Progressive Sweep）**：在 `text_renderer.cpp` DirectWrite `karaoke_sweep` 路径中，根据 `time_sec` 计算当前字精确扫色进度 `word_frac ∈ [0, 1]`，采用 **`PushAxisAlignedClip` 双层绘字**——底层渲染未唱柔和白，裁剪层按连续像素宽度 `x_split` 水平裁剪叠加暖金高亮层（`#FFE484`），实现 **100% 如水流般平滑推进的 MV `\kf` 扫光**，零外部依赖且预览与导出帧级一致（GDI+ 路径同步支持 `SetClip`，非 `karaoke_pulse` 单字测试 `WAVEB_P12` 保持 100% 原逻辑）；
  2. **片头卡商业级排版修复**：排查修复 `add_title` 的 `secondary_text` 未在高光背景显影的 Bug，补充「柔衬局部暗角 + 宽字距主标 + 细水平分割线 + 优雅副标」标准 MV 片头版式。

### 模块 E：`export_qa.cpp` 复用 `detect_faces_onnx_yunet` 唇部 ROI 精测
- **文件**：`native/media/src/export_qa.cpp`
- **改动**：
  1. 复用仓库 `native/ai/` 已有 `detect_faces_onnx_yunet`（未装模型权重时回退 `detect_skin_face_boxes_rgba`）；
  2. 仅对检出有效人脸（占比达标）的**下 1/3 嘴部 ROI 区域**计算帧间运动并与 `±50ms` 音频 RMS 包络求 Pearson `r`，彻底剔除远景、空镜与背影帧干扰；
  3. 同步报告 `lip_roi_face_frames` 字段，供 `ForensicRepairManager` 精准判断真对口型失配并触发换种/升档返修。

### 模块 F：SSOT 契约与桌面端 `MV 卡点` 技能工作台
- **文件**：`schemas/mcp-tools.ssot.json`、`apps/desktop/src/renderer/src/studio/components/MusicStudioView.tsx`、`apps/desktop/src/renderer/src/i18nStudio.ts`
- **改动**：
  - **`#144 build_mv_pipeline` 扩展 `action` 枚举**（**工具总数保持 `145` 不变**）：
    - `list_skills`（查询 14 母版 + 17 曲风 + 4 轨道配比 + GATE-01 路由表）
    - `compile_prompts`（按母版与五模式编译 H3 提示词并跑拦截）
    - `check_storyboard`（执行 6 检硬门禁与词数/毒词审查）
    - `render_mv_shots`（按 `dry_run` 或真机 `Tela` 两步法/分层路由串行渲染）
  - 新增参数：`skill_key`、`genre_key`、`track_mix`、`render_tier`（`fast` / `balanced` / `cinema_1344` / `hero_1088`）、`two_step_keyframes`、`use_real_beats`、`apply_film_look`、`allow_music_fallback`；
  - **`MV 卡点` Tab UI**：新增 14 套视觉母版色板选择器、17 曲风一键匹配、两步法/分辨率/副歌快切开关、6 检门禁结果徽章与提示词预览弹窗（全量 i18n，0 硬编码中文、0 功能 emoji）。

---

## 四、兼容性与非目标声明
- **不碰并行未提交特效包**：工作区已存在的 `resources/fx-packages/directcut.lifelike-optical/`（导致当前 `selftest` 包数量断言 `13 != 12`）保持原样，不擅自删除或修改；若后续确认合入该特效包，再单独对齐数量断言。
- **零捆绑原则不变**：严禁捆绑 `tela.exe`、`YuE2-Studio.exe`、任何模型权重或外部 Python 技能脚本进安装包。
- **向下兼容**：`v2.6.0` 已有 `.dcut` / `.room` / `.dstudio` 工程与既有 `145` 工具全部参数保持 100% 兼容。
