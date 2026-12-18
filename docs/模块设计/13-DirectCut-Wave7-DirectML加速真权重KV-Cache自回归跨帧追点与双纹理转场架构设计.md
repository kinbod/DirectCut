# 13 · DirectCut Wave 7 DirectML 加速、真权重 KV-Cache 自回归、跨帧追点与双纹理转场架构设计

> **适用范围**：DirectCut 纯剪辑核心引擎与桌面端（`.room` / `.dcut` 稀疏双向无损兼容，MCP 工具面维持 **97/97** 且实现 **100% SSOT 全量自动生成**，SSOT 协议版本 `1.5.0`，SHA-256 `81845e9a4a87...`，内置模型目录扩展至 **23 项 [含 4 个多文件一键 Bundle]**，声明式扩展包扩展至 **12 包 [6 视觉 + 2 音频 + 4 转场] / 28 夹具**，全部神经网络权重维持 **0 捆绑按需下载 + GPU DirectML/CUDA 动态加速 + 双阶段零崩溃 CPU/纯 C++20 自动回退**）

---

## 一、Wave 7 总体架构与七大演进主线总览

DirectCut Wave 7 在 Wave 6 打通多张量 ONNX/FP16 推理底座、本地神经语音、Spleeter 分离、SlimSAM 交互抠图与声明式特效包的基础上，全面进入「**真权重全链路 GPU 实跑验证 + 动态时序交互能力 + 全栈协议 100% 声明式收敛**」阶段，横跨 `core` / `ai` / `gpu` / `media` / `mcp` / `addon` / `cli`、`resources/fx-packages/`、`schemas/` 与 Electron + React 前端，落地以下七大架构演进：

| 演进主线 | 核心工程突破 | 原生引擎层（C++20） | 协议、扩展包与桌面端（MCP / N-API / UI） |
| :--- | :--- | :--- | :--- |
| **1. 动态 GPU EP 与防冲突隔离** | DirectML / CUDA 动态执行提供程序、`onnxruntime_dml.dll` 同进程隔离、`CreateSession`/`Run` 双阶段 CPU 自动回退 | `onnx_runtime_runner.cpp`（精确 5 个 ORT C ABI 槽位 `static_assert`、`GetVersionString()` 智能 API 探测、`dml_run_fallback_cpu` 集合） | 升级 `#66 model_manager`（`set_ep`），N-API `getOnnxRuntimeStatus` / `setOnnxExecutionProvider`，设置面板 EP 切换器 |
| **2. 4 项多文件 Model Bundle 原子下载器** | 解决多文件 ONNX 模型逐个手动下载痛点，`.part` 原子暂存 + 逐文件 SHA-256 + 透明子目录检索 | `model_registry.cpp`（目录 `19 → 23` 项、4 个多文件 Bundle、`BundleCleanup` RAII 回滚、非 symlink 安全递归删除） | 升级 `#66 model_manager`（`download_bundle`），`modelManager.ts` 同步 4 个 Bundle 与 `voices-v1.0.bin` 官方直链，设置页 `Bundle · N files` 徽章 |
| **3. 真权重三引擎精准对齐与词典扩充** | Spleeter `[2,B,512,1024]` FLOAT 批量 GPU 推理；SlimSAM-77 三候选掩码防整图退化择优；Kokoro 114/114 官方词表 + ZIP64 `voices-v1.0.bin` + 万级中英多音字扩充词典 | `spleeter_separator.cpp`、`slimsam_segmenter.cpp`、`neural_tts.cpp` + 新建 `kokoro_g2p_lexicon.hpp`（3,592 英 + 3,820 汉 + 317 多音字） | `auto` + 克隆参考音频缺权重时禁止误落入无克隆能力的 Kokoro，透明回退 Few-shot YIN F0/LPC 克隆 |
| **4. 真自回归 KV-Cache 与 Flow-Matching ODE** | 替换占位单步推理为通用 Transformer BPE + KV-Cache 自回归采样循环与 8 步 Euler Flow-Matching ODE | `neural_tts.hpp/.cpp`（`tokenize_bpe_json_text`、`sample_next_token_logits`、`run_autoregressive_kv_decode_loop`、Pocket 8 步 ODE） | 零依赖纯 C++20 支持 HF `tokenizer.json`（ByteLevel/Metaspace/Unigram/WordPiece）与重复惩罚/Nucleus 采样 |
| **5. 金字塔 ZNCC 跨帧追点与渲染缓存** | 交互式抠图由静态单帧点升级为全片段动态点轨，预览与导出统一按帧求值 | `types.hpp` / `room_io.cpp` / `editor_model.cpp` + `slimsam_segmenter.hpp/.cpp`（2 级金字塔 ZNCC + 3×3 抛物线亚像素 + 防漂移）+ `media_exporter.cpp` | 升级 `#96 interactive_matte`（`track_points` / `point_tracks`），N-API `trackInteractiveMattePointsAsync`，`ViewerOverlay.tsx` rAF 动态点位跟随 |
| **6. 首批 4 个开放声明式双纹理转场包** | 80B `TransitionPkgUniforms` ABI、双纹理动态 WGSL 管线（SDR + HDR16F 双通）与双路径转场透传 | `fx_package_loader.hpp/.cpp`、`gpu_compositor.hpp`、`wgpu_compositor.cpp`、`media_exporter.cpp`（接缝/单片段/`transition_clip` 透传） | 新增 4 个双纹理转场包（总计 `12` 包 / `28` 夹具），升级 `#22`/`#86`/`#97`，资源库「✨ 扩展转场包」画廊与动态参数滑块 |
| **7. 全 97 工具 100% SSOT 自动生成** | 彻底消灭手写 C++ MCP Schema 冗余，达成协议零漂移单一事实源闭环 | `schemas/mcp-tools.ssot.json` → `scripts/codegen-mcp-schema.mjs` → `mcp_generated_catalog.hpp`（`kSsotAllToolDefinitionJsons`）→ `mcp_schemas.cpp`（**1,355 → 108 行**） | `--check --strict-cpp` 输出 `ssot_full_driven=true`，单串 `<8,000 B` 硬守卫（最大 `4,507 B`），彻底规避 MSVC C2026 |

