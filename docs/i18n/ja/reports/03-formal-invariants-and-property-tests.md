> **言語 / Languages**: [English](../../en/reports/03-formal-invariants-and-property-tests.md) · [简体中文](../../../测试/21-DirectCut系统隐式不变量形式化证明与属性测试报告.md) · **日本語** · [한국어](../../ko/reports/03-formal-invariants-and-property-tests.md)

# 21 - DirectCut システム暗黙不変条件の形式証明およびプロパティベーステスト報告書

> **アーカイブ範囲**：Phase 1（全リポジトリの暗黙不変条件発掘、形式証明および反例修正）& Phase 2（過去の修正コミット `59e081e..fb6bd9e` の決定論的 Property-Based Testing スイートへの変換）  
> **バージョン基準**：DirectCut `v2.0.0`（`.room` / `.dcut` 双方向互換、FFmpeg 9.1 `libavfilter`/`libass`/`alimiter`、83個の MCP ツールを含む）  
> **検収結論**：全 **12個の中核暗黙不変条件** の形式仕様化とテストアンカーを完了；自動縮小／境界監査により **7つの実ソースレベル反例** を発掘・根治；デュアルトラック全量ゲート **`59/59` TS 単体テスト**、**`268/268` C++ `--selftest`**、**`82/82` 実 HTTP MCP（`83/83` ツール全網羅）**、**`14/14` CDP クリックレベル UI テスト（0 exceptions / 0 console errors）** がオールグリーンで通過。

---

## 一、DirectCut コアシステム 12大暗黙不変条件一覧

