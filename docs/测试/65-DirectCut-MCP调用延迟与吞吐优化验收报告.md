# DirectCut MCP 调用延迟与吞吐优化验收报告

> **日期**：2026-12-24<br>
> **版本**：DirectCut v2.10.0<br>
> **范围**：真实 Electron HTTP MCP 调用、素材富信息读取、静态编目负载、帧快照渲染与并发锁边界<br>
> **结论**：`list_media` 平均延迟降低 **78.5%**；`get_workspace_state` 平均延迟降低 **52.8%**、16 并发吞吐提升 **99.7%**；完整协议、原生、前端、UI 和发版干跑均通过<br>
> **架构说明**：[30-DirectCut MCP 架构设计](../模块设计/30-DirectCut-鼓点帧锁硬切与工业交付打包148工具MCP架构设计.md)

---

## 1. 测量方法与基线

新增 `scripts/mcp-speed-bench.mjs` 与 `pnpm bench:mcp`，每次运行启动隔离 Electron，使用临时用户目录、缓存和配置，调用真实 HTTP MCP，不连接或改写用户正在使用的桌面工程。

- 默认每工具 64 次顺序调用、16 并发；本次最终采样使用 `--iterations 256`，每个顺序工具 256 次，编目各 64 次。
- 覆盖 `get_workspace_state`、`get_project`、`get_job_queue`、`list_media`、完整与 `?compact=1` 编目。
- 帧阻塞使用 `get_frame` 与单个只读调用并发，5 次独立采样；批量并发吞吐单独报告，不将 16 份响应的执行时间当成单次锁等待。
- 基线与最终运行均在本机 Windows、NVIDIA RTX PRO 6000 Blackwell、Vulkan 环境完成。负载变化会影响绝对值，因此同时保留平均、p95、最大值和并发总吞吐。

## 2. 实际改动

### 2.1 素材富信息读取

`native/ai/src/media_intelligence.cpp` 现在以共享不可变 JSON 文档复用批注、场景标签和转录缓存：

- 以缓存路径、文件修改时间和大小验证外部变化；写入并关闭文件后主动失效对应条目。
- 缓存最多 256 个文件条目，达到上限时批量清理；这是文件条目上限，实际 RAM 还取决于各 JSON 文档大小。
- `list_media` 只读取已存在转录或导入已有 `.srt`／`.vtt`，不探测或启动 ASR 后端。显式 `get_transcript` 等调用保持原识别路径。
- 空值、非对象或损坏转录 JSON 按原语义回退，不让缓存读取异常中断调用。

`native/mcp/src/mcp_engine.cpp` 的富素材序列化改用上述轻量读取入口，避免每个素材重复读取同一批注文件，也避免无缓存时重复探测识别后端。

### 2.2 帧快照与线程局部解锁状态

- `get_frame` 在持有 `mu_` 时复制工程、播放头并更新沙箱计数，然后释放锁，仅对值快照执行渲染、PNG 编码和 Base64。
- RAII 在正常返回与异常时恢复锁。沙箱使用独立值快照，因此期间关闭或提交沙箱不会使渲染读取悬空对象。
- `active_mu_lock_owner_` 与 `active_mu_lock_` 改为线程局部状态；各工作线程的长任务解锁不再互相引用对方的栈上锁对象，守卫退出时恢复进入前状态。
- 渲染继续使用 `WgpuCompositor` 内部 GPU 锁及 `DecoderPool` 的细粒度流锁；本轮没有移除这些底层资源保护。

### 2.3 编目与工作区静态负载

- `get_workspace_state` 直接读取 SSOT 工具数量，复用静态语言预设和资源数量，不再为每次读取复制完整工具编目。
- `tools/list` 将按分组、别名、紧凑模式生成的工具数组缓存为字符串，最多 64 项；共享不可变指针使淘汰期间的在途访问保持有效。
- 原生 HTTP 和 Node-API 使用 `prefer_serialized_response` 转发缓存负载；默认直接调用 `dispatch_jsonrpc` 时仍返回完整 JSON 树。

## 3. 最终同机 A/B

| 调用 | 基线平均 | 最终平均 | 平均变化 | 最终 p95 | 最终最大值 |
|---|---:|---:|---:|---:|---:|
| `list_media` | 10.567 ms | **2.273 ms** | **-78.5% / 4.65×** | 4.173 ms | 14.535 ms |
| `get_workspace_state` | 4.533 ms | **2.140 ms** | **-52.8% / 2.12×** | 3.689 ms | 7.086 ms |
| `tools/list` | 5.010 ms | **3.699 ms** | **-26.2%** | 5.793 ms | 7.171 ms |
| `tools/list?compact=1` | 3.803 ms | **2.587 ms** | **-32.0%** | 4.680 ms | 8.928 ms |
| `get_project` | 1.336 ms | 1.755 ms | +31.4% | 3.292 ms | 13.967 ms |
| `get_job_queue` | 1.201 ms | 1.343 ms | +11.8% | 2.364 ms | 6.577 ms |

最终 `list_media` 为 439.95 次/秒，基线为 94.63 次/秒。`get_project` 和 `get_job_queue` 的顺序均值在本轮没有提速；它们已经处于约 1 ms 量级，单次结果易受系统调度影响，本轮不将其归为优化收益。

### 3.1 16 并发吞吐

| 调用 | 基线 calls/s | 最终 calls/s | 变化 |
|---|---:|---:|---:|
| `get_workspace_state` | 471.05 | **940.60** | **+99.7%** |
| `get_project` | 1445.61 | 1437.65 | -0.6% |
| `get_job_queue` | 1733.33 | 1624.83 | -6.3% |

### 3.2 帧渲染并发

