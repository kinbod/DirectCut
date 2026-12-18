# 12 · DirectCut Wave 6 神经语音、Spleeter、交互抠图、声明式特效包与 SSOT 架构设计

> **适用范围**：DirectCut 纯剪辑核心引擎与桌面端（`.room` / `.dcut` 稀疏双向无损兼容，MCP 工具面扩展至 **97/97**，SSOT 协议版本 `1.5.0`，SHA-256 `aac90ae4fbba...`，全部神经网络模型维持 **0 捆绑按需加载 + 纯 C++20 确定性回退**）

---

## 一、总体架构与四大演进点总览

DirectCut Wave 6 围绕「本地离线多模态神经引擎升级、开放式无代码特效生态、全栈协议零漂移工程化」三大主线，在不引入任何外部强绑定服务且保持安装包零模型捆绑的前提下，跨越 `core` / `gpu` / `audio` / `media` / `ai` / `mcp` / `addon` / `cli`、`resources/fx-packages/`、`schemas/` 与 Electron + React 前端全栈落地了 **四大核心演进能力 + 统一底座与 SSOT 工程治理**：

| 演进模块 | 核心能力 | 原生引擎层（C++20） | 协议、扩展与前端层（MCP / N-API / UI） |
| :--- | :--- | :--- | :--- |
| **公共底座** | **通用多张量 ONNX / FP16 推理与 8 槽 LRU 会话池** | `onnx_runtime_runner.cpp`（IEEE-754 FP16 精确互转、5 种 `OnnxDType`、`run_onnx_session_multi`、`inspect_onnx_model_io`、8 槽 LRU） | `resolve_installed_model_path` 三级探测链，共享 `registry.json` |
| **演进点 1** | **本地神经 TTS（Kokoro 82M G2P）与零样本克隆（Chatterbox / Pocket）** | `neural_tts.hpp/.cpp`（114-token IPA G2P、54 音色、24k→48k Half-Band Sinc、Chatterbox/Pocket 路由）+ `speech_synthesizer.cpp` 注入回退 | 升级 `#93 generate_speech`（`engine` 参数），`ResourceDockPane.tsx` 引擎选择器与回退状态条 |
| **演进点 2** | **Spleeter 2-stems FP16 神经人声分离** | `spleeter_separator.hpp/.cpp`（32-tap Sinc 48k↔44.1k、4096-FFT COLA STFT/ISTFT、双 U-Net + 残差守恒高频回加）+ `audio_mastering.cpp` / `audio_mixer.cpp` | 升级 `#92 separate_vocals`（`stem_engine` 参数），`InspectorPane.tsx` 分离引擎选择器 |
| **演进点 3** | **SlimSAM-77 交互式点选任意物体分割与 OKLab Geodesic 回退** | `slimsam_segmenter.hpp/.cpp`（16 帧 LRU 嵌入缓存 + OKLab 多源 Dijkstra 测地距离回退）+ `media_exporter.cpp`（64 帧 LRU Alpha 合成） | 新增 `#96 interactive_matte`，`ViewerOverlay.tsx` 十字准星画布点选叠层与 `InspectorEffects.tsx` 面板 |
| **演进点 4** | **开放声明式特效包（WGSL + FFmpeg）与安全隔离管线** | `fx_package_loader.hpp/.cpp`（纯 C++20 TOML 解析、安全门禁、16 夹具回归）+ `wgpu_compositor.cpp`（80B Uniform 动态 WGSL 管线安全隔离）+ `media_exporter.cpp`（FFmpeg 音频链） | 新增 `#97 manage_fx_packages`、首批 8 个声明式包（6 视觉 + 2 音频）、3 个 N-API 导出、`ResourceDockPane.tsx` 画廊与动态参数滑块 |
| **工程治理** | **97 工具 SSOT Schema 零漂移代码生成** | `schemas/mcp-tools.ssot.json` → `scripts/codegen-mcp-schema.mjs` → `mcp_generated_catalog.hpp` & `mcpGeneratedCatalog.ts` | `mcp_schemas.cpp` 直接反序列化 SSOT 常量，`--check --strict-cpp` 与 `release.mjs --dry-run` 门禁守护 |

### 无循环依赖注入拓扑（Static DAG + Runtime Reverse Injection）

为严格杜绝 C++ 静态库间循环依赖（`directcut_audio` 与 `directcut_media` 严禁反向链接 `directcut_ai`），Wave 6 采用「**编译期严格单向分层 + 运行期无锁原子函数指针反向注入**」架构：

```mermaid
flowchart TD
    CORE["directcut_core (types, room_io, editor_model)"]
    GPU["directcut_gpu (fx_package_loader, wgpu_compositor)"]
    AUDIO["directcut_audio (audio_mastering, audio_mixer, speech_synthesizer)"]
    MEDIA["directcut_media (media_exporter, InteractiveMatteCache)"]
    AI["directcut_ai (onnx_runtime_runner, neural_tts, spleeter, slimsam, model_registry)"]
    MCP["directcut_mcp (97 tools, mcp_generated_catalog.hpp)"]
    ADDON["directcut_addon (Node-API) & directcut-cli"]
    DESKTOP["apps/desktop (Electron Main / Preload / React Renderer)"]

    GPU --> CORE
    AUDIO --> CORE
    MEDIA --> CORE
    MEDIA --> GPU
    MEDIA --> AUDIO
    AI --> CORE
    AI --> AUDIO
    AI --> MEDIA
    MCP --> AI
    MCP --> MEDIA
    MCP --> GPU
    ADDON --> MCP
    ADDON --> AI
    DESKTOP --> ADDON

    AI -. "register_neural_stem_separator(&run_spleeter_2stems_48k)" .-> AUDIO
    AI -. "register_neural_tts_provider(&run_neural_tts_synthesize, &list_kokoro_voices)" .-> AUDIO
    AI -. "register_interactive_matte_provider(&compute_interactive_matte_alpha)" .-> MEDIA
```