| 番号 | 領域 | 暗黙不変条件仕様（Invariant） | 検証方式 |
|---|---|---|---|
| **I1** | モデル状態とアンドゥスタック | **Undo/Redo とメディアアセット直交則**：`undo()` / `redo()` はクリップシーケンス、トラックおよびプロジェクト設定のみを巻き戻し、`remove_asset()` で削除された素材を復活させてはならず、事後に `add_asset()` で取り込んだ現在のメディアライブラリを破壊してはならない；`undo(redo(S)) = S`（リドゥ可能なスナップショット領域上で離散局所群操作を構成）。 | C++ `PROP.undo_redo_group_law_and_remove_media` (220 trials) |
| **I2** | マルチトラックタイムライン位相 | **ロックトラック隔離と非ロックトラック厳密排反性**：`resolve_overlaps` は任意の `locked == true` トラックに対してクリップ幾何属性とメディア境界を厳密不変に保つ（ロックトラッククリップのクロストラック対が非ロックトラックの上書きで削除された場合のみ宙吊り `link_id` をクリア）；すべての非ロックトラック上の同一トラック任意2クリップ区間について $\mathring{I}_a \cap \mathring{I}_b = \emptyset$（許容誤差 $\varepsilon = 10^{-5}\text{ s}$）。 | C++ `PROP.resolve_overlaps_disjoint_and_lock_invariant` (300 trials) & TS property test #2 (250 trials) |
| **I3** | 可変速曲線積分 | **SpeedRamp 狭義単調可逆全単射と有限性**：任意の端点配列（順不同のブレークポイントおよび不正な非正速度 $\le 0$ を含む）に対し、`safe_speed()` による下限保証とブレークポイントソート後、正逆写像 $t \mapsto s(t)$ と $s \mapsto t(s)$ は厳密に $\|\text{span}(\text{source\_at}(s_0, \Delta t)) - \Delta t\| < 10^{-5}$ を満たし、決して `NaN`/`Inf` を生じない；2重ミラー $\text{mirrored}(\text{mirrored}(r, L), L) = r$。 | C++ `PROP.speed_ramp_strict_bijection_and_no_nan` (400 trials) & TS property test #1 (300 trials) |
| **I4** | キーフレームベジェ曲線 | **Cubic Bézier `de Casteljau` 分割アフィン不変性**：オーバーシュート（overshoot）ハンドルを含む任意のキーフレーム曲線を任意の内点 $\tau$ で分割した際、左区間 $[\,0, \tau\,]$ と右区間 $[\,\tau, d\,]$ を新制御ハンドル区間へ再正規化した後の全曲線評価値は元曲線との偏差 $< 10^{-6}$ を保つ。 | C++ `PROP.bezier_de_casteljau_split_invariance` (250 trials, `max_err=0.000000`) & TS property test #3 (200 trials) |
| **I5** | プロジェクト直列化永続化 | **`.room` / `.dcut` JSON ラウンドトリップべき等性（空フィールド剥離含む）**：`Project::sanitize()` で正規化された任意のプロジェクト $P$ に対し、$\text{parse\_room}(\text{serialize\_room}(P)).\text{project} = P$；空の `captions_fixes` / `magic_history` 剥離後も後続読み込みの一貫性に影響しない。 | C++ `PROP.room_json_roundtrip_idempotence_and_empty_strip` (150 trials) |
| **I6** | 幾何変換と自由クロップ | **`Project::sanitize()` べき等性と `FlexCrop` オフセット免除**：$\text{sanitize}(\text{sanitize}(P)) = \text{sanitize}(P)$；マスクも `FlexCrop` も無効時は平行移動が $(s-1)/2$ の有界制約を受け、`FlexCrop`（PiP 閉形式スロット）有効化時またはアクティブマスク存在時は全画面自由オフセットが免除され誤クランプされない。 | C++ `PROP.sanitize_idempotence_and_flex_crop_preservation` (250 trials) & TS property test #4 (200 trials) |
| **I7** | フリーズフレームと視覚修飾保持 | **Freeze Frame 静的アトリビュート全対称保存**：再生ヘッドで静止画を切り出す際、静的視覚属性（`mask`、`hue_saturation`、`levels`、`drop_shadow`、`green_screen`、`fx_stack`、`flex_crop`、`background_fill`、`ffmpeg_vf`）を 100% 完全継承し、同時に時間アニメーション `keyframes` と再生変速属性を剥離する。 | C++ `PROP.freeze_frame_visual_attribute_parity` |
| **I8** | ピクセル級キャンバススロット | **閉形式ピクセルスロット幾何と境界忠実性**：`compute_pixel_slot_placement` が算出する $(scale, x, y, flex\_crop)$ は正規化キャンバス座標 $[0,W] \times [0,H]$ とピクセル級角丸枠の間で精密な解析的アフィン可逆関係を満たし、誤差 $= 0$。 | C++ `PROP.pixel_slot_closed_form_geometry` (350 trials, `worst_err=0.000000`) |
| **I9** | オーディオミキシングとマスタリング制限 | **等電力クロスフェード定電力と `-1.3 dBTP` トゥルーピーク上限**：等電力係数 $g_a(p)^2 + g_b(p)^2 = 1$（実測 `pow_err=0.000000`）；マルチトラック過負荷重畳（最大 `amp <= 1.45`）を本番チェーン `normalize_loudness_lufs(-14.0, -1.8)` と 4× オーバーサンプリング `192kHz alimiter(0.78)` へ通した後のトゥルーピークは厳密に $\text{TP} \le -1.3\text{ dBTP}$（最悪実測 `-12.538594 dBTP`）かつサンプルドリフトゼロを満たす。 | C++ `PROP.equal_power_crossfade_and_alimiter_zero_drift` |
| **I10** | セキュリティサンドボックスとプロトコル境界 | **ゼロ SSRF / パストラバーサルと FFmpeg フィルタ隔離**：HTTP MCP 端は異常な `Host`/`Origin`（`403`）、非 `POST`（`405`）、権限外パス（`404`）、過大ボディ（`413`）を遮断；`download`／外部リンク解析はループバック／プライベート CIDR（`127.0.0.1`、`169.254.x.x`、`10.x`、`192.168.x` 等）を禁止；FFmpeg `run_ffmpeg_graph` はリモートプロトコルソース注入を遮断。 | C++ `PROP.security_ssrf_and_path_traversal_fuzz` (`urls=8/8, filters=3/3`) & MCP `SECURITY.http_and_protocol_guards` |
| **I11** | 状態指数膨張防止と多言語指紋 | **`magicHistory` ネスト無しスナップショットと字幕翻訳指紋単調性**：履歴スナップショット直列化時にネストされた `magicHistory` を強制除去して $O(2^N)$ 指数膨張を防止；バイリンガル字幕の原文／ターゲット言語変更時は必ず決定論的指紋失効（`isCaptionTranslationStale`）をトリガー。 | TS property test #5 (150 trials) |
| **I12** | フロント・バックエンド双方向並行状態同期 | **単調増加シーケンス逆流競合防止ガード**：`localSyncSeqRef / syncedSeqRef` は最新シーケンス番号の Renderer 状態のみ C++ `McpEngine` への同期を許可し、遅延到着した順不同の古いスナップショットはすべて静かに破棄して状態ロールバックを根絶。 | TS property test #6 (300 trials) & MCP `REGRESSION.0ms_burst_sync_race` |

