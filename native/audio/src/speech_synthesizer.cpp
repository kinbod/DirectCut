// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/speech_synthesizer.hpp"
#include "directcut/audio_mastering.hpp"
#include "directcut/room_io.hpp"

#include <algorithm>
#include <array>
#include <atomic>
#include <cctype>
#include <cmath>
#include <complex>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <numeric>
#include <sstream>
#include <string>
#include <unordered_set>
#include <vector>

#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <objbase.h>
#include <mmreg.h>
#if __has_include(<sapi.h>)
#define DIRECTCUT_HAS_SAPI5 1
#include <sapi.h>
#else
#define DIRECTCUT_HAS_SAPI5 0
#endif
#else
#define DIRECTCUT_HAS_SAPI5 0
#include <spawn.h>
#include <sys/wait.h>
extern char** environ;
#endif

namespace directcut {

namespace {

constexpr double kTtsSampleRate = 48000.0;
constexpr double kPiS = 3.14159265358979323846;

std::string lower_ascii(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (unsigned char c : s) {
        out.push_back(static_cast<char>(std::tolower(c)));
    }
    return out;
}

#ifdef _WIN32
std::string wide_to_utf8(const wchar_t* ws) {
    if (!ws || !*ws) return {};
    const int n = WideCharToMultiByte(CP_UTF8, 0, ws, -1, nullptr, 0, nullptr, nullptr);
    if (n <= 1) return {};
    std::string out(static_cast<size_t>(n - 1), '\0');
    WideCharToMultiByte(CP_UTF8, 0, ws, -1, out.data(), n, nullptr, nullptr);
    return out;
}

std::wstring utf8_to_wide(const std::string& s) {
    if (s.empty()) return {};
    const int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), nullptr, 0);
    if (n <= 0) return {};
    std::wstring out(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), out.data(), n);
    return out;
}

// STA/MTA safe COM initialization scope guard.
// If the thread is already initialized in another apartment (RPC_E_CHANGED_MODE),
// we keep using the thread's existing COM apartment and do NOT call CoUninitialize().
struct ComScope {
    bool initialized = false;
    bool usable = false;

    ComScope() {
        const HRESULT hr = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
        if (hr == S_OK || hr == S_FALSE) {
            initialized = true;
            usable = true;
        } else if (hr == RPC_E_CHANGED_MODE) {
            initialized = false;
            usable = true;
        }
    }
    ~ComScope() {
        if (initialized) {
            CoUninitialize();
        }
    }
};

std::string lcid_hex_to_bcp47(const std::string& raw) {
    if (raw.empty()) return "en-US";
    // SAPI Attributes\Language can be semicolon-separated hex LCIDs like "804" or "409;9"
    std::string tok = raw;
    const auto semi = tok.find(';');
    if (semi != std::string::npos) tok = tok.substr(0, semi);
    unsigned long lcid = 0;
    try {
        lcid = std::stoul(tok, nullptr, 16);
    } catch (...) {
        return raw;
    }
    switch (lcid & 0xFFFFu) {
        case 0x0804: return "zh-CN";
        case 0x0404: return "zh-TW";
        case 0x0C04: return "zh-HK";
        case 0x0409: return "en-US";
        case 0x0809: return "en-GB";
        case 0x0411: return "ja-JP";
        case 0x0412: return "ko-KR";
        case 0x040C: return "fr-FR";
        case 0x0407: return "de-DE";
        case 0x040A:
        case 0x0C0A: return "es-ES";
        case 0x0410: return "it-IT";
        case 0x0419: return "ru-RU";
        case 0x0416: return "pt-BR";
        case 0x0401: return "ar-SA";
        default: {
            const unsigned long primary = lcid & 0x3FFu;
            if (primary == 0x04) return "zh-CN";
            if (primary == 0x09) return "en-US";
            if (primary == 0x11) return "ja-JP";
            if (primary == 0x12) return "ko-KR";
            if (primary == 0x0C) return "fr-FR";
            if (primary == 0x07) return "de-DE";
            if (primary == 0x0A) return "es-ES";
            return "en-US";
        }
    }
}
#endif

#if DIRECTCUT_HAS_SAPI5
constexpr GUID kSpdfidWaveFormatEx = {
    0xC31ADBAE, 0x527F, 0x4FF5, {0xA2, 0x30, 0xF6, 0x2B, 0xB6, 0x1F, 0xF7, 0x0C}
};

template <typename T>
struct ComPtr {
    T* ptr = nullptr;
    ComPtr() = default;
    ~ComPtr() { reset(); }
    ComPtr(const ComPtr&) = delete;
    ComPtr& operator=(const ComPtr&) = delete;
    ComPtr(ComPtr&& o) noexcept : ptr(o.ptr) { o.ptr = nullptr; }
    ComPtr& operator=(ComPtr&& o) noexcept {
        if (this != &o) {
            reset();
            ptr = o.ptr;
            o.ptr = nullptr;
        }
        return *this;
    }
    void reset(T* p = nullptr) {
        if (ptr) ptr->Release();
        ptr = p;
    }
    T** put() {
        reset();
        return &ptr;
    }
    T* operator->() const { return ptr; }
    explicit operator bool() const { return ptr != nullptr; }
};

