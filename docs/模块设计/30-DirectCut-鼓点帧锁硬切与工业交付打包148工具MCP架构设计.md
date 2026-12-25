# DirectCut `v2.8.1+` 鼓点帧锁硬切与工业交付打包（`148` MCP 工具）架构设计

- **版本基线**：`DirectCut v2.8.1+`（增量叠加在 `#147 manage_extras_studio` 之上，SSOT `147 → 148`）
- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)
- **日期**：2026-12-22
- **归口分组**：
  - `#27 auto_edit`（`edit` 分组原地扩展 `action: "beat_onset_cut"`）
  - `#148 manage_delivery_pack`（`export` 分组新增，`export: 7 → 8`；Edit-Only 仅剪辑模式 `104 → 105` 工具，继续保持 0 次 Tela 探测）

---

## 1. 设计动机与第一性原理

在本地多智能体 AI 视频制片与精剪交付闭环中，有五项高频痛点反复导致返工与算力浪费：

1. **脚本油腻 AI 腔流进渲染阶段**：AI 撰写分镜旁白常混入“你是否曾经/你见过/总而言之/令人惊叹”等设问与空洞修饰词，一旦进入出图/生视频阶段才发现就浪费大量 GPU 时间。
2. **先剪画面再硬塞 BGM 导致错拍与漂移**：传统流在剪完画面后再强行匹配音乐，很难做到单帧精准踩中低频底鼓；而有了 `YuE2 Studio` 6 轨分轨纯鼓轨（`drums.wav`）后，直接做 35–260Hz 低频底鼓加权光谱通量瞬态检测并严格吸附至 `1/fps` 整数帧，可以把切点帧误差压到 **`0.00` 帧**。
3. **竖排中式题签与署名水印靠外部脚本手拼**：缺乏原生参数化、抗锯齿的竖排中文题签与朱砂红方印叠加能力。
4. **纯净版（归档/二次创作）与署名版（直发平台）需维护两份工程**：重复导出容易造成两版音画或剪辑点不一致。
5. **多平台封面（`3:4` / `4:3` / `16:9`）与发布草稿重复手切**：抖音/小红书、视频号、B站/X 封面比例各异，手工裁切排版低效。

为保证无头 `directcut-cli --mcp` 与 Electron 桌面端 `DirectCut.exe` **100% 像素级单源同构**，本次将全部核心算法直接下沉至 **纯 C++20 原生内核**（复用 `FFmpeg 9.1` 解码、内置 `radix2_fft`、Windows `Direct2D/DirectWrite` 矢量字形引擎与 `export_project` 渲染导出管线），零 Python 运行时依赖、零第三方模型捆绑。

---

## 2. 模块架构与核心数据结构

### 2.1 C++20 低频底鼓瞬态检测与帧锁硬切（`directcut_ai` + `#27 auto_edit`）

- **核心声明**：`native/ai/include/directcut/ai_engine.hpp`
  - `DrumOnsetCut`：`index`, `start_sec`, `end_sec`, `duration_sec`, `start_frame`, `end_frame`, `onset_strength`
  - `DrumOnsetPlan`：`ok`, `drum_mode`, `used_fallback_grid`, `fps`, `audio_duration_sec`, `analyzed_duration_sec`, `intro_skipped_sec`, `estimated_bpm`, `max_frame_snap_error_frames`, `cuts`, `note`
  - `plan_drum_onset_cuts(file_path, max_duration_sec, fps, min_shot_sec, drum_mode)`