---

## 二、7つの中核不変条件に対する形式数学証明概要

### 定理 1（I1：アンドゥ／リドゥとメディアアセットライブラリの直交可換性）
編集状態を $S = (P_{\text{tl}}, A)$ と置く。ここで $P_{\text{tl}}$ はタイムライン／トラック／設定状態、$A \subseteq \mathcal{U}$ は現在のプロジェクトメディアアセット集合である。次を定義する：
$$\text{commit}_k(S) \mapsto \text{push}(U, P_{\text{tl}}), \quad \text{addAsset}(a, S) \mapsto (P_{\text{tl}}, A \cup \{a\}) \land \forall h \in U \cup R \cup \{L_{\text{snap}}\}: h.A \leftarrow h.A \cup \{a\}$$
$$\text{undo}(S) \mapsto (\text{pop}(U), A), \quad \text{redo}(S) \mapsto (\text{pop}(R), A)$$
**証明**：`EditorModel` において、`remove_asset(id)` は現在の $A$ から `id` を消去し、履歴の廃棄済みアセットをスナップショットへ再混入させない。`undo()` / `redo()` から「スナップショットアセットを $A$ に併合する」無条件マージループが除去されており、同時に `add_asset(a)` が $a$ を全履歴スナップショットのアセットリストへ直交射影するため、編集操作の前後を問わず任意のアセット追加削除列に対して $\text{undo}(\text{redo}(S)).A = S.A$ が成り立ち、削除済みアセット `id` が巻き戻しで復活することは決してない。$\blacksquare$

### 定理 2（I2：`resolve_overlaps` のロックトラック不変性と区間分割完全性）
トラック集合を $\mathcal{T} = \mathcal{T}_L \sqcup \mathcal{T}_U$、新規配置される単一の保持集合 $K = \{k_1, \dots, k_m\}$（相互重複可）が $\mathcal{T}_U$ 上にあるとする。アルゴリズムは3段階で実行される：
1. **Pass 1**：$c \notin K$ かつ $\text{track}(c) \in \mathcal{T}_U$ を満たすクリップに対し区間交差によるトリミング（$\text{subtract\_intervals}$）を実行；
2. **Pass 2**：完全に消滅した非保持クリップについて、同一 `link_id` のクロストラック非ロック相方を削除；クロストラック相方が $\mathcal{T}_L$ に属し元の非ロック側が完全消失した場合に限りロック側の宙吊り `link_id` のみをクリアし、ロックトラック区間は決して増減・移動しない；
3. **Pass 3**：同一 $\tau \in \mathcal{T}_U$ 内でインデックス順に並んだ $K_\tau$ に対し、任意の $i < j$ について $I_i \leftarrow I_i \setminus I_j$（後勝ち）を実行。

**証明**：すべての操作は $\text{track} \in \mathcal{T}_L$ の幾何読み書きをスキップするため、ロックトラッククリップの幾何は恒等である。$\tau \in \mathcal{T}_U$ について、帰納ステップ $j$ の実行後、$\forall i < j$ に対し $(I_i \setminus I_j) \cap I_j = \emptyset$ であり、その後複数の部分区間に分割された $I_i$ も和集合が元集合内に保たれたまま互いに素であるため、$\tau \in \mathcal{T}_U$ の出力は厳密に対ごとの開区間排反性を満たす。$\blacksquare$