void enumerate_sapi_category(const wchar_t* category_id, std::vector<TtsVoiceInfo>& out, std::unordered_set<std::string>& seen_ids) {
    ComPtr<ISpObjectTokenCategory> cat;
    if (FAILED(CoCreateInstance(__uuidof(SpObjectTokenCategory), nullptr, CLSCTX_ALL, __uuidof(ISpObjectTokenCategory), reinterpret_cast<void**>(cat.put())))) {
        return;
    }
    if (FAILED(cat->SetId(category_id, FALSE))) {
        return;
    }
    ComPtr<IEnumSpObjectTokens> enum_tokens;
    if (FAILED(cat->EnumTokens(nullptr, nullptr, enum_tokens.put())) || !enum_tokens) {
        return;
    }
    ULONG count = 0;
    if (FAILED(enum_tokens->GetCount(&count))) return;

    for (ULONG i = 0; i < count; ++i) {
        ComPtr<ISpObjectToken> tok;
        ULONG fetched = 0;
        if (FAILED(enum_tokens->Next(1, tok.put(), &fetched)) || fetched == 0 || !tok) continue;

        LPWSTR raw_id = nullptr;
        if (FAILED(tok->GetId(&raw_id)) || !raw_id) continue;
        const std::string id_utf8 = wide_to_utf8(raw_id);
        CoTaskMemFree(raw_id);
        if (id_utf8.empty() || !seen_ids.insert(id_utf8).second) continue;

        TtsVoiceInfo info;
        info.id = id_utf8;
        info.engine = "sapi5";

        LPWSTR raw_name = nullptr;
        if (SUCCEEDED(tok->GetStringValue(nullptr, &raw_name)) && raw_name) {
            info.name = wide_to_utf8(raw_name);
            CoTaskMemFree(raw_name);
        } else {
            info.name = id_utf8;
        }

        info.language = "en-US";
        info.gender = "neutral";
        ComPtr<ISpDataKey> attr;
        if (SUCCEEDED(tok->OpenKey(L"Attributes", attr.put())) && attr) {
            LPWSTR lang_w = nullptr;
            if (SUCCEEDED(attr->GetStringValue(L"Language", &lang_w)) && lang_w) {
                info.language = lcid_hex_to_bcp47(wide_to_utf8(lang_w));
                CoTaskMemFree(lang_w);
            }
            LPWSTR gen_w = nullptr;
            if (SUCCEEDED(attr->GetStringValue(L"Gender", &gen_w)) && gen_w) {
                const std::string g = lower_ascii(wide_to_utf8(gen_w));
                if (g.find("female") != std::string::npos) info.gender = "female";
                else if (g.find("male") != std::string::npos) info.gender = "male";
                CoTaskMemFree(gen_w);
            }
        }
        out.push_back(std::move(info));
    }
}

bool find_best_sapi_token(
    const wchar_t* category_id,
    const std::string& voice_id,
    const std::string& language,
    ComPtr<ISpObjectToken>& out_tok,
    std::string& out_voice_name
) {
    ComPtr<ISpObjectTokenCategory> cat;
    if (FAILED(CoCreateInstance(__uuidof(SpObjectTokenCategory), nullptr, CLSCTX_ALL, __uuidof(ISpObjectTokenCategory), reinterpret_cast<void**>(cat.put())))) {
        return false;
    }
    if (FAILED(cat->SetId(category_id, FALSE))) return false;
    ComPtr<IEnumSpObjectTokens> enum_tokens;
    if (FAILED(cat->EnumTokens(nullptr, nullptr, enum_tokens.put())) || !enum_tokens) return false;
    ULONG count = 0;
    if (FAILED(enum_tokens->GetCount(&count)) || count == 0) return false;

    const std::string want_vid = lower_ascii(voice_id);
    const std::string want_lang = lower_ascii(language);
    const std::string want_primary = want_lang.substr(0, want_lang.find('-'));

    int best_score = -1;
    for (ULONG i = 0; i < count; ++i) {
        ComPtr<ISpObjectToken> tok;
        ULONG fetched = 0;
        if (FAILED(enum_tokens->Next(1, tok.put(), &fetched)) || fetched == 0 || !tok) continue;

        LPWSTR raw_id = nullptr;
        std::string id_u8;
        if (SUCCEEDED(tok->GetId(&raw_id)) && raw_id) {
            id_u8 = wide_to_utf8(raw_id);
            CoTaskMemFree(raw_id);
        }
        LPWSTR raw_name = nullptr;
        std::string name_u8;
        if (SUCCEEDED(tok->GetStringValue(nullptr, &raw_name)) && raw_name) {
            name_u8 = wide_to_utf8(raw_name);
            CoTaskMemFree(raw_name);
        }

        std::string tok_lang = "en-US";
        ComPtr<ISpDataKey> attr;
        if (SUCCEEDED(tok->OpenKey(L"Attributes", attr.put())) && attr) {
            LPWSTR lang_w = nullptr;
            if (SUCCEEDED(attr->GetStringValue(L"Language", &lang_w)) && lang_w) {
                tok_lang = lcid_hex_to_bcp47(wide_to_utf8(lang_w));
                CoTaskMemFree(lang_w);
            }
        }

        int score = 0;
        const std::string low_id = lower_ascii(id_u8);
        const std::string low_name = lower_ascii(name_u8);
        const std::string low_tlang = lower_ascii(tok_lang);
        const std::string t_primary = low_tlang.substr(0, low_tlang.find('-'));

        if (!want_vid.empty()) {
            if (low_id == want_vid || low_name == want_vid) score += 1000;
            else if (low_id.find(want_vid) != std::string::npos || low_name.find(want_vid) != std::string::npos) score += 500;
        }
        if (!want_lang.empty()) {
            if (low_tlang == want_lang) score += 200;
            else if (!want_primary.empty() && t_primary == want_primary) score += 100;
        } else {
            score += 10;
        }

        if (score > best_score) {
            best_score = score;
            out_tok = std::move(tok);
            out_voice_name = name_u8.empty() ? id_u8 : name_u8;
        }
    }
    return best_score >= 0 && static_cast<bool>(out_tok);
}

