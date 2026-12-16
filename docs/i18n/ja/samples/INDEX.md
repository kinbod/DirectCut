> **言語 / Languages**: [English](../../en/samples/INDEX.md) · [简体中文](../../../../samples/INDEX.md) · **日本語** · [한국어](../../ko/samples/INDEX.md)

# DirectCut 内蔵デフォルトテスト素材 ＆ 5 大コミュニティ事例集インデックス（`samples/`）

本ディレクトリには、すぐに使える 2 種類のオープンソース内蔵アセット一式を収録しています：
1. **[`samples/media/`](../../../../samples/media/)（基本デモ素材パック・7 点）**：ローカル環境の **MiniMax H3-Image** および **MiniMax H3** でネイティブ生成された、初回起動時の体験・基本機能リグレッション検証用素材です（MEDIA パネルの **`Demo`** または **`+ Load Demo Media`** からワンクリック読込可能）。
2. **[`samples/cases/`](../../../../samples/cases/)（内蔵 5 大リアルコミュニティ事例集・25 ファイル・計 `9,933,046 B` / `9.47 MB`）**：Editroom コミュニティで高評価を得た実在ワークフローをもとに構築された軽量・高画質プロジェクトパックです。アプリ内の **Cases / 事例集** ダイアログからワンクリックで **「プロジェクトを開く」** または **「✨ AI 演出を再現」** を実行でき、MCP `#65 case_library` による完全自動呼び出しにも対応しています（[`apps/desktop/electron-builder.yml`](../../../../apps/desktop/electron-builder.yml) の `extraResources` にも同梱）。

---

## 一、基本デフォルト素材一覧（[`samples/media/`](../../../../samples/media/)）

| 番号 | ファイル名 | 種別 | 解像度 / 比率 | 生成エンジン | 主なテストシナリオ |
|---|---|---|---|---|---|
| 01 | `01_coastal_cafe_16x9.mp4` | 動画（音声付き） | `1280×720` (`16:9`) | H3-Image → MiniMax H3 (`turbo8` + `kj_sol`) | 16:9 メイントラック再生、Look / 3D LUT カラーグレーディング、トランジション、自然な波音アンビエンス |
| 02 | `02_sunny_street_portrait_9x16.mp4` | 動画（発話あり） | `720×1280` (`9:16`) | H3-Image → MiniMax H3 (`turbo8` + `kj_sol`) | 9:16 縦型原寸比 ＆ 16:9 ピラーボックス表示、ネイティブ英語セリフ、ボーカル分離、ダッキング |
| 03 | `03_golden_retriever_run_16x9.mp4` | 動画（高動態音声付き） | `1280×720` (`16:9`) | H3-Image → MiniMax H3 (`pih3_1_5_4step` + `kj_sol`) | 高速モーショントラッキング、7 次元 AI 品質スコアリング、Auto Edit 自動モンタージュ、スピードカーブ |
| 04 | `04_sunlit_coffee_desk_16x9.jpg` | 静止画 | `1920×1080` (`16:9`) | MiniMax H3-Image (`4MP`) | 静止画トラック配置、Ken Burns ズーム演出、Levels ヒストグラム、7 色域 Hue/Sat 調整 |
| 05 | `05_botanical_poster_2x3.jpg` | 静止画 | `1080×1620` (`2:3`) | MiniMax H3-Image (`4MP`) | 2:3 縦長画像の余白黒帯表示、角丸フェザーマスク、ピクチャーインピクチャー合成 |
| 06 | `06_greenscreen_host_1x1.jpg` | 静止画（純グリーンバック） | `1080×1080` (`1:1`) | MiniMax H3-Image (`4MP`, 4:4:4) | 1:1 スクエア比率検証、48³ Chroma Key グリーンバック合成、スピル抑制 |
| 07 | [`07_upbeat_124bpm_demo.m4a`](../../../../samples/media/07_upbeat_124bpm_demo.m4a) | 音声のみ | `48kHz Stereo` (`124 BPM`) | 決定論的合成ドラム＋エレピコード | STFT 124 BPM ビート検出、タイムライン波形表示、Auto Edit ビート同期、ダッキング、`-14 LUFS` 正規化（[`samples/cases/`](../../../../samples/cases/) 共用 BGM としても使用） |

