# 21 · DirectCut v2.4.0：2D 走位场记覆盖、夜间挂机选片、色彩匹配与 Website Sizzle 宣传片架构设计

> **版本**：`DirectCut v2.4.0`  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)  
> **状态**：实施中（Wave 2 全栈集成）

---

## 1. 背景与目标

在 `v2.3.0`（140 工具 / 时间轴原地生成 + 6 维 Take 排分器 + Spend Desk 预算熔断）收口后，`v2.4.0` 聚焦四大片场实用与破圈收官能力：

1. **8m × 8m 2D 俯视走位与 12 套经典场记机位覆盖**（扩充 `#127 manage_stage3d`）
   - 在纯软件 3D 导演台旁提供轻量的 `8m × 8m` 俯视 SVG 场记圆盘，支持演员朝向/终点矢量拖拽、摄像机 FOV 视锥调节、180° 轴线检测与正向银幕方位提示词编译。
   - 内置 12 套经典电影机位覆盖方案（`plan_id` 一键扇出 3–4 个完整 `StudioShot` 及无悬空 `flow`/`ref` 连线）。
2. **Overnight Batch Hunt 夜间挂机抽卡与次日选片晨报**（扩充 `#117 batch_render_shots`）
   - 规划变体队列（`variantsPerShot ∈ [2, 12]`，支持 `seed_sweep` / `balanced` / `lighting_micro` / `camera_micro` 四种策略），Electron 主进程通过 `OvernightHuntManager` 引用计数托管 `powerSaveBlocker` 防休眠锁并在完成/失败/取消/`dispose()` 的 `finally` 中幂等释放。
   - 次日自动生成 6 维排分晨报（Top-1 / Top-3 + `CleanStretch` + 双语摘要）并支持一键采纳胜出变体至 `active_take_id` 与自适应权重。
3. **跨模型色彩匹配、BGM 小节线无缝对齐与工业级交换格式导出**（扩充 `#19 set_grade`、`#27 auto_edit`、`#29 export`）
   - `set_grade` 支持 `action="auto_match_timeline"`（对目标片段中点 `160×90` RGBA 采样，按参考片段或中位数温和收敛并钳位曝光/对比度/饱和度/色温/色调）与 `action="toggle_as_shot"`（基于 `Clip::extra_fields` 的 `asShotGrade`/`matchedGrade`/`colorMatched`/`colorMatchMode` 零损往返切换）。
   - `auto_edit` 支持 `action="fit_bgm_bars"`，自动检测 BPM（回退 `120.0`）并按小节线对齐无缝循环切分与首尾淡入淡出。
   - `export` 新增 `fcp7_xml`（`<xmeml version="4">`）、`edl`（CMX3600 含 DROP/NON-DROP 与叠化帧数）及 `interchange_zip`（相对路径三格式工程包 + 可选 `copy_media` 去重拷贝）。
4. **Website Sizzle 官网/产品一键宣传片与算力预设编目**（新增 `#141 build_website_sizzle`、扩充 `#136 manage_providers`）
   - 支持 URL（主进程 `websiteSizzleFetcher` 执行严格 SSRF 校验：协议/凭据/全段私有与映射 IP/DNS Rebinding 固定 lookup/3 跳重定向逐跳重检/流式 512 KiB 上限）或离线 `html`/`html_path`/结构化卖点输入。
   - 输出 5 幕（`01 Hook Headline` .. `05 Brand CTA End Card`）分镜与时间轴蓝图，并在 `assemble_cut` / `one_click` 时直接向活动时间轴（含 `?draft=` 沙箱）铺设 V1 底板/截图（带 Ken Burns 与转场）、V2 品牌色装饰条、V3 动态字卡与可选小节对齐 BGM。
   - `manage_providers` 新增 `action="list_presets"`，返回 5 套零闭源捆绑的远程/云端算力快速预设（`zeroBundledWeights: true`）。

---

## 2. 模块分层与数据流

