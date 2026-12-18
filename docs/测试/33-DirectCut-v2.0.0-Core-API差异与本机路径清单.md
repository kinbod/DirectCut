# DirectCut v2.0.0 Core API 差异与本机路径清单

> **作者**：方知微 (Fang Zhiwei) (@superfang119) · `GPL-3.0-or-later OR Commercial`
> **文档阶段**：DirectCut v2.0.0 合并 · 阶段 0.3 只读深度盘点（为阶段 1.1–1.6 工程迁入、Core 统一、数据层前置与本机路径清零提供精确改造表）
> **核验日期**：2026-12-18
> **上位规划**：[09-DirectStudio并入DirectCut合并实施计划.md](../计划/09-DirectStudio并入DirectCut合并实施计划.md)、[11-DirectCut-v2.0.0-合并详细实施规划.md](../计划/11-DirectCut-v2.0.0-合并详细实施规划.md)（阶段 1.1–1.6）、[12-DirectCut-v2.0.0-Tela外挂配置方案.md](../计划/12-DirectCut-v2.0.0-Tela外挂配置方案.md)（第七、八、九节）
> **比对范围（只读实测）**：
> - DirectCut 仓库：`e:\codexproject\自动剪辑`（`native/core/`、`native/CMakeLists.txt`、`third_party/`、`package.json`、`apps/desktop/`）
> - DirectStudio 仓库：`E:\codexproject\DirectStudio`（`native/core/`、`native/studio*`、`native/CMakeLists.txt`、`apps/studio/`、`scripts/`、`third_party/`、`package.json`）

---

## 一、核心盘点结论与数字总览

| 指标 | 实测数值 | 关键事实结论 |
|---|---:|---|
| `native/core/` 逐文件总数 | **17 个文件** | **6 个字节级完全一致**（SHA-256 相同）、**2 个 DirectCut 独有新增**（`clip_motion.hpp/.cpp`）、**9 个 DirectCut 向后兼容超集演进** |
| `DirectStudio/native/studio*` 对 `directcut` 引用总数 | **309 处** | 分布于 17 个文件（16 处 `#include` + 2 处注释/Schema 描述 + 291 处代码符号调用，共涉及 14 个 `directcut::` 符号） |
| **Core API 破坏性编译/签名差异点数** | **0 处** | DirectCut 新版 `native/core` 为严格向后兼容超集；DirectStudio 309/309 处调用全部**直接源码/编译兼容**，零签名破坏！ |
| Core 行为/工程级注意点（非编译报错） | **4 处** | NTSC 有理帧率精度升级、`stamp_relative_paths` 冗余调用、阶段 1.4 元数据补写、`sanitize` 时长夹紧确认 |
| 扫描命中的本机绝对路径总数 | **41 处** | **生产源码 33 处**（阶段 1.6 须清零/规范化）+ **测试样例 8 处**（单独标出） |
| 生产源码硬编码路径分布 | **33 处** | `studio_types.hpp`（25）、`tela_runtime.cpp`（4）、`studio_mcp_byoa_drama.cpp`（2）、`apps/studio/src/main/byoaAgents.ts`（2，含之前规划未覆盖的 `E:\win\deepseek-harness\...`）；`scripts/` 为 **0 处** |
| 依赖兼容性（`third_party/` & `package.json`） | **100% 兼容** | `nlohmann/json.hpp` SHA-256 相同；`FFmpeg 9.1` 版本号完全一致；两边前端 React 19.1 / Electron 35.2 / Vite 6.3 / TS 5.8 版本完全对齐 |

---

## 二、逐文件对比：`DirectCut native/core/` vs `DirectStudio native/core/`

### 2.1 全量 17 个文件逐一比对总表

| # | 相对路径（`native/core/` 下） | DC 行数 | DS 行数 | 差异行数（DS→DC） | SHA-256 一致 | 演进内容与兼容性结论 |
|---:|---|---:|---:|---|:-:|---|
| 1 | `include/directcut/color_grade.hpp` | 145 | 145 | `0` | **是** | 完全一致 |
| 2 | `include/directcut/fcpxml_exporter.hpp` | 19 | 19 | `0` | **是** | 完全一致 |
| 3 | `include/directcut/project_health.hpp` | 56 | 56 | `0` | **是** | 完全一致 |
| 4 | `include/directcut/room_io.hpp` | 42 | 42 | `0` | **是** | 完全一致（DirectStudio 最核心包含的头文件，15 处 `#include`） |
| 5 | `include/directcut/str_util.hpp` | 37 | 37 | `0` | **是** | 完全一致 |
| 6 | `src/project_health.cpp` | 430 | 430 | `0` | **是** | 完全一致 |
| 7 | `include/directcut/clip_motion.hpp` | 73 | — | *DC 新增* | 否 | Wave 3 片段动效预设表与求值声明（DS 未引用，无冲突） |
| 8 | `src/clip_motion.cpp` | 364 | — | *DC 新增* | 否 | Wave 3 片段动效实现（由 `core/CMakeLists.txt` 编译进 `directcut_core_lib`） |
| 9 | `CMakeLists.txt` | 24 | 23 | `+1 / -0` | 否 | 仅在 `add_library(directcut_core_lib STATIC ...)` 中新增 `src/clip_motion.cpp` |
| 10 | `include/directcut/types.hpp` | 2,513 | 1,580 | `+953 / -20` | 否 | **向后兼容超集**：全部 20 处删改经逐行复核均为枚举末尾追加（`ClipKind` +`Shape`/`Transition`、`TransitionKind` 16→32、`ColorGrade` 14→36 Look、`ClipFxItem` 18→44 FX）、`SpeedRamp` 曲线分支扩展、`Keyframes` 支持 `fx:`/`mask:`、`Project::snap_frame` NTSC 有理帧率化、`resolve_overlaps` 跳过独立转场片；无任何结构体成员删除或改名 |
| 11 | `include/directcut/editor_model.hpp` | 178 | 93 | `+85 / -0` | 否 | **纯增量追加**：新增 Wave 3–7 的 Undo/Redo 方法（`merge_clips`/`reverse_clip`/多遮罩/防抖/增强/人声/交互抠图/跨帧追点/转场包），DS 未 `#include` |
| 12 | `include/directcut/keyframes.hpp` | 104 | 61 | `+44 / -1` | 否 | **纯增量追加**：新增 `fx:`/`mask:` 动态关键帧求值，1 处删改仅为注释文案更新，DS 未 `#include` |
| 13 | `src/color_grade.cpp` | 1,323 | 1,194 | `+129 / -0` | 否 | **纯增量追加**：新增 22 种电影 Look 查找表 |
| 14 | `src/editor_model.cpp` | 1,756 | 537 | `+1246 / -27` | 否 | 新增 Wave 3–7 事务编辑实现与多时间线/磁力联动修复，DS 未调用 |
| 15 | `src/fcpxml_exporter.cpp` | 602 | 599 | `+9 / -6` | 否 | 兼容导出 `ClipKind::Shape` 与 `ClipKind::Transition`，DS 未调用 |
| 16 | `src/keyframes.cpp` | 525 | 404 | `+121 / -0` | 否 | 动态 `fx:`/`mask:` 关键帧求值实现，DS 未调用 |
| 17 | `src/room_io.cpp` | 2,668 | 1,319 | `+1533 / -184` | 否 | 新增 Wave 3–7 全量稀疏 JSON 字段存取、`TimelineSequence` 多时间线读写（仅 `timelines.size()>=2` 时序列化，单时间线 `.room` 零侵入）、`sanitize_sequence_fields` 重构；所有原有 JSON 字段与 `save_room_file`/`load_room_file` 签名 100% 保持兼容 |

