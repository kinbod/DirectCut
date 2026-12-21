// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/interchange_exporter.hpp"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <set>
#include <sstream>
#include <string_view>

#include "directcut/fcpxml_exporter.hpp"

#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#endif

namespace directcut {

namespace {

namespace fs = std::filesystem;

struct RateInfo {
    int timebase = 30;
    bool ntsc = false;
    double real_fps = 30.0;
    bool drop_frame = false;
};

RateInfo resolve_rate(double fps) {
    if (!std::isfinite(fps) || fps <= 0.0) {
        return {30, false, 30.0, false};
    }
    struct Cand {
        double target;
        RateInfo info;
    };
    static constexpr Cand kCands[] = {
        {23.976, {24, true,  24000.0 / 1001.0, false}},
        {24.0,   {24, false, 24.0,             false}},
        {25.0,   {25, false, 25.0,             false}},
        {29.97,  {30, true,  30000.0 / 1001.0, true}},
        {30.0,   {30, false, 30.0,             false}},
        {50.0,   {50, false, 50.0,             false}},
        {59.94,  {60, true,  60000.0 / 1001.0, true}},
        {60.0,   {60, false, 60.0,             false}},
    };
    const Cand* best = nullptr;
    double best_diff = 0.05;
    for (const auto& c : kCands) {
        const double d = std::abs(c.target - fps);
        if (d < best_diff) {
            best_diff = d;
            best = &c;
        }
    }
    if (best) return best->info;
    const double ef = effective_fps(fps);
    const int tb = std::max(1, static_cast<int>(std::llround(ef)));
    return {tb, false, ef, false};
}

std::string xml_escape(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 16);
    for (unsigned char ch : s) {
        if (ch < 0x20 && ch != '\t' && ch != '\n' && ch != '\r') continue;
        switch (ch) {
            case '&':  out += "&amp;"; break;
            case '<':  out += "&lt;"; break;
            case '>':  out += "&gt;"; break;
            case '"':  out += "&quot;"; break;
            case '\'': out += "&apos;"; break;
            default:   out.push_back(static_cast<char>(ch)); break;
        }
    }
    return out;
}

std::string sanitize_single_line(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    bool prev_space = false;
    for (unsigned char ch : s) {
        if (ch == '\r' || ch == '\n' || ch == '\t' || ch < 0x20) {
            if (!out.empty() && !prev_space) {
                out.push_back(' ');
                prev_space = true;
            }
            continue;
        }
        if (ch == ' ') {
            if (!out.empty() && !prev_space) {
                out.push_back(' ');
                prev_space = true;
            }
            continue;
        }
        out.push_back(static_cast<char>(ch));
        prev_space = false;
    }
    while (!out.empty() && out.back() == ' ') out.pop_back();
    return out;
}

std::string fmt_decimal(double v, int max_prec = 5) {
    if (!std::isfinite(v)) return "0";
    char buf[64];
    std::snprintf(buf, sizeof(buf), "%.*f", max_prec, v);
    std::string s(buf);
    if (s.find('.') != std::string::npos) {
        while (!s.empty() && s.back() == '0') s.pop_back();
        if (!s.empty() && s.back() == '.') s.pop_back();
    }
    if (s == "-0") return "0";
    return s;
}

fs::path utf8_to_path(const std::string& utf8) {
    return fs::path(std::u8string_view(
        reinterpret_cast<const char8_t*>(utf8.data()),
        utf8.size()));
}

std::string path_to_utf8(const fs::path& p) {
    const auto u8 = p.u8string();
    return std::string(reinterpret_cast<const char*>(u8.data()), u8.size());
}

bool write_utf8_file(const std::string& output_path, const std::string& content, std::string* err_out) {
    try {
        const fs::path p = utf8_to_path(output_path);
        if (p.has_parent_path()) {
            std::error_code ec;
            fs::create_directories(p.parent_path(), ec);
        }
        std::ofstream ofs(p, std::ios::binary | std::ios::trunc);
        if (!ofs) {
            if (err_out) *err_out = "Cannot open output file for writing";
            return false;
        }
        ofs.write(content.data(), static_cast<std::streamsize>(content.size()));
        if (!ofs.good()) {
            if (err_out) *err_out = "Failed writing output bytes";
            return false;
        }
        return true;
    } catch (const std::exception& e) {
        if (err_out) *err_out = e.what();
        return false;
    }
}

bool is_absolute_like_path(const std::string& norm) {
    if (norm.empty()) return false;
    if (norm[0] == '/') return true;
    // Windows drive letter like C:/...
    if (norm.size() >= 3 && std::isalpha(static_cast<unsigned char>(norm[0])) && norm[1] == ':' && norm[2] == '/') {
        return true;
    }
    return false;
}

std::string path_to_file_uri(const std::string& raw_path) {
    if (raw_path.rfind("file://", 0) == 0) return raw_path;
    std::string norm = raw_path;
    std::replace(norm.begin(), norm.end(), '\\', '/');
    std::string out = "file://";
    if (is_absolute_like_path(norm) && !norm.empty() && norm[0] != '/') {
        out.push_back('/');
    }
    static constexpr char kHex[] = "0123456789ABCDEF";
    for (unsigned char ch : norm) {
        const bool unreserved =
            (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') ||
            ch == '-' || ch == '_' || ch == '.' || ch == '~' || ch == '/' || ch == ':';
        if (unreserved) {
            out.push_back(static_cast<char>(ch));
        } else {
            out.push_back('%');
            out.push_back(kHex[(ch >> 4) & 0xF]);
            out.push_back(kHex[ch & 0xF]);
        }
    }
    return out;
}

std::string resolve_asset_path(
    const MediaAsset& asset,
    const std::unordered_map<std::string, std::string>* overrides) {
    if (overrides) {
        if (auto it = overrides->find(asset.id); it != overrides->end() && !it->second.empty()) {
            return it->second;
        }
        if (!asset.path.empty()) {
            if (auto it = overrides->find(asset.path); it != overrides->end() && !it->second.empty()) {
                return it->second;
            }
        }
    }
    if (!asset.path.empty()) return asset.path;
    if (asset.relative_path.has_value() && !asset.relative_path->empty()) return *asset.relative_path;
    return asset.name;
}

bool is_audio_track_audible(const Project& project, const Track& t) {
    if (t.muted) return false;
    bool any_solo = false;
    for (const auto& at : project.audio_tracks) {
        if (at.solo) {
            any_solo = true;
            break;
        }
    }
    return !any_solo || t.solo;
}

double db_to_linear(double db) {
    if (!std::isfinite(db)) return 1.0;
    if (db <= -90.0) return 0.0;
    return std::pow(10.0, std::clamp(db, -90.0, 24.0) / 20.0);
}

std::string format_timecode(int64_t total_frames, const RateInfo& rate) {
    if (total_frames < 0) total_frames = 0;
    const int64_t tb = std::max<int64_t>(1, rate.timebase);
    int64_t display_frames = total_frames;

    if (rate.drop_frame && (rate.timebase == 30 || rate.timebase == 60)) {
        const int64_t drop_frames = (rate.timebase == 60) ? 4 : 2;
        const int64_t frames_per_min = tb * 60 - drop_frames;
        const int64_t frames_per_10min = frames_per_min * 10 + drop_frames;
        const int64_t d = total_frames / frames_per_10min;
        const int64_t m = total_frames % frames_per_10min;
        if (m < drop_frames) {
            display_frames = total_frames + drop_frames * 9 * d;
        } else {
            display_frames = total_frames + drop_frames * 9 * d + drop_frames * ((m - drop_frames) / frames_per_min);
        }
    }

    const int64_t ff = display_frames % tb;
    const int64_t total_sec = display_frames / tb;
    const int64_t ss = total_sec % 60;
    const int64_t total_min = total_sec / 60;
    const int64_t mm = total_min % 60;
    const int64_t hh = (total_min / 60) % 100;

    char buf[32];
    std::snprintf(buf, sizeof(buf), "%02lld:%02lld:%02lld:%02lld",
                  static_cast<long long>(hh),
                  static_cast<long long>(mm),
                  static_cast<long long>(ss),
                  static_cast<long long>(ff));
    return buf;
}

std::string to_lower_ascii(std::string s) {
    for (char& ch : s) {
        if (static_cast<unsigned char>(ch) < 0x80) {
            ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
        }
    }
    return s;
}

std::string to_upper_ascii(std::string s) {
    for (char& ch : s) {
        if (static_cast<unsigned char>(ch) < 0x80) {
            ch = static_cast<char>(std::toupper(static_cast<unsigned char>(ch)));
        }
    }
    return s;
}

std::string normalize_edl_marker_color(const std::string& tint) {
    const std::string u = to_upper_ascii(sanitize_single_line(tint));
    if (u == "RED" || u == "BLUE" || u == "GREEN" || u == "YELLOW" ||
        u == "CYAN" || u == "MAGENTA" || u == "WHITE" || u == "BLACK") {
        return u;
    }
    return "YELLOW";
}

bool is_windows_reserved_stem(const std::string& stem_lower) {
    static constexpr const char* kReserved[] = {
        "con", "prn", "aux", "nul",
        "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9",
        "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"
    };
    for (const char* r : kReserved) {
        if (stem_lower == r) return true;
    }
    return false;
}

std::string sanitize_media_filename(const std::string& raw_name, size_t fallback_index) {
    const fs::path p = utf8_to_path(raw_name);
    std::string stem = path_to_utf8(p.stem());
    std::string ext = path_to_utf8(p.extension());

    auto clean_part = [](const std::string& in) -> std::string {
        std::string out;
        out.reserve(in.size());
        for (unsigned char ch : in) {
            if (ch < 0x20 || ch == '<' || ch == '>' || ch == ':' || ch == '"' ||
                ch == '/' || ch == '\\' || ch == '|' || ch == '?' || ch == '*') {
                out.push_back('_');
            } else {
                out.push_back(static_cast<char>(ch));
            }
        }
        return out;
    };

    stem = clean_part(stem);
    ext = clean_part(ext);

    while (!stem.empty() && (stem.back() == ' ' || stem.back() == '.')) stem.pop_back();
    while (!stem.empty() && (stem.front() == ' ' || stem.front() == '.')) stem.erase(stem.begin());
    while (!ext.empty() && (ext.back() == ' ' || ext.back() == '.')) ext.pop_back();

    // Prevent double-dot traversal tokens inside filenames.
    size_t pos = 0;
    while ((pos = stem.find("..", pos)) != std::string::npos) {
        stem.replace(pos, 2, "_");
    }

    if (stem.empty()) {
        stem = "media_" + std::to_string(fallback_index);
    }
    if (is_windows_reserved_stem(to_lower_ascii(stem))) {
        stem = "_" + stem;
    }
    // Keep filename bounded without splitting multi-byte UTF-8 sequences.
    constexpr size_t kMaxStemBytes = 80;
    if (stem.size() > kMaxStemBytes) {
        size_t cut = kMaxStemBytes;
        while (cut > 0 && (static_cast<unsigned char>(stem[cut]) & 0xC0) == 0x80) {
            --cut;
        }
        if (cut > 0) stem.resize(cut);
        else stem = "media_" + std::to_string(fallback_index);
    }
    if (ext.size() > 16) ext.clear();
    return stem + ext;
}

std::string make_unique_media_name(const std::string& candidate, std::set<std::string>& used_lower) {
    if (used_lower.insert(to_lower_ascii(candidate)).second) {
        return candidate;
    }
    const fs::path p = utf8_to_path(candidate);
    const std::string stem = path_to_utf8(p.stem());
    const std::string ext = path_to_utf8(p.extension());
    for (int i = 2; i < 100000; ++i) {
        const std::string next = stem + "_" + std::to_string(i) + ext;
        if (used_lower.insert(to_lower_ascii(next)).second) {
            return next;
        }
    }
    return stem + "_" + generate_uuid() + ext;
}

#ifndef _WIN32
std::string posix_shell_quote(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 2);
    out.push_back('\'');
    for (char ch : s) {
        if (ch == '\'') out += "'\\''";
        else out.push_back(ch);
    }
    out.push_back('\'');
    return out;
}
#endif

bool run_tar_create_zip(const fs::path& zip_path, const fs::path& staging_dir, std::string& err_out) {
#ifdef _WIN32
    std::wstring cmd = L"tar -a -c -f \"" + zip_path.wstring() + L"\" -C \"" + staging_dir.wstring() + L"\" .";
    std::vector<wchar_t> cmd_buf(cmd.begin(), cmd.end());
    cmd_buf.push_back(L'\0');

    STARTUPINFOW si{};
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_HIDE;
    PROCESS_INFORMATION pi{};

    const BOOL ok = CreateProcessW(
        nullptr,
        cmd_buf.data(),
        nullptr,
        nullptr,
        FALSE,
        CREATE_NO_WINDOW,
        nullptr,
        nullptr,
        &si,
        &pi);
    if (!ok) {
        err_out = "Failed to launch tar process (CreateProcessW error " + std::to_string(GetLastError()) + ")";
        return false;
    }
    WaitForSingleObject(pi.hProcess, INFINITE);
    DWORD exit_code = 1;
    GetExitCodeProcess(pi.hProcess, &exit_code);
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    if (exit_code != 0) {
        err_out = "tar exited with status " + std::to_string(exit_code);
        return false;
    }
    return true;
#else
    const std::string cmd =
        "tar -a -c -f " + posix_shell_quote(path_to_utf8(zip_path)) +
        " -C " + posix_shell_quote(path_to_utf8(staging_dir)) + " .";
    const int rc = std::system(cmd.c_str());
    if (rc != 0) {
        err_out = "tar exited with status " + std::to_string(rc);
        return false;
    }
    return true;
#endif
}

void write_rate_xml(std::ostringstream& xml, const RateInfo& rate, const char* indent) {
    xml << indent << "<rate>\n"
        << indent << "  <timebase>" << rate.timebase << "</timebase>\n"
        << indent << "  <ntsc>" << (rate.ntsc ? "TRUE" : "FALSE") << "</ntsc>\n"
        << indent << "</rate>\n";
}

double compute_median(std::vector<double> values) {
    if (values.empty()) return 0.0;
    std::sort(values.begin(), values.end());
    const size_t mid = values.size() / 2;
    if (values.size() % 2 == 1) return values[mid];
    return 0.5 * (values[mid - 1] + values[mid]);
}

} // namespace

