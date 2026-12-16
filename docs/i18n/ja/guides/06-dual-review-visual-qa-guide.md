> **言語 / Languages**: [English](../../en/guides/06-dual-review-visual-qa-guide.md) · [简体中文](../../../培训/06-DirectCut-双工视觉二审闭环实战指南.md) · **日本語** · [한국어](../../ko/guides/06-dual-review-visual-qa-guide.md)

# DirectCut デュアルレビュー視覚二次査読クローズドループ実践ガイド（`v1.1.0+`）

> **著者**：方知微（DirectCut Project）  
> **対象ツール**：`#75 verify_export_qa` · `#76 view_contact_sheet` · `#41 draft_session` · `#44 batch_edit`

AI 自動編集ワークフローでは、初編集を担当するディレクターエージェントが「クリップがトラックに乗っているか、セリフが繋がっているか」ばかりに気を取られ、**単一カメラが 4.2 秒以上動かず静止（テンポが単調）**、**局所的なハイライト白飛び（露出オーバー）**、**下部字幕の垂直位置がカット間で上下に跳ねる**といった、「一見編集が終わっているが完成映像の質感が低い」問題を見落としがちです。

DirectCut は **「機械による定量ヘルスチェック + 高密度コンタクトシート視覚二次査読 + `?draft=` サンドボックス定点修正」** を軸とした **デュアルレビュー・クローズドループ（Dual-Review Loop）** を構築し、「初編集制作モデル」と「独立視覚査読モデル」の職責を分離して事実データに基づき完成映像を磨き上げます。

---

## 1. クローズドループ・アーキテクチャ全体像

```text
初編集ディレクターが試作映像を書き出し (export)
   │
   ▼
[機械定量チェック] #75 verify_export_qa (シングルパス FFmpeg + BS.1770-4)
   ├─ 黒フレーム / フリーズフレーム / >4.2s 単調静止カット / 露出オーバー / 字幕 Y 跳躍 / 無音 / クリッピング
   └─ 構造化 repair_patches[] を自動生成 (time、suggested_tool、arguments_hint を含む)
   │
   ▼
[高密度図版展開] #76 view_contact_sheet (review_36 / review_108)
   └─ source="file" 完成映像直接スキャン対応、6×6 で自動改ページし review_sheet_01.jpg..NN.jpg へ保存
   │
   ▼
[独立視覚二次査読] 外部ビジョンモデル / 人間の査読者が 36/108 枚図版 + repair_patches を検証
   │
   ▼
[サンドボックス定点修正] #41 draft_session(create) → #44 batch_edit / set_grade / set_transform / set_captions
   └─ 問題なければ commit、そうでなければ discard でロールバック → 再書き出し・再検査で完了承認
```

---

## 2. 二大コアツールのアップグレード詳細

### 2.1 `#76 view_contact_sheet`：36 / 108 フレーム改ページ査読図版＆完成動画直接スキャン

アップグレードされた `view_contact_sheet` は、MCP レスポンス内で直接 Base64 JPEG を返してマルチモーダルモデルに即座に読ませることも、`output_dir` を指定して人間やバッチ査読用にディスクへ永続書き出しすることも可能です。

| パラメータ | 型 / 選択肢 | デフォルト値 | 説明 |
| :--- | :--- | :--- | :--- |
| `source` | `"timeline"` \| `"asset"` \| `"file"` | `"timeline"` | `"file"` モードを新設。プロジェクト未作成でも任意の MP4/MOV 完成動画を直接スキャン可能 |
| `path` | `string` | `""` | `source="file"` 時に必須。完成動画の絶対パス |
| `preset` | `"custom"` \| `"review_36"` \| `"review_108"` | `"custom"` | `review_36` はデフォルト `36` 枚（6×6 が1枚）；`review_108` はデフォルト `108` 枚（6×6 が3枚） |
| `count` | `integer (1..108)` | `6`（`review_36`=36、`review_108`=108） | 全編または指定区間内から均等サンプリングする総フレーム数 |
| `cols` | `integer (1..8)` | `3`（プリセット時は `6`） | 1ページあたりの列数 |
| `frames_per_sheet` | `integer (1..36)` | `36` | 1ページあたり最大タイル数。`count > frames_per_sheet` で自動改ページ |
| `tile_width` | `integer (120..640)` | `320`（プリセット時は `240`） | 各サムネイルタイルの幅（自動偶数アライメント） |
| `jpeg_quality` | `integer (2..15)` | `5` | FFmpeg MJPEG 品質係数。値が小さいほど高精細・シャープ |
| `output_dir` | `string` | `""` | 任意出力先ディレクトリ。指定時は `review_sheet_01.jpg`..`review_sheet_NN.jpg` を保存し `sheets[].path` にパスを返す |

