// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/ai_engine.hpp"
#include "directcut/media_engine.hpp"
#include "directcut/room_io.hpp"
#include "directcut/str_util.hpp"

#include <sherpa-onnx/c-api/c-api.h>

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <utility>
#include <vector>

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <dlfcn.h>
#endif

namespace fs = std::filesystem;

namespace directcut {

namespace {

#ifdef _WIN32
std::wstring sherpa_utf8_to_wide(const std::string& s) {
    if (s.empty()) return {};
    const int need = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), nullptr, 0);
    if (need <= 0) return {};
    std::wstring w(static_cast<size_t>(need), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), w.data(), need);
    return w;
}

std::string sherpa_wide_to_utf8(const std::wstring& w) {
    if (w.empty()) return {};
    const int need = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), static_cast<int>(w.size()), nullptr, 0, nullptr, nullptr);
    if (need <= 0) return {};
    std::string out(static_cast<size_t>(need), '\0');
    WideCharToMultiByte(CP_UTF8, 0, w.c_str(), static_cast<int>(w.size()), out.data(), need, nullptr, nullptr);
    return out;
}

// Convert non-ASCII Windows paths via GetShortPathNameW when available so sherpa-onnx C-API fopen/ifstream never fails on CJK usernames.
std::string sherpa_fs_path_arg(const fs::path& p) {
    const std::string u8 = path_to_utf8(p);
    bool ascii = true;
    for (unsigned char ch : u8) {
        if (ch >= 0x80u) { ascii = false; break; }
    }
    if (ascii) return u8;
    const std::wstring wp = p.wstring();
    const DWORD need = GetShortPathNameW(wp.c_str(), nullptr, 0);
    if (need > 0 && need < 4096) {
        std::wstring short_w(need, L'\0');
        const DWORD got = GetShortPathNameW(wp.c_str(), short_w.data(), need);
        if (got > 0 && got < need) {
            short_w.resize(got);
            return sherpa_wide_to_utf8(short_w);
        }
    }
    return u8;
}
#else
std::string sherpa_fs_path_arg(const fs::path& p) {
    return path_to_utf8(p);
}
#endif

struct SherpaCApiTable {
    const char* (*GetVersionStr)() = nullptr;
    const SherpaOnnxOfflineRecognizer* (*CreateOfflineRecognizer)(const SherpaOnnxOfflineRecognizerConfig*) = nullptr;
    void (*DestroyOfflineRecognizer)(const SherpaOnnxOfflineRecognizer*) = nullptr;
    const SherpaOnnxOfflineStream* (*CreateOfflineStream)(const SherpaOnnxOfflineRecognizer*) = nullptr;
    void (*DestroyOfflineStream)(const SherpaOnnxOfflineStream*) = nullptr;
    void (*AcceptWaveformOffline)(const SherpaOnnxOfflineStream*, int32_t, const float*, int32_t) = nullptr;
    void (*DecodeOfflineStream)(const SherpaOnnxOfflineRecognizer*, const SherpaOnnxOfflineStream*) = nullptr;
    const SherpaOnnxOfflineRecognizerResult* (*GetOfflineStreamResult)(const SherpaOnnxOfflineStream*) = nullptr;
    void (*DestroyOfflineRecognizerResult)(const SherpaOnnxOfflineRecognizerResult*) = nullptr;

    bool complete() const {
        return CreateOfflineRecognizer && DestroyOfflineRecognizer &&
               CreateOfflineStream && DestroyOfflineStream &&
               AcceptWaveformOffline && DecodeOfflineStream &&
               GetOfflineStreamResult && DestroyOfflineRecognizerResult;
    }
};

struct SherpaRuntimeEngine {
    std::mutex mu;
    bool probed = false;
    std::string last_env_override;
    std::string custom_dll_path;
#ifdef _WIN32
    HMODULE lib_handle = nullptr;
    std::vector<HMODULE> retired_handles;
#else
    void* lib_handle = nullptr;
    std::vector<void*> retired_handles;
#endif
    SherpaCApiTable api;
    SherpaOnnxStatus status;

    struct CachedRecognizer {
        std::string key;
        const SherpaOnnxOfflineRecognizer* handle = nullptr;
        std::mutex decode_mu;
    };
    std::unordered_map<std::string, std::shared_ptr<CachedRecognizer>> recognizer_cache;

    static SherpaRuntimeEngine& instance() {
        // Immortal singleton avoids FreeLibrary / ORT teardown deadlocks inside Windows DllMain.
        static SherpaRuntimeEngine* eng = new SherpaRuntimeEngine();
        return *eng;
    }

