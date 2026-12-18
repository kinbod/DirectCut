# DirectCut Wave 5 全栈双轨与 95 工具 100% 覆盖验收报告

> **测试对象**：DirectCut Wave 5（全栈 11 项 Concat 对标能力、C++20 核心/GPU/媒体/音频/AI/MCP/N-API/CLI、React 桌面端及 5 项按需 OSS 模型目录，版本 `1.5.0`）  
> **实测结论**：全栈 7 大发布级双轨门禁 **100% 零失败通过**——`selftest` **308/308**、`format-check` **PASS**（`max_abs_err=1/255`）、`bench` **PASS**（4K 3 层 Resident Cache **`322.50 fps`**）、`test:unit` **77/77**、`typecheck+build` **0 errors**、`test:mcp:full` **99/99**（**`called=95/95 missing=none`**）、`test:ui` **18/18**（**`exceptions=0, consoleErrors=0`**）、`make-icon --check & release:dry-run` **PASS (`DRY-RUN OK v1.5.0`)**。

---

## 一、全量 7 大双轨门禁实测总表

| 门禁序号 | 验收命令 | 实测结果 & 耗时 | 关键实测指标 |
| :---: | :--- | :--- | :--- |
| **1** | `pnpm selftest` | **308 passed, 0 failed** (`SELFTEST OK`, `27.07s`) | 覆盖全部 9 项 `WAVE5.*` 与 10 项 `PROP.*` 形式化属性不变量 |
| **2** | `pnpm format-check` | **`FORMAT_CHECK OK`** (`3.36s`) | Film Print 6 色卡 + 256 灰阶 `max_abs_err=1/255, MAE=0.3093, RMSE=0.3711`；H.264 16:9 (`77.57 fps`) / 9:16 (`86.08 fps`)、HEVC 16:9 (`114.94 fps`) / 9:16 (`90.96 fps`) 与 HEVC 10-bit HLG/PQ 全 PASS |
| **3** | `pnpm bench` | **`BENCH OK`** (`6.29s`) | NVIDIA RTX PRO 6000 Blackwell [Vulkan]：4K 32³ LUT **`136.24 fps`** (`7.34 ms`)；4K 3 层 **`95.37 fps`** (`10.48 ms`)；Staging Ring 4K **`128.68 fps`** / 1080p **`180.23 fps`**；GPU Static Cache 4K **`322.50 fps`** (`hits=51, uploads=3, 2.51×`)；1080p 静态快路径导出 **`339.54 fps`** (`reused=149/150`) / 动态 SPSC **`110.02 fps`**；ScrubCache `mmap` **`1,107.89 fps`** |
| **4** | `pnpm test:unit && pnpm typecheck && pnpm build` | **77/77 pass** (`29 suites, 0 fail`) / **0 errors** (`5.51s`) | `tsc --noEmit`（node + web）0 错；`electron-vite build` 成功（`out/main/index.js 335.69 kB`, `out/preload/index.js 14.27 kB`, `out/renderer/assets/index-y3239Q9A.js 562.47 kB`） |
| **5** | `pnpm test:mcp:full` | **99 passed, 0 failed** (`MCP SELFTEST OK`, `29.57s` / suite `28.94s`) | 强制 100% 全软件覆盖 **`called=95/95 missing=none`**；含 4 组 `WAVE5.*` E2E、代理创建/解码/清理、`ffprobe` 校验 AV1 8/10-bit 与 TTS 克隆 WAV、`directcut-cli rpc` |
| **6** | `pnpm test:ui` | **18 passed, 0 failed** (`UI E2E SELFTEST OK`, `39.97s` / suite `39.66s`) | 纯 Node CDP 点击级验证，`UI.18_wave5_ui_panels_and_controls` + Esc 关窗，`exceptions=0 consoleErrors=0` |
| **7** | `node scripts/make-icon.mjs --check && pnpm release:dry-run` | **PASS** (`0.85s`) | `icon.png` (`221,361 B`) / `icon.ico` (`64,373 B`) / `icon.icns` (`372,842 B`) 与版本号一致（`1.5.0`），`DRY-RUN OK (v1.5.0)` |

---

## 二、Wave 5 专项实测明细（C++20 / HTTP MCP / CDP UI）

### 2.1 C++20 原生引擎（`directcut-cli --selftest` 9 项 `WAVE5.*`）

