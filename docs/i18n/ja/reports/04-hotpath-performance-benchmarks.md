> **言語 / Languages**: [English](../../en/reports/04-hotpath-performance-benchmarks.md) · [简体中文](../../../测试/22-DirectCut热路径极限加速实测基准报告.md) · **日本語** · [한국어](../../ko/reports/04-hotpath-performance-benchmarks.md)

# 22 - DirectCut ホットパス極限高速化実測ベンチマーク報告書

> **アーカイブ範囲**：Phase 3（タイムラインおよび字幕の $O(\log N)$ インデックス、GPU 静的テクスチャ常駐 VRAM キャッシュ、書き出しコンテンツ指紋によるゼロ再描画再利用 + 3スロット SPSC デュアルスレッドパイプライン、および `ShutdownEngine()` 終了競合の根治）  
> **テスト環境**：NVIDIA RTX PRO 6000 Blackwell Workstation Edition (`Vulkan`)、FFmpeg 9.1 LGPL (`h264_nvenc` / `hevc_nvenc` / `prores_ks`)、Windows x64  
> **検収結論**：全 **5 大フルスタックゲート** が初回一発でオールグリーン通過——`test:unit` **`59/59`**、`--selftest` **`271/271`**（新規 3 項目の `PERF.*` 全通過）、`--format-check` **PASS**（Film print `MAE=0.3093` + 10-bit HLG/PQ 双通過）、`--bench` 4K 常駐静的キャッシュ **`236.52 fps`（`4.23 ms`）** & 1080p 静的ファストエクスポート **`319.56 fps`**、`test:mcp:full` **`85/85`（`83/83` ツール + 全フォーマット書き出し）**、`test:ui` **`14/14`**。

---

## 一、4つのホットパスアーキテクチャ最適化と並行終了競合の根治

### 1. 長尺タイムライン区間二分インデックスと $O(1)$ アセット参照（[media_exporter.cpp](../../../../native/media/src/media_exporter.cpp)、[text_renderer.cpp](../../../../native/media/src/text_renderer.cpp)）
- **メカニズム**：
  - `prepare_project_context()` がフレームループ外で一度だけ `asset_by_id` ハッシュテーブルと各映像トラックの `prefix_max_end[i] = max_{k <= i} clips[k].end()`、`min_start`、`max_end`、`max_trans` を構築；
  - `build_project_layers()` は毎フレームの全トラック走査を廃し、`std::lower_bound(prefix_max_end, time_sec - margin)` により左側の無効スライスを精密に枝刈りして `c.start - margin > time_sec` で早期打ち切りすることで、1フレームあたりの探索計算量を $O(N_{\text{clips}} + N_{\text{assets}})$ から **$O(\log N_{\text{clips}} + k)$** へ削減；
  - `resolve_caption_cue_at()` は先に `std::is_sorted` を判定し、ソート済み時は**ゼロヒープ割り当て**で直接 `std::upper_bound` により唯一の候補 `CaptionOverride` を特定し、毎フレームのコピーソート＋全走査の $O(M \log M)$ から **$O(\log M)$** へ短縮（字幕 400 件 × 1,000 回検索がわずか **`0.23 ms`**、1回あたり **`0.23 μs`**）。

### 2. 不変フレームグローバル UID と GPU 静的ソーステクスチャ常駐キャッシュ（[media_engine.hpp](../../../../native/media/include/directcut/media_engine.hpp)、[wgpu_compositor.cpp](../../../../native/gpu/src/wgpu_compositor.cpp)）
- **メカニズム**：
  - `VideoFrameRGBA` に単調増加の `frame_uid`（最上位ビットを `0` 予約）を追加し、[hw_decoder.cpp](../../../../native/media/src/hw_decoder.cpp) と [scrub_cache.cpp](../../../../native/media/src/scrub_cache.cpp) でデコード画素生成時に一意な UID を付与；
  - `ClipKind::Text` と非フレーム毎連続ズーム字幕レイヤーは決定論的 64bit FNV-1a コンテンツ／スタイルハッシュから分離キー `0x8000000000000000 | h` を生成（連続的な `word_pop` / `karaoke_pulse` は自動で `0` を設定しリアルタイムアップロード経路へ）；
  - `WgpuCompositor` のソーステクスチャプールを **24 スロット** へ拡張して非ゼロ `cached_key` 常駐テクスチャの保持を優先し、ヒット時は **`wgpuQueueWriteTexture` CPU→GPU PCIe 転送を 100% スキップ**；読み取り専用テレメトリ `src_tex_cache_hits()` と `src_tex_uploads()` を新設。