### 2.2 关键头文件 20 处删除行逐项复核（`types.hpp` & `keyframes.hpp`）

- `types.hpp` 全部删除行分布：
  - 枚举尾逗号增项（4 处）：`ClipKind`（+`Shape`, `Transition`）、`TransitionKind`（+16 项）、`all_transition_kinds()`、`ColorGrade::built_in_looks()`（+22 项）——**完全向后兼容**。
  - 字符串解析与校验放宽（3 处）：`parse_transition_kind_opt`（多接受 `wipeleft`）、`ClipFxItem::is_known_kind`（多接受 26 个 FX 与声明式包 token）、`KeyframePoint::is_known_property`（多接受 `fx:`/`mask:`）——**只扩不缩，向后兼容**。
  - `SpeedRamp`（2 处）：保留既有 4 点平滑梯形积分逻辑，仅在 `has_curve()` 为真时走多点曲线分支——**默认行为不变**。
  - `Clip::is_transformable()`（1 处）：增加 `|| kind == ClipKind::Shape`——**向后兼容**。
  - `Project::snap_frame(double t)`（2 处）：从 `std::round(t * fps) / fps` 升级为 `if (!is_frame_quantize()) return t; return snap_to_frame(t, fps);`（其中 `effective_fps` 对 `23.976`/`29.97`/`59.94`/`119.88` 精确有理化为 `24000/1001` 等）——**签名不变，整数帧率结果完全一致**。
  - `Project::resolve_overlaps(...)`（4 处）：过滤 `ClipKind::Transition` 独立转场片——**对原有 5 种 ClipKind 行为完全一致**。
- `keyframes.hpp`（1 处）：仅一行三斜线文档注释更新。
- 核查确认：`DirectStudio/native/studio*` 中**零处** `using namespace directcut` 或 `using directcut::` 隐式引入。

---

## 三、`DirectStudio/native/studio*` 对 `directcut::` / `native/core` 全部 309 处调用审计

### 3.1 按文件分布（17 个文件，合计 309 处）

| 文件（`E:\codexproject\DirectStudio\` 下） | 命中数 | 包含头文件 | 引用符号明细 | 兼容性 |
|---|---:|---|---|:-:|
| `native/studio_cli/src/main.cpp` | 43 | `directcut/room_io.hpp` (L28) | `path_to_utf8` / `utf8_to_path`（全为自测路径读写） | 直接兼容 |
| `native/studio_mcp/src/studio_mcp_render_qa.cpp` | 41 | `directcut/room_io.hpp` (L15) | `generate_uuid`, `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio_mcp/src/studio_mcp_byoa_drama.cpp` | 40 | `directcut/room_io.hpp` (L16) | `generate_uuid`, `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio/src/studio_audit.cpp` | 27 | `directcut/room_io.hpp` (L18) | `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio/src/directcut_bridge.cpp` | 24 | `directcut/room_io.hpp` (L9), `directcut/types.hpp` (L10) | **唯一操作 `.room` 核心数据模型的文件**（见 3.2 逐行核查） | 直接兼容（含 4 项注意点） |
| `native/studio/src/studio_types.cpp` | 22 | `directcut/room_io.hpp` (L14) | `generate_uuid`, `utf8_to_path`, `path_to_utf8`, `path_to_generic_utf8` | 直接兼容 |
| `native/studio/src/tela_runtime.cpp` | 21 | `directcut/room_io.hpp` (L30) | `generate_uuid`, `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio/src/studio_templates.cpp` | 20 | `directcut/room_io.hpp` (L13) | `generate_uuid`, `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio/src/studio_features.cpp` | 16 | `directcut/room_io.hpp` (L17) | `generate_uuid`, `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio_mcp/src/studio_mcp_engine.cpp` | 11 | `directcut/room_io.hpp` (L16) | `generate_uuid`, `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio/src/prompt_compiler.cpp` | 11 | `directcut/room_io.hpp` (L27) | `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio_mcp/src/studio_mcp_features.cpp` | 10 | `directcut/room_io.hpp` (L13) | `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio/src/studio_extensions.cpp` | 10 | `directcut/room_io.hpp` (L20) | `generate_uuid`, `utf8_to_path`, `path_to_utf8` | 直接兼容 |
| `native/studio/src/studio_model.cpp` | 6 | `directcut/room_io.hpp` (L10) | `generate_uuid` | 直接兼容 |
| `native/studio/src/kitty_preview.cpp` | 5 | `directcut/room_io.hpp` (L23) | `utf8_to_path` | 直接兼容 |
| `native/studio_mcp/src/studio_mcp_schemas.cpp` | 1 | — | L638 描述字符串提及 `directcut::load_room_file` | 直接兼容 |
| `native/studio/include/directstudio/directcut_bridge.hpp` | 1 | — | L39 注释提及 `directcut::load_room_file` | 直接兼容 |
| **合计** | **309** | **16 处 `#include`** | **14 个代码符号，0 处编译破坏** | **100% 直接兼容** |

