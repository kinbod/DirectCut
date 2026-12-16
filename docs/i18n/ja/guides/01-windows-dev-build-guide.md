> **言語 / Languages**: [English](../../en/guides/01-windows-dev-build-guide.md) · [简体中文](../../../培训/01-Windows开发与构建指南.md) · **日本語** · [한국어](../../ko/guides/01-windows-dev-build-guide.md)

# Windows 開発・検証・リリースビルドガイド（v1.1.0）

## 1. 事前環境要件
- Windows 10/11 x64
- Visual Studio 2022 または Visual Studio 2026（「C++ によるデスクトップ開発」ワークロードおよび Windows 10/11 SDK を選択）
- CMake `>= 3.24`
- Node.js `>= 22` および `pnpm >= 10`
- DirectX 12 または Vulkan 対応の最新 GPU ドライバー（`wgpu-native` WGSL レンダリングおよび NVENC/D3D11VA ハードウェアアクセラレーション用）

## 2. ネイティブ依存関係の一括取得
```powershell
pwsh -File scripts/fetch-deps.ps1
```
取得した成果物は `./third_party/` に保存されます（`wgpu-native v29.0.1.1`、FFmpeg 9.1 LGPL Shared SDK、`miniaudio 0.11.26`、`nlohmann/json v3.12.0` を含み、`.gitignore` に登録済みのためリポジトリを汚染しません）。

## 3. C++20 コアと Node-API アドオンの直列ビルド
> **Windows ビルドのヒント**: MSBuild の並列競合を防ぐため、CLI と Node-API アドオンのビルドは常に直列で実行してください。起動中のデスクトップウィンドウによって `openeditroom_core.node` がロックされている場合は、実行中のウィンドウを強制終了せず、先に NTFS ホットリネームを行ってから再ビルドしてください。

```powershell
# 1. フロントエンドおよび cmake-js 依存パッケージをインストール
pnpm install

# 2. ヘッドレス CLI（openeditroom-cli.exe）をビルド
cmake -S native -B native/build -A x64 -DOPENEDITROOM_BUILD_ADDON=OFF
cmake --build native/build --config Release --target openeditroom-cli -j 4

# 3. Electron Node-API ネイティブアドオン（openeditroom_core.node）をビルド
pnpm build:addon
```

## 4. フルデュアルトラック自己テストおよび性能ベンチマーク
```powershell
# C++20 ヘッドレス自己テスト（全 147 件のアサーション）
pnpm selftest

# カラーチャート誤差（Film print 32³ LUT）および H.264/HEVC 16:9・9:16 ラウンドトリップ検証
pnpm format-check

# 4K60 WGSL マルチトラック合成 + 32³ LUT + 逆再生ベンチマーク
pnpm bench

# フロントエンド型チェックおよび本番ビルド
pnpm typecheck
pnpm build

# 実 HTTP MCP フル E2E 検証（分離された Electron インスタンスを自動起動し、62 個の MCP ツールと NVENC/9:16 エクスポートを網羅）
pnpm test:mcp:full
```

## 5. Electron デスクトップ版の起動および Windows インストーラー / ポータブル版のパッケージング
```powershell
# 開発モードを起動
pnpm dev

# Windows NSIS インストーラー + Portable ポータブル版をパッケージング（出力先：./dist/）
# openeditroom_core.node、openeditroom-cli.exe、wgpu_native.dll、FFmpeg LGPL DLLs、
# shaders/*.wgsl、samples/media/、および MIT/LGPL ライセンス表記を resources/ へ自動格納
pnpm dist:win
```
