// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <cstdint>
#include <memory>
#include <vector>

#include "directcut/types.hpp"

namespace directcut {

/// Deterministic cache key for an analytic SDF shape rasterization.
uint64_t compute_shape_cache_key(const ShapeStyle& style, uint32_t out_width, uint32_t out_height);

/// Renders a parametric vector ShapeStyle into a straight-alpha RGBA8 canvas buffer (out_width x out_height)
/// using exact 2D signed distance functions, optional linear gradient fill, anti-aliased stroke,
/// and separable drop shadow, backed by a thread-safe 64MB LRU cache.
std::shared_ptr<const std::vector<uint8_t>> render_shape_layer_rgba_shared(
    const ShapeStyle& style,
    uint32_t out_width,
    uint32_t out_height
);

} // namespace directcut
