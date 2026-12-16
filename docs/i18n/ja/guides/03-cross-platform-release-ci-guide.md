> **言語 / Languages**: [English](../../en/guides/03-cross-platform-release-ci-guide.md) · [简体中文](../../../培训/03-跨平台签名发版与三端CI运维手册.md) · **日本語** · [한국어](../../ko/guides/03-cross-platform-release-ci-guide.md)

# クロスプラットフォーム署名リリースおよび 3 OS CI 運用マニュアル（`v1.7.0`）

> **対象ロール**：リポジトリメンテナー / リリース管理者（Release Manager）
> **関連スクリプト・ワークフロー**：`scripts/release.mjs`、`.github/workflows/ci-cross-platform.yml`、`.github/workflows/release.yml`、`apps/desktop/electron-builder.yml`
> **運用目標**：6 ラウンドの照合で残った外部条件 2 件——① GitHub Actions 上での `windows-latest` / `macos-14` / `ubuntu-24.04` 3 OS 実機マトリックス検証（`#22 CompositionBuilder`）、② 公式 Windows Authenticode および Apple Developer ID / 公証用 GitHub Secrets の設定とタグ付き公式署名リリース実行（`#90 scripts/release.sh`）——をワンストップで完了するための運用ガイドです。

---

## 1. GitHub Repository Secrets 設定一覧

GitHub リポジトリの **Settings → Secrets and variables → Actions → Repository secrets** を開き、配布対象プラットフォームに応じて以下のシークレット変数を設定してください（`scripts/release.mjs` および `release.yml` は変数の存在有無のみを厳格にチェックし、**いかなる秘密鍵の値も出力・表示しません**）：

| 対象プラットフォーム | Secret 名 | 説明および取得方法 | 必須区分（公式署名リリース） |
|---|---|---|---|
| **Windows (Authenticode)** | `WIN_CSC_LINK`（または汎用 `CSC_LINK`） | コード署名用 `.pfx`/`.p12` 証明書ファイルの Base64 エンコード文字列（または HTTPS URL） | 必須 |
| **Windows (Authenticode)** | `WIN_CSC_KEY_PASSWORD`（または `CSC_KEY_PASSWORD`） | `.pfx`/`.p12` 証明書のエクスポートパスワード | 必須 |
| **macOS (Developer ID + Notarize)** | `CSC_LINK` | Apple `Developer ID Application` `.p12` 証明書の Base64 エンコード文字列 | 必須 |
| **macOS (Developer ID + Notarize)** | `CSC_KEY_PASSWORD` | Apple `.p12` 証明書のパスワード | 必須 |
| **macOS (Notarize)** | `APPLE_ID` | Apple Developer アカウントのメールアドレス | 必須 |
| **macOS (Notarize)** | `APPLE_APP_SPECIFIC_PASSWORD` | appleid.apple.com で生成した App 用パスワード（App-Specific Password） | 必須 |
| **macOS (Notarize)** | `APPLE_TEAM_ID` | Apple Developer 10 桁の Team ID | 必須 |
| **Linux（任意の検証署名）** | `GPG_PRIVATE_KEY`（または `LINUX_GPG_KEY_ID`） | `SHA256SUMS.txt` / Linux パッケージ検証用の GPG 秘密鍵 | 設定推奨 |

> **セキュリティ絶対原則**：`.pfx`、`.p12`、平文パスワードをコードリポジトリへコミットすることは厳禁です。`scripts/release.mjs` は対象プラットフォームの署名資格情報が検出されない場合、**デフォルトで公式リリースをブロックします**（明示的に `--unsigned` を渡した場合、または手動 `workflow_dispatch` で `allow_unsigned: true` を指定した場合のみ無署名テストパッケージングを許可します）。

---

## 2. ローカルリリース事前チェック（`pnpm release:dry-run`）

新バージョンをリリースする前に、まずローカルで副作用のない事前チェックを実行します：

```bash
pnpm release:dry-run
```