| 套件项 | 实测日志输出与精确指标 | 验证结论 |
| :--- | :--- | :--- |
| `WAVE5.FX_MASK_KEYFRAMES` | `fx=0.500000 mx=0.500000 diff=719850` | PASS（动态 `fx:*` / `mask:*` 关键帧插值与图像像素演进） |
| `WAVE5.SPEED_CURVE_PRESETS` | 6 套曲线预设 + 多点 Simpson 积分 / 40 步二分往返与倒放镜像对称 | PASS |
| `WAVE5.MULTI_MASK_SDF_BOOL` | `cnt1=4608 add=8064 sub=3456 int=1152` | PASS（6 形状 SDF + 400B `MaskStackUniform` Add/Sub/Intersect 布尔叠加） |
| `WAVE5.CHROMA_KEY_V2` | `green=255 matte_c=255` | PASS（光域 ChromaKey V2 抠像、边缘抑色、阴影补偿与 `view_matte` 诊断） |
| `WAVE5.STABILIZE_AND_ENHANCE_2K` | `lk=(5.997780,-3.993387,inl=85) enh=640x360 enh2k=2560x1440` | PASS（LK+RANSAC 相似运动估计 85 内点与 2560×1440 2K 增强） |
| `WAVE5.VOCAL_SEPARATION_AND_VOICE_FX` | `stem_diff=0.372462` | PASS（双轨人声/伴奏独立增益混音与 8 变声/一键净化） |
| `WAVE5.VOICEOVER_AND_TTS_CLONE` | `VoiceoverRecorder` 确定性录音与 YIN F0 + 16 阶 LPC 克隆合成 | PASS |
| `WAVE5.AV1_AND_PROXY` | `proxy=1 prg=1 enc8=av1 enc10=av1` | PASS（1/4 All-Intra 代理生成、清理及 AV1 8/10-bit 编码） |
| `WAVE5.CLI_RPC_AND_ROOM_ROUNDTRIP` | `directcut-cli rpc` 批量调用与 `.room`/`.dcut` 稀疏序列化无损往返 | PASS |

### 2.2 HTTP MCP 全链路端到端（`pnpm test:mcp:full` 99/99, `called=95/95`）
- `WAVE5.masks_chromakey_v2_keyframes_speed_and_object_matte`：`masks=3 fxKf=0.5 maskKf=0.5 pxDiff=true subj=object curvePts=3`
  - 验证 `#90 manage_masks` 添加 3 层 SDF 蒙版（Add/Subtract/Intersect）及 ChromaKey V2 参数；`manage_keyframes` 写入 `fx:*` 与 `mask:*` 关键帧精确求值 `0.5`；`set_speed_ramp` 应用 `montage` 与 3 点手绘 `curve_points`；`set_effects` 验证 `portrait_matte.subject_type="object"` 通用物体抠图分流。
- `WAVE5.stabilize_enhance_2k_and_proxies`：`stabOk=true enhEdge=2560 proxyReady=ready(true) purged=true`
  - 验证 `#91 enhance_and_stabilize` 分析生成 `.stab` 轨迹并启用 2560px 2K 增强；验证 `#95 manage_proxies` 启用、构建 1/4 All-Intra `.proxy.mp4`、触发 `get_frame` 预览解码及 `purge` 彻底删除磁盘缓存。
- `WAVE5.vocals_tts_clone_voiceover_and_one_click_captions`：`stems=729644/729644B vo=65324B tts=475148/454988B voices=2 styled=cinema_clean`
  - 验证 `#92 separate_vocals` 双滑块调音与双 48kHz WAV Stem 导出（各 `729,644 B`）；`#94 record_voiceover` 合成录音落轨（`65,324 B`）、实时 VU 表读数与变声/净化；`#93 generate_speech` 本地 TTS（`475,148 B`）与参考音频 Few-shot 克隆（`454,988 B`）落轨；`transcribe_media` / `set_captions` `one_click_styled=true` 一键美化字幕。
- `WAVE5.cli_rpc_and_full_av1_export`：`rpc(arr=2 proxy=true) av1=av1_nvenc(249881B,av1) av1_10=av1_nvenc(261961B,av1,yuv420p10le)`
  - 验证 `directcut-cli rpc` 批量阵列请求；验证 `export` 导出 AV1 8-bit（`249,881 B`）与 AV1 10-bit（`261,961 B`），经 `ffprobe` 解析编码与像素格式确认为 `av1 (yuv420p)` 与 `av1 (yuv420p10le)`，克隆音频流确认为 `pcm_s16le, 48000Hz, 2ch, 2.3695s`。
- `MCP.100pct_all_95_tools_called_and_passed`：**`called=95/95 missing=none`**。

