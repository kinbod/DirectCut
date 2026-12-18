// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <vector>

namespace directcut {

struct FxPackageParamSpec {
    std::string id;
    std::string label;
    std::string type = "float"; // "float" | "int" | "bool"
    double default_value = 0.0;
    double min_value = 0.0;
    double max_value = 1.0;
    double step = 0.01;
    int slot = -1; // 0..15 for WGSL FxPkgUniforms p0..p3
};

struct FxPackageFixtureSpec {
    std::string name;
    double time_sec = 0.0;
    double intensity = 1.0;
    bool expect_nonzero_diff = true;
    double min_luma_diff = 0.001;
    std::map<std::string, double> params;

    // Wave 7 Phase 2: Declarative dual-texture transition fixture fields
    double progress = 0.5;
    bool has_progress = false;
    bool expect_identity_a = false;
    bool expect_identity_b = false;
    double max_diff_a = -1.0; // >= 0 overrides boundary/max mean RGB diff tolerance against frame A
    double max_diff_b = -1.0; // >= 0 overrides boundary/max mean RGB diff tolerance against frame B
    double min_diff_a = -1.0; // >= 0 overrides minimum mean RGB diff against frame A (default: min_luma_diff)
    double min_diff_b = -1.0; // >= 0 overrides minimum mean RGB diff against frame B (default: min_luma_diff)
};

struct FxPackageManifest {
    std::string id;            // e.g. "directcut.crt-phosphor"
    std::string name;
    std::string version;
    std::string author;
    std::string license;
    std::string category;
    std::string kind;          // "video" | "audio" | "transition"
    int format = 2;
    std::string description;
    std::string package_dir;
    std::string wgsl_path;
    std::string wgsl_source;
    std::string ffmpeg_chain_template; // for audio packages ([ffmpeg].chain)
    std::vector<FxPackageParamSpec> params;
    std::vector<FxPackageFixtureSpec> fixtures;
    bool valid = false;
    std::string validation_error;
};

struct FxPackageFixtureCaseResult {
    std::string fixture_name;
    bool passed = false;
    double mean_abs_diff = 0.0;
    double max_abs_diff = 0.0;
    std::string detail;
};

struct FxPackageFixtureRunReport {
    std::string package_id;
    std::string kind;
    bool ok = false;
    int passed_count = 0;
    int total_count = 0;
    std::string error;
    std::vector<FxPackageFixtureCaseResult> cases;
};

class FxPackageRegistry {
public:
    static FxPackageRegistry& instance();

    /// Discovers & loads all valid packages from default roots (`resources/fx-packages` resolved relative to exe/cwd,
    /// `DIRECTCUT_FX_PACKAGES_DIR` env var, plus any `extra_dirs`). Thread-safe.
    size_t discover_and_reload(const std::vector<std::string>& extra_dirs = {});

    /// Lazily ensures discovery ran at least once, then returns all valid loaded packages sorted by id.
    std::vector<FxPackageManifest> list_packages();

    /// Returns packages that failed validation during last reload (for diagnostics / security check).
    std::vector<FxPackageManifest> list_invalid_packages();

    /// Finds a valid package by id (also tolerates "pkg:<id>" prefix).
    std::optional<FxPackageManifest> find_package(const std::string& id_or_kind);

    /// Validates a single package directory without mutating the registry.
    bool validate_package_dir(const std::string& dir_path, FxPackageManifest& out_manifest, std::string* out_error = nullptr) const;

    /// Renders an audio package's `[ffmpeg].chain` template by substituting `{{param_id}}` / `{param_id}` and
    /// `{{intensity}}` / `{intensity}` with clamped numeric values (rejecting any unsafe characters / unresolved placeholders).
    bool render_audio_filter_chain(
        const std::string& pkg_id,
        const std::map<std::string, double>& params,
        double intensity,
        std::string& out_chain,
        std::string* out_error = nullptr
    );

    /// Returns currently searched root directories.
    std::vector<std::string> search_dirs() const;

    /// Monotonically incremented on every reload so GPU pipeline caches can detect reloads.
    uint64_t generation() const;

private:
    FxPackageRegistry();
    ~FxPackageRegistry();
    FxPackageRegistry(const FxPackageRegistry&) = delete;
    FxPackageRegistry& operator=(const FxPackageRegistry&) = delete;

    struct Impl;
    Impl* impl_;
};

class WgpuCompositor;

/// Runs deterministic golden-pixel (video/transition WGSL) or filter-chain (audio) fixture tests for one package (or all packages if pkg_id is empty).
std::vector<FxPackageFixtureRunReport> run_fx_package_fixtures(
    const std::string& pkg_id = "",
    WgpuCompositor* compositor = nullptr
);

} // namespace directcut