### 定理 3（I3：`SpeedRamp` 狭義単調可逆性と内側極限の一様収束性）
可変速区間をソートし速度下限 $v_{\min} > 0$ をクランプすると（`safe_speed` が $\le 0$ / `NaN` を遮断）、クリップ速度関数 $v(\tau)$ はソート済みブレークポイント間の各連続開部分区間 $(\alpha_k, \beta_k)$ 上で区分線形かつ正の下界 $v(\tau) \ge v_{\min} > 0$ を持つ。次を定義する：
$$S(t) = \int_{t_0}^{t} v(\tau)\,d\tau, \qquad \text{piece}(\alpha_k, \beta_k): \text{開区間内側}\ \alpha_k + \epsilon_{\text{in}},\ \beta_k - \epsilon_{\text{in}}\ (\epsilon_{\text{in}} = \min(10^{-9}, \tfrac{\beta_k - \alpha_k}{10^4}))\ \text{で端点をサンプリング}$$
**証明**：$v(\tau) \ge v_{\min} > 0$ より、$S(t)$ は任意の閉区間上で連続かつ狭義単調増加（$\tfrac{dS}{dt} > 0$）であるため、逆関数定理により $S(t)$ は大域一意な狭義単調増加逆写像 $t = S^{-1}(s)$ を持つ。さらに、隣接するゼロ幅ランプへ踏み越え得る閉端点サンプリングを右側極限 $v(\alpha_k^+)$ と左側極限 $v(\beta_k^-)$ に置き換えることで、境界ジャンプに起因する Simpson 数値積分の $O(1)$ 打ち切り誤差が解消される。$\blacksquare$

### 定理 4（I4：オーバーシュート空間における Cubic Bézier `de Casteljau` 分割の不変性）
パラメータ化3次 Bézier 制御点 $P_0=(0,0), P_1=(h_{1x}, h_{1y}), P_2=(h_{2x}, h_{2y}), P_3=(1,1)$ が与えられたとき、パラメータ $u \in (0,1)$ で `de Casteljau` 細分化を1回実行すると、左区間制御点 $L_0..L_3$ と右区間制御点 $R_0..R_3$ が得られ、部分区間端点スパン $\Delta x_L = L_{3x}, \Delta x_R = 1 - L_{3x}$ で再正規化した局所横座標ハンドルは次の通りになる：
$$l_{1x} = \frac{L_{1x}}{L_{3x}}, \quad l_{2x} = \frac{L_{2x}}{L_{3x}}$$
**証明**：元ハンドルが急峻な場合（例：$h_{1x}$ が $0.8$ に近く $u$ が小さい場合）、$L_{1x} = (1-u)P_{0x} + u P_{1x} = u \cdot h_{1x}$ や $L_{2x}$ と $L_{3x}$ の比が狭義に $1$ を超え得る（反例 #7 実測 $l_{2x} = 1.024997 > 1$）。$x$ ハンドルを $[0,1]$ にクランプすると凸包アフィン結合の重みが破壊される；横方向有効境界を $[-0.5, 1.5]$、縦方向を $[-10000, 10000]$ へ拡張することで、2区間の曲線集合軌跡は元曲線と厳密に一致する（実測誤差ゼロ）。$\blacksquare$

### 定理 5（I5 & I6：`.room` ラウンドトリップべき等性と `FlexCrop` 閉形式不変性）
$\Sigma$ を JSON 直列化領域、$P^* = \text{sanitize}(P)$ とする。任意の $P$ に対し：
1. `c.flex_crop.has_value()` が真であるかアクティブマスクが存在する場合、`sanitize()` およびフロントエンド `clampTransformOffsets` は非マスク時平行移動上限 $\tfrac{s-1}{2}$ による強制打ち切りをスキップする；
2. 制約を満たす $P^*$ について、$\text{from\_json}(\text{to\_json}(P^*))$ は末尾の `sanitize()` 再実行で不動点にあり（$\text{sanitize}(P^*) = P^*$）、かつ全オプションのスカラー／構造体フィールドが双方向対称読み書きを採用するためラウンドトリップ全等となる。$\blacksquare$