- **算法链路（`native/ai/src/beat_and_quality.cpp`）**：
  1. 经 `decode_audio_mono(file_path, 22050, max_dur + 2.0)` 解码单声道 22.05kHz PCM；
  2. 采用 `N = 1024, hop = 256`（`11.6ms` 时间分辨率，优于 `24fps` 单帧 `41.7ms`）Hann 窗 STFT；
  3. 划分低频底鼓带 `35–260 Hz`（`drum_mode=true` 权重 `2.6`，混合 BGM `1.8`）与中高频瞬态带 `260–4000 Hz`（权重 `0.85` / `0.65`），计算对数正光谱通量 `log1p(120 * |X|)`；
  4. **无鼓前奏自动跳过**：定位 RMS 与通量同步跃过阈值的首个有效鼓点（`>= 0.35s` 时记入 `intro_skipped_sec`）；
  5. **自适应局部均值+标准差峰值拾取**（`±0.35s` 滑窗，`mean + k * std`）+ 按强弱贪心去重（强制满足 `min_shot_sec`）；
  6. **严格整数帧锁死**：所有切点经 `llround(t * fps)` 量化为 `[0, total_frames]` 整数帧，`start_sec = start_frame / fps`，确保 `max_frame_snap_error_frames == 0.0`；纯静音/平稳波时优雅降级均匀网格兜底。
- **MCP 接入（`native/mcp/src/mcp_tools_media_ai.cpp`）**：
  - `auto_edit(action="beat_onset_cut")` 支持 `drum_stem_path` / `drum_asset_id` / `audio_asset_id`、`video_asset_ids`、`min_shot_sec`、`max_duration_sec`、`snap_fps`、`bgm_gain_db`、`mute_source_audio`、`plan_only`；
  - `plan_only: true` 仅返回精确切点 JSON 不改时间轴；`plan_only: false` 在单次原子 `mutate` 中完成 `V1` 轮转错峰落片 + `A1` BGM 淡入淡出铺轨 + 可选 `A2` 静音（支持 1 步原子 Undo）。

### 2.2 C++20 工业交付打包引擎（`#148 manage_delivery_pack`）

实现位置：`native/mcp/src/mcp_tools_effects_export.cpp`（复用 `render_text_layer_rgba`、`render_project_frame`、`encode_rgba_to_png`、`save_room_file`、`export_project` 与 `MuUnlockScope` 锁释放机制）。

| Action | 职责与核心实现 | GPU 串行锁策略 |
| :--- | :--- | :--- |
| `status` | 返回能力清单、3 套题签样式、3 种封面比例及当前时间轴/Studio 状态（绝不触发 `studio_mcp_` 懒初始化） | 豁免（纯 CPU） |
| `blind_review` | 零上下文规则审校：支持 `shots[]` / `text` / 已初始化的 Studio 分镜 / 时间轴字幕 4 级数据源，拦截 `AI_RHETORICAL_QUESTION`、`HOLLOW_FILLER_PHRASE`、`META_TEMPLATE_TRANSITION`、`CAPTION_TOO_LONG`（默认 28 字），输出 `PASS` / `REVISE` / `EMPTY` 与逐镜建议 | 豁免（纯 CPU） |
| `generate_vertical_plaque` | 在透明 RGBA8 画布绘制圆角抗锯齿竖匾（`xuan_paper` 宣纸朱砂 / `dark_gold` 玄金 / `minimal_ink` 极简水墨）+ 双层细边框 + 16:9 局部瓦片 DirectWrite 单字居中竖排中文 + 2 字/4 字朱砂红方印 + 可选左下角署名条；支持 `place_on_track: "V2"` 自动建轨注册并铺满全片 | 豁免（纯 CPU） |
| `export_dual_versions` | 同工程落盘 `<base>.room` + `<base>.dcut`（若 `save_projects=true`），克隆时间轴为 `proj_clean`（隐藏 `overlay_track` 如 `V2`）与 `proj_signed`（显示 `overlay_track`），在释放 `mu_` 锁后连续调用 `export_project` 输出 `<base>_clean.mp4` + `<base>_signed.mp4`（默认 `-14.0 LUFS`） | **强制加锁**（`GpuSerialMutex` 串行编码） |
| `generate_covers` | 从当前时间轴 `hero_time_sec` 渲染母帧（空工程优雅回退暖调渐变底）→ 高质量双线性 Cover 裁切至 `3:4 (1080×1440)` / `4:3 (1440×1080)` / `16:9 (1600×900)` → 叠底部暗角蒙层 + 同款右上角竖排题签 + DirectWrite 主副标题 → 写出 3 张 PNG 与四平台 `platform_publish_drafts.json`（抖音 / 小红书 / B站 / X） | 豁免（纯 CPU） |

