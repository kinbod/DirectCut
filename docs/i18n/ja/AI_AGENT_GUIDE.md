> **言語 / Languages**: [English](../../AI_AGENT_GUIDE.md) · [简体中文](../zh-CN/AI_AGENT_GUIDE.md) · **日本語** · [한국어](../ko/AI_AGENT_GUIDE.md)

# DirectCut AI エージェントガイド（`v2.4.0` · 141/141 統一 SSOT MCP）

> **目的**：外部 AI エージェント（**Claude Code、Codex CLI、Cursor、Antigravity、Windsurf、独自 MCP クライアント**）が単一 `:47920` エンドポイント経由で **DirectCut `v2.4.0`** の **2D 俯瞰ブロッキング＆12 種カバレッジ（`#127`）・Overnight Batch Hunt 夜間バッチ選定＆晨報（`#117`）・カラー自動一致／BGM 小節ループ／FCP7・EDL・ZIP 交換出力（`#19`/`#27`/`#29`）・ワンクリック Website Sizzle（`#141`）・5 プリセット（`#136`）**、**タイムライン上インプレイス生成編集（`#140`）・6 次元 Take ランク＆自動修正 Lint・Spend Desk 予算熔断／ローカル ETA 予測／平易エラー解説**・**マルチ Agent クルー（`#138`）・監督注釈（`#139`）**・**AI 制作（キャンバス `v2.5`、デュアルトラック算力ゲートウェイ、シリーズ聖書、24 テンプレート Remix＆Tela `v0.5.25+`）** と **4K60 NLE 編集** を正確に操作するためのリファレンスです。
> **詳細実践ガイド（編集コア）**：[docs/i18n/ja/guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)

---

## 1. メンタルモデルと DirectCut `v2.4.0` の強み

**DirectCut `v2.4.0`** はローカルファーストの **C++20 + WebGPU（`wgpu-native`）+ FFmpeg 9.1 LGPL + DirectML ONNX + `miniaudio`** 統合アプリであり、**全 141 機能**（5 グループ `edit[61]/studio[38]/media[12]/export[7]/system[23]` / 9 Resources / 14 互換エイリアス）が単一ポートで公開されます：

- **フィナーレ 4 モジュール（`v2.4.0`）**：`manage_stage3d`（#127：2D ブロッキング・12 種カバレッジ）、`batch_render_shots`（#117：夜間バッチ選定＆デイリーズ）、`set_grade(auto_match_timeline|toggle_as_shot)`・`auto_edit(fit_bgm_bars)`・`export(fcp7_xml|edl|interchange_zip)`、`build_website_sizzle`（#141：SSRF 防御＋5 幕自動組版）＆ `manage_providers(list_presets)`（5 プリセット）。

- **現場スマートループ 3 点セット（`v2.3.0`）**：`timeline_generative_edit`（#140：`bridge_gap` / `extend_clip` / `dub_or_retake` / `apply_take` / `list_ops`）、6 次元 Take ランク＆自動修正 Lint（`#114` / `#122` / `#134 use_clean_stretch`）、Spend Desk 予算熔断・ローカル ETA 予測・平易エラー解説（`#135` / `#136`）。

- **マルチ Agent 制作クルー＆単一 GPU 直列ロック（`system` 23 ツール）**：`manage_agent_crew`（#138：最大 4 並行 CLI デスク、`pinned` `?draft=` 分離、マージ前自動スナップショット、FIFO 単一 GPU ロック）、`manage_director_notes`（#139：`Shift+C` タイムコード/ショット/Diff 注釈）。