このコマンド（`node scripts/release.mjs --dry-run` と同等）は、**リポジトリ内のファイルを一切書き換えることなく** 4 項目の検証を実行します：

1. **`[1/4] Version parity`**：ルート `package.json`、`apps/desktop/package.json`、`native/mcp/src/mcp_engine.cpp` の 3 箇所のバージョン番号が 100% 一致しているか検証；
2. **`[2/4] Brand icons`**：`node scripts/make-icon.mjs --check` を呼び出し、`apps/desktop/build/icon.{png,ico,icns}` の 3 OS 分のマジックナンバーとサイズを検証；
3. **`[3/4] Git worktree & Signing`**：ワークツリーの未コミットパス数を報告し、プラットフォーム別に設定済みおよび未設定の署名環境変数名を一覧表示；
4. **`[4/4] Metadata preview`**：メモリ上で決定論的 ASCII ソートされた `SHA256SUMS.txt`、`latest.yml`、および Sparkle 2.x `appcast.xml`（デフォルトの参照先は `superfang-119/OpenEditroom`）を試算・検証し、`[OpenEditroom release.mjs] DRY-RUN OK (vX.Y.Z)` を出力して終了コード `0` で終了します。

### よく使う運用オプション

| コマンド | 用途 |
|---|---|
| `node scripts/release.mjs --dry-run` | 純粋なメモリ上事前検証（ファイル書き込み 0 件、バージョン・アイコン・メタデータ検証結果を常に返却） |
| `node scripts/release.mjs --platform win` | Windows 署名資格情報とクリーンなワークツリーを厳格検証（資格情報不足またはダーティツリー時は非 0 終了） |
| `node scripts/release.mjs --platform mac --unsigned --allow-dirty` | ローカルで証明書ゲートとダーティツリー遮断をスキップ（内部デバッグ専用） |
| `node scripts/release.mjs --emit-metadata --dist-dir dist --platform mac` | `dist/` ビルド成果物をスキャンし、`SHA256SUMS.txt`、プラットフォーム別 `latest-mac.yml`（`win→latest.yml`, `linux→latest-linux.yml`）、および `appcast.xml` を生成 |

---

## 3. 3 OS 実機 CI の確認と検収（`.github/workflows/ci-cross-platform.yml`）

ワークフロー **`Cross-Platform CI (Win / macOS / Linux)`** は、`main` へのプッシュ、PR 作成、または手動 `workflow_dispatch` のたびに 3 OS 実機マトリックスを並列起動します：

| Runner | プラットフォーム識別子 | ネイティブ依存関係とテキストエンジン | 主要検証ステップ |
|---|---|---|---|
| `windows-latest` | `win` | `scripts/fetch-deps.ps1` + GDI+ / D3D11VA / Vulkan | 直列 `build:native` → `pnpm selftest` → `build:addon`（明示的 `$PSNativeCommandUseErrorActionPreference = $true` + 各ステップ `$LASTEXITCODE` でエラー握り潰し防止） |
| `macos-14` | `mac` | Homebrew `cmake ninja ffmpeg pkg-config` + `wgpu-macos-aarch64` + CoreText | Ninja Release で `openeditroom-cli` ビルド → `DYLD_LIBRARY_PATH` を付与し `--selftest` 実行（CoreText と POSIX `SharedFrameRing` を検証）→ `cmake-js` へ `CMAKE_PREFIX_PATH` を透過渡しして Addon ビルド |
| `ubuntu-24.04` | `linux` | `apt` `libav*-dev libfreetype-dev libfontconfig1-dev libasound2-dev libvulkan-dev mesa-vulkan-drivers` + ネイティブ `pkg-config` | Ninja Release で `openeditroom-cli` ビルド → `LD_LIBRARY_PATH` を付与し `--selftest` 実行（FreeType2/FontConfig と POSIX `shm_open` を検証）→ `cmake-js` で Addon ビルド |

3 OS でネイティブ `--selftest` が通過した後、`shell: bash`（`set -euo pipefail`）配下で統一して順次実行します：
`make-icon --check` → `desktop test` → `desktop typecheck` → `desktop build` → `scripts/release.mjs --dry-run`。

