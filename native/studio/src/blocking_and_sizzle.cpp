// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directstudio/blocking_and_sizzle.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <map>
#include <set>
#include <sstream>
#include <utility>
#include <vector>

#include "directstudio/prompt_compiler.hpp"
#include "directstudio/studio_features.hpp"
#include "directstudio/take_ranker.hpp"

namespace directstudio {

namespace {

constexpr double kPi = 3.14159265358979323846;

double deg_to_rad(double deg) { return deg * kPi / 180.0; }
double rad_to_deg(double rad) { return rad * 180.0 / kPi; }

double round1(double v) { return std::round(v * 10.0) / 10.0; }
double round2(double v) { return std::round(v * 100.0) / 100.0; }
double round3(double v) { return std::round(v * 1000.0) / 1000.0; }

double normalize_angle_deg(double deg) {
    double a = std::fmod(deg, 360.0);
    if (a > 180.0) a -= 360.0;
    if (a <= -180.0) a += 360.0;
    return a;
}

std::string format_fixed1(double v) {
    std::ostringstream oss;
    oss << std::fixed << std::setprecision(1) << v;
    return oss.str();
}

std::string lower_ascii_bs(std::string s) {
    for (char& c : s) {
        if (static_cast<unsigned char>(c) < 0x80) {
            c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
        }
    }
    return s;
}

std::string trim_bs(const std::string& s) {
    const auto a = s.find_first_not_of(" \t\r\n");
    if (a == std::string::npos) return {};
    const auto b = s.find_last_not_of(" \t\r\n");
    return s.substr(a, b - a + 1);
}

std::string collapse_ws_bs(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    bool in_ws = false;
    for (unsigned char c : s) {
        if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
            if (!out.empty() && !in_ws) out.push_back(' ');
            in_ws = true;
        } else {
            out.push_back(static_cast<char>(c));
            in_ws = false;
        }
    }
    return trim_bs(out);
}

std::string sanitize_id_bs(const std::string& s, const std::string& fallback) {
    std::string out;
    for (unsigned char c : s) {
        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') ||
            c == '_' || c == '-') {
            out.push_back(static_cast<char>(std::tolower(c)));
        } else if (c == ' ') {
            if (!out.empty() && out.back() != '_') out.push_back('_');
        }
    }
    while (!out.empty() && (out.back() == '_' || out.back() == '-')) out.pop_back();
    if (out.size() > 48) out.resize(48);
    return out.empty() ? fallback : out;
}

std::string make_unique_shot_id(const StudioProject& proj, const std::string& base) {
    std::set<std::string> used;
    for (const auto& s : proj.shots) used.insert(s.id);
    if (!used.count(base)) return base;
    for (int i = 2; i < 10000; ++i) {
        const std::string cand = base + "_" + std::to_string(i);
        if (!used.count(cand)) return cand;
    }
    return base + "_x";
}

std::string make_unique_node_id(const StudioProject& proj, const std::string& base) {
    std::set<std::string> used;
    for (const auto& n : proj.canvas.nodes) used.insert(n.id);
    if (!used.count(base)) return base;
    for (int i = 2; i < 10000; ++i) {
        const std::string cand = base + "_" + std::to_string(i);
        if (!used.count(cand)) return cand;
    }
    return base + "_x";
}

std::string make_unique_edge_id(const StudioProject& proj, const std::string& base) {
    std::set<std::string> used;
    for (const auto& e : proj.canvas.edges) used.insert(e.id);
    if (!used.count(base)) return base;
    for (int i = 2; i < 10000; ++i) {
        const std::string cand = base + "_" + std::to_string(i);
        if (!used.count(cand)) return cand;
    }
    return base + "_x";
}

std::string next_shot_code_bs(const StudioProject& proj) {
    int max_num = 0;
    for (const auto& s : proj.shots) {
        if (s.code.size() >= 2 && (s.code[0] == 'S' || s.code[0] == 's')) {
            int val = 0;
            bool digits = true;
            for (size_t i = 1; i < s.code.size(); ++i) {
                if (!std::isdigit(static_cast<unsigned char>(s.code[i]))) {
                    digits = false;
                    break;
                }
                val = val * 10 + (s.code[i] - '0');
            }
            if (digits && val > max_num) max_num = val;
        }
    }
    const int n = std::max(max_num + 1, static_cast<int>(proj.shots.size()) + 1);
    std::ostringstream oss;
    oss << 'S' << std::setw(2) << std::setfill('0') << n;
    return oss.str();
}

std::string normalize_aspect_ratio_bs(const std::string& raw, const std::string& fallback = "16:9") {
    const std::string s = trim_bs(raw);
    if (s == "16:9" || s == "9:16" || s == "1:1" || s == "4:3" || s == "3:4" || s == "21:9") {
        return s;
    }
    return fallback;
}

double compute_fov_deg_from_focal(double focal_mm) {
    const double f = std::clamp(focal_mm, 12.0, 200.0);
    // 36mm full-frame horizontal sensor width
    const double fov = 2.0 * std::atan(36.0 / (2.0 * f)) * 180.0 / kPi;
    return round1(std::clamp(fov, 12.0, 108.0));
}

std::string screen_zone_en(double ndc_x, bool behind) {
    if (behind) return "off-stage behind camera";
    if (ndc_x < -0.55) return "screen-left";
    if (ndc_x < -0.18) return "center-left";
    if (ndc_x <= 0.18) return "center";
    if (ndc_x <= 0.55) return "center-right";
    return "screen-right";
}

std::string screen_zone_zh(double ndc_x, bool behind) {
    if (behind) return "机位后方景外";
    if (ndc_x < -0.55) return "画面左侧";
    if (ndc_x < -0.18) return "画面中偏左";
    if (ndc_x <= 0.18) return "画面中央";
    if (ndc_x <= 0.55) return "画面中偏右";
    return "画面右侧";
}

std::string depth_band_en(double depth_m) {
    if (depth_m < 2.0) return "foreground";
    if (depth_m <= 4.5) return "midground";
    return "background";
}

std::string depth_band_zh(double depth_m) {
    if (depth_m < 2.0) return "前景";
    if (depth_m <= 4.5) return "中景";
    return "后景";
}

std::pair<std::string, std::string> recommend_shot_scale(double depth_m, double fov_deg) {
    const double d = std::max(0.4, depth_m);
    const double half_tan = std::tan(deg_to_rad(std::clamp(fov_deg, 12.0, 110.0) * 0.5));
    const double span_m = 2.0 * d * half_tan;
    if (span_m < 1.15) return {"extreme close-up", "特写"};
    if (span_m < 1.95) return {"close-up", "近景特写"};
    if (span_m < 3.10) return {"medium close-up", "中近景"};
    if (span_m < 4.75) return {"medium shot", "中景"};
    if (span_m < 7.20) return {"medium wide shot", "中全景"};
    return {"wide establishing shot", "全景"};
}

// ---------------------------------------------------------------------------
// Blocking helpers
// ---------------------------------------------------------------------------

nlohmann::json make_blocking_actor(
    const std::string& id,
    const std::string& name,
    const std::string& role_tag,
    double x,
    double z,
    double yaw_deg,
    double move_to_x,
    double move_to_z,
    const std::string& gaze_target_id,
    const std::string& color) {
    return {
        {"id", id},
        {"name", name},
        {"roleTag", role_tag},
        {"x", round2(x)},
        {"z", round2(z)},
        {"yawDeg", round1(normalize_angle_deg(yaw_deg))},
        {"moveToX", round2(move_to_x)},
        {"moveToZ", round2(move_to_z)},
        {"gazeTargetId", gaze_target_id},
        {"color", color}
    };
}

nlohmann::json make_blocking_cam(
    const std::string& id,
    const std::string& label,
    double x,
    double z,
    double yaw_deg,
    double focal_mm,
    double height_m) {
    const double clamped_focal = std::clamp(focal_mm, 14.0, 200.0);
    return {
        {"id", id},
        {"label", label},
        {"x", round2(x)},
        {"z", round2(z)},
        {"yawDeg", round1(normalize_angle_deg(yaw_deg))},
        {"focalMm", round1(clamped_focal)},
        {"heightM", round2(std::clamp(height_m, 0.25, 6.0))},
        {"fovDeg", compute_fov_deg_from_focal(clamped_focal)}
    };
}

nlohmann::json make_blocking_doc(
    const std::string& env,
    const std::string& notes,
    nlohmann::json actors,
    nlohmann::json camera,
    const std::string& expected_axis_side = {},
    double stage_w = 8.0,
    double stage_d = 8.0) {
    nlohmann::json doc = {
        {"stageWidthM", stage_w},
        {"stageDepthM", stage_d},
        {"gridStepM", 1.0},
        {"environment", env},
        {"notes", notes},
        {"actors", std::move(actors)},
        {"camera", std::move(camera)}
    };
    if (!expected_axis_side.empty()) {
        doc["expectedAxisSide"] = expected_axis_side;
    }
    return doc;
}

double json_num_or(const nlohmann::json& j, const char* key, double def) {
    if (!j.is_object() || !j.contains(key)) return def;
    const auto& v = j.at(key);
    if (v.is_number()) return v.get<double>();
    return def;
}

std::string json_str_or(const nlohmann::json& j, const char* key, const std::string& def) {
    if (!j.is_object() || !j.contains(key)) return def;
    const auto& v = j.at(key);
    if (v.is_string()) return v.get<std::string>();
    return def;
}

// ---------------------------------------------------------------------------
// Coverage plan internal spec
// ---------------------------------------------------------------------------

struct CoverageShotSpec {
    std::string title_en;
    std::string title_zh;
    std::string cut_kind;      // "" | "action" | "reaction"
    std::string lead_out;
    std::string next_frame;
    std::string match_anchor;
    double duration_sec = 2.4;
    nlohmann::json blocking;
};

struct CoveragePlanSpec {
    std::string id;
    std::string name_en;
    std::string name_zh;
    std::string category;
    std::string default_aspect;
    std::string description_en;
    std::string description_zh;
    std::vector<CoverageShotSpec> shots;
};

