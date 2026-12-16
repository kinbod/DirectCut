> **语言 / Languages**: [English](../i18n/en/reports/06-portrait-matte-benchmark-report.md) · **简体中文** · [日本語](../i18n/ja/reports/06-portrait-matte-benchmark-report.md) · [한국어](../i18n/ko/reports/06-portrait-matte-benchmark-report.md)

# 26 · DirectCut 无绿幕 AI 人像抠像与「一键字在人后」真机实测验收报告

> 对应提交：`001a97c`（`feat(ai): add green-screen-free portrait matting (MODNet + CV fallback) and one-click text-behind-person`）  
> 实测环境：Windows 11 x64 · `DirectCut CLI v1.0.0` · `ONNX Runtime 1.28.2 (C API v28)` · `h264_nvenc`

![DirectCut 无绿幕 AI 人像抠像与一键字在人后真实 2K 实拍对比验收图](../assets/portrait-matte-showcase.jpg)

---

## 一、全仓双轨自动化验收门禁汇总

全部代码改动提交前已完成全套 C++20 / 前端 / 真实 HTTP MCP / Electron CDP UI 端到端验收：

| 序号 | 自测门禁 | 执行命令 | 实测结论 | 人像抠像专项回归覆盖 |
|---:|---|---|---|---|
| 1 | **C++20 原生构建** | `cmake --build native/build --config Release --target directcut-cli -j 4 && pnpm build:addon` | **0 error** | `types`/`room_io`/`onnx_runtime_runner`/`media_exporter`/`mcp`/`addon` 全量编通 |
| 2 | **C++20 无头自测** | `pnpm selftest` | **275 passed, 0 failed (`SELFTEST OK`)** | `V190_WAVE1` 校验 `tools=83 models=9` 含 `matting_onnx`；`PORTRAIT_MATTE.room_roundtrip_cutout_and_text_behind_pixels` 实测 `sparse=1 rt=1 cutout=1 textBehind=1 front=1 occ=1 bg=1` |
| 3 | **前端单测与类型构建** | `pnpm test:unit && pnpm typecheck && pnpm build` | **60 passed, 0 failed · 0 TS errors** | [project.test.ts](../../apps/desktop/src/renderer/src/types/__tests__/project.test.ts) 覆盖 `PortraitMatte` 克隆、属性复制/粘贴与 `'matting_onnx'` 归一化 |
| 4 | **真实 HTTP MCP E2E** | `pnpm test:mcp` | **84 passed, 0 failed (`called=83/83 missing=none`, `17.61s`)** | `PORTRAIT_MATTE.cutout_and_text_behind_via_mcp` 验证音频拒判 `audRej=true`、`cutDiff=true`、`tbDiff=true` |
| 5 | **Electron CDP 点击级 UI** | `pnpm test:ui` | **14 passed, 0 failed (`exceptions=0, consoleErrors=0`, `18.05s`)** | `UI.02` 验证设置页模型卡片 `cards=9`、`modnet=true`、`onnxReady=true` |

---

## 二、真实 2K 自然日光实拍素材 A/B 双引擎实测

### 2.1 测试素材与按需模型获取

- **人像素材**：`2560×1440` PNG（`3,703,879 B`），阳光落地窗真实室内工作室正面半身像（背景为暖白窗帘与深色实木书架，**完全无绿幕**）。
- **替换背景素材**：`2560×1440` PNG（`4,175,450 B`），晴朗海滨玻璃露台实景空镜。
- **在线模型按需下载实测**：通过 MCP `model_manager({ action: "download", model_id: "onnx-modnet-portrait", activate: true })` 从官方仓库（`Xenova/modnet/resolve/main/onnx/model.onnx`）完成下载与激活：
  - 下载激活耗时：**`6,199.3 ms`**
  - 模型体积与校验：**`25,888,640 bytes`**（SHA-256：`07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9`）
  - 许可证与落盘：`Apache-2.0`，存放在用户本地目录 `modnet_photographic_portrait_matting.onnx`，激活槽 `active.matting_onnx = "onnx-modnet-portrait"`。

### 2.2 性能基准与 64 槽 LRU 缓存实测数据

通过无头服务 `directcut-cli --mcp-serve --port 47935` 在 `1920×1080 @ 60fps` 工程下实测 MCP `get_frame` 端到端往返耗时：

