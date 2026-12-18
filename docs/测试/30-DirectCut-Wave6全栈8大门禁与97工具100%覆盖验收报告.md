# DirectCut Wave 6 全栈 8 大门禁与 97 工具 100% 覆盖验收报告

> **测试对象**：DirectCut Wave 6（通用多张量 ONNX/FP16 与 8 槽 LRU、本地神经语音 Kokoro 82M / Chatterbox / Pocket、Spleeter 2-stems FP16 4096-FFT 分离、SlimSAM-77 / OKLab Geodesic 交互点选抠图、8 个开放声明式 WGSL/FFmpeg 特效包、97 工具 SSOT 零漂移代码生成及 8 项按需 0 捆绑开源模型生态，版本 `1.5.0`）  
> **实测结论**：全栈 **8 大发布级双轨门禁 100% 零错误、零失败通过**——`codegen --check --strict-cpp` **97/97 (`sha256=aac90ae4fbba`)**、`selftest` **313/313**（含 5 项 `WAVE6.*`）、`format-check` **PASS**（`max_abs_err=1/255, MAE=0.3093`）、`bench` **PASS**（Dual-Slot 4K 3 层 **`141.32 fps`** / 1080p 静态导出 **`351.16 fps`**）、`desktop test:unit + typecheck + build` **79/79 & 0 errors**、`test:mcp:full` **102/102**（**`called=97/97 missing=none`**）、`test:ui` **19/19**（含 `UI.19`，**`exceptions=0, consoleErrors=0`**）、`make-icon --check & release:dry-run` **PASS (`DRY-RUN OK v1.5.0`)**，并完成 3 张真机视觉审片核验与 3 项实测原生 Bug 闭环根治回归。

---

## 一、全量 8 大双轨门禁实测总表

所有门禁均在真机环境按严格顺序串行执行，全部返回码 `RC=0`：

| 门禁序号 | 验收命令 | 实测结果 & 耗时 | 关键实测指标 |
| :---: | :--- | :--- | :--- |
| **1** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS** (`0.13s`) | `OK (check+strict-cpp): total=97 v1.5.0 sha256=aac90ae4fbba \| mcp_schemas.cpp=97/97 (100% synced)` |
| **2** | `pnpm selftest` | **313 passed, 0 failed** (`SELFTEST OK`, `25.65s`) | 覆盖全部 5 项 `WAVE6.*`、9 项 `WAVE5.*` 与 10 项 `PROP.*` 确定性硬断言 |
| **3** | `pnpm format-check` | **`FORMAT_CHECK OK`** (`3.38s`) | NVIDIA RTX PRO 6000 [Vulkan]：32³ LUT **`MAE=0.3093, RMSE=0.3711, max_abs_err=1/255`**；H.264 16:9 (`78.0 fps`) / 9:16 (`89.0 fps`)、HEVC 16:9 (`118.0 fps`) / 9:16 (`96.2 fps`)、HEVC 10-bit HLG & PQ 全 PASS |
| **4** | `pnpm bench` | **`BENCH OK`** (`5.92s`) | 4K 32³ LUT **`136.43 fps`** (`7.33 ms`)；4K 3 层 **`101.19 fps`** (`9.88 ms`)；Dual-Slot Staging Ring 4K **`141.32 fps`** (`7.08 ms`, `reuses=18`) / 1080p 预览 **`188.38 fps`** (`5.31 ms`)；GPU 静态常驻缓存 4K **`151.51 fps`** (`6.60 ms`, `hits=51`)；倒放 1080p D3D11VA **`116.20 fps`** (`8.61 ms`) / 4K **`23.22 fps`** / ScrubCache `mmap` **`1,387.63 fps`** (`0.72 ms`)；1080p NVENC 导出静态快路径 **`351.16 fps`** (`427.15 ms`, `149/150` 复用) / 动态 SPSC + LUT **`119.42 fps`** (`1256.08 ms`) |
| **5** | `pnpm --filter @directcut/desktop test:unit && typecheck && build` | **79 passed, 0 failed**（30 suites）/ **0 errors** (`4.77s`) | `tsc --noEmit`（node + web）0 错；`electron-vite build` 0 错（`out/main/index.js 396.14 kB` `278ms`、`out/preload/index.js 14.62 kB` `12ms`、`out/renderer/assets/index-zI1jQZbM.js 615.91 kB` `1.17s`） |
| **6** | `pnpm test:mcp:full` | **102 passed, 0 failed** (`MCP SELFTEST OK`, `29.39s` / 套件 `28.72s`) | 强制 100% 全软件覆盖 **`called=97/97 missing=none`**；含 3 组 `WAVE6.*` 真机 E2E、19 项原生模型目录断言及 `WAVE5.*` AV1 8/10-bit 与人声分离回归 |
| **7** | `pnpm test:ui` | **19 passed, 0 failed** (`UI E2E SELFTEST OK`, `44.61s` / 套件 `44.23s`) | 纯 Node CDP 点击级验证，`UI.19_wave6_slimsam_fx_packages_and_neural_engines` 全过，**`exceptions=0, consoleErrors=0`** |
| **8** | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS** (`0.86s`) | `icon.png` (`221,361 B`) / `icon.ico` (`64,373 B`) / `icon.icns` (`372,842 B`) OK；Version parity `1.5.0`、SSOT `97/97`、`SHA256SUMS` (`203B`) / `latest.yml` (`533B`) / `appcast.xml` (`1445B`) 干跑预览 PASS，`DRY-RUN OK (v1.5.0)` |