std::vector<float> try_sapi5_synthesize(
    const SpeechSynthesisRequest& req,
    std::string& out_voice_used
) {
    ComScope com;
    if (!com.usable) return {};

    ComPtr<ISpVoice> voice;
    if (FAILED(CoCreateInstance(__uuidof(SpVoice), nullptr, CLSCTX_ALL, __uuidof(ISpVoice), reinterpret_cast<void**>(voice.put()))) || !voice) {
        return {};
    }

    ComPtr<ISpObjectToken> chosen_tok;
    std::string vname;
    // Try standard Desktop SAPI5 voices first (guaranteed ISpVoice compatibility)
    if (find_best_sapi_token(L"HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Speech\\Voices", req.voice_id, req.language, chosen_tok, vname)) {
        if (SUCCEEDED(voice->SetVoice(chosen_tok.ptr))) {
            out_voice_used = vname;
        }
    }
    if (out_voice_used.empty()) {
        out_voice_used = "Windows SAPI5 Default";
    }

    const double speed = std::clamp(req.speed, 0.5, 2.0);
    const long sapi_rate = std::clamp(static_cast<long>(std::lround(10.0 * std::log2(speed))), -10L, 10L);
    voice->SetRate(sapi_rate);
    voice->SetVolume(100);

    std::error_code ec;
    const auto tmp_dir = std::filesystem::temp_directory_path(ec) / "directcut_sapi";
    std::filesystem::create_directories(tmp_dir, ec);
    static std::atomic<uint64_t> sapi_seq{0};
    const auto tmp_wav = tmp_dir / ("tts_" + std::to_string(sapi_seq.fetch_add(1, std::memory_order_relaxed)) + ".wav");

    ComPtr<ISpStream> sp_stream;
    if (FAILED(CoCreateInstance(__uuidof(SpStream), nullptr, CLSCTX_ALL, __uuidof(ISpStream), reinterpret_cast<void**>(sp_stream.put()))) || !sp_stream) {
        return {};
    }

    WAVEFORMATEX wfx{};
    wfx.wFormatTag = WAVE_FORMAT_PCM;
    wfx.nChannels = 2;
    wfx.nSamplesPerSec = 48000;
    wfx.wBitsPerSample = 16;
    wfx.nBlockAlign = wfx.nChannels * (wfx.wBitsPerSample / 8);
    wfx.nAvgBytesPerSec = wfx.nSamplesPerSec * wfx.nBlockAlign;
    wfx.cbSize = 0;

    if (FAILED(sp_stream->BindToFile(tmp_wav.wstring().c_str(), SPFM_CREATE_ALWAYS, &kSpdfidWaveFormatEx, &wfx, 0))) {
        return {};
    }
    if (FAILED(voice->SetOutput(sp_stream.ptr, FALSE))) {
        sp_stream->Close();
        std::filesystem::remove(tmp_wav, ec);
        return {};
    }

    const std::wstring wtext = utf8_to_wide(req.text);
    const HRESULT speak_hr = voice->Speak(wtext.c_str(), SPF_DEFAULT, nullptr);
    sp_stream->Close();
    voice->SetOutput(nullptr, FALSE);

    if (FAILED(speak_hr)) {
        std::filesystem::remove(tmp_wav, ec);
        return {};
    }

    std::vector<float> pcm = decode_audio_file_48k_stereo(path_to_utf8(tmp_wav), 300.0);
    std::filesystem::remove(tmp_wav, ec);

    // Verify synthesized audio is genuinely non-silent (otherwise allow fallback)
    double max_abs = 0.0;
    for (float s : pcm) {
        max_abs = std::max(max_abs, static_cast<double>(std::abs(s)));
    }
    if (pcm.size() < 960 || max_abs < 1e-4) {
        return {};
    }
    return pcm;
}
#endif

// Optional Kokoro ONNX external CLI hook (`req.kokoro_model_path` or `DIRECTCUT_KOKORO_MODEL` + `DIRECTCUT_KOKORO_EXE`).
std::vector<float> try_kokoro_onnx_hook(const SpeechSynthesisRequest& req, std::string& out_voice_used) {
    const std::string model_path = !req.kokoro_model_path.empty() ? req.kokoro_model_path : get_env_directcut("KOKORO_MODEL");
    const std::string kokoro_exe = get_env_directcut("KOKORO_EXE");
    if (model_path.empty() || kokoro_exe.empty()) return {};

    std::error_code ec;
    if (!std::filesystem::exists(utf8_to_path(model_path), ec) ||
        !std::filesystem::exists(utf8_to_path(kokoro_exe), ec)) {
        return {};
    }

    const auto tmp_dir = std::filesystem::temp_directory_path(ec) / "directcut_kokoro";
    std::filesystem::create_directories(tmp_dir, ec);
    static std::atomic<uint64_t> kok_seq{0};
    const auto tmp_wav = tmp_dir / ("kok_" + std::to_string(kok_seq.fetch_add(1, std::memory_order_relaxed)) + ".wav");

    int rc = -1;
#ifdef _WIN32
    auto quote_warg = [](const std::wstring& s) -> std::wstring {
        std::wstring out = L"\"";
        for (wchar_t ch : s) {
            if (ch == L'"') out += L"\\\"";
            else out.push_back(ch);
        }
        out += L"\"";
        return out;
    };
    std::wstring cmdline = quote_warg(utf8_to_path(kokoro_exe).wstring()) +
                           L" --model " + quote_warg(utf8_to_path(model_path).wstring()) +
                           L" --text " + quote_warg(utf8_to_wide(req.text)) +
                           L" --lang " + quote_warg(utf8_to_wide(req.language)) +
                           L" --out " + quote_warg(tmp_wav.wstring());
    if (!req.voice_id.empty()) {
        cmdline += L" --voice " + quote_warg(utf8_to_wide(req.voice_id));
    }
    STARTUPINFOW si{};
    si.cb = sizeof(si);
    PROCESS_INFORMATION pi{};
    if (CreateProcessW(utf8_to_path(kokoro_exe).wstring().c_str(), cmdline.data(),
                       nullptr, nullptr, FALSE, CREATE_NO_WINDOW, nullptr, nullptr, &si, &pi)) {
        WaitForSingleObject(pi.hProcess, 120000);
        DWORD exit_code = 1;
        if (GetExitCodeProcess(pi.hProcess, &exit_code)) rc = static_cast<int>(exit_code);
        CloseHandle(pi.hThread);
        CloseHandle(pi.hProcess);
    }
#else
    std::string exe_s = kokoro_exe;
    std::string f1 = "--model", m_s = model_path;
    std::string f2 = "--text", t_s = req.text;
    std::string f3 = "--lang", l_s = req.language;
    std::string f4 = "--out", o_s = path_to_utf8(tmp_wav);
    char* argv[] = {exe_s.data(), f1.data(), m_s.data(), f2.data(), t_s.data(), f3.data(), l_s.data(), f4.data(), o_s.data(), nullptr};
    pid_t pid = 0;
    if (posix_spawn(&pid, exe_s.c_str(), nullptr, nullptr, argv, environ) == 0) {
        int status = 0;
        if (waitpid(pid, &status, 0) >= 0 && WIFEXITED(status)) rc = WEXITSTATUS(status);
    }
#endif
    std::vector<float> pcm;
    if (rc == 0 && std::filesystem::exists(tmp_wav, ec)) {
        pcm = decode_audio_file_48k_stereo(path_to_utf8(tmp_wav), 300.0);
    }
    std::filesystem::remove(tmp_wav, ec);
    if (!pcm.empty()) {
        out_voice_used = req.voice_id.empty() ? "kokoro-onnx" : req.voice_id;
    }
    return pcm;
}

// ============================================================================
// Pure C++20 Klatt-style Formant Speech Synthesizer Fallback (Zero Dependency)
// ============================================================================

struct Resonator {
    double a1 = 0.0, a2 = 0.0, b0 = 0.0;
    double y1 = 0.0, y2 = 0.0;

