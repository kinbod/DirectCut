# DirectCut v2.1.0 — 吸纳 OpenDesign TV 三大长处演进实施计划

> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **版本**：`v2.1.0`  
> **状态**：已实施并验收  
> **范围**：模块 A（双轨算力网关） + 模块 B（跨集剧集资产圣经） + 模块 C（24 套模板 / Agent-Remix / 静态源订阅 / 视频抽帧 VLM 拉片）

## 1. 背景与目标

在完成 `v2.0.0` 单应用深度合并与创作画布升级后，进一步对比 OpenDesign TV（`nexu-io/opentv`），确定将以下三大高杠杆能力以**本地优先、零商业云强绑定、100% SSOT MCP 可控**的方式并入 `DirectCut v2.1.0`：

1. **模块 A（`#136 manage_providers`）**：双轨算力网关，统一兼容局域网远程 `tela_remote`、`openai_compatible`（生图/VLM/TTS）、`ollama_local` 与 `rest_video_async`；API Key 仅脱敏保存在本机 `%APPDATA%\DirectCut\engines\providers.json`（支持 `DIRECTCUT_PROVIDERS_CONFIG_PATH` 隔离覆盖），绝不写入 `.dcut` / `.room` / `.dstudio`。
2. **模块 B（`#137 manage_series_bible`）**：跨集「剧集资产圣经（Series Bible）」，在 `<workspaceDir>/series/<bibleId>.dcut-bible.json` 管理跨多集共享的角色母卡、多套服装衣橱（`wardrobes[]`）、固定配音声纹（`voiceProfile`）、场景/道具锚点及全剧光学风格锁（`visualStyleLock`），支持幂等挂载、换装覆盖、`revision` 过期检测与导出 `SERIES_BIBLE.md` + JSON 包。
3. **模块 C（模板集市与拉片增强）**：C++/TS 双端内置模板由 `18` 套扩至 **`24` 套**；扩展 `#127 manage_templates` 新增 `remix` 与 `sync_feed`；扩展 `#129 adapt_short_drama` 在传入本地参考视频时自动通过 FFmpeg 抽取关键帧拼成接触表（`contactSheetPath`），并按需调用 VLM Provider 智能反推因果链（离线确定性自动回退）。

## 2. MCP 工具面与兼容性预算

- 唯一真源 `schemas/mcp-tools.ssot.json` 升版至 **`2.1.0`**，总工具数 **`137`**（5 大分组：`edit[61] / studio[36] / media[12] / export[7] / system[21]`，14 个 `v2.x` 兼容别名与 9 个 Resources 保持不变）。
- 仅剪辑模式（`DIRECTCUT_EDIT_ONLY=1`）默认工具数仍严格维持 **`101`**，零冷启动 Tela/Provider 探测。
- 单工具 JSON 定义字节上限 `< 8,000 B`（实测最大 `5,114 B [set_ui_state]`）。

## 3. 分阶段实施清单

| 阶段 | 任务 | 状态 |
| :--- | :--- | :--- |
| 1 | SSOT 扩展（`135 → 137`）与全仓升版至 `2.1.0` | 已完成 |
| 2 | C++20 核心层（`studio_providers`、`studio_series_bible`、`studio_templates`、`studio_features`）与 MCP 桥接 | 已完成 |
| 3 | 桌面端 React 19 UI（`TelaProvidersSubTab`、`SeriesBibleModal`、24 模板/Remix/订阅源/接触表）与中英 i18n | 已完成 |
| 4 | 双轨单测与 E2E 回归断言（`directcut-cli`、`directstudio-cli`、`mcp-e2e`、`ui-e2e`） | 已完成 |
| 5 | `v2.1.0` 分类文档归档、四语 `INDEX.md` / `README` / `AI_AGENT_GUIDE` / `AGENTS.md` / `SKILL.md` 同步 | 已完成 |
| 6 | 全量编译、双轨门禁实测验证与死链/隐私/脱敏审计 | 已完成 |

## 4. 合规与防呆红线

- 源码、文档、界面文案严禁出现任何非本地商业云服务品牌名，统一使用厂商中立协议描述。
- 安装包与源码仓库严禁捆绑 Tela 二进制或任何大模型权重。
- 不强杀用户已打开的 DirectCut 桌面窗口；不自动 `git commit` 或 `git push`。
