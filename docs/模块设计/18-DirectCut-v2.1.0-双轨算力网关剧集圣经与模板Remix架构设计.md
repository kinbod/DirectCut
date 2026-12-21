# DirectCut v2.1.0 — 双轨算力网关、剧集圣经与模板 Remix 架构设计

> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **版本**：`v2.1.0`  
> **关联 SSOT**：`schemas/mcp-tools.ssot.json`（`137/137`, `sha256=1d39c18e8da2`）

## 1. 模块 A：双轨算力网关（`#136 manage_providers`）

- **源码位置**：
  - `native/studio/include/directstudio/studio_providers.hpp`
  - `native/studio/src/studio_providers.cpp`
  - `apps/desktop/src/renderer/src/components/tela/TelaProvidersSubTab.tsx`
- **配置隔离与安全脱敏**：
  - 默认落盘 `%APPDATA%\DirectCut\engines\providers.json`（支持环境变量 `DIRECTCUT_PROVIDERS_CONFIG_PATH` 覆盖用于自动化测试隔离）。
  - 所有 MCP/UI 响应统一经 `to_masked_json()` 输出 `hasApiKey` 与 `apiKeyMasked`（`"****" + tail4`），绝不回显明文密钥；更新配置时若调用方省略 `apiKey` 或传回 `"****..."` 占位符则自动保留原密钥。
  - `is_safe_http_url()` 强制只允许 `http://` / `https://` 协议；绝不把密钥写入 `.dcut` / `.room` / `.dstudio` 工程文件。
- **支持协议类型（`kind`）**：
  1. `tela_remote`：局域网远程 `tela serve`（生图 `/v1/images/generations`、生视频 `/v1/videos` 轮询下载）。
  2. `openai_compatible`：通用生图、VLM（`/v1/chat/completions` 多图 Base64 Data URI）与 TTS（`/v1/audio/speech`）。
  3. `ollama_local`：本地/局域网 Ollama 多模态拉片（`/api/tags` 探测、`/api/chat` 推理）。
  4. `rest_video_async`：通用异步视频 REST 接口（`POST /v1/videos` + `GET /v1/videos/{id}` 轮询 + 二进制下载）。
- **桥接放行逻辑**：在 `native/mcp/src/mcp_tools_studio_bridge.cpp` 的 `needs_tela` 门禁处新增 `directstudio::can_satisfy_tool_via_remote_provider(name, ds_args)` 校验；本机未安装 `tela.exe` 但已配置远程对应能力网关时，无缝放行至 `StudioMcpEngine` 执行远程推理。

## 2. 模块 B：跨集剧集资产圣经（`#137 manage_series_bible`）

- **源码位置**：
  - `native/studio/include/directstudio/studio_series_bible.hpp`
  - `native/studio/src/studio_series_bible.cpp`
  - `apps/desktop/src/renderer/src/studio/components/SeriesBibleModal.tsx`（挂载于「资产」阶段 `AssetsHubView.tsx` 顶栏，严守画布工具栏 `M14` 36px 单行与单 `--accent` 约束）
- **存储与并发安全**：
  - 原子写入 `<workspaceDir>/series/<bibleId>.dcut-bible.json`（`bibleId` 经 slug 过滤防路径穿越）；每次 `update` 自动递增 `revision`。
- **核心动作（10 个）**：
  - `list` / `get` / `create` / `update` / `delete`
  - `promote_from_project`：从当前工程提取角色、场景、道具资产生成全剧母版与默认服装项。
  - `mount_to_project`：按 `extra_fields["bibleEntityId"]` **幂等原地更新**或新增资产，支持 `wardrobeOverrides` 切换不同集数服装、`applyStyleLock` 追加统一光学风格锁，并自动将受影响的下游分镜标记 `extra_fields["bibleStale"] = true`。
  - `check_sync`：对比工程 `seriesBible.revision` 与各资产 `bibleRevision` 同圣经最新版本差异，返回 `inSync` 与 `outdatedEntities`。
  - `export_bundle` / `import_bundle`：一键导出/导入 `.dcut-bible.json` 与可读文档 `SERIES_BIBLE.md`。

## 3. 模块 C：模板扩容（18→24）、Agent-Remix、静态源订阅与视频抽帧 VLM 拉片

- **6 套新增高频内置模板**（C++ `studio_templates.cpp` 与 TS `studioTypes.ts` 双端同源，全部通过 `lint_h3_prompt` 静态检查）：
  1. `tpl_ecommerce_ugc_15s_9x16` — 9:16 电商爆款 15 秒 UGC 带货广告 (4 镜)
  2. `tpl_game_pv_hybrid_16x9` — 16:9 游戏 PV 实录混剪预告片 (4 镜)
  3. `tpl_suspense_hook_duel_9x16` — 9:16 双人审讯悬疑反转短剧 (4 镜)
  4. `tpl_guofeng_motion_comic_16x9` — 16:9 国风工笔动态漫剧 (4 镜)
  5. `tpl_multilang_knowledge_host_9x16` — 9:16 多语言知识科普主播 (3 镜)
  6. `tpl_luxury_product_hero_16x9` — 16:9 奢品级工业产品主视觉 (3 镜)
- **`manage_templates` 新增动作**：
  - `remix`：接受 `remixPremise`、`characterOverrides` 与 `useProviderVlm`；有可用 VLM/LLM Provider 时智能重写分镜标题/对白/提示词（并过 `lint_h3_prompt` 门禁），否则确定性离线改写并重建字幕与画布 DAG。
  - `sync_feed`：从本地 JSON 或 `http(s)://` 静态模板源批量导入，自动剥离硬编码绝对路径（`strip_local_paths_from_project`）。
- **`adapt_short_drama` 抽帧与 VLM 增强**：
  - 传入 `referenceVideoPath` 时使用 FFmpeg 抽取 `frameCount`（默认 4，范围 2..9）张关键帧并拼接接触表 `contactSheetPath`。
  - `useVlm`（`"auto" | "always" | "off"`）：未禁用且存在可用 VLM Provider 时附带接触表多图推理因果链；否则自动回退确定性离线启发式分析，返回 `analysisEngine` 字段供 UI 徽章展示。