### 3. 書き出しフレームコンテンツ指紋ゼロ再描画ファストパス + 3スロット事前確保 RGBA SPSC デュアルスレッドパイプライン（[media_exporter.cpp](../../../../native/media/src/media_exporter.cpp)）
- **メカニズム**：
  - **保守的完全性判定** `layers_semantically_equal()`：前後フレームの全レイヤー数、全レイヤーの `src_cache_key != 0` と幅・高さ・Alpha の一致、および全位置・拡大率・回転・クロップ・トランジション・LUT・マスク・シャドウパラメータを照合（時間駆動の `fx_stack` が付いている場合は完全な GPU パイプライン再描画を強制）；
  - **Layer A 再利用**：等価ヒット時に `libass` / `master_ffmpeg_vf` が付与されている場合、GPU 合成と GPU Readback をスキップ；
  - **Layer B ゼロコピー再利用**：等価ヒット時に `master_vf` が無い場合、FFmpeg の `AVBufferRef` 参照カウントを増やすのみ（`av_frame_ref(dup_yuv_ref, prev_yuv_ref)`）で、**GPU 合成 + Readback + RGBA コピー + `sws_scale`** を丸ごとスキップ；
  - **3スロット有界 SPSC パイプライン**：メインスレッドはデコード／GPU 合成結果を事前確保された `ExportPipeSlot::rgba`（フレーム毎ヒープ割り当てゼロ）へ書き込み、独立エンコードスレッドが `vsws` / `vframe` / `avcodec_send_frame` / `write_packets` / `on_progress` を専有することで、動的モーション映像も NVENC エンコードと並列オーバーラップ実行。

### 4. `ShutdownEngine()` 並行終了競合の根治（[addon.cpp](../../../../native/addon/src/addon.cpp)、[main/index.ts](../../../../apps/desktop/src/main/index.ts)）
- **メカニズム**：
  - `addon.cpp` に `WorkerFlightGuard` + `shutting_down` + `active_workers` を新設し、全 **14 個** の `AsyncWorker::Execute()` に対してインフライト参照カウント保護を実施；`ShutdownEngine()` はまず停止フラグを立てた上で最大 800 ms 排出待機し、全アクティブ worker の安全終了後にプールとオーディオを解放；
  - デスクトップ側の `app:report-scrub-test` 終了時は先に `mainWin.destroy()` を呼んで新規 IPC 要求を遮断し、続いて安全に `shutdownNativeEngine()` + `app.exit()` を実行することで、従来の偶発的 `0xC0000409` (`3221226505`) 終了競合クラッシュを根治。

---

## 二、最適化前後の `--bench` 実機ベンチマーク対照