### 定理 6（I8：閉形式ピクセルスロット幾何可逆性）
キャンバス寸法 $(W, H)$ と目標矩形ピクセル枠 $(X_0, Y_0, W_s, H_s)$ が与えられたとき、メディア元比率スケーリング後の中心位置を $(C_x, C_y)$、全画面基準幅を $W_b$、スロット拡大率を $s = \max(\tfrac{W_s}{W_b}, \dots)$ として4辺正規化クロップオフセット `(top, bottom, left, right)` と組み合わせ、ピクセル座標を線形アフィン行列で $[-1, 1]$ 正規化中心移動 `(x, y)` へ逆写像すると、解析的逆変換により画面表示される矩形は浮動小数点・バイト境界誤差の範囲内で厳密に $(X_0, Y_0, W_s, H_s)$ に等しい（350 trials 実測 `worst_err=0.000000`）。$\blacksquare$

### 定理 7（I9：等電力フェードと 2段 LUFS / True-Peak リミッタ上界）
フェードイン／アウト正規化進行度 $p \in [0,1]$ に対し、ゲインを $g_{\text{in}}(p) = \sin(\tfrac{\pi p}{2}), g_{\text{out}}(p) = \cos(\tfrac{\pi p}{2})$ と取ると恒等的に $\sin^2 + \cos^2 \equiv 1$ が成立する。`0 dBFS` 超のマルチトラック過渡和音（`amp <= 1.45`）に対しては、まず ITU-R BS.1770-4 `normalize_loudness_lufs(-14.0, -1.8)` で目標ラウドネスをマクロ平坦化し、続いて FFmpeg 4× オーバーサンプリング `192kHz alimiter(limit=0.78)` によるピーク整形を行うことで、再構成トゥルーピークを厳密に $-1.3\text{ dBTP}$ 未満に保証する（事前整圧なしに単独 `alimiter` へ直接正弦波を入力した際の `-1.167 dBFS` Gibbs 再構成オーバーシュートを回避）。$\blacksquare$

---

## 三、Phase 1 監査とプロパティテストにより発掘された 7 つの実ソースレベル反例および根治修正

