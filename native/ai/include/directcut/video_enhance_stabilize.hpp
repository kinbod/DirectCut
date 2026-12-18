// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <atomic>
#include <cstdint>
#include <functional>
#include <string>
#include <vector>

#include "directcut/media_engine.hpp"
#include "directcut/types.hpp"

namespace directcut {

// ============================================================================
// 1. Video Stabilization (480px Gray -> Grid Corners -> 3-Level FB LK -> RANSAC 2D Similarity -> .stab)
// ============================================================================

struct StabilizeFrameMotion {
    double time_sec = 0.0;
    double dx = 0.0;       // relative displacement X in analysis pixels (prev -> curr)
    double dy = 0.0;       // relative displacement Y in analysis pixels (prev -> curr)
    double d_theta = 0.0;  // relative rotation in radians (prev -> curr)
    double d_scale = 1.0;  // relative scale factor (prev -> curr)
    int inliers = 0;       // RANSAC consensus inlier count
};

struct StabilizeCacheData {
    bool ok = false;
    int version = 1;
    std::string media_path;
    std::string stamp_key;
    std::string cache_path;
    uint32_t analysis_width = 0;
    uint32_t analysis_height = 0;
    double fps = 30.0;
    double duration_sec = 0.0;
    std::string error;
    std::vector<StabilizeFrameMotion> motions;
};

struct StabilizeCompensation {
    double time_sec = 0.0;
    double offset_x = 0.0;     // normalized canvas width fraction
    double offset_y = 0.0;     // normalized canvas height fraction
    double rotation_deg = 0.0; // clockwise compensation in degrees
    double scale = 1.0;        // >= 1.0 border-safe zoom compensation
};

struct StabilizeSolution {
    bool ok = false;
    std::string error;
    std::string cache_key;
    std::string cache_path;
    double smoothness = 0.5;
    double max_zoom = 1.25;
    std::string method = "similarity";
    double required_zoom = 1.0;
    std::vector<StabilizeCompensation> frames;
};

/// Returns `<ai_cache_root>/Stabilize` (auto-created).
std::string stabilize_cache_dir();

/// Deterministic `.stab` disk cache path for a media path or explicit cache key.
std::string stabilize_cache_path_for(const std::string& media_path_or_key);

/// Saves a StabilizeCacheData record atomically as a `.stab` file.
bool save_stabilize_cache(const StabilizeCacheData& cache, const std::string& out_path = "");

/// Loads a `.stab` disk cache file by full path, media path, or cache_key.
bool load_stabilize_cache(const std::string& path_or_key, StabilizeCacheData& out_cache);

/// Estimates 2D similarity motion `(dx, dy, d_theta, d_scale)` between two grayscale frames
/// using grid Shi-Tomasi corners, 3-level pyramidal forward-backward Lucas-Kanade optical flow, and RANSAC.
StabilizeFrameMotion estimate_frame_motion_lk_ransac(
    const uint8_t* prev_gray,
    const uint8_t* curr_gray,
    uint32_t width,
    uint32_t height,
    double time_sec = 0.0,
    uint32_t frame_seed = 0
);

/// Analyzes a video file at <= 480px grayscale, computes frame-to-frame similarity motion,
/// and writes/reuses a `.stab` disk cache.
StabilizeCacheData stabilize_analyze_video(
    const std::string& media_path,
    bool use_cache = true,
    uint32_t max_analysis_edge = 480,
    std::atomic<bool>* cancel_flag = nullptr,
    const std::function<void(double)>& on_progress = {}
);

/// Solves smoothed per-frame camera stabilization compensations with strict black-border prevention
/// bounded by `max_zoom`.
StabilizeSolution stabilize_solve_path(
    const StabilizeCacheData& stab_cache,
    double smoothness = 0.5,
    double max_zoom = 1.25,
    const std::string& method = "similarity"
);

/// Linearly interpolates stabilization compensation at `time_sec`.
StabilizeFrameTransform sample_stabilize_transform_at(const StabilizeSolution& sol, double time_sec);

// ============================================================================
// 2. 2K Frame Enhancement (realesr-general-x4v3.onnx 256x256+16px Tiles / C++20 Fallback)
// ============================================================================

struct EnhanceResult {
    bool ok = false;
    bool onnx_executed = false;
    std::string backend; // "realesr_onnx" | "builtin_cpp20_2k"
    uint32_t out_width = 0;
    uint32_t out_height = 0;
    std::vector<uint8_t> rgba;
    std::string error;
};

/// Enhances an RGBA8 frame up to 2K (2560x1440) using `realesr-general-x4v3.onnx` (256x256 tiles + 16px overlap)
/// when installed, seamlessly falling back to pure C++20 multi-scale deblocking + edge-preserving bilateral sharpening.
EnhanceResult enhance_frame_2k_rgba(
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height,
    const EnhanceConfig& cfg,
    const std::string& explicit_model_path = ""
);

// ============================================================================
// 3. Object & Person Matting Routing + Media Engine Provider Registration
// ============================================================================

/// Pure C++20 border-color + center-surround saliency + guided-filter object foreground estimator.
void compute_object_matte_saliency_cv(
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height,
    std::vector<float>& out_prob,
    uint32_t& out_pw,
    uint32_t& out_ph
);

/// Registers subject-aware matting, 2K enhancement, and video stabilization callbacks into directcut_media.
void register_ai_media_providers();

} // namespace directcut