    std::vector<std::string> candidate_library_paths_locked() const {
        std::vector<std::string> out;
        auto push_unique = [&](const std::string& p) {
            if (p.empty()) return;
            if (std::find(out.begin(), out.end(), p) == out.end()) out.push_back(p);
        };
        if (const std::string env_p = get_env_directcut("SHERPA_ONNX_DLL"); !env_p.empty()) {
            push_unique(env_p);
        }
        if (!custom_dll_path.empty()) {
            push_unique(custom_dll_path);
        }
        const fs::path models_rt = utf8_to_path(models_cache_dir()) / "runtime";
#ifdef _WIN32
        push_unique(path_to_generic_utf8(models_rt / "sherpa-onnx-c-api.dll"));
        wchar_t exe_buf[MAX_PATH]{};
        if (GetModuleFileNameW(nullptr, exe_buf, MAX_PATH) > 0) {
            const fs::path exe_dir = fs::path(exe_buf).parent_path();
            push_unique(path_to_generic_utf8(exe_dir / "sherpa-onnx-c-api.dll"));
            push_unique(path_to_generic_utf8(exe_dir / "runtime" / "sherpa-onnx-c-api.dll"));
        }
        std::error_code ec;
        const fs::path cwd = fs::current_path(ec);
        if (!ec) {
            push_unique(path_to_generic_utf8(cwd / "third_party" / "sherpa-onnx" / "lib" / "sherpa-onnx-c-api.dll"));
        }
        push_unique("sherpa-onnx-c-api.dll");
#elif defined(__APPLE__)
        push_unique(path_to_generic_utf8(models_rt / "libsherpa-onnx-c-api.dylib"));
        push_unique("libsherpa-onnx-c-api.dylib");
#else
        push_unique(path_to_generic_utf8(models_rt / "libsherpa-onnx-c-api.so"));
        push_unique("libsherpa-onnx-c-api.so");
#endif
        return out;
    }

    bool try_load_locked(const std::string& candidate) {
        std::error_code ec;
        const bool looks_like_path = (candidate.find('/') != std::string::npos || candidate.find('\\') != std::string::npos);
        if (looks_like_path && !fs::exists(utf8_to_path(candidate), ec)) {
            return false;
        }
#ifdef _WIN32
        const std::wstring wcand = sherpa_utf8_to_wide(candidate);
        if (wcand.empty()) return false;
        HMODULE h = looks_like_path
            ? LoadLibraryExW(wcand.c_str(), nullptr, LOAD_WITH_ALTERED_SEARCH_PATH)
            : LoadLibraryW(wcand.c_str());
        if (!h && looks_like_path) h = LoadLibraryW(wcand.c_str());
        if (!h) return false;
        auto load_sym = [h](const char* name) -> void* {
            return reinterpret_cast<void*>(GetProcAddress(h, name));
        };
#else
        void* h = dlopen(candidate.c_str(), RTLD_NOW | RTLD_LOCAL);
        if (!h) return false;
        auto load_sym = [h](const char* name) -> void* {
            return dlsym(h, name);
        };
#endif
        SherpaCApiTable t{};
        t.GetVersionStr = reinterpret_cast<decltype(t.GetVersionStr)>(load_sym("SherpaOnnxGetVersionStr"));
        t.CreateOfflineRecognizer = reinterpret_cast<decltype(t.CreateOfflineRecognizer)>(load_sym("SherpaOnnxCreateOfflineRecognizer"));
        t.DestroyOfflineRecognizer = reinterpret_cast<decltype(t.DestroyOfflineRecognizer)>(load_sym("SherpaOnnxDestroyOfflineRecognizer"));
        t.CreateOfflineStream = reinterpret_cast<decltype(t.CreateOfflineStream)>(load_sym("SherpaOnnxCreateOfflineStream"));
        t.DestroyOfflineStream = reinterpret_cast<decltype(t.DestroyOfflineStream)>(load_sym("SherpaOnnxDestroyOfflineStream"));
        t.AcceptWaveformOffline = reinterpret_cast<decltype(t.AcceptWaveformOffline)>(load_sym("SherpaOnnxAcceptWaveformOffline"));
        t.DecodeOfflineStream = reinterpret_cast<decltype(t.DecodeOfflineStream)>(load_sym("SherpaOnnxDecodeOfflineStream"));
        t.GetOfflineStreamResult = reinterpret_cast<decltype(t.GetOfflineStreamResult)>(load_sym("SherpaOnnxGetOfflineStreamResult"));
        t.DestroyOfflineRecognizerResult = reinterpret_cast<decltype(t.DestroyOfflineRecognizerResult)>(load_sym("SherpaOnnxDestroyOfflineRecognizerResult"));

        if (!t.complete()) {
#ifdef _WIN32
            FreeLibrary(h);
#else
            dlclose(h);
#endif
            return false;
        }

        lib_handle = h;
        api = t;
        status.available = true;
        status.path = candidate;
#ifdef _WIN32
        wchar_t real_buf[MAX_PATH]{};
        if (GetModuleFileNameW(h, real_buf, MAX_PATH) > 0) {
            status.path = path_to_generic_utf8(fs::path(real_buf));
        }
#endif
        if (api.GetVersionStr) {
            if (const char* v = api.GetVersionStr(); v && *v) {
                status.version_string = v;
            }
        }
        return true;
    }

