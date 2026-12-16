> **Languages**: **English** · [简体中文](../../INDEX.md) · [日本語](../ja/INDEX.md) · [한국어](../ko/INDEX.md)

# DirectCut Documentation Index (`v1.2.0` · 83/83 Full-Software MCP, AI Portrait Matting & Text-Behind, Dual-Review Visual QA, 12 Pro Text Animations & 4-Phase Engineering Optimization)

> **Brand & Compatibility Notice**: This repository has completed full rebranding and release as **`DirectCut`** (native binaries `directcut-cli` / `directcut_core.node`, desktop package `@directcut/desktop`, Windows launcher `start-directcut.bat`), maintaining **100% lossless bidirectional compatibility with `.room` project files alongside native `.dcut` projects**. Repository URL: `https://github.com/superfang-119/DirectCut`.

---

## 1. Quick Access: Core Multilingual Documentation (`v1.2.0`)

### AI Agent & Developer Guides
- **External AI Agent Quickstart (Machine-Readable)**: [AI_AGENT_GUIDE.md](../../AI_AGENT_GUIDE.md) ([简体中文](../zh-CN/AI_AGENT_GUIDE.md) · [日本語](../ja/AI_AGENT_GUIDE.md) · [한국어](../ko/AI_AGENT_GUIDE.md))
- **01 · Windows Development & Build Guide**: [guides/01-windows-dev-build-guide.md](guides/01-windows-dev-build-guide.md)
- **02 · AI Agent MCP & 5 Community Case Libraries**: [guides/02-ai-agent-mcp-cases-guide.md](guides/02-ai-agent-mcp-cases-guide.md)
- **03 · Cross-Platform Code Signing, Release & 3-OS CI Operations**: [guides/03-cross-platform-release-ci-guide.md](guides/03-cross-platform-release-ci-guide.md)
- **04 · External AI Agent 83-Tool MCP Integration & Field-Tested Gotchas**: [guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)
- **05 · Green-Screen-Free AI Portrait Matting & One-Click Text-Behind-Person Guide**: [guides/05-portrait-matte-text-behind-guide.md](guides/05-portrait-matte-text-behind-guide.md)
- **06 · Dual-Review Visual QA Loop Practical Guide**: [guides/06-dual-review-visual-qa-guide.md](guides/06-dual-review-visual-qa-guide.md)

### Architecture, Benchmarks & Verification Reports
- **01 · Four-Phase Deep Engineering Optimization Summary**: [reports/01-four-phase-engineering-summary.md](reports/01-four-phase-engineering-summary.md)
- **02 · 12 Pro Text Animations Engine & MCP Architecture**: [reports/02-12-pro-text-animations-architecture.md](reports/02-12-pro-text-animations-architecture.md)
- **03 · Formal System Invariants & Property-Based Testing Report**: [reports/03-formal-invariants-and-property-tests.md](reports/03-formal-invariants-and-property-tests.md)
- **04 · Hot-Path Extreme Acceleration Benchmark Report**: [reports/04-hotpath-performance-benchmarks.md](reports/04-hotpath-performance-benchmarks.md)
- **05 · 12 Pro Text Animations Dual-Track & 1080p60 Verification Report**: [reports/05-12-pro-text-animations-verification.md](reports/05-12-pro-text-animations-verification.md)
- **06 · AI Portrait Matting & Text-Behind Real-World Benchmark Report**: [reports/06-portrait-matte-benchmark-report.md](reports/06-portrait-matte-benchmark-report.md)
- **07 · Dual-Review Visual QA Loop Verification Report**: [reports/07-dual-review-qa-verification-report.md](reports/07-dual-review-qa-verification-report.md)

