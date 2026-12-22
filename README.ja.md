<div align="center">

<img src="apps/desktop/build/icon.png" alt="DirectCut Logo" width="108" />

# DirectCut

**オープンソース・ローカルファーストの一体型 AI 映像制作・専用音楽スタジオ ＆ 4K60 ノンリニア編集単一アプリ —— 7 ステージ統合ワークベンチ（`Ctrl+1–7`）、エキストラ配役スタジオ（`#147` · 28 カテゴリ・16MP `2×6`/`1×6+1×6` リアル人物シート・`M4` ガード・`PSNR=∞` ロスレス単セル差し替え）、ドラムアタック吸着カット（`#27 beat_onset_cut`）＆工業配信パック（`#148` · ブラインド審査・縦書き題箋・クリーン/署名デュアル書き出し・3 比率カバー）、専用音楽制作ページ（明朝歌本キャンバス・AI 作詞＆韻律推敲・定番 8 コード進行 Web Audio 試聴・回転レコード波形プレイヤー・560px スライドオーバー 6 ステム M/S ミキサー / ABC ソフトシンセ / 歌詞同期＆MV ドロワー）、レコード品質 AI MV エンジン（`#142–145`）＆ボーカル VAD アタック吸着 / `Qwen3-ForcedAligner 0.6B`、OFL 思源 SC 4 ジャンルタイポグラフィ＆内蔵フォント管理（`#146`）、5D フォレンジック視覚 QA、ローカル音声・声紋スタジオ、リアル人物光学 WGSL パック＆厳選 9 ケース + 内蔵エキストラ見本 5 種、2D 俯瞰ブロッキング、Overnight Batch Hunt、Website Sizzle（`#141`）、インプレイス生成編集（`#140`）、マルチ Agent クルー＆単一 GPU 直列ロック、次世代キャンバス `v2.5`、148 ツール統一 MCP（`:47920` · `?compact=1` 約 55.6% 削減）、26 テンプレート＋Agent-Remix、外部 Tela `v0.5.26` 全モデル対応、C++20 & WebGPU 4K 145+ FPS（キャッシュ 338+ FPS）、統合単一 `.dcut` v2 コンテナ。**

