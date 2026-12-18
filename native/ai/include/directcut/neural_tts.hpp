// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <cstdint>
#include <string>
#include <vector>

#include "directcut/speech_synthesizer.hpp"

namespace directcut {

struct OnnxTensorData;

struct AutoregressiveSampleConfig {
    int max_new_tokens = 256;
    int64_t eos_token_id = 2;
    float temperature = 0.8f;
    float top_p = 0.9f;
    float repetition_penalty = 1.15f;
    uint32_t seed = 42u;
};

struct AutoregressiveLoopResult {
    bool ok = false;
    std::vector<int64_t> generated_tokens;
    int steps_executed = 0;
    bool stopped_by_eos = false;
    std::string error;
};

/// Loads a HuggingFace `tokenizer.json` (BPE/Unigram vocab + merges) and encodes UTF-8 text into token IDs.
std::vector<int64_t> tokenize_bpe_json_text(
    const std::string& text,
    const std::string& tokenizer_json_path,
    int max_tokens = 512
);

/// Samples the next token ID from logits using repetition penalty, temperature scaling, and top-p (nucleus) sampling.
int64_t sample_next_token_logits(
    const std::vector<float>& logits,
    const std::vector<int64_t>& history_tokens,
    const AutoregressiveSampleConfig& cfg,
    uint64_t& rng_state
);

/// Generic ONNX autoregressive Transformer decoder loop maintaining all `past_key_values.*` <-> `present.*`
/// KV-cache tensors, growing `attention_mask` & `position_ids`, and stopping on EOS or `max_new_tokens`.
AutoregressiveLoopResult run_autoregressive_kv_decode_loop(
    const std::string& lm_onnx_path,
    const std::vector<OnnxTensorData>& initial_step_inputs,
    const std::string& token_input_name,
    const std::string& embed_onnx_path,
    const AutoregressiveSampleConfig& cfg
);

/// Converts multilingual text into Kokoro-82M v1.0 IPA token IDs (114-token official vocabulary).
/// Performs text/number/punctuation normalization, English/Mandarin-Pinyin/Japanese-Kana/multilingual G2P,
/// surrounds tokens with leading & trailing 0 (PAD) tokens, and strictly caps output length at <= 510 tokens.
std::vector<int64_t> kokoro_text_to_tokens(
    const std::string& text,
    const std::string& language = "en-US"
);

/// Returns the complete built-in metadata catalog of all 54 Kokoro v1.0 multilingual voices
/// (en-US, en-GB, zh-CN, ja-JP, es-ES, fr-FR, hi-IN, it-IT, pt-BR).
std::vector<TtsVoiceInfo> list_kokoro_voices();

/// Runs native local ONNX neural TTS / zero-shot voice cloning:
/// - Kokoro 82M ONNX (`kokoro-v1.0.onnx` + `voices.bin`)
/// - Chatterbox Turbo ONNX zero-shot cloning (`chatterbox-turbo-*.onnx`)
/// - Pocket TTS ONNX (`pocket-tts-*.onnx`)
/// When required neural weights or ONNX Runtime are unavailable, sets `*out_model_missing = true`,
/// writes a diagnostic fallback note into `out_result.backend_note`, and returns false without crashing.
bool run_neural_tts_synthesize(
    const SpeechSynthesisRequest& req,
    SpeechSynthesisResult& out_result,
    bool* out_model_missing = nullptr
);

} // namespace directcut