### 3.2 按符号聚合清单与核心调用点（`directcut_bridge.cpp`）逐行核验

| 符号 | 总引用次数 | 所在核心头文件 | 签名/语义变化核验 |
|---|---:|---|---|
| `directcut::utf8_to_path` | 162 | `room_io.hpp` | 零变化（`room_io.hpp` 字节完全相同） |
| `directcut::path_to_utf8` | 99 | `room_io.hpp` | 零变化 |
| `directcut::generate_uuid` | 42 | `types.hpp` | 零变化 |
| `directcut::path_to_generic_utf8` | 1 | `room_io.hpp` | 零变化 |
| `directcut::SavedDocument` | 2 | `types.hpp` | `version`、`project`、`extra_fields` 字段与默认值完全一致（`directcut_bridge.cpp:34,135`） |
| `directcut::Project` | 1（及成员访问） | `types.hpp` | `make_default()` 仍初始化 2V+2A 轨道；`width`/`height`/`fps`/`export_name`/`video_tracks`/`audio_tracks`/`assets`/`clips`/`markers`/`snap_frame()`/`stamp_relative_paths()` 均存在且签名不变（`directcut_bridge.cpp:36-118,149`） |
| `directcut::MediaAsset` & `MediaKind` | 1 / 2 | `types.hpp` | `id`/`path`/`name`/`kind`/`duration`/`width`/`height`/`fps`/`has_audio` 字段名与类型完全不变；新增 `proxy_path` 为 `std::optional` 默认空（`directcut_bridge.cpp:61-71`） |
| `directcut::Clip` & `ClipKind` | 2 / 5 | `types.hpp` | `id`/`track_id`/`kind`/`asset_id`/`start`/`duration`/`link_id` 完全不变；新增字段均为 `std::optional`；`ClipKind::Video/Image/Audio` 枚举值与序位不变（`directcut_bridge.cpp:75-96,138`） |
| `directcut::Marker` | 2 | `types.hpp` | `id`/`time`/`name`/`tint` 字段完全不变（`directcut_bridge.cpp:44,99-104`） |
| `directcut::save_room_file` | 1 | `room_io.hpp` | 签名 `void save_room_file(const std::string&, SavedDocument)` 完全不变（`directcut_bridge.cpp:119`） |
| `directcut::load_room_file` | 1（+2 注释） | `room_io.hpp` | 签名 `SavedDocument load_room_file(const std::string&)` 完全不变（`directcut_bridge.cpp:135`） |

### 3.3 签名变化需修改项与 4 处行为/阶段 1.4 联动注意点

- **签名变化强制修改项**：**0 处**（切换链接至 DirectCut `native/core` 后可直接零改动通过 C++20 `/W4` 编译）。
- **需在阶段 1.2 / 1.4 关注的 4 处行为与联动改造点**：

| # | 位置（文件 + 行号） | 现象/差异说明 | 阶段 1.2 / 1.4 建议改法 |
|---:|---|---|---|
| 1 | `native/studio/src/directcut_bridge.cpp:59, 107` | 调用 `doc.project.snap_frame(...)`：新版改为 NTSC 有理帧率量化（`23.976→24000/1001` 等）并受 `frame_quantize` 开关控制（默认 true）。24/25/30/60fps 数值不变，NTSC 帧率精度更高。 | 保持直接调用即可；若自测出现 23.976fps 断言，使用 `1e-4` 容差或 `effective_fps` 对齐。 |
| 2 | `native/studio/src/directcut_bridge.cpp:115-119` | `export_to_room` 先手工调用 `doc.project.stamp_relative_paths(...)`，随后调用 `directcut::save_room_file(out_room_path, doc)`；而新版 `room_io.cpp:2635` 已在 `save_room_file` 内部自动执行 `stamp_relative_paths`。 | 无害但冗余一次 `weakly_canonical` 磁盘遍历；阶段 1.4 更新 `export_to_room` 时可删除 L115–118 手工调用。 |
| 3 | `native/studio/src/directcut_bridge.cpp:75-97` & `36-41` | 现有导出未写入阶段 1.4 新增的双向关联字段。 | **阶段 1.4 联动改法**：在 `vclip`（及配对 `aclip`）上写入 `vclip.studio_shot_id = shot.id;`、`vclip.studio_take_id = take->id;`；若外部传入源 `.dstudio` 路径，则填充 `doc.project.studio_project_path`（规范化为相对路径）；同时在 `verify_room_roundtrip`（L130–158）增加对 `studio_shot_id`/`studio_take_id` 的往返断言。 |
| 4 | `native/studio/src/directcut_bridge.cpp:56-59` & `room_io.cpp:1836-1837` | `load_room_file` 末尾执行 `p.sanitize()`，会将短于 `min_frame_duration(fps)` 的片段夹紧为 1 帧。`DirectCutBridge` 已有 `std::max(1.0 / doc.project.fps, ...)`，在整数 fps 下完全一致；NTSC fps 时建议改用 `directcut::min_frame_duration(doc.project.fps)`。 | 阶段 1.4 顺手把 L59 的 `1.0 / doc.project.fps` 替换为 `directcut::min_frame_duration(doc.project.fps)`，确保 NTSC 下完全幂等。 |