---

## 3. 桌面端与 SSOT 契约对齐

1. **SSOT 唯一真源**：`schemas/mcp-tools.ssot.json` 升级至 **`148`** 工具（`edit[61] / studio[43] / media[12] / export[8] / system[24]`，Edit-Only `105`），通过 `node scripts/codegen-mcp-schema.mjs --write` 自动同步至 C++ `mcp_generated_catalog.hpp` 与 TS `mcpGeneratedCatalog.ts`。
2. **桌面端 IPC 白名单**：`apps/desktop/src/main/index.ts` 将 `'manage_delivery_pack'` 纳入 `ALLOWED_DESKTOP_MCP_TOOLS`。
3. **单卡 GPU 串行锁精准粒度**：`apps/desktop/src/main/gpuSerialMutex.ts` 将 `'manage_delivery_pack'` 加入 `LOCAL_GPU_HEAVY_TOOLS`，仅对 `action === 'export_dual_versions'` 加锁，其余 4 项纯 CPU 动作即时放行不阻塞后台渲染队列。
4. **冷启动零回退**：`#148 manage_delivery_pack` 归属 `export` 分组，`blind_review` 仅在 `studio_mcp_ != nullptr` 时回退读取 Studio 分镜，绝不主动构造 `StudioMcpEngine`，100% 守住 Edit-Only 冷启动 0 次 Tela 探测红线。

---

## 5. `v2.10.0` MCP 调用热路径增量优化

- **帧读取快照边界**：`native/mcp/src/mcp_engine.cpp` 在持有 `mu_` 时复制当前工程、沙箱播放头并更新沙箱调用计数；`native/mcp/src/mcp_tools_effects_export.cpp` 的 `render_frame_content` 只消费该值快照，渲染、PNG 编码和 Base64 期间由 RAII 释放全局工程锁。其他编辑操作仍可修改各自的真实工程，帧响应保持请求开始时的快照语义。
- **解锁状态按线程隔离**：`active_mu_lock_owner_` 与 `active_mu_lock_` 为线程局部状态，分发守卫恢复进入前的状态。既有长导出、Studio 和 AI 路径继续使用 RAII 主动释放锁，避免不同工作线程互相引用对方的栈上锁对象。
- **素材富信息缓存**：`native/ai/src/media_intelligence.cpp` 对批注、场景标签和转录复用不可变 JSON 文档；按缓存路径、修改时间和大小验证，写入关闭后主动失效对应条目，最多保留 256 个文件条目。`list_media` 只读取已存在转录或导入已有 `.srt`／`.vtt`，不会在枚举时探测或启动 ASR 后端；显式转录仍沿用原 `get_or_create_transcript` 路径。
- **静态负载复用**：`get_workspace_state` 直接读取 SSOT 工具数并复用语言预设和资源数量。`tools/list` 在 `native/mcp/src/mcp_schemas.cpp` 缓存按分组、别名和紧凑模式生成的字符串（最多 64 项，使用共享不可变指针保证淘汰期间访问安全）；原生 HTTP 与 Node-API 通过 `DispatchOptions::prefer_serialized_response` 使用已序列化负载，直接调用 `dispatch_jsonrpc` 的既有默认路径仍返回完整 JSON 树。
- **验收入口**：`pnpm bench:mcp` 使用隔离 Electron 实例测量真实 HTTP 调用。`MCP_TOOLS.frame_snapshot_nonblocking_reads` 使用原生测试观察器和条件变量构造确定的并发关卡：帧快照释放 `mu_` 后暂停渲染，独立 HTTP 只读线程必须能在允许渲染继续之前完成；断言不依赖毫秒比例。实测、内存边界与尾延迟见 [测试 65](../测试/65-DirectCut-MCP调用延迟与吞吐优化验收报告.md)。
