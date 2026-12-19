# DirectCut v2.0.0 Tela 全量模型接入与全栈性能优化总结

> 作者：方知微 (Fang Zhiwei) (`@superfang119`) | 许可：`GPL-3.0-or-later OR Commercial`

## 1. 目标与范围
本次升级在严格保留既有工作区“剪辑播放 60Hz 卡顿修复”成果的前提下，通过多 Agent Swarm 并行完成两项核心任务：
1. **全量接入上游 Tela `v0.5.25` 生态支持**：覆盖图片模型、原生局部重绘、16MP 巨幅分辨率、6 个新视频引擎/蒸馏变体、长视频滑窗拼接、步缓存/频谱加速、`TaoMate-RefVSR` 2× 潜空间超分及前瞻模型家族自动路由。
2. **全栈卡顿隐患排查与性能优化**：彻底打通并解除 C++ 双重全局阻塞锁、`tela.json` 重复磁盘解析、Electron 主进程同步 I/O、`studio-media://` 图片无缓存、无限画布高频重渲染及工作区轮询堆积问题。

## 2. Tela 全量支持矩阵
| 维度 | 新增/升级能力 | 关键文件 |
| :--- | :--- | :--- |
| **引擎目录** | 升级推荐版本至 **`0.5.25`**（`cu128` / `cu134` 官方资产），保留 `0.5.24`/`0.5.23`/`0.5.22`；新增 8 个模型包（`h3_ostris_image_vae`、`anyflow2_h3_loras`、`pika_h3_flex_loras`、`lightx2v_h3_turbo`、`codec_opsd_ref2va`、`taomate_refvsr`、`viggle_remake_int4`、`h3_plato_light_te`）与 7 项能力映射 | `resources/engines/tela-catalog.json`、`apps/desktop/src/shared/telaEngineTypes.ts`、`apps/desktop/src/main/telaEngineManager.ts` |
| **图片与编辑** | 解锁 **Ideogram 4.6 dev** 原生局部重绘（`--canvas` + `--mask:feather=8` + `--denoise` + `--snapback on` + `--diff-diffusion` + `--facefix`）；修复 **MiniMax-H3-Image** 连字符 `int4`/`nvfp4` 权重探测并优先选用 **Ostris 2D Image VAE**；新增 **`4k`** 与 **`16mp`** 32px 对齐画质档位 | `native/studio/src/prompt_compiler.cpp`、`apps/desktop/src/renderer/src/studio/components/ImageStudioView.tsx` |
| **视频引擎（+6）** | 新增 **`anyflow2_ref2va`**、**`anyflow2_t2va`**、**`pika_h3_flex`**（6 步 LCM）、**`lightx2v_turbo`**、**`singularity_v1_3`**、**`codec_opsd_ref2va`**（`--ref-tokens codec`）；修正 `pi-H3 1.5` 默认 `--sampler piflow`；补齐 **H3** 多精度自动探测及 **Viggle Remake** `auto`/`int8`/`int4`/`w4a8` 自动量化匹配；支持小尺寸 `Qwen3-VL + --plato-key` | `native/studio/include/directstudio/studio_types.hpp`、`native/studio/src/prompt_compiler.cpp`、`apps/desktop/src/renderer/src/studio/components/inspector/EngineTab.tsx`、`VisualTab.tsx` |
| **长视频与加速** | `align_h3_frames` 上限提升至 **`1433`** 帧（约 59.7s @ 24fps），超 362 帧或显式开启时自动注入 `--window-frames 141 --window-blend <average\|pin\|warmup:4:5>`；新增 `--step-cache <liteca\|tea>`、`--spectral speed`、`--ref-tokens codec`、`--facefix` | `schemas/mcp-tools.ssot.json`、`native/studio/src/prompt_compiler.cpp`、`EngineTab.tsx` |
| **超分（+1）** | 新增 **`taomate_refvsr`**（2 步 H3 潜空间 2× 2K 超分），并在两段式超分中补齐 `relayvsr_x4`、`taomate_refvsr` 与 `h3_latent_upscaler` | `native/studio_mcp/src/studio_mcp_render_qa.cpp`、`UpscaleDrawer.tsx`、`UpscaleStudioView.tsx` |
| **前瞻家族预兼容** | `custom` 路由与 checkpoint 扫描自动识别 `qwen_image`、`krea2`、`magi2`、`vidu_s3`、`kandinsky_sr` 前缀，不硬塞 H3 专属标志 | `native/studio/src/prompt_compiler.cpp`、`native/studio/src/tela_runtime.cpp` |

