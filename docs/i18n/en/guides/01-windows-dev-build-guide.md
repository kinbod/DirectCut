> **Languages**: **English** · [简体中文](../../../培训/01-Windows开发与构建指南.md) · [日本語](../../ja/guides/01-windows-dev-build-guide.md) · [한국어](../../ko/guides/01-windows-dev-build-guide.md)

# Windows Development, Verification, and Release Build Guide (v1.1.0)

## 1. Prerequisites
- Windows 10/11 x64
- Visual Studio 2022 or Visual Studio 2026 (with the "Desktop development with C++" workload and Windows 10/11 SDK selected)
- CMake `>= 3.24`
- Node.js `>= 22` and `pnpm >= 10`
- A modern GPU driver supporting DirectX 12 or Vulkan (for `wgpu-native` WGSL rendering and NVENC/D3D11VA hardware acceleration)

## 2. Fetch Native Dependencies in One Command
```powershell
pwsh -File scripts/fetch-deps.ps1
```
Downloaded artifacts are stored in `./third_party/` (including `wgpu-native v29.0.1.1`, FFmpeg 9.1 LGPL Shared SDK, `miniaudio 0.11.26`, and `nlohmann/json v3.12.0`, which is listed in `.gitignore` so it does not pollute the repository).

## 3. Build the C++20 Core and Node-API Addon Serially
> **Windows Build Tip**: Always build the CLI and the Node-API addon serially to avoid parallel MSBuild conflicts. If a running desktop window locks `openeditroom_core.node`, perform an NTFS hot-rename on it before rebuilding instead of force-killing the running desktop window.

```powershell
# 1. Install frontend and cmake-js dependencies
pnpm install

# 2. Build headless CLI (openeditroom-cli.exe)
cmake -S native -B native/build -A x64 -DOPENEDITROOM_BUILD_ADDON=OFF
cmake --build native/build --config Release --target openeditroom-cli -j 4

# 3. Build Electron Node-API native addon (openeditroom_core.node)
pnpm build:addon
```

## 4. Full Dual-Track Self-Tests and Benchmarks
```powershell
# C++20 headless self-test (full suite of 147 assertions)
pnpm selftest

# Color chart accuracy (Film print 32³ LUT) and H.264/HEVC 16:9 & 9:16 round-trip check
pnpm format-check

# 4K60 WGSL multi-track compositing + 32³ LUT + reverse playback benchmark
pnpm bench

# Frontend typecheck and production build
pnpm typecheck
pnpm build

# Full real HTTP MCP end-to-end verification (launches an isolated Electron instance covering 62 MCP tools and NVENC/9:16 export)
pnpm test:mcp:full
```

## 5. Launch the Electron Desktop App and Package Windows Installer / Portable Build
```powershell
# Start development mode
pnpm dev

# Package Windows NSIS installer + Portable build (outputs to ./dist/)
# Automatically packages openeditroom_core.node, openeditroom-cli.exe, wgpu_native.dll, FFmpeg LGPL DLLs,
# shaders/*.wgsl, samples/media/, and MIT/LGPL license notices into resources/
pnpm dist:win
```