---

## 二、ONNX Runtime DirectML / CUDA 动态 EP 架构与 Windows Loader 隔离

实现位于 [ai_engine.hpp](../../native/ai/include/directcut/ai_engine.hpp) 与 [onnx_runtime_runner.cpp](../../native/ai/src/onnx_runtime_runner.cpp)。

### 2.1 Windows Loader 同名模块冲突根因与 `onnxruntime_dml.dll` 隔离机制

在真机集成测试中发现一个经典的 Windows DLL Loader 冲突：DirectCut 的离线语音识别依赖 `Models/runtime/sherpa-onnx-c-api.dll`（静态导入 `onnxruntime.dll` 并在初始化时硬编码请求 ORT **API v28**，对应随包 CPU 版 `1.28.2`），而微软官方 `Microsoft.ML.OnnxRuntime.DirectML 1.24.4` 最高仅支持 **API v24**。若两者共享 `onnxruntime.dll` 文件名，一旦 ONNX 推理引擎先加载 DirectML 目录下的 `onnxruntime.dll`，Windows Loader 会以 basename 复用该模块满足后续 `sherpa-onnx-c-api.dll` 的导入表，导致 `GetApi(28)` 返回 `nullptr` 并引发 `0xC0000005` 崩溃。

Wave 7 采用**独立模块名隔离 + 智能版本探针**彻底根治该冲突：

```mermaid
flowchart TD
    PROC["DirectCut 进程 (Electron / CLI / MCP)"]
    RUNNER["onnx_runtime_runner.cpp (通用神经推理引擎)"]
    SHERPA["sherpa_asr.cpp (离线 ASR / Silero-VAD)"]
    DML_DLL["Models/runtime-dml/onnxruntime_dml.dll (ORT 1.24.4, API v24)"]
    CPU_DLL["Models/runtime/onnxruntime.dll (ORT 1.28.2, API v28)"]
    SYS_DML["System32/DirectML.dll (1.15.6+) & d3d12.dll"]
    SH_DLL["Models/runtime/sherpa-onnx-c-api.dll (1.13.8)"]

    PROC --> RUNNER
    PROC --> SHERPA
    RUNNER -- "1. 优先独立 basename 探测" --> DML_DLL
    RUNNER -. "2. 向下兼容回退" .-> CPU_DLL
    DML_DLL --> SYS_DML
    SHERPA --> SH_DLL
    SH_DLL -- "静态导入表匹配独立句柄" --> CPU_DLL
```

1. **候选路径优先级（`candidate_library_paths_locked()`）**：
   - 优先尊崇显式配置：`DIRECTCUT_ONNXRUNTIME_DLL` 环境变量与 `custom_dll_path`；
   - 随后按序探测 `<Models>/runtime-dml/onnxruntime_dml.dll`（独立 basename 物理隔离）→ 向下兼容 `<Models>/runtime-dml/onnxruntime.dll` → `<Models>/runtime/onnxruntime.dll`。
   - 实机 `ctypes` 与 `directcut-cli --selftest` 共同验证：同一进程内 `onnxruntime_dml.dll`（`1.24.4`, `API v24`, `DML=True`）、`onnxruntime.dll`（`1.28.2`, `API v28`, `DML=False`）与 `sherpa-onnx-c-api.dll`（`1.13.8`）获得三个独立模块句柄，100% 共存零冲突。
2. **`GetVersionString()` 智能 API 探测消噪（`try_load_library_locked()`）**：
   - 在遍历 `kTryApiVersions`（`28..8`）调用 `base->GetApi(v)` 之前，先调用 `base->GetVersionString()` 解析 `major.minor`；
   - 对于 ORT `1.x` 系列，优先直击 `minor` 并自动跳过所有 `v > minor` 的版本探测（例如 `1.24.4` 直接命中 `GetApi(24)` 而不再尝试 `GetApi(28)`），彻底消除 stderr 上的 `The requested API version [28] is not available` 报错噪声。

### 2.2 精确 ORT C ABI 槽位校验与动态 EP 注册

为确保跨 ORT 版本（`v8`–`v28`）纯动态 `LoadLibrary` / `GetProcAddress` 调用零偏移错误，`onnx_runtime_runner.cpp` 对照官方 `onnxruntime_c_api.h` 核验了全部核心函数表槽位，并通过 **15 项编译期 `static_assert`** 锁死结构体布局：

| ORT C API 函数名 | 精确函数表槽位 | DirectML 推荐配置语义 |
| :--- | :---: | :--- |
| `SetSessionExecutionMode` | **slot 13** | DirectML 强制设为 `OER_ORT_SEQUENTIAL = 0`（单流顺序执行防止显存图竞争） |
| `DisableMemPattern` | **slot 17** | DirectML 强制关闭 CPU 内存规划模式（官方文档硬性要求） |
| `SetSessionGraphOptimizationLevel` | **slot 23** | 启用全图优化（默认 `ORT_ENABLE_ALL`） |
| `SetIntraOpNumThreads` | **slot 24** | CPU EP 线程数控制 |
| `SetInterOpNumThreads` | **slot 25** | 算子间并行线程数控制 |

- **动态 EP 符号探查**：
  - DirectML：探测 `OrtSessionOptionsAppendExecutionProvider_DML(opts, 0)`，并同步校验同目录或系统 `DirectML.dll` 可加载；
  - CUDA：探测 `OrtSessionOptionsAppendExecutionProvider_CUDA(opts, 0)`，并同步校验同目录 `onnxruntime_providers_cuda.dll` 存在。
- **状态模型与偏好切换**：`OnnxRuntimeStatus` 新增 `execution_provider`、`ep_preference`、`dml_available`、`cuda_available`、`available_providers`；公开 `set_onnx_execution_provider_preference(pref)`（支持 `auto | directml | cuda | cpu`，切换时先移出缓存表再在互斥锁外释放全部 8 槽 LRU `OrtSession` 避免死锁）、`get_onnx_execution_provider_preference()` 与 `get_last_onnx_session_ep()`。

