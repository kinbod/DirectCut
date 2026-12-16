> **言語 / Languages**: [English](../../en/guides/02-ai-agent-mcp-cases-guide.md) · [简体中文](../../../培训/02-AI-Agent-MCP接入与自动剪辑实战.md) · **日本語** · [한국어](../../ko/guides/02-ai-agent-mcp-cases-guide.md)

# Editroom コミュニティ実利用調査と OpenEditroom AI Agent 実践マニュアル（`v1.2.0`）

本マニュアルは、**2026 年 11–12 月の主要コミュニティ（X / GitHub / shattered.io / Reddit / 中国語クリエイターコミュニティ）** におけるオリジナル版 `robbietilton/Editroom` の実ユーザーの 5 大高頻度ワークフローと落とし穴回避則をまとめ、Windows ネイティブ版 **OpenEditroom `v1.2.0`（65 MCP ツール + ソフト内蔵 5 大ケースライブラリ）** 上で実機検証・標準テンプレート化・ワンクリック再現スクリプト化したものです。

> **ローカル環境で全 5 大実例を一括再実行する**：
> ```bash
> pnpm demo:cases
> # エクスポート成果物の出力先を指定：
> node scripts/run-community-cases.mjs --out ./out_cases
> # ローカル AI で生成した 1:1 コミュニティ同題材専用素材ディレクトリを指定して再実行：
> node scripts/run-community-cases.mjs --assets-dir ./community_ai_assets --out ./out_ai_cases
> ```

---

## 1. コミュニティ実利用とペインポイントの全体像

| 実ソース | コミュニティ利用シーンと代表的ワークフロー | オリジナル版 Editroom の制約 / コミュニティの課題 | OpenEditroom `v1.2.0` のネイティブ機能と強化点 |
|---|---|---|---|
| **X `@KiwiCoderWu`**（12-05） | WeChat ミニゲーム広告向け 9:16 縦型ショート動画（5 ステップ防盲編集：コンタクトシート確認 → ドリフト防止の順次配置 → 2× 倍速 → 下部セーフゾーン装飾テロップ `get_frame` 抜取検査 → `-14 LUFS` ミックス出力） | トラック配置後に一括変速するとタイムラインがずれる；AI が「盲編集」したり HUD 上に文字を重ねがち；倍速で音程が高く尖る | 内蔵 `look_at_media` コンタクトシート + `set_speed(preserve_pitch: true)` **WSOLA 音程維持変速** + `get_frame` 抜取検査で横長素材の黒帯を検出し自動で `set_transform(scale: 3.16)` 全画面充填 |
| **X `@KobinFlow`**（12-05） | 54 秒の黒金シネマティック短編『Time Kintsugi』（`127.0.0.1:47920/mcp` 直結の 5 トラック精密編集：`Film print` + 速度カーブ + レターボックス/タイトル重ね + 無音間合い + カラービートマーカー） | クリップごとに手動でカラーグレーディングをコピーするのが煩雑；リアルタイム波形 / RGB パレードスコープが欠如 | 同一ポート `127.0.0.1:47920/mcp` + **`#61 copy_attributes`** 一括グレーディング貼付 + **`#59 get_scopes`** RGB Parade 検証 + 12 個のカラービートマーカー |
| **X `@robbietilton` / `@mikenevermiss` / `@justinxjx`** | 公式定番 Magic/MCP プロンプト：`"Make an intro montage from the best moments. Cut to the beat. Slow-mo on @clip"` + `@クリップ名` / `@playhead` + ロスレス取り消し | Apple オンデバイスローカルモデルの品質が不安定（`@Globetown` 報告）；適用前の Diff プレビューがない | ローカル STFT ビート検出 + 7 次元品質スコア `auto_edit` + **`draft_session` 隔離試行編集サンドボックス（Diff レビュー後に Commit）** + 200 ステップ Undo/Redo |
| **YouTube / Podcaster コミュニティ** | トーク・ポッドキャスト編集（グリーンバック合成 + ブレス/無音カット + 音声文字起こし + 誤字修正 + `-14/-16 LUFS` ラウドネス準拠） | オリジナル版には自動無音ジャンプカットや標準 `.srt`/`.vtt` 出力がなく、字幕入力欄でショートカットが誤爆していた（`@lenymo`） | **`#58 remove_silences`** 自動無音ジャンプカット + **MMSE-LSA 音声ノイズ除去** + **`#64 transcribe_media`** オフライン ASR + `captionFixes` 誤字補正 + **`#60 import_export_captions`** + 日本語/中国語 IME・入力欄 4 重ショートカット隔離 |
| **`shattered.io` Jarlan Perez & X Windows ユーザー群** | **Headless CLI ゼロウィンドウバックグラウンド描画モード**（AI Agent による自動バックグラウンド書き出し）および **Windows ネイティブ対応** を強く要望 | オリジナル版は macOS 限定で Headless レンダーサーバー非搭載 | Windows ネイティブ RTX/Vulkan/NVENC + **`openeditroom-cli --mcp-serve`** ゼロウィンドウ Headless MCP サーバー + **`#63 relink_media`** 環境跨ぎリンク切れ再接続 + **`#62 project_health_check`** + **ProRes 422 HQ / HEVC 10-bit HLG HDR / FCPXML 1.10** |

