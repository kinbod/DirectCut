# 11 · DirectCut Wave 5 全栈能力对标 Concat 架构设计

> **适用范围**：DirectCut 纯剪辑核心引擎与桌面端（`.room` / `.dcut` 双向无损兼容，MCP 工具面扩展至 **95/95**，协议版本 `1.5.0`）

---

## 一、总体架构与 11 项 Concat 对标矩阵

DirectCut Wave 5 围绕专业非线性剪辑（NLE）与 AI 音视频后期的最后一公里，以 **零第三方外部依赖强绑定、全功能 100% MCP 智能体可控、`.room` / `.dcut` 稀疏无损兼容** 为核心约束，跨越 C++20 `core` / `gpu` / `media` / `audio` / `ai` / `mcp` / `addon` / `cli` 与 Electron + React 前端全栈落地了 **11 项对标 Concat 的核心能力**：

| 序号 | Concat 对标能力 | 核心引擎层（C++20） | 协议与前端层（MCP / N-API / CLI / UI） |
| :--- | :--- | :--- | :--- |
| 1 | **FX 与蒙版动态关键帧** | `keyframes.hpp/.cpp`（`fx:<id>.<param>` / `mask:<id>.<field>`） | `manage_keyframes`、`KeyframeEditor.tsx`、`InspectorEffects.tsx` |
| 2 | **多点变速曲线与 6 预设** | `SpeedRamp::curve_points` + 24 段 Simpson 积分 + 40 步二分求逆 | `set_speed_ramp`、`CurveEditor.tsx` |
| 3 | **多蒙版 SDF 栈与布尔合成** | `ClipMaskItem`（8 层）+ `MaskStackUniform`（400B）+ SDR/HDR16F/ShadowBlur WGSL | `#90 manage_masks`、`InspectorEffects.tsx` |
| 4 | **专业光域色度抠像 V2** | `eval_chroma_key_v2`（Rec.709 线性光域投影、unmix、抑色、亮度还原、Matte 视图） | `#90 manage_masks` / `set_effects`、`InspectorEffects.tsx` |
| 5 | **AI 通用物体与人像分割分流** | `compute_subject_matte_alpha`（`IS-Net` / 引导显著性 CV vs `RVM` / `MODNet`） | `set_effects`（`portrait_matte.subject_type`）、`InspectorEffects.tsx` |
| 6 | **视频防抖（LK + RANSAC）** | `video_enhance_stabilize`（`8×6` Shi-Tomasi + 3 层 FB LK + RANSAC + `.stab`）+ `apply_stabilize_inv` | `#91 enhance_and_stabilize`、`stabilizeAnalyzeAsync`、`InspectorEffects.tsx` |
| 7 | **2K AI 帧增强与超分** | `enhance_frame_2k_rgba`（`realesr-general-x4v3` 256×256+16px Tile / C++20 双边去块） | `#91 enhance_and_stabilize`、`InspectorEffects.tsx` |
| 8 | **内置 1/4 All-Intra 媒体代理** | `proxy_manager`（`<=960px` `gop_size=1` `.proxy.mp4`、`allow_proxy` 导出隔离） | `#95 manage_proxies`、`getProxyStatus`/`buildProxiesAsync`、`TopTitleBar`/`SettingsModal` |
| 9 | **AV1 8/10-bit 4K60 与多核标题预热** | `ExportCodec::{Av1, Av110}` 硬件优先链 + `prewarm_titles_parallel` 无锁 DirectWrite | `export`、`ExportModal.tsx`（`av1` / `av1_10bit` / `4k60`） |
| 10 | **双轨人声分离与 8 变声/一键净化** | `export_separated_stems` + `mix_voice_isolation_stems_dual` + `apply_voice_fx` | `#92 separate_vocals`、`#94 record_voiceover`、`InspectorPane.tsx` |
| 11 | **实时旁白录音与本地 TTS / 声音克隆** | `VoiceoverRecorder`（miniaudio 48kHz）+ `speech_synthesizer`（SAPI5/Kokoro + YIN F0 + 16 阶 LPC） | `#93 generate_speech`、`#94 record_voiceover`、`VoiceoverBar.tsx`、`ResourceDockPane.tsx` |

此外，Wave 5 同步补齐了 **`directcut-cli rpc` / `export` 命令行直驱接口**、**启动阶段异步 GPU 管线预热（`warmup_pipelines_async`）** 与 **模型中心 5 项按需 OSS 模型目录**。

