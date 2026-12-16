> **言語 / Languages**: [English](../en/INDEX.md) · [简体中文](../../INDEX.md) · **日本語** · [한국어](../ko/INDEX.md)

# DirectCut ドキュメント総合インデックス（`v1.2.0` · 83/83 フルソフトウェア MCP、AI 人物切り抜き＆文字背面配置、デュアルレビュー視覚検品、12 種プロ文字アニメ ＆ 4 段階深度最適化）

> **ブランドおよび互換性に関する声明**：本プロジェクトはリポジトリ全体のリブランディングを経て **`DirectCut`** として正式リリースされています（ネイティブバイナリ `directcut-cli` / `directcut_core.node`、デスクトップパッケージ `@directcut/desktop`、Windows 起動スクリプト `start-directcut.bat`）。**`.room` プロジェクト形式との双方向・無劣化 100% 互換性を維持しつつ、専用の `.dcut` 拡張子にも対応しています**。リポジトリ URL：`https://github.com/superfang-119/DirectCut`

---

## 1. 多言語コアドキュメント直通リンク（`v1.2.0`）

### AI エージェント ＆ 開発者ガイド
- **外部 AI エージェント向けクイックガイド**：[AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md)（[English](../../AI_AGENT_GUIDE.md) · [简体中文](../zh-CN/AI_AGENT_GUIDE.md) · [한국어](../ko/AI_AGENT_GUIDE.md)）
- **01 · Windows 開発・ビルドガイド**：[guides/01-windows-dev-build-guide.md](guides/01-windows-dev-build-guide.md)
- **02 · AI エージェント MCP 接続 ＆ 5 大コミュニティ事例集**：[guides/02-ai-agent-mcp-cases-guide.md](guides/02-ai-agent-mcp-cases-guide.md)
- **03 · クロスプラットフォーム署名リリース ＆ 3 OS CI 運用マニュアル**：[guides/03-cross-platform-release-ci-guide.md](guides/03-cross-platform-release-ci-guide.md)
- **04 · 外部 AI エージェント 83 ツール MCP 導入 ＆ ハマりどころ回避ガイド**：[guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)
- **05 · グリーンバック不要 AI 人物切り抜き ＆ ワンクリック文字背面配置 実践ガイド**：[guides/05-portrait-matte-text-behind-guide.md](guides/05-portrait-matte-text-behind-guide.md)
- **06 · デュアルレビュー視覚二次検品ループ 実践ガイド**：[guides/06-dual-review-visual-qa-guide.md](guides/06-dual-review-visual-qa-guide.md)

### アーキテクチャ・ベンチマーク・検証レポート
- **01 · 4 段階深度エンジニアリング最適化 総合レポート**：[reports/01-four-phase-engineering-summary.md](reports/01-four-phase-engineering-summary.md)
- **02 · 12 種プロ文字アニメーションエンジン ＆ MCP アーキテクチャ設計**：[reports/02-12-pro-text-animations-architecture.md](reports/02-12-pro-text-animations-architecture.md)
- **03 · 暗黙システム不変条件の形式証明 ＆ プロパティテスト報告**：[reports/03-formal-invariants-and-property-tests.md](reports/03-formal-invariants-and-property-tests.md)
- **04 · ホットパス極限高速化 実測ベンチマーク報告**：[reports/04-hotpath-performance-benchmarks.md](reports/04-hotpath-performance-benchmarks.md)
- **05 · 12 種プロ文字アニメ デュアルトラック検証 ＆ 1080p60 実機検品報告**：[reports/05-12-pro-text-animations-verification.md](reports/05-12-pro-text-animations-verification.md)
- **06 · AI 人物切り抜き ＆ 文字背面配置 実機ベンチマーク報告**：[reports/06-portrait-matte-benchmark-report.md](reports/06-portrait-matte-benchmark-report.md)
- **07 · デュアルレビュー視覚検品ループ 実測検収報告**：[reports/07-dual-review-qa-verification-report.md](reports/07-dual-review-qa-verification-report.md)