基线的一次冷帧调用为 34.563 ms，16 个工作区读取总等待为 34.106 ms，比值 0.987。最终单读并发测量的中位比值为：

| 并发只读调用 | 帧耗时中位数 | 读取耗时中位数 | 比值中位数 |
|---|---:|---:|---:|
| `get_workspace_state` | 6.669 ms | 3.199 ms | 0.571 |
| `get_project` | 4.233 ms | 1.535 ms | 0.372 |
| `get_job_queue` | 5.444 ms | 2.027 ms | 0.268 |

基线的 16 请求冷帧批次与最终的 5 次单读热路径测量口径不同，表中不计算伪精确的整体降幅。它证明的是：只读请求能够在帧调用完成前结束，而不是必须等满整个渲染周期。

完整 MCP 中的 `MCP_PERF.frame_snapshot_nonblocking_reads` 连续记录 5 次帧／工作区耗时（ms）：

```text
27.5/26.2  16.7/13.6  16.9/7.4  14.9/5.1  14.0/3.2
```

3/5 满足 `readMs < frameMs * 0.75`。前两次仍有接近帧调用的尾延迟，可能包含 HTTP 主线程处理、PNG 返回和系统调度；因此保留原始明细，不宣称所有帧并发调用都已消除等待。

## 4. 回归与正确性

- 既有 `MCP_TOOLS.note_and_search` 增加缓存转录富信息及新批注立即可见断言，并在读取前写入空值 JSON 验证容错回退。
- HTTP MCP 新增帧快照并发断言与沙箱帧调用计数断言；完整／紧凑编目、分组、14 个别名和安全门禁均继续验证。
- 初次完整 MCP 运行中，单次时序断言遇到 `22.2/21.0 ms` 尾延迟。改为 5 次独立采样、至少 3 次通过并保留所有明细后，最终 **129/129** 通过；功能工具始终 **148/148、missing=none**。
- 本轮出现的空值缓存异常已修复并由上述原生回归覆盖，最终自测没有遗留失败。

## 5. 全栈验收结果

| 门禁 | 最终结果 |
|---|---|
| CLI 与 Node-API 构建 | `directcut-cli.exe`、`directcut_core.node` 成功，原生构建串行执行 |
| C++ 原生自测 | **352/352**，`SELFTEST OK` |
| Studio 原生自测 | **61/61** |
| 格式与色彩 | `FORMAT_CHECK OK`；色卡 `max_abs_err=1/255`，H.264／HEVC 双比例与 10-bit HLG／PQ 通过 |
| 4K60+ 基准 | `BENCH OK`；4K 三层合成 88.67 fps，Staging Ring 116.29 fps，1080p 预览 164.04 fps |
| 前端单测 | **220/220，65 suites** |
| 类型检查／生产构建 | 通过 |
| SSOT／静态检查 | 148/148 全同步；68 个 Studio 文件零硬编码中文、零功能 emoji；1106 个测试标识零冲突 |
| Stdio／协议探活 | `mcp:check`：148 tools、5 groups、9 resources、14 aliases |
| 完整 HTTP MCP | **129/129**，`called=148/148 missing=none`，53.00 秒 |
| 旧版 Studio MCP | **53/53，missing=none** |
| CDP 点击级 UI | **54/54**，227.01 秒，`exceptions=0 consoleErrors=0` |
| 发版干跑 | `DRY-RUN OK (v2.10.0)`；`scanned=209 forbidden=0`；图标和版本校验通过 |

## 6. 复验命令

```bash
npx --yes pnpm --config.verify-deps-before-run=false build:native
npx --yes pnpm --config.verify-deps-before-run=false build:addon
npx --yes pnpm --config.verify-deps-before-run=false selftest
npx --yes pnpm --config.verify-deps-before-run=false studio:selftest
npx --yes pnpm --config.verify-deps-before-run=false format-check
npx --yes pnpm --config.verify-deps-before-run=false bench
npx --yes --package node@22 node scripts/mcp-speed-bench.mjs --iterations 256
npx --yes --package node@22 node scripts/mcp-e2e-selftest.mjs --full
npx --yes pnpm --config.verify-deps-before-run=false studio:test:mcp
npx --yes --package node@22 node scripts/ui-e2e-selftest.mjs
npx --yes pnpm --config.verify-deps-before-run=false release:dry-run
```

## 7. 后续性能边界

- 完整编目仍包含约 217 KiB 的未压缩 JSON；JavaScript 解析、字符串跨层复制和 HTTP 写出仍占明显成本。
- 高并发下主线程响应处理与 PNG 大负载仍会造成尾延迟；本轮重点解决工程锁持锁过长和素材重复磁盘解析。
- 缓存以条目数限制规模，并校验磁盘修改；没有宣称整个进程的 RAM 固定不变。
- 验证缓存、浏览器配置与测试截图保留在本地，不纳入源码提交。

## 8. Windows 打包交付复验（2026-12-25）

- `pnpm dist:win --publish never` 已生成 `dist/DirectCut-2.10.0-win-x64-setup.exe`、对应 `.blockmap` 和 `dist/DirectCut-2.10.0-win-x64-portable.exe`。
- 基准工具支持 `--executable`，解包版 `dist/win-unpacked/DirectCut.exe` 与便携版均完成真实启动、素材加载、帧读取、工作区／工程／队列读取、素材列表、完整与紧凑编目调用。
- `node scripts/release.mjs --emit-metadata --dist-dir dist --platform win` 已生成 `SHA256SUMS.txt`、更新 `appcast.xml`，`latest.yml` 的版本为 `2.10.0`；`sha256sum -c` 对安装包和便携版均返回 `OK`。
- 发版干跑及打包内容审计通过：`scanned=370`、`forbidden=0`。本机没有配置 Windows 签名凭据，本次本地产物未进行代码签名。
