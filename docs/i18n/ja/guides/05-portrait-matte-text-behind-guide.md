> **言語 / Languages**: [English](../../en/guides/05-portrait-matte-text-behind-guide.md) · [简体中文](../../../培训/05-DirectCut-无绿幕AI人像抠像与一键字在人后实战案例.md) · **日本語** · [한국어](../../ko/guides/05-portrait-matte-text-behind-guide.md)

# 05 · DirectCut グリーンスクリーンなし AI 人物切り抜き＆ワンクリック「人物の背後に文字」実践ケースブック

> 対象バージョン：DirectCut `v1.0.0+`（Commit `001a97c` 以降）· 基盤エンジン：`MODNet Portrait Matting (ONNX, Apache-2.0)` + 純粋 C++20 高速ガイデッドフィルタ・オフラインフォールバック + `wgpu-native` WGSL サンドイッチコンポジタ

![DirectCut グリーンスクリーンなし AI 人物切り抜き＆ワンクリック人物の背後に文字 実践効果4連図](../../../assets/portrait-matte-showcase.jpg)

---

## 1. 機能概要とデュアルエンジン・アーキテクチャ

従来の編集ソフトで巨大なタイトルを「人物の背後」に配置するには、グリーンスクリーン撮影や前景レイヤーの手動複製＋マスク重ねが必要で、文字のタイミング変更や `Auto-Reframe` 縦型リフローを行うと簡単にズレが生じていました。DirectCut は **AI 人物切り抜き（`portrait_matte`）** をネイティブ内蔵しています：

1. **すぐ使える2つのモード**：
   - **純粋切り抜き背景差し替え（`mode: "cutout"`）**：複雑な自然背景を自動で除去し、人物を下層トラック（海辺の実写背景、スタジオ、単色／ぼかし背景など）へそのまま透過合成します。
   - **ワンクリック「人物の背後に文字」（`mode: "text_behind"`）**：**人物トラックの手動複製は一切不要**。単一の動画／画像クリップで `text_behind` をオンにするだけで、レンダラーが同一フレーム上に4層物理サンドイッチ構造を自動構築します：
     ```text
     [Layer 4 最前面]   CaptionTrack 音声字幕（常に最上層に配置し、セリフ字幕が人物に隠れないよう保証）
     [Layer 3 前景]     AI で抽出した人物前景 Matte レイヤー（背景の影や枠を自動剥離）
     [Layer 2 中景]     上層映像トラックに配置した大文字タイトル / 12種のプロ文字アニメーション
     [Layer 1 下地]     元の実写背景フレーム
     ```
     当該クリップの上方に重なる `Text` クリップが存在しない場合、エンジンは自動的に切り抜きをスキップしてオーバーヘッドゼロのパススルー描画を行います。
2. **2層推論戦略（Apache-2.0 準拠・重みファイル同梱ゼロ）**：
   - **主力ニューラルネットモード（`modnet_onnx`）**：アプリ内で9番目の内蔵オープンソースモデル **`onnx-modnet-portrait`**（`MODNet Portrait Matting ONNX`、`25,888,640 B ≈ 24.7 MB`、`Apache-2.0` ライセンス）をオンデマンド取得でき、ローカル `ONNX Runtime (C API v28)` 推論により髪の毛先や複雑な日光逆光シーンでも破綻のない切り抜きを実現します。
   - **依存ゼロのオフラインフォールバック（`builtin_portrait_cv`）**：モデル未取得時やオフライン環境では純粋 C++20 実装（エッジ背景サンプリング + BT.601 YCbCr 肌色尤度 + 楕円中心事前分布 + Fast Guided Filter 高速ガイデッドフィルタ）へ自動切替し、単色や高コントラスト背景の応急プレビューに適しています。
3. **64スロット LRU フレーム単位キャッシュ**：同一コンテンツ指紋・切り抜きパラメータの静止／重複フレームへの2回目以降のアクセスはキャッシュに直接ヒットします（1080p `get_frame` 実測で `117–276 ms` から `15–21 ms` へ短縮）。モデル切替時は古いキャッシュをアトミックに無効化します。

---

## 2. 準備：`MODNet` モデルのオンデマンドダウンロード（推奨・わずか 25MB）

