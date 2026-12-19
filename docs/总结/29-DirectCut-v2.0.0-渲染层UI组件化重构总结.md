# DirectCut v2.0.0 渲染层 UI 组件化重构总结（Wave 1 + Wave 2）

- **日期**：2026-12-19
- **分支**：`merge/directstudio-v2`
- **范围**：纯前端渲染层（`apps/desktop/src/renderer/src/`）高内聚组件化与去重重构；不动 C++20 引擎、MCP 135 工具契约、CSS 类名与静态 `data-testid` 锚点。

---

## 一、背景与重构目标

全量审计渲染层 `133` 个文件（`113,366` 行）后，识别出 4 处显著维护性与重渲染热点：

1. **重复弹窗壳层**：19 个弹窗组件各自重复手写 `modal-backdrop`、`data-shortcut-surface="modal"`、`role="dialog"`、`aria-modal="true"`、`useDialogA11y`、点击遮罩防误关逻辑；`App.tsx` 中还有 2 个内联手写确认框并额外挂了 2 个重复的 `Escape` 键盘 `useEffect`；`TemplateDetailModal` 缺少标准 `role="dialog"` 无障碍属性。
2. **`TelaEngineSettingsTabs.tsx`（3,157 行）**：版本管理、模型库、自定义导入、存储目录、网络代理配置、实时下载队列与上游许可证确认全部堆叠在单一组件内，任意表单输入都触发整个 3,157 行组件重渲染。
3. **`InspectorEffects.tsx`（3,872 行）**：调色/示波器、绿幕/AI 抠像/SlimSAM 交互抠像/多蒙版/阴影、2K 增强/防抖/变换曲线/WGSL 特效栈/FlexCrop、变速斜坡、人声分离/音频包/变声 14 个大区集中在单一 `React.memo` 函数中，且音频进度轮询 `useEffect` 耦合在顶层。
4. **`App.tsx`（6,275 行）**：包含约 330 行 `CommandPalette` 命令组装与约 340 行全局 11 个懒加载 Modal + 2 个确认框的 JSX 挂载。

---

## 二、落地架构与模块清单

秉持 **KISS 原则**（零新增第三方依赖、不过度分层），按 **Wave 1 + Wave 2** 四步完成：

### 1. Wave 1A — 轻量共享 UI 原语层 `components/ui/`
- [`ModalShell.tsx`](../../apps/desktop/src/renderer/src/components/ui/ModalShell.tsx)（`66` 行）：统一封装 `modal-backdrop`、`data-shortcut-surface="modal"`、`useDialogA11y`、`role="dialog"`、`aria-modal="true"`、焦点恢复、防 `busy` 误关，直接支持原生 `'data-testid'` 透传（确保静态 testid 扫描 100% 命中）。
- [`ConfirmDialog.tsx`](../../apps/desktop/src/renderer/src/components/ui/ConfirmDialog.tsx)（`81` 行）：基于 `ModalShell` 复用现有 `.unsaved-confirm-modal` 样式体系，支持多操作按钮（`default` / `danger` / `prominent` / `autoFocus`）。
- 接入复用 6 个高频弹窗：
  - `ShortcutsModal.tsx`、`McpAgentsModal.tsx`、`CaseLibraryModal.tsx`
  - `VersionHistoryModal.tsx`、`HealthCheckModal.tsx`（仅非 `embedded` 弹窗分支接入 `ModalShell`，完整保留交付页嵌入式视图）
  - `studio/components/TemplateDetailModal.tsx`（同步补齐缺失的 `role="dialog"` / `aria-modal` / `data-shortcut-surface="modal"`，保持 `studio/` 0 硬编码中文、0 功能 emoji）

### 2. Wave 1B — 拆分 `TelaEngineSettingsTabs.tsx` → `components/tela/`
- [`telaSettingsHelpers.ts`](../../apps/desktop/src/renderer/src/components/tela/telaSettingsHelpers.ts)（`195` 行）：常量（`MODEL_SUBDIRS` / `PACK_CATEGORIES`）、共享状态类型与全部纯格式化/状态映射函数。
- [`TelaInlineLicenseConfirm.tsx`](../../apps/desktop/src/renderer/src/components/tela/TelaInlineLicenseConfirm.tsx)（`174` 行，`React.memo`）：被版本安装与模型下载共用的内联许可证确认卡片。
- [`TelaVersionsSubTab.tsx`](../../apps/desktop/src/renderer/src/components/tela/TelaVersionsSubTab.tsx)（`514` 行，`React.memo`）：Tela 状态总览与合并版本列表，下沉 `cudaVariant` / `includeW4a4` / `uninstallConfirmId` 局部状态。
- [`TelaModelsSubTab.tsx`](../../apps/desktop/src/renderer/src/components/tela/TelaModelsSubTab.tsx)（`1,127` 行，`React.memo`）：3 档推荐配置、删除影响确认、AI 能力就绪表、模型包清单与自定义模型导入表单，下沉全量筛选/展开/导入状态与处理器。
- [`TelaStorageSubTab.tsx`](../../apps/desktop/src/renderer/src/components/tela/TelaStorageSubTab.tsx)（`846` 行，`React.memo`）：主目录与磁盘空间、附加只读目录、下载源与网络代理表单、实时下载队列，下沉目录/网络/队列状态与处理器。
- `TelaEngineSettingsTabs.tsx` 保留 100% 原导出名与 Props 契约，瘦身为状态同步与子页签分发壳（**`3,157 → 556` 行，-82.4%**）。

