// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <array>
#include <atomic>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "directcut/types.hpp"

namespace directcut {

struct LoudnessResult {
    bool valid = false;
    double lufs = -120.0;
    double sample_peak_db = -120.0;
    double true_peak_dbtp = -120.0;
};

/// 4x oversampled 16-tap Hann-windowed Sinc True-Peak detector for 48kHz stereo (ITU-R BS.1770-4).
/// Matches Editroom `Limiter.swift` (`TruePeakDetector`) coefficient-for-coefficient.
class TruePeakDetector {
public:
    static constexpr size_t kHalf = 8;
    static constexpr size_t kTaps = 2 * kHalf;

    TruePeakDetector();

    /// Feeds the next stereo frame; returns the true peak around the frame `kHalf` frames behind.
    float push(float l, float r);
    void reset();

private:
    float left_[kTaps]{};
    float right_[kTaps]{};
    size_t head_ = 0;
};

/// 5ms (240-frame) look-ahead 4x true-peak brickwall limiter at 48kHz stereo.
/// Matches Editroom `Limiter.swift` (`PeakLimiter`).
class PeakLimiter {
public:
    explicit PeakLimiter(double ceiling_db = -1.0);

    size_t latency() const { return TruePeakDetector::kHalf + kAhead; }
    float ceiling() const { return ceiling_; }

    /// Limits interleaved stereo samples in-place (output delayed by `latency()` frames).
    void process_inplace(float* interleaved_stereo, size_t frame_count);

    /// Drains remaining `latency()` frames as interleaved stereo.
    std::vector<float> flush();

private:
    static constexpr size_t kAhead = 240; // 5ms @ 48kHz
    static constexpr size_t kWindowRingCap = 512; // power of 2 (> kAhead + 2)
    static constexpr size_t kWindowRingMask = kWindowRingCap - 1;

    void step(float l, float r, float& out_l, float& out_r);

    float ceiling_ = 0.8912509f; // -1.0 dBTP
    double release_ = 0.0;
    TruePeakDetector detector_;
    std::vector<float> delay_l_;
    std::vector<float> delay_r_;
    size_t delay_head_ = 0;

    std::array<std::pair<int64_t, float>, kWindowRingCap> window_ring_{};
    size_t win_head_ = 0;
    size_t win_tail_ = 0;
    int64_t frame_index_ = 0;

    std::vector<double> held_;
    size_t held_head_ = 0;
    double held_sum_ = 0.0;
    double gain_ = 1.0;
};

/// Applies look-ahead true-peak limiting in-place with automatic latency compensation (zero A/V drift).
void apply_true_peak_limiter_inplace(std::vector<float>& interleaved_48k_stereo, double ceiling_dbtp = -1.0);

/// Measures ITU-R BS.1770-4 K-weighted integrated loudness (LUFS), sample peak (dBFS), and 4x true peak (dBTP).
/// Input is interleaved stereo float32 at 48kHz.
LoudnessResult measure_loudness_bs1770(const float* interleaved_48k_stereo, size_t frame_count);

/// Iterative (up to 4 passes) loudness normalization + -1.0 dBTP true-peak brickwall limiter.
/// Converges reliably to broadcast/streaming targets (-14 / -16 / -23 LUFS) without clipping.
LoudnessResult normalize_loudness_lufs(
    std::vector<float>& interleaved_48k_stereo,
    double target_lufs,
    double ceiling_dbtp = -1.0
);

struct VoiceIsolationStems {
    /// Polished isolated voice stem (48kHz stereo interleaved float32, exact same length as input).
    std::vector<float> voice;
    /// Residual background/noise stem (`original - isolated`, exact same length as input).
    std::vector<float> rest;
    /// True if an external/neural separator (Spleeter FP16 ONNX or DeepFilterNet3 CLI) was invoked.
    bool used_external_neural = false;
    /// True if stems were loaded directly from persistent `-voice.wav` / `-rest.wav` disk cache.
    bool loaded_from_cache = false;
    /// True if canceled via cancel_flag before completion.
    bool cancelled = false;
    /// Active separation backend ("spleeter_fp16_onnx" | "deepfilter_cli" | "native_7stage" | ...).
    std::string backend_used = "native_7stage";
};

struct VoiceEnhanceProgress {
    std::string asset_id;
    std::string stage = "idle"; // "idle" | "cached" | "denoise" | "align_pass1" | "vocal_polish" | "align_pass2" | "air_and_loudness" | "done" | "cancelled"
    double progress = 0.0;      // 0..1
    bool active = false;
    bool done = false;
    bool from_cache = false;
    bool cancelled = false;
};

struct VoiceEnhanceOptions {
    std::string cache_key; // optional deterministic key -> persists <key>-voice.wav & <key>-rest.wav
    std::string asset_id;  // optional asset ID for UI progress polling
    bool use_disk_cache = true;
    std::atomic<bool>* cancel_flag = nullptr;
    std::function<void(double progress, const std::string& stage)> on_progress;
    std::string stem_engine = "auto"; // "auto" | "spleeter" | "dsp"
};

/// Wave 6 neural 2-stem separator dependency injection hook (implemented in directcut_ai / Spleeter FP16 ONNX).
using NeuralStemSeparatorFn = bool (*)(
    const std::vector<float>& original_48k_stereo,
    std::vector<float>& out_vocals_48k_stereo,
    std::vector<float>& out_accompaniment_48k_stereo,
    std::string* out_backend,
    std::string* out_error
);

void register_neural_stem_separator(NeuralStemSeparatorFn fn);
bool has_neural_stem_separator();

/// Persistent cache directory for `-voice.wav` / `-rest.wav` voice isolation stems.
std::string voice_enhance_cache_dir();

/// Queries current/last voice enhancement progress (for a specific `asset_id` or the latest active job if empty).
VoiceEnhanceProgress get_voice_enhance_progress(const std::string& asset_id = "");

/// 7-stage cross-platform Voice Isolation & studio vocal polish pipeline modeled after Editroom `AudioEnhancer.swift`:
/// 1) Voice isolation (external DeepFilterNet3 CLI hook if configured, else native STFT spectral subtraction + harmonic mask)
/// 2) 2nd-difference cross-correlation phase/latency alignment
/// 3) Exact residual extraction (`rest = original - isolated`) + 7-octave spectral profiling
/// 4) Loudness matching of isolated voice to original level
/// 5) 6-band studio vocal EQ + gentle vocal dynamics + 2nd post-EQ cross-correlation delay alignment
/// 6) High-frequency air recovery (>10.5kHz) gated above pause hiss floor
/// 7) Final loudness calibration & -1.0 dBTP true-peak limiting
VoiceIsolationStems build_voice_isolation_stems(const std::vector<float>& original_48k_stereo);

/// Full-featured variant with persistent `-voice.wav`/`-rest.wav` disk cache, atomic progress reporting, and cancellation.
VoiceIsolationStems build_voice_isolation_stems_ex(
    const std::vector<float>& original_48k_stereo,
    const VoiceEnhanceOptions& options
);

/// Mixes `voice` and `rest` stems by `amount` (0 = original mix, 100 = fully isolated & polished voice).
std::vector<float> mix_voice_isolation_stems(const VoiceIsolationStems& stems, double amount_0_100);

/// Wave 5 dual-track stem mixer: out = voice * (vocal_gain_0_200 / 100) + rest * (background_gain_0_200 / 100).
std::vector<float> mix_voice_isolation_stems_dual(
    const VoiceIsolationStems& stems,
    double vocal_gain_0_200,
    double background_gain_0_200
);

/// Resolves effective linear {vocal_gain, background_gain} multipliers for a `VoiceIsolation` config,
/// honoring `sep_mode` ("vocals_only"|"remove_vocals"|"custom"), explicit `vocal_gain`/`background_gain`, and legacy `amount`.
std::pair<float, float> resolve_voice_isolation_gains(const VoiceIsolation& vi);

/// Returns true if `vi` enables any separation, gain adjustment, or isolation mode.
bool is_voice_isolation_active(const VoiceIsolation& vi);

/// Mixes `voice` and `rest` stems according to full `VoiceIsolation` config (`sep_mode`, gains, and legacy `amount`).
std::vector<float> mix_voice_isolation_stems_config(const VoiceIsolationStems& stems, const VoiceIsolation& vi);

struct StemExportResult {
    bool ok = false;
    std::string vocals_wav_path;
    std::string bg_wav_path;
    double duration_sec = 0.0;
    int sample_rate = 48000;
    int channels = 2;
    bool used_onnx = false;
    std::string engine = "native_7stage";
    std::string error;

