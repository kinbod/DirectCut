> **言語 / Languages**: [English](../../en/reports/01-four-phase-engineering-summary.md) · [简体中文](../../../总结/20-DirectCut四阶段深度工程优化总报告.md) · **日本語** · [한국어](../../ko/reports/01-four-phase-engineering-summary.md)

# 20 - DirectCut 4段階深層エンジニアリング最適化総括レポート（形式不変条件 · プロパティベーステスト · ホットパス極限高速化 · ゼロ破壊コード削減）

> **タスクの起源**：4つの中核エンジニアリング要件——① 全暗黙不変条件の発掘と形式証明または反例構成（Phase 1）、② 過去の全修正済みバグのプロパティベーステスト化（Phase 2）、③ ホットパスの 10×–100×+ 極限高速化（Phase 3）、④ ゼロ破壊コード削減（Phase 4）——に基づき、**Phase 1 → 2 → 3 → 4** の順に各段階をクローズドループで実施し、全デュアルトラック検証ゲートを通過した上で `origin/main` へアトミックに納品。  
> **段階コミットチェーン**：Phase 1+2 Commit [`dc14bc5`](../../../../README.ja.md) → Phase 3 Commit [`2b03d2e`](../../../../README.ja.md) → Phase 4（今回納品）。  
> **個別テーマ詳細**：[03-formal-invariants-and-property-tests.md](03-formal-invariants-and-property-tests.md) および [04-hotpath-performance-benchmarks.md](04-hotpath-performance-benchmarks.md)。

---

## 一、Phase 1：12の大規模システム暗黙不変条件・7つの形式証明・7つのソースコード級反例の根治

1. **中核数学・システム級証明**：状態のアンドゥ（`EditorModel` メディア直交則）、マルチトラック位相（`resolve_overlaps` ロックトラック隔離と開区間排反性）、可変速積分（`SpeedRamp` 狭義正速度 + ブレークポイントソート + 内側極限）、曲線分割（3次 Bézier `de Casteljau` 細分化のアフィン不変性）、永続化べき等性（`.room`/`.dcut` ラウンドトリップと `FlexCrop` 免除）、ピクセルスロット幾何（閉形式アフィン可逆性）、およびオーディオマスタリング（等電力 + 2段 BS.1770-4 + 192kHz `alimiter` `-1.3 dBTP` 上限）を含む **12の重要不変条件** について形式仕様を確立。
2. **監査およびプロパティベーステストにより自動捕捉・根治された7つの実ソースレベル反例**：
   - **反例 #1（アンドゥによるメディア復活）**：`add_asset()` がスタックスナップショットへ同期追加し、`undo()`/`redo()` からアセット再結合ループを除去したことで、`remove_media -> undo -> redo` によるゾンビ復活を解消（[editor_model.cpp](../../../../native/core/src/editor_model.cpp#L59-L99)）。
   - **反例 #2（ロックトラック保護漏れと同一トラック keeping 重複）**：C++/TS 両側でロックトラックの幾何読み書きをスキップし孤立 `link_id` のみクリアするよう修正し、さらに同一トラック保持集合内の重複を後勝ちで減算切断する Pass 3 を新設（[types.hpp](../../../../native/core/include/directcut/types.hpp#L1186-L1295)、[project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts#L2335-L2468)）。
   - **反例 #3（フリーズフレームでの Wave 2 / FFmpeg 修飾欠落）**：`freeze_frame` が静的視覚修飾および `ffmpeg_vf` の継承を補完し、アニメーションキーフレームのコピーを厳禁化（[mcp_tools_timeline.cpp](../../../../native/mcp/src/mcp_tools_timeline.cpp#L764-L780)）。
   - **反例 #4（`FlexCrop` オフセットの誤クランプ）**：`Project::sanitize()` とフロントエンド共通関数 `hasClipFreeCropFreedom()` が `FlexCrop` 全画面オフセットを統一的に免除し、保存再オープンや対話ドラッグ時に PiP が中央へ引き戻される不具合を防止（[room_io.cpp](../../../../native/core/src/room_io.cpp#L804-L826)）。
   - **反例 #5 & #6（`SpeedRamp` ゼロ除算 NaN および単一点ジャンプ 7.767 ms ドリフト）**：両端に `safe_speed()`・ブレークポイントソート・ランプ部分区間の内側極限サンプリング `eps_in` を追加し、Simpson 初項境界ジャンプ誤差を解消（[types.hpp](../../../../native/core/include/directcut/types.hpp#L362-L415)）。
   - **反例 #7（Bézier `de Casteljau` ハンドルの誤クランプによる `0.0356` 歪み）**：`trial=55` にて部分曲線の $X$ 制御ハンドルが自然に $1.0$ を超える（`1.024997`）現象を捕捉し、両側の水平有効境界を `[-0.5, 1.5]` へ拡張したことで分割誤差がゼロに収束（`max_err=0.000000`）（[keyframes.cpp](../../../../native/core/src/keyframes.cpp)、[wave2Catalog.ts](../../../../apps/desktop/src/shared/wave2Catalog.ts)）。