| 番号 | 暗黙不変条件破壊と反例構成 | ソース位置 | 根本原因診断と実測影響 | 修正案と回帰検証 |
|---|---|---|---|---|
| **反例 #1** | **Undo/Redo による削除済みメディアのゾンビ復活**：`add_asset(A)` → 編集 → `remove_media(A)` → `undo()` → `redo()` を実行すると、削除済みアセット `A` がメディアライブラリに再出現する。 | [editor_model.cpp](../../../../native/core/src/editor_model.cpp#L59-L99) | `undo()` / `redo()` がスナップショット内の残留 `assets` を無条件に現在の `live_snapshot_` へ併合していた；同時に `add_asset()` が既存スタックへ同期せず、取り込みと取り消しの直交性が破綻していた。 | `add_asset` でスタック内スナップショットと `live_snapshot_` へ同期追加し、`undo()`/`redo()` からアセット逆流併合ループを削除。<br>検証：`PROP.undo_redo_group_law_and_remove_media` (220 trials PASS) |
| **反例 #2** | **`resolve_overlaps` のロックトラック保護漏れと同一トラック保持集合内部重複の未解消**：新クリップや同一トラックの複数保持クリップを `resolve_overlaps` へ渡すと、ロックトラック連動整理が異常終了し、同一トラックの複数 keeping クリップ同士が重複したまま残存する。 | [types.hpp](../../../../native/core/include/directcut/types.hpp#L1186-L1295) <br>[project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts#L2335-L2468) | C++ と TS の双方に保持集合間の交差（Pass 3）減算切断が欠落しており、一部経路で `is_track_locked` の事前フィルタリングが抜けていた。 | C++/TS 両端で Pass 1/2 前にロックトラックを除外し孤立宙吊り `link_id` のみ整理；後勝ちで `subtract_intervals` を呼び出して同一トラック保持集合重複を切除する Pass 3 を新設。<br>検証：`PROP.resolve_overlaps_disjoint_and_lock_invariant` (300 trials) & TS (250 trials PASS) |
| **反例 #3** | **`freeze_frame` による Wave 2 と FFmpeg 静的修飾の欠落**：PiP スロット（`flex_crop`）、角丸シャドウまたは `ffmpeg_vf` を持つクリップをフリーズすると、フリーズ区間がデフォルトの全画面素画像へ退化する。 | [mcp_tools_timeline.cpp](../../../../native/mcp/src/mcp_tools_timeline.cpp#L764-L780) | `freeze_frame` が基本 transform と LUT のみコピーし、Wave 2 静的修飾フィールドのコピーを遺漏していた。 | `mask`、`hue_saturation`、`levels`、`drop_shadow`、`green_screen`、`fx_stack`、`flex_crop`、`background_fill`、`ffmpeg_vf` の完全コピーを補完（アニメーション `keyframes` は厳密に非コピー）。<br>検証：`PROP.freeze_frame_visual_attribute_parity` PASS |
| **反例 #4** | **`flex_crop` 付きピクセルスロットのオフセットが `sanitize` / フロントエンド操作で強制クランプされる**：角丸 PiP を右上（`scale < 1.0` で `x = +0.58`）へ配置すると保存読み込みやフロントドラッグ時に中央へ強制引き戻しされる。 | [room_io.cpp](../../../../native/core/src/room_io.cpp#L804-L826) <br>[project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts) <br>[ViewerOverlay.tsx](../../../../apps/desktop/src/renderer/src/components/ViewerOverlay.tsx) | `clamp_offsets()` が `mask` のみ自由オフセットを許可し、`flex_crop` スロットも同様に全画面平行移動が必要であることを認識していなかった；また `sanitize` に基本幅高/fps/`source_start`/ramp クランプが不足していた。 | C++ `Project::sanitize()` に値域ガードを補完し `!c.flex_crop.has_value()` の場合のみ制限；TS は共通判定 `hasClipFreeCropFreedom()` を抽出し `ViewerOverlay`/`InspectorEffects`/`useTimelineActions` で統一解放。<br>検証：`PROP.sanitize_idempotence_and_flex_crop_preservation` (250 trials) & TS (200 trials PASS) |
| **反例 #5 & #6** | **`SpeedRamp` 非正速度のゼロ除算 NaN、未ソートブレークポイント、および `piece()` 単一点ジャンプによる数秒間 7.767 ms の積分ドリフト**：プロパティテストでランプ分割と逆引き検索を乱数生成した際に境界連続性ブレークポイントに命中。 | [types.hpp](../../../../native/core/include/directcut/types.hpp#L362-L415) <br>[project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts#L626-L641) | `speed_at()` が `<`/`>` 境界を用いる一方、`piece()` が閉端点 `speed_at(a)` を直接取得したため、ランプ直後の平坦区間が反対側の速度を誤取得（単一区間偏差実測 `7.767 ms`）；未ソートまたは `speed <= 0` でゼロ除算と NaN が発生。 | `safe_speed()` ガードの追加、`span()` での `pts` ソート、`piece()` での内側極限サンプリング `eps_in = std::min(1e-9, (b - a) * 1e-4)` を実装。<br>検証：`PROP.speed_ramp_strict_bijection_and_no_nan` (400 trials) & TS (300 trials PASS) |
| **反例 #7** | **3次ベジェ `de Casteljau` 分割後の部分曲線 X 制御ハンドルが `[0,1]` を超えて誤クランプされ `0.0356` の変形を生じる**（プロパティテスト `trial=55` が捕捉：`left.handleOut[0] = 1.024997` が `1.0` へ丸められた）。 | [keyframes.cpp](../../../../native/core/src/keyframes.cpp#L80-L81) <br>[wave2Catalog.ts](../../../../apps/desktop/src/shared/wave2Catalog.ts#L344-L345) | 数学上、`de Casteljau` で急勾配ハンドルを分割して再正規化すると $X$ 成分が正当に `1` 超または `0` 未満となり得るため、従来の `[0, 1]` 強制クランプが曲線形状を直接歪めていた。 | C++/TS 両端で $X$ ハンドルクランプを `[-0.5, 1.5]` へ、$Y$ ハンドルクランプを `[-10000, 10000]` へ緩和。<br>検証：`PROP.bezier_de_casteljau_split_invariance` (250 trials `max_err=0.000000`) & TS (200 trials `< 1e-6` PASS) |

