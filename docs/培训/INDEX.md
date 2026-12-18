# 培训与使用指南索引（`v2.0.0` 合并中）

## 已完成
- [01-Windows开发与构建指南.md](01-Windows开发与构建指南.md) — `v1.2.0` Windows 10/11 本地拉取依赖、串行编译 C++20/WGSL 与 Node-API 插件、运行双轨自测/压测与 `electron-builder` NSIS/Portable 发行打包指南
- [02-AI-Agent-MCP接入与自动剪辑实战.md](02-AI-Agent-MCP接入与自动剪辑实战.md) — **Editroom 社区 5 大真实工作流调研 + 软件内置 5 大案例库 & MCP `#65 case_library` 一键复现实战手册**（`pnpm demo:cases` / 桌面端 Cases 弹窗）
- [03-跨平台签名发版与三端CI运维手册.md](03-跨平台签名发版与三端CI运维手册.md) — **`v1.7.0` 跨平台签名发版与三端 CI 运维手册**：Windows Authenticode 与 Apple Developer ID/公证 GitHub Secrets 注入清单、`pnpm release:dry-run` 本地预检、`ci-cross-platform.yml` 三端真机矩阵核验与带 Tag 正式签名发版全流程
- [04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md](04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md) — **`v1.0.0+` 外部 AI 智能体（Claude Code / Codex / Cursor / Antigravity）83 工具 MCP 接入、6 步防盲剪 SOP、7 大实测排雷（32³ `.cube` LUT `look` 参数、`add_title` 一步定位、`set_fx_stack` 阈值、`libass` 换算、`set_pixel_slot`、零漂移导出）与三体裁即拷配方**（英文机器速查版见 [docs/AI_AGENT_GUIDE.md](../AI_AGENT_GUIDE.md)）
- [05-DirectCut-无绿幕AI人像抠像与一键字在人后实战案例.md](05-DirectCut-无绿幕AI人像抠像与一键字在人后实战案例.md) — **无绿幕 AI 人像抠像（`MODNet ONNX, Apache-2.0` + 离线引导滤波回退）与一键「字在人后（`text_behind`）」四层三明治合成实战指南**：25MB 按需下载合规说明、桌面端 4 步实操、三幕 1080p60 MCP 自动化完整剧本、`threshold`/`feather`/`erode` 调参秘籍与避坑清单（含 [portrait-matte-showcase.jpg](../assets/portrait-matte-showcase.jpg) 四联对比图）
- [06-DirectCut-双工视觉二审闭环实战指南.md](06-DirectCut-双工视觉二审闭环实战指南.md) — **`v1.1.0+` 双工视觉二审闭环实战指南**：`#76 view_contact_sheet` 36/108 帧高密分页图板与 `source="file"` 直扫、`#75 verify_export_qa` 三大视觉节律/光学检测（`>4.2s` 呆板静机位 / 高光过曝 / 底区字幕 Y 跳变）及 `repair_patches` + `?draft=` 沙箱五步闭环 SOP

## 未完成
- [ ] `07-全部快捷键速查卡.md`（当前完整规格见 [docs/需求/03-快捷键与中文IME交互规格.md](../需求/03-快捷键与中文IME交互规格.md)，应用内按 `?` 可随时查看；`v2.0.0` 合并后的 `Ctrl+1–6` 分阶段作用域快捷键规划见 [docs/计划/11-DirectCut-v2.0.0-合并详细实施规划.md](../计划/11-DirectCut-v2.0.0-合并详细实施规划.md)）
- [ ] `DirectCut v2.0.0` 一体化 AI 制片（Tela 外挂安装与模型包管理）+ 精剪统一 MCP 接入教程将于阶段 4 发版前补充。
