# DirectCut OFL 开源思源 SC 排版引擎与四大题材预设设计

> **版本基线**：`DirectCut v2.7.0` 排版增强 + OFL 字体下载管理（SSOT `145 → 146`：`#146 manage_fonts`）  
> **日期**：2026-12-22  
> **作者**：方知微 (Fang Zhiwei) (@superfang119)  
> **版权合规底线**：**100% 开源可商用（`SIL OFL 1.1`）**，严格锁定 **SC（简体中文）** 字形，零闭源字体依赖、严禁混入 `JP`（日文版）回退导致笔画不统一。

---

## 一、开源可商用字体栈与防 JP 污染守卫

| 逻辑名称 / 别名 | 引擎优先锁定（`SIL OFL 1.1`） | 许可说明 | 严格防呆策略 |
| :--- | :--- | :--- | :--- |
| 思源黑体 SC / `Source Han Sans SC` / `Noto Sans SC` | **`Noto Sans SC`**（可变字体 `100–900`）→ 次选 `Source Han Sans SC` | SIL OFL 1.1（开源可商用） | **严禁回退 `SourceHanSansJP`** |
| 思源宋体 SC / `Source Han Serif SC` / `Noto Serif SC` | **`Noto Serif SC`**（可变字体 `200–900`）→ 次选 `Source Han Serif SC` | SIL OFL 1.1（开源可商用） | **严禁混用日文宋体** |
| 思源柔黑体 / `Resource Han Rounded` / `GenJyuuGothic` | `Resource Han Rounded CN` / `GenJyuuGothic` → 若未装退回 **`Noto Sans SC`** | SIL OFL 1.1（开源可商用） | 同协议无痛回退 |

> 注：华为 `HarmonyOS Sans SC` 属免费商用自定义协议而非 OSI/OFL 标准开源协议，故软件内置 4 套预设及全部既有 19 套通用预设的默认字体已统一迁移至 `SIL OFL 1.1` 的 **`Noto Sans SC` / `Noto Serif SC`**（未安装时才依次兜底系统字体防止方框乱码）。

---

## 二、新增 4 套 OFL 思源题材预设矩阵（预设总数 `19 → 23`）

| 预设 ID | 适用题材 | 主字体与字重（横 16:9 / 竖 9:16） | 建议字号 & 字距（1080p 短边） | 描边 / 投影 / 底框 | 安全区与单行字数底线 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `source_han_modern` | 现代口播 / 现代短剧 | `Noto Sans SC`（横 `500` / 竖 **`700`**） | 横 `48px` / 竖 `54px`，字距 `0px` | `3.0px` 圆角黑描边 + 阴影 `(50%, 6px, 3px)` | 横底 `108px` (`<=22`字) / 竖底 `403px` (`<=15`字) |
| `source_han_guofeng` | 古风 / 历史解说 | `Noto Serif SC`（`600` SemiBold） | 横 `48px` / 竖 `54px`，字距 `+2px` | `1.2px` 深褐 `#2A2018` 微描边 + 弥散阴影 `(65%, 12px, 3px)` | 横底 `119px` (`<=20`字) / 竖底 `403px` (`<=14`字) |
| `source_han_mv` | MV / 音乐视觉 | `Noto Serif SC`（横竖保持 **`500` Medium**） | 横 `38px` (`+10px`) / 竖 `42px` (`+8px`) | **`0px` 描边** + 弥散阴影 `(72%, 14px, 2px)` + `bilingual_scale=0.68`（英文行独立紧凑字距 `<=2px`） | 横底 `151px` (`<=22`字) / 竖底 `403px` (`<=15`字) |
| `source_han_tech` | 科技讲解 / 数码评测 | `Noto Sans SC`（横 `500` / 竖 `700`） | 横 `46px` / 竖 `52px`，字距 `0px` | **`0px` 描边** + `#000000 @ 70%` 圆角底框 (`r=8px`) | 横底 `108px` (`<=22`字) / 竖底 `403px` (`<=15`字) |

---

## 三、引擎级新增能力与 `.room` 稀疏兼容