    bool ensure_loaded_locked() {
        const std::string env_now = get_env_directcut("SHERPA_ONNX_DLL");
        if (probed && env_now == last_env_override) {
            return status.available && api.complete();
        }
        if (status.available && api.complete() && env_now.empty()) {
            return true;
        }
        probed = true;
        last_env_override = env_now;
        if (!status.available) {
            for (const auto& cand : candidate_library_paths_locked()) {
                if (try_load_locked(cand)) break;
            }
        }
        return status.available && api.complete();
    }

    std::shared_ptr<CachedRecognizer> get_or_create_recognizer(
        const fs::path& model_file,
        const fs::path& tokens_file,
        const std::string& arch,
        const std::string& language,
        std::string& err_out
    ) {
        std::lock_guard<std::mutex> lk(mu);
        if (!ensure_loaded_locked()) {
            err_out = "sherpa-onnx-c-api shared library not available.";
            return nullptr;
        }
        const std::string m_arg = sherpa_fs_path_arg(model_file);
        const std::string t_arg = sherpa_fs_path_arg(tokens_file);
        const std::string norm_lang = (language.empty() || language == "auto") ? "auto" : language;
        const std::string cache_key = arch + "|" + m_arg + "|" + t_arg + "|" + norm_lang;
        if (auto it = recognizer_cache.find(cache_key); it != recognizer_cache.end() && it->second && it->second->handle) {
            return it->second;
        }

        SherpaOnnxOfflineRecognizerConfig cfg;
        std::memset(&cfg, 0, sizeof(cfg));
        cfg.feat_config.sample_rate = 16000;
        cfg.feat_config.feature_dim = 80;
        cfg.decoding_method = "greedy_search";
        cfg.max_active_paths = 4;

        const unsigned hw = std::thread::hardware_concurrency();
        cfg.model_config.num_threads = static_cast<int32_t>(std::clamp<unsigned>(hw > 0 ? hw / 2u : 4u, 2u, 6u));
        cfg.model_config.debug = 0;
        cfg.model_config.provider = "cpu";
        cfg.model_config.tokens = t_arg.c_str();

        if (arch == "paraformer") {
            cfg.model_config.paraformer.model = m_arg.c_str();
        } else {
            cfg.model_config.sense_voice.model = m_arg.c_str();
            cfg.model_config.sense_voice.language = norm_lang.c_str();
            cfg.model_config.sense_voice.use_itn = 1;
        }

        const SherpaOnnxOfflineRecognizer* rec = api.CreateOfflineRecognizer(&cfg);
        if (!rec) {
            err_out = "SherpaOnnxCreateOfflineRecognizer failed for " + m_arg;
            return nullptr;
        }

        // Keep at most 2 recognizers cached in RAM.
        if (recognizer_cache.size() >= 2) {
            for (auto it = recognizer_cache.begin(); it != recognizer_cache.end(); ++it) {
                if (it->second && it->second.use_count() == 1) {
                    if (it->second->handle && api.DestroyOfflineRecognizer) {
                        api.DestroyOfflineRecognizer(it->second->handle);
                        it->second->handle = nullptr;
                    }
                    recognizer_cache.erase(it);
                    break;
                }
            }
        }

        auto entry = std::make_shared<CachedRecognizer>();
        entry->key = cache_key;
        entry->handle = rec;
        recognizer_cache[cache_key] = entry;
        return entry;
    }
};

struct ResolvedSherpaModel {
    fs::path model_file;
    fs::path tokens_file;
    std::string model_id;
    std::string arch; // "sensevoice" | "paraformer"
};

std::string detect_sherpa_arch(const std::string& hint) {
    const std::string low = to_lower_ascii(hint);
    if (low.find("paraformer") != std::string::npos) return "paraformer";
    return "sensevoice";
}

