// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <optional>
#include <string>
#include <vector>

#include <nlohmann/json.hpp>

#include "directstudio/studio_types.hpp"

namespace directstudio {

// === 1. Interactive Story (FMV / Branching Narrative) ===
std::vector<std::string> list_interactive_story_preset_ids();
std::optional<nlohmann::json> make_interactive_story_preset_json(const std::string& preset_id);
nlohmann::json build_interactive_story_from_project(const StudioProject& proj);
nlohmann::json validate_interactive_story_bfs(const nlohmann::json& story);
nlohmann::json simulate_interactive_story(const nlohmann::json& story, const nlohmann::json& choices);
bool export_interactive_story_html(
    const nlohmann::json& story,
    const std::string& out_html_path,
    std::string* err_out = nullptr);

// === 2. Sculta 3D Modeling & Binary glTF 2.0 (.glb) ===
nlohmann::json list_sculta_presets_json();
std::string detect_external_sculta_cli();
bool compile_sculta_pipe_to_glb(
    const std::string& code,
    const std::string& model_name,
    const std::string& out_glb_path,
    int* out_vertex_count = nullptr,
    int* out_tri_count = nullptr,
    size_t* out_bytes = nullptr,
    std::string* err_out = nullptr);
bool inspect_glb_file(
    const std::string& glb_path,
    int* out_vertex_count,
    int* out_tri_count,
    size_t* out_bytes,
    std::string* err_out = nullptr);

// === 3. Multi-Language Localization ===
std::string default_locale_label(const std::string& locale);
nlohmann::json auto_init_locale_entry(
    const StudioProject& proj,
    const std::string& locale,
    const std::string& custom_label = {});
nlohmann::json upsert_locale_in_state(
    const nlohmann::json& current_loc_state,
    const StudioProject& proj,
    const nlohmann::json& args);
nlohmann::json export_localization_srt_files(
    const StudioProject& proj,
    const nlohmann::json& loc_state,
    const std::string& output_dir,
    const std::string& filter_locale = {});

} // namespace directstudio