// ============================================================================
// 1. FCP 7 XML (<xmeml version="4">)
// ============================================================================

std::string generate_fcp7_xmeml(
    const Project& project,
    const std::string& title,
    const std::unordered_map<std::string, std::string>* media_path_overrides) {
    const std::string seq_name = title.empty() ? "Untitled" : title;
    const RateInfo rate = resolve_rate(project.fps);
    const int width = std::max(2, project.width);
    const int height = std::max(2, project.height);
    const int64_t total_frames = std::max<int64_t>(
        1, time_to_frame_index(std::max(0.0, project.duration()), rate.real_fps));

    std::unordered_map<std::string, std::string> file_id_by_asset;
    std::set<std::string> emitted_file_ids;
    int next_file_num = 1;
    int next_item_num = 1;
    int next_trans_num = 1;

    auto emit_file_block = [&](std::ostringstream& xml, const MediaAsset& asset, int64_t fallback_dur_frames, const char* indent) {
        std::string file_id;
        if (auto it = file_id_by_asset.find(asset.id); it != file_id_by_asset.end()) {
            file_id = it->second;
        } else {
            file_id = "file-" + std::to_string(next_file_num++);
            file_id_by_asset[asset.id] = file_id;
        }
        if (emitted_file_ids.count(file_id)) {
            xml << indent << "<file id=\"" << file_id << "\"/>\n";
            return;
        }
        emitted_file_ids.insert(file_id);

        const std::string resolved_path = resolve_asset_path(asset, media_path_overrides);
        const std::string path_url = path_to_file_uri(resolved_path);
        const int64_t asset_frames = (asset.kind == MediaKind::Image)
            ? std::max<int64_t>(1, fallback_dur_frames)
            : std::max<int64_t>(1, std::max(fallback_dur_frames, time_to_frame_index(std::max(0.0, asset.duration), rate.real_fps)));
        const RateInfo asset_rate = (asset.kind == MediaKind::Video && asset.fps > 0.0)
            ? resolve_rate(asset.fps)
            : rate;

        xml << indent << "<file id=\"" << file_id << "\">\n"
            << indent << "  <name>" << xml_escape(asset.name.empty() ? resolved_path : asset.name) << "</name>\n"
            << indent << "  <pathurl>" << xml_escape(path_url) << "</pathurl>\n";
        write_rate_xml(xml, asset_rate, "              ");
        xml << indent << "  <duration>" << asset_frames << "</duration>\n"
            << indent << "  <media>\n";
        if (asset.kind == MediaKind::Video || asset.kind == MediaKind::Image) {
            const int aw = asset.width > 0 ? asset.width : width;
            const int ah = asset.height > 0 ? asset.height : height;
            xml << indent << "    <video>\n"
                << indent << "      <samplecharacteristics>\n";
            write_rate_xml(xml, asset_rate, "                    ");
            xml << indent << "        <width>" << aw << "</width>\n"
                << indent << "        <height>" << ah << "</height>\n"
                << indent << "      </samplecharacteristics>\n"
                << indent << "    </video>\n";
        }
        if (asset.kind == MediaKind::Audio || asset.has_audio) {
            xml << indent << "    <audio>\n"
                << indent << "      <samplecharacteristics>\n"
                << indent << "        <depth>16</depth>\n"
                << indent << "        <samplerate>48000</samplerate>\n"
                << indent << "      </samplecharacteristics>\n"
                << indent << "      <channelcount>2</channelcount>\n"
                << indent << "    </audio>\n";
        }
        xml << indent << "  </media>\n"
            << indent << "</file>\n";
    };

    std::ostringstream xml;
    xml << "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
        << "<!DOCTYPE xmeml>\n"
        << "<xmeml version=\"4\">\n"
        << "  <sequence id=\"sequence-1\">\n"
        << "    <name>" << xml_escape(seq_name) << "</name>\n"
        << "    <duration>" << total_frames << "</duration>\n";
    write_rate_xml(xml, rate, "    ");
    xml << "    <timecode>\n";
    write_rate_xml(xml, rate, "      ");
    xml << "      <string>00:00:00:00</string>\n"
        << "      <frame>0</frame>\n"
        << "      <displayformat>" << (rate.drop_frame ? "DF" : "NDF") << "</displayformat>\n"
        << "    </timecode>\n"
        << "    <media>\n"
        << "      <video>\n"
        << "        <format>\n"
        << "          <samplecharacteristics>\n";
    write_rate_xml(xml, rate, "            ");
    xml << "            <width>" << width << "</width>\n"
        << "            <height>" << height << "</height>\n"
        << "            <anamorphic>FALSE</anamorphic>\n"
        << "            <pixelaspectratio>square</pixelaspectratio>\n"
        << "            <fielddominance>none</fielddominance>\n"
        << "          </samplecharacteristics>\n"
        << "        </format>\n";

    // Emit video tracks
    for (const auto& track : project.video_tracks) {
        std::vector<const Clip*> tclips;
        for (const auto& c : project.clips) {
            if (c.track_id == track.id && c.kind != ClipKind::Audio && c.kind != ClipKind::Transition) {
                tclips.push_back(&c);
            }
        }
        std::stable_sort(tclips.begin(), tclips.end(), [](const Clip* a, const Clip* b) {
            return a->start < b->start;
        });

        xml << "        <track>\n";
        for (const auto* c : tclips) {
            const int64_t start_f = std::max<int64_t>(0, time_to_frame_index(std::max(0.0, c->start), rate.real_fps));
            const int64_t dur_f = std::max<int64_t>(1, time_to_frame_index(std::max(0.0, c->duration), rate.real_fps));
            const int64_t end_f = start_f + dur_f;
            const std::string enabled_str = track.hidden ? "FALSE" : "TRUE";

            if (c->transition_in.has_value()) {
                const int64_t t_frames = std::max<int64_t>(1, time_to_frame_index(std::max(0.0, c->transition_in->duration), rate.real_fps));
                const int64_t half = t_frames / 2;
                const int64_t t_start = std::max<int64_t>(0, start_f - half);
                const int64_t t_end = t_start + t_frames;
                xml << "          <transitionitem id=\"transitionitem-" << next_trans_num++ << "\">\n"
                    << "            <start>" << t_start << "</start>\n"
                    << "            <end>" << t_end << "</end>\n"
                    << "            <alignment>center</alignment>\n";
                write_rate_xml(xml, rate, "            ");
                xml << "            <effect>\n"
                    << "              <name>Cross Dissolve</name>\n"
                    << "              <effectid>Cross Dissolve</effectid>\n"
                    << "              <effectcategory>Dissolve</effectcategory>\n"
                    << "              <effecttype>transition</effecttype>\n"
                    << "              <mediatype>video</mediatype>\n"
                    << "            </effect>\n"
                    << "          </transitionitem>\n";
            }

            if (c->kind == ClipKind::Text) {
                const std::string label = c->text.text.empty() ? "Title" : c->text.text;
                xml << "          <generatoritem id=\"generatoritem-" << next_item_num++ << "\">\n"
                    << "            <name>" << xml_escape(label) << "</name>\n"
                    << "            <enabled>" << enabled_str << "</enabled>\n"
                    << "            <duration>" << dur_f << "</duration>\n";
                write_rate_xml(xml, rate, "            ");
                xml << "            <start>" << start_f << "</start>\n"
                    << "            <end>" << end_f << "</end>\n"
                    << "            <in>0</in>\n"
                    << "            <out>" << dur_f << "</out>\n"
                    << "            <effect>\n"
                    << "              <name>Text</name>\n"
                    << "              <effectid>Text</effectid>\n"
                    << "              <effectcategory>Text</effectcategory>\n"
                    << "              <effecttype>generator</effecttype>\n"
                    << "              <mediatype>video</mediatype>\n"
                    << "              <parameter authoringApp=\"PremierePro\">\n"
                    << "                <parameterid>str</parameterid>\n"
                    << "                <name>Text</name>\n"
                    << "                <value>" << xml_escape(c->text.text) << "</value>\n"
                    << "              </parameter>\n"
                    << "              <parameter authoringApp=\"PremierePro\">\n"
                    << "                <parameterid>fontname</parameterid>\n"
                    << "                <name>Font</name>\n"
                    << "                <value>" << xml_escape(c->text.font_name.empty() ? "Helvetica" : c->text.font_name) << "</value>\n"
                    << "              </parameter>\n"
                    << "              <parameter authoringApp=\"PremierePro\">\n"
                    << "                <parameterid>fontsize</parameterid>\n"
                    << "                <name>Size</name>\n"
                    << "                <value>" << fmt_decimal(c->text.size, 2) << "</value>\n"
                    << "              </parameter>\n"
                    << "            </effect>\n"
                    << "          </generatoritem>\n";
            } else if (c->kind == ClipKind::Solid || c->kind == ClipKind::Shape) {
                const std::string label = project.clip_name(*c);
                xml << "          <generatoritem id=\"generatoritem-" << next_item_num++ << "\">\n"
                    << "            <name>" << xml_escape(label) << "</name>\n"
                    << "            <enabled>" << enabled_str << "</enabled>\n"
                    << "            <duration>" << dur_f << "</duration>\n";
                write_rate_xml(xml, rate, "            ");
                xml << "            <start>" << start_f << "</start>\n"
                    << "            <end>" << end_f << "</end>\n"
                    << "            <in>0</in>\n"
                    << "            <out>" << dur_f << "</out>\n"
                    << "            <effect>\n"
                    << "              <name>Color</name>\n"
                    << "              <effectid>Color</effectid>\n"
                    << "              <effectcategory>Matte</effectcategory>\n"
                    << "              <effecttype>generator</effecttype>\n"
                    << "              <mediatype>video</mediatype>\n"
                    << "            </effect>\n"
                    << "          </generatoritem>\n";
            } else {
                // Video / Image
                const MediaAsset* asset = c->asset_id.has_value() ? project.find_asset(*c->asset_id) : nullptr;
                const bool is_image = (c->kind == ClipKind::Image) || (asset && asset->kind == MediaKind::Image);
                const int64_t in_f = is_image ? 0 : std::max<int64_t>(0, time_to_frame_index(std::max(0.0, c->source_start), rate.real_fps));
                const int64_t src_dur_f = (is_image || c->is_freeze())
                    ? dur_f
                    : std::max<int64_t>(1, time_to_frame_index(std::max(0.0, c->source_length()), rate.real_fps));
                const int64_t out_f = in_f + src_dur_f;
                const int64_t item_dur_f = asset
                    ? std::max(out_f, is_image ? dur_f : time_to_frame_index(std::max(0.0, asset->duration), rate.real_fps))
                    : out_f;
                const std::string label = project.clip_name(*c);

                xml << "          <clipitem id=\"clipitem-" << next_item_num++ << "\">\n"
                    << "            <name>" << xml_escape(label) << "</name>\n"
                    << "            <enabled>" << enabled_str << "</enabled>\n"
                    << "            <duration>" << item_dur_f << "</duration>\n";
                write_rate_xml(xml, rate, "            ");
                xml << "            <start>" << start_f << "</start>\n"
                    << "            <end>" << end_f << "</end>\n"
                    << "            <in>" << in_f << "</in>\n"
                    << "            <out>" << out_f << "</out>\n";
                if (asset) {
                    emit_file_block(xml, *asset, item_dur_f, "            ");
                }
                xml << "          </clipitem>\n";
            }
        }
        xml << "        </track>\n";
    }

    xml << "      </video>\n"
        << "      <audio>\n"
        << "        <numOutputChannels>2</numOutputChannels>\n"
        << "        <format>\n"
        << "          <samplecharacteristics>\n"
        << "            <depth>16</depth>\n"
        << "            <samplerate>48000</samplerate>\n"
        << "          </samplecharacteristics>\n"
        << "        </format>\n";

    // Emit audible audio tracks only (skip muted or non-solo tracks when any track is solo)
    for (const auto& track : project.audio_tracks) {
        if (!is_audio_track_audible(project, track)) continue;
        std::vector<const Clip*> tclips;
        for (const auto& c : project.clips) {
            if (c.track_id == track.id && c.kind == ClipKind::Audio) {
                tclips.push_back(&c);
            }
        }
        std::stable_sort(tclips.begin(), tclips.end(), [](const Clip* a, const Clip* b) {
            return a->start < b->start;
        });

        xml << "        <track>\n";
        for (const auto* c : tclips) {
            const int64_t start_f = std::max<int64_t>(0, time_to_frame_index(std::max(0.0, c->start), rate.real_fps));
            const int64_t dur_f = std::max<int64_t>(1, time_to_frame_index(std::max(0.0, c->duration), rate.real_fps));
            const int64_t end_f = start_f + dur_f;
            const int64_t in_f = std::max<int64_t>(0, time_to_frame_index(std::max(0.0, c->source_start), rate.real_fps));
            const int64_t src_dur_f = c->is_freeze()
                ? dur_f
                : std::max<int64_t>(1, time_to_frame_index(std::max(0.0, c->source_length()), rate.real_fps));
            const int64_t out_f = in_f + src_dur_f;
            const MediaAsset* asset = c->asset_id.has_value() ? project.find_asset(*c->asset_id) : nullptr;
            const int64_t item_dur_f = asset
                ? std::max(out_f, time_to_frame_index(std::max(0.0, asset->duration), rate.real_fps))
                : out_f;
            const std::string label = project.clip_name(*c);
            const double linear_gain = db_to_linear(c->gain_db + track.gain_db);
            const double max_val = std::max(3.98109, linear_gain);

            xml << "          <clipitem id=\"clipitem-" << next_item_num++ << "\">\n"
                << "            <name>" << xml_escape(label) << "</name>\n"
                << "            <enabled>TRUE</enabled>\n"
                << "            <duration>" << item_dur_f << "</duration>\n";
            write_rate_xml(xml, rate, "            ");
            xml << "            <start>" << start_f << "</start>\n"
                << "            <end>" << end_f << "</end>\n"
                << "            <in>" << in_f << "</in>\n"
                << "            <out>" << out_f << "</out>\n";
            if (asset) {
                emit_file_block(xml, *asset, item_dur_f, "            ");
            }
            xml << "            <sourcetrack>\n"
                << "              <mediatype>audio</mediatype>\n"
                << "              <trackindex>1</trackindex>\n"
                << "            </sourcetrack>\n"
                << "            <filter>\n"
                << "              <effect>\n"
                << "                <name>Audio Levels</name>\n"
                << "                <effectid>audiolevels</effectid>\n"
                << "                <effectcategory>audiolevels</effectcategory>\n"
                << "                <effecttype>audiolevels</effecttype>\n"
                << "                <mediatype>audio</mediatype>\n"
                << "                <parameter authoringApp=\"PremierePro\">\n"
                << "                  <parameterid>level</parameterid>\n"
                << "                  <name>Level</name>\n"
                << "                  <valuemin>0</valuemin>\n"
                << "                  <valuemax>" << fmt_decimal(max_val, 5) << "</valuemax>\n"
                << "                  <value>" << fmt_decimal(linear_gain, 5) << "</value>\n"
                << "                </parameter>\n"
                << "              </effect>\n"
                << "            </filter>\n"
                << "          </clipitem>\n";
        }
        xml << "        </track>\n";
    }

    xml << "      </audio>\n"
        << "    </media>\n";

    // Emit project markers
    if (project.markers.has_value() && !project.markers->empty()) {
        std::vector<const Marker*> sorted_markers;
        sorted_markers.reserve(project.markers->size());
        for (const auto& m : *project.markers) sorted_markers.push_back(&m);
        std::stable_sort(sorted_markers.begin(), sorted_markers.end(), [](const Marker* a, const Marker* b) {
            return a->time < b->time;
        });
        for (const auto* m : sorted_markers) {
            const int64_t mf = std::max<int64_t>(0, time_to_frame_index(std::max(0.0, m->time), rate.real_fps));
            const std::string mname = m->name.empty() ? "Marker" : m->name;
            xml << "    <marker>\n"
                << "      <comment>" << xml_escape(m->tint) << "</comment>\n"
                << "      <name>" << xml_escape(mname) << "</name>\n"
                << "      <in>" << mf << "</in>\n"
                << "      <out>-1</out>\n"
                << "    </marker>\n";
        }
    }

    xml << "  </sequence>\n"
        << "</xmeml>\n";
    return xml.str();
}