### 2.3 `CreateSession` / `Run` 双阶段 CPU 自动回退机制

真实模型实测暴露出一类典型异构硬件边界：**部分算子在 `CreateSession` 构图阶段能够成功绑定 DirectML，但在首次真实 `Run` 时才触发驱动级错误**（典型代表：`kokoro-v1.0.onnx` 的 1D grouped `/encoder/F0.1/pool/ConvTranspose` 节点在 DirectML `Run` 阶段必报 `0x80070057 E_INVALIDARG`）。

为此，Wave 7 在会话池和全部推理入口设计了**双阶段零崩溃自动回退闭环**：

1. **复合缓存键隔离**：8 槽 LRU 会话池键格式升级为 `model_path | file_stamp | ep=<effective_ep>`，同一模型可在 GPU EP 与 CPU EP 间无缝切换且不互相污染。
2. **Stage 1（`CreateSession` 阶段回退）**：当 `ep_preference` 为 `auto` 或请求 GPU EP 创建 Session 失败时，静默回退构造纯 CPU `OrtSession` 并更新 `last_session_ep = "cpu"`。
3. **Stage 2（`Run` 阶段自动降级与记忆）**：在 `run_onnx_session_multi`、`execute_session_float_inputs` 与 `execute_session_mixed_inputs` 三大推理入口中，一旦 GPU EP（DirectML / CUDA）在 `Run` 阶段返回错误：
   - 立即释放当前会话 `run_mu`（防死锁）；
   - 将规范化 `model_path` 登记至进程内线程安全黑名单集合 `dml_run_fallback_cpu`（后续推理直接命中 CPU EP，避免重复触发 GPU 失败与重建耗时）；
   - 原地重建并缓存该模型的纯 CPU `OrtSession`，无感重放本次推理并将 `last_session_ep` 置为 `"cpu"`。

---

## 三、4 项多文件 Model Bundle 原子下载器与目录透明检索

实现位于 [model_registry.cpp](../../native/ai/src/model_registry.cpp)、[onnx_runtime_runner.cpp](../../native/ai/src/onnx_runtime_runner.cpp) 与桌面端 [modelManager.ts](../../apps/desktop/src/main/modelManager.ts)。

### 3.1 内置模型目录升级（19 → 23 项）与 4 个一键多文件 Bundle

在 100% 保留既有 19 项单文件条目并修正 `kokoro-82m-voices` 为官方 `thewh1teagle/kokoro-onnx` `voices-v1.0.bin` 直链（`28,214,398 B`，SHA-256 `bca610b8308e8d99...`）的基础上，新增 **4 个多文件一键 Bundle**，将原生内置目录扩展至 **23 项**：

| Bundle ID | `ModelKind` | 子文件数 | 包含文件清单与精确参考体积 | 开源协议 | 上游仓库 |
| :--- | :--- | :---: | :--- | :---: | :--- |
| `slimsam-77-bundle` | `interactive_matte_onnx` | 2 | `slimsam-77-encoder.onnx` (`23,276,014 B`, SHA-256 `9f843327...`) + `slimsam-77-decoder.onnx` (`16,557,892 B`, SHA-256 `f4514391...`)，合计 `39,833,906 B` | Apache-2.0 | `Xenova/slimsam-77-uniform` |
| `spleeter-2stems-bundle` | `stem_onnx` | 2 | `spleeter-2stems-vocals.fp16.onnx` (`19,681,017 B`, SHA-256 `24cef84a...`) + `spleeter-2stems-accompaniment.fp16.onnx` (`19,681,024 B`, SHA-256 `d14cea55...`)，合计 `39,362,041 B` | MIT | `csukuangfj/sherpa-onnx-spleeter-2stems-fp16` |
| `chatterbox-turbo-bundle` | `tts_clone_onnx` | 5 | `speech_encoder.onnx` + `embed_tokens.onnx` + `language_model.onnx` + `conditional_decoder.onnx` + `tokenizer.json`（参考合计 `580 MB`） | MIT | `ResembleAI/chatterbox-turbo-ONNX` |
| `pocket-tts-bundle` | `tts_clone_onnx` | 4 | `mimi_encoder.onnx` + `flow_lm_main.onnx` + `mimi_decoder.onnx` + `tokenizer.model`（参考合计 `220 MB`） | CC-BY-4.0 | `KevinAHM/pocket-tts-onnx` |

### 3.2 原子下载、RAII 失败清零与安全目录管理

