// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "mcp_internal.hpp"

#include <chrono>
#include <filesystem>
#include <unordered_set>

namespace fs = std::filesystem;

namespace directcut {

using namespace mcp_detail;

VoiceoverRecorder& shared_voiceover_recorder() {
    static VoiceoverRecorder rec;
    return rec;
}

namespace {

class MuUnlockGuard {
public:
    explicit MuUnlockGuard(std::unique_lock<std::mutex>*& slot)
        : slot_(slot), lk_(slot) {
        if (lk_ && lk_->owns_lock()) {
            slot_ = nullptr;
            lk_->unlock();
        }
    }
    ~MuUnlockGuard() {
        if (lk_ && !lk_->owns_lock()) {
            lk_->lock();
            slot_ = lk_;
        }
    }
    MuUnlockGuard(const MuUnlockGuard&) = delete;
    MuUnlockGuard& operator=(const MuUnlockGuard&) = delete;
private:
    std::unique_lock<std::mutex>*& slot_;
    std::unique_lock<std::mutex>* lk_;
};

nlohmann::json mask_item_to_json(const ClipMaskItem& m) {
    return {
        {"id", m.id},
        {"enabled", m.enabled},
        {"shape", mask_shape_to_string(m.shape)},
        {"mode", mask_blend_mode_to_string(m.mode)},
        {"x", round3(m.x)},
        {"y", round3(m.y)},
        {"width", round3(m.width)},
        {"height", round3(m.height)},
        {"rotation", round3(m.rotation)},
        {"feather", round3(m.feather)},
        {"corners", round3(m.corners)},
        {"erode", round3(m.erode)},
        {"keep_outside", m.keep_outside},
        {"shadow", round3(m.shadow)}
    };
}

void apply_mask_fields_from_json(const nlohmann::json& args, ClipMaskItem& m) {
    if (args.contains("shape") && args["shape"].is_string()) {
        auto sh = parse_mask_shape_opt(args["shape"].get<std::string>());
        if (!sh.has_value()) {
            throw ToolError("shape must be rectangle, circle, linear, mirror, heart or star.");
        }
        m.shape = *sh;
    }
    if (args.contains("mode") && args["mode"].is_string()) {
        auto bm = parse_mask_blend_mode_opt(args["mode"].get<std::string>());
        if (!bm.has_value()) {
            throw ToolError("mode must be add, subtract or intersect.");
        }
        m.mode = *bm;
    }
    if (args.contains("enabled") && args["enabled"].is_boolean()) m.enabled = args["enabled"].get<bool>();
    if (args.contains("keep_outside") && args["keep_outside"].is_boolean()) m.keep_outside = args["keep_outside"].get<bool>();
    else if (args.contains("keepOutside") && args["keepOutside"].is_boolean()) m.keep_outside = args["keepOutside"].get<bool>();
    if (auto v = opt_num(args, "x")) m.x = std::clamp(*v, -1.0, 2.0);
    if (auto v = opt_num(args, "y")) m.y = std::clamp(*v, -1.0, 2.0);
    if (auto v = opt_num(args, "width")) m.width = std::clamp(*v, 0.02, 2.0);
    if (auto v = opt_num(args, "height")) m.height = std::clamp(*v, 0.02, 2.0);
    if (auto v = opt_num(args, "rotation")) m.rotation = std::clamp(*v, -360.0, 360.0);
    if (auto v = opt_num(args, "feather")) m.feather = std::clamp(*v, 0.0, 200.0);
    if (auto v = opt_num(args, "corners")) m.corners = std::clamp(*v, 0.0, 100.0);
    if (auto v = opt_num(args, "erode")) m.erode = std::clamp(*v, 0.0, 100.0);
    if (auto v = opt_num(args, "shadow")) m.shadow = std::clamp(*v, 0.0, 100.0);
}

nlohmann::json stabilize_to_json(const StabilizeConfig& cfg) {
    nlohmann::json j = {
        {"enabled", cfg.enabled},
        {"smoothness", round3(cfg.smoothness)},
        {"max_zoom", round3(cfg.max_zoom)},
        {"method", cfg.method}
    };
    if (cfg.cache_key.has_value()) j["cache_key"] = *cfg.cache_key;
    return j;
}

nlohmann::json enhance_to_json(const EnhanceConfig& cfg) {
    return {
        {"enabled", cfg.enabled},
        {"strength", round3(cfg.strength)},
        {"max_long_edge", cfg.max_long_edge},
        {"max_short_edge", cfg.max_short_edge},
        {"mode", cfg.mode}
    };
}

nlohmann::json voice_fx_to_json(const VoiceFxConfig& cfg) {
    return {
        {"enabled", cfg.enabled},
        {"preset", cfg.preset},
        {"intensity", round3(cfg.intensity)},
        {"pitch_semitones", round3(cfg.pitch_semitones)},
        {"one_click_clean", cfg.one_click_clean}
    };
}

nlohmann::json voiceover_meter_to_json(const VoiceoverMeter& m) {
    return {
        {"active", m.active},
        {"paused", m.paused},
        {"recording", m.recording},
        {"elapsed_sec", round3(m.elapsed_sec)},
        {"rms_db", round3(m.rms_db)},
        {"peak_db", round3(m.peak_db)},
        {"clipping", m.clipping},
        {"samples_written", m.samples_written},
        {"output_path", m.output_path}
    };
}

std::string proxy_state_to_string(ProxyState st) {
    switch (st) {
        case ProxyState::None:     return "none";
        case ProxyState::Building: return "building";
        case ProxyState::Ready:    return "ready";
        case ProxyState::Failed:   return "failed";
    }
    return "none";
}

nlohmann::json proxy_status_to_json(const ProxyStatus& st, const std::string& asset_id = "", const std::string& asset_name = "") {
    nlohmann::json j = {
        {"asset_path", st.asset_path},
        {"proxy_path", st.proxy_path},
        {"stamp_key", st.stamp_key},
        {"state", proxy_state_to_string(st.state)},
        {"progress", round3(st.progress)},
        {"proxy_width", st.proxy_width},
        {"proxy_height", st.proxy_height},
        {"file_bytes", st.file_bytes}
    };
    if (!asset_id.empty()) j["asset_id"] = asset_id;
    if (!asset_name.empty()) j["name"] = asset_name;
    if (!st.error.empty()) j["error"] = st.error;
    return j;
}

std::string resolve_audio_track_arg(const nlohmann::json& args, const Project& p, double start, double dur) {
    if (args.contains("track_id") && args["track_id"].is_string()) {
        const std::string raw = trim_str(args["track_id"].get<std::string>());
        if (!raw.empty()) {
            const std::string low = to_lower(raw);
            for (const auto& t : p.audio_tracks) {
                if (to_lower(t.id) == low) {
                    if (t.locked) throw ToolError("Target audio track is locked.");
                    return t.id;
                }
            }
            return resolve_track_id(raw, p, TrackKind::Audio);
        }
    }
    if (args.contains("track") && args["track"].is_string()) {
        const std::string raw = trim_str(args["track"].get<std::string>());
        if (!raw.empty()) {
            return resolve_track_id(raw, p, TrackKind::Audio);
        }
    }
    if (auto ft = p.free_track(TrackKind::Audio, start, dur, false)) {
        return *ft;
    }
    return "";
}

struct TimelineImportResult {
    std::string asset_id;
    std::string clip_id;
    std::string track_name;
    double duration_sec = 0.0;
};

TimelineImportResult import_wav_to_audio_timeline(
    EditorModel& active,
    const std::string& wav_path,
    const std::string& display_name,
    double start_sec,
    const nlohmann::json& track_args,
    bool* out_mutated
) {
    const fs::path fp = utf8_to_path(wav_path);
    std::error_code ec;
    const std::string abs_utf8 = path_to_generic_utf8(fs::weakly_canonical(fp, ec).empty() ? fp : fs::weakly_canonical(fp, ec));

    MediaAsset asset;
    auto pr = probe_media_file(abs_utf8);
    if (pr.ok) {
        asset = std::move(pr.asset);
        if (!display_name.empty()) asset.name = display_name;
    } else {
        asset.id = generate_uuid();
        asset.path = abs_utf8;
        asset.name = display_name.empty() ? path_to_utf8(fp.filename()) : display_name;
        asset.kind = MediaKind::Audio;
        asset.has_audio = true;
        asset.duration = 0.5;
    }
    const double dur = std::max(0.05, asset.duration);

    std::string asset_id;
    for (const auto& existing : active.project().assets) {
        if (to_lower(existing.path) == to_lower(asset.path)) {
            asset_id = existing.id;
            break;
        }
    }
    if (asset_id.empty()) {
        asset_id = active.add_asset(asset);
    }

    const std::string new_clip_id = generate_uuid();
    const double snapped_start = active.project().snap_frame(std::max(0.0, start_sec));
    const double snapped_dur = std::max(min_frame_duration(active.project().fps), active.project().snap_frame(dur));
    std::string resolved_tid = resolve_audio_track_arg(track_args, active.project(), snapped_start, snapped_dur);

    const bool changed = active.mutate([&](Project& q) {
        std::string tid = resolved_tid;
        if (tid.empty()) {
            if (auto ft = q.free_track(TrackKind::Audio, snapped_start, snapped_dur, false)) {
                tid = *ft;
            } else {
                Track nt = Track::make(TrackKind::Audio);
                tid = nt.id;
                q.audio_tracks.push_back(std::move(nt));
            }
        }
        Clip ac;
        ac.id = new_clip_id;
        ac.track_id = tid;
        ac.kind = ClipKind::Audio;
        ac.asset_id = asset_id;
        ac.start = snapped_start;
        ac.duration = snapped_dur;
        ac.source_start = 0.0;
        q.clips.push_back(std::move(ac));
        q.resolve_overlaps({new_clip_id});
    });
    if (changed && out_mutated) *out_mutated = true;

    const auto* placed = active.project().find_clip(new_clip_id);
    const std::string tname = placed ? active.project().track_name(placed->track_id) : "A1";
    return {asset_id, new_clip_id, tname, dur};
}

} // namespace

std::optional<nlohmann::json> McpEngine::dispatch_wave5_tools_locked(
    const std::string& name,
    const nlohmann::json& args,
    const std::string& /*client_name*/,
    DraftSession* draft,
    DispatchResult& meta
) {
    EditorModel& active = draft ? draft->model : model_;
    const Project& p = active.project();
    auto sync_mutated = [&](bool changed) -> bool {
        if (changed && !draft) meta.live_project_mutated = true;
        return changed;
    };

    // =========================================================================
    // #90. manage_masks — Multi-shape SDF masks (add|update|remove|clear|reorder|list|set_chroma_key_v2)
    // =========================================================================
    if (name == "manage_masks") {
        const std::string action = to_lower(trim_str(args.value("action", "")));
        if (action != "add" && action != "update" && action != "remove" &&
            action != "clear" && action != "reorder" && action != "list" &&
            action != "set_chroma_key_v2") {
            throw ToolError("action must be add, update, remove, clear, reorder, list or set_chroma_key_v2.");
        }

        const auto& c = (action == "list") ? find_clip_readonly(args, p) : find_clip_arg(args, p);
        if (!c.is_transformable()) {
            throw ToolError("manage_masks applies only to visual clips (video, image, solid, shape).");
        }
        const std::string cid = c.id;

        auto list_masks_json = [&](const Project& cur) {
            nlohmann::json arr = nlohmann::json::array();
            if (const auto* cl = cur.find_clip(cid)) {
                if (cl->masks.has_value()) {
                    for (const auto& m : *cl->masks) arr.push_back(mask_item_to_json(m));
                }
            }
            return arr;
        };

        if (action == "list") {
            nlohmann::json resp = {
                {"action", "list"},
                {"clip_id", cid},
                {"masks", list_masks_json(p)}
            };
            resp["count"] = resp["masks"].size();
            if ((!c.masks.has_value() || c.masks->empty()) && c.mask.has_value()) {
                nlohmann::json eff = nlohmann::json::array();
                for (const auto& m : c.effective_masks()) eff.push_back(mask_item_to_json(m));
                resp["effective_masks"] = std::move(eff);
            }
            return json_content(resp);
        }

        if (action == "add") {
            if (c.masks.has_value() && c.masks->size() >= 8) {
                throw ToolError("A clip supports at most 8 masks.");
            }
            ClipMaskItem item;
            if (args.contains("mask_id") && args["mask_id"].is_string()) {
                item.id = trim_str(args["mask_id"].get<std::string>());
            }
            apply_mask_fields_from_json(args, item);
            const std::string created_id = active.add_clip_mask(cid, std::move(item));
            if (created_id.empty()) throw ToolError("Failed to add mask to clip " + cid + ".");
            sync_mutated(true);
            nlohmann::json created_j = nlohmann::json::object();
            if (const auto* updated = active.project().find_clip(cid); updated && updated->masks.has_value()) {
                for (const auto& m : *updated->masks) {
                    if (m.id == created_id) { created_j = mask_item_to_json(m); break; }
                }
            }
            return json_content({
                {"action", "add"},
                {"clip_id", cid},
                {"mask_id", created_id},
                {"mask", created_j},
                {"masks", list_masks_json(active.project())}
            });
        }

        if (action == "update") {
            const std::string mid = trim_str(args.value("mask_id", ""));
            if (mid.empty()) throw ToolError("mask_id is required for manage_masks(update).");
            bool exists = false;
            if (c.masks.has_value()) {
                for (const auto& m : *c.masks) {
                    if (m.id == mid) { exists = true; break; }
                }
            }
            if (!exists) throw ToolError("No mask with id " + mid + " on clip " + cid + ".");
            ClipMaskItem probe_check = {};
            apply_mask_fields_from_json(args, probe_check); // validate inputs before mutate
            const bool changed = active.update_clip_mask(cid, mid, [&](ClipMaskItem& m) {
                apply_mask_fields_from_json(args, m);
            });
            sync_mutated(changed);
            nlohmann::json updated_j = nlohmann::json::object();
            if (const auto* updated = active.project().find_clip(cid); updated && updated->masks.has_value()) {
                for (const auto& m : *updated->masks) {
                    if (m.id == mid) { updated_j = mask_item_to_json(m); break; }
                }
            }
            return json_content({
                {"action", "update"},
                {"clip_id", cid},
                {"mask_id", mid},
                {"mask", updated_j},
                {"masks", list_masks_json(active.project())}
            });
        }

        if (action == "remove") {
            const std::string mid = trim_str(args.value("mask_id", ""));
            if (mid.empty()) throw ToolError("mask_id is required for manage_masks(remove).");
            const bool changed = active.remove_clip_mask(cid, mid);
            if (!changed) throw ToolError("No mask with id " + mid + " on clip " + cid + ".");
            sync_mutated(true);
            return json_content({
                {"action", "remove"},
                {"clip_id", cid},
                {"mask_id", mid},
                {"masks", list_masks_json(active.project())}
            });
        }

        if (action == "clear") {
            const bool changed = active.clear_clip_masks(cid, true);
            sync_mutated(changed);
            return json_content({
                {"action", "clear"},
                {"clip_id", cid},
                {"masks", nlohmann::json::array()}
            });
        }

        if (action == "reorder") {
            if (!args.contains("ordered_ids") || !args["ordered_ids"].is_array()) {
                throw ToolError("ordered_ids array is required for manage_masks(reorder).");
            }
            std::vector<std::string> ordered;
            for (const auto& x : args["ordered_ids"]) {
                if (x.is_string()) ordered.push_back(x.get<std::string>());
            }
            const bool changed = active.reorder_clip_masks(cid, ordered);
            sync_mutated(changed);
            return json_content({
                {"action", "reorder"},
                {"clip_id", cid},
                {"masks", list_masks_json(active.project())}
            });
        }

        // action == "set_chroma_key_v2"
        const nlohmann::json& ck_obj = args.contains("chroma_key") ? args["chroma_key"] : args;
        if (ck_obj.is_null() || (ck_obj.is_object() && ck_obj.value("remove", false))) {
            const bool changed = active.set_clip_chroma_key(cid, std::nullopt);
            sync_mutated(changed);
            return json_content({
                {"action", "set_chroma_key_v2"},
                {"clip_id", cid},
                {"chroma_key", nullptr}
            });
        }
        ChromaKey next_key = c.green_screen.value_or(ChromaKey{});
        apply_chroma_key_v2_json(ck_obj, next_key);
        const bool changed = active.set_clip_chroma_key(cid, next_key);
        sync_mutated(changed);
        return json_content({
            {"action", "set_chroma_key_v2"},
            {"clip_id", cid},
            {"chroma_key", chroma_key_to_json(next_key)}
        });
    }

    // =========================================================================
    // #91. enhance_and_stabilize — LK+RANSAC Video Stabilization & 2K AI Enhance
    // =========================================================================
    if (name == "enhance_and_stabilize") {
        const std::string action = to_lower(trim_str(args.value("action", "")));
        if (action != "stabilize_analyze" && action != "set_stabilize" &&
            action != "set_enhance" && action != "status" && action != "clear") {
            throw ToolError("action must be stabilize_analyze, set_stabilize, set_enhance, status or clear.");
        }

        const auto& c = (action == "status") ? find_clip_readonly(args, p) : find_clip_arg(args, p);
        if (c.kind != ClipKind::Video && c.kind != ClipKind::Image) {
            throw ToolError("enhance_and_stabilize applies only to video or image clips.");
        }
        const std::string cid = c.id;

        if (action == "status") {
            const StabilizeConfig sc = c.stabilize.value_or(StabilizeConfig{});
            const EnhanceConfig ec = c.enhance.value_or(EnhanceConfig{});
            bool cache_ready = false;
            std::string stab_path;
            if (sc.cache_key.has_value() && !sc.cache_key->empty()) {
                StabilizeCacheData cached;
                cache_ready = load_stabilize_cache(*sc.cache_key, cached);
                stab_path = cached.cache_path;
            } else if (c.asset_id.has_value()) {
                if (const auto* ast = p.find_asset(*c.asset_id)) {
                    StabilizeCacheData cached;
                    cache_ready = load_stabilize_cache(ast->playable_path.value_or(ast->path), cached);
                    stab_path = cached.cache_path;
                }
            }
            return json_content({
                {"action", "status"},
                {"clip_id", cid},
                {"stabilize", stabilize_to_json(sc)},
                {"enhance", enhance_to_json(ec)},
                {"stabilize_cache_exists", cache_ready},
                {"stabilize_cache_path", stab_path}
            });
        }

        if (action == "clear") {
            const bool c1 = active.set_clip_stabilize(cid, std::nullopt);
            const bool c2 = active.set_clip_enhance(cid, std::nullopt);
            sync_mutated(c1 || c2);
            invalidate_video_enhance_cache();
            return json_content({
                {"action", "clear"},
                {"clip_id", cid},
                {"stabilize", stabilize_to_json(StabilizeConfig{})},
                {"enhance", enhance_to_json(EnhanceConfig{})}
            });
        }

        auto parse_stabilize_obj = [&](const nlohmann::json& sj, StabilizeConfig& cfg) {
            if (!sj.is_object()) return;
            if (sj.contains("enabled") && sj["enabled"].is_boolean()) cfg.enabled = sj["enabled"].get<bool>();
            if (auto v = opt_num(sj, "smoothness")) cfg.smoothness = std::clamp(*v, 0.0, 1.0);
            if (auto v = opt_num(sj, "max_zoom")) cfg.max_zoom = std::clamp(*v, 1.0, 2.0);
            else if (auto v2 = opt_num(sj, "maxZoom")) cfg.max_zoom = std::clamp(*v2, 1.0, 2.0);
            if (sj.contains("method") && sj["method"].is_string()) {
                const std::string m = to_lower(trim_str(sj["method"].get<std::string>()));
                if (m != "translation" && m != "similarity" && m != "affine") {
                    throw ToolError("stabilize method must be translation, similarity or affine.");
                }
                cfg.method = m;
            }
            if (sj.contains("cache_key") && sj["cache_key"].is_string()) {
                const std::string ck = trim_str(sj["cache_key"].get<std::string>());
                if (ck.empty()) cfg.cache_key.reset();
                else cfg.cache_key = ck;
            }
        };

        if (action == "set_stabilize") {
            StabilizeConfig cfg = c.stabilize.value_or(StabilizeConfig{});
            const nlohmann::json& sj = args.contains("stabilize") ? args["stabilize"] : args;
            if (sj.is_null() || (sj.is_object() && sj.value("remove", false))) {
                const bool changed = active.set_clip_stabilize(cid, std::nullopt);
                sync_mutated(changed);
                return json_content({{"action", "set_stabilize"}, {"clip_id", cid}, {"stabilize", stabilize_to_json(StabilizeConfig{})}});
            }
            parse_stabilize_obj(sj, cfg);
            if (cfg.enabled && (!cfg.cache_key.has_value() || cfg.cache_key->empty()) && c.asset_id.has_value()) {
                if (const auto* ast = p.find_asset(*c.asset_id)) {
                    StabilizeCacheData cached;
                    if (load_stabilize_cache(ast->playable_path.value_or(ast->path), cached)) {
                        cfg.cache_key = cached.stamp_key.empty() ? cached.cache_path : cached.stamp_key;
                    }
                }
            }
            const bool changed = active.set_clip_stabilize(cid, cfg);
            sync_mutated(changed);
            return json_content({
                {"action", "set_stabilize"},
                {"clip_id", cid},
                {"stabilize", stabilize_to_json(cfg)}
            });
        }

        if (action == "stabilize_analyze") {
            if (c.kind != ClipKind::Video || !c.asset_id.has_value()) {
                throw ToolError("stabilize_analyze requires a video clip backed by a media asset.");
            }
            const MediaAsset* ast = p.find_asset(*c.asset_id);
            if (!ast) throw ToolError("Referenced media asset not found.");
            const std::string media_path = ast->playable_path.value_or(ast->path);

            StabilizeConfig cfg = c.stabilize.value_or(StabilizeConfig{});
            const nlohmann::json& sj = args.contains("stabilize") ? args["stabilize"] : args;
            parse_stabilize_obj(sj, cfg);

            StabilizeCacheData cache_data;
            StabilizeSolution sol;
            {
                MuUnlockGuard unlock(active_mu_lock_);
                cache_data = stabilize_analyze_video(media_path, true);
                if (cache_data.ok) {
                    sol = stabilize_solve_path(cache_data, cfg.smoothness, cfg.max_zoom, cfg.method);
                }
            }
            if (!cache_data.ok) {
                throw ToolError("Stabilization analysis failed: " + cache_data.error);
            }
            const auto* still_c = active.project().find_clip(cid);
            if (!still_c) throw ToolError("Clip disappeared during stabilization analysis.");

            cfg.cache_key = !cache_data.stamp_key.empty() ? cache_data.stamp_key : cache_data.cache_path;
            if (!sj.is_object() || !sj.contains("enabled")) {
                cfg.enabled = true;
            }
            const bool changed = active.set_clip_stabilize(cid, cfg);
            sync_mutated(changed);
            return json_content({
                {"action", "stabilize_analyze"},
                {"ok", true},
                {"clip_id", cid},
                {"cache_key", *cfg.cache_key},
                {"cache_path", cache_data.cache_path},
                {"frame_count", cache_data.motions.size()},
                {"required_zoom", round3(sol.required_zoom)},
                {"stabilize", stabilize_to_json(cfg)}
            });
        }

        // action == "set_enhance"
        const nlohmann::json& ej = args.contains("enhance") ? args["enhance"] : args;
        if (ej.is_null() || (ej.is_object() && ej.value("remove", false))) {
            const bool changed = active.set_clip_enhance(cid, std::nullopt);
            sync_mutated(changed);
            invalidate_video_enhance_cache();
            return json_content({{"action", "set_enhance"}, {"clip_id", cid}, {"enhance", enhance_to_json(EnhanceConfig{})}});
        }
        EnhanceConfig cfg = c.enhance.value_or(EnhanceConfig{});
        if (ej.is_object()) {
            if (ej.contains("enabled") && ej["enabled"].is_boolean()) cfg.enabled = ej["enabled"].get<bool>();
            if (auto v = opt_num(ej, "strength")) cfg.strength = std::clamp(*v, 0.0, 1.0);
            if (ej.contains("max_long_edge") && ej["max_long_edge"].is_number_integer()) {
                cfg.max_long_edge = std::clamp(ej["max_long_edge"].get<int>(), 320, 2560);
            } else if (ej.contains("maxLongEdge") && ej["maxLongEdge"].is_number_integer()) {
                cfg.max_long_edge = std::clamp(ej["maxLongEdge"].get<int>(), 320, 2560);
            }
            if (ej.contains("max_short_edge") && ej["max_short_edge"].is_number_integer()) {
                cfg.max_short_edge = std::clamp(ej["max_short_edge"].get<int>(), 180, 1440);
            } else if (ej.contains("maxShortEdge") && ej["maxShortEdge"].is_number_integer()) {
                cfg.max_short_edge = std::clamp(ej["maxShortEdge"].get<int>(), 180, 1440);
            }
            if (ej.contains("mode") && ej["mode"].is_string()) {
                const std::string m = to_lower(trim_str(ej["mode"].get<std::string>()));
                if (!m.empty()) cfg.mode = m;
            }
        }
        const bool changed = active.set_clip_enhance(cid, cfg);
        sync_mutated(changed);
        invalidate_video_enhance_cache();
        return json_content({
            {"action", "set_enhance"},
            {"clip_id", cid},
            {"enhance", enhance_to_json(cfg)}
        });
    }

    // =========================================================================
    // #92. separate_vocals — Dual-stem vocal/background mix & stem WAV export
    // =========================================================================
    if (name == "separate_vocals") {
        const std::string action = to_lower(trim_str(args.value("action", "")));
        if (action != "set_mix" && action != "export_stems" && action != "clear") {
            throw ToolError("action must be set_mix, export_stems or clear.");
        }

        std::string stem_engine_arg;
        if (args.contains("stem_engine") && args["stem_engine"].is_string()) {
            stem_engine_arg = to_lower(trim_str(args["stem_engine"].get<std::string>()));
        } else if (args.contains("stemEngine") && args["stemEngine"].is_string()) {
            stem_engine_arg = to_lower(trim_str(args["stemEngine"].get<std::string>()));
        }
        if (!stem_engine_arg.empty() && !VoiceIsolation::is_valid_stem_engine(stem_engine_arg)) {
            throw ToolError("stem_engine must be auto, bsroformer, htdemucs_6stems, spleeter or dsp.");
        }

        auto collect_target_audio_ids = [&](const Clip& c, const Project& cur) {
            std::vector<std::string> snd_ids;
            if (c.kind == ClipKind::Audio) {
                if (!cur.is_track_locked(c.track_id)) snd_ids.push_back(c.id);
            } else if (c.link_id.has_value()) {
                for (const auto& o : cur.clips) {
                    if (o.kind == ClipKind::Audio && o.link_id == c.link_id && !cur.is_track_locked(o.track_id)) {
                        snd_ids.push_back(o.id);
                    }
                }
            }
            return snd_ids;
        };

        if (action == "clear" || action == "set_mix") {
            const auto& c = find_clip_arg(args, p);
            const auto snd_ids = collect_target_audio_ids(c, p);
            if (snd_ids.empty()) {
                throw ToolError("Target clip has no unlocked audio stream.");
            }
            if (action == "clear") {
                bool any = false;
                for (const auto& sid : snd_ids) {
                    if (active.set_clip_voice_isolation(sid, std::nullopt)) any = true;
                }
                sync_mutated(any);
                return json_content({
                    {"action", "clear"},
                    {"clip_id", c.id},
                    {"affected_clip_ids", snd_ids}
                });
            }

            std::string sep_mode;
            if (args.contains("sep_mode") && args["sep_mode"].is_string()) {
                sep_mode = to_lower(trim_str(args["sep_mode"].get<std::string>()));
                if (sep_mode != "vocals_only" && sep_mode != "remove_vocals" && sep_mode != "custom") {
                    throw ToolError("sep_mode must be vocals_only, remove_vocals or custom.");
                }
            }
            const auto vg_opt = opt_num(args, "vocal_gain");
            const auto bg_opt = opt_num(args, "background_gain");
            const auto amt_opt = opt_num(args, "amount");
            const bool en_opt = args.value("enabled", args.value("on", true));

            bool any = false;
            VoiceIsolation last_vi;
            for (const auto& sid : snd_ids) {
                const Clip* cur_s = active.project().find_clip(sid);
                VoiceIsolation vi = (cur_s && cur_s->voice_isolation.has_value())
                    ? *cur_s->voice_isolation
                    : VoiceIsolation{};
                vi.on = en_opt;
                if (!sep_mode.empty()) {
                    vi.sep_mode = sep_mode;
                    if (!vg_opt.has_value()) {
                        vi.vocal_gain = (sep_mode == "remove_vocals") ? 0.0 : 100.0;
                    }
                    if (!bg_opt.has_value()) {
                        vi.background_gain = (sep_mode == "vocals_only") ? 0.0 : 100.0;
                    }
                }
                if (vg_opt.has_value()) vi.vocal_gain = std::clamp(*vg_opt, 0.0, 200.0);
                if (bg_opt.has_value()) vi.background_gain = std::clamp(*bg_opt, 0.0, 200.0);
                if (amt_opt.has_value()) vi.amount = std::clamp(*amt_opt, 0.0, 100.0);
                if (!vi.sep_mode.has_value() && (vg_opt.has_value() || bg_opt.has_value())) {
                    vi.sep_mode = "custom";
                }
                if (active.set_clip_voice_isolation(sid, vi)) any = true;
                if (!stem_engine_arg.empty()) {
                    if (active.set_clip_voice_stem_engine(sid, stem_engine_arg)) any = true;
                }
                if (const Clip* updated_s = active.project().find_clip(sid); updated_s && updated_s->voice_isolation.has_value()) {
                    last_vi = *updated_s->voice_isolation;
                } else {
                    last_vi = vi;
                }
            }
            sync_mutated(any);

            const std::string eff_stem_engine = last_vi.stem_engine.value_or("auto");
            nlohmann::json vij = {
                {"on", last_vi.on},
                {"amount", round3(last_vi.amount)},
                {"stem_engine", eff_stem_engine}
            };
            if (last_vi.vocal_gain.has_value()) vij["vocal_gain"] = round3(*last_vi.vocal_gain);
            if (last_vi.background_gain.has_value()) vij["background_gain"] = round3(*last_vi.background_gain);
            if (last_vi.sep_mode.has_value()) vij["sep_mode"] = *last_vi.sep_mode;
            return json_content({
                {"action", "set_mix"},
                {"clip_id", c.id},
                {"affected_clip_ids", snd_ids},
                {"stem_engine", eff_stem_engine},
                {"neural_hook_registered", has_neural_stem_separator()},
                {"voice_isolation", vij}
            });
        }

        // action == "export_stems"
        std::string src_path;
        double insert_start = draft ? draft->playhead : playhead_load();
        std::string base_stem = "stems_" + generate_uuid().substr(0, 8);
        std::string clip_stem_engine = "auto";
        if (args.contains("clip_id") && args["clip_id"].is_string() && !trim_str(args["clip_id"].get<std::string>()).empty()) {
            const auto& c = find_clip_readonly(args, p);
            insert_start = c.start;
            if (c.voice_isolation.has_value() && c.voice_isolation->stem_engine.has_value()) {
                clip_stem_engine = *c.voice_isolation->stem_engine;
            } else if (c.link_id.has_value()) {
                for (const auto& o : p.clips) {
                    if (o.kind == ClipKind::Audio && o.link_id == c.link_id &&
                        o.voice_isolation.has_value() && o.voice_isolation->stem_engine.has_value()) {
                        clip_stem_engine = *o.voice_isolation->stem_engine;
                        break;
                    }
                }
            }
            if (c.asset_id.has_value()) {
                if (const auto* a = p.find_asset(*c.asset_id)) {
                    src_path = a->playable_path.value_or(a->path);
                    base_stem = fs::path(utf8_to_path(a->path)).stem().string();
                }
            }
        } else {
            for (const auto& c : p.clips) {
                if ((c.kind == ClipKind::Audio || c.kind == ClipKind::Video) && c.asset_id.has_value()) {
                    if (const auto* a = p.find_asset(*c.asset_id); a && (a->has_audio || a->kind == MediaKind::Audio)) {
                        src_path = a->playable_path.value_or(a->path);
                        insert_start = c.start;
                        base_stem = fs::path(utf8_to_path(a->path)).stem().string();
                        if (c.voice_isolation.has_value() && c.voice_isolation->stem_engine.has_value()) {
                            clip_stem_engine = *c.voice_isolation->stem_engine;
                        }
                        break;
                    }
                }
            }
        }
        if (src_path.empty()) throw ToolError("Provide clip_id with an audio-bearing media asset for export_stems.");

        const std::string eff_stem_engine = !stem_engine_arg.empty() ? stem_engine_arg : clip_stem_engine;

        const fs::path stems_dir = utf8_to_path(media_cache_root()) / "stems";
        std::error_code ec;
        fs::create_directories(stems_dir, ec);
        const std::string out_vocals = !trim_str(args.value("out_vocals_path", "")).empty()
            ? trim_str(args["out_vocals_path"].get<std::string>())
            : path_to_generic_utf8(stems_dir / (base_stem + "_vocals.wav"));
        const std::string out_bg = !trim_str(args.value("out_background_path", "")).empty()
            ? trim_str(args["out_background_path"].get<std::string>())
            : path_to_generic_utf8(stems_dir / (base_stem + "_background.wav"));

        StemExportResult sres;
        {
            MuUnlockGuard unlock(active_mu_lock_);
            sres = export_separated_stems(src_path, out_vocals, out_bg, eff_stem_engine);
        }
        if (!sres.ok) {
            throw ToolError("Failed to export separated stems: " + sres.error);
        }

        nlohmann::json imported_clips = nlohmann::json::array();
        if (args.value("import_to_timeline", false)) {
            bool mutated = false;
            const auto v_imp = import_wav_to_audio_timeline(active, sres.vocals_wav_path, base_stem + " (Vocals)", insert_start, args, &mutated);
            const auto b_imp = import_wav_to_audio_timeline(active, sres.bg_wav_path, base_stem + " (Accompaniment)", insert_start, nlohmann::json::object(), &mutated);
            sync_mutated(mutated);
            imported_clips.push_back({{"role", "vocals"}, {"asset_id", v_imp.asset_id}, {"clip_id", v_imp.clip_id}, {"track", v_imp.track_name}});
            imported_clips.push_back({{"role", "background"}, {"asset_id", b_imp.asset_id}, {"clip_id", b_imp.clip_id}, {"track", b_imp.track_name}});
        }

        const bool export_6stems_req = args.value("export_6stems", args.value("export6Stems", false));
        const bool fallback_from_yue2 = (eff_stem_engine == "bsroformer" || eff_stem_engine == "htdemucs_6stems");
        return json_content({
            {"action", "export_stems"},
            {"ok", true},
            {"vocals_path", sres.vocals_wav_path},
            {"background_path", sres.bg_wav_path},
            {"duration_sec", round3(sres.duration_sec)},
            {"sample_rate", sres.sample_rate},
            {"channels", sres.channels},
            {"stem_engine", eff_stem_engine},
            {"requested_engine", eff_stem_engine},
            {"backend_used", sres.engine},
            {"export_6stems", export_6stems_req},
            {"headless_fallback", fallback_from_yue2},
            {"note", fallback_from_yue2 ? "bsroformer/htdemucs_6stems require the DirectCut Desktop YuE2 bridge; fell back to built-in C++ separator." : ""},
            {"used_onnx", sres.used_onnx},
            {"engine", sres.engine},
            {"imported_clips", imported_clips}
        });
    }

    // =========================================================================
    // #93. generate_speech — Multilingual TTS & Few-Shot Voice Cloning
    // =========================================================================
    if (name == "generate_speech") {
        const std::string action = to_lower(trim_str(args.value("action", "")));
        if (action != "list_voices" && action != "synthesize") {
            throw ToolError("action must be list_voices or synthesize.");
        }

        if (action == "list_voices") {
            const auto voices = list_tts_voices();
            nlohmann::json arr = nlohmann::json::array();
            for (const auto& v : voices) {
                arr.push_back({
                    {"id", v.id},
                    {"name", v.name},
                    {"language", v.language},
                    {"gender", v.gender},
                    {"engine", v.engine}
                });
            }
            return json_content({
                {"action", "list_voices"},
                {"count", arr.size()},
                {"voices", std::move(arr)}
            });
        }

        SpeechSynthesisRequest req;
        req.text = trim_str(args.value("text", ""));
        if (req.text.empty()) throw ToolError("text is required for generate_speech(synthesize).");
        req.language = trim_str(args.value("language", "zh-CN"));
        if (req.language.empty()) req.language = "zh-CN";
        req.voice_id = trim_str(args.value("voice_id", ""));
        req.speed = std::clamp(opt_num(args, "speed").value_or(1.0), 0.5, 2.0);
        req.pitch_semitones = std::clamp(opt_num(args, "pitch_semitones").value_or(0.0), -12.0, 12.0);
        req.clone_ref_audio_path = trim_str(args.value("clone_ref_audio_path", ""));
        req.out_wav_path = trim_str(args.value("out_wav_path", ""));
        std::string engine_req = to_lower(trim_str(args.value("engine", "auto")));
        if (engine_req.empty()) engine_req = "auto";
        if (engine_req != "auto" && engine_req != "kokoro" && engine_req != "chatterbox" &&
            engine_req != "pocket" && engine_req != "sapi5") {
            throw ToolError("engine must be auto, kokoro, chatterbox, pocket or sapi5.");
        }
        req.engine = engine_req;
        if (req.out_wav_path.empty()) {
            const fs::path tts_dir = utf8_to_path(media_cache_root()) / "tts";
            std::error_code ec;
            fs::create_directories(tts_dir, ec);
            req.out_wav_path = path_to_generic_utf8(tts_dir / ("tts_" + generate_uuid().substr(0, 8) + ".wav"));
        }

        const double tl_start = opt_num(args, "timeline_start").value_or(draft ? draft->playhead : playhead_load());
        SpeechSynthesisResult sres;
        {
            MuUnlockGuard unlock(active_mu_lock_);
            sres = synthesize_speech(req);
        }
        if (!sres.ok) {
            throw ToolError("Speech synthesis failed: " + sres.error);
        }

        nlohmann::json resp = {
            {"action", "synthesize"},
            {"ok", true},
            {"out_wav_path", sres.out_wav_path},
            {"voice_used", sres.voice_used},
            {"engine_requested", req.engine},
            {"engine_used", sres.engine_used},
            {"backend_note", sres.backend_note},
            {"voice_cloned", sres.voice_cloned},
            {"duration_sec", round3(sres.duration_sec)},
            {"ref_f0_hz", round3(sres.ref_f0_hz)},
            {"syn_f0_hz", round3(sres.syn_f0_hz)},
            {"sample_rate", sres.sample_rate},
            {"channels", sres.channels}
        };

        if (args.value("add_to_timeline", true)) {
            bool mutated = false;
            const auto imp = import_wav_to_audio_timeline(
                active, sres.out_wav_path, "TTS: " + req.text.substr(0, 24), tl_start, args, &mutated
            );
            sync_mutated(mutated);
            resp["asset_id"] = imp.asset_id;
            resp["clip_id"] = imp.clip_id;
            resp["track"] = imp.track_name;
        }
        return json_content(resp);
    }

    // =========================================================================
    // #94. record_voiceover — Live Mic Capture, VU Meter & 8 Voice FX + Clean
    // =========================================================================
    if (name == "record_voiceover") {
        const std::string action = to_lower(trim_str(args.value("action", "")));
        if (action != "list_devices" && action != "start" && action != "pause" &&
            action != "resume" && action != "stop" && action != "meter" &&
            action != "set_voice_fx") {
            throw ToolError("action must be list_devices, start, pause, resume, stop, meter or set_voice_fx.");
        }

        VoiceoverRecorder& rec = shared_voiceover_recorder();

        if (action == "list_devices") {
            const auto devs = VoiceoverRecorder::enumerate_input_devices();
            nlohmann::json arr = nlohmann::json::array();
            for (const auto& d : devs) {
                arr.push_back({{"id", d.id}, {"name", d.name}, {"is_default", d.is_default}});
            }
            return json_content({{"action", "list_devices"}, {"count", arr.size()}, {"devices", std::move(arr)}});
        }

        if (action == "meter") {
            return json_content({{"action", "meter"}, {"meter", voiceover_meter_to_json(rec.get_meter())}});
        }

        if (action == "start") {
            std::string out_wav = trim_str(args.value("out_wav_path", ""));
            if (out_wav.empty()) {
                const fs::path vo_dir = utf8_to_path(media_cache_root()) / "voiceover";
                std::error_code ec;
                fs::create_directories(vo_dir, ec);
                out_wav = path_to_generic_utf8(vo_dir / ("vo_" + generate_uuid().substr(0, 8) + ".wav"));
            }
            const std::string dev = trim_str(args.value("device_name", ""));
            const bool synth = args.value("synthetic_test_mode", false);
            if (!rec.start(out_wav, dev, synth)) {
                throw ToolError("Failed to start voiceover recording: " + rec.last_error());
            }
            return json_content({
                {"action", "start"},
                {"ok", true},
                {"output_path", out_wav},
                {"synthetic_test_mode", synth},
                {"meter", voiceover_meter_to_json(rec.get_meter())}
            });
        }

        if (action == "pause") {
            const bool ok = rec.pause();
            if (!ok) throw ToolError("Cannot pause voiceover recording: " + rec.last_error());
            return json_content({{"action", "pause"}, {"ok", true}, {"meter", voiceover_meter_to_json(rec.get_meter())}});
        }

        if (action == "resume") {
            const bool ok = rec.resume();
            if (!ok) throw ToolError("Cannot resume voiceover recording: " + rec.last_error());
            return json_content({{"action", "resume"}, {"ok", true}, {"meter", voiceover_meter_to_json(rec.get_meter())}});
        }

        if (action == "stop") {
            const double tl_start = opt_num(args, "timeline_start").value_or(draft ? draft->playhead : playhead_load());
            VoiceoverMeter meter;
            {
                MuUnlockGuard unlock(active_mu_lock_);
                meter = rec.stop();
            }
            nlohmann::json resp = {
                {"action", "stop"},
                {"ok", true},
                {"output_path", meter.output_path},
                {"samples_written", meter.samples_written},
                {"elapsed_sec", round3(meter.elapsed_sec)},
                {"meter", voiceover_meter_to_json(meter)}
            };
            std::error_code ec;
            if (args.value("add_to_timeline", true) && !meter.output_path.empty() &&
                fs::exists(utf8_to_path(meter.output_path), ec)) {
                bool mutated = false;
                const auto imp = import_wav_to_audio_timeline(
                    active, meter.output_path, "Voiceover", tl_start, args, &mutated
                );
                sync_mutated(mutated);
                resp["asset_id"] = imp.asset_id;
                resp["clip_id"] = imp.clip_id;
                resp["track"] = imp.track_name;
                resp["duration_sec"] = round3(imp.duration_sec);
            }
            return json_content(resp);
        }

        // action == "set_voice_fx"
        const auto& c = find_clip_arg(args, p);
        std::vector<std::string> snd_ids;
        if (c.kind == ClipKind::Audio) {
            snd_ids.push_back(c.id);
        } else if (c.link_id.has_value()) {
            for (const auto& o : p.clips) {
                if (o.kind == ClipKind::Audio && o.link_id == c.link_id && !p.is_track_locked(o.track_id)) {
                    snd_ids.push_back(o.id);
                }
            }
        }
        if (snd_ids.empty()) {
            throw ToolError("set_voice_fx requires an audio clip or video clip with unlocked linked audio.");
        }

        const nlohmann::json& fxj = args.contains("voice_fx") ? args["voice_fx"] : args;
        if (fxj.is_null() || (fxj.is_object() && fxj.value("remove", false))) {
            bool any = false;
            for (const auto& sid : snd_ids) {
                if (active.set_clip_voice_fx(sid, std::nullopt)) any = true;
            }
            sync_mutated(any);
            return json_content({
                {"action", "set_voice_fx"},
                {"clip_id", c.id},
                {"affected_clip_ids", snd_ids},
                {"voice_fx", voice_fx_to_json(VoiceFxConfig{})}
            });
        }
        if (!fxj.is_object()) throw ToolError("voice_fx must be an object or null.");

        VoiceFxConfig last_cfg;
        bool any = false;
        for (const auto& sid : snd_ids) {
            const Clip* cur_s = active.project().find_clip(sid);
            VoiceFxConfig cfg = (cur_s && cur_s->voice_fx.has_value()) ? *cur_s->voice_fx : VoiceFxConfig{};
            if (fxj.contains("preset") && fxj["preset"].is_string()) {
                const std::string pr = to_lower(trim_str(fxj["preset"].get<std::string>()));
                if (!VoiceFxConfig::is_known_preset(pr)) {
                    throw ToolError("Unknown voice_fx preset '" + pr + "'. Valid: none, chipmunk, robot, telephone, radio, megaphone, deep, echo, cathedral.");
                }
                cfg.preset = pr;
                if (!fxj.contains("enabled") && pr != "none") cfg.enabled = true;
            }
            if (fxj.contains("enabled") && fxj["enabled"].is_boolean()) cfg.enabled = fxj["enabled"].get<bool>();
            if (auto v = opt_num(fxj, "intensity")) cfg.intensity = std::clamp(*v, 0.0, 2.0);
            if (auto v = opt_num(fxj, "pitch_semitones")) cfg.pitch_semitones = std::clamp(*v, -12.0, 12.0);
            else if (auto v2 = opt_num(fxj, "pitchSemitones")) cfg.pitch_semitones = std::clamp(*v2, -12.0, 12.0);
            if (fxj.contains("one_click_clean") && fxj["one_click_clean"].is_boolean()) cfg.one_click_clean = fxj["one_click_clean"].get<bool>();
            else if (fxj.contains("oneClickClean") && fxj["oneClickClean"].is_boolean()) cfg.one_click_clean = fxj["oneClickClean"].get<bool>();
            last_cfg = cfg;
            if (active.set_clip_voice_fx(sid, cfg)) any = true;
        }
        sync_mutated(any);
        return json_content({
            {"action", "set_voice_fx"},
            {"clip_id", c.id},
            {"affected_clip_ids", snd_ids},
            {"voice_fx", voice_fx_to_json(last_cfg)}
        });
    }

    // =========================================================================
    // #95. manage_proxies — 1/4-res All-Intra 4K Media Proxies
    // =========================================================================
    if (name == "manage_proxies") {
        const std::string action = to_lower(trim_str(args.value("action", "")));
        if (action != "set_enabled" && action != "status" && action != "build" && action != "purge") {
            throw ToolError("action must be set_enabled, status, build or purge.");
        }

        if (action == "set_enabled") {
            if (!args.contains("enabled") || !args["enabled"].is_boolean()) {
                throw ToolError("enabled (boolean) is required for manage_proxies(set_enabled).");
            }
            const bool en = args["enabled"].get<bool>();
            const bool changed = active.set_proxy_enabled(en);
            sync_mutated(changed);
            return json_content({
                {"action", "set_enabled"},
                {"proxy_enabled", active.project().is_proxy_enabled()}
            });
        }

        const bool has_asset = args.contains("asset_id") && args["asset_id"].is_string() && !trim_str(args["asset_id"].get<std::string>()).empty();

        if (action == "status") {
            if (has_asset) {
                const auto& a = find_asset_arg(args, p);
                const ProxyStatus st = get_proxy_status(a.path);
                return json_content({
                    {"action", "status"},
                    {"proxy_enabled", p.is_proxy_enabled()},
                    {"cache_dir", proxy_cache_dir()},
                    {"item", proxy_status_to_json(st, a.id, a.name)}
                });
            }
            nlohmann::json items = nlohmann::json::array();
            for (const auto& a : p.assets) {
                if (a.kind != MediaKind::Video) continue;
                items.push_back(proxy_status_to_json(get_proxy_status(a.path), a.id, a.name));
            }
            return json_content({
                {"action", "status"},
                {"proxy_enabled", p.is_proxy_enabled()},
                {"cache_dir", proxy_cache_dir()},
                {"count", items.size()},
                {"items", std::move(items)}
            });
        }

        if (action == "build") {
            const bool is_async = args.value("async", false);
            std::vector<std::pair<std::string, std::string>> targets; // {asset_id, asset_path}
            if (has_asset) {
                const auto& a = find_asset_arg(args, p);
                if (a.kind != MediaKind::Video) {
                    throw ToolError("Proxies are only built for video assets.");
                }
                targets.emplace_back(a.id, a.path);
            } else {
                for (const auto& a : p.assets) {
                    if (a.kind == MediaKind::Video) targets.emplace_back(a.id, a.path);
                }
            }

            if (is_async) {
                Project subset = p;
                if (has_asset && !targets.empty()) {
                    std::vector<MediaAsset> only;
                    for (const auto& a : p.assets) {
                        if (a.id == targets[0].first) only.push_back(a);
                    }
                    subset.assets = std::move(only);
                }
                const size_t queued = build_project_proxies_async(subset);
                return json_content({
                    {"action", "build"},
                    {"async", true},
                    {"queued", queued},
                    {"target_count", targets.size()}
                });
            }

            std::vector<std::pair<std::string, ProxyStatus>> results;
            {
                MuUnlockGuard unlock(active_mu_lock_);
                results.reserve(targets.size());
                for (const auto& [aid, apath] : targets) {
                    results.emplace_back(aid, build_proxy(apath));
                }
            }
            nlohmann::json items = nlohmann::json::array();
            bool any_mut = false;
            for (const auto& [aid, pst] : results) {
                std::string aname;
                if (const auto* ast = active.project().find_asset(aid)) {
                    aname = ast->name;
                    if (pst.state == ProxyState::Ready && !pst.proxy_path.empty()) {
                        if (active.set_asset_proxy_path(aid, pst.proxy_path)) any_mut = true;
                    }
                }
                items.push_back(proxy_status_to_json(pst, aid, aname));
            }
            sync_mutated(any_mut);
            return json_content({
                {"action", "build"},
                {"async", false},
                {"count", items.size()},
                {"items", std::move(items)}
            });
        }

        // action == "purge"
        if (has_asset) {
            const auto& a = find_asset_arg(args, p);
            const std::string aid = a.id;
            const std::string apath = a.path;
            size_t removed = 0;
            {
                MuUnlockGuard unlock(active_mu_lock_);
                wait_proxies_idle(2000);
                decoders_.clear();
                ScrubCache::clear_shared_pool();
                removed = purge_proxies(apath);
            }
            const bool changed = active.set_asset_proxy_path(aid, std::nullopt);
            sync_mutated(changed);
            return json_content({
                {"action", "purge"},
                {"asset_id", aid},
                {"removed_files", removed}
            });
        }

        size_t removed = 0;
        {
            MuUnlockGuard unlock(active_mu_lock_);
            wait_proxies_idle(2000);
            decoders_.clear();
            ScrubCache::clear_shared_pool();
            removed = purge_proxies("");
        }
        bool changed = false;
        std::vector<std::string> ids;
        for (const auto& a : active.project().assets) ids.push_back(a.id);
        for (const auto& aid : ids) {
            if (active.set_asset_proxy_path(aid, std::nullopt)) changed = true;
        }
        sync_mutated(changed);
        return json_content({
            {"action", "purge"},
            {"removed_files", removed}
        });
    }

    return std::nullopt;
}

} // namespace directcut