    explicit operator bool() const { return ok; }
};

/// Decodes an audio or video file into 48kHz stereo interleaved float32 PCM (WAV fast-path + FFmpeg fallback).
std::vector<float> decode_audio_file_48k_stereo(const std::string& file_path, double max_seconds = 1800.0);

/// Atomically writes 48kHz stereo float32 PCM as a standard 16-bit PCM WAV file.
bool write_wav_pcm16_atomic(const std::string& wav_path, const std::vector<float>& interleaved_48k_stereo);

/// Extracts isolated vocals and background/accompaniment stems from any audio/video file
/// (using 2-stem ONNX hook when installed, else 7-stage high-precision vocal isolation)
/// and atomically writes two 48kHz stereo 16-bit PCM WAV files.
StemExportResult export_separated_stems(
    const std::string& src_audio_or_video_path,
    const std::string& out_vocals_wav,
    const std::string& out_bg_wav,
    const std::string& stem_engine = "auto"
);

/// Convenience single-shot processor for clips with Voice Isolation enabled.
std::vector<float> process_voice_isolation(const std::vector<float>& original_48k_stereo, double amount_0_100);

/// Returns true if `cfg` has one-click cleanup or an active voice FX preset / pitch shift.
bool is_voice_fx_active(const VoiceFxConfig& cfg);

/// Applies Wave 5 one-click vocal clean (80Hz HPF + adaptive spectral denoise + clarity EQ + -14 LUFS / -1.0 dBTP)
/// and/or 8 pure C++20 voice FX presets (chipmunk|robot|telephone|radio|megaphone|deep|echo|cathedral)
/// in-place on 48kHz stereo interleaved float32 PCM.
void apply_voice_fx(std::vector<float>& interleaved_48k_stereo, const VoiceFxConfig& cfg);

/// Pure C++20 pitch-shifter preserving original duration (WSOLA + resampling).
std::vector<float> pitch_shift_preserve_duration(
    const std::vector<float>& interleaved_48k_stereo,
    double semitones,
    int sample_rate = 48000
);

/// Pure C++20 stereo-coherent WSOLA (Waveform Similarity Overlap-Add) pitch-preserving time-stretcher.
/// Speed > 1.0 shortens duration while preserving pitch; speed < 1.0 lengthens duration while preserving pitch.
std::vector<float> time_stretch_wsola(
    const std::vector<float>& interleaved_48k_stereo,
    double speed,
    int sample_rate = 48000
);

} // namespace directcut
