> **言語 / Languages**: [English](THIRD_PARTY_NOTICES.md) · [简体中文](THIRD_PARTY_NOTICES.zh-CN.md) · **日本語** · [한국어](THIRD_PARTY_NOTICES.ko.md)

> **注記**：本日本語訳は参考用です。解釈に相違がある場合は[英語原文](THIRD_PARTY_NOTICES.md)が法的効力を有します。

# サードパーティ通知、依存関係および AI モデルライセンス

**DirectCut**（`GPL-3.0-or-later OR Commercial`）は、コアソフトウェアのライセンスを、動的リンクされたライブラリ、ビルド／ランタイムツール、およびユーザーが独自にダウンロードするローカル AI モデルウェイトから分離しています。

---

## 1. 上流の着想源と `.room` エコシステム

- **Editroom**（`https://github.com/robbietilton/Editroom`、Robbie Tilton 氏による作成）— **MIT License**
  - `.room` 単一ファイルプロジェクト交換パラダイム、編集 UX 哲学、および AI ツールインターフェースの着想元となりました。DirectCut のクリーンルーム C++20/WebGPU エンジンは、`.room` プロジェクトとのロスレス双方向互換性を維持しています。

---

## 2. 動的リンク音声／映像エンジン — FFmpeg 9.1（GNU LGPL v3.0）

- **コンポーネント**：FFmpeg 共有ライブラリ（`avcodec-63.dll`、`avdevice-63.dll`、`avfilter-12.dll`、`avformat-63.dll`、`avutil-61.dll`、`swresample-7.dll`、`swscale-10.dll`）
- **ライセンス**：**GNU Lesser General Public License v3.0 (GNU LGPL v3.0)**
- **ビルドプロファイル（`ffmpeg-n9.1-latest-win64-lgpl-shared`）**：
  - 検証済みのビルドフラグには `--enable-shared --enable-version3` が含まれ、`--enable-gpl`、`libx264`、`libx265`、`libxvid`、`libfdk-aac`、および `--enable-nonfree` は**明示的に除外されています**。
- **頒布およびユーザーの差し替え権利（LGPL v3 第 4 条）**：
  - FFmpeg DLL は `app.asar` の**外側**にある `resources/native/` に配置され、LGPL v3 ライセンス全文が `resources/licenses/ffmpeg-lgpl/LICENSE.txt` に同梱されます。ユーザーは互換性のある FFmpeg 共有ライブラリを自由に検査または差し替えることができます。
  - **対応する FFmpeg ソースコード**：
    - 上流ソース：https://github.com/FFmpeg/FFmpeg（タグ `n9.1`）
    - 再現可能なビルドレシピおよび正確なリリースアーカイブ（`ffmpeg-n9.1-latest-win64-lgpl-shared-9.1.zip`）：https://github.com/FFmpeg-Builds/FFmpeg-Builds

---

## 3. 同梱／リンクされているネイティブおよびフロントエンド OSS ライブラリ

| コンポーネント | 用途 | ライセンス | ソース / リポジトリ |
|---|---|---|---|
| **wgpu-native** | クロスプラットフォーム WebGPU（`DX12` / `Vulkan` / `Metal`）C API および WGSL シェーダー実行 | **MIT OR Apache-2.0** | https://github.com/gfx-rs/wgpu-native |
| **nlohmann/json** | ヘッダーオンリー C++ JSON シリアライズ（`.room` / `.dcut` / MCP ペイロード） | **MIT License** | https://github.com/nlohmann/json |
| **miniaudio** | 低遅延オーディオ再生クロックおよび WASAPI/CoreAudio/ALSA I/O | **MIT-0 / Public Domain** | https://github.com/mackron/miniaudio |
| **Electron / React / Vite / TypeScript** | デスクトップアプリケーションシェルおよび UI レンダラー | **MIT License** | https://www.electronjs.org / https://react.dev |