- **启动自动注册闭环**：`register_wave6_ai_providers()` 在 [ai_engine.hpp](../../native/ai/include/directcut/ai_engine.hpp) 中声明，既由 `video_enhance_stabilize.cpp` 的 `register_ai_media_providers()`（被 `register_ai_portrait_matte_provider()` 调用）自动触发，也在 `McpEngine` 构造、`addon.cpp` 初始化与 `directcut-cli` 入口处显式幂等调用，确保任意进程形态（Electron 桌面端、无头 CLI、独立 MCP 服务）下 3 条神经注入回调均在首次推理前就位。
- **底层零耦合回退**：若宿主未注册回调、未安装 `onnxruntime.dll` 或模型文件缺失，底层 `audio` / `media` 模块天然走确定性 C++20 算法路径，零崩溃且不泄漏任何未初始化状态。

---

## 二、核心稀疏数据契约与通用多张量 ONNX/FP16 底座（`native/core` & `native/ai`）

### 2.1 `.room` / `.dcut` 稀疏序列化契约（`native/core`）

在 [types.hpp](../../native/core/include/directcut/types.hpp)、`room_io.cpp` 与 `editor_model.hpp/.cpp` 中延续稀疏序列化原则（仅偏离默认值时写出 JSON，保持老工程 100% 向前/向后无损兼容）：

- **交互式点选抠图（`InteractiveMatteConfig`）**：
  - `MattePointPrompt { double x = 0.5; double y = 0.5; bool positive = true; }`；
  - `InteractiveMatteConfig { bool enabled = false; std::vector<MattePointPrompt> points; double feather = 8.0; double erode = 0.0; bool invert = false; std::string engine = "auto"; }`（合法引擎枚举：`auto | slimsam | geodesic`）；
  - `Clip::interactive_matte`（`std::optional<InteractiveMatteConfig>`）仅在 `enabled || !points.empty()` 时写出 `"interactiveMatte"`，解析同时兼容 `"interactiveMatte"` 与 `"interactive_matte"`，并接入 `extract_unknown` 透传与 `sanitize` 边界钳位。
- **声明式特效包标识（`ClipFxItem`）**：
  - 新增 `is_valid_package_token`、`is_package_kind`（识别 `"directcut.<slug>"` 与 `"pkg:<id>"` 命名空间）及 `is_built_in_kind`；`is_known_kind(k)` 扩展为 `is_built_in_kind(k) || is_package_kind(k)`；`room_io.cpp` 往返保留完整动态 `params` 映射（自动过滤 NaN/Inf 非有限值）。
- **人声分离引擎选择（`VoiceIsolation::stem_engine`）**：
  - 新增 `std::optional<std::string> stem_engine` 及 `is_valid_stem_engine`（`auto | spleeter | dsp`），仅非空且 `!= "auto"` 时写出 `"stemEngine"`，解析兼容 `"stemEngine"` / `"stem_engine"`。
- **`EditorModel` Undo/Redo 安全事务方法**：
  - 新增 `set_clip_interactive_matte`、`add_interactive_matte_point`（双重载）、`remove_interactive_matte_point`、`clear_interactive_matte`、`set_clip_voice_stem_engine` 与 `upsert_clip_fx_package`，全部纳入 200 步快照栈与单调同步版本守卫。

### 2.2 通用多张量 ONNX / FP16 推理底座与 8 槽 LRU 会话池（`native/ai`）

为同时承载 Spleeter FP16 双 U-Net、Kokoro `Int64 + Float32` 多输入 TTS、Chatterbox/Pocket 多阶段克隆及 SlimSAM-77 双阶段编码/解码网络，[ai_engine.hpp](../../native/ai/include/directcut/ai_engine.hpp) 与 `onnx_runtime_runner.cpp` 将原有单浮点的 ORT 封装升级为通用多张量推理底座：

1. **精确 IEEE-754 FP16 编解码**：实现纯 C++20 `float32_to_fp16(float)` 与 `fp16_to_float32(uint16_t)`，严格遵循 round-to-nearest-even 舍入规则，完整覆盖 `±0`、次正规数（subnormals）、正规数、`±Inf` 与 `NaN`，无需额外 SIMD/半精度第三方库。
2. **多数据类型统一张量容器**：
   - `enum class OnnxDType { Float32, Float16, Int64, Int32, UInt8 }`；
   - `struct OnnxTensorData` 封装张量 `name`、`dtype`、`shape` 及对应强类型缓冲（`f32`/`f16`/`i64`/`i32`/`u8`）；
   - `run_onnx_session_multi(...)` 支持任意多输入/多输出与动态维度推理，`output_names` 为空时自动拉取模型全部输出，并兼容 `Float16` 自动解码及 `BOOL`/`DOUBLE` 输出安全映射；既有 `execute_session_float_inputs` 同步兼容 `Float16` 输出。