> **オープンソースコンプライアンス説明**：DirectCut インストーラー自体には AI モデルの重みは一切含まれません。`onnx-modnet-portrait` はユーザーがオンデマンドで `%LOCALAPPDATA%\DirectCut\Models\` へローカルダウンロードし、上流の `Apache-2.0` ライセンスに独立して準拠します。

- **デスクトップ版操作**：右上 **設定（Settings）→ モデル管理（Models）** を開き、**「MODNet 人物切り抜き（`onnx-modnet-portrait`）」** を見つけて **ダウンロードして有効化** をクリックします（中国本土のネットワーク環境では `hf-mirror` ミラーへ切替可能）。
- **AI Agent / MCP ワンクリック取得＆有効化**：
  ```json
  {
    "name": "model_manager",
    "arguments": {
      "action": "download",
      "model_id": "onnx-modnet-portrait",
      "activate": true
    }
  }
  ```

---

## 3. デスクトップ版 4ステップ実践ガイド（実写 2K 自然光スタジオ素材を例に）

### シーン A：ワンクリック「人物の背後に文字」+ 12種文字アニメーション + 最前面字幕

1. **素材をインポートして下地に配置**：グリーンスクリーンなしの自然光実写人物素材を `V1` トラック（`0.0s–4.0s`）に配置します。
2. **「人物の背後に文字」をオンにする**：`V1` の人物クリップを選択し、右側 **エフェクト（Effects）インスペクタ → AI 人物切り抜き（Portrait Matte）** を開きます：
   - スイッチをオンにし、モードで **人物の背後に文字（Text Behind Person）** を選択；
   - 推奨デフォルト値：`しきい値 Threshold = 50`、`フェザー Feather = 8`、`エッジ収縮/拡張 Erode = 0`。
3. **背後大文字とアニメーションを重ねる**：`V2` トラックの同時間帯に大文字タイトル `"DIRECTCUT"` を追加し（推奨フォントサイズ `220–260`、`#FFD61F` などの高コントラスト色、文字がちょうど肩・首と両耳の後ろを横切るよう垂直位置 `y = 0.44` を指定）、任意の **12種文字アニメーション**（`blur_reveal` ぼかし出現など）を掛けると、文字が人物の背後から自然に浮かび上がります。
4. **音声／ナレーション字幕を追加**：最上部の字幕トラックに `.srt` を読み込むか音声文字起こしを実行します。`CaptionTrack` は厳密に人物前景レイヤーより上に合成されるため、下部の字幕は常に最前面に明瞭表示され、襟や腕に隠れることはありません。

### シーン B：グリーンスクリーンなし人物切り抜き背景差し替え（`cutout`）

1. 新しい背景素材（陽光あふれる海辺テラスの空舞台など）を `V1` トラックに配置；
2. 実写人物素材をその上の `V2` トラックに配置；
3. `V2` 人物クリップを選択し、**エフェクト → AI 人物切り抜き** をオンにして **純粋切り抜き（Cutout）** へ切替；
4. 新旧背景の明暗差が大きく人物輪郭に元の背景の縁取りがわずかに残る場合は、**収縮（Erode）** を `+2 ~ +6`、**フェザー（Feather）** を `5 ~ 8` に調整すると自然に馴染みます。

---

## 4. AI Agent（MCP）完全自動化スクリプト（3幕構成 1080p60 ショーケース）

`DirectCut` HTTP MCP（デフォルト `http://127.0.0.1:47920/mcp` またはヘッドレスサービス `directcut-cli --mcp-serve --port 47935`）に接続した任意のエージェントは、今回実測した3幕構成の完成映像（`0–3s` 原版表示 → `3–7s` 人物の背後に文字 → `7–10.5s` グリーンスクリーンなし海辺背景差し替え）をそのまま再現できます：