---

## 二、核心数据契约与 `.room` / `.dcut` 稀疏序列化（`native/core`）

为保持既有工程文件零冗余与双向无损兼容性，Wave 5 在 [types.hpp](../../native/core/include/directcut/types.hpp) 与 `room_io.cpp` 中贯彻**稀疏序列化（Sparse Serialization）**：仅当字段偏离默认值时写入 JSON。

### 2.1 动态参数关键帧（FX & Mask Keyframes）
- `KeyframePoint::is_valid_property` 在既有 9 个 clip 属性（`x`, `y`, `scale`, `scale_x`, `scale_y`, `rotation`, `opacity`, `volume`, `blur`）之上，新增支持：
  - 特效参数轨：`fx:<fx_id>.<param_key>`（经 `parse_fx_property` 校验与 `fx_keyframe_property` 构造）；
  - 蒙版参数轨：`mask:<mask_id>.<field>`，合法 `field` 枚举由 `valid_mask_fields()` 限定为 `x | y | width | height | rotation | feather | corners | erode`。
- 在 [keyframes.hpp](../../native/core/include/directcut/keyframes.hpp) 中提供 `evaluate_fx_param`、`evaluate_mask_param`、`evaluate_fx_item_at` 与 `evaluate_mask_item_at`；既有的 `trim_clip_keyframes_head/tail` 与 `mirror_clip_keyframes` 对全部动态键名透明生效，保证裁剪、分割与合并片段时不丢失特效/蒙版关键帧。

### 2.2 多点变速曲线与 6 套预设（`SpeedRamp`）
- 新增 `SpeedCurvePoint { double time_norm = 0.0; double speed = 1.0; bool smooth = true; }`。
- `SpeedRamp` 稀疏扩展 `std::optional<std::vector<SpeedCurvePoint>> curve_points` 与 `std::optional<std::string> preset`，并支持 6 套内置变速预设（`montage`、`hero`、`bullet`、`jump_cut`、`flash_in`、`flash_out`）。
- **数值积分与逆映射数学模型**：
  1. **归一化域映射**：设曲线定义域为 `[dom_a, dom_b] = curve_domain()`，源时间 $s$ 对应归一化坐标 $u = (s - dom_a) / (dom_b - dom_a)$；相邻控制点间若 `smooth == true` 则采用平滑 S 型插值 `blend(p0.speed, p1.speed, local_u)`，否则线性插值。
  2. **分段 Simpson 积分（`piece` + `span`）**：按 `curve_breakpoints()` 将积分区间 $[s_0, s_1]$ 切分为光滑子区间，每段若速度恒定直接解析求值 $(b-a)/v$，否则采用 $n=24$ 阶复合 Simpson 求积计算输出时间轴耗时 $\Delta t = \int_{s_0}^{s_1} \frac{1}{v(s)}\,\mathrm{d}s$。
  3. **40 步二分求逆（`solve` & `source`）**：给定输出时间偏移 $\Delta t$，先跨过断点累积耗尽完整区间，再对命中子区间执行 40 次二分搜索（精度 $\approx 2^{-40}$），实现 $s \leftrightarrow t$ 毫秒级亚微秒闭环可逆映射（误差 $< 10^{-4}$）。
  4. **镜像翻转（`mirrored`）**：倒放片段时将 `time_norm` 映射为 $1 - time\_norm$ 并反转段间 `smooth` 归属，保证正放与倒放变速总时长严格对称。

