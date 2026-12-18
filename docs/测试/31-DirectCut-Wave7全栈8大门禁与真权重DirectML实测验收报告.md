# DirectCut Wave 7 全栈 8 大门禁与真权重 DirectML 实测验收报告

> **测试对象**：DirectCut Wave 7（ONNX Runtime DirectML/CUDA 动态 GPU EP + `onnxruntime_dml.dll` 同进程防冲突隔离 + `CreateSession`/`Run` 双阶段 CPU 自动回退、4 项多文件 Model Bundle 原子下载器 [目录 `19 → 23` 项]、Spleeter FP16 `[2,B,512,1024]` FLOAT 批量推理 + SlimSAM-77 三候选掩码防整图退化择优 + Kokoro 114/114 官方词表 / ZIP64 `voices-v1.0.bin` / 3,592 英 + 3,820 汉 + 317 多音字扩充词典、Chatterbox Turbo BPE+KV-Cache 真自回归解码与 Pocket 8 步 Flow-Matching ODE、2 级金字塔 ZNCC 跨帧自动追点、首批 4 个声明式双纹理转场包 [`12` 包 / `28` 夹具] 与全 97 工具 100% SSOT 全驱动代码生成，版本 `1.5.0`）  
> **测试环境**：Windows 11 x64 · `NVIDIA RTX PRO 6000 Blackwell Workstation Edition`（Vulkan 合成 / `DXGI device_id=0` 96,561 MB VRAM DirectML 推理）· `Microsoft.ML.OnnxRuntime.DirectML 1.24.4`（`onnxruntime_dml.dll`, API `v24`）+ `onnxruntime.dll 1.28.2`（API `v28`）+ `sherpa-onnx-c-api.dll 1.13.8` 同进程共存 · 系统 `DirectML.dll 1.15.6`  
> **实测结论**：全栈 **8 大发布级双轨门禁 100% 零错误、零失败通过**——SSOT `--check --strict-cpp` **97/97 (`ssot_full_driven=true`, `sha256=81845e9a4a87`, `max_tool_json=4,507 B`)**、`selftest` **319/319**（含全部 6 项 `WAVE7.*` 真权重/GPU 硬断言）、`format-check` **PASS**（`max_abs_err=1/255, MAE=0.3093`）、`bench` **PASS**（4K LUT **`145.40 fps`** / GPU 静态常驻 4K **`338.39 fps`** / 1080p 静态导出 **`348.90 fps`**）、`desktop test:unit + typecheck + build` **82/82 & 0 errors**、`test:mcp:full` **105/105**（**`called=97/97 missing=none`**）、`test:ui` **20/20**（含 `UI.20`，**`exceptions=0, consoleErrors=0`**）、`make-icon --check & release:dry-run` **PASS (`DRY-RUN OK v1.5.0`)**；完成真权重 DirectML GPU vs CPU 微基准（最高 **`49.4×`**）与端到端（最高 **`20.74×`–`22.77×`**）实测对比、3 项真权重暴露的底层真实缺陷闭环根治回归与 3 张真机视觉审片核验。

---

## 一、全量 8 大双轨门禁实测总表

所有门禁均在真机环境按严格顺序串行执行，日志完整归档至 `scratch/wave7_qa_*.log`，全部返回码 `RC=0`：

