<div align="center">

<img src="apps/desktop/build/icon.png" alt="DirectCut Logo" width="108" />

# DirectCut

**オープンソース・ローカルファーストの AI ネイティブ動画編集スタジオ —— C++20 & WebGPU 4K 135 FPS（キャッシュ時 363.9 FPS）リアルタイム合成、全機能 89/89 MCP 制御、CapCut 風 4 ゾーンスタジオ、サブスク不要、`.room` プロジェクト 100% 双方向互換。**

[![Release v1.5.0](https://img.shields.io/badge/Release-v1.5.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![Windows x64](https://img.shields.io/badge/Download-Windows%20x64-0078d6?style=for-the-badge&logo=windows)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![MCP Tools 89/89](https://img.shields.io/badge/MCP%20Tools-89%2F89%20(100%25)-10b981?style=for-the-badge)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![4K GPU 135 FPS](https://img.shields.io/badge/4K%20GPU-135.2%20FPS-8b5cf6?style=for-the-badge)](#benchmarks-ja)
[![License GPLv3 OR Commercial](https://img.shields.io/badge/License-GPLv3%20%2F%20Commercial-3b82f6?style=for-the-badge)](LICENSE)

[![Cross-Platform CI](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml/badge.svg)](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml)

[v1.5.0 をダウンロード](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) ·
[AI 編集デモ](#demo-ja) ·
[30 秒セットアップ](#quickstart-ja) ·
[AI Agent ガイド](docs/i18n/ja/AI_AGENT_GUIDE.md) ·
[主な機能](#capabilities-ja) ·
[ベンチマーク](#benchmarks-ja) ·
[FAQ](#faq-ja) ·
[English](README.md) ·
[简体中文](README.zh-CN.md) ·
[한국어](README.ko.md)

<br />

<img src="docs/assets/hero-workspace.jpg" alt="DirectCut v1.5.0 CapCut 風 4 ゾーンスタジオ —— 常設 7 カテゴリ素材ドック、リアルタイム WebGPU プレビュー、5 タブ属性インスペクタ、マルチタイムライン、89 ツール MCP ステータス" width="100%" />

<sub><em>CapCut 風 4 ゾーンワークスペース：30fps ホバーライブカード付き 7 カテゴリ素材ドック、WebGPU ゼロコピー合成プレビュー、5 タブ属性パネル、フレーム単位マグネティック・マルチタイムライン、89 ツール MCP 制御プレーンがすべてローカル上で動作します。</em></sub>

</div>

---

<a id="why-ja"></a>

## ✨ なぜ DirectCut なのか？

既存の AI 動画ツールの多くは、高額な月額課金と引き換えに素材をクラウドへアップロードさせるか、従来型ソフトの隅に「カット程度しかできないチャット欄」を載せただけにとどまっています。**DirectCut はその構造を根本から刷新します**。ハードウェアアクセラレーションを備えた **C++20 + `wgpu-native` + FFmpeg 9.1 LGPL** ベースの本格ノンリニア動画編集ソフトであり、初日から **すべての編集機能を AI エージェントが安全かつ正確に制御できるよう** 設計されています。

- 🤖 **100% 全ソフトウェア MCP 制御（`89 / 89` ツール + OS ネイティブ対話対応）**：フレーム精密マグネティック編集、クリップ結合（`merge_clips`）、単一プロジェクト内マルチタイムライン管理（`manage_timelines`）、112 種の WGSL リアルタイム FX・トランジション・ルック、8 種の GPU ブレンドモード＆水平・垂直反転、DirectWrite カラー絵文字・15 言語プリセット、28 種の汎用クリップモーション、8 種の 2D SDF シェイプ、30 種の CC0 オフライン AI オーディオ素材、ベジェキーフレーム、マルチカム同期切替、台本・字幕連動まで Streamable HTTP（`/mcp`）および stdio（`directcut-cli --mcp`）で完全公開しています。
- ⚡ **C++20 + WebGPU 4K 135 FPS ＆ オフライン音声字幕同期**：プロセス内 **`sherpa-onnx` C-API**（`SenseVoice-Small INT8` + `Silero-VAD v5`）と PCM オンセット吸着・過密防止動的字幕、デュアルステージングリング（4K 3 レイヤー **`7.40 ms / 135.19 fps`**）、常駐ソーステクスチャキャッシュ（**`2.75 ms / 363.89 fps`**、**`2.69×` 高速化**）、SPSC 書き出し（1080p 静的 **`351.98 fps`**）を実現。
- 🛡️ **サンドボックス試編集（`?draft=`）＆ アトミックロールバック**：AI は隔離された `?draft=` タイムライン上で Ghost Clips アニメーションとともに編集案を組み、ユーザーがスペースキーで再生確認してから「確定」またはワンクリックで「破棄（ロールバック）」できます（200 ステップのアンドゥ・スナップショット対応）。
- 🔄 **`.room` ＆ `.dcut` 100% ロスレス相互運用**：標準 `.room` プロジェクト（[robbietilton/Editroom](https://github.com/robbietilton/Editroom) 互換）とネイティブ `.dcut` プロジェクトをシームレスに双方向読み書きでき、拡張機能未使用時は不要なフィールド汚染を一切出しません。

| 比較項目 | クラウド AI 動画 SaaS | 従来のデスクトップ NLE | **DirectCut `v1.5.0`** |
|---|---|---|---|
| **コスト・プライバシー** | 月額課金・素材をクラウド送信 | 買切りまたはサブスク・ローカル | **GPLv3 オープンソース・100% ローカル完結** |
| **AI 制御の深さ** | ブラックボックス生成・微調整困難 | API なし / 限定プラグインのみ | **89 / 89 ネイティブ MCP + OS GUI + `?draft=`** |
| **プレビュー・書き出し** | クラウドキュー待ち | 高速 GPU・閉鎖的な SDK | **C++20 + WebGPU（4K `135.2 fps`・キャッシュ `363.9 fps`）+ NVENC** |
| **音声・台本編集** | トーキングヘッド特化中心 | 有料拡張や硬直的な仕様 | **`sherpa-onnx` + 過密防止動的字幕 + `timeline.md`** |
| **プロジェクト可搬性** | ベンダーロックイン | 独自バイナリ形式 | **ロスレス `.room` + `.dcut` + FCPXML 1.10** |

---

<a id="demo-ja"></a>

## 🎬 リアルタイム AI 自動編集デモ

外部 AI エージェントが **Streamable HTTP MCP** 経由で DirectCut に接続し、マルチトラックタイムライン上へ Ghost Clips アニメーション付きでクリップを配置、トランジションと円形ピクチャインピクチャ（PiP）を構成し、`?draft=` サンドボックス内で **96 ステップの編集操作** をリアルタイム適用する様子です：

<div align="center">

<img src="docs/assets/demo-mcp-live.gif" alt="DirectCut リアルタイム AI MCP 編集デモ —— マルチエージェントによる Ghost Clips 配置、トランジション、PiP レイアウトとドラフト確認" width="96%" />

</div>

**接続後すぐに AI エージェントへ指示できること：**

> *「撮影フォルダ内の素材を読み込み、Silero-VAD で発話区間を検出して無音・言い淀みをカットし、ドラフト内の V1/A1 に 60 秒のハイライト粗編集を組んで。」*

> *「シーケンスを 9:16 縦型にリフレームし、`18×32` 顔回避セーフゾーンを有効化、バイラルカプセル字幕プリセットを適用して、カット確認用のコンタクトシートを書き出して。」*

> *「メインクリップに Film Print ルックと軽微な Handheld Shake WGSL エフェクトを適用し、音声を `-14 LUFS`（`-1.0 dBTP` リミッター）に正規化、Export QA を通してから 1080p NVENC MP4 で書き出して。」*

> *「3 カメラの音声相互相関でマルチカムグループを同期し、音ズレなしでビートに合わせてカメラアングルを切り替えて。」*

---

<a id="quickstart-ja"></a>

## 🚀 クイックスタート：ダウンロード＆30 秒で AI 連携

### 1. DirectCut `v1.5.0` をダウンロード（Windows x64）

Python 環境、手動の FFmpeg 導入、コンパイラは一切不要です。動的リンクされた **FFmpeg 9.1（LGPL v3.0）**、`wgpu_native.dll`、WGSL シェーダー、30 種のオフライン CC0 オーディオ素材、`directcut-cli.exe` がすべて同梱されています。

| パッケージ | おすすめ用途 | ダウンロード |
|---|---|---|
| **Windows x64 インストーラー（NSIS Setup）** | 通常のデスクトップ利用、スタートメニュー登録、`.room` / `.dcut` 関連付け | [**`DirectCut-1.5.0-win-x64-setup.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |
| **Windows x64 ポータブル版（Portable）** | インストール不要の単一実行ファイル（USB や検証環境向け） | [**`DirectCut-1.5.0-win-x64-portable.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |
| **チェックサム＆更新メタデータ** | バイナリ整合性検証用（`SHA256SUMS.txt`、`latest.yml`、`appcast.xml`） | [**リリースアセット一覧を見る**](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0) |

> **未署名ビルドに関するご注意：** `v1.5.0` の Windows バイナリは現在 `--unsigned`（コード署名なし）でビルドされています。初回起動時に Windows SmartScreen が表示された場合は、`SHA256SUMS.txt` と SHA-256 ハッシュを照合のうえ **詳細情報 → 実行** を選択してください。macOS（`dmg`/`zip`）および Linux（`AppImage`/`deb`）向けワークフローも [ci-cross-platform.yml](.github/workflows/ci-cross-platform.yml) に用意されており、ソースからビルド可能です。

### 2. 30 秒で AI エージェントを接続する

DirectCut デスクトップを起動すると、DNS リバインディング保護付きのローカルループバック MCP サーバーが自動起動します。アプリ内のワンクリック連携モーダルから **Claude Code、Codex CLI、Claude Desktop、Cursor、Antigravity、Windsurf** へ即座に登録できます。

**方式 A — Streamable HTTP MCP（デスクトップ画面・アニメーション連動）**

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

**方式 B — ヘッドレス Stdio ブリッジ（`directcut-cli --mcp`）**

```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "cursor"]
    }
  }
}
```

**方式 C — 公式クロスエージェント Skill（`directcut-editor`）**

**Antigravity、Claude Code、Codex CLI、Cursor** に [skills/directcut-editor/SKILL.md](skills/directcut-editor/SKILL.md) を組み込むと、**89 ツール MCP カタログ**、4 つの実践レシピ、ハマりどころ対策、定量＋視覚の **デュアルレビュー検品 SOP**、および依存ゼロの Node 22 検証スクリプト（`check_directcut_mcp.mjs` / `dual_review_runner.mjs`）を即座に利用できます。

---

<a id="capabilities-ja"></a>

## 🎨 主な機能とビジュアルギャラリー

<div align="center">

<img src="docs/assets/features-showcase.jpg" alt="DirectCut 機能ショーケース —— マルチエージェント Ghost Clips、5 タブ GPU ビジュアルギャラリー（18 FX / 16 トランジション / 14 ルック / 8 レイアウト / 12 テキストアニメーション）、多層 PiP＆字幕、9:16 Auto-Reframe" width="100%" />

<sub><em>左上から時計回り：マルチエージェント Ghost Clips タイムライン構成 · 5 タブ GPU ビジュアルギャラリー · 9:16 Auto-Reframe ＆ 顔回避セーフゾーン · 多層 PiP ＆ 比較オーバーレイ。</em></sub>

<br /><br />

<img src="docs/assets/text-animations-12-grid.jpg" alt="DirectCut 12 種のプロ向けテキストアニメーション実機レンダリング —— Mask Reveal, Blur Reveal, Tracking Expand, Bounce Drop, Rapid Zoom, Highlight Underline, Char Stagger, Wave Motion, Outline Fill, Cross Slide, Slice Split, Width Morph" width="100%" />

<sub><em>ネイティブ C++20 + `h264_nvenc` 1080p60 書き出しによる全 12 種の内蔵プロフェッショナル・テキストアニメーション（4 カテゴリ × 3：Entrance / Impact / Stylish / Transition）。</em></sub>

<br /><br />

<img src="docs/assets/portrait-matte-showcase.jpg" alt="DirectCut AI 人物切り抜き & 文字背面配置（Text Behind Person）ショーケース —— グリーンバック不要の自然光実写、人物背面タイトル合成、MODNet ONNX 背景差し替え、ガイドフィルタフォールバックとの A/B 比較" width="100%" />

<sub><em>グリーンバック不要 2K 実写テスト：ワンクリック文字背面配置 <code>text_behind</code>（人物前面＋最前面字幕）、オンデマンド 25 MB Apache-2.0 <code>MODNet ONNX</code> による背景差し替え（<code>cutout</code>）、およびゼロ依存 C++20 ガイドフィルタとの A/B 比較。</em></sub>

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🎞️ フレーム精密マルチタイムライン・GPU ブレンド・DirectWrite タイトル
- **フレーム単位の精密編集・マグネティック連動・クリップ結合（`merge_clips`）**：フレーム境界クオンタイズにより**プレビューと書き出しが完全一致**。マグネティックタイムラインとオーバーレイ/字幕の自動追従、隣接クリップ結合（`merge_clips`）に対応
- **単一プロジェクト内マルチタイムライン（`manage_timelines`）＆ 8 種 GPU ブレンド・上下左右反転**：1 つのプロジェクト内に複数の編集シーケンスタブを保持・切替可能。8 種のリアルタイム WGSL ブレンドモードと水平/垂直反転（`flipH` / `flipV`）を搭載
- **DirectWrite + Direct2D カラー絵文字・15 言語プリセット・角丸背景＆シェイプ詳細制御**：Windows ネイティブ DirectWrite によるカラー絵文字、日本語・中国語・アラビア語・ヒンディー語・タイ語など **15 言語プリセット＋RTL（BiDi）**、角丸タイトル背景（`TextBackground`）、および星形/グラデーション/輪郭線/ドロップシャドウの 2D SDF シェイプ（`manage_shape`）
- **CapCut 風 4 ゾーンスタジオ ＆ 112 種の WGSL カタログ（`44 + 32 + 36`）**：7 カテゴリ素材ドック＋5 タブインスペクタ＋**30fps ホバープレビュー**、44 種ポスト FX、32 種独立 **`Transition` クリップ**、36 種フィルムルック、28 種モーション（`set_clip_motion`）
- **19 種字幕・12 種プロテキストアニメーション ＆ 9 プロパティベジェ**：`de Casteljau` 分割、**FlexCrop / 8 種レイアウト**、**Auto-Reframe**、**`18×32` 顔回避セーフゾーン**、**NCC トラッキング**、**マルチカム同期**、**`Y` キー Slip**

</td>
<td width="50%" valign="top">

### 🔊 放送品質オーディオ・30 種 AI 音源・FFmpeg 9.1 書き出し
- **30 種の内蔵 CC0 オフライン AI オーディオ素材（`sound_library`）**：ビルド時 SHA-256 検証済みのロイヤリティフリー BGM ＆ SFX をローカル同梱し、即時試聴・ミックス挿入可能
- **ハードウェアエンコード（NVENC / HEVC）**：10-bit **HLG / PQ HDR**、Apple **ProRes 422 HQ / 4444**、24-bit WAV、FCPXML 1.10、`.srt` / `.vtt`
- **`ffmpeg_filter` パイプライン**：ネイティブ `libavfilter` グラフ検証、ピクセルスロット PiP 配置、`libass` 字幕焼き込み、トゥルーピーク `alimiter`（`<= -1.3 dBTP`）
- **`miniaudio` マスタークロック**：WASAPI / CoreAudio / PipeWire ロックフリーミキサー、オートダッキング（`duckUnder`）、**ITU-R BS.1770-4** ラウドネス正規化（`-14 LUFS`）、WSOLA ピッチ維持倍速、2 段階 **MMSE-LSA 音声強調**
- **3-in-1 ビデオスコープ**：64-bin PMF ヒストグラム、RGB パレード、ウェーブフォーム（12 色相・色被り診断付き）

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧠 ローカル AI・台本＆文字起こし連動編集
- **動的 ONNX Runtime（C API v28）**：**Silero-VAD**、`YuNet` 顔検出、`CLIP ViT-B/32`、Aesthetic MLP、**MODNet** 人物切り抜きを含む 9 種のローカルモデルを統一管理（SHA-256 検証・SSRF 保護・独立ライセンス表示付き）
- **グリーンバック不要の AI 人物切り抜き＆文字背面（Text Behind）**：`portrait_matte`（`cutout` / `text_behind`）で人物を自動抽出し、トラック複製なしでタイトル文字や 12 種のテキストアニメーションを人物の背後へワンクリック配置
- **宣言的 `timeline.md`（`script_edit`）**：Markdown を編集する感覚でタイムライン構成を変更でき、ハッシュによる陳腐化/改ざん防止のうえで映像・音声へ同期適用
- **単語単位の文字起こし編集（`transcript_edit`）**：フィラー語、長い間合い、無音区間を映像・音声連動で自動カット
- **デュアルレビュー視覚検品ループ**：`verify_export_qa` で黒画/フリーズ/`>4.2s` 静的カット/白飛び/字幕 Y 跳ね上がりを検知して構造化 `repair_patches` を出力し、`view_contact_sheet`（`review_36` / `review_108` 分割シート直スキャン）と `?draft=` サンドボックスで修正完遂

</td>
<td width="50%" valign="top">

### 🔒 形式的インバリアント＆プロパティベーステスト
- **12 項目の形式的システム不変条件**：アンドゥ/リドゥの資産隔離、ロックトラックの重複解決、フリーズフレーム静的修飾子保持、FlexCrop 境界処理、SpeedRamp 積分単調性、`de Casteljau` 分割精度を明文化
- **決定的 PRNG プロパティテスト**：C++20 スイート（10 種の `PROP.*`、各 150–400 回ランダム試験）＋ TypeScript スイート（6 種、各 150–300 回）
- **ゼロアロケーション高速パス**：$O(\log N)$ 二分探索によるタイムライン・字幕参照 ＋ 単調増加 `localSyncSeqRef` ガードでレンダラーの古いスナップショット逆流を完全防止

</td>
</tr>
</table>

<details>
<summary><b>🧰 全 89 個の MCP ツール一覧（自動 E2E ゲートで 100% カバレッジ検証済み）</b></summary>

| カテゴリ | ツール名 | 数 |
|---|---|---:|
| **メディア管理・AI 解析** | `list_media`, `import_media`, `download_media`, `analyze_media`, `get_transcript`, `look_at_media`, `note_media`, `search_media`, `organize_media`, `relink_media`, `transcribe_media`, `model_manager` | 12 |
| **タイムライン・マルチタイムライン・シェイプ・台本** | `get_project`, `add_clip`, `add_title`, `manage_shape`, `move_clip`, `trim_clip`, `split_clip`, `merge_clips`, `delete_clips`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `add_track`, `set_track`, `delete_track`, `add_solid`, `set_solid_color`, `close_gaps`, `set_in_out`, `set_marker`, `delete_markers`, `set_sequence`, `manage_timelines`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `multicam_edit`, `manage_transition_clip` | 29 |
| **FX・モーション・カラー・構図** | `set_speed`, `set_speed_ramp`, `set_captions`, `import_export_captions`, `set_grade`, `list_looks`, `set_effects`, `set_transform`, `set_transition`, `set_title_style`, `set_clip_motion`, `copy_attributes`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter` | 17 |
| **オーディオ・音源ライブラリ・書き出し** | `set_audio`, `sound_library`, `remove_silences`, `measure_loudness`, `get_frame`, `get_histogram`, `get_scopes`, `view_contact_sheet`, `export`, `export_status`, `verify_export_qa` | 11 |
| **ディレクター・サンドボックス・UI 制御** | `auto_edit`, `magic_director`, `batch_edit`, `draft_session`, `history`, `playback`, `new_project`, `open_project`, `save_project`, `load_demo_media`, `remove_media`, `project_health_check`, `case_library`, `manage_versions`, `set_ui_state`, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater` | 20 |

<sub>`12 + 29 + 17 + 11 + 20 = 89` の全ツール（`native/mcp/src/mcp_schemas.cpp` 定義）は、`pnpm test:mcp` および `pnpm test:mcp:full` 実行時に必ず `called=89/89 missing=none` で全数テストされます。</sub>

</details>

---

## 🏗️ システムアーキテクチャ

```mermaid
flowchart LR
    Agent["AI エージェント (Claude / Codex / Cursor / Antigravity)"] <-->|"Streamable HTTP /mcp または --mcp stdio"| MCP["89 ツール MCP 制御プレーン + ?draft= サンドボックス"]
    MCP <-->|"Node-API v8 (directcut_core.node)"| Desktop["Electron 35 + React 19 UI (CapCut 4 ゾーン + マルチタイムライン + WebGL2 PBO)"]
    MCP --> Core["C++20 コアエンジン (.room / .dcut / フレーム精密マグネティック / Undo / Script)"]
    Core --> GPU["wgpu-native WGSL GPU (8 ブレンド + 112 FX + DirectWrite テキスト)"]
    Core --> Media["FFmpeg 9.1 LGPL v3.0 (D3D11VA / NVENC / ProRes / libavfilter / libass)"]
    Core --> Audio["miniaudio マスタークロック (WASAPI / BS.1770-4 / 30 種 CC0 音源)"]
    Core --> AI["動的 ONNX & sherpa-onnx C-API (SenseVoice / Silero-VAD / MODNet / YuNet / CLIP)"]
```

---

<a id="benchmarks-ja"></a>

## 📊 検証済み `v1.5.0` パフォーマンスベンチマーク＆品質ゲート

Windows 11 x64（`NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / NVENC]`）での実測値：

| # | ゲート / ベンチマーク | コマンド | 検証結果 | 状態 |
|---:|---|---|---|---|
| 1 | **4K 3 レイヤー GPU 合成** | `pnpm bench` | 常駐テクスチャキャッシュ：**`2.75 ms / 363.89 fps`**（`2.69×` 高速化）；Staging Ring：**`7.40 ms / 135.19 fps`**；基礎 3 層 **`11.36 ms / 88.02 fps`**；4K 32³ LUT **`7.96 ms / 125.59 fps`** | **PASS** |
| 2 | **1080p SPSC 並列書き出し** | `pnpm bench` | 静的ファーストパス：**`351.98 fps`**（`426.17 ms` / 150f）；動的 + 32³ LUT：**`112.18 fps`**（`1337.09 ms`，`h264_nvenc`）；12fps mmap 逆再生：**`1417.48 fps`**（`0.71 ms`） | **PASS** |
| 3 | **C++20 ヘッドレスセルフテスト** | `pnpm selftest` | **299 / 299 passed, 0 failed**（`WAVE4`、`10 PROP.*`、`ASR_V1_2.*`、`sherpa-onnx 1.13.8`、`TEXT_ANIM.*`、`PORTRAIT_MATTE.*`、`DUAL_REVIEW.*` 含む） | **PASS** |
| 4 | **カラーカード ＆ HDR10 往復** | `pnpm format-check` | Film print 32³ LUT `MAE = 0.3093`, `max_abs_err = 1/255`；H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ | **PASS** |
| 5 | **デスクトップ単体＆型検証** | `pnpm test:unit && pnpm typecheck && pnpm build` | **74 / 74 passed, 0 failed**（`skipped = 0`）· **0 TS errors** · Vite ビルド `1.06s` | **PASS** |
| 6 | **実 HTTP MCP E2E（89/89）** | `pnpm test:mcp:full` | **95 / 95 passed**（`30.39s`、**`called=89/89 missing=none`**）+ NVENC 720p / 9:16 書き出し・セキュリティ検証 | **PASS** |
| 7 | **CDP クリック級デスクトップ UI** | `pnpm test:ui` | **17 / 17 passed**（`249.68s`）；`blendOpts=8`、H/V 反転、マルチタイムライン（`tabs=2`）検証（**0 エラー**） | **PASS** |
| 8 | **リリースの検証＆パッケージ** | `pnpm release:dry-run` / `pnpm dist:win` | **`DRY-RUN OK (v1.5.0)`** · Setup `163.55 MiB` + Portable `147.79 MiB` + `SHA256SUMS.txt` | **PASS** |

---

<details>
<summary><b>🛠️ ソースからのビルドとパッケージング（Windows 10/11）</b></summary>

### 動作要件
- Windows 10/11 x64（Visual Studio 2022+ MSVC C++20、CMake 3.24+）
- Node.js 22+ ＆ `pnpm` 10+

```powershell
# 1. ネイティブ依存ライブラリ取得（wgpu-native, FFmpeg 9.1 LGPL v3.0, miniaudio, nlohmann/json）
pwsh -File scripts/fetch-deps.ps1

# 2. JS 依存インストール ＆ ネイティブ CLI / Node-API アドオンを直列ビルド
pnpm install
pnpm build:native
pnpm build:addon

# 3. デュアルトラック品質ゲートを全数実行
pnpm selftest
pnpm format-check
pnpm bench
pnpm test:unit && pnpm typecheck && pnpm build
pnpm release:dry-run
pnpm test:mcp:full
pnpm test:ui

# 4. デスクトップ起動、または ./dist/ へインストーラーをビルド
.\start-directcut.bat
# または：
pnpm dev
# インストーラー生成：
npx --yes electron-builder --config electron-builder.yml --projectDir apps/desktop --win nsis portable --x64 --publish never "--c.electronDist=node_modules/electron/dist"
```

</details>

---

<a id="faq-ja"></a>

## ❓ よくある質問（FAQ）

<details>
<summary><b>1. 既存の `.room` プロジェクトは 100% 互換のまま行き来できますか？</b></summary>
はい。DirectCut は標準 `.room` ファイルの読み書きに完全対応しており、旧プロジェクトを壊しません。`v1.5.0` で追加されたフィールド（WGSL エフェクトスタック、ベジェキーフレーム、FlexCrop、マルチカム、`clipMotion`、2D SDF シェイプ、独立トランジションクリップ、`textAnimation`、`portraitMatte`、`maxCharsPerLine`、Hex マーカー色、`frameQuantize` / `magneticTimeline` / `linkage`、マルチタイムライン `timelines`、`blendMode` / `flipH` / `flipV`、`TextBackground`、`writingDirection` 等）はスパース保存され、未使用時は一切出力されません（C++ `--selftest` と Node プロパティテストの双方で往復検証済み）。
</details>

<details>
<summary><b>2. 動画素材がクラウドへアップロードされたり、API キーが必須になったりしますか？</b></summary>
いいえ。タイムライン再生、GPU シェーダー、波形解析、Silero-VAD、Whisper/ONNX 推論、ラウドネス正規化、NVENC/ProRes 書き出しはすべてローカル PC 上で完結します。普段お使いの AI クライアント（Claude Code、Codex、Cursor 等）をローカルループバック MCP で接続するか、外部モデルなしのローカル決定論パスのみで動作させることができます。
</details>

<details>
<summary><b>3. AI エージェントがタイムラインを意図しない形に編集してしまった場合は？</b></summary>
DirectCut は三段階の安全機構を備えています：隔離された `?draft=` サンドボックス（Ghost Clips リアルタイムプレビューと確定バー付き）、検証失敗時の `batch_edit` 自動アトミックロールバック、名前付きマイルストーン・スナップショット（`manage_versions`）、および 200 ステップの完全なアンドゥ/リドゥ履歴。
</details>

<details>
<summary><b>4. Windows 初回起動時に SmartScreen 警告が出るのはなぜですか？</b></summary>
`v1.5.0` の Windows インストーラーは現在、商用 EV コード署名証明書を用いない `--unsigned` 形式でリリースされているためです。各リリースには `SHA256SUMS.txt`、`latest.yml`、`appcast.xml` が同梱されているため、ハッシュ確認後に **詳細情報 → 実行** で安心して起動できます。
</details>

<details>
<summary><b>5. DirectCut 本体、FFmpeg、ローカル AI モデルのライセンスはどう分かれていますか？</b></summary>
DirectCut 本体は **GNU GPL v3.0 or later**（[LICENSE](LICENSE) 原文）と **商用デュアルライセンス**（[COMMERCIAL_LICENSE.ja.md](COMMERCIAL_LICENSE.ja.md) · [CLA.ja.md](CLA.ja.md) · [TRADEMARKS.ja.md](TRADEMARKS.ja.md)）の併用です。DirectCut で編集・書き出した動画成果物の権利は 100% ユーザーに帰属し、外部 AI エージェントからのプロセス間 MCP 接続によって外部コードに GPL が伝播することもありません（クローズドソース商用・OEM 再配布や App Store 配信等のみ商用ライセンスが必要です）。FFmpeg 9.1 は純粋な **GNU LGPL v3.0** 共有ライブラリ（`avcodec-63.dll` 等、`--enable-gpl` / `libx264` / `libx265` 非同梱）として `app.asar` 外の `resources/native/` に動的リンク配置されています。任意のローカル AI モデル重みはインストーラーに同梱せずユーザーがオンデマンドでダウンロードする構成であり、各モデル固有の上流ライセンスに従います（[THIRD_PARTY_NOTICES.ja.md](THIRD_PARTY_NOTICES.ja.md)）。
</details>

---

## 📄 ライセンス・ドキュメント・クレジット

- **著者**：**方知微 (Fang Zhiwei)**（[`@superfang119`](https://x.com/superfang119)）
- **デュアルライセンス・ガバナンス**：**GPL-3.0-or-later OR Commercial** — [LICENSE](LICENSE)（英語原文）、[COMMERCIAL_LICENSE.ja.md](COMMERCIAL_LICENSE.ja.md)、[CLA.ja.md](CLA.ja.md)、[TRADEMARKS.ja.md](TRADEMARKS.ja.md)、[THIRD_PARTY_NOTICES.ja.md](THIRD_PARTY_NOTICES.ja.md)、[CONTRIBUTING.ja.md](CONTRIBUTING.ja.md) をご参照ください。FFmpeg 9.1 共有ライブラリは `app.asar` 外に GNU LGPL v3.0 で動的リンクされています。
- **エンジニアリング文書（4 言語同期）**：設計書・検証レポート・形式証明ノートは [docs/i18n/ja/INDEX.md](docs/i18n/ja/INDEX.md) に整理されています（**[AI Agent ガイド（89 MCP ツール）](docs/i18n/ja/AI_AGENT_GUIDE.md)**、**[公式 `directcut-editor` Agent Skill](skills/directcut-editor/SKILL.md)**、[Wave 4 設計書（中国語原本）](docs/模块设计/10-DirectCut-Wave4帧精确磁性多时间线混合模式与DirectWrite排版架构设计.md)、[Wave 4 全ゲート 89 ツール実機検証報告（中国語原本）](docs/测试/28-DirectCut-Wave4全栈7大门禁与89工具100%覆盖验收报告.md)、[MCP 連携＆回避ガイド](docs/i18n/ja/guides/04-mcp-83-tools-agent-guide.md)、**[人物切り抜き＆文字背面配置 実践ガイド](docs/i18n/ja/guides/05-portrait-matte-text-behind-guide.md)**、**[デュアルレビュー視覚検品ガイド](docs/i18n/ja/guides/06-dual-review-visual-qa-guide.md)**、**[デュアルレビュー実機検品報告](docs/i18n/ja/reports/07-dual-review-qa-verification-report.md)**、**[人物切り抜き 実機ベンチマーク報告](docs/i18n/ja/reports/06-portrait-matte-benchmark-report.md)**、[4 段階深層最適化総括](docs/i18n/ja/reports/01-four-phase-engineering-summary.md)、[12 種テキストアニメーション設計](docs/i18n/ja/reports/02-12-pro-text-animations-architecture.md)、[12 種アニメーション検証＆1080p60 報告](docs/i18n/ja/reports/05-12-pro-text-animations-verification.md)、[形式不変条件＆プロパティテスト報告](docs/i18n/ja/reports/03-formal-invariants-and-property-tests.md)、[ホットパスベンチマーク報告](docs/i18n/ja/reports/04-hotpath-performance-benchmarks.md)）。
- **謝辞**：`.room` 単一ファイル編集パラダイムの先駆者である [robbietilton/Editroom](https://github.com/robbietilton/Editroom)（MIT License）に深く感謝いたします。

<div align="center">

<br />

**DirectCut が編集作業の時間を大幅に節約し、ローカル AI 動画ワークフローの可能性を広げたなら、ぜひリポジトリに ⭐ Star をお願いします！**

[![Download v1.5.0](https://img.shields.io/badge/Get%20DirectCut%20v1.5.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v1.5.0)
[![English README](https://img.shields.io/badge/Read-English%20README-3b82f6?style=for-the-badge)](README.md)
[![简体中文 README](https://img.shields.io/badge/阅读-简体中文说明-10b981?style=for-the-badge)](README.zh-CN.md)
[![한국어 README](https://img.shields.io/badge/읽기-한국어%20README-ec4899?style=for-the-badge)](README.ko.md)

</div>
