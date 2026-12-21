// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <string>

#include <nlohmann/json.hpp>

#include "directstudio/studio_types.hpp"

namespace directstudio {

// ---------------------------------------------------------------------------
// 1. 8m x 8m 2D Top-Down Blocking Geometry Compiler
// ---------------------------------------------------------------------------

/// Normalizes a partial or full 2D top-down blocking specification (default 8m x 8m stage).
/// Actors contain: id, name, roleTag, x, z, yawDeg, moveToX, moveToZ, gazeTargetId, color.
/// Camera contains: id, label, x, z, yawDeg, focalMm, heightM, fovDeg.
nlohmann::json normalize_blocking_2d_json(const nlohmann::json& raw);

/// Projects 2D blocking actors into the camera coordinate frame, checks frustum visibility
/// and the 180-degree line of action, and compiles positive-only CFG=1.0 English/Chinese prompts.
/// Returns {"ok": true, "promptEn", "promptZh", "actors", "camera", "axis180Ok", ...}.
nlohmann::json compile_2d_blocking_prompt(const nlohmann::json& blocking_raw);

/// Converts bidirectionally between 2D blocking JSON and Stage3D scene JSON.
/// Supported directions: "2d_to_3d" (default) | "3d_to_2d".
nlohmann::json sync_blocking_2d_with_stage3d(
    const nlohmann::json& stage3d_or_blocking,
    const std::string& direction = "2d_to_3d");

// ---------------------------------------------------------------------------
// 2. 12 Classic Film Coverage Plans
// ---------------------------------------------------------------------------

/// Lists the 12 built-in cinematic camera coverage plans.
nlohmann::json list_coverage_plans_json();

/// Appends 3-4 complete StudioShots for the requested coverage plan, fills compiled 2D blocking
/// prompts, cut_to_next links, extra_fields["blocking2d"], extra_fields["coveragePlanId"],
/// and matching StudioCanvasNode/StudioCanvasEdge flow/ref entries.
nlohmann::json apply_coverage_plan_to_project(
    StudioProject& proj,
    const std::string& plan_id,
    const nlohmann::json& options = nlohmann::json::object(),
    std::string* err_out = nullptr);

// ---------------------------------------------------------------------------
// 3. Overnight Batch Hunt & Morning Dailies Report
// ---------------------------------------------------------------------------

/// Plans safe positive-only variant sweeps (variantsPerShot clamped 2..12, default 4)
/// supporting strategies: "seed_sweep" | "lighting_micro" | "camera_micro" | "balanced".
nlohmann::json plan_overnight_hunt_variants(
    const StudioProject& proj,
    const nlohmann::json& args,
    std::string* err_out = nullptr);

/// Evaluates all takes per shot via rank_shot_takes (6D weighted score + CleanStretch)
/// and returns Top-1 / Top-3 recommendations plus a bilingual summaryMarkdown report.
nlohmann::json build_overnight_dailies_report(
    const StudioProject& proj,
    const nlohmann::json& args = nlohmann::json::object());

/// Applies the winning take per shot as active_take_id, writes extra_fields["cleanStretch"],
/// and calls record_pick_and_update_weights (honoring optional args["weightsPath"] to avoid
/// polluting default user rank weights during tests or isolated sessions).
nlohmann::json apply_overnight_dailies_winners(
    StudioProject& proj,
    const nlohmann::json& args = nlohmann::json::object());

// ---------------------------------------------------------------------------
// 4. Website Sizzle Real-Claim Extractor & Storyboard Blueprint Generator
// ---------------------------------------------------------------------------

/// Parses raw HTML or structured fields (productName / tagline / highlights) to extract
/// grounded metadata (<title>, meta description, og:*, theme-color, inline #RRGGBB, h1-h3, li)
/// without fabricating any ungrounded claims.
nlohmann::json analyze_website_sizzle_source(
    const nlohmann::json& args,
    std::string* err_out = nullptr);

/// Builds a 5-act sizzle reel blueprint (durationSec 15..60 default 15, aspect 16:9|9:16|1:1):
/// 01 Hook Headline, 02 Value Prop 1, 03 Value Prop 2, 04 Product Showcase, 05 Brand CTA End Card.
/// Optionally appends shots & canvas flow nodes to `opt_proj`, and returns `timelineSpec`.
nlohmann::json build_sizzle_storyboard_and_timeline_spec(
    StudioProject* opt_proj,
    const nlohmann::json& analysis_or_args,
    std::string* err_out = nullptr);

// ---------------------------------------------------------------------------
// 5. Remote / Cloud Compute Provider Quick Presets
// ---------------------------------------------------------------------------

/// Lists the 5 zero-bundled-weights remote/cloud compute provider quick presets.
nlohmann::json list_provider_presets_json();

} // namespace directstudio