### 2.3 多蒙版、抠像 V2、防抖/增强/音频/代理契约与 `EditorModel`
- **多蒙版**：新增 `MaskShape { Rectangle, Circle, Linear, Mirror, Heart, Star }` 与 `MaskBlendMode { Add, Subtract, Intersect }`，以及 `ClipMaskItem`（14 个属性字段）。`Clip::masks` 稀疏读写 `"masks"`，并通过 `effective_masks()` 向下兼容单 `"mask"`。
- **抠像 V2 & 物体抠图**：`ChromaKey` 稀疏扩展 `auto_pick`、`key_color`、`spill`、`clip_black`、`clip_white`、`shadows`、`restore`、`view_matte`；`PortraitMatte` 稀疏扩展 `subject_type`（仅非空且 `!= "person"` 时写入 `"subjectType"`）。
- **防抖/增强/音频/代理**：新增 `StabilizeConfig`（`"stabilize"`）、`EnhanceConfig`（`"enhance"`）、`VoiceFxConfig`（`"voiceFx"`），扩展 `VoiceIsolation`（`vocal_gain`、`background_gain`、`sep_mode`），`Project::proxy_enabled`（`"proxyEnabled"`）与 `MediaAsset::proxy_path`（`"proxyPath"`）。
- **`EditorModel` 事务接口**：新增 `reverse_clip`、`add_clip_mask`、`update_clip_mask`、`set_clip_masks`、`remove_clip_mask`、`clear_clip_masks`、`reorder_clip_masks`、`set_clip_stabilize`、`set_clip_enhance`、`set_clip_voice_isolation`、`set_clip_voice_fx`、`set_clip_speed_ramp`、`set_clip_chroma_key`、`set_clip_portrait_matte`、`set_proxy_enabled`、`set_asset_proxy_path`，全部纳入 200 步 Undo/Redo 与单调版本守卫。

---

## 三、WGSL 合成引擎：`MaskStackUniform` 400B 布局与 ChromaKey V2（`native/gpu`）

在 [gpu_compositor.hpp](../../native/gpu/include/directcut/gpu_compositor.hpp)、[wgpu_compositor.cpp](../../native/gpu/src/wgpu_compositor.cpp) 及三大核心着色器（[composite_layer.wgsl](../../native/gpu/shaders/composite_layer.wgsl)、`composite_layer_hdr16f.wgsl`、`shadow_blur.wgsl`）中，GPU 管线完成全面升级。

### 3.1 Uniform 内存布局与精确字节对齐

1. **`LayerUniforms`（扩展至 256 字节，16 字节对齐，slot stride = 256B）**：
   - 保留 0..191B 的 Wave 2 / Wave 4 布局（包含 `blend_mode`、`layer_rot_cos/sin`、`trans_mode`、`FlexCrop` 与 `BackgroundFill` 参数）；
   - 新增 **192..255B**（Wave 5 区块）：`stab_dx`, `stab_dy`, `stab_rot_cos`, `stab_rot_sin`, `stab_zoom`, `key_r`, `key_g`, `key_b`, `key_spill`, `key_clip_black`, `key_clip_white`, `key_shadows`, `key_restore`, `key_view_matte`, `_pad_w5_0`, `_pad_w5_1`。
2. **`MaskItemUniform`（48 字节，`static_assert(sizeof == 48 && % 16 == 0)`）**：

| 字节偏移 | C++ 字段 | WGSL 字段 | 语义编码 |
| :--- | :--- | :--- | :--- |
| `0..15` | `x, y, width, height` | `rect : vec4<f32>` | 图层归一化中心与宽高 |
| `16..31` | `rot_cos, rot_sin, feather, corners` | `style : vec4<f32>` | 旋转三角值、羽化、圆角百分比 `0..100` |
| `32..39` | `erode, shadow` | `erode_shadow : vec2<f32>` | 向内腐蚀 `0..100`、蒙版软阴影 `0..100` |
| `40..47` | `shape, mode_flags` | `shape_flags : vec2<u32>` | `x`: 形状 `0..5`；`y`: `bits 0..1` 布尔模式 (`0=Add,1=Sub,2=Intersect`), `bit2 (4u)`=enabled, `bit3 (8u)`=keep_outside |

3. **`MaskStackUniform`（400 字节，`static_assert(sizeof == 400 && % 16 == 0)`，slot stride = 512B）**：
   - `0..15B`：`header : vec4<u32>`（`x = count` 有效层数 `0..8`，`_pad0.._pad2`）；
   - `16..399B`：`items : array<MaskItemUniform, 8>`（`8 × 48 = 384B`），总计精确 `16 + 384 = 400B`。
   - 主着色器绑定于 `@group(0) @binding(6)`，`shadow_blur.wgsl` 绑定于 `@binding(4)`（`ShadowBlurUniforms` 同步扩展至 **176 字节**）。