---

## 2. 5 大コミュニティケースの OpenEditroom 実機検証結果

**NVIDIA RTX PRO 6000 Blackwell + Windows 11** 実機上で `node scripts/run-community-cases.mjs`（スクリプト：[scripts/run-community-cases.mjs](../../../../scripts/run-community-cases.mjs)）を実行したところ、全 5 ケースが初回実行で 100% 合格し、`get_frame` 目視検収および `ffprobe` 検証を通過しました：

| ケース | 実行チャネル | 所要時間 | 主要実測値（`ffprobe` + MCP テレメトリ） |
|---|---|---:|---|
| **ケース 1：`@KiwiCoderWu` 5 ステップ縦型広告パイプライン** | Desktop MCP (`127.0.0.1`) | `2.65s` | コンタクトシート `130.9 KB`；順次配置 `1.5×/2.0×` WSOLA 音程維持変速；`get_frame` 抜取検査により 16:9→9:16 フル画面拡大を自動修復；`540×960` `h264_nvenc` 出力（`2.27 MB`, **`-14.07 LUFS`**） |
| **ケース 2：`@KobinFlow` 黒金マルチトラック精密編集** | Desktop MCP (`127.0.0.1`) | `5.14s` | STFT 実測 **`124.23 BPM`**；`copy_attributes` で `Film print` を `2` クリップへ一括コピー；V2 SDF 角丸 PiP + V3 チャプタータイトル + **12 個のカラービートマーカー**；`get_scopes` `neutral / luma=0.53`；`1280×720` 出力（`7.53 MB`） |
| **ケース 3：公式定番ビート同期モンタージュ + Draft サンドボックス** | Desktop MCP (`127.0.0.1`) | `0.31s` | セマンティック検索 `search_media` ヒット；`auto_edit` が `9` クリップを自動配置；`draft_session` サンドボックス `draftIsolated=true`（`+1 added, ~6 modified`）をレビュー後コミット、`history` で `10→9→10` ロスレス可逆性を検証 |
| **ケース 4：ポッドキャスト/トーク グリーンバック + 無音カット + オフライン ASR** | Desktop MCP (`127.0.0.1`) | `2.46s` | 48³ GPU クロマキーでグリーンエッジ残存ゼロ；MMSE-LSA ノイズ除去 + `remove_silences` で `2` 箇所の間合いを正確にカット（**`-1.40s`**）；`transcribe_media` が `5` 件の字幕を書き出し `captionFixes` により `"OpenEditRoom" → "OpenEditroom"` を 100% 補正；`-14 LUFS` MP4（`3.93 MB`）+ 24-bit WAV（`1.56 MB`）+ `.srt/.vtt` を出力 |
| **ケース 5：Jarlan Perez ゼロウィンドウ Headless CLI マスター納品** | **Headless CLI** (`openeditroom-cli --mcp-serve`) | `5.12s` | Mac 移行模擬のリンク切れ `.room` を開く → `relink_media` で欠損動画 `1` 件を再接続 → `project_health_check` で黒フレームと範囲外タイトルを修復（健全性スコア **`74 → 100`**）→ ゼロウィンドウで **ProRes 422 HQ `.mov`**（`yuv422p10le + pcm_s24le`, `22.1 MB`）、**HEVC 10-bit HLG HDR `.mp4`**（`Main 10 / yuv420p10le / bt2020nc / arib-std-b67`, `1.31 MB`）、**FCPXML 1.10** を直接出力 |