**確認方法**：GitHub リポジトリで **Actions → Cross-Platform CI (Win / macOS / Linux)** を開き、`Build & Selftest (windows-latest)`、`Build & Selftest (macos-14)`、`Build & Selftest (ubuntu-24.04)` の 3 ジョブすべてがグリーンであることを確認すれば、`#22 CompositionBuilder` 非 Windows テキスト描画およびクロスプラットフォームビルドの実機初回検証クローズを確認できます。

---

## 4. タグ付き公式署名リリースの実行（`.github/workflows/release.yml`）

### 方法 A：セマンティックバージョンタグの公式プッシュ（推奨：自動で厳格署名検証し GitHub Release へ公開）

1. ローカルワークツリーがクリーンであり、`pnpm release:dry-run` が `DRY-RUN OK` を返すことを確認；
2. 現在の `main` コミットで 3 OS の `ci-cross-platform.yml` がすべてグリーンであることを確認；
3. バージョンタグを作成してプッシュ（`v1.7.0` の例）：

```bash
git tag -a v1.7.0 -m "Release OpenEditroom v1.7.0"
git push origin v1.7.0
```

4. `Release OpenEditroom` ワークフローが自動実行されます：
   - **事前ゲート（`verify-icons-and-unit`）**：`node scripts/release.mjs --dry-run`、`desktop test:unit`、`desktop typecheck` を実行；
   - **3 OS 署名およびパッケージング（`build-release` マトリックス）**：
     - `node scripts/release.mjs --platform <win|mac|linux> --allow-dirty` を厳格実行（タグトリガー時は `--unsigned` を付与しないため、証明書欠落時は即座に遮断）；
     - デスクトップアプリをビルドし、`electron-builder` により Windows NSIS/Portable（`.exe`）、macOS universal DMG/ZIP（`.dmg`/`.zip`）、Linux AppImage/DEB（`.AppImage`/`.deb`）および各プラットフォームの `latest*.yml` / `.blockmap` を生成して `--publish always` で GitHub Release へ自動公開；
     - `node scripts/release.mjs --emit-metadata --dist-dir dist --platform <win|mac|linux>` を実行し、`SHA256SUMS.txt`、`latest*.yml`、Sparkle 2.x `appcast.xml` アセットを生成・アップロード。

### 方法 B：手動ドライラン / プレリリーステスト（`workflow_dispatch`）

GitHub **Actions → Release OpenEditroom → Run workflow** から柔軟に選択可能です：
- `publish: false` + `allow_unsigned: true`：内部テスト用にパッケージングして Actions Artifact のみアップロード（GitHub Releases には公開しない）；
- `publish: false` + `allow_unsigned: false`：3 OS 署名ゲートの厳格なリハーサル（いずれかのプラットフォームの Secret が欠けていれば即座に失敗し、ゲート有効性を検証）；
- `publish: true` + `allow_unsigned: false`：公式署名リリースを手動トリガー。

---

## 5. リリース後の検収チェックリスト

1. **インストールと署名検証**：Windows では `.exe` のデジタル署名と SmartScreen ステータスを確認；macOS では `codesign --verify --deep --strict OpenEditroom.app` と `spctl -a -vv OpenEditroom.app` を実行して公証通過を確認；
2. **整合性チェック**：Release から `SHA256SUMS.txt` をダウンロードして `sha256sum -c SHA256SUMS.txt`（Windows は `Get-FileHash -Algorithm SHA256`）を実行し、全インストーラーのバイト単位の一致を確認；
3. **自動更新マニフェスト確認**：Release アセットに `latest.yml`（Win）、`latest-mac.yml`（macOS）、`latest-linux.yml`（Linux）、および `appcast.xml` が揃っていること（すべてのダウンロード URL が `https://github.com/superfang-119/OpenEditroom/releases/download/v<ver>/...` を正確に指していること）を確認。