### 2.3 桌面端 CDP 点击级 UI 自动化（`pnpm test:ui` 18/18）
- `UI.18_wave5_ui_panels_and_controls`：`proxy=true kfWide=true matteObj=true mask=true enh=true stab=true tts=true vo=true speed=true audio=true av1=true/true 4k60=true shots=930592/907471/678855B`
  - 覆盖 Wave 5 全套 `data-testid` 交互：`top-bar-proxy` / `settings-proxy-*`、`keyframe-expand-btn` & `keyframe-wide-modal`（含 Esc 关窗）、`matte-subject-object`、`masks-section` / `btn-add-mask`、`enhance-section` / `stabilize-section`、`tts-panel` / `voiceover-bar`、`speed-curve-editor`、`vocal-gain-slider` / `voice-fx-section`、`export-codec-select`（`av1`/`av1_10bit`）与 `export-preset-4k60`。
- `UI.11_zero_console_errors_and_uncaught_exceptions`：**`exceptions=0 consoleErrors=0`**。

---

## 三、测试暴露的真实缺陷与闭环根治记录

1. **Windows 代理文件清理句柄占用 Bug（真实源码 Defect，已根治）**：
   - **现象**：首轮 `pnpm test:mcp:full` 中 `WAVE5.stabilize_enhance_2k_and_proxies` 报 `purged=false`，因预览路径 `get_frame` 触发 `DecoderPool` / `ScrubCache` 打开 `.proxy.mp4` 句柄，随后的 `manage_proxies(purge)` 未释放句柄即调用 `fs::remove`，在 Windows 下引发文件锁失败。
   - **修复**：在 [mcp_tools_wave5.cpp](../../native/mcp/src/mcp_tools_wave5.cpp)（`manage_proxies` 的 `purge` 分支）与 [addon.cpp](../../native/addon/src/addon.cpp)（`PurgeProxiesNative`）中于 `wait_proxies_idle(2000)` 之后清理 `decoders_` / `preloader` 与 `ScrubCache::clear_shared_pool()` 再执行 `purge_proxies`；`native/cli/src/main.cpp` 同步移除手工绕过代码，直接通过 MCP 端到端验证。
   - **复测**：串行重编 `native` + `addon` 后，`pnpm selftest`（`308/308`）与 `pnpm test:mcp:full`（`99/99`, `purged=true`）全绿。
2. **宽幅关键帧编辑器未聚焦时 Esc 关闭失效（UX Defect，已根治）**：
   - **修复**：在 [KeyframeEditor.tsx](../../apps/desktop/src/renderer/src/components/KeyframeEditor.tsx) `wideOpen` 挂载 `window.addEventListener('keydown', ..., true)` 监听 `Escape` 并补充 `tabIndex={-1}`，经 `test:unit`（`77/77`）、`build` 与 `pnpm test:ui`（`18/18`）复测通过。

---

## 四、实拍抽检与视觉核验产物清单

测试阶段已通过 `read_file` 人工审片核验以下真实渲染帧与桌面端 CDP 全窗口截图，结论均为 **画面清晰、色彩还原准确、无黑屏/花屏/文字溢出或遮挡重叠**：
- **多蒙版 SDF + ChromaKey V2 + 动态关键帧合成帧**：`C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\scratch\wave5_frames\wave5_composite_mask_chroma_kf.png`
- **ChromaKey V2 Matte 诊断视图**：`C:\Users\admin\.gemini\antigravity\brain\ad484bfc-ffa4-48a9-ad10-a3aad1376544\scratch\wave5_frames\wave5_chroma_view_matte.png`
- **AV1 8/10-bit & TTS 克隆实拍产物**：`wave5_av1_8bit.mp4`、`wave5_av1_10bit.mp4`、`wave5_tts_cloned.wav`（同位于 `wave5_frames/` 目录）
- **桌面端 CDP 真实界面截图**：
  - 宽幅关键帧曲线编辑器弹窗：`C:\Users\admin\.gemini\antigravity\brain\e302eccd-8e65-4a68-b4a5-e7bbda87ff75\wave5_ui_01_keyframe_wide_modal.png`（`930,592 B`）
  - 多蒙版 SDF、TTS 克隆、旁白录音条与代理控件：`C:\Users\admin\.gemini\antigravity\brain\e302eccd-8e65-4a68-b4a5-e7bbda87ff75\wave5_ui_02_masks_tts_voiceover.png`（`907,471 B`）
  - AV1 10-bit 与 4K60 预设导出弹窗：`C:\Users\admin\.gemini\antigravity\brain\e302eccd-8e65-4a68-b4a5-e7bbda87ff75\wave5_ui_03_export_av1_4k60.png`（`678,855 B`）
