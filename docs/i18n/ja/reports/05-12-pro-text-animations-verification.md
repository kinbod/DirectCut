> **言語 / Languages**: [English](../../en/reports/05-12-pro-text-animations-verification.md) · [简体中文](../../../测试/23-DirectCut-12种专业文字动效双轨自测与1080p60实拍验收报告.md) · **日本語** · [한국어](../../ko/reports/05-12-pro-text-animations-verification.md)

# 23 · DirectCut 12種プロテキストアニメーション デュアルトラック自己テスト＆1080p60実写検証レポート

> 対象バージョン：DirectCut `v1.0.0` + Commit `86b2e27` · 検証環境：`Windows 11 x64 / NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / NVENC]`

---

## 1. 全パイプライン デュアルトラックゲート総括

| 番号 | 検証ゲート | 実行コマンド | 実測結果 | テキストアニメーション専用カバレッジ |
|---:|---|---|---|---|
| 1 | **C++20 CLI + Node Addon 直列ビルド** | `cmake --build ... directcut-cli` & `pnpm build:addon` | **0 error** | Windows GDI+、`media_exporter`、`mcp` および N-API アドオンの全体ビルド成功 |
| 2 | **C++20 ネイティブヘッドレス自己テスト** | `pnpm selftest` | **274 passed, 0 failed (`SELFTEST OK`)** | `TEXT_ANIM.registry_12_presets_and_validation`、`TEXT_ANIM.all_12_presets_pixel_motion_and_bucket_settle`、`TEXT_ANIM.room_roundtrip_and_gpu_composite_diff` を新規追加 |
| 3 | **デスクトップ単体テスト / TS 型 / ビルド** | `pnpm test:unit && pnpm typecheck && pnpm build` | **60 passed, 0 failed** (24 suites) · **0 TS errors** | 12プリセット 4×3 カタログ固定、`cloneClipDeep` および `.room` 正規化の単体テストを追加 |
| 4 | **実 HTTP MCP E2E 全機能ゲート** | `pnpm test:mcp` | **83 passed, 0 failed (`called=83/83 missing=none`)** | `TEXT_ANIM.12_pro_text_animations_and_frame_diff`（`list_animations` + `add_title` + `get_frame` 前後フレームバイト差分 + `set_title_style`）を追加 |
| 5 | **Electron CDP クリックレベル UI 自動化** | `pnpm test:ui` | **14 passed, 0 failed (`exceptions=0, consoleErrors=0`)** | セクション10を5タブギャラリー（`fx=18, transitions=16, looks=14, layouts=8, text_anim=12`）へ拡張し、`mask_reveal` カードの実クリックを検証 |

---

## 2. ネイティブピクセル＆`.room` 回帰テスト主要アサーション詳細

1. **全12プリセットのモーション展開と静的収束（`TEXT_ANIM.all_12_presets_pixel_motion_and_bucket_settle`）**：
   - `480×270` キャンバスにて `t = 0.22s`（アニメーション展開フェーズ）と `t = 1.25s`（`animationDuration = 0.80s` 後の静的ホールドフェーズ）を比較：全 **12 / 12** プリセットが有意なピクセル絶対差分（`diff > 8000`）と終端の非空フォアグラウンド条件を満たし、`compute_text_animation_bucket()` は `0.22s` 時点で非負の動的バケット番号を返し、`1.25s` 時点で正確に `-1` へ収束しました。
2. **`.room` ゼロ汚染ラウンドトリップ＆GPU 合成グラウンドトゥルース（`TEXT_ANIM.room_roundtrip_and_gpu_composite_diff`）**：
   - アニメーション未有効の従来 `ClipKind::Text` は、シリアライズ後に `"animation"` および `"animationDuration"` キーを含みません（`clean=1`）。
   - 全5フィールドを保持するアニメーション付きタイトルの `.room` ラウンドトリップは完全にロスレスです（`rt=1`）。
   - `render_project_frame()` 経由で `wgpu-native` WGSL により合成した `slice_split` の `0.18s` と `1.25s` におけるフレーム総ピクセル差分は `comp_diff = 325,213` となりました。

---

## 3. 1080p60 Showcase 映像書き出し＆目視検証

独立した隔離ポート上の `directcut-cli.exe --mcp-serve` により、2.0s カット×13本（前半12カットで4カテゴリ全12種類のアニメーションを紹介＋第13カットで中国語レイアウト `DirectCut 专业文字动效` を配置）を全自動で編成し、`h264_nvenc`（`high`）にて `1920×1080 @ 60fps` で書き出しを実施しました。

- **書き出し効率とエンコード仕様**：`26.000000s`（1,560 フレーム）の書き出し所要時間はわずか **`7.58s`**。`ffprobe` 実測値は `h264 / yuv420p / 1920x1080 / 60 fps / 5,193,802 bytes (1.60 Mbps)`。
- **シングルパス自動 QA（`verify_export_qa`）**：`black_frames = 0`、`edge_safe_violations = 0`。後半で可読性確保のため意図的に設けた静止ホールド区間によって検出された4件の `FREEZE_FRAMES` 通知はいずれもプリセットのタイミング設計通りです（`animation_loop = true` を有効化した `wave_motion` は静止なく連続的に律動）。
- **12分割グリッド＆日中英混在フレーム目視検証**：
  - 一覧図（[text-animations-12-grid.jpg](../../../assets/text-animations-12-grid.jpg) 参照）および中国語フレームはいずれも直接目視で検証済みです：`blur_reveal` はボケ遷移時に黒フリンジが発生せず、`highlight_underline` は角丸ゴールドイエローの強調バー比率が正確、`outline_fill` はスカイシアンのアウトラインから純白塗りつぶしへシャープに遷移、`slice_split` は上下オフセット分割にマゼンタ微光センターラインを備え、`cross_slide` はメイン／サブテキストが滑らかに切り替わり、中国語 `Microsoft YaHei UI` の混在レイアウトもジャギーなく鮮明に描画されました。
