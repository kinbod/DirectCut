> **언어 / Languages**: [English](../../en/guides/01-windows-dev-build-guide.md) · [简体中文](../../../培训/01-Windows开发与构建指南.md) · [日本語](../../ja/guides/01-windows-dev-build-guide.md) · **한국어**

# Windows 개발, 검증 및 릴리스 빌드 가이드 (v1.1.0)

## 1. 사전 환경 요구 사항
- Windows 10/11 x64
- Visual Studio 2022 또는 Visual Studio 2026("C++를 사용한 데스크톱 개발" 워크로드 및 Windows 10/11 SDK 선택)
- CMake `>= 3.24`
- Node.js `>= 22` 및 `pnpm >= 10`
- DirectX 12 또는 Vulkan을 지원하는 최신 GPU 드라이버(`wgpu-native` WGSL 렌더링 및 NVENC/D3D11VA 하드웨어 가속용)

## 2. 네이티브 종속성 원클릭 다운로드
```powershell
pwsh -File scripts/fetch-deps.ps1
```
다운로드된 산출물은 `./third_party/`에 저장됩니다(`wgpu-native v29.0.1.1`, FFmpeg 9.1 LGPL Shared SDK, `miniaudio 0.11.26`, `nlohmann/json v3.12.0` 포함, `.gitignore`에 등록되어 오픈소스 저장소를 오염시키지 않음).

## 3. C++20 코어 및 Node-API 애드온 직렬 빌드
> **Windows 빌드 팁**: 병렬 MSBuild 충돌을 방지하기 위해 CLI와 Node-API 애드온 빌드는 항상 직렬로 실행하세요. 실행 중인 데스크톱 창이 `openeditroom_core.node`를 잠그고 있는 경우, 실행 중인 창을 강제 종료하지 말고 먼저 NTFS 핫 리네임을 수행한 뒤 다시 빌드하세요.

```powershell
# 1. 프런트엔드 및 cmake-js 종속성 설치
pnpm install

# 2. 헤드리스 CLI(openeditroom-cli.exe) 빌드
cmake -S native -B native/build -A x64 -DOPENEDITROOM_BUILD_ADDON=OFF
cmake --build native/build --config Release --target openeditroom-cli -j 4

# 3. Electron Node-API 네이티브 애드온(openeditroom_core.node) 빌드
pnpm build:addon
```

## 4. 전체 듀얼 트랙 자체 테스트 및 성능 벤치마크
```powershell
# C++20 헤드리스 자체 테스트(총 147개 어설션)
pnpm selftest

# 컬러 차트 오차(Film print 32³ LUT) 및 H.264/HEVC 16:9 / 9:16 왕복 검증
pnpm format-check

# 4K60 WGSL 멀티트랙 합성 + 32³ LUT + 역재생 벤치마크
pnpm bench

# 프런트엔드 타입 검사 및 프로덕션 빌드
pnpm typecheck
pnpm build

# 실제 HTTP MCP 전체 종단 간 검증(격리된 Electron 인스턴스를 자동 실행하여 62개 MCP 도구 및 NVENC/9:16 내보내기 검증)
pnpm test:mcp:full
```

## 5. Electron 데스크톱 실행 및 Windows 설치 프로그램 / 포터블 버전 패키징
```powershell
# 개발 모드 실행
pnpm dev

# Windows NSIS 설치 프로그램 + Portable 포터블 버전 패키징(출력 경로: ./dist/)
# openeditroom_core.node, openeditroom-cli.exe, wgpu_native.dll, FFmpeg LGPL DLLs,
# shaders/*.wgsl, samples/media/ 및 MIT/LGPL 라이선스 고지를 resources/에 자동 패키징
pnpm dist:win
```
