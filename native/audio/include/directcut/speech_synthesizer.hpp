// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <string>
#include <vector>

namespace directcut {

struct TtsVoiceInfo {
    std::string id;
    std::string name;
    std::string language; // e.g. "zh-CN", "en-US", "ja-JP"
    std::string gender;   // "female" | "male" | "neutral"
    std::string engine;   // "sapi5" | "kokoro_onnx" | "formant_fallback"
};

struct SpeechSynthesisRequest {
    std::string text;
    std::string language = "zh-CN";
    std::string voice_id;
    double speed = 1.0;            // 0.5 .. 2.0
    double pitch_semitones = 0.0;  // -12.0 .. 12.0
    std::string out_wav_path;
    std::string clone_ref_audio_path;
    std::string kokoro_model_path; // optional Kokoro ONNX model override (or DIRECTCUT_KOKORO_MODEL)
    std::string engine = "auto";   // "auto" | "kokoro" | "chatterbox" | "pocket" | "sapi5"
};

struct SpeechSynthesisResult {
    bool ok = false;
    std::string out_wav_path;
    std::string voice_used;
    std::string engine_used;       // "sapi5" | "kokoro_onnx" | "chatterbox_onnx" | "pocket_onnx" | "formant_fallback"
    bool voice_cloned = false;
    double duration_sec = 0.0;
    double ref_f0_hz = 0.0;
    double syn_f0_hz = 0.0;
    int sample_rate = 48000;
    int channels = 2;
    std::string error;
    std::string backend_note;

    explicit operator bool() const { return ok; }
};

/// Wave 6 neural TTS / zero-shot voice cloning dependency injection hooks (implemented in directcut_ai).
using NeuralTtsSynthesizeFn = bool (*)(
    const SpeechSynthesisRequest& req,
    SpeechSynthesisResult& out_result,
    bool* out_model_missing
);
using NeuralTtsListVoicesFn = std::vector<TtsVoiceInfo> (*)();

void register_neural_tts_provider(NeuralTtsSynthesizeFn synth_fn, NeuralTtsListVoicesFn list_fn);
bool has_neural_tts_provider();

/// Enumerates locally available TTS voices (Windows SAPI5 voices, optional Kokoro ONNX, plus built-in formant fallback).
std::vector<TtsVoiceInfo> list_tts_voices();

/// Synthesizes multilingual speech to a 48kHz stereo 16-bit PCM WAV file,
/// with optional Few-shot voice cloning (YIN F0 alignment + 16-order cepstral/LPC spectral envelope transfer).
SpeechSynthesisResult synthesize_speech(const SpeechSynthesisRequest& req);
bool synthesize_speech(const SpeechSynthesisRequest& req, SpeechSynthesisResult& out_result);

} // namespace directcut