---

## 二、内蔵 5 大コミュニティ事例集一覧（[`samples/cases/`](../../../../samples/cases/) · 25 ファイル · `9.47 MB`）

### 2.1 SSOT カタログ・テンプレート・サムネイル（11 ファイル）
- **SSOT カタログ**：[`samples/cases/catalog.json`](../../../../samples/cases/catalog.json)（`9,841 B`、`en / zh-CN / ja / fr / de / ko` の 6 言語タイトル・解説、`prompt`、`highlights`、`recommendedExport` を収録）
- **ハードコードパスゼロのプロジェクトテンプレート 5 種（[`samples/cases/templates/`](../../../../samples/cases/templates/) `*.room.json`）**：すべて `{{CASES_MEDIA}}` と `{{DEMO_MEDIA}}` プレースホルダーを使用し、実行時に C++ `McpEngine` と Electron メインプロセス `caseLibrary.ts` がローカル絶対パスへ動的解決します：
  1. [`case1_kiwi_vertical.room.json`](../../../../samples/cases/templates/case1_kiwi_vertical.room.json)（`10,042 B` · `1080×1920` 9:16 · 9 クリップ / 4 アセット · `6.80s` · `@KiwiCoderWu`）
  2. [`case2_kobin_kintsugi.room.json`](../../../../samples/cases/templates/case2_kobin_kintsugi.room.json)（`16,268 B` · `1920×1080` 16:9 · 11 クリップ / 5 アセット · `13.57s` · `@KobinFlow`）
  3. [`case3_birthday_montage.room.json`](../../../../samples/cases/templates/case3_birthday_montage.room.json)（`10,751 B` · `1920×1080` 16:9 · 8 クリップ / 4 アセット · `5.45s` · `@robbietilton`）
  4. [`case4_podcast_greenscreen.room.json`](../../../../samples/cases/templates/case4_podcast_greenscreen.room.json)（`9,742 B` · `1920×1080` 16:9 · 8 クリップ / 3 アセット · `10.77s` · `YouTube & Podcast`）
  5. [`case5_alpine_hdr_headless.room.json`](../../../../samples/cases/templates/case5_alpine_hdr_headless.room.json)（`5,784 B` · `1920×1080` 16:9 HDR · 4 クリップ / 2 アセット · `4.80s` · `Jarlan Perez`）
- **`480×270` 実写 JPEG サムネイル 5 枚（[`samples/cases/thumbs/`](../../../../samples/cases/thumbs/) `*.jpg`）**：
  - [`case1_kiwi_vertical.jpg`](../../../../samples/cases/thumbs/case1_kiwi_vertical.jpg)（`17,399 B`）、[`case2_kobin_kintsugi.jpg`](../../../../samples/cases/thumbs/case2_kobin_kintsugi.jpg)（`19,781 B`）、[`case3_birthday_montage.jpg`](../../../../samples/cases/thumbs/case3_birthday_montage.jpg)（`39,599 B`）、[`case4_podcast_greenscreen.jpg`](../../../../samples/cases/thumbs/case4_podcast_greenscreen.jpg)（`28,419 B`）、[`case5_alpine_hdr_headless.jpg`](../../../../samples/cases/thumbs/case5_alpine_hdr_headless.jpg)（`42,884 B`）

### 2.2 専用軽量 HD メディアパック（[`samples/cases/media/`](../../../../samples/cases/media/) · 14 ファイル）