[![Version v2.9.0](https://img.shields.io/badge/Version-v2.9.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![Windows x64](https://img.shields.io/badge/Download-Windows%20x64-0078d6?style=for-the-badge&logo=windows)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![MCP Tools 148/148](https://img.shields.io/badge/MCP%20Tools-148%2F148%20(5%20Groups)-10b981?style=for-the-badge)](#mcp-148-ja)
[![7-Stage Unified App](https://img.shields.io/badge/Workflow-7--Stage%20Video%20%2B%20Music%20%2B%20NLE-f59e0b?style=for-the-badge)](#why-ja)
[![4K GPU 145 FPS](https://img.shields.io/badge/4K%20GPU-145.4%20FPS%20%7C%20338.4%20Cached-8b5cf6?style=for-the-badge)](#benchmarks-ja)
[![License GPLv3 OR Commercial](https://img.shields.io/badge/License-GPLv3%20%2F%20Commercial-3b82f6?style=for-the-badge)](LICENSE)

[![Cross-Platform CI](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml/badge.svg)](https://github.com/superfang-119/DirectCut/actions/workflows/ci-cross-platform.yml)

[v2.9.0 をダウンロード](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) ·
[ローカル AI 制作を有効化（Tela）](#tela-ai-production-ja) ·
[AI 編集デモ](#demo-ja) ·
[30 秒セットアップ（148 MCP）](#quickstart-ja) ·
[主な機能](#capabilities-ja) ·
[v2.9.0 ベンチマーク](#benchmarks-ja) ·
[FAQ](#faq-ja) ·
[English](README.md) ·
[简体中文](README.zh-CN.md) ·
[한국어](README.ko.md)

<br />

<img src="docs/assets/hero-workspace.jpg" alt="DirectCut v2.9.0 統合 7 ステージ AI 映像・音楽制作 ＆ 4K60 NLE デスクトップスタジオ —— リアルタイム WebGPU プレビュー、素材ドック、属性インスペクタ、マグネティックマルチタイムライン、148 ツール MCP 制御" width="100%" />

<sub><em>DirectCut v2.9.0 は AI 制作・エキストラ配役スタジオ・専用音楽スタジオ・4K60 ノンリニア編集を単一アプリに完全統合：7 ステージ直通ワークベンチ（<code>Ctrl+1–7</code>）、統一 <code>:47920</code> MCP（148 ツール / 5 グループ / 9 Resources / 14 互換エイリアス）、ゼロ負荷の「編集専用モード」を搭載しています。</em></sub>

</div>

---

<a id="why-ja"></a>

## ✨ なぜ DirectCut `v2.9.0` なのか？

キャラクターカード、エキストラ群像、無限キャンバス DAG、AI 画像・動画・音楽生成、リップシンク、超解像、そしてフレーム単位のタイムライン編集がバラバラのスクリプトや高額なクラウドサブスクリプションに分断されていると、制作フローは何度も途切れます。**DirectCut `v2.9.0`** は **フルスタック AI 映像制作・専用音楽スタジオ・4K60 ノンリニア編集** を **1 つのオープンソース・ローカルファースト単一デスクトップアプリ** に統合し、**C++20 + `wgpu-native` + FFmpeg 9.1 LGPL + DirectML ONNX** と外部 **Tela**・ローカル音声エンジン管理を一気通貫で提供します：

- 🎬 **統合 7 ステージワークベンチ（`Ctrl+1–7`）＋ エキストラ配役 ＋ 音楽スタジオ ＋「編集専用モード」**：
  - **① 開始**：26 種 AI テンプレート＋Agent-Remix、**内蔵 9 事例ライブラリ**（リアル人物エキストラ＆5 大ドラマジャンル）、4 ステップ短編改編。
  - **② 素材**：3 カード、**エキストラ配役スタジオ（`mode-extras` · 28 カテゴリ / 16MP `2×6` & `1×6+1×6` / `M4` ガード / `PSNR=∞` ロスレス単セル差し替え / 内蔵見本 5 種）**、**ローカル音声・声紋スタジオ（VoxCPM2 48kHz / IndexTTS 2.5）**、画像生成＆Inpaint、2D/3D 超解像。
  - **③ 構成**：ストリーミング**キャンバス `v2.5`**、2D 俯瞰ブロッキング＆12 カバー、3D プリビズ＆Sculta `.glb`、分岐ストーリー。
  - **④ 制作**：絵コンテ台、Overnight Batch Hunt、Website Sizzle（`#141`）、マルチ Take `A/B` 同期比較、シリーズバイブル、マルチ Agent クルー＆単一 GPU 直列ロック。
  - **⑤ 編集**：4K60 NLE、**`#27 beat_onset_cut` ドラムアタック吸着カット**、インプレイス生成編集（`#140`）、`studio_shots_to_timeline` 双方向リンク、レコード品質 AI MV エンジン（`#142–145`）＆Qwen3+VAD 歌詞同期、OFL 思源 SC フォント管理（`#146`）。
  - **⑥ 納品**：2 カラム書き出し、**`#148 manage_delivery_pack` 工業配信パック（ブラインド審査・縦書き題箋・クリーン/署名デュアル書き出し・3 比率カバー＆4 プラットフォーム下書き）**、5D フォレンジック視覚 QA、多言語ローカライズ＆スナップショット。
  - **⑦ 音楽**：専用音楽制作ページ（明朝歌本キャンバス・AI 作詞＆韻律推敲・定番 8 コード Web Audio 試聴・回転レコード波形・560px 6 ステム M/S ミキサー / ABC ソフトシンセ / 歌詞同期＆MV ドロワー）。
  - **編集専用モード**は起動時 **Tela 検出 0 回**。
- 🤖 **統一 148 ツール SSOT MCP（`:47920` · `?compact=1` で 55.6% 軽量化 · 5 グループ · 9 Resources · 14 互換エイリアス）**：Streamable HTTP / Stdio 統一（`edit` 61 / `studio` 43 / `media` 12 / `export` 8 / `system` 24、既定 Edit-Only **`105`** ツール）、**`?compact=1`** により `tools/list` JSON を **`214.3 KB → 95.2 KB`** へ圧縮、`Ctrl+K`＋`>` Magic AI、`?draft=` サンドボックス、両エンジン横断ロールバックを完備（`called=148/148 missing=none`）。
- ⚡ **4K 145+ FPS WebGPU・ロックフリー 60Hz 再生・DirectML AI・宣言的パッケージ**：常駐 GPU キャッシュ **`338.39 fps`**、`ETag/304` 非同期キャッシュ＆RAF/Memo 最適化で 60Hz 快適再生、SPSC 書き出し **`348.90 fps`**、**DirectML GPU ONNX**（SlimSAM-77 `20.74×`・Spleeter `3.39×`・Kokoro TTS・ボイスクローン・SenseVoice・Silero-VAD・MODNet）、12 種の宣言的 WGSL エフェクト＆トランジションパッケージを搭載。
- 🔄 **統合単一ファイル `.dcut` v2 コンテナ ＋ `.room` / `.dstudio` 100% ロスレス互換**：`.dcut` v2（`v2.0.0` で導入、`v2.9.0` でも完全互換）1 ファイルで編集 `project` と AI 制作 `studio` を丸ごと保存し、標準 `.room`（[robbietilton/Editroom](https://github.com/robbietilton/Editroom) 互換）や旧 `.dstudio` とも無損失で相互運用できます。

| 比較項目 | クラウド AI 動画 SaaS | 従来のデスクトップ NLE | **DirectCut `v2.9.0`** |
|---|---|---|---|
| **ワークフロー範囲** | 断片的な生成・編集機能弱い | 編集専用・AI 制作非対応 | **単一アプリ：7 ステージ AI 映像 ＋ 音楽 ＋ エキストラ ＋ 4K60 NLE** |
| **コスト・プライバシー** | 月額課金・素材をクラウド送信 | 買切りまたはサブスク・ローカル | **GPLv3 オープンソース・100% ローカル・強制ウェイト同梱ゼロ** |
| **AI 制御の深さ** | ブラックボックス生成 | API なし / 限定プラグイン | **148 / 148 SSOT MCP（5 グループ ＋ 9 Resources）＋ `?draft=`** |
| **プレビュー・書き出し** | クラウドキュー待ち | 高速 GPU・閉鎖 SDK | **C++20 + WebGPU（4K `145.4 fps`・キャッシュ `338.4 fps`）+ NVENC/AV1** |
| **プロジェクト可搬性** | ベンダーロックイン | 独自バイナリ | **ロスレス `.room` + `.dcut` + `.dstudio` + FCPXML 1.10** |

---

<a id="tela-ai-production-ja"></a>

## 🧠 ローカル AI 制作を有効化（外部 Tela エンジン ＆ モデル管理）

DirectCut `v2.9.0` は**動画編集**と**大規模生成 AI 推論**を明確に分離しています：

- **Tela バイナリ（`BUSL-1.1`）および大規模モデルウェイトはインストーラー非同梱**：DirectCut のインストーラーおよびポータブル版には `tela.exe` も生成モデルウェイトも**一切含まれません**。編集専用モードでは外部依存ゼロでそのまま起動・編集でき、コールドスタート時の Tela 検出は **0 回** です。
- **設定 › AI エンジン（Tela）の 3 タブ ＆ 初回 4 ステップウィザード**：
  1. **「Tela バージョン」タブ**：GitHub `sfumato-ai/tela` Releases から推奨安定版（カタログ **`2026.12.21.1`** · 推奨 **`v0.5.26`**、`v0.5.23–v0.5.25` 互換、`cu128` / `cu134` ＋ 任意 `tela_w4a4` DLL）を `SHA256SUMS.txt` 検証付きで導入し、複数バージョン切替や**既存 `tela.exe` のゼロコピー取り込み**に対応。
  2. **「モデルライブラリ」タブ（`v0.5.26` フルスイート）**：**最小（約 47 GB）/ 標準推奨（約 128 GB）/ フル（約 204 GB）** のワンクリック構成に加え、**MiniMax H3-Image `4K`/`16MP` & Ostris 2D VAE**、**Ideogram 4.6 dev ネイティブ Inpaint**、**6 新規動画エンジン（`anyflow2_ref2va`/`anyflow2_t2va`/`pika_h3_flex`/`lightx2v_turbo`/`singularity_v1_3`/`codec_opsd_ref2va`）**、**`TaoMate-RefVSR` 2× 潜在空間超解像**、**最大 1,433 フレーム長尺スライディングウィンドウ＆`--step-cache`** に対応。Blackwell（`sm_120`）では NVFP4 を自動推奨し、カスタム LoRA はローカル読込／URL 登録が可能です。
  3. **「ダウンロードとストレージ」タブ**：メイン書き込みディレクトリと追加読み取り専用ディレクトリ（`TELA_MODELS` / `COMFYUI_MODELS` 互換）を指定でき、**既存の Tela / ComfyUI モデルフォルダを再ダウンロードなしで取り込み可能**（バックグラウンド SHA-256 検証）。**GitHub / Hugging Face 公式ソースとミラー／カスタムソースをいつでも切替可能**で、プロキシ・HF Token・並列数・帯域制限、**HTTP Range レジューム（中断再開）**、**ディスク空き容量事前チェック**、**LFS SHA-256 検証**、および下部ステータスバーの**統一タスクセンター**での進捗・キャンセルに対応します。
- **初回 AI ステージ進入時の 4 ステップウィザード**：Tela 未導入状態で AI ステージへ入ると中央に 4 ステップ案内（*1. Tela エンジン → 2. 保存先 → 3. モデル構成 → 4. ライセンス確認と開始*）が表示され、バックグラウンドでダウンロードしつつ編集作業を続行できます。
- **`manage_engine` MCP 安全ゲート**：AI エージェントが `manage_engine` で **5 GB**（設定可能）を超えるダウンロードや未同意のライセンス（`BUSL-1.1` / 各モデルライセンス）を伴う操作を要求した場合、必ず `PENDING_USER_CONFIRMATION` で一時停止しデスクトップ UI でユーザー本人の明示的承認を求めます。Tela 未構成時に Tela 依存ツールを呼ぶと統一エラー `ENGINE_NOT_CONFIGURED` を返します。

<br />

<div align="center">

<img src="docs/assets/tela-v0525-engine-center.jpg" alt="DirectCut Tela モデルライブラリと実行前プレビュー確認モーダル" width="100%" />

<sub><em>左：設定 › AI エンジン（Tela）モデルライブラリ（ワンクリック 3 構成＆AI 準備状況表、パス脱敏済み；現行カタログは <code>2026.12.21.1</code> / Tela <code>v0.5.26</code>）。右：キャンバス <code>CanvasRunReviewModal</code> 実行前チェック（<code>実行 / 再利用 / ブロック</code> 集計・ワンクリック自動修正・分岐スコープ）。</em></sub>

</div>

---

<a id="demo-ja"></a>

## 🎬 リアルタイム AI 自動編集デモ

外部 AI エージェントが **Streamable HTTP MCP（`:47920/mcp`）** 経由で DirectCut に接続し、マルチトラックタイムライン上へ Ghost Clips アニメーション付きでクリップを配置、トランジションと円形 PiP を構成し、`?draft=` サンドボックス内で **96 ステップの編集操作** をリアルタイム適用するデモです：

<div align="center">

<img src="docs/assets/demo-mcp-live.gif" alt="DirectCut リアルタイム AI MCP 編集デモ" width="96%" />

</div>

**接続後すぐに AI エージェントへ指示できること：**

> *「エキストラ配役スタジオ（`manage_extras_studio`）で内蔵『深夜焼き鳥屋台 `2×6`』を読み込み、`R1C1` を `4px` フェザーでロスレス差し替えし、3 枚の `Ref2VA` カードを切り出してショット 1 へ送って（`M4` ガード遵守）。」*

> *「`auto_edit(action='beat_onset_cut')` でドラム音源のアタックを `24fps` 吸着カットし、`manage_delivery_pack(blind_review)` 審査後に `V2` へ縦書き題箋を配置、クリーン版と署名版 MP4 および `16:9`/`3:4`/`4:3` カバーを書き出して。」*

> *「制作ステージで 9:16 ショートドラマの 4 ショットを作成し、Tela でレンダリング後 `studio_shots_to_timeline` で編集タイムライン V1/A1 に送り、DirectML Spleeter 分離と `verify_export_qa` で `-14 LUFS` を検証して。」*

---

<a id="quickstart-ja"></a>

## 🚀 クイックスタート：ダウンロード＆30 秒で AI 連携（148 MCP）

### 1. DirectCut `v2.9.0` をダウンロード（Windows x64）

Python 環境、手動の FFmpeg 導入、コンパイラは不要です。動的リンクされた **FFmpeg 9.1（GNU LGPL v3.0）**、`wgpu_native.dll`、宣言的 WGSL パッケージ、`tela-catalog.json`、30 種の CC0 音源、**内蔵 9 事例＆エキストラ見本 5 種**、`directcut-cli.exe` が同梱されています（**Tela 本体とモデルウェイトは非同梱**）。

| パッケージ | おすすめ用途 | ダウンロード |
|---|---|---|
| **Windows x64 インストーラー（NSIS Setup）** | 通常のデスクトップ利用、スタートメニュー登録、`.room`/`.dcut`/`.dstudio` 関連付け | [**`DirectCut-2.9.0-win-x64-setup.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)（`181.73 MiB`） |
| **Windows x64 ポータブル版（Portable）** | インストール不要の単一実行ファイル | [**`DirectCut-2.9.0-win-x64-portable.exe`**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)（`165.03 MiB`） |
| **チェックサム＆更新メタデータ** | バイナリ整合性検証用（`SHA256SUMS.txt`、`latest.yml`、`appcast.xml`） | [**リリースアセット一覧を見る**](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0) |

> **未署名ビルドに関するご注意：** `v2.9.0` Windows インストーラーは現在 `--unsigned` でビルドされています。`SHA256SUMS.txt` でハッシュ照合のうえ、SmartScreen 表示時は **詳細情報 → 実行** を選択してください。macOS / Linux CI は [ci-cross-platform.yml](.github/workflows/ci-cross-platform.yml) にあります。

### 2. 30 秒で AI エージェントを接続する（統一ポート `:47920`）

DirectCut `v2.9.0` は編集・AI 制作・エキストラ配役・音楽スタジオ・工業配信を単一ループバックポート **`:47920`**（旧 `:47921` 廃止、`403` DNS リバインディング保護付き）へ統合しました。`pnpm setup:mcp` またはアプリ内設定から **Claude Code、Codex CLI、Claude Desktop、Cursor、Antigravity、Windsurf、DeepSeek DSH、WorkBuddy、OpenCode、Gemini CLI、Kimi Code、Qwen** へ即座に登録でき、旧 `directstudio:47921` 設定も自動検出・移行されます。

**方式 A — Streamable HTTP MCP（全 148 ツールまたはグループ指定）**

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp?groups=all"
    }
  }
}
```

<sub>ヒント：`?groups=all` を省略すると編集標準 **`105`** ツール（`edit,media,export,system`）のみ公開されます。**`&compact=1`** を付けると `tools/list` JSON を **`214.3 KB → 95.2 KB`**（**-55.6%** Token）へ圧縮可能です。`tools/call` は常に全 **148** 主ツールと 14 互換エイリアスを受理します。</sub>

**方式 B — ヘッドレス Stdio ブリッジ（`directcut-cli --mcp`）**

```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--groups=all", "--from", "cursor"]
    }
  }
}
```

---

<a id="capabilities-ja"></a>

## 🎨 主な機能とビジュアルギャラリー

<div align="center">

<img src="docs/assets/extras-casting-v29-showcase.jpg" alt="DirectCut v2.9.0 エキストラ配役スタジオ (#147) と内蔵 9 事例 —— ダーク 1x6+1x6 コメディ表情シートと M4 ガード、ライト 1280x800 深夜焼き鳥屋台 2x6 ロスレス差し替え、case8 タイムライン" width="100%" />

<sub><em><strong><code>v2.9.0</code> 新機能 · エキストラ配役スタジオ（<code>素材 → エキストラ</code> · <code>#147</code>）＆内蔵 9 事例：</strong>上：ダークモード <code>1×6+1×6</code> シットコム表情シート（<code>M4</code> ガード自動有効＆28 カテゴリ）· 左下：ライト <code>1280×800</code> オーバーフローゼロの深夜焼き鳥屋台 <code>2×6</code>＆ロスレス単セル差し替え（他 11 セル <code>PSNR=∞</code>）· 右下：内蔵 <code>case8</code> 6 シーン実写群像モンタージュの <code>1920×1080 24fps</code> タイムライン読み込み。</em></sub>

<br /><br />

<img src="docs/assets/music-studio-v28-showcase.jpg" alt="DirectCut 専用音楽制作スタジオ" width="100%" />

<sub><em><strong>専用音楽制作ページ（<code>Ctrl+7</code> · Tela 強制ブロック解除）：</strong>上：中央明朝歌本キャンバス（AI 1 行推敲・押韻ライン・歌本下書き・回転レコード＆リアル波形再生）· 左下：編曲＆定番 8 コード試聴ポップオーバー · 右下：560px スライドオーバー後期ドロワー（6 ステム M/S ミキサー・ABC ソフトシンセ・Qwen3+VAD 歌詞同期＆MV）。</em></sub>

<br /><br />

<img src="docs/assets/canvas-v25-showcase.jpg" alt="DirectCut 次世代ストリーミングキャンバス v2.5" width="100%" />

<sub><em><strong>次世代ストリーミングキャンバス <code>v2.5</code>（③ 構成）：</strong>RAF 60Hz パン/ズーム、サブキャンバス頁タブ <code>CanvasPagesBar</code>、比率適応 <code>16:9</code>/<code>9:16</code> メディアカード、<code>&lt; 2/2 &gt;</code> Take 切替＆静止画から <code>i2va</code> 次カット生成、<code>A/B</code> 分岐、セマンティック発光エッジ、浮遊 <code>NodeParamDock</code>（<code>@</code> チップ＋<code>+ スタイル</code> 9 種シネマプリセット）、<code>Undo/Redo</code>・<code>自動/マウス/パッド</code> 切替。</em></sub>

<br /><br />

<img src="docs/assets/six-stage-studio-grid.jpg" alt="DirectCut 統合ワークベンチ 4 分割" width="100%" />

<sub><em><strong>統合マルチステージ（<code>Ctrl+1–7</code>）：</strong>左上 ① 開始（26 種 AI テンプレート＆内蔵 9 事例）· 右上 ④ 制作（3 カード＆マルチ Take <code>A/B</code> 比較）· 左下 ⑤ 編集（<code>studio_shots_to_timeline</code>＋<strong>「新バージョン」</strong>保持置換）· 右下 ⑥ 納品（2 カラム書き出し＆工業配信パック＆事前チェック全緑）。</em></sub>

<br /><br />

<img src="docs/assets/features-showcase.jpg" alt="DirectCut 機能ショーケース" width="100%" />

<sub><em>左上から時計回り：マルチエージェント Ghost Clips · 内蔵 GPU ビジュアルギャラリー · 9:16 Auto-Reframe ＆ 顔回避セーフゾーン · 多層 PiP ＆ 比較オーバーレイ。</em></sub>

<br /><br />

<img src="docs/assets/directml-fx-transitions-grid.jpg" alt="DirectCut DirectML SlimSAM・宣言的 WGSL パッケージ・図形グラデーション・DirectWrite 多言語組版" width="100%" />

<sub><em>左上：DirectML SlimSAM-77 対話型切り抜き＋CRT 宣言的 FX · 右上：ZNCC 追跡＋4 種デュアルテクスチャ・トランジション · 左下：グラデーション星形/矢印 · 右下：DirectWrite カラー絵文字＆15 言語 RTL 組版。</em></sub>

<br /><br />

<img src="docs/assets/text-animations-12-grid.jpg" alt="DirectCut 12 種のプロ向けテキストアニメーション実機レンダリング" width="100%" />

<sub><em>ネイティブ C++20 + `h264_nvenc` 1080p60 書き出しによる全 12 種の内蔵プロ向けテキストアニメーション（4 カテゴリ × 3）。</em></sub>

<br /><br />

<img src="docs/assets/portrait-matte-showcase.jpg" alt="DirectCut AI 人物切り抜き & 文字背面配置ショーケース" width="100%" />

<sub><em>グリーンバック不要 2K 実写テスト：ワンクリック文字背面配置 <code>text_behind</code>、オンデマンド <code>MODNet ONNX</code> 背景差し替え、およびゼロ依存 C++20 ガイドフィルタとの A/B 比較。</em></sub>

</div>

<table>
<tr>
<td width="50%" valign="top">

### 🎬 7 ステージ AI 制作・エキストラ配役・音楽スタジオ
- **エキストラ配役スタジオ（`mode-extras` · `#147`）**：28 カテゴリ、16MP `2×6`/`1×6+1×6` リアル人物プロンプト生成＆毒語自動除去、純 Node `zlib` ロスレス切り出し＆`4px` フェザー単セル差し替え（他 11 セル **`PSNR=∞`**）、`M4` ガード＆内蔵見本 5 種
- **キャンバス `v2.5`・2D 俯瞰・26 テンプレート**：双方向 DAG、`NodeParamDock`、`< Take m/n >`、静止画 `i2va` 派生、2D 俯瞰ブロッキング（12 カバー）、Sculta `.glb`、Overnight Batch Hunt、Website Sizzle（`#141`）、シリーズバイブル（`#137`）、マルチ Agent クルー＆単一 GPU ロック
- **専用音楽（`Ctrl+7`）＆音声スタジオ**：明朝歌本、AI 作詞＆韻律推敲、定番 8 コード試聴、6 ステム M/S ミキサー、ABC ソフトシンセ、VoxCPM2 48kHz / IndexTTS 2.5 ＆ `build_mv_pipeline`（`#142–145`）

</td>
<td width="50%" valign="top">

### 🎞️ 4K60 NLE・ドラム吸着カット・OFL フォント
- **フレーム精密タイムライン ＆ `#27 beat_onset_cut`**：フレーム吸着、マグネティック連動、**ドラム音源アタック `24fps` 吸着カット（誤差 `0.000f`）**、インプレイス生成編集（`#140`）、`merge_clips`、マルチタイムライン、8 種 GPU ブレンド、6 形状 SDF マスク、ChromaKey V2、LK+RANSAC 補正＆960p プロキシ
- **112+ リアルタイム WGSL ＆ 12 宣言的パッケージ**：44 種 FX（リアル人物光学 WGSL パック含む）、32 種トランジション、36 種ルック、28 種モーション＆`effect.toml + effect.wgsl` パッケージ
- **OFL 思源 SC フォント管理（`#146`）＆ DirectWrite**：内蔵 15 書体（レジューム対応）、カラー絵文字、15 言語 RTL、12 種文字アニメ、19 種字幕、`18×32` 顔回避＆マルチカム 3 段階同期

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧠 DirectML 実ウェイト AI・Qwen3+VAD 同期・5D 検品
- **DirectML GPU ONNX 推論**：**SlimSAM-77** 対話型切り抜き＋ZNCC 追跡、**Spleeter 2-stems FP16** 分離、**Kokoro 82M** TTS、**Chatterbox Turbo / Pocket** 声質クローン、**`sherpa-onnx` SenseVoice** ASR、**Silero-VAD**、**MODNet** 人物切り抜き＆**Qwen3-ForcedAligner 0.6B** 歌詞同期
- **宣言的 `timeline.md` ＆ 単語単位文字起こし編集**：ハッシュ保護付き Markdown 構造編集（`script_edit`）とフィラー/無音一括連動カット（`transcript_edit`）
- **5D フォレンジック QA ＆ 統合ヘルスチェック**：`forensic_qa_repair`（YuNet リップシンク）、`verify_export_qa`（`repair_patches`）、`view_contact_sheet`（`review_36`/`review_108`）、DC 7 次元＋制作 5 次元統合チェック

</td>
<td width="50%" valign="top">

### 📦 工業配信パック（`#148`）・放送音響・セキュリティ
- **工業配信パック（`Ctrl+6` · `#148 manage_delivery_pack`）**：`blind_review` ブラインド審査、ネイティブ DirectWrite 透過 RGBA8 縦書き題箋＋朱印、クリーン/署名デュアル MP4 ＆ `.room`/`.dcut` 書き出し、重複ゼロの `16:9`/`3:4`/`4:3` カバー＆4 プラットフォーム下書き
- **マスター書き出し ＆ `miniaudio`**：NVENC H.264/HEVC、**AV1 8/10-bit**、10-bit **HLG/PQ HDR**、**ProRes 422 HQ/4444**、FCPXML 1.10、**ITU-R BS.1770-4**（`-14 LUFS`, `<= -1.3 dBTP`）、30 種 CC0 音源＆3-in-1 スコープ
- **堅牢な保護機構**：`?draft=` サンドボックス、両エンジン横断 `batch_edit` アトミックロールバック、200 段階アンドゥ、HTTP `403` DNS リバインディング＆SSRF 3xx 防御、12 項目の形式不変条件

</td>
</tr>
</table>

<a id="mcp-135-ja"></a>
<a id="mcp-148-ja"></a>

<details>
<summary><b>🧰 全 148 個の統一 MCP ツール一覧（5 グループ · 9 Resources · 14 個の v2.x 互換エイリアス）</b></summary>

| グループ | 数 | 主実装ツール（`schemas/mcp-tools.ssot.json` · `v2.9.0`） |
|---|---:|---|
| **`edit`** | 61 | `get_transcript`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `set_captions`, `split_clip`, `delete_clips`, `set_grade`, `list_looks`, `set_audio`, `set_transition`, `add_track`, `auto_edit`, `set_marker`, `delete_markers`, `set_in_out`, `set_effects`, `set_transform`, `set_title_style`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `get_histogram`, `measure_loudness`, `draft_session`, `remove_silences`, `get_scopes`, `import_export_captions`, `copy_attributes`, `transcribe_media`, `magic_director`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `multicam_edit`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `sound_library`, `merge_clips`, `manage_masks`, `enhance_and_stabilize`, `separate_vocals`, `generate_speech`, `record_voiceover`, `interactive_matte`, `manage_fx_packages` |
| **`studio`** | 43 | `get_studio_state`, `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`, `list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`, `render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`, `get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`, `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`, `studio_shots_to_timeline`, `manage_providers`, `manage_series_bible`, `timeline_generative_edit`, `build_website_sizzle`, `manage_music_studio`, `manage_voice_studio`, `build_mv_pipeline`, `forensic_qa_repair`, `manage_extras_studio` |
| **`media`** | 12 | `list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies` |
| **`export`** | 8 | `get_frame`, `export`, `export_status`, `verify_export_qa`, `view_contact_sheet`, `manage_localization`, `list_recent_projects`, `manage_delivery_pack` |
| **`system`** | 24 | `get_project`, `set_sequence`, `playback`, `history`, `save_project`, `new_project`, `open_project`, `set_ui_state`, `get_workspace_state`, `batch_edit`, `project_health_check`, `case_library`, `model_manager`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`, `manage_versions`, `manage_timelines`, `manage_tela_workers`, `manage_engine`, `manage_agent_crew`, `manage_director_notes`, `manage_fonts` |

- **9 つの MCP Resources**（主 URI `directcut://` ＋ 7 つの `directstudio://` 読み取り互換 URI）：`directcut://skills/director`、`directcut://skills/short-drama`、`directcut://skills/motion2va`、`directcut://skills/upscaler`、`directcut://skills/drama-byoa`、`directcut://skills/editor`、`directcut://project/current/state`、`directcut://project/current/canvas`、`directcut://tools/groups`。
- **14 個の v2.x 互換エイリアス**（`v2.x` 期間中は `_deprecation` 通知付きで動作、`v3.0.0` で廃止予定）：`batch_studio_ops→batch_edit`、`set_studio_ui→set_ui_state`、`new_studio_project→new_project`、`open_studio_project→open_project`、`open_in_directcut→open_project`、`save_studio_project→save_project`、`export_rough_cut→export`、`export_to_directcut→export`、`verify_media_qa→verify_export_qa`、`get_shot_contact_sheet→view_contact_sheet`、`inspect_asset_frame→look_at_media`、`manage_subtitles→import_export_captions`、`synthesize_voiceover→generate_speech`、`get_hardware_and_tela_status→manage_engine`。

</details>

---

## 🏗️ 統一単一プロセスアーキテクチャ

```mermaid
flowchart LR
    Agent["AI エージェント (Claude / Codex / Cursor / Antigravity / BYOA)"] <-->|"Streamable HTTP :47920/mcp (?groups= & ?compact=1) または --mcp"| MCP["148 ツール SSOT MCP (5 グループ · 9 Resources · 14 エイリアス) + ?draft="]
    MCP <-->|"単一 Node-API v8 (directcut_core.node)"| Desktop["Electron 35 + React 19 · 7 ステージ (映像 + 音楽 + エキストラ + キャンバス v2.5)"]
    MCP --> Core["C++20 コアエンジン (.dcut v2 / .room / .dstudio · ドラム吸着 · 配信パック)"]
    MCP -.->|"AI ステージ進入時に遅延ロード"| Studio["C++20 制作エンジン (DAG · 3 カード · エキストラ · バイブル · マルチ Agent)"]
    Studio -.->|"独立外部プロセス (ユーザー取得)"| Tela["Tela v0.5.26+ & ローカル音声 (H3 / AnyFlow2 / YuE2 / VoxCPM2 / IndexTTS 2.5)"]
    Core --> GPU["wgpu-native WGSL GPU (8 ブレンド · 112+ FX · 12 宣言的パッケージ · DirectWrite)"]
    Core --> Media["FFmpeg 9.1 LGPL v3.0 (D3D11VA / NVENC / AV1 / ProRes / libavfilter / libass)"]
    Core --> Audio["miniaudio マスタークロック (WASAPI / BS.1770-4 / 30 種 CC0 音源)"]
    Core --> AI["DirectML ONNX & Qwen3/sherpa-onnx (SlimSAM / Spleeter / Kokoro / SenseVoice / MODNet)"]
```

---

<a id="benchmarks-ja"></a>

## 📊 検証済み `v2.9.0` パフォーマンス・コールドスタート＆品質ゲート

Windows 11 x64（`NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / DirectML / NVENC]`）での実測値：

| # | ゲート / ベンチマーク | コマンド | `v2.9.0` 実測結果 | 状態 |
|---:|---|---|---|---|
| 1 | **SSOT スキーマ生成ゲート** | `node scripts/codegen-mcp-schema.mjs --check --strict-cpp` | **`148/148`** 完全同期（`v2.9.0`, `sha256=cf2d1b63c19d`, `ssot_full_driven=true`, 最大 `7,804 B` `[manage_music_studio]`） | **PASS** |
| 2 | **i18n ＆ TestID 静的ゲート** | `check-studio-i18n.mjs` & `check-testid-conflicts.mjs` | 制作 58 ファイル **ハードコード中国語 0 / 機能 emoji 0** · 160 ファイル 1,003 testid **衝突 0** | **PASS** |
| 3 | **C++20 ネイティブセルフテスト** | `directcut-cli.exe --selftest` | **`351/351`**（`SELFTEST OK`、`CASE_LIBRARY loaded=9/9 verified_assets=39`、`V282` ドラム吸着 `snapErr=0.000f`） | **PASS** |
| 4 | **デスクトップ単体＆ビルド** | `pnpm test:unit && pnpm typecheck && pnpm build` | **`192/192`** passed（`59 suites`）· **0 TS errors** · `electron-vite build` PASS | **PASS** |
| 5 | **Stdio MCP プロトコル検査** | `pnpm mcp:check` | **`148 tools, 5 groups, 9 resources, 14 aliases`**（`?compact=1` **`214.3 KB → 95.2 KB` / `-55.6%`**） | **PASS** |
| 6 | **実 HTTP MCP E2E（148/148）** | `pnpm test:mcp` | **`123/123`** passed（`37.44s`、**`called=148/148 missing=none`**） | **PASS** |
| 7 | **CDP クリック級 UI ＆ 事例実機検証** | `pnpm test:ui` & `verify_builtin_cases.mjs` | **`47/47`**（`M24` PASS）+ `case8/case9` & 見本 5 種（`overflow1280Light={0,0}`, `exceptions=0, consoleErrors=0`） | **PASS** |
| 8 | **4K GPU・ロックフリー再生＆起動** | `pnpm bench` & 隔離コールドスタート計測 | 4K LUT **`145.40 fps`**・キャッシュ **`338.39 fps`**・静的書き出し **`348.90 fps`**；`ETag/304` 60Hz 快適再生；**Tela 検出 0 回** | **PASS** |
| 9 | **パッケージング＆非同梱監査** | `pnpm release:dry-run` | **`DRY-RUN OK (v2.9.0)`**、367 ファイル検査、**`forbidden=0`**（5 箇所バージョン一致・重み非同梱） | **PASS** |

---

<details>
<summary><b>🛠️ ソースからのビルドとパッケージング（Windows 10/11）</b></summary>

### 動作要件
- Windows 10/11 x64（Visual Studio 2022+ MSVC C++20、CMake 3.24+）
- Node.js 22+ ＆ `pnpm` 10+

```powershell
# 1. ネイティブ依存取得（wgpu-native, FFmpeg 9.1 LGPL v3.0, miniaudio, nlohmann/json）
pwsh -File scripts/fetch-deps.ps1

# 2. JS 依存インストール ＆ ネイティブ CLI / 単一 Node-API アドオンを直列ビルド
pnpm install
pnpm build:native
pnpm build:addon

# 3. v2.9.0 全品質ゲートを実行
node scripts/codegen-mcp-schema.mjs --check --strict-cpp
node scripts/check-studio-i18n.mjs
node scripts/check-testid-conflicts.mjs
pnpm selftest
pnpm test:unit && pnpm typecheck && pnpm build
pnpm mcp:check
pnpm release:dry-run
pnpm test:mcp:full
pnpm test:ui

# 4. デスクトップ起動、または ./dist/ へインストーラーをビルド
.\start-directcut.bat
# または：
pnpm dev
pnpm dist:win
```

</details>

---

<a id="faq-ja"></a>

## ❓ よくある質問（FAQ）

<details>
<summary><b>1. 既存の `.room`・`.dcut` や旧 DirectStudio の `.dstudio` プロジェクトはそのまま開けますか？</b></summary>
はい。DirectCut `v2.9.0` は **統合単一ファイル `.dcut` v2 コンテナ**（`v2.0.0` で導入、1 ファイルに編集 `project` と AI 制作 `studio` を同封）を継続採用し、標準 `.room` および旧 `.dstudio`/`.dstudio.zip` すべてに双方向ロスレス対応しています。連携メタデータ（`studioShotId`、`studioTakeId`、`studioProjectPath`）は未使用時に出力されず、旧 `.dstudio` 内の絶対ドライブパスはローカル設定への取り込み後に保存時自動除去されます。
</details>

<details>
<summary><b>2. 動画編集だけ使いたい場合も Tela や 47–204 GB のモデルを入れる必要がありますか？</b></summary>
いいえ、一切不要です。DirectCut インストーラーに Tela バイナリもモデル重みも同梱されておらず、4K60 編集・カラー・字幕・音声・**内蔵 9 事例＆エキストラ見本 5 種**・ハードウェア書き出しは起動直後からそのまま使えます。設定で**「編集専用モード」**（または `DIRECTCUT_EDIT_ONLY=1`）を有効にすれば AI ステージを完全に非表示化し、Tela 検出も 0 回になります。
</details>

<details>
<summary><b>3. AI エージェントが大容量モデルを勝手に入れたり、タイムラインを壊したりしませんか？</b></summary>
モデル／エンジン管理では `manage_engine` が **5 GB** 閾値および未承認ライセンスゲート（`PENDING_USER_CONFIRMATION`）を強制し、ユーザーがデスクトップ UI で確認するまで一切ダウンロードしません。タイムライン編集では `?draft=` サンドボックス、両エンジン横断の `batch_edit` アトミックロールバック、`manage_versions` スナップショット、200 段階アンドゥが保護します。
</details>

<details>
<summary><b>4. Windows 初回起動時に SmartScreen 警告が出るのはなぜですか？</b></summary>
`v2.9.0` Windows インストーラーは現在商用 EV コード署名なしの `--unsigned` 形式でリリースされているためです。同梱の `SHA256SUMS.txt` でハッシュを確認のうえ **詳細情報 → 実行** を選択してください。
</details>

<details>
<summary><b>5. DirectCut 本体、FFmpeg、Tela、AI モデルのライセンスはどう分かれていますか？</b></summary>
DirectCut 本体は **GNU GPL v3.0 or later**（[LICENSE](LICENSE)）と **商用デュアルライセンス**（[COMMERCIAL_LICENSE.ja.md](COMMERCIAL_LICENSE.ja.md) · [CLA.ja.md](CLA.ja.md) · [TRADEMARKS.ja.md](TRADEMARKS.ja.md)）の併用です。出力作品や外部プロセス MCP 連携は GPL 対象外です。FFmpeg 9.1 は `app.asar` 外の純粋な **GNU LGPL v3.0** 共有ライブラリとして動的リンクされます。外部 **Tela**（`BUSL-1.1`）および Hugging Face モデルは **非同梱・非再頒布** であり、ユーザーが各自のライセンス確認後に直接取得します（[THIRD_PARTY_NOTICES.ja.md](THIRD_PARTY_NOTICES.ja.md)）。
</details>

---

## 📄 著者・ライセンス・ドキュメント・クレジット

- **著者・著作権者**：**方知微 (Fang Zhiwei)**（[`@superfang119`](https://github.com/superfang119)）
- **デュアルライセンス・ガバナンス**：**GPL-3.0-or-later OR Commercial** — [LICENSE](LICENSE)、[COMMERCIAL_LICENSE.ja.md](COMMERCIAL_LICENSE.ja.md)、[CLA.ja.md](CLA.ja.md)、[TRADEMARKS.ja.md](TRADEMARKS.ja.md)、[THIRD_PARTY_NOTICES.ja.md](THIRD_PARTY_NOTICES.ja.md)、[CONTRIBUTING.ja.md](CONTRIBUTING.ja.md) をご参照ください。
- **エンジニアリング文書（4 言語同期・計 170 編）**：総合インデックスは [docs/i18n/ja/INDEX.md](docs/i18n/ja/INDEX.md) および [docs/INDEX.md](docs/INDEX.md) をご覧ください（注目文書：**[エキストラ配役スタジオ設計（29）](docs/模块设计/29-DirectCut-群众演员工坊专项页面与147工具MCP架构设计.md)**、**[ドラム吸着カット＆148 ツール工業配信パック設計（30）](docs/模块设计/30-DirectCut-鼓点帧锁硬切与工业交付打包148工具MCP架构设计.md)**、**[音楽制作スタジオ検収報告（54）](docs/测试/54-DirectCut-独立音乐制作工作台页面全栈与真机验收报告.md)**、**[エキストラ配役＆内蔵事例検収報告（55）](docs/测试/55-DirectCut-群众演员工坊全栈11大门禁验收报告.md)**、**[148 ツール工業配信パック検収報告（56）](docs/测试/56-DirectCut-鼓点帧锁硬切与工业交付打包148工具全栈验收报告.md)**、**[内蔵 9 事例＆見本索引](samples/INDEX.md)**、**[`directcut-editor` Skill](skills/directcut-editor/SKILL.md)**、**[`directstudio-director` Skill](skills/directstudio-director/SKILL.md)**）。
- **謝辞**：`.room` 単一ファイル編集パラダイムの先駆者である [robbietilton/Editroom](https://github.com/robbietilton/Editroom)（MIT License）に深く感謝いたします。

<div align="center">

<br />

**DirectCut v2.9.0 がローカル AI 映像・音楽・エキストラ配役・4K60 編集までを一本化できたなら、ぜひリポジトリに ⭐ Star をお願いします！**

[![Download v2.9.0](https://img.shields.io/badge/Get%20DirectCut%20v2.9.0-ff4a1c?style=for-the-badge&logo=github)](https://github.com/superfang-119/DirectCut/releases/tag/v2.9.0)
[![English README](https://img.shields.io/badge/Read-English%20README-3b82f6?style=for-the-badge)](README.md)
[![简体中文 README](https://img.shields.io/badge/阅读-简体中文说明-10b981?style=for-the-badge)](README.zh-CN.md)
[![한국어 README](https://img.shields.io/badge/읽기-한국어%20README-ec4899?style=for-the-badge)](README.ko.md)

</div>