3. **8 槽 LRU `OrtSession` 会话池与自检接口**：
   - `OrtRuntimeEngine` 维护最多 **8 个**常驻 `OrtSession`（按规范化 `model_path` + `media_file_stamp_key` 文件 `mtime/size` 指纹复合索引），避免多模型交替推理（如 SlimSAM Encoder+Decoder 与 Spleeter Vocals+Accompaniment 并行使用）时反复冷加载模型；
   - 淘汰与 `clear_onnx_session_cache()` 均先将句柄移出缓存表再在互斥锁外释放，杜绝死锁与长持锁阻塞；
   - `inspect_onnx_model_io(model_path)` 复用会话池反射提取输入/输出张量名与维度形状，驱动下游模型自动适配不同导出版本的张量签名。
4. **三级模型路径探测链（`resolve_installed_model_path`）**：
   - 按优先级依次检索：`DIRECTCUT_MODELS_DIR` 环境变量目录 → `%APPDATA%/DirectCut/models/model_registry.json` 与 `<ai_cache_root>/Models/registry.json` 已安装注册条目 → 本地工作目录 `models/`，确保 CLI、独立 MCP 与 Electron 桌面端模型路径 100% 互通。

---

## 三、本地神经语音合成与零样本克隆（Kokoro 82M / Chatterbox / Pocket）

实现位于 [neural_tts.hpp](../../native/ai/include/directcut/neural_tts.hpp)、`neural_tts.cpp` 及 `native/audio/src/speech_synthesizer.cpp`。

### 3.1 Kokoro 82M v1.0 纯 C++20 多语种 G2P 与 54 音色合成管线
1. **官方 114-token IPA 词表与确定性 G2P（`kokoro_text_to_tokens`）**：
   - 内置 Kokoro v1.0 官方 114-token IPA 词表，零 Python/espeak-ng 外部依赖；
   - 按 `language`（覆盖 `en-US`, `en-GB`, `zh-CN`, `ja-JP`, `es-ES`, `fr-FR`, `hi-IN`, `it-IT`, `pt-BR` 共 9 大语区）执行文本归一化、数字/标点展开与字素到音素转换（英文词典+规则、中文常用汉字+拼音声调映射、日文平/片假名+拗音/促音/长音规则、欧语与印地语规则）；
   - 输出序列首尾严格包裹 `0`（PAD）Token，并上限截断在 `<= 510` tokens 以匹配 Kokoro 上下文窗口。
2. **54 音色目录与多格式风格向量解析（`list_kokoro_voices`）**：
   - 内置全部 54 个 Kokoro v1.0 官方多语种音色元数据（如 `af_heart`、`zf_xiaoxiao`、`jf_alpha` 等）；
   - 风格嵌入加载器统一兼容原始扁平 float32 `voices.bin`、NumPy `.npy` 以及未压缩 STORE `.npz` 归档，按 `voice_id` 与 token 长度索引对应 256 维风格向量。
3. **动态签名推理与广播级母带输出**：
   - 经 `inspect_onnx_model_io` 自动适配 `tokens`/`input_ids`、`style`、`speed` 输入签名，产出 24kHz 单声道神经波形；
   - 经 **16-tap Half-Band Sinc** 滤波器精准升采样至 **48kHz 立体声**，完成 `-14 LUFS` 广播响度校准后由 `write_wav_pcm16_atomic` 原子落盘。

### 3.2 Chatterbox Turbo & Pocket TTS 零样本克隆路由与透明回退
- **零样本克隆路由**：当 `req.engine` 指定 `chatterbox` / `pocket` 或 `auto` 伴随 `clone_ref_audio_path`（3–15s 参考干声）且对应模型已安装时，分别路由至 **Chatterbox Turbo 4 模型 ONNX 管线**（`speech_encoder` + 语言模型 + 声码器）或轻量 CPU 友好的 **Pocket TTS 3 模型 ONNX 管线**。
- **注入与优雅降级（`speech_synthesizer.cpp`）**：
  - `speech_synthesizer.hpp` 导出 `NeuralTtsSynthesizeFn`、`NeuralTtsListVoicesFn` 及原子注册接口 `register_neural_tts_provider` / `has_neural_tts_provider`；
  - `list_tts_voices()` 按「神经音色（Kokoro 54 款）→ Windows SAPI5 → 外部 Kokoro env → 内建 `formant_fallback`」顺序聚合，并按 `id` 全局去重；
  - `synthesize_speech()` 在 `engine != "sapi5"` 且已注册神经提供方时优先调用 `run_neural_tts_synthesize`；若模型缺失或 `onnxruntime.dll` 不可用，置 `*out_model_missing = true` 并将可读原因写入 `result.backend_note`（例如 `fallback_sapi5: kokoro-82m-v1.0 not installed`），透明回退至既有 **Windows SAPI5 + YIN F0 / 16 阶 Levinson-Durbin LPC 克隆管线**，保障任何机器开箱必出高质量 48kHz WAV。

