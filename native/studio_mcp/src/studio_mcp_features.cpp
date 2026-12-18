// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directstudio/studio_mcp_engine.hpp"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <unordered_map>

#include "directcut/room_io.hpp"
#include "directstudio/prompt_compiler.hpp"
#include "directstudio/studio_extensions.hpp"
#include "directstudio/studio_features.hpp"
#include "directstudio/studio_templates.hpp"
#include "directstudio/tela_runtime.hpp"

namespace fs = std::filesystem;

namespace directstudio {

namespace {

std::string lower_ascii_mf(std::string s) {
    for (char& c : s) {
        if (static_cast<unsigned char>(c) < 0x80) {
            c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
        }
    }
    return s;
}

} // namespace

std::optional<nlohmann::json> StudioMcpEngine::dispatch_features_tool(
    const std::string& name,
    const nlohmann::json& args) {
    if (name == "manage_templates") {
        const std::string action = lower_ascii_mf(args.value("action", "list"));
        std::string ws;
        {
            std::lock_guard<std::mutex> lk(mu_);
            ws = workspace_dir_;
        }

        if (action == "list") {
            const auto all = list_all_studio_templates(ws);
            nlohmann::json arr = nlohmann::json::array();
            int custom_count = 0;
            int builtin_count = 0;
            for (const auto& t : all) {
                if (t.builtin) ++builtin_count;
                else ++custom_count;
                arr.push_back(to_json(t));
            }
            return tool_ok({
                {"ok", true},
                {"count", arr.size()},
                {"builtinCount", builtin_count},
                {"customCount", custom_count},
                {"templates", std::move(arr)}
            });
        }

        if (action == "get") {
            const std::string tid = args.value("templateId", "");
            if (tid.empty()) return tool_error("manage_templates(action='get') requires 'templateId'");
            for (const auto& bi : list_studio_templates()) {
                if (lower_ascii_mf(bi.id) == lower_ascii_mf(tid)) {
                    auto proj = instantiate_studio_template(bi.id, bi.name);
                    nlohmann::json shots_preview = nlohmann::json::array();
                    if (proj.has_value()) {
                        for (const auto& s : proj->shots) {
                            shots_preview.push_back({
                                {"code", s.code},
                                {"title", s.title},
                                {"mode", to_string(s.mode)},
                                {"aspectRatio", s.video_aspect_ratio},
                                {"resolution", s.video_resolution},
                                {"dialogue", s.dialogue}
                            });
                        }
                    }
                    return tool_ok({
                        {"ok", true},
                        {"template", to_json(bi)},
                        {"hasStage3D", proj.has_value() && proj->extra_fields.contains("stage3d")},
                        {"shotsPreview", std::move(shots_preview)}
                    });
                }
            }
            std::string fpath;
            std::string err;
            auto bundle = load_custom_template_bundle(ws, tid, &fpath, &err);
            if (!bundle.has_value()) return tool_error(err);
            nlohmann::json shots_preview = nlohmann::json::array();
            if (bundle->contains("projectSnapshot") && bundle->at("projectSnapshot").contains("shots")) {
                for (const auto& s : bundle->at("projectSnapshot").at("shots")) {
                    shots_preview.push_back({
                        {"code", s.value("code", "")},
                        {"title", s.value("title", "")},
                        {"mode", s.value("mode", "")},
                        {"aspectRatio", s.value("videoAspectRatio", "")},
                        {"resolution", s.value("videoResolution", "")},
                        {"dialogue", s.value("dialogue", "")}
                    });
                }
            }
            return tool_ok({
                {"ok", true},
                {"template", bundle->at("meta")},
                {"filePath", fpath},
                {"shotsPreview", std::move(shots_preview)}
            });
        }

        if (action == "save_current") {
            StudioProject proj;
            {
                std::lock_guard<std::mutex> lk(mu_);
                proj = model_.project();
            }
            std::string file_path;
            std::string err;
            auto saved = save_custom_template_file(ws, proj, args, &file_path, &err);
            if (!saved.has_value()) return tool_error(err);
            return tool_ok({
                {"ok", true},
                {"template", to_json(*saved)},
                {"filePath", file_path}
            });
        }

        if (action == "instantiate") {
            const std::string tid = args.value("templateId", "");
            if (tid.empty()) return tool_error("manage_templates(action='instantiate') requires 'templateId'");
            const std::string pname = args.value("projectName", "");
            std::string err;
            auto proj_opt = instantiate_any_template(ws, tid, pname, &err);
            if (!proj_opt.has_value()) return tool_error(err);

            std::lock_guard<std::mutex> lk(mu_);
            StudioProject p = std::move(*proj_opt);
            p.tela_config = model_.project().tela_config;
            p.tela_config.output_dir = resolve_work_path("", "outputs");
            p.sanitize();
            model_.reset(p, "");
            model_.sync_canvas_from_project(false);
            runtime_.set_config(model_.project().tela_config);
            record_recent_project(workspace_dir_, model_.project(), "", "", tid);
            return tool_ok({
                {"ok", true},
                {"templateId", tid},
                {"projectId", model_.project().id},
                {"name", model_.project().name},
                {"shotCount", model_.project().shots.size()},
                {"assetCount", model_.project().assets.size()},
                {"subtitleCount", model_.project().subtitles.size()},
                {"project", to_json(model_.project())}
            });
        }

        if (action == "delete") {
            const std::string tid = args.value("templateId", "");
            if (tid.empty()) return tool_error("manage_templates(action='delete') requires 'templateId'");
            std::string err;
            if (!delete_custom_template_file(ws, tid, &err)) {
                return tool_error(err);
            }
            return tool_ok({{"ok", true}, {"deletedTemplateId", tid}});
        }

        if (action == "export_json") {
            const std::string tid = args.value("templateId", "");
            if (tid.empty()) return tool_error("manage_templates(action='export_json') requires 'templateId'");
            std::string err;
            auto bundle = export_template_bundle_json(ws, tid, &err);
            if (!bundle.has_value()) return tool_error(err);
            return tool_ok({
                {"ok", true},
                {"templateId", tid},
                {"templateJson", bundle->dump(2)},
                {"bundle", std::move(*bundle)}
            });
        }

        if (action == "import_json") {
            if (!args.contains("templateJson")) {
                return tool_error("manage_templates(action='import_json') requires 'templateJson'");
            }
            nlohmann::json parsed;
            if (args.at("templateJson").is_string()) {
                try {
                    parsed = nlohmann::json::parse(args.at("templateJson").get<std::string>());
                } catch (const std::exception& e) {
                    return tool_error(std::string("Invalid templateJson string: ") + e.what());
                }
            } else if (args.at("templateJson").is_object()) {
                parsed = args.at("templateJson");
            } else {
                return tool_error("templateJson must be a JSON string or object");
            }
            std::string fpath;
            std::string err;
            auto meta = import_custom_template_json(ws, parsed, &fpath, &err);
            if (!meta.has_value()) return tool_error(err);
            return tool_ok({
                {"ok", true},
                {"template", to_json(*meta)},
                {"filePath", fpath}
            });
        }

        return tool_error("Unknown manage_templates action: " + action);
    }

    if (name == "manage_stage3d") {
        const std::string action = lower_ascii_mf(args.value("action", "get"));
        const auto preset_ids = list_stage3d_preset_ids();

        if (action == "get") {
            std::lock_guard<std::mutex> lk(mu_);
            const auto& ef = model_.project().extra_fields;
            const bool has_saved = ef.is_object() && ef.contains("stage3d") && ef.at("stage3d").is_object();
            nlohmann::json st = has_saved
                ? normalize_stage3d_state(ef.at("stage3d"))
                : *make_stage3d_preset_json("rooftop_noir");
            return tool_ok({
                {"ok", true},
                {"persisted", has_saved},
                {"presets", preset_ids},
                {"stage3d", std::move(st)}
            });
        }

        if (action == "load_preset") {
            const std::string pid = args.value("presetId", "");
            if (pid.empty()) return tool_error("manage_stage3d(action='load_preset') requires 'presetId'");
            auto preset = make_stage3d_preset_json(pid);
            if (!preset.has_value()) {
                return tool_error("Unknown Stage3D presetId: " + pid);
            }
            std::lock_guard<std::mutex> lk(mu_);
            model_.begin_transaction("stage3d_load_preset");
            model_.project_mut_unsafe().extra_fields["stage3d"] = *preset;
            model_.commit_transaction();
            return tool_ok({
                {"ok", true},
                {"presetId", pid},
                {"stage3d", *preset}
            });
        }

        if (action == "update") {
            if (!args.contains("stage3d") || !args.at("stage3d").is_object()) {
                return tool_error("manage_stage3d(action='update') requires 'stage3d' object");
            }
            std::lock_guard<std::mutex> lk(mu_);
            nlohmann::json merged = normalize_stage3d_state(args.at("stage3d"));
            model_.begin_transaction("stage3d_update");
            model_.project_mut_unsafe().extra_fields["stage3d"] = merged;
            model_.commit_transaction();
            return tool_ok({
                {"ok", true},
                {"stage3d", std::move(merged)}
            });
        }

        if (action == "capture_to_shot") {
            const std::string cap_path = args.value("capturedImagePath", "");
            if (!cap_path.empty() && !fs::exists(directcut::utf8_to_path(cap_path))) {
                return tool_error("capturedImagePath not found: " + cap_path);
            }

            std::lock_guard<std::mutex> lk(mu_);
            model_.begin_transaction("stage3d_capture_to_shot");
            try {
                nlohmann::json st;
                if (args.contains("stage3d") && args.at("stage3d").is_object()) {
                    st = normalize_stage3d_state(args.at("stage3d"));
                } else if (args.contains("presetId") && args.at("presetId").is_string() && !args.at("presetId").get<std::string>().empty()) {
                    auto pr = make_stage3d_preset_json(args.at("presetId").get<std::string>());
                    if (!pr.has_value()) {
                        model_.rollback_transaction();
                        return tool_error("Unknown Stage3D presetId: " + args.at("presetId").get<std::string>());
                    }
                    st = std::move(*pr);
                } else if (model_.project().extra_fields.is_object() &&
                           model_.project().extra_fields.contains("stage3d") &&
                           model_.project().extra_fields.at("stage3d").is_object()) {
                    st = normalize_stage3d_state(model_.project().extra_fields.at("stage3d"));
                } else {
                    st = *make_stage3d_preset_json("rooftop_noir");
                }

                const std::string cam_id = args.value("cameraId", st.value("activeCameraId", ""));
                if (!cam_id.empty()) st["activeCameraId"] = cam_id;
                st["updatedAt"] = current_iso8601_utc();
                model_.project_mut_unsafe().extra_fields["stage3d"] = st;

                std::string prompt = args.value("compiledPrompt", "");
                if (prompt.empty()) {
                    prompt = compile_stage3d_camera_prompt(st, cam_id);
                }

                std::string asset_id;
                if (!cap_path.empty()) {
                    const MediaProbeInfo pb = probe_media_file(cap_path, false);
                    StudioAsset a;
                    a.kind = AssetKind::Scene;
                    a.name = "Stage3D_" + st.value("presetId", "scene") + (cam_id.empty() ? "" : ("_" + cam_id));
                    a.file_path = cap_path;
                    a.prompt = prompt;
                    a.tags = {"stage3d", "blocking", st.value("presetId", "scene")};
                    if (pb.ok) {
                        a.width = pb.width;
                        a.height = pb.height;
                    }
                    asset_id = model_.add_asset(std::move(a));
                }

                std::string target_shot_id = args.value("shotId", "");
                const bool create_new = args.value("createNewShot", false) ||
                                        target_shot_id.empty() ||
                                        model_.project().find_shot(target_shot_id) == nullptr;

                if (create_new) {
                    StudioShot ns;
                    ns.title = "3D 调度 · " + st.value("sceneName", "导演机位");
                    ns.mode = asset_id.empty() ? ShotMode::T2VA : ShotMode::I2VA;
                    ns.prompt = prompt;
                    ns.scene_tag = "SC_3D";
                    const bool is_vert = model_.project().target_height > model_.project().target_width;
                    ns.video_aspect_ratio = is_vert ? "9:16" : "16:9";
                    ns.video_resolution = "768p";
                    const auto dims = resolve_video_preset_dims(ns.video_resolution, ns.video_aspect_ratio);
                    ns.width = dims.first;
                    ns.height = dims.second;
                    ns.frames = frames_from_duration_sec(3.0, 24.0);
                    if (!asset_id.empty()) {
                        ns.first_frame_asset_id = asset_id;
                        ns.refs.push_back({asset_id, "ref", "match", 1.0});
                    }
                    target_shot_id = model_.add_shot(std::move(ns), -1);
                } else {
                    const StudioShot* existing = model_.project().find_shot(target_shot_id);
                    nlohmann::json patch = {{"prompt", prompt}};
                    if (!asset_id.empty()) {
                        patch["firstFrameAssetId"] = asset_id;
                        if (existing && (existing->mode == ShotMode::T2VA || existing->mode == ShotMode::Image)) {
                            patch["mode"] = "i2va";
                        }
                    }
                    model_.update_shot(target_shot_id, patch);
                    if (!asset_id.empty()) {
                        std::vector<ShotRefBinding> refs = model_.project().find_shot(target_shot_id)->refs;
                        const bool has_ref = std::any_of(refs.begin(), refs.end(), [&](const ShotRefBinding& r) {
                            return r.asset_id == asset_id;
                        });
                        if (!has_ref) refs.push_back({asset_id, "ref", "match", 1.0});
                        model_.bind_shot_refs(target_shot_id, asset_id, std::nullopt, refs);
                    }
                }

                model_.sync_canvas_from_project(false);
                model_.commit_transaction();

                const StudioShot* final_shot = model_.project().find_shot(target_shot_id);
                return tool_ok({
                    {"ok", true},
                    {"shotId", target_shot_id},
                    {"assetId", asset_id},
                    {"compiledPrompt", prompt},
                    {"createdNewShot", create_new},
                    {"stage3d", st},
                    {"shot", final_shot ? to_json(*final_shot) : nlohmann::json(nullptr)},
                    {"canvasRevision", model_.project().canvas.revision}
                });
            } catch (const std::exception& e) {
                model_.rollback_transaction();
                return tool_error(std::string("manage_stage3d(capture_to_shot) failed: ") + e.what());
            }
        }

        return tool_error("Unknown manage_stage3d action: " + action);
    }

    if (name == "adapt_short_drama") {
        const std::string action = lower_ascii_mf(args.value("action", "list_samples"));

        if (action == "list_samples") {
            const auto samples = list_adapt_samples_json();
            return tool_ok({
                {"ok", true},
                {"count", samples.size()},
                {"samples", samples}
            });
        }

        if (action == "analyze") {
            std::string err;
            nlohmann::json res = analyze_adapt_source(args, &err);
            if (res.empty()) return tool_error(err);
            return tool_ok(std::move(res));
        }

        if (action == "draft_script") {
            std::string err;
            nlohmann::json res = draft_adapt_script(args, &err);
            if (res.empty()) return tool_error(err);
            return tool_ok(std::move(res));
        }

        if (action == "build_project") {
            nlohmann::json draft;
            if (args.contains("shots") && args.at("shots").is_array() && !args.at("shots").empty()) {
                draft = {
                    {"title", args.value("projectName", args.value("title", "短剧改编工程"))},
                    {"aspectRatio", args.value("aspectRatio", "9:16")},
                    {"resolution", args.value("aspectRatio", "9:16") == "16:9" ? "768p" : "544p"},
                    {"style", args.value("style", "电影写实 35mm")},
                    {"characters", args.contains("characters") && args.at("characters").is_array() ? args.at("characters") : nlohmann::json::array()},
                    {"scenes", args.contains("scenes") && args.at("scenes").is_array() ? args.at("scenes") : nlohmann::json::array()},
                    {"shots", args.at("shots")}
                };
            } else {
                std::string err;
                draft = draft_adapt_script(args, &err);
                if (draft.empty()) return tool_error(err);
            }

            const std::string proj_name = args.value("projectName", draft.value("title", "短剧改编工程"));
            const std::string ratio = draft.value("aspectRatio", "9:16");
            const std::string res_tier = draft.value("resolution", ratio == "16:9" ? "768p" : "544p");

            std::lock_guard<std::mutex> lk(mu_);
            StudioProject fresh = StudioProject::make_default(proj_name);
            fresh.target_width = (ratio == "16:9") ? 1920 : 1088;
            fresh.target_height = (ratio == "16:9") ? 1088 : 1920;
            fresh.target_fps = 24.0;
            fresh.tela_config = model_.project().tela_config;
            fresh.tela_config.output_dir = resolve_work_path("", "outputs");
            model_.reset(std::move(fresh), "");
            model_.begin_transaction("adapt_build_project");

            std::unordered_map<std::string, std::string> name_to_asset_id;
            if (draft.contains("characters") && draft.at("characters").is_array()) {
                for (const auto& ch : draft.at("characters")) {
                    if (!ch.is_object()) continue;
                    const std::string cname = ch.value("name", "");
                    if (cname.empty()) continue;
                    StudioAsset a;
                    a.kind = AssetKind::Character;
                    a.name = cname;
                    a.prompt = ch.value("visualPrompt", ch.value("prompt", ""));
                    a.tags = {"adapt", "character", ch.value("role", "")};
                    const std::string aid = model_.add_asset(std::move(a));
                    name_to_asset_id[lower_ascii_mf(cname)] = aid;
                }
            }
            if (draft.contains("scenes") && draft.at("scenes").is_array()) {
                for (const auto& sc : draft.at("scenes")) {
                    if (!sc.is_object()) continue;
                    const std::string sname = sc.value("name", "");
                    if (sname.empty()) continue;
                    StudioAsset a;
                    a.kind = AssetKind::Scene;
                    a.name = sname;
                    a.prompt = sc.value("visualPrompt", sc.value("prompt", ""));
                    a.tags = {"adapt", "scene", sc.value("tag", "")};
                    const std::string aid = model_.add_asset(std::move(a));
                    name_to_asset_id[lower_ascii_mf(sname)] = aid;
                }
            }

            std::vector<std::string> created_shot_ids;
            for (const auto& item : draft.at("shots")) {
                if (!item.is_object()) continue;
                StudioShot s;
                s.code = item.value("code", "");
                s.title = item.value("title", "改编镜头");
                s.scene_tag = item.value("sceneTag", "SC01");
                s.speaker = item.value("speaker", "");
                s.dialogue = item.value("dialogue", "");
                s.prompt = item.value("prompt", "");
                s.audio_prompt = item.value("audioPrompt", "");
                if (s.prompt.empty()) s.prompt = "Natural bright cinematic medium shot, clean matte skin.";
                if (auto m = parse_shot_mode(item.value("mode", "t2va"))) s.mode = *m;
                s.video_aspect_ratio = ratio;
                s.video_resolution = res_tier;
                const auto dims = resolve_video_preset_dims(res_tier, ratio);
                s.width = dims.first;
                s.height = dims.second;
                s.fps = 24.0;
                s.frames = frames_from_duration_sec(item.value("durationSec", 3.0), 24.0);
                if (item.contains("cutToNext") && item.at("cutToNext").is_object()) {
                    const auto& c = item.at("cutToNext");
                    const std::string k = c.value("kind", "");
                    if (k == "action" || k == "reaction") {
                        s.cut_to_next.kind = k;
                        s.cut_to_next.lead_out = c.value("leadOut", "");
                        s.cut_to_next.next_frame = c.value("nextFrame", "");
                        s.cut_to_next.match = c.value("match", "");
                    }
                }
                if (item.contains("refNames") && item.at("refNames").is_array()) {
                    for (const auto& rn : item.at("refNames")) {
                        if (!rn.is_string()) continue;
                        auto it = name_to_asset_id.find(lower_ascii_mf(rn.get<std::string>()));
                        if (it != name_to_asset_id.end()) {
                            s.refs.push_back({it->second, "ref", "match", 1.0});
                        }
                    }
                }
                created_shot_ids.push_back(model_.add_shot(std::move(s), -1));
            }

            // Generate subtitles from shot dialogues
            std::vector<StudioSubtitleCue> cues;
            double cursor = 0.0;
            for (const auto& s : model_.project().shots) {
                const double dur = std::max(0.5, static_cast<double>(std::max(5, s.frames)) / std::max(1.0, s.fps));
                if (!s.dialogue.empty()) {
                    StudioSubtitleCue c;
                    c.id = directcut::generate_uuid();
                    c.shot_id = s.id;
                    c.speaker = s.speaker;
                    c.text = s.dialogue;
                    c.start_sec = std::round(cursor * 1000.0) / 1000.0;
                    c.end_sec = std::round((cursor + dur) * 1000.0) / 1000.0;
                    cues.push_back(std::move(c));
                }
                cursor += dur;
            }
            model_.set_subtitles(std::move(cues));
            model_.sync_canvas_from_project(true);
            model_.commit_transaction();
            record_recent_project(workspace_dir_, model_.project(), "", "", "adapt_short_drama");

            return tool_ok({
                {"ok", true},
                {"projectName", model_.project().name},
                {"projectId", model_.project().id},
                {"assetCount", model_.project().assets.size()},
                {"shotCount", model_.project().shots.size()},
                {"createdShotIds", created_shot_ids},
                {"subtitleCount", model_.project().subtitles.size()},
                {"canvasRevision", model_.project().canvas.revision},
                {"canvasNodes", model_.project().canvas.nodes.size()},
                {"canvasEdges", model_.project().canvas.edges.size()},
                {"project", to_json(model_.project())}
            });
        }

        return tool_error("Unknown adapt_short_drama action: " + action);
    }

    if (name == "list_recent_projects") {
        const std::string action = lower_ascii_mf(args.value("action", "list"));

        if (action == "list") {
            std::string ws;
            {
                std::lock_guard<std::mutex> lk(mu_);
                ws = workspace_dir_;
            }
            const nlohmann::json list = load_recent_projects(ws);
            return tool_ok({
                {"ok", true},
                {"count", list.size()},
                {"projects", list}
            });
        }

        if (action == "record") {
            std::lock_guard<std::mutex> lk(mu_);
            const StudioProject& cur = model_.project();
            const std::string ppath = args.value("projectPath", model_.project_file_path());
            const std::string pname = args.value("name", cur.name);
            const int scount = args.value("shotCount", static_cast<int>(cur.shots.size()));
            std::string def_ratio = "16:9";
            if (cur.target_height > cur.target_width) def_ratio = "9:16";
            else if (cur.target_width == cur.target_height) def_ratio = "1:1";
            const std::string ratio = args.value("aspectRatio", def_ratio);
            const std::string out_p = args.value("outputPath", "");

            nlohmann::json entry = {
                {"id", cur.id},
                {"name", pname},
                {"projectPath", ppath},
                {"workspaceDir", workspace_dir_},
                {"shotCount", scount},
                {"aspectRatio", ratio},
                {"updatedAt", current_iso8601_utc()}
            };
            if (!out_p.empty()) entry["lastOutputPath"] = out_p;
            const nlohmann::json updated = record_recent_project_entry(workspace_dir_, entry);
            return tool_ok({
                {"ok", true},
                {"count", updated.size()},
                {"recorded", entry},
                {"projects", updated}
            });
        }

        if (action == "export_share_manifest") {
            std::string ws;
            std::string pf;
            StudioProject proj;
            {
                std::lock_guard<std::mutex> lk(mu_);
                ws = workspace_dir_;
                pf = model_.project_file_path();
                proj = model_.project();
            }
            const std::string out_p = args.value("outputPath", "");
            const std::string plat = args.value("platformPreset", "bilibili");
            nlohmann::json manifest = build_and_write_share_manifest(ws, proj, pf, out_p, plat);
            return tool_ok(std::move(manifest));
        }

        return tool_error("Unknown list_recent_projects action: " + action);
    }

    if (name == "manage_interactive_story") {
        const std::string action = lower_ascii_mf(args.value("action", "get"));
        const auto presets = list_interactive_story_preset_ids();

        if (action == "get") {
            std::lock_guard<std::mutex> lk(mu_);
            const auto& ef = model_.project().extra_fields;
            const bool has_saved = ef.is_object() && ef.contains("interactiveStory") && ef.at("interactiveStory").is_object();
            nlohmann::json st = has_saved ? ef.at("interactiveStory") : *make_interactive_story_preset_json("urban_suspense");
            return tool_ok({
                {"ok", true},
                {"persisted", has_saved},
                {"presets", presets},
                {"story", std::move(st)}
            });
        }

        if (action == "load_preset") {
            const std::string pid = args.value("presetId", "urban_suspense");
            auto st = make_interactive_story_preset_json(pid);
            if (!st.has_value()) return tool_error("Unknown interactive story presetId: " + pid);
            std::lock_guard<std::mutex> lk(mu_);
            model_.begin_transaction("interactive_load_preset");
            model_.project_mut_unsafe().extra_fields["interactiveStory"] = *st;
            model_.commit_transaction();
            return tool_ok({{"ok", true}, {"presetId", pid}, {"story", *st}});
        }

        if (action == "import_from_shots") {
            std::lock_guard<std::mutex> lk(mu_);
            nlohmann::json st = build_interactive_story_from_project(model_.project());
            model_.begin_transaction("interactive_import_from_shots");
            model_.project_mut_unsafe().extra_fields["interactiveStory"] = st;
            model_.commit_transaction();
            return tool_ok({{"ok", true}, {"nodeCount", st["nodes"].size()}, {"story", std::move(st)}});
        }

        if (action == "save") {
            if (!args.contains("story") || !args.at("story").is_object()) {
                return tool_error("manage_interactive_story(action='save') requires 'story' object");
            }
            nlohmann::json st = args.at("story");
            st["updatedAt"] = current_iso8601_utc();
            std::lock_guard<std::mutex> lk(mu_);
            model_.begin_transaction("interactive_save");
            model_.project_mut_unsafe().extra_fields["interactiveStory"] = st;
            model_.commit_transaction();
            return tool_ok({{"ok", true}, {"story", std::move(st)}});
        }

        nlohmann::json cur_story;
        {
            std::lock_guard<std::mutex> lk(mu_);
            if (args.contains("story") && args.at("story").is_object()) {
                cur_story = args.at("story");
            } else if (model_.project().extra_fields.is_object() &&
                       model_.project().extra_fields.contains("interactiveStory") &&
                       model_.project().extra_fields.at("interactiveStory").is_object()) {
                cur_story = model_.project().extra_fields.at("interactiveStory");
            } else {
                cur_story = *make_interactive_story_preset_json("urban_suspense");
            }
        }

        if (action == "validate") {
            return tool_ok(validate_interactive_story_bfs(cur_story));
        }

        if (action == "simulate") {
            const nlohmann::json choices = args.contains("choices") && args.at("choices").is_array()
                ? args.at("choices")
                : nlohmann::json::array();
            nlohmann::json sim = simulate_interactive_story(cur_story, choices);
            if (!sim.value("ok", false)) return tool_error(sim.value("error", "Interactive story simulation failed"));
            return tool_ok(std::move(sim));
        }

        if (action == "export_html") {
            std::string out_path;
            {
                std::lock_guard<std::mutex> lk(mu_);
                const std::string req = args.value("outputPath", "");
                out_path = req.empty()
                    ? resolve_work_path("interactive_story_" + directcut::generate_uuid().substr(0, 6) + ".html", "deliver")
                    : resolve_work_path(req, "deliver");
            }
            std::string err;
            if (!export_interactive_story_html(cur_story, out_path, &err)) {
                return tool_error("Failed exporting interactive HTML: " + err);
            }
            const nlohmann::json val = validate_interactive_story_bfs(cur_story);
            return tool_ok({
                {"ok", true},
                {"outputPath", out_path},
                {"nodeCount", cur_story.contains("nodes") ? cur_story.at("nodes").size() : 0},
                {"validationOk", val.value("ok", false)}
            });
        }

        return tool_error("Unknown manage_interactive_story action: " + action);
    }

    if (name == "manage_sculta_3d") {
        const std::string action = lower_ascii_mf(args.value("action", "list_presets"));
        const nlohmann::json presets = list_sculta_presets_json();

        if (action == "list_presets") {
            return tool_ok({{"ok", true}, {"count", presets.size()}, {"presets", presets}});
        }

        if (action == "status") {
            const std::string cli_path = detect_external_sculta_cli();
            return tool_ok({
                {"ok", true},
                {"externalScultaFound", !cli_path.empty()},
                {"externalScultaPath", cli_path},
                {"builtinScultaPipeReady", true},
                {"presetCount", presets.size()}
            });
        }

        if (action == "build_glb") {
            const std::string pid = args.value("presetId", "");
            std::string code = args.value("code", "");
            std::string mname = args.value("name", "");
            std::string akind_s = "prop";

            if (!pid.empty()) {
                bool found = false;
                for (const auto& p : presets) {
                    if (lower_ascii_mf(p.value("id", "")) == lower_ascii_mf(pid)) {
                        if (code.empty()) code = p.value("code", "");
                        if (mname.empty()) mname = p.value("name", pid);
                        akind_s = p.value("kind", "prop");
                        found = true;
                        break;
                    }
                }
                if (!found && code.empty()) {
                    return tool_error("Unknown Sculta presetId: " + pid);
                }
            }
            if (code.empty()) code = presets[0].value("code", "");
            if (mname.empty()) mname = pid.empty() ? "ScultaModel" : pid;

            std::string out_glb;
            {
                std::lock_guard<std::mutex> lk(mu_);
                const std::string req_out = args.value("outputPath", "");
                out_glb = req_out.empty()
                    ? resolve_work_path("sculta_" + directcut::generate_uuid().substr(0, 8) + ".glb", "assets")
                    : resolve_work_path(req_out, "assets");
            }

            std::string used_engine = "builtin_sculta_pipe";
            int vcount = 0, tcount = 0;
            size_t fbytes = 0;
            std::string err;

            const std::string ext_cli = detect_external_sculta_cli();
            if (!ext_cli.empty()) {
                const fs::path tmp_sc = directcut::utf8_to_path(out_glb + ".sculta");
                {
                    std::ofstream ofs(tmp_sc, std::ios::binary | std::ios::trunc);
                    ofs << code;
                }
                const ProcessRunResult rr = run_external_process(
                    ext_cli, {directcut::path_to_utf8(tmp_sc), "-o", out_glb}, {}, {}, 30, nullptr);
                std::error_code ec;
                fs::remove(tmp_sc, ec);
                if (rr.exit_code == 0 && fs::exists(directcut::utf8_to_path(out_glb), ec)) {
                    if (inspect_glb_file(out_glb, &vcount, &tcount, &fbytes, &err)) {
                        used_engine = "sculta_cli";
                    }
                }
            }
            if (used_engine == "builtin_sculta_pipe") {
                if (!compile_sculta_pipe_to_glb(code, mname, out_glb, &vcount, &tcount, &fbytes, &err)) {
                    return tool_error("Sculta .glb compile failed: " + err);
                }
            }

            const AssetKind ak = parse_asset_kind(akind_s).value_or(AssetKind::Prop);
            StudioAsset asset;
            asset.kind = ak;
            asset.name = mname;
            asset.file_path = out_glb;
            asset.prompt = code;
            asset.tags = {"glb", "sculta3d", used_engine};
            if (!pid.empty()) asset.tags.push_back("preset:" + pid);

            std::string aid;
            {
                std::lock_guard<std::mutex> lk(mu_);
                aid = model_.add_asset(std::move(asset));
                model_.sync_canvas_from_project(false);
            }
            return tool_ok({
                {"ok", true},
                {"presetId", pid},
                {"name", mname},
                {"glbPath", out_glb},
                {"assetId", aid},
                {"engine", used_engine},
                {"vertexCount", vcount},
                {"triangleCount", tcount},
                {"bytes", fbytes},
                {"code", code}
            });
        }

        if (action == "import_glb") {
            std::string glb_path = args.value("outputPath", "");
            std::string aid = args.value("assetId", "");
            std::string mname = args.value("name", "");
            if (glb_path.empty() && !aid.empty()) {
                std::lock_guard<std::mutex> lk(mu_);
                if (const auto* a = model_.project().find_asset(aid)) {
                    glb_path = a->file_path;
                    if (mname.empty()) mname = a->name;
                }
            }
            if (glb_path.empty() || !fs::exists(directcut::utf8_to_path(glb_path))) {
                return tool_error("manage_sculta_3d(import_glb) requires an existing .glb path in outputPath or valid assetId");
            }
            int vcount = 0, tcount = 0;
            size_t fbytes = 0;
            std::string err;
            if (!inspect_glb_file(glb_path, &vcount, &tcount, &fbytes, &err)) {
                return tool_error(err);
            }
            if (mname.empty()) mname = directcut::path_to_utf8(directcut::utf8_to_path(glb_path).stem());
            if (aid.empty()) {
                StudioAsset asset;
                asset.kind = AssetKind::Prop;
                asset.name = mname;
                asset.file_path = glb_path;
                asset.tags = {"glb", "3d_model"};
                std::lock_guard<std::mutex> lk(mu_);
                aid = model_.add_asset(std::move(asset));
                model_.sync_canvas_from_project(false);
            }
            return tool_ok({
                {"ok", true},
                {"name", mname},
                {"glbPath", glb_path},
                {"assetId", aid},
                {"engine", "glb_import"},
                {"vertexCount", vcount},
                {"triangleCount", tcount},
                {"bytes", fbytes}
            });
        }

        return tool_error("Unknown manage_sculta_3d action: " + action);
    }

    if (name == "manage_localization") {
        const std::string action = lower_ascii_mf(args.value("action", "get"));

        if (action == "get") {
            std::lock_guard<std::mutex> lk(mu_);
            const auto& ef = model_.project().extra_fields;
            nlohmann::json st = (ef.is_object() && ef.contains("localization") && ef.at("localization").is_object())
                ? ef.at("localization")
                : nlohmann::json{{"sourceLocale", "zh-CN"}, {"locales", nlohmann::json::array()}};
            return tool_ok({{"ok", true}, {"localization", std::move(st)}});
        }

        if (action == "auto_init_locale") {
            const std::string loc = args.value("locale", "en-US");
            const std::string label = args.value("label", "");
            std::lock_guard<std::mutex> lk(mu_);
            const auto& ef = model_.project().extra_fields;
            const nlohmann::json cur = (ef.is_object() && ef.contains("localization")) ? ef.at("localization") : nlohmann::json::object();
            nlohmann::json next = upsert_locale_in_state(cur, model_.project(), {{"locale", loc}, {"label", label}});
            model_.begin_transaction("loc_auto_init");
            model_.project_mut_unsafe().extra_fields["localization"] = next;
            model_.commit_transaction();
            return tool_ok({{"ok", true}, {"locale", loc}, {"localization", std::move(next)}});
        }

        if (action == "upsert_locale") {
            std::lock_guard<std::mutex> lk(mu_);
            const auto& ef = model_.project().extra_fields;
            const nlohmann::json cur = (ef.is_object() && ef.contains("localization")) ? ef.at("localization") : nlohmann::json::object();
            nlohmann::json next = upsert_locale_in_state(cur, model_.project(), args);
            model_.begin_transaction("loc_upsert");
            model_.project_mut_unsafe().extra_fields["localization"] = next;
            model_.commit_transaction();
            return tool_ok({{"ok", true}, {"localization", std::move(next)}});
        }

        if (action == "sync_voiceover") {
            const std::string loc = args.value("locale", "en-US");
            const std::string target_shot_id = args.value("shotId", "");
            nlohmann::json loc_state;
            {
                std::lock_guard<std::mutex> lk(mu_);
                const auto& ef = model_.project().extra_fields;
                loc_state = (ef.is_object() && ef.contains("localization")) ? ef.at("localization") : nlohmann::json::object();
                if (!loc_state.is_object() || !loc_state.contains("locales")) {
                    loc_state = upsert_locale_in_state(loc_state, model_.project(), {{"locale", loc}});
                }
            }

            nlohmann::json synced = nlohmann::json::array();
            if (loc_state.contains("locales") && loc_state.at("locales").is_array()) {
                for (auto& le : loc_state["locales"]) {
                    if (lower_ascii_mf(le.value("locale", "")) != lower_ascii_mf(loc)) continue;
                    if (le.contains("lines") && le.at("lines").is_array()) {
                        for (auto& ln : le["lines"]) {
                            const std::string sid = ln.value("shotId", "");
                            if (!target_shot_id.empty() && sid != target_shot_id) continue;
                            const std::string text = ln.value("translatedText", ln.value("sourceText", ""));
                            if (text.empty()) continue;
                            const std::string spk = ln.value("speaker", "Narrator");
                            const std::string lang = loc.size() >= 2 ? loc.substr(0, 2) : "en";
                            const auto vo = call_tool("synthesize_voiceover", {
                                {"text", text},
                                {"speaker", spk + "_" + loc},
                                {"engine", "sapi"},
                                {"lang", lang},
                                {"shotId", sid},
                                {"bindToShot", true},
                                {"updateSubtitle", false}
                            });
                            if (!vo.value("isError", true)) {
                                const auto vj = nlohmann::json::parse(vo.at("content").at(0).at("text").get<std::string>());
                                ln["audioAssetId"] = vj.value("assetId", "");
                                ln["audioPath"] = vj.value("outputPath", "");
                                ln["lipSynced"] = true;
                                synced.push_back({{"shotId", sid}, {"audioPath", ln["audioPath"]}, {"assetId", ln["audioAssetId"]}});
                            }
                        }
                    }
                }
            }

            {
                std::lock_guard<std::mutex> lk(mu_);
                model_.begin_transaction("loc_sync_vo");
                model_.project_mut_unsafe().extra_fields["localization"] = loc_state;
                model_.commit_transaction();
            }
            return tool_ok({
                {"ok", true},
                {"locale", loc},
                {"syncedCount", synced.size()},
                {"synced", synced},
                {"localization", loc_state}
            });
        }

        if (action == "export_srt_bundle") {
            StudioProject proj;
            std::string out_dir;
            {
                std::lock_guard<std::mutex> lk(mu_);
                proj = model_.project();
                const std::string req_dir = args.value("outputDir", "");
                out_dir = req_dir.empty() ? resolve_work_path("subtitles", "deliver") : resolve_work_path(req_dir, "deliver");
            }
            nlohmann::json loc_state = (proj.extra_fields.is_object() && proj.extra_fields.contains("localization"))
                ? proj.extra_fields.at("localization")
                : nlohmann::json{{"sourceLocale", "zh-CN"}, {"locales", nlohmann::json::array({auto_init_locale_entry(proj, "zh-CN")})}};
            const std::string filter_loc = args.value("locale", "");
            const nlohmann::json files = export_localization_srt_files(proj, loc_state, out_dir, filter_loc);
            return tool_ok({
                {"ok", true},
                {"outputDir", out_dir},
                {"count", files.size()},
                {"files", files}
            });
        }

        return tool_error("Unknown manage_localization action: " + action);
    }

    return std::nullopt;
}

} // namespace directstudio
