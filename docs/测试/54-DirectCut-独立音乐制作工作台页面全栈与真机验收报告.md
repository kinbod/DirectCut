# DirectCut 独立音乐制作工作台页面全栈与真机验收报告

- **验收日期**：2026-12-22
- **设计真源**：[28-DirectCut-独立音乐制作工作台页面架构设计.md](../模块设计/28-DirectCut-独立音乐制作工作台页面架构设计.md) · [24-DirectCut-独立音乐制作工作台页面实施计划.md](../计划/24-DirectCut-独立音乐制作工作台页面实施计划.md) · Stitch 方案 B（Project `14263043201979120922`）
- **核心交付范围**：一级工作台 `stage-music`（`Ctrl+7`，零 Tela 强拦截）、纯 TS 词曲/押韵/和弦引擎 `songwritingEngine.ts`、持久化歌本与作品库 `musicLibraryStore.ts`、LLM/离线双轨写歌服务 `musicSongwriter.ts`、纯 Web Audio 柱状真波形/6 轨同步混音/ABC 软合成引擎 `musicAudioEngine.ts`、方案 B 三态前端页面（居中思源宋体歌本舞台 + 底部毛玻璃编曲浮层 + 右侧 560px 滑出后期抽屉）及 SSOT 零膨胀扩展（维持 `146/146`）。

---

## 一、11 项强制双轨全栈门禁验收总表

| 序号 | 门禁项 | 执行命令 / 范围 | 实测结果 | 结论 |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **MCP SSOT 严格代码生成校验** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | `total=146 v2.7.0 sha256=276ec7f13141`，`mcp_schemas.cpp=146/146 (100% synced, ssot_full_driven=true)` | **PASS** |
| 2 | **Studio + 音乐页静态 i18n 与禁用 Emoji 审计** | `node scripts/check-studio-i18n.mjs`（已扩扫 `stages/music/`） | 扫描 57 文件，硬编码中文 `0`，功能性 Emoji `0` | **PASS** |
| 3 | **全量 `data-testid` 唯一性审计** | `node scripts/check-testid-conflicts.mjs` | 扫描 159 文件、937 处静态 `data-testid`，冲突 `0` | **PASS** |
| 4 | **前端与主进程单元测试** | `pnpm test:unit` | **181/181 passed, 0 failed**（含 `songwritingEngine` 4/4、`musicLibraryStore` 1/1、`i18nStudio` 6/6） | **PASS** |
| 5 | **TypeScript 严格类型检查 + 生产构建** | `pnpm typecheck && pnpm build` | `tsconfig.node` + `tsconfig.web` **0 errors**；`MusicStage` 独立懒加载拆包（`72 kB` JS + `23 kB` CSS） | **PASS** |
| 6 | **C++20 核心无头自测** | `pnpm selftest` | **345/345 passed, 0 failed (`SELFTEST OK`)** | **PASS** |
| 7 | **C++20 制片底层自测** | `pnpm studio:selftest` | **58/58 passed, 0 failed (`STUDIO SELFTEST OK`)** | **PASS** |
| 8 | **Stdio MCP 协议探活** | `pnpm mcp:check` | **146 tools, 5 groups, 9 resources, 14 aliases** | **PASS** |
| 9 | **全量 HTTP MCP E2E（含 4 项新动作）** | `pnpm test:mcp` | **121/121 passed, 0 failed (35.51s)**；`called=146/146 missing=none`；`V240_MUSIC_STUDIO_YUE2` `v28Songbook=true`（覆盖 `write_song` / `save_library_item` / `list_library` / `delete_library_item`） | **PASS** |
| 10 | **Electron CDP 点击级 UI 自动化（全 7 阶段）** | `node scripts/ui-e2e-selftest.mjs --save-screenshots ...` | **46/46 passed, 0 failed (199.49s)**；`exceptions=0, consoleErrors=0`；`M08` 英文 0 泄漏、`M09` 四主题 407 控件高对比、`M12` 1280×800 全 7 阶段 0 溢出、`M20`/`M22`/`M23` 全绿 | **PASS** |
| 11 | **发版零捆绑与合规干跑 + Windows 打包** | `pnpm release:dry-run` + `pnpm dist:win` + `--emit-metadata` | `DRY-RUN OK (v2.8.0)`，`scanned=322 staged files, forbidden=0`；`DirectCut-2.8.0-win-x64-setup.exe` (`169.61 MiB`, SHA-256 `f151976e...`) & `DirectCut-2.8.0-win-x64-portable.exe` (`152.98 MiB`, SHA-256 `b2f69672...`)，较 `v2.7.0` 增量仅 `+0.03/+0.04 MiB` | **PASS** |

---

## 二、方案 B 真机实拍目视验收与回归过程记录

在真实 Electron 桌面端（`1440×900`）下自动截取并逐像素对照 Stitch 方案 B（Project `14263043201979120922`）三联屏定稿：
1. **主舞台默认态（`music_option_b_main.png`）**：左侧细分隔线独立一级 `音乐` 入口（`Ctrl+7`），零 `TelaFirstRunWizard` 遮挡；暖炭极简底色与顶部环境光晕；居中大留白思源宋体歌本（支持行聚焦微光 AI 润色胶囊、韵脚微线与中英双语插段按钮）；右侧雕塑感黑胶唱片、2 行暖金逐字跟唱与精细柱状声波 Seek；底部单行浮空毛玻璃生成条。
2. **编曲调音浮层展开态（`music_option_b_popover.png`）**：同屏向上展开半透明磨砂面板，覆盖 AI 一键写全曲灵感行、8 枚曲风词片、模式/时长/BPM、8 套经典和弦走向转调与 Web Audio 钢琴即时试听、五档本地引擎预设与高级 LoRA/下载确认门禁。
3. **右侧 560px 侧滑后期抽屉态（`music_option_b_drawer.png`）**：左侧画布自然压暗，右侧滑出磨砂抽屉覆盖「分轨混音（6 轨色标 + `M/S` 静音独奏 + 增益推子 + 同步波形）」、「乐谱与扒谱（ABC 编辑器 + 软合成三音色即时试听 + 校验移轨去和弦）」与「对词与 MV（Qwen3+VAD 逐字对齐跳播 + 唱片级 6 步 MV 流水线）」。

### 实测过程中发现并现场根治的真实缺陷
1. **React `useEffect` 重入覆写用户编辑状态（高危）**：`useStudioI18n` 每次渲染返回新函数引用，导致 `callMusicTool -> refreshLibrary` 依赖变动反复触发重拉并覆盖用户当前编辑的 ABC 乐谱与选中草稿。已用 `tRef` + `didInitRef` 锁定仅挂载初始化一次，并在切换草稿前清空延迟保存定时器。
2. **空白段落无法直接键入 & 回车空行丢失**：新建空白草稿 `[Verse 1]\n\n[Chorus]\n` 时 `parseLyricsToSections` 过滤空行导致无输入框渲染。已引入每段至少保留一行输入及 `extraEmptyLine` 回车即时占位机制，同时保持纯函数 `serializeSectionsToLyrics` 往返语义纯净。
3. **英文界面下标准段落标签国际化**：标准段头（主歌/副歌/导歌/桥段等）改为经 `i18nStudio.ts` 随当前语言自动映射，实现 `M08` 全 7 阶段英文 `0` 中文泄漏。
4. **视觉减法打磨**：移除 44px 音乐顶栏与全局 TitleBar 重叠的右侧「送入时间线」按钮，底部快捷插段按钮改为跟随语言自动双语呈现。