1. **多文件原子事务（`download_builtin_model`）**：
   - 先逐文件校验文件名白名单（严格拒绝 `..`、`/`、`\` 路径穿越）与 HTTPS / 严格 loopback HTTP 安全 URL 策略；
   - 全部子文件统一下载至独立暂存文件 `<Models>/<id>.<idx>.part.<seq>` 并附带响应头检查（拒绝 HTML 错误页伪装）；
   - 逐文件执行纯 C++20 FIPS 180-4 流式 SHA-256 校验，并汇总 `<filename>:<sha256>\n` 计算 Bundle 复合清单 SHA-256；
   - 通过局部 RAII 守卫 `BundleCleanup` 保证**任一子文件下载失败或校验不匹配时，自动清理全部已落盘 `.part` 与 `.hdr` 文件**，绝不遗留半残权重；全部通过后才统一创建 `<Models>/<spec->id>/` 并原子 `rename` 提交、写入 `registry.json`。
2. **安全卸载与防逃逸删除（`delete_installed_model`）**：
   - 计算 `fs::relative(weakly_canonical(fp), weakly_canonical(models_dir))`，严禁 `..` 越界与 symlink 目录逃逸，仅对严格位于 `<Models>/` 内部的非符号链接 Bundle 目录执行 `fs::remove_all`，同步触发关联缓存（`clear_slimsam_embedding_cache()`、`invalidate_interactive_matte_cache()`）失效。
3. **透明子目录检索（`resolve_installed_model_path`）**：
   - 自动按字典序扫描 `<Models>/<subdir>/<filename>` 一层子目录及已登记 Bundle 目录，令单文件安装路径与 Bundle 子目录路径 100% 透明互通，且对 `voices.bin` / `voices-v1.0.bin` / `kokoro-82m-voices` 执行双向别名解析。

---

## 四、三套真权重神经引擎深度对齐与 Kokoro 万级扩充词典

基于 Phase 1 实机下载的 5 个真实 `.onnx` 模型张量签名探查，Wave 7 对 Spleeter、SlimSAM-77 与 Kokoro 82M 实施了从张量布局到后处理判据的全量真权重精确对齐。

### 4.1 Spleeter 2-stems FP16：`[2, B, 512, 1024]` FLOAT 批量 GPU 推理

实现位于 [spleeter_separator.cpp](../../native/ai/src/spleeter_separator.cpp)：

- **真实张量签名对齐**：实测 `csukuangfj/sherpa-onnx-spleeter-2stems-fp16` 的双 U-Net 尽管内部权重为 FP16，但其 ONNX I/O 签名严格为 `x : FLOAT [2, num_splits(-1), 512, 1024]` → `y : FLOAT [2, Transposey_dim_1(-1), 512, 1024]`（dim0=立体声双声道，dim1=动态分块批大小）。`probe_spleeter_layout` 重构识别 `s[0]==2 && s[1]==-1` 为 `ChannelSplitTF` 布局，并**首选 `OnnxDType::Float32`**，根除了 Wave 6 因文件名含 `fp16` 误试 `Float16` 或拼 `[1, 2, 512, 1024]` 导致首帧报错/误降级的隐患。
- **批量 DirectML 吞吐优化（`run_spleeter_unet_batch`）**：将长音频切分的多个 `512×1024` 频谱块按 `kMaxBatchSplits = 8` 打包为 `[2, B, 512, 1024]` 单次送入 DirectML GPU 并行推理，按 `out.shape[0] == 2` 解包左右声道幅值谱；若批量推理受显存或动态形状限制失败，自动降级为单块 `[2, 1, 512, 1024]`；同时向下保留 `[1,2,512,1024]` / `[1,512,1024,2]` / `[2,512,1024]` / `[512,1024,2]` 与 `Float16` 兼容分支，保持 `vocals_48k + rest_48k == original_48k` 严格能量守恒。

### 4.2 SlimSAM-77：正负点约束与防整图退化三掩码择优

实现位于 [slimsam_segmenter.cpp](../../native/ai/src/slimsam_segmenter.cpp)：

1. **真实 Encoder / Decoder 精准绑定**：
   - Vision Encoder（`pixel_values : FLOAT [B, 3, 1024, 1024]`）按输出名精准提取 `image_embeddings` 与 `image_positional_embeddings`（均 `[B, 256, 64, 64]`），一并缓存入 16 帧线程安全 LRU；
   - Prompt/Mask Decoder 固定输入 4D `input_points : FLOAT [1, 1, N, 2]`，并将 `input_labels` **优先直接按 3D `INT64 [1, 1, N]` 送入**（缓存已验证 dtype，杜绝首次试错触发 DirectML 误回退 CPU）。
2. **三候选掩码综合评分择优（防整图退化）**：
   - 真权重实测揭示：SlimSAM-77 输出 3 个多尺度候选掩码 `pred_masks [1, 1, 3, 256, 256]` 及 `iou_scores [1, 1, 3]`，其中 `mask[0]` 常对应整图语义（全图 logits 为正，无视负点），但其预测 `iou_score` 往往略高（如 `1.0158` vs 精确物体掩码 `mask[2]` 的 `1.0028`），盲用 `argmax(iou)` 会导致前景/背景分离失效。
   - Wave 7 将选优判据升级为在有效非 padding 裁切区 `[0..valid_mw) × [0..valid_mh)` 上计算的多目标综合得分 $S(m)$：
     $$S(m) = \text{iou}_m + \sum_{i \in P_+} \Big(1.5\,p_i - 3.0\,\max(0,\,0.5 - p_i)\Big) + \sum_{j \in P_-} \Big(1.5\,(1 - p_j) - 4.0\,\max(0,\,p_j - 0.5)\Big) - 2.5\cdot \mathbb{I}(\text{fg\_ratio}_m > 0.90 \lor \text{fg\_ratio}_m < 0.002)$$
     其中 $p = \sigma(\text{logit})$ 为各提示点采样概率，$\text{fg\_ratio}_m$ 为有效区前景像素占比。该公式兼顾「单正点一击抠主体」与「正负点精确修边」双场景，稳定淘汰整图退化与空掩码，并接续快速引导滤波 → 腐蚀/膨胀 → 羽化 → 反相 → 双线性全分辨率还原。

### 4.3 Kokoro 82M v1.0：114/114 词表零偏差、ZIP64 音色解析、万级扩充词典与克隆路由防护

实现位于 [neural_tts.cpp](../../native/ai/src/neural_tts.cpp) 与新建 [kokoro_g2p_lexicon.hpp](../../native/ai/src/kokoro_g2p_lexicon.hpp)：

1. **官方 `tokenizer.json` 114/114 零偏差核对**：对照真实下载的 `Kokoro-82M-v1.0-ONNX/tokenizer.json`，移除 2 个非官方码点 `0x026B (108)` 与 `0x0361 (170)`，补齐官方 `0x0278 (ɸ -> 118)` 与 `0x0153 (œ -> 120)`，经校验达成 **`114 / 114` 精确一致**；同步校准日语清双唇擦音 `ふ -> ɸɯ` 与普通话 `j/q/x/y+u -> y`、`zh/ch/sh/r/z/c/s+i -> ɨ` 正音规则。
2. **ZIP64 `voices-v1.0.bin` 解析与单音色互通**：
   - 官方合并 54 音色包 `voices-v1.0.bin`（`28,214,398 B`）采用无压缩（`method=0` STORED）**ZIP64 NPZ** 封装：每个 Local File Header 写 `comp_size = uncomp_size = 0xFFFFFFFF`，真实 64-bit 尺寸存储在 20B `extra` 字段的 **ZIP64 Extra Field（`tag=0x0001, size=16`, `[uint64 usz, uint64 csz] = [522368, 522368]`）**，每个 `.npy` 由 128B NPY v1.0 header + `522,240 B`（`510×1×256` `<f4`）组成；
   - `extract_voice_from_store_npz` 升级为 64-bit 偏移遍历并完整解析 ZIP64 Extra Field，准确命中全部 54 款音色；`resolve_kokoro_files` 同步支持模型同目录 `voices/<voice_id>.bin`（`522,240 B` 原始 `<f4`）与 `voices-v1.0.bin` 互通。
3. **纯 C++20 `constexpr` 扩充多语种词典（`kokoro_g2p_lexicon.hpp`）**：
   - 全部词表编译期按字典序/码点升序固化为 `constexpr` 静态数组，运行期零堆分配、$O(\log N)$ `std::lower_bound` 检索：
     - **英文高频词典：3,592 词**（100% 校验音素字符合法属于官方 114-token 词表），叠加词尾屈折还原、静音字母、Magic-e 与重音规则增强；
     - **中文常用汉字拼音表：3,820 字**（100% 完整覆盖全部 **3,755 / 3,755** GB2312 一级简体汉字）；
     - **中文多音字双字词优先匹配表：317 组**（覆盖「重要/重新」「银行/行走」「音乐/快乐」「成长/长度」「调色/音调」「转场/转动」等剪辑与通用高频歧义词）。
4. **声音克隆路由防护**：在 `run_neural_tts_synthesize` 中，当 `engine` 为 `"auto"`（或空）且用户提供了 `clone_ref_audio_path` 时，仅尝试具备真克隆能力的 Chatterbox Turbo 与 Pocket TTS（要求 `out_result.voice_cloned == true`）；若两者均缺权重，**禁止误落入无克隆能力的 `try_run_kokoro_onnx`**，而是置 `*out_model_missing = true` 与 `backend_note = "fallback_sapi5_clone: chatterbox/pocket clone models not installed"` 并返回 `false`，交由 `speech_synthesizer.cpp` 透明执行 Few-shot YIN F0 / 16 阶 LPC 声音克隆。

---

## 五、Chatterbox Turbo BPE + KV-Cache 自回归与 Pocket TTS 8 步 Flow-Matching ODE

实现位于 [neural_tts.hpp](../../native/ai/include/directcut/neural_tts.hpp) 与 [neural_tts.cpp](../../native/ai/src/neural_tts.cpp)（头文件前向声明 `struct OnnxTensorData;` 保持对 `ai_engine.hpp` 零包含顺序耦合）。

### 5.1 通用纯 C++20 Tokenizer 与自回归 KV-Cache 解码框架

```mermaid
flowchart LR
    TXT["输入 UTF-8 文本"] --> BPE["tokenize_bpe_json_text (ByteLevel/Metaspace BPE, Unigram, WordPiece, added_tokens)"]
    REF["参考音频 (3-15s)"] --> ENC["speech_encoder.onnx (条件嵌入 + prompt tokens)"]
    BPE --> EMB["embed_tokens.onnx"]
    ENC --> PRE["Prefill 拼接输入 (inputs_embeds + 空 past_key_values.*)"]
    EMB --> PRE
    PRE --> LOOP["run_autoregressive_kv_decode_loop (language_model.onnx)"]
    LOOP -- "present.* -> past_key_values.* / attention_mask+1 / position_ids+1" --> SAMP["sample_next_token_logits (repetition_penalty + temp + top_p + SplitMix64)"]
    SAMP -- "未达 EOS & steps < max_new_tokens" --> LOOP
    SAMP -- "命中 EOS 或达上限" --> DEC["conditional_decoder.onnx -> 48kHz Stereo WAV"]
