# DirectCut 独立音乐制作工作台页面（方案 B · 极简中心歌本舞台）架构设计

> 状态：**视觉方向已定稿（方案 B）· 待最终确认开工** | 目标版本：`DirectCut v2.8.0` | 作者：方知微 (`@superfang119`)
> Stitch 视觉真源：`projects/14263043201979120922`（主屏 `OptionB_CenteredCanvas` + 编曲浮层 + 侧滑后期轻抽屉）

---

## 1. 设计理念与定稿方向（方案 B · 极简中心歌本舞台）

彻底告别“黑框套黑框、多页签来回跳转”的传统工程表单，融合 **独立音乐人歌本极简美学（大留白、暖炭暗纸、思源宋体诗意排版、零硬边框分层）** 与 **Suno / MiniMax-Music 同屏零切页闭环**：

1. **一屏闭环，零切页打断**：在唯一主舞台上顺滑完成「新建歌本草稿 → AI 灵感写全曲或沉浸手写歌词 → 划选单句唤出 AI 润色/押韵/续写 → 底部悬浮毛玻璃条一键生成多版本 → 右侧悬浮旋转黑胶卡即时试听并排对比 Take A/B/C → 一键送剪辑时间轴」。
2. **渐进式披露（Progressive Disclosure）**：
   - 默认主屏保持极度纯净、大面积呼吸留白；
   - 高级编曲设定（AI 灵感写全曲、曲风灵感词片、歌曲/纯音乐/翻唱、时长、生成版数、8 套经典和弦试听、五档本地音乐引擎与 LoRA）收纳在**底部悬浮毛玻璃生成条的向上展开浮层**中；
   - 进阶后期工具（**分轨混音 / 乐谱与扒谱 / Qwen3+VAD 对词与 MV**）收纳在顶栏右上角触发的**右侧滑出轻抽屉（560px）**中，用完即合，绝不破坏歌本主屏的宁静。
3. **独立于 Tela 视频引擎**：进入独立一级页面 **`音乐`（`stage-music`，快捷键 `Ctrl+7`）** 时绝不弹出 Tela 视频引擎安装引导；在「仅剪辑模式 `DIRECTCUT_EDIT_ONLY=1`」下保持隐藏与 0 探测，100% 兼容既有 `M10` 门禁。

---

## 2. 空间布局与核心组件架构

### 2.1 固定壳层接入（零破坏 `Ctrl+1..6`）
- **`apps/desktop/src/renderer/src/shell/stages.ts` & `useGlobalShortcuts.ts`**：
  - 在 `StageRail` 底部增加细分隔线与独立一级阶段 **`音乐`（`id: 'music'`, `testId: 'stage-music'`, `shortcutNum: 7`, `Ctrl+7`, `aiStage: true`）**；
  - 唯一默认子模式 `mode-music-studio`（向后兼容旧路由别名 `mode-music` 自动重定向至 `stage-music`，并移除「资产」下重复的「配乐工坊」二级标签）；
  - 在 `StartStage` 启动台新增醒目「音乐制作台」直达入口卡片。
- **顶部极简控制栏（`44px`）**：左侧面包屑（`歌本 / 栀子风来时`）+ 极细引擎状态绿点（`ACE + YuE2 就绪` / 点开查看显存与引擎详情）；右侧 3 个轻抽屉触发器（`分轨`、`乐谱`、`对词/MV`）+ 一键 `推送至时间轴`。

### 2.2 方案 B 主舞台三区架构（`stages/music/MusicStage.tsx`）
| 区域 | 尺寸与定位 | 核心体验与交互 |
| :--- | :--- | :--- |
| **左极静歌本栏** (`MusicSongbookRail.tsx`) | `230px`（可一键折叠） | 持久化歌本与草稿切换（`栀子风来时` / `海盐晨光` / `+ 新建歌曲`）、底部轻量「翻唱 / 参考音频」开关与本地音频拖入入口 |
| **中央沉浸歌本画布** (`MusicLyricCanvas.tsx` + `MusicComposerDock.tsx`) | `flex: 1`（居中写作列 `max-width: 640px`，宽裕呼吸留白） | ① 大字思源宋体可编辑歌名 + 低调 `BPM · 调性 · 曲风` 元信息；② 开放无框大行距歌词写作区（`[主歌]`/`[副歌]` 低调分段、聚焦段落自动以极细下划线柔显中文十三辙/拼音韵脚与微弱字数密度提示）；③ 选中任意句或段落上方轻浮毛玻璃 **AI 微光条**（`重写这句 · 押韵优化 · 扩写副歌`）；④ 底部悬浮毛玻璃 **生成坞**（自然风格描述 + 模型胶囊 + 焰橙 `生成` 按钮；点击左侧调音图标向上展开 **编曲浮层 `MusicComposerPopover.tsx`**：AI 一句话灵感写全曲、10 套曲风词片、歌曲/纯音乐/翻唱、时长/版数、8 套经典和弦走向钢琴试听、五档引擎预设与下载确认门禁） |
| **右侧悬浮黑胶试听与版本栏** (`MusicVinylPlayerRail.tsx`) | `350px` | ① 顶部雕塑感悬浮唱片卡：纯 CSS/SVG 黑胶唱片（播放时平滑缓转 + 暖琥珀径向氛围光晕）、2 行思源宋体实时逐字暖金同步跟唱预览、Canvas2D 高密度极细垂直柱状真音频波形（点击拖拽 Seek、A-B 循环、`-5s / 播放 / +5s`）；② 中部多版本试听流（`版本 E ★` / `版本 D` / `清唱 Demo` 一键切听、星标收藏、A/B 对比、导入本地音轨、重命名/删除）；③ 底部极简流转三键（`分轨混音` / `逐字对齐` / `导入时间轴`） |