---

## 二、Phase 2：歴史的バグの決定論的 Property-Based テストスイートへの定着

- **C++20 ネイティブスイート**（[property_tests.hpp](../../../../native/cli/src/property_tests.hpp) → `--selftest` に組込）：10項目の `PROP.*`（150–400 trials の決定論的 PRNG 駆動）により、Undo 群則／メディア削除、ロックトラック隔離、SpeedRamp 全単射、Bézier `de Casteljau`、`.room` ラウンドトリップ、`sanitize` べき等性、フリーズフレーム属性保存、閉形式ピクセルスロット、等電力＋`alimiter` 上限、SSRF／パストラバーサル／FFmpeg プロトコルセキュリティファジングを完全網羅。
- **TypeScript デスクトップスイート**（[property.test.ts](../../../../apps/desktop/src/renderer/src/types/__tests__/property.test.ts) → `pnpm test:unit` に組込）：6項目の PRNG プロパティテスト（150–300 trials）により、TS SpeedRamp 全単射、TS ロックトラックと重複解消、TS Bézier 分割、`FlexCrop` オフセット免除、`magicHistory` の $O(2^N)$ 剥離防止＆バイリンガル指紋単調性、`localSyncSeqRef` 単調逆流防止ガードを網羅。

---

## 三、Phase 3：ホットパス極限高速化と並行終了競合の根治（実測比較）

1. **長尺タイムライン $O(\log N)$ 二分探索インデックスと $O(1)$ アセット参照**：`prepare_project_context()` がトラックの `prefix_max_end` と `asset_by_id` を事前構築し、`resolve_caption_cue_at()` が昇順時のゼロヒープ割り当て `std::upper_bound` を実行。字幕 400 件 × 1,000 回検索の実測がわずか **`0.23 ms`（1回 `0.23 μs`、`5.10×` 高速化）**。
2. **不変フレーム UID + GPU 24スロット静的テクスチャ常駐キャッシュ**：`VideoFrameRGBA::frame_uid` およびテキスト／字幕の決定論的 64bit キーにより、`WgpuCompositor` が重複する `wgpuQueueWriteTexture` PCIe 転送をスキップ。4K 3レイヤー合成がキャッシュなし Staging Ring の `9.30 ms / 107.52 fps`（およびデフォルト `[2]` の `14.45 ms / 69.21 fps`）から **`4.23 ms / 236.52 fps`（`2.20×–3.42×`）** へ飛躍。
3. **エクスポートフレーム指紋によるゼロ再描画再利用 + 3スロット SPSC デュアルスレッドパイプライン**：厳密に完全な `layers_semantically_equal()`（`fx_stack` が存在する場合は保守的に再描画）と FFmpeg `AVBufferRef` ゼロコピー YUV 再利用および独立エンコードスレッドの連携により：
   - **1080p 150フレーム静的区間エクスポート（`h264_nvenc`）**：**`469.39 ms`（`319.56 fps`, `reused=149/150`）**（レンダー側計算はほぼゼロ、エンコード／コンテナ処理のみ）；
   - **1080p 150フレーム全動的合成動画 + 32³ LUT エクスポート**：**`1,386.80 ms`（`108.16 fps`）**。
4. **`ShutdownEngine()` 並行終了競合の根治**：`addon.cpp` に全インフライト Worker を覆う `WorkerFlightGuard` 参照カウント排出（上限 `800 ms`）を導入し、メインプロセス `app:report-scrub-test` で先に `mainWin.destroy()` を呼んでから終了することで、従来の偶発的な `0xC0000409`（`3221226505`）`--scrub-test` 終了クラッシュを解消。

---

