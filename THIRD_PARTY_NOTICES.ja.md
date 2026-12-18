> **言語 / Languages**: [English](THIRD_PARTY_NOTICES.md) · [简体中文](THIRD_PARTY_NOTICES.zh-CN.md) · **日本語** · [한국어](THIRD_PARTY_NOTICES.ko.md)

> **注記**：本日本語訳は参考用です。解釈に相違がある場合は[英語原文](THIRD_PARTY_NOTICES.md)が法的効力を有します。

# サードパーティ通知、依存関係、外部 AI エンジンおよびモデルライセンス

**DirectCut**（`GPL-3.0-or-later OR Commercial`）は、コアソフトウェアのライセンスを、動的リンクされたライブラリ、外部 AI 制作エンジン、ビルド／ランタイムツール、およびユーザーが独自にダウンロードするローカル AI モデルウェイトから厳密に分離しています。

---

## 1. 上流の着想源と `.room` エコシステム

- **Editroom**（`https://github.com/robbietilton/Editroom`、Robbie Tilton 氏による作成）— **MIT License**
  - `.room` 単一ファイルプロジェクト交換パラダイム、編集 UX 哲学、および AI ツールインターフェースの着想元となりました。DirectCut のクリーンルーム C++20/WebGPU エンジンは、`.room`、`.dcut`、`.dstudio` プロジェクトとのロスレス双方向互換性を維持しています。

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
| **nlohmann/json** | ヘッダーオンリー C++ JSON シリアライズ（`.room` / `.dcut` / `.dstudio` / MCP ペイロード） | **MIT License** | https://github.com/nlohmann/json |
| **miniaudio** | 低遅延オーディオ再生クロックおよび WASAPI/CoreAudio/ALSA I/O | **MIT-0 / Public Domain** | https://github.com/mackron/miniaudio |
| **Electron / React / Vite / TypeScript** | デスクトップアプリケーションシェルおよび UI レンダラー | **MIT License** | https://www.electronjs.org / https://react.dev |

> **フロントエンド・レンダリング準拠性**：DirectCut はプロプライエタリまたはシート課金型の動画レンダリングフレームワークを一切使用しません（Remotion や類似の商用閾値付き依存関係はありません）。すべてのタイムライン再生、エフェクト、トランジション、およびプロテキストアニメーションは、当社独自の C++20 + WGSL + FFmpeg `libavfilter`/`libass` スタック上でローカル実行されます。

---

## 4. オプションのローカル編集 AI モデルおよび推論ランタイム（コード／ウェイト分離）

DirectCut の**インストーラーおよびソースリポジトリには、AI モデルウェイトも ONNX Runtime / sherpa-onnx バイナリも一切同梱されていません**。ユーザーが **設定 → モデル（Settings → Models）**（または `model_manager` 経由）でオンデマンドダウンロードを実行すると、ウェイトは上流の Hugging Face / ユーザー選択ミラーリポジトリからユーザーのローカルキャッシュ（Windows では `%LOCALAPPDATA%\DirectCut\Models`）に直接取得されます。

サードパーティの各モデルウェイトおよびオプションのランタイムライブラリは、DirectCut のソフトウェアライセンスとは独立して、**それぞれの上流ライセンスに厳密に従います**：