std::vector<CoveragePlanSpec> build_all_coverage_plans() {
    std::vector<CoveragePlanSpec> plans;
    plans.reserve(12);

    // 1. dialogue_ots_pair (4 shots)
    plans.push_back({
        "dialogue_ots_pair",
        "Dialogue OTS Pair",
        "双人过肩对打",
        "dialogue",
        "16:9",
        "Balanced two-shot master, reverse over-the-shoulder pair, and tight reaction closer preserving the 180-degree axis.",
        "主镜建立双人关系后切入左右过肩反打与情绪反应近景，严格守住 180° 轴线。",
        {
            {"Two-Shot Master", "双人建立全景", "action",
             "Lead lifts chin toward partner across the open floor",
             "Over-the-shoulder frame locks onto partner listening attentively",
             "warm side key light along the axis line", 2.5,
             make_blocking_doc("Bright sunlit interior room", "Master two-shot establishing 180 axis",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "LeadA", "protagonist", -1.1, 0.2, 78, -1.1, 0.2, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "PartnerB", "counterpart", 1.1, -0.2, -102, 1.1, -0.2, "actor_a", "#f59e0b")
                 }),
                 make_blocking_cam("cam_1", "Master 35mm", 0.0, 3.4, 0.0, 35.0, 1.55))},
            {"OTS on Partner B", "过肩拍角色 B", "reaction",
             "Partner B pauses with steady eye contact toward left edge",
             "Reverse OTS centers Lead A answering calmly",
             "shared shoulder silhouette and daylight rim", 2.4,
             make_blocking_doc("Bright sunlit interior room", "OTS over LeadA shoulder onto PartnerB",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "LeadA", "protagonist", -1.1, 0.2, 78, -1.1, 0.2, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "PartnerB", "counterpart", 1.1, -0.2, -102, 1.1, -0.2, "actor_a", "#f59e0b")
                 }),
                 make_blocking_cam("cam_2", "OTS-B 50mm", -1.7, 1.25, 58.0, 50.0, 1.56))},
            {"OTS on Lead A", "过肩反打角色 A", "reaction",
             "Lead A leans slightly forward as sentence lands",
             "Tight close-up isolates Partner B subtle realization",
             "consistent 5600K soft window key", 2.4,
             make_blocking_doc("Bright sunlit interior room", "Reverse OTS onto LeadA preserving axis",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "LeadA", "protagonist", -1.1, 0.2, 78, -1.1, 0.2, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "PartnerB", "counterpart", 1.1, -0.2, -102, 1.1, -0.2, "actor_a", "#f59e0b")
                 }),
                 make_blocking_cam("cam_3", "OTS-A 50mm", 1.75, 0.95, -62.0, 50.0, 1.56))},
            {"Reaction Close-Up", "情绪反应特写", "",
             "", "", "", 2.1,
             make_blocking_doc("Bright sunlit interior room", "Tight reaction close-up on PartnerB",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "LeadA", "protagonist", -1.1, 0.2, 78, -1.1, 0.2, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "PartnerB", "counterpart", 1.1, -0.2, -102, 1.1, -0.2, "actor_a", "#f59e0b")
                 }),
                 make_blocking_cam("cam_4", "CU-B 85mm", -0.1, 1.65, 33.0, 85.0, 1.54))}
        }
    });

    // 2. three_way_standoff (4 shots)
    plans.push_back({
        "three_way_standoff",
        "Three-Way Standoff",
        "三方张力对峙",
        "suspense",
        "16:9",
        "Triangular geometry establishing three rival sightlines followed by isolated tension close-ups.",
        "三角形站位建立三方视线张力，随后逐一剥离单人压迫感近景。",
        {
            {"Triangle Master", "三角全貌定场", "action",
             "All three figures hold tense stillness around center gap",
             "Left anchor glances sharply across to right rival",
             "diagonal sunlight bars slicing across floor", 2.6,
             make_blocking_doc("Spacious concrete atrium in crisp daylight", "Three-way triangular standoff",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "ApexA", "strategist", 0.0, -1.7, 180, 0.0, -1.7, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "LeftB", "enforcer", -1.8, 0.9, 52, -1.8, 0.9, "actor_c", "#f43f5e"),
                     make_blocking_actor("actor_c", "RightC", "mediator", 1.8, 0.9, -52, 1.8, 0.9, "actor_a", "#fbbf24")
                 }),
                 make_blocking_cam("cam_1", "Triangle 28mm", 0.0, 3.8, 0.0, 28.0, 1.65))},
            {"Apex Pressure MCU", "顶点角色中近景", "reaction",
             "ApexA narrows gaze and shifts weight slightly forward",
             "Low close angle catches LeftB poised stance",
             "crisp rim light outlining shoulders", 2.2,
             make_blocking_doc("Spacious concrete atrium in crisp daylight", "Apex confrontation MCU",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "ApexA", "strategist", 0.0, -1.7, 180, 0.0, -1.4, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "LeftB", "enforcer", -1.8, 0.9, 52, -1.8, 0.9, "actor_a", "#f43f5e"),
                     make_blocking_actor("actor_c", "RightC", "mediator", 1.8, 0.9, -52, 1.8, 0.9, "actor_a", "#fbbf24")
                 }),
                 make_blocking_cam("cam_2", "Apex 50mm", -0.35, 1.15, 7.0, 50.0, 1.52))},
            {"Left Rival Push", "左翼对峙推进", "reaction",
             "LeftB steps inward tightening the triangle spacing",
             "RightC raises hand slightly to arrest momentum",
             "hard concrete texture across midground", 2.2,
             make_blocking_doc("Spacious concrete atrium in crisp daylight", "Left rival tension beat",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "ApexA", "strategist", 0.0, -1.4, 180, 0.0, -1.4, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "LeftB", "enforcer", -1.8, 0.9, 52, -1.35, 0.55, "actor_c", "#f43f5e"),
                     make_blocking_actor("actor_c", "RightC", "mediator", 1.8, 0.9, -52, 1.8, 0.9, "actor_b", "#fbbf24")
                 }),
                 make_blocking_cam("cam_3", "Left 65mm", 0.95, 2.25, -63.0, 65.0, 1.48))},
            {"Right Mediator Lock", "右翼制衡收束", "",
             "", "", "", 2.3,
             make_blocking_doc("Spacious concrete atrium in crisp daylight", "Mediator close reaction",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "ApexA", "strategist", 0.0, -1.4, 180, 0.0, -1.4, "actor_c", "#38bdf8"),
                     make_blocking_actor("actor_b", "LeftB", "enforcer", -1.35, 0.55, 52, -1.35, 0.55, "actor_c", "#f43f5e"),
                     make_blocking_actor("actor_c", "RightC", "mediator", 1.8, 0.9, -52, 1.5, 0.7, "actor_a", "#fbbf24")
                 }),
                 make_blocking_cam("cam_4", "Right 85mm", -0.65, 2.25, 61.0, 85.0, 1.54))}
        }
    });

    // 3. corridor_walk_and_talk (3 shots)
    plans.push_back({
        "corridor_walk_and_talk",
        "Corridor Walk and Talk",
        "长廊边走边谈",
        "dialogue",
        "16:9",
        "Leading dolly walk-and-talk, flanking profile pass, and destination pause two-shot.",
        "前置倒退跟拍边走边谈，衔接侧面行进双人与驻足转折镜头。",
        {
            {"Leading Dolly Walk", "前置跟拍行进", "action",
             "Pair strides in cadence approaching mid-hallway pillar",
             "Side tracking profile mirrors their brisk pace",
             "repeating bright corridor archways", 2.8,
             make_blocking_doc("Bright glass architectural corridor", "Leading walk and talk master",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "SpeakerA", "lead", -0.55, -2.0, 180, -0.55, 0.6, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "SpeakerB", "ally", 0.55, -2.15, 180, 0.55, 0.45, "actor_a", "#34d399")
                 }),
                 make_blocking_cam("cam_1", "Lead 35mm", 0.0, 3.0, 0.0, 35.0, 1.52))},
            {"Profile Flank Track", "侧面横移跟拍", "action",
             "SpeakerA gestures forward while SpeakerB checks watch",
             "Rear-quarter pull-ahead settles as both stop near light shaft",
             "matching daylight reflections along floor tiles", 2.5,
             make_blocking_doc("Bright glass architectural corridor", "Side profile tracking beat",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "SpeakerA", "lead", -0.55, -0.4, 175, -0.55, 1.8, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "SpeakerB", "ally", 0.55, -0.55, 185, 0.55, 1.65, "actor_a", "#34d399")
                 }),
                 make_blocking_cam("cam_2", "Flank 50mm", 3.3, 0.3, -90.0, 50.0, 1.55))},
            {"Stop & Pivot Two-Shot", "驻足转身定场", "",
             "", "", "", 2.4,
             make_blocking_doc("Bright glass architectural corridor", "Destination pause turning to face each other",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "SpeakerA", "lead", -0.75, 1.2, 85, -0.75, 1.2, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "SpeakerB", "ally", 0.75, 1.0, -95, 0.75, 1.0, "actor_a", "#34d399")
                 }),
                 make_blocking_cam("cam_3", "Pivot 50mm", 0.0, 3.6, 0.0, 50.0, 1.56))}
        }
    });

    // 4. reveal_push_in (3 shots)
    plans.push_back({
        "reveal_push_in",
        "Reveal Push-In",
        "缓推揭示特写",
        "drama",
        "16:9",
        "Environmental wide setup, controlled dolly push-in, and crisp focal reveal close-up.",
        "环境大景交代后缓步推轨压缩景深，落于核心信息特写揭示。",
        {
            {"Context Wide Reveal", "环境铺垫大景", "action",
             "Subject pauses beside foreground frame line looking inward",
             "Medium push-in narrows toward subject determined eyes",
             "central sunlit focal landmark in frame", 2.6,
             make_blocking_doc("Sunlit gallery atrium with clean sightlines", "Wide context reveal",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "SubjectA", "lead", 0.0, -0.8, 175, 0.0, -0.4, "", "#38bdf8")
                 }),
                 make_blocking_cam("cam_1", "Wide 24mm", 0.0, 3.9, 0.0, 24.0, 1.62))},
            {"Measured Push-In", "中景匀速推进", "action",
             "Subject inhales softly as camera crosses midground threshold",
             "Tight close-up fills frame with micro-expression",
             "soft catchlight gleaming in eye line", 2.4,
             make_blocking_doc("Sunlit gallery atrium with clean sightlines", "Controlled dolly push-in",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "SubjectA", "lead", 0.0, -0.4, 180, 0.0, -0.2, "", "#38bdf8")
                 }),
                 make_blocking_cam("cam_2", "Push 50mm", 0.0, 2.35, 0.0, 50.0, 1.56))},
            {"Hero Focal Close-Up", "揭示高潮特写", "",
             "", "", "", 2.2,
             make_blocking_doc("Sunlit gallery atrium with clean sightlines", "Tight reveal close-up",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "SubjectA", "lead", 0.0, -0.2, 180, 0.0, -0.2, "", "#38bdf8")
                 }),
                 make_blocking_cam("cam_3", "CU 85mm", 0.0, 1.45, 0.0, 85.0, 1.54))}
        }
    });

    // 5. table_negotiation (4 shots)
    plans.push_back({
        "table_negotiation",
        "Table Negotiation",
        "圆桌博弈对话",
        "drama",
        "16:9",
        "Seated conference coverage with elevated master, opposing singles, and tactical handoff angle.",
        "桌面博弈俯视建立位次，配合对坐双单人与筹码递送中景。",
        {
            {"Elevated Table Master", "俯角圆桌定场", "action",
             "Negotiator A slides sealed folder toward center edge",
             "Single MCU tracks Negotiator B studying the offer",
             "crisp tabletop reflection and folder spine", 2.6,
             make_blocking_doc("Bright modern glass conference room with oak table", "Elevated seated master",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "NegA", "chair", -1.2, 0.0, 90, -1.2, 0.0, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "NegB", "counter", 1.2, 0.0, -90, 1.2, 0.0, "actor_a", "#f59e0b")
                 }),
                 make_blocking_cam("cam_1", "High 32mm", 0.0, 3.3, 0.0, 32.0, 2.05))},
            {"Single on Neg A", "席位 A 单人中近景", "reaction",
             "NegA rests fingertips flat on the oak surface",
             "Opposing single frames NegB delivering calm reply",
             "cool glass wall backlight behind both seats", 2.3,
             make_blocking_doc("Bright modern glass conference room with oak table", "Clean single on NegA",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "NegA", "chair", -1.2, 0.0, 90, -1.2, 0.0, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "NegB", "counter", 1.2, 0.0, -90, 1.2, 0.0, "actor_a", "#f59e0b")
                 }),
                 make_blocking_cam("cam_2", "SingleA 50mm", 0.9, 1.65, -52.0, 50.0, 1.38))},
            {"Single on Neg B", "席位 B 反打近景", "reaction",
             "NegB tilts chin up with composed smile",
             "Table-axis tight two-shot catches agreement handshake",
             "matched seated eye level across table edge", 2.3,
             make_blocking_doc("Bright modern glass conference room with oak table", "Reverse single on NegB",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "NegA", "chair", -1.2, 0.0, 90, -1.2, 0.0, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "NegB", "counter", 1.2, 0.0, -90, 1.2, 0.0, "actor_a", "#f59e0b")
                 }),
                 make_blocking_cam("cam_3", "SingleB 50mm", -0.9, 1.65, 52.0, 50.0, 1.38))},
            {"Table-Edge Climax", "桌面博弈定格", "",
             "", "", "", 2.1,
             make_blocking_doc("Bright modern glass conference room with oak table", "Low table-skimming showdown frame",
                 nlohmann::json::array({
                     make_blocking_actor("actor_a", "NegA", "chair", -1.2, 0.0, 90, -1.0, 0.0, "actor_b", "#38bdf8"),
                     make_blocking_actor("actor_b", "NegB", "counter", 1.2, 0.0, -90, 1.0, 0.0, "actor_a", "#f59e0b")
                 }),
                 make_blocking_cam("cam_4", "Edge 40mm", 0.0, 2.3, 0.0, 40.0, 1.05))}
        }
    });

    // 6. chase_intercept (4 shots)
    plans.push_back({
        "chase_intercept",
        "Chase Intercept",
        "拦截追逐切换",
        "action",
        "16:9",
        "High-energy cross-screen chase converging into a dramatic diagonal intercept block.",
        "高速横穿追逐轴线衔接斜向拦截碰撞，强化空间方位清晰度。",
        {
            {"Runner Lead Wide", "奔跑全速建立", "action",
             "Runner sprints left-to-right past center column",
             "Pursuer enters same screen direction gaining ground",
             "crisp directional motion blur across daylight wall", 2.1,
             make_blocking_doc("Wide sunlit urban plaza with concrete pillars", "Runner crossing left to right",
                 nlohmann::json::array({
                     make_blocking_actor("actor_r", "Runner", "target", -2.8, 0.2, 88, 1.4, 0.2, "", "#f43f5e"),
                     make_blocking_actor("actor_c", "Chaser", "pursuer", -3.8, -0.3, 88, -0.2, -0.3, "actor_r", "#38bdf8")
                 }),
                 make_blocking_cam("cam_1", "Wide 24mm", 0.0, 3.6, 0.0, 24.0, 1.25))},
            {"Pursuer Drive Angle", "追击者迫近角", "action",
             "Chaser drives shoulder forward closing diagonal gap",
             "Interceptor steps swiftly across foreground right edge",
             "aligned screen-right momentum vector", 2.0,
             make_blocking_doc("Wide sunlit urban plaza with concrete pillars", "Low dynamic tracking behind chase",
                 nlohmann::json::array({
                     make_blocking_actor("actor_r", "Runner", "target", -0.4, 0.2, 90, 1.9, 0.2, "", "#f43f5e"),
                     make_blocking_actor("actor_c", "Chaser", "pursuer", -2.1, -0.1, 86, 0.4, -0.1, "actor_r", "#38bdf8")
                 }),
                 make_blocking_cam("cam_2", "Low 35mm", -0.8, 2.8, 22.0, 35.0, 0.85))},
            {"Intercept Cut-In", "斜向拦截骤停", "action",
             "Runner plants front heel sharply pivoting right",
             "Wide standoff catches all three locking into place",
             "bright pavement dust rising at braking point", 2.0,
             make_blocking_doc("Wide sunlit urban plaza with concrete pillars", "Counter-angle intercept reveal",
                 nlohmann::json::array({
                     make_blocking_actor("actor_r", "Runner", "target", 0.3, 0.2, 90, 0.6, 0.2, "actor_i", "#f43f5e"),
                     make_blocking_actor("actor_i", "Interceptor", "blocker", 2.2, 0.3, -90, 1.4, 0.2, "actor_r", "#fbbf24")
                 }),
                 make_blocking_cam("cam_3", "Trap 50mm", 0.9, 2.7, 5.0, 50.0, 1.35))},
            {"Containment Lock", "合围对峙定格", "",
             "", "", "", 2.3,
             make_blocking_doc("Wide sunlit urban plaza with concrete pillars", "Containment trio frame",
                 nlohmann::json::array({
                     make_blocking_actor("actor_c", "Chaser", "pursuer", -1.4, -0.2, 85, -1.2, -0.1, "actor_r", "#38bdf8"),
                     make_blocking_actor("actor_r", "Runner", "target", 0.2, 0.2, -90, 0.2, 0.2, "actor_i", "#f43f5e"),
                     make_blocking_actor("actor_i", "Interceptor", "blocker", 1.8, 0.0, -95, 1.6, 0.0, "actor_r", "#fbbf24")
                 }),
                 make_blocking_cam("cam_4", "Lock 35mm", 0.2, 3.6, 0.0, 35.0, 1.50))}
        }
    });

    // 7. solo_monologue_arc (3 shots)
    plans.push_back({
        "solo_monologue_arc",
        "Solo Monologue Arc",
        "独白弧线推进",
        "drama",
        "9:16",
        "Curved orbital progression from contemplative profile to direct intimate confession.",
        "从沉思侧脸沿弧线推进至正面真诚独白，适合竖屏情绪爆发段。",
        {
            {"Profile Contemplation", "侧影沉思起势", "action",
             "Soloist turns head slowly toward soft side light",
             "Three-quarter MCU catches rising vocal resolve",
             "warm natural hair rim separating backdrop", 2.7,
             make_blocking_doc("Minimalist sunlit wooden studio room", "Orbital start at profile",
                 nlohmann::json::array({
                     make_blocking_actor("actor_s", "Soloist", "lead", 0.0, 0.0, -110, 0.0, 0.0, "", "#38bdf8")
                 }),
                 make_blocking_cam("cam_1", "Profile 50mm", 2.35, 1.4, -59.0, 50.0, 1.52))},
            {"Three-Quarter Arc", "四分之三弧线", "reaction",
             "Soloist blinks calmly drawing breath before final line",
             "Direct close-up locks clean eye contact with lens",
             "balanced softbox key across cheek plane", 2.6,
             make_blocking_doc("Minimalist sunlit wooden studio room", "Mid-arc three-quarter framing",
                 nlohmann::json::array({
                     make_blocking_actor("actor_s", "Soloist", "lead", 0.0, 0.0, -152, 0.0, 0.0, "", "#38bdf8")
                 }),
                 make_blocking_cam("cam_2", "Arc 65mm", 1.15, 1.95, -30.0, 65.0, 1.54))},
            {"Direct Eye-Line Close-Up", "直视镜头独白", "",
             "", "", "", 2.6,
             make_blocking_doc("Minimalist sunlit wooden studio room", "Final direct confession CU",
                 nlohmann::json::array({
                     make_blocking_actor("actor_s", "Soloist", "lead", 0.0, 0.0, 180, 0.0, 0.0, "", "#38bdf8")
                 }),
                 make_blocking_cam("cam_3", "Direct 85mm", 0.0, 1.55, 0.0, 85.0, 1.55))}
        }
    });

    // 8. doorway_entrance_hook (3 shots)
    plans.push_back({
        "doorway_entrance_hook",
        "Doorway Entrance Hook",
        "推门登场钩子",
        "hook",
        "9:16",
        "High-retention 3-beat vertical entrance: threshold reveal, decisive stride, room reaction.",
        "短剧前 3 秒黄金推门登场：门框剪影揭示、大步迈入、全场反应定格。",
        {
            {"Threshold Silhouette", "门框推开钩子", "action",
             "Newcomer swings tall door wide releasing daylight shaft",
             "Low stride angle tracks shoes entering bright floor",
             "golden doorway backlight across floor edge", 2.0,
             make_blocking_doc("Grand sunlit hallway with tall double doorway", "Dramatic doorway opening hook",
                 nlohmann::json::array({
                     make_blocking_actor("actor_e", "Newcomer", "hero", 0.0, -2.6, 180, 0.0, -1.2, "actor_h", "#fbbf24"),
                     make_blocking_actor("actor_h", "Host", "witness", 0.85, 1.4, -15, 0.85, 1.4, "actor_e", "#38bdf8")
                 }),
                 make_blocking_cam("cam_1", "Door 35mm", 0.0, 3.2, 0.0, 35.0, 1.48))},
            {"Low Hero Stride", "低机位气场迈入", "reaction",
             "Newcomer sweeps coat forward entering midground center",
             "Quick cut frames Host turning with startled stillness",
             "crisp rhythmic footsteps along stone tiles", 2.0,
             make_blocking_doc("Grand sunlit hallway with tall double doorway", "Low heroic entrance angle",
                 nlohmann::json::array({
                     make_blocking_actor("actor_e", "Newcomer", "hero", 0.0, -1.0, 180, 0.0, 0.5, "actor_h", "#fbbf24")
                 }),
                 make_blocking_cam("cam_2", "Hero 28mm", -0.45, 2.2, 12.0, 28.0, 0.92))},
            {"Room Reaction Beat", "在场反应定格", "",
             "", "", "", 2.1,
             make_blocking_doc("Grand sunlit hallway with tall double doorway", "Witness reaction shot",
                 nlohmann::json::array({
                     make_blocking_actor("actor_h", "Host", "witness", 0.4, 0.6, -155, 0.4, 0.6, "actor_e", "#38bdf8")
                 }),
                 make_blocking_cam("cam_3", "React 85mm", -0.2, 2.2, 21.0, 85.0, 1.54))}
        }
    });

    // 9. product_hero_tvc (4 shots)
    plans.push_back({
        "product_hero_tvc",
        "Product Hero TVC",
        "产品主视觉广告",
        "commercial",
        "16:9",
        "Commercial studio progression: macro silhouette, presenter hero frame, tabletop showcase, final packshot.",
        "商业棚拍四段式：质感微距起幅、主讲手势互动、台面全景演示、品牌定版主视觉。",
        {
            {"Hero Pedestal Reveal", "主视觉光影揭示", "action",
             "Sweeping daylight highlight traces sleek product contour",
             "Macro detail orbit glides cleanly across brushed edge",
             "controlled white studio bounce strip", 2.1,
             make_blocking_doc("Clean daylight commercial cyclorama studio", "Hero product reveal on pedestal",
                 nlohmann::json::array({
                     make_blocking_actor("obj_hero", "HeroProduct", "product", 0.0, 0.0, 180, 0.0, 0.0, "", "#0ea5e9")
                 }),
                 make_blocking_cam("cam_1", "Hero 50mm", 0.0, 2.35, 0.0, 50.0, 1.12))},
            {"Macro Surface Detail", "工艺材质微距", "action",
             "Camera skims close along metallic bevel catching gleam",
             "Presenter lifts product smoothly beside chest line",
             "consistent 5500K crisp studio specular", 2.0,
             make_blocking_doc("Clean daylight commercial cyclorama studio", "Macro texture glide",
                 nlohmann::json::array({
                     make_blocking_actor("obj_hero", "HeroProduct", "product", 0.0, 0.0, 145, 0.0, 0.0, "", "#0ea5e9")
                 }),
                 make_blocking_cam("cam_2", "Macro 85mm", 0.75, 1.05, -35.0, 85.0, 1.05))},
            {"Presenter Demo MCU", "主讲体验中近景", "action",
             "Presenter smiles naturally turning product toward camera",
             "Centered end packshot settles cleanly with breathing room",
             "matching daylight fill and neutral backdrop", 2.5,
             make_blocking_doc("Clean daylight commercial cyclorama studio", "Presenter interaction frame",
                 nlohmann::json::array({
                     make_blocking_actor("actor_p", "Presenter", "host", -0.3, -0.3, 175, -0.3, -0.3, "", "#34d399"),
                     make_blocking_actor("obj_hero", "HeroProduct", "product", 0.35, 0.25, 180, 0.35, 0.25, "", "#0ea5e9")
                 }),
                 make_blocking_cam("cam_3", "Demo 50mm", 0.0, 2.55, 0.0, 50.0, 1.42))},
            {"Brand Packshot Lock", "定版主视觉落版", "",
             "", "", "", 2.2,
             make_blocking_doc("Clean daylight commercial cyclorama studio", "Balanced symmetric packshot",
                 nlohmann::json::array({
                     make_blocking_actor("obj_hero", "HeroProduct", "product", 0.0, 0.0, 180, 0.0, 0.0, "", "#0ea5e9")
                 }),
                 make_blocking_cam("cam_4", "Lock 70mm", 0.0, 2.9, 0.0, 70.0, 1.15))}
        }
    });

    // 10. stage_performance_cut (4 shots)
    plans.push_back({
        "stage_performance_cut",
        "Stage Performance Cut",
        "舞台演出多机位",
        "stage",
        "16:9",
        "Concert multi-cam sequence combining wide formation, hero vocal close-up, side orbit, and low crowd angle.",
        "舞台多机位节奏剪辑：队形全景、主唱追光近景、侧翼环绕与低角度仰拍爆发。",
        {
            {"Formation Wide", "舞台队形全景", "action",
             "Center vocalist raises mic arm while dancers fan outward",
             "Followspot MCU punches tight onto vocal chorus beat",
             "overhead 5000K followspot column", 2.4,
             make_blocking_doc("Modern concert runway stage with clean overhead spotlights", "Full stage formation",
                 nlohmann::json::array({
                     make_blocking_actor("act_c", "VocalCenter", "center", 0.0, 0.8, 180, 0.0, 1.0, "", "#e879f9"),
                     make_blocking_actor("act_l", "DancerL", "dancer", -1.6, -1.0, 175, -1.9, -0.8, "", "#818cf8"),
                     make_blocking_actor("act_r", "DancerR", "dancer", 1.6, -1.0, -175, 1.9, -0.8, "", "#818cf8")
                 }),
                 make_blocking_cam("cam_1", "Stage 24mm", 0.0, 3.9, 0.0, 24.0, 1.65))},
            {"Center Vocal MCU", "主唱追光近景", "action",
             "Vocalist hits high note turning briskly toward right wing",
             "Side sweep captures synchronized arm extension",
             "soft lavender rim separating hair edges", 2.2,
             make_blocking_doc("Modern concert runway stage with clean overhead spotlights", "Center vocalist spotlight MCU",
                 nlohmann::json::array({
                     make_blocking_actor("act_c", "VocalCenter", "center", 0.0, 0.8, 170, 0.0, 0.8, "", "#e879f9")
                 }),
                 make_blocking_cam("cam_2", "Vocal 85mm", 0.2, 2.95, -5.0, 85.0, 1.54))},
            {"Flank Sweep Track", "侧翼环绕机位", "action",
             "Ensemble drops into tight synchronized stance together",
             "Low wide angle surges upward for climax pose",
             "rhythmic stage beams cutting across haze", 2.1,
             make_blocking_doc("Modern concert runway stage with clean overhead spotlights", "Side dynamic sweep",
                 nlohmann::json::array({
                     make_blocking_actor("act_c", "VocalCenter", "center", 0.0, 0.8, 180, 0.0, 0.8, "", "#e879f9"),
                     make_blocking_actor("act_l", "DancerL", "dancer", -1.8, -0.8, 170, -1.4, -0.6, "", "#818cf8"),
                     make_blocking_actor("act_r", "DancerR", "dancer", 1.8, -0.8, -170, 1.4, -0.6, "", "#818cf8")
                 }),
                 make_blocking_cam("cam_3", "Sweep 35mm", -3.1, 1.9, 72.0, 35.0, 1.40))},
            {"Low Climax Hero", "低机位高潮仰拍", "",
             "", "", "", 2.3,
             make_blocking_doc("Modern concert runway stage with clean overhead spotlights", "Low-angle finale frame",
                 nlohmann::json::array({
                     make_blocking_actor("act_c", "VocalCenter", "center", 0.0, 0.6, 180, 0.0, 0.6, "", "#e879f9"),
                     make_blocking_actor("act_l", "DancerL", "dancer", -1.4, -0.6, 180, -1.4, -0.6, "", "#818cf8"),
                     make_blocking_actor("act_r", "DancerR", "dancer", 1.4, -0.6, 180, 1.4, -0.6, "", "#818cf8")
                 }),
                 make_blocking_cam("cam_4", "Low 24mm", 0.0, 3.2, 0.0, 24.0, 0.72))}
        }
    });

    // 11. martial_clash_exchange (4 shots)
    plans.push_back({
        "martial_clash_exchange",
        "Martial Clash Exchange",
        "近身交锋回合",
        "action",
        "16:9",
        "Readable martial arts exchange: wide guard stance, advance strike, counter deflection, recoil landing.",
        "空间清晰的武打交锋四拍：起手架势、突进出招、格挡反制、卸力拉距。",
        {
            {"Guard Stance Master", "起手架势定场", "action",
             "Fighter A shifts weight forward coiling back shoulder",
             "Medium tracking follows rapid advancing footwork",
             "clean courtyard stone grid establishing spacing", 2.1,
             make_blocking_doc("Bright sunlit stone martial courtyard", "Wide readable combat axis",
                 nlohmann::json::array({
                     make_blocking_actor("act_a", "FighterA", "lead", -1.6, 0.0, 90, -0.8, 0.0, "act_b", "#38bdf8"),
                     make_blocking_actor("act_b", "FighterB", "rival", 1.6, 0.0, -90, 1.0, 0.0, "act_a", "#f43f5e")
                 }),
                 make_blocking_cam("cam_1", "Master 35mm", 0.0, 3.5, 0.0, 35.0, 1.38))},
            {"Advance Strike", "突进进攻切镜", "action",
             "Fighter A extends crisp forward palm crossing center",
             "Reverse tight angle catches Fighter B deflecting wrist",
             "continuous left-to-right attack vector", 1.8,
             make_blocking_doc("Bright sunlit stone martial courtyard", "Dynamic strike mid-shot",
                 nlohmann::json::array({
                     make_blocking_actor("act_a", "FighterA", "lead", -0.8, 0.0, 90, -0.1, 0.0, "act_b", "#38bdf8"),
                     make_blocking_actor("act_b", "FighterB", "rival", 0.9, 0.0, -90, 0.6, 0.0, "act_a", "#f43f5e")
                 }),
                 make_blocking_cam("cam_2", "Strike 50mm", -0.4, 2.35, 10.0, 50.0, 1.25))},
            {"Deflect & Counter", "格挡反制特写", "action",
             "Fighter B pivots forearm cleanly redirecting momentum",
             "Wide recoil shot separates fighters into mirrored stance",
             "flying fabric hem and crisp contact impulse", 1.8,
             make_blocking_doc("Bright sunlit stone martial courtyard", "Tight deflection reverse",
                 nlohmann::json::array({
                     make_blocking_actor("act_a", "FighterA", "lead", -0.2, 0.0, 90, -1.2, 0.1, "act_b", "#38bdf8"),
                     make_blocking_actor("act_b", "FighterB", "rival", 0.6, 0.0, -90, 1.1, -0.1, "act_a", "#f43f5e")
                 }),
                 make_blocking_cam("cam_3", "Counter 65mm", 0.5, 2.15, -13.0, 65.0, 1.32))},
            {"Recoil Separation", "卸力拉距定格", "",
             "", "", "", 2.2,
             make_blocking_doc("Bright sunlit stone martial courtyard", "Balanced recovery wide",
                 nlohmann::json::array({
                     make_blocking_actor("act_a", "FighterA", "lead", -1.5, 0.1, 90, -1.5, 0.1, "act_b", "#38bdf8"),
                     make_blocking_actor("act_b", "FighterB", "rival", 1.5, -0.1, -90, 1.5, -0.1, "act_a", "#f43f5e")
                 }),
                 make_blocking_cam("cam_4", "Reset 35mm", 0.0, 3.6, 0.0, 35.0, 1.42))}
        }
    });

    // 12. cliffhanger_exit (3 shots)
    plans.push_back({
        "cliffhanger_exit",
        "Cliffhanger Exit",
        "悬念转身离场",
        "hook",
        "9:16",
        "Episode-ending hook: parting line close-up, slow departure toward light, lingering unresolved gaze.",
        "集尾强悬念收束：关键台词近景、背影迈向光门、留下凝重余韵反应。",
        {
            {"Parting Glance CU", "临别回眸近景", "action",
             "Departing lead turns shoulder delivering quiet final glance",
             "Deep corridor wide tracks steady exit silhouette",
             "consistent window rim along coat collar", 2.2,
             make_blocking_doc("Bright glass lobby hallway opening toward sunlit terrace", "Final glance before exit",
                 nlohmann::json::array({
                     make_blocking_actor("act_l", "Lead", "hero", -0.2, 0.3, -150, -0.2, 0.3, "act_w", "#38bdf8"),
                     make_blocking_actor("act_w", "Watcher", "witness", 0.7, 1.6, -25, 0.7, 1.6, "act_l", "#fbbf24")
                 }),
                 make_blocking_cam("cam_1", "Glance 85mm", -0.5, 2.2, 9.0, 85.0, 1.55))},
            {"Departure Corridor Wide", "背影离场纵深", "reaction",
             "Lead walks steadily deeper toward glowing doorway",
             "Unresolved close-up holds on Watcher stunned breath",
             "symmetrical leading lines converging at exit", 2.5,
             make_blocking_doc("Bright glass lobby hallway opening toward sunlit terrace", "Deep exit departure frame",
                 nlohmann::json::array({
                     make_blocking_actor("act_l", "Lead", "hero", 0.0, 0.2, 0, 0.0, -2.5, "", "#38bdf8"),
                     make_blocking_actor("act_w", "Watcher", "witness", -0.9, 1.7, 18, -0.9, 1.7, "act_l", "#fbbf24")
                 }),
                 make_blocking_cam("cam_2", "Exit 28mm", 0.0, 3.6, 0.0, 28.0, 1.52))},
            {"Lingering Reaction Hook", "悬念余韵定格", "",
             "", "", "", 2.3,
             make_blocking_doc("Bright glass lobby hallway opening toward sunlit terrace", "Episode cliffhanger closing beat",
                 nlohmann::json::array({
                     make_blocking_actor("act_w", "Watcher", "witness", 0.0, 0.0, 180, 0.0, 0.0, "", "#fbbf24")
                 }),
                 make_blocking_cam("cam_3", "Hook 85mm", 0.0, 1.6, 0.0, 85.0, 1.54))}
        }
    });

    return plans;
}

