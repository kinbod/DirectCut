> **Languages**: **English** · [简体中文](../../INDEX.md) · [日本語](../ja/INDEX.md) · [한국어](../ko/INDEX.md)

# DirectCut Documentation Index (`v2.0.0` · Unified 6-Stage AI Production + 4K60 NLE Single App · 135/135 SSOT MCP · External Tela Manager)

> **Brand & Compatibility Notice**: **`DirectCut v2.0.0`** unifies AI pre-production (**DirectStudio**) and 4K60 non-linear editing into one desktop application (`@directcut/desktop`, single native addon `directcut_core.node`, unified `:47920` MCP with 135 tools / 5 groups / 9 resources / 14 v2.x aliases), with optional external **Tela `v0.5.24+`** engine and model management (**zero bundled Tela binary or model weights**). Maintains **100% lossless bidirectional compatibility across `.room`, `.dcut`, and `.dstudio` projects**. Author: **方知微 (Fang Zhiwei) (@superfang119)** · Repository: `https://github.com/superfang-119/DirectCut`.

---

## 1. Quick Access: Core Multilingual Documentation (`v2.0.0`)

### AI Agent & Developer Guides
- **External AI Agent Quickstart (Machine-Readable)**: [AI_AGENT_GUIDE.md](../../AI_AGENT_GUIDE.md) ([简体中文](../zh-CN/AI_AGENT_GUIDE.md) · [日本語](../ja/AI_AGENT_GUIDE.md) · [한국어](../ko/AI_AGENT_GUIDE.md))
- **01 · Windows Development & Build Guide**: [guides/01-windows-dev-build-guide.md](guides/01-windows-dev-build-guide.md)
- **02 · AI Agent MCP & 5 Community Case Libraries**: [guides/02-ai-agent-mcp-cases-guide.md](guides/02-ai-agent-mcp-cases-guide.md)
- **03 · Cross-Platform Code Signing, Release & 3-OS CI Operations**: [guides/03-cross-platform-release-ci-guide.md](guides/03-cross-platform-release-ci-guide.md)
- **04 · External AI Agent MCP Integration & Field-Tested Gotchas**: [guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)
- **05 · Green-Screen-Free AI Portrait Matting & One-Click Text-Behind-Person Guide**: [guides/05-portrait-matte-text-behind-guide.md](guides/05-portrait-matte-text-behind-guide.md)
- **06 · Dual-Review Visual QA Loop Practical Guide**: [guides/06-dual-review-visual-qa-guide.md](guides/06-dual-review-visual-qa-guide.md)

### Architecture, Benchmarks & Verification Reports
- **v2.0.0 Single-App Merge Full-Stack Verification & Cold-Start Report (ZH)**: [40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md](../../测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)
- **v2.0.0 DirectStudio Single-App Merge Engineering Summary (ZH)**: [25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md](../../总结/25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md)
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
- **Third-Party Notices, Tela & Model Licenses**: [THIRD_PARTY_NOTICES.md](../../../THIRD_PARTY_NOTICES.md)

---

## 2. Six Engineering Documentation Categories (`v2.0.0` Verified Gates)

> **Verified `v2.0.0` Full-Stack Quality Gates**: `codegen` **135/135** · `i18n` **0/0** · `testid` **0 conflicts** · `selftest` **329/329 + 49/49** · `test:unit` **99/99** · `mcp:check` **135/5/9/14** · `test:mcp:full` **111/111 (`called=135/135 missing=none`)** · `test:ui` **35/35 (`0 errors`)** · `release:dry-run` **`v2.0.0` (`forbidden=0`)**

> **Archive Language Note**: Detailed engineering specs and phase archives under [`../../需求/`](../../需求/INDEX.md), [`../../计划/`](../../计划/INDEX.md), [`../../模块设计/`](../../模块设计/INDEX.md), [`../../测试/`](../../测试/INDEX.md), and [`../../总结/`](../../总结/INDEX.md) are maintained in Simplified Chinese (117 total categorized documents).

| Category | Scope | Category Index | Current Status |
|---|---|---|---|
| **Requirements (`需求`)** | Product specs, `.room`/`.dcut`/`.dstudio` compatibility contracts, MCP contracts, 6-round source audits, DirectStudio & UI specs | [docs/需求/INDEX.md](../../需求/INDEX.md) | **15 documents** (all closed for `v2.0.0`) |
| **Plans (`计划`)** | Phase 0–5, Wave 4–7 pointers, DirectStudio history, and `v2.0.0` single-app merge + Tela external engine plans (`09–12`) | [docs/计划/INDEX.md](../../计划/INDEX.md) | **14 documents** (Stages 0–4 completed; Stage 5 cross-agent skill sync pending) |
| **Module Design (`模块设计`)** | Core engine, WGSL/FFmpeg/Audio, Wave 2–7 DirectML/SSOT, and DirectStudio 6-workbench / Tela routing architectures | [docs/模块设计/INDEX.md](../../模块设计/INDEX.md) | **17 documents** archived |
| **Testing (`测试`)** | Headless selftest, benchmarks, Wave 4–7 DirectML, Stage 0 baselines, DirectStudio E2E, and `40` `v2.0.0` full-stack & cold-start report | [docs/测试/INDEX.md](../../测试/INDEX.md) | **40 test reports** — all `v2.0.0` gates green |
| **Summaries (`总结`)** | Milestone retrospectives from Phase 0 through DirectStudio merge (`25`) | [docs/总结/INDEX.md](../../总结/INDEX.md) | **25 summary reports** archived |
| **Training (`培训`)** | Windows build, community cases, 3-OS release/CI, MCP pitfalls, portrait matting, dual-review visual QA | [docs/培训/INDEX.md](../../培训/INDEX.md) | **6 practical guides** (`01`–`06`, 4 languages under `guides/`) |
