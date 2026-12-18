---
name: directstudio-short-drama
description: DirectCut v2.0.0 编程 Agent 执导整部短剧端到端 SOP（统一 :47920/mcp 单应用 6 阶段工作台）— 从引擎体检、剧本一键搭好无限画布 DAG、角色/场景三卡定妆、48kHz 配音与口型同步、多模态读帧返修、同进程 studio_shots_to_timeline 直接推轨至剪辑阶段精剪，到交付阶段 -14 LUFS 带字幕 MP4 与 .dcut/.room/.dstudio 可编辑工程归档。
---

# DirectCut `v2.0.0` 编程 Agent 执导整部短剧（端到端标准作业流程）

当用户要求用编码 Agent（GPT-6.3 Astra / Codex、Claude Code、DeepSeek DSH、Antigravity、WorkBuddy 等）从头执导一部 9:16 竖屏短剧或 16:9 漫剧时，统一连接 **`DirectCut v2.0.0`** 单应用 MCP（`http://127.0.0.1:47920/mcp?groups=all` 或 `directcut-cli --mcp --groups=all`），按以下流程一气呵成推进：

## Step 0：外挂 Tela 引擎就绪检查
开工前调用 `manage_engine({action: "status", run_doctor: true})` 确认外挂 **Tela `v0.5.24+`** 引擎与本地模型目录已就绪（若返回未配置，提醒用户在桌面端「设置 › AI 引擎」完成四步引导或接管已有目录；下载 `> 5 GB` 或未确认许可时 `manage_engine` 会返回 `PENDING_USER_CONFIRMATION`，必须由用户亲自确认）。

## Step 1：一键搭建短剧工作流 DAG
必要时先用 `new_project({mode: "studio", title, ...})` 或 `adapt_short_drama` 拆剧，再调用 `build_drama_workflow` 一次性原子创建全剧资产槽位、分镜表（包含 `speaker` 与 `dialogue`）、无限画布 DAG 连线和初始字幕轨：
- 竖屏短剧默认 `aspectRatio: "9:16"`, `resolution: "544p"`（精修阶段升级 `balanced_latent_up` 1088p 或 `native_1080p`）；
- 相邻同场景正反打填写 `sceneTag` 与 `cutToNext`（`kind: "action" | "reaction"`）。

## Step 2：补齐三卡参考图并视觉自检
对 `build_drama_workflow` 创建的角色/道具/场景卡逐个调用 `generate_asset_image`（`ideogram_4_6` 或 `h3_image`）产出高清参考图，并用 `update_asset` / `mutate_canvas_graph` / `bind_shot_refs` 挂载至对应分镜。
随后调用 `look_at_media({asset_id, include_image: true})`（v2.x 兼容旧名 `inspect_asset_frame`）直接看图确认角色服装、脸部与画风统一。

## Step 3：全剧本地配音（48kHz WAV）与口型同步对齐
1. 对每句有 `dialogue` 的分镜调用 `generate_speech`（v2.x 兼容旧名 `synthesize_voiceover`）：
   - 传入 `{action: "synthesize", shot_id, speaker, text, engine: "auto"}`（优先本地 IndexTTS 2.5 / VoxCPM2 / Kokoro，零依赖兜底并规范为 48kHz WAV）；
   - 工具会自动将生成的 `Audio` 资产绑定到该镜头的 `audio` 槽并更新台词字段。
2. 对含对白镜头调用 `apply_lip_sync({shotId, tier: "draft"})`：
   - 自动读取配音实长并对齐 H3 `17k+5` 帧网格，驱动 Tela `--audio <wav>` 输出唇形与节奏同步的分镜视频。

## Step 4：全工程巡检 + 批量渲染（增量指纹复用）
1. 先跑 `lint_h3_prompt({scope: "project", tier: "draft"})`，确保 `blockedShots === 0`；
2. 48GB+ 显卡建议先用 `manage_tela_workers({action: "start", preset: "h3_fl2va"})` 开启常驻热机（支持 Tela `v0.5.24` 同热机按请求动态切 LoRA 提速）；
3. 调用 `batch_render_shots({tier: "draft", reuseUnchanged: true, wait: true})` 完成无对白空镜与连戏镜的批量出片。

## Step 5：多模态读帧 + 连戏验收 + 字幕校准
1. 调用 `view_contact_sheet({source: "continuity_strip", include_image: true})`（v2.x 兼容旧名 `get_shot_contact_sheet`）审查全片相邻镜连戏；
2. 对重点特写镜头调用 `look_at_media({shot_id, include_image: true})` 查验面部、手部与景别；
3. 调用 `import_export_captions({scope: "studio", action: "auto_from_shots"})`（v2.x 兼容旧名 `manage_subtitles`）按渲染后各 Take 的精确实际时长重新生成字幕时间轴，可按需导出 `.srt` 核对。

## Step 6：同进程推轨精剪 → 交付阶段 `-14 LUFS` 导出与多格式归档
1. **同进程推轨进入「剪辑」阶段（默认标准闭环）**：
   - 调用 **`studio_shots_to_timeline({action: "append", video_track: "V1", audio_track: "A1", add_markers: true, sync_subtitles: true})`**，在**同一 DirectCut 进程内零拷贝**将全剧分镜 Take、标记与字幕直接推入剪辑时间线（片段自动绑定 `studioShotId` / `studioTakeId` 溯源元数据）；
   - 若审片后返修重渲了某镜头新 Take，无需手换素材，直接调 **`studio_shots_to_timeline({action: "replace_outdated"})`** 保留时间线入出点原地刷新；
   - 在剪辑阶段按需使用 `edit` 分组工具完成高级转场（`set_transition`）、调色与声明式特效（`set_grade` / `set_fx_stack` / `manage_fx_packages`）、片头文字动效与字幕精修（`add_title` / `set_title_style` / `set_captions`）、配乐闪避与混音（`set_audio` / `measure_loudness`），并用 `get_frame` + `get_scopes` 做视觉闭环。
2. **交付阶段导出与双工质检（`Ctrl+6`）**：
   - 导出前调用 `project_health_check` 执行 DC 7 维 + 制片 5 维联合体检；
   - 调用 `export({wait: true})` 输出 `-14.0 LUFS / <= -1.3 dBTP` 带字幕成片 MP4（若仅需跳过剪辑快速看故事板粗剪，也可直接调用 `export({source: "storyboard", format: "video", ...})`，旧名 `export_rough_cut`）；
   - 随后调 `verify_export_qa({path})`（旧名 `verify_media_qa`）+ `view_contact_sheet` 验证 `decodeXerrorOk === true`、`avDriftMs <= 30.0` 与全片画面零异常。
3. **可编辑工程归档留底**：
   - 调用 `save_project` 保存 **`.dcut` + `.room`** 双可编辑时间线工程（并可按需调用 `save_project({target: "studio", path})` 保存 `.dstudio` 制片工程，或 `export({source: "storyboard", format: "room" | "dcut", output_path})` 归档），供用户随时在 DirectCut 桌面端二次精修。