---

## 四、Spleeter 2-stems FP16 神经人声分离（4096-FFT STFT + 双 U-Net + 残差守恒）

实现位于 [spleeter_separator.hpp](../../native/ai/include/directcut/spleeter_separator.hpp)、`spleeter_separator.cpp`、`native/audio/src/audio_mastering.cpp` 与 `audio_mixer.cpp`。

### 4.1 零外部 FFT 依赖的高保真神经分离全链路（`run_spleeter_2stems_48k`）

```mermaid
flowchart LR
    IN["48kHz Stereo PCM"] --> RS1["32-tap Blackman-Harris Polyphase Sinc (48k -> 44.1k)"]
    RS1 --> STFT["4096-FFT / 1024-hop Periodic Hann STFT (Reflection Pad)"]
    STFT --> CHUNK["1024 Low-Freq Bins x 512 Frames (Hop 448 + 64 Cosine Crossfade)"]
    CHUNK --> UNET["Dual FP16/FP32 U-Net ONNX (Vocals + Accompaniment)"]
    UNET --> WIENER["Smooth Wiener Soft Ratio Mask + Original Complex Phase"]
    WIENER --> ISTFT["Strict COLA Normalized ISTFT"]
    ISTFT --> RS2["32-tap Polyphase Sinc (44.1k -> 48k, Exact Frame Count)"]
    RS2 --> VOC["vocals_48k"]
    IN --> RES["Energy-Conserving Residual: rest = orig - vocals"]
    VOC --> RES
    RES --> ACC["accompaniment_48k (Preserves >11kHz Air)"]
```

1. **精确保帧数多相重采样**：采用 **32-tap Blackman-Harris 窗 Polyphase Sinc** 滤波器在 `48000 Hz ↔ 44100 Hz` 间双向带限重采样，并严格锁齐输出总帧数与原始输入一致，杜绝音画漂移。
2. **纯 C++20 4096-FFT / 1024-hop 严格 COLA STFT/ISTFT**：手写 radix-2 Cooley-Tukey 复数 FFT 与周期 Hann 窗（居中反射填充边界），ISTFT 逐样本除以重叠窗平方和实现严格 COLA（Constant Overlap-Add）归一化；内置 `spleeter_stft_roundtrip_error(16384)` 实测重构误差达 `0.000000`（远优于 `1e-4` 门限）。
3. **分块滑窗与双 U-Net 自适应推理**：截取 Spleeter 标准的低频 `1024` 频点（`0..~11kHz`）按 `512` 帧分块（`448` 步进 + `64` 帧余弦交叉淡化消除块边界咔嗒声）；经 `inspect_onnx_model_io` 自动探测 `[B, 2, T, F]` / `[B, T, F, 2]` 布局及 FP16/FP32 精度，并行/顺序执行 `spleeter-2stems-vocals.fp16.onnx` 与 `spleeter-2stems-accompaniment.fp16.onnx`。
4. **平滑 Wiener 软掩码与残差守恒高频回加**：根据双 U-Net 幅度谱构造平滑 Wiener 软比值掩码，乘回原始复数谱保留精确相位后经 ISTFT 与回采样得 `vocals_48k`；伴奏轨强制由严格能量守恒残差公式求得：
   $$\text{rest}_{48\text{k}}[i] = \text{original}_{48\text{k}}[i] - \text{vocals}_{48\text{k}}[i]$$
   误差 `< 1e-6`，在避免频谱空洞的同时 100% 完整保留 `>11kHz` 镲片空气感与高频泛音。

### 4.2 引擎注入、缓存命名空间隔离与混音器联动
- `audio_mastering.hpp` 导出 `NeuralStemSeparatorFn`、`register_neural_stem_separator`、`has_neural_stem_separator`，扩展 `VoiceIsolationStems::backend_used`、`VoiceEnhanceOptions::stem_engine` 与 `export_separated_stems(..., stem_engine)`。
- **防串味三命名空间缓存**：`build_voice_isolation_stems_ex` 在 `stem_engine != "dsp"` 且注册钩子可用时优先查询 `_spleeter` 磁盘缓存并原子落盘 `-voice.wav` / `-rest.wav` / `-backend.txt`；显式 `stem_engine == "dsp"` 使用独立 `_dsp` 命名空间，而 `auto` 触发 7 阶段 DSP 回退（`deepfilter_cli` / `native_7stage`）时向下兼容既有 `<key>-voice.wav`。
- `audio_mixer.cpp` 将 `clip.voice_isolation->stem_engine.value_or("auto")` 纳入 `voice_stems_cache_`、`voice_fx_cache_` 与 `stretched_cache_` 缓存键，并在 `set_project` / `register_pcm_asset` 时联动失效，保证切换 `auto / spleeter / dsp` 即时生效且导出与实时预览波形 100% 一致。

---

## 五、SlimSAM-77 交互式点选分割与画布点选 UI

实现贯穿 [slimsam_segmenter.hpp](../../native/ai/include/directcut/slimsam_segmenter.hpp)、`slimsam_segmenter.cpp`、`native/media/src/media_exporter.cpp` 与 `apps/desktop/src/renderer/`。