```

三个独立可测核心组件设计如下：

1. **`tokenize_bpe_json_text(text, tokenizer_json_path, max_tokens)`**：
   - 纯 C++20 解析 HuggingFace `tokenizer.json`：优先整段匹配 `added_tokens` 特殊标签；按配置自动识别 **ByteLevel GPT-2（`Ġ`）** / **Metaspace（`▁`）** BPE 合并规则（兼容字符串 `"a b"` 与二元数组 `["a","b"]` 两种 merges 格式）、Unigram 或 WordPiece 最长前缀匹配，并在 OOV 字符时回退 `<0xHH>` 字节编码。
2. **`sample_next_token_logits(logits, history_tokens, cfg, rng_state)`**：
   - 实现标准 HuggingFace 去重 `repetition_penalty`（已出现 token 正 logit 除以惩罚系数、负 logit 乘以惩罚系数）；
   - `temperature <= 1e-5` 时走确定性 `argmax`；否则缩放后执行最大值平移的数值稳定 Softmax，排序截断至累积概率 `top_p`（Nucleus Sampling）并重归一化，由确定性 **SplitMix64** PRNG 抽取下一个 token ID。
3. **`run_autoregressive_kv_decode_loop(lm_onnx_path, initial_step_inputs, token_input_name, embed_onnx_path, cfg)`**：
   - 通过 `inspect_onnx_model_io` 自动发现并按层号配对全部 `past_key_values.*` 输入与 `present.*` 输出，首步自动构造零长度 KV-Cache 张量；
   - 每步解码后将 `present.*` 接力写回下步 `past_key_values.*`，动态增长 `attention_mask` 并单步递增 `position_ids` / `cache_position`；支持可选 `embed_onnx_path` 将单步新 token 实时映射为 `inputs_embeds`；遇 `eos_token_id` 或 `max_new_tokens` 安全终止并返回 `AutoregressiveLoopResult`（`generated_tokens`, `steps_executed`, `stopped_by_eos`）。

### 5.2 Pocket TTS 8 步 Flow-Matching Euler ODE

`try_run_pocket_tts_onnx` 完整串联 3 阶段轻量化零样本语音管线：
- **Stage 1（`mimi_encoder.onnx`）**：从参考干声提取声学条件潜变量；
- **Stage 2（`flow_lm_main.onnx` 8 步 Euler ODE）**：初始化标准潜空间噪声状态 $x_0$，沿时间步 $t_k = k / 8$（$k = 0 \dots 7$，步长 $\Delta t = 1/8$）调用速度场网络预测 $v_t = f_\theta(x_t, t_k, c, \text{state})$ 并迭代更新 $x_{k+1} = x_k + \Delta t \cdot v_t$，同时跨步透传 `past_key_values` / `state` 状态张量；
- **Stage 3（`mimi_decoder.onnx`）**：将潜码解码为波形并经 Sinc 升采样与响度校准原子落盘 48kHz 立体声 WAV；缺权重时同样 100% 无缝回退至 SAPI5 + YIN F0 / LPC 克隆管线。

---

## 六、金字塔 ZNCC 跨帧自动追点与 `evaluate_points_at` 渲染缓存

### 6.1 稀疏点轨数据契约与线性插值求值（`native/core`）

在 [types.hpp](../../native/core/include/directcut/types.hpp)、`room_io.cpp` 与 `editor_model.hpp/.cpp` 中扩展稀疏数据结构（完全向后兼容既有静态点位工程）：

- 新增 `MatteTrackKeyframe { double time = 0.0; double x = 0.5; double y = 0.5; }` 与 `InteractiveMattePointTrack { bool positive = true; std::vector<MatteTrackKeyframe> keyframes; }`；
- `InteractiveMatteConfig` 新增稀疏字段 `std::vector<InteractiveMattePointTrack> point_tracks`，并升级核心方法：
  - `has_point_tracks()`：判定是否存在至少一条非空轨迹；
  - `is_active()`：`enabled && (!points.empty() || has_point_tracks())`；
  - `evaluate_points_at(double clip_local_sec)`：对每条轨迹按 `time` 二分查找所在区间做精确线性插值（超出首尾关键帧时间自动钳位至边界值）；当 `point_tracks` 为空时零开销直接返回静态 `points`。
- `room_io.cpp` 仅在 `point_tracks` 非空时写出 `"pointTracks"`（反序列化兼容 `"pointTracks"` / `"point_tracks"`，强制按时间排序并钳位坐标至 `[0, 1]`）；`EditorModel::set_interactive_matte_point_tracks(...)` 纳入 200 步 Undo/Redo 快照栈。

### 6.2 2 级金字塔 ZNCC + 3×3 抛物线亚像素追点器（`native/ai`）

实现位于 [slimsam_segmenter.hpp](../../native/ai/include/directcut/slimsam_segmenter.hpp) 与 [slimsam_segmenter.cpp](../../native/ai/src/slimsam_segmenter.cpp)，导出 `track_interactive_matte_points(project, clip, decoders, sample_step_sec=0.25, window_radius=0.08)` 与纯内存帧序列版 `track_interactive_matte_points_frames(frames, initial_points, window_radius=0.08)`：

1. **自适应通道与扩窗模板**：同时感知亮度与色度对比，自动放大弱纹理区域模板窗，防止在纯色主体内部或红绿等亮度色块上失锁；
2. **2 级金字塔粗到精 ZNCC 匹配**：先在 1/2 降采样粗层级全局搜索局部搜索窗（`window_radius`），锁定候选峰值后再于全分辨率精细层小邻域精配零均值归一化互相关（ZNCC），大幅压缩计算量；
3. **3×3 抛物线亚像素峰值精修**：对相关面峰值及其 8 邻域做二次曲面抛物线插值，消除整像素量化抖动；
4. **置信度阻尼与首帧锚点抗漂移**：当某帧 ZNCC 置信度 `< 0.35` 时施加位移阻尼防止遮挡/剧烈运动飞点，并按比例混合首帧初始模板特征抑制长片段累积漂移；全部输出轨迹按时间升序排列且坐标严格钳位在 `[0.01, 0.99]`。

### 6.3 媒体层 `evaluate_points_at` 渲染缓存与前端 rAF 叠层跟随

- **预览与导出统一求值（[media_exporter.cpp](../../native/media/src/media_exporter.cpp)）**：在 `build_project_layers` 中，一旦 `c.interactive_matte->has_point_tracks()` 为真，即以片段局部时间 `clip_local_sec = std::max(0.0, time_sec - c.start)` 调用 `evaluate_points_at(clip_local_sec)`，构造当帧 `eval_cfg`（写入动态插值点并清空 `point_tracks`）送入 `get_or_compute_interactive_matted_rgba`。
- **64 帧 LRU 缓存与导出快路径防护**：复用 `make_interactive_matte_cache_key`（按 `1e-5` 归一化精度哈希点位坐标）命中 64 帧 LRU 缓存，并将派生 `imkey` 写入 `layer.src_cache_key`——静态点位保持零重算直通，动态追踪点移动时确保导出静态快路径 `layers_semantically_equal` 精准感知变化，绝不误复用旧帧。
- **异步 MCP/N-API 与桌面端跟随**：MCP `#96 interactive_matte(action:"track_points")` 经 `MuUnlockGuard` 无锁执行追点（避免阻塞主线程渲染），N-API 导出后台线程版 `trackInteractiveMattePointsAsync`；桌面端 [project.ts](../../apps/desktop/src/renderer/src/types/project.ts) 1:1 复刻 `evaluateInteractiveMattePointsAt`，[ViewerOverlay.tsx](../../apps/desktop/src/renderer/src/components/ViewerOverlay.tsx) 通过轻量 `requestAnimationFrame` 播放头跟随实时渲染绿色 `+` / 红色 `-` 动态追点标记。