    void set(double freq_hz, double bw_hz, double sr = kTtsSampleRate) {
        const double f = std::clamp(freq_hz, 80.0, sr * 0.42);
        const double bw = std::clamp(bw_hz, 35.0, 1200.0);
        const double r = std::exp(-kPiS * bw / sr);
        const double theta = 2.0 * kPiS * f / sr;
        a1 = -2.0 * r * std::cos(theta);
        a2 = r * r;
        b0 = 1.0 + a1 + a2;
    }

    double run(double x) {
        const double y = b0 * x - a1 * y1 - a2 * y2;
        y2 = y1;
        y1 = y;
        return y;
    }
};

struct TokenUnit {
    bool is_pause = false;
    double duration_sec = 0.16;
    uint32_t hash = 0;
};

std::vector<TokenUnit> tokenize_utf8_units(const std::string& text, double speed) {
    std::vector<TokenUnit> units;
    const double sp = std::clamp(speed, 0.5, 2.0);
    size_t i = 0;
    while (i < text.size()) {
        const unsigned char b = static_cast<unsigned char>(text[i]);
        uint32_t cp = b;
        size_t len = 1;
        if ((b & 0x80u) == 0) {
            len = 1;
        } else if ((b & 0xE0u) == 0xC0u && i + 1 < text.size()) {
            cp = ((b & 0x1Fu) << 6) | (static_cast<unsigned char>(text[i + 1]) & 0x3Fu);
            len = 2;
        } else if ((b & 0xF0u) == 0xE0u && i + 2 < text.size()) {
            cp = ((b & 0x0Fu) << 12) | ((static_cast<unsigned char>(text[i + 1]) & 0x3Fu) << 6) |
                 (static_cast<unsigned char>(text[i + 2]) & 0x3Fu);
            len = 3;
        } else if ((b & 0xF8u) == 0xF0u && i + 3 < text.size()) {
            cp = ((b & 0x07u) << 18) | ((static_cast<unsigned char>(text[i + 1]) & 0x3Fu) << 12) |
                 ((static_cast<unsigned char>(text[i + 2]) & 0x3Fu) << 6) |
                 (static_cast<unsigned char>(text[i + 3]) & 0x3Fu);
            len = 4;
        }
        i += len;

        if (cp == ' ' || cp == '\t' || cp == '\r' || cp == '\n') {
            units.push_back({true, 0.07 / sp, cp});
        } else if (cp == ',' || cp == ';' || cp == 0xFF0C || cp == 0x3001) {
            units.push_back({true, 0.16 / sp, cp});
        } else if (cp == '.' || cp == '!' || cp == '?' || cp == 0x3002 || cp == 0xFF01 || cp == 0xFF1F) {
            units.push_back({true, 0.25 / sp, cp});
        } else if (cp >= 0x4E00 && cp <= 0x9FFF) {
            // CJK character -> 1 distinct syllable (~190ms)
            units.push_back({false, 0.19 / sp, cp});
        } else if (std::isalnum(static_cast<int>(cp & 0x7Fu))) {
            // Group ~2-3 Latin letters into one syllable
            uint32_t h = cp;
            size_t taken = 1;
            while (i < text.size() && taken < 3 && static_cast<unsigned char>(text[i]) < 0x80u &&
                   std::isalnum(static_cast<unsigned char>(text[i]))) {
                h = h * 131u + static_cast<unsigned char>(text[i]);
                ++i;
                ++taken;
            }
            units.push_back({false, (0.14 + 0.025 * static_cast<double>(taken)) / sp, h});
        }
    }
    if (units.empty()) {
        units.push_back({false, 0.60 / sp, 1u});
    }
    return units;
}

std::vector<float> synthesize_formant_fallback(const SpeechSynthesisRequest& req) {
    struct VowelFormants { double f1, f2, f3, b1, b2, b3; };
    static constexpr VowelFormants kVowels[6] = {
        {730.0, 1090.0, 2440.0, 80.0, 110.0, 160.0}, // /a/
        {530.0, 1840.0, 2480.0, 65.0, 100.0, 150.0}, // /e/
        {280.0, 2250.0, 2900.0, 55.0, 110.0, 170.0}, // /i/
        {570.0,  840.0, 2410.0, 75.0,  95.0, 150.0}, // /o/
        {320.0,  870.0, 2250.0, 60.0,  95.0, 145.0}, // /u/
        {440.0, 1450.0, 2520.0, 70.0, 105.0, 155.0}  // schwa
    };

    const auto units = tokenize_utf8_units(req.text, req.speed);
    const std::string low_vid = lower_ascii(req.voice_id);
    double base_f0 = 168.0;
    if (low_vid.find("male") != std::string::npos && low_vid.find("female") == std::string::npos) {
        base_f0 = 122.0;
    } else if (low_vid.find("female") != std::string::npos || low_vid.find("huihui") != std::string::npos ||
               low_vid.find("zira") != std::string::npos || low_vid.find("xiaoxiao") != std::string::npos) {
        base_f0 = 212.0;
    }

    std::vector<float> out;
    Resonator r1, r2, r3;
    double phase = 0.0;
    uint32_t rng = 0x2468ACE1u;
    double prev_glottal = 0.0;
    const size_t total_units = units.size();

    for (size_t u = 0; u < total_units; ++u) {
        const auto& unit = units[u];
        const size_t n_frames = std::max<size_t>(240, static_cast<size_t>(std::llround(unit.duration_sec * kTtsSampleRate)));
        if (unit.is_pause) {
            out.insert(out.end(), n_frames * 2u, 0.0f);
            continue;
        }

        const auto& v0 = kVowels[unit.hash % 6u];
        const auto& v1 = kVowels[(unit.hash / 7u) % 6u];
        const int tone_contour = static_cast<int>(unit.hash % 4u); // Mandarin/prosody-like pitch contour
        const bool has_onset_fricative = (unit.hash % 3u) == 0u;
        const double sent_progress = static_cast<double>(u) / static_cast<double>(std::max<size_t>(1, total_units));
        const double declination = 1.0 - 0.12 * sent_progress;

        for (size_t i = 0; i < n_frames; ++i) {
            const double p = static_cast<double>(i) / static_cast<double>(n_frames);
            // Smooth coarticulation across the syllable
            const double f1 = v0.f1 * (1.0 - p) + v1.f1 * p;
            const double f2 = v0.f2 * (1.0 - p) + v1.f2 * p;
            const double f3 = v0.f3 * (1.0 - p) + v1.f3 * p;
            r1.set(f1, v0.b1 * (1.0 - p) + v1.b1 * p);
            r2.set(f2, v0.b2 * (1.0 - p) + v1.b2 * p);
            r3.set(f3, v0.b3 * (1.0 - p) + v1.b3 * p);

            double pitch_mod = 1.0;
            if (tone_contour == 1) pitch_mod = 0.94 + 0.18 * p;          // rising
            else if (tone_contour == 2) pitch_mod = 1.06 - 0.18 * p * p; // falling
            else if (tone_contour == 3) pitch_mod = 0.96 - 0.08 * std::sin(kPiS * p) + 0.10 * p;
            const double f0 = base_f0 * declination * pitch_mod * (1.0 + 0.008 * std::sin(2.0 * kPiS * 5.2 * p));

            phase += f0 / kTtsSampleRate;
            if (phase >= 1.0) phase -= 1.0;

            // Rosenberg glottal pulse + radiation derivative
            double glottal = 0.0;
            constexpr double kOpen = 0.45;
            constexpr double kClose = 0.62;
            if (phase < kOpen) {
                glottal = 0.5 * (1.0 - std::cos(kPiS * phase / kOpen));
            } else if (phase < kClose) {
                glottal = std::cos(0.5 * kPiS * (phase - kOpen) / (kClose - kOpen));
            }
            const double src_diff = glottal - prev_glottal;
            prev_glottal = glottal;

            rng = rng * 1664525u + 1013904223u;
            const double noise = (static_cast<double>(rng >> 8) / 8388608.0) - 1.0;
            const double fric_env = (has_onset_fricative && p < 0.16) ? (1.0 - p / 0.16) * 0.12 : 0.015;
            const double exc = src_diff * 1.8 + noise * fric_env;

            // Parallel/cascade formant shaping
            const double y = r3.run(r2.run(r1.run(exc))) * 0.45 + r1.run(exc) * 0.15;

            // Smooth syllable amplitude envelope (attack 12ms, release 18ms)
            double env = 1.0;
            const size_t atk_n = std::min<size_t>(n_frames / 4, 576);
            const size_t rel_n = std::min<size_t>(n_frames / 4, 864);
            if (i < atk_n) env = static_cast<double>(i) / static_cast<double>(std::max<size_t>(1, atk_n));
            else if (i > n_frames - rel_n) env = static_cast<double>(n_frames - i) / static_cast<double>(std::max<size_t>(1, rel_n));

            const float sample = static_cast<float>(std::clamp(y * env * 0.55, -0.95, 0.95));
            out.push_back(sample);
            out.push_back(sample);
        }
    }
    return out;
}