## 3. 全栈性能与稳定性根治清单
1. **修复桌面端状态吞字段 Bug**（含未配置 Tela 兜底）：`mcpDesktopBridge.ts` 不再短路吞掉 `get_hardware_and_tela_status` / `manage_engine(status)`，改为合并 C++ `StudioMcpEngine` 返回的 `gpu`、`imageModels`、`upscalerModels`、`videoCapabilities`、`discoveredCheckpoints`、`discoveredLoras`、`workers` 与桌面 `TelaEngineManager` 状态；同时修复 `native/mcp/src/mcp_tools_studio_bridge.cpp` 中 `is_cfg` 门控导致未安装 `tela.exe` 时无法获取模型清单（含 `taomate_refvsr` 与 7 项新 `videoCapabilities` 标志）的问题。
2. **解耦 C++ MCP 双重全局阻塞锁**：
   - `McpEngine` 新增独立 `studio_init_mu_` 与异常安全 RAII `ScopedMcpUnlock`，对不触碰 `EditorModel` 的纯 Studio 耗时工具释放 `McpEngine::mu_`；
   - `native/addon/src/addon.cpp` 新增 `is_lockfree_studio_or_readonly_tool`，使只读及纯 Studio 工具绕过 `st.mcp_dispatch_mu` 与多余时间线快照，避免后台生图/超分/`tela doctor` 时界面轮询卡死转圈。
3. **消除高频磁盘/子进程同步读取**：
   - `load_local_tela_config()` 按 `(path, file_size, mtime_ticks)` 内存缓存，避免单次状态查询数十次重复解析 `tela.json`；
   - `telaEngineManager.ts` 为 `getStatusSnapshot()` 增加 `2500ms` TTL 缓存并支持变更立即失效，同时按 `(exePath, mtimeMs)` 缓存 `defaultProbeTelaVersion`；
   - `apps/desktop/src/main/index.ts` 将 `media:probe`、`ai:search-media`、`media:check-exists`、`fs:file-exists`、`fs:stat-files`、`media:scan-paths`、`studio:save-temp-mask`、`studio:save-data-url-image`、`sound-library:list/preview` 全部异步化。
4. **前端画布、工作区轮询与预览减负**：
   - `studio-media://` 图片协议返回 `ETag` 与 `304 Not Modified`，画布重绘零磁盘重读且覆盖更新实时刷新；
   - `CanvasStudioView.tsx` 空白画布平移直写 `style.transform` 零 React 重渲染，节点抽离 `React.memo(CanvasNodeCard)`，节点拖拽与滚轮缩放经 `requestAnimationFrame` 合并；
   - `useStudioWorkspace.ts` 为 550ms 轮询加 `pollInFlightRef` 防重入锁，仅在任务完成或队列清空时全量拉取 `get_studio_state`；`set_ui_state`/`set_studio_ui` 跳过冗余全量双拉，`update_shot` 增量合并本地状态；
   - `App.tsx` 跳过播放中及相同 `(project, playhead, seq)` 下的重复 `paintPreviewAt`。

## 4. 全套双轨门禁验证结果
- `node scripts/codegen-mcp-schema.mjs --check --strict-cpp`：**PASS**（`135/135`, `ssot_full_driven=true`, `sha256=b1735d982aea`）
- `node scripts/check-studio-i18n.mjs`：**PASS**（33 文件，`0` 硬编码中文、`0` 功能 emoji）
- `node scripts/check-testid-conflicts.mjs`：**PASS**（131 文件，636 唯一 `data-testid`，`0` 冲突）
- `pnpm mcp:check`：**PASS**（`135 tools, 5 groups, 9 resources, 14 aliases`）
- `pnpm selftest`：**PASS**（`334/334`, `SELFTEST OK`）
- `pnpm studio:selftest`：**PASS**（`50/50`，含 `engines.tela_v0524_full_coverage` 与 `pi_h3_1_5_4step --sampler piflow`）
- `pnpm test:unit`：**PASS**（`101/101`，含新增 Tela `0.5.25` 能力与快照 TTL 缓存失效单测）
- `pnpm typecheck` & `pnpm build`：**PASS**（`0` 错误，`built in 1.62s`）
- `pnpm test:mcp`：**PASS**（`110/110`, `called=135/135 missing=none`, 含 `MERGE_P2.tela_v0525_status_and_new_enums`）
- `pnpm test:ui`：**PASS**（`37/37`, `exceptions=0, consoleErrors=0`, `UI E2E SELFTEST OK`）