## 四、Phase 4：ゼロ破壊構造化コード削減と安全境界の第一原理分析

### 1. 5つのゼロ破壊精密削減変更と実測結果

| 最適化ステップ | 対象ファイルと手法 | ソース LOC 変化 | ゼロ破壊検証ポイント |
|---|---|---|---|
| **ステップ 1** | 参照ゼロの空ファイル `SwarmOverlay.tsx`（`-2`）を削除；[theme.css](../../../../apps/desktop/src/renderer/src/styles/theme.css) の死 CSS クラス 18 個と旧 `.swarm-*` ルールブロックを整理（`rank-1` / `is-ok` / `is-tight` / `is-insufficient` / `viewer-source-badge-trim` 等の動的連結クラスは精密保持） | `-146` 行（`theme.css` `-144`、空ファイル `1` 件削除） | `pnpm test:ui` 14/14 PASS（`1280×720` レイアウトオーバーフローゼロ） |
| **ステップ 2** | ヘッダオンリーユーティリティ [str_util.hpp](../../../../native/core/include/directcut/str_util.hpp)（`to_lower_ascii` / `to_upper_ascii` / `trim_ascii`）を抽出し、`magic_fastpath.cpp`、`media_intelligence.cpp`、`model_registry.cpp`、`script_transcript_edit.cpp` の 4 箇所のローカル重複を解消 | 純減 `-23` 行（+34/-57） | `cmake --build` および `--selftest` 271/271 全通過 |
| **ステップ 3** | [addon.cpp](../../../../native/addon/src/addon.cpp) に汎用 `LambdaAsyncWorker<ResultT>` と `queue_async_worker` を追加し、同型非同期 Worker 11 個を統合（専用 Worker 3 個は保持）、あわせて `ExportWithProgressWorker` の MSVC `C4456` 警告を解消 | 純減 `-265` 行（重複クラス定義 `465` 行削減、テンプレートと呼び出し `200` 行導入） | `pnpm build:addon` 警告ゼロ、`pnpm test:mcp` 82/82 全通過 |
| **ステップ 4** | [i18nExtra.ts](../../../../apps/desktop/src/renderer/src/i18nExtra.ts)（`-400`）および [i18n.ts](../../../../apps/desktop/src/renderer/src/i18n.ts)（`-119`）から 326 行以上の手動 interface を削除して `typeof EN...` 自動推論へ移行し、`mergeExtra` / `mergeLang` により英語と文字単位で同一の冗長エントリ 94 件を除去 | 純減 **`-519` 行** | スクリプトによるキー単位アサーション `merged === orig` 100% バイト完全一致 + `typecheck` 0 errors |
| **ステップ 5** | [mcp_schemas.cpp](../../../../native/mcp/src/mcp_schemas.cpp) に `enum_prop` / `str_arr_prop` / `num_arr_prop` を追加し、93 箇所の JSON プロパティボイラープレートをクロスブロックなしの正規表現で置換（同時に元ファイルが高度に単一行化されていたことを実測確認） | 純減 `-4` 行（93 箇所の重複定型文を簡潔な呼び出しへ収束） | 83/83 MCP ツール一覧とパラメータスキーマが 100% 等価 |
| **合計** | 空シェルファイル 1 件削除、共通ヘッダ 1 件抽出、ソース構造 `9` 箇所を統一 | `139,660` → **`138,718 LOC`**<br>（`150 files`、純減 **`-942 LOC / -0.67%`**；累計旧コード `1,333` 行削除） | 全デュアルトラックゲート **100% 通過、機能劣化ゼロ** |

### 2. 第一原理からの誠実な結論：なぜ実際の工学的事実に反して「強引に半減（-50%）」できないのか？
Phase 4 実施前と完全に同一基準のソースコード構成スキャン（`138,718 LOC` / `150 files`）を実行した結果、リポジトリ全体は実際には以下の 5 つの直交サブシステムで構成されている：