### 5.1 SlimSAM-77 双阶段 ONNX + 16 帧 LRU 嵌入缓存
- **Stage 1（Vision Encoder + 16 帧 LRU 缓存）**：将输入帧按长边 `1024px` 等比缩放、执行 ImageNet 均值/方差归一化并右下零填充至 `1024×1024`，送入 `slimsam-77-encoder.onnx` 提取 `image_embeddings`。编码结果存入线程安全 **16 帧 LRU 缓存**（键为 `(frame_uid, width, height, encoder_path)`），同一帧上连续增删前景/背景点时 **0ms 直接复用图像嵌入**，跳过编码器重算；模型增删或调用 `clear_slimsam_embedding_cache()` 时立即清空。
- **Stage 2（Prompt & Mask Decoder）**：将全部归一化点位 `(x, y, positive)` 映射至 `1024` 缩放坐标系，经 `inspect_onnx_model_io` 自适应 3D/4D `point_coords` / `input_points`、Float32/Int64 `point_labels` 及可选 `mask_input` / `has_mask_input` / `orig_im_size` 输入，送入 `slimsam-77-decoder.onnx` 推理多候选遮罩与 `iou_predictions`，择优取最高 IoU 分支裁去右下 padding 并经羽化/腐蚀/反相输出 8-bit Alpha。

### 5.2 零权重纯 C++20 OKLab Geodesic 测地距离分割回退
当 `cfg.engine == "geodesic"` 或未安装 SlimSAM-77 模型/ORT 时，`compute_interactive_matte_alpha` 自动无缝执行零依赖纯 C++20 交互分割管线：
1. **OKLab 感知均匀色度空间投影**：将画面降采样至长边 `<= 320px` 并逐像素转换至 Björn Ottosson **OKLab** 空间 $(L, a, b)$，消除 sRGB 欧氏距离在暗部/高饱和区域的感知畸变。
2. **多源 Dijkstra 8 邻域颜色-空间测地距离场**：以全部用户正点为前景源集 $S_+$、负点为背景源集 $S_-$ 运行 8 邻域加权 Dijkstra（边权融合 OKLab 色差梯度与空间步长）；若用户仅点了单个或多个正点而尚未标负点，算法自动在画面四周边框中挑选与正点颜色相似度最低的像素作为**虚拟背景锚点**，确保单点一击即可准确分离前景物体。
3. **精细边缘后处理**：由前景/背景测地距离比经 Sigmoid 映射生成连续软概率图，再依次复用 `detail::matte_fast_guided_filter_f32`（边缘导向保边滤波）→ `matte_separable_morph_f32`（`erode` 膨胀/收缩）→ `matte_separable_box_blur_f32`（`feather` 羽化）→ `invert` → `matte_resize_f32_bilinear_to_u8` 还原全分辨率 8-bit Alpha。

### 5.3 媒体层 64 帧 LRU 合成与桌面端画布点选 UI
- **预览与导出统一管线（`media_exporter.cpp`）**：通过 `register_interactive_matte_provider` 接入 `compute_interactive_matte_alpha`，建立线程安全 **64 帧 LRU `InteractiveMatteCache`**（缓存键：`frame_uid + width + height + hash(points, feather, erode, invert, engine) + epoch`，配合 `invalidate_interactive_matte_cache()`）。在预览与导出共享的 `build_project_layers(...)` 中，当 `clip.interactive_matte->is_active()` 时拷贝独立可写 RGBA 缓冲区并按 `(orig_a * matte_a + 127) / 255` 乘入 Alpha，同时生成派生 `src_cache_key` 避免污染 `DecoderPool` 共享源帧，天然与 `portrait_matte`、8 层多蒙版 SDF、混合模式、调色及特效栈叠加。
- **桌面端交互体验**：
  - `ViewerOverlay.tsx` 与 `PreviewStagePane.tsx` 渲染十字准星画布点选叠层（`interactive-matte-canvas`），支持左键添加绿色前景 `+` 点、右键（或切换模式按钮）添加红色背景 `-` 点，实时显示带序号圆点标记（`interactive-matte-pin-<idx>`）与点位胶囊列表删除；
  - `InspectorEffects.tsx` 提供启停开关、点选模式按钮、引擎下拉（`auto | slimsam | geodesic`）、羽化/腐蚀滑块与反相开关；`App.tsx` 绑定全局 `Escape` 退出点选模式并严格遵循 `localSyncSeqRef / syncedSeqRef` 防倒灌守卫。

---

## 六、声明式特效包（`effect.toml + effect.wgsl + fixtures.toml`）动态管线安全隔离与 FFmpeg 音频链

### 6.1 开放目录规范与首批 8 个示范特效包（`resources/fx-packages/`）

每个声明式特效包为独立文件夹，无需重新编译 C++ 即可被 DirectCut 热加载、展示参数 UI、执行确定性夹具回归并由 AI 通过 `#97 manage_fx_packages` 调度：