4. **6 形状解析 SDF 与顺序布尔合成（`eval_mask_alpha`）**：
   - `Rectangle`（`sd_rounded_box`）、`Circle`（`sd_ellipse` 精确椭圆 SDF）、`Linear`（半平面 `p.y`）、`Mirror`（双边带 `abs(p.y) - half_y`）、`Heart`（分段圆弧/斜边精确心形 `sd_heart`）、`Star`（五角星对称折叠 `sd_star5`）。
   - 向内腐蚀按 `erode / 100 * 0.95 * min(half_w, half_h) * 0.5` 直接偏置 SDF 距离；顺序遍历有效层执行布尔算子：首层 `Subtract` 初始化为 `1 - m` 其余为 `m`，后续层按 `Add -> max(acc, m)`、`Subtract -> acc * (1 - m)`、`Intersect -> min(acc, m)` 累积。
   - 当 `mask_stack.header.x == 0` 时 100% 退回老单蒙版路径；SDR、HDR16F、ShadowBlur 与 CPU headless fallback 四端算法完全一致。

### 3.2 ChromaKey V2 线性光域抠像算法（`eval_chroma_key_v2`）
当 `key_mode == 3u` 时启用 V2 光域管线，否则 100% 兼容 V1 绿/蓝幕算法：
1. **线性 Rec.709 变换**：使用精确 piecewise Rec.709 OETF/EOTF（`rec709_to_linear`）将采样像素 $c$ 与用户指定任意 `key_color` $k$ 转入线性光域，归一化幕布方向单位向量 $\hat{k} = k_{\text{lin}} / \|k_{\text{lin}}\|$。
2. **投影分离与阴影自适应补偿**：计算像素沿幕布轴投影 $p_{\parallel} = \langle c_{\text{lin}}, \hat{k} \rangle$ 与正交色度偏离 $p_{\perp} = \|c_{\text{lin}} - p_{\parallel}\hat{k}\|$，得原始色度超量 $a_{\text{raw}} = p_{\parallel} - 1.2\,p_{\perp}$。引入 `shadows` 参数对暗部幕布做归一化增益补偿与低亮门控 `smoothstep(0.005, 0.04, p_parallel)`，防止暗部背景残留或黑发误抠。
3. **Matte 电平裁切与诊断模式**：经 `smoothstep(key_low, key_low + key_width, amount)` 得初始 Alpha，再用 `[clip_black, clip_white]` 线性拉伸重映射，消除半透明噪点；若 `key_view_matte != 0`，直接输出灰度 Matte（`alpha = 1.0`）供精准调参。
4. **边缘去混色（Unmix）+ 溢色抑制（Spill）+ 亮度还原（Restore）**：
   - 按 `(1 - matte) * 0.85` 从半透明边缘减去估算的幕布反光 `k_unit * max(proj, 0)` 并轻微除以局部覆盖率；
   - 按 `spill` 参数削减残余沿着 $\hat{k}$ 方向的溢色分量 `excess`；
   - 计算溢色去除前后的 Rec.709 感知亮度差 $\Delta Y$，按 `key_restore` 权重回补至 RGB，防止前景边缘出现暗黑边或灰边，最后转回 Rec.709（或 HDR16F 线性透出）。

### 3.3 防抖 GPU 逆变换与异步管线预热
- **逆相似变换（`apply_stabilize_inv`）**：在 `canvas_to_src_uv` 链条中串联防抖逆映射，先平移 `(dx, dy)` 并按 `aspect` 校正，再执行逆旋转并除以 `stab_zoom`，确保 0 额外渲染 Pass。
- **非阻塞管线预热**：`WgpuCompositor::warmup_pipelines_async()` 在后台线程幂等预编译 HDR16F / ShadowBlur / FSR1 / FX Post 计算管线并初始化默认 Uniform/LUT 资源，Electron 主进程启动与 N-API `InitEngine` 时自动触发，消除首次拖动时间轴或开启特效时的着色器编译卡顿。

---

## 四、视觉 AI 与媒体基础设施（`native/ai` & `native/media`）