### 2.3 右侧滑出后期轻抽屉（`MusicPostDrawer.tsx`，`560px` 磨砂叠层，切抽屉全程不断音）
1. **分轨混音（`stems`）**：`BS-RoFormer 纯净干声` / `HT-Demucs 6 轨分轨` / `Apollo 48kHz 修复` + **6 轨 Web Audio 严格同步混音试听台**（细腻垂直柱状声波、独立 `M` 静音 / `S` 独奏、dB 增益滑条、统一焰橙播放头竖线、单轨导出、一键全部分轨推上剪辑时间轴、按分镜切 48kHz 干声）。
2. **乐谱与扒谱（`score`）**：简洁钢琴卷帘与小节标尺 + 语法着色双声部 ABC 编辑器 + **纯前端 Web Audio 软合成器即时试听旋律**（原声钢琴 / 电钢琴 / 木吉他）+ 4 项乐理体检指标 + `ACE 作曲出谱` / `SheetSage2 音频扒谱` / `交由 YuE2 渲染成歌`。
3. **对词与 MV（`mv`）**：上半区 `Qwen3-ForcedAligner 0.6B + 干声 VAD 起音吸附` 逐字对齐（量化 MAE/静音字清零条、点击任意句直接驱动主黑胶播放器跳播核对、一键思源宋体双语字幕推上时间轴）；下半区唱片级 MV 节拍分镜规划（17 曲风 × 14 套风格母版调色板、6 检门禁、H3 提示词编译与一键推入剪辑/制片台）。

---

## 3. 核心引擎与后端模块化拆分（KISS · 零第三方音频包 · SSOT 零膨胀）

| 模块路径 | 职责 |
| :--- | :--- |
| `shared/songwritingEngine.ts` | 纯 TS 词曲引擎：歌词段落解析/序列化、逐行字数/音节唱速密度检测、中文十三辙与英文尾音押韵分组、8 套经典和弦走向转调与离线确定性词曲骨架生成 |
| `main/musicSongwriter.ts` | 复用 DirectCut `MagicConfig` 本地/云端 LLM 实现 `draft_song`（灵感写全曲）、`rewrite_section`、`continue_section`、`polish_rhyme`，无 LLM 时自动回退离线确定性骨架 |
| `main/musicLibraryStore.ts` | 持久化歌本草稿（`drafts`）与已渲染曲目库（`tracks`），原子落盘于用户应用数据目录 `music-library.json`（零硬编码盘符路径），自动挂载 `create_song`/`split_stems`/`align_karaoke_to_captions` 产出 |
| `renderer/src/stages/music/musicAudioEngine.ts` | 纯 Web Audio API 引擎：真音频精细柱状波形峰值提取、`studio-media://` 零拷贝流式播放与 A-B 循环、6 轨同步 `AudioBufferSourceNode` + `GainNode` 实时 `M/S` 混音、轻量 ABC 旋律与和弦走向钢琴软合成即时试听 |
| `renderer/src/stages/music/musicPresets.ts` | 10 套曲风灵感词片、4 套曲式结构、8 套经典和弦走向 |
| `renderer/src/stages/music/*.tsx` + `music-stage.css` | 方案 B 全套高质感 UI 组件（兼容 4 套 DirectCut 主题：Dark / Grey / Amber / Light，默认暖炭精调且严格通过 WCAG 对比度与 `1280×800` 零溢出校验）；保留 `MusicStudioView.tsx` 兼容转发壳 |

---

## 4. MCP SSOT 零膨胀扩展契约（维持 `146/146` 工具总数）
- 仅在 **`#142 manage_music_studio`** 中新增 4 个轻量动作（全部豁免单卡 GPU 串行锁）：
  - `write_song`（`draft_song | rewrite_section | continue_section | polish_rhyme | analyze_lyrics`）
  - `list_library`（读取歌本草稿与曲目作品库）
  - `save_library_item`（新建/更新歌本草稿或曲目元数据/星标/LRC/分轨关联）
  - `delete_library_item`（移除记录，默认不删磁盘原文件）
- `set_ui_state` 与导航层支持 `stage: "music"` 及轻抽屉切换，并 100% 向后兼容 `mode-music`。
