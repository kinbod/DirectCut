> **言語 / Languages**: [English](../../en/guides/04-mcp-83-tools-agent-guide.md) · [简体中文](../../../培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md) · **日本語** · [한국어](../../ko/guides/04-mcp-83-tools-agent-guide.md)

# DirectCut 83ツール MCP 外部 AI エージェント連携・落とし穴回避実践ガイド（`v1.0.0+`）

> **対象読者**：MCP 経由で DirectCut を制御する外部 AI コーディング／制作エージェント（**Claude Code、Codex CLI、Cursor、Antigravity、Windsurf、または独自 Agent**）およびその開発者。
> **英語マシン向けクイックリファレンス**：[docs/AI_AGENT_GUIDE.md](../AI_AGENT_GUIDE.md)

---

## 1. まず正確なメンタルモデルを構築する：DirectCut とは何か、強みと境界はどこか

DirectCut は 100% ローカル動作・MIT オープンソースの **C++20 + WebGPU (`wgpu-native`) + FFmpeg 9.1 LGPL + `miniaudio`** AI ネイティブ NLE ワークベンチであり、ソフトウェア全体の **83/83 項目にわたる編集・カラーグレーディング・VFX・オーディオ・書き出し・品質検査機能**をすべて MCP に公開しています。

| タスク種別 | 推奨戦略 | 理由 |
| :--- | :--- | :--- |
| **ショートドラマ総集編 / AI MV / デジタルヒューマン解説 / ポッドキャスト無音カット / 2画面同期比較レビュー / 9:16 顔回避縦型編集** | **100% すべて DirectCut ネイティブで完結** | WebGPU 合成 + NVENC 書き出しで実測 `52–107 fps`（Python/FFmpeg/Remotion 比で `4.3×–14.6×` 高速）、全編 **`0.0 ms`** の完全ゼロドリフト同期、`-14.0 LUFS / <= -2.0 dBTP` の放送基準を一発クリアし、人間がいつでもデスクトップ版で微調整できるよう `.dcut` + `.room` オープンプロジェクトを同時保持します。 |
| **重厚なコード駆動データ可視化長尺映像**（スクロール数値、SVG 曲線描画、CSS 3D パースカメラの呼吸揺れ、スポットライトぼかしカード） | **ハイブリッド黄金アーキテクチャ：上流コードエンジン（Remotion / Three.js / Blender）で高モーションのインフォグラフィック短尺パートのみ出力 + DirectCut で全編マルチトラック総組立とミキシング書き出しを担当** | DirectCut は 2D トラック型 NLE エンジン（9属性の3次ベジェキーフレームを含む）であり、Chromium DOM/SVG エンジンを内蔵しません。`>6s` の静的 PNG カードを大量に詰め込むとデータアニメーションが欠如するだけでなく、`verify_export_qa` も正直に `FREEZE_FRAMES` を報告します。 |

---

## 2. 30秒で選べる2つの接続方式（HTTP リアルタイム可視 vs Headless ヘッドレス）

### 方式 A：Streamable HTTP MCP（デスクトップ版に接続、WYSIWYG リアルタイムプレビュー + ゴーストトラックアニメーション）
DirectCut デスクトップ版を起動すると自動的にローカルループバック `http://127.0.0.1:47920/mcp` で待ち受けます（アプリ内のワンクリック設定ウィザードから各クライアントへ自動書き込みも可能）：

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

- **セッションヘッダーの透過受け渡し**：初回 `initialize` レスポンスで `Mcp-Session-Id` が返るため、以降すべての `tools/call` で HTTP Header にそのまま載せて返送してください。
- **サンドボックス仮編集（強く推奨）**：まず `draft_session({ action: "open" })` を呼んで `token` を取得し、一括変更リクエストをすべて `http://127.0.0.1:47920/mcp?draft=<token>` へ送信します。確認して問題なければ `commit`、不満があればワンクリック `discard` でメインタイムラインを一切汚染しません。
- **自動化スクリプトの隔離マルチ起動（Windows）**：ユーザーが編集中のメインウィンドウを汚染しないよう、Electron 起動時に環境変数 `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`、`DIRECTCUT_NO_QUIT_PROMPT=1`、`DIRECTCUT_MCP_PORT=<空きポート>` を設定し、`--user-data-dir=<一時ディレクトリ>` を渡します。標準出力から `MCP Server listening at http://127.0.0.1:<port>/mcp` を取得すれば完全に隔離実行できます。

