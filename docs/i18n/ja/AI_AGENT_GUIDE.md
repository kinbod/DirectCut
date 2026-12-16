> **言語 / Languages**: [English](../../AI_AGENT_GUIDE.md) · [简体中文](../zh-CN/AI_AGENT_GUIDE.md) · **日本語** · [한국어](../ko/AI_AGENT_GUIDE.md)

# DirectCut AI エージェントガイド（`v1.0.0+` · 83/83 フルソフトウェア MCP）

> **目的**：本ドキュメントは外部 AI エージェント（**Claude Code、Codex CLI、Cursor、Antigravity、Windsurf、または独自 MCP クライアント**）向けに書かれており、初回からブラインドカット、スキーマ不一致、カラー／レイアウトの落とし穴を回避して **DirectCut** を正確に操作できるようにするためのリファレンスです。
> **詳細実践ガイド**：[docs/i18n/ja/guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)

---

## 1. メンタルモデルと DirectCut の得意領域

**DirectCut** はローカルファーストの **C++20 + WebGPU（`wgpu-native`）+ FFmpeg 9.1 LGPL + `miniaudio`** ノンリニア動画エディタであり、**全 83 個の機能**が MCP 経由で公開されています。

- **DirectCut を直接使う（100% ネイティブの最適領域）**：
  - マルチショットのドラマ作品、ミュージックビデオ（MV）、トーキングヘッド／ポッドキャストの粗編集・本編集（`remove_silences`、`transcript_edit`、`script_edit`）。
  - 左右比較動画、リアクションレイアウト、マルチトラック PiP（`apply_layout_and_reframe` → `set_pixel_slot`）。
  - 顔回避セーフゾーン付き 9:16 縦型リフレーム（`apply_layout_and_reframe`、`track_and_safe_zones`）。
  - GPU 32³ `.cube` 3D LUT カラーグレーディング（`set_grade`）、18 種 WGSL FX（`set_fx_stack`）、16 種 GPU トランジション（`set_transition`）、12 種プロ文字アニメーション（`add_title` + `set_title_style`）、`libass` 字幕焼き込み（`set_captions`）。
  - 放送局基準のマスタリング（`-14.0 LUFS`、`<= -1.3 dBTP`、`0.0 ms` A/V ズレ、BT.709/BT.2020 色域マトリクス）と非破壊 **`.dcut` + `.room`** オープンプロジェクトファイル。
- **必要に応じて上流モーショングラフィックスエンジンと併用する**：
  - DirectCut は **2D トラック型 NLE**（9 プロパティの 3 次ベジェキーフレーム対応）であり、Chromium HTML/CSS3D/SVG DOM レンダラーでは**ありません**。
  - 複雑なコード駆動のアニメーションチャート、数値カウントアップ、3D 透視カメラ揺れ、SVG パス描画インフォグラフィックが必要な場合は、その短いアニメ区間だけを Remotion / Three.js / Blender で書き出し、全体の構成、話者映像、並列 B-roll、トランジション、音声ミックス、NVENC 書き出しは DirectCut 内で統合してください。
  - *注意*：`verify_export_qa` で `100/100` を狙う場合、動きのない静止 PNG インフォグラフィックを V1 に長時間（`> 6s`）配置しないでください。QA ゲートが長い静止画を意図的に `FREEZE_FRAMES` として検出します。

---

## 2. DirectCut MCP への接続（2 種類のトランスポート）

### オプション A — デスクトップ常駐 Streamable HTTP MCP（視覚フィードバック推奨）
DirectCut Desktop を起動すると、ループバック MCP が `http://127.0.0.1:47920/mcp` で自動起動します：

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

- **プロトコル詳細**：JSON-RPC 2.0 `POST /mcp`。レスポンスヘッダの `Mcp-Session-Id` を保存し、以降の呼び出しで必ず送信してください。
- **ドラフトサンドボックス**：`draft_session({ action: "open" })` を呼んで `token` を取得し、複数ステップの編集を行う間 `/mcp` URL に `?draft=<token>` を付与します。最後に `draft_session({ action: "commit", token })` または `"discard"` で確定／破棄します。
- **隔離されたヘッドレス／CI マルチインスタンス起動（Windows）**：環境変数 `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`、`DIRECTCUT_NO_QUIT_PROMPT=1`、`DIRECTCUT_MCP_PORT=<free_port>` を設定し、Electron に `--user-data-dir=<temp_dir>` を渡して、stdout/stderr から `MCP Server listening at http://127.0.0.1:<port>/mcp` を読み取ります。