// ============================================================================
// Few-Shot Voice Cloning: YIN F0 Stats + 16-Order Cepstral/LPC Transfer
// ============================================================================

void fft_inplace(std::vector<std::complex<double>>& a, bool inverse) {
    const size_t n = a.size();
    for (size_t i = 1, j = 0; i < n; ++i) {
        size_t bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) std::swap(a[i], a[j]);
    }
    for (size_t len = 2; len <= n; len <<= 1) {
        const double ang = (inverse ? 2.0 : -2.0) * kPiS / static_cast<double>(len);
        const std::complex<double> wlen(std::cos(ang), std::sin(ang));
        for (size_t i = 0; i < n; i += len) {
            std::complex<double> w(1.0, 0.0);
            for (size_t j = 0; j < len / 2; ++j) {
                const auto u = a[i + j];
                const auto v = a[i + j + len / 2] * w;
                a[i + j] = u + v;
                a[i + j + len / 2] = u - v;
                w *= wlen;
            }
        }
    }
    if (inverse) {
        const double inv_n = 1.0 / static_cast<double>(n);
        for (auto& x : a) x *= inv_n;
    }
}

std::vector<double> stereo_to_mono_active_window(const std::vector<float>& pcm, double min_sec, double max_sec) {
    const size_t total = pcm.size() / 2;
    std::vector<double> mono(total, 0.0);
    for (size_t i = 0; i < total; ++i) {
        mono[i] = 0.5 * (static_cast<double>(pcm[i * 2]) + static_cast<double>(pcm[i * 2 + 1]));
    }
    if (total == 0) return mono;

    // Trim leading/trailing silence and take up to `max_sec` (e.g. 3..15s reference window).
    size_t first_active = 0;
    while (first_active < total && std::abs(mono[first_active]) < 0.004) ++first_active;
    if (first_active >= total) first_active = 0;

    const size_t max_frames = static_cast<size_t>(max_sec * kTtsSampleRate);
    const size_t min_frames = static_cast<size_t>(min_sec * kTtsSampleRate);
    const size_t avail = total - first_active;
    const size_t take = std::min(avail, std::max(min_frames, std::min(avail, max_frames)));
    return std::vector<double>(mono.begin() + static_cast<ptrdiff_t>(first_active),
                               mono.begin() + static_cast<ptrdiff_t>(first_active + take));
}

double estimate_median_f0_yin(const std::vector<double>& mono) {
    constexpr size_t kFrame = 1440; // 30ms @ 48kHz
    constexpr size_t kHop = 480;    // 10ms
    constexpr size_t kMinLag = 106; // ~452 Hz
    constexpr size_t kMaxLag = 738; // ~65 Hz
    if (mono.size() < kFrame + kMaxLag) return 0.0;

    std::vector<double> f0s;
    std::vector<double> diff(kMaxLag + 1, 0.0);
    std::vector<double> cmndf(kMaxLag + 1, 1.0);

    for (size_t pos = 0; pos + kFrame + kMaxLag <= mono.size(); pos += kHop) {
        double pwr = 0.0;
        for (size_t i = 0; i < kFrame; ++i) {
            pwr += mono[pos + i] * mono[pos + i];
        }
        if (pwr / static_cast<double>(kFrame) < 1e-5) continue;

        diff[0] = 0.0;
        double running = 0.0;
        for (size_t tau = 1; tau <= kMaxLag; ++tau) {
            double d = 0.0;
            // Subsample every 2nd sample for fast deterministic YIN without accuracy loss at 48kHz
            for (size_t i = 0; i < kFrame; i += 2) {
                const double delta = mono[pos + i] - mono[pos + i + tau];
                d += delta * delta;
            }
            diff[tau] = d;
            running += d;
            cmndf[tau] = (running > 1e-12) ? (d * static_cast<double>(tau) / running) : 1.0;
        }

        size_t best_tau = 0;
        for (size_t tau = kMinLag; tau < kMaxLag; ++tau) {
            if (cmndf[tau] < 0.22) {
                while (tau + 1 <= kMaxLag && cmndf[tau + 1] < cmndf[tau]) ++tau;
                best_tau = tau;
                break;
            }
        }
        if (best_tau == 0) {
            double min_v = 1.0;
            for (size_t tau = kMinLag; tau <= kMaxLag; ++tau) {
                if (cmndf[tau] < min_v) {
                    min_v = cmndf[tau];
                    best_tau = tau;
                }
            }
            if (min_v > 0.40) best_tau = 0;
        }

        if (best_tau > kMinLag && best_tau < kMaxLag) {
            const double s0 = cmndf[best_tau - 1];
            const double s1 = cmndf[best_tau];
            const double s2 = cmndf[best_tau + 1];
            const double denom = 2.0 * (s0 - 2.0 * s1 + s2);
            const double shift = (std::abs(denom) > 1e-12) ? std::clamp((s0 - s2) / denom, -0.5, 0.5) : 0.0;
            const double refined_tau = static_cast<double>(best_tau) + shift;
            const double f0 = kTtsSampleRate / refined_tau;
            if (f0 >= 65.0 && f0 <= 450.0) {
                f0s.push_back(f0);
            }
        }
    }

    if (f0s.empty()) return 0.0;
    std::sort(f0s.begin(), f0s.end());
    return f0s[f0s.size() / 2];
}

