> **语言 / Languages**: [English](CONTRIBUTING.md) · **简体中文** · [日本語](CONTRIBUTING.ja.md) · [한국어](CONTRIBUTING.ko.md)

# 为 DirectCut 贡献代码

感谢您对为 **DirectCut** *(仓库地址：`https://github.com/superfang-119/DirectCut`)* 做出贡献的关注与支持！

## 核心工程原则

1. **KISS 与单一事实来源（Single Source of Truth）**：预览、拖拽合成、导出与无头自测 `--selftest` 必须共享完全一致的 C++20 核心模型（`namespace directcut`、`include/directcut/`）、WGSL 着色器以及 DSP 数学计算。
2. **零拷贝热路径与 Electron V8 内存笼（Memory Cage）安全**：切勿通过 JSON IPC 传输原始 4K 视频像素或 60Hz 电平表/播放头更新。请使用双槽暂存环（Dual-Slot Staging Ring）、无锁操作系统 `SharedFrameRing` 以及 WebGL2 Dual-PBO 管线（严格避免不安全的 V8 External Buffers）。
3. **100% `.room` 双向兼容 + `.dcut` 支持**：任何架构或时间轴增强都必须保持对标准 `.room` 工程文件以及原生 `.dcut` 文件的无损兼容。
4. **双许可与依赖合规（`GPL-3.0-or-later OR Commercial`）**：DirectCut 打包捆绑的每一项依赖都必须兼容本仓库的 **`GPL-3.0-or-later OR Commercial`** 双重许可（允许 MIT / BSD / Apache-2.0 / SIL OFL，以及动态链接的 GNU LGPL v3.0，例如 FFmpeg 9.1）。严禁在未经明确事先授权的情况下，将不兼容代码或 `CC-BY-NC` 模型权重引入安装包。提交 PR 需同意 [CLA.md](CLA.md)。
5. **100% 全软件 MCP 覆盖与自测门禁**：每一项用户可见能力都必须清晰暴露至我们的 `83/83` MCP 控制平面，并在 `directcut-cli --selftest` 与 `scripts/mcp-e2e-selftest.mjs` 中配备回归断言。

## 工作流程

1. Fork 本仓库并创建功能分支（`feat/...` 或 `fix/...`）。
2. 每当完成或新增里程碑时，同步保持 `docs/` 下的文档索引为最新状态。
3. 提交前运行全套验证：
   ```powershell
   pnpm build:native
   pnpm build:addon
   pnpm selftest
   pnpm --filter @directcut/desktop test:unit
   pnpm --filter @directcut/desktop typecheck
   pnpm --filter @directcut/desktop build
   pnpm test:mcp
   pnpm test:ui
   ```
4. 提交 Pull Request，并附上清晰的变更摘要与测试证据。
