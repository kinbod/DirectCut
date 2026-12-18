# DirectCut v2.0.0 Tela 引擎与模型管理方案

> **文档状态**：**已完成 · 阶段 0–5 全绿收口**（官方/镜像随时切换、默认推荐 `v0.5.24` 实装与三路 GPU 兼容冒烟通过、Latent Upscaler 支持本地导入、安装包 `forbidden=0` 零捆绑，且已同步至全局规则与跨智能体技能），实测详情见 [测试 40](../测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)
> **上位文档**：[11-DirectCut-v2.0.0-合并详细实施规划.md](11-DirectCut-v2.0.0-合并详细实施规划.md)（决策 D8）
> **调研依据**：2026-12-18 实测 GitHub `sfumato-ai/tela` 发布页、Hugging Face 各模型仓库文件清单、本机 `E:\ai\tela\models` 现有权重、DirectCut `apps/desktop/src/main/modelManager.ts`
> **作者**：方知微 (Fang Zhiwei) (@superfang119) · `GPL-3.0-or-later OR Commercial`

---

## 一、目标与原则

1. **DirectCut 负责下载、安装、升级和管理 Tela 及其模型**，用户不必手动找文件、摆目录。
2. **安装包仍不内置** Tela 与模型：Tela 为 `BUSL-1.1` 许可、模型体积为数十到数百 GB，均由 DirectCut 在用户确认后从**官方来源直接下载到用户电脑**。
3. **兼容已有环境**：已经装好的 Tela 与模型目录（如本机 `E:\ai\tela`、ComfyUI 模型目录）可直接“接管”，不重复下载。
4. **没有 Tela 也能用**：剪辑与交付功能完全可用；仅剪辑模式不检测、不加载 Tela。
5. **源码中不再出现本机绝对路径**（当前约 30 行，见第九节）。

---

## 二、下载来源（实测确认）

### 2.1 Tela 程序

来源：GitHub `sfumato-ai/tela` Releases。最新三个版本的 Windows 资产：

| 版本 | 发布时间（UTC） | Windows 包 | 校验 |
|---|---|---|---|
| **v0.5.24** | 2026-12-17 | `tela-windows-x86_64.zip`（607 MB，与 cu128 相同）· `tela-windows-x86_64-cu128.zip`（607 MB）· `tela-windows-x86_64-cu134.zip`（482 MB）；可选 `tela_w4a4-windows-x86_64[-cu128/-cu134].dll` | `SHA256SUMS.txt` |
| v0.5.23（本机当前） | 2026-12-16 | 同上（605 / 605 / 480 MB） | 同上 |
| v0.5.22 | 2026-12-16 | 同上 | 同上 |

> 注意：Tela 已发布 **v0.5.24**，比本机当前的 v0.5.23 更新。

### 2.2 模型仓库（Hugging Face）

