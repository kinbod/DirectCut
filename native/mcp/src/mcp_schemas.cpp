// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/mcp_engine.hpp"
#include "directcut/mcp_generated_catalog.hpp"

#include <algorithm>
#include <string_view>
#include <vector>

namespace directcut {

namespace {

const nlohmann::json& build_mcp_tool_schemas() {
    static const nlohmann::json cached = []() {
        nlohmann::json arr = nlohmann::json::array();
        for (const std::string_view raw_json : mcp_ssot::kSsotAllToolDefinitionJsons) {
            arr.push_back(nlohmann::json::parse(raw_json.begin(), raw_json.end()));
        }
        return arr;
    }();
    return cached;
}

} // namespace

const std::string& McpEngine::instructions() {
    static const std::string kInstructions =
        "DirectCut is an AI-native cross-platform video editor where 100% of software capabilities (97 MCP tools) are agent-controllable. Times are in seconds. "
        "Video tracks are V1, V2, ... (V1 is the bottom; higher tracks cover lower ones) and audio tracks are A1, A2, .... "
        "A video with sound is placed as a linked pair: moving, trimming or deleting either moves both. "
        "Placing, moving or trimming a clip, title, shape or solid over another on the same track overwrites what's underneath (and trims/cleans linked audio). "
        "Start with get_workspace_state, get_project and list_media (or call load_demo_media for built-in MiniMax H3 samples). "
        "Use manage_shape for 8 parametric vector Shape clips (rectangle, rounded_rect, circle, ellipse, triangle, star, arrow, capsule), set_clip_motion for 16 symmetric In/Out + 12 periodic Loop animations across all visual clips, manage_transition_clip for independent movable/trimmable transition clips across cuts or standalone clips, and sound_library for 30 built-in CC0 offline AI BGM & SFX assets. "
        "Use set_fx_stack for 44 real-time WGSL visual FX, set_transition & manage_transition_clip for 32 cinematic transitions + 4 open declarative dual-texture WGSL transition packages, list_looks & set_grade for 36 film looks + .cube LUTs, "
        "set_captions for 19 viral caption templates (including borderless cinema_clean) / 5 motions / 3x3 anchors / pill background / bilingual subtitles, manage_keyframes for 9-property cubic Bezier keyframes (exact de Casteljau split), "
        "apply_layout_and_reframe for FlexCrop / BackgroundFill / 8 named split-PiP-grid layouts / Auto-Reframe / exact pixel-slot PiP & circle placement (set_pixel_slot), ffmpeg_filter for native FFmpeg libavfilter video/audio filters, broadcast alimiter, libass subtitle burn-in and controlled CLI graphs, "
        "track_and_safe_zones for 18x32 face-avoiding safe zones & two-level pyramid NCC tracking, "
        "and multicam_edit for 3-tier timecode/clock/audio-NCC sync & reversible live camera switching. "
        "Use add_title and set_title_style for titles including 12 pro text animations across 4 categories (action='list_animations' to inspect presets), "
        "Use script_edit for frame-free timeline.md read/plan/apply editing, transcript_edit for word-level deletion/filler cleanup/silence compression (linked A/V), "
        "verify_export_qa for single-pass export QA (black/freeze/>4.2s static-shot/overexposure/subtitle-Y-jump/silence/clipping + structured repair_patches), view_contact_sheet for labeled 6..108-frame multi-sheet review boards (timeline, asset, or exported file), manage_versions for named/auto snapshots, "
        "organize_media for folders/hidden media/disk watchers, magic_director for offline fast-path & Choreographer V2 DAG cuts, "
        "quick_timeline_ops for loudness leveling/crop_project/reverse_copy/slip, remove_silences for ripple jump-cutting (Silero-VAD ONNX preferred), "
        "get_scopes & get_telemetry for 3-zone color/12-hue video scopes/audio meters/staging ring stats, import_export_captions (.srt/.vtt), "
        "copy_attributes, project_health_check, manage_tabs, manage_shortcuts, model_manager (23 built-in models/bundles & DirectML/CUDA/CPU ExecutionProvider control), app_updater, "
        "manage_masks (6-shape multi-mask SDF booleans & ChromaKey V2), enhance_and_stabilize (LK+RANSAC video stabilization & 2K AI upscaling), "
        "separate_vocals (dual-stem vocals/background mix with Spleeter ONNX / DSP & WAV export), generate_speech (local multilingual Kokoro/Chatterbox/Pocket/SAPI5 TTS & Few-shot voice cloning), "
        "record_voiceover (live mic recording & 8 voice FX + one-click clean), manage_proxies (1/4 All-Intra 4K scrub proxies), "
        "interactive_matte (SlimSAM-77 ONNX / Geodesic point-prompt AI matting with cross-frame point tracking), and manage_fx_packages (12 open declarative WGSL video/transition & FFmpeg audio FX packages + golden-pixel fixtures). "
        "Use batch_edit for atomic multi-step edits, draft_session for speculative diffing, set_ui_state for full live UI preference control, and export (MP4/MOV/AV1/WAV/FCPXML 1.10).";
    return kInstructions;
}

nlohmann::json McpEngine::tool_definitions() {
    return build_mcp_tool_schemas();
}

nlohmann::json McpEngine::jsonrpc_error(const nlohmann::json& id, int code, const std::string& message) {
    return {
        {"jsonrpc", "2.0"},
        {"id", id.is_null() ? nlohmann::json(nullptr) : id},
        {"error", {{"code", code}, {"message", message}}}
    };
}

nlohmann::json McpEngine::tool_failure(const std::string& message) {
    return {
        {"content", nlohmann::json::array({{{"type", "text"}, {"text", message}}})},
        {"isError", true}
    };
}

bool McpEngine::opens_editor(const std::string& method) {
    return method == "tools/call";
}

std::optional<nlohmann::json> McpEngine::handle_handshake(const nlohmann::json& req) {
    static const std::vector<std::string> kVersions = {"2025-06-18", "2025-03-26", "2024-11-05"};
    const nlohmann::json id = req.contains("id") ? req["id"] : nlohmann::json(nullptr);
    const std::string method = req.value("method", "");
    const nlohmann::json params = (req.contains("params") && req["params"].is_object())
        ? req["params"] : nlohmann::json::object();

    auto ok = [&](nlohmann::json result) -> nlohmann::json {
        return {{"jsonrpc", "2.0"}, {"id", id}, {"result", std::move(result)}};
    };

    if (method == "initialize") {
        const std::string asked = params.value("protocolVersion", kVersions[0]);
        const bool supported = std::find(kVersions.begin(), kVersions.end(), asked) != kVersions.end();
        return ok({
            {"protocolVersion", supported ? asked : kVersions[0]},
            {"capabilities", {{"tools", {{"listChanged", false}}}}},
            {"serverInfo", {{"name", "DirectCut"}, {"title", "DirectCut"}, {"version", "1.5.0"}}},
            {"instructions", instructions()}
        });
    }
    if (method == "ping") return ok(nlohmann::json::object());
    if (method == "tools/list") return ok({{"tools", tool_definitions()}});
    if (method == "resources/list") return ok({{"resources", nlohmann::json::array()}});
    if (method == "resources/templates/list") return ok({{"resourceTemplates", nlohmann::json::array()}});
    if (method == "prompts/list") return ok({{"prompts", nlohmann::json::array()}});
    return std::nullopt;
}

} // namespace directcut