### 4.1 视频防抖：LK 光流 + RANSAC 2D 相似变换 + 防黑边路径求解
实现位于 [video_enhance_stabilize.hpp](../../native/ai/include/directcut/video_enhance_stabilize.hpp) 与 [video_enhance_stabilize.cpp](../../native/ai/src/video_enhance_stabilize.cpp)：
1. **分析阶段（`stabilize_analyze_video`）**：
   - 解码降采样至最长边 `<= 480px` 的灰度图（自动应用 `AV_PKT_DATA_DISPLAYMATRIX` 旋转元数据），构建 **3 层灰度金字塔** 与 Scharr-like `3×3` 平滑梯度图；
   - 划分为 **`8×6` 空间网格**，每格最多提取 3 个最小特征值 $\lambda_{\min} \ge 20$ 且最小间距 $\ge 6\text{px}$ 的 Shi-Tomasi 角点；
   - 对每个角点执行 3 层金字塔（`9×9` 窗口、每层最多 6 次迭代）**前向-后向 Lucas-Kanade 光流追踪**，仅保留双向重投影误差 `fb_err <= 1.5px` 的高置信匹配点对；
   - 运行 **80 次迭代 RANSAC** 拟合 4 自由度 2D 相似变换 $(a, b, t_x, t_y)$（内点阈值 `2.0px`，约束缩放 `[0.85, 1.18]`、单帧转角 `<= 0.35 rad`），再对全部内点求解 `4×4` 线性最小二乘精修并原子持久化至 `<ai_cache_root>/Stabilize/<stamp_key>.stab`。
2. **路径平滑与零黑边求解（`stabilize_solve_path`）**：
   - 累积帧间位移、转角与对数缩放轨迹；根据 `smoothness`（`0..1`）生成核半径 `round(smoothness * 30)`、`sigma = radius * 0.42` 的高斯平滑轨迹，求得每帧补偿量；
   - 对画布四个角点进行旋转+平移边界投影检测（含 `1.004×` 亚像素双线性防渗边余量）：若所需防黑边缩放超出 `max_zoom`，自动运行 **16 步二分衰减**阻尼补偿幅度，再取全局稳态裁剪倍率（防呼吸效应），保证严格 **0 黑边**。

### 4.2 2K AI 帧增强与多后端自适应（`enhance_frame_2k_rgba`）
- **尺寸规划**：在保持原图横竖朝向的前提下，计算目标 2K 尺寸（上限 `2560×1440`，最大放大倍率 `2.0×`，偶数对齐）。
- **ONNX Tile 推理路径（`realesr-general-x4v3.onnx`）**：当检测到可用 `onnxruntime.dll` 与模型时，预处理截断输入长边 `<= 1280px`，采用 **`256×256` 瓦片 + `16px` 重叠步长（stride=240）** 滑窗推理，并在重叠区使用双线性斜坡权重羽化累加消除接缝，最后经 Catmull-Rom 双三次重采样至目标 2K 分辨率并与原图按 `strength` 线性混合。
- **纯 C++20 确定性回退路径（`builtin_cpp20_2k`）**：无模型时自动无缝切换为 Catmull-Rom 上采样 → 3-tap 低对比度去块滤波（消除 8×8/16×16 压缩振铃）→ `5×5` 保边双边滤波（$\sigma_s=1.8, \sigma_r=22.0$）→ 基于 `3×3` 邻域极值钳位与 `coring` 门限的反振铃细节增强。

### 4.3 通用物体与人像抠图分流（`compute_subject_matte_alpha`）
- `subject_type == "object"`：优先调用 `isnet-general-use.onnx`（512×512 归一化均值 `-0.5`）；无模型时回退至纯 C++20 四周边界背景色彩分布建模 + 中心周边显著性对比度 + 引导滤波前景概率估计（`compute_object_matte_saliency_cv`）。
- `subject_type == "person"`：依次路由 `rvm-mobilenetv3.onnx`（含循环隐状态适配）→ `modnet_photographic_portrait_matting.onnx` → `builtin_portrait_cv`。
- 通过 `register_ai_media_providers()` 将上述能力与防抖/2K 增强回调一次性注入 `directcut_media` 引擎。

### 4.4 内置 1/4 All-Intra 媒体代理与 AV1 8/10-bit 4K60 导出
- **媒体代理（[proxy_manager.hpp](../../native/media/include/directcut/proxy_manager.hpp)）**：
  - 后台工作者以 `THREAD_PRIORITY_BELOW_NORMAL` 配合 `PlaybackGate` 播放让步机制，调用 FFmpeg 9.1 将源视频转码为 **1/4 缩放（最长边 `<= 960px`）、`gop_size = 1` 全关键帧** `.proxy.mp4`（原子 `.part` 落盘至 `<media_cache_root>/proxies/<stamp>.proxy.mp4`），支持硬件编码器优先（`h264_nvenc` → `qsv` → `amf` → `mf` → `libopenh264` → `mpeg4`）。
  - `DecoderPool` 与 `DualPreloadDecoder` 根据 `allow_proxy` 透明切换代理流；**`export_project` 强制传入 `allow_proxy = false`**，从架构上保证代理绝不污染成片导出。