---

## 七、首批 4 个声明式双纹理转场包、`TransitionPkgUniforms` 80B ABI 与 SDR/HDR16F 双通管线

### 7.1 开放声明式转场包规范与首批 4 个双纹理转场包（总数 8 → 12 包 / 16 → 28 夹具）

Wave 7 将 Wave 6 的开放包体系从单纹理视频/音频特效正式扩展至 `kind = "transition"` 双纹理转场（`format = 2`），首批在 `resources/fx-packages/` 交付 4 个电影级声明式转场包（每包均自带 `effect.toml` + `effect.wgsl` + `fixtures.toml` 含 `start_edge=0.0` / `midpoint=0.5` / `end_edge=1.0` 3 组确定性夹具，全库夹具总数由 **16 → 28**）：

| 序号 | 包 ID（`resources/fx-packages/<id>/`） | 中文名 / 类别 | 动态参数（`slot 0..2`，范围与默认值） | 夹具数 |
| :---: | :--- | :--- | :--- | :---: |
| 9 | `directcut.trans-glitch-slice` | 故障切片位移转场 (`glitch`) | `slices` (`4..32`, def `14`)、`jitter` (`0..1`, def `0.45`)、`rgb_split` (`0..1`, def `0.55`) | 3 |
| 10 | `directcut.trans-radial-wipe` | 时钟径向扫描光边转场 (`wipe`) | `softness` (`0.01..0.4`, def `0.08`)、`angle_offset` (`0..360°`, def `0`)、`clockwise` (`0/1`, def `1`) | 3 |
| 11 | `directcut.trans-ink-bleed` | 水墨晕染有机溶解转场 (`stylize`) | `scale` (`2..16`, def `6.0`)、`edge_darkness` (`0..1`, def `0.5`)、`softness` (`0.02..0.3`, def `0.12`) | 3 |
| 12 | `directcut.trans-chromatic-zoom` | 高速径向变焦色散转场 (`optics`) | `zoom_strength` (`0.05..0.8`, def `0.35`)、`chroma_shift` (`0..1`, def `0.5`)、`vignette` (`0..1`, def `0.3`) | 3 |