---

## 四、阶段 1.4 数据层前置设计：`Clip` 与 `Project` 可选元数据

依据 11 号规划阶段 1.4 与 U3.1–U3.4，为实现制片镜头到时间线的双向追溯（“新版本角标替换”与“返回制片修改此镜头”），在 DirectCut Core 中新增 3 个**稀疏可选字段**，未设置时不写入 JSON，**100% 保持旧 `.room` / `.dcut` 字节级向后兼容**。

### 4.1 C++ 数据结构变更（`e:\codexproject\自动剪辑\native\core\include\directcut\types.hpp`）

1. **`struct Clip`**（插入位置：L1797 `interactive_matte` 之后、L1798 `extra_fields` 之前）：
   ```cpp
   // DirectCut v2.0.0 optional studio link metadata (omitted from .room/.dcut when unset)
   std::optional<std::string> studio_shot_id; // JSON key: "studioShotId"
   std::optional<std::string> studio_take_id; // JSON key: "studioTakeId"
   ```
2. **`struct Project`**（插入位置：L1973 `proxy_enabled` 之后、L1974 `extra_fields` 之前）：
   ```cpp
   // DirectCut v2.0.0 optional link to sibling DirectStudio project (.dstudio; prefer relative path)
   std::optional<std::string> studio_project_path; // JSON key: "studioProjectPath"
   ```

### 4.2 JSON 序列化、反序列化与不变量规范（`e:\codexproject\自动剪辑\native\core\src\room_io.cpp`）

| 位置 | 精确修改要求 |
|---|---|
| `clip_to_json`（L859 之后、`merge_extra` 之前） | 仅当 `c.studio_shot_id.has_value() && !c.studio_shot_id->empty()` 时写入 `j["studioShotId"] = *c.studio_shot_id;`；同理仅非空时写入 `j["studioTakeId"]`。 |
| `clip_from_json`（L1473 之后、`extract_unknown` 之前） | 兼容读取 `"studioShotId"` / `"studio_shot_id"` 与 `"studioTakeId"` / `"studio_take_id"`（仅非空字符串赋值）；**必须将这 4 个键加入 L1474–1482 `extract_unknown` 白名单**，防止字段双写进 `extra_fields`。 |
| `to_json_doc`（L2445 之后、`merge_extra` 之前） | 仅当 `doc.project.studio_project_path.has_value() && !doc.project.studio_project_path->empty()` 时写入 `pj["studioProjectPath"] = *doc.project.studio_project_path;`。 |
| `from_json_doc`（L2610 之后、`extract_unknown` 之前） | 兼容读取 `"studioProjectPath"` / `"studio_project_path"`；**必须将这 2 个键加入 L2611–2618 `extract_unknown` 白名单**。 |
| `sanitize_sequence_fields`（L1834 循环内）& `Project::sanitize`（L2269） | 若 `studio_shot_id` / `studio_take_id` / `studio_project_path` 为空串则 `.reset()`，确保序列化干净稀疏。 |
| 剪辑衍生操作语义（`types.hpp` & `editor_model.cpp`） | `split_clip`、`duplicate_clip`、`reversed_from`、`cropped_to` 及多时间线 `TimelineSequence` 通过值拷贝 `Clip` **天然保留** `studio_shot_id` / `studio_take_id`；`EditorModel::merge_clips` 合并多个片段时：若所有待合并片段的 `(studio_shot_id, studio_take_id)` 相同则保留，不同则清空（避免合并跨镜头片段后指向错乱）。 |

### 4.3 TypeScript 渲染端模型同步（`e:\codexproject\自动剪辑\apps\desktop\src\renderer\src\types\project.ts`）

- `export interface Clip`（L777 `ffmpegAf?: string` 之后）：
  ```ts
  /** v2.0.0 optional studio shot & take lineage metadata (omitted when unset) */
  studioShotId?: string
  studioTakeId?: string
  ```
- `export interface Project`（L866 `activeTimelineId?: string` 之后）：
  ```ts
  /** v2.0.0 optional relative path to sibling .dstudio production project */
  studioProjectPath?: string
  ```

---

## 五、DirectStudio 本机绝对路径硬编码全量清查表（阶段 1.6 清零改造表）