- **AI プリプロダクション（`studio` 36 ツール ＋ 外部 Tela `v0.5.25+` ＋ デュアルトラック算力ゲートウェイ）**：`manage_providers`（#136：`tela_remote` / `openai_compatible` / `ollama_local` / `rest_video_async`、API Key マスク保存）、`manage_series_bible`（#137：複数話共有のキャラ/衣装/声紋/スタイルロック＋`SERIES_BIBLE.md` 出力）、**24 テンプレート + Remix + フィード同期（`manage_templates`）**＆FFmpeg 接触シート VLM 分析（`adapt_short_drama`）、3 カード参照アセット、MiniMax H3-Image `4K`/`16MP` & Ideogram 4.6 dev ネイティブ Inpaint、`TaoMate-RefVSR` 2× 超解像、**ストリーミングキャンバス `v2.5`**（双方向切断解除、カスケード `stale`、`alignNodes`/`branchAb`/`fanoutStage3dCameras`、`historyAction: undo|redo`、`assignCanvasPage`）、6 新動画エンジン＆1,433f 長尺スライディングウィンドウ、同プロセス **`studio_shots_to_timeline`**。
- **4K60 NLE 編集（`edit` 61 / `media` 12 / `export` 7 / `system` 21）**：台本/文字起こし編集、左右比較/PiP、9:16 顔回避リフレーム、32³ `.cube` LUT、44 WGSL FX、32 GPU トランジション、12 宣言的 FX/トランジションパッケージ、12 文字アニメ、DirectWrite 15 言語、DirectML ONNX（SlimSAM-77 / Spleeter / Kokoro / Chatterbox・Pocket / SenseVoice / Silero-VAD / MODNet）、`-14.0 LUFS` マスタリング、**統合単一 `.dcut` v2 コンテナ**（`.room` / `.dstudio` 無損失互換）。
- **外部 Tela 安全ゲート（`manage_engine`）**：インストーラーは Tela/モデル非同梱。**5 GB** 超または未承認ライセンス時は `PENDING_USER_CONFIRMATION` を返し、未構成時は `ENGINE_NOT_CONFIGURED` を返します。

---

## 2. DirectCut `v2.0.0` MCP への接続（`:47920`）

### オプション A — デスクトップ常駐 Streamable HTTP MCP（推奨）
```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp?groups=all&compact=1"
    }
  }
}
```
- `?groups=all`：全 **135** ツール公開（省略時は編集標準 **101** ツール、`DIRECTCUT_EDIT_ONLY=1` 時デフォルト）。
- **`?compact=1`**：`tools/list` JSON を **54.0%** 削減（`157.4 KB → 72.4 KB`）。
- `?draft=<token>`：`draft_session` によるサンドボックス編集。`Mcp-Session-Id` ヘッダを以降の全リクエストに添付してください（旧 `:47921` 廃止）。
- **隔離マルチインスタンス起動（Windows）**：`DIRECTCUT_ALLOW_MULTI_INSTANCE=1`、`DIRECTCUT_NO_QUIT_PROMPT=1`、`DIRECTCUT_MCP_PORT=<free_port>`、`--user-data-dir=<temp_dir>`。

### オプション B — ヘッドレス CLI Stdio MCP
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--groups=all", "--from", "codex"]
    }
  }
}
```
*（`directcut-cli --mcp-serve --port 0` 使用時は `stdin` パイプを開いたままにしてください。）*

---

## 3. 必須の 6 ステップ安全ワークフロー

1. **初期化・点検**：`new_project({ mode: "edit"|"studio", ... })` または `get_project()`；AI 制作は `manage_engine({ action: "status", run_doctor: true })` と `directcut://project/current/canvas` を確認。
2. **取り込み＆ID マップ**：`import_media`（`<= 25`/回）→ `list_media`（制作済ショットは `studio_shots_to_timeline` で直接推軌）。
3. **カット前確認**：`look_at_media` / `analyze_media` / `get_transcript`。
4. **サンドボックス編集**：`draft_session(open)` または `batch_edit`（最大 64 ステップ原子実行）。速度変更は「配置 → 即 `set_speed` → `end` 読取 → 次配置」を厳守。
5. **視覚・健全性チェック＋統合保存**：`draft_session(commit)` → `get_frame` / `get_scopes` → `project_health_check` → `save_project`（**`.dcut` v2** ＋ 必要に応じ `.room`）。
6. **書き出し＆デュアル検品**：`export(wait: false)` → `export_status` ポーリング → `verify_export_qa` + `view_contact_sheet(review_36/108)`。

---

