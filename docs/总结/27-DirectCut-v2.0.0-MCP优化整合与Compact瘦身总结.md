# 27 — DirectCut v2.0.0 MCP 优化整合与 Compact 瘦身总结

> 日期：2026-12-19 ｜ 分支：`merge/directstudio-v2` ｜ 作者：方知微 (Fang Zhiwei) (`@superfang119`)

## 一、背景与范围

继清理本机旧 `directstudio` 全局 MCP 条目后，本轮对 `DirectCut v2.0.0` MCP 子系统执行 **P0 + P1** 优化整合（保留本机全局 `mcp_config.json` 原样，不改动任何外部 MCP 服务）：

1. **中文路径进程拉起根治（P0）**：`native/mcp/src/mcp_transport.cpp` 中 `launch_detached()` 由 `CreateProcessA` 升级为 UTF-8 → UTF-16 `MultiByteToWideChar` + `STARTUPINFOW` + `CreateProcessW`，消除中文路径 CP936 乱码。
2. **`tools/list` 缓存与 `?compact=1` 精简模式（P0）**：
   - `McpEngine::DispatchOptions` 与 `tool_definitions_filtered()` 增加 `compact` 开关（HTTP `?compact=1|true|yes` 与 JSON-RPC `params.compact: true` 均支持）；
   - 增加按规范化缓存键（分组排序去重 + `|a=0/1|c=0/1`）索引的线程安全缓存（上限 64 条）；
   - `compact_tool_def()` 移除 `title` 与 `annotations`、顶层 `description` 保留首句且 UTF-8 安全截断至 ≤140 B、递归移除 `inputSchema` 内属性级 `description`，完整保留 `name`、`type`、`enum`、`default`、`required`、`minimum`/`maximum`、`items`、`properties` 等全部参数契约；
   - `directcut://tools/groups` 补齐 `compact_query`、`edit_compact_query`、`studio_compact_query` 使用示例。
3. **路径复用与热路径精简（P1）**：
   - `native/mcp/src/mcp_tools_studio_bridge.cpp` 中 `resolve_tela_config_file_path()` 复用 `directstudio::default_local_tela_config_path()`（保留 `none`/`disabled`/`off` 禁用判定）；
   - `apps/desktop/src/main/mcpServer.ts` 透传 `?compact=1`，并新增可选 `shouldAugmentToolResult` 门卫；
   - `mcpDesktopBridge.ts` 仅对 5 个需桌面后置增强的工具（`get_telemetry`、`export_status`、`organize_media`、`model_manager`、`set_ui_state`）返回 `true`，在 `mcpServer.ts` 与 `studioBridge.ts` 跳过其余 130 个工具（含大载荷 `get_project`/`view_contact_sheet`/`look_at_media`）的冗余二重 `JSON.parse`。
4. **SSOT 源定义无损去重（P1）**：
   - 清理 `schemas/mcp-tools.ssot.json` 中 38 处纯复述参数名的套话或与 `default` 字段完全重复的默认说明（`263,923 B → 262,094 B`），经 `codegen-mcp-schema.mjs --write` 同步生成 C++/TS 编目（`sha256=4541c141b1e8`）。

## 二、量化前后对比（实测）

### 1. 紧凑 JSON 线格式（`tools/list`, `groups=all`, 135 工具）

| 模式 | 线格式字节数 | 估算 Token (`÷3`) | 变化 |
| :--- | ---: | ---: | ---: |
| 全量 `tools/list` | `157,441 B`（C++ 断言 `157,461 B`） | `~52,480` | 基线 |
| `?compact=1` / `params.compact=true` | **`72,416 B`** | **`~24,139`** | **`-54.0%`**（省 `~28.3K` tok） |

### 2. 各分组字节对比（Python `json.dumps()` 默认分隔格式）

| 分组 | 工具数 | Full | Compact | 缩减率 |
| :--- | ---: | ---: | ---: | ---: |
| `all` | 135 | `166,191 B` | `78,068 B` | `-53.0%` |
| `edit,media,export,system` | 101 | `130,795 B` | `59,780 B` | `-54.3%` |
| `edit` | 61 | `84,087 B` | `37,738 B` | `-55.1%` |
| `studio` | 34 | `35,396 B` | `18,288 B` | `-48.3%` |
| `media` | 12 | `8,690 B` | `4,347 B` | `-50.0%` |
| `export` | 7 | `12,331 B` | `5,335 B` | `-56.7%` |
| `system` | 21 | `25,687 B` | `12,360 B` | `-51.9%` |

## 三、双轨验证结果（如实记录）

| 门禁 | 结果 | 关键实测信息 |
| :--- | :--- | :--- |
| `codegen-mcp-schema --check --strict-cpp` | PASS | `135/135` 同步，`ssot_full_driven=true`，`max_tool_json=5106B` |
| `check-studio-i18n` | PASS | 33 文件，0 硬编码中文，0 功能 emoji |
| `check-testid-conflicts` | PASS | 116 文件，628 静态 id，0 冲突 |
| `@directcut/desktop` `test:unit` / `typecheck` / `build` | PASS | `100/100` 单测通过，typecheck/build 0 报错 |
| `build:native` & `build:addon`（串行） | PASS | `directcut-cli.exe` 与 `directcut_core.node` 编译成功 |
| `pnpm selftest` | PASS | **`330 passed, 0 failed`**（含新增 `MCP_OPT.compact_schema_cache_and_contract`） |
| `pnpm mcp:check` | PASS | `135 tools, 5 groups, 9 resources, 14 aliases` |
| 中文路径 `--launch` 冒烟 | PASS | `CJK_LAUNCH_SMOKE ok=True`，`CreateProcessW` 零乱码拉起 `中文路径冒烟` 探针脚本 |
| `pnpm test:mcp:full` | PASS | **`112 passed, 0 failed`**（55.07s），`called=135/135 missing=none`，`MCP_OPT.http_compact_tools_list` `saved=54.0%` |
| `pnpm test:ui` | 36/37（1 项既有负载抖动） | `UI.11` `exceptions=0, consoleErrors=0`，`M10` 仅剪辑模式 `mcpTools=101` 通过；唯一未过项为 `M13` 双视频播放期瞬时采样 `playDiff=0.5815s`（阈值 `<=0.05s`，而 `stepDiff`/`scrubDiff`/`pauseDiff` 均为 `0.0000s`，与 MCP 改动无关） |

## 四、后续可选事项

- 可在 `C:\Users\admin\.gemini\config\mcp_config.json` 中移除 `directcut` 的 `pythonw.exe launch_directcut.py` 跳板，改为直接调用 `directcut-cli.exe --mcp`（当前按用户指示未改动）。
- 视需要合回 `main`、执行 `pnpm dist:win` 打包并推送至 `origin/main`。
