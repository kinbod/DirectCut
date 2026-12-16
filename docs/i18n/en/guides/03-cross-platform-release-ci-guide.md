> **Languages**: **English** · [简体中文](../../../培训/03-跨平台签名发版与三端CI运维手册.md) · [日本語](../../ja/guides/03-cross-platform-release-ci-guide.md) · [한국어](../../ko/guides/03-cross-platform-release-ci-guide.md)

# Cross-Platform Signed Release and 3-OS CI Operations Manual (`v1.7.0`)

> **Target Role**: Repository Maintainer / Release Manager
> **Related Scripts & Workflows**: `scripts/release.mjs`, `.github/workflows/ci-cross-platform.yml`, `.github/workflows/release.yml`, `apps/desktop/electron-builder.yml`
> **Operational Goal**: Guide administrators to close out the only 2 remaining external items from the 6-round reconciliation—(1) verifying the `windows-latest` / `macos-14` / `ubuntu-24.04` 3-OS real-runner matrix in GitHub Actions (`#22 CompositionBuilder`); (2) injecting official Windows Authenticode and Apple Developer ID/notarization GitHub Secrets and executing a tagged signed release (`#90 scripts/release.sh`).

---

## 1. GitHub Repository Secrets Checklist

In the GitHub repository, go to **Settings → Secrets and variables → Actions → Repository secrets** and configure the following secrets for your target distribution platforms (both `scripts/release.mjs` and `release.yml` strictly check only whether a variable is set and **never print or echo any secret values**):

| Target Platform | Secret Name | Description & How to Obtain | Required (Official Release) |
|---|---|---|---|
| **Windows (Authenticode)** | `WIN_CSC_LINK` (or generic `CSC_LINK`) | Base64-encoded string (or HTTPS URL) of the `.pfx`/`.p12` code-signing certificate file | Required |
| **Windows (Authenticode)** | `WIN_CSC_KEY_PASSWORD` (or `CSC_KEY_PASSWORD`) | Export password for the `.pfx`/`.p12` certificate | Required |
| **macOS (Developer ID + Notarize)** | `CSC_LINK` | Base64-encoded string of the Apple `Developer ID Application` `.p12` certificate | Required |
| **macOS (Developer ID + Notarize)** | `CSC_KEY_PASSWORD` | Password for the Apple `.p12` certificate | Required |
| **macOS (Notarize)** | `APPLE_ID` | Apple Developer account email | Required |
| **macOS (Notarize)** | `APPLE_APP_SPECIFIC_PASSWORD` | App-Specific Password generated at appleid.apple.com | Required |
| **macOS (Notarize)** | `APPLE_TEAM_ID` | 10-character Apple Developer Team ID | Required |
| **Linux (Optional Signature Verification)** | `GPG_PRIVATE_KEY` (or `LINUX_GPG_KEY_ID`) | GPG private key used for verifying `SHA256SUMS.txt` / Linux packages | Recommended |

> **Security Red Line**: Never commit `.pfx`, `.p12`, or plaintext passwords into the repository. When signing credentials for the target platform are not detected, `scripts/release.mjs` **blocks an official release by default** (unsigned test packaging is only allowed when `--unsigned` is explicitly passed or `allow_unsigned: true` is selected in a manual `workflow_dispatch`).

---

## 2. Local Pre-Release Dry Run (`pnpm release:dry-run`)

Before cutting a new release, run a side-effect-free local preflight check:

```bash
pnpm release:dry-run
```

This command (equivalent to `node scripts/release.mjs --dry-run`) performs 4 checks **without writing any files to the repository**:

1. **`[1/4] Version parity`**: Verifies 100% version parity across root `package.json`, `apps/desktop/package.json`, and `native/mcp/src/mcp_engine.cpp`;
2. **`[2/4] Brand icons`**: Calls `node scripts/make-icon.mjs --check` to verify the magic bytes and dimensions of `apps/desktop/build/icon.{png,ico,icns}` across all 3 platforms;
3. **`[3/4] Git worktree & Signing`**: Reports the number of uncommitted paths in the worktree and lists ready vs. missing signing environment variable names per platform;
4. **`[4/4] Metadata preview`**: Computes and validates deterministic ASCII-sorted `SHA256SUMS.txt`, `latest.yml`, and Sparkle 2.x `appcast.xml` in memory (defaulting to `superfang-119/OpenEditroom`), printing `[OpenEditroom release.mjs] DRY-RUN OK (vX.Y.Z)` and exiting with code `0`.

### Common Operational Flags

| Command | Purpose |
|---|---|
| `node scripts/release.mjs --dry-run` | Pure in-memory preflight (0 file writes; always outputs version, icon, and metadata validation results) |
| `node scripts/release.mjs --platform win` | Strict preflight enforcing Windows signing credentials and a clean worktree (exits non-zero if credentials are missing or the tree is dirty) |
| `node scripts/release.mjs --platform mac --unsigned --allow-dirty` | Bypass certificate gates and dirty-tree checks locally (internal debugging only) |
| `node scripts/release.mjs --emit-metadata --dist-dir dist --platform mac` | Scans `dist/` build artifacts and emits `SHA256SUMS.txt`, platform-specific `latest-mac.yml` (`win→latest.yml`, `linux→latest-linux.yml`), and `appcast.xml` |

---