### オプション B — ヘッドレス CLI Stdio MCP（GUI ウィンドウなし）
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "codex"]
    }
  }
}
```

---

## 3. 必須の 6 ステップ安全ワークフロー（ブラインドカット厳禁）

1. **初期化とトラック構成**：`new_project({ title, width, height, fps, hdr })` を呼び、`get_project()` を確認したうえで `add_track({ kind: "video" | "audio" })` により必要なトラックを追加します。
2. **一括インポートと ID マップ作成**：`import_media({ paths })`（1 回あたり `<= 25` パスに分割）を呼び、続いて `list_media()` で正規化済みファイルパスと `asset.id` を対応付けます。
3. **カット前の内容確認**：イン／アウト点を決める前に、`look_at_media`（コンタクトシート）、`analyze_media`（BPM／ピーク／無音区間）、または `get_transcript` を実行します。
4. **ドラフト内での編集ステージング**：
   - `draft_session({ action: "open" })` を開きます。
   - クリップ速度を変更する場合は、**必ず「クリップ配置 → 直後に `set_speed(..., preserve_pitch: true)` → 更新後の `end` を読み取る → 次のクリップを配置」の順**で実行し、後続クリップがズレないようにします。
   - 音声ストリームを含む映像を無音 B-roll として配置する際は、`add_clip` の戻り値 `added` を確認し、連動した `A*` クリップが生成された場合は `detach_audio({ clip_id: vClip.id })` の後に `delete_clips({ clip_ids: [aClip.id], ripple: false })` を実行します。
5. **視覚・健全性チェック＋デュアル保存**：
   - ドラフトを確定します（`draft_session({ action: "commit", token })`）。
   - `get_frame` / `view_contact_sheet` でフレームを、`get_scopes` でスコープと色味を確認します。
   - `project_health_check({ auto_fix: false, check_loudness: true })` を実行します。
   - 人手がいつでもデスクトップ UI で開いて微調整できるよう、`save_project({ path })` で `.dcut` と `.room` の両方を必ず保存します。
6. **ハードウェア書き出し＆自動 QA**：
   - `export({ ..., wait: false })` を呼び、`export_status({ action: "status", job_id })` を `raw_status === "done"` までポーリングした後、`verify_export_qa` を実行します。

---

## 4. 重要ノウハウ＆実測パラメータ計算式

| トピック | 厳密ルール / 回避すべき落とし穴 |
| :--- | :--- |
| **1. `add_*` ツールの戻り値 ID 形式** | `add_clip` は `{ added: [{ id, track, start, end }, ...] }`（配列；`V*` と `A*` の連動クリップの両方を含む場合あり）を返します。`add_title` は `{ clip_id, added: { id, track, start, end }, clips: [...] }` を返すため、`res.clip_id \|\| res.added?.id \|\| res.added?.[0]?.id` を参照してください。`add_solid` は配列 `[{ id, ... }]` を返します。 |
| **2. 重なりを防ぐタイトル配置** | `add_title` は **1 回の呼び出しで** `x`（`0..1`、中央基準）、`y`（`0..1`、中央基準）、`color`（`#RRGGBB`）、`bold`、`size`、`animation` を直接受け取れます（後から `set_title_style` で微調整も可）。デフォルト `(x, y)` は `(0.5, 0.5)` です。`V4`/`V5` にタイトルとサブタイトルを重ねる場合は、必ず異なる `y` 値（例：`0.42` と `0.58`）を指定してください。 |
| **3. 32³ `.cube` 3D LUT の読み込み** | `.cube` ファイルパスは `set_grade` の **`look`** フィールド（`lut` ではない）に渡します：`set_grade({ clip_id, look: "path/to/film.cube", look_intensity: 1.0 })`。DirectCut の `grade_lut.wgsl` は GPU 上で 32³ LUT を `MAE = 0.309 / 255` の精度で実行します。 |
| **4. シネマ光学向け `set_fx_stack` 調整** | `fx_post.wgsl` のデフォルトしきい値は汎用編集向けに強めです。ソフトトウ `.cube` LUT と併用して控えめな 35mm フィルム光学表現を行う場合は明示的に指定してください：`halation`（`intensity: 0.04`, `params: { threshold: 0.76 }`）、`vignette`（`intensity: 0.06`, `params: { radius: 0.95, softness: 0.55 }`）、`film_grain`（`intensity: 0.03..0.05`）。暗部シーンでは `clarity <= 0.10` に抑えてください（RGB 空間で演算されるため）。 |
| **5. `set_transition` 厳密境界ガード** | `set_transition` は対象クリップの `start` が同一トラック上の前クリップの**フレームスナップ済み実測 `end`**（浮動小数点の積算ではなく、`add_clip` が返す `actualEnd`）と一致し、かつ `duration <= 0.4 * min(prevDur, curDur)` であることを要求します。 |
| **6. `set_captions`（`ffmpeg_ass`）のサイズと下マージン** | 1080p の `libass` では `Fontsize` が GDI 行高全体（CSS `fontSize` の約 `0.78×`）を基準にします。CSS `64px` 太字字幕に合わせるには `size: 72..76`、`outline_width: 4.5..5.5` を指定します。正確な下マージン式：`margin_v = round((1 - position) * 1080 - size * 0.35)`。`size = 52` で `MarginV = 120px` に合わせるには `position: 0.872` を渡します。 |
| **7. スプリット画面・PiP の精密ピクセル配置** | キャンバス実ピクセル座標（`1920×1080`）を直接指定できる `apply_layout_and_reframe({ action: "set_pixel_slot", clip_id, shape: "rect"\|"rounded"\|"circle", x, y, width, height, focus_y })` を推奨します。短い B-roll をループ配置する際は、各ループをフレーム境界にスナップした `srcDur - 2/fps` にトリムしてください。 |
| **8. 放送品質の書き出しレシピ** | 常に `codec: "h264"`, `color_space: "sdr"`, `quality: "high"`, `loudness: -14.0`, `mastering_engine: "ffmpeg_avfilter"`, `subtitle_engine: "ffmpeg_ass"` を指定します。`0.0 ms` A/V ズレ、`-14.0 LUFS`、`<= -2.0 dBTP`、正確な `BT.709` マトリクスタグ付けが得られます。 |

