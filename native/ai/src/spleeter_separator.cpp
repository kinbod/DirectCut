// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/spleeter_separator.hpp"
#include "directcut/ai_engine.hpp"
#include "directcut/str_util.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <complex>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <string>
#include <utility>
#include <vector>

namespace directcut {

namespace {

constexpr int kInputRate = 48000;
constexpr int kSpleeterRate = 44100;
constexpr size_t kFftSize = 4096;
constexpr size_t kHopSize = 1024;
constexpr size_t kPadSize = kFftSize / 2; // 2048-sample centered reflection pad
constexpr size_t kNumBins = kFftSize / 2 + 1; // 2049
constexpr size_t kModelBins = 1024;           // 0 .. ~11.014 kHz @ 44.1kHz
constexpr size_t kChunkFrames = 512;          // ~11.88s per chunk
constexpr size_t kChunkStep = 448;            // 448 valid frames + 64 cosine crossfade overlap
constexpr size_t kChunkOverlap = kChunkFrames - kChunkStep; // 64
constexpr double kTwoPi = 6.283185307179586476925286766559;

// ============================================================================
// Pure C++20 Radix-2 Cooley-Tukey 4096-Point FFT / IFFT (Zero External Deps)
// ============================================================================

struct Radix2Fft4096Plan {
    std::array<size_t, kFftSize> bit_rev{};
    std::array<std::complex<double>, kFftSize / 2> twiddle_fwd{};
    std::array<std::complex<double>, kFftSize / 2> twiddle_inv{};
    std::array<double, kFftSize> hann_window{};

    Radix2Fft4096Plan() {
        constexpr size_t kBits = 12; // log2(4096)
        for (size_t i = 0; i < kFftSize; ++i) {
            size_t r = 0;
            size_t v = i;
            for (size_t b = 0; b < kBits; ++b) {
                r = (r << 1) | (v & 1u);
                v >>= 1;
            }
            bit_rev[i] = r;
        }
        for (size_t k = 0; k < kFftSize / 2; ++k) {
            const double angle = kTwoPi * static_cast<double>(k) / static_cast<double>(kFftSize);
            const double c = std::cos(angle);
            const double s = std::sin(angle);
            twiddle_fwd[k] = std::complex<double>(c, -s);
            twiddle_inv[k] = std::complex<double>(c, s);
        }
        // Periodic Hann window (satisfies exact COLA sum_m w[n - m*1024]^2 == 1.5).
        for (size_t n = 0; n < kFftSize; ++n) {
            hann_window[n] = 0.5 * (1.0 - std::cos(kTwoPi * static_cast<double>(n) / static_cast<double>(kFftSize)));
        }
    }

    static const Radix2Fft4096Plan& shared() {
        static const Radix2Fft4096Plan plan;
        return plan;
    }

    void transform_inplace(std::complex<double>* data, bool inverse) const {
        for (size_t i = 0; i < kFftSize; ++i) {
            const size_t j = bit_rev[i];
            if (i < j) {
                std::swap(data[i], data[j]);
            }
        }

        const auto& tw = inverse ? twiddle_inv : twiddle_fwd;
        for (size_t len = 2; len <= kFftSize; len <<= 1) {
            const size_t half = len >> 1;
            const size_t step = kFftSize / len;
            for (size_t i = 0; i < kFftSize; i += len) {
                size_t tw_idx = 0;
                for (size_t j = 0; j < half; ++j) {
                    const std::complex<double> u = data[i + j];
                    const std::complex<double> v = data[i + j + half] * tw[tw_idx];
                    data[i + j] = u + v;
                    data[i + j + half] = u - v;
                    tw_idx += step;
                }
            }
        }

        if (inverse) {
            constexpr double kInvN = 1.0 / static_cast<double>(kFftSize);
            for (size_t i = 0; i < kFftSize; ++i) {
                data[i] *= kInvN;
            }
        }
    }
};

// ============================================================================
// Band-Limited Windowed-Sinc Resampler (48000 Hz <-> 44100 Hz)
// ============================================================================

inline double sinc_norm(double x) {
    if (std::abs(x) < 1e-12) return 1.0;
    const double px = kPi * x;
    return std::sin(px) / px;
}

inline double blackman_harris_window(double t_norm) {
    // t_norm in [-1, 1]
    if (t_norm < -1.0 || t_norm > 1.0) return 0.0;
    const double u = 0.5 * (t_norm + 1.0); // [0, 1]
    return 0.35875 - 0.48829 * std::cos(kTwoPi * u) +
           0.14128 * std::cos(2.0 * kTwoPi * u) -
           0.01168 * std::cos(3.0 * kTwoPi * u);
}

struct PolyphaseSincTable {
    static constexpr int kHalfTaps = 16;
    static constexpr int kTaps = 2 * kHalfTaps; // 32 taps
    int phases = 1;
    std::vector<float> coeffs; // phases * kTaps

