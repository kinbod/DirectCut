> **言語 / Languages**: [English](../../en/reports/07-dual-review-qa-verification-report.md) · [简体中文](../../../测试/27-DirectCut-双工审片闭环实测验收报告.md) · **日本語** · [한국어](../../ko/reports/07-dual-review-qa-verification-report.md)

# DirectCut デュアルレビュー視覚二次検査クローズドループ実測検証レポート（`v1.1.0`）

> **著者**：方知微（DirectCut Project）  
> **テスト対象**：`#75 verify_export_qa`（単調な固定カメラ／ハイライト白飛び／字幕 Y 軸ジャンプ／`repair_patches`）および `#76 view_contact_sheet`（`review_36` / `review_108` ページ分割シート / `source="file"` 直接スキャン / `output_dir` ディスク出力）  
> **実測結論**：5大コアゲートすべて一発合格（**`selftest 276/276`**、**`test:unit 60/60`**、**`typecheck+build 0 err`**、**`test:mcp 85/85` [`called=83/83 missing=none`]**、**`test:ui 14/14` [`exceptions=0, consoleErrors=0`]**）。

---

## 1. 変更一覧（純粋 DirectCut コア）

1. [native/media/include/directcut/media_engine.hpp](../../../../native/media/include/directcut/media_engine.hpp)
   - `ExportQaOptions` に `max_static_shot_sec = 4.2`、`overexposure_luma_pct = 12.0`、`subtitle_jump_ratio = 0.06` を新規追加。
   - 構造体 `ExportQaSubtitleJump` を新規追加；`ExportQaReport` に `overexposed_frames`、`peak_overexposure_pct`、`static_shot_segments`、`overexposed_segments`、`subtitle_y_jumps` を追加。
2. [native/media/src/export_qa.cpp](../../../../native/media/src/export_qa.cpp)
   - シングルパス `160×90` デコードスキャンループ内に以下を実装：
     - ハイライト白飛び検出（`luma >= 245` ピクセル割合を集計し、`OVEREXPOSED_FRAMES` を発火）；
     - 単調固定ショット検出（`mad < 6.5 && luma_delta < 10.0` が `max_static_shot_sec` を超過かつ `freeze_segments` との重複率 `< 80%` の場合に `STATIC_SHOT_TOO_LONG` を発火）；
     - 下部字幕垂直ジャンプ検出（下部字幕帯の Y 座標を走査し、非ハードカットフレーム `mad < 22.0` 時に `subtitle_y_jumps` を記録して `SUBTITLE_Y_JUMP` を発火）。
3. [native/mcp/src/mcp_schemas.cpp](../../../../native/mcp/src/mcp_schemas.cpp) & [native/mcp/src/mcp_tools_v190.cpp](../../../../native/mcp/src/mcp_tools_v190.cpp)
   - `#75 verify_export_qa`：上記 3 つの閾値パラメータを公開し、`repair_patches[]`（`issue_code`、`severity`、`summary`、`suggested_tool`、`arguments_hint`、`time`）を出力。
   - `#76 view_contact_sheet`：`source: "file"` + `path` による MP4/MOV 直接スキャン、`preset: "custom" | "review_36" | "review_108"`、`count (1..108)`、`cols (1..8)`、`frames_per_sheet (1..36)`、`jpeg_quality (2..15)` および `output_dir`（`review_sheet_01.jpg..review_sheet_NN.jpg` として保存）を新規追加。
4. 自動回帰スイート：
   - [native/cli/src/main.cpp](../../../../native/cli/src/main.cpp)：`DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2` を追加；
   - [scripts/mcp-e2e-selftest.mjs](../../../../scripts/mcp-e2e-selftest.mjs)：`DUAL_REVIEW.contact_sheet_36_108_and_qa_repair_patches` を追加。

---

## 2. 全ゲート実測総表

| ゲートスイート | 実行コマンド | 実測結果 | 所要時間 / 主要ログ |
| :--- | :--- | :--- | :--- |
| **C++20 ネイティブ自己テスト** | `pnpm selftest` | **276 passed, 0 failed** | `SELFTEST OK` |
| **フロントエンド単体テスト** | `pnpm test:unit` | **60 passed, 0 failed** | `319.34 ms` |
| **型チェック＆ビルド** | `pnpm typecheck && pnpm build` | **0 errors** | main `256ms` / preload `12ms` / renderer `1.05s` |
| **実 HTTP MCP E2E** | `pnpm test:mcp` | **85 passed, 0 failed** | `17.06 s`、`called=83/83 missing=none` |
| **デスクトップ CDP クリックレベル UI E2E** | `pnpm test:ui` | **14 passed, 0 failed** | `220.46 s`、`exceptions=0 consoleErrors=0` |

---

## 3. 専用ケース主要出力エビデンス

### 3.1 C++ ネイティブエンジン専用テスト（`pnpm selftest`）
- `[OK] V190_WAVE1.verify_export_qa_clean_defective_and_cut_sheet - clean_score=100 bad_score=0 tail_blk=1 img=1`
- `[OK] V190_WAVE1.view_contact_sheet_and_scopes_12_hues - tiles=4 red_pct=100.000000`
- `[OK] DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2 - st=1 ox=1 sj=1 imgs108=3 files=1`
  - 検証内容：`5.2s` 低モーション固定ショット MP4（`st=1`）、高輝度白飛び MP4（`ox=1`）、下部字幕垂直位置が `0.88` から `0.66` へジャンプする MP4（`sj=1`）の合成、および `review_36` / `review_108` ページ分割シート生成（`imgs108=3`）と `output_dir` ディスク書き込み（`files=1`）。

### 3.2 実 HTTP MCP E2E 専用テスト（`pnpm test:mcp`）
- `[PASS] MCP.initialize_v2_0_0 — name=DirectCut title=DirectCut version=1.1.0`
- `[PASS] MCP.tools_list_83 — count=83 missing=none`
- `[PASS] V190.view_contact_sheet_timeline_and_asset — tl=47778B(728x272) asset=31498B`
- `[PASS] V190.verify_export_qa_metrics_and_cut_sheet — score=90 dim=640x360 sheet=21918B blackDet=true`
- `[PASS] DUAL_REVIEW.contact_sheet_36_108_and_qa_repair_patches — 36=36 108imgs=3 disk=true ox=true patch=true`
  - 実際の Streamable HTTP JSON-RPC 2.0 エンドポイント経由で検証：`review_36` は `36` マス分の座標メタデータを返却、`review_108` は `3` 枚の Base64 JPEG を出力してディスクへ保存（`disk=true`）、`verify_export_qa` は白飛び映像に対してアラートを発火し（`ox=true`）構造化 `repair_patches` 修正提案を生成（`patch=true`）。
- `[PASS] MCP.100pct_all_83_tools_called_and_passed — called=83/83 missing=none`

### 3.3 デスクトップ端 CDP UI E2E（`pnpm test:ui`）
- 全 14 件の UI テストケースが合格（`UI.01_boot_and_core_layout` から `UI.14_track_headers_full_height_scroll_alignment` および `UI.11_zero_console_errors_and_uncaught_exceptions` まで）、コンソールエラーや未捕捉例外は一切ありません。