---

## 5. コピペ可能な MCP レシピ（本番 3 パターン）

### パターン A — 32³ `.cube` LUT＋枠なし字幕のシネマドラマカット
```json
// 1. 35mm フィルム・ソフトトウ .cube LUT を適用
{ "name": "set_grade", "arguments": { "clip_id": "<V1_ID>", "look": "C:/luts/drama_35mm.cube", "look_intensity": 1.0 } }
// 2. 控えめな光学ハレーション＆グレイン
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "halation", "intensity": 0.04, "params": { "threshold": 0.76 } } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "film_grain", "intensity": 0.04 } }
// 3. シネマ枠なし字幕（1080p で MarginV = 120px）
{ "name": "set_captions", "arguments": { "preset": "cinema_clean", "motion": "none", "anchor": "bottom_center", "size": 52, "position": 0.872, "text_color": "#F4F9FE", "outline": true, "outline_width": 2.0, "outline_color": "#121212", "pill_bg": false, "edit": [{ "at": 0.5, "text": "最初のセリフ" }, { "at": 3.2, "text": " " }] } }
{ "name": "ffmpeg_filter", "arguments": { "action": "set_subtitle_engine", "engine": "ffmpeg_ass" } }
```

### パターン B — 1080p GPU 左右比較レイアウト（OpenCV オーバーヘッドゼロ）
```json
// V1 単色背景 + V2 左スロット + V3 右スロット + V4 透過 RGBA HUD PNG
{ "name": "add_solid", "arguments": { "color": "#0C1018", "start": 0, "duration": 35.375, "track": "V1" } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<LEFT_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<RIGHT_ID>", "shape": "rect", "x": 960, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
```

### パターン C — 積層アニメタイトルカード（一発配置＋プロ演出）
```json
{ "name": "add_title", "arguments": { "text": "メインタイトル例", "start": 0.08, "duration": 2.4, "track": "V4", "size": 104, "x": 0.42, "y": 0.42, "color": "#F6FAFF", "bold": true, "animation": "rapid_zoom", "animation_duration": 0.65, "animation_accent": "#FF7A1A" } }
{ "name": "add_title", "arguments": { "text": "サブタイトル説明", "start": 0.25, "duration": 2.2, "track": "V5", "size": 48, "x": 0.42, "y": 0.58, "color": "#FFC44E", "bold": true, "animation": "blur_reveal", "animation_duration": 0.55 } }
```

---

## 6. クイックリファレンス：全 83 MCP ツール一覧

- **メディア＆AI 解析（12）**：`list_media`, `import_media`, `download_media`, `analyze_media`, `get_transcript`, `look_at_media`, `note_media`, `search_media`, `organize_media`, `relink_media`, `transcribe_media`, `model_manager`
- **タイムライン・台本・マルチカム（25）**：`get_project`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `split_clip`, `delete_clips`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `add_track`, `set_track`, `delete_track`, `add_solid`, `set_solid_color`, `close_gaps`, `set_in_out`, `set_marker`, `delete_markers`, `set_sequence`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `multicam_edit`
- **FX・カラー・キーフレーム・構図（16）**：`set_speed`, `set_speed_ramp`, `set_captions`, `import_export_captions`, `set_grade`, `list_looks`, `set_effects`, `set_transform`, `set_transition`, `set_title_style`, `copy_attributes`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `ffmpeg_filter`
- **オーディオ・スコープ・書き出し（10）**：`set_audio`, `remove_silences`, `measure_loudness`, `get_frame`, `get_histogram`, `get_scopes`, `view_contact_sheet`, `export`, `export_status`, `verify_export_qa`
- **ディレクター・サンドボックス・UI 制御（20）**：`auto_edit`, `magic_director`, `batch_edit`, `draft_session`, `history`, `playback`, `new_project`, `open_project`, `save_project`, `load_demo_media`, `remove_media`, `project_health_check`, `case_library`, `manage_versions`, `set_ui_state`, `get_workspace_state`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`