    PolyphaseSincTable(int num_phases, double cutoff_scale) : phases(num_phases) {
        coeffs.resize(static_cast<size_t>(phases) * static_cast<size_t>(kTaps), 0.0f);
        for (int p = 0; p < phases; ++p) {
            const double frac = static_cast<double>(p) / static_cast<double>(phases);
            double sum = 0.0;
            std::array<double, kTaps> row{};
            for (int t = 0; t < kTaps; ++t) {
                const double offset = static_cast<double>(t - kHalfTaps + 1) - frac;
                const double win = blackman_harris_window(offset / static_cast<double>(kHalfTaps));
                const double v = cutoff_scale * sinc_norm(offset * cutoff_scale) * win;
                row[static_cast<size_t>(t)] = v;
                sum += v;
            }
            const double inv = (std::abs(sum) > 1e-12) ? (1.0 / sum) : 1.0;
            float* dst = coeffs.data() + static_cast<size_t>(p) * static_cast<size_t>(kTaps);
            for (int t = 0; t < kTaps; ++t) {
                dst[t] = static_cast<float>(row[static_cast<size_t>(t)] * inv);
            }
        }
    }
};

// Exact rational resampling for 48000 -> 44100 (ratio = 147 / 160) and 44100 -> 48000 (ratio = 160 / 147).
void resample_stereo_48k_to_44k1(
    const std::vector<float>& in_48k_interleaved,
    std::vector<float>& out_44k1_l,
    std::vector<float>& out_44k1_r
) {
    const size_t in_frames = in_48k_interleaved.size() / 2u;
    if (in_frames == 0) {
        out_44k1_l.clear();
        out_44k1_r.clear();
        return;
    }

    // 48000 / 44100 = 160 / 147; anti-aliasing low-pass cutoff at 0.94 * (147/160).
    static const PolyphaseSincTable kDownTable(147, 0.94 * (147.0 / 160.0));

    const size_t out_frames = std::max<size_t>(
        1u,
        static_cast<size_t>(std::llround(static_cast<double>(in_frames) * static_cast<double>(kSpleeterRate) / static_cast<double>(kInputRate)))
    );
    out_44k1_l.resize(out_frames);
    out_44k1_r.resize(out_frames);

    const int64_t max_in = static_cast<int64_t>(in_frames) - 1;
    const float* src = in_48k_interleaved.data();

    for (size_t k = 0; k < out_frames; ++k) {
        const uint64_t num = static_cast<uint64_t>(k) * 160ULL;
        const int64_t base_idx = static_cast<int64_t>(num / 147ULL);
        const int phase = static_cast<int>(num % 147ULL);
        const float* taps = kDownTable.coeffs.data() + static_cast<size_t>(phase) * static_cast<size_t>(PolyphaseSincTable::kTaps);

        double acc_l = 0.0;
        double acc_r = 0.0;
        const int64_t start_idx = base_idx - PolyphaseSincTable::kHalfTaps + 1;
        for (int t = 0; t < PolyphaseSincTable::kTaps; ++t) {
            int64_t idx = start_idx + t;
            if (idx < 0) idx = 0;
            else if (idx > max_in) idx = max_in;
            const float w = taps[t];
            const size_t o = static_cast<size_t>(idx) * 2u;
            acc_l += static_cast<double>(src[o + 0]) * static_cast<double>(w);
            acc_r += static_cast<double>(src[o + 1]) * static_cast<double>(w);
        }
        out_44k1_l[k] = static_cast<float>(acc_l);
        out_44k1_r[k] = static_cast<float>(acc_r);
    }
}

void resample_stereo_44k1_to_48k(
    const std::vector<float>& in_44k1_l,
    const std::vector<float>& in_44k1_r,
    size_t target_48k_frames,
    std::vector<float>& out_48k_interleaved
) {
    out_48k_interleaved.assign(target_48k_frames * 2u, 0.0f);
    const size_t in_frames = std::min(in_44k1_l.size(), in_44k1_r.size());
    if (in_frames == 0 || target_48k_frames == 0) return;

    // 44100 / 48000 = 147 / 160; reconstruction filter cutoff at 0.94 Nyquist.
    static const PolyphaseSincTable kUpTable(160, 0.94);

    const int64_t max_in = static_cast<int64_t>(in_frames) - 1;
    for (size_t k = 0; k < target_48k_frames; ++k) {
        const uint64_t num = static_cast<uint64_t>(k) * 147ULL;
        const int64_t base_idx = static_cast<int64_t>(num / 160ULL);
        const int phase = static_cast<int>(num % 160ULL);
        const float* taps = kUpTable.coeffs.data() + static_cast<size_t>(phase) * static_cast<size_t>(PolyphaseSincTable::kTaps);

        double acc_l = 0.0;
        double acc_r = 0.0;
        const int64_t start_idx = base_idx - PolyphaseSincTable::kHalfTaps + 1;
        for (int t = 0; t < PolyphaseSincTable::kTaps; ++t) {
            int64_t idx = start_idx + t;
            if (idx < 0) idx = 0;
            else if (idx > max_in) idx = max_in;
            const double w = static_cast<double>(taps[t]);
            acc_l += static_cast<double>(in_44k1_l[static_cast<size_t>(idx)]) * w;
            acc_r += static_cast<double>(in_44k1_r[static_cast<size_t>(idx)]) * w;
        }
        out_48k_interleaved[k * 2u + 0] = static_cast<float>(acc_l);
        out_48k_interleaved[k * 2u + 1] = static_cast<float>(acc_r);
    }
}

// ============================================================================
// 4096-FFT / 1024-Hop Periodic Hann STFT & Strict COLA ISTFT
// ============================================================================

struct StftComplexFrame {
    std::vector<float> re; // num_frames * kNumBins
    std::vector<float> im; // num_frames * kNumBins
    size_t num_frames = 0;
};

void compute_stft_channel(const std::vector<float>& signal, StftComplexFrame& out) {
    const size_t sig_len = signal.size();
    const size_t padded_len = sig_len + 2u * kPadSize;
    const size_t num_frames = (padded_len <= kFftSize)
        ? 1u
        : (1u + (padded_len - kFftSize + kHopSize - 1u) / kHopSize);

    // Centered reflection padding (falls back to zero-pad for trivial 1-sample signals).
    std::vector<double> padded(padded_len, 0.0);
    for (size_t i = 0; i < sig_len; ++i) {
        padded[kPadSize + i] = static_cast<double>(signal[i]);
    }
    if (sig_len > 1) {
        const size_t period = 2u * (sig_len - 1u);
        for (size_t i = 0; i < kPadSize; ++i) {
            const size_t left_mod = (kPadSize - i) % period;
            const size_t left_idx = (left_mod < sig_len) ? left_mod : (period - left_mod);
            padded[i] = static_cast<double>(signal[left_idx]);

            const size_t right_off = (i + 1u) % period;
            const size_t right_idx = (right_off < sig_len) ? (sig_len - 1u - right_off) : (right_off - (sig_len - 1u));
            padded[kPadSize + sig_len + i] = static_cast<double>(signal[right_idx]);
        }
    }

    out.num_frames = num_frames;
    out.re.assign(num_frames * kNumBins, 0.0f);
    out.im.assign(num_frames * kNumBins, 0.0f);

    const auto& plan = Radix2Fft4096Plan::shared();
    std::array<std::complex<double>, kFftSize> buf{};

    for (size_t f = 0; f < num_frames; ++f) {
        const size_t pos = f * kHopSize;
        for (size_t n = 0; n < kFftSize; ++n) {
            const double sample = (pos + n < padded_len) ? padded[pos + n] : 0.0;
            buf[n] = std::complex<double>(sample * plan.hann_window[n], 0.0);
        }
        plan.transform_inplace(buf.data(), false);
        float* dst_re = out.re.data() + f * kNumBins;
        float* dst_im = out.im.data() + f * kNumBins;
        for (size_t b = 0; b < kNumBins; ++b) {
            dst_re[b] = static_cast<float>(buf[b].real());
            dst_im[b] = static_cast<float>(buf[b].imag());
        }
    }
}

void compute_istft_channel(
    const StftComplexFrame& stft,
    size_t out_len,
    std::vector<float>& out_signal
) {
    out_signal.assign(out_len, 0.0f);
    if (out_len == 0 || stft.num_frames == 0) return;

    const size_t padded_len = std::max(out_len + 2u * kPadSize, (stft.num_frames - 1u) * kHopSize + kFftSize);
    std::vector<double> acc(padded_len, 0.0);
    std::vector<double> norm(padded_len, 0.0);

    const auto& plan = Radix2Fft4096Plan::shared();
    std::array<std::complex<double>, kFftSize> buf{};

    for (size_t f = 0; f < stft.num_frames; ++f) {
        const float* src_re = stft.re.data() + f * kNumBins;
        const float* src_im = stft.im.data() + f * kNumBins;

        buf[0] = std::complex<double>(static_cast<double>(src_re[0]), 0.0);
        buf[kFftSize / 2] = std::complex<double>(static_cast<double>(src_re[kFftSize / 2]), 0.0);
        for (size_t b = 1; b < kFftSize / 2; ++b) {
            const double re = static_cast<double>(src_re[b]);
            const double im = static_cast<double>(src_im[b]);
            buf[b] = std::complex<double>(re, im);
            buf[kFftSize - b] = std::complex<double>(re, -im);
        }

        plan.transform_inplace(buf.data(), true);

        const size_t pos = f * kHopSize;
        for (size_t n = 0; n < kFftSize; ++n) {
            const double w = plan.hann_window[n];
            acc[pos + n] += buf[n].real() * w;
            norm[pos + n] += w * w;
        }
    }

    for (size_t i = 0; i < out_len; ++i) {
        const double denom = norm[kPadSize + i];
        out_signal[i] = (denom > 1e-12) ? static_cast<float>(acc[kPadSize + i] / denom) : 0.0f;
    }
}

// ============================================================================
// ONNX Spleeter U-Net Layout Detection & Batched Chunk Inference
// ============================================================================

enum class SpleeterTensorLayout {
    ChannelSplitTF,  // [2, num_splits, T, F] (official sherpa-onnx spleeter-2stems-fp16 FLOAT I/O)
    BatchChannelTF,  // [1, 2, T, F]
    BatchTFChannel,  // [1, T, F, 2]
    ChannelTF,       // [2, T, F]
    TFChannel        // [T, F, 2]
};

struct SpleeterIoLayout {
    std::string input_name;
    std::string output_name;
    SpleeterTensorLayout tensor_layout = SpleeterTensorLayout::ChannelSplitTF;
    bool dynamic_splits = false; // true when dim1 is dynamic (-1) on [2, num_splits, T, F]
    size_t chunk_frames = kChunkFrames;
    size_t freq_bins = kModelBins;
    bool prefer_fp16 = false; // Official fp16 Spleeter ONNX models expose FLOAT (FP32) I/O boundaries
};

bool resolve_spleeter_model_file(
    const char* primary_id,
    const char* alt_filename,
    const char* short_filename,
    std::string& out_path
) {
    if (resolve_installed_model_path(primary_id, out_path)) return true;
    if (resolve_installed_model_path(alt_filename, out_path)) return true;
    if (short_filename && *short_filename && resolve_installed_model_path(short_filename, out_path)) return true;
    return false;
}

bool probe_spleeter_layout(const std::string& model_path, SpleeterIoLayout& layout, std::string& err) {
    const OnnxModelIoSpec io = inspect_onnx_model_io(model_path);
    if (!io.valid || io.input_names.empty() || io.output_names.empty()) {
        err = io.error.empty() ? ("Failed to inspect Spleeter ONNX model: " + model_path) : io.error;
        return false;
    }

    layout.input_name = io.input_names[0];
    layout.output_name = io.output_names[0];
    layout.tensor_layout = SpleeterTensorLayout::BatchChannelTF;
    layout.dynamic_splits = false;
    layout.chunk_frames = kChunkFrames;
    layout.freq_bins = kModelBins;
    // Prefer FP32 first: real sherpa-onnx `*.fp16.onnx` weights cast internally and expect FLOAT I/O.
    // Automatic FP32 <-> FP16 retry in inference still handles any pure-FP16 exported graph.
    layout.prefer_fp16 = false;

    if (!io.input_shapes.empty()) {
        const auto& s = io.input_shapes[0];
        if (s.size() == 4) {
            const bool dim2_is_frames = (s[2] >= 64 && s[2] <= 2048);
            const bool dim3_is_bins = (s[3] >= 256 && s[3] <= static_cast<int64_t>(kNumBins));
            if (s[0] == 2 && (dim2_is_frames || s[2] <= 0) && (dim3_is_bins || s[3] <= 0)) {
                // Exact match for real Spleeter 2-stems ONNX: [2, num_splits(-1), 512, 1024] FLOAT.
                layout.tensor_layout = SpleeterTensorLayout::ChannelSplitTF;
                layout.dynamic_splits = (s[1] <= 0);
                if (dim2_is_frames) layout.chunk_frames = static_cast<size_t>(s[2]);
                if (dim3_is_bins) layout.freq_bins = static_cast<size_t>(s[3]);
            } else if (s[3] == 2 && s[1] != 2) {
                layout.tensor_layout = SpleeterTensorLayout::BatchTFChannel;
                if (s[1] >= 64 && s[1] <= 2048) layout.chunk_frames = static_cast<size_t>(s[1]);
                if (s[2] >= 256 && s[2] <= static_cast<int64_t>(kNumBins)) layout.freq_bins = static_cast<size_t>(s[2]);
            } else {
                layout.tensor_layout = SpleeterTensorLayout::BatchChannelTF;
                if (dim2_is_frames) layout.chunk_frames = static_cast<size_t>(s[2]);
                if (dim3_is_bins) layout.freq_bins = static_cast<size_t>(s[3]);
            }
        } else if (s.size() == 3) {
            if (s[2] == 2 && s[0] != 2) {
                layout.tensor_layout = SpleeterTensorLayout::TFChannel;
                if (s[0] >= 64 && s[0] <= 2048) layout.chunk_frames = static_cast<size_t>(s[0]);
                if (s[1] >= 256 && s[1] <= static_cast<int64_t>(kNumBins)) layout.freq_bins = static_cast<size_t>(s[1]);
            } else {
                layout.tensor_layout = SpleeterTensorLayout::ChannelTF;
                if (s[1] >= 64 && s[1] <= 2048) layout.chunk_frames = static_cast<size_t>(s[1]);
                if (s[2] >= 256 && s[2] <= static_cast<int64_t>(kNumBins)) layout.freq_bins = static_cast<size_t>(s[2]);
            }
        }
    }
    return true;
}

bool run_spleeter_unet_batch(
    const std::string& model_path,
    SpleeterIoLayout& layout,
    const std::vector<std::vector<float>>& batch_mag_ch0, // B chunks, each T * F
    const std::vector<std::vector<float>>& batch_mag_ch1, // B chunks, each T * F
    std::vector<std::vector<float>>& out_mag_ch0,         // B chunks, each T * F
    std::vector<std::vector<float>>& out_mag_ch1,         // B chunks, each T * F
    std::string& err
) {
    const size_t B = batch_mag_ch0.size();
    if (B == 0 || batch_mag_ch1.size() != B) {
        err = "Empty or mismatched Spleeter batch input.";
        return false;
    }
    const size_t T = layout.chunk_frames;
    const size_t F = layout.freq_bins;
    const size_t plane = T * F;
    const size_t total = 2u * B * plane;

    if (B > 1u && layout.tensor_layout != SpleeterTensorLayout::ChannelSplitTF) {
        err = "Multi-chunk batching requires [2, num_splits, T, F] layout.";
        return false;
    }
    for (size_t b = 0; b < B; ++b) {
        if (batch_mag_ch0[b].size() < plane || batch_mag_ch1[b].size() < plane) {
            err = "Spleeter chunk buffer smaller than expected T*F plane.";
            return false;
        }
    }

    auto build_tensor = [&](bool use_fp16) -> OnnxTensorData {
        OnnxTensorData t;
        t.name = layout.input_name;
        t.dtype = use_fp16 ? OnnxDType::Float16 : OnnxDType::Float32;
        switch (layout.tensor_layout) {
            case SpleeterTensorLayout::ChannelSplitTF:
                t.shape = {2, static_cast<int64_t>(B), static_cast<int64_t>(T), static_cast<int64_t>(F)};
                break;
            case SpleeterTensorLayout::BatchChannelTF:
                t.shape = {1, 2, static_cast<int64_t>(T), static_cast<int64_t>(F)};
                break;
            case SpleeterTensorLayout::BatchTFChannel:
                t.shape = {1, static_cast<int64_t>(T), static_cast<int64_t>(F), 2};
                break;
            case SpleeterTensorLayout::ChannelTF:
                t.shape = {2, static_cast<int64_t>(T), static_cast<int64_t>(F)};
                break;
            case SpleeterTensorLayout::TFChannel:
                t.shape = {static_cast<int64_t>(T), static_cast<int64_t>(F), 2};
                break;
        }

        const bool channels_last =
            (layout.tensor_layout == SpleeterTensorLayout::BatchTFChannel ||
             layout.tensor_layout == SpleeterTensorLayout::TFChannel);

        if (use_fp16) {
            t.f16.resize(total, 0u);
            if (channels_last) {
                for (size_t i = 0; i < plane; ++i) {
                    t.f16[i * 2u + 0] = float32_to_fp16(batch_mag_ch0[0][i]);
                    t.f16[i * 2u + 1] = float32_to_fp16(batch_mag_ch1[0][i]);
                }
            } else {
                // Both [2, B, T, F] and [1, 2, T, F] / [2, T, F] (when B==1) pack all ch0 planes then all ch1 planes.
                for (size_t b = 0; b < B; ++b) {
                    const size_t off0 = b * plane;
                    const size_t off1 = (B + b) * plane;
                    for (size_t i = 0; i < plane; ++i) {
                        t.f16[off0 + i] = float32_to_fp16(batch_mag_ch0[b][i]);
                        t.f16[off1 + i] = float32_to_fp16(batch_mag_ch1[b][i]);
                    }
                }
            }
        } else {
            t.f32.resize(total, 0.0f);
            if (channels_last) {
                for (size_t i = 0; i < plane; ++i) {
                    t.f32[i * 2u + 0] = batch_mag_ch0[0][i];
                    t.f32[i * 2u + 1] = batch_mag_ch1[0][i];
                }
            } else {
                for (size_t b = 0; b < B; ++b) {
                    const size_t off0 = b * plane;
                    const size_t off1 = (B + b) * plane;
                    std::copy_n(batch_mag_ch0[b].begin(), plane, t.f32.begin() + static_cast<ptrdiff_t>(off0));
                    std::copy_n(batch_mag_ch1[b].begin(), plane, t.f32.begin() + static_cast<ptrdiff_t>(off1));
                }
            }
        }
        return t;
    };

    std::vector<OnnxTensorData> outputs;
    bool ok = run_onnx_session_multi(
        model_path,
        {build_tensor(layout.prefer_fp16)},
        {layout.output_name},
        outputs,
        &err
    );
    if (!ok) {
        // Automatic FP32 <-> FP16 fallback if the exported ONNX graph uses the alternate precision.
        std::string retry_err;
        if (run_onnx_session_multi(
                model_path,
                {build_tensor(!layout.prefer_fp16)},
                {layout.output_name},
                outputs,
                &retry_err)) {
            layout.prefer_fp16 = !layout.prefer_fp16;
            err.clear();
            ok = true;
        } else {
            if (!retry_err.empty()) err += " | retry: " + retry_err;
            return false;
        }
    }

    if (outputs.empty()) {
        err = "Spleeter ONNX session returned no output tensor.";
        return false;
    }

    const OnnxTensorData& out_t = outputs[0];
    std::vector<float> flat;
    if (out_t.dtype == OnnxDType::Float16) {
        flat.resize(out_t.f16.size());
        for (size_t i = 0; i < out_t.f16.size(); ++i) {
            flat[i] = fp16_to_float32(out_t.f16[i]);
        }
    } else if (out_t.dtype == OnnxDType::Float32) {
        flat = out_t.f32;
    } else {
        err = "Unexpected Spleeter ONNX output dtype.";
        return false;
    }

    if (flat.size() < total) {
        err = "Spleeter ONNX output element count smaller than expected chunk size.";
        return false;
    }

    bool out_channels_last =
        (layout.tensor_layout == SpleeterTensorLayout::BatchTFChannel ||
         layout.tensor_layout == SpleeterTensorLayout::TFChannel);
    bool out_channel_split = (layout.tensor_layout == SpleeterTensorLayout::ChannelSplitTF);
    bool out_split_major = false;

    if (out_t.shape.size() == 4) {
        if (out_t.shape[0] == 2 && (out_t.shape[1] == static_cast<int64_t>(B) || out_t.shape[1] <= 0)) {
            out_channel_split = true;
            out_channels_last = false;
        } else if (B > 1u && out_t.shape[0] == static_cast<int64_t>(B) && out_t.shape[1] == 2) {
            out_channel_split = false;
            out_channels_last = false;
            out_split_major = true;
        } else if (out_t.shape[3] == 2 && out_t.shape[1] != 2 && out_t.shape[0] != 2) {
            out_channels_last = true;
            out_channel_split = false;
        } else if (out_t.shape[1] == 2 && out_t.shape[3] != 2) {
            out_channels_last = false;
            out_channel_split = false;
        }
    } else if (out_t.shape.size() == 3) {
        out_channel_split = false;
        if (out_t.shape[2] == 2 && out_t.shape[0] != 2) out_channels_last = true;
        else if (out_t.shape[0] == 2 && out_t.shape[2] != 2) out_channels_last = false;
    }

    out_mag_ch0.assign(B, std::vector<float>(plane, 0.0f));
    out_mag_ch1.assign(B, std::vector<float>(plane, 0.0f));

    if (out_channels_last && B == 1u) {
        for (size_t i = 0; i < plane; ++i) {
            const float v0 = flat[i * 2u + 0];
            const float v1 = flat[i * 2u + 1];
            out_mag_ch0[0][i] = std::isfinite(v0) ? std::max(0.0f, v0) : 0.0f;
            out_mag_ch1[0][i] = std::isfinite(v1) ? std::max(0.0f, v1) : 0.0f;
        }
    } else if (out_split_major) {
        // [B, 2, T, F]
        for (size_t b = 0; b < B; ++b) {
            const size_t off0 = (b * 2u) * plane;
            const size_t off1 = (b * 2u + 1u) * plane;
            for (size_t i = 0; i < plane; ++i) {
                const float v0 = flat[off0 + i];
                const float v1 = flat[off1 + i];
                out_mag_ch0[b][i] = std::isfinite(v0) ? std::max(0.0f, v0) : 0.0f;
                out_mag_ch1[b][i] = std::isfinite(v1) ? std::max(0.0f, v1) : 0.0f;
            }
        }
    } else {
        // [2, B, T, F] (when out_channel_split) or [1, 2, T, F] / [2, T, F] (when B == 1)
        (void)out_channel_split;
        for (size_t b = 0; b < B; ++b) {
            const size_t off0 = b * plane;
            const size_t off1 = (B + b) * plane;
            for (size_t i = 0; i < plane; ++i) {
                const float v0 = flat[off0 + i];
                const float v1 = flat[off1 + i];
                out_mag_ch0[b][i] = std::isfinite(v0) ? std::max(0.0f, v0) : 0.0f;
                out_mag_ch1[b][i] = std::isfinite(v1) ? std::max(0.0f, v1) : 0.0f;
            }
        }
    }
    return true;
}

bool run_spleeter_unet_chunk(
    const std::string& model_path,
    SpleeterIoLayout& layout,
    const std::vector<float>& chunk_mag_ch0, // T * F
    const std::vector<float>& chunk_mag_ch1, // T * F
    std::vector<float>& out_mag_ch0,         // T * F
    std::vector<float>& out_mag_ch1,         // T * F
    std::string& err
) {
    std::vector<std::vector<float>> in0 = {chunk_mag_ch0};
    std::vector<std::vector<float>> in1 = {chunk_mag_ch1};
    std::vector<std::vector<float>> o0;
    std::vector<std::vector<float>> o1;
    if (!run_spleeter_unet_batch(model_path, layout, in0, in1, o0, o1, err)) {
        return false;
    }
    out_mag_ch0 = std::move(o0[0]);
    out_mag_ch1 = std::move(o1[0]);
    return true;
}

} // namespace

double spleeter_stft_roundtrip_error(size_t test_frames) {
    const size_t n = std::max<size_t>(kFftSize + 64u, test_frames);
    std::vector<float> sig(n, 0.0f);
    for (size_t i = 0; i < n; ++i) {
        const double t = static_cast<double>(i) / static_cast<double>(kSpleeterRate);
        const double s = 0.45 * std::sin(kTwoPi * 220.0 * t) +
                         0.30 * std::sin(kTwoPi * 880.0 * t + 0.7) +
                         0.20 * std::sin(kTwoPi * 3520.0 * t + 1.9);
        sig[i] = static_cast<float>(s);
    }

    StftComplexFrame stft;
    compute_stft_channel(sig, stft);

    std::vector<float> recon;
    compute_istft_channel(stft, n, recon);
    if (recon.size() != n) return 1.0;

    const size_t lo = (n > 2u * kFftSize) ? kFftSize : 0u;
    const size_t hi = (n > 2u * kFftSize) ? (n - kFftSize) : n;
    double max_err = 0.0;
    for (size_t i = lo; i < hi; ++i) {
        max_err = std::max(max_err, std::abs(static_cast<double>(sig[i]) - static_cast<double>(recon[i])));
    }
    return max_err;
}

bool run_spleeter_2stems_48k(
    const std::vector<float>& original_48k_stereo,
    std::vector<float>& out_vocals_48k,
    std::vector<float>& out_accomp_48k,
    std::string* out_backend,
    std::string* out_error
) {
    out_vocals_48k.clear();
    out_accomp_48k.clear();
    if (out_backend) out_backend->clear();
    if (out_error) out_error->clear();

    auto fail = [&](const std::string& msg) -> bool {
        if (out_error) *out_error = msg;
        return false;
    };

    if (original_48k_stereo.size() < 2u || (original_48k_stereo.size() % 2u) != 0u) {
        return fail("Input audio buffer must be non-empty interleaved 48kHz stereo float32 PCM.");
    }
    if (!onnx_runtime_available()) {
        return fail("ONNX Runtime is unavailable; falling back to native 7-stage DSP stem separator.");
    }

    std::string vocals_model_path;
    std::string accomp_model_path;
    const bool has_vocals = resolve_spleeter_model_file(
        "spleeter-2stems-vocals",
        "spleeter-2stems-vocals.fp16.onnx",
        "vocals.fp16.onnx",
        vocals_model_path
    );
    const bool has_accomp = resolve_spleeter_model_file(
        "spleeter-2stems-accompaniment",
        "spleeter-2stems-accompaniment.fp16.onnx",
        "accompaniment.fp16.onnx",
        accomp_model_path
    );
    if (!has_vocals || !has_accomp) {
        std::string missing;
        if (!has_vocals) missing += "spleeter-2stems-vocals";
        if (!has_accomp) {
            if (!missing.empty()) missing += ", ";
            missing += "spleeter-2stems-accompaniment";
        }
        return fail("Missing Spleeter 2-stems ONNX model(s): " + missing);
    }

    SpleeterIoLayout vocals_layout;
    SpleeterIoLayout accomp_layout;
    std::string probe_err;
    if (!probe_spleeter_layout(vocals_model_path, vocals_layout, probe_err)) {
        return fail(probe_err);
    }
    if (!probe_spleeter_layout(accomp_model_path, accomp_layout, probe_err)) {
        return fail(probe_err);
    }
    if (vocals_layout.chunk_frames != accomp_layout.chunk_frames ||
        vocals_layout.freq_bins != accomp_layout.freq_bins) {
        return fail("Vocals and accompaniment Spleeter ONNX models have incompatible spectrogram dimensions.");
    }

    // 1. High-quality anti-aliased Sinc resample: 48000 Hz -> 44100 Hz.
    const size_t total_48k_frames = original_48k_stereo.size() / 2u;
    std::vector<float> sig_44k_l;
    std::vector<float> sig_44k_r;
    resample_stereo_48k_to_44k1(original_48k_stereo, sig_44k_l, sig_44k_r);
    const size_t total_44k_frames = sig_44k_l.size();

    // 2. 4096-FFT / 1024-hop periodic Hann STFT per channel.
    StftComplexFrame stft_l;
    StftComplexFrame stft_r;
    compute_stft_channel(sig_44k_l, stft_l);
    compute_stft_channel(sig_44k_r, stft_r);
    const size_t num_frames = stft_l.num_frames;

    const size_t T = vocals_layout.chunk_frames;
    const size_t F = std::min(vocals_layout.freq_bins, kNumBins);
    const size_t overlap = (T >= 128u) ? std::min<size_t>(kChunkOverlap, T / 4u) : 0u;
    const size_t step = std::max<size_t>(1u, T - overlap);

    // 3. Chunk low-frequency magnitude spectrogram (F x T) with cosine crossfade overlap.
    //    When both models accept dynamic `[2, num_splits, T, F]`, batch multiple chunks per Run for GPU throughput.
    std::vector<float> pred_v_l(num_frames * F, 0.0f);
    std::vector<float> pred_v_r(num_frames * F, 0.0f);
    std::vector<float> pred_a_l(num_frames * F, 0.0f);
    std::vector<float> pred_a_r(num_frames * F, 0.0f);
    std::vector<float> frame_weight_sum(num_frames, 0.0f);

    std::vector<size_t> chunk_starts;
    for (size_t s = 0; s < num_frames; s += step) {
        chunk_starts.push_back(s);
        if (s + T >= num_frames) break;
    }
    if (chunk_starts.empty()) chunk_starts.push_back(0u);

    auto accumulate_chunk_result = [&](
        size_t ci,
        const std::vector<float>& out_v_l,
        const std::vector<float>& out_v_r,
        const std::vector<float>& out_a_l,
        const std::vector<float>& out_a_r
    ) {
        const size_t c_start = chunk_starts[ci];
        const size_t valid_t = std::min(T, num_frames - c_start);
        const bool has_left_ov = (ci > 0 && overlap > 0);
        const bool has_right_ov = (ci + 1 < chunk_starts.size() && overlap > 0);

        for (size_t t = 0; t < valid_t; ++t) {
            float w = 1.0f;
            if (has_left_ov && t < overlap) {
                const double u = (static_cast<double>(t) + 0.5) / static_cast<double>(overlap);
                w = static_cast<float>(0.5 - 0.5 * std::cos(kPi * u));
            } else if (has_right_ov && t >= T - overlap) {
                const double u = (static_cast<double>(t - (T - overlap)) + 0.5) / static_cast<double>(overlap);
                w = static_cast<float>(0.5 + 0.5 * std::cos(kPi * u));
            }

            const size_t gf = c_start + t;
            frame_weight_sum[gf] += w;
            const size_t src_off = t * F;
            const size_t dst_off = gf * F;
            for (size_t b = 0; b < F; ++b) {
                pred_v_l[dst_off + b] += out_v_l[src_off + b] * w;
                pred_v_r[dst_off + b] += out_v_r[src_off + b] * w;
                pred_a_l[dst_off + b] += out_a_l[src_off + b] * w;
                pred_a_r[dst_off + b] += out_a_r[src_off + b] * w;
            }
        }
    };

    auto fill_chunk_mag = [&](size_t c_start, std::vector<float>& dst_l_buf, std::vector<float>& dst_r_buf) {
        dst_l_buf.assign(T * F, 0.0f);
        dst_r_buf.assign(T * F, 0.0f);
        const size_t valid_t = std::min(T, num_frames - c_start);
        for (size_t t = 0; t < valid_t; ++t) {
            const size_t gf = c_start + t;
            const float* re_l = stft_l.re.data() + gf * kNumBins;
            const float* im_l = stft_l.im.data() + gf * kNumBins;
            const float* re_r = stft_r.re.data() + gf * kNumBins;
            const float* im_r = stft_r.im.data() + gf * kNumBins;
            float* dst_l = dst_l_buf.data() + t * F;
            float* dst_r = dst_r_buf.data() + t * F;
            for (size_t b = 0; b < F; ++b) {
                dst_l[b] = std::hypot(re_l[b], im_l[b]);
                dst_r[b] = std::hypot(re_r[b], im_r[b]);
            }
        }
    };

    constexpr size_t kMaxBatchSplits = 8u;
    bool can_batch =
        (vocals_layout.tensor_layout == SpleeterTensorLayout::ChannelSplitTF && vocals_layout.dynamic_splits &&
         accomp_layout.tensor_layout == SpleeterTensorLayout::ChannelSplitTF && accomp_layout.dynamic_splits);

    for (size_t ci = 0; ci < chunk_starts.size();) {
        const size_t batch_n = can_batch
            ? std::min(kMaxBatchSplits, chunk_starts.size() - ci)
            : 1u;

        if (batch_n > 1u) {
            std::vector<std::vector<float>> batch_in_l(batch_n);
            std::vector<std::vector<float>> batch_in_r(batch_n);
            for (size_t bi = 0; bi < batch_n; ++bi) {
                fill_chunk_mag(chunk_starts[ci + bi], batch_in_l[bi], batch_in_r[bi]);
            }
            std::vector<std::vector<float>> batch_v_l, batch_v_r, batch_a_l, batch_a_r;
            std::string run_err;
            const bool v_ok = run_spleeter_unet_batch(
                vocals_model_path, vocals_layout, batch_in_l, batch_in_r, batch_v_l, batch_v_r, run_err
            );
            const bool a_ok = v_ok && run_spleeter_unet_batch(
                accomp_model_path, accomp_layout, batch_in_l, batch_in_r, batch_a_l, batch_a_r, run_err
            );
            if (v_ok && a_ok) {
                for (size_t bi = 0; bi < batch_n; ++bi) {
                    accumulate_chunk_result(ci + bi, batch_v_l[bi], batch_v_r[bi], batch_a_l[bi], batch_a_r[bi]);
                }
                ci += batch_n;
                continue;
            }
            // Fall back transparently to single-chunk [2, 1, T, F] execution if an export rejects B > 1.
            can_batch = false;
        }

        std::vector<float> in_chunk_l;
        std::vector<float> in_chunk_r;
        fill_chunk_mag(chunk_starts[ci], in_chunk_l, in_chunk_r);

        std::vector<float> out_v_l, out_v_r, out_a_l, out_a_r;
        std::string run_err;
        if (!run_spleeter_unet_chunk(vocals_model_path, vocals_layout, in_chunk_l, in_chunk_r, out_v_l, out_v_r, run_err)) {
            return fail("Spleeter vocals ONNX inference failed: " + run_err);
        }
        if (!run_spleeter_unet_chunk(accomp_model_path, accomp_layout, in_chunk_l, in_chunk_r, out_a_l, out_a_r, run_err)) {
            return fail("Spleeter accompaniment ONNX inference failed: " + run_err);
        }
        accumulate_chunk_result(ci, out_v_l, out_v_r, out_a_l, out_a_r);
        ++ci;
    }

    // 4. Build smooth Wiener soft ratio mask preserving original complex phase.
    StftComplexFrame voc_stft_l;
    StftComplexFrame voc_stft_r;
    voc_stft_l.num_frames = num_frames;
    voc_stft_r.num_frames = num_frames;
    voc_stft_l.re.assign(num_frames * kNumBins, 0.0f);
    voc_stft_l.im.assign(num_frames * kNumBins, 0.0f);
    voc_stft_r.re.assign(num_frames * kNumBins, 0.0f);
    voc_stft_r.im.assign(num_frames * kNumBins, 0.0f);

    constexpr float kWienerEps = 1e-10f;
    for (size_t f = 0; f < num_frames; ++f) {
        const float inv_w = (frame_weight_sum[f] > 1e-6f) ? (1.0f / frame_weight_sum[f]) : 1.0f;
        const size_t p_off = f * F;
        const size_t s_off = f * kNumBins;
        for (size_t b = 0; b < F; ++b) {
            const float vl = pred_v_l[p_off + b] * inv_w;
            const float al = pred_a_l[p_off + b] * inv_w;
            const float vl2 = vl * vl;
            const float al2 = al * al;
            const float mask_l = (vl2 + kWienerEps) / (vl2 + al2 + 2.0f * kWienerEps);
            voc_stft_l.re[s_off + b] = stft_l.re[s_off + b] * mask_l;
            voc_stft_l.im[s_off + b] = stft_l.im[s_off + b] * mask_l;

            const float vr = pred_v_r[p_off + b] * inv_w;
            const float ar = pred_a_r[p_off + b] * inv_w;
            const float vr2 = vr * vr;
            const float ar2 = ar * ar;
            const float mask_r = (vr2 + kWienerEps) / (vr2 + ar2 + 2.0f * kWienerEps);
            voc_stft_r.re[s_off + b] = stft_r.re[s_off + b] * mask_r;
            voc_stft_r.im[s_off + b] = stft_r.im[s_off + b] * mask_r;
        }
    }

    // 5. COLA ISTFT -> Sinc resample back to exact 48kHz stereo length.
    std::vector<float> voc_44k_l;
    std::vector<float> voc_44k_r;
    compute_istft_channel(voc_stft_l, total_44k_frames, voc_44k_l);
    compute_istft_channel(voc_stft_r, total_44k_frames, voc_44k_r);

    resample_stereo_44k1_to_48k(voc_44k_l, voc_44k_r, total_48k_frames, out_vocals_48k);
    if (out_vocals_48k.size() != original_48k_stereo.size()) {
        return fail("Resampled vocals frame count mismatch.");
    }

    // 6. Strict energy-conserving residual & >11kHz air preservation:
    //    rest_48k[i] = original_48k[i] - vocals_48k[i]  ==>  vocals + rest == original (< 1e-6).
    out_accomp_48k.resize(original_48k_stereo.size());
    for (size_t i = 0; i < original_48k_stereo.size(); ++i) {
        const float orig = original_48k_stereo[i];
        const float v = out_vocals_48k[i];
        if (!std::isfinite(v)) {
            out_vocals_48k.clear();
            out_accomp_48k.clear();
            return fail("Non-finite sample produced by Spleeter neural separator.");
        }
        out_accomp_48k[i] = orig - v;
    }

    if (out_backend) {
        *out_backend = "spleeter_2stems_fp16_onnx";
    }
    return true;
}

} // namespace directcut