---

## 二、Wave 6 专项实测明细（C++20 / HTTP MCP / CDP UI）

### 2.1 C++20 原生引擎（`directcut-cli --selftest` 5 项 `WAVE6.*`）

| 套件项 | 实测日志输出与精确指标 | 验证结论 |
| :--- | :--- | :--- |
| `WAVE6.SPLEETER_STFT_AND_INJECTION` | `stft_err=0.000000 fp16=1 fb=native_7stage mock=mock_spleeter_onnx dsp=native_7stage` | PASS（4096-FFT COLA STFT/ISTFT 重构误差 `0.000000`、FP16 编解码、无循环依赖注入 mock 与 `dsp`/缺模型回退 `native_7stage`） |
| `WAVE6.NEURAL_TTS_KOKORO_G2P_AND_CLONE` | `en=43 zh=43 ja=24 kv=54 knote=fallback_sapi5: kokoro-82m-v1.0 not installed` | PASS（Kokoro 114-token IPA G2P 英/中/日 token 编码、54 款音色元数据表及缺模型优雅回退 SAPI5 诊断信息） |
| `WAVE6.SLIMSAM_INTERACTIVE_MATTE` | `backend=builtin_geodesic_cv a_c=255 a_bg=0 on_bg_g=255` | PASS（OKLab Geodesic 测地距离分割，前景中心 Alpha `255`、背景 `0`、叠加绿底透出 `G=255`） |
| `WAVE6.DECLARATIVE_FX_PACKAGES` | `pkgs=8 (v=6,a=2) fix=16/16` | PASS（首批 8 个声明式特效包发现加载、6 视觉 WGSL 管线编译渲染 + 2 音频 FFmpeg 滤镜链，全部 16/16 确定性夹具通过） |
| `WAVE6.MCP_97_SSOT_PARITY` | `tools=97/97 im=1 fx=1` | PASS（`tools/list` 精确 97 工具与 SSOT 零漂移，`#96 interactive_matte` 与 `#97 manage_fx_packages` 完整可用） |

### 2.2 HTTP MCP 全链路端到端（`pnpm test:mcp:full` 102/102, `called=97/97`）

在 [scripts/mcp-e2e-selftest.mjs](../../scripts/mcp-e2e-selftest.mjs) 升级至 97 工具门禁（`MCP.tools_list_97`、`wsSys.tool_count === 97`、`model_manager` 19 项原生模型目录断言与 `MCP.100pct_all_97_tools_called_and_passed`）基础上，3 项 Wave 6 端到端用例实机输出如下：