struct VocalEnvelopeFeatures {
    static constexpr size_t kLpcOrder = 16;
    static constexpr size_t kFftSize = 1024;
    static constexpr size_t kBins = kFftSize / 2 + 1;
    std::array<double, kLpcOrder + 1> lpc{};     // a[0]=1, a[1..16]
    std::array<double, kBins> cep_env{};         // 16-order cepstral spectral envelope (linear magnitude)
    bool valid = false;
};

VocalEnvelopeFeatures extract_lpc_and_cepstrum_16(const std::vector<double>& mono) {
    VocalEnvelopeFeatures feat;
    feat.lpc[0] = 1.0;
    feat.cep_env.fill(1.0);
    constexpr size_t kN = VocalEnvelopeFeatures::kFftSize;
    constexpr size_t kHop = 512;
    constexpr size_t kOrder = VocalEnvelopeFeatures::kLpcOrder;
    if (mono.size() < kN) return feat;

    std::vector<double> win(kN);
    for (size_t i = 0; i < kN; ++i) {
        win[i] = 0.54 - 0.46 * std::cos(2.0 * kPiS * static_cast<double>(i) / static_cast<double>(kN - 1));
    }

    std::array<double, kOrder + 1> r_avg{};
    std::vector<double> log_mag_avg(kN, 0.0);
    std::vector<std::complex<double>> spec(kN);
    std::vector<double> frame(kN);
    size_t used_frames = 0;

    for (size_t pos = 0; pos + kN <= mono.size(); pos += kHop) {
        double pwr = 0.0;
        for (size_t i = 0; i < kN; ++i) {
            const double cur = mono[pos + i];
            const double prev = (pos + i > 0) ? mono[pos + i - 1] : cur;
            const double pre = cur - 0.97 * prev;
            pwr += cur * cur;
            frame[i] = pre * win[i];
            spec[i] = std::complex<double>(frame[i], 0.0);
        }
        if (pwr / static_cast<double>(kN) < 2e-5) continue;

        // 16-order autocorrelation accumulation
        for (size_t lag = 0; lag <= kOrder; ++lag) {
            double acc = 0.0;
            for (size_t i = 0; i + lag < kN; ++i) {
                acc += frame[i] * frame[i + lag];
            }
            r_avg[lag] += acc;
        }

        // Log magnitude spectrum accumulation for 16-order cepstral liftering
        fft_inplace(spec, false);
        for (size_t k = 0; k < kN; ++k) {
            const double mag = std::sqrt(spec[k].real() * spec[k].real() + spec[k].imag() * spec[k].imag());
            log_mag_avg[k] += std::log(std::max(mag, 1e-6));
        }
        ++used_frames;
    }

    if (used_frames == 0 || r_avg[0] <= 1e-12) return feat;

    // Levinson-Durbin recursion for 16-order LPC coefficients
    for (size_t lag = 0; lag <= kOrder; ++lag) r_avg[lag] /= static_cast<double>(used_frames);
    r_avg[0] *= 1.0001; // slight white-noise stabilization

    std::array<double, kOrder + 1> a{};
    std::array<double, kOrder + 1> a_prev{};
    a[0] = 1.0;
    double err = r_avg[0];
    for (size_t m = 1; m <= kOrder; ++m) {
        double acc = r_avg[m];
        for (size_t j = 1; j < m; ++j) {
            acc += a[j] * r_avg[m - j];
        }
        const double km = -acc / std::max(err, 1e-12);
        a_prev = a;
        a[m] = km;
        for (size_t j = 1; j < m; ++j) {
            a[j] = a_prev[j] + km * a_prev[m - j];
        }
        err *= (1.0 - km * km);
        if (err <= 1e-12) break;
    }
    feat.lpc = a;

    // 16-order cepstral liftering on average log spectrum -> smooth formant envelope
    std::vector<std::complex<double>> cep(kN);
    for (size_t k = 0; k < kN; ++k) {
        cep[k] = std::complex<double>(log_mag_avg[k] / static_cast<double>(used_frames), 0.0);
    }
    fft_inplace(cep, true); // real cepstrum
    for (size_t n = kOrder + 1; n < kN - kOrder; ++n) {
        cep[n] = std::complex<double>(0.0, 0.0);
    }
    // Smooth cosine taper at lifter cutoff
    cep[kOrder] *= 0.5;
    cep[kN - kOrder] *= 0.5;
    fft_inplace(cep, false);
    for (size_t b = 0; b < VocalEnvelopeFeatures::kBins; ++b) {
        feat.cep_env[b] = std::exp(std::clamp(cep[b].real(), -12.0, 12.0));
    }
    feat.valid = true;
    return feat;
}

