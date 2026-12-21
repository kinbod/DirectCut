// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <cstdint>
#include <string>
#include <unordered_map>
#include <vector>

#include "directcut/types.hpp"

namespace directcut {

// ============================================================================
// 1. Premiere / Resolve Universal FCP 7 XML (<xmeml version="4">) Exporter
// ============================================================================

/// Generates a UTF-8 Final Cut Pro 7 XML (`<xmeml version="4">`) document string
/// compatible with Adobe Premiere Pro and DaVinci Resolve.
/// Optional `media_path_overrides` maps asset id (or original path) to a replacement
/// path (e.g. relative `Media/<file>` inside an interchange bundle).
std::string generate_fcp7_xmeml(
    const Project& project,
    const std::string& title = "Untitled",
    const std::unordered_map<std::string, std::string>* media_path_overrides = nullptr);

/// Writes the project timeline to `output_path` as UTF-8 FCP 7 XML (`<xmeml version="4">`).
bool export_fcp7_xmeml(
    const Project& project,
    const std::string& title,
    const std::string& output_path,
    std::string* err_out = nullptr,
    const std::unordered_map<std::string, std::string>* media_path_overrides = nullptr);

// ============================================================================
// 2. Industry-Standard CMX3600 EDL (.edl) Exporter
// ============================================================================

/// Generates a CMX3600 Edit Decision List (.edl) string sorted chronologically
/// for the primary video track and first audible audio track, plus marker locators.
std::string generate_cmx3600_edl(
    const Project& project,
    const std::string& title = "Untitled");

/// Writes the project timeline to `output_path` as UTF-8 CMX3600 EDL.
bool export_cmx3600_edl(
    const Project& project,
    const std::string& title,
    const std::string& output_path,
    std::string* err_out = nullptr);

// ============================================================================
// 3. Full-Format Interchange Bundle ZIP Exporter
// ============================================================================

struct InterchangeBundleResult {
    bool ok = false;
    std::string zip_path;
    std::string fcpxml_name = "project.fcpxml";
    std::string fcp7_xml_name = "project_fcp7.xml";
    std::string edl_name = "project.edl";
    int copied_media_count = 0;
    uint64_t zip_bytes = 0;
    std::string error;
};

/// Packages `project.fcpxml`, `project_fcp7.xml`, `project.edl`, `README.txt`,
/// and optionally copies local referenced media (`<= max_single_media_bytes`)
/// into `Media/<safe_unique_filename>` inside a portable `.zip` archive.
InterchangeBundleResult export_interchange_bundle_zip(
    const Project& project,
    const std::string& title,
    const std::string& zip_output_path,
    bool copy_media = true,
    uint64_t max_single_media_bytes = 256ull * 1024ull * 1024ull);

// ============================================================================
// 4. Cross-Model Median Color Match Pure Algorithm
// ============================================================================

struct ClipColorSample {
    std::string clip_id;
    double mean_luma = 0.5;
    double std_luma = 0.18;
    double mean_sat = 0.25;
    double rb_balance = 0.0;
    double gm_balance = 0.0;
};

struct ClipColorMatchPlan {
    std::string clip_id;
    ColorGrade matched_grade;
    double delta_luma = 0.0;
    double delta_contrast = 0.0;
    double delta_sat = 0.0;
    double delta_temp = 0.0;
};

/// Measures luminance mean/stddev, HSV saturation mean, red-blue balance, and
/// green-magenta balance from a packed RGBA8 frame buffer (grid-subsampled for large frames).
ClipColorSample measure_rgba_color_sample(
    const std::string& clip_id,
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height);

/// Computes gentle clamped `ColorGrade` corrections aligning each sample toward either
/// the named `reference_clip_id` or the per-channel median across all samples.
std::vector<ClipColorMatchPlan> compute_color_match_grades(
    const std::vector<ClipColorSample>& samples,
    const std::string& reference_clip_id = "",
    double strength = 0.75);

// ============================================================================
// 5. Short BGM Bar-Aligned Seamless Loop Segment Planner
// ============================================================================

struct BgmBarSegmentPlan {
    double timeline_start = 0.0;
    double duration = 0.0;
    double source_start = 0.0;
    double fade_in = 0.0;
    double fade_out = 0.0;
    int bars = 1;
};

struct BgmBarFitResult {
    double bpm = 120.0;
    int beats_per_bar = 4;
    double bar_duration_sec = 2.0;
    double target_duration_sec = 0.0;
    int loop_count = 1;
    std::vector<BgmBarSegmentPlan> segments;
};

/// Plans seamless bar-aligned loop segments to fit a short BGM track to `target_duration_sec`,
/// applying boundary cross-fades to avoid clicks and an outro fade on the final segment.
BgmBarFitResult plan_bar_aligned_bgm_segments(
    double source_duration_sec,
    double target_duration_sec,
    double bpm,
    int beats_per_bar = 4,
    double first_downbeat_sec = 0.0,
    double boundary_fade_sec = 0.12,
    double outro_fade_sec = 1.5);

} // namespace directcut
