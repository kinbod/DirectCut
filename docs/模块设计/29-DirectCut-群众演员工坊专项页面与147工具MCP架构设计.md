# 29 · DirectCut 群众演员工坊（`mode-extras`）专项页面与 `#147 manage_extras_studio` 架构设计

> **状态**：已完成验收 · **适用版本**：`DirectCut v2.8.1`（统一 SSOT **`147`** MCP 工具）  
> **验收报告**：[55-DirectCut-群众演员工坊全栈11大门禁验收报告.md](../测试/55-DirectCut-群众演员工坊全栈11大门禁验收报告.md)

---

## 1. 背景与设计目标

基于四轮真机实证（28 大影视与商业垂类 × 336+ 活人群演 + 16MP 超采样精裁与无损回贴 + `M4` 防呆 + `V3/V4` 下游视频分流），在 DirectCut「资产 (`assets`, `Ctrl+2`)」阶段下落地原生一等公民专项工作台 **`mode-extras`（群演工坊 / Extras Studio）**，并严格遵循 DirectCut「100% AI 可控」原则同步扩展统一 SSOT MCP 契约（`146 → 147`）：

1. **三模式选角与 28 垂类内置预设**：覆盖剧集 8 大类、特种商拍 8 大类、强活人感 12 垂类，支持 `2×6` 标准 12 人母表、`1×6+1×6` 带戏情绪母表与单格局部换人。
2. **双层解耦活人感编译器**：默认强制自然肤质肌理、半哑光控油与 10°–20° 自然微倾站姿，自动净化 `wind-reddened cheeks / rosy cheeks / flawless porcelain skin / airbrushed / 8K` 等毒词；绑定主角参考图时自动注入防污染约束句式；单格换人自动校验同景别防写鞋缩矮。
3. **零外部依赖无损 PNG 像素内核**：16MP（`5472×3072`）超采样母板按 `2×6` 网格无损精裁单格（`912×1536`）并可选生成 `<=1024px` 16 对齐 `Ref2VA` 卡与 4MP（`2688×1536`）轻量预览；单格边缘线性羽化回贴（默认 `4px`）保证其余 11 格 **100% 比特无损（`PSNR = inf`）**，严守 `Generation Depth <= 1`。
4. **`M4` 带戏防呆护盾与 `V3 / V4` 分流**：禁止将带戏母表同列“上全身 + 下大头特写”合并直塞视频模型，硬限单镜 `<=3` 参考槽；一键按 `V3 Ref2VA` 新建并绑定分镜或按 `V4` 两步法首帧跳转合成。

---

## 2. 分层架构与模块清单

| 层级 | 文件路径 | 职责 |
| :--- | :--- | :--- |
| 共享类型 | `apps/desktop/src/shared/extrasStudioTypes.ts` | 零依赖类型定义（布局模式、28 垂类结构、编译结果、精裁/回贴/M4 校验类型） |
| 垂类知识库 | `apps/desktop/src/shared/extrasPresets.ts` | 28 大影视/商拍/强活人感垂类双语元数据、默认 12 格差异化角色名册与实证避坑雷达 |
| 纯函数引擎 | `apps/desktop/src/shared/extrasStudioEngine.ts` | 双层活人感编译、毒词净化、16MP/4K/2K 坐标、`<=1024px` 16 对齐、`M4` 防呆校验与确定性洗牌 |
| 无损像素内核 | `apps/desktop/src/main/extrasImageOps.ts` | 基于 Node 内置 `zlib` 的 8-bit PNG 编解码、盒式区域抗锯齿降采样、2×6 无损精裁与 `4px` 线性羽化无损回贴 |
| SSOT 与 C++ | `schemas/mcp-tools.ssot.json`、`native/mcp/src/mcp_engine.cpp`、`native/mcp/src/mcp_tools_studio_bridge.cpp`、`native/mcp/src/mcp_schemas.cpp` | 扩展 `set_ui_state.subview` 支持 `assets/image/upscale/voice/extras`；新增 `#147 manage_extras_studio`（8 动作，无头原生执行 `status/list_presets/compile_prompt`） |
| 桌面主进程桥接 | `apps/desktop/src/main/mcpDesktopBridge.ts`、`index.ts`、`gpuSerialMutex.ts` | 完整实现 `#147 manage_extras_studio` 8 动作，复用 `generate_asset_image` / `import_asset` / `add_shot` / `bind_shot_refs`，纯 CPU 动作豁免单卡 GPU 串行锁 |
| 桌面端 UI 壳层 | `apps/desktop/src/renderer/src/studio/components/ExtrasStudioView.tsx`、`studio-workbenches-b.css`、`i18nStudio.ts`、`stages.ts`、`AssetsStage.tsx`、`App.tsx`、`useStudioWorkspace.ts` | 独立懒加载三栏专业工坊（26.16 kB chunk），严格 0 硬编码中文、0 功能 emoji、四套主题适配、`1280×800` 零横向溢出 |

---

## 3. MCP 契约汇总（`#147 manage_extras_studio` + `#54 set_ui_state`）

- **`set_ui_state` 扩展**：`subview` 新增 `assets | image | upscale | voice | extras`，支持 `set_ui_state({ stage: 'assets', subview: 'extras' })` 直达群演工坊。
- **`#147 manage_extras_studio`（`group: studio`）8 动作**：
  1. `status`：返回工坊能力、28 垂类总数与 `M4` 护盾状态；
  2. `list_presets`：按分类（`all | drama | commercial | lifelike`）与关键词筛选垂类预设；
  3. `compile_prompt`：双层活人感提示词编译、毒词净化、同景别防缩矮检查与推荐尺寸计算；
  4. `generate_sheet`：调用 `generate_asset_image` 生成 `16MP / 4K / 2K` 母表或单格替换候选并自动入库；
  5. `crop_cells`：从母板无损精裁指定单格并可选产出 `<=1024px` 16 对齐 `Ref2VA` 卡自动入库；
  6. `patch_cell`：对单格 ROI 执行边缘线性羽化回贴，其余 11 格 100% 比特无损（`untouchedCellsLossless: true`）；
  7. `downscale_sheet`：16MP 母板高质量降采样至 4MP（`2688×1536`）预览并保留原母板；
  8. `dispatch_to_shot`：强制执行 `M4` 防呆与 `<=3` 槽限制，按 `v3_ref2va` 或 `v4_firstframe_i2va` 自动建镜/绑槽。