### 方式 B：Headless Stdio MCP（ウィンドウなしの純粋バックグラウンドバッチ処理）
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "antigravity"]
    }
  }
}
```

---

## 3. 外部 AI エージェントの「ブラインドカット」を防ぐ6ステップ黄金 SOP

1. **プロジェクト作成とトラック構成確認**：`new_project({ title, width, height, fps, hdr })` → `get_project()` で初期トラック数を確認 → 必要に応じて `add_track({ kind: "video" | "audio" })`。
2. **バッチインポートとパスマッピング**：`import_media({ paths })`（1バッチ `<= 25` ファイル推奨）→ `list_media()` で小文字・スラッシュ統一パスを使って `path -> asset.id` をマッピング。
3. **見てから切る（ブラインドカット厳禁）**：編集を入れる前に必ず `look_at_media` でコンタクトシートを確認し、`analyze_media` で BPM／ハイライト／無音区間を取得するか、`get_transcript` で単語単位のタイムスタンプを読み取ります。
4. **サンドボックス内での順次配置と元音声の分離削除**：
   - 速度変更を伴う場合は厳格に **`add_clip` → 即座に `set_speed(..., preserve_pitch: true)` → 新しい `end` を取得 → 次のクリップを配置** の順を守ります。すべて並べてから一括で速度変更してタイムラインをズレさせる行為は厳禁です。
   - 動画素材に元音声が含まれているが外部の精細マルチトラック音声を当てる場合、`add_clip` が返す `added` 配列に `A*` 音声クリップがあるか確認し、あれば直後に `detach_audio({ clip_id: vClip.id })` + `delete_clips({ clip_ids: [aClip.id], ripple: false })` を実行します。
5. **多角的セルフチェック + デュアルプロジェクト保存**：
   - `draft_session({ action: "commit", token })` で確定；
   - `get_frame` / `view_contact_sheet` で冒頭・中盤・末尾のフレームを抜き取り検査し、`get_scopes` で露出と色被りを確認；
   - `project_health_check({ auto_fix: false, check_loudness: true })` でリンク切れ・黒画面・音割れを除外；
   - **`.dcut` と `.room` の両方を必ず同期保存**（`save_project` を2回実行）し、人間がいつでもデスクトップ版で微調整を続けられる状態を保ちます。
6. **ハードウェア書き出し + QA クローズドループ**：
   - `export({ ..., wait: false })` を呼び出し → `export_status` を `raw_status === "done"` になるまでポーリング → `verify_export_qa` で解像度、フレームレート、黒フレーム、フリーズフレーム、セーフゾーン、最終ラウドネスを検証します。

---

## 4. 実機検証で判明した落とし穴回避＆精密換算マニュアル（手戻りを90%削減）

### 落とし穴 1：`add_*` ツールごとの戻り値構造の差異（および新パッチ互換の書き方）
- `add_clip` は `{"added": [{ "id": "...", "track": "V1", "start": 0, "end": 4.2 }, ...]}`（映像・音声の連動ペアを含む**配列**）を返します；
- `add_solid` は `[{ "id": "...", ... }]`（クリップ配列）を返します；
- `add_title` は統合された後方互換レスポンスへアップグレード済みです：`{"clip_id": "...", "added": { "id": "...", "track": "V4", "start": ..., "end": ... }, "clips": [...]}`。
- **推奨される汎用 ID 取得パターン**：
  - タイトル：`const titleId = res.parsed?.clip_id || res.parsed?.added?.id || res.parsed?.added?.[0]?.id`
  - さらに **`add_title` はオプション引数 `x`（`0..1`）、`y`（`0..1`）、`color`（`#RRGGBB`）、`bold` を直接サポートするようになったため**、2トラックの主タイトル・副タイトルを1ステップで配置でき、デフォルト `(0.5, 0.5)` に重なって溜まる問題を回避できます。

### 落とし穴 2：カスタム 32³ `.cube` 3D LUT を当てる際は `lut` ではなく `look` を渡す！
- `set_grade` の内蔵ルックと外部 `.cube` LUT は **`look`** パラメータ + **`look_intensity`**（`0.0..1.0`）を共用します：
  ```json
  { "name": "set_grade", "arguments": { "clip_id": "<CLIP_ID>", "look": "C:/luts/drama_35mm_soft_toe.cube", "look_intensity": 1.0 } }
  ```
- **実測の恩恵**：Python/CPU 版の 35mm ソフトトゥ（`k_toe`）+ `tanh` ハイライトソフトショルダー + ハイライト彩度抑制カーブを `32³ .cube` にベイクして `set_grade` へ渡すと、DirectCut の WebGPU `grade_lut.wgsl` 上で単フレーム誤差わずか **`MAE = 0.309 / 255`** を達成。4ショットのショートドラマで CPU 光学スタック原本と比較した全画面 `SSIM` が `0.8215` から **`0.9743`（最高 `0.9827`）** へ急上昇し、同時に `6.6×` 高速化しました！

### 落とし穴 3：`set_fx_stack` のシネマ光学パラメータ安全域（暗部シーンに全デフォルト値を重ねない）
- `fx_post.wgsl` のデフォルトしきい値は汎用スタイライズ寄りのため、暗所の実写ポートレートに高強度で重ねるとシャドウの黒潰れや彩度過多を起こしやすくなります：
  - `halation`：デフォルトしきい値 `0.58` では中間〜明部の肌色が赤みを帯びるため、実写映画調では明示的に `params: { threshold: 0.76 }` + `intensity: 0.04~0.06` を渡します；
  - `vignette`：デフォルト `r_inner = 0.32` から暗くなり始めるため、自然な映画ビネットには `params: { radius: 0.95, softness: 0.55 }` + `intensity: 0.05~0.07` を渡します；
  - `film_grain`：繊細な 35mm 銀塩粒子は `intensity: 0.03~0.05` に抑えます；
  - `clarity`：RGB 全チャンネルのコントラストを強めるため、暗所ドラマでは無効または `<= 0.08` 推奨（トーンカーブは 3D LUT に委ねます）。

