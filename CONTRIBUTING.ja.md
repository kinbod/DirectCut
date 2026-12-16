> **言語 / Languages**: [English](CONTRIBUTING.md) · [简体中文](CONTRIBUTING.zh-CN.md) · **日本語** · [한국어](CONTRIBUTING.ko.md)

# DirectCut へのコントリビューションガイド

**DirectCut** *(リポジトリ：`https://github.com/superfang-119/DirectCut`)* へのコントリビューションにご関心をお寄せいただき、ありがとうございます！

## コアエンジニアリング原則

1. **KISS と信頼できる唯一の情報源（Single Source of Truth）**：プレビュー、スクラブ合成、エクスポート、およびヘッドレス `--selftest` は、完全に同一の C++20 コアモデル（`namespace directcut`、`include/directcut/`）、WGSL シェーダー、および DSP 演算を共有しなければなりません。
2. **ゼロコピー・ホットパスと Electron V8 Memory Cage の安全性**：生の 4K ビデオピクセルや 60Hz メーター／再生ヘッドの更新を JSON IPC 経由で送信しないでください。Dual-Slot Staging Ring、ロックフリー OS `SharedFrameRing`、および WebGL2 Dual-PBO パイプラインを使用してください（安全でない V8 External Buffers の使用は厳禁です）。
3. **100% `.room` 双方向互換性 + `.dcut` サポート**：スキーマやタイムラインの拡張はすべて、標準 `.room` プロジェクトおよびネイティブ `.dcut` ファイルとのロスレスな互換性を維持しなければなりません。
4. **デュアルライセンスおよび依存関係コンプライアンス（`GPL-3.0-or-later OR Commercial`）**：DirectCut に同梱されるすべての依存関係は、本リポジトリの **`GPL-3.0-or-later OR Commercial`** デュアルライセンスに適合している必要があります（MIT / BSD / Apache-2.0 / SIL OFL、または FFmpeg 9.1 などの動的リンクされた GNU LGPL v3.0 を許可）。事前の明示的な承認なく、非互換コードや `CC-BY-NC` モデルウェイトをインストーラーに組み込まないでください。PR を提出するには、[CLA.md](CLA.md) への同意が必要です。
5. **100% フルソフトウェア MCP およびセルフテストゲート**：ユーザーに表示されるすべての機能は、当社の `83/83` MCP コントロールプレーンを通じて適切に公開され、`directcut-cli --selftest` および `scripts/mcp-e2e-selftest.mjs` に回帰アサーションを備える必要があります。

## ワークフロー

1. リポジトリをフォークし、機能ブランチ（`feat/...` または `fix/...`）を作成します。
2. マイルストーンを完了または追加するたびに、`docs/` 配下のドキュメントインデックスを最新の状態に保ってください。
3. コミット前に検証を実行します：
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
4. 変更内容の明確な要約とテストの証跡を添えて Pull Request を提出してください。