| 対象事例 | ファイル名 | 仕様・エンコード詳細 | サイズ |
|---|---|---|---:|
| **Case 1** | `case1_game_slice_01_9x16.mp4` | `540×960` 縦画面ゲーム実機映像（H.264 CRF 24, `+faststart`, 48kHz AAC） | `1,145,604 B` |
| **Case 1** | `case1_game_slice_02_9x16.mp4` | `540×960` 縦画面コンボ演出クリップ（H.264 CRF 24, `+faststart`, 48kHz AAC） | `1,091,566 B` |
| **Case 1** | `case1_kiwi_vo_zh.m4a` | 躍動感のある中国語広告ナレーション（48kHz 128k AAC） | `91,926 B` |
| **Case 2** | `case2_kintsugi_gold_16x9.mp4` | `960×540` 24K 液体金継ぎ茶碗（H.264 CRF 23, `+faststart`） | `453,717 B` |
| **Case 2** | `case2_watch_gears_16x9.mp4` | `960×540` 懐中時計の真鍮歯車（`0.45×` SpeedRamp 用、H.264 CRF 23） | `1,061,657 B` |
| **Case 2** | `case2_gold_foil_16x9.mp4` | `960×540` 黒ベルベット＆金箔質感ショット（H.264 CRF 23） | `737,140 B` |
| **Case 2** | `case2_kintsugi_frame_overlay.png` | 無劣化 `1920×1080` RGBA 透過 2.39:1 黒金シネマスコープ枠 | `19,499 B` |
| **Case 3** | `case3_birthday-party_cake_throw_16x9.mp4` | `960×540` イチゴケーキ投げシーン（`0.55×` スロー＆ズーム用、H.264 CRF 24） | `1,015,690 B` |
| **Case 3** | `case3_birthday-party_candles_16x9.mp4` | `960×540` 誕生日キャンドル吹き消しショット（H.264 CRF 24） | `636,320 B` |
| **Case 3** | `case3_party_toast_16x9.mp4` | `960×540` 友人同士の乾杯ショット（H.264 CRF 24） | `715,544 B` |
| **Case 4** | `case4_greenscreen_host_voiced_16x9.mp4` | `960×540` 均一グリーンバック配信者（純粋クロマエッジ保持の CRF 21＋48kHz 原音） | `1,059,425 B` |
| **Case 4** | `case4_greenscreen_host_voiced_16x9.srt` | 付属英語サイドカー字幕（`captionFixes` 実演用の誤字を含む） | `298 B` |
| **Case 4** | `case4_podcast_studio_bg_16x9.jpg` | `1920×1080` 陽光あふれるオーク材ポッドキャストスタジオ背景（JPEG Q86） | `245,860 B` |
| **Case 5** | `case5_hdr_alpine_sunset_16x9.mp4` | `1280×720` アルプス紅金夕焼け HDR 空撮（CRF 22） | `1,448,290 B` |

> 共用の 124 BPM BGM トラックは [`samples/media/07_upbeat_124bpm_demo.m4a`](../../../../samples/media/07_upbeat_124bpm_demo.m4a) を重複なく再利用しています。全パック合計 **25 ファイル、`9,933,046 B`（`9.47 MB <= 10 MB`）**。

---

## 三、デュアルトラック・プロンプトアーカイブ（[`samples/prompts/`](../../../../samples/prompts/)）

- [`samples/prompts/raw/`](../../../../samples/prompts/raw/)：元の中国語要件メモ
- [`samples/prompts/expanded_h3/`](../../../../samples/prompts/expanded_h3/)：H3-Image 4MP 単一段落英語プロンプト
- [`samples/prompts/video_h3/`](../../../../samples/prompts/video_h3/)：`h3_director_cli.py lint`（0 errors, 0 warnings）検証済みの MiniMax H3 `I2VA` 3 部構成マルチモーダル動画プロンプト
- [`samples/prompts/prompt_pairs.json`](../../../../samples/prompts/prompt_pairs.json)：画像デュアルトラック生成メタデータ索引