### 落とし穴 4：`set_transition` で `Nothing ends where this clip starts on its track` エラーが出る
- DirectCut は同一トラック上の隣接する2つのクリップが頭と尾で隙間なく厳密に接していること（フレーム整合）を要求します。
- **正しい対処法**：必ず直前の `add_clip` が返したオブジェクト内の **`actualEnd`** を次クリップの `start` として使用し、浮動小数点加算を手動で積み上げないこと。またトランジション長は `Math.min(reqDur, prevDur * 0.4, curDur * 0.4)` に厳密クランプしてください。

### 落とし穴 5：`set_captions`（`ffmpeg_ass` エンジン）のフォントサイズと `MarginV` の精密換算
- `libass` の `Fontsize` は Windows GDI の行全体の高さで計算されるため、視覚的な実字高は CSS `fontSize` の約 **`0.78×`** になります：
  - 映画風の枠なし1行ドラマ字幕：`preset: "cinema_clean", size: 52, outline_width: 2.0`；
  - 1080p 解説・チュートリアル向け高視認性大文字（CSS `64px` 相当）：**`size: 72~76, outline_width: 4.5~5.5`** を推奨。
- DirectCut 内部で下余白を計算する精密式（`ffmpeg_filter.cpp:449`）：
  $$\text{MarginV} = \mathrm{round}\big((1 - \text{position}) \times H - 0.35 \times \text{size}\big)$$
  - 例として 1080p 環境で `MarginV = 120px`（`size = 52`）に厳密一致させたい場合は逆算して **`position = 0.872`** を渡し、解説映像の `top = 922`（下余白 `~94px`）に合わせる場合は **`position = 0.89`** を渡します。

### 落とし穴 6：左右2画面分割とピクチャーインピクチャーは `set_pixel_slot` を優先使用する
- `set_transform` の正規化移動量・スケールを手計算する代わりに、直接以下を呼び出します：
  ```json
  { "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<CLIP_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
  ```
- `rect` / `rounded` / `circle` の3種のクロップ形状に対応し、透過 RGBA HUD PNG とピクセル単位で正確に密着、CPU スケーリング負荷ゼロです。ループ背景素材を敷く場合は1回あたりの長さを `srcDur - 2/fps` 以内に抑え、フレームグリッドへ揃えてください。

### 落とし穴 7：放送基準ゼロドリフト書き出しの黄金パラメータ
```json
{
  "name": "export",
  "arguments": {
    "output_path": "E:/out/master_1080p.mp4",
    "format": "mp4",
    "shape": "original",
    "height": 1080,
    "codec": "h264",
    "color_space": "sdr",
    "quality": "high",
    "include_audio": true,
    "loudness": -14.0,
    "mastering_engine": "ffmpeg_avfilter",
    "subtitle_engine": "ffmpeg_ass",
    "wait": false
  }
}
```
- `BT.709 / BT.2020` 全工程での `sws_setColorspaceDetails` カラーマトリクス精密校正と組み合わせることで、実測全編 **`0.0 ms` 完全音画同期、`-14.0 LUFS`、`<= -2.0 dBTP`、標準 `BT.709 (tv)` 準拠出力**を達成しています。

---

## 5. 高頻度3ジャンルの構成テンプレート早見表

1. **ナラティブショートドラマ / AI MV（映像1トラック + 音声3–4トラック）**：`V1` ストレートカット + `set_grade(look=".cube")` + 控えめな `halation/vignette/film_grain`；`A1` セリフ（`ffmpeg_filter` で `broadcast_voice` または `highpass` 適用可）、`A2–A4` に環境音ノイズフロア、Foley、`450ms` 先行 J-Cut サウンドスケープを分離配置；`set_captions("cinema_clean")` + `ffmpeg_ass`。
2. **左右2画面比較レビュー大作（映像4トラック + 音声1–2トラック）**：`V1` `add_solid` 単色下地 → `V2` 左スロット `set_pixel_slot(0, 244, 960, 540)` → `V3` 右スロット `set_pixel_slot(960, 244, 960, 540)` → `V4` 1920×1080 透過 HUD PNG → `A1` 48kHz 同期原音 + `set_marker` チャプターマーカー。
3. **ディープ解説・教育ハイブリッド総組立（映像6トラック + 音声3トラック）**：`V1` ホスト解説カット + ブループリント／白紙下地 + Remotion 書き出しの高モーションインフォグラフィック短尺動画（`set_transition` 16種 GPU トランジション併用）→ `V2/V3` 2画面実写比較 `set_pixel_slot` → `V4/V5` `add_title` ワンステップ配置の主・副モーションタイトル + 透過 HUD → `V6` 右下常駐スタンプ → `A1` ボイス（`broadcast_voice`）+ `A2/A3` 衝突回避交互キュー SFX → `set_captions` + NVENC 超高速総組立。