## 4. 重要ノウハウ＆実測計算式

| トピック | 厳密ルール |
| :--- | :--- |
| **1. `add_*` 戻り値 ID** | `add_clip` は配列 `added[]`、`add_title` は `clip_id \|\| added?.id`、`add_solid` は配列 `[{ id }]`、`split_clip` は `{ left: [], right: [] }`。 |
| **2. タイトル重ね配置** | `add_title` に `x`/`y`（`0..1`）、`color`、`bold`、`size`、`animation` を直接指定し、複数行は異なる `y`（例 `0.42`, `0.58`）を使用。 |
| **3. 32³ `.cube` LUT** | `set_grade` の **`look`** フィールドへパス渡し（`MAE = 0.309 / 255`）。 |
| **4. 光学 FX 調整** | `halation`（`intensity: 0.04, threshold: 0.76`）、`vignette`（`0.06`）、`film_grain`（`0.03..0.05`）、暗部 `clarity <= 0.10`。 |
| **5. トランジション境界** | 同一トラックで `\|prev.end - next.start\| <= 1e-4` s、`duration <= 0.4 * min(prevDur, curDur)`。 |
| **6. 字幕 `ffmpeg_ass`** | `margin_v = round((1 - position) * 1080 - size * 0.35)`（`size: 52, position: 0.872` → `120px`）。全置換時は `clear_overrides: true`。 |
| **7. ピクセルスロット/KF** | `set_pixel_slot` を優先。`auto_reframe` 後の `scale` KF は現在の `transform.scale` から開始。 |
| **8. 放送品質書き出し** | `codec: "h264", color_space: "sdr", quality: "high", loudness: -14.0, mastering_engine: "ffmpeg_avfilter", subtitle_engine: "ffmpeg_ass"`。 |

---

## 5. 本番 MCP レシピ（4 パターン）

### パターン A — 32³ `.cube` LUT＋枠なし字幕
```json
{ "name": "set_grade", "arguments": { "clip_id": "<V1_ID>", "look": "C:/luts/drama_35mm.cube", "look_intensity": 1.0 } }
{ "name": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<V1_ID>", "kind": "halation", "intensity": 0.04, "params": { "threshold": 0.76 } } }
{ "name": "set_captions", "arguments": { "preset": "cinema_clean", "motion": "none", "anchor": "bottom_center", "size": 52, "position": 0.872, "text_color": "#F4F9FE", "outline": true, "outline_width": 2.0, "outline_color": "#121212", "pill_bg": false, "edit": [{ "at": 0.5, "text": "最初のセリフ" }, { "at": 3.2, "text": " " }] } }
{ "name": "ffmpeg_filter", "arguments": { "action": "set_subtitle_engine", "engine": "ffmpeg_ass" } }
```

### パターン B — 左右比較 1080p GPU レイアウト
```json
{ "name": "add_solid", "arguments": { "color": "#0C1018", "start": 0, "duration": 35.375, "track": "V1" } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<LEFT_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
{ "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<RIGHT_ID>", "shape": "rect", "x": 960, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
```

### パターン C — 積層アニメタイトルカード
```json
{ "name": "add_title", "arguments": { "text": "メインタイトル", "start": 0.08, "duration": 2.4, "track": "V4", "size": 104, "x": 0.42, "y": 0.42, "color": "#F6FAFF", "bold": true, "animation": "rapid_zoom", "animation_duration": 0.65, "animation_accent": "#FF7A1A" } }
```

### パターン D — キャンバス `v2.5` AI 制作 → タイムライン直結
```json
{ "name": "manage_engine", "arguments": { "action": "status", "run_doctor": true } }
{ "name": "mutate_canvas_graph", "arguments": { "historyAction": "undo" } }
{ "name": "mutate_canvas_graph", "arguments": { "assignCanvasPage": { "nodeIds": ["<SHOT_NODE_ID>"], "pageId": "ep1_main" } } }
{ "name": "studio_shots_to_timeline", "arguments": { "action": "append", "video_track": "V1", "audio_track": "A1", "add_markers": true, "sync_subtitles": true } }
```