### Samples, Governance & Licensing (Root Repository)
- **Built-in Demo Media & 5 Community Case Libraries**: [samples/INDEX.md](samples/INDEX.md)
- **Project Overview (`README`)**: [README.md](../../../README.md)
- **Contributing Guide**: [CONTRIBUTING.md](../../../CONTRIBUTING.md)
- **Commercial & Dual Licensing**: [COMMERCIAL_LICENSE.md](../../../COMMERCIAL_LICENSE.md) · [LICENSE (GPL-3.0-or-later)](../../../LICENSE)
- **Contributor License Agreement (CLA)**: [CLA.md](../../../CLA.md)
- **Trademark Policy**: [TRADEMARKS.md](../../../TRADEMARKS.md)
- **Third-Party Notices & Model Licenses**: [THIRD_PARTY_NOTICES.md](../../../THIRD_PARTY_NOTICES.md)

---

## 2. Six Engineering Documentation Categories (`v1.2.0` Latest Quality Gates)

> **Verified `v1.2.0` Dual-Track Quality Gates**: `selftest` **276/276** · `test:unit` **60/60** · `test:mcp:full` **88/88 (`called=83/83 missing=none`)** · `test:ui` **14/14**

> **Archive Language Note**: Early internal source-audit logs and Phase 0–v2.0 historical engineering archives under [`../../需求/`](../../需求/INDEX.md), [`../../计划/`](../../计划/INDEX.md), [`../../模块设计/`](../../模块设计/INDEX.md), [`../../测试/`](../../测试/INDEX.md), and [`../../总结/`](../../总结/INDEX.md) are preserved verbatim in their original Simplified Chinese editions.

| Category | Scope | Category Index | Current Status |
|---|---|---|---|
| **Requirements (`需求`)** | Product specs, `.room`/`.dcut` compatibility contracts, full-software MCP tool contracts & 103 IPC mappings, shortcut/CJK IME specs, 6-round 93-file source audits, and clean-room roadmap | [docs/需求/INDEX.md](../../需求/INDEX.md) | **11 archived documents** (incl. 6-round source audits `04`–`09`, `10` MCP 103-IPC verification, `11` clean-room roadmap; expanded to **`83/83` MCP tools**) |
| **Plans (`计划`)** | Windows-first master roadmap, phase milestones, and atomic task breakdowns | [docs/计划/INDEX.md](../../计划/INDEX.md) | **8 planning archives** (**Phase 0–5 (`v1.0.0`), `v1.1.0`, and `v1.2.0` roadmaps completed and archived**) |
| **Module Design (`模块设计`)** | System architecture, Electron zero-copy bridge, C++20 NLE state machine, `wgpu-native` WGSL, `miniaudio` DSP, MCP server, FFmpeg 9.1 pipeline & 12 pro text animations | [docs/模块设计/INDEX.md](../../模块设计/INDEX.md) | **9 core architecture & design documents archived** (incl. `08` 12 pro text animations & `FFmpeg` native cinematic pipeline) |
| **Testing (`测试`)** | Headless `--selftest`, frontend unit tests, color-card & 10-bit HLG/PQ roundtrips, 4K60+ benchmarks, 83/83 dual-mode MCP E2E, formal proofs, portrait matting, dual-review QA & CDP UI audits | [docs/测试/INDEX.md](../../测试/INDEX.md) | **All `v1.2.0` gates green**: `selftest 276/276` · `test:unit 60/60` · `test:mcp:full 88/88 (83/83)` · `test:ui 14/14` (**25 DirectCut test reports**, incl. `26` portrait matting & `27` dual-review QA) |
| **Summaries (`总结`)** | Milestone retrospectives, extreme performance optimization, gap closure, 4-phase engineering report, `v1.0.0–v1.2.0` releases & 12 text animations delivery | [docs/总结/INDEX.md](../../总结/INDEX.md) | **21 archived summary reports** (Phase 0–5 through Four-Phase Optimization & 12 Pro Text Animations) |
| **Training (`培训`)** | Windows build guide, 5 community case libraries, 3-OS release/CI ops, 83-tool MCP agent pitfalls, portrait matting & text-behind, dual-review visual QA | [docs/培训/INDEX.md](../../培训/INDEX.md) | **6 practical guides archived** (`01`–`06`, all available in 4 languages under `guides/`) |