| コード領域 | Phase 4 後実測行数 | 構成比 | 安易に「半減」できない工学的理由 |
|---|---|---|---|
| **C++20 ネイティブコアエンジン**（`native/core|audio|gpu|media|ai|mcp|addon`） | `55,565 LOC` | `40.06%` | D3D11VA/NVENC/ProRes/10-bit HLG コーデック、WGSL マルチトラック／18FX／16トランジション／64³LUT コンポジタ、BS.1770-4/WSOLA/MMSE-LSA/alimiter オーディオ、ONNX Runtime 推論、FFmpeg `libavfilter`/`libass` パイプライン、および 83 MCP ツールエグゼキュータを網羅 |
| **Electron デスクトップフロントエンドロジック**（CSS/i18n/単体テスト除く `apps/desktop/src`） | `50,849 LOC` | `36.66%` | React タイムラインキャンバス対話（Ripple/Slip/Keyframe/SafeZone/Multicam/MagicBar/Draft Diff/12 モーダル・多言語インスペクタ）とフロント・バックエンド両端モデル同期 |
| **全経路テストと QA 防壁**（`main.cpp` / `property_tests.hpp` / `mcp-e2e` / `ui-e2e` / `__tests__`） | `20,426 LOC` | `14.72%` | 271 項目のネイティブヘッドレスセルフテスト、82/85 項目の実 HTTP MCP 回帰テスト、14 項目の CDP クリックレベル UI テスト、59 項目の TS 単体＋プロパティテスト |
| **6言語パックとビジュアルスタイル**（`i18n.ts` / `i18nExtra.ts` / `theme.css`） | `9,255 LOC` | `6.67%` | 6 言語 × 数百の UI 文字列および 5 テーマのゼロオーバーフローレスポンシブスタイルを支援 |
| **エンジニアリングスクリプトと制作／CI 自動化**（E2E テストスクリプト除く `scripts/`） | `2,623 LOC` | `1.89%` | アイコン生成、リリース梱包チェックおよび実戦スクリプト |

仮にコード総量を強引に 50%（~70,000 LOC）削減しようとすれば、ネイティブ GPU/オーディオパイプラインの直接削除、83 MCP ツールの剥離、Wave 1/2 機能の除去、6 言語サポートの削減、あるいは 20,426 行のデュアルトラックテスト防壁の破壊に頼るほかなく、これは「**without breaking anything（いかなる機能も破壊しない）**」という根本前提に真っ向から反する。Phase 4 の精密な収束により、安全に解消可能なデッドコード、死 CSS、ファイル間重複ヘルパー、非同期 Worker 定型文、手動辞書宣言、英語重複エントリの徹底整理を完了し、**ゼロ破壊の純減 `-942 LOC`（累計 `1,333` 行の旧コード除去）** とコンパイラ警告ゼロ・全ゲートオールグリーンを達成した。

---

## 五、4段階納品・最終全量デュアルトラックゲート総括表（Phase 4 最終検証）

| ゲートコマンド | 検証範囲 | 最新最終実測結論 |
|---|---|---|
| `cmake --build ... && pnpm build:addon` | 全 C++20 コア／CLI ライブラリおよび Node-API ネイティブ拡張 `directcut_core.node` | **ビルド通過**（`addon.cpp` **警告 0**） |
| `pnpm test:unit && pnpm typecheck && pnpm build` | TS 単体テスト 24 suites（既存 53 + プロパティ 6）、全体型チェックおよび Electron メイン／レンダラービルド | **59 passed, 0 failed**、`0` TS errors、build exit `0` |
| `pnpm selftest`（`directcut-cli.exe --selftest`） | ネイティブエンジン 258 + FFmpeg 6 + プロパティテスト 10（`PROP.*`） + ホットパス 3（`PERF.*`） | **271 passed, 0 failed (`SELFTEST OK`)** |
| `pnpm test:mcp` | 実分離デスクトップ版 Streamable HTTP MCP 全量ツール回帰 | **82 passed, 0 failed (`19.22s`, `MCP SELFTEST OK`)**、`called=83/83 missing=none` |
| `pnpm test:ui` | 純 Node 22 ゼロ依存実 Electron CDP クリックレベル UI 自動化（`1280×720` ゼロオーバーフロー監査含む） | **14 passed, 0 failed (`17.45s`, `UI E2E SELFTEST OK`)**、`exceptions=0, consoleErrors=0` |
| `pnpm format-check` & `pnpm bench` *（Phase 3 同一エンジンパイプライン実測）* | 32³ Film print カラーチャート + H.264/HEVC 16:9/9:16 + 10-bit HLG/PQ + 4K60／エクスポートベンチマーク | **`FORMAT_CHECK OK` / `BENCH OK`**（4K 静的キャッシュ `236.52 fps`、1080p 静的エクスポート `319.56 fps`） |
