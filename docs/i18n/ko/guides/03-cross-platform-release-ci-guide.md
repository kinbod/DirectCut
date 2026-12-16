> **언어 / Languages**: [English](../../en/guides/03-cross-platform-release-ci-guide.md) · [简体中文](../../../培训/03-跨平台签名发版与三端CI运维手册.md) · [日本語](../../ja/guides/03-cross-platform-release-ci-guide.md) · **한국어**

# 크로스 플랫폼 서명 배포 및 3대 OS CI 운영 매뉴얼 (`v1.7.0`)

> **적용 역할**: 저장소 관리자 / 릴리스 관리자 (Release Manager)
> **연관 스크립트 및 워크플로**: `scripts/release.mjs`, `.github/workflows/ci-cross-platform.yml`, `.github/workflows/release.yml`, `apps/desktop/electron-builder.yml`
> **운영 목표**: 6차례 대조 검증 후 남은 외부 조건 2가지—① GitHub Actions에서 `windows-latest` / `macos-14` / `ubuntu-24.04` 3대 OS 실기 매트릭스 검증(`#22 CompositionBuilder`), ② 정식 Windows Authenticode 및 Apple Developer ID/공증 GitHub Secrets 주입 후 태그 기반 정식 서명 배포 실행(`#90 scripts/release.sh`)—을 원클릭으로 완결할 수 있도록 안내합니다.

---

## 1. GitHub Repository Secrets 설정 체크리스트

GitHub 저장소에서 **Settings → Secrets and variables → Actions → Repository secrets**를 열고 배포 대상 플랫폼에 따라 아래 비밀 변수를 등록하세요(`scripts/release.mjs`와 `release.yml` 모두 변수 존재 여부만 엄격히 확인하며 **어떠한 키 값도 출력하거나 에코하지 않습니다**):

| 대상 플랫폼 | Secret 이름 | 설명 및 발급 방법 | 필수 여부 (정식 서명 배포) |
|---|---|---|---|
| **Windows (Authenticode)** | `WIN_CSC_LINK` (또는 공용 `CSC_LINK`) | 코드 서명용 `.pfx`/`.p12` 인증서 파일의 Base64 인코딩 문자열(또는 HTTPS URL) | 필수 |
| **Windows (Authenticode)** | `WIN_CSC_KEY_PASSWORD` (또는 `CSC_KEY_PASSWORD`) | `.pfx`/`.p12` 인증서 내보내기 비밀번호 | 필수 |
| **macOS (Developer ID + Notarize)** | `CSC_LINK` | Apple `Developer ID Application` `.p12` 인증서의 Base64 인코딩 문자열 | 필수 |
| **macOS (Developer ID + Notarize)** | `CSC_KEY_PASSWORD` | Apple `.p12` 인증서 비밀번호 | 필수 |
| **macOS (Notarize)** | `APPLE_ID` | Apple Developer 계정 이메일 | 필수 |
| **macOS (Notarize)** | `APPLE_APP_SPECIFIC_PASSWORD` | appleid.apple.com에서 생성한 앱 전용 암호(App-Specific Password) | 필수 |
| **macOS (Notarize)** | `APPLE_TEAM_ID` | Apple Developer 10자리 Team ID | 필수 |
| **Linux (선택 검증 서명)** | `GPG_PRIVATE_KEY` (또는 `LINUX_GPG_KEY_ID`) | `SHA256SUMS.txt` / Linux 패키지 무결성 검증용 GPG 개인 키 | 설정 권장 |

> **보안 레드라인**: `.pfx`, `.p12` 또는 평문 비밀번호를 코드 저장소에 커밋하는 것은 엄격히 금지됩니다. `scripts/release.mjs`는 대상 플랫폼의 서명 자격 증명이 감지되지 않으면 **기본적으로 정식 배포를 차단합니다**(명시적으로 `--unsigned`를 전달하거나 수동 `workflow_dispatch`에서 `allow_unsigned: true`를 선택한 경우에만 비서명 테스트 패키징을 허용).

---

## 2. 로컬 배포 전 사전 점검 (`pnpm release:dry-run`)

새 버전을 배포하기 전에 먼저 로컬에서 부작용 없는 사전 점검을 실행하세요:

```bash
pnpm release:dry-run
```