| 门禁序号 | 验收命令 | 实测结果 | 关键实测指标 |
| :---: | :--- | :--- | :--- |
| **1** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** | `total=97 v1.5.0 sha256=81845e9a4a87 max_tool_json=4507B [set_captions] \| mcp_schemas.cpp=97/97 (100% synced, ssot_full_driven=true)` |
| **2** | `pnpm selftest` | **319 passed, 0 failed** (`SELFTEST OK`) | 覆盖全部 **6 项 `WAVE7.*`** 真权重/GPU 对比与跨帧追点/转场包硬断言、5 项 `WAVE6.*`（已升级命中真权重）、9 项 `WAVE5.*` 与 10 项 `PROP.*`；`ASR_V1_2.sherpa_onnx_runtime_and_sensevoice` (`runtime=1.13.8 tokens=13 vad=silero_onnx`) 与 DirectML 1.24.4 同进程零冲突 |
| **3** | `pnpm format-check` | **`FORMAT_CHECK OK`** | RTX PRO 6000 [Vulkan]：32³ `Film print` LUT **`MAE=0.3093, RMSE=0.3711, max_abs_err=1/255`**（`black_lift=9/255, white=238/255`）；H.264 16:9 (`78.3 fps`, `76.0 KB`) / 9:16 (`92.0 fps`, `63.1 KB`)、HEVC 16:9 (`118.8 fps`, `80.0 KB`) / 9:16 (`91.1 fps`, `68.1 KB`)、HEVC 10-bit HLG & PQ 6 色块往返全 PASS |
| **4** | `pnpm bench` | **`BENCH OK`** | 4K 32³ LUT **`145.40 fps`** (`6.88 ms`)；4K 3 层 **`95.93 fps`** (`10.42 ms`)；Dual-Slot Staging Ring 4K **`130.09 fps`** (`7.69 ms`, `reuses=18`) / 1080p 预览 **`191.79 fps`** (`5.21 ms`)；GPU 静态源纹理常驻缓存 4K **`338.39 fps`** (`2.96 ms`, `hits=51, uploads=3, 2.60×`)；时间轴/字幕二分索引 **`0.27 ms` (`7.38×`)**；倒放 1080p D3D11VA **`108.61 fps`** (`9.21 ms`) / 4K **`22.03 fps`** / ScrubCache `mmap` **`1,236.63 fps`** (`0.81 ms`)；1080p NVENC 静态快路径导出 **`348.90 fps`** (`429.92 ms`, `149/150` 复用) / 动态 SPSC + LUT **`115.63 fps`** (`1,297.23 ms`) |
| **5** | `pnpm --filter @directcut/desktop test:unit && typecheck && build` | **82 passed, 0 failed**（31 suites）/ **0 errors** | `node --test` `384.77 ms` 全绿（新增 Wave 7 3 项单测）；`tsc --noEmit`（node + web）0 错；`electron-vite build` 0 错（`out/main/index.js 421.91 kB` `284 ms`、`out/preload/index.js 14.98 kB` `12 ms`、`out/renderer/assets/index-IhmZ5Aiy.js 629.24 kB` `94 modules, 1.17 s`） |
| **6** | `pnpm test:mcp:full` | **105 passed, 0 failed** (`MCP SELFTEST OK`, `36.72s`) | 强制 100% 全软件覆盖 **`called=97/97 missing=none`**；含 **3 组 `WAVE7.*`** 真权重/跨帧追点/声明式转场包 E2E、23 项模型目录（含 4 Bundle）、12 包 / 28 夹具与 `WAVE5.*` / `WAVE6.*` 真权重全绿回归 |
| **7** | `pnpm test:ui` | **20 passed, 0 failed** (`UI E2E SELFTEST OK`, `47.27s`) | 纯 Node 22 CDP 点击级实机验证，`UI.20_wave7_directml_tracked_matte_and_transition_packages` 全过，**`exceptions=0, consoleErrors=0`** |
| **8** | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS** | `icon.png` (`221,361 B`) / `icon.ico` (`64,373 B`) / `icon.icns` (`372,842 B`) OK；Version parity `1.5.0`、SSOT `97/97 (ssot_full_driven=true)`、`SHA256SUMS` (`203 B`) / `latest.yml` (`533 B`) / `appcast.xml` (`1,445 B`) 干跑预览 PASS，`DRY-RUN OK (v1.5.0)` |

---

## 二、Wave 7 专项实测明细（C++20 / HTTP MCP / CDP UI）

### 2.1 C++20 原生引擎（`directcut-cli --selftest` 6 项 `WAVE7.*` 硬断言与真权重回归）

全部 6 项 `WAVE7.*` 断言在门禁 2（`wave7_qa_2_selftest.log`）均以真实权重与真机 GPU 一次性全绿通过：

