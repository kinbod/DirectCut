> **言語 / Languages**: [English](../en/INDEX.md) · [简体中文](../../INDEX.md) · **日本語** · [한국어](../ko/INDEX.md)

# DirectCut ドキュメント総合インデックス（`v2.3.0` · 6 ステージ＋現場スマートループ＋マルチ Agent 制作クルー · 140/140 SSOT MCP）

> **ブランドおよび互換性に関する声明**：**`DirectCut v2.3.0`** は AI 制作（**DirectStudio**）、次世代ストリーミングキャンバス **`v2.5`**、マルチ Agent クルー、4K60 ノンリニア編集を単一アプリ（`@directcut/desktop`、`:47920` **140 ツール** / 5 グループ `edit[61]/studio[37]/media[12]/export[7]/system[23]` / 9 Resources / 14 互換エイリアス / `?compact=1` -54.2%）に統合し、タイムライン上インプレイス生成編集（`#140 timeline_generative_edit`）、6 次元 Take ランク／自動修正 Lint、Spend Desk 予算熔断・ローカル ETA 予測・平易エラー解説を追加しました（全 **137 件**ドキュメント）。外部 **Tela `v0.5.25+`** エンジン管理（非同梱）。**統合単一ファイル `.dcut` v2 コンテナ**と **`.room` / `.dstudio` 100% 双方向ロスレス互換**を維持しています。著者：**方知微 (Fang Zhiwei) (@superfang119)** · リポジトリ：`https://github.com/superfang-119/DirectCut`

---

## 1. 多言語コアドキュメント直通リンク（`v2.0.0`）

### AI エージェント ＆ 開発者ガイド
- **外部 AI エージェント向けクイックガイド**：[AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md)（[English](../../AI_AGENT_GUIDE.md) · [简体中文](../zh-CN/AI_AGENT_GUIDE.md) · [한국어](../ko/AI_AGENT_GUIDE.md)）
- **01 · Windows 開発・ビルドガイド**：[guides/01-windows-dev-build-guide.md](guides/01-windows-dev-build-guide.md)
- **02 · AI エージェント MCP 接続 ＆ 5 大コミュニティ事例集**：[guides/02-ai-agent-mcp-cases-guide.md](guides/02-ai-agent-mcp-cases-guide.md)
- **03 · クロスプラットフォーム署名リリース ＆ 3 OS CI 運用マニュアル**：[guides/03-cross-platform-release-ci-guide.md](guides/03-cross-platform-release-ci-guide.md)
- **04 · 外部 AI エージェント MCP 導入 ＆ ハマりどころ回避ガイド**：[guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)
- **05 · グリーンバック不要 AI 人物切り抜き ＆ ワンクリック文字背面配置 実践ガイド**：[guides/05-portrait-matte-text-behind-guide.md](guides/05-portrait-matte-text-behind-guide.md)
- **06 · デュアルレビュー視覚二次検品ループ 実践ガイド**：[guides/06-dual-review-visual-qa-guide.md](guides/06-dual-review-visual-qa-guide.md)

### アーキテクチャ・ベンチマーク・検証レポート
- **v2.0.0 創作キャンバス `v2.5` フルアップグレード総括（中国語原本）**：[31-DirectCut-v2.0.0-对标OpenTV创作画布全量升级总结.md](../../总结/31-DirectCut-v2.0.0-对标OpenTV创作画布全量升级总结.md)
- **v2.0.0 次世代キャンバス `v2.5` アーキテクチャ設計（中国語原本）**：[17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md](../../模块设计/17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md)
- **v2.0.0 Tela `v0.5.25` ＆ フルスタック最適化総括（中国語原本）**：[30-DirectCut-v2.0.0-Tela全量模型接入与全栈性能优化总结.md](../../总结/30-DirectCut-v2.0.0-Tela全量模型接入与全栈性能优化总结.md)
- **v2.0.0 UI 精修・機能クローズ検収報告（中国語原本）**：[41-DirectCut-v2.0.0-UI精修与功能闭环终验报告.md](../../测试/41-DirectCut-v2.0.0-UI精修与功能闭环终验报告.md)
- **v2.0.0 単一アプリ統合 全スタック検収＆コールドスタート比較報告（中国語原本）**：[40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md](../../测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)
- **v2.0.0 DirectStudio 単一アプリ統合エンジニアリング総括（中国語原本）**：[25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md](../../总结/25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md)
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
- **サードパーティ通知・Tela ＆ モデルライセンス**：[THIRD_PARTY_NOTICES.ja.md](../../../THIRD_PARTY_NOTICES.ja.md)

---

## 2. 6 大エンジニアリング文書カテゴリ（`v2.0.0` 最新品質ゲート）

> **検証済み `v2.2.0` 品質ゲート**：`139/139` SSOT MCP（`edit[61]/studio[36]/media[12]/export[7]/system[23]`）· `336/336` selftest · `55/55` studio · `107/107` unit · `113/113` MCP E2E · `40/40` CDP UI E2E（詳細：[43 号報告](../../测试/43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md)）

> **履歴アーカイブ言語注記**：詳細設計書および各マイルストーン原本（[`../../需求/`](../../需求/INDEX.md)、[`../../计划/`](../../计划/INDEX.md)、[`../../模块设计/`](../../模块设计/INDEX.md)、[`../../测试/`](../../测试/INDEX.md)、[`../../总结/`](../../总结/INDEX.md)）は**計 133 編**すべて簡体字中国語原本で管理されています。

| カテゴリ | 担当領域 | インデックス入口 | 現在の状態 |
|---|---|---|---|
| **要件（`需求`）** | 製品仕様、`.room`/`.dcut`/`.dstudio` 互換契約、MCP 契約、93 ファイル突合、DirectStudio 仕様 | [docs/需求/INDEX.md](../../需求/INDEX.md) | **15 編**（完了） |
| **計画（`计划`）** | Phase 0–5、Wave 4–7、DirectStudio 履歴、`v2.0.0` 統合、`v2.1.0`（`15`）・`v2.2.0`（`16`） | [docs/计划/INDEX.md](../../计划/INDEX.md) | **16 編**（完了・`v2.2.0`） |
| **モジュール設計（`模块设计`）** | コアエンジン、WGSL/FFmpeg/音声、DirectML/SSOT、キャンバス `v2.5`、`18` デュアルトラック、`19` マルチ Agent ＆ GPU 直列ロック | [docs/模块设计/INDEX.md](../../模块设计/INDEX.md) | **20 編**アーカイブ済み |
| **テスト（`测试`）** | セルフテスト、ベンチマーク、DirectStudio E2E、`40–42` ＆ `43` `v2.2.0` 139 ツール検証報告 | [docs/测试/INDEX.md](../../测试/INDEX.md) | **43 編** — `v2.2.0` 検証済み |
| **総括（`总结`）** | Phase 0 からキャンバス `v2.5`（`31`）・`v2.1.0`（`32`）・`v2.2.0`（`33`）まで | [docs/总结/INDEX.md](../../总结/INDEX.md) | **33 編**アーカイブ済み |
| **トレーニング（`培训`）** | Windows ビルド、事例集、3 OS CI、MCP 導入、人物切り抜き、デュアルレビュー | [docs/培训/INDEX.md](../../培训/INDEX.md) | **6 編**完備（`01`–`06`・4 言語対応） |
