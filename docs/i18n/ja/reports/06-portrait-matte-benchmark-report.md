> **言語 / Languages**: [English](../../en/reports/06-portrait-matte-benchmark-report.md) · [简体中文](../../../测试/26-DirectCut-无绿幕AI人像抠像与一键字在人后真机实测报告.md) · **日本語** · [한국어](../../ko/reports/06-portrait-matte-benchmark-report.md)

# 26 · DirectCut グリーンバック不要 AI 人物切り抜き＆ワンクリック「人物背後の文字」実機検証レポート

> 対象コミット：`001a97c`（`feat(ai): add green-screen-free portrait matting (MODNet + CV fallback) and one-click text-behind-person`）  
> 検証環境：Windows 11 x64 · `DirectCut CLI v1.0.0` · `ONNX Runtime 1.28.2 (C API v28)` · `h264_nvenc`

![DirectCut グリーンバック不要 AI 人物切り抜き＆ワンクリック人物背後の文字 実写 2K 比較検証画像](../../../assets/portrait-matte-showcase.jpg)

---

## 1. 全リポジトリ デュアルトラック自動検証ゲート総括

すべてのコード変更はコミット前に C++20 / フロントエンド / 実 HTTP MCP / Electron CDP UI のフル E2E 検証を完了しています：

| 番号 | 検証ゲート | 実行コマンド | 実測結果 | 人物切り抜き専用回帰カバレッジ |
|---:|---|---|---|---|
| 1 | **C++20 ネイティブビルド** | `cmake --build native/build --config Release --target directcut-cli -j 4 && pnpm build:addon` | **0 error** | `types`/`room_io`/`onnx_runtime_runner`/`media_exporter`/`mcp`/`addon` 全モジュールビルド成功 |
| 2 | **C++20 ヘッドレス自己テスト** | `pnpm selftest` | **275 passed, 0 failed (`SELFTEST OK`)** | `V190_WAVE1` で `matting_onnx` を含む `tools=83 models=9` を検証；`PORTRAIT_MATTE.room_roundtrip_cutout_and_text_behind_pixels` で `sparse=1 rt=1 cutout=1 textBehind=1 front=1 occ=1 bg=1` を実測 |
| 3 | **フロントエンド単体テスト＆型ビルド** | `pnpm test:unit && pnpm typecheck && pnpm build` | **60 passed, 0 failed · 0 TS errors** | [project.test.ts](../../../../apps/desktop/src/renderer/src/types/__tests__/project.test.ts) で `PortraitMatte` の複製、属性コピー／ペーストおよび `'matting_onnx'` 正規化を網羅 |
| 4 | **実 HTTP MCP E2E** | `pnpm test:mcp` | **84 passed, 0 failed (`called=83/83 missing=none`, `17.61s`)** | `PORTRAIT_MATTE.cutout_and_text_behind_via_mcp` で音声クリップ拒否 `audRej=true`、`cutDiff=true`、`tbDiff=true` を検証 |
| 5 | **Electron CDP クリックレベル UI** | `pnpm test:ui` | **14 passed, 0 failed (`exceptions=0, consoleErrors=0`, `18.05s`)** | `UI.02` で設定画面のモデルカード `cards=9`、`modnet=true`、`onnxReady=true` を検証 |

---

## 2. 実写 2K 自然光素材 A/B デュアルエンジン実測

### 2.1 テスト素材とオンデマンドモデル取得

- **人物素材**：`2560×1440` PNG（`3,703,879 B`）、日当たりの良い掃き出し窓のある実在スタジオの正面バストアップ（背景はウォームホワイトのカーテンとダーク無垢材の本棚、**グリーンバック一切なし**）。
- **差し替え背景素材**：`2560×1440` PNG（`4,175,450 B`）、晴天の海辺ガラステラス実写プレート。
- **オンラインモデル オンデマンドダウンロード実測**：MCP `model_manager({ action: "download", model_id: "onnx-modnet-portrait", activate: true })` により公式リポジトリ（`Xenova/modnet/resolve/main/onnx/model.onnx`）から取得・有効化を実施：
  - ダウンロード＆有効化所要時間：**`6,199.3 ms`**
  - モデル容量＆チェックサム：**`25,888,640 bytes`**（SHA-256：`07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9`）
  - ライセンス＆保存先：`Apache-2.0`、ローカルユーザーディレクトリに `modnet_photographic_portrait_matting.onnx` として保存、有効スロット `active.matting_onnx = "onnx-modnet-portrait"`。

### 2.2 パフォーマンスベンチマーク＆64スロット LRU キャッシュ実測値

ヘッドレスサービス `directcut-cli --mcp-serve --port 47935` により `1920×1080 @ 60fps` プロジェクト下で MCP `get_frame` の E2E ラウンドトリップ時間を実測：