| 序号 | 包 ID（`resources/fx-packages/<id>/`） | 类型与格式 | 动态参数（`slot 0..2` / 占位符） | 夹具数（`fixtures.toml`） |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `directcut.crt-phosphor` | `video` (`format = 2`) | `scanlines`, `curvature`, `glow` | 2（`default`, `high_intensity`） |
| 2 | `directcut.cyber-bloom` | `video` (`format = 2`) | `threshold`, `radius`, `tint_mix` | 2 |
| 3 | `directcut.ink-wash` | `video` (`format = 2`) | `edge_strength`, `paper_warmth`, `wash_softness` | 2 |
| 4 | `directcut.prism-shift` | `video` (`format = 2`) | `dispersion`, `falloff`, `angle_deg` | 2 |
| 5 | `directcut.film-halation-pro` | `video` (`format = 2`) | `threshold`, `spread`, `red_warmth` | 2 |
| 6 | `directcut.vhs-tracking` | `video` (`format = 2`) | `tracking_jitter`, `chroma_bleed`, `noise_amount` | 2 |
| 7 | `directcut.underwater-audio` | `audio` (`format = 1`) | `depth`, `cutoff_hz`（FFmpeg `[ffmpeg].chain`） | 2 |
| 8 | `directcut.vinyl-crackle-audio` | `audio` (`format = 1`) | `warmth`, `drive`（FFmpeg `[ffmpeg].chain`） | 2 |

### 6.2 视觉包统一 WGSL ABI 与 80B `FxPkgUniforms` 内存布局

全部视觉包遵守固定渲染管线 ABI（`static_assert(sizeof(FxPkgUniforms) == 80 && sizeof(FxPkgUniforms) % 16 == 0)`）：
- **绑定组 `@group(0)`**：`@binding(0) var src_tex : texture_2d<f32>`（Float 2D）、`@binding(1) var src_samp : sampler`（Filtering）、`@binding(2) var<uniform> u : FxPkgUniforms`；
- **入口点约定**：必须提供全屏三角形顶点着色器 `@vertex fn vs_main(@builtin(vertex_index) vid : u32)` 与片元着色器 `@fragment fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32>`；强制采用 `textureSampleLevel(..., 0.0)` 规避非一致控制流导致的 Naga WGSL uniformity 校验失败，并在 `intensity <= 0.0001` 时严格恒等直通原像素。

| 字节偏移 | WGSL 字段 | C++ 字段 | 语义说明 |
| :--- | :--- | :--- | :--- |
| `0..7` | `resolution : vec2<f32>` | `res_x, res_y` | 目标渲染画布像素宽高 |
| `8..11` | `time : f32` | `time` | 片段局部时间（秒，供动画/扫描线驱动） |
| `12..15` | `intensity : f32` | `intensity` | 混合强度 `0.0..1.0`（`<= 0.0001` 严格恒等） |
| `16..79` | `p0, p1, p2, p3 : vec4<f32>` | `float p[16]` | 16 个自定义浮点槽位，精确映射 `effect.toml` 中 `[[param]].slot = 0..15` |

### 6.3 纯 C++20 加载器、安全校验与 `WgpuCompositor` 动态管线隔离

实现位于 [fx_package_loader.hpp](../../native/gpu/include/directcut/fx_package_loader.hpp)、`fx_package_loader.cpp` 与 `native/gpu/src/wgpu_compositor.cpp`：

1. **零依赖 TOML 解析与安全门禁（`FxPackageRegistry`）**：
   - 线程安全单例，每次 `discover_and_reload` 原子递增 `generation()`；默认按序扫描「当前模块目录 `get_current_module_dir()`（Windows `GetModuleHandleExW(FROM_ADDRESS)` / POSIX `dladdr`）向上最多 6 层 → 宿主可执行文件目录 `exe_dir` 向上最多 8 层（覆盖 pnpm 嵌套 `electron.exe` 6 层目录）→ 当前工作目录 `cwd` 循环向上最多 5 层（覆盖 `apps/desktop` 2 层嵌套）→ `%APPDATA%/DirectCut/fx-packages` → `DIRECTCUT_FX_PACKAGES_DIR`（支持 `;` 多目录）→ `extra_dirs`」；
   - **静态安全门禁**：严格校验 `ClipFxItem::is_valid_package_token(id)`、`effect.wgsl <= 512 KB` 且必须声明 `vs_main`/`fs_main`、安全相对路径禁 `..` 越权、`slot ∈ [0, 15]` 去重、`min <= default <= max`；音频滤镜模板实施字符白名单校验，严禁任何 Shell 注入字符及未声明/未闭合占位符。
2. **动态 WGSL 管线缓存与 ping-pong 混排**：
   - `WgpuCompositor` 维护 `unordered_map<std::string, PackagePipelineEntry>`，以 `package_id + "#" + fnv1a(wgsl_source)` 为键并监听 `FxPackageRegistry::generation()` 变更自动释放重建；`~Impl()` 完整释放全部 WebGPU 对象；
   - 为既有 `fx_tex_a` / `fx_tex_b` 增补 `WGPUTextureUsage_RenderAttachment`，使声明式 Render Pipeline 与既有 44 个 Compute Shader 特效共享同一条 ping-pong 链，在 SDR (`compose_frame_into`) 与 HDR16F (`compose_frame_rgba16f`) 双路径中按用户堆栈顺序无缝混排。