```text
Electron Renderer (React 19 + 4 语 i18n + Studio 双语对称词条)
  ├─ Director3DStageView ──> Stage2DBlockingPanel (8m×8m SVG + 12 套机位覆盖)
  ├─ HomeStudioView      ──> WebsiteSizzleModal   (URL/离线文案 → 5 幕预览 → 一键铺轨)
  ├─ StoryboardDock      ──> OvernightHuntModal   (滑杆 2..12 + 防休眠徽章 + 晨报采纳)
  ├─ ExportModal         ──> FCP 7 XML / CMX3600 EDL / Interchange ZIP
  └─ InspectorEffects    ──> Auto Match / Matched vs As shot 零损切换
        │
        ▼ (IPC / Streamable HTTP :47920/mcp · 141 工具)
Electron Main (mcpDesktopBridge.ts)
  ├─ batch_render_shots (start_overnight/status/cancel) ──> OvernightHuntManager (powerSaveBlocker + 原子 JSON)
  └─ build_website_sizzle (url & !html)                 ──> websiteSizzleFetcher (SSRF 严格拦截 + HTML 提取)
        │
        ▼
C++20 核心与制片引擎 (directcut_core_lib + directstudio_core_lib + directcut_mcp)
  ├─ native/core/interchange_exporter.{hpp,cpp}      (FCP7 XML / CMX3600 EDL / ZIP / 色彩采样匹配 / BGM 小节规划)
  ├─ native/studio/blocking_and_sizzle.{hpp,cpp}     (2D 走位编译 / 12 套覆盖 / 夜间规划晨报 / Sizzle 蓝图 / 5 预设)
  ├─ native/mcp/mcp_tools_effects_export.cpp         (#19 set_grade 扩展 / #29 export 扩展)
  ├─ native/mcp/mcp_tools_media_ai.cpp               (#27 auto_edit fit_bgm_bars)
  ├─ native/mcp/mcp_tools_studio_bridge.cpp          (#117 needs_tela 精细门禁 / #141 build_website_sizzle 上轨)
  └─ native/studio_mcp/studio_mcp_*.cpp              (#117 / #127 / #136 新 action 分发)
```

---

## 3. SSOT 工具清单变更（`2.3.0` → `2.4.0`）

- 总工具数：`140` → **`141`**（`editPack=103`：`edit=61`, `media=12`, `export=7`, `system=23`；`studio=38`；含 14 个兼容别名共 **`155`**）。
- 扩展既有工具：
  - `#19 set_grade`：`action` (`set|auto_match_timeline|toggle_as_shot`), `reference_clip_id`, `strength`, `mode` (`matched|as_shot|toggle`)
  - `#27 auto_edit`：`action` 增 `fit_bgm_bars`，增 `audio_clip_id`, `target_duration`, `bpm`, `beats_per_bar`, `crossfade_sec`, `outro_fade_sec`
  - `#29 export`：`format` 增 `fcp7_xml`, `edl`, `interchange_zip`，增 `copy_media`
  - `#117 batch_render_shots`：`action` (`run|plan_overnight|start_overnight|overnight_status|cancel_overnight|dailies_report|apply_dailies_winners`), `variantsPerShot`, `variationStrategy`, `preventSleep`, `batchId`
  - `#127 manage_stage3d`：`action` 增 `compile_blocking_2d`, `list_coverage_plans`, `apply_coverage_plan`, `sync_blocking_2d`，增 `blocking2d`, `planId`, `actorA`, `actorB`, `actorC`, `sceneContext`, `aspectRatio`
  - `#136 manage_providers`：`action` 增 `list_presets`
- 新增工具：
  - `#141 build_website_sizzle`（`group: "studio"`）：`action` (`analyze_and_plan|assemble_cut|one_click`), `url`, `html`, `html_path`, `product_name`, `tagline`, `highlights`, `brand_color`, `screenshot_paths`, `bgm_path`, `bgm_asset_id`, `aspect_ratio`, `duration_sec`, `populate_studio`, `allow_loopback`

---

## 4. 安全、合规与兼容约束

1. **零捆绑与零本机路径**：严禁包含外部渲染器二进制或任何权重文件；测试与源码零硬编码盘符绝对路径；对外严禁露出非本地商业云服务禁用词。
2. **SSRF 纵深防御**：`build_website_sizzle` 仅在显式同时满足 `allow_loopback=true` 与 `DIRECTCUT_ALLOW_LOOPBACK_SIZZLE=1` 时放行本机回环测试地址；默认严格拦截 `localhost`、私有网段、链路本地、组播保留与 IPv4 映射 IPv6 地址。
3. **`.room` 稀疏持久化**：`Clip::extra_fields` 仅在非空时写出 `asShotGrade`/`matchedGrade`/`colorMatched`/`colorMatchMode`，保持旧版工程文件 100% 向前兼容与零冗余膨胀。
4. **防休眠锁幂等安全**：`OvernightHuntManager` 对 `powerSaveBlocker` 采用引用计数管理，确保异常、取消或进程退出路径均幂等释放系统锁。
