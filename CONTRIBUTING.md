> **Languages**: **English** · [简体中文](CONTRIBUTING.zh-CN.md) · [日本語](CONTRIBUTING.ja.md) · [한국어](CONTRIBUTING.ko.md)

# Contributing to DirectCut

Thank you for your interest in contributing to **DirectCut** *(repository: `https://github.com/superfang-119/DirectCut`)*!

## Core Engineering Principles

1. **KISS & Single Source of Truth**: Preview, scrub synthesis, export, and headless `--selftest` must share the exact same C++20 core model (`namespace directcut`, `include/directcut/`), WGSL shaders, and DSP math.
2. **Zero-Copy Hot Paths & Electron V8 Memory Cage Safety**: Never push raw 4K video pixels or 60Hz meters/playhead updates through JSON IPC. Use the Dual-Slot Staging Ring, lock-free OS `SharedFrameRing`, and WebGL2 Dual-PBO pipeline (strictly avoiding unsafe V8 External Buffers).
3. **100% `.room` Bidirectional Compatibility + `.dcut` Support**: Every schema or timeline enhancement must remain losslessly compatible with standard `.room` projects as well as native `.dcut` files.
4. **Dual Licensing & Dependency Compliance (`GPL-3.0-or-later OR Commercial`)**: Every dependency bundled by DirectCut must be compatible with our **`GPL-3.0-or-later OR Commercial`** dual license (MIT / BSD / Apache-2.0 / SIL OFL, or dynamically linked GNU LGPL v3.0 such as FFmpeg 9.1). Do **not** introduce incompatible code or `CC-BY-NC` model weights into installers without explicit prior authorization. Submitting a PR requires agreeing to [CLA.md](CLA.md).
5. **100% Full-Software MCP & Self-Testing Gate**: Every user-visible capability must be exposed cleanly through our `83/83` MCP control plane, with regression assertions in `directcut-cli --selftest` and `scripts/mcp-e2e-selftest.mjs`.

## Workflow

1. Fork the repository and create a feature branch (`feat/...` or `fix/...`).
2. Keep documentation indexes under `docs/` updated whenever you complete or add milestones.
3. Run verification before committing:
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
4. Submit a Pull Request with a clear summary of changes and test evidence.
