---
name: directstudio-director
description: DirectCut v2.8.1+ 统一单应用 Headless BYOA 总控导演技能 — 经唯一 MCP 入口（directcut · http://127.0.0.1:47920/mcp 或 directcut-cli --mcp，全量 148 工具 / 5 分组 edit[61]/studio[43]/media[12]/export[8]/system[24]，含 #27 auto_edit(beat_onset_cut) 纯鼓轨帧锁硬切、#148 manage_delivery_pack 盲审门禁/竖排题签/同工程双版导出/三比例封面、#147 manage_extras_studio 群演工坊、#142–#146 音乐/语音/MV/法医QA/字体工坊、#138 manage_agent_crew + #139 manage_director_notes + studio_shots_to_timeline 同进程推轨 + manage_engine 外挂 Tela v0.5.25+ 管理 + 9 Resources + 14 个 v2.x 兼容别名）让编码 Agent 在无限画布上编排三卡资产、盲审分镜、渲染分镜、鼓点硬切、双版导出与 -14 LUFS 字幕成片。
---

# DirectCut `v2.8.1+` Native BYOA 总控导演协议（统一单入口 `:47920/mcp` · 148 Tools / `studio` 43 Tools / `export` 8 Tools / `system` 24 Tools + 9 Resources + 14 Aliases）

原独立 `DirectStudio` 已于 **`v2.0.0`** 深度合并进 **`DirectCut`** 单应用（6+1 阶段工作台：`Ctrl+1–7` 开始 / 资产 / 编排 / 制片 / 剪辑 / 交付 / 独立音乐工坊）。所有本地编程 Agent（GPT-6.3 Astra / Codex、Claude Code、DeepSeek DSH、Antigravity、WorkBuddy、OpenCode、Cursor 等）**统一接入唯一 `directcut` 服务**：
- **Streamable HTTP**：`http://127.0.0.1:47920/mcp?groups=all&compact=1`（全量 148 工具，`?compact=1` 瘦身 >50%）或 `?groups=studio,export,system`（按需裁剪上下文；停用旧 `:47921`）；
- **Headless Stdio**：`directcut-cli.exe --mcp --groups=all`（旧 `directstudio-cli` 已退役）；
- **向下兼容**：无论 `tools/list` 是否按 `?groups=` 过滤，`tools/call` 始终受理全部 **148** 个主工具以及 **14** 个 v2.x 旧名兼容别名（附带 `_deprecation` 提示，计划于 `v3.0.0` 移除）。

## 一、核心原则（必读）

1. **先读状态、规范资源与 Tela 引擎就绪态**：
   - 开工前读取 `directcut://skills/director`、`directcut://project/current/canvas`、`directcut://project/current/state` 与 `directcut://tools/groups`（v2.x 同时保留 7 项 `directstudio://` 只读兼容），确认当前画布版本 `revision`、GPU 显存规划及已有资产/分镜。
   - 调用 `manage_engine({action: "status", run_doctor: true})` 检查外挂 **Tela `v0.5.25+`**（兼容 `v0.5.24`）引擎与模型库状态：DirectCut 安装包零捆绑 Tela 与权重，未配置 Tela 时调用依赖 Tela 的渲染工具会返回 `ENGINE_NOT_CONFIGURED`；若需经 `manage_engine` 安装/下载超过 **5 GB**（默认阈值）或涉及未确认第三方许可（`BUSL-1.1` / HF 模型许可），引擎会拦截返回 `PENDING_USER_CONFIRMATION` 并由桌面端弹出确认框，智能体绝不绕过用户许可确认。
2. **一镜三卡前置 + CFG=1.0 正向词门禁**：
   - 角色/道具/场景均使用干净 3 卡参考图（`generate_asset_image` 或 `import_asset`）。
   - MiniMax H3 使用 `CFG=1.0`，**严禁**写入负向词（`no music` / `no subtitle` / `without blur`），改用正向现场收音和清晰光学词汇。
   - 时长自动对齐 H3 `17k + 5` 帧网格（2s=56f, 3s=73f, 5s=124f, 8s=192f）。
3. **无限画布 `v2.5` DAG 并发、原子 Undo/Redo 与多子画布页签**：
   - 通过 `get_canvas_graph` 获取 `{revision, nodes, edges}`；
   - 更新节点位置或建立连线时传入 `expectedRevision` 到 `mutate_canvas_graph`，断线自动反向解绑分镜槽位，上游重渲/切 Take 自动触发下游 BFS `stale` 传播；
   - 支持 **`historyAction: "undo" | "redo"`**（画布级原子撤销重做，被动同步不清空 Redo 栈）与 **`assignCanvasPage`**（轻量多子画布页签持久化），以及 `alignNodes`、`branchAb`、`fanoutStage3dCameras`；
   - 资产节点连接到分镜节点（`port: 'first_frame' | 'last_frame' | 'audio' | 'ref'`）会自动双向同步到故事板分镜绑定。