> **フロントエンド・レンダリング準拠性**：DirectCut はプロプライエタリまたはシート課金型の動画レンダリングフレームワークを一切使用しません（Remotion や類似の商用閾値付き依存関係はありません）。すべてのタイムライン再生、エフェクト、トランジション、およびプロテキストアニメーションは、当社独自の C++20 + WGSL + FFmpeg `libavfilter`/`libass` スタック上でローカル実行されます。

---

## 4. オプションのローカル AI モデルおよび推論ランタイム（コード／ウェイト分離）

DirectCut の**インストーラーおよびソースリポジトリには、AI モデルウェイトも ONNX Runtime バイナリも一切同梱されていません**。ユーザーが **設定 → モデル（Settings → Models）**（または `model_manager` 経由）でオンデマンドダウンロードを実行すると、ウェイトは上流の HuggingFace / `hf-mirror` リポジトリからユーザーのローカルキャッシュ（Windows では `%LOCALAPPDATA%\DirectCut\Models`）に直接取得されます。

サードパーティの各モデルウェイトおよびオプションのランタイムライブラリは、DirectCut のソフトウェアライセンスとは独立して、**それぞれの上流ライセンスに厳密に従います**：

| モデル ID | ファイル名 | カテゴリ | 上流リポジトリ | 上流ライセンス |
|---|---|---|---|---|
| `whisper-tiny` | `ggml-tiny.bin` | 音声認識 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-base` | `ggml-base.bin` | 音声認識 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-small` | `ggml-small.bin` | 音声認識 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `whisper-large-v3-turbo-q5` | `ggml-large-v3-turbo-q5_0.bin` | 音声認識 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `onnx-yunet-face` | `face_detection_yunet_2023mar.onnx` | 顔検出（ONNX） | https://huggingface.co/opencv/face_detection_yunet | **MIT License** |
| `onnx-clip-vit-b32-visual` | `clip-vit-b32-visual-int8.onnx` | 視覚セマンティクス（ONNX） | https://huggingface.co/Qdrant/clip-ViT-B-32-vision | **MIT License** |
| `onnx-aesthetic-v2` | `aesthetic_scorer_mlp.onnx` | 審美スコア評価（ONNX） | https://huggingface.co/shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE | **MIT (Code) / Upstream Model Card** |
| `silero-vad` | `silero_vad.onnx` | 音声区間検出 VAD（ONNX） | https://huggingface.co/onnx-community/silero-vad | **MIT License** |
| `onnx-modnet-portrait` | `modnet_photographic_portrait_matting.onnx` | ポートレートマッティング（ONNX） | https://huggingface.co/Xenova/modnet | **Apache-2.0 License** |
| `sherpa-sensevoice-small-int8` | `sherpa-sensevoice-small-int8/`（`model.int8.onnx` + `tokens.txt`） | 多言語音声認識 ASR（`sherpa-onnx` / SenseVoice） | https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17 | **Apache-2.0 / FunASR Model License** |
| `sherpa-paraformer-zh-int8` | `sherpa-paraformer-zh-int8/`（`model.int8.onnx` + `tokens.txt`） | 中英音声認識 ASR（`sherpa-onnx` / Paraformer） | https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2024-03-09 | **Apache-2.0 / FunASR Model License** |
| **ONNX Runtime** *（ユーザー提供）* | `onnxruntime.dll` / `libonnxruntime` | ニューラルネットワーク推論ランタイム | https://github.com/microsoft/onnxruntime | **MIT License** |
| **sherpa-onnx C-API** *（ユーザー提供）* | `sherpa-onnx-c-api.dll` / `libsherpa-onnx-c-api` | オフライン音声認識ランタイム | https://github.com/k2-fsa/sherpa-onnx | **Apache-2.0 License** |

> オプションのローカル AI モデルを用いて商用制作を行うユーザーは、上流の Model Card 条項（特に `onnx-aesthetic-v2` などのデータセット由来ウェイト）を確認する責任を負います。