**戻り値 JSON の主要フィールド**：
- `sheet_count`：総ページ数（例：`review_108` では `3` を返却）
- `sheets[]`：各ページのメタデータ配列（`sheet_index`、`width`、`height`、`cols`、`rows`、`frame_start`、`frame_end`、`count`、`bytes` および任意 `path`）
- `tiles[]`：各コマのサンプリングインデックス、所属ページ番号、角ラベル `label`（例：`[1] 0.00s`）および精密タイムスタンプ `time`

### 2.2 `#75 verify_export_qa`：単調静止カット / 露出オーバー / 字幕跳躍 ＆ `repair_patches`

`verify_export_qa` は従来のシングルパス FFmpeg + BS.1770-4 デコード走査（黒画面、フリーズフレーム、無音、トゥルーピーククリッピング `> -0.3 dBTP`、ラウドネス偏差、コンテナ仕様不一致、5% セーフゾーン外文字見切れ）に加え、新たに3大映像リズム・光学品質指標を追加しました。すべての新規しきい値は `<= 0` を渡すことで個別に無効化できます：

| 新規パラメータ | デフォルト値 | 検出対象 & 出力指標 | 発報アラート `code` |
| :--- | :--- | :--- | :--- |
| `max_static_shot_sec` | `4.2`（秒） | 極低モーション（`mad < 6.5 && luma_delta < 10.0`）が時間超過。既に `freeze_segments` 判定済みのハードフリーズ（重複 `>= 80%`）を自動除外し、`metrics.static_shot_segments` を出力 | `STATIC_SHOT_TOO_LONG` |
| `overexposure_luma_pct` | `12.0`（`%`） | 単一フレーム内で輝度 `luma >= 245` ピクセルの割合が超過。`metrics.overexposed_frames`、`metrics.peak_overexposure_pct`、`metrics.overexposed_segments` を出力 | `OVEREXPOSED_FRAMES` |
| `subtitle_jump_ratio` | `0.06` | 非カット状態（`mad < 22.0`）で下部字幕帯の正規化垂直位置がしきい値を超えて跳躍。`metrics.subtitle_y_jumps[]`（`time`、`prev_y_norm`、`cur_y_norm`、`delta_y_norm`、`delta_px`）を出力 | `SUBTITLE_Y_JUMP` |

同時にレスポンスルートへ **`repair_patches[]`** 配列を新設し、各 `issues[]` を標準修正アクション提案へ自動マッピングします：

| `issue_code` | デフォルト `suggested_tool` | 典型的な `arguments_hint` |
| :--- | :--- | :--- |
| `STATIC_SHOT_TOO_LONG` | `set_transform` | `{ "time": ..., "scale": 1.12, "move": "inOut", "note": "Insert cut/B-roll or Ken Burns punch-in" }` |
| `OVEREXPOSED_FRAMES` | `set_grade` | `{ "time": ..., "highlights": -0.25, "exposure": -0.20 }` |
| `SUBTITLE_Y_JUMP` | `set_captions` | `{ "position": 0.84, "anchor": "bottom_center", "note": "Normalize caption vertical anchor/position" }` |
| `BLACK_FRAMES` | `close_gaps` | `{ "track": "V1", "at": ... }` |
| `FREEZE_FRAMES` | `trim_clip` | `{ "at": ..., "note": "Trim held/frozen tail or insert B-roll" }` |
| `AUDIO_CLIPPING` / `LOUDNESS_DEVIATION` | `set_audio` | `{ "target_lufs": -14.0, "true_peak_ceiling_db": -1.3 }` |
| `AUDIO_SILENCE` | `remove_silences` | `{ "threshold_db": -38.0, "min_silence_sec": 0.5 }` |

---

## 3. 5ステップ標準実践 SOP（MCP 呼び出し例付き）

### 第1ステップ：査読用サンプル映像を書き出す
まず `export` で初編集版を書き出し（高速な `mp4` / `h264_nvenc` 推奨）、出力の絶対パス（例：`E:/renders/draft_cut_v1.mp4`）を記録します。