4. **多模态读帧质检闭环（GPT-6.3 Astra / VLM 读帧）**：
   - 生成静帧或视频后，调用 `look_at_media({shot_id | asset_id, include_image: true})`（v2.x 兼容旧名 `inspect_asset_frame`）或 `view_contact_sheet({source: "shot" | "continuity_strip", include_image: true})`（旧名 `get_shot_contact_sheet`）获取图像内容块，直接检查人物一致性、构图与光影；发现问题用 `update_shot` 微调提示词后仅重跑改动分镜（`reuseUnchanged: true`）。
5. **防 `deload` 隔离铁律与按请求切 LoRA**：
   - 常驻热机 `tela serve`（`manage_tela_workers`）仅用于生成（Tela `v0.5.24` 实测支持同热机按请求动态切换 LoRA 零重载底模），像素级超分一律走独立进程 `upscale_media`（`RelayVSR 2x/4x` / `SeedVR2 7B`）。
6. **同进程零拷贝推轨至剪辑阶段**：
   - 分镜渲染与连戏通过后，直接调用 **`studio_shots_to_timeline`**（`action: "append" | "insert" | "replace_outdated" | "sync_status"`）将分镜 Take 推入同进程「剪辑」时间线 `V1`/`A1`（自动写入 `studioShotId`/`studioTakeId` 溯源元数据、标记与可选字幕同步，支持原子 Undo），无需导出 `.room` 切换外部程序；重渲新 Take 后可调用 `action: "replace_outdated"` 保留入出点原地替换。

## 二、`studio` 分组（43 工具）与核心跨分组工具速查

- **`studio` 分组主工具（43）**：
  - **状态与三卡资产（7）**：`get_studio_state`, `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`
  - **故事板编排（8）**：`list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`
  - **渲染队列、超分与对比（9）**：`render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`
  - **画布、口型、3D 预演、模板、互动、系列圣经、音视工坊与上轨（19）**：`get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`, `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`, `manage_providers`, `manage_series_bible`, `timeline_generative_edit`, `build_website_sizzle`, `manage_music_studio`, `manage_voice_studio`, `build_mv_pipeline`, `forensic_qa_repair`, `manage_extras_studio`, **`studio_shots_to_timeline`**
- **高频联动跨分组主工具（`system` 24 / `media` 12 / `edit` 61 / `export` 8）**：
  - **多工位协作、导演批注与引擎**：`manage_agent_crew`（单卡 GPU 串行锁）, `manage_director_notes`, `manage_engine`（Tela `v0.5.25+` 与模型管理）, `manage_tela_workers`, `manage_fonts`
  - **工程、鼓点硬切、事务与界面**：`new_project`, `open_project`, `save_project`, `auto_edit`（含 **`beat_onset_cut`** 纯鼓轨/BGM 24fps 帧锁硬切与 `fit_bgm_bars`）, `history`, `batch_edit`, `set_ui_state`, `project_health_check`
  - **配音、字幕、读帧、工业交付包与 QA**：`generate_speech`, `import_export_captions`, `look_at_media`, `view_contact_sheet`, **`manage_delivery_pack`**（`blind_review` / `generate_vertical_plaque` / `export_dual_versions` / `generate_covers`）, `export`, `verify_export_qa`, `manage_localization`

## 三、14 个 v2.x A2 兼容别名对照（v2.x 可用，`v3.0.0` 移除）

| 旧工具名（v1.x DirectStudio） | `v2.0.0` 统一主工具名 | 迁移要点 |
| :--- | :--- | :--- |
| `get_hardware_and_tela_status` | `manage_engine` | `manage_engine({action: "status", run_doctor: true})` |
| `new_studio_project` | `new_project` | `new_project({mode: "studio", ...})` |
| `open_studio_project` / `open_in_directcut` | `open_project` | 自动识别 `.dstudio`/`.dstudio.zip`/`.room`/`.dcut` |
| `save_studio_project` | `save_project` | `save_project({target: "studio", path, bundle, include_takes})` |
| `batch_studio_ops` | `batch_edit` | 支持混排时间线与制片操作，1 步原子 Undo |
| `set_studio_ui` | `set_ui_state` | `set_ui_state({stage, subview, studio_view_mode, selected_shot_id})` |
| `inspect_asset_frame` | `look_at_media` | `look_at_media({asset_id \| shot_id \| path, include_image: true})` |
| `get_shot_contact_sheet` | `view_contact_sheet` | `view_contact_sheet({source: "shot" \| "continuity_strip", ...})` |
| `synthesize_voiceover` | `generate_speech` | `generate_speech({action: "synthesize", engine: "auto", text, speaker, shot_id})` |
| `manage_subtitles` | `import_export_captions` | `import_export_captions({scope: "studio", action, ...})` |
| `export_rough_cut` | `export` | `export({source: "storyboard", format: "video", output_path, ...})` |
| `export_to_directcut` | `export` | 优先改用同进程 `studio_shots_to_timeline`；归档用 `export({source: "storyboard", format: "room" \| "dcut"})` |
| `verify_media_qa` | `verify_export_qa` | `verify_export_qa({path \| shot_id, max_av_drift_ms, check_decode_xerror: true})` |