### サンプル・ガバナンス・ライセンス（リポジトリルート）
- **内蔵デモ素材 ＆ 5 大コミュニティ事例集**：[samples/INDEX.md](samples/INDEX.md)
- **プロジェクト概要（`README`）**：[README.ja.md](../../../README.ja.md)
- **コントリビューションガイド**：[CONTRIBUTING.ja.md](../../../CONTRIBUTING.ja.md)
- **商用・デュアルライセンス**：[COMMERCIAL_LICENSE.ja.md](../../../COMMERCIAL_LICENSE.ja.md) · [LICENSE (GPL-3.0-or-later)](../../../LICENSE)
- **コントリビュータライセンス契約（CLA）**：[CLA.ja.md](../../../CLA.ja.md)
- **商標ポリシー**：[TRADEMARKS.ja.md](../../../TRADEMARKS.ja.md)
- **サードパーティ通知 ＆ AI モデルライセンス**：[THIRD_PARTY_NOTICES.ja.md](../../../THIRD_PARTY_NOTICES.ja.md)

---

## 2. 6 大エンジニアリング文書カテゴリ（`v1.2.0` 最新品質ゲート）

> **検証済み `v1.2.0` デュアルトラック品質ゲート**：`selftest` **276/276** · `test:unit` **60/60** · `test:mcp:full` **88/88（`called=83/83 missing=none`）** · `test:ui` **14/14**

> **履歴アーカイブ言語注記**：初期の内部ソースコード突合記録および Phase 0–v2.0 の歴史的アーカイブ（[`../../需求/`](../../需求/INDEX.md)、[`../../计划/`](../../计划/INDEX.md)、[`../../模块设计/`](../../模块设计/INDEX.md)、[`../../测试/`](../../测试/INDEX.md)、[`../../总结/`](../../总结/INDEX.md)）は、改変防止のため簡体字中国語の原本そのまま保持されています。

| カテゴリ | 担当領域 | インデックス入口 | 現在の状態 |
|---|---|---|---|
| **要件（`需求`）** | 製品仕様、`.room`/`.dcut` 互換契約、全ソフトウェア MCP 契約＆103 IPC マッピング、ショートカット/IME 仕様、93 ファイル 6 ラウンド突合、クリーンルームロードマップ | [docs/需求/INDEX.md](../../需求/INDEX.md) | **11 編**をアーカイブ済み（`04`–`09` 6 ラウンド突合、`10` MCP 103 IPC 検証、`11` クリーンルーム計画を含み、**`83/83` MCP** へ拡張完了） |
| **計画（`计划`）** | Windows 優先マスターロードマップ、フェーズマイルストーン、タスク分解 | [docs/计划/INDEX.md](../../计划/INDEX.md) | **8 編**の計画アーカイブ（**Phase 0–5 (`v1.0.0`)、`v1.1.0`、`v1.2.0` 計画をすべて完了アーカイブ**） |
| **モジュール設計（`模块设计`）** | 全体アーキテクチャ、Electron ゼロコピー、C++20 NLE ステートマシン、`wgpu-native` WGSL、オーディオ、MCP、FFmpeg 9.1 パイプライン＆12 種文字アニメエンジン | [docs/模块设计/INDEX.md](../../模块设计/INDEX.md) | **9 編のコア設計書**をアーカイブ済み（`08` 12 種プロ文字アニメ設計 ＆ `FFmpeg` ネイティブパイプライン設計を含む） |
| **テスト（`测试`）** | ヘッドレス `--selftest`、単体テスト、カラーカード＆10-bit HLG/PQ、4K60+ 負荷試験、83/83 デュアルモード MCP E2E、形式証明、人物切り抜き、デュアルレビュー＆CDP UI 検品 | [docs/测试/INDEX.md](../../测试/INDEX.md) | **`v1.2.0` 全ゲートオールグリーン**：`selftest 276/276` · `test:unit 60/60` · `test:mcp:full 88/88 (83/83)` · `test:ui 14/14`（DirectCut テスト報告 **25 編**、`26` 人物切り抜き＆`27` デュアルレビュー報告を含む） |
| **総括（`总结`）** | フェーズ振り返り、極限高速化、ギャップ解消、4 段階深度最適化、`v1.0.0–v1.2.0` リリース＆12 種文字アニメ納品総括 | [docs/总结/INDEX.md](../../总结/INDEX.md) | Phase 0–5 から **4 段階深度最適化総括**・**12 種プロ文字アニメ検収総括** まで **21 編**をアーカイブ済み |
| **トレーニング（`培训`）** | Windows ビルド、5 大コミュニティ事例集、3 OS CI 運用、83 ツール MCP 導入回避策、人物切り抜き＆文字背面配置、デュアルレビュー視覚検品ガイド | [docs/培训/INDEX.md](../../培训/INDEX.md) | **6 編**を完備（`01`–`06` すべて `guides/` 配下で 4 言語対応済み） |
