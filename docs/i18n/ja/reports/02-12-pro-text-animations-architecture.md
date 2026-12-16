> **言語 / Languages**: [English](../../en/reports/02-12-pro-text-animations-architecture.md) · [简体中文](../../../模块设计/08-DirectCut-12种专业文字动效引擎与MCP架构设计.md) · **日本語** · [한국어](../../ko/reports/02-12-pro-text-animations-architecture.md)

# 08 · DirectCut 12種プロフェッショナル・テキストアニメーションエンジン & MCP アーキテクチャ設計

> 関連コミット：`86b2e27` · 着想元：`@_creatorzz_` 動画テキストアニメーション 12選（4大カテゴリ × 3）

---

## 一、設計目標と原則

1. **プラグイン不要の純粋ネイティブ C++20 レンダリングとエクスポート統一**：同一のベクター組版・時変ラスタライザがデスクトップ WebGPU リアルタイムプレビューと FFmpeg ハードウェアアクセラレーション書き出しの双方を担い、「プレビューと書き出しの不一致」を根絶。
2. **ホットパス劣化ゼロ**：非ループアニメーションが静的保持期間（`local_t >= animationDuration`）に入ると即座に `anim_bucket == -1` の静的テクスチャキャッシュ高速経路へフォールバックし、24スロット GPU 常駐テクスチャと SPSC 書き出し再利用のゼロ再描画を維持。
3. **100% `.room` ロスレス疎互換**：5つのアニメーション拡張フィールドは有効時のみ JSON に書き出され、従来の静的タイトルには一切のフィールド汚染を生じさせない。
4. **ツール総数を膨張させない 100% AI 制御性**：既存の `add_title` と `set_title_style` を厳密に再利用し（`action='list_animations'` で全12プリセットを取得）、**83/83** 全ソフトウェア MCP 契約総数の回帰ゼロを堅持。

---

## 二、4大カテゴリ 12種アニメーション仕様総覧

| カテゴリ (`category`) | プリセット ID | 名称 (JA / ZH / EN) | プレビューサンプル | 既定時間 | 中核ビジュアル数理・レンダリング機構 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **洗練された登場** (`entrance`) | `mask_reveal` | マスク出現 / 遮罩浮现 / Mask Reveal | `FOCUS` | `0.75s` | `ease_out_cubic` に基づくベースライン外クリッピング窓＋Y軸上方向スライド出現 |
| | `blur_reveal` | ボケからの鮮明化 / 虚焦清晰 / Blur Reveal | `CLEAR` | `0.80s` | `1.14x → 1.0x` 微縮小＋乗算済み Alpha ROI 2パス分離ボックスブラー（ガウスボケを滑らかに近似し透明境界の黒縁をゼロ化） |
| | `tracking_expand` | 字間ブレス / 字距呼吸 / Tracking Expand | `SPACING` | `0.85s` | 行中心を基準に文字インデックス順で `+0.36em` 字間を拡張した後、指数関数的に収束 |
| **インパクト創出** (`impact`) | `bounce_drop` | バウンス落下 / 弹性坠落 / Bounce Drop | `IMPACT` | `0.70s` | 重力リバウンド曲線 `ease_out_bounce` ＋着地時のガウスパルス Squash 微圧縮 |
| | `rapid_zoom` | 急速ズーム / 急速缩放 / Rapid Zoom | `ZOOM` | `0.65s` | `2.45x → 0.93x → 1.0x` の2段高インパルスズーム＋前半の動的放射状ブラー |
| | `highlight_underline` | ハイライト下線 / 重点划线 / Highlight Underline | `HIGHLIGHT` | `0.75s` | テキスト浮上定着＋下部に左から右へ角丸カプセル型ハイライト強調バーが掃引（カスタム `animationAccent` 対応） |
| **スタイリッシュリズム** (`stylish`) | `char_stagger` | 1文字ずつ時差表示 / 逐字渐显 / Char Stagger | `DESIGN` | `0.90s` | UTF-16 サロゲートペア安全な文字分割により、各可視文字が `44%` ウィンドウで時差を付けて独立に平行移動・拡大縮小・フェードイン |
| | `wave_motion` | ウェーブモーション / 波浪律动 / Wave Motion | `MOTION` | `0.95s` | 可視文字インデックスごとに `0.62 rad` 位相差の正弦波上下動と ±7.5° 微回転を変調；ループ時は `2π` 周期で跳躍なく連続 |
| | `outline_fill` | アウトライン塗りつぶし / 描边转实心 / Outline Fill | `OUTLINE` | `0.85s` | 前半で高精細ベクター輪郭を独立描画し（`animationAccent` 対応）、後半で左から右へクリップしながらソリッド塗りを流し込む |
| **プロフェッショナル切替** (`transition`) | `cross_slide` | クロススライド / 交错滑切 / Cross Slide | `START` / `NEXT` | `0.80s` | `secondaryText` 指定時は前半で主テキストが左へスライドアウトし後半で副テキストが右からスライドイン；未指定時は2層残像の交差収束を演出 |
| | `slice_split` | 水平分割 / 水平分割 / Slice Split | `SPLIT` | `0.75s` | テキスト中心線で上下2層に分割し向かい合って高速合体、途中で `animationAccent` のレーザー微光カットラインが閃く |
| | `width_morph` | 幅変形 / 宽窄形变 / Width Morph | `MORPH` | `0.85s` | 幾何中心を基準に `sx: 0.24→1.0 / sy: 1.62→1.0` の非等比 `ease_out_back` 弾性復元 |