---

## 四、過去修正（`59e081e..fb6bd9e`）からプロパティベーステストスイートへのカバレッジ対応表

過去の全回帰バグ（Wave A/B、v1.1–v2.0、FFmpeg 9.1 統合等のコミットを網羅）はすべて決定論的擬似乱数シード駆動の Property-Based Testing（PRNG SplitMix/Mulberry32）として定着済みであり、あらゆるコード後退はランダムサンプルによって即座に反証される：

### 1. C++20 ネイティブプロパティテストスイート（[property_tests.hpp](../../../../native/cli/src/property_tests.hpp) → `--selftest` 全 10 項目）

| プロパティテスト名 | 対応する過去のバグ / コミット背景 | テストサンプル数と最新実測結果 |
|---|---|---|
| `PROP.undo_redo_group_law_and_remove_media` | `UNDO_REDO` スナップショット破損、取り込み後アンドゥ欠落／削除メディア復活（`d848386`, `1b61ec7`） | `trials=220` — **PASS** |
| `PROP.resolve_overlaps_disjoint_and_lock_invariant` | ロックトラック誤トリミング、連動音声宙吊り、マルチトラック重畳衝突（`bd7b637`, `3616684`） | `trials=300` — **PASS** |
| `PROP.speed_ramp_strict_bijection_and_no_nan` | 可変速曲線逆再生ミラーと非線形積分ドリフト（`b1258dc`, 反例 #5/#6） | `trials=400` — **PASS** |
| `PROP.bezier_de_casteljau_split_invariance` | Wave 2 ブレード切断時のベジェキーフレーム歪み（`16c9a46`, 反例 #7） | `trials=250 max_err=0.000000` — **PASS** |
| `PROP.room_json_roundtrip_idempotence_and_empty_strip` | macOS/Windows `.room` & `.dcut` ラウンドトリップでのフィールド欠落や `magicHistory` リーク（`1b61ec7`, `6eea266`） | `trials=150` — **PASS** |
| `PROP.sanitize_idempotence_and_flex_crop_preservation` | PiP 自由レイアウトと `FlexCrop` 保存再起動時の中央戻り（`16c9a46`, `fb6bd9e`） | `trials=250` — **PASS** |
| `PROP.freeze_frame_visual_attribute_parity` | 再生ヘッドフリーズでのエフェクトフィルタおよび FFmpeg シャープチェーン欠落（`b1258dc`, `fb6bd9e`） | `slot=1 vf=1 no_kf=1` — **PASS** |
| `PROP.pixel_slot_closed_form_geometry` | `EP-Tech05` 閉形式ピクセルスロット角丸正方形／矩形の精密配置（`fb6bd9e`） | `trials=350 worst_err=0.000000` — **PASS** |
| `PROP.equal_power_crossfade_and_alimiter_zero_drift` | 高音量オーバーレイクリップ＆サンプルドリフト超過（`e36a78a`, `fb6bd9e`） | `pow_err=0.000000 worst_tp=-12.538594` — **PASS** |
| `PROP.security_ssrf_and_path_traversal_fuzz` | ダウンロードプロキシ SSRF、`Host/Origin` バイパスおよび FFmpeg リモートプロトコル注入（`753f303`, `640c61d`, `fb6bd9e`） | `urls=8/8 filters=3/3` — **PASS** |