### 7.2 80B `TransitionPkgUniforms` ABI 与 `@group(0)` 4 绑定契约

全部声明式双纹理转场包共享严格对齐的渲染管线 ABI（`alignas(16)`, `static_assert(sizeof(TransitionPkgUniforms) == 80)`，`TransitionPkgPrep` 96B 零填充对齐）：

- **绑定组 `@group(0)`**：
  - `@binding(0) var tex_a : texture_2d<f32>`（出画层 / 底层画布纹理 A）
  - `@binding(1) var tex_b : texture_2d<f32>`（入画层完整渲染纹理 B）
  - `@binding(2) var src_samp : sampler`（Filtering 线性采样器）
  - `@binding(3) var<uniform> u : TransitionPkgUniforms`
- **边界恒等与 Naga 合规铁律**：全量使用 `textureSampleLevel(..., 0.0)` 规避非一致控制流校验错误；严格约束 `progress <= 0.0001` 恒等输出 `tex_a`、`progress >= 0.9999` 恒等输出 `tex_b`。

| 字节偏移 | WGSL 字段 | C++ 字段 | 语义说明 |
| :--- | :--- | :--- | :--- |
| `0..7` | `resolution : vec2<f32>` | `res_x, res_y` | 目标渲染画布像素宽高 |
| `8..11` | `progress : f32` | `progress` | 转场进度 `0.0..1.0`（两端严格恒等 `tex_a` / `tex_b`） |
| `12..15` | `time : f32` | `time` | 转场实时时间戳（秒，驱动动态故障/噪点演进） |
| `16..79` | `p0, p1, p2, p3 : vec4<f32>` | `float p[16]` | 16 个自定义浮点槽位，映射 `[[param]].slot = 0..15` |

### 7.3 `WgpuCompositor` 双通动态管线与 `media_exporter.cpp` 双路径无损透传

实现贯穿 [fx_package_loader.cpp](../../native/gpu/src/fx_package_loader.cpp)、[gpu_compositor.hpp](../../native/gpu/include/directcut/gpu_compositor.hpp)、[wgpu_compositor.cpp](../../native/gpu/src/wgpu_compositor.cpp) 与 [media_exporter.cpp](../../native/media/src/media_exporter.cpp)：

```mermaid
flowchart LR
    A["当前底层画布 tex_a (出画层完整无损)"] --> PASS["Transition Package RenderPass (@group(0) 4 绑定)"]
    L["入画层完整画面 (bg_fill/shadow/FSR1/FX/transform/grade/masks)"] --> TB["独立离屏缓冲 trans_b / trans16_b"]
    TB --> PASS
    PASS -- "SDR compose_frame_into (rgba8)" --> OUT1["Ping-Pong 目标纹理 (SDR)"]
    PASS -- "HDR16F compose_frame_rgba16f (rgba16f)" --> OUT2["Ping-Pong 目标纹理 (HDR16F)"]
    PASS -. "坏 WGSL / 编译失败 (WGPUErrorFilter_Validation)" .-> FB["自动回退内置 Dissolve (零崩溃零黑屏)"]
```

1. **`FxPackageRegistry` 安全门禁与双图夹具回归**：
   - 严格校验 `effect.wgsl <= 512 KB`、无 NUL、含 `vs_main` / `fs_main` 及 `tex_a` / `tex_b` 声明、`slot ∈ [0, 15]` 去重与 `min <= default <= max`；
   - `run_fx_package_fixtures` 对 `kind == "transition"` 构造差异显著的 128×128 确定性双图（图 A 暖红棋盘格 + 图 B 冷蓝彩条），调用 `WgpuCompositor::apply_transition_package_rgba_for_test` 校验 `p=0.0` 恒等图 A、`p=1.0` 恒等图 B 及 `0 < p < 1` 对双图均具显著像素差异。
2. **SDR 与 HDR16F 双通管线隔离**：
   - `CompositeLayer` 新增 `transition_package_id` 与 `transition_package_params`；
   - `WgpuCompositor` 维护 `transition_pkg_pipelines` 缓存（键 `pkg_id + "#" + fnv1a(wgsl) + "#" + ("rgba16f"|"rgba8")`），随 `FxPackageRegistry::generation()` 自动释放重建并在 `~Impl()` / `release_cached_resources()` / `purge_transient_pools()` 完整回收 `trans_b_*` / `trans16_b_*` 离屏纹理；
   - 编译隔离严守 Wave 6 铁律：**仅使用 `WGPUErrorFilter_Validation` + `uncapturedErrorCallbackInfo`**（绝不触碰会导致 `wgpu-native` Rust panic 的 `WGPUErrorFilter_Internal`）；坏着色器标记 `failed = true` 并透明降级为内置 `Dissolve`。
