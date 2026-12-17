// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <string>
#include <vector>

#include "directcut/types.hpp"

namespace directcut {

/// Evaluated additive/multiplicative motion pose at a given clip-local time.
/// Matches composite_layer.wgsl coordinate convention:
///   +dx = right (fraction of canvas width), +dy = down (fraction of canvas height),
///   +rotation = clockwise degrees, scale/sx/sy = multipliers, opacity in [0..1], blur in [0..1].
struct MotionPose {
    double dx = 0.0;
    double dy = 0.0;
    double scale = 1.0;
    double sx = 1.0;
    double sy = 1.0;
    double rotation = 0.0;
    double opacity = 1.0;
    double blur = 0.0;

    static constexpr MotionPose rest() { return MotionPose{}; }

    bool operator==(const MotionPose&) const = default;
};

struct MotionPresetSpec {
    std::string id;
    std::string slot_kind;   // "in_out" | "loop"
    std::string category;    // "basic" | "slide" | "zoom" | "dynamic" | "ambient"
    std::string name_en;
    std::string name_zh;
    double default_duration = 0.45;
    double default_speed = 1.0;
};

struct ShapePresetSpec {
    std::string id;
    std::string name_en;
    std::string name_zh;
    double default_width = 0.28;
    double default_height = 0.28;
    double default_corner_radius = 0.16;
    int default_points = 5;
};

/// Returns all 28 built-in motion presets (16 symmetric In/Out + 12 periodic Loop).
const std::vector<MotionPresetSpec>& list_motion_presets();

/// Returns all 8 built-in vector shape presets.
const std::vector<ShapePresetSpec>& list_shape_presets();

bool is_known_in_out_motion(const std::string& id);
bool is_known_loop_motion(const std::string& id);
bool is_known_shape_kind(const std::string& id);

/// Evaluates an In/Out symmetric motion at progress `s` in [-1.0, +1.0]:
///   s = -1.0 -> arriving start, s = 0.0 -> rest, s = +1.0 -> exiting end.
MotionPose evaluate_in_out_motion_pose(const std::string& kind, double s, double intensity = 1.0);

/// Evaluates a periodic Loop motion at normalized cycle phase `phase01` in [0.0, 1.0).
MotionPose evaluate_loop_motion_pose(const std::string& kind, double phase01, double intensity = 1.0);

/// Evaluates combined ClipMotion (In + Out + Loop) for a clip at `local_time_sec` in [0..clip_duration_sec].
/// Automatically scales In+Out durations proportionally if their sum exceeds `clip_duration_sec`.
MotionPose evaluate_clip_motion(const ClipMotion& motion, double local_time_sec, double clip_duration_sec);

} // namespace directcut