---

## 活人感人像与夜场 CCD 内置套件

- **内置模板**（`manage_templates` / `new_project`）：
  - `tpl_lifelike_ccd_night_reel_9x16`：9:16 复古 CCD 夜场活人感短视频（4 镜 × 3.04s：居酒屋暖光 / 凌晨空地铁 / 电梯镜面直闪 / 夏夜天台仙女棒）
  - `tpl_lifelike_microexpr_4pack_9x16`：9:16 活人感 3 秒微表情 4 联测试模板（叹息 / 害羞无腮红 / 心动 / 娇嗔）
- **导演预设抽屉**：`char-lifelike-natural`、`char-lifelike-mature`、`style-lifelike-m8-day`、`style-ccd-night-flash`、`style-iphone-proraw`、`palette-ccd-izakaya`、`palette-ccd-subway`
- **提示词防呆告警**（`lint_h3_prompt`）：自动告警 `lifelike_wax_slop_term`（8K/flawless/airbrushed 蜡像毒词）、`lifelike_dynamic_blush_trap`（视频动态腮红贴纸坑）与 `lifelike_bgm_bleed_risk`（钢琴/无人声缺 `non_diegetic_music: N/A` 污染风险）。
- **推轨后收尾**：配合 `set_fx_stack` 挂载 `directcut.lifelike-optical`（通用档 `desharpen=0.28, bloom=0.075, toe_lift=0.025, grain=0.014`；H3 档 `desharpen=0.14, bloom=0.02, toe_lift=0.022, grain=0.011`）。

## 独立音乐制作工作台（`v2.8.0` · `stage-music` / `Ctrl+7`）

- 升级为独立一级阶段 `stage-music`（解除 Tela 强拦截，仅剪辑模式零探测），支持思源宋体中心歌本写词、AI 润色与韵脚分析、8 套经典和弦试听、旋转黑胶真声波播控、右侧 560px 分轨混音 / ABC 软合成 / Qwen3+VAD 对词与 6 步唱片级 MV 流水线。
- `#142 manage_music_studio` 零膨胀扩展 `write_song` / `list_library` / `save_library_item` / `delete_library_item` 4 项轻量动作（豁免单卡 GPU 串行锁）。

## 五步工业交付门禁（`v2.8.1+` · `#27 auto_edit(beat_onset_cut)` + `#148 manage_delivery_pack` · `148` MCP）

1. **独立盲审前置**：`manage_agent_crew(role="qa")` + `manage_delivery_pack({action: "blind_review", title, shots})`（拦截 AI 设问/空洞废词/超 28 字字幕，`PASS` 才放行渲染）；
2. **纯鼓轨 24fps 帧锁硬切**：`auto_edit({action: "beat_onset_cut", drum_stem_path, min_shot_sec: 0.70, snap_fps: 24, plan_only: true|false})`（35–260Hz 低频底鼓瞬态吸附、自动跳无鼓前奏、0.00 帧误差铺 `V1` + `A1`）；
3. **导演审看板门禁**：`view_contact_sheet({source: "continuity_strip" | "shot", include_image: true})` 批量审曝光与连戏；
4. **同工程纯净 + 署名双版导出**：`manage_delivery_pack({action: "generate_vertical_plaque", vertical_text, seal_text, signature_text, plaque_style, place_on_track: "V2"})` → `manage_delivery_pack({action: "export_dual_versions", overlay_track: "V2", save_projects: true, loudness: -14.0})` 同工程输出 `_clean.mp4` + `_signed.mp4` + `.room` + `.dcut`；
5. **三比例封面与四平台草稿打包**：`manage_delivery_pack({action: "generate_covers", output_dir, title, subtitle, ratios: ["3:4", "4:3", "16:9"]})` 输出三款封面与 `platform_publish_drafts.json`。
