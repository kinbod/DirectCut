// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <cstddef>
#include <string>
#include <vector>

namespace directcut {

/// Runs native C++20 Spleeter 2-stems FP16 STFT + Dual U-Net ONNX separation on interleaved 48kHz stereo PCM.
/// - Band-limited Sinc resamples 48kHz <-> 44.1kHz with exact input/output frame count preservation.
/// - Uses pure C++20 radix-2 4096-FFT / 1024-hop periodic Hann STFT & strict COLA ISTFT.
/// - Chunks low-frequency 1024 bins x 512 frames (448-frame hop + 64-frame cosine crossfade) into FP16 ONNX tensors.
/// - Builds smooth Wiener soft ratio mask preserving original complex phase, and enforces exact energy-conserving
///   residual `out_accomp_48k[i] = original_48k_stereo[i] - out_vocals_48k[i]` (error < 1e-6, preserving >11kHz air).
/// Returns false (setting `out_error`) if ONNX Runtime or either Spleeter model is not installed.
bool run_spleeter_2stems_48k(
    const std::vector<float>& original_48k_stereo,
    std::vector<float>& out_vocals_48k,
    std::vector<float>& out_accomp_48k,
    std::string* out_backend = nullptr,
    std::string* out_error = nullptr
);

/// Self-test helper: evaluates 4096-FFT / 1024-hop periodic Hann STFT -> COLA ISTFT reconstruction error
/// on a composite multi-sine signal over the interior valid range (expected < 1e-4).
double spleeter_stft_roundtrip_error(size_t test_frames = 16384);

} // namespace directcut
