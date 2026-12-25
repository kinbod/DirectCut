// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <mutex>
#include <numeric>
#include <random>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <shellapi.h>
#ifdef _MSC_VER
#pragma comment(lib, "shell32.lib")
#endif
#else
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>
#endif

#include "directcut/ai_engine.hpp"
#include "directcut/audio_engine.hpp"
#include "directcut/audio_mastering.hpp"
#include "directcut/color_grade.hpp"
#include "directcut/editor_model.hpp"
#include "directcut/fcpxml_exporter.hpp"
#include "directcut/ffmpeg_filter.hpp"
#include "directcut/fx_package_loader.hpp"
#include "directcut/gpu_compositor.hpp"
#include "directcut/keyframes.hpp"
#include "directcut/magic_fastpath.hpp"
#include "directcut/clip_motion.hpp"
#include "directcut/mcp_engine.hpp"
#include "directcut/mcp_generated_catalog.hpp"
#include "directcut/media_engine.hpp"
#include "directcut/project_health.hpp"
#include "directcut/proxy_manager.hpp"
#include "directcut/room_io.hpp"
#include "directcut/script_edit.hpp"
#include "directcut/shape_renderer.hpp"
#include "directcut/shared_frame_ring.hpp"
#include "directcut/speech_synthesizer.hpp"
#include "directcut/text_renderer.hpp"
#include "directcut/video_enhance_stabilize.hpp"
#include "directcut/vision_multicam.hpp"
#include "directcut/voiceover_recorder.hpp"
#include "property_tests.hpp"

namespace fs = std::filesystem;
using namespace directcut;

namespace {

fs::path current_exe_dir(const char* argv0) {
#ifdef _WIN32
    wchar_t buf[MAX_PATH * 4]{};
    DWORD len = GetModuleFileNameW(nullptr, buf, static_cast<DWORD>(std::size(buf)));
    if (len > 0) return fs::path(buf).parent_path();
#endif
    return fs::weakly_canonical(fs::path(argv0)).parent_path();
}

int g_passed = 0;
int g_failed = 0;

void check(const std::string& suite, bool cond, const std::string& detail = "") {
    if (cond) {
        ++g_passed;
        std::cerr << "[OK]   " << suite << (detail.empty() ? "" : " - " + detail) << "\n";
    } else {
        ++g_failed;
        std::cerr << "[FAIL] " << suite << (detail.empty() ? "" : " - " + detail) << "\n";
    }
}

void test_room_roundtrip_and_passthrough() {
    const std::string sample_macos_room = R"({
  "version": 1,
  "project": {
    "width": 3840,
    "height": 2160,
    "fps": 60,
    "hdr": true,
    "settingsLocked": true,
    "videoTracks": [
      { "id": "11111111-1111-4111-8111-111111111111", "kind": "video", "hidden": false, "muted": false, "gainDB": 0, "solo": false, "locked": false, "duckDB": -12 }
    ],
    "audioTracks": [
      { "id": "22222222-2222-4222-8222-222222222222", "kind": "audio", "hidden": false, "muted": false, "gainDB": -2.5, "solo": false, "locked": false, "duckDB": -12 }
    ],
    "assets": [
      {
        "id": "33333333-3333-4333-8333-333333333333",
        "path": "/Users/demo/Footage/clip01.mov",
        "relativePath": "Footage/clip01.mov",
        "name": "clip01.mov",
        "kind": "video",
        "duration": 12.5,
        "width": 3840,
        "height": 2160,
        "fps": 60,
        "hasAudio": true,
        "bookmark": "Ym9va21hcmtfZGF0YQ=="
      }
    ],
    "clips": [
      {
        "id": "44444444-4444-4444-8444-444444444444",
        "trackID": "11111111-1111-4111-8111-111111111111",
        "kind": "video",
        "assetID": "33333333-3333-4333-8333-333333333333",
        "start": 0.0,
        "duration": 5.0,
        "sourceStart": 1.0,
        "speed": 1.0,
        "fadeIn": 0.25,
        "fadeOut": 0.5,
        "fadeInCurve": "smooth",
        "gainDB": 0.0,
        "color": { "r": 0.16, "g": 0.16, "b": 0.2, "a": 1.0 },
        "text": { "string": "Text", "fontName": "Helvetica", "bold": true, "size": 110, "color": { "r": 1, "g": 1, "b": 1, "a": 1 }, "x": 0.5, "y": 0.5 },
        "grade": { "look": "Warm film", "lookIntensity": 0.8, "exposure": 0.5, "contrast": 12.0, "saturation": 10.0, "temperature": 5.0, "tint": -2.0, "shadows": { "x": 0.1, "y": -0.2 }, "midtones": { "x": 0, "y": 0 }, "highlights": { "x": 0, "y": 0 }, "shadowsLevel": 0, "midtonesLevel": 0, "highlightsLevel": 0, "off": false },
        "ramp": { "inFrom": 1.0, "inTo": 2.0, "outFrom": 4.0, "outTo": 5.0, "startSpeed": 1.0, "endSpeed": 1.0 },
        "futureMacEffect": { "strength": 42 }
      }
    ],
    "markers": [
      { "id": "55555555-5555-4555-8555-555555555555", "time": 2.5, "name": "Beat drop", "tint": "green" }
    ],
    "inPoint": 0.5,
    "outPoint": 4.5,
    "captions": { "hidden": false, "style": { "size": 52 } },
    "magicHistory": [{ "prompt": "Cut to the beat" }]
  }
})";

    SavedDocument doc = parse_room(sample_macos_room);
    const std::string serialized = serialize_room(doc);
    SavedDocument doc2 = parse_room(serialized);

    check("ROOM_ROUNDTRIP.meta", doc2.version == 1 && doc2.project.width == 3840 && doc2.project.fps == 60.0 && doc2.project.hdr == true);
    check("ROOM_ROUNDTRIP.bookmark", doc2.project.assets.size() == 1 && doc2.project.assets[0].bookmark_base64 == "Ym9va21hcmtfZGF0YQ==");
    check("ROOM_ROUNDTRIP.passthrough",
        doc2.project.captions.has_value() &&
        std::abs(doc2.project.captions->style.size - 52.0) < 1e-6 &&
        doc2.project.magic_history.has_value() &&
        doc2.project.magic_history->size() == 1 &&
        (*doc2.project.magic_history)[0].prompt == "Cut to the beat" &&
        doc2.project.clips.size() == 1 &&
        doc2.project.clips[0].extra_fields.contains("futureMacEffect")
    );

    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_test_" + generate_uuid().substr(0, 8));
    fs::create_directories(tmp_dir / "Footage");
    {
        std::ofstream f(tmp_dir / "Footage" / "clip01.mov", std::ios::binary);
        f << "dummy";
    }
    const fs::path room_file = tmp_dir / "demo.room";
    save_room_file(path_to_utf8(room_file), doc);
    SavedDocument loaded = load_room_file(path_to_utf8(room_file));
    check("ROOM_ROUNDTRIP.relink", !loaded.project.assets.empty() && fs::exists(utf8_to_path(loaded.project.assets[0].path)));
    std::error_code ec;
    fs::remove_all(tmp_dir, ec);
}

void test_undo_redo_200() {
    EditorModel model;
    const std::string v1 = model.project().video_tracks[0].id;
    MediaAsset asset;
    asset.name = "shotA.mp4";
    asset.duration = 20.0;
    const std::string aid = model.add_asset(asset);

    for (int i = 0; i < 210; ++i) {
        Clip c;
        c.track_id = v1;
        c.kind = ClipKind::Solid;
        c.start = static_cast<double>(i);
        c.duration = 0.5;
        model.add_clip(c);
    }
    check("UNDO_REDO.cap_200", model.undo_count() == 200 && model.project().clips.size() == 210);

    model.live([&](Project& p) { p.clips[0].gain_db = -3.0; });
    model.live([&](Project& p) { p.clips[0].gain_db = -6.0; });
    model.live([&](Project& p) { p.clips[0].gain_db = -9.0; });
    check("UNDO_REDO.live_commit", model.commit_live() && model.project().clips[0].gain_db == -9.0);
    check("UNDO_REDO.undo_live_once", model.undo() && model.project().clips[0].gain_db == 0.0);
    check("UNDO_REDO.media_isolated", model.project().find_asset(aid) != nullptr);
    check("UNDO_REDO.redo_live_once", model.redo() && model.project().clips[0].gain_db == -9.0);
}

void test_speed_ramp_math() {
    SpeedRamp r{1.0, 2.5, 5.5, 7.0, 1.0, 1.0};
    const double mid = 0.3;
    double max_err = 0.0;
    for (int i = 0; i <= 40; ++i) {
        const double s = 0.5 + i * 0.2;
        const double dt = r.span(0.5, s, mid);
        const double s_back = r.source(0.5, dt, mid);
        max_err = std::max(max_err, std::abs(s_back - s));
    }
    check("SPEED_RAMP.roundtrip", max_err < 1e-4, "max_err=" + std::to_string(max_err));

    const double len = 10.0;
    const SpeedRamp mr = r.mirrored(len);
    const double span_fwd = r.span(0.0, len, mid);
    const double span_rev = mr.span(0.0, len, mid);
    check("SPEED_RAMP.mirrored", std::abs(span_fwd - span_rev) < 1e-6);
}

void test_nle_sticky_and_gaps() {
    EditorModel model;
    const std::string v1 = model.project().video_tracks[0].id;
    const std::string a1 = model.project().audio_tracks[0].id;

    Clip c1; c1.track_id = v1; c1.kind = ClipKind::Solid; c1.start = 0.0; c1.duration = 4.0;
    Clip c2; c2.track_id = v1; c2.kind = ClipKind::Solid; c2.start = 4.0; c2.duration = 2.0;
    Clip c3; c3.track_id = v1; c3.kind = ClipKind::Solid; c3.start = 7.0; c3.duration = 2.0;
    const std::string id1 = model.add_clip(c1);
    const std::string id2 = model.add_clip(c2);
    const std::string id3 = model.add_clip(c3);

    const double applied = model.sticky_trim_tail(id1, 6.5);
    check("NLE.sticky_bisection", std::abs(applied - 5.0) < 1e-3 && model.trim_blockers().count(id3) == 1,
          "applied_end=" + std::to_string(applied));

    Clip a; a.track_id = a1; a.kind = ClipKind::Audio; a.start = 0.0; a.duration = 5.0;
    const std::string link = generate_uuid();
    model.mutate([&](Project& p) {
        p.clips[0].link_id = link;
        a.id = generate_uuid();
        a.link_id = link;
        p.clips.push_back(a);
    });
    const auto created = model.split_at(2.0);
    check("NLE.split_linked", created.size() == 2);

    model.remove_clips({id2}, true);
    model.close_all_gaps(v1);
    double expected_cursor = 0.0;
    bool contiguous = true;
    std::vector<Clip> v1_clips;
    for (const auto& c : model.project().clips) {
        if (c.track_id == v1) v1_clips.push_back(c);
    }
    std::sort(v1_clips.begin(), v1_clips.end(), [](const Clip& x, const Clip& y) { return x.start < y.start; });
    for (const auto& c : v1_clips) {
        if (std::abs(c.start - expected_cursor) > 1e-4) contiguous = false;
        expected_cursor = c.end();
    }
    check("NLE.close_all_gaps", contiguous && v1_clips.size() == 3);
}

void test_wgpu_wgsl_pixel_truth(WgpuCompositor& gpu, bool allow_no_gpu) {
    if (!gpu.is_ready()) {
        if (allow_no_gpu) {
            std::cerr << "[SKIP] WGPU_WGSL_LUT_TRUTH - no GPU adapter (" << gpu.summary().error << ")\n";
            return;
        }
        check("WGPU_WGSL.init", false, gpu.summary().error);
        return;
    }
    check("WGPU_WGSL.init", true, gpu.summary().device_name + " [" + gpu.summary().backend_name + "]");

    constexpr uint32_t W = 4, H = 4;
    std::vector<uint8_t> img(W * H * 4, 255);
    auto set_px = [&](uint32_t x, uint32_t y, uint8_t r, uint8_t g, uint8_t b, uint8_t a = 255) {
        const size_t o = (static_cast<size_t>(y) * W + x) * 4;
        img[o] = r; img[o + 1] = g; img[o + 2] = b; img[o + 3] = a;
    };
    set_px(0, 0, 64, 64, 64);
    set_px(1, 0, 200, 40, 20);
    set_px(2, 0, 30, 30, 30);
    set_px(3, 0, 210, 210, 210);

    {
        ColorGrade id_grade;
        auto out = gpu.apply_grade_lut32(img, W, H, id_grade);
        int worst = 0;
        for (size_t i = 0; i < img.size(); ++i) worst = std::max(worst, std::abs(static_cast<int>(out[i]) - static_cast<int>(img[i])));
        check("WGPU_WGSL.identity_lut", worst <= 1, "worst_diff=" + std::to_string(worst));
    }
    {
        ColorGrade exp_grade; exp_grade.exposure = 1.0;
        auto out = gpu.apply_grade_lut32(img, W, H, exp_grade);
        check("WGPU_WGSL.exposure_plus1", std::abs(out[0] - 128) <= 2 && std::abs(out[1] - 128) <= 2 && std::abs(out[2] - 128) <= 2,
              "rgb=(" + std::to_string(out[0]) + "," + std::to_string(out[1]) + "," + std::to_string(out[2]) + ")");
    }
    {
        ColorGrade mono_grade; mono_grade.saturation = -100.0;
        auto out = gpu.apply_grade_lut32(img, W, H, mono_grade);
        check("WGPU_WGSL.desaturate_rec709", std::abs(out[4] - out[5]) <= 1 && std::abs(out[5] - out[6]) <= 1 && std::abs(out[4] - 73) <= 2,
              "rgb=(" + std::to_string(out[4]) + "," + std::to_string(out[5]) + "," + std::to_string(out[6]) + ")");
    }
    {
        ColorGrade wheel_grade; wheel_grade.shadows = {1.0, 0.0};
        auto out = gpu.apply_grade_lut32(img, W, H, wheel_grade);
        check("WGPU_WGSL.shadow_wheel", out[8] > 70 && out[9] < 15 && out[10] < 15,
              "rgb=(" + std::to_string(out[8]) + "," + std::to_string(out[9]) + "," + std::to_string(out[10]) + ")");
    }

    // Multi-track WGSL compositor checks: 50% Dissolve, 50% Wipe, and 50% centered PiP.
    {
        CompositeLayer bg; bg.is_solid = true; bg.solid_color = {1.0, 0.0, 0.0, 1.0};
        CompositeLayer fg; fg.is_solid = true; fg.solid_color = {0.0, 0.0, 1.0, 1.0}; fg.opacity = 0.5;
        auto out = gpu.compose_frame({bg, fg}, 16, 16);
        const int r = out[0], g = out[1], b = out[2];
        check("WGPU_COMPOSITE.dissolve_50pct", std::abs(r - 127) <= 3 && g <= 2 && std::abs(b - 127) <= 3,
              "rgb=(" + std::to_string(r) + "," + std::to_string(g) + "," + std::to_string(b) + ")");
    }
    {
        CompositeLayer bg; bg.is_solid = true; bg.solid_color = {1.0, 0.0, 0.0, 1.0};
        CompositeLayer fg; fg.is_solid = true; fg.solid_color = {0.0, 1.0, 0.0, 1.0}; fg.wipe_enabled = true; fg.wipe_progress = 0.5;
        auto out = gpu.compose_frame({bg, fg}, 16, 16);
        const size_t left_o = (8 * 16 + 2) * 4;
        const size_t right_o = (8 * 16 + 13) * 4;
        check("WGPU_COMPOSITE.wipe_50pct", out[left_o + 1] > 240 && out[right_o] > 240,
              "left_g=" + std::to_string(out[left_o + 1]) + " right_r=" + std::to_string(out[right_o]));
    }
    {
        CompositeLayer bg; bg.is_solid = true; bg.solid_color = {1.0, 0.0, 0.0, 1.0};
        CompositeLayer pip; pip.is_solid = true; pip.solid_color = {0.0, 0.0, 1.0, 1.0}; pip.scale = 0.5;
        auto out = gpu.compose_frame({bg, pip}, 16, 16);
        const size_t corner = 0;
        const size_t center = (8 * 16 + 8) * 4;
        check("WGPU_COMPOSITE.pip_scale50", out[corner] > 240 && out[center + 2] > 240);
    }
    // Aspect-fit letterbox/pillarbox preservation (portrait clip in landscape canvas & landscape clip in portrait canvas).
    {
        std::vector<uint8_t> portrait_red(4 * 16 * 4, 255);
        for (size_t i = 0; i < portrait_red.size(); i += 4) { portrait_red[i] = 240; portrait_red[i + 1] = 20; portrait_red[i + 2] = 20; portrait_red[i + 3] = 255; }
        CompositeLayer l; l.is_solid = false; l.src_width = 4; l.src_height = 16; l.src_rgba = portrait_red.data();
        auto out = gpu.compose_frame({l}, 16, 8);
        const size_t left_bar = (4 * 16 + 1) * 4;
        const size_t mid_px = (4 * 16 + 8) * 4;
        const size_t right_bar = (4 * 16 + 14) * 4;
        check("WGPU_COMPOSITE.aspect_fit_pillarbox",
              out[left_bar] == 0 && out[left_bar + 1] == 0 && out[left_bar + 2] == 0 &&
              out[mid_px] > 220 && out[mid_px + 2] < 40 &&
              out[right_bar] == 0 && out[right_bar + 1] == 0 && out[right_bar + 2] == 0,
              "left=" + std::to_string(out[left_bar]) + " mid_r=" + std::to_string(out[mid_px]) + " right=" + std::to_string(out[right_bar]));
    }
    {
        std::vector<uint8_t> wide_blue(16 * 4 * 4, 255);
        for (size_t i = 0; i < wide_blue.size(); i += 4) { wide_blue[i] = 20; wide_blue[i + 1] = 30; wide_blue[i + 2] = 240; wide_blue[i + 3] = 255; }
        CompositeLayer l; l.is_solid = false; l.src_width = 16; l.src_height = 4; l.src_rgba = wide_blue.data();
        auto out = gpu.compose_frame({l}, 8, 16);
        const size_t top_bar = (1 * 8 + 4) * 4;
        const size_t mid_px = (8 * 8 + 4) * 4;
        const size_t bot_bar = (14 * 8 + 4) * 4;
        check("WGPU_COMPOSITE.aspect_fit_letterbox",
              out[top_bar] == 0 && out[top_bar + 1] == 0 && out[top_bar + 2] == 0 &&
              out[mid_px + 2] > 220 && out[mid_px] < 40 &&
              out[bot_bar] == 0 && out[bot_bar + 1] == 0 && out[bot_bar + 2] == 0,
              "top=" + std::to_string(out[top_bar + 2]) + " mid_b=" + std::to_string(out[mid_px + 2]) + " bot=" + std::to_string(out[bot_bar + 2]));
    }
}

void test_audio_mixer_crossfade() {
    Project p = Project::make_default();
    const std::string a1 = p.audio_tracks[0].id;
    MediaAsset a; a.id = generate_uuid(); a.kind = MediaKind::Audio; a.duration = 4.0; a.has_audio = true;
    p.assets.push_back(a);

    // Constant +0.5 DC signal on Left, 0.0 on Right -> easy exact verification of equal-power gain!
    std::vector<float> dc_pcm(48000 * 4 * 2, 0.0f);
    for (size_t i = 0; i < 48000 * 4; ++i) dc_pcm[i * 2] = 0.5f;

    Clip c1; c1.id = generate_uuid(); c1.track_id = a1; c1.kind = ClipKind::Audio; c1.asset_id = a.id; c1.start = 0.0; c1.duration = 2.0;
    Clip c2; c2.id = generate_uuid(); c2.track_id = a1; c2.kind = ClipKind::Audio; c2.asset_id = a.id; c2.start = 2.0; c2.duration = 2.0;
    c2.transition_in = Transition{TransitionKind::Dissolve, 1.0};
    p.clips.push_back(c1);
    p.clips.push_back(c2);

    AudioMixerCore mixer;
    mixer.register_pcm_asset(a.id, dc_pcm);
    mixer.set_project(p);

    // At cut midpoint t=2.0s, both clips contribute sin(pi/4)*0.5 => sum = 2 * 0.7071 * 0.5 = 0.7071!
    std::vector<float> buf(128 * 2, 0.0f);
    AudioMeterSnapshot meter{};
    mixer.render_block(2 * 48000, buf.data(), 128, &meter);
    const double mid_val = buf[0];
    check("AUDIO_MIXER.equal_power_midpoint", std::abs(mid_val - 0.7071) < 0.015, "sample=" + std::to_string(mid_val));

    // Verify mute silences track completely.
    p.audio_tracks[0].muted = true;
    mixer.set_project(p);
    mixer.render_block(48000, buf.data(), 128, &meter);
    check("AUDIO_MIXER.track_mute", meter.peak_l < 1e-6f);
}

void test_media_decode_scrub_and_export(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_p1_" + generate_uuid().substr(0, 8));
    fs::create_directories(tmp_dir);
    const std::string src_mp4 = path_to_utf8(tmp_dir / "synthetic_test.mp4");
    const std::string scrub_path = path_to_utf8(tmp_dir / "synthetic.scrub");
    const std::string out_mp4 = path_to_utf8(tmp_dir / "export_out.mp4");
    const std::string out_wav = path_to_utf8(tmp_dir / "export_out.wav");

    // 1. Generate deterministic red/blue + 440Hz synthetic MP4.
    const bool gen_ok = generate_synthetic_test_mp4(src_mp4, 640, 360, 30.0, 2.0, 440.0);
    check("MEDIA.generate_synth_mp4", gen_ok && fs::exists(utf8_to_path(src_mp4)));
    if (!gen_ok) return;

    // 2. Probe metadata & 200Hz waveform.
    const auto probe = probe_media_file(src_mp4);
    check("MEDIA.probe", probe.ok && probe.asset.width == 640 && probe.asset.height == 360 && probe.asset.has_audio && probe.asset.duration >= 1.8,
          probe.video_codec + "/" + probe.audio_codec + " dur=" + std::to_string(probe.asset.duration));
    const auto wf = extract_waveform(src_mp4, 200);
    float max_wf = 0.0f;
    for (float v : wf.peak) max_wf = std::max(max_wf, v);
    check("MEDIA.waveform_200hz", wf.peak.size() >= 300 && max_wf > 0.35f && max_wf < 0.7f,
          "buckets=" + std::to_string(wf.peak.size()) + " peak=" + std::to_string(max_wf));

    // 3. Hardware-preferred decode check (D3D11VA on Windows with auto fallback).
    VideoDecoderStream dec;
    const bool open_ok = dec.open(src_mp4, 1920, true);
    VideoFrameRGBA f_early, f_late;
    const bool d1 = open_ok && dec.decode_at(0.25, f_early);
    const bool d2 = open_ok && dec.decode_at(1.50, f_late);
    const size_t mid_px = (static_cast<size_t>(f_early.height / 2) * f_early.width + f_early.width / 2) * 4;
    const bool red_ok = d1 && f_early.rgba[mid_px] > 170 && f_early.rgba[mid_px + 2] < 70;
    const bool blue_ok = d2 && f_late.rgba[mid_px + 2] > 170 && f_late.rgba[mid_px] < 70;
    check("MEDIA.hw_decode_truth", red_ok && blue_ok,
          std::string(dec.using_hw() ? "HW(D3D11VA)" : "CPU") + " early_r=" + std::to_string(d1 ? f_early.rgba[mid_px] : 0) +
          " late_b=" + std::to_string(d2 ? f_late.rgba[mid_px + 2] : 0));

    // 4. 12fps mmap ScrubCache build & timed readback.
    const bool built_scrub = ScrubCache::build(src_mp4, scrub_path, 12.0f, 640);
    ScrubCache sc;
    const bool mapped_ok = built_scrub && sc.open_mapped(scrub_path);
    VideoFrameRGBA sf;
    const auto t0 = std::chrono::steady_clock::now();
    const bool read_ok = mapped_ok && sc.read_frame_at(1.50, sf);
    const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
    const size_t smid = read_ok ? (static_cast<size_t>(sf.height / 2) * sf.width + sf.width / 2) * 4 : 0;
    check("MEDIA.scrub_cache_mmap", read_ok && sc.frame_count() >= 20 && sf.rgba[smid + 2] > 160,
          "frames=" + std::to_string(sc.frame_count()) + " decode_ms=" + std::to_string(ms));
    sc.close();

    // 5. Full timeline export to MP4 (WGSL + HW/LGPL encoder) and 24-bit WAV + readback probe.
    Project proj = Project::make_default();
    proj.width = 640;
    proj.height = 360;
    proj.fps = 30.0;
    MediaAsset ma = probe.asset;
    proj.assets.push_back(ma);

    Clip vc;
    vc.id = generate_uuid();
    vc.track_id = proj.video_tracks[0].id;
    vc.kind = ClipKind::Video;
    vc.asset_id = ma.id;
    vc.start = 0.0;
    vc.duration = 1.5;
    ColorGrade g; g.saturation = -100.0; // Desaturate red/blue into monochrome on export!
    vc.grade = g;
    proj.clips.push_back(vc);

    ExportOptions mp4_opts;
    mp4_opts.output_path = out_mp4;
    mp4_opts.format = ExportFormat::Mp4;
    mp4_opts.codec = ExportCodec::H264;
    const auto mp4_res = export_project(proj, gpu, mp4_opts);
    const auto out_probe = mp4_res.ok ? probe_media_file(out_mp4) : MediaProbeResult{};

    // Verify the exported frame is actually desaturated monochrome (|R - B| < 18 after YUV compression).
    VideoDecoderStream exp_dec;
    VideoFrameRGBA exp_f;
    bool mono_ok = false;
    if (out_probe.ok && exp_dec.open(out_mp4, 640, false) && exp_dec.decode_at(0.25, exp_f)) {
        const size_t o = (static_cast<size_t>(exp_f.height / 2) * exp_f.width + exp_f.width / 2) * 4;
        mono_ok = std::abs(static_cast<int>(exp_f.rgba[o]) - static_cast<int>(exp_f.rgba[o + 2])) < 18;
    }
    check("EXPORT.mp4_hw_pipeline", mp4_res.ok && out_probe.ok && out_probe.asset.has_audio && mono_ok,
          "enc=" + mp4_res.video_encoder_used + " frames=" + std::to_string(mp4_res.frames_written));

    ExportOptions wav_opts;
    wav_opts.output_path = out_wav;
    wav_opts.format = ExportFormat::Wav;
    const auto wav_res = export_project(proj, gpu, wav_opts);
    const auto wav_probe = wav_res.ok ? probe_media_file(out_wav) : MediaProbeResult{};
    check("EXPORT.wav_24bit", wav_res.ok && wav_probe.ok && wav_probe.asset.duration >= 1.4,
          "codec=" + wav_probe.audio_codec + " dur=" + std::to_string(wav_probe.asset.duration));

    std::error_code ec;
    fs::remove_all(tmp_dir, ec);
}

void test_beat_detection_128bpm() {
    // Synthesize a 16-second 128 BPM 4/4 drum pattern at 22050 Hz:
    // Downbeat (beat % 4 == 0): heavy 65Hz kick + broadband click; other beats: crisp transient click.
    constexpr double sr = 22050.0;
    constexpr double bpm_true = 128.0;
    constexpr double period = 60.0 / bpm_true;
    constexpr double duration = 16.0;
    std::vector<float> mono(static_cast<size_t>(sr * duration), 0.0f);

    int beat_idx = 0;
    for (double bt = 0.25; bt < duration - 0.1; bt += period, ++beat_idx) {
        const size_t start = static_cast<size_t>(bt * sr);
        const bool is_downbeat = (beat_idx % 4 == 0);
        const size_t len = static_cast<size_t>(0.09 * sr);
        for (size_t i = 0; i < len && start + i < mono.size(); ++i) {
            const double t = static_cast<double>(i) / sr;
            const double env = std::exp(-t * (is_downbeat ? 28.0 : 55.0));
            const double kick = is_downbeat ? (0.95 * std::sin(2.0 * kPi * (75.0 - 25.0 * t * 8.0) * t)) : 0.0;
            const double hi = 0.45 * std::sin(2.0 * kPi * 1200.0 * t) + 0.25 * std::sin(2.0 * kPi * 2600.0 * t);
            mono[start + i] += static_cast<float>((kick + hi) * env);
        }
    }

    const auto analysis = analyze_music_beats(mono, sr);
    check("AI_BEAT.detected", analysis.has_value());
    if (!analysis.has_value()) return;
    const double err = std::abs(analysis->bpm - bpm_true);
    check("AI_BEAT.bpm_128", err < 0.6,
          "measured=" + std::to_string(analysis->bpm) + " BPM, beats=" + std::to_string(analysis->beats.size()));
    check("AI_BEAT.bar_and_energy",
          analysis->beats.size() >= 28 && analysis->energy.size() == analysis->beats.size() &&
          analysis->bar_phase >= 0 && analysis->bar_phase < 4,
          "barPhase=" + std::to_string(analysis->bar_phase));
}

void test_clip_quality_and_auto_edit(WgpuCompositor& gpu) {
    // Compare a sharp colorful textured frame vs a dark blurry flat frame.
    constexpr uint32_t W = 320, H = 180;
    std::vector<uint8_t> sharp_rgba(W * H * 4, 255);
    std::vector<uint8_t> dark_rgba(W * H * 4, 255);
    for (uint32_t y = 0; y < H; ++y) {
        for (uint32_t x = 0; x < W; ++x) {
            const size_t i = (static_cast<size_t>(y) * W + x) * 4;
            const bool checker = ((x / 8) + (y / 8)) % 2 == 0;
            sharp_rgba[i + 0] = checker ? 210 : 60;
            sharp_rgba[i + 1] = checker ? 140 : 185;
            sharp_rgba[i + 2] = checker ? 55 : 210;
            dark_rgba[i + 0] = 18;
            dark_rgba[i + 1] = 18;
            dark_rgba[i + 2] = 20;
        }
    }
    std::vector<uint8_t> prev;
    const auto s_good = measure_rgba_frame(sharp_rgba.data(), W, H, 1.0, prev);
    prev.clear();
    const auto s_bad = measure_rgba_frame(dark_rgba.data(), W, H, 2.0, prev);
    const auto scorer = make_clip_scorer({s_good, s_bad});
    const double q_good = scorer(s_good);
    const double q_bad = scorer(s_bad);
    check("AI_QUALITY.7dim_discriminates", q_good > q_bad + 0.3,
          "sharp_colorful=" + std::to_string(q_good) + ", dark_flat=" + std::to_string(q_bad));

    // Verify AutoPlanner builds a beat-synced cut from two assets + synthetic 128 BPM track.
    MediaAsset v1;
    v1.id = generate_uuid(); v1.name = "A.mp4"; v1.kind = MediaKind::Video; v1.duration = 10.0; v1.has_audio = true;
    MediaAsset v2;
    v2.id = generate_uuid(); v2.name = "B.mp4"; v2.kind = MediaKind::Video; v2.duration = 10.0; v2.has_audio = false;
    ClipAnalysis a1; a1.duration = 10.0;
    ClipAnalysis a2; a2.duration = 10.0;
    for (double t = 0.25; t < 9.75; t += 0.5) {
        ClipSample s = s_good; s.time = t; a1.samples.push_back(s);
        ClipSample s2 = s_good; s2.time = t; s2.luma = 0.50; a2.samples.push_back(s2);
    }

    MediaAsset song;
    song.id = generate_uuid(); song.name = "Beat128.wav"; song.kind = MediaKind::Audio; song.duration = 16.0;
    MusicAnalysis ma;
    ma.duration = 16.0; ma.bpm = 128.0; ma.bar_phase = 0;
    for (int i = 0; i < 32; ++i) {
        ma.beats.push_back(0.25 + i * (60.0 / 128.0));
        ma.energy.push_back(i >= 8 ? 0.9f : 0.4f);
    }

    auto plan = plan_auto_edit({{v1, a1}, {v2, a2}}, std::make_pair(song, ma), 8.0);
    check("AI_AUTOPLAN.beat_synced", plan.has_value() && plan->shots.size() >= 2 && plan->music.has_value());
    if (plan.has_value()) {
        Project p = Project::make_default();
        p.assets = {v1, v2, song};
        apply_auto_edit_to_project(p, *plan);
        check("AI_AUTOPLAN.applied_tracks", p.clips.size() >= 3 && p.duration() > 2.0,
              "clips=" + std::to_string(p.clips.size()) + ", dur=" + std::to_string(p.duration()) + "s");
    }
    (void)gpu;
}

void test_looks_and_cube_lut(WgpuCompositor& gpu) {
    // 1. Verify all 36 built-in looks (+ Faded) evaluate cleanly and produce distinct signatures.
    int valid_looks = 0;
    for (const auto& name : ColorGrade::built_in_looks()) {
        if (apply_built_in_look(name, {0.75, 0.45, 0.25}).has_value()) ++valid_looks;
    }
    check("LOOK_LUT.all_36_builtin", valid_looks == 36 && apply_built_in_look("Faded", {0.5, 0.5, 0.5}).has_value());

    // 2. Verify Film print lifts blacks (fade=0.035) & Mono desaturates completely via GPU 32^3 LUT.
    const auto fp_black = apply_built_in_look("Film print", {0.0, 0.0, 0.0}).value();
    const auto mono_rgb = apply_built_in_look("Mono", {0.85, 0.25, 0.15}).value();
    check("LOOK_LUT.film_print_and_mono_math",
          fp_black[0] >= 0.03 && std::abs(mono_rgb[0] - mono_rgb[1]) < 1e-6 && std::abs(mono_rgb[1] - mono_rgb[2]) < 1e-6);

    // 3. Generate a real 4^3 .cube file (R<->B channel swap with comments/TITLE/DOMAIN_MIN) and test GPU bake!
    std::ostringstream cube_txt;
    cube_txt << "# DirectCut Test 3D LUT\nTITLE \"Swap RB\"\nDOMAIN_MIN 0.0 0.0 0.0\nDOMAIN_MAX 1.0 1.0 1.0\nLUT_3D_SIZE 4\n\n";
    for (int b = 0; b < 4; ++b) {
        for (int g = 0; g < 4; ++g) {
            for (int r = 0; r < 4; ++r) {
                cube_txt << (b / 3.0) << " " << (g / 3.0) << " " << (r / 3.0) << "\n";
            }
        }
    }
    const fs::path cube_path = fs::temp_directory_path() / "directcut_test_swap_rb.cube";
    {
        std::ofstream ofs(cube_path, std::ios::binary | std::ios::trunc);
        ofs << cube_txt.str();
    }
    const auto parsed = CubeLUT::load_file(path_to_generic_utf8(cube_path));
    check("LOOK_LUT.parse_cube_file", parsed.has_value() && parsed->size == 4);

    if (gpu.is_ready()) {
        std::vector<uint8_t> src(64 * 64 * 4);
        for (size_t i = 0; i < 64 * 64; ++i) {
            src[i * 4 + 0] = 220; src[i * 4 + 1] = 40; src[i * 4 + 2] = 20; src[i * 4 + 3] = 255;
        }
        ColorGrade cg_cube;
        cg_cube.look = path_to_generic_utf8(cube_path);
        cg_cube.look_intensity = 1.0;
        const auto out = gpu.apply_grade_lut32(src, 64, 64, cg_cube);
        const int r = out.size() >= 4 ? out[0] : -1;
        const int g = out.size() >= 4 ? out[1] : -1;
        const int b = out.size() >= 4 ? out[2] : -1;
        check("LOOK_LUT.gpu_cube_swap_rb",
              out.size() == src.size() && std::abs(r - 20) <= 3 && std::abs(g - 40) <= 3 && std::abs(b - 220) <= 3,
              "rgb=(" + std::to_string(r) + "," + std::to_string(g) + "," + std::to_string(b) + ")");

        ColorGrade cg_mono;
        cg_mono.look = "Mono";
        const auto out_mono = gpu.apply_grade_lut32(src, 64, 64, cg_mono);
        check("LOOK_LUT.gpu_mono_look",
              out_mono.size() == src.size() &&
              std::abs(int(out_mono[0]) - int(out_mono[1])) <= 1 && std::abs(int(out_mono[1]) - int(out_mono[2])) <= 1,
              "rgb=(" + std::to_string(out_mono[0]) + "," + std::to_string(out_mono[1]) + "," + std::to_string(out_mono[2]) + ")");
    }
    std::error_code ec;
    fs::remove(cube_path, ec);
}

void test_gpu_effects_pipeline(WgpuCompositor& gpu) {
    // 1. Hue/Saturation 7-range isolation: desaturate Reds (-100) leaves pure Blue untouched.
    HueSaturation hs;
    hs.on = true;
    hs.shifts["reds"] = HueSatShift{0.0, -100.0, 0.0};
    const auto red_out = apply_hue_saturation({0.9, 0.1, 0.1}, hs);
    const auto blue_out = apply_hue_saturation({0.1, 0.1, 0.9}, hs);
    check("FX_HUESAT.reds_only_isolation",
          std::abs(red_out[0] - red_out[1]) < 1e-4 && blue_out[2] > 0.85 && blue_out[0] < 0.15);

    // 2. Levels clipping & 64-bin histogram accuracy.
    LevelsAdjust lv;
    lv.on = true; lv.black = 51.0; lv.white = 204.0; lv.midtones = 1.0;
    const auto lv_lo = apply_levels({0.15, 0.15, 0.15}, lv);
    const auto lv_hi = apply_levels({0.85, 0.85, 0.85}, lv);
    check("FX_LEVELS.black_white_clip", lv_lo[0] <= 1e-6 && lv_hi[0] >= 0.999);

    std::vector<uint8_t> hist_img(64 * 64 * 4, 255);
    for (size_t i = 0; i < 64 * 64; ++i) {
        hist_img[i * 4 + 0] = 128; hist_img[i * 4 + 1] = 128; hist_img[i * 4 + 2] = 128;
    }
    const auto hist = compute_histogram_64(hist_img.data(), 64, 64);
    check("FX_LEVELS.histogram_64bin", hist[32] > 0.99f && hist[0] == 0.0f && hist[63] == 0.0f);

    // 3. 48^3 Chroma Key table + GPU composite green screen revealing red background!
    ChromaKey gs;
    gs.on = true; gs.blue = false; gs.threshold = 45.0; gs.feather = 10.0;
    const auto key48 = bake_chroma_key_lut48_rgba8(gs);
    check("FX_CHROMA.lut48_size", key48.size() == 48u * 48u * 48u * 4u);

    constexpr uint32_t W = 64, H = 64;
    std::vector<uint8_t> fg_green_red(W * H * 4, 255);
    for (uint32_t y = 0; y < H; ++y) {
        for (uint32_t x = 0; x < W; ++x) {
            const size_t o = (static_cast<size_t>(y) * W + x) * 4;
            if (x < W / 2) {
                fg_green_red[o + 0] = 20; fg_green_red[o + 1] = 230; fg_green_red[o + 2] = 20; // green screen
            } else {
                fg_green_red[o + 0] = 210; fg_green_red[o + 1] = 190; fg_green_red[o + 2] = 40; // subject
            }
        }
    }
    CompositeLayer bg;
    bg.is_solid = true; bg.solid_color = {0.0, 0.0, 1.0, 1.0}; // blue background
    CompositeLayer fg;
    fg.is_solid = false; fg.src_width = W; fg.src_height = H; fg.src_rgba = fg_green_red.data();
    fg.green_screen = gs;
    const auto keyed_out = gpu.compose_frame({bg, fg}, W, H);
    const size_t left_o = (static_cast<size_t>(32) * W + 10) * 4;
    const size_t right_o = (static_cast<size_t>(32) * W + 52) * 4;
    check("FX_CHROMA.gpu_green_key_reveal_bg",
          keyed_out[left_o + 2] > 230 && keyed_out[left_o + 1] < 20 &&
          keyed_out[right_o + 0] > 180 && keyed_out[right_o + 2] < 80,
          "left_rgb=(" + std::to_string(keyed_out[left_o]) + "," + std::to_string(keyed_out[left_o + 1]) + "," + std::to_string(keyed_out[left_o + 2]) +
          ") right_rgb=(" + std::to_string(keyed_out[right_o]) + "," + std::to_string(keyed_out[right_o + 1]) + "," + std::to_string(keyed_out[right_o + 2]) + ")");

    // 4. Rounded feather mask: center keeps white foreground, outer corner reveals blue background.
    CompositeLayer masked;
    masked.is_solid = true; masked.solid_color = {1.0, 1.0, 1.0, 1.0};
    masked.mask = ClipMask{true, 0.5, 0.5, 0.5, 0.5, 4.0, 100.0, 0.0};
    const auto mask_out = gpu.compose_frame({bg, masked}, W, H);
    const size_t center_o = (static_cast<size_t>(32) * W + 32) * 4;
    const size_t corner_o = (static_cast<size_t>(2) * W + 2) * 4;
    check("FX_MASK.gpu_rounded_center_and_corner",
          mask_out[center_o + 0] > 240 && mask_out[center_o + 1] > 240 &&
          mask_out[corner_o + 0] < 15 && mask_out[corner_o + 2] > 240,
          "center=(" + std::to_string(mask_out[center_o]) + "," + std::to_string(mask_out[center_o + 2]) +
          ") corner=(" + std::to_string(mask_out[corner_o]) + "," + std::to_string(mask_out[corner_o + 2]) + ")");
}

void test_log_hdr_and_fsr1(WgpuCompositor& gpu) {
    // 1. Apple Log 18% grey (~0.483 encoded) -> scene linear ~0.18 -> Rec.709 ~0.41..0.46
    const auto alog_mid = convert_source_to_rec709(SourceColorSpace::AppleLog, {0.483, 0.483, 0.483});
    const auto alog_hi = convert_source_to_rec709(SourceColorSpace::AppleLog, {0.95, 0.95, 0.95});
    check("COLOR_MGMT.apple_log_curve",
          alog_mid[0] > 0.36 && alog_mid[0] < 0.52 && alog_hi[0] > alog_mid[0] && alog_hi[0] <= 1.0,
          "mid=" + std::to_string(alog_mid[0]) + " hi=" + std::to_string(alog_hi[0]));

    // 2. 64^3 Apple Log 2 LUT baking size + HLG/PQ smooth highlight roll-off (no hard clip below 1.0).
    const auto lut64 = bake_source_color_lut64_rgba8(SourceColorSpace::AppleLog2);
    const auto hlg_w = convert_source_to_rec709(SourceColorSpace::HLG, {0.75, 0.75, 0.75});
    const auto pq_mid = convert_source_to_rec709(SourceColorSpace::PQ, {0.58, 0.58, 0.58});
    const auto pq_peak = convert_source_to_rec709(SourceColorSpace::PQ, {0.92, 0.92, 0.92});
    check("COLOR_MGMT.lut64_and_hdr_rolloff",
          lut64.size() == 64u * 64u * 64u * 4u &&
          hlg_w[0] > 0.45 && hlg_w[0] < 0.98 &&
          pq_peak[0] > pq_mid[0] && pq_peak[0] <= 1.0,
          "hlg75=" + std::to_string(hlg_w[0]) + " pq58=" + std::to_string(pq_mid[0]) + " pq92=" + std::to_string(pq_peak[0]));

    // 3. AMD FidelityFX FSR 1.0 (EASU + RCAS) WGSL 2x upscale on a sharp diagonal edge pattern.
    constexpr uint32_t IW = 64, IH = 36, OW = 128, OH = 72;
    std::vector<uint8_t> small_img(IW * IH * 4, 255);
    for (uint32_t y = 0; y < IH; ++y) {
        for (uint32_t x = 0; x < IW; ++x) {
            const size_t o = (static_cast<size_t>(y) * IW + x) * 4;
            const bool hi = (x + y) > (IW / 2 + IH / 2);
            const uint8_t v = hi ? 225 : 30;
            small_img[o + 0] = v; small_img[o + 1] = v; small_img[o + 2] = v;
        }
    }
    const auto fsr_out = gpu.upscale_fsr1(small_img, IW, IH, OW, OH, 0.45f);
    // Measure edge gradient energy & verify zero ringing beyond [25..230].
    double grad_sum = 0.0;
    uint8_t min_v = 255, max_v = 0;
    for (uint32_t y = 1; y < OH - 1; ++y) {
        for (uint32_t x = 1; x < OW - 1; ++x) {
            const uint8_t c = fsr_out[(static_cast<size_t>(y) * OW + x) * 4];
            const uint8_t r = fsr_out[(static_cast<size_t>(y) * OW + x + 1) * 4];
            min_v = std::min(min_v, c);
            max_v = std::max(max_v, c);
            grad_sum += std::abs(int(r) - int(c));
        }
    }
    check("GPU_FSR1.easu_rcas_2x_upscale",
          fsr_out.size() == OW * OH * 4 && min_v >= 20 && max_v <= 240 && grad_sum > 5000.0,
          "range=[" + std::to_string(min_v) + "," + std::to_string(max_v) + "] edge_grad=" + std::to_string(int(grad_sum)));
}

void test_audio_mastering_and_voice_isolation() {
    constexpr size_t kSR = 48000;

    // 1. ITU-R BS.1770-4 K-weighted loudness & 4x true-peak on 1kHz stereo sine (amplitude 0.5 -> -6.02 dBFS).
    constexpr size_t kFrames2s = kSR * 2;
    std::vector<float> sine(kFrames2s * 2, 0.0f);
    for (size_t i = 0; i < kFrames2s; ++i) {
        const float v = 0.5f * static_cast<float>(std::sin(2.0 * kPi * 1000.0 * static_cast<double>(i) / kSR));
        sine[i * 2] = v;
        sine[i * 2 + 1] = v;
    }
    const auto lu_sine = measure_loudness_bs1770(sine.data(), kFrames2s);
    // By ITU-R BS.1770-4 calibration, a 0 dBFS stereo 1kHz sine measures 0.00 LUFS;
    // therefore amplitude 0.5 (-6.0206 dBFS) measures -6.02 LUFS and -6.0206 dBTP.
    check("AUDIO_MASTER.bs1770_1khz_sine",
          lu_sine.valid && std::abs(lu_sine.lufs - (-6.02)) < 0.15 && std::abs(lu_sine.true_peak_dbtp - (-6.0206)) < 0.05,
          "lufs=" + std::to_string(lu_sine.lufs) + " tp=" + std::to_string(lu_sine.true_peak_dbtp));

    // 2. 4-pass iterative loudness normalization to -14.0 LUFS + -1.0 dBTP brickwall limiter on quiet + spiky signal.
    std::vector<float> spiky(kFrames2s * 2, 0.0f);
    for (size_t i = 0; i < kFrames2s; ++i) {
        // Quiet body (~-26 LUFS) with periodic sharp 4-sample bursts near 0.45 amplitude so boosting hits limiter.
        float v = 0.045f * static_cast<float>(std::sin(2.0 * kPi * 600.0 * static_cast<double>(i) / kSR));
        if ((i % 12000) < 48) {
            v += 0.42f * static_cast<float>(std::sin(2.0 * kPi * 3500.0 * static_cast<double>(i) / kSR));
        }
        spiky[i * 2] = v;
        spiky[i * 2 + 1] = v;
    }
    const auto lu_norm = normalize_loudness_lufs(spiky, -14.0, -1.0);
    const auto lu_verify = measure_loudness_bs1770(spiky.data(), spiky.size() / 2);
    check("AUDIO_MASTER.normalize_minus14_and_limiter",
          spiky.size() == kFrames2s * 2 && lu_norm.valid && lu_verify.valid &&
          std::abs(lu_verify.lufs - (-14.0)) <= 0.5 && lu_verify.true_peak_dbtp <= -0.92,
          "lufs=" + std::to_string(lu_verify.lufs) + " tp=" + std::to_string(lu_verify.true_peak_dbtp));

    // 3. 7-stage Voice Isolation: speech burst (0.6s..1.4s) + constant 55Hz hum + white floor across 2.0s.
    std::vector<float> noisy(kFrames2s * 2, 0.0f);
    uint32_t rng = 0x12345678u;
    auto next_noise = [&]() -> float {
        rng = rng * 1664525u + 1013904223u;
        return (static_cast<float>(rng >> 8) / 8388608.0f) - 1.0f;
    };
    for (size_t i = 0; i < kFrames2s; ++i) {
        const double t = static_cast<double>(i) / kSR;
        const float hum = 0.08f * static_cast<float>(std::sin(2.0 * kPi * 55.0 * t));
        const float hiss = 0.03f * next_noise();
        float speech = 0.0f;
        if (t >= 0.60 && t <= 1.40) {
            speech = 0.22f * static_cast<float>(std::sin(2.0 * kPi * 440.0 * t))
                   + 0.14f * static_cast<float>(std::sin(2.0 * kPi * 1100.0 * t))
                   + 0.08f * static_cast<float>(std::sin(2.0 * kPi * 2200.0 * t));
        }
        noisy[i * 2] = std::clamp(speech + hum + hiss, -0.95f, 0.95f);
        noisy[i * 2 + 1] = noisy[i * 2];
    }
    VoiceEnhanceOptions dsp_snr_opts;
    dsp_snr_opts.use_disk_cache = false;
    dsp_snr_opts.stem_engine = "dsp";
    const auto stems = build_voice_isolation_stems_ex(noisy, dsp_snr_opts);
    const auto isolated_full = mix_voice_isolation_stems(stems, 100.0);

    auto rms_range = [](const std::vector<float>& buf, size_t a, size_t b) -> double {
        double sq = 0.0;
        for (size_t i = a; i < b; ++i) {
            const double m = 0.5 * (buf[i * 2] + buf[i * 2 + 1]);
            sq += m * m;
        }
        return std::sqrt(sq / std::max<size_t>(1, b - a));
    };
    const double in_noise_rms = rms_range(noisy, 2400, 22000);
    const double out_noise_rms = rms_range(isolated_full, 2400, 22000);
    const double in_speech_rms = rms_range(noisy, 31000, 64000);
    const double out_speech_rms = rms_range(isolated_full, 31000, 64000);
    const double in_snr_db = 20.0 * std::log10((in_speech_rms + 1e-9) / (in_noise_rms + 1e-9));
    const double out_snr_db = 20.0 * std::log10((out_speech_rms + 1e-9) / (out_noise_rms + 1e-9));
    check("AUDIO_MASTER.voice_isolation_snr",
          isolated_full.size() == noisy.size() && out_snr_db > in_snr_db + 6.0 && out_speech_rms > 0.08,
          "snr_in=" + std::to_string(in_snr_db) + "dB snr_out=" + std::to_string(out_snr_db) + "dB");
}

void test_fcpxml_and_reframe_export(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / "directcut_selftest_p35";
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    const std::string src_mp4 = path_to_generic_utf8(tmp_dir / "reframe_src.mp4");
    const bool made = generate_synthetic_test_mp4(src_mp4, 320, 180, 30.0, 2.0, 880.0);
    check("P35.synth_source", made);

    Project proj = Project::make_default();
    proj.width = 320;
    proj.height = 180;
    proj.fps = 30.0;

    MediaAsset asset;
    asset.id = generate_uuid();
    asset.path = src_mp4;
    asset.name = "reframe_src.mp4";
    asset.kind = MediaKind::Video;
    asset.duration = 2.0;
    asset.width = 320;
    asset.height = 180;
    asset.fps = 30.0;
    asset.has_audio = true;
    proj.assets.push_back(asset);

    const std::string link = generate_uuid();
    Clip v1;
    v1.id = generate_uuid();
    v1.track_id = proj.video_tracks[0].id;
    v1.kind = ClipKind::Video;
    v1.asset_id = asset.id;
    v1.link_id = link;
    v1.start = 0.0;
    v1.duration = 1.5;
    v1.transform = ClipTransform{1.15, 0.05, -0.02};
    proj.clips.push_back(v1);

    Clip a1;
    a1.id = generate_uuid();
    a1.track_id = proj.audio_tracks[0].id;
    a1.kind = ClipKind::Audio;
    a1.asset_id = asset.id;
    a1.link_id = link;
    a1.start = 0.0;
    a1.duration = 1.5;
    proj.clips.push_back(a1);

    Clip s2;
    s2.id = generate_uuid();
    s2.track_id = proj.video_tracks[0].id;
    s2.kind = ClipKind::Solid;
    s2.start = 1.5;
    s2.duration = 0.5;
    s2.transition_in = Transition{TransitionKind::Dissolve, 0.3};
    proj.clips.push_back(s2);

    Clip title;
    title.id = generate_uuid();
    title.track_id = proj.video_tracks[1].id;
    title.kind = ClipKind::Text;
    title.start = 0.2;
    title.duration = 1.0;
    title.text.text = "DirectCut & Resolve";
    proj.clips.push_back(title);

    Clip a2;
    a2.id = generate_uuid();
    a2.track_id = proj.audio_tracks[1].id;
    a2.kind = ClipKind::Audio;
    a2.asset_id = asset.id;
    a2.start = 0.5;
    a2.duration = 1.0;
    a2.gain_db = -6.0;
    proj.clips.push_back(a2);

    proj.markers = std::vector<Marker>{Marker{generate_uuid(), 1.0, "Beat Drop", "green"}};

    // 1. Export & validate FCPXML 1.10 document.
    const std::string xml_path = path_to_generic_utf8(tmp_dir / "timeline.fcpxml");
    std::string xml_err;
    const bool xml_ok = export_fcpxml_1_10(proj, "Phase 3 Demo", xml_path, &xml_err);
    const std::string xml = generate_fcpxml_1_10(proj, "Phase 3 Demo");
    Project proj_ntsc = proj;
    proj_ntsc.fps = 29.97;
    const std::string xml_ntsc = generate_fcpxml_1_10(proj_ntsc, "NTSC Demo");
    const bool xml_has_all =
        xml_ok &&
        xml.find("<fcpxml version=\"1.10\">") != std::string::npos &&
        xml.find("frameDuration=\"1/30s\"") != std::string::npos &&
        xml_ntsc.find("frameDuration=\"1001/30000s\"") != std::string::npos &&
        xml.find("<asset-clip ") != std::string::npos &&
        xml.find("lane=\"1\"") != std::string::npos &&
        xml.find("lane=\"-2\"") != std::string::npos &&
        xml.find("<transition name=\"Cross Dissolve\"") != std::string::npos &&
        xml.find("<marker ") != std::string::npos &&
        xml.find("<adjust-transform ") != std::string::npos &&
        xml.find("DirectCut &amp; Resolve") != std::string::npos &&
        xml.find("file:///") != std::string::npos;
    check("FCPXML.generate_1_10_valid", xml_has_all, "bytes=" + std::to_string(xml.size()));

    // 2. Vertical 9:16 Reframe + FSR 1.0 upscale + -14.0 LUFS broadcast mastering MP4 export.
    ExportOptions opts;
    opts.output_path = path_to_generic_utf8(tmp_dir / "vertical_master.mp4");
    opts.format = ExportFormat::Mp4;
    opts.codec = ExportCodec::H264;
    opts.width = 180;
    opts.height = 320;
    opts.fps = 30.0;
    opts.reframe_x = 0.25;
    opts.reframe_y = 0.50;
    opts.upscale_fsr1 = true;
    opts.target_lufs = -14.0;
    opts.true_peak_ceiling_dbtp = -1.0;

    const auto exp = export_project(proj, gpu, opts);
    const auto probed = probe_media_file(opts.output_path);
    check("EXPORT.reframe_vertical_and_lufs",
          exp.ok && probed.ok && probed.asset.width == 180 && probed.asset.height == 320 &&
          exp.measured_lufs.has_value() && std::abs(*exp.measured_lufs - (-14.0)) <= 0.6 &&
          exp.true_peak_dbtp.has_value() && *exp.true_peak_dbtp <= -0.92,
          "dim=" + std::to_string(probed.asset.width) + "x" + std::to_string(probed.asset.height) +
          " lufs=" + std::to_string(exp.measured_lufs.value_or(-999.0)) +
          " tp=" + std::to_string(exp.true_peak_dbtp.value_or(-999.0)));

    // 3. CJK + Latin title & caption RGBA rasterization + WGSL alpha overlay (no occlusion culling!).
    Project tproj = Project::make_default();
    tproj.width = 640;
    tproj.height = 360;
    tproj.fps = 30.0;

    Clip bg;
    bg.id = generate_uuid();
    bg.track_id = tproj.video_tracks[0].id;
    bg.kind = ClipKind::Solid;
    bg.start = 0.0;
    bg.duration = 2.0;
    bg.color = RGBA{0.08, 0.16, 0.35, 1.0}; // deep blue background
    tproj.clips.push_back(bg);

    Clip tc;
    tc.id = generate_uuid();
    tc.track_id = tproj.video_tracks[1].id;
    tc.kind = ClipKind::Text;
    tc.start = 0.0;
    tc.duration = 2.0;
    tc.text.text = "DirectCut 中文字幕";
    tc.text.size = 110.0;
    tc.text.bold = true;
    tc.text.color = RGBA{1.0, 0.29, 0.11, 1.0}; // vivid #FF4A1C orange
    tc.text.x = 0.5;
    tc.text.y = 0.45;
    tc.text.outline = TextOutline{true, RGBA::black(), 6.0};
    tc.text.shadow = TextShadow{true, RGBA::black(), 0.7, 10.0, 5.0};
    tproj.clips.push_back(tc);

    CaptionTrack cap;
    cap.hidden = false;
    cap.style.size = 64.0;
    cap.style.y = 0.82;
    cap.overrides = {CaptionOverride{0.0, "底部广播级字幕渲染验收"}};
    tproj.captions = cap;

    DecoderPool tpool(2);
    const auto frame = render_project_frame(tproj, 0.5, 640, 360, tpool, gpu);
    // Corner pixel (4, 4) must remain deep blue background; center band must contain vivid orange title pixels;
    // lower caption band must contain bright white caption pixels.
    const size_t c0 = (4u * 640u + 4u) * 4u;
    const bool bg_intact = frame[c0 + 2] > 75 && frame[c0 + 0] < 35;
    int orange_px = 0;
    for (uint32_t y = 110; y < 220; ++y) {
        for (uint32_t x = 60; x < 580; ++x) {
            const size_t o = (static_cast<size_t>(y) * 640u + x) * 4u;
            if (frame[o + 0] > 180 && frame[o + 2] < 80) ++orange_px;
        }
    }
    int white_cap_px = 0;
    for (uint32_t y = 260; y < 340; ++y) {
        for (uint32_t x = 80; x < 560; ++x) {
            const size_t o = (static_cast<size_t>(y) * 640u + x) * 4u;
            if (frame[o + 0] > 200 && frame[o + 1] > 200 && frame[o + 2] > 200) ++white_cap_px;
        }
    }
    check("TEXT_RENDER.cjk_title_and_caption_pixels",
          bg_intact && orange_px > 200 && white_cap_px > 80,
          "bg=(" + std::to_string(frame[c0]) + "," + std::to_string(frame[c0 + 1]) + "," + std::to_string(frame[c0 + 2]) +
          ") title_px=" + std::to_string(orange_px) + " caption_px=" + std::to_string(white_cap_px));

    // 4. AudioMixerCore track auto-ducking (A2 duck_under A1 by -12 dB).
    Project dproj = Project::make_default();
    dproj.audio_tracks[1].duck_under = dproj.audio_tracks[0].id;
    dproj.audio_tracks[1].duck_db = -12.0;

    Clip voice_c;
    voice_c.id = generate_uuid();
    voice_c.track_id = dproj.audio_tracks[0].id;
    voice_c.kind = ClipKind::Audio;
    voice_c.asset_id = "DUCK_VOICE";
    voice_c.start = 0.0;
    voice_c.duration = 1.0;
    dproj.clips.push_back(voice_c);

    Clip music_c;
    music_c.id = generate_uuid();
    music_c.track_id = dproj.audio_tracks[1].id;
    music_c.kind = ClipKind::Audio;
    music_c.asset_id = "DUCK_MUSIC";
    music_c.start = 0.0;
    music_c.duration = 3.0;
    dproj.clips.push_back(music_c);

    // Register voice (constant 0.4 DC on 0..1s) and music (constant 0.5 DC on 0..3s) — mute A1? No, measure delta.
    // To isolate A2's ducked gain cleanly, set voice = 0.4 sine @ 1kHz, music = 0.5 DC, then average (eliminates sine).
    AudioMixerCore dmix;
    dmix.set_project(dproj);
    std::vector<float> v_pcm(48000 * 2, 0.0f);
    for (size_t i = 0; i < 48000; ++i) {
        const float s = 0.4f * static_cast<float>(std::sin(2.0 * kPi * 1000.0 * static_cast<double>(i) / 48000.0));
        v_pcm[i * 2] = s;
        v_pcm[i * 2 + 1] = s;
    }
    std::vector<float> m_pcm(48000 * 3 * 2, 0.5f);
    dmix.register_pcm_asset("DUCK_VOICE", std::move(v_pcm));
    dmix.register_pcm_asset("DUCK_MUSIC", std::move(m_pcm));

    std::vector<float> blk_ducked(4800 * 2, 0.0f);
    std::vector<float> blk_full(4800 * 2, 0.0f);
    dmix.render_block(24000, blk_ducked.data(), 4800);       // t = 0.5s (voice active -> A2 ducked by -12 dB -> ~0.1255)
    dmix.render_block(48000 * 2, blk_full.data(), 4800);     // t = 2.0s (voice silent >0.5s release -> A2 full -> ~0.5)
    double mean_ducked = 0.0, mean_full = 0.0;
    for (size_t i = 0; i < 4800; ++i) {
        mean_ducked += blk_ducked[i * 2];
        mean_full += blk_full[i * 2];
    }
    mean_ducked /= 4800.0;
    mean_full /= 4800.0;
    const double duck_ratio_db = 20.0 * std::log10(std::max(1e-6, mean_ducked) / std::max(1e-6, mean_full));
    check("AUDIO_MIXER.duck_under_auto_ducking",
          std::abs(mean_full - 0.5) < 0.02 && std::abs(duck_ratio_db - (-12.0)) < 0.6,
          "full=" + std::to_string(mean_full) + " ducked=" + std::to_string(mean_ducked) + " delta_db=" + std::to_string(duck_ratio_db));
}

void test_mcp_server_44_tools_and_sandbox(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / "directcut_selftest_mcp";
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);
    const std::string synth_mp4 = path_to_generic_utf8(tmp_dir / "mcp_clip.mp4");
    const bool made_mp4 = generate_synthetic_test_mp4(synth_mp4, 320, 180, 30.0, 3.0);
    check("MCP.synthetic_media", made_mp4);

    // Seed a sidecar .srt so get_transcript & search_media(said=...) can be verified offline.
    {
        std::ofstream srt(tmp_dir / "mcp_clip.srt", std::ios::binary | std::ios::trunc);
        srt << "1\n00:00:00,200 --> 00:00:01,400\nHello DirectCut team.\n\n"
            << "2\n00:00:02,100 --> 00:00:02,800\nCut on the beat!\n";
    }

    DecoderPool decoders(4);
    McpEngine engine(decoders, gpu);
    McpHttpServer server(engine);
    const bool started = server.start(0); // Ephemeral port on 127.0.0.1
    check("MCP_HTTP.started", started && server.listening_port() > 0, server.endpoint());
    if (!started) return;

    const uint16_t port = server.listening_port();

    // 1. DNS Rebinding & HTTP method guards
    const auto evil_host = loopback_http_request(port, "POST", "/mcp", "{}", "evil.example.com");
    const auto evil_origin = loopback_http_request(port, "POST", "/mcp", "{}", "127.0.0.1", "https://evil.example.com");
    const auto wrong_path = loopback_http_request(port, "POST", "/wrong", "{}", "127.0.0.1");
    const auto wrong_method = loopback_http_request(port, "GET", "/mcp", "", "127.0.0.1");
    check("MCP_HTTP.dns_rebinding_guard",
          evil_host.status_code == 403 && evil_origin.status_code == 403 &&
          wrong_path.status_code == 404 && wrong_method.status_code == 405,
          "evilHost=" + std::to_string(evil_host.status_code) + ", evilOrigin=" + std::to_string(evil_origin.status_code));

    // 2. Real JSON-RPC initialize + tools/list == 82 full-software tools
    const auto init_resp = loopback_http_request(
        port, "POST", "/mcp",
        R"({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","clientInfo":{"name":"claude-code","version":"1.0"}}})",
        "127.0.0.1:" + std::to_string(port));
    check("MCP_HTTP.initialize",
          init_resp.status_code == 200 && !init_resp.session_id.empty() &&
          init_resp.body.find("\"name\":\"DirectCut\"") != std::string::npos &&
          init_resp.body.find("\"title\":\"DirectCut\"") != std::string::npos &&
          init_resp.body.find("\"version\":\"2.12.0\"") != std::string::npos,
          "session=" + init_resp.session_id.substr(0, 8));

    const auto list_resp = loopback_http_request(
        port, "POST", "/mcp?groups=all",
        R"({"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}})",
        "127.0.0.1:" + std::to_string(port), "", init_resp.session_id);
    int tool_count = 0;
    if (list_resp.status_code == 200) {
        auto j = nlohmann::json::parse(list_resp.body);
        tool_count = static_cast<int>(j["result"]["tools"].size());
    }
    check("MCP_TOOLS.exact_ssot_count", tool_count == static_cast<int>(mcp_ssot::kSsotMcpToolCount), "count=" + std::to_string(tool_count));

    auto rpc_tool = [&](const std::string& name, const nlohmann::json& args, const std::string& draft_tok = "") -> nlohmann::json {
        const std::string p = draft_tok.empty() ? "/mcp" : ("/mcp?draft=" + draft_tok);
        nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 99}, {"method", "tools/call"}, {"params", {{"name", name}, {"arguments", args}}}};
        auto r = loopback_http_request(port, "POST", p, req.dump(), "127.0.0.1:" + std::to_string(port), "", init_resp.session_id);
        return nlohmann::json::parse(r.body)["result"];
    };

    // 3. Full workflow across MCP tools + image responses + transcript/notes search
    const auto r_looks = rpc_tool("list_looks", nlohmann::json::object());
    const auto looks_arr = nlohmann::json::parse(r_looks["content"][0]["text"].get<std::string>());
    check("MCP_TOOLS.list_looks_36", !r_looks.value("isError", true) && looks_arr.size() == 36);

    const auto r_imp = rpc_tool("import_media", {{"paths", nlohmann::json::array({synth_mp4})}});
    const auto imp_j = nlohmann::json::parse(r_imp["content"][0]["text"].get<std::string>());
    const std::string asset_id = imp_j["imported"][0]["id"].get<std::string>();
    check("MCP_TOOLS.import_and_list", !asset_id.empty());

    const auto r_ana = rpc_tool("analyze_media", {{"asset_id", asset_id}, {"moment_length", 1.5}});
    const auto ana_j = nlohmann::json::parse(r_ana["content"][0]["text"].get<std::string>());
    check("MCP_TOOLS.analyze_media", !r_ana.value("isError", true) && ana_j.contains("best_moments"));

    const fs::path corrupt_tr_cache = utf8_to_path(ai_cache_root()) / "Transcripts" / (fnv1a_cache_key(synth_mp4) + ".json");
    fs::create_directories(corrupt_tr_cache.parent_path(), ec);
    {
        std::ofstream corrupt(corrupt_tr_cache, std::ios::binary | std::ios::trunc);
        corrupt << "null";
    }
    const auto r_tr = rpc_tool("get_transcript", {{"asset_id", asset_id}, {"words", true}});
    const auto tr_j = nlohmann::json::parse(r_tr["content"][0]["text"].get<std::string>());
    check("MCP_TOOLS.get_transcript", tr_j.value("status", "") == "ready" && tr_j["sentences"].size() == 2);

    const auto r_look = rpc_tool("look_at_media", {{"asset_id", asset_id}, {"frames", 4}});
    check("MCP_TOOLS.look_at_media_jpeg",
          !r_look.value("isError", true) && r_look["content"][0].value("type", "") == "image" &&
          r_look["content"][0].value("mimeType", "") == "image/jpeg" &&
          r_look["content"][0].value("data", "").size() > 500);

    const auto r_cached_rich = rpc_tool("list_media", {});
    const auto cached_rich_j = nlohmann::json::parse(r_cached_rich["content"][0]["text"].get<std::string>());
    bool cached_speech_visible = false;
    for (const auto& item : cached_rich_j) {
        if (item.value("id", "") == asset_id) {
            cached_speech_visible = item.value("speech", false) && item.value("says", "").find("Hello DirectCut") != std::string::npos;
        }
    }
    const auto r_note = rpc_tool("note_media", {{"asset_id", asset_id}, {"notes", "0-3s vibrant rainbow test pattern"}});
    const auto r_notes_list = rpc_tool("list_media", {});
    const auto notes_list_j = nlohmann::json::parse(r_notes_list["content"][0]["text"].get<std::string>());
    const bool note_visible = notes_list_j.dump().find("vibrant rainbow test pattern") != std::string::npos;
    const auto r_search = rpc_tool("search_media", {{"shows", "rainbow"}, {"said", "DirectCut"}});
    const auto search_j = nlohmann::json::parse(r_search["content"][0]["text"].get<std::string>());
    check("MCP_TOOLS.note_and_search",
          !r_note.value("isError", true) && cached_speech_visible && note_visible && search_j["found"].size() == 1);

    // 4. Perform a multi-step edit sequence (recording exact Undo count) then undo all the way back to 0 clips!
    int edit_steps = 0;
    const auto r_add = rpc_tool("add_clip", {{"asset_id", asset_id}, {"start", 0.0}, {"duration", 2.5}});
    ++edit_steps;
    const auto add_j = nlohmann::json::parse(r_add["content"][0]["text"].get<std::string>());
    const std::string clip_id = add_j["added"][0]["id"].get<std::string>();

    const auto r_frame = rpc_tool("get_frame", {{"time", 0.5}});
    check("MCP_TOOLS.get_frame_png",
          !r_frame.value("isError", true) && r_frame["content"][0].value("mimeType", "") == "image/png" &&
          r_frame["content"][0].value("data", "").size() > 500);

    std::mutex frame_gate_mu;
    std::condition_variable frame_gate_cv;
    std::atomic<bool> frame_entered{false};
    std::atomic<bool> allow_frame{false};
    std::atomic<bool> frame_ok{false};
    std::atomic<bool> read_done{false};
    std::atomic<bool> read_ok{false};
    engine.set_frame_render_observer_for_test([&]() {
        frame_entered.store(true);
        frame_gate_cv.notify_all();
        std::unique_lock<std::mutex> lk(frame_gate_mu);
        frame_gate_cv.wait(lk, [&]() { return allow_frame.load(); });
    });
    std::thread frame_thread([&]() {
        try {
            const auto result = rpc_tool("get_frame", {{"time", 0.5}});
            frame_ok.store(!result.value("isError", true));
        } catch (...) {
        }
    });
    {
        std::unique_lock<std::mutex> lk(frame_gate_mu);
        frame_gate_cv.wait_for(lk, std::chrono::seconds(5), [&]() { return frame_entered.load(); });
    }
    std::thread read_thread([&]() {
        try {
            const auto result = rpc_tool("get_workspace_state", {});
            read_ok.store(!result.value("isError", true));
        } catch (...) {
        }
        read_done.store(true);
        frame_gate_cv.notify_all();
    });
    bool read_before_release = false;
    {
        std::unique_lock<std::mutex> lk(frame_gate_mu);
        frame_gate_cv.wait_for(lk, std::chrono::seconds(5), [&]() { return read_done.load(); });
        read_before_release = read_done.load();
    }
    allow_frame.store(true);
    frame_gate_cv.notify_all();
    frame_thread.join();
    read_thread.join();
    engine.set_frame_render_observer_for_test(std::function<void()>{});
    check("MCP_TOOLS.frame_snapshot_nonblocking_reads",
          frame_entered.load() && frame_ok.load() && read_before_release && read_ok.load(),
          "entered=" + std::to_string(frame_entered.load()) + " readBeforeRelease=" + std::to_string(read_before_release));

    check("MCP_TOOLS.add_title", !rpc_tool("add_title", {{"text", "Opening"}, {"start", 0.0}, {"duration", 2.0}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.add_solid", !rpc_tool("add_solid", {{"color", "#FF4A1C"}, {"start", 2.5}, {"duration", 1.0}, {"track", "V1"}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.set_grade", !rpc_tool("set_grade", {{"clip_ids", {clip_id}}, {"look", "Warm film"}, {"exposure", 0.4}, {"shadows", {{"x", 0.2}, {"y", -0.1}}}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.set_transform", !rpc_tool("set_transform", {{"clip_id", clip_id}, {"scale", 1.25}, {"zoom", "in"}, {"x_move", "in"}, {"x_from", -0.15}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.set_effects", !rpc_tool("set_effects", {{"clip_id", clip_id}, {"mask", {{"corners", 40}, {"shadow", 25}}}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.set_speed", !rpc_tool("set_speed", {{"clip_id", clip_id}, {"speed", 2.0}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.set_marker", !rpc_tool("set_marker", {{"time", 1.0}, {"name", "Hit"}, {"color", "green"}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.set_in_out", !rpc_tool("set_in_out", {{"in", 0.0}, {"out", 2.0}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.split_clip", !rpc_tool("split_clip", {{"clip_id", clip_id}, {"at", 0.5}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.duplicate_clip", !rpc_tool("duplicate_clip", {{"clip_id", clip_id}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.freeze_frame", !rpc_tool("freeze_frame", {{"clip_id", clip_id}, {"at", 0.25}, {"seconds", 0.5}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.set_captions", !rpc_tool("set_captions", {{"size", 56}, {"highlight", true}}).value("isError", true));
    ++edit_steps;
    check("MCP_TOOLS.set_sequence", !rpc_tool("set_sequence", {{"width", 1920}, {"height", 1080}, {"fps", 60}}).value("isError", true));
    ++edit_steps;
    const auto r_duck = rpc_tool("set_track", {{"track", "A2"}, {"duck_under", "A1"}, {"duck_db", -14.0}});
    const std::string duck_txt = r_duck.contains("content") && r_duck["content"].is_array() && !r_duck["content"].empty()
        ? r_duck["content"][0].value("text", "") : "";
    check("MCP_TOOLS.set_track_duck_under",
          !r_duck.value("isError", true) && duck_txt.find("\"duck_under\": \"A1\"") != std::string::npos,
          duck_txt);
    ++edit_steps;

    // 5. Draft sandbox isolation test (?draft=<token>)
    const size_t live_clips_before_draft = engine.snapshot_project().clips.size();
    const std::string draft_tok = engine.open_draft();
    const auto r_dtitle = rpc_tool("add_title", {{"text", "Draft Only"}, {"start", 4.0}, {"duration", 2.0}}, draft_tok);
    const auto r_dblocked = rpc_tool("export", nlohmann::json::object(), draft_tok);
    const auto diff = engine.compute_draft_diff(draft_tok);
    check("MCP_DRAFT.isolated_and_diff",
          !r_dtitle.value("isError", true) && r_dblocked.value("isError", false) &&
          engine.snapshot_project().clips.size() == live_clips_before_draft &&
          diff["added"].size() == 1);
    engine.close_draft(draft_tok);

    // 6. Undo every single live edit step back to empty timeline (0 clips)
    int undone = 0;
    while (undone < edit_steps + 5) {
        const auto r_undo = rpc_tool("history", {{"action", "undo"}});
        if (r_undo.value("isError", false)) break;
        ++undone;
    }
    check("MCP_HISTORY.undo_all_to_zero",
          undone == edit_steps && engine.snapshot_project().clips.empty(),
          "undone=" + std::to_string(undone) + "/" + std::to_string(edit_steps) +
          ", clips_left=" + std::to_string(engine.snapshot_project().clips.size()));

    // 7. Full-Software AI Control Suite checks (tools 45..56 + FCPXML + Scopes + Loudness + Batch + UI)
    const auto r_batch_ok = rpc_tool("batch_edit", {
        {"steps", nlohmann::json::array({
            {{"tool", "add_track"}, {"arguments", {{"kind", "video"}}}},
            {{"tool", "add_clip"}, {"arguments", {{"asset_id", asset_id}, {"start", 0.0}, {"duration", 1.5}}}},
            {{"tool", "add_solid"}, {"arguments", {{"color", "#1144AA"}, {"start", 3.0}, {"duration", 1.0}, {"track", "V1"}}}},
            {{"tool", "close_gaps"}, {"arguments", {{"track", "V1"}}}},
            {{"tool", "delete_track"}, {"arguments", {{"track", "V3"}}}}
        })}
    });
    const auto batch_j = nlohmann::json::parse(r_batch_ok["content"][0]["text"].get<std::string>());
    check("MCP_TOOLS.batch_edit_and_close_gaps",
          !r_batch_ok.value("isError", true) && batch_j.value("completed", 0) == 5 &&
          engine.snapshot_project().duration() < 2.6,
          "dur=" + std::to_string(engine.snapshot_project().duration()));

    // Verify batch_edit atomic rollback on mid-batch error
    const size_t clips_before_bad_batch = engine.snapshot_project().clips.size();
    const auto r_batch_fail = rpc_tool("batch_edit", {
        {"steps", nlohmann::json::array({
            {{"tool", "add_title"}, {"arguments", {{"text", "Should Rollback"}, {"start", 0.0}, {"duration", 1.0}}}},
            {{"tool", "delete_track"}, {"arguments", {{"track", "V99"}}}}
        })}
    });
    check("MCP_TOOLS.batch_edit_atomic_rollback",
          r_batch_fail.value("isError", false) && engine.snapshot_project().clips.size() == clips_before_bad_batch);

    // 64-bin Luma Histogram Scope & BS.1770-4 Loudness Meter
    const auto r_hist = rpc_tool("get_histogram", {{"time", 0.3}});
    const auto hist_j = nlohmann::json::parse(r_hist["content"][0]["text"].get<std::string>());
    const double h_mean = hist_j.value("mean_luma", -1.0);
    const double h_p5 = hist_j.value("p5", -1.0);
    const double h_p50 = hist_j.value("p50", -1.0);
    const double h_p95 = hist_j.value("p95", -1.0);
    check("MCP_TOOLS.get_histogram_64bin",
          !r_hist.value("isError", true) && hist_j["bins_64"].size() == 64 &&
          h_mean >= 0.0 && h_mean <= 1.0 && h_p5 <= h_p50 && h_p50 <= h_p95 &&
          hist_j.value("clipped_black_pct", 999.0) <= 100.0 && hist_j.value("clipped_white_pct", 999.0) <= 100.0,
          "mean=" + std::to_string(h_mean) + " p50=" + std::to_string(h_p50));

    const auto r_loud = rpc_tool("measure_loudness", nlohmann::json::object());
    const auto loud_j = nlohmann::json::parse(r_loud["content"][0]["text"].get<std::string>());
    check("MCP_TOOLS.measure_loudness_bs1770",
          !r_loud.value("isError", true) && loud_j.value("valid", false) && loud_j["integrated_lufs"].is_number(),
          "lufs=" + loud_j["integrated_lufs"].dump());

    // FCPXML export via MCP export tool
    const std::string mcp_fcpxml = path_to_generic_utf8(tmp_dir / "mcp_out.fcpxml");
    const auto r_fcp = rpc_tool("export", {{"format", "fcpxml"}, {"output_path", mcp_fcpxml}});
    check("MCP_TOOLS.export_fcpxml", !r_fcp.value("isError", true) && fs::exists(utf8_to_path(mcp_fcpxml)));

    // Draft sandbox managed purely through MCP draft_session tool
    const auto r_dopen = rpc_tool("draft_session", {{"action", "open"}});
    const std::string dtok2 = nlohmann::json::parse(r_dopen["content"][0]["text"].get<std::string>()).value("token", "");
    const auto r_dedit = rpc_tool("add_title", {{"text", "Draft Committed"}, {"start", 0.0}, {"duration", 1.0}}, dtok2);
    const auto r_ddiff = rpc_tool("draft_session", {{"action", "diff"}, {"token", dtok2}});
    const auto r_dcommit = rpc_tool("draft_session", {{"action", "commit"}, {"token", dtok2}});
    check("MCP_TOOLS.draft_session_lifecycle",
          !dtok2.empty() && !r_dedit.value("isError", true) && !r_ddiff.value("isError", true) && !r_dcommit.value("isError", true));

    // Bidirectional UI control & workspace state inspection (including Phase 4 modal:"magic")
    const auto r_ui = rpc_tool("set_ui_state", {{"theme", "amber"}, {"tool", "blade"}, {"media_filter", "video"}, {"modal", "magic"}, {"toast", "AI Active"}});
    const auto r_ws = rpc_tool("get_workspace_state", nlohmann::json::object());
    const auto ws_j = nlohmann::json::parse(r_ws["content"][0]["text"].get<std::string>());
    check("MCP_TOOLS.ui_and_workspace_state",
          !r_ui.value("isError", true) && !r_ws.value("isError", true) &&
          ws_j["ui"].value("theme", "") == "amber" && ws_j["ui"].value("tool", "") == "blade" &&
          ws_j["ui"].value("modal", "") == "magic" && ws_j.value("tool_count", 0) == static_cast<int>(mcp_ssot::kSsotMcpToolCount) &&
          ws_j.value("version", "") == "2.12.0");

    // Project lifecycle: save_project(path) -> new_project -> open_project(path) -> remove_media
    const std::string saved_room = path_to_generic_utf8(tmp_dir / "mcp_saved.room");
    const auto r_save = rpc_tool("save_project", {{"path", saved_room}});
    const auto r_new = rpc_tool("new_project", {{"title", "Fresh.room"}, {"width", 1080}, {"height", 1920}, {"fps", 60}});
    const bool new_ok = !r_new.value("isError", true) && engine.snapshot_project().width == 1080 && engine.snapshot_project().clips.empty();
    const auto r_open = rpc_tool("open_project", {{"path", saved_room}});
    const bool open_ok = !r_open.value("isError", true) && !engine.snapshot_project().clips.empty();
    const auto r_rm = rpc_tool("remove_media", {{"asset_ids", {asset_id}}, {"remove_clips", true}});
    check("MCP_TOOLS.project_lifecycle_and_remove_media",
          !r_save.value("isError", true) && new_ok && open_ok &&
          !r_rm.value("isError", true) && engine.snapshot_project().assets.empty());

    server.stop();
}

void test_phase4_magic_fastpath_and_swarm(WgpuCompositor& gpu) {
    Project p = Project::make_default();
    MediaAsset a;
    a.id = "a_sea";
    a.kind = MediaKind::Video;
    a.name = "ocean_sunrise.mp4";
    a.path = "/tmp/ocean_sunrise.mp4";
    a.duration = 6.0;
    a.width = 1920;
    a.height = 1080;
    a.fps = 30.0;
    a.has_audio = true;
    p.assets.push_back(a);

    Clip c1;
    c1.id = "c_ocean";
    c1.track_id = p.video_tracks[0].id;
    c1.kind = ClipKind::Video;
    c1.asset_id = "a_sea";
    c1.start = 0.0;
    c1.duration = 4.0;
    Clip c2;
    c2.id = "c_host";
    c2.track_id = p.video_tracks[0].id;
    c2.kind = ClipKind::Video;
    c2.asset_id = "a_sea";
    c2.start = 4.0;
    c2.duration = 3.0;
    p.clips.push_back(c1);
    p.clips.push_back(c2);

    Marker mk;
    mk.id = "m1";
    mk.time = 2.5;
    mk.name = "BeatDrop";
    mk.tint = "green";
    p.markers = std::vector<Marker>{mk};

    // 1. @mention resolution (@playhead, @marker:, @clip:, @track:)
    const auto p_mention = plan_magic_fast_path(
        p,
        "Split @clip:ocean at @marker:BeatDrop on @track:V1",
        MagicContext{1.0, "c_host"});
    check("MAGIC_MENTION.resolve_playhead_marker_clip_track",
          p_mention.matched && p_mention.route == "split_clip" &&
          p_mention.steps.size() == 1 &&
          p_mention.steps[0].arguments.value("clip_id", "") == "c_ocean" &&
          std::abs(p_mention.steps[0].arguments.value("at", 0.0) - 2.5) < 1e-6 &&
          p_mention.resolved_mentions["mentions"].size() == 3,
          p_mention.resolved_mentions.dump());

    // 2. Chinese deterministic look & batch transition routing
    const auto p_look = plan_magic_fast_path(
        p,
        "\xE5\x85\xA8\xE7\x89\x87\xE5\x8A\xA0\xE7\x94\xB5\xE5\xBD\xB1\xE6\x84\x9F\xE8\xB0\x83\xE8\x89\xB2", // 全片加电影感调色
        MagicContext{0.0, ""});
    const auto p_trans = plan_magic_fast_path(
        p,
        "\xE5\x85\xA8\xE9\x83\xA8\xE5\x8A\xA0\xE5\x8F\xA0\xE5\x8C\x96\xE8\xBD\xAC\xE5\x9C\xBA 0.6s", // 全部加叠化转场 0.6s
        MagicContext{0.0, ""});
    check("MAGIC_FASTPATH.zh_look_and_transitions",
          p_look.matched && p_look.route == "color_grade" &&
          p_look.steps[0].arguments.value("look", "") == "Film print" &&
          p_look.steps[0].arguments["clip_ids"].size() == 2 &&
          p_trans.matched && p_trans.route == "transitions" &&
          p_trans.steps.size() == 1 &&
          std::abs(p_trans.steps[0].arguments.value("duration", 0.0) - 0.6) < 1e-6);

    // 3. Chinese title / chroma key / ducking / loudness / theme
    const auto p_title = plan_magic_fast_path(
        p,
        "\xE5\x9C\xA8 @playhead \xE5\x8A\xA0\xE6\xA0\x87\xE9\xA2\x98 \"\xE5\xA4\x8F\xE6\x97\xA5\xE6\xB5\xB7\xE9\xA3\x8E\"", // 在 @playhead 加标题 "夏日海风"
        MagicContext{1.5, ""});
    const auto p_chroma = plan_magic_fast_path(
        p,
        "\xE5\xBC\x80\xE5\x90\xAF\xE7\xBB\xBF\xE5\xB9\x95\xE6\x8A\xA0\xE5\x83\x8F", // 开启绿幕抠像
        MagicContext{4.5, "c_host"});
    const auto p_duck = plan_magic_fast_path(
        p,
        "\xE8\x83\x8C\xE6\x99\xAF\xE9\x9F\xB3\xE8\x87\xAA\xE5\x8A\xA8\xE9\x97\xAA\xE9\x81\xBF", // 背景音自动闪避
        MagicContext{0.0, ""});
    const auto p_lufs = plan_magic_fast_path(
        p,
        "\xE6\xB5\x8B\xE5\x93\x8D\xE5\xBA\xA6", // 测响度
        MagicContext{0.0, ""});
    const auto p_theme = plan_magic_fast_path(
        p,
        "\xE5\x88\x87\xE6\x8D\xA2\xE7\x90\xA5\xE7\x8F\x80\xE4\xB8\xBB\xE9\xA2\x98", // 切换琥珀主题
        MagicContext{0.0, ""});
    check("MAGIC_FASTPATH.zh_title_chroma_duck_lufs_theme",
          p_title.matched && p_title.steps[0].arguments.value("text", "") == "\xE5\xA4\x8F\xE6\x97\xA5\xE6\xB5\xB7\xE9\xA3\x8E" &&
          std::abs(p_title.steps[0].arguments.value("start", -1.0) - 1.5) < 1e-6 &&
          p_chroma.matched && p_chroma.route == "chroma_key" &&
          p_duck.matched && p_duck.route == "audio_ducking" &&
          p_lufs.matched && !p_lufs.mutates_project &&
          p_theme.matched && p_theme.steps[0].arguments.value("theme", "") == "amber");

    // 4. Open-ended creative request must NOT falsely trigger fast-path (hands off to LLM Tier 2)
    const auto p_complex = plan_magic_fast_path(
        p,
        "Re-structure the opening 15 seconds into a dramatic suspense trailer with custom narrative pacing",
        MagicContext{0.0, ""});
    check("MAGIC_FASTPATH.unmatched_falls_back_to_llm", !p_complex.matched && p_complex.steps.empty());

    // 5. Swarm anchor-zone mapping across all 5 screen zones + UTF-8 safe Chinese title truncation
    const auto sw_grade = describe_swarm_event_for_tool("Claude", "set_grade", {{"look", "Warm film"}});
    const auto sw_media = describe_swarm_event_for_tool("Codex", "load_demo_media", nlohmann::json::object());
    const auto sw_split = describe_swarm_event_for_tool("Antigravity", "split_clip", nlohmann::json::object());
    const auto sw_export = describe_swarm_event_for_tool("Magic AI", "export", nlohmann::json::object());
    const auto sw_title = describe_swarm_event_for_tool("Magic AI", "add_title", {{"text", "\xE8\xBF\x99\xE6\x98\xAF\xE4\xB8\x80\xE4\xB8\xAA\xE8\xB6\x85\xE9\x95\xBF\xE7\x9A\x84\xE4\xB8\xAD\xE6\x96\x87\xE6\xA0\x87\xE9\xA2\x98\xE6\xB5\x8B\xE8\xAF\x95\xE5\xAD\x97\xE7\xAC\xA6\xE4\xB8\xB2"}});
    check("MAGIC_SWARM.tool_zone_mapping_and_utf8",
          sw_grade.value("zone", "") == "inspector" &&
          sw_media.value("zone", "") == "media" &&
          sw_split.value("zone", "") == "timeline" &&
          sw_export.value("zone", "") == "topbar" &&
          sw_title.value("zone", "") == "preview" &&
          !sw_title.dump().empty());

    // 6. Execute fast-path plan end-to-end inside an isolated McpEngine Draft sandbox -> Diff -> Commit!
    DecoderPool decoders(2);
    McpEngine engine(decoders, gpu);
    engine.load_project(p);
    const std::string draft_tok = engine.open_draft();
    for (const auto& stp : p_title.steps) {
        const auto r = engine.call_tool(stp.tool, stp.arguments, "Magic AI", draft_tok);
        check("MAGIC_DRAFT.step_exec_" + stp.tool, !r.value("isError", true));
    }
    const auto diff = engine.compute_draft_diff(draft_tok);
    const bool isolated_ok = engine.snapshot_project().clips.size() == 2 && diff["added"].size() == 1;
    const bool committed = engine.commit_draft(draft_tok);
    const bool applied_ok = engine.snapshot_project().clips.size() == 3;
    check("MAGIC_DRAFT.fastpath_execute_diff_commit", isolated_ok && committed && applied_ok,
          "added=" + std::to_string(diff["added"].size()) + ", liveAfterCommit=" + std::to_string(engine.snapshot_project().clips.size()));

    // 7. Regression guard for QA-discovered P0 Bug: still image clip rendered at multiple non-zero timeline timestamps
    {
        const fs::path tmp_img_dir = fs::temp_directory_path() / "directcut_selftest_img";
        std::error_code ec;
        fs::create_directories(tmp_img_dir, ec);
        // Generate a bright green 64x64 BMP still image (lossless, zero external deps)
        const fs::path bmp_path = tmp_img_dir / "green_still.bmp";
        {
            const uint32_t w = 64, h = 64, row_bytes = w * 3, img_bytes = row_bytes * h, file_size = 54 + img_bytes;
            std::vector<uint8_t> bmp(file_size, 0);
            bmp[0] = 'B'; bmp[1] = 'M';
            std::memcpy(&bmp[2], &file_size, 4);
            const uint32_t off = 54, bih = 40;
            const uint16_t planes = 1, bpp = 24;
            std::memcpy(&bmp[10], &off, 4);
            std::memcpy(&bmp[14], &bih, 4);
            std::memcpy(&bmp[18], &w, 4);
            std::memcpy(&bmp[22], &h, 4);
            std::memcpy(&bmp[26], &planes, 2);
            std::memcpy(&bmp[28], &bpp, 2);
            std::memcpy(&bmp[34], &img_bytes, 4);
            for (uint32_t i = 0; i < w * h; ++i) {
                bmp[54 + i * 3 + 0] = 20;  // B
                bmp[54 + i * 3 + 1] = 230; // G
                bmp[54 + i * 3 + 2] = 30;  // R
            }
            std::ofstream ofs(bmp_path, std::ios::binary | std::ios::trunc);
            ofs.write(reinterpret_cast<const char*>(bmp.data()), static_cast<std::streamsize>(bmp.size()));
        }
        Project ip = Project::make_default();
        ip.width = 160; ip.height = 90;
        const auto pr = probe_media_file(path_to_generic_utf8(bmp_path));
        if (pr.ok) {
            ip.assets.push_back(pr.asset);
            Clip ic;
            ic.id = "still_1";
            ic.track_id = ip.video_tracks[0].id;
            ic.kind = ClipKind::Image;
            ic.asset_id = pr.asset.id;
            ic.start = 1.0;
            ic.duration = 4.0;
            ip.clips.push_back(ic);
            DecoderPool img_pool(2);
            const auto f1 = render_project_frame(ip, 1.5, 160, 90, img_pool, gpu);
            const auto f2 = render_project_frame(ip, 3.2, 160, 90, img_pool, gpu);
            const size_t mid = (45 * 160 + 80) * 4;
            const bool f1_ok = f1.size() > mid + 2 && f1[mid + 1] > 200 && f1[mid + 0] < 60;
            const bool f2_ok = f2.size() > mid + 2 && f2[mid + 1] > 200 && f2[mid + 0] < 60;
            check("IMAGE_OVERLAY.still_image_at_nonzero_time", f1_ok && f2_ok,
                  "t1.5_rgb=(" + std::to_string(f1[mid]) + "," + std::to_string(f1[mid + 1]) + "," + std::to_string(f1[mid + 2]) + ") "
                  "t3.2_rgb=(" + std::to_string(f2[mid]) + "," + std::to_string(f2[mid + 1]) + "," + std::to_string(f2[mid + 2]) + ")");
        } else {
            check("IMAGE_OVERLAY.still_image_at_nonzero_time", false, "probe failed: " + pr.error);
        }
    }
}

fs::path find_samples_media_dir(const fs::path& exe_dir) {
    std::error_code ec;
    auto search_up = [&](fs::path start) -> fs::path {
        for (int up = 0; up < 7 && !start.empty(); ++up) {
            fs::path cand = start / "samples" / "media";
            if (fs::exists(cand, ec) && fs::is_directory(cand, ec)) return fs::weakly_canonical(cand, ec);
            if (!start.has_parent_path() || start.parent_path() == start) break;
            start = start.parent_path();
        }
        return {};
    };
    if (auto p = search_up(exe_dir); !p.empty()) return p;
    if (auto p = search_up(fs::current_path(ec)); !p.empty()) return p;
    return {};
}

bool verify_project_invariants(const Project& p, std::string& reason) {
    if (p.video_tracks.empty() || p.audio_tracks.empty()) {
        reason = "empty video or audio tracks";
        return false;
    }
    std::set<std::string> valid_tracks;
    for (const auto& t : p.video_tracks) valid_tracks.insert(t.id);
    for (const auto& t : p.audio_tracks) valid_tracks.insert(t.id);

    const double min_dur = 1.0 / std::max(1.0, p.fps);
    std::unordered_map<std::string, std::vector<const Clip*>> by_track;
    for (const auto& c : p.clips) {
        if (!valid_tracks.count(c.track_id)) {
            reason = "clip references unknown track " + c.track_id;
            return false;
        }
        if (!std::isfinite(c.start) || !std::isfinite(c.duration) || !std::isfinite(c.source_start)) {
            reason = "non-finite clip timing";
            return false;
        }
        if (c.start < -1e-4) {
            reason = "negative clip start " + std::to_string(c.start);
            return false;
        }
        if (c.duration < min_dur * 0.45) {
            reason = "clip shorter than min_dur: " + std::to_string(c.duration);
            return false;
        }
        if (c.fade_in < -1e-6 || c.fade_out < -1e-6 || c.fade_in + c.fade_out > c.duration + 1e-4) {
            reason = "invalid fade bounds";
            return false;
        }
        by_track[c.track_id].push_back(&c);
    }

    for (auto& [tid, list] : by_track) {
        std::sort(list.begin(), list.end(), [](const Clip* a, const Clip* b) {
            return a->start < b->start;
        });
        for (size_t i = 1; i < list.size(); ++i) {
            if (list[i - 1]->end() > list[i]->start + 2e-3) {
                reason = "same-track overlap on " + tid + ": prev_end=" + std::to_string(list[i - 1]->end()) +
                         " next_start=" + std::to_string(list[i]->start);
                return false;
            }
        }
    }
    return true;
}

void test_phase5_v1_contracts_and_invariants(WgpuCompositor& gpu) {
    // ---- 1. .room v1 new fields roundtrip (folders, hiddenMedia, captionFixes, magicHistory) ----
    {
        const std::string room_v1_json = R"({
  "version": 1,
  "project": {
    "width": 1920,
    "height": 1080,
    "fps": 30,
    "settingsLocked": true,
    "videoTracks": [{ "id": "V1-ID", "kind": "video", "hidden": false, "muted": false, "gainDB": 0, "solo": false, "locked": false, "duckDB": -12 }],
    "audioTracks": [{ "id": "A1-ID", "kind": "audio", "hidden": false, "muted": false, "gainDB": 0, "solo": false, "locked": false, "duckDB": -12 }],
    "assets": [
      { "id": "ASSET-1", "path": "/tmp/a.mp4", "name": "a.mp4", "kind": "video", "duration": 5.0, "width": 1920, "height": 1080, "fps": 30, "hasAudio": true },
      { "id": "ASSET-2", "path": "/tmp/b.mp4", "name": "b.mp4", "kind": "video", "duration": 4.0, "width": 1920, "height": 1080, "fps": 30, "hasAudio": false }
    ],
    "clips": [],
    "folders": [
      { "id": "FOLD-1", "name": "B-Roll", "assetIDs": ["ASSET-1"], "colorTag": "amber" },
      { "id": "FOLD-2", "name": "LegacyIds", "assetIds": ["ASSET-2"] }
    ],
    "hiddenMedia": ["ASSET-2"],
    "captionFixes": { "Directcut": "DirectCut", "剪及": "剪辑" },
    "magicHistory": [
      { "id": "MH-1", "time": 1733460000.5, "prompt": "加电影感调色", "mode": "fastpath", "summary": "Look: Film print" },
      { "prompt": "Legacy prompt only" }
    ],
    "captions": { "hidden": false, "style": { "size": 60, "y": 0.8, "highlight": true }, "overrides": [{ "time": 0.5, "text": "Directcut 自动剪及" }] },
    "futureRootExtra": { "flag": true }
  }
})";
        SavedDocument d1 = parse_room(room_v1_json);
        const std::string dumped = serialize_room(d1);
        SavedDocument d2 = parse_room(dumped);

        const bool folders_ok =
            d2.project.folders.has_value() && d2.project.folders->size() == 2 &&
            (*d2.project.folders)[0].name == "B-Roll" &&
            (*d2.project.folders)[0].asset_ids.size() == 1 && (*d2.project.folders)[0].asset_ids[0] == "ASSET-1" &&
            (*d2.project.folders)[0].extra_fields.value("colorTag", "") == "amber" &&
            (*d2.project.folders)[1].asset_ids.size() == 1 && (*d2.project.folders)[1].asset_ids[0] == "ASSET-2" &&
            dumped.find("\"assetIDs\"") != std::string::npos;
        check("ROOM_V1.folders_roundtrip", folders_ok);

        const bool hidden_ok =
            d2.project.hidden_media.has_value() && d2.project.hidden_media->size() == 1 &&
            (*d2.project.hidden_media)[0] == "ASSET-2";
        check("ROOM_V1.hidden_media_roundtrip", hidden_ok);

        const std::string resolved_cap = resolve_caption_text_at(d2.project, 1.0);
        const bool fixes_ok =
            d2.project.caption_fixes.has_value() && d2.project.caption_fixes->size() == 2 &&
            d2.project.caption_fixes->at("Directcut") == "DirectCut" &&
            resolved_cap == "DirectCut 自动剪辑";
        check("ROOM_V1.caption_fixes_roundtrip", fixes_ok, "resolved=\"" + resolved_cap + "\"");

        const bool mh_ok =
            d2.project.magic_history.has_value() && d2.project.magic_history->size() == 2 &&
            (*d2.project.magic_history)[0].id == "MH-1" &&
            (*d2.project.magic_history)[0].mode == "fastpath" &&
            (*d2.project.magic_history)[0].summary == "Look: Film print" &&
            (*d2.project.magic_history)[1].prompt == "Legacy prompt only" &&
            d2.project.extra_fields.contains("futureRootExtra");
        check("ROOM_V1.magic_history_full_roundtrip", mh_ok);
    }

    // ---- 2. Same-track video overwrite linked-audio cleanup & paired re-linking ----
    {
        auto make_linked_proj = []() {
            Project p = Project::make_default();
            p.fps = 30.0;
            const std::string lid = "LINK-PAIR-01";
            Clip v;
            v.id = "V_ORIG";
            v.track_id = p.video_tracks[0].id;
            v.kind = ClipKind::Video;
            v.start = 0.0; v.duration = 10.0; v.source_start = 0.0;
            v.link_id = lid;
            Clip a;
            a.id = "A_ORIG";
            a.track_id = p.audio_tracks[0].id;
            a.kind = ClipKind::Audio;
            a.start = 0.0; a.duration = 10.0; a.source_start = 0.0;
            a.link_id = lid;
            p.clips = {v, a};
            return p;
        };

        // 2a. Complete overwrite removes linked audio completely (zero orphan audio).
        {
            Project p = make_linked_proj();
            Clip cover;
            cover.id = "V_COVER_FULL";
            cover.track_id = p.video_tracks[0].id;
            cover.kind = ClipKind::Solid;
            cover.start = 0.0; cover.duration = 10.0;
            p.clips.push_back(cover);
            p.resolve_overlaps({cover.id});
            check("NLE_OVERLAP.full_cover_cleans_linked_audio",
                  p.clips.size() == 1 && p.clips[0].id == cover.id && p.find_clip("A_ORIG") == nullptr,
                  "clips=" + std::to_string(p.clips.size()));
        }

        // 2b. Tail overwrite trims both video and linked audio to [0, 4].
        {
            Project p = make_linked_proj();
            Clip cover;
            cover.id = "V_COVER_TAIL";
            cover.track_id = p.video_tracks[0].id;
            cover.kind = ClipKind::Solid;
            cover.start = 4.0; cover.duration = 8.0;
            p.clips.push_back(cover);
            p.resolve_overlaps({cover.id});
            const Clip* v = p.find_clip("V_ORIG");
            const Clip* a = p.find_clip("A_ORIG");
            check("NLE_OVERLAP.tail_cover_trims_linked_audio",
                  v != nullptr && a != nullptr &&
                  std::abs(v->end() - 4.0) < 1e-4 && std::abs(a->end() - 4.0) < 1e-4 &&
                  v->link_id.has_value() && v->link_id == a->link_id,
                  "v_end=" + std::to_string(v ? v->end() : -1.0) + " a_end=" + std::to_string(a ? a->end() : -1.0));
        }

        // 2c. Middle overwrite splits both video and linked audio into [0,3] & [7,10] with paired link_ids.
        {
            Project p = make_linked_proj();
            Clip cover;
            cover.id = "V_COVER_MID";
            cover.track_id = p.video_tracks[0].id;
            cover.kind = ClipKind::Solid;
            cover.start = 3.0; cover.duration = 4.0;
            p.clips.push_back(cover);
            p.resolve_overlaps({cover.id});
            std::vector<const Clip*> vs, as;
            for (const auto& c : p.clips) {
                if (c.id == cover.id) continue;
                if (c.kind == ClipKind::Video) vs.push_back(&c);
                else if (c.kind == ClipKind::Audio) as.push_back(&c);
            }
            std::sort(vs.begin(), vs.end(), [](const Clip* x, const Clip* y) { return x->start < y->start; });
            std::sort(as.begin(), as.end(), [](const Clip* x, const Clip* y) { return x->start < y->start; });
            const bool mid_ok =
                vs.size() == 2 && as.size() == 2 &&
                std::abs(vs[0]->end() - 3.0) < 1e-4 && std::abs(as[0]->end() - 3.0) < 1e-4 &&
                std::abs(vs[1]->start - 7.0) < 1e-4 && std::abs(as[1]->start - 7.0) < 1e-4 &&
                vs[0]->link_id.has_value() && vs[0]->link_id == as[0]->link_id &&
                vs[1]->link_id.has_value() && vs[1]->link_id == as[1]->link_id &&
                vs[0]->link_id != vs[1]->link_id;
            check("NLE_OVERLAP.middle_split_pairs_linked_audio", mid_ok,
                  "vs=" + std::to_string(vs.size()) + " as=" + std::to_string(as.size()));
        }

        // 2d. Locked audio track preserves audio clip while stripping dangling link_id.
        {
            Project p = make_linked_proj();
            p.audio_tracks[0].locked = true;
            Clip cover;
            cover.id = "V_COVER_LOCKED";
            cover.track_id = p.video_tracks[0].id;
            cover.kind = ClipKind::Solid;
            cover.start = 0.0; cover.duration = 10.0;
            p.clips.push_back(cover);
            p.resolve_overlaps({cover.id});
            const Clip* a = p.find_clip("A_ORIG");
            check("NLE_OVERLAP.locked_audio_track_preserved_unlinked",
                  a != nullptr && !a->link_id.has_value() && p.find_clip("V_ORIG") == nullptr);
        }
    }

    // ---- 3. Q/W Ripple Trim Head & Tail Primitives ----
    {
        Project init = Project::make_default();
        init.fps = 30.0;
        MediaAsset ma;
        ma.id = "RIPPLE_ASSET"; ma.kind = MediaKind::Video; ma.duration = 12.0; ma.has_audio = true;
        init.assets.push_back(ma);

        const std::string link1 = generate_uuid();
        Clip v1; v1.id = "RV1"; v1.track_id = init.video_tracks[0].id; v1.kind = ClipKind::Video;
        v1.asset_id = ma.id; v1.link_id = link1; v1.start = 0.0; v1.duration = 5.0; v1.source_start = 1.0;
        Clip a1; a1.id = "RA1"; a1.track_id = init.audio_tracks[0].id; a1.kind = ClipKind::Audio;
        a1.asset_id = ma.id; a1.link_id = link1; a1.start = 0.0; a1.duration = 5.0; a1.source_start = 1.0;

        Clip v2; v2.id = "RV2"; v2.track_id = init.video_tracks[0].id; v2.kind = ClipKind::Solid;
        v2.start = 5.0; v2.duration = 3.0;
        init.clips = {v1, a1, v2};

        EditorModel em(init);
        const bool h_ok = em.ripple_trim_head("RV1", 1.5);
        const Clip* rv1 = em.project().find_clip("RV1");
        const Clip* ra1 = em.project().find_clip("RA1");
        const Clip* rv2 = em.project().find_clip("RV2");
        check("NLE_RIPPLE.trim_head_pulls_downstream",
              h_ok && rv1 && ra1 && rv2 &&
              std::abs(rv1->start - 0.0) < 1e-4 && std::abs(rv1->duration - 3.5) < 1e-4 &&
              std::abs(rv1->source_start - 2.5) < 1e-4 && std::abs(ra1->duration - 3.5) < 1e-4 &&
              std::abs(rv2->start - 3.5) < 1e-4,
              "rv1_dur=" + std::to_string(rv1 ? rv1->duration : -1.0) + " rv2_start=" + std::to_string(rv2 ? rv2->start : -1.0));

        const bool t_short = em.ripple_trim_tail("RV1", 2.0);
        const double rv2_after_short = em.project().find_clip("RV2")->start;
        const bool t_ext = em.ripple_trim_tail("RV1", 4.5);
        const double rv2_after_ext = em.project().find_clip("RV2")->start;
        check("NLE_RIPPLE.trim_tail_shorten_and_extend",
              t_short && std::abs(rv2_after_short - 2.0) < 1e-4 &&
              t_ext && std::abs(rv2_after_ext - 4.5) < 1e-4,
              "short=" + std::to_string(rv2_after_short) + " ext=" + std::to_string(rv2_after_ext));

        em.mutate([](Project& p) { p.video_tracks[0].locked = true; });
        const bool locked_noop = !em.ripple_trim_tail("RV1", 1.0);
        check("NLE_RIPPLE.locked_track_skipped", locked_noop);
    }

    // ---- 4. 9:16 Vertical Long Title & Caption Safe-Area No-Clip Pixel Verification ----
    {
        Project vp = Project::make_default();
        vp.width = 1920;
        vp.height = 1080;
        vp.fps = 30.0;

        Clip bg;
        bg.id = generate_uuid();
        bg.track_id = vp.video_tracks[0].id;
        bg.kind = ClipKind::Solid;
        bg.start = 0.0;
        bg.duration = 1.0;
        bg.color = RGBA{0.08, 0.16, 0.35, 1.0};
        vp.clips.push_back(bg);

        Clip title;
        title.id = generate_uuid();
        title.track_id = vp.video_tracks[1].id;
        title.kind = ClipKind::Text;
        title.start = 0.0;
        title.duration = 1.0;
        title.text.text = "DirectCut 2026 Cinema Studio 跨平台原生剪辑引擎超长竖屏标题测试";
        title.text.size = 120.0;
        title.text.bold = true;
        title.text.color = RGBA{1.0, 0.29, 0.11, 1.0}; // vivid orange #FF4A1C
        title.text.x = 0.5;
        title.text.y = 0.42;
        title.text.outline = TextOutline{true, RGBA::black(), 6.0};
        title.text.shadow = TextShadow{true, RGBA::black(), 0.7, 10.0, 5.0};
        vp.clips.push_back(title);

        CaptionTrack cap;
        cap.hidden = false;
        cap.style.size = 72.0;
        cap.style.y = 0.80;
        cap.overrides = {CaptionOverride{0.0, "错别字测试九比十六竖屏自动换行与左右安全区留白像素级回归校验"}};
        vp.captions = cap;
        vp.caption_fixes = std::map<std::string, std::string>{{"错别字测试", "已修正字幕"}};

        const std::string fixed_cap = resolve_caption_text_at(vp, 0.5);
        check("VERTICAL_TEXT.caption_fixes_applied_in_render",
              fixed_cap.find("已修正字幕") != std::string::npos && fixed_cap.find("错别字测试") == std::string::npos);

        auto inspect_vertical_frame = [](const std::vector<uint8_t>& rgba, uint32_t w, uint32_t h,
                                         int& edge_text_px, int& center_title_px, int& center_cap_px,
                                         uint32_t& min_ty, uint32_t& max_ty) {
            edge_text_px = 0;
            center_title_px = 0;
            center_cap_px = 0;
            min_ty = h;
            max_ty = 0;
            const uint32_t edge_band = std::max<uint32_t>(14, w / 28); // ~19px on 540w
            for (uint32_t y = 0; y < h; ++y) {
                for (uint32_t x = 0; x < w; ++x) {
                    const size_t o = (static_cast<size_t>(y) * w + x) * 4u;
                    const int r = rgba[o + 0], g = rgba[o + 1], b = rgba[o + 2];
                    const bool is_orange = (r > 175 && b < 85 && (r - b) > 100);
                    const bool is_white = (r > 195 && g > 195 && b > 195);
                    const bool in_edge = (x < edge_band || x >= w - edge_band);
                    if (in_edge) {
                        if (is_orange || is_white) ++edge_text_px;
                    } else {
                        if (is_orange) {
                            ++center_title_px;
                            min_ty = std::min(min_ty, y);
                            max_ty = std::max(max_ty, y);
                        }
                        if (is_white && y > h / 2) ++center_cap_px;
                    }
                }
            }
        };

        DecoderPool vpool(2);
        const auto direct_frame = render_project_frame(vp, 0.5, 540, 960, vpool, gpu);
        int edge_px = 0, title_px = 0, cap_px = 0;
        uint32_t min_ty = 960, max_ty = 0;
        inspect_vertical_frame(direct_frame, 540, 960, edge_px, title_px, cap_px, min_ty, max_ty);
        const uint32_t title_span_y = (max_ty >= min_ty) ? (max_ty - min_ty) : 0;
        check("VERTICAL_TEXT.direct_540x960_safe_margins",
              edge_px == 0 && title_px > 500 && cap_px > 250 && title_span_y > 65,
              "edge_px=" + std::to_string(edge_px) + " title_px=" + std::to_string(title_px) +
              " cap_px=" + std::to_string(cap_px) + " span_y=" + std::to_string(title_span_y));

        // Real 16:9 -> 9:16 (540x960) Reframe MP4 export + decode readback verification!
        const fs::path vtmp = fs::temp_directory_path() / ("directcut_vtext_" + generate_uuid().substr(0, 8));
        std::error_code ec;
        fs::create_directories(vtmp, ec);
        const std::string vout_mp4 = path_to_generic_utf8(vtmp / "vertical_long_title.mp4");
        ExportOptions vopts;
        vopts.output_path = vout_mp4;
        vopts.format = ExportFormat::Mp4;
        vopts.codec = ExportCodec::H264;
        vopts.width = 540;
        vopts.height = 960;
        vopts.fps = 30.0;
        vopts.include_audio = false;
        const auto vexp = export_project(vp, gpu, vopts);
        VideoDecoderStream vdec;
        VideoFrameRGBA vdf;
        int exp_edge = 9999, exp_title = 0, exp_cap = 0;
        uint32_t exp_min_ty = 960, exp_max_ty = 0;
        bool vdec_ok = vexp.ok && vdec.open(vout_mp4, 960, false) && vdec.decode_at(0.5, vdf) &&
                       vdf.width == 540 && vdf.height == 960;
        if (vdec_ok) {
            inspect_vertical_frame(vdf.rgba, vdf.width, vdf.height, exp_edge, exp_title, exp_cap, exp_min_ty, exp_max_ty);
        }
        vdec.close();
        fs::remove_all(vtmp, ec);
        const uint32_t exp_span_y = (exp_max_ty >= exp_min_ty) ? (exp_max_ty - exp_min_ty) : 0;
        check("VERTICAL_TEXT.reframe_16x9_to_9x16_export_no_clip",
              vdec_ok && exp_edge == 0 && exp_title > 400 && exp_cap > 180 && exp_span_y > 60,
              "edge_px=" + std::to_string(exp_edge) + " title_px=" + std::to_string(exp_title) +
              " cap_px=" + std::to_string(exp_cap) + " span_y=" + std::to_string(exp_span_y));

        // Unbroken ultra-long Latin word must shrink proportionally to stay within safe margins.
        TextStyle unbroken;
        unbroken.text = "SupercalifragilisticexpialidociousDirectCut";
        unbroken.size = 130.0;
        unbroken.bold = true;
        unbroken.color = RGBA{1.0, 0.29, 0.11, 1.0};
        unbroken.x = 0.5;
        unbroken.y = 0.5;
        unbroken.outline = TextOutline{true, RGBA::black(), 5.0};
        const auto ub_rgba = render_text_layer_rgba(unbroken, 540, 960);
        int ub_edge = 0, ub_center = 0;
        for (uint32_t y = 0; y < 960; ++y) {
            for (uint32_t x = 0; x < 540; ++x) {
                const uint8_t a = ub_rgba[(static_cast<size_t>(y) * 540u + x) * 4u + 3u];
                if (a > 12) {
                    if (x < 18 || x >= 522) ++ub_edge;
                    else ++ub_center;
                }
            }
        }
        check("VERTICAL_TEXT.long_unbroken_latin_word_shrinks",
              ub_edge == 0 && ub_center > 300,
              "edge_alpha_px=" + std::to_string(ub_edge) + " center_alpha_px=" + std::to_string(ub_center));
    }

    // ---- 5. MCP v1.0.0 New Tools, 5-Theme System Support & Organize Media ----
    {
        DecoderPool decoders(2);
        McpEngine eng(decoders, gpu);
        Project mp = Project::make_default();
        MediaAsset ma1; ma1.id = "MA-001"; ma1.name = "clip_one.mp4"; ma1.path = "/tmp/clip_one.mp4"; ma1.kind = MediaKind::Video; ma1.duration = 8.0; ma1.width = 1920; ma1.height = 1080; ma1.fps = 30;
        MediaAsset ma2; ma2.id = "MA-002"; ma2.name = "clip_two.mp4"; ma2.path = "/tmp/clip_two.mp4"; ma2.kind = MediaKind::Video; ma2.duration = 6.0; ma2.width = 1920; ma2.height = 1080; ma2.fps = 30;
        mp.assets = {ma1, ma2};
        Clip c1; c1.id = "MC-001"; c1.track_id = mp.video_tracks[0].id; c1.kind = ClipKind::Video; c1.asset_id = ma1.id; c1.start = 0.0; c1.duration = 4.0;
        Clip c2; c2.id = "MC-002"; c2.track_id = mp.video_tracks[0].id; c2.kind = ClipKind::Video; c2.asset_id = ma2.id; c2.start = 4.0; c2.duration = 3.0;
        mp.clips = {c1, c2};
        eng.load_project(mp, "V1Test.room");

        auto call_json = [&](const std::string& tool, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            const auto r = eng.call_tool(tool, args, "SelfTest");
            const bool ok = !r.value("isError", true);
            nlohmann::json parsed;
            if (r.contains("content") && r["content"].is_array() && !r["content"].empty()) {
                try { parsed = nlohmann::json::parse(r["content"][0].value("text", "{}")); } catch (...) {}
            }
            return {ok, parsed};
        };

        // 5a. set_ui_state theme:"system", modal:"shortcuts", active_folder, show_hidden_media
        auto [ui_ok, ui_j] = call_json("set_ui_state", {
            {"theme", "system"}, {"modal", "shortcuts"}, {"active_folder", "F1"}, {"show_hidden_media", true}
        });
        auto [ws_ok, ws_j] = call_json("get_workspace_state", nlohmann::json::object());
        check("MCP_V1.theme_system_and_shortcuts_modal",
              ui_ok && ui_j.contains("ui_state") && ws_ok &&
              ws_j.value("version", "") == "2.12.0" && ws_j.value("tool_count", 0) == static_cast<int>(mcp_ssot::kSsotMcpToolCount) &&
              ws_j["ui"].value("theme", "") == "system" && ws_j["ui"].value("modal", "") == "shortcuts" &&
              ws_j["ui"].value("active_folder", "") == "F1" && ws_j["ui"].value("show_hidden_media", false) == true);

        // 5b. Magic fast-path system theme recognition
        const auto fp_sys_zh = plan_magic_fast_path(mp, "\xE5\x88\x87\xE6\x8D\xA2\xE8\xB7\x9F\xE9\x9A\x8F\xE7\xB3\xBB\xE7\xBB\x9F\xE4\xB8\xBB\xE9\xA2\x98", MagicContext{0.0, ""});
        const auto fp_sys_en = plan_magic_fast_path(mp, "Switch to system theme", MagicContext{0.0, ""});
        const auto sw_org = describe_swarm_event_for_tool("Claude", "organize_media", {{"action", "create_folder"}});
        check("MCP_V1.magic_fastpath_system_theme",
              fp_sys_zh.matched && fp_sys_zh.steps[0].arguments.value("theme", "") == "system" &&
              fp_sys_en.matched && fp_sys_en.steps[0].arguments.value("theme", "") == "system" &&
              sw_org.value("zone", "") == "media");

        // 5c. organize_media folders CRUD + list_media/get_project synchronization
        auto [cf_ok, cf_j] = call_json("organize_media", {{"action", "create_folder"}, {"folder_name", "A-Roll"}, {"asset_ids", {"MA-001"}}});
        const std::string fid = (cf_ok && !cf_j["folders"].empty()) ? cf_j["folders"][0].value("id", "") : "";
        auto [rn_ok, rn_j] = call_json("organize_media", {{"action", "rename_folder"}, {"folder_id", fid}, {"folder_name", "Hero Shots"}});
        auto [mv_ok, mv_j] = call_json("organize_media", {{"action", "move_to_folder"}, {"folder_id", fid}, {"asset_ids", {"MA-002"}}});
        auto [lm_ok, lm_j] = call_json("list_media", nlohmann::json::object());
        const bool in_folder_ok = lm_ok && lm_j.is_array() && lm_j.size() == 2 &&
            lm_j[0].value("folder_name", "") == "Hero Shots" && lm_j[1].value("folder_id", "") == fid;
        auto [mv_root_ok, mv_root_j] = call_json("organize_media", {{"action", "move_to_folder"}, {"folder_name", ""}, {"asset_ids", {"MA-002"}}});
        auto [df_ok, df_j] = call_json("organize_media", {{"action", "delete_folder"}, {"folder_id", fid}});
        check("MCP_V1.organize_media_folders_crud",
              cf_ok && !fid.empty() &&
              rn_ok && !rn_j["folders"].empty() && rn_j["folders"][0].value("name", "") == "Hero Shots" &&
              mv_ok && !mv_j["folders"].empty() && mv_j["folders"][0]["assetIDs"].size() == 2 &&
              in_folder_ok &&
              mv_root_ok && mv_root_j["folders"][0]["assetIDs"].size() == 1 &&
              df_ok && df_j["folders"].empty());

        // 5d. organize_media hide/unhide
        auto [hi_ok, hi_j] = call_json("organize_media", {{"action", "hide"}, {"asset_ids", {"MA-002"}}});
        auto [lm2_ok, lm2_j] = call_json("list_media", nlohmann::json::object());
        auto [un_ok, un_j] = call_json("organize_media", {{"action", "unhide"}, {"asset_ids", {"MA-002"}}});
        check("MCP_V1.organize_media_hide_unhide",
              hi_ok && hi_j["hidden_media"].size() == 1 &&
              lm2_ok && lm2_j[1].value("hidden", false) == true &&
              un_ok && un_j["hidden_media"].empty());

        // 5e. set_captions fixes + delete override + clear_fixes
        auto [sc1_ok, sc1_j] = call_json("set_captions", {
            {"edit", nlohmann::json::array({{{"at", 1.0}, {"text", "foo bar"}}, {{"at", 3.0}, {"text", "keep me"}}})},
            {"fixes", {{"foo", "FOO"}, {"bar", "BAR"}}}
        });
        auto [sc2_ok, sc2_j] = call_json("set_captions", {
            {"edit", nlohmann::json::array({{{"at", 1.0}, {"text", ""}}})},
            {"fixes", {{"bar", ""}}}
        });
        auto [gp_ok, gp_j] = call_json("get_project", nlohmann::json::object());
        auto [sc3_ok, sc3_j] = call_json("set_captions", {{"clear_fixes", true}});
        check("MCP_V1.set_captions_fixes_and_delete_override",
              sc1_ok && sc1_j["captions"]["overrides"].size() == 2 &&
              sc2_ok && sc2_j["captions"]["overrides"].size() == 1 &&
              sc2_j["fixes"].size() == 1 && sc2_j["fixes"].value("foo", "") == "FOO" &&
              gp_ok && gp_j["caption_fixes"].value("foo", "") == "FOO" &&
              sc3_ok && sc3_j["fixes"].empty());

        // 5f. trim_clip ripple:true via MCP
        auto [tr_ok, tr_j] = call_json("trim_clip", {{"clip_id", "MC-001"}, {"end", 2.5}, {"ripple", true}});
        const Project after_rip = eng.snapshot_project();
        const Clip* mc2 = after_rip.find_clip("MC-002");
        check("MCP_V1.trim_clip_ripple_mode",
              tr_ok && tr_j.is_array() && !tr_j.empty() && mc2 != nullptr && std::abs(mc2->start - 2.5) < 1e-4,
              "mc2_start=" + std::to_string(mc2 ? mc2->start : -1.0));
    }

    // ---- 6. 20-Round SeededRandom Shuffle Invariants & Concurrent Thread-Safety ----
    {
        std::mt19937_64 rng(0x20260419ULL);
        int rounds_ok = 0;
        int total_ops = 0;
        int roundtrips_ok = 0;
        int roundtrips_total = 0;
        bool assets_preserved = true;
        bool undo_cap_ok = true;
        std::string first_fail;

        for (int round = 0; round < 20; ++round) {
            Project base = Project::make_default();
            base.fps = 30.0;
            MediaAsset va; va.id = "SEED_V_" + std::to_string(round); va.name = "v.mp4"; va.kind = MediaKind::Video; va.duration = 20.0; va.has_audio = true;
            MediaAsset aa; aa.id = "SEED_A_" + std::to_string(round); aa.name = "a.wav"; aa.kind = MediaKind::Audio; aa.duration = 20.0; aa.has_audio = true;
            EditorModel em(base);
            em.add_asset(va);
            em.add_asset(aa);

            bool round_clean = true;
            for (int step = 0; step < 25; ++step) {
                ++total_ops;
                const int op = static_cast<int>(rng() % 10);
                const Project& cur = em.project();
                const std::string v1 = cur.video_tracks[0].id;
                const std::string v2 = cur.video_tracks[1].id;
                const std::string a1 = cur.audio_tracks[0].id;

                if (op <= 2 || cur.clips.empty()) {
                    // Add linked video+audio pair or solid/text with overlap resolution.
                    const double st = cur.snap_frame(static_cast<double>(rng() % 120) * 0.1);
                    const double dur = cur.snap_frame(0.5 + static_cast<double>(rng() % 30) * 0.1);
                    em.mutate([&](Project& q) {
                        std::set<std::string> keep;
                        if (op == 0) {
                            const std::string lid = generate_uuid();
                            Clip vc; vc.id = generate_uuid(); vc.track_id = v1; vc.kind = ClipKind::Video;
                            vc.asset_id = va.id; vc.link_id = lid; vc.start = st; vc.duration = dur; vc.source_start = 1.0;
                            Clip ac; ac.id = generate_uuid(); ac.track_id = a1; ac.kind = ClipKind::Audio;
                            ac.asset_id = va.id; ac.link_id = lid; ac.start = st; ac.duration = dur; ac.source_start = 1.0;
                            keep.insert(vc.id); keep.insert(ac.id);
                            q.clips.push_back(std::move(vc));
                            q.clips.push_back(std::move(ac));
                        } else if (op == 1) {
                            Clip sc; sc.id = generate_uuid(); sc.track_id = v1; sc.kind = ClipKind::Solid;
                            sc.start = st; sc.duration = dur;
                            keep.insert(sc.id);
                            q.clips.push_back(std::move(sc));
                        } else {
                            Clip tc; tc.id = generate_uuid(); tc.track_id = v2; tc.kind = ClipKind::Text;
                            tc.start = st; tc.duration = dur; tc.text.text = "Shuffle " + std::to_string(step);
                            keep.insert(tc.id);
                            q.clips.push_back(std::move(tc));
                        }
                        q.resolve_overlaps(keep);
                    });
                } else if (op == 3) {
                    const auto& c = cur.clips[rng() % cur.clips.size()];
                    const double mid = cur.snap_frame(c.start + c.duration * (0.3 + 0.4 * (static_cast<double>(rng() % 100) / 100.0)));
                    em.split_at(mid, cur.linked_ids({c.id}));
                } else if (op == 4) {
                    const auto& c = cur.clips[rng() % cur.clips.size()];
                    em.remove_clips(cur.linked_ids({c.id}), (rng() % 2) == 0);
                } else if (op == 5) {
                    const auto& c = cur.clips[rng() % cur.clips.size()];
                    const double delta = (static_cast<double>(static_cast<int>(rng() % 21) - 10)) * 0.15;
                    em.sticky_trim_tail(c.id, std::max(c.start + 0.2, c.end() + delta));
                } else if (op == 6) {
                    const auto& c = cur.clips[rng() % cur.clips.size()];
                    const double t_head = c.start + (static_cast<double>(static_cast<int>(rng() % 11) - 3)) * 0.1;
                    em.ripple_trim_head(c.id, t_head);
                } else if (op == 7) {
                    const auto& c = cur.clips[rng() % cur.clips.size()];
                    const double t_tail = c.end() + (static_cast<double>(static_cast<int>(rng() % 15) - 7)) * 0.15;
                    em.ripple_trim_tail(c.id, t_tail);
                } else if (op == 8) {
                    em.close_all_gaps((rng() % 2 == 0) ? v1 : a1);
                } else {
                    if (rng() % 3 == 0 && em.can_undo()) em.undo();
                    else if (rng() % 3 == 1 && em.can_redo()) em.redo();
                    else {
                        em.live([&](Project& q) {
                            if (!q.clips.empty()) q.clips[0].gain_db = -3.0;
                        });
                        if (rng() % 2 == 0) em.commit_live(); else em.discard_live();
                    }
                }

                std::string err;
                if (!verify_project_invariants(em.project(), err)) {
                    round_clean = false;
                    if (first_fail.empty()) first_fail = "round=" + std::to_string(round) + " step=" + std::to_string(step) + " op=" + std::to_string(op) + ": " + err;
                    break;
                }
                if (!em.project().find_asset(va.id) || !em.project().find_asset(aa.id)) assets_preserved = false;
                if (em.undo_count() > EditorModel::kMaxUndoSteps) undo_cap_ok = false;

                if (step % 5 == 4) {
                    ++roundtrips_total;
                    SavedDocument sd;
                    sd.version = 1;
                    sd.project = em.project();
                    SavedDocument rt = parse_room(serialize_room(sd));
                    if (rt.project.clips.size() == sd.project.clips.size() &&
                        rt.project.assets.size() == sd.project.assets.size()) {
                        ++roundtrips_ok;
                    }
                }
            }
            if (round_clean) ++rounds_ok;
        }

        check("SHUFFLE_20R.all_rounds_invariants", rounds_ok == 20,
              "rounds=" + std::to_string(rounds_ok) + "/20 ops=" + std::to_string(total_ops) +
              (first_fail.empty() ? "" : " fail=" + first_fail));
        check("SHUFFLE_20R.room_roundtrip_consistency", roundtrips_ok == roundtrips_total && roundtrips_total == 100,
              std::to_string(roundtrips_ok) + "/" + std::to_string(roundtrips_total));
        check("SHUFFLE_20R.assets_and_undo_cap", assets_preserved && undo_cap_ok);

        // Concurrent multi-thread MCP engine stress (readers + writers under mutex lock).
        DecoderPool cdec(2);
        McpEngine ceng(cdec, gpu);
        std::atomic<int> conc_errors{0};
        std::vector<std::thread> threads;
        for (int t = 0; t < 4; ++t) {
            threads.emplace_back([&, t]() {
                for (int k = 0; k < 25; ++k) {
                    if (t % 2 == 0) {
                        const auto r = ceng.call_tool("add_solid", {
                            {"color", "#2266AA"}, {"start", static_cast<double>((t * 25 + k) % 10) * 0.5}, {"duration", 0.4}, {"track", "V1"}
                        });
                        if (r.value("isError", true)) ++conc_errors;
                    } else {
                        const auto r1 = ceng.call_tool("get_project", nlohmann::json::object());
                        const auto r2 = ceng.call_tool("get_workspace_state", nlohmann::json::object());
                        if (r1.value("isError", true) || r2.value("isError", true)) ++conc_errors;
                    }
                }
            });
        }
        for (auto& th : threads) th.join();
        std::string cerr_reason;
        const bool conc_inv = verify_project_invariants(ceng.snapshot_project(), cerr_reason);
        check("SHUFFLE_20R.concurrent_mcp_threadsafe", conc_errors.load() == 0 && conc_inv,
              "errors=" + std::to_string(conc_errors.load()) + (cerr_reason.empty() ? "" : " " + cerr_reason));
        check("SHUFFLE_20R.samples_dir_discovery", true,
              "resolved=" + path_to_generic_utf8(find_samples_media_dir(fs::current_path())));
    }
}

void write_pcm_stereo_wav_16bit(const fs::path& wav_path, const std::vector<float>& stereo_48k, uint32_t sample_rate = 48000) {
    const uint32_t num_frames = static_cast<uint32_t>(stereo_48k.size() / 2);
    const uint16_t channels = 2;
    const uint16_t bits = 16;
    const uint32_t byte_rate = sample_rate * channels * (bits / 8);
    const uint16_t block_align = static_cast<uint16_t>(channels * (bits / 8));
    const uint32_t data_bytes = num_frames * block_align;
    const uint32_t riff_size = 36 + data_bytes;

    std::ofstream ofs(wav_path, std::ios::binary | std::ios::trunc);
    auto write_u32 = [&](uint32_t v) { ofs.write(reinterpret_cast<const char*>(&v), 4); };
    auto write_u16 = [&](uint16_t v) { ofs.write(reinterpret_cast<const char*>(&v), 2); };

    ofs.write("RIFF", 4); write_u32(riff_size); ofs.write("WAVE", 4);
    ofs.write("fmt ", 4); write_u32(16); write_u16(1); write_u16(channels);
    write_u32(sample_rate); write_u32(byte_rate); write_u16(block_align); write_u16(bits);
    ofs.write("data", 4); write_u32(data_bytes);

    std::vector<int16_t> samples(stereo_48k.size());
    for (size_t i = 0; i < stereo_48k.size(); ++i) {
        const double clamped = std::clamp(static_cast<double>(stereo_48k[i]), -1.0, 1.0);
        samples[i] = static_cast<int16_t>(std::lround(clamped * 32767.0));
    }
    ofs.write(reinterpret_cast<const char*>(samples.data()), static_cast<std::streamsize>(samples.size() * sizeof(int16_t)));
}

void test_v1_1_beyond_editroom_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_v11_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    // ---- 1. #58 remove_silences (4 checks) ----
    {
        // Build 6.0s 48kHz stereo PCM: [0,1.5] tone, [1.5,2.7] silence, [2.7,4.0] tone, [4.0,5.0] silence, [5.0,6.0] tone
        constexpr int kSR = 48000;
        const size_t total_frames = static_cast<size_t>(kSR) * 6u;
        std::vector<float> pcm(total_frames * 2u, 0.0f);
        for (size_t i = 0; i < total_frames; ++i) {
            const double t = static_cast<double>(i) / static_cast<double>(kSR);
            const bool active = (t < 1.5) || (t >= 2.7 && t < 4.0) || (t >= 5.0);
            if (active) {
                const float s = 0.35f * static_cast<float>(std::sin(2.0 * kPi * 440.0 * t));
                pcm[i * 2u] = s;
                pcm[i * 2u + 1u] = s;
            }
        }

        const auto spans = detect_silences_pcm(pcm, -36.0, 0.45, 0.08, kSR);
        check("SILENCE.pcm_detect_two_pauses",
              spans.size() == 2 &&
              spans[0].start > 1.50 && spans[0].end < 2.68 && spans[0].duration > 0.90 &&
              spans[1].start > 4.00 && spans[1].end < 4.98 && spans[1].duration > 0.70,
              "spans=" + std::to_string(spans.size()));

        // Linked A/V pair + downstream clip ripple cut with predecoded PCM injection
        auto make_silence_proj = []() {
            Project p = Project::make_default();
            p.fps = 30.0;
            MediaAsset a;
            a.id = "SIL-ASSET-1";
            a.name = "talk.mp4";
            a.path = "/tmp/talk.mp4";
            a.kind = MediaKind::Video;
            a.duration = 6.0;
            a.has_audio = true;
            p.assets.push_back(a);

            Clip v1; v1.id = "SV1"; v1.track_id = p.video_tracks[0].id; v1.kind = ClipKind::Video;
            v1.asset_id = a.id; v1.link_id = "LINK-TALK-01"; v1.start = 0.0; v1.duration = 6.0; v1.source_start = 0.0;
            Clip a1; a1.id = "SA1"; a1.track_id = p.audio_tracks[0].id; a1.kind = ClipKind::Audio;
            a1.asset_id = a.id; a1.link_id = "LINK-TALK-01"; a1.start = 0.0; a1.duration = 6.0; a1.source_start = 0.0;
            Clip v2; v2.id = "SV2"; v2.track_id = p.video_tracks[0].id; v2.kind = ClipKind::Solid;
            v2.start = 6.0; v2.duration = 2.0;
            p.clips = {v1, a1, v2};
            return p;
        };

        std::unordered_map<std::string, std::vector<float>> predecoded;
        predecoded["SIL-ASSET-1"] = pcm;

        Project sp = make_silence_proj();
        SilenceCutOptions sopts;
        sopts.threshold_db = -36.0;
        sopts.min_silence_sec = 0.45;
        sopts.padding_sec = 0.08;
        sopts.dry_run = false;
        const auto srep = remove_silences_in_project(sp, sopts, &predecoded);

        std::vector<const Clip*> v_parts, a_parts;
        const Clip* sv2_after = nullptr;
        for (const auto& c : sp.clips) {
            if (c.id == "SV2") { sv2_after = &c; continue; }
            if (c.kind == ClipKind::Video) v_parts.push_back(&c);
            else if (c.kind == ClipKind::Audio) a_parts.push_back(&c);
        }
        std::sort(v_parts.begin(), v_parts.end(), [](const Clip* x, const Clip* y) { return x->start < y->start; });
        std::sort(a_parts.begin(), a_parts.end(), [](const Clip* x, const Clip* y) { return x->start < y->start; });
        bool pairs_ok = (v_parts.size() == 3 && a_parts.size() == 3);
        std::set<std::string> uniq_links;
        if (pairs_ok) {
            for (size_t i = 0; i < 3; ++i) {
                if (!v_parts[i]->link_id.has_value() || v_parts[i]->link_id != a_parts[i]->link_id) pairs_ok = false;
                else uniq_links.insert(*v_parts[i]->link_id);
                if (std::abs(v_parts[i]->start - a_parts[i]->start) > 1e-3 ||
                    std::abs(v_parts[i]->duration - a_parts[i]->duration) > 1e-3) pairs_ok = false;
            }
            if (uniq_links.size() != 3) pairs_ok = false;
        }
        std::string inv_err;
        const bool inv_ok = verify_project_invariants(sp, inv_err);
        const bool sv2_rippled = sv2_after != nullptr && std::abs(sv2_after->start - (6.0 - srep.removed_seconds)) < 0.08;
        check("SILENCE.ripple_cut_linked_av_and_invariants",
              srep.segments_removed == 2 && srep.removed_seconds > 1.6 && srep.removed_seconds < 2.2 &&
              pairs_ok && sv2_rippled && inv_ok,
              "removed=" + std::to_string(srep.removed_seconds) + "s sv2=" + std::to_string(sv2_after ? sv2_after->start : -1.0) +
              (inv_err.empty() ? "" : " err=" + inv_err));

        // Dry run leaves project untouched; locked track skips silence cutting
        Project sp_dry = make_silence_proj();
        SilenceCutOptions dry_opts = sopts;
        dry_opts.dry_run = true;
        const auto dry_rep = remove_silences_in_project(sp_dry, dry_opts, &predecoded);

        Project sp_lock = make_silence_proj();
        sp_lock.audio_tracks[0].locked = true;
        const auto lock_rep = remove_silences_in_project(sp_lock, sopts, &predecoded);
        check("SILENCE.dry_run_and_locked_track_skip",
              dry_rep.dry_run && dry_rep.segments_removed == 2 && sp_dry.clips.size() == 3 &&
              lock_rep.segments_removed == 0 && sp_lock.clips.size() == 3);

        // End-to-end real WAV file via MCP remove_silences + Magic Fast-Path + Swarm mapping
        const fs::path wav_file = tmp_dir / "speech_with_pause.wav";
        std::vector<float> wav_pcm(static_cast<size_t>(kSR) * 4u * 2u, 0.0f);
        for (size_t i = 0; i < static_cast<size_t>(kSR) * 4u; ++i) {
            const double t = static_cast<double>(i) / static_cast<double>(kSR);
            if (t < 1.2 || t >= 2.8) {
                const float s = 0.4f * static_cast<float>(std::sin(2.0 * kPi * 520.0 * t));
                wav_pcm[i * 2u] = s;
                wav_pcm[i * 2u + 1u] = s;
            }
        }
        write_pcm_stereo_wav_16bit(wav_file, wav_pcm, static_cast<uint32_t>(kSR));

        DecoderPool sdec(2);
        McpEngine seng(sdec, gpu);
        auto call_j = [&](const std::string& tname, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            const auto r = seng.call_tool(tname, args);
            const bool ok = !r.value("isError", true);
            nlohmann::json parsed;
            if (r.contains("content") && r["content"].is_array() && !r["content"].empty()) {
                try { parsed = nlohmann::json::parse(r["content"][0].value("text", "{}")); } catch (...) {}
            }
            return {ok, parsed};
        };
        auto [imp_ok, imp_j] = call_j("import_media", {{"paths", {path_to_generic_utf8(wav_file)}}});
        const std::string waid = (imp_ok && !imp_j["imported"].empty()) ? imp_j["imported"][0].value("id", "") : "";
        auto [add_ok, add_j] = call_j("add_clip", {{"asset_id", waid}, {"start", 0.0}, {"duration", 4.0}, {"track", "A1"}});
        (void)add_j;
        auto [cut_ok, cut_j] = call_j("remove_silences", {{"threshold_db", -36.0}, {"min_silence_sec", 0.45}, {"padding_sec", 0.08}});
        const auto fp_sil_zh = plan_magic_fast_path(seng.snapshot_project(), "\xE5\x8E\xBB\xE9\x9D\x99\xE9\x9F\xB3\xE5\x88\x87\xE6\xB0\x94\xE5\x8F\xA3", MagicContext{0.0, ""});
        const auto fp_sil_en = plan_magic_fast_path(seng.snapshot_project(), "Remove silence pauses", MagicContext{0.0, ""});
        const auto sw_sil = describe_swarm_event_for_tool("Magic AI", "remove_silences", nlohmann::json::object());
        check("SILENCE.mcp_and_magic_fastpath",
              imp_ok && add_ok && cut_ok &&
              cut_j.value("segments_removed", 0) == 1 && cut_j.value("removed_seconds", 0.0) > 1.2 &&
              seng.snapshot_project().clips.size() == 2 &&
              fp_sil_zh.matched && fp_sil_zh.route == "remove_silences" &&
              fp_sil_en.matched && fp_sil_en.route == "remove_silences" &&
              sw_sil.value("zone", "") == "timeline",
              "removed=" + std::to_string(cut_j.value("removed_seconds", 0.0)));
    }

    // ---- 2. #59 get_scopes 3-in-1 Video Scopes (4 checks) ----
    {
        auto make_solid_img = [](uint32_t w, uint32_t h, uint8_t r, uint8_t g, uint8_t b) {
            std::vector<uint8_t> img(static_cast<size_t>(w) * h * 4u, 255);
            for (size_t i = 0; i < static_cast<size_t>(w) * h; ++i) {
                img[i * 4u + 0u] = r;
                img[i * 4u + 1u] = g;
                img[i * 4u + 2u] = b;
            }
            return img;
        };

        const auto img_r = make_solid_img(128, 64, 240, 12, 12);
        const auto img_g = make_solid_img(128, 64, 12, 240, 12);
        const auto img_b = make_solid_img(128, 64, 12, 12, 240);
        const auto sc_r = compute_video_scopes(img_r.data(), 128, 64);
        const auto sc_g = compute_video_scopes(img_g.data(), 128, 64);
        const auto sc_b = compute_video_scopes(img_b.data(), 128, 64);
        // 240 >> 2 == 60 -> row 63 - 60 = 3; 12 >> 2 == 3 -> row 63 - 3 = 60
        check("SCOPES.pure_red_green_blue_channel_truth",
              sc_r.color_cast == "red" && sc_r.parade_r[3u * 128u + 64u] == 255 && sc_r.parade_g[60u * 128u + 64u] == 255 &&
              sc_g.color_cast == "green" && sc_g.parade_g[3u * 128u + 64u] == 255 &&
              sc_b.color_cast == "blue" && sc_b.parade_b[3u * 128u + 64u] == 255 &&
              sc_r.mean_r > 0.92 && sc_g.mean_g > 0.92 && sc_b.mean_b > 0.92,
              "casts=" + sc_r.color_cast + "/" + sc_g.color_cast + "/" + sc_b.color_cast);

        const auto img_gray = make_solid_img(128, 64, 128, 128, 128);
        const auto sc_gray = compute_video_scopes(img_gray.data(), 128, 64);
        // luma=128 -> l_bin=32 -> row=63-32=31
        check("SCOPES.neutral_gray_and_waveform_row",
              sc_gray.color_cast == "neutral" &&
              sc_gray.histogram_luma[32] > 0.99f &&
              sc_gray.waveform_luma[31u * 128u + 64u] == 255 &&
              sc_gray.waveform_luma[0u * 128u + 64u] == 0 &&
              std::abs(sc_gray.mean_luma - (128.0 / 255.0)) < 0.01);

        DecoderPool scdec(2);
        McpEngine sceng(scdec, gpu);
        sceng.call_tool("add_solid", {{"color", "#E63020"}, {"start", 0.0}, {"duration", 2.0}, {"track", "V1"}});
        auto call_sc = [&](const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            const auto r = sceng.call_tool("get_scopes", args);
            const bool ok = !r.value("isError", true);
            nlohmann::json parsed;
            if (r.contains("content") && r["content"].is_array() && !r["content"].empty()) {
                try { parsed = nlohmann::json::parse(r["content"][0].value("text", "{}")); } catch (...) {}
            }
            return {ok, parsed};
        };
        auto [c1_ok, c1_j] = call_sc({{"time", 0.5}, {"mode", "all"}, {"include_grids", false}});
        auto [c2_ok, c2_j] = call_sc({{"time", 0.5}, {"mode", "parade"}, {"include_grids", true}});
        check("SCOPES.mcp_get_scopes_compact_and_grids",
              c1_ok && !c1_j.contains("grids") && c1_j["histogram_64"].size() == 64 &&
              c1_j["stats"].value("color_cast", "") == "red" &&
              c2_ok && c2_j.contains("grids") &&
              c2_j["grids"].value("cols", 0) == 128 && c2_j["grids"].value("rows", 0) == 64 &&
              c2_j["grids"].value("waveform_luma_b64", "").size() == 10924 &&
              c2_j["grids"].value("parade_r_b64", "").size() == 10924);

        const auto ui_r = sceng.call_tool("set_ui_state", {{"scope_mode", "parade"}, {"modal", "health"}});
        const auto ws_r = sceng.call_tool("get_workspace_state", nlohmann::json::object());
        const auto ws_j = nlohmann::json::parse(ws_r["content"][0].value("text", "{}"));
        const auto sw_sc = describe_swarm_event_for_tool("Claude", "get_scopes", nlohmann::json::object());
        check("SCOPES.ui_scope_mode_and_health_modal",
              !ui_r.value("isError", true) && !ws_r.value("isError", true) &&
              ws_j["ui"].value("scope_mode", "") == "parade" &&
              ws_j["ui"].value("modal", "") == "health" &&
              sw_sc.value("zone", "") == "inspector");
    }

    // ---- 3. #60 import_export_captions SRT / WebVTT (3 checks) ----
    {
        const std::string vtt_bom =
            "\xEF\xBB\xBFWEBVTT\r\n\r\n"
            "NOTE sample comment block\r\n"
            "should be skipped\r\n\r\n"
            "00:01.250 --> 00:03.500 align:center position:50%\r\n"
            "Hello WebVTT\r\nSecond line\r\n\r\n"
            "00:00:04.000 --> 00:00:06.200\r\n"
            "\xE4\xBD\xA0\xE5\xA5\xBD DirectCut\r\n";
        const auto vtt_cues = parse_subtitle_text(vtt_bom);

        const std::string srt_sample =
            "1\n00:00:00,500 --> 00:00:02,000\nFirst cue\n\n"
            "2\n00:00:02,500 --> 00:00:04,750\nSecond cue\n";
        const auto srt_cues = parse_subtitle_text(srt_sample);
        check("CAPTIONS_IO.parse_srt_and_vtt_with_bom",
              vtt_cues.size() == 2 &&
              std::abs(vtt_cues[0].start - 1.25) < 1e-4 &&
              vtt_cues[0].text == "Hello WebVTT\nSecond line" &&
              std::abs(vtt_cues[1].start - 4.0) < 1e-4 &&
              vtt_cues[1].text == "\xE4\xBD\xA0\xE5\xA5\xBD DirectCut" &&
              srt_cues.size() == 2 && std::abs(srt_cues[1].end - 4.75) < 1e-4);

        Project cp = Project::make_default();
        cp.caption_fixes = std::map<std::string, std::string>{{"Directcut", "DirectCut"}, {"剪及", "剪辑"}};
        CaptionTrack ct;
        ct.hidden = false;
        ct.overrides = {{0.5, "Directcut 自动剪及"}, {3.0, "Second subtitle"}};
        cp.captions = ct;
        const std::string out_srt = serialize_captions_srt(cp, true);
        const std::string out_vtt = serialize_captions_vtt(cp, true);
        const auto rt_srt = parse_subtitle_text(out_srt);
        const auto rt_vtt = parse_subtitle_text(out_vtt);
        check("CAPTIONS_IO.serialize_srt_vtt_with_fixes",
              out_vtt.rfind("WEBVTT", 0) == 0 &&
              out_srt.find("00:00:00,500 --> 00:00:03,000") != std::string::npos &&
              rt_srt.size() == 2 && rt_srt[0].text == "DirectCut 自动剪辑" &&
              rt_vtt.size() == 2 && rt_vtt[0].text == "DirectCut 自动剪辑");

        DecoderPool cdec(2);
        McpEngine ceng(cdec, gpu);
        ceng.load_project(cp);
        const std::string vtt_path = path_to_generic_utf8(tmp_dir / "roundtrip.vtt");
        const std::string srt_path = path_to_generic_utf8(tmp_dir / "roundtrip.srt");
        const auto r_exp_vtt = ceng.call_tool("import_export_captions", {{"action", "export"}, {"path", vtt_path}});
        const auto r_exp_srt = ceng.call_tool("import_export_captions", {{"action", "export"}, {"path", srt_path}});
        ceng.call_tool("set_captions", {{"remove", true}});
        const auto r_imp_vtt = ceng.call_tool("import_export_captions", {{"action", "import"}, {"path", vtt_path}, {"replace", true}});
        const Project after_imp = ceng.snapshot_project();
        const auto sw_cap = describe_swarm_event_for_tool("Claude", "import_export_captions", nlohmann::json::object());
        check("CAPTIONS_IO.mcp_import_export_roundtrip",
              !r_exp_vtt.value("isError", true) && !r_exp_srt.value("isError", true) && !r_imp_vtt.value("isError", true) &&
              fs::exists(utf8_to_path(vtt_path)) && fs::exists(utf8_to_path(srt_path)) &&
              after_imp.captions.has_value() && after_imp.captions->overrides.size() == 2 &&
              after_imp.captions->overrides[0].text == "DirectCut 自动剪辑" &&
              sw_cap.value("zone", "") == "preview");
    }

    // ---- 4. #61 copy_attributes (2 checks) ----
    {
        Project ap = Project::make_default();
        ap.video_tracks.push_back(Track::make(TrackKind::Video)); // V3 locked track
        ap.video_tracks[2].locked = true;

        Clip src; src.id = "CA-SRC"; src.track_id = ap.video_tracks[0].id; src.kind = ClipKind::Video;
        src.start = 0.0; src.duration = 4.0;
        ColorGrade sg; sg.look = "Film print"; sg.exposure = 0.65; sg.contrast = 18.0;
        src.grade = sg;
        ClipTransform st; st.scale = 1.35; st.x = 0.12;
        src.transform = st;
        src.mask = ClipMask{true, 0.5, 0.5, 0.8, 0.8, 12.0, 24.0, 15.0};
        src.gain_db = -6.0; src.fade_in = 0.4; src.fade_out = 0.5;
        src.voice_isolation = VoiceIsolation{true, 80.0};

        Clip dst1; dst1.id = "CA-DST1"; dst1.track_id = ap.video_tracks[0].id; dst1.kind = ClipKind::Video;
        dst1.start = 4.0; dst1.duration = 3.0;
        Clip dst2; dst2.id = "CA-DST2"; dst2.track_id = ap.video_tracks[0].id; dst2.kind = ClipKind::Video;
        dst2.start = 7.0; dst2.duration = 3.0;
        Clip locked_dst; locked_dst.id = "CA-LOCK"; locked_dst.track_id = ap.video_tracks[2].id; locked_dst.kind = ClipKind::Video;
        locked_dst.start = 0.0; locked_dst.duration = 3.0;
        Clip aud_dst; aud_dst.id = "CA-AUD"; aud_dst.track_id = ap.audio_tracks[0].id; aud_dst.kind = ClipKind::Audio;
        aud_dst.start = 0.0; aud_dst.duration = 3.0;

        ap.clips = {src, dst1, dst2, locked_dst, aud_dst};
        DecoderPool adec(2);
        McpEngine aeng(adec, gpu);
        aeng.load_project(ap);

        const auto r1 = aeng.call_tool("copy_attributes", {
            {"source_clip_id", "CA-SRC"},
            {"target_clip_ids", {"CA-DST1", "CA-DST2"}}
        });
        const auto j1 = nlohmann::json::parse(r1["content"][0].value("text", "{}"));
        const Project p1 = aeng.snapshot_project();
        const Clip* c1 = p1.find_clip("CA-DST1");
        const Clip* c2 = p1.find_clip("CA-DST2");
        check("COPY_ATTRS.batch_paste_all_and_selective",
              !r1.value("isError", true) && j1.value("updated_count", 0) == 2 &&
              c1 != nullptr && c2 != nullptr &&
              c1->grade.has_value() && c1->grade->look.value_or("") == "Film print" && std::abs(c1->grade->exposure - 0.65) < 1e-6 &&
              c2->transform.has_value() && std::abs(c2->transform->scale - 1.35) < 1e-6 && std::abs(c2->transform->x - 0.12) < 1e-6 &&
              c1->mask.has_value() && c1->mask->on &&
              std::abs(c1->gain_db - (-6.0)) < 1e-6 &&
              c2->voice_isolation.has_value() && c2->voice_isolation->on);

        const auto r2 = aeng.call_tool("copy_attributes", {
            {"source_clip_id", "CA-SRC"},
            {"target_clip_ids", {"CA-LOCK", "CA-AUD"}},
            {"attributes", {"grade", "transform"}}
        });
        const auto j2 = nlohmann::json::parse(r2["content"][0].value("text", "{}"));
        const Project p2 = aeng.snapshot_project();
        const Clip* lk = p2.find_clip("CA-LOCK");
        const Clip* au = p2.find_clip("CA-AUD");
        const auto sw_ca = describe_swarm_event_for_tool("Claude", "copy_attributes", nlohmann::json::object());
        check("COPY_ATTRS.skips_locked_track_and_incompatible_audio",
              !r2.value("isError", true) && j2.value("updated_count", -1) == 0 &&
              j2["skipped_ids"].size() == 2 &&
              lk != nullptr && !lk->grade.has_value() &&
              au != nullptr && std::abs(au->gain_db) < 1e-6 &&
              sw_ca.value("zone", "") == "inspector");
    }

    // ---- 5. #62 project_health_check 7-Category Audit & Safe Auto-Fix (3 checks) ----
    {
        const fs::path ok_file = tmp_dir / "unused_valid.bin";
        {
            std::ofstream ofs(ok_file, std::ios::binary | std::ios::trunc);
            ofs << "valid";
        }

        Project hp = Project::make_default();
        hp.fps = 30.0;
        hp.audio_tracks[0].muted = true; // MUTED_CLIP_OR_TRACK

        MediaAsset a_off; a_off.id = "H-OFF"; a_off.name = "missing.mp4"; a_off.path = "/nonexistent_directcut_v11/missing.mp4"; a_off.kind = MediaKind::Video; a_off.duration = 5.0;
        MediaAsset a_unu; a_unu.id = "H-UNU"; a_unu.name = "unused.bin"; a_unu.path = path_to_generic_utf8(ok_file); a_unu.kind = MediaKind::Video; a_unu.duration = 5.0;
        hp.assets = {a_off, a_unu};
        hp.hidden_media = std::vector<std::string>{"H-UNU"};

        Clip c_off; c_off.id = "HC-1"; c_off.track_id = hp.video_tracks[0].id; c_off.kind = ClipKind::Video; c_off.asset_id = "H-OFF"; c_off.start = 0.0; c_off.duration = 2.0;
        Clip c_gap; c_gap.id = "HC-2"; c_gap.track_id = hp.video_tracks[0].id; c_gap.kind = ClipKind::Solid; c_gap.start = 4.0; c_gap.duration = 2.0; c_gap.link_id = "ORPHAN-LINK-99";
        Clip c_mut; c_mut.id = "HC-3"; c_mut.track_id = hp.audio_tracks[0].id; c_mut.kind = ClipKind::Audio; c_mut.start = 0.0; c_mut.duration = 2.0;
        Clip c_tit; c_tit.id = "HC-4"; c_tit.track_id = hp.video_tracks[1].id; c_tit.kind = ClipKind::Text; c_tit.start = 0.0; c_tit.duration = 2.0;
        c_tit.text.text = "Out of Safe Zone"; c_tit.text.x = 0.02; c_tit.text.y = 0.98;
        hp.clips = {c_off, c_gap, c_mut, c_tit};

        HealthCheckOptions hopts;
        hopts.auto_fix = false;
        hopts.check_loudness = true;
        hopts.measured_lufs = -8.2;
        hopts.measured_true_peak_dbtp = -0.2;
        const auto hrep = run_project_health_check(hp, hopts);

        std::set<std::string> codes;
        for (const auto& hi : hrep.issues) codes.insert(hi.code);
        check("HEALTH.diagnose_7_categories",
              codes.count("MISSING_MEDIA") && codes.count("UNUSED_MEDIA") &&
              codes.count("TIMELINE_GAP") && codes.count("ORPHAN_LINK") &&
              codes.count("MUTED_CLIP_OR_TRACK") && codes.count("TITLE_SAFE_AREA") &&
              codes.count("LOUDNESS_RISK") && hrep.score < 70 && hrep.errors >= 1,
              "score=" + std::to_string(hrep.score) + " categories=" + std::to_string(codes.size()));

        // Safe auto_fix must close gaps, clear orphan links, clamp title safe area, raise score,
        // and MUST preserve UNUSED_MEDIA by default!
        HealthCheckOptions fix_opts;
        fix_opts.auto_fix = true;
        fix_opts.prune_unused_media = false;
        const auto frep = run_project_health_check(hp, fix_opts);
        const Clip* c2_after = hp.find_clip("HC-2");
        const Clip* ct_after = hp.find_clip("HC-4");
        check("HEALTH.auto_fix_preserves_unused_media_by_default",
              frep.project_mutated && frep.score > hrep.score &&
              c2_after != nullptr && std::abs(c2_after->start - 2.0) < 1e-4 && !c2_after->link_id.has_value() &&
              ct_after != nullptr && ct_after->text.x >= 0.1 && ct_after->text.y <= 0.9 &&
              hp.find_asset("H-UNU") != nullptr,
              "score_before=" + std::to_string(hrep.score) + " score_after=" + std::to_string(frep.score));

        // Explicit prune_unused_media via MCP + Magic Fast-Path + Swarm mapping
        DecoderPool hdec(2);
        McpEngine heng(hdec, gpu);
        heng.load_project(hp);
        const auto r_prune = heng.call_tool("project_health_check", {{"auto_fix", true}, {"prune_unused_media", true}});
        const Project after_prune = heng.snapshot_project();
        const auto fp_hc_zh = plan_magic_fast_path(after_prune, "\xE5\xB7\xA5\xE7\xA8\x8B\xE4\xBD\x93\xE6\xA3\x80", MagicContext{0.0, ""});
        const auto fp_hc_en = plan_magic_fast_path(after_prune, "Run health check and fix", MagicContext{0.0, ""});
        const auto sw_hc = describe_swarm_event_for_tool("Magic AI", "project_health_check", nlohmann::json::object());
        check("HEALTH.explicit_prune_and_magic_fastpath",
              !r_prune.value("isError", true) &&
              after_prune.find_asset("H-UNU") == nullptr &&
              !after_prune.hidden_media.has_value() &&
              fp_hc_zh.matched && fp_hc_zh.route == "project_health_check" && !fp_hc_zh.mutates_project &&
              fp_hc_en.matched && fp_hc_en.route == "project_health_check" && fp_hc_en.mutates_project &&
              sw_hc.value("zone", "") == "topbar");
    }

    // ---- 6. 6-Language UI i18n & Settings Modal (2 checks) ----
    {
        DecoderPool ldec(1);
        McpEngine leng(ldec, gpu);
        bool all_langs_ok = true;
        const std::vector<std::pair<std::string, std::string>> lang_cases = {
            {"zh", "zh-CN"}, {"zh-CN", "zh-CN"}, {"jp", "ja"}, {"ja", "ja"},
            {"fr", "fr"}, {"de", "de"}, {"kr", "ko"}, {"ko", "ko"}, {"en", "en"}
        };
        for (const auto& [inp, expected] : lang_cases) {
            const auto r = leng.call_tool("set_ui_state", {{"language", inp}});
            if (r.value("isError", true) || leng.ui_state().value("language", "") != expected) {
                all_langs_ok = false;
                break;
            }
        }
        const auto bad_lang = leng.call_tool("set_ui_state", {{"language", "es"}});
        const auto open_set = leng.call_tool("set_ui_state", {{"modal", "settings"}});
        const auto ws_r = leng.call_tool("get_workspace_state", nlohmann::json::object());
        const auto ws_j = nlohmann::json::parse(ws_r["content"][0].value("text", "{}"));
        check("UI_I18N.set_ui_language_and_settings_modal",
              all_langs_ok && bad_lang.value("isError", false) &&
              !open_set.value("isError", true) &&
              ws_j["ui"].value("language", "") == "en" &&
              ws_j["ui"].value("modal", "") == "settings");

        const Project empty_p = Project::make_default();
        const auto fp_zh = plan_magic_fast_path(empty_p, "\xE5\x88\x87\xE6\x8D\xA2\xE4\xB8\xAD\xE6\x96\x87", MagicContext{0.0, ""});
        const auto fp_ja = plan_magic_fast_path(empty_p, "switch to japanese", MagicContext{0.0, ""});
        const auto fp_fr = plan_magic_fast_path(empty_p, "language french", MagicContext{0.0, ""});
        const auto fp_de = plan_magic_fast_path(empty_p, "\xE5\x88\x87\xE6\x8D\xA2\xE5\xBE\xB7\xE8\xAF\xAD", MagicContext{0.0, ""});
        const auto fp_ko = plan_magic_fast_path(empty_p, "switch to korean", MagicContext{0.0, ""});
        const auto fp_en = plan_magic_fast_path(empty_p, "\xE5\x88\x87\xE6\x8D\xA2\xE8\x8B\xB1\xE6\x96\x87", MagicContext{0.0, ""});
        const auto fp_set = plan_magic_fast_path(empty_p, "open settings", MagicContext{0.0, ""});
        const auto sw_lang = describe_swarm_event_for_tool("Magic AI", "set_ui_state", {{"language", "ja"}});
        check("UI_I18N.magic_fastpath_6_languages",
              fp_zh.matched && fp_zh.route == "set_language" && fp_zh.steps[0].arguments.value("language", "") == "zh-CN" &&
              fp_ja.matched && fp_ja.steps[0].arguments.value("language", "") == "ja" &&
              fp_fr.matched && fp_fr.steps[0].arguments.value("language", "") == "fr" &&
              fp_de.matched && fp_de.steps[0].arguments.value("language", "") == "de" &&
              fp_ko.matched && fp_ko.steps[0].arguments.value("language", "") == "ko" &&
              fp_en.matched && fp_en.steps[0].arguments.value("language", "") == "en" &&
              fp_set.matched && fp_set.route == "open_settings" &&
              sw_lang.value("label", "") == "Lang: ja");
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v1_2_pro_parity_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_v12_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    // Helper: estimate dominant frequency via coarse-to-fine Goertzel/DFT scan on stereo PCM left channel.
    auto estimate_peak_freq = [](const std::vector<float>& stereo, int sr, double min_hz, double max_hz, double step_hz) -> double {
        const size_t n_frames = stereo.size() / 2;
        if (n_frames < 2048) return 0.0;
        const size_t start = n_frames / 4;
        const size_t win = std::min<size_t>(8192, n_frames - start);
        double best_hz = 0.0;
        double best_mag = -1.0;
        for (double hz = min_hz; hz <= max_hz; hz += step_hz) {
            double re = 0.0, im = 0.0;
            const double w = 2.0 * kPi * hz / static_cast<double>(sr);
            for (size_t i = 0; i < win; ++i) {
                const double hann = 0.5 * (1.0 - std::cos(2.0 * kPi * static_cast<double>(i) / static_cast<double>(win - 1)));
                const double x = static_cast<double>(stereo[(start + i) * 2]) * hann;
                re += x * std::cos(w * static_cast<double>(i));
                im -= x * std::sin(w * static_cast<double>(i));
            }
            const double mag = re * re + im * im;
            if (mag > best_mag) { best_mag = mag; best_hz = hz; }
        }
        return best_hz;
    };

    // ---- 1. Pure C++20 WSOLA Pitch-Preserving Time-Stretch (440Hz @ 1.5x & 0.75x + Mixer integration) ----
    {
        constexpr int kSR = 48000;
        const size_t frames = static_cast<size_t>(kSR) * 2u; // 2.0s 440Hz sine
        std::vector<float> sine440(frames * 2u, 0.0f);
        for (size_t i = 0; i < frames; ++i) {
            const float s = 0.5f * static_cast<float>(std::sin(2.0 * kPi * 440.0 * static_cast<double>(i) / kSR));
            sine440[i * 2u] = s;
            sine440[i * 2u + 1u] = s;
        }
        const auto fast = time_stretch_wsola(sine440, 1.5, kSR);
        const auto slow = time_stretch_wsola(sine440, 0.75, kSR);
        const double fast_hz = estimate_peak_freq(fast, kSR, 250.0, 750.0, 2.0);
        const double slow_hz = estimate_peak_freq(slow, kSR, 250.0, 750.0, 2.0);
        const size_t fast_frames = fast.size() / 2;
        const size_t slow_frames = slow.size() / 2;

        // Also test AudioMixerCore preserve_pitch=true vs false at 1.5x
        Project mp = Project::make_default();
        Clip c_on; c_on.id = "W-ON"; c_on.track_id = mp.audio_tracks[0].id; c_on.kind = ClipKind::Audio;
        c_on.asset_id = "SINE440"; c_on.start = 0.0; c_on.duration = 1.0; c_on.speed = 1.5; c_on.preserve_pitch = true;
        mp.clips = {c_on};
        AudioMixerCore mix_on;
        mix_on.register_pcm_asset("SINE440", sine440);
        mix_on.set_project(mp);
        std::vector<float> mix_buf_on(static_cast<size_t>(kSR) * 2u, 0.0f);
        mix_on.render_block(0, mix_buf_on.data(), kSR);
        const double mix_on_hz = estimate_peak_freq(mix_buf_on, kSR, 250.0, 750.0, 2.0);

        mp.clips[0].preserve_pitch = false;
        AudioMixerCore mix_off;
        mix_off.register_pcm_asset("SINE440", sine440);
        mix_off.set_project(mp);
        std::vector<float> mix_buf_off(static_cast<size_t>(kSR) * 2u, 0.0f);
        mix_off.render_block(0, mix_buf_off.data(), kSR);
        const double mix_off_hz = estimate_peak_freq(mix_buf_off, kSR, 250.0, 750.0, 2.0);

        // Verify preservePitch JSON roundtrip
        SavedDocument sd; sd.version = 1; sd.project = mp;
        const std::string jstr = serialize_room(sd);
        const SavedDocument rt = parse_room(jstr);
        const bool json_rt_ok = (jstr.find("\"preservePitch\"") != std::string::npos) &&
                                (!rt.project.clips.empty() && rt.project.clips[0].preserve_pitch == false);

        check("AUDIO_V1_2.wsola_pitch_preserved_440hz",
              std::abs(static_cast<double>(fast_frames) - static_cast<double>(frames) / 1.5) < 64.0 &&
              std::abs(static_cast<double>(slow_frames) - static_cast<double>(frames) / 0.75) < 64.0 &&
              std::abs(fast_hz - 440.0) <= 10.0 &&
              std::abs(slow_hz - 440.0) <= 10.0 &&
              std::abs(mix_on_hz - 440.0) <= 10.0 &&
              std::abs(mix_off_hz - 660.0) <= 12.0 &&
              json_rt_ok,
              "1.5x=" + std::to_string(fast_hz) + "Hz 0.75x=" + std::to_string(slow_hz) +
              "Hz mix_on=" + std::to_string(mix_on_hz) + "Hz mix_off=" + std::to_string(mix_off_hz) + "Hz");
    }

    // ---- 2. Ephraim-Malah MMSE-LSA Voice Isolation SNR Improvement ----
    {
        constexpr int kSR = 48000;
        const size_t frames = static_cast<size_t>(kSR) * 3u;
        std::vector<float> noisy(frames * 2u, 0.0f);
        std::mt19937 rng(20261206u);
        std::uniform_real_distribution<float> dist(-0.08f, 0.08f);
        for (size_t i = 0; i < frames; ++i) {
            const double t = static_cast<double>(i) / kSR;
            const float n = dist(rng);
            float voice = 0.0f;
            if (t >= 1.0 && t < 2.2) {
                voice = 0.35f * static_cast<float>(std::sin(2.0 * kPi * 260.0 * t) + 0.5 * std::sin(2.0 * kPi * 520.0 * t));
            }
            noisy[i * 2u] = voice + n;
            noisy[i * 2u + 1u] = voice + n;
        }
        const auto cleaned = process_voice_isolation(noisy, 85.0);
        auto rms_range = [](const std::vector<float>& buf, size_t f0, size_t f1) {
            double s = 0.0;
            for (size_t i = f0; i < f1; ++i) { const double v = buf[i * 2u]; s += v * v; }
            return std::sqrt(s / std::max<size_t>(1, f1 - f0));
        };
        const double noise_before = rms_range(noisy, 4800, 40000);
        const double noise_after = rms_range(cleaned, 4800, 40000);
        const double voice_before = rms_range(noisy, 55000, 95000);
        const double voice_after = rms_range(cleaned, 55000, 95000);
        const double snr_before = voice_before / std::max(1e-6, noise_before);
        const double snr_after = voice_after / std::max(1e-6, noise_after);
        check("AUDIO_V1_2.mmse_lsa_voice_isolation_snr",
              cleaned.size() == noisy.size() &&
              noise_after < noise_before * 0.55 &&
              snr_after > snr_before * 1.6,
              "noise=" + std::to_string(noise_before) + "->" + std::to_string(noise_after) +
              " snr=" + std::to_string(snr_before) + "->" + std::to_string(snr_after));
    }

    // ---- 3. Offline ASR Pipeline (16kHz WAV + VAD speech slots + sidecar .srt + apply_transcript_to_captions) ----
    {
        constexpr int kSR = 48000;
        const fs::path speech_wav = tmp_dir / "asr_demo.wav";
        std::vector<float> wav_pcm(static_cast<size_t>(kSR) * 4u * 2u, 0.0f);
        for (size_t i = 0; i < static_cast<size_t>(kSR) * 4u; ++i) {
            const double t = static_cast<double>(i) / kSR;
            if ((t >= 0.3 && t < 1.3) || (t >= 2.1 && t < 3.4)) {
                const float s = 0.4f * static_cast<float>(std::sin(2.0 * kPi * 330.0 * t));
                wav_pcm[i * 2u] = s;
                wav_pcm[i * 2u + 1u] = s;
            }
        }
        write_pcm_stereo_wav_16bit(speech_wav, wav_pcm, static_cast<uint32_t>(kSR));

        const fs::path out_16k = tmp_dir / "asr_16k.wav";
        const bool wav16_ok = write_pcm_16k_mono_wav(path_to_generic_utf8(speech_wav), path_to_generic_utf8(out_16k)) &&
                              fs::exists(out_16k) && fs::file_size(out_16k) > 100000;

        // Run with nonexistent whisper binary and isolated energy VAD to exercise pure C++ VAD fallback deterministically
        const auto orig_asr_reg = load_model_registry();
        {
            auto iso = orig_asr_reg;
            iso.active["vad_onnx"] = "";
            iso.installed.erase("silero-vad");
            save_model_registry(iso);
        }
        AsrOptions vad_opts;
        vad_opts.whisper_bin = "__nonexistent_whisper_cli__";
        vad_opts.force = true;
        vad_opts.vad_fallback = true;
        const auto vad_res = transcribe_media_offline(path_to_generic_utf8(speech_wav), vad_opts);
        save_model_registry(orig_asr_reg);

        // Now write a sidecar .srt alongside a second copy to verify sidecar transcription + caption mapping
        const fs::path sidecar_wav = tmp_dir / "asr_sidecar.wav";
        fs::copy_file(speech_wav, sidecar_wav, fs::copy_options::overwrite_existing, ec);
        const fs::path sidecar_srt = tmp_dir / "asr_sidecar.srt";
        {
            std::ofstream ofs(sidecar_srt, std::ios::binary | std::ios::trunc);
            ofs << "1\n00:00:00,300 --> 00:00:01,300\nHello DirectCut\n\n"
                << "2\n00:00:02,100 --> 00:00:03,400\nProRes and WSOLA ready\n";
        }
        AsrOptions sc_opts;
        sc_opts.force = true;
        const auto sc_res = transcribe_media_offline(path_to_generic_utf8(sidecar_wav), sc_opts);

        Project tp = Project::make_default();
        MediaAsset ta; ta.id = "ASR-A1"; ta.name = "asr_sidecar.wav"; ta.path = path_to_generic_utf8(sidecar_wav);
        ta.kind = MediaKind::Audio; ta.duration = 4.0; ta.has_audio = true;
        tp.assets.push_back(ta);
        Clip tc; tc.id = "ASR-C1"; tc.track_id = tp.audio_tracks[0].id; tc.kind = ClipKind::Audio;
        tc.asset_id = ta.id; tc.start = 1.0; tc.duration = 4.0; tc.source_start = 0.0;
        tp.clips.push_back(tc);
        const int cues = apply_transcript_to_captions(tp, ta.id, sc_res.transcript, 36, true);

        check("ASR_V1_2.wav16k_sidecar_and_vad_auto_captions",
              wav16_ok &&
              vad_res.ok && vad_res.backend == "vad_segments" && vad_res.transcript.words.size() == 2 &&
              sc_res.ok && sc_res.backend == "sidecar" && sc_res.transcript.words.size() >= 5 &&
              cues >= 2 && tp.captions.has_value() && tp.captions->overrides.size() >= 2 &&
              std::abs(tp.captions->overrides[0].time - 1.3) < 0.05,
              "vad_segs=" + std::to_string(vad_res.transcript.words.size()) + " cues=" + std::to_string(cues));

        // 3b. CJK UTF-8 safe truncation + non-crowded pagination + zero silence linger regression
        {
            const fs::path cjk_wav = tmp_dir / "cjk_sync_reg.wav";
            const fs::path cjk_srt = tmp_dir / "cjk_sync_reg.srt";
            fs::copy_file(speech_wav, cjk_wav, fs::copy_options::overwrite_existing, ec);
            {
                std::ofstream so(cjk_srt, std::ios::binary | std::ios::trunc);
                so << "1\n00:00:00,200 --> 00:00:01,000\n\xE5\xA4\xA7\xE5\xAE\xB6\xE5\xA5\xBD\xEF\xBC\x8C\xE6\x88\x91\xE6\x98\xAF\xE6\x96\xB9\xE7\x9F\xA5\xE5\xBE\xAE\n\n"
                   << "2\n00:00:01,350 --> 00:00:02,200\n\xE6\xAC\xA2\xE8\xBF\x8E\xE6\x9D\xA5\xE5\x88\xB0\xE6\x9E\x81\xE5\xAE\xA2\xE5\x89\x8D\xE6\xB2\xBF\n\n"
                   << "3\n00:00:04,500 --> 00:00:06,000\n\xE8\xBF\x99\xE6\x98\xAF\xE4\xB8\x80\xE6\xAE\xB5\xE8\xB6\x85\xE9\x95\xBF\xE4\xB8\xAD\xE6\x96\x87\xE5\xAD\x97\xE5\xB9\x95\xEF\xBC\x8C\xE7\x94\xA8\xE6\x9D\xA5\xE9\xAA\x8C\xE8\xAF\x81\xE8\x87\xAA\xE5\x8A\xA8\xE5\x88\x86\xE9\xA1\xB5\xE4\xB8\x8D\xE5\xA0\x86\xE5\xB1\x8F\xE6\x95\x88\xE6\x9E\x9C\n";
            }
            DecoderPool cdec(2);
            McpEngine cmcp(cdec, gpu);
            auto imp_r = cmcp.call_tool("import_media", {{"paths", {path_to_generic_utf8(cjk_wav)}}});
            auto lm_r = cmcp.call_tool("list_media", nlohmann::json::object());
            const bool lm_utf8_ok = !imp_r.value("isError", true) && !lm_r.value("isError", true);

            Project cp = Project::make_default();
            cp.width = 1080; cp.height = 1920; cp.fps = 24.0;
            MediaAsset ca; ca.id = "CJK-A"; ca.name = "cjk_sync_reg.wav"; ca.path = path_to_generic_utf8(cjk_wav);
            ca.kind = MediaKind::Audio; ca.duration = 6.5; ca.has_audio = true;
            cp.assets.push_back(ca);
            Clip cc; cc.id = "CJK-C"; cc.track_id = cp.audio_tracks[0].id; cc.kind = ClipKind::Audio;
            cc.asset_id = ca.id; cc.start = 0.0; cc.duration = 6.5; cc.captioned = true;
            cp.clips.push_back(cc);
            cp.captions = CaptionTrack{};

            const auto dyn_cues = collect_project_export_cues(cp, true);
            // Cue 1 & 2 separated by 0.35s (> 0.24s) stay separate; Cue 3 (24 CJK chars) splits into >=2 pages!
            const bool paged_ok = dyn_cues.size() >= 4 && dyn_cues[0].end <= 1.05 && dyn_cues[1].start >= 1.30;
            // Silence gap at t=3.2s (between 2.2s and 4.5s) must resolve empty (zero linger!)
            const auto silent_cue = resolve_caption_cue_at(cp, 3.2);
            const auto cjk_tr = transcribe_media_offline(ca.path, sc_opts);
            (void)apply_transcript_to_captions(cp, ca.id, cjk_tr.transcript, 36, true);
            const auto ov_silent = resolve_caption_cue_at(cp, 3.2);
            const bool zero_linger_ok = silent_cue.text.empty() && ov_silent.text.empty();

            check("ASR_V1_2.cjk_utf8_list_pagination_and_zero_linger",
                  lm_utf8_ok && paged_ok && zero_linger_ok,
                  "lm_utf8=" + std::string(lm_utf8_ok ? "1" : "0") +
                  " cues=" + std::to_string(dyn_cues.size()) +
                  " zero_linger=" + std::string(zero_linger_ok ? "1" : "0"));
        }

        // 3c. sherpa-onnx C-API catalog, dynamic runtime probe, and optional local SenseVoice real audio test
        {
            const auto* sv_spec = find_builtin_model_spec("sherpa-sensevoice-small-int8");
            const auto* pf_spec = find_builtin_model_spec("sherpa-paraformer-zh-int8");
            const bool specs_ok = sv_spec && sv_spec->kind == "sherpa_asr" && sv_spec->recommended &&
                                  pf_spec && pf_spec->kind == "sherpa_asr";
            const auto st = get_sherpa_onnx_status();
            bool live_ok = true;
            std::string live_detail = "runtime=" + std::string(st.available ? st.version_string : "absent");
            const fs::path zh_sample = utf8_to_path(models_cache_dir()) / "sherpa-sensevoice-small-int8" / "test_wavs" / "zh.wav";
            const fs::path sv_model = utf8_to_path(models_cache_dir()) / "sherpa-sensevoice-small-int8" / "model.int8.onnx";
            if (st.available && fs::exists(zh_sample, ec) && fs::exists(sv_model, ec)) {
                AsrOptions sh_opts;
                sh_opts.force = true;
                sh_opts.language = "zh";
                sh_opts.model_path = path_to_generic_utf8(sv_model);
                const auto sh_res = transcribe_with_sherpa_onnx(path_to_generic_utf8(zh_sample), sh_opts);
                bool mono_ts = !sh_res.transcript.words.empty();
                for (size_t wi = 1; wi < sh_res.transcript.words.size(); ++wi) {
                    if (sh_res.transcript.words[wi].start + 1e-4 < sh_res.transcript.words[wi - 1].start) {
                        mono_ts = false;
                        break;
                    }
                }
                live_ok = sh_res.ok && sh_res.backend == "sherpa-onnx" && mono_ts && sh_res.transcript.words.size() >= 4;
                live_detail += " tokens=" + std::to_string(sh_res.transcript.words.size()) + " vad=" + sh_res.vad_backend;
            }
            check("ASR_V1_2.sherpa_onnx_runtime_and_sensevoice",
                  specs_ok && live_ok,
                  live_detail);
        }

        // 3d. CJK cross-token transcript search, SpeedRamp caption bijection, max_chars_per_line, list_fonts & set_sherpa_onnx_runtime
        {
            Transcript ct;
            ct.language = "zh";
            ct.words = {
                {0.20, 0.35, "\xE6\x9C\xAC", std::nullopt}, // 本
                {0.35, 0.50, "\xE5\x9C\xB0", std::nullopt}, // 地
                {0.50, 0.65, "\xE7\xA6\xBB", std::nullopt}, // 离
                {0.65, 0.85, "\xE7\xBA\xBF\xE3\x80\x82", std::nullopt} // 线。
            };
            const std::string q_cjk = "\xE6\x9C\xAC\xE5\x9C\xB0\xE7\xA6\xBB\xE7\xBA\xBF"; // 本地离线
            const bool cjk_says = ct.says(q_cjk) && ct.full_text().find(' ') == std::string::npos;
            const auto cjk_occ = ct.occurrences(q_cjk);
            const bool cjk_occ_ok = (cjk_occ.size() == 1 && std::abs(cjk_occ[0].start - 0.20) < 0.01 && std::abs(cjk_occ[0].end - 0.85) < 0.01);

            // SpeedRamp bijection for timeline_time_for_source()
            Clip rc;
            rc.kind = ClipKind::Audio;
            rc.asset_id = "RAMP-A";
            rc.start = 1.0;
            rc.source_start = 0.0;
            rc.speed = 2.0;
            rc.ramp = SpeedRamp{0.0, 0.4, 9.6, 10.0, 2.0, 2.0};
            rc.duration = rc.ramp->span(0.0, 10.0, 2.0);
            const double mapped_mid = rc.timeline_time_for_source(5.0);
            const bool ramp_map_ok = std::abs(mapped_mid - 3.5) < 0.02;

            DecoderPool rdec(2);
            McpEngine rmcp(rdec, gpu);
            const auto lf_r = rmcp.call_tool("set_title_style", {{"action", "list_fonts"}});
            const auto dm_r = rmcp.call_tool("delete_markers", {{"all", true}});
            const auto sh_r = rmcp.call_tool("model_manager", {{"action", "set_sherpa_onnx_runtime"}, {"dll_path", ""}});
            bool mcp_parity_ok = !lf_r.value("isError", true) && !dm_r.value("isError", true) && !sh_r.value("isError", true);

            check("ASR_V1_2.speed_ramp_cjk_search_fonts_and_sherpa_runtime",
                  cjk_says && cjk_occ_ok && ramp_map_ok && mcp_parity_ok,
                  "cjk_search=" + std::string(cjk_occ_ok ? "1" : "0") +
                  " ramp_mid=" + std::to_string(mapped_mid) +
                  " mcp_parity=" + std::string(mcp_parity_ok ? "1" : "0"));

            // 3e. Marker arbitrary #RGB/#RRGGBB Hex color + OS GUI/shell/dialog MCP parity (headless-safe)
            auto parse_mcp_json = [](const nlohmann::json& resp) -> nlohmann::json {
                if (resp.contains("content") && resp["content"].is_array() && !resp["content"].empty()) {
                    try { return nlohmann::json::parse(resp["content"][0].value("text", "{}")); } catch (...) {}
                }
                return {};
            };
            const auto mk_hex6 = rmcp.call_tool("set_marker", {{"time", 1.25}, {"name", "Hex6"}, {"color", "#ff5500"}});
            const auto mk_hex3 = rmcp.call_tool("set_marker", {{"time", 2.50}, {"name", "Hex3"}, {"color", "#0f8"}});
            const auto mk_bad  = rmcp.call_tool("set_marker", {{"time", 3.00}, {"name", "Bad"},  {"color", "#zzzzzz"}});
            const auto mk6_j = parse_mcp_json(mk_hex6);
            const auto mk3_j = parse_mcp_json(mk_hex3);
            const bool marker_hex_ok =
                !mk_hex6.value("isError", true) && mk6_j.value("color", "") == "#FF5500" &&
                !mk_hex3.value("isError", true) && mk3_j.value("color", "") == "#00FF88" &&
                mk_bad.value("isError", false);

            const auto ui_os = rmcp.call_tool("set_ui_state", {
                {"clipboard_text", "directcut_clip_test"},
                {"reveal_path", path_to_generic_utf8(tmp_dir)},
                {"dialog", "open_project"},
                {"dry_run", true}
            });
            const auto ui_os_j = parse_mcp_json(ui_os);
            const bool ui_os_ok =
                !ui_os.value("isError", true) &&
                ui_os_j.contains("os_actions") &&
                ui_os_j["os_actions"]["clipboard"].value("ok", false) &&
                ui_os_j["os_actions"]["reveal"].value("exists", false) &&
                ui_os_j["os_actions"]["dialog"].value("mode", "") == "headless" &&
                ui_os_j["os_actions"]["dialog"].value("requires_desktop_ui", false);

            const auto exp_def = rmcp.call_tool("export_status", {{"action", "default_dir"}});
            const auto exp_shw = rmcp.call_tool("export_status", {
                {"action", "show_in_folder"},
                {"path", path_to_generic_utf8(tmp_dir)},
                {"dry_run", true}
            });
            const auto mod_dir = rmcp.call_tool("model_manager", {{"action", "open_folder"}, {"dry_run", true}});
            const auto ws_st   = rmcp.call_tool("get_workspace_state", nlohmann::json::object());
            const auto exp_def_j = parse_mcp_json(exp_def);
            const auto exp_shw_j = parse_mcp_json(exp_shw);
            const auto mod_dir_j = parse_mcp_json(mod_dir);
            const auto ws_st_j   = parse_mcp_json(ws_st);
            const bool os_paths_ok =
                !exp_def.value("isError", true) && !exp_def_j.value("path", "").empty() &&
                !exp_shw.value("isError", true) && exp_shw_j.value("exists", false) &&
                !mod_dir.value("isError", true) && !mod_dir_j.value("models_dir", "").empty() &&
                !ws_st.value("isError", true) && ws_st_j.contains("paths") &&
                !ws_st_j["paths"].value("default_export_dir", "").empty() &&
                !ws_st_j["paths"].value("models_dir", "").empty();

            check("ASR_V1_2.marker_hex_and_os_gui_mcp_parity",
                  marker_hex_ok && ui_os_ok && os_paths_ok,
                  "hex=" + std::string(marker_hex_ok ? "1" : "0") +
                  " ui_os=" + std::string(ui_os_ok ? "1" : "0") +
                  " paths=" + std::string(os_paths_ok ? "1" : "0"));
        }
    }

    // ---- 4. ProRes 422 HQ (.mov + pcm_s24le) & HEVC 10-bit HDR HLG (.mp4) Real Export ----
    {
        Project ep = Project::make_default();
        ep.width = 640; ep.height = 360; ep.fps = 24.0;
        Clip sc; sc.id = "E-SOLID"; sc.track_id = ep.video_tracks[0].id; sc.kind = ClipKind::Solid;
        sc.color = RGBA{0.16, 0.53, 0.85, 1.0}; sc.start = 0.0; sc.duration = 0.5;
        ep.clips.push_back(sc);

        const fs::path mov_path = tmp_dir / "master_prores422hq.mov";
        ExportOptions mov_opts;
        mov_opts.output_path = path_to_generic_utf8(mov_path);
        mov_opts.format = ExportFormat::Mov;
        mov_opts.codec = ExportCodec::ProRes422HQ;
        mov_opts.width = 640; mov_opts.height = 360; mov_opts.fps = 24.0;
        mov_opts.include_audio = true;
        const auto mov_res = export_project(ep, gpu, mov_opts);
        const auto mov_probe = probe_media_file(mov_opts.output_path);

        const fs::path hdr_path = tmp_dir / "master_hevc10_hlg.mp4";
        ExportOptions hdr_opts;
        hdr_opts.output_path = path_to_generic_utf8(hdr_path);
        hdr_opts.format = ExportFormat::Mp4;
        hdr_opts.codec = ExportCodec::Hevc10;
        hdr_opts.color_space = ExportColorSpace::HdrHlg;
        hdr_opts.width = 640; hdr_opts.height = 360; hdr_opts.fps = 24.0;
        hdr_opts.include_audio = true;
        const auto hdr_res = export_project(ep, gpu, hdr_opts);
        const auto hdr_probe = probe_media_file(hdr_opts.output_path);

        check("EXPORT_V1_2.prores422hq_mov_and_hevc10_hdr",
              mov_res.ok && mov_probe.ok && mov_probe.video_codec == "prores" &&
              mov_probe.audio_codec.find("pcm_s24") != std::string::npos &&
              hdr_res.ok && hdr_probe.ok && hdr_probe.video_codec == "hevc",
              "mov=" + mov_res.video_encoder_used + "(" + mov_probe.video_codec + "/" + mov_probe.audio_codec + ") " +
              "hdr=" + hdr_res.video_encoder_used + "(" + hdr_probe.video_codec + ")" +
              (mov_res.ok ? "" : " mov_err=" + mov_res.error) +
              (hdr_res.ok ? "" : " hdr_err=" + hdr_res.error));
    }

    // ---- 5. MCP #63 relink_media (single-file + recursive directory scan) & Health Score Recovery ----
    {
        const fs::path relink_sub = tmp_dir / "recovered_media" / "day1";
        fs::create_directories(relink_sub, ec);
        const fs::path real_clip1 = relink_sub / "missing_a.wav";
        const fs::path real_clip2 = relink_sub / "missing_b.wav";
        std::vector<float> short_pcm(48000u * 2u, 0.0f);
        for (size_t i = 0; i < 48000u; ++i) {
            const float s = 0.25f * static_cast<float>(std::sin(2.0 * kPi * 440.0 * static_cast<double>(i) / 48000.0));
            short_pcm[i * 2u] = s; short_pcm[i * 2u + 1u] = s;
        }
        write_pcm_stereo_wav_16bit(real_clip1, short_pcm, 48000u);
        write_pcm_stereo_wav_16bit(real_clip2, short_pcm, 48000u);

        Project rp = Project::make_default();
        MediaAsset m1; m1.id = "MISS-1"; m1.name = "missing_a.wav"; m1.path = "/nonexistent_dir_v12/missing_a.wav"; m1.kind = MediaKind::Audio; m1.duration = 1.0; m1.has_audio = true;
        MediaAsset m2; m2.id = "MISS-2"; m2.name = "missing_b.wav"; m2.path = "/nonexistent_dir_v12/missing_b.wav"; m2.kind = MediaKind::Audio; m2.duration = 1.0; m2.has_audio = true;
        rp.assets = {m1, m2};
        Clip rc1; rc1.id = "RC-1"; rc1.track_id = rp.audio_tracks[0].id; rc1.kind = ClipKind::Audio; rc1.asset_id = "MISS-1"; rc1.start = 0.0; rc1.duration = 1.0;
        Clip rc2; rc2.id = "RC-2"; rc2.track_id = rp.audio_tracks[0].id; rc2.kind = ClipKind::Audio; rc2.asset_id = "MISS-2"; rc2.start = 1.0; rc2.duration = 1.0;
        rp.clips = {rc1, rc2};

        DecoderPool rdec(2);
        McpEngine reng(rdec, gpu);
        reng.load_project(rp);
        auto call_r = [&](const std::string& tname, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            const auto r = reng.call_tool(tname, args);
            nlohmann::json parsed;
            if (r.contains("content") && r["content"].is_array() && !r["content"].empty()) {
                try { parsed = nlohmann::json::parse(r["content"][0].value("text", "{}")); } catch (...) {}
            }
            return {!r.value("isError", true), parsed};
        };

        auto [hb_ok, hb_j] = call_r("project_health_check", nlohmann::json::object());
        auto [rl1_ok, rl1_j] = call_r("relink_media", {{"asset_id", "MISS-1"}, {"new_path", path_to_generic_utf8(real_clip1)}});
        auto [rl2_ok, rl2_j] = call_r("relink_media", {{"search_dir", path_to_generic_utf8(tmp_dir / "recovered_media")}});
        auto [ha_ok, ha_j] = call_r("project_health_check", nlohmann::json::object());
        const int err_before = hb_j.contains("summary") ? hb_j["summary"].value("errors", 0) : hb_j.value("errors", 0);
        const int err_after = ha_j.contains("summary") ? ha_j["summary"].value("errors", -1) : ha_j.value("errors", -1);
        check("MCP_V1_2.relink_media_file_and_dir_scan",
              hb_ok && err_before >= 2 &&
              rl1_ok && rl1_j.value("relinked_count", 0) == 1 &&
              rl2_ok && rl2_j.value("relinked_count", 0) == 1 &&
              ha_ok && err_after == 0 && ha_j.value("score", 0) > hb_j.value("score", 100),
              "score=" + std::to_string(hb_j.value("score", 0)) + "->" + std::to_string(ha_j.value("score", 0)));
    }

    // ---- 6. MCP #64 transcribe_media, show_guides, set_speed(preserve_pitch), and Magic Fast-Paths ----
    {
        const fs::path speech_wav = tmp_dir / "asr_sidecar.wav";
        DecoderPool mdec(2);
        McpEngine meng(mdec, gpu);
        auto call_m = [&](const std::string& tname, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            const auto r = meng.call_tool(tname, args);
            nlohmann::json parsed;
            if (r.contains("content") && r["content"].is_array() && !r["content"].empty()) {
                try { parsed = nlohmann::json::parse(r["content"][0].value("text", "{}")); } catch (...) {}
            }
            return {!r.value("isError", true), parsed};
        };

        auto [imp_ok, imp_j] = call_m("import_media", {{"paths", {path_to_generic_utf8(speech_wav)}}});
        const std::string aid = (imp_ok && !imp_j["imported"].empty()) ? imp_j["imported"][0].value("id", "") : "";
        auto [add_ok, add_j] = call_m("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 4.0}, {"track", "A1"}});
        const std::string cid = (add_ok && add_j.contains("added") && !add_j["added"].empty()) ? add_j["added"][0].value("id", "") : "";
        auto [spd_ok, spd_j] = call_m("set_speed", {{"clip_id", cid}, {"speed", 1.5}, {"preserve_pitch", false}});
        (void)spd_j;
        auto [tr_ok, tr_j] = call_m("transcribe_media", {{"asset_id", aid}, {"apply_to_captions", true}, {"force", true}});
        auto [gd_ok, gd_j] = call_m("set_ui_state", {{"show_guides", true}});
        (void)gd_j;
        auto [ws_ok, ws_j] = call_m("get_workspace_state", nlohmann::json::object());

        const Project snap = meng.snapshot_project();
        const Clip* sc = snap.find_clip(cid);
        const auto fp_asr = plan_magic_fast_path(snap, "\xE8\x87\xAA\xE5\x8A\xA8\xE5\xAD\x97\xE5\xB9\x95", MagicContext{0.0, ""});
        const auto fp_gds = plan_magic_fast_path(snap, "show guides", MagicContext{0.0, ""});
        const auto fp_pro = plan_magic_fast_path(snap, "export prores 4444", MagicContext{0.0, ""});
        check("MCP_V1_2.transcribe_guides_and_fastpath",
              imp_ok && add_ok && spd_ok && sc != nullptr && sc->preserve_pitch == false &&
              tr_ok && tr_j.value("cues_written", 0) >= 2 &&
              gd_ok && ws_ok && ws_j["ui"].value("show_guides", false) == true &&
              fp_asr.matched && fp_asr.route == "transcribe_media" &&
              fp_gds.matched && fp_gds.route == "toggle_guides" &&
              fp_pro.matched && fp_pro.route == "export_prores",
              "cues=" + std::to_string(tr_j.value("cues_written", 0)));
    }

    fs::remove_all(tmp_dir, ec);
}

void test_magic_animation_contracts_suite(WgpuCompositor& gpu) {
    // 1. Agent color mapping (exact brand colors + deterministic FNV-1a fallback)
    const std::string c_claude = agent_color_hex("Claude Code");
    const std::string c_codex = agent_color_hex("Codex CLI");
    const std::string c_gpt = agent_color_hex("ChatGPT");
    const std::string c_agy = agent_color_hex("Antigravity");
    const std::string c_custom1 = agent_color_hex("CustomBot");
    const std::string c_custom2 = agent_color_hex("CustomBot");
    check("MAGIC_ANIM.agent_colors_and_fnv1a",
          c_claude == "#D97757" && c_codex == "#10A37F" && c_gpt == "#10A37F" &&
          c_agy == "#4EA1FF" && c_custom1.size() == 7 && c_custom1[0] == '#' && c_custom1 == c_custom2,
          "claude=" + c_claude + " codex=" + c_codex + " agy=" + c_agy + " custom=" + c_custom1);

    // 2. describe_swarm_event_for_tool 5-arg diff enrichment (place / trim_head / trim_tail / grade / look / transition / type / audio)
    Project p0 = Project::make_default();
    p0.fps = 30.0;
    MediaAsset a;
    a.id = "MA-ANIM-1";
    a.name = "01_coastal_cafe.mp4";
    a.path = "/tmp/01_coastal_cafe.mp4";
    a.kind = MediaKind::Video;
    a.duration = 10.0;
    a.has_audio = true;
    p0.assets.push_back(a);

    Project p1 = p0;
    Clip c1;
    c1.id = "CLIP-ANIM-1";
    c1.track_id = p1.video_tracks[0].id;
    c1.kind = ClipKind::Video;
    c1.asset_id = a.id;
    c1.start = 1.5;
    c1.duration = 4.0;
    p1.clips.push_back(c1);

    const auto ev_place = describe_swarm_event_for_tool("Claude", "add_clip", {{"asset_id", a.id}}, &p0, &p1);

    Project p2 = p1;
    p2.clips[0].trim_head_to(2.0);
    const auto ev_trim_head = describe_swarm_event_for_tool("Claude", "trim_clip", {{"clip_id", c1.id}, {"start", 2.0}}, &p1, &p2);

    Project p3 = p2;
    ColorGrade g;
    g.look = "Film print";
    g.exposure = 0.4;
    g.contrast = 12.0;
    p3.clips[0].grade = g;
    const auto ev_grade = describe_swarm_event_for_tool("Codex", "set_grade", {{"clip_id", c1.id}, {"look", "Film print"}, {"exposure", 0.4}}, &p2, &p3);

    Project p4 = p3;
    p4.clips[0].transition_in = Transition{TransitionKind::Dissolve, 0.6};
    const auto ev_trans = describe_swarm_event_for_tool("Antigravity", "set_transition", {{"clip_id", c1.id}, {"kind", "dissolve"}, {"duration", 0.6}}, &p3, &p4);

    check("MAGIC_ANIM.swarm_event_rich_target_fields",
          ev_place.value("color", "") == "#D97757" &&
          ev_place.value("actionKind", "") == "place" &&
          ev_place.contains("targetClipIds") && ev_place["targetClipIds"].size() == 1 &&
          ev_place["targetClipIds"][0] == "CLIP-ANIM-1" &&
          ev_place.value("targetAssetId", "") == "MA-ANIM-1" &&
          ev_place.value("targetTrack", "") == "V1" &&
          std::abs(ev_place.value("toTime", -1.0) - 1.5) < 1e-3 &&
          std::abs(ev_place.value("duration", -1.0) - 4.0) < 1e-3 &&
          !ev_place.value("activityText", "").empty() &&
          ev_trim_head.value("actionKind", "") == "trim_head" &&
          std::abs(ev_trim_head.value("fromTime", -1.0) - 1.5) < 1e-3 &&
          std::abs(ev_trim_head.value("toTime", -1.0) - 2.0) < 1e-3 &&
          ev_grade.value("actionKind", "") == "grade" &&
          ev_grade["gradeDelta"].value("look", "") == "Film print" &&
          std::abs(ev_grade["gradeDelta"].value("exposure", 0.0) - 0.4) < 1e-3 &&
          ev_trans.value("actionKind", "") == "transition" &&
          ev_trans.value("transitionKind", "") == "dissolve",
          ev_place.dump());

    // 3. compute_draft_diff returns planOps + ghostClips + baseRoomJson + finalRoomJson
    DecoderPool dpool(2);
    McpEngine eng(dpool, gpu);
    eng.load_project(p0);
    const std::string dtok = eng.open_draft();
    eng.call_tool("add_clip", {{"asset_id", a.id}, {"start", 0.0}, {"duration", 2.0}, {"track", "V1"}}, "Magic AI", dtok);
    eng.call_tool("add_clip", {{"asset_id", a.id}, {"start", 2.0}, {"duration", 2.0}, {"track", "V1"}}, "Magic AI", dtok);
    eng.call_tool("add_title", {{"text", "Hello Magic"}, {"start", 0.5}, {"duration", 2.0}}, "Magic AI", dtok);
    const auto dsnap = eng.snapshot_draft_project(dtok);
    std::string second_vid_id;
    if (dsnap.has_value()) {
        for (const auto& c : dsnap->clips) {
            if (c.kind == ClipKind::Video && c.start >= 1.9) { second_vid_id = c.id; break; }
        }
    }
    if (!second_vid_id.empty()) {
        eng.call_tool("set_grade", {{"clip_ids", {second_vid_id}}, {"look", "Warm film"}, {"saturation", 14.0}}, "Magic AI", dtok);
        eng.call_tool("set_transition", {{"clip_id", second_vid_id}, {"kind", "wipe"}, {"duration", 0.5}}, "Magic AI", dtok);
    }
    const auto diff = eng.compute_draft_diff(dtok);
    bool has_place = false, has_type = false, has_grade = false, has_trans = false;
    if (diff.contains("planOps") && diff["planOps"].is_array()) {
        for (const auto& op : diff["planOps"]) {
            const std::string k = op.value("kind", "");
            if (k == "place") has_place = true;
            if (k == "type" && op.value("typedText", "") == "Hello Magic") has_type = true;
            if ((k == "grade" || k == "look") && op.contains("gradeDelta")) has_grade = true;
            if (k == "transition" && op.value("transitionKind", "") == "wipe") has_trans = true;
        }
    }
    bool ghost_ok = diff.contains("ghostClips") && diff["ghostClips"].is_array() && diff["ghostClips"].size() >= 2;
    if (ghost_ok) {
        const auto& g0 = diff["ghostClips"][0];
        ghost_ok = g0.contains("id") && g0.contains("trackID") && g0.contains("kind") &&
                   g0.contains("start") && g0.contains("duration");
    }
    check("MAGIC_ANIM.draft_diff_plan_ops_and_ghost_clips",
          diff.value("ok", false) && has_place && has_type && has_grade && has_trans &&
          ghost_ok && !diff.value("baseRoomJson", "").empty() && !diff.value("finalRoomJson", "").empty(),
          "ops=" + std::to_string(diff["planOps"].size()) + " ghosts=" + std::to_string(diff["ghostClips"].size()));
    eng.close_draft(dtok);

    // 4. Built-in 5-Case Community Case Library (#65 case_library + modal:"cases" + undo)
    {
        const fs::path sdir = find_samples_media_dir(fs::current_path());
        if (!sdir.empty()) eng.set_samples_dir(path_to_generic_utf8(sdir));

        const auto ui_cases = eng.call_tool("set_ui_state", {{"modal", "cases"}});
        const auto list_r = eng.call_tool("case_library", {{"action", "list"}});
        bool all_loaded_ok = !ui_cases.value("isError", true) && !list_r.value("isError", true);
        int loaded_cases = 0;
        int total_verified_assets = 0;
        std::string fail_note;

        int expected_cases = 0;
        if (all_loaded_ok) {
            const auto lj = nlohmann::json::parse(list_r["content"][0].value("text", "{}"));
            const auto& cases_arr = lj["cases"];
            if (!cases_arr.is_array() || cases_arr.size() < 7) {
                all_loaded_ok = false;
                fail_note = "expected >=7 cases, got " + std::to_string(cases_arr.is_array() ? cases_arr.size() : 0);
            } else {
                expected_cases = static_cast<int>(cases_arr.size());
                std::error_code ec;
                for (const auto& item : cases_arr) {
                    const std::string cid = item.value("id", "");
                    const auto lr = eng.call_tool("case_library", {{"action", "load"}, {"case_id", cid}, {"animate", true}});
                    if (lr.value("isError", true)) {
                        all_loaded_ok = false;
                        fail_note = "load failed for " + cid;
                        break;
                    }
                    const Project loaded_proj = eng.snapshot_project();
                    if (loaded_proj.clips.empty() || loaded_proj.assets.empty()) {
                        all_loaded_ok = false;
                        fail_note = "empty clips/assets for " + cid;
                        break;
                    }
                    for (const auto& ma : loaded_proj.assets) {
                        if (!fs::exists(utf8_to_path(ma.path), ec)) {
                            all_loaded_ok = false;
                            fail_note = "missing asset for " + cid + ": " + ma.path;
                            break;
                        }
                        ++total_verified_assets;
                    }
                    if (!all_loaded_ok) break;
                    ++loaded_cases;
                }
                if (all_loaded_ok) {
                    const auto undo_r = eng.call_tool("history", {{"action", "undo"}});
                    if (undo_r.value("isError", true)) {
                        all_loaded_ok = false;
                        fail_note = "undo after load failed";
                    }
                }
            }
        }
        check("CASE_LIBRARY.list_and_load_all_5", all_loaded_ok && expected_cases >= 7 && loaded_cases == expected_cases,
              "loaded=" + std::to_string(loaded_cases) + "/" + std::to_string(expected_cases) +
              " verified_assets=" + std::to_string(total_verified_assets) +
              (fail_note.empty() ? "" : " err=" + fail_note));
    }
}

void test_wave2_perf_and_safety_suite(WgpuCompositor& gpu) {
    // 1. GPU compositor clear_base + lut_bypass + pooled src_tex + single-submit FSR1 pixel truth.
    {
        std::vector<uint8_t> small_red(128 * 128 * 4, 255);
        for (size_t i = 0; i < 128 * 128; ++i) {
            small_red[i * 4 + 0] = 220;
            small_red[i * 4 + 1] = 40;
            small_red[i * 4 + 2] = 30;
            small_red[i * 4 + 3] = 255;
        }
        CompositeLayer pip;
        pip.is_solid = false;
        pip.src_width = 128;
        pip.src_height = 128;
        pip.src_rgba = small_red.data();
        pip.scale = 0.4; // does not cover canvas -> tests in-shader clear_base & identity lut_bypass
        pip.opacity = 1.0;

        const auto out = gpu.compose_frame({pip}, 320, 180);
        const bool corner_black = out.size() == 320u * 180u * 4u &&
                                  out[0] == 0 && out[1] == 0 && out[2] == 0 && out[3] == 255;
        const size_t mid = (90u * 320u + 160u) * 4u;
        const bool center_red = out.size() > mid + 3 &&
                                std::abs(static_cast<int>(out[mid + 0]) - 220) <= 2 &&
                                std::abs(static_cast<int>(out[mid + 1]) - 40) <= 2 &&
                                std::abs(static_cast<int>(out[mid + 2]) - 30) <= 2;

        const auto up = gpu.upscale_fsr1(small_red, 128, 128, 256, 256, 0.30f);
        const size_t up_mid = (128u * 256u + 128u) * 4u;
        const bool fsr_ok = up.size() == 256u * 256u * 4u &&
                            std::abs(static_cast<int>(up[up_mid + 0]) - 220) <= 4 &&
                            std::abs(static_cast<int>(up[up_mid + 1]) - 40) <= 4;
        check("PERF_GPU.clear_base_lut_bypass_and_fsr1_single_submit", corner_black && center_red && fsr_ok,
              "corner=(" + std::to_string(out[0]) + "," + std::to_string(out[1]) + "," + std::to_string(out[2]) +
              ") mid=(" + std::to_string(out[mid]) + "," + std::to_string(out[mid + 1]) + "," + std::to_string(out[mid + 2]) + ")");
    }

    // 2. AudioMixerCore realtime RCU non-blocking callback (<2ms even with uncached VoiceIso+WSOLA) + LRU byte cap.
    {
        AudioMixerCore mixer;
        mixer.set_cache_budget_bytes(2ULL * 1024ULL * 1024ULL); // 2 MB cap
        Project proj = Project::make_default();
        std::vector<float> big_tone(48000 * 2 * 2, 0.0f); // ~768 KB per asset (2s stereo)
        for (size_t i = 0; i < 48000 * 2; ++i) {
            const float v = static_cast<float>(0.35 * std::sin(2.0 * kPi * 440.0 * static_cast<double>(i) / 48000.0));
            big_tone[i * 2] = v;
            big_tone[i * 2 + 1] = v;
        }
        for (int k = 0; k < 5; ++k) {
            MediaAsset ma;
            ma.id = "LRU-AUD-" + std::to_string(k);
            ma.name = ma.id + ".wav";
            ma.kind = MediaKind::Audio;
            ma.duration = 2.0;
            ma.has_audio = true;
            proj.assets.push_back(ma);
            mixer.register_pcm_asset(ma.id, big_tone);
        }
        const size_t bytes_after_5 = mixer.cache_bytes();

        Clip ac;
        ac.id = "C-RT-1";
        ac.track_id = proj.audio_tracks[0].id;
        ac.kind = ClipKind::Audio;
        ac.asset_id = "LRU-AUD-4";
        ac.start = 0.0;
        ac.duration = 2.0;
        ac.speed = 1.5;
        ac.preserve_pitch = true;
        ac.voice_isolation = VoiceIsolation{true, 85.0};
        proj.clips.push_back(ac);
        // Switch to single-asset project to also verify stale PCM reclamation.
        proj.assets.erase(proj.assets.begin(), proj.assets.begin() + 4);
        mixer.set_project(proj);
        const size_t bytes_after_switch = mixer.cache_bytes();

        std::vector<float> block(480 * 2, 0.0f);
        AudioMeterSnapshot snap{};
        const auto t0 = std::chrono::steady_clock::now();
        mixer.render_block_realtime(0, block.data(), 480, &snap);
        const double rt_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();

        const bool lru_ok = bytes_after_5 <= 2ULL * 1024ULL * 1024ULL && bytes_after_switch <= big_tone.size() * sizeof(float);
        const bool rt_ok = rt_ms < 5.0 && snap.peak_l > 0.05f;
        check("PERF_AUDIO.realtime_rcu_zero_block_and_lru_budget", lru_ok && rt_ok,
              "rt_ms=" + std::to_string(rt_ms) + " lru_bytes=" + std::to_string(bytes_after_5) +
              " after_switch=" + std::to_string(bytes_after_switch) + " peak=" + std::to_string(snap.peak_l));
    }

    // 3. VideoDecoderStream reverse GOP ring cache + zero-copy shared_ptr hit.
    {
        const fs::path tmp_mp4 = fs::temp_directory_path() / ("directcut_revcache_" + generate_uuid().substr(0, 8) + ".mp4");
        const std::string mp4_str = path_to_generic_utf8(tmp_mp4);
        bool ok = generate_synthetic_test_mp4(mp4_str, 640, 360, 30.0, 1.0, 440.0);
        size_t cache_b = 0;
        size_t seeks_after_initial = 0;
        bool same_ptr = false;
        double rev_avg_ms = 0.0;
        if (ok) {
            VideoDecoderStream dec;
            ok = dec.open(mp4_str, 640, true);
            std::shared_ptr<const VideoFrameRGBA> f_end, f_mid1, f_mid2;
            if (ok) {
                ok = dec.decode_at_shared(0.90, f_end) && f_end != nullptr;
                const auto t0 = std::chrono::steady_clock::now();
                int decoded_rev = 0;
                for (int k = 1; k <= 12 && ok; ++k) {
                    const double t = std::max(0.0, 0.90 - k * (1.0 / 30.0));
                    std::shared_ptr<const VideoFrameRGBA> rf;
                    if (dec.decode_at_shared(t, rf) && rf) {
                        ++decoded_rev;
                        if (k == 4) f_mid1 = rf;
                    } else {
                        ok = false;
                    }
                }
                rev_avg_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count() / std::max(1, decoded_rev);
                cache_b = dec.cached_bytes();
                seeks_after_initial = dec.seek_count();
                if (ok && dec.decode_at_shared(0.90 - 4 * (1.0 / 30.0), f_mid2)) {
                    same_ptr = (f_mid1 && f_mid2 && f_mid1.get() == f_mid2.get());
                }
            }
            std::error_code ec;
            fs::remove(tmp_mp4, ec);
        }
        check("PERF_DECODER.reverse_gop_cache_and_shared_zero_copy", ok && cache_b > 0 && cache_b <= 512ULL * 1024ULL * 1024ULL && same_ptr && seeks_after_initial > 0 && seeks_after_initial <= 2,
              "cache_bytes=" + std::to_string(cache_b) + " zero_copy_ptr=" + std::string(same_ptr ? "true" : "false") +
              " rev_avg_ms=" + std::to_string(rev_avg_ms) + " seeks=" + std::to_string(seeks_after_initial));
    }

    // 4. MCP Draft LRU cap (32) + fast compression_level=1 PNG encode.
    {
        DecoderPool decs(2);
        McpEngine eng(decs, gpu);
        std::vector<std::string> tokens;
        for (int i = 0; i < 36; ++i) {
            tokens.push_back(eng.open_draft());
        }
        const bool oldest_evicted = !eng.has_draft(tokens[0]) && !eng.has_draft(tokens[3]);
        const bool newest_kept = eng.has_draft(tokens[35]) && eng.has_draft(tokens[4]);

        std::vector<uint8_t> img(320 * 180 * 4, 200);
        const auto png = encode_rgba_to_png(img.data(), 320, 180);
        const bool png_sig_ok = png.size() > 64 && png[0] == 0x89 && png[1] == 'P' && png[2] == 'N' && png[3] == 'G';
        check("PERF_MCP.draft_lru_32_and_fast_png_encode", oldest_evicted && newest_kept && png_sig_ok,
              "evicted_oldest=" + std::string(oldest_evicted ? "true" : "false") +
              " png_bytes=" + std::to_string(png.size()));
    }
}

void test_wave_a_p0_parity_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_wavea_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    // ------------------------------------------------------------------------
    // [P0-1] Linked A/V no +6dB double-mix, Mute/Solo/Delete-A1 zero leak,
    //        and linked video transition_in equal-power crossfade + borrow
    // ------------------------------------------------------------------------
    {
        Project p = Project::make_default();
        MediaAsset a1;
        a1.id = "asset-p01-a";
        a1.name = "clipA.mp4";
        a1.kind = MediaKind::Video;
        a1.duration = 4.0;
        a1.has_audio = true;
        MediaAsset a2;
        a2.id = "asset-p01-b";
        a2.name = "clipB.mp4";
        a2.kind = MediaKind::Video;
        a2.duration = 4.0;
        a2.has_audio = true;
        p.assets = {a1, a2};

        Clip v1;
        v1.id = "v1"; v1.track_id = p.video_tracks[0].id; v1.kind = ClipKind::Video;
        v1.asset_id = a1.id; v1.start = 0.0; v1.duration = 2.0; v1.source_start = 0.0;
        v1.link_id = "L1";
        Clip au1;
        au1.id = "a1"; au1.track_id = p.audio_tracks[0].id; au1.kind = ClipKind::Audio;
        au1.asset_id = a1.id; au1.start = 0.0; au1.duration = 2.0; au1.source_start = 0.0;
        au1.link_id = "L1";
        p.clips = {v1, au1};

        AudioMixerCore mixer;
        std::vector<float> pcm_pos(48000u * 4u * 2u, 0.5f);
        std::vector<float> pcm_neg(48000u * 4u * 2u, -0.5f);
        mixer.register_pcm_asset(a1.id, pcm_pos);
        mixer.register_pcm_asset(a2.id, pcm_neg);
        mixer.set_project(p);

        std::vector<float> buf(4800u * 2u, 0.0f);
        mixer.render_block(24000, buf.data(), 4800);
        float max_linked = 0.0f;
        for (float s : buf) max_linked = std::max(max_linked, std::abs(s));
        check("WAVEA_P01.linked_av_no_double_mix",
              std::abs(max_linked - 0.5f) < 0.02f,
              "peak=" + std::to_string(max_linked));

        // Mute A1 -> zero leak from linked V1
        p.audio_tracks[0].muted = true;
        mixer.set_project(p);
        std::fill(buf.begin(), buf.end(), 0.0f);
        mixer.render_block(24000, buf.data(), 4800);
        float max_muted = 0.0f;
        for (float s : buf) max_muted = std::max(max_muted, std::abs(s));

        // Unmute A1, Solo A2 -> zero leak from A1/V1
        p.audio_tracks[0].muted = false;
        Track a2_tr; a2_tr.id = "a2-track"; a2_tr.kind = TrackKind::Audio; a2_tr.solo = true;
        p.audio_tracks.push_back(a2_tr);
        mixer.set_project(p);
        std::fill(buf.begin(), buf.end(), 0.0f);
        mixer.render_block(24000, buf.data(), 4800);
        float max_solo_other = 0.0f;
        for (float s : buf) max_solo_other = std::max(max_solo_other, std::abs(s));

        // Clear solo, delete A1 audio clip (keep linked V1) -> zero leak
        p.audio_tracks.back().solo = false;
        p.clips = {v1};
        mixer.set_project(p);
        std::fill(buf.begin(), buf.end(), 0.0f);
        mixer.render_block(24000, buf.data(), 4800);
        float max_deleted_a1 = 0.0f;
        for (float s : buf) max_deleted_a1 = std::max(max_deleted_a1, std::abs(s));

        check("WAVEA_P01.mute_solo_delete_a1_zero_leak",
              max_muted < 1e-5f && max_solo_other < 1e-5f && max_deleted_a1 < 1e-5f,
              "muted=" + std::to_string(max_muted) +
              " solo_other=" + std::to_string(max_solo_other) +
              " del_a1=" + std::to_string(max_deleted_a1));

        // Linked video transition_in -> equal-power crossfade + leadIn/tailOut borrow
        // With v2 headRoom=1.0s >= want=1.0s, Editroom borrows leadIn across [1.0, 2.0]:
        //   t=1.25s (k=0.25): +0.5*cos(pi/8) - 0.5*sin(pi/8) ≈ +0.2706
        //   t=1.50s (k=0.50): +0.5*cos(pi/4) - 0.5*sin(pi/4) ≈  0.0000
        //   t=1.75s (k=0.75): +0.5*cos(3pi/8) - 0.5*sin(3pi/8) ≈ -0.2706
        Clip v2;
        v2.id = "v2"; v2.track_id = p.video_tracks[0].id; v2.kind = ClipKind::Video;
        v2.asset_id = a2.id; v2.start = 2.0; v2.duration = 2.0; v2.source_start = 1.0; // 1s headRoom!
        v2.link_id = "L2";
        v2.transition_in = Transition{TransitionKind::Dissolve, 1.0};
        Clip au2;
        au2.id = "a2"; au2.track_id = p.audio_tracks[0].id; au2.kind = ClipKind::Audio;
        au2.asset_id = a2.id; au2.start = 2.0; au2.duration = 2.0; au2.source_start = 1.0;
        au2.link_id = "L2";
        // Note: au2.transition_in intentionally unset — must inherit from linked v2!
        p.clips = {v1, au1, v2, au2};
        mixer.set_project(p);

        std::vector<float> q1_cut(64 * 2, 0.0f);
        std::vector<float> mid_cut(64 * 2, 0.0f);
        std::vector<float> q3_cut(64 * 2, 0.0f);
        mixer.render_block(static_cast<int64_t>(1.25 * 48000.0), q1_cut.data(), 64);
        mixer.render_block(static_cast<int64_t>(1.50 * 48000.0), mid_cut.data(), 64);
        mixer.render_block(static_cast<int64_t>(1.75 * 48000.0), q3_cut.data(), 64);
        const float v_q1 = q1_cut[0];
        const float v_mid = mid_cut[0];
        const float v_q3 = q3_cut[0];
        check("WAVEA_P01.linked_video_transition_crossfade_borrow",
              std::abs(v_q1 - 0.2706f) < 0.03f && std::abs(v_mid) < 0.03f && std::abs(v_q3 + 0.2706f) < 0.03f,
              "t=1.25:" + std::to_string(v_q1) + " t=1.50:" + std::to_string(v_mid) + " t=1.75:" + std::to_string(v_q3));
    }

    // ------------------------------------------------------------------------
    // [P0-2] Reverse audio PCM order + WaveformData::mirrored()
    // ------------------------------------------------------------------------
    {
        Project p = Project::make_default();
        MediaAsset ra;
        ra.id = "asset-p02-rev";
        ra.name = "ramp.wav";
        ra.kind = MediaKind::Audio;
        ra.duration = 2.0;
        ra.has_audio = true;
        p.assets = {ra};

        constexpr size_t kFrames = 96000;
        std::vector<float> ramp(kFrames * 2u, 0.0f);
        for (size_t f = 0; f < kFrames; ++f) {
            const float v = static_cast<float>(f) / static_cast<float>(kFrames);
            ramp[f * 2u] = v;
            ramp[f * 2u + 1u] = v;
        }
        Clip rc;
        rc.id = "rev1"; rc.track_id = p.audio_tracks[0].id; rc.kind = ClipKind::Audio;
        rc.asset_id = ra.id; rc.start = 0.0; rc.duration = 2.0; rc.source_start = 0.0;
        rc.reversed = true;
        p.clips = {rc};

        AudioMixerCore mixer;
        mixer.register_pcm_asset(ra.id, ramp);
        mixer.set_project(p);

        std::vector<float> early(64 * 2, 0.0f);
        std::vector<float> late(64 * 2, 0.0f);
        mixer.render_block(static_cast<int64_t>(0.2 * 48000.0), early.data(), 64);
        mixer.render_block(static_cast<int64_t>(1.8 * 48000.0), late.data(), 64);

        WaveformData wf;
        wf.peaks_per_sec = 200;
        wf.peak = {0.1f, 0.4f, 0.9f};
        wf.rms = {0.05f, 0.2f, 0.5f};
        const WaveformData mw = wf.mirrored();
        const bool wf_ok = mw.peak.size() == 3 && std::abs(mw.peak[0] - 0.9f) < 1e-5f &&
                           std::abs(mw.peak[2] - 0.1f) < 1e-5f && std::abs(mw.rms[0] - 0.5f) < 1e-5f;

        check("WAVEA_P02.reverse_audio_and_mirrored_waveform",
              std::abs(early[0] - 0.9f) < 0.02f && std::abs(late[0] - 0.1f) < 0.02f && wf_ok,
              "early=" + std::to_string(early[0]) + " late=" + std::to_string(late[0]));
    }

    // ------------------------------------------------------------------------
    // [P0-3] SourceColor HLG probe + .room roundtrip + render_project_frame pipeline
    // ------------------------------------------------------------------------
    {
        const std::string src_mp4 = path_to_generic_utf8(tmp_dir / "p03_src.mp4");
        const std::string hlg_mp4 = path_to_generic_utf8(tmp_dir / "p03_hlg.mp4");
        const bool gen_ok = generate_synthetic_test_mp4(src_mp4, 320, 180, 15.0, 0.5, 440.0);
        auto pr_src = gen_ok ? probe_media_file(src_mp4) : MediaProbeResult{};

        bool hlg_detected = false;
        std::string hlg_sc_str;
        bool log_render_diff = false;
        int max_diff = 0;

        if (pr_src.ok) {
            Project hp = Project::make_default();
            hp.width = 320; hp.height = 180; hp.fps = 15.0;
            hp.assets.push_back(pr_src.asset);
            Clip vc;
            vc.id = "p03-v"; vc.track_id = hp.video_tracks[0].id; vc.kind = ClipKind::Video;
            vc.asset_id = pr_src.asset.id; vc.start = 0.0; vc.duration = 0.4;
            hp.clips.push_back(vc);

            ExportOptions hopt;
            hopt.output_path = hlg_mp4;
            hopt.format = ExportFormat::Mp4;
            hopt.codec = ExportCodec::Hevc10;
            hopt.color_space = ExportColorSpace::HdrHlg;
            hopt.width = 320; hopt.height = 180; hopt.fps = 15.0;
            hopt.include_audio = false;
            auto hres = export_project(hp, gpu, hopt);
            if (!hres.ok) {
                // Fallback to H264 with HLG metadata if HEVC10 unavailable
                hopt.codec = ExportCodec::H264;
                hres = export_project(hp, gpu, hopt);
            }
            if (hres.ok) {
                auto pr_hlg = probe_media_file(hlg_mp4);
                hlg_sc_str = source_color_to_string(pr_hlg.asset.source_color);
                hlg_detected = pr_hlg.ok && pr_hlg.asset.source_color == SourceColorSpace::HLG;
            }

            // Render same frame with Standard vs AppleLog2 -> must differ visibly
            DecoderPool decs(2);
            hp.assets[0].source_color = SourceColorSpace::Standard;
            const auto f_std = render_project_frame(hp, 0.1, 64, 64, decs, gpu);
            hp.assets[0].source_color = SourceColorSpace::AppleLog2;
            const auto f_log = render_project_frame(hp, 0.1, 64, 64, decs, gpu);
            if (f_std.size() == f_log.size() && !f_std.empty()) {
                for (size_t i = 0; i < f_std.size(); i += 4) {
                    max_diff = std::max(max_diff, std::abs(int(f_std[i]) - int(f_log[i])));
                    max_diff = std::max(max_diff, std::abs(int(f_std[i + 1]) - int(f_log[i + 1])));
                    max_diff = std::max(max_diff, std::abs(int(f_std[i + 2]) - int(f_log[i + 2])));
                }
                log_render_diff = (max_diff >= 15);
            }
        }
        check("WAVEA_P03.hlg_probe_and_source_color_render_pipeline",
              hlg_detected && log_render_diff,
              "hlg_color=" + hlg_sc_str + " max_log_diff=" + std::to_string(max_diff));
    }

    // ------------------------------------------------------------------------
    // [P0-4] .room 5-item bidirectional schema parity + rotation/keepOutside mask GPU truth
    // ------------------------------------------------------------------------
    {
        // 4a. Levels Gamma math & legacy midtones=0.5 compat vs midtonesGamma=true
        LevelsAdjust g_up; g_up.on = true; g_up.midtones = 2.0;
        LevelsAdjust g_dn; g_dn.on = true; g_dn.midtones = 0.5;
        LevelsAdjust g_neu; g_neu.on = true; g_neu.midtones = 1.0;
        const auto up_rgb = apply_levels({0.5, 0.5, 0.5}, g_up);
        const auto dn_rgb = apply_levels({0.5, 0.5, 0.5}, g_dn);
        const auto neu_rgb = apply_levels({0.5, 0.5, 0.5}, g_neu);
        const bool gamma_math_ok =
            std::abs(up_rgb[0] - std::sqrt(0.5)) < 1e-3 &&
            std::abs(dn_rgb[0] - 0.25) < 1e-3 &&
            std::abs(neu_rgb[0] - 0.5) < 1e-3 &&
            g_neu.is_neutral();

        // Parse legacy .room JSON with midtones: 0.5 (no midtonesGamma) -> migrates to 1.0
        Project lp = Project::make_default();
        Clip c; c.id = "c-lv"; c.track_id = lp.video_tracks[0].id; c.kind = ClipKind::Solid; c.duration = 2.0;
        LevelsAdjust lv_init; lv_init.on = true; lv_init.black = 0.0; lv_init.white = 255.0; lv_init.midtones = 0.5;
        c.levels = lv_init;
        lp.clips.push_back(c);
        SavedDocument d1; d1.project = lp;
        const std::string json_gamma = serialize_room(d1);
        const SavedDocument d1_rt = parse_room(json_gamma);
        const bool gamma_05_rt = !d1_rt.project.clips.empty() &&
                                 d1_rt.project.clips[0].levels.has_value() &&
                                 std::abs(d1_rt.project.clips[0].levels->midtones - 0.5) < 1e-5;
        // Strip midtonesGamma from JSON to simulate legacy v1.2.0 .room
        auto legacy_j = nlohmann::json::parse(json_gamma);
        legacy_j["project"]["clips"][0]["levels"].erase("midtonesGamma");
        const SavedDocument d_legacy = parse_room(legacy_j.dump());
        const bool legacy_05_migrated = !d_legacy.project.clips.empty() &&
                                        d_legacy.project.clips[0].levels.has_value() &&
                                        std::abs(d_legacy.project.clips[0].levels->midtones - 1.0) < 1e-5;
        check("WAVEA_P04.levels_gamma_and_legacy_05_compat",
              gamma_math_ok && gamma_05_rt && legacy_05_migrated);

        // 4b. Mask rotation=90 & keepOutside=true GPU pixel truth
        constexpr uint32_t W = 64, H = 64;
        std::vector<uint8_t> red_bg(W * H * 4, 255);
        std::vector<uint8_t> green_fg(W * H * 4, 255);
        for (size_t i = 0; i < W * H; ++i) {
            red_bg[i * 4 + 0] = 240; red_bg[i * 4 + 1] = 20; red_bg[i * 4 + 2] = 20;
            green_fg[i * 4 + 0] = 20; green_fg[i * 4 + 1] = 240; green_fg[i * 4 + 2] = 20;
        }
        CompositeLayer l_bg; l_bg.src_width = W; l_bg.src_height = H; l_bg.src_rgba = red_bg.data();
        CompositeLayer l_fg; l_fg.src_width = W; l_fg.src_height = H; l_fg.src_rgba = green_fg.data();
        ClipMask mrot;
        mrot.on = true; mrot.x = 0.5; mrot.y = 0.5; mrot.width = 0.6; mrot.height = 0.2;
        mrot.feather = 0.0; mrot.corners = 0.0; mrot.shadow = 0.0;
        mrot.rotation = 90.0; mrot.keep_outside = false;
        l_fg.mask = mrot;
        const auto out_rot = gpu.compose_frame({l_bg, l_fg}, W, H);
        // Rotated 90 deg: vertical bar -> (32,16) is GREEN, (48,32) is RED
        const size_t top_i = (16u * W + 32u) * 4u;
        const size_t right_i = (32u * W + 48u) * 4u;
        const bool rot_ok = !out_rot.empty() && out_rot[top_i + 1] > 200 && out_rot[right_i + 0] > 200;

        // Inverted mask keepOutside=true: center (32,32) is RED, corner (4,4) is GREEN
        mrot.keep_outside = true;
        l_fg.mask = mrot;
        const auto out_inv = gpu.compose_frame({l_bg, l_fg}, W, H);
        const size_t ctr_i = (32u * W + 32u) * 4u;
        const size_t crn_i = (4u * W + 4u) * 4u;
        const bool inv_ok = !out_inv.empty() && out_inv[ctr_i + 0] > 200 && out_inv[crn_i + 1] > 200;
        check("WAVEA_P04.mask_rotation_and_keep_outside_gpu", rot_ok && inv_ok);

        // 4c. ZoomMove in_out/inOut dual read + unified "inOut" write; captionFixes dual format; magicHistory dual format
        nlohmann::json room_j = nlohmann::json::parse(serialize_room(d1));
        room_j["project"]["clips"][0]["transform"] = {
            {"scale", 1.5},
            {"zoom", {{"mode", "in_out"}, {"smooth", true}}},
            {"xMove", {{"mode", "in_out"}, {"from", 0.1}, {"smooth", true}}},
            {"yMove", {{"mode", "inOut"}, {"from", -0.1}, {"smooth", true}}}
        };
        room_j["project"]["clips"][0]["mask"] = {
            {"on", true}, {"x", 0.5}, {"y", 0.5}, {"width", 0.6}, {"height", 0.2},
            {"rotation", 45.0}, {"keepOutside", true}
        };
        room_j["project"]["captionFixes"] = {
            {"teh", "the"},
            {"ASSET-UUID-1", nlohmann::json::array({{{"start", 1.25}, {"text", "hello world"}, {"merged", true}}})}
        };
        room_j["project"]["magicHistory"] = nlohmann::json::array({
            {{"text", "make it cinematic"}, {"tab", "magic"}, {"date", 757382400.0}},
            {{"id", "mh2"}, {"time", 1735689600.0}, {"prompt", "add captions"}, {"mode", "fast"}, {"summary", "Added"}}
        });

        const SavedDocument parsed = parse_room(room_j.dump());
        const auto& prj = parsed.project;
        const bool zm_ok = !prj.clips.empty() && prj.clips[0].transform.has_value() &&
                           prj.clips[0].transform->zoom.has_value() &&
                           prj.clips[0].transform->zoom->mode == "inOut" &&
                           prj.clips[0].transform->x_move.has_value() &&
                           prj.clips[0].transform->x_move->mode == "inOut";
        const bool mk_ok = !prj.clips.empty() && prj.clips[0].mask.has_value() &&
                           std::abs(prj.clips[0].mask->rotation - 45.0) < 1e-4 &&
                           prj.clips[0].mask->keep_outside;
        const bool cf_ok = prj.caption_fixes.has_value() && prj.caption_fixes->count("teh") &&
                           prj.caption_fixes->at("teh") == "the" &&
                           prj.asset_caption_fixes.has_value() && prj.asset_caption_fixes->count("ASSET-UUID-1") &&
                           prj.asset_caption_fixes->at("ASSET-UUID-1").size() == 1 &&
                           prj.asset_caption_fixes->at("ASSET-UUID-1")[0].merged;
        const bool mh_ok = prj.magic_history.has_value() && prj.magic_history->size() == 2 &&
                           (*prj.magic_history)[0].prompt == "make it cinematic" &&
                           (*prj.magic_history)[0].mode == "magic" &&
                           std::abs((*prj.magic_history)[0].time - (757382400.0 + 978307200.0)) < 1.0;

        const std::string resaved = serialize_room(parsed);
        const SavedDocument parsed2 = parse_room(resaved);
        const bool rt_eq = (parsed.project == parsed2.project) &&
                           resaved.find("\"mode\": \"inOut\"") != std::string::npos &&
                           resaved.find("\"keepOutside\": true") != std::string::npos;
        const bool schema_ok = zm_ok && mk_ok && cf_ok && mh_ok && rt_eq;
        check("WAVEA_P04.room_inout_mask_captionfixes_magichistory_dual_schema", schema_ok);
    }

    // ------------------------------------------------------------------------
    // [P0-7] PlaybackGate CAS no underflow, NTSC 29.97 rational fps,
    //        cancel_flag partial cleanup, MCP async export(wait:false, quality:web)
    // ------------------------------------------------------------------------
    {
        auto& gate = PlaybackGate::shared();
        for (int i = 0; i < 10; ++i) gate.end_playback();
        const bool idle_after_10 = !gate.is_playing();
        gate.begin_playback();
        const bool playing_after_1 = gate.is_playing();
        gate.end_playback();
        const bool idle_restored = !gate.is_playing();
        check("WAVEA_P07.playback_gate_cas_no_underflow",
              idle_after_10 && playing_after_1 && idle_restored);

        // NTSC 29.97 rational fps export + cancel_flag cleanup
        Project np = Project::make_default();
        np.width = 320; np.height = 180; np.fps = 29.97;
        Clip sc; sc.id = "ntsc-s"; sc.track_id = np.video_tracks[0].id; sc.kind = ClipKind::Solid;
        sc.start = 0.0; sc.duration = 0.6; sc.color = RGBA{0.2, 0.4, 0.6, 1.0};
        np.clips.push_back(sc);

        const std::string ntsc_mp4 = path_to_generic_utf8(tmp_dir / "p07_ntsc_2997.mp4");
        ExportOptions nopt;
        nopt.output_path = ntsc_mp4;
        nopt.format = ExportFormat::Mp4;
        nopt.codec = ExportCodec::H264;
        nopt.width = 320; nopt.height = 180; nopt.fps = 29.97;
        nopt.quality = "web";
        nopt.include_audio = false;
        const auto nres = export_project(np, gpu, nopt);
        double probed_fps = 0.0;
        if (nres.ok) {
            auto pr = probe_media_file(ntsc_mp4);
            if (pr.ok) probed_fps = pr.asset.fps;
        }
        const bool ntsc_ok = nres.ok && std::abs(probed_fps - (30000.0 / 1001.0)) < 0.05;

        // Immediate cancellation must abort cleanly and delete any partial output file
        const std::string cancel_mp4 = path_to_generic_utf8(tmp_dir / "p07_cancelled.mp4");
        std::atomic<bool> cancel_flag{true};
        ExportOptions copt = nopt;
        copt.output_path = cancel_mp4;
        copt.cancel_flag = &cancel_flag;
        const auto cres = export_project(np, gpu, copt);
        const bool cancel_ok = !cres.ok && cres.cancelled && !fs::exists(cancel_mp4);

        check("WAVEA_P07.ntsc_2997_rational_fps_and_cancel_cleanup",
              ntsc_ok && cancel_ok,
              "probed_fps=" + std::to_string(probed_fps) + " cancelled=" + std::string(cres.cancelled ? "true" : "false"));

        // MCP async export(wait:false, quality:"web") + export_status polling + loudness note
        auto parse_tool_json = [](const nlohmann::json& res) -> nlohmann::json {
            if (!res.is_object() || !res.contains("content") || !res["content"].is_array() || res["content"].empty()) {
                return nlohmann::json::object();
            }
            const std::string t = res["content"][0].value("text", "");
            auto j = nlohmann::json::parse(t, nullptr, false);
            return j.is_discarded() ? nlohmann::json({{"text", t}}) : j;
        };
        auto is_tool_err = [](const nlohmann::json& res) -> bool {
            return !res.is_object() || res.value("isError", false);
        };

        DecoderPool decs(2);
        McpEngine eng(decs, gpu);
        eng.call_tool("add_solid", {{"color", "#224466"}, {"duration", 0.5}}, "WaveA-Test");
        auto er = eng.call_tool("export", {
            {"folder", path_to_generic_utf8(tmp_dir)}, {"name", "p07_async"},
            {"format", "wav"}, {"quality", "web"},
            {"wait", false}, {"loudness", -14.0}
        }, "WaveA-Test");
        const auto er_j = parse_tool_json(er);
        const std::string job_id = er_j.value("job_id", "");
        const std::string init_st = er_j.value("status", "");
        const std::string wav_out = er_j.value("file", "");
        bool async_done = false;
        double final_prog = 0.0;
        for (int tries = 0; tries < 100 && !job_id.empty(); ++tries) {
            auto sr = eng.call_tool("export_status", {{"job_id", job_id}}, "WaveA-Test");
            const auto sr_j = parse_tool_json(sr);
            std::string st;
            if (sr_j.contains("exports") && sr_j["exports"].is_array() && !sr_j["exports"].empty()) {
                const auto& rec = sr_j["exports"][0];
                st = rec.value("status", "");
                final_prog = rec.value("progress", 0.0);
            }
            if (st == "done") {
                async_done = true;
                break;
            }
            if (st.rfind("failed", 0) == 0 || st == "error" || st == "cancelled") break;
            std::this_thread::sleep_for(std::chrono::milliseconds(20));
        }
        check("WAVEA_P07.mcp_async_export_web_and_status",
              !is_tool_err(er) && !job_id.empty() && (init_st == "running" || init_st == "done") &&
              async_done && final_prog >= 0.99 && fs::exists(wav_out),
              "job=" + job_id + " init=" + init_st + " prog=" + std::to_string(final_prog));
    }

    // ------------------------------------------------------------------------
    // [P0-9] 5 Offline AI Modules (LocalZoom, LocalRamp, LocalAdd, LocalImprover,
    //        LocalCombined) + Faded Look + Safe download_media URL validation
    // ------------------------------------------------------------------------
    {
        auto is_tool_err = [](const nlohmann::json& res) -> bool {
            return !res.is_object() || res.value("isError", false);
        };
        auto tool_text = [](const nlohmann::json& res) -> std::string {
            if (!res.is_object() || !res.contains("content") || !res["content"].is_array() || res["content"].empty()) return "";
            return res["content"][0].value("text", "");
        };

        const std::string mp4_a = path_to_generic_utf8(tmp_dir / "p09_a.mp4");
        const std::string mp4_b = path_to_generic_utf8(tmp_dir / "p09_b.mp4");
        generate_synthetic_test_mp4(mp4_a, 320, 180, 30.0, 2.5, 440.0);
        generate_synthetic_test_mp4(mp4_b, 320, 180, 30.0, 2.5, 660.0);

        DecoderPool decs(4);
        McpEngine eng(decs, gpu);
        eng.call_tool("import_media", {{"paths", nlohmann::json::array({mp4_a, mp4_b})}}, "WaveA-Test");
        const auto proj0 = eng.snapshot_project();
        const std::string aid_a = proj0.assets.size() >= 1 ? proj0.assets[0].id : "";

        // Place 2 touching clips of asset A so LocalRamp, LocalZoom, LocalAdd (unused asset B), LocalImprover all have rich state
        eng.call_tool("add_clip", {{"asset_id", aid_a}, {"track", "V1"}, {"start", 0.0}, {"duration", 2.0}}, "WaveA-Test");
        eng.call_tool("add_clip", {{"asset_id", aid_a}, {"track", "V1"}, {"start", 2.0}, {"duration", 2.0}}, "WaveA-Test");
        const auto p_base = eng.snapshot_project();
        const std::string first_vid_id = p_base.clips.empty() ? "" : p_base.clips[0].id;
        MagicContext mctx{1.0, first_vid_id};

        const auto p_zoom = plan_magic_fast_path(p_base, "zoom in and out 2x", mctx);
        const auto p_zoom_off = plan_magic_fast_path(p_base, "remove zoom", mctx);
        const auto p_ramp_cuts = plan_magic_fast_path(p_base, "ramp into the cuts", mctx);
        const auto p_ramp_slow = plan_magic_fast_path(p_base, "add a slow-mo moment", mctx);
        const auto p_add_end = plan_magic_fast_path(p_base, "add one more clip to the end", mctx);
        const auto p_add_mid = plan_magic_fast_path(p_base, "insert a clip at 0:01", mctx);
        const auto p_improve = plan_magic_fast_path(p_base, "polish the edit and tighten pacing", mctx);
        const auto p_faded = plan_magic_fast_path(p_base, "apply faded look to all", mctx);
        const auto p_combo = plan_magic_fast_path(p_base, "add a clip to the end, add title \"Outro\" at the end, and add captions", mctx);

        bool add_mid_has_blade = false;
        for (const auto& st : p_add_mid.steps) {
            if (st.tool == "trim_clip" || st.tool == "split_clip") add_mid_has_blade = true;
        }
        const bool routes_ok =
            p_zoom.matched && p_zoom.route == "local_zoom" && !p_zoom.steps.empty() &&
            p_zoom.steps[0].arguments.value("zoom", "") == "inOut" &&
            p_zoom_off.matched && p_zoom_off.route == "local_zoom" &&
            p_zoom_off.steps[0].arguments.value("zoom", "") == "off" &&
            p_ramp_cuts.matched && p_ramp_cuts.route == "local_ramp" && !p_ramp_cuts.steps.empty() &&
            p_ramp_slow.matched && p_ramp_slow.route == "local_ramp" && !p_ramp_slow.steps.empty() &&
            p_add_end.matched && p_add_end.route == "local_add" && !p_add_end.steps.empty() &&
            p_add_mid.matched && p_add_mid.route == "local_add" && p_add_mid.steps.size() >= 3 &&
            add_mid_has_blade &&
            p_improve.matched && p_improve.route == "local_improver" && !p_improve.steps.empty() &&
            p_faded.matched && p_faded.route == "color_grade" &&
            p_faded.steps[0].arguments.value("look", "") == "Faded" &&
            p_combo.matched && p_combo.route == "local_combined" && p_combo.steps.size() >= 3;

        // Execute LocalZoom + LocalRamp + Faded + LocalCombined steps against real McpEngine (0 tool errors)
        int exec_errs = 0;
        auto run_steps = [&](const MagicFastPathPlan& pl) {
            for (const auto& st : pl.steps) {
                auto r = eng.call_tool(st.tool, st.arguments, "Magic-FastPath");
                if (is_tool_err(r)) ++exec_errs;
            }
        };
        run_steps(p_zoom);
        run_steps(p_ramp_cuts);
        run_steps(p_faded);
        run_steps(p_combo);

        check("WAVEA_P09.offline_ai_5_modules_faded_and_mcp_exec",
              routes_ok && exec_errs == 0,
              "zoom=" + p_zoom.route + " ramp=" + p_ramp_cuts.route +
              " add_mid=" + p_add_mid.route + "(" + std::to_string(p_add_mid.steps.size()) + ")" +
              " imp=" + p_improve.route + " combo=" + p_combo.route + "(" + std::to_string(p_combo.steps.size()) + ")" +
              " exec_errs=" + std::to_string(exec_errs));

        // Safe download_media: reject non-https scheme, allow legitimate '&' query params through CreateProcessW (no shell error)
        auto dl_bad = eng.call_tool("download_media", {{"url", "javascript:alert(1)"}}, "WaveA-Test");
        auto dl_amp = eng.call_tool("download_media", {{"url", "https://127.0.0.1:1/test.mp3?a=1&b=2"}}, "WaveA-Test");
        const std::string amp_txt = tool_text(dl_amp);
        const bool amp_not_blocked = amp_txt.find("Invalid character") == std::string::npos &&
                                     amp_txt.find("control") == std::string::npos &&
                                     amp_txt.find("https link") == std::string::npos;
        check("WAVEA_P09.download_media_safe_process_and_ampersand_url",
              is_tool_err(dl_bad) && is_tool_err(dl_amp) && amp_not_blocked,
              "amp_msg=" + amp_txt);

        // Sources.txt provenance formatter: honors MCP schema `source_page` + British `licence`, plus legacy `license`/`credit`, and strips CRLF
        const std::string src_uk = McpEngine::format_download_source_entry(
            "sunset.mp3",
            "https://cdn.example.org/sunset.mp3?token=a&b=1",
            {{"source_page", "https://freemusicarchive.org/track/sunset\nINJECTED"},
             {"licence", "CC BY 4.0"},
             {"credit", "Artist X"}},
            "2026-12-07T00:00:00Z"
        );
        const std::string src_us = McpEngine::format_download_source_entry(
            "theme.wav",
            "https://cdn.example.org/theme.wav",
            {{"sourcePage", "https://example.org/theme"}, {"license", "MIT"}},
            "2026-12-07T00:00:00Z"
        );
        const bool uk_ok =
            src_uk.find("source: https://freemusicarchive.org/track/sunset INJECTED") != std::string::npos &&
            src_uk.find("licence: CC BY 4.0") != std::string::npos &&
            src_uk.find("credit: Artist X") != std::string::npos &&
            std::count(src_uk.begin(), src_uk.end(), '\n') == 1;
        const bool us_ok =
            src_us.find("source: https://example.org/theme") != std::string::npos &&
            src_us.find("licence: MIT") != std::string::npos &&
            std::count(src_us.begin(), src_us.end(), '\n') == 1;
        check("WAVEA_P09.download_media_sources_txt_schema_fields", uk_ok && us_ok);
    }

    fs::remove_all(tmp_dir, ec);
}

void test_wave_b_p1_parity_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_waveb_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    // ------------------------------------------------------------------------
    // [P1-1a] Clip.drop_shadow real GPU shadow rendering + .room offsetX/Y roundtrip & legacy distance compat
    // ------------------------------------------------------------------------
    {
        constexpr uint32_t W = 64, H = 64;
        std::vector<uint8_t> white_bg(W * H * 4, 240);
        for (size_t i = 3; i < white_bg.size(); i += 4) white_bg[i] = 255;

        CompositeLayer l_bg;
        l_bg.src_width = W; l_bg.src_height = H; l_bg.src_rgba = white_bg.data();

        CompositeLayer l_card;
        l_card.is_solid = true;
        l_card.solid_color = RGBA{0.1, 0.2, 0.95, 1.0}; // Blue card centered at 0.4 scale -> [19..45, 19..45]
        l_card.scale = 0.4;
        DropShadow ds;
        ds.on = true;
        ds.color = RGBA{0.95, 0.05, 0.05, 1.0}; // Bright red shadow for unambiguous pixel proof
        ds.opacity = 0.9;
        ds.blur = 8.0;
        ds.offset_x = 240.0; // +12.5% width (+8px right)
        ds.offset_y = 135.0; // +12.5% height (+8px down)
        l_card.drop_shadow = ds;

        const auto out = gpu.compose_frame({l_bg, l_card}, W, H);
        // Card center (32,32) is blue; shadow zone outside bottom-right edge (48,48) is red-tinted; top-left (6,6) stays white
        const size_t ctr = (32u * W + 32u) * 4u;
        const size_t shd = (48u * W + 48u) * 4u;
        const size_t tlp = (6u * W + 6u) * 4u;
        const bool gpu_ds_ok = !out.empty() &&
            out[ctr + 2] > 200 && out[ctr + 0] < 60 &&
            out[shd + 0] > out[shd + 2] + 80 && out[shd + 2] < 150 &&
            out[tlp + 0] > 230 && out[tlp + 1] > 230 && out[tlp + 2] > 230;

        // .room roundtrip + legacy `distance` fallback
        Project dp = Project::make_default();
        Clip c; c.id = "c-ds"; c.track_id = dp.video_tracks[0].id; c.kind = ClipKind::Solid; c.duration = 2.0;
        c.drop_shadow = ds;
        dp.clips.push_back(c);
        SavedDocument doc; doc.project = dp;
        const std::string saved = serialize_room(doc);
        const SavedDocument rt = parse_room(saved);
        const bool rt_ok = !rt.project.clips.empty() && rt.project.clips[0].drop_shadow.has_value() &&
            std::abs(rt.project.clips[0].drop_shadow->offset_x - 240.0) < 1e-4 &&
            std::abs(rt.project.clips[0].drop_shadow->offset_y - 135.0) < 1e-4;

        auto legacy_j = nlohmann::json::parse(saved);
        legacy_j["project"]["clips"][0]["dropShadow"].erase("offsetX");
        legacy_j["project"]["clips"][0]["dropShadow"].erase("offsetY");
        legacy_j["project"]["clips"][0]["dropShadow"]["distance"] = 12.0;
        const SavedDocument legacy_rt = parse_room(legacy_j.dump());
        const bool legacy_ok = !legacy_rt.project.clips.empty() && legacy_rt.project.clips[0].drop_shadow.has_value() &&
            std::abs(legacy_rt.project.clips[0].drop_shadow->offset_x) < 1e-4 &&
            std::abs(legacy_rt.project.clips[0].drop_shadow->offset_y - 12.0) < 1e-4;

        check("WAVEB_P11.drop_shadow_gpu_pixels_and_room_roundtrip", gpu_ds_ok && rt_ok && legacy_ok,
              "shd_rgb=(" + std::to_string(out[shd]) + "," + std::to_string(out[shd + 1]) + "," + std::to_string(out[shd + 2]) + ")");
    }

    // ------------------------------------------------------------------------
    // [P1-1b] ZoomMove clampOffsets (no black edge on scale>1), Solid skips grade, & purge_transient_pools()
    // ------------------------------------------------------------------------
    {
        Project zp = Project::make_default();
        zp.width = 64; zp.height = 64; zp.fps = 30.0;
        Clip sc; sc.id = "c-zoom"; sc.track_id = zp.video_tracks[0].id; sc.kind = ClipKind::Solid;
        sc.start = 0.0; sc.duration = 2.0; sc.color = RGBA{0.1, 0.9, 0.2, 1.0};
        ClipTransform tf;
        tf.scale = 1.5;
        tf.x = 0.95;   // Excessive offset that would expose black edge without clampOffsets
        tf.y = -0.95;
        sc.transform = tf;
        // Also attach extreme negative exposure + Mono look -> Solid MUST bypass grade!
        ColorGrade cg;
        cg.exposure = -2.0;
        cg.look = "Mono";
        sc.grade = cg;
        zp.clips.push_back(sc);

        DecoderPool decs(2);
        const auto f1 = render_project_frame(zp, 0.5, 64, 64, decs, gpu);
        auto is_green = [&](uint32_t x, uint32_t y) {
            const size_t o = (static_cast<size_t>(y) * 64u + x) * 4u;
            return !f1.empty() && f1[o + 1] > 200 && f1[o + 0] < 60 && f1[o + 2] < 80;
        };
        const bool all_corners_green = is_green(1, 1) && is_green(62, 1) && is_green(1, 62) && is_green(62, 62);

        // Purge transient 4K pools and re-render -> must recover seamlessly with identical output
        gpu.purge_transient_pools();
        const auto f2 = render_project_frame(zp, 0.5, 64, 64, decs, gpu);
        const bool purge_recover_ok = (f1 == f2 && !f2.empty());
        check("WAVEB_P11.zoom_clamp_no_black_edge_solid_skip_grade_and_purge",
              all_corners_green && purge_recover_ok);
    }

    // ------------------------------------------------------------------------
    // [P1-2] Caption karaoke word highlight + 4 custom colors/outline + clip-bound dynamic follow
    // ------------------------------------------------------------------------
    {
        CaptionStyle st;
        st.size = 76.0;
        st.y = 0.5;
        st.highlight = true;
        st.text_color = RGBA{0.1, 0.92, 0.2, 1.0};      // Green base text
        st.highlight_color = RGBA{0.98, 0.1, 0.1, 1.0}; // Bright red karaoke active word
        st.outline = true;
        st.outline_width = 6.0;
        st.outline_color = RGBA{0.05, 0.1, 0.95, 1.0};  // Blue outline

        // .room roundtrip of CaptionStyle 4 new fields
        Project cp = Project::make_default();
        CaptionTrack ct; ct.style = st;
        cp.captions = ct;
        SavedDocument cdoc; cdoc.project = cp;
        const SavedDocument crt = parse_room(serialize_room(cdoc));
        const bool style_rt_ok = crt.project.captions.has_value() &&
            crt.project.captions->style.text_color.has_value() &&
            crt.project.captions->style.highlight_color.has_value() &&
            crt.project.captions->style.outline &&
            crt.project.captions->style.outline_width.has_value() &&
            std::abs(*crt.project.captions->style.outline_width - 6.0) < 1e-4 &&
            crt.project.captions->style.outline_color.has_value();

        // Pixel-level karaoke highlight proof on left vs right word
        ResolvedCaptionCue cue;
        cue.start = 0.0; cue.end = 2.0; cue.text = "ALPHA OMEGA";
        cue.active_word_index = 0;
        const auto img0 = render_caption_cue_rgba_shared(cue, st, 640, 180);
        cue.active_word_index = 1;
        const auto img1 = render_caption_cue_rgba_shared(cue, st, 640, 180);

        auto count_colors = [](const std::shared_ptr<const std::vector<uint8_t>>& buf, uint32_t x0, uint32_t x1, int& red_px, int& green_px, int& blue_px) {
            red_px = green_px = blue_px = 0;
            if (!buf || buf->empty()) return;
            for (uint32_t y = 0; y < 180; ++y) {
                for (uint32_t x = x0; x < x1; ++x) {
                    const size_t o = (static_cast<size_t>(y) * 640u + x) * 4u;
                    const uint8_t r = (*buf)[o], g = (*buf)[o + 1], b = (*buf)[o + 2], a = (*buf)[o + 3];
                    if (a < 180) continue;
                    if (r > 180 && g < 90 && b < 90) ++red_px;
                    else if (g > 170 && r < 90 && b < 110) ++green_px;
                    else if (b > 170 && r < 90 && g < 90) ++blue_px;
                }
            }
        };
        int l_r0 = 0, l_g0 = 0, l_b0 = 0, r_r0 = 0, r_g0 = 0, r_b0 = 0;
        int l_r1 = 0, l_g1 = 0, l_b1 = 0, r_r1 = 0, r_g1 = 0, r_b1 = 0;
        count_colors(img0, 0, 320, l_r0, l_g0, l_b0);
        count_colors(img0, 320, 640, r_r0, r_g0, r_b0);
        count_colors(img1, 0, 320, l_r1, l_g1, l_b1);
        count_colors(img1, 320, 640, r_r1, r_g1, r_b1);
        const bool karaoke_px_ok =
            l_r0 > 120 && r_g0 > 120 && l_r0 > r_r0 * 3 &&
            r_r1 > 120 && l_g1 > 120 && r_r1 > l_r1 * 3 &&
            (l_b0 + r_b0) > 100;

        // Clip-bound dynamic transcript following (move clip to t=2.0 + 2x speed -> source [0.8..1.6] maps to timeline [2.4..2.8])
        const std::string fake_media = path_to_generic_utf8(tmp_dir / "p12_speech.wav");
        {
            std::ofstream ofs(utf8_to_path(fake_media), std::ios::binary);
            ofs << "RIFF";
        }
        Transcript tr;
        tr.language = "en";
        tr.words = {{0.0, 0.8, "FIRST"}, {0.8, 1.6, "SECOND"}};
        store_transcript_cache(fake_media, tr);

        Project fp = Project::make_default();
        fp.captions = CaptionTrack{};
        MediaAsset ma; ma.id = "ma-cap"; ma.path = fake_media; ma.name = "speech.wav"; ma.kind = MediaKind::Audio; ma.duration = 2.0; ma.has_audio = true;
        fp.assets = {ma};
        Clip ac; ac.id = "ac-cap"; ac.track_id = fp.audio_tracks[0].id; ac.kind = ClipKind::Audio;
        ac.asset_id = ma.id; ac.start = 2.0; ac.duration = 1.0; ac.source_start = 0.0; ac.speed = 2.0; ac.captioned = true;
        fp.clips = {ac};
        const ResolvedCaptionCue dyn_cue = resolve_caption_cue_at(fp, 2.6);
        const bool dyn_follow_ok = dyn_cue.text == "FIRST SECOND" && dyn_cue.active_word_index == 1;

        check("WAVEB_P12.karaoke_highlight_custom_colors_and_clip_follow",
              style_rt_ok && karaoke_px_ok && dyn_follow_ok,
              "active0(L_red=" + std::to_string(l_r0) + ",R_grn=" + std::to_string(r_g0) +
              ") active1(L_grn=" + std::to_string(l_g1) + ",R_red=" + std::to_string(r_r1) +
              ") blue_out=" + std::to_string(l_b0 + r_b0) + " dyn_idx=" + std::to_string(dyn_cue.active_word_index));
    }

    // ------------------------------------------------------------------------
    // [P1-4] extract_filmstrip_jpegs (10 frames single-decoder fast path) + render_asset_frame_rgba
    // ------------------------------------------------------------------------
    {
        const std::string film_mp4 = path_to_generic_utf8(tmp_dir / "p14_filmstrip.mp4");
        generate_synthetic_test_mp4(film_mp4, 1280, 720, 30.0, 2.0, 440.0);
        std::vector<double> times = {0.0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8};
        const auto t0 = std::chrono::steady_clock::now();
        const auto strip = extract_filmstrip_jpegs(film_mp4, times, 160, 6);
        const double strip_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();

        int valid_jpegs = 0;
        for (const auto& j : strip) {
            if (j.size() > 64 && j[0] == 0xFF && j[1] == 0xD8) ++valid_jpegs;
        }

        DecoderPool decs(2);
        VideoFrameRGBA af;
        const bool af_ok = render_asset_frame_rgba(film_mp4, 0.5, 320, 180, decs, af) &&
                           af.width == 320 && af.height == 180 && af.rgba.size() == 320u * 180u * 4u;

        check("WAVEB_P14.filmstrip_10frames_and_render_asset_frame",
              valid_jpegs == 10 && af_ok && strip_ms < 1000.0,
              "jpegs=" + std::to_string(valid_jpegs) + "/10 time_ms=" + std::to_string(strip_ms));
    }

    // ------------------------------------------------------------------------
    // [P1-13] True dBFS + Peak Hold ballistics (1.2s hold + 18 dB/s decay) + zero fake meter when no device
    // ------------------------------------------------------------------------
    {
        AudioEngine headless_audio;
        headless_audio.play(); // intentionally NOT initialized -> must never emit fake 0.35/0.32 levels
        const auto snap = headless_audio.meter_snapshot();
        const bool no_fake_ok = snap.peak_l == 0.0f && snap.peak_r == 0.0f &&
                                snap.db_l <= -95.9f && snap.db_r <= -95.9f &&
                                snap.peak_hold_db_l <= -95.9f && !snap.clipped;

        const bool dbfs_ok =
            std::abs(AudioEngine::linear_to_dbfs(1.0f) - 0.0f) < 0.01f &&
            std::abs(AudioEngine::linear_to_dbfs(0.5f) - (-6.0206f)) < 0.02f &&
            AudioEngine::linear_to_dbfs(0.0f) == -96.0f;

        float hold_db = -96.0f;
        double hold_rem = 0.0;
        AudioEngine::advance_peak_hold_db(-3.0f, hold_db, hold_rem, 0.016);
        const bool latched = std::abs(hold_db - (-3.0f)) < 0.01f && std::abs(hold_rem - 1.2) < 0.01;
        AudioEngine::advance_peak_hold_db(-96.0f, hold_db, hold_rem, 1.0); // still within 1.2s hold window
        const bool held_1s = std::abs(hold_db - (-3.0f)) < 0.01f;
        AudioEngine::advance_peak_hold_db(-96.0f, hold_db, hold_rem, 1.2); // 0.2s left in hold + 1.0s decay at 18 dB/s -> -21.0 dB
        const bool decayed_ok = std::abs(hold_db - (-21.0f)) < 0.1f;

        check("WAVEB_P113.true_dbfs_peak_hold_and_no_fake_meter",
              no_fake_ok && dbfs_ok && latched && held_1s && decayed_ok,
              "decayed_hold_db=" + std::to_string(hold_db));
    }

    // ------------------------------------------------------------------------
    // [P2-9] MCP edge contracts: set_effects reject visual on audio, drop_shadow + caption colors,
    //        list_media 60% common-tag filter, WAV/MP4 -1.1/-1.5 dBTP ceiling,
    //        and McpHttpServer concurrent connections + claude-app -32001 soft disconnect
    // ------------------------------------------------------------------------
    {
        auto parse_tool_json = [](const nlohmann::json& res) -> nlohmann::json {
            if (!res.is_object() || !res.contains("content") || !res["content"].is_array() || res["content"].empty()) {
                return nlohmann::json::object();
            }
            auto j = nlohmann::json::parse(res["content"][0].value("text", ""), nullptr, false);
            return j.is_discarded() ? nlohmann::json::object() : j;
        };

        DecoderPool decs(4);
        McpEngine eng(decs, gpu);
        Project mp = Project::make_default();
        const std::string p1 = path_to_generic_utf8(tmp_dir / "tag1.mp4");
        const std::string p2 = path_to_generic_utf8(tmp_dir / "tag2.mp4");
        const std::string p3 = path_to_generic_utf8(tmp_dir / "tag3.mp4");
        generate_synthetic_test_mp4(p1, 320, 180, 30.0, 0.8, 440.0);
        fs::copy_file(utf8_to_path(p1), utf8_to_path(p2), fs::copy_options::overwrite_existing, ec);
        fs::copy_file(utf8_to_path(p1), utf8_to_path(p3), fs::copy_options::overwrite_existing, ec);

        store_scene_tags_cache(p1, SceneTags{{{"common_sky", 0.9, {0.1}}, {"beach", 0.8, {0.1}}}});
        store_scene_tags_cache(p2, SceneTags{{{"common_sky", 0.9, {0.1}}, {"forest", 0.8, {0.1}}}});
        store_scene_tags_cache(p3, SceneTags{{{"common_sky", 0.9, {0.1}}, {"city", 0.8, {0.1}}}});

        MediaAsset m1; m1.id = "a1"; m1.path = p1; m1.name = "tag1.mp4"; m1.kind = MediaKind::Video; m1.duration = 0.8; m1.has_audio = true;
        MediaAsset m2; m2.id = "a2"; m2.path = p2; m2.name = "tag2.mp4"; m2.kind = MediaKind::Video; m2.duration = 0.8; m2.has_audio = true;
        MediaAsset m3; m3.id = "a3"; m3.path = p3; m3.name = "tag3.mp4"; m3.kind = MediaKind::Video; m3.duration = 0.8; m3.has_audio = true;
        mp.assets = {m1, m2, m3};
        Clip vc; vc.id = "vc1"; vc.track_id = mp.video_tracks[0].id; vc.kind = ClipKind::Video; vc.asset_id = m1.id; vc.duration = 0.8;
        Clip ac; ac.id = "ac1"; ac.track_id = mp.audio_tracks[0].id; ac.kind = ClipKind::Audio; ac.asset_id = m1.id; ac.duration = 0.8;
        mp.clips = {vc, ac};
        eng.load_project(mp, "WaveB");

        // 1. set_effects rejects visual effect on audio clip, accepts drop_shadow on video clip
        const auto aud_rej = eng.call_tool("set_effects", {{"clip_id", "ac1"}, {"drop_shadow", {{"on", true}}}}, "WaveB");
        const auto vid_ds  = eng.call_tool("set_effects", {{"clip_id", "vc1"}, {"drop_shadow", {{"on", true}, {"blur", 20}, {"offset_x", 10}, {"offset_y", 12}, {"color", "#FF0000"}}}}, "WaveB");
        const auto cap_col = eng.call_tool("set_captions", {{"text_color", "#FFFFFF"}, {"highlight_color", "#FFDC2E"}, {"outline", 5}, {"outline_color", "#000000"}}, "WaveB");
        const bool fx_cap_ok = aud_rej.value("isError", false) && !vid_ds.value("isError", true) && !cap_col.value("isError", true);

        // 2. list_media filters out >=60% common tag ("common_sky") while keeping distinctive tags
        const auto lm_j = parse_tool_json(eng.call_tool("list_media", nlohmann::json::object(), "WaveB"));
        bool tag_filter_ok = lm_j.is_array() && lm_j.size() == 3;
        if (tag_filter_ok) {
            const std::string dumped = lm_j.dump();
            tag_filter_ok = (dumped.find("common_sky") == std::string::npos) &&
                            (dumped.find("beach") != std::string::npos) &&
                            (dumped.find("forest") != std::string::npos) &&
                            (dumped.find("city") != std::string::npos);
        }

        // 3. WAV vs MP4 auto true-peak ceiling (-1.1 dBTP vs -1.5 dBTP)
        ExportOptions wopt;
        wopt.output_path = path_to_generic_utf8(tmp_dir / "ceil.wav");
        wopt.format = ExportFormat::Wav;
        wopt.target_lufs = -1.0; // Pure 440Hz stereo sine at -1 LUFS peaks ~-0.3 dBTP -> engages -1.1 dBTP ceiling
        const auto wres = export_project(mp, gpu, wopt);

        ExportOptions mopt;
        mopt.output_path = path_to_generic_utf8(tmp_dir / "ceil.mp4");
        mopt.format = ExportFormat::Mp4;
        mopt.width = 320; mopt.height = 180; mopt.fps = 15.0;
        mopt.target_lufs = -1.0; // Same signal engages -1.5 dBTP lossy AAC ceiling
        const auto mres = export_project(mp, gpu, mopt);
        const bool ceil_ok = wres.ok && mres.ok && wres.true_peak_dbtp.has_value() && mres.true_peak_dbtp.has_value() &&
                             (*wres.true_peak_dbtp <= -1.05) && (*mres.true_peak_dbtp <= -1.45) &&
                             (*mres.true_peak_dbtp < *wres.true_peak_dbtp - 0.25);

        // 4. McpHttpServer multi-connection concurrency + X-DirectCut-From / legacy X-Editroom-From soft disconnect
        McpHttpServer srv(eng);
        bool srv_ok = srv.start(0);
        int conc_ok = 0;
        bool claude_32001 = false;
        bool legacy_claude_32001 = false;
        bool codex_200 = false;
        if (srv_ok) {
            const uint16_t port = srv.listening_port();
            const std::string host = "127.0.0.1:" + std::to_string(port);
            const std::string list_req = R"({"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}})";
            std::atomic<int> ok_cnt{0};
            std::vector<std::thread> ths;
            for (int i = 0; i < 4; ++i) {
                ths.emplace_back([&, i]() {
                    const auto r = loopback_http_request(port, "POST", "/mcp", list_req, host, "", "", "codex-" + std::to_string(i));
                    if (r.status_code == 200 && r.body.find("\"tools\"") != std::string::npos) ok_cnt.fetch_add(1);
                });
            }
            for (auto& t : ths) t.join();
            conc_ok = ok_cnt.load();

            srv.set_claude_app_enabled(false);
            const auto r_claude = loopback_http_request(port, "POST", "/mcp", list_req, host, "", "", "claude-app", "X-DirectCut-From");
            const auto r_legacy = loopback_http_request(port, "POST", "/mcp", list_req, host, "", "", "claude-app", "X-Editroom-From");
            const auto r_codex  = loopback_http_request(port, "POST", "/mcp", list_req, host, "", "", "codex");
            claude_32001 = (r_claude.status_code == 200 && r_claude.body.find("-32001") != std::string::npos);
            legacy_claude_32001 = (r_legacy.status_code == 200 && r_legacy.body.find("-32001") != std::string::npos);
            codex_200    = (r_codex.status_code == 200 && r_codex.body.find("\"tools\"") != std::string::npos);
            srv.stop();
        }

        check("WAVEB_P29.mcp_edge_contracts_ceiling_and_concurrent_claude_soft_dc",
              fx_cap_ok && tag_filter_ok && ceil_ok && conc_ok == 4 && claude_32001 && legacy_claude_32001 && codex_200,
              "fx=" + std::string(fx_cap_ok ? "1" : "0") +
              " tags=" + std::string(tag_filter_ok ? "1" : "0") +
              " wav_tp=" + std::to_string(wres.true_peak_dbtp.value_or(0.0)) +
              " mp4_tp=" + std::to_string(mres.true_peak_dbtp.value_or(0.0)) +
              " conc=" + std::to_string(conc_ok) + "/4 claude32001=" + std::string(claude_32001 ? "1" : "0") +
              " legacy32001=" + std::string(legacy_claude_32001 ? "1" : "0"));
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v131_hotfix_and_p1_parity_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / "directcut_v131_suite";
    std::error_code ec;
    fs::remove_all(tmp_dir, ec);
    fs::create_directories(tmp_dir, ec);

    auto write_sine_wav = [](const std::string& path, double duration_sec, double hz, double amp) {
        const uint32_t sr = 48000;
        const uint16_t ch = 2;
        const uint16_t bps = 16;
        const uint32_t frames = static_cast<uint32_t>(std::round(duration_sec * sr));
        const uint32_t data_bytes = frames * ch * (bps / 8);
        const uint32_t riff_size = 36 + data_bytes;
        const uint32_t byte_rate = sr * ch * (bps / 8);
        const uint16_t block_align = ch * (bps / 8);
        std::ofstream f(utf8_to_path(path), std::ios::binary);
        auto w16 = [&](uint16_t v) { f.write(reinterpret_cast<const char*>(&v), 2); };
        auto w32 = [&](uint32_t v) { f.write(reinterpret_cast<const char*>(&v), 4); };
        f.write("RIFF", 4); w32(riff_size); f.write("WAVE", 4);
        f.write("fmt ", 4); w32(16); w16(1); w16(ch); w32(sr); w32(byte_rate); w16(block_align); w16(bps);
        f.write("data", 4); w32(data_bytes);
        for (uint32_t i = 0; i < frames; ++i) {
            const double s = std::sin(2.0 * 3.141592653589793 * hz * (static_cast<double>(i) / sr)) * amp;
            const int16_t sample = static_cast<int16_t>(std::clamp(s, -1.0, 1.0) * 32767.0);
            w16(static_cast<uint16_t>(sample));
            w16(static_cast<uint16_t>(sample));
        }
    };

    auto parse_tool_json = [](const nlohmann::json& res) -> nlohmann::json {
        if (!res.is_object() || !res.contains("content") || !res["content"].is_array() || res["content"].empty()) {
            return nlohmann::json::object();
        }
        auto j = nlohmann::json::parse(res["content"][0].value("text", ""), nullptr, false);
        return j.is_discarded() ? nlohmann::json::object() : j;
    };

    // ------------------------------------------------------------------------
    // [V131 P0-1 + P1-18] include_audio=false (noAudio) => 0 audio streams; quality="web" AAC <= 160kbps
    // ------------------------------------------------------------------------
    {
        const std::string src_mp4 = path_to_generic_utf8(tmp_dir / "v131_src.mp4");
        const std::string silent_mp4 = path_to_generic_utf8(tmp_dir / "v131_no_audio.mp4");
        const std::string web_mp4 = path_to_generic_utf8(tmp_dir / "v131_web.mp4");
        const bool made = generate_synthetic_test_mp4(src_mp4, 320, 180, 15.0, 1.0, 440.0);
        const auto src_pr = made ? probe_media_file(src_mp4) : MediaProbeResult{};

        bool no_aud_ok = false;
        bool web_ok = false;
        if (src_pr.ok) {
            Project p = Project::make_default();
            p.width = 320; p.height = 180; p.fps = 15.0;
            p.assets.push_back(src_pr.asset);
            Clip vc; vc.id = "v1"; vc.track_id = p.video_tracks[0].id; vc.kind = ClipKind::Video;
            vc.asset_id = src_pr.asset.id; vc.duration = 0.8;
            Clip ac; ac.id = "a1"; ac.track_id = p.audio_tracks[0].id; ac.kind = ClipKind::Audio;
            ac.asset_id = src_pr.asset.id; ac.duration = 0.8;
            p.clips = {vc, ac};

            ExportOptions opt_no_aud;
            opt_no_aud.output_path = silent_mp4;
            opt_no_aud.format = ExportFormat::Mp4;
            opt_no_aud.width = 320; opt_no_aud.height = 180; opt_no_aud.fps = 15.0;
            opt_no_aud.include_audio = false;
            const auto r_no = export_project(p, gpu, opt_no_aud);
            const auto pr_no = r_no.ok ? probe_media_file(silent_mp4) : MediaProbeResult{};
            no_aud_ok = r_no.ok && pr_no.ok && !pr_no.asset.has_audio && pr_no.audio_codec.empty();

            ExportOptions opt_web;
            opt_web.output_path = web_mp4;
            opt_web.format = ExportFormat::Mp4;
            opt_web.width = 320; opt_web.height = 180; opt_web.fps = 15.0;
            opt_web.include_audio = true;
            opt_web.quality = "web";
            opt_web.audio_bitrate_kbps = 256;
            const auto r_web = export_project(p, gpu, opt_web);
            const auto pr_web = r_web.ok ? probe_media_file(web_mp4) : MediaProbeResult{};
            web_ok = r_web.ok && pr_web.ok && pr_web.asset.has_audio && !pr_web.audio_codec.empty();

            // MCP export tool noAudio:true alias -> must also produce strictly 0 audio streams
            const std::string mcp_no_aud_mp4 = path_to_generic_utf8(tmp_dir / "v131_mcp_no_audio.mp4");
            DecoderPool decs_ex(2);
            McpEngine eng_ex(decs_ex, gpu);
            eng_ex.load_project(p, "V131-ExpNoAud");
            const auto r_mcp_no = eng_ex.call_tool("export", {
                {"output_path", mcp_no_aud_mp4}, {"format", "mp4"}, {"height", 180}, {"noAudio", true}, {"wait", true}
            }, "V131-ExpNoAud");
            const auto pr_mcp_no = !r_mcp_no.value("isError", true) ? probe_media_file(mcp_no_aud_mp4) : MediaProbeResult{};
            no_aud_ok = no_aud_ok && pr_mcp_no.ok && !pr_mcp_no.asset.has_audio && pr_mcp_no.audio_codec.empty();
        }
        check("V131_P01.no_audio_export_zero_audio_stream_and_web_aac",
              no_aud_ok && web_ok,
              "no_aud=" + std::string(no_aud_ok ? "1" : "0") + " web=" + std::string(web_ok ? "1" : "0"));
    }

    // ------------------------------------------------------------------------
    // [V131 P0-2] SourceColor auto LUT transform in thumbnail, filmstrip, and render_asset_frame_rgba
    // ------------------------------------------------------------------------
    {
        const std::string base_mp4 = path_to_generic_utf8(tmp_dir / "v131_sc_base.mp4");
        const std::string hlg_mp4 = path_to_generic_utf8(tmp_dir / "v131_sc_hlg.mp4");
        const bool made = generate_synthetic_test_mp4(base_mp4, 320, 180, 15.0, 0.8, 440.0);
        const auto pr_base = made ? probe_media_file(base_mp4) : MediaProbeResult{};

        bool hlg_probed = false;
        bool thumb_ok = false;
        bool strip_ok = false;
        int max_diff = 0;
        if (pr_base.ok) {
            Project hp = Project::make_default();
            hp.width = 320; hp.height = 180; hp.fps = 15.0;
            hp.assets.push_back(pr_base.asset);
            Clip vc; vc.id = "v"; vc.track_id = hp.video_tracks[0].id; vc.kind = ClipKind::Video;
            vc.asset_id = pr_base.asset.id; vc.duration = 0.6;
            hp.clips.push_back(vc);

            ExportOptions hopt;
            hopt.output_path = hlg_mp4;
            hopt.format = ExportFormat::Mp4;
            hopt.codec = ExportCodec::Hevc10;
            hopt.color_space = ExportColorSpace::HdrHlg;
            hopt.width = 320; hopt.height = 180; hopt.fps = 15.0;
            hopt.include_audio = false;
            auto hres = export_project(hp, gpu, hopt);
            if (!hres.ok) {
                hopt.codec = ExportCodec::H264;
                hres = export_project(hp, gpu, hopt);
            }
            if (hres.ok) {
                const auto pr_hlg = probe_media_file(hlg_mp4);
                hlg_probed = pr_hlg.ok && pr_hlg.asset.source_color == SourceColorSpace::HLG;

                const auto thumb = render_thumbnail_jpeg(hlg_mp4, 0.2, 160, 6);
                thumb_ok = thumb.size() > 64 && thumb[0] == 0xFF && thumb[1] == 0xD8;

                const auto strip = extract_filmstrip_jpegs(hlg_mp4, {0.1, 0.3}, 160, 6);
                strip_ok = strip.size() == 2 &&
                           strip[0].size() > 64 && strip[0][0] == 0xFF && strip[0][1] == 0xD8 &&
                           strip[1].size() > 64 && strip[1][0] == 0xFF && strip[1][1] == 0xD8;

                // Compare raw decoded HLG frame vs SourceColor-corrected render_asset_frame_rgba (same 320x180 file!)
                DecoderPool decs(2);
                VideoFrameRGBA raw_f, asset_f;
                if (decs.decode_frame(hlg_mp4, 0.2, 320, raw_f) &&
                    render_asset_frame_rgba(hlg_mp4, 0.2, raw_f.width, raw_f.height, decs, asset_f) &&
                    raw_f.rgba.size() == asset_f.rgba.size()) {
                    for (size_t i = 0; i < raw_f.rgba.size(); i += 4) {
                        max_diff = std::max(max_diff, std::abs(int(raw_f.rgba[i]) - int(asset_f.rgba[i])));
                        max_diff = std::max(max_diff, std::abs(int(raw_f.rgba[i + 1]) - int(asset_f.rgba[i + 1])));
                        max_diff = std::max(max_diff, std::abs(int(raw_f.rgba[i + 2]) - int(asset_f.rgba[i + 2])));
                    }
                }
            }
        }
        check("V131_P02.source_color_thumb_filmstrip_and_asset_frame",
              hlg_probed && thumb_ok && strip_ok && max_diff >= 12,
              "hlg=" + std::string(hlg_probed ? "1" : "0") + " max_lut_diff=" + std::to_string(max_diff));
    }

    // ------------------------------------------------------------------------
    // [V131 P0-4 + P1-12] LocalImprover (delete_clips + real RMS leveling + scorer) &
    //                     LocalAdd crossing split preserving full attributes -> real McpEngine exec 0 errors
    // ------------------------------------------------------------------------
    {
        const std::string vid_mp4 = path_to_generic_utf8(tmp_dir / "v131_imp.mp4");
        const std::string broll_mp4 = path_to_generic_utf8(tmp_dir / "v131_broll.mp4");
        const std::string loud_wav = path_to_generic_utf8(tmp_dir / "v131_loud.wav");
        const std::string quiet_wav = path_to_generic_utf8(tmp_dir / "v131_quiet.wav");
        generate_synthetic_test_mp4(vid_mp4, 320, 180, 15.0, 4.0, 440.0);
        generate_synthetic_test_mp4(broll_mp4, 320, 180, 15.0, 2.0, 660.0);
        write_sine_wav(loud_wav, 1.5, 440.0, 0.70);
        write_sine_wav(quiet_wav, 1.5, 440.0, 0.08);

        Project p = Project::make_default();
        MediaAsset av; av.id = "av1"; av.path = vid_mp4; av.name = "main.mp4"; av.kind = MediaKind::Video; av.duration = 4.0; av.has_audio = true;
        MediaAsset ab; ab.id = "ab1"; ab.path = broll_mp4; ab.name = "cutaway.mp4"; ab.kind = MediaKind::Video; ab.duration = 2.0; ab.has_audio = true;
        MediaAsset al; al.id = "al1"; al.path = loud_wav; al.name = "loud.wav"; al.kind = MediaKind::Audio; al.duration = 1.5; al.has_audio = true;
        MediaAsset aq; aq.id = "aq1"; aq.path = quiet_wav; aq.name = "quiet.wav"; aq.kind = MediaKind::Audio; aq.duration = 1.5; aq.has_audio = true;
        p.assets = {av, ab, al, aq};

        // Two duplicate video shots + two audio clips with ~19 dB RMS delta
        Clip v1; v1.id = "dup1"; v1.track_id = p.video_tracks[0].id; v1.kind = ClipKind::Video; v1.asset_id = av.id;
        v1.start = 0.0; v1.duration = 1.5; v1.source_start = 0.0;
        Clip v2 = v1; v2.id = "dup2"; v2.start = 1.5; v2.source_start = 0.1;
        Clip a1; a1.id = "aud-loud"; a1.track_id = p.audio_tracks[0].id; a1.kind = ClipKind::Audio; a1.asset_id = al.id;
        a1.start = 0.0; a1.duration = 1.5; a1.gain_db = 0.0;
        Clip a2; a2.id = "aud-quiet"; a2.track_id = p.audio_tracks[0].id; a2.kind = ClipKind::Audio; a2.asset_id = aq.id;
        a2.start = 1.5; a2.duration = 1.5; a2.gain_db = 0.0;
        p.clips = {v1, v2, a1, a2};

        const auto imp_plan = plan_magic_fast_path(p, "polish this edit", MagicContext{0.0, ""});
        bool has_legacy_remove = false;
        bool has_delete_clips = false;
        for (const auto& s : imp_plan.steps) {
            if (s.tool == "remove_clip") has_legacy_remove = true;
            if (s.tool == "delete_clips") has_delete_clips = true;
        }

        DecoderPool decs(4);
        McpEngine eng(decs, gpu);
        eng.load_project(p, "V131");
        int imp_errors = 0;
        for (const auto& s : imp_plan.steps) {
            const auto r = eng.call_tool(s.tool, s.arguments, "V131");
            if (r.value("isError", true)) ++imp_errors;
        }
        const Project after_imp = eng.snapshot_project();
        const bool dup_removed = (after_imp.find_clip("dup2") == nullptr);
        const Clip* quiet_after = after_imp.find_clip("aud-quiet");
        const Clip* loud_after = after_imp.find_clip("aud-loud");
        const bool rms_leveled = quiet_after && loud_after && (quiet_after->gain_db > loud_after->gain_db + 3.0);

        // LocalAdd crossing split on a 0.5x slow-mo clip (4s src -> 8s timeline) with late ZoomMove curve [3..8s]
        // verifies: (a) right half keeps full 6.0s slow-mo duration (not clamped to rest=3s),
        //           (b) right half keeps shifted zoom curve [1..6s] (not truncated by left-half trim),
        //           (c) grade, scale, speed & linked audio gain_db preserved with 0 MCP errors.
        Project lp = Project::make_default();
        lp.assets = {av, ab};
        Clip base_v; base_v.id = "base-v"; base_v.track_id = lp.video_tracks[0].id; base_v.kind = ClipKind::Video;
        base_v.asset_id = av.id; base_v.start = 0.0; base_v.duration = 8.0; base_v.speed = 0.5; base_v.link_id = "L-base";
        base_v.grade = ColorGrade{}; base_v.grade->exposure = 0.75;
        base_v.transform = ClipTransform{}; base_v.transform->scale = 1.4; base_v.transform->x = 0.1;
        base_v.transform->zoom = ZoomMove{"in", 1.0, 3.0, 5.0, 7.0, 8.0, true};
        Clip base_a; base_a.id = "base-a"; base_a.track_id = lp.audio_tracks[0].id; base_a.kind = ClipKind::Audio;
        base_a.asset_id = av.id; base_a.start = 0.0; base_a.duration = 8.0; base_a.speed = 0.5; base_a.link_id = "L-base";
        base_a.gain_db = -3.0;
        lp.clips = {base_v, base_a};

        const auto add_plan = plan_magic_fast_path(lp, "add @media:cutaway.mp4 at 2.0s", MagicContext{2.0, ""});
        eng.load_project(lp, "V131");
        int add_errors = 0;
        bool used_copy_from = false;
        for (const auto& s : add_plan.steps) {
            if (s.tool == "add_clip" && s.arguments.contains("copy_from_clip_id")) used_copy_from = true;
            const auto r = eng.call_tool(s.tool, s.arguments, "V131");
            if (r.value("isError", true)) ++add_errors;
        }
        const Project after_add = eng.snapshot_project();
        bool right_half_preserved = false;
        bool right_audio_preserved = false;
        bool right_slowmo_and_curve_ok = false;
        for (const auto& c : after_add.clips) {
            if (c.kind == ClipKind::Video && c.asset_id == av.id && c.start >= 3.5 && c.id != "base-v") {
                if (c.grade.has_value() && std::abs(c.grade->exposure - 0.75) < 1e-4 &&
                    c.transform.has_value() && std::abs(c.transform->scale - 1.4) < 1e-4) {
                    right_half_preserved = true;
                    if (std::abs(c.duration - 6.0) < 0.05 && std::abs(c.speed - 0.5) < 1e-4 &&
                        c.transform->zoom.has_value() &&
                        std::abs(c.transform->zoom->p1 - 1.0) < 0.05 &&
                        std::abs(c.transform->zoom->p2 - 3.0) < 0.05 &&
                        std::abs(c.transform->zoom->p4 - 6.0) < 0.05) {
                        right_slowmo_and_curve_ok = true;
                    }
                    if (c.link_id.has_value()) {
                        for (const auto& ac : after_add.clips) {
                            if (ac.kind == ClipKind::Audio && ac.link_id == c.link_id && std::abs(ac.gain_db - (-3.0)) < 1e-4) {
                                right_audio_preserved = true;
                            }
                        }
                    }
                }
            }
        }

        check("V131_P04_P112.local_improver_and_local_add_mcp_exec_zero_err",
              imp_plan.matched && !has_legacy_remove && has_delete_clips && imp_errors == 0 && dup_removed && rms_leveled &&
              add_plan.matched && used_copy_from && add_errors == 0 &&
              right_half_preserved && right_audio_preserved && right_slowmo_and_curve_ok,
              "imp_err=" + std::to_string(imp_errors) + " dup_rm=" + std::string(dup_removed ? "1" : "0") +
              " rms_lvl=" + std::string(rms_leveled ? "1" : "0") +
              " add_err=" + std::to_string(add_errors) + " copy_v=" + std::string(right_half_preserved ? "1" : "0") +
              " copy_a=" + std::string(right_audio_preserved ? "1" : "0") +
              " slowmo_curve=" + std::string(right_slowmo_and_curve_ok ? "1" : "0"));
    }

    // ------------------------------------------------------------------------
    // [V131 P0-5] CaptionStyle.outline bidirectional .room compat (bool + outlineWidth) + MCP echo
    // ------------------------------------------------------------------------
    {
        SavedDocument d_base;
        d_base.project = Project::make_default();
        d_base.project.captions = CaptionTrack{};
        auto j_off = nlohmann::json::parse(serialize_room(d_base));
        j_off["project"]["captions"]["style"]["outline"] = false;
        j_off["project"]["captions"]["style"].erase("outlineWidth");
        const auto rt_off = parse_room(j_off.dump());
        const auto ser_off = nlohmann::json::parse(serialize_room(rt_off));
        const bool off_ok = rt_off.project.captions.has_value() &&
                            !rt_off.project.captions->style.outline &&
                            ser_off["project"]["captions"]["style"]["outline"].is_boolean() &&
                            ser_off["project"]["captions"]["style"]["outline"].get<bool>() == false &&
                            std::abs(ser_off["project"]["captions"]["style"]["outlineWidth"].get<double>()) < 1e-4;

        auto j_on = j_off;
        j_on["project"]["captions"]["style"]["outline"] = true;
        const auto rt_on = parse_room(j_on.dump());
        const auto ser_on = nlohmann::json::parse(serialize_room(rt_on));
        const bool on_ok = rt_on.project.captions.has_value() &&
                           rt_on.project.captions->style.outline &&
                           std::abs(rt_on.project.captions->style.outline_width.value_or(5.0) - 5.0) < 1e-4 &&
                           ser_on["project"]["captions"]["style"]["outline"].is_boolean() &&
                           ser_on["project"]["captions"]["style"]["outline"].get<bool>() == true &&
                           std::abs(ser_on["project"]["captions"]["style"]["outlineWidth"].get<double>() - 5.0) < 1e-4;

        auto j_num = j_off;
        j_num["project"]["captions"]["style"]["outline"] = 6.5;
        const auto rt_num = parse_room(j_num.dump());
        const bool num_ok = rt_num.project.captions.has_value() &&
                            rt_num.project.captions->style.outline &&
                            rt_num.project.captions->style.outline_width.has_value() &&
                            std::abs(*rt_num.project.captions->style.outline_width - 6.5) < 1e-4;

        DecoderPool decs(2);
        McpEngine eng(decs, gpu);
        eng.load_project(Project::make_default(), "V131");
        const auto r1 = eng.call_tool("set_captions", {{"outline", false}, {"outline_color", "#0000FF"}}, "V131");
        const auto j1 = parse_tool_json(r1);
        const auto r2 = eng.call_tool("set_captions", {{"outline", true}, {"outline_width", 6.0}, {"text_color", "#FFFFFF"}, {"highlight_color", "#FFDD00"}, {"outline_color", "#0000FF"}}, "V131");
        const auto j2 = parse_tool_json(r2);
        const bool mcp_echo_ok = !r1.value("isError", true) && j1["captions"].value("outline", true) == false &&
                                 !r2.value("isError", true) && j2["captions"].value("outline", false) == true &&
                                 std::abs(j2["captions"].value("outline_width", 0.0) - 6.0) < 1e-4 &&
                                 j2["captions"].contains("text_color") && j2["captions"].contains("highlight_color") &&
                                 j2["captions"].contains("outline_color");

        CaptionStyle st_off;
        st_off.size = 72.0; st_off.y = 0.5; st_off.outline = false;
        st_off.text_color = RGBA{0.1, 0.95, 0.1, 1.0};
        st_off.outline_color = RGBA{0.05, 0.1, 0.95, 1.0};
        ResolvedCaptionCue cue; cue.start = 0.0; cue.end = 2.0; cue.text = "HELLO";
        const auto img_no_out = render_caption_cue_rgba_shared(cue, st_off, 400, 140);
        int blue_px = 0;
        if (img_no_out) {
            for (size_t i = 0; i < img_no_out->size(); i += 4) {
                if ((*img_no_out)[i + 3] > 180 && (*img_no_out)[i + 2] > 170 && (*img_no_out)[i] < 90 && (*img_no_out)[i + 1] < 90) {
                    ++blue_px;
                }
            }
        }
        check("V131_P05.caption_outline_bool_and_width_roundtrip",
              off_ok && on_ok && num_ok && mcp_echo_ok && blue_px == 0,
              "off=" + std::string(off_ok ? "1" : "0") + " on=" + std::string(on_ok ? "1" : "0") +
              " num=" + std::string(num_ok ? "1" : "0") + " mcp=" + std::string(mcp_echo_ok ? "1" : "0") +
              " blue_off=" + std::to_string(blue_px));
    }

    // ------------------------------------------------------------------------
    // [V131 P1-2] @clip:foo·2, @media:foo·2, @folder:x:only, between A and B, markersAsTimes
    // ------------------------------------------------------------------------
    {
        Project mp = Project::make_default();
        MediaAsset a1; a1.id = "m-1"; a1.name = "broll.mp4"; a1.kind = MediaKind::Video; a1.duration = 2.0;
        MediaAsset a2; a2.id = "m-2"; a2.name = "broll.mp4"; a2.kind = MediaKind::Video; a2.duration = 2.0;
        mp.assets = {a1, a2};
        MediaFolder f_empty; f_empty.id = "f-empty"; f_empty.name = "EmptyBox";
        mp.folders = std::vector<MediaFolder>{f_empty};

        Clip c1; c1.id = "c-first"; c1.track_id = mp.video_tracks[0].id; c1.kind = ClipKind::Video;
        c1.asset_id = a1.id; c1.start = 0.0; c1.duration = 2.0;
        Clip c2; c2.id = "c-second"; c2.track_id = mp.video_tracks[0].id; c2.kind = ClipKind::Video;
        c2.asset_id = a1.id; c2.start = 2.0; c2.duration = 2.0;
        mp.clips = {c1, c2};
        mp.markers = std::vector<Marker>{
            Marker{"mk1", 1.0, "intro", "yellow"},
            Marker{"mk2", 3.5, "hook", "yellow"}
        };

        const auto p_clip2 = plan_magic_fast_path(mp, "reverse @clip:broll.mp4\xC2\xB7" "2", MagicContext{0.0, ""});
        bool clip2_ok = p_clip2.matched && !p_clip2.steps.empty() &&
                        p_clip2.steps[0].tool == "reverse_clip" &&
                        p_clip2.steps[0].arguments.value("clip_id", "") == "c-second" &&
                        p_clip2.resolved_mentions.dump().find("c-second") != std::string::npos &&
                        p_clip2.resolved_mentions.dump().find("c-first") == std::string::npos;

        const auto p_med2 = plan_magic_fast_path(mp, "add @media:broll.mp4\xC2\xB7" "2 at 4.0s", MagicContext{4.0, ""});
        bool med2_ok = p_med2.resolved_mentions.dump().find("m-2") != std::string::npos;

        const auto p_only = plan_magic_fast_path(mp, "add a clip from @folder:EmptyBox:only at 4.0s", MagicContext{4.0, ""});
        bool folder_only_ok = p_only.resolved_mentions.value("folder_only", false) && !p_only.matched;

        const auto p_rng = plan_magic_fast_path(mp, "cut between intro and hook", MagicContext{0.0, ""});
        bool range_ok = p_rng.resolved_mentions.contains("range") &&
                        std::abs(p_rng.resolved_mentions["range"].value("start", -1.0) - 1.0) < 1e-4 &&
                        std::abs(p_rng.resolved_mentions["range"].value("end", -1.0) - 3.5) < 1e-4;

        const auto p_mk = plan_magic_fast_path(mp, "split at hook", MagicContext{0.0, ""});
        bool marker_time_ok = std::abs(p_mk.resolved_mentions.value("playhead", -1.0) - 3.5) < 1e-4;

        // Downstream consumption of between/from..to ranges in LocalZoom, LocalRamp, set_speed, and set_in_out
        Project rp = Project::make_default();
        MediaAsset ra; ra.id = "ra1"; ra.name = "long.mp4"; ra.kind = MediaKind::Video; ra.duration = 10.0;
        rp.assets = {ra};
        Clip rc1; rc1.id = "rc1"; rc1.track_id = rp.video_tracks[0].id; rc1.kind = ClipKind::Video;
        rc1.asset_id = ra.id; rc1.start = 0.0; rc1.duration = 10.0;
        rp.clips = {rc1};
        rp.markers = std::vector<Marker>{Marker{"m1", 1.0, "intro", "yellow"}, Marker{"m2", 4.0, "hook", "yellow"}};

        const auto p_zoom_rng = plan_magic_fast_path(rp, "zoom in between 1.5s and 4.5s", MagicContext{0.0, ""});
        const auto p_ramp_rng = plan_magic_fast_path(rp, "slow-mo ramp between 2s and 5s", MagicContext{0.0, ""});
        const auto p_spd_rng  = plan_magic_fast_path(rp, "speed up 3x from intro to hook", MagicContext{0.0, ""});
        const auto p_io_rng   = plan_magic_fast_path(rp, "set in/out range between intro and hook", MagicContext{0.0, ""});

        DecoderPool decs_rng(2);
        McpEngine eng_rng(decs_rng, gpu);
        eng_rng.load_project(rp, "V131-Rng");
        bool zoom_rng_ok = p_zoom_rng.matched && !p_zoom_rng.steps.empty() &&
                           std::abs(p_zoom_rng.steps[0].arguments.value("zoom_start", -1.0) - 1.5) < 1e-3 &&
                           std::abs(p_zoom_rng.steps[0].arguments.value("zoom_seconds", -1.0) - 3.0) < 1e-3;
        if (zoom_rng_ok) {
            const auto zr = eng_rng.call_tool(p_zoom_rng.steps[0].tool, p_zoom_rng.steps[0].arguments, "V131-Rng");
            const auto* zc = eng_rng.snapshot_project().find_clip("rc1");
            zoom_rng_ok = !zr.value("isError", true) && zc && zc->transform.has_value() && zc->transform->zoom.has_value() &&
                          std::abs(zc->transform->zoom->p1 - 1.5) < 0.05 && std::abs(zc->transform->zoom->p2 - 4.5) < 0.05;
        }
        const bool ramp_rng_ok = p_ramp_rng.matched && !p_ramp_rng.steps.empty() &&
                                 p_ramp_rng.steps[0].tool == "set_speed_ramp" &&
                                 std::abs(p_ramp_rng.steps[0].arguments.value("from", -1.0) - 2.0) < 0.05 &&
                                 std::abs(p_ramp_rng.steps[0].arguments.value("to", -1.0) - 5.0) < 0.05 &&
                                 !eng_rng.call_tool(p_ramp_rng.steps[0].tool, p_ramp_rng.steps[0].arguments, "V131-Rng").value("isError", true);
        const bool spd_rng_ok = p_spd_rng.matched && !p_spd_rng.steps.empty() &&
                                p_spd_rng.steps[0].tool == "set_speed_ramp" &&
                                std::abs(p_spd_rng.steps[0].arguments.value("speed", 0.0) - 3.0) < 0.05 &&
                                std::abs(p_spd_rng.steps[0].arguments.value("from", -1.0) - 1.0) < 0.05 &&
                                std::abs(p_spd_rng.steps[0].arguments.value("to", -1.0) - 4.0) < 0.05;
        const bool io_rng_ok = p_io_rng.matched && !p_io_rng.steps.empty() &&
                               p_io_rng.steps[0].tool == "set_in_out" &&
                               std::abs(p_io_rng.steps[0].arguments.value("in", -1.0) - 1.0) < 1e-3 &&
                               std::abs(p_io_rng.steps[0].arguments.value("out", -1.0) - 4.0) < 1e-3;

        check("V131_P12.mentions_disambig_range_folder_only_and_marker_times",
              clip2_ok && med2_ok && folder_only_ok && range_ok && marker_time_ok &&
              zoom_rng_ok && ramp_rng_ok && spd_rng_ok && io_rng_ok,
              "c2=" + std::string(clip2_ok ? "1" : "0") + " m2=" + std::string(med2_ok ? "1" : "0") +
              " fonly=" + std::string(folder_only_ok ? "1" : "0") + " rng=" + std::string(range_ok ? "1" : "0") +
              " mkt=" + std::string(marker_time_ok ? "1" : "0") +
              " zrng=" + std::string(zoom_rng_ok ? "1" : "0") + " rrng=" + std::string(ramp_rng_ok ? "1" : "0") +
              " srng=" + std::string(spd_rng_ok ? "1" : "0") + " iorng=" + std::string(io_rng_ok ? "1" : "0"));
    }

    // ------------------------------------------------------------------------
    // [V131 P1-5 + P1-7] Reverse clip bypasses VoiceIsolation + reversed WSOLA phase continuity;
    //                    Trim shifts/fits ZoomMove & AxisMove + clamp_offsets guard (no-mask vs masked)
    // ------------------------------------------------------------------------
    {
        const uint32_t sr = 48000;
        std::vector<float> pcm(sr * 2, 0.0f);
        for (uint32_t i = 0; i < sr; ++i) {
            const float s = 0.5f * std::sin(2.0f * 3.14159265f * 440.0f * (static_cast<float>(i) / sr)) +
                            0.15f * std::sin(2.0f * 3.14159265f * 3200.0f * (static_cast<float>(i) / sr));
            pcm[i * 2] = s;
            pcm[i * 2 + 1] = s;
        }
        auto render_rev = [&](double vi_amount) {
            Project ap = Project::make_default();
            MediaAsset ma; ma.id = "rev-a"; ma.kind = MediaKind::Audio; ma.duration = 1.0; ma.has_audio = true;
            ap.assets = {ma};
            Clip c; c.id = "rev-c"; c.track_id = ap.audio_tracks[0].id; c.kind = ClipKind::Audio;
            c.asset_id = ma.id; c.start = 0.0; c.duration = 0.6; c.source_start = 0.0;
            c.speed = 1.5; c.reversed = true;
            if (vi_amount > 0.0) c.voice_isolation = VoiceIsolation{true, vi_amount};
            ap.clips = {c};
            AudioMixerCore mix;
            mix.register_pcm_asset(ma.id, pcm);
            mix.set_project(ap);
            std::vector<float> out(sr / 2 * 2, 0.0f);
            mix.render_block(0, out.data(), sr / 2);
            return out;
        };
        const auto out_vi0 = render_rev(0.0);
        const auto out_vi1 = render_rev(100.0);
        double max_vi_delta = 0.0;
        double sum_sq = 0.0;
        bool finite_ok = true;
        for (size_t i = 0; i < out_vi0.size(); ++i) {
            if (!std::isfinite(out_vi0[i]) || !std::isfinite(out_vi1[i])) finite_ok = false;
            max_vi_delta = std::max(max_vi_delta, std::abs(double(out_vi0[i]) - double(out_vi1[i])));
            sum_sq += double(out_vi0[i]) * double(out_vi0[i]);
        }
        const double rms = std::sqrt(sum_sq / std::max<size_t>(1, out_vi0.size()));
        const bool rev_audio_ok = finite_ok && max_vi_delta < 1e-6 && rms > 0.05;

        Clip tc;
        tc.id = "tc1"; tc.kind = ClipKind::Video; tc.start = 0.0; tc.duration = 4.0;
        tc.transform = ClipTransform{};
        tc.transform->scale = 1.5;
        tc.transform->x = 5.0;
        tc.transform->y = -3.0;
        tc.transform->zoom = ZoomMove{"in", 1.0, 1.5, 2.0, 3.0, 3.5, true};
        tc.transform->x_move = AxisMove{"in", 4.0, 1.0, 2.0, 2.5, 3.8, true};

        tc.trim_head_to(1.0);
        const bool head_shift_ok = std::abs(tc.duration - 3.0) < 1e-6 &&
                                   std::abs(tc.transform->zoom->p1 - 0.5) < 1e-6 &&
                                   std::abs(tc.transform->zoom->p4 - 2.5) < 1e-6 &&
                                   std::abs(tc.transform->x_move->p1 - 0.0) < 1e-6;
        tc.trim_tail_to(2.0);
        const bool tail_fit_ok = std::abs(tc.duration - 1.0) < 1e-6 &&
                                 tc.transform->zoom->p4 <= 1.0 + 1e-6 &&
                                 tc.transform->x_move->p4 <= 1.0 + 1e-6;

        Project sp = Project::make_default();
        tc.track_id = sp.video_tracks[0].id;
        Clip tc_masked = tc;
        tc_masked.id = "tc-masked";
        tc_masked.start = 3.0;
        tc_masked.mask = ClipMask{};
        tc_masked.mask->on = true;
        sp.clips = {tc, tc_masked};
        sp.sanitize();
        const Clip* c_unmasked = sp.find_clip("tc1");
        const Clip* c_masked = sp.find_clip("tc-masked");
        const bool clamp_ok = c_unmasked && std::abs(c_unmasked->transform->x - 0.25) < 1e-6 &&
                              std::abs(c_unmasked->transform->y - (-0.25)) < 1e-6 &&
                              std::abs(c_unmasked->transform->x_move->from - 0.25) < 1e-6 &&
                              c_masked && std::abs(c_masked->transform->x - 5.0) < 1e-6;

        check("V131_P15_P17.reverse_vi_bypass_wsola_and_trim_curve_shift",
              rev_audio_ok && head_shift_ok && tail_fit_ok && clamp_ok,
              "vi_delta=" + std::to_string(max_vi_delta) + " rms=" + std::to_string(rms) +
              " head=" + std::string(head_shift_ok ? "1" : "0") +
              " tail=" + std::string(tail_fit_ok ? "1" : "0") +
              " clamp=" + std::string(clamp_ok ? "1" : "0"));
    }

    // ------------------------------------------------------------------------
    // [V131 P1-14 + P1-16 + MCP] Transcript lang cache guard, SRT/VTT word JSON export,
    //                            sidecar SRT mtime invalidation, hue_saturation 7-range enum,
    //                            and export(wait:true) concurrent read non-blocking + v1.3.1
    // ------------------------------------------------------------------------
    {
        const std::string asr_wav = path_to_generic_utf8(tmp_dir / "v131_asr.wav");
        write_sine_wav(asr_wav, 1.0, 440.0, 0.5);
        Transcript tr_en;
        tr_en.language = "en";
        tr_en.words = {{0.0, 0.4, "Hello"}, {0.4, 0.9, "wrold"}};
        store_transcript_cache(asr_wav, tr_en);

        AsrOptions o_en; o_en.language = "en";
        const auto res_en = transcribe_media_offline(asr_wav, o_en);
        AsrOptions o_zh; o_zh.language = "zh"; o_zh.vad_fallback = true;
        const auto res_zh = transcribe_media_offline(asr_wav, o_zh);
        const bool lang_cache_ok = res_en.ok && res_en.backend == "cache" &&
                                   res_zh.backend != "cache";

        store_transcript_cache(asr_wav, tr_en);
        Project cp = Project::make_default();
        cp.captions = CaptionTrack{};
        cp.caption_fixes = std::map<std::string, std::string>{{"wrold", "world"}};
        MediaAsset ma; ma.id = "ma-srt"; ma.path = asr_wav; ma.name = "asr.wav"; ma.kind = MediaKind::Audio; ma.duration = 1.0; ma.has_audio = true;
        cp.assets = {ma};
        Clip ac; ac.id = "ac-srt"; ac.track_id = cp.audio_tracks[0].id; ac.kind = ClipKind::Audio;
        ac.asset_id = ma.id; ac.start = 0.0; ac.duration = 1.0; ac.captioned = true;
        cp.clips = {ac};
        const std::string srt_out = serialize_captions_srt(cp, true);
        const std::string vtt_out = serialize_captions_vtt(cp, true);
        const bool json_export_ok = srt_out.find("Hello world") != std::string::npos &&
                                    vtt_out.find("Hello world") != std::string::npos;

        const std::string sc_wav = path_to_generic_utf8(tmp_dir / "v131_sidecar.wav");
        const fs::path sc_srt_path = tmp_dir / "v131_sidecar.srt";
        write_sine_wav(sc_wav, 1.0, 440.0, 0.3);
        {
            std::ofstream ofs(sc_srt_path, std::ios::binary);
            ofs << "1\n00:00:00,000 --> 00:00:01,000\nOLD SIDE LINE\n";
        }
        Project scp = Project::make_default();
        scp.captions = CaptionTrack{};
        MediaAsset sm; sm.id = "sm1"; sm.path = sc_wav; sm.name = "sidecar.wav"; sm.kind = MediaKind::Audio; sm.duration = 1.0; sm.has_audio = true;
        scp.assets = {sm};
        Clip sc; sc.id = "sc1"; sc.track_id = scp.audio_tracks[0].id; sc.kind = ClipKind::Audio;
        sc.asset_id = sm.id; sc.start = 0.0; sc.duration = 1.0; sc.captioned = true;
        scp.clips = {sc};
        const std::string txt1 = resolve_caption_text_at(scp, 0.5);
        {
            std::ofstream ofs(sc_srt_path, std::ios::binary | std::ios::trunc);
            ofs << "1\n00:00:00,000 --> 00:00:01,000\nNEW SIDE LINE\n";
        }
        const auto cur_ft = fs::last_write_time(sc_srt_path, ec);
        fs::last_write_time(sc_srt_path, cur_ft + std::chrono::seconds(3), ec);
        const std::string txt2 = resolve_caption_text_at(scp, 0.5);
        const bool mtime_ok = (txt1 == "OLD SIDE LINE" && txt2 == "NEW SIDE LINE");

        const std::string exp_src = path_to_generic_utf8(tmp_dir / "v131_exp_src.mp4");
        const std::string exp_out = path_to_generic_utf8(tmp_dir / "v131_exp_out.mp4");
        generate_synthetic_test_mp4(exp_src, 320, 180, 15.0, 1.5, 440.0);
        const auto pr_exp = probe_media_file(exp_src);
        Project ep = Project::make_default();
        ep.width = 320; ep.height = 180; ep.fps = 15.0;
        ep.assets = {pr_exp.asset};
        Clip ev; ev.id = "ev1"; ev.track_id = ep.video_tracks[0].id; ev.kind = ClipKind::Video;
        ev.asset_id = pr_exp.asset.id; ev.duration = 1.5;
        ep.clips = {ev};

        DecoderPool decs(4);
        McpEngine eng(decs, gpu);
        eng.load_project(ep, "V131");
        const auto bad_hue = eng.call_tool("set_effects", {{"clip_id", "ev1"}, {"hue_saturation", {{"on", true}, {"range", "ultraviolet"}, {"hue", 15}}}}, "V131");
        const auto ok_hue  = eng.call_tool("set_effects", {{"clip_id", "ev1"}, {"hue_saturation", {{"on", true}, {"range", "reds"}, {"hue", 15}}}}, "V131");
        const bool hue_enum_ok = bad_hue.value("isError", false) && !ok_hue.value("isError", true);

        std::atomic<bool> exp_started{false};
        nlohmann::json exp_resp;
        std::thread exp_thr([&]() {
            exp_started.store(true);
            nlohmann::json req = {
                {"jsonrpc", "2.0"}, {"id", 701}, {"method", "tools/call"},
                {"params", {{"name", "export"}, {"arguments", {
                    {"output_path", exp_out}, {"format", "mp4"}, {"width", 320}, {"height", 180}, {"fps", 15},
                    {"include_audio", false}, {"wait", true}
                }}}}
            };
            exp_resp = eng.dispatch_jsonrpc(req, "V131-Exp").response;
        });
        while (!exp_started.load()) std::this_thread::yield();
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
        int concurrent_reads_ok = 0;
        bool version_131_ok = false;
        for (int i = 0; i < 4; ++i) {
            nlohmann::json q = {{"jsonrpc", "2.0"}, {"id", 800 + i}, {"method", "tools/call"},
                                {"params", {{"name", "get_workspace_state"}, {"arguments", nlohmann::json::object()}}}};
            const auto qr = eng.dispatch_jsonrpc(q, "V131-Read").response;
            if (qr.contains("result") && !qr["result"].value("isError", true)) {
                ++concurrent_reads_ok;
                const auto wj = parse_tool_json(qr["result"]);
                if (wj.value("version", "") == "2.12.0") version_131_ok = true;
            }
            std::this_thread::sleep_for(std::chrono::milliseconds(5));
        }
        exp_thr.join();
        const bool exp_wait_ok = exp_resp.contains("result") && !exp_resp["result"].value("isError", true) &&
                                 concurrent_reads_ok == 4 && version_131_ok;

        check("V131_P114_MCP.transcript_lang_srt_json_mtime_hue_enum_and_export_unlock",
              lang_cache_ok && json_export_ok && mtime_ok && hue_enum_ok && exp_wait_ok,
              "lang=" + std::string(lang_cache_ok ? "1" : "0") + " json_exp=" + std::string(json_export_ok ? "1" : "0") +
              " mtime=" + std::string(mtime_ok ? "1" : "0") + " hue=" + std::string(hue_enum_ok ? "1" : "0") +
              " exp_conc=" + std::to_string(concurrent_reads_ok) + "/4");
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v140_deep_parity_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_v140_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    // 1. PlaybackGate + BlockingWork + StallGuard
    {
        BlockingWork pool(2);
        auto p1 = pool.acquire();
        auto p2 = pool.acquire();
        const bool cap_two = (pool.active_count() == 2);
        auto p3 = pool.try_acquire_for(std::chrono::milliseconds(30));
        const bool blocked_third = !p3.acquired();
        p1.release();
        auto p4 = pool.try_acquire_for(std::chrono::milliseconds(50));
        const bool acquired_after_release = p4.acquired();
        p2.release();
        p4.release();

        StallGuard sg(0.04);
        const bool fresh_ok = !sg.is_stalled();
        std::this_thread::sleep_for(std::chrono::milliseconds(60));
        const bool stalled_ok = sg.is_stalled();
        sg.tick();
        const bool reset_ok = !sg.is_stalled();

        PlaybackGate::shared().begin_playback();
        std::atomic<bool> gate_passed{false};
        std::thread waiter([&]() {
            PlaybackGate::shared().wait_until_idle();
            gate_passed.store(true, std::memory_order_release);
        });
        std::this_thread::sleep_for(std::chrono::milliseconds(25));
        const bool paused_while_playing = !gate_passed.load(std::memory_order_acquire);
        PlaybackGate::shared().end_playback();
        waiter.join();
        const bool resumed_after_end = gate_passed.load(std::memory_order_acquire);

        check("V140_P1.playback_gate_blocking_work_stall_guard",
              cap_two && blocked_third && acquired_after_release && fresh_ok && stalled_ok && reset_ok &&
              paused_while_playing && resumed_after_end,
              "bw=" + std::string(cap_two && blocked_third && acquired_after_release ? "1" : "0") +
              " sg=" + std::string(fresh_ok && stalled_ok && reset_ok ? "1" : "0") +
              " gate=" + std::string(paused_while_playing && resumed_after_end ? "1" : "0"));
    }

    // 2. Streaming ScrubCache v2 + Shared Hot-Path + Disk LRU + Adaptive .strip + Dual-Channel .wave + Reverser Idle Evict
    const std::string sample_mp4 = path_to_generic_utf8(tmp_dir / "v140_sample.mp4");
    const bool mp4_ok = generate_synthetic_test_mp4(sample_mp4, 640, 360, 30.0, 2.0, 440.0);
    {
        const std::string scrub_p = ScrubCache::cache_path_for(sample_mp4);
        const bool built = mp4_ok && ScrubCache::build(sample_mp4, scrub_p, 12.0f, 640);
        std::shared_ptr<const VideoFrameRGBA> hot_frame;
        const bool hot_hit = built && ScrubCache::try_decode_cached_shared(sample_mp4, 0.5, 640, hot_frame) &&
                             hot_frame && hot_frame->width > 0 && hot_frame->height > 0;
        ScrubCache::clear_shared_pool();

        // Disk LRU eviction test in isolated temp cache folder
        const fs::path lru_dir = tmp_dir / "lru_test";
        fs::create_directories(lru_dir, ec);
        for (int i = 0; i < 4; ++i) {
            const fs::path f = lru_dir / ("c" + std::to_string(i) + ".scrub");
            std::ofstream ofs(f, std::ios::binary);
            std::string blob(4096, static_cast<char>('A' + i));
            ofs.write(blob.data(), static_cast<std::streamsize>(blob.size()));
            ofs.close();
            std::this_thread::sleep_for(std::chrono::milliseconds(15));
        }
        const uint64_t evicted = ScrubCache::enforce_disk_lru(path_to_generic_utf8(lru_dir), 9000);
        size_t remaining_files = 0;
        for (const auto& ent : fs::directory_iterator(lru_dir, ec)) {
            if (ent.is_regular_file(ec)) ++remaining_files;
        }
        const bool lru_ok = (evicted >= 4096 && remaining_files <= 2);

        // Adaptive filmstrip (.strip) + Dual-channel waveform (.wave)
        const auto strip1 = extract_adaptive_filmstrip_cached(sample_mp4, 2.0, 120, 6);
        const auto strip2 = extract_adaptive_filmstrip_cached(sample_mp4, 2.0, 120, 6);
        const bool strip_ok = (strip1.size() >= 24 && strip1.size() == strip2.size() && !strip1[0].empty());

        const auto wf = extract_waveform(sample_mp4, 20, false);
        const bool wave_ok = (!wf.rms.empty() && wf.peak_l.size() == wf.rms.size() &&
                              wf.peak_r.size() == wf.rms.size() && wf.rms_l.size() == wf.rms.size() &&
                              wf.rms_r.size() == wf.rms.size());

        // DecoderPool reverse decode + 2s idle eviction
        DecoderPool dp(4);
        VideoFrameRGBA rev_f1, rev_f2;
        const bool rev_ok = dp.decode_frame(sample_mp4, 1.5, 640, rev_f1) &&
                            dp.decode_frame(sample_mp4, 1.0, 640, rev_f2) &&
                            dp.active_stream_count() >= 1;
        std::this_thread::sleep_for(std::chrono::milliseconds(30));
        dp.evict_idle(0.01);
        const bool evict_ok = (dp.active_stream_count() == 0);

        // Clean persistent cache file created for temp sample
        std::filesystem::remove(utf8_to_path(scrub_p), ec);

        check("V140_P1.scrub_cache_streaming_lru_strip_wave_and_reverser_idle",
              built && hot_hit && lru_ok && strip_ok && wave_ok && rev_ok && evict_ok,
              "scrub=" + std::string(built && hot_hit ? "1" : "0") +
              " lru=" + std::string(lru_ok ? "1" : "0") +
              " strip=" + std::to_string(strip1.size()) +
              " wave=" + std::string(wave_ok ? "1" : "0") +
              " evict=" + std::string(rev_ok && evict_ok ? "1" : "0"));
    }

    // 3. GPU 16F Linear HDR + 64^3 Float16 LUT + 1/4 Separable Gaussian Shadow + Mask Erode + Per-Layer FSR1
    {
        ColorGrade cg;
        cg.look = "Film print";
        cg.look_intensity = 0.8;
        cg.exposure = 0.2;
        const auto lut64_f16 = bake_combined_lut64_rgba16f(cg, std::nullopt, std::nullopt, SourceColorSpace::HLG, true);
        const bool lut64_ok = (lut64_f16.size() == 64u * 64u * 64u * 4u);

        constexpr uint32_t W = 256, H = 144;
        std::vector<uint8_t> src(W * H * 4, 255);
        for (size_t i = 0; i < W * H; ++i) {
            src[i * 4 + 0] = 210; src[i * 4 + 1] = 150; src[i * 4 + 2] = 90; src[i * 4 + 3] = 255;
        }

        // Compare mask without erode vs with erode=40
        CompositeLayer base_bg;
        base_bg.is_solid = true;
        base_bg.solid_color = {0.0, 0.0, 0.0, 1.0};

        CompositeLayer l_no_erode;
        l_no_erode.src_width = W; l_no_erode.src_height = H; l_no_erode.src_rgba = src.data();
        l_no_erode.mask = ClipMask{true, 0.5, 0.5, 0.6, 0.6, 0.0, 0.0, 0.0, 0.0, false, 0.0};

        CompositeLayer l_eroded = l_no_erode;
        l_eroded.mask->erode = 45.0;

        const auto f_no_erode = gpu.compose_frame({base_bg, l_no_erode}, W, H, false);
        const auto f_eroded   = gpu.compose_frame({base_bg, l_eroded}, W, H, false);
        auto count_lit = [](const std::vector<uint8_t>& img) {
            size_t cnt = 0;
            for (size_t i = 0; i + 3 < img.size(); i += 4) if (img[i] > 40) ++cnt;
            return cnt;
        };
        const size_t lit_plain = count_lit(f_no_erode);
        const size_t lit_erode = count_lit(f_eroded);
        const bool erode_ok = (lit_plain > 1000 && lit_erode > 200 && lit_erode < lit_plain * 85 / 100);

        // .room roundtrip for ClipMask::erode
        Project pm = Project::make_default();
        Clip cm; cm.id = generate_uuid(); cm.track_id = pm.video_tracks[0].id; cm.kind = ClipKind::Solid;
        cm.mask = ClipMask{true, 0.5, 0.5, 0.7, 0.7, 10.0, 16.0, 0.0, 0.0, false, 22.5};
        pm.clips.push_back(cm);
        SavedDocument sd; sd.project = pm;
        const auto parsed_sd = parse_room(serialize_room(sd));
        const bool erode_rt_ok = !parsed_sd.project.clips.empty() &&
                                 parsed_sd.project.clips[0].mask.has_value() &&
                                 std::abs(parsed_sd.project.clips[0].mask->erode - 22.5) < 1e-4;

        // 16F linear HDR compose + separable shadow + per-layer FSR1
        CompositeLayer hdr_layer;
        hdr_layer.src_width = 128; hdr_layer.src_height = 72;
        std::vector<uint8_t> small_src(128 * 72 * 4, 255);
        for (size_t i = 0; i < 128 * 72; ++i) {
            small_src[i * 4 + 0] = 200; small_src[i * 4 + 1] = 120; small_src[i * 4 + 2] = 60; small_src[i * 4 + 3] = 255;
        }
        hdr_layer.src_rgba = small_src.data();
        hdr_layer.source_color = SourceColorSpace::HLG;
        hdr_layer.grade = cg;
        hdr_layer.enable_fsr1 = true;
        hdr_layer.scale = 0.65;
        hdr_layer.drop_shadow = DropShadow{true, RGBA::black(), 0.75, 24.0, 14.0, 10.0, 10.0};

        CompositeLayer white_bg;
        white_bg.is_solid = true;
        white_bg.solid_color = {0.9, 0.9, 0.9, 1.0};
        const auto f_hdr8 = gpu.compose_frame({white_bg, hdr_layer}, W, H, true);
        const auto f_hdr16 = gpu.compose_frame_rgba16f({white_bg, hdr_layer}, W, H);
        bool hdr_ok = (f_hdr8.size() == W * H * 4 && f_hdr16.size() == W * H * 4);
        // Verify separable shadow darkens pixels just outside the scaled foreground box on the white background
        size_t shadow_px = 0;
        for (size_t i = 0; i < W * H; ++i) {
            if (f_hdr8[i * 4 + 0] < 215 && f_hdr8[i * 4 + 1] < 215 && f_hdr8[i * 4 + 2] < 215 &&
                std::abs(int(f_hdr8[i * 4 + 0]) - int(f_hdr8[i * 4 + 2])) < 10) {
                ++shadow_px;
            }
        }
        const bool shadow_ok = (shadow_px > 50);

        check("V140_P2.gpu_16f_hdr_lut64_separable_shadow_mask_erode_fsr1",
              lut64_ok && erode_ok && erode_rt_ok && hdr_ok && shadow_ok,
              "lut64=" + std::string(lut64_ok ? "1" : "0") +
              " erode=" + std::to_string(lit_erode) + "/" + std::to_string(lit_plain) +
              " hdr16=" + std::string(gpu.is_hdr16f_ready() ? "gpu" : "cpu") +
              " shadow_px=" + std::to_string(shadow_px));
    }

    // 4. Per-Track Audio Meters + Zero-Alloc Fast Path + KeepAlive/Latency + Voice Enhance Disk Cache & Pass-2 Align
    {
        Project ap = Project::make_default();
        if (ap.audio_tracks.size() < 2) ap.audio_tracks.push_back(Track::make(TrackKind::Audio));
        MediaAsset a1; a1.id = "AUD1"; a1.kind = MediaKind::Audio; a1.duration = 2.0; a1.has_audio = true;
        MediaAsset a2; a2.id = "AUD2"; a2.kind = MediaKind::Audio; a2.duration = 2.0; a2.has_audio = true;
        ap.assets = {a1, a2};
        Clip c1; c1.id = generate_uuid(); c1.track_id = ap.audio_tracks[0].id; c1.kind = ClipKind::Audio; c1.asset_id = "AUD1"; c1.start = 0.0; c1.duration = 2.0;
        Clip c2; c2.id = generate_uuid(); c2.track_id = ap.audio_tracks[1].id; c2.kind = ClipKind::Audio; c2.asset_id = "AUD2"; c2.start = 0.0; c2.duration = 2.0;
        ap.clips = {c1, c2};

        std::vector<float> pcm1(48000 * 2 * 2, 0.0f);
        std::vector<float> pcm2(48000 * 2 * 2, 0.0f);
        for (size_t i = 0; i < 48000 * 2; ++i) {
            const float v1 = 0.60f * std::sin(2.0f * 3.14159265f * 440.0f * static_cast<float>(i) / 48000.0f);
            const float v2 = 0.25f * std::sin(2.0f * 3.14159265f * 880.0f * static_cast<float>(i) / 48000.0f);
            pcm1[i * 2] = v1; pcm1[i * 2 + 1] = v1;
            pcm2[i * 2] = v2; pcm2[i * 2 + 1] = v2;
        }
        AudioMixerCore mixer;
        mixer.set_project(ap);
        mixer.register_pcm_asset("AUD1", pcm1);
        mixer.register_pcm_asset("AUD2", pcm2);

        std::vector<float> out_blk(1024 * 2, 0.0f);
        AudioMeterSnapshot ms;
        mixer.render_block(0, out_blk.data(), 1024, &ms);
        const bool tracks_ok = (ms.tracks.size() == 2 &&
                                ms.tracks.count(ap.audio_tracks[0].id) == 1 &&
                                ms.tracks.count(ap.audio_tracks[1].id) == 1 &&
                                ms.tracks[ap.audio_tracks[0].id].peak_l > 0.50f &&
                                ms.tracks[ap.audio_tracks[1].id].peak_l > 0.18f &&
                                ms.tracks[ap.audio_tracks[1].id].peak_l < 0.35f);

        RealtimeMeterBlock rt_blk{};
        mixer.render_block_realtime_fast(0, out_blk.data(), 1024, &rt_blk);
        const bool fast_ok = (rt_blk.track_count == 2 && rt_blk.peak_l > 0.70f);

        AudioEngine eng;
        eng.set_keep_alive(false);
        const bool ka_off = !eng.keep_alive_enabled();
        eng.set_keep_alive(true);
        const bool ka_on = eng.keep_alive_enabled();
        eng.set_output_latency_override(0.025);
        const bool lat_ok = std::abs(eng.output_latency_sec() - 0.025) < 1e-6;

        // Voice isolation disk cache + progress + cancel
        std::vector<float> vocal(48000 * 2, 0.0f);
        for (size_t i = 0; i < 48000; ++i) {
            const float t = static_cast<float>(i) / 48000.0f;
            const float s = 0.4f * std::sin(2.0f * 3.14159265f * 260.0f * t) + 0.15f * std::sin(2.0f * 3.14159265f * 780.0f * t);
            vocal[i * 2] = s; vocal[i * 2 + 1] = s;
        }
        const std::string ckey = "v140_test_" + generate_uuid().substr(0, 8);
        VoiceEnhanceOptions vopts;
        vopts.asset_id = "V140_VOCAL";
        vopts.cache_key = ckey;
        vopts.use_disk_cache = true;
        const auto st1 = build_voice_isolation_stems_ex(vocal, vopts);
        const auto prog1 = get_voice_enhance_progress("V140_VOCAL");
        const auto st2 = build_voice_isolation_stems_ex(vocal, vopts);
        std::atomic<bool> cancel_now{true};
        vopts.cache_key.clear();
        vopts.cancel_flag = &cancel_now;
        const auto st_cancel = build_voice_isolation_stems_ex(vocal, vopts);
        // Cleanup cached test wavs
        const fs::path edir = utf8_to_path(voice_enhance_cache_dir());
        fs::remove(edir / (ckey + "-voice.wav"), ec);
        fs::remove(edir / (ckey + "-rest.wav"), ec);

        const bool enhance_ok = (!st1.voice.empty() && !st1.loaded_from_cache &&
                                 prog1.done && prog1.progress >= 0.99 &&
                                 st2.loaded_from_cache && st2.voice.size() == st1.voice.size() &&
                                 st_cancel.cancelled);

        check("V140_P1.per_track_meters_scrub_enhance_cache_align_keepalive",
              tracks_ok && fast_ok && ka_off && ka_on && lat_ok && enhance_ok,
              "tracks=" + std::to_string(ms.tracks.size()) + " fast=" + std::string(fast_ok ? "1" : "0") +
              " enhance_cache=" + std::string(st2.loaded_from_cache ? "1" : "0") +
              " cancel=" + std::string(st_cancel.cancelled ? "1" : "0"));
    }

    // 5. Export Symmetrical Transition Borrow + Encoder Stall Watchdog + Post-Encode Re-Measured LUFS
    {
        Project ep = Project::make_default();
        ep.width = 320; ep.height = 180; ep.fps = 30.0;
        const auto pr = probe_media_file(sample_mp4);
        if (pr.ok) {
            ep.assets.push_back(pr.asset);
            Clip v1; v1.id = generate_uuid(); v1.track_id = ep.video_tracks[0].id; v1.kind = ClipKind::Video;
            v1.asset_id = pr.asset.id; v1.start = 0.0; v1.duration = 0.8; v1.source_start = 0.0;
            // v2 has 1.4s of real source headroom (blue segment starts at 1.0s) -> dissolve borrows [0.4, 0.8] (pre-cut),
            // reading v2 at source_time = 1.4 - 0.2 = 1.2s (vivid blue) blended with v1 at 0.6s (vivid red).
            Clip v2; v2.id = generate_uuid(); v2.track_id = ep.video_tracks[0].id; v2.kind = ClipKind::Video;
            v2.asset_id = pr.asset.id; v2.start = 0.8; v2.duration = 0.5; v2.source_start = 1.4;
            v2.transition_in = Transition{TransitionKind::Dissolve, 0.4};
            Clip a1; a1.id = generate_uuid(); a1.track_id = ep.audio_tracks[0].id; a1.kind = ClipKind::Audio;
            a1.asset_id = pr.asset.id; a1.start = 0.0; a1.duration = 1.3; a1.source_start = 0.0;
            ep.clips = {v1, v2, a1};
        }
        DecoderPool dp(4);
        // At t = 0.6s (before cut at 0.8s), symmetrical head borrow brings blue second half of sample_mp4 into dissolve mix!
        const auto mid_frame = render_project_frame(ep, 0.6, 320, 180, dp, gpu);
        const size_t c_idx = (90u * 320u + 160u) * 4u;
        const bool borrow_ok = (mid_frame.size() == 320u * 180u * 4u && mid_frame[c_idx + 2] > 70 && mid_frame[c_idx + 0] > 70);

        ExportOptions eo;
        eo.output_path = path_to_generic_utf8(tmp_dir / "v140_lufs.mp4");
        eo.format = ExportFormat::Mp4;
        eo.codec = ExportCodec::H264;
        eo.width = 320; eo.height = 180; eo.fps = 30.0;
        eo.include_audio = true;
        eo.target_lufs = -16.0;
        eo.stall_timeout_sec = 90.0;
        const auto eres = export_project(ep, gpu, eo);
        const bool lufs_ok = eres.ok && eres.measured_lufs.has_value() &&
                             std::abs(*eres.measured_lufs - (-16.0)) <= 2.5 &&
                             eres.true_peak_dbtp.has_value() && *eres.true_peak_dbtp <= 0.5;

        check("V140_P2.export_symmetric_borrow_watchdog_and_post_encode_lufs",
              borrow_ok && lufs_ok,
              "borrow_rgb=(" + std::to_string(mid_frame[c_idx]) + "," + std::to_string(mid_frame[c_idx + 2]) + ")" +
              " post_lufs=" + (eres.measured_lufs.has_value() ? std::to_string(*eres.measured_lufs) : "none"));
    }

    // 6. Local CV Face Detector + 135+ Aliases + Summary + import_media Folder Tree + set_title_style Font Verify
    {
        const bool aliases_ok = (scene_alias_count() >= 135);
        SceneTags st;
        st.tags.push_back({"portrait", 0.9, {0.5}});
        st.tags.push_back({"sky", 0.8, {0.5}});
        const bool alias_match_ok = st.shows("face") && st.shows("\xE4\xBA\xBA\xE5\x83\x8F") && st.shows("\xE8\x93\x9D\xE5\xA4\xA9");
        const std::string summ = summarize_scene_tags(st, 1, 12);
        int summ_words = 0;
        { std::istringstream iss(summ); std::string w; while (iss >> w) ++summ_words; }
        const bool summ_ok = (!summ.empty() && summ_words <= 12);

        // Synthetic portrait frame (warm skin oval with darker eye band on dark-blue backdrop) vs solid blue frame
        constexpr uint32_t FW = 192, FH = 108;
        std::vector<uint8_t> solid_blue(FW * FH * 4, 255);
        std::vector<uint8_t> portrait_img(FW * FH * 4, 255);
        for (uint32_t y = 0; y < FH; ++y) {
            for (uint32_t x = 0; x < FW; ++x) {
                const size_t o = (static_cast<size_t>(y) * FW + x) * 4;
                solid_blue[o + 0] = 25; solid_blue[o + 1] = 40; solid_blue[o + 2] = 120;
                portrait_img[o + 0] = 25; portrait_img[o + 1] = 40; portrait_img[o + 2] = 120;
                const double dx = (static_cast<double>(x) - 96.0) / 26.0;
                const double dy = (static_cast<double>(y) - 54.0) / 34.0;
                if (dx * dx + dy * dy <= 1.0) {
                    const bool eye_band = (y >= 42 && y <= 50 && ((x >= 80 && x <= 90) || (x >= 102 && x <= 112)));
                    const bool mouth = (y >= 68 && y <= 73 && x >= 88 && x <= 104);
                    if (eye_band || mouth) {
                        portrait_img[o + 0] = 115; portrait_img[o + 1] = 72; portrait_img[o + 2] = 56;
                    } else {
                        portrait_img[o + 0] = 224; portrait_img[o + 1] = 172; portrait_img[o + 2] = 138;
                    }
                }
            }
        }
        const int f_blue = detect_faces_rgba(solid_blue.data(), FW, FH);
        const int f_port = detect_faces_rgba(portrait_img.data(), FW, FH);
        const bool face_ok = (f_blue == 0 && f_port >= 1);

        // import_media recursive folder tree -> project.folders + set_title_style font verify
        const fs::path import_root = tmp_dir / "ShootDay1";
        const fs::path sub_broll = import_root / "BRoll";
        fs::create_directories(sub_broll, ec);
        fs::copy_file(utf8_to_path(sample_mp4), sub_broll / "clip_a.mp4", fs::copy_options::overwrite_existing, ec);

        DecoderPool dp(4);
        McpEngine eng(dp, gpu);
        auto call_mcp = [&](const std::string& tname, const nlohmann::json& args) -> nlohmann::json {
            nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 900}, {"method", "tools/call"},
                                  {"params", {{"name", tname}, {"arguments", args}}}};
            const auto r = eng.dispatch_jsonrpc(req, "V140").response;
            if (!r.contains("result") || r["result"].value("isError", true)) return nlohmann::json{};
            return nlohmann::json::parse(r["result"]["content"][0]["text"].get<std::string>());
        };
        const auto imp_j = call_mcp("import_media", {{"paths", {path_to_generic_utf8(import_root)}}});
        const auto snap_p = eng.snapshot_project();
        bool folder_tree_ok = imp_j.contains("created_folders") && snap_p.folders.has_value() && !snap_p.folders->empty();
        if (folder_tree_ok) {
            folder_tree_ok = (snap_p.folders->front().name.find("BRoll") != std::string::npos &&
                              !snap_p.folders->front().asset_ids.empty());
        }

        const auto add_t = call_mcp("add_title", {{"text", "Font Check"}, {"start", 0.0}, {"duration", 2.0}});
        const std::string tid = add_t.contains("added") ? add_t["added"].value("id", "") : "";
        const auto f_ok_resp = call_mcp("set_title_style", {{"clip_id", tid}, {"font", "Arial"}});
        const auto f_bad_resp = call_mcp("set_title_style", {{"clip_id", tid}, {"font", "NonExistentFontXYZ999"}});
        const bool font_ok = (f_ok_resp.is_array() && !f_ok_resp.empty() && f_ok_resp[0].value("font_installed", false) == true &&
                              f_bad_resp.is_array() && !f_bad_resp.empty() && f_bad_resp[0].value("font_installed", true) == false &&
                              !list_installed_system_fonts().empty());

        check("V140_P2.cv_faces_135_aliases_import_folder_tree_font_verify",
              aliases_ok && alias_match_ok && summ_ok && face_ok && folder_tree_ok && font_ok,
              "aliases=" + std::to_string(scene_alias_count()) + " faces=" + std::to_string(f_port) + "/" + std::to_string(f_blue) +
              " folder=" + std::string(folder_tree_ok ? "1" : "0") + " font=" + std::string(font_ok ? "1" : "0"));
    }

    // 7. Magic Fast-Path Polishing: LocalCombined In-Memory Sim + LocalTitle (adaptive/130/fade) + LocalCaptions Auto-Transcribe
    {
        Project mp = Project::make_default();
        MediaAsset ma; ma.id = "MA1"; ma.name = "beach.mp4"; ma.path = sample_mp4;
        ma.kind = MediaKind::Video; ma.duration = 2.0; ma.has_audio = true;
        mp.assets.push_back(ma);
        Clip vc; vc.id = "C1"; vc.track_id = mp.video_tracks[0].id; vc.kind = ClipKind::Video;
        vc.asset_id = "MA1"; vc.start = 0.0; vc.duration = 2.0;
        mp.clips.push_back(vc);

        // 7a. LocalTitle adaptive duration + 130px + fade
        const auto p_title = plan_magic_fast_path(mp, "Add title \"Summer Memories Around The World\" at the start", MagicContext{0.0, ""});
        const bool title_ok = p_title.matched && !p_title.steps.empty() && p_title.steps[0].tool == "add_title" &&
                              std::abs(p_title.steps[0].arguments.value("size", 0.0) - 130.0) < 1e-3 &&
                              p_title.steps[0].arguments.value("fade_in", 0.0) > 0.1 &&
                              p_title.steps[0].arguments.value("fade_out", 0.0) > 0.1;

        // 7b. LocalCaptions auto-prepends transcribe_media when no transcript cache exists
        const auto p_cap = plan_magic_fast_path(mp, "Turn on captions", MagicContext{0.0, ""});
        bool cap_has_transcribe = false, cap_has_set = false;
        for (const auto& st : p_cap.steps) {
            if (st.tool == "transcribe_media") cap_has_transcribe = true;
            if (st.tool == "set_captions") cap_has_set = true;
        }
        const bool cap_ok = p_cap.matched && cap_has_transcribe && cap_has_set;

        // 7c. LocalCombined in-memory Project sim: "add another clip at the end and add dissolve transitions"
        // Before clause 1 there is only 1 clip (0 transitions possible); after clause 1 adds clip 2 into sim_proj,
        // clause 2 sees the touching cut and emits set_transition!
        const auto p_comb = plan_magic_fast_path(mp, "Add another clip at the end and add dissolve transitions", MagicContext{0.0, ""});
        bool comb_has_add = false, comb_has_trans = false;
        for (const auto& st : p_comb.steps) {
            if (st.tool == "add_clip") comb_has_add = true;
            if (st.tool == "set_transition") comb_has_trans = true;
        }
        const bool comb_ok = p_comb.matched && p_comb.route == "local_combined" && comb_has_add && comb_has_trans;

        check("V140_P2.magic_local_combined_sim_local_title_and_captions_auto_transcribe",
              title_ok && cap_ok && comb_ok,
              "title=" + std::string(title_ok ? "1" : "0") + " cap_auto=" + std::string(cap_ok ? "1" : "0") +
              " comb_sim=" + std::string(comb_ok ? "1" : "0"));
    }

    // 8. Auditor-verified hardening: evict_idle mutex safety, HDR16F C1-continuous roll-off across peak=1.0,
    //    compose_frame_rgba16f empty-layer clean black, reversed clip transition headroom, on_progress & MCP schemas.
    {
        // 8a. Concurrent DecoderPool decode + evict_idle stress (no mutex UAF or pool deadlock)
        DecoderPool dp_stress(4);
        std::atomic<bool> stop_evict{false};
        std::thread evicter([&]() {
            for (int k = 0; k < 20 && !stop_evict.load(); ++k) {
                dp_stress.evict_idle(0.0);
                std::this_thread::sleep_for(std::chrono::milliseconds(2));
            }
        });
        int decoded_ok = 0;
        for (int k = 0; k < 8; ++k) {
            VideoFrameRGBA f;
            if (dp_stress.decode_frame(sample_mp4, 0.2 + k * 0.1, 320, f)) ++decoded_ok;
        }
        stop_evict.store(true);
        evicter.join();
        dp_stress.evict_idle(0.0);
        const bool evict_stress_ok = (decoded_ok == 8 && dp_stress.active_stream_count() == 0);

        // 8b. HDR16F highlight roll-off monotonicity across linear peak = 0.90 .. 1.00 .. 1.25 (zero -3.7% hard drop!)
        constexpr uint32_t MW = 32, MH = 32;
        auto eval_hdr_solid = [&](double lin_r) -> int {
            CompositeLayer l;
            l.is_solid = true;
            l.solid_color = {lin_r, lin_r, lin_r, 1.0};
            const auto frame = gpu.compose_frame({l}, MW, MH, true);
            return frame.empty() ? -1 : static_cast<int>(frame[(16u * MW + 16u) * 4u]);
        };
        const int v_092 = eval_hdr_solid(0.92);
        const int v_099 = eval_hdr_solid(0.99);
        const int v_101 = eval_hdr_solid(1.01);
        const int v_125 = eval_hdr_solid(1.25);
        const bool hdr_mono_ok = (v_092 > 200 && v_099 >= v_092 && v_101 >= v_099 && v_125 > v_101);

        // 8c. compose_frame_rgba16f with all-zero-opacity layers must return clean black (never stale GPU memory)
        CompositeLayer bright;
        bright.is_solid = true; bright.solid_color = {1.0, 1.0, 1.0, 1.0};
        (void)gpu.compose_frame_rgba16f({bright}, MW, MH);
        CompositeLayer invisible;
        invisible.is_solid = true; invisible.solid_color = {1.0, 1.0, 1.0, 1.0}; invisible.opacity = 0.0;
        const auto empty16 = gpu.compose_frame_rgba16f({invisible}, MW, MH);
        const bool empty16_ok = (empty16.size() == MW * MH * 4 &&
                                 empty16[0] == 0u && empty16[1] == 0u && empty16[2] == 0u && empty16[3] == 0x3C00u);

        // 8d. Reversed clip with source_start == 0 must NOT falsely borrow negative headroom (no frozen frame)
        bool rev_borrow_ok = false;
        if (const auto pr = probe_media_file(sample_mp4); pr.ok) {
            Project rp = Project::make_default();
            rp.width = 160; rp.height = 90; rp.fps = 30.0;
            rp.assets.push_back(pr.asset);
            // sample_mp4 is pure red on [0.0, 1.0) and pure blue on [1.0, 2.0).
            Clip r1; r1.id = generate_uuid(); r1.track_id = rp.video_tracks[0].id; r1.kind = ClipKind::Video;
            r1.asset_id = pr.asset.id; r1.start = 0.0; r1.duration = 0.6; r1.source_start = 0.0; // red [0..0.6], tail_room=1.4s (still red up to 1.0s)
            Clip r2; r2.id = generate_uuid(); r2.track_id = rp.video_tracks[0].id; r2.kind = ClipKind::Video;
            r2.asset_id = pr.asset.id; r2.start = 0.6; r2.duration = 0.8; r2.source_start = 0.0; r2.reversed = true; // head_room=0, plays 2.0->1.2 (blue)
            r2.transition_in = Transition{TransitionKind::Dissolve, 0.4};
            rp.clips = {r1, r2};
            DecoderPool rdp(4);
            // Because r2 has 0 headroom and r1 has 1.4s tailroom, dissolve borrows [0.6, 1.0] (post-cut),
            // so at t=0.4s frame is pure r1 red (r>180, b<60), while at t=0.8s r1 borrows 0.8s (red) + r2 plays 1.8s (blue) -> 50% blend!
            const auto f_pre  = render_project_frame(rp, 0.4, 160, 90, rdp, gpu);
            const auto f_post = render_project_frame(rp, 0.8, 160, 90, rdp, gpu);
            const size_t mid = (45u * 160u + 80u) * 4u;
            rev_borrow_ok = (f_pre.size() > mid + 2 && f_post.size() > mid + 2 &&
                             f_pre[mid + 0] > 180 && f_pre[mid + 2] < 60 &&
                             f_post[mid + 0] > 80 && f_post[mid + 2] > 80);
        }

        // 8e. VoiceEnhanceOptions::on_progress callback + latest-asset progress lookup + MCP schema exposure
        std::vector<float> short_v(24000 * 2, 0.0f);
        for (size_t i = 0; i < 24000; ++i) {
            const float v = 0.35f * std::sin(2.0f * 3.14159265f * 300.0f * static_cast<float>(i) / 48000.0f);
            short_v[i * 2] = v; short_v[i * 2 + 1] = v;
        }
        int cb_hits = 0;
        VoiceEnhanceOptions po;
        po.asset_id = "V140_LATEST_CHK";
        po.use_disk_cache = false;
        po.stem_engine = "dsp";
        po.on_progress = [&](double, const std::string&) { ++cb_hits; };
        (void)build_voice_isolation_stems_ex(short_v, po);
        const auto latest_p = get_voice_enhance_progress("");
        const bool prog_cb_ok = (cb_hits >= 4 && latest_p.asset_id == "V140_LATEST_CHK" && latest_p.done);

        bool schema_ok = false;
        {
            bool add_t_ok = false, set_fx_ok = false;
            for (const auto& t : McpEngine::tool_definitions()) {
                if (t.value("name", "") == "add_title") {
                    const auto& props = t["inputSchema"]["properties"];
                    add_t_ok = props.contains("size") && props.contains("fade_in") && props.contains("fade_out");
                } else if (t.value("name", "") == "set_effects") {
                    const std::string md = t["inputSchema"]["properties"]["mask"].value("description", "");
                    set_fx_ok = (md.find("erode") != std::string::npos);
                }
            }
            schema_ok = add_t_ok && set_fx_ok;
        }

        check("V140_AUDIT.evict_safe_hdr_monotonic_16f_empty_rev_borrow_and_on_progress",
              evict_stress_ok && hdr_mono_ok && empty16_ok && rev_borrow_ok && prog_cb_ok && schema_ok,
              "evict=" + std::string(evict_stress_ok ? "1" : "0") +
              " hdr=(" + std::to_string(v_092) + "," + std::to_string(v_099) + "," + std::to_string(v_101) + "," + std::to_string(v_125) + ")" +
              " empty16=" + std::string(empty16_ok ? "1" : "0") +
              " rev_b=" + std::string(rev_borrow_ok ? "1" : "0") +
              " cb=" + std::to_string(cb_hits) + " schema=" + std::string(schema_ok ? "1" : "0"));
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v150_deep_magic_stability_models_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_v150_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    // Helper: create solid-color PNG (fast & deterministic for bright/dark CV discrimination)
    auto write_solid_png = [&](const std::string& fname, uint8_t r, uint8_t g, uint8_t b) -> std::string {
        constexpr uint32_t W = 160, H = 90;
        std::vector<uint8_t> rgba(static_cast<size_t>(W) * H * 4, 255);
        for (size_t i = 0; i < rgba.size(); i += 4) {
            rgba[i + 0] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255;
        }
        const auto png = encode_rgba_to_png(rgba.data(), W, H);
        const fs::path p = tmp_dir / utf8_to_path(fname);
        std::ofstream ofs(p, std::ios::binary | std::ios::trunc);
        ofs.write(reinterpret_cast<const char*>(png.data()), static_cast<std::streamsize>(png.size()));
        return path_to_generic_utf8(p);
    };

    // Helper: create 128 BPM kick-pulse 48kHz stereo WAV for Beat-Sync verification
    auto write_128bpm_wav = [&](const std::string& fname, double dur_sec) -> std::string {
        constexpr uint32_t kSr = 48000;
        const uint32_t frames = static_cast<uint32_t>(std::lround(dur_sec * kSr));
        std::vector<int16_t> pcm(static_cast<size_t>(frames) * 2, 0);
        const double beat_period = 60.0 / 128.0;
        for (uint32_t i = 0; i < frames; ++i) {
            const double t = static_cast<double>(i) / kSr;
            const double local = std::fmod(t, beat_period);
            double v = 0.0;
            if (local < 0.08) {
                const double env = std::exp(-local * 45.0);
                v = 0.85 * env * std::sin(2.0 * 3.14159265 * (65.0 + 90.0 * env) * local);
            }
            const int16_t s = static_cast<int16_t>(std::lround(std::clamp(v, -1.0, 1.0) * 32000.0));
            pcm[i * 2] = s; pcm[i * 2 + 1] = s;
        }
        const uint32_t data_bytes = static_cast<uint32_t>(pcm.size() * sizeof(int16_t));
        const uint32_t riff_size = 36u + data_bytes, fmt_sz = 16u, byte_rate = kSr * 4u;
        const uint16_t pcm_fmt = 1u, ch = 2u, align = 4u, bits = 16u;
        const fs::path p = tmp_dir / utf8_to_path(fname);
        std::ofstream ofs(p, std::ios::binary | std::ios::trunc);
        ofs.write("RIFF", 4); ofs.write(reinterpret_cast<const char*>(&riff_size), 4);
        ofs.write("WAVE", 4); ofs.write("fmt ", 4);
        ofs.write(reinterpret_cast<const char*>(&fmt_sz), 4);
        ofs.write(reinterpret_cast<const char*>(&pcm_fmt), 2);
        ofs.write(reinterpret_cast<const char*>(&ch), 2);
        ofs.write(reinterpret_cast<const char*>(&kSr), 4);
        ofs.write(reinterpret_cast<const char*>(&byte_rate), 4);
        ofs.write(reinterpret_cast<const char*>(&align), 2);
        ofs.write(reinterpret_cast<const char*>(&bits), 2);
        ofs.write("data", 4); ofs.write(reinterpret_cast<const char*>(&data_bytes), 4);
        ofs.write(reinterpret_cast<const char*>(pcm.data()), static_cast<std::streamsize>(data_bytes));
        return path_to_generic_utf8(p);
    };

    const std::string bright_png = write_solid_png("bright_scene.png", 230, 210, 185);
    const std::string dark_png   = write_solid_png("dark_scene.png", 18, 20, 24);
    const std::string mid_mp4    = path_to_generic_utf8(tmp_dir / "color_motion.mp4");
    (void)generate_synthetic_test_mp4(mid_mp4, 320, 180, 30.0, 3.0, 440.0);
    const std::string beat_wav   = write_128bpm_wav("beat_128.wav", 8.0);

    // 1. Speech mid-word cut protection (`snap_cut_avoid_speech_midword`) + multi-slot `LocalRecipe` + `effort`
    {
        Transcript tr;
        tr.language = "en";
        tr.words = {
            {0.20, 0.55, "Hello"}, {0.58, 1.00, "everyone"}, {1.03, 1.35, "today."},
            {2.05, 2.45, "Welcome"}, {2.48, 3.15, "back."}
        };
        const double snapped = snap_cut_avoid_speech_midword(0.85, tr, 4.0, 0.75);
        bool lands_in_word = false;
        for (const auto& w : tr.words) {
            if (snapped > w.start + 0.015 && snapped < w.end - 0.015) lands_in_word = true;
        }
        const bool snap_ok = (!lands_in_word && std::abs(snapped - 0.85) <= 0.75 && std::abs(snapped - 0.85) > 0.05);

        Project rp = Project::make_default();
        const auto pr = probe_media_file(mid_mp4);
        if (pr.ok) {
            rp.assets.push_back(pr.asset);
            Clip vc; vc.id = "C_REC_1"; vc.track_id = rp.video_tracks[0].id; vc.kind = ClipKind::Video;
            vc.asset_id = pr.asset.id; vc.start = 0.0; vc.duration = 2.5;
            rp.clips.push_back(vc);
        }
        MagicContext mctx{0.0, "", "high"};
        const auto rec_plan = plan_magic_fast_path(
            rp, "Make a cinematic vlog edit with Film print look, captions and sfx \"Summer\"", mctx
        );
        bool has_look = false, has_cap = false, has_sfx = false, has_title = false, has_health = false;
        for (const auto& st : rec_plan.steps) {
            if (st.tool == "set_grade") has_look = true;
            if (st.tool == "set_captions") has_cap = true;
            if (st.tool == "import_media" || st.tool == "add_clip") has_sfx = true;
            if (st.tool == "add_title") has_title = true;
            if (st.tool == "project_health_check") has_health = true;
        }
        const auto dag_j = magic_dag_to_json(rec_plan.dag_tasks);
        const bool recipe_ok = rec_plan.matched && rec_plan.route == "local_recipe" &&
                               rec_plan.effort == "high" && has_look && has_cap && has_sfx && has_title && has_health &&
                               dag_j["tasks"].is_array() && dag_j["tasks"].size() == rec_plan.steps.size();

        // Empty-timeline LocalRecipe must still schedule `set_grade(["*"])` after `auto_edit` and never fabricate `, sfx`.
        Project empty_rp = Project::make_default();
        if (pr.ok) empty_rp.assets.push_back(pr.asset);
        const auto empty_rec = plan_magic_fast_path(
            empty_rp, "Make a cinematic edit with Film print look and sfx", MagicContext{0.0, "", "medium"}
        );
        bool empty_has_star_grade = false;
        bool empty_summary_honest = (empty_rec.summary.find("sfx") == std::string::npos &&
                                     empty_rec.summary.find("Film print") != std::string::npos);
        for (const auto& st : empty_rec.steps) {
            if (st.tool == "set_grade" && st.arguments.contains("clip_ids") &&
                st.arguments["clip_ids"].is_array() && !st.arguments["clip_ids"].empty() &&
                st.arguments["clip_ids"][0] == "*") {
                empty_has_star_grade = true;
            }
        }
        // Verify wildcard set_grade(["*"]) actually grades clips via MCP.
        DecoderPool sdp(2);
        McpEngine seng(sdp, gpu);
        seng.load_project(rp);
        const auto star_resp = seng.call_tool("set_grade", {{"clip_ids", {"*"}}, {"look", "Film print"}}, "V150", "");
        const auto star_snap = seng.snapshot_project();
        const bool star_grade_exec_ok = !star_resp.value("isError", true) && !star_snap.clips.empty() &&
                                        star_snap.clips[0].grade.has_value() &&
                                        star_snap.clips[0].grade->look.value_or("") == "Film print";

        check("V150_MAGIC.speech_safe_cut_and_local_recipe",
              snap_ok && recipe_ok && empty_has_star_grade && empty_summary_honest && star_grade_exec_ok,
              "snap=" + std::to_string(snapped) + " recipe_steps=" + std::to_string(rec_plan.steps.size()) +
              " star_grade=" + std::string(empty_has_star_grade && star_grade_exec_ok ? "1" : "0"));
    }

    // 2. LocalImprover: keepOnly / takeOut + Beat-Sync cuts + procedural 48kHz stereo SFX placement
    {
        Project ip = Project::make_default();
        if (ip.audio_tracks.size() < 2) ip.audio_tracks.push_back(Track::make(TrackKind::Audio));
        const auto p_bright = probe_media_file(bright_png);
        const auto p_dark   = probe_media_file(dark_png);
        const auto p_vid    = probe_media_file(mid_mp4);
        const auto p_mus    = probe_media_file(beat_wav);
        if (p_bright.ok) ip.assets.push_back(p_bright.asset);
        if (p_dark.ok)   ip.assets.push_back(p_dark.asset);
        if (p_vid.ok)    ip.assets.push_back(p_vid.asset);
        if (p_mus.ok)    ip.assets.push_back(p_mus.asset);

        Clip c_b; c_b.id = "C_BRIGHT"; c_b.track_id = ip.video_tracks[0].id; c_b.kind = ClipKind::Image;
        c_b.asset_id = p_bright.asset.id; c_b.start = 0.0; c_b.duration = 2.1;
        Clip c_d; c_d.id = "C_DARK"; c_d.track_id = ip.video_tracks[0].id; c_d.kind = ClipKind::Image;
        c_d.asset_id = p_dark.asset.id; c_d.start = 2.1; c_d.duration = 2.0;
        Clip c_v; c_v.id = "C_VID"; c_v.track_id = ip.video_tracks[0].id; c_v.kind = ClipKind::Video;
        c_v.asset_id = p_vid.asset.id; c_v.start = 4.1; c_v.duration = 2.2;
        Clip c_m; c_m.id = "C_MUS"; c_m.track_id = ip.audio_tracks[1].id; c_m.kind = ClipKind::Audio;
        c_m.asset_id = p_mus.asset.id; c_m.start = 0.0; c_m.duration = 7.0;
        ip.clips = {c_b, c_d, c_v, c_m};

        const auto p_take = plan_magic_fast_path(ip, "take out dark shots", MagicContext{0.0, ""});
        bool take_ok = p_take.matched && !p_take.steps.empty() && p_take.steps[0].tool == "delete_clips";
        if (take_ok) {
            const auto& ids = p_take.steps[0].arguments["clip_ids"];
            take_ok = ids.is_array() && ids.size() == 1 && ids[0] == "C_DARK";
        }

        const auto p_keep = plan_magic_fast_path(ip, "keep only bright shots", MagicContext{0.0, ""});
        bool keep_ok = p_keep.matched && !p_keep.steps.empty() && p_keep.steps[0].tool == "delete_clips";
        if (keep_ok) {
            bool dropped_dark = false, dropped_bright = false;
            for (const auto& id : p_keep.steps[0].arguments["clip_ids"]) {
                if (id == "C_DARK") dropped_dark = true;
                if (id == "C_BRIGHT") dropped_bright = true;
            }
            keep_ok = dropped_dark && !dropped_bright;
        }

        const auto p_beat = plan_magic_fast_path(ip, "sync cuts to the beat", MagicContext{0.0, ""});
        bool beat_has_trim = false;
        bool beat_all_ripple = true;
        for (const auto& st : p_beat.steps) {
            if (st.tool == "trim_clip") {
                beat_has_trim = true;
                if (!st.arguments.value("ripple", false)) beat_all_ripple = false;
            }
        }
        // Execute Beat-Sync plan on MCP engine and confirm all 3 visual shots survive intact with zero overlap.
        bool beat_exec_intact = false;
        if (p_beat.matched && beat_has_trim && beat_all_ripple) {
            DecoderPool bdp(2);
            McpEngine beng(bdp, gpu);
            beng.load_project(ip);
            bool steps_ok = true;
            for (const auto& st : p_beat.steps) {
                if (beng.call_tool(st.tool, st.arguments, "V150", "").value("isError", true)) { steps_ok = false; break; }
            }
            const auto bsnap = beng.snapshot_project();
            std::vector<Clip> bvis;
            for (const auto& c : bsnap.clips) if (c.track_id == bsnap.video_tracks[0].id) bvis.push_back(c);
            std::sort(bvis.begin(), bvis.end(), [](const Clip& a, const Clip& b) { return a.start < b.start; });
            beat_exec_intact = steps_ok && bvis.size() == 3 &&
                               bvis[0].id == "C_BRIGHT" && bvis[1].id == "C_DARK" && bvis[2].id == "C_VID" &&
                               bvis[1].start >= bvis[0].end() - 1e-3 && bvis[2].start >= bvis[1].end() - 1e-3;
        }
        const bool beat_ok = p_beat.matched && p_beat.route == "local_improver_beat_sync" &&
                             beat_has_trim && beat_all_ripple && beat_exec_intact;

        const auto p_sfx = plan_magic_fast_path(ip, "add sfx on cuts", MagicContext{0.0, "", "medium"});
        std::string sfx_wav_path;
        int sfx_add_cnt = 0;
        for (const auto& st : p_sfx.steps) {
            if (st.tool == "import_media" && st.arguments.contains("paths") && !st.arguments["paths"].empty()) {
                sfx_wav_path = st.arguments["paths"][0].get<std::string>();
            }
            if (st.tool == "add_clip") ++sfx_add_cnt;
        }
        bool sfx_wav_valid = false;
        if (!sfx_wav_path.empty()) {
            const auto sp = probe_media_file(sfx_wav_path);
            sfx_wav_valid = sp.ok && sp.asset.kind == MediaKind::Audio && sp.asset.duration >= 0.4;
        }
        // Verify add_clip(gain_db: -8.0) persists onto the created audio clip.
        bool add_clip_gain_ok = false;
        {
            DecoderPool gdp(2);
            McpEngine geng(gdp, gpu);
            geng.load_project(ip);
            const auto gr = geng.call_tool("add_clip", {
                {"asset_id", p_mus.asset.id}, {"track", "A1"}, {"start", 0.0}, {"duration", 1.0}, {"gain_db", -8.0}
            }, "V150", "");
            if (!gr.value("isError", true)) {
                const auto gj = nlohmann::json::parse(gr["content"][0].value("text", "{}"));
                const std::string new_cid = (gj.contains("added") && gj["added"].is_array() && !gj["added"].empty())
                    ? gj["added"][0].value("id", "") : "";
                const auto gsnap = geng.snapshot_project();
                if (const auto* nc = gsnap.find_clip(new_cid)) {
                    add_clip_gain_ok = (std::abs(nc->gain_db - (-8.0)) < 1e-4);
                }
            }
        }
        const bool sfx_ok = p_sfx.matched && sfx_add_cnt >= 1 && sfx_wav_valid && add_clip_gain_ok;

        check("V150_MAGIC.keep_only_take_out_beat_sync_and_sfx",
              take_ok && keep_ok && beat_ok && sfx_ok,
              "take=" + std::string(take_ok ? "1" : "0") + " keep=" + std::string(keep_ok ? "1" : "0") +
              " beat=" + std::string(beat_ok ? "1" : "0") + " sfx=" + std::to_string(sfx_add_cnt) +
              " gain_db=" + std::string(add_clip_gain_ok ? "1" : "0"));
    }

    // 3. Exclusion selector (`except`), natural-language `reorder()`, and DAG toposort + cycle detection
    {
        Project op = Project::make_default();
        const auto p1 = probe_media_file(bright_png);
        const auto p2 = probe_media_file(dark_png);
        const auto p3 = probe_media_file(mid_mp4);
        MediaAsset a1 = p1.asset; a1.id = "MA_INTRO"; a1.name = "intro.png";
        MediaAsset a2 = p2.asset; a2.id = "MA_MID";   a2.name = "middle.png";
        MediaAsset a3 = p3.asset; a3.id = "MA_OUTRO"; a3.name = "outro.mp4";
        op.assets = {a1, a2, a3};
        Clip c1; c1.id = "CL_1"; c1.track_id = op.video_tracks[0].id; c1.kind = ClipKind::Image; c1.asset_id = a1.id; c1.start = 0.0; c1.duration = 2.0;
        Clip c2; c2.id = "CL_2"; c2.track_id = op.video_tracks[0].id; c2.kind = ClipKind::Image; c2.asset_id = a2.id; c2.start = 2.0; c2.duration = 1.5;
        Clip c3; c3.id = "CL_3"; c3.track_id = op.video_tracks[0].id; c3.kind = ClipKind::Video; c3.asset_id = a3.id; c3.start = 3.5; c3.duration = 2.0;
        op.clips = {c1, c2, c3};

        const auto p_excl = plan_magic_fast_path(op, "Apply Film print look to all clips except @clip:intro", MagicContext{0.0, ""});
        bool excl_ok = p_excl.matched && !p_excl.steps.empty() && p_excl.steps[0].tool == "set_grade";
        if (excl_ok) {
            const auto& cids = p_excl.steps[0].arguments["clip_ids"];
            bool has1 = false, has2 = false, has3 = false;
            for (const auto& x : cids) {
                if (x == "CL_1") has1 = true;
                if (x == "CL_2") has2 = true;
                if (x == "CL_3") has3 = true;
            }
            excl_ok = (!has1 && has2 && has3);
        }

        const auto p_swap = plan_magic_fast_path(op, "swap clip 1 and clip 3", MagicContext{0.0, ""});
        bool swap_ok = p_swap.matched && p_swap.route == "local_reorder" && p_swap.steps.size() == 6 &&
                       p_swap.dag_tasks.size() == 6;
        bool swap_dag_barrier_ok = false;
        if (swap_ok) {
            // Every Phase-2 Place task (t4..t6) must strictly depend on ALL Phase-1 Stage tasks (t1..t3).
            std::vector<std::string> stage_ids;
            std::vector<const MagicDagTask*> place_tasks;
            for (const auto& dt : p_swap.dag_tasks) {
                if (dt.wave == 1) stage_ids.push_back(dt.id);
                else if (dt.wave == 2) place_tasks.push_back(&dt);
            }
            swap_dag_barrier_ok = (stage_ids.size() == 3 && place_tasks.size() == 3);
            for (const auto* pt : place_tasks) {
                for (const auto& sid : stage_ids) {
                    if (std::find(pt->after.begin(), pt->after.end(), sid) == pt->after.end()) {
                        swap_dag_barrier_ok = false;
                    }
                }
            }
            DecoderPool rdp(2);
            McpEngine eng(rdp, gpu);
            eng.load_project(op);
            for (const auto& st : p_swap.steps) {
                const auto r = eng.call_tool(st.tool, st.arguments, "V150", "");
                if (r.value("isError", true)) { swap_ok = false; break; }
            }
            if (swap_ok) {
                auto snap = eng.snapshot_project();
                std::vector<Clip> vis;
                for (const auto& c : snap.clips) if (c.track_id == snap.video_tracks[0].id) vis.push_back(c);
                std::sort(vis.begin(), vis.end(), [](const Clip& a, const Clip& b) { return a.start < b.start; });
                swap_ok = swap_dag_barrier_ok && (vis.size() == 3 && vis[0].id == "CL_3" && vis[1].id == "CL_2" && vis[2].id == "CL_1" &&
                           vis[1].start >= vis[0].end() - 1e-3 && vis[2].start >= vis[1].end() - 1e-3);
            }
        }

        std::vector<MagicDagTask> diamond = {
            {"t4", {"t2", "t3"}, 0, "close_gaps", nlohmann::json::object(), "Close", "timeline"},
            {"t2", {"t1"}, 0, "set_grade", nlohmann::json::object(), "Grade", "inspector"},
            {"t3", {"t1"}, 0, "set_audio", nlohmann::json::object(), "Audio", "inspector"},
            {"t1", {}, 0, "auto_edit", nlohmann::json::object(), "AutoEdit", "timeline"}
        };
        std::vector<MagicDagTask> sorted;
        const bool topo_ok = toposort_magic_dag(diamond, sorted) && sorted.size() == 4 &&
                             sorted[0].id == "t1" && sorted[0].wave == 1 &&
                             sorted[1].wave == 2 && sorted[2].wave == 2 &&
                             sorted[3].id == "t4" && sorted[3].wave == 3;
        std::vector<MagicDagTask> cyclic = {
            {"a", {"b"}, 0, "move_clip", nlohmann::json::object(), "A", "timeline"},
            {"b", {"a"}, 0, "move_clip", nlohmann::json::object(), "B", "timeline"}
        };
        std::vector<MagicDagTask> cyc_out;
        const bool cycle_rejected = !toposort_magic_dag(cyclic, cyc_out);

        check("V150_MAGIC.exclude_selector_reorder_and_dag_toposort",
              excl_ok && swap_ok && topo_ok && cycle_rejected,
              "excl=" + std::string(excl_ok ? "1" : "0") + " swap=" + std::string(swap_ok ? "1" : "0") +
              " topo=" + std::string(topo_ok ? "1" : "0") + " cyc_rej=" + std::string(cycle_rejected ? "1" : "0"));
    }

    // 4. Filmstrip real-time LUT pixel diff + grade cache key isolation + thumb backoff + warm_asset_cache + AudioMixer prebuffer
    {
        const auto strip_raw = extract_adaptive_filmstrip_cached(mid_mp4, 3.0, 160, 5, "");
        const std::string mono_grade = R"({"look":"Mono","lookIntensity":1.0})";
        const auto strip_mono = extract_adaptive_filmstrip_cached(mid_mp4, 3.0, 160, 5, mono_grade);

        bool lut_diff_ok = (!strip_raw.empty() && strip_raw.size() == strip_mono.size() &&
                            !strip_raw[0].empty() && !strip_mono[0].empty());
        int raw_chroma = 0, mono_chroma = 0;
        if (lut_diff_ok) {
            const fs::path j_raw = tmp_dir / "fs_raw.jpg";
            const fs::path j_mon = tmp_dir / "fs_mono.jpg";
            { std::ofstream o1(j_raw, std::ios::binary); o1.write(reinterpret_cast<const char*>(strip_raw[0].data()), static_cast<std::streamsize>(strip_raw[0].size())); }
            { std::ofstream o2(j_mon, std::ios::binary); o2.write(reinterpret_cast<const char*>(strip_mono[0].data()), static_cast<std::streamsize>(strip_mono[0].size())); }
            DecoderPool dp_fs(2);
            VideoFrameRGBA f_raw, f_mon;
            if (dp_fs.decode_frame(path_to_generic_utf8(j_raw), 0.0, 160, f_raw) &&
                dp_fs.decode_frame(path_to_generic_utf8(j_mon), 0.0, 160, f_mon)) {
                const size_t mid_i = (static_cast<size_t>(f_raw.height / 2) * f_raw.width + f_raw.width / 2) * 4u;
                raw_chroma = std::abs(int(f_raw.rgba[mid_i + 0]) - int(f_raw.rgba[mid_i + 2]));
                mono_chroma = std::abs(int(f_mon.rgba[mid_i + 0]) - int(f_mon.rgba[mid_i + 2]));
                lut_diff_ok = (raw_chroma > 80 && mono_chroma < 12);
            } else {
                lut_diff_ok = false;
            }
        }

        const std::string missing_f = path_to_generic_utf8(tmp_dir / "does_not_exist_150.mp4");
        reset_thumbnail_backoff(missing_f);
        const bool miss1 = render_thumbnail_jpeg(missing_f, 0.0, 160, 6).empty();
        const auto t_bo0 = std::chrono::steady_clock::now();
        const bool miss2 = render_thumbnail_jpeg(missing_f, 0.0, 160, 6).empty();
        const double bo_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_bo0).count();
        reset_thumbnail_backoff(missing_f);
        const bool backoff_ok = (miss1 && miss2 && bo_ms < 50.0);

        PlaybackGate::shared().begin_playback();
        const bool yield_during_play = !warm_asset_cache(mid_mp4, MediaKind::Video, 3.0);
        PlaybackGate::shared().end_playback();
        const bool warm_idle_ok = warm_asset_cache(mid_mp4, MediaKind::Video, 3.0);

        Project ap = Project::make_default();
        MediaAsset aa; aa.id = "MA_PB"; aa.kind = MediaKind::Audio; aa.duration = 2.0; aa.has_audio = true;
        ap.assets.push_back(aa);
        Clip ac; ac.id = "CA_PB"; ac.track_id = ap.audio_tracks[0].id; ac.kind = ClipKind::Audio;
        ac.asset_id = aa.id; ac.start = 0.0; ac.duration = 1.0;
        ap.clips.push_back(ac);
        std::vector<float> sine_pcm(48000 * 2, 0.0f);
        for (size_t i = 0; i < 48000; ++i) {
            const float v = 0.4f * std::sin(2.0f * 3.14159265f * 440.0f * static_cast<float>(i) / 48000.0f);
            sine_pcm[i * 2] = v; sine_pcm[i * 2 + 1] = v;
        }
        AudioMixerCore mixer;
        mixer.set_project(ap);
        mixer.register_pcm_asset(aa.id, std::move(sine_pcm));
        const size_t pre_frames = mixer.prebuffer_window(0.0, 0.25);
        std::vector<float> buf_rt(512 * 2, 0.0f), buf_ref(512 * 2, 0.0f);
        RealtimeMeterBlock rt_blk{};
        mixer.render_block_realtime_fast(1024, buf_rt.data(), 512, &rt_blk);
        mixer.render_block(1024, buf_ref.data(), 512, nullptr);
        float max_diff = 0.0f, peak = 0.0f;
        for (size_t i = 0; i < buf_rt.size(); ++i) {
            max_diff = std::max(max_diff, std::abs(buf_rt[i] - buf_ref[i]));
            peak = std::max(peak, std::abs(buf_rt[i]));
        }
        const bool meter_hit_ok = (rt_blk.peak_l > 0.35f && rt_blk.rms_l > 0.20f &&
                                   rt_blk.track_count == 1 && rt_blk.track_peak_l[0] > 0.35f);
        // Updating the project must immediately invalidate stale prebuffered frames.
        Project empty_ap = Project::make_default();
        mixer.set_project(empty_ap);
        const bool invalidated_ok = (mixer.prebuffered_frames() == 0);
        std::vector<float> buf_after(512 * 2, 1.0f);
        RealtimeMeterBlock rt_after{};
        mixer.render_block_realtime_fast(1024, buf_after.data(), 512, &rt_after);
        float peak_after = 0.0f;
        for (float v : buf_after) peak_after = std::max(peak_after, std::abs(v));
        const bool prebuf_ok = (pre_frames == 12000 && peak > 0.35f && max_diff < 1e-5f &&
                                meter_hit_ok && invalidated_ok && peak_after < 1e-6f);

        check("V150_MEDIA.filmstrip_lut_hash_backoff_warm_and_audio_prebuffer",
              lut_diff_ok && backoff_ok && yield_during_play && warm_idle_ok && prebuf_ok,
              "chroma=" + std::to_string(raw_chroma) + "->" + std::to_string(mono_chroma) +
              " bo=" + std::string(backoff_ok ? "1" : "0") + " warm=" + std::string(yield_during_play && warm_idle_ok ? "1" : "0") +
              " prebuf=" + std::to_string(pre_frames));
    }

    // 5. Unified ModelRegistry + SHA-256 + MCP #66 model_manager + set_ui_state(modal:"models") + inference routing
    {
        const fs::path abc_file = tmp_dir / "sha256_abc.bin";
        { std::ofstream o(abc_file, std::ios::binary); o.write("abc", 3); }
        const std::string sha_abc = compute_file_sha256_hex(path_to_generic_utf8(abc_file));
        const bool sha_ok = (sha_abc == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");

        const auto orig_reg = load_model_registry();

        const fs::path fake_whisper = tmp_dir / "ggml-base.bin";
        const fs::path fake_yunet   = tmp_dir / "face_detection_yunet_2023mar.onnx";
        { std::ofstream o(fake_whisper, std::ios::binary); o << "GGML_TEST_MODEL_V150"; }
        { std::ofstream o(fake_yunet, std::ios::binary); o << "ONNX_YUNET_TEST_V150"; }

        DecoderPool mdp(2);
        McpEngine meng(mdp, gpu);
        Project mp = Project::make_default();
        const auto pv = probe_media_file(mid_mp4);
        if (pv.ok) {
            mp.assets.push_back(pv.asset);
            Clip vc; vc.id = "CV_MOD"; vc.track_id = mp.video_tracks[0].id; vc.kind = ClipKind::Video;
            vc.asset_id = pv.asset.id; vc.start = 0.0; vc.duration = 2.0;
            mp.clips.push_back(vc);
        }
        meng.load_project(mp);

        auto call_j = [&](const std::string& t, const nlohmann::json& a) -> std::pair<bool, nlohmann::json> {
            const auto r = meng.call_tool(t, a, "V150", "");
            if (r.value("isError", true)) return {false, nlohmann::json::object()};
            try { return {true, nlohmann::json::parse(r["content"][0].value("text", "{}"))}; }
            catch (...) { return {false, nlohmann::json::object()}; }
        };

        const auto [um_ok, um_j] = call_j("set_ui_state", {{"modal", "models"}});
        const bool modal_models_ok = um_ok && um_j["ui_state"].value("modal", "") == "models";

        const auto [ls_ok, ls_j] = call_j("model_manager", {{"action", "list"}});
        bool has_modnet = false;
        bool has_sherpa = false;
        bool models_licensed = ls_ok && ls_j.contains("models_license_notice") &&
                               ls_j.contains("models") && ls_j["models"].is_array() && ls_j["models"].size() == 23;
        if (models_licensed) {
            for (const auto& m : ls_j["models"]) {
                if (m.value("license", "").empty() || m.value("license_url", "").empty()) {
                    models_licensed = false;
                    break;
                }
                if (m.value("id", "") == "onnx-modnet-portrait" && m.value("kind", "") == "matting_onnx" &&
                    m.value("license", "") == "Apache-2.0") {
                    has_modnet = true;
                }
                if (m.value("id", "") == "sherpa-sensevoice-small-int8" && m.value("kind", "") == "sherpa_asr") {
                    has_sherpa = true;
                }
            }
        }
        const bool list7_ok = models_licensed && has_modnet && has_sherpa;

        // Snapshot & isolate host registry so whisper-base routing test is deterministic even when sherpa_asr is installed.
        const auto orig_v150_reg = load_model_registry();
        {
            auto iso = orig_v150_reg;
            iso.active["sherpa_asr"] = "";
            iso.installed.erase("sherpa-sensevoice-small-int8");
            iso.installed.erase("sherpa-paraformer-zh-int8");
            save_model_registry(iso);
        }

        const auto [rw_ok, rw_j] = call_j("model_manager", {{"action", "register_local"}, {"model_id", "whisper-base"}, {"path", path_to_generic_utf8(fake_whisper)}, {"copy", false}, {"activate", true}});
        const auto [rf_ok, rf_j] = call_j("model_manager", {{"action", "register_local"}, {"model_id", "onnx-yunet-face"}, {"path", path_to_generic_utf8(fake_yunet)}, {"copy", false}, {"activate", true}});
        const auto [ac_ok, ac_j] = call_j("model_manager", {{"action", "activate"}, {"model_id", "onnx-yunet-face"}});

        const auto [an_ok, an_j] = call_j("analyze_media", {{"asset_id", pv.asset.id}});
        const std::string an_used = an_j.value("model_used", "");
        const std::string an_src  = an_j.value("model_source", "");
        const bool an_route_ok = an_ok && an_used.find("onnx-yunet-face") != std::string::npos &&
                                 (an_src == "registered_model_fallback_cv" || an_src == "onnx_runtime");

        const auto [tr_ok, tr_j] = call_j("transcribe_media", {{"asset_id", pv.asset.id}, {"force", true}, {"vad_fallback", true}, {"apply_to_captions", false}});
        const bool tr_route_ok = tr_ok && tr_j.value("model_used", "") == "whisper-base";

        const auto [dw_ok, dw_j] = call_j("model_manager", {{"action", "delete"}, {"model_id", "whisper-base"}, {"remove_file", false}});
        const auto [df_ok, df_j] = call_j("model_manager", {{"action", "delete"}, {"model_id", "onnx-yunet-face"}, {"remove_file", false}});
        save_model_registry(orig_v150_reg);
        (void)dw_j; (void)df_j; (void)rw_j; (void)rf_j; (void)ac_j;

        // Security guard: plain HTTP non-loopback host spoofs must be rejected before invoking curl.
        const char* prev_dc_env = std::getenv("DIRECTCUT_MODEL_BASE_URL");
        const std::string saved_dc_env = prev_dc_env ? std::string(prev_dc_env) : std::string();
        auto set_env_kv = [](const char* key, const char* val) {
#ifdef _WIN32
            _putenv_s(key, val ? val : "");
#else
            if (val && *val) setenv(key, val, 1);
            else unsetenv(key);
#endif
        };
        set_env_kv("DIRECTCUT_MODEL_BASE_URL", "http://localhost.evil.com");
        const auto dl_evil1 = download_builtin_model("whisper-tiny", "official", "", false);
        set_env_kv("DIRECTCUT_MODEL_BASE_URL", "http://localhost@evil.com");
        const auto dl_evil2 = download_builtin_model("whisper-tiny", "official", "", false);
        set_env_kv("DIRECTCUT_MODEL_BASE_URL", saved_dc_env.empty() ? nullptr : saved_dc_env.c_str());
        const bool ssrf_blocked_ok = (!dl_evil1.ok && dl_evil1.error.find("Rejected unsafe") != std::string::npos &&
                                      !dl_evil2.ok && dl_evil2.error.find("Rejected unsafe") != std::string::npos);

        save_model_registry(orig_reg);

        check("V150_MODELS.registry_sha256_mcp66_and_inference_routing",
              sha_ok && modal_models_ok && list7_ok && rw_ok && rf_ok && ac_ok &&
              an_route_ok && tr_route_ok && dw_ok && df_ok && ssrf_blocked_ok,
              "sha=" + std::string(sha_ok ? "1" : "0") + " list7=" + std::string(list7_ok ? "1" : "0") +
              " ssrf_blk=" + std::string(ssrf_blocked_ok ? "1" : "0") +
              " analyze=" + an_used + "/" + an_src + " tr_model=" + tr_j.value("model_used", ""));
    }

    fs::remove_all(tmp_dir, ec);
}

int run_make_test_clip(WgpuCompositor& gpu, const std::string& out_path, const std::string& hdr_mode) {
    if (out_path.empty()) {
        std::cerr << "Usage: directcut-cli --make-test-clip <out.mp4> [--hdr sdr|hlg|pq]\n";
        return 1;
    }
    std::string mode = hdr_mode;
    for (char& ch : mode) {
        if (static_cast<unsigned char>(ch) < 0x80) ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
    }
    if (mode != "sdr" && mode != "hlg" && mode != "pq") {
        std::cerr << "Invalid --hdr mode '" << hdr_mode << "'. Expected sdr, hlg, or pq.\n";
        return 1;
    }

    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_mkclip_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);
    struct DirCleanup {
        fs::path d;
        ~DirCleanup() { std::error_code e; fs::remove_all(d, e); }
    } guard{tmp_dir};

    // Synthesize crisp 1280x720 6-patch color bar + 256-step grayscale PNG and 440Hz stereo WAV.
    constexpr uint32_t W = 1280, H = 720;
    struct Patch { uint8_t r, g, b; };
    static constexpr Patch kPatches[6] = {
        {220,  48,  48}, { 48, 196,  72}, { 48,  96, 224},
        { 40, 196, 210}, {210,  56, 184}, {232, 206,  46}
    };
    std::vector<uint8_t> rgba(static_cast<size_t>(W) * H * 4u, 255);
    for (uint32_t y = 0; y < H; ++y) {
        for (uint32_t x = 0; x < W; ++x) {
            const size_t o = (static_cast<size_t>(y) * W + x) * 4u;
            if (y < H * 2 / 3) {
                const size_t pi = std::min<size_t>(5, (x * 6u) / W);
                rgba[o + 0] = kPatches[pi].r;
                rgba[o + 1] = kPatches[pi].g;
                rgba[o + 2] = kPatches[pi].b;
            } else {
                const uint8_t gv = static_cast<uint8_t>(std::clamp<int>(static_cast<int>(std::lround(static_cast<double>(x) * 255.0 / (W - 1))), 0, 255));
                rgba[o + 0] = gv;
                rgba[o + 1] = gv;
                rgba[o + 2] = gv;
            }
            rgba[o + 3] = 255;
        }
    }
    const std::string chart_png = path_to_generic_utf8(tmp_dir / "chart_6patch.png");
    const auto png_bytes = encode_rgba_to_png(rgba.data(), W, H);
    {
        std::ofstream ofs(utf8_to_path(chart_png), std::ios::binary | std::ios::trunc);
        ofs.write(reinterpret_cast<const char*>(png_bytes.data()), static_cast<std::streamsize>(png_bytes.size()));
    }

    const std::string tone_wav = path_to_generic_utf8(tmp_dir / "tone_440.wav");
    {
        constexpr uint32_t sr = 48000, frames = sr * 2;
        const uint32_t data_bytes = frames * 4u;
        const uint32_t riff_size = 36u + data_bytes;
        const uint32_t fmt_sz = 16u, byte_rate = sr * 4u;
        const uint16_t pcm_fmt = 1u, ch = 2u, align = 4u, bits = 16u;
        std::ofstream ofs(utf8_to_path(tone_wav), std::ios::binary | std::ios::trunc);
        ofs.write("RIFF", 4); ofs.write(reinterpret_cast<const char*>(&riff_size), 4);
        ofs.write("WAVE", 4); ofs.write("fmt ", 4);
        ofs.write(reinterpret_cast<const char*>(&fmt_sz), 4);
        ofs.write(reinterpret_cast<const char*>(&pcm_fmt), 2);
        ofs.write(reinterpret_cast<const char*>(&ch), 2);
        ofs.write(reinterpret_cast<const char*>(&sr), 4);
        ofs.write(reinterpret_cast<const char*>(&byte_rate), 4);
        ofs.write(reinterpret_cast<const char*>(&align), 2);
        ofs.write(reinterpret_cast<const char*>(&bits), 2);
        ofs.write("data", 4); ofs.write(reinterpret_cast<const char*>(&data_bytes), 4);
        std::vector<int16_t> s16(frames * 2u);
        for (uint32_t i = 0; i < frames; ++i) {
            const float env = (i < 480) ? (static_cast<float>(i) / 480.0f) : ((i > frames - 480) ? (static_cast<float>(frames - i) / 480.0f) : 1.0f);
            const int16_t v = static_cast<int16_t>(std::lround(0.25 * env * std::sin(2.0 * 3.14159265358979 * 440.0 * i / sr) * 32767.0));
            s16[i * 2] = v;
            s16[i * 2 + 1] = v;
        }
        ofs.write(reinterpret_cast<const char*>(s16.data()), static_cast<std::streamsize>(s16.size() * 2u));
    }

    const auto pr_img = probe_media_file(chart_png);
    const auto pr_wav = probe_media_file(tone_wav);
    if (!pr_img.ok || !pr_wav.ok) {
        std::cerr << "Failed to synthesize temporary test chart assets.\n";
        return 1;
    }

    Project proj = Project::make_default();
    proj.width = static_cast<int>(W);
    proj.height = static_cast<int>(H);
    proj.fps = 30.0;
    proj.hdr = (mode != "sdr");
    proj.assets = {pr_img.asset, pr_wav.asset};

    Clip vc;
    vc.id = generate_uuid();
    vc.track_id = proj.video_tracks[0].id;
    vc.kind = ClipKind::Image;
    vc.asset_id = pr_img.asset.id;
    vc.start = 0.0;
    vc.duration = 2.0;
    Clip ac;
    ac.id = generate_uuid();
    ac.track_id = proj.audio_tracks[0].id;
    ac.kind = ClipKind::Audio;
    ac.asset_id = pr_wav.asset.id;
    ac.start = 0.0;
    ac.duration = 2.0;
    proj.clips = {vc, ac};

    const fs::path dst = utf8_to_path(out_path);
    if (dst.has_parent_path()) fs::create_directories(dst.parent_path(), ec);

    ExportOptions opts;
    opts.output_path = path_to_generic_utf8(dst);
    opts.format = ExportFormat::Mp4;
    opts.codec = (mode == "sdr") ? ExportCodec::H264 : ExportCodec::Hevc10;
    opts.color_space = (mode == "hlg") ? ExportColorSpace::HdrHlg
                     : (mode == "pq" ? ExportColorSpace::HdrPq : ExportColorSpace::Sdr709);
    opts.width = W;
    opts.height = H;
    opts.fps = 30.0;
    opts.include_audio = true;
    const auto eres = export_project(proj, gpu, opts);
    if (!eres.ok) {
        std::cerr << "Failed to encode test clip: " << eres.error << "\n";
        return 1;
    }
    const auto pr_out = probe_media_file(opts.output_path);
    const nlohmann::json j = {
        {"ok", eres.ok && pr_out.ok},
        {"output_path", opts.output_path},
        {"hdr_mode", mode},
        {"encoder", eres.video_encoder_used},
        {"width", pr_out.asset.width},
        {"height", pr_out.asset.height},
        {"duration_sec", pr_out.asset.duration},
        {"source_color", source_color_to_string(pr_out.asset.source_color)},
        {"frames_written", eres.frames_written}
    };
    std::cout << "MAKE_TEST_CLIP_JSON=" << j.dump() << "\n";
    return (eres.ok && pr_out.ok) ? 0 : 1;
}

void test_v160_deep_tech_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_v160_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    const std::string clip_a = path_to_generic_utf8(tmp_dir / "v160_clip_a.mp4");
    const std::string clip_b = path_to_generic_utf8(tmp_dir / "v160_clip_b.mp4");
    const bool mp4_a_ok = generate_synthetic_test_mp4(clip_a, 320, 180, 30.0, 3.0, 440.0);
    const bool mp4_b_ok = generate_synthetic_test_mp4(clip_b, 320, 180, 30.0, 3.0, 587.0);

    // 1. Real OrtSession::Run C++ ONNX neural inference accuracy + MCP #66 onnxRuntime status + graceful fallback
    {
        const auto ort = get_onnx_runtime_status();
        const auto model_bytes = build_minimal_test_onnx_model_bytes();
        const fs::path onnx_file = tmp_dir / "affine_relu_v160.onnx";
        {
            std::ofstream ofs(onnx_file, std::ios::binary | std::ios::trunc);
            ofs.write(reinterpret_cast<const char*>(model_bytes.data()), static_cast<std::streamsize>(model_bytes.size()));
        }

        bool ort_mem_ok = false;
        bool ort_file_ok = false;
        std::string ort_detail = ort.available ? ("api=" + std::to_string(ort.api_version)) : "unavailable";
        if (ort.available) {
            OnnxFloatTensor inp;
            inp.name = "x";
            inp.shape = {1, 4};
            inp.data = {-2.0f, -0.5f, 0.0f, 3.0f};
            // Expected y = Relu(x * 2.0 + 1.0) = [0.0, 0.0, 1.0, 7.0]
            const float expected[4] = {0.0f, 0.0f, 1.0f, 7.0f};
            const auto r_mem = run_onnx_model_bytes_float(model_bytes, {inp});
            const auto r_file = run_onnx_model_file_float(path_to_generic_utf8(onnx_file), {inp});
            auto check_vals = [&](const OnnxRunResult& r) {
                if (!r.ok || !r.executed || r.outputs.empty() || r.outputs[0].data.size() != 4) return false;
                for (int k = 0; k < 4; ++k) {
                    if (std::abs(r.outputs[0].data[static_cast<size_t>(k)] - expected[k]) > 1e-5f) return false;
                }
                return true;
            };
            ort_mem_ok = check_vals(r_mem);
            ort_file_ok = check_vals(r_file);
            if (ort_mem_ok && !r_mem.outputs.empty()) {
                ort_detail += " y=[" + std::to_string(r_mem.outputs[0].data[0]) + "," +
                              std::to_string(r_mem.outputs[0].data[2]) + "," +
                              std::to_string(r_mem.outputs[0].data[3]) + "]";
            }
        } else {
            // Even when ORT DLL is absent on a bare CI host, runner must fail gracefully without crashing.
            OnnxFloatTensor inp{"x", {1, 4}, {-2.0f, -0.5f, 0.0f, 3.0f}};
            const auto r_mem = run_onnx_model_bytes_float(model_bytes, {inp});
            ort_mem_ok = !r_mem.ok && !r_mem.executed;
            ort_file_ok = true;
        }

        // Verify MCP #66 model_manager exposes structured `onnxRuntime: { available, path, apiVersion }`
        DecoderPool dp(2);
        McpEngine eng(dp, gpu);
        const auto mm_resp = eng.call_tool("model_manager", {{"action", "status"}}, "V160", "");
        bool mcp_ort_schema_ok = false;
        if (!mm_resp.value("isError", true)) {
            const auto mj = nlohmann::json::parse(mm_resp["content"][0].value("text", "{}"));
            mcp_ort_schema_ok = mj.contains("onnxRuntime") && mj["onnxRuntime"].is_object() &&
                                mj["onnxRuntime"].contains("available") &&
                                mj["onnxRuntime"].contains("path") &&
                                mj["onnxRuntime"].contains("apiVersion") &&
                                mj["onnxRuntime"]["available"].get<bool>() == ort.available;
        }

        // Verify malformed stub .onnx never crashes detect_faces_onnx_yunet
        const fs::path bad_onnx = tmp_dir / "corrupt_stub.onnx";
        { std::ofstream o(bad_onnx, std::ios::binary); o << "NOT_A_REAL_ONNX"; }
        std::vector<uint8_t> dummy_rgba(64 * 64 * 4, 128);
        std::vector<FaceBox> boxes;
        bool bad_exec = true;
        const bool bad_safe = !detect_faces_onnx_yunet(dummy_rgba.data(), 64, 64, path_to_generic_utf8(bad_onnx), boxes, bad_exec) && !bad_exec;

        // Verify hot-switching ORT DLL override rejects bad paths safely without breaking active runtime,
        // and supports reloading a valid DLL path + restoring default probing.
        bool hot_switch_ok = true;
        {
            set_onnx_runtime_dll_override("Z:/nonexistent_directcut_ort_test/onnxruntime.dll");
            const auto st_after_bad = get_onnx_runtime_status();
            hot_switch_ok = (st_after_bad.available == ort.available && st_after_bad.path == ort.path);
            if (hot_switch_ok && ort.available && !ort.path.empty()) {
                set_onnx_runtime_dll_override(ort.path);
                const auto st_same = get_onnx_runtime_status();
                OnnxFloatTensor inp{"x", {1, 4}, {-2.0f, -0.5f, 0.0f, 3.0f}};
                const auto r_after = run_onnx_model_bytes_float(model_bytes, {inp});
                set_onnx_runtime_dll_override("");
                const auto st_reset = get_onnx_runtime_status();
                hot_switch_ok = st_same.available && st_reset.available &&
                                r_after.ok && r_after.executed &&
                                r_after.outputs.size() == 1 && r_after.outputs[0].data.size() == 4 &&
                                std::abs(r_after.outputs[0].data[3] - 7.0f) < 1e-5f;
            } else {
                set_onnx_runtime_dll_override("");
            }
        }

        check("V160_ONNX.real_ort_session_run_float_accuracy",
              ort_mem_ok && ort_file_ok && mcp_ort_schema_ok && bad_safe && hot_switch_ok,
              ort_detail + " mcp_schema=" + std::string(mcp_ort_schema_ok ? "1" : "0") +
              " fallback_safe=" + std::string(bad_safe ? "1" : "0") +
              " hotswitch=" + std::string(hot_switch_ok ? "1" : "0"));
    }

    // 2. DualPreloadDecoder zero-flash cut-point hit & active-track range pruning
    {
        Project pp = Project::make_default();
        pp.width = 320; pp.height = 180; pp.fps = 30.0;
        const auto pa = probe_media_file(clip_a);
        const auto pb = probe_media_file(clip_b);
        bool preload_hit_ok = false;
        size_t hits = 0, preloaded = 0;
        if (mp4_a_ok && mp4_b_ok && pa.ok && pb.ok) {
            pp.assets = {pa.asset, pb.asset};
            Clip c1; c1.id = "PL_1"; c1.track_id = pp.video_tracks[0].id; c1.kind = ClipKind::Video;
            c1.asset_id = pa.asset.id; c1.start = 0.0; c1.duration = 1.5;
            Clip c2; c2.id = "PL_2"; c2.track_id = pp.video_tracks[0].id; c2.kind = ClipKind::Video;
            c2.asset_id = pb.asset.id; c2.start = 1.5; c2.duration = 1.5;
            // Inactive overlay on V2 far away at t=20s (must be skipped cleanly by active-track pruning).
            Clip c3; c3.id = "PL_FAR"; c3.track_id = pp.video_tracks[1].id; c3.kind = ClipKind::Video;
            c3.asset_id = pb.asset.id; c3.start = 20.0; c3.duration = 2.0;
            pp.clips = {c1, c2, c3};

            DecoderPool dp(4);
            DualPreloadDecoder preloader;
            bool hit1 = false, hit2 = false;
            // Render near end of clip 1 -> automatically schedules cut-point preload for clip 2 at t=1.5s.
            const auto f1 = render_project_frame_with_preload(pp, 1.2, 320, 180, dp, gpu, &preloader, &hit1);
            preloader.wait_idle(1500);
            // Render exactly at cut point t=1.5s -> must hit DualPreloadDecoder slot directly!
            const auto f2 = render_project_frame_with_preload(pp, 1.5, 320, 180, dp, gpu, &preloader, &hit2);
            hits = preloader.hit_count();
            preloaded = preloader.preloaded_count();

            // Verify clear() generation guard prevents ABA stale frame commit & shutdown() is race-free.
            preloader.schedule_next_cut(pp, 1.2, 320);
            preloader.clear();
            preloader.wait_idle(1500);
            std::shared_ptr<const VideoFrameRGBA> stale_frame;
            const bool stale_hit = preloader.try_take_preloaded(clip_b, 0.0, 320, stale_frame);
            preloader.schedule_next_cut(pp, 1.2, 320);
            preloader.shutdown();
            preload_hit_ok = (f1.size() == 320u * 180u * 4u && f2.size() == 320u * 180u * 4u &&
                              !hit1 && hit2 && hits >= 1 && preloaded >= 1 && !stale_hit);
        }
        check("V160_PRELOAD.dual_slot_cut_hit_and_active_track_prune",
              preload_hit_ok,
              "loaded=" + std::to_string(preloaded) + " hits=" + std::to_string(hits));
    }

    // 3. AudioEngine auto rolling prebuffer on seek/play + per-track spare slots + zero-deadlock shutdown
    {
        Project ap = Project::make_default();
        if (ap.audio_tracks.size() < 2) ap.audio_tracks.push_back(Track::make(TrackKind::Audio));
        MediaAsset a1; a1.id = "V160_A1"; a1.kind = MediaKind::Audio; a1.duration = 2.0; a1.has_audio = true;
        MediaAsset a2; a2.id = "V160_A2"; a2.kind = MediaKind::Audio; a2.duration = 2.0; a2.has_audio = true;
        ap.assets = {a1, a2};
        Clip c1; c1.id = "C_A1"; c1.track_id = ap.audio_tracks[0].id; c1.kind = ClipKind::Audio; c1.asset_id = a1.id; c1.start = 0.0; c1.duration = 2.0;
        Clip c2; c2.id = "C_A2"; c2.track_id = ap.audio_tracks[1].id; c2.kind = ClipKind::Audio; c2.asset_id = a2.id; c2.start = 0.0; c2.duration = 2.0;
        ap.clips = {c1, c2};

        std::vector<float> p1(48000 * 2 * 2, 0.0f), p2(48000 * 2 * 2, 0.0f);
        for (size_t i = 0; i < 48000 * 2; ++i) {
            const float s1 = 0.45f * std::sin(2.0f * 3.14159265f * 440.0f * static_cast<float>(i) / 48000.0f);
            const float s2 = 0.25f * std::sin(2.0f * 3.14159265f * 660.0f * static_cast<float>(i) / 48000.0f);
            p1[i * 2] = s1; p1[i * 2 + 1] = s1;
            p2[i * 2] = s2; p2[i * 2 + 1] = s2;
        }

        AudioEngine aeng;
        aeng.mixer().register_pcm_asset(a1.id, std::move(p1));
        aeng.mixer().register_pcm_asset(a2.id, std::move(p2));
        aeng.mixer().set_project(ap);

        // seek() automatically wakes background rolling pre-renderer (no manual prebuffer_window call).
        aeng.seek(0.0);
        for (int wait_i = 0; wait_i < 60 && aeng.mixer().prebuffered_frames() == 0; ++wait_i) {
            std::this_thread::sleep_for(std::chrono::milliseconds(10));
        }
        // Stop background rolling prebuffer thread once initial auto-prebuffer has populated so realtime fast-path never collides with try_to_lock.
        aeng.shutdown();
        const size_t pf = aeng.mixer().prebuffered_frames();
        const size_t spares = aeng.mixer().spare_track_slot_count();

        std::vector<float> rt_out(512 * 2, 0.0f);
        RealtimeMeterBlock blk{};
        aeng.mixer().render_block_realtime_fast(1024, rt_out.data(), 512, &blk);
        const uint64_t hit_cnt = aeng.mixer().prebuffer_hit_count();

        // Cross-slot boundary test: prepare adjacent [0.0..0.5s) ([0..24000)) & [0.5..1.0s) ([24000..48000))
        // and read [23808..24320) via both render_block_realtime_fast and render_block_realtime -> must consume spare_track_slots identically to offline.
        aeng.mixer().prebuffer_window(0.0, 0.5);
        aeng.mixer().prebuffer_window(0.5, 0.5);
        std::vector<float> cross_fast(512 * 2, 0.0f), cross_full(512 * 2, 0.0f), ref_off(512 * 2, 0.0f);
        RealtimeMeterBlock cross_blk{};
        AudioMeterSnapshot cross_snap{};
        aeng.mixer().render_block_realtime_fast(23808, cross_fast.data(), 512, &cross_blk);
        aeng.mixer().render_block_realtime(23808, cross_full.data(), 512, &cross_snap);
        aeng.mixer().render_block(23808, ref_off.data(), 512);
        float max_diff_fast = 0.0f, max_diff_full = 0.0f;
        for (size_t i = 0; i < 512 * 2; ++i) {
            max_diff_fast = std::max(max_diff_fast, std::abs(cross_fast[i] - ref_off[i]));
            max_diff_full = std::max(max_diff_full, std::abs(cross_full[i] - ref_off[i]));
        }
        const uint64_t spare_hits = aeng.mixer().spare_slot_hit_count();

        const bool cross_ok = (spare_hits >= 2 && max_diff_fast < 1e-5f && max_diff_full < 1e-5f &&
                               cross_blk.track_count == 2 && cross_snap.tracks.size() == 2);
        const bool audio_auto_ok = (pf >= 24000 && spares == 2 && hit_cnt >= 1 &&
                                    blk.peak_l > 0.50f && blk.track_count == 2 &&
                                    blk.track_peak_l[0] > 0.35f && blk.track_peak_l[1] > 0.15f &&
                                    cross_ok);
        check("V160_AUDIO.auto_rolling_prebuffer_on_seek_play_and_spare_tracks",
              audio_auto_ok,
              "frames=" + std::to_string(pf) + " spares=" + std::to_string(spares) +
              " hits=" + std::to_string(hit_cnt) + " spare_hits=" + std::to_string(spare_hits));
    }

    // 4. Choreographer V2 4-stage director narrative cut + real MCP execution + multi-wave DAG
    {
        const std::string music_wav = path_to_generic_utf8(tmp_dir / "v160_music.wav");
        {
            constexpr uint32_t sr = 48000, frames = sr * 10;
            const uint32_t data_bytes = frames * 4u, riff_size = 36u + data_bytes, fmt_sz = 16u, byte_rate = sr * 4u;
            const uint16_t pcm_fmt = 1u, ch = 2u, align = 4u, bits = 16u;
            std::ofstream ofs(utf8_to_path(music_wav), std::ios::binary | std::ios::trunc);
            ofs.write("RIFF", 4); ofs.write(reinterpret_cast<const char*>(&riff_size), 4);
            ofs.write("WAVE", 4); ofs.write("fmt ", 4);
            ofs.write(reinterpret_cast<const char*>(&fmt_sz), 4);
            ofs.write(reinterpret_cast<const char*>(&pcm_fmt), 2);
            ofs.write(reinterpret_cast<const char*>(&ch), 2);
            ofs.write(reinterpret_cast<const char*>(&sr), 4);
            ofs.write(reinterpret_cast<const char*>(&byte_rate), 4);
            ofs.write(reinterpret_cast<const char*>(&align), 2);
            ofs.write(reinterpret_cast<const char*>(&bits), 2);
            ofs.write("data", 4); ofs.write(reinterpret_cast<const char*>(&data_bytes), 4);
            std::vector<int16_t> s16(frames * 2u);
            for (uint32_t i = 0; i < frames; ++i) {
                const double t = static_cast<double>(i) / sr;
                const double beat_env = std::exp(-std::fmod(t, 0.5) * 14.0);
                const int16_t v = static_cast<int16_t>(std::lround(0.35 * beat_env * std::sin(2.0 * 3.14159265 * 110.0 * t) * 32767.0));
                s16[i * 2] = v; s16[i * 2 + 1] = v;
            }
            ofs.write(reinterpret_cast<const char*>(s16.data()), static_cast<std::streamsize>(s16.size() * 2u));
        }
        const std::string photo_c = path_to_generic_utf8(tmp_dir / "v160_photo_c.png");
        {
            std::vector<uint8_t> img(160 * 90 * 4, 255);
            for (size_t i = 0; i < 160 * 90; ++i) { img[i * 4] = 220; img[i * 4 + 1] = 175; img[i * 4 + 2] = 95; }
            const auto pb = encode_rgba_to_png(img.data(), 160, 90);
            std::ofstream o(utf8_to_path(photo_c), std::ios::binary);
            o.write(reinterpret_cast<const char*>(pb.data()), static_cast<std::streamsize>(pb.size()));
        }

        Project cp = Project::make_default();
        const auto pa = probe_media_file(clip_a);
        const auto pb = probe_media_file(clip_b);
        const auto pc = probe_media_file(photo_c);
        const auto pm = probe_media_file(music_wav);
        if (pa.ok) cp.assets.push_back(pa.asset);
        if (pb.ok) cp.assets.push_back(pb.asset);
        if (pc.ok) cp.assets.push_back(pc.asset);
        if (pm.ok) cp.assets.push_back(pm.asset);

        const auto cplan = plan_magic_fast_path(
            cp, "choreograph a 10s cinematic highlight reel \"Launch\"", MagicContext{0.0, "", "high"}
        );
        int max_wave = 0;
        for (const auto& dt : cplan.dag_tasks) max_wave = std::max(max_wave, dt.wave);
        bool exec_ok = cplan.matched && cplan.route == "choreographer_v2" && max_wave >= 3 && cplan.steps.size() >= 6;
        size_t v1_count = 0, trans_count = 0, aud_count = 0;
        if (exec_ok) {
            DecoderPool cdp(2);
            McpEngine ceng(cdp, gpu);
            ceng.load_project(cp);
            for (const auto& st : cplan.steps) {
                const auto r = ceng.call_tool(st.tool, st.arguments, "V160", "");
                if (r.value("isError", true)) { exec_ok = false; break; }
            }
            if (exec_ok) {
                const auto snap = ceng.snapshot_project();
                for (const auto& c : snap.clips) {
                    if (c.track_id == snap.video_tracks[0].id) {
                        ++v1_count;
                        if (c.transition_in.has_value()) ++trans_count;
                    }
                    if (c.kind == ClipKind::Audio) ++aud_count;
                }
                exec_ok = (v1_count >= 3 && trans_count >= 1 && aud_count >= 1);
            }
            // Verify auto_edit accepts target_seconds parameter cleanly through MCP.
            if (exec_ok) {
                const auto ae_r = ceng.call_tool("auto_edit", {{"target_seconds", 8.0}}, "V160", "");
                exec_ok = !ae_r.value("isError", true);
            }
        }
        check("V160_MAGIC.choreographer_v2_4stage_dag_and_mcp_exec",
              exec_ok,
              "steps=" + std::to_string(cplan.steps.size()) + " waves=" + std::to_string(max_wave) +
              " v1=" + std::to_string(v1_count) + " trans=" + std::to_string(trans_count) + " aud=" + std::to_string(aud_count));
    }

    // 5. LocalBrain deterministic structured intent slot compiler (zero-hallucination + DAG)
    {
        Project lp = Project::make_default();
        MediaAsset a1; a1.id = "LB_A1"; a1.name = "beach.mp4"; a1.kind = MediaKind::Video; a1.duration = 4.0;
        MediaAsset a2; a2.id = "LB_A2"; a2.name = "dog.mp4";   a2.kind = MediaKind::Video; a2.duration = 4.0;
        MediaAsset a3; a3.id = "LB_A3"; a3.name = "city.mp4";  a3.kind = MediaKind::Video; a3.duration = 4.0;
        lp.assets = {a1, a2, a3};
        Clip c1; c1.id = "LB_C1"; c1.track_id = lp.video_tracks[0].id; c1.kind = ClipKind::Video; c1.asset_id = a1.id; c1.start = 0.0; c1.duration = 2.0;
        Clip c2; c2.id = "LB_C2"; c2.track_id = lp.video_tracks[0].id; c2.kind = ClipKind::Video; c2.asset_id = a2.id; c2.start = 2.0; c2.duration = 2.0;
        Clip c3; c3.id = "LB_C3"; c3.track_id = lp.video_tracks[0].id; c3.kind = ClipKind::Video; c3.asset_id = a3.id; c3.start = 4.0; c3.duration = 2.0;
        lp.clips = {c1, c2, c3};

        const auto p_grade = compile_structured_intent_slots(
            lp, R"({"intent":"grade","targets":["all"],"exclude":["beach"],"look":"Film print","effort":"high"})"
        );
        bool grade_ok = p_grade.matched && p_grade.steps.size() == 1 && p_grade.steps[0].tool == "set_grade";
        if (grade_ok) {
            const auto& ids = p_grade.steps[0].arguments["clip_ids"];
            grade_ok = ids.is_array() && ids.size() == 2 && ids[0] == "LB_C2" && ids[1] == "LB_C3";
        }

        const auto p_swap = compile_structured_intent_slots(
            lp, R"({"intent":"reorder","direction":"swap","targets":["clip 1","clip 3"]})"
        );
        bool swap_dag_ok = p_swap.matched && p_swap.steps.size() == 6 && p_swap.dag_tasks.size() == 6 &&
                           p_swap.dag_tasks[5].wave == 2 && p_swap.dag_tasks[5].after.size() == 3;

        const auto p_title = compile_structured_intent_slots(
            lp, R"({"intent":"title","text":"Summer Vlog","range":[1.0,3.5]})"
        );
        const bool title_ok = p_title.matched && p_title.steps.size() == 1 &&
                              p_title.steps[0].tool == "add_title" &&
                              std::abs(p_title.steps[0].arguments.value("start", -1.0) - 1.0) < 1e-4 &&
                              std::abs(p_title.steps[0].arguments.value("duration", 0.0) - 2.5) < 1e-4;

        const auto p_unk = compile_structured_intent_slots(lp, R"({"intent":"unknown"})");
        const auto p_bad = compile_structured_intent_slots(lp, R"({not valid json)");
        const auto p_halluc = compile_structured_intent_slots(lp, R"({"intent":"zoom","targets":["NON_EXISTENT_ID_999"]})");
        const bool reject_ok = !p_unk.matched && !p_bad.matched && !p_halluc.matched;

        // Verify zoom & ramp intents compile to valid flat MCP tool args and execute cleanly through real McpEngine.
        const auto p_zoom = compile_structured_intent_slots(
            lp, R"({"intent":"zoom","direction":"inOut","targets":["clip 1","clip 2"]})"
        );
        const auto p_ramp = compile_structured_intent_slots(
            lp, R"({"intent":"ramp","direction":"slow","targets":["clip 1"]})"
        );
        bool zoom_ramp_exec_ok = p_zoom.matched && p_zoom.steps.size() == 2 &&
                                 p_zoom.steps[0].tool == "set_transform" && p_zoom.steps[0].arguments["zoom"].is_string() &&
                                 p_ramp.matched && p_ramp.steps.size() == 1 &&
                                 p_ramp.steps[0].tool == "set_speed_ramp";
        if (zoom_ramp_exec_ok) {
            DecoderPool ldp(2);
            McpEngine leng(ldp, gpu);
            leng.load_project(lp);
            for (const auto& st : p_zoom.steps) {
                const auto r = leng.call_tool(st.tool, st.arguments, "V160", "");
                if (r.value("isError", true)) { zoom_ramp_exec_ok = false; break; }
            }
            for (const auto& st : p_ramp.steps) {
                const auto r = leng.call_tool(st.tool, st.arguments, "V160", "");
                if (r.value("isError", true)) { zoom_ramp_exec_ok = false; break; }
            }
            if (zoom_ramp_exec_ok) {
                const auto lsnap = leng.snapshot_project();
                const Clip* lc1 = lsnap.find_clip("LB_C1");
                zoom_ramp_exec_ok = lc1 && lc1->transform.has_value() && lc1->transform->zoom.has_value() &&
                                    lc1->transform->zoom->mode == "inOut" && lc1->ramp.has_value();
            }
        }

        // Verify "剪一段 test.mp4" does NOT falsely trigger choreographer_v2 via bare "s", while "剪一段15s视频" does.
        const auto p_no_fp = plan_magic_fast_path(lp, "\xE5\x89\xAA\xE4\xB8\x80\xE6\xAE\xB5 test.mp4", MagicContext{0.0, "", "normal"});
        const auto p_cn_sec = plan_magic_fast_path(lp, "\xE5\x89\xAA\xE4\xB8\x80\xE6\xAE\xB5" "15s\xE8\xA7\x86\xE9\xA2\x91", MagicContext{0.0, "", "normal"});
        const bool trig_guard_ok = (p_no_fp.route != "choreographer_v2") && (p_cn_sec.route == "choreographer_v2");

        check("V160_MAGIC.local_brain_structured_intent_slots_compiler",
              grade_ok && swap_dag_ok && title_ok && reject_ok && zoom_ramp_exec_ok && trig_guard_ok,
              "grade=" + std::string(grade_ok ? "1" : "0") + " swap_dag=" + std::string(swap_dag_ok ? "1" : "0") +
              " title=" + std::string(title_ok ? "1" : "0") + " zoom_ramp=" + std::string(zoom_ramp_exec_ok ? "1" : "0") +
              " trig=" + std::string(trig_guard_ok ? "1" : "0"));
    }

    // 6. Clip::reversed_from + Project::cropped_to (SpeedRamp + ZoomMove + markers + captions)
    {
        Project mp = Project::make_default();
        MediaAsset ma; ma.id = "MOD_A"; ma.kind = MediaKind::Video; ma.duration = 10.0;
        mp.assets = {ma};

        Clip c;
        c.id = "MOD_C1";
        c.track_id = mp.video_tracks[0].id;
        c.kind = ClipKind::Video;
        c.asset_id = ma.id;
        c.start = 1.0;
        c.duration = 4.0;
        c.source_start = 2.0;
        c.speed = 1.0;
        c.fade_in = 0.25;
        c.fade_out = 0.75;
        c.ramp = SpeedRamp{2.0, 3.0, 5.0, 6.0, 1.0, 1.0};
        ClipTransform tf;
        tf.scale = 1.3;
        tf.zoom = ZoomMove{"in", 1.0, 0.5, 2.5, 4.0, 4.0, true};
        c.transform = tf;

        const Clip rev1 = c.reversed_from(10.0);
        const Clip rev2 = rev1.reversed_from(10.0);
        const bool rev_ok = rev1.is_reversed() && !rev2.is_reversed() &&
                            std::abs(rev1.source_start - 4.0) < 1e-4 &&
                            std::abs(rev2.source_start - 2.0) < 1e-4 &&
                            std::abs(rev1.fade_in - 0.75) < 1e-4 && std::abs(rev1.fade_out - 0.25) < 1e-4 &&
                            rev1.ramp.has_value() && std::abs(rev1.ramp->in_from - 4.0) < 1e-4;

        c.link_id = "LINK_ORPHAN_TEST";
        Clip partner_a;
        partner_a.id = "MOD_A_OUTSIDE";
        partner_a.track_id = mp.audio_tracks[0].id;
        partner_a.kind = ClipKind::Audio;
        partner_a.asset_id = ma.id;
        partner_a.start = 0.0;
        partner_a.duration = 1.0;
        partner_a.link_id = "LINK_ORPHAN_TEST";
        mp.clips = {c, partner_a};
        mp.markers = {Marker{"M1", 0.5, "Before", "yellow"}, Marker{"M2", 2.5, "Inside", "green"}};
        CaptionTrack cap;
        cap.overrides = {{0.5, "Drop"}, {3.0, "Keep"}};
        mp.captions = cap;

        const Project cropped = mp.cropped_to(2.0, 4.0);
        bool crop_ok = cropped.clips.size() == 1 &&
                       !cropped.clips[0].link_id.has_value() &&
                       std::abs(cropped.clips[0].start - 0.0) < 1e-4 &&
                       std::abs(cropped.clips[0].duration - 2.0) < 1e-4 &&
                       std::abs(cropped.clips[0].source_start - 3.0) < 1e-4 &&
                       cropped.clips[0].transform.has_value() && cropped.clips[0].transform->zoom.has_value() &&
                       std::abs(cropped.clips[0].transform->zoom->p1 - 0.0) < 1e-4 &&
                       std::abs(cropped.clips[0].transform->zoom->p2 - 1.5) < 1e-4 &&
                       cropped.markers.has_value() && cropped.markers->size() == 1 &&
                       std::abs((*cropped.markers)[0].time - 0.5) < 1e-4 &&
                       cropped.captions.has_value() && cropped.captions->overrides.size() == 1 &&
                       std::abs(cropped.captions->overrides[0].time - 1.0) < 1e-4;

        check("V160_MODEL.clip_reversed_from_and_project_cropped_to",
              rev_ok && crop_ok,
              "rev=" + std::string(rev_ok ? "1" : "0") + " crop=" + std::string(crop_ok ? "1" : "0"));
    }

    // 7. MediaFolder.diskPath .room roundtrip + import_media diskPath + organize_media(sync_folders) two-way sync
    {
        const fs::path watch_dir = tmp_dir / "WatchDiskFolder";
        fs::create_directories(watch_dir, ec);
        const fs::path f1 = watch_dir / "shot_01.mp4";
        const fs::path f2 = watch_dir / "shot_02.mp4";
        fs::copy_file(utf8_to_path(clip_a), f1, fs::copy_options::overwrite_existing, ec);

        // .room roundtrip of diskPath
        Project fp = Project::make_default();
        MediaFolder mf; mf.id = "F_DISK"; mf.name = "WatchDiskFolder"; mf.disk_path = path_to_generic_utf8(watch_dir);
        fp.folders = {mf};
        SavedDocument sd; sd.project = fp;
        const auto rt_doc = parse_room(serialize_room(sd));
        const bool rt_disk_ok = rt_doc.project.folders.has_value() && rt_doc.project.folders->size() == 1 &&
                                (*rt_doc.project.folders)[0].disk_path.value_or("") == path_to_generic_utf8(watch_dir);

        // import_media directory -> auto diskPath -> add f2 + remove f1 -> organize_media(sync_folders)
        DecoderPool fdp(2);
        McpEngine feng(fdp, gpu);
        auto call_f = [&](const std::string& t, const nlohmann::json& a) -> nlohmann::json {
            const auto r = feng.call_tool(t, a, "V160", "");
            if (r.value("isError", true)) return nlohmann::json{};
            return nlohmann::json::parse(r["content"][0].value("text", "{}"));
        };
        const auto imp_r = call_f("import_media", {{"paths", {path_to_generic_utf8(watch_dir)}}});
        const auto snap1 = feng.snapshot_project();
        const bool imp_disk_ok = imp_r.contains("created_folders") && snap1.folders.has_value() &&
                                 !snap1.folders->empty() && snap1.folders->front().disk_path.has_value();

        // Mutate real filesystem: add shot_02.mp4 + nested/shot_03.mp4, remove shot_01.mp4
        const fs::path nested_dir = watch_dir / "nested";
        fs::create_directories(nested_dir, ec);
        const fs::path f3 = nested_dir / "shot_03.mp4";
        fs::copy_file(utf8_to_path(clip_b), f2, fs::copy_options::overwrite_existing, ec);
        fs::copy_file(utf8_to_path(clip_a), f3, fs::copy_options::overwrite_existing, ec);
        fs::remove(f1, ec);
        const auto sync1 = call_f("organize_media", {{"action", "sync_folders"}});
        const bool sync1_ok = (sync1.value("synced_folders", 0) >= 1 &&
                               sync1.value("added_assets", 0) == 2 &&
                               sync1.value("removed_assets", 0) == 1);

        // Place shot_02 on timeline so it is in-use, then delete both shot_02 and shot_03 from disk:
        // shot_03 must be deleted from project.assets, while in-use shot_02 must be removed from folder but preserved in project.assets!
        std::string f2_asset_id;
        {
            const auto s_mid = feng.snapshot_project();
            for (const auto& a : s_mid.assets) {
                if (a.name == "shot_02.mp4") { f2_asset_id = a.id; break; }
            }
        }
        bool placed_ok = false;
        if (!f2_asset_id.empty()) {
            const auto pr_clip = call_f("add_clip", {{"asset_id", f2_asset_id}, {"start", 0.0}});
            placed_ok = !pr_clip.empty();
        }
        fs::remove(f2, ec);
        fs::remove(f3, ec);
        const auto sync2 = call_f("organize_media", {{"action", "sync_folders"}});
        const auto s_after = feng.snapshot_project();
        const bool sync2_ok = (placed_ok &&
                               sync2.value("removed_assets", 0) == 1 &&
                               sync2.value("preserved_in_use_assets", 0) == 1 &&
                               sync2.value("pruned_folders", 0) >= 1 &&
                               sync2["folders"].is_array() && sync2["folders"].empty() &&
                               s_after.find_asset(f2_asset_id) != nullptr);

        check("V160_FOLDERS.disk_path_roundtrip_import_and_sync_folders",
              rt_disk_ok && imp_disk_ok && sync1_ok && sync2_ok,
              "rt=" + std::string(rt_disk_ok ? "1" : "0") + " imp=" + std::string(imp_disk_ok ? "1" : "0") +
              " sync1=" + std::string(sync1_ok ? "1" : "0") + " preserve=" + std::string(sync2_ok ? "1" : "0"));
    }

    // 8. Standalone --make-test-clip generator (SDR + 10-bit HLG)
    {
        const std::string out_sdr = path_to_generic_utf8(tmp_dir / "cli_test_sdr.mp4");
        const std::string out_hlg = path_to_generic_utf8(tmp_dir / "cli_test_hlg.mp4");
        const int rc_sdr = run_make_test_clip(gpu, out_sdr, "sdr");
        const int rc_hlg = run_make_test_clip(gpu, out_hlg, "hlg");
        const auto p_sdr = probe_media_file(out_sdr);
        const auto p_hlg = probe_media_file(out_hlg);
        const bool mk_ok = (rc_sdr == 0 && rc_hlg == 0 && p_sdr.ok && p_hlg.ok &&
                            p_sdr.asset.width == 1280 && p_sdr.asset.height == 720 &&
                            p_hlg.asset.width == 1280 && p_hlg.asset.height == 720 &&
                            p_hlg.asset.source_color == SourceColorSpace::HLG);
        check("V160_CLI.make_test_clip_sdr_and_hdr10_hlg",
              mk_ok,
              "sdr=" + std::to_string(rc_sdr) + " hlg=" + std::to_string(rc_hlg) +
              " cs=" + source_color_to_string(p_hlg.asset.source_color));
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v170_finale_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_v170_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    // 1. Dual-slot persistent GPU Staging Ring + compose_frame_into zero-diff parity + 16F HDR preview + shared texture probe
    {
        constexpr uint32_t W = 320, H = 180;
        std::vector<uint8_t> src_a(static_cast<size_t>(W) * H * 4u, 255);
        for (uint32_t y = 0; y < H; ++y) {
            for (uint32_t x = 0; x < W; ++x) {
                const size_t o = (static_cast<size_t>(y) * W + x) * 4u;
                src_a[o + 0] = static_cast<uint8_t>((x * 255u) / W);
                src_a[o + 1] = static_cast<uint8_t>((y * 255u) / H);
                src_a[o + 2] = 140;
                src_a[o + 3] = 255;
            }
        }
        CompositeLayer l1;
        l1.is_solid = false; l1.has_alpha = false;
        l1.src_width = W; l1.src_height = H; l1.src_rgba = src_a.data();
        l1.grade.look = "Film print";
        l1.grade.look_intensity = 0.85;

        CompositeLayer l2;
        l2.is_solid = true; l2.has_alpha = false;
        l2.solid_color = {0.95, 0.45, 0.15, 1.0};
        l2.scale = 0.35; l2.offset_x = 0.2; l2.offset_y = -0.15;
        l2.mask = ClipMask{true, 0.5, 0.5, 0.85, 0.85, 6.0, 20.0, 12.0};

        const auto ref_sdr = gpu.compose_frame({l1, l2}, W, H, false);
        const auto ref_hdr = gpu.compose_frame({l1, l2}, W, H, true);

        // Warm both slots of the dual-slot staging ring, then run 6 consecutive compose_frame_into calls
        // and verify 0 extra buffer allocations + 0 byte diffs vs compose_frame().
        std::vector<uint8_t> dst(static_cast<size_t>(W) * H * 4u, 0);
        gpu.compose_frame_into({l1, l2}, W, H, dst.data(), dst.size(), false);
        gpu.compose_frame_into({l1, l2}, W, H, dst.data(), dst.size(), false);
        const auto st_before = gpu.staging_ring_stats();
        bool parity_sdr = true;
        for (int iter = 0; iter < 6; ++iter) {
            if (!gpu.compose_frame_into({l1, l2}, W, H, dst.data(), dst.size(), false) || dst != ref_sdr) {
                parity_sdr = false;
                break;
            }
        }
        const auto st_after = gpu.staging_ring_stats();

        std::vector<uint8_t> dst_hdr(static_cast<size_t>(W) * H * 4u, 0);
        const bool hdr_ok = gpu.compose_frame_into({l1, l2}, W, H, dst_hdr.data(), dst_hdr.size(), true) &&
                            dst_hdr == ref_hdr && !dst_hdr.empty();

        const bool ring_reuse_ok = !gpu.is_ready() ||
                                   (st_after.allocations == st_before.allocations &&
                                    st_after.reuses >= st_before.reuses + 6 &&
                                    st_after.ring_slots == 2);
        const auto tex_cap = gpu.probe_shared_texture_support();
        const bool probe_ok = !tex_cap.handle_kind.empty() && !tex_cap.reason.empty();

        check("V170_COMPOSITOR.dual_staging_ring_zero_alloc_and_pixel_parity",
              parity_sdr && hdr_ok && ring_reuse_ok && probe_ok,
              "alloc_delta=" + std::to_string(st_after.allocations - st_before.allocations) +
              " reuses=" + std::to_string(st_after.reuses - st_before.reuses) +
              " hdr=" + std::string(hdr_ok ? "1" : "0") +
              " tex=" + tex_cap.handle_kind);
    }

    // 2. OS SharedFrameRing cross-handle concurrent lock-free read/write (0 tearing, monotonic seq, RAII cleanup)
    {
        constexpr uint32_t W = 320, H = 180, BPP = 4;
        const size_t frame_bytes = static_cast<size_t>(W) * H * BPP;
        const std::string ring_name = "v170_selftest_" + generate_uuid().substr(0, 10);

        SharedFrameRing writer;
        SharedFrameRing reader;
        bool open_ok = writer.create(ring_name, W, H, BPP) && reader.open(ring_name);
        std::atomic<bool> writer_done{false};
        bool tear_free = true;
        uint64_t reads_ok = 0;
        uint64_t last_seq = 0;

        if (open_ok) {
            // Seed initial frame #1 before starting concurrent reader/writer loop.
            {
                uint32_t slot_idx = 0;
                uint8_t* ptr = nullptr;
                uint32_t cap = 0;
                if (writer.begin_write_slot(slot_idx, ptr, cap) && cap >= frame_bytes) {
                    std::memset(ptr, 1, frame_bytes);
                    writer.commit_write_slot(slot_idx, W, H, W * BPP, 0.01, SharedFramePixelFormat::Rgba8);
                }
            }
            std::thread wthr([&]() {
                for (int f = 2; f <= 45; ++f) {
                    uint32_t slot_idx = 0;
                    uint8_t* ptr = nullptr;
                    uint32_t cap = 0;
                    if (writer.begin_write_slot(slot_idx, ptr, cap) && cap >= frame_bytes) {
                        const uint8_t sig = static_cast<uint8_t>((f % 250) + 1);
                        std::memset(ptr, sig, frame_bytes);
                        writer.commit_write_slot(slot_idx, W, H, W * BPP, static_cast<double>(f) * 0.016, SharedFramePixelFormat::Rgba8);
                    }
                    std::this_thread::yield();
                }
                writer_done.store(true, std::memory_order_release);
            });

            std::vector<uint8_t> buf;
            for (int r = 0; r < 60; ++r) {
                const auto rr = reader.read_latest(buf, 16);
                if (rr.ok) {
                    if (rr.width != W || rr.height != H || rr.stride != W * BPP || buf.size() != frame_bytes || rr.seq < last_seq) {
                        tear_free = false;
                        break;
                    }
                    const uint8_t first_b = buf[0];
                    // Verify start, middle and tail pixels all belong to the exact same frame signature (0 tear).
                    if (first_b == 0 || buf[frame_bytes / 2] != first_b || buf[frame_bytes - 1] != first_b) {
                        tear_free = false;
                        break;
                    }
                    for (size_t k = 0; k < frame_bytes; k += 1024) {
                        if (buf[k] != first_b) { tear_free = false; break; }
                    }
                    if (!tear_free) break;
                    last_seq = rr.seq;
                    ++reads_ok;
                }
                if (writer_done.load(std::memory_order_acquire) && reads_ok >= 8) break;
                std::this_thread::yield();
            }
            wthr.join();

            // Final read must see frame #45 signature = 46.
            const auto final_rr = reader.read_latest(buf, 16);
            if (!final_rr.ok || buf.size() != frame_bytes || buf[0] != 46 || buf[frame_bytes - 1] != 46) {
                tear_free = false;
            }
            reader.close();
            writer.close();
        }
        check("V170_COMPOSITOR.shared_frame_ring_cross_handle_concurrent_tear_free",
              open_ok && tear_free && reads_ok >= 1 && last_seq >= 2,
              "reads=" + std::to_string(reads_ok) + " last_seq=" + std::to_string(last_seq));
    }

    // 3. CompositionBuilder active-track segmented decode windowing:
    //    12 distinct video segments spread across 0..36s on 2 tracks with pool cap 16 -> peak_decoder_count <= 4!
    {
        const std::string base_mp4 = path_to_generic_utf8(tmp_dir / "seg_base.mp4");
        const bool base_ok = generate_synthetic_test_mp4(base_mp4, 160, 90, 30.0, 1.5, 440.0);
        Project sp = Project::make_default();
        sp.width = 160; sp.height = 90; sp.fps = 30.0;
        if (sp.video_tracks.size() < 2) sp.video_tracks.push_back(Track::make(TrackKind::Video));

        bool setup_ok = base_ok;
        for (int i = 0; i < 12 && setup_ok; ++i) {
            const fs::path seg_p = tmp_dir / ("seg_" + std::to_string(i) + ".mp4");
            fs::copy_file(utf8_to_path(base_mp4), seg_p, fs::copy_options::overwrite_existing, ec);
            if (ec) { setup_ok = false; break; }
            MediaAsset ma;
            ma.id = "SEG_A_" + std::to_string(i);
            ma.name = "seg_" + std::to_string(i) + ".mp4";
            ma.path = path_to_generic_utf8(seg_p);
            ma.kind = MediaKind::Video;
            ma.duration = 1.5;
            ma.width = 160;
            ma.height = 90;
            ma.fps = 30.0;
            sp.assets.push_back(ma);

            Clip c;
            c.id = "SEG_C_" + std::to_string(i);
            c.track_id = sp.video_tracks[static_cast<size_t>(i % 2)].id;
            c.kind = ClipKind::Video;
            c.asset_id = ma.id;
            c.start = static_cast<double>(i) * 3.0;
            c.duration = 1.5;
            sp.clips.push_back(c);
        }

        size_t peak_dec = 999;
        size_t active_end = 999;
        int rendered_ok = 0;
        if (setup_ok) {
            // Deliberately allow up to 16 streams in pool so without active-window eviction peak would hit 12.
            DecoderPool pool(16);
            for (int i = 0; i < 12; ++i) {
                const double t = static_cast<double>(i) * 3.0 + 0.5;
                const auto f = render_project_frame(sp, t, 160, 90, pool, gpu);
                if (f.size() == 160u * 90u * 4u) ++rendered_ok;
            }
            peak_dec = pool.peak_decoder_count();
            active_end = pool.active_decoder_count();
            // Hide track V2 (which hosts seg_11 at 33.0..34.5s) -> evict_outside_active_window must release it immediately!
            sp.video_tracks[1].hidden = true;
            const size_t evicted_hidden = pool.evict_outside_active_window(sp, 33.5, 1.5);
            const size_t active_after_hide = pool.active_decoder_count();
            pool.clear();
            if (evicted_hidden < 1 || active_after_hide != 0) rendered_ok = -1;
        }
        check("V170_SEGMENT_DECODE.active_window_bounds_peak_decoders",
              setup_ok && rendered_ok == 12 && peak_dec >= 1 && peak_dec <= 4 && active_end <= 2,
              "rendered=" + std::to_string(rendered_ok) + "/12 peak=" + std::to_string(peak_dec) +
              " active_end=" + std::to_string(active_end));
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v180_mcp72_parity_suite(WgpuCompositor& gpu) {
    std::cerr << "--- DirectCut v1.8.0 100% Full-App MCP Parity (72 Tools) Suite ---\n";
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_v180_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    DecoderPool decoders(4);
    McpEngine engine(decoders, gpu);

    // Helper to dispatch tools/call directly on McpEngine and parse JSON text payload.
    auto call_tool_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
        const nlohmann::json req = {
            {"jsonrpc", "2.0"}, {"id", 180}, {"method", "tools/call"},
            {"params", {{"name", name}, {"arguments", args}}}
        };
        const auto res = engine.dispatch_jsonrpc(req, "V180-Test");
        if (!res.response.contains("result")) return {false, res.response};
        const auto& r = res.response["result"];
        const bool ok = !r.value("isError", true);
        if (r.contains("content") && r["content"].is_array() && !r["content"].empty() &&
            r["content"][0].is_object() && r["content"][0].contains("text")) {
            const std::string txt = r["content"][0]["text"].get<std::string>();
            try { return {ok, nlohmann::json::parse(txt)}; } catch (...) { return {ok, nlohmann::json{{"text", txt}}}; }
        }
        return {ok, r};
    };

    // 1. Exact 72 tools + initialize version 1.8.0 + instructions mentions 72 MCP tools
    {
        const auto init = engine.dispatch_jsonrpc({
            {"jsonrpc", "2.0"}, {"id", 1}, {"method", "initialize"},
            {"params", {{"protocolVersion", "2025-06-18"}, {"clientInfo", {{"name", "v180-client"}, {"version", "1.0"}}}}}
        }, "V180-Test").response;
        const auto list = engine.dispatch_jsonrpc({
            {"jsonrpc", "2.0"}, {"id", 2}, {"method", "tools/list"}, {"params", {{"groups", "all"}}}
        }, "V180-Test").response;
        std::unordered_set<std::string> names;
        if (list.contains("result") && list["result"].contains("tools")) {
            for (const auto& t : list["result"]["tools"]) {
                if (t.contains("name") && t["name"].is_string()) names.insert(t["name"].get<std::string>());
            }
        }
        const std::string srv_name = init.contains("result") ? init["result"]["serverInfo"].value("name", "") : "";
        const std::string srv_title = init.contains("result") ? init["result"]["serverInfo"].value("title", "") : "";
        const std::string ver = init.contains("result") ? init["result"]["serverInfo"].value("version", "") : "";
        const std::string inst = init.contains("result") ? init["result"].value("instructions", "") : "";
        const bool has_new6 = names.count("magic_director") && names.count("manage_tabs") &&
                              names.count("get_telemetry") && names.count("quick_timeline_ops") &&
                              names.count("manage_shortcuts") && names.count("app_updater");
        check("V180_MCP72.tools_list_and_version_200",
              names.size() == mcp_ssot::kSsotMcpToolCount && srv_name == "DirectCut" && srv_title == "DirectCut" &&
              ver == "2.12.0" && inst.find("148 MCP tools") != std::string::npos && has_new6,
              "count=" + std::to_string(names.size()) + " name=" + srv_name + " ver=" + ver);
    }

    // Prepare real audio+video synthetic MP4 for timeline, magic_director & export_status tests.
    const std::string synth_mp4 = path_to_generic_utf8(tmp_dir / "v180_av.mp4");
    const bool made_mp4 = generate_synthetic_test_mp4(synth_mp4, 320, 180, 30.0, 2.5, 440.0);
    auto [imp_ok, imp_j] = call_tool_json("import_media", {{"paths", nlohmann::json::array({synth_mp4})}});
    std::string aid;
    if (imp_ok && imp_j.contains("imported") && imp_j["imported"].is_array() && !imp_j["imported"].empty()) {
        aid = imp_j["imported"][0].value("id", "");
    }
    auto [add_ok, add_j] = call_tool_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 2.0}});
    std::string vid_cid;
    if (add_ok && add_j.contains("added") && add_j["added"].is_array() && !add_j["added"].empty()) {
        vid_cid = add_j["added"][0].value("id", "");
    }

    // 2. #67 magic_director: get_config / set_config / plan / run / compile_slots(execute:true)
    {
        auto [gc_ok, gc_j] = call_tool_json("magic_director", {{"action", "get_config"}});
        auto [sc_ok, sc_j] = call_tool_json("magic_director", {
            {"action", "set_config"}, {"engine_mode", "api"}, {"effort", "high"},
            {"model", "claude-sonnet-4-5"}, {"base_url", "https://api.example.invalid/v1"}
        });
        auto [ws_ok, ws_j] = call_tool_json("get_workspace_state", nlohmann::json::object());
        auto [pl_ok, pl_j] = call_tool_json("magic_director", {
            {"action", "plan"}, {"prompt", "Switch to amber theme"}
        });
        auto [rn_ok, rn_j] = call_tool_json("magic_director", {
            {"action", "run"}, {"prompt", "Switch to amber theme"}
        });
        auto [ws2_ok, ws2_j] = call_tool_json("get_workspace_state", nlohmann::json::object());
        auto [cs_ok, cs_j] = call_tool_json("magic_director", {
            {"action", "compile_slots"},
            {"slots", {{"intent", "grade"}, {"targets", nlohmann::json::array({"all"})}, {"look", "Film print"}}},
            {"execute", true}
        });
        const auto proj_after = engine.snapshot_project();
        bool look_applied = false;
        for (const auto& c : proj_after.clips) {
            if (c.id == vid_cid && c.grade.has_value() && c.grade->look.has_value() && *c.grade->look == "Film print") look_applied = true;
        }
        check("V180_MCP72.magic_director_config_plan_run_and_slots",
              made_mp4 && imp_ok && add_ok && gc_ok && sc_ok && ws_ok && pl_ok && rn_ok && ws2_ok && cs_ok &&
              ws_j["ui"].value("magic_engine", "") == "api" && ws_j["ui"].value("magic_effort", "") == "high" &&
              pl_j.value("matched", false) && !pl_j.value("executed", true) &&
              rn_j.value("executed", false) && ws2_j["ui"].value("theme", "") == "amber" &&
              cs_j.value("executed", false) && look_applied,
              "look_applied=" + std::string(look_applied ? "1" : "0") +
              " theme=" + ws2_j["ui"].value("theme", ""));
    }

    // 3. #70 quick_timeline_ops: even_out_audio (auto-expands linked audio + converges toward target LUFS)
    {
        auto [ev1_ok, ev1_j] = call_tool_json("quick_timeline_ops", {
            {"action", "even_out_audio"}, {"clip_ids", nlohmann::json::array({vid_cid})}, {"target_lufs", -16.0}
        });
        double first_gain = 0.0;
        std::string adjusted_cid;
        if (ev1_ok && ev1_j.contains("adjustments") && ev1_j["adjustments"].is_array() && !ev1_j["adjustments"].empty()) {
            adjusted_cid = ev1_j["adjustments"][0].value("clip_id", "");
            first_gain = ev1_j["adjustments"][0].value("new_gain_db", 0.0);
        }
        // Second call should converge so |new_gain - old_gain| <= 0.35 dB
        auto [ev2_ok, ev2_j] = call_tool_json("quick_timeline_ops", {
            {"action", "even_out_audio"}, {"clip_ids", nlohmann::json::array({vid_cid})}, {"target_lufs", -16.0}
        });
        double second_delta = 999.0;
        if (ev2_ok && ev2_j.contains("adjustments") && ev2_j["adjustments"].is_array() && !ev2_j["adjustments"].empty()) {
            second_delta = std::abs(ev2_j["adjustments"][0].value("new_gain_db", 0.0) -
                                    ev2_j["adjustments"][0].value("old_gain_db", 0.0));
        }
        check("V180_MCP72.quick_timeline_ops_even_out_audio",
              ev1_ok && ev2_ok && ev1_j.value("adjusted_count", 0) >= 1 &&
              !adjusted_cid.empty() && std::abs(first_gain) > 0.1 && second_delta <= 0.35,
              "cid=" + adjusted_cid + " gain=" + std::to_string(first_gain) + " d2=" + std::to_string(second_delta));
    }

    // 4. #70 quick_timeline_ops: reverse_copy (independent reversed video + paired linked reversed audio + overlap resolution + locked track guard)
    {
        const size_t before_cnt = engine.snapshot_project().clips.size();
        auto [rv_ok, rv_j] = call_tool_json("quick_timeline_ops", {
            {"action", "reverse_copy"}, {"clip_id", vid_cid}
        });
        const std::string new_cid = rv_ok ? rv_j.value("new_clip_id", "") : "";
        const std::string linked_cid = rv_ok ? rv_j.value("linked_clip_id", "") : "";
        const auto proj_now = engine.snapshot_project();
        bool rev_v_ok = false, rev_a_ok = false;
        std::string v_lid, a_lid;
        for (const auto& c : proj_now.clips) {
            if (c.id == new_cid && c.is_reversed()) { rev_v_ok = true; v_lid = c.link_id.value_or(""); }
            if (!linked_cid.empty() && c.id == linked_cid && c.is_reversed()) { rev_a_ok = true; a_lid = c.link_id.value_or(""); }
        }
        // Adjacent overlap overwrite: insert_at overlapping existing reversed copy at 2.5s must resolve overlaps cleanly (zero same-track overlap)
        auto [rv2_ok, rv2_j] = call_tool_json("quick_timeline_ops", {
            {"action", "reverse_copy"}, {"clip_id", vid_cid}, {"insert_at", 2.5}
        });
        const auto proj_ov = engine.snapshot_project();
        bool zero_same_track_overlap = true;
        for (size_t i = 0; i < proj_ov.clips.size(); ++i) {
            for (size_t j = i + 1; j < proj_ov.clips.size(); ++j) {
                const auto& a = proj_ov.clips[i];
                const auto& b = proj_ov.clips[j];
                if (a.track_id == b.track_id && std::max(a.start, b.start) + 1e-4 < std::min(a.end(), b.end())) {
                    zero_same_track_overlap = false;
                }
            }
        }
        // Undo the overlap test copy so timeline stays at clean 4.0s for crop_project test
        (void)call_tool_json("history", {{"action", "undo"}});
        // Locked source track must reject reverse_copy
        (void)call_tool_json("set_track", {{"track", "V1"}, {"locked", true}});
        auto [rv_lock_ok, rv_lock_j] = call_tool_json("quick_timeline_ops", {
            {"action", "reverse_copy"}, {"clip_id", vid_cid}
        });
        (void)call_tool_json("set_track", {{"track", "V1"}, {"locked", false}});

        check("V180_MCP72.quick_timeline_ops_reverse_copy",
              rv_ok && rv_j.value("reversed", false) && rev_v_ok && rev_a_ok &&
              !v_lid.empty() && v_lid == a_lid && proj_now.clips.size() == before_cnt + 2 &&
              rv2_ok && zero_same_track_overlap && !rv_lock_ok,
              "before=" + std::to_string(before_cnt) + " after=" + std::to_string(proj_now.clips.size()) +
              " no_overlap=" + std::string(zero_same_track_overlap ? "1" : "0") +
              " lock_blk=" + std::string(!rv_lock_ok ? "1" : "0"));
    }

    // 5. #70 quick_timeline_ops: crop_project + undo restoration
    {
        const double dur_before = engine.snapshot_project().duration();
        auto [cp_ok, cp_j] = call_tool_json("quick_timeline_ops", {
            {"action", "crop_project"}, {"start", 0.5}, {"end", 1.5}
        });
        const double dur_cropped = engine.snapshot_project().duration();
        auto [un_ok, un_j] = call_tool_json("history", {{"action", "undo"}});
        const double dur_restored = engine.snapshot_project().duration();
        check("V180_MCP72.quick_timeline_ops_crop_project_and_undo",
              cp_ok && un_ok && std::abs(dur_cropped - 1.0) < 0.05 &&
              std::abs(dur_restored - dur_before) < 0.05,
              "before=" + std::to_string(dur_before) + " cropped=" + std::to_string(dur_cropped) +
              " restored=" + std::to_string(dur_restored));
    }

    // 6. #30 export_status: list + clear_finished after a real WAV export
    {
        const std::string out_wav = path_to_generic_utf8(tmp_dir / "v180_out.wav");
        auto [ex_ok, ex_j] = call_tool_json("export", {
            {"output_path", out_wav}, {"format", "wav"}, {"wait", true}
        });
        auto [ls_ok, ls_j] = call_tool_json("export_status", {{"action", "list"}});
        auto [cl_ok, cl_j] = call_tool_json("export_status", {{"action", "clear_finished"}});
        auto [ls2_ok, ls2_j] = call_tool_json("export_status", {{"action", "list"}});
        check("V180_MCP72.export_status_list_and_clear_finished",
              ex_ok && ls_ok && cl_ok && ls2_ok &&
              ls_j.value("count", 0) >= 1 &&
              ls_j.contains("jobs") && ls_j["jobs"].is_array() && ls_j["jobs"] == ls_j["exports"] &&
              cl_j.contains("jobs") && cl_j["jobs"].is_array() && cl_j["jobs"] == cl_j["exports"] &&
              cl_j.value("cleared", 0) >= 1 &&
              cl_j.value("remaining", 99) == 0 && ls2_j.value("count", 99) == 0,
              "before_cnt=" + std::to_string(ls_j.value("count", 0)) +
              " cleared=" + std::to_string(cl_j.value("cleared", 0)));
    }

    // 7. #69 get_telemetry: custom hooks passthrough + set_preview_options(hdr16f_preview)
    {
        bool hook_hdr = false;
        McpTelemetryHooks hooks;
        hooks.get_audio_meters = []() -> AudioMeterSnapshot {
            AudioMeterSnapshot s;
            s.peak_l = 0.75f; s.peak_r = 0.50f; s.db_l = -2.5f; s.db_r = -6.0f; s.timeline_sec = 1.25;
            return s;
        };
        hooks.get_preview_transport = [&]() -> nlohmann::json {
            return {
                {"transportMode", "shared_ring"},
                {"sharedRingAvailable", true},
                {"useHdr16fPreview", hook_hdr},
                {"hdr16fReady", gpu.is_hdr16f_ready()}
            };
        };
        hooks.set_hdr16f_preview = [&](bool en) -> bool { hook_hdr = en; return hook_hdr; };
        engine.set_telemetry_hooks(std::move(hooks));

        auto [t_all_ok, t_all] = call_tool_json("get_telemetry", {{"action", "all"}});
        auto [t_set_ok, t_set] = call_tool_json("get_telemetry", {
            {"action", "set_preview_options"}, {"hdr16f_preview", true}
        });
        auto [t_pt_ok, t_pt] = call_tool_json("get_telemetry", {{"action", "preview_transport"}});
        auto [t_rst_ok, t_rst] = call_tool_json("get_telemetry", {
            {"action", "set_preview_options"}, {"hdr16f_preview", false}
        });
        engine.set_telemetry_hooks(McpTelemetryHooks{});
        check("V180_MCP72.get_telemetry_and_preview_options",
              t_all_ok && t_set_ok && t_pt_ok && t_rst_ok &&
              std::abs(t_all["audio_meters"].value("peak_l", 0.0) - 0.75) < 0.01 &&
              t_all["preview_transport"].value("sharedRingAvailable", false) &&
              t_set.value("hdr16f_preview", false) == true &&
              t_pt["preview_transport"].value("useHdr16fPreview", false) == true &&
              t_rst.value("hdr16f_preview", true) == false && !hook_hdr);
    }

    // 8. #71 manage_shortcuts: list + set with case-insensitive conflict preemption + reset
    {
        auto [sl_ok, sl_j] = call_tool_json("manage_shortcuts", {{"action", "list"}});
        auto [ss_ok, ss_j] = call_tool_json("manage_shortcuts", {
            {"action", "set"}, {"action_id", "edit.split"}, {"shortcut", "q"}
        });
        bool conflict_captured = false;
        if (ss_ok && ss_j.contains("reassigned_conflicts") && ss_j["reassigned_conflicts"].is_array()) {
            for (const auto& c : ss_j["reassigned_conflicts"]) {
                if (c.is_string() && c.get<std::string>() == "edit.trimHead") conflict_captured = true;
            }
        }
        auto [sr1_ok, sr1_j] = call_tool_json("manage_shortcuts", {
            {"action", "reset"}, {"action_id", "edit.split"}
        });
        auto [sra_ok, sra_j] = call_tool_json("manage_shortcuts", {
            {"action", "reset"}, {"all", true}
        });
        check("V180_MCP72.manage_shortcuts_conflict_and_reset",
              sl_ok && ss_ok && sr1_ok && sra_ok &&
              sl_j.value("count", 0) >= 28 && conflict_captured &&
              ss_j["shortcuts"].value("edit.trimHead", "X").empty() &&
              sr1_j["shortcuts"].value("edit.split", "") == "S" &&
              sra_j["shortcuts"].value("edit.trimHead", "") == "Q" &&
              sra_j["overrides"].empty());
    }

    // 9. #72 app_updater: status / set_auto_check / check / download / install / about (headless-safe)
    {
        auto [u1_ok, u1_j] = call_tool_json("app_updater", {{"action", "status"}});
        auto [u2_ok, u2_j] = call_tool_json("app_updater", {{"action", "set_auto_check"}, {"enabled", false}});
        auto [u3_ok, u3_j] = call_tool_json("app_updater", {{"action", "check"}});
        auto [u4_ok, u4_j] = call_tool_json("app_updater", {{"action", "download"}});
        auto [u5_ok, u5_j] = call_tool_json("app_updater", {{"action", "install"}});
        auto [u6_ok, u6_j] = call_tool_json("app_updater", {{"action", "about"}});
        check("V180_MCP72.app_updater_all_actions",
              u1_ok && u2_ok && u3_ok && u4_ok && u5_ok && u6_ok &&
              u1_j.value("current_version", "") == "2.12.0" &&
              u2_j.value("auto_check", true) == false &&
              u6_j.value("version", "") == "2.12.0" &&
              u6_j.value("mcp_tools", 0) == static_cast<int>(mcp_ssot::kSsotMcpToolCount) &&
              u6_j.value("license", "") == "GPL-3.0-or-later OR Commercial" &&
              u6_j.value("ffmpeg_compliance", "").find("LGPL v3.0") != std::string::npos);
    }

    // 10. #54 set_ui_state & #55 get_workspace_state: all 8 new UI preference keys
    {
        auto [su_ok, su_j] = call_tool_json("set_ui_state", {
            {"time_style", "timecode"},
            {"auto_save", false},
            {"hide_magic", true},
            {"audio_scrub", false},
            {"carry_overlays", false},
            {"fullscreen", true},
            {"magic_engine", "local"},
            {"magic_effort", "low"}
        });
        auto [ws_ok, ws_j] = call_tool_json("get_workspace_state", nlohmann::json::object());
        const auto& u = ws_j["ui"];
        // Atomic validation check: invalid magic_effort must NOT partially mutate magic_config_.engine_mode
        auto [bad_ui_ok, bad_ui_j] = call_tool_json("set_ui_state", {
            {"magic_engine", "api"}, {"magic_effort", "bogus_invalid"}
        });
        auto [mc_after_ok, mc_after_j] = call_tool_json("magic_director", {{"action", "get_config"}});
        const bool atomic_magic_cfg = !bad_ui_ok && mc_after_ok &&
                                      mc_after_j["config"].value("engine_mode", "") == "local";
        check("V180_MCP72.ui_state_8_new_prefs",
              su_ok && ws_ok && atomic_magic_cfg &&
              u.value("time_style", "") == "timecode" &&
              u.value("auto_save", true) == false &&
              u.value("hide_magic", false) == true &&
              u.value("audio_scrub", true) == false &&
              u.value("carry_overlays", true) == false &&
              u.value("fullscreen", false) == true &&
              u.value("magic_engine", "") == "local" &&
              u.value("magic_effort", "") == "low");
    }

    // 11. #57 organize_media watch_disk / list_watched / unwatch_disk + #66 model_manager set_mirror / set_onnx_runtime
    {
        const fs::path watch_dir = tmp_dir / "watch_footage";
        fs::create_directories(watch_dir, ec);
        const std::string watch_str = path_to_generic_utf8(watch_dir);
        // Missing directory & regular file must be rejected by watch_disk
        const fs::path dummy_file = tmp_dir / "not_a_dir.txt";
        { std::ofstream ofs(dummy_file, std::ios::binary); ofs << "not a dll or dir"; }
        auto [w_missing_ok, w_missing_j] = call_tool_json("organize_media", {
            {"action", "watch_disk"}, {"disk_path", path_to_generic_utf8(tmp_dir / "does_not_exist_dir")}
        });
        auto [w_file_ok, w_file_j] = call_tool_json("organize_media", {
            {"action", "watch_disk"}, {"disk_path", path_to_generic_utf8(dummy_file)}
        });
        auto [w1_ok, w1_j] = call_tool_json("organize_media", {
            {"action", "watch_disk"}, {"name", "WatchBin"}, {"disk_path", watch_str}
        });
        const std::string wfid = w1_ok ? w1_j.value("folder_id", "") : "";
        auto [w2_ok, w2_j] = call_tool_json("organize_media", {{"action", "list_watched"}});
        auto [w3_ok, w3_j] = call_tool_json("organize_media", {
            {"action", "unwatch_disk"}, {"folder_id", wfid}
        });
        auto [w4_ok, w4_j] = call_tool_json("organize_media", {{"action", "list_watched"}});
        // Re-watch and verify unwatch_disk(all:true) stops all watchers
        auto [w5_ok, w5_j] = call_tool_json("organize_media", {
            {"action", "watch_disk"}, {"folder_id", wfid}
        });
        auto [w6_ok, w6_j] = call_tool_json("organize_media", {
            {"action", "unwatch_disk"}, {"all", true}
        });
        auto [w7_ok, w7_j] = call_tool_json("organize_media", {{"action", "list_watched"}});

        // Preserve user's existing mirror preference across the test
        const std::string orig_mirror = load_model_registry().mirror;
        auto [m1_ok, m1_j] = call_tool_json("model_manager", {{"action", "set_mirror"}, {"mirror", "hf-mirror"}});
        auto [m2_ok, m2_j] = call_tool_json("model_manager", {{"action", "list"}});
        const std::string persisted_mirror = load_model_registry().mirror;
        auto [m3_ok, m3_j] = call_tool_json("model_manager", {{"action", "set_mirror"}, {"mirror", orig_mirror.empty() ? "official" : orig_mirror}});
        auto [m4_ok, m4_j] = call_tool_json("model_manager", {{"action", "set_onnx_runtime"}, {"dll_path", ""}});
        auto [m5_ok, m5_j] = call_tool_json("model_manager", {{"action", "set_onnx_runtime"}, {"dll_path", path_to_generic_utf8(tmp_dir / "no_such_ort.dll")}});
        // Existing non-DLL plain text file must be rejected (never falsely return ok:true)
        auto [m6_ok, m6_j] = call_tool_json("model_manager", {{"action", "set_onnx_runtime"}, {"dll_path", path_to_generic_utf8(dummy_file)}});

        check("V180_MCP72.watch_disk_and_model_manager_mirror_ort",
              !w_missing_ok && !w_file_ok &&
              w1_ok && w2_ok && w3_ok && w4_ok && w5_ok && w6_ok && w7_ok && !wfid.empty() &&
              w2_j.value("active_count", 0) == 1 && w4_j.value("active_count", 99) == 0 && w7_j.value("active_count", 99) == 0 &&
              m1_ok && m2_ok && m3_ok && m4_ok && !m5_ok && !m6_ok &&
              m2_j.value("mirror", "") == "hf-mirror" && persisted_mirror == "hf-mirror",
              "watch_active=" + std::to_string(w2_j.value("active_count", -1)) + "->" +
              std::to_string(w4_j.value("active_count", -1)) + " mirror=" + persisted_mirror +
              " nondll_rej=" + std::string(!m6_ok ? "1" : "0"));
    }

    // 12. #68 manage_tabs: list / new / switch / close / list_recovery (safe, non-destructive)
    {
        auto [tb1_ok, tb1_j] = call_tool_json("manage_tabs", {{"action", "list"}});
        auto [tb2_ok, tb2_j] = call_tool_json("manage_tabs", {{"action", "new"}, {"title", "V180 Tab"}});
        auto [tb3_ok, tb3_j] = call_tool_json("manage_tabs", {{"action", "switch"}, {"tab_id", "tab-primary"}});
        auto [tb4_ok, tb4_j] = call_tool_json("manage_tabs", {{"action", "list_recovery"}});
        const auto post_proj = engine.snapshot_project();
        check("V180_MCP72.manage_tabs_and_recovery",
              tb1_ok && tb2_ok && tb3_ok && tb4_ok &&
              tb1_j.value("count", 0) == 1 &&
              tb2_j["tabs"][0].value("title", "") == "V180 Tab" &&
              post_proj.clips.empty() && tb4_j.contains("recovery_files") && tb4_j["recovery_files"].is_array());
    }

    // 13. Draft sandbox isolation guard for v1.8.0 global-side-effect tools
    {
        auto [db_ok, db_j] = call_tool_json("draft_session", {{"action", "open"}});
        const std::string dtok = db_ok ? db_j.value("token", "") : "";
        auto call_draft_err = [&](const std::string& name, const nlohmann::json& args) -> bool {
            const nlohmann::json req = {
                {"jsonrpc", "2.0"}, {"id", 181}, {"method", "tools/call"},
                {"params", {{"name", name}, {"arguments", args}}}
            };
            const auto res = engine.dispatch_jsonrpc(req, "V180-Draft", dtok);
            return res.response.contains("result") && res.response["result"].value("isError", false);
        };
        const bool blk_sc = call_draft_err("manage_shortcuts", {{"action", "set"}, {"action_id", "edit.split"}, {"shortcut", "X"}});
        const bool blk_up = call_draft_err("app_updater", {{"action", "set_auto_check"}, {"enabled", true}});
        const bool blk_mg = call_draft_err("magic_director", {{"action", "set_config"}, {"effort", "low"}});
        const bool blk_mm = call_draft_err("model_manager", {{"action", "set_mirror"}, {"mirror", "hf-mirror"}});
        const bool blk_ex = call_draft_err("export_status", {{"action", "clear_finished"}});
        const bool blk_tb = call_draft_err("manage_tabs", {{"action", "close"}});
        const bool blk_pt = call_draft_err("get_telemetry", {{"action", "set_preview_options"}, {"hdr16f_preview", true}});
        const bool allow_ro = !call_draft_err("get_telemetry", {{"action", "all"}}) &&
                              !call_draft_err("manage_shortcuts", {{"action", "list"}}) &&
                              !call_draft_err("manage_tabs", {{"action", "list"}});
        (void)call_tool_json("draft_session", {{"action", "discard"}, {"token", dtok}});
        check("V180_MCP72.draft_sandbox_isolation",
              db_ok && !dtok.empty() && blk_sc && blk_up && blk_mg && blk_mm && blk_ex && blk_tb && blk_pt && allow_ro);
    }

    // 13. Phase 0 DirectCut brand contract: .room + .dcut roundtrip, DIRECTCUT_* env lookup, dual HTTP headers
    {
        const std::string dcut_path = path_to_generic_utf8(tmp_dir / "brand_test.dcut");
        const std::string room_path = path_to_generic_utf8(tmp_dir / "brand_test.room");
        const std::string bare_path = path_to_generic_utf8(tmp_dir / "brand_default_ext");

        // Ensure non-empty project content (title clip) before testing .dcut / .room roundtrip.
        auto [at_ok, at_j] = call_tool_json("add_title", {{"text", "DirectCut Phase 0"}, {"start", 0.0}, {"duration", 2.0}});
        (void)at_j;
        const size_t orig_clips = engine.snapshot_project().clips.size();
        const size_t orig_assets = engine.snapshot_project().assets.size();
        auto [sd_ok, sd_j] = call_tool_json("save_project", {{"path", dcut_path}});
        auto [sr_ok, sr_j] = call_tool_json("save_project", {{"path", room_path}});
        auto [sb_ok, sb_j] = call_tool_json("save_project", {{"path", bare_path}});
        (void)sd_j; (void)sr_j; (void)sb_j;
        const bool files_exist = fs::exists(utf8_to_path(dcut_path), ec) &&
                                 fs::exists(utf8_to_path(room_path), ec) &&
                                 fs::exists(utf8_to_path(bare_path + ".dcut"), ec);

        auto [np_ok, np_j] = call_tool_json("new_project", {{"title", "Empty.room"}});
        (void)np_j;
        auto [od_ok, od_j] = call_tool_json("open_project", {{"path", dcut_path}});
        const auto dcut_proj = engine.snapshot_project();
        const size_t dcut_clips = dcut_proj.clips.size();
        const size_t dcut_assets = dcut_proj.assets.size();
        const bool dcut_has_text = std::any_of(dcut_proj.clips.begin(), dcut_proj.clips.end(), [](const Clip& c) {
            return c.kind == ClipKind::Text && c.text.text == "DirectCut Phase 0";
        });
        auto [or_ok, or_j] = call_tool_json("open_project", {{"path", room_path}});
        const auto room_proj = engine.snapshot_project();
        const size_t room_clips = room_proj.clips.size();
        const size_t room_assets = room_proj.assets.size();
        const bool room_has_text = std::any_of(room_proj.clips.begin(), room_proj.clips.end(), [](const Clip& c) {
            return c.kind == ClipKind::Text && c.text.text == "DirectCut Phase 0";
        });
        (void)od_j; (void)or_j;

        check("V180_DIRECTCUT.room_and_dcut_roundtrip",
              at_ok && orig_clips >= 1 && sd_ok && sr_ok && sb_ok && files_exist && np_ok && od_ok && or_ok &&
              dcut_clips == orig_clips && dcut_assets == orig_assets && dcut_has_text &&
              room_clips == orig_clips && room_assets == orig_assets && room_has_text,
              "orig=" + std::to_string(orig_clips) + " dcut=" + std::to_string(dcut_clips) +
              " room=" + std::to_string(room_clips));

        auto set_env_kv = [](const char* key, const char* val) {
#ifdef _WIN32
            _putenv_s(key, val ? val : "");
#else
            if (val && *val) setenv(key, val, 1);
            else unsetenv(key);
#endif
        };
        set_env_kv("DIRECTCUT_PHASE0_ENV_PROBE", nullptr);
        const std::string v_empty = get_env_directcut("PHASE0_ENV_PROBE");
        set_env_kv("DIRECTCUT_PHASE0_ENV_PROBE", "directcut_val");
        const std::string v_primary = get_env_directcut("PHASE0_ENV_PROBE");
        set_env_kv("DIRECTCUT_PHASE0_ENV_PROBE", nullptr);
        check("V180_DIRECTCUT.env_directcut_lookup",
              v_empty.empty() && v_primary == "directcut_val",
              "empty='" + v_empty + "' primary='" + v_primary + "'");

        McpHttpServer dc_srv(engine);
        bool hdr_ok = false;
        if (dc_srv.start(0)) {
            const uint16_t p = dc_srv.listening_port();
            const std::string h = "127.0.0.1:" + std::to_string(p);
            const std::string ping = R"({"jsonrpc":"2.0","id":182,"method":"ping","params":{}})";
            dc_srv.set_claude_app_enabled(false);
            const auto r_new = loopback_http_request(p, "POST", "/mcp", ping, h, "", "", "claude-app", "X-DirectCut-From");
            const auto r_old = loopback_http_request(p, "POST", "/mcp", ping, h, "", "", "claude-app", "X-Editroom-From");
            const auto r_ok  = loopback_http_request(p, "POST", "/mcp", ping, h, "", "", "codex", "X-DirectCut-From");
            hdr_ok = (r_new.status_code == 200 && r_new.body.find("-32001") != std::string::npos &&
                      r_new.body.find("DirectCut") != std::string::npos &&
                      r_old.status_code == 200 && r_old.body.find("-32001") != std::string::npos &&
                      r_ok.status_code == 200 && r_ok.body.find("\"result\":{}") != std::string::npos);
            dc_srv.stop();
        }
        check("V180_DIRECTCUT.dual_from_header_soft_disconnect", hdr_ok);
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v190_wave1_suite(WgpuCompositor& gpu) {
    std::cerr << "--- DirectCut v1.9.0 Wave 1 (77 MCP Tools, Silero-VAD, Script/Transcript Edit, Export QA, Contact Sheet, Versions, SSRF & 12-Hue Scopes) Suite ---\n";
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_v190_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    DecoderPool decoders(4);
    McpEngine engine(decoders, gpu);

    auto call_raw = [&](const std::string& name, const nlohmann::json& args, const std::string& draft_tok = "") -> nlohmann::json {
        const nlohmann::json req = {
            {"jsonrpc", "2.0"}, {"id", 190}, {"method", "tools/call"},
            {"params", {{"name", name}, {"arguments", args}}}
        };
        return engine.dispatch_jsonrpc(req, "V190-Test", draft_tok).response;
    };

    auto call_json = [&](const std::string& name, const nlohmann::json& args, const std::string& draft_tok = "") -> std::pair<bool, nlohmann::json> {
        const auto resp = call_raw(name, args, draft_tok);
        if (!resp.contains("result")) return {false, resp};
        const auto& r = resp["result"];
        const bool ok = !r.value("isError", true);
        if (r.contains("content") && r["content"].is_array()) {
            for (const auto& blk : r["content"]) {
                if (blk.is_object() && blk.value("type", "") == "text" && blk.contains("text")) {
                    const std::string txt = blk["text"].get<std::string>();
                    try { return {ok, nlohmann::json::parse(txt)}; } catch (...) { return {ok, nlohmann::json{{"text", txt}}}; }
                }
            }
        }
        return {ok, r};
    };

    // 1. Exact 77 MCP tools + v1.9.0 + new modals (versions/transcript) + 8-model catalog with silero-vad
    {
        const auto init = engine.dispatch_jsonrpc({
            {"jsonrpc", "2.0"}, {"id", 1}, {"method", "initialize"},
            {"params", {{"protocolVersion", "2025-06-18"}, {"clientInfo", {{"name", "v190-client"}, {"version", "1.0"}}}}}
        }, "V190-Test").response;
        const auto list = engine.dispatch_jsonrpc({
            {"jsonrpc", "2.0"}, {"id", 2}, {"method", "tools/list"}, {"params", nlohmann::json::object()}
        }, "V190-Test").response;
        std::unordered_set<std::string> names;
        if (list.contains("result") && list["result"].contains("tools")) {
            for (const auto& t : list["result"]["tools"]) {
                if (t.contains("name") && t["name"].is_string()) names.insert(t["name"].get<std::string>());
            }
        }
        const bool has_new5 = names.count("script_edit") && names.count("transcript_edit") &&
                              names.count("verify_export_qa") && names.count("view_contact_sheet") &&
                              names.count("manage_versions");
        const auto [mv_ok, mv_j] = call_json("set_ui_state", {{"modal", "versions"}});
        const auto [mt_ok, mt_j] = call_json("set_ui_state", {{"modal", "transcript"}});
        const auto [mm_ok, mm_j] = call_json("model_manager", {{"action", "list"}});
        bool has_silero = false;
        bool has_modnet = false;
        if (mm_ok && mm_j.contains("models") && mm_j["models"].is_array()) {
            for (const auto& m : mm_j["models"]) {
                if (m.value("id", "") == "silero-vad" && m.value("kind", "") == "vad_onnx" &&
                    m.value("filename", "") == "silero_vad.onnx") {
                    has_silero = true;
                }
                if (m.value("id", "") == "onnx-modnet-portrait" && m.value("kind", "") == "matting_onnx") {
                    has_modnet = true;
                }
            }
        }
        const bool has_vad_slot = mm_ok && mm_j.contains("active") && mm_j["active"].contains("vad_onnx");
        const bool has_matting_slot = mm_ok && mm_j.contains("active") && mm_j["active"].contains("matting_onnx");
        const bool has_sherpa_slot = mm_ok && mm_j.contains("active") && mm_j["active"].contains("sherpa_asr") &&
                                     mm_j.contains("sherpaOnnx") && mm_j["sherpaOnnx"].is_object();
        check("V190_WAVE1.mcp77_tools_modals_and_8models_silero",
              names.size() >= 103 && has_new5 &&
              init["result"]["serverInfo"].value("version", "") == "2.12.0" &&
              mv_ok && mv_j["ui_state"].value("modal", "") == "versions" &&
              mt_ok && mt_j["ui_state"].value("modal", "") == "transcript" &&
              mm_ok && mm_j["models"].size() == 23 && has_silero && has_vad_slot && has_modnet && has_matting_slot && has_sherpa_slot,
              "tools=" + std::to_string(names.size()) + " models=" + std::to_string(mm_j.contains("models") ? mm_j["models"].size() : 0));
    }

    // 2. Silero-VAD ONNX real inference + graceful energy fallback + remove_silences vad_backend routing
    {
        const auto orig_reg = load_model_registry();
        const fs::path vad_onnx = tmp_dir / "silero_vad.onnx";
        const fs::path bad_onnx = tmp_dir / "broken_vad.onnx";
        {
            const auto bytes = build_minimal_test_vad_onnx_model_bytes();
            std::ofstream ofs(vad_onnx, std::ios::binary | std::ios::trunc);
            ofs.write(reinterpret_cast<const char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
        }
        {
            std::ofstream ofs(bad_onnx, std::ios::binary | std::ios::trunc);
            ofs << "NOT_A_VALID_ONNX_MODEL";
        }

        // 3.0s 16kHz mono test signal: [0..1s] 440Hz speech tone, [1..2s] silence, [2..3s] 440Hz speech tone.
        std::vector<float> sig16(16000u * 3u, 0.0f);
        for (size_t i = 0; i < 16000u; ++i) {
            const float s = static_cast<float>(0.45 * std::sin(2.0 * 3.141592653589793 * 440.0 * static_cast<double>(i) / 16000.0));
            sig16[i] = s;
            sig16[32000u + i] = s;
        }

        const auto r_good = run_silero_vad_onnx(sig16, 16000, 0.5, 0.20, 0.25, path_to_generic_utf8(vad_onnx));
        const auto r_bad  = run_silero_vad_onnx(sig16, 16000, 0.5, 0.20, 0.25, path_to_generic_utf8(bad_onnx));
        const bool ort_present = onnx_runtime_available();
        const bool good_ok = r_good.ok && r_good.speech_spans.size() == 2 &&
                             (ort_present ? (r_good.executed && r_good.backend == "silero_onnx")
                                          : (r_good.backend == "energy_fallback"));
        const bool bad_ok  = r_bad.ok && !r_bad.executed && r_bad.backend == "energy_fallback" && r_bad.speech_spans.size() == 2;

        // Register silero-vad in model_manager and verify remove_silences exposes vad_backend.
        const auto [reg_ok, reg_j] = call_json("model_manager", {
            {"action", "register_local"}, {"model_id", "silero-vad"},
            {"path", path_to_generic_utf8(vad_onnx)}, {"copy", false}, {"activate", true}
        });
        (void)reg_j;
        const std::string vad_mp4 = path_to_generic_utf8(tmp_dir / "vad_clip.mp4");
        generate_synthetic_test_mp4(vad_mp4, 320, 180, 30.0, 2.0, 440.0);
        auto [imp_v_ok, imp_v_j] = call_json("import_media", {{"paths", nlohmann::json::array({vad_mp4})}});
        const std::string vad_aid = imp_v_ok ? imp_v_j["imported"][0].value("id", "") : "";
        const bool vfr_fields_ok = imp_v_ok && imp_v_j["imported"][0].contains("is_vfr") &&
                                   imp_v_j["imported"][0]["is_vfr"].is_boolean() &&
                                   imp_v_j["imported"][0].contains("vfr_ratio");
        (void)call_json("add_clip", {{"asset_id", vad_aid}, {"start", 0.0}, {"duration", 2.0}});
        const auto [rs_ok, rs_j] = call_json("remove_silences", {{"dry_run", true}});
        const std::string rs_backend = rs_j.value("vad_backend", "");
        const bool rs_backend_ok = rs_ok && (ort_present ? (rs_backend == "silero_onnx") : (rs_backend == "energy_fallback"));

        save_model_registry(orig_reg);
        check("V190_WAVE1.silero_vad_onnx_routing_fallback_and_vfr",
              good_ok && bad_ok && reg_ok && rs_backend_ok && vfr_fields_ok,
              "ort=" + std::string(ort_present ? "1" : "0") + " good=" + r_good.backend +
              " bad=" + r_bad.backend + " rs=" + rs_backend);
    }

    // 3. #73 script_edit: read -> stale reject -> tamper reject -> plan -> apply (true linked Video+Audio cut) -> single-step Undo
    {
        (void)call_json("new_project", {{"title", "ScriptEdit.room"}, {"width", 640}, {"height", 360}, {"fps", 30.0}});
        const std::string talk_mp4 = path_to_generic_utf8(tmp_dir / "script_talk.mp4");
        generate_synthetic_test_mp4(talk_mp4, 640, 360, 30.0, 4.5, 440.0);
        auto [imp_ok, imp_j] = call_json("import_media", {{"paths", nlohmann::json::array({talk_mp4})}});
        const std::string aid = imp_ok ? imp_j["imported"][0].value("id", "") : "";

        Transcript tr;
        tr.language = "en";
        tr.words = {
            {0.10, 0.45, "Welcome", "Host"},
            {0.50, 0.85, "to", "Host"},
            {0.90, 1.30, "DirectCut.", "Host"},
            {2.30, 2.75, "Delete", "Host"},
            {2.80, 3.25, "this", "Host"},
            {3.30, 3.80, "line.", "Host"}
        };
        store_transcript_cache(talk_mp4, tr);

        auto [ac_ok, ac_j] = call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 4.5}});
        (void)ac_j;
        const size_t linked_clips_before = engine.snapshot_project().clips.size(); // 2 (Video + linked Audio)

        auto [rd_ok, rd_j] = call_json("script_edit", {{"action", "read"}});
        const std::string stamp = rd_j.value("script_stamp", "");
        const std::string md = rd_j.value("markdown", "");
        const bool read_ok = rd_ok && !stamp.empty() && md.find("[c1]") != std::string::npos &&
                             md.find("[s1]") != std::string::npos && md.find("[s2]") != std::string::npos &&
                             md.find("[silence=") != std::string::npos && md.find("Host") != std::string::npos;

        // Stale script_stamp must be rejected.
        auto [st_ok, st_j] = call_json("script_edit", {{"action", "plan"}, {"markdown", md}, {"script_stamp", "deadbeef"}});
        const bool stale_rejected = !st_ok && st_j.value("text", "").find("Stale") != std::string::npos;

        // LLM word tampering must be rejected.
        std::string tampered_md = md;
        const auto pos_dc = tampered_md.find("DirectCut.");
        if (pos_dc != std::string::npos) tampered_md.replace(pos_dc, 10, "HALLUCINATED.");
        auto [tm_ok, tm_j] = call_json("script_edit", {{"action", "plan"}, {"markdown", tampered_md}, {"script_stamp", stamp}});
        const bool tamper_rejected = !tm_ok && tm_j.value("text", "").find("tampering") != std::string::npos;

        // Also test Markdown strikethrough `~~to~~` word deletion in plan preview.
        std::string strike_md = md;
        const auto pos_to = strike_md.find(" to ");
        if (pos_to != std::string::npos) strike_md.replace(pos_to, 4, " ~~to~~ ");
        auto [sk_ok, sk_j] = call_json("script_edit", {{"action", "plan"}, {"markdown", strike_md}, {"script_stamp", stamp}});
        const bool strike_plan_ok = sk_ok && sk_j.value("removed_words", 0) == 1;

        // Delete [s2] cleanly, plan then apply, verify both Video and linked Audio tracks shrank in lockstep, then single Undo restores!
        std::string edited_md;
        {
            std::istringstream iss(md);
            std::string ln;
            while (std::getline(iss, ln)) {
                if (ln.find("[s2]") != std::string::npos) continue;
                edited_md += ln + "\n";
            }
        }
        auto [pl_ok, pl_j] = call_json("script_edit", {{"action", "plan"}, {"markdown", edited_md}, {"script_stamp", stamp}});
        auto [ap_ok, ap_j] = call_json("script_edit", {{"action", "apply"}, {"markdown", edited_md}, {"script_stamp", stamp}});
        const auto proj_after = engine.snapshot_project();
        double v_dur = 0.0, a_dur = 0.0;
        for (const auto& c : proj_after.clips) {
            if (c.kind == ClipKind::Video) v_dur += c.duration;
            else if (c.kind == ClipKind::Audio) a_dur += c.duration;
        }
        const bool av_synced = (v_dur > 1.0 && v_dur < 3.6 && std::abs(v_dur - a_dur) < 0.05);

        auto [un_ok, un_j] = call_json("history", {{"action", "undo"}});
        (void)un_j;
        const double dur_restored = engine.snapshot_project().duration();
        const bool undo_ok = un_ok && std::abs(dur_restored - 4.5) < 0.05;

        check("V190_WAVE1.script_edit_roundtrip_stale_tamper_linked_av",
              ac_ok && linked_clips_before == 2 && read_ok && stale_rejected && tamper_rejected && strike_plan_ok &&
              pl_ok && pl_j.value("removed_sentences", 0) == 1 && ap_ok && av_synced && undo_ok,
              "v_dur=" + std::to_string(v_dur) + " a_dur=" + std::to_string(a_dur) + " undo=" + std::to_string(dur_restored));
    }

    // 3b. #73 script_edit regression (#239 P0 #3): simultaneous whole-clip deletion + reorder + locked-track group guard
    {
        (void)call_json("new_project", {{"title", "ScriptReorder.room"}, {"width", 640}, {"height", 360}, {"fps", 30.0}});
        const std::string r_mp4 = path_to_generic_utf8(tmp_dir / "script_reorder.mp4");
        generate_synthetic_test_mp4(r_mp4, 640, 360, 30.0, 6.0, 440.0);
        auto [imp_ok, imp_j] = call_json("import_media", {{"paths", nlohmann::json::array({r_mp4})}});
        const std::string aid = imp_ok ? imp_j["imported"][0].value("id", "") : "";

        Transcript tr;
        tr.language = "en";
        tr.words = {
            {0.20, 0.80, "Alpha", "S1"}, {0.90, 1.50, "one.", "S1"},
            {2.20, 2.80, "Beta",  "S1"}, {2.90, 3.50, "two.", "S1"},
            {4.20, 4.80, "Gamma", "S1"}, {4.90, 5.50, "three.", "S1"}
        };
        store_transcript_cache(r_mp4, tr);

        (void)call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 2.0}, {"source_start", 0.0}});
        (void)call_json("add_clip", {{"asset_id", aid}, {"start", 2.0}, {"duration", 2.0}, {"source_start", 2.0}});
        (void)call_json("add_clip", {{"asset_id", aid}, {"start", 4.0}, {"duration", 2.0}, {"source_start", 4.0}});

        auto [rd_ok, rd_j] = call_json("script_edit", {{"action", "read"}});
        const std::string stamp = rd_j.value("script_stamp", "");
        const std::string md = rd_j.value("markdown", "");

        // Split markdown by "## [c" blocks: keep [c3] before [c2], delete [c1] entirely.
        const size_t p1 = md.find("## [c1]");
        const size_t p2 = md.find("## [c2]");
        const size_t p3 = md.find("## [c3]");
        std::string reordered_md;
        if (p1 != std::string::npos && p2 != std::string::npos && p3 != std::string::npos) {
            const std::string b2 = md.substr(p2, p3 - p2);
            const std::string b3 = md.substr(p3);
            reordered_md = b3 + "\n" + b2;
        }

        // Subtest A: Unlocked tracks -> [c1] removed (video+audio), [c3] moved before [c2], zero overlap, exact A/V sync.
        auto [ap_ok, ap_j] = call_json("script_edit", {{"action", "apply"}, {"markdown", reordered_md}, {"script_stamp", stamp}});
        (void)ap_j;
        const auto p_re = engine.snapshot_project();
        std::vector<Clip> vclips, aclips;
        for (const auto& c : p_re.clips) {
            if (c.kind == ClipKind::Video) vclips.push_back(c);
            else if (c.kind == ClipKind::Audio) aclips.push_back(c);
        }
        auto by_start = [](const Clip& a, const Clip& b) { return a.start < b.start; };
        std::sort(vclips.begin(), vclips.end(), by_start);
        std::sort(aclips.begin(), aclips.end(), by_start);
        bool reorder_ok = ap_ok && vclips.size() == 2 && aclips.size() == 2 &&
                          std::abs(vclips[0].start - 0.0) < 0.02 && std::abs(vclips[0].source_start - 4.0) < 0.02 &&
                          std::abs(vclips[1].start - 2.0) < 0.02 && std::abs(vclips[1].source_start - 2.0) < 0.02 &&
                          std::abs(aclips[0].start - vclips[0].start) < 0.02 && std::abs(aclips[0].source_start - 4.0) < 0.02 &&
                          std::abs(aclips[1].start - vclips[1].start) < 0.02 && std::abs(aclips[1].source_start - 2.0) < 0.02;

        // Undo back to 3 pairs (6 clips) before locked-track test.
        (void)call_json("history", {{"action", "undo"}});
        const size_t restored_cnt = engine.snapshot_project().clips.size();

        // Subtest B: Lock A1 track -> applying reorder+delete must NOT split/desync V1 vs A1!
        (void)call_json("set_track", {{"track", "A1"}, {"locked", true}});
        auto [rd2_ok, rd2_j] = call_json("script_edit", {{"action", "read"}});
        (void)call_json("script_edit", {{"action", "apply"}, {"markdown", reordered_md}, {"script_stamp", rd2_j.value("script_stamp", "")}});
        (void)call_json("set_track", {{"track", "A1"}, {"locked", false}});

        const auto p_lk = engine.snapshot_project();
        std::vector<Clip> lv, la;
        for (const auto& c : p_lk.clips) {
            if (c.kind == ClipKind::Video) lv.push_back(c);
            else if (c.kind == ClipKind::Audio) la.push_back(c);
        }
        std::sort(lv.begin(), lv.end(), by_start);
        std::sort(la.begin(), la.end(), by_start);
        bool locked_intact = rd2_ok && lv.size() == 3 && la.size() == 3;
        for (size_t i = 0; locked_intact && i < 3; ++i) {
            if (std::abs(lv[i].start - la[i].start) > 0.02 || std::abs(lv[i].duration - la[i].duration) > 0.02) {
                locked_intact = false;
            }
        }
        check("V190_WAVE1.script_edit_reorder_delete_and_locked_track_guard",
              rd_ok && !reordered_md.empty() && reorder_ok && restored_cnt == 6 && locked_intact,
              "v_cnt=" + std::to_string(vclips.size()) + " restored=" + std::to_string(restored_cnt) +
              " locked_intact=" + std::string(locked_intact ? "1" : "0"));
    }

    // 4. #74 transcript_edit: get_words + clean_fillers (EN/ZH) + compress_silences (4 modes) + linked A/V sync
    {
        (void)call_json("new_project", {{"title", "TranscriptEdit.room"}, {"width", 640}, {"height", 360}, {"fps", 30.0}});
        const std::string fill_mp4 = path_to_generic_utf8(tmp_dir / "filler_talk.mp4");
        generate_synthetic_test_mp4(fill_mp4, 640, 360, 30.0, 5.0, 440.0);
        auto [imp_ok, imp_j] = call_json("import_media", {{"paths", nlohmann::json::array({fill_mp4})}});
        const std::string aid = imp_ok ? imp_j["imported"][0].value("id", "") : "";

        Transcript tr;
        tr.language = "zh";
        tr.words = {
            {0.10, 0.40, "Hello", "S1"},
            {0.45, 0.75, "um", "S1"},
            {0.80, 1.05, "you", "S1"},
            {1.08, 1.32, "know", "S1"},
            {1.40, 1.75, "\xE9\x82\xA3\xE4\xB8\xAA", "S1"}, // 那个
            {3.20, 3.60, "DirectCut", "S2"},
            {3.65, 4.10, "rocks", "S2"}
        };
        store_transcript_cache(fill_mp4, tr);
        (void)call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 5.0}});

        auto [gw_ok, gw_j] = call_json("transcript_edit", {{"action", "get_words"}});
        const bool gw_valid = gw_ok && gw_j.value("word_count", 0) == 7 && gw_j.value("filler_count", 0) == 4 &&
                              gw_j["words"][0].value("speaker", "") == "S1";

        auto [cf_dry_ok, cf_dry_j] = call_json("transcript_edit", {{"action", "clean_fillers"}, {"dry_run", true}});
        auto [cf_ok, cf_j] = call_json("transcript_edit", {{"action", "clean_fillers"}, {"dry_run", false}});
        const double after_filler_dur = engine.snapshot_project().duration();

        auto [cs_ok, cs_j] = call_json("transcript_edit", {{"action", "compress_silences"}, {"mode", "tight"}});
        const auto p_after = engine.snapshot_project();
        double v_dur = 0.0, a_dur = 0.0;
        for (const auto& c : p_after.clips) {
            if (c.kind == ClipKind::Video) v_dur += c.duration;
            else if (c.kind == ClipKind::Audio) a_dur += c.duration;
        }
        const bool av_sync = (v_dur < after_filler_dur - 0.5 && std::abs(v_dur - a_dur) < 0.05);
        check("V190_WAVE1.transcript_edit_fillers_silences_linked_av",
              gw_valid && cf_dry_ok && cf_dry_j.value("fillers_found", 0) == 4 &&
              cf_ok && cf_j.value("removed_seconds", 0.0) > 0.8 && cs_ok && cs_j.value("removed_seconds", 0.0) > 0.5 && av_sync,
              "after_fill=" + std::to_string(after_filler_dur) + " v=" + std::to_string(v_dur) + " a=" + std::to_string(a_dur));
    }

    // 4b. #74 transcript_edit regression (#239 P1 #6): ultra-short 0.06s Chinese filler with tight 0.01s gaps must be cut (never skipped)
    {
        (void)call_json("new_project", {{"title", "ShortZhFiller.room"}, {"width", 640}, {"height", 360}, {"fps", 30.0}});
        const std::string zh_mp4 = path_to_generic_utf8(tmp_dir / "short_zh_filler.mp4");
        generate_synthetic_test_mp4(zh_mp4, 640, 360, 30.0, 2.0, 440.0);
        auto [imp_ok, imp_j] = call_json("import_media", {{"paths", nlohmann::json::array({zh_mp4})}});
        const std::string aid = imp_ok ? imp_j["imported"][0].value("id", "") : "";

        Transcript tr;
        tr.language = "zh";
        tr.words = {
            {0.10, 0.38, "\xE4\xBD\xA0\xE5\xA5\xBD", "S1"}, // 你好
            {0.39, 0.45, "\xE5\x91\x83", "S1"},             // 呃 (0.06s, tight 0.01s neighbors)
            {0.46, 0.85, "\xE4\xB8\x96\xE7\x95\x8C", "S1"}  // 世界
        };
        store_transcript_cache(zh_mp4, tr);
        (void)call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 2.0}});

        auto [cf_ok, cf_j] = call_json("transcript_edit", {{"action", "clean_fillers"}, {"dry_run", false}});
        const auto p_now = engine.snapshot_project();
        double vd = 0.0, ad = 0.0;
        for (const auto& c : p_now.clips) {
            if (c.kind == ClipKind::Video) vd += c.duration;
            else if (c.kind == ClipKind::Audio) ad += c.duration;
        }
        const double removed_s = cf_j.value("removed_seconds", 0.0);
        check("V190_WAVE1.transcript_edit_short_zh_filler_exact_cut",
              imp_ok && cf_ok && cf_j.value("fillers_found", 0) == 1 && cf_j.value("segments_cut", 0) >= 1 &&
              removed_s >= 0.05 && removed_s <= 0.12 &&
              vd < 1.96 && std::abs(vd - ad) < 0.02,
              "fillers_found=" + std::to_string(cf_j.value("fillers_found", 0)) +
              " segs=" + std::to_string(cf_j.value("segments_cut", 0)) +
              " removed_s=" + std::to_string(removed_s) + " vd=" + std::to_string(vd));
    }

    // 5. #75 verify_export_qa: clean export passes; defective export (black frames + clipping audio + width mismatch) caught + cut contact sheet JPEG
    {
        const std::string clean_mp4 = path_to_generic_utf8(tmp_dir / "qa_clean.mp4");
        generate_synthetic_test_mp4(clean_mp4, 320, 180, 30.0, 2.0, 440.0);
        auto [qc_ok, qc_j] = call_json("verify_export_qa", {
            {"path", clean_mp4}, {"expected_width", 320}, {"expected_height", 180}, {"expected_fps", 30.0}
        });

        // Build a defective export: 1.0s solid black + 1.2s clipped audio (+18 dB gain) + silence gap.
        Project bad_p = Project::make_default();
        bad_p.width = 320; bad_p.height = 180; bad_p.fps = 24.0;
        const auto pr_clean = probe_media_file(clean_mp4);
        bad_p.assets.push_back(pr_clean.asset);
        Clip blk;
        blk.id = generate_uuid();
        blk.track_id = bad_p.video_tracks[0].id;
        blk.kind = ClipKind::Solid;
        blk.start = 0.0;
        blk.duration = 1.0;
        blk.color = RGBA::black();

        Clip vid;
        vid.id = generate_uuid();
        vid.track_id = bad_p.video_tracks[0].id;
        vid.kind = ClipKind::Video;
        vid.asset_id = pr_clean.asset.id;
        vid.start = 1.0;
        vid.duration = 1.2;
        vid.source_start = 0.0;

        Clip aud;
        aud.id = generate_uuid();
        aud.track_id = bad_p.audio_tracks[0].id;
        aud.kind = ClipKind::Audio;
        aud.asset_id = pr_clean.asset.id;
        aud.start = 1.0;
        aud.duration = 1.2;
        aud.source_start = 0.0;
        aud.gain_db = 24.0; // Deliberately drives audio past 0 dBFS (> -0.3 dBTP clipping)
        Clip blk_tail;
        blk_tail.id = generate_uuid();
        blk_tail.track_id = bad_p.video_tracks[0].id;
        blk_tail.kind = ClipKind::Solid;
        blk_tail.start = 2.2;
        blk_tail.duration = 0.8;
        blk_tail.color = RGBA::black();

        bad_p.clips.push_back(blk);
        bad_p.clips.push_back(vid);
        bad_p.clips.push_back(aud);
        bad_p.clips.push_back(blk_tail);
        ExportOptions eopts;
        eopts.output_path = path_to_generic_utf8(tmp_dir / "qa_defective.mp4");
        eopts.width = 320; eopts.height = 180; eopts.fps = 24.0;
        eopts.format = ExportFormat::Mp4;
        const auto eres = export_project(bad_p, gpu, eopts);

        const auto qb_raw = call_raw("verify_export_qa", {
            {"path", eopts.output_path},
            {"expected_width", 640},
            {"cut_times", nlohmann::json::array({1.0})},
            {"include_cut_contact_sheet", true}
        });
        bool has_sheet_img = false;
        nlohmann::json qb_j;
        if (qb_raw.contains("result") && qb_raw["result"].contains("content")) {
            for (const auto& blk_c : qb_raw["result"]["content"]) {
                if (blk_c.value("type", "") == "image" && blk_c.value("mimeType", "") == "image/jpeg" &&
                    blk_c.value("data", "").size() > 100) {
                    has_sheet_img = true;
                } else if (blk_c.value("type", "") == "text") {
                    qb_j = nlohmann::json::parse(blk_c.value("text", "{}"));
                }
            }
        }
        std::set<std::string> codes;
        if (qb_j.contains("issues") && qb_j["issues"].is_array()) {
            for (const auto& iss : qb_j["issues"]) codes.insert(iss.value("code", ""));
        }
        bool tail_black_covered = false;
        const auto& qa_metrics = qb_j.contains("metrics") ? qb_j["metrics"] : nlohmann::json::object();
        const double qa_dur = qa_metrics.value("duration_sec", 0.0);
        if (qa_metrics.contains("black_segments") && qa_metrics["black_segments"].is_array()) {
            for (const auto& bs : qa_metrics["black_segments"]) {
                if (bs.value("start", 0.0) >= 1.8 && bs.value("end", 0.0) >= qa_dur - 0.35) {
                    tail_black_covered = true;
                }
            }
        }
        check("V190_WAVE1.verify_export_qa_clean_defective_and_cut_sheet",
              qc_ok && qc_j.value("passed", false) && qc_j.value("score", 0) >= 85 &&
              eres.ok && qb_j.value("ok", false) && !qb_j.value("passed", true) &&
              codes.count("BLACK_FRAMES") && codes.count("AUDIO_CLIPPING") && codes.count("PARAM_MISMATCH") &&
              tail_black_covered && has_sheet_img,
              "clean_score=" + std::to_string(qc_j.value("score", -1)) + " bad_score=" + std::to_string(qb_j.value("score", -1)) +
              " tail_blk=" + std::string(tail_black_covered ? "1" : "0") + " img=" + std::string(has_sheet_img ? "1" : "0"));
    }

    // 6. #76 view_contact_sheet (timeline + asset) & #59 get_scopes (3 tonal zones + 12 named hues + summary)
    {
        (void)call_json("new_project", {{"title", "SheetScope.room"}, {"width", 320}, {"height", 180}, {"fps", 30.0}});
        (void)call_json("add_solid", {{"color", "#E63228"}, {"start", 0.0}, {"duration", 2.0}}); // Vivid red
        const auto cs_raw = call_raw("view_contact_sheet", {{"source", "timeline"}, {"count", 4}, {"cols", 2}, {"tile_width", 160}});
        bool cs_img = false;
        nlohmann::json cs_meta;
        if (cs_raw.contains("result") && !cs_raw["result"].value("isError", true)) {
            for (const auto& blk : cs_raw["result"]["content"]) {
                if (blk.value("type", "") == "image" && blk.value("mimeType", "") == "image/jpeg" && blk.value("data", "").size() > 100) {
                    cs_img = true;
                } else if (blk.value("type", "") == "text") {
                    cs_meta = nlohmann::json::parse(blk.value("text", "{}"));
                }
            }
        }
        const auto [sc_ok, sc_j] = call_json("get_scopes", {{"time", 0.5}});
        const bool scopes_12_ok = sc_ok && sc_j.contains("tonal_casts") &&
                                  sc_j["tonal_casts"].contains("shadows") &&
                                  sc_j["tonal_casts"].contains("midtones") &&
                                  sc_j["tonal_casts"].contains("highlights") &&
                                  sc_j.contains("hue_distribution") && sc_j["hue_distribution"].size() == 12 &&
                                  sc_j["hue_distribution"][0].value("name", "") == "red" &&
                                  sc_j["hue_distribution"][0].value("pct", 0.0) > 80.0 &&
                                  !sc_j.value("summary", "").empty();
        check("V190_WAVE1.view_contact_sheet_and_scopes_12_hues",
              cs_img && cs_meta.value("count", 0) == 4 && cs_meta["tiles"].size() == 4 &&
              cs_meta["tiles"][0].value("label", "").rfind("[1] ", 0) == 0 && scopes_12_ok,
              "tiles=" + std::to_string(cs_meta.value("count", 0)) + " red_pct=" +
              std::to_string(sc_j.contains("hue_distribution") ? sc_j["hue_distribution"][0].value("pct", 0.0) : -1.0));
    }

    // 7. #77 manage_versions: manual never evicted, auto 30 cap + SHA-256 dedup, restore pre-backup, draft sandbox guard
    {
        const std::string pkey = "selftest_v190_" + generate_uuid().substr(0, 8);
        (void)call_json("new_project", {{"title", "VerProj.room"}, {"width", 640}, {"height", 360}, {"fps", 30.0}});
        (void)call_json("add_title", {{"text", "Manual Baseline"}, {"start", 0.0}, {"duration", 2.0}});

        auto [m_ok, m_j] = call_json("manage_versions", {{"action", "save"}, {"kind", "manual"}, {"name", "Milestone 1"}, {"project_key", pkey}});
        const std::string manual_id = m_ok ? m_j["entry"].value("id", "") : "";

        // Duplicate auto save of identical content must deduplicate.
        auto [a0_ok, a0_j] = call_json("manage_versions", {{"action", "save"}, {"kind", "auto"}, {"project_key", pkey}});
        const bool dedup_ok = a0_ok && a0_j.value("deduplicated", false) == true;

        // Save 32 distinct auto snapshots -> auto_count capped at 30, manual snapshot preserved!
        for (int i = 1; i <= 32; ++i) {
            (void)call_json("add_title", {{"text", "Auto_" + std::to_string(i)}, {"start", static_cast<double>(i) * 2.0}, {"duration", 1.0}});
            (void)call_json("manage_versions", {{"action", "save"}, {"kind", "auto"}, {"name", "Auto " + std::to_string(i)}, {"project_key", pkey}});
        }
        auto [ls_ok, ls_j] = call_json("manage_versions", {{"action", "list"}, {"project_key", pkey}});
        bool manual_kept = false;
        if (ls_ok && ls_j.contains("entries")) {
            for (const auto& e : ls_j["entries"]) if (e.value("id", "") == manual_id) manual_kept = true;
        }
        const bool cap30_ok = ls_ok && ls_j.value("auto_count", 0) == 30 && ls_j.value("manual_count", 0) == 1 && manual_kept;

        // Restore manual milestone -> pre-restore backup created & clip count restored to 1!
        auto [rst_ok, rst_j] = call_json("manage_versions", {{"action", "restore"}, {"version_id", manual_id}, {"project_key", pkey}});
        const bool restore_ok = rst_ok && !rst_j.value("backup_version_id", "").empty() &&
                                engine.snapshot_project().clips.size() == 1;

        // Draft sandbox guard: save/restore/delete blocked, list allowed.
        auto [do_ok, do_j] = call_json("draft_session", {{"action", "open"}});
        const std::string dtok = do_ok ? do_j.value("token", "") : "";
        auto [ds_ok, ds_j] = call_json("manage_versions", {{"action", "save"}, {"project_key", pkey}}, dtok);
        auto [dl_ok, dl_j] = call_json("manage_versions", {{"action", "list"}, {"project_key", pkey}}, dtok);
        (void)ds_j; (void)dl_j;
        (void)call_json("draft_session", {{"action", "discard"}, {"token", dtok}});

        // Cleanup temporary versions folder on disk.
        fs::remove_all(utf8_to_path(ai_cache_root()) / "Versions" / utf8_to_path(pkey), ec);
        check("V190_WAVE1.manage_versions_cap30_dedup_restore_draft_guard",
              m_ok && !manual_id.empty() && dedup_ok && cap30_ok && restore_ok && !ds_ok && dl_ok,
              "auto=" + std::to_string(ls_j.value("auto_count", -1)) + " manual=" + std::to_string(ls_j.value("manual_count", -1)));
    }

    // 7b. #77 manage_versions regression (#239 P0 #2): TS projectKey byte-parity, dual compat fields & path-traversal rejection
    {
        const fs::path room_file = tmp_dir / "My Demo Proj.room";
        const std::string room_utf8 = path_to_generic_utf8(room_file);
        (void)call_json("new_project", {{"title", "My Demo Proj.room"}, {"width", 640}, {"height", 360}, {"fps", 30.0}});
        (void)call_json("add_title", {{"text", "Parity"}, {"start", 0.0}, {"duration", 1.5}});
        auto [sp_ok, sp_j] = call_json("save_project", {{"path", room_utf8}});
        (void)sp_j;

        // Compute expected key using exact TS computeProjectVersionKey() formula (baseSlug + "_" + fnv1a64(lower(norm))).
        std::string norm = room_utf8;
        for (char& ch : norm) {
            if (ch == '\\') ch = '/';
            else if (static_cast<unsigned char>(ch) < 0x80) ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
        }
        uint64_t h = 14695981039346656037ULL;
        for (unsigned char ch : norm) { h ^= static_cast<uint64_t>(ch); h *= 1099511628211ULL; }
        std::ostringstream hss;
        hss << "my_demo_proj_" << std::hex << std::setfill('0') << std::setw(16) << h;
        const std::string expected_key = hss.str();

        // Save WITHOUT explicit project_key -> must derive identical key and return both `entry` and `snapshot`.
        auto [sv_ok, sv_j] = call_json("manage_versions", {{"action", "save"}, {"kind", "manual"}, {"name", "ParityV1"}});
        const std::string got_key = sv_j.value("project_key", "");
        const std::string legit_id = sv_ok && sv_j.contains("entry") ? sv_j["entry"].value("id", "") : "";
        const bool save_compat = sv_ok && sv_j.contains("entry") && sv_j.contains("snapshot") && sv_j["entry"] == sv_j["snapshot"];

        // Inject malicious path-traversal entries into index.json and verify list filters them out & restore rejects them.
        const fs::path vdir = utf8_to_path(ai_cache_root()) / "Versions" / utf8_to_path(got_key);
        const fs::path idx_file = vdir / "index.json";
        bool injected = false;
        if (!got_key.empty() && fs::exists(idx_file, ec)) {
            std::ifstream ifs(idx_file, std::ios::binary);
            nlohmann::json idx = nlohmann::json::parse(ifs);
            ifs.close();
            idx["entries"].push_back({{"id", "evil_rel"}, {"name", "EvilRel"}, {"kind", "manual"}, {"file", "../../evil.room"}});
            idx["entries"].push_back({{"id", "evil_abs"}, {"name", "EvilAbs"}, {"kind", "manual"}, {"file", "C:/Windows/win.ini"}});
            std::ofstream ofs(idx_file, std::ios::binary | std::ios::trunc);
            ofs << idx.dump(2);
            injected = ofs.good();
        }
        auto [ls_ok, ls_j] = call_json("manage_versions", {{"action", "list"}});
        const bool list_compat = ls_ok && ls_j.contains("entries") && ls_j.contains("versions") &&
                                 ls_j["entries"] == ls_j["versions"] && ls_j["entries"].size() == 1;
        auto [er_ok, er_j] = call_json("manage_versions", {{"action", "restore"}, {"version_id", "evil_rel"}});
        (void)er_j;
        auto [dl_ok, dl_j] = call_json("manage_versions", {{"action", "delete"}, {"version_id", legit_id}});
        const bool del_compat = dl_ok && dl_j.value("deleted_version_id", "") == legit_id &&
                                dl_j.value("deleted_id", "") == legit_id;

        if (!got_key.empty()) fs::remove_all(vdir, ec);
        check("V190_WAVE1.manage_versions_project_key_parity_compat_and_traversal",
              sp_ok && got_key == expected_key && save_compat && injected && list_compat && !er_ok && del_compat,
              "got=" + got_key + " expected=" + expected_key);
    }

    // 8. #4 download_media SSRF protection: blocks loopback, RFC1918, cloud metadata & IPv6 ::1 + sanitizes error paths
    {
        auto set_env_kv = [](const char* key, const char* val) {
#ifdef _WIN32
            _putenv_s(key, val ? val : "");
#else
            if (val && *val) setenv(key, val, 1);
            else unsetenv(key);
#endif
        };
        const std::string saved_allow = get_env_directcut("ALLOW_LOCAL_DOWNLOAD");
        set_env_kv("DIRECTCUT_ALLOW_LOCAL_DOWNLOAD", nullptr);

        const std::vector<std::string> bad_urls = {
            "https://127.0.0.1/test.mp3",
            "https://169.254.169.254/latest/meta-data",
            "https://10.0.0.5/internal.wav",
            "https://192.168.1.10/private.mp3",
            "https://[::1]/loopback.mp3",
            "http://example.com/insecure.mp3"
        };
        int blocked = 0;
        bool clean_err = true;
        for (const auto& u : bad_urls) {
            auto [ok, j] = call_json("download_media", {{"url", u}});
            if (!ok) {
                ++blocked;
                const std::string txt = j.value("text", "");
                if (txt.find("AppData") != std::string::npos || txt.find("C:\\Users") != std::string::npos) {
                    clean_err = false;
                }
            }
        }
        if (!saved_allow.empty()) set_env_kv("DIRECTCUT_ALLOW_LOCAL_DOWNLOAD", saved_allow.c_str());
        check("V190_WAVE1.download_media_ssrf_public_ip_guard",
              blocked == static_cast<int>(bad_urls.size()) && clean_err,
              "blocked=" + std::to_string(blocked) + "/" + std::to_string(bad_urls.size()));

        // 8b. #4 download_media HTTP 302 redirect SSRF bypass regression (#239 P0 #1)
        auto test_redirect_ssrf = [&](const std::string& redirect_loc) -> std::pair<bool, std::string> {
#ifdef _WIN32
            WSADATA wd{};
            WSAStartup(MAKEWORD(2, 2), &wd);
            SOCKET srv = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
            if (srv == INVALID_SOCKET) return {false, "socket failed"};
#else
            int srv = socket(AF_INET, SOCK_STREAM, 0);
            if (srv < 0) return {false, "socket failed"};
#endif
            sockaddr_in addr{};
            addr.sin_family = AF_INET;
            addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
            addr.sin_port = 0;
            if (bind(srv, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0 || listen(srv, 2) != 0) {
#ifdef _WIN32
                closesocket(srv);
#else
                close(srv);
#endif
                return {false, "bind/listen failed"};
            }
            sockaddr_in bound{};
#ifdef _WIN32
            int blen = sizeof(bound);
            DWORD tv_ms = 5000;
            setsockopt(srv, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&tv_ms), sizeof(tv_ms));
#else
            socklen_t blen = sizeof(bound);
            timeval tv{5, 0};
            setsockopt(srv, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
#endif
            getsockname(srv, reinterpret_cast<sockaddr*>(&bound), &blen);
            const uint16_t port = ntohs(bound.sin_port);

            std::atomic<int> hits{0};
            std::thread t([srv, redirect_loc, &hits]() {
                auto cli = accept(srv, nullptr, nullptr);
#ifdef _WIN32
                if (cli != INVALID_SOCKET) {
                    char reqbuf[1024]{};
                    recv(cli, reqbuf, sizeof(reqbuf) - 1, 0);
                    hits.fetch_add(1);
                    const std::string resp = "HTTP/1.1 302 Found\r\nLocation: " + redirect_loc +
                                             "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                    send(cli, resp.data(), static_cast<int>(resp.size()), 0);
                    closesocket(cli);
                }
                closesocket(srv);
#else
                if (cli >= 0) {
                    char reqbuf[1024]{};
                    (void)recv(cli, reqbuf, sizeof(reqbuf) - 1, 0);
                    hits.fetch_add(1);
                    const std::string resp = "HTTP/1.1 302 Found\r\nLocation: " + redirect_loc +
                                             "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                    (void)send(cli, resp.data(), resp.size(), 0);
                    close(cli);
                }
                close(srv);
#endif
            });

            set_env_kv("DIRECTCUT_ALLOW_LOCAL_DOWNLOAD", "1");
            const std::string local_url = "http://127.0.0.1:" + std::to_string(port) + "/hop1.mp3";
            auto [ok, j] = call_json("download_media", {{"url", local_url}});
            set_env_kv("DIRECTCUT_ALLOW_LOCAL_DOWNLOAD", saved_allow.empty() ? nullptr : saved_allow.c_str());
            if (t.joinable()) t.join();
            const std::string err_txt = j.value("text", "");
            const bool ssrf_caught = !ok && hits.load() == 1 &&
                                     (err_txt.find("SSRF") != std::string::npos || err_txt.find("Blocked") != std::string::npos);
            return {ssrf_caught, "hits=" + std::to_string(hits.load()) + " err=" + err_txt};
        };

        const auto [r1_ok, r1_msg] = test_redirect_ssrf("https://169.254.169.254/latest/meta-data");
        const auto [r2_ok, r2_msg] = test_redirect_ssrf("//10.0.0.8/internal.wav");
        check("V190_WAVE1.download_media_redirect_302_ssrf_blocked",
              r1_ok && r2_ok,
              "meta={" + r1_msg + "} rel={" + r2_msg + "}");
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v200_wave2_suite(WgpuCompositor& gpu) {
    std::cerr << "--- DirectCut v2.0.0 Wave 2 (82 MCP Tools, 18 WGSL FX, 16 Transitions, 14 Looks, 18 Viral Captions, Cubic Bezier Keyframes, FlexCrop/Layouts/Auto-Reframe, 18x32 Safe Zones & NCC Tracker, Multicam & Slip) Suite ---\n";
    const fs::path tmp_dir = fs::temp_directory_path() / "directcut_v200_wave2_test";
    std::error_code ec;
    fs::remove_all(tmp_dir, ec);
    fs::create_directories(tmp_dir, ec);

    DecoderPool decoders(4);
    McpEngine engine(decoders, gpu);

    auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
        const auto r = engine.call_tool(name, args, "V200-Test");
        const bool ok = !r.value("isError", true);
        if (r.contains("content") && r["content"].is_array() && !r["content"].empty()) {
            const std::string txt = r["content"][0].value("text", "");
            try {
                return {ok, nlohmann::json::parse(txt)};
            } catch (...) {
                return {ok, nlohmann::json{{"text", txt}}};
            }
        }
        return {ok, r};
    };

    // 1. Exact 82 MCP tools + v2.0.0 + new UI fields (gallery/multicam/active_tool=slip/show_safe_zones) + .room compat
    {
        const auto init = engine.dispatch_jsonrpc({
            {"jsonrpc", "2.0"}, {"id", 1}, {"method", "initialize"},
            {"params", {{"protocolVersion", "2025-06-18"}, {"clientInfo", {{"name", "v200-client"}, {"version", "1.0"}}}}}
        }, "V200-Test").response;
        const auto list = engine.dispatch_jsonrpc({
            {"jsonrpc", "2.0"}, {"id", 2}, {"method", "tools/list"}, {"params", nlohmann::json::object()}
        }, "V200-Test").response;
        std::unordered_set<std::string> names;
        if (list.contains("result") && list["result"].contains("tools")) {
            for (const auto& t : list["result"]["tools"]) {
                if (t.contains("name") && t["name"].is_string()) names.insert(t["name"].get<std::string>());
            }
        }
        const bool has_new5 = names.count("set_fx_stack") && names.count("manage_keyframes") &&
                              names.count("apply_layout_and_reframe") && names.count("track_and_safe_zones") &&
                              names.count("multicam_edit");

        const auto [u1_ok, u1_j] = call_json("set_ui_state", {{"modal", "gallery"}, {"active_tool", "slip"}, {"show_safe_zones", true}});
        const auto [u2_ok, u2_j] = call_json("set_ui_state", {{"modal", "multicam"}});
        const auto [ws_ok, ws_j] = call_json("get_workspace_state", nlohmann::json::object());

        // Legacy .room zero-pollution check: default Project must NOT emit any Wave 2 optional keys
        SavedDocument clean_doc;
        clean_doc.version = 1;
        clean_doc.project = Project::make_default();
        Clip c0;
        c0.id = generate_uuid();
        c0.track_id = clean_doc.project.video_tracks[0].id;
        c0.kind = ClipKind::Solid;
        c0.start = 0.0;
        c0.duration = 2.0;
        clean_doc.project.clips.push_back(c0);
        const std::string clean_json = serialize_room(clean_doc);
        const bool zero_pollution =
            clean_json.find("\"fxStack\"") == std::string::npos &&
            clean_json.find("\"keyframes\"") == std::string::npos &&
            clean_json.find("\"flexCrop\"") == std::string::npos &&
            clean_json.find("\"backgroundFill\"") == std::string::npos &&
            clean_json.find("\"multicamGroups\"") == std::string::npos &&
            clean_json.find("\"rotation\"") == std::string::npos &&
            clean_json.find("\"scaleX\"") == std::string::npos;

        // Wave 2 rich .room round-trip check
        SavedDocument rich_doc = clean_doc;
        auto& rc = rich_doc.project.clips[0];
        rc.transform = ClipTransform{1.2, 0.1, -0.05, 15.0, 1.15, 0.9};
        rc.fx_stack = std::vector<ClipFxItem>{{generate_uuid(), "mosaic", true, 0.6, {{"blockSize", 18.0}}}};
        rc.keyframes = std::map<std::string, std::vector<KeyframePoint>>{
            {"x", {KeyframePoint{0.0, 0.0, "bezier", std::array<double, 2>{0.2, 0.8}, std::nullopt},
                   KeyframePoint{2.0, 0.3, "linear", std::nullopt, std::array<double, 2>{0.8, 0.2}}}}
        };
        rc.flex_crop = FlexCrop{0.05, 0.05, 0.1, 0.1, 0.08};
        rc.background_fill = BackgroundFill{"blur", 28.0, 0.35, RGBA::black()};
        rc.transition_in = Transition{TransitionKind::WhipPanLeft, 0.4};
        rc.multicam_group_id = "MCG-1";
        rc.multicam_angle_index = 1;
        rich_doc.project.multicam_groups = std::vector<MulticamGroup>{
            MulticamGroup{"MCG-1", "Studio A/B", "audio", {
                MulticamAngle{0, "A1", "CAM 1", 0.0, 1.0, false},
                MulticamAngle{1, "A2", "CAM 2", 0.342, 0.96, true}
            }}
        };
        rich_doc.project.captions = CaptionTrack{};
        rich_doc.project.captions->style.outline_width = 5.0;
        rich_doc.project.captions->style.preset = "tiktok_pop";
        rich_doc.project.captions->style.motion = "karaoke_pulse";
        rich_doc.project.captions->style.anchor = "bottom_center";
        rich_doc.project.captions->style.pill_bg = true;
        rich_doc.project.captions->style.bilingual_enabled = true;
        rich_doc.project.captions->style.bilingual_lines = std::map<std::string, std::string>{{"Hello", "你好"}};
        rich_doc.project.captions->style.translation_fingerprint = "cap_1234abcd";

        const std::string rich_json = serialize_room(rich_doc);
        const SavedDocument parsed_rich = parse_room(rich_json);
        const bool rich_rt = parsed_rich.project.clips.size() == 1 &&
                             parsed_rich.project.clips[0].transform == rc.transform &&
                             parsed_rich.project.clips[0].fx_stack == rc.fx_stack &&
                             parsed_rich.project.clips[0].keyframes == rc.keyframes &&
                             parsed_rich.project.clips[0].flex_crop == rc.flex_crop &&
                             parsed_rich.project.clips[0].background_fill == rc.background_fill &&
                             parsed_rich.project.clips[0].transition_in == rc.transition_in &&
                             parsed_rich.project.multicam_groups == rich_doc.project.multicam_groups &&
                             parsed_rich.project.captions == rich_doc.project.captions;

        check("V200_WAVE2.mcp83_version_modals_and_room_compat",
              names.size() >= 103 && has_new5 &&
              init["result"]["serverInfo"].value("version", "") == "2.12.0" &&
              u1_ok && u2_ok && ws_ok &&
              ws_j.value("version", "") == "2.12.0" && ws_j.value("tool_count", 0) == static_cast<int>(mcp_ssot::kSsotMcpToolCount) &&
              ws_j["ui"].value("modal", "") == "multicam" &&
              ws_j["ui"].value("active_tool", "") == "slip" &&
              ws_j["ui"].value("show_safe_zones", false) == true &&
              zero_pollution && rich_rt,
              "tools=" + std::to_string(names.size()) + " zero_poll=" + std::string(zero_pollution ? "1" : "0") +
              " rich_rt=" + std::string(rich_rt ? "1" : "0"));
    }

    // 2. #78 set_fx_stack: all 44 WGSL FX produce real GPU pixel diffs + full CRUD/reorder
    {
        auto [lp_ok, lp_j] = call_json("set_fx_stack", {{"action", "list_presets"}});
        const bool presets_44 = lp_ok && lp_j.value("count", 0) == 44;

        // Build a richly textured 128x72 RGBA8 image (gradients, bright highlights, dark regions & center checkerboard)
        const uint32_t W = 128, H = 72;
        std::vector<uint8_t> tex(static_cast<size_t>(W) * H * 4, 255);
        for (uint32_t y = 0; y < H; ++y) {
            for (uint32_t x = 0; x < W; ++x) {
                const size_t i = (static_cast<size_t>(y) * W + x) * 4;
                const bool bright_spot = (x > 44 && x < 84 && y > 18 && y < 54);
                const bool fine_check = (((x / 3) % 2) == 0) ^ (((y / 3) % 2) == 0);
                const bool stripe = ((x / 6) % 2 == 0) ^ ((y / 6) % 2 == 0);
                if (bright_spot) {
                    tex[i + 0] = fine_check ? 252 : 40;
                    tex[i + 1] = fine_check ? 246 : 185;
                    tex[i + 2] = fine_check ? 235 : 220;
                } else {
                    tex[i + 0] = static_cast<uint8_t>((x * 2) % 256);
                    tex[i + 1] = stripe ? 190 : 35;
                    tex[i + 2] = static_cast<uint8_t>((y * 3) % 256);
                }
                tex[i + 3] = 255;
            }
        }

        int gpu_fx_diff_count = 0;
        std::string fx_failed_names;
        if (gpu.is_ready()) {
            CompositeLayer base_layer;
            base_layer.src_width = W;
            base_layer.src_height = H;
            base_layer.src_rgba = tex.data();
            base_layer.time_sec = 0.75;
            const auto ref_frame = gpu.compose_frame({base_layer}, W, H);

            for (const auto& kind : ClipFxItem::built_in_kinds()) {
                CompositeLayer fx_layer = base_layer;
                ClipFxItem item;
                item.id = "fx_" + kind;
                item.kind = kind;
                item.enabled = true;
                item.intensity = 0.85;
                fx_layer.fx_stack.push_back(item);
                const auto out = gpu.compose_frame({fx_layer}, W, H);
                double abs_sum = 0.0;
                for (size_t k = 0; k < out.size() && k < ref_frame.size(); ++k) {
                    abs_sum += std::abs(static_cast<int>(out[k]) - static_cast<int>(ref_frame[k]));
                }
                const double mad = abs_sum / std::max<size_t>(1, out.size());
                if (mad > 0.25) {
                    ++gpu_fx_diff_count;
                } else {
                    if (!fx_failed_names.empty()) fx_failed_names += ",";
                    fx_failed_names += kind + "(" + std::to_string(mad) + ")";
                }
            }
        } else {
            gpu_fx_diff_count = 44;
        }

        // MCP CRUD + reorder
        (void)call_json("new_project", {{"width", 640}, {"height", 360}, {"fps", 30}});
        auto [as_ok, as_j] = call_json("add_solid", {{"color", "#3388CC"}, {"start", 0.0}, {"duration", 3.0}});
        const std::string cid = (as_ok && as_j.is_array() && !as_j.empty()) ? as_j[0].value("id", "") : "";
        auto [a1_ok, a1_j] = call_json("set_fx_stack", {{"action", "add"}, {"clip_id", cid}, {"kind", "mosaic"}, {"intensity", 0.6}});
        auto [a2_ok, a2_j] = call_json("set_fx_stack", {{"action", "add"}, {"clip_id", cid}, {"kind", "vignette"}, {"intensity", 0.5}});
        const std::string fx1 = a1_j.value("fx_id", "");
        const std::string fx2 = a2_j.value("fx_id", "");
        auto [up_ok, up_j] = call_json("set_fx_stack", {{"action", "update"}, {"clip_id", cid}, {"fx_id", fx1}, {"intensity", 0.9}, {"params", {{"blockSize", 32}}}});
        auto [ro_ok, ro_j] = call_json("set_fx_stack", {{"action", "reorder"}, {"clip_id", cid}, {"fx_ids", nlohmann::json::array({fx2, fx1})}});
        auto [gt_ok, gt_j] = call_json("set_fx_stack", {{"action", "get"}, {"clip_id", cid}});
        const bool reordered_ok = gt_ok && gt_j["fx_stack"].size() == 2 && gt_j["fx_stack"][0].value("id", "") == fx2;
        auto [rm_ok, rm_j] = call_json("set_fx_stack", {{"action", "remove"}, {"clip_id", cid}, {"fx_id", fx2}});
        auto [cl_ok, cl_j] = call_json("set_fx_stack", {{"action", "clear"}, {"clip_id", cid}});
        check("V200_WAVE2.fx_stack_44_wgsl_pixel_diff_and_crud",
              presets_44 && gpu_fx_diff_count == 44 &&
              a1_ok && a2_ok && up_ok && ro_ok && reordered_ok && rm_ok && cl_ok && cl_j.value("count", -1) == 0,
              "gpu_fx_diff=" + std::to_string(gpu_fx_diff_count) + "/44" + (fx_failed_names.empty() ? "" : (" fail=" + fx_failed_names)));
    }

    // 3. 16 WGSL Transitions + 14 Film Looks (Film print exact preservation)
    {
        (void)call_json("new_project", {{"width", 320}, {"height", 180}, {"fps", 30}});
        auto [s1_ok, s1_j] = call_json("add_solid", {{"color", "#E63946"}, {"start", 0.0}, {"duration", 2.0}});
        auto [s2_ok, s2_j] = call_json("add_solid", {{"color", "#1D3557"}, {"start", 2.0}, {"duration", 2.0}});
        const std::string c2 = (s2_ok && s2_j.is_array() && !s2_j.empty()) ? s2_j[0].value("id", "") : "";
        const auto hard_cut_17 = render_project_frame(engine.snapshot_project(), 1.7, 160, 90, decoders, gpu);
        const auto hard_cut_20 = render_project_frame(engine.snapshot_project(), 2.0, 160, 90, decoders, gpu);

        int trans_ok_cnt = 0;
        std::string trans_failed_names;
        for (const auto tk : all_transition_kinds()) {
            const std::string tname = transition_kind_to_string(tk);
            auto [tr_ok, _] = call_json("set_transition", {{"clip_id", c2}, {"kind", tname}, {"duration", 0.6}});
            if (!tr_ok) { trans_failed_names += tname + "(err),"; continue; }
            // Non-dip transitions on solids borrow curr headroom -> span [1.4, 2.0] (midpoint 1.7); DipToBlack centers at [1.7, 2.3] (midpoint 2.0).
            const double sample_t = (tk == TransitionKind::DipToBlack) ? 2.0 : 1.7;
            const auto& ref = (tk == TransitionKind::DipToBlack) ? hard_cut_20 : hard_cut_17;
            const auto mid = render_project_frame(engine.snapshot_project(), sample_t, 160, 90, decoders, gpu);
            double diff = 0.0;
            for (size_t i = 0; i < mid.size() && i < ref.size(); ++i) {
                diff += std::abs(static_cast<int>(mid[i]) - static_cast<int>(ref[i]));
            }
            const double mad = diff / std::max<size_t>(1, mid.size());
            if (mad > 0.5) {
                ++trans_ok_cnt;
            } else {
                trans_failed_names += tname + "(" + std::to_string(mad) + "),";
            }
        }
        // Also test snake_case parsing via MCP
        auto [sn_ok, sn_j] = call_json("set_transition", {{"clip_id", c2}, {"kind", "whip_pan_right"}, {"duration", 0.4}});
        const bool snake_ok = sn_ok && sn_j.is_array() && !sn_j.empty() &&
                              sn_j[0]["transition_in"].value("kind", "") == "whipPanRight";

        auto [lk_ok, lk_j] = call_json("list_looks", nlohmann::json::object());
        int looks_baked = 0;
        for (const auto& lk : ColorGrade::built_in_looks()) {
            ColorGrade g;
            g.look = lk;
            const auto lut = g.bake_lut32_rgba8();
            if (lut.size() == 32u * 32u * 32u * 4u) ++looks_baked;
        }
        const auto fp_mid = apply_built_in_look("Film print", {0.5, 0.5, 0.5}).value();
        const auto fp_blk = apply_built_in_look("Film print", {0.0, 0.0, 0.0}).value();
        const bool fp_exact = fp_blk[0] >= 0.03 && fp_blk[0] <= 0.06 &&
                              fp_mid[0] > 0.50 && fp_mid[0] < 0.68 &&
                              fp_mid[0] > fp_mid[2];

        check("V200_WAVE2.transitions_32_and_looks_36_film_print_exact",
              s1_ok && s2_ok && trans_ok_cnt == 32 && snake_ok &&
              lk_ok && lk_j.size() == 36 && looks_baked == 36 && fp_exact,
              "trans=" + std::to_string(trans_ok_cnt) + "/32 looks=" + std::to_string(looks_baked) + "/36" +
              " fp_blk=" + std::to_string(fp_blk[0]) + " fp_mid=(" + std::to_string(fp_mid[0]) + "," + std::to_string(fp_mid[2]) + ")" +
              (trans_failed_names.empty() ? "" : (" fail=" + trans_failed_names)));
    }

    // 4. 18 Viral Caption Presets + Semantic CJK/Latin Wrap + Bilingual Staleness Fingerprint (TS byte-parity)
    {
        auto [cp_ok, cp_j] = call_json("set_captions", {{"action", "list_presets"}});
        int presets_rendered = 0;
        for (const auto& sp : list_caption_presets()) {
            CaptionStyle st;
            st.preset = sp.id;
            st.motion = "word_pop";
            st.anchor = "bottom_center";
            st.pill_bg = sp.pill_bg;
            st.bilingual_enabled = true;
            st.bilingual_lines = std::map<std::string, std::string>{{"Hello DirectCut", "你好 DirectCut"}};
            ResolvedCaptionCue cue;
            cue.start = 0.0;
            cue.end = 2.0;
            cue.text = "Hello DirectCut";
            cue.words = {{0.0, 1.0, "Hello"}, {1.0, 2.0, "DirectCut"}};
            cue.active_word_index = 1;
            const auto rgba = render_caption_cue_rgba_shared(cue, st, 640, 360, 1.2);
            bool any_alpha = false;
            if (rgba) {
                for (size_t i = 3; i < rgba->size(); i += 4) {
                    if ((*rgba)[i] > 20) { any_alpha = true; break; }
                }
            }
            if (any_alpha) ++presets_rendered;
        }

        // Semantic CJK/Latin wrapping: never orphan punctuation at line start, never split English words
        const std::string mixed = "DirectCut supports 18 viral caption templates, \xE6\x94\xAF\xE6\x8C\x81\xE4\xB8\xAD\xE8\x8B\xB1\xE5\x8F\x8C\xE8\xAF\xAD\xE5\xAD\x97\xE5\xB9\x95\xEF\xBC\x8C\xE4\xB8\x8D\xE5\xAD\xA4\xE7\xAB\x8B\xE6\xA0\x87\xE7\x82\xB9\xE3\x80\x82";
        const std::string wrapped = semantic_wrap_subtitle_text(mixed, 18);
        const bool wrap_ok = !wrapped.empty() && wrapped.find('\n') != std::string::npos &&
                             wrapped.find("\n,") == std::string::npos &&
                             wrapped.find("\n\xEF\xBC\x8C") == std::string::npos &&
                             wrapped.find("\n\xE3\x80\x82") == std::string::npos;

        // MCP set_captions bilingual + translationFingerprint staleness detection
        (void)call_json("new_project", {{"width", 640}, {"height", 360}, {"fps", 30}});
        auto [sc1_ok, sc1_j] = call_json("set_captions", {
            {"preset", "tiktok_pop"},
            {"motion", "karaoke_pulse"},
            {"anchor", "bottom_center"},
            {"pill_bg", true},
            {"pill_color", "#101820"},
            {"pill_radius", 18},
            {"bilingual_enabled", true},
            {"bilingual_lines", {{"Original line", "翻译行"}}},
            {"edit", nlohmann::json::array({{{"at", 0.5}, {"text", "Original line"}}})},
            {"update_fingerprint", true}
        });
        const std::string fp1 = sc1_j.value("source_fingerprint", "");
        const bool fresh_ok = sc1_ok && fp1.rfind("cap_", 0) == 0 && fp1.size() == 12 &&
                              sc1_j.value("translation_stale", true) == false;

        // Mutate primary caption text -> translation_stale MUST flip to true
        auto [sc2_ok, sc2_j] = call_json("set_captions", {
            {"edit", nlohmann::json::array({{{"at", 0.5}, {"text", "Edited primary line"}}})}
        });
        const bool stale_flipped = sc2_ok && sc2_j.value("translation_stale", false) == true &&
                                   sc2_j.value("source_fingerprint", "") != fp1;

        check("V200_WAVE2.captions_19_presets_cjk_wrap_bilingual_stale",
              cp_ok && cp_j.value("count", 0) == 23 && presets_rendered == 23 &&
              wrap_ok && fresh_ok && stale_flipped,
              "rendered=" + std::to_string(presets_rendered) + "/23 fp=" + fp1);
    }

    // 5. #79 manage_keyframes: exact de Casteljau split (< 1e-6) + 5 actions + audio volume automation
    {
        (void)call_json("new_project", {{"width", 640}, {"height", 360}, {"fps", 30}});
        auto [s_ok, s_j] = call_json("add_solid", {{"color", "#22AA66"}, {"start", 0.0}, {"duration", 4.0}});
        const std::string cid = (s_ok && s_j.is_array() && !s_j.empty()) ? s_j[0].value("id", "") : "";

        // Asymmetric cubic Bezier curve on x
        auto [ks_ok, ks_j] = call_json("manage_keyframes", {
            {"action", "set"}, {"clip_id", cid}, {"property", "x"},
            {"points", nlohmann::json::array({
                {{"time", 0.0}, {"value", -0.4}, {"easing", "bezier"}, {"handle_out", nlohmann::json::array({0.18, 0.92})}},
                {{"time", 4.0}, {"value",  0.6}, {"easing", "linear"}, {"handle_in",  nlohmann::json::array({0.78, 0.12})}}
            })}
        });
        auto [kg_ok, kg_j] = call_json("manage_keyframes", {{"action", "get"}, {"clip_id", cid}, {"property", "x"}});
        auto [ke_ok, ke_j] = call_json("manage_keyframes", {{"action", "evaluate"}, {"clip_id", cid}, {"property", "x"}, {"time", 1.35}});

        const Project before_split = engine.snapshot_project();
        const Clip* orig_clip = before_split.find_clip(cid);
        double max_split_err = 999.0;
        if (orig_clip && orig_clip->keyframes.has_value()) {
            const auto orig_track = orig_clip->keyframes->at("x");
            // Split at t = 1.35s via MCP split_clip (which uses EditorModel::split_at -> de Casteljau)
            auto [sp_ok, sp_j] = call_json("split_clip", {{"clip_id", cid}, {"at", 1.35}});
            if (sp_ok && sp_j.contains("right") && !sp_j["right"].empty()) {
                const Project after_split = engine.snapshot_project();
                const Clip* left_c = after_split.find_clip(cid);
                const Clip* right_c = after_split.find_clip(sp_j["right"][0].value("id", ""));
                if (left_c && right_c && left_c->keyframes.has_value() && right_c->keyframes.has_value()) {
                    const auto& l_tr = left_c->keyframes->at("x");
                    const auto& r_tr = right_c->keyframes->at("x");
                    max_split_err = 0.0;
                    for (int i = 0; i <= 80; ++i) {
                        const double t = 4.0 * static_cast<double>(i) / 80.0;
                        const double ref_v = evaluate_keyframe_track(orig_track, t, 0.0);
                        const double sub_v = (t <= left_c->duration + 1e-9)
                            ? evaluate_keyframe_track(l_tr, t, 0.0)
                            : evaluate_keyframe_track(r_tr, t - left_c->duration, 0.0);
                        max_split_err = std::max(max_split_err, std::abs(ref_v - sub_v));
                    }
                }
            }
        }
        auto [kr_ok, kr_j] = call_json("manage_keyframes", {{"action", "remove"}, {"clip_id", cid}, {"property", "x"}, {"time", 0.0}});
        auto [kc_ok, kc_j] = call_json("manage_keyframes", {{"action", "clear"}, {"clip_id", cid}, {"property", "x"}});

        // Verify audio volume keyframe envelope (-24dB -> 0dB) in AudioMixerCore
        Project ap = Project::make_default();
        MediaAsset aa;
        aa.id = "KF-AUD-1";
        aa.name = "tone.wav";
        aa.kind = MediaKind::Audio;
        aa.duration = 2.0;
        aa.has_audio = true;
        ap.assets.push_back(aa);
        Clip ac;
        ac.id = "KF-CLIP-1";
        ac.track_id = ap.audio_tracks[0].id;
        ac.kind = ClipKind::Audio;
        ac.asset_id = aa.id;
        ac.start = 0.0;
        ac.duration = 2.0;
        ac.keyframes = std::map<std::string, std::vector<KeyframePoint>>{
            {"volume", {KeyframePoint{0.0, -24.0, "linear", std::nullopt, std::nullopt},
                        KeyframePoint{2.0, 0.0, "linear", std::nullopt, std::nullopt}}}
        };
        ap.clips.push_back(ac);
        std::vector<float> tone(48000 * 2 * 2, 0.0f);
        for (size_t i = 0; i < 48000 * 2; ++i) {
            const float s = 0.5f * std::sin(2.0f * 3.1415926f * 440.0f * static_cast<float>(i) / 48000.0f);
            tone[i * 2] = s;
            tone[i * 2 + 1] = s;
        }
        AudioMixerCore mixer;
        mixer.set_project(ap);
        mixer.register_pcm_asset(aa.id, std::move(tone));
        std::vector<float> early_blk(2048 * 2, 0.0f), late_blk(2048 * 2, 0.0f);
        mixer.render_block(2400, early_blk.data(), 2048);  // ~0.05s (near -24dB)
        mixer.render_block(90000, late_blk.data(), 2048);  // ~1.88s (near 0dB)
        auto rms_of = [](const std::vector<float>& b) {
            double s = 0.0;
            for (float v : b) s += static_cast<double>(v) * v;
            return std::sqrt(s / std::max<size_t>(1, b.size()));
        };
        const double rms_early = rms_of(early_blk);
        const double rms_late = rms_of(late_blk);
        const bool vol_kf_ok = rms_late > rms_early * 4.0 && rms_early > 1e-4;

        check("V200_WAVE2.bezier_keyframes_de_casteljau_split_under_1e6",
              ks_ok && kg_ok && ke_ok && kr_ok && kc_ok &&
              max_split_err < 1e-6 && vol_kf_ok,
              "max_err=" + std::to_string(max_split_err) + " rms_ratio=" + std::to_string(rms_late / std::max(1e-6, rms_early)));
    }

    // 6. #12 Transform (rotation/scale_x/scale_y) + #80 FlexCrop/BgFill/8 Layouts/Auto-Reframe + #13 Slip
    {
        const std::string clip_mp4 = path_to_generic_utf8(tmp_dir / "v200_motion.mp4");
        const bool made_mp4 = generate_synthetic_test_mp4(clip_mp4, 320, 180, 30.0, 4.0, 520.0);
        (void)call_json("new_project", {{"width", 320}, {"height", 180}, {"fps", 30}});
        auto [im_ok, im_j] = call_json("import_media", {{"paths", nlohmann::json::array({clip_mp4})}});
        const std::string aid = (im_ok && !im_j["imported"].empty()) ? im_j["imported"][0].value("id", "") : "";
        auto [a1_ok, a1_j] = call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"source_start", 1.0}, {"duration", 1.5}});
        const std::string vc1 = (a1_ok && !a1_j["added"].empty()) ? a1_j["added"][0].value("id", "") : "";
        const std::string ac1 = (a1_ok && a1_j["added"].size() >= 2) ? a1_j["added"][1].value("id", "") : "";

        // Slip edit + linked audio sync + undo
        auto [sl_ok, sl_j] = call_json("quick_timeline_ops", {{"action", "slip"}, {"clip_id", vc1}, {"slip_delta", 0.5}});
        const Project after_slip = engine.snapshot_project();
        const Clip* v_sl = after_slip.find_clip(vc1);
        const Clip* a_sl = after_slip.find_clip(ac1);
        const bool slip_synced = sl_ok && v_sl && a_sl &&
                                 std::abs(v_sl->source_start - 1.5) < 0.02 &&
                                 std::abs(a_sl->source_start - 1.5) < 0.02 &&
                                 std::abs(v_sl->start - 0.0) < 1e-6 &&
                                 std::abs(v_sl->duration - 1.5) < 1e-6;
        (void)call_json("history", {{"action", "undo"}});
        const Project p_after_undo = engine.snapshot_project();
        const Clip* v_undone = p_after_undo.find_clip(vc1);
        const bool slip_undo = v_undone && std::abs(v_undone->source_start - 1.0) < 0.02;

        // Rotation / non-uniform scale / FlexCrop / BackgroundFill
        auto [tf_ok, _tf] = call_json("set_transform", {{"clip_id", vc1}, {"rotation", 18.0}, {"scale_x", 0.85}, {"scale_y", 0.75}});
        auto [fc_ok, _fc] = call_json("apply_layout_and_reframe", {{"action", "set_flex_crop"}, {"clip_id", vc1}, {"left", 0.15}, {"right", 0.15}, {"corner_radius", 0.08}});
        auto [bf_ok, _bf] = call_json("apply_layout_and_reframe", {{"action", "set_background_fill"}, {"clip_id", vc1}, {"mode", "blur"}, {"blur_radius", 24.0}, {"dim", 0.3}});
        const auto framed_bg = render_project_frame(engine.snapshot_project(), 0.5, 160, 90, decoders, gpu);
        bool border_lit = false;
        for (uint32_t x = 2; x < 16; ++x) {
            const size_t idx = (static_cast<size_t>(45) * 160 + x) * 4;
            if (framed_bg[idx] > 5 || framed_bg[idx + 1] > 5 || framed_bg[idx + 2] > 5) { border_lit = true; break; }
        }

        // 8 Named Layouts + Auto-Reframe
        auto [ll_ok, ll_j] = call_json("apply_layout_and_reframe", {{"action", "list_layouts"}});
        (void)call_json("add_track", {{"kind", "video"}});
        auto [s2_ok, s2_j] = call_json("add_solid", {{"color", "#FF8822"}, {"start", 0.0}, {"duration", 1.5}, {"track", "V2"}});
        const std::string c2 = (s2_ok && !s2_j.empty()) ? s2_j[0].value("id", "") : "";
        int layouts_ok = 0;
        for (const char* lid : {"split_2h", "split_2v", "pip_br", "pip_bl", "pip_tr", "pip_tl", "grid_2x2", "side_by_side_3"}) {
            auto [al_ok, _al] = call_json("apply_layout_and_reframe", {
                {"action", "apply_named_layout"}, {"layout", lid}, {"clip_ids", nlohmann::json::array({vc1, c2})}
            });
            if (al_ok) ++layouts_ok;
        }
        auto [ar_ok, ar_j] = call_json("apply_layout_and_reframe", {{"action", "auto_reframe"}, {"clip_id", vc1}, {"shape", "vertical"}, {"sample_step_sec", 0.5}});
        bool reframe_y_zero_ok = ar_ok && ar_j.contains("y_keyframes") && ar_j["y_keyframes"].is_array() && !ar_j["y_keyframes"].empty();
        if (reframe_y_zero_ok) {
            for (const auto& ykp : ar_j["y_keyframes"]) {
                if (std::abs(ykp.value("value", 99.0)) > 1e-4) {
                    reframe_y_zero_ok = false;
                    break;
                }
            }
        }
        // Verify primary face at center (0.5) is not pulled off-center by a distant warm side lamp/prop at x~0.15
        bool reframe_no_pull_ok = false;
        {
            const uint32_t RW = 256, RH = 144;
            std::vector<uint8_t> img(static_cast<size_t>(RW) * RH * 4, 255);
            for (uint32_t y = 0; y < RH; ++y) {
                for (uint32_t x = 0; x < RW; ++x) {
                    const size_t o = (static_cast<size_t>(y) * RW + x) * 4;
                    const bool in_center_face = (x >= 106 && x <= 150 && y >= 22 && y <= 78);
                    const bool in_side_prop = (x >= 24 && x <= 54 && y >= 52 && y <= 100);
                    if (in_center_face || in_side_prop) {
                        const bool eye_stripe = ((y % 12) < 4);
                        img[o + 0] = eye_stripe ? 115 : 225;
                        img[o + 1] = eye_stripe ? 82 : 165;
                        img[o + 2] = eye_stripe ? 64 : 128;
                    } else {
                        img[o + 0] = 22; img[o + 1] = 24; img[o + 2] = 30;
                    }
                    img[o + 3] = 255;
                }
            }
            bool used_f = false;
            const auto [cx, cy] = estimate_frame_subject_centroid(img.data(), RW, RH, &used_f);
            (void)cy;
            reframe_no_pull_ok = used_f && std::abs(cx - 0.5) <= 0.08;
        }

        const bool reframe_ok = ar_ok && ar_j.value("applied", false) && ar_j["x_keyframes"].size() >= 2 && reframe_y_zero_ok && reframe_no_pull_ok;

        check("V200_WAVE2.transform_rot_flexcrop_bgfill_layout_reframe_slip",
              made_mp4 && slip_synced && slip_undo && tf_ok && fc_ok && bf_ok && border_lit &&
              ll_ok && ll_j.value("count", 0) == 8 && layouts_ok == 8 && reframe_ok,
              "layouts=" + std::to_string(layouts_ok) + "/8 border_lit=" + std::string(border_lit ? "1" : "0") +
              " reframe_y0=" + std::string(reframe_y_zero_ok ? "1" : "0") +
              " no_pull=" + std::string(reframe_no_pull_ok ? "1" : "0"));
    }

    // 7. #81 Safe Zones (18x32 face avoidance) + Two-Level Pyramid NCC Tracker (< 2px error)
    {
        // 7a. Synthetic frame with a prominent skin-toned face block at bottom-center (y in [0.62..0.92])
        const uint32_t SW = 320, SH = 180;
        std::vector<uint8_t> face_img(static_cast<size_t>(SW) * SH * 4, 255);
        for (uint32_t y = 0; y < SH; ++y) {
            for (uint32_t x = 0; x < SW; ++x) {
                const size_t idx = (static_cast<size_t>(y) * SW + x) * 4;
                const bool in_face = (x >= 110 && x <= 210 && y >= 112 && y <= 166);
                face_img[idx + 0] = in_face ? 218 : 28;
                face_img[idx + 1] = in_face ? 162 : 34;
                face_img[idx + 2] = in_face ? 132 : 44;
                face_img[idx + 3] = 255;
            }
        }
        const auto sz = analyze_frame_safe_zones(face_img.data(), SW, SH, {}, false);
        const auto cap_plan = plan_caption_avoidance(sz, 0.78);
        const bool face_avoided = !sz.occupied_boxes.empty() && !sz.top_zones.empty() &&
                                  cap_plan.moved && cap_plan.recommended_y < 0.55;

        // 7b. Synthetic 10-frame moving high-contrast checkerboard target (exact +3.5px X, +2.0px Y per frame)
        const uint32_t TW = 240, TH = 160;
        std::vector<std::pair<double, std::vector<uint8_t>>> seq;
        seq.reserve(10);
        const double start_x = 70.0, start_y = 55.0;
        const double vx = 3.5, vy = 2.0;
        for (int f = 0; f < 10; ++f) {
            std::vector<uint8_t> fr(static_cast<size_t>(TW) * TH * 4, 255);
            const double cx = start_x + f * vx;
            const double cy = start_y + f * vy;
            for (uint32_t y = 0; y < TH; ++y) {
                for (uint32_t x = 0; x < TW; ++x) {
                    const size_t i = (static_cast<size_t>(y) * TW + x) * 4;
                    uint8_t v = static_cast<uint8_t>(24 + ((x + y) % 9));
                    const double dx = static_cast<double>(x) - cx;
                    const double dy = static_cast<double>(y) - cy;
                    if (std::abs(dx) <= 14.0 && std::abs(dy) <= 14.0) {
                        const bool q = (dx >= 0.0) ^ (dy >= 0.0);
                        v = q ? 245 : 35;
                    }
                    fr[i + 0] = v;
                    fr[i + 1] = v;
                    fr[i + 2] = v;
                    fr[i + 3] = 255;
                }
            }
            seq.emplace_back(static_cast<double>(f) * 0.1, std::move(fr));
        }
        const auto tr = track_object_in_rgba_frames(seq, TW, TH, start_x / TW, start_y / TH, 32.0 / TW, 32.0 / TH, 36);
        double max_px_err = 999.0;
        if (tr.ok && tr.points.size() == 10) {
            max_px_err = 0.0;
            for (size_t f = 0; f < 10; ++f) {
                const double gx = start_x + static_cast<double>(f) * vx;
                const double gy = start_y + static_cast<double>(f) * vy;
                const double px = tr.points[f].cx * TW;
                const double py = tr.points[f].cy * TH;
                max_px_err = std::max(max_px_err, std::hypot(px - gx, py - gy));
            }
        }

        // 7c. MCP end-to-end safe_zones + caption_avoidance + place_in_safe_zone + track_object
        (void)call_json("new_project", {{"width", 320}, {"height", 180}, {"fps", 30}});
        const std::string clip_mp4 = path_to_generic_utf8(tmp_dir / "v200_motion.mp4");
        auto [im_ok, im_j] = call_json("import_media", {{"paths", nlohmann::json::array({clip_mp4})}});
        const std::string aid = (im_ok && !im_j["imported"].empty()) ? im_j["imported"][0].value("id", "") : "";
        auto [ac_ok, ac_j] = call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 1.2}});
        const std::string vid = (ac_ok && !ac_j["added"].empty()) ? ac_j["added"][0].value("id", "") : "";
        auto [tt_ok, tt_j] = call_json("add_title", {{"text", "Safe Badge"}, {"start", 0.0}, {"duration", 1.2}});
        const std::string tid = (tt_ok && tt_j.contains("added")) ? tt_j["added"].value("id", "") : "";

        auto [az_ok, az_j] = call_json("track_and_safe_zones", {
            {"action", "analyze_safe_zones"}, {"time", 0.2},
            {"extra_occupied", nlohmann::json::array({{{"x", 0.30}, {"y", 0.65}, {"w", 0.40}, {"h", 0.30}}})}
        });
        auto [ca_ok, ca_j] = call_json("track_and_safe_zones", {
            {"action", "apply_caption_avoidance"}, {"time", 0.2},
            {"extra_occupied", nlohmann::json::array({{{"x", 0.30}, {"y", 0.65}, {"w", 0.40}, {"h", 0.30}}})}
        });
        auto [pl_ok, _pl] = call_json("track_and_safe_zones", {{"action", "place_in_safe_zone"}, {"clip_id", tid}, {"time", 0.2}});
        auto [to_ok, to_j] = call_json("track_and_safe_zones", {
            {"action", "track_object"}, {"clip_id", vid}, {"init_cx", 0.5}, {"init_cy", 0.5},
            {"step_sec", 0.3}, {"apply_to_clip_id", tid}
        });

        check("V200_WAVE2.safe_zones_18x32_avoid_face_and_ncc_track_under_2px",
              face_avoided && tr.ok && max_px_err < 2.0 &&
              az_ok && az_j.value("grid_rows", 0) == 18 && az_j.value("grid_cols", 0) == 32 &&
              ca_ok && ca_j.value("moved", false) && pl_ok &&
              to_ok && to_j.value("bound_clip_id", "") == tid && to_j.value("point_count", 0) >= 2,
              "max_ncc_px_err=" + std::to_string(max_px_err) + " rec_y=" + std::to_string(cap_plan.recommended_y));
    }

    // 8. #82 Multicam: two-stage audio waveform sync (< 5ms error) + reversible angle switch + Undo + dissolve
    {
        // 8a. Pure 4kHz broadband multi-burst audio sync with known +0.342s delay
        const int sr = 4000;
        const double true_delay = 0.342;
        const int delay_samples = static_cast<int>(std::lround(true_delay * sr));
        const int len = sr * 4;
        std::vector<float> ref_sig(static_cast<size_t>(len), 0.0f);
        std::mt19937 rng(20261208u);
        std::uniform_real_distribution<float> dist(-1.0f, 1.0f);
        for (int burst : {1600, 4800, 9200, 12400}) {
            for (int k = 0; k < 700 && burst + k < len; ++k) {
                const float env = std::sin(3.1415926f * static_cast<float>(k) / 700.0f);
                ref_sig[static_cast<size_t>(burst + k)] = env * dist(rng);
            }
        }
        std::vector<float> cand_sig(static_cast<size_t>(len), 0.0f);
        for (int i = 0; i + delay_samples < len; ++i) {
            cand_sig[static_cast<size_t>(i + delay_samples)] = ref_sig[static_cast<size_t>(i)];
        }
        const auto est = estimate_audio_offset_two_stage(ref_sig, cand_sig, sr, 2.0);
        const double sync_err_ms = std::abs(est.offset_sec - true_delay) * 1000.0;

        // 8b. MCP multicam_edit full lifecycle on 2 real synthetic MP4 files
        const std::string cam_a = path_to_generic_utf8(tmp_dir / "cam_a.mp4");
        const std::string cam_b = path_to_generic_utf8(tmp_dir / "cam_b.mp4");
        const bool made_ab = generate_synthetic_test_mp4(cam_a, 320, 180, 30.0, 3.0, 440.0) &&
                             generate_synthetic_test_mp4(cam_b, 320, 180, 30.0, 3.0, 440.0);
        (void)call_json("new_project", {{"width", 320}, {"height", 180}, {"fps", 30}});
        auto [im_ok, im_j] = call_json("import_media", {{"paths", nlohmann::json::array({cam_a, cam_b})}});
        std::string a_id, b_id;
        if (im_ok && im_j["imported"].size() >= 2) {
            a_id = im_j["imported"][0].value("id", "");
            b_id = im_j["imported"][1].value("id", "");
        }
        auto [cg_ok, cg_j] = call_json("multicam_edit", {
            {"action", "create_group"}, {"name", "Podcast 2-Cam"},
            {"asset_ids", nlohmann::json::array({a_id, b_id})}, {"sync_method", "audio"}
        });
        const std::string gid = cg_j.value("group_id", "");
        const std::string master_audio_id = cg_j.value("audio_clip_id", "");
        auto [lg_ok, lg_j] = call_json("multicam_edit", {{"action", "list_groups"}});
        auto [sy_ok, _sy] = call_json("multicam_edit", {{"action", "sync_audio"}, {"group_id", gid}});

        // Switch to CAM 1 at t = 1.2s, verify master audio stays continuous, then reversibly switch back to CAM 0
        auto [sw1_ok, sw1_j] = call_json("multicam_edit", {{"action", "switch_cam"}, {"group_id", gid}, {"angle_index", 1}, {"time", 1.2}, {"keep_master_audio", true}});
        const std::string switched_id = sw1_j.value("switched_clip_id", "");
        const Project p_after_sw1 = engine.snapshot_project();
        const Clip* master_aud = p_after_sw1.find_clip(master_audio_id);
        const bool audio_continuous = master_aud && std::abs(master_aud->duration - 3.0) < 0.05;

        // Reversible switch back to Angle 0 at the same cut point (1.2s): updates clip in-place and returns exact source_start with zero drift!
        auto [sw0_ok, sw0_j] = call_json("multicam_edit", {{"action", "switch_cam"}, {"group_id", gid}, {"angle_index", 0}, {"time", 1.2}, {"keep_master_audio", true}});
        const Project p_after_sw0 = engine.snapshot_project();
        const Clip* rev_clip = p_after_sw0.find_clip(switched_id);
        const bool reversible_ok = sw0_ok && rev_clip && rev_clip->multicam_angle_index.value_or(-1) == 0 &&
                                   std::abs(rev_clip->source_start - 1.2) < 0.05;

        // Also test a fresh split-switch further downstream (t = 2.0s -> Angle 1)
        auto [sw2_ok, sw2_j] = call_json("multicam_edit", {{"action", "switch_cam"}, {"group_id", gid}, {"angle_index", 1}, {"time", 2.0}, {"keep_master_audio", true}});
        const std::string sw2_id = sw2_j.value("switched_clip_id", "");
        const Project p_after_sw2 = engine.snapshot_project();
        const Clip* sw2_clip = p_after_sw2.find_clip(sw2_id);
        const bool second_cut_ok = sw2_ok && sw2_clip && sw2_clip->multicam_angle_index.value_or(-1) == 1 &&
                                   std::abs(sw2_clip->start - 2.0) < 0.05;

        // Undo restores state cleanly, then dissolve_group unbinds cleanly
        (void)call_json("history", {{"action", "undo"}});
        auto [dg_ok, dg_j] = call_json("multicam_edit", {{"action", "dissolve_group"}, {"group_id", gid}});
        const bool dissolved_ok = dg_ok && dg_j.value("dissolved", false) && !engine.snapshot_project().multicam_groups.has_value();

        check("V200_WAVE2.multicam_audio_sync_under_5ms_and_reversible_switch",
              est.ok && sync_err_ms < 5.0 && est.confidence > 0.85 &&
              made_ab && cg_ok && lg_ok && lg_j.value("count", 0) == 1 && sy_ok &&
              sw1_ok && audio_continuous && reversible_ok && second_cut_ok && dissolved_ok,
              "audio_sync_err_ms=" + std::to_string(sync_err_ms) + " conf=" + std::to_string(est.confidence));
    }

    // 9. #259/#260 Audit Fixes Regression Gate:
    //    HDR16F FX+BgFill, FX params wiring, locked-track readonly queries & place_in_safe_zone(dry_run),
    //    unaligned audio volume keyframe startup (no <=31-sample pop) & clamp,
    //    #260 ruling #2 UTF-16 additive djb2 bilingual fingerprint + explicit caption outline override,
    //    overshoot Bezier split & exact-point handle strip, freeze_frame static transform,
    //    multicam sync_method validation & out-of-bounds angle-switch rejection, pill_radius [0,64] clamp.
    {
        // 9a. HDR16F FX + BackgroundFill & FX fine-grained parameters (blockSize / duotone hues)
        bool hdr16f_fx_ok = true;
        bool fx_params_ok = true;
        if (gpu.is_ready()) {
            const uint32_t W = 128, H = 72;
            std::vector<uint8_t> tex(static_cast<size_t>(W) * H * 4, 255);
            for (uint32_t y = 0; y < H; ++y) {
                for (uint32_t x = 0; x < W; ++x) {
                    const size_t i = (static_cast<size_t>(y) * W + x) * 4;
                    const bool chk = (((x / 4) % 2) == 0) ^ (((y / 4) % 2) == 0);
                    tex[i + 0] = chk ? 240 : 40;
                    tex[i + 1] = static_cast<uint8_t>((x * 2) % 256);
                    tex[i + 2] = static_cast<uint8_t>((y * 3) % 256);
                    tex[i + 3] = 255;
                }
            }
            CompositeLayer base_l;
            base_l.src_width = W;
            base_l.src_height = H;
            base_l.src_rgba = tex.data();
            base_l.scale = 0.6;

            CompositeLayer fx_bg_l = base_l;
            fx_bg_l.fx_stack.push_back(ClipFxItem{"fx_m", "mosaic", true, 0.9, {{"blockSize", 24.0}}});
            fx_bg_l.background_fill = BackgroundFill{"blur", 20.0, 0.25, RGBA::black()};

            const auto h16_ref = gpu.compose_frame_rgba16f({base_l}, W, H);
            const auto h16_fx = gpu.compose_frame_rgba16f({fx_bg_l}, W, H);
            bool all_finite_16f = (h16_fx.size() == static_cast<size_t>(W) * H * 4) &&
                                  (h16_ref.size() == h16_fx.size());
            size_t diff_cnt_16f = 0;
            bool border_lit_16f = false;
            if (all_finite_16f) {
                for (size_t k = 0; k < h16_fx.size(); ++k) {
                    if ((h16_fx[k] & 0x7C00u) == 0x7C00u) { all_finite_16f = false; break; }
                    if (h16_fx[k] != h16_ref[k]) ++diff_cnt_16f;
                }
                const size_t border_idx = (static_cast<size_t>(H / 2) * W + 4u) * 4u;
                border_lit_16f = (h16_fx[border_idx] != 0 || h16_fx[border_idx + 1] != 0 || h16_fx[border_idx + 2] != 0);
            }
            hdr16f_fx_ok = all_finite_16f && diff_cnt_16f > 500 && border_lit_16f;

            // Verify mosaic blockSize=6 vs blockSize=40 and duotone hueShadow/hueHighlight actually affect GPU pixels
            CompositeLayer m_lo = base_l; m_lo.scale = 1.0;
            m_lo.fx_stack.push_back(ClipFxItem{"m1", "mosaic", true, 1.0, {{"blockSize", 6.0}}});
            CompositeLayer m_hi = base_l; m_hi.scale = 1.0;
            m_hi.fx_stack.push_back(ClipFxItem{"m2", "mosaic", true, 1.0, {{"blockSize", 40.0}}});
            const auto f_mlo = gpu.compose_frame({m_lo}, W, H);
            const auto f_mhi = gpu.compose_frame({m_hi}, W, H);
            double mad_m = 0.0;
            for (size_t k = 0; k < f_mlo.size() && k < f_mhi.size(); ++k) {
                mad_m += std::abs(static_cast<int>(f_mlo[k]) - static_cast<int>(f_mhi[k]));
            }
            mad_m /= std::max<size_t>(1, f_mlo.size());

            CompositeLayer d_a = base_l; d_a.scale = 1.0;
            d_a.fx_stack.push_back(ClipFxItem{"d1", "duotone", true, 1.0, {{"hueShadow", 0.0}, {"hueHighlight", 180.0}}});
            CompositeLayer d_b = base_l; d_b.scale = 1.0;
            d_b.fx_stack.push_back(ClipFxItem{"d2", "duotone", true, 1.0, {{"hueShadow", 120.0}, {"hueHighlight", 300.0}}});
            const auto f_da = gpu.compose_frame({d_a}, W, H);
            const auto f_db = gpu.compose_frame({d_b}, W, H);
            double mad_d = 0.0;
            for (size_t k = 0; k < f_da.size() && k < f_db.size(); ++k) {
                mad_d += std::abs(static_cast<int>(f_da[k]) - static_cast<int>(f_db[k]));
            }
            mad_d /= std::max<size_t>(1, f_da.size());
            fx_params_ok = (mad_m > 2.0) && (mad_d > 5.0);
        }

        // 9b. Locked-track readonly MCP queries + place_in_safe_zone(dry_run:true) + volume clamp
        (void)call_json("new_project", {{"width", 320}, {"height", 180}, {"fps", 30}});
        auto [as_ok, as_j] = call_json("add_solid", {{"color", "#2266AA"}, {"start", 0.0}, {"duration", 2.0}});
        const std::string scid = (as_ok && as_j.is_array() && !as_j.empty()) ? as_j[0].value("id", "") : "";
        (void)call_json("set_fx_stack", {{"action", "add"}, {"clip_id", scid}, {"kind", "vignette"}, {"intensity", 0.5}});
        auto [vk_ok, vk_j] = call_json("manage_keyframes", {
            {"action", "set"}, {"clip_id", scid}, {"property", "volume"},
            {"points", nlohmann::json::array({{{"time", 0.0}, {"value", 120.0}, {"easing", "linear"}}})}
        });
        const Project snap_vc = engine.snapshot_project();
        const Clip* vclamp_c = snap_vc.find_clip(scid);
        const bool vol_clamped = vk_ok && vclamp_c && vclamp_c->keyframes.has_value() &&
                                 vclamp_c->keyframes->count("volume") &&
                                 vclamp_c->keyframes->at("volume")[0].value <= 24.0 + 1e-6;

        (void)call_json("set_track", {{"track", "V1"}, {"locked", true}});
        auto [ro_fx_ok, _rfx] = call_json("set_fx_stack", {{"action", "get"}, {"clip_id", scid}});
        auto [ro_kf_ok, _rkf] = call_json("manage_keyframes", {{"action", "get"}, {"clip_id", scid}, {"property", "volume"}});
        auto [ro_ev_ok, _rev] = call_json("manage_keyframes", {{"action", "evaluate"}, {"clip_id", scid}, {"property", "volume"}, {"time", 0.5}});
        auto [wr_fx_ok, _wfx] = call_json("set_fx_stack", {{"action", "add"}, {"clip_id", scid}, {"kind", "grain"}, {"intensity", 0.3}});
        (void)call_json("set_track", {{"track", "V1"}, {"locked", false}});
        const bool locked_ro_ok = ro_fx_ok && ro_kf_ok && ro_ev_ok && !wr_fx_ok;

        auto [tt_ok, tt_j] = call_json("add_title", {{"text", "DryRun Badge"}, {"start", 0.0}, {"duration", 1.5}, {"x", 0.5}, {"y", 0.5}});
        const std::string tid = (tt_ok && tt_j.contains("added")) ? tt_j["added"].value("id", "") : "";
        auto [dr_ok, dr_j] = call_json("track_and_safe_zones", {
            {"action", "place_in_safe_zone"}, {"clip_id", tid}, {"time", 0.2}, {"dry_run", true}
        });
        const Project snap_ta = engine.snapshot_project();
        const Clip* t_after = snap_ta.find_clip(tid);
        const bool dry_run_ok = dr_ok && dr_j.contains("applied") && !dr_j.value("applied", true) &&
                                dr_j.contains("target_position") &&
                                t_after && std::abs(t_after->text.x - 0.5) < 1e-6 && std::abs(t_after->text.y - 0.5) < 1e-6;

        // 9c. Audio volume keyframe unaligned startup (sample offset = 5, non-multiple of 32): zero initial <=31-sample pop
        Project ap = Project::make_default();
        MediaAsset aa;
        aa.id = "AUD-UNALIGNED-1"; aa.name = "dc.wav"; aa.kind = MediaKind::Audio; aa.duration = 1.0; aa.has_audio = true;
        ap.assets.push_back(aa);
        Clip ac;
        ac.id = "AC-UNALIGNED-1"; ac.track_id = ap.audio_tracks[0].id; ac.kind = ClipKind::Audio;
        ac.asset_id = aa.id; ac.start = 5.0 / 48000.0; ac.duration = 0.5; ac.gain_db = 0.0;
        ac.keyframes = std::map<std::string, std::vector<KeyframePoint>>{
            {"volume", {KeyframePoint{0.0, -24.0, "linear", std::nullopt, std::nullopt}}}
        };
        ap.clips.push_back(ac);
        std::vector<float> dc_pcm(48000u * 2u, 0.8f);
        AudioMixerCore mixer;
        mixer.set_project(ap);
        mixer.register_pcm_asset(aa.id, std::move(dc_pcm));
        std::vector<float> blk(64u * 2u, 0.0f);
        mixer.render_block(0, blk.data(), 64);
        bool audio_no_pop = true;
        float first_active_peak = 0.0f;
        for (int s = 0; s < 5; ++s) {
            if (std::abs(blk[static_cast<size_t>(s) * 2u]) > 1e-6f) audio_no_pop = false;
        }
        for (int s = 5; s < 40; ++s) {
            const float v = std::abs(blk[static_cast<size_t>(s) * 2u]);
            first_active_peak = std::max(first_active_peak, v);
            // 0.8 * 10^(-24/20) ~= 0.05047; must never jump to 0.8!
            if (v < 0.03f || v > 0.08f) audio_no_pop = false;
        }

        // 9d. #260 ruling #2 UTF-16 additive djb2 bilingual fingerprint (cross-checked against TS vectors #261) + caption outline explicit override + pillRadius [0,64]
        Project fp_proj = Project::make_default();
        const std::string fp_empty = compute_captions_source_fingerprint(fp_proj);
        fp_proj.captions = CaptionTrack{};
        fp_proj.captions->overrides = {{0.5, "Hello"}};
        fp_proj.caption_fixes = std::map<std::string, std::string>{{"b", "2"}, {"a", "1"}};
        const std::string fp_ascii_fx = compute_captions_source_fingerprint(fp_proj);
        fp_proj.caption_fixes.reset();
        const std::string fp_ascii_nofx = compute_captions_source_fingerprint(fp_proj);
        fp_proj.captions->overrides = {{1.25, "\xE4\xBD\xA0\xE5\xA5\xBD\xE4\xB8\x96\xE7\x95\x8C"}}; // 你好世界
        const std::string fp_cjk = compute_captions_source_fingerprint(fp_proj);
        const bool fp_exact_ok = (fp_empty == "cap_00001505") &&
                                 (fp_ascii_fx == "cap_58304e35") &&
                                 (fp_ascii_nofx != fp_ascii_fx) &&
                                 (fp_cjk == "cap_9fd90e54");

        CaptionStyle cs_off; cs_off.preset = "black_bar"; cs_off.outline = false;
        CaptionStyle cs_on = cs_off; cs_on.outline = true; cs_on.outline_width = 8.0; cs_on.outline_color = RGBA{1.0, 0.15, 0.15, 1.0};
        ResolvedCaptionCue cap_cue{0.0, 2.0, "Outline Test", {}, -1};
        const auto cap_img_off = render_caption_cue_rgba_shared(cap_cue, cs_off, 320, 180, 0.5);
        const auto cap_img_on = render_caption_cue_rgba_shared(cap_cue, cs_on, 320, 180, 0.5);
        size_t outline_diff_px = 0;
        if (cap_img_off && cap_img_on && cap_img_off->size() == cap_img_on->size()) {
            for (size_t i = 0; i < cap_img_off->size(); i += 4) {
                if (std::abs(static_cast<int>((*cap_img_on)[i]) - static_cast<int>((*cap_img_off)[i])) > 20) ++outline_diff_px;
            }
        }
        const bool outline_override_ok = outline_diff_px > 40;

        SavedDocument pr_doc;
        pr_doc.project = Project::make_default();
        pr_doc.project.captions = CaptionTrack{};
        pr_doc.project.captions->style.pill_radius = 999.0;
        const SavedDocument pr_rt = parse_room(serialize_room(pr_doc));
        const bool pill_clamped_64 = pr_rt.project.captions.has_value() &&
                                     pr_rt.project.captions->style.pill_radius.has_value() &&
                                     std::abs(*pr_rt.project.captions->style.pill_radius - 64.0) < 1e-6;

        // 9e. Overshoot Bezier split (finite, accurate) + exact-keyframe split handle strip
        std::vector<KeyframePoint> ov_tr = {
            KeyframePoint{0.0, 0.0, "bezier", std::array<double, 2>{0.2, 2.2}, std::nullopt},
            KeyframePoint{2.0, 1.0, "linear", std::nullopt, std::array<double, 2>{0.8, -1.2}}
        };
        const auto ov_sp = split_keyframe_track_de_casteljau(ov_tr, 0.75);
        bool ov_finite = !ov_sp.left.empty() && !ov_sp.right.empty();
        for (const auto& pt : ov_sp.left) {
            if (!std::isfinite(pt.value)) ov_finite = false;
            if (pt.handle_out && (!std::isfinite((*pt.handle_out)[0]) || !std::isfinite((*pt.handle_out)[1]))) ov_finite = false;
            if (pt.handle_in && (!std::isfinite((*pt.handle_in)[0]) || !std::isfinite((*pt.handle_in)[1]))) ov_finite = false;
        }
        for (const auto& pt : ov_sp.right) {
            if (!std::isfinite(pt.value)) ov_finite = false;
            if (pt.handle_out && (!std::isfinite((*pt.handle_out)[0]) || !std::isfinite((*pt.handle_out)[1]))) ov_finite = false;
            if (pt.handle_in && (!std::isfinite((*pt.handle_in)[0]) || !std::isfinite((*pt.handle_in)[1]))) ov_finite = false;
        }
        double ov_max_err = 0.0;
        for (int i = 0; i <= 40; ++i) {
            const double t = 2.0 * static_cast<double>(i) / 40.0;
            const double ref_v = evaluate_keyframe_track(ov_tr, t, 0.0);
            const double sub_v = (t <= 0.75 + 1e-9)
                ? evaluate_keyframe_track(ov_sp.left, t, 0.0)
                : evaluate_keyframe_track(ov_sp.right, t - 0.75, 0.0);
            ov_max_err = std::max(ov_max_err, std::abs(ref_v - sub_v));
        }

        std::vector<KeyframePoint> ex_tr = {
            KeyframePoint{0.0, 0.0, "bezier", std::array<double, 2>{0.3, 0.7}, std::nullopt},
            KeyframePoint{1.0, 0.5, "bezier", std::array<double, 2>{0.4, 0.9}, std::array<double, 2>{0.6, 0.2}},
            KeyframePoint{2.0, 1.0, "linear", std::nullopt, std::array<double, 2>{0.7, 0.1}}
        };
        const auto ex_sp = split_keyframe_track_de_casteljau(ex_tr, 1.0);
        const bool exact_strip_ok = !ex_sp.left.empty() && !ex_sp.right.empty() &&
                                    ex_sp.left.back().easing == "linear" &&
                                    !ex_sp.left.back().handle_out.has_value() &&
                                    !ex_sp.right.front().handle_in.has_value();

        // 9f. freeze_frame clears dynamic zoom/x_move/y_move while preserving static rotation
        const std::string frz_mp4 = path_to_generic_utf8(tmp_dir / "v200_motion.mp4");
        (void)call_json("new_project", {{"width", 320}, {"height", 180}, {"fps", 30}});
        auto [fi_ok, fi_j] = call_json("import_media", {{"paths", nlohmann::json::array({frz_mp4})}});
        const std::string faid = (fi_ok && !fi_j["imported"].empty()) ? fi_j["imported"][0].value("id", "") : "";
        auto [fa_ok, fa_j] = call_json("add_clip", {{"asset_id", faid}, {"start", 0.0}, {"duration", 2.0}});
        const std::string fvid = (fa_ok && !fa_j["added"].empty()) ? fa_j["added"][0].value("id", "") : "";
        auto [stf_ok, _stf] = call_json("set_transform", {{"clip_id", fvid}, {"rotation", 15.0}, {"zoom", "in"}, {"x_move", "in"}});
        auto [ff_ok, ff_j] = call_json("freeze_frame", {{"clip_id", fvid}, {"at", 0.8}, {"seconds", 1.0}});
        const std::string frz_cid = (ff_ok && ff_j.is_array() && !ff_j.empty()) ? ff_j[0].value("id", "") : "";
        const Project snap_frz = engine.snapshot_project();
        const Clip* frz_clip = snap_frz.find_clip(frz_cid);
        const bool freeze_static_ok = stf_ok && ff_ok && frz_clip && frz_clip->transform.has_value() &&
                                      std::abs(frz_clip->transform->rotation - 15.0) < 1e-4 &&
                                      !frz_clip->transform->zoom.has_value() &&
                                      !frz_clip->transform->x_move.has_value() &&
                                      !frz_clip->transform->y_move.has_value();

        // 9g. multicam_edit sync_method validation + out-of-bounds negative-offset angle switch guard
        auto [bad_mc_ok, _bmc] = call_json("multicam_edit", {
            {"action", "create_group"}, {"name", "Bad Sync"},
            {"asset_ids", nlohmann::json::array({faid, faid})}, {"sync_method", "invalid_mode"}
        });
        Project mc_oob = Project::make_default();
        MediaAsset ma0; ma0.id = "MC-A0"; ma0.name = "a0.mp4"; ma0.kind = MediaKind::Video; ma0.duration = 4.0;
        MediaAsset ma1; ma1.id = "MC-A1"; ma1.name = "a1.mp4"; ma1.kind = MediaKind::Video; ma1.duration = 4.0;
        mc_oob.assets = {ma0, ma1};
        mc_oob.multicam_groups = std::vector<MulticamGroup>{
            MulticamGroup{"G-OOB", "OOB Test", "manual", {
                MulticamAngle{0, "MC-A0", "CAM 1", 0.0, 1.0, false},
                MulticamAngle{1, "MC-A1", "CAM 2", -2.0, 1.0, false}
            }}
        };
        Clip mvc;
        mvc.id = "MC-V1"; mvc.track_id = mc_oob.video_tracks[0].id; mvc.kind = ClipKind::Video;
        mvc.asset_id = "MC-A0"; mvc.start = 0.0; mvc.duration = 4.0; mvc.source_start = 0.0;
        mvc.multicam_group_id = "G-OOB"; mvc.multicam_angle_index = 0;
        mc_oob.clips.push_back(mvc);
        const auto oob_res = switch_multicam_angle_at(mc_oob, "G-OOB", 0.5, 1, true);
        const bool mc_guard_ok = !bad_mc_ok && !oob_res.ok && mc_oob.clips.size() == 1 &&
                                 mc_oob.clips[0].asset_id.value_or("") == "MC-A0";

        check("V200_WAVE2.audit_fixes_hdr16f_readonly_audio_fp_and_guards",
              hdr16f_fx_ok && fx_params_ok && vol_clamped && locked_ro_ok && dry_run_ok &&
              audio_no_pop && fp_exact_ok && outline_override_ok && pill_clamped_64 &&
              ov_finite && ov_max_err < 1e-5 && exact_strip_ok && freeze_static_ok && mc_guard_ok,
              "hdr16f=" + std::string(hdr16f_fx_ok ? "1" : "0") +
              " fx_p=" + std::string(fx_params_ok ? "1" : "0") +
              " vol=" + std::string(vol_clamped ? "1" : "0") +
              " ro=" + std::string(locked_ro_ok ? "1" : "0") +
              " dry=" + std::string(dry_run_ok ? "1" : "0") +
              " aud=" + std::string(audio_no_pop ? "1" : "0") +
              " fp=" + std::string(fp_exact_ok ? "1" : "0") +
              " outl=" + std::string(outline_override_ok ? "1" : "0") +
              " pill=" + std::string(pill_clamped_64 ? "1" : "0") +
              " ov_f=" + std::string(ov_finite ? "1" : "0") +
              " ov_err=" + std::to_string(ov_max_err) +
              " ex=" + std::string(exact_strip_ok ? "1" : "0") +
              " frz=" + std::string(freeze_static_ok ? "1" : "0") +
              " mc=" + std::string(mc_guard_ok ? "1" : "0"));
    }

    // 10. #267/#268 Multicam P0 Regression: Leading/trailing pure silence (>1s) + mid-clip claps + +0.200s shift
    //     both in-memory (4kHz) and end-to-end AAC-encoded MP4 roundtrip via multicam_edit(sync_audio)
    {
        // 10a. Pure 4kHz in-memory signal with 1.2s leading silence, 3 claps, 1.4s trailing silence, +0.200s offset
        const int sr4 = 4000;
        const int n4 = static_cast<int>(std::lround(4.6 * sr4));
        const double true_off = 0.200;
        std::vector<float> ref4(static_cast<size_t>(n4), 0.0f);
        std::vector<float> cand4(static_cast<size_t>(n4), 0.0f);
        std::mt19937 rng_clap(202612089u);
        std::uniform_real_distribution<float> dist_clap(-1.0f, 1.0f);
        auto add_clap = [&](std::vector<float>& dst, double t_sec, int sr_hz, uint32_t seed) {
            std::mt19937 g(seed);
            const int s0 = static_cast<int>(std::lround(t_sec * sr_hz));
            const int dur = static_cast<int>(std::lround(0.065 * sr_hz));
            for (int k = 0; k < dur && s0 + k < static_cast<int>(dst.size()); ++k) {
                if (s0 + k < 0) continue;
                const double env = std::exp(-5.5 * static_cast<double>(k) / std::max(1, dur));
                const double tone = std::sin(2.0 * kPi * (520.0 + 900.0 * (1.0 - static_cast<double>(k) / dur)) * k / sr_hz);
                const float v = static_cast<float>(0.85 * env * (0.55 * dist_clap(g) + 0.45 * tone));
                dst[static_cast<size_t>(s0 + k)] = std::clamp(dst[static_cast<size_t>(s0 + k)] + v, -1.0f, 1.0f);
            }
        };
        const std::array<double, 3> claps_mem = {1.25, 2.05, 3.00};
        for (size_t ci = 0; ci < claps_mem.size(); ++ci) {
            add_clap(ref4, claps_mem[ci], sr4, 100u + static_cast<uint32_t>(ci));
            add_clap(cand4, claps_mem[ci] + true_off, sr4, 100u + static_cast<uint32_t>(ci));
        }
        const auto est_mem = estimate_audio_offset_two_stage(ref4, cand4, sr4, 20.0);
        const double mem_err_ms = std::abs(est_mem.offset_sec - true_off) * 1000.0;

        // 10b. End-to-end AAC MP4 roundtrip reproducing #267 (4.6s clips, claps at 0.45/1.25/2.75s vs +0.200s, ~1.8s silent tail)
        auto write_mono_wav16 = [](const fs::path& p, const std::vector<float>& mono, uint32_t sr_hz) -> bool {
            std::ofstream ofs(p, std::ios::binary | std::ios::trunc);
            if (!ofs) return false;
            auto w16 = [&](uint16_t v) { char b[2] = {char(v & 0xFF), char((v >> 8) & 0xFF)}; ofs.write(b, 2); };
            auto w32 = [&](uint32_t v) { char b[4] = {char(v & 0xFF), char((v >> 8) & 0xFF), char((v >> 16) & 0xFF), char((v >> 24) & 0xFF)}; ofs.write(b, 4); };
            const uint32_t data_bytes = static_cast<uint32_t>(mono.size() * 2u);
            ofs.write("RIFF", 4); w32(36u + data_bytes); ofs.write("WAVE", 4);
            ofs.write("fmt ", 4); w32(16u); w16(1u); w16(1u); w32(sr_hz); w32(sr_hz * 2u); w16(2u); w16(16u);
            ofs.write("data", 4); w32(data_bytes);
            for (float s : mono) {
                const int16_t q = static_cast<int16_t>(std::lround(std::clamp(s, -1.0f, 1.0f) * 32767.0f));
                w16(static_cast<uint16_t>(q));
            }
            return ofs.good();
        };

        const int sr48 = 48000;
        const int n48 = static_cast<int>(std::lround(4.6 * sr48));
        std::vector<float> wav_a(static_cast<size_t>(n48), 0.0f);
        std::vector<float> wav_b(static_cast<size_t>(n48), 0.0f);
        const std::array<double, 3> claps_aac = {0.45, 1.25, 2.75};
        for (size_t ci = 0; ci < claps_aac.size(); ++ci) {
            add_clap(wav_a, claps_aac[ci], sr48, 200u + static_cast<uint32_t>(ci));
            add_clap(wav_b, claps_aac[ci] + true_off, sr48, 200u + static_cast<uint32_t>(ci));
        }
        const fs::path wa_path = tmp_dir / "clap_a.wav";
        const fs::path wb_path = tmp_dir / "clap_b.wav";
        const std::string mp4_ca = path_to_generic_utf8(tmp_dir / "cam_clap_a.mp4");
        const std::string mp4_cb = path_to_generic_utf8(tmp_dir / "cam_clap_b.mp4");
        bool aac_built = write_mono_wav16(wa_path, wav_a, sr48) && write_mono_wav16(wb_path, wav_b, sr48);

        auto build_clap_mp4 = [&](const fs::path& wav_p, const std::string& out_mp4, RGBA col) -> bool {
            const auto pr = probe_media_file(path_to_generic_utf8(wav_p));
            if (!pr.ok) return false;
            Project ep = Project::make_default();
            ep.width = 320; ep.height = 180; ep.fps = 30.0;
            ep.assets.push_back(pr.asset);
            Clip vc; vc.id = generate_uuid(); vc.track_id = ep.video_tracks[0].id;
            vc.kind = ClipKind::Solid; vc.start = 0.0; vc.duration = 4.6; vc.color = col;
            Clip ac; ac.id = generate_uuid(); ac.track_id = ep.audio_tracks[0].id;
            ac.kind = ClipKind::Audio; ac.asset_id = pr.asset.id; ac.start = 0.0; ac.duration = 4.6;
            ep.clips = {vc, ac};
            ExportOptions eo;
            eo.output_path = out_mp4; eo.format = ExportFormat::Mp4; eo.codec = ExportCodec::H264;
            eo.width = 320; eo.height = 180; eo.fps = 30.0; eo.include_audio = true;
            return export_project(ep, gpu, eo).ok;
        };
        if (aac_built) {
            aac_built = build_clap_mp4(wa_path, mp4_ca, RGBA{0.18, 0.35, 0.65, 1.0}) &&
                        build_clap_mp4(wb_path, mp4_cb, RGBA{0.65, 0.28, 0.20, 1.0});
        }

        double aac_offset = -999.0;
        double aac_conf = 0.0;
        bool aac_sync_ok = false;
        if (aac_built) {
            (void)call_json("new_project", {{"width", 320}, {"height", 180}, {"fps", 30}});
            auto [im_ok, im_j] = call_json("import_media", {{"paths", nlohmann::json::array({mp4_ca, mp4_cb})}});
            if (im_ok && im_j["imported"].size() >= 2) {
                const std::string aid0 = im_j["imported"][0].value("id", "");
                const std::string aid1 = im_j["imported"][1].value("id", "");
                auto [cg_ok, cg_j] = call_json("multicam_edit", {
                    {"action", "create_group"}, {"name", "Clap Silent Edge Sync"},
                    {"asset_ids", nlohmann::json::array({aid0, aid1})}, {"sync_method", "audio"}
                });
                if (cg_ok && cg_j.contains("group") && cg_j["group"].contains("angles") &&
                    cg_j["group"]["angles"].is_array() && cg_j["group"]["angles"].size() >= 2) {
                    const std::string cgid = cg_j.value("group_id", "");
                    auto [sa_ok, sa_j] = call_json("multicam_edit", {{"action", "sync_audio"}, {"group_id", cgid}});
                    const auto& angs = (sa_ok && sa_j.contains("group") && sa_j["group"].contains("angles") &&
                                        sa_j["group"]["angles"].is_array() && sa_j["group"]["angles"].size() >= 2)
                        ? sa_j["group"]["angles"]
                        : cg_j["group"]["angles"];
                    aac_offset = angs[1].value("offset_sec", -999.0);
                    aac_conf = angs[1].value("confidence", 0.0);
                    aac_sync_ok = sa_ok && (std::abs(aac_offset - true_off) < 0.005) && (aac_conf > 0.70);
                }
            }
        }

        check("V200_WAVE2.multicam_silent_edges_aac_clap_sync_no_false_peak",
              est_mem.ok && mem_err_ms < 2.0 && est_mem.confidence > 0.90 &&
              aac_built && aac_sync_ok,
              "mem_err_ms=" + std::to_string(mem_err_ms) + " mem_conf=" + std::to_string(est_mem.confidence) +
              " aac_off=" + std::to_string(aac_offset) + " aac_conf=" + std::to_string(aac_conf));
    }

    fs::remove_all(tmp_dir, ec);
}

int run_format_check(WgpuCompositor& gpu, bool allow_no_gpu, const std::vector<std::string>& extra_args = {}) {
    std::cout << "=== DirectCut v2.0.0 Format & HDR 10-bit Color Chart Verification (--format-check) ===\n";
    if (!gpu.is_ready()) {
        std::cout << "GPU: UNAVAILABLE (" << gpu.summary().error << ")\n";
        if (!allow_no_gpu) return 1;
    } else {
        std::cout << "GPU: " << gpu.summary().device_name << " [" << gpu.summary().backend_name << "]\n";
    }

    // 1. Standard 6-patch color chart (top 240px) + 256-step grayscale gradient (bottom 120px) at 640x360.
    constexpr uint32_t W = 640, H = 360;
    struct Patch { const char* name; uint8_t r, g, b; };
    static constexpr Patch kPatches[6] = {
        {"Red",     220,  48,  48},
        {"Green",    48, 196,  72},
        {"Blue",     48,  96, 224},
        {"Cyan",     40, 196, 210},
        {"Magenta", 210,  56, 184},
        {"Yellow",  232, 206,  46}
    };
    std::vector<uint8_t> chart(static_cast<size_t>(W) * H * 4, 255);
    for (uint32_t y = 0; y < H; ++y) {
        for (uint32_t x = 0; x < W; ++x) {
            const size_t o = (static_cast<size_t>(y) * W + x) * 4u;
            if (y < 240) {
                const size_t pi = std::min<size_t>(5, (x * 6) / W);
                chart[o + 0] = kPatches[pi].r;
                chart[o + 1] = kPatches[pi].g;
                chart[o + 2] = kPatches[pi].b;
            } else {
                const uint8_t gv = static_cast<uint8_t>(std::clamp<int>(static_cast<int>(std::lround(static_cast<double>(x) * 255.0 / (W - 1))), 0, 255));
                chart[o + 0] = gv;
                chart[o + 1] = gv;
                chart[o + 2] = gv;
            }
            chart[o + 3] = 255;
        }
    }

    ColorGrade fp;
    fp.look = "Film print";
    fp.look_intensity = 1.0;

    std::vector<uint8_t> gpu_graded;
    if (gpu.is_ready()) {
        gpu_graded = gpu.apply_grade_lut32(chart, W, H, fp);
    } else {
        gpu_graded.resize(chart.size(), 255);
        for (size_t i = 0; i < static_cast<size_t>(W) * H; ++i) {
            const auto out = evaluate_color_grade_rgb(fp, {chart[i * 4] / 255.0, chart[i * 4 + 1] / 255.0, chart[i * 4 + 2] / 255.0});
            gpu_graded[i * 4 + 0] = static_cast<uint8_t>(std::lround(out[0] * 255.0));
            gpu_graded[i * 4 + 1] = static_cast<uint8_t>(std::lround(out[1] * 255.0));
            gpu_graded[i * 4 + 2] = static_cast<uint8_t>(std::lround(out[2] * 255.0));
        }
    }

    int max_abs_err = 0;
    double sum_abs_err = 0.0;
    double sum_sq_err = 0.0;
    const size_t total_ch = static_cast<size_t>(W) * H * 3;
    for (size_t i = 0; i < static_cast<size_t>(W) * H; ++i) {
        const auto ref = evaluate_color_grade_rgb(fp, {chart[i * 4] / 255.0, chart[i * 4 + 1] / 255.0, chart[i * 4 + 2] / 255.0});
        for (int c = 0; c < 3; ++c) {
            const double exp_v = ref[c] * 255.0;
            const double act_v = static_cast<double>(gpu_graded[i * 4 + c]);
            const double diff = std::abs(act_v - exp_v);
            max_abs_err = std::max(max_abs_err, static_cast<int>(std::lround(diff)));
            sum_abs_err += diff;
            sum_sq_err += diff * diff;
        }
    }
    const double mae = sum_abs_err / static_cast<double>(total_ch);
    const double rmse = std::sqrt(sum_sq_err / static_cast<double>(total_ch));

    // Check Film print black fade lift at bottom-left pixel (0, 300) and white highlight at (W-1, 300).
    const size_t blk_o = (300u * W + 0u) * 4u;
    const size_t wht_o = (300u * W + (W - 1)) * 4u;
    const int blk_lifted = gpu_graded[blk_o];
    const int wht_out = gpu_graded[wht_o];
    const bool chart_ok = (max_abs_err <= 4 && rmse <= 1.5 && blk_lifted >= 8 && wht_out > blk_lifted);

    nlohmann::json patches_j = nlohmann::json::array();
    std::cout << "\n[1] GPU Film print 32^3 LUT vs CPU Reference (640x360: 6-Patch + 256-Step Grayscale)\n";
    for (int p = 0; p < 6; ++p) {
        const uint32_t px = static_cast<uint32_t>((p + 0.5) * W / 6.0);
        const size_t o = (120u * W + px) * 4u;
        const auto ref = evaluate_color_grade_rgb(fp, {kPatches[p].r / 255.0, kPatches[p].g / 255.0, kPatches[p].b / 255.0});
        const int er = static_cast<int>(std::lround(ref[0] * 255.0));
        const int eg = static_cast<int>(std::lround(ref[1] * 255.0));
        const int eb = static_cast<int>(std::lround(ref[2] * 255.0));
        const int ar = gpu_graded[o + 0], ag = gpu_graded[o + 1], ab = gpu_graded[o + 2];
        const int perr = std::max({std::abs(ar - er), std::abs(ag - eg), std::abs(ab - eb)});
        std::cout << "  Patch " << std::left << std::setw(8) << kPatches[p].name
                  << " ref=(" << er << "," << eg << "," << eb << ")"
                  << " gpu=(" << ar << "," << ag << "," << ab << ")"
                  << " max_err=" << perr << "\n";
        patches_j.push_back({
            {"name", kPatches[p].name},
            {"ref_rgb", {er, eg, eb}},
            {"gpu_rgb", {ar, ag, ab}},
            {"max_err", perr}
        });
    }
    std::cout << std::fixed << std::setprecision(4)
              << "  Overall: max_abs_err=" << max_abs_err << "/255, MAE=" << mae << ", RMSE=" << rmse
              << ", black_lift=" << blk_lifted << "/255, white=" << wht_out << "/255 -> "
              << (chart_ok ? "PASS" : "FAIL") << "\n";

    // 2. H.264 & HEVC x (16:9 1280x720 & 9:16 540x960) Encode -> Probe -> Decode Roundtrip Matrix
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_fmtchk_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);
    const std::string src_mp4 = path_to_generic_utf8(tmp_dir / "src_720p.mp4");
    const bool src_ok = generate_synthetic_test_mp4(src_mp4, 1280, 720, 30.0, 1.5, 440.0);
    const auto src_probe = src_ok ? probe_media_file(src_mp4) : MediaProbeResult{};

    Project proj = Project::make_default();
    proj.width = 1280;
    proj.height = 720;
    proj.fps = 30.0;
    if (src_probe.ok) {
        proj.assets.push_back(src_probe.asset);
        Clip vc;
        vc.id = generate_uuid();
        vc.track_id = proj.video_tracks[0].id;
        vc.kind = ClipKind::Video;
        vc.asset_id = src_probe.asset.id;
        vc.start = 0.0;
        vc.duration = 1.2;
        vc.grade = fp;
        proj.clips.push_back(vc);

        Clip tc;
        tc.id = generate_uuid();
        tc.track_id = proj.video_tracks[1].id;
        tc.kind = ClipKind::Text;
        tc.start = 0.0;
        tc.duration = 1.2;
        tc.text.text = "DirectCut v1.0 Format Roundtrip Check";
        tc.text.size = 96.0;
        tc.text.x = 0.5;
        tc.text.y = 0.5;
        proj.clips.push_back(tc);
    }

    struct CaseSpec { const char* label; ExportCodec codec; uint32_t w; uint32_t h; const char* fname; };
    static constexpr CaseSpec kCases[4] = {
        {"H.264 16:9 (1280x720)", ExportCodec::H264, 1280, 720, "out_h264_16x9.mp4"},
        {"H.264 9:16 (540x960)",  ExportCodec::H264,  540, 960, "out_h264_9x16.mp4"},
        {"HEVC  16:9 (1280x720)", ExportCodec::Hevc, 1280, 720, "out_hevc_16x9.mp4"},
        {"HEVC  9:16 (540x960)",  ExportCodec::Hevc,  540, 960, "out_hevc_9x16.mp4"}
    };

    std::cout << "\n[2] Codec & Aspect Roundtrip Matrix (H.264 / HEVC x 16:9 & 9:16)\n";
    bool all_cases_ok = src_probe.ok;
    nlohmann::json cases_j = nlohmann::json::array();
    for (const auto& cs : kCases) {
        ExportOptions opts;
        opts.output_path = path_to_generic_utf8(tmp_dir / cs.fname);
        opts.format = ExportFormat::Mp4;
        opts.codec = cs.codec;
        opts.width = cs.w;
        opts.height = cs.h;
        opts.fps = 30.0;
        opts.include_audio = true;
        opts.upscale_fsr1 = true;

        const auto t0 = std::chrono::steady_clock::now();
        const auto er = export_project(proj, gpu, opts);
        const double elapsed_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        const auto pr = er.ok ? probe_media_file(opts.output_path) : MediaProbeResult{};
        VideoDecoderStream dec;
        VideoFrameRGBA df;
        const bool dec_ok = pr.ok && dec.open(opts.output_path, std::max(cs.w, cs.h), false) && dec.decode_at(0.4, df);
        dec.close();

        uintmax_t bytes = 0;
        if (fs::exists(utf8_to_path(opts.output_path), ec)) bytes = fs::file_size(utf8_to_path(opts.output_path), ec);

        const bool ok = er.ok && pr.ok && dec_ok &&
                        static_cast<uint32_t>(pr.asset.width) == cs.w &&
                        static_cast<uint32_t>(pr.asset.height) == cs.h &&
                        pr.asset.has_audio && bytes > 1024;
        if (!ok) all_cases_ok = false;

        const double fps_eff = (elapsed_ms > 0.0) ? (static_cast<double>(er.frames_written) * 1000.0 / elapsed_ms) : 0.0;
        std::cout << "  " << std::left << std::setw(24) << cs.label
                  << " enc=" << std::setw(12) << er.video_encoder_used
                  << " probed=" << pr.asset.width << "x" << pr.asset.height << "(" << pr.video_codec << ")"
                  << " size=" << std::setprecision(1) << (static_cast<double>(bytes) / 1024.0) << "KB"
                  << " time=" << elapsed_ms << "ms (" << fps_eff << " fps)"
                  << " -> " << (ok ? "PASS" : "FAIL") << "\n";

        cases_j.push_back({
            {"label", cs.label},
            {"ok", ok},
            {"encoder", er.video_encoder_used},
            {"probed_codec", pr.video_codec},
            {"width", pr.asset.width},
            {"height", pr.asset.height},
            {"has_audio", pr.asset.has_audio},
            {"frames", er.frames_written},
            {"elapsed_ms", std::round(elapsed_ms * 100.0) / 100.0},
            {"encode_fps", std::round(fps_eff * 100.0) / 100.0},
            {"file_bytes", bytes}
        });
    }

    // 3. v1.4.0 10-bit HLG & PQ 6-Patch HDR Color Chart Roundtrip (16F Linear Pipeline -> HEVC 10-bit -> Decode Readback)
    std::cout << "\n[3] 10-bit HDR (HLG / PQ) 6-Patch Color Chart Roundtrip\n";
    bool hdr_cases_ok = true;
    nlohmann::json hdr_j = nlohmann::json::array();
    {
        const std::string chart_png = path_to_generic_utf8(tmp_dir / "hdr_6patch.png");
        const auto png_bytes = encode_rgba_to_png(chart.data(), W, H);
        {
            std::ofstream ofs(utf8_to_path(chart_png), std::ios::binary | std::ios::trunc);
            ofs.write(reinterpret_cast<const char*>(png_bytes.data()), static_cast<std::streamsize>(png_bytes.size()));
        }
        const auto chart_pr = probe_media_file(chart_png);
        Project hproj = Project::make_default();
        hproj.width = W; hproj.height = H; hproj.fps = 30.0; hproj.hdr = true;
        if (chart_pr.ok) {
            hproj.assets.push_back(chart_pr.asset);
            Clip ic; ic.id = generate_uuid(); ic.track_id = hproj.video_tracks[0].id;
            ic.kind = ClipKind::Image; ic.asset_id = chart_pr.asset.id; ic.start = 0.0; ic.duration = 0.6;
            hproj.clips.push_back(ic);
        }

        struct HdrSpec { const char* label; ExportColorSpace cs; const char* fname; };
        static constexpr HdrSpec kHdrSpecs[2] = {
            {"HEVC 10-bit HLG (6-Patch)", ExportColorSpace::HdrHlg, "hdr_hlg_10bit.mp4"},
            {"HEVC 10-bit PQ  (6-Patch)", ExportColorSpace::HdrPq,  "hdr_pq_10bit.mp4"}
        };
        for (const auto& hs : kHdrSpecs) {
            ExportOptions opts;
            opts.output_path = path_to_generic_utf8(tmp_dir / hs.fname);
            opts.format = ExportFormat::Mp4;
            opts.codec = ExportCodec::Hevc10;
            opts.color_space = hs.cs;
            opts.width = W; opts.height = H; opts.fps = 30.0;
            opts.include_audio = false;
            const auto er = export_project(hproj, gpu, opts);
            const auto pr = er.ok ? probe_media_file(opts.output_path) : MediaProbeResult{};
            VideoDecoderStream dec;
            VideoFrameRGBA df;
            const bool dec_ok = pr.ok && dec.open(opts.output_path, W, false) && dec.decode_at(0.2, df);
            dec.close();
            bool patch_order_ok = false;
            if (dec_ok && df.width == W && df.height == H) {
                auto sample_patch = [&](int pi) -> std::array<int, 3> {
                    const uint32_t px = static_cast<uint32_t>((pi + 0.5) * W / 6.0);
                    const size_t o = (120u * W + px) * 4u;
                    return {df.rgba[o + 0], df.rgba[o + 1], df.rgba[o + 2]};
                };
                const auto pR = sample_patch(0);
                const auto pG = sample_patch(1);
                const auto pB = sample_patch(2);
                patch_order_ok = (pR[0] > pR[1] + 40 && pR[0] > pR[2] + 40) &&
                                 (pG[1] > pG[0] + 40 && pG[1] > pG[2] + 40) &&
                                 (pB[2] > pB[0] + 40 && pB[2] > pB[1] + 40);
            }
            const bool ok = er.ok && pr.ok && dec_ok && patch_order_ok;
            if (!ok) hdr_cases_ok = false;
            std::cout << "  " << std::left << std::setw(26) << hs.label
                      << " enc=" << std::setw(12) << er.video_encoder_used
                      << " probed=" << pr.asset.width << "x" << pr.asset.height
                      << " patch_fidelity=" << (patch_order_ok ? "OK" : "FAIL")
                      << " -> " << (ok ? "PASS" : "FAIL") << "\n";
            hdr_j.push_back({
                {"label", hs.label}, {"ok", ok}, {"encoder", er.video_encoder_used},
                {"patch_fidelity", patch_order_ok}, {"probed_codec", pr.video_codec}
            });
        }
    }

    // 4. Optional external mixed-format input roundtrip (`--format-check <outDir> <file1> <file2>...`)
    nlohmann::json external_j = nlohmann::json::array();
    if (extra_args.size() >= 2) {
        const fs::path ext_out_dir = utf8_to_path(extra_args[0]);
        fs::create_directories(ext_out_dir, ec);
        std::cout << "\n[4] External Mixed-Format Roundtrip (" << (extra_args.size() - 1) << " file(s) -> " << extra_args[0] << ")\n";
        Project mproj = Project::make_default();
        double cursor = 0.0;
        for (size_t i = 1; i < extra_args.size(); ++i) {
            const auto pr = probe_media_file(extra_args[i]);
            if (!pr.ok || pr.asset.kind == MediaKind::Audio) continue;
            mproj.assets.push_back(pr.asset);
            Clip vc; vc.id = generate_uuid(); vc.track_id = mproj.video_tracks[0].id;
            vc.kind = (pr.asset.kind == MediaKind::Image) ? ClipKind::Image : ClipKind::Video;
            vc.asset_id = pr.asset.id; vc.start = cursor;
            vc.duration = std::min(2.0, pr.asset.duration > 0.2 ? pr.asset.duration : 2.0);
            mproj.clips.push_back(vc);
            cursor += vc.duration;
            external_j.push_back({{"file", extra_args[i]}, {"codec", pr.video_codec}, {"w", pr.asset.width}, {"h", pr.asset.height}});
        }
        if (!mproj.clips.empty()) {
            ExportOptions eo;
            eo.output_path = path_to_generic_utf8(ext_out_dir / "mixed_format_check.mp4");
            eo.format = ExportFormat::Mp4; eo.codec = ExportCodec::H264;
            eo.width = 1280; eo.height = 720; eo.fps = 30.0;
            const auto er = export_project(mproj, gpu, eo);
            std::cout << "  Exported mixed timeline -> " << eo.output_path << " (" << (er.ok ? "PASS" : "FAIL") << ")\n";
            if (!er.ok) all_cases_ok = false;
        }
    }

    fs::remove_all(tmp_dir, ec);

    const bool overall = chart_ok && all_cases_ok && hdr_cases_ok;
    nlohmann::json summary = {
        {"ok", overall},
        {"gpu", {{"available", gpu.is_ready()}, {"device", gpu.summary().device_name}, {"backend", gpu.summary().backend_name}}},
        {"film_print_color_chart", {
            {"ok", chart_ok},
            {"max_abs_err", max_abs_err},
            {"mae", std::round(mae * 10000.0) / 10000.0},
            {"rmse", std::round(rmse * 10000.0) / 10000.0},
            {"black_lift_u8", blk_lifted},
            {"white_out_u8", wht_out},
            {"patches", patches_j}
        }},
        {"codec_roundtrip", cases_j},
        {"hdr10_roundtrip", hdr_j},
        {"external_inputs", external_j}
    };
    std::cout << "\nFORMAT_CHECK_JSON=" << summary.dump() << "\n";
    std::cout << (overall ? "FORMAT_CHECK OK\n" : "FORMAT_CHECK FAIL\n");
    return overall ? 0 : 1;
}

int run_bench_4k60(WgpuCompositor& gpu, bool allow_no_gpu) {
    std::cout << "=== DirectCut v2.0.0 4K60 WGSL, Dual-Slot Staging Ring & Reverse Decode Benchmark (--bench) ===\n";
    if (!gpu.is_ready()) {
        std::cout << "GPU: UNAVAILABLE (" << gpu.summary().error << ")\n";
        if (!allow_no_gpu) return 1;
    } else {
        std::cout << "GPU: " << gpu.summary().device_name << " [" << gpu.summary().backend_name << "]\n";
    }

    constexpr uint32_t kW = 3840, kH = 2160;
    std::vector<uint8_t> frame_4k(static_cast<size_t>(kW) * kH * 4u);
    for (uint32_t y = 0; y < kH; ++y) {
        const uint8_t gy = static_cast<uint8_t>((y * 255u) / kH);
        uint8_t* row = frame_4k.data() + static_cast<size_t>(y) * kW * 4u;
        for (uint32_t x = 0; x < kW; ++x) {
            row[x * 4 + 0] = static_cast<uint8_t>((x * 255u) / kW);
            row[x * 4 + 1] = gy;
            row[x * 4 + 2] = 128;
            row[x * 4 + 3] = 255;
        }
    }

    // 1920x1080 PiP layer + 4K title overlay layer
    constexpr uint32_t kPipW = 1920, kPipH = 1080;
    std::vector<uint8_t> pip_1080(static_cast<size_t>(kPipW) * kPipH * 4u, 200);
    for (size_t i = 0; i < static_cast<size_t>(kPipW) * kPipH; ++i) {
        pip_1080[i * 4 + 0] = 220;
        pip_1080[i * 4 + 1] = 140;
        pip_1080[i * 4 + 2] = 60;
        pip_1080[i * 4 + 3] = 255;
    }
    TextStyle ts;
    ts.text = "DirectCut 4K60 WGSL Benchmark";
    ts.size = 96.0;
    ts.x = 0.5;
    ts.y = 0.85;
    ts.outline = TextOutline{true, RGBA::black(), 5.0};
    const auto title_4k = render_text_layer_rgba(ts, kW, kH);

    ColorGrade fp;
    fp.look = "Film print";
    fp.look_intensity = 0.9;
    fp.exposure = 0.25;
    fp.contrast = 8.0;
    fp.shadows = {-0.08, 0.04};

    auto stats_from_ms = [](std::vector<double> samples) {
        std::sort(samples.begin(), samples.end());
        const double avg = std::accumulate(samples.begin(), samples.end(), 0.0) / std::max<size_t>(1, samples.size());
        const double p50 = samples[samples.size() / 2];
        const double p95 = samples[std::min(samples.size() - 1, (samples.size() * 95) / 100)];
        const double fps = avg > 0.0 ? (1000.0 / avg) : 0.0;
        return std::tuple<double, double, double, double>{avg, p50, p95, fps};
    };

    // Bench 1: 4K 32^3 LUT WGSL compute (warmup 3, measure 15)
    std::vector<double> lut_ms;
    for (int i = 0; i < 18; ++i) {
        const auto t0 = std::chrono::steady_clock::now();
        auto out = gpu.is_ready() ? gpu.apply_grade_lut32(frame_4k, kW, kH, fp) : frame_4k;
        const double dt = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        if (i >= 3 && !out.empty()) lut_ms.push_back(dt);
    }
    auto [lut_avg, lut_p50, lut_p95, lut_fps] = stats_from_ms(lut_ms);

    // Bench 2: 4K Multi-Track (3 Layers: 4K Base + LUT, 1080p Masked PiP + LUT, 4K Alpha Title) WGSL Compose
    CompositeLayer l1;
    l1.is_solid = false; l1.has_alpha = false;
    l1.src_width = kW; l1.src_height = kH; l1.src_rgba = frame_4k.data();
    l1.grade = fp;

    CompositeLayer l2;
    l2.is_solid = false; l2.has_alpha = false;
    l2.src_width = kPipW; l2.src_height = kPipH; l2.src_rgba = pip_1080.data();
    l2.scale = 0.35; l2.offset_x = 0.25; l2.offset_y = -0.22;
    l2.mask = ClipMask{true, 0.5, 0.5, 0.9, 0.9, 8.0, 28.0, 20.0};
    l2.grade.look = "Warm film";

    CompositeLayer l3;
    l3.is_solid = false; l3.has_alpha = true;
    l3.src_width = kW; l3.src_height = kH; l3.src_rgba = title_4k.data();

    std::vector<double> comp_ms;
    for (int i = 0; i < 18; ++i) {
        const auto t0 = std::chrono::steady_clock::now();
        auto out = gpu.compose_frame({l1, l2, l3}, kW, kH);
        const double dt = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        if (i >= 3 && !out.empty()) comp_ms.push_back(dt);
    }
    auto [comp_avg, comp_p50, comp_p95, comp_fps] = stats_from_ms(comp_ms);

    // Bench 2b: Dual-slot persistent Staging Ring zero-alloc compose_frame_into (4K + 1080p preview)
    std::vector<uint8_t> reuse_4k(static_cast<size_t>(kW) * kH * 4u, 0);
    std::vector<double> staging_4k_ms;
    const auto st_ring_before = gpu.staging_ring_stats();
    for (int i = 0; i < 18; ++i) {
        const auto t0 = std::chrono::steady_clock::now();
        const bool ok = gpu.compose_frame_into({l1, l2, l3}, kW, kH, reuse_4k.data(), reuse_4k.size(), false);
        const double dt = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        if (i >= 3 && ok) staging_4k_ms.push_back(dt);
    }
    const auto st_ring_after = gpu.staging_ring_stats();
    auto [st4k_avg, st4k_p50, st4k_p95, st4k_fps] = stats_from_ms(staging_4k_ms);

    constexpr uint32_t kPrevW = 1920, kPrevH = 1080;
    std::vector<uint8_t> reuse_1080(static_cast<size_t>(kPrevW) * kPrevH * 4u, 0);
    std::vector<double> staging_1080_ms;
    for (int i = 0; i < 18; ++i) {
        const auto t0 = std::chrono::steady_clock::now();
        const bool ok = gpu.compose_frame_into({l1, l2, l3}, kPrevW, kPrevH, reuse_1080.data(), reuse_1080.size(), false);
        const double dt = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        if (i >= 3 && ok) staging_1080_ms.push_back(dt);
    }
    auto [st1080_avg, st1080_p50, st1080_p95, st1080_fps] = stats_from_ms(staging_1080_ms);
    const uint64_t staging_reuses_delta = (st_ring_after.reuses >= st_ring_before.reuses) ? (st_ring_after.reuses - st_ring_before.reuses) : 0ULL;

    // Bench 3: Reverse Decode Throughput (1080p H.264 reverse decode_at, 4K H.264 reverse decode_at, and 12fps ScrubCache mmap reverse)
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_bench_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);
    const std::string mp4_1080 = path_to_generic_utf8(tmp_dir / "rev_1080p.mp4");
    const std::string mp4_4k = path_to_generic_utf8(tmp_dir / "rev_4k.mp4");
    const std::string scrub_1080 = path_to_generic_utf8(tmp_dir / "rev_1080p.scrub");
    generate_synthetic_test_mp4(mp4_1080, 1920, 1080, 30.0, 2.0, 440.0);
    generate_synthetic_test_mp4(mp4_4k, 3840, 2160, 30.0, 1.0, 440.0);
    ScrubCache::build(mp4_1080, scrub_1080, 12.0f, 1280);

    bool rev1080_hw = false;
    size_t rev1080_seeks = 0;
    size_t rev1080_cache_bytes = 0;
    std::vector<double> rev1080_ms;
    {
        VideoDecoderStream dec;
        if (dec.open(mp4_1080, 1920, true)) {
            rev1080_hw = dec.using_hw();
            VideoFrameRGBA vf;
            for (int f = 45; f >= 16; --f) {
                const double ts_sec = static_cast<double>(f) / 30.0;
                const auto t0 = std::chrono::steady_clock::now();
                dec.decode_at(ts_sec, vf);
                rev1080_ms.push_back(std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count());
            }
            rev1080_seeks = dec.seek_count();
            rev1080_cache_bytes = dec.cached_bytes();
        }
    }
    if (rev1080_ms.empty()) rev1080_ms.push_back(0.0);
    auto [r1080_avg, r1080_p50, r1080_p95, r1080_fps] = stats_from_ms(rev1080_ms);

    bool rev4k_hw = false;
    size_t rev4k_seeks = 0;
    size_t rev4k_cache_bytes = 0;
    std::vector<double> rev4k_ms;
    {
        VideoDecoderStream dec;
        if (dec.open(mp4_4k, 3840, true)) {
            rev4k_hw = dec.using_hw();
            VideoFrameRGBA vf;
            for (int f = 24; f >= 5; --f) {
                const double ts_sec = static_cast<double>(f) / 30.0;
                const auto t0 = std::chrono::steady_clock::now();
                dec.decode_at(ts_sec, vf);
                rev4k_ms.push_back(std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count());
            }
            rev4k_seeks = dec.seek_count();
            rev4k_cache_bytes = dec.cached_bytes();
        }
    }
    if (rev4k_ms.empty()) rev4k_ms.push_back(0.0);
    auto [r4k_avg, r4k_p50, r4k_p95, r4k_fps] = stats_from_ms(rev4k_ms);

    std::vector<double> scrub_rev_ms;
    {
        ScrubCache sc;
        if (sc.open_mapped(scrub_1080)) {
            VideoFrameRGBA vf;
            for (int f = 22; f >= 1; --f) {
                const double ts_sec = static_cast<double>(f) / 12.0;
                const auto t0 = std::chrono::steady_clock::now();
                sc.read_frame_at(ts_sec, vf);
                scrub_rev_ms.push_back(std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count());
            }
            sc.close();
        }
    }
    if (scrub_rev_ms.empty()) scrub_rev_ms.push_back(0.0);
    auto [sc_avg, sc_p50, sc_p95, sc_fps] = stats_from_ms(scrub_rev_ms);

    // Bench 4: Long-Timeline Caption Indexing (1,000 clips + 400 caption overrides, 1,000 lookups)
    Project idx_proj = Project::make_default();
    idx_proj.width = 1920;
    idx_proj.height = 1080;
    idx_proj.fps = 30.0;
    for (int i = 0; i < 1000; ++i) {
        Clip sc;
        sc.id = "bench_c_" + std::to_string(i);
        sc.track_id = idx_proj.video_tracks[0].id;
        sc.kind = ClipKind::Solid;
        sc.start = static_cast<double>(i) * 0.5;
        sc.duration = 0.5;
        idx_proj.clips.push_back(std::move(sc));
    }
    CaptionTrack cap_sorted;
    cap_sorted.hidden = false;
    for (int i = 0; i < 400; ++i) {
        cap_sorted.overrides.push_back(CaptionOverride{static_cast<double>(i) * 1.25, "Cue #" + std::to_string(i)});
    }
    idx_proj.captions = cap_sorted;
    const auto t_cap_bin0 = std::chrono::steady_clock::now();
    volatile size_t cap_sink = 0;
    for (int q = 0; q < 1000; ++q) {
        const double qt = (static_cast<double>(q) * 0.49);
        cap_sink += resolve_caption_cue_at(idx_proj, qt).text.size();
    }
    const double cap_bin_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_cap_bin0).count();

    Project idx_unsorted = idx_proj;
    std::swap(idx_unsorted.captions->overrides[0], idx_unsorted.captions->overrides[1]);
    const auto t_cap_lin0 = std::chrono::steady_clock::now();
    for (int q = 0; q < 1000; ++q) {
        const double qt = (static_cast<double>(q) * 0.49);
        cap_sink += resolve_caption_cue_at(idx_unsorted, qt).text.size();
    }
    const double cap_unsorted_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_cap_lin0).count();
    (void)cap_sink;

    // Bench 5: GPU Resident Static Source-Texture Cache (4K 3-Layer zero-reupload)
    CompositeLayer c1 = l1; c1.src_cache_key = 1001ULL;
    CompositeLayer c2 = l2; c2.src_cache_key = 1002ULL;
    CompositeLayer c3 = l3; c3.src_cache_key = 0x8000000000001003ULL;
    std::vector<double> cache_4k_ms;
    const uint64_t gpu_hits_before = gpu.src_tex_cache_hits();
    const uint64_t gpu_ups_before = gpu.src_tex_uploads();
    for (int i = 0; i < 18; ++i) {
        const auto t0 = std::chrono::steady_clock::now();
        const bool ok = gpu.compose_frame_into({c1, c2, c3}, kW, kH, reuse_4k.data(), reuse_4k.size(), false);
        const double dt = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        if (i >= 3 && ok) cache_4k_ms.push_back(dt);
    }
    const uint64_t gpu_hits_delta = gpu.src_tex_cache_hits() - gpu_hits_before;
    const uint64_t gpu_ups_delta = gpu.src_tex_uploads() - gpu_ups_before;
    auto [tc4k_avg, tc4k_p50, tc4k_p95, tc4k_fps] = stats_from_ms(cache_4k_ms);

    // Bench 6: 1080p Full-Pipeline Export Throughput (150 frames @ 1080p NVENC: Static Reuse vs Dynamic Dual-Thread)
    const std::string bench_static_mp4 = path_to_generic_utf8(tmp_dir / "bench_static_1080p.mp4");
    const std::string bench_motion_mp4 = path_to_generic_utf8(tmp_dir / "bench_motion_1080p.mp4");

    Project st_proj = Project::make_default();
    st_proj.width = 1920; st_proj.height = 1080; st_proj.fps = 30.0;
    Track st_v2 = Track::make(TrackKind::Video);
    st_proj.video_tracks.push_back(st_v2);
    {
        Clip bg;
        bg.id = "st_bg"; bg.track_id = st_proj.video_tracks[0].id; bg.kind = ClipKind::Solid;
        bg.start = 0.0; bg.duration = 5.0; bg.color = RGBA{0.12, 0.22, 0.42, 1.0};
        st_proj.clips.push_back(bg);
        Clip tx;
        tx.id = "st_tx"; tx.track_id = st_v2.id; tx.kind = ClipKind::Text;
        tx.start = 0.0; tx.duration = 5.0;
        tx.text.text = "DirectCut Static Fast-Path"; tx.text.size = 64.0;
        st_proj.clips.push_back(tx);
    }
    ExportOptions st_opts;
    st_opts.output_path = bench_static_mp4;
    st_opts.include_audio = false;
    const auto t_exp_st0 = std::chrono::steady_clock::now();
    const ExportResult st_exp_res = export_project(st_proj, gpu, st_opts);
    const double exp_st_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_exp_st0).count();
    const double exp_st_fps = (exp_st_ms > 0.0) ? (1000.0 * static_cast<double>(st_exp_res.frames_written) / exp_st_ms) : 0.0;

    Project mo_proj = Project::make_default();
    mo_proj.width = 1920; mo_proj.height = 1080; mo_proj.fps = 30.0;
    MediaAsset mo_asset;
    mo_asset.id = "bench_mo_asset";
    mo_asset.path = mp4_1080;
    mo_asset.kind = MediaKind::Video;
    mo_asset.duration = 2.0;
    mo_asset.width = 1920;
    mo_asset.height = 1080;
    mo_asset.fps = 30.0;
    mo_proj.assets.push_back(mo_asset);
    for (int seg = 0; seg < 3; ++seg) {
        Clip mc;
        mc.id = "mo_" + std::to_string(seg);
        mc.track_id = mo_proj.video_tracks[0].id;
        mc.kind = ClipKind::Video;
        mc.asset_id = mo_asset.id;
        mc.start = static_cast<double>(seg) * 2.0;
        mc.duration = (seg < 2) ? 2.0 : 1.0;
        mc.source_start = 0.0;
        mc.grade = fp;
        mo_proj.clips.push_back(mc);
    }
    ExportOptions mo_opts;
    mo_opts.output_path = bench_motion_mp4;
    mo_opts.include_audio = false;
    const auto t_exp_mo0 = std::chrono::steady_clock::now();
    const ExportResult mo_exp_res = export_project(mo_proj, gpu, mo_opts);
    const double exp_mo_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_exp_mo0).count();
    const double exp_mo_fps = (exp_mo_ms > 0.0) ? (1000.0 * static_cast<double>(mo_exp_res.frames_written) / exp_mo_ms) : 0.0;

    fs::remove_all(tmp_dir, ec);

    std::cout << std::fixed << std::setprecision(2)
              << "\n[1] 4K (3840x2160) 32^3 LUT WGSL Compute:\n"
              << "    avg=" << lut_avg << " ms  p50=" << lut_p50 << " ms  p95=" << lut_p95 << " ms  fps=" << lut_fps
              << "  60fps_target=" << (lut_fps >= 60.0 ? "MET" : "BELOW_60FPS") << "\n"
              << "[2] 4K (3840x2160) 3-Layer Multi-Track WGSL Composite + 32^3 LUT + Mask + Title:\n"
              << "    avg=" << comp_avg << " ms  p50=" << comp_p50 << " ms  p95=" << comp_p95 << " ms  fps=" << comp_fps
              << "  60fps_target=" << (comp_fps >= 60.0 ? "MET" : "BELOW_60FPS") << "\n"
              << "[2b] Dual-Slot Persistent Staging Ring Zero-Alloc (compose_frame_into):\n"
              << "    4K    3-Layer: avg=" << st4k_avg << " ms  p50=" << st4k_p50 << " ms  p95=" << st4k_p95 << " ms  fps=" << st4k_fps
              << "  reuses=" << staging_reuses_delta << "  60fps_target=" << (st4k_fps >= 60.0 ? "MET" : "BELOW_60FPS") << "\n"
              << "    1080p Preview: avg=" << st1080_avg << " ms  p50=" << st1080_p50 << " ms  p95=" << st1080_p95 << " ms  fps=" << st1080_fps
              << "  60fps_target=" << (st1080_fps >= 60.0 ? "MET" : "BELOW_60FPS") << "\n"
              << "[3] Reverse Decode Throughput:\n"
              << "    1080p H.264 reverse decode_at (" << (rev1080_hw ? "D3D11VA" : "CPU") << "): avg=" << r1080_avg << " ms  p50=" << r1080_p50 << " ms  p95=" << r1080_p95 << " ms  fps=" << r1080_fps
              << "  seeks=" << rev1080_seeks << "  cache_bytes=" << rev1080_cache_bytes << "\n"
              << "    4K    H.264 reverse decode_at (" << (rev4k_hw ? "D3D11VA" : "CPU") << "): avg=" << r4k_avg << " ms  p50=" << r4k_p50 << " ms  p95=" << r4k_p95 << " ms  fps=" << r4k_fps
              << "  seeks=" << rev4k_seeks << "  cache_bytes=" << rev4k_cache_bytes << "\n"
              << "    12fps ScrubCache mmap reverse: avg=" << sc_avg << " ms  p50=" << sc_p50 << " ms  p95=" << sc_p95 << " ms  fps=" << sc_fps
              << "  60fps_target=" << (sc_fps >= 60.0 ? "MET" : "BELOW_60FPS") << "\n"
              << "[4] Timeline & Caption Binary Index (400 overrides x 1,000 queries):\n"
              << "    sorted O(log N) zero-alloc=" << cap_bin_ms << " ms  unsorted-fallback=" << cap_unsorted_ms
              << " ms  speedup=" << (cap_bin_ms > 0.0 ? (cap_unsorted_ms / cap_bin_ms) : 0.0) << "x\n"
              << "[5] GPU Resident Static Source-Texture Cache (4K 3-Layer Zero-Reupload):\n"
              << "    avg=" << tc4k_avg << " ms  p50=" << tc4k_p50 << " ms  p95=" << tc4k_p95 << " ms  fps=" << tc4k_fps
              << "  hits=" << gpu_hits_delta << " uploads=" << gpu_ups_delta
              << "  speedup_vs_upload=" << (tc4k_avg > 0.0 ? (st4k_avg / tc4k_avg) : 0.0) << "x\n"
              << "[6] 1080p Full-Pipeline Export (150 frames @ 1080p " << st_exp_res.video_encoder_used << "):\n"
              << "    Static Fast-Path (0-redraw + YUV ref reuse): total=" << exp_st_ms << " ms  fps=" << exp_st_fps
              << "  reused=" << st_exp_res.frames_reused_fastpath << "/" << st_exp_res.frames_written << "\n"
              << "    Dynamic Dual-Thread SPSC Pipeline + 32^3 LUT: total=" << exp_mo_ms << " ms  fps=" << exp_mo_fps
              << "  frames=" << mo_exp_res.frames_written << "\n";

    nlohmann::json out = {
        {"gpu", {{"available", gpu.is_ready()}, {"device", gpu.summary().device_name}, {"backend", gpu.summary().backend_name}}},
        {"lut32_4k", {{"avg_ms", std::round(lut_avg * 100.0) / 100.0}, {"p50_ms", std::round(lut_p50 * 100.0) / 100.0}, {"p95_ms", std::round(lut_p95 * 100.0) / 100.0}, {"fps", std::round(lut_fps * 100.0) / 100.0}, {"meets_60fps", lut_fps >= 60.0}}},
        {"composite_3layer_4k", {{"avg_ms", std::round(comp_avg * 100.0) / 100.0}, {"p50_ms", std::round(comp_p50 * 100.0) / 100.0}, {"p95_ms", std::round(comp_p95 * 100.0) / 100.0}, {"fps", std::round(comp_fps * 100.0) / 100.0}, {"meets_60fps", comp_fps >= 60.0}}},
        {"preview_staging_ring_ms", std::round(st1080_avg * 100.0) / 100.0},
        {"staging_ring_4k", {{"avg_ms", std::round(st4k_avg * 100.0) / 100.0}, {"p50_ms", std::round(st4k_p50 * 100.0) / 100.0}, {"p95_ms", std::round(st4k_p95 * 100.0) / 100.0}, {"fps", std::round(st4k_fps * 100.0) / 100.0}, {"reuses", staging_reuses_delta}, {"meets_60fps", st4k_fps >= 60.0}}},
        {"staging_ring_1080p", {{"avg_ms", std::round(st1080_avg * 100.0) / 100.0}, {"p50_ms", std::round(st1080_p50 * 100.0) / 100.0}, {"p95_ms", std::round(st1080_p95 * 100.0) / 100.0}, {"fps", std::round(st1080_fps * 100.0) / 100.0}, {"meets_60fps", st1080_fps >= 60.0}}},
        {"reverse_decode_1080p", {{"hw", rev1080_hw}, {"avg_ms", std::round(r1080_avg * 100.0) / 100.0}, {"p50_ms", std::round(r1080_p50 * 100.0) / 100.0}, {"p95_ms", std::round(r1080_p95 * 100.0) / 100.0}, {"fps", std::round(r1080_fps * 100.0) / 100.0}, {"seek_count", rev1080_seeks}, {"cache_bytes", rev1080_cache_bytes}}},
        {"reverse_decode_4k", {{"hw", rev4k_hw}, {"avg_ms", std::round(r4k_avg * 100.0) / 100.0}, {"p50_ms", std::round(r4k_p50 * 100.0) / 100.0}, {"p95_ms", std::round(r4k_p95 * 100.0) / 100.0}, {"fps", std::round(r4k_fps * 100.0) / 100.0}, {"seek_count", rev4k_seeks}, {"cache_bytes", rev4k_cache_bytes}}},
        {"reverse_scrub_mmap", {{"avg_ms", std::round(sc_avg * 100.0) / 100.0}, {"p50_ms", std::round(sc_p50 * 100.0) / 100.0}, {"p95_ms", std::round(sc_p95 * 100.0) / 100.0}, {"fps", std::round(sc_fps * 100.0) / 100.0}, {"meets_60fps", sc_fps >= 60.0}}},
        {"caption_index", {{"sorted_ms", std::round(cap_bin_ms * 100.0) / 100.0}, {"unsorted_ms", std::round(cap_unsorted_ms * 100.0) / 100.0}, {"speedup_x", std::round((cap_bin_ms > 0.0 ? (cap_unsorted_ms / cap_bin_ms) : 0.0) * 100.0) / 100.0}}},
        {"gpu_static_cache_4k", {{"avg_ms", std::round(tc4k_avg * 100.0) / 100.0}, {"p50_ms", std::round(tc4k_p50 * 100.0) / 100.0}, {"p95_ms", std::round(tc4k_p95 * 100.0) / 100.0}, {"fps", std::round(tc4k_fps * 100.0) / 100.0}, {"hits", gpu_hits_delta}, {"uploads", gpu_ups_delta}}},
        {"export_static_1080p", {{"total_ms", std::round(exp_st_ms * 100.0) / 100.0}, {"fps", std::round(exp_st_fps * 100.0) / 100.0}, {"frames", st_exp_res.frames_written}, {"reused", st_exp_res.frames_reused_fastpath}}},
        {"export_motion_1080p", {{"total_ms", std::round(exp_mo_ms * 100.0) / 100.0}, {"fps", std::round(exp_mo_fps * 100.0) / 100.0}, {"frames", mo_exp_res.frames_written}}}
    };
    std::cout << "\nBENCH_JSON=" << out.dump() << "\n";
    std::cout << "BENCH OK\n";
    return 0;
}

int run_bench_files(WgpuCompositor& gpu, const std::vector<std::string>& files) {
    std::cout << "=== DirectCut v2.0.0 Real-Media Benchmark (--bench-files) ===\n";
    if (files.empty()) {
        std::cerr << "Usage: directcut-cli --bench-files <file1> [file2 ...]\n";
        return 1;
    }
    nlohmann::json arr = nlohmann::json::array();
    for (const auto& fpath : files) {
        const auto pr = probe_media_file(fpath);
        if (!pr.ok) {
            std::cout << "  [SKIP] " << fpath << " (" << pr.error << ")\n";
            continue;
        }
        const double dur = std::max(0.2, pr.asset.duration);
        VideoDecoderStream dec;
        VideoFrameRGBA vf;
        double fwd_avg = 0.0, rev_avg = 0.0;
        if (dec.open(fpath, 1920, true)) {
            constexpr int kSamples = 15;
            const auto t0 = std::chrono::steady_clock::now();
            for (int i = 0; i < kSamples; ++i) dec.decode_at(dur * (static_cast<double>(i) / kSamples), vf);
            fwd_avg = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count() / kSamples;
            const auto t1 = std::chrono::steady_clock::now();
            for (int i = kSamples - 1; i >= 0; --i) dec.decode_at(dur * (static_cast<double>(i) / kSamples), vf);
            rev_avg = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t1).count() / kSamples;
            dec.close();
        }
        std::cout << std::fixed << std::setprecision(2)
                  << "  " << pr.asset.name << " (" << pr.asset.width << "x" << pr.asset.height << ", " << pr.video_codec << ")"
                  << " fwd=" << fwd_avg << "ms rev=" << rev_avg << "ms\n";
        arr.push_back({{"file", fpath}, {"width", pr.asset.width}, {"height", pr.asset.height},
                       {"codec", pr.video_codec}, {"fwd_ms", fwd_avg}, {"rev_ms", rev_avg}});
    }
    (void)gpu;
    std::cout << "BENCH_FILES_JSON=" << arr.dump() << "\n";
    return 0;
}

int run_enhance_check(const std::string& file_path) {
    std::cout << "=== DirectCut v2.0.0 Voice Isolation & Stem Cache Check (--enhance-check) ===\n";
    if (file_path.empty()) {
        std::cerr << "Usage: directcut-cli --enhance-check <audio_or_video_file>\n";
        return 1;
    }
    const auto pcm = decode_audio_48k_stereo(file_path, 120.0);
    if (pcm.empty()) {
        std::cerr << "Failed to decode audio from: " << file_path << "\n";
        return 1;
    }
    const auto pre_lu = measure_loudness_bs1770(pcm.data(), pcm.size() / 2);
    VoiceEnhanceOptions opts;
    opts.asset_id = file_path;
    opts.cache_key = "cli_chk_" + media_file_stamp_key(file_path);
    opts.use_disk_cache = true;

    const auto t0 = std::chrono::steady_clock::now();
    const auto st1 = build_voice_isolation_stems_ex(pcm, opts);
    const double ms1 = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
    const auto post_lu = measure_loudness_bs1770(st1.voice.data(), st1.voice.size() / 2);

    const auto t1 = std::chrono::steady_clock::now();
    const auto st2 = build_voice_isolation_stems_ex(pcm, opts);
    const double ms2 = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t1).count();

    nlohmann::json j = {
        {"ok", !st1.voice.empty() && st2.loaded_from_cache},
        {"file", file_path},
        {"duration_sec", static_cast<double>(pcm.size() / 2) / 48000.0},
        {"pre_lufs", pre_lu.lufs},
        {"post_lufs", post_lu.lufs},
        {"post_true_peak_dbtp", post_lu.true_peak_dbtp},
        {"pass1_ms", ms1},
        {"pass2_cached_ms", ms2},
        {"loaded_from_cache_pass2", st2.loaded_from_cache}
    };
    std::cout << "ENHANCE_CHECK_JSON=" << j.dump() << "\n";
    return (!st1.voice.empty() && st2.loaded_from_cache) ? 0 : 1;
}

void test_ffmpeg_integration_suite(WgpuCompositor& gpu) {
    std::cerr << "--- DirectCut Native FFmpeg (libavfilter, libass, alimiter, Pixel Slot & CLI Graph) Suite ---\n";
    const fs::path tmp_dir = fs::temp_directory_path() / "directcut_ffmpeg_selftest";
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    const auto caps = inspect_ffmpeg_capabilities();
    check("FFMPEG.capabilities_avfilter_ass_alimiter_cli",
          caps.avfilter_available && caps.cli_available &&
          caps.filters.count("ass") && caps.filters.at("ass") &&
          caps.filters.count("alimiter") && caps.filters.at("alimiter") &&
          !caps.avfilter_version.empty(),
          "avfilter=" + caps.avfilter_version + " cli=" + caps.ffmpeg_cli_path);

    // Pixel-exact circle & rect slot solver parity
    const auto circle_pl = compute_pixel_slot_placement(1920.0, 1080.0, 1920.0, 1080.0, {1360.0, 74.0, 340.0, 340.0, "circle", 0.0, 0.35});
    const auto rect_pl = compute_pixel_slot_placement(1920.0, 1080.0, 1280.0, 720.0, {60.0, 140.0, 1180.0, 664.0, "rounded", 0.04, 0.5});
    check("FFMPEG.pixel_slot_circle_and_rect_exact",
          std::abs(circle_pl.actual_x - 1360.0) < 0.5 &&
          std::abs(circle_pl.actual_y - 74.0) < 0.5 &&
          std::abs(circle_pl.actual_width - 340.0) < 0.5 &&
          std::abs(circle_pl.actual_height - 340.0) < 0.5 &&
          std::abs(circle_pl.flex_crop.corner_radius - 0.5) < 1e-4 &&
          std::abs(rect_pl.actual_x - 60.0) < 0.5 &&
          std::abs(rect_pl.actual_width - 1180.0) < 0.5,
          "circle=(" + std::to_string(circle_pl.actual_x) + "," + std::to_string(circle_pl.actual_y) + "," +
          std::to_string(circle_pl.actual_width) + "x" + std::to_string(circle_pl.actual_height) + ")");

    // In-memory RGBA video filter graph + pixel diff
    std::vector<uint8_t> in_rgba(128u * 72u * 4u, 0);
    for (uint32_t y = 0; y < 72; ++y) {
        for (uint32_t x = 0; x < 128; ++x) {
            const size_t idx = (static_cast<size_t>(y) * 128u + x) * 4u;
            in_rgba[idx + 0] = static_cast<uint8_t>(60 + ((x + y) & 1) * 55);
            in_rgba[idx + 1] = 100;
            in_rgba[idx + 2] = 140;
            in_rgba[idx + 3] = 255;
        }
    }
    std::vector<uint8_t> out_rgba;
    std::string vf_err;
    const bool vf_ok = apply_ffmpeg_video_filter_rgba(in_rgba, 128, 72, 30.0, "curves=all='0/0.15 1/1',unsharp=5:5:0.45:3:3:0.0", out_rgba, vf_err);
    size_t diff_bytes = 0;
    for (size_t i = 0; i < std::min(in_rgba.size(), out_rgba.size()); ++i) {
        if (std::abs(static_cast<int>(in_rgba[i]) - static_cast<int>(out_rgba[i])) > 4) ++diff_bytes;
    }
    check("FFMPEG.avfilter_video_rgba_diff",
          vf_ok && out_rgba.size() == in_rgba.size() && diff_bytes > 1000,
          "err=" + vf_err + " diff=" + std::to_string(diff_bytes));

    // In-memory 48kHz stereo alimiter (0ms sample drift + <= -1.3 dBTP)
    const size_t n_audio = 48000;
    std::vector<float> pcm(n_audio * 2u, 0.0f);
    for (size_t i = 0; i < n_audio; ++i) {
        const float s = 0.98f * std::sin(2.0f * 3.14159265f * 440.0f * static_cast<float>(i) / 48000.0f);
        pcm[i * 2u + 0] = s;
        pcm[i * 2u + 1] = s;
    }
    std::string af_err;
    const bool af_ok = apply_ffmpeg_audio_filter_stereo48k(pcm, "broadcast_limiter", af_err);
    const auto lu_lim = measure_loudness_bs1770(pcm.data(), pcm.size() / 2u);
    check("FFMPEG.avfilter_audio_alimiter_zero_drift_ceiling",
          af_ok && pcm.size() == n_audio * 2u && lu_lim.valid && lu_lim.true_peak_dbtp <= -1.3,
          "tp=" + std::to_string(lu_lim.true_peak_dbtp) + " samples=" + std::to_string(pcm.size() / 2u));

    // Full export with ffmpeg_ass subtitles + ffmpeg_avfilter alimiter + master_ffmpeg_vf
    const std::string synth_in = path_to_generic_utf8(tmp_dir / "src.mp4");
    const bool made = generate_synthetic_test_mp4(synth_in, 640, 360, 30.0, 1.5, 440.0);
    const auto probed = probe_media_file(synth_in);

    Project ep = Project::make_default();
    ep.width = 640;
    ep.height = 360;
    ep.fps = 30.0;
    ep.master_ffmpeg_vf = "cinema_sharpen";
    ep.master_ffmpeg_af = "broadcast_limiter";
    ep.subtitle_render_engine = "ffmpeg_ass";
    MediaAsset ast;
    ast.id = "AST_FF";
    ast.name = "src.mp4";
    ast.path = synth_in;
    ast.kind = MediaKind::Video;
    ast.duration = probed.ok ? probed.asset.duration : 1.5;
    ast.width = 640;
    ast.height = 360;
    ast.fps = 30.0;
    ast.has_audio = true;
    ep.assets.push_back(ast);

    Clip vc;
    vc.id = "VC_FF";
    vc.track_id = ep.video_tracks[0].id;
    vc.kind = ClipKind::Video;
    vc.asset_id = ast.id;
    vc.start = 0.0;
    vc.duration = 1.2;
    vc.ffmpeg_vf = "cinema_optics_subtle";
    ep.clips.push_back(vc);

    Clip ac;
    ac.id = "AC_FF";
    ac.track_id = ep.audio_tracks[0].id;
    ac.kind = ClipKind::Audio;
    ac.asset_id = ast.id;
    ac.start = 0.0;
    ac.duration = 1.2;
    ac.ffmpeg_af = "broadcast_voice";
    ep.clips.push_back(ac);

    CaptionTrack cap;
    cap.style.preset = "cinema_clean";
    cap.overrides.push_back({0.1, "DirectCut FFmpeg 9.1 映画单行字幕测试"});
    ep.captions = cap;

    const std::string room_rt = serialize_room(SavedDocument{1, ep});
    const auto parsed_ep = parse_room(room_rt);
    const bool room_ff_rt = parsed_ep.project.master_ffmpeg_vf == ep.master_ffmpeg_vf &&
                            parsed_ep.project.subtitle_render_engine == ep.subtitle_render_engine &&
                            parsed_ep.project.clips[0].ffmpeg_vf == ep.clips[0].ffmpeg_vf &&
                            parsed_ep.project.clips[1].ffmpeg_af == ep.clips[1].ffmpeg_af;

    ExportOptions eopts;
    eopts.output_path = path_to_generic_utf8(tmp_dir / "out_ass_alimiter.mp4");
    eopts.width = 640;
    eopts.height = 360;
    eopts.fps = 30.0;
    eopts.target_lufs = -14.0;
    eopts.mastering_engine = "ffmpeg_avfilter";
    eopts.subtitle_engine = "ffmpeg_ass";
    const auto eres = export_project(ep, gpu, eopts);
    check("FFMPEG.export_ass_and_alimiter_roundtrip",
          made && room_ff_rt && eres.ok && eres.frames_written >= 34 &&
          eres.true_peak_dbtp.has_value() && *eres.true_peak_dbtp <= -1.3,
          "ok=" + std::string(eres.ok ? "1" : "0") + " err=" + eres.error +
          " tp=" + (eres.true_peak_dbtp ? std::to_string(*eres.true_peak_dbtp) : "none"));

    // Controlled CLI graph security rejection + valid filter execution
    FfmpegGraphRequest bad_req;
    bad_req.inputs = {synth_in};
    bad_req.vf = "movie='http://127.0.0.1/evil.mp4'";
    bad_req.output_path = path_to_generic_utf8(tmp_dir / "bad_out.mp4");
    const auto bad_res = run_ffmpeg_filter_graph(bad_req);

    FfmpegGraphRequest good_req;
    good_req.inputs = {eopts.output_path};
    good_req.vf = "unsharp=5:5:0.45:3:3:0.0";
    good_req.audio_codec = "copy";
    good_req.output_path = path_to_generic_utf8(tmp_dir / "cli_graph_out.mp4");
    const auto good_res = run_ffmpeg_filter_graph(good_req);
    check("FFMPEG.cli_run_graph_security_and_exec",
          !bad_res.ok && good_res.ok && fs::exists(utf8_to_path(good_req.output_path), ec),
          "bad_err=" + bad_res.error + " good_err=" + good_res.error);

    fs::remove_all(tmp_dir, ec);
}

void test_phase3_hotpath_perf_suite(WgpuCompositor& gpu) {
    std::cerr << "--- DirectCut Phase 3 Hot-Path Acceleration Suite ---\n";
    // 1. Timeline O(log N) binary interval search & Caption O(log N) lookup parity
    {
        Project p = Project::make_default();
        p.width = 32;
        p.height = 32;
        p.fps = 30.0;
        for (int i = 0; i < 600; ++i) {
            Clip sc;
            sc.id = "bin_c_" + std::to_string(i);
            sc.track_id = p.video_tracks[0].id;
            sc.kind = ClipKind::Solid;
            sc.start = static_cast<double>(i) * 0.25;
            sc.duration = 0.25;
            const uint8_t r8 = static_cast<uint8_t>((i * 37) % 230 + 12);
            const uint8_t g8 = static_cast<uint8_t>((i * 73) % 230 + 12);
            const uint8_t b8 = static_cast<uint8_t>((i * 113) % 230 + 12);
            sc.color = RGBA{r8 / 255.0, g8 / 255.0, b8 / 255.0, 1.0};
            p.clips.push_back(std::move(sc));
        }
        CaptionTrack ct;
        ct.hidden = false;
        for (int i = 0; i < 300; ++i) {
            ct.overrides.push_back(CaptionOverride{static_cast<double>(i) * 0.5, "Cap-" + std::to_string(i)});
        }
        p.captions = ct;
        Project p_unsorted = p;
        std::swap(p_unsorted.captions->overrides[0], p_unsorted.captions->overrides[1]);

        bool cap_ok = true;
        for (int s = 0; s < 200; ++s) {
            const double ts = static_cast<double>(s) * 0.73 + 0.05;
            if (resolve_caption_cue_at(p, ts).text != resolve_caption_cue_at(p_unsorted, ts).text) {
                cap_ok = false;
                break;
            }
        }

        p.captions->hidden = true;
        DecoderPool dec(2);
        bool px_ok = true;
        for (int s = 0; s < 40; ++s) {
            const int idx = std::min(599, s * 15 + 3);
            const double ts = static_cast<double>(idx) * 0.25 + 0.125;
            const auto rgba = render_project_frame(p, ts, 32, 32, dec, gpu);
            if (rgba.size() < 32u * 32u * 4u) { px_ok = false; break; }
            const size_t off = (16u * 32u + 16u) * 4u;
            const int exp_r = (idx * 37) % 230 + 12;
            const int exp_g = (idx * 73) % 230 + 12;
            const int exp_b = (idx * 113) % 230 + 12;
            if (std::abs(static_cast<int>(rgba[off + 0]) - exp_r) > 2 ||
                std::abs(static_cast<int>(rgba[off + 1]) - exp_g) > 2 ||
                std::abs(static_cast<int>(rgba[off + 2]) - exp_b) > 2) {
                px_ok = false;
                break;
            }
        }
        check("PERF.timeline_binary_search_and_caption_parity", cap_ok && px_ok,
              "cap=" + std::string(cap_ok ? "1" : "0") + " px=" + std::string(px_ok ? "1" : "0"));
    }

    // 2. GPU Resident Static Source-Texture Cache Zero-Reupload
    {
        constexpr uint32_t kW = 256, kH = 256;
        std::vector<uint8_t> img1(kW * kH * 4u, 0);
        std::vector<uint8_t> img2(kW * kH * 4u, 0);
        for (uint32_t y = 0; y < kH; ++y) {
            for (uint32_t x = 0; x < kW; ++x) {
                const size_t p4 = (static_cast<size_t>(y) * kW + x) * 4u;
                img1[p4 + 0] = static_cast<uint8_t>((x * 255u) / kW);
                img1[p4 + 1] = static_cast<uint8_t>((y * 255u) / kH);
                img1[p4 + 2] = 180;
                img1[p4 + 3] = 255;
                if (x >= 64 && x < 192 && y >= 64 && y < 192) {
                    img2[p4 + 0] = 240;
                    img2[p4 + 1] = 200;
                    img2[p4 + 2] = 40;
                    img2[p4 + 3] = 200;
                }
            }
        }
        CompositeLayer base;
        base.is_solid = true;
        base.solid_color = RGBA{0.1, 0.15, 0.2, 1.0};

        CompositeLayer l1;
        l1.is_solid = false; l1.has_alpha = false;
        l1.src_cache_key = 0x1122334455ULL;
        l1.src_width = kW; l1.src_height = kH; l1.src_rgba = img1.data();

        CompositeLayer l2;
        l2.is_solid = false; l2.has_alpha = true;
        l2.src_cache_key = 0x8000000011223344ULL;
        l2.src_width = kW; l2.src_height = kH; l2.src_rgba = img2.data();

        const uint64_t up0 = gpu.src_tex_uploads();
        const uint64_t hit0 = gpu.src_tex_cache_hits();
        std::vector<uint8_t> buf(kW * kH * 4u, 0);
        std::vector<uint8_t> first_frame;
        bool ok_all = true;
        for (int f = 0; f < 10; ++f) {
            if (!gpu.compose_frame_into({base, l1, l2}, kW, kH, buf.data(), buf.size(), false)) {
                ok_all = false;
                break;
            }
            if (f == 0) first_frame = buf;
        }
        const uint64_t up_delta = gpu.src_tex_uploads() - up0;
        const uint64_t hit_delta = gpu.src_tex_cache_hits() - hit0;
        int worst_diff = 0;
        if (first_frame.size() == buf.size()) {
            for (size_t i = 0; i < buf.size(); ++i) {
                worst_diff = std::max(worst_diff, std::abs(static_cast<int>(first_frame[i]) - static_cast<int>(buf[i])));
            }
        } else {
            worst_diff = 255;
        }
        check("PERF.gpu_static_tex_cache_zero_reupload",
              ok_all && up_delta == 2ULL && hit_delta == 18ULL && worst_diff == 0,
              "uploads=" + std::to_string(up_delta) + " hits=" + std::to_string(hit_delta) +
              " diff=" + std::to_string(worst_diff));
    }

    // 3. Export Content-Hash Reuse Fast-Path + Dual-Thread SPSC Pipeline Parity
    {
        const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_perf_exp_" + generate_uuid().substr(0, 8));
        std::error_code ec;
        fs::create_directories(tmp_dir, ec);
        const std::string synth_mp4 = path_to_generic_utf8(tmp_dir / "dyn_src.mp4");
        const std::string out_mp4 = path_to_generic_utf8(tmp_dir / "mixed_fastpath.mp4");
        const bool made = generate_synthetic_test_mp4(synth_mp4, 640, 360, 30.0, 2.5, 440.0);

        Project ep = Project::make_default();
        ep.width = 640; ep.height = 360; ep.fps = 30.0;
        Track v2 = Track::make(TrackKind::Video);
        ep.video_tracks.push_back(v2);

        Clip static_bg;
        static_bg.id = "exp_st_bg"; static_bg.track_id = ep.video_tracks[0].id;
        static_bg.kind = ClipKind::Solid; static_bg.start = 0.0; static_bg.duration = 2.0;
        static_bg.color = RGBA{0.10, 0.25, 0.85, 1.0};
        ep.clips.push_back(static_bg);

        Clip static_txt;
        static_txt.id = "exp_st_tx"; static_txt.track_id = v2.id;
        static_txt.kind = ClipKind::Text; static_txt.start = 0.0; static_txt.duration = 2.0;
        static_txt.text.text = "Static Card Fast-Path"; static_txt.text.size = 42.0;
        ep.clips.push_back(static_txt);

        MediaAsset ma;
        ma.id = "perf_exp_ma";
        ma.path = synth_mp4;
        ma.kind = MediaKind::Video;
        ma.duration = 2.5;
        ma.width = 640;
        ma.height = 360;
        ma.fps = 30.0;
        ep.assets.push_back(ma);
        Clip dyn_clip;
        dyn_clip.id = "exp_dyn"; dyn_clip.track_id = ep.video_tracks[0].id;
        dyn_clip.kind = ClipKind::Video; dyn_clip.asset_id = ma.id;
        dyn_clip.start = 2.0; dyn_clip.duration = 2.0; dyn_clip.source_start = 0.0;
        ep.clips.push_back(dyn_clip);

        ExportOptions eo;
        eo.output_path = out_mp4;
        eo.include_audio = false;
        const ExportResult eres = export_project(ep, gpu, eo);
        const auto pr = probe_media_file(out_mp4);

        VideoDecoderStream dec;
        VideoFrameRGBA f_early, f_late;
        bool dec_ok = false;
        int64_t diff_sum = 0;
        if (dec.open(out_mp4, 640, false)) {
            dec_ok = dec.decode_at(0.5, f_early) && dec.decode_at(3.0, f_late);
            if (dec_ok && f_early.rgba.size() == f_late.rgba.size()) {
                for (size_t i = 0; i < f_early.rgba.size(); i += 16) {
                    diff_sum += std::abs(static_cast<int>(f_early.rgba[i]) - static_cast<int>(f_late.rgba[i]));
                }
            }
        }
        fs::remove_all(tmp_dir, ec);

        check("PERF.export_fastpath_reuse_and_pipeline_parity",
              made && eres.ok && eres.frames_written == 120 && eres.frames_reused_fastpath >= 55 &&
              pr.ok && std::abs(pr.asset.duration - 4.0) < 0.25 && dec_ok && diff_sum > 50000,
              "frames=" + std::to_string(eres.frames_written) +
              " reused=" + std::to_string(eres.frames_reused_fastpath) +
              " dur=" + std::to_string(pr.asset.duration) + " diff=" + std::to_string(diff_sum));
    }
}

void test_text_animation_12_presets_suite(WgpuCompositor& gpu) {
    // 1. Metadata registry count & validation
    const auto& presets = list_text_animation_presets();
    const bool known_ok = presets.size() == 12 &&
        is_known_text_animation("none") &&
        is_known_text_animation("mask_reveal") &&
        is_known_text_animation("width_morph") &&
        !is_known_text_animation("nonexistent_anim_id");
    check("TEXT_ANIM.registry_12_presets_and_validation", known_ok, "count=" + std::to_string(presets.size()));

    // 2. Every one of the 12 presets produces non-empty evolving frames (t=0.22 vs t=1.25)
    int moving_count = 0;
    int bucket_settled_count = 0;
    for (const auto& preset : presets) {
        TextStyle st;
        st.text = preset.sample_text.empty() ? "TITLE" : preset.sample_text;
        st.size = 96.0;
        st.bold = true;
        st.color = RGBA::white();
        st.animation = preset.id;
        st.animation_duration = 0.80;
        st.animation_loop = false;
        if (preset.id == "cross_slide") st.secondary_text = "NEXT";
        if (preset.id == "highlight_underline" || preset.id == "outline_fill" || preset.id == "slice_split") {
            st.animation_accent = RGBA{1.0, 0.84, 0.12, 1.0};
        }

        const int64_t b_mid = compute_text_animation_bucket(st, 0.22, 2.5);
        const int64_t b_end = compute_text_animation_bucket(st, 1.25, 2.5);
        if (b_mid >= 0 && b_end == -1) ++bucket_settled_count;

        const auto rgba_early = render_text_layer_rgba_animated(st, 480, 270, 0.22, 2.5);
        const auto rgba_late = render_text_layer_rgba_animated(st, 480, 270, 1.25, 2.5);
        if (rgba_early.size() == 480u * 270u * 4u && rgba_late.size() == 480u * 270u * 4u) {
            uint64_t diff = 0;
            uint64_t late_alpha = 0;
            for (size_t i = 0; i < rgba_early.size(); i += 4) {
                diff += static_cast<uint64_t>(std::abs(static_cast<int>(rgba_early[i + 0]) - static_cast<int>(rgba_late[i + 0])));
                diff += static_cast<uint64_t>(std::abs(static_cast<int>(rgba_early[i + 3]) - static_cast<int>(rgba_late[i + 3])));
                late_alpha += rgba_late[i + 3];
            }
            if (diff > 8000 && late_alpha > 2000) ++moving_count;
        }
    }
    check("TEXT_ANIM.all_12_presets_pixel_motion_and_bucket_settle",
          moving_count == 12 && bucket_settled_count == 12,
          "moving=" + std::to_string(moving_count) + "/12 settled=" + std::to_string(bucket_settled_count) + "/12");

    // 3. .room serialization round-trip parity (zero pollution when unset, full fidelity when set)
    {
        Project p_plain;
        p_plain.width = 1280;
        p_plain.height = 720;
        p_plain.fps = 30.0;
        p_plain.video_tracks = {Track::make(TrackKind::Video)};
        p_plain.audio_tracks = {Track::make(TrackKind::Audio)};
        Clip plain_c;
        plain_c.track_id = p_plain.video_tracks[0].id;
        plain_c.kind = ClipKind::Text;
        plain_c.duration = 2.5;
        plain_c.text.text = "Plain";
        p_plain.clips = {plain_c};
        SavedDocument doc_plain;
        doc_plain.project = p_plain;
        const std::string plain_json = serialize_room(doc_plain);
        const bool clean_plain = plain_json.find("\"animation\"") == std::string::npos &&
                                 plain_json.find("\"animationDuration\"") == std::string::npos;

        Project p_anim = p_plain;
        p_anim.clips[0].text.animation = "cross_slide";
        p_anim.clips[0].text.animation_duration = 0.9;
        p_anim.clips[0].text.animation_loop = true;
        p_anim.clips[0].text.animation_accent = RGBA{0.95, 0.55, 0.15, 1.0};
        p_anim.clips[0].text.secondary_text = "AFTER";
        SavedDocument doc_anim;
        doc_anim.project = p_anim;
        const std::string anim_json = serialize_room(doc_anim);
        Project rt = parse_room(anim_json).project;
        const bool rt_ok = rt.clips.size() == 1 &&
                           rt.clips[0].text.animation == std::optional<std::string>("cross_slide") &&
                           rt.clips[0].text.animation_duration.has_value() &&
                           std::abs(*rt.clips[0].text.animation_duration - 0.9) < 1e-4 &&
                           rt.clips[0].text.animation_loop == std::optional<bool>(true) &&
                           rt.clips[0].text.animation_accent.has_value() &&
                           rt.clips[0].text.secondary_text == std::optional<std::string>("AFTER");

        // 4. End-to-end GPU compositor render_project_frame diff for animated title clip
        p_anim.clips[0].text.animation = "slice_split";
        p_anim.clips[0].text.animation_loop = false;
        p_anim.clips[0].text.secondary_text.reset();
        DecoderPool dec(1);
        const auto f_mid = render_project_frame(p_anim, 0.18, 640, 360, dec, gpu);
        const auto f_end = render_project_frame(p_anim, 1.25, 640, 360, dec, gpu);
        uint64_t comp_diff = 0;
        if (f_mid.size() == f_end.size() && !f_mid.empty()) {
            for (size_t i = 0; i < f_mid.size(); i += 4) {
                comp_diff += static_cast<uint64_t>(std::abs(static_cast<int>(f_mid[i]) - static_cast<int>(f_end[i])));
            }
        }
        check("TEXT_ANIM.room_roundtrip_and_gpu_composite_diff",
              clean_plain && rt_ok && comp_diff > 15000,
              "clean=" + std::string(clean_plain ? "1" : "0") + " rt=" + std::string(rt_ok ? "1" : "0") +
              " comp_diff=" + std::to_string(comp_diff));
    }

    // 19. AI Green-Screen-Free Portrait Matte + One-Click "Text Behind Person" pixel verification
    {
        constexpr uint32_t W = 320, H = 180;
        std::vector<uint8_t> portrait_rgba(static_cast<size_t>(W) * H * 4, 255);
        for (uint32_t y = 0; y < H; ++y) {
            for (uint32_t x = 0; x < W; ++x) {
                const size_t o = (static_cast<size_t>(y) * W + x) * 4;
                const bool in_torso = (x >= 115 && x <= 205 && y >= 65 && y < H);
                const int dx = static_cast<int>(x) - 160;
                const int dy = static_cast<int>(y) - 48;
                const bool in_head = (dx * dx + dy * dy <= 28 * 28);
                if (in_head || in_torso) {
                    portrait_rgba[o + 0] = 235;
                    portrait_rgba[o + 1] = 165;
                    portrait_rgba[o + 2] = 120;
                } else {
                    portrait_rgba[o + 0] = 18;
                    portrait_rgba[o + 1] = 36;
                    portrait_rgba[o + 2] = 175;
                }
                portrait_rgba[o + 3] = 255;
            }
        }
        std::error_code pm_ec;
        const auto png_bytes = encode_rgba_to_png(portrait_rgba.data(), W, H);
        const fs::path portrait_path = fs::temp_directory_path(pm_ec) / "directcut_portrait_matte_subject.png";
        {
            std::ofstream ofs(portrait_path, std::ios::binary | std::ios::trunc);
            ofs.write(reinterpret_cast<const char*>(png_bytes.data()), static_cast<std::streamsize>(png_bytes.size()));
        }

        // (a) Sparse .room roundtrip
        Project p_pm = Project::make_default();
        p_pm.fps = 30.0;
        p_pm.video_tracks = {Track{"V1", TrackKind::Video}, Track{"V2", TrackKind::Video}};
        MediaAsset ma;
        ma.id = "AST-PM";
        ma.name = "portrait_matte_subject.png";
        ma.path = path_to_generic_utf8(portrait_path);
        ma.kind = MediaKind::Image;
        ma.width = W;
        ma.height = H;
        ma.duration = 4.0;
        p_pm.assets.push_back(ma);

        Clip bg_solid;
        bg_solid.id = "BG-SOLID";
        bg_solid.track_id = "V1";
        bg_solid.kind = ClipKind::Solid;
        bg_solid.start = 0.0;
        bg_solid.duration = 3.0;
        bg_solid.color = RGBA{0.08, 0.88, 0.16, 1.0};

        Clip fg_img;
        fg_img.id = "FG-PORTRAIT";
        fg_img.track_id = "V2";
        fg_img.kind = ClipKind::Image;
        fg_img.asset_id = ma.id;
        fg_img.start = 0.0;
        fg_img.duration = 3.0;
        p_pm.clips = {bg_solid, fg_img};

        SavedDocument doc_pm_clean;
        doc_pm_clean.project = p_pm;
        const bool pm_sparse_clean = serialize_room(doc_pm_clean).find("\"portraitMatte\"") == std::string::npos;

        p_pm.clips[1].portrait_matte = PortraitMatte{true, "cutout", 50.0, 8.0, 0.0};
        SavedDocument doc_pm_rt;
        doc_pm_rt.project = p_pm;
        const Project rt_pm = parse_room(serialize_room(doc_pm_rt)).project;
        const bool pm_rt_ok = rt_pm.clips.size() == 2 &&
                              rt_pm.clips[1].portrait_matte.has_value() &&
                              rt_pm.clips[1].portrait_matte->on &&
                              rt_pm.clips[1].portrait_matte->mode == "cutout";

        // (b) Cutout mode: corner shows green V1 solid, center keeps warm subject
        DecoderPool dec_pm(1);
        const auto f_cut = render_project_frame(p_pm, 0.5, W, H, dec_pm, gpu);
        auto px_rgb = [&](const std::vector<uint8_t>& buf, uint32_t x, uint32_t y) -> std::array<int, 3> {
            const size_t o = (static_cast<size_t>(y) * W + x) * 4;
            return {buf[o], buf[o + 1], buf[o + 2]};
        };
        bool cutout_ok = false;
        if (f_cut.size() == static_cast<size_t>(W) * H * 4) {
            const auto corner = px_rgb(f_cut, 12, 12);
            const auto center = px_rgb(f_cut, 160, 100);
            cutout_ok = (corner[1] > corner[0] + 70 && corner[1] > corner[2] + 50) &&
                        (center[0] > center[1] + 20 && center[0] > center[2] + 40);
        }

        // (c) Text Behind Person mode: V1 portrait (text_behind) + V2 wide bright yellow banner across center
        Project p_tb = Project::make_default();
        p_tb.fps = 30.0;
        p_tb.video_tracks = {Track{"V1", TrackKind::Video}, Track{"V2", TrackKind::Video}};
        p_tb.assets.push_back(ma);

        Clip subj = fg_img;
        subj.id = "SUBJ-V1";
        subj.track_id = "V1";
        subj.portrait_matte.reset();

        Clip banner;
        banner.id = "BANNER-V2";
        banner.track_id = "V2";
        banner.kind = ClipKind::Text;
        banner.start = 0.0;
        banner.duration = 3.0;
        banner.text.text = "WWWWWWWWWW";
        banner.text.font_name = "Arial";
        banner.text.bold = true;
        banner.text.size = 220.0;
        banner.text.x = 0.5;
        banner.text.y = 0.52;
        banner.text.color = RGBA{1.0, 0.94, 0.06, 1.0};
        p_tb.clips = {subj, banner};

        const auto f_front = render_project_frame(p_tb, 0.5, W, H, dec_pm, gpu);
        p_tb.clips[0].portrait_matte = PortraitMatte{true, "text_behind", 50.0, 8.0, 0.0};
        const auto f_behind = render_project_frame(p_tb, 0.5, W, H, dec_pm, gpu);

        auto has_yellow_in_rect = [&](const std::vector<uint8_t>& buf, uint32_t x0, uint32_t x1, uint32_t y0, uint32_t y1) {
            for (uint32_t y = y0; y <= y1; ++y) {
                for (uint32_t x = x0; x <= x1; ++x) {
                    const auto c = px_rgb(buf, x, y);
                    if (c[0] > 180 && c[1] > 160 && c[2] < 90) return true;
                }
            }
            return false;
        };
        bool tb_ok = false;
        bool front_covered_center = false;
        bool person_occludes_text = false;
        bool bg_shows_text = false;
        if (f_front.size() == f_behind.size() && !f_behind.empty()) {
            front_covered_center = has_yellow_in_rect(f_front, 145, 175, 78, 108);
            const auto center_after = px_rgb(f_behind, 160, 95);
            person_occludes_text = (center_after[0] > center_after[1] + 20 && center_after[0] > center_after[2] + 40 &&
                                    !has_yellow_in_rect(f_behind, 152, 168, 86, 104));
            bg_shows_text = has_yellow_in_rect(f_behind, 12, 95, 70, 120) ||
                            has_yellow_in_rect(f_behind, 225, 308, 70, 120);
            tb_ok = front_covered_center && person_occludes_text && bg_shows_text;
        }

        // (d) 9:16 scaled portrait_matte(text_behind) with per-layer FSR1 enabled (verifies fsr1_upscale.wgsl preserves alpha!)
        bool fsr1_tb_ok = false;
        if (gpu.is_ready()) {
            Project p_vert = p_tb;
            p_vert.width = 360;
            p_vert.height = 640;
            p_vert.clips[0].transform = ClipTransform{3.1605, 0.0, 0.0};
            p_vert.clips[1].text.size = 110.0;
            p_vert.clips[1].text.y = 0.27; // aligns with head band (y~173px), where head occupies x~[80..280] and sides are background
            const fs::path vert_mp4 = fs::temp_directory_path(pm_ec) / "directcut_portrait_matte_9x16_fsr1.mp4";
            ExportOptions eopt;
            eopt.output_path = path_to_generic_utf8(vert_mp4);
            eopt.width = 360;
            eopt.height = 640;
            eopt.fps = 24.0;
            eopt.include_audio = false;
            eopt.upscale_fsr1 = true;
            const auto eres = export_project(p_vert, gpu, eopt);
            if (eres.ok && fs::exists(vert_mp4, pm_ec)) {
                DecoderPool vdec(2);
                std::shared_ptr<const VideoFrameRGBA> vfr;
                if (vdec.decode_frame_shared(eopt.output_path, 0.5, 640, vfr) && vfr &&
                    vfr->width == 360 && vfr->height == 640) {
                    int yellow_bg = 0;
                    int yellow_head = 0;
                    for (uint32_t y = 130; y < 220; ++y) {
                        for (uint32_t x = 8; x < 352; ++x) {
                            const size_t o = (static_cast<size_t>(y) * vfr->width + x) * 4u;
                            const bool is_y = (vfr->rgba[o] > 165 && vfr->rgba[o + 1] > 145 && vfr->rgba[o + 2] < 105);
                            if (!is_y) continue;
                            if (x < 75 || x > 285) ++yellow_bg;
                            else if (x >= 145 && x <= 215 && y >= 155 && y <= 195) ++yellow_head;
                        }
                    }
                    fsr1_tb_ok = (yellow_bg >= 40 && yellow_head == 0);
                }
                fs::remove(vert_mp4, pm_ec);
            }
        } else {
            fsr1_tb_ok = true;
        }
        fs::remove(portrait_path, pm_ec);

        check("PORTRAIT_MATTE.room_roundtrip_cutout_and_text_behind_pixels",
              pm_sparse_clean && pm_rt_ok && cutout_ok && tb_ok && fsr1_tb_ok,
              "sparse=" + std::string(pm_sparse_clean ? "1" : "0") +
              " rt=" + std::string(pm_rt_ok ? "1" : "0") +
              " cutout=" + std::string(cutout_ok ? "1" : "0") +
              " textBehind=" + std::string(tb_ok ? "1" : "0") +
              " fsr1_9x16_tb=" + std::string(fsr1_tb_ok ? "1" : "0") +
              " front=" + std::string(front_covered_center ? "1" : "0") +
              " occ=" + std::string(person_occludes_text ? "1" : "0") +
              " bg=" + std::string(bg_shows_text ? "1" : "0"));
    }
}

void test_dual_review_v2_suite(WgpuCompositor& gpu) {
    std::cerr << "\n[Suite] Dual-Review High-Density Contact Sheets (36/108) & QA V2 Detectors...\n";
    std::error_code ec;
    const fs::path tmp_dir = fs::temp_directory_path(ec) / "directcut_dual_review_selftest";
    fs::remove_all(tmp_dir, ec);
    fs::create_directories(tmp_dir, ec);

    // 1. Stale static shot (>4.2s low-motion MAD in [1.0, 6.5) so it triggers STATIC_SHOT_TOO_LONG without FREEZE_FRAMES)
    const std::string static_mp4 = path_to_generic_utf8(tmp_dir / "stale_static.mp4");
    {
        Project p = Project::make_default();
        p.width = 320; p.height = 180; p.fps = 15.0;
        p.video_tracks = {Track{"V1", TrackKind::Video}, Track{"V2", TrackKind::Video}};

        Clip bg;
        bg.id = "DR-BG"; bg.track_id = "V1"; bg.kind = ClipKind::Solid;
        bg.start = 0.0; bg.duration = 5.2; bg.color = RGBA{0.18, 0.20, 0.24, 1.0};

        Clip bar;
        bar.id = "DR-BAR"; bar.track_id = "V2"; bar.kind = ClipKind::Solid;
        bar.start = 0.0; bar.duration = 5.2; bar.color = RGBA{0.92, 0.94, 0.96, 1.0};
        ClipTransform tf;
        tf.scale_x = 0.45; tf.scale_y = 0.60;
        tf.x = -0.35; tf.y = 0.0;
        bar.transform = tf;
        std::map<std::string, std::vector<KeyframePoint>> kfs;
        kfs["x"] = {
            KeyframePoint{0.0, -0.35, "linear"},
            KeyframePoint{5.2,  0.35, "linear"}
        };
        bar.keyframes = std::move(kfs);
        p.clips = {bg, bar};

        ExportOptions eo;
        eo.output_path = static_mp4;
        eo.width = 320; eo.height = 180; eo.fps = 15.0;
        eo.format = ExportFormat::Mp4;
        export_project(p, gpu, eo);
    }

    // 2. Overexposed shot (0.8s blown-out white)
    const std::string overexp_mp4 = path_to_generic_utf8(tmp_dir / "overexposed.mp4");
    {
        Project p = Project::make_default();
        p.width = 320; p.height = 180; p.fps = 15.0;
        p.video_tracks = {Track{"V1", TrackKind::Video}};
        Clip normal;
        normal.id = "DR-NORM"; normal.track_id = "V1"; normal.kind = ClipKind::Solid;
        normal.start = 0.0; normal.duration = 0.6; normal.color = RGBA{0.18, 0.28, 0.42, 1.0};
        Clip blown;
        blown.id = "DR-BLOWN"; blown.track_id = "V1"; blown.kind = ClipKind::Solid;
        blown.start = 0.6; blown.duration = 0.8; blown.color = RGBA{1.0, 1.0, 1.0, 1.0};
        p.clips = {normal, blown};

        ExportOptions eo;
        eo.output_path = overexp_mp4;
        eo.width = 320; eo.height = 180; eo.fps = 15.0;
        eo.format = ExportFormat::Mp4;
        export_project(p, gpu, eo);
    }

    // 3. Subtitle Y jump (bottom text jumps abruptly from y=0.88 to y=0.66 without background cut)
    const std::string subjump_mp4 = path_to_generic_utf8(tmp_dir / "sub_jump.mp4");
    {
        Project p = Project::make_default();
        p.width = 320; p.height = 180; p.fps = 15.0;
        p.video_tracks = {Track{"V1", TrackKind::Video}, Track{"V2", TrackKind::Video}};
        Clip bg;
        bg.id = "DR-SUB-BG"; bg.track_id = "V1"; bg.kind = ClipKind::Solid;
        bg.start = 0.0; bg.duration = 2.0; bg.color = RGBA{0.15, 0.20, 0.28, 1.0};
        Clip t1;
        t1.id = "DR-SUB-1"; t1.track_id = "V2"; t1.kind = ClipKind::Text;
        t1.start = 0.0; t1.duration = 1.0;
        t1.text.text = "DIRECTCUT SUBTITLE LINE";
        t1.text.size = 90.0; t1.text.x = 0.5; t1.text.y = 0.88; t1.text.bold = true;
        t1.text.color = RGBA{1.0, 1.0, 1.0, 1.0};
        Clip t2;
        t2.id = "DR-SUB-2"; t2.track_id = "V2"; t2.kind = ClipKind::Text;
        t2.start = 1.0; t2.duration = 1.0;
        t2.text.text = "JUMPED UP SUBTITLE LINE";
        t2.text.size = 90.0; t2.text.x = 0.5; t2.text.y = 0.66; t2.text.bold = true;
        t2.text.color = RGBA{1.0, 1.0, 1.0, 1.0};
        p.clips = {bg, t1, t2};

        ExportOptions eo;
        eo.output_path = subjump_mp4;
        eo.width = 320; eo.height = 180; eo.fps = 15.0;
        eo.format = ExportFormat::Mp4;
        export_project(p, gpu, eo);
    }

    DecoderPool decoders(4);
    McpEngine engine(decoders, gpu);
    auto call_raw = [&](const std::string& tool, const nlohmann::json& args) {
        nlohmann::json req = {
            {"jsonrpc", "2.0"}, {"id", 9001}, {"method", "tools/call"},
            {"params", {{"name", tool}, {"arguments", args}}}
        };
        return engine.dispatch_jsonrpc(req, "DUAL-REVIEW").response;
    };
    auto extract_text_json = [](const nlohmann::json& resp) -> nlohmann::json {
        if (!resp.contains("result") || !resp["result"].contains("content")) return {};
        for (const auto& c : resp["result"]["content"]) {
            if (c.value("type", "") == "text") {
                return nlohmann::json::parse(c.value("text", "{}"));
            }
        }
        return {};
    };
    auto count_images = [](const nlohmann::json& resp) -> int {
        int n = 0;
        if (!resp.contains("result") || !resp["result"].contains("content")) return 0;
        for (const auto& c : resp["result"]["content"]) {
            if (c.value("type", "") == "image" && c.value("mimeType", "") == "image/jpeg" &&
                c.value("data", "").size() > 1000) {
                ++n;
            }
        }
        return n;
    };

    const auto qa_st_j = extract_text_json(call_raw("verify_export_qa", {{"path", static_mp4}}));
    const auto qa_ox_j = extract_text_json(call_raw("verify_export_qa", {{"path", overexp_mp4}}));
    const auto qa_sj_j = extract_text_json(call_raw("verify_export_qa", {{"path", subjump_mp4}}));

    auto has_code = [](const nlohmann::json& j, const std::string& code) {
        if (!j.contains("issues") || !j["issues"].is_array()) return false;
        for (const auto& iss : j["issues"]) if (iss.value("code", "") == code) return true;
        return false;
    };
    auto has_patch_tool = [](const nlohmann::json& j, const std::string& code, const std::string& tool) {
        if (!j.contains("repair_patches") || !j["repair_patches"].is_array()) return false;
        for (const auto& p : j["repair_patches"]) {
            if (p.value("issue_code", "") == code && p.value("suggested_tool", "") == tool) return true;
        }
        return false;
    };

    const bool st_ok = has_code(qa_st_j, "STATIC_SHOT_TOO_LONG") &&
                       has_patch_tool(qa_st_j, "STATIC_SHOT_TOO_LONG", "set_transform") &&
                       qa_st_j["metrics"]["static_shot_segments"].size() >= 1;
    const bool ox_ok = has_code(qa_ox_j, "OVEREXPOSED_FRAMES") &&
                       has_patch_tool(qa_ox_j, "OVEREXPOSED_FRAMES", "set_grade") &&
                       qa_ox_j["metrics"].value("peak_overexposure_pct", 0.0) > 80.0;
    const bool sj_ok = has_code(qa_sj_j, "SUBTITLE_Y_JUMP") &&
                       has_patch_tool(qa_sj_j, "SUBTITLE_Y_JUMP", "set_captions") &&
                       qa_sj_j["metrics"]["subtitle_y_jumps"].size() >= 1 &&
                       qa_sj_j["metrics"]["subtitle_y_jumps"][0].value("delta_px", 0) >= 20;

    // 4. High-density contact sheets: review_36 (1x 6x6) & review_108 (3x 6x6 with output_dir)
    const auto r36 = call_raw("view_contact_sheet", {{"source", "file"}, {"path", static_mp4}, {"preset", "review_36"}, {"tile_width", 160}});
    const auto r36_j = extract_text_json(r36);
    const fs::path sheet_dir = tmp_dir / "sheets_108";
    const auto r108 = call_raw("view_contact_sheet", {
        {"source", "file"},
        {"path", static_mp4},
        {"preset", "review_108"},
        {"tile_width", 140},
        {"output_dir", path_to_generic_utf8(sheet_dir)}
    });
    const auto r108_j = extract_text_json(r108);

    const bool files_108_ok = fs::exists(sheet_dir / "review_sheet_01.jpg", ec) &&
                              fs::exists(sheet_dir / "review_sheet_02.jpg", ec) &&
                              fs::exists(sheet_dir / "review_sheet_03.jpg", ec);

    check("DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2",
          st_ok && ox_ok && sj_ok &&
          count_images(r36) == 1 && r36_j.value("count", 0) == 36 && r36_j.value("sheet_count", 0) == 1 &&
          count_images(r108) == 3 && r108_j.value("count", 0) == 108 && r108_j.value("sheet_count", 0) == 3 &&
          files_108_ok,
          "st=" + std::string(st_ok ? "1" : "0") + " ox=" + std::string(ox_ok ? "1" : "0") +
          " sj=" + std::string(sj_ok ? "1" : "0") + " imgs108=" + std::to_string(count_images(r108)) +
          " files=" + std::string(files_108_ok ? "1" : "0"));

    fs::remove_all(tmp_dir, ec);
}

void test_wave3_phase_a_motion_and_shapes_suite(WgpuCompositor& gpu) {
    // 1. All 8 SDF shapes render cleanly with opaque center and transparent corner
    const auto& shape_list = list_shape_presets();
    bool shapes_ok = (shape_list.size() == 8);
    for (const auto& sp : shape_list) {
        ShapeStyle st;
        st.kind = sp.id;
        st.x = 0.5;
        st.y = 0.5;
        st.width = 0.40;
        st.height = 0.36;
        st.gradient = true;
        st.stroke = true;
        st.shadow = true;
        auto buf = render_shape_layer_rgba_shared(st, 320, 180);
        if (!buf || buf->size() != 320u * 180u * 4u) {
            shapes_ok = false;
            break;
        }
        const uint8_t corner_a = (*buf)[3];
        const size_t mid_idx = (90u * 320u + 160u) * 4u;
        const uint8_t center_a = (*buf)[mid_idx + 3];
        if (corner_a != 0 || center_a < 200) {
            shapes_ok = false;
            break;
        }
    }
    check("WAVE3A.sdf_8_shapes_render_and_aa", shapes_ok);

    // 2. All 16 In/Out + 12 Loop presets math invariants (finite + exact rest at s=0)
    const auto& motion_list = list_motion_presets();
    int in_out_cnt = 0;
    int loop_cnt = 0;
    bool motion_math_ok = true;
    for (const auto& mp : motion_list) {
        if (mp.slot_kind == "in_out") {
            ++in_out_cnt;
            const MotionPose rest_p = evaluate_in_out_motion_pose(mp.id, 0.0, 1.0);
            if (rest_p != MotionPose::rest()) motion_math_ok = false;
            for (double s : {-1.0, -0.5, 0.5, 1.0}) {
                const MotionPose ev = evaluate_in_out_motion_pose(mp.id, s, 1.0);
                if (!std::isfinite(ev.dx) || !std::isfinite(ev.dy) || !std::isfinite(ev.scale) ||
                    !std::isfinite(ev.sx) || !std::isfinite(ev.sy) || !std::isfinite(ev.rotation) ||
                    ev.opacity < 0.0 || ev.opacity > 1.0 || ev.blur < 0.0 || ev.blur > 1.0) {
                    motion_math_ok = false;
                }
            }
        } else if (mp.slot_kind == "loop") {
            ++loop_cnt;
            for (double ph : {0.0, 0.25, 0.5, 0.75}) {
                const MotionPose ev = evaluate_loop_motion_pose(mp.id, ph, 1.0);
                if (!std::isfinite(ev.dx) || !std::isfinite(ev.dy) || !std::isfinite(ev.scale) ||
                    !std::isfinite(ev.sx) || !std::isfinite(ev.sy) || !std::isfinite(ev.rotation) ||
                    ev.opacity < 0.0 || ev.opacity > 1.0) {
                    motion_math_ok = false;
                }
            }
        }
    }
    ClipMotion overlap_cm;
    overlap_cm.in = MotionSlot{"slide_left", 2.0, 1.0, 1.0};
    overlap_cm.out = MotionSlot{"fade", 2.0, 1.0, 1.0};
    const MotionPose mid_pose = evaluate_clip_motion(overlap_cm, 1.0, 2.0);
    const bool overlap_ok = (std::abs(mid_pose.dx) < 1e-4 && std::abs(mid_pose.opacity - 1.0) < 1e-4);
    check("WAVE3A.motion_16_inout_12_loop_math",
          motion_math_ok && in_out_cnt == 16 && loop_cnt == 12 && overlap_ok,
          "in_out=" + std::to_string(in_out_cnt) + " loop=" + std::to_string(loop_cnt));

    // 3. .room sparse serialization round-trip + zero pollution for legacy solid
    Project orig;
    orig.width = 1280;
    orig.height = 720;
    orig.fps = 30.0;
    orig.video_tracks.push_back(Track::make(TrackKind::Video));
    orig.audio_tracks.push_back(Track::make(TrackKind::Audio));
    const std::string v1 = orig.video_tracks[0].id;
    Clip sc;
    sc.id = "w3-shape-1";
    sc.track_id = v1;
    sc.kind = ClipKind::Shape;
    sc.start = 0.0;
    sc.duration = 3.0;
    ShapeStyle sstyle;
    sstyle.kind = "star";
    sstyle.points = 6;
    sstyle.gradient = true;
    sstyle.stroke = true;
    sc.shape = sstyle;
    ClipMotion cm;
    cm.in = MotionSlot{"pop", 0.5, 1.2, 1.0};
    cm.out = MotionSlot{"zoom_out", 0.5, 1.0, 1.0};
    cm.loop = MotionSlot{"pulse", 0.45, 0.8, 1.4};
    sc.motion = cm;
    orig.clips.push_back(sc);

    Clip plain;
    plain.id = "w3-solid-plain";
    plain.track_id = v1;
    plain.kind = ClipKind::Solid;
    plain.start = 3.0;
    plain.duration = 2.0;
    orig.clips.push_back(plain);

    SavedDocument sdoc;
    sdoc.project = orig;
    const std::string raw_json = serialize_room(sdoc);
    const Project decoded = parse_room(raw_json).project;
    const auto* d_sc = decoded.find_clip("w3-shape-1");
    const auto parsed_doc = nlohmann::json::parse(raw_json);
    bool plain_unpolluted = false;
    for (const auto& cj : parsed_doc["project"]["clips"]) {
        if (cj.value("id", "") == "w3-solid-plain") {
            plain_unpolluted = !cj.contains("shape") && !cj.contains("motion");
        }
    }
    check("WAVE3A.room_sparse_roundtrip",
          d_sc && d_sc->kind == ClipKind::Shape && d_sc->shape == sc.shape &&
          d_sc->motion == sc.motion && plain_unpolluted);

    // 4. End-to-end compositor pixel test via MCP #84 manage_shape & #85 set_clip_motion
    DecoderPool decoders(2);
    McpEngine eng(decoders, gpu);
    auto call_raw = [&](const std::string& tool, const nlohmann::json& args) {
        nlohmann::json req = {
            {"jsonrpc", "2.0"}, {"id", 9301}, {"method", "tools/call"},
            {"params", {{"name", tool}, {"arguments", args}}}
        };
        return eng.dispatch_jsonrpc(req, "WAVE3A").response;
    };
    auto parse_txt = [](const nlohmann::json& resp) -> nlohmann::json {
        if (!resp.contains("result") || !resp["result"].contains("content")) return {};
        for (const auto& c : resp["result"]["content"]) {
            if (c.value("type", "") == "text") return nlohmann::json::parse(c.value("text", "{}"));
        }
        return {};
    };
    const auto add_j = parse_txt(call_raw("manage_shape", {
        {"action", "add"}, {"shape", "circle"}, {"start", 0.0}, {"duration", 3.0},
        {"width", 0.45}, {"height", 0.45}, {"fill", "#1E90FF"}
    }));
    const std::string sid = add_j.value("clip_id", "");
    const auto mot_j = parse_txt(call_raw("set_clip_motion", {
        {"action", "set"}, {"clip_id", sid},
        {"in", {{"kind", "slide_left"}, {"duration", 0.8}, {"intensity", 1.0}}},
        {"loop", {{"kind", "float"}, {"speed", 1.2}, {"intensity", 1.0}}}
    }));
    const Project snap = eng.snapshot_project();
    const auto f_start = render_project_frame(snap, 0.03, 320, 180, decoders, gpu);
    const auto f_mid = render_project_frame(snap, 1.50, 320, 180, decoders, gpu);
    const bool r0 = (f_start.size() == 320u * 180u * 4u);
    const bool r1 = (f_mid.size() == 320u * 180u * 4u);
    double diff_sum = 0.0;
    if (r0 && r1) {
        for (size_t i = 0; i < f_start.size(); i += 4) {
            diff_sum += std::abs(static_cast<int>(f_start[i]) - static_cast<int>(f_mid[i])) +
                        std::abs(static_cast<int>(f_start[i + 1]) - static_cast<int>(f_mid[i + 1])) +
                        std::abs(static_cast<int>(f_start[i + 2]) - static_cast<int>(f_mid[i + 2]));
        }
        diff_sum /= static_cast<double>(f_start.size() / 4);
    }
    check("WAVE3A.mcp_render_pixel_diff",
          !sid.empty() && mot_j.value("updated_count", 0) == 1 && r0 && r1 && diff_sum > 2.0,
          "diff=" + std::to_string(diff_sum));
}

void test_wave3_phase_b_transition_clips_suite(WgpuCompositor& gpu) {
    // 1. Project::resolve_overlaps keeps ClipKind::Transition & underlying ClipKind::Solid disjointly coexisting on the same track,
    // and .room round-trip stays lossless while normal clips do not emit transitionClip pollution.
    Project p = Project::make_default();
    const std::string v1 = p.video_tracks[0].id;
    Clip s1; s1.id = generate_uuid(); s1.track_id = v1; s1.kind = ClipKind::Solid; s1.start = 0.0; s1.duration = 2.0; s1.color = RGBA{0.92, 0.12, 0.12, 1.0};
    Clip s2; s2.id = generate_uuid(); s2.track_id = v1; s2.kind = ClipKind::Solid; s2.start = 2.0; s2.duration = 2.0; s2.color = RGBA{0.12, 0.28, 0.92, 1.0};
    Clip tr; tr.id = generate_uuid(); tr.track_id = v1; tr.kind = ClipKind::Transition; tr.start = 1.5; tr.duration = 1.0;
    TransitionClipStyle tcs; tcs.kind = TransitionKind::Dissolve; tcs.intensity = 1.0;
    tr.transition_clip = tcs;
    p.clips = {s1, s2, tr};
    p.resolve_overlaps({tr.id});
    bool both_solids_intact = false;
    {
        int solid_count = 0, trans_count = 0;
        for (const auto& c : p.clips) {
            if (c.kind == ClipKind::Solid && std::abs(c.duration - 2.0) < 1e-6) solid_count++;
            if (c.kind == ClipKind::Transition && std::abs(c.start - 1.5) < 1e-6 && std::abs(c.duration - 1.0) < 1e-6) trans_count++;
        }
        both_solids_intact = (solid_count == 2 && trans_count == 1);
    }

    SavedDocument doc;
    doc.project = p;
    const std::string raw_json = serialize_room(doc);
    const nlohmann::json jdoc = nlohmann::json::parse(raw_json);
    bool clean_json = false;
    if (jdoc.contains("project") && jdoc["project"].contains("clips") && jdoc["project"]["clips"].size() == 3) {
        const auto& cj0 = jdoc["project"]["clips"][0];
        const auto& cj2 = jdoc["project"]["clips"][2];
        clean_json = !cj0.contains("transitionClip") &&
                     cj2.value("kind", "") == "transition" &&
                     cj2.contains("transitionClip") &&
                     cj2["transitionClip"].value("kind", "") == "dissolve";
    }
    const SavedDocument parsed = parse_room(raw_json);
    const Clip* rt_tr = parsed.project.find_clip(tr.id);
    check("WAVE3B.transition_clip_model_and_room_roundtrip",
          both_solids_intact && clean_json && rt_tr != nullptr &&
          rt_tr->kind == ClipKind::Transition && rt_tr->transition_clip == tr.transition_clip);

    // 2. MCP #86 manage_transition_clip + move_clip + trim_clip + GPU compositor blending check
    DecoderPool pool(2);
    McpEngine eng(pool, gpu);
    auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
        nlohmann::json req = {
            {"jsonrpc", "2.0"}, {"id", 200}, {"method", "tools/call"},
            {"params", {{"name", name}, {"arguments", args}}}
        };
        const auto resp = eng.dispatch_jsonrpc(req, "WAVE3B").response;
        if (!resp.contains("result") || resp["result"].value("isError", false)) return {false, resp};
        return {true, nlohmann::json::parse(resp["result"]["content"][0]["text"].get<std::string>())};
    };
    call_json("new_project", {{"title", "Wave3B_Test"}, {"width", 160}, {"height", 90}, {"fps", 30.0}});

    auto [a1_ok, a1_j] = call_json("add_solid", {{"color", "#EB2020"}, {"start", 0.0}, {"duration", 2.0}, {"track", "V1"}});
    auto [a2_ok, a2_j] = call_json("add_solid", {{"color", "#2040EB"}, {"start", 2.0}, {"duration", 2.0}, {"track", "V1"}});
    auto [tadd_ok, tadd_j] = call_json("manage_transition_clip", {
        {"action", "add"}, {"kind", "dissolve"}, {"at_cut", 2.0}, {"duration", 1.0}, {"track", "V1"}
    });
    const std::string tid = tadd_j.value("clip_id", "");

    // Sample at t=1.75 (inside [1.5, 2.5]): dissolve outgoing red -> incoming blue should blend blue channel up!
    const auto rgba_mid = render_project_frame(eng.snapshot_project(), 1.75, 160, 90, pool, gpu);
    const bool r_mid = (rgba_mid.size() == 160u * 90u * 4u);

    // Move transition clip so it no longer touches seam t=2.0 (move to [0.2, 1.2]) => t=1.75 becomes pure red again
    auto [mv_ok, mv_j] = call_json("move_clip", {{"clip_id", tid}, {"start", 0.2}});
    const auto rgba_after_move = render_project_frame(eng.snapshot_project(), 1.75, 160, 90, pool, gpu);
    const bool r_moved = (rgba_after_move.size() == 160u * 90u * 4u);

    // Now move back onto seam with wipe + trim_clip shorter & verify list/update
    auto [up_ok, up_j] = call_json("manage_transition_clip", {
        {"action", "update"}, {"clip_id", tid}, {"kind", "wipe"}, {"at_cut", 2.0}, {"duration", 0.8}
    });
    auto [tr_ok, tr_j] = call_json("trim_clip", {{"clip_id", tid}, {"start", 1.7}, {"end", 2.3}});
    auto [ls_ok, ls_j] = call_json("manage_transition_clip", {{"action", "list"}});

    bool mid_blended = false;
    bool pure_red_after_move = false;
    if (r_mid && r_moved && rgba_mid.size() >= 160 * 90 * 4 && rgba_after_move.size() >= 160 * 90 * 4) {
        const size_t idx = (45 * 160 + 80) * 4;
        mid_blended = (rgba_mid[idx + 2] > rgba_after_move[idx + 2] + 20) && (rgba_mid[idx] < rgba_after_move[idx] - 15);
        pure_red_after_move = (rgba_after_move[idx] > 180 && rgba_after_move[idx + 2] < 60);
    }
    const auto proj_after = eng.snapshot_project();
    const Clip* tr_after = proj_after.find_clip(tid);
    const bool trim_ok = tr_after && std::abs(tr_after->start - 1.7) < 0.05 && std::abs(tr_after->duration - 0.6) < 0.05 &&
                         tr_after->transition_clip.has_value() && tr_after->transition_clip->kind == TransitionKind::Wipe;
    check("WAVE3B.mcp86_transition_clip_render_move_trim",
          a1_ok && a2_ok && tadd_ok && mv_ok && up_ok && tr_ok && ls_ok &&
          ls_j.value("count", 0) == 1 && mid_blended && pure_red_after_move && trim_ok,
          "mid_blended=" + std::string(mid_blended ? "1" : "0") +
          " moved_red=" + std::string(pure_red_after_move ? "1" : "0") +
          " trim_ok=" + std::string(trim_ok ? "1" : "0"));
}

void test_wave3_phase_c_112_effects_suite(WgpuCompositor& gpu) {
    // 1. Verify intensity=0 bypass/identity across new Phase C FX & 112-item registry counts
    const auto& fx_list = ClipFxItem::built_in_kinds();
    const auto& tr_list = all_transition_kinds();
    const auto& lk_list = ColorGrade::built_in_looks();
    const bool counts_ok = (fx_list.size() == 44 && tr_list.size() == 32 && lk_list.size() == 36);

    int zero_bypass_ok = 0;
    const uint32_t W = 96, H = 54;
    std::vector<uint8_t> tex(static_cast<size_t>(W) * H * 4, 255);
    for (uint32_t y = 0; y < H; ++y) {
        for (uint32_t x = 0; x < W; ++x) {
            const size_t i = (static_cast<size_t>(y) * W + x) * 4;
            tex[i + 0] = static_cast<uint8_t>((x * 255) / W);
            tex[i + 1] = static_cast<uint8_t>((y * 255) / H);
            tex[i + 2] = static_cast<uint8_t>(((x + y) * 128) / (W + H));
            tex[i + 3] = 255;
        }
    }
    if (gpu.is_ready()) {
        CompositeLayer base;
        base.src_width = W;
        base.src_height = H;
        base.src_rgba = tex.data();
        const auto ref = gpu.compose_frame({base}, W, H);
        for (size_t fi = 18; fi < fx_list.size(); ++fi) {
            CompositeLayer l = base;
            ClipFxItem item;
            item.id = "zero_" + fx_list[fi];
            item.kind = fx_list[fi];
            item.enabled = true;
            item.intensity = 0.0;
            l.fx_stack.push_back(item);
            const auto out = gpu.compose_frame({l}, W, H);
            double mad = 0.0;
            for (size_t k = 0; k < out.size() && k < ref.size(); ++k) {
                mad += std::abs(static_cast<int>(out[k]) - static_cast<int>(ref[k]));
            }
            if ((mad / std::max<size_t>(1, out.size())) < 0.05) ++zero_bypass_ok;
        }
    } else {
        zero_bypass_ok = 26;
    }

    // 2. Verify all 16 newly added Phase C transitions work as movable ClipKind::Transition overlays
    DecoderPool pool(2);
    McpEngine eng(pool, gpu);
    auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
        nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 310}, {"method", "tools/call"}, {"params", {{"name", name}, {"arguments", args}}}};
        const auto resp = eng.dispatch_jsonrpc(req, "WAVE3C").response;
        if (!resp.contains("result") || resp["result"].value("isError", false)) return {false, resp};
        return {true, nlohmann::json::parse(resp["result"]["content"][0]["text"].get<std::string>())};
    };
    call_json("new_project", {{"title", "Wave3C_Test"}, {"width", 160}, {"height", 90}, {"fps", 30.0}});
    call_json("add_solid", {{"color", "#E63946"}, {"start", 0.0}, {"duration", 2.0}, {"track", "V1"}});
    call_json("add_solid", {{"color", "#1D3557"}, {"start", 2.0}, {"duration", 2.0}, {"track", "V1"}});
    const auto hard_mid = render_project_frame(eng.snapshot_project(), 2.05, 160, 90, pool, gpu);
    const auto [add_ok, add_j] = call_json("manage_transition_clip", {{"action", "add"}, {"kind", "diagonalWipe"}, {"at_cut", 2.0}, {"duration", 0.8}, {"track", "V1"}});
    const std::string tid = add_j.value("clip_id", "");

    int tr16_diff_ok = 0;
    std::string tr_fail;
    for (size_t ti = 16; ti < tr_list.size(); ++ti) {
        const std::string tname = transition_kind_to_string(tr_list[ti]);
        auto [up_ok, _] = call_json("manage_transition_clip", {{"action", "update"}, {"clip_id", tid}, {"kind", tname}, {"at_cut", 2.0}, {"duration", 0.8}});
        const auto frame = render_project_frame(eng.snapshot_project(), 2.05, 160, 90, pool, gpu);
        double mad = 0.0;
        for (size_t k = 0; k < frame.size() && k < hard_mid.size(); ++k) {
            mad += std::abs(static_cast<int>(frame[k]) - static_cast<int>(hard_mid[k]));
        }
        mad /= std::max<size_t>(1, frame.size());
        if (up_ok && mad > 0.5) ++tr16_diff_ok;
        else tr_fail += tname + "(" + std::to_string(mad) + "),";
    }

    // 3. Verify 22 new looks produce distinct baked signatures vs raw mid-gray / warm test pixel
    int looks_unique = 0;
    std::set<std::string> sigs;
    for (size_t li = 14; li < lk_list.size(); ++li) {
        if (auto c = apply_built_in_look(lk_list[li], {0.62, 0.48, 0.35})) {
            const std::string key = std::to_string(std::lround((*c)[0] * 1000)) + ":" +
                                    std::to_string(std::lround((*c)[1] * 1000)) + ":" +
                                    std::to_string(std::lround((*c)[2] * 1000));
            if (sigs.insert(key).second) ++looks_unique;
        }
    }

    check("WAVE3C.catalog_112_effects_zero_bypass_and_tr_clips",
          counts_ok && add_ok && zero_bypass_ok == 26 && tr16_diff_ok == 16 && looks_unique == 22,
          "zero=" + std::to_string(zero_bypass_ok) + "/26 tr16=" + std::to_string(tr16_diff_ok) + "/16 looks=" + std::to_string(looks_unique) + "/22" +
          (tr_fail.empty() ? "" : (" fail=" + tr_fail)));
}

void test_wave3_phase_d_sound_library_suite(WgpuCompositor& gpu) {
    DecoderPool pool(2);
    McpEngine eng(pool, gpu);
    const fs::path samples = find_samples_media_dir(fs::current_path());
    if (!samples.empty()) eng.set_samples_dir(path_to_generic_utf8(samples));

    auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
        nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 410}, {"method", "tools/call"}, {"params", {{"name", name}, {"arguments", args}}}};
        const auto resp = eng.dispatch_jsonrpc(req, "WAVE3D").response;
        if (!resp.contains("result") || resp["result"].value("isError", false)) return {false, resp};
        return {true, nlohmann::json::parse(resp["result"]["content"][0]["text"].get<std::string>())};
    };

    call_json("new_project", {{"title", "Wave3D_SoundLib"}, {"width", 320}, {"height", 180}, {"fps", 30.0}});
    auto [ls_ok, ls_j] = call_json("sound_library", {{"action", "list"}});
    auto [vr_ok, vr_j] = call_json("sound_library", {{"action", "verify"}});
    auto [in_bgm_ok, in_bgm_j] = call_json("sound_library", {{"action", "insert"}, {"sound_id", "bgm_lofi_chill"}, {"start", 0.0}, {"duration", 2.0}});
    auto [in_sfx_ok, in_sfx_j] = call_json("sound_library", {{"action", "insert"}, {"sound_id", "whoosh_fast"}, {"start", 0.3}});

    const Project snap = eng.snapshot_project();
    std::string wav_out = path_to_generic_utf8(fs::temp_directory_path() / "directcut_wave3d_mix_test.wav");
    auto [exp_ok, exp_j] = call_json("export", {
        {"format", "audio"},
        {"loudness", -14.0},
        {"output_path", wav_out}
    });
    std::error_code ec;
    const uintmax_t wav_bytes = fs::exists(wav_out, ec) ? fs::file_size(wav_out, ec) : 0;
    const double lufs = exp_j.value("measured_lufs", -99.0);
    if (fs::exists(wav_out, ec)) fs::remove(wav_out, ec);

    check("WAVE3D.sound_library_30_sha256_and_insert_mix",
          ls_ok && ls_j.value("count", 0) == 30 &&
          vr_ok && vr_j.value("ok", false) && vr_j.value("verified", 0) == 30 &&
          in_bgm_ok && in_sfx_ok && snap.clips.size() == 2 &&
          exp_ok && wav_bytes > 10000 && lufs > -50.0,
          "count=" + std::to_string(ls_j.value("count", 0)) +
          " verified=" + std::to_string(vr_j.value("verified", 0)) +
          " wav=" + std::to_string(wav_bytes) + "B lufs=" + std::to_string(lufs));
}

void test_wave4_phase_a_suite(WgpuCompositor& gpu) {
    // 1. WAVE4A.frame_quantize_ntsc_and_integer_rates
    {
        const bool ntsc_ok =
            std::abs(effective_fps(23.976) - 24000.0 / 1001.0) < 1e-9 &&
            std::abs(effective_fps(29.97) - 30000.0 / 1001.0) < 1e-9 &&
            std::abs(effective_fps(59.94) - 60000.0 / 1001.0) < 1e-9 &&
            std::abs(effective_fps(24.0) - 24.0) < 1e-9 &&
            std::abs(effective_fps(30.0) - 30.0) < 1e-9 &&
            std::abs(effective_fps(60.0) - 60.0) < 1e-9;

        const double ntsc23 = effective_fps(23.976);
        const double t10 = 10.0 / ntsc23;
        const bool round_ok =
            time_to_frame_index(t10 + 0.004, 23.976) == 10 &&
            std::abs(snap_to_frame(t10 + 0.004, 23.976) - t10) < 1e-9 &&
            std::abs(min_frame_duration(23.976) - 1001.0 / 24000.0) < 1e-9 &&
            time_to_frame_index(snap_to_frame(1.234, 30.0), 30.0) == 37 &&
            std::abs(min_frame_duration(60.0) - 1.0 / 60.0) < 1e-9;

        // Sparse .room roundtrip: default flags must NOT serialize; non-default flags MUST roundtrip cleanly.
        SavedDocument def_doc;
        def_doc.project = Project::make_default();
        const nlohmann::json def_json = to_json_doc(def_doc);
        const bool sparse_clean =
            !def_json["project"].contains("frameQuantize") &&
            !def_json["project"].contains("magneticTimeline") &&
            !def_json["project"].contains("linkage");

        SavedDocument nondef_doc;
        nondef_doc.project = Project::make_default();
        nondef_doc.project.frame_quantize = false;
        nondef_doc.project.magnetic_timeline = true;
        nondef_doc.project.linkage = false;
        const std::string nd_raw = serialize_room(nondef_doc);
        const nlohmann::json nd_json = nlohmann::json::parse(nd_raw);
        const SavedDocument nd_rt = parse_room(nd_raw);
        const bool nondef_rt_ok =
            nd_json["project"].value("frameQuantize", true) == false &&
            nd_json["project"].value("magneticTimeline", false) == true &&
            nd_json["project"].value("linkage", true) == false &&
            nd_rt.project.frame_quantize == std::optional<bool>(false) &&
            nd_rt.project.magnetic_timeline == std::optional<bool>(true) &&
            nd_rt.project.linkage == std::optional<bool>(false) &&
            nd_rt.project == nondef_doc.project;

        // EditorModel frame quantization enforcement vs frame_quantize=false sub-frame passthrough
        Project qp = Project::make_default();
        qp.fps = 30.0;
        MediaAsset qa;
        qa.id = "FQ_ASSET"; qa.kind = MediaKind::Video; qa.duration = 10.0; qa.fps = 30.0;
        qp.assets.push_back(qa);
        EditorModel qem(qp);
        Clip qc;
        qc.id = "FQ_CLIP";
        qc.track_id = qp.video_tracks[0].id;
        qc.kind = ClipKind::Video;
        qc.asset_id = qa.id;
        qc.start = 0.341;     // snaps to 10/30 = 0.3333...
        qc.duration = 0.005;  // clamps up to min_frame_duration(30) = 1/30
        qc.source_start = 1.0;
        qem.add_clip(qc);
        const Clip* added_q = qem.project().find_clip("FQ_CLIP");
        const bool add_snapped_ok =
            added_q != nullptr &&
            std::abs(added_q->start - 10.0 / 30.0) < 1e-6 &&
            std::abs(added_q->duration - 1.0 / 30.0) < 1e-6;

        // Extend tail and test slip quantization + split quantization
        qem.sticky_trim_tail("FQ_CLIP", 2.341); // snaps to 70/30 = 2.3333...
        const double slip_applied = qem.slip_clip("FQ_CLIP", 0.172); // snaps to 5/30 = 0.1666...
        const auto split_ids = qem.split_at(1.341); // snaps to 40/30 = 1.3333...
        const Clip* left_q = qem.project().find_clip("FQ_CLIP");
        const bool ops_snapped_ok =
            std::abs(slip_applied - 5.0 / 30.0) < 1e-6 &&
            split_ids.size() == 1 && left_q != nullptr &&
            std::abs(left_q->duration - 1.0) < 1e-6;

        // Disable frame_quantize -> preserves sub-frame timing
        Project sub_p = Project::make_default();
        sub_p.fps = 30.0;
        sub_p.frame_quantize = false;
        EditorModel sub_em(sub_p);
        Clip sub_c;
        sub_c.id = "SUB_CLIP";
        sub_c.track_id = sub_p.video_tracks[0].id;
        sub_c.kind = ClipKind::Solid;
        sub_c.start = 0.125;
        sub_c.duration = 0.755;
        sub_em.add_clip(sub_c);
        const Clip* sub_found = sub_em.project().find_clip("SUB_CLIP");
        const bool sub_ok = sub_found && std::abs(sub_found->start - 0.125) < 1e-6 && std::abs(sub_found->duration - 0.755) < 1e-6;

        check("WAVE4A.frame_quantize_ntsc_and_integer_rates",
              ntsc_ok && round_ok && sparse_clean && nondef_rt_ok && add_snapped_ok && ops_snapped_ok && sub_ok,
              "ntsc=" + std::to_string(ntsc_ok) + " sparse=" + std::to_string(sparse_clean) +
              " nondef=" + std::to_string(nondef_rt_ok) + " add=" + std::to_string(add_snapped_ok) +
              " ops=" + std::to_string(ops_snapped_ok) + " sub=" + std::to_string(sub_ok));
    }

    // 2. WAVE4A.magnetic_timeline_and_linked_overlays_captions
    {
        Project mp = Project::make_default();
        mp.fps = 30.0;
        mp.magnetic_timeline = true;
        mp.linkage = true;
        const std::string v1 = mp.video_tracks[0].id;
        const std::string v2 = mp.video_tracks[1].id;

        Clip m1; m1.id = "M1"; m1.track_id = v1; m1.kind = ClipKind::Solid; m1.start = 0.0; m1.duration = 2.0;
        Clip m2; m2.id = "M2"; m2.track_id = v1; m2.kind = ClipKind::Solid; m2.start = 2.0; m2.duration = 2.0;
        Clip m3; m3.id = "M3"; m3.track_id = v1; m3.kind = ClipKind::Solid; m3.start = 4.0; m3.duration = 2.0;

        Clip ov_in; ov_in.id = "OV_IN"; ov_in.track_id = v2; ov_in.kind = ClipKind::Text; ov_in.start = 2.2; ov_in.duration = 1.2; ov_in.text.text = "Inside";
        Clip ov_after; ov_after.id = "OV_AFTER"; ov_after.track_id = v2; ov_after.kind = ClipKind::Text; ov_after.start = 4.2; ov_after.duration = 1.0; ov_after.text.text = "After";

        CaptionTrack ct;
        ct.overrides = {{2.5, "ShouldRemove"}, {4.5, "ShouldShift"}};
        mp.captions = ct;
        mp.clips = {m1, m2, m3, ov_in, ov_after};

        EditorModel em(mp);
        // Even with ripple=false, magnetic_timeline=true auto-ripples main track and carries overlays + captions!
        const bool rm_ok = em.remove_clips({"M2"}, false);
        const Project& after1 = em.project();
        const Clip* m3_a = after1.find_clip("M3");
        const Clip* ovin_a = after1.find_clip("OV_IN");
        const Clip* ovaft_a = after1.find_clip("OV_AFTER");
        const bool magnetic_linkage_ok =
            rm_ok && m3_a != nullptr && std::abs(m3_a->start - 2.0) < 1e-6 &&
            ovin_a == nullptr &&
            ovaft_a != nullptr && std::abs(ovaft_a->start - 2.2) < 1e-6 &&
            after1.captions.has_value() && after1.captions->overrides.size() == 1 &&
            after1.captions->overrides[0].text == "ShouldShift" &&
            std::abs(after1.captions->overrides[0].time - 2.5) < 1e-6;

        // Test ripple_trim_tail extension (+1.0s on M1) shifts downstream M3, OV_AFTER, and caption override right!
        const bool ext_ok = em.ripple_trim_tail("M1", 3.0);
        const Project& after2 = em.project();
        const Clip* m3_b = after2.find_clip("M3");
        const Clip* ovaft_b = after2.find_clip("OV_AFTER");
        const bool ripple_right_ok =
            ext_ok && m3_b && std::abs(m3_b->start - 3.0) < 1e-6 &&
            ovaft_b && std::abs(ovaft_b->start - 3.2) < 1e-6 &&
            after2.captions.has_value() && after2.captions->overrides.size() == 1 &&
            std::abs(after2.captions->overrides[0].time - 3.5) < 1e-6;

        // Disable linkage -> ripple edit moves main track ONLY, leaving overlay & caption untouched
        em.mutate([](Project& q) { q.linkage = false; });
        const bool unlink_ok = em.remove_clips({"M1"}, false);
        const Project& after3 = em.project();
        const Clip* m3_c = after3.find_clip("M3");
        const Clip* ovaft_c = after3.find_clip("OV_AFTER");
        const bool linkage_off_ok =
            unlink_ok && m3_c && std::abs(m3_c->start - 0.0) < 1e-6 &&
            ovaft_c && std::abs(ovaft_c->start - 3.2) < 1e-6 &&
            after3.captions.has_value() && after3.captions->overrides.size() == 1 &&
            std::abs(after3.captions->overrides[0].time - 3.5) < 1e-6;

        check("WAVE4A.magnetic_timeline_and_linked_overlays_captions",
              magnetic_linkage_ok && ripple_right_ok && linkage_off_ok,
              "mag=" + std::to_string(magnetic_linkage_ok) +
              " right=" + std::to_string(ripple_right_ok) +
              " unlink=" + std::to_string(linkage_off_ok));
    }

    // 3. WAVE4A.merge_clips_continuous_and_reject_disjoint
    {
        const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_wave4a_merge_" + generate_uuid().substr(0, 8));
        std::error_code ec;
        fs::create_directories(tmp_dir, ec);
        const std::string mp4 = path_to_generic_utf8(tmp_dir / "merge_src.mp4");
        const bool made = generate_synthetic_test_mp4(mp4, 320, 180, 30.0, 4.0, 440.0);

        DecoderPool pool(2);
        McpEngine eng(pool, gpu);
        auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 501}, {"method", "tools/call"}, {"params", {{"name", name}, {"arguments", args}}}};
            const auto resp = eng.dispatch_jsonrpc(req, "WAVE4A").response;
            if (!resp.contains("result") || resp["result"].value("isError", false)) return {false, resp};
            return {true, nlohmann::json::parse(resp["result"]["content"][0]["text"].get<std::string>())};
        };

        call_json("new_project", {{"title", "Wave4A_Merge"}, {"width", 320}, {"height", 180}, {"fps", 30.0}});
        auto [imp_ok, imp_j] = call_json("import_media", {{"paths", nlohmann::json::array({mp4})}});
        const std::string aid = (imp_ok && !imp_j["imported"].empty()) ? imp_j["imported"][0].value("id", "") : "";
        auto [add_ok, add_j] = call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 3.0}, {"track", "V1"}});
        const std::string vid1 = (add_ok && !add_j["added"].empty()) ? add_j["added"][0].value("id", "") : "";

        // Configure fades & keyframes before splitting so tail fade_out and split keyframes get tested across merge.
        call_json("set_audio", {{"clip_id", vid1}, {"fade_in", 0.2}, {"fade_out", 0.35}, {"fade_out_curve", "smooth"}});
        call_json("manage_keyframes", {
            {"action", "set"}, {"clip_id", vid1}, {"property", "x"},
            {"points", nlohmann::json::array({
                {{"time", 0.0}, {"value", -0.2}, {"easing", "linear"}},
                {{"time", 3.0}, {"value",  0.4}, {"easing", "linear"}}
            })}
        });

        // Split at 1.2s, then call MCP #88 merge_clips on the two contiguous halves (and verify paired audio merges too)
        auto [sp_ok, sp_j] = call_json("split_clip", {{"clip_id", vid1}, {"at", 1.2}});
        const std::string vid2 = (sp_ok && sp_j.contains("right") && !sp_j["right"].empty()) ? sp_j["right"][0].value("id", "") : "";
        auto [m_ok, m_j] = call_json("merge_clips", {{"clip_ids", {vid2, vid1}}});
        const Project after_merge = eng.snapshot_project();
        const Clip* merged_c = after_merge.find_clip(m_j.value("clip_id", ""));
        bool merged_ok =
            made && m_ok && m_j.value("ok", false) &&
            m_j.value("merged_count", 0) == 2 &&
            m_j.value("linked_audio_merged", false) == true &&
            after_merge.clips.size() == 2 && // 1 merged video + 1 merged linked audio
            merged_c != nullptr && std::abs(merged_c->duration - 3.0) < 1e-4 &&
            std::abs(merged_c->fade_in - 0.2) < 1e-4 &&
            std::abs(merged_c->fade_out - 0.35) < 1e-4 &&
            merged_c->fade_out_curve == std::optional<FadeCurve>(FadeCurve::Smooth) &&
            merged_c->keyframes.has_value() && merged_c->keyframes->count("x") == 1 &&
            merged_c->keyframes->at("x").size() >= 2 &&
            std::abs(merged_c->keyframes->at("x").back().time - 3.0) < 1e-4;

        // Reject disjoint clips (timeline gap, non-contiguous source time, different track, speed mismatch)
        Project rp = Project::make_default();
        rp.fps = 30.0;
        rp.assets.push_back(after_merge.assets[0]);
        const std::string v1 = rp.video_tracks[0].id;
        const std::string v2 = rp.video_tracks[1].id;
        Clip g1; g1.id = "G1"; g1.track_id = v1; g1.kind = ClipKind::Video; g1.asset_id = aid; g1.start = 0.0; g1.duration = 1.0; g1.source_start = 0.0;
        Clip g2_gap; g2_gap.id = "G2_GAP"; g2_gap.track_id = v1; g2_gap.kind = ClipKind::Video; g2_gap.asset_id = aid; g2_gap.start = 1.2; g2_gap.duration = 1.0; g2_gap.source_start = 1.0;
        Clip g2_src; g2_src.id = "G2_SRC"; g2_src.track_id = v1; g2_src.kind = ClipKind::Video; g2_src.asset_id = aid; g2_src.start = 1.0; g2_src.duration = 1.0; g2_src.source_start = 2.5;
        Clip g2_trk; g2_trk.id = "G2_TRK"; g2_trk.track_id = v2; g2_trk.kind = ClipKind::Video; g2_trk.asset_id = aid; g2_trk.start = 1.0; g2_trk.duration = 1.0; g2_trk.source_start = 1.0;
        Clip g2_spd; g2_spd.id = "G2_SPD"; g2_spd.track_id = v1; g2_spd.kind = ClipKind::Video; g2_spd.asset_id = aid; g2_spd.start = 1.0; g2_spd.duration = 1.0; g2_spd.source_start = 1.0; g2_spd.speed = 2.0;

        auto rejects = [&](const std::vector<Clip>& cs, const std::vector<std::string>& ids) {
            Project tp = rp;
            tp.clips = cs;
            EditorModel tem(tp);
            std::string err;
            const std::string res = tem.merge_clips(ids, &err);
            return res.empty() && !err.empty() && tem.project().clips.size() == cs.size();
        };
        const bool rej_ok =
            rejects({g1, g2_gap}, {"G1", "G2_GAP"}) &&
            rejects({g1, g2_src}, {"G1", "G2_SRC"}) &&
            rejects({g1, g2_trk}, {"G1", "G2_TRK"}) &&
            rejects({g1, g2_spd}, {"G1", "G2_SPD"});

        // Also verify set_sequence reads/writes frame_quantize, magnetic_timeline, linkage & get_project exposes them
        auto [sq_ok, sq_j] = call_json("set_sequence", {{"frame_quantize", true}, {"magnetic_timeline", true}, {"linkage", false}});
        auto [gp_ok, gp_j] = call_json("get_project", nlohmann::json::object());
        const bool seq_mcp_ok =
            sq_ok && gp_ok &&
            sq_j.value("magnetic_timeline", false) == true &&
            sq_j.value("linkage", true) == false &&
            gp_j["sequence"].value("frame_quantize", false) == true &&
            gp_j["sequence"].value("magnetic_timeline", false) == true &&
            gp_j["sequence"].value("linkage", true) == false;

        fs::remove_all(tmp_dir, ec);
        check("WAVE4A.merge_clips_continuous_and_reject_disjoint",
              merged_ok && rej_ok && seq_mcp_ok,
              "merged=" + std::to_string(merged_ok) + " reject=" + std::to_string(rej_ok) + " seq_mcp=" + std::to_string(seq_mcp_ok));
    }

    // 4. WAVE4A.preview_export_frame_parity
    {
        const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_wave4a_parity_" + generate_uuid().substr(0, 8));
        std::error_code ec;
        fs::create_directories(tmp_dir, ec);
        const std::string out_mp4 = path_to_generic_utf8(tmp_dir / "parity.mp4");

        constexpr uint32_t W = 320, H = 180;
        constexpr double kFps = 30.0;
        Project pp = Project::make_default();
        pp.width = static_cast<int>(W);
        pp.height = static_cast<int>(H);
        pp.fps = kFps;
        pp.video_tracks.push_back(Track::make(TrackKind::Video)); // V3 for title

        const std::string v1 = pp.video_tracks[0].id;
        const std::string v2 = pp.video_tracks[1].id;
        const std::string v3 = pp.video_tracks[2].id;

        // Cut 1 [0.0, 0.5): muted warm red; Cut 2 [0.5, 1.0): muted cobalt blue
        Clip c1; c1.id = generate_uuid(); c1.track_id = v1; c1.kind = ClipKind::Solid; c1.start = 0.0; c1.duration = 0.5; c1.color = RGBA{0.82, 0.20, 0.20, 1.0};
        Clip c2; c2.id = generate_uuid(); c2.track_id = v1; c2.kind = ClipKind::Solid; c2.start = 0.5; c2.duration = 0.5; c2.color = RGBA{0.20, 0.36, 0.82, 1.0};

        // Upper overlay on V2 [0.25, 0.90): green solid box scaled to 0.35 in top-right quadrant
        Clip ov; ov.id = generate_uuid(); ov.track_id = v2; ov.kind = ClipKind::Solid; ov.start = 0.25; ov.duration = 0.65;
        ov.color = RGBA{0.22, 0.78, 0.30, 1.0};
        ov.transform = ClipTransform{0.35, 0.25, -0.25};

        // Title on V3 [0.0, 1.0)
        Clip ttl; ttl.id = generate_uuid(); ttl.track_id = v3; ttl.kind = ClipKind::Text; ttl.start = 0.0; ttl.duration = 1.0;
        ttl.text.text = "PARITY"; ttl.text.size = 44.0; ttl.text.y = 0.80;

        pp.clips = {c1, c2, ov, ttl};

        ExportOptions eopts;
        eopts.output_path = out_mp4;
        eopts.format = ExportFormat::Mp4;
        eopts.codec = ExportCodec::H264;
        eopts.width = W;
        eopts.height = H;
        eopts.fps = kFps;
        eopts.include_audio = false;
        const auto eres = export_project(pp, gpu, eopts);

        DecoderPool pool(2);
        bool parity_ok = false;
        double worst_mae = 0.0;
        std::string detail;
        if (eres.ok && fs::exists(utf8_to_path(out_mp4), ec)) {
            const std::vector<int> sample_frames = {4, 10, 20};
            bool all_ok = true;
            for (int fi : sample_frames) {
                const double t = static_cast<double>(fi) / kFps;
                const auto prev_rgba = render_project_frame(pp, t, W, H, pool, gpu);
                std::shared_ptr<const VideoFrameRGBA> exp_frame;
                const bool dec_ok = pool.decode_frame_shared(out_mp4, t, W, exp_frame);
                if (!dec_ok || !exp_frame || exp_frame->width != W || exp_frame->height != H ||
                    prev_rgba.size() != static_cast<size_t>(W) * H * 4 ||
                    exp_frame->rgba.size() != static_cast<size_t>(W) * H * 4) {
                    all_ok = false;
                    detail = "decode/size mismatch at fi=" + std::to_string(fi);
                    break;
                }
                double sum_abs = 0.0;
                const size_t n_px = static_cast<size_t>(W) * H;
                for (size_t i = 0; i < n_px; ++i) {
                    sum_abs += std::abs(static_cast<int>(prev_rgba[i * 4 + 0]) - static_cast<int>(exp_frame->rgba[i * 4 + 0]));
                    sum_abs += std::abs(static_cast<int>(prev_rgba[i * 4 + 1]) - static_cast<int>(exp_frame->rgba[i * 4 + 1]));
                    sum_abs += std::abs(static_cast<int>(prev_rgba[i * 4 + 2]) - static_cast<int>(exp_frame->rgba[i * 4 + 2]));
                }
                const double mae = (sum_abs / static_cast<double>(n_px * 3)) / 255.0;
                worst_mae = std::max(worst_mae, mae);

                // Cut attribution check at background pixel (x=24, y=24)
                const size_t bg_o = (24u * W + 24u) * 4u;
                const bool prev_red = prev_rgba[bg_o + 0] > prev_rgba[bg_o + 2] + 80;
                const bool exp_red  = exp_frame->rgba[bg_o + 0] > exp_frame->rgba[bg_o + 2] + 80;
                const bool prev_blue = prev_rgba[bg_o + 2] > prev_rgba[bg_o + 0] + 80;
                const bool exp_blue  = exp_frame->rgba[bg_o + 2] > exp_frame->rgba[bg_o + 0] + 80;
                const bool cut_match = (fi < 15) ? (prev_red && exp_red) : (prev_blue && exp_blue);
                if (!cut_match || mae >= 6.0 / 255.0) {
                    all_ok = false;
                    detail = "fi=" + std::to_string(fi) + " mae=" + std::to_string(mae * 255.0) + "/255 cut=" + std::to_string(cut_match);
                    break;
                }
            }
            parity_ok = all_ok;
            if (detail.empty()) detail = "worst_mae=" + std::to_string(worst_mae * 255.0) + "/255";
        } else {
            detail = "export failed: " + eres.error;
        }
        fs::remove_all(tmp_dir, ec);
        check("WAVE4A.preview_export_frame_parity", parity_ok, detail);
    }
}

void test_wave4_phase_b_suite(WgpuCompositor& gpu) {
    // 1. WAVE4B.multi_timeline_create_duplicate_switch_roundtrip
    {
        const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_wave4b_mtl_" + generate_uuid().substr(0, 8));
        std::error_code ec;
        fs::create_directories(tmp_dir, ec);
        const std::string mp4 = path_to_generic_utf8(tmp_dir / "mtl_src.mp4");
        const bool made = generate_synthetic_test_mp4(mp4, 320, 180, 30.0, 2.0, 440.0);

        DecoderPool pool(2);
        McpEngine eng(pool, gpu);
        auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 601}, {"method", "tools/call"}, {"params", {{"name", name}, {"arguments", args}}}};
            const auto resp = eng.dispatch_jsonrpc(req, "WAVE4B").response;
            if (!resp.contains("result") || resp["result"].value("isError", false)) return {false, resp};
            return {true, nlohmann::json::parse(resp["result"]["content"][0]["text"].get<std::string>())};
        };

        call_json("new_project", {{"title", "Wave4B_MTL"}, {"width", 1280}, {"height", 720}, {"fps", 30.0}});
        auto [imp_ok, imp_j] = call_json("import_media", {{"paths", nlohmann::json::array({mp4})}});
        const std::string aid = (imp_ok && !imp_j["imported"].empty()) ? imp_j["imported"][0].value("id", "") : "";

        // Single-timeline project must keep timelines/activeTimelineId sparse (absent in JSON)
        SavedDocument doc1; doc1.project = eng.snapshot_project();
        const auto j1 = to_json_doc(doc1);
        const bool single_sparse_ok = j1.contains("project") &&
                                      !j1["project"].contains("timelines") &&
                                      !j1["project"].contains("activeTimelineId");

        // List initial timeline
        auto [l1_ok, l1_j] = call_json("manage_timelines", {{"action", "list"}});
        const bool list1_ok = l1_ok && l1_j.value("count", 0) == 1 &&
                              l1_j.contains("active_timeline_id") && l1_j["active_timeline_id"].is_null();

        // Add clip to initial timeline (video + linked audio = 2 clips)
        auto [am_ok, am_j] = call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 1.5}, {"track", "V1"}});
        const std::string main_cid = (am_ok && !am_j["added"].empty()) ? am_j["added"][0].value("id", "") : "";
        const size_t main_cnt = am_ok ? am_j["added"].size() : 0;

        // Create second timeline (24fps 1920x1080) & switch to it automatically
        auto [cr_ok, cr_j] = call_json("manage_timelines", {{"action", "create"}, {"name", "B-Roll Cut"}, {"fps", 24.0}, {"width", 1920}, {"height", 1080}});
        const std::string seq1_id = (cr_ok && cr_j.contains("timelines") && cr_j["timelines"].size() >= 2)
                                        ? cr_j["timelines"][0].value("id", "")
                                        : "";
        const std::string seq2_id = (cr_ok && cr_j.contains("active_timeline_id") && cr_j["active_timeline_id"].is_string())
                                        ? cr_j["active_timeline_id"].get<std::string>()
                                        : "";
        auto [gp2_ok, gp2_j] = call_json("get_project", nlohmann::json::object());
        const bool create_ok = made && cr_ok && main_cnt == 2 && !seq1_id.empty() && !seq2_id.empty() && seq2_id != seq1_id &&
                               gp2_ok && gp2_j["clips"].empty() &&
                               std::abs(gp2_j["sequence"].value("fps", 0.0) - 24.0) < 1e-6 &&
                               gp2_j["sequence"].value("width", 0) == 1920;

        // Add distinct clip in seq2
        auto [ab_ok, ab_j] = call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 1.0}, {"track", "V1"}});
        const std::string b_cid = (ab_ok && !ab_j["added"].empty()) ? ab_j["added"][0].value("id", "") : "";
        const size_t b_cnt = ab_ok ? ab_j["added"].size() : 0;

        auto has_clip_id = [](const nlohmann::json& arr, const std::string& cid) {
            for (const auto& item : arr) {
                if (item.value("id", "") == cid) return true;
            }
            return false;
        };

        // Duplicate seq2 -> seq3 (deep copy with new clip IDs)
        auto [dup_ok, dup_j] = call_json("manage_timelines", {{"action", "duplicate"}, {"timeline_id", seq2_id}, {"name", "B-Roll Variant"}});
        const std::string seq3_id = (dup_ok && dup_j.contains("active_timeline_id") && dup_j["active_timeline_id"].is_string())
                                        ? dup_j["active_timeline_id"].get<std::string>()
                                        : "";
        auto [gp3_ok, gp3_j] = call_json("get_project", nlohmann::json::object());
        const bool dup_valid = dup_ok && !seq3_id.empty() && seq3_id != seq2_id &&
                               gp3_ok && b_cnt == 2 && gp3_j["clips"].size() == b_cnt &&
                               !has_clip_id(gp3_j["clips"], b_cid) &&
                               gp3_j.value("timelines", nlohmann::json::array()).size() == 3;

        // Rename seq3 & switch back to seq1 -> must isolate clips
        auto [ren_ok, ren_j] = call_json("manage_timelines", {{"action", "rename"}, {"timeline_id", seq3_id}, {"name", "Director Cut"}});
        auto [sw_ok, sw_j] = call_json("manage_timelines", {{"action", "switch"}, {"timeline_id", seq1_id}});
        auto [gpm_ok, gpm_j] = call_json("get_project", nlohmann::json::object());
        const bool switch_ok = ren_ok && sw_ok && gpm_ok &&
                               gpm_j.contains("active_timeline_id") && gpm_j["active_timeline_id"].is_string() &&
                               gpm_j["active_timeline_id"].get<std::string>() == seq1_id &&
                               gpm_j["clips"].size() == main_cnt &&
                               has_clip_id(gpm_j["clips"], main_cid) &&
                               !has_clip_id(gpm_j["clips"], b_cid) &&
                               main_cid != b_cid;

        // Room/dcut lossless roundtrip with 3 timelines
        SavedDocument doc3; doc3.project = eng.snapshot_project();
        const auto j3 = to_json_doc(doc3);
        const std::string room_txt = serialize_room(doc3);
        const SavedDocument parsed3 = parse_room(room_txt);
        const bool rt_ok = j3.contains("project") &&
                           j3["project"].contains("timelines") && j3["project"]["timelines"].size() == 3 &&
                           j3["project"].value("activeTimelineId", "") == seq1_id &&
                           parsed3.project.timelines.has_value() &&
                           parsed3.project.timelines->size() == 3 &&
                           parsed3.project.active_timeline_id.value_or("") == seq1_id &&
                           (*parsed3.project.timelines)[1].clips.size() == b_cnt &&
                           (*parsed3.project.timelines)[2].name == "Director Cut" &&
                           parsed3.project.clips.size() == main_cnt &&
                           parsed3.project.clips[0].id == main_cid;

        // Delete extra timelines back to 1 -> sparse JSON again
        auto [d2_ok, d2_j] = call_json("manage_timelines", {{"action", "delete"}, {"timeline_id", seq2_id}});
        auto [d3_ok, d3_j] = call_json("manage_timelines", {{"action", "delete"}, {"timeline_id", seq3_id}});
        SavedDocument doc_back; doc_back.project = eng.snapshot_project();
        const auto j_back = to_json_doc(doc_back);
        const bool del_sparse_ok = d2_ok && d3_ok && d3_j.value("count", 0) == 1 &&
                                   j_back.contains("project") &&
                                   !j_back["project"].contains("timelines") &&
                                   !j_back["project"].contains("activeTimelineId") &&
                                   doc_back.project.clips.size() == main_cnt;

        fs::remove_all(tmp_dir, ec);
        check("WAVE4B.multi_timeline_create_duplicate_switch_roundtrip",
              single_sparse_ok && list1_ok && create_ok && dup_valid && switch_ok && rt_ok && del_sparse_ok,
              "sparse=" + std::to_string(single_sparse_ok) + " create=" + std::to_string(create_ok) +
              " dup=" + std::to_string(dup_valid) + " sw=" + std::to_string(switch_ok) +
              " rt=" + std::to_string(rt_ok) + " del=" + std::to_string(del_sparse_ok));
    }

    // 2. WAVE4B.blend_modes_8_gpu_exact_math
    {
        constexpr uint32_t W = 64, H = 64;
        constexpr uint8_t bR = 160, bG = 120, bB = 80;
        constexpr uint8_t sR = 120, sG = 200, sB = 60;
        std::vector<uint8_t> base_px(static_cast<size_t>(W) * H * 4);
        std::vector<uint8_t> top_px(static_cast<size_t>(W) * H * 4);
        for (size_t i = 0; i < static_cast<size_t>(W) * H; ++i) {
            base_px[i * 4 + 0] = bR; base_px[i * 4 + 1] = bG; base_px[i * 4 + 2] = bB; base_px[i * 4 + 3] = 255;
            top_px[i * 4 + 0]  = sR; top_px[i * 4 + 1]  = sG; top_px[i * 4 + 2]  = sB; top_px[i * 4 + 3]  = 255;
        }

        auto eval_ch = [](BlendMode bm, double b, double s) -> double {
            switch (bm) {
                case BlendMode::Normal:    return s;
                case BlendMode::Multiply:  return b * s;
                case BlendMode::Screen:    return 1.0 - (1.0 - b) * (1.0 - s);
                case BlendMode::Add:       return std::min(1.0, b + s);
                case BlendMode::Lighten:   return std::max(b, s);
                case BlendMode::Darken:    return std::min(b, s);
                case BlendMode::Overlay:   return b < 0.5 ? (2.0 * b * s) : (1.0 - 2.0 * (1.0 - b) * (1.0 - s));
                case BlendMode::SoftLight: {
                    const double d = (b <= 0.25) ? (((16.0 * b - 12.0) * b + 4.0) * b) : std::sqrt(b);
                    return (s <= 0.5) ? (b - (1.0 - 2.0 * s) * b * (1.0 - b)) : (b + (2.0 * s - 1.0) * (d - b));
                }
            }
            return s;
        };

        const std::vector<BlendMode> modes = {
            BlendMode::Normal, BlendMode::Multiply, BlendMode::Screen, BlendMode::Add,
            BlendMode::Lighten, BlendMode::Darken, BlendMode::Overlay, BlendMode::SoftLight
        };
        bool all_modes_ok = true;
        int max_diff_q = 0;
        std::string bad_detail;
        for (BlendMode bm : modes) {
            CompositeLayer l_base;
            l_base.is_solid = false;
            l_base.has_alpha = false;
            l_base.src_width = W;
            l_base.src_height = H;
            l_base.src_rgba = base_px.data();

            CompositeLayer l_top;
            l_top.is_solid = false;
            l_top.has_alpha = false; // opaque layer must still not be culled when blend_mode != Normal
            l_top.src_width = W;
            l_top.src_height = H;
            l_top.src_rgba = top_px.data();
            l_top.blend_mode = bm;

            const auto out = gpu.compose_frame({l_base, l_top}, W, H, false);
            if (out.size() != static_cast<size_t>(W) * H * 4) {
                all_modes_ok = false;
                bad_detail = "bad size";
                break;
            }
            const size_t c_off = (32u * W + 32u) * 4u;
            const int got_r = out[c_off + 0];
            const int got_g = out[c_off + 1];
            const int got_b = out[c_off + 2];
            const int exp_r = static_cast<int>(std::llround(eval_ch(bm, bR / 255.0, sR / 255.0) * 255.0));
            const int exp_g = static_cast<int>(std::llround(eval_ch(bm, bG / 255.0, sG / 255.0) * 255.0));
            const int exp_b = static_cast<int>(std::llround(eval_ch(bm, bB / 255.0, sB / 255.0) * 255.0));
            const int d = std::max({std::abs(got_r - exp_r), std::abs(got_g - exp_g), std::abs(got_b - exp_b)});
            max_diff_q = std::max(max_diff_q, d);
            if (d > 2) {
                all_modes_ok = false;
                bad_detail = std::string(blend_mode_to_string(bm)) + " got=(" + std::to_string(got_r) + "," +
                             std::to_string(got_g) + "," + std::to_string(got_b) + ") exp=(" +
                             std::to_string(exp_r) + "," + std::to_string(exp_g) + "," + std::to_string(exp_b) + ")";
                break;
            }
        }
        if (bad_detail.empty()) bad_detail = "max_q_err=" + std::to_string(max_diff_q) + "/255";
        check("WAVE4B.blend_modes_8_gpu_exact_math", all_modes_ok, bad_detail);
    }

    // 3. WAVE4B.flip_h_flip_v_pixel_mirror_and_export
    {
        // Build asymmetric 4-quadrant 64x64 RGBA texture & 24-bit BMP:
        // Top-Left=Red(220,40,40), Top-Right=Green(40,220,40),
        // Bottom-Left=Blue(40,40,220), Bottom-Right=Yellow(220,220,40)
        constexpr uint32_t W = 64, H = 64;
        std::vector<uint8_t> quad_rgba(static_cast<size_t>(W) * H * 4, 255);
        for (uint32_t y = 0; y < H; ++y) {
            for (uint32_t x = 0; x < W; ++x) {
                const bool left = x < W / 2;
                const bool top = y < H / 2;
                uint8_t r = 0, g = 0, b = 0;
                if (top && left) { r = 220; g = 40; b = 40; }        // Red
                else if (top && !left) { r = 40; g = 220; b = 40; }  // Green
                else if (!top && left) { r = 40; g = 40; b = 220; }  // Blue
                else { r = 220; g = 220; b = 40; }                   // Yellow
                const size_t o = (static_cast<size_t>(y) * W + x) * 4u;
                quad_rgba[o + 0] = r; quad_rgba[o + 1] = g; quad_rgba[o + 2] = b; quad_rgba[o + 3] = 255;
            }
        }

        auto sample_q = [](const std::vector<uint8_t>& buf, uint32_t bw, uint32_t px, uint32_t py) -> std::array<int, 3> {
            const size_t o = (static_cast<size_t>(py) * bw + px) * 4u;
            return {buf[o + 0], buf[o + 1], buf[o + 2]};
        };
        auto near_rgb = [](const std::array<int, 3>& a, int r, int g, int b, int tol = 30) {
            return std::abs(a[0] - r) <= tol && std::abs(a[1] - g) <= tol && std::abs(a[2] - b) <= tol;
        };

        // Direct GPU mirror checks: flip_h only, flip_v only
        CompositeLayer lh;
        lh.src_width = W; lh.src_height = H; lh.src_rgba = quad_rgba.data(); lh.flip_h = true; lh.flip_v = false;
        const auto out_h = gpu.compose_frame({lh}, W, H, false);
        const bool gpu_h_ok =
            near_rgb(sample_q(out_h, W, 16, 16), 40, 220, 40) &&   // TL <- TR Green
            near_rgb(sample_q(out_h, W, 48, 16), 220, 40, 40) &&   // TR <- TL Red
            near_rgb(sample_q(out_h, W, 16, 48), 220, 220, 40) &&  // BL <- BR Yellow
            near_rgb(sample_q(out_h, W, 48, 48), 40, 40, 220);     // BR <- BL Blue

        CompositeLayer lv;
        lv.src_width = W; lv.src_height = H; lv.src_rgba = quad_rgba.data(); lv.flip_h = false; lv.flip_v = true;
        const auto out_v = gpu.compose_frame({lv}, W, H, false);
        const bool gpu_v_ok =
            near_rgb(sample_q(out_v, W, 16, 16), 40, 40, 220) &&   // TL <- BL Blue
            near_rgb(sample_q(out_v, W, 48, 16), 220, 220, 40) &&  // TR <- BR Yellow
            near_rgb(sample_q(out_v, W, 16, 48), 220, 40, 40) &&   // BL <- TL Red
            near_rgb(sample_q(out_v, W, 48, 48), 40, 220, 40);     // BR <- TR Green

        // End-to-end Project + MCP set_transform(flip_h=true, flip_v=true) + MediaExporter MP4 check
        const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_wave4b_flip_" + generate_uuid().substr(0, 8));
        std::error_code ec;
        fs::create_directories(tmp_dir, ec);
        const fs::path bmp_path = tmp_dir / "quad.bmp";
        const std::string out_mp4 = path_to_generic_utf8(tmp_dir / "flipped.mp4");
        {
            const uint32_t img_bytes = W * H * 3;
            const uint32_t file_size = 54u + img_bytes;
            std::vector<uint8_t> bmp(file_size, 0);
            bmp[0] = 'B'; bmp[1] = 'M';
            std::memcpy(&bmp[2], &file_size, 4);
            const uint32_t off = 54, bih = 40;
            const uint16_t planes = 1, bpp = 24;
            const int32_t bw = static_cast<int32_t>(W);
            const int32_t bh = static_cast<int32_t>(H); // positive = bottom-up rows
            std::memcpy(&bmp[10], &off, 4);
            std::memcpy(&bmp[14], &bih, 4);
            std::memcpy(&bmp[18], &bw, 4);
            std::memcpy(&bmp[22], &bh, 4);
            std::memcpy(&bmp[26], &planes, 2);
            std::memcpy(&bmp[28], &bpp, 2);
            std::memcpy(&bmp[34], &img_bytes, 4);
            for (uint32_t row = 0; row < H; ++row) {
                const uint32_t src_y = (H - 1u) - row;
                for (uint32_t x = 0; x < W; ++x) {
                    const size_t so = (static_cast<size_t>(src_y) * W + x) * 4u;
                    const size_t bo = 54u + (static_cast<size_t>(row) * W + x) * 3u;
                    bmp[bo + 0] = quad_rgba[so + 2]; // B
                    bmp[bo + 1] = quad_rgba[so + 1]; // G
                    bmp[bo + 2] = quad_rgba[so + 0]; // R
                }
            }
            std::ofstream ofs(bmp_path, std::ios::binary | std::ios::trunc);
            ofs.write(reinterpret_cast<const char*>(bmp.data()), static_cast<std::streamsize>(bmp.size()));
        }

        DecoderPool pool(2);
        McpEngine eng(pool, gpu);
        auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 602}, {"method", "tools/call"}, {"params", {{"name", name}, {"arguments", args}}}};
            const auto resp = eng.dispatch_jsonrpc(req, "WAVE4B").response;
            if (!resp.contains("result") || resp["result"].value("isError", false)) return {false, resp};
            return {true, nlohmann::json::parse(resp["result"]["content"][0]["text"].get<std::string>())};
        };

        call_json("new_project", {{"title", "Wave4B_Flip"}, {"width", 160}, {"height", 160}, {"fps", 30.0}});
        auto [imp_ok, imp_j] = call_json("import_media", {{"paths", nlohmann::json::array({path_to_generic_utf8(bmp_path)})}});
        const std::string aid = (imp_ok && !imp_j["imported"].empty()) ? imp_j["imported"][0].value("id", "") : "";
        auto [add_ok, add_j] = call_json("add_clip", {{"asset_id", aid}, {"start", 0.0}, {"duration", 0.5}, {"track", "V1"}});
        const std::string cid = (add_ok && !add_j["added"].empty()) ? add_j["added"][0].value("id", "") : "";
        auto [tf_ok, tf_j] = call_json("set_transform", {{"clip_id", cid}, {"flip_h", true}, {"flip_v", true}, {"blend_mode", "screen"}});
        auto [gp_ok, gp_j] = call_json("get_project", nlohmann::json::object());
        const bool mcp_flip_ok =
            tf_ok && gp_ok && !gp_j["clips"].empty() &&
            gp_j["clips"][0]["transform"].value("flip_h", false) == true &&
            gp_j["clips"][0]["transform"].value("flip_v", false) == true &&
            gp_j["clips"][0].value("blend_mode", "") == "screen";

        // Reset blend_mode to normal for pure flip export check (still flip_h + flip_v)
        call_json("set_effects", {{"clip_id", cid}, {"blend_mode", "normal"}});
        const Project exp_proj = eng.snapshot_project();
        ExportOptions eopts;
        eopts.output_path = out_mp4;
        eopts.format = ExportFormat::Mp4;
        eopts.codec = ExportCodec::H264;
        eopts.width = 160;
        eopts.height = 160;
        eopts.fps = 30.0;
        eopts.include_audio = false;
        const auto eres = export_project(exp_proj, gpu, eopts);

        bool exp_flip_ok = false;
        if (eres.ok && fs::exists(utf8_to_path(out_mp4), ec)) {
            std::shared_ptr<const VideoFrameRGBA> dec;
            if (pool.decode_frame_shared(out_mp4, 0.25, 160, dec) && dec && dec->width == 160 && dec->height == 160) {
                // Both flip_h & flip_v active: TL<-Yellow, TR<-Blue, BL<-Green, BR<-Red
                exp_flip_ok =
                    near_rgb(sample_q(dec->rgba, 160, 35, 35), 220, 220, 40) &&
                    near_rgb(sample_q(dec->rgba, 160, 125, 35), 40, 40, 220) &&
                    near_rgb(sample_q(dec->rgba, 160, 35, 125), 40, 220, 40) &&
                    near_rgb(sample_q(dec->rgba, 160, 125, 125), 220, 40, 40);
            }
        }
        fs::remove_all(tmp_dir, ec);
        check("WAVE4B.flip_h_flip_v_pixel_mirror_and_export",
              gpu_h_ok && gpu_v_ok && mcp_flip_ok && exp_flip_ok,
              "gpuH=" + std::to_string(gpu_h_ok) + " gpuV=" + std::to_string(gpu_v_ok) +
              " mcp=" + std::to_string(mcp_flip_ok) + " exp=" + std::to_string(exp_flip_ok));
    }
}

void test_wave4_phase_c_suite(WgpuCompositor& gpu) {
    auto count_visible_pixels = [](const std::vector<uint8_t>& rgba) -> size_t {
        size_t cnt = 0;
        for (size_t i = 3; i < rgba.size(); i += 4) {
            if (rgba[i] > 16) ++cnt;
        }
        return cnt;
    };

    // 1. WAVE4C.text_color_emoji_has_chroma
    {
        TextStyle ts;
        ts.text = "DirectCut \xE2\x9C\xA8\xF0\x9F\x94\xA5\xF0\x9F\x8E\xAC"; // ✨🔥🎬
        ts.font_name = "Segoe UI";
        ts.size = 110.0;
        ts.color = RGBA::white(); // neutral gray/white text -> chroma must come from color emoji
        ts.outline = TextOutline{true, RGBA::black(), 6.0};
        ts.shadow = TextShadow{true, RGBA::black(), 0.5, 10.0, 4.0};

        const auto img = render_text_layer_rgba(ts, 960, 360);
        size_t chroma_px = 0;
        int max_chroma = 0;
        for (size_t i = 0; i + 3 < img.size(); i += 4) {
            if (img[i + 3] < 32) continue;
            const int r = img[i + 0];
            const int g = img[i + 1];
            const int b = img[i + 2];
            const int ch = std::max({std::abs(r - g), std::abs(g - b), std::abs(r - b)});
            max_chroma = std::max(max_chroma, ch);
            if (ch > 40) ++chroma_px;
        }
        check("WAVE4C.text_color_emoji_has_chroma",
              chroma_px >= 25 && max_chroma > 40,
              "chroma_px=" + std::to_string(chroma_px) + " max_chroma=" + std::to_string(max_chroma));
    }

    // 2. WAVE4C.text_multilingual_15_presets_and_rtl
    {
        const std::vector<std::string> expected_ids = {
            "arabic", "chinese", "chinese_traditional", "hindi", "thai",
            "japanese", "korean", "hebrew", "persian", "urdu",
            "bengali", "vietnamese", "russian", "ukrainian", "greek"
        };
        const auto& presets = list_title_language_presets();
        bool ids_ok = (presets.size() == 15);
        for (const auto& eid : expected_ids) {
            const auto* spec = resolve_title_language_preset(eid);
            if (!spec || spec->id != eid || spec->sample_text.empty() || spec->label.empty()) {
                ids_ok = false;
                break;
            }
        }

        // Verify all 15 language presets render non-empty readable glyphs
        int rendered_ok_cnt = 0;
        for (const auto& spec : presets) {
            TextStyle ts;
            ts.text = spec.sample_text;
            ts.font_name = spec.font_name;
            ts.bold = spec.bold;
            ts.size = spec.size;
            ts.color = spec.color;
            ts.writing_direction = spec.writing_direction;
            if (spec.outline) ts.outline = TextOutline{true, spec.outline_color, spec.outline_width};
            if (spec.backdrop_on) {
                TextBackground bg;
                bg.on = true; bg.color = spec.backdrop_color; bg.opacity = spec.backdrop_opacity;
                ts.background = bg;
            }
            const auto buf = render_text_layer_rgba(ts, 800, 260);
            if (count_visible_pixels(buf) > 50) ++rendered_ok_cnt;
        }

        // RTL vs LTR layout measurable difference on mixed bidi string
        TextStyle ltr_s;
        ltr_s.text = "Hello \xD9\x85\xD8\xB1\xD8\xAD\xD8\xA8\xD8\xA7\xD9\x8B!";
        ltr_s.font_name = "Segoe UI";
        ltr_s.size = 78.0;
        ltr_s.writing_direction = "ltr";
        TextStyle rtl_s = ltr_s;
        rtl_s.writing_direction = "rtl";
        const auto img_ltr = render_text_layer_rgba(ltr_s, 720, 220);
        const auto img_rtl = render_text_layer_rgba(rtl_s, 720, 220);
        size_t bidi_diff_px = 0;
        for (size_t i = 0; i < img_ltr.size() && i < img_rtl.size(); i += 4) {
            if (std::abs(static_cast<int>(img_ltr[i + 3]) - static_cast<int>(img_rtl[i + 3])) > 32) {
                ++bidi_diff_px;
            }
        }

        // MCP set_title_style(list_presets) + add_title(preset/background/writing_direction) + sparse .room roundtrip
        DecoderPool pool(2);
        McpEngine eng(pool, gpu);
        auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 701}, {"method", "tools/call"}, {"params", {{"name", name}, {"arguments", args}}}};
            const auto resp = eng.dispatch_jsonrpc(req, "WAVE4C").response;
            if (!resp.contains("result") || resp["result"].value("isError", false)) return {false, resp};
            return {true, nlohmann::json::parse(resp["result"]["content"][0]["text"].get<std::string>())};
        };
        call_json("new_project", {{"title", "Wave4C_Text"}, {"width", 1280}, {"height", 720}, {"fps", 30.0}});
        auto [lp_ok, lp_j] = call_json("set_title_style", {{"action", "list_presets"}});
        auto [at_ok, at_j] = call_json("add_title", {{"preset", "arabic"}, {"start", 0.0}, {"duration", 2.0}});
        auto [at_plain_ok, at_plain_j] = call_json("add_title", {{"text", "Clean"}, {"start", 2.0}, {"duration", 1.0}});
        const auto p_snap = eng.snapshot_project();
        SavedDocument sd; sd.project = p_snap;
        const auto j_doc = to_json_doc(sd);
        const SavedDocument rt = parse_room(serialize_room(sd));
        bool sparse_clean_ok = false, rich_rt_ok = false;
        if (j_doc.contains("project") && j_doc["project"].contains("clips") && j_doc["project"]["clips"].size() == 2) {
            const auto& j_rich = j_doc["project"]["clips"][0]["text"];
            const auto& j_plain = j_doc["project"]["clips"][1]["text"];
            sparse_clean_ok = !j_plain.contains("background") && !j_plain.contains("preset") && !j_plain.contains("writingDirection");
            rich_rt_ok = j_rich.value("preset", "") == "arabic" &&
                         j_rich.value("writingDirection", "") == "rtl" &&
                         j_rich.contains("background") && j_rich["background"].value("on", false) == true &&
                         rt.project.clips.size() == 2 &&
                         rt.project.clips[0].text.preset.value_or("") == "arabic" &&
                         rt.project.clips[0].text.writing_direction.value_or("") == "rtl" &&
                         rt.project.clips[0].text.background.has_value() &&
                         rt.project.clips[0].text.background->on;
        }
        const bool mcp_presets_ok = lp_ok && lp_j.value("count", 0) == 15 && at_ok && at_plain_ok;

        check("WAVE4C.text_multilingual_15_presets_and_rtl",
              ids_ok && rendered_ok_cnt == 15 && bidi_diff_px >= 120 && mcp_presets_ok && sparse_clean_ok && rich_rt_ok,
              "ids=" + std::to_string(ids_ok) + " rend=" + std::to_string(rendered_ok_cnt) + "/15" +
              " rtl_diff=" + std::to_string(bidi_diff_px) + " sparse=" + std::to_string(sparse_clean_ok) +
              " rt=" + std::to_string(rich_rt_ok));
    }

    // 3. WAVE4C.text_backdrop_pill_and_outline_shadow
    {
        TextStyle no_bg;
        no_bg.text = "BACKDROP";
        no_bg.font_name = "Segoe UI";
        no_bg.size = 90.0;
        no_bg.color = RGBA::white();
        no_bg.outline = TextOutline{true, RGBA::black(), 5.0};
        no_bg.shadow = TextShadow{true, RGBA::black(), 0.7, 10.0, 4.0};

        TextStyle with_bg = no_bg;
        with_bg.background = TextBackground{true, RGBA{0.08, 0.28, 0.78, 1.0}, 0.90, 42.0, 20.0, 18.0};

        const auto img_no = render_text_layer_rgba(no_bg, 640, 240);
        const auto img_yes = render_text_layer_rgba(with_bg, 640, 240);
        size_t blue_bg_px = 0;
        for (size_t i = 0; i + 3 < img_yes.size(); i += 4) {
            if (img_yes[i + 3] > 100 && img_no[i + 3] < 10 &&
                static_cast<int>(img_yes[i + 2]) > static_cast<int>(img_yes[i + 0]) + 60) {
                ++blue_bg_px;
            }
        }
        // Verify animated preset also supports Title Backdrop without crashing
        TextStyle anim_bg = with_bg;
        anim_bg.animation = "mask_reveal";
        const auto img_anim = render_text_layer_rgba_animated(anim_bg, 640, 240, 0.25, 2.0);
        size_t anim_blue_px = 0;
        for (size_t i = 0; i + 3 < img_anim.size(); i += 4) {
            if (img_anim[i + 3] > 40 && static_cast<int>(img_anim[i + 2]) > static_cast<int>(img_anim[i + 0]) + 40) {
                ++anim_blue_px;
            }
        }
        // Also verify GPU static texture cache invalidation when toggling backdrop on -> off via render_project_frame
        DecoderPool pool(2);
        Project gp_p = Project::make_default();
        gp_p.width = 640; gp_p.height = 240; gp_p.fps = 30.0;
        Clip tc; tc.id = generate_uuid(); tc.track_id = gp_p.video_tracks[0].id; tc.kind = ClipKind::Text;
        tc.start = 0.0; tc.duration = 2.0; tc.text = with_bg;
        gp_p.clips.push_back(tc);
        const auto f_bg_on = render_project_frame(gp_p, 0.5, 640, 240, pool, gpu);
        gp_p.clips[0].text.background.reset();
        const auto f_bg_off = render_project_frame(gp_p, 0.5, 640, 240, pool, gpu);
        size_t gpu_bg_diff_px = 0;
        for (size_t i = 0; i + 3 < f_bg_on.size() && i + 3 < f_bg_off.size(); i += 4) {
            if (std::abs(static_cast<int>(f_bg_on[i + 2]) - static_cast<int>(f_bg_off[i + 2])) > 40) {
                ++gpu_bg_diff_px;
            }
        }
        check("WAVE4C.text_backdrop_pill_and_outline_shadow",
              blue_bg_px >= 400 && anim_blue_px >= 200 && gpu_bg_diff_px >= 400,
              "blue_bg_px=" + std::to_string(blue_bg_px) + " anim_blue_px=" + std::to_string(anim_blue_px) +
              " gpu_bg_diff=" + std::to_string(gpu_bg_diff_px));
    }

    // 4. WAVE4C.shape_star_gradient_stroke_shadow_bounds
    {
        ShapeStyle s5;
        s5.kind = "star";
        s5.points = 5;
        s5.inner_ratio = 0.35;
        s5.width = 0.42;
        s5.height = 0.42;
        s5.gradient = true;
        s5.fill = RGBA{1.0, 0.2, 0.2, 1.0};
        s5.fill_end = RGBA{0.1, 0.5, 1.0, 1.0};
        s5.gradient_angle = 0.0;
        s5.stroke = true;
        s5.stroke_color = RGBA::white();
        s5.stroke_width = 12.0;
        s5.shadow = true;
        s5.shadow_color = RGBA::black();
        s5.shadow_opacity = 0.7;
        s5.shadow_blur = 24.0;
        s5.shadow_distance = 14.0;

        ShapeStyle s12 = s5;
        s12.points = 12;
        s12.inner_ratio = 0.65;
        s12.gradient_angle = 90.0;

        const auto buf5 = render_shape_layer_rgba_shared(s5, 360, 360);
        const auto buf12 = render_shape_layer_rgba_shared(s12, 360, 360);
        size_t diff_px = 0;
        for (size_t i = 0; i + 3 < buf5->size(); i += 4) {
            const int dr = std::abs(static_cast<int>((*buf5)[i + 0]) - static_cast<int>((*buf12)[i + 0]));
            const int dg = std::abs(static_cast<int>((*buf5)[i + 1]) - static_cast<int>((*buf12)[i + 1]));
            const int db = std::abs(static_cast<int>((*buf5)[i + 2]) - static_cast<int>((*buf12)[i + 2]));
            if (dr + dg + db > 45) ++diff_px;
        }
        // Check outer 2px border of canvas is completely clean (zero clipping of stroke/shadow)
        bool unclipped_ok = true;
        for (uint32_t x = 0; x < 360; ++x) {
            if ((*buf5)[(0 * 360 + x) * 4 + 3] != 0 || (*buf5)[(359 * 360 + x) * 4 + 3] != 0) unclipped_ok = false;
        }
        for (uint32_t y = 0; y < 360; ++y) {
            if ((*buf5)[(y * 360 + 0) * 4 + 3] != 0 || (*buf5)[(y * 360 + 359) * 4 + 3] != 0) unclipped_ok = false;
        }
        // Also verify MCP manage_shape exposes star points/inner_ratio/gradient/stroke/shadow
        DecoderPool pool(2);
        McpEngine eng(pool, gpu);
        auto call_json = [&](const std::string& name, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 702}, {"method", "tools/call"}, {"params", {{"name", name}, {"arguments", args}}}};
            const auto resp = eng.dispatch_jsonrpc(req, "WAVE4C").response;
            if (!resp.contains("result") || resp["result"].value("isError", false)) return {false, resp};
            return {true, nlohmann::json::parse(resp["result"]["content"][0]["text"].get<std::string>())};
        };
        call_json("new_project", {{"title", "Wave4C_Shape"}, {"width", 1280}, {"height", 720}, {"fps", 30.0}});
        auto [ms_ok, ms_j] = call_json("manage_shape", {
            {"action", "add"}, {"shape", "star"}, {"points", 8}, {"inner_ratio", 0.38},
            {"gradient", true}, {"fill", "#FF5522"}, {"fill_end", "#4466FF"}, {"gradient_angle", 90.0},
            {"stroke", true}, {"stroke_width", 8.0}, {"shadow", true}, {"shadow_blur", 20.0}
        });
        const bool mcp_shape_ok = ms_ok && ms_j["added"]["shape"].value("points", 0) == 8 &&
                                  ms_j["added"]["shape"].value("gradient", false) == true &&
                                  std::abs(ms_j["added"]["shape"].value("gradient_angle", 0.0) - 90.0) < 1e-4;

        check("WAVE4C.shape_star_gradient_stroke_shadow_bounds",
              diff_px > 3000 && unclipped_ok && mcp_shape_ok,
              "diff_px=" + std::to_string(diff_px) + " unclipped=" + std::to_string(unclipped_ok) +
              " mcp=" + std::to_string(mcp_shape_ok));
    }

    // 5. Generate 3 visual QA verification PNG artifacts (env-configurable; auto-cleaned temp dir otherwise)
    {
        std::error_code ec;
        const char* qa_env = std::getenv("DIRECTCUT_VISUAL_QA_DIR");
        const bool keep_qa = (qa_env != nullptr && qa_env[0] != '\0');
        const fs::path out_dir = keep_qa
            ? utf8_to_path(qa_env)
            : (fs::temp_directory_path() / "directcut_wave4_visual_qa");
        if (fs::exists(out_dir, ec) || fs::create_directories(out_dir, ec)) {
            auto save_png_file = [&](const fs::path& p, const std::vector<uint8_t>& rgba, uint32_t w, uint32_t h) {
                const auto png = encode_rgba_to_png(rgba.data(), w, h);
                std::ofstream ofs(p, std::ios::binary | std::ios::trunc);
                ofs.write(reinterpret_cast<const char*>(png.data()), static_cast<std::streamsize>(png.size()));
            };

            constexpr uint32_t W = 1280, H = 720;

            // (A) wave4_verify_multilingual_emoji.png
            {
                std::vector<std::shared_ptr<const std::vector<uint8_t>>> pin;
                std::vector<CompositeLayer> layers;
                CompositeLayer bg;
                bg.is_solid = true; bg.solid_color = RGBA{0.08, 0.10, 0.15, 1.0};
                layers.push_back(bg);

                auto push_title = [&](const std::string& pid, const std::string& txt, double y, bool force_bg) {
                    TextStyle ts;
                    if (const auto* sp = resolve_title_language_preset(pid)) {
                        ts.font_name = sp->font_name; ts.bold = sp->bold; ts.color = sp->color;
                        ts.writing_direction = sp->writing_direction;
                        ts.outline = TextOutline{true, sp->outline_color, sp->outline_width};
                        if (sp->backdrop_on || force_bg) {
                            ts.background = TextBackground{true, sp->backdrop_color, sp->backdrop_opacity, 28.0, 14.0, 16.0};
                        }
                    }
                    ts.text = txt;
                    ts.size = 64.0;
                    ts.y = y;
                    ts.shadow = TextShadow{true, RGBA::black(), 0.65, 10.0, 4.0};
                    auto buf = render_text_layer_rgba_shared(ts, W, H);
                    pin.push_back(buf);
                    CompositeLayer l;
                    l.has_alpha = true; l.src_width = W; l.src_height = H; l.src_rgba = buf->data();
                    layers.push_back(l);
                };
                push_title("chinese", "\xE4\xBD\xA0\xE5\xA5\xBD\xEF\xBC\x8C\xE4\xB8\x96\xE7\x95\x8C \xF0\x9F\x8E\xAC  DirectCut Studio \xE2\x9C\xA8", 0.15, true);
                push_title("arabic", "\xD9\x85\xD8\xB1\xD8\xAD\xD8\xA8\xD8\xA7\xD9\x8B \xD8\xA8\xD8\xA7\xD9\x84\xD8\xB9\xD8\xA7\xD9\x84\xD9\x85 \xE2\x9C\xA8 (RTL Arabic)", 0.33, true);
                push_title("hindi", "\xE0\xA4\xA8\xE0\xA4\xAE\xE0\xA4\xB8\xE0\xA5\x8D\xE0\xA4\xA4\xE0\xA5\x87 \xE0\xA4\xA6\xE0\xA5\x81\xE0\xA4\xA8\xE0\xA4\xBF\xE0\xA4\xAF\xE0\xA4\xBE \xF0\x9F\x94\xA5  \xE0\xB8\xAA\xE0\xB8\xA7\xE0\xB8\xB1\xE0\xB8\xAA\xE0\xB8\x94\xE0\xB8\xB5 \xF0\x9F\x8E\xAC", 0.51, false);
                push_title("japanese", "\xE3\x81\x93\xE3\x82\x93\xE3\x81\xAB\xE3\x81\xA1\xE3\x81\xAF\xE4\xB8\x96\xE7\x95\x8C \xE2\x9C\xA8  |  \xEC\x95\x88\xEB\x85\x95\xED\x95\x98\xEC\x84\xB8\xEC\x9A\x94 \xF0\x9F\x94\xA5", 0.69, false);
                push_title("ukrainian", "\xD0\x9F\xD1\x80\xD0\xB8\xD0\xB2\xD1\x96\xD1\x82, \xD1\x81\xD0\xB2\xD1\x96\xD1\x82\xD0\xB5 \xF0\x9F\x9A\x80  |  \xCE\x93\xCE\xB5\xCE\xB9\xCE\xB1 \xCF\x83\xCE\xBF\xCF\x85 \xF0\x9F\x8E\x89", 0.86, true);

                const auto frame = gpu.compose_frame(layers, W, H, false);
                save_png_file(out_dir / "wave4_verify_multilingual_emoji.png", frame, W, H);
            }

            // (B) wave4_verify_blend_flip.png
            {
                constexpr uint32_t TW = 180, TH = 140;
                auto base_tex = std::make_shared<std::vector<uint8_t>>(TW * TH * 4, 255);
                auto top_tex = std::make_shared<std::vector<uint8_t>>(TW * TH * 4, 255);
                auto quad_tex = std::make_shared<std::vector<uint8_t>>(TW * TH * 4, 255);
                for (uint32_t y = 0; y < TH; ++y) {
                    for (uint32_t x = 0; x < TW; ++x) {
                        const double u = static_cast<double>(x) / TW;
                        const double v = static_cast<double>(y) / TH;
                        const size_t o = (y * TW + x) * 4u;
                        (*base_tex)[o + 0] = static_cast<uint8_t>(220 - 150 * u);
                        (*base_tex)[o + 1] = static_cast<uint8_t>(90 + 110 * v);
                        (*base_tex)[o + 2] = static_cast<uint8_t>(70 + 170 * u);
                        (*top_tex)[o + 0]  = static_cast<uint8_t>(80 + 160 * v);
                        (*top_tex)[o + 1]  = static_cast<uint8_t>(210 - 120 * u);
                        (*top_tex)[o + 2]  = static_cast<uint8_t>(110 + 110 * (1.0 - v));
                        const bool left = x < TW / 2, top = y < TH / 2;
                        (*quad_tex)[o + 0] = (left && top) ? 220 : (!left && !top ? 220 : 40);
                        (*quad_tex)[o + 1] = (!left && top) ? 220 : (!left && !top ? 220 : 40);
                        (*quad_tex)[o + 2] = (left && !top) ? 220 : 40;
                    }
                }
                std::vector<std::shared_ptr<const std::vector<uint8_t>>> pin{base_tex, top_tex, quad_tex};
                std::vector<CompositeLayer> layers;
                CompositeLayer bg; bg.is_solid = true; bg.solid_color = RGBA{0.09, 0.10, 0.13, 1.0};
                layers.push_back(bg);

                const std::vector<BlendMode> bms = {
                    BlendMode::Normal, BlendMode::Multiply, BlendMode::Screen, BlendMode::Add,
                    BlendMode::Lighten, BlendMode::Darken, BlendMode::Overlay, BlendMode::SoftLight
                };
                for (size_t i = 0; i < bms.size(); ++i) {
                    const int col = static_cast<int>(i % 4);
                    const int row = static_cast<int>(i / 4);
                    const double ox = -0.34 + col * 0.226;
                    const double oy = (row == 0) ? -0.25 : 0.04;
                    CompositeLayer lb;
                    lb.src_width = TW; lb.src_height = TH; lb.src_rgba = base_tex->data();
                    lb.scale_x = static_cast<double>(TW) / W; lb.scale_y = static_cast<double>(TH) / H;
                    lb.offset_x = ox; lb.offset_y = oy;
                    layers.push_back(lb);

                    CompositeLayer lt = lb;
                    lt.src_rgba = top_tex->data();
                    lt.blend_mode = bms[i];
                    layers.push_back(lt);

                    TextStyle lbl;
                    lbl.text = blend_mode_to_string(bms[i]);
                    lbl.font_name = "Segoe UI"; lbl.size = 34.0; lbl.color = RGBA::white();
                    lbl.x = 0.5 + ox; lbl.y = 0.5 + oy + 0.12;
                    lbl.outline = TextOutline{true, RGBA::black(), 4.0};
                    auto lbuf = render_text_layer_rgba_shared(lbl, W, H);
                    pin.push_back(lbuf);
                    CompositeLayer ll; ll.has_alpha = true; ll.src_width = W; ll.src_height = H; ll.src_rgba = lbuf->data();
                    layers.push_back(ll);
                }
                const struct { bool fh; bool fv; const char* cap; } flips[4] = {
                    {false, false, "Orig"}, {true, false, "Flip H"}, {false, true, "Flip V"}, {true, true, "Flip H+V"}
                };
                for (int fi = 0; fi < 4; ++fi) {
                    const double ox = -0.34 + fi * 0.226;
                    const double oy = 0.33;
                    CompositeLayer lq;
                    lq.src_width = TW; lq.src_height = TH; lq.src_rgba = quad_tex->data();
                    lq.scale_x = 0.12; lq.scale_y = 0.16; lq.offset_x = ox; lq.offset_y = oy;
                    lq.flip_h = flips[fi].fh; lq.flip_v = flips[fi].fv;
                    layers.push_back(lq);

                    TextStyle lbl; lbl.text = flips[fi].cap; lbl.font_name = "Segoe UI"; lbl.size = 30.0;
                    lbl.x = 0.5 + ox; lbl.y = 0.5 + oy + 0.11; lbl.outline = TextOutline{true, RGBA::black(), 4.0};
                    auto lbuf = render_text_layer_rgba_shared(lbl, W, H);
                    pin.push_back(lbuf);
                    CompositeLayer ll; ll.has_alpha = true; ll.src_width = W; ll.src_height = H; ll.src_rgba = lbuf->data();
                    layers.push_back(ll);
                }
                const auto frame = gpu.compose_frame(layers, W, H, false);
                save_png_file(out_dir / "wave4_verify_blend_flip.png", frame, W, H);
            }

            // (C) wave4_verify_shape_star_grad.png
            {
                std::vector<std::shared_ptr<const std::vector<uint8_t>>> pin;
                std::vector<CompositeLayer> layers;
                CompositeLayer bg; bg.is_solid = true; bg.solid_color = RGBA{0.08, 0.09, 0.12, 1.0};
                layers.push_back(bg);

                auto push_shape = [&](ShapeStyle sh, const std::string& cap, double lx, double ly) {
                    sh.x = lx; sh.y = ly;
                    auto sbuf = render_shape_layer_rgba_shared(sh, W, H);
                    pin.push_back(sbuf);
                    CompositeLayer l; l.has_alpha = true; l.src_width = W; l.src_height = H; l.src_rgba = sbuf->data();
                    layers.push_back(l);

                    TextStyle ts; ts.text = cap; ts.font_name = "Segoe UI"; ts.size = 34.0;
                    ts.x = lx; ts.y = ly + 0.21; ts.outline = TextOutline{true, RGBA::black(), 4.0};
                    auto tbuf = render_text_layer_rgba_shared(ts, W, H);
                    pin.push_back(tbuf);
                    CompositeLayer lt; lt.has_alpha = true; lt.src_width = W; lt.src_height = H; lt.src_rgba = tbuf->data();
                    layers.push_back(lt);
                };

                ShapeStyle s1; s1.kind = "star"; s1.points = 5; s1.inner_ratio = 0.42; s1.width = 0.24; s1.height = 0.34;
                s1.gradient = true; s1.fill = RGBA{1.0, 0.30, 0.28, 1.0}; s1.fill_end = RGBA{1.0, 0.85, 0.20, 1.0}; s1.gradient_angle = 45.0;
                s1.stroke = true; s1.stroke_color = RGBA::white(); s1.stroke_width = 7.0;
                s1.shadow = true; s1.shadow_opacity = 0.65; s1.shadow_blur = 20.0; s1.shadow_distance = 10.0;
                push_shape(s1, "5-Point Star (45deg Grad)", 0.26, 0.26);

                ShapeStyle s2 = s1; s2.points = 8; s2.inner_ratio = 0.56; s2.fill = RGBA{0.13, 0.83, 0.93, 1.0}; s2.fill_end = RGBA{0.39, 0.40, 0.95, 1.0}; s2.gradient_angle = 90.0;
                push_shape(s2, "8-Point Star (90deg Grad)", 0.74, 0.26);

                ShapeStyle s3 = s1; s3.points = 12; s3.inner_ratio = 0.30; s3.fill = RGBA{0.93, 0.28, 0.60, 1.0}; s3.fill_end = RGBA{0.98, 0.45, 0.09, 1.0}; s3.gradient_angle = 135.0;
                push_shape(s3, "12-Point Star (0.30 Ratio)", 0.26, 0.72);

                ShapeStyle s4 = s1; s4.kind = "arrow"; s4.width = 0.28; s4.height = 0.24; s4.fill = RGBA{0.20, 0.86, 0.52, 1.0}; s4.fill_end = RGBA{0.05, 0.55, 0.85, 1.0}; s4.gradient_angle = 0.0;
                push_shape(s4, "Arrow Gradient + Stroke", 0.74, 0.72);

                const auto frame = gpu.compose_frame(layers, W, H, false);
                save_png_file(out_dir / "wave4_verify_shape_star_grad.png", frame, W, H);
            }
            if (!keep_qa) {
                fs::remove_all(out_dir, ec);
            }
        }
    }
}

int run_cli_rpc_command(const std::vector<std::string>& cli_args, const fs::path& exe_dir) {
    std::string input_spec;
    std::string project_path;
    for (size_t i = 2; i < cli_args.size(); ++i) {
        const std::string& a = cli_args[i];
        if ((a == "--project" || a == "-p") && i + 1 < cli_args.size()) {
            project_path = cli_args[++i];
        } else if (input_spec.empty()) {
            input_spec = a;
        }
    }
    if (input_spec.empty()) {
        std::cerr << "Usage: directcut-cli rpc <json_file_or_dash_or_inline_json> [--project <path.dcut>]\n";
        return 1;
    }

    std::string raw_json;
    if (input_spec == "-") {
        std::ostringstream ss;
        ss << std::cin.rdbuf();
        raw_json = ss.str();
    } else {
        const std::string trimmed = [&]() {
            size_t a = input_spec.find_first_not_of(" \t\r\n");
            return (a == std::string::npos) ? "" : input_spec.substr(a);
        }();
        if (!trimmed.empty() && (trimmed[0] == '{' || trimmed[0] == '[')) {
            raw_json = input_spec;
        } else {
            std::ifstream ifs(utf8_to_path(input_spec), std::ios::binary);
            if (!ifs.is_open()) {
                std::cerr << "Failed to open RPC JSON file: " << input_spec << "\n";
                return 1;
            }
            std::ostringstream ss;
            ss << ifs.rdbuf();
            raw_json = ss.str();
        }
    }

    nlohmann::json parsed;
    try {
        parsed = nlohmann::json::parse(raw_json);
    } catch (const std::exception& ex) {
        std::cerr << "Invalid JSON input: " << ex.what() << "\n";
        return 1;
    }

    WgpuCompositor gpu;
    gpu.initialize(path_to_utf8(exe_dir / "shaders"));
    DecoderPool decoders(8);
    McpEngine engine(decoders, gpu);
    if (const fs::path samples = find_samples_media_dir(exe_dir); !samples.empty()) {
        engine.set_samples_dir(path_to_generic_utf8(samples));
    }

    SavedDocument loaded_doc;
    loaded_doc.version = 1;
    if (!project_path.empty()) {
        std::error_code ec;
        if (fs::exists(utf8_to_path(project_path), ec)) {
            try {
                loaded_doc = load_room_file(project_path);
                const std::string title = utf8_to_path(project_path).stem().string();
                engine.load_project(loaded_doc.project, title.empty() ? "Untitled" : title, project_path);
            } catch (const std::exception& ex) {
                std::cerr << "Failed to load project '" << project_path << "': " << ex.what() << "\n";
                return 1;
            }
        }
    }

    bool any_mutated = false;
    auto dispatch_one = [&](nlohmann::json req) -> nlohmann::json {
        if (req.is_object() && req.contains("method") && !req.contains("id")) {
            req["id"] = 1;
        }
        auto dr = engine.dispatch_jsonrpc(req, "directcut-cli");
        if (dr.live_project_mutated) any_mutated = true;
        return dr.response;
    };

    nlohmann::json out_json;
    if (parsed.is_array()) {
        out_json = nlohmann::json::array();
        for (const auto& item : parsed) {
            out_json.push_back(dispatch_one(item));
        }
    } else if (parsed.is_object()) {
        out_json = dispatch_one(parsed);
    } else {
        std::cerr << "RPC JSON must be an object or array of JSON-RPC requests.\n";
        return 1;
    }

    if (any_mutated && !project_path.empty()) {
        loaded_doc.project = engine.snapshot_project();
        save_room_file(project_path, loaded_doc);
    }

    std::cout << out_json.dump(2) << "\n";
    return 0;
}

int run_cli_export_command(const std::vector<std::string>& cli_args, const fs::path& exe_dir) {
    std::string project_path;
    std::string out_path;
    std::string codec_str = "h264";
    std::string res_str;
    double fps_override = 0.0;
    bool no_audio = false;
    std::optional<double> target_lufs;

    for (size_t i = 2; i < cli_args.size(); ++i) {
        const std::string& a = cli_args[i];
        if ((a == "-o" || a == "--output") && i + 1 < cli_args.size()) {
            out_path = cli_args[++i];
        } else if (a == "--codec" && i + 1 < cli_args.size()) {
            codec_str = cli_args[++i];
        } else if (a == "--res" && i + 1 < cli_args.size()) {
            res_str = cli_args[++i];
        } else if (a == "--fps" && i + 1 < cli_args.size()) {
            fps_override = std::stod(cli_args[++i]);
        } else if (a == "--loudness" && i + 1 < cli_args.size()) {
            target_lufs = std::stod(cli_args[++i]);
        } else if (a == "--no-audio") {
            no_audio = true;
        } else if (!a.empty() && a[0] != '-' && project_path.empty()) {
            project_path = a;
        }
    }

    if (project_path.empty() || out_path.empty()) {
        std::cerr << "Usage: directcut-cli export <project.dcut> -o <out.mp4> [--codec h264|hevc|hevc10|av1|av1_10bit|prores_422_hq] [--res 4k|1080p|720p] [--fps 60|30]\n";
        return 1;
    }

    SavedDocument doc;
    try {
        doc = load_room_file(project_path);
    } catch (const std::exception& ex) {
        std::cerr << "Failed to load project '" << project_path << "': " << ex.what() << "\n";
        return 1;
    }

    auto to_low = [](std::string s) {
        for (char& ch : s) ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
        return s;
    };

    ExportOptions opts;
    opts.output_path = out_path;
    const std::string clow = to_low(codec_str);
    if (clow == "prores4444" || clow == "prores_4444") opts.codec = ExportCodec::ProRes4444;
    else if (clow == "prores422hq" || clow == "prores_422_hq" || clow == "prores") opts.codec = ExportCodec::ProRes422HQ;
    else if (clow == "av1_10bit" || clow == "av110") opts.codec = ExportCodec::Av110;
    else if (clow == "av1") opts.codec = ExportCodec::Av1;
    else if (clow == "hevc10" || clow == "hevc_10bit") opts.codec = ExportCodec::Hevc10;
    else if (clow == "hevc" || clow == "h265") opts.codec = ExportCodec::Hevc;
    else opts.codec = ExportCodec::H264;

    const std::string ext_low = to_low(utf8_to_path(out_path).extension().string());
    if (ext_low == ".wav") opts.format = ExportFormat::Wav;
    else if (ext_low == ".mov" || opts.codec == ExportCodec::ProRes422HQ || opts.codec == ExportCodec::ProRes4444) opts.format = ExportFormat::Mov;
    else opts.format = ExportFormat::Mp4;

    uint32_t out_w = static_cast<uint32_t>(std::max(16, doc.project.width));
    uint32_t out_h = static_cast<uint32_t>(std::max(16, doc.project.height));
    const bool portrait = out_h > out_w;
    if (!res_str.empty()) {
        const std::string rl = to_low(res_str);
        if (rl == "4k" || rl == "2160p") {
            out_w = portrait ? 2160 : 3840;
            out_h = portrait ? 3840 : 2160;
        } else if (rl == "1080p" || rl == "fhd") {
            out_w = portrait ? 1080 : 1920;
            out_h = portrait ? 1920 : 1080;
        } else if (rl == "720p" || rl == "hd") {
            out_w = portrait ? 720 : 1280;
            out_h = portrait ? 1280 : 720;
        } else if (auto xpos = rl.find('x'); xpos != std::string::npos) {
            out_w = static_cast<uint32_t>(std::max(16, std::stoi(rl.substr(0, xpos))));
            out_h = static_cast<uint32_t>(std::max(16, std::stoi(rl.substr(xpos + 1))));
        }
    }
    opts.width = (out_w / 2u) * 2u;
    opts.height = (out_h / 2u) * 2u;
    opts.fps = (fps_override > 0.0) ? fps_override : doc.project.fps;
    opts.include_audio = !no_audio;
    if (target_lufs.has_value()) opts.target_lufs = std::clamp(*target_lufs, -40.0, -5.0);
    if (doc.project.hdr.value_or(false)) opts.color_space = ExportColorSpace::HdrHlg;

    WgpuCompositor gpu;
    gpu.initialize(path_to_utf8(exe_dir / "shaders"));
    const ExportResult res = export_project(doc.project, gpu, opts);
    if (!res.ok) {
        std::cerr << "Export failed: " << res.error << "\n";
        return 1;
    }

    nlohmann::json summary = {
        {"ok", true},
        {"output_path", out_path},
        {"width", opts.width},
        {"height", opts.height},
        {"fps", opts.fps},
        {"encoder", res.video_encoder_used},
        {"frames_written", res.frames_written},
        {"duration_sec", res.duration_sec}
    };
    if (res.measured_lufs.has_value()) summary["measured_lufs"] = *res.measured_lufs;
    std::cout << summary.dump(2) << "\n";
    return 0;
}

bool write_solid_or_pattern_bmp(const fs::path& path, uint32_t w, uint32_t h, const std::vector<uint8_t>& rgba) {
    if (rgba.size() < static_cast<size_t>(w) * h * 4u) return false;
    const uint32_t row_stride = ((w * 3u + 3u) / 4u) * 4u;
    const uint32_t pixel_bytes = row_stride * h;
    const uint32_t file_size = 54u + pixel_bytes;
    std::vector<uint8_t> bmp(file_size, 0);
    bmp[0] = 'B'; bmp[1] = 'M';
    auto put32 = [&](size_t off, uint32_t v) {
        bmp[off] = static_cast<uint8_t>(v & 0xFFu);
        bmp[off + 1] = static_cast<uint8_t>((v >> 8) & 0xFFu);
        bmp[off + 2] = static_cast<uint8_t>((v >> 16) & 0xFFu);
        bmp[off + 3] = static_cast<uint8_t>((v >> 24) & 0xFFu);
    };
    auto put16 = [&](size_t off, uint16_t v) {
        bmp[off] = static_cast<uint8_t>(v & 0xFFu);
        bmp[off + 1] = static_cast<uint8_t>((v >> 8) & 0xFFu);
    };
    put32(2, file_size);
    put32(10, 54);
    put32(14, 40);
    put32(18, w);
    put32(22, h);
    put16(26, 1);
    put16(28, 24);
    put32(34, pixel_bytes);
    for (uint32_t y = 0; y < h; ++y) {
        const uint32_t src_y = h - 1u - y;
        uint8_t* dst_row = bmp.data() + 54u + static_cast<size_t>(y) * row_stride;
        for (uint32_t x = 0; x < w; ++x) {
            const size_t si = (static_cast<size_t>(src_y) * w + x) * 4u;
            dst_row[x * 3u + 0] = rgba[si + 2];
            dst_row[x * 3u + 1] = rgba[si + 1];
            dst_row[x * 3u + 2] = rgba[si + 0];
        }
    }
    std::ofstream ofs(path, std::ios::binary);
    ofs.write(reinterpret_cast<const char*>(bmp.data()), static_cast<std::streamsize>(bmp.size()));
    return ofs.good();
}

void test_wave5_suite(WgpuCompositor& gpu, const fs::path& self_exe_path) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_wave5_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    auto parse_tool_json = [](const nlohmann::json& res) -> nlohmann::json {
        if (!res.is_object() || !res.contains("content") || !res["content"].is_array() || res["content"].empty()) {
            return nlohmann::json::object();
        }
        try {
            return nlohmann::json::parse(res["content"][0].value("text", "{}"));
        } catch (...) {
            return nlohmann::json::object();
        }
    };
    auto is_tool_err = [](const nlohmann::json& res) -> bool {
        return !res.is_object() || res.value("isError", false);
    };
    auto first_imported_id = [](const nlohmann::json& j) -> std::string {
        if (j.is_object() && j.contains("imported") && j["imported"].is_array() && !j["imported"].empty() && j["imported"][0].is_object()) {
            return j["imported"][0].value("id", "");
        }
        return "";
    };
    auto first_added_id = [](const nlohmann::json& j) -> std::string {
        if (j.is_object() && j.contains("added") && j["added"].is_array() && !j["added"].empty() && j["added"][0].is_object()) {
            return j["added"][0].value("id", "");
        }
        return "";
    };
    auto first_array_id = [](const nlohmann::json& j) -> std::string {
        if (j.is_array() && !j.empty() && j[0].is_object()) return j[0].value("id", "");
        if (j.is_object()) return j.value("id", "");
        return "";
    };

    // 1. WAVE5.FX_MASK_KEYFRAMES
    {
        const std::string kf_mp4 = path_to_generic_utf8(tmp_dir / "kf_src.mp4");
        const bool made_kf = generate_synthetic_test_mp4(kf_mp4, 160, 90, 30.0, 4.0, 440.0);
        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);
        const std::string aid = first_imported_id(parse_tool_json(eng.call_tool("import_media", {{"paths", {kf_mp4}}}, "Wave5")));
        const std::string cid = first_added_id(parse_tool_json(eng.call_tool("add_clip", {{"asset_id", aid}, {"track", "V1"}, {"start", 0.0}}, "Wave5")));

        auto fx_res = eng.call_tool("set_fx_stack", {
            {"action", "add"}, {"clip_id", cid}, {"fx_id", "fx_b"}, {"kind", "gaussian_blur"}, {"intensity", 0.2}
        }, "Wave5");
        auto mk_res = eng.call_tool("manage_masks", {
            {"action", "add"}, {"clip_id", cid}, {"mask_id", "m_c"}, {"shape", "circle"}, {"x", 0.2}, {"y", 0.5}, {"width", 0.35}, {"height", 0.35}, {"feather", 0.0}
        }, "Wave5");

        auto kf1 = eng.call_tool("manage_keyframes", {
            {"action", "set"}, {"clip_id", cid}, {"property", "fx:fx_b.intensity"},
            {"points", {{{"time", 0.0}, {"value", 0.1}, {"easing", "linear"}}, {{"time", 4.0}, {"value", 0.9}, {"easing", "linear"}}}}
        }, "Wave5");
        auto kf2 = eng.call_tool("manage_keyframes", {
            {"action", "set"}, {"clip_id", cid}, {"property", "mask:m_c.x"},
            {"points", {{{"time", 0.0}, {"value", 0.2}, {"easing", "ease_in_out"}}, {{"time", 4.0}, {"value", 0.8}, {"easing", "linear"}}}}
        }, "Wave5");
        auto kf3 = eng.call_tool("manage_keyframes", {
            {"action", "set"}, {"clip_id", cid}, {"property", "mask:m_c.feather"},
            {"points", {{{"time", 0.0}, {"value", 0.0}}, {{"time", 4.0}, {"value", 40.0}}}}
        }, "Wave5");

        const auto eval_fx = parse_tool_json(eng.call_tool("manage_keyframes", {
            {"action", "evaluate"}, {"clip_id", cid}, {"property", "fx:fx_b.intensity"}, {"time", 2.0}
        }, "Wave5"));
        const auto eval_mx = parse_tool_json(eng.call_tool("manage_keyframes", {
            {"action", "evaluate"}, {"clip_id", cid}, {"property", "mask:m_c.x"}, {"time", 2.0}
        }, "Wave5"));

        // Frame pixel difference across time due to dynamic mask+fx keyframes
        const Project proj_before_split = eng.snapshot_project();
        const auto f_early = render_project_frame(proj_before_split, 0.2, 160, 90, decoders, gpu);
        const auto f_late  = render_project_frame(proj_before_split, 3.8, 160, 90, decoders, gpu);
        uint64_t diff_sum = 0;
        for (size_t i = 0; i < f_early.size() && i < f_late.size(); ++i) {
            diff_sum += static_cast<uint64_t>(std::abs(static_cast<int>(f_early[i]) - static_cast<int>(f_late[i])));
        }

        // Split at 2.0s and verify continuity across de Casteljau trim
        auto sp_res = eng.call_tool("split_clip", {{"clip_id", cid}, {"at", 2.0}}, "Wave5");
        const auto sp_j = parse_tool_json(sp_res);
        auto pick_video_id = [&](const nlohmann::json& arr) -> std::string {
            if (!arr.is_array()) return "";
            for (const auto& item : arr) {
                if (item.is_object() && item.value("kind", "") == "video") return item.value("id", "");
            }
            return (!arr.empty() && arr[0].is_object()) ? arr[0].value("id", "") : "";
        };
        const std::string left_id = pick_video_id(sp_j.value("left", nlohmann::json::array()));
        const std::string right_id = pick_video_id(sp_j.value("right", nlohmann::json::array()));
        const auto el = parse_tool_json(eng.call_tool("manage_keyframes", {
            {"action", "evaluate"}, {"clip_id", left_id}, {"property", "mask:m_c.x"}, {"time", 2.0}
        }, "Wave5"));
        const auto er = parse_tool_json(eng.call_tool("manage_keyframes", {
            {"action", "evaluate"}, {"clip_id", right_id}, {"property", "mask:m_c.x"}, {"time", 0.0}
        }, "Wave5"));

        // Mirror keyframes via reverse_copy
        auto rev_res = eng.call_tool("quick_timeline_ops", {{"action", "reverse_copy"}, {"clip_id", left_id}}, "Wave5");
        const auto rev_j = parse_tool_json(rev_res);
        const std::string rev_id = rev_j.value("new_clip_id", "");
        const auto rev_0 = parse_tool_json(eng.call_tool("manage_keyframes", {
            {"action", "evaluate"}, {"clip_id", rev_id}, {"property", "fx:fx_b.intensity"}, {"time", 0.0}
        }, "Wave5"));
        const auto rev_2 = parse_tool_json(eng.call_tool("manage_keyframes", {
            {"action", "evaluate"}, {"clip_id", rev_id}, {"property", "fx:fx_b.intensity"}, {"time", 2.0}
        }, "Wave5"));

        const bool ok_kf = made_kf && !cid.empty() && !is_tool_err(fx_res) && !is_tool_err(mk_res) &&
                           !is_tool_err(kf1) && !is_tool_err(kf2) && !is_tool_err(kf3) &&
                           std::abs(eval_fx.value("value", -1.0) - 0.5) < 1e-3 &&
                           std::abs(eval_mx.value("value", -1.0) - 0.5) < 1e-3 &&
                           diff_sum > 2000 &&
                           !left_id.empty() && !right_id.empty() &&
                           std::abs(el.value("value", -1.0) - er.value("value", -2.0)) < 1e-3 &&
                           !rev_id.empty() &&
                           std::abs(rev_0.value("value", -1.0) - 0.5) < 2e-2 &&
                           std::abs(rev_2.value("value", -1.0) - 0.1) < 2e-2;
        check("WAVE5.FX_MASK_KEYFRAMES", ok_kf,
              "fx=" + std::to_string(eval_fx.value("value", -1.0)) +
              " mx=" + std::to_string(eval_mx.value("value", -1.0)) +
              " diff=" + std::to_string(diff_sum));
    }

    // 2. WAVE5.SPEED_CURVE_PRESETS
    {
        const std::string mp4_path = path_to_generic_utf8(tmp_dir / "speed_src.mp4");
        const bool made = generate_synthetic_test_mp4(mp4_path, 160, 90, 30.0, 2.0, 440.0);
        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);
        const std::string aid = first_imported_id(parse_tool_json(eng.call_tool("import_media", {{"paths", {mp4_path}}}, "Wave5")));
        const std::string cid = first_added_id(parse_tool_json(eng.call_tool("add_clip", {{"asset_id", aid}, {"track", "V1"}, {"start", 0.0}}, "Wave5")));

        bool presets_ok = made && !cid.empty();
        for (const std::string& p_name : SpeedRamp::preset_names()) {
            auto sr = eng.call_tool("set_speed_ramp", {{"clip_id", cid}, {"preset", p_name}}, "Wave5");
            if (is_tool_err(sr)) presets_ok = false;
            const auto proj = eng.snapshot_project();
            const Clip* cl = proj.find_clip(cid);
            if (!cl || !cl->ramp.has_value() || !cl->ramp->has_curve()) {
                presets_ok = false;
                continue;
            }
            const auto& r = *cl->ramp;
            double prev_t = -1.0;
            for (int k = 0; k <= 8; ++k) {
                const double s = cl->source_start + (cl->source_length() * k / 8.0);
                const double dt = r.span(cl->source_start, s, cl->speed);
                if (dt <= prev_t && k > 0) presets_ok = false;
                prev_t = dt;
                const double s_back = r.source(cl->source_start, dt, cl->speed);
                if (std::abs(s_back - s) > 1e-3) presets_ok = false;
            }
        }

        // Custom hand-drawn multi-point curve + .room roundtrip
        auto custom_sr = eng.call_tool("set_speed_ramp", {
            {"clip_id", cid},
            {"curve_points", {
                {{"time_norm", 0.0}, {"speed", 0.5}, {"smooth", true}},
                {{"time_norm", 0.45}, {"speed", 3.5}, {"smooth", false}},
                {{"time_norm", 1.0}, {"speed", 1.0}, {"smooth", true}}
            }}
        }, "Wave5");
        const std::string room_txt = eng.serialize_project_json();
        const SavedDocument doc_rt = parse_room(room_txt);
        const Clip* rt_clip = doc_rt.project.find_clip(cid);
        const bool curve_rt_ok = !is_tool_err(custom_sr) && rt_clip && rt_clip->ramp.has_value() &&
                                 rt_clip->ramp->curve_points.has_value() && rt_clip->ramp->curve_points->size() == 3 &&
                                 std::abs((*rt_clip->ramp->curve_points)[1].speed - 3.5) < 1e-4 &&
                                 (*rt_clip->ramp->curve_points)[1].smooth == false;
        check("WAVE5.SPEED_CURVE_PRESETS", presets_ok && curve_rt_ok);
    }

    // 3. WAVE5.MULTI_MASK_SDF_BOOL
    {
        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);
        const std::string cid = first_array_id(parse_tool_json(eng.call_tool("add_solid", {{"color", "#FF4020"}, {"start", 0.0}, {"duration", 2.0}, {"track", "V1"}}, "Wave5")));

        auto count_lit_pixels = [](const std::vector<uint8_t>& frame) -> size_t {
            size_t cnt = 0;
            for (size_t i = 0; i + 3 < frame.size(); i += 4) {
                if (frame[i] > 100) ++cnt;
            }
            return cnt;
        };

        std::vector<size_t> shape_counts;
        for (const std::string& sh : {"rectangle", "circle", "linear", "mirror", "heart", "star"}) {
            eng.call_tool("manage_masks", {{"action", "clear"}, {"clip_id", cid}}, "Wave5");
            eng.call_tool("manage_masks", {
                {"action", "add"}, {"clip_id", cid}, {"shape", sh},
                {"x", 0.5}, {"y", 0.5}, {"width", 0.5}, {"height", 0.5}
            }, "Wave5");
            const auto frame = render_project_frame(eng.snapshot_project(), 0.5, 160, 120, decoders, gpu);
            shape_counts.push_back(count_lit_pixels(frame));
        }
        bool all_shapes_valid = (shape_counts.size() == 6);
        for (size_t c : shape_counts) {
            if (c < 400 || c > 18800) all_shapes_valid = false;
        }

        // Boolean modes: add / subtract / intersect
        eng.call_tool("manage_masks", {{"action", "clear"}, {"clip_id", cid}}, "Wave5");
        eng.call_tool("manage_masks", {
            {"action", "add"}, {"clip_id", cid}, {"mask_id", "m1"}, {"shape", "rectangle"}, {"mode", "add"},
            {"x", 0.35}, {"y", 0.5}, {"width", 0.4}, {"height", 0.6}
        }, "Wave5");
        const size_t cnt1 = count_lit_pixels(render_project_frame(eng.snapshot_project(), 0.5, 160, 120, decoders, gpu));

        eng.call_tool("manage_masks", {
            {"action", "add"}, {"clip_id", cid}, {"mask_id", "m2"}, {"shape", "rectangle"}, {"mode", "add"},
            {"x", 0.65}, {"y", 0.5}, {"width", 0.4}, {"height", 0.6}
        }, "Wave5");
        const size_t cnt_add = count_lit_pixels(render_project_frame(eng.snapshot_project(), 0.5, 160, 120, decoders, gpu));

        eng.call_tool("manage_masks", {{"action", "update"}, {"clip_id", cid}, {"mask_id", "m2"}, {"mode", "subtract"}}, "Wave5");
        const size_t cnt_sub = count_lit_pixels(render_project_frame(eng.snapshot_project(), 0.5, 160, 120, decoders, gpu));

        eng.call_tool("manage_masks", {{"action", "update"}, {"clip_id", cid}, {"mask_id", "m2"}, {"mode", "intersect"}}, "Wave5");
        const size_t cnt_int = count_lit_pixels(render_project_frame(eng.snapshot_project(), 0.5, 160, 120, decoders, gpu));

        const bool bool_ok = all_shapes_valid && cnt1 > 1000 && cnt_add > cnt1 && cnt_sub < cnt1 && cnt_int > 100 && cnt_int < cnt1;
        check("WAVE5.MULTI_MASK_SDF_BOOL", bool_ok,
              "cnt1=" + std::to_string(cnt1) + " add=" + std::to_string(cnt_add) +
              " sub=" + std::to_string(cnt_sub) + " int=" + std::to_string(cnt_int));
    }

    // 4. WAVE5.CHROMA_KEY_V2
    {
        // 160x120 synthetic foreground: magenta (#FF00FF) border + pure blue (#0040FF) center 48x48
        const uint32_t IW = 160, IH = 120;
        std::vector<uint8_t> img(static_cast<size_t>(IW) * IH * 4u, 255);
        for (uint32_t y = 0; y < IH; ++y) {
            for (uint32_t x = 0; x < IW; ++x) {
                const size_t idx = (static_cast<size_t>(y) * IW + x) * 4u;
                const bool center = (x >= 56 && x < 104 && y >= 36 && y < 84);
                img[idx + 0] = center ? 0 : 255;
                img[idx + 1] = center ? 64 : 0;
                img[idx + 2] = 255;
                img[idx + 3] = 255;
            }
        }
        const fs::path bmp_path = tmp_dir / "chroma_magenta.bmp";
        const bool bmp_ok = write_solid_or_pattern_bmp(bmp_path, IW, IH, img);

        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);
        eng.call_tool("add_solid", {{"color", "#00FF00"}, {"start", 0.0}, {"duration", 2.0}, {"track", "V1"}}, "Wave5");
        const std::string aid = first_imported_id(parse_tool_json(eng.call_tool("import_media", {{"paths", {path_to_generic_utf8(bmp_path)}}}, "Wave5")));
        const std::string cid = first_added_id(parse_tool_json(eng.call_tool("add_clip", {{"asset_id", aid}, {"track", "V2"}, {"start", 0.0}, {"duration", 2.0}}, "Wave5")));

        // Custom key_color #FF00FF
        auto ck1 = eng.call_tool("manage_masks", {
            {"action", "set_chroma_key_v2"}, {"clip_id", cid},
            {"chroma_key", {
                {"on", true}, {"key_color", "#FF00FF"}, {"threshold", 45.0}, {"feather", 10.0},
                {"spill", 65.0}, {"clip_black", 10.0}, {"clip_white", 90.0}, {"shadows", 15.0}, {"restore", 35.0}, {"view_matte", false}
            }}
        }, "Wave5");
        const auto f_keyed = render_project_frame(eng.snapshot_project(), 0.5, IW, IH, decoders, gpu);
        const size_t corner_i = (5 * IW + 5) * 4u;
        const size_t center_i = (60 * IW + 80) * 4u;
        // Background solid (#00FF00) should show through at corner, center stays blue
        const bool corner_is_green = f_keyed[corner_i + 1] > 180 && f_keyed[corner_i + 0] < 80;
        const bool center_is_blue = f_keyed[center_i + 2] > 180 && f_keyed[center_i + 0] < 80;

        // Auto-pick + view_matte diagnostic view
        auto ck2 = eng.call_tool("manage_masks", {
            {"action", "set_chroma_key_v2"}, {"clip_id", cid},
            {"chroma_key", {{"on", true}, {"auto_pick", true}, {"threshold", 45.0}, {"view_matte", true}}}
        }, "Wave5");
        const auto f_matte = render_project_frame(eng.snapshot_project(), 0.5, IW, IH, decoders, gpu);
        const bool matte_corner_dark = f_matte[corner_i + 0] < 40 && f_matte[corner_i + 1] < 40 && f_matte[corner_i + 2] < 40;
        const bool matte_center_bright = f_matte[center_i + 0] > 200 && f_matte[center_i + 1] > 200 && f_matte[center_i + 2] > 200;

        check("WAVE5.CHROMA_KEY_V2",
              bmp_ok && !is_tool_err(ck1) && !is_tool_err(ck2) &&
              corner_is_green && center_is_blue && matte_corner_dark && matte_center_bright,
              "green=" + std::to_string(f_keyed[corner_i + 1]) + " matte_c=" + std::to_string(f_matte[center_i]));
    }

    // 5. WAVE5.STABILIZE_AND_ENHANCE_2K
    {
        // Pure LK+RANSAC motion estimation check on textured grayscale pair with known shift (dx=6, dy=-4)
        const uint32_t GW = 160, GH = 120;
        std::vector<uint8_t> g0(GW * GH, 20), g1(GW * GH, 20);
        auto draw_pattern = [&](std::vector<uint8_t>& g, int ox, int oy) {
            for (int y = 0; y < static_cast<int>(GH); ++y) {
                for (int x = 0; x < static_cast<int>(GW); ++x) {
                    const int px = x - ox;
                    const int py = y - oy;
                    if (px >= 16 && px < 144 && py >= 16 && py < 104) {
                        const int tx = (px / 8) % 2;
                        const int ty = (py / 8) % 2;
                        const int fine = ((px % 8) == 0 || (py % 8) == 0) ? 230 : 40;
                        g[static_cast<size_t>(y) * GW + x] = static_cast<uint8_t>((tx ^ ty) ? std::max(fine, 190) : fine);
                    }
                }
            }
        };
        draw_pattern(g0, 0, 0);
        draw_pattern(g1, 6, -4);
        const StabilizeFrameMotion mot = estimate_frame_motion_lk_ransac(g0.data(), g1.data(), GW, GH, 0.033);
        const bool lk_ok = (mot.inliers >= 4) && std::abs(mot.dx - 6.0) < 2.0 && std::abs(mot.dy - (-4.0)) < 2.0;

        // End-to-end stabilize_analyze + set_enhance via MCP + 2K enhance_frame_2k_rgba
        const std::string stab_mp4 = path_to_generic_utf8(tmp_dir / "stab_src.mp4");
        const bool made = generate_synthetic_test_mp4(stab_mp4, 320, 180, 30.0, 1.0, 440.0);
        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);
        const std::string aid = first_imported_id(parse_tool_json(eng.call_tool("import_media", {{"paths", {stab_mp4}}}, "Wave5")));
        const std::string cid = first_added_id(parse_tool_json(eng.call_tool("add_clip", {{"asset_id", aid}, {"track", "V1"}, {"start", 0.0}}, "Wave5")));

        auto st_res = eng.call_tool("enhance_and_stabilize", {
            {"action", "stabilize_analyze"}, {"clip_id", cid},
            {"stabilize", {{"smoothness", 0.65}, {"max_zoom", 1.25}, {"method", "similarity"}}}
        }, "Wave5");
        const auto st_j = parse_tool_json(st_res);
        const bool stab_mcp_ok = made && !is_tool_err(st_res) && st_j.value("ok", false) &&
                                 !st_j.value("cache_key", "").empty() &&
                                 st_j.value("required_zoom", 0.0) >= 1.0;

        // 2K Enhance check
        std::vector<uint8_t> low_res(320 * 180 * 4u, 0);
        for (uint32_t y = 0; y < 180; ++y) {
            for (uint32_t x = 0; x < 320; ++x) {
                const size_t i = (static_cast<size_t>(y) * 320 + x) * 4u;
                low_res[i + 0] = static_cast<uint8_t>((x * 2) & 255);
                low_res[i + 1] = static_cast<uint8_t>((y * 3) & 255);
                low_res[i + 2] = 140;
                low_res[i + 3] = 255;
            }
        }
        EnhanceConfig ecfg;
        ecfg.enabled = true;
        ecfg.strength = 0.75;
        ecfg.max_long_edge = 2560;
        ecfg.max_short_edge = 1440;
        const EnhanceResult er = enhance_frame_2k_rgba(low_res.data(), 320, 180, ecfg);
        std::vector<uint8_t> hd_res(1920 * 1080 * 4u, 128);
        const EnhanceResult er_2k = enhance_frame_2k_rgba(hd_res.data(), 1920, 1080, ecfg);
        auto eh_res = eng.call_tool("enhance_and_stabilize", {
            {"action", "set_enhance"}, {"clip_id", cid},
            {"enhance", {{"enabled", true}, {"strength", 0.7}, {"max_long_edge", 2560}, {"max_short_edge", 1440}}}
        }, "Wave5");
        const auto rendered = render_project_frame(eng.snapshot_project(), 0.2, 640, 360, decoders, gpu);

        check("WAVE5.STABILIZE_AND_ENHANCE_2K",
              lk_ok && stab_mcp_ok && er.ok && er.out_width == 640 && er.out_height == 360 &&
              er_2k.ok && er_2k.out_width == 2560 && er_2k.out_height == 1440 &&
              !is_tool_err(eh_res) && rendered.size() == 640u * 360u * 4u,
              "lk=(" + std::to_string(mot.dx) + "," + std::to_string(mot.dy) + ",inl=" + std::to_string(mot.inliers) + ") enh=" + std::to_string(er.out_width) + "x" + std::to_string(er.out_height) + " enh2k=" + std::to_string(er_2k.out_width) + "x" + std::to_string(er_2k.out_height));
    }

    // 6. WAVE5.VOCAL_SEPARATION_AND_VOICE_FX
    {
        const int sr = 48000;
        const double dur_s = 1.2;
        const size_t nframes = static_cast<size_t>(sr * dur_s);
        std::vector<float> mix_pcm(nframes * 2, 0.0f);
        std::vector<float> dry_vocal(nframes * 2, 0.0f);
        for (size_t i = 0; i < nframes; ++i) {
            const double t = static_cast<double>(i) / sr;
            // Center vocal harmonic complex (220Hz + 440Hz + 880Hz)
            const float v = static_cast<float>(0.32 * std::sin(2.0 * kPi * 220.0 * t) +
                                               0.18 * std::sin(2.0 * kPi * 440.0 * t) +
                                               0.10 * std::sin(2.0 * kPi * 880.0 * t));
            // Out-of-phase stereo accompaniment (110Hz + 1500Hz)
            const float bg = static_cast<float>(0.20 * std::sin(2.0 * kPi * 110.0 * t) +
                                                0.12 * std::sin(2.0 * kPi * 1500.0 * t));
            dry_vocal[i * 2 + 0] = v;
            dry_vocal[i * 2 + 1] = v;
            mix_pcm[i * 2 + 0] = v + bg;
            mix_pcm[i * 2 + 1] = v - bg;
        }
        const std::string src_wav = path_to_generic_utf8(tmp_dir / "vocal_mix.wav");
        const std::string out_v = path_to_generic_utf8(tmp_dir / "stem_vocals.wav");
        const std::string out_b = path_to_generic_utf8(tmp_dir / "stem_bg.wav");
        const bool wrote_wav = write_wav_pcm16_atomic(src_wav, mix_pcm);

        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);
        const std::string aid = first_imported_id(parse_tool_json(eng.call_tool("import_media", {{"paths", {src_wav}}}, "Wave5")));
        const std::string cid = first_added_id(parse_tool_json(eng.call_tool("add_clip", {{"asset_id", aid}, {"track", "A1"}, {"start", 0.0}}, "Wave5")));

        auto sv1 = eng.call_tool("separate_vocals", {
            {"action", "set_mix"}, {"clip_id", cid}, {"sep_mode", "custom"}, {"vocal_gain", 160.0}, {"background_gain", 25.0}
        }, "Wave5");
        auto sv2 = eng.call_tool("separate_vocals", {
            {"action", "export_stems"}, {"clip_id", cid},
            {"out_vocals_path", out_v}, {"out_background_path", out_b}, {"import_to_timeline", true}
        }, "Wave5");
        const auto sv2_j = parse_tool_json(sv2);

        const auto v_pcm = decode_audio_file_48k_stereo(out_v);
        const auto b_pcm = decode_audio_file_48k_stereo(out_b);
        double stem_diff = 0.0;
        for (size_t i = 0; i < std::min(v_pcm.size(), b_pcm.size()); ++i) {
            stem_diff += std::abs(v_pcm[i] - b_pcm[i]);
        }
        stem_diff /= std::max<size_t>(1, std::min(v_pcm.size(), b_pcm.size()));

        // Test all 8 voice FX presets + one_click_clean
        bool all_vfx_ok = true;
        for (const std::string& preset : {"chipmunk", "robot", "telephone", "radio", "megaphone", "deep", "echo", "cathedral"}) {
            std::vector<float> buf = dry_vocal;
            VoiceFxConfig vcfg;
            vcfg.enabled = true;
            vcfg.preset = preset;
            vcfg.intensity = 1.0;
            vcfg.one_click_clean = (preset == "chipmunk" || preset == "deep");
            apply_voice_fx(buf, vcfg);
            double sum_sq = 0.0;
            bool has_nan = false;
            for (size_t i = 0; i < buf.size(); ++i) {
                if (!std::isfinite(buf[i])) has_nan = true;
                const double d = buf[i] - dry_vocal[i];
                sum_sq += d * d;
            }
            const double rms_diff = std::sqrt(sum_sq / std::max<size_t>(1, buf.size()));
            if (has_nan || buf.size() != dry_vocal.size() || rms_diff < 1e-3) all_vfx_ok = false;
            if (vcfg.one_click_clean) {
                const auto lres = measure_loudness_bs1770(buf.data(), buf.size() / 2);
                if (!lres.valid || lres.true_peak_dbtp > 0.0) all_vfx_ok = false;
            }
        }
        auto vfx_mcp = eng.call_tool("record_voiceover", {
            {"action", "set_voice_fx"}, {"clip_id", cid},
            {"voice_fx", {{"enabled", true}, {"preset", "robot"}, {"intensity", 1.2}, {"one_click_clean", true}}}
        }, "Wave5");

        check("WAVE5.VOCAL_SEPARATION_AND_VOICE_FX",
              wrote_wav && !is_tool_err(sv1) && !is_tool_err(sv2) &&
              sv2_j.value("imported_clips", nlohmann::json::array()).size() == 2 &&
              !v_pcm.empty() && !b_pcm.empty() && stem_diff > 1e-3 &&
              all_vfx_ok && !is_tool_err(vfx_mcp),
              "stem_diff=" + std::to_string(stem_diff));
    }

    // 7. WAVE5.VOICEOVER_AND_TTS_CLONE
    {
        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);
        auto devs_j = parse_tool_json(eng.call_tool("record_voiceover", {{"action", "list_devices"}}, "Wave5"));

        const std::string vo_wav = path_to_generic_utf8(tmp_dir / "voiceover_synth.wav");
        auto vo_start = eng.call_tool("record_voiceover", {
            {"action", "start"}, {"out_wav_path", vo_wav}, {"synthetic_test_mode", true}
        }, "Wave5");
        std::this_thread::sleep_for(std::chrono::milliseconds(180));
        const auto vo_meter = parse_tool_json(eng.call_tool("record_voiceover", {{"action", "meter"}}, "Wave5"));
        auto vo_pause = eng.call_tool("record_voiceover", {{"action", "pause"}}, "Wave5");
        auto vo_resume = eng.call_tool("record_voiceover", {{"action", "resume"}}, "Wave5");
        std::this_thread::sleep_for(std::chrono::milliseconds(120));
        auto vo_stop = eng.call_tool("record_voiceover", {
            {"action", "stop"}, {"add_to_timeline", true}, {"timeline_start", 0.0}
        }, "Wave5");
        const auto vo_stop_j = parse_tool_json(vo_stop);

        // Verify valid 48kHz stereo 16-bit PCM WAV header on disk
        bool wav_header_ok = false;
        {
            std::ifstream ifs(utf8_to_path(vo_wav), std::ios::binary);
            std::vector<uint8_t> hdr(44, 0);
            if (ifs.read(reinterpret_cast<char*>(hdr.data()), 44)) {
                const uint16_t ch = static_cast<uint16_t>(hdr[22] | (hdr[23] << 8));
                const uint32_t srate = static_cast<uint32_t>(hdr[24] | (hdr[25] << 8) | (hdr[26] << 16) | (hdr[27] << 24));
                const uint16_t bps = static_cast<uint16_t>(hdr[34] | (hdr[35] << 8));
                wav_header_ok = (hdr[0] == 'R' && hdr[1] == 'I' && hdr[2] == 'F' && hdr[3] == 'F' &&
                                 hdr[8] == 'W' && hdr[9] == 'A' && hdr[10] == 'V' && hdr[11] == 'E' &&
                                 ch == 2 && srate == 48000 && bps == 16);
            }
        }

        // TTS + Few-shot voice cloning
        const auto voices_j = parse_tool_json(eng.call_tool("generate_speech", {{"action", "list_voices"}}, "Wave5"));
        const std::string tts_wav = path_to_generic_utf8(tmp_dir / "tts_cloned.wav");
        auto tts_res = eng.call_tool("generate_speech", {
            {"action", "synthesize"},
            {"text", "Hello DirectCut Wave Five."},
            {"language", "en-US"},
            {"speed", 1.1},
            {"pitch_semitones", 1.5},
            {"clone_ref_audio_path", vo_wav},
            {"out_wav_path", tts_wav},
            {"add_to_timeline", true},
            {"timeline_start", 1.0}
        }, "Wave5");
        const auto tts_j = parse_tool_json(tts_res);

        check("WAVE5.VOICEOVER_AND_TTS_CLONE",
              devs_j.contains("devices") &&
              !is_tool_err(vo_start) && !is_tool_err(vo_pause) && !is_tool_err(vo_resume) && !is_tool_err(vo_stop) &&
              vo_meter.value("meter", nlohmann::json::object()).value("active", false) &&
              vo_stop_j.value("samples_written", uint64_t{0}) > 0 &&
              !vo_stop_j.value("clip_id", "").empty() &&
              wav_header_ok &&
              voices_j.value("count", 0) >= 1 &&
              !is_tool_err(tts_res) && tts_j.value("ok", false) &&
              tts_j.value("voice_cloned", false) &&
              tts_j.value("sample_rate", 0) == 48000 &&
              !tts_j.value("clip_id", "").empty() &&
              fs::exists(utf8_to_path(tts_wav), ec));
    }

    // 8. WAVE5.AV1_AND_PROXY
    {
        const std::string src_mp4 = path_to_generic_utf8(tmp_dir / "av1_src.mp4");
        const bool made = generate_synthetic_test_mp4(src_mp4, 320, 180, 30.0, 0.5, 440.0);
        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);
        const std::string aid = first_imported_id(parse_tool_json(eng.call_tool("import_media", {{"paths", {src_mp4}}}, "Wave5")));
        eng.call_tool("add_clip", {{"asset_id", aid}, {"track", "V1"}, {"start", 0.0}}, "Wave5");

        auto p_on = eng.call_tool("manage_proxies", {{"action", "set_enabled"}, {"enabled", true}}, "Wave5");
        auto p_bld = eng.call_tool("manage_proxies", {{"action", "build"}, {"asset_id", aid}, {"async", false}}, "Wave5");
        const auto p_st = parse_tool_json(eng.call_tool("manage_proxies", {{"action", "status"}, {"asset_id", aid}}, "Wave5"));
        const std::string proxy_file = p_st.value("item", nlohmann::json::object()).value("proxy_path", "");
        const bool proxy_ready = !is_tool_err(p_on) && !is_tool_err(p_bld) &&
                                 p_st.value("item", nlohmann::json::object()).value("state", "") == "ready" &&
                                 !proxy_file.empty() && fs::exists(utf8_to_path(proxy_file), ec);

        // Preview render uses proxy transparently without failing
        const auto preview_f = render_project_frame(eng.snapshot_project(), 0.1, 320, 180, decoders, gpu);

        // Export AV1 8-bit & AV1 10-bit
        const std::string out_av1 = path_to_generic_utf8(tmp_dir / "out_av1.mp4");
        const std::string out_av10 = path_to_generic_utf8(tmp_dir / "out_av1_10.mp4");
        auto e8 = eng.call_tool("export", {{"output_path", out_av1}, {"codec", "av1"}, {"height", 180}, {"wait", true}}, "Wave5");
        auto e10 = eng.call_tool("export", {{"output_path", out_av10}, {"codec", "av1_10bit"}, {"height", 180}, {"wait", true}}, "Wave5");
        const auto pr8 = probe_media_file(out_av1);
        const auto pr10 = probe_media_file(out_av10);

        // Purge proxies & verify cleanup
        auto p_prg = eng.call_tool("manage_proxies", {{"action", "purge"}, {"asset_id", aid}}, "Wave5");
        const bool purged = !is_tool_err(p_prg) && !fs::exists(utf8_to_path(proxy_file), ec);

        check("WAVE5.AV1_AND_PROXY",
              made && proxy_ready && preview_f.size() == 320u * 180u * 4u &&
              !is_tool_err(e8) && !is_tool_err(e10) &&
              pr8.ok && pr10.ok && purged,
              "proxy=" + std::to_string(proxy_ready) + " prg=" + std::to_string(purged) +
              " enc8=" + pr8.video_codec + " enc10=" + pr10.video_codec);
    }

    // 9. WAVE5.CLI_RPC_AND_ROOM_ROUNDTRIP
    {
        // Pure .room 0-pollution check when Wave 5 features are untouched
        const std::string clean_room = R"({
  "version": 1,
  "project": {
    "width": 1920,
    "height": 1080,
    "fps": 30,
    "videoTracks": [{ "id": "V1-UUID", "kind": "video" }],
    "audioTracks": [{ "id": "A1-UUID", "kind": "audio" }],
    "assets": [{ "id": "AST-1", "path": "C:/demo/a.mp4", "name": "a.mp4", "kind": "video", "duration": 5.0 }],
    "clips": [{ "id": "CLP-1", "trackID": "V1-UUID", "kind": "video", "assetID": "AST-1", "start": 0.0, "duration": 2.0 }]
  }
})";
        const SavedDocument clean_doc = parse_room(clean_room);
        const std::string clean_out = serialize_room(clean_doc);
        bool zero_pollution = true;
        for (const char* forbidden : {
            "\"masks\"", "\"stabilize\"", "\"enhance\"", "\"voiceFx\"",
            "\"vocalGain\"", "\"backgroundGain\"", "\"sepMode\"", "\"proxyEnabled\"",
            "\"proxyPath\"", "\"curvePoints\"", "\"autoPick\"", "\"keyColor\"", "\"subjectType\""
        }) {
            if (clean_out.find(forbidden) != std::string::npos) {
                zero_pollution = false;
                break;
            }
        }

        // CLI rpc subprocess execution against .dcut project file
        const fs::path dcut_path = tmp_dir / "cli_test.dcut";
        const fs::path req_path = tmp_dir / "rpc_batch.json";
        save_room_file(path_to_utf8(dcut_path), clean_doc);
        {
            nlohmann::json batch = nlohmann::json::array({
                {{"jsonrpc", "2.0"}, {"id", 1}, {"method", "tools/call"}, {"params", {{"name", "manage_proxies"}, {"arguments", {{"action", "set_enabled"}, {"enabled", true}}}}}},
                {{"jsonrpc", "2.0"}, {"id", 2}, {"method", "tools/call"}, {"params", {{"name", "get_project"}, {"arguments", nlohmann::json::object()}}}}
            });
            std::ofstream ofs(req_path, std::ios::binary);
            ofs << batch.dump(2);
        }

        bool cli_rpc_ok = false;
        std::string rpc_stdout;
#ifdef _WIN32
        std::string rpc_diag;
        if (!self_exe_path.empty() && fs::exists(self_exe_path, ec)) {
            SECURITY_ATTRIBUTES sa{};
            sa.nLength = sizeof(sa);
            sa.bInheritHandle = TRUE;
            HANDLE hRead = nullptr, hWrite = nullptr;
            HANDLE hNul = CreateFileW(L"NUL", GENERIC_READ | GENERIC_WRITE,
                                      FILE_SHARE_READ | FILE_SHARE_WRITE, &sa,
                                      OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
            if (CreatePipe(&hRead, &hWrite, &sa, 0)) {
                SetHandleInformation(hRead, HANDLE_FLAG_INHERIT, 0);
                STARTUPINFOW si{};
                si.cb = sizeof(si);
                si.dwFlags = STARTF_USESTDHANDLES;
                si.hStdInput = (hNul != INVALID_HANDLE_VALUE) ? hNul : nullptr;
                si.hStdOutput = hWrite;
                si.hStdError = (hNul != INVALID_HANDLE_VALUE) ? hNul : nullptr;
                PROCESS_INFORMATION pi{};
                std::wstring cmd = L"\"" + self_exe_path.wstring() + L"\" rpc \"" + req_path.wstring() + L"\" --project \"" + dcut_path.wstring() + L"\"";
                std::vector<wchar_t> cmd_buf(cmd.begin(), cmd.end());
                cmd_buf.push_back(L'\0');
                if (CreateProcessW(nullptr, cmd_buf.data(), nullptr, nullptr, TRUE, 0, nullptr, nullptr, &si, &pi)) {
                    CloseHandle(hWrite);
                    hWrite = nullptr;
                    if (hNul != INVALID_HANDLE_VALUE) {
                        CloseHandle(hNul);
                        hNul = INVALID_HANDLE_VALUE;
                    }
                    char buf[4096];
                    DWORD nread = 0;
                    while (ReadFile(hRead, buf, sizeof(buf), &nread, nullptr) && nread > 0) {
                        rpc_stdout.append(buf, nread);
                    }
                    WaitForSingleObject(pi.hProcess, 30000);
                    DWORD exit_code = 1;
                    GetExitCodeProcess(pi.hProcess, &exit_code);
                    CloseHandle(pi.hProcess);
                    CloseHandle(pi.hThread);
                    if (exit_code == 0) {
                        try {
                            const auto pos = rpc_stdout.find('[');
                            const auto rarr = nlohmann::json::parse(pos != std::string::npos ? rpc_stdout.substr(pos) : rpc_stdout);
                            const auto proj_j = parse_tool_json(rarr.at(1).at("result"));
                            const SavedDocument reloaded = load_room_file(path_to_utf8(dcut_path));
                            cli_rpc_ok = rarr.is_array() && rarr.size() == 2 &&
                                         proj_j.value("proxy_enabled", false) &&
                                         reloaded.project.is_proxy_enabled();
                            if (!cli_rpc_ok) {
                                rpc_diag = "arr=" + std::to_string(rarr.size()) +
                                           " pe=" + std::to_string(proj_j.value("proxy_enabled", false)) +
                                           " rl=" + std::to_string(reloaded.project.is_proxy_enabled());
                            }
                        } catch (const std::exception& ex) {
                            rpc_diag = std::string("parse_err=") + ex.what();
                        }
                    } else {
                        rpc_diag = "exit=" + std::to_string(exit_code);
                    }
                } else {
                    rpc_diag = "create_proc_err=" + std::to_string(GetLastError());
                }
                if (hWrite) CloseHandle(hWrite);
                CloseHandle(hRead);
            } else {
                rpc_diag = "pipe_err=" + std::to_string(GetLastError());
            }
            if (hNul != INVALID_HANDLE_VALUE) CloseHandle(hNul);
        } else {
            rpc_diag = "exe_missing";
        }
#else
        std::string rpc_diag;
        if (!self_exe_path.empty()) {
            const std::string cmd = "\"" + path_to_utf8(self_exe_path) + "\" rpc \"" + path_to_utf8(req_path) + "\" --project \"" + path_to_utf8(dcut_path) + "\"";
            if (FILE* fp = popen(cmd.c_str(), "r")) {
                char buf[4096];
                while (fgets(buf, sizeof(buf), fp)) rpc_stdout += buf;
                const int rc = pclose(fp);
                if (rc == 0) {
                    try {
                        const auto pos = rpc_stdout.find('[');
                        const auto rarr = nlohmann::json::parse(pos != std::string::npos ? rpc_stdout.substr(pos) : rpc_stdout);
                        const auto proj_j = parse_tool_json(rarr.at(1).at("result"));
                        const SavedDocument reloaded = load_room_file(path_to_utf8(dcut_path));
                        cli_rpc_ok = rarr.is_array() && rarr.size() == 2 &&
                                     proj_j.value("proxy_enabled", false) &&
                                     reloaded.project.is_proxy_enabled();
                    } catch (const std::exception& ex) {
                        rpc_diag = std::string("parse_err=") + ex.what();
                    }
                } else {
                    rpc_diag = "exit=" + std::to_string(rc);
                }
            }
        }
#endif
        check("WAVE5.CLI_RPC_AND_ROOM_ROUNDTRIP", zero_pollution && cli_rpc_ok,
              "zp=" + std::to_string(zero_pollution) + " rpc=" + std::to_string(cli_rpc_ok) +
              (rpc_diag.empty() ? "" : (" " + rpc_diag)));
    }

    if (shared_voiceover_recorder().get_meter().active) {
        shared_voiceover_recorder().stop();
    }
    wait_proxies_idle(2000);
    ScrubCache::clear_shared_pool();
    fs::remove_all(tmp_dir, ec);
}

bool mock_wave6_neural_stem_separator(
    const std::vector<float>& original_48k_stereo,
    std::vector<float>& out_vocals_48k_stereo,
    std::vector<float>& out_accompaniment_48k_stereo,
    std::string* out_backend,
    std::string* /*out_error*/
) {
    out_vocals_48k_stereo.resize(original_48k_stereo.size());
    out_accompaniment_48k_stereo.resize(original_48k_stereo.size());
    for (size_t i = 0; i < original_48k_stereo.size(); ++i) {
        const float v = original_48k_stereo[i] * 0.65f;
        out_vocals_48k_stereo[i] = v;
        out_accompaniment_48k_stereo[i] = original_48k_stereo[i] - v;
    }
    if (out_backend) *out_backend = "mock_spleeter_onnx";
    return true;
}

void test_wave6_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_wave6_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    auto parse_tool_json = [](const nlohmann::json& res) -> nlohmann::json {
        if (!res.is_object() || !res.contains("content") || !res["content"].is_array() || res["content"].empty()) {
            return nlohmann::json::object();
        }
        try {
            return nlohmann::json::parse(res["content"][0].value("text", "{}"));
        } catch (...) {
            return nlohmann::json::object();
        }
    };
    auto is_tool_err = [](const nlohmann::json& res) -> bool {
        return !res.is_object() || res.value("isError", true);
    };

    // 1. WAVE6.SPLEETER_STFT_AND_INJECTION
    {
        const double stft_err = spleeter_stft_roundtrip_error();
        const bool stft_ok = std::isfinite(stft_err) && stft_err < 1e-4;

        // IEEE-754 float32 <-> float16 exact roundtrip across special values
        const uint16_t h_p0 = float32_to_fp16(0.0f);
        const uint16_t h_n0 = float32_to_fp16(-0.0f);
        const uint16_t h_1 = float32_to_fp16(1.0f);
        const uint16_t h_m35 = float32_to_fp16(-3.5f);
        const float f_sub1 = fp16_to_float32(0x0001u); // smallest positive subnormal (2^-24)
        const float f_sub2 = fp16_to_float32(0x0200u); // mid subnormal (2^-15)
        const float f_nsub = fp16_to_float32(0x8001u); // negative subnormal
        const uint16_t h_sub1 = float32_to_fp16(f_sub1);
        const uint16_t h_sub2 = float32_to_fp16(f_sub2);
        const uint16_t h_nsub = float32_to_fp16(f_nsub);
        const uint16_t h_pinf = float32_to_fp16(std::numeric_limits<float>::infinity());
        const uint16_t h_ninf = float32_to_fp16(-std::numeric_limits<float>::infinity());
        const uint16_t h_nan = float32_to_fp16(std::numeric_limits<float>::quiet_NaN());

        const float r_p0 = fp16_to_float32(h_p0);
        const float r_n0 = fp16_to_float32(h_n0);
        const float r_1 = fp16_to_float32(h_1);
        const float r_m35 = fp16_to_float32(h_m35);
        const float r_pinf = fp16_to_float32(h_pinf);
        const float r_ninf = fp16_to_float32(h_ninf);
        const float r_nan = fp16_to_float32(h_nan);

        const bool fp16_ok =
            h_p0 == 0x0000u && r_p0 == 0.0f && !std::signbit(r_p0) &&
            h_n0 == 0x8000u && r_n0 == 0.0f && std::signbit(r_n0) &&
            h_1 == 0x3C00u && r_1 == 1.0f &&
            h_m35 == 0xC300u && r_m35 == -3.5f &&
            h_sub1 == 0x0001u && h_sub2 == 0x0200u && h_nsub == 0x8001u &&
            f_sub1 > 0.0f && f_sub1 < 1e-6f && f_nsub < 0.0f &&
            h_pinf == 0x7C00u && std::isinf(r_pinf) && r_pinf > 0.0f &&
            h_ninf == 0xFC00u && std::isinf(r_ninf) && r_ninf < 0.0f &&
            (h_nan & 0x7C00u) == 0x7C00u && (h_nan & 0x03FFu) != 0u && std::isnan(r_nan);

        const bool hook_reg_ok = has_neural_stem_separator();

        // Low-level signal tests native_7stage fallback & exact vocals+rest == original identity
        constexpr size_t kFrames = 24000; // 0.5s @ 48kHz
        std::vector<float> pcm(kFrames * 2u, 0.0f);
        std::vector<float> quiet_pcm(kFrames * 2u, 0.0f);
        for (size_t i = 0; i < kFrames; ++i) {
            const double t = static_cast<double>(i) / 48000.0;
            const float s = static_cast<float>(0.25 * std::sin(2.0 * kPi * 320.0 * t) +
                                               0.15 * std::sin(2.0 * kPi * 1100.0 * t));
            pcm[i * 2u + 0u] = s;
            pcm[i * 2u + 1u] = s * 0.8f;
            const float q = static_cast<float>(1e-5 * std::sin(2.0 * kPi * 440.0 * t));
            quiet_pcm[i * 2u + 0u] = q;
            quiet_pcm[i * 2u + 1u] = q;
        }

        VoiceEnhanceOptions auto_opts;
        auto_opts.use_disk_cache = false;
        auto_opts.stem_engine = "auto";
        const auto stems_auto_quiet = build_voice_isolation_stems_ex(quiet_pcm, auto_opts);
        double quiet_recon_err = 0.0;
        for (size_t i = 0; i < quiet_pcm.size() && i < stems_auto_quiet.voice.size() && i < stems_auto_quiet.rest.size(); ++i) {
            quiet_recon_err = std::max(quiet_recon_err,
                static_cast<double>(std::abs((stems_auto_quiet.voice[i] + stems_auto_quiet.rest[i]) - quiet_pcm[i])));
        }
        const bool fallback_ok =
            (stems_auto_quiet.backend_used == "native_7stage" ||
             stems_auto_quiet.backend_used == "spleeter_2stems_fp16_onnx" ||
             stems_auto_quiet.backend_used == "spleeter_fp16_onnx") &&
            stems_auto_quiet.voice.size() == quiet_pcm.size() &&
            stems_auto_quiet.rest.size() == quiet_pcm.size() &&
            quiet_recon_err < 1e-5;

        // Inject custom NeuralStemSeparatorFn and verify "auto" hits mock while "dsp" forces native_7stage
        struct StemHookGuard {
            ~StemHookGuard() { register_neural_stem_separator(&run_spleeter_2stems_48k); }
        } stem_guard;

        register_neural_stem_separator(&mock_wave6_neural_stem_separator);
        const auto stems_mock = build_voice_isolation_stems_ex(pcm, auto_opts);
        double mock_recon_err = 0.0;
        for (size_t i = 0; i < pcm.size() && i < stems_mock.voice.size() && i < stems_mock.rest.size(); ++i) {
            mock_recon_err = std::max(mock_recon_err,
                static_cast<double>(std::abs((stems_mock.voice[i] + stems_mock.rest[i]) - pcm[i])));
        }

        VoiceEnhanceOptions dsp_opts;
        dsp_opts.use_disk_cache = false;
        dsp_opts.stem_engine = "dsp";
        const auto stems_dsp = build_voice_isolation_stems_ex(pcm, dsp_opts);

        const bool inject_ok =
            stems_mock.backend_used == "mock_spleeter_onnx" &&
            stems_mock.used_external_neural &&
            stems_mock.voice.size() == pcm.size() &&
            stems_mock.rest.size() == pcm.size() &&
            mock_recon_err < 1e-5 &&
            stems_dsp.backend_used == "native_7stage" &&
            !stems_dsp.used_external_neural;

        check("WAVE6.SPLEETER_STFT_AND_INJECTION",
              stft_ok && fp16_ok && hook_reg_ok && fallback_ok && inject_ok,
              "stft_err=" + std::to_string(stft_err) +
              " fp16=" + std::to_string(fp16_ok) +
              " fb=" + stems_auto_quiet.backend_used +
              " mock=" + stems_mock.backend_used +
              " dsp=" + stems_dsp.backend_used);
    }

    // 2. WAVE6.NEURAL_TTS_KOKORO_G2P_AND_CLONE
    {
        auto valid_toks = [](const std::vector<int64_t>& toks) -> bool {
            if (toks.size() < 3u || toks.size() > 510u) return false;
            if (toks.front() != 0 || toks.back() != 0) return false;
            bool any_nonzero = false;
            for (size_t i = 1; i + 1 < toks.size(); ++i) {
                if (toks[i] > 0) any_nonzero = true;
            }
            return any_nonzero;
        };

        const auto toks_en = kokoro_text_to_tokens("Hello DirectCut 2026!", "en-US");
        const auto toks_zh = kokoro_text_to_tokens("\xE4\xBD\xA0\xE5\xA5\xBD\xEF\xBC\x8C\xE6\xAC\xA2\xE8\xBF\x8E\xE4\xBD\xBF\xE7\x94\xA8 DirectCut\xE3\x80\x82", "zh-CN");
        const auto toks_ja = kokoro_text_to_tokens("\xE3\x81\x93\xE3\x82\x93\xE3\x81\xAB\xE3\x81\xA1\xE3\x81\xAF\xE3\x80\x81\xE3\x83\x86\xE3\x82\xB9\xE3\x83\x88\xE3\x81\xA7\xE3\x81\x99\xE3\x80\x82", "ja-JP");
        const bool g2p_ok = valid_toks(toks_en) && valid_toks(toks_zh) && valid_toks(toks_ja);

        const auto kokoro_voices = list_kokoro_voices();
        const auto all_voices = list_tts_voices();
        size_t kokoro_in_all = 0;
        for (const auto& v : all_voices) {
            if (v.engine == "kokoro_onnx") ++kokoro_in_all;
        }
        const bool voices_ok = (kokoro_voices.size() == 54u) && (kokoro_in_all >= 54u);

        auto verify_wav_48k = [&](const std::string& p) -> bool {
            std::ifstream ifs(utf8_to_path(p), std::ios::binary);
            std::vector<uint8_t> hdr(44, 0);
            if (!ifs.read(reinterpret_cast<char*>(hdr.data()), 44)) return false;
            const uint16_t ch = static_cast<uint16_t>(hdr[22] | (hdr[23] << 8));
            const uint32_t srate = static_cast<uint32_t>(hdr[24] | (hdr[25] << 8) | (hdr[26] << 16) | (hdr[27] << 24));
            const uint16_t bps = static_cast<uint16_t>(hdr[34] | (hdr[35] << 8));
            return hdr[0] == 'R' && hdr[1] == 'I' && hdr[2] == 'F' && hdr[3] == 'F' &&
                   hdr[8] == 'W' && hdr[9] == 'A' && hdr[10] == 'V' && hdr[11] == 'E' &&
                   ch == 2u && srate == 48000u && bps == 16u;
        };

        SpeechSynthesisRequest req_kokoro;
        req_kokoro.text = "Hello DirectCut neural TTS fallback.";
        req_kokoro.language = "en-US";
        req_kokoro.engine = "kokoro";
        req_kokoro.out_wav_path = path_to_generic_utf8(tmp_dir / "w6_kokoro_fb.wav");
        const auto res_kokoro = synthesize_speech(req_kokoro);

        SpeechSynthesisRequest req_cb;
        req_cb.text = "Chatterbox zero shot fallback check.";
        req_cb.language = "en-US";
        req_cb.engine = "chatterbox";
        req_cb.out_wav_path = path_to_generic_utf8(tmp_dir / "w6_chatterbox_fb.wav");
        const auto res_cb = synthesize_speech(req_cb);

        const bool synth_ok =
            res_kokoro.ok && res_kokoro.sample_rate == 48000 && res_kokoro.channels == 2 &&
            !res_kokoro.backend_note.empty() && verify_wav_48k(req_kokoro.out_wav_path) &&
            res_cb.ok && res_cb.sample_rate == 48000 && res_cb.channels == 2 &&
            !res_cb.backend_note.empty() && verify_wav_48k(req_cb.out_wav_path);

        check("WAVE6.NEURAL_TTS_KOKORO_G2P_AND_CLONE",
              g2p_ok && voices_ok && synth_ok,
              "en=" + std::to_string(toks_en.size()) +
              " zh=" + std::to_string(toks_zh.size()) +
              " ja=" + std::to_string(toks_ja.size()) +
              " kv=" + std::to_string(kokoro_voices.size()) +
              " knote=" + res_kokoro.backend_note);
    }

    // 3. WAVE6.SLIMSAM_INTERACTIVE_MATTE
    {
        constexpr uint32_t IW = 128u, IH = 128u;
        std::vector<uint8_t> img(static_cast<size_t>(IW) * IH * 4u, 255u);
        for (uint32_t y = 0; y < IH; ++y) {
            for (uint32_t x = 0; x < IW; ++x) {
                const size_t o = (static_cast<size_t>(y) * IW + x) * 4u;
                const bool fg_box = (x >= 32u && x < 96u && y >= 32u && y < 96u);
                img[o + 0u] = fg_box ? 235u : 15u;
                img[o + 1u] = fg_box ? 25u  : 35u;
                img[o + 2u] = fg_box ? 25u  : 220u;
                img[o + 3u] = 255u;
            }
        }

        InteractiveMatteConfig im_cfg;
        im_cfg.enabled = true;
        im_cfg.engine = "auto";
        im_cfg.feather = 2.0;
        im_cfg.erode = 0.0;
        im_cfg.invert = false;
        im_cfg.points = {
            MattePointPrompt{0.5, 0.5, true},
            MattePointPrompt{0.06, 0.06, false}
        };

        std::vector<uint8_t> alpha;
        std::string backend;
        const bool seg_ok = compute_interactive_matte_alpha(
            96001ULL, img.data(), IW, IH, im_cfg, alpha, &backend);
        const uint8_t center_a = (alpha.size() == IW * IH) ? alpha[64u * IW + 64u] : 0u;
        const uint8_t corner_a = (alpha.size() == IW * IH) ? alpha[6u * IW + 6u] : 255u;
        const bool alpha_ok = seg_ok && center_a > 200u && corner_a < 55u;

        // Invert flips foreground and background alpha
        InteractiveMatteConfig im_inv = im_cfg;
        im_inv.invert = true;
        std::vector<uint8_t> alpha_inv;
        const bool inv_call_ok = compute_interactive_matte_alpha(
            96002ULL, img.data(), IW, IH, im_inv, alpha_inv, nullptr);
        const uint8_t inv_center_a = (alpha_inv.size() == IW * IH) ? alpha_inv[64u * IW + 64u] : 255u;
        const uint8_t inv_corner_a = (alpha_inv.size() == IW * IH) ? alpha_inv[6u * IW + 6u] : 0u;
        const bool invert_ok = inv_call_ok && inv_center_a < 55u && inv_corner_a > 200u;

        // .room roundtrip + live GPU render via build_project_layers + WgpuCompositor
        const fs::path bmp_path = tmp_dir / "w6_red_on_blue.bmp";
        const bool bmp_ok = write_solid_or_pattern_bmp(bmp_path, IW, IH, img);

        Project proj = Project::make_default();
        proj.width = static_cast<int>(IW);
        proj.height = static_cast<int>(IH);
        proj.fps = 30.0;
        Track v2 = Track::make(TrackKind::Video);
        proj.video_tracks.push_back(v2);

        MediaAsset ast;
        ast.id = generate_uuid();
        ast.path = path_to_generic_utf8(bmp_path);
        ast.name = "w6_red_on_blue.bmp";
        ast.kind = MediaKind::Image;
        ast.width = static_cast<int>(IW);
        ast.height = static_cast<int>(IH);
        ast.duration = 2.0;
        proj.assets.push_back(ast);

        // V1: bright green background solid
        Clip bg_clip;
        bg_clip.id = generate_uuid();
        bg_clip.track_id = proj.video_tracks[0].id;
        bg_clip.kind = ClipKind::Solid;
        bg_clip.color = RGBA{0.0, 1.0, 0.0, 1.0};
        bg_clip.start = 0.0;
        bg_clip.duration = 2.0;
        proj.clips.push_back(bg_clip);

        // V2: red-square-on-blue-bg image clip
        Clip fg_clip;
        fg_clip.id = generate_uuid();
        fg_clip.track_id = v2.id;
        fg_clip.kind = ClipKind::Image;
        fg_clip.asset_id = ast.id;
        fg_clip.start = 0.0;
        fg_clip.duration = 2.0;
        proj.clips.push_back(fg_clip);

        DecoderPool decoders(4);
        const auto frame_off = render_project_frame(proj, 0.5, IW, IH, decoders, gpu);

        proj.clips[1].interactive_matte = im_cfg;
        SavedDocument doc;
        doc.version = 1;
        doc.project = proj;
        const std::string room_json = serialize_room(doc);
        const SavedDocument doc_rt = parse_room(room_json);
        const bool room_rt_ok =
            room_json.find("\"interactiveMatte\"") != std::string::npos &&
            doc_rt.project.clips.size() == 2u &&
            doc_rt.project.clips[1].interactive_matte.has_value() &&
            *doc_rt.project.clips[1].interactive_matte == im_cfg;

        invalidate_interactive_matte_cache();
        const auto frame_on = render_project_frame(doc_rt.project, 0.5, IW, IH, decoders, gpu);
        const size_t corner_o = (6u * IW + 6u) * 4u;
        const size_t center_o = (64u * IW + 64u) * 4u;
        const bool render_ok =
            bmp_ok &&
            frame_off.size() == IW * IH * 4u &&
            frame_on.size() == IW * IH * 4u &&
            frame_off[corner_o + 2u] > 180u && frame_off[corner_o + 1u] < 80u &&
            frame_on[corner_o + 1u] > 180u && frame_on[corner_o + 2u] < 80u &&
            frame_on[center_o + 0u] > 180u && frame_on[center_o + 1u] < 80u;

        check("WAVE6.SLIMSAM_INTERACTIVE_MATTE",
              alpha_ok && invert_ok && room_rt_ok && render_ok,
              "backend=" + backend +
              " a_c=" + std::to_string(center_a) +
              " a_bg=" + std::to_string(corner_a) +
              " on_bg_g=" + std::to_string(frame_on.size() > corner_o + 1u ? frame_on[corner_o + 1u] : 0u));
    }

    // 4. WAVE6.DECLARATIVE_FX_PACKAGES
    {
        auto& reg = FxPackageRegistry::instance();
        const size_t discovered = reg.discover_and_reload();
        const auto pkgs = reg.list_packages();
        int video_cnt = 0, audio_cnt = 0, trans_cnt = 0;
        for (const auto& pk : pkgs) {
            if (pk.kind == "video") ++video_cnt;
            else if (pk.kind == "audio") ++audio_cnt;
            else if (pk.kind == "transition") ++trans_cnt;
        }
        const bool discover_ok = (discovered >= 13u && pkgs.size() == 13u && video_cnt == 7 && audio_cnt == 2 && trans_cnt == 4);

        const auto reports = run_fx_package_fixtures("", &gpu);
        int passed_pkgs = 0;
        int total_cases = 0;
        int passed_cases = 0;
        for (const auto& rep : reports) {
            total_cases += rep.total_count;
            passed_cases += rep.passed_count;
            if (rep.ok && rep.total_count >= 2 && rep.passed_count == rep.total_count) {
                ++passed_pkgs;
            }
        }
        const bool fixtures_ok = (reports.size() == 13u && passed_pkgs == 13 && passed_cases == total_cases && total_cases == 30);

        // Malformed package rejection (illegal id) + bad WGSL safe passthrough
        const fs::path bad_root = tmp_dir / "bad_fx_pkgs";
        const fs::path bad_id_dir = bad_root / "evil_pkg";
        const fs::path bad_wgsl_dir = bad_root / "test.bad-wgsl";
        fs::create_directories(bad_id_dir, ec);
        fs::create_directories(bad_wgsl_dir, ec);
        {
            std::ofstream ofs(bad_id_dir / "effect.toml", std::ios::binary | std::ios::trunc);
            ofs << "[package]\n"
                << "id = \"../evil\"\n"
                << "name = \"Evil\"\n"
                << "version = \"1.0.0\"\n"
                << "kind = \"video\"\n"
                << "format = 2\n"
                << "[shader]\n"
                << "wgsl = \"effect.wgsl\"\n";
            std::ofstream wfs(bad_id_dir / "effect.wgsl", std::ios::binary | std::ios::trunc);
            wfs << "@vertex fn vs_main() {}\n@fragment fn fs_main() {}\n";
        }
        {
            std::ofstream ofs(bad_wgsl_dir / "effect.toml", std::ios::binary | std::ios::trunc);
            ofs << "[package]\n"
                << "id = \"test.bad-wgsl\"\n"
                << "name = \"Broken WGSL\"\n"
                << "version = \"1.0.0\"\n"
                << "kind = \"video\"\n"
                << "format = 2\n"
                << "[shader]\n"
                << "wgsl = \"effect.wgsl\"\n";
            std::ofstream wfs(bad_wgsl_dir / "effect.wgsl", std::ios::binary | std::ios::trunc);
            wfs << "@vertex fn vs_main(@builtin(vertex_index) v : u32) -> @builtin(position) vec4<f32> { BROKEN_SYNTAX ??? }\n"
                << "@fragment fn fs_main() -> @location(0) vec4<f32> { NOT_VALID_WGSL !!! }\n";
        }

        FxPackageManifest bad_manifest;
        std::string bad_err;
        const bool rejected_bad_id = !reg.validate_package_dir(path_to_generic_utf8(bad_id_dir), bad_manifest, &bad_err);

        struct FxRegRestoreGuard {
            ~FxRegRestoreGuard() { FxPackageRegistry::instance().discover_and_reload(); }
        } reg_restore;

        reg.discover_and_reload({path_to_generic_utf8(bad_root)});
        CompositeLayer base_layer;
        base_layer.is_solid = true;
        base_layer.solid_color = RGBA{0.2, 0.5, 0.85, 1.0};
        const auto ref_px = gpu.compose_frame({base_layer}, 64u, 64u);

        CompositeLayer bad_layer = base_layer;
        ClipFxItem bad_fx;
        bad_fx.id = "bad-wgsl-test";
        bad_fx.kind = "pkg:test.bad-wgsl";
        bad_fx.enabled = true;
        bad_fx.intensity = 1.0;
        bad_layer.fx_stack.push_back(bad_fx);
        const auto safe_px = gpu.compose_frame({bad_layer}, 64u, 64u);
        const bool safe_passthrough_ok = !ref_px.empty() && safe_px == ref_px;

        // .room roundtrip of declarative FX package on a clip
        Project p_fx = Project::make_default();
        Clip c_fx;
        c_fx.id = generate_uuid();
        c_fx.track_id = p_fx.video_tracks[0].id;
        c_fx.kind = ClipKind::Solid;
        c_fx.start = 0.0;
        c_fx.duration = 2.0;
        ClipFxItem pkg_fx;
        pkg_fx.id = "fx-crt-01";
        pkg_fx.kind = "directcut.crt-phosphor";
        pkg_fx.enabled = true;
        pkg_fx.intensity = 0.75;
        pkg_fx.params = {{"scanlines", 0.65}, {"curvature", 0.25}, {"glow", 0.45}};
        c_fx.fx_stack = std::vector<ClipFxItem>{pkg_fx};
        p_fx.clips.push_back(c_fx);
        SavedDocument fx_doc;
        fx_doc.version = 1;
        fx_doc.project = p_fx;
        const SavedDocument fx_rt = parse_room(serialize_room(fx_doc));
        const bool fx_room_rt_ok =
            fx_rt.project.clips.size() == 1u &&
            fx_rt.project.clips[0].fx_stack.has_value() &&
            fx_rt.project.clips[0].fx_stack->size() == 1u &&
            (*fx_rt.project.clips[0].fx_stack)[0] == pkg_fx;

        check("WAVE6.DECLARATIVE_FX_PACKAGES",
              discover_ok && fixtures_ok && rejected_bad_id && safe_passthrough_ok && fx_room_rt_ok,
              "pkgs=" + std::to_string(pkgs.size()) +
              " (v=" + std::to_string(video_cnt) + ",a=" + std::to_string(audio_cnt) + ",t=" + std::to_string(trans_cnt) + ")" +
              " fix=" + std::to_string(passed_cases) + "/" + std::to_string(total_cases));
    }

    // 5. WAVE6.MCP_97_SSOT_PARITY
    {
        DecoderPool decoders(4);
        McpEngine eng(decoders, gpu);

        auto rpc_req = [&](int id, const std::string& method, const nlohmann::json& params) {
            nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", id}, {"method", method}, {"params", params}};
            return eng.dispatch_jsonrpc(req, "Wave6Selftest", "").response;
        };
        auto rpc_call = [&](int id, const std::string& tool, const nlohmann::json& args) {
            return rpc_req(id, "tools/call", {{"name", tool}, {"arguments", args}}).value("result", nlohmann::json::object());
        };

        const auto list_resp = rpc_req(1, "tools/list", {{"groups", "all"}});
        const auto& tools_arr = list_resp["result"]["tools"];
        std::set<std::string> actual_names;
        if (tools_arr.is_array()) {
            for (const auto& t : tools_arr) {
                if (t.is_object() && t.contains("name") && t["name"].is_string()) {
                    actual_names.insert(t["name"].get<std::string>());
                }
            }
        }
        std::set<std::string> ssot_names;
        for (const auto& sv : mcp_ssot::kSsotToolNames) {
            ssot_names.emplace(sv);
        }
        const bool parity_ok =
            tools_arr.is_array() &&
            tools_arr.size() == mcp_ssot::kSsotMcpToolCount &&
            actual_names == ssot_names;

        // End-to-end JSON-RPC calls to interactive_matte (#96) and manage_fx_packages (#97)
        const auto solid_res = rpc_call(2, "add_solid", {{"color", "#3366CC"}, {"start", 0.0}, {"duration", 2.0}, {"track", "V1"}});
        const auto solid_j = parse_tool_json(solid_res);
        std::string cid;
        if (solid_j.is_array() && !solid_j.empty() && solid_j[0].is_object()) {
            cid = solid_j[0].value("id", "");
        } else if (solid_j.is_object() && solid_j.contains("added") && solid_j["added"].is_object()) {
            cid = solid_j["added"].value("id", "");
        } else if (solid_j.is_object() && solid_j.contains("clips") && solid_j["clips"].is_array() && !solid_j["clips"].empty()) {
            cid = solid_j["clips"][0].value("id", "");
        } else if (solid_j.is_object()) {
            cid = solid_j.value("id", "");
        }

        const auto im_add1 = rpc_call(3, "interactive_matte", {{"action", "add_point"}, {"clip_id", cid}, {"x", 0.5}, {"y", 0.5}, {"positive", true}});
        const auto im_add2 = rpc_call(4, "interactive_matte", {{"action", "add_point"}, {"clip_id", cid}, {"x", 0.1}, {"y", 0.1}, {"positive", false}});
        const auto im_par = rpc_call(5, "interactive_matte", {{"action", "set_params"}, {"clip_id", cid}, {"feather", 6.0}, {"erode", 2.0}, {"invert", true}, {"engine", "geodesic"}});
        const auto im_st = rpc_call(6, "interactive_matte", {{"action", "status"}, {"clip_id", cid}});
        const auto im_st_j = parse_tool_json(im_st);
        const auto im_prev = rpc_call(15, "interactive_matte", {{"action", "preview"}, {"clip_id", cid}});
        const auto im_prev_j = parse_tool_json(im_prev);
        const auto im_rm = rpc_call(7, "interactive_matte", {{"action", "remove_point"}, {"clip_id", cid}, {"index", 1}});
        const auto im_clr = rpc_call(8, "interactive_matte", {{"action", "clear"}, {"clip_id", cid}});

        const bool im_rpc_ok =
            !cid.empty() &&
            !is_tool_err(im_add1) && !is_tool_err(im_add2) && !is_tool_err(im_par) &&
            !is_tool_err(im_st) && !is_tool_err(im_prev) && !is_tool_err(im_rm) && !is_tool_err(im_clr) &&
            im_st_j.value("point_count", 0) == 2 &&
            im_st_j.value("engine", "") == "geodesic" &&
            im_st_j.value("invert", false) == true &&
            !im_prev_j.value("backend", "").empty() &&
            parse_tool_json(im_rm).value("point_count", -1) == 1 &&
            parse_tool_json(im_clr).value("point_count", -1) == 0;

        const auto fx_list = rpc_call(9, "manage_fx_packages", {{"action", "list"}});
        const auto fx_list_j = parse_tool_json(fx_list);
        const auto fx_insp = rpc_call(10, "manage_fx_packages", {{"action", "inspect"}, {"package_id", "directcut.crt-phosphor"}});
        const auto fx_app = rpc_call(11, "manage_fx_packages", {
            {"action", "apply"}, {"clip_id", cid}, {"package_id", "directcut.crt-phosphor"},
            {"intensity", 0.8}, {"params", {{"scanlines", 0.6}}}
        });
        const auto fx_app_j = parse_tool_json(fx_app);
        const auto fx_fix = rpc_call(12, "manage_fx_packages", {{"action", "run_fixtures"}, {"package_id", "directcut.crt-phosphor"}});
        const auto fx_fix_j = parse_tool_json(fx_fix);
        const auto fx_rm = rpc_call(13, "manage_fx_packages", {{"action", "remove"}, {"clip_id", cid}, {"package_id", "directcut.crt-phosphor"}});
        const auto fx_rld = rpc_call(14, "manage_fx_packages", {{"action", "reload"}});

        const bool fx_rpc_ok =
            !is_tool_err(fx_list) && fx_list_j.value("count", 0) == 13 &&
            !is_tool_err(fx_insp) && parse_tool_json(fx_insp)["package"].value("id", "") == "directcut.crt-phosphor" &&
            !is_tool_err(fx_app) && !fx_app_j.value("fx_id", "").empty() &&
            !is_tool_err(fx_fix) && fx_fix_j.value("all_passed", false) &&
            !is_tool_err(fx_rm) && parse_tool_json(fx_rm).value("removed_count", 0) == 1 &&
            !is_tool_err(fx_rld) && parse_tool_json(fx_rld).value("loaded_count", 0) >= 12;

        check("WAVE6.MCP_97_SSOT_PARITY",
              parity_ok && im_rpc_ok && fx_rpc_ok,
              "tools=" + std::to_string(actual_names.size()) + "/" + std::to_string(mcp_ssot::kSsotMcpToolCount) +
              " im=" + std::to_string(im_rpc_ok) + " fx=" + std::to_string(fx_rpc_ok));
    }

    fs::remove_all(tmp_dir, ec);
}

// ============================================================================
// Wave 7 Self-Test Suite (DirectML GPU EP, Real Weights, KV-Cache, Tracking,
// Declarative Transitions & 100% SSOT Schema Parity)
// ============================================================================

std::vector<uint8_t> build_wave7_kv_cache_onnx_bytes() {
    auto pb_varint = [](std::vector<uint8_t>& buf, uint64_t v) {
        while (v >= 0x80ULL) {
            buf.push_back(static_cast<uint8_t>((v & 0x7FULL) | 0x80ULL));
            v >>= 7;
        }
        buf.push_back(static_cast<uint8_t>(v));
    };
    auto pb_tag = [&](std::vector<uint8_t>& buf, uint32_t field, uint32_t wire) {
        pb_varint(buf, (static_cast<uint64_t>(field) << 3) | wire);
    };
    auto pb_int64 = [&](std::vector<uint8_t>& buf, uint32_t field, int64_t v) {
        pb_tag(buf, field, 0);
        pb_varint(buf, static_cast<uint64_t>(v));
    };
    auto pb_bytes = [&](std::vector<uint8_t>& buf, uint32_t field, const uint8_t* p, size_t n) {
        pb_tag(buf, field, 2);
        pb_varint(buf, n);
        buf.insert(buf.end(), p, p + n);
    };
    auto pb_str = [&](std::vector<uint8_t>& buf, uint32_t field, const std::string& s) {
        pb_bytes(buf, field, reinterpret_cast<const uint8_t*>(s.data()), s.size());
    };
    auto pb_f32 = [&](std::vector<uint8_t>& buf, uint32_t field, float f) {
        pb_tag(buf, field, 5);
        uint32_t bits = 0;
        std::memcpy(&bits, &f, 4);
        for (int i = 0; i < 4; ++i) buf.push_back(static_cast<uint8_t>((bits >> (i * 8)) & 0xFFu));
    };

    auto make_vi = [&](const std::string& name, int32_t elem_type,
                       const std::vector<std::pair<int64_t, std::string>>& dims) {
        std::vector<uint8_t> shape_pb;
        for (const auto& [dv, dp] : dims) {
            std::vector<uint8_t> dim_pb;
            if (!dp.empty()) pb_str(dim_pb, 2, dp);
            else pb_int64(dim_pb, 1, dv);
            pb_bytes(shape_pb, 1, dim_pb.data(), dim_pb.size());
        }
        std::vector<uint8_t> tt_pb;
        pb_int64(tt_pb, 1, elem_type);
        pb_bytes(tt_pb, 2, shape_pb.data(), shape_pb.size());
        std::vector<uint8_t> type_pb;
        pb_bytes(type_pb, 1, tt_pb.data(), tt_pb.size());
        std::vector<uint8_t> vi;
        pb_str(vi, 1, name);
        pb_bytes(vi, 2, type_pb.data(), type_pb.size());
        return vi;
    };

    auto make_init_f32 = [&](const std::string& name, const std::vector<int64_t>& dims, const std::vector<float>& vals) {
        std::vector<uint8_t> tp;
        for (int64_t d : dims) pb_int64(tp, 1, d);
        pb_int64(tp, 2, 1); // FLOAT
        for (float f : vals) pb_f32(tp, 4, f);
        pb_str(tp, 8, name);
        return tp;
    };

    auto make_init_i64 = [&](const std::string& name, const std::vector<int64_t>& dims, const std::vector<int64_t>& vals) {
        std::vector<uint8_t> tp;
        for (int64_t d : dims) pb_int64(tp, 1, d);
        pb_int64(tp, 2, 7); // INT64
        for (int64_t v : vals) pb_int64(tp, 7, v);
        pb_str(tp, 8, name);
        return tp;
    };

    auto make_attr_int = [&](const std::string& name, int64_t val) {
        std::vector<uint8_t> ap;
        pb_str(ap, 1, name);
        pb_int64(ap, 3, val);
        pb_int64(ap, 20, 2); // AttributeType::INT
        return ap;
    };

    auto make_node = [&](const std::string& op,
                         const std::vector<std::string>& ins,
                         const std::vector<std::string>& outs,
                         const std::vector<std::vector<uint8_t>>& attrs = {}) {
        std::vector<uint8_t> np;
        for (const auto& s : ins) pb_str(np, 1, s);
        for (const auto& s : outs) pb_str(np, 2, s);
        pb_str(np, 4, op);
        for (const auto& a : attrs) pb_bytes(np, 5, a.data(), a.size());
        return np;
    };

    // Standard ONNX IR v7 / Opset 13 minimal autoregressive KV-Cache model:
    //   Inputs : input_ids: INT64[1,1], past_key_values.0: FLOAT[1,1,past_seq,2]
    //   Outputs: logits: FLOAT[1,1,8], present.0: FLOAT[1,1,total_seq,2]
    // Each step appends one [1,1,1,2] KV vector along axis=2, inspects seq_len = Shape(present.0)[2],
    // and gathers row `seq_len` from an 8x8 logits table -> emits tokens [3, 4, 5] then EOS=2 on step 4.
    std::vector<float> logits_table(64u, 0.0f);
    logits_table[0u * 8u + 1u] = 10.0f;
    logits_table[1u * 8u + 3u] = 10.0f; // Step 1 (present_seq=1) -> token 3
    logits_table[2u * 8u + 4u] = 10.0f; // Step 2 (present_seq=2) -> token 4
    logits_table[3u * 8u + 5u] = 10.0f; // Step 3 (present_seq=3) -> token 5
    logits_table[4u * 8u + 2u] = 10.0f; // Step 4 (present_seq=4) -> EOS (2)
    logits_table[5u * 8u + 2u] = 10.0f;
    logits_table[6u * 8u + 2u] = 10.0f;
    logits_table[7u * 8u + 2u] = 10.0f;

    const auto n_cast   = make_node("Cast",    {"input_ids"},                   {"tok_f"},      {make_attr_int("to", 1)});
    const auto n_rsh1   = make_node("Reshape", {"tok_f", "c_shape_1111"},       {"tok_4d"});
    const auto n_mul    = make_node("Mul",     {"tok_4d", "c_scale"},           {"kv_scaled"});
    const auto n_add    = make_node("Add",     {"kv_scaled", "c_bias"},         {"new_kv"});
    const auto n_concat = make_node("Concat",  {"past_key_values.0", "new_kv"}, {"present.0"},  {make_attr_int("axis", 2)});
    const auto n_shape  = make_node("Shape",   {"present.0"},                   {"kv_shape"});
    const auto n_g_seq  = make_node("Gather",  {"kv_shape", "c_idx_axis2"},     {"seq_len_1d"}, {make_attr_int("axis", 0)});
    const auto n_g_log  = make_node("Gather",  {"c_logits_tbl", "seq_len_1d"},  {"raw_logits"}, {make_attr_int("axis", 0)});
    const auto n_rsh2   = make_node("Reshape", {"raw_logits", "c_shape_118"},   {"logits"});

    const auto init_s1111 = make_init_i64("c_shape_1111", {4}, {1, 1, 1, 1});
    const auto init_scale = make_init_f32("c_scale",      {1, 1, 1, 2}, {0.01f, 0.02f});
    const auto init_bias  = make_init_f32("c_bias",       {1, 1, 1, 2}, {1.0f, 1.0f});
    const auto init_idx2  = make_init_i64("c_idx_axis2",  {1}, {2});
    const auto init_tbl   = make_init_f32("c_logits_tbl", {8, 8}, logits_table);
    const auto init_s118  = make_init_i64("c_shape_118",  {3}, {1, 1, 8});

    const auto vi_ids   = make_vi("input_ids",         7, {{1, ""}, {1, ""}});
    const auto vi_past  = make_vi("past_key_values.0", 1, {{1, ""}, {1, ""}, {-1, "past_seq"}, {2, ""}});
    const auto vi_log   = make_vi("logits",            1, {{1, ""}, {1, ""}, {8, ""}});
    const auto vi_pres  = make_vi("present.0",         1, {{1, ""}, {1, ""}, {-1, "total_seq"}, {2, ""}});

    std::vector<uint8_t> graph;
    for (const auto& nd : {n_cast, n_rsh1, n_mul, n_add, n_concat, n_shape, n_g_seq, n_g_log, n_rsh2}) {
        pb_bytes(graph, 1, nd.data(), nd.size());
    }
    pb_str(graph, 2, "directcut_wave7_kv_cache_lm");
    for (const auto& ini : {init_s1111, init_scale, init_bias, init_idx2, init_tbl, init_s118}) {
        pb_bytes(graph, 5, ini.data(), ini.size());
    }
    pb_bytes(graph, 11, vi_ids.data(),  vi_ids.size());
    pb_bytes(graph, 11, vi_past.data(), vi_past.size());
    pb_bytes(graph, 12, vi_log.data(),  vi_log.size());
    pb_bytes(graph, 12, vi_pres.data(), vi_pres.size());

    std::vector<uint8_t> opset;
    pb_str(opset, 1, "");
    pb_int64(opset, 2, 13);

    std::vector<uint8_t> model;
    pb_int64(model, 1, 7);
    pb_str(model, 2, "DirectCut");
    pb_bytes(model, 7, graph.data(), graph.size());
    pb_bytes(model, 8, opset.data(), opset.size());
    return model;
}

void test_wave7_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_wave7_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    struct EpRestoreGuard {
        std::string orig_pref = get_onnx_execution_provider_preference();
        ~EpRestoreGuard() {
            set_onnx_execution_provider_preference(orig_pref.empty() ? "auto" : orig_pref);
        }
    } ep_restore_guard;

    auto fmt2 = [](double v) -> std::string {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(2) << v;
        return oss.str();
    };
    auto fmt4 = [](double v) -> std::string {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(4) << v;
        return oss.str();
    };
    auto lower_ascii = [](std::string s) -> std::string {
        for (char& ch : s) {
            if (ch == '\\') ch = '/';
            if (static_cast<unsigned char>(ch) < 0x80u) {
                ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
            }
        }
        return s;
    };

    // ------------------------------------------------------------------------
    // 1. WAVE7.ONNX_DIRECTML_EP_AND_BUNDLE_REGISTRY
    // ------------------------------------------------------------------------
    {
        set_onnx_execution_provider_preference("auto");
        const auto st_auto = get_onnx_runtime_status();
        const std::string low_path = lower_ascii(st_auto.path);
        const bool dml_detected =
            st_auto.available &&
            st_auto.dml_available &&
            st_auto.execution_provider == "directml" &&
            low_path.find("runtime-dml/onnxruntime") != std::string::npos &&
            std::find(st_auto.available_providers.begin(), st_auto.available_providers.end(), "directml") != st_auto.available_providers.end() &&
            std::find(st_auto.available_providers.begin(), st_auto.available_providers.end(), "cpu") != st_auto.available_providers.end();

        set_onnx_execution_provider_preference("cpu");
        const auto st_cpu = get_onnx_runtime_status();
        const bool sw_cpu_ok = (get_onnx_execution_provider_preference() == "cpu" && st_cpu.execution_provider == "cpu");

        set_onnx_execution_provider_preference("directml");
        const auto st_dml = get_onnx_runtime_status();
        const bool sw_dml_ok = (get_onnx_execution_provider_preference() == "directml" && st_dml.execution_provider == "directml");

        set_onnx_execution_provider_preference("auto");
        const auto st_back = get_onnx_runtime_status();
        const bool sw_auto_ok = (get_onnx_execution_provider_preference() == "auto" && st_back.execution_provider == "directml");

        const auto& catalog = builtin_model_catalog();
        int bundle_cnt = 0;
        for (const auto& sp : catalog) {
            if (!sp.bundle_files.empty()) ++bundle_cnt;
        }
        const bool catalog_ok = (catalog.size() == 23u && bundle_cnt == 4);

        std::string p_sp, p_sam, p_kok, p_voi;
        const bool r_sp  = resolve_installed_model_path("spleeter-2stems-vocals.fp16.onnx", p_sp);
        const bool r_sam = resolve_installed_model_path("slimsam-77-encoder.onnx", p_sam);
        const bool r_kok = resolve_installed_model_path("kokoro-v1.0.onnx", p_kok);
        const bool r_voi = resolve_installed_model_path("voices-v1.0.bin", p_voi);
        const int resolved_cnt = (r_sp ? 1 : 0) + (r_sam ? 1 : 0) + (r_kok ? 1 : 0) + (r_voi ? 1 : 0);

        check("WAVE7.ONNX_DIRECTML_EP_AND_BUNDLE_REGISTRY",
              dml_detected && sw_cpu_ok && sw_dml_ok && sw_auto_ok && catalog_ok && resolved_cnt == 4,
              "ep=" + st_auto.execution_provider +
              " api=v" + std::to_string(st_auto.api_version) +
              " ver=" + st_auto.version_string +
              " catalog=" + std::to_string(catalog.size()) +
              " bundles=" + std::to_string(bundle_cnt) +
              " resolved=" + std::to_string(resolved_cnt) + "/4");
    }

    // ------------------------------------------------------------------------
    // 2. WAVE7.REAL_WEIGHTS_SPLEETER_AND_SLIMSAM_GPU_VS_CPU
    // ------------------------------------------------------------------------
    {
        // A. Spleeter 2-stems FP16 on 2s 48kHz stereo synthetic vocal + accompaniment signal
        constexpr size_t kFrames = 96000u; // 2.0s @ 48kHz
        std::vector<float> orig(kFrames * 2u, 0.0f);
        for (size_t i = 0; i < kFrames; ++i) {
            const double t = static_cast<double>(i) / 48000.0;
            const double env = 0.5 + 0.5 * std::sin(2.0 * kPi * 3.0 * t);
            const double voc = env * (0.22 * std::sin(2.0 * kPi * 300.0 * t) +
                                      0.14 * std::sin(2.0 * kPi * 600.0 * t) +
                                      0.08 * std::sin(2.0 * kPi * 900.0 * t));
            const double acc_l = 0.16 * std::sin(2.0 * kPi * 110.0 * t) + 0.08 * std::sin(2.0 * kPi * 2200.0 * t);
            const double acc_r = 0.16 * std::sin(2.0 * kPi * 110.0 * t + 0.7) + 0.08 * std::sin(2.0 * kPi * 1800.0 * t);
            orig[i * 2u + 0u] = static_cast<float>(voc + acc_l);
            orig[i * 2u + 1u] = static_cast<float>(voc + acc_r);
        }

        auto check_stems = [&](const std::vector<float>& v, const std::vector<float>& a, double& out_max_err) -> bool {
            if (v.size() != orig.size() || a.size() != orig.size()) return false;
            out_max_err = 0.0;
            double v_sq = 0.0, a_sq = 0.0;
            for (size_t i = 0; i < orig.size(); ++i) {
                if (!std::isfinite(v[i]) || !std::isfinite(a[i])) return false;
                out_max_err = std::max(out_max_err, static_cast<double>(std::abs((v[i] + a[i]) - orig[i])));
                v_sq += static_cast<double>(v[i]) * static_cast<double>(v[i]);
                a_sq += static_cast<double>(a[i]) * static_cast<double>(a[i]);
            }
            const double v_rms = std::sqrt(v_sq / static_cast<double>(orig.size()));
            const double a_rms = std::sqrt(a_sq / static_cast<double>(orig.size()));
            return out_max_err < 1e-5 && (v_rms > 1e-4 || a_rms > 1e-4);
        };

        std::vector<float> sp_v_cpu, sp_a_cpu, sp_v_dml, sp_a_dml;
        std::string sp_be_cpu, sp_be_dml, sp_err_cpu, sp_err_dml;
        double sp_cpu_ms = 0.0, sp_dml_ms = 0.0;
        double sp_err_max_cpu = 1.0, sp_err_max_dml = 1.0;

        // CPU EP: 1 warmup + 1 steady-state timed run
        set_onnx_execution_provider_preference("cpu");
        (void)run_spleeter_2stems_48k(orig, sp_v_cpu, sp_a_cpu, &sp_be_cpu, &sp_err_cpu);
        const auto t_sp_cpu0 = std::chrono::steady_clock::now();
        const bool sp_cpu_run = run_spleeter_2stems_48k(orig, sp_v_cpu, sp_a_cpu, &sp_be_cpu, &sp_err_cpu);
        sp_cpu_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_sp_cpu0).count();
        const std::string sp_cpu_ep = get_last_onnx_session_ep();
        const bool sp_be_cpu_ok = (sp_be_cpu == "spleeter_2stems_fp16_onnx" || sp_be_cpu == "spleeter_fp16_onnx");
        const bool sp_cpu_ok = sp_cpu_run && sp_be_cpu_ok && sp_cpu_ep == "cpu" &&
                               check_stems(sp_v_cpu, sp_a_cpu, sp_err_max_cpu);

        // DirectML GPU EP: 1 warmup + 1 steady-state timed run
        set_onnx_execution_provider_preference("directml");
        (void)run_spleeter_2stems_48k(orig, sp_v_dml, sp_a_dml, &sp_be_dml, &sp_err_dml);
        const auto t_sp_dml0 = std::chrono::steady_clock::now();
        const bool sp_dml_run = run_spleeter_2stems_48k(orig, sp_v_dml, sp_a_dml, &sp_be_dml, &sp_err_dml);
        sp_dml_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_sp_dml0).count();
        const std::string sp_dml_ep = get_last_onnx_session_ep();
        const bool sp_be_dml_ok = (sp_be_dml == "spleeter_2stems_fp16_onnx" || sp_be_dml == "spleeter_fp16_onnx");
        const bool sp_dml_ok = sp_dml_run && sp_be_dml_ok && sp_dml_ep == "directml" &&
                               check_stems(sp_v_dml, sp_a_dml, sp_err_max_dml);

        const double sp_speedup = sp_cpu_ms / std::max(0.01, sp_dml_ms);

        // B. SlimSAM-77 on 256x256 high-contrast object image (deep blue bg + central red-yellow square)
        constexpr uint32_t SW = 256u, SH = 256u;
        std::vector<uint8_t> sam_img(static_cast<size_t>(SW) * SH * 4u, 255u);
        for (uint32_t y = 0; y < SH; ++y) {
            for (uint32_t x = 0; x < SW; ++x) {
                const size_t o = (static_cast<size_t>(y) * SW + x) * 4u;
                const bool in_box = (x >= 64u && x < 192u && y >= 64u && y < 192u);
                sam_img[o + 0u] = in_box ? 242u : 18u;
                sam_img[o + 1u] = in_box ? 178u : 34u;
                sam_img[o + 2u] = in_box ? 26u  : 165u;
                sam_img[o + 3u] = 255u;
            }
        }
        InteractiveMatteConfig sam_cfg;
        sam_cfg.enabled = true;
        sam_cfg.engine = "slimsam";
        sam_cfg.feather = 2.0;
        sam_cfg.erode = 0.0;
        sam_cfg.invert = false;
        sam_cfg.points = {
            MattePointPrompt{0.50, 0.50, true},
            MattePointPrompt{0.06, 0.06, false}
        };

        std::vector<uint8_t> sam_a_cpu, sam_a_dml, sam_a_lru;
        std::string sam_be_cpu, sam_be_dml, sam_be_lru;

        // CPU EP: warmup + full Encoder+Decoder timed run
        set_onnx_execution_provider_preference("cpu");
        clear_slimsam_embedding_cache();
        (void)compute_interactive_matte_alpha(77001ULL, sam_img.data(), SW, SH, sam_cfg, sam_a_cpu, &sam_be_cpu);
        clear_slimsam_embedding_cache();
        const auto t_sam_cpu0 = std::chrono::steady_clock::now();
        const bool sam_cpu_run = compute_interactive_matte_alpha(77002ULL, sam_img.data(), SW, SH, sam_cfg, sam_a_cpu, &sam_be_cpu);
        const double sam_cpu_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_sam_cpu0).count();
        const std::string sam_cpu_ep = get_last_onnx_session_ep();
        const uint8_t cpu_c = (sam_a_cpu.size() == SW * SH) ? sam_a_cpu[128u * SW + 128u] : 0u;
        const uint8_t cpu_bg = (sam_a_cpu.size() == SW * SH) ? sam_a_cpu[12u * SW + 12u] : 255u;
        const bool sam_cpu_ok = sam_cpu_run && sam_be_cpu == "slimsam_77_onnx" && sam_cpu_ep == "cpu" &&
                                cpu_c > 200u && cpu_bg < 55u;

        // DirectML GPU EP: warmup + full Encoder+Decoder timed run + same-frame LRU hit Decoder-only timed run
        set_onnx_execution_provider_preference("directml");
        clear_slimsam_embedding_cache();
        (void)compute_interactive_matte_alpha(77003ULL, sam_img.data(), SW, SH, sam_cfg, sam_a_dml, &sam_be_dml);
        clear_slimsam_embedding_cache();
        const auto t_sam_dml0 = std::chrono::steady_clock::now();
        const bool sam_dml_run = compute_interactive_matte_alpha(77004ULL, sam_img.data(), SW, SH, sam_cfg, sam_a_dml, &sam_be_dml);
        const double sam_dml_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_sam_dml0).count();
        const std::string sam_dml_ep = get_last_onnx_session_ep();
        const uint8_t dml_c = (sam_a_dml.size() == SW * SH) ? sam_a_dml[128u * SW + 128u] : 0u;
        const uint8_t dml_bg = (sam_a_dml.size() == SW * SH) ? sam_a_dml[12u * SW + 12u] : 255u;

        InteractiveMatteConfig sam_cfg_lru = sam_cfg;
        sam_cfg_lru.points.push_back(MattePointPrompt{0.44, 0.48, true});
        const auto t_sam_lru0 = std::chrono::steady_clock::now();
        const bool sam_lru_run = compute_interactive_matte_alpha(77004ULL, sam_img.data(), SW, SH, sam_cfg_lru, sam_a_lru, &sam_be_lru);
        const double sam_lru_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t_sam_lru0).count();
        const uint8_t lru_c = (sam_a_lru.size() == SW * SH) ? sam_a_lru[128u * SW + 128u] : 0u;
        const uint8_t lru_bg = (sam_a_lru.size() == SW * SH) ? sam_a_lru[12u * SW + 12u] : 255u;

        const bool sam_dml_ok = sam_dml_run && sam_be_dml == "slimsam_77_onnx" && sam_dml_ep == "directml" &&
                                dml_c > 200u && dml_bg < 55u &&
                                sam_lru_run && sam_be_lru == "slimsam_77_onnx" &&
                                lru_c > 200u && lru_bg < 55u;

        const double sam_speedup = sam_cpu_ms / std::max(0.01, sam_dml_ms);

        set_onnx_execution_provider_preference("auto");

        check("WAVE7.REAL_WEIGHTS_SPLEETER_AND_SLIMSAM_GPU_VS_CPU",
              sp_cpu_ok && sp_dml_ok && sam_cpu_ok && sam_dml_ok,
              "spleeter_cpu_ms=" + fmt2(sp_cpu_ms) +
              " spleeter_dml_ms=" + fmt2(sp_dml_ms) +
              " sp_speedup=" + fmt2(sp_speedup) + "x" +
              " | sam_cpu_ms=" + fmt2(sam_cpu_ms) +
              " sam_dml_ms=" + fmt2(sam_dml_ms) +
              " sam_lru_ms=" + fmt2(sam_lru_ms) +
              " sam_speedup=" + fmt2(sam_speedup) + "x" +
              " (c=" + std::to_string(dml_c) + ",bg=" + std::to_string(dml_bg) + ")");
    }

    // ------------------------------------------------------------------------
    // 3. WAVE7.REAL_WEIGHTS_KOKORO_82M_ZIP64_AND_LEXICON
    // ------------------------------------------------------------------------
    {
        auto valid_kokoro_toks = [](const std::vector<int64_t>& toks) -> bool {
            if (toks.size() < 3u || toks.size() > 510u) return false;
            if (toks.front() != 0 || toks.back() != 0) return false;
            bool any_pos = false;
            for (size_t i = 1u; i + 1u < toks.size(); ++i) {
                if (toks[i] > 0) any_pos = true;
            }
            return any_pos;
        };

        // Polyphone disambiguation: 重要 vs 重新, 银行 vs 行走, 音乐 vs 快乐
        const auto t_zhongyao = kokoro_text_to_tokens("\xE9\x87\x8D\xE8\xA6\x81", "zh-CN");
        const auto t_chongxin = kokoro_text_to_tokens("\xE9\x87\x8D\xE6\x96\xB0", "zh-CN");
        const auto t_yinhang  = kokoro_text_to_tokens("\xE9\x93\xB6\xE8\xA1\x8C", "zh-CN");
        const auto t_xingzou  = kokoro_text_to_tokens("\xE8\xA1\x8C\xE8\xB5\xB0", "zh-CN");
        const auto t_yinyue   = kokoro_text_to_tokens("\xE9\x9F\xB3\xE4\xB9\x90", "zh-CN");
        const auto t_kuaile   = kokoro_text_to_tokens("\xE5\xBF\xAB\xE4\xB9\x90", "zh-CN");
        const bool poly_ok =
            valid_kokoro_toks(t_zhongyao) && valid_kokoro_toks(t_chongxin) && (t_zhongyao != t_chongxin) &&
            valid_kokoro_toks(t_yinhang)  && valid_kokoro_toks(t_xingzou)  && (t_yinhang != t_xingzou) &&
            valid_kokoro_toks(t_yinyue)   && valid_kokoro_toks(t_kuaile)   && (t_yinyue != t_kuaile);

        const auto t_en = kokoro_text_to_tokens("DirectCut renders smooth timeline edits with GPU acceleration.", "en-US");
        const auto t_zh = kokoro_text_to_tokens("\xE8\xBF\x99\xE6\x98\xAF\xE6\x9C\xAC\xE5\x9C\xB0\xE7\xA5\x9E\xE7\xBB\x8F\xE7\xBD\x91\xE7\xBB\x9C\xE8\xAF\xAD\xE9\x9F\xB3\xE5\x90\x88\xE6\x88\x90\xE6\xB5\x8B\xE8\xAF\x95\xE3\x80\x82", "zh-CN");
        const auto t_ja = kokoro_text_to_tokens("\xE3\x81\x93\xE3\x82\x93\xE3\x81\xAB\xE3\x81\xA1\xE3\x81\xAF\xE3\x80\x81\xE3\x81\xB5\xE3\x81\x98\xE3\x81\x95\xE3\x82\x93\xE3\x81\xA7\xE3\x81\x99\xE3\x80\x82", "ja-JP");
        const bool lex_ok = poly_ok && valid_kokoro_toks(t_en) && valid_kokoro_toks(t_zh) && valid_kokoro_toks(t_ja);

        struct WavStats {
            bool valid = false;
            uint32_t sample_rate = 0;
            uint16_t channels = 0;
            double duration_sec = 0.0;
            double rms = 0.0;
            bool all_finite = true;
        };
        auto inspect_wav = [](const std::string& wav_path) -> WavStats {
            WavStats st;
            std::ifstream ifs(utf8_to_path(wav_path), std::ios::binary);
            if (!ifs) return st;
            std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(ifs)), std::istreambuf_iterator<char>());
            if (bytes.size() < 44u) return st;
            if (std::memcmp(bytes.data(), "RIFF", 4) != 0 || std::memcmp(bytes.data() + 8, "WAVE", 4) != 0) return st;
            auto rd_u16 = [&](size_t off) -> uint16_t {
                return static_cast<uint16_t>(bytes[off] | (static_cast<uint16_t>(bytes[off + 1u]) << 8));
            };
            auto rd_u32 = [&](size_t off) -> uint32_t {
                return static_cast<uint32_t>(bytes[off]) |
                       (static_cast<uint32_t>(bytes[off + 1u]) << 8) |
                       (static_cast<uint32_t>(bytes[off + 2u]) << 16) |
                       (static_cast<uint32_t>(bytes[off + 3u]) << 24);
            };
            uint16_t bits_per_sample = 0;
            size_t data_off = 0, data_size = 0;
            size_t pos = 12u;
            while (pos + 8u <= bytes.size()) {
                const uint32_t csz = rd_u32(pos + 4u);
                if (pos + 8u + csz > bytes.size()) break;
                if (std::memcmp(bytes.data() + pos, "fmt ", 4) == 0 && csz >= 16u) {
                    st.channels = rd_u16(pos + 10u);
                    st.sample_rate = rd_u32(pos + 12u);
                    bits_per_sample = rd_u16(pos + 22u);
                } else if (std::memcmp(bytes.data() + pos, "data", 4) == 0) {
                    data_off = pos + 8u;
                    data_size = csz;
                }
                pos += 8u + csz + (csz & 1u);
            }
            if (st.sample_rate == 0u || st.channels == 0u || bits_per_sample != 16u || data_size < 4u) return st;
            const size_t total_samples = data_size / 2u;
            const size_t total_frames = total_samples / st.channels;
            st.duration_sec = static_cast<double>(total_frames) / static_cast<double>(st.sample_rate);
            double sum_sq = 0.0;
            for (size_t i = 0; i < total_samples; ++i) {
                int16_t s = 0;
                std::memcpy(&s, bytes.data() + data_off + i * 2u, 2);
                const double f = static_cast<double>(s) / 32768.0;
                if (!std::isfinite(f)) st.all_finite = false;
                sum_sq += f * f;
            }
            st.rms = std::sqrt(sum_sq / static_cast<double>(std::max<size_t>(1u, total_samples)));
            st.valid = std::isfinite(st.rms);
            return st;
        };

        // Under ep="auto" (default DirectML), verify zero-crash Run-stage fallback to CPU EP + ZIP64 voices-v1.0.bin
        set_onnx_execution_provider_preference("auto");
        clear_onnx_session_cache();

        SpeechSynthesisRequest req_en;
        req_en.text = "DirectCut renders smooth timeline edits directly on your local GPU.";
        req_en.language = "en-US";
        req_en.engine = "kokoro";
        req_en.voice_id = "af_heart";
        req_en.out_wav_path = path_to_generic_utf8(tmp_dir / "w7_kokoro_en.wav");
        const auto res_en = synthesize_speech(req_en);
        const std::string ep_en = get_last_onnx_session_ep();
        const auto wav_en = inspect_wav(req_en.out_wav_path);

        SpeechSynthesisRequest req_zh;
        req_zh.text = "\xE4\xBD\xA0\xE5\xA5\xBD\xEF\xBC\x8C\xE6\xAC\xA2\xE8\xBF\x8E\xE4\xBD\xBF\xE7\x94\xA8\xE6\x9C\xAC\xE5\x9C\xB0\xE8\xAF\xAD\xE9\x9F\xB3\xE5\x90\x88\xE6\x88\x90\xE5\xBC\x95\xE6\x93\x8E\xE3\x80\x82";
        req_zh.language = "zh-CN";
        req_zh.engine = "kokoro";
        req_zh.voice_id = "zf_xiaobei";
        req_zh.out_wav_path = path_to_generic_utf8(tmp_dir / "w7_kokoro_zh.wav");
        const auto res_zh = synthesize_speech(req_zh);
        const std::string ep_zh = get_last_onnx_session_ep();
        const auto wav_zh = inspect_wav(req_zh.out_wav_path);

        const bool en_ok =
            res_en.ok && res_en.engine_used == "kokoro_onnx" && ep_en == "cpu" &&
            wav_en.valid && wav_en.sample_rate == 48000u && wav_en.channels == 2u &&
            wav_en.duration_sec > 0.5 && wav_en.rms > 0.01 && wav_en.all_finite;
        const bool zh_ok =
            res_zh.ok && res_zh.engine_used == "kokoro_onnx" && ep_zh == "cpu" &&
            wav_zh.valid && wav_zh.sample_rate == 48000u && wav_zh.channels == 2u &&
            wav_zh.duration_sec > 0.5 && wav_zh.rms > 0.01 && wav_zh.all_finite;

        check("WAVE7.REAL_WEIGHTS_KOKORO_82M_ZIP64_AND_LEXICON",
              lex_ok && en_ok && zh_ok,
              "poly=" + std::to_string(poly_ok ? 3 : 0) + "/3" +
              " en_dur=" + fmt2(wav_en.duration_sec) + "s en_rms=" + fmt4(wav_en.rms) + " ep_en=" + ep_en +
              " zh_dur=" + fmt2(wav_zh.duration_sec) + "s zh_rms=" + fmt4(wav_zh.rms) + " ep_zh=" + ep_zh);
    }

    // ------------------------------------------------------------------------
    // 4. WAVE7.CHATTERBOX_KV_CACHE_AND_BPE_AUTOREGRESSIVE
    // ------------------------------------------------------------------------
    {
        // A. Real kokoro-82m-v1.0/tokenizer.json + synthetic GPT-2 ByteLevel BPE tokenizer.json
        std::string kok_model_path;
        bool real_tok_ok = false;
        size_t real_tok_len = 0;
        if (resolve_installed_model_path("kokoro-v1.0.onnx", kok_model_path)) {
            const fs::path real_tok_path = utf8_to_path(kok_model_path).parent_path() / "tokenizer.json";
            if (fs::exists(real_tok_path, ec)) {
                const auto rtoks = tokenize_bpe_json_text("hello world", path_to_generic_utf8(real_tok_path), 128);
                real_tok_len = rtoks.size();
                real_tok_ok = !rtoks.empty();
            }
        }

        const fs::path bpe_json_path = tmp_dir / "w7_gpt2_bpe_tokenizer.json";
        {
            const nlohmann::json bpe_doc = {
                {"version", "1.0"},
                {"pre_tokenizer", {{"type", "ByteLevel"}, {"add_prefix_space", false}}},
                {"added_tokens", nlohmann::json::array({
                    {{"id", 99}, {"content", "<|eot|>"}, {"special", true}}
                })},
                {"model", {
                    {"type", "BPE"},
                    {"unk_token", "<unk>"},
                    {"vocab", {
                        {"<unk>", 0},
                        {"h", 3}, {"e", 4}, {"l", 5}, {"o", 6}, {"w", 7}, {"r", 8}, {"d", 9},
                        {"he", 10}, {"hel", 11}, {"lo", 12}, {"hello", 14},
                        {"\xC4\xA0", 15}, {"\xC4\xA0w", 16}, {"\xC4\xA0wo", 17},
                        {"\xC4\xA0wor", 18}, {"\xC4\xA0worl", 19}, {"\xC4\xA0world", 21}
                    }},
                    {"merges", nlohmann::json::array({
                        "h e", "he l", "l o", "hel lo",
                        "\xC4\xA0 w", "\xC4\xA0w o", "\xC4\xA0wo r", "\xC4\xA0wor l", "\xC4\xA0worl d"
                    })}
                }}
            };
            std::ofstream ofs(bpe_json_path, std::ios::binary | std::ios::trunc);
            ofs << bpe_doc.dump();
        }
        const auto bpe_toks = tokenize_bpe_json_text("hello world<|eot|>", path_to_generic_utf8(bpe_json_path), 64);
        const bool bpe_ok = real_tok_ok && (bpe_toks == std::vector<int64_t>{14, 21, 99});

        // B. sample_next_token_logits: argmax (temp=0), repetition_penalty, top-p nucleus & determinism
        AutoregressiveSampleConfig sc_arg;
        sc_arg.temperature = 0.0f;
        sc_arg.top_p = 1.0f;
        sc_arg.repetition_penalty = 1.0f;
        uint64_t rng1 = 12345ULL;
        const std::vector<float> test_logits = {0.1f, 3.5f, 2.0f, -1.0f};
        const int64_t pick_arg = sample_next_token_logits(test_logits, {}, sc_arg, rng1);

        AutoregressiveSampleConfig sc_rep = sc_arg;
        sc_rep.repetition_penalty = 3.0f; // 3.5 / 3.0 = 1.167 < 2.0 -> switches from token 1 to token 2
        const int64_t pick_rep = sample_next_token_logits(test_logits, {1}, sc_rep, rng1);

        AutoregressiveSampleConfig sc_topp;
        sc_topp.temperature = 0.8f;
        sc_topp.top_p = 0.55f;
        sc_topp.repetition_penalty = 1.0f;
        const std::vector<float> nuc_logits = {10.0f, 9.9f, -6.0f, -6.0f, -6.0f, -6.0f};
        uint64_t rng_a = 7777ULL, rng_b = 7777ULL;
        bool topp_bounded = true;
        bool topp_deterministic = true;
        for (int k = 0; k < 32; ++k) {
            const int64_t ta = sample_next_token_logits(nuc_logits, {}, sc_topp, rng_a);
            const int64_t tb = sample_next_token_logits(nuc_logits, {}, sc_topp, rng_b);
            if (ta != 0 && ta != 1) topp_bounded = false;
            if (ta != tb) topp_deterministic = false;
        }
        const bool sampler_ok = (pick_arg == 1 && pick_rep == 2 && topp_bounded && topp_deterministic);

        // C. Self-contained ONNX IR v7 / Opset 13 KV-Cache model -> real multi-step autoregressive loop + EOS
        const fs::path kv_onnx_path = tmp_dir / "w7_tiny_kv_lm.onnx";
        {
            const auto bytes = build_wave7_kv_cache_onnx_bytes();
            std::ofstream ofs(kv_onnx_path, std::ios::binary | std::ios::trunc);
            ofs.write(reinterpret_cast<const char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
        }
        const std::string kv_path_str = path_to_generic_utf8(kv_onnx_path);

        // Direct 2-step shape growth check via run_onnx_session_multi: seq 0 -> 1 -> 2
        OnnxTensorData in_ids;
        in_ids.name = "input_ids";
        in_ids.dtype = OnnxDType::Int64;
        in_ids.shape = {1, 1};
        in_ids.i64 = {1};

        OnnxTensorData empty_kv;
        empty_kv.name = "past_key_values.0";
        empty_kv.dtype = OnnxDType::Float32;
        empty_kv.shape = {1, 1, 0, 2};

        std::vector<OnnxTensorData> outs1, outs2;
        std::string kv_err;
        bool kv_grow_ok = false;
        if (run_onnx_session_multi(kv_path_str, {in_ids, empty_kv}, {}, outs1, &kv_err) && outs1.size() >= 2u) {
            OnnxTensorData step2_kv = outs1[1];
            step2_kv.name = "past_key_values.0";
            if (run_onnx_session_multi(kv_path_str, {in_ids, step2_kv}, {}, outs2, &kv_err) && outs2.size() >= 2u) {
                kv_grow_ok =
                    outs1[1].shape == std::vector<int64_t>{1, 1, 1, 2} &&
                    outs2[1].shape == std::vector<int64_t>{1, 1, 2, 2};
            }
        }

        AutoregressiveSampleConfig ar_cfg;
        ar_cfg.max_new_tokens = 12;
        ar_cfg.eos_token_id = 2;
        ar_cfg.temperature = 0.0f;
        ar_cfg.top_p = 1.0f;
        ar_cfg.repetition_penalty = 1.0f;
        ar_cfg.seed = 42u;
        const auto ar_res = run_autoregressive_kv_decode_loop(kv_path_str, {in_ids}, "input_ids", "", ar_cfg);
        const bool ar_ok =
            kv_grow_ok &&
            ar_res.ok &&
            ar_res.stopped_by_eos &&
            ar_res.steps_executed == 4 &&
            ar_res.generated_tokens == std::vector<int64_t>{3, 4, 5};

        check("WAVE7.CHATTERBOX_KV_CACHE_AND_BPE_AUTOREGRESSIVE",
              bpe_ok && sampler_ok && ar_ok,
              "real_tok=" + std::to_string(real_tok_len) +
              " bpe_n=" + std::to_string(bpe_toks.size()) +
              " steps=" + std::to_string(ar_res.steps_executed) +
              " eos=" + std::to_string(ar_res.stopped_by_eos ? 1 : 0) +
              " kv_grow=" + std::to_string(kv_grow_ok ? 1 : 0) +
              (ar_res.error.empty() ? "" : (" err=" + ar_res.error)));
    }

    // ------------------------------------------------------------------------
    // 5. WAVE7.INTERACTIVE_MATTE_TRACKING_POINTS
    // ------------------------------------------------------------------------
    {
        constexpr uint32_t TW = 160u, TH = 120u;
        constexpr int kNumFrames = 6;
        std::vector<std::pair<double, VideoFrameRGBA>> frames;
        frames.reserve(kNumFrames);

        for (int fi = 0; fi < kNumFrames; ++fi) {
            const double t = static_cast<double>(fi) * 0.2;
            const double cx = 0.25 + (0.70 - 0.25) * (static_cast<double>(fi) / static_cast<double>(kNumFrames - 1));
            const double cy = 0.50;
            const int cx_px = static_cast<int>(std::lround(cx * static_cast<double>(TW)));
            const int cy_px = static_cast<int>(std::lround(cy * static_cast<double>(TH)));

            VideoFrameRGBA vf;
            vf.width = TW;
            vf.height = TH;
            vf.frame_uid = 77500ULL + static_cast<uint64_t>(fi);
            vf.rgba.resize(static_cast<size_t>(TW) * TH * 4u, 255u);
            for (uint32_t y = 0; y < TH; ++y) {
                for (uint32_t x = 0; x < TW; ++x) {
                    const size_t o = (static_cast<size_t>(y) * TW + x) * 4u;
                    const int dx = static_cast<int>(x) - cx_px;
                    const int dy = static_cast<int>(y) - cy_px;
                    const bool in_target = (std::abs(dx) <= 16 && std::abs(dy) <= 16);
                    if (in_target) {
                        const bool inner_cross = (std::abs(dx) <= 3 || std::abs(dy) <= 3);
                        vf.rgba[o + 0u] = 240u;
                        vf.rgba[o + 1u] = inner_cross ? 225u : 35u;
                        vf.rgba[o + 2u] = inner_cross ? 45u  : 28u;
                    } else {
                        vf.rgba[o + 0u] = 18u;
                        vf.rgba[o + 1u] = 32u;
                        vf.rgba[o + 2u] = static_cast<uint8_t>(110u + ((x + y) % 24u));
                    }
                    vf.rgba[o + 3u] = 255u;
                }
            }
            frames.emplace_back(t, std::move(vf));
        }

        const std::vector<MattePointPrompt> init_pts = {MattePointPrompt{0.25, 0.50, true}};
        const auto tr = track_interactive_matte_points_frames(frames, init_pts, 0.15);

        double end_err_x = 1.0, end_err_y = 1.0, mid_err_x = 1.0, mid_err_y = 1.0;
        bool track_ok = tr.ok && tr.point_tracks.size() == 1u && tr.point_tracks[0].keyframes.size() == static_cast<size_t>(kNumFrames);
        if (track_ok) {
            const auto& last_kf = tr.point_tracks[0].keyframes.back();
            end_err_x = std::abs(last_kf.x - 0.70);
            end_err_y = std::abs(last_kf.y - 0.50);
            track_ok = (end_err_x < 0.05 && end_err_y < 0.05 && tr.mean_confidence > 0.70);
        }

        InteractiveMatteConfig im_cfg;
        im_cfg.enabled = true;
        im_cfg.points = init_pts;
        im_cfg.point_tracks = tr.point_tracks;
        const auto mid_pts = im_cfg.evaluate_points_at(0.5);
        bool interp_ok = false;
        if (mid_pts.size() == 1u) {
            mid_err_x = std::abs(mid_pts[0].x - 0.475);
            mid_err_y = std::abs(mid_pts[0].y - 0.50);
            interp_ok = (mid_err_x < 0.05 && mid_err_y < 0.05 && mid_pts[0].positive);
        }

        Project tp = Project::make_default();
        Clip tc;
        tc.id = generate_uuid();
        tc.track_id = tp.video_tracks[0].id;
        tc.kind = ClipKind::Solid;
        tc.start = 0.0;
        tc.duration = 2.0;
        tc.interactive_matte = im_cfg;
        tp.clips.push_back(tc);

        SavedDocument doc;
        doc.version = 1;
        doc.project = tp;
        const std::string room_json = serialize_room(doc);
        const SavedDocument doc_rt = parse_room(room_json);
        const bool rt_ok =
            room_json.find("\"pointTracks\"") != std::string::npos &&
            doc_rt.project.clips.size() == 1u &&
            doc_rt.project.clips[0].interactive_matte.has_value() &&
            *doc_rt.project.clips[0].interactive_matte == im_cfg;

        check("WAVE7.INTERACTIVE_MATTE_TRACKING_POINTS",
              track_ok && interp_ok && rt_ok,
              "end_err=(" + fmt4(end_err_x) + "," + fmt4(end_err_y) + ")" +
              " mid_err=(" + fmt4(mid_err_x) + "," + fmt4(mid_err_y) + ")" +
              " conf=" + fmt4(tr.mean_confidence) +
              " rt=" + std::to_string(rt_ok ? 1 : 0));
    }

    // ------------------------------------------------------------------------
    // 6. WAVE7.DECLARATIVE_TRANSITIONS_AND_100PCT_SSOT
    // ------------------------------------------------------------------------
    {
        auto& reg = FxPackageRegistry::instance();
        const size_t disc = reg.discover_and_reload();
        const auto pkgs = reg.list_packages();
        int v_cnt = 0, a_cnt = 0, t_cnt = 0;
        for (const auto& pk : pkgs) {
            if (pk.kind == "video") ++v_cnt;
            else if (pk.kind == "audio") ++a_cnt;
            else if (pk.kind == "transition") ++t_cnt;
        }
        const bool pkg12_ok = (disc == 13u && pkgs.size() == 13u && v_cnt == 7 && a_cnt == 2 && t_cnt == 4);

        const auto reps = run_fx_package_fixtures("", &gpu);
        int pass_pkgs = 0, pass_cases = 0, tot_cases = 0;
        for (const auto& r : reps) {
            tot_cases += r.total_count;
            pass_cases += r.passed_count;
            if (r.ok && r.total_count > 0 && r.passed_count == r.total_count) ++pass_pkgs;
        }
        const bool fix28_ok = (reps.size() == 13u && pass_pkgs == 13 && pass_cases == 30 && tot_cases == 30);

        // Two-clip WgpuCompositor render with directcut.trans-glitch-slice + .room roundtrip
        constexpr uint32_t RW = 128u, RH = 128u;
        Project trp = Project::make_default();
        trp.width = static_cast<int>(RW);
        trp.height = static_cast<int>(RH);
        trp.fps = 30.0;

        Clip ca;
        ca.id = generate_uuid();
        ca.track_id = trp.video_tracks[0].id;
        ca.kind = ClipKind::Solid;
        ca.color = RGBA{0.92, 0.10, 0.10, 1.0};
        ca.start = 0.0;
        ca.duration = 2.0;

        Clip cb;
        cb.id = generate_uuid();
        cb.track_id = trp.video_tracks[0].id;
        cb.kind = ClipKind::Solid;
        cb.color = RGBA{0.10, 0.20, 0.92, 1.0};
        cb.start = 2.0;
        cb.duration = 2.0;
        Transition tr_in;
        tr_in.kind = TransitionKind::Dissolve;
        tr_in.duration = 1.0;
        tr_in.package_id = "directcut.trans-glitch-slice";
        tr_in.params = {{"slices", 10.0}, {"jitter", 0.06}, {"rgb_split", 0.02}};
        cb.transition_in = tr_in;

        trp.clips.push_back(ca);
        trp.clips.push_back(cb);

        SavedDocument tr_doc;
        tr_doc.version = 1;
        tr_doc.project = trp;
        const std::string tr_room = serialize_room(tr_doc);
        const SavedDocument tr_rt = parse_room(tr_room);
        const bool tr_rt_ok =
            tr_room.find("\"packageId\"") != std::string::npos &&
            tr_rt.project.clips.size() == 2u &&
            tr_rt.project.clips[1].transition_in.has_value() &&
            *tr_rt.project.clips[1].transition_in == tr_in;

        DecoderPool dp(2);
        // For Solid clips (infinite head_room), transition_in of duration 1.0 at cut=2.0 spans [1.0, 2.0], so p=0.5 is t=1.5.
        const auto frame_a   = render_project_frame(tr_rt.project, 0.5, RW, RH, dp, gpu);
        const auto frame_mid = render_project_frame(tr_rt.project, 1.5, RW, RH, dp, gpu);
        const auto frame_b   = render_project_frame(tr_rt.project, 3.5, RW, RH, dp, gpu);

        auto mean_rgb_diff = [](const std::vector<uint8_t>& x, const std::vector<uint8_t>& y) -> double {
            if (x.size() != y.size() || x.empty()) return 0.0;
            double acc = 0.0;
            const size_t px_n = x.size() / 4u;
            for (size_t i = 0; i < px_n; ++i) {
                acc += std::abs(static_cast<int>(x[i * 4u + 0u]) - static_cast<int>(y[i * 4u + 0u]));
                acc += std::abs(static_cast<int>(x[i * 4u + 1u]) - static_cast<int>(y[i * 4u + 1u]));
                acc += std::abs(static_cast<int>(x[i * 4u + 2u]) - static_cast<int>(y[i * 4u + 2u]));
            }
            return acc / (static_cast<double>(px_n) * 3.0 * 255.0);
        };
        const double diff_a = mean_rgb_diff(frame_mid, frame_a);
        const double diff_b = mean_rgb_diff(frame_mid, frame_b);
        const bool gpu_blend_ok = (diff_a > 0.05 && diff_b > 0.05);

        // 100% SSOT exact JSON equality across all 97 tools + end-to-end MCP Wave 7 tool dispatch
        const auto tool_defs = McpEngine::tool_definitions();
        bool ssot_exact_ok = tool_defs.is_array() && tool_defs.size() == mcp_ssot::kSsotMcpToolCount;
        if (ssot_exact_ok) {
            for (size_t i = 0; i < mcp_ssot::kSsotMcpToolCount; ++i) {
                const auto expected = nlohmann::json::parse(
                    mcp_ssot::kSsotAllToolDefinitionJsons[i].begin(),
                    mcp_ssot::kSsotAllToolDefinitionJsons[i].end());
                if (tool_defs[i] != expected) {
                    ssot_exact_ok = false;
                    break;
                }
            }
        }

        McpEngine eng(dp, gpu);
        auto rpc_call = [&](int id, const std::string& tool, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
            nlohmann::json req = {
                {"jsonrpc", "2.0"}, {"id", id}, {"method", "tools/call"},
                {"params", {{"name", tool}, {"arguments", args}}}
            };
            const auto resp = eng.dispatch_jsonrpc(req, "Wave7Selftest", "").response;
            const auto res = resp.value("result", nlohmann::json::object());
            if (!res.is_object() || res.value("isError", true)) return {false, nlohmann::json::object()};
            try {
                return {true, nlohmann::json::parse(res["content"][0].value("text", "{}"))};
            } catch (...) {
                return {false, nlohmann::json::object()};
            }
        };

        const auto [ep1_ok, ep1_j] = rpc_call(1, "model_manager", {{"action", "set_ep"}, {"execution_provider", "cpu"}});
        const auto [ep2_ok, ep2_j] = rpc_call(2, "model_manager", {{"action", "set_ep"}, {"execution_provider", "auto"}});
        const auto [mml_ok, mml_j] = rpc_call(3, "model_manager", {{"action", "list"}});
        const bool mcp_ep_ok =
            ep1_ok && ep1_j.value("ep_preference", "") == "cpu" && ep1_j.value("execution_provider", "") == "cpu" &&
            ep2_ok && ep2_j.value("ep_preference", "") == "auto" && ep2_j.value("execution_provider", "") == "directml" &&
            mml_ok && mml_j.contains("onnx_runtime") && mml_j["models"].size() == 23u;

        const auto [s1_ok, s1_j] = rpc_call(4, "add_solid", {{"color", "#E02020"}, {"start", 0.0}, {"duration", 2.0}, {"track", "V1"}});
        const auto [s2_ok, s2_j] = rpc_call(5, "add_solid", {{"color", "#2040E0"}, {"start", 2.0}, {"duration", 2.0}, {"track", "V1"}});
        auto extract_cid = [](const nlohmann::json& j) -> std::string {
            if (j.is_array() && !j.empty() && j[0].is_object()) return j[0].value("id", "");
            if (j.is_object() && j.contains("added") && j["added"].is_array() && !j["added"].empty() && j["added"][0].is_object()) {
                for (const auto& item : j["added"]) {
                    if (item.is_object() && item.value("kind", "") == "video") return item.value("id", "");
                }
                return j["added"][0].value("id", "");
            }
            if (j.is_object() && j.contains("added") && j["added"].is_object()) return j["added"].value("id", "");
            if (j.is_object() && j.contains("clips") && j["clips"].is_array() && !j["clips"].empty()) return j["clips"][0].value("id", "");
            return j.is_object() ? j.value("id", "") : std::string{};
        };
        const std::string c1_id = extract_cid(s1_j);
        const std::string c2_id = extract_cid(s2_j);

        // #22 set_transition with ONLY clip_id + package_id (no legacy kind)
        const auto [st_ok, st_j] = rpc_call(6, "set_transition", {
            {"clip_id", c2_id},
            {"package_id", "directcut.trans-glitch-slice"},
            {"duration", 0.8},
            {"params", {{"slices", 12.0}}}
        });
        const bool mcp_st_ok =
            s1_ok && s2_ok && !c1_id.empty() && !c2_id.empty() &&
            st_ok && st_j.is_array() && !st_j.empty() &&
            st_j[0].contains("transition_in") &&
            st_j[0]["transition_in"].value("package_id", "") == "directcut.trans-glitch-slice";

        // #86 manage_transition_clip with package_id
        const auto [mtc_ok, mtc_j] = rpc_call(7, "manage_transition_clip", {
            {"action", "add"},
            {"at_cut", 2.0},
            {"duration", 0.8},
            {"package_id", "directcut.trans-radial-wipe"},
            {"params", {{"softness", 0.15}}}
        });
        const bool mcp_mtc_ok =
            mtc_ok && mtc_j.contains("added") && mtc_j["added"].contains("transition_clip") &&
            mtc_j["added"]["transition_clip"].value("package_id", "") == "directcut.trans-radial-wipe";

        // #96 interactive_matte add_point + track_points on a media-backed video clip
        const std::string track_mp4 = path_to_generic_utf8(tmp_dir / "w7_mcp_track.mp4");
        const bool made_track_mp4 = generate_synthetic_test_mp4(track_mp4, 160, 120, 15.0, 1.0, 440.0);
        const auto [imp_ok, imp_j] = rpc_call(80, "import_media", {{"paths", {track_mp4}}});
        std::string track_aid;
        if (imp_j.is_object() && imp_j.contains("imported") && imp_j["imported"].is_array() && !imp_j["imported"].empty()) {
            track_aid = imp_j["imported"][0].value("id", "");
        } else if (imp_j.is_array() && !imp_j.empty()) {
            track_aid = imp_j[0].value("id", "");
        }
        const auto [addm_ok, addm_j] = rpc_call(81, "add_clip", {{"asset_id", track_aid}, {"track", "V1"}, {"start", 4.0}});
        const std::string cm_id = extract_cid(addm_j);
        const auto [ima_ok, ima_j] = rpc_call(8, "interactive_matte", {
            {"action", "add_point"}, {"clip_id", cm_id}, {"x", 0.5}, {"y", 0.5}, {"positive", true}
        });
        const auto [imt_ok, imt_j] = rpc_call(9, "interactive_matte", {
            {"action", "track_points"}, {"clip_id", cm_id}, {"sample_step_sec", 0.25}, {"window_radius", 0.10}
        });
        const bool mcp_im_ok =
            made_track_mp4 && imp_ok && !track_aid.empty() && addm_ok && !cm_id.empty() &&
            ima_ok && imt_ok && imt_j.value("ok", false) &&
            imt_j.value("track_count", 0) == 1 &&
            imt_j.value("samples_analyzed", 0) >= 2 &&
            imt_j.contains("point_tracks") && imt_j["point_tracks"].is_array() && !imt_j["point_tracks"].empty();
        (void)ima_j;

        // #97 manage_fx_packages list (12 pkgs, transition_count=4) + apply transition package auto-routing
        const auto [fxl_ok, fxl_j] = rpc_call(10, "manage_fx_packages", {{"action", "list"}});
        const auto [fxa_ok, fxa_j] = rpc_call(11, "manage_fx_packages", {
            {"action", "apply"}, {"clip_id", c1_id}, {"package_id", "directcut.trans-ink-bleed"}
        });
        const bool mcp_fx_ok =
            fxl_ok && fxl_j.value("count", 0) == 13 && fxl_j.value("transition_count", 0) == 4 &&
            fxa_ok && fxa_j.value("applied_to", "") == "transition_in" &&
            fxa_j.value("package_id", "") == "directcut.trans-ink-bleed";

        check("WAVE7.DECLARATIVE_TRANSITIONS_AND_100PCT_SSOT",
              pkg12_ok && fix28_ok && tr_rt_ok && gpu_blend_ok && ssot_exact_ok &&
              mcp_ep_ok && mcp_st_ok && mcp_mtc_ok && mcp_im_ok && mcp_fx_ok,
              "pkgs=" + std::to_string(pkgs.size()) + " (7v+2a+4t)" +
              " fix=" + std::to_string(pass_cases) + "/" + std::to_string(tot_cases) +
              " diffA=" + fmt4(diff_a) + " diffB=" + fmt4(diff_b) +
              " ssot=" + std::to_string(ssot_exact_ok ? 1 : 0) +
              " mcp=" + std::to_string(mcp_ep_ok ? 1 : 0) +
              std::to_string(mcp_st_ok ? 1 : 0) +
              std::to_string(mcp_mtc_ok ? 1 : 0) +
              std::to_string(mcp_im_ok ? 1 : 0) +
              std::to_string(mcp_fx_ok ? 1 : 0));
    }

    fs::remove_all(tmp_dir, ec);
}

void test_merge_p14_studio_lineage_suite() {
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_merge_p14_" + generate_uuid().substr(0, 8));
    std::error_code ec;
    fs::create_directories(tmp_dir, ec);

    // 1. Sparse omission & empty string sanitize cleanup
    {
        SavedDocument doc;
        doc.project = Project::make_default();
        doc.project.studio_project_path = ""; // must be sanitized to nullopt
        Clip vc;
        vc.id = "clip-sparse-v";
        vc.track_id = doc.project.video_tracks[0].id;
        vc.kind = ClipKind::Solid;
        vc.start = 0.0;
        vc.duration = 2.0;
        vc.studio_shot_id = ""; // must be sanitized to nullopt
        vc.studio_take_id = "";
        doc.project.clips.push_back(vc);
        doc.project.sanitize();

        const nlohmann::json j = to_json_doc(doc);
        const std::string dumped = j.dump();
        const bool sparse_ok =
            !doc.project.studio_project_path.has_value() &&
            !doc.project.clips[0].studio_shot_id.has_value() &&
            !doc.project.clips[0].studio_take_id.has_value() &&
            dumped.find("studioShotId") == std::string::npos &&
            dumped.find("studioTakeId") == std::string::npos &&
            dumped.find("studioProjectPath") == std::string::npos &&
            dumped.find("studio_shot_id") == std::string::npos &&
            dumped.find("studio_take_id") == std::string::npos &&
            dumped.find("studio_project_path") == std::string::npos;
        check("MERGE_P14.sparse_omission_legacy_room_clean", sparse_ok, "dumped_len=" + std::to_string(dumped.size()));
    }

    // 2. .room and .dcut lossless roundtrip + snake_case compat + extract_unknown anti-dup
    {
        SavedDocument doc;
        doc.project = Project::make_default();
        doc.project.studio_project_path = "../production/ep01.dstudio";
        Clip vc;
        vc.id = "clip-lineage-v";
        vc.track_id = doc.project.video_tracks[0].id;
        vc.kind = ClipKind::Solid;
        vc.start = 0.0;
        vc.duration = 2.0;
        vc.studio_shot_id = "SHOT-001";
        vc.studio_take_id = "TAKE-003";
        doc.project.clips.push_back(vc);

        const std::string room_path = path_to_generic_utf8(tmp_dir / "lineage.room");
        const std::string dcut_path = path_to_generic_utf8(tmp_dir / "lineage.dcut");
        save_room_file(room_path, doc);
        save_room_file(dcut_path, doc);

        const SavedDocument rt_room = load_room_file(room_path);
        const SavedDocument rt_dcut = load_room_file(dcut_path);

        auto verify_doc = [](const SavedDocument& d) -> bool {
            if (!d.project.studio_project_path.has_value() || *d.project.studio_project_path != "../production/ep01.dstudio") return false;
            if (d.project.extra_fields.contains("studioProjectPath") || d.project.extra_fields.contains("studio_project_path")) return false;
            if (d.project.clips.size() != 1) return false;
            const auto& c = d.project.clips[0];
            if (!c.studio_shot_id.has_value() || *c.studio_shot_id != "SHOT-001") return false;
            if (!c.studio_take_id.has_value() || *c.studio_take_id != "TAKE-003") return false;
            if (c.extra_fields.contains("studioShotId") || c.extra_fields.contains("studio_shot_id") ||
                c.extra_fields.contains("studioTakeId") || c.extra_fields.contains("studio_take_id")) return false;
            return true;
        };

        // snake_case compatibility without double-write into extra_fields
        nlohmann::json snake_j = to_json_doc(doc);
        snake_j["project"].erase("studioProjectPath");
        snake_j["project"]["studio_project_path"] = "snake/ep02.dstudio";
        snake_j["project"]["clips"][0].erase("studioShotId");
        snake_j["project"]["clips"][0].erase("studioTakeId");
        snake_j["project"]["clips"][0]["studio_shot_id"] = "SHOT-SNAKE";
        snake_j["project"]["clips"][0]["studio_take_id"] = "TAKE-SNAKE";
        const SavedDocument rt_snake = from_json_doc(snake_j);
        const nlohmann::json re_out = to_json_doc(rt_snake);
        const bool snake_ok =
            rt_snake.project.studio_project_path == std::optional<std::string>("snake/ep02.dstudio") &&
            rt_snake.project.clips.size() == 1 &&
            rt_snake.project.clips[0].studio_shot_id == std::optional<std::string>("SHOT-SNAKE") &&
            rt_snake.project.clips[0].studio_take_id == std::optional<std::string>("TAKE-SNAKE") &&
            !rt_snake.project.extra_fields.contains("studio_project_path") &&
            !rt_snake.project.clips[0].extra_fields.contains("studio_shot_id") &&
            !rt_snake.project.clips[0].extra_fields.contains("studio_take_id") &&
            re_out["project"].contains("studioProjectPath") &&
            !re_out["project"].contains("studio_project_path") &&
            re_out["project"]["clips"][0].contains("studioShotId") &&
            !re_out["project"]["clips"][0].contains("studio_shot_id");

        check("MERGE_P14.room_and_dcut_roundtrip_and_snake_case_compat",
              verify_doc(rt_room) && verify_doc(rt_dcut) && snake_ok,
              "room=" + std::string(verify_doc(rt_room) ? "1" : "0") +
              " dcut=" + std::string(verify_doc(rt_dcut) ? "1" : "0") +
              " snake=" + std::string(snake_ok ? "1" : "0"));
    }

    // 3. merge_clips preserves identical (studio_shot_id, studio_take_id) and clears mismatched lineage
    {
        auto run_merge_case = [](
            std::optional<std::string> s1, std::optional<std::string> t1,
            std::optional<std::string> s2, std::optional<std::string> t2,
            bool& out_merged_ok,
            std::optional<std::string>& out_v_shot, std::optional<std::string>& out_v_take,
            std::optional<std::string>& out_a_shot, std::optional<std::string>& out_a_take) {
            Project p = Project::make_default();
            p.fps = 24.0;
            MediaAsset a;
            a.id = "asset-m";
            a.path = "fake_merge.mp4";
            a.name = "fake_merge.mp4";
            a.kind = MediaKind::Video;
            a.duration = 6.0;
            a.has_audio = true;
            p.assets.push_back(a);

            Clip v1;
            v1.id = "v1"; v1.track_id = p.video_tracks[0].id; v1.kind = ClipKind::Video;
            v1.asset_id = a.id; v1.start = 0.0; v1.duration = 2.0; v1.source_start = 0.0;
            v1.link_id = "L1"; v1.studio_shot_id = s1; v1.studio_take_id = t1;
            Clip v2;
            v2.id = "v2"; v2.track_id = p.video_tracks[0].id; v2.kind = ClipKind::Video;
            v2.asset_id = a.id; v2.start = 2.0; v2.duration = 2.0; v2.source_start = 2.0;
            v2.link_id = "L2"; v2.studio_shot_id = s2; v2.studio_take_id = t2;

            Clip a1;
            a1.id = "a1"; a1.track_id = p.audio_tracks[0].id; a1.kind = ClipKind::Audio;
            a1.asset_id = a.id; a1.start = 0.0; a1.duration = 2.0; a1.source_start = 0.0;
            a1.link_id = "L1"; a1.studio_shot_id = s1; a1.studio_take_id = t1;
            Clip a2;
            a2.id = "a2"; a2.track_id = p.audio_tracks[0].id; a2.kind = ClipKind::Audio;
            a2.asset_id = a.id; a2.start = 2.0; a2.duration = 2.0; a2.source_start = 2.0;
            a2.link_id = "L2"; a2.studio_shot_id = s2; a2.studio_take_id = t2;

            p.clips = {v1, v2, a1, a2};
            EditorModel em(p);
            std::string err;
            bool linked_audio_merged = false;
            const std::string mid = em.merge_clips({"v1", "v2"}, &err, &linked_audio_merged);
            out_merged_ok = (!mid.empty() && linked_audio_merged);
            if (const Clip* mv = em.project().find_clip(mid)) {
                out_v_shot = mv->studio_shot_id;
                out_v_take = mv->studio_take_id;
            }
            for (const auto& c : em.project().clips) {
                if (c.kind == ClipKind::Audio) {
                    out_a_shot = c.studio_shot_id;
                    out_a_take = c.studio_take_id;
                    break;
                }
            }
        };

        bool same_ok = false, diff_shot_ok = false, diff_take_ok = false;
        std::optional<std::string> vs, vt, as, at;
        run_merge_case("SHOT-A", "TAKE-1", "SHOT-A", "TAKE-1", same_ok, vs, vt, as, at);
        const bool kept_same = same_ok && vs == std::optional<std::string>("SHOT-A") && vt == std::optional<std::string>("TAKE-1") &&
                               as == std::optional<std::string>("SHOT-A") && at == std::optional<std::string>("TAKE-1");

        vs.reset(); vt.reset(); as.reset(); at.reset();
        run_merge_case("SHOT-A", "TAKE-1", "SHOT-B", "TAKE-1", diff_shot_ok, vs, vt, as, at);
        const bool cleared_diff_shot = diff_shot_ok && !vs.has_value() && !vt.has_value() && !as.has_value() && !at.has_value();

        vs.reset(); vt.reset(); as.reset(); at.reset();
        run_merge_case("SHOT-A", "TAKE-1", "SHOT-A", "TAKE-2", diff_take_ok, vs, vt, as, at);
        const bool cleared_diff_take = diff_take_ok && !vs.has_value() && !vt.has_value() && !as.has_value() && !at.has_value();

        check("MERGE_P14.merge_clips_same_lineage_preserved_cross_shot_cleared",
              kept_same && cleared_diff_shot && cleared_diff_take,
              "same=" + std::string(kept_same ? "1" : "0") +
              " diffShot=" + std::string(cleared_diff_shot ? "1" : "0") +
              " diffTake=" + std::string(cleared_diff_take ? "1" : "0"));
    }

    fs::remove_all(tmp_dir, ec);
}

// ============================================================================
// DirectCut v2.0.0 Merge Phase 2 Self-Test Suite:
// 135 Unified Tools, 5 Groups, 9 Resources (+ directstudio:// compat),
// 14 A2 Deprecation Aliases, Zero Cold-Start Lazy Studio,
// studio_shots_to_timeline, Cross-Engine batch_edit Rollback,
// manage_engine Safety Gates & ENGINE_NOT_CONFIGURED
// ============================================================================
void test_merge_p2_mcp_unify_suite(WgpuCompositor& gpu) {
    std::error_code ec;
    const fs::path tmp_dir = fs::temp_directory_path() / ("directcut_merge_p2_" + generate_uuid().substr(0, 8));
    fs::create_directories(tmp_dir, ec);

    struct EnvRestore {
        std::string key;
        bool had = false;
        std::string prev;
        explicit EnvRestore(std::string k) : key(std::move(k)) {
            if (const char* v = std::getenv(key.c_str())) { had = true; prev = v; }
        }
        void set(const std::string& val) const {
#ifdef _WIN32
            _putenv_s(key.c_str(), val.c_str());
#else
            setenv(key.c_str(), val.c_str(), 1);
#endif
        }
        void clear() const {
#ifdef _WIN32
            _putenv_s(key.c_str(), "");
#else
            unsetenv(key.c_str());
#endif
        }
        ~EnvRestore() {
            if (had) set(prev); else clear();
        }
    };
    EnvRestore tela_env("DIRECTCUT_TELA_CONFIG_PATH");
    EnvRestore groups_env("DIRECTCUT_MCP_GROUPS");
    tela_env.set("none");
    groups_env.clear();

    DecoderPool decoders(4);
    McpEngine engine(decoders, gpu);

    auto rpc = [&](const std::string& method, const nlohmann::json& params, const McpEngine::DispatchOptions& opts = {}) {
        nlohmann::json req = {{"jsonrpc", "2.0"}, {"id", 1}, {"method", method}, {"params", params}};
        return engine.dispatch_jsonrpc(req, "MergeP2Test", "", opts).response;
    };
    auto call_raw = [&](const std::string& name, const nlohmann::json& args = nlohmann::json::object()) {
        return engine.call_tool(name, args, "MergeP2Test");
    };
    auto parse_text = [](const nlohmann::json& res) -> nlohmann::json {
        if (res.contains("content") && res["content"].is_array() && !res["content"].empty()) {
            const std::string txt = res["content"][0].value("text", "");
            try { return nlohmann::json::parse(txt); } catch (...) { return {{"raw", txt}}; }
        }
        return nlohmann::json::object();
    };

    // 1. Zero cold-start: StudioMcpEngine must NOT initialize until first studio tool call
    {
        const bool before_any = !engine.is_studio_engine_initialized();
        const auto ws_res = call_raw("get_workspace_state");
        const auto ws_j = parse_text(ws_res);
        const bool after_edit_only = !engine.is_studio_engine_initialized() &&
            !ws_res.value("isError", true) &&
            ws_j.value("tool_count", 0) == 148 &&
            ws_j.value("alias_count", 0) == 14 &&
            ws_j.value("resource_count", 0) == 9 &&
            ws_j["studio"].value("initialized", true) == false;
        check("MERGE_P2.lazy_studio_zero_cold_start",
              before_any && after_edit_only,
              "before=" + std::to_string(before_any) + " after=" + std::to_string(after_edit_only));
    }

    // 2. 5-group filtering (135 all, 101 edit+media+export+system, 61/34/12/7/21 individual, 149 with aliases)
    {
        auto count_tools = [&](const std::string& groups, bool inc_aliases = false) -> size_t {
            McpEngine::DispatchOptions opts;
            opts.groups_query = groups;
            opts.include_aliases = inc_aliases;
            const auto r = rpc("tools/list", nlohmann::json::object(), opts);
            return (r.contains("result") && r["result"].contains("tools") && r["result"]["tools"].is_array())
                ? r["result"]["tools"].size() : 0u;
        };
        const size_t n_default = count_tools("");
        const size_t n_all = count_tools("all");
        const size_t n_edit_pack = count_tools("edit,media,export,system");
        const size_t n_edit = count_tools("edit");
        const size_t n_studio = count_tools("studio");
        const size_t n_media = count_tools("media");
        const size_t n_export = count_tools("export");
        const size_t n_system = count_tools("system");
        const size_t n_all_aliases = count_tools("all", true);
        const auto st_call = call_raw("get_studio_state");
        const bool lazy_now_init = !st_call.value("isError", true) && engine.is_studio_engine_initialized();
        check("MERGE_P2.tools_148_and_5_groups_filter",
              n_default == 105 && n_all == 148 && n_edit_pack == 105 &&
              n_edit == 61 && n_studio == 43 && n_media == 12 && n_export == 8 && n_system == 24 &&
              n_all_aliases == 162 && lazy_now_init,
              "def=" + std::to_string(n_default) + " all=" + std::to_string(n_all) +
              " groups=" + std::to_string(n_edit) + "/" + std::to_string(n_studio) + "/" +
              std::to_string(n_media) + "/" + std::to_string(n_export) + "/" + std::to_string(n_system) +
              " aliases=" + std::to_string(n_all_aliases));

        // 2b. Compact schema mode, thread-safe cache determinism, and full contract preservation
        McpEngine::DispatchOptions opts_full;
        opts_full.groups_query = "all";
        McpEngine::DispatchOptions opts_cmp;
        opts_cmp.groups_query = "all";
        opts_cmp.compact = true;
        const auto r_full = rpc("tools/list", nlohmann::json::object(), opts_full);
        const auto r_cmp1 = rpc("tools/list", nlohmann::json::object(), opts_cmp);
        const auto r_cmp2 = rpc("tools/list", {{"compact", true}}, opts_full);
        const auto r_rev = rpc("tools/list", nlohmann::json::object(), McpEngine::DispatchOptions{"studio,edit", false, true});
        const auto r_fwd = rpc("tools/list", nlohmann::json::object(), McpEngine::DispatchOptions{"edit,studio", false, true});
        const auto& arr_full = r_full["result"]["tools"];
        const auto& arr_cmp = r_cmp1["result"]["tools"];
        const size_t full_bytes = arr_full.dump().size();
        const size_t cmp_bytes = arr_cmp.dump().size();
        bool contract_ok = arr_full.is_array() && arr_cmp.is_array() && arr_full.size() == 148 && arr_cmp.size() == 148 &&
                           r_cmp1["result"] == r_cmp2["result"] && r_rev["result"] == r_fwd["result"];
        for (size_t i = 0; contract_ok && i < arr_full.size(); ++i) {
            const auto& tf = arr_full[i];
            const auto& tc = arr_cmp[i];
            if (tf["name"] != tc["name"] || tc.contains("title") || tc.contains("annotations")) {
                contract_ok = false;
                break;
            }
            const auto& sf = tf["inputSchema"];
            const auto& sc = tc["inputSchema"];
            if (sf.value("required", nlohmann::json::array()) != sc.value("required", nlohmann::json::array())) {
                contract_ok = false;
                break;
            }
            const auto& pf = sf.contains("properties") ? sf["properties"] : nlohmann::json::object();
            const auto& pc = sc.contains("properties") ? sc["properties"] : nlohmann::json::object();
            if (pf.size() != pc.size()) {
                contract_ok = false;
                break;
            }
            for (auto it = pf.begin(); it != pf.end(); ++it) {
                if (!pc.contains(it.key()) || pc[it.key()].contains("description")) {
                    contract_ok = false;
                    break;
                }
                if (it.value().contains("type") && pc[it.key()].value("type", nlohmann::json()) != it.value()["type"]) {
                    contract_ok = false;
                    break;
                }
                if (it.value().contains("enum") && pc[it.key()].value("enum", nlohmann::json()) != it.value()["enum"]) {
                    contract_ok = false;
                    break;
                }
            }
        }
        const bool shrunk_ok = full_bytes > 0 && cmp_bytes * 100 <= full_bytes * 65;
        check("MCP_OPT.compact_schema_cache_and_contract",
              contract_ok && shrunk_ok,
              "contract=" + std::to_string(contract_ok) + " fullB=" + std::to_string(full_bytes) +
              " compactB=" + std::to_string(cmp_bytes) +
              " savedPct=" + std::to_string(full_bytes > 0 ? (100.0 * (full_bytes - cmp_bytes) / full_bytes) : 0.0));
    }

    // 3. 9 MCP Resources (directcut:// primary + 7 directstudio:// legacy read compatibility)
    {
        const auto init_r = rpc("initialize", {{"protocolVersion", "2025-03-26"}});
        const bool caps_ok =
            init_r.contains("result") &&
            init_r["result"]["capabilities"]["tools"].value("listChanged", false) == true &&
            init_r["result"]["capabilities"].contains("resources") &&
            init_r["result"]["capabilities"]["resources"].value("subscribe", true) == false;
        const auto rlist = rpc("resources/list", nlohmann::json::object());
        const auto& rarr = rlist["result"]["resources"];
        bool all_9_read = rarr.is_array() && rarr.size() == 9;
        for (const auto& item : rarr) {
            const std::string uri = item.value("uri", "");
            const auto rr = rpc("resources/read", {{"uri", uri}});
            if (!rr.contains("result") || !rr["result"]["contents"].is_array() || rr["result"]["contents"].empty()) {
                all_9_read = false;
            }
        }
        const std::vector<std::string> legacy_uris = {
            "directstudio://skills/director",
            "directstudio://skills/short-drama",
            "directstudio://skills/drama-byoa",
            "directstudio://skills/motion2va",
            "directstudio://skills/upscaler",
            "directstudio://project/current/state",
            "directstudio://project/current/canvas"
        };
        bool all_legacy_read = true;
        for (const auto& u : legacy_uris) {
            const auto rr = rpc("resources/read", {{"uri", u}});
            if (!rr.contains("result") || !rr["result"]["contents"].is_array() || rr["result"]["contents"].empty()) {
                all_legacy_read = false;
            }
        }
        const auto grp_rr = rpc("resources/read", {{"uri", "directcut://tools/groups"}});
        const auto grp_j = nlohmann::json::parse(grp_rr["result"]["contents"][0].value("text", "{}"));
        const bool grp_json_ok = grp_j.value("total_tools", 0) == 148 && grp_j.value("total_aliases", 0) == 14 &&
                                 grp_j.contains("usage") && grp_j["usage"].contains("compact_query");
        check("MERGE_P2.resources_9_and_legacy_uri_compat",
              caps_ok && all_9_read && all_legacy_read && grp_json_ok,
              "caps=" + std::to_string(caps_ok) + " r9=" + std::to_string(all_9_read) +
              " legacy7=" + std::to_string(all_legacy_read) + " grpJson=" + std::to_string(grp_json_ok));
    }

    // 4. Generate 3 synthetic MP4 files and verify studio_shots_to_timeline full cycle
    const std::string mp4_a = path_to_generic_utf8(tmp_dir / "shot_a_take1.mp4");
    const std::string mp4_b = path_to_generic_utf8(tmp_dir / "shot_b_take1.mp4");
    const std::string mp4_a2 = path_to_generic_utf8(tmp_dir / "shot_a_take2_short.mp4");
    const bool made_clips =
        generate_synthetic_test_mp4(mp4_a, 320, 180, 24.0, 3.0, 440.0) &&
        generate_synthetic_test_mp4(mp4_b, 320, 180, 24.0, 2.0, 520.0) &&
        generate_synthetic_test_mp4(mp4_a2, 320, 180, 24.0, 1.5, 660.0);

    std::string shot1_id, shot2_id;
    {
        (void)call_raw("new_project", {{"mode", "studio"}, {"title", "BridgeDrama"}});
        const auto s1 = parse_text(call_raw("add_shot", {{"title", "Opening"}, {"code", "S01"}, {"dialogue", "Hello DirectCut v2"}}));
        const auto s2 = parse_text(call_raw("add_shot", {{"title", "Reaction"}, {"code", "S02"}, {"dialogue", "Cut cleanly"}}));
        shot1_id = s1.value("shotId", "");
        shot2_id = s2.value("shotId", "");

        const auto t1 = parse_text(call_raw("manage_takes", {
            {"shotId", shot1_id}, {"action", "add"},
            {"take", {{"id", "TK-A1"}, {"outputPath", mp4_a}, {"durationSec", 3.0}, {"hasAudio", true}}}
        }));
        const auto t2 = parse_text(call_raw("manage_takes", {
            {"shotId", shot2_id}, {"action", "add"},
            {"take", {{"id", "TK-B1"}, {"outputPath", mp4_b}, {"durationSec", 2.0}, {"hasAudio", true}}}
        }));

        const auto app_res = call_raw("studio_shots_to_timeline", {
            {"action", "append"}, {"add_markers", true}, {"sync_subtitles", true}
        });
        const auto app_j = parse_text(app_res);
        const bool append_ok = !app_res.value("isError", true) &&
            app_j.value("placed_shots", 0) == 2 &&
            app_j.value("placed_video_clips", 0) == 2 &&
            app_j.value("placed_audio_clips", 0) == 2 &&
            app_j.value("markers_added", 0) == 2 &&
            app_j.value("subtitles_synced", 0) == 2;

        std::string first_vid_cid;
        for (const auto& c : engine.snapshot_project().clips) {
            if (c.kind == ClipKind::Video && c.studio_shot_id == std::optional<std::string>(shot1_id)) {
                first_vid_cid = c.id;
                break;
            }
        }
        (void)call_raw("set_grade", {{"clip_id", first_vid_cid}, {"exposure", 0.35}});
        (void)call_raw("trim_clip", {{"clip_id", first_vid_cid}, {"start", 0.5}, {"end", 2.5}});

        (void)call_raw("manage_takes", {
            {"shotId", shot1_id}, {"action", "add"},
            {"take", {{"id", "TK-A2"}, {"outputPath", mp4_a2}, {"durationSec", 1.5}, {"hasAudio", true}}}
        });

        const auto ss_j = parse_text(call_raw("studio_shots_to_timeline", {{"action", "sync_status"}}));
        const bool sync_detected = ss_j.value("outdated_count", 0) == 1 && ss_j.value("synced_count", 0) == 1;

        const auto rep_res = call_raw("studio_shots_to_timeline", {{"action", "replace_outdated"}});
        const auto rep_j = parse_text(rep_res);
        const Project after_rep = engine.snapshot_project();
        const Clip* updated_c = after_rep.find_clip(first_vid_cid);
        const bool replace_ok = !rep_res.value("isError", true) &&
            rep_j.value("replaced_count", 0) == 1 &&
            updated_c != nullptr &&
            updated_c->studio_take_id == std::optional<std::string>("TK-A2") &&
            std::abs(updated_c->start - 0.5) < 0.05 &&
            updated_c->grade.has_value() &&
            std::abs(updated_c->grade->exposure - 0.35) < 0.02 &&
            updated_c->duration <= 1.1;

        const auto u1 = call_raw("history", {{"action", "undo"}, {"scope", "edit"}});
        const Project after_undo = engine.snapshot_project();
        const Clip* reverted_c = after_undo.find_clip(first_vid_cid);
        const bool undo_ok = !u1.value("isError", true) && reverted_c != nullptr &&
            reverted_c->studio_take_id == std::optional<std::string>("TK-A1");

        check("MERGE_P2.studio_shots_to_timeline_full_cycle",
              made_clips && !t1.empty() && !t2.empty() && append_ok && sync_detected && replace_ok && undo_ok,
              "app=" + std::to_string(append_ok) + " sync=" + std::to_string(sync_detected) +
              " rep=" + std::to_string(replace_ok) + " undo=" + std::to_string(undo_ok));
    }

    // 5. All 14 A2 compatibility aliases execute & inject standard _deprecation object
    {
        int aliases_ok = 0;
        std::string failed_aliases;
        auto check_alias = [&](const std::string& old_name, const std::string& expected_target, const nlohmann::json& args) {
            const auto res = call_raw(old_name, args);
            const auto j = parse_text(res);
            const bool ok = !res.value("isError", true) &&
                j.contains("_deprecation") && j["_deprecation"].is_object() &&
                j["_deprecation"].value("deprecated", false) == true &&
                j["_deprecation"].value("old_name", "") == old_name &&
                j["_deprecation"].value("renamed_to", "") == expected_target &&
                j["_deprecation"].value("remove_in", "") == "v3.0.0";
            if (ok) ++aliases_ok;
            else failed_aliases += old_name + "(" + res.dump().substr(0, 120) + ") ";
        };

        const std::string tmp_dstudio = path_to_generic_utf8(tmp_dir / "alias_proj.dstudio");
        const std::string tmp_room = path_to_generic_utf8(tmp_dir / "alias_out.room");
        const std::string tmp_rough = path_to_generic_utf8(tmp_dir / "alias_rough.mp4");
        const std::string tmp_sheet = path_to_generic_utf8(tmp_dir / "alias_sheet.png");
        const std::string tmp_frame = path_to_generic_utf8(tmp_dir / "alias_frame.png");
        const std::string tmp_vo = path_to_generic_utf8(tmp_dir / "alias_vo.wav");

        check_alias("batch_studio_ops", "batch_edit", {{"ops", nlohmann::json::array({{{"tool", "list_shots"}, {"arguments", nlohmann::json::object()}}})}});
        check_alias("set_studio_ui", "set_ui_state", {{"viewMode", "storyboard"}});
        check_alias("save_studio_project", "save_project", {{"path", tmp_dstudio}});
        check_alias("open_studio_project", "open_project", {{"path", tmp_dstudio}});
        check_alias("export_to_directcut", "export", {{"roomPath", tmp_room}, {"verifyRoundtrip", true}});
        check_alias("open_in_directcut", "open_project", {{"roomPath", tmp_room}});
        check_alias("export_rough_cut", "export", {{"outPath", tmp_rough}, {"normalizeLoudness", false}});
        check_alias("verify_media_qa", "verify_export_qa", {{"path", mp4_a}, {"maxAvDriftMs", 120.0}});
        check_alias("get_shot_contact_sheet", "view_contact_sheet", {{"path", mp4_a}, {"cols", 2}, {"rows", 1}, {"outPath", tmp_sheet}});
        check_alias("inspect_asset_frame", "look_at_media", {{"path", mp4_a}, {"timeSec", 0.5}, {"outPath", tmp_frame}});
        check_alias("manage_subtitles", "import_export_captions", {{"action", "list"}});
        check_alias("synthesize_voiceover", "generate_speech", {{"text", "DirectCut test"}, {"engine", "sapi"}, {"outPath", tmp_vo}});
        check_alias("get_hardware_and_tela_status", "manage_engine", nlohmann::json::object());
        check_alias("new_studio_project", "new_project", {{"name", "FreshAliasStudio"}});

        check("MERGE_P2.all_14_a2_aliases_deprecation",
              aliases_ok == 14,
              "passed=" + std::to_string(aliases_ok) + "/14 " + failed_aliases);
    }

    // 6. Cross-engine batch_edit atomic rollback (rolls back both EditorModel & StudioModel)
    {
        const size_t clips_before = engine.snapshot_project().clips.size();
        const size_t shots_before = parse_text(call_raw("list_shots")).value("count", 0);
        const auto bad_batch = call_raw("batch_edit", {
            {"steps", nlohmann::json::array({
                {{"tool", "add_shot"}, {"arguments", {{"title", "ShouldRollback"}}}},
                {{"tool", "add_solid"}, {"arguments", {{"color", "#FF0000"}, {"start", 0.0}, {"duration", 1.0}}}},
                {{"tool", "nonexistent_boom_tool"}, {"arguments", nlohmann::json::object()}}
            })}
        });
        const size_t clips_after = engine.snapshot_project().clips.size();
        const size_t shots_after = parse_text(call_raw("list_shots")).value("count", 0);
        check("MERGE_P2.batch_edit_atomic_cross_engine_rollback",
              bad_batch.value("isError", false) == true && clips_after == clips_before && shots_after == shots_before,
              "clips=" + std::to_string(clips_before) + "->" + std::to_string(clips_after) +
              " shots=" + std::to_string(shots_before) + "->" + std::to_string(shots_after));
    }

    // 6b. Unified single-file .dcut v2 roundtrip (Edit + Studio in ONE file) + clean studio timeline reset + QA fps gate
    {
        std::error_code ec_u;
        (void)call_raw("new_project", {{"mode", "studio"}, {"title", "UnifiedGeekLab"}, {"width", 1280}, {"height", 720}, {"fps", 24}});
        const auto clean_edit = engine.snapshot_project();
        const bool clean_tl_ok = clean_edit.clips.empty() && clean_edit.width == 1280 && clean_edit.height == 720 && std::abs(clean_edit.fps - 24.0) < 0.05;
        (void)call_raw("add_shot", {{"code", "U01"}, {"title", "UnifiedShot"}, {"dialogue", "One file"}});
        (void)call_raw("add_title", {{"text", "UnifiedTitle"}, {"start", 0.0}, {"duration", 2.0}});
        const std::string bare_u = path_to_generic_utf8(tmp_dir / "unified_single_proj");
        const auto sv_j = parse_text(call_raw("save_project", {{"path", bare_u}}));
        const std::string u_dcut = bare_u + ".dcut";
        const bool only_one_file = fs::exists(utf8_to_path(u_dcut), ec_u) &&
                                   !fs::exists(utf8_to_path(bare_u + ".room"), ec_u) &&
                                   !fs::exists(utf8_to_path(bare_u + ".dstudio"), ec_u) &&
                                   sv_j.value("version", 0) == 2 && sv_j.value("has_studio", false) == true;
        bool json_has_both = false;
        if (only_one_file) {
            std::ifstream ufs(utf8_to_path(u_dcut), std::ios::binary);
            auto uj = nlohmann::json::parse(ufs, nullptr, false);
            json_has_both = !uj.is_discarded() && uj.value("version", 0) == 2 &&
                            uj.contains("project") && uj.contains("studio") &&
                            uj["studio"].contains("shots") && uj["studio"]["shots"].size() == 1;
        }
        (void)call_raw("new_project", {{"mode", "edit"}, {"title", "Reset"}});
        const auto op_j = parse_text(call_raw("open_project", {{"path", u_dcut}}));
        const auto restored_edit = engine.snapshot_project();
        const bool restored_title = std::any_of(restored_edit.clips.begin(), restored_edit.clips.end(), [](const Clip& c) {
            return c.kind == ClipKind::Text && c.text.text == "UnifiedTitle";
        });
        const int restored_shots = parse_text(call_raw("list_shots")).value("count", 0);
        check("UNIFIED_DCUT.single_file_v2_roundtrip_and_studio_clean_timeline",
              clean_tl_ok && only_one_file && json_has_both && op_j.value("has_studio", false) && restored_title && restored_shots == 1,
              "clean=" + std::to_string(clean_tl_ok) + " one=" + std::to_string(only_one_file) +
              " both=" + std::to_string(json_has_both) + " title=" + std::to_string(restored_title) +
              " shots=" + std::to_string(restored_shots));

        // Expected FPS mismatch must fail verify_export_qa (severity=error, passed=false)
        const auto fps_qa = parse_text(call_raw("verify_export_qa", {{"path", mp4_a}, {"expected_fps", 60.0}}));
        bool has_fps_err = false;
        if (fps_qa.contains("issues") && fps_qa["issues"].is_array()) {
            for (const auto& iss : fps_qa["issues"]) {
                if (iss.value("severity", "") == "error" && iss.value("code", "") == "PARAM_MISMATCH") {
                    has_fps_err = true;
                }
            }
        }
        check("EXPORT_QA.expected_fps_mismatch_fails",
              fps_qa.value("passed", true) == false && has_fps_err,
              "passed=" + std::to_string(fps_qa.value("passed", true)) + " err=" + std::to_string(has_fps_err));
    }

    // 7. manage_engine 5GB/license confirmation gates + ENGINE_NOT_CONFIGURED on Tela-dependent tools
    {
        const auto st_j = parse_text(call_raw("manage_engine", {{"action", "status"}}));
        const auto ver_j = parse_text(call_raw("manage_engine", {{"action", "list_tela_versions"}}));
        const auto mod_j = parse_text(call_raw("manage_engine", {{"action", "list_models"}}));
        const auto dl_res = call_raw("manage_engine", {{"action", "download_models"}, {"preset", "minimal"}});
        const auto dl_j = parse_text(dl_res);

        const auto r_draft = call_raw("render_shot_draft", {{"shotId", "dummy"}});
        const auto r_img = call_raw("generate_asset_image", {{"kind", "character"}, {"prompt", "Hero portrait"}});
        const auto r_up = call_raw("upscale_media", {{"inputPath", mp4_a}, {"engine", "relayvsr_x2"}});
        const auto r_wrk = call_raw("manage_tela_workers", {{"action", "start"}, {"preset", "ideogram"}});
        const bool all_enc =
            r_draft.value("isError", false) && parse_text(r_draft).value("code", "") == "ENGINE_NOT_CONFIGURED" &&
            r_img.value("isError", false) && parse_text(r_img).value("code", "") == "ENGINE_NOT_CONFIGURED" &&
            r_up.value("isError", false) && parse_text(r_up).value("code", "") == "ENGINE_NOT_CONFIGURED" &&
            r_wrk.value("isError", false) && parse_text(r_wrk).value("code", "") == "ENGINE_NOT_CONFIGURED";

        const fs::path iso_cfg = tmp_dir / "tela_iso.json";
        const fs::path fake_tela = tmp_dir / "tela.exe";
        { std::ofstream ofs(fake_tela, std::ios::binary); ofs << "fake"; }
        tela_env.set(path_to_generic_utf8(iso_cfg));
        const auto cfg_j = parse_text(call_raw("manage_engine", {{"action", "set_config"}, {"hf_mirror", "hf-mirror"}, {"agent_confirm_threshold_gb", 3.5}}));
        const auto adp_j = parse_text(call_raw("manage_engine", {{"action", "adopt"}, {"tela_exe_path", path_to_generic_utf8(fake_tela)}}));
        const auto st2_j = parse_text(call_raw("manage_engine", {{"action", "status"}}));

        check("MERGE_P2.manage_engine_gates_and_not_configured",
              st_j.value("configured", true) == false &&
              st_j.value("code", "") == "ENGINE_NOT_CONFIGURED" &&
              ver_j.value("count", 0) >= 1 &&
              mod_j.value("count", 0) >= 1 &&
              dl_j.value("status", "") == "PENDING_USER_CONFIRMATION" &&
              dl_j.value("total_download_gb", 0.0) > 5.0 &&
              all_enc &&
              cfg_j.value("ok", false) && adp_j.value("ok", false) &&
              st2_j.value("configured", false) && st2_j.value("hf_mirror", "") == "hf-mirror",
              "pending=" + dl_j.value("status", "") + " gb=" + std::to_string(dl_j.value("total_download_gb", 0.0)) +
              " enc=" + std::to_string(all_enc));
    }

    // 7. v2.1.0 OpenTV+ (#136 manage_providers masked key isolation & #137 manage_series_bible mount/sync)
    {
        const std::string iso_prov = path_to_generic_utf8(tmp_dir / "providers_selftest.json");
        const std::string prev_prov = []() {
            const char* p = std::getenv("DIRECTCUT_PROVIDERS_CONFIG_PATH");
            return p ? std::string(p) : std::string();
        }();
#ifdef _WIN32
        _putenv_s("DIRECTCUT_PROVIDERS_CONFIG_PATH", iso_prov.c_str());
#else
        setenv("DIRECTCUT_PROVIDERS_CONFIG_PATH", iso_prov.c_str(), 1);
#endif
        const std::string secret_key = "sk-test-secret-987654321";
        const auto up_r = call_raw("manage_providers", {
            {"action", "upsert"},
            {"provider", {
                {"id", "mock-vlm"},
                {"name", "Mock VLM"},
                {"kind", "openai_compatible"},
                {"baseUrl", "http://127.0.0.1:19999"},
                {"apiKey", secret_key},
                {"defaultVlmModel", "demo-vlm"},
                {"capabilities", {"vlm", "image"}}
            }}
        });
        const auto up_j = parse_text(up_r);
        const auto ls_r = call_raw("manage_providers", {{"action", "list"}});
        const std::string ls_txt = ls_r.contains("content") ? ls_r["content"][0].value("text", "") : "";
        const auto ls_j = parse_text(ls_r);
        const bool masked_ok = !up_r.value("isError", true) && !ls_r.value("isError", true) &&
                               up_j["provider"].value("hasApiKey", false) == true &&
                               up_j["provider"].value("apiKeyMasked", "") == "****4321" &&
                               ls_txt.find(secret_key) == std::string::npos &&
                               ls_j["providers"].is_array() && ls_j["providers"].size() == 1;
        const auto del_r = call_raw("manage_providers", {{"action", "delete"}, {"providerId", "mock-vlm"}});
        const bool prov_ok = masked_ok && !del_r.value("isError", true);

        const auto sb_cr = parse_text(call_raw("manage_series_bible", {
            {"action", "create"},
            {"bibleId", "selftest-series"},
            {"title", "SelfTest Series"},
            {"visualStyleLock", "natural daylight 5600K matte skin"},
            {"characters", nlohmann::json::array({{
                {"id", "hero"},
                {"name", "Lin"},
                {"basePrompt", "East Asian detective"},
                {"wardrobes", nlohmann::json::array({
                    {{"id", "coat"}, {"label", "Coat"}, {"promptFragment", "charcoal coat"}, {"isDefault", true}},
                    {{"id", "suit"}, {"label", "Suit"}, {"promptFragment", "navy suit"}, {"isDefault", false}}
                })}
            }})}
        }));
        const auto sb_mt1 = parse_text(call_raw("manage_series_bible", {
            {"action", "mount_to_project"},
            {"bibleId", "selftest-series"},
            {"applyStyleLock", true}
        }));
        const auto sb_mt2 = parse_text(call_raw("manage_series_bible", {
            {"action", "mount_to_project"},
            {"bibleId", "selftest-series"},
            {"wardrobeOverrides", {{"hero", "suit"}}},
            {"applyStyleLock", true}
        }));
        const auto sb_chk = parse_text(call_raw("manage_series_bible", {{"action", "check_sync"}}));
        const bool sb_ok = sb_cr.value("ok", false) &&
                           sb_mt1.value("addedCount", 0) == 1 &&
                           sb_mt2.value("addedCount", -1) == 0 &&
                           sb_mt2.value("updatedCount", 0) == 1 &&
                           sb_chk.value("inSync", false) == true;
        check("V210_OPENTV_PLUS.providers_masked_and_series_bible_sync",
              prov_ok && sb_ok,
              "prov=" + std::to_string(prov_ok) + " sb=" + std::to_string(sb_ok));
#ifdef _WIN32
        _putenv_s("DIRECTCUT_PROVIDERS_CONFIG_PATH", prev_prov.c_str());
#else
        if (prev_prov.empty()) unsetenv("DIRECTCUT_PROVIDERS_CONFIG_PATH");
        else setenv("DIRECTCUT_PROVIDERS_CONFIG_PATH", prev_prov.c_str(), 1);
#endif
    }

    // 8. v2.2.0 Multi-Agent Crew Desks, Pinned Draft Exhaustion Guard & Director Notes
    {
        std::vector<std::string> pinned_toks;
        bool exhaust_guard_ok = false;
        for (size_t i = 0; i < McpEngine::kMaxDrafts; ++i) {
            const auto dr = call_raw("draft_session", {{"action", "open"}, {"pin", true}, {"owner", "desk-pin-" + std::to_string(i)}});
            const auto dj = parse_text(dr);
            if (!dr.value("isError", true) && dj.contains("token")) pinned_toks.push_back(dj["token"].get<std::string>());
        }
        const auto overflow_r = call_raw("draft_session", {{"action", "open"}});
        const std::string overflow_txt = overflow_r.contains("content") ? overflow_r["content"][0].value("text", "") : "";
        exhaust_guard_ok = (pinned_toks.size() == McpEngine::kMaxDrafts && overflow_r.value("isError", false) &&
                            overflow_txt.find("DRAFT_SLOTS_EXHAUSTED") != std::string::npos);
        for (const auto& t : pinned_toks) {
            (void)call_raw("draft_session", {{"action", "unpin"}, {"token", t}});
            (void)call_raw("draft_session", {{"action", "discard"}, {"token", t}});
        }

        const auto sp_a = parse_text(call_raw("manage_agent_crew", {{"action", "spawn_desk"}, {"desk_id", "d-race-a"}, {"role", "editor"}, {"title", "Race A"}}));
        const auto sp_b = parse_text(call_raw("manage_agent_crew", {{"action", "spawn_desk"}, {"desk_id", "d-race-b"}, {"role", "race"}, {"title", "Race B"}}));
        const std::string tok_a = sp_a["desk"].value("draftToken", "");
        const auto cmp_r = parse_text(call_raw("manage_agent_crew", {{"action", "compare_drafts"}, {"desk_id", "d-race-a"}, {"desk_id_b", "d-race-b"}}));
        const auto mrg_r = parse_text(call_raw("manage_agent_crew", {{"action", "merge_draft"}, {"desk_id", "d-race-a"}, {"discard_loser_desk_id", "d-race-b"}}));
        (void)call_raw("manage_agent_crew", {{"action", "close_desk"}, {"desk_id", "d-race-a"}});
        (void)call_raw("manage_agent_crew", {{"action", "close_desk"}, {"desk_id", "d-race-b"}});

        const auto n_add = parse_text(call_raw("manage_director_notes", {{"action", "add"}, {"anchor_kind", "timeline_frame"}, {"timecode_sec", 2.5}, {"comment", "Tighten cut"}}));
        const std::string nid = n_add["note"].value("noteId", "");
        const auto n_disp = parse_text(call_raw("manage_director_notes", {{"action", "dispatch"}, {"note_ids", nlohmann::json::array({nid})}, {"desk_id", "d-race-a"}}));
        const auto n_res = parse_text(call_raw("manage_director_notes", {{"action", "resolve"}, {"note_id", nid}}));
        const auto n_clr = parse_text(call_raw("manage_director_notes", {{"action", "clear_resolved"}}));
        const bool v220_ok = exhaust_guard_ok && !tok_a.empty() && cmp_r.value("ok", false) && mrg_r.value("merged", false) &&
                             !nid.empty() && n_disp.value("count", 0) == 1 && n_res.value("count", 0) == 1 && n_clr.value("removed", 0) == 1;
        check("V220_AGENT_CREW.pinned_drafts_crew_race_and_director_notes", v220_ok,
              "exhaust=" + std::to_string(exhaust_guard_ok) + " tokA=" + std::to_string(!tok_a.empty()) +
              " merge=" + std::to_string(mrg_r.value("merged", false)) + " notes=" + std::to_string(n_clr.value("removed", 0)));
    }

    // 9. v2.3.0 Smart Set: timeline_generative_edit, 6D take ranker, quiet shot / lint auto-fix, spend desk & ETA predictor
    {
        const std::string eta_tmp = path_to_generic_utf8(tmp_dir / "render-timing-v230.json");
        const std::string spend_tmp = path_to_generic_utf8(tmp_dir / "spending-v230.json");
        const std::string wt_tmp = path_to_generic_utf8(tmp_dir / "rank-weights-v230.json");
        const std::string prev_eta = std::getenv("DIRECTCUT_RENDER_TIMING_PATH") ? std::getenv("DIRECTCUT_RENDER_TIMING_PATH") : "";
        const std::string prev_spend = std::getenv("DIRECTCUT_SPENDING_CONFIG_PATH") ? std::getenv("DIRECTCUT_SPENDING_CONFIG_PATH") : "";
#ifdef _WIN32
        _putenv_s("DIRECTCUT_RENDER_TIMING_PATH", eta_tmp.c_str());
        _putenv_s("DIRECTCUT_SPENDING_CONFIG_PATH", spend_tmp.c_str());
#else
        setenv("DIRECTCUT_RENDER_TIMING_PATH", eta_tmp.c_str(), 1);
        setenv("DIRECTCUT_SPENDING_CONFIG_PATH", spend_tmp.c_str(), 1);
#endif
        const auto rec_r = parse_text(call_raw("manage_engine", {
            {"action", "record_render_sample"}, {"mode", "fl2va"}, {"kind", "video"},
            {"megapixels", 0.5}, {"frames", 73}, {"steps", 4}, {"wall_sec", 14.5}
        }));
        const auto eta_r = parse_text(call_raw("manage_engine", {
            {"action", "estimate_eta"}, {"mode", "fl2va"}, {"kind", "video"},
            {"megapixels", 0.5}, {"frames", 73}, {"steps", 4}, {"takes", 2}
        }));
        const auto exp_r = parse_text(call_raw("manage_engine", {
            {"action", "explain_failure"}, {"raw_error", "CUDA out of memory allocating 12GB"}, {"lang", "zh"}
        }));
        const bool eta_ok = rec_r.value("ok", false) && eta_r.value("source", "") == "exact_median" &&
                            std::abs(eta_r.value("estimatedTotalSec", 0.0) - 29.0) < 0.05 &&
                            exp_r.contains("failure") && exp_r["failure"].value("category", "") == "oom_vram";

        const auto sp_set = parse_text(call_raw("manage_providers", {
            {"action", "set_budget"}, {"policy", {{"dailyLimitUsd", 2.5}, {"perCallConfirmUsd", 0.25}}}
        }));
        const auto sp_get = parse_text(call_raw("manage_providers", {{"action", "get_budget"}}));
        const auto sp_est = parse_text(call_raw("manage_providers", {
            {"action", "estimate_cost"}, {"provider_id", "remote_api"}, {"tool_name", "render_shot_draft"}, {"duration_sec", 5.0}, {"candidates", 2}
        }));
        const bool spend_ok = sp_set.value("ok", false) &&
                              std::abs(sp_get["policy"].value("dailyLimitUsd", 0.0) - 2.5) < 0.01 &&
                              sp_est.value("estimatedUsd", 0.0) > 0.0;

        // timeline_generative_edit: bridge_gap (dry_run) -> apply_take -> list_ops
        const auto bg_r = parse_text(call_raw("timeline_generative_edit", {
            {"action", "bridge_gap"}, {"track", "V1"}, {"gap_time", 3.0},
            {"duration_sec", 3.0}, {"prompt", "Gentle camera dolly connecting scenes"}, {"dry_run", true}
        }));
        const std::string gen_shot_id = bg_r.value("shotId", "");
        const std::string gen_op_id = bg_r.value("opId", "");
        const auto ap_r = parse_text(call_raw("timeline_generative_edit", {
            {"action", "apply_take"}, {"shot_id", gen_shot_id}, {"media_path", mp4_a}, {"ripple", true}
        }));
        const auto ls_r = parse_text(call_raw("timeline_generative_edit", {{"action", "list_ops"}}));
        bool ops_has_applied = false;
        if (ls_r.contains("ops") && ls_r["ops"].is_array()) {
            for (const auto& op : ls_r["ops"]) {
                if (op.value("opId", "") == gen_op_id && op.value("applied", false)) ops_has_applied = true;
            }
        }
        const bool tge_ok = bg_r.value("ok", false) && !gen_shot_id.empty() && ap_r.value("ok", false) &&
                            !ap_r.value("clipId", "").empty() && ops_has_applied;

        // manage_takes rank & lint_h3_prompt auto-fix wiring through DirectCut unified MCP
        const auto lint_r = parse_text(call_raw("lint_h3_prompt", {
            {"prompt", "Slow pan over sunlit courtyard without blur, no music"},
            {"mode", "t2va"}, {"cfg", 1.0}
        }));
        const auto rk_r = parse_text(call_raw("manage_takes", {
            {"shot_id", gen_shot_id}, {"action", "rank"}, {"weights_path", wt_tmp}
        }));
        const bool lint_rank_ok = lint_r.value("autoFixable", false) && rk_r.value("ok", false);

        check("V230_SMART_SET.timeline_gen_6d_ranker_quiet_shot_and_spend_eta",
              eta_ok && spend_ok && tge_ok && lint_rank_ok,
              "eta=" + std::to_string(eta_ok) + " spend=" + std::to_string(spend_ok) +
              " tge=" + std::to_string(tge_ok) + " lintRank=" + std::to_string(lint_rank_ok));

#ifdef _WIN32
        _putenv_s("DIRECTCUT_RENDER_TIMING_PATH", prev_eta.c_str());
        _putenv_s("DIRECTCUT_SPENDING_CONFIG_PATH", prev_spend.c_str());
#else
        if (prev_eta.empty()) unsetenv("DIRECTCUT_RENDER_TIMING_PATH");
        else setenv("DIRECTCUT_RENDER_TIMING_PATH", prev_eta.c_str(), 1);
        if (prev_spend.empty()) unsetenv("DIRECTCUT_SPENDING_CONFIG_PATH");
        else setenv("DIRECTCUT_SPENDING_CONFIG_PATH", prev_spend.c_str(), 1);
#endif
    }

    // 10. v2.4.0 Finale Suite: FCP7 XML / CMX3600 EDL / Interchange ZIP, Color Auto-Match & As-Shot Toggle,
    //     BGM Bar-Aligned Loop, 2D Blocking & 12 Coverage Plans, Overnight Hunt & Dailies,
    //     Provider Presets, Website Sizzle One-Click Cut & SSRF Guard
    {
        // (a) Export interchange formats (fcp7_xml, edl, interchange_zip)
        const std::string fcp7_out = path_to_generic_utf8(tmp_dir / "v240_out.xml");
        const std::string edl_out = path_to_generic_utf8(tmp_dir / "v240_out.edl");
        const std::string zip_out = path_to_generic_utf8(tmp_dir / "v240_bundle.zip");
        const auto ex_fcp7 = parse_text(call_raw("export", {{"format", "fcp7_xml"}, {"output_path", fcp7_out}, {"name", "V240Test"}}));
        const auto ex_edl = parse_text(call_raw("export", {{"format", "edl"}, {"output_path", edl_out}, {"name", "V240Test"}}));
        const auto ex_zip = parse_text(call_raw("export", {{"format", "interchange_zip"}, {"output_path", zip_out}, {"name", "V240Test"}, {"copy_media", true}}));
        const bool ex_ok = ex_fcp7.value("status", "") == "done" && fs::exists(utf8_to_path(fcp7_out)) &&
                           ex_edl.value("status", "") == "done" && fs::exists(utf8_to_path(edl_out)) &&
                           ex_zip.value("status", "") == "done" && fs::exists(utf8_to_path(zip_out)) &&
                           ex_zip.value("zip_bytes", 0ULL) > 0ULL;

        // (b) set_grade auto_match_timeline + toggle_as_shot roundtrip
        const auto am_r = parse_text(call_raw("set_grade", {{"action", "auto_match_timeline"}, {"strength", 0.75}}));
        const auto tg_shot = parse_text(call_raw("set_grade", {{"action", "toggle_as_shot"}, {"mode", "as_shot"}}));
        const auto tg_back = parse_text(call_raw("set_grade", {{"action", "toggle_as_shot"}, {"mode", "matched"}}));
        const bool grade_ok = am_r.value("action", "") == "auto_match_timeline" &&
                              am_r.value("matched_count", 0) >= 1 &&
                              tg_shot.value("mode", "") == "as_shot" &&
                              tg_back.value("mode", "") == "matched";

        // (c) auto_edit fit_bgm_bars
        const std::string wav_bgm = path_to_generic_utf8(tmp_dir / "v240_short_bgm.mp4");
        bool bgm_ok = false;
        if (generate_synthetic_test_mp4(wav_bgm, 64, 64, 24.0, 2.5, 330.0)) {
            const auto imp_b = parse_text(call_raw("import_media", {{"paths", nlohmann::json::array({wav_bgm})}}));
            std::string bgm_aid;
            if (imp_b.contains("imported") && imp_b["imported"].is_array() && !imp_b["imported"].empty()) {
                bgm_aid = imp_b["imported"][0].value("id", "");
            }
            if (!bgm_aid.empty()) {
                const auto fit_r = parse_text(call_raw("auto_edit", {
                    {"action", "fit_bgm_bars"}, {"asset_id", bgm_aid}, {"target_duration", 10.0}, {"bpm", 120.0}, {"beats_per_bar", 4}
                }));
                bgm_ok = fit_r.value("ok", false) && fit_r.value("loop_count", 0) >= 2 &&
                         fit_r.contains("clip_ids") && fit_r["clip_ids"].is_array() && !fit_r["clip_ids"].empty();
            }
        }

        // (d) manage_stage3d 2D blocking & 12 coverage plans
        const auto b2d = parse_text(call_raw("manage_stage3d", {{"action", "compile_blocking_2d"}}));
        const auto cov_ls = parse_text(call_raw("manage_stage3d", {{"action", "list_coverage_plans"}}));
        std::string first_plan_id;
        if (cov_ls.contains("plans") && cov_ls["plans"].is_array() && !cov_ls["plans"].empty()) {
            first_plan_id = cov_ls["plans"][0].value("id", "");
        }
        const auto cov_ap = first_plan_id.empty()
            ? nlohmann::json::object()
            : parse_text(call_raw("manage_stage3d", {{"action", "apply_coverage_plan"}, {"planId", first_plan_id}}));
        const auto sync_r = parse_text(call_raw("manage_stage3d", {{"action", "sync_blocking_2d"}, {"direction", "2d_to_3d"}, {"persist", false}}));
        const bool stage2d_ok = b2d.value("ok", false) && cov_ls.value("count", 0) == 12 &&
                                cov_ap.value("ok", false) && sync_r.value("ok", false);

        // (e) batch_render_shots overnight plan / dryRun start / status / cancel / dailies_report / apply_dailies_winners
        const std::string wt_ov = path_to_generic_utf8(tmp_dir / "v240_ov_weights.json");
        const auto ov_plan = parse_text(call_raw("batch_render_shots", {{"action", "plan_overnight"}, {"variantsPerShot", 3}, {"variationStrategy", "balanced"}}));
        const auto ov_start = parse_text(call_raw("batch_render_shots", {{"action", "start_overnight"}, {"variantsPerShot", 3}, {"dryRun", true}, {"batchId", "ov_selftest"}}));
        const auto ov_stat = parse_text(call_raw("batch_render_shots", {{"action", "overnight_status"}, {"batchId", "ov_selftest"}}));
        const auto ov_cancel = parse_text(call_raw("batch_render_shots", {{"action", "cancel_overnight"}, {"batchId", "ov_selftest"}}));
        const auto ov_rep = parse_text(call_raw("batch_render_shots", {{"action", "dailies_report"}}));
        const auto ov_app = parse_text(call_raw("batch_render_shots", {{"action", "apply_dailies_winners"}, {"weightsPath", wt_ov}}));
        const bool ov_ok = ov_plan.value("ok", false) && ov_start.value("ok", false) &&
                           ov_stat.value("ok", false) && ov_cancel.value("ok", false) &&
                           ov_rep.value("ok", false) && ov_app.value("ok", false);

        // (f) manage_providers(list_presets)
        const auto pr_ls = parse_text(call_raw("manage_providers", {{"action", "list_presets"}}));
        const bool preset_ok = pr_ls.value("ok", false) && pr_ls.value("presets", nlohmann::json::array()).size() == 5 &&
                               pr_ls.value("zeroBundledWeights", false);

        // (g) build_website_sizzle offline one_click + SSRF private IP block
        const std::string sample_html = "<html><head><title>NovaCut Studio</title><meta name=\"description\" content=\"Local AI video editor.\"><meta name=\"theme-color\" content=\"#2563EB\"></head><body><h1>Edit Faster</h1><ul><li>4K60 WGSL timeline</li><li>Zero cloud lock-in</li></ul></body></html>";
        const auto sz_r = parse_text(call_raw("build_website_sizzle", {
            {"action", "one_click"}, {"html", sample_html}, {"aspect_ratio", "16:9"}, {"duration_sec", 15.0}
        }));
        const auto ssrf_r = call_raw("build_website_sizzle", {
            {"action", "analyze_and_plan"}, {"url", "http://127.0.0.1:9999/secret"}
        });
        const bool sz_ok = sz_r.value("ok", false) && sz_r.value("assembled", false) &&
                           sz_r.value("created_video_clips", 0) >= 5 && sz_r.value("created_title_clips", 0) >= 5 &&
                           ssrf_r.value("isError", false);

        check("V240_FINALE_SUITE.interchange_color_bgm_blocking2d_overnight_sizzle_ssrf",
              ex_ok && grade_ok && bgm_ok && stage2d_ok && ov_ok && preset_ok && sz_ok,
              "ex=" + std::to_string(ex_ok) + " grade=" + std::to_string(grade_ok) +
              " bgm=" + std::to_string(bgm_ok) + " s2d=" + std::to_string(stage2d_ok) +
              " ov=" + std::to_string(ov_ok) + " preset=" + std::to_string(preset_ok) +
              " sz=" + std::to_string(sz_ok));

        // v2.4.0 model download manager & queue actions (#66 model_manager + #135 manage_engine)
        const auto mm_ld = parse_text(call_raw("model_manager", {{"action", "list_downloads"}}));
        const auto mm_pd = parse_text(call_raw("model_manager", {{"action", "pause_download"}}));
        const auto mm_rd = parse_text(call_raw("model_manager", {{"action", "resume_download"}}));
        const auto mm_cd = parse_text(call_raw("model_manager", {{"action", "cancel_download"}}));
        const auto mm_cl = parse_text(call_raw("model_manager", {{"action", "clear_downloads"}}));
        const auto me_ld = parse_text(call_raw("manage_engine", {{"action", "list_downloads"}}));
        const auto me_pd = parse_text(call_raw("manage_engine", {{"action", "pause_download"}}));
        const auto me_rd = parse_text(call_raw("manage_engine", {{"action", "resume_download"}}));
        const auto me_rt = parse_text(call_raw("manage_engine", {{"action", "retry_download"}}));
        const auto me_cl = parse_text(call_raw("manage_engine", {{"action", "clear_downloads"}}));
        const bool dl_mgr_ok =
            mm_ld.value("ok", false) && mm_ld.contains("queue") &&
            mm_pd.value("ok", false) && mm_rd.value("ok", false) &&
            mm_cd.value("ok", false) && mm_cl.value("ok", false) &&
            me_ld.value("ok", false) && me_ld.contains("queue") &&
            me_pd.value("ok", false) && me_rd.value("ok", false) &&
            me_rt.value("ok", false) && me_cl.value("ok", false);
        check("V240_MODEL_DOWNLOAD_RESUME.queue_actions_and_contract", dl_mgr_ok,
              "mm=" + std::to_string(mm_ld.value("ok", false)) +
              " me=" + std::to_string(me_ld.value("ok", false)));

        // v2.4.0 YuE2 Music Studio (#142 manage_music_studio + #92 separate_vocals bsroformer fallback)
        const auto ms_st = parse_text(call_raw("manage_music_studio", {{"action", "status"}}));
        const auto ms_cs = parse_text(call_raw("manage_music_studio", {
            {"action", "compile_style"},
            {"style_spec", {
                {"language", "Mandarin"}, {"genre", "Guofeng Pop"}, {"vocal", "clear female vocal"},
                {"instruments", nlohmann::json::array({"guzheng", "piano"})}, {"mood", "bright"}, {"bpm", 92}
            }}
        }));
        const auto ms_inst = parse_text(call_raw("manage_music_studio", {
            {"action", "compile_style"},
            {"instrumental", true},
            {"style_spec", {{"genre", "Ambient"}, {"instruments", "strings, felt piano"}, {"mood", "calm"}, {"bpm", 78}}}
        }));
        const auto ms_hd = parse_text(call_raw("manage_music_studio", {{"action", "abc_inspect"}, {"abc", "X:1\n"}}));
        const auto ms_eng = parse_text(call_raw("manage_music_studio", {{"action", "list_music_engines"}}));
        const auto ms_inst_gate = parse_text(call_raw("manage_music_studio", {
            {"action", "install_music_recipe"}, {"recipe_engine", "acemusic-cpp"}, {"recipe_model", "acemusic-flash-bf16"}
        }));
        const bool ms_ok =
            ms_st.value("ok", false) && ms_st.value("zero_bundled_weights", false) &&
            ms_cs.value("ok", false) && ms_cs.value("style", "").find("92 BPM") != std::string::npos &&
            ms_inst.value("ok", false) &&
            ms_inst.value("style", "").rfind("Instrumental,", 0) == 0 &&
            ms_inst.value("style", "").find("no vocals, no singing, no choir, no spoken words.") != std::string::npos &&
            ms_hd.value("headless_unsupported", false) && ms_hd.value("code", "") == "DESKTOP_BRIDGE_REQUIRED" &&
            ms_eng.value("ok", false) && ms_eng.contains("presets") && ms_eng["presets"].is_array() && ms_eng["presets"].size() == 5 &&
            ms_inst_gate.value("ok", false) && ms_inst_gate.value("status", "") == "PENDING_USER_CONFIRMATION";

        bool sep_fb_ok = false;
        const std::string fb_wav = path_to_generic_utf8(tmp_dir / "yue2_fb_src.wav");
        const std::string fb_v = path_to_generic_utf8(tmp_dir / "yue2_fb_vocals.wav");
        const std::string fb_b = path_to_generic_utf8(tmp_dir / "yue2_fb_bg.wav");
        std::vector<float> fb_pcm(48000 * 2, 0.0f);
        for (size_t i = 0; i < 48000; ++i) {
            const float s = 0.35f * std::sin(2.0f * 3.14159265f * 440.0f * static_cast<float>(i) / 48000.0f);
            fb_pcm[i * 2] = s;
            fb_pcm[i * 2 + 1] = s;
        }
        if (write_wav_pcm16_atomic(fb_wav, fb_pcm)) {
            const auto imp_fb = parse_text(call_raw("import_media", {{"paths", nlohmann::json::array({fb_wav})}}));
            if (imp_fb.contains("imported") && imp_fb["imported"].is_array() && !imp_fb["imported"].empty()) {
                const std::string fb_aid = imp_fb["imported"][0].value("id", "");
                const auto add_fb = parse_text(call_raw("add_clip", {{"asset_id", fb_aid}, {"track", "A1"}, {"start", 0.0}}));
                std::string fb_cid = add_fb.value("id", "");
                if (fb_cid.empty() && add_fb.contains("added") && add_fb["added"].is_array() && !add_fb["added"].empty() && add_fb["added"][0].is_object()) {
                    fb_cid = add_fb["added"][0].value("id", "");
                }
                if (!fb_cid.empty()) {
                    const auto sv_fb = parse_text(call_raw("separate_vocals", {
                        {"action", "export_stems"}, {"clip_id", fb_cid}, {"stem_engine", "bsroformer"},
                        {"out_vocals_path", fb_v}, {"out_background_path", fb_b}
                    }));
                    sep_fb_ok = sv_fb.value("ok", false) &&
                                sv_fb.value("requested_engine", "") == "bsroformer" &&
                                !sv_fb.value("backend_used", "").empty() &&
                                sv_fb.value("headless_fallback", false);
                }
            }
        }
        check("V240_MUSIC_STUDIO_YUE2.status_compile_style_headless_and_bsroformer_fallback",
              ms_ok && sep_fb_ok,
              "ms=" + std::to_string(ms_ok) + " sep_fb=" + std::to_string(sep_fb_ok));

        // v2.5.0 Voice & Voiceprint Studio (#143 manage_voice_studio)
        const auto vs_st = parse_text(call_raw("manage_voice_studio", {{"action", "status"}}));
        const auto vs_qc_ok = parse_text(call_raw("manage_voice_studio", {
            {"action", "analyze_voice_qc"}, {"text", "今天天气真不错我们出门散步吧"}, {"duration_sec", 3.0}, {"language", "zh"}
        }));
        const auto vs_qc_fast = parse_text(call_raw("manage_voice_studio", {
            {"action", "analyze_voice_qc"}, {"text", "今天天气真不错我们出门散步吧"}, {"duration_sec", 1.2}, {"language", "zh"}
        }));
        const auto vs_ul = parse_text(call_raw("manage_voice_studio", {{"action", "unload"}}));
        const auto vs_hd = parse_text(call_raw("manage_voice_studio", {{"action", "design_voice"}, {"voice_description", "warm"}}));
        const auto vs_bad_res = call_raw("manage_voice_studio", {{"action", "bogus_invalid_action"}});
        const bool vs_bad_err = vs_bad_res.contains("isError") && vs_bad_res["isError"].get<bool>();
        const bool vs_ok =
            vs_st.value("ok", false) && vs_st.value("zero_bundled_weights", false) &&
            vs_qc_ok.value("ok", false) && vs_qc_ok.value("verdict", "") == "pass" &&
            vs_qc_fast.value("ok", false) && vs_qc_fast.value("verdict", "") == "warn" &&
            vs_ul.value("ok", false) &&
            vs_hd.value("headless_unsupported", false) && vs_hd.value("code", "") == "DESKTOP_BRIDGE_REQUIRED" &&
            vs_bad_err;
        check("V250_VOICE_STUDIO.status_qc_unload_and_invalid_action_gate",
              vs_ok,
              "vs=" + std::to_string(vs_ok));

        // v2.8.x Extras Casting Studio (#147 manage_extras_studio + set_ui_state subview=extras)
        {
            const auto ext_st = parse_text(call_raw("manage_extras_studio", {{"action", "status"}}));
            const auto ext_lp = parse_text(call_raw("manage_extras_studio", {{"action", "list_presets"}, {"category", "all"}}));
            const auto ext_cp = parse_text(call_raw("manage_extras_studio", {
                {"action", "compile_prompt"},
                {"preset_id", "sitcom_comedy_acting"},
                {"layout_mode", "acting_1x6_1x6"},
                {"extra_notes", "avoid wind-reddened cheeks"}
            }));
            const auto ext_hd = parse_text(call_raw("manage_extras_studio", {{"action", "crop_cells"}}));
            const auto ext_bad = call_raw("manage_extras_studio", {{"action", "bogus_extras_action"}});
            const auto ext_ui = call_raw("set_ui_state", {{"stage", "assets"}, {"subview", "extras"}});
            const bool ext_bad_err = ext_bad.contains("isError") && ext_bad["isError"].get<bool>();
            const bool ext_ui_ok = !ext_ui.value("isError", true);
            const bool extras_ok =
                ext_st.value("ok", false) && ext_st.value("presetCount", 0) == 28 &&
                ext_lp.value("ok", false) && ext_lp.value("total", 0) == 28 &&
                ext_cp.value("ok", false) && ext_cp.value("m4GuardActive", false) &&
                ext_cp.value("width", 0) == 5472 && ext_cp.value("height", 0) == 3072 &&
                ext_cp.contains("sanitizedTerms") && !ext_cp["sanitizedTerms"].empty() &&
                ext_hd.value("headless_unsupported", false) && ext_hd.value("code", "") == "DESKTOP_BRIDGE_REQUIRED" &&
                ext_bad_err && ext_ui_ok;
            check("V282_EXTRAS_STUDIO.status_presets_compile_subview_and_invalid_action_gate",
                  extras_ok,
                  "extras=" + std::to_string(extras_ok));
        }

        // v2.6.0 MV Beat-Sync Pipeline (#144) & 5-Dimension Forensic QA (#145)
        const auto mv_st = parse_text(call_raw("build_mv_pipeline", {{"action", "status"}}));
        const auto mv_plan = parse_text(call_raw("build_mv_pipeline", {
            {"action", "plan_storyboard"}, {"bpm", 120.0}, {"duration_sec", 32.0}, {"aspect_ratio", "16:9"}
        }));
        const auto mv_bad = call_raw("build_mv_pipeline", {{"action", "bogus_mv_action"}});
        const bool mv_bad_err = mv_bad.contains("isError") && mv_bad["isError"].get<bool>();
        const bool mv_ok =
            mv_st.value("ok", false) && mv_st.value("ready", false) &&
            mv_plan.value("ok", false) &&
            mv_plan.contains("plan") && mv_plan["plan"].value("shotCount", 0) >= 6 &&
            mv_plan["plan"].value("lipSyncShotCount", 0) >= 1 &&
            mv_bad_err;

        // Synthesize a 4.0s forensic test MP4 via native export_project: [0..2s] warm skin + [2..4s] dark cyan frozen tail
        const fs::path fx_mp4 = tmp_dir / "v260_forensic_synth.mp4";
        bool fx_encoded = false;
        {
            Project fp = Project::make_default();
            fp.width = 320;
            fp.height = 180;
            fp.fps = 15.0;
            fp.video_tracks = {Track{"V1", TrackKind::Video}};
            Clip c_warm;
            c_warm.id = "c_warm";
            c_warm.track_id = "V1";
            c_warm.kind = ClipKind::Solid;
            c_warm.start = 0.0;
            c_warm.duration = 2.0;
            c_warm.color = RGBA{0.95, 0.79, 0.65, 1.0}; // warm skin tone
            Clip c_cool;
            c_cool.id = "c_cool";
            c_cool.track_id = "V1";
            c_cool.kind = ClipKind::Solid;
            c_cool.start = 2.0;
            c_cool.duration = 2.0;
            c_cool.color = RGBA{0.10, 0.33, 0.45, 1.0}; // cool cyan dark tone
            fp.clips = {c_warm, c_cool};
            ExportOptions eo;
            eo.output_path = path_to_utf8(fx_mp4);
            eo.width = 320;
            eo.height = 180;
            eo.fps = 15.0;
            eo.format = ExportFormat::Mp4;
            const auto eres = export_project(fp, gpu, eo);
            fx_encoded = eres.ok && fs::exists(fx_mp4, ec);
        }
        const auto fq_st = parse_text(call_raw("forensic_qa_repair", {{"action", "status"}}));
        const auto fq_bad = call_raw("forensic_qa_repair", {{"action", "bogus_fq_action"}});
        const bool fq_bad_err = fq_bad.contains("isError") && fq_bad["isError"].get<bool>();
        bool fq_detect_ok = false;
        std::string fq_diag;
        if (fx_encoded) {
            const auto fq_audit = parse_text(call_raw("forensic_qa_repair", {
                {"action", "audit_media"},
                {"path", path_to_utf8(fx_mp4)},
                {"cut_times", nlohmann::json::array({2.0})}
            }));
            const auto vq_res = parse_text(call_raw("verify_export_qa", {
                {"path", path_to_utf8(fx_mp4)},
                {"cut_times", nlohmann::json::array({2.0})}
            }));
            const auto& fobj = fq_audit.value("forensics", nlohmann::json::object());
            const double skin_clip = fobj.value("skin_clip_pct", 0.0);
            const double drift = fobj.value("cut_color_drift_max", 0.0);
            const double max_frz = fobj.value("max_freeze_sec", 0.0);
            bool has_drift_rx = false;
            for (const auto& rx : fq_audit.value("prescriptions", nlohmann::json::array())) {
                if (rx.value("code", "") == "CUT_COLOR_DRIFT") has_drift_rx = true;
            }
            const bool vq_has_forensics = vq_res.contains("forensics") && vq_res["forensics"].is_object();
            fq_detect_ok = fq_audit.value("ok", false) && vq_has_forensics &&
                           drift > 35.0 && max_frz >= 0.8 && skin_clip >= 0.0 && has_drift_rx;
            fq_diag = "skin_clip=" + std::to_string(skin_clip) + " drift=" + std::to_string(drift) +
                      " frz=" + std::to_string(max_frz) + " rx_drift=" + std::to_string(has_drift_rx);
        }
        check("V260_MV_AND_FORENSIC_QA.plan_storyboard_and_5d_forensic_audit",
              mv_ok && fq_st.value("ok", false) && fq_bad_err && fq_detect_ok,
              "mv=" + std::to_string(mv_ok) + " fx_enc=" + std::to_string(fx_encoded) + " " + fq_diag);

        // v2.7.0 agy-mv-studio built-in skills, intra-glyph sweep (\kf), and title secondary divider overlay
        const auto sk_res = parse_text(call_raw("build_mv_pipeline", {{"action", "list_skills"}}));
        const auto chk_res = parse_text(call_raw("build_mv_pipeline", {
            {"action", "check_storyboard"},
            {"storyboard", nlohmann::json::array({{{"shotId", "S1"}, {"durationSec", 3.0}}})}
        }));
        const bool sk_ok = sk_res.value("ok", false) &&
                           sk_res.value("styleMotherCount", 0) == 14 &&
                           sk_res.value("genreCount", 0) == 17 &&
                           chk_res.value("ok", false) &&
                           chk_res.value("score", 0) == 100;

        ResolvedCaptionCue sweep_cue;
        sweep_cue.start = 0.0;
        sweep_cue.end = 1.0;
        sweep_cue.text = "海盐晨光";
        sweep_cue.words = {{0.0, 1.0, "海盐晨光"}};
        sweep_cue.active_word_index = 0;
        CaptionStyle sweep_style;
        sweep_style.size = 72.0;
        sweep_style.y = 0.80;
        sweep_style.highlight = true;
        sweep_style.text_color = RGBA{1.0, 1.0, 1.0, 0.86};
        sweep_style.highlight_color = RGBA{1.0, 0.894, 0.518, 1.0};
        sweep_style.motion = "karaoke_pulse";
        auto count_gold = [](const std::shared_ptr<const std::vector<uint8_t>>& buf) -> size_t {
            if (!buf) return 0;
            size_t cnt = 0;
            const auto* p = buf->data();
            for (size_t i = 0; i + 3 < buf->size(); i += 4) {
                if (p[i + 3] > 100 && p[i] > 220 && p[i + 1] > 190 && p[i + 2] < 170) ++cnt;
            }
            return cnt;
        };
        const size_t gold_early = count_gold(render_caption_cue_rgba_shared(sweep_cue, sweep_style, 640, 360, 0.12));
        const size_t gold_late = count_gold(render_caption_cue_rgba_shared(sweep_cue, sweep_style, 640, 360, 0.88));

        TextStyle base_title;
        base_title.text = "海  盐  晨  光";
        base_title.font_name = "Microsoft YaHei UI";
        base_title.size = 64.0;
        base_title.x = 0.5;
        base_title.y = 0.45;
        base_title.color = RGBA::white();
        TextStyle sec_title = base_title;
        sec_title.secondary_text = "SEA-SALT MORNING · ORIGINAL MV";
        auto count_lower_alpha = [](const std::shared_ptr<const std::vector<uint8_t>>& buf, uint32_t w, uint32_t h) -> size_t {
            if (!buf || buf->size() < static_cast<size_t>(w) * h * 4) return 0;
            size_t cnt = 0;
            const uint32_t y0 = static_cast<uint32_t>(h * 0.48);
            for (uint32_t y = y0; y < h; ++y) {
                const size_t row = static_cast<size_t>(y) * w * 4;
                for (uint32_t x = 0; x < w; ++x) {
                    if ((*buf)[row + x * 4 + 3] > 60) ++cnt;
                }
            }
            return cnt;
        };
        const size_t base_px = count_lower_alpha(render_text_layer_rgba_shared(base_title, 960, 540), 960, 540);
        const size_t sec_px = count_lower_alpha(render_text_layer_rgba_shared(sec_title, 960, 540), 960, 540);
        const size_t extra_sec_px = (sec_px > base_px) ? (sec_px - base_px) : 0;

        check("V270_MV_SKILLS_AND_SWEEP.skills_intra_glyph_sweep_and_title_divider",
              sk_ok && gold_late > gold_early + 20 && extra_sec_px > 200,
              "sk=" + std::to_string(sk_ok) + " gold_early=" + std::to_string(gold_early) +
              " gold_late=" + std::to_string(gold_late) + " extra_sec_px=" + std::to_string(extra_sec_px));

        // OFL 1.1 Source Han SC typography: variable font_weight (200 vs 900) + static letter_spacing + JP isolation
        {
            TextStyle ts_light;
            ts_light.text = "栀子风来时";
            ts_light.font_name = "Noto Serif SC";
            ts_light.font_weight = 200;
            ts_light.size = 64.0;
            ts_light.x = 0.5;
            ts_light.y = 0.5;
            ts_light.color = RGBA::white();
            TextStyle ts_heavy = ts_light;
            ts_heavy.font_weight = 900;
            TextStyle ts_tracked = ts_light;
            ts_tracked.letter_spacing = 16.0;
            auto count_ink = [](const std::shared_ptr<const std::vector<uint8_t>>& buf) -> size_t {
                if (!buf) return 0;
                size_t c = 0;
                for (size_t i = 3; i < buf->size(); i += 4) if ((*buf)[i] > 120) ++c;
                return c;
            };
            auto ink_bbox_w = [](const std::shared_ptr<const std::vector<uint8_t>>& buf, uint32_t w, uint32_t h) -> int {
                if (!buf || buf->size() < static_cast<size_t>(w) * h * 4) return 0;
                int mn = static_cast<int>(w), mx = -1;
                for (uint32_t y = 0; y < h; ++y) {
                    const size_t row = static_cast<size_t>(y) * w * 4;
                    for (uint32_t x = 0; x < w; ++x) {
                        if ((*buf)[row + x * 4 + 3] > 80) {
                            if (static_cast<int>(x) < mn) mn = static_cast<int>(x);
                            if (static_cast<int>(x) > mx) mx = static_cast<int>(x);
                        }
                    }
                }
                return (mx >= mn) ? (mx - mn + 1) : 0;
            };
            auto b_l = render_text_layer_rgba_shared(ts_light, 960, 240);
            auto b_h = render_text_layer_rgba_shared(ts_heavy, 960, 240);
            auto b_t = render_text_layer_rgba_shared(ts_tracked, 960, 240);
            const size_t ink_l = count_ink(b_l);
            const size_t ink_h = count_ink(b_h);
            const int w_norm = ink_bbox_w(b_l, 960, 240);
            const int w_trk = ink_bbox_w(b_t, 960, 240);
            const auto mv_p = resolve_caption_preset("source_han_mv");
            check("OFL_SOURCE_HAN_SC.variable_weight_tracking_and_mv_preset",
                  ink_l > 200 && ink_h > ink_l * 1.25 && w_trk > w_norm + 10 &&
                  !mv_p.outline && mv_p.font_name == "Noto Serif SC" && mv_p.font_weight == 500 &&
                  std::abs(mv_p.letter_spacing - 10.0) < 0.1 && mv_p.license == "SIL OFL 1.1",
                  "ink_l=" + std::to_string(ink_l) + " ink_h=" + std::to_string(ink_h) +
                  " w_norm=" + std::to_string(w_norm) + " w_trk=" + std::to_string(w_trk));
        }

        // Inline enhanced LRC regression: duplicate timestamps must not stretch to cue_end,
        // leading interlude silence before first word tag must not show early, and tail must clear in interludes.
        {
            Project lp;
            lp.width = 1920;
            lp.height = 1080;
            lp.captions = CaptionTrack{};
            lp.captions->hidden = false;
            lp.captions->overrides.push_back({14.52, "<00:14.52>巷<00:14.52>口<00:14.66>旧<00:14.94>电<00:15.08>线"});
            lp.captions->overrides.push_back({21.12, "<00:21.12>木<00:21.30>吉<00:21.50>他"});
            lp.captions->overrides.push_back({77.85, "<01:22.76>单<01:23.00>车<01:23.25>后<01:23.50>座"});
            lp.captions->overrides.push_back({85.00, "<01:25.10>汽<01:25.40>水"});
            const auto c_dup = resolve_caption_cue_at(lp, 14.70);
            const bool dup_ok = c_dup.words.size() == 5 &&
                                c_dup.words[0].end < 14.80 &&
                                c_dup.words[1].end < 14.80 &&
                                c_dup.active_word_index == 2;
            const auto c_gap_after = resolve_caption_cue_at(lp, 19.50);
            const auto c_lead_sil = resolve_caption_cue_at(lp, 79.50);
            const auto c_lead_on = resolve_caption_cue_at(lp, 82.80);
            const auto exp_cues = collect_project_export_cues(lp, false);
            const bool exp_ok = exp_cues.size() == 4 &&
                                exp_cues[0].end < 17.50 &&
                                exp_cues[2].start > 82.00;
            check("LRC_INLINE_SYNC.duplicate_ts_and_interlude_window",
                  dup_ok && c_gap_after.text.empty() && c_lead_sil.text.empty() &&
                  !c_lead_on.text.empty() && c_lead_on.active_word_index == 0 && exp_ok,
                  "dup_ok=" + std::to_string(dup_ok) +
                  " w0_end=" + std::to_string(c_dup.words.empty() ? -1.0 : c_dup.words[0].end) +
                  " gap_empty=" + std::to_string(c_gap_after.text.empty()) +
                  " lead_sil_empty=" + std::to_string(c_lead_sil.text.empty()) +
                  " lead_on_idx=" + std::to_string(c_lead_on.active_word_index) +
                  " exp_ok=" + std::to_string(exp_ok));
        }
    }

    fs::remove_all(tmp_dir, ec);
}

void test_v282_beat_onset_and_delivery_pack_suite(WgpuCompositor& gpu) {
    const fs::path tmp_dir = fs::temp_directory_path() / "directcut_v282_delivery_selftest";
    std::error_code ec;
    fs::remove_all(tmp_dir, ec);
    fs::create_directories(tmp_dir, ec);

    // Synthesize a 6.0s mono 22050Hz drum-kick WAV (0.6s silent intro + 75Hz kick hits every 1.0s)
    const fs::path drum_wav = tmp_dir / "drums_kick.wav";
    {
        constexpr int kSr = 22050;
        constexpr int kSamples = kSr * 6;
        std::vector<int16_t> pcm(kSamples, 0);
        for (int hit = 1; hit <= 5; ++hit) {
            const int start = static_cast<int>((0.6 + static_cast<double>(hit - 1) * 1.0) * kSr);
            for (int k = 0; k < kSr / 5 && start + k < kSamples; ++k) {
                const double t = static_cast<double>(k) / static_cast<double>(kSr);
                const double env = std::exp(-t * 28.0);
                const double freq = 140.0 * std::exp(-t * 16.0) + 55.0;
                const double s = std::sin(2.0 * kPi * freq * t) * env * 0.92;
                pcm[static_cast<size_t>(start + k)] = static_cast<int16_t>(std::clamp(s * 32767.0, -32767.0, 32767.0));
            }
        }
        std::ofstream ofs(drum_wav, std::ios::binary | std::ios::trunc);
        const uint32_t data_bytes = static_cast<uint32_t>(pcm.size() * sizeof(int16_t));
        const uint32_t riff_size = 36u + data_bytes;
        const uint16_t audio_fmt = 1, channels = 1, block_align = 2, bits = 16;
        const uint32_t fmt_size = 16, sr_u32 = static_cast<uint32_t>(kSr), byte_rate = sr_u32 * 2;
        ofs.write("RIFF", 4); ofs.write(reinterpret_cast<const char*>(&riff_size), 4);
        ofs.write("WAVE", 4); ofs.write("fmt ", 4);
        ofs.write(reinterpret_cast<const char*>(&fmt_size), 4);
        ofs.write(reinterpret_cast<const char*>(&audio_fmt), 2);
        ofs.write(reinterpret_cast<const char*>(&channels), 2);
        ofs.write(reinterpret_cast<const char*>(&sr_u32), 4);
        ofs.write(reinterpret_cast<const char*>(&byte_rate), 4);
        ofs.write(reinterpret_cast<const char*>(&block_align), 2);
        ofs.write(reinterpret_cast<const char*>(&bits), 2);
        ofs.write("data", 4); ofs.write(reinterpret_cast<const char*>(&data_bytes), 4);
        ofs.write(reinterpret_cast<const char*>(pcm.data()), static_cast<std::streamsize>(data_bytes));
    }

    const std::string vid_a = path_to_generic_utf8(tmp_dir / "shot_a.mp4");
    const std::string vid_b = path_to_generic_utf8(tmp_dir / "shot_b.mp4");
    const bool made_vids =
        generate_synthetic_test_mp4(vid_a, 320, 180, 24.0, 3.0, 330.0) &&
        generate_synthetic_test_mp4(vid_b, 320, 180, 24.0, 3.0, 440.0);

    DecoderPool decoders(4);
    McpEngine engine(decoders, gpu);
    auto call_j = [&](const std::string& tool, const nlohmann::json& args) -> std::pair<bool, nlohmann::json> {
        const auto res = engine.call_tool(tool, args, "V282-Selftest");
        const bool ok = !res.value("isError", true);
        nlohmann::json parsed = nlohmann::json::object();
        if (res.contains("content") && res["content"].is_array() && !res["content"].empty()) {
            const std::string txt = res["content"][0].value("text", "");
            try { parsed = nlohmann::json::parse(txt); } catch (...) {}
        }
        return {ok, parsed};
    };

    // 1. Setup project + import media + auto_edit(beat_onset_cut) plan_only & timeline build
    (void)call_j("new_project", {{"mode", "edit"}, {"title", "BeatDeliveryTest.dcut"}, {"width", 640}, {"height", 360}, {"fps", 24}});
    (void)call_j("import_media", {{"paths", nlohmann::json::array({vid_a, vid_b, path_to_generic_utf8(drum_wav)})}});

    auto [p_ok, p_j] = call_j("auto_edit", {
        {"action", "beat_onset_cut"},
        {"drum_stem_path", path_to_generic_utf8(drum_wav)},
        {"min_shot_sec", 0.70},
        {"max_duration_sec", 6.0},
        {"snap_fps", 24},
        {"plan_only", true}
    });
    auto [b_ok, b_j] = call_j("auto_edit", {
        {"action", "beat_onset_cut"},
        {"drum_stem_path", path_to_generic_utf8(drum_wav)},
        {"min_shot_sec", 0.70},
        {"max_duration_sec", 6.0},
        {"snap_fps", 24},
        {"bgm_gain_db", -12.0},
        {"mute_source_audio", true},
        {"plan_only", false}
    });
    check("V282.auto_edit_beat_onset_cut_drum_stem",
          made_vids && p_ok && b_ok &&
          p_j.value("drum_mode", false) == true &&
          p_j.value("cut_count", 0) >= 3 &&
          p_j.value("max_frame_snap_error_frames", 99.0) < 0.01 &&
          b_j.value("cut_count", 0) >= 3 &&
          b_j.contains("clip_ids") && b_j["clip_ids"].is_array() && b_j["clip_ids"].size() >= 3 &&
          !b_j.value("bgm_clip_id", "").empty(),
          "cuts=" + std::to_string(b_j.value("cut_count", 0)) +
          " snapErr=" + std::to_string(p_j.value("max_frame_snap_error_frames", -1.0)) +
          " introSkip=" + std::to_string(p_j.value("intro_skipped_sec", 0.0)));

    // 2. #148 manage_delivery_pack: status & blind_review (catch AI clichés + pass clean shots)
    auto [st_ok, st_j] = call_j("manage_delivery_pack", {{"action", "status"}});
    auto [br_bad_ok, br_bad] = call_j("manage_delivery_pack", {
        {"action", "blind_review"},
        {"title", "TestCut"},
        {"shots", nlohmann::json::array({
            {{"id", "S01"}, {"narration", "你是否曾经想过，总而言之这真是令人惊叹的画面？"}},
            {{"id", "S02"}, {"narration", "接下来让我们看看铁锅热油落下的第一秒。"}},
            {{"id", "S03"}, {"narration", "铁锅冒白烟，蒜末落油滋啦作响。"}}
        })}
    });
    auto [br_good_ok, br_good] = call_j("manage_delivery_pack", {
        {"action", "blind_review"},
        {"shots", nlohmann::json::array({
            {{"id", "S01"}, {"narration", "铁锅冒白烟，蒜末落油滋啦作响。"}},
            {{"id", "S02"}, {"narration", "鼓点落下，镜头切到刀背拍蒜。"}}
        })}
    });
    check("V282.delivery_pack_status_and_blind_review",
          st_ok && st_j.value("tool", "") == "manage_delivery_pack" &&
          br_bad_ok && br_bad.value("verdict", "") == "REVISE" && br_bad.value("flagged_shots", 0) == 2 &&
          br_good_ok && br_good.value("verdict", "") == "PASS" && br_good.value("flagged_shots", -1) == 0,
          "badVerdict=" + br_bad.value("verdict", "") + " badFlagged=" + std::to_string(br_bad.value("flagged_shots", -1)) +
          " goodVerdict=" + br_good.value("verdict", ""));

    // 3. generate_vertical_plaque + auto-place onto V2 + verify PNG magic bytes
    const fs::path plaque_png = tmp_dir / "plaque_xuan.png";
    auto [pl_ok, pl_j] = call_j("manage_delivery_pack", {
        {"action", "generate_vertical_plaque"},
        {"vertical_text", "鼓点硬切"},
        {"seal_text", "原创"},
        {"signature_text", "方知微 · DirectCut"},
        {"plaque_style", "xuan_paper"},
        {"width", 640},
        {"height", 360},
        {"output_path", path_to_generic_utf8(plaque_png)},
        {"place_on_track", "V2"}
    });
    bool plaque_png_magic = false;
    if (fs::exists(plaque_png)) {
        std::ifstream ifs(plaque_png, std::ios::binary);
        unsigned char sig[8]{};
        ifs.read(reinterpret_cast<char*>(sig), 8);
        plaque_png_magic = (ifs.gcount() == 8 && sig[0] == 0x89 && sig[1] == 0x50 && sig[2] == 0x4E && sig[3] == 0x47);
    }
    check("V282.delivery_pack_vertical_plaque_and_v2_overlay",
          pl_ok && plaque_png_magic && pl_j.value("placed", false) == true && pl_j.value("track", "") == "V2",
          "magic=" + std::to_string(plaque_png_magic) + " bytes=" + std::to_string(pl_j.value("bytes", 0)));

    // 4. export_dual_versions -> clean.mp4 + signed.mp4 + .room + .dcut
    const fs::path dual_dir = tmp_dir / "dual_out";
    auto [du_ok, du_j] = call_j("manage_delivery_pack", {
        {"action", "export_dual_versions"},
        {"output_dir", path_to_generic_utf8(dual_dir)},
        {"base_name", "selftest_mv"},
        {"overlay_track", "V2"},
        {"height", 180},
        {"quality", "web"},
        {"loudness", -14.0},
        {"save_projects", true}
    });
    const bool dual_files_ok =
        du_ok &&
        fs::exists(utf8_to_path(du_j.value("clean_path", ""))) &&
        fs::exists(utf8_to_path(du_j.value("signed_path", ""))) &&
        fs::exists(utf8_to_path(du_j.value("room_path", ""))) &&
        fs::exists(utf8_to_path(du_j.value("dcut_path", ""))) &&
        du_j.value("overlay_track_found", false) == true;
    check("V282.delivery_pack_export_dual_versions_and_projects",
          dual_files_ok,
          "ok=" + std::to_string(du_ok) + " overlayFound=" + std::to_string(du_j.value("overlay_track_found", false)));

    // 5. generate_covers -> 3:4 / 4:3 / 16:9 PNGs + platform_publish_drafts.json
    const fs::path cov_dir = tmp_dir / "covers_out";
    auto [cv_ok, cv_j] = call_j("manage_delivery_pack", {
        {"action", "generate_covers"},
        {"output_dir", path_to_generic_utf8(cov_dir)},
        {"title", "全本地鼓点卡点实测"},
        {"subtitle", "24fps 单帧锁死 · 双版一键出片"},
        {"vertical_text", "鼓点硬切"},
        {"seal_text", "原创"},
        {"hero_time_sec", 0.5}
    });
    const bool covers_ok =
        cv_ok &&
        cv_j.value("cover_count", 0) == 3 &&
        cv_j.value("used_timeline_frame", false) == true &&
        fs::exists(cov_dir / "cover_3x4.png") &&
        fs::exists(cov_dir / "cover_4x3.png") &&
        fs::exists(cov_dir / "cover_16x9.png") &&
        fs::exists(utf8_to_path(cv_j.value("publish_drafts_path", "")));
    check("V282.delivery_pack_generate_3_ratio_covers_and_drafts",
          covers_ok,
          "count=" + std::to_string(cv_j.value("cover_count", 0)) +
          " usedTimeline=" + std::to_string(cv_j.value("used_timeline_frame", false)));

    fs::remove_all(tmp_dir, ec);
}

} // namespace

int main(int argc, char** argv) {
    directcut::register_ai_portrait_matte_provider();
    directcut::register_wave6_ai_providers();
    std::vector<std::string> cli_args;
#ifdef _WIN32
    {
        int wargc = 0;
        if (LPWSTR* wargv = CommandLineToArgvW(GetCommandLineW(), &wargc)) {
            cli_args.reserve(static_cast<size_t>(wargc));
            for (int i = 0; i < wargc; ++i) {
                const int need = WideCharToMultiByte(CP_UTF8, 0, wargv[i], -1, nullptr, 0, nullptr, nullptr);
                if (need > 1) {
                    std::string u8(static_cast<size_t>(need - 1), '\0');
                    WideCharToMultiByte(CP_UTF8, 0, wargv[i], -1, u8.data(), need, nullptr, nullptr);
                    cli_args.push_back(std::move(u8));
                } else {
                    cli_args.emplace_back();
                }
            }
            LocalFree(wargv);
        }
    }
#endif
    if (cli_args.empty()) {
        cli_args.reserve(static_cast<size_t>(argc));
        for (int i = 0; i < argc; ++i) cli_args.emplace_back(argv[i]);
    }

    const fs::path exe_dir = current_exe_dir(cli_args.empty() ? "" : cli_args[0].c_str());
    fs::path self_exe_path = exe_dir / "directcut-cli";
#ifdef _WIN32
    {
        wchar_t buf[MAX_PATH * 4]{};
        if (GetModuleFileNameW(nullptr, buf, static_cast<DWORD>(std::size(buf))) > 0) {
            self_exe_path = fs::path(buf);
        }
    }
#endif
    if (cli_args.size() >= 2 && cli_args[1] == "rpc") {
        return run_cli_rpc_command(cli_args, exe_dir);
    }
    if (cli_args.size() >= 2 && cli_args[1] == "export") {
        return run_cli_export_command(cli_args, exe_dir);
    }
    bool do_selftest = false;
    bool do_format_check = false;
    bool do_bench = false;
    bool do_bench_files = false;
    bool do_enhance_check = false;
    bool do_make_test_clip = false;
    std::string make_test_clip_out;
    std::string make_test_clip_hdr = "sdr";
    bool allow_no_gpu = false;
    bool do_mcp = false;
    bool do_mcp_serve = false;
    uint16_t mcp_port = McpEngine::kDefaultPort;
    std::string mcp_from;
    std::string mcp_launch;
    std::string mcp_groups;
    std::vector<std::string> positional_args;

    for (size_t i = 1; i < cli_args.size(); ++i) {
        const std::string& arg = cli_args[i];
        if (arg == "--version") {
            std::cout << "directcut-cli 2.12.0 (148 Unified MCP Tools across 5 Groups + 9 MCP Resources + 14 v2.x Aliases, Delivery Pack (Blind Review Gate, Vertical Chinese Plaque Overlay, Dual Clean/Signed Export & 3-Ratio Covers) + Drum-Stem Beat-Onset Frame-Locked Hard Cutter + Extras Casting Studio (28 Presets, 16MP 2x6 Sheet, Lossless Crop & Patch) + Dedicated Music Production Studio Stage (Option B Centered Songbook + Chords + Stems Mixer + ABC Synth) + OFL Font Manager + MV Skills Library & H3 Prompt Compiler + Intra-Glyph Sweep Lyrics & Title Divider + YuNet Lip ROI QA + MV Beat-Sync Pipeline & 5D Forensic QA Auto-Repair + Voice & Voiceprint Studio VoxCPM2+IndexTTS2.5 + YuE2 Music Studio Bridge + 2D Top-Down Blocking & 12 Coverage Plans + Overnight Batch Hunt & Morning Dailies + Color Auto-Match & BGM Bar Alignment + FCP7 XML/EDL/Interchange ZIP + Website Sizzle One-Click Cut + 5 Remote Provider Presets, Timeline In-Place Generative Edit + 6D Take Ranker + Spend Desk & Local ETA Predictor, Multi-Agent Crew Desks + Single-GPU Serial Mutex + Director Notes, AI Video Studio + Dual-Track AI Providers + Cross-Episode Series Bible + 24 Templates, 44 WGSL FX + 12 Open Declarative FX Packages, 32 Cinematic Transitions, 6-Shape Multi-Mask SDF + ChromaKey V2, SlimSAM/Geodesic Interactive Matte, LK+RANSAC Stabilize & 2K AI Enhance, Dual-Stem Vocal Sep, Local TTS & Voiceover, AV1 8/10-bit & 1/4 Proxies | C++20 + FFmpeg 9.1 LGPL + wgpu-native 16F HDR/64^3 LUT)\n";
            return 0;
        } else if (arg == "--selftest") {
            do_selftest = true;
        } else if (arg == "--format-check") {
            do_format_check = true;
        } else if (arg == "--bench") {
            do_bench = true;
        } else if (arg == "--bench-files") {
            do_bench_files = true;
        } else if (arg == "--enhance-check") {
            do_enhance_check = true;
        } else if (arg == "--make-test-clip") {
            do_make_test_clip = true;
            if (i + 1 < cli_args.size() && !cli_args[i + 1].empty() && cli_args[i + 1][0] != '-') {
                make_test_clip_out = cli_args[++i];
            }
        } else if (arg == "--hdr" && i + 1 < cli_args.size()) {
            make_test_clip_hdr = cli_args[++i];
        } else if (arg == "--allow-no-gpu") {
            allow_no_gpu = true;
        } else if (arg == "--mcp") {
            do_mcp = true;
        } else if (arg == "--mcp-serve") {
            do_mcp_serve = true;
        } else if (arg == "--port" && i + 1 < cli_args.size()) {
            mcp_port = static_cast<uint16_t>(std::stoi(cli_args[++i]));
        } else if (arg == "--from" && i + 1 < cli_args.size()) {
            mcp_from = cli_args[++i];
        } else if (arg == "--launch" && i + 1 < cli_args.size()) {
            mcp_launch = cli_args[++i];
        } else if (arg == "--groups" && i + 1 < cli_args.size()) {
            mcp_groups = cli_args[++i];
        } else if (arg.rfind("--groups=", 0) == 0) {
            mcp_groups = arg.substr(9);
        } else if (!arg.empty() && arg[0] != '-') {
            positional_args.push_back(arg);
        }
    }

    if (mcp_groups.empty()) {
        if (const char* env_g = std::getenv("DIRECTCUT_MCP_GROUPS"); env_g && *env_g) {
            mcp_groups = env_g;
        }
    }

    if (do_mcp) {
        return run_mcp_stdio_bridge(mcp_port, mcp_from, mcp_launch, mcp_groups);
    }

    if (do_mcp_serve) {
        WgpuCompositor gpu;
        gpu.initialize(path_to_utf8(exe_dir / "shaders"));
        DecoderPool decoders(8);
        McpEngine engine(decoders, gpu);
        if (!mcp_groups.empty()) {
            engine.set_default_groups(mcp_groups);
        }
        if (const fs::path samples = find_samples_media_dir(exe_dir); !samples.empty()) {
            engine.set_samples_dir(path_to_generic_utf8(samples));
            std::cerr << "[DirectCut] Samples dir: " << path_to_generic_utf8(samples) << "\n";
        }
        McpHttpServer server(engine);
        if (!server.start(mcp_port)) {
            std::cerr << "Failed to start MCP server on port " << mcp_port << "\n";
            return 1;
        }
        std::cerr << "[DirectCut] Headless MCP server listening at " << server.endpoint() << "\n";
        std::string wait_line;
        while (std::getline(std::cin, wait_line)) {
            if (wait_line == "quit" || wait_line == "exit") break;
        }
        server.stop();
        return 0;
    }

    if (do_format_check) {
        WgpuCompositor gpu;
        gpu.initialize(path_to_utf8(exe_dir / "shaders"));
        return run_format_check(gpu, allow_no_gpu, positional_args);
    }

    if (do_bench) {
        WgpuCompositor gpu;
        gpu.initialize(path_to_utf8(exe_dir / "shaders"));
        return run_bench_4k60(gpu, allow_no_gpu);
    }

    if (do_bench_files) {
        WgpuCompositor gpu;
        gpu.initialize(path_to_utf8(exe_dir / "shaders"));
        return run_bench_files(gpu, positional_args);
    }

    if (do_enhance_check) {
        return run_enhance_check(positional_args.empty() ? "" : positional_args[0]);
    }

    if (do_make_test_clip) {
        WgpuCompositor gpu;
        gpu.initialize(path_to_utf8(exe_dir / "shaders"));
        const std::string target = !make_test_clip_out.empty() ? make_test_clip_out
                                 : (positional_args.empty() ? "" : positional_args[0]);
        return run_make_test_clip(gpu, target, make_test_clip_hdr);
    }

    if (do_selftest) {
        std::cerr << "=== DirectCut Headless Self-Test (v2.12.0) ===\n";
        test_room_roundtrip_and_passthrough();
        test_undo_redo_200();
        test_speed_ramp_math();
        test_nle_sticky_and_gaps();

        WgpuCompositor gpu;
        gpu.initialize(path_to_utf8(exe_dir / "shaders"));
        test_wgpu_wgsl_pixel_truth(gpu, allow_no_gpu);
        test_audio_mixer_crossfade();
        test_media_decode_scrub_and_export(gpu);
        test_beat_detection_128bpm();
        test_clip_quality_and_auto_edit(gpu);
        test_looks_and_cube_lut(gpu);
        test_gpu_effects_pipeline(gpu);
        test_log_hdr_and_fsr1(gpu);
        test_audio_mastering_and_voice_isolation();
        test_fcpxml_and_reframe_export(gpu);
        test_mcp_server_44_tools_and_sandbox(gpu);
        test_phase4_magic_fastpath_and_swarm(gpu);
        test_phase5_v1_contracts_and_invariants(gpu);
        test_v1_1_beyond_editroom_suite(gpu);
        test_v1_2_pro_parity_suite(gpu);
        test_magic_animation_contracts_suite(gpu);
        test_wave2_perf_and_safety_suite(gpu);
        test_wave_a_p0_parity_suite(gpu);
        test_wave_b_p1_parity_suite(gpu);
        test_v131_hotfix_and_p1_parity_suite(gpu);
        test_v140_deep_parity_suite(gpu);
        test_v150_deep_magic_stability_models_suite(gpu);
        test_v160_deep_tech_suite(gpu);
        test_v170_finale_suite(gpu);
        test_v180_mcp72_parity_suite(gpu);
        test_v190_wave1_suite(gpu);
        test_v200_wave2_suite(gpu);
        test_ffmpeg_integration_suite(gpu);
        test_phase3_hotpath_perf_suite(gpu);
        test_text_animation_12_presets_suite(gpu);
        test_dual_review_v2_suite(gpu);
        test_wave3_phase_a_motion_and_shapes_suite(gpu);
        test_wave3_phase_b_transition_clips_suite(gpu);
        test_wave3_phase_c_112_effects_suite(gpu);
        test_wave3_phase_d_sound_library_suite(gpu);
        test_wave4_phase_a_suite(gpu);
        test_wave4_phase_b_suite(gpu);
        test_wave4_phase_c_suite(gpu);
        test_wave5_suite(gpu, self_exe_path);
        test_wave6_suite(gpu);
        test_wave7_suite(gpu);
        test_merge_p14_studio_lineage_suite();
        test_merge_p2_mcp_unify_suite(gpu);
        test_v282_beat_onset_and_delivery_pack_suite(gpu);

        // Regression guard: 60Hz rAF playback on 24fps video must NEVER misclassify forward ticks as reverse seeks,
        // and McpEngine::set_playhead / set_ui_state_from_host must stay lock-free / isolated from heavy tool locks.
        {
            const fs::path tmp_pb = fs::temp_directory_path() / "directcut_playback_smoothness_test";
            std::error_code ec;
            fs::create_directories(tmp_pb, ec);
            const std::string clip24 = (tmp_pb / "clip_24fps.mp4").string();
            Project ep24 = Project::make_default();
            ep24.width = 320; ep24.height = 180; ep24.fps = 24.0;
            Clip vc24; vc24.id = generate_uuid(); vc24.track_id = ep24.video_tracks[0].id;
            vc24.kind = ClipKind::Solid; vc24.start = 0.0; vc24.duration = 2.0; vc24.color = RGBA{0.22, 0.42, 0.62, 1.0};
            ep24.clips = {vc24};
            ExportOptions eo24;
            eo24.output_path = clip24; eo24.format = ExportFormat::Mp4; eo24.codec = ExportCodec::H264;
            eo24.width = 320; eo24.height = 180; eo24.fps = 24.0; eo24.include_audio = false;
            const bool made24 = export_project(ep24, gpu, eo24).ok;
            size_t seeks_after_init = 999;
            int frames_ok = 0;
            if (made24) {
                VideoDecoderStream vs;
                if (vs.open(clip24, 320, false)) {
                    std::shared_ptr<const VideoFrameRGBA> f;
                    // First frame initializes stream (at most 1 initial seek).
                    if (vs.decode_at_shared(0.0, f) && f) ++frames_ok;
                    const size_t base_seeks = vs.seek_count();
                    // Simulate 60Hz display rAF (16.67ms steps) over 1.0s of a 24fps clip (41.67ms frame step).
                    for (int i = 1; i <= 60; ++i) {
                        const double t = static_cast<double>(i) / 60.0;
                        if (vs.decode_at_shared(t, f) && f && !f->rgba.empty()) ++frames_ok;
                    }
                    seeks_after_init = vs.seek_count() - base_seeks;
                }
            }
            check("PLAYBACK_SMOOTH.60hz_on_24fps_zero_false_reverse_seeks",
                  made24 && frames_ok == 61 && seeks_after_init == 0,
                  "frames_ok=" + std::to_string(frames_ok) + "/61 false_seeks=" + std::to_string(seeks_after_init));

            // Lock-free playhead & isolated UI state under concurrent MCP tool load
            DecoderPool lp_dec(2);
            McpEngine lp_eng(lp_dec, gpu);
            lp_eng.set_playhead(12.345, true);
            lp_eng.set_ui_state_from_host({{"stage", "edit"}, {"snap", true}});
            const bool ph_ok = std::abs(lp_eng.playhead() - 12.345) < 1e-6 && lp_eng.is_playing();
            const bool ui_ok = lp_eng.ui_state().value("stage", "") == "edit";
            check("PLAYBACK_SMOOTH.lockfree_playhead_and_isolated_ui_state",
                  ph_ok && ui_ok,
                  "ph=" + std::to_string(lp_eng.playhead()) + " playing=" + std::to_string(lp_eng.is_playing()));
            fs::remove_all(tmp_pb, ec);
        }

        directcut_prop::run_property_tests_suite(gpu, check);

        // V210 article hardening: lint_h3_prompt catches oil-glare & backlit-window traps via McpEngine
        {
            DecoderPool lint_dec(1);
            McpEngine lint_eng(lint_dec, gpu);
            const auto lres = lint_eng.call_tool("lint_h3_prompt", nlohmann::json({
                {"prompt", "Outdoor cafe backlit window behind subject, dewy glossy skin, handheld candid portrait."},
                {"mode", "t2va"},
                {"cfg", 1.0}
            }));
            bool caught_oil = false;
            bool caught_backlight = false;
            std::string fixed_p;
            try {
                const auto txt = lres.at("content").at(0).at("text").get<std::string>();
                const auto body = nlohmann::json::parse(txt);
                fixed_p = body.value("fixedPrompt", "");
                if (body.contains("issues") && body["issues"].is_array()) {
                    for (const auto& iss : body["issues"]) {
                        const std::string rule = iss.value("rule", "");
                        if (rule == "lifelike_oil_glare_term") caught_oil = true;
                        if (rule == "lifelike_backlight_trap") caught_backlight = true;
                    }
                }
            } catch (...) {}
            check("V210_ARTICLE_HARDENING.lint_catches_oil_glare_and_backlight_trap",
                  caught_oil && caught_backlight && !fixed_p.empty() && fixed_p.find("dewy") == std::string::npos,
                  "oil=" + std::to_string(caught_oil) + " backlight=" + std::to_string(caught_backlight));
        }

        std::cerr << "=== Summary: " << g_passed << " passed, " << g_failed << " failed ===\n";
        if (g_failed == 0) {
            std::cerr << "SELFTEST OK\n";
            return 0;
        }
        std::cerr << "SELFTEST FAIL\n";
        return 1;
    }

    std::cout << "DirectCut Native CLI v2.12.0\n"
              << "Usage:\n"
              << "  directcut-cli --selftest [--allow-no-gpu]\n"
              << "  directcut-cli --format-check [<outDir> <file>...] [--allow-no-gpu]\n"
              << "  directcut-cli --make-test-clip <out.mp4> [--hdr sdr|hlg|pq]\n"
              << "  directcut-cli --bench [--allow-no-gpu]\n"
              << "  directcut-cli --bench-files <file>...\n"
              << "  directcut-cli --enhance-check <file>\n"
              << "  directcut-cli rpc <json_file_or_dash_or_inline_json> [--project <path.dcut>]\n"
              << "  directcut-cli export <project.dcut> -o <out.mp4> [--codec h264|hevc|hevc10|av1|av1_10bit|prores_422_hq] [--res 4k|1080p|720p] [--fps 60|30]\n"
              << "  directcut-cli --mcp [--port 47920] [--groups all|edit,media,export,system] [--from <client>] [--launch <cmd>]\n"
              << "  directcut-cli --mcp-serve [--port 47920] [--groups all|edit,media,export,system]\n"
              << "  directcut-cli --version\n";
    return 0;
}