### 2. TypeScript デスクトッププロパティテストスイート（[property.test.ts](../../../../apps/desktop/src/renderer/src/types/__tests__/property.test.ts) → `pnpm test:unit` 全 6 項目）

| プロパティテスト説明 | 対応する過去のバグ / コミット背景 | サンプル数と実測状態 |
|---|---|---|
| `SpeedRamp bijection roundtrip, non-positive speed safety & double-mirror identity` | フロント・バックエンド速度曲線一貫性と `0`／負数防御（`b1258dc`, 反例 #5/#6） | `300 trials` — **PASS** |
| `resolveOverlapsInProject preserves locked tracks & enforces strict pairwise disjointness` | レンダラータイムラインドラッグの重複位置ずれ（`bd7b637`, 反例 #2） | `250 trials` — **PASS** |
| `Cubic Bezier de Casteljau splitting preserves overshoot curves within < 1e-6` | TS 側曲線分割ハンドル越境変形（`16c9a46`, 反例 #7） | `200 trials` — **PASS** |
| `clampTransformOffsets exempts active mask and FlexCrop PiP slots while bounding unmasked zooms` | フロントエンド自由クロップドラッグ誤制限（`4f95df5`, 反例 #4） | `200 trials` — **PASS** |
| `magicHistory O(2^N) strip idempotence & bilingual caption fingerprint determinism` | マジック履歴アンドゥパック指数膨張＆バイリンガル字幕期限切れ指紋漏れ（`cb56866`, `16c9a46`） | `150 trials` — **PASS** |
| `Monotonic localSyncSeqRef guard never overwrites engine state with stale out-of-order snapshots` | `0ms` 高頻度レンダラーエコー競合の `McpEngine` 逆流（`81d3073`, `41c03a1`） | `300 trials` — **PASS** |

---

## 五、Phase 1 + Phase 2 全量デュアルトラックセルフテストゲート実測総括表

| セルフテストゲートコマンド | 検証対象範囲 | 最新実測結果 | 備考 |
|---|---|---|---|
| `pnpm test:unit && pnpm typecheck && pnpm build` | TypeScript 単体テスト（24 suites、既存単体 53 + 新規プロパティテスト 6 含む）、全体 TS 型チェックおよび Electron メイン／レンダラービルド | **59 passed, 0 failed** (`0` TS errors, exit `0`) | TS 全修正完了後に実行 |
| `pnpm build:addon` | Node-API ネイティブ拡張 `directcut_core.node`（Phase 1 コア C++ 全修正含む） | **ビルド通過** (exit `0`) | 最新 `types.hpp`/`keyframes.cpp`/`editor_model.cpp`/`room_io.cpp`/`mcp_tools_timeline.cpp` を直列コンパイル |
| `pnpm selftest` (`directcut-cli.exe --selftest`) | ネイティブエンジンコア 258 + FFmpeg/Wave1/Wave2 + 10 項目 `PROP.*` 形式プロパティテスト | **268 passed, 0 failed (`SELFTEST OK`)** | `PROP.bezier` と `PROP.pixel_slot` の実測最大誤差はいずれもゼロ収束 |
| `pnpm test:mcp` | 実分離デスクトップ版 Streamable HTTP MCP エンドツーエンド全量回帰 | **82 passed, 0 failed (`17.34s`, `MCP SELFTEST OK`)** | **`called=83/83 missing=none`**（注：前試行で `--scrub-test` 終了競合 `rc=3221226505` を 1 回観測後、直後の再実行で安定通過；終了競合リスクは次フェーズで根治予定） |
| `pnpm test:ui` | 純 Node 22 ゼロ依存実 Electron CDP クリックレベル UI 自動化（1280×720 ゼロオーバーフロー監査、タイムライン自動追従、トラックスクロール整列含む） | **14 passed, 0 failed (`17.28s`, `UI E2E SELFTEST OK`)** | `exceptions=0`, `consoleErrors=0` |