// ---------------------------------------------------------------------------
// HTML & CSS parsing helpers for Website Sizzle
// ---------------------------------------------------------------------------

std::string utf8_from_codepoint(uint32_t cp) {
    std::string out;
    if (cp <= 0x7F) {
        out.push_back(static_cast<char>(cp));
    } else if (cp <= 0x7FF) {
        out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else if (cp <= 0xFFFF) {
        out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else if (cp <= 0x10FFFF) {
        out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    }
    return out;
}

std::string decode_html_entities(const std::string& input) {
    std::string out;
    out.reserve(input.size());
    for (size_t i = 0; i < input.size(); ++i) {
        if (input[i] != '&') {
            out.push_back(input[i]);
            continue;
        }
        const size_t semi = input.find(';', i + 1);
        if (semi == std::string::npos || semi - i > 12) {
            out.push_back(input[i]);
            continue;
        }
        const std::string ent = input.substr(i + 1, semi - i - 1);
        const std::string ent_l = lower_ascii_bs(ent);
        bool replaced = true;
        if (ent_l == "amp") out.push_back('&');
        else if (ent_l == "lt") out.push_back('<');
        else if (ent_l == "gt") out.push_back('>');
        else if (ent_l == "quot") out.push_back('"');
        else if (ent_l == "apos" || ent_l == "#39") out.push_back('\'');
        else if (ent_l == "nbsp") out.push_back(' ');
        else if (ent_l == "mdash") out += "\xE2\x80\x94";
        else if (ent_l == "ndash") out += "\xE2\x80\x93";
        else if (ent_l == "hellip") out += "\xE2\x80\xA6";
        else if (ent_l == "copy") out += "\xC2\xA9";
        else if (ent_l == "reg") out += "\xC2\xAE";
        else if (ent_l == "trade") out += "\xE2\x84\xA2";
        else if (ent.size() >= 2 && ent[0] == '#') {
            uint32_t cp = 0;
            bool ok = true;
            if (ent[1] == 'x' || ent[1] == 'X') {
                if (ent.size() == 2) ok = false;
                for (size_t k = 2; k < ent.size() && ok; ++k) {
                    const char c = ent[k];
                    cp *= 16;
                    if (c >= '0' && c <= '9') cp += static_cast<uint32_t>(c - '0');
                    else if (c >= 'a' && c <= 'f') cp += static_cast<uint32_t>(10 + c - 'a');
                    else if (c >= 'A' && c <= 'F') cp += static_cast<uint32_t>(10 + c - 'A');
                    else ok = false;
                }
            } else {
                for (size_t k = 1; k < ent.size() && ok; ++k) {
                    const char c = ent[k];
                    if (c >= '0' && c <= '9') cp = cp * 10 + static_cast<uint32_t>(c - '0');
                    else ok = false;
                }
            }
            if (ok && cp > 0 && cp <= 0x10FFFF) {
                out += utf8_from_codepoint(cp);
            } else {
                replaced = false;
            }
        } else {
            replaced = false;
        }
        if (replaced) {
            i = semi;
        } else {
            out.push_back(input[i]);
        }
    }
    return out;
}

std::string strip_html_tags(const std::string& html) {
    std::string out;
    out.reserve(html.size());
    bool in_tag = false;
    for (char c : html) {
        if (c == '<') {
            in_tag = true;
            out.push_back(' ');
        } else if (c == '>') {
            in_tag = false;
        } else if (!in_tag) {
            out.push_back(c);
        }
    }
    return collapse_ws_bs(decode_html_entities(out));
}

std::string strip_tag_block(const std::string& html, const std::string& tag_name) {
    const std::string open_needle = "<" + lower_ascii_bs(tag_name);
    const std::string close_needle = "</" + lower_ascii_bs(tag_name);
    std::string lower = lower_ascii_bs(html);
    std::string out;
    out.reserve(html.size());
    size_t pos = 0;
    while (pos < html.size()) {
        const size_t start = lower.find(open_needle, pos);
        if (start == std::string::npos) {
            out.append(html, pos, std::string::npos);
            break;
        }
        // Check tag boundary after tag_name
        const size_t after_name = start + open_needle.size();
        if (after_name < html.size()) {
            const char nc = lower[after_name];
            if (nc != '>' && nc != ' ' && nc != '\t' && nc != '\r' && nc != '\n' && nc != '/') {
                out.append(html, pos, after_name - pos);
                pos = after_name;
                continue;
            }
        }
        out.append(html, pos, start - pos);
        const size_t open_end = lower.find('>', after_name);
        if (open_end == std::string::npos) break;
        if (open_end > start && lower[open_end - 1] == '/') {
            pos = open_end + 1;
            continue;
        }
        const size_t close_pos = lower.find(close_needle, open_end + 1);
        if (close_pos == std::string::npos) break;
        const size_t close_end = lower.find('>', close_pos);
        pos = (close_end == std::string::npos) ? html.size() : close_end + 1;
    }
    return out;
}

std::string strip_html_comments(const std::string& html) {
    std::string out;
    out.reserve(html.size());
    size_t pos = 0;
    while (pos < html.size()) {
        const size_t start = html.find("<!--", pos);
        if (start == std::string::npos) {
            out.append(html, pos, std::string::npos);
            break;
        }
        out.append(html, pos, start - pos);
        const size_t end = html.find("-->", start + 4);
        pos = (end == std::string::npos) ? html.size() : end + 3;
    }
    return out;
}

bool is_hex_digit_bs(char c) {
    return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

bool is_valid_hex_color(const std::string& s) {
    if (s.size() != 7 || s[0] != '#') return false;
    for (size_t i = 1; i < 7; ++i) {
        if (!is_hex_digit_bs(s[i])) return false;
    }
    return true;
}

bool is_chromatic_hex(const std::string& hex) {
    if (!is_valid_hex_color(hex)) return false;
    auto hex_byte = [](char hi, char lo) -> int {
        auto v = [](char c) -> int {
            if (c >= '0' && c <= '9') return c - '0';
            if (c >= 'a' && c <= 'f') return 10 + c - 'a';
            return 10 + c - 'A';
        };
        return v(hi) * 16 + v(lo);
    };
    const int r = hex_byte(hex[1], hex[2]);
    const int g = hex_byte(hex[3], hex[4]);
    const int b = hex_byte(hex[5], hex[6]);
    const int mx = std::max({r, g, b});
    const int mn = std::min({r, g, b});
    return (mx - mn) >= 24;
}

std::vector<std::string> extract_css_hex_colors(const std::string& raw_html) {
    std::vector<std::string> colors;
    std::set<std::string> seen;
    const std::string lower = lower_ascii_bs(raw_html);

    // Collect <style> blocks and inline style="..." values so body text hashes are not picked.
    std::string css_buf;
    size_t pos = 0;
    while (pos < lower.size()) {
        const size_t st = lower.find("<style", pos);
        if (st == std::string::npos) break;
        const size_t oe = lower.find('>', st);
        if (oe == std::string::npos) break;
        const size_t cl = lower.find("</style", oe + 1);
        if (cl == std::string::npos) break;
        css_buf.append(lower, oe + 1, cl - (oe + 1));
        css_buf.push_back(' ');
        pos = cl + 7;
    }
    pos = 0;
    while (pos < lower.size()) {
        const size_t st = lower.find("style=", pos);
        if (st == std::string::npos) break;
        const size_t qpos = st + 6;
        if (qpos < lower.size() && (lower[qpos] == '"' || lower[qpos] == '\'')) {
            const char q = lower[qpos];
            const size_t qe = lower.find(q, qpos + 1);
            if (qe != std::string::npos) {
                css_buf.append(lower, qpos + 1, qe - (qpos + 1));
                css_buf.push_back(' ');
                pos = qe + 1;
                continue;
            }
        }
        pos = qpos;
    }

    for (size_t i = 0; i + 7 <= css_buf.size(); ++i) {
        if (css_buf[i] != '#') continue;
        bool ok = true;
        for (size_t k = 1; k <= 6; ++k) {
            if (!is_hex_digit_bs(css_buf[i + k])) {
                ok = false;
                break;
            }
        }
        if (!ok) continue;
        if (i + 7 < css_buf.size() && is_hex_digit_bs(css_buf[i + 7])) continue;
        const std::string hex = css_buf.substr(i, 7);
        if (is_chromatic_hex(hex) && seen.insert(hex).second) {
            colors.push_back(hex);
        }
        i += 6;
    }
    return colors;
}

std::string get_html_attr(const std::string& tag, const std::string& attr_name) {
    const std::string tl = lower_ascii_bs(tag);
    const std::string needle = lower_ascii_bs(attr_name);
    size_t pos = 0;
    while (pos < tl.size()) {
        const size_t found = tl.find(needle, pos);
        if (found == std::string::npos) return {};
        if (found > 0) {
            const char prev = tl[found - 1];
            if (prev != ' ' && prev != '\t' && prev != '\r' && prev != '\n') {
                pos = found + needle.size();
                continue;
            }
        }
        size_t eq = found + needle.size();
        while (eq < tl.size() && (tl[eq] == ' ' || tl[eq] == '\t' || tl[eq] == '\r' || tl[eq] == '\n')) ++eq;
        if (eq >= tl.size() || tl[eq] != '=') {
            pos = eq;
            continue;
        }
        ++eq;
        while (eq < tl.size() && (tl[eq] == ' ' || tl[eq] == '\t' || tl[eq] == '\r' || tl[eq] == '\n')) ++eq;
        if (eq >= tl.size()) return {};
        if (tag[eq] == '"' || tag[eq] == '\'') {
            const char q = tag[eq];
            const size_t end = tag.find(q, eq + 1);
            if (end == std::string::npos) return {};
            return collapse_ws_bs(decode_html_entities(tag.substr(eq + 1, end - (eq + 1))));
        }
        size_t end = eq;
        while (end < tag.size() && tag[end] != ' ' && tag[end] != '\t' && tag[end] != '\r' &&
               tag[end] != '\n' && tag[end] != '>') {
            ++end;
        }
        return collapse_ws_bs(decode_html_entities(tag.substr(eq, end - eq)));
    }
    return {};
}

std::vector<std::string> extract_tag_texts(const std::string& clean_html, const std::string& tag_name, size_t max_count = 16) {
    std::vector<std::string> items;
    const std::string lower = lower_ascii_bs(clean_html);
    const std::string open_needle = "<" + lower_ascii_bs(tag_name);
    const std::string close_needle = "</" + lower_ascii_bs(tag_name);
    size_t pos = 0;
    while (pos < clean_html.size() && items.size() < max_count) {
        const size_t st = lower.find(open_needle, pos);
        if (st == std::string::npos) break;
        const size_t after = st + open_needle.size();
        if (after < lower.size()) {
            const char nc = lower[after];
            if (nc != '>' && nc != ' ' && nc != '\t' && nc != '\r' && nc != '\n') {
                pos = after;
                continue;
            }
        }
        const size_t oe = lower.find('>', after);
        if (oe == std::string::npos) break;
        const size_t cl = lower.find(close_needle, oe + 1);
        if (cl == std::string::npos) break;
        const std::string txt = strip_html_tags(clean_html.substr(oe + 1, cl - (oe + 1)));
        if (txt.size() >= 2) {
            items.push_back(txt);
        }
        const size_t ce = lower.find('>', cl);
        pos = (ce == std::string::npos) ? clean_html.size() : ce + 1;
    }
    return items;
}

std::string build_clean_positive_prompt(const std::string& base) {
    std::string s = collapse_ws_bs(base);
    if (s.empty()) {
        s = "Crisp bright daylight cinematography, steady smooth camera framing, clean unobstructed frame.";
    }
    return s;
}

} // namespace

// ---------------------------------------------------------------------------
// 1. 8m x 8m 2D Top-Down Blocking Geometry Compiler
// ---------------------------------------------------------------------------

nlohmann::json normalize_blocking_2d_json(const nlohmann::json& raw) {
    double stage_w = 8.0;
    double stage_d = 8.0;
    double grid_step = 1.0;
    std::string env = "Bright clean modern filming set";
    std::string notes;

    if (raw.is_object()) {
        stage_w = std::clamp(json_num_or(raw, "stageWidthM", 8.0), 4.0, 40.0);
        stage_d = std::clamp(json_num_or(raw, "stageDepthM", 8.0), 4.0, 40.0);
        grid_step = std::clamp(json_num_or(raw, "gridStepM", 1.0), 0.25, 4.0);
        env = collapse_ws_bs(json_str_or(raw, "environment", env));
        notes = trim_bs(json_str_or(raw, "notes", ""));
    }
    const double half_w = stage_w * 0.5;
    const double half_d = stage_d * 0.5;

    static const std::array<const char*, 6> kPalette = {
        "#38bdf8", "#f59e0b", "#34d399", "#f43f5e", "#a78bfa", "#fb7185"
    };

    nlohmann::json actors = nlohmann::json::array();
    if (raw.is_object() && raw.contains("actors") && raw.at("actors").is_array()) {
        size_t idx = 0;
        for (const auto& a : raw.at("actors")) {
            if (!a.is_object()) continue;
            const std::string fallback_id = "actor_" + std::to_string(idx + 1);
            const std::string id = sanitize_id_bs(json_str_or(a, "id", fallback_id), fallback_id);
            const std::string name = trim_bs(json_str_or(a, "name", "Actor " + std::to_string(idx + 1)));
            const std::string role_tag = trim_bs(json_str_or(a, "roleTag", "character"));
            const double x = std::clamp(json_num_or(a, "x", 0.0), -half_w, half_w);
            const double z = std::clamp(json_num_or(a, "z", 0.0), -half_d, half_d);
            const double yaw = normalize_angle_deg(json_num_or(a, "yawDeg", 180.0));
            const double mtx = std::clamp(json_num_or(a, "moveToX", x), -half_w, half_w);
            const double mtz = std::clamp(json_num_or(a, "moveToZ", z), -half_d, half_d);
            const std::string gaze = trim_bs(json_str_or(a, "gazeTargetId", ""));
            std::string color = trim_bs(json_str_or(a, "color", kPalette[idx % kPalette.size()]));
            if (color.empty()) color = kPalette[idx % kPalette.size()];
            actors.push_back(make_blocking_actor(id, name, role_tag, x, z, yaw, mtx, mtz, gaze, color));
            ++idx;
        }
    } else {
        actors.push_back(make_blocking_actor("actor_a", "LeadA", "protagonist", -1.1, 0.2, 78.0, -1.1, 0.2, "actor_b", "#38bdf8"));
        actors.push_back(make_blocking_actor("actor_b", "PartnerB", "counterpart", 1.1, -0.2, -102.0, 1.1, -0.2, "actor_a", "#f59e0b"));
    }

    nlohmann::json cam = make_blocking_cam("cam_main", "Main 35mm", 0.0, std::min(3.4, half_d - 0.3), 0.0, 35.0, 1.55);
    if (raw.is_object() && raw.contains("camera") && raw.at("camera").is_object()) {
        const auto& rc = raw.at("camera");
        const std::string cid = sanitize_id_bs(json_str_or(rc, "id", "cam_main"), "cam_main");
        const std::string clabel = trim_bs(json_str_or(rc, "label", "Main 35mm"));
        const double cx = std::clamp(json_num_or(rc, "x", 0.0), -half_w, half_w);
        const double cz = std::clamp(json_num_or(rc, "z", std::min(3.4, half_d - 0.3)), -half_d, half_d);
        const double cyaw = normalize_angle_deg(json_num_or(rc, "yawDeg", 0.0));
        const double focal = std::clamp(json_num_or(rc, "focalMm", 35.0), 14.0, 200.0);
        const double height = std::clamp(json_num_or(rc, "heightM", 1.55), 0.25, 6.0);
        double fov = json_num_or(rc, "fovDeg", 0.0);
        if (fov <= 0.0) fov = compute_fov_deg_from_focal(focal);
        else fov = round1(std::clamp(fov, 12.0, 108.0));
        cam = {
            {"id", cid},
            {"label", clabel},
            {"x", round2(cx)},
            {"z", round2(cz)},
            {"yawDeg", round1(cyaw)},
            {"focalMm", round1(focal)},
            {"heightM", round2(height)},
            {"fovDeg", fov}
        };
    }

    nlohmann::json out = {
        {"stageWidthM", round2(stage_w)},
        {"stageDepthM", round2(stage_d)},
        {"gridStepM", round2(grid_step)},
        {"environment", env},
        {"notes", notes},
        {"actors", std::move(actors)},
        {"camera", std::move(cam)}
    };
    if (raw.is_object()) {
        if (raw.contains("expectedAxisSide") && raw.at("expectedAxisSide").is_string()) {
            out["expectedAxisSide"] = raw.at("expectedAxisSide");
        }
        if (raw.contains("axisActorAId") && raw.at("axisActorAId").is_string()) {
            out["axisActorAId"] = raw.at("axisActorAId");
        }
        if (raw.contains("axisActorBId") && raw.at("axisActorBId").is_string()) {
            out["axisActorBId"] = raw.at("axisActorBId");
        }
        if (raw.contains("prevCamera") && raw.at("prevCamera").is_object()) {
            out["prevCamera"] = raw.at("prevCamera");
        }
    }
    return out;
}

nlohmann::json compile_2d_blocking_prompt(const nlohmann::json& blocking_raw) {
    const nlohmann::json doc = normalize_blocking_2d_json(blocking_raw);
    const auto& cam = doc.at("camera");
    const auto& actors = doc.at("actors");

    const double cam_x = cam.at("x").get<double>();
    const double cam_z = cam.at("z").get<double>();
    const double cam_yaw = cam.at("yawDeg").get<double>();
    const double cam_focal = cam.at("focalMm").get<double>();
    const double cam_height = cam.at("heightM").get<double>();
    const double cam_fov = cam.at("fovDeg").get<double>();

    // Right-handed Y-up top-down convention: yaw=0 looks toward -Z, right is +X.
    const double yaw_rad = deg_to_rad(cam_yaw);
    const double fwd_x = std::sin(yaw_rad);
    const double fwd_z = -std::cos(yaw_rad);
    const double right_x = std::cos(yaw_rad);
    const double right_z = std::sin(yaw_rad);
    const double half_tan = std::max(0.08, std::tan(deg_to_rad(cam_fov * 0.5)));

    auto project_point = [&](double px, double pz) {
        const double dx = px - cam_x;
        const double dz = pz - cam_z;
        const double depth = dx * fwd_x + dz * fwd_z;
        const double lat = dx * right_x + dz * right_z;
        const double dist = std::hypot(dx, dz);
        const bool behind = depth <= 0.15;
        const double ndc_x = behind ? (lat >= 0.0 ? 9.9 : -9.9) : (lat / (depth * half_tan));
        const bool in_frustum = !behind && depth >= 0.25 && std::abs(ndc_x) <= 1.05;
        struct Proj { double depth, lat, dist, ndc_x; bool behind, in_frustum; };
        return Proj{depth, lat, dist, ndc_x, behind, in_frustum};
    };

    std::map<std::string, nlohmann::json> actor_map;
    for (const auto& a : actors) {
        actor_map[a.at("id").get<std::string>()] = a;
    }

    nlohmann::json projected_actors = nlohmann::json::array();
    std::vector<std::string> en_clauses;
    std::vector<std::string> zh_clauses;
    int in_frustum_count = 0;
    double primary_depth = 3.2;
    bool have_primary_depth = false;

    for (const auto& a : actors) {
        const std::string id = a.at("id").get<std::string>();
        const std::string name = a.at("name").get<std::string>();
        const std::string role_tag = a.at("roleTag").get<std::string>();
        const double ax = a.at("x").get<double>();
        const double az = a.at("z").get<double>();
        const double ayaw = a.at("yawDeg").get<double>();
        const double mtx = a.at("moveToX").get<double>();
        const double mtz = a.at("moveToZ").get<double>();
        const std::string gaze_id = a.at("gazeTargetId").get<std::string>();

        const auto p = project_point(ax, az);
        if (p.in_frustum) {
            ++in_frustum_count;
            if (!have_primary_depth || p.depth < primary_depth) {
                primary_depth = p.depth;
                have_primary_depth = true;
            }
        }

        const std::string zone_en = screen_zone_en(p.ndc_x, p.behind);
        const std::string zone_zh = screen_zone_zh(p.ndc_x, p.behind);
        const double depth_eff = std::max(0.0, p.depth);
        const std::string band_en = p.behind ? "behind-lens" : depth_band_en(depth_eff);
        const std::string band_zh = p.behind ? "机位后方" : depth_band_zh(depth_eff);

        // Actor facing direction relative to camera forward
        const double ayaw_rad = deg_to_rad(ayaw);
        const double af_x = std::sin(ayaw_rad);
        const double af_z = -std::cos(ayaw_rad);
        const double dot_cam = af_x * fwd_x + af_z * fwd_z;
        const double dot_right = af_x * right_x + af_z * right_z;
        std::string face_en;
        std::string face_zh;
        if (dot_cam < -0.65) {
            face_en = "facing toward camera";
            face_zh = "面向镜头";
        } else if (dot_cam > 0.65) {
            face_en = "facing away toward background";
            face_zh = "背向镜头朝景深方向";
        } else if (dot_right >= 0.0) {
            face_en = "angled three-quarter toward screen-right";
            face_zh = "侧身朝画面右侧";
        } else {
            face_en = "angled three-quarter toward screen-left";
            face_zh = "侧身朝画面左侧";
        }

        // Gaze target
        std::string gaze_en = "gazing steadily ahead";
        std::string gaze_zh = "视线稳健平视前方";
        if (!gaze_id.empty() && actor_map.count(gaze_id) && gaze_id != id) {
            const std::string target_name = actor_map.at(gaze_id).at("name").get<std::string>();
            gaze_en = "holding eye line toward " + target_name;
            gaze_zh = "视线落向" + target_name;
        }

        // Movement trajectory
        const double move_dist = std::hypot(mtx - ax, mtz - az);
        std::string move_en = "holding mark steadily";
        std::string move_zh = "稳步驻留原位";
        std::string end_zone_en = zone_en;
        std::string end_zone_zh = zone_zh;
        if (move_dist >= 0.15) {
            const auto ep = project_point(mtx, mtz);
            end_zone_en = screen_zone_en(ep.ndc_x, ep.behind);
            end_zone_zh = screen_zone_zh(ep.ndc_x, ep.behind);
            move_en = "gliding " + format_fixed1(move_dist) + "m from " + zone_en + " toward " + end_zone_en;
            move_zh = "由" + zone_zh + "移动" + format_fixed1(move_dist) + "米至" + end_zone_zh;
        }

        nlohmann::json pa = a;
        pa["depthM"] = round2(p.depth);
        pa["lateralM"] = round2(p.lat);
        pa["distanceM"] = round2(p.dist);
        pa["ndcX"] = round3(p.ndc_x);
        pa["inFrustum"] = p.in_frustum;
        pa["screenZone"] = zone_en;
        pa["screenZoneZh"] = zone_zh;
        pa["depthBand"] = band_en;
        pa["depthBandZh"] = band_zh;
        pa["facingEn"] = face_en;
        pa["facingZh"] = face_zh;
        pa["gazeEn"] = gaze_en;
        pa["gazeZh"] = gaze_zh;
        pa["moveDistanceM"] = round2(move_dist);
        pa["endScreenZone"] = end_zone_en;
        projected_actors.push_back(std::move(pa));

        if (p.in_frustum) {
            en_clauses.push_back(
                name + " (" + role_tag + ") positioned " + zone_en + " in the " + band_en +
                " (" + format_fixed1(std::max(0.1, p.depth)) + "m from lens), " + face_en + ", " +
                gaze_en + ", " + move_en);
            zh_clauses.push_back(
                name + "（" + role_tag + "）位于" + zone_zh + band_zh +
                "（距镜头" + format_fixed1(std::max(0.1, p.depth)) + "米），" + face_zh + "，" +
                gaze_zh + "，" + move_zh);
        } else {
            en_clauses.push_back(
                name + " positioned beyond frame edge off-stage, keeping eye line active across the scene");
            zh_clauses.push_back(
                name + "位于画框外侧景外区域，维持场内视线呼应");
        }
    }

    // 180-degree line-of-action check
    bool axis_ok = true;
    std::string axis_side = "neutral";
    double axis_cross = 0.0;
    std::string axis_note_en = "Single-subject or neutral axis geometry.";
    std::string axis_note_zh = "单主体或中性机位，无跨轴风险。";

    if (actors.size() >= 2) {
        size_t idx_a = 0;
        size_t idx_b = 1;
        const std::string req_a = json_str_or(doc, "axisActorAId", "");
        const std::string req_b = json_str_or(doc, "axisActorBId", "");
        if (!req_a.empty() && !req_b.empty() && req_a != req_b) {
            for (size_t i = 0; i < actors.size(); ++i) {
                const std::string aid = actors[i].at("id").get<std::string>();
                if (aid == req_a) idx_a = i;
                if (aid == req_b) idx_b = i;
            }
        }
        const double ax1 = actors[idx_a].at("x").get<double>();
        const double az1 = actors[idx_a].at("z").get<double>();
        const double ax2 = actors[idx_b].at("x").get<double>();
        const double az2 = actors[idx_b].at("z").get<double>();
        const double seg_len = std::hypot(ax2 - ax1, az2 - az1);
        auto cross_for = [&](double px, double pz) {
            return (ax2 - ax1) * (pz - az1) - (az2 - az1) * (px - ax1);
        };
        axis_cross = cross_for(cam_x, cam_z);
        const double perp_dist = (seg_len > 1e-4) ? (std::abs(axis_cross) / seg_len) : 0.0;
        axis_side = (axis_cross >= 0.0) ? "positive" : "negative";

        std::string expected_side = lower_ascii_bs(json_str_or(doc, "expectedAxisSide", ""));
        if (expected_side.empty() && doc.contains("prevCamera") && doc.at("prevCamera").is_object()) {
            const auto& pc = doc.at("prevCamera");
            const double prev_c = cross_for(json_num_or(pc, "x", cam_x), json_num_or(pc, "z", cam_z));
            if (std::abs(prev_c) > 0.05) {
                expected_side = (prev_c >= 0.0) ? "positive" : "negative";
            }
        }
        if (expected_side == "left") expected_side = "negative";
        if (expected_side == "right") expected_side = "positive";

        if (!expected_side.empty() && (expected_side == "positive" || expected_side == "negative") &&
            expected_side != axis_side && perp_dist > 0.08) {
            axis_ok = false;
            axis_note_en = "Camera crossed the 180-degree line of action; reposition camera to the " +
                           expected_side + " side for continuous screen direction.";
            axis_note_zh = "机位越过了 180° 行动轴线；建议拉回 " + expected_side + " 侧以保持左右视线连续。";
        } else {
            axis_note_en = "Camera remains cleanly on the " + axis_side + " side of the 180-degree line of action.";
            axis_note_zh = "机位稳定处于 180° 行动轴线 " + axis_side + " 同侧，视线方向连续。";
        }
    }

    const auto [scale_en, scale_zh] = recommend_shot_scale(primary_depth, cam_fov);
    const std::string env = doc.at("environment").get<std::string>();
    std::string height_en = "eye-level";
    std::string height_zh = "平视机位";
    if (cam_height < 1.05) {
        height_en = "low-angle";
        height_zh = "低机位仰拍";
    } else if (cam_height > 1.95) {
        height_en = "elevated high-angle";
        height_zh = "高机位俯拍";
    }

    std::ostringstream pen;
    pen << scale_en << " filmed at " << static_cast<int>(std::llround(cam_focal))
        << "mm (" << format_fixed1(cam_fov) << " deg horizontal FOV), " << height_en
        << " (" << format_fixed1(cam_height) << "m camera height) inside " << env << ". ";
    for (size_t i = 0; i < en_clauses.size(); ++i) {
        if (i > 0) pen << "; ";
        pen << en_clauses[i];
    }
    pen << ". Crisp sharp focus, balanced natural lighting, clean unobstructed frame.";

    std::ostringstream pzh;
    pzh << scale_zh << "，" << static_cast<int>(std::llround(cam_focal))
        << "mm 镜头（水平视角 " << format_fixed1(cam_fov) << "°），" << height_zh
        << "（机高 " << format_fixed1(cam_height) << "米），场景：" << env << "。";
    for (size_t i = 0; i < zh_clauses.size(); ++i) {
        if (i > 0) pzh << "；";
        pzh << zh_clauses[i];
    }
    pzh << "。清晰锐利对焦，自然通透布光，画面纯净整洁。";

    return {
        {"ok", true},
        {"promptEn", pen.str()},
        {"promptZh", pzh.str()},
        {"actors", std::move(projected_actors)},
        {"camera", cam},
        {"stageWidthM", doc.at("stageWidthM")},
        {"stageDepthM", doc.at("stageDepthM")},
        {"recommendedScale", scale_en},
        {"recommendedScaleZh", scale_zh},
        {"inFrustumCount", in_frustum_count},
        {"axis180Ok", axis_ok},
        {"axisSide", axis_side},
        {"axisCross", round3(axis_cross)},
        {"axisNoteEn", axis_note_en},
        {"axisNoteZh", axis_note_zh}
    };
}

nlohmann::json sync_blocking_2d_with_stage3d(
    const nlohmann::json& stage3d_or_blocking,
    const std::string& direction) {
    const std::string dir = lower_ascii_bs(trim_bs(direction));
    if (dir == "3d_to_2d") {
        const nlohmann::json s3 = normalize_stage3d_state(stage3d_or_blocking);
        nlohmann::json actors = nlohmann::json::array();
        if (s3.contains("actors") && s3.at("actors").is_array()) {
            for (const auto& a : s3.at("actors")) {
                if (!a.is_object()) continue;
                double px = 0.0, pz = 0.0;
                if (a.contains("position") && a.at("position").is_array()) {
                    if (a.at("position").size() >= 1 && a.at("position")[0].is_number()) px = a.at("position")[0].get<double>();
                    if (a.at("position").size() >= 3 && a.at("position")[2].is_number()) pz = a.at("position")[2].get<double>();
                }
                const double rot_y = json_num_or(a, "rotationY", 180.0);
                actors.push_back(make_blocking_actor(
                    json_str_or(a, "id", "actor_1"),
                    json_str_or(a, "name", "Actor"),
                    json_str_or(a, "role", "character"),
                    std::clamp(px, -4.0, 4.0),
                    std::clamp(pz, -4.0, 4.0),
                    rot_y,
                    std::clamp(px, -4.0, 4.0),
                    std::clamp(pz, -4.0, 4.0),
                    "",
                    json_str_or(a, "color", "#38bdf8")));
            }
        }
        nlohmann::json cam = make_blocking_cam("cam_master", "Master 35mm", 0.0, 3.4, 0.0, 35.0, 1.55);
        const std::string active_id = json_str_or(s3, "activeCameraId", "");
        if (s3.contains("cameras") && s3.at("cameras").is_array() && !s3.at("cameras").empty()) {
            nlohmann::json chosen = s3.at("cameras")[0];
            for (const auto& c : s3.at("cameras")) {
                if (json_str_or(c, "id", "") == active_id) {
                    chosen = c;
                    break;
                }
            }
            double cx = 0.0, cy = 1.55, cz = 3.4;
            double tx = 0.0, tz = 0.0;
            if (chosen.contains("position") && chosen.at("position").is_array() && chosen.at("position").size() >= 3) {
                cx = chosen.at("position")[0].get<double>();
                cy = chosen.at("position")[1].get<double>();
                cz = chosen.at("position")[2].get<double>();
            }
            if (chosen.contains("target") && chosen.at("target").is_array() && chosen.at("target").size() >= 3) {
                tx = chosen.at("target")[0].get<double>();
                tz = chosen.at("target")[2].get<double>();
            }
            const double yaw = rad_to_deg(std::atan2(tx - cx, -(tz - cz)));
            cam = make_blocking_cam(
                json_str_or(chosen, "id", "cam_master"),
                json_str_or(chosen, "name", "Main Camera"),
                std::clamp(cx, -4.0, 4.0),
                std::clamp(cz, -4.0, 4.0),
                yaw,
                json_num_or(chosen, "lensMm", 35.0),
                cy);
        }
        const nlohmann::json b2d = normalize_blocking_2d_json({
            {"stageWidthM", 8.0},
            {"stageDepthM", 8.0},
            {"environment", json_str_or(s3, "environment", "Bright clean modern filming set")},
            {"notes", json_str_or(s3, "notes", "")},
            {"actors", std::move(actors)},
            {"camera", std::move(cam)}
        });
        return {
            {"ok", true},
            {"direction", "3d_to_2d"},
            {"blocking2d", b2d},
            {"stage3d", s3}
        };
    }

    // Default: "2d_to_3d"
    const nlohmann::json b2d = normalize_blocking_2d_json(stage3d_or_blocking);
    nlohmann::json s3_actors = nlohmann::json::array();
    for (const auto& a : b2d.at("actors")) {
        const double move_dist = std::hypot(
            a.at("moveToX").get<double>() - a.at("x").get<double>(),
            a.at("moveToZ").get<double>() - a.at("z").get<double>());
        s3_actors.push_back({
            {"id", a.at("id")},
            {"name", a.at("name")},
            {"role", a.at("roleTag")},
            {"position", {a.at("x"), 0.0, a.at("z")}},
            {"rotationY", a.at("yawDeg")},
            {"scale", 1.0},
            {"pose", move_dist >= 0.15 ? "walk" : "idle"},
            {"color", a.at("color")},
            {"visible", true}
        });
    }

    const auto& cam = b2d.at("camera");
    const double cx = cam.at("x").get<double>();
    const double cz = cam.at("z").get<double>();
    const double ch = cam.at("heightM").get<double>();
    const double cyaw = cam.at("yawDeg").get<double>();
    const double cfocal = cam.at("focalMm").get<double>();
    const double cfov = cam.at("fovDeg").get<double>();
    const double yaw_r = deg_to_rad(cyaw);
    const double look_dist = 3.5;
    const double tx = round2(cx + std::sin(yaw_r) * look_dist);
    const double tz = round2(cz - std::cos(yaw_r) * look_dist);

    const std::string shot_type = (cfocal >= 70.0) ? "cu" : (cfocal >= 45.0 ? "mcu" : "wide");
    nlohmann::json raw_s3 = {
        {"presetId", "rooftop_noir"},
        {"sceneName", "Blocking2D Synced Stage"},
        {"environment", b2d.at("environment")},
        {"groundSize", std::max(b2d.at("stageWidthM").get<double>(), b2d.at("stageDepthM").get<double>()) + 8.0},
        {"gridEnabled", true},
        {"activeCameraId", cam.at("id")},
        {"actors", std::move(s3_actors)},
        {"cameras", nlohmann::json::array({
            {
                {"id", cam.at("id")},
                {"name", cam.at("label")},
                {"lensMm", cfocal},
                {"position", {cx, ch, cz}},
                {"target", {tx, round2(std::max(1.1, ch - 0.1)), tz}},
                {"fov", cfov},
                {"aspectRatio", "16:9"},
                {"shotType", shot_type}
            }
        })},
        {"notes", b2d.at("notes")}
    };
    const nlohmann::json s3 = normalize_stage3d_state(raw_s3);
    return {
        {"ok", true},
        {"direction", "2d_to_3d"},
        {"blocking2d", b2d},
        {"stage3d", s3}
    };
}

// ---------------------------------------------------------------------------
// 2. 12 Classic Film Coverage Plans
// ---------------------------------------------------------------------------

nlohmann::json list_coverage_plans_json() {
    const auto plans = build_all_coverage_plans();
    nlohmann::json arr = nlohmann::json::array();
    for (const auto& p : plans) {
        nlohmann::json preview = nlohmann::json::array();
        for (size_t i = 0; i < p.shots.size(); ++i) {
            const auto& sh = p.shots[i];
            const auto compiled = compile_2d_blocking_prompt(sh.blocking);
            preview.push_back({
                {"index", static_cast<int>(i)},
                {"titleEn", sh.title_en},
                {"titleZh", sh.title_zh},
                {"durationSec", sh.duration_sec},
                {"recommendedScale", compiled.at("recommendedScale")},
                {"focalMm", sh.blocking.at("camera").at("focalMm")}
            });
        }
        arr.push_back({
            {"id", p.id},
            {"nameEn", p.name_en},
            {"nameZh", p.name_zh},
            {"category", p.category},
            {"shotCount", static_cast<int>(p.shots.size())},
            {"defaultAspect", p.default_aspect},
            {"descriptionEn", p.description_en},
            {"descriptionZh", p.description_zh},
            {"shotsPreview", std::move(preview)}
        });
    }
    return arr;
}

nlohmann::json apply_coverage_plan_to_project(
    StudioProject& proj,
    const std::string& plan_id,
    const nlohmann::json& options,
    std::string* err_out) {
    const auto plans = build_all_coverage_plans();
    const CoveragePlanSpec* chosen = nullptr;
    for (const auto& p : plans) {
        if (p.id == plan_id) {
            chosen = &p;
            break;
        }
    }
    if (!chosen) {
        const std::string msg = "Unknown coverage plan ID: " + plan_id;
        if (err_out) *err_out = msg;
        return {{"ok", false}, {"error", msg}};
    }

    const std::string aspect = normalize_aspect_ratio_bs(
        json_str_or(options, "aspectRatio", chosen->default_aspect),
        chosen->default_aspect);
    const std::string res_tier = json_str_or(options, "resolution", "544p");
    const std::string scene_tag = json_str_or(options, "sceneTag", chosen->id);
    const std::string env_override = collapse_ws_bs(json_str_or(options, "environment", ""));
    const double dur_override = json_num_or(options, "durationSec", 0.0);
    const auto [w, h] = resolve_video_preset_dims(res_tier, aspect);
    const double fps = proj.target_fps > 1.0 ? proj.target_fps : 24.0;

    // Optional reference asset node link
    std::string ref_node_id;
    std::string ref_asset_id;
    if (!proj.assets.empty()) {
        ref_asset_id = proj.assets[0].id;
        for (const auto& n : proj.canvas.nodes) {
            if (n.ref_id == ref_asset_id &&
                (n.kind == "character" || n.kind == "prop" || n.kind == "scene")) {
                ref_node_id = n.id;
                break;
            }
        }
        if (ref_node_id.empty()) {
            StudioCanvasNode an;
            an.id = make_unique_node_id(proj, "node_ref_" + sanitize_id_bs(ref_asset_id, "asset"));
            an.kind = to_string(proj.assets[0].kind);
            if (an.kind != "character" && an.kind != "prop" && an.kind != "scene") an.kind = "character";
            an.ref_id = ref_asset_id;
            an.label = proj.assets[0].name.empty() ? ref_asset_id : proj.assets[0].name;
            an.x = 60.0;
            an.y = 80.0;
            proj.canvas.nodes.push_back(std::move(an));
            ref_node_id = proj.canvas.nodes.back().id;
        }
    }

    // Place new nodes neatly to the right of existing nodes
    double start_x = 340.0;
    double row_y = 80.0 + static_cast<double>(proj.shots.size()) * 16.0;
    for (const auto& n : proj.canvas.nodes) {
        if (n.kind == "shot") {
            start_x = std::max(start_x, n.x + n.width + 80.0);
            row_y = n.y;
        }
    }

    nlohmann::json created_shot_ids = nlohmann::json::array();
    nlohmann::json created_node_ids = nlohmann::json::array();
    nlohmann::json created_edge_ids = nlohmann::json::array();
    std::string prev_node_id;

    for (size_t i = 0; i < chosen->shots.size(); ++i) {
        const auto& spec = chosen->shots[i];
        nlohmann::json blocking = spec.blocking;
        if (!env_override.empty()) blocking["environment"] = env_override;
        if (options.is_object() && options.contains("actors") && options.at("actors").is_array() &&
            !options.at("actors").empty()) {
            blocking["actors"] = options.at("actors");
        }
        blocking = normalize_blocking_2d_json(blocking);
        const nlohmann::json compiled = compile_2d_blocking_prompt(blocking);

        StudioShot shot;
        shot.code = next_shot_code_bs(proj);
        shot.id = make_unique_shot_id(proj, "shot_" + sanitize_id_bs(chosen->id + "_" + shot.code, "cov"));
        shot.title = spec.title_en;
        shot.mode = ShotMode::FL2VA;
        shot.preferred_tier = QualityTier::BalancedLatentUp;
        shot.prompt = build_clean_positive_prompt(compiled.at("promptEn").get<std::string>());
        shot.audio_prompt = "Natural room ambience and subtle footsteps synchronized to framing.";
        shot.video_aspect_ratio = aspect;
        shot.video_resolution = res_tier;
        shot.width = w;
        shot.height = h;
        shot.fps = fps;
        const double dur = (dur_override >= 1.0 && dur_override <= 15.0) ? dur_override : spec.duration_sec;
        shot.frames = frames_from_duration_sec(dur, fps);
        shot.seed = 20261220 + static_cast<int64_t>(proj.shots.size()) * 137;
        shot.scene_tag = scene_tag;
        shot.notes = spec.title_zh + " | " + chosen->name_zh;
        if (!spec.cut_kind.empty()) {
            shot.cut_to_next.kind = spec.cut_kind;
            shot.cut_to_next.lead_out = spec.lead_out;
            shot.cut_to_next.next_frame = spec.next_frame;
            shot.cut_to_next.match = spec.match_anchor;
        }
        if (!ref_asset_id.empty()) {
            ShotRefBinding rb;
            rb.asset_id = ref_asset_id;
            rb.role = "ref";
            shot.refs.push_back(std::move(rb));
        }
        shot.extra_fields["blocking2d"] = blocking;
        shot.extra_fields["blocking2dCompiled"] = {
            {"promptZh", compiled.at("promptZh")},
            {"recommendedScale", compiled.at("recommendedScale")},
            {"axis180Ok", compiled.at("axis180Ok")},
            {"axisSide", compiled.at("axisSide")}
        };
        shot.extra_fields["coveragePlanId"] = chosen->id;
        shot.extra_fields["coverageShotIndex"] = static_cast<int>(i);

        StudioCanvasNode node;
        node.id = make_unique_node_id(proj, "node_" + sanitize_id_bs(shot.id, "shot"));
        node.kind = "shot";
        node.ref_id = shot.id;
        node.label = shot.code + " " + shot.title;
        node.x = start_x + static_cast<double>(i) * 290.0;
        node.y = row_y;
        node.width = 240.0;
        node.height = 132.0;
        node.data = {
            {"coveragePlanId", chosen->id},
            {"titleZh", spec.title_zh},
            {"aspectRatio", aspect}
        };

        if (!prev_node_id.empty()) {
            StudioCanvasEdge fe;
            fe.id = make_unique_edge_id(proj, "edge_flow_" + sanitize_id_bs(shot.code, "s"));
            fe.from_node_id = prev_node_id;
            fe.to_node_id = node.id;
            fe.port = "flow";
            created_edge_ids.push_back(fe.id);
            proj.canvas.edges.push_back(std::move(fe));
        }
        if (!ref_node_id.empty()) {
            StudioCanvasEdge re;
            re.id = make_unique_edge_id(proj, "edge_ref_" + sanitize_id_bs(shot.code, "s"));
            re.from_node_id = ref_node_id;
            re.to_node_id = node.id;
            re.port = "ref";
            created_edge_ids.push_back(re.id);
            proj.canvas.edges.push_back(std::move(re));
        }

        prev_node_id = node.id;
        created_shot_ids.push_back(shot.id);
        created_node_ids.push_back(node.id);
        proj.shots.push_back(std::move(shot));
        proj.canvas.nodes.push_back(std::move(node));
    }

    proj.canvas.revision += 1;
    return {
        {"ok", true},
        {"planId", chosen->id},
        {"nameEn", chosen->name_en},
        {"nameZh", chosen->name_zh},
        {"aspectRatio", aspect},
        {"shotCount", static_cast<int>(created_shot_ids.size())},
        {"createdShotIds", std::move(created_shot_ids)},
        {"createdNodeIds", std::move(created_node_ids)},
        {"createdEdgeIds", std::move(created_edge_ids)},
        {"canvasRevision", proj.canvas.revision}
    };
}

// ---------------------------------------------------------------------------
// 3. Overnight Batch Hunt & Morning Dailies Report
// ---------------------------------------------------------------------------

nlohmann::json plan_overnight_hunt_variants(
    const StudioProject& proj,
    const nlohmann::json& args,
    std::string* err_out) {
    const int variants_per_shot = std::clamp(
        static_cast<int>(std::llround(json_num_or(args, "variantsPerShot", 4.0))),
        2, 12);
    std::string strategy = lower_ascii_bs(trim_bs(json_str_or(args, "strategy", "balanced")));
    if (strategy != "seed_sweep" && strategy != "lighting_micro" &&
        strategy != "camera_micro" && strategy != "balanced") {
        strategy = "balanced";
    }

    std::set<std::string> filter_ids;
    if (args.is_object() && args.contains("shotIds") && args.at("shotIds").is_array()) {
        for (const auto& v : args.at("shotIds")) {
            if (v.is_string() && !v.get<std::string>().empty()) filter_ids.insert(v.get<std::string>());
        }
    }

    std::vector<const StudioShot*> targets;
    for (const auto& s : proj.shots) {
        if (!filter_ids.empty() && !filter_ids.count(s.id)) continue;
        targets.push_back(&s);
    }
    if (targets.empty()) {
        const std::string msg = "No matching shots available for overnight batch hunt planning.";
        if (err_out) *err_out = msg;
        return {{"ok", false}, {"error", msg}};
    }

    static const std::array<const char*, 4> kLightingTweaks = {{
        "soft warm golden side rim illumination",
        "crisp 5600K diffused daylight key with gentle bounce fill",
        "subtle backlit atmosphere highlighting hair and fabric contours",
        "clean balanced three-point key light preserving rich skin tone"
    }};
    static const std::array<const char*, 4> kCameraTweaks = {{
        "subtle steady slow push-in emphasizing natural eye line",
        "gentle locked-off composition with poised spatial depth",
        "delicate micro-dolly lateral drift revealing layered midground",
        "calm smooth handheld breathing rhythm anchored on subject"
    }};

    const bool has_base_seed = args.is_object() && args.contains("baseSeed") && args.at("baseSeed").is_number_integer();
    const int64_t override_base_seed = has_base_seed ? args.at("baseSeed").get<int64_t>() : 0;

    nlohmann::json shots_out = nlohmann::json::array();
    nlohmann::json jobs_out = nlohmann::json::array();
    double est_total_sec = 0.0;

    for (const auto* s : targets) {
        const int64_t base_seed = has_base_seed ? override_base_seed : s->seed;
        const double per_take_sec = std::max(12.0, static_cast<double>(s->frames) * 0.45);
        nlohmann::json variants = nlohmann::json::array();

        for (int v = 0; v < variants_per_shot; ++v) {
            const int64_t seed = base_seed + static_cast<int64_t>(v) * 7919;
            std::string tag = "seed_sweep";
            std::string tweak;
            if (strategy == "lighting_micro") {
                tag = "lighting_micro";
                tweak = kLightingTweaks[static_cast<size_t>(v) % kLightingTweaks.size()];
            } else if (strategy == "camera_micro") {
                tag = "camera_micro";
                tweak = kCameraTweaks[static_cast<size_t>(v) % kCameraTweaks.size()];
            } else if (strategy == "balanced") {
                if (v == 0) {
                    tag = "baseline_seed";
                    tweak = "clean natural framing, crisp sharp focus";
                } else if (v % 3 == 1) {
                    tag = "lighting_micro";
                    tweak = kLightingTweaks[static_cast<size_t>(v / 3) % kLightingTweaks.size()];
                } else if (v % 3 == 2) {
                    tag = "camera_micro";
                    tweak = kCameraTweaks[static_cast<size_t>(v / 3) % kCameraTweaks.size()];
                } else {
                    tag = "seed_sweep";
                    tweak = "balanced dynamic clarity, harmonious composition";
                }
            } else {
                tweak = "";
            }

            std::string compiled_prompt = trim_bs(s->prompt);
            if (!tweak.empty()) {
                if (!compiled_prompt.empty() && compiled_prompt.back() != '.' && compiled_prompt.back() != ',') {
                    compiled_prompt += ", ";
                } else if (!compiled_prompt.empty()) {
                    compiled_prompt += " ";
                }
                compiled_prompt += tweak;
            }
            compiled_prompt = build_clean_positive_prompt(compiled_prompt);

            nlohmann::json job = {
                {"shotId", s->id},
                {"shotCode", s->code},
                {"shotTitle", s->title},
                {"variantIndex", v},
                {"variantLabel", s->code + "_V" + std::to_string(v + 1)},
                {"strategyTag", tag},
                {"seed", seed},
                {"microSuffix", tweak},
                {"prompt", compiled_prompt},
                {"estimatedWallSec", round1(per_take_sec)}
            };
            variants.push_back(job);
            jobs_out.push_back(std::move(job));
            est_total_sec += per_take_sec;
        }

        shots_out.push_back({
            {"shotId", s->id},
            {"shotCode", s->code},
            {"title", s->title},
            {"variantCount", variants_per_shot},
            {"variants", std::move(variants)}
        });
    }

    return {
        {"ok", true},
        {"strategy", strategy},
        {"variantsPerShot", variants_per_shot},
        {"totalShots", static_cast<int>(targets.size())},
        {"totalVariants", static_cast<int>(jobs_out.size())},
        {"estimatedTotalWallSec", round1(est_total_sec)},
        {"shots", std::move(shots_out)},
        {"jobs", std::move(jobs_out)}
    };
}

nlohmann::json build_overnight_dailies_report(
    const StudioProject& proj,
    const nlohmann::json& args) {
    const std::string weights_path = json_str_or(args, "weightsPath", "");
    RankWeights weights = load_rank_weights(weights_path);
    if (args.is_object() && args.contains("weights") && args.at("weights").is_object()) {
        weights = rank_weights_from_json(args.at("weights"));
    }
    const nlohmann::json hints_root = (args.is_object() && args.contains("hintsByTake") && args.at("hintsByTake").is_object())
        ? args.at("hintsByTake") : nlohmann::json::object();

    std::set<std::string> filter_ids;
    if (args.is_object() && args.contains("shotIds") && args.at("shotIds").is_array()) {
        for (const auto& v : args.at("shotIds")) {
            if (v.is_string() && !v.get<std::string>().empty()) filter_ids.insert(v.get<std::string>());
        }
    }

    nlohmann::json shot_entries = nlohmann::json::array();
    int total_takes = 0;
    int shots_with_takes = 0;
    double top1_sum = 0.0;

    std::ostringstream md;
    md << "# Overnight Dailies Report / 夜间挂机选片晨报\n\n";
    md << "| Shot | Takes | Top-1 Take | 6D Score | CleanStretch | Status |\n";
    md << "| :--- | :---: | :--- | :---: | :---: | :--- |\n";

    for (const auto& s : proj.shots) {
        if (!filter_ids.empty() && !filter_ids.count(s.id)) continue;
        if (s.takes.empty()) {
            shot_entries.push_back({
                {"shotId", s.id},
                {"shotCode", s.code},
                {"title", s.title},
                {"takeCount", 0},
                {"top1", nullptr},
                {"top3", nlohmann::json::array()},
                {"recommendedTakeId", ""}
            });
            md << "| " << s.code << " " << s.title << " | 0 | - | - | - | pending / 待渲染 |\n";
            continue;
        }

        const nlohmann::json shot_hints = (hints_root.contains(s.id) && hints_root.at(s.id).is_object())
            ? hints_root.at(s.id) : hints_root;
        const auto ranked = rank_shot_takes(s, {}, weights, shot_hints);
        total_takes += static_cast<int>(ranked.size());
        ++shots_with_takes;
        top1_sum += ranked[0].scores.total_weighted;

        nlohmann::json top3 = nlohmann::json::array();
        const size_t limit = std::min<size_t>(3, ranked.size());
        for (size_t i = 0; i < limit; ++i) {
            top3.push_back(to_json(ranked[i]));
        }

        const auto& best = ranked[0];
        shot_entries.push_back({
            {"shotId", s.id},
            {"shotCode", s.code},
            {"title", s.title},
            {"takeCount", static_cast<int>(ranked.size())},
            {"top1", to_json(best)},
            {"top3", std::move(top3)},
            {"recommendedTakeId", best.take_id},
            {"cleanStretch", to_json(best.clean_stretch)}
        });

        md << "| " << s.code << " " << s.title
           << " | " << ranked.size()
           << " | `" << best.take_id << "`"
           << " | " << std::fixed << std::setprecision(1) << best.scores.total_weighted
           << " | " << std::fixed << std::setprecision(2) << best.clean_stretch.in_sec
           << "s–" << best.clean_stretch.out_sec << "s"
           << " | " << (best.clean_stretch.trimmed_artifact ? "trimmed / 已截净段" : "clean / 推荐")
           << " |\n";
    }

    const double avg_top1 = shots_with_takes > 0 ? round2(top1_sum / shots_with_takes) : 0.0;
    md << "\n- **Summary / 汇总**: " << shots_with_takes << " shots ready, "
       << total_takes << " takes scored, avg Top-1 = **" << std::fixed << std::setprecision(1)
       << avg_top1 << "**.\n";

    return {
        {"ok", true},
        {"generatedAt", current_iso8601_utc()},
        {"weights", to_json(weights)},
        {"totalShots", static_cast<int>(shot_entries.size())},
        {"shotsWithTakes", shots_with_takes},
        {"totalTakes", total_takes},
        {"avgTop1Score", avg_top1},
        {"shots", std::move(shot_entries)},
        {"summaryMarkdown", md.str()}
    };
}

nlohmann::json apply_overnight_dailies_winners(
    StudioProject& proj,
    const nlohmann::json& args) {
    const std::string weights_path = json_str_or(args, "weightsPath", "");
    const bool update_weights = args.is_object() ? args.value("updateWeights", true) : true;
    RankWeights weights = load_rank_weights(weights_path);
    if (args.is_object() && args.contains("weights") && args.at("weights").is_object()) {
        weights = rank_weights_from_json(args.at("weights"));
    }
    const nlohmann::json hints_root = (args.is_object() && args.contains("hintsByTake") && args.at("hintsByTake").is_object())
        ? args.at("hintsByTake") : nlohmann::json::object();
    const nlohmann::json overrides = (args.is_object() && args.contains("winners") && args.at("winners").is_object())
        ? args.at("winners") : nlohmann::json::object();

    std::set<std::string> filter_ids;
    if (args.is_object() && args.contains("shotIds") && args.at("shotIds").is_array()) {
        for (const auto& v : args.at("shotIds")) {
            if (v.is_string() && !v.get<std::string>().empty()) filter_ids.insert(v.get<std::string>());
        }
    }

    nlohmann::json applied = nlohmann::json::array();
    bool weights_updated = false;
    RankWeights latest_weights = weights;

    for (auto& s : proj.shots) {
        if (!filter_ids.empty() && !filter_ids.count(s.id)) continue;
        if (s.takes.empty()) continue;

        const nlohmann::json shot_hints = (hints_root.contains(s.id) && hints_root.at(s.id).is_object())
            ? hints_root.at(s.id) : hints_root;
        const auto ranked = rank_shot_takes(s, {}, latest_weights, shot_hints);
        if (ranked.empty()) continue;

        size_t pick_idx = 0;
        if (overrides.contains(s.id) && overrides.at(s.id).is_string()) {
            const std::string want = overrides.at(s.id).get<std::string>();
            for (size_t i = 0; i < ranked.size(); ++i) {
                if (ranked[i].take_id == want) {
                    pick_idx = i;
                    break;
                }
            }
        }

        const auto& winner = ranked[pick_idx];
        s.active_take_id = winner.take_id;
        s.extra_fields["cleanStretch"] = to_json(winner.clean_stretch);
        s.extra_fields["overnightWinnerScore"] = winner.scores.total_weighted;

        if (update_weights && ranked.size() >= 2) {
            std::vector<TakeScoreBreakdown> others;
            others.reserve(ranked.size() - 1);
            for (size_t i = 0; i < ranked.size(); ++i) {
                if (i != pick_idx) others.push_back(ranked[i].scores);
            }
            latest_weights = record_pick_and_update_weights(winner.scores, others, weights_path);
            weights_updated = true;
        }

        applied.push_back({
            {"shotId", s.id},
            {"shotCode", s.code},
            {"winnerTakeId", winner.take_id},
            {"score", winner.scores.total_weighted},
            {"cleanStretch", to_json(winner.clean_stretch)}
        });
    }

    return {
        {"ok", true},
        {"appliedCount", static_cast<int>(applied.size())},
        {"applied", std::move(applied)},
        {"weightsUpdated", weights_updated},
        {"updatedWeights", to_json(latest_weights)},
        {"weightsPathUsed", weights_path.empty() ? default_rank_weights_path() : weights_path}
    };
}

// ---------------------------------------------------------------------------
// 4. Website Sizzle Real-Claim Extractor & Blueprint Generator
// ---------------------------------------------------------------------------

nlohmann::json analyze_website_sizzle_source(
    const nlohmann::json& args,
    std::string* err_out) {
    if (!args.is_object()) {
        const std::string msg = "Website sizzle source arguments must be a JSON object.";
        if (err_out) *err_out = msg;
        return {{"ok", false}, {"error", msg}};
    }

    const std::string url = trim_bs(json_str_or(args, "url", ""));
    const std::string raw_html = json_str_or(args, "html", "");
    std::string product_name = collapse_ws_bs(json_str_or(args, "productName", ""));
    std::string tagline = collapse_ws_bs(json_str_or(args, "tagline", ""));
    std::string explicit_brand = lower_ascii_bs(trim_bs(json_str_or(args, "brandColor", "")));
    std::string explicit_accent = lower_ascii_bs(trim_bs(json_str_or(args, "accentColor", "")));

    std::string title;
    std::string meta_desc;
    std::string og_title;
    std::string og_desc;
    std::string theme_color;
    std::vector<std::string> css_colors;
    std::vector<std::string> headings;
    std::vector<std::string> list_items;

    const bool has_html = !trim_bs(raw_html).empty();
    if (has_html) {
        // Extract CSS colors before stripping <style> tags.
        css_colors = extract_css_hex_colors(raw_html);

        std::string clean = strip_html_comments(raw_html);
        clean = strip_tag_block(clean, "script");
        clean = strip_tag_block(clean, "style");
        clean = strip_tag_block(clean, "noscript");

        const auto titles = extract_tag_texts(clean, "title", 1);
        if (!titles.empty()) title = titles[0];

        // Parse <meta ...> tags
        const std::string lower = lower_ascii_bs(clean);
        size_t pos = 0;
        while (pos < lower.size()) {
            const size_t ms = lower.find("<meta", pos);
            if (ms == std::string::npos) break;
            const size_t me = lower.find('>', ms);
            if (me == std::string::npos) break;
            const std::string tag = clean.substr(ms, me - ms + 1);
            const std::string mname = lower_ascii_bs(get_html_attr(tag, "name"));
            const std::string mprop = lower_ascii_bs(get_html_attr(tag, "property"));
            const std::string content = get_html_attr(tag, "content");
            if (!content.empty()) {
                if (mname == "description" && meta_desc.empty()) meta_desc = content;
                else if (mprop == "og:title" && og_title.empty()) og_title = content;
                else if (mprop == "og:description" && og_desc.empty()) og_desc = content;
                else if (mname == "theme-color" && theme_color.empty()) theme_color = lower_ascii_bs(content);
            }
            pos = me + 1;
        }

        for (const char* htag : {"h1", "h2", "h3"}) {
            for (const auto& t : extract_tag_texts(clean, htag, 8)) {
                if (t.size() >= 2 && t.size() <= 160) headings.push_back(t);
            }
        }
        for (const auto& li : extract_tag_texts(clean, "li", 16)) {
            if (li.size() >= 3 && li.size() <= 200) list_items.push_back(li);
        }
    }

    // Merge user-supplied structured highlights (strictly grounded).
    std::vector<std::string> highlights;
    std::set<std::string> seen_hl;
    auto push_hl = [&](const std::string& raw) {
        const std::string c = collapse_ws_bs(raw);
        if (c.size() < 2) return;
        const std::string k = lower_ascii_bs(c);
        if (seen_hl.insert(k).second && highlights.size() < 8) {
            highlights.push_back(c);
        }
    };

    if (args.contains("highlights")) {
        if (args.at("highlights").is_array()) {
            for (const auto& h : args.at("highlights")) {
                if (h.is_string()) push_hl(h.get<std::string>());
            }
        } else if (args.at("highlights").is_string()) {
            const std::string txt = args.at("highlights").get<std::string>();
            std::string cur;
            for (char c : txt) {
                if (c == '\n' || c == ';' || c == ',') {
                    push_hl(cur);
                    cur.clear();
                } else {
                    cur.push_back(c);
                }
            }
            push_hl(cur);
        }
    }

    for (const auto& li : list_items) push_hl(li);
    // Include secondary headings only if they differ from title/productName.
    for (size_t i = 0; i < headings.size() && highlights.size() < 8; ++i) {
        const std::string hk = lower_ascii_bs(headings[i]);
        if (i == 0 && !headings[0].empty()) continue;
        if (!product_name.empty() && hk == lower_ascii_bs(product_name)) continue;
        if (!title.empty() && hk == lower_ascii_bs(title)) continue;
        push_hl(headings[i]);
    }

    if (product_name.empty()) {
        if (!og_title.empty()) product_name = og_title;
        else if (!title.empty()) product_name = title;
        else if (!headings.empty()) product_name = headings[0];
    }
    if (tagline.empty()) {
        if (!og_desc.empty()) tagline = og_desc;
        else if (!meta_desc.empty()) tagline = meta_desc;
        else if (headings.size() >= 2) tagline = headings[1];
        else if (!headings.empty() && headings[0] != product_name) tagline = headings[0];
    }

    if (product_name.empty() && tagline.empty() && highlights.empty()) {
        const std::string msg = "No grounded product text found. Supply html or productName/tagline/highlights.";
        if (err_out) *err_out = msg;
        return {{"ok", false}, {"error", msg}};
    }

    std::string brand_color = "#2563eb";
    if (is_valid_hex_color(explicit_brand)) brand_color = explicit_brand;
    else if (is_valid_hex_color(theme_color)) brand_color = theme_color;
    else if (!css_colors.empty()) brand_color = css_colors[0];

    std::string accent_color = "#0ea5e9";
    if (is_valid_hex_color(explicit_accent)) {
        accent_color = explicit_accent;
    } else {
        for (const auto& c : css_colors) {
            if (c != brand_color) {
                accent_color = c;
                break;
            }
        }
        if (accent_color == brand_color) accent_color = "#38bdf8";
    }

    const bool has_structured = args.contains("productName") || args.contains("tagline") || args.contains("highlights");
    const std::string mode = (has_html && has_structured) ? "mixed" : (has_html ? "html" : "structured");

    nlohmann::json hl_json = nlohmann::json::array();
    for (const auto& h : highlights) hl_json.push_back(h);
    nlohmann::json hd_json = nlohmann::json::array();
    for (const auto& h : headings) hd_json.push_back(h);
    nlohmann::json cc_json = nlohmann::json::array();
    for (const auto& c : css_colors) cc_json.push_back(c);

    return {
        {"ok", true},
        {"sourceMode", mode},
        {"url", url},
        {"productName", product_name},
        {"title", title},
        {"tagline", tagline},
        {"description", meta_desc.empty() ? og_desc : meta_desc},
        {"ogTitle", og_title},
        {"ogDescription", og_desc},
        {"themeColor", theme_color},
        {"brandColor", brand_color},
        {"accentColor", accent_color},
        {"detectedColors", std::move(cc_json)},
        {"headings", std::move(hd_json)},
        {"highlights", std::move(hl_json)}
    };
}

nlohmann::json build_sizzle_storyboard_and_timeline_spec(
    StudioProject* opt_proj,
    const nlohmann::json& analysis_or_args,
    std::string* err_out) {
    if (!analysis_or_args.is_object()) {
        const std::string msg = "Sizzle blueprint input must be a JSON object.";
        if (err_out) *err_out = msg;
        return {{"ok", false}, {"error", msg}};
    }

    nlohmann::json analysis;
    if (analysis_or_args.contains("analysis") && analysis_or_args.at("analysis").is_object()) {
        analysis = analysis_or_args.at("analysis");
    } else if (analysis_or_args.contains("html") ||
               (!analysis_or_args.contains("detectedColors") &&
                (analysis_or_args.contains("productName") || analysis_or_args.contains("tagline") ||
                 analysis_or_args.contains("highlights")))) {
        analysis = analyze_website_sizzle_source(analysis_or_args, err_out);
        if (!analysis.value("ok", false)) return analysis;
    } else {
        analysis = analysis_or_args;
    }

    const std::string product = collapse_ws_bs(json_str_or(analysis, "productName", json_str_or(analysis, "title", "")));
    const std::string tagline = collapse_ws_bs(json_str_or(analysis, "tagline", json_str_or(analysis, "description", "")));
    const std::string brand_color = is_valid_hex_color(lower_ascii_bs(json_str_or(analysis, "brandColor", "")))
        ? lower_ascii_bs(analysis.at("brandColor").get<std::string>()) : "#2563eb";
    const std::string accent_color = is_valid_hex_color(lower_ascii_bs(json_str_or(analysis, "accentColor", "")))
        ? lower_ascii_bs(analysis.at("accentColor").get<std::string>()) : "#0ea5e9";
    const std::string url = json_str_or(analysis, "url", "");

    std::vector<std::string> highlights;
    if (analysis.contains("highlights") && analysis.at("highlights").is_array()) {
        for (const auto& h : analysis.at("highlights")) {
            if (h.is_string()) {
                const std::string t = collapse_ws_bs(h.get<std::string>());
                if (!t.empty()) highlights.push_back(t);
            }
        }
    }

    if (product.empty() && tagline.empty() && highlights.empty()) {
        const std::string msg = "Sizzle analysis lacks grounded productName/tagline/highlights.";
        if (err_out) *err_out = msg;
        return {{"ok", false}, {"error", msg}};
    }

    const double total_dur = std::clamp(json_num_or(analysis_or_args, "durationSec", 15.0), 15.0, 60.0);
    std::string aspect = trim_bs(json_str_or(analysis_or_args, "aspectRatio", "16:9"));
    if (aspect != "16:9" && aspect != "9:16" && aspect != "1:1") aspect = "16:9";
    const std::string res_tier = json_str_or(analysis_or_args, "resolution", "768p");
    const auto [w, h] = resolve_video_preset_dims(res_tier, aspect);
    const double fps = (opt_proj && opt_proj->target_fps > 1.0) ? opt_proj->target_fps : 24.0;

    // Grounded text only: fall back solely to already-extracted strings.
    const std::string hero_name = !product.empty() ? product : (!tagline.empty() ? tagline : highlights[0]);
    const std::string hook_sub = !tagline.empty() ? tagline : hero_name;
    const std::string vp1 = highlights.size() >= 1 ? highlights[0] : hook_sub;
    const std::string vp2 = highlights.size() >= 2 ? highlights[1] : (highlights.size() == 1 ? hook_sub : hero_name);
    const std::string showcase_sub = highlights.size() >= 3 ? highlights[2] : hook_sub;
    const std::string cta_sub = !url.empty() ? url : hero_name;

    struct ActDef {
        const char* title;
        double ratio;
        std::string headline;
        std::string subline;
        std::string prompt;
    };
    const std::array<ActDef, 5> defs = {{
        {"01 Hook Headline", 0.20, hero_name, hook_sub,
         "Clean high-energy brand reveal frame featuring crisp geometric lighting in " + brand_color +
         " with glowing accent edges in " + accent_color + ", smooth forward push-in, bright studio clarity."},
        {"02 Value Prop 1", 0.20, vp1, hero_name,
         "Sleek modern motion graphic showcase environment illuminated by " + brand_color +
         " key light and " + accent_color + " specular sweep, smooth lateral dolly glide, sharp focus."},
        {"03 Value Prop 2", 0.20, vp2, hero_name,
         "Crisp architectural product stage with rhythmic kinetic light panels in " + accent_color +
         " and deep slate neutral backdrop, measured orbital camera reveal, clean unobstructed frame."},
        {"04 Product Showcase", 0.22, hero_name, showcase_sub,
         "Hero centerpiece studio shot bathed in soft 5500K daylight with subtle " + brand_color +
         " rim separation, graceful close-up tilt gliding across sleek surface contours, crisp focus."},
        {"05 Brand CTA End Card", 0.18, hero_name, cta_sub,
         "Minimalist balanced closing slate card framed with refined " + brand_color +
         " gradient field and luminous " + accent_color + " accent bar, calm locked-off composition, clean unobstructed frame."}
    }};

    nlohmann::json acts_json = nlohmann::json::array();
    nlohmann::json video_clips = nlohmann::json::array();
    nlohmann::json text_overlays = nlohmann::json::array();
    nlohmann::json created_shot_ids = nlohmann::json::array();
    nlohmann::json created_node_ids = nlohmann::json::array();

    const bool write_proj = (opt_proj != nullptr) && analysis_or_args.value("writeToProject", true);
    double start_x = 120.0;
    double row_y = 120.0;
    if (write_proj) {
        for (const auto& n : opt_proj->canvas.nodes) {
            if (n.kind == "shot") {
                start_x = std::max(start_x, n.x + n.width + 80.0);
                row_y = n.y;
            }
        }
    }

    double cursor = 0.0;
    std::string prev_node_id;
    for (size_t i = 0; i < defs.size(); ++i) {
        const double dur = (i + 1 == defs.size())
            ? round2(std::max(1.0, total_dur - cursor))
            : round2(total_dur * defs[i].ratio);
        const double end_sec = round2(cursor + dur);
        const std::string prompt_clean = build_clean_positive_prompt(defs[i].prompt);

        std::string shot_id;
        if (write_proj) {
            StudioShot s;
            s.code = next_shot_code_bs(*opt_proj);
            s.id = make_unique_shot_id(*opt_proj, "shot_sizzle_" + std::to_string(i + 1) + "_" + sanitize_id_bs(s.code, "s"));
            s.title = defs[i].title;
            s.mode = ShotMode::T2VA;
            s.preferred_tier = QualityTier::BalancedLatentUp;
            s.prompt = prompt_clean;
            s.audio_prompt = "Clean uplifting modern electronic pulse with gentle whoosh accent.";
            s.video_aspect_ratio = aspect;
            s.video_resolution = res_tier;
            s.width = w;
            s.height = h;
            s.fps = fps;
            s.frames = frames_from_duration_sec(dur, fps);
            s.seed = 20261224 + static_cast<int64_t>(i) * 97;
            s.scene_tag = "website_sizzle";
            s.notes = defs[i].headline;
            s.extra_fields["sizzleActIndex"] = static_cast<int>(i);
            s.extra_fields["sizzleHeadline"] = defs[i].headline;
            s.extra_fields["sizzleSubline"] = defs[i].subline;
            s.extra_fields["sizzleBrandColor"] = brand_color;
            s.extra_fields["sizzleAccentColor"] = accent_color;
            if (i + 1 < defs.size()) {
                s.cut_to_next.kind = "action";
                s.cut_to_next.lead_out = "Light accent sweeps cleanly toward right edge";
                s.cut_to_next.next_frame = "Next headline card rises smoothly from center";
                s.cut_to_next.match = "consistent brand palette rhythm across cuts";
            }

            StudioCanvasNode node;
            node.id = make_unique_node_id(*opt_proj, "node_sizzle_" + std::to_string(i + 1) + "_" + sanitize_id_bs(s.code, "s"));
            node.kind = "shot";
            node.ref_id = s.id;
            node.label = s.code + " " + s.title;
            node.x = start_x + static_cast<double>(i) * 290.0;
            node.y = row_y;
            node.width = 240.0;
            node.height = 132.0;
            node.data = {
                {"sizzleActIndex", static_cast<int>(i)},
                {"brandColor", brand_color},
                {"accentColor", accent_color}
            };

            if (!prev_node_id.empty()) {
                StudioCanvasEdge fe;
                fe.id = make_unique_edge_id(*opt_proj, "edge_sizzle_" + std::to_string(i));
                fe.from_node_id = prev_node_id;
                fe.to_node_id = node.id;
                fe.port = "flow";
                opt_proj->canvas.edges.push_back(std::move(fe));
            }

            shot_id = s.id;
            prev_node_id = node.id;
            created_shot_ids.push_back(s.id);
            created_node_ids.push_back(node.id);
            opt_proj->shots.push_back(std::move(s));
            opt_proj->canvas.nodes.push_back(std::move(node));
        }

        acts_json.push_back({
            {"actIndex", static_cast<int>(i)},
            {"title", defs[i].title},
            {"startSec", round2(cursor)},
            {"endSec", end_sec},
            {"durationSec", dur},
            {"headline", defs[i].headline},
            {"subline", defs[i].subline},
            {"prompt", prompt_clean},
            {"brandColor", brand_color},
            {"accentColor", accent_color},
            {"shotId", shot_id}
        });

        video_clips.push_back({
            {"id", "sizzle_v_" + std::to_string(i + 1)},
            {"actIndex", static_cast<int>(i)},
            {"title", defs[i].title},
            {"startSec", round2(cursor)},
            {"endSec", end_sec},
            {"durationSec", dur},
            {"shotId", shot_id},
            {"bgColor", brand_color},
            {"accentColor", accent_color}
        });

        text_overlays.push_back({
            {"id", "sizzle_t_" + std::to_string(i + 1)},
            {"actIndex", static_cast<int>(i)},
            {"startSec", round2(cursor)},
            {"endSec", end_sec},
            {"headline", defs[i].headline},
            {"subline", defs[i].subline},
            {"color", "#ffffff"},
            {"accentColor", accent_color}
        });

        cursor = end_sec;
    }

    if (write_proj) {
        opt_proj->canvas.revision += 1;
    }

    nlohmann::json timeline_spec = {
        {"durationSec", round2(total_dur)},
        {"aspectRatio", aspect},
        {"width", w},
        {"height", h},
        {"fps", fps},
        {"brandColor", brand_color},
        {"accentColor", accent_color},
        {"tracks", {
            {"video", std::move(video_clips)},
            {"text", std::move(text_overlays)},
            {"audio", nlohmann::json::array({
                {
                    {"id", "sizzle_bgm_1"},
                    {"kind", "bgm_bed"},
                    {"startSec", 0.0},
                    {"endSec", round2(total_dur)},
                    {"mood", "uplifting clean modern tech"}
                }
            })}
        }}
    };

    return {
        {"ok", true},
        {"productName", hero_name},
        {"url", url},
        {"durationSec", round2(total_dur)},
        {"aspectRatio", aspect},
        {"brandColor", brand_color},
        {"accentColor", accent_color},
        {"acts", std::move(acts_json)},
        {"timelineSpec", std::move(timeline_spec)},
        {"createdShotIds", std::move(created_shot_ids)},
        {"createdNodeIds", std::move(created_node_ids)}
    };
}

// ---------------------------------------------------------------------------
// 5. Remote / Cloud Compute Provider Quick Presets
// ---------------------------------------------------------------------------

nlohmann::json list_provider_presets_json() {
    return nlohmann::json::array({
        {
            {"id", "self_hosted_cloud_tela"},
            {"nameEn", "Self-Hosted Cloud Tela"},
            {"nameZh", "自托管云端 Tela 实例"},
            {"kind", "tela_remote"},
            {"defaultBaseUrl", "https://your-cloud-tela.example.com"},
            {"capabilities", {"image", "video"}},
            {"requiresApiKey", true},
            {"zeroBundledWeights", true},
            {"recommendedModels", {"minimax-h3-fl2va", "fasth3-omniref", "ideogram-4.6"}},
            {"setupHintEn", "Point baseUrl to your own HTTPS Tela serve endpoint and supply your bearer token in local providers.json."},
            {"setupHintZh", "填入您自行部署的 HTTPS Tela serve 地址，并在本机 providers.json 中填写 Bearer 令牌。"}
        },
        {
            {"id", "lan_workstation_tela"},
            {"nameEn", "LAN Workstation Tela"},
            {"nameZh", "局域网工作站 Tela"},
            {"kind", "tela_remote"},
            {"defaultBaseUrl", "http://your-workstation.local:18781"},
            {"capabilities", {"image", "video"}},
            {"requiresApiKey", false},
            {"zeroBundledWeights", true},
            {"recommendedModels", {"minimax-h3-fl2va", "fasth3-omniref", "ideogram-4.6"}},
            {"setupHintEn", "Connect to a GPU workstation running `tela serve --port 18781` on your trusted local network."},
            {"setupHintZh", "连接同局域网内已启动 `tela serve --port 18781` 的算力工作站，零权重拷贝。"}
        },
        {
            {"id", "openrouter_vlm"},
            {"nameEn", "OpenRouter VLM Gateway"},
            {"nameZh", "OpenRouter 视觉多模态网关"},
            {"kind", "openai_compatible"},
            {"defaultBaseUrl", "https://openrouter.ai/api/v1"},
            {"capabilities", {"vlm"}},
            {"requiresApiKey", true},
            {"zeroBundledWeights", true},
            {"recommendedModels", {"qwen/qwen2.5-vl-72b-instruct", "google/gemini-2.5-flash"}},
            {"setupHintEn", "Use your own OpenRouter API key for frame QA review and script breakdown without local VLM weights."},
            {"setupHintZh", "填入个人 OpenRouter API Key，用于远程读帧质检与剧本拆解，无需本地视觉大模型权重。"}
        },
        {
            {"id", "openai_compatible_vlm"},
            {"nameEn", "OpenAI-Compatible VLM Endpoint"},
            {"nameZh", "OpenAI 兼容视觉接口"},
            {"kind", "openai_compatible"},
            {"defaultBaseUrl", "https://api.openai.com/v1"},
            {"capabilities", {"vlm", "image"}},
            {"requiresApiKey", true},
            {"zeroBundledWeights", true},
            {"recommendedModels", {"gpt-4o-mini", "gpt-4.1-mini"}},
            {"setupHintEn", "Works with any OpenAI-compatible vLLM, LiteLLM, or private enterprise gateway using your own key."},
            {"setupHintZh", "兼容任意 vLLM、LiteLLM 或私有企业网关 OpenAI 协议接口，密钥仅存本机。"}
        },
        {
            {"id", "local_ollama_vlm"},
            {"nameEn", "Local Ollama VLM"},
            {"nameZh", "本地 Ollama 视觉模型"},
            {"kind", "ollama_local"},
            {"defaultBaseUrl", "http://127.0.0.1:11434"},
            {"capabilities", {"vlm"}},
            {"requiresApiKey", false},
            {"zeroBundledWeights", true},
            {"recommendedModels", {"qwen2.5vl:7b", "llava:13b"}},
            {"setupHintEn", "Run a local Ollama daemon for zero-cost offline visual review and shot note generation."},
            {"setupHintZh", "连接本机 Ollama 服务，实现零成本离线视觉质检与镜头批注辅助。"}
        }
    });
}

} // namespace directstudio
