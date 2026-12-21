<!-- Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut -->
<!-- Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial -->

# 19 · DirectCut v2.4.0：YuE2 音乐工坊与全链路音频集成实施计划

> **版本**：`DirectCut v2.4.0`  
> **作者**：方知微 (Fang Zhiwei) (`@superfang119`)  
> **状态**：全部阶段已完成并通过双轨全栈验收

---

## 1. 里程碑目标与职责切分

为保证并行交付零文件冲突，本次集成划分为 4 个清晰隔离的工作面：

| 阶段 / 角色 | 独占范围 | 核心交付物 |
| :--- | :--- | :--- |
| **Phase 1 · `native-ssot`** | `schemas/`、`native/`、`scripts/check-mcp.mjs`、`project.ts`/`project.test.ts` | SSOT 升版 `141 → 142`、生成 C++/TS 编目、`LocalTelaConfig` 增加 `yue2` 节点与隔离变量、C++ 无头实现 `#142` 轻量分支与 `#92` 回退、`buildMcpAboutPayload` 默认参数对齐 `142`、串行编译与基础门禁 |
| **Phase 2 · `music-core`** | `src/shared/musicStudioTypes.ts`、`src/shared/yue2AbcEngine.ts`、`src/main/musicStudioManager.ts`、`gpuSerialMutex.ts`、`mcpDesktopBridge.ts`、`src/main/index.ts`、`src/preload/` | 共享类型、纯 TS BigInt 有理数原生 ABC 引擎、`MusicStudioManager` 外挂调度器、GPU 串行锁豁免 11 项轻量动作、主进程 19 action 拦截与 `#92` 路由、`musicStudio.test.ts` 单测 |
| **Phase 3 · `music-ui`** | `i18nStudio.ts`、`MusicStudioView.tsx`、`stages.ts`、`AssetsStage.tsx`、`InspectorAudioFxSection.tsx`、`TelaMusicCard.tsx`、`TelaEngineSettingsTabs.tsx`、`CanvasStudioView.tsx`、`studio-workbenches-b.css` | 98 对双语键、资产阶段 `mode-music` 工作台、检查器 5 引擎下拉与 6 轨导出、画布快捷直达、设置存储页外挂桥接卡片、四主题与 `1280×800` 零溢出样式 |
| **Phase 4 · `qa-docs`** | `scripts/mcp-e2e-selftest.mjs`、`scripts/ui-e2e-selftest.mjs`、`docs/{模块设计,计划,测试}/` | 双轨 E2E 扩写（`V240_MUSIC_STUDIO_YUE2` 与 `M20`）、11/11 强制质量门禁全绿、本机真机 `BS-RoFormer`/LoRA/ABC/显存释放冒烟联调、3 份归档文档与索引维护及脱敏正则扫描 |

---

## 2. 关键风险与缓解措施

1. **测试环境误触发宿主机重 GPU 服务**：
   - 在 `mcp-e2e-selftest.mjs` 与 `ui-e2e-selftest.mjs` 隔离启动环境变量中统一注入 `DIRECTCUT_YUE2_CONFIG_PATH=none`，确保无配置隔离态零探测、毫秒级启动。
2. **原生双声部 ABC 规则不兼容导致静默错谱**：
   - 在 `yue2AbcEngine.ts` 采用 BigInt `Frac` 与严格语法门禁（例如禁止在 `Ins` 声部写入和弦符号），并在单元/E2E/真机冒烟三层均使用合法双声部乐谱验证。
3. **跨进程/单卡 GPU 显存竞争**：
   - 重算力音频与分轨动作统一走 `GpuSerialMutex`，纯 CPU 乐谱动作豁免；`create_song` 与分轨结束默认自动触发 `engine_pause` 释放显存。
4. **合规与打包防泄露**：
   - 严禁将外部二进制或权重带入仓内或安装包；所有源码、测试断言、新文档与索引均经过盘符路径、用户路径与禁用商业云名称扫描。

---

## 3. 验收标准（11 大强制门禁）

- [x] `codegen-mcp-schema.mjs --check --strict-cpp`（`142/142`, `ssot_full_driven=true`）
- [x] `check-studio-i18n.mjs`（`0` 硬编码中文、`0` 功能 emoji）
- [x] `check-testid-conflicts.mjs`（`0` 冲突）
- [x] `pnpm selftest`（`340/340`）
- [x] `pnpm studio:selftest`（`58/58`）
- [x] `pnpm test:unit`（`144/144`，含 `musicStudio.test.ts` 与 `project.test.ts`）
- [x] `pnpm typecheck && pnpm build`（`0` 错误）
- [x] `pnpm mcp:check`（`142 tools, 5 groups, 9 resources, 14 aliases`）
- [x] `node scripts/mcp-e2e-selftest.mjs`（`called=142/142 missing=none`）
- [x] `node scripts/make-icon.mjs --check && pnpm release:dry-run`（`DRY-RUN OK (v2.4.0)`, `forbidden=0`）
- [x] `node scripts/ui-e2e-selftest.mjs`（`43 passed, 0 failed`, `exceptions=0 consoleErrors=0`）
- [x] 本机真机 `YuE2 Studio` 冒烟联调（39 款 LoRA + `BS-RoFormer` 48kHz PCM16 双轨分离 + ABC 移轨对比 + `engine_pause` 释放显存）
- [x] 文档归档与脱敏合规正则扫描 0 命中
