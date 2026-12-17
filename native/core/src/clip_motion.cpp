// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/clip_motion.hpp"

#include <algorithm>
#include <cmath>

namespace directcut {

namespace {

constexpr double kTwoPi = 2.0 * directcut::kPi;

double clamp01(double v) {
    return std::isfinite(v) ? std::clamp(v, 0.0, 1.0) : 0.0;
}

double ease_out_cubic(double u) {
    const double t = 1.0 - clamp01(u);
    return 1.0 - t * t * t;
}

double ease_in_cubic(double u) {
    const double t = clamp01(u);
    return t * t * t;
}

double ease_out_back(double u) {
    const double t = clamp01(u) - 1.0;
    constexpr double c1 = 1.70158;
    constexpr double c3 = c1 + 1.0;
    return 1.0 + c3 * t * t * t + c1 * t * t;
}

double ease_in_back(double u) {
    const double t = clamp01(u);
    constexpr double c1 = 1.70158;
    constexpr double c3 = c1 + 1.0;
    return c3 * t * t * t - c1 * t * t;
}

double ease_out_bounce(double u) {
    double x = clamp01(u);
    constexpr double n1 = 7.5625;
    constexpr double d1 = 2.75;
    if (x < 1.0 / d1) {
        return n1 * x * x;
    } else if (x < 2.0 / d1) {
        x -= 1.5 / d1;
        return n1 * x * x + 0.75;
    } else if (x < 2.5 / d1) {
        x -= 2.25 / d1;
        return n1 * x * x + 0.9375;
    }
    x -= 2.625 / d1;
    return n1 * x * x + 0.984375;
}

MotionPose compose_poses(const MotionPose& base, const MotionPose& overlay) {
    MotionPose out;
    out.dx = base.dx + overlay.dx;
    out.dy = base.dy + overlay.dy;
    out.scale = std::max(0.001, base.scale * overlay.scale);
    out.sx = std::max(0.001, base.sx * overlay.sx);
    out.sy = std::max(0.001, base.sy * overlay.sy);
    out.rotation = base.rotation + overlay.rotation;
    out.opacity = clamp01(base.opacity * overlay.opacity);
    out.blur = clamp01(base.blur + overlay.blur);
    return out;
}

std::string normalize_id(const std::string& raw) {
    std::string out;
    out.reserve(raw.size());
    for (unsigned char ch : raw) {
        if (ch == ' ' || ch == '-') out.push_back('_');
        else if (ch >= 'A' && ch <= 'Z') out.push_back(static_cast<char>(ch - 'A' + 'a'));
        else out.push_back(static_cast<char>(ch));
    }
    return out;
}

} // namespace

const std::vector<MotionPresetSpec>& list_motion_presets() {
    static const std::vector<MotionPresetSpec> kPresets = {
        // 16 Symmetric In / Out Presets
        {"fade",       "in_out", "basic",   "Fade",       "淡入淡出", 0.45, 1.0},
        {"slide_left", "in_out", "slide",   "Slide Left", "左滑",     0.45, 1.0},
        {"slide_right","in_out", "slide",   "Slide Right","右滑",     0.45, 1.0},
        {"slide_up",   "in_out", "slide",   "Slide Up",   "上滑",     0.45, 1.0},
        {"slide_down", "in_out", "slide",   "Slide Down", "下滑",     0.45, 1.0},
        {"zoom_in",    "in_out", "zoom",    "Zoom In",    "放大切入", 0.45, 1.0},
        {"zoom_out",   "in_out", "zoom",    "Zoom Out",   "缩小切入", 0.45, 1.0},
        {"pop",        "in_out", "dynamic", "Elastic Pop","Q弹弹出",  0.50, 1.0},
        {"drop",       "in_out", "dynamic", "Bounce Drop","重力坠落", 0.55, 1.0},
        {"rise",       "in_out", "basic",   "Gentle Rise","轻柔上浮", 0.50, 1.0},
        {"spin",       "in_out", "dynamic", "Spin",       "旋转飞入", 0.50, 1.0},
        {"flip_x",     "in_out", "dynamic", "Flip X",     "水平翻转", 0.45, 1.0},
        {"flip_y",     "in_out", "dynamic", "Flip Y",     "垂直翻转", 0.45, 1.0},
        {"swing",      "in_out", "dynamic", "Hinge Swing","钟摆切入", 0.55, 1.0},
        {"squash",     "in_out", "dynamic", "Squash Pop", "挤压弹跳", 0.50, 1.0},
        {"whip_blur",  "in_out", "zoom",    "Whip Blur",  "高速甩糊", 0.40, 1.0},

        // 12 Periodic Loop Presets
        {"float",      "loop",   "ambient", "Float",      "轻柔悬浮", 0.0, 1.0},
        {"pulse",      "loop",   "ambient", "Pulse",      "呼吸缩放", 0.0, 1.0},
        {"heartbeat",  "loop",   "dynamic", "Heartbeat",  "双拍心跳", 0.0, 1.0},
        {"shake",      "loop",   "dynamic", "Shake",      "手持抖动", 0.0, 1.5},
        {"sway",       "loop",   "ambient", "Sway",       "左右摇曳", 0.0, 1.0},
        {"spin_cw",    "loop",   "dynamic", "Continuous Spin", "连续旋转", 0.0, 0.8},
        {"bounce",     "loop",   "dynamic", "Bounce",     "上下弹跳", 0.0, 1.2},
        {"jitter",     "loop",   "dynamic", "Micro Jitter","微颤抖",  0.0, 2.0},
        {"pendulum",   "loop",   "ambient", "Pendulum",   "钟摆晃动", 0.0, 1.0},
        {"flash",      "loop",   "basic",   "Flash",      "闪烁脉冲", 0.0, 1.4},
        {"jelly",      "loop",   "dynamic", "Jelly Wobble","果冻果弹",0.0, 1.2},
        {"orbit",      "loop",   "ambient", "Orbit Drift","环形游走", 0.0, 1.0},
    };
    return kPresets;
}

const std::vector<ShapePresetSpec>& list_shape_presets() {
    static const std::vector<ShapePresetSpec> kShapes = {
        {"rounded_rect", "Rounded Rect", "圆角矩形", 0.30, 0.24, 0.18, 5},
        {"rectangle",    "Rectangle",    "直角矩形", 0.30, 0.24, 0.00, 5},
        {"circle",       "Circle",       "正圆",     0.26, 0.26, 0.00, 5},
        {"ellipse",      "Ellipse",      "椭圆",     0.34, 0.22, 0.00, 5},
        {"triangle",     "Triangle",     "三角形",   0.26, 0.24, 0.00, 3},
        {"star",         "Star",         "星形",     0.26, 0.26, 0.00, 5},
        {"arrow",        "Arrow",        "箭头",     0.32, 0.20, 0.00, 5},
        {"capsule",      "Capsule",      "胶囊条",   0.38, 0.12, 0.50, 5},
    };
    return kShapes;
}

bool is_known_in_out_motion(const std::string& id) {
    const std::string norm = normalize_id(id);
    if (norm.empty() || norm == "none") return true;
    for (const auto& p : list_motion_presets()) {
        if (p.slot_kind == "in_out" && p.id == norm) return true;
    }
    return false;
}

bool is_known_loop_motion(const std::string& id) {
    const std::string norm = normalize_id(id);
    if (norm.empty() || norm == "none") return true;
    for (const auto& p : list_motion_presets()) {
        if (p.slot_kind == "loop" && p.id == norm) return true;
    }
    return false;
}

bool is_known_shape_kind(const std::string& id) {
    const std::string norm = normalize_id(id);
    for (const auto& s : list_shape_presets()) {
        if (s.id == norm) return true;
    }
    return false;
}

MotionPose evaluate_in_out_motion_pose(const std::string& raw_kind, double s, double intensity) {
    const std::string kind = normalize_id(raw_kind);
    if (kind.empty() || kind == "none" || !std::isfinite(s)) return MotionPose::rest();

    const double sc = std::isfinite(s) ? std::clamp(s, -1.0, 1.0) : 0.0;
    const double gone = std::abs(sc);
    if (gone <= 1e-7) return MotionPose::rest();

    const double k = std::isfinite(intensity) ? std::clamp(intensity, 0.05, 3.0) : 1.0;
    const bool entering = sc < 0.0;
    const double u_in = 1.0 - gone; // 0 at edge -> 1 at rest

    // Smooth monotonic displacement envelope: -1..0 while entering, 0..+1 while exiting
    const double travel = entering
        ? -(1.0 - ease_out_cubic(u_in))
        : ease_in_cubic(gone);
    // Symmetric departure magnitude 0 at rest -> 1 at edge
    const double away = std::abs(travel);

    MotionPose p = MotionPose::rest();

    if (kind == "fade") {
        p.opacity = clamp01(1.0 - away);
    } else if (kind == "slide_left") {
        p.dx = travel * 1.05 * k;
        p.opacity = clamp01(1.0 - std::pow(gone, 3.5));
    } else if (kind == "slide_right") {
        p.dx = -travel * 1.05 * k;
        p.opacity = clamp01(1.0 - std::pow(gone, 3.5));
    } else if (kind == "slide_up") {
        p.dy = travel * 1.05 * k;
        p.opacity = clamp01(1.0 - std::pow(gone, 3.5));
    } else if (kind == "slide_down") {
        p.dy = -travel * 1.05 * k;
        p.opacity = clamp01(1.0 - std::pow(gone, 3.5));
    } else if (kind == "zoom_in") {
        const double factor = entering ? (1.0 - 0.85 * k * away) : (1.0 + 1.25 * k * away);
        p.scale = std::max(0.05, factor);
        p.opacity = clamp01(1.0 - gone * 0.92);
    } else if (kind == "zoom_out") {
        const double factor = entering ? (1.0 + 1.25 * k * away) : (1.0 - 0.85 * k * away);
        p.scale = std::max(0.05, factor);
        p.opacity = clamp01(1.0 - gone * 0.92);
    } else if (kind == "pop") {
        const double b = entering ? ease_out_back(u_in) : (1.0 - ease_in_back(gone));
        p.scale = std::max(0.02, 1.0 + (b - 1.0) * std::clamp(k, 0.2, 2.0));
        p.opacity = clamp01(1.0 - std::pow(gone, 4.0));
    } else if (kind == "drop") {
        if (entering) {
            const double b = ease_out_bounce(u_in);
            p.dy = -(1.0 - b) * 0.85 * k;
        } else {
            p.dy = ease_in_cubic(gone) * 0.95 * k;
        }
        p.opacity = clamp01(1.0 - std::pow(gone, 3.2));
    } else if (kind == "rise") {
        p.dy = (entering ? away : -away) * 0.22 * k;
        p.opacity = clamp01(1.0 - away);
    } else if (kind == "spin") {
        p.rotation = travel * 180.0 * k;
        p.scale = std::max(0.08, 1.0 - 0.72 * away);
        p.opacity = clamp01(1.0 - std::pow(gone, 2.2));
    } else if (kind == "flip_x") {
        const double squeeze = std::cos(away * (kPi * 0.48));
        p.sx = std::max(0.02, squeeze);
        p.opacity = clamp01(1.0 - std::pow(gone, 3.0));
    } else if (kind == "flip_y") {
        const double squeeze = std::cos(away * (kPi * 0.48));
        p.sy = std::max(0.02, squeeze);
        p.opacity = clamp01(1.0 - std::pow(gone, 3.0));
    } else if (kind == "swing") {
        const double damp = std::sin(away * kPi * 1.5) * 0.25 + away;
        p.rotation = travel * 38.0 * k * clamp01(damp + 0.35);
        p.dx = travel * 0.14 * k;
        p.opacity = clamp01(1.0 - std::pow(gone, 2.8));
    } else if (kind == "squash") {
        if (entering) {
            const double b = ease_out_back(u_in);
            const double stretch = std::sin(clamp01(u_in) * kPi) * 0.32 * k;
            p.sx = std::max(0.15, b + stretch);
            p.sy = std::max(0.15, b - stretch * 0.65);
        } else {
            const double stretch = ease_in_cubic(gone) * 0.45 * k;
            p.sx = std::max(0.10, 1.0 + stretch);
            p.sy = std::max(0.05, 1.0 - gone * 0.85);
        }
        p.opacity = clamp01(1.0 - std::pow(gone, 3.5));
    } else if (kind == "whip_blur") {
        p.dx = travel * 0.65 * k;
        p.scale = 1.0 + 0.18 * k * std::sin(away * kPi * 0.5);
        p.blur = clamp01(away * 0.85 * k);
        p.opacity = clamp01(1.0 - std::pow(gone, 2.5));
    }

    return p;
}

MotionPose evaluate_loop_motion_pose(const std::string& raw_kind, double phase01, double intensity) {
    const std::string kind = normalize_id(raw_kind);
    if (kind.empty() || kind == "none") return MotionPose::rest();

    double ph = std::isfinite(phase01) ? std::fmod(phase01, 1.0) : 0.0;
    if (ph < 0.0) ph += 1.0;
    const double k = std::isfinite(intensity) ? std::clamp(intensity, 0.05, 3.0) : 1.0;
    const double theta = ph * kTwoPi;

    MotionPose p = MotionPose::rest();

    if (kind == "float") {
        p.dy = std::sin(theta) * 0.035 * k;
        p.dx = std::sin(theta * 0.5) * 0.008 * k;
    } else if (kind == "pulse") {
        p.scale = std::max(0.2, 1.0 + std::sin(theta) * 0.075 * k);
    } else if (kind == "heartbeat") {
        // Double beat within [0..0.45], calm for [0.45..1.0]
        double beat = 0.0;
        if (ph < 0.18) {
            beat = std::sin((ph / 0.18) * kPi) * 0.12;
        } else if (ph >= 0.24 && ph < 0.42) {
            beat = std::sin(((ph - 0.24) / 0.18) * kPi) * 0.085;
        }
        p.scale = std::max(0.2, 1.0 + beat * k);
    } else if (kind == "shake") {
        p.dx = (std::sin(theta * 3.0) * 0.018 + std::cos(theta * 5.0) * 0.008) * k;
        p.dy = (std::cos(theta * 4.0) * 0.015 + std::sin(theta * 6.0) * 0.006) * k;
        p.rotation = std::sin(theta * 3.0 + 0.6) * 2.2 * k;
    } else if (kind == "sway") {
        p.dx = std::sin(theta) * 0.045 * k;
        p.rotation = std::sin(theta) * 4.5 * k;
    } else if (kind == "spin_cw") {
        p.rotation = ph * 360.0 * k;
    } else if (kind == "bounce") {
        const double b = std::abs(std::sin(theta));
        p.dy = -b * 0.075 * k;
        const double sq = (1.0 - b) * 0.08 * k;
        p.sx = std::max(0.4, 1.0 + sq);
        p.sy = std::max(0.4, 1.0 - sq * 0.75);
    } else if (kind == "jitter") {
        p.dx = std::sin(theta * 7.0) * 0.0075 * k;
        p.dy = std::cos(theta * 9.0 + 1.1) * 0.0075 * k;
        p.rotation = std::sin(theta * 6.0) * 1.1 * k;
    } else if (kind == "pendulum") {
        p.rotation = std::sin(theta) * 11.0 * k;
        p.dx = std::sin(theta) * 0.024 * k;
    } else if (kind == "flash") {
        p.opacity = clamp01(1.0 - (0.5 - 0.5 * std::cos(theta)) * 0.62 * clamp01(k));
    } else if (kind == "jelly") {
        const double wave = std::sin(theta * 2.0);
        p.sx = std::max(0.4, 1.0 + wave * 0.11 * k);
        p.sy = std::max(0.4, 1.0 - wave * 0.09 * k);
        p.rotation = std::cos(theta) * 3.0 * k;
    } else if (kind == "orbit") {
        p.dx = std::cos(theta) * 0.036 * k;
        p.dy = std::sin(theta) * 0.026 * k;
    }

    return p;
}

MotionPose evaluate_clip_motion(const ClipMotion& motion, double local_time_sec, double clip_duration_sec) {
    if (!motion.is_active()) return MotionPose::rest();

    const double dur = std::max(1e-6, clip_duration_sec);
    const double t = std::clamp(local_time_sec, 0.0, dur);

    MotionPose out = MotionPose::rest();

    // 1. Periodic loop layer underneath transitions
    if (motion.loop.has_value() && motion.loop->is_active()) {
        const double speed = std::clamp(motion.loop->speed, 0.1, 5.0);
        const double period = 1.6 / speed;
        const double phase = std::fmod(t / period, 1.0);
        out = compose_poses(out, evaluate_loop_motion_pose(motion.loop->kind, phase, motion.loop->intensity));
    }

    // 2. Proportional scaling so Entrance and Exit never overlap even on short clips
    double in_dur = (motion.in.has_value() && motion.in->is_active())
        ? std::max(0.01, motion.in->duration)
        : 0.0;
    double out_dur = (motion.out.has_value() && motion.out->is_active())
        ? std::max(0.01, motion.out->duration)
        : 0.0;
    if (in_dur + out_dur > dur && (in_dur + out_dur) > 1e-6) {
        const double ratio = dur / (in_dur + out_dur);
        in_dur *= ratio;
        out_dur *= ratio;
    }

    if (in_dur > 1e-6 && t < in_dur) {
        const double s = -1.0 + clamp01(t / in_dur);
        out = compose_poses(out, evaluate_in_out_motion_pose(motion.in->kind, s, motion.in->intensity));
    }
    if (out_dur > 1e-6 && t > dur - out_dur) {
        const double rem = std::max(0.0, dur - t);
        const double s = 1.0 - clamp01(rem / out_dur);
        out = compose_poses(out, evaluate_in_out_motion_pose(motion.out->kind, s, motion.out->intensity));
    }

    return out;
}

} // namespace directcut