### 2.2 ローカル AI 1:1 再現素材による第 2 ラウンド実機検証（`--assets-dir`）

オリジナル版 `robbietilton/Editroom` リポジトリおよび X コミュニティ事例では元メディアファイルが非公開のため、本機 AI フルスタックエンジン（**MiniMax H3-Image 4MP** キーフレーム 11 枚 + **MiniMax H3 Video `turbo4/turbo8`** 音声付き動画 10 本 + **VoxCPM2 48kHz** 中英リアル音声ナレーション + **1920×1080 RGBA 透過 2.39:1 レターボックス PNG**）を用いて 5 大ケースの元題材に沿った 1:1 専用素材一式を生成し、OpenEditroom `v1.2.0` 上で第 2 ラウンド完全再実行および目視/数値デュアル検収を実施しました：

| ケース | AI 再現専用素材 | 編集・出力時間 | 実測真値（目視検収 + `ffprobe` + `ebur128`） |
|---|---|---:|---|
| **ケース 1：`@KiwiCoderWu` 縦型スイカ切り広告** | ネイティブ 9:16 スイカ切り/コンボ果汁弾けゲーム実機動画 2 本（`768×1344`）+ VoxCPM2 元気な中国語解説 `5.67s` + 124 BPM BGM | `4.38s` | 2 素材コンタクトシートで盲編集防止 → `1.25×/1.65×` WSOLA 音程維持変速 → 3 トラックミックス（A1 ゲーム音 `-9dB` / A2 中国語ナレーション `+2dB` / A3 ダッキング BGM）→ **`1080×1920`** フル画角 `h264_nvenc` 出力（`11.94 MB`, 実測 **`-14.0 LUFS`**） |
| **ケース 2：`@KobinFlow` 黒金『Time Kintsugi』** | 24K 液体金継ぎ茶碗 + 懐中時計真鍮歯車 + 黒ベルベット金箔動画 3 本 + **RGBA 透過 2.39:1 黒金マスク PNG** | `9.89s` | 懐中時計歯車に `1.0×→0.45×→1.0×` SpeedRamp + `Film print` 一括 `copy_attributes` + V2 全編透過マスク白縁ゼロ + V3 チャプタータイトル + 12 ビートマーカー + `get_scopes`（`warm / luma=0.143`）→ **`1920×1080`**（`23.62 MB`） |
| **ケース 3：`@birthday-party` ケーキ投げスローモーション** | 晴天の芝生で苺ケーキ投げ + 誕生日キャンドル吹き消し + 友人乾杯動画 3 本（ファイル名に `birthday-party` を含む）+ 124 BPM 楽曲 | `3.23s` | `search_media({ shows: "cake" })` ヒット → `auto_edit` 自動ビート同期 7 クリップ → `draft_session` サンドボックスで `cake_throw` を精確に捕捉し `0.55×` スローと下部セーフゾーンタイトル（`y=0.85` ケーキ・笑顔に非干渉）を適用 → `8→7→8` ロスレス Undo/Redo + `720p` MP4 出力（`4.21 MB`） |
| **ケース 4：YouTube グリーンバック実写トーク全工程** | `turbo8` 均一 `#00B140` グリーンバック アジア系テック系配信者 + 4MP 日差し差し込むオーク材スタジオ背景 + VoxCPM2 英語 3 文リアル音声（`0.85s` 軽微ルームノイズ無音 2 箇所と意図的誤字 `.srt` を含む） | `7.41s` | 48³ GPU クロマキー緑縁ゼロ + MMSE-LSA 音声ノイズ除去 + **`remove_silences` で `2` 箇所の間合いを実カット（`-1.83s`）** + `transcribe_media` 7 字幕を `captionFixes` で `"OpenEditRoom" → "OpenEditroom"` へ 100% 修正 → **`1920×1080`** MP4（`17.69 MB`, **`-14.0 LUFS`**）+ 24-bit WAV（`3.63 MB`, **`-16.0 LUFS`**）出力 |
| **ケース 5：Jarlan Perez ヘッドレス CLI HDR マスター** | アルプス雪山・黄金赤日没の超高ダイナミックレンジ空撮動画（Mac リンク切れ `.room` プロジェクト模擬） | `28.02s` | ゼロウィンドウ `openeditroom-cli --mcp-serve` → `relink_media` で欠損動画 `1` 件を自動復旧 → `project_health_check` で黒フレームと範囲外タイトルを修復（**`74 → 100`**）→ `1.02×` オーバースキャン全画面で **`1920×1080` ProRes 422 HQ `.mov`**（`yuv422p10le + pcm_s24le`, `132.30 MB`）、**HEVC 10-bit HLG HDR `.mp4`**（`bt2020nc / arib-std-b67`, `8.92 MB`）、**FCPXML 1.10** を直接出力 |

