# DirectCut `v2.1.0` — 全栈双轨门禁与 `137` 工具验收报告

> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **版本**：`DirectCut v2.1.0`（吸纳 OpenDesign TV 三大长处演进版）  
> **归档日期**：`2026-12-20`（补录自 `v2.1.0` 基线验收，后续 `v2.2.0` 全量 10 大门禁验收见 [43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md](43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md)）  
> **关联设计**：[18-DirectCut-v2.1.0-双轨算力网关剧集圣经与模板Remix架构设计.md](../模块设计/18-DirectCut-v2.1.0-双轨算力网关剧集圣经与模板Remix架构设计.md)  
> **关联计划**：[15-DirectCut-v2.1.0-吸纳OpenDesignTV三大长处演进实施计划.md](../计划/15-DirectCut-v2.1.0-吸纳OpenDesignTV三大长处演进实施计划.md)  
> **关联总结**：[32-DirectCut-v2.1.0-吸纳OpenDesignTV三大长处升级总结.md](../总结/32-DirectCut-v2.1.0-吸纳OpenDesignTV三大长处升级总结.md)

---

## 1. 验收范围

本次验收覆盖 `DirectCut v2.1.0` 新增的三大核心模块与基线回归项：

1. **模块 A（双轨算力网关 · `#136 manage_providers`）**：`studio_providers` 支持 4 类协议（`tela_remote` / `openai_image` / `openai_video` / `openai_vlm`）、掩码脱敏隔离（绝不将明文 API Key 回传渲染层或写入 `.dcut` 工程文件）、按 `providerId` 路由与 `needs_tela` 放行。
2. **模块 B（跨集剧集资产圣经 · `#137 manage_series_bible`）**：`studio_series_bible` 原子读写、多衣橱变体幂等挂载、`revision` 漂移检测与 `SERIES_BIBLE.md` 导出。
3. **模块 C（24 套内置模板 · `Agent-Remix` · 静态源订阅 · 视频接触表 VLM 拉片）**：内置模板扩容至 `24` 套，`manage_templates` 支持 `remix` / `sync_feed`，`adapt_short_drama` 支持 FFmpeg 关键帧接触表抽帧拉片。
4. **基线 UI 稳定性**：`v2.1.0` 验收时发现小视口（`1373×773`）下创作画布悬浮参数坞 `NodeParamDock` 偶发超出视口下边界（CDP `M15` `inVp=false`）；该问题随后在 `v2.2.0` 中通过在 `NodeParamDock.tsx` 新增 `dockRef` + `useLayoutEffect` 真实 DOM 边界钳制彻底根治。

---

## 2. `v2.1.0` 基线门禁摘要

| 门禁项 | 基线结果 | 说明 |
| :--- | :--- | :--- |
| **SSOT Schema 同步** | **`137/137`**（`edit[61]/studio[36]/media[12]/export[7]/system[21]`） | 新增 `#136 manage_providers`、`#137 manage_series_bible`，`?compact=1` 瘦身 `54.0%` |
| **C++20 `directcut-cli --selftest`** | **`335/335` PASS** | 新增 `V210_OPENTV_PLUS.providers_masked_and_series_bible_sync` 全绿 |
| **C++20 `directstudio-cli --selftest`** | **`55/55` PASS** | 新增 `v210.templates_24_remix_and_feed_sync`、`v210.providers_masked_crud`、`v210.series_bible_wardrobe_revision_and_export` |
| **前端单元测试 `test:unit`** | **`101/101` PASS** | 覆盖 `#136/#137`、24 模板 Remix/订阅与项目契约 |
| **Stdio 协议探活 `mcp:check`** | **PASS** | `137 tools, 5 groups, 9 resources, 14 aliases` |
| **仅剪辑模式隔离** | **`101` 工具 / 0 Tela 探测** | 保持 `DIRECTCUT_EDIT_ONLY=1` 冷启动零 AI 探测开销 |
| **发版预检 `release:dry-run`** | **PASS（`v2.1.0`）** | 零捆绑 Tela 二进制与大模型权重，`forbidden=0` |

---

## 3. 遗留问题与闭环追踪

| 编号 | 现象 | 归口处理 |
| :--- | :--- | :--- |
| `V210-UI-01` | CDP `M15` 在小视口 `1373×773` 下 `NodeParamDock` 仅靠固定估算高度 `estH=196` 计算位置导致 `inVp=false` | 已在 `v2.2.0` 中修复（`NodeParamDock.tsx` 增加 `dockRef` + `useLayoutEffect` 实测宽高视口硬钳制，由 [43 号报告](43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md) 终验 `inVp=true`） |