이 명령(`node scripts/release.mjs --dry-run`과 동일)은 **저장소 파일을 전혀 수정하지 않고** 4가지 점검을 수행합니다:

1. **`[1/4] Version parity`**: 루트 `package.json`, `apps/desktop/package.json`, `native/mcp/src/mcp_engine.cpp` 세 곳의 버전 번호가 100% 일치하는지 검증;
2. **`[2/4] Brand icons`**: `node scripts/make-icon.mjs --check`를 호출해 `apps/desktop/build/icon.{png,ico,icns}` 3대 OS 매직 넘버 및 해상도 검증;
3. **`[3/4] Git worktree & Signing`**: 작업 트리의 미커밋 경로 수를 보고하고 플랫폼별로 준비된 서명 환경 변수명과 미설정 변수명을 나열;
4. **`[4/4] Metadata preview`**: 메모리에서 결정론적 ASCII 정렬된 `SHA256SUMS.txt`, `latest.yml` 및 Sparkle 2.x `appcast.xml`(기본 대상 `superfang-119/OpenEditroom`)을 시뮬레이션 및 검증하고 `[OpenEditroom release.mjs] DRY-RUN OK (vX.Y.Z)`와 종료 코드 `0`을 출력합니다.

### 주요 운영 옵션

| 명령 | 용도 |
|---|---|
| `node scripts/release.mjs --dry-run` | 순수 메모리 사전 점검(파일 쓰기 0건, 버전 및 아이콘/메타데이터 검증 결과 항상 반환) |
| `node scripts/release.mjs --platform win` | Windows 서명 자격 증명 및 클린 작업 트리 엄격 검증(자격 증명 누락 또는 더티 트리 시 0이 아닌 코드로 종료) |
| `node scripts/release.mjs --platform mac --unsigned --allow-dirty` | 로컬에서 인증서 게이트 및 더티 트리 차단 우회(내부 디버깅 전용) |
| `node scripts/release.mjs --emit-metadata --dist-dir dist --platform mac` | `dist/` 빌드 산출물을 스캔하여 `SHA256SUMS.txt`, 플랫폼별 `latest-mac.yml`(`win→latest.yml`, `linux→latest-linux.yml`) 및 `appcast.xml` 생성 |

---

## 3. 3대 OS 실기 CI 확인 및 검수 (`.github/workflows/ci-cross-platform.yml`)

워크플로 **`Cross-Platform CI (Win / macOS / Linux)`**는 `main` 푸시, PR 생성 또는 수동 `workflow_dispatch` 시마다 3대 OS 실기 매트릭스를 병렬로 자동 실행합니다:

| Runner | 플랫폼 코드 | 네이티브 종속성 및 텍스트 엔진 | 핵심 검증 단계 |
|---|---|---|---|
| `windows-latest` | `win` | `scripts/fetch-deps.ps1` + GDI+ / D3D11VA / Vulkan | 직렬 `build:native` → `pnpm selftest` → `build:addon` (명시적 `$PSNativeCommandUseErrorActionPreference = $true` + 단계별 `$LASTEXITCODE`로 오류 누락 방지) |
| `macos-14` | `mac` | Homebrew `cmake ninja ffmpeg pkg-config` + `wgpu-macos-aarch64` + CoreText | Ninja Release로 `openeditroom-cli` 빌드 → `DYLD_LIBRARY_PATH` 마운트 후 `--selftest` 실행(CoreText 및 POSIX `SharedFrameRing` 검증) → `cmake-js`에 `CMAKE_PREFIX_PATH` 전달하여 Addon 빌드 |
| `ubuntu-24.04` | `linux` | `apt` `libav*-dev libfreetype-dev libfontconfig1-dev libasound2-dev libvulkan-dev mesa-vulkan-drivers` + 네이티브 `pkg-config` | Ninja Release로 `openeditroom-cli` 빌드 → `LD_LIBRARY_PATH` 마운트 후 `--selftest` 실행(FreeType2/FontConfig 및 POSIX `shm_open` 검증) → `cmake-js`로 Addon 빌드 |

3대 OS 모두 네이티브 `--selftest`를 통과하면 공통으로 `shell: bash`(`set -euo pipefail`) 아래 순차 실행됩니다:
`make-icon --check` → `desktop test` → `desktop typecheck` → `desktop build` → `scripts/release.mjs --dry-run`.

