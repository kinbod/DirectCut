// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/mcp_engine.hpp"

#include <algorithm>
#include <initializer_list>
#include <vector>

namespace directcut {

namespace {

nlohmann::json num_prop(const std::string& desc) {
    return {{"type", "number"}, {"description", desc}};
}

nlohmann::json int_prop(const std::string& desc) {
    return {{"type", "integer"}, {"description", desc}};
}

nlohmann::json str_prop(const std::string& desc) {
    return {{"type", "string"}, {"description", desc}};
}

nlohmann::json bool_prop(const std::string& desc) {
    return {{"type", "boolean"}, {"description", desc}};
}

nlohmann::json enum_prop(std::initializer_list<const char*> vals, const std::string& desc = "") {
    nlohmann::json j = {{"type", "string"}, {"enum", std::vector<std::string>(vals.begin(), vals.end())}};
    if (!desc.empty()) j["description"] = desc;
    return j;
}

nlohmann::json str_arr_prop(const std::string& desc = "") {
    nlohmann::json j = {{"type", "array"}, {"items", {{"type", "string"}}}};
    if (!desc.empty()) j["description"] = desc;
    return j;
}

nlohmann::json num_arr_prop(const std::string& desc = "") {
    nlohmann::json j = {{"type", "array"}, {"items", {{"type", "number"}}}};
    if (!desc.empty()) j["description"] = desc;
    return j;
}

nlohmann::json make_tool(
    const std::string& name,
    const std::string& title,
    const std::string& desc,
    nlohmann::json props = nlohmann::json::object(),
    std::vector<std::string> required = {},
    bool read_only = false
) {
    return {
        {"name", name},
        {"title", title},
        {"description", desc},
        {"inputSchema", {
            {"type", "object"},
            {"properties", std::move(props)},
            {"required", std::move(required)}
        }},
        {"annotations", {
            {"readOnlyHint", read_only},
            {"destructiveHint", false},
            {"openWorldHint", false}
        }}
    };
}

} // namespace

const std::string& McpEngine::instructions() {
    static const std::string kInstructions =
        "DirectCut is an AI-native cross-platform video editor where 100% of software capabilities (89 MCP tools) are agent-controllable. Times are in seconds. "
        "Video tracks are V1, V2, ... (V1 is the bottom; higher tracks cover lower ones) and audio tracks are A1, A2, .... "
        "A video with sound is placed as a linked pair: moving, trimming or deleting either moves both. "
        "Placing, moving or trimming a clip, title, shape or solid over another on the same track overwrites what's underneath (and trims/cleans linked audio). "
        "Start with get_workspace_state, get_project and list_media (or call load_demo_media for built-in MiniMax H3 samples). "
        "Use manage_shape for 8 parametric vector Shape clips (rectangle, rounded_rect, circle, ellipse, triangle, star, arrow, capsule), set_clip_motion for 16 symmetric In/Out + 12 periodic Loop animations across all visual clips, manage_transition_clip for independent movable/trimmable transition clips across cuts or standalone clips, and sound_library for 30 built-in CC0 offline AI BGM & SFX assets. "
        "Use set_fx_stack for 44 real-time WGSL visual FX, set_transition & manage_transition_clip for 32 cinematic transitions, list_looks & set_grade for 36 film looks + .cube LUTs, "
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
        "copy_attributes, project_health_check, manage_tabs, manage_shortcuts, model_manager, and app_updater. "
        "Use batch_edit for atomic multi-step edits, draft_session for speculative diffing, set_ui_state for full live UI preference control, and export (MP4/WAV/FCPXML 1.10).";
    return kInstructions;
}

nlohmann::json McpEngine::tool_definitions() {
    nlohmann::json arr = nlohmann::json::array();

    // 1..28 (matching Editroom MCPTools.definitions)
    arr.push_back(make_tool("get_project", "Get project",
        "The sequence (size, frame rate, length), tracks, and every clip with its id, track, times, source, grade, sound and transition.",
        nlohmann::json::object(), {}, true));

    arr.push_back(make_tool("list_media", "List media",
        "Everything in the library: id, name, kind (video, audio, image), length, size, frame rate, what it shows, whether people talk in it, and saved notes.",
        nlohmann::json::object(), {}, true));

    arr.push_back(make_tool("import_media", "Import media",
        "Adds files or folders to the library.",
        {{"paths", str_arr_prop("Absolute paths of files or folders.")}},
        {"paths"}));

    arr.push_back(make_tool("download_media", "Download media",
        "Downloads one music or sound file from a direct https URL and adds it to the library.",
        {
            {"url", str_prop("https link to the audio file itself.")},
            {"name", str_prop("What to call it, like the track and artist.")},
            {"source_page", str_prop("The page you found it on.")},
            {"licence", str_prop("What the licence says.")}
        },
        {"url", "source_page", "licence"}));

    arr.push_back(make_tool("analyze_media", "Analyze media",
        "For a video or photo: its best moments, scored for focus, exposure, color, faces and steadiness. For music: tempo, beats and bar starts. Local & cached.",
        {
            {"asset_id", str_prop("A library item's id.")},
            {"moment_length", num_prop("Length of moments to look for, in seconds (default 2).")}
        },
        {"asset_id"}, true));

    arr.push_back(make_tool("get_transcript", "Get transcript",
        "What's said in a video or sound file: sentences and pauses with file timestamps (and word times if requested).",
        {
            {"asset_id", str_prop("A library item's id.")},
            {"words", bool_prop("Also every word with its start and end (default false).")}
        },
        {"asset_id"}, true));

    arr.push_back(make_tool("look_at_media", "Look at media",
        "Shows you a library item: a photo, or timestamped frames from across a video in a grid.",
        {
            {"asset_id", str_prop("A library item's id.")},
            {"frames", int_prop("How many frames from across a video (default 6, at most 12).")},
            {"times", num_arr_prop("Exact file timestamps in seconds (at most 12).")}
        },
        {"asset_id"}, true));

    arr.push_back(make_tool("note_media", "Note what's in media",
        "Saves what you saw in a library item locally so list_media returns it next time.",
        {
            {"asset_id", str_prop("A library item's id.")},
            {"notes", str_prop("Concise description with file timestamps.")}
        },
        {"asset_id", "notes"}));

    arr.push_back(make_tool("get_frame", "Get frame",
        "A picture of the cut at a time (default: playhead), 640 pixels on its longer side.",
        {{"time", num_prop("Seconds.")}}, {}, true));

    arr.push_back(make_tool("add_clip", "Add clip",
        "Places a library item onto the timeline. A video with sound brings its audio, linked.",
        {
            {"asset_id", str_prop("A library item's id.")},
            {"start", num_prop("Timeline start (default: end of track).")},
            {"track", str_prop("V1, V2... for video/image; A1, A2... for audio.")},
            {"source_start", num_prop("Where in the file to start (default 0).")},
            {"duration", num_prop("How long (default: rest of file; 5 for image).")},
            {"gain_db", num_prop("Optional initial audio gain in dB (-60...24, default 0).")},
            {"clip_id", str_prop("Optional deterministic UUID for the newly created primary clip (used by DAG choreographers).")},
            {"copy_from_clip_id", str_prop("Optional existing clip id to copy transform/grade attributes from.")},
            {"copy_transform", bool_prop("Copy transform from copy_from_clip_id onto the new clip (default false).")},
            {"copy_transform_offset", num_prop("Optional timeline offset shift when copying transform keyframes.")}
        },
        {"asset_id"}));

    arr.push_back(make_tool("add_title", "Add title",
        "Adds a text title clip onto a free video track above V1. Returns {clip_id, added: {id, track, start, end}, clips: [...]}.",
        {
            {"text", str_prop("The words.")},
            {"start", num_prop("Default 0.")},
            {"duration", num_prop("Default 3.")},
            {"track", str_prop("Video track (default: first free track above V1).")},
            {"size", num_prop("Optional font size in pixels (12..600, default 100).")},
            {"x", num_prop("Optional horizontal center position (0..1, default 0.5).")},
            {"y", num_prop("Optional vertical center position (0..1, default 0.5).")},
            {"color", str_prop("Optional text hex color (e.g. #FFFFFF).")},
            {"bold", bool_prop("Optional bold toggle (default true).")},
            {"fade_in", num_prop("Optional smooth fade-in duration in seconds.")},
            {"fade_out", num_prop("Optional smooth fade-out duration in seconds.")},
            {"animation", str_prop("Optional pro text animation preset id (12 presets: mask_reveal, blur_reveal, tracking_expand, bounce_drop, rapid_zoom, highlight_underline, char_stagger, wave_motion, outline_fill, cross_slide, slice_split, width_morph, or none).")},
            {"animation_duration", num_prop("Animation duration in seconds (0.15..5.0).")},
            {"animation_loop", bool_prop("Loop the text animation continuously during the clip (default false).")},
            {"animation_accent", str_prop("Optional hex accent color for underline/outline/split seam (e.g. #FFD61F).")},
            {"secondary_text", str_prop("Optional second text shown after midpoint in cross_slide transition.")},
            {"preset", str_prop("Optional 15-language multilingual preset id (e.g. arabic, chinese, chinese_traditional, hindi, thai, japanese, korean, hebrew, persian, urdu, bengali, vietnamese, russian, ukrainian, greek). Call set_title_style(action='list_presets') for all 15.")},
            {"writing_direction", enum_prop({"auto", "ltr", "rtl"}, "Optional reading/writing direction (default auto-detect RTL scripts).")},
            {"background", {{"type", "object"}, {"description", "Optional rounded title backdrop card {on, color (#hex or {r,g,b,a}), opacity (0..1), padding_x, padding_y, radius}."}}}
        },
        {}));

    arr.push_back(make_tool("move_clip", "Move clip",
        "Moves a clip (and anything linked to it) in time, and optionally to another track of the same kind.",
        {
            {"clip_id", str_prop("A clip's id.")},
            {"start", num_prop("New start.")},
            {"track", str_prop("Optional new track.")}
        },
        {"clip_id", "start"}));

    arr.push_back(make_tool("trim_clip", "Trim clip",
        "Moves a clip's start and/or end edge on the timeline (and its linked clip's), optionally rippling downstream clips.",
        {
            {"clip_id", str_prop("A clip's id.")},
            {"start", num_prop("New start edge.")},
            {"end", num_prop("New end edge.")},
            {"ripple", bool_prop("Ripple-trim and shift downstream clips on affected unlocked tracks (default false).")}
        },
        {"clip_id"}));

    arr.push_back(make_tool("set_speed", "Set speed",
        "Changes playback speed of a clip and its linked sound (0.05..100), with optional WSOLA pitch preservation.",
        {
            {"clip_id", str_prop("A clip's id.")},
            {"speed", num_prop("0.05...100; 1 is normal.")},
            {"preserve_pitch", bool_prop("Preserve vocal/musical pitch via WSOLA time-stretching (default true).")}
        },
        {"clip_id", "speed"}));

    arr.push_back(make_tool("set_speed_ramp", "Set speed ramp",
        "Applies or removes a smooth speed ramp on a clip (and its linked sound).",
        {
            {"clip_id", str_prop("A clip's id.")},
            {"speed", num_prop("Target speed from `from` to `to`, 0.05...100.")},
            {"from", num_prop("Seconds in the file where it reaches `speed`.")},
            {"to", num_prop("Seconds in the file where it starts easing back.")},
            {"ease", num_prop("Seconds of file each ease takes (default 0.4).")},
            {"around", num_prop("Speed before and after (default 1).")},
            {"remove", bool_prop("Remove the clip's ramp.")}
        },
        {"clip_id"}));

    arr.push_back(make_tool("set_captions", "Set captions",
        "Adds, styles (19 viral presets including cinema_clean, 5 motions, 3x3 anchors, pill background, customizable max_chars_per_line anti-pileup pagination, bilingual subtitles & staleness fingerprint), edits, word-fixes or removes speech captions synced to captioned clips.",
        {
            {"action", enum_prop({"list_presets"}, "Optional query action: pass list_presets to list all 19 viral caption templates.")},
            {"clip_ids", str_arr_prop("Clips to caption or un-caption.")},
            {"remove", bool_prop("Remove captions instead.")},
            {"size", num_prop("Text size, 28...140 (default 64).")},
            {"position", num_prop("Vertical position 0.1..0.95 (default 0.78).")},
            {"max_chars_per_line", int_prop("Optional per-page display-column cap (12..80; 0/null restores auto 26 portrait ≈ 13 CJK chars / 36 landscape ≈ 18 CJK chars) to prevent subtitle pile-up.")},
            {"highlight", bool_prop("Highlight active word (default true).")},
            {"text_color", str_prop("Caption base text hex color, e.g. #FFFFFF.")},
            {"highlight_color", str_prop("Karaoke active-word highlight hex color, e.g. #FFDC2E.")},
            {"outline", bool_prop("Enable/disable caption outline (also accepts legacy numeric stroke width).")},
            {"outline_width", num_prop("Caption outline stroke width in px (0..40, default 5 when outline is on).")},
            {"outline_color", str_prop("Caption outline hex color, e.g. #000000.")},
            {"preset", enum_prop({"default", "netflix", "black_bar", "bili", "tiktok_pop", "story_clean", "bold_outline", "bubble_pill", "neon_glow", "cinema_gold", "vlog_cream", "podcast_box", "news_ticker", "minimal_gray", "retro_arcade", "pastel_soft", "cyber_cyan", "editorial_serif", "cinema_clean"})},
            {"motion", enum_prop({"none", "fade_up", "pop", "word_pop", "karaoke_pulse"})},
            {"anchor", enum_prop({"top_left", "top_center", "top_right", "middle_left", "center", "middle_right", "bottom_left", "bottom_center", "bottom_right"})},
            {"pill_bg", bool_prop("Enable rounded pill box background behind captions.")},
            {"pill_color", str_prop("Pill background color hex (#RRGGBB) or {r,g,b,a}.")},
            {"pill_radius", num_prop("Pill corner radius in px (0..64).")},
            {"bilingual_enabled", bool_prop("Enable bilingual secondary subtitle rendering.")},
            {"bilingual_lines", {{"type", "object"}, {"description", "Map of primary text (or timestamp key) to translated secondary line; empty string deletes an entry."}}},
            {"translation_fingerprint", str_prop("Source caption fingerprint recorded when bilingual lines were translated.")},
            {"update_fingerprint", bool_prop("Set translation_fingerprint to the current source caption fingerprint automatically.")},
            {"clear_bilingual", bool_prop("Clear all bilingual lines and translation_fingerprint.")},
            {"hidden", bool_prop("Hide or show the caption track.")},
            {"clear_overrides", bool_prop("Clear all existing caption overrides before applying edit/overrides (atomic replace).")},
            {"edit", {{"type", "array"}, {"description", "Caption overrides by timeline time (merges by timestamp unless clear_overrides:true; pass empty text \"\" to delete override at that timestamp)."}, {"items", {
                {"type", "object"},
                {"properties", {{"at", num_prop("Timeline seconds.")}, {"text", str_prop("Replacement text, or empty string to remove.")}}},
                {"required", nlohmann::json::array({"at", "text"})}
            }}}},
            {"overrides", {{"type", "array"}, {"description", "Alias of edit: caption override list [{at/time, text}]."}, {"items", {{"type", "object"}}}}},
            {"fixes", {{"type", "object"}, {"description", "Global caption word replacement map {wrong: right}; set value to \"\" to delete an entry."}}},
            {"clear_fixes", bool_prop("Clear all caption word fixes.")}
        }));

    arr.push_back(make_tool("split_clip", "Split clip",
        "Cuts a clip (and its linked clip) in two with the blade. Returns left and right pieces.",
        {
            {"clip_id", str_prop("A clip's id.")},
            {"at", num_prop("Timeline time inside the clip.")}
        },
        {"clip_id", "at"}));

    arr.push_back(make_tool("delete_clips", "Delete clips",
        "Deletes clips and anything linked to them.",
        {
            {"clip_ids", str_arr_prop()},
            {"ripple", bool_prop("Close the gap left behind (default false).")}
        },
        {"clip_ids"}));

    arr.push_back(make_tool("set_grade", "Color",
        "Adjusts Color Grade (look, .cube 3D LUT, exposure, contrast, saturation, temperature, tint, 3-way color wheels and tonal levels) for video/image clips.",
        {
            {"clip_id", str_prop("Single clip id shorthand (equivalent to clip_ids:[clip_id]).")},
            {"clip_ids", str_arr_prop("Clip ids to grade, or [\"*\"] for all unlocked video/image clips.")},
            {"look", str_prop("A look from list_looks, a .cube path, or \"none\".")},
            {"look_intensity", num_prop("0...1.")},
            {"exposure", num_prop("Stops, -2...2.")},
            {"contrast", num_prop("-50...50.")},
            {"saturation", num_prop("-100...100.")},
            {"temperature", num_prop("-50...50.")},
            {"tint", num_prop("-50...50.")},
            {"shadows", {{"type", "object"}, {"description", "Shadows color wheel point {x, y} in -1..1."}, {"properties", {{"x", num_prop("-1..1")}, {"y", num_prop("-1..1")}}}}},
            {"midtones", {{"type", "object"}, {"description", "Midtones color wheel point {x, y} in -1..1."}, {"properties", {{"x", num_prop("-1..1")}, {"y", num_prop("-1..1")}}}}},
            {"highlights", {{"type", "object"}, {"description", "Highlights color wheel point {x, y} in -1..1."}, {"properties", {{"x", num_prop("-1..1")}, {"y", num_prop("-1..1")}}}}},
            {"shadows_level", num_prop("-100...100.")},
            {"midtones_level", num_prop("-100...100.")},
            {"highlights_level", num_prop("-100...100.")},
            {"enabled", bool_prop("false disables grade without losing settings.")},
            {"reset", bool_prop("true resets all grade parameters to neutral.")}
        }));

    arr.push_back(make_tool("list_looks", "List looks",
        "Lists all 36 built-in film & cinema looks for set_grade (Classic Chrome, Portra 400, Kodak 2383, Fuji Eterna, Cyberpunk Neon, Noir Contrast, Hong Kong 90s, and more).", nlohmann::json::object(), {}, true));

    arr.push_back(make_tool("set_audio", "Set level and fades",
        "Sets a clip's gain_db (-60..12), fade_in / fade_out durations and fade curves.",
        {
            {"clip_id", str_prop("A clip's id.")},
            {"gain_db", num_prop("Sound level in dB, -60...12.")},
            {"fade_in", num_prop("Seconds.")},
            {"fade_out", num_prop("Seconds.")},
            {"fade_in_curve", enum_prop({"linear", "easeIn", "easeOut", "smooth"})},
            {"fade_out_curve", enum_prop({"linear", "easeIn", "easeOut", "smooth"})}
        },
        {"clip_id"}));

    arr.push_back(make_tool("set_transition", "Set transition",
        "Sets one of 32 real-time WGSL cinematic transitions into a clip from the touching clip before it on the same track (accepts camelCase or snake_case).",
        {
            {"clip_id", str_prop("The later clip's id.")},
            {"kind", enum_prop({"dissolve", "dipToBlack", "wipe", "whipPanLeft", "whipPanRight", "anticipationZoom", "impactShake", "rackFocus", "burnDissolve", "pageCurl", "glitchCut", "flashWhite", "zoomBlur", "slideLeft", "slideUp", "irisCircle", "wipeRight", "wipeUp", "wipeDown", "diagonalWipe", "slideRight", "slideDown", "zoomOut", "spinBlur", "crossZoom", "lightLeakCut", "lumaFade", "pixelateCut", "splitHorizontal", "splitVertical", "diamondIris", "rgbGlitchCut", "none"})},
            {"duration", num_prop("Seconds (default 0.5).")}
        },
        {"clip_id", "kind"}));

    arr.push_back(make_tool("add_track", "Add track",
        "Adds an empty video or audio track on top of existing ones.",
        {{"kind", enum_prop({"video", "audio"})}},
        {"kind"}));

    arr.push_back(make_tool("set_sequence", "Set sequence",
        "Sets the sequence width, height, fps, HDR flag, and timeline behavior flags (frame_quantize, magnetic_timeline, linkage).",
        {
            {"width", int_prop("Frame width (16..8192).")},
            {"height", int_prop("Frame height (16..8192).")},
            {"fps", num_prop("Standard frame rate (23.976..120).")},
            {"hdr", bool_prop("true for HDR (HLG), false for SDR.")},
            {"frame_quantize", bool_prop("Snap timeline edits to frame boundaries (default true).")},
            {"magnetic_timeline", bool_prop("Auto-ripple delete and keep main track V1 gap-free (default false).")},
            {"linkage", bool_prop("Automatically shift/carry upper overlays and caption overrides with main-track ripple/magnetic edits (default true).")}
        }));

    arr.push_back(make_tool("playback", "Playback",
        "Play, pause or seek the playhead.",
        {
            {"action", enum_prop({"play", "pause", "seek"})},
            {"time", num_prop("For seek.")}
        },
        {"action"}));

    arr.push_back(make_tool("history", "Undo or redo",
        "Undoes or redoes the last edit step.",
        {{"action", enum_prop({"undo", "redo"})}},
        {"action"}));

    arr.push_back(make_tool("auto_edit", "Auto edit",
        "Builds a whole cut automatically from library media: best moments, exposure matched, cut to song beats if present.",
        {
            {"target_seconds", num_prop("Optional target cut duration in seconds (0 = automatic 12..40s).")}
        }));

    arr.push_back(make_tool("save_project", "Save project",
        "Saves the project to its existing .room/.dcut path, or saves as a new .room or .dcut file when `path` is provided.",
        {
            {"path", str_prop("Optional destination .room or .dcut file path (Save As).")}
        }));

    // 29..44 (matching Editroom MCPTools.moreDefinitions)
    arr.push_back(make_tool("export", "Export",
        "Exports the cut to MP4/MOV video (H.264, HEVC, 10-bit HEVC HDR, Apple ProRes 422 HQ / 4444), 24-bit WAV audio, or FCPXML 1.10 project interchange.",
        {
            {"name", str_prop("Output filename without extension.")},
            {"output_path", str_prop("Optional exact absolute output file path.")},
            {"format", enum_prop({"video", "mp4", "mov", "audio", "wav", "fcpxml"})},
            {"shape", enum_prop({"original", "vertical", "square", "portrait"})},
            {"height", int_prop("Output height or short side (144..4320).")},
            {"codec", enum_prop({"h264", "hevc", "hevc10", "prores422hq", "prores4444"})},
            {"color_space", enum_prop({"sdr", "hlg", "pq"})},
            {"quality", enum_prop({"high", "web"})},
            {"include_audio", bool_prop("Default true. Set false to omit audio track.")},
            {"no_audio", bool_prop("Set true to export video with zero audio tracks (alias of include_audio=false; also accepts noAudio).")},
            {"upscale_fsr1", bool_prop("Use GPU AMD FidelityFX FSR 1.0 when enlarging (default true).")},
            {"loudness", num_prop("Target LUFS (-40..-5, e.g. -14).")},
            {"range_only", bool_prop("Export only the in/out range.")},
            {"reframe_x", num_prop("Crop focus X 0..1 (default 0.5).")},
            {"reframe_y", num_prop("Crop focus Y 0..1 (default 0.5).")},
            {"mastering_engine", enum_prop({"ffmpeg_avfilter", "native"}, "Audio mastering peak limiter engine: ffmpeg_avfilter (default, applies FFmpeg alimiter lookahead brickwall ceiling) or native.")},
            {"subtitle_engine", enum_prop({"native", "ffmpeg_ass"}, "Subtitle burn-in engine: ffmpeg_ass (FFmpeg libass crisp single-line cinema rendering) or native.")},
            {"wait", bool_prop("Wait until export finishes.")}
        }));

    arr.push_back(make_tool("export_status", "Export status & queue",
        "Lists recent and running export jobs with realtime progress, cancels a running export, clears finished items, queries the default export directory, or reveals an exported file in the OS file manager.",
        {
            {"action", enum_prop({"status", "list", "cancel", "clear_finished", "default_dir", "show_in_folder"})},
            {"job_id", str_prop("Optional export job_id to filter, cancel, or reveal in folder.")},
            {"path", str_prop("Optional exported file path for show_in_folder.")},
            {"open_os", bool_prop("When true in headless CLI, opens the OS file manager window (Desktop always opens unless dry_run is true).")},
            {"dry_run", bool_prop("Validate path/action without opening OS windows (default false).")},
            {"cancel", bool_prop("Set true to cancel matching running export job(s).")}
        }));

    arr.push_back(make_tool("search_media", "Search media",
        "Finds library items by what they show (scene tags/notes) and/or what is said in them (transcripts).",
        {
            {"shows", str_prop("Words describing what is shown; every word must match.")},
            {"said", str_prop("Words spoken in order.")}
        },
        {}, true));

    arr.push_back(make_tool("set_marker", "Set marker",
        "Adds a marker on the timeline or updates an existing marker by marker_id.",
        {
            {"marker_id", str_prop("Existing marker id to update.")},
            {"time", num_prop("Timeline seconds (required for new marker).")},
            {"name", str_prop("Marker label.")},
            {"color", str_prop("Named tint (white, yellow, green, blue, purple, red) or custom hex color (#RGB / #RRGGBB, e.g. #FF5500).")}
        }));

    arr.push_back(make_tool("delete_markers", "Delete markers",
        "Removes specified markers or all markers.",
        {
            {"marker_ids", str_arr_prop()},
            {"all", bool_prop("Remove every marker.")}
        }));

    arr.push_back(make_tool("set_in_out", "Set in and out",
        "Sets or clears the timeline in/out playback and export range.",
        {
            {"in", num_prop("Timeline seconds.")},
            {"out", num_prop("Timeline seconds.")},
            {"clear", bool_prop("Clear the range.")}
        }));

    arr.push_back(make_tool("set_effects", "Hue/saturation, levels, mask, green screen, AI portrait matte, drop shadow and voice isolation",
        "Configures or removes hue_saturation, levels, mask (with x, y, width, height, rotation, feather, corners, shadow, keep_outside, and inward erode 0..100), green_screen, portrait_matte (green-screen-free AI cutout or one-click 'text_behind' person layering), drop_shadow and voice_isolation effects.",
        {
            {"clip_id", str_prop("Clip id.")},
            {"hue_saturation", {{"type", "object"}}},
            {"levels", {{"type", "object"}}},
            {"mask", {{"type", "object"}, {"description", "Rounded rectangle mask object: {on, x, y, width, height, rotation, feather, corners, shadow, keep_outside, erode (0..100)} or {remove:true}."}}},
            {"green_screen", {{"type", "object"}}},
            {"portrait_matte", {{"type", "object"}, {"description", "Green-screen-free AI portrait segmentation: {on, mode ('cutout' | 'text_behind'), threshold (0..100), feather (0..100), erode (-50..50)} or {remove:true}. Use mode='text_behind' to sandwich overlaid Text titles behind the speaker."}}},
            {"drop_shadow", {{"type", "object"}}},
            {"voice_isolation", {{"type", "object"}}},
            {"blend_mode", enum_prop({"normal", "multiply", "screen", "add", "lighten", "darken", "overlay", "soft_light"}, "Layer blend mode (default 'normal').")}
        },
        {"clip_id"}));

    arr.push_back(make_tool("set_transform", "Position, scale, rotation and zoom",
        "Moves, scales (uniform or non-uniform scale_x/scale_y), flips (flip_h/flip_v), rotates (degrees) and animates zoom / pan / tilt on a video, image, solid or shape clip.",
        {
            {"clip_id", str_prop("A clip's id.")},
            {"scale", num_prop("Uniform scale factor (0.05..10).")},
            {"scale_x", num_prop("Independent horizontal scale multiplier (0.05..10, default 1).")},
            {"scale_y", num_prop("Independent vertical scale multiplier (0.05..10, default 1).")},
            {"rotation", num_prop("Clockwise rotation angle in degrees (-360..360, default 0).")},
            {"flip_h", bool_prop("Mirror clip horizontally (default false).")},
            {"flip_v", bool_prop("Mirror clip vertically (default false).")},
            {"blend_mode", enum_prop({"normal", "multiply", "screen", "add", "lighten", "darken", "overlay", "soft_light"}, "Optional layer blend mode (default 'normal').")},
            {"x", num_prop("Horizontal offset.")},
            {"y", num_prop("Vertical offset.")},
            {"focus_x", num_prop("Focus point X (0..1).")},
            {"focus_y", num_prop("Focus point Y (0..1).")},
            {"zoom", enum_prop({"in", "inOut", "in_out", "out", "off"})},
            {"zoom_from", num_prop("Start scale for animated zoom.")},
            {"zoom_seconds", num_prop("Duration of zoom move.")},
            {"zoom_start", num_prop("Start offset inside clip.")},
            {"zoom_end", num_prop("Optional end offset inside clip for animated zoom.")},
            {"zoom_smooth", bool_prop("Smooth eased zoom.")},
            {"x_move", enum_prop({"in", "inOut", "in_out", "out", "off"})},
            {"x_from", num_prop("Starting X offset.")},
            {"from_focus_x", num_prop("Starting focus X (0..1).")},
            {"x_seconds", num_prop("Duration of X move.")},
            {"x_start", num_prop("Start offset inside clip.")},
            {"x_smooth", bool_prop("Smooth eased X move.")},
            {"y_move", enum_prop({"in", "inOut", "in_out", "out", "off"})},
            {"y_from", num_prop("Starting Y offset.")},
            {"from_focus_y", num_prop("Starting focus Y (0..1).")},
            {"y_seconds", num_prop("Duration of Y move.")},
            {"y_start", num_prop("Start offset inside clip.")},
            {"y_smooth", bool_prop("Smooth eased Y move.")},
            {"reset", bool_prop("Reset to identity transform.")}
        },
        {"clip_id"}));

    arr.push_back(make_tool("set_title_style", "Title style",
        "Changes a title clip's text, font, size, color, position, outline, shadow, rounded backdrop, 15 language presets, writing direction and 12 pro text animations, or queries presets / installed OS fonts (action='list_presets' | 'list_animations' | 'list_fonts').",
        {
            {"action", enum_prop({"set", "list_animations", "list_fonts", "list_presets"}, "Optional action: 'set' (default, requires clip_id), 'list_presets' (15 multilingual & color-emoji presets), 'list_animations' (12 pro text animations), or 'list_fonts' (installed OS fonts).")},
            {"query", str_prop("Optional case-insensitive substring filter when action='list_fonts' (e.g. 'YaHei', 'HarmonyOS').")},
            {"clip_id", str_prop("A title clip's id (required unless action is list_presets, list_animations or list_fonts).")},
            {"text", str_prop("Title words.")},
            {"font", str_prop("Font family name or \"System\".")},
            {"size", num_prop("Font size (12..600).")},
            {"bold", bool_prop("Bold weight.")},
            {"color", str_prop("Hex color, e.g. #FFFFFF.")},
            {"x", num_prop("Horizontal centre 0..1.")},
            {"y", num_prop("Vertical centre 0..1.")},
            {"outline", bool_prop("Outline on/off.")},
            {"outline_color", str_prop("Hex color.")},
            {"outline_width", num_prop("Outline width 1..40.")},
            {"shadow", bool_prop("Drop shadow on/off.")},
            {"shadow_color", str_prop("Hex color.")},
            {"shadow_opacity", num_prop("Opacity 0..1.")},
            {"shadow_blur", num_prop("Blur 0..60.")},
            {"shadow_distance", num_prop("Distance 0..60.")},
            {"animation", str_prop("Pro text animation id ('none' to clear; call action='list_animations' to discover all 12).")},
            {"animation_duration", num_prop("Animation duration in seconds (0.15..5.0).")},
            {"animation_loop", bool_prop("Loop animation continuously while clip is visible (default false).")},
            {"animation_accent", str_prop("Optional hex accent color for highlight_underline / outline_fill / slice_split (null to reset).")},
            {"secondary_text", str_prop("Optional secondary text for cross_slide transition (null or '' to clear).")},
            {"preset", str_prop("15-language multilingual preset id ('none' or null to clear; call action='list_presets' to inspect all 15).")},
            {"writing_direction", enum_prop({"auto", "ltr", "rtl"}, "Reading direction ('auto', 'ltr', or 'rtl').")},
            {"background", {{"type", "object"}, {"description", "Rounded title backdrop card {on, color (#hex or {r,g,b,a}), opacity (0..1), padding_x, padding_y, radius} (or null/false to remove)."}}}
        },
        {}));

    arr.push_back(make_tool("freeze_frame", "Freeze frame",
        "Splits a video clip at `at`, inserts a held freeze frame, and shifts downstream clips right.",
        {
            {"clip_id", str_prop("A video clip's id.")},
            {"at", num_prop("Timeline time inside clip (default: middle).")},
            {"seconds", num_prop("Hold duration in seconds (default 2).")}
        },
        {"clip_id"}));

    arr.push_back(make_tool("reverse_clip", "Reverse",
        "Toggles reverse playback on a clip and its linked sound.",
        {{"clip_id", str_prop("A clip's id.")}},
        {"clip_id"}));

    arr.push_back(make_tool("detach_audio", "Detach audio",
        "Unlinks a video clip from its linked audio clip.",
        {{"clip_id", str_prop("Video or linked audio clip id.")}},
        {"clip_id"}));

    arr.push_back(make_tool("duplicate_clip", "Duplicate clip",
        "Copies a clip (and linked clip) to another timeline time.",
        {
            {"clip_id", str_prop("A clip's id.")},
            {"start", num_prop("Destination start time (default: right after clip).")}
        },
        {"clip_id"}));

    arr.push_back(make_tool("set_track", "Set track",
        "Updates a track's hidden, muted, solo, locked or gain_db settings.",
        {
            {"track", str_prop("V1, V2... or A1, A2...")},
            {"hidden", bool_prop("Video tracks.")},
            {"muted", bool_prop("Audio tracks.")},
            {"solo", bool_prop("Audio tracks.")},
            {"locked", bool_prop("Lock/unlock track.")},
            {"gain_db", num_prop("Audio track gain -60..12.")},
            {"duck_under", str_prop("Audio track to duck under (e.g. A1), or \"none\" to clear.")},
            {"duck_db", num_prop("Ducking reduction in dB (-40..0, default -12).")}
        },
        {"track"}));

    arr.push_back(make_tool("add_solid", "Add solid",
        "Adds a solid color clip (background, flash or color card).",
        {
            {"color", str_prop("Hex color like #000000.")},
            {"start", num_prop("Default 0.")},
            {"duration", num_prop("Default 3.")},
            {"track", str_prop("Video track (default: first free track).")}
        }));

    arr.push_back(make_tool("set_solid_color", "Solid color",
        "Changes a solid clip's color.",
        {
            {"clip_id", str_prop("A solid clip's id.")},
            {"color", str_prop("Hex color like #1A1A1A.")}
        },
        {"clip_id", "color"}));

    // 45..56: Full-Software AI Control Suite (100% UI, Lifecycle, Scopes, Metering, Sandbox & Batch Orchestration)
    arr.push_back(make_tool("new_project", "New project",
        "Creates a fresh empty project (clears timeline, assets and history) with optional sequence resolution, fps, hdr and title.",
        {
            {"title", str_prop("Project title (default \"Untitled.room\").")},
            {"width", int_prop("Sequence width 16..8192 (default 1920).")},
            {"height", int_prop("Sequence height 16..8192 (default 1080).")},
            {"fps", num_prop("Frame rate 23.976..120 (default 30).")},
            {"hdr", bool_prop("Enable HDR HLG (default false).")}
        }));

    arr.push_back(make_tool("open_project", "Open project",
        "Loads an existing .room, .dcut, or .cutplay project file from disk into the live editor.",
        {
            {"path", str_prop("Absolute path to the .room, .dcut, or .cutplay project file.")}
        },
        {"path"}));

    arr.push_back(make_tool("load_demo_media", "Load built-in demo media",
        "Imports the built-in MiniMax H3 & H3-Image sample media pack (16:9/9:16/2:3/1:1 videos, images, green screen & 124 BPM music).",
        nlohmann::json::object(), {}));

    arr.push_back(make_tool("remove_media", "Remove media",
        "Removes assets from the media library (and optionally removes timeline clips referencing them).",
        {
            {"asset_ids", str_arr_prop("Asset IDs or names to remove.")},
            {"remove_clips", bool_prop("Also delete timeline clips referencing removed assets (default true).")}
        },
        {"asset_ids"}));

    arr.push_back(make_tool("delete_track", "Delete track",
        "Deletes a video or audio track (V1..Vn, A1..An). Keeps at least one video track and one audio track.",
        {
            {"track", str_prop("Track name like V2 or A2.")},
            {"force", bool_prop("Allow deleting non-empty tracks along with their clips (default false).")}
        },
        {"track"}));

    arr.push_back(make_tool("close_gaps", "Close timeline gaps",
        "Closes all empty black/silent gaps on a specific track or across all unlocked tracks.",
        {
            {"track", str_prop("Optional track name (V1, A1...). Omit to close gaps on all unlocked tracks.")}
        }));

    arr.push_back(make_tool("get_histogram", "Get luma histogram scope",
        "Computes the 64-bin Rec.709 luma histogram and exposure percentiles (p5, p50, p95, clipped black/white %) at a timeline time.",
        {
            {"time", num_prop("Timeline seconds (default: current playhead).")}
        },
        {}, true));

    arr.push_back(make_tool("measure_loudness", "Measure BS.1770-4 loudness",
        "Measures integrated loudness (LUFS) and 4x oversampled True Peak (dBTP) of the current timeline mix via ITU-R BS.1770-4.",
        {
            {"range_only", bool_prop("Measure only the in/out range (default false).")}
        },
        {}, true));

    arr.push_back(make_tool("draft_session", "Manage AI draft sandbox",
        "Opens, inspects semantic diff, commits, discards or lists isolated Magic AI draft sandboxes for safe speculative edits.",
        {
            {"action", enum_prop({"open", "diff", "commit", "discard", "list"})},
            {"token", str_prop("Draft session token (required for diff, commit and discard).")}
        },
        {"action"}));

    arr.push_back(make_tool("set_ui_state", "Control desktop UI state & OS actions",
        "Controls the live DirectCut desktop workspace UI (clip selection, tool, theme, language, strip/snap/sticky, media filter, folder, modals, toast) and executes OS GUI actions (clipboard write, reveal file/folder in OS explorer, or native open/save picker dialogs in Desktop mode).",
        {
            {"selected_clip_id", str_prop("Clip id to select in timeline & inspector, or \"none\" to clear selection.")},
            {"tool", enum_prop({"select", "blade", "razor", "slip"})},
            {"active_tool", enum_prop({"select", "razor", "slip"})},
            {"theme", enum_prop({"dark", "grey", "amber", "light", "system"})},
            {"language", enum_prop({"en", "zh-CN", "ja", "fr", "de", "ko"})},
            {"strip_mode", bool_prop("Toggle minimal monochrome strip mode on timeline.")},
            {"snap", bool_prop("Toggle timeline magnetic snapping.")},
            {"sticky", bool_prop("Toggle Sticky Edges downstream ripple trim.")},
            {"media_filter", enum_prop({"all", "video", "image", "audio"})},
            {"active_folder", str_prop("Filter media bin to a folder id, or \"none\"/empty for all media.")},
            {"show_hidden_media", bool_prop("Toggle visibility of hidden media items in the media library.")},
            {"search_query", str_prop("Set media library search query.")},
            {"modal", enum_prop({"none", "export", "mcp", "magic", "shortcuts", "health", "settings", "cases", "models", "versions", "transcript", "gallery", "multicam"})},
            {"scope_mode", enum_prop({"histogram", "waveform", "parade"})},
            {"show_guides", bool_prop("Show 90% title safe-area & rule-of-thirds overlay guides on the preview canvas.")},
            {"show_safe_zones", bool_prop("Show 18x32 face-avoiding Top-3 safe-zone green overlay boxes on the preview canvas.")},
            {"time_style", enum_prop({"timecode", "seconds"})},
            {"auto_save", bool_prop("Toggle automatic project saving.")},
            {"hide_magic", bool_prop("Hide or show the Magic AI bar in the desktop UI.")},
            {"audio_scrub", bool_prop("Toggle real-time audio scrubbing while dragging playhead.")},
            {"carry_overlays", bool_prop("Toggle carrying upper overlay clips when moving/rippling V1 clips.")},
            {"fullscreen", bool_prop("Toggle preview stage fullscreen mode.")},
            {"magic_engine", enum_prop({"local", "cli", "api"})},
            {"magic_effort", enum_prop({"low", "medium", "high"})},
            {"toast", str_prop("Display a brief notification banner in the desktop UI.")},
            {"clipboard_text", str_prop("Write UTF-8 text to the OS system clipboard.")},
            {"reveal_path", str_prop("Reveal an existing local file or folder in the OS file manager (Explorer/Finder).")},
            {"dialog", enum_prop({"open_project", "save_project", "import_media", "pick_cube", "import_captions", "export_captions", "pick_watch_dir", "pick_export_dir", "pick_whisper_bin", "pick_whisper_model", "pick_onnx_runtime", "pick_sherpa_runtime"}, "Open a native OS file/save/directory picker dialog in DirectCut Desktop (returns structured non-blocking guidance in headless CLI).")},
            {"dialog_default_path", str_prop("Optional default file/directory path for native OS dialog.")},
            {"dialog_title", str_prop("Optional custom title for native OS dialog.")},
            {"open_os", bool_prop("In headless CLI, actually launch OS Explorer/Finder for reveal_path (default false to keep CI non-intrusive).")},
            {"dry_run", bool_prop("Validate OS action without modifying clipboard or opening GUI windows (default false).")}
        }));

    arr.push_back(make_tool("get_workspace_state", "Get full workspace & UI state",
        "Returns hardware engine summary, project metadata, playhead/playback status, undo/redo history depth, active draft count and live desktop UI state.",
        nlohmann::json::object(), {}, true));

    arr.push_back(make_tool("batch_edit", "Atomic multi-step batch edit",
        "Executes an ordered sequence of MCP tool calls atomically in one request. Automatically rolls back all project changes if any step fails (unless stop_on_error is false).",
        {
            {"steps", {
                {"type", "array"},
                {"description", "Ordered list of {tool, arguments} tool calls (max 64, cannot nest batch_edit)."},
                {"items", {
                    {"type", "object"},
                    {"properties", {
                        {"tool", str_prop("MCP tool name to execute.")},
                        {"arguments", {{"type", "object"}, {"description", "Arguments object for the tool."}}}
                    }},
                    {"required", nlohmann::json::array({"tool"})}
                }}
            }},
            {"stop_on_error", bool_prop("Stop and rollback on first error (default true).")}
        },
        {"steps"}));

    arr.push_back(make_tool("organize_media", "Organize media folders, watchers & hidden items",
        "Creates, renames, deletes, disk-syncs, or starts/stops real-time disk watchers for media folders, moves assets into/out of folders, and hides or unhides media assets in the library.",
        {
            {"action", enum_prop({"create_folder", "rename_folder", "delete_folder", "move_to_folder", "hide", "unhide", "sync_folders", "watch_disk", "unwatch_disk", "list_watched"})},
            {"folder_id", str_prop("Existing folder id (for rename_folder, delete_folder, move_to_folder, sync_folders, watch_disk or unwatch_disk).")},
            {"folder_name", str_prop("Folder name (for create_folder, rename_folder, target folder lookup, sync_folders, watch_disk or unwatch_disk; empty/null in move_to_folder moves back to root).")},
            {"disk_path", str_prop("Optional local filesystem directory path bound to a folder on create_folder or watch_disk for real-time watching and two-way sync_folders.")},
            {"all", bool_prop("For unwatch_disk: set true to stop watching all disk-bound folders at once.")},
            {"asset_ids", str_arr_prop("Asset IDs or names to move, hide, unhide, or place in a new folder.")}
        },
        {"action"}));

    // 58..62: DirectCut v1.1.0 Signature Beyond-Editroom Superpowers
    arr.push_back(make_tool("remove_silences", "Detect & ripple-cut silent pauses",
        "Pure local C++20 48kHz RMS silence/breath detector and ripple jump-cutter. Keeps linked video+audio pairs synced with paired linkIDs and skips locked tracks.",
        {
            {"clip_id", str_prop("Optional specific clip id (video or linked audio) to analyze and cut.")},
            {"track", str_prop("Optional track name (V1, A1...) to restrict silence cutting.")},
            {"threshold_db", num_prop("Silence RMS threshold in dBFS (-90..-3, default -36).")},
            {"min_silence_sec", num_prop("Minimum silence duration in seconds to cut (default 0.45).")},
            {"padding_sec", num_prop("Breath padding kept on each side in seconds (default 0.08).")},
            {"dry_run", bool_prop("Detect and report silence spans without modifying timeline (default false).")}
        }));

    arr.push_back(make_tool("get_scopes", "3-in-1 video scopes (Histogram, Waveform & RGB Parade)",
        "Computes 64-bin Luma Histogram, 128x64 Luma Waveform, 128x64 RGB Parade, exposure percentiles, per-channel clipping and color-cast diagnosis.",
        {
            {"time", num_prop("Timeline seconds (default: current playhead).")},
            {"mode", enum_prop({"all", "histogram", "waveform", "parade"})},
            {"include_grids", bool_prop("Include base64-encoded 128x64 density grids for waveform/parade (default false to save tokens).")}
        },
        {}, true));

    arr.push_back(make_tool("import_export_captions", "Import or export SRT / WebVTT captions",
        "Imports standard .srt/.vtt subtitle files (UTF-8 BOM supported) into project captions or exports current captions to .srt/.vtt with optional captionFixes.",
        {
            {"action", enum_prop({"import", "export"})},
            {"path", str_prop("Absolute path to the .srt or .vtt file.")},
            {"format", enum_prop({"srt", "vtt"})},
            {"replace", bool_prop("On import, replace existing caption overrides (default true).")},
            {"apply_fixes", bool_prop("Apply project.captionFixes word replacements (default true).")}
        },
        {"action", "path"}));

    arr.push_back(make_tool("copy_attributes", "Copy & paste clip attributes",
        "Batch-copies color grade, effects, transform and/or audio attributes from one source clip onto multiple target clips (skipping locked tracks and incompatible clip kinds).",
        {
            {"source_clip_id", str_prop("Source clip id to copy attributes from.")},
            {"target_clip_ids", str_arr_prop("Target clip ids to paste attributes onto.")},
            {"attributes", {{"type", "array"}, {"items", enum_prop({"grade", "effects", "transform", "audio"})}, {"description", "Attribute groups to copy (default all four)."}}}
        },
        {"source_clip_id", "target_clip_ids"}));

    arr.push_back(make_tool("project_health_check", "AI project health check & safe auto-fix",
        "Audits the project across 7 diagnostic categories (missing/unused media, timeline gaps, orphan/desynced links, muted tracks/clips, title safe area, loudness risk) and optionally runs safe auto-fixes.",
        {
            {"auto_fix", bool_prop("Apply safe automatic fixes (close gaps, clear orphan links, clamp title safe area; never prunes unused media unless explicitly requested). Default false.")},
            {"fix_codes", str_arr_prop("Optional list of specific issue codes to fix (e.g. TIMELINE_GAP, ORPHAN_LINK, TITLE_SAFE_AREA, UNUSED_MEDIA).")},
            {"prune_unused_media", bool_prop("Explicitly allow removing UNUSED_MEDIA from the library during auto_fix (default false).")},
            {"check_loudness", bool_prop("Run ITU-R BS.1770-4 loudness risk audit across timeline audio (default false).")}
        }));

    // 63..64: DirectCut v1.2.0 Offline ASR Auto-Captions & Missing Media Relink
    arr.push_back(make_tool("relink_media", "Relink missing or moved media files",
        "Relinks a specific missing media asset to a new file path, or recursively scans a search directory to automatically relink all offline media assets by filename.",
        {
            {"asset_id", str_prop("Specific asset id or name to relink (used with new_path).")},
            {"new_path", str_prop("New absolute file path for asset_id.")},
            {"search_dir", str_prop("Directory path to recursively scan and relink all missing project assets by filename.")}
        }));

    arr.push_back(make_tool("transcribe_media", "Offline speech transcription & auto-captions",
        "Runs offline speech-to-text transcription (disk cache, sidecar .srt/.vtt, local whisper.cpp CLI, or pure C++ VAD speech-segment fallback) and optionally writes aligned cues directly onto the project caption track.",
        {
            {"asset_id", str_prop("Optional library asset id/name to transcribe (auto-picks first audio-bearing timeline clip if omitted).")},
            {"clip_id", str_prop("Optional timeline clip id to transcribe.")},
            {"language", str_prop("ISO language hint: auto, en, zh, ja, fr, de, ko (default auto).")},
            {"whisper_bin", str_prop("Optional explicit path to local whisper-cli executable.")},
            {"model_path", str_prop("Optional explicit path to local ggml whisper model (.bin).")},
            {"force", bool_prop("Bypass transcript cache and re-run transcription (default false).")},
            {"vad_fallback", bool_prop("If whisper.cpp is not installed, generate accurate speech-activity caption slots via pure C++ VAD (default true).")},
            {"apply_to_captions", bool_prop("Write aligned transcript cues onto the project caption track (default true).")},
            {"dynamic_sync", bool_prop("When true with apply_to_captions, bind captions dynamically to clip timing (no static overrides) so subsequent move/trim/speed/remove_silences stay 100% synced (default false).")},
            {"max_chars_per_line", int_prop("Max display columns per generated caption page (12..96, default 36; CJK chars count as 2 columns, portrait capped at 26).")},
            {"replace_existing", bool_prop("Replace existing caption overrides when applying (default true).")}
        }));

    // 65: Built-in Real-World Community Case Library
    arr.push_back(make_tool("case_library", "Browse & load built-in community case templates",
        "Lists the 5 built-in real-world community editing case templates or loads a complete multi-track case project (with optional MagicShow AI swarm playback animation).",
        {
            {"action", enum_prop({"list", "load"})},
            {"case_id", str_prop("Case template id to load (e.g. case1_kiwi_vertical, case2_kobin_kintsugi, case3_birthday_montage, case4_podcast_greenscreen, case5_alpine_hdr_headless).")},
            {"animate", bool_prop("When loading in the desktop UI, trigger MagicThinking -> MagicShow swarm playback animation (default false).")}
        },
        {"action"}));

    // 66: Unified In-App Local AI Model Manager (whisper.cpp GGML + ONNX Vision/Face/Aesthetic)
    arr.push_back(make_tool("model_manager", "Manage local AI models (sherpa-onnx, whisper.cpp & ONNX)",
        "Lists, checks status, downloads (including .tar.bz2 auto-extract, mirror & DIRECTCUT_MODEL_BASE_URL support and SHA-256 verification), registers local files/folders, activates, deletes local AI models, configures mirror, or hot-switches the ONNX Runtime / sherpa-onnx C-API library paths.",
        {
            {"action", enum_prop({"list", "status", "activate", "register_local", "delete", "download", "set_mirror", "set_onnx_runtime", "set_sherpa_onnx_runtime", "open_folder"})},
            {"model_id", str_prop("Built-in 11 model ids: sherpa-sensevoice-small-int8, sherpa-paraformer-zh-int8, silero-vad, onnx-modnet-portrait, onnx-yunet-face, onnx-clip-vit-b32-visual, onnx-aesthetic-v2, whisper-tiny, whisper-base, whisper-small, whisper-large-v3-turbo-q5.")},
            {"path", str_prop("Local .bin/.onnx file path or sherpa_asr model folder path (required for register_local).")},
            {"dll_path", str_prop("Absolute path to onnxruntime or sherpa-onnx-c-api shared library for set_onnx_runtime / set_sherpa_onnx_runtime (empty string restores auto-probing).")},
            {"open_os", bool_prop("When true with open_folder in headless CLI, opens the OS file manager window.")},
            {"dry_run", bool_prop("Validate open_folder without launching an OS file manager window.")},
            {"copy", bool_prop("When registering a local model file, copy it into the managed Models/ folder (default false).")},
            {"activate", bool_prop("Set this model as active for its kind after register_local or download (default true).")},
            {"remove_file", bool_prop("When deleting a model, also remove its file if stored inside the managed Models/ folder (default true).")},
            {"mirror", enum_prop({"official", "hf-mirror"})},
            {"expected_sha256", str_prop("Optional lowercase hex SHA-256 digest to verify after download.")}
        },
        {"action"}));

    // 67..72: DirectCut v1.8.0 100% Full-Software MCP Parity Tools
    arr.push_back(make_tool("magic_director", "Magic Director fast-path, DAG & slot compiler",
        "Plans or executes offline Magic Fast-Path / Choreographer V2 multi-wave DAG edits, compiles structured LocalBrain intent slots deterministically, or reads/writes Magic engine configuration.",
        {
            {"action", enum_prop({"plan", "run", "compile_slots", "get_config", "set_config"})},
            {"prompt", str_prop("Natural-language editing instruction (required for plan and run).")},
            {"effort", enum_prop({"low", "medium", "high"})},
            {"playhead", num_prop("Optional playhead time override in seconds.")},
            {"selected_clip_id", str_prop("Optional selected clip id context.")},
            {"slots", {{"type", "object"}, {"description", "Structured LocalBrain intent slot JSON object (for compile_slots)."}}},
            {"execute", bool_prop("Execute compiled steps atomically in the engine (default false for plan/compile_slots, true for run).")},
            {"engine_mode", enum_prop({"local", "cli", "api"})},
            {"model", str_prop("Optional Magic LLM model identifier (for set_config).")},
            {"base_url", str_prop("Optional Magic API base URL (for set_config).")}
        },
        {"action"}));

    arr.push_back(make_tool("manage_tabs", "Manage project tabs & crash recovery",
        "Lists, creates, switches, or closes multi-project tabs in the desktop workspace, and inspects or clears crash recovery snapshots.",
        {
            {"action", enum_prop({"list", "new", "switch", "close", "close_others", "list_recovery", "clear_recovery"})},
            {"tab_id", str_prop("Target tab id (for switch, close or close_others).")},
            {"index", int_prop("Optional 0-based tab index (for switch or close).")},
            {"title", str_prop("Optional title for a newly created tab (for new).")},
            {"force", bool_prop("Force-close dirty tabs without confirmation (default false).")}
        },
        {"action"}));

    arr.push_back(make_tool("get_telemetry", "Live audio meters, voice enhance & preview transport telemetry",
        "Reads live master & per-track 32-slot audio meters, voice isolation progress, dual-slot GPU Staging Ring / OS SharedFrameRing / WebGL2-PBO transport metrics, or toggles 16F linear HDR preview.",
        {
            {"action", enum_prop({"all", "audio_meters", "enhance_progress", "preview_transport", "set_preview_options"})},
            {"asset_id", str_prop("Optional asset_id filter for enhance_progress.")},
            {"hdr16f_preview", bool_prop("Enable or disable 16-bit floating-point linear HDR preview (for set_preview_options).")},
            {"use_hdr16f_preview", bool_prop("Alias of hdr16f_preview.")}
        },
        {"action"}));

    arr.push_back(make_tool("quick_timeline_ops", "One-click timeline macros (even out audio, crop project, reverse copy, slip)",
        "Executes high-level NLE timeline macros: BS.1770-4 loudness leveling across clips (expanding linked audio), cropping the entire project to [start, end], creating an independent reversed copy of a clip, or Slip editing (shifting source_start while preserving timeline start/duration and keeping linked audio synced).",
        {
            {"action", enum_prop({"even_out_audio", "crop_project", "reverse_copy", "slip"})},
            {"clip_ids", str_arr_prop("Optional clip ids for even_out_audio (defaults to all unlocked audio-bearing clips).")},
            {"target_lufs", num_prop("Target loudness in LUFS for even_out_audio (-40..-5, default -16.0).")},
            {"start", num_prop("Crop range start in seconds for crop_project (defaults to project in_point).")},
            {"end", num_prop("Crop range end in seconds for crop_project (defaults to project out_point).")},
            {"clip_id", str_prop("Target clip id (for reverse_copy or slip).")},
            {"slip_delta", num_prop("Source offset delta in seconds for slip (positive moves later into source media, negative earlier; clamped to asset bounds).")},
            {"delta", num_prop("Alias of slip_delta.")},
            {"delta_sec", num_prop("Alias of slip_delta.")},
            {"insert_at", num_prop("Optional timeline insertion start in seconds for reverse_copy (defaults to immediately after source clip).")}
        },
        {"action"}));

    arr.push_back(make_tool("manage_shortcuts", "Inspect, rebind & reset keyboard shortcuts",
        "Lists all editor keyboard shortcut bindings, rebinds an action with automatic conflict resolution, or resets one or all bindings to factory defaults.",
        {
            {"action", enum_prop({"list", "set", "reset"})},
            {"action_id", str_prop("Shortcut action identifier (e.g. playback.toggle, edit.split, tool.blade).")},
            {"shortcut", str_prop("New key combo string (e.g. \"Ctrl+Shift+B\", \"K\", or empty string to unbind).")},
            {"all", bool_prop("When action is reset, reset every shortcut back to factory defaults.")}
        },
        {"action"}));

    arr.push_back(make_tool("app_updater", "Application updater & FFmpeg LGPL about info",
        "Queries updater state, safely triggers update checks, toggles auto-check preference, initiates download/install when packaged, or returns DirectCut version and FFmpeg LGPL compliance metadata.",
        {
            {"action", enum_prop({"status", "check", "set_auto_check", "download", "install", "about"})},
            {"enabled", bool_prop("Enable or disable automatic update checks (for set_auto_check).")}
        },
        {"action"}));

    // 73..77: DirectCut v1.9.0 Wave 1 Tools (Script Edit, Transcript Edit, Export QA, Contact Sheet, Versions)
    arr.push_back(make_tool("script_edit", "Frame-free timeline.md script editing (read / plan / apply)",
        "Exports a frame-number-free timeline.md ([cN]/[sN]/[silence=Xs] with djb2 script_stamp & word fingerprints), validates and plans edits (rejecting stale stamps or LLM word tampering), and atomically applies edits across both Video and linked Audio tracks in one Undo step.",
        {
            {"action", enum_prop({"read", "plan", "apply"})},
            {"markdown", str_prop("Edited timeline.md document (required for plan and apply).")},
            {"script_stamp", str_prop("Optimistic concurrency lock returned by read (auto-detected from markdown header if omitted).")},
            {"cut_pad_sec", num_prop("Bidirectional breath padding around sub-sentence cuts in seconds (0..0.25, default 0.04).")}
        },
        {"action"}));

    arr.push_back(make_tool("transcript_edit", "Word-level text-based editing, filler cleanup & silence compression",
        "Lists timeline-mapped transcript words with speaker tags, deletes selected word_ids, cleans EN/ZH fillers (um/uh/er/like/you know/那个/就是/然后/呃/嗯), or compresses pauses (tight/natural/broadcast/custom), synchronously cutting both Video and linked Audio tracks in a single Undo step.",
        {
            {"action", enum_prop({"get_words", "delete_words", "clean_fillers", "compress_silences"})},
            {"clip_id", str_prop("Optional clip id filter (defaults to all timeline clips, linked A/V deduplicated).")},
            {"word_ids", str_arr_prop("Word IDs from get_words to delete (required for delete_words).")},
            {"cut_pad_sec", num_prop("Bidirectional breath padding around cuts in seconds (0..0.25, default 0.04).")},
            {"languages", str_arr_prop("Languages for clean_fillers (e.g. [\"en\", \"zh\"], default all).")},
            {"dry_run", bool_prop("Preview planned cut ranges without modifying the timeline (default false).")},
            {"mode", enum_prop({"tight", "natural", "broadcast", "custom"})},
            {"max_pause_sec", num_prop("Target retained pause length in seconds for compress_silences.")},
            {"min_pause_sec", num_prop("Minimum pause duration threshold to compress in seconds.")}
        },
        {"action"}));

    arr.push_back(make_tool("verify_export_qa", "Single-pass exported video/audio QA verification & dual-review repair patches",
        "Scans an exported video/audio file in a single native FFmpeg + BS.1770-4 pass for black frames, frozen frames, >4.2s stale static shots, overexposed highlight clipping, subtitle Y-position jumps, prolonged audio silence, true-peak clipping (> -0.3 dBTP), spec mismatches, and 5% edge-safe subtitle crowding, returning a 0..100 QA score, structured repair_patches for ?draft= second-pass fixing, and optional cut contact sheet.",
        {
            {"path", str_prop("Absolute path to the exported video or audio file.")},
            {"expected_width", int_prop("Optional expected video width in pixels.")},
            {"expected_height", int_prop("Optional expected video height in pixels.")},
            {"expected_fps", num_prop("Optional expected frame rate.")},
            {"target_lufs", num_prop("Optional target loudness in LUFS (warns if deviation > 2.0 LU).")},
            {"max_static_shot_sec", num_prop("Optional max low-motion shot duration before STATIC_SHOT_TOO_LONG warning (default 4.2s, <= 0 disables).")},
            {"overexposure_luma_pct", num_prop("Optional % threshold of blown highlights luma>=245 per frame (default 12.0, <= 0 disables).")},
            {"subtitle_jump_ratio", num_prop("Optional normalized subtitle band Y-jump threshold 0..1 (default 0.06, <= 0 disables).")},
            {"cut_times", num_arr_prop("Optional cut timestamps (seconds) to render before/after comparison pairs.")},
            {"include_cut_contact_sheet", bool_prop("When true with cut_times, returns a 2-column before/after cut contact sheet JPEG (default false).")}
        },
        {"path"}, true));

    arr.push_back(make_tool("view_contact_sheet", "Labeled multi-frame contact sheet & 36/108-frame dual-review boards",
        "Renders single or paginated multi-frame review sheet JPEGs (up to 108 frames across 3x 6x6 boards via preset='review_108') with crisp [1] 0.00s badge labels from the live timeline, a library asset, or an exported video file, optionally saving review_sheet_NN.jpg files to output_dir.",
        {
            {"source", enum_prop({"timeline", "asset", "file"})},
            {"asset_id", str_prop("Library asset id or name (required when source is \"asset\").")},
            {"path", str_prop("Absolute path to an exported MP4/MOV video file (required when source is \"file\").")},
            {"preset", enum_prop({"custom", "review_36", "review_108"}, "Optional high-density dual-review preset: review_36 (1x 6x6=36 frames) or review_108 (3x 6x6=108 frames).")},
            {"start", num_prop("Optional range start time in seconds (default 0).")},
            {"end", num_prop("Optional range end time in seconds (default full duration).")},
            {"count", int_prop("Number of frames to sample (1..108, default 6, or 36/108 when preset is set).")},
            {"cols", int_prop("Grid column count (1..8, default 3, or 6 when preset is set).")},
            {"frames_per_sheet", int_prop("Max tiles per JPEG sheet for pagination (1..36, default 36).")},
            {"tile_width", int_prop("Width of each tile in pixels (120..640, default 320, or 240 for review_36/review_108).")},
            {"jpeg_quality", int_prop("JPEG quality scale passed to FFmpeg MJPEG 2..15 where lower is sharper (default 5).")},
            {"output_dir", str_prop("Optional directory path where review_sheet_01.jpg..review_sheet_NN.jpg are written.")}
        },
        {}, true));

    arr.push_back(make_tool("manage_versions", "Named & automatic project version snapshots",
        "Lists, saves, restores, or deletes project snapshots in the shared <cache>/Versions/<projectKey>/ store. Manual snapshots are never evicted; automatic milestones keep up to 30 SHA-256 deduplicated entries; restore auto-saves a pre-restore backup first (blocked inside Draft sandboxes).",
        {
            {"action", enum_prop({"list", "save", "restore", "delete"})},
            {"version_id", str_prop("Snapshot id (required for restore and delete).")},
            {"name", str_prop("Optional human-readable snapshot label (for save).")},
            {"kind", enum_prop({"manual", "auto"})},
            {"project_key", str_prop("Optional explicit project storage key (auto-derived from file path or title if omitted).")}
        },
        {"action"}));

    // 78..82: DirectCut v2.0.0 Wave 2 Tools (44 WGSL FX Stack, Cubic Bezier Keyframes, FlexCrop/Layouts/Auto-Reframe, Safe Zones & NCC Tracker, Multicam)
    arr.push_back(make_tool("set_fx_stack", "Manage 44 WGSL per-clip visual FX stack",
        "Lists all 44 built-in WGSL FX presets (blur, stylize, optics, film, keying, kinetic shake/impact, retro VHS/CRT) or gets, adds, updates, removes, reorders, or clears FX items on a visual clip.",
        {
            {"action", enum_prop({"list_presets", "get", "add", "update", "remove", "reorder", "clear"})},
            {"clip_id", str_prop("Target visual clip id (required except for list_presets).")},
            {"fx_id", str_prop("FX item id (for update, remove, or optional explicit id on add).")},
            {"index", int_prop("0-based stack index (for add insert position, update or remove).")},
            {"kind", enum_prop({"mosaic", "gaussian_blur", "magnifier", "luma_key", "handheld_shake", "tilt_shift", "glow", "glitch", "rgb_split", "light_leak", "film_grain", "vignette", "duotone", "fisheye", "clarity", "posterize", "halation", "sharpen", "impact_shake", "camera_zoom_pulse", "earthquake", "speed_lines", "vhs_tape", "crt_scanlines", "old_film", "sepia_vintage", "polaroid_fade", "bad_tv", "chromatic_pulse", "radial_blur", "directional_blur", "prism_refraction", "anamorphic_flare", "dreamy_soft", "lens_vignette_warm", "mirror_kaleidoscope", "pixel_art", "halftone_dots", "sketch_edges", "thermal_vision", "night_vision", "neon_edges", "emboss", "solarize"})},
            {"enabled", bool_prop("Enable or bypass this FX item (default true).")},
            {"intensity", num_prop("Effect strength 0..1 (default 0.5).")},
            {"params", {{"type", "object"}, {"description", "Optional numeric effect parameters (e.g. blockSize, radius, zoom, threshold, slices, levels)."}}},
            {"fx_ids", str_arr_prop("Ordered list of FX item ids (for reorder).")},
            {"from_index", int_prop("Source index (for reorder).")},
            {"to_index", int_prop("Destination index (for reorder).")}
        },
        {"action"}));

    arr.push_back(make_tool("manage_keyframes", "9-property cubic Bezier keyframes (de Casteljau split)",
        "Reads, sets, removes, clears, or evaluates clip-local cubic Bezier keyframes across 9 properties (x, y, scale, scale_x, scale_y, rotation, opacity, volume, blur) with linear/ease_in/ease_out/ease_in_out/bezier handles.",
        {
            {"action", enum_prop({"get", "set", "remove", "clear", "evaluate"})},
            {"clip_id", str_prop("Target clip id.")},
            {"property", enum_prop({"x", "y", "scale", "scale_x", "scale_y", "rotation", "opacity", "volume", "blur"})},
            {"time", num_prop("Clip-local time in seconds (for set, remove or evaluate).")},
            {"value", num_prop("Target property value (for single-point set).")},
            {"easing", enum_prop({"linear", "ease_in", "ease_out", "ease_in_out", "bezier"})},
            {"handle_out", num_arr_prop("Outgoing cubic Bezier handle [x, y] (x in 0..1).")},
            {"handle_in", num_arr_prop("Incoming cubic Bezier handle [x, y] (x in 0..1).")},
            {"points", {{"type", "array"}, {"description", "Batch array of {time, value, easing, handle_out, handle_in} points (for set)."}, {"items", {{"type", "object"}}}}},
            {"replace", bool_prop("Replace existing points for property on set (default false).")},
            {"index", int_prop("Optional point index for remove.")},
            {"tolerance", num_prop("Time match tolerance in seconds for remove (default 0.02).")},
            {"times", num_arr_prop("Array of clip-local timestamps to batch-evaluate.")}
        },
        {"action", "clip_id"}));

    arr.push_back(make_tool("apply_layout_and_reframe", "FlexCrop, BackgroundFill, 8 named layouts, pixel-slot & Auto-Reframe",
        "Lists or applies 8 named multi-track layouts (split_2h, split_2v, pip_br/bl/tr/tl, grid_2x2, side_by_side_3), configures per-clip FlexCrop, computes exact canvas pixel slots (set_pixel_slot for rect/circle/rounded PiP), sets blurred/solid BackgroundFill, or computes Auto-Reframe keyframes.",
        {
            {"action", enum_prop({"list_layouts", "set_flex_crop", "set_background_fill", "apply_named_layout", "auto_reframe", "set_pixel_slot"})},
            {"clip_id", str_prop("Target clip id (for set_flex_crop, set_background_fill, set_pixel_slot or auto_reframe).")},
            {"clip_ids", str_arr_prop("Optional ordered clip ids for apply_named_layout.")},
            {"layout", enum_prop({"split_2h", "split_2v", "pip_br", "pip_bl", "pip_tr", "pip_tl", "grid_2x2", "side_by_side_3"})},
            {"time", num_prop("Timeline time to select active multi-track clips for apply_named_layout (default playhead).")},
            {"x", num_prop("Pixel slot top-left X coordinate on canvas (for set_pixel_slot).")},
            {"y", num_prop("Pixel slot top-left Y coordinate on canvas (for set_pixel_slot).")},
            {"width", num_prop("Pixel slot width in px (for set_pixel_slot; circle uses this as diameter).")},
            {"height", num_prop("Pixel slot height in px (for set_pixel_slot).")},
            {"focus_y", num_prop("Vertical crop focus 0..1 when cropping tall/wide sources in set_pixel_slot (default 0.35).")},
            {"top", num_prop("FlexCrop top edge fraction 0..0.49.")},
            {"bottom", num_prop("FlexCrop bottom edge fraction 0..0.49.")},
            {"left", num_prop("FlexCrop left edge fraction 0..0.49.")},
            {"right", num_prop("FlexCrop right edge fraction 0..0.49.")},
            {"corner_radius", num_prop("FlexCrop rounded corner radius 0..0.5.")},
            {"reset", bool_prop("Reset FlexCrop to identity.")},
            {"mode", enum_prop({"none", "blur", "solid"})},
            {"blur_radius", num_prop("BackgroundFill blur radius 1..120 (default 24).")},
            {"dim", num_prop("BackgroundFill dim darkening factor 0..1 (default 0.25).")},
            {"color", str_prop("BackgroundFill solid color hex (#RRGGBB).")},
            {"target_aspect", num_prop("Auto-Reframe target aspect ratio (e.g. 0.5625 for 9:16).")},
            {"shape", enum_prop({"vertical", "square", "portrait", "landscape", "rect", "circle", "rounded"})},
            {"sample_step_sec", num_prop("Auto-Reframe sampling interval in seconds (default 0.5).")},
            {"ema_alpha", num_prop("Auto-Reframe EMA smoothing alpha 0.05..1 (default 0.30).")},
            {"dry_run", bool_prop("Compute Auto-Reframe keyframes without modifying the project (default false).")}
        },
        {"action"}));

    arr.push_back(make_tool("track_and_safe_zones", "18x32 face-avoiding safe zones & two-level pyramid NCC tracking",
        "Computes Top-3 largest empty safe zones on an 18x32 face+saliency occupancy grid, automatically repositions captions or titles to avoid faces, or runs two-level pyramid NCC object tracking (stride=4 coarse + stride=1 fine + parabolic sub-pixel fit) and binds keyframes.",
        {
            {"action", enum_prop({"analyze_safe_zones", "apply_caption_avoidance", "place_in_safe_zone", "track_object"})},
            {"time", num_prop("Timeline seconds (default playhead).")},
            {"clip_id", str_prop("Target clip id (for place_in_safe_zone or track_object).")},
            {"zone_index", int_prop("Safe zone rank 0..2 for place_in_safe_zone (default 0).")},
            {"include_saliency_clutter", bool_prop("Include high-frequency visual clutter in occupancy grid (default true).")},
            {"extra_occupied", {{"type", "array"}, {"description", "Optional extra occupied {x, y, w, h} normalized boxes."}, {"items", {{"type", "object"}}}}},
            {"init_cx", num_prop("Initial ROI center X 0..1 for track_object (auto-detected if omitted).")},
            {"init_cy", num_prop("Initial ROI center Y 0..1 for track_object (auto-detected if omitted).")},
            {"box_w", num_prop("ROI normalized width 0.04..0.8 (default 0.18).")},
            {"box_h", num_prop("ROI normalized height 0.04..0.8 (default 0.18).")},
            {"x", num_prop("Shorthand alias for init_cx.")},
            {"y", num_prop("Shorthand alias for init_cy.")},
            {"w", num_prop("Shorthand alias for box_w.")},
            {"h", num_prop("Shorthand alias for box_h.")},
            {"step_sec", num_prop("Tracking frame step in seconds (default 0.20).")},
            {"start_offset", num_prop("Clip-local start offset in seconds for track_object.")},
            {"duration", num_prop("Max tracking duration in seconds.")},
            {"apply_to_clip_id", str_prop("Optional overlay clip id to bind follow x/y keyframes onto.")},
            {"apply_keyframes", bool_prop("Write tracked x/y keyframes onto apply_to_clip_id or source clip (default true).")},
            {"mode", enum_prop({"follow", "center"})},
            {"dry_run", bool_prop("Preview safe-zone plan or tracking points without mutating the project (default false).")}
        },
        {"action"}));

    arr.push_back(make_tool("multicam_edit", "Multicam group, 3-tier sync & reversible live camera switching",
        "Lists, creates, synchronizes (Timecode -> creation_time -> 4kHz/200Hz audio waveform NCC), atomically switches camera angles (preserving master audio by default and fully reversible with zero drift), or dissolves multicam groups.",
        {
            {"action", enum_prop({"list_groups", "create_group", "sync_audio", "switch_cam", "dissolve_group"})},
            {"group_id", str_prop("Multicam group id or name (for sync_audio, switch_cam or dissolve_group).")},
            {"name", str_prop("Group display name (for create_group).")},
            {"asset_ids", str_arr_prop("2+ library asset ids or names (for create_group).")},
            {"sync_method", enum_prop({"auto", "timecode", "creation_time", "audio", "manual"})},
            {"auto_sync", bool_prop("Run 3-tier sync automatically on create_group (default true).")},
            {"place_on_timeline", bool_prop("Place Angle 0 clip onto timeline on create_group (default true).")},
            {"track", str_prop("Target video track for placement (default V1).")},
            {"start", num_prop("Timeline start for placed multicam clip.")},
            {"duration", num_prop("Optional placed clip duration.")},
            {"angle_index", int_prop("0-based target camera angle index (for switch_cam).")},
            {"angle", int_prop("Alias of angle_index.")},
            {"time", num_prop("Timeline timestamp at which to switch camera angle (default playhead).")},
            {"keep_master_audio", bool_prop("Keep master angle audio continuous across camera cuts (default true).")}
        },
        {"action"}));

    // 83: Native FFmpeg libavfilter, libass & Controlled CLI Filter Graph
    arr.push_back(make_tool("ffmpeg_filter", "Native FFmpeg libavfilter, libass & controlled CLI graphs",
        "Inspects linked FFmpeg 9.1 libavfilter/libass/CLI capabilities, lists built-in broadcast/cinema filter presets, binds per-clip or project-master FFmpeg video/audio filtergraphs, selects the subtitle burn-in engine (native vs ffmpeg_ass), or executes controlled local FFmpeg filter_complex graphs.",
        {
            {"action", enum_prop({"inspect_capabilities", "list_presets", "set_clip_filter", "set_master_filter", "set_subtitle_engine", "run_graph"})},
            {"clip_id", str_prop("Target clip id (for set_clip_filter).")},
            {"vf", str_prop("FFmpeg video filter description or preset id (pass \"none\" or \"\" with clear to remove).")},
            {"af", str_prop("FFmpeg audio filter description or preset id (pass \"none\" or \"\" with clear to remove).")},
            {"clear", bool_prop("Clear existing FFmpeg filter(s) on the target clip or project master.")},
            {"engine", enum_prop({"native", "ffmpeg_ass"}, "Subtitle rendering engine for set_subtitle_engine.")},
            {"inputs", str_arr_prop("Ordered local media input file paths for run_graph.")},
            {"filter_complex", str_prop("Validated FFmpeg filter_complex string for run_graph.")},
            {"maps", str_arr_prop("Stream mapping labels for run_graph (e.g. [vout], 0:a?).")},
            {"output_path", str_prop("Local output file path for run_graph (optional; auto-generated in Exports if omitted).")},
            {"video_codec", str_prop("Video encoder for run_graph (e.g. h264_nvenc, prores, copy).")},
            {"audio_codec", str_prop("Audio encoder for run_graph (e.g. aac, pcm_s24le, copy).")},
            {"fps", num_prop("Output frame rate override for run_graph.")},
            {"bitrate_kbps", int_prop("Video bitrate in kbps for run_graph.")},
            {"extra_output_args", str_arr_prop("Safe allowlisted output flags for run_graph (e.g. -pix_fmt yuv420p -shortest).")},
            {"timeout_sec", int_prop("Timeout in seconds for run_graph (1..600, default 180).")}
        },
        {"action"}));

    // 84: Parametric Vector Shape Clips (Analytic 2D SDF Rasterizer)
    arr.push_back(make_tool("manage_shape", "Add or style parametric vector Shape clips",
        "Lists all 8 built-in vector shapes (rounded_rect, rectangle, circle, ellipse, triangle, star, arrow, capsule), or adds/updates a parametric Shape clip with solid or linear gradient fill, stroke, and drop shadow.",
        {
            {"action", enum_prop({"list_shapes", "add", "update"})},
            {"clip_id", str_prop("Existing Shape clip id (required for update).")},
            {"shape", enum_prop({"rounded_rect", "rectangle", "circle", "ellipse", "triangle", "star", "arrow", "capsule"})},
            {"start", num_prop("Timeline start in seconds (for add; default 0).")},
            {"duration", num_prop("Duration in seconds (for add; default 3.0).")},
            {"track", str_prop("Optional target video track like V2 (auto-picks free track above V1 if omitted).")},
            {"x", num_prop("Center X 0..1 (default 0.5).")},
            {"y", num_prop("Center Y 0..1 (default 0.5).")},
            {"width", num_prop("Width fraction 0.01..2.0 (default 0.30).")},
            {"height", num_prop("Height fraction 0.01..2.0 (default 0.24).")},
            {"corner_radius", num_prop("Corner radius 0..0.5 of min side (for rounded_rect).")},
            {"points", int_prop("Star points 3..16 (for star; default 5).")},
            {"inner_ratio", num_prop("Star inner/outer radius ratio 0.15..0.9 (default 0.45).")},
            {"fill", str_prop("Fill hex color, e.g. #2E8FFF.")},
            {"gradient", bool_prop("Enable linear gradient fill.")},
            {"fill_end", str_prop("Gradient end hex color, e.g. #9442FA.")},
            {"gradient_angle", num_prop("Gradient angle in degrees (default 45).")},
            {"stroke", bool_prop("Enable anti-aliased outline stroke.")},
            {"stroke_color", str_prop("Stroke hex color.")},
            {"stroke_width", num_prop("Stroke thickness in px (1080p baseline, default 6).")},
            {"shadow", bool_prop("Enable soft drop shadow.")},
            {"shadow_color", str_prop("Shadow hex color.")},
            {"shadow_opacity", num_prop("Shadow opacity 0..1.")},
            {"shadow_blur", num_prop("Shadow blur radius in px.")},
            {"shadow_distance", num_prop("Shadow offset distance in px.")},
            {"fade_in", num_prop("Fade in seconds.")},
            {"fade_out", num_prop("Fade out seconds.")}
        },
        {"action"}));

    // 85: Universal In / Out / Loop Clip Animations across Video, Image, Solid, Text & Shape
    arr.push_back(make_tool("set_clip_motion", "Set universal In, Out and Loop animations on visual clips",
        "Lists all 16 symmetric In/Out + 12 periodic Loop presets, or applies/clears In, Out, and Loop clip animations on any video, image, solid, title, or shape clip (pass clip_ids=['*'] for all unlocked visual clips).",
        {
            {"action", enum_prop({"list_presets", "set", "clear"}, "Optional action (default 'set' when clip_id or clip_ids is provided).")},
            {"clip_id", str_prop("Target visual clip id.")},
            {"clip_ids", str_arr_prop("Batch target clip ids, or ['*'] for all unlocked visual clips.")},
            {"in", {{"type", "object"}, {"description", "Entrance slot: {kind, duration (0.05..10), intensity (0.05..3)} or string preset id ('none' to remove)."}}},
            {"out", {{"type", "object"}, {"description", "Exit slot: {kind, duration (0.05..10), intensity (0.05..3)} or string preset id ('none' to remove)."}}},
            {"loop", {{"type", "object"}, {"description", "Loop slot: {kind, speed (0.1..5), intensity (0.05..3)} or string preset id ('none' to remove)."}}},
            {"clear", bool_prop("When true, clears all In/Out/Loop animations on target clip(s).")}
        }));

    // 86: Independent Movable / Trimmable Transition Clips
    arr.push_back(make_tool("manage_transition_clip", "List, add or update independent transition clips",
        "Lists all transition clips and available presets, or adds/updates an independent movable & trimmable transition clip across an edit cut or clip edge without disturbing underlying media (move/trim with move_clip/trim_clip/delete_clips).",
        {
            {"action", enum_prop({"list", "add", "update"}, "Operation to perform.")},
            {"clip_id", str_prop("Existing transition clip id (required for update).")},
            {"kind", str_prop("Transition preset id (32 WGSL transitions: dissolve, dipToBlack, wipe, whipPanLeft, whipPanRight, anticipationZoom, impactShake, rackFocus, burnDissolve, pageCurl, glitchCut, flashWhite, zoomBlur, slideLeft, slideUp, irisCircle, wipeRight, wipeUp, wipeDown, diagonalWipe, slideRight, slideDown, zoomOut, spinBlur, crossZoom, lightLeakCut, lumaFade, pixelateCut, splitHorizontal, splitVertical, diamondIris, rgbGlitchCut).")},
            {"at_cut", num_prop("Center the transition clip around this cut time in seconds (sets start = max(0, at_cut - duration/2)).")},
            {"start", num_prop("Explicit timeline start in seconds (for add/update when at_cut is not specified).")},
            {"duration", num_prop("Transition duration in seconds (0.05..10.0; default 0.8).")},
            {"track", str_prop("Video track placement (e.g. V1 or V2; defaults to target_track or V1).")},
            {"target_track", str_prop("Optional target visual track that the transition blends (e.g. V1; empty for auto).")},
            {"intensity", num_prop("Blend intensity 0..2 (default 1.0).")}
        },
        {"action"}));

    // 87: Built-in CC0 AI Audio Assets & SFX Library (30 items + SHA-256 manifest)
    arr.push_back(make_tool("sound_library", "List, verify or insert built-in AI BGM & SFX audio assets",
        "Lists all 30 built-in CC0 offline AI BGM tracks & editing SFX (with duration, category & SHA-256), verifies asset integrity, or inserts any sound directly onto an unlocked audio track at start/playhead.",
        {
            {"action", enum_prop({"list", "insert", "verify"}, "Operation to perform.")},
            {"category", enum_prop({"all", "bgm", "transition", "impact", "riser", "ui", "ambience"}, "Optional category filter for list (default 'all').")},
            {"query", str_prop("Optional search filter matching id, name or tag (for list).")},
            {"sound_id", str_prop("Audio asset id from manifest (required for insert, e.g. bgm_lofi_chill, whoosh_fast).")},
            {"start", num_prop("Timeline start in seconds for insert (default playhead).")},
            {"track", str_prop("Optional audio track like A1 or A2 (auto-picks free track or creates one if omitted).")},
            {"gain_db", num_prop("Optional gain in dB (default -14 for BGM, -3 for SFX).")},
            {"duration", num_prop("Optional maximum clip duration in seconds.")}
        },
        {"action"}));

    // 88: Merge contiguous clips (and paired contiguous linked audio slices)
    arr.push_back(make_tool("merge_clips", "Merge contiguous clips",
        "Merges 2 or more contiguous same-track clips (same kind, asset, speed, direction, contiguous timeline & source timestamps) and paired contiguous linked audio slices into one clip, preserving fades and time-remapped keyframes.",
        {
            {"clip_ids", str_arr_prop("2 or more contiguous clip IDs on the same unlocked track to merge.")}
        },
        {"clip_ids"}));

    // 89: Multi-timeline management within a single project (Scheme A)
    arr.push_back(make_tool("manage_timelines", "Manage multiple timelines in a project",
        "Lists, creates, duplicates, switches, renames or deletes independent timelines (sequences) within the current project.",
        {
            {"action", enum_prop({"list", "create", "duplicate", "switch", "rename", "delete"}, "Operation to perform.")},
            {"timeline_id", str_prop("Target timeline ID (or exact name) for switch/rename/delete/duplicate.")},
            {"name", str_prop("Timeline name (for create/duplicate/rename).")},
            {"width", int_prop("Optional sequence width (16..8192) for create/duplicate.")},
            {"height", int_prop("Optional sequence height (16..8192) for create/duplicate.")},
            {"fps", num_prop("Optional sequence fps (23.976..120) for create/duplicate.")},
            {"switch_to", bool_prop("Switch active timeline immediately after create/duplicate (default true).")}
        },
        {"action"}));

    return arr;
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