std::vector<float> transfer_spectral_envelope_lpc_cepstrum(
    const std::vector<float>& syn_stereo,
    const VocalEnvelopeFeatures& syn_feat,
    const VocalEnvelopeFeatures& ref_feat
) {
    const size_t n_frames = syn_stereo.size() / 2;
    if (n_frames < VocalEnvelopeFeatures::kFftSize || !syn_feat.valid || !ref_feat.valid) {
        return syn_stereo;
    }

    // 1. Apply 16-order LPC inverse filtering (syn) -> LPC synthesis filtering (ref) with bandwidth expansion (gamma=0.92)
    constexpr size_t kOrder = VocalEnvelopeFeatures::kLpcOrder;
    constexpr double kGamma = 0.92;
    std::array<double, kOrder + 1> a_syn = syn_feat.lpc;
    std::array<double, kOrder + 1> a_ref = ref_feat.lpc;
    double gp = 1.0;
    for (size_t k = 1; k <= kOrder; ++k) {
        gp *= kGamma;
        a_syn[k] *= gp;
        a_ref[k] *= gp;
    }

    std::vector<double> mono(n_frames, 0.0);
    for (size_t i = 0; i < n_frames; ++i) {
        mono[i] = 0.5 * (static_cast<double>(syn_stereo[i * 2]) + static_cast<double>(syn_stereo[i * 2 + 1]));
    }

    std::vector<double> res(n_frames, 0.0);
    for (size_t i = 0; i < n_frames; ++i) {
        double y = mono[i];
        for (size_t k = 1; k <= kOrder && k <= i; ++k) {
            y += a_syn[k] * mono[i - k];
        }
        res[i] = y;
    }

    std::vector<double> lpc_shaped(n_frames, 0.0);
    for (size_t i = 0; i < n_frames; ++i) {
        double y = res[i];
        for (size_t k = 1; k <= kOrder && k <= i; ++k) {
            y -= a_ref[k] * lpc_shaped[i - k];
        }
        lpc_shaped[i] = std::clamp(y, -4.0, 4.0);
    }

    // Blend LPC-transferred signal with original for natural transient preservation
    std::vector<double> mixed(n_frames, 0.0);
    for (size_t i = 0; i < n_frames; ++i) {
        mixed[i] = mono[i] * 0.35 + lpc_shaped[i] * 0.65;
    }

    // 2. STFT 16-order cepstral spectral envelope alignment
    const auto cur_feat = extract_lpc_and_cepstrum_16(mixed);
    constexpr size_t kN = VocalEnvelopeFeatures::kFftSize;
    constexpr size_t kHop = 256;
    std::vector<double> win(kN);
    for (size_t i = 0; i < kN; ++i) {
        win[i] = 0.5 - 0.5 * std::cos(2.0 * kPiS * static_cast<double>(i) / static_cast<double>(kN));
    }

    std::array<double, VocalEnvelopeFeatures::kBins> ratio_curve{};
    for (size_t b = 0; b < VocalEnvelopeFeatures::kBins; ++b) {
        const double cur_e = cur_feat.valid ? std::max(cur_feat.cep_env[b], 1e-4) : 1.0;
        const double ref_e = std::max(ref_feat.cep_env[b], 1e-4);
        const double raw_ratio = std::clamp(ref_e / cur_e, 0.35, 2.8);
        ratio_curve[b] = 1.0 + (raw_ratio - 1.0) * 0.72;
    }

    std::vector<double> acc(n_frames + kN, 0.0);
    std::vector<double> norm(n_frames + kN, 0.0);
    std::vector<std::complex<double>> spec(kN);
    const size_t num_frames = (n_frames + kHop - 1) / kHop;

    for (size_t f = 0; f < num_frames; ++f) {
        const size_t pos = f * kHop;
        for (size_t i = 0; i < kN; ++i) {
            const double x = (pos + i < n_frames) ? mixed[pos + i] : 0.0;
            spec[i] = std::complex<double>(x * win[i], 0.0);
        }
        fft_inplace(spec, false);
        for (size_t b = 0; b < VocalEnvelopeFeatures::kBins; ++b) {
            const double g = ratio_curve[b];
            spec[b] *= g;
            if (b > 0 && b < kN / 2) {
                spec[kN - b] *= g;
            }
        }
        fft_inplace(spec, true);
        for (size_t i = 0; i < kN; ++i) {
            const double w = win[i];
            acc[pos + i] += spec[i].real() * w;
            norm[pos + i] += w * w;
        }
    }

    std::vector<float> out(n_frames * 2u, 0.0f);
    for (size_t i = 0; i < n_frames; ++i) {
        const float v = static_cast<float>(acc[i] / std::max(norm[i], 1e-6));
        out[i * 2] = v;
        out[i * 2 + 1] = v;
    }
    return out;
}

std::atomic<NeuralTtsSynthesizeFn> g_neural_tts_synth{nullptr};
std::atomic<NeuralTtsListVoicesFn> g_neural_tts_list_voices{nullptr};

} // namespace

void register_neural_tts_provider(NeuralTtsSynthesizeFn synth_fn, NeuralTtsListVoicesFn list_fn) {
    g_neural_tts_synth.store(synth_fn, std::memory_order_release);
    g_neural_tts_list_voices.store(list_fn, std::memory_order_release);
}

bool has_neural_tts_provider() {
    return g_neural_tts_synth.load(std::memory_order_acquire) != nullptr;
}

std::vector<TtsVoiceInfo> list_tts_voices() {
    std::vector<TtsVoiceInfo> voices;
    std::unordered_set<std::string> seen;

    // 1. Registered neural TTS voices first (e.g., Kokoro 54 multilingual voices).
    if (const NeuralTtsListVoicesFn list_fn = g_neural_tts_list_voices.load(std::memory_order_acquire)) {
        for (auto& v : list_fn()) {
            if (!v.id.empty() && seen.insert(v.id).second) {
                voices.push_back(std::move(v));
            }
        }
    }

    // 2. Native Windows SAPI5 COM voices (deduplicated by id).
#if DIRECTCUT_HAS_SAPI5
    ComScope com;
    if (com.usable) {
        const size_t before_sapi = voices.size();
        enumerate_sapi_category(L"HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Speech\\Voices", voices, seen);
        if (voices.size() == before_sapi) {
            enumerate_sapi_category(L"HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Speech_OneCore\\Voices", voices, seen);
        }
    }
#endif

    // 3. Optional external Kokoro CLI env hook voice (deduplicated by id).
    const std::string kokoro_model = get_env_directcut("KOKORO_MODEL");
    if (!kokoro_model.empty()) {
        std::error_code ec;
        if (std::filesystem::exists(utf8_to_path(kokoro_model), ec) && seen.insert("kokoro-onnx").second) {
            voices.push_back({"kokoro-onnx", "Kokoro Neural TTS", "zh-CN", "female", "kokoro_onnx"});
        }
    }

    // 4. Built-in zero-dependency formant fallback voices (always appended, deduplicated by id).
    const std::array<TtsVoiceInfo, 3> kFormantVoices = {{
        {"formant-zh-cn", "DirectCut Formant Chinese", "zh-CN", "female", "formant_fallback"},
        {"formant-en-us", "DirectCut Formant English", "en-US", "neutral", "formant_fallback"},
        {"formant-ja-jp", "DirectCut Formant Japanese", "ja-JP", "female", "formant_fallback"}
    }};
    for (const auto& fv : kFormantVoices) {
        if (seen.insert(fv.id).second) {
            voices.push_back(fv);
        }
    }
    return voices;
}