bool try_resolve_sherpa_pair(const fs::path& candidate, const std::string& id_hint, ResolvedSherpaModel& out) {
    std::error_code ec;
    if (candidate.empty() || !fs::exists(candidate, ec)) return false;

    fs::path model_p;
    fs::path dir_p;
    if (fs::is_directory(candidate, ec)) {
        dir_p = candidate;
        if (fs::exists(dir_p / "model.int8.onnx", ec)) model_p = dir_p / "model.int8.onnx";
        else if (fs::exists(dir_p / "model.onnx", ec)) model_p = dir_p / "model.onnx";
        else {
            for (const auto& entry : fs::directory_iterator(dir_p, ec)) {
                if (entry.is_regular_file(ec) && to_lower_ascii(entry.path().extension().string()) == ".onnx") {
                    model_p = entry.path();
                    break;
                }
            }
        }
    } else if (fs::is_regular_file(candidate, ec) &&
               to_lower_ascii(candidate.extension().string()) == ".onnx") {
        model_p = candidate;
        dir_p = candidate.parent_path();
    } else {
        return false;
    }

    if (model_p.empty() || !fs::exists(model_p, ec)) return false;
    const fs::path tokens_p = dir_p / "tokens.txt";
    if (!fs::exists(tokens_p, ec) || !fs::is_regular_file(tokens_p, ec)) return false;

    out.model_file = model_p;
    out.tokens_file = tokens_p;
    out.model_id = id_hint.empty() ? dir_p.filename().string() : id_hint;
    out.arch = detect_sherpa_arch(out.model_id + " " + path_to_generic_utf8(dir_p));
    return true;
}

bool find_sherpa_asr_model(const std::string& explicit_model, ResolvedSherpaModel& out) {
    if (!explicit_model.empty()) {
        if (try_resolve_sherpa_pair(utf8_to_path(explicit_model), "", out)) return true;
    }
    std::string reg_id;
    const std::string reg_path = resolve_active_model_path("sherpa_asr", &reg_id);
    if (!reg_path.empty() && try_resolve_sherpa_pair(utf8_to_path(reg_path), reg_id, out)) {
        return true;
    }
    if (const std::string env_m = get_env_directcut("SHERPA_ASR_MODEL"); !env_m.empty()) {
        if (try_resolve_sherpa_pair(utf8_to_path(env_m), "", out)) return true;
    }
    return false;
}

bool is_control_token(const std::string& s) {
    if (s.empty()) return true;
    if (s.size() >= 4 && s.rfind("<|", 0) == 0 && s.substr(s.size() - 2) == "|>") return true;
    if (s.front() == '<' && s.back() == '>') return true;
    return false;
}

bool is_punctuation_only_token(const std::string& s) {
    if (s.empty()) return false;
    static const std::vector<std::string> kPunct = {
        ",", ".", "!", "?", ";", ":", "\"", "'", "(", ")", "-", "—", "...",
        "\xEF\xBC\x8C", "\xE3\x80\x82", "\xEF\xBC\x81", "\xEF\xBC\x9F",
        "\xEF\xBC\x9B", "\xEF\xBC\x9A", "\xE3\x80\x81", "\xE2\x80\xA6",
        "\xE2\x80\x9C", "\xE2\x80\x9D", "\xE2\x80\x98", "\xE2\x80\x99",
        "\xE3\x80\x8A", "\xE3\x80\x8B", "\xEF\xBC\x88", "\xEF\xBC\x89"
    };
    for (const auto& p : kPunct) {
        if (s == p) return true;
    }
    return false;
}

bool is_ascii_word_chunk(const std::string& s) {
    if (s.empty()) return false;
    bool has_alnum = false;
    for (unsigned char ch : s) {
        if (ch >= 0x80u) return false;
        if (std::isalnum(ch)) has_alnum = true;
        else if (ch != '\'' && ch != '-' && ch != '.') return false;
    }
    return has_alnum;
}

std::string normalize_sensevoice_lang(const char* raw_lang, const std::string& req_lang) {
    std::string s = raw_lang ? trim_ascii(raw_lang) : std::string{};
    if (s.size() >= 4 && s.rfind("<|", 0) == 0 && s.substr(s.size() - 2) == "|>") {
        s = s.substr(2, s.size() - 4);
    }
    s = to_lower_ascii(trim_ascii(s));
    if (!s.empty() && s != "auto" && s != "nospeech") return s;
    const std::string req = to_lower_ascii(trim_ascii(req_lang));
    if (!req.empty() && req != "auto") return req;
    return "zh";
}