| 套件项 | 实测日志精确输出 | 验证结论 |
| :--- | :--- | :--- |
| `WAVE7.ONNX_DIRECTML_EP_AND_BUNDLE_REGISTRY` | `ep=directml api=v24 ver=1.24.4 catalog=23 bundles=4 resolved=4/4` | PASS（DirectML EP 激活、ORT `1.24.4` API `v24`、`23` 项模型目录含 `4` 项多文件 Bundle 且子目录透明检索 `4/4` 命中） |
| `WAVE7.REAL_WEIGHTS_SPLEETER_AND_SLIMSAM_GPU_VS_CPU` | `spleeter_cpu_ms=114.26 spleeter_dml_ms=45.80 sp_speedup=2.49x \| sam_cpu_ms=1428.59 sam_dml_ms=68.87 sam_lru_ms=25.85 sam_speedup=20.74x (c=255,bg=0)` | PASS（真实 Spleeter FP16 与 SlimSAM-77 在 DirectML GPU 上全链路显著提速，SlimSAM 三掩码综合择优输出精确前景 `c=255` 与干净背景 `bg=0`，16 帧 LRU 同帧改点仅 `25.85 ms`） |
| `WAVE7.REAL_WEIGHTS_KOKORO_82M_ZIP64_AND_LEXICON` | `poly=3/3 en_dur=5.08s en_rms=0.1303 ep_en=cpu zh_dur=5.17s zh_rms=0.1260 ep_zh=cpu` | PASS（`auto` EP 下 `kokoro-v1.0.onnx` `Run` 阶段遇 DirectML `ConvTranspose` `0x80070057` 自动无崩溃回退 CPU EP；ZIP64 `voices-v1.0.bin` 解析成功；3 组中文多音字 `3/3` 全对；英/中真权重合成均输出有效高能 48kHz WAV） |
| `WAVE7.CHATTERBOX_KV_CACHE_AND_BPE_AUTOREGRESSIVE` | `real_tok=11 bpe_n=3 steps=4 eos=1 kv_grow=1` | PASS（真实 `tokenizer.json` 编码 `11` tokens、BPE 迭代合并、KV-Cache `past_key_values.* <-> present.*` 4 步自回归生长与命中 EOS 精确终止） |
| `WAVE7.INTERACTIVE_MATTE_TRACKING_POINTS` | `end_err=(0.0000,0.0000) mid_err=(0.0000,0.0000) conf=0.9414 rt=1` | PASS（2 级金字塔 ZNCC + 3×3 抛物线亚像素跨帧追点中点与终点误差均 `0.0000`、平均置信度 `0.9414`、`.room` 稀疏往返无损 `rt=1`） |
| `WAVE7.DECLARATIVE_TRANSITIONS_AND_100PCT_SSOT` | `pkgs=12 (6v+2a+4t) fix=28/28 diffA=0.3363 diffB=0.2467 ssot=1 mcp=11111` | PASS（全部 12 包 `6 video + 2 audio + 4 transition` 加载、28/28 夹具全绿、转场中点对双图差异 `0.3363 / 0.2467`、全 97 工具 100% SSOT 驱动及 5 项 MCP 新接口全通） |

同步核验既有真权重相关回归项在真实模型安装状态下全部升级命中真实 ONNX 引擎且零回归：
- `ASR_V1_2.sherpa_onnx_runtime_and_sensevoice`：`runtime=1.13.8 tokens=13 vad=silero_onnx`（同进程共存验证）；
- `WAVE5.VOICEOVER_AND_TTS_CLONE`：PASS（Few-shot 声音克隆路由不被 Kokoro 截胡）；
- `WAVE6.SPLEETER_STFT_AND_INJECTION`：`stft_err=0.000000 fp16=1 fb=spleeter_2stems_fp16_onnx mock=mock_spleeter_onnx dsp=native_7stage`；
- `WAVE6.NEURAL_TTS_KOKORO_G2P_AND_CLONE`：`en=43 zh=42 ja=24 kv=54 knote=kokoro-82m-v1.0 ONNX`；
- `WAVE6.SLIMSAM_INTERACTIVE_MATTE`：`backend=slimsam_77_onnx a_c=255 a_bg=1 on_bg_g=254`；
- `WAVE6.DECLARATIVE_FX_PACKAGES`：`pkgs=12 (v=6,a=2,t=4) fix=28/28`。

### 2.2 HTTP MCP 全链路端到端（`pnpm test:mcp:full` 105/105, `called=97/97`）

在 [scripts/mcp-e2e-selftest.mjs](../../scripts/mcp-e2e-selftest.mjs) 扩容基线（`23` 模型含 `4` Bundle、`12` 声明式包 / `28` 夹具、自动只读透传本机 `DIRECTCUT_MODELS_DIR` 与 `DIRECTCUT_ONNXRUNTIME_DLL`）并新增 **3 组 `WAVE7.*`** 端到端用例后，实机输出如下：