| 推論エンジン | 合成モード | 初回コールド推論時間 | 同一フレーム再ヒット（64スロット LRU） | キャッシュ高速化比 | 描画 PNG サイズ |
|---|---|---:|---:|---:|---:|
| **`builtin_portrait_cv`**（0MB オフラインフォールバック） | `text_behind`（人物背後の文字＋最前面字幕） | `40.26 ms` | `15.01 ms` | `2.68×` | `350,861 B` |
| **`builtin_portrait_cv`**（0MB オフラインフォールバック） | `cutout`（海辺背景差し替え） | `111.05 ms` | `15.70 ms` | `7.07×` | `420,688 B` |
| **`modnet_onnx`**（`onnx-modnet-portrait`） | `text_behind`（人物背後の文字＋最前面字幕） | `275.59 ms` | `15.66 ms` | `17.60×` | `351,943 B` |
| **`modnet_onnx`**（`onnx-modnet-portrait`） | `cutout`（海辺背景差し替え・デフォルト設定） | `117.54 ms` | `21.04 ms` | `5.59×` | `429,829 B` |
| **`modnet_onnx`**（`threshold=52, feather=6, erode=4`） | `cutout`（パラメータ微調整再計算） | `132.19 ms` | — | — | `428,434 B` |

### 2.3 実機フレーム単位目視検証結論

1. **オフラインフォールバックエンジン（`builtin_portrait_cv`）の実力**：
   - 完全オフライン・モデル未取得環境でもクラッシュゼロ（zero-crash）で切り抜きおよびサンドイッチ合成を完走可能。
   - 高コントラストかつ複雑な自然光背景（右側の強い逆光ウォームホワイトカーテンが顔のハイライト部と近似輝度になり、頭頂部の髪先が天井サンプリング領域に近接する条件）では、色差と肌色プライアによるヒューリスティック処理のため顔のハイライト部と右肩輪郭に部分的な抜け漏れが発生します（比較画像 4 コマ目左側参照）。**推奨用途：オフライン緊急対応、軽量ラフカットプレビュー、または単色シンプル背景。**
2. **ニューラルネットワークエンジン（`modnet_onnx`）の実力**：
   - **ワンクリック「人物背後の文字」（比較画像 2 コマ目）**：頭部の髪の毛先、両耳外縁、首元、シャツの襟元が鮮やかな黄色の `DIRECTCUT` 大見出しを隙間なく遮蔽しつつ、下部の `bold_outline` 中国語トーク字幕は最前面レイヤーに鮮明・高可読性で定着し、フリンジやジャギーは皆無。
   - **グリーンバック不要の背景差し替え（比較画像 3 コマ目＆4 コマ目右側）**：複雑な窓枠や本棚背景をクリーンに剥離し、晴天の海辺テラスへ合成後も髪の境界が自然で元の壁面の色被りがなく、パラメータ調整（`erode: 4`）により肩ラインのハイライト白縁もさらに引き締め可能。

---

## 3. 10.5s `1080p60` 事例映像書き出し＆デュアルプロジェクト互換性検証

MCP 経由で 3 幕構成の `1920×1080 @ 60fps` 完全デモプロジェクトを編成（`0–3.0s` 元素材 → `3.0–7.0s` `text_behind` + `blur_reveal` タイトル → `7.0–10.5s` `cutout` 海辺差し替え + `slice_split` タイトル、全編最前面中国語字幕付き）：

1. **デュアルプロジェクトファイル保存検証**：
   - `portrait_matte_case.dcut`：**`9,217 bytes`**（書き込み成功）
   - `portrait_matte_case.room`：**`9,217 bytes`**（`.dcut` とバイト単位の双方向ロスレス等価）
2. **書き出し前ヘルスチェック（`project_health_check`）**：
   - スコア：**`94`**（`errors: 0`、V2 幕間タイトル隙間に伴う通常の `TIMELINE_GAP` 通知 1 件のみ）。
3. **NVENC 1080p60 書き出し＆`ffprobe` 実測**：
   - エンコーダ：`h264_nvenc`（`quality: "high"`）、書き出し所要時間：**`7,103.9 ms`**、ファイルサイズ：**`7,582,550 bytes`**；
   - `ffprobe` ストリーム情報：`h264 (High)` / `yuv420p` / `bt709` / `1920x1080` / `60/1 fps` / `nb_frames = 630` / `duration = 10.500000s` / `bit_rate = 5,774,491 bps`。
4. **シングルパス書き出し QA＆コンタクトシート（`verify_export_qa` + `view_contact_sheet`）**：
   - `verify_export_qa`：`passed: true`、`sampled_frames = 126`、**`black_frames = 0`**、**`edge_safe_violations = 0`**、`cut_contact_sheet = 644×364 (2 pairs)`。総合スコア `70` は 3 幕すべてで静止した 2K 実写スチルを 2 秒超保持したために検出された想定内の `FREEZE_FRAMES` 通知 3 件（`0.25s–2.92s`、`3.42s–5.92s`、`7.00s–9.92s`）によるものです。
   - `view_contact_sheet` により 6 フレーム 3×2 コンタクトシートを生成し、目視にて 3 幕の切り替えリズムと字幕セーフエリア配置がすべて正確であることを確認しました。