> **扫描范围**：`E:\codexproject\DirectStudio\native\`（不含 `build*`）、`apps/studio/`（不含 `node_modules/`、`out/`、`dist*`）、`scripts/`、`start-directstudio.bat`。
> **扫描工具**：`rg --pcre2 --max-columns 300 --max-columns-preview --max-filesize 2M` 覆盖所有盘符路径（`[A-Za-z]:[/\\]`）、UNC 路径与 Unix 用户目录，并叠加 `ComfyUI`/`deepseek-harness`/`ai/` 关键字二次交叉核验。

### 5.1 生产源码硬编码路径明细（共 33 处 — 阶段 1.6 必须全部清零）

> **重要发现**：比 12 号规划第九节初估的“30 行”多查出 **3 处**（`tela_runtime.cpp:526` `C:\tela\bin\tela.exe` 1 处 + `apps/studio/src/main/byoaAgents.ts:49,89` 2 处，其中 L49 的 `E:\win\deepseek-harness\...` 为明显本机私人盘符路径！）。

| # | 文件（`E:\codexproject\DirectStudio\` 下） | 行号 | 当前硬编码内容 | 阶段 1.6 改造方案 |
|---:|---|---:|---|---|
| 1 | `native/studio/include/directstudio/studio_types.hpp` | L201 | `tela_exe = R"(E:\ai\tela\v0.5.23\bin\tela.exe)"` | 默认值改为 `""`；运行时按「本机 `%APPDATA%\DirectCut\engines\tela.json` → `DIRECTCUT_TELA_EXE`（兼容 `DIRECTSTUDIO_TELA_EXE`）→ `PATH`」解析 |
| 2 | `native/studio/include/directstudio/studio_types.hpp` | L202 | `models_dir = R"(E:\ai\tela\models)"` | 默认值改为 `""`；由本机 `tela.json` 或 `TELA_MODELS` 注入 |
| 3 | `native/studio/include/directstudio/studio_types.hpp` | L203 | `comfyui_models_dir = R"(D:\ai\ComfyUI_windows_portable-G313\ComfyUI\models)"` | 默认值改为 `""`；由本机 `tela.json` 附加目录或 `COMFYUI_MODELS` 注入 |
| 4 | `native/studio/include/directstudio/studio_types.hpp` | L206 | `ideogram_checkpoint = R"(D:\ai\ComfyUI_...\ideogram_4.6_int8_convrot.safetensors)"` | 默认值改为纯文件名或 `""`；由 `resources/engines/tela-catalog.json` + 模型目录解析 |
| 5 | `native/studio/include/directstudio/studio_types.hpp` | L207 | `ideogram_text_encoder = R"(D:\ai\ComfyUI_...\qwen3vl_8b_int8_convrot.safetensors)"` | 同上（去绝对路径，仅保留相对逻辑名或清空由 catalog 驱动） |
| 6 | `native/studio/include/directstudio/studio_types.hpp` | L208 | `ideogram_vae = R"(D:\ai\ComfyUI_...\flux2-vae.safetensors)"` | 同上 |
| 7 | `native/studio/include/directstudio/studio_types.hpp` | L209 | `ideogram_skin_lora = R"(E:\ai\tela\models\loras\ID46dev_NB3_000001400.safetensors)"` | 默认值改为 `""`（社区可选 LoRA，通过本地导入/catalog 登记） |
| 8 | `native/studio/include/directstudio/studio_types.hpp` | L211 | `h3_image_checkpoint = R"(E:\ai\tela\models\diffusion_models\minimax_h3_image_pruned_int8_convrot.safetensors)"` | 去绝对路径，改由 `tela-catalog.json` 与模型根目录解析 |
| 9 | `native/studio/include/directstudio/studio_types.hpp` | L212 | `h3_image_vae = R"(E:\ai\tela\models\vae\minimax_h3_image_vae_fp16.safetensors)"` | 同上 |
| 10 | `native/studio/include/directstudio/studio_types.hpp` | L213 | `h3_omniref_checkpoint = R"(E:\ai\tela\models\diffusion_models\fasth3_omniref_8step_pruned_int8_convrot.safetensors)"` | 同上 |
| 11 | `native/studio/include/directstudio/studio_types.hpp` | L219 | `latent_upscaler_3d = R"(E:\ai\tela\models\latent_upscale_models\minimax_h3_latent_upscaler_3d_conv_v1_bf16.safetensors)"` | 默认值改为 `""`（按 12 号规划导入本地文件或本机登记） |
| 12 | `native/studio/include/directstudio/studio_types.hpp` | L220 | `relayvsr_x2_checkpoint = R"(D:\ai\ComfyUI_...\relayvsr_x2_lightx2v_int8_convrot.safetensors)"` | 去绝对路径，改由 catalog + 模型目录解析 |
| 13 | `native/studio/include/directstudio/studio_types.hpp` | L221 | `relayvsr_x2_vae = R"(D:\ai\ComfyUI_...\relayvsr_flash_vae_x2_fp32.safetensors)"` | 同上 |
| 14 | `native/studio/include/directstudio/studio_types.hpp` | L222 | `relayvsr_x4_checkpoint = R"(D:\ai\ComfyUI_...\relayvsr_x4_int8_convrot.safetensors)"` | 同上 |
| 15 | `native/studio/include/directstudio/studio_types.hpp` | L223 | `relayvsr_x4_vae = R"(D:\ai\ComfyUI_...\relayvsr_flash_vae_x4_fp32.safetensors)"` | 同上 |
| 16 | `native/studio/include/directstudio/studio_types.hpp` | L224 | `seedvr2_3b_checkpoint = R"(D:\ai\ComfyUI_...\seedvr2_3b_int8_convrot.safetensors)"` | 同上 |
| 17 | `native/studio/include/directstudio/studio_types.hpp` | L225 | `seedvr2_7b_checkpoint = R"(D:\ai\ComfyUI_...\seedvr2_7b_int8_convrot.safetensors)"` | 同上 |
| 18 | `native/studio/include/directstudio/studio_types.hpp` | L226 | `seedvr2_7b_sharp_checkpoint = R"(D:\ai\ComfyUI_...\seedvr2_7b_sharp_int8_convrot.safetensors)"` | 同上 |
| 19 | `native/studio/include/directstudio/studio_types.hpp` | L227 | `seedvr2_vae = R"(D:\ai\ComfyUI_...\seedvr2_ema_vae_fp16.safetensors)"` | 同上 |
| 20 | `native/studio/include/directstudio/studio_types.hpp` | L228 | `fun_controlnet_union = R"(D:\ai\ComfyUI_...\minimax_h3_fun_controlnet_union_pruned_int8_convrot.safetensors)"` | 同上 |
| 21 | `native/studio/include/directstudio/studio_types.hpp` | L229 | `pi_h3_1_5_4step_adapter = R"(E:\ai\tela\models\loras\pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors)"` | 同上 |
| 22 | `native/studio/include/directstudio/studio_types.hpp` | L230 | `pi_h3_1_5_2step_adapter = R"(E:\ai\tela\models\loras\pi_h3_1_5_2step_dwd_adapter_int8_convrot.safetensors)"` | 同上 |
| 23 | `native/studio/include/directstudio/studio_types.hpp` | L231 | `viggle_swap_checkpoint = R"(E:\ai\tela\models\diffusion_models\viggle-remake-swap-nvfp4.safetensors)"` | 同上 |
| 24 | `native/studio/include/directstudio/studio_types.hpp` | L232 | `viggle_edit_checkpoint = R"(E:\ai\tela\models\diffusion_models\viggle-remake-edit-nvfp4.safetensors)"` | 同上 |
| 25 | `native/studio/include/directstudio/studio_types.hpp` | L233 | `viggle_preset_txt = R"(E:\ai\tela\v0.5.23\presets\viggle-remake.txt)"` | 默认值改为 `""`；运行时相对当前 `tela.exe` 上级目录 `../presets/viggle-remake.txt` 动态定位 |
| 26 | `native/studio/src/tela_runtime.cpp` | L523 | `R"(E:\ai\tela\v0.5.23\bin\tela.exe)"` | **删除**；改为先查 `%APPDATA%\DirectCut\engines\tela.json` 当前版本，再查 `DIRECTCUT_TELA_EXE`（兼容 `DIRECTSTUDIO_TELA_EXE`），再查系统 `PATH` |
| 27 | `native/studio/src/tela_runtime.cpp` | L524 | `R"(E:\ai\tela\v0.5.21\bin\tela.exe)"` | **删除** |
| 28 | `native/studio/src/tela_runtime.cpp` | L525 | `R"(E:\ai\tela\bin\tela.exe)"` | **删除** |
| 29 | `native/studio/src/tela_runtime.cpp` | L526 | `R"(C:\tela\bin\tela.exe)"` | **删除**（未找到时返回空串，由调用方触发 `ENGINE_NOT_CONFIGURED`） |
| 30 | `native/studio_mcp/src/studio_mcp_byoa_drama.cpp` | L424 | `resolve_env_or_default("DIRECTSTUDIO_INDEXTTS_DIR", R"(E:\ai\tts\index-tts)")` | 默认回退改为 `""`；优先读 `DIRECTCUT_INDEXTTS_DIR`（兼容 `DIRECTSTUDIO_INDEXTTS_DIR`）与本机引擎配置，未配置时回退原生 ONNX TTS / SAPI5 |
| 31 | `native/studio_mcp/src/studio_mcp_byoa_drama.cpp` | L429 | `resolve_env_or_default("DIRECTSTUDIO_VOXCPM2_DIR", R"(E:\ai\tts\voxcpm2)")` | 默认回退改为 `""`；优先读 `DIRECTCUT_VOXCPM2_DIR`（兼容 `DIRECTSTUDIO_VOXCPM2_DIR`）与本机引擎配置 |
| 32 | `apps/studio/src/main/byoaAgents.ts` | L49 | `windowsPaths: ['E:\\win\\deepseek-harness\\resources\\runtime\\cli\\bin\\dsh.cmd']` | **删除本机私人盘符路径**；改为 `[process.env.DIRECTCUT_DSH_EXE, join(process.env.LOCALAPPDATA \|\| '', 'deepseek-harness', 'resources', 'runtime', 'cli', 'bin', 'dsh.cmd')].filter(Boolean)` + `where.exe dsh` |
| 33 | `apps/studio/src/main/byoaAgents.ts` | L89 | `windowsPaths: [join(process.env.ProgramFiles \|\| 'C:\\Program Files', 'cursor', ...)]` | 消除硬编码盘符回退字面量：改为 `process.env.ProgramFiles ? [join(process.env.ProgramFiles, 'cursor', 'resources', 'app', 'bin', 'cursor.cmd')] : []`（并配合 `where.exe cursor`） |

> **关联序列化改造（`native/studio/src/studio_types.cpp:536-616`）**：当前 `to_json(const TelaConfig&)` 会将全部 25 个路径字段写入 `.dstudio` 工程文件。阶段 1.6 按 12 号规划第七节改造时，须将 `to_json` 改为**只持久化工程级偏好**（`vramBudget`/`preloadCodecs`/`defaultServePort`/`previewMode`/`previewProto`/`previewScale`），打开旧 `.dstudio` 时若 `tela_config_from_json` 读到绝对路径则记录为 `legacyPathsToAdopt` 供界面提示导入本机配置，保存时自动剥离。

### 5.2 测试样例中的路径字面量（共 8 处 — 单独标出，不计入生产清零缺陷）

| # | 文件（`E:\codexproject\DirectStudio\` 下） | 行号 | 字面量内容 | 性质与建议 |
|---:|---|---:|---|---|
| 1 | `native/studio_cli/src/main.cpp` | L905 | `v_custom.lora_path = "E:/ai/tela/models/loras/Motion_Repair_V2.safetensors";` | 自测项 #37（`perf.v0523_serve_per_request_lora_and_no_spectral`）纯内存 payload 拼装夹具，不访问磁盘；建议改为 `"/mock/models/loras/..."` 以便全仓零本机盘符残留 |
| 2 | `native/studio_cli/src/main.cpp` | L910 | `v_dup.lora_path = "E:/ai/tela/models/loras/minimax_h3_fl2v_turbo_4step_v1.0_768p_comfyui_bf16.safetensors";` | 同上 |
| 3 | `native/studio_cli/src/main.cpp` | L921 | `i_custom.lora_path = "E:/ai/tela/models/loras/custom_portrait_style.safetensors";` | 同上 |
| 4 | `native/studio_cli/src/main.cpp` | L926 | `i_dup.lora_path = "E:/ai/tela/models/loras/ID46dev_NB3_000001400.safetensors";` | 同上 |
| 5 | `native/studio_cli/src/main.cpp` | L940 | `array_has(v_opts, "lora=E:/ai/tela/models/loras/Motion_Repair_V2.safetensors:0.55")` | 同上（随 L905 同步） |
| 6 | `native/studio_cli/src/main.cpp` | L946 | `array_has(i_opts, "lora=E:/ai/tela/models/loras/custom_portrait_style.safetensors:0.65")` | 同上（随 L921 同步） |
| 7 | `apps/studio/src/renderer/src/__tests__/studio.test.ts` | L77 | `buildMediaUrl('E:\\中文目录\\test shot.mp4')` | Vitest 单测：验证 Windows 盘符 + 中文路径转自定义协议 URL，保留 |
| 8 | `apps/studio/src/renderer/src/__tests__/studio.test.ts` | L156 | `cliExe: 'C:\\DirectStudio\\directstudio-cli.exe'` | Vitest 单测：验证 Codex TOML 写入转义；阶段 2 合并后同步更新为 `directcut-cli.exe` 夹具 |

### 5.3 `scripts/` 与主进程端口/环境变量迁移附表（供阶段 1.6 与阶段 2.1 对照）

- `scripts/` 目录下 **0 处**本机盘符绝对路径硬编码。
- 需在阶段 2.1 从 `:47921` / `directstudio` 统一迁移至 `:47920` / `directcut` 的核心位置：
  - `native/studio_mcp/include/directstudio/studio_mcp_engine.hpp:23`（`kDefaultPort = 47921`）
  - `scripts/setup-mcp.mjs:12-13`（`DEFAULT_HTTP_ENDPOINT` / `MCP_SERVER_NAME`）
  - `scripts/check-mcp.mjs:15-16, 114, 151`
  - `apps/studio/src/main/index.ts:29-34, 83, 103, 283`
  - `apps/studio/src/main/studioBridge.ts:86`
  - `apps/studio/src/main/mcpHosts.ts:9, 239, 243, 249`
  - `apps/studio/src/main/byoaAgents.ts:222, 275`
  - `apps/studio/src/renderer/src/App.tsx:83`

---

## 六、CMake、`third_party/`、`package.json` 差异与阶段 1.1–1.3 合并施工清单

### 6.1 构建系统与依赖差异核对表

| 对比维度 | DirectCut 现状（`e:\codexproject\自动剪辑`） | DirectStudio 现状（`E:\codexproject\DirectStudio`） | 合并差异与风险评估 |
|---|---|---|---|
| 根 `native/CMakeLists.txt` | 114 行；`project(DirectCutNative VERSION 2.0.0)`；**已内置** `DIRECTSTUDIO_BUILD_CLI` & `DIRECTSTUDIO_BUILD_ADDON`（L18–19, L103–114） | 39 行；`project(DirectStudioNative VERSION 1.0.0)`；仅含 `nlohmann_json` + `core` + `studio*` | **高兼容**，但注意一个小坑：DC 根 CMake 当前无条件执行 `add_subdirectory(gpu/audio/media/ai/mcp)` 并检查 `miniaudio`/`wgpu-native`/`ffmpeg`，而同仓 `third_party/` 已齐备，不影响本地构建；若希望单独构建 `directstudio-cli` 时零额外依赖检查，可在阶段 1.3 为 `gpu/audio/media/ai/mcp` 加 `if(DIRECTCUT_BUILD_CLI OR DIRECTCUT_BUILD_ADDON)` 保护条件 |
| 目标产出物命名 | `directcut-cli.exe` + **`directcut_core.node`**（`native/addon/CMakeLists.txt:23`） | `directstudio-cli.exe` + **`directstudio_core.node`**（`native/studio_addon/CMakeLists.txt:23`） | **无文件名冲突**！（纠偏备忘：11 号规划 1.3 表中笔误写为 `directcut.node`，实际 `OUTPUT_NAME` 为 `directcut_core`，打包脚本 `electron-builder.yml` 与 `nativeBridge.ts` 均按 `directcut_core.node` 查找，须保持不变） |
| `native/studio*/CMakeLists.txt` | 仓内残留旧版 `native/studio*`（`studio` 仅 11 文件，`studio_mcp` 仅 6 文件） | 最新版：`studio` 21 文件（新增 `studio_audit.cpp`、`studio_templates.cpp`、`studio_features.cpp`、`studio_extensions.cpp`、`kitty_preview.cpp`），`studio_mcp` 8 文件（新增 `studio_mcp_byoa_drama.cpp`、`studio_mcp_features.cpp`） | 阶段 1.1 整目录替换 `native/studio*` 后，`studio/CMakeLists.txt`（+5 源文件）与 `studio_mcp/CMakeLists.txt`（+2 源文件）自动更新；`studio_cli` 与 `studio_addon` 的 `CMakeLists.txt` 两边已 100% 一致 |
| `apps/studio` 规模 | 仓内残留早期副本（`src` 仅 15 文件、5 个组件、`App.tsx` 451 行） | 最新 Round-3 完整版（`src` 51 文件、25 个组件、`App.tsx` 1,858 行） | 阶段 1.1 整体删除 DC 旧版 `apps/studio` 后完整迁入 DS `apps/studio`（过渡至阶段 3 单应用并入 `apps/desktop` 后再移除） |
| `third_party/` | `ffmpeg`（`n9.1-10-g918444b930-20261205`）、`nlohmann`（v3.12.0）、`miniaudio`、`wgpu-native`、`sherpa-onnx` | `ffmpeg`（**同一版本** `n9.1-10-g918444b930-20261205`）、`nlohmann`（**SHA-256 100% 一致**） | **DirectCut `third_party/` 为严格超集**，无需覆盖，直接保留 DC `third_party/` 与 DC `scripts/fetch-deps.ps1` |
| 根 `package.json` & `pnpm-workspace.yaml` | `pnpm-workspace.yaml` 两边 100% 一致（`apps/*`）；DC 根 `package.json` 已预埋 13 条 `studio:*` 脚本，但缺少 `setup:mcp` / `mcp:check` | 额外有 `setup:mcp`（`scripts/setup-mcp.mjs`）和 `mcp:check`（`scripts/check-mcp.mjs`） | 阶段 1.1 迁入 `scripts/setup-mcp.mjs` 与 `scripts/check-mcp.mjs` 及新版 `scripts/studio-*.mjs`，根 `package.json` 补齐 `studio:setup:mcp` 与 `studio:mcp:check` |
| `apps/*/package.json` | `@directcut/desktop`：React `^19.1.0`、Electron `^35.2.0`、electron-vite `^3.1.0`、TS `^5.8.3`、Vite `^6.3.5` | `@directcut/studio`：React `^19.1.0`、Electron `^35.2.0`、electron-vite `^3.1.0`、TS `^5.8.3`、Vite `^6.3.5` | **所有依赖版本 100% 一致**，零升级与锁文件冲突风险 |
| `skills/` | `skills/directcut-editor` | `skills/directstudio-director`、`skills/directstudio-short-drama` | 阶段 1.1 将 DS 2 个技能目录迁入 DC `skills/`；阶段 5 真机验收后再按规则同步内容 |

### 6.2 阶段 1.1–1.3 合并施工清单（严格顺序执行）

#### 阶段 1.1 · 清理旧副本并迁入 DirectStudio 最新代码
1. 在 DirectCut `merge/directstudio-v2` 分支中，删除仓内残留的旧版目录与脚本：
   - `native/studio/`、`native/studio_mcp/`、`native/studio_cli/`、`native/studio_addon/`（以及旧构建产物目录 `native/build-studio/`、`native/build-studio-addon/`、`native/build_studio*.log`）
   - `apps/studio/`
   - `scripts/studio-mcp-e2e-selftest.mjs`、`scripts/studio-ui-e2e-selftest.mjs`、`scripts/studio-release.mjs`、`scripts/make-studio-icon.mjs`、`scripts/generate-studio-genre-bench.mjs`、`scripts/generate-studio-showcase.mjs`
2. 从 `E:\codexproject\DirectStudio`（tag `pre-merge-2026-12`）完整迁入以下最新版源码（**不拷贝** DS 的 `native/core/`、`third_party/`、`node_modules/`、`build*/`、`dist-studio/`、`outputs/`）：
   - `native/studio/`、`native/studio_mcp/`、`native/studio_cli/`、`native/studio_addon/`
   - `apps/studio/`（排除 `node_modules/` 与 `out/`）
   - `scripts/studio-*.mjs`、`scripts/make-studio-icon.mjs`、`scripts/generate-studio-*.mjs`、`scripts/setup-mcp.mjs`、`scripts/check-mcp.mjs`
   - `skills/directstudio-director/`、`skills/directstudio-short-drama/`
3. 在根 `package.json` 补充 `studio:setup:mcp` 与 `studio:mcp:check` 脚本，并执行一次 `pnpm install` 校验 workspace 链接。

#### 阶段 1.2 · Core 统一链接与兼容核验
1. 确认不迁入 DS 的 `native/core/`，`directstudio_core_lib` 通过 `target_link_libraries(... directcut_core_lib)` 直接链接 DirectCut 最新 `native/core/`（含 `clip_motion.cpp` 与 2,668 行 `room_io.cpp`）。
2. 按本清单第三节结论：预期 **0 处编译报错**；串行编译并运行 `pnpm studio:build:native && pnpm studio:selftest`，验证 45/45 基线全部通过（重点关注 `bridge.directcut_room_roundtrip` 与 `studio_types` JSON 往返测试）。

#### 阶段 1.3 · CMake 统一构建与四产物验证（严禁并行 MSBuild！）
1. 检查 `native/CMakeLists.txt`：
   - 保持 `project(DirectCutNative VERSION 2.0.0 LANGUAGES C CXX)`；
   - 可选优化：把 `gpu`/`audio`/`media`/`ai`/`mcp` 子目录及 `miniaudio`/`wgpu-native`/`ffmpeg` 强校验包进 `if(DIRECTCUT_BUILD_CLI OR DIRECTCUT_BUILD_ADDON)`，使纯 `studio:build:native` / `studio:build:addon` 构建树更轻、更快，同时全开选项时一棵树可完整产出全部 4 个产物：
     1. `directcut-cli.exe`
     2. `directcut_core.node`
     3. `directstudio-cli.exe`
     4. `directstudio_core.node`
2. 串行执行双仓全套编译与门禁（每次仅运行一个 MSBuild，`-j 4`，严禁强杀用户已打开桌面窗口）：
   - DirectCut：`pnpm build:native && pnpm build:addon && pnpm selftest && pnpm test:unit && pnpm typecheck && pnpm build && pnpm test:mcp && pnpm test:ui`
   - DirectStudio：`pnpm studio:build:native && pnpm studio:build:addon && pnpm studio:selftest && pnpm studio:test:unit && pnpm studio:typecheck && pnpm studio:build && pnpm studio:test:mcp && pnpm studio:test:ui`
3. 门禁全绿后进入阶段 1.4（按本清单第四节在 `types.hpp`/`room_io.cpp`/`project.ts`/`directcut_bridge.cpp` 落盘可选字段）与阶段 1.6（按本清单第五节将 33 处生产源码本机路径清零）。