### 第2ステップ：シングルパス定量ヘルスチェックを実行
```json
{
  "tool": "verify_export_qa",
  "arguments": {
    "path": "E:/renders/draft_cut_v1.mp4",
    "expected_width": 1920,
    "expected_height": 1080,
    "expected_fps": 60,
    "target_lufs": -14.0,
    "max_static_shot_sec": 4.2,
    "overexposure_luma_pct": 12.0,
    "subtitle_jump_ratio": 0.06
  }
}
```
> 返却値が `passed === true` かつ `score === 100` であっても、「数値基準は合格だが構図やストーリーの繋がりが不自然」というケースを防ぐため、必ず第3ステップの全体視覚セマンティック確認まで実施することを推奨します。

### 第3ステップ：36フレームまたは108フレームの高密度パノラマ図版を生成
- ショート動画（15–60s）では `review_36`（`6×6` が1枚）を推奨：
```json
{
  "tool": "view_contact_sheet",
  "arguments": {
    "source": "file",
    "path": "E:/renders/draft_cut_v1.mp4",
    "preset": "review_36",
    "output_dir": "E:/renders/review_boards"
  }
}
```
- 長尺動画（>60s）では `review_108`（`6×6` が3枚、自動で `review_sheet_01.jpg` ~ `review_sheet_03.jpg` へ改ページ出力）を推奨：
```json
{
  "tool": "view_contact_sheet",
  "arguments": {
    "source": "file",
    "path": "E:/renders/draft_cut_v1.mp4",
    "preset": "review_108",
    "output_dir": "E:/renders/review_boards"
  }
}
```

### 第4ステップ：独立二次査読モデルによる読図 ＆ `?draft=` サンドボックスでの定点修正
1. `review_sheet_*.jpg` と `repair_patches[]` をまとめて独立した視覚二次査読モデル／査読担当者へ渡し、修正が必要な時刻 `time` と対象クリップを特定します。
2. メインタイムラインプロジェクトの汚染を防ぐため、先に隔離ドラフトサンドボックスを作成します：
```json
{
  "tool": "draft_session",
  "arguments": { "action": "create", "label": "dual-review-fix" }
}
```
3. `repair_patches` の `suggested_tool` と `arguments_hint` に従い、該当クリップへ定点修正を実行します（例：4.2s 超の静止カットへ緩やかなズームインを追加、露出オーバーカットのハイライトと露出を下げる、字幕 `position=0.84` を統一するなど）。複数のアトミック操作は `batch_edit` で一括コミットできます。
4. サンドボックス内で `view_contact_sheet(source="timeline", preset="review_36")` を呼んで修正が反映されたことを確認した後、サンドボックスをメインプロジェクトへ確定統合します：
```json
{
  "tool": "draft_session",
  "arguments": { "action": "commit" }
}
```

### 第5ステップ：再書き出し＆二次検査による最終承認
正式な `export`（例：`E:/renders/final_cut_v2.mp4`）を実行し、再度 `verify_export_qa` を呼び出してすべての異常がゼロかつ `score == 100` であることを確認したら、クローズドループ完了です。

---

## 4. よくあるシーン別しきい値チューニング＆落とし穴

1. **チュートリアル画面収録 / PPT 解説などの静的画面**：UI の大きな静止表示が 4.2s を超えるのは正常な表現であるため、`max_static_shot_sec` を `10.0` に緩和するか `0` に設定して該当チェックを無効化し、無意味な `STATIC_SHOT_TOO_LONG` 減点を防ぎます。
2. **ハイコンセプトなフラッシュホワイト遷移 / 極高輝度テック系背景**：オープニングやトランジションで意図的に短時間・広面積の高輝度を演出する場合は、`overexposure_luma_pct` を `25.0` または `0`（無効）に引き上げるか、本編カット区間のみ図版と照合して目視確認してください。
3. **カット切り替わり時の偽陽性字幕位置ジャンプ**：同一区間で人物カットが切り替わった際に字幕スタイルを変更した場合、内部では `mad < 22.0` によりハードカットを除外済みです。もし連続ディゾルブ（クロスフェード）でアラートが出た場合は、先に `view_contact_sheet` で該当 `time` の前後2コマを確認してから `set_captions` 統一の要否を判断してください。
4. **`output_dir` キャッシュの整理**：`view_contact_sheet` は毎回 `review_sheet_01.jpg..NN.jpg` を同名上書きします。前回 `review_108`（3枚）を使い、今回 `review_36`（1枚）に切り替える場合は、ラウンドごとに新しいサブディレクトリ（例：`round_01/`、`round_02/`）を作成し、古い `02`/`03` 図版との混同を防いでください。