bool export_fcp7_xmeml(
    const Project& project,
    const std::string& title,
    const std::string& output_path,
    std::string* err_out,
    const std::unordered_map<std::string, std::string>* media_path_overrides) {
    try {
        const std::string xml = generate_fcp7_xmeml(project, title, media_path_overrides);
        return write_utf8_file(output_path, xml, err_out);
    } catch (const std::exception& e) {
        if (err_out) *err_out = e.what();
        return false;
    }
}

// ============================================================================
// 2. CMX3600 EDL (.edl)
// ============================================================================

std::string generate_cmx3600_edl(const Project& project, const std::string& title) {
    const std::string clean_title = sanitize_single_line(title.empty() ? "Untitled" : title);
    const RateInfo rate = resolve_rate(project.fps);

    const std::string primary_video_id = project.video_tracks.empty() ? "" : project.video_tracks[0].id;
    std::string primary_audio_id;
    for (const auto& at : project.audio_tracks) {
        if (is_audio_track_audible(project, at)) {
            primary_audio_id = at.id;
            break;
        }
    }

    struct EdlEvent {
        const Clip* clip = nullptr;
        bool is_audio = false;
        size_t orig_index = 0;
    };

    std::vector<EdlEvent> events;
    for (size_t i = 0; i < project.clips.size(); ++i) {
        const auto& c = project.clips[i];
        if (c.kind == ClipKind::Transition) continue;
        if (c.kind == ClipKind::Audio) {
            if (!primary_audio_id.empty() && c.track_id == primary_audio_id) {
                events.push_back({&c, true, i});
            }
        } else {
            if (primary_video_id.empty() || c.track_id == primary_video_id) {
                events.push_back({&c, false, i});
            }
        }
    }

    std::stable_sort(events.begin(), events.end(), [](const EdlEvent& a, const EdlEvent& b) {
        if (std::abs(a.clip->start - b.clip->start) > 1e-6) {
            return a.clip->start < b.clip->start;
        }
        if (a.is_audio != b.is_audio) return !a.is_audio;
        return a.orig_index < b.orig_index;
    });

    std::ostringstream edl;
    edl << "TITLE: " << (clean_title.empty() ? "Untitled" : clean_title) << "\n"
        << "FCM: " << (rate.drop_frame ? "DROP FRAME" : "NON-DROP FRAME") << "\n\n";

    int event_num = 1;
    for (const auto& ev : events) {
        const Clip& c = *ev.clip;
        const MediaAsset* asset = c.asset_id.has_value() ? project.find_asset(*c.asset_id) : nullptr;
        const bool is_image = (c.kind == ClipKind::Image) || (asset && asset->kind == MediaKind::Image);
        const int64_t rec_in_f = std::max<int64_t>(0, time_to_frame_index(std::max(0.0, c.start), rate.real_fps));
        const int64_t rec_dur_f = std::max<int64_t>(1, time_to_frame_index(std::max(0.0, c.duration), rate.real_fps));
        const int64_t rec_out_f = rec_in_f + rec_dur_f;

        const int64_t src_in_f = is_image ? 0 : std::max<int64_t>(0, time_to_frame_index(std::max(0.0, c.source_start), rate.real_fps));
        const int64_t src_dur_f = (is_image || c.is_freeze())
            ? rec_dur_f
            : std::max<int64_t>(1, time_to_frame_index(std::max(0.0, c.source_length()), rate.real_fps));
        const int64_t src_out_f = src_in_f + src_dur_f;

        char num_buf[16];
        std::snprintf(num_buf, sizeof(num_buf), "%03d", event_num++);
        const char* track_code = ev.is_audio ? "A    " : "V    ";

        std::string edit_code;
        if (c.transition_in.has_value()) {
            const int64_t t_frames = std::clamp<int64_t>(
                time_to_frame_index(std::max(0.0, c.transition_in->duration), rate.real_fps), 1, 999);
            char tr_buf[16];
            std::snprintf(tr_buf, sizeof(tr_buf), "D    %03lld", static_cast<long long>(t_frames));
            edit_code = tr_buf;
        } else {
            edit_code = "C       ";
        }

        edl << num_buf << "  AX       " << track_code << " " << edit_code << " "
            << format_timecode(src_in_f, rate) << " "
            << format_timecode(src_out_f, rate) << " "
            << format_timecode(rec_in_f, rate) << " "
            << format_timecode(rec_out_f, rate) << "\n";

        const std::string clip_label = sanitize_single_line(project.clip_name(c));
        edl << "* FROM CLIP NAME: " << (clip_label.empty() ? "Clip" : clip_label) << "\n";

        if (asset) {
            const std::string src_file = sanitize_single_line(
                !asset->path.empty() ? asset->path
                : (asset->relative_path.has_value() ? *asset->relative_path : asset->name));
            if (!src_file.empty()) {
                edl << "* SOURCE FILE: " << src_file << "\n";
            }
        }
        edl << "\n";
    }

    if (project.markers.has_value() && !project.markers->empty()) {
        std::vector<const Marker*> sorted_markers;
        sorted_markers.reserve(project.markers->size());
        for (const auto& m : *project.markers) sorted_markers.push_back(&m);
        std::stable_sort(sorted_markers.begin(), sorted_markers.end(), [](const Marker* a, const Marker* b) {
            return a->time < b->time;
        });
        for (const auto* m : sorted_markers) {
            const int64_t mf = std::max<int64_t>(0, time_to_frame_index(std::max(0.0, m->time), rate.real_fps));
            const std::string color = normalize_edl_marker_color(m->tint);
            const std::string label = sanitize_single_line(m->name.empty() ? "Marker" : m->name);
            edl << "* LOC: " << format_timecode(mf, rate) << " " << color << "  " << label << "\n";
        }
    }

    return edl.str();
}