// Split any single speech span longer than `max_win_sec` at the lowest-RMS energy valley so
// non-streaming SenseVoice / Paraformer stays fast and maintains 20-40ms timestamp accuracy.
std::vector<std::pair<double, double>> split_long_speech_spans(
    const std::vector<float>& mono_16k,
    const std::vector<std::pair<double, double>>& spans,
    double max_win_sec = 22.0
) {
    std::vector<std::pair<double, double>> out;
    const double total_sec = static_cast<double>(mono_16k.size()) / 16000.0;
    for (const auto& sp : spans) {
        double a = std::clamp(sp.first, 0.0, total_sec);
        double b = std::clamp(sp.second, a, total_sec);
        while (b - a > max_win_sec) {
            const double search_lo = a + max_win_sec * 0.55;
            const double search_hi = std::min(b - 1.0, a + max_win_sec);
            double best_t = a + max_win_sec * 0.85;
            double best_rms = 1e9;
            for (double t = search_lo; t <= search_hi; t += 0.05) {
                const size_t i0 = static_cast<size_t>(std::max(0.0, t - 0.04) * 16000.0);
                const size_t i1 = std::min(mono_16k.size(), static_cast<size_t>((t + 0.04) * 16000.0));
                if (i1 <= i0) continue;
                double sq = 0.0;
                for (size_t k = i0; k < i1; ++k) sq += static_cast<double>(mono_16k[k]) * mono_16k[k];
                const double rms = std::sqrt(sq / static_cast<double>(i1 - i0));
                if (rms < best_rms) {
                    best_rms = rms;
                    best_t = t;
                }
            }
            out.push_back({a, best_t});
            a = best_t;
        }
        if (b - a >= 0.08) out.push_back({a, b});
    }
    return out;
}

} // namespace

SherpaOnnxStatus get_sherpa_onnx_status() {
    auto& eng = SherpaRuntimeEngine::instance();
    std::lock_guard<std::mutex> lk(eng.mu);
    eng.ensure_loaded_locked();
    return eng.status;
}

bool sherpa_onnx_available() {
    return get_sherpa_onnx_status().available;
}

void set_sherpa_onnx_dll_override(const std::string& dll_path) {
    auto& eng = SherpaRuntimeEngine::instance();
    std::lock_guard<std::mutex> lk(eng.mu);
    eng.custom_dll_path = trim_ascii(dll_path);
    // Clear cached recognizers tied to the previous runtime before re-probing.
    for (auto& [k, entry] : eng.recognizer_cache) {
        if (entry && entry->handle && eng.api.DestroyOfflineRecognizer) {
            eng.api.DestroyOfflineRecognizer(entry->handle);
            entry->handle = nullptr;
        }
    }
    eng.recognizer_cache.clear();
    if (eng.lib_handle) {
        eng.retired_handles.push_back(eng.lib_handle);
        eng.lib_handle = nullptr;
    }
    eng.api = SherpaCApiTable{};
    eng.status = SherpaOnnxStatus{};
    eng.probed = false;
    eng.ensure_loaded_locked();
}