---

## 三、中核モジュール実装パイプライン

1. **コアモデルと `.room` ラウンドトリップ（`native/core/`）**：
   - [types.hpp](../../../../native/core/include/directcut/types.hpp) の `TextStyle` に `animation`、`animation_duration`、`animation_loop`、`animation_accent`、`secondary_text` および `has_animation()` を追加；
   - [room_io.cpp](../../../../native/core/src/room_io.cpp) にて camelCase（`animationDuration`/`animationLoop`/`animationAccent`/`secondaryText`）の疎読み書き、未知フィールド透過ホワイトリスト、および `Project::sanitize()` での `[0.15, 5.0]` 時間境界クランプを実装。
2. **ラスタライズエンジンと量子化キャッシュ（`native/media/`）**：
   - [text_renderer.hpp](../../../../native/media/include/directcut/text_renderer.hpp) および [text_renderer.cpp](../../../../native/media/src/text_renderer.cpp)：Windows 環境では GDI+ `GraphicsPath` アンチエイリアスベクターパスにより全12種効果を描画し、共通抽出した `pargb_bitmap_to_rgba()` と ROI 乗算済み2パスボックスブラー `apply_separable_box_blur_roi_rgba()`（$O(W_{\text{roi}} \times H_{\text{roi}})$、ブラー半径非依存）を共有；非 Windows 環境ではクロスプラットフォームのピクセル／ベクターフォールバックを維持；
   - `compute_text_animation_bucket()` は非ループの静的定常状態に対して `-1` を返し、動的遷移フェーズでは 60Hz（`animation_loop=true` 時は 120 段階の正規化周期）で決定論的キャッシュキーを生成し、[media_exporter.cpp](../../../../native/media/src/media_exporter.cpp) 経由で `compute_text_cache_key()` へ渡して GPU フレーム合成および NVENC/HEVC 書き出しを駆動。
3. **MCP プロトコル層（`native/mcp/`）**：
   - [mcp_schemas.cpp](../../../../native/mcp/src/mcp_schemas.cpp)、[mcp_engine.cpp](../../../../native/mcp/src/mcp_engine.cpp)、[mcp_tools_timeline.cpp](../../../../native/mcp/src/mcp_tools_timeline.cpp)、[mcp_tools_effects_export.cpp](../../../../native/mcp/src/mcp_tools_effects_export.cpp)：`add_title` での直接アニメーション指定、`set_title_style(action="list_animations")` による 4 カテゴリ 12 項目の完全カタログ返却、不正なアニメーション ID 指定時の明確なエラーガイドに対応し、`get_project` 上でタイトルスタイルがリアルタイムに観測可能であることを保証。
4. **デスクトップ UI と 5 タブギャラリー（`apps/desktop/`）**：
   - [wave2Catalog.ts](../../../../apps/desktop/src/shared/wave2Catalog.ts) と [project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts) によりプロセス間単一カタログ真理値と `cloneClipDeep` ディープコピーをロック；
   - [InspectorTextSolid.tsx](../../../../apps/desktop/src/renderer/src/components/InspectorTextSolid.tsx) が 4 グループ `<optgroup>` プリセットドロップダウン、デュレーションスライダー、ループスイッチ、アクセントカラーピッカー、および `cross_slide` 切替テキスト入力を提供；
   - [VisualGalleryModal.tsx](../../../../apps/desktop/src/renderer/src/components/VisualGalleryModal.tsx)、[App.tsx](../../../../apps/desktop/src/renderer/src/App.tsx) および [theme.css](../../../../apps/desktop/src/renderer/src/styles/theme.css) に第5タブ **テキストアニメーション (12)** を新設。各カードには C++ アニメーション曲線と一致する CSS `@keyframes` リアルタイムデモステージを内蔵し、4大カテゴリでのフィルタリング、現在のタイトルへのワンクリック適用、または再生ヘッド上方の空きトラックへの 3 秒アニメーションタイトル自動挿入に対応。