| モデル / ランタイム ID | ファイル名 / バンドル | カテゴリ | 上流リポジトリ | 上流ライセンス |
|---|---|---|---|---|
| `whisper-tiny` / `base` / `small` / `large-v3-turbo-q5` | `ggml-*.bin` | 音声認識 ASR（`whisper.cpp`） | https://huggingface.co/ggerganov/whisper.cpp | **MIT License** |
| `onnx-yunet-face` | `face_detection_yunet_2023mar.onnx` | 顔検出（ONNX） | https://huggingface.co/opencv/face_detection_yunet | **MIT License** |
| `onnx-clip-vit-b32-visual` | `clip-vit-b32-visual-int8.onnx` | 視覚セマンティクス（ONNX） | https://huggingface.co/Qdrant/clip-ViT-B-32-vision | **MIT License** |
| `onnx-aesthetic-v2` | `aesthetic_scorer_mlp.onnx` | 審美スコア評価（ONNX） | https://huggingface.co/shunk031/aesthetics-predictor-v2-sac-logos-ava1-l14-linearMSE | **MIT (Code) / Upstream Model Card** |
| `silero-vad` | `silero_vad.onnx` | 音声区間検出 VAD（ONNX） | https://huggingface.co/onnx-community/silero-vad | **MIT License** |
| `onnx-modnet-portrait` | `modnet_photographic_portrait_matting.onnx` | ポートレートマッティング（ONNX） | https://huggingface.co/Xenova/modnet | **Apache-2.0 License** |
| `sherpa-sensevoice-small-int8` | `sherpa-sensevoice-small-int8/` | 多言語音声認識 ASR（`sherpa-onnx`） | https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17 | **Apache-2.0 / FunASR Model License** |
| `sherpa-paraformer-zh-int8` | `sherpa-paraformer-zh-int8/` | 中英音声認識 ASR（`sherpa-onnx`） | https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2024-03-09 | **Apache-2.0 / FunASR Model License** |
| `spleeter-2stems-fp16` | `spleeter_2stems_fp16.onnx` | ニューラル音声/BGM 分離（ONNX） | https://huggingface.co/onnx-community/spleeter-2stems | **MIT License** |
| `slimsam-77-uniform` | Encoder + Decoder ONNX バンドル | 対話型オブジェクト切り抜き（ONNX） | https://huggingface.co/Xenova/slimsam-77-uniform | **Apache-2.0 License** |
| `kokoro-82m-v1.0` | `model_quantized.onnx` + `voices-v1.0.bin` | ニューラル音声合成 TTS（ONNX） | https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX | **Apache-2.0 License** |
| `chatterbox-turbo` / `pocket-tts` | マルチファイル ONNX バンドル | ゼロショット音声クローン / TTS | 上流 Hugging Face（`ResembleAI` / `Kyutai` ONNX 出力） | **MIT / CC-BY-4.0（各 Model Card 準拠）** |
| **ONNX Runtime / DirectML** *（ユーザー提供）* | `onnxruntime.dll` / `onnxruntime_dml.dll` | ニューラル推論ランタイム | https://github.com/microsoft/onnxruntime | **MIT License** |
| **sherpa-onnx C-API** *（ユーザー提供）* | `sherpa-onnx-c-api.dll` | オフライン音声認識ランタイム | https://github.com/k2-fsa/sherpa-onnx | **Apache-2.0 License** |

---

## 5. 外部 AI 制作エンジン（Tela）および生成モデルリポジトリ（非同梱・非再頒布）

**DirectCut `v2.0.0`** より、単一アプリ内に外部 **Tela** 推論エンジン（`tela.exe`）で駆動する AI 制作ワークベンチ（画像生成・動画生成・超解像・リアルタイムプレビュー）が統合されました。

> **非同梱・非再頒布に関する声明**：DirectCut のインストーラー、ポータブル版バイナリおよびソースリポジトリには、`tela.exe`、オプションの `tela_w4a4` DLL、および拡散／超解像モデルウェイトは**一切含まれておらず、再頒布も行いません**。DirectCut はあくまで**クライアント側のダウンロードおよびローカル環境管理ツール**として機能します。ユーザーが UI 上で各上流ライセンスを明示的に確認・同意した場合にのみ、公式の GitHub / Hugging Face またはユーザー選択のミラーから直接ローカル環境へダウンロードするか、既存のローカルディレクトリを取り込みます。外部 AI エージェントが `manage_engine` MCP 経由でユーザーの代わりにライセンスへ同意することはできません。

### 5.1 外部推論エンジン

| コンポーネント | 上流リポジトリ | ライセンス | 取得・実行方式 |
|---|---|---|---|
| **Tela**（`tela.exe`、任意 `tela_w4a4-*.dll`） | https://github.com/sfumato-ai/tela | **Business Source License 1.1 (`BUSL-1.1`)** — [LICENSE](https://github.com/sfumato-ai/tela/blob/main/LICENSE) 参照 | ユーザーが **設定 → AI エンジン（Tela）** でライセンス確認後、GitHub Releases から直接ダウンロード（`SHA256SUMS.txt` 検証済み）または既存インストールを取り込み、独立した外部プロセスとして実行 |