3. **第三方坏着色器安全隔离与 `wgpu-native` 错误域实践**：
   - `wgpuDeviceCreateShaderModule` 与 `wgpuDeviceCreateRenderPipeline` 均由 `wgpuDevicePushErrorScope(device, WGPUErrorFilter_Validation)` 与同步 `wgpuDevicePopErrorScope` 严密隔离；
   - **底层 `wgpu-native` 工程防呆**：实机验证表明当前链接的 `wgpu-native` Rust 实现对 `WGPUErrorFilter_Internal` 会直接触发 `panic!("invalid error filter")`，因此架构严格限定错误域仅使用 `WGPUErrorFilter_Validation`，并在 `ensure_device_only_initialized` 与 `WgpuCompositor::initialize` 两处 `WGPUDeviceDescriptor` 中均配置线程安全、无悬空引用的 `uncapturedErrorCallbackInfo` 回调作为二道防线；
   - 任意第三方坏 WGSL 编译或管线布局校验失败时，缓存 `failed = true` 与 Naga 错误详情并在渲染准备阶段安全跳过该 Pass，主画布零崩溃、零黑屏直通输出。
4. **FFmpeg 音频滤镜包执行与 16 夹具回归器**：
   - `render_audio_filter_chain(...)` 按 `[min_value, max_value]` 钳位替换 `{param}` / `{{param}}` 与 `{intensity}` 占位符；`media_exporter.cpp` 在离线混音前收集片段（含 linked 视频片段去重继承）启用的 `kind == "audio"` 声明式包，串联 `apply_ffmpeg_audio_filter_stereo48k`（与 `ffmpeg_af` 协同并按资产+滤镜链缓存），单条失败安全透传原始 PCM；
   - `run_fx_package_fixtures(...)` 内置 `128×128` 确定性高对比合成测试图（棋盘格、高光块、彩条与渐变），调用 `WgpuCompositor::apply_fx_package_rgba_for_test` 或音频滤镜链验证每包 `fixtures.toml` 声明的 `expect_nonzero_diff` / `min_luma_diff` 契约。

---

## 七、97 工具 SSOT Schema 零漂移代码生成与全栈闭环

### 7.1 单一事实源（SSOT）零漂移流水线

为彻底消除 C++ MCP Schema、Electron Bridge 白名单、TypeScript 桌面端展示计数与测试套件之间的手工同步漂移，Wave 6 建立了以 [schemas/mcp-tools.ssot.json](../../schemas/mcp-tools.ssot.json) 为唯一事实源的零依赖代码生成管线：

```mermaid
flowchart LR
    SSOT["schemas/mcp-tools.ssot.json (v1.5.0, 97 tools, 10 categories)"]
    GEN["scripts/codegen-mcp-schema.mjs (Node 22 Zero-Dep)"]
    HPP["native/mcp/include/directcut/mcp_generated_catalog.hpp"]
    TS["apps/desktop/src/shared/mcpGeneratedCatalog.ts"]
    CPP["native/mcp/src/mcp_schemas.cpp (nlohmann::json::parse)"]
    UI["apps/desktop (Bridge / Server / Modals / Unit Tests)"]
    GATE["CI / Release Gate (--check --strict-cpp & release.mjs --dry-run)"]

    SSOT --> GEN
    GEN --> HPP
    GEN --> TS
    HPP --> CPP
    TS --> UI
    CPP -. "97/97 strict-cpp parity" .-> GATE
    HPP -. "sha256 zero-drift" .-> GATE
    TS -. "sha256 zero-drift" .-> GATE
```

- **SSOT 校验指纹**：`version = "1.5.0"`、`total = 97`、`sha256 = aac90ae4fbba8606f16db44a2defe38cbeb2f8ae1ddc2f4599a56a84d6473dce`，归类为 10 大功能域（`project`, `media`, `timeline`, `color`, `audio`, `effects`, `titles_captions`, `ai`, `export`, `workspace`）。
- **C++20 零漂移接入**：[mcp_generated_catalog.hpp](../../native/mcp/include/directcut/mcp_generated_catalog.hpp) 导出 `constexpr` 元数据表 `kSsotToolNames[97]` / `kSsotToolCatalog[97]` 与 `#92/#93/#96/#97` 原始 JSON 字面量（`kToolDefinitionJson_*`），`mcp_schemas.cpp` 直接 `nlohmann::json::parse(...)` 加载；`node scripts/codegen-mcp-schema.mjs --check --strict-cpp` 与 `scripts/release.mjs --dry-run` 强制校验生成产物与 `mcp_schemas.cpp` 100% 同步。

### 7.2 Wave 6 MCP 协议面、N-API 与桌面端扩展
- **新增与升级 MCP 工具（`native/mcp/src/mcp_tools_wave6.cpp` & `mcp_tools_wave5.cpp`）**：
  - **`#96 interactive_matte`**：支持 `add_point | remove_point | set_points | clear | set_params | status`（并兼容 `set | preview`）全动作与缓存即时失效；
  - **`#97 manage_fx_packages`**：支持 `list | inspect | reload | apply | run_fixtures`（并兼容 `remove`）全生命周期管理；
  - **升级 `#92 separate_vocals`**：新增 `stem_engine: auto | spleeter | dsp`，返回 `stem_engine`、`backend_used`、`engine` 与 `used_onnx`；
  - **升级 `#93 generate_speech`**：新增 `engine: auto | kokoro | chatterbox | pocket | sapi5`，返回 `engine_requested`、`engine_used`、`backend_note` 与 `voice_cloned`；
  - `mcp_engine.cpp` 同步扩展 `clip_to_mcp_json_locked` 与 `compute_draft_diff_locked`，使 AI 沙箱预览完整感知 `interactive_matte` 与 `voice_isolation.stem_engine` 变更。