- **`WAVE7.directml_gpu_ep_and_real_weights_e2e`**：
  - 实测指标：`ep=directml->cpu->directml(dml=true) spleeter=spleeter_2stems_fp16_onnx(onnx=true,vRms=0.1415,bRms=0.1834) kokoro=kokoro_onnx(sr=48000,rms=0.1339,1036844B) slimsam=slimsam_77_onnx(fgRatio=0.243,onCorner=(16,216,64),onFg=(236,30,34),mae=85.1,saved=12912B)`
  - 端到端打通 `#66 model_manager(action:"set_ep")` 往返切换 `directml → cpu → auto(directml)`、`#92 separate_vocals` 命中真实 `spleeter_2stems_fp16_onnx` 导出非静音人声/伴奏双轨（`vRms=0.1415, bRms=0.1834`）、`#93 generate_speech` 命中真实 `kokoro_onnx` 自动回退 CPU 产出 `1,036,844 B` 48kHz 有效波形（`rms=0.1339`），以及 `#96 interactive_matte` 命中真实 `slimsam_77_onnx` 精准抠出红前景 `(236, 30, 34)`、角部干净透出亮绿底 `(16, 216, 64)`（`fgRatio=0.243, mae=85.1`）并落盘 `12,912 B` 审片原图。
- **`WAVE7.interactive_matte_track_points_e2e`**：
  - 实测指标：`tracks=2 samples=9 conf=0.705 kfs=9,9 roomRT=true`
  - 完整验证对真实运动视频片段调用 `interactive_matte(action:"track_points", sample_step_sec:0.25, window_radius:0.08)`，产出 2 条轨迹、每条 9 关键帧、平均置信度 `0.705`，并经 `interactive_matte(action:"status")` 与 `.room` 保存重载验证 `point_tracks` 100% 无损。
- **`WAVE7.declarative_transition_packages_e2e`**：
  - 实测指标：`pkgs=12(6v+2a+4t) fix=28/28 diffA=55.0 diffB=68.2 saved=536776B mtc=directcut.trans-radial-wipe->directcut.trans-ink-bleed`
  - 完整验证 `#97 manage_fx_packages` 列出 12 包且 `run_fixtures` `28/28` 全绿；对相邻双实拍视频应用 `directcut.trans-glitch-slice`（`slices:18, jitter:0.65, rgb_split:0.75`）于中点 `p=0.5` 抓取实机 WebGPU 帧，与纯 A/B 帧差异达 `55.0 / 68.2` 并落盘 `536,776 B` 审片原图；同步验证 `#86 manage_transition_clip` 在 `trans-radial-wipe` 与 `trans-ink-bleed` 间热切换无误。
- **Wave 6 兼容与全量覆盖**：`WAVE6.neural_stem_and_tts_engine_routing` 同步验证真权重（`spleeter_2stems_fp16_onnx` / `kokoro_onnx` `878,444 B`）与回退分支（显式 `dsp` → `native_7stage`、缺权重 `chatterbox` → `sapi5` `862,988 B`）双轨全绿；`V150.model_manager_http_download_activate_and_delete` 确认 `models=23(bundles=4)`；`MCP.100pct_all_97_tools_called_and_passed` 强制达成 **`called=97/97 missing=none`**。

### 2.3 桌面端 CDP 点击级 UI 自动化（`pnpm test:ui` 20/20）

在 [scripts/ui-e2e-selftest.mjs](../../scripts/ui-e2e-selftest.mjs) 新增 `UI.20_wave7_directml_tracked_matte_and_transition_packages`：

- **实测指标**：`ep="⚡ DirectML GPU · ORT 1.24.4"(cpu->directml[⚡ DirectML GPU · ORT 1.24.4]->auto) bundle="Bundle · 2 files" track="🎯 已追踪 2 点 · 24 关键帧" transPkgs=4 glitchParams=3 shot=919114B`
- **交互路径全覆盖**：
  1. 打开设置 → 模型管理页签（`UI.02` 同步校验 `cards=25`, `onnxReady=true`, `C API v24`），断言 `onnx-ep-badge` 显示 `⚡ DirectML GPU · ORT 1.24.4`，真实操作 `onnx-ep-select` 完成 `cpu → directml → auto` 往返切换，并断言 `model-bundle-badge-slimsam-77-bundle` 渲染 `Bundle · 2 files`；
  2. 选中视频片段并在 `interactive-matte-section` 启用加点后点击 `interactive-matte-track-btn`，异步完成全片段跨帧追点并渲染 `interactive-matte-track-badge`（`🎯 已追踪 2 点 · 24 关键帧`）；
  3. 切换资源库「转场」页签确认 `transition-packages-section` 展示全部 4 张声明式转场包卡片，真实点击 `transition-package-card-directcut.trans-glitch-slice` 应用至片段，断言右侧检查器展开 `transition-pkg-params-directcut.trans-glitch-slice` 的 3 项动态参数滑块，并落盘 `919,114 B` 高清整窗截图；
