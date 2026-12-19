# 总结文档索引（`DirectCut v2.0.0`）

## 已完成
- [01-Phase0骨架搭建与WGSL首测复盘.md](01-Phase0骨架搭建与WGSL首测复盘.md) — Phase 0 真机编译、WGSL 像素真值测试与 Electron 构建复盘
- [02-Phase1零拷贝4K播放实测复盘.md](02-Phase1零拷贝4K播放实测复盘.md) — Phase 1 FFmpeg D3D11VA / NVENC、多轨 WGSL、WASAPI、mmap ScrubCache 与 Node-API 实测复盘
- [03-Phase2-MCP44工具与本地AI实测复盘.md](03-Phase2-MCP44工具与本地AI实测复盘.md) — Phase 2 STFT 128 BPM 节拍、7 维打分、AutoPlanner、44 MCP 工具、沙箱与端到端 Electron 实测复盘
- [04-Phase3-专业调色与广播级音频母带实测复盘.md](04-Phase3-专业调色与广播级音频母带实测复盘.md) — Phase 3 8 款 Look / `.cube` / WGSL 特效 / Apple Log & FSR 1.0 / BS.1770 响度母带 / 人声隔离 / FCPXML 1.10 / 专业检查器 UI 84 项实测复盘
- [05-Phase4-Magic编排与蜂群光标实测复盘.md](05-Phase4-Magic编排与蜂群光标实测复盘.md) — Phase 4 C++20 确定性快路径、中文 IME `@` 提及 MagicBar、Ollama/LM Studio/OpenAI 工具编排、Draft Diff 审阅与全窗透明蜂群光标 104/104 实测复盘
- [06-Phase5-4K60压测与完整复刻收官复盘.md](06-Phase5-4K60压测与完整复刻收官复盘.md) — Phase 5 **`v1.0.0`** Editroom 全功能完整复刻收官、57 MCP 工具、131/131 无头自测、26/26 `test:mcp:full`、色卡 `1/255` 回归、4K60 基准压测、三端 CI 与 Windows 打包复盘
- [07-v1.1.0-他有我有他无我也有超越版实测复盘.md](07-v1.1.0-他有我有他无我也有超越版实测复盘.md) — **`v1.1.0` 超越版**：最后 5% 时间轴/调色细节清零 + 5 大独创超越引擎、62 MCP 工具、147/147 `--selftest`、31/31 `test:mcp:full` 与 4K **`92.25 fps`** 实测复盘
- [08-v1.2.0-四大专业模块全量补齐复盘.md](08-v1.2.0-四大专业模块全量补齐复盘.md) — **`v1.2.0` 专业完整版**：画布直接拖拽/磁吸参考线 + 失联素材重连 + 离线 ASR 自动字幕 + 纯 C++20 WSOLA 变速不变调/MMSE-LSA 人声降噪 + 10-bit HEVC HDR & ProRes 母带导出 + 全软件 6 国语言 100% 收口、64 MCP 工具、155/155 `--selftest`、36/36 `test:mcp:full` 全绿复盘
- [09-全栈极限性能优化与架构淬炼复盘.md](09-全栈极限性能优化与架构淬炼复盘.md) — **Wave 1 → Wave 2.5 全栈极限性能优化复盘**：4K LUT **`155.04 fps`**（`+79.9%`）、1080p 倒放 **`96.60 fps`**（`3.94×`）、MCP `get_frame` **`3.51×–3.56×`**、冷启动 **`-31.9%`**、RCU `0.0052ms` 音频回调及 4 项真机审片 Bug 闭环根治
- [10-WaveA与WaveB全量差距修复与1比1专业剪辑拉齐复盘.md](10-WaveA与WaveB全量差距修复与1比1专业剪辑拉齐复盘.md) — **Wave A（`v1.2.1`）+ Wave B（`v1.3.0`）全量差距清零复盘**：9 项 P0 彻底止血 + 核心 P1 专业剪辑 1:1 拉齐（`183/183` selftest、`44/44` `test:mcp:full`）
- [11-v1.3.1紧急热修与P0-P1半闭环清零总结.md](11-v1.3.1紧急热修与P0-P1半闭环清零总结.md) — **`v1.3.1` 紧急热修与半闭环清零总结**：100% 清零二轮交叉复审全部 8 项 P0 与 11 项 P1 半闭环（`190/190` selftest、`49/49` `test:mcp:full`）
- [12-v1.4.0深水画质专业交互与商业分发版升级总结.md](12-v1.4.0深水画质专业交互与商业分发版升级总结.md) — **`v1.4.0` 深水画质、专业交互与商业分发收官总结**：16F 线性 HDR + 64³ LUT + 真高斯阴影 + 逐图层 FSR1 + `ScrubCache` v2 流式 LRU + 跨平台品牌图标/自动更新/`release.yml`，达成 93 文件 `0 ❌` & 原版 44 MCP `100%`
- [13-v1.5.0Magic深度规划时间轴细节与模型管理器升级总结.md](13-v1.5.0Magic深度规划时间轴细节与模型管理器升级总结.md) — **`v1.5.0` 三大深度专题收官总结**：Magic 口播防腰斩 / Kahn DAG 屏障 / Beat-Sync + 32³ LUT Filmstrip / 逐帧标尺 / 转场余量条 + 应用内模型管理器与 `#66 model_manager`
- [14-v1.6.0真ONNX推理WebGL2直出双向磁盘同步与Choreographer升级总结.md](14-v1.6.0真ONNX推理WebGL2直出双向磁盘同步与Choreographer升级总结.md) — **`v1.6.0` 终极深水技术满格版收官总结**：真 `OrtSession::Run` C++ ONNX 推理 + WebGL2 纹理直出 + 双向磁盘目录同步 + `Choreographer V2` & `LocalBrain`
- [15-v1.7.0零拷贝帧环双PBO活跃轨分段解码与CDPE2E升级总结.md](15-v1.7.0零拷贝帧环双PBO活跃轨分段解码与CDPE2E升级总结.md) — **`v1.7.0` 巅峰收官升级总结**：双槽持久化 GPU Staging Ring + OS 无锁 `SharedFrameRing` + WebGL2 双 PBO DMA 上传 + 活跃轨分段解码窗口化 + 纯 Node 22 零依赖 CDP 点击级 UI E2E
- [16-v1.8.0真正100%全软件MCP可控72工具与自动化覆盖升级总结.md](16-v1.8.0真正100%全软件MCP可控72工具与自动化覆盖升级总结.md) — **`v1.8.0` 全软件 100% MCP 可控升级总结**：MCP 扩展至 `72` 工具 + 桌面实时双向代理 `mcpDesktopBridge.ts` + 103 桌面 IPC 全量映射 0 盲区
- [17-DirectCut-v1.9.0-Wave1脚本文字剪辑SileroVAD导出QA与77工具升级总结.md](17-DirectCut-v1.9.0-Wave1脚本文字剪辑SileroVAD导出QA与77工具升级总结.md) — **`DirectCut v1.9.0`（Wave 1）全栈净室升级总结**：MCP 扩展至 `77/77` 工具（`script_edit`/`transcript_edit`/`verify_export_qa`/`view_contact_sheet`/`manage_versions`）+ `silero-vad` + SSRF 3xx 拦截
- [18-DirectCut-v2.0.0-Wave2视觉特效多机位与82工具终极升级总结.md](18-DirectCut-v2.0.0-Wave2视觉特效多机位与82工具终极升级总结.md) — **`DirectCut` Wave 2（早期演进）视觉特效、多机位与 82 工具升级总结**（保留历史文件名防断链）：`fx_post.wgsl` 18 WGSL FX + 16 电影级转场 + 14 胶片 Look + 18 爆款字幕模板 + 9 属性立方贝塞尔 + `FlexCrop`/Auto-Reframe/`18×32` 避脸 & NCC 追踪 + 多机位三级同步 + MCP `82/82`（累计清零 23 项真 Bug）
- [19-DirectCut-v2.0.0-MCP实战制作EP-Tech05成片与全程录屏交付报告.md](19-DirectCut-v2.0.0-MCP实战制作EP-Tech05成片与全程录屏交付报告.md) — **`DirectCut` Wave 2（早期演进）全 MCP 实战制片《EP-Tech05》与全程高清录屏交付报告**（保留历史文件名防断链）：404 次真实 HTTP MCP 调用 0 报错交付 6 幕 `237.750s` 1080p 24fps 成片（`av_drift=0.000ms`、`-14.8 LUFS`）与独立 14 张原图终审 `APPROVE`
- [20-DirectCut四阶段深度工程优化总报告.md](20-DirectCut四阶段深度工程优化总报告.md) — **DirectCut 四阶段深度工程优化总报告**：12 大隐式不变量形式化证明与 7 个反例修复、$O(\log N)$ 二分查表与 GPU 24 槽常驻（4K 3 层 `236.52 fps`）、3 槽 SPSC 导出流水线与零破坏结构瘦身
- [21-DirectCut-12种专业文字动效原生集成与验收总结.md](21-DirectCut-12种专业文字动效原生集成与验收总结.md) — **12 种专业文字动效原生集成与验收总结**：4 大类 12 种动效引擎、60Hz 量化缓存、`.room` 无污染往返、`83/83` MCP 控制契约与 1080p60 实拍导出验收
- [22-DirectStudio-六大工作台与自研模板系统总结.md](22-DirectStudio-六大工作台与自研模板系统总结.md) — **`DirectStudio` 迁入 · 六大工作台与自研模板系统阶段总结**：创作首页、16 套模板引擎、画布升级、纯软件 3D 导演台、4 步离线短剧改编、素材中心、导出分享清单及 48 工具 MCP
- [23-DirectStudio-Tela新引擎与全栈扩展阶段总结.md](23-DirectStudio-Tela新引擎与全栈扩展阶段总结.md) — **`DirectStudio` 迁入 · Round-2 Tela 新引擎与全栈扩展阶段总结**：`pi-H3 1.5`、`Viggle-Remake NVFP4`、受控 `--spectral`、18 套模板、互动影游与离线 HTML、`Sculta .glb`、多语种 `.srt` 及 51 工具 MCP
- [24-DirectStudio-UI效率改版P0至P2阶段总结.md](24-DirectStudio-UI效率改版P0至P2阶段总结.md) — **`DirectStudio` 迁入 · Round-3 UI 效率改版（P0–P2）阶段总结**：5 流程阶段左导轨、精简顶栏、共享组件去重、检视器四分页、`Ctrl+K` 命令面板与底部队列状态栏
- [25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md](25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md) — **`DirectCut v2.0.0` DirectStudio 单应用大合并工程总结**：全面复盘决策 D1–D8 与 A1–A3 落地、单进程唯一 `.node` 与双层懒加载双引擎合流、`:47920` 135 工具 5 分组 9 Resources 14 别名 SSOT 控制面、6 阶段壳层与 U0–U5 演进、外挂 Tela `v0.5.24` 零捆绑合规架构、5 类关键真机排雷实录与阶段 5 / `v2.1+` 后续演进路线
- [26-DirectCut-v2.0.0-P0与P1代码复用重构总结.md](26-DirectCut-v2.0.0-P0与P1代码复用重构总结.md) — **`DirectCut v2.0.0` P0 + P1 代码复用重构总结**：落地 6 项跨模块单源化（TS 共享契约、MCP 解包与 SHA-256、C++ Base64 与回环 HTTP、FFmpeg 48kHz 解码、区间拆分裁切、快捷键编辑器），净减 311 行代码并顺手修复 `StudioPrecisionPlayer` 帧号浮点截断边界，全量双轨门禁全绿
- [27-DirectCut-v2.0.0-MCP优化整合与Compact瘦身总结.md](27-DirectCut-v2.0.0-MCP优化整合与Compact瘦身总结.md) — **`DirectCut v2.0.0` MCP 优化整合与 Compact 瘦身总结**：`launch_detached()` 升级 `CreateProcessW` 根治中文路径乱码、`tools/list` 规范化缓存 + `?compact=1` 线格式瘦身 **54.0%**（`157,441 B → 72,416 B`）、复用 Tela 配置路径、`shouldAugmentToolResult` 跳过冗余二重解析及 SSOT 38 处套话去重
- [28-DirectCut-v2.0.0-统一单文件dcut工程与极客频道端到端实测总结.md](28-DirectCut-v2.0.0-统一单文件dcut工程与极客频道端到端实测总结.md) — **`DirectCut v2.0.0` 统一单文件 `.dcut` v2 工程与极客频道端到端实测总结**：统一 `project + studio` 至单个 `.dcut` v2 容器（保留旧 `.room`/`.dstudio` 只读导入兼容），修复 `new_project(mode=studio)` 占位色块与 `mcpDispatchAsync` 主线程阻塞（录屏 `uniqueGpuFrames 14 → 463`、`effFps 0.03 → 13.47`），修严 `verify_export_qa` 帧率校验并实测产出纯净 `31.50s` `24fps` `-14.14 LUFS` 极客成片
- [29-DirectCut-v2.0.0-渲染层UI组件化重构总结.md](29-DirectCut-v2.0.0-渲染层UI组件化重构总结.md) — **`DirectCut v2.0.0` 渲染层 UI 组件化重构总结（Wave 1 + Wave 2）**：新建 `components/ui/`（`ModalShell` / `ConfirmDialog`）复用至 6 弹窗 + 2 确认框，拆分 `TelaEngineSettingsTabs`（`3,157 → 556` 行）与 `InspectorEffects`（`3,872 → 277` 行）为独立 `React.memo` 子模块，抽离 `useCommandPaletteActions` 与 `AppModalsHost`（`App.tsx` 净减 `521` 行）；全量静态、`100/100` 单测、`109/109` MCP E2E 与 `37/37` CDP UI E2E（0 异常/0 控制台错误）一次性全绿

## 未完成
- `DirectCut v2.0.0` 单应用大合并阶段 0–4 工程复盘已全面收口归档；后续阶段 5 跨智能体技能同步与 `v2.0.0` 正式公开发版反馈将在下一里程碑继续沉淀。