### 3. Wave 2A — 拆分 `InspectorEffects.tsx` → `components/inspector/`
- [`inspectorEffectsUtils.ts`](../../apps/desktop/src/renderer/src/components/inspector/inspectorEffectsUtils.ts)（`101` 行）：Look / 色域 / 变速对数滑杆与曲线归一化映射、跨片段模块级剪贴板 `effectSectionClipboard`、声明式包解析 helper。
- [`InspectorColorGradeSection.tsx`](../../apps/desktop/src/renderer/src/components/inspector/InspectorColorGradeSection.tsx)（`430` 行，`React.memo`）：Look / `.cube` 3D LUT、Levels + 3 合 1 实时示波器、7 色域 HSL。
- [`InspectorMatteMasksSection.tsx`](../../apps/desktop/src/renderer/src/components/inspector/InspectorMatteMasksSection.tsx)（`1,466` 行，`React.memo`）：绿/蓝幕 V2、AI 人物/物体抠图与字在人后、SlimSAM 点选抠像与跨帧追点、6 形状布尔多蒙版栈、独立投影。
- [`InspectorTransformFxSection.tsx`](../../apps/desktop/src/renderer/src/components/inspector/InspectorTransformFxSection.tsx)（`1,189` 行，`React.memo`）：2K 画质增强、视频防抖分析、变换与 76pt 缩放/XY 轴运动曲线、44 WGSL 特效栈 + 声明式特效包参数、FlexCrop / 背景填充 / 预设布局 / Auto-Reframe / 目标追踪。
- [`InspectorSpeedSection.tsx`](../../apps/desktop/src/renderer/src/components/inspector/InspectorSpeedSection.tsx)（`305` 行，`React.memo`）：10%–5000% 对数变速、WSOLA 保调、6 变速斜坡预设与自由曲线编辑。
- [`InspectorAudioFxSection.tsx`](../../apps/desktop/src/renderer/src/components/inspector/InspectorAudioFxSection.tsx)（`525` 行，`React.memo`）：Spleeter / DSP 双轨人声分离与进度轮询（仅音频分区挂载时生效）、音频扩展包、一键人声净化与 8 种趣味变声。
- `InspectorEffects.tsx` 保留 100% 原导出名与 Props 契约，瘦身为 `sectionGroup` 分发协调壳（**`3,872 → 277` 行，-92.8%**）。

### 4. Wave 2B — 瘦身 `App.tsx`
- [`useCommandPaletteActions.ts`](../../apps/desktop/src/renderer/src/hooks/useCommandPaletteActions.ts)（`358` 行）：抽离 `Ctrl+K` 命令面板全量阶段/子模式/制片/剪辑/交付/系统命令构建。
- [`AppModalsHost.tsx`](../../apps/desktop/src/renderer/src/components/AppModalsHost.tsx)（`543` 行）：抽离 11 个全局懒加载 Modal 的 `React.lazy` 声明、导出 `MODAL_PREFETCH_LOADERS`（保持原冷启动分包与闲时预热零回退），并将 `pendingCloseTab` 与 `pendingDeleteMedia` 替换为 `<ConfirmDialog>`（同步移除 `App.tsx` 中 2 个冗余的 `Escape` `useEffect`）。
- `App.tsx` 净减 **521 行**（**`6,275 → 5,754` 行，-8.3%**）。

---

## 三、重构前后体积对比

| 目标文件 | 重构前 | 重构后 | 净变化 | 降幅 |
| :--- | ---: | ---: | ---: | ---: |
| `components/InspectorEffects.tsx` | 3,872 行 | 277 行 | -3,595 行 | **-92.8%** |
| `components/TelaEngineSettingsTabs.tsx` | 3,157 行 | 556 行 | -2,601 行 | **-82.4%** |
| `App.tsx` | 6,275 行 | 5,754 行 | -521 行 | **-8.3%** |
| 6 个轻量弹窗（接入 `ModalShell`） | 1,990 行 | 1,928 行 | -62 行 | **-3.1%** |
| 新增高内聚子模块（15 文件） | — | 7,920 行 | — | 职责清晰解耦 + `React.memo` 隔离 |

---

## 四、全量门禁真机实测结果

| 验证项 | 命令 | 实测结果 |
| :--- | :--- | :--- |
| SSOT 同步门禁 | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **PASS**（`135/135`, `ssot_full_driven=true`） |
| Studio i18n 门禁 | `node scripts/check-studio-i18n.mjs` | **PASS**（`33` 文件，0 硬编码中文，0 功能 emoji） |
| 静态 `data-testid` 零冲突/零丢失 | `node scripts/check-testid-conflicts.mjs` | **PASS**（`131` 文件，`628/628` 静态值，0 冲突，0 丢失） |
| 前端单元测试 | `pnpm --filter @directcut/desktop test:unit` | **PASS**（`100/100` pass, 0 fail） |
| TypeScript 类型检查 | `pnpm --filter @directcut/desktop typecheck` | **PASS**（Node + Web 双配置 0 errors） |
| Electron 生产构建 | `pnpm --filter @directcut/desktop build` | **PASS**（main `391ms` / preload `16ms` / renderer `1.60s`，所有按需懒加载 chunk 完整保留） |
| Stdio MCP 协议探活 | `pnpm mcp:check` | **PASS**（`135 tools, 5 groups, 9 resources, 14 aliases`） |
| 全量 HTTP MCP E2E | `pnpm test:mcp` | **PASS**（`109/109 passed, 0 failed`，`called=135/135 missing=none`，`34.22s`） |
| 真机 Electron CDP 点击级 UI E2E | `pnpm test:ui` | **PASS**（`37/37 passed, 0 failed`，`exceptions=0, consoleErrors=0`，`117.96s`） |