| 能力 | 仓库 | 主要文件（大小） |
|---|---|---|
| H3 视频底模 FL2VA / Ref2VA | `Comfy-Org/MiniMax-H3` | `minimax_h3_fl2va_pruned_int8_convrot`（20.97 GB）、`minimax_h3_ref2va_pruned_int8_convrot`（20.97 GB）；另有 bf16 / fp8 / w6a8 变体 |
| H3 公共组件 | `Comfy-Org/MiniMax-H3` | 文本编码器 `qwen3vl_32b_minimax_h3_nvfp4_awq`（15.69 GB）或 `_int8_convrot`（27.14 GB）；`minimax_h3_video_vae_fp16`（5.21 GB）、`_int8_convrot`（2.81 GB）；`minimax_h3_audio_vae_fp32`（0.61 GB） |
| 加速 LoRA | `Comfy-Org/MiniMax-H3` | `fl2v_turbo_4step` / `8step`、`ref2v_turbo_4step`、`pika_h3_flex_fl2va` / `ref2va`（各 1.96 GB） |
| 动作控制 | `Comfy-Org/MiniMax-H3` | `fun_controlnet_union_pruned_int8_convrot`（2.30 GB）、`_2.0_pruned_int8_convrot`（4.53 GB） |
| Blackwell NVFP4 底模 | `sfumato-ai/MiniMax-H3-NVFP4` | `minimax-h3-fl2va-nvfp4` / `ref2va` / `image`（各 12.83 GB） |
| INT4 底模（非 Blackwell 低显存） | `sfumato-ai/MiniMax-H3-INT4` | fl2va / ref2va / image（各约 11.8 GB）、INT4 文本编码器（14.73 GB） |
| FastH3 OmniRef 8 步 | `FastVideo/FastH3-Omni-Comfy` | `fasth3_omniref_8step_pruned_int8_convrot`（22.21 GB） |
| pi-H3 1.5 | `Lakonik/pi-H3` | `pi_h3_1_5_4step_dwd_adapter_int8_convrot`、`pi_h3_1_5_2step_dwd_adapter_int8_convrot`（各 2.19 GB） |
| Viggle-Remake | `sfumato-ai/Viggle-Remake-NVFP4`（仅 Blackwell）/ `sfumato-ai/Viggle-Remake-INT4` | swap / edit（NVFP4 各 12.83 GB；INT4 各约 11.8 GB） |
| H3 Image 生图 | `Comfy-Org/MiniMax-H3-Image` | `minimax_h3_image_pruned_int8_convrot`（20.98 GB）或 `_nvfp4`（12.54 GB）、`minimax_h3_image_vae_fp16`（1.17 GB） |
| Ideogram 4.6 生图 | `ideogram-ai/Ideogram-4.6-dev-Comfy` | `ideogram_4.6_int8_convrot`（9.59 GB）、`qwen3vl_8b_int8_convrot`（9.35 GB）、`flux2-vae`（0.34 GB）、可选 magic prompt LoRA（0.84 GB） |
| RelayVSR 超分 | `Comfy-Org/RelayVSR` | `relayvsr_x2_lightx2v_int8_convrot`、`relayvsr_x4_int8_convrot`（各 5.16 GB）+ 各自 VAE（0.13 GB） |
| SeedVR2 超分 | `Comfy-Org/SeedVR2` | `seedvr2_3b_int8_convrot`（3.46 GB）、`seedvr2_7b_int8_convrot`（8.33 GB）、`seedvr2_7b_sharp_int8_convrot`（8.33 GB）、`seedvr2_ema_vae_fp16`（0.50 GB）；另有 nvfp4 / fp8 / fp16 变体 |
| 实时预览解码器 | `sfumato-ai/TAEH3` | `taeh3_decoder_int8`（约 10 MB） |
| H3 Latent Upscaler | **来源待核实**：HF 上有多个社区仓库同名发布，尚未确认官方来源 | `minimax_h3_latent_upscaler_3d_conv_v1_bf16`（本机 0.64 GB）——v2.0.0 先支持“导入本地文件 / 自定义下载地址” |
| 社区与自训 LoRA | — | 如 `ID46dev_NB3` 皮肤 LoRA、`H3_Combat_V2`、武术系列等：支持导入本地文件或填写 HF 地址 |

> 表中大小为 Hugging Face 标注值（十进制 GB），与本机按二进制显示的数值略有差异。

---

## 三、模型包与推荐配置

模型以“**模型包**”为单位展示和下载，共享文件（如 32B 文本编码器、视频 VAE 在多个仓库中重复出现）按文件名 + SHA256 去重，只下载一次。

### 3.1 推荐配置（约值，按 int8 变体计算）

| 配置 | 包含 | 约需空间 |
|---|---|---|
| **最小可用** | H3 公共组件（NVFP4 文本编码器、视频/音频 VAE、预览解码器）+ FL2VA 底模 + turbo 4 步 LoRA | 约 47 GB |
| **标准**（推荐） | 最小可用 + Ref2VA + FastH3 OmniRef + pi-H3 1.5（4 步/2 步）+ Ideogram 4.6 + RelayVSR ×2 + SeedVR2 7B | 约 128 GB |
| **全量** | 标准 + H3 Image + Viggle-Remake + ControlNet + 其余 LoRA + RelayVSR ×4 + SeedVR2 3B / 7B Sharp + Latent Upscaler | 约 204 GB |

