// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "mcp_internal.hpp"
#include "directcut/mcp_generated_catalog.hpp"
#include "directstudio/directcut_bridge.hpp"
#include "directstudio/studio_audit.hpp"
#include "directstudio/studio_mcp_engine.hpp"
#include "directstudio/tela_runtime.hpp"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <set>
#include <sstream>
#include <unordered_map>
#include <unordered_set>

namespace fs = std::filesystem;

namespace directcut {

using namespace mcp_detail;

namespace {

std::string env_str_bridge(const char* name) {
    const char* v = std::getenv(name);
    return v ? std::string(v) : std::string();
}

bool is_tela_config_disabled_env() {
    const std::string env_p = to_lower(trim_str(env_str_bridge("DIRECTCUT_TELA_CONFIG_PATH")));
    return env_p == "none" || env_p == "disabled" || env_p == "off";
}

fs::path resolve_tela_config_file_path() {
    if (is_tela_config_disabled_env()) return {};
    const std::string cfg = trim_str(directstudio::default_local_tela_config_path());
    return cfg.empty() ? fs::path{} : utf8_to_path(cfg);
}

fs::path resolve_tela_catalog_file_path(const std::string& samples_dir) {
    const std::string env_p = trim_str(env_str_bridge("DIRECTCUT_TELA_CATALOG_PATH"));
    std::error_code ec;
    if (!env_p.empty()) {
        const fs::path ep = utf8_to_path(env_p);
        if (fs::exists(ep, ec)) return ep;
    }
    if (!samples_dir.empty()) {
        fs::path cur = utf8_to_path(samples_dir);
        for (int i = 0; i < 6 && !cur.empty(); ++i) {
            const fs::path cand = cur / "resources" / "engines" / "tela-catalog.json";
            if (fs::exists(cand, ec)) return cand;
            if (!cur.has_parent_path() || cur.parent_path() == cur) break;
            cur = cur.parent_path();
        }
    }
    fs::path cwd = fs::current_path(ec);
    for (int i = 0; i < 7 && !cwd.empty(); ++i) {
        const fs::path cand = cwd / "resources" / "engines" / "tela-catalog.json";
        if (fs::exists(cand, ec)) return cand;
        if (!cwd.has_parent_path() || cwd.parent_path() == cwd) break;
        cwd = cwd.parent_path();
    }
    return {};
}

nlohmann::json read_json_file_or_empty(const fs::path& p) {
    if (p.empty()) return nlohmann::json::object();
    std::error_code ec;
    if (!fs::exists(p, ec) || !fs::is_regular_file(p, ec)) return nlohmann::json::object();
    try {
        std::ifstream ifs(p, std::ios::binary);
        if (!ifs) return nlohmann::json::object();
        auto parsed = nlohmann::json::parse(ifs);
        return parsed.is_object() ? parsed : nlohmann::json::object();
    } catch (...) {
        return nlohmann::json::object();
    }
}

bool write_json_file_atomic(const fs::path& p, const nlohmann::json& j) {
    if (p.empty()) return false;
    std::error_code ec;
    if (p.has_parent_path()) fs::create_directories(p.parent_path(), ec);
    const fs::path tmp = p.parent_path() / (p.filename().wstring() + L".tmp_" + utf8_to_path(generate_uuid().substr(0, 8)).wstring());
    {
        std::ofstream ofs(tmp, std::ios::binary | std::ios::trunc);
        if (!ofs) return false;
        const std::string data = j.dump(2) + "\n";
        ofs.write(data.data(), static_cast<std::streamsize>(data.size()));
        ofs.flush();
        if (!ofs) return false;
    }
    fs::rename(tmp, p, ec);
    if (ec) {
        fs::remove(p, ec);
        ec.clear();
        fs::rename(tmp, p, ec);
    }
    return !ec;
}

struct TelaLocalConfigSummary {
    bool configured = false;
    std::string source = "none";
    std::string tela_exe;
    std::string active_version;
    std::vector<std::string> model_dirs;
    std::string hf_mirror = "official";
    std::string hf_mirror_custom_url;
    std::string proxy_url;
    double agent_confirm_threshold_gb = 5.0;
    std::set<std::string> accepted_licenses;
    nlohmann::json raw = nlohmann::json::object();
};

TelaLocalConfigSummary load_tela_local_config_fast(const std::string& studio_override_exe = "") {
    TelaLocalConfigSummary out;
    if (is_tela_config_disabled_env()) {
        return out;
    }

    const fs::path cfg_path = resolve_tela_config_file_path();
    out.raw = read_json_file_or_empty(cfg_path);
    std::error_code ec;

    if (out.raw.contains("activeVersion") && out.raw["activeVersion"].is_string()) {
        out.active_version = trim_str(out.raw["activeVersion"].get<std::string>());
    }
    if (out.raw.contains("telaExe") && out.raw["telaExe"].is_string()) {
        const std::string exe = trim_str(out.raw["telaExe"].get<std::string>());
        if (!exe.empty() && fs::exists(utf8_to_path(exe), ec)) {
            out.tela_exe = exe;
            out.configured = true;
            out.source = "config";
        }
    }
    if (!out.configured && out.raw.contains("installedVersions") && out.raw["installedVersions"].is_object()) {
        const auto& iv = out.raw["installedVersions"];
        if (!out.active_version.empty() && iv.contains(out.active_version) && iv[out.active_version].is_object()) {
            const std::string exe = trim_str(iv[out.active_version].value("exePath", ""));
            if (!exe.empty() && fs::exists(utf8_to_path(exe), ec)) {
                out.tela_exe = exe;
                out.configured = true;
                out.source = "managed";
            }
        }
    }
    if (out.raw.contains("adoptedTelaExe") && out.raw["adoptedTelaExe"].is_string() && !out.configured) {
        const std::string exe = trim_str(out.raw["adoptedTelaExe"].get<std::string>());
        if (!exe.empty() && fs::exists(utf8_to_path(exe), ec)) {
            out.tela_exe = exe;
            out.configured = true;
            out.source = "adopted";
        }
    }
    if (out.raw.contains("modelDirs") && out.raw["modelDirs"].is_array()) {
        for (const auto& d : out.raw["modelDirs"]) {
            if (d.is_string() && !trim_str(d.get<std::string>()).empty()) {
                out.model_dirs.push_back(trim_str(d.get<std::string>()));
            }
        }
    } else if (out.raw.contains("modelsDir") && out.raw["modelsDir"].is_string() && !trim_str(out.raw["modelsDir"].get<std::string>()).empty()) {
        out.model_dirs.push_back(trim_str(out.raw["modelsDir"].get<std::string>()));
    }
    if (out.raw.contains("network") && out.raw["network"].is_object()) {
        const auto& nw = out.raw["network"];
        if (nw.contains("hfMirror") && nw["hfMirror"].is_string()) out.hf_mirror = nw["hfMirror"].get<std::string>();
        if (nw.contains("hfMirrorCustomUrl") && nw["hfMirrorCustomUrl"].is_string()) out.hf_mirror_custom_url = nw["hfMirrorCustomUrl"].get<std::string>();
        if (nw.contains("proxyUrl") && nw["proxyUrl"].is_string()) out.proxy_url = nw["proxyUrl"].get<std::string>();
    } else {
        if (out.raw.contains("hfMirror") && out.raw["hfMirror"].is_string()) out.hf_mirror = out.raw["hfMirror"].get<std::string>();
        if (out.raw.contains("hfMirrorCustomUrl") && out.raw["hfMirrorCustomUrl"].is_string()) out.hf_mirror_custom_url = out.raw["hfMirrorCustomUrl"].get<std::string>();
        if (out.raw.contains("proxyUrl") && out.raw["proxyUrl"].is_string()) out.proxy_url = out.raw["proxyUrl"].get<std::string>();
    }
    if (out.raw.contains("agentConfirmThresholdGb") && out.raw["agentConfirmThresholdGb"].is_number()) {
        out.agent_confirm_threshold_gb = std::max(0.0, out.raw["agentConfirmThresholdGb"].get<double>());
    }
    if (out.raw.contains("acceptedLicenses") && out.raw["acceptedLicenses"].is_array()) {
        for (const auto& lic : out.raw["acceptedLicenses"]) {
            if (lic.is_string()) out.accepted_licenses.insert(lic.get<std::string>());
        }
    } else if (out.raw.contains("acceptedLicenses") && out.raw["acceptedLicenses"].is_object()) {
        for (auto it = out.raw["acceptedLicenses"].begin(); it != out.raw["acceptedLicenses"].end(); ++it) {
            out.accepted_licenses.insert(it.key());
        }
    }

    if (!out.configured && !studio_override_exe.empty() && fs::exists(utf8_to_path(studio_override_exe), ec)) {
        out.tela_exe = studio_override_exe;
        out.configured = true;
        out.source = "project_config";
    }
    if (!out.configured) {
        const std::string env_exe = trim_str(env_str_bridge("TELA_EXE"));
        if (!env_exe.empty() && fs::exists(utf8_to_path(env_exe), ec)) {
            out.tela_exe = env_exe;
            out.configured = true;
            out.source = "env";
        }
    }
    return out;
}

bool is_tela_configured_for_bridge(const std::string& studio_override_exe) {
    if (is_tela_config_disabled_env()) return false;
    const auto cfg = load_tela_local_config_fast(studio_override_exe);
    if (cfg.configured) return true;
    const std::string resolved = directstudio::resolve_tela_executable(studio_override_exe);
    return !resolved.empty();
}

void throw_engine_not_configured(const std::string& tool_name) {
    const nlohmann::json err = {
        {"code", "ENGINE_NOT_CONFIGURED"},
        {"tool", tool_name},
        {"message", "Tela AI engine is not installed or configured. Call manage_engine(action='status') or open Settings -> AI Engine to install or adopt Tela."},
        {"suggested_tool", "manage_engine"}
    };
    throw ToolError(err.dump());
}

nlohmann::json unwrap_studio_tool_result(const nlohmann::json& ds_res) {
    if (!ds_res.is_object()) {
        throw ToolError("Unexpected studio tool response.");
    }
    if (ds_res.value("isError", false)) {
        std::string msg = "Studio tool failed.";
        if (ds_res.contains("content") && ds_res["content"].is_array() && !ds_res["content"].empty()) {
            const auto& first = ds_res["content"][0];
            if (first.is_object() && first.contains("text") && first["text"].is_string()) {
                msg = first["text"].get<std::string>();
            }
        }
        throw ToolError(msg);
    }
    if (ds_res.contains("content") && ds_res["content"].is_array()) {
        return ds_res["content"];
    }
    return json_content(ds_res);
}

// Convert snake_case keys cleanly to camelCase keys expected by StudioMcpEngine while preserving existing camelCase keys
nlohmann::json normalize_studio_args(const nlohmann::json& raw) {
    if (!raw.is_object()) return nlohmann::json::object();
    static const std::unordered_map<std::string, std::string> kSnakeToCamel = {
        {"shot_id", "shotId"},
        {"shot_ids", "shotIds"},
        {"ordered_shot_ids", "orderedShotIds"},
        {"asset_id", "assetId"},
        {"ref_asset_id", "refAssetId"},
        {"ref_asset_ids", "refAssetIds"},
        {"source_asset_id", "sourceAssetId"},
        {"source_image_path", "sourceImagePath"},
        {"mask_image_path", "maskImagePath"},
        {"first_frame_asset_id", "firstFrameAssetId"},
        {"last_frame_asset_id", "lastFrameAssetId"},
        {"motion_video_asset_id", "motionVideoAssetId"},
        {"motion_video_path", "motionVideoPath"},
        {"motion_engine", "motionEngine"},
        {"motion_strength", "motionStrength"},
        {"motion_end_pct", "motionEndPct"},
        {"motion_audio_mode", "motionAudioMode"},
        {"ref_cache_dna", "refCacheDna"},
        {"video_engine", "videoEngine"},
        {"two_stage_upscaler", "twoStageUpscaler"},
        {"viggle_quant", "viggleQuant"},
        {"viggle_pins", "vigglePins"},
        {"viggle_megapixels", "viggleMegapixels"},
        {"spectral_mode", "spectralMode"},
        {"spectral_schedule", "spectralSchedule"},
        {"step_cache", "stepCache"},
        {"window_blend", "windowBlend"},
        {"ref_tokens_mode", "refTokensMode"},
        {"diff_diffusion", "diffDiffusion"},
        {"scene_tag", "sceneTag"},
        {"cut_to_next", "cutToNext"},
        {"insert_index", "insertIndex"},
        {"audio_prompt", "audioPrompt"},
        {"preferred_tier", "preferredTier"},
        {"aspect_ratio", "aspectRatio"},
        {"duration_sec", "durationSec"},
        {"generate_audio", "generateAudio"},
        {"strict_lint", "strictLint"},
        {"take_id", "takeId"},
        {"left_take_id", "leftTakeId"},
        {"right_take_id", "rightTakeId"},
        {"time_sec", "timeSec"},
        {"out_path", "outPath"},
        {"output_path", "outputPath"},
        {"output_dir", "outputDir"},
        {"input_path", "inputPath"},
        {"vram_budget", "vramBudget"},
        {"reuse_unchanged", "reuseUnchanged"},
        {"force_rerun", "forceRerun"},
        {"dry_run", "dryRun"},
        {"job_id", "jobId"},
        {"timeout_sec", "timeoutSec"},
        {"audit_project", "auditProject"},
        {"auto_sync", "autoSync"},
        {"auto_layout", "autoLayout"},
        {"expected_revision", "expectedRevision"},
        {"add_nodes", "addNodes"},
        {"update_nodes", "updateNodes"},
        {"delete_node_ids", "deleteNodeIds"},
        {"connect_edges", "connectEdges"},
        {"disconnect_edge_ids", "disconnectEdgeIds"},
        {"project_name", "projectName"},
        {"reset_project", "resetProject"},
        {"auto_generate_subtitles", "autoGenerateSubtitles"},
        {"audio_asset_id", "audioAssetId"},
        {"audio_path", "audioPath"},
        {"align_frames_to_audio", "alignFramesToAudio"},
        {"template_id", "templateId"},
        {"template_json", "templateJson"},
        {"preset_id", "presetId"},
        {"camera_id", "cameraId"},
        {"create_new_shot", "createNewShot"},
        {"captured_image_path", "capturedImagePath"},
        {"compiled_prompt", "compiledPrompt"},
        {"sample_id", "sampleId"},
        {"story_text", "storyText"},
        {"reference_video_path", "referenceVideoPath"},
        {"direction_id", "directionId"},
        {"custom_direction", "customDirection"},
        {"shot_count", "shotCount"},
        {"project_path", "projectPath"},
        {"platform_preset", "platformPreset"},
        {"translated_text", "translatedText"},
        {"worker_id", "workerId"},
        {"serve_args", "serveArgs"},
        {"concept_type", "conceptType"},
        {"custom_checkpoint", "customCheckpoint"},
        {"use_skin_lora", "useSkinLora"},
        {"lora_path", "loraPath"},
        {"lora_strength", "loraStrength"},
        {"upscale_tier", "upscaleTier"},
        {"color_fix", "colorFix"},
        {"tile_overlap", "tileOverlap"},
        {"auto_import", "autoImport"},
        {"include_image", "includeImage"},
        {"max_image_width", "maxImageWidth"},
        {"kitty_preview", "kittyPreview"},
        {"kitty_cols", "kittyCols"},
        {"kitty_rows", "kittyRows"},
        {"kitty_scale", "kittyScale"},
        {"show_speaker_prefix", "showSpeakerPrefix"},
        {"srt_path", "srtPath"}
    };

    nlohmann::json out = raw;
    for (auto it = raw.begin(); it != raw.end(); ++it) {
        auto mit = kSnakeToCamel.find(it.key());
        if (mit != kSnakeToCamel.end() && !out.contains(mit->second)) {
            out[mit->second] = it.value();
        }
    }
    if (out.contains("take") && out["take"].is_object()) {
        auto& tk = out["take"];
        if (tk.contains("filePath") && !tk.contains("outputPath")) tk["outputPath"] = tk["filePath"];
        if (tk.contains("output_path") && !tk.contains("outputPath")) tk["outputPath"] = tk["output_path"];
    }
    return out;
}

const directstudio::ShotTake* resolve_shot_take(const directstudio::StudioShot& shot) {
    if (shot.takes.empty()) return nullptr;
    if (shot.active_take_id.has_value() && !shot.active_take_id->empty()) {
        for (const auto& t : shot.takes) {
            if (t.id == *shot.active_take_id) return &t;
        }
    }
    return &shot.takes.back();
}

std::string canonical_generic_path_str(const std::string& raw_path) {
    std::error_code ec;
    const fs::path p = utf8_to_path(raw_path);
    const fs::path c = fs::weakly_canonical(p, ec);
    return path_to_generic_utf8(ec ? p : c);
}

const std::unordered_set<std::string>& studio_unique_tool_set() {
    static const std::unordered_set<std::string> kSet = {
        "get_studio_state",
        "list_assets",
        "import_asset",
        "generate_asset_image",
        "bake_refmod",
        "update_asset",
        "delete_asset",
        "list_shots",
        "add_shot",
        "update_shot",
        "reorder_shots",
        "delete_shots",
        "bind_shot_refs",
        "set_shot_prompt",
        "manage_takes",
        "render_shot_draft",
        "refine_shot",
        "upscale_media",
        "batch_render_shots",
        "get_job_queue",
        "cancel_job",
        "wait_for_jobs",
        "lint_h3_prompt",
        "compare_takes",
        "get_canvas_graph",
        "mutate_canvas_graph",
        "build_drama_workflow",
        "apply_lip_sync",
        "manage_templates",
        "manage_stage3d",
        "adapt_short_drama",
        "manage_interactive_story",
        "manage_sculta_3d",
        "manage_localization",
        "list_recent_projects",
        "manage_tela_workers"
    };
    return kSet;
}

const std::unordered_set<std::string>& pure_studio_lockfree_tool_set() {
    static const std::unordered_set<std::string> kSet = {
        "get_studio_state",
        "list_assets",
        "import_asset",
        "generate_asset_image",
        "bake_refmod",
        "update_asset",
        "delete_asset",
        "list_shots",
        "add_shot",
        "update_shot",
        "reorder_shots",
        "delete_shots",
        "bind_shot_refs",
        "set_shot_prompt",
        "manage_takes",
        "render_shot_draft",
        "refine_shot",
        "upscale_media",
        "batch_render_shots",
        "get_job_queue",
        "cancel_job",
        "wait_for_jobs",
        "lint_h3_prompt",
        "compare_takes",
        "get_canvas_graph",
        "mutate_canvas_graph",
        "build_drama_workflow",
        "apply_lip_sync",
        "manage_templates",
        "manage_stage3d",
        "adapt_short_drama",
        "manage_interactive_story",
        "manage_sculta_3d",
        "manage_localization",
        "list_recent_projects",
        "manage_tela_workers",
        "get_hardware_and_tela_status"
    };
    return kSet;
}

// Exception-safe RAII guard that temporarily unlocks McpEngine::mu_ while running
// pure Studio operations that never touch EditorModel or live project state.
class ScopedMcpUnlock {
public:
    explicit ScopedMcpUnlock(std::unique_lock<std::mutex>*& slot)
        : slot_(slot), saved_(slot) {
        if (saved_ && saved_->owns_lock()) {
            slot_ = nullptr;
            saved_->unlock();
            unlocked_ = true;
        }
    }
    ~ScopedMcpUnlock() {
        if (unlocked_ && saved_) {
            saved_->lock();
            slot_ = saved_;
        }
    }
    ScopedMcpUnlock(const ScopedMcpUnlock&) = delete;
    ScopedMcpUnlock& operator=(const ScopedMcpUnlock&) = delete;
private:
    std::unique_lock<std::mutex>*& slot_;
    std::unique_lock<std::mutex>* saved_;
    bool unlocked_ = false;
};

} // namespace

// ============================================================================
// Lazy Studio Engine Accessors, Grouping Policy & Live Resources
// ============================================================================

void McpEngine::set_default_groups(const std::string& groups_csv) {
    std::lock_guard<std::mutex> lk(mu_);
    default_groups_override_ = trim_str(groups_csv);
}

std::string McpEngine::default_groups() const {
    std::lock_guard<std::mutex> lk(mu_);
    return default_groups_override_;
}

bool McpEngine::is_studio_engine_initialized() const {
    std::lock_guard<std::mutex> ilk(studio_init_mu_);
    return studio_mcp_ != nullptr;
}

directstudio::StudioMcpEngine& McpEngine::ensure_studio_mcp_threadsafe(const std::string& project_file_hint) const {
    std::lock_guard<std::mutex> ilk(studio_init_mu_);
    if (!studio_mcp_) {
        std::string ws;
        if (!project_file_hint.empty()) {
            ws = path_to_generic_utf8(utf8_to_path(project_file_hint).parent_path() / "directstudio_workspace");
        } else {
            ws = path_to_generic_utf8(utf8_to_path(ai_cache_root()) / "StudioWorkspace");
        }
        studio_mcp_ = std::make_unique<directstudio::StudioMcpEngine>(ws);
        // Propagate configured Tela exe/modelsDir if present in tela.json without probing external processes
        const auto cfg = load_tela_local_config_fast();
        if (cfg.configured || !cfg.model_dirs.empty()) {
            studio_mcp_->update_tela_config(
                cfg.configured ? cfg.tela_exe : "",
                cfg.model_dirs.empty() ? "" : cfg.model_dirs[0]
            );
        }
    }
    return *studio_mcp_;
}

directstudio::StudioMcpEngine& McpEngine::ensure_studio_mcp_locked() const {
    return ensure_studio_mcp_threadsafe(project_file_path_);
}

std::string McpEngine::resolve_effective_groups_locked(const std::string& requested_groups) const {
    const std::string req = trim_str(requested_groups);
    if (!req.empty()) return req;
    if (!default_groups_override_.empty()) return default_groups_override_;
    const std::string env_g = trim_str(env_str_bridge("DIRECTCUT_MCP_GROUPS"));
    if (!env_g.empty()) return env_g;
    const auto ui_snap = ui_state_snapshot();
    if (ui_snap.contains("mcp_groups") && ui_snap["mcp_groups"].is_string()) {
        const std::string ui_g = trim_str(ui_snap["mcp_groups"].get<std::string>());
        if (!ui_g.empty()) return ui_g;
    }
    if (edit_only_mode_ || ui_snap.value("edit_only", false)) {
        return "edit,media,export,system";
    }
    const std::string stage = to_lower(ui_snap.value("stage", "edit"));
    const bool in_studio_stage = (stage == "assets" || stage == "compose" || stage == "produce");
    const bool has_studio = studio_mcp_ && studio_mcp_->has_loaded_studio_content();
    const bool has_linked_studio_path = model_.project().studio_project_path.has_value() && !model_.project().studio_project_path->empty();
    if (in_studio_stage || has_studio || has_linked_studio_path) {
        return "all";
    }
    // Check fast local tela.json without launching any external binary
    const auto local_cfg = load_tela_local_config_fast();
    if (local_cfg.configured) {
        return "all";
    }
    return "edit,media,export,system";
}

nlohmann::json McpEngine::read_resource(const std::string& uri) {
    if (nlohmann::json st = read_static_resource(uri); !st.is_null()) {
        return st;
    }

    std::lock_guard<std::mutex> lk(mu_);
    if (uri == "directcut://project/current/state" || uri == "directstudio://project/current/state") {
        const Project& ep = model_.project();
        nlohmann::json edit_summary = {
            {"title", project_title_},
            {"filePath", project_file_path_},
            {"width", ep.width},
            {"height", ep.height},
            {"fps", ep.fps},
            {"durationSec", round3(ep.duration())},
            {"assetCount", ep.assets.size()},
            {"clipCount", ep.clips.size()},
            {"studioProjectPath", ep.studio_project_path.value_or("")}
        };

        nlohmann::json doc = {
            {"version", mcp_ssot::kSsotVersion},
            {"edit", std::move(edit_summary)},
            {"stage", ui_state_snapshot().value("stage", "edit")},
            {"studioLoaded", studio_mcp_ != nullptr}
        };

        if (studio_mcp_) {
            const nlohmann::json ds_res = studio_mcp_->read_resource("directstudio://project/current/state");
            if (ds_res.is_object() && ds_res.contains("text") && ds_res["text"].is_string()) {
                try {
                    const auto ds_json = nlohmann::json::parse(ds_res["text"].get<std::string>());
                    for (auto it = ds_json.begin(); it != ds_json.end(); ++it) {
                        doc[it.key()] = it.value();
                    }
                } catch (...) {}
            }
        } else {
            doc["assetCount"] = 0;
            doc["shotCount"] = 0;
            doc["shots"] = nlohmann::json::array();
            doc["audit"] = {{"ready", true}, {"issues", nlohmann::json::array()}};
        }
        return {
            {"uri", uri},
            {"mimeType", "application/json"},
            {"text", doc.dump(2)}
        };
    }

    if (uri == "directcut://project/current/canvas" || uri == "directstudio://project/current/canvas") {
        if (studio_mcp_) {
            nlohmann::json ds_res = studio_mcp_->read_resource("directstudio://project/current/canvas");
            if (ds_res.is_object()) {
                ds_res["uri"] = uri;
                return ds_res;
            }
        }
        const nlohmann::json empty_doc = {
            {"studioLoaded", false},
            {"projectId", ""},
            {"name", project_title_},
            {"canvas", {{"revision", 0}, {"nodes", nlohmann::json::array()}, {"edges", nlohmann::json::array()}}},
            {"subtitles", nlohmann::json::array()},
            {"shotCount", 0},
            {"assetCount", 0}
        };
        return {
            {"uri", uri},
            {"mimeType", "application/json"},
            {"text", empty_doc.dump(2)}
        };
    }

    return nullptr;
}

// ============================================================================
// Studio Bridge, `studio_shots_to_timeline`, `manage_engine` & Merged Routings
// ============================================================================

std::optional<nlohmann::json> McpEngine::dispatch_studio_bridge_tools_locked(
    const std::string& name,
    const nlohmann::json& args,
    const std::string& client_name,
    DraftSession* draft,
    DispatchResult& meta
) {
    (void)client_name;
    EditorModel& active = draft ? draft->model : model_;

    auto not_in_draft = [&]() {
        if (draft) throw ToolError(name + " isn't available while making a Magic edit.");
    };

    // ---- NEW #135: manage_engine (Headless C++ native implementation) ----
    if (name == "manage_engine") {
        const std::string action = to_lower(trim_str(args.value("action", "status")));
        static const std::unordered_set<std::string> kValidActions = {
            "status", "list_tela_versions", "install_tela", "activate_tela",
            "list_models", "download_models", "cancel_download", "adopt", "set_config"
        };
        if (!kValidActions.count(action)) {
            throw ToolError("action must be status, list_tela_versions, install_tela, activate_tela, list_models, download_models, cancel_download, adopt or set_config.");
        }

        const fs::path cfg_path = resolve_tela_config_file_path();
        const fs::path cat_path = resolve_tela_catalog_file_path(samples_dir_);
        const nlohmann::json catalog = read_json_file_or_empty(cat_path);
        const std::string studio_exe = studio_mcp_ ? studio_mcp_->configured_tela_exe() : "";
        const auto cfg = load_tela_local_config_fast(studio_exe);

        if (action == "status") {
            const bool is_cfg = is_tela_configured_for_bridge(studio_exe);
            std::string resolved_exe = cfg.tela_exe;
            if (resolved_exe.empty() && is_cfg && !is_tela_config_disabled_env()) {
                resolved_exe = directstudio::resolve_tela_executable(studio_exe);
            }
            nlohmann::json resp = {
                {"ok", true},
                {"action", "status"},
                {"configured", is_cfg},
                {"source", is_cfg ? (cfg.configured ? cfg.source : "path") : "none"},
                {"tela_exe", resolved_exe},
                {"active_version", cfg.active_version},
                {"model_dirs", cfg.model_dirs},
                {"hf_mirror", cfg.hf_mirror},
                {"hf_mirror_custom_url", cfg.hf_mirror_custom_url},
                {"proxy_url", cfg.proxy_url},
                {"agent_confirm_threshold_gb", cfg.agent_confirm_threshold_gb},
                {"accepted_licenses", std::vector<std::string>(cfg.accepted_licenses.begin(), cfg.accepted_licenses.end())},
                {"config_path", cfg_path.empty() ? "" : path_to_generic_utf8(cfg_path)},
                {"catalog_path", cat_path.empty() ? "" : path_to_generic_utf8(cat_path)},
                {"mode", "headless"}
            };
            if (!is_cfg) {
                resp["code"] = "ENGINE_NOT_CONFIGURED";
                resp["hint"] = "Install Tela via Settings -> AI Engine or adopt a local tela.exe with manage_engine(action='adopt', tela_exe_path='...').";
            }
            const bool want_doctor = args.value("run_doctor", false);
            const bool studio_ready = is_studio_engine_initialized();
            if (want_doctor || studio_ready) {
                const std::string pfp_hint = project_file_path_;
                nlohmann::json dr_json;
                bool dr_ok = false;
                auto run_probe = [&]() {
                    auto& sm = ensure_studio_mcp_threadsafe(pfp_hint);
                    if (is_cfg && !resolved_exe.empty()) sm.update_tela_config(resolved_exe, "");
                    const nlohmann::json dr = sm.call_tool("get_hardware_and_tela_status", nlohmann::json::object());
                    if (!dr.value("isError", false) && dr.contains("content") && dr["content"].is_array() && !dr["content"].empty()) {
                        dr_json = nlohmann::json::parse(dr["content"][0].value("text", "{}"));
                        dr_ok = dr_json.is_object();
                    }
                };
                try {
                    if (draft == nullptr) {
                        ScopedMcpUnlock unlk(active_mu_lock_);
                        run_probe();
                    } else {
                        run_probe();
                    }
                } catch (...) {
                    dr_ok = false;
                }
                if (dr_ok) {
                    if (want_doctor) {
                        resp["doctor"] = dr_json;
                    }
                    // Merge rich hardware/model capabilities at top level for both CLI and alias callers
                    for (const char* k : {"gpu", "imageModels", "upscalerModels", "videoCapabilities", "discoveredCheckpoints", "discoveredLoras", "workers"}) {
                        if (dr_json.contains(k)) {
                            resp[k] = dr_json[k];
                        }
                    }
                } else if (want_doctor) {
                    resp["doctor"] = {{"ok", false}, {"note", "tela doctor probe failed"}};
                }
            }
            return json_content(resp);
        }

        if (action == "list_tela_versions") {
            const nlohmann::json versions =
                (catalog.contains("telaReleases") && catalog["telaReleases"].is_array())
                    ? catalog["telaReleases"]
                    : ((catalog.contains("telaVersions") && catalog["telaVersions"].is_array())
                           ? catalog["telaVersions"]
                           : nlohmann::json::array());
            return json_content({
                {"ok", true},
                {"action", "list_tela_versions"},
                {"active_version", cfg.active_version},
                {"count", versions.size()},
                {"versions", versions},
                {"catalog_version", catalog.value("catalogVersion", "")}
            });
        }

        if (action == "list_models") {
            const nlohmann::json packs = (catalog.contains("modelPacks") && catalog["modelPacks"].is_array())
                ? catalog["modelPacks"] : nlohmann::json::array();
            const nlohmann::json presets = catalog.contains("presets")
                ? catalog["presets"] : nlohmann::json::array();
            nlohmann::json enriched = nlohmann::json::array();
            for (const auto& pk : packs) {
                if (!pk.is_object()) continue;
                nlohmann::json item = pk;
                std::string lic_id;
                if (pk.contains("license") && pk["license"].is_object()) {
                    lic_id = pk["license"].value("id", "");
                } else if (pk.contains("licenseId") && pk["licenseId"].is_string()) {
                    lic_id = pk["licenseId"].get<std::string>();
                } else if (pk.contains("license") && pk["license"].is_string()) {
                    lic_id = pk["license"].get<std::string>();
                }
                item["license_accepted"] = lic_id.empty() || cfg.accepted_licenses.count(lic_id) > 0;
                enriched.push_back(std::move(item));
            }
            return json_content({
                {"ok", true},
                {"action", "list_models"},
                {"model_dirs", cfg.model_dirs},
                {"agent_confirm_threshold_gb", cfg.agent_confirm_threshold_gb},
                {"count", enriched.size()},
                {"model_packs", std::move(enriched)},
                {"presets", presets}
            });
        }

        if (action == "adopt") {
            not_in_draft();
            const std::string tela_p = trim_str(args.value("tela_exe_path", args.value("telaExePath", "")));
            const std::string mdir_p = trim_str(args.value("model_dir", args.value("modelDir", "")));
            if (tela_p.empty() && mdir_p.empty()) {
                throw ToolError("adopt requires tela_exe_path and/or model_dir.");
            }
            std::error_code ec;
            nlohmann::json next_raw = cfg.raw.is_object() ? cfg.raw : nlohmann::json::object();
            std::string adopted_exe;
            std::string adopted_dir;
            if (!tela_p.empty()) {
                const fs::path tp = utf8_to_path(tela_p);
                if (!fs::exists(tp, ec) || !fs::is_regular_file(tp, ec)) {
                    throw ToolError("tela_exe_path does not exist: " + tela_p);
                }
                adopted_exe = path_to_generic_utf8(fs::weakly_canonical(tp, ec));
                next_raw["telaExe"] = adopted_exe;
                next_raw["adoptedTelaExe"] = adopted_exe;
            }
            if (!mdir_p.empty()) {
                const fs::path dp = utf8_to_path(mdir_p);
                if (!fs::exists(dp, ec) || !fs::is_directory(dp, ec)) {
                    throw ToolError("model_dir does not exist or is not a directory: " + mdir_p);
                }
                adopted_dir = path_to_generic_utf8(fs::weakly_canonical(dp, ec));
                nlohmann::json dirs = (next_raw.contains("modelDirs") && next_raw["modelDirs"].is_array())
                    ? next_raw["modelDirs"] : nlohmann::json::array();
                bool exists = false;
                for (const auto& d : dirs) if (d.is_string() && d.get<std::string>() == adopted_dir) exists = true;
                if (!exists) dirs.push_back(adopted_dir);
                next_raw["modelDirs"] = dirs;
                next_raw["modelsDir"] = adopted_dir;
            }
            if (!cfg_path.empty()) {
                write_json_file_atomic(cfg_path, next_raw);
            }
            if (studio_mcp_) {
                studio_mcp_->update_tela_config(adopted_exe, adopted_dir);
            }
            return json_content({
                {"ok", true},
                {"action", "adopt"},
                {"tela_exe", adopted_exe},
                {"model_dir", adopted_dir},
                {"configured", !adopted_exe.empty() || cfg.configured}
            });
        }

        if (action == "set_config") {
            not_in_draft();
            nlohmann::json next_raw = cfg.raw.is_object() ? cfg.raw : nlohmann::json::object();
            nlohmann::json applied = nlohmann::json::object();
            if (args.contains("hf_mirror") && args["hf_mirror"].is_string()) {
                const std::string m = to_lower(trim_str(args["hf_mirror"].get<std::string>()));
                if (m != "official" && m != "hf-mirror" && m != "custom") {
                    throw ToolError("hf_mirror must be official, hf-mirror, or custom.");
                }
                next_raw["network"]["hfMirror"] = m;
                next_raw["hfMirror"] = m;
                applied["hf_mirror"] = m;
            }
            if (args.contains("hf_mirror_custom_url") && args["hf_mirror_custom_url"].is_string()) {
                const std::string u = trim_str(args["hf_mirror_custom_url"].get<std::string>());
                next_raw["network"]["hfMirrorCustomUrl"] = u;
                next_raw["hfMirrorCustomUrl"] = u;
                applied["hf_mirror_custom_url"] = u;
            }
            if (args.contains("proxy_url") && args["proxy_url"].is_string()) {
                const std::string u = trim_str(args["proxy_url"].get<std::string>());
                next_raw["network"]["proxyUrl"] = u;
                next_raw["proxyUrl"] = u;
                applied["proxy_url"] = u;
            }
            if (args.contains("hf_token") && args["hf_token"].is_string()) {
                const std::string tok = trim_str(args["hf_token"].get<std::string>());
                next_raw["network"]["hfTokenConfigured"] = !tok.empty();
                applied["hf_token_configured"] = !tok.empty();
            }
            if (auto th = opt_num(args, "agent_confirm_threshold_gb")) {
                const double clamped = std::clamp(*th, 0.0, 500.0);
                next_raw["agentConfirmThresholdGb"] = clamped;
                applied["agent_confirm_threshold_gb"] = clamped;
            }
            if (args.contains("model_dirs") && args["model_dirs"].is_array()) {
                nlohmann::json dirs = nlohmann::json::array();
                for (const auto& d : args["model_dirs"]) {
                    if (d.is_string() && !trim_str(d.get<std::string>()).empty()) {
                        dirs.push_back(trim_str(d.get<std::string>()));
                    }
                }
                next_raw["modelDirs"] = dirs;
                if (!dirs.empty()) next_raw["modelsDir"] = dirs[0];
                applied["model_dirs"] = dirs;
            } else if (args.contains("model_dir") && args["model_dir"].is_string()) {
                const std::string d = trim_str(args["model_dir"].get<std::string>());
                if (!d.empty()) {
                    next_raw["modelDirs"] = nlohmann::json::array({d});
                    next_raw["modelsDir"] = d;
                    applied["model_dir"] = d;
                }
            }
            if (applied.empty()) {
                throw ToolError("Provide at least one config field for set_config.");
            }
            if (!cfg_path.empty()) {
                write_json_file_atomic(cfg_path, next_raw);
            }
            return json_content({
                {"ok", true},
                {"action", "set_config"},
                {"applied", std::move(applied)},
                {"config_path", cfg_path.empty() ? "" : path_to_generic_utf8(cfg_path)}
            });
        }

        if (action == "activate_tela") {
            not_in_draft();
            const std::string ver = trim_str(args.value("version", ""));
            if (ver.empty()) throw ToolError("version is required for activate_tela.");
            if (cfg.raw.contains("installedVersions") && cfg.raw["installedVersions"].is_object() &&
                cfg.raw["installedVersions"].contains(ver)) {
                nlohmann::json next_raw = cfg.raw;
                next_raw["activeVersion"] = ver;
                const std::string exe = next_raw["installedVersions"][ver].value("exePath", "");
                if (!exe.empty()) next_raw["telaExe"] = exe;
                if (!cfg_path.empty()) write_json_file_atomic(cfg_path, next_raw);
                if (studio_mcp_ && !exe.empty()) studio_mcp_->update_tela_config(exe, "");
                return json_content({{"ok", true}, {"action", "activate_tela"}, {"active_version", ver}, {"tela_exe", exe}});
            }
            throw ToolError("Tela version '" + ver + "' is not installed locally.");
        }

        if (action == "cancel_download") {
            return json_content({
                {"ok", true},
                {"action", "cancel_download"},
                {"task_id", trim_str(args.value("task_id", ""))},
                {"canceled", 0},
                {"mode", "headless"}
            });
        }

        // install_tela / download_models: enforce mandatory user-confirmation gate (> thresholdGb or unaccepted license)
        if (action == "install_tela" || action == "download_models") {
            not_in_draft();
            double total_bytes = 0.0;
            nlohmann::json licenses_to_accept = nlohmann::json::array();
            std::set<std::string> seen_lics;
            nlohmann::json target_ids = nlohmann::json::array();

            if (action == "install_tela") {
                const std::string ver = trim_str(args.value("version", ""));
                const nlohmann::json versions =
                    (catalog.contains("telaReleases") && catalog["telaReleases"].is_array())
                        ? catalog["telaReleases"]
                        : ((catalog.contains("telaVersions") && catalog["telaVersions"].is_array())
                               ? catalog["telaVersions"]
                               : nlohmann::json::array());
                const nlohmann::json* picked = nullptr;
                for (const auto& v : versions) {
                    if (!v.is_object()) continue;
                    if (ver.empty() && v.value("recommended", false)) { picked = &v; break; }
                    if (!ver.empty() && (v.value("version", "") == ver || v.value("tag", "") == ver)) { picked = &v; break; }
                }
                if (!picked && !versions.empty() && ver.empty()) picked = &versions[0];
                if (!picked) throw ToolError("Unknown Tela version: " + ver);
                total_bytes = picked->value("approxBytes", 0.0);
                if (total_bytes <= 0.0 && picked->contains("assets") && (*picked)["assets"].is_object()) {
                    const auto& assets = (*picked)["assets"];
                    if (assets.contains("cu128") && assets["cu128"].is_object()) {
                        total_bytes = assets["cu128"].value("approxBytes", 600000000.0);
                    } else if (!assets.empty() && assets.begin().value().is_object()) {
                        total_bytes = assets.begin().value().value("approxBytes", 600000000.0);
                    }
                }
                if (total_bytes <= 0.0) total_bytes = 600000000.0;
                target_ids.push_back(picked->value("version", ver));
                std::string lic_id;
                std::string lic_name;
                std::string lic_url;
                if (picked->contains("license") && (*picked)["license"].is_object()) {
                    lic_id = (*picked)["license"].value("id", "");
                    lic_name = (*picked)["license"].value("name", lic_id);
                    lic_url = (*picked)["license"].value("url", "");
                } else if (catalog.contains("telaLicense") && catalog["telaLicense"].is_object()) {
                    lic_id = catalog["telaLicense"].value("id", "");
                    lic_name = catalog["telaLicense"].value("name", lic_id);
                    lic_url = catalog["telaLicense"].value("url", "");
                }
                if (!lic_id.empty() && !cfg.accepted_licenses.count(lic_id)) {
                    licenses_to_accept.push_back({{"id", lic_id}, {"name", lic_name}, {"url", lic_url}});
                }
            } else {
                std::vector<std::string> req_packs;
                if (args.contains("pack_ids") && args["pack_ids"].is_array()) {
                    for (const auto& id : args["pack_ids"]) {
                        if (id.is_string() && !trim_str(id.get<std::string>()).empty()) {
                            req_packs.push_back(trim_str(id.get<std::string>()));
                        }
                    }
                }
                const std::string preset = to_lower(trim_str(args.value("preset", "")));
                if (req_packs.empty() && !preset.empty() && catalog.contains("presets")) {
                    const auto& prs = catalog["presets"];
                    if (prs.is_array()) {
                        for (const auto& pr : prs) {
                            if (pr.is_object() && to_lower(pr.value("id", "")) == preset &&
                                pr.contains("packIds") && pr["packIds"].is_array()) {
                                for (const auto& id : pr["packIds"]) {
                                    if (id.is_string()) req_packs.push_back(id.get<std::string>());
                                }
                                break;
                            }
                        }
                    } else if (prs.is_object() && prs.contains(preset)) {
                        const auto& pr = prs[preset];
                        const nlohmann::json& p_arr = pr.is_object() && pr.contains("packIds") ? pr["packIds"] : pr;
                        if (p_arr.is_array()) {
                            for (const auto& id : p_arr) {
                                if (id.is_string()) req_packs.push_back(id.get<std::string>());
                            }
                        }
                    }
                }
                if (req_packs.empty()) {
                    throw ToolError("download_models requires pack_ids or preset (minimal | standard | full | upscale).");
                }
                const nlohmann::json packs = (catalog.contains("modelPacks") && catalog["modelPacks"].is_array())
                    ? catalog["modelPacks"] : nlohmann::json::array();
                for (const auto& pid : req_packs) {
                    bool found = false;
                    for (const auto& pk : packs) {
                        if (!pk.is_object() || pk.value("id", "") != pid) continue;
                        found = true;
                        target_ids.push_back(pid);
                        double pack_bytes = pk.value("approxBytes", 0.0);
                        if (pack_bytes <= 0.0 && pk.contains("variants") && pk["variants"].is_object()) {
                            const std::string def_v = pk.value("defaultVariant", "");
                            const nlohmann::json* vobj = nullptr;
                            if (!def_v.empty() && pk["variants"].contains(def_v) && pk["variants"][def_v].is_object()) {
                                vobj = &pk["variants"][def_v];
                            } else if (!pk["variants"].empty() && pk["variants"].begin().value().is_object()) {
                                vobj = &pk["variants"].begin().value();
                            }
                            if (vobj && vobj->contains("files") && (*vobj)["files"].is_array()) {
                                for (const auto& f : (*vobj)["files"]) {
                                    if (f.is_object() && f.value("required", true)) {
                                        pack_bytes += f.value("approxBytes", f.value("sizeBytes", 0.0));
                                    }
                                }
                            }
                        }
                        if (pack_bytes <= 0.0 && pk.contains("files") && pk["files"].is_array()) {
                            for (const auto& f : pk["files"]) {
                                if (f.is_object()) pack_bytes += f.value("approxBytes", f.value("sizeBytes", 0.0));
                            }
                        }
                        if (pack_bytes <= 0.0 && pk.contains("sizeGb") && pk["sizeGb"].is_number()) {
                            pack_bytes = pk["sizeGb"].get<double>() * 1e9;
                        }
                        total_bytes += pack_bytes;
                        std::string lic_id;
                        std::string lic_name;
                        std::string lic_url;
                        if (pk.contains("license") && pk["license"].is_object()) {
                            lic_id = pk["license"].value("id", "");
                            lic_name = pk["license"].value("name", lic_id);
                            lic_url = pk["license"].value("url", "");
                        } else {
                            lic_id = pk.value("licenseId", pk.value("license", ""));
                            lic_name = pk.value("licenseName", lic_id);
                            lic_url = pk.value("licenseUrl", "");
                        }
                        if (!lic_id.empty() && !cfg.accepted_licenses.count(lic_id) && !seen_lics.count(lic_id)) {
                            seen_lics.insert(lic_id);
                            licenses_to_accept.push_back({
                                {"id", lic_id},
                                {"name", lic_name},
                                {"url", lic_url},
                                {"pack_id", pid}
                            });
                        }
                        break;
                    }
                    if (!found) throw ToolError("Unknown model pack id: " + pid);
                }
            }

            const double total_gb = std::round((total_bytes / 1e9) * 100.0) / 100.0;
            const bool exceeds_threshold = total_gb > cfg.agent_confirm_threshold_gb;
            const bool needs_license = !licenses_to_accept.empty();

            if (exceeds_threshold || needs_license) {
                nlohmann::json reasons = nlohmann::json::array();
                if (exceeds_threshold) reasons.push_back("EXCEEDS_SIZE_THRESHOLD");
                if (needs_license) reasons.push_back("LICENSE_ACCEPTANCE_REQUIRED");
                const std::string primary_reason = exceeds_threshold && needs_license
                    ? "EXCEEDS_SIZE_THRESHOLD_AND_LICENSE_REQUIRED"
                    : (exceeds_threshold ? "EXCEEDS_SIZE_THRESHOLD" : "LICENSE_ACCEPTANCE_REQUIRED");
                return json_content({
                    {"ok", true},
                    {"action", action},
                    {"status", "PENDING_USER_CONFIRMATION"},
                    {"confirmation_id", "confirm_" + generate_uuid().substr(0, 12)},
                    {"reason", primary_reason},
                    {"reasons", std::move(reasons)},
                    {"targets", std::move(target_ids)},
                    {"total_download_gb", total_gb},
                    {"threshold_gb", cfg.agent_confirm_threshold_gb},
                    {"licenses_to_accept", std::move(licenses_to_accept)},
                    {"ui_prompt_dispatched", false},
                    {"message", "Download requires explicit user confirmation (size threshold or third-party license acceptance). Open Settings -> AI Engine in DirectCut Desktop to review and approve."}
                });
            }

            return json_content({
                {"ok", false},
                {"action", action},
                {"status", "REQUIRES_DESKTOP_DOWNLOADER"},
                {"targets", std::move(target_ids)},
                {"total_download_gb", total_gb},
                {"threshold_gb", cfg.agent_confirm_threshold_gb},
                {"message", "Headless CLI does not perform background downloads; run via DirectCut Desktop HTTP MCP or adopt an existing installation with manage_engine(action='adopt')."}
            });
        }
    }

    // ---- NEW #134: studio_shots_to_timeline (In-process Studio -> Edit Timeline Bridge) ----
    if (name == "studio_shots_to_timeline") {
        const std::string action = to_lower(trim_str(args.value("action", "append")));
        if (action != "append" && action != "insert" && action != "replace_outdated" && action != "sync_status") {
            throw ToolError("action must be append, insert, replace_outdated or sync_status.");
        }

        auto& sm = ensure_studio_mcp_locked();
        const directstudio::StudioProject sproj = sm.snapshot_project();
        const std::string studio_path = sm.project_file_path();

        std::unordered_map<std::string, const directstudio::StudioShot*> shot_by_id;
        for (const auto& s : sproj.shots) shot_by_id[s.id] = &s;

        std::vector<std::string> filter_ids;
        std::unordered_set<std::string> filter_set;
        if (args.contains("shot_ids") && args["shot_ids"].is_array()) {
            for (const auto& v : args["shot_ids"]) {
                if (v.is_string() && !trim_str(v.get<std::string>()).empty()) {
                    const std::string sid = trim_str(v.get<std::string>());
                    filter_ids.push_back(sid);
                    filter_set.insert(sid);
                }
            }
        }

        if (action == "sync_status") {
            const Project& cur_p = active.project();
            int synced = 0;
            int outdated = 0;
            int missing = 0;
            nlohmann::json items = nlohmann::json::array();
            for (const auto& c : cur_p.clips) {
                if (!c.studio_shot_id.has_value() || c.studio_shot_id->empty()) continue;
                if (c.kind == ClipKind::Audio) continue; // Count per visual shot clip
                if (!filter_set.empty() && !filter_set.count(*c.studio_shot_id)) continue;

                const std::string sid = *c.studio_shot_id;
                const std::string tl_tid = c.studio_take_id.value_or("");
                auto sit = shot_by_id.find(sid);
                std::string st = "missing_shot";
                std::string active_tid;
                std::string code;
                if (sit != shot_by_id.end()) {
                    code = sit->second->code;
                    const auto* tk = resolve_shot_take(*sit->second);
                    if (!tk) {
                        st = "no_take";
                        ++missing;
                    } else {
                        active_tid = tk->id;
                        if (active_tid == tl_tid) {
                            st = "synced";
                            ++synced;
                        } else {
                            st = "outdated";
                            ++outdated;
                        }
                    }
                } else {
                    ++missing;
                }
                items.push_back({
                    {"clip_id", c.id},
                    {"shot_id", sid},
                    {"shot_code", code},
                    {"timeline_take_id", tl_tid},
                    {"studio_active_take_id", active_tid},
                    {"status", st}
                });
            }
            return json_content({
                {"ok", true},
                {"action", "sync_status"},
                {"studio_project_path", cur_p.studio_project_path.value_or(studio_path)},
                {"total_linked_clips", items.size()},
                {"synced_count", synced},
                {"outdated_count", outdated},
                {"missing_in_studio_count", missing},
                {"items", std::move(items)}
            });
        }

        if (action == "replace_outdated") {
            // Collect replacements outside mutate first (probing media files before taking mutation snapshot)
            struct ReplacementPlan {
                std::string clip_id;
                std::string shot_id;
                std::string old_take_id;
                std::string new_take_id;
                std::string canon_path;
                MediaAsset probed_asset;
                bool clamped_duration = false;
                double original_duration = 0.0;
                double final_duration = 0.0;
            };
            std::vector<ReplacementPlan> plans;
            int skipped = 0;
            const Project& cur_p = active.project();
            std::error_code ec;

            for (const auto& c : cur_p.clips) {
                if (!c.studio_shot_id.has_value() || c.studio_shot_id->empty()) continue;
                if (c.kind == ClipKind::Audio) continue;
                if (!filter_set.empty() && !filter_set.count(*c.studio_shot_id)) continue;

                auto sit = shot_by_id.find(*c.studio_shot_id);
                if (sit == shot_by_id.end()) { ++skipped; continue; }
                const auto* tk = resolve_shot_take(*sit->second);
                if (!tk || tk->output_path.empty()) { ++skipped; continue; }
                if (c.studio_take_id.has_value() && *c.studio_take_id == tk->id) { ++skipped; continue; }
                if (!fs::exists(utf8_to_path(tk->output_path), ec)) { ++skipped; continue; }

                const std::string cpath = canonical_generic_path_str(tk->output_path);
                const auto pr = probe_media_file(cpath);
                MediaAsset ma;
                if (pr.ok) {
                    ma = pr.asset;
                } else {
                    ma.id = generate_uuid();
                    ma.name = path_to_utf8(utf8_to_path(cpath).filename());
                    ma.path = cpath;
                    ma.kind = MediaKind::Video;
                    ma.duration = tk->duration_sec > 0.05 ? tk->duration_sec
                        : (static_cast<double>(std::max(1, sit->second->frames)) / std::max(1.0, sit->second->fps));
                    ma.width = sit->second->width > 0 ? sit->second->width : 1920;
                    ma.height = sit->second->height > 0 ? sit->second->height : 1080;
                    ma.fps = sit->second->fps > 0.0 ? sit->second->fps : 24.0;
                    ma.has_audio = tk->has_audio;
                }
                plans.push_back({c.id, *c.studio_shot_id, c.studio_take_id.value_or(""), tk->id, cpath, std::move(ma), false, c.duration, c.duration});
            }

            if (!plans.empty()) {
                const bool changed = active.mutate([&](Project& q) {
                    if (!studio_path.empty()) q.studio_project_path = studio_path;
                    for (auto& pl : plans) {
                        std::string aid;
                        for (const auto& existing : q.assets) {
                            if (canonical_generic_path_str(existing.path) == pl.canon_path) {
                                aid = existing.id;
                                break;
                            }
                        }
                        if (aid.empty()) {
                            aid = pl.probed_asset.id.empty() ? generate_uuid() : pl.probed_asset.id;
                            pl.probed_asset.id = aid;
                            pl.probed_asset.path = pl.canon_path;
                            q.assets.push_back(pl.probed_asset);
                        }

                        Clip* vc = q.find_clip_mut(pl.clip_id);
                        if (!vc) continue;
                        vc->asset_id = aid;
                        vc->studio_take_id = pl.new_take_id;

                        // Clamp duration / source_start safely if new take is shorter while preserving effects/keyframes/start
                        const double new_media_dur = pl.probed_asset.duration;
                        if (vc->kind != ClipKind::Image && new_media_dur > 0.05) {
                            const double eff_spd = std::max(0.05, std::abs(vc->speed));
                            if (vc->source_start >= new_media_dur - 0.04) {
                                vc->source_start = 0.0;
                            }
                            const double max_tl_dur = std::max(0.04, (new_media_dur - vc->source_start) / eff_spd);
                            if (vc->duration > max_tl_dur + 1e-6) {
                                vc->duration = max_tl_dur;
                                pl.clamped_duration = true;
                            }
                        }
                        pl.final_duration = vc->duration;

                        // Update linked audio clip in tandem
                        if (vc->link_id.has_value()) {
                            for (auto& oc : q.clips) {
                                if (oc.id != vc->id && oc.link_id == vc->link_id) {
                                    oc.asset_id = aid;
                                    oc.studio_take_id = pl.new_take_id;
                                    oc.source_start = vc->source_start;
                                    oc.duration = vc->duration;
                                }
                            }
                        }
                    }
                });
                if (changed && !draft) meta.live_project_mutated = true;
            }

            nlohmann::json rep_arr = nlohmann::json::array();
            for (const auto& pl : plans) {
                rep_arr.push_back({
                    {"clip_id", pl.clip_id},
                    {"shot_id", pl.shot_id},
                    {"old_take_id", pl.old_take_id},
                    {"new_take_id", pl.new_take_id},
                    {"clamped_duration", pl.clamped_duration},
                    {"original_duration", round3(pl.original_duration)},
                    {"final_duration", round3(pl.final_duration)}
                });
            }
            return json_content({
                {"ok", true},
                {"action", "replace_outdated"},
                {"replaced_count", plans.size()},
                {"skipped_count", skipped},
                {"replaced", std::move(rep_arr)}
            });
        }

        // action == "append" or "insert"
        std::vector<const directstudio::StudioShot*> ordered_shots;
        if (!filter_ids.empty()) {
            for (const auto& sid : filter_ids) {
                auto it = shot_by_id.find(sid);
                if (it == shot_by_id.end()) throw ToolError("Unknown studio shot_id: " + sid);
                ordered_shots.push_back(it->second);
            }
        } else {
            for (const auto& s : sproj.shots) ordered_shots.push_back(&s);
        }

        struct ShotPlacementPlan {
            const directstudio::StudioShot* shot = nullptr;
            const directstudio::ShotTake* take = nullptr;
            std::string canon_path;
            MediaAsset probed_asset;
            double duration = 0.0;
        };
        std::vector<ShotPlacementPlan> placements;
        std::error_code ec;
        for (const auto* s : ordered_shots) {
            const auto* tk = resolve_shot_take(*s);
            if (!tk || tk->output_path.empty()) continue;
            if (!fs::exists(utf8_to_path(tk->output_path), ec)) continue;
            const std::string cpath = canonical_generic_path_str(tk->output_path);
            const auto pr = probe_media_file(cpath);
            MediaAsset ma;
            if (pr.ok) {
                ma = pr.asset;
            } else {
                const std::string ext = to_lower(utf8_to_path(cpath).extension().string());
                const bool is_img = (ext == ".png" || ext == ".jpg" || ext == ".jpeg" || ext == ".webp" || ext == ".bmp");
                ma.id = generate_uuid();
                ma.name = path_to_utf8(utf8_to_path(cpath).filename());
                ma.path = cpath;
                ma.kind = is_img ? MediaKind::Image : MediaKind::Video;
                ma.duration = tk->duration_sec > 0.05 ? tk->duration_sec
                    : (static_cast<double>(std::max(1, s->frames)) / std::max(1.0, s->fps));
                ma.width = s->width > 0 ? s->width : 1920;
                ma.height = s->height > 0 ? s->height : 1080;
                ma.fps = s->fps > 0.0 ? s->fps : 24.0;
                ma.has_audio = !is_img && tk->has_audio;
            }
            double dur = (ma.kind == MediaKind::Image)
                ? (tk->duration_sec > 0.05 ? tk->duration_sec : (static_cast<double>(std::max(1, s->frames)) / std::max(1.0, s->fps)))
                : (ma.duration > 0.05 ? ma.duration : (tk->duration_sec > 0.05 ? tk->duration_sec : 3.0));
            dur = std::max(0.1, dur);
            placements.push_back({s, tk, cpath, std::move(ma), dur});
        }

        if (placements.empty()) {
            throw ToolError("No storyboard shots with existing rendered takes found to send to timeline.");
        }

        const std::string vtrack_req = to_upper(trim_str(args.value("video_track", "V1")));
        const std::string atrack_req = to_upper(trim_str(args.value("audio_track", "A1")));
        const bool add_markers = args.value("add_markers", true);
        const bool sync_subtitles = args.value("sync_subtitles", false);

        auto parse_track_index = [](const std::string& label, char prefix) -> int {
            if (label.size() >= 2 && label[0] == prefix) {
                try {
                    const int n = std::stoi(label.substr(1));
                    if (n >= 1 && n <= 32) return n - 1;
                } catch (...) {}
            }
            return 0;
        };
        const int v_idx = parse_track_index(vtrack_req, 'V');
        const int a_idx = parse_track_index(atrack_req, 'A');

        double batch_start = 0.0;
        double batch_end = 0.0;
        int placed_v = 0;
        int placed_a = 0;
        int markers_added = 0;
        int subs_synced = 0;
        std::vector<std::string> created_clip_ids;
        const std::string effective_studio_path = !studio_path.empty()
            ? studio_path
            : (!sproj.id.empty() ? ("studio://" + sproj.id) : "");

        const bool changed = active.mutate([&](Project& q) {
            while (static_cast<int>(q.video_tracks.size()) <= v_idx) {
                Track nt;
                nt.id = generate_uuid();
                nt.kind = TrackKind::Video;
                q.video_tracks.push_back(std::move(nt));
            }
            while (static_cast<int>(q.audio_tracks.size()) <= a_idx) {
                Track nt;
                nt.id = generate_uuid();
                nt.kind = TrackKind::Audio;
                q.audio_tracks.push_back(std::move(nt));
            }
            const std::string vid_track_id = q.video_tracks[static_cast<size_t>(v_idx)].id;
            const std::string aud_track_id = q.audio_tracks[static_cast<size_t>(a_idx)].id;

            double cursor = 0.0;
            if (action == "insert") {
                cursor = std::max(0.0, opt_num(args, "insert_at").value_or(draft ? draft->playhead : playhead_load()));
            } else {
                for (const auto& c : q.clips) {
                    if (c.track_id == vid_track_id) cursor = std::max(cursor, c.end());
                }
            }
            batch_start = cursor;

            if (!effective_studio_path.empty()) {
                q.studio_project_path = effective_studio_path;
            }

            // Adopt first shot dimensions when project is still unlocked & empty
            if (!q.settings_locked && q.clips.empty() && placements[0].probed_asset.width > 0 && placements[0].probed_asset.height > 0) {
                q.width = placements[0].probed_asset.width;
                q.height = placements[0].probed_asset.height;
                if (placements[0].probed_asset.fps > 1.0) q.fps = standard_fps(placements[0].probed_asset.fps);
            }

            for (auto& pl : placements) {
                std::string aid;
                bool has_audio = pl.probed_asset.has_audio;
                MediaKind mkind = pl.probed_asset.kind;
                for (const auto& existing : q.assets) {
                    if (canonical_generic_path_str(existing.path) == pl.canon_path) {
                        aid = existing.id;
                        has_audio = existing.has_audio;
                        mkind = existing.kind;
                        break;
                    }
                }
                if (aid.empty()) {
                    aid = pl.probed_asset.id.empty() ? generate_uuid() : pl.probed_asset.id;
                    pl.probed_asset.id = aid;
                    pl.probed_asset.path = pl.canon_path;
                    q.assets.push_back(pl.probed_asset);
                }

                const std::string link_id = (mkind == MediaKind::Video && has_audio) ? generate_uuid() : "";

                Clip vc;
                vc.id = generate_uuid();
                vc.kind = (mkind == MediaKind::Image) ? ClipKind::Image : ClipKind::Video;
                vc.track_id = vid_track_id;
                vc.start = cursor;
                vc.duration = pl.duration;
                vc.source_start = 0.0;
                vc.asset_id = aid;
                if (!link_id.empty()) vc.link_id = link_id;
                vc.studio_shot_id = pl.shot->id;
                vc.studio_take_id = pl.take->id;
                created_clip_ids.push_back(vc.id);
                q.clips.push_back(std::move(vc));
                ++placed_v;

                if (!link_id.empty()) {
                    Clip ac;
                    ac.id = generate_uuid();
                    ac.kind = ClipKind::Audio;
                    ac.track_id = aud_track_id;
                    ac.start = cursor;
                    ac.duration = pl.duration;
                    ac.source_start = 0.0;
                    ac.asset_id = aid;
                    ac.link_id = link_id;
                    ac.studio_shot_id = pl.shot->id;
                    ac.studio_take_id = pl.take->id;
                    created_clip_ids.push_back(ac.id);
                    q.clips.push_back(std::move(ac));
                    ++placed_a;
                }

                if (add_markers) {
                    if (!q.markers.has_value()) q.markers = std::vector<Marker>{};
                    Marker m;
                    m.id = generate_uuid();
                    m.time = cursor;
                    m.name = (pl.shot->code.empty() ? "" : (pl.shot->code + " ")) + pl.shot->title;
                    m.tint = "blue";
                    q.markers->push_back(std::move(m));
                    ++markers_added;
                }

                if (sync_subtitles) {
                    std::string line_txt = trim_str(pl.shot->dialogue);
                    if (line_txt.empty()) {
                        for (const auto& cue : sproj.subtitles) {
                            if (cue.shot_id == pl.shot->id && !trim_str(cue.text).empty()) {
                                line_txt = trim_str(cue.text);
                                break;
                            }
                        }
                    }
                    if (!line_txt.empty()) {
                        if (!q.captions.has_value()) q.captions = CaptionTrack{};
                        q.captions->hidden = false;
                        q.captions->overrides.push_back({cursor, line_txt});
                        ++subs_synced;
                    }
                }

                cursor += pl.duration;
            }
            if (subs_synced > 0 && q.captions.has_value()) {
                std::sort(q.captions->overrides.begin(), q.captions->overrides.end(),
                          [](const CaptionOverride& a, const CaptionOverride& b) { return a.time < b.time; });
            }
            batch_end = cursor;
        });
        if (changed && !draft) meta.live_project_mutated = true;

        nlohmann::json clips_out = nlohmann::json::array();
        const Project& after_p = active.project();
        for (const auto& cid : created_clip_ids) {
            if (const auto* c = after_p.find_clip(cid)) {
                clips_out.push_back(clip_to_mcp_json_locked(*c, after_p));
            }
        }
        return json_content({
            {"ok", true},
            {"action", action},
            {"placed_shots", placements.size()},
            {"placed_video_clips", placed_v},
            {"placed_audio_clips", placed_a},
            {"markers_added", markers_added},
            {"subtitles_synced", subs_synced},
            {"start_sec", round3(batch_start)},
            {"end_sec", round3(batch_end)},
            {"studio_project_path", after_p.studio_project_path.value_or("")},
            {"clips", std::move(clips_out)}
        });
    }

    // ---- 36 Unique DirectStudio Tools ----
    if (studio_unique_tool_set().count(name) > 0) {
        const nlohmann::json ds_args = normalize_studio_args(args);
        // Check Tela availability gate for Tela-dependent tools before invoking StudioMcpEngine
        const bool is_dry_run = ds_args.value("dryRun", false);
        const bool needs_tela =
            name == "render_shot_draft" ||
            name == "refine_shot" ||
            name == "upscale_media" ||
            name == "generate_asset_image" ||
            name == "bake_refmod" ||
            (name == "manage_tela_workers" && to_lower(ds_args.value("action", "")) == "start") ||
            (name == "batch_render_shots" && !is_dry_run) ||
            (name == "apply_lip_sync" && !is_dry_run);

        if (needs_tela) {
            const std::string studio_exe = studio_mcp_ ? studio_mcp_->configured_tela_exe() : "";
            if (!is_tela_configured_for_bridge(studio_exe)) {
                throw_engine_not_configured(name);
            }
        }

        const std::string pfp_hint = project_file_path_;
        if (draft == nullptr && pure_studio_lockfree_tool_set().count(name) > 0) {
            nlohmann::json ds_res;
            {
                ScopedMcpUnlock unlk(active_mu_lock_);
                auto& sm = ensure_studio_mcp_threadsafe(pfp_hint);
                ds_res = sm.call_tool(name, ds_args);
            }
            return unwrap_studio_tool_result(ds_res);
        }
        auto& sm = ensure_studio_mcp_locked();
        const nlohmann::json ds_res = sm.call_tool(name, ds_args);
        return unwrap_studio_tool_result(ds_res);
    }

    // ---- Merged Overlap Routings (only intercept when Studio semantics requested; else fall through to DC) ----

    // 1) export(source="storyboard" | format="room"|"dcut")
    if (name == "export") {
        const std::string src = to_lower(trim_str(args.value("source", "timeline")));
        const std::string fmt = to_lower(trim_str(args.value("format", "video")));
        if (src == "storyboard" || fmt == "room" || fmt == "dcut") {
            not_in_draft();
            auto& sm = ensure_studio_mcp_locked();
            if (fmt == "room" || fmt == "dcut") {
                std::string room_path = trim_str(args.value("output_path", args.value("roomPath", "")));
                if (room_path.empty()) {
                    const fs::path base_dir = utf8_to_path(ai_cache_root()) / "Exports";
                    std::error_code ec;
                    fs::create_directories(base_dir, ec);
                    const std::string ext = (fmt == "dcut") ? ".dcut" : ".room";
                    room_path = path_to_generic_utf8(base_dir / ("storyboard_" + generate_uuid().substr(0, 8) + ext));
                }
                nlohmann::json ds_args = {
                    {"roomPath", room_path},
                    {"verifyRoundtrip", args.value("verify_roundtrip", args.value("verifyRoundtrip", true))}
                };
                return unwrap_studio_tool_result(sm.call_tool("export_to_directcut", ds_args));
            }
            nlohmann::json ds_args = nlohmann::json::object();
            if (args.contains("output_path")) ds_args["outPath"] = args["output_path"];
            else if (args.contains("outPath")) ds_args["outPath"] = args["outPath"];
            if (args.contains("width")) ds_args["width"] = args["width"];
            if (args.contains("height")) ds_args["height"] = args["height"];
            if (args.contains("bgm_path")) ds_args["bgmPath"] = args["bgm_path"];
            else if (args.contains("bgmPath")) ds_args["bgmPath"] = args["bgmPath"];
            if (args.contains("bgm_volume")) ds_args["bgmVolume"] = args["bgm_volume"];
            if (args.contains("normalize_loudness")) ds_args["normalizeLoudness"] = args["normalize_loudness"];
            if (args.contains("burn_subtitles")) ds_args["burnSubtitles"] = args["burn_subtitles"];
            if (args.contains("embed_subtitles")) ds_args["embedSubtitles"] = args["embed_subtitles"];
            if (args.contains("srt_path")) ds_args["srtPath"] = args["srt_path"];
            if (args.contains("subtitles")) ds_args["subtitles"] = args["subtitles"];
            if (args.contains("subtitle_font")) ds_args["subtitleFont"] = args["subtitle_font"];
            if (args.contains("subtitle_font_size")) ds_args["subtitleFontSize"] = args["subtitle_font_size"];
            return unwrap_studio_tool_result(sm.call_tool("export_rough_cut", ds_args));
        }
        return std::nullopt;
    }

    // 2) verify_export_qa(shot_id | check_decode_xerror without timeline QA params)
    if (name == "verify_export_qa") {
        const bool has_shot = (args.contains("shot_id") && args["shot_id"].is_string() && !trim_str(args["shot_id"].get<std::string>()).empty()) ||
                              (args.contains("shotId") && args["shotId"].is_string() && !trim_str(args["shotId"].get<std::string>()).empty());
        const bool wants_xerror = args.value("check_decode_xerror", false);
        const bool has_timeline_qa =
            args.contains("expected_width") || args.contains("expected_height") ||
            args.contains("expected_fps") || args.contains("target_lufs") ||
            args.contains("cut_times") || args.value("include_cut_contact_sheet", false);
        if (has_shot || (wants_xerror && !has_timeline_qa)) {
            auto& sm = ensure_studio_mcp_locked();
            nlohmann::json ds_args = nlohmann::json::object();
            if (args.contains("path") && args["path"].is_string()) ds_args["path"] = args["path"];
            if (args.contains("shot_id") && args["shot_id"].is_string()) ds_args["shotId"] = args["shot_id"];
            else if (args.contains("shotId") && args["shotId"].is_string()) ds_args["shotId"] = args["shotId"];
            if (auto v = opt_num(args, "max_av_drift_ms")) ds_args["maxAvDriftMs"] = *v;
            else if (auto v2 = opt_num(args, "maxAvDriftMs")) ds_args["maxAvDriftMs"] = *v2;
            nlohmann::json content = unwrap_studio_tool_result(sm.call_tool("verify_media_qa", ds_args));
            // Ensure snake_case + camelCase compatibility keys in returned JSON
            if (content.is_array() && !content.empty() && content[0].contains("text") && content[0]["text"].is_string()) {
                try {
                    auto j = nlohmann::json::parse(content[0]["text"].get<std::string>());
                    if (j.is_object()) {
                        if (j.contains("pass") && !j.contains("ok")) j["ok"] = j["pass"];
                        if (j.contains("avDriftMs") && !j.contains("av_drift_ms")) j["av_drift_ms"] = j["avDriftMs"];
                        if (j.contains("decodeXerrorOk") && !j.contains("decode_xerror_ok")) j["decode_xerror_ok"] = j["decodeXerrorOk"];
                        content[0]["text"] = j.dump(2);
                    }
                } catch (...) {}
            }
            return content;
        }
        return std::nullopt;
    }

    // 3) view_contact_sheet(source="shot" | "continuity_strip")
    if (name == "view_contact_sheet") {
        const std::string src = to_lower(trim_str(args.value("source", "timeline")));
        if (src == "shot" || src == "continuity_strip") {
            auto& sm = ensure_studio_mcp_locked();
            nlohmann::json ds_args = normalize_studio_args(args);
            ds_args["mode"] = (src == "continuity_strip") ? "continuity_strip" : "single";
            return unwrap_studio_tool_result(sm.call_tool("get_shot_contact_sheet", ds_args));
        }
        return std::nullopt;
    }

    // 4) look_at_media(shot_id | path | kitty_preview | studio asset_id)
    if (name == "look_at_media") {
        const bool has_shot = (args.contains("shot_id") && args["shot_id"].is_string() && !trim_str(args["shot_id"].get<std::string>()).empty()) ||
                              (args.contains("shotId") && args["shotId"].is_string() && !trim_str(args["shotId"].get<std::string>()).empty());
        const bool has_path = args.contains("path") && args["path"].is_string() && !trim_str(args["path"].get<std::string>()).empty();
        const bool has_kitty = args.value("kitty_preview", false) || args.value("kittyPreview", false);
        const bool studio_hint = args.value("_studio_inspect", false);
        bool matched_studio_asset = false;
        if (!has_shot && !has_path && studio_mcp_) {
            const std::string aid = trim_str(args.value("asset_id", args.value("assetId", "")));
            if (!aid.empty() && !active.project().find_asset(aid)) {
                const auto sp = studio_mcp_->snapshot_project();
                for (const auto& sa : sp.assets) {
                    if (sa.id == aid) { matched_studio_asset = true; break; }
                }
            }
        }
        if (has_shot || has_path || has_kitty || studio_hint || matched_studio_asset) {
            auto& sm = ensure_studio_mcp_locked();
            nlohmann::json ds_args = normalize_studio_args(args);
            ds_args.erase("_studio_inspect");
            return unwrap_studio_tool_result(sm.call_tool("inspect_asset_frame", ds_args));
        }
        return std::nullopt;
    }

    // 5) import_export_captions(scope="studio" or studio actions)
    if (name == "import_export_captions") {
        const std::string scope = to_lower(trim_str(args.value("scope", "auto")));
        const std::string act = to_lower(trim_str(args.value("action", "")));
        const bool is_studio_action = (act == "list" || act == "set" || act == "auto_from_shots" ||
                                       act == "import_srt" || act == "export_srt" || act == "clear");
        if (scope == "studio" || (scope != "timeline" && is_studio_action)) {
            auto& sm = ensure_studio_mcp_locked();
            nlohmann::json ds_args = normalize_studio_args(args);
            if (act == "import") ds_args["action"] = "import_srt";
            else if (act == "export") ds_args["action"] = "export_srt";
            if (!ds_args.contains("srtPath") && args.contains("path")) ds_args["srtPath"] = args["path"];
            return unwrap_studio_tool_result(sm.call_tool("manage_subtitles", ds_args));
        }
        return std::nullopt;
    }

    // 6) generate_speech(engine=indextts|voxcpm2|sapi or shot_id/speaker/voice_description/tts_text)
    if (name == "generate_speech") {
        const std::string eng = to_lower(trim_str(args.value("engine", "auto")));
        const bool has_studio_fields =
            eng == "indextts" || eng == "voxcpm2" || eng == "sapi" ||
            args.value("_studio_vo", false) ||
            (args.contains("shot_id") && args["shot_id"].is_string() && !trim_str(args["shot_id"].get<std::string>()).empty()) ||
            (args.contains("shotId") && args["shotId"].is_string() && !trim_str(args["shotId"].get<std::string>()).empty()) ||
            (args.contains("voice_description") && args["voice_description"].is_string() && !trim_str(args["voice_description"].get<std::string>()).empty()) ||
            (args.contains("tts_text") && args["tts_text"].is_string() && !trim_str(args["tts_text"].get<std::string>()).empty()) ||
            (args.contains("speaker") && args["speaker"].is_string() && !trim_str(args["speaker"].get<std::string>()).empty());

        if (has_studio_fields && to_lower(trim_str(args.value("action", "synthesize"))) != "list_voices") {
            auto& sm = ensure_studio_mcp_locked();
            nlohmann::json ds_args = nlohmann::json::object();
            if (args.contains("text")) ds_args["text"] = args["text"];
            if (args.contains("tts_text")) ds_args["ttsText"] = args["tts_text"];
            else if (args.contains("ttsText")) ds_args["ttsText"] = args["ttsText"];
            if (args.contains("speaker")) ds_args["speaker"] = args["speaker"];
            if (eng == "indextts" || eng == "voxcpm2" || eng == "sapi" || eng == "auto") {
                ds_args["engine"] = eng;
            } else {
                ds_args["engine"] = "auto";
            }
            if (args.contains("clone_ref_audio_path")) ds_args["speakerAudioPath"] = args["clone_ref_audio_path"];
            else if (args.contains("speakerAudioPath")) ds_args["speakerAudioPath"] = args["speakerAudioPath"];
            if (args.contains("voice_description")) ds_args["voiceDescription"] = args["voice_description"];
            else if (args.contains("voiceDescription")) ds_args["voiceDescription"] = args["voiceDescription"];
            if (args.contains("speed")) ds_args["speed"] = args["speed"];
            if (args.contains("language")) ds_args["lang"] = args["language"];
            else if (args.contains("lang")) ds_args["lang"] = args["lang"];
            if (args.contains("shot_id")) ds_args["shotId"] = args["shot_id"];
            else if (args.contains("shotId")) ds_args["shotId"] = args["shotId"];
            if (args.contains("bind_to_shot")) ds_args["bindToShot"] = args["bind_to_shot"];
            else if (args.contains("bindToShot")) ds_args["bindToShot"] = args["bindToShot"];
            if (args.contains("update_subtitle")) ds_args["updateSubtitle"] = args["update_subtitle"];
            else if (args.contains("updateSubtitle")) ds_args["updateSubtitle"] = args["updateSubtitle"];
            if (args.contains("out_wav_path")) ds_args["outPath"] = args["out_wav_path"];
            else if (args.contains("outPath")) ds_args["outPath"] = args["outPath"];
            return unwrap_studio_tool_result(sm.call_tool("synthesize_voiceover", ds_args));
        }
        return std::nullopt;
    }

    // 7) project_health_check(scope="studio")
    if (name == "project_health_check") {
        const std::string scope = to_lower(trim_str(args.value("scope", "edit")));
        if (scope == "studio") {
            auto& sm = ensure_studio_mcp_locked();
            nlohmann::json ds_args = {
                {"scope", "project"},
                {"tier", args.value("tier", "draft")}
            };
            return unwrap_studio_tool_result(sm.call_tool("lint_h3_prompt", ds_args));
        }
        return std::nullopt;
    }

    return std::nullopt;
}

} // namespace directcut