- **`TextStyle`**（`add_title` / `set_title_style`）：
  - `font_weight`（`100..900`）：直驱 DirectWrite 可变字体轴；主标 `>= 600` 时，`overlay_mv_title_secondary_rgba` 自动将英文副标拉至 **`Light (300)`**（隔级字重差 `400–600`，配合 `0.24` 柔和暗角衬底与 `0.75` 阴影保障白云亮部清晰可读）。
  - `letter_spacing`（`-30..160 px @ 1080p`）：调用 `IDWriteTextLayout1::SetCharacterSpacing` 精确控制静态字距并纳入缓存键 `|LS:`。
- **`CaptionStyle`**（`set_captions`）：
  - 新增稀疏可选字段 `font_name`、`font_weight`、`letter_spacing`、`shadow`、`bilingual_scale`（默认 **`0.68`**，严格落在 `65%–70%` 规范区间，替代旧硬编码 `0.56`）。
  - 选择 `source_han_*` 预设时自动按画幅宽高比（横/竖）填充推荐字号、位置、字重、字距、描边与弥散阴影；用户显式传参优先级最高。
  - 所有新字段均为稀疏可选，旧 `.room` / `.dcut` 工程双向无损零污染。

---

## 四、同家族混搭 3 条黄金法则（默认模板规范）

1. **隔级选字重**：标题 `Bold(700)/Heavy(900)` 配副标 `ExtraLight(200)/Regular(400)`，严禁 `Bold` 配 `SemiBold`。
2. **黑体配宋体定基调**：现代/科技以思源黑体 SC 为主，古风/历史/文艺 MV 以思源宋体 SC 为主、黑体做功能性角标。
3. **统一锁定 SC + OFL 开源可商用**：工程与脚本调用均使用 `Noto Sans SC` / `Noto Serif SC`（`SIL OFL 1.1`），绝不混入 `JP` 日文版字形。

---

## 五、OFL 1.1 开源字体下载管理器（零捆绑 + 断点续传 + `#146 manage_fonts`）

为确保安装包 **0 捆绑字体二进制** 且让创作者与 AI Agent 一键获取 100% 开源可商用中文字体，新增独立字体下载管理模块：

- **强类型目录契约（`apps/desktop/src/shared/fontCatalogTypes.ts`）**：内置 **15 枚**经实测 `HTTP 200 OK` + `Accept-Ranges: bytes` 验证的 `SIL OFL 1.1` 官方字体直链（涵盖 `Noto Sans/Serif SC VF` 可变 2 件套、思源黑/宋静态 8 字重 OTF、霞鹜文楷 R/M、站酷快乐体、站酷小薇体与马善政毛笔楷书）以及 **3 套一键装包**（`core_vf` / `static_8_otf` / `display_pack`）。
- **核心下载与注册引擎（`apps/desktop/src/main/fontManager.ts`）**：完整复用 `TelaDownloadEngine`，提供 HTTP Range 分块断点续传、镜像源切换（`official` / `gh-proxy` / `custom` HTTPS）、TTF/OTF/TTC 二进制魔数校验与真实 SHA-256 计算、Windows 免管理员用户级安装（`%LOCALAPPDATA%\Microsoft\Windows\Fonts\` + `HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts` + `WM_FONTCHANGE` 通知）、本地导入、安全卸载及系统 `SourceHanSansJP` 等日文版冲突预警。
- **桌面端交互（设置 → `字体管理` Tab，`FontSettingsTab.tsx`）**：复用 `.model-card` / `.pill-btn` 与 4 主题变量，提供实时字体样张预览、`SIL OFL 1.1` 徽章、JP 冲突琥珀色提醒条、分类筛选、一键装包、队列控制（全部暂停 / 全部继续 / 清除已完成）及一键「应用字幕」。
- **100% AI 可控（`#146 manage_fonts`，`group: system`，`Edit-Only` 模式可用）**：支持 `list` / `status` / `scan_system` / `download` / `download_pack` / `pause` / `resume` / `cancel` / `clear_finished` / `remove` / `import_local` / `set_mirror` / `open_folder` 共 13 个动作；无头 CLI 提供跨平台系统 OFL 扫描与 JP 冲突预警。