bool export_cmx3600_edl(
    const Project& project,
    const std::string& title,
    const std::string& output_path,
    std::string* err_out) {
    try {
        const std::string edl = generate_cmx3600_edl(project, title);
        return write_utf8_file(output_path, edl, err_out);
    } catch (const std::exception& e) {
        if (err_out) *err_out = e.what();
        return false;
    }
}

// ============================================================================
// 3. Interchange Bundle ZIP
// ============================================================================

InterchangeBundleResult export_interchange_bundle_zip(
    const Project& project,
    const std::string& title,
    const std::string& zip_output_path,
    bool copy_media,
    uint64_t max_single_media_bytes) {
    InterchangeBundleResult result;
    result.zip_path = zip_output_path;

    if (zip_output_path.empty()) {
        result.error = "ZIP output path is empty";
        return result;
    }

    fs::path staging_dir;
    auto cleanup_staging = [&]() {
        if (!staging_dir.empty()) {
            std::error_code ec;
            fs::remove_all(staging_dir, ec);
        }
    };

    try {
        std::error_code ec;
        const fs::path temp_root = fs::temp_directory_path(ec);
        if (ec) {
            result.error = "Cannot locate system temp directory: " + ec.message();
            return result;
        }
        staging_dir = temp_root / utf8_to_path("directcut_interchange_" + generate_uuid());
        fs::create_directories(staging_dir, ec);
        if (ec) {
            result.error = "Cannot create temporary staging directory: " + ec.message();
            return result;
        }

        std::unordered_map<std::string, std::string> media_overrides;
        if (copy_media) {
            const fs::path media_dir = staging_dir / "Media";
            std::set<std::string> used_names_lower;
            std::unordered_map<std::string, std::string> copied_by_canonical;
            size_t fallback_idx = 1;

            for (const auto& asset : project.assets) {
                if (asset.path.empty()) continue;
                const fs::path src = utf8_to_path(asset.path);
                std::error_code stat_ec;
                if (!fs::exists(src, stat_ec) || stat_ec) continue;
                if (!fs::is_regular_file(src, stat_ec) || stat_ec) continue;
                const uint64_t fsize = fs::file_size(src, stat_ec);
                if (stat_ec || fsize > max_single_media_bytes) continue;

                std::error_code canon_ec;
                const fs::path canon = fs::weakly_canonical(src, canon_ec);
                const std::string canon_key = to_lower_ascii(path_to_utf8(canon_ec ? src : canon));

                if (auto prev = copied_by_canonical.find(canon_key); prev != copied_by_canonical.end()) {
                    media_overrides[asset.id] = prev->second;
                    media_overrides[asset.path] = prev->second;
                    continue;
                }

                if (!fs::exists(media_dir, stat_ec)) {
                    fs::create_directories(media_dir, stat_ec);
                    if (stat_ec) continue;
                }

                const std::string base_name = asset.name.empty() ? path_to_utf8(src.filename()) : asset.name;
                std::string safe_name = sanitize_media_filename(base_name, fallback_idx++);
                // Preserve real file extension if asset.name did not include one.
                if (utf8_to_path(safe_name).extension().empty() && !src.extension().empty()) {
                    safe_name = sanitize_media_filename(safe_name + path_to_utf8(src.extension()), fallback_idx);
                }
                const std::string unique_name = make_unique_media_name(safe_name, used_names_lower);
                const fs::path dst = media_dir / utf8_to_path(unique_name);

                std::error_code copy_ec;
                fs::copy_file(src, dst, fs::copy_options::overwrite_existing, copy_ec);
                if (copy_ec) continue;

                const std::string rel = "Media/" + unique_name;
                copied_by_canonical[canon_key] = rel;
                media_overrides[asset.id] = rel;
                media_overrides[asset.path] = rel;
                result.copied_media_count += 1;
            }
        }

        const auto* overrides_ptr = media_overrides.empty() ? nullptr : &media_overrides;

        // Build a lightweight copy with relative media paths for FCPXML 1.10 generation.
        Project fcpxml_project = project;
        if (!media_overrides.empty()) {
            for (auto& a : fcpxml_project.assets) {
                if (auto it = media_overrides.find(a.id); it != media_overrides.end()) {
                    a.path = it->second;
                    a.relative_path = it->second;
                }
            }
        }

        const std::string seq_title = title.empty() ? "Untitled" : title;
        std::string io_err;
        const std::string fcpxml_content = generate_fcpxml_1_10(fcpxml_project, seq_title);
        if (!write_utf8_file(path_to_utf8(staging_dir / result.fcpxml_name), fcpxml_content, &io_err)) {
            result.error = "Failed to write " + result.fcpxml_name + ": " + io_err;
            cleanup_staging();
            return result;
        }

        const std::string fcp7_content = generate_fcp7_xmeml(project, seq_title, overrides_ptr);
        if (!write_utf8_file(path_to_utf8(staging_dir / result.fcp7_xml_name), fcp7_content, &io_err)) {
            result.error = "Failed to write " + result.fcp7_xml_name + ": " + io_err;
            cleanup_staging();
            return result;
        }

        const std::string edl_content = generate_cmx3600_edl(project, seq_title);
        if (!write_utf8_file(path_to_utf8(staging_dir / result.edl_name), edl_content, &io_err)) {
            result.error = "Failed to write " + result.edl_name + ": " + io_err;
            cleanup_staging();
            return result;
        }

        std::ostringstream readme;
        readme << "DirectCut Interchange Bundle\n"
               << "Author: Fang Zhiwei (@superfang119)\n"
               << "Sequence: " << sanitize_single_line(seq_title) << "\n"
               << "Resolution: " << std::max(2, project.width) << "x" << std::max(2, project.height) << "\n"
               << "FPS: " << fmt_decimal(effective_fps(project.fps), 3) << "\n"
               << "Copied Media Files: " << result.copied_media_count << "\n\n"
               << "Included Timeline Formats:\n"
               << "- " << result.fcpxml_name << "   (Final Cut Pro XML 1.10 / DaVinci Resolve)\n"
               << "- " << result.fcp7_xml_name << " (FCP 7 XMEML v4 / Adobe Premiere Pro / DaVinci Resolve)\n"
               << "- " << result.edl_name << "      (CMX3600 EDL / Conform & Grading)\n\n"
               << "Notes:\n"
               << "- If Media/ is present, relink clips to the bundled Media folder on import.\n"
               << "- Uncopied oversized or missing files retain their original references.\n";
        if (!write_utf8_file(path_to_utf8(staging_dir / "README.txt"), readme.str(), &io_err)) {
            result.error = "Failed to write README.txt: " + io_err;
            cleanup_staging();
            return result;
        }

        const fs::path zip_p = utf8_to_path(zip_output_path);
        if (zip_p.has_parent_path()) {
            fs::create_directories(zip_p.parent_path(), ec);
            ec.clear();
        }
        if (fs::exists(zip_p, ec)) {
            fs::remove(zip_p, ec);
            ec.clear();
        }

        std::string tar_err;
        if (!run_tar_create_zip(zip_p, staging_dir, tar_err)) {
            result.error = tar_err;
            cleanup_staging();
            return result;
        }

        if (!fs::exists(zip_p, ec) || ec) {
            result.error = "Output ZIP archive was not created";
            cleanup_staging();
            return result;
        }
        const uint64_t zsize = fs::file_size(zip_p, ec);
        if (ec || zsize == 0) {
            result.error = "Output ZIP archive is empty";
            cleanup_staging();
            return result;
        }

        result.zip_bytes = zsize;
        result.ok = true;
    } catch (const std::exception& e) {
        result.error = e.what();
        result.ok = false;
    }

    cleanup_staging();
    return result;
}

