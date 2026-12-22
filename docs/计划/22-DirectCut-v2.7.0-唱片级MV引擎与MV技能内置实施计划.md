# DirectCut v2.7.0 — 唱片级 MV 引擎与 `agy-mv-studio` 技能内置实施计划

- **版本目标**：`DirectCut v2.7.0`（SSOT 精准维持 `145` 工具，版本号升至 `2.7.0`）
- **作者**：方知微 (Fang Zhiwei) (`@superfang119`)
- **对应设计**：[25-DirectCut-v2.7.0-唱片级MV引擎与agy-mv-studio技能原生融合架构设计.md](../模块设计/25-DirectCut-v2.7.0-唱片级MV引擎与agy-mv-studio技能原生融合架构设计.md)
- **状态**：待用户审核拍板后启动执行

---

## 分阶段原子实施路线（Phase 0 → Phase 5）

### Phase 0 · 确认基线与审核门
- 确认用户对 `v2.6.0` 当前工作区改动及并行目录 `resources/fx-packages/directcut.lifelike-optical/` 的处置策略（推荐：先将 `v2.6.0` 阶段改动打本地检查点或保留不动，绝不擅自删除外部包）；
- 确认本计划 3 项拍板问题（见回复末尾）。

### Phase 1 · `agy-mv-studio` 技能库与提示词编译器（纯 TS + 单测）
1. 新增 `apps/desktop/src/shared/mvSkillsCatalog.ts`（14 套视觉风格母版、17 类曲风映射、4 套轨道配比、4 卡隔离模板、GATE-01 路由表、五大衔接锁、可选外部技能目录加载）；
2. 新增 `apps/desktop/src/shared/mvH3PromptCompiler.ts`（五模式提示词编译器、`<scenetrans>` 续唱、`checkStoryboard6Gates` 六检门禁、毒词与 `pi-H3 1.0` / 非蒸馏 `0.45` 硬拦截）；
3. 修复 `apps/desktop/src/main/musicStudioManager.ts`（YuE2 本尊 `{ kind: "local" }`、严禁静默降级至 `ACE-Step 1.5`、`song_export_get` 改用 `export_id`）；
4. 增补 `mvSkillsAndCompiler.test.ts` 全覆盖单测（验证 14 母版 / 17 曲风 / 六检 / 毒词拦截 / YuE2 路由契约）。

### Phase 2 · C++20 渲染内核与唇部 ROI 法医质检升级
1. 升级 `native/media/src/text_renderer.cpp`：DirectWrite `PushAxisAlignedClip`（及 GDI+ `SetClip`）实现**字内亚像素连续平滑扫光**；修复 `add_title` 的 `secondary_text` 副标显影并增加「主标 + 细分割线 + 副标 + 局部暗角柔衬」MV 片头版式；
2. 升级 `native/media/src/export_qa.cpp`：复用 `detect_faces_onnx_yunet`（回退 `detect_skin_face_boxes_rgba`）精锁人脸下 1/3 嘴部 ROI 计算 `lip_motion_audio_corr`，输出 `lip_roi_face_frames`；
3. 增补 `directcut-cli --selftest` 回归断言（验证字内连续扫色中间帧像素渐变、片头副标非零像素、唇部 ROI 检测精度与 `WAVEB_P12` 向后兼容）；
4. 对锁定 `.node` 执行 NTFS 热改名后串行编译 `directcut-cli` 与 `directcut_core.node`（严禁强杀用户桌面窗口）。

### Phase 3 · 真实节拍能量分镜、`Tela` 两步法渲染与 SSOT / UI 闭环
1. 升级 `apps/desktop/src/shared/mvBeatPlanner.ts`：加入 `SongRefResolver` 符号寻址（`bar9`, `line4@词`）与基于真实 `AI_BEAT` 能量曲线的动态快切（副歌 `1.4–2.4s`）；
2. 升级 `apps/desktop/src/main/mvPipelineManager.ts`：接入 `list_skills`、`compile_prompts`、`check_storyboard`、`render_mv_shots`（两步法 `H3-Image → minimax_h3_fl2va` 与 `fasth3_omniref_8step + flex_ref2va:0.45` `1344×768` / 门面 `1920×1088`、按母版挂 35mm Look + 副歌微震/颗粒 + `GpuSerialMutex` 串行锁）；
3. 更新 `schemas/mcp-tools.ssot.json` 并运行 `node scripts/codegen-mcp-schema.mjs` 同步 C++/TS 编目（**保持 `145` 工具零膨胀**），升版 `2.7.0`；
4. 升级 `MusicStudioView.tsx` 的 `MV 卡点` Tab（14 母版色板选择器、17 曲风一键匹配、两步法/分辨率/副歌快切开关、6 检门禁徽章与提示词预览弹窗），同步 `i18nStudio.ts`（6 语种，0 硬编码中文、0 功能 emoji）；
5. 增补 `mcp-e2e-selftest.mjs` 与 `ui-e2e-selftest.mjs` 的 `v2.7.0` 回归用例。

### Phase 4 · 全栈 11 大双轨强制门禁
依次跑通并留存精准数据：
1. `codegen-mcp-schema.mjs --check --strict-cpp` (`145/145`, `v2.7.0`)
2. `check-studio-i18n.mjs` (`0` 中文 / `0` emoji)
3. `check-testid-conflicts.mjs` (`0` 冲突)
4. `pnpm selftest` (`0 failed`，注：`lifelike-optical` 需与用户确认是否并入断言基线)
5. `pnpm studio:selftest` (`0 failed`)
6. `pnpm test:unit` (`0 failed`)
7. `pnpm typecheck && pnpm build` (`0` 错误)
8. `pnpm mcp:check` (`145 tools, 5 groups, 9 resources, 14 aliases`)
9. `node scripts/mcp-e2e-selftest.mjs` (`called=145/145 missing=none`)
10. `make-icon.mjs --check && pnpm release:dry-run` (`DRY-RUN OK (v2.7.0)`, `forbidden=0`)
11. `node scripts/ui-e2e-selftest.mjs` (`exceptions=0, consoleErrors=0`)

### Phase 5 · 真机同曲 A/B 实拍验收与文档归档
1. 用升级后的 `DirectCut v2.7.0` 全链路实拍新版《海盐晨光 v2》（**`ACE Flash` 真 ABC → `YuE2` 本尊演唱 → `1344×768` 两步法 `H3-Image → FL2VA` + 唇齿精修 `Ref2VA` → 真实鼓点副歌快切 → 35mm Look + 银盐颗粒 → 字内平滑扫光双语歌词 + 细分割线商业片头 → `YuNet` 唇部 ROI 质检**）；
2. 与 `v2.6.0` 版生成 **同屏 A/B 对比图板**（分辨率锐度、场景反差、字幕字内扫光、片头显影、口型 ROI 相关系数、响度/音频纯净度），用 `read_file` 亲眼核验；
3. 归档 `docs/测试/52-DirectCut-v2.7.0-唱片级MV引擎与YuE2-H3同台对比验收报告.md` 并同步 `INDEX.md`，通过脱敏与零硬编码路径扫描后汇报用户。