- **`WAVE6.interactive_matte_e2e_and_visual_frame`（`#96 interactive_matte`）**：
  - 实测指标：`pts=3 backend=builtin_geodesic_cv fgRatio=0.245 offCorner=(18,42,224) onCorner=(16,216,64) onFg=(236,30,34) mae=84.1 saved=12700B`
  - 完整验证 `add_point`（添加前景 `+` 点与背景 `-` 点）、`status`、`set_params`（调整 `feather`/`invert`）与 `preview`；对比关闭前角部深蓝 `(18, 42, 224)` 与开启后透出下方亮绿底色 `(16, 216, 64)`，前景中心保持高饱和红 `(236, 30, 34)`，整帧差异 `MAE=84.1`，真实帧落盘 `12,700 B`。
- **`WAVE6.manage_fx_packages_e2e_and_crt_gpu_frame`（`#97 manage_fx_packages`）**：
  - 实测指标：`pkgs=8(v=6,a=2) fixtures=16/16 crtParams=scanlines,curvature,glow crtMae=44.60 saved=548497B removed=1`
  - 完整验证 `list`（8 包：6 视觉 + 2 音频）、`inspect`（检查 `directcut.crt-phosphor` 的 `scanlines,curvature,glow` 参数与夹具）、`reload`、`run_fixtures`（16/16 全过）、`apply`（GPU 渲染 CRT 效果与原帧产生显著变化 `MAE=44.60`，实帧落盘 `548,497 B`）及 `remove` 清理。
- **`WAVE6.neural_stem_and_tts_engine_routing`（`#92 separate_vocals` & `#93 generate_speech`）**：
  - 实测指标：`stemAuto=native_7stage(onnx=false,729644/729644B) stemDsp=native_7stage(onnx=false,729644/729644B) kokoroVoices=54(af_heart=true,zf_xiaoxiao=true) kokoro=sapi5[fallback_sapi5: kokoro-82m-v1.0 not installed](859148B) chatterbox=sapi5[fallback_sapi5: chatterbox-turbo-onnx not installed](862988B)`
  - 验证 `#92` 透传 `stem_engine: "auto" | "dsp"` 返回 `stem_engine`/`engine`/`used_onnx` 且导出有效双轨 48kHz WAV（各 `729,644 B`）；验证 `#93` `list_voices` 完整返回 54 款 Kokoro 音色（含 `af_heart`、`zf_xiaoxiao`），并验证 `engine: "kokoro"` 与 `engine: "chatterbox"` 缺本地模型时优雅回退 SAPI5 产出有效 48kHz WAV（`859,148 B` / `862,988 B`）且 `backend_note` 精确可读。
- **全量覆盖与回归**：`MCP.100pct_all_97_tools_called_and_passed` 达成 **`called=97/97 missing=none`**；既有 `WAVE5.vocals_tts_clone_voiceover_and_one_click_captions` 与 `WAVE5.cli_rpc_and_full_av1_export`（AV1 8/10-bit）同步全绿通过。

### 2.3 桌面端 CDP 点击级 UI 自动化（`pnpm test:ui` 19/19）

在 [scripts/ui-e2e-selftest.mjs](../../scripts/ui-e2e-selftest.mjs) 新增 `UI.19_wave6_slimsam_fx_packages_and_neural_engines`：
- **实测指标**：`pins=true/true pills=true/true imEng=true fxPkgs=8 crtParams=3 escClose=true ttsEng=true stemEng=true shot=1747778B`
- **交互路径全覆盖**：点击开启 `interactive-matte-toggle` 与 `interactive-matte-pick-btn` 进入点选模式 → 在 `interactive-matte-canvas` 上真实左键添加绿色 `+` 前景点与右键添加红色 `-` 背景点 → 断言出现 `interactive-matte-pin-0/1` 与 `interactive-matte-points-list` 胶囊并切换 `interactive-matte-engine-select` → 切换 FX 页签确认 `fx-packages-section` 渲染全部 8 张声明式特效包卡片并真实点击应用 `directcut.crt-phosphor` → 断言右侧检查器展开 3 项动态参数滑块（`fx-pkg-params-directcut.crt-phosphor`）→ 按 `Escape` 退出点选模式 → 验证 `tts-engine-select`（5 引擎）与 `stem-engine-select`（3 引擎）可正常切换，并保存 `1,747,778 B` 高清整窗截图。
- **稳定性门禁**：`UI.11_zero_console_errors_and_uncaught_exceptions` 全程 **`exceptions=0, consoleErrors=0`**。