// ============================================================================
// 4. Cross-Model Median Color Match Pure Algorithm
// ============================================================================

ClipColorSample measure_rgba_color_sample(
    const std::string& clip_id,
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height) {
    ClipColorSample sample;
    sample.clip_id = clip_id;
    if (!rgba || width == 0 || height == 0) {
        return sample;
    }

    const uint64_t total_pixels = static_cast<uint64_t>(width) * static_cast<uint64_t>(height);
    const uint32_t step = (total_pixels > 16384ull)
        ? std::max<uint32_t>(1u, static_cast<uint32_t>(std::sqrt(static_cast<double>(total_pixels) / 16384.0)))
        : 1u;

    double sum_luma = 0.0;
    double sum_luma_sq = 0.0;
    double sum_sat = 0.0;
    double sum_rb = 0.0;
    double sum_gm = 0.0;
    uint64_t count = 0;

    for (uint32_t y = 0; y < height; y += step) {
        const size_t row_off = static_cast<size_t>(y) * static_cast<size_t>(width) * 4u;
        for (uint32_t x = 0; x < width; x += step) {
            const size_t idx = row_off + static_cast<size_t>(x) * 4u;
            const uint8_t a = rgba[idx + 3];
            if (a <= 16) continue;

            const double r = static_cast<double>(rgba[idx + 0]) / 255.0;
            const double g = static_cast<double>(rgba[idx + 1]) / 255.0;
            const double b = static_cast<double>(rgba[idx + 2]) / 255.0;

            const double luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            const double mx = std::max({r, g, b});
            const double mn = std::min({r, g, b});
            const double sat = (mx > 1e-4) ? ((mx - mn) / mx) : 0.0;
            const double rb = r - b;
            const double gm = g - 0.5 * (r + b);

            sum_luma += luma;
            sum_luma_sq += luma * luma;
            sum_sat += sat;
            sum_rb += rb;
            sum_gm += gm;
            ++count;
        }
    }

    if (count == 0) {
        return sample;
    }

    const double inv_n = 1.0 / static_cast<double>(count);
    sample.mean_luma = sum_luma * inv_n;
    const double variance = std::max(0.0, sum_luma_sq * inv_n - sample.mean_luma * sample.mean_luma);
    sample.std_luma = std::sqrt(variance);
    sample.mean_sat = sum_sat * inv_n;
    sample.rb_balance = sum_rb * inv_n;
    sample.gm_balance = sum_gm * inv_n;
    return sample;
}