> **第 2 ラウンド実測で併せて根治した実エンジニアリング不具合**：高頻度 `new_project → import_media` 負荷テスト中に、デスクトップ側初期マウント時の `localSyncSeqRef` 初期値が `1`（`syncedSeqRef=0` より大）となっていたため、Electron ウィンドウの遅延ロード完了瞬間に空プロジェクトのスナップショットが進行中の MCP セッションへ逆流上書きされる競合を捕捉しました。`apps/desktop/src/renderer/src/App.tsx` にて両者を `0==0` に統一し、`pnpm typecheck && pnpm build` および `pnpm test:mcp`（33/33 PASS）のフル回帰検証を通過済みです。

---

## 3. AI Agent（Claude Code / Codex / Antigravity）向け 4 つの黄金運用ルール

`@KiwiCoderWu`、`@KobinFlow` および OpenEditroom の実測知見に基づき、`127.0.0.1:47920/mcp` に接続するあらゆる AI アシスタントへ指示を出す際は、以下の 4 つの規律を常に付記することを推奨します：

1. **盲編集禁止の鉄則**：カットを入れる前に必ず `look_at_media` でコンタクトシートを確認し、`analyze_media` で BPM とハイライト時刻を取得すること。勘でイン/アウト点を推測してはならない。
2. **順次配置と即時変速**：変速クリップを扱う際は、**`add_clip` → 直ちに `set_speed(..., preserve_pitch: true)` → 新しい終端位置を読み取ってから次クリップを `add_clip`** の順で実行し、後続タイムラインのズレを完全に防ぐこと。
3. **視覚クローズドループ自己検査**：テロップ追加、クロマキー合成、異アスペクト比素材の配置後は、必ず `get_frame` で先頭/中央/末尾キーフレームを抜き取り検査すること（9:16 縦型で横長素材に上下黒帯が出た場合は即座に `set_transform(scale: 3.16)` で画面を埋め、文字のセーフゾーンは `y ∈ [0.15, 0.85]` を維持すること）。
4. **納品前ヘルスチェックの安全網**：エクスポート前には必ず `project_health_check`（リンク切れ・黒フレーム・タイトルセーフゾーン・ラウドネスリスク検査）と `get_scopes`（白飛び・色被り防止）を呼び出し、リスクの高い複雑編集では `draft_session` で Diff をレビューしてから Commit すること。

---

## 4. ソフト内蔵 5 大ケースライブラリと MCP `#65 case_library` ワンクリック再現