```jsonc
// 1. 1080p60 プロジェクトを新規作成し V2/V3 映像トラックを追加
{ "tool": "new_project", "arguments": { "title": "Portrait_Matte_Case.dcut", "width": 1920, "height": 1080, "fps": 60 } }
{ "tool": "add_track", "arguments": { "kind": "video" } }
{ "tool": "add_track", "arguments": { "kind": "video" } }

// 2. 自然光人物素材と実写背景をインポート
{ "tool": "import_media", "arguments": { "paths": ["D:/assets/portrait_creator_studio.png", "D:/assets/bg_sunlit_coast_studio.png"] } }

// 3. 第1幕（0.0–3.0s）：グリーンスクリーンなし原版 + 左上ラベル
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V1", "start": 0.0, "duration": 3.0 } }
{ "tool": "add_title", "arguments": { "track": "V2", "start": 0.2, "duration": 2.6, "text": "ORIGINAL · グリーンスクリーンなし実写", "size": 46, "bold": true, "color": "#FFFFFF", "x": 0.24, "y": 0.12 } }

// 4. 第2幕（3.0–7.0s）：V1 で text_behind を有効化 + V2 に blur_reveal 大文字を配置
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V1", "start": 3.0, "duration": 4.0 } }
{ "tool": "set_effects", "arguments": { "clip_id": "<ACT2_CLIP_ID>", "portrait_matte": { "on": true, "mode": "text_behind", "threshold": 50, "feather": 8, "erode": 0 } } }
{ "tool": "add_title", "arguments": { "track": "V2", "start": 3.1, "duration": 3.8, "text": "DIRECTCUT", "size": 240, "bold": true, "color": "#FFD61F", "x": 0.5, "y": 0.44, "animation": "blur_reveal", "animation_duration": 0.85 } }

// 5. 第3幕（7.0–10.5s）：V1 に海辺背景 + V2 人物で cutout 有効化 + V3 に slice_split タイトル
{ "tool": "add_clip", "arguments": { "asset_id": "<BG_ID>", "track": "V1", "start": 7.0, "duration": 3.5 } }
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V2", "start": 7.0, "duration": 3.5 } }
{ "tool": "set_effects", "arguments": { "clip_id": "<ACT3_CLIP_ID>", "portrait_matte": { "on": true, "mode": "cutout", "threshold": 50, "feather": 8, "erode": 2 } } }
{ "tool": "add_title", "arguments": { "track": "V3", "start": 7.15, "duration": 3.2, "text": "CUTOUT · MODNet ONNX", "size": 46, "bold": true, "color": "#FFFFFF", "x": 0.22, "y": 0.12, "animation": "slice_split", "animation_duration": 0.7, "animation_accent": "#FFD61F" } }

// 6. 最前面字幕をインポート（すべての前景人物より上に自動配置）
{ "tool": "import_export_captions", "arguments": { "action": "import", "path": "D:/assets/showcase.srt", "format": "srt" } }
{ "tool": "set_captions", "arguments": { "size": 46, "position": 0.86, "preset": "bold_outline" } }

// 7. 視覚抜き取り検査、健全性診断、デュアルプロジェクト保存、1080p60 NVENC 書き出し
{ "tool": "get_frame", "arguments": { "time": 5.0 } }
{ "tool": "project_health_check", "arguments": {} }
{ "tool": "save_project", "arguments": { "path": "D:/out/portrait_matte_case.dcut" } }
{ "tool": "save_project", "arguments": { "path": "D:/out/portrait_matte_case.room" } }
{ "tool": "export", "arguments": { "format": "mp4", "height": 1080, "codec": "h264", "quality": "high", "include_audio": false, "output_path": "D:/out/portrait_matte_showcase_1080p60.mp4", "wait": true } }
```

---

## 5. パラメータチューニングの秘訣＆落とし穴チェックリスト

| パラメータ / シーン | 値域 | 実践アドバイス・注意点 |
|---|---|---|
| `threshold`（しきい値） | `0..100`（デフォルト `50`） | 前景信頼度の境界点を制御します。暗所や複雑な背景では `42–48` に少し下げて細かな後れ毛を残し、背景の雑物が前景に混入する場合は `52–58` に上げます。 |
| `feather`（フェザー） | `0..100`（デフォルト `8`） | 境界のぼかしピクセル幅。`5–10` を推奨。大文字 `text_behind` では軽いフェザー（`6–8`）をかけると肩と文字の境界が極めて自然になります。 |
| `erode`（収縮/拡張） | `-50..50`（デフォルト `0`） | **正の値は内側へ収縮**、**負の値は外側へ拡張**。明るい背景から暗い夜景へ差し替える際は `erode = 2..5` で明るい縁取りを消去でき、極細の髪を残したい場合は `-2..0` が有効です。 |
| 対応クリップ種別 | `Video` / `Image` のみ | 純粋音声（`Audio`）クリップに対して `set_effects` で `portrait_matte` を有効化すると検証エラーで拒否されます。属性貼り付け（`copy_attributes`）も非対応クリップを自動スキップします。 |
| 複雑実写の推奨エンジン | `modnet_onnx` 優先 | 大きなガラス窓の反射、肌に近い色の服、雑多な本棚などがある実写シーンでは、オフライン `builtin_portrait_cv` は色／エッジのヒューリスティック依存のため抜き漏れの可能性があります。必ず `onnx-modnet-portrait` を有効化してください。 |
| トラックと文字位置の関係 | `V(text) > V(person)` | `text_behind` 使用時、文字クリップは切り抜きを有効にした人物クリップの**上層トラック**（例：人物を `V1`、大文字を `V2`）に配置する必要があります。文字サイズが小さすぎて背景の隙間だけに収まると「人物の後ろを通る」奥行き感が失われるため、肩や頭部の輪郭を横に跨ぐ大文字配置を推奨します。 |
| ヘッドレス CLI 常駐維持 | `stdin` パイプ | 外部スクリプトから `directcut-cli --mcp-serve --port <P>` を呼び出す際は `stdin` を `pipe` 状態に保ってください（メインスレッドは `quit`/`exit` または EOF を受け取るまで標準入力を待機します）。 |
