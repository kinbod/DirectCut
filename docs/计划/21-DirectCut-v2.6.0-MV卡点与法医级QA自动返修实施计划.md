# DirectCut v2.6.0 — MV 卡点流水线与法医级 QA 自动返修实施计划

- **版本**：`DirectCut v2.6.0`
- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)
- **状态**：已完成实施与双轨门禁验收

## 阶段分解与交付状态

| 阶段 | 任务内容 | 状态 |
| :--- | :--- | :---: |
| **Step 0** | 锁定已全绿验收的 `DirectCut v2.5.0` 本地原子检查点（`f83f2bc`，未 push） | ✅ 已完成 |
| **Phase 1** | 版本升至 `2.6.0`、SSOT 注册 `#144 build_mv_pipeline` / `#145 forensic_qa_repair`（`143 → 145`）、C++20 `export_qa.cpp` 单通 5 维法医计算、无头桥与 `V260_MV_AND_FORENSIC_QA` 原生自测、串行编译 `directcut-cli` 与 `directcut_core.node` | ✅ 已完成 |
| **Phase 2** | 实现 `mvBeatPlanner.ts`、`mvPipelineManager.ts`、`forensicRepairManager.ts`、GPU 串行锁豁免、`mcpDesktopBridge.ts` 接线与 `mvAndForensicQa.test.ts` 单测 | ✅ 已完成 |
| **Phase 3** | `MusicStudioView.tsx` 第 4 Tab `MV 卡点`、新建 `ForensicQaPanel.tsx` 挂载至 `ExportShareView.tsx`、`i18nStudio.ts` 文案更新，扩充 `check-mcp.mjs`、`mcp-e2e-selftest.mjs` 与 `ui-e2e-selftest.mjs`（`M22`） | ✅ 已完成 |
| **Phase 4** | 全栈 11 道强制门禁全绿校验 + 全新原创 MV《海盐晨光 / Sea-Salt Morning》真机全链路制作与法医返修验收 + 归档设计/计划/测试文档与脱敏扫描 | 🔄 收口中 |

## 关键风险控制

1. **热更新保护**：编译 `directcut_core.node` 时使用 NTFS 热改名替换，绝不强杀用户活跃桌面窗口。
2. **单卡显存串行**：原创 MV 制作流程中音频渲染与 `BS-RoFormer` 分离结束后立即执行 `music_pair_unload` + `engine_pause` 释放显存，再启动本地 `Tela` 渲染 10 镜动态视频。
3. **仅剪辑模式隔离**：新增 `#144`/`#145` 均归属 `studio` 分组，确保 `DIRECTCUT_EDIT_ONLY=1` 仍严格维持 `103` 工具且零实例化 AI 管理器。