### 5.2 ユーザー取得の Hugging Face 拡散・超解像・プレビューモデルリポジトリ

DirectCut に同梱されるのは軽量なメタデータカタログ（`resources/engines/tela-catalog.json`）のみです。各リポジトリはそれぞれの上流ライセンスおよび Model Card に従います：

| リポジトリ群 | 公式 Hugging Face リポジトリ | 対応機能 | 上流ライセンス参照 |
|---|---|---|---|
| **`Comfy-Org/*`** | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3)<br>[Comfy-Org/MiniMax-H3-Image](https://huggingface.co/Comfy-Org/MiniMax-H3-Image)<br>[Comfy-Org/RelayVSR](https://huggingface.co/Comfy-Org/RelayVSR)<br>[Comfy-Org/SeedVR2](https://huggingface.co/Comfy-Org/SeedVR2) | MiniMax H3 FL2VA / Ref2VA 動画基盤モデル、Qwen3VL-32B テキストエンコーダ、映像/音声 VAE、Turbo・Flex LoRA、Fun ControlNet Union、MiniMax H3 Image、RelayVSR 2×/4×、SeedVR2 3B/7B/7B-Sharp 超解像 | MiniMax H3 Community License（`MiniMax-H3-*`）· **Apache-2.0**（`RelayVSR`, `SeedVR2`）— 各 HF Model Card 参照 |
| **`sfumato-ai/*`** | [sfumato-ai/MiniMax-H3-NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)<br>[sfumato-ai/MiniMax-H3-INT4](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4)<br>[sfumato-ai/Viggle-Remake-NVFP4](https://huggingface.co/sfumato-ai/Viggle-Remake-NVFP4)<br>[sfumato-ai/Viggle-Remake-INT4](https://huggingface.co/sfumato-ai/Viggle-Remake-INT4)<br>[sfumato-ai/TAEH3](https://huggingface.co/sfumato-ai/TAEH3) | Blackwell `sm_120` NVFP4 および低 VRAM INT4 量子化 H3 モデル、Viggle-Remake Swap/Edit モデル、TAEH3（約 10 MB）ライブ潜在プレビューデコーダ | MiniMax H3 Community License（`MiniMax-H3-*`）· 上流 Viggle-Remake 条項 · **MIT License**（`TAEH3`） |
| **`FastVideo/*`** | [FastVideo/FastH3-Omni-Comfy](https://huggingface.co/FastVideo/FastH3-Omni-Comfy) | FastH3 OmniRef 8 ステップ高速参照・モーション駆動モデル | **Apache-2.0 License**（ベースモデル条項も適用） |
| **`Lakonik/*`** | [Lakonik/pi-H3](https://huggingface.co/Lakonik/pi-H3) | `pi-H3 1.5` 4 ステップ / 2 ステップ DWD 高速アダプタ | 上流 `Lakonik/pi-H3` Model Card ライセンス |
| **`ideogram-ai/*`** | [ideogram-ai/Ideogram-4.6-dev-Comfy](https://huggingface.co/ideogram-ai/Ideogram-4.6-dev-Comfy) | Ideogram 4.6 dev 画像生成および指示編集（`qwen3vl_8b`, `flux2-vae`, 任意 Magic Prompt LoRA） | Ideogram 4.6 Dev Model License（HF Model Card 参照） |
| **ユーザー提供のローカルウェイト** | ローカルインポート / カスタム URL | `minimax_h3_latent_upscaler_3d_conv_v1_bf16`（3D 潜在アップスケーラ）およびコミュニティ／独自学習 LoRA | ユーザーが選択した各上流リポジトリのライセンスに準拠 |

> Tela や任意のローカル AI モデルを用いて商用制作を行うユーザーは、各上流ライセンス条項（Tela の `BUSL-1.1` 条件および各 Hugging Face Model Card 条項を含む）を確認・遵守する責任を負います。
