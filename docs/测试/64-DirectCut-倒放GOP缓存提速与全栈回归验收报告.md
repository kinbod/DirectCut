# DirectCut 倒放 GOP 缓存提速与全栈回归验收报告

> **日期**：2026-12-24<br>
> **版本**：DirectCut v2.10.0<br>
> **范围**：4K／1080p H.264 顺序倒放解码、进程级 GOP 缓存预算、基准插桩与完整产品回归<br>
> **结论**：4K 倒放中位提速约 35.3%，1080p 中位提速约 37.6%；原生、前端、完整 MCP、UI 和发版干跑全部通过<br>
> **架构文档**：[03-WGSL 渲染管线与 FFmpeg 硬件解码桥接](../模块设计/03-WGSL渲染管线与FFmpeg硬件解码桥接.md)

---

## 1. 目标与选择依据

本轮选择现有基准中最慢的 4K H.264 逆序 `decode_at`，不预设“100×”等未经验证的目标。

- 既有实现已包含 GOP 环形缓存与前一组后台预取。
- 192 MiB 全局预算在 3840×2160 RGBA8（每帧 33,177,600 字节）下只能保留约 5 帧，顺序倒放需要频繁重新 seek 和前向重建 GOP。
- 优化目标同时观察平均帧耗时、fps、seek 次数与缓存字节数，避免只凭单一 fps 判断。

## 2. 实际改动

### 2.1 GOP 缓存预算

`native/media/src/hw_decoder.cpp` 将 `kGlobalGopCacheBudgetBytes` 从 192 MiB 调整为 **512 MiB**，保留原有：

- 单流最多 32 帧的限制；
- 全局预算计数与淘汰；
- 前一组 GOP 后台预取；
- 不可变共享帧与零拷贝命中；
- 流关闭时的计数回收。

这项改动减少顺序倒放时的跨窗口重复解码，不改变解码、色彩转换、帧选择或工程格式逻辑。

### 2.2 可核验插桩与回归

`native/cli/src/main.cpp` 的现有 `--bench` 新增：

- `seek_count`；
- `cache_bytes`；
- 文本输出与 `BENCH_JSON.reverse_decode_1080p / reverse_decode_4k` 同名字段。

既有 `PERF_DECODER.reverse_gop_cache_and_shared_zero_copy` 同步加强：

- 缓存非空且不超过 512 MiB；
- 重复命中保持同一共享帧指针；
- 这段短倒放的总 seek 数为 1～2；
- 保留原有解码成功和帧内容路径。

## 3. 同机实测

环境：Windows、NVIDIA RTX PRO 6000 Blackwell、Vulkan、D3D11VA。所有样本使用同一基准生成器和相同顺序倒放帧序列。

### 3.1 192 MiB 插桩基线

| 项目 | 平均帧耗时 | fps | seek 次数 | 结束时缓存字节数 |
|---|---:|---:|---:|---:|
| 1080p H.264 倒放 | 8.56 ms | 116.80 | 3 | 157,593,600 |
| 4K H.264 倒放 | 43.28 ms | 23.10 | 6 | 165,888,000 |

### 3.2 512 MiB 三次采样

| 项目 | 第 1 次 | 第 2 次 | 第 3 次 | 中位数 |
|---|---:|---:|---:|---:|
| 1080p 倒放 fps | 160.77 | 162.98 | 158.35 | **160.77** |
| 4K 倒放 fps | 31.26 | 31.54 | 27.87 | **31.26** |
| 4K seek 次数 | 3 | 3 | 3 | **3** |

相对插桩基线：

- 4K：`23.10 → 31.26 fps`，中位提升 **35.3%**；seek `6 → 3`，减少 **50%**。
- 1080p：`116.80 → 160.77 fps`，中位提升 **37.6%**；seek `3 → 2`，减少 **33.3%**。
- 4K 样本结束缓存为 331,776,000 字节，仍低于 512 MiB 进程级硬上限。

尾延迟并非单调改善：4K p95 在不同负载下为 271.55～316.18 ms，插桩基线为 183.34 ms。均值提速成立，但边界调度和后台预取对尾延迟的影响仍需独立 profiling；本报告不宣称所有分位数都得到改善。

## 4. 全栈验收结果

| 门禁 | 最终结果 |
|---|---|
| 原生 CLI 编译 | `directcut-cli.exe` 成功，使用 `-j 4` 串行构建 |
| Node-API 插件 | `directcut_core.node` 成功重建并加载 |
| C++ 原生自测 | **352/352**，`SELFTEST OK` |
| 加强倒放回归 | `zero_copy_ptr=true`、`seeks=2`、缓存上限通过 |
| Studio 原生自测 | **61/61** |
| 格式与色彩 | `FORMAT_CHECK OK`；色卡 `max_abs_err=1/255`，H.264／HEVC 双比例与 10-bit HLG／PQ 全通过 |
| 性能基准 | `BENCH OK`；其余 4K60 项目保持通过 |
| 前端单测 | **220/220，65 suites** |
| 类型检查／构建 | 通过；Renderer 222 个模块 |
| 完整 HTTP MCP | **128/128**，`called=148/148 missing=none`，51.34 秒 |
| CDP 点击级 UI | **54/54**，214.51 秒，`exceptions=0 consoleErrors=0` |
| 发版干跑 | `DRY-RUN OK (v2.10.0)`，`scanned=209 forbidden=0` |
| SSOT／静态检查 | 148/148；文案 0 违规、1106 个测试标识 0 冲突 |

此前修复的旧版独立 Studio MCP 测试也保持 **53/53、missing=none**；本轮未修改其产品协议。

## 5. 执行命令

```bash
npx --yes pnpm --config.verify-deps-before-run=false build:native
npx --yes pnpm --config.verify-deps-before-run=false selftest
npx --yes pnpm --config.verify-deps-before-run=false studio:selftest
npx --yes pnpm --config.verify-deps-before-run=false format-check
npx --yes pnpm --config.verify-deps-before-run=false bench
npx --yes pnpm --config.verify-deps-before-run=false build:addon
npx --yes --package node@22 node scripts/mcp-e2e-selftest.mjs --full
npx --yes --package node@22 node scripts/ui-e2e-selftest.mjs
npx --yes --package node@22 node scripts/release.mjs --dry-run
```

前端单测在 `apps/desktop` 使用既有完整 `test:unit` 脚本展开执行，最终 220/220。

## 6. 构建锁处理

本机存在早已运行的旧 CLI 与桌面窗口，链接阶段分别遇到 `directcut-cli.exe` 和 `directcut_core.node` 占用。按仓库热替换规则，只重命名被锁定的构建产物后重试；没有强杀用户窗口或终止既有进程。

新隔离 Electron／MCP 测试实例均加载重建后的插件；现有窗口继续运行其已加载的旧映像。

## 7. 交付边界与后续入口

- 本轮是 GOP 缓存预算优化，不是解码算法、色彩管线或工程 Schema 重写。
- 512 MiB 是进程级上限，不是每次启动预分配；实际占用仍由真实倒放帧数、分辨率和共享引用决定。
- 后续若继续提速，应优先对 GOP 边界同步等待、预取消／过期请求和 GPU／CPU 争用做分位级 profile，而不是继续无依据增加内存。
- 所有改动未提交、未推送；既有工作区改动全部保留。