AsrTranscribeResult transcribe_with_sherpa_onnx(const std::string& file_path, const AsrOptions& opts) {
    AsrTranscribeResult res;
    if (!sherpa_onnx_available()) {
        res.ok = false;
        res.status = "unavailable";
        res.backend = "none";
        res.note = "sherpa-onnx C-API runtime library not found.";
        return res;
    }

    ResolvedSherpaModel model;
    if (!find_sherpa_asr_model(opts.model_path, model)) {
        res.ok = false;
        res.status = "unavailable";
        res.backend = "none";
        res.note = "No sherpa-onnx ASR model (model.int8.onnx + tokens.txt) installed or active.";
        return res;
    }

    auto& eng = SherpaRuntimeEngine::instance();
    std::string init_err;
    const std::string lang_hint = (opts.language.empty() || opts.language == "auto") ? "auto" : opts.language;
    auto rec = eng.get_or_create_recognizer(model.model_file, model.tokens_file, model.arch, lang_hint, init_err);
    if (!rec || !rec->handle) {
        res.ok = false;
        res.status = "failed";
        res.backend = "sherpa-onnx";
        res.model_used = model.model_id;
        res.note = init_err.empty() ? "Failed to initialize sherpa-onnx recognizer." : init_err;
        return res;
    }

    auto permit = BlockingWork::shared().acquire();
    PlaybackGate::shared().wait_until_idle();

    const std::vector<float> mono = decode_audio_mono(file_path, 16000, opts.max_seconds);
    if (mono.empty()) {
        res.ok = false;
        res.status = "no_speech";
        res.backend = "sherpa-onnx";
        res.model_used = model.model_id;
        res.note = "No audio stream decoded from media.";
        return res;
    }

    const double total_sec = static_cast<double>(mono.size()) / 16000.0;
    float peak_abs = 0.0f;
    for (float s : mono) peak_abs = std::max(peak_abs, std::abs(s));

    // Pre-segment speech via Silero-VAD ONNX (or built-in energy VAD fallback) to eliminate silence hallucinations
    // and ensure crisp inter-sentence boundaries.
    const auto vad = run_silero_vad_onnx(mono, 16000, 0.45, 0.16, 0.24);
    res.vad_backend = vad.backend;

    const bool true_silence = (peak_abs < 0.0025f); // < -52 dBFS
    if (vad.ok && vad.speech_spans.empty() && (vad.executed || true_silence)) {
        res.ok = true;
        res.status = "no_speech";
        res.backend = "sherpa-onnx";
        res.model_used = model.model_id;
        res.note = "Pre-ASR VAD (" + res.vad_backend + ") detected no speech.";
        return res;
    }

    std::vector<std::pair<double, double>> raw_spans = vad.speech_spans;
    if (raw_spans.empty()) {
        raw_spans.push_back({0.0, total_sec});
    }
    const auto segments = split_long_speech_spans(mono, raw_spans, 22.0);

    Transcript transcript;
    transcript.language = (opts.language.empty() || opts.language == "auto") ? "zh" : opts.language;
    bool detected_lang_set = false;

    for (size_t si = 0; si < segments.size(); ++si) {
        const double raw_s = segments[si].first;
        const double raw_e = segments[si].second;
        const double prev_end = (si > 0) ? segments[si - 1].second : 0.0;
        const double next_start = (si + 1 < segments.size()) ? segments[si + 1].first : total_sec;
        // Pad slightly into adjacent silence (up to 60ms, never crossing mid-gap into neighboring speech).
        const double pad_l = std::min(0.06, std::max(0.0, (raw_s - prev_end) * 0.45));
        const double pad_r = std::min(0.06, std::max(0.0, (next_start - raw_e) * 0.45));
        const double seg_s = std::max(0.0, raw_s - pad_l);
        const double seg_e = std::min(total_sec, raw_e + pad_r);

        const size_t idx0 = static_cast<size_t>(std::floor(seg_s * 16000.0));
        const size_t idx1 = std::min(mono.size(), static_cast<size_t>(std::ceil(seg_e * 16000.0)));
        if (idx1 <= idx0 + 320u) continue; // < 20ms

        const SherpaOnnxOfflineRecognizerResult* r = nullptr;
        const SherpaOnnxOfflineStream* stream = nullptr;
        {
            std::lock_guard<std::mutex> dlk(rec->decode_mu);
            stream = eng.api.CreateOfflineStream(rec->handle);
            if (!stream) continue;
            eng.api.AcceptWaveformOffline(stream, 16000, mono.data() + idx0, static_cast<int32_t>(idx1 - idx0));
            eng.api.DecodeOfflineStream(rec->handle, stream);
            r = eng.api.GetOfflineStreamResult(stream);
        }

        if (r) {
            if (!detected_lang_set && (opts.language.empty() || opts.language == "auto") && r->lang && *r->lang) {
                transcript.language = normalize_sensevoice_lang(r->lang, opts.language);
                detected_lang_set = true;
            }

            const double actual_seg_s = static_cast<double>(idx0) / 16000.0;
            const double actual_seg_e = static_cast<double>(idx1) / 16000.0;
            const std::string full_seg_text = r->text ? trim_ascii(r->text) : std::string{};

            if (r->count > 0 && r->tokens_arr && r->timestamps) {
                struct RawTok {
                    double start = 0.0;
                    double end = 0.0;
                    std::string text;
                    bool had_leading_space = false;
                };
                std::vector<RawTok> toks;
                toks.reserve(static_cast<size_t>(r->count));

                for (int32_t ti = 0; ti < r->count; ++ti) {
                    const char* raw_tk = r->tokens_arr[ti];
                    if (!raw_tk || !*raw_tk) continue;
                    std::string tk(raw_tk);
                    if (is_control_token(tk)) continue;

                    bool had_sp = false;
                    // Strip SentencePiece leading word boundary marker U+2581 (▁ = 0xE2 0x96 0x81) or ASCII space.
                    while (!tk.empty()) {
                        if (tk.size() >= 3 &&
                            static_cast<unsigned char>(tk[0]) == 0xE2u &&
                            static_cast<unsigned char>(tk[1]) == 0x96u &&
                            static_cast<unsigned char>(tk[2]) == 0x81u) {
                            had_sp = true;
                            tk.erase(0, 3);
                        } else if (tk.front() == ' ' || tk.front() == '\t') {
                            had_sp = true;
                            tk.erase(0, 1);
                        } else {
                            break;
                        }
                    }
                    // Strip trailing Paraformer "@@" BPE continuation markers.
                    bool para_cont = false;
                    if (tk.size() >= 2 && tk.substr(tk.size() - 2) == "@@") {
                        tk.erase(tk.size() - 2);
                        para_cont = true;
                    }
                    (void)para_cont;
                    if (tk.empty()) continue;

                    const double ts = std::clamp(actual_seg_s + static_cast<double>(r->timestamps[ti]), actual_seg_s, actual_seg_e);
                    double te = ts;
                    if (r->durations && r->durations[ti] > 0.01f && r->durations[ti] < 4.0f) {
                        te = std::min(actual_seg_e, ts + static_cast<double>(r->durations[ti]));
                    }
                    toks.push_back({ts, te, std::move(tk), had_sp});
                }

                // Snap CTC tokens prematurely emitted inside silence (e.g. unaspirated stops like 'b'/'p'/'d'
                // emitted 100-180ms early inside an inter-sentence breath pause) forward to true PCM voice onset.
                auto pcm_window_db = [&](double t0, double dur_sec) -> double {
                    const size_t s0 = static_cast<size_t>(std::max(0.0, t0) * 16000.0);
                    const size_t s1 = std::min(mono.size(), static_cast<size_t>(std::max(t0, t0 + dur_sec) * 16000.0));
                    if (s1 <= s0) return -96.0;
                    double sq = 0.0;
                    for (size_t k = s0; k < s1; ++k) sq += static_cast<double>(mono[k]) * mono[k];
                    return 20.0 * std::log10(std::max(std::sqrt(sq / static_cast<double>(s1 - s0)), 1e-6));
                };
                for (size_t ti = 0; ti < toks.size(); ++ti) {
                    if (is_punctuation_only_token(toks[ti].text)) continue;
                    const double cur_db = pcm_window_db(toks[ti].start, 0.04);
                    if (cur_db < -36.0) {
                        const double hi = (ti + 1 < toks.size())
                            ? std::min(toks[ti + 1].start - 0.02, toks[ti].start + 0.30)
                            : std::min(actual_seg_e - 0.02, toks[ti].start + 0.30);
                        for (double t = toks[ti].start + 0.01; t + 0.02 <= hi; t += 0.01) {
                            if (pcm_window_db(t, 0.02) >= -34.0) {
                                toks[ti].start = t;
                                if (toks[ti].end < toks[ti].start) toks[ti].end = toks[ti].start;
                                break;
                            }
                        }
                    }
                }

                // Fill missing token end times cleanly from next token start WITHOUT swallowing inter-sentence pauses!
                // When adjacent token starts are > 0.24s apart, inspect the actual 16kHz PCM waveform for a real
                // breath/silence valley (< -36 dBFS for >= 50ms) and clamp `end` to the valley onset.
                auto find_pcm_pause_onset = [&](double t_lo, double t_hi) -> double {
                    if (t_hi - t_lo < 0.06) return -1.0;
                    const double step = 0.01;
                    int silent_run = 0;
                    double run_start = -1.0;
                    for (double t = t_lo; t + 0.02 <= t_hi; t += step) {
                        const size_t s0 = static_cast<size_t>(std::max(0.0, t) * 16000.0);
                        const size_t s1 = std::min(mono.size(), s0 + 320u); // 20ms window
                        if (s1 <= s0) break;
                        double sq = 0.0;
                        for (size_t k = s0; k < s1; ++k) sq += static_cast<double>(mono[k]) * mono[k];
                        const double db = 20.0 * std::log10(std::max(std::sqrt(sq / static_cast<double>(s1 - s0)), 1e-6));
                        if (db < -36.0) {
                            if (silent_run == 0) run_start = t;
                            ++silent_run;
                            if (silent_run >= 5) return run_start; // >= 50ms real acoustic silence
                        } else {
                            silent_run = 0;
                            run_start = -1.0;
                        }
                    }
                    return -1.0;
                };

                for (size_t ti = 0; ti < toks.size(); ++ti) {
                    if (toks[ti].end <= toks[ti].start + 0.015) {
                        if (ti + 1 < toks.size()) {
                            const double nxt = toks[ti + 1].start;
                            const double gap = nxt - toks[ti].start;
                            if (gap > 0.24) {
                                const double valley = find_pcm_pause_onset(toks[ti].start + 0.08, nxt - 0.02);
                                if (valley > toks[ti].start + 0.04) {
                                    toks[ti].end = std::min(nxt, valley + 0.02);
                                } else if (gap > 0.28) {
                                    toks[ti].end = std::min(nxt, toks[ti].start + 0.18);
                                } else {
                                    toks[ti].end = nxt;
                                }
                            } else if (gap > 0.015) {
                                toks[ti].end = nxt;
                            } else {
                                toks[ti].end = std::min(actual_seg_e, toks[ti].start + 0.16);
                            }
                        } else {
                            toks[ti].end = std::min(actual_seg_e, std::max(toks[ti].start + 0.14, std::min(raw_e, toks[ti].start + 0.22)));
                        }
                    }
                    if (toks[ti].end < toks[ti].start + 0.02) {
                        toks[ti].end = std::min(actual_seg_e, toks[ti].start + 0.04);
                    }
                }

                // Merge punctuation tokens onto preceding word & merge contiguous ASCII/Latin subwords into whole words,
                // while keeping CJK characters at crisp per-character acoustic timestamp resolution!
                std::vector<TranscriptWord> seg_words;
                seg_words.reserve(toks.size());
                for (const auto& tk : toks) {
                    if (is_punctuation_only_token(tk.text)) {
                        if (!seg_words.empty()) {
                            seg_words.back().text += tk.text;
                            seg_words.back().end = std::max(seg_words.back().end, tk.end);
                        }
                        continue;
                    }
                    if (!seg_words.empty() && !tk.had_leading_space &&
                        is_ascii_word_chunk(seg_words.back().text) && is_ascii_word_chunk(tk.text) &&
                        (tk.start - seg_words.back().end) <= 0.12) {
                        seg_words.back().text += tk.text;
                        seg_words.back().end = std::max(seg_words.back().end, tk.end);
                        continue;
                    }
                    seg_words.push_back({
                        std::round(tk.start * 1000.0) / 1000.0,
                        std::round(tk.end * 1000.0) / 1000.0,
                        tk.text,
                        std::nullopt
                    });
                }

                // Transfer native punctuation emitted in `r->text` (e.g. SenseVoice ITN commas/periods) back onto timed words.
                if (!full_seg_text.empty() && !seg_words.empty()) {
                    size_t cursor = 0;
                    for (size_t wi = 0; wi < seg_words.size() && cursor < full_seg_text.size(); ++wi) {
                        const size_t pos = full_seg_text.find(seg_words[wi].text, cursor);
                        if (pos == std::string::npos || pos > cursor + 16) continue;
                        cursor = pos + seg_words[wi].text.size();
                        // Consume any immediately following punctuation characters in full_seg_text.
                        while (cursor < full_seg_text.size()) {
                            const unsigned char b = static_cast<unsigned char>(full_seg_text[cursor]);
                            const size_t clen = (b < 0x80u) ? 1u : (((b & 0xF8u) == 0xF0u) ? 4u : (((b & 0xF0u) == 0xE0u) ? 3u : 2u));
                            if (cursor + clen > full_seg_text.size()) break;
                            const std::string ch = full_seg_text.substr(cursor, clen);
                            if (is_punctuation_only_token(ch)) {
                                seg_words[wi].text += ch;
                                cursor += clen;
                            } else {
                                break;
                            }
                        }
                    }
                }

                // Enforce monotonic non-overlapping timestamps within the segment.
                for (size_t wi = 0; wi < seg_words.size(); ++wi) {
                    if (wi > 0 && seg_words[wi].start < seg_words[wi - 1].end) {
                        seg_words[wi - 1].end = std::max(seg_words[wi - 1].start + 0.02, seg_words[wi].start);
                    }
                    if (seg_words[wi].end <= seg_words[wi].start) {
                        seg_words[wi].end = seg_words[wi].start + 0.04;
                    }
                    transcript.words.push_back(std::move(seg_words[wi]));
                }
            } else if (!full_seg_text.empty()) {
                // Fallback if a model omits per-token timestamps: emit whole VAD-bounded segment text.
                transcript.words.push_back({
                    std::round(raw_s * 1000.0) / 1000.0,
                    std::round(raw_e * 1000.0) / 1000.0,
                    full_seg_text,
                    std::nullopt
                });
            }
            eng.api.DestroyOfflineRecognizerResult(r);
        }
        if (stream) {
            eng.api.DestroyOfflineStream(stream);
        }
    }

    store_transcript_cache(file_path, transcript);
    res.ok = true;
    res.status = transcript.empty() ? "no_speech" : "ready";
    res.backend = "sherpa-onnx";
    res.model_used = model.model_id;
    res.note = "Transcribed offline via sherpa-onnx (" + model.model_id + ", " + res.vad_backend + ", " +
               std::to_string(transcript.words.size()) + " timed tokens across " +
               std::to_string(segments.size()) + " VAD segments).";
    res.transcript = std::move(transcript);
    return res;
}

} // namespace directcut
