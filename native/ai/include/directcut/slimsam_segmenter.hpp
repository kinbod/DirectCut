// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <cstdint>
#include <string>
#include <utility>
#include <vector>

#include "directcut/media_engine.hpp"
#include "directcut/types.hpp"

namespace directcut {

/// Computes an 8-bit foreground alpha matte (`out_alpha`, size = width * height) for interactive
/// point-prompted object segmentation:
/// - Uses two-stage SlimSAM-77 ONNX (`slimsam-77-encoder.onnx` + `slimsam-77-decoder.onnx`) with a
///   thread-safe 16-frame LRU image embedding cache when installed and `cfg.engine != "geodesic"`.
/// - Seamlessly falls back to a pure C++20 multi-source Dijkstra 8-neighbor perceptual geodesic
///   distance matting solver refined with fast guided filtering, morphological erode/dilate, feathering, and invert.
bool compute_interactive_matte_alpha(
    uint64_t frame_uid,
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height,
    const InteractiveMatteConfig& cfg,
    std::vector<uint8_t>& out_alpha,
    std::string* out_backend = nullptr
);

/// Clears the thread-safe 16-frame SlimSAM-77 LRU image embedding cache.
void clear_slimsam_embedding_cache();

struct InteractiveMatteTrackResult {
    bool ok = false;
    std::string error;
    std::vector<InteractiveMattePointTrack> point_tracks;
    int samples_analyzed = 0;
    double mean_confidence = 0.0;
};

/// Tracks each initial positive/negative interactive matte point across a clip's timeline
/// using coarse-to-fine 2-level pyramid NCC + parabolic sub-pixel refinement + drift gating.
InteractiveMatteTrackResult track_interactive_matte_points(
    const Project& project,
    const Clip& clip,
    DecoderPool& decoders,
    double sample_step_sec = 0.25,
    double window_radius = 0.08
);

/// Pure in-memory frame-sequence point tracker (shared by clip tracker & --selftest).
InteractiveMatteTrackResult track_interactive_matte_points_frames(
    const std::vector<std::pair<double, VideoFrameRGBA>>& frames,
    const std::vector<MattePointPrompt>& initial_points,
    double window_radius = 0.08
);

} // namespace directcut