| ベンチマーク項目 | Phase 3 最適化前実測ベースライン | Phase 3 最適化後実測結果 | 変化 / 説明 |
|---|---|---|---|
| **4K 32³ LUT WGSL Compute** `[1]` | `8.95 ms` (`111.69 fps`) | `8.95 ms` (`111.77 fps`) | 111+ fps を安定維持 |
| **4K 3-Layer Composite + LUT + Mask + Title** `[2]` | `14.64 ms` (`68.32 fps`) | `14.45 ms` (`69.21 fps`) | — |
| **4K 3-Layer Dual-Slot Staging Ring** `[2b]` | `9.20 ms` (`108.64 fps`) | `9.30 ms` (`107.52 fps`) | — |
| **4K 3-Layer + GPU 静的テクスチャ常駐キャッシュ** `[5]` *（新規）* | — *（対照ベースライン `[2b]` `9.30 ms` / `[2]` `14.45 ms`）* | **`4.23 ms` (`236.52 fps`, `p50=4.13 ms`)** | **実測 `2.20×` vs `[2b]`（`3.42×` vs `[2]`）、ゼロ再転送ヒット 51 回 / 初回アップロード 3 回** |
| **1080p Preview Staging Ring** `[2b]` | `6.40 ms` (`156.36 fps`) | `6.36 ms` (`157.36 fps`) | — |
| **12fps ScrubCache mmap 逆再生** `[3]` | `0.69 ms` (`1,455.05 fps`) | `0.80 ms` (`1,253.18 fps`) | マイクロ秒／サブミリ秒級のゼロデコード読み出し |
| **400 Caption Overrides × 1,000 回検索** `[4]` *（新規）* | `1.16 ms` *（未ソート `upper_bound` フォールバック経路）* | **`0.23 ms`（1回 `0.23 μs`）** | **`5.10×` 高速化 & ゼロヒープ割り当て** |
| **1080p 150フレーム動的動画フルパイプライン書き出し (`h264_nvenc` + LUT)** `[6b]` *（新規）* | — | **`1,386.80 ms` (`108.16 fps`)** | デコード／GPU と `sws_scale`／NVENC のデュアルスレッド重複実行により `108+ fps` を突破 |
| **1080p 150フレーム静的区間書き出し（コンテンツ指紋 + YUV Ref 再利用）** `[6a]` *（新規）* | — | **`469.39 ms` (`319.56 fps`, `reused=149/150`)** | 149 フレームの GPU 合成 + Readback + `sws_scale` をスキップし、動的フルフロー比 **`2.95×`** 高速（エンコード／コンテナ負荷のみでレンダー側演算はほぼゼロ） |

---

## 三、全 5 大デュアルトラックゲート最新実測検収記録

| ゲートコマンド | テスト項目 | 最新実測結論 |
|---|---|---|
| `pnpm test:unit && pnpm typecheck && pnpm build` | TS 24 suites（6 項目のプロパティテスト含む）、型チェック、デスクトップビルド | **59 passed, 0 failed**、0 TS errors、Electron ビルド成功 |
| `pnpm selftest` | ネイティブエンジン 258 + FFmpeg 6 + プロパティテスト 10 + Phase 3 新規 3 (`PERF.*`) | **271 passed, 0 failed (`SELFTEST OK`)**<br>• `PERF.timeline_binary_search_and_caption_parity` (`cap=1 px=1`)<br>• `PERF.gpu_static_tex_cache_zero_reupload` (`uploads=2 hits=18 diff=0`)<br>• `PERF.export_fastpath_reuse_and_pipeline_parity` (`frames=120 reused=59 dur=4.000000 diff=11024514`) |
| `pnpm format-check` | `Film print` 32³ LUT カラーチャートおよび 256 階調 + H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ | **`FORMAT_CHECK OK`** (`MAE=0.3093`, `max_abs_err=1/255`, HLG/PQ 双方 `patch_fidelity=OK`) |
| `pnpm test:mcp:full` | 実分離デスクトップ版 83 ツール全網羅 + NVENC / 9:16 / ProRes / 10-bit HLG + `--scrub-test` | **85 passed, 0 failed (`31.52s`, `MCP SELFTEST OK`)**、`called=83/83 missing=none`、`scrub rc=0` |
| `pnpm test:ui` | 純 Node CDP クリックレベルデスクトップ UI 自動化 + 1280×720 ゼロオーバーフロー監査 + スクロール／追従検証 | **14 passed, 0 failed (`17.79s`, `UI E2E SELFTEST OK`)**、`exceptions=0, consoleErrors=0` |