std::vector<ClipColorMatchPlan> compute_color_match_grades(
    const std::vector<ClipColorSample>& samples,
    const std::string& reference_clip_id,
    double strength) {
    std::vector<ClipColorMatchPlan> plans;
    if (samples.empty()) return plans;

    const double k = std::isfinite(strength) ? std::clamp(strength, 0.0, 1.0) : 0.75;

    ClipColorSample target;
    bool has_explicit_ref = false;
    if (!reference_clip_id.empty()) {
        for (const auto& s : samples) {
            if (s.clip_id == reference_clip_id) {
                target = s;
                has_explicit_ref = true;
                break;
            }
        }
    }
    if (!has_explicit_ref) {
        std::vector<double> lumas, stds, sats, rbs, gms;
        lumas.reserve(samples.size());
        stds.reserve(samples.size());
        sats.reserve(samples.size());
        rbs.reserve(samples.size());
        gms.reserve(samples.size());
        for (const auto& s : samples) {
            lumas.push_back(std::clamp(s.mean_luma, 0.0, 1.0));
            stds.push_back(std::clamp(s.std_luma, 0.0, 1.0));
            sats.push_back(std::clamp(s.mean_sat, 0.0, 1.0));
            rbs.push_back(std::clamp(s.rb_balance, -1.0, 1.0));
            gms.push_back(std::clamp(s.gm_balance, -1.0, 1.0));
        }
        target.mean_luma = compute_median(std::move(lumas));
        target.std_luma = compute_median(std::move(stds));
        target.mean_sat = compute_median(std::move(sats));
        target.rb_balance = compute_median(std::move(rbs));
        target.gm_balance = compute_median(std::move(gms));
    }

    plans.reserve(samples.size());
    for (const auto& s : samples) {
        ClipColorMatchPlan plan;
        plan.clip_id = s.clip_id;

        if (has_explicit_ref && s.clip_id == reference_clip_id) {
            plans.push_back(std::move(plan));
            continue;
        }

        const double dl = target.mean_luma - s.mean_luma;
        const double dc = target.std_luma - s.std_luma;
        const double ds = target.mean_sat - s.mean_sat;
        const double drb = target.rb_balance - s.rb_balance;
        const double dgm = target.gm_balance - s.gm_balance;

        plan.delta_luma = dl;
        plan.delta_contrast = dc;
        plan.delta_sat = ds;
        plan.delta_temp = drb;

        const double ref_l = std::clamp(target.mean_luma, 0.05, 0.95);
        const double cur_l = std::clamp(s.mean_luma, 0.05, 0.95);
        const double raw_exp = std::log2(ref_l / cur_l);

        plan.matched_grade.exposure = std::clamp(raw_exp, -0.65, 0.65) * k;
        plan.matched_grade.contrast = std::clamp(dc * 120.0, -22.0, 22.0) * k;
        plan.matched_grade.saturation = std::clamp(ds * 100.0, -28.0, 28.0) * k;
        plan.matched_grade.temperature = std::clamp(drb * 120.0, -22.0, 22.0) * k;
        // ColorGrade::apply_rgb subtracts tint from green channel (g -= ti).
        plan.matched_grade.tint = std::clamp(-dgm * 120.0, -12.0, 12.0) * k;

        plans.push_back(std::move(plan));
    }

    return plans;
}