---

## 三、测试暴露的真实缺陷与闭环排雷回归记录

本轮 Wave 6 集成与全栈 8 门禁实机测试共拦截并根治 **3 项底层 C++ 原生真实 Bug**，无任何绕过或放宽断言：

1. **`wgpu-native` `WGPUErrorFilter_Internal` 触发底层 Rust Panic（Phase 3 `--selftest` 暴露，已根治回归）**：
   - **现象**：首次执行 `pnpm selftest` 至 `WAVE6.DECLARATIVE_FX_PACKAGES` 时进程崩溃退出（exit code `3221226505`），底层输出 `thread '<unnamed>' panicked at src\lib.rs:2767:18: invalid error filter`。
   - **根因**：[wgpu_compositor.cpp](../../native/gpu/src/wgpu_compositor.cpp) 中 `get_or_compile_fx_package_pipeline`（原 L1786 / L1857 及配对 pop）在着色器/管线编译错误隔离时压入了 `WGPUErrorFilter_Internal`，而当前链接的 `wgpu-native` Rust `device_push_error_scope` 尚不支持 `Internal` 过滤器，会直接 `panic!`。
   - **修复与回归**：移除两处 `WGPUErrorFilter_Internal` push/pop，仅保留当前 `wgpu-native` 支持的 `WGPUErrorFilter_Validation`；同时在 `ensure_device_only_initialized` 与 `WgpuCompositor::initialize` 两处 `WGPUDeviceDescriptor` 中配置线程安全、无悬空引用的 `uncapturedErrorCallbackInfo` 回调作为兜底防线。串行重编后 `WAVE6.DECLARATIVE_FX_PACKAGES`（`pkgs=8 (v=6,a=2) fix=16/16`）与全量 `selftest`（`313/313`）零异常通过。

2. **Electron pnpm 嵌套路径下 `FxPackageRegistry` 扫描返回 0 个特效包（P0，门禁 6 暴露，已根治回归）**：
   - **现象**：首轮 `pnpm test:mcp:full` 在真实 Electron 进程内调用 `manage_fx_packages` 返回 `loadedCount=0, packages=[], searchDirs=[]`；最小复现 `process.chdir('apps/desktop'); reloadFxPackages()` 精确复现。
   - **根因**：[fx_package_loader.cpp](../../native/gpu/src/fx_package_loader.cpp) 原 `collect_default_search_roots()` 仅将 `exe_dir` 向上回溯 5 层、将 `cwd` 回溯 1 层；而 pnpm 下 `electron.exe` 真实位于 `node_modules/.pnpm/electron@35.7.5/node_modules/electron/dist/electron.exe`（距仓库根 **6 层**），Electron 启动 `cwd` 为 `apps/desktop`（距仓库根 **2 层**），两者均未能触及仓库根 `resources/fx-packages`；同文件 `find_default_shader_dir()` 亦存在相同深度不足问题。
   - **修复与回归**：新增跨平台 `get_current_module_dir()`（Windows 使用 `GetModuleHandleExW(FROM_ADDRESS | UNCHANGED_REFCOUNT)` + `GetModuleFileNameW`，macOS/Linux 使用 `dladdr`）向上回溯 `depth <= 6`；同步将 `exe_dir` 扩至 `depth <= 8`、`cwd` 改为循环向上 `depth <= 5`，并对 `find_default_shader_dir()` 执行同标准放宽。串行重编 `native` + `addon` 后，最小复现验证输出 `loadedCount=8 pkgs=8`，全量 `test:mcp:full`（`pkgs=8(v=6,a=2) fixtures=16/16`）与 `test:ui`（`fxPkgs=8`）均 100% 通过。