SpeechSynthesisResult synthesize_speech(const SpeechSynthesisRequest& req) {
    SpeechSynthesisResult res;
    res.out_wav_path = req.out_wav_path;

    if (req.text.empty()) {
        res.error = "Synthesis text is empty";
        return res;
    }
    if (req.out_wav_path.empty()) {
        res.error = "Output WAV path is empty";
        return res;
    }

    const std::string req_engine = lower_ascii(req.engine.empty() ? std::string("auto") : req.engine);
    std::string fallback_note;

    // 0. Registered in-process Neural TTS / zero-shot cloning provider (Kokoro / Chatterbox / Pocket ONNX).
    if (req_engine != "sapi5") {
        const NeuralTtsSynthesizeFn synth_fn = g_neural_tts_synth.load(std::memory_order_acquire);
        if (synth_fn != nullptr) {
            SpeechSynthesisResult neural_res;
            bool model_missing = false;
            if (synth_fn(req, neural_res, &model_missing) && neural_res.ok) {
                if (neural_res.out_wav_path.empty()) neural_res.out_wav_path = req.out_wav_path;
                if (neural_res.sample_rate <= 0) neural_res.sample_rate = 48000;
                if (neural_res.channels <= 0) neural_res.channels = 2;
                return neural_res;
            }
            if (!neural_res.backend_note.empty()) {
                fallback_note = neural_res.backend_note;
            } else if (model_missing) {
                fallback_note = "fallback_sapi5: requested neural engine '" + req_engine + "' model not installed";
            } else if (!neural_res.error.empty()) {
                fallback_note = "fallback_sapi5: " + neural_res.error;
            } else if (req_engine != "auto") {
                fallback_note = "fallback_sapi5: requested neural engine '" + req_engine + "' unavailable";
            }
        } else if (req_engine == "kokoro" || req_engine == "chatterbox" || req_engine == "pocket") {
            fallback_note = "fallback_sapi5: requested neural engine '" + req_engine + "' provider not registered";
        }
    }

    std::string voice_used;
    std::string engine_used;
    std::vector<float> pcm;

    // 1. Optional external Kokoro ONNX CLI hook (when not explicitly locked to sapi5)
    if (req_engine != "sapi5") {
        pcm = try_kokoro_onnx_hook(req, voice_used);
        if (!pcm.empty()) {
            engine_used = "kokoro_onnx";
            fallback_note.clear();
        }
    }

    // 2. Native Windows SAPI5 COM branch
#if DIRECTCUT_HAS_SAPI5
    if (pcm.empty() && req.voice_id.rfind("formant-", 0) != 0) {
        pcm = try_sapi5_synthesize(req, voice_used);
        if (!pcm.empty()) {
            engine_used = "sapi5";
        }
    }
#endif

    // 3. Zero-dependency Formant Speech Synthesizer fallback
    if (pcm.empty()) {
        pcm = synthesize_formant_fallback(req);
        voice_used = req.voice_id.empty() ? ("formant-" + (req.language.empty() ? std::string("zh-CN") : req.language)) : req.voice_id;
        engine_used = "formant_fallback";
    }

    if (pcm.empty()) {
        res.error = "Speech synthesis produced empty audio";
        res.backend_note = fallback_note;
        return res;
    }

    // 4. Pitch shift & Few-shot voice cloning
    const double user_pitch = std::clamp(req.pitch_semitones, -12.0, 12.0);
    if (!req.clone_ref_audio_path.empty()) {
        const auto ref_pcm = decode_audio_file_48k_stereo(req.clone_ref_audio_path, 30.0);
        if (ref_pcm.size() >= 2048) {
            const auto ref_mono = stereo_to_mono_active_window(ref_pcm, 3.0, 15.0);
            const auto syn_mono = stereo_to_mono_active_window(pcm, 0.2, 60.0);

            const double ref_f0 = estimate_median_f0_yin(ref_mono);
            const double syn_f0 = estimate_median_f0_yin(syn_mono);
            res.ref_f0_hz = ref_f0;
            res.syn_f0_hz = syn_f0;

            double total_st = user_pitch;
            if (ref_f0 > 50.0 && syn_f0 > 50.0) {
                const double align_st = std::clamp(12.0 * std::log2(ref_f0 / syn_f0), -12.0, 12.0);
                total_st = std::clamp(align_st + user_pitch, -14.0, 14.0);
            }
            if (std::abs(total_st) > 1e-2) {
                pcm = pitch_shift_preserve_duration(pcm, total_st, 48000);
            }

            const auto ref_env = extract_lpc_and_cepstrum_16(ref_mono);
            const auto shifted_mono = stereo_to_mono_active_window(pcm, 0.2, 60.0);
            const auto syn_env = extract_lpc_and_cepstrum_16(shifted_mono);
            if (ref_env.valid && syn_env.valid) {
                pcm = transfer_spectral_envelope_lpc_cepstrum(pcm, syn_env, ref_env);
                res.voice_cloned = true;
            }
        }
    } else if (std::abs(user_pitch) > 1e-3) {
        pcm = pitch_shift_preserve_duration(pcm, user_pitch, 48000);
    }

    // 5. Broadcast vocal leveling (-14 LUFS / -1.0 dBTP)
    const auto lu = normalize_loudness_lufs(pcm, -14.0, -1.0);
    if (!lu.valid) {
        apply_true_peak_limiter_inplace(pcm, -1.0);
    }

    if (!write_wav_pcm16_atomic(req.out_wav_path, pcm)) {
        res.error = "Failed to write synthesized WAV file: " + req.out_wav_path;
        res.backend_note = fallback_note;
        return res;
    }

    res.ok = true;
    res.voice_used = voice_used;
    res.engine_used = engine_used;
    res.duration_sec = static_cast<double>(pcm.size() / 2) / kTtsSampleRate;
    res.sample_rate = 48000;
    res.channels = 2;
    res.backend_note = fallback_note;
    return res;
}

bool synthesize_speech(const SpeechSynthesisRequest& req, SpeechSynthesisResult& out_result) {
    out_result = synthesize_speech(req);
    return out_result.ok;
}

} // namespace directcut