// ============================================================================
// 5. Short BGM Bar-Aligned Seamless Loop Segment Planner
// ============================================================================

BgmBarFitResult plan_bar_aligned_bgm_segments(
    double source_duration_sec,
    double target_duration_sec,
    double bpm,
    int beats_per_bar,
    double first_downbeat_sec,
    double boundary_fade_sec,
    double outro_fade_sec) {
    BgmBarFitResult res;
    res.bpm = (std::isfinite(bpm) && bpm > 0.0) ? std::clamp(bpm, 30.0, 300.0) : 120.0;
    res.beats_per_bar = std::clamp(beats_per_bar, 1, 16);
    res.bar_duration_sec = (60.0 / res.bpm) * static_cast<double>(res.beats_per_bar);
    res.target_duration_sec = (std::isfinite(target_duration_sec) && target_duration_sec > 0.0) ? target_duration_sec : 0.0;

    const double src = (std::isfinite(source_duration_sec) && source_duration_sec > 0.0) ? source_duration_sec : 0.0;
    if (res.target_duration_sec <= 1e-6 || src <= 1e-6) {
        res.loop_count = 0;
        return res;
    }

    const double b_fade = (std::isfinite(boundary_fade_sec) && boundary_fade_sec > 0.0) ? boundary_fade_sec : 0.0;
    const double o_fade = (std::isfinite(outro_fade_sec) && outro_fade_sec > 0.0) ? outro_fade_sec : 0.0;

    // Single-segment path when source already covers target duration.
    if (src >= res.target_duration_sec - 1e-6) {
        BgmBarSegmentPlan seg;
        seg.timeline_start = 0.0;
        seg.duration = res.target_duration_sec;
        seg.source_start = 0.0;
        seg.fade_in = 0.0;
        seg.fade_out = std::min(o_fade, res.target_duration_sec);
        seg.bars = std::max(1, static_cast<int>(std::llround(res.target_duration_sec / res.bar_duration_sec)));
        res.segments.push_back(seg);
        res.loop_count = 1;
        return res;
    }

    const double downbeat = (std::isfinite(first_downbeat_sec) && first_downbeat_sec >= 0.0 && first_downbeat_sec < src)
        ? first_downbeat_sec
        : 0.0;
    const double usable_span = src - downbeat;
    const int usable_bars = static_cast<int>(std::floor((usable_span + 1e-6) / res.bar_duration_sec));

    double loop_src_start = 0.0;
    double loop_len = src;
    int loop_bars = 1;
    if (usable_bars >= 1) {
        loop_src_start = downbeat;
        loop_len = static_cast<double>(usable_bars) * res.bar_duration_sec;
        loop_bars = usable_bars;
    }

    double cursor = 0.0;
    while (res.target_duration_sec - cursor > 1e-6) {
        const double remaining = res.target_duration_sec - cursor;
        const bool is_full = remaining >= loop_len - 1e-6;
        const double seg_dur = is_full ? loop_len : remaining;

        if (!res.segments.empty() && seg_dur < 1e-4) {
            res.segments.back().duration += seg_dur;
            break;
        }

        BgmBarSegmentPlan seg;
        seg.timeline_start = cursor;
        seg.duration = seg_dur;
        seg.source_start = loop_src_start;
        seg.bars = is_full
            ? loop_bars
            : std::max(1, static_cast<int>(std::llround(seg_dur / res.bar_duration_sec)));
        res.segments.push_back(seg);
        cursor += seg_dur;
    }

    const size_t n = res.segments.size();
    for (size_t i = 0; i < n; ++i) {
        auto& seg = res.segments[i];
        const bool is_first = (i == 0);
        const bool is_last = (i + 1 == n);

        if (!is_first) {
            seg.fade_in = std::min(b_fade, seg.duration * 0.45);
        } else {
            seg.fade_in = 0.0;
        }

        const double max_out = std::max(0.0, seg.duration - seg.fade_in);
        if (is_last) {
            seg.fade_out = std::min(o_fade, max_out);
        } else {
            seg.fade_out = std::min({b_fade, seg.duration * 0.45, max_out});
        }
    }

    res.loop_count = static_cast<int>(n);
    return res;
}

} // namespace directcut