3. **`room_io.cpp` 误将 `VoiceIsolation.vocal_gain` / `background_gain` 钳制为 `[0.0, 4.0]`（P0 回归，门禁 6 暴露，已根治回归）**：
   - **现象**：首轮 `pnpm test:mcp:full` 中 `WAVE5.vocals_tts_clone_voiceover_and_one_click_captions` 失败，`separate_vocals({action:"set_mix", sep_mode:"vocals_only"})` 返回 `"vocal_gain": 4`（预期 `100`），人声被错误衰减至 4%。
   - **根因**：全栈契约（`mcp_tools_wave5.cpp`、`audio_mastering.cpp`、`types/project.ts`）均为百分比 `[0.0, 200.0]`，Wave 6 编辑 [room_io.cpp](../../native/core/src/room_io.cpp) 时在 `clip_from_json` 与 `sanitize_sequence_fields` 中误将增益钳制为 `[0.0, 4.0]`，导致每次 `mutate()` 后的 `sanitize_project()` 截断合法百分比数值。
   - **修复与回归**：将 `room_io.cpp` 中 `clip_from_json`（L1056–1069）与 `sanitize_sequence_fields`（L1783–1788）的 `vocal_gain` / `background_gain` 钳制范围全部恢复为 `[0.0, 200.0]` 并补齐 `std::isfinite` 防护，同时核查 `types.hpp` 与 `editor_model.cpp` 确认无残留。串行重编后全量 8 大门禁重跑零失败通过。

---

## 四、三图真机视觉审片核验与原始日志归档清单

### 4.1 真机渲染帧与 CDP 整窗视觉审片（均已亲自 `read_file` 目视核验通过）

| 审片对象 | 真机产物路径 | 体积 & 关键指标 | 目视审片结论 |
| :--- | :--- | :--- | :--- |
| **交互式点选抠图真机帧** | `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\wave6_verify_interactive_matte.png` | `12,700 B`，`MAE=84.1` | 深蓝背景被完整抠除并透出下方亮绿底色，中央红黄高对比主体锐利保留，边缘羽化平滑自然 |
| **声明式 CRT 特效包 GPU 帧** | `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\wave6_verify_fx_package_crt.png` | `548,497 B`，`MAE=44.60` | 海边咖啡实拍视频帧呈现清晰复古水平扫描线、桶形曲面畸变暗边及 RGB 荧光辉光色散 |
| **桌面端 CDP 高清整窗截图** | `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\wave6_ui_final.png` | `1,747,778 B`，`exceptions=0` | 顶栏 `RTX PRO 6000` / `MCP 97` 零遮挡、左侧 8 张声明式特效包卡片清晰完整、中央 1080×1920 WebGL2-PBO (`4.5ms`) 预览画布同步渲染交互点选（绿 `+1` / 红 `-2`）抠图与 CRT 扫描线曲面效果、右侧检查器 3 项动态参数滑块整齐无溢出、底部多轨时间轴零错位零乱码 |

### 4.2 全部原始测试与重编日志路径

全部验证日志均完整保留于 `C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\scratch\`：

- **8 大门禁终验日志**：
  - 门禁 1（SSOT 97/97 零漂移）：`wave6_qa_1_ssot.log`
  - 门禁 2（原生 `--selftest` 313/313）：`wave6_qa_2_selftest.log`
  - 门禁 3（色卡与多格式往返 `--format-check`）：`wave6_qa_3_format.log`
  - 门禁 4（4K60+ 与倒放基准 `--bench`）：`wave6_qa_4_bench.log`
  - 门禁 5（桌面端单测 79/79 + 类型 + 构建）：`wave6_qa_5_desktop.log`
  - 门禁 6（全量 HTTP MCP 102/102, `called=97/97`）：`wave6_qa_6_mcp_full.log`
  - 门禁 7（真机 Electron CDP UI 19/19, `0 errors`）：`wave6_qa_7_ui.log`
  - 门禁 8（图标核验与 `release:dry-run v1.5.0`）：`wave6_qa_8_release.log`
- **P0 修复后串行重编与复现验证日志**：
  - `wave6_rebuild_native.log`、`wave6_rebuild_addon.log`、`wave6_rebuild_repro.log`、`wave6_rebuild_selftest.log`