| 推理引擎 | 合成模式 | 首帧冷推理耗时 | 同帧二次命中 64 槽 LRU 缓存耗时 | 缓存加速比 | 渲染帧 PNG 体积 |
|---|---|---:|---:|---:|---:|
| **`builtin_portrait_cv`**（0MB 离线兜底） | `text_behind`（字在人后 + 顶层字幕） | `40.26 ms` | `15.01 ms` | `2.68×` | `350,861 B` |
| **`builtin_portrait_cv`**（0MB 离线兜底） | `cutout`（海滨换景） | `111.05 ms` | `15.70 ms` | `7.07×` | `420,688 B` |
| **`modnet_onnx`**（`onnx-modnet-portrait`） | `text_behind`（字在人后 + 顶层字幕） | `275.59 ms` | `15.66 ms` | `17.60×` | `351,943 B` |
| **`modnet_onnx`**（`onnx-modnet-portrait`） | `cutout`（海滨换景，默认参数） | `117.54 ms` | `21.04 ms` | `5.59×` | `429,829 B` |
| **`modnet_onnx`**（`threshold=52, feather=6, erode=4`） | `cutout`（参数微调重算） | `132.19 ms` | — | — | `428,434 B` |

### 2.3 真机逐帧目视验收结论

1. **离线回退引擎（`builtin_portrait_cv`）真实表现**：
   - 在完全无外网、未下载模型的环境下能够 zero-crash 跑通抠像与三明治合层；
   - 面对高反差复杂真实日光背景（右侧强光暖白窗帘亮度近似高光面部皮肤，顶部发丝边缘靠近天花板采样区）时，纯色差与肤色先验启发式会导致面部高光区和右肩轮廓产生局部穿帮（详见展示图第 4 格左侧对比）。**适用定位：无网络应急、轻量粗剪预览或纯色简洁背景。**
2. **神经网络引擎（`modnet_onnx`）真实表现**：
   - **一键「字在人后」（展示图第 2 格）**：头部发丝、双耳外沿、脖颈与衬衫领口严丝合缝地遮挡 `DIRECTCUT` 亮黄大字，底部 `bold_outline` 中文口播字幕稳居前景之上清晰可读，无粘连锯齿；
   - **无绿幕抠像换景（展示图第 3 格 & 第 4 格右侧）**：复杂窗框与书架背景干净剥离，移入阳光海滨露台后发丝边缘柔和自然、无原墙面溢色；调优参数（`erode: 4`）可进一步收紧高光肩线白边。

---

## 三、10.5s `1080p60` 案例成片导出与双工程兼容性验收

经 MCP 编排三幕 `1920×1080 @ 60fps` 完整演示工程（`0–3.0s` 原片 → `3.0–7.0s` `text_behind` + `blur_reveal` 动效大字 → `7.0–10.5s` `cutout` 海滨换景 + `slice_split` 标题，全程配顶层中文字幕）：

1. **双工程文件保存校验**：
   - `portrait_matte_case.dcut`：**`9,217 bytes`**（写入成功）
   - `portrait_matte_case.room`：**`9,217 bytes`**（与 `.dcut` 字节级双向无损等价）
2. **导出前健康体检（`project_health_check`）**：
   - 得分 **`94`**（`errors: 0`，仅 1 条 V2 分幕标题间歇的常规 `TIMELINE_GAP` 提示）。
3. **NVENC 1080p60 导出与 `ffprobe` 实测**：
   - 导出编码器：`h264_nvenc`（`quality: "high"`），导出耗时 **`7,103.9 ms`**，文件大小 **`7,582,550 bytes`**；
   - `ffprobe` 流信息：`h264 (High)` / `yuv420p` / `bt709` / `1920x1080` / `60/1 fps` / `nb_frames = 630` / `duration = 10.500000s` / `bit_rate = 5,774,491 bps`。
4. **单遍导出质检与接触表（`verify_export_qa` + `view_contact_sheet`）**：
   - `verify_export_qa`：`passed: true`，`sampled_frames = 126`，**`black_frames = 0`**，**`edge_safe_violations = 0`**，`cut_contact_sheet = 644×364 (2 pairs)`；综合分 `70` 源于三幕均采用静态 2K 实拍图片静止停留 > 2s 触发的 3 条预期内 `FREEZE_FRAMES` 提示（`0.25s–2.92s`、`3.42s–5.92s`、`7.00s–9.92s`）。
   - `view_contact_sheet` 生成 6 帧 3×2 接触表，经目视核验 3 幕切换节奏与字幕安全区位置全部准确无误。
