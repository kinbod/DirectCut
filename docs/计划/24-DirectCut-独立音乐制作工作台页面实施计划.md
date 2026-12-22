# DirectCut 独立音乐制作工作台页面（方案 B · 极简中心歌本舞台）实施计划

> 对应架构设计：[28-DirectCut-独立音乐制作工作台页面架构设计.md](../模块设计/28-DirectCut-独立音乐制作工作台页面架构设计.md) | 状态：**视觉方案 B 定稿 · 待确认开工**

---

## Phase 1：词曲编写引擎、持久化歌本/作品库与 Web Audio 音频底座
1. 新增 `apps/desktop/src/shared/songwritingEngine.ts`（纯 TS，零 Node/Electron 依赖）：歌词段落解析与序列化、逐行字数/音节密度体检、中文十三辙/英文押韵分组、8 套经典和弦走向与离线确定性词曲骨架。
2. 新增 `apps/desktop/src/main/musicSongwriter.ts` 与 `apps/desktop/src/main/musicLibraryStore.ts`：复用 `MagicConfig` LLM 执行全曲编写与单句/单段润色改写（离线自动兜底）；原子持久化用户目录 `music-library.json`（歌本草稿 `drafts` + 曲目作品 `tracks`，自动挂接渲染/分轨/对词产出）。
3. 在 `schemas/mcp-tools.ssot.json` 的 `#142 manage_music_studio` 中新增 `write_song`、`list_library`、`save_library_item`、`delete_library_item`（SSOT 维持 `146/146` 零膨胀），同步 `codegen-mcp-schema.mjs`、`mcp_tools_studio_bridge.cpp`、`gpuSerialMutex.ts` 与 `mcpDesktopBridge.ts`。
4. 新增 `apps/desktop/src/renderer/src/stages/music/musicAudioEngine.ts` 与 `musicPresets.ts`：Canvas2D 精细柱状真波形峰值提取、A-B 循环、6 轨同步 Web Audio `Mute/Solo/Gain` 混音器、ABC 旋律与和弦走向钢琴软合成器即时试听。
5. 编写纯 Node 单测：`songwritingEngine.test.ts`、`musicLibraryStore.test.ts`、`musicAudioEngine.test.ts`，接入 `pnpm test:unit`。

## Phase 2：独立一级页面 `stage-music` 接入与方案 B 高定 UI 落地（`design-to-code`）
1. 升级 `stages.ts`、`StageRail.tsx`、`useGlobalShortcuts.ts`、`App.tsx`、`StartStage.tsx`：
   - 新增独立一级阶段 `music`（`stage-music`，`Ctrl+7`，`aiStage: true` 确保仅剪辑模式零探测）；
   - 彻底解除 `TelaFirstRunWizard` 对音乐页面的拦截；
   - 兼容历史 `mode-music` 路由自动重定向至 `stage-music`，移除「资产」下重复的「配乐工坊」二级页签，并在启动台「开始」增加「音乐制作台」直达入口。
2. 1:1 还原 Stitch 方案 B（`OptionB_CenteredCanvas` + 编曲浮层 + 侧滑轻抽屉）实现模块化组件：
   - `MusicStage.tsx` + `music-stage.css`（完整适配 Dark / Grey / Amber / Light 四套主题与 `1280×800` 零溢出）；
   - `MusicSongbookRail.tsx`（可折叠左窄栏歌本草稿列表 + 新建歌曲 + 翻唱/参考音频）；
   - `MusicLyricCanvas.tsx`（居中大留白思源宋体歌本写作区 + 聚焦韵脚柔线下划线 + 选句悬浮 AI 润色/押韵/续写微光胶囊）；
   - `MusicComposerDock.tsx` + `MusicComposerPopover.tsx`（底部悬浮毛玻璃生成条 + 向上展开的编曲/灵感/曲风词片/和弦试听/五档引擎浮层 + 下载确认门禁）；
   - `MusicVinylPlayerRail.tsx`（右侧悬浮旋转黑胶唱片卡 + 实时逐字暖金同步跟唱 + 精细柱状波形 Seek/A-B 循环 + 多版本并排试听与星标收藏）；
   - `MusicPostDrawer.tsx`（右侧 `560px` 磨砂侧滑抽屉，切抽屉全程不断音，内含 `分轨混音` / `乐谱与扒谱` / `对词与 MV` 三大后期台）。
3. 补齐 `i18nStudio.ts` 中英双语词条，确保 `0` 硬编码中文、`0` 功能 emoji，保留 `MusicStudioView.tsx` 兼容导出壳。

## Phase 3：全栈 11 项双轨门禁验收与真机高保真视觉核验
1. 更新 `scripts/check-studio-i18n.mjs` 覆盖 `stages/music/`、`scripts/mcp-e2e-selftest.mjs`（校验 `write_song` 与歌本/作品库 CRUD）与 `scripts/ui-e2e-selftest.mjs`（更新 `M20`/`M22` 入口并新增 `M23` 方案 B 独立音乐制作页面：一级 `stage-music`/`Ctrl+7`、歌本新建/编辑/AI 润色条、编曲浮层展开/和弦试听、黑胶播放器与多版本切换、侧滑三抽屉、四主题对比度与 `1280×800` 零溢出）。
2. 串行编译 C++ CLI 与原生插件，100% 绿灯通过全套 11 项双轨门禁，并截取 Electron 实机运行高清截图（主屏、编曲浮层、侧滑分轨抽屉、四主题）亲眼逐张验收。

## Phase 4：文档归档与收口
- 输出验收报告 `docs/测试/54-DirectCut-独立音乐制作工作台页面全栈与真机验收报告.md`，同步更新设计/计划/测试三份 `INDEX.md`。