- **按显卡自动推荐变体**：检测到 Blackwell（`sm_120`）时优先 NVFP4 变体（H3 底模 12.83 GB/个、Viggle 仅有 NVFP4 与 INT4），可明显节省空间；非 Blackwell 显卡推荐 int8_convrot，显存不足时推荐 INT4。
- 每个模型包展示：用途、文件清单、总大小、所需最低 Tela 版本、显卡要求、许可。

---

## 四、功能设计

### 4.1 Tela 版本管理
| 功能 | 说明 |
|---|---|
| 版本列表 | 读取 GitHub Releases，显示版本号、发布时间、发布说明 |
| CUDA 版本选择 | 提供 cu128（默认包）与 cu134 两种；根据本机 NVIDIA 驱动给出推荐，无法判断时默认 cu128 |
| 安装 | 下载 zip → 用 `SHA256SUMS.txt` 校验 → 解压到 `%LOCALAPPDATA%\DirectCut\engines\tela\<版本>\` |
| 多版本并存 | 可同时安装多个版本，指定一个为“当前版本”，一键切换与回滚（便于新旧版本对比测试） |
| 可选组件 | `tela_w4a4` DLL（W4A4 量化支持）按需下载 |
| 更新提醒 | 发现新版本时在状态栏 Tela 指示上提示，不自动安装 |
| 接管已有安装 | 指定已有 `tela.exe`（如 `E:\ai\tela\v0.5.23\bin\tela.exe`），登记为一个版本，不复制文件 |
| 最低版本 | `0.5.23`（现有按请求切换 LoRA、`--dwd-adapter`、`--pins` 依赖此版本） |
| 引导默认版本 | **安装最新稳定版**（当前 v0.5.24，已确认）；清单刷新后自动指向新的最新版 |

### 4.2 模型库管理
| 功能 | 说明 |
|---|---|
| 存储位置 | 首次使用时让用户选择模型根目录（提示各盘剩余空间），目录结构沿用 Tela 约定：`diffusion_models/`、`loras/`、`text_encoders/`、`vae/`、`model_patches/`、`latent_upscale_models/` |
| 接管已有目录 | 扫描已有目录（如 `E:\ai\tela\models`、ComfyUI 的 `models`），按文件名与大小识别并登记，不重复下载；SHA256 在后台低优先级校验 |
| 多个模型目录 | 一个可写主目录 + 若干只读附加目录（对应 Tela 的 `TELA_MODELS` 与 `COMFYUI_MODELS`） |
| 状态 | 每个文件显示：已安装 / 下载中 / 未安装 / 校验失败；每个能力显示：可用 / 缺少哪些文件 |
| 删除与释放空间 | 删除前提示哪些功能将不可用；被多个模型包共用的文件只在全部不需要时删除 |
| 自定义模型 | 导入本地 `.safetensors` 或填写 HF 地址，指定类别（底模 / LoRA / VAE 等） |

### 4.3 下载引擎
在 DirectCut 现有 `modelManager.ts`（1537 行，已有模型目录、注册表、SHA256 字段、进度结构、许可链接）基础上扩展，不另起一套：

| 能力 | 说明 |
|---|---|
| 断点续传 | HTTP Range + `.part` 临时文件；程序重启后队列自动恢复 |
| 分块并发 | 单文件分块并行、多文件排队；并发数可设 |
| 完整性校验 | Tela 用 `SHA256SUMS.txt`；HF 文件用仓库元数据中的 LFS SHA256；不符则删除重下 |
| 空间预检 | 下载前检查目标盘剩余空间（含解压与临时文件），不足时阻止并提示 |
| 控制 | 暂停 / 继续 / 取消 / 限速；显示速度、剩余时间 |
| 网络 | 下载源可选：Hugging Face 官方 / 镜像站 / 自定义地址，**均可在设置中随时切换**（已确认），默认 Hugging Face 官方；Tela 程序同样支持 GitHub 官方与镜像地址切换；支持系统代理与手动代理；支持填写 HF Token（为今后需要授权的仓库预留） |
| 任务中心 | 下载任务与渲染、超分、导出一起显示在状态栏任务中心 |

### 4.4 许可与合规
- 首次下载 Tela 时显示其 `BUSL-1.1` 许可摘要与原文链接，用户确认后才下载。
- 每个模型包下载前显示所属仓库的许可（读取 HF 模型卡的 license 字段与链接），按许可分组确认一次。
- DirectCut 只提供下载工具，文件从官方来源直接下载到用户电脑，不经 DirectCut 再分发。

### 4.5 模型目录清单（catalog）
- 随程序附带 `resources/engines/tela-catalog.json`：列出每个模型包的仓库、文件路径、大小、SHA256、许可、对应能力、显卡要求、最低 Tela 版本、目标子目录。
- 支持“联网刷新”：从 HF 与 GitHub 拉取最新文件大小、哈希与 Tela 版本列表；清单本身带版本号。
- 代码里不写死任何下载地址与文件名，全部来自清单。

---

## 五、界面

### 5.1 设置 › AI 引擎（三个页签）
| 页签 | 内容 |
|---|---|
| **Tela 版本** | 已安装版本列表（当前版本标记、安装位置、切换 / 卸载）、可安装版本（发布说明、CUDA 版本选择、安装）、接管已有 `tela.exe`、检测（版本、GPU、显存、执行计划） |
| **模型库** | 推荐配置（最小 / 标准 / 全量，一键加入下载队列）；按能力分组的模型包卡片（大小、状态、变体选择、许可、下载 / 删除）；能力表（可用为绿、缺失为灰并列出缺少的文件） |
| **下载与存储** | 模型根目录与附加目录、各盘空间、接管已有目录、下载源 / 代理 / HF Token / 并发 / 限速、缓存目录、下载队列 |

### 5.2 首次进入 AI 阶段的引导
未安装 Tela 或缺少基础模型时，工作区中央显示四步引导：
1. **Tela**：安装最新版（推荐） / 指定已有 `tela.exe`；
2. **存储位置**：选择模型目录（显示剩余空间） / 接管已有目录；
3. **模型配置**：最小 / 标准 / 全量（显示总大小，按显卡推荐变体）；
4. **确认许可并开始下载**：下载在后台进行，可关闭引导继续使用剪辑功能；完成后通知。

### 5.3 功能入口与缺失提示
- 缺少权重的功能按钮置灰，提示中写明缺少的模型，并提供“下载此模型”链接，点击直达模型库对应卡片。
- 状态栏 Tela 指示：未安装（灰）/ 版本号 + 热机数（绿）/ 有新版本或版本过低（黄）/ 下载中（显示进度）。

---

## 六、MCP

新增系统组工具 `manage_engine`（替代上一版方案中的 `manage_engine_config`）：

| 动作 | 说明 |
|---|---|
| `status` | Tela 当前版本、来源、GPU、能力表、模型目录与空间 |
| `list_tela_versions` / `install_tela` / `activate_tela` | 版本列表、安装、切换 |
| `list_models` / `download_models` / `cancel_download` | 模型包列表、下载、取消 |
| `adopt` | 接管已有 Tela 或模型目录 |
| `set_config` | 修改目录、下载源、代理等 |

**安全约束**：Agent 发起的下载若超过设定阈值（默认 5 GB）或涉及尚未确认的许可，工具返回“待用户确认”，由界面弹出确认后才执行；Agent 不能代替用户接受许可。未安装时依赖 Tela 的工具统一返回 `ENGINE_NOT_CONFIGURED` 与指引。

---

## 七、配置存储（保留上一版设计）

| 层级 | 位置 | 内容 |
|---|---|---|
| 本机 | `%APPDATA%\DirectCut\engines\tela.json` + 模型注册表 | Tela 版本列表与当前版本、模型目录、下载设置、已安装文件登记 |
| 工程 | `.dstudio` 内 `telaConfig` | 仅工程级偏好（显存预算、预览、默认质量档），**不含绝对路径** |

查找顺序：本机配置 → 环境变量（`DIRECTCUT_TELA_EXE`，兼容 `DIRECTSTUDIO_TELA_EXE`；`TELA_MODELS`、`COMFYUI_MODELS`）→ 系统 `PATH`。旧 `.dstudio` 中的绝对路径在打开时提示导入本机配置，保存时去除。

---

## 八、落到实施计划中的位置

| 计划阶段 | 任务 |
|---|---|
| 阶段 1（代码迁入） | **1.6** 删除源码本机路径；`TelaConfig` 拆分本机/工程配置；查找顺序；旧工程迁移 |
| 阶段 1 | **1.7** 下载引擎扩展（断点续传、分块并发、SHA256、空间预检、网络设置）与 `tela-catalog.json` |
| 阶段 2（MCP 统一） | **2.6** `manage_engine` 工具与确认机制、`ENGINE_NOT_CONFIGURED` |
| U1（统一壳层） | 设置 › AI 引擎三个页签、状态栏 Tela 指示、首次引导 |
| U3（数据打通） | 能力表驱动功能可用性与“下载此模型”直达 |
| U5（收尾） | 无 Tela 环境全量 E2E；仅剪辑模式不加载 Tela |
| 阶段 4（发版） | 安装包不含 Tela 与模型；`THIRD_PARTY_NOTICES` 与中英 README“启用 AI 制片”章节 |

---

## 九、验收

1. 源码中本机绝对路径扫描结果为 0（测试样例除外）。当前位置：`studio_types.hpp` 25 行、`tela_runtime.cpp` 3 行、`studio_mcp_byoa_drama.cpp` 2 行。
2. **真实安装 Tela**：在本机从 GitHub 下载 v0.5.24 Windows 包，`SHA256SUMS.txt` 校验通过，安装并设为当前版本；可切回 v0.5.23（接管的已有安装）。
3. **接管已有模型**：接管 `E:\ai\tela\models` 与 ComfyUI 模型目录后，本机现有能力全部识别为可用，不触发任何下载。
4. **真实下载**：下载 `sfumato-ai/TAEH3` 预览解码器（约 10 MB）并校验通过；大文件断点续传用本地测试服务器模拟中断验证。
5. 校验失败、空间不足、断网、取消、重启后恢复队列等异常路径均有正确提示。
6. 未安装 Tela 的环境：程序正常启动，剪辑与导出 E2E 全部通过；AI 阶段显示引导；MCP 返回 `ENGINE_NOT_CONFIGURED`。
7. Agent 通过 MCP 发起超过阈值的下载时，界面弹出确认，未确认不执行。
8. 本机真实环境（RTX PRO 6000 + 通过管理器登记的 Tela）下，原 45 项 selftest 与 51 项 MCP E2E 全部通过。
9. **v0.5.24 兼容性实测**：因引导默认安装 v0.5.24（本机此前只实测过 v0.5.23），需在 v0.5.24 下重跑第 8 条，并对 pi-H3 1.5（`--dwd-adapter`）、Viggle-Remake（`--pins`）、`serve` 按请求切换 LoRA 各跑一条真机短帧冒烟；如有不兼容，引导默认版本暂回退 v0.5.23 并记录原因。

---

## 十、待确认

1. ~~默认下载源~~ **已确认**：官方与镜像均可在设置中切换（默认官方）。
2. ~~Tela 默认安装版本~~ **已确认**：引导默认安装最新版 v0.5.24（附第九节第 9 条兼容性验收）。
3. **Latent Upscaler**：官方来源尚未确认，v2.0.0 先只支持导入本地文件，可以吗？