- **Node-API & Electron 桥接**：`native/addon/src/addon.cpp` 新增导出 `listFxPackages`、`reloadFxPackages`、`runFxPackageFixtures`（camelCase UTF-8 JSON 字符串契约），经 `nativeBridge.ts`（含 `resources/fx-packages/` 离线安全降级）→ Electron IPC (`fx-packages:*`) → `preload` → `ResourceDockPane.tsx` / `InspectorEffects.tsx` / `InspectorPane.tsx` 全链路打通；`ALLOWED_DESKTOP_MCP_TOOLS`、`mcpBridgeHelpers.ts`、`mcpServer.ts`、`mcpDesktopBridge.ts` 与 `McpAgentsModal.tsx` 全部切换引用 `MCP_SSOT_TOOL_COUNT = 97`。

---

## 八、按需 0 捆绑开源模型矩阵

DirectCut 严格坚持 **0 捆绑（Zero Bundled Weights）** 发布策略：安装包不含任何神经网络权重，所有模型均由用户在「设置 → 模型管理」或经 `#66 model_manager` 按需从上游开源仓库（支持官方源与 `hf-mirror` 镜像）下载并做 SHA-256 校验；任意模型未下载时，全部 8 项能力均自动回退至零崩溃纯 C++20 确定性算法。

Wave 6 在 C++ 注册表 [model_registry.cpp](../../native/ai/src/model_registry.cpp)（共 **19 项**模型，含 `sherpa-onnx` ASR 2 项）与桌面端 [modelManager.ts](../../apps/desktop/src/main/modelManager.ts)（共 **21 项**模型，含 Wave 5 4 项扩展模型）中同步补齐以下 **8 个 Wave 6 按需开源模型**（新增 `interactive_matte_onnx`、`stem_onnx`、`tts_clone_onnx` 三类 `ModelKind`）：

| 模型 ID | `ModelKind` | 文件名 | 精确参考体积（Bytes） | 开源许可证 | 上游仓库（HuggingFace） | 预期 SHA-256（前 16 位） | 归属能力与零权重回退方案 |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `slimsam-77-encoder` | `interactive_matte_onnx` | `slimsam-77-encoder.onnx` | `23,276,014` (~22.2 MB) | Apache-2.0 | `Xenova/slimsam-77-uniform` | `9f8433273a6750b5...` | 交互点选抠图编码器（16 帧 LRU）→ 回退 OKLab Geodesic |
| `slimsam-77-decoder` | `interactive_matte_onnx` | `slimsam-77-decoder.onnx` | `16,557,892` (~15.8 MB) | Apache-2.0 | `Xenova/slimsam-77-uniform` | `f4514391764fbd56...` | 交互点选抠图提示/遮罩解码器 → 回退 OKLab Geodesic |
| `spleeter-2stems-vocals` | `stem_onnx` | `spleeter-2stems-vocals.fp16.onnx` | `19,681,017` (~18.8 MB) | MIT | `csukuangfj/sherpa-onnx-spleeter-2stems-fp16` | `24cef84aedcd1fe8...` | Spleeter FP16 人声 U-Net → 回退 7 阶段频谱 DSP |
| `spleeter-2stems-accompaniment` | `stem_onnx` | `spleeter-2stems-accompaniment.fp16.onnx` | `19,681,024` (~18.8 MB) | MIT | `csukuangfj/sherpa-onnx-spleeter-2stems-fp16` | `d14cea55793cc531...` | Spleeter FP16 伴奏 U-Net + 残差守恒 → 回退 7 阶段 DSP |
| `kokoro-82m-v1.0` | `tts_onnx` | `kokoro-v1.0.onnx` | `325,532,387` (~310.5 MB) | Apache-2.0 | `onnx-community/Kokoro-82M-v1.0-ONNX` | 首次下载写入校验 | Kokoro 82M 多语种神经 TTS → 回退 Windows SAPI5 / Formant |
| `kokoro-82m-voices` | `tts_onnx` | `voices.bin` | `28,214,398` (~26.9 MB) | Apache-2.0 | `onnx-community/Kokoro-82M-v1.0-ONNX` | 首次下载写入校验 | Kokoro 54 款多语种风格嵌入包（支持 `.bin` 本地导入） |
| `chatterbox-turbo-onnx` | `tts_clone_onnx` | `chatterbox-turbo-speech-encoder.onnx` | `120,000,000` (~114.4 MB) | MIT | `ResembleAI/chatterbox-turbo-ONNX` | 首次下载写入校验 | Chatterbox Turbo 零样本克隆 → 回退 SAPI5 + YIN F0 / 16 阶 LPC |
| `pocket-tts-onnx` | `tts_clone_onnx` | `pocket-tts-flow-lm-main.onnx` | `95,000,000` (~90.6 MB) | CC-BY-4.0 | `KevinAHM/pocket-tts-onnx` | 首次下载写入校验 | Pocket TTS 轻量 CPU 流式克隆 → 回退 SAPI5 + YIN F0 / 16 阶 LPC |