## 3. Viewing and Verifying 3-OS Real-Runner CI (`.github/workflows/ci-cross-platform.yml`)

The **`Cross-Platform CI (Win / macOS / Linux)`** workflow automatically triggers the 3-OS real-runner matrix in parallel on every push to `main`, pull request, or manual `workflow_dispatch`:

| Runner | Platform ID | Native Dependencies & Text Engine | Core Verification Steps |
|---|---|---|---|
| `windows-latest` | `win` | `scripts/fetch-deps.ps1` + GDI+ / D3D11VA / Vulkan | Serial `build:native` → `pnpm selftest` → `build:addon` (explicit `$PSNativeCommandUseErrorActionPreference = $true` + per-command `$LASTEXITCODE` checks to avoid swallowed errors) |
| `macos-14` | `mac` | Homebrew `cmake ninja ffmpeg pkg-config` + `wgpu-macos-aarch64` + CoreText | Ninja Release builds `openeditroom-cli` → runs `--selftest` with `DYLD_LIBRARY_PATH` (verifying CoreText and POSIX `SharedFrameRing`) → `cmake-js` forwards `CMAKE_PREFIX_PATH` to build Addon |
| `ubuntu-24.04` | `linux` | `apt` `libav*-dev libfreetype-dev libfontconfig1-dev libasound2-dev libvulkan-dev mesa-vulkan-drivers` + native `pkg-config` | Ninja Release builds `openeditroom-cli` → runs `--selftest` with `LD_LIBRARY_PATH` (verifying FreeType2/FontConfig and POSIX `shm_open`) → `cmake-js` builds Addon |

After all 3 platforms pass native `--selftest`, each runs sequentially under `shell: bash` (`set -euo pipefail`):
`make-icon --check` → `desktop test` → `desktop typecheck` → `desktop build` → `scripts/release.mjs --dry-run`.

**How to Verify**: In the GitHub repository, open **Actions → Cross-Platform CI (Win / macOS / Linux)** and confirm that `Build & Selftest (windows-latest)`, `Build & Selftest (macos-14)`, and `Build & Selftest (ubuntu-24.04)` are all green. This closes out the real-runner verification loop for `#22 CompositionBuilder` non-Windows text rendering and cross-platform builds.

---

## 4. Executing a Tagged Official Signed Release (`.github/workflows/release.yml`)

### Method A: Push an Official Semantic Version Tag (Recommended; Automatically Enforces Signing and Publishes to GitHub Release)

1. Verify that the local worktree is clean and `pnpm release:dry-run` returns `DRY-RUN OK`;
2. Verify that `ci-cross-platform.yml` is completely green across all 3 platforms on the current `main` commit;
3. Create and push the version tag (using `v1.7.0` as an example):

```bash
git tag -a v1.7.0 -m "Release OpenEditroom v1.7.0"
git push origin v1.7.0
```

4. The `Release OpenEditroom` workflow automatically runs:
   - **Pre-gate (`verify-icons-and-unit`)**: Runs `node scripts/release.mjs --dry-run`, `desktop test:unit`, and `desktop typecheck`;
   - **3-OS Signing & Packaging (`build-release` matrix)**:
     - Strictly executes `node scripts/release.mjs --platform <win|mac|linux> --allow-dirty` (tag-triggered runs omit `--unsigned` and fail immediately if certificates are missing);
     - Builds the desktop app and packages via `electron-builder` into Windows NSIS/Portable (`.exe`), macOS universal DMG/ZIP (`.dmg`/`.zip`), Linux AppImage/DEB (`.AppImage`/`.deb`), and corresponding `latest*.yml` / `.blockmap` files, automatically `--publish always` to GitHub Release;
     - Runs `node scripts/release.mjs --emit-metadata --dist-dir dist --platform <win|mac|linux>` to generate and upload `SHA256SUMS.txt`, `latest*.yml`, and Sparkle 2.x `appcast.xml` assets.

### Method B: Manual Dry Run / Pre-Release Testing (`workflow_dispatch`)

In GitHub **Actions → Release OpenEditroom → Run workflow**, you can choose:
- `publish: false` + `allow_unsigned: true`: Packages and uploads Actions Artifacts only for internal testing, without publishing to GitHub Releases;
- `publish: false` + `allow_unsigned: false`: Strictly tests the 3-OS signing gate (fails immediately if any platform Secret is missing, verifying gate enforcement);
- `publish: true` + `allow_unsigned: false`: Manually triggers an official signed release.

---

## 5. Post-Release Verification Checklist

1. **Installation & Signature Verification**: On Windows, verify the `.exe` digital signature and SmartScreen status; on macOS, run `codesign --verify --deep --strict OpenEditroom.app` and `spctl -a -vv OpenEditroom.app` to confirm notarization succeeded;
2. **Integrity Check**: Download `SHA256SUMS.txt` from the Release and run `sha256sum -c SHA256SUMS.txt` (on Windows, use `Get-FileHash -Algorithm SHA256`) to confirm zero byte mismatch across all installers;
3. **Auto-Update Manifest Check**: Confirm that Release assets include `latest.yml` (Win), `latest-mac.yml` (macOS), `latest-linux.yml` (Linux), and `appcast.xml` (with all download URLs pointing accurately to `https://github.com/superfang-119/OpenEditroom/releases/download/v<ver>/...`).