3. **媒体层双路径透传与多重防误伤守卫**：
   - **路径 1（片段自带 `c.transition_in`）** 与 **路径 2（独立可移动 `ClipKind::Transition`）** 全量支持 `package_id` / `params` 透传（独立转场剪辑优先级高于片段 `transition_in`），同时兼容相邻双片接缝过渡与单片段独立入/退画（尾段以 `trans_prog = 1.0 - p` 实现从 `tex_b` 退回底层画布 `tex_a`）；
   - **出画层完整性与防冻结守卫**：下游接缝检测到 `package_id` 时，出画片段仅延长 `eff_end = std::max(eff_end, t1)` 而不施加 `DipToBlack` 淡出或内置变形，确保 `tex_a` 100% 完整；入画层 `transition_active = true` 自动绕过 GPU 遮挡剔除；`layers_semantically_equal` 对非空 `transition_package_id` 直接返回 `false` 防止静态导出快路径冻结；`text_behind` 前景三明治副本清空转场包字段防二次盖字；单纹理 `fx_stack` 严格过滤 `kind == "audio" || kind == "transition"` 杜绝误混入。

---

## 八、全 97 工具 100% SSOT 自动生成与全栈控制面收敛

### 8.1 `mcp_schemas.cpp` 从 1,355 行瘦身至 108 行（100% SSOT 全驱动）

Wave 6 虽已建立 [schemas/mcp-tools.ssot.json](../../schemas/mcp-tools.ssot.json)（`version = "1.5.0"`, `total = 97`），但旧版 93 个工具在 `mcp_schemas.cpp` 中仍保留大量手写 `make_tool(...)` 样板代码。Wave 7 彻底完成最后一块工程化拼图，将全量 97 个工具全部迁入 SSOT 零漂移代码生成：

- **SSOT Schema 扩展（最新 `sha256 = 81845e9a4a8798057b6ab9f35d846a2c4151091f3bec83d357f1563ef7ab4331`）**：
  - `#66 model_manager`：增补 `action: "set_ep" | "download_bundle"` 与 `execution_provider: "auto" | "directml" | "cuda" | "cpu"`；
  - `#96 interactive_matte`：增补 `action: "track_points"` 与 `sample_step_sec`、`window_radius`、`point_tracks`；
  - `#22 set_transition`（`required` 放宽为 `["clip_id"]` 以兼容仅传 `package_id`）与 `#86 manage_transition_clip`：双双增补 `package_id` 与 `params`；
  - `#97 manage_fx_packages`：全面覆盖 12 包（`transition_count=4`），`apply` 对 `kind == "transition"` 自动路由至 `set_transition_clip_package` / `set_clip_transition_package`。
- **防 MSVC C2026 硬守卫生成架构（[scripts/codegen-mcp-schema.mjs](../../scripts/codegen-mcp-schema.mjs)）**：
  - 在 [mcp_generated_catalog.hpp](../../native/mcp/include/directcut/mcp_generated_catalog.hpp) 中完整保留所有旧符号兼容的同时，生成 `kSsotAllToolDefinitionJsons`（97 项独立 `R"DC_SSOT(...)DC_SSOT"` 原始字面量）、`get_ssot_tool_definition_json(size_t)` 与 `find_ssot_tool_definition_json(std::string_view)`；
  - 内置单串 `< 8,000 B` 生成期硬守卫（当前全库最大单工具 JSON 为 `set_captions` 的 **`4,507 B`**，远低于 MSVC C2026 的 `16,380 B` 字符串字面量上限）；
  - [mcp_schemas.cpp](../../native/mcp/src/mcp_schemas.cpp) 由 **1,355 行**彻底瘦身至 **108 行**（有效代码主体约 **105 行**，净删超过 1,247 行手写冗余），`build_mcp_tool_schemas()` 改为一次静态缓存遍历 `mcp_ssot::kSsotAllToolDefinitionJsons` 反序列化全部 97 个工具定义；
  - `--check --strict-cpp` 门禁新增 `ssot_full_driven=true` 强识别与注释隔离校验，确保后续任何工具变更必须且只能通过 `schemas/mcp-tools.ssot.json` 单点演进。

### 8.2 Node-API、IPC 与桌面端交互面契约

- **Node-API（[native/addon/src/addon.cpp](../../native/addon/src/addon.cpp)）**：新增导出 `getOnnxRuntimeStatus()`、`setOnnxExecutionProvider(pref)` 与后台异步 `trackInteractiveMattePointsAsync(clipId, optsJson?)`（工作线程完成后原子回写 `st.project` / `st.mcp`），同步更新 `listFxPackages` 返回全 12 包与 `transitionCount`。
- **Electron IPC & React 桌面端（`apps/desktop/`）**：
  - 注册并暴露 `onnx:get-status`、`onnx:set-ep`、`interactive-matte:track-points` 三条 IPC 通道；
  - **跨帧追点交互**：`InspectorEffects.tsx`（`interactive-matte-track-btn`、`interactive-matte-track-badge`、`interactive-matte-clear-tracks-btn`）联动 `ViewerOverlay.tsx`（`viewer-matte-tracked-badge`、`interactive-matte-tracked-pin-<idx>`）；
  - **扩展转场包画廊与检查器**：`ResourceDockPane.tsx` 渲染「✨ 扩展转场包」4 包画廊（`transition-packages-section`、`transition-package-card-<id>`），`InspectorPane.tsx` 与 `InspectorTransitionClip.tsx` 渲染动态参数滑块（`transition-pkg-params-<id>`、`transition-pkg-param-<id>-<paramId>`、`transition-out-pkg-params-<id>`）；
  - **ONNX GPU 加速与 Bundle 管理**：`SettingsModal.tsx` 顶部呈现「⚡ ONNX 推理硬件加速」EP 徽章与切换下拉（`onnx-ep-badge`、`onnx-ep-select`）及全部 4 个多文件包徽章（`model-bundle-badge-<id>`）。