上記 5 大実在コミュニティケースの専用軽量 HD 素材（25 ファイル、`9.47 MB`、`electron-builder.yml` によりパッケージ同梱）およびパス非依存 `.room.json` プロジェクトテンプレートは **`samples/cases/`** に直接内蔵されています（インデックス：[samples/INDEX.md](../../../../samples/INDEX.md)）。コマンドラインや手動での素材準備は不要で、アプリを起動するだけですぐに体験できます：

### 4.1 デスクトップ版ワンクリック読み込み＆「✨ AI Magic Replay」
- **2 つの導線**：左側の MEDIA パネルヘッダーにある **`案例库 / Cases`** をクリックするか、空プロジェクトのガイド領域にある **`✨ 浏览 5 大社区案例库`** をクリックします（6 言語切替・5 種類の高コントラストテーマ・カテゴリ絞り込み・`1280×720` 小画面での自動スクロールに対応）。
- **2 種類の読み込みモード**：
  1. **「プロジェクトを開く（Open Project）」**：完全なマルチトラックタイムライン、カラーグレーディング、クロマキー、字幕、ビートマーカーを一瞬で読み込み、そのまま `Space` によるリアルタイム再生や単一ステップ `Ctrl+Z` 取り消しに対応します（テンプレートのディスクパスはクリアされるため、内蔵テンプレートを誤って上書きすることはありません）。
  2. **「✨ AI 演出再現（AI Magic Replay）」**：素材ライブラリとサムネイルを静かに準備したうえで、1:1 Editroom アニメーションパイプラインを自動連携実行します——`MagicThinking`（スポットライト暗幕 + メディアスキャン + `DotField` ドット行列 + 破線ゴーストスロット）→ `MagicShow`（14–64 匹の黄金角ミツバチ群が実サムネイルをトラックへドラッグ配置、インスペクタの重畳グレードカード調整、カット点右クリックトランジションメニュー模擬、プレビューフラッシュ選鏡）→ 定着後に `MagicNotePopover`（`Undo` / `Done`）を表示。

### 4.2 MCP `#65 case_library` と `set_ui_state({ modal: "cases" })` による完全自動呼び出し
`http://127.0.0.1:47920/mcp` または `openeditroom-cli --mcp` に接続されたあらゆる AI Agent（Claude Code / Codex / Antigravity）は、新設された **65 番ツール**を通じて全 5 ケースの列挙・オープン・ミツバチ群アニメーション再現を直接実行できます：

```json
// 1. デスクトップ版の「Cases」モーダルを開く
{ "name": "set_ui_state", "arguments": { "modal": "cases" } }

// 2. 内蔵 5 大コミュニティケース一覧を列挙（6 言語メタデータ・ハイライトタグ・推奨出力仕様を含む）
{ "name": "case_library", "arguments": { "action": "list" } }

// 3. ケース 4 グリーンバックポッドキャストプロジェクトを直接読み込む（クリーンな Undo ポイントを記録し、いつでも取り消し可能）
{ "name": "case_library", "arguments": { "action": "load", "case_id": "case4_podcast_greenscreen" } }

// 4. ケース 2『Time Kintsugi』を AI ミツバチ群演出モードで再現（MagicThinking -> MagicShow -> MagicNotePopover を連動起動）
{ "name": "case_library", "arguments": { "action": "load", "case_id": "case2_kobin_kintsugi", "animate": true } }
```

- **利用可能な `case_id` 列挙**：`case1_kiwi_vertical`、`case2_kobin_kintsugi`、`case3_birthday_montage`、`case4_podcast_greenscreen`、`case5_alpine_hdr_headless`。
- **検収レポート**：全量デュアルトラック自己テスト（`pnpm selftest` 159/159、`pnpm test:mcp` 36/36 `7.24s`）および 6 フレーム原画像目視レビューの詳細は [08-内置5大社区案例库双轨自测与视觉审片报告.md](../../../测试/08-内置5大社区案例库双轨自测与视觉审片报告.md) を参照してください。