**확인 방법**: GitHub 저장소에서 **Actions → Cross-Platform CI (Win / macOS / Linux)**로 이동하여 `Build & Selftest (windows-latest)`, `Build & Selftest (macos-14)`, `Build & Selftest (ubuntu-24.04)` 3개 작업이 모두 녹색으로 통과했는지 확인하면 `#22 CompositionBuilder` 비-Windows 텍스트 렌더링 및 크로스 플랫폼 빌드 실기 첫 검증 루프를 완료할 수 있습니다.

---

## 4. 태그 기반 정식 서명 배포 실행 (`.github/workflows/release.yml`)

### 방식 A: 정식 시맨틱 버전 태그 푸시 (권장: 자동 서명 강제 검증 및 GitHub Release 게시)

1. 로컬 작업 트리가 깨끗하고 `pnpm release:dry-run`이 `DRY-RUN OK`를 반환하는지 확인;
2. 현재 `main` 커밋에서 3대 OS `ci-cross-platform.yml`이 모두 녹색 통과했는지 확인;
3. 버전 태그를 생성하여 푸시(`v1.7.0` 예시):

```bash
git tag -a v1.7.0 -m "Release OpenEditroom v1.7.0"
git push origin v1.7.0
```

4. `Release OpenEditroom` 워크플로가 자동 실행됩니다:
   - **사전 게이트 (`verify-icons-and-unit`)**: `node scripts/release.mjs --dry-run`, `desktop test:unit`, `desktop typecheck` 실행;
   - **3대 OS 서명 및 패키징 (`build-release` 매트릭스)**:
     - `node scripts/release.mjs --platform <win|mac|linux> --allow-dirty`를 엄격히 실행(태그 트리거 시 `--unsigned` 미포함이므로 인증서 누락 시 즉시 차단);
     - 데스크톱 앱을 빌드하고 `electron-builder`를 통해 Windows NSIS/Portable(`.exe`), macOS universal DMG/ZIP(`.dmg`/`.zip`), Linux AppImage/DEB(`.AppImage`/`.deb`) 및 해당 플랫폼의 `latest*.yml` / `.blockmap`을 산출하여 `--publish always`로 GitHub Release에 자동 게시;
     - `node scripts/release.mjs --emit-metadata --dist-dir dist --platform <win|mac|linux>`를 실행해 `SHA256SUMS.txt`, `latest*.yml` 및 Sparkle 2.x `appcast.xml` 에셋을 생성·업로드.

### 방식 B: 수동 드라이런 / 사전 배포 테스트 (`workflow_dispatch`)

GitHub **Actions → Release OpenEditroom → Run workflow**에서 유연하게 선택할 수 있습니다:
- `publish: false` + `allow_unsigned: true`: 내부 테스트용으로 패키징하여 Actions Artifact만 업로드하고 GitHub Releases에는 공개하지 않음;
- `publish: false` + `allow_unsigned: false`: 3대 OS 서명 게이트 엄격 리허설(어느 플랫폼의 Secret이라도 누락되면 즉시 실패하여 게이트 유효성 검증);
- `publish: true` + `allow_unsigned: false`: 정식 서명 배포 수동 트리거.

---

## 5. 배포 후 검수 체크리스트

1. **설치 및 서명 확인**: Windows에서 `.exe` 디지털 서명과 SmartScreen 상태 확인; macOS에서 `codesign --verify --deep --strict OpenEditroom.app` 및 `spctl -a -vv OpenEditroom.app`을 실행해 공증 통과 확인;
2. **무결성 검증**: Release에서 `SHA256SUMS.txt`를 다운로드한 뒤 `sha256sum -c SHA256SUMS.txt`(Windows에서는 `Get-FileHash -Algorithm SHA256`)를 실행해 모든 설치 파일의 바이트 단위 일치 확인;
3. **자동 업데이트 매니페스트 확인**: Release 에셋에 `latest.yml`(Win), `latest-mac.yml`(macOS), `latest-linux.yml`(Linux) 및 `appcast.xml`이 모두 포함되어 있는지 확인(모든 다운로드 URL이 정확히 `https://github.com/superfang-119/OpenEditroom/releases/download/v<ver>/...`를 가리키는지 검증).