- **稳定性门禁**：`UI.11_zero_console_errors_and_uncaught_exceptions` 全程 **`exceptions=0, consoleErrors=0`**。

---

## 三、真权重 DirectML GPU vs CPU 实测加速对比（微基准 + 端到端）

### 3.1 单模型 ONNX 推理微基准（Phase 1 `probe_real_onnx_io.py`，ORT 1.24.4）

在 `NVIDIA RTX PRO 6000 Blackwell Workstation Edition`（`device_id=0`）上对已下载并校验的 5 个真实 `.onnx` 模型进行精确输入签名实跑与稳态耗时对比：

| 真实模型文件 | 精确输入 / 输出张量签名 | CPU 建会话 / 稳态 Run | DirectML(`dev=0`) 建会话 / 稳态 Run | GPU 稳态加速比 | DirectML 行为与工程结论 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spleeter-2stems-vocals.fp16.onnx` | `x: FLOAT [2,-1,512,1024]` → `y: FLOAT [2,-1,512,1024]` | `75.6 ms` / **`41.96 ms`** | `231.4 ms` / **`2.63 ms`** | **`16.0×`** | 零报错，输出 finite 与 CPU 吻合 |
| `spleeter-2stems-accompaniment.fp16.onnx` | `x: FLOAT [2,-1,512,1024]` → `y: FLOAT [2,-1,512,1024]` | `58.4 ms` / **`43.36 ms`** | `205.8 ms` / **`2.67 ms`** | **`16.2×`** | 零报错，输出 finite 与 CPU 吻合 |
| `slimsam-77-encoder.onnx` | `pixel_values: FLOAT [-1,3,1024,1024]` → `image_embeddings` & `image_positional_embeddings` `FLOAT [-1,256,64,64]` | `295.5 ms` / **`1,862.44 ms`** | `577.4 ms` / **`37.73 ms`** | **`49.4×`** | 极少量 shape op 回落 CPU warning；Run 正常且精度一致 |
| `slimsam-77-decoder.onnx` | `input_points: FLOAT [-1,-1,-1,2]`, `input_labels: INT64 [-1,-1,-1]`, `image_embeddings`, `image_positional_embeddings` → `iou_scores [-1,-1,3]`, `pred_masks [-1,-1,3,256,256]` | `94.0 ms` / **`15.56 ms`** | `328.7 ms` / **`5.91 ms`** | **`2.6×`** | 极少量 shape op 回落 CPU warning；Run 正常且精度一致 |
| `kokoro-v1.0.onnx` | `input_ids: INT64 [1,-1]`, `style: FLOAT [1,256]`, `speed: FLOAT [1]` → `waveform: FLOAT [1,-1]` | `778.1 ms` / **`177.75 ms`** (`1.625s` @ 24kHz, ~9× RTF) | `CreateSession` OK `1,345 ms` / **`Run` 失败** | CPU 自动回退 | DML `Run` 必败于 `/encoder/F0.1/pool/ConvTranspose` (`0x80070057`)；驱动 Wave 7 实现 `Run` 阶段自动回退 CPU EP |

### 3.2 DirectCut C++20 全管线端到端实测对比（含前后处理与缓存命中）

以下为 `directcut-cli --selftest`（`WAVE7.REAL_WEIGHTS_SPLEETER_AND_SLIMSAM_GPU_VS_CPU` 与 `WAVE7.REAL_WEIGHTS_KOKORO_82M_ZIP64_AND_LEXICON`）在完整 C++20 音视频预处理/后处理管线下的真实端到端对比（同时记录 QA 终验轮与重编回归轮数据）：

| 全链路业务管线（含完整前后处理） | CPU EP 端到端耗时 | DirectML GPU 端到端耗时 | 端到端加速比 | 附加关键实测指标 |
| :--- | :---: | :---: | :---: | :--- |
| **Spleeter 2-stems FP16 神经人声分离**（48k↔44.1k Sinc + 4096-FFT STFT + 双 U-Net `[2,B,512,1024]` + Wiener + 残差守恒 + ISTFT） | **`114.26 ms`**（重编轮 `129.91 ms`） | **`45.80 ms`**（重编轮 `38.31 ms`） | **`2.49×`**（重编轮 **`3.39×`**） | 端到端包含 CPU 侧重采样与 4096-FFT STFT/ISTFT；双轨能量守恒 `vocals + rest == orig` |
| **SlimSAM-77 交互点选抠图（冷帧全流程）**（1024 缩放归一化 + Encoder + Decoder + 三掩码综合择优 + 引导滤波 + 腐蚀/羽化） | **`1,428.59 ms`**（重编轮 `1,545.10 ms`） | **`68.87 ms`**（重编轮 `67.86 ms`） | **`20.74×`**（重编轮 **`22.77×`**） | 前景中心 `c=255`、背景 `bg=0`；端到端压入 70ms 内实现准实时交互 |
| **SlimSAM-77 同帧增删点（16 帧 LRU 命中）**（跳过 Vision Encoder，仅运行 Decoder + 后处理） | — | **`25.85 ms`**（重编轮 `27.63 ms`） | 较冷帧再提速 **`2.66×`** | 较 CPU 冷帧累计提速 **`55.26×`**，画布连续点选丝滑跟手 |
| **Kokoro 82M v1.0 多语种合成**（`auto` 模式自动 CPU 回退 + ZIP64 音色读取 + 扩充词典 G2P + 24k→48k Sinc） | `ep_en=cpu` / `ep_zh=cpu`（自动回退） | —（DML `Run` 失败透明降级） | 零崩溃自动回退 | 英文 `5.08s` (`RMS=0.1303`)、中文 `5.17s` (`RMS=0.1260`)、多音字 `3/3` 全对 |

### 3.3 真机已下载并核验的运行时与模型权重 SHA-256 清单

| 资产路径（`C:\Users\admin\AppData\Local\DirectCut\Models\...`） | 精确体积（Bytes） | SHA-256 校验值 |
| :--- | :---: | :--- |
| `runtime-dml\onnxruntime_dml.dll`（ORT `1.24.4`, API `v24`, DML） | `17,328,152` | `e7eedec6a6f26dc39dc948276a75ef6d2bee3fff944d874ceed0bbd3b97bff40` |
| `runtime-dml\onnxruntime_providers_shared.dll` | `22,040` | `265c8daf29637cb259cac8be9f08f2cd45f3883f0f0e4949cbfddd5b4cbec3b6` |
| `runtime\onnxruntime.dll`（原 CPU ORT `1.28.2`, API `v28`, 完好保留） | `17,136,128` | `422d776ab0e3218260f7f628fcb84606aaa5c21116f720c8619a6da5e0b2e0f9` |
| `spleeter-2stems-bundle\spleeter-2stems-vocals.fp16.onnx` | `19,681,017` | `24cef84aedcd1fe87c0b743ef3370ad34dc1fabf6c9014d6128a75a538c7b668` |
| `spleeter-2stems-bundle\spleeter-2stems-accompaniment.fp16.onnx` | `19,681,024` | `d14cea55793cc531a5875f5f4da08207d1c5ab9292e8e0099a104eecb014fcc0` |
| `slimsam-77-bundle\slimsam-77-encoder.onnx` | `23,276,014` | `9f8433273a6750b587779baa0cf5508111001bf7e7acfcf585d370139fd366d0` |
| `slimsam-77-bundle\slimsam-77-decoder.onnx` | `16,557,892` | `f4514391764fbd56e08e119060d874ecd7d52994bfb1968af159e12d4943b5bb` |
| `kokoro-82m-v1.0\kokoro-v1.0.onnx` | `325,532,232` | `8fbea51ea711f2af382e88c833d9e288c6dc82ce5e98421ea61c058ce21a34cb` |
| `kokoro-82m-v1.0\voices-v1.0.bin`（54 音色 ZIP64 NPZ） | `28,214,398` | `bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d` |
| `kokoro-82m-v1.0\tokenizer.json`（官方 114-token 词表） | `3,497` | `77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34` |

---

## 四、真权重实测暴露的 3 项核心排雷与闭环回归记录

Wave 7 坚持真机下载全部真实开源模型实跑而非停留在 Mock 测试，在 Phase 3 集成回归中一次性暴露并闭环根治了 **3 项唯有加载真权重才会浮现的高危工程缺陷**（无任何绕过或放宽断言）：

1. **`onnxruntime_dml.dll` 与 `sherpa-onnx` (v28) Windows Loader 同进程同名冲突（P0 崩溃 `0xC0000005`，已根治回归）**：
   - **现象**：首次串行执行 `pnpm selftest` 至 `ASR_V1_2.sherpa_onnx_runtime_and_sensevoice` 时进程访问违例崩溃，报错 `The requested API version [28] is not available, only API versions [1, 24] are supported (1.24.4)`。
   - **根因**：[onnx_runtime_runner.cpp](../../native/ai/src/onnx_runtime_runner.cpp) 先加载 `Models/runtime-dml/onnxruntime.dll`（ORT `1.24.4`, API `v24`），占用了进程内模块名 `onnxruntime.dll`；随后 `sherpa_asr.cpp` 加载 `Models/runtime/sherpa-onnx-c-api.dll`（静态导入 `onnxruntime.dll` 且硬编码 `GetApi(28)`），Windows Loader 按 basename 复用了 1.24.4 句柄导致返回 `nullptr` 崩溃。
   - **修复与回归**：将 DirectML 版运行时重命名为独立 basename `Models/runtime-dml/onnxruntime_dml.dll`（保留原 `Models/runtime/onnxruntime.dll` 完好）；更新 `onnx_runtime_runner.cpp` 中 `candidate_library_paths_locked()` 优先探测 `runtime-dml/onnxruntime_dml.dll`，并在 `try_load_library_locked()` 中依据 `base->GetVersionString()` 自动跳过 `v > minor` 的 API 探测消除 stderr 噪声。经 `ctypes` 实测三模块取得独立句柄（`onnxruntime_dml.dll` `1.24.4`/`v24`、`onnxruntime.dll` `1.28.2`/`v28`、`sherpa-onnx-c-api.dll` `1.13.8`），`pnpm selftest` 319/319 零崩溃通过。

2. **SlimSAM-77 真实三候选掩码 `mask[0]` 整图退化选优缺陷（P0 精度 FAIL ×2，已根治回归）**：
   - **现象**：接入真实 SlimSAM-77 后，`WAVE6.SLIMSAM_INTERACTIVE_MATTE`（`a_c=251, a_bg=225`）与 `WAVE7.REAL_WEIGHTS_SPLEETER_AND_SLIMSAM_GPU_VS_CPU`（`c=251, bg=210`）双双失败，背景未能被抠除。
   - **根因**：实机打印真实 ONNX 输出发现，在正点 `(0.50, 0.50)` + 负点 `(0.06, 0.06)` 条件下，`pred_masks` 3 个候选分支中 `mask[0]`（`iou=1.0158`）是全图皆正的整图语义掩码（`center=+4.97, bg=+3.13`），而 `mask[2]`（`iou=1.0028`）才是精确满足提示点约束的物体掩码（`center=+4.67 [a=253], bg=-7.56 [a=0]`）。原 [slimsam_segmenter.cpp](../../native/ai/src/slimsam_segmenter.cpp) 仅按 `argmax(iou)` 盲选导致落入整图掩码。
   - **修复与回归**：升级为在有效非 padding 裁切区计算的多目标综合评分（`iou` + 正点 `+1.5·p_pos` / 违背重罚 `-3.0·(0.5-p_pos)` + 负点 `+1.5·(1-p_neg)` / 违背重罚 `-4.0·(p_neg-0.5)` + 整图/空掩码惩罚 `-2.5`）。重编回归后 `WAVE6.SLIMSAM_INTERACTIVE_MATTE` 达 `a_c=255, a_bg=1, on_bg_g=254`，`WAVE7.*` 达 `c=255, bg=0`，MCP 真机帧 `onCorner=(16,216,64), onFg=(236,30,34), mae=85.1`。

3. **安装 Kokoro 真权重后 `auto` 声音克隆路由被无克隆能力 Kokoro 截胡（P0 回归 FAIL，已根治回归）**：
   - **现象**：安装真实 `kokoro-v1.0.onnx` 与 `voices-v1.0.bin` 后，既有 `WAVE5.VOICEOVER_AND_TTS_CLONE`（`engine="auto"` + `clone_ref_audio_path`，断言 `voice_cloned == true`）失败。
   - **根因**：[neural_tts.cpp](../../native/ai/src/neural_tts.cpp) 在 `auto` 模式尝试 Chatterbox Turbo 缺权重失败后，继续落入后方 `try_run_kokoro_onnx`；因本机已装 Kokoro 权重，直接返回 `ok=true, voice_cloned=false`，吞掉了参考音频并绕过了 `speech_synthesizer.cpp` 的 Few-shot YIN F0/LPC 克隆管线。
   - **修复与回归**：在 `run_neural_tts_synthesize` 中明确拦截：当 `engine == "auto"`（或空）且 `!req.clone_ref_audio_path.empty()` 时，仅尝试 Chatterbox Turbo 与 Pocket TTS（且要求 `out_result.voice_cloned == true`）；两者均缺权重时禁止落入 Kokoro，直接设 `*out_model_missing = true`、`backend_note = "fallback_sapi5_clone: chatterbox/pocket clone models not installed"` 并返回 `false`，透明交由 `speech_synthesizer.cpp` 完成声音克隆。回归后 `WAVE5.VOICEOVER_AND_TTS_CLONE` 与全量 `test:mcp:full` 105/105 全绿。

> **测试基础设施加固附记**：QA 门禁 6 同步将 [scripts/mcp-e2e-selftest.mjs](../../scripts/mcp-e2e-selftest.mjs) 中的 `WAVE5.cli_rpc` 子进程调用重构为 `execFileSync`，根除了 Windows `cmd.exe` 多层引号重定向下偶发吞 stdout 的壳层竞态（压测 30/30 连续稳定通过）。

---

## 五、三图真机视觉审片核验与全部原始日志归档清单

### 5.1 真机渲染帧与 CDP 整窗视觉审片（均已经 `w7-qa` `read_file` 目视核验通过）

| 审片对象 | 真机产物路径 | 体积 & 关键指标 | 目视审片结论 |
| :--- | :--- | :--- | :--- |
| **真权重 SlimSAM-77 DirectML GPU 抠图帧** | `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\wave7_verify_slimsam_real.png` | `12,912 B`，`fgRatio=0.243`，`MAE=85.1` | DirectML GPU 跑真实 `slimsam_77_onnx`，红色矩形与金色内徽前景精准保留 `(236, 30, 34)`、外围深蓝背景干净透出底层亮绿 `(16, 216, 64)`，2.5px 柔化边缘平滑无伪影 |
| **声明式双纹理转场包 WebGPU 中点帧** | `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\wave7_verify_trans_glitch_slice.png` | `536,776 B`，`diffA=55.0`，`diffB=68.2` | 双实拍视频应用 `directcut.trans-glitch-slice`（`p=0.5`, `slices=18`），18 条水平故障切片交错位移与三色 RGB 色散分离层次分明、无撕裂黑块 |
| **桌面端 Wave 7 CDP 高清整窗截图** | `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\wave7_ui_final.png` | `919,114 B`，`exceptions=0` | 顶栏 `RTX PRO 6000 / MCP 97` 清晰无遮挡；左侧清晰展示 4 张 `WGSL TRANS` 扩展转场包卡片；中央预览画布同步渲染 SlimSAM 抠图与跨帧追点绿 `+` / 红 `-` 动态圆点及跟随徽章；右侧检查器完整呈现「故障切片位移转场」3 项动态参数滑块，全屏零重叠、零溢出 |

### 5.2 全部原始日志归档路径

全部实测、探查与重编日志完整保留于 `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\scratch\`：

- **8 大门禁终验日志**：
  - 门禁 1（全 97 工具 100% SSOT 零漂移）：`wave7_qa_1_ssot.log`
  - 门禁 2（原生 `--selftest` 319/319，含 6 项 `WAVE7.*`）：`wave7_qa_2_selftest.log`
  - 门禁 3（色卡与多格式往返 `--format-check`）：`wave7_qa_3_format.log`
  - 门禁 4（4K60+ 与倒放基准 `--bench`）：`wave7_qa_4_bench.log`
  - 门禁 5（桌面端单测 82/82 + 类型检查 + 构建）：`wave7_qa_5_desktop.log`
  - 门禁 6（全量 HTTP MCP 105/105, `called=97/97`）：`wave7_qa_6_mcp_full.log`
  - 门禁 7（真机 Electron CDP UI 20/20, `0 errors`）：`wave7_qa_7_ui.log`
  - 门禁 8（图标核验与 `release:dry-run v1.5.0`）：`wave7_qa_8_release.log`
- **Phase 1 真权重探查与同进程 DLL 隔离日志**：
  - `probe_real_onnx_io.py`、`wave7_probe_report.json`、`wave7_weights_*.log`、`wave7_weights_dml_rename.log`
- **Phase 3 UI 构建与排雷修复后串行重编日志**：
  - `wave7_ui_build.log`、`wave7_rebuild_ssot.log`、`wave7_rebuild_native.log`、`wave7_rebuild_addon.log`、`wave7_rebuild_selftest.log`、`wave7_rebuild_addon_smoke.log`