- **AV1 8/10-bit 4K60 导出**：`ExportCodec` 新增 `Av1` 与 `Av110`，编码器探测按 `av1_nvenc`（`P010LE` + `highbitdepth`）→ `av1_qsv` → `av1_amf` → `libsvtav1`（`YUV420P10LE`, `preset=8`）→ `av1_mf` → `libaom-av1` 自动回退，完整注入 BT.709 / BT.2020 HLG/PQ 色彩元数据与 4K60 码率档位。
- **多核标题并行光栅化（`prewarm_titles_parallel`）**：重构无锁 `DWriteLocalContext`，在导出或长片预览前按硬件并发数预热多语种 DirectWrite 复杂标题入缓存（LRU 上限提升至 96 条目 / 256 MB）。

---

## 五、音频分离、8 种变声、实时旁白与本地 TTS 克隆（`native/audio`）

### 5.1 双轨人声分离与 8 种变声 + 一键净化（[audio_mastering.hpp](../../native/audio/include/directcut/audio_mastering.hpp)）
- **独立双轨混音与 Stem 导出**：
  - `mix_voice_isolation_stems_dual` 支持 `vocal_gain`（`0..200%`）与 `background_gain`（`0..200%`）独立推子调节，并由 `resolve_voice_isolation_gains` 统一解析 `vocals_only` / `remove_vocals` / `custom` 与老 `amount` 参数。
  - `export_separated_stems` 优先检测 `DIRECTCUT_STEM_ONNX_EXE` / `DIRECTCUT_STEM_ONNX_MODEL`（2-stem `spleeter-2stems-vocals.onnx`）执行神经分离，未安装时无缝回退自研 7 阶段人声提取与残差分离管线，原子输出双 48kHz 立体声 PCM16 WAV。
- **一键净化 + 8 种纯 C++20 变声（`apply_voice_fx`）**：
  - 开启 `one_click_clean` 时先串联 `80Hz` 二阶高通滤波 + 自适应谱减降噪 + 3 段清晰度 EQ + `-14 LUFS / -1.0 dBTP` 广播响度校准；
  - 随后叠加 8 种实时/离线的变声 DSP 预设：`chipmunk`（WSOLA `+7` 半音 + 220Hz HPF）、`deep`（WSOLA `-5` 半音 + 140Hz 低架提升）、`robot`（34Hz/68Hz 环形调制 + 三路并行梳状滤波器）、`telephone`（300–3400Hz 带通 + `tanh` 饱和失真）、`radio`（500–2800Hz + 4:1 压缩 + 粉红嘶声）、`megaphone`（550–2800Hz + 1.35kHz 强峰 + 过载）、`echo`（250/500/750ms 立体声乒乓延迟）、`cathedral`（25ms 预延迟 + 4 并行阻尼梳状 + 2 串联全通 Schroeder 混响），所有预设均支持 `pitch_semitones`（`-12..+12`）叠加并通过 `AudioMixerCore::voice_fx_cache_` LRU 保证预览与导出响度/波形 100% 一致。

### 5.2 实时麦克风旁白录音（[voiceover_recorder.hpp](../../native/audio/include/directcut/voiceover_recorder.hpp)）
- `VoiceoverRecorder` 基于 `miniaudio` 采集引擎枚举物理输入设备并支持 `start` / `pause` / `resume` / `stop` / `get_meter`，内部统一重采样为 **48kHz 立体声 PCM16 WAV**，每 ~1 秒原子刷新 WAV RIFF/data 头字节长度防止意外掉电损坏；同步内建 `synthetic_test_mode=true` 确定性音频波形合成器以支撑无物理声卡 CI 与 MCP 自动化自测。

### 5.3 本地多语种 TTS 与 Few-shot 声音克隆（[speech_synthesizer.hpp](../../native/audio/include/directcut/speech_synthesizer.hpp)）
- **三层音色引擎路由**：优先检测 `kokoro-v1.0-int8.onnx`（via ONNX Runtime）→ 次选 **Windows 原生 SAPI5 COM**（采用 `ComScope` 处理 `COINIT_APARTMENTTHREADED` 与 `RPC_E_CHANGED_MODE` STA/MTA 线程安全共处，零额外外部动态库依赖）→ 兜底纯 C++20 Rosenberg 声门脉冲 + 3 级共振峰级联谐振合成器（`formant_fallback`）。
- **Few-shot 声音克隆（3–15s 参考音频）**：
  1. 提取参考干声有效活动窗口，使用 **YIN 差分归一化基频估计算法**（30ms 窗 / 10ms 步长 / `65–450Hz` 抛物线亚采样精修）统计中位基频 `ref_f0_hz`，驱动 WSOLA 将合成语音基频对齐至参考说话人音域；
  2. 提取 `1024`-pt 预加重（`0.97`）帧的 **16 阶 Levinson-Durbin LPC** 系数与 **16 阶倒谱平滑频谱包络**，将参考说话人的声道共振峰包络迁移至合成语音中，最终规范化输出 48kHz 立体声 WAV。