---

## 6. クイックリファレンス：全 135 統一 MCP ツール（5 グループ · 9 Resources · 14 エイリアス）

- **`edit`（61）**：`get_transcript`, `add_clip`, `add_title`, `move_clip`, `trim_clip`, `set_speed`, `set_speed_ramp`, `set_captions`, `split_clip`, `delete_clips`, `set_grade`, `list_looks`, `set_audio`, `set_transition`, `add_track`, `auto_edit`, `set_marker`, `delete_markers`, `set_in_out`, `set_effects`, `set_transform`, `set_title_style`, `freeze_frame`, `reverse_clip`, `detach_audio`, `duplicate_clip`, `set_track`, `add_solid`, `set_solid_color`, `delete_track`, `close_gaps`, `get_histogram`, `measure_loudness`, `draft_session`, `remove_silences`, `get_scopes`, `import_export_captions`, `copy_attributes`, `transcribe_media`, `magic_director`, `quick_timeline_ops`, `script_edit`, `transcript_edit`, `set_fx_stack`, `manage_keyframes`, `apply_layout_and_reframe`, `track_and_safe_zones`, `multicam_edit`, `ffmpeg_filter`, `manage_shape`, `set_clip_motion`, `manage_transition_clip`, `sound_library`, `merge_clips`, `manage_masks`, `enhance_and_stabilize`, `separate_vocals`, `generate_speech`, `record_voiceover`, `interactive_matte`, `manage_fx_packages`
- **`studio`（34）**：`get_studio_state`, `list_assets`, `import_asset`, `generate_asset_image`, `bake_refmod`, `update_asset`, `delete_asset`, `list_shots`, `add_shot`, `update_shot`, `reorder_shots`, `delete_shots`, `bind_shot_refs`, `set_shot_prompt`, `manage_takes`, `render_shot_draft`, `refine_shot`, `upscale_media`, `batch_render_shots`, `get_job_queue`, `cancel_job`, `wait_for_jobs`, `lint_h3_prompt`, `compare_takes`, `get_canvas_graph`, `mutate_canvas_graph`, `build_drama_workflow`, `apply_lip_sync`, `manage_templates`, `manage_stage3d`, `adapt_short_drama`, `manage_interactive_story`, `manage_sculta_3d`, `studio_shots_to_timeline`
- **`media`（12）**：`list_media`, `import_media`, `download_media`, `analyze_media`, `look_at_media`, `note_media`, `search_media`, `load_demo_media`, `remove_media`, `organize_media`, `relink_media`, `manage_proxies`
- **`export`（7）**：`get_frame`, `export`, `export_status`, `verify_export_qa`, `view_contact_sheet`, `manage_localization`, `list_recent_projects`
- **`system`（21）**：`get_project`, `set_sequence`, `playback`, `history`, `save_project`, `new_project`, `open_project`, `set_ui_state`, `get_workspace_state`, `batch_edit`, `project_health_check`, `case_library`, `model_manager`, `manage_tabs`, `get_telemetry`, `manage_shortcuts`, `app_updater`, `manage_versions`, `manage_timelines`, `manage_tela_workers`, `manage_engine`

**9 Resources**：`directcut://skills/{director,short-drama,motion2va,upscaler,drama-byoa,editor}`, `directcut://project/current/{state,canvas}`, `directcut://tools/groups`（＋ 7 `directstudio://` 互換）。

**14 v2.x 互換エイリアス**（`v3.0.0` 廃止予定）：`batch_studio_ops→batch_edit`, `set_studio_ui→set_ui_state`, `new_studio_project→new_project`, `open_studio_project→open_project`, `open_in_directcut→open_project`, `save_studio_project→save_project`, `export_rough_cut→export`, `export_to_directcut→export`, `verify_media_qa→verify_export_qa`, `get_shot_contact_sheet→view_contact_sheet`, `inspect_asset_frame→look_at_media`, `manage_subtitles→import_export_captions`, `synthesize_voiceover→generate_speech`, `get_hardware_and_tela_status→manage_engine`。