---

## 六、95 工具 MCP 协议、N-API、CLI 与桌面端全链路（`mcp` / `addon` / `cli` / `desktop`）

### 6.1 MCP 协议扩展（95/95 工具，协议版 `1.5.0`）
在 [mcp_schemas.cpp](../../native/mcp/src/mcp_schemas.cpp) 与 `mcp_tools_wave5.cpp` 中新增 `#90`–`#95` 共 6 个工具并升级 4 个既有工具：
- **`#90 manage_masks`**：支持 `add / update / remove / clear / reorder / list / set_chroma_key_v2`，操控 8 层多形状 SDF 蒙版栈与 ChromaKey V2 全参数。
- **`#91 enhance_and_stabilize`**：支持 `stabilize_analyze / set_stabilize / set_enhance / status / clear`，触发 `.stab` 分析、设置平滑/最大放大倍率及 2K 增强。
- **`#92 separate_vocals`**：支持 `set_mix / export_stems / clear`，调节 0–200% 双轨推子并支持原子导出双 WAV（可选自动入轨）。
- **`#93 generate_speech`**：支持 `list_voices / synthesize`，驱动本地多语种 TTS 与 Few-shot 克隆并一键上轨。
- **`#94 record_voiceover`**：支持 `list_devices / start / pause / resume / stop / meter / set_voice_fx`，与桌面端共享进程级 `VoiceoverRecorder` 单例，stop 自动入轨。
- **`#95 manage_proxies`**：支持 `set_enabled / status / build / purge`，控制 1/4 All-Intra 代理生成与实时切换。
- **既有工具升级**：`manage_keyframes`（`fx:*` & `mask:*`）、`set_speed_ramp`（6 预设 & `curve_points`）、`set_effects`（ChromaKey V2 & `portrait_matte.subject_type`）、`export`（`av1` & `av1_10bit`）、`transcribe_media`/`set_captions`（`one_click_styled` + 预设直出）。

### 6.2 Node-API、CLI 与桌面端 UI 闭环
- **Node-API（`native/addon/src/addon.cpp`）**：新增导出 `11` 个安全 N-API 函数（`warmupGpuPipelinesAsync`、`getProxyStatus`、`buildProxiesAsync`、`purgeProxies`、`stabilizeAnalyzeAsync`、`listVoiceoverDevices`、`voiceoverControl`、`getVoiceoverMeter`、`listTtsVoices`、`synthesizeSpeechAsync`、`separateVocalsAsync`）。
- **CLI（`native/cli/src/main.cpp`）**：新增 `directcut-cli rpc <json|-|inline> [--project <path.dcut>]`（支持单条或批量 JSON-RPC 2.0 批处理）与 `directcut-cli export <project.dcut> -o <out> [--codec ...] [--res ...] [--fps ...]`。
- **桌面端 UI（`apps/desktop/`）**：
  - [modelManager.ts](../../apps/desktop/src/main/modelManager.ts) 扩展 `ModelKind` 并新增 5 个按需 OSS 模型条目：`rvm-mobilenetv3`、`isnet-general-use`、`realesr-general-x4v3`、`spleeter-2stems-vocals`、`kokoro-v1.0-int8`；
  - 渲染进程在 `KeyframeEditor.tsx`、`CurveEditor.tsx`、`InspectorEffects.tsx`、`InspectorPane.tsx`、`InspectorCaptions.tsx`、`VoiceoverBar.tsx`、`ResourceDockPane.tsx`、`ExportModal.tsx`、`TopTitleBar.tsx`、`SettingsModal.tsx` 补齐全部可视化交互控件与规范 `data-testid`，严格通过 `localSyncSeqRef / syncedSeqRef` 与 C++ 原生引擎保持双向同步。
